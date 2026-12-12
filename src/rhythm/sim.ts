/**
 * Pure headless beat-stepped 2-lane tactical combat simulation for Space Orc Rhythm Commander.
 * Zero DOM/Canvas/WebAudio imports so unit tests and tactical bots run cleanly in Node.
 *
 * Core contract:
 * - Every beat (`1-2-3-4`) is live and playable with free player choice (`SWAP` / `STRIKE` / `GUARD`).
 * - Real enemies inhabit Left/Right lanes × Rows 0..3 with discrete HP pips and clear beat windups.
 * - Enemy projectiles resolve after a short late-parry grace window (`LATE_PARRY_GRACE_BEATS`)
 *   so both slightly early AND slightly late `GUARD` taps land crisp, fair Parries!
 * - Zero artificial Morale drain: if you do nothing, enemies keep advancing and blow away your Warband Hearts.
 */
import { createRng } from '../game/rng';
import { buildCampaignStages, WAR_GOD_BOONS } from './content';
import {
  bankRunReward,
  getCommanderArchetype,
  getCommanderRerolls,
  getSalvageRatio,
  getStartingHeat,
  getUnlockedBoons,
  rollCommanderChoices,
  saveMetaSave,
} from './meta';
import type {
  BeatJudge,
  BoonFamily,
  BoonSpec,
  EnemyKind,
  EnemyUnit,
  LaneSide,
  MetaSaveState,
  RhythmEffect,
  RhythmPhase,
  RhythmRunState,
  StageConfig,
  WaveTemplateSpec,
} from './types';

export const PERFECT_WINDOW_MS = 82;
export const GOOD_WINDOW_MS = 148;
export const ASSIST_PERFECT_WINDOW_MS = 122;
export const ASSIST_GOOD_WINDOW_MS = 185;
export const DOUBLE_TIME_WINDOW_MS = 85;
/** Grace beats after an integer attack beat before unparried damage lands (~135ms at 110 BPM). */
export const LATE_PARRY_GRACE_BEATS = 0.25;

export interface SimEventCallbacks {
  onStrike?: (
    judge: BeatJudge,
    beatIndex: number,
    combo: number,
    charged: boolean,
    doubleTime: boolean,
  ) => void;
  onGuard?: (judge: BeatJudge, parried: boolean) => void;
  onSwap?: (lane: LaneSide, judge: BeatJudge, ramHit: boolean) => void;
  onEnemyTelegraph?: (kind: EnemyKind) => void;
  onEnemyFire?: (kind: EnemyKind, blocked: boolean) => void;
  onEnemyKill?: (kind: EnemyKind) => void;
  onPlayerHit?: () => void;
  onChantBack?: () => void;
  onOverdrive?: () => void;
  onFinaleBoom?: () => void;
  onPhaseChange?: (phase: RhythmPhase) => void;
}

// =============================================================================
// Query Helpers
// =============================================================================

export function getCurrentStage(run: RhythmRunState): StageConfig {
  return run.stages[run.stageIndex];
}

export function getCurrentWave(run: RhythmRunState): WaveTemplateSpec {
  return run.stages[run.stageIndex].waves[run.waveIndex];
}

export function boonLevel(run: RhythmRunState, boonId: string): number {
  return run.boonLevels[boonId] ?? 0;
}

export function hasBoon(run: RhythmRunState, boonId: string): boolean {
  return boonLevel(run, boonId) > 0;
}

export function familyCount(run: RhythmRunState, family: BoonFamily): number {
  return run.boons.filter((b) => b.family === family).length;
}

export function getOverdriveThreshold(run: RhythmRunState): number {
  const lvl = boonLevel(run, 'overclock_heat');
  const base = lvl === 0 ? 100 : lvl === 1 ? 75 : lvl === 2 ? 65 : 55;
  const syn = familyCount(run, 'rhythm') >= 2 ? 15 : 0;
  return Math.max(40, base - syn);
}

export function getStageAccuracy(run: RhythmRunState): number {
  const p = run.perfects - run.stageStartJudged.perfects;
  const g = run.goods - run.stageStartJudged.goods;
  const m = run.misses - run.stageStartJudged.misses;
  const total = p + g + m;
  if (total <= 0) return 1;
  return (p + g * 0.65) / total;
}

export function getRunAccuracy(run: RhythmRunState): number {
  const total = run.perfects + run.goods + run.misses;
  if (total <= 0) return 1;
  return (run.perfects + run.goods * 0.65) / total;
}

export function laneToX(lane: LaneSide): number {
  return lane === 'left' ? 0.32 : 0.68;
}

export function rowToY(row: number): number {
  // Maps row 0..3 cleanly into normalized portrait playfield Y (`0.26 .. 0.494`)
  return 0.26 + Math.max(-0.5, Math.min(3.5, row)) * 0.078;
}

/** True when any enemy projectile is about to hit `run.armyLane` on the upcoming beat (or right now). */
export function isIncomingParryThreat(run: RhythmRunState): boolean {
  return run.enemies.some(
    (e) =>
      e.hp > 0 &&
      (e.intent === 'aim_shot' || e.intent === 'bunker_blast' || e.intent === 'boss_plasma') &&
      e.targetLane === run.armyLane &&
      e.telegraphBeats <= 1,
  );
}

/** True when an unblockable mortar or boss sweep is about to hit `run.armyLane`! */
export function isIncomingLaneHazard(run: RhythmRunState): boolean {
  return run.enemies.some(
    (e) =>
      e.hp > 0 &&
      (e.intent === 'mortar_lock' || e.intent === 'boss_sweep') &&
      e.targetLane === run.armyLane &&
      e.telegraphBeats <= 2,
  );
}

// =============================================================================
// Internal Helpers (Effects, Judges, Timing, Heat)
// =============================================================================

function pushJudge(run: RhythmRunState, text: string, color: string, x: number, y: number): void {
  run.judges.push({ id: run.nextId++, text, color, x, y, age: 0, life: 0.68 });
  if (run.judges.length > 10) run.judges.shift();
}

function pushEffect(run: RhythmRunState, fx: Omit<RhythmEffect, 'id' | 'age'>): void {
  run.effects.push({ ...fx, id: run.nextId++, age: 0 });
  if (run.effects.length > 28) run.effects.shift();
}

function setBanner(
  run: RhythmRunState,
  text: string,
  tone: 'info' | 'good' | 'warn',
  ttl = 2.1,
): void {
  run.banner = { text, tone, ttl };
}

function secPerBeat(run: RhythmRunState): number {
  return 60 / Math.max(60, run.bpm);
}

function recordOffsetSample(run: RhythmRunState, signedErrorMs: number): void {
  if (Math.abs(signedErrorMs) > GOOD_WINDOW_MS) return;
  run.offsetSamplesMs.push(signedErrorMs);
  if (run.offsetSamplesMs.length > 24) run.offsetSamplesMs.shift();
  if (run.offsetSamplesMs.length >= 12) {
    const avg = run.offsetSamplesMs.reduce((s, v) => s + v, 0) / run.offsetSamplesMs.length;
    run.suggestedOffsetDeltaMs = Math.abs(avg) >= 25 ? Math.round(avg / 5) * 5 : null;
  }
}

function judgeBeatDelta(
  run: RhythmRunState,
  beat: number,
  targetBeat: number,
  windowMul = 1,
): { judge: BeatJudge; errorMs: number } {
  const errorMs = (beat - targetBeat) * secPerBeat(run) * 1000;
  const absMs = Math.abs(errorMs);
  const perfW = (run.assistMode ? ASSIST_PERFECT_WINDOW_MS : PERFECT_WINDOW_MS) * windowMul;
  const goodW = (run.assistMode ? ASSIST_GOOD_WINDOW_MS : GOOD_WINDOW_MS) * windowMul;
  if (absMs <= perfW) return { judge: 'perfect', errorMs };
  if (absMs <= goodW) return { judge: 'good', errorMs };
  return { judge: 'miss', errorMs };
}

function addHeat(run: RhythmRunState, amount: number): void {
  const mul = (run.commanderSpec.heatGainMul ?? 1) * (run.commander?.trait.heatGainMul ?? 1);
  run.heat = Math.max(0, Math.min(100, run.heat + amount * mul));
}

function addScrap(run: RhythmRunState, base: number): void {
  const mul = run.commander?.trait.scrapMul ?? 1;
  run.scrapPot += Math.max(1, Math.round(base * mul));
}

function applyHitGrade(
  run: RhythmRunState,
  judge: BeatJudge,
  errorMs: number,
  cb?: SimEventCallbacks,
): BeatJudge {
  let finalJudge = judge;
  if (finalJudge === 'miss' && run.tempoShieldLeft > 0) {
    run.tempoShieldLeft -= 1;
    finalJudge = 'good';
    pushJudge(run, 'GROOVE SAVED!', '#a855f7', laneToX(run.armyLane), 0.56);
  }
  if (finalJudge === 'miss') {
    run.misses += 1;
    run.combo = 0;
    run.barPerfects = 0;
    run.strikeStreak = 0;
    return 'miss';
  }
  recordOffsetSample(run, errorMs);
  if (finalJudge === 'perfect') {
    run.perfects += 1;
    run.barPerfects += 1;
    run.drumPerfectFlash = 0.42;
  } else {
    run.goods += 1;
    run.barPerfects = 0;
  }
  run.combo += 1;
  if (run.combo > run.maxCombo) run.maxCombo = run.combo;
  run.drumSwing = 1.0;

  // Every 4 consecutive Perfect beats -> Warband Chant-Back!
  if (run.barPerfects >= 4) {
    run.barPerfects = 0;
    run.chantBackTimer = 0.72;
    addHeat(run, 10);
    pushEffect(run, { kind: 'chant_back', x: 0.5, y: 0.6, duration: 0.5 });
    pushJudge(run, 'WAAAGH CHANT!', '#4ade80', 0.5, 0.52);
    cb?.onChantBack?.();

    const tcLvl = boonLevel(run, 'thunder_chant');
    if (tcLvl > 0) {
      const dmg = tcLvl + 1;
      for (const lane of ['left', 'right'] as const) {
        const front = findFrontEnemyInLane(run, lane, true);
        if (front) {
          damageEnemy(run, front, dmg, tcLvl >= 2, tcLvl >= 2, cb);
        }
      }
      if (tcLvl >= 3) addHeat(run, 15);
    }
    if (familyCount(run, 'rhythm') >= 3 && run.hearts < run.maxHearts) {
      run.hearts += 1;
      pushJudge(run, '+1 HEART!', '#4ade80', laneToX(run.armyLane), 0.55);
    }
  }
  return finalJudge;
}

// =============================================================================
// Run Lifecycle & Wave Spawning
// =============================================================================

export function createRhythmRun(meta: MetaSaveState, seedOverride?: number): RhythmRunState {
  const seed = (seedOverride ?? (Date.now() ^ (meta.totalRuns * 2654435761)) >>> 0) || 1337;
  const stages = buildCampaignStages(seed, meta.selectedDifficultyTier, 0);
  const choices = rollCommanderChoices(meta, seed ^ 0x51a7);
  const defaultSpec = getCommanderArchetype(choices[0]?.archetypeId ?? 'ironjaw');

  return {
    seed,
    phase: 'commander_draft',
    difficultyTier: meta.selectedDifficultyTier,
    assistMode: meta.assistMode,
    assistUsed: meta.assistMode,

    commanderChoices: choices,
    rerollsLeft: getCommanderRerolls(meta),
    commander: null,
    commanderSpec: defaultSpec,

    stages,
    stageIndex: 0,
    waveIndex: 0,
    stageBeat: 0,
    visualBeat: 0,
    stageTime: 0,
    bpm: stages[0].bpm,

    enemies: [],
    hearts: defaultSpec.startingHearts,
    maxHearts: defaultSpec.startingHearts,
    tookHitThisWave: false,
    damageLog: { trooperHits: 0, bunkerHits: 0, mortarHits: 0, bossHits: 0 },

    armyLane: 'left',
    armyLaneVisual: 0,
    scrollDist: 0,
    lastActionBeat: -99,
    lastHalfBeat: -99,
    guardActiveBeat: -99,
    strikeStreak: 0,
    flankReady: false,
    chargeReady: false,
    lastTickedBeat: -1,
    waveIntroBeats: 2,

    heat: getStartingHeat(meta),
    combo: 0,
    maxCombo: 0,
    perfects: 0,
    goods: 0,
    misses: 0,
    kills: 0,
    parries: 0,
    barPerfects: 0,
    drumSwing: 0,
    drumPerfectFlash: 0,
    chantBackTimer: 0,
    playerHitFlash: 0,

    rescuedCells: 0,
    boons: [],
    boonLevels: {},
    lullOffer: [],
    microBoons: [],
    stageStartJudged: { perfects: 0, goods: 0, misses: 0 },
    tempoShieldLeft: 0,
    lullLoopBeat: 0,

    scrapPot: 0,
    bankedPayout: 0,
    starsEarned: 0,

    offsetSamplesMs: [],
    suggestedOffsetDeltaMs: null,

    judges: [],
    effects: [],
    banner: null,
    nextId: 1,
  };
}

export function rerollCommanderDraft(run: RhythmRunState, meta: MetaSaveState): boolean {
  if (run.phase !== 'commander_draft' || run.rerollsLeft <= 0) return false;
  run.rerollsLeft -= 1;
  run.commanderChoices = rollCommanderChoices(
    meta,
    (run.seed + (run.rerollsLeft + 1) * 7919) >>> 0,
  );
  return true;
}

export function selectCommander(
  run: RhythmRunState,
  meta: MetaSaveState,
  choiceIndex: number,
  cb?: SimEventCallbacks,
): void {
  const picked = run.commanderChoices[choiceIndex] ?? run.commanderChoices[0];
  if (!picked) return;
  const spec = getCommanderArchetype(picked.archetypeId);
  run.commander = picked;
  run.commanderSpec = spec;
  const totalHearts = spec.startingHearts + (picked.trait.bonusHearts ?? 0);
  run.maxHearts = totalHearts;
  run.hearts = totalHearts;
  run.heat = getStartingHeat(meta);

  // Rebuild stages if Commander trait alters BPM
  if (picked.trait.bonusBpm) {
    const adjusted = buildCampaignStages(run.seed, run.difficultyTier, picked.trait.bonusBpm);
    (run as { stages: readonly [StageConfig, StageConfig, StageConfig] }).stages = adjusted;
  }

  enterStage(run, 0, cb);
}

function spawnCurrentWave(run: RhythmRunState): void {
  const wave = getCurrentWave(run);
  run.enemies = [];
  run.tookHitThisWave = false;
  run.waveIntroBeats = 1;

  const tierHpBonus = run.difficultyTier >= 2 ? 1 : 0;
  for (const sp of wave.spawns) {
    const isBoss = sp.kind === 'boss';
    const isCell = sp.kind === 'cell';
    const hp = sp.hp + (isCell ? 0 : isBoss ? run.difficultyTier * 3 : tierHpBonus);
    run.enemies.push({
      id: run.nextId++,
      kind: sp.kind,
      lane: sp.lane,
      row: sp.row,
      visualRow: -1.1 - (2 - sp.row) * 0.25,
      hp,
      maxHp: hp,
      armored: Boolean(sp.armored),
      intent: isCell ? 'captive' : 'march',
      telegraphBeats: 0,
      targetLane: sp.lane,
      cooldownBeats: Math.max(1, sp.initialCooldown),
      patternStep: 0,
      hitFlash: 0,
      attackFlash: 0,
    });
  }
  setBanner(
    run,
    wave.isBossWave
      ? `BOSS: ${wave.name} · PARRY PLASMA TO STAGGER!`
      : `WAVE ${run.waveIndex + 1}/3 · ${wave.name}`,
    wave.isBossWave ? 'warn' : 'info',
    2.4,
  );
}

function enterStage(run: RhythmRunState, stageIdx: 0 | 1 | 2, cb?: SimEventCallbacks): void {
  run.stageIndex = stageIdx;
  run.waveIndex = 0;
  const stage = run.stages[stageIdx];
  run.bpm = stage.bpm;
  run.stageBeat = 0;
  run.visualBeat = 0;
  run.stageTime = 0;
  run.lastActionBeat = -99;
  run.lastHalfBeat = -99;
  run.guardActiveBeat = -99;
  run.lastTickedBeat = -1;
  run.strikeStreak = 0;
  run.flankReady = false;
  run.chargeReady = false;
  run.tempoShieldLeft = boonLevel(run, 'tempo_shield') * 2;
  run.stageStartJudged = {
    perfects: run.perfects,
    goods: run.goods,
    misses: run.misses,
  };
  run.phase = 'playing';
  spawnCurrentWave(run);
  cb?.onPhaseChange?.('playing');
}

function rollLullOffer(run: RhythmRunState, meta: MetaSaveState): BoonSpec[] {
  const pool = getUnlockedBoons(meta).filter((b) => boonLevel(run, b.id) < b.maxLevel);
  const source = pool.length > 0 ? pool : [...WAR_GOD_BOONS];
  const rng = createRng((run.seed + (run.stageIndex + 1) * 4099) >>> 0);
  const copy = [...source];
  const picks: BoonSpec[] = [];
  for (let i = 0; i < 3 && copy.length > 0; i++) {
    const idx = rng.int(copy.length);
    const item = copy.splice(idx, 1)[0];
    if (item) picks.push(item);
  }
  return picks;
}

export function pickLullBoon(run: RhythmRunState, index: number, cb?: SimEventCallbacks): void {
  if (run.phase !== 'lull') return;
  const picked = run.lullOffer[index] ?? run.lullOffer[0];
  if (picked) {
    const cur = boonLevel(run, picked.id);
    if (cur === 0) run.boons.push(picked);
    run.boonLevels[picked.id] = Math.min(picked.maxLevel, cur + 1);
  }
  const nextStage = Math.min(2, run.stageIndex + 1) as 0 | 1 | 2;
  enterStage(run, nextStage, cb);
}

export function cashOutAtLull(
  run: RhythmRunState,
  meta: MetaSaveState,
  cb?: SimEventCallbacks,
): void {
  if (run.phase !== 'lull') return;
  run.bankedPayout = run.scrapPot;
  run.starsEarned = 1;
  bankRunReward(meta, run.bankedPayout, false, run.starsEarned, run.difficultyTier);
  run.phase = 'victory';
  cb?.onPhaseChange?.('victory');
}

export function setAssistMode(run: RhythmRunState, enabled: boolean): void {
  run.assistMode = enabled;
  if (enabled) run.assistUsed = true;
}

export function applySuggestedCalibration(run: RhythmRunState, meta: MetaSaveState): boolean {
  if (run.suggestedOffsetDeltaMs === null) return false;
  meta.calibrationMs = Math.max(
    -250,
    Math.min(250, meta.calibrationMs + run.suggestedOffsetDeltaMs),
  );
  saveMetaSave(meta);
  run.offsetSamplesMs = [];
  run.suggestedOffsetDeltaMs = null;
  setBanner(
    run,
    `CALIBRATION SET TO ${meta.calibrationMs >= 0 ? '+' : ''}${meta.calibrationMs}ms`,
    'good',
    2,
  );
  return true;
}

// =============================================================================
// Targeting, Damage, Kills & Wave Clear
// =============================================================================

export function findFrontEnemyInLane(
  run: RhythmRunState,
  lane: LaneSide,
  includeBoss = true,
): EnemyUnit | null {
  let best: EnemyUnit | null = null;
  for (const e of run.enemies) {
    if (e.hp <= 0) continue;
    const inLane = e.lane === lane || (includeBoss && e.kind === 'boss');
    if (!inLane) continue;
    // Prefer non-boss frontline enemies in that lane before hitting the boss behind them
    if (!best) {
      best = e;
    } else if (best.kind === 'boss' && e.kind !== 'boss') {
      best = e;
    } else if (e.kind !== 'boss' && best.kind !== 'boss' && e.row > best.row) {
      best = e;
    }
  }
  return best;
}

function damageEnemy(
  run: RhythmRunState,
  enemy: EnemyUnit,
  rawDamage: number,
  pierceArmor: boolean,
  crackArmor: boolean,
  cb?: SimEventCallbacks,
  grantKillHeat = true,
): boolean {
  if (enemy.hp <= 0) return false;
  let dmg = Math.max(1, rawDamage);

  if (enemy.intent === 'staggered') {
    dmg *= 2;
  } else if (enemy.armored && !pierceArmor) {
    dmg = Math.max(1, Math.floor(dmg * 0.5));
  }

  if (crackArmor && enemy.armored) {
    enemy.armored = false;
    pushJudge(run, 'ARMOR CRACKED!', '#facc15', laneToX(enemy.lane), rowToY(enemy.row) - 0.05);
  }

  enemy.hp = Math.max(0, enemy.hp - dmg);
  enemy.hitFlash = 0.14;
  enemy.visualRow = Math.max(-0.5, enemy.visualRow - 0.25);

  if (enemy.hp <= 0) {
    onEnemyKilled(run, enemy, cb, grantKillHeat);
    return true;
  }
  return false;
}

function onEnemyKilled(
  run: RhythmRunState,
  enemy: EnemyUnit,
  cb?: SimEventCallbacks,
  grantHeat = true,
): void {
  const ex = enemy.kind === 'boss' ? 0.5 : laneToX(enemy.lane);
  const ey = rowToY(enemy.row);
  cb?.onEnemyKill?.(enemy.kind);

  if (enemy.kind === 'cell') {
    run.rescuedCells += 1;
    if (run.hearts < run.maxHearts) {
      run.hearts += 1;
    } else if (run.maxHearts < 7) {
      run.maxHearts += 1;
      run.hearts += 1;
    }
    if (grantHeat) addHeat(run, 25);
    addScrap(run, 18);
    pushEffect(run, { kind: 'cell_freed', x: ex, y: ey, duration: 0.55 });
    pushJudge(run, 'ORC FREED! +1♥', '#4ade80', ex, ey - 0.04);

    // Plunder Crew boon: smashing a cell fires a free shockwave!
    const plunderLvl = boonLevel(run, 'scrap_magnet');
    if (plunderLvl > 0) {
      for (const other of run.enemies) {
        if (other.hp > 0 && other.kind !== 'cell') {
          damageEnemy(run, other, plunderLvl + 1, true, true, cb, grantHeat);
        }
      }
    }
    return;
  }

  run.kills += 1;
  const baseScrap = enemy.kind === 'boss' ? 120 : enemy.kind === 'bunker' ? 14 : 7;
  const plunderBonus =
    boonLevel(run, 'scrap_magnet') * 3 + (boonLevel(run, 'scrap_magnet') > 0 ? 1 : 0);
  addScrap(run, baseScrap + plunderBonus);
  if (grantHeat) addHeat(run, enemy.kind === 'boss' ? 40 : 12);
  pushEffect(run, { kind: 'enemy_boom', x: ex, y: ey, duration: 0.45 });

  // Cunning 3pc synergy: every kill splashes 1 damage across!
  if (familyCount(run, 'cunning') >= 3) {
    const other = run.enemies.find((e) => e.hp > 0 && e.kind !== 'cell' && e.id !== enemy.id);
    if (other) damageEnemy(run, other, 1, true, false, cb, grantHeat);
  }
}

function checkWaveOrStageClear(
  run: RhythmRunState,
  meta: MetaSaveState,
  cb?: SimEventCallbacks,
): void {
  if (run.phase !== 'playing') return;
  const hostilesLeft = run.enemies.some((e) => e.hp > 0 && e.kind !== 'cell');
  if (hostilesLeft) return;

  // Wave cleared!
  const waveScrap = run.stageIndex === 0 ? 22 : run.stageIndex === 1 ? 38 : 65;
  addScrap(run, waveScrap);

  const rallyLvl = boonLevel(run, 'war_rally');
  if (rallyLvl > 0 && !run.tookHitThisWave) {
    if (run.hearts < run.maxHearts) run.hearts += 1;
    addHeat(run, 5 + rallyLvl * 10);
    pushJudge(run, 'FLAWLESS RALLY!', '#4ade80', 0.5, 0.5);
  }

  if (run.waveIndex < 2) {
    run.waveIndex = (run.waveIndex + 1) as 0 | 1 | 2;
    spawnCurrentWave(run);
    return;
  }

  // Stage 1 or 2 cleared -> Enter Lull (War God Boon + Cash Out choice)
  if (run.stageIndex < 2) {
    const acc = getStageAccuracy(run);
    if (acc >= 0.8) {
      addScrap(run, 25);
      run.microBoons.push('S-RANK +25 SCRAP');
    } else if (acc >= 0.65) {
      addScrap(run, 12);
      run.microBoons.push('A-RANK +12 SCRAP');
    }
    run.lullOffer = rollLullOffer(run, meta);
    run.lullLoopBeat = 0;
    run.phase = 'lull';
    cb?.onPhaseChange?.('lull');
    return;
  }

  // Stage 3 Boss Slain -> BIG FINALE NUKE & CAMPAIGN VICTORY!
  pushEffect(run, { kind: 'finale_nuke', x: 0.5, y: 0.34, duration: 0.95 });
  cb?.onFinaleBoom?.();
  addScrap(run, 90);
  const acc = getRunAccuracy(run);
  const stars: 1 | 2 | 3 =
    run.hearts >= Math.max(3, run.maxHearts - 1) && acc >= 0.72 ? 3 : run.hearts >= 2 ? 2 : 1;
  run.starsEarned = stars;
  run.bankedPayout = run.scrapPot;
  bankRunReward(meta, run.bankedPayout, true, stars, run.difficultyTier);
  run.phase = 'victory';
  cb?.onPhaseChange?.('victory');
}

function dealDamageToWarband(
  run: RhythmRunState,
  meta: MetaSaveState,
  sourceKind: EnemyKind,
  cb?: SimEventCallbacks,
): void {
  if (run.phase !== 'playing') return;
  run.hearts = Math.max(0, run.hearts - 1);
  run.tookHitThisWave = true;
  run.combo = 0;
  run.barPerfects = 0;
  run.strikeStreak = 0;
  run.playerHitFlash = 0.28;
  run.heat = Math.max(0, run.heat - 14);

  if (sourceKind === 'trooper') run.damageLog.trooperHits += 1;
  else if (sourceKind === 'bunker') run.damageLog.bunkerHits += 1;
  else if (sourceKind === 'mortar') run.damageLog.mortarHits += 1;
  else if (sourceKind === 'boss') run.damageLog.bossHits += 1;

  pushJudge(run, '-1 HEART!', '#ef4444', laneToX(run.armyLane), 0.57);
  cb?.onPlayerHit?.();

  if (run.hearts <= 0) {
    run.starsEarned = 0;
    run.bankedPayout = Math.round(run.scrapPot * getSalvageRatio(meta));
    bankRunReward(meta, run.bankedPayout, false, 0, run.difficultyTier);
    run.phase = 'defeat';
    cb?.onPhaseChange?.('defeat');
  }
}

// =============================================================================
// Player Actions: STRIKE / SWAP / GUARD / OVERDRIVE (Free Choice Every Beat!)
// =============================================================================

export function hitStrikeButton(
  run: RhythmRunState,
  meta: MetaSaveState,
  inputBeat?: number,
  cb?: SimEventCallbacks,
): BeatJudge {
  if (run.phase !== 'playing') return 'miss';
  const beat = inputBeat ?? run.stageBeat;

  // Check Double-Time Dakka off-beat (`N + 0.5`) first!
  const dtLvl = boonLevel(run, 'double_time');
  const nearestInt = Math.round(beat);
  const nearestHalf = Math.floor(beat) + 0.5;
  const distIntMs = Math.abs(beat - nearestInt) * secPerBeat(run) * 1000;
  const distHalfMs = Math.abs(beat - nearestHalf) * secPerBeat(run) * 1000;

  if (dtLvl > 0 && distHalfMs < distIntMs && distHalfMs <= DOUBLE_TIME_WINDOW_MS) {
    const halfKey = Math.floor(beat) * 2 + 1;
    if (run.lastHalfBeat === halfKey) return 'good';
    run.lastHalfBeat = halfKey;
    const target = findFrontEnemyInLane(run, run.armyLane, true);
    const dmg = dtLvl >= 3 ? 2 : 1;
    if (target) {
      damageEnemy(run, target, dmg, false, false, cb);
      pushEffect(run, {
        kind: 'strike_volley',
        x: laneToX(run.armyLane),
        y: 0.58,
        x2: target.kind === 'boss' ? 0.5 : laneToX(target.lane),
        y2: rowToY(target.row),
        duration: 0.16,
      });
    }
    if (dtLvl >= 2) addHeat(run, 5);
    pushJudge(run, 'DOUBLE-TIME!', '#38bdf8', laneToX(run.armyLane), 0.53);
    run.drumSwing = 0.8;
    cb?.onStrike?.('perfect', nearestInt, run.combo, false, true);
    checkWaveOrStageClear(run, meta, cb);
    return 'perfect';
  }

  // Standard quarter-note STRIKE
  if (run.lastActionBeat === nearestInt) return 'good';
  const { judge: rawJudge, errorMs } = judgeBeatDelta(run, beat, nearestInt);
  const judge = applyHitGrade(run, rawJudge, errorMs, cb);

  if (judge === 'miss') {
    pushJudge(run, 'OFFBEAT', '#94a3b8', laneToX(run.armyLane), 0.58);
    cb?.onStrike?.('miss', nearestInt, 0, false, false);
    return 'miss';
  }

  run.lastActionBeat = nearestInt;
  run.strikeStreak += 1;
  const usedCharge = run.chargeReady && hasBoon(run, 'rail_charge');
  const usedFlank = run.flankReady;
  run.chargeReady = false;
  run.flankReady = false;

  const baseDmg = judge === 'perfect' ? 2 : 1;
  const cellBonus = run.rescuedCells > 0 && judge === 'perfect' && run.perfects % 2 === 0 ? 1 : 0;
  const brut2 = familyCount(run, 'brutality') >= 2 && run.strikeStreak % 4 === 0 ? 1 : 0;
  const brut3 = familyCount(run, 'brutality') >= 3;
  const ironjawPierce = run.commanderSpec.starterPerk === 'pierce_perfect' && judge === 'perfect';
  const sneakFlank = run.commanderSpec.starterPerk === 'flank_crit' && usedFlank ? 1 : 0;
  const flankLvl = boonLevel(run, 'ambush_flank');
  const flankBonus = usedFlank && flankLvl > 0 ? flankLvl + 1 : 0;
  const pierce = brut3 || ironjawPierce || sneakFlank > 0 || flankBonus > 0 || usedCharge;

  if (usedFlank && familyCount(run, 'cunning') >= 2) addHeat(run, 6);
  if (usedFlank && flankLvl >= 3) addHeat(run, 10);

  let totalDmg = baseDmg + cellBonus + brut2 + sneakFlank + flankBonus;
  const sx = laneToX(run.armyLane);

  if (usedCharge) {
    // Rail-Slug Charge: pierces EVERY enemy down the entire lane!
    const rcLvl = boonLevel(run, 'rail_charge');
    totalDmg += rcLvl + 1;
    const laneEnemies = run.enemies.filter(
      (e) => e.hp > 0 && (e.lane === run.armyLane || e.kind === 'boss'),
    );
    pushEffect(run, {
      kind: 'rail_beam',
      x: sx,
      y: 0.58,
      x2: sx,
      y2: 0.24,
      lane: run.armyLane,
      duration: 0.28,
    });
    for (const e of laneEnemies) {
      damageEnemy(run, e, totalDmg, true, true, cb);
      if (rcLvl >= 3 && e.hp > 0 && e.kind !== 'cell') {
        e.cooldownBeats += 1;
      }
    }
    pushJudge(run, `RAIL PIERCE! ${totalDmg}`, '#fef08a', sx, 0.51);
  } else {
    const target = findFrontEnemyInLane(run, run.armyLane, true);
    if (target) {
      const tx = target.kind === 'boss' ? 0.5 : laneToX(target.lane);
      const ty = rowToY(target.row);
      const blockedByArmor = target.armored && !pierce && target.intent !== 'staggered';
      damageEnemy(run, target, totalDmg, pierce, false, cb);
      pushEffect(run, { kind: 'strike_volley', x: sx, y: 0.58, x2: tx, y2: ty, duration: 0.18 });
      pushJudge(
        run,
        usedFlank && (sneakFlank > 0 || flankBonus > 0)
          ? `FLANK CRIT! ${totalDmg}`
          : blockedByArmor
            ? 'ARMORED!'
            : judge === 'perfect'
              ? 'PERFECT!'
              : 'GOOD',
        blockedByArmor ? '#94a3b8' : judge === 'perfect' ? '#fef08a' : '#86efac',
        sx,
        0.54,
      );
    } else {
      pushEffect(run, { kind: 'strike_volley', x: sx, y: 0.58, x2: sx, y2: 0.28, duration: 0.15 });
      const enemiesOtherLane = run.enemies.some((e) => e.hp > 0 && e.lane !== run.armyLane);
      pushJudge(
        run,
        enemiesOtherLane ? 'SWAP LANE!' : 'MARCH!',
        enemiesOtherLane ? '#fb923c' : '#fde047',
        sx,
        0.54,
      );
    }
  }

  // Heavy Gunners boon: Perfect STRIKE splashes adjacent lane!
  const gunLvl = boonLevel(run, 'gunner_stem');
  if (gunLvl > 0 && judge === 'perfect') {
    const otherLane: LaneSide = run.armyLane === 'left' ? 'right' : 'left';
    const splashTarget = findFrontEnemyInLane(run, otherLane, false);
    if (splashTarget) {
      damageEnemy(run, splashTarget, gunLvl >= 3 ? 2 : 1, gunLvl >= 2, false, cb);
      pushEffect(run, {
        kind: 'strike_volley',
        x: sx + 0.08,
        y: 0.6,
        x2: laneToX(otherLane),
        y2: rowToY(splashTarget.row),
        duration: 0.18,
      });
    }
  }

  // Blood-Drum Frenzy boon: 4 pure STRIKEs in a row ignite a dual-lane flame sweep!
  const bfLvl = boonLevel(run, 'blood_frenzy');
  if (bfLvl > 0 && run.strikeStreak > 0 && run.strikeStreak % 4 === 0) {
    const sweepDmg = bfLvl + 1;
    pushEffect(run, { kind: 'flame_sweep', x: 0.5, y: 0.42, duration: 0.34 });
    pushJudge(run, `FLAME SWEEP! ${sweepDmg}`, '#f97316', 0.5, 0.46);
    for (const lane of ['left', 'right'] as const) {
      const front = findFrontEnemyInLane(run, lane, true);
      if (front) damageEnemy(run, front, sweepDmg, bfLvl >= 2, bfLvl >= 2, cb);
    }
    if (bfLvl >= 3) addHeat(run, 12);
  }

  addHeat(run, judge === 'perfect' ? 10 : 6);
  cb?.onStrike?.(judge, nearestInt, run.combo, usedCharge, false);
  checkWaveOrStageClear(run, meta, cb);
  return judge;
}

export function hitSwapButton(
  run: RhythmRunState,
  meta: MetaSaveState,
  explicitLane?: LaneSide,
  inputBeat?: number,
  cb?: SimEventCallbacks,
): BeatJudge {
  if (run.phase !== 'playing') return 'miss';
  const nextLane: LaneSide = explicitLane ?? (run.armyLane === 'left' ? 'right' : 'left');
  if (explicitLane && explicitLane === run.armyLane) {
    return 'good'; // Already on requested lane via directional arrow/swipe
  }

  const beat = inputBeat ?? run.stageBeat;
  const nearestInt = Math.round(beat);
  // Always shift lane so dodging an unblockable hazard never feels unresponsive!
  run.armyLane = nextLane;
  run.strikeStreak = 0;

  if (run.lastActionBeat === nearestInt) {
    cb?.onSwap?.(nextLane, 'good', false);
    return 'good';
  }

  const { judge: rawJudge, errorMs } = judgeBeatDelta(run, beat, nearestInt);
  const judge = applyHitGrade(run, rawJudge, errorMs, cb);
  if (judge === 'miss') {
    pushJudge(run, 'CLUMSY SWAP', '#94a3b8', laneToX(nextLane), 0.57);
    cb?.onSwap?.(nextLane, 'miss', false);
    return 'miss';
  }

  run.lastActionBeat = nearestInt;
  run.flankReady = true;
  addHeat(run, 6 + (run.commander?.trait.swapBonusHeat ?? 0));

  // Battering Ram boon: slamming into the new lane bashes the front enemy!
  let ramHit = false;
  const ramLvl = boonLevel(run, 'battering_ram');
  if (ramLvl > 0) {
    const front = findFrontEnemyInLane(run, nextLane, true);
    if (front) {
      ramHit = true;
      damageEnemy(run, front, ramLvl, ramLvl >= 2, ramLvl >= 2, cb);
      if (ramLvl >= 3 && front.hp > 0 && front.kind !== 'cell') {
        front.cooldownBeats += 1;
        if (front.telegraphBeats > 0) front.telegraphBeats += 1;
      }
      pushEffect(run, {
        kind: 'ram_slam',
        x: laneToX(nextLane),
        y: rowToY(front.row),
        duration: 0.25,
      });
      pushJudge(run, `RAM SLAM! ${ramLvl}`, '#fb923c', laneToX(nextLane), 0.51);
    }
  }
  if (!ramHit) {
    pushJudge(run, nextLane === 'left' ? '◀ LEFT' : 'RIGHT ▶', '#fde047', laneToX(nextLane), 0.56);
  }

  cb?.onSwap?.(nextLane, judge, ramHit);
  checkWaveOrStageClear(run, meta, cb);
  return judge;
}

function resolveParryOnEnemies(
  run: RhythmRunState,
  targetBeat: number,
  cb?: SimEventCallbacks,
): boolean {
  let parriedAny = false;
  const sx = laneToX(run.armyLane);

  for (const e of run.enemies) {
    if (e.hp <= 0) continue;
    const isParriable =
      e.intent === 'aim_shot' || e.intent === 'bunker_blast' || e.intent === 'boss_plasma';
    if (!isParriable || e.targetLane !== run.armyLane) continue;
    // Matches if enemy is firing right now (`telegraphBeats === 0`) OR firing on the beat we just targeted (`telegraphBeats === 1` and `targetBeat === run.lastTickedBeat + 1`)
    const firesNow = e.telegraphBeats === 0;
    const firesOnTarget = e.telegraphBeats === 1 && targetBeat >= run.lastTickedBeat + 1;
    if (!firesNow && !firesOnTarget) continue;

    parriedAny = true;
    const tx = e.kind === 'boss' ? 0.5 : laneToX(e.lane);
    const ty = rowToY(e.row);

    const baseReflect = e.kind === 'trooper' ? 2 : 3;
    damageEnemy(run, e, baseReflect, true, true, cb);

    // Apply counter stun/stagger AFTER reflect damage so subsequent Strikes get 2×!
    if (e.hp > 0) {
      if (e.kind === 'boss') {
        e.intent = 'staggered';
        e.telegraphBeats = 3;
        e.cooldownBeats = 3;
      } else if (e.kind === 'bunker') {
        e.intent = 'staggered';
        e.telegraphBeats = 2;
        e.cooldownBeats = 3;
      } else {
        e.intent = 'march';
        e.telegraphBeats = 0;
        e.cooldownBeats = 3;
      }
    }
    pushEffect(run, { kind: 'parry_reflect', x: sx, y: 0.56, x2: tx, y2: ty, duration: 0.28 });
  }

  if (parriedAny) {
    run.parries += 1;
    addHeat(run, 22);
    pushJudge(run, 'PARRY REFLECT!!', '#7dd3fc', sx, 0.5);

    // Commander Voltgrip starter perk: parry sparks the other lane!
    if (run.commanderSpec.starterPerk === 'parry_spark') {
      const otherLane: LaneSide = run.armyLane === 'left' ? 'right' : 'left';
      const other = findFrontEnemyInLane(run, otherLane, false);
      if (other) damageEnemy(run, other, 1, true, false, cb);
    }

    // Ricochet Bulwark boon: twin piercing blast down BOTH lanes!
    const rbLvl = boonLevel(run, 'ricochet_bulwark');
    if (rbLvl > 0) {
      for (const lane of ['left', 'right'] as const) {
        const front = findFrontEnemyInLane(run, lane, true);
        if (front) {
          damageEnemy(run, front, rbLvl + 1, true, true, cb);
          pushEffect(run, {
            kind: 'parry_reflect',
            x: sx,
            y: 0.56,
            x2: front.kind === 'boss' ? 0.5 : laneToX(front.lane),
            y2: rowToY(front.row),
            duration: 0.3,
          });
        }
      }
      if (rbLvl >= 3) addHeat(run, 15);
    }
  }
  return parriedAny;
}

export function hitGuardButton(
  run: RhythmRunState,
  meta: MetaSaveState,
  inputBeat?: number,
  cb?: SimEventCallbacks,
): BeatJudge {
  if (run.phase !== 'playing') return 'miss';
  const beat = inputBeat ?? run.stageBeat;
  const nearestInt = Math.round(beat);
  if (run.lastActionBeat === nearestInt && run.guardActiveBeat === nearestInt) return 'good';

  const winMul = run.commander?.trait.guardWindowMul ?? 1;
  const { judge: rawJudge, errorMs } = judgeBeatDelta(run, beat, nearestInt, winMul);
  const judge = applyHitGrade(run, rawJudge, errorMs, cb);

  if (judge === 'miss') {
    pushJudge(run, 'OFFBEAT GUARD', '#94a3b8', laneToX(run.armyLane), 0.58);
    cb?.onGuard?.('miss', false);
    return 'miss';
  }

  run.lastActionBeat = nearestInt;
  run.guardActiveBeat = nearestInt;
  run.strikeStreak = 0;
  if (hasBoon(run, 'rail_charge')) {
    run.chargeReady = true;
  }

  const parried = resolveParryOnEnemies(run, nearestInt, cb);
  if (!parried) {
    addHeat(run, 4);
    pushEffect(run, { kind: 'guard_clang', x: laneToX(run.armyLane), y: 0.58, duration: 0.24 });
    pushJudge(
      run,
      run.chargeReady ? 'CHARGED!' : 'GUARD',
      run.chargeReady ? '#fef08a' : '#38bdf8',
      laneToX(run.armyLane),
      0.56,
    );
  }

  cb?.onGuard?.(judge, parried);
  checkWaveOrStageClear(run, meta, cb);
  return judge;
}

export function triggerOverdrive(
  run: RhythmRunState,
  meta: MetaSaveState,
  cb?: SimEventCallbacks,
): boolean {
  if (run.phase !== 'playing') return false;
  if (run.heat < getOverdriveThreshold(run)) return false;

  run.heat = 0;
  const dmg = 4 + boonLevel(run, 'overclock_heat');
  pushEffect(run, { kind: 'overdrive_drop', x: 0.5, y: 0.36, duration: 0.7 });
  pushJudge(run, `ROK-DROP!! ${dmg} DMG`, '#f97316', 0.5, 0.44);
  cb?.onOverdrive?.();

  for (const e of run.enemies) {
    if (e.hp <= 0 || e.kind === 'cell') continue;
    // Apply overdrive damage before staggering (no infinite Heat refill from Overdrive kills!)
    damageEnemy(run, e, dmg, true, true, cb, false);
    if (e.hp > 0) {
      if (e.kind === 'boss' || e.kind === 'bunker') {
        e.intent = 'staggered';
        e.telegraphBeats = 2;
        e.cooldownBeats = 3;
      } else {
        e.intent = 'march';
        e.telegraphBeats = 0;
        e.cooldownBeats = 2;
      }
    }
  }

  checkWaveOrStageClear(run, meta, cb);
  return true;
}

// =============================================================================
// Beat-Stepped Enemy AI & Per-Frame Update
// =============================================================================

function hasOtherLaneUnblockableOnBeat(
  run: RhythmRunState,
  lane: LaneSide,
  beatsAhead: number,
): boolean {
  const other: LaneSide = lane === 'left' ? 'right' : 'left';
  return run.enemies.some(
    (e) =>
      e.hp > 0 &&
      (e.intent === 'mortar_lock' || e.intent === 'boss_sweep') &&
      e.targetLane === other &&
      e.telegraphBeats === beatsAhead,
  );
}

/** Called once on every integer beat while `run.phase === 'playing'`. */
function tickBoardOnBeat(
  run: RhythmRunState,
  meta: MetaSaveState,
  beatIdx: number,
  cb?: SimEventCallbacks,
): void {
  // Check if player intentionally skipped the PREVIOUS beat -> arms Rail-Slug Charge!
  if (beatIdx > 1 && run.lastActionBeat < beatIdx - 1) {
    if (hasBoon(run, 'rail_charge') && !run.chargeReady) {
      run.chargeReady = true;
      pushJudge(run, 'RAIL CHARGED!', '#fef08a', laneToX(run.armyLane), 0.56);
    }
    // Cool combo gently after 2 consecutive idle beats
    if (run.lastActionBeat < beatIdx - 2 && run.combo > 0) {
      run.combo = 0;
      run.barPerfects = 0;
      run.strikeStreak = 0;
    }
  }

  // Clear stale flank flag if player didn't follow up on the beat after SWAP
  if (run.lastActionBeat < beatIdx - 1) {
    run.flankReady = false;
  }

  // Wave intro breather: let enemies march smoothly down into rows before winding up
  if (run.waveIntroBeats > 0) {
    run.waveIntroBeats -= 1;
    return;
  }

  let telegraphed: EnemyKind | null = null;

  for (const e of run.enemies) {
    if (e.hp <= 0 || e.kind === 'cell') continue;

    // 1. Stagger countdown
    if (e.intent === 'staggered') {
      e.telegraphBeats = Math.max(0, e.telegraphBeats - 1);
      if (e.telegraphBeats === 0) {
        e.intent = 'march';
      }
      continue;
    }

    // 2. Active telegraph countdown (`2 -> 1 -> 0` where `0` = FIRING on this beat!)
    if (e.telegraphBeats > 0) {
      e.telegraphBeats -= 1;
      if (e.telegraphBeats === 0) {
        e.attackFlash = 0.22;
        const isParriable =
          e.intent === 'aim_shot' || e.intent === 'bunker_blast' || e.intent === 'boss_plasma';
        // If player ALREADY pressed GUARD targeting this exact beat -> instant Parry!
        if (isParriable && run.guardActiveBeat === beatIdx && e.targetLane === run.armyLane) {
          resolveParryOnEnemies(run, beatIdx, cb);
          cb?.onEnemyFire?.(e.kind, true);
        }
        // Otherwise leave at `telegraphBeats === 0` until `beatIdx + LATE_PARRY_GRACE_BEATS`
        // so late-window parries still succeed cleanly!
      }
      continue;
    }

    // 3. Cooldown & march forward
    if (e.cooldownBeats > 0) {
      e.cooldownBeats -= 1;
      if (e.kind === 'trooper' && e.row < 2 && e.cooldownBeats % 2 === 0) {
        e.row += 1;
      }
      continue;
    }

    // 4. Start a fresh readable telegraph!
    // Troopers & Bunkers track the player's lane if no hostiles remain in the player's lane
    // (so camping an empty lane can never stall a wave forever!).
    const playerLaneHasHostile = run.enemies.some(
      (u) => u.hp > 0 && u.kind !== 'cell' && (u.lane === run.armyLane || u.kind === 'boss'),
    );
    if (e.kind === 'trooper') {
      if (!playerLaneHasHostile && e.lane !== run.armyLane) {
        // Flanking trooper repositions or fires cross-lane straight at the camping Warband!
        e.targetLane = run.armyLane;
      } else {
        e.targetLane = e.lane;
      }
      e.intent = 'aim_shot';
      e.telegraphBeats = 1;
      e.cooldownBeats = 2;
      telegraphed = telegraphed ?? 'trooper';
    } else if (e.kind === 'bunker') {
      // Twin-cannon bunker swivels to track the Warband if the player camps the other lane!
      e.intent = 'bunker_blast';
      e.targetLane = !playerLaneHasHostile ? run.armyLane : e.lane;
      e.telegraphBeats = 2;
      e.cooldownBeats = 2;
      telegraphed = 'bunker';
    } else if (e.kind === 'mortar') {
      // Aim at player's current lane (unless the other lane already has an unblockable landing then!)
      const desired: LaneSide = run.armyLane;
      if (hasOtherLaneUnblockableOnBeat(run, desired, 2)) {
        e.cooldownBeats = 1;
      } else {
        e.intent = 'mortar_lock';
        e.targetLane = desired;
        e.telegraphBeats = 2; // Paints lane red for 2 beats -> unblockable blast!
        e.cooldownBeats = 3;
        telegraphed = 'mortar';
      }
    } else if (e.kind === 'boss') {
      const step = e.patternStep % 3;
      e.patternStep += 1;
      if (step === 0 || step === 2) {
        // Parriable Plasma Volley on player's lane -> Parry STAGGERS Boss for 3 beats!
        e.intent = 'boss_plasma';
        e.targetLane = run.armyLane;
        e.telegraphBeats = 2;
        e.cooldownBeats = 2;
        telegraphed = 'boss';
      } else {
        // Unblockable Plague Lane Sweep!
        const sweepLane: LaneSide = run.armyLane;
        if (hasOtherLaneUnblockableOnBeat(run, sweepLane, 2)) {
          e.intent = 'boss_plasma';
          e.targetLane = sweepLane;
          e.telegraphBeats = 2;
          e.cooldownBeats = 2;
        } else {
          e.intent = 'boss_sweep';
          e.targetLane = sweepLane;
          e.telegraphBeats = 2;
          e.cooldownBeats = 2;
        }
        telegraphed = 'boss';
      }

      // Occasionally call a flanking Trooper if Boss is alone
      const supportAlive = run.enemies.some((u) => u.hp > 0 && u.kind !== 'boss');
      if (!supportAlive && e.patternStep % 4 === 0 && e.hp > 4) {
        const flankLane: LaneSide = run.armyLane === 'left' ? 'right' : 'left';
        run.enemies.push({
          id: run.nextId++,
          kind: 'trooper',
          lane: flankLane,
          row: 2,
          visualRow: -0.6,
          hp: 2,
          maxHp: 2,
          armored: false,
          intent: 'march',
          telegraphBeats: 0,
          targetLane: flankLane,
          cooldownBeats: 2,
          patternStep: 0,
          hitFlash: 0,
          attackFlash: 0,
        });
      }
    }
  }

  if (telegraphed) cb?.onEnemyTelegraph?.(telegraphed);
  checkWaveOrStageClear(run, meta, cb);
}

/** Resolves any unparried `telegraphBeats === 0` attacks once the late-parry grace window expires. */
function resolvePendingEnemyImpacts(
  run: RhythmRunState,
  meta: MetaSaveState,
  cb?: SimEventCallbacks,
): void {
  if (run.phase !== 'playing') return;
  const pastGrace = run.stageBeat >= run.lastTickedBeat + LATE_PARRY_GRACE_BEATS;
  if (!pastGrace) return;

  for (const e of run.enemies) {
    if (e.hp <= 0 || e.telegraphBeats !== 0) continue;
    const isAttack =
      e.intent === 'aim_shot' ||
      e.intent === 'bunker_blast' ||
      e.intent === 'mortar_lock' ||
      e.intent === 'boss_plasma' ||
      e.intent === 'boss_sweep';
    if (!isAttack) continue;

    const kind = e.intent;
    const targetLane = e.targetLane;
    const tx = laneToX(targetLane);
    const sx = e.kind === 'boss' ? 0.5 : laneToX(e.lane);
    const sy = rowToY(e.row);

    // Clear attack state now that it resolves
    e.intent = 'march';

    if (kind === 'mortar_lock') {
      pushEffect(run, { kind: 'mortar_blast', x: tx, y: 0.58, lane: targetLane, duration: 0.36 });
    } else if (kind === 'boss_sweep') {
      pushEffect(run, { kind: 'boss_beam', x: tx, y: 0.45, lane: targetLane, duration: 0.38 });
    } else {
      pushEffect(run, { kind: 'enemy_shot', x: sx, y: sy, x2: tx, y2: 0.6, duration: 0.22 });
    }

    const hitPlayer = run.armyLane === targetLane;
    cb?.onEnemyFire?.(e.kind, !hitPlayer);
    if (hitPlayer) {
      dealDamageToWarband(run, meta, e.kind, cb);
      if (run.phase !== 'playing') return;
    } else {
      pushJudge(run, 'DODGED!', '#4ade80', laneToX(run.armyLane), 0.54);
      addHeat(run, 6);
    }
  }
}

export function stepRhythmRun(
  run: RhythmRunState,
  meta: MetaSaveState,
  dt: number,
  audioStageBeat?: number,
  cb?: SimEventCallbacks,
): void {
  const safeDt = Math.max(0, Math.min(0.05, dt));
  const visualOffsetBeats = (meta.visualOffsetMs / 1000) * (run.bpm / 60);

  if (run.phase === 'lull') {
    run.stageTime += safeDt;
    if (audioStageBeat !== undefined && Number.isFinite(audioStageBeat)) {
      run.lullLoopBeat = Math.max(run.lullLoopBeat, audioStageBeat);
    } else {
      run.lullLoopBeat += safeDt * (run.bpm / 60);
    }
    run.visualBeat = Math.max(0, run.lullLoopBeat + visualOffsetBeats);
    run.drumSwing = Math.max(0, run.drumSwing - safeDt * 3.5);
    return;
  }

  if (run.phase !== 'playing') {
    run.drumSwing = Math.max(0, run.drumSwing - safeDt * 3.5);
    return;
  }

  run.stageTime += safeDt;
  if (audioStageBeat !== undefined && Number.isFinite(audioStageBeat)) {
    run.stageBeat = Math.max(run.stageBeat, audioStageBeat);
  } else {
    run.stageBeat += safeDt * (run.bpm / 60);
  }
  run.visualBeat = Math.max(0, run.stageBeat + visualOffsetBeats);

  // Smooth visual motion (scroll, warband lane slide, enemy entry/recoil, flashes)
  run.scrollDist += safeDt * (run.bpm / 60) * 0.85;
  const targetLaneVal = run.armyLane === 'left' ? 0 : 1;
  run.armyLaneVisual += (targetLaneVal - run.armyLaneVisual) * Math.min(1, safeDt * 18);
  run.drumSwing = Math.max(0, run.drumSwing - safeDt * 4.4);
  run.drumPerfectFlash = Math.max(0, run.drumPerfectFlash - safeDt * 3.0);
  run.chantBackTimer = Math.max(0, run.chantBackTimer - safeDt);
  run.playerHitFlash = Math.max(0, run.playerHitFlash - safeDt);

  for (const e of run.enemies) {
    e.visualRow += (e.row - e.visualRow) * Math.min(1, safeDt * 9);
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - safeDt);
    if (e.attackFlash > 0) e.attackFlash = Math.max(0, e.attackFlash - safeDt);
  }

  // Advance judges, effects, banner
  for (let i = run.judges.length - 1; i >= 0; i--) {
    const j = run.judges[i];
    if (!j) continue;
    j.age += safeDt;
    if (j.age >= j.life) run.judges.splice(i, 1);
  }
  for (let i = run.effects.length - 1; i >= 0; i--) {
    const fx = run.effects[i];
    if (!fx) continue;
    fx.age += safeDt;
    if (fx.age >= fx.duration) run.effects.splice(i, 1);
  }
  if (run.banner) {
    run.banner.ttl -= safeDt;
    if (run.banner.ttl <= 0) run.banner = null;
  }

  // Step discrete integer beats (bounded guard!)
  const curIntBeat = Math.floor(run.stageBeat);
  let beatGuard = 0;
  while (run.lastTickedBeat < curIntBeat && beatGuard < 8 && run.phase === 'playing') {
    // Resolve any previous beat's unparried impacts before advancing to the next beat
    resolvePendingEnemyImpacts(run, meta, cb);
    if (run.phase !== 'playing') break;
    run.lastTickedBeat += 1;
    tickBoardOnBeat(run, meta, run.lastTickedBeat, cb);
    beatGuard += 1;
  }

  // Also resolve pending impacts as soon as the current beat's grace window closes
  resolvePendingEnemyImpacts(run, meta, cb);
}
