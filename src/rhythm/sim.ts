/**
 * Pure headless Battlefield-as-Note-Highway rhythm engine for Space Orc Rhythm Commander.
 * Zero DOM/Canvas/WebAudio imports so unit tests, validators, and bots run cleanly in Node.
 *
 * Every enemy, plasma orb, bunker hold, twin-drum crash, prison cell, and mortar mine is a
 * transcribed musical note scrolling down Left/Right lanes directly onto the Warband Strike Line.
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
  ChainNode,
  ChartQteSpec,
  FinaleStep,
  LaneSide,
  LiveNote,
  LiveQte,
  MetaSaveState,
  NoteKind,
  NoteLane,
  QteKind,
  RhythmEffect,
  RhythmPhase,
  RhythmRunState,
  StageSongConfig,
} from './types';

export const PERFECT_WINDOW_MS = 78;
export const GOOD_WINDOW_MS = 142;
export const ASSIST_PERFECT_WINDOW_MS = 116;
export const ASSIST_GOOD_WINDOW_MS = 185;
export const CHORD_WINDOW_MS = 85;
/** Beats of visible travel from top horizon down to the Warband Strike Line. */
export const APPROACH_BEATS = 3.0;

/** Warband Morale gauge: what each event costs or restores. */
export const MISS_MORALE = 16;
export const MINE_MORALE = 15;
/** A hold released before its end (within the Good window counts as completed). */
export const DROP_MORALE = 8;
/** Striking (instead of Parrying) an incoming cyan Plasma Orb trades hits. */
export const TRADE_MORALE = 11;
/** Failing a Playfield Rhythm QTE (Mash overrun, broken Chain, Stealth spotted). */
export const QTE_FAIL_MORALE = 15;
export const PERFECT_REFILL = 0.9;
export const GOOD_REFILL = 0.45;
export const CELL_HEAL = 20;
/** A cell smashed at full Morale grows the gauge instead, up to this cap. */
export const CELL_MAX_GROWTH = 10;
export const MAX_MORALE_CAP = 160;
/** Beats of Fever after Overdrive (Fever doubles damage, Heat and Morale refill). */
export const FEVER_BEATS = 8;

export interface SimEventCallbacks {
  onNoteHit?: (kind: NoteKind, lane: NoteLane, judge: BeatJudge, combo: number) => void;
  onHoldComplete?: (lane: NoteLane) => void;
  onNoteMiss?: (kind: NoteKind) => void;
  onTradeHit?: (lane: NoteLane) => void;
  onEmptyTap?: (lane: NoteLane) => void;
  onChantBack?: () => void;
  onOverdrive?: () => void;
  onFinaleBoom?: () => void;
  onQteStep?: (kind: QteKind, progress: number) => void;
  onQteSuccess?: (kind: QteKind) => void;
  onQteFail?: (kind: QteKind) => void;
  onPhaseChange?: (phase: RhythmPhase) => void;
}

// =============================================================================
// Query Helpers
// =============================================================================

export function getCurrentStage(run: RhythmRunState): StageSongConfig {
  return run.stages[run.stageIndex];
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
  const base = lvl === 0 ? 100 : lvl === 1 ? 75 : lvl === 2 ? 62 : 50;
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

export function laneToX(lane: NoteLane): number {
  if (lane === 'left') return 0.31;
  if (lane === 'right') return 0.69;
  return 0.5;
}

export function getActiveQte(run: RhythmRunState): LiveQte | null {
  for (const q of run.qtes) {
    if (q.state === 'active') return q;
  }
  return null;
}

export function isInStealthSilence(run: RhythmRunState): boolean {
  const q = getActiveQte(run);
  return Boolean(q && q.kind === 'stealth' && !q.spotted && run.stageBeat < q.endBeat - 0.55);
}

/** True when the closest active note on `lane` within the Good window is a cyan Plasma Orb. */
export function isPlasmaAwaitingParry(
  run: RhythmRunState,
  lane: LaneSide,
  inputBeat?: number,
): boolean {
  if (run.phase !== 'playing') return false;
  const activeQte = getActiveQte(run);
  if (activeQte) {
    if (activeQte.kind === 'finale') {
      const step = activeQte.steps.find((s) => s.state === 'active');
      return step?.verb === 'parry';
    }
    return false;
  }
  const beat = inputBeat ?? run.stageBeat;
  const msPerBeat = secPerBeat(run) * 1000;
  const goodMs = getGoodWindowMs(run);
  let best: LiveNote | null = null;
  let bestAbs = Infinity;
  for (const n of run.notes) {
    if (n.state !== 'active') continue;
    if (n.lane !== lane && n.lane !== 'both') continue;
    const absMs = Math.abs((beat - n.beat) * msPerBeat);
    if (absMs <= goodMs && absMs < bestAbs) {
      best = n;
      bestAbs = absMs;
    }
  }
  return best?.kind === 'plasma';
}

// =============================================================================
// Internal Helpers
// =============================================================================

function pushJudge(run: RhythmRunState, text: string, color: string, x: number, y: number): void {
  run.judges.push({ id: run.nextId++, text, color, x, y, age: 0, life: 0.62 });
  if (run.judges.length > 10) run.judges.shift();
}

function pushEffect(run: RhythmRunState, fx: Omit<RhythmEffect, 'id' | 'age'>): void {
  run.effects.push({ ...fx, id: run.nextId++, age: 0 });
  if (run.effects.length > 32) run.effects.shift();
}

function setBanner(
  run: RhythmRunState,
  text: string,
  tone: 'info' | 'good' | 'warn',
  ttl = 2.0,
): void {
  run.banner = { text, tone, ttl };
}

function secPerBeat(run: RhythmRunState): number {
  return 60 / Math.max(60, run.bpm);
}

function getPerfectWindowMs(run: RhythmRunState): number {
  const base = run.assistMode ? ASSIST_PERFECT_WINDOW_MS : PERFECT_WINDOW_MS;
  const traitMul = run.commander?.trait.windowMul ?? 1;
  const sharpLvl = boonLevel(run, 'sharp_eyes');
  const sharpAdd = sharpLvl === 1 ? 18 : sharpLvl === 2 ? 30 : sharpLvl >= 3 ? 45 : 0;
  return base * traitMul + sharpAdd;
}

function getGoodWindowMs(run: RhythmRunState): number {
  const base = run.assistMode ? ASSIST_GOOD_WINDOW_MS : GOOD_WINDOW_MS;
  const sharpAdd = boonLevel(run, 'sharp_eyes') * 12;
  return base + sharpAdd;
}

function recordOffsetSample(run: RhythmRunState, signedErrorMs: number): void {
  if (Math.abs(signedErrorMs) > getGoodWindowMs(run)) return;
  run.offsetSamplesMs.push(signedErrorMs);
  if (run.offsetSamplesMs.length > 24) run.offsetSamplesMs.shift();
  if (run.offsetSamplesMs.length >= 12) {
    const avg = run.offsetSamplesMs.reduce((s, v) => s + v, 0) / run.offsetSamplesMs.length;
    run.suggestedOffsetDeltaMs = Math.abs(avg) >= 25 ? Math.round(avg / 5) * 5 : null;
  }
}

function addHeat(run: RhythmRunState, amount: number): void {
  const mul = (run.commanderSpec.heatGainMul ?? 1) * (run.commander?.trait.heatGainMul ?? 1);
  run.heat = Math.max(0, Math.min(100, run.heat + amount * mul));
}

function addScrap(run: RhythmRunState, base: number): void {
  const breachMul = run.bossHp === 0 && run.phase === 'playing' ? 2 : 1;
  const mul =
    (run.commander?.trait.scrapMul ?? 1) * (familyCount(run, 'cunning') >= 2 ? 1.2 : 1) * breachMul;
  run.scrapPot += Math.max(1, Math.round(base * mul));
}

function damageBoss(run: RhythmRunState, amount: number, staggerSec = 0): void {
  const prevHp = run.bossHp;
  const staggerMul = run.bossStaggerTimer > 0 ? 1.5 : 1;
  const feverMul = run.feverBeatsLeft > 0 ? 2 : 1;
  const dmg = Math.max(1, Math.round(amount * staggerMul * feverMul));
  run.bossHp = Math.max(0, run.bossHp - dmg);
  run.bossHitFlash = 0.14;
  if (staggerSec > 0) {
    run.bossStaggerTimer = Math.max(run.bossStaggerTimer, staggerSec);
  }
  // Depleting Bastion / Boss HP pays out a real mid-song Breach jackpot + 2× Scrap plunder!
  if (prevHp > 0 && run.bossHp === 0 && run.phase === 'playing') {
    const stage = getCurrentStage(run);
    const bounty = run.stageIndex === 0 ? 30 : run.stageIndex === 1 ? 50 : 80;
    run.scrapPot += bounty;
    healMorale(run, 12);
    pushEffect(run, { kind: 'overdrive_drop', x: 0.5, y: 0.28, duration: 0.65 });
    pushJudge(
      run,
      stage.hasBoss ? 'SOVEREIGN BROKEN!!' : 'BASTION BREACHED!!',
      '#facc15',
      0.5,
      0.42,
    );
    setBanner(run, `${stage.bossLabel} BREACHED! +⚙${bounty} · 2× SCRAP PLUNDER!`, 'good', 2.6);
  }
}

function healMorale(run: RhythmRunState, amount: number): void {
  run.morale = Math.min(run.maxMorale, run.morale + amount);
}

function applyWarbandDamage(
  run: RhythmRunState,
  meta: MetaSaveState,
  x: number,
  reasonLabel: string,
  moraleLoss: number,
  cb?: SimEventCallbacks,
): boolean {
  if (run.phase !== 'playing') return false;

  // Iron Groove boon auto-shields first misses (protects Morale, combo AND accuracy!).
  if (run.shieldSavesLeft > 0) {
    run.shieldSavesLeft -= 1;
    pushJudge(run, 'GROOVE SHIELD!', '#a855f7', x, 0.56);
    return false;
  }

  run.morale = Math.max(0, run.morale - moraleLoss);
  run.combo = 0;
  run.chantStreak = 0;
  run.playerHitFlash = 0.28;
  run.missDuckTimer = 0.42;
  run.heat = Math.max(0, run.heat - 10);
  pushJudge(run, reasonLabel, '#ef4444', x, 0.56);

  if (run.morale <= 0) {
    run.starsEarned = 0;
    run.bankedPayout = Math.round(run.scrapPot * getSalvageRatio(meta));
    bankRunReward(meta, run.bankedPayout, false, 0, run.difficultyTier);
    run.phase = 'defeat';
    cb?.onPhaseChange?.('defeat');
  }
  return true;
}

function registerSuccessfulHit(
  run: RhythmRunState,
  note: LiveNote,
  rawGrade: 'perfect' | 'good',
  errorMs: number,
  cb?: SimEventCallbacks,
): 'perfect' | 'good' {
  // Check alternating lane switch for Cunning 3pc / Flank Lightning / Grim-Stalker!
  const hitLane: LaneSide | null = note.lane === 'both' ? null : note.lane;
  const switched = hitLane !== null && run.lastHitLane !== null && hitLane !== run.lastHitLane;
  if (hitLane !== null) {
    run.lastHitLane = hitLane;
    run.armyLane = hitLane;
  }

  let grade: 'perfect' | 'good' = rawGrade;
  if (switched && familyCount(run, 'cunning') >= 3) {
    grade = 'perfect';
  }

  recordOffsetSample(run, errorMs);
  if (grade === 'perfect') {
    run.perfects += 1;
    run.drumPerfectFlash = 0.36;
  } else {
    run.goods += 1;
  }

  run.combo += 1;
  run.chantStreak += 1;
  if (run.combo > run.maxCombo) run.maxCombo = run.combo;
  run.drumSwing = 1.0;

  const nx = laneToX(note.lane);
  const perf = grade === 'perfect';

  // Boss damage + Heat + Scrap per note kind
  let bossDmg = perf ? 3 : 2;
  let heatGain = perf ? 6 : 3;
  let scrapGain = perf ? 2 : 1;

  if (run.commanderSpec.starterPerk === 'cleave_power' && perf) bossDmg += 1;
  if (familyCount(run, 'brutality') >= 2 && perf) bossDmg = Math.ceil(bossDmg * 1.25);
  if (perf) scrapGain += boonLevel(run, 'scrap_magnet') * 2;

  // Flank switch bonuses (Grim-Stalker + Flank Lightning boon!)
  if (switched) {
    if (run.commanderSpec.starterPerk === 'flank_switch') {
      bossDmg += 1;
      heatGain += 3;
    }
    const flLvl = boonLevel(run, 'flank_lightning');
    if (flLvl > 0) {
      bossDmg += flLvl;
      heatGain += flLvl === 1 ? 3 : flLvl === 2 ? 5 : 8;
    }
  }

  // Heavy Gunners boon: every 4th Perfect fires a bonus Boss barrage!
  const gunLvl = boonLevel(run, 'gunner_stem');
  if (gunLvl > 0 && perf && run.perfects % 4 === 0) {
    bossDmg += 1 + gunLvl * 2;
    pushEffect(run, {
      kind: 'boss_tracer',
      x: nx + 0.08,
      y: 0.62,
      x2: 0.5,
      y2: 0.28,
      duration: 0.2,
    });
  }

  if (note.kind === 'cell') {
    run.rescuedCells += 1;
    if (run.morale >= run.maxMorale) {
      run.maxMorale = Math.min(MAX_MORALE_CAP, run.maxMorale + CELL_MAX_GROWTH);
    }
    healMorale(run, CELL_HEAL);
    heatGain += 18;
    scrapGain += 14 + boonLevel(run, 'scrap_magnet') * 10;
    pushEffect(run, { kind: 'cell_freed', x: nx, y: 0.6, duration: 0.5 });
    pushJudge(run, `ORC FREED! +${CELL_HEAL}`, '#4ade80', nx, 0.52);
  } else if (note.kind === 'plasma') {
    const pLvl = boonLevel(run, 'parry_surge');
    const mult = pLvl === 0 ? 1 : pLvl + 1;
    bossDmg = (perf ? 5 : 3) * mult;
    heatGain += pLvl >= 2 ? 20 : 10;
    damageBoss(run, bossDmg, 2.2);
    pushEffect(run, { kind: 'parry_beam', x: nx, y: 0.62, x2: 0.5, y2: 0.27, duration: 0.28 });
    pushJudge(run, perf ? 'PERFECT PARRY!' : 'PARRY!', '#7dd3fc', nx, 0.53);
    if (pLvl >= 3 && perf) {
      healMorale(run, 8);
    }
  } else if (note.kind === 'both') {
    const duLvl = boonLevel(run, 'double_up');
    bossDmg += 3 + (duLvl > 0 ? 1 + duLvl * 3 : 0);
    const duHeatBonus = duLvl === 1 ? 10 : duLvl === 2 ? 16 : duLvl >= 3 ? 24 : 0;
    heatGain += 10 + duHeatBonus;
    if (run.commanderSpec.starterPerk === 'hold_overcharge') heatGain += 6;
    damageBoss(run, bossDmg, 1.5);
    pushEffect(run, { kind: 'both_shockwave', x: 0.5, y: 0.62, duration: 0.34 });
    pushJudge(run, perf ? 'MEGA SLAM!!' : 'DOUBLE SLAM!', '#fef08a', 0.5, 0.52);
    if (familyCount(run, 'brutality') >= 3) {
      for (const m of run.notes) {
        if (m.state === 'active' && m.kind === 'mine' && Math.abs(m.beat - note.beat) <= 2) {
          m.state = 'dodged';
        }
      }
    }
  } else if (note.kind === 'mine') {
    // Smashed via Hazard Smasher boon!
    const hsLvl = boonLevel(run, 'hazard_smasher');
    bossDmg += 1 + hsLvl * 2;
    heatGain += 8 + hsLvl * 7;
    scrapGain += 6;
    damageBoss(run, bossDmg, 0.8);
    pushEffect(run, { kind: 'hit_burst', x: nx, y: 0.62, duration: 0.3 });
    pushJudge(run, 'MINE SMASHED!!', '#f97316', nx, 0.52);
  } else {
    // Standard Trooper or Hold head
    damageBoss(run, bossDmg, 0);
    pushEffect(run, { kind: 'hit_burst', x: nx, y: 0.62, duration: 0.24 });
    pushEffect(run, { kind: 'boss_tracer', x: nx, y: 0.62, x2: 0.5, y2: 0.28, duration: 0.16 });
    pushJudge(
      run,
      note.kind === 'hold' ? 'HOLDING!' : perf ? 'PERFECT!' : 'GOOD',
      perf ? '#fef08a' : '#86efac',
      nx,
      0.54,
    );
  }

  // Every hit refills Morale a little; Fever doubles the refill and the Heat.
  const fever = run.feverBeatsLeft > 0 ? 2 : 1;
  healMorale(run, (perf ? PERFECT_REFILL : GOOD_REFILL) * fever);
  addHeat(run, heatGain * fever);
  addScrap(run, scrapGain);

  // Warband Chant-Back every 12 hits (or 8 with Rhythm 3pc synergy!)
  const chantReq = familyCount(run, 'rhythm') >= 3 ? 8 : 12;
  if (run.chantStreak >= chantReq) {
    run.chantStreak = 0;
    run.chantBackTimer = 0.72;
    addHeat(run, 10);
    pushEffect(run, { kind: 'chant_back', x: 0.5, y: 0.62, duration: 0.5 });
    pushJudge(run, 'WAAAGH CHANT!', '#4ade80', 0.5, 0.48);
    cb?.onChantBack?.();
    const vcLvl = boonLevel(run, 'vamp_chant');
    if (vcLvl > 0) {
      healMorale(run, 12);
      if (vcLvl >= 2) damageBoss(run, (vcLvl - 1) * 4, 1.0);
    }
  }

  cb?.onNoteHit?.(note.kind, note.lane, grade, run.combo);
  return grade;
}

// =============================================================================
// Run Lifecycle & Stage Setup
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
    stageBeat: 0,
    visualBeat: 0,
    stageTime: 0,
    bpm: stages[0].bpm,

    notes: [],
    qtes: [],
    morale: defaultSpec.startingMorale,
    maxMorale: defaultSpec.startingMorale,
    bossHp: 150,
    bossMaxHp: 150,
    bossStaggerTimer: 0,
    bossHitFlash: 0,

    armyLane: 'left',
    armyLaneVisual: 0,
    leftHeld: false,
    rightHeld: false,
    leftFlash: 0,
    rightFlash: 0,
    parryFlash: 0,
    lastLeftPressBeat: -99,
    lastRightPressBeat: -99,
    lastHitLane: null,

    scrollDist: 0,
    heat: getStartingHeat(meta),
    feverBeatsLeft: 0,
    combo: 0,
    maxCombo: 0,
    perfects: 0,
    goods: 0,
    misses: 0,
    chantStreak: 0,
    drumSwing: 0,
    drumPerfectFlash: 0,
    chantBackTimer: 0,
    playerHitFlash: 0,
    missDuckTimer: 0,
    lastSectionLabel: '',

    rescuedCells: 0,
    boons: [],
    boonLevels: {},
    lullOffer: [],
    microBoons: [],
    stageStartJudged: { perfects: 0, goods: 0, misses: 0 },
    shieldSavesLeft: 0,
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
  const totalMorale = spec.startingMorale + (picked.trait.bonusMorale ?? 0);
  run.maxMorale = totalMorale;
  run.morale = totalMorale;
  run.heat = getStartingHeat(meta);

  if (picked.trait.bonusBpm) {
    const adjusted = buildCampaignStages(run.seed, run.difficultyTier, picked.trait.bonusBpm);
    (run as { stages: readonly [StageSongConfig, StageSongConfig, StageSongConfig] }).stages =
      adjusted;
  }

  enterStage(run, 0, cb);
}

function enterStage(run: RhythmRunState, stageIdx: 0 | 1 | 2, cb?: SimEventCallbacks): void {
  run.stageIndex = stageIdx;
  const stage = run.stages[stageIdx];
  run.bpm = stage.bpm;
  run.stageBeat = 0;
  run.visualBeat = 0;
  run.stageTime = 0;
  run.leftHeld = false;
  run.rightHeld = false;
  run.leftFlash = 0;
  run.rightFlash = 0;
  run.parryFlash = 0;
  run.lastLeftPressBeat = -99;
  run.lastRightPressBeat = -99;
  run.lastHitLane = null;
  run.feverBeatsLeft = 0;
  run.bossStaggerTimer = 0;
  run.bossHitFlash = 0;
  run.missDuckTimer = 0;
  run.lastSectionLabel = '';
  run.shieldSavesLeft = boonLevel(run, 'iron_groove') * 2;
  run.stageStartJudged = {
    perfects: run.perfects,
    goods: run.goods,
    misses: run.misses,
  };

  run.notes = stage.notes.map((spec) => ({
    id: run.nextId++,
    beat: spec.beat,
    lane: spec.lane,
    kind: spec.kind,
    duration: spec.duration ?? 0,
    state: 'active',
    grade: null,
    holdProgress: 0,
  }));

  run.qtes = stage.qtes.map((spec) => instantiateLiveQte(run, spec));

  const hitNotes = run.notes.filter((n) => n.kind !== 'mine').length;
  run.bossMaxHp = Math.max(120, Math.round(hitNotes * 3.4));
  run.bossHp = run.bossMaxHp;
  run.phase = 'playing';
  setBanner(run, `${stage.title} · ${stage.bpm} BPM`, 'info', 2.2);
  cb?.onPhaseChange?.('playing');
}

function instantiateLiveQte(run: RhythmRunState, spec: ChartQteSpec): LiveQte {
  const nodes: ChainNode[] = [];
  if (spec.kind === 'chain') {
    const count = Math.max(3, Math.min(4, spec.chainNodes ?? 3));
    const startLeft = !spec.mirrored;
    for (let i = 0; i < count; i++) {
      const isLeft = i % 2 === 0 ? startLeft : !startLeft;
      const t = count <= 1 ? 0.5 : i / (count - 1);
      nodes.push({
        x: isLeft ? 0.3 : 0.7,
        y: 0.34 + t * 0.22,
        lane: isLeft ? 'left' : 'right',
        hit: false,
      });
    }
  }
  const steps: FinaleStep[] =
    spec.kind === 'finale'
      ? [
          { beat: spec.startBeat + 2, verb: 'left', label: 'LOCK!', state: 'active' },
          { beat: spec.startBeat + 5, verb: 'right', label: 'ARM!', state: 'active' },
          { beat: spec.startBeat + 8, verb: 'parry', label: 'PAINT!', state: 'active' },
          { beat: spec.startBeat + 11, verb: 'both', label: 'DETONATE!!', state: 'active' },
        ]
      : [];
  const assistEase = run.assistMode ? 2 : 0;
  return {
    id: run.nextId++,
    kind: spec.kind,
    startBeat: spec.startBeat,
    endBeat: spec.endBeat,
    label: spec.label,
    state: 'upcoming',
    hits: 0,
    targetHits: Math.max(4, (spec.targetHits ?? 8) - assistEase),
    nodes,
    spotted: false,
    steps,
  };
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
  enterStage(run, Math.min(2, run.stageIndex + 1) as 0 | 1 | 2, cb);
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
// Playfield Rhythm QTE Resolution (Mash Clash, Zigzag Chain, Stealth, Big Finale)
// =============================================================================

function completeChainQte(run: RhythmRunState, q: LiveQte, cb?: SimEventCallbacks): void {
  if (q.state !== 'active') return;
  q.state = 'succeeded';
  run.perfects += 1;
  run.combo += q.nodes.length;
  if (run.combo > run.maxCombo) run.maxCombo = run.combo;
  run.drumSwing = 1;
  run.drumPerfectFlash = 0.4;
  damageBoss(run, 18, 2.0);
  addHeat(run, 20);
  addScrap(run, 22);
  healMorale(run, 4);
  pushEffect(run, { kind: 'both_shockwave', x: 0.5, y: 0.46, duration: 0.42 });
  pushJudge(run, 'CHAIN WIPE!!', '#38bdf8', 0.5, 0.44);
  cb?.onQteSuccess?.('chain');
}

function advanceChainNode(
  run: RhythmRunState,
  q: LiveQte,
  nodeIndex: number,
  cb?: SimEventCallbacks,
): void {
  const node = q.nodes[nodeIndex];
  if (!node || node.hit) return;
  const prev = q.nodes.find((n, idx) => idx < nodeIndex && n.hit);
  node.hit = true;
  run.armyLane = node.lane;
  run.drumSwing = 0.85;
  if (prev) {
    pushEffect(run, {
      kind: 'chain_arc',
      x: prev.x,
      y: prev.y,
      x2: node.x,
      y2: node.y,
      duration: 0.45,
    });
  }
  pushEffect(run, { kind: 'hit_burst', x: node.x, y: node.y, duration: 0.25 });
  const doneCount = q.nodes.filter((n) => n.hit).length;
  cb?.onQteStep?.('chain', doneCount / Math.max(1, q.nodes.length));
  if (doneCount >= q.nodes.length) {
    completeChainQte(run, q, cb);
  }
}

function triggerStealthSpotted(
  run: RhythmRunState,
  meta: MetaSaveState,
  q: LiveQte,
  cb?: SimEventCallbacks,
): void {
  if (q.spotted || q.state !== 'active') return;
  q.spotted = true;
  q.state = 'failed';
  const hurt = applyWarbandDamage(run, meta, 0.5, 'SPOTTED!!', QTE_FAIL_MORALE, cb);
  if (hurt) run.misses += 1;
  setBanner(run, 'SEARCHLIGHT ALARM! COVER BLOWN!', 'warn', 1.8);
  cb?.onQteFail?.('stealth');
}

function triggerStealthAmbush(run: RhythmRunState, q: LiveQte, cb?: SimEventCallbacks): void {
  if (q.state !== 'active' || q.spotted) return;
  q.state = 'succeeded';
  run.perfects += 1;
  run.combo += 2;
  if (run.combo > run.maxCombo) run.maxCombo = run.combo;
  run.rescuedCells += 1;
  if (run.morale >= run.maxMorale) {
    run.maxMorale = Math.min(MAX_MORALE_CAP, run.maxMorale + CELL_MAX_GROWTH);
  }
  healMorale(run, CELL_HEAL);
  damageBoss(run, 18, 2.2);
  addHeat(run, 20);
  addScrap(run, 25);
  pushEffect(run, { kind: 'stealth_ambush', x: 0.5, y: 0.56, duration: 0.55 });
  pushJudge(run, 'AMBUSH BREACH!! +20', '#4ade80', 0.5, 0.46);
  setBanner(run, 'SILENT AMBUSH! ORC ALLY FREED!', 'good', 2.0);
  cb?.onQteSuccess?.('stealth');
}

function handleActiveQteInput(
  run: RhythmRunState,
  meta: MetaSaveState,
  q: LiveQte,
  verb: 'left' | 'right' | 'both' | 'parry',
  beat: number,
  cb?: SimEventCallbacks,
): BeatJudge | null {
  const msPerBeat = secPerBeat(run) * 1000;
  const goodMs = getGoodWindowMs(run);
  const perfMs = getPerfectWindowMs(run);

  if (q.kind === 'mash') {
    q.hits += 1;
    run.drumSwing = 1;
    const hitX = verb === 'left' ? 0.34 : verb === 'right' ? 0.66 : 0.5;
    pushEffect(run, { kind: 'clash_burst', x: hitX, y: 0.56, duration: 0.22 });
    cb?.onQteStep?.('mash', Math.min(1, q.hits / Math.max(1, q.targetHits)));
    if (q.hits >= q.targetHits) {
      q.state = 'succeeded';
      run.perfects += 1;
      run.combo += 3;
      if (run.combo > run.maxCombo) run.maxCombo = run.combo;
      damageBoss(run, 24, 2.4);
      addHeat(run, 22);
      addScrap(run, 25);
      healMorale(run, 6);
      pushEffect(run, { kind: 'overdrive_drop', x: 0.5, y: 0.5, duration: 0.55 });
      pushJudge(run, 'CLASH SHATTERED!!', '#fef08a', 0.5, 0.45);
      cb?.onQteSuccess?.('mash');
      return 'perfect';
    }
    return 'good';
  }

  if (q.kind === 'chain') {
    const nextIdx = q.nodes.findIndex((n) => !n.hit);
    if (nextIdx >= 0) {
      const nextNode = q.nodes[nextIdx];
      if (nextNode && (verb === 'both' || verb === 'parry' || nextNode.lane === verb)) {
        advanceChainNode(run, q, nextIdx, cb);
        return 'perfect';
      }
    }
    cb?.onEmptyTap?.(verb === 'parry' ? 'both' : verb);
    return null;
  }

  if (q.kind === 'stealth') {
    const ambushWindowMs = goodMs * 1.45;
    const distMs = Math.abs((beat - q.endBeat) * msPerBeat);
    if (distMs <= ambushWindowMs) {
      triggerStealthAmbush(run, q, cb);
      return 'perfect';
    }
    // Tapped during the hands-off searchlight sweep!
    if (beat >= q.startBeat && beat < q.endBeat) {
      triggerStealthSpotted(run, meta, q, cb);
      return 'miss';
    }
    return null;
  }

  if (q.kind === 'finale') {
    const stepWindowMs = goodMs * 1.4;
    let bestStep: FinaleStep | null = null;
    let bestAbs = Infinity;
    for (const s of q.steps) {
      if (s.state !== 'active') continue;
      const absMs = Math.abs((beat - s.beat) * msPerBeat);
      if (absMs <= stepWindowMs && absMs < bestAbs) {
        bestStep = s;
        bestAbs = absMs;
      }
    }
    if (!bestStep) {
      cb?.onEmptyTap?.(verb === 'parry' ? 'both' : verb);
      return null;
    }
    const verbMatch =
      bestStep.verb === verb ||
      (bestStep.verb === 'parry' && verb === 'both') ||
      (bestStep.verb === 'both' && verb === 'parry');
    if (!verbMatch) {
      pushJudge(run, `USE ${bestStep.verb.toUpperCase()}!`, '#f97316', 0.5, 0.48);
      cb?.onTradeHit?.(verb === 'parry' ? 'both' : verb);
      return null;
    }
    bestStep.state = 'hit';
    const grade: 'perfect' | 'good' = bestAbs <= perfMs * 1.25 ? 'perfect' : 'good';
    if (grade === 'perfect') run.perfects += 1;
    else run.goods += 1;
    run.combo += 1;
    if (run.combo > run.maxCombo) run.maxCombo = run.combo;
    run.drumSwing = 1;
    run.drumPerfectFlash = 0.45;
    const stepIdx = q.steps.indexOf(bestStep);
    damageBoss(run, bestStep.label === 'DETONATE!!' ? 40 : 12, 2.0);
    addHeat(run, 15);
    addScrap(run, bestStep.label === 'DETONATE!!' ? 50 : 12);
    healMorale(run, 2);
    if (bestStep.label === 'DETONATE!!') {
      q.state = 'succeeded';
      run.bossHp = 0;
      pushEffect(run, { kind: 'finale_nuke', x: 0.5, y: 0.34, duration: 1.0 });
      pushJudge(run, 'WAR GOD NUKE!!', '#fef08a', 0.5, 0.42);
      cb?.onFinaleBoom?.();
      cb?.onQteSuccess?.('finale');
    } else if (bestStep.verb === 'parry') {
      pushEffect(run, { kind: 'parry_beam', x: 0.5, y: 0.62, x2: 0.5, y2: 0.27, duration: 0.38 });
      pushJudge(run, `${bestStep.label} REFLECTED!`, '#7dd3fc', 0.5, 0.45);
      cb?.onQteStep?.('finale', (stepIdx + 1) / q.steps.length);
    } else {
      pushEffect(run, {
        kind: 'hit_burst',
        x: bestStep.verb === 'left' ? 0.31 : 0.69,
        y: 0.58,
        duration: 0.35,
      });
      pushJudge(run, `${bestStep.label} READY!`, '#facc15', 0.5, 0.45);
      cb?.onQteStep?.('finale', (stepIdx + 1) / q.steps.length);
    }
    return grade;
  }

  return null;
}

/** Called on touch/mouse drag across the playfield during an active Zigzag Chain QTE. */
export function swipeChainPoint(
  run: RhythmRunState,
  nx: number,
  ny: number,
  cb?: SimEventCallbacks,
): boolean {
  if (run.phase !== 'playing') return false;
  const q = getActiveQte(run);
  if (!q || q.kind !== 'chain') return false;
  const nextIdx = q.nodes.findIndex((n) => !n.hit);
  if (nextIdx < 0) return false;
  const target = q.nodes[nextIdx];
  if (!target) return false;
  const dist = Math.hypot(nx - target.x, ny - target.y);
  if (dist <= 0.19) {
    advanceChainNode(run, q, nextIdx, cb);
    return true;
  }
  return false;
}

// =============================================================================
// Highway Input Actions: STRIKE (LEFT/RIGHT), PARRY (↑ / Center), BOTH & OVERDRIVE
// =============================================================================

export function pressParryInput(
  run: RhythmRunState,
  meta: MetaSaveState,
  laneHint: NoteLane = 'both',
  inputBeat?: number,
  cb?: SimEventCallbacks,
): BeatJudge | null {
  if (run.phase !== 'playing') return null;
  const beat = inputBeat ?? run.stageBeat;
  const msPerBeat = secPerBeat(run) * 1000;
  const perfMs = getPerfectWindowMs(run);
  const goodMs = getGoodWindowMs(run);

  run.parryFlash = 1;
  if (laneHint === 'left') {
    run.leftFlash = 1;
    run.armyLane = 'left';
  } else if (laneHint === 'right') {
    run.rightFlash = 1;
    run.armyLane = 'right';
  } else {
    run.leftFlash = 1;
    run.rightFlash = 1;
  }

  const activeQte = getActiveQte(run);
  if (activeQte) {
    return handleActiveQteInput(run, meta, activeQte, 'parry', beat, cb);
  }

  // Find closest active cyan Plasma Orb (or golden BOTH bar if center PARRY/SLAM pad was tapped!)
  let best: LiveNote | null = null;
  let bestAbsMs = Infinity;
  let bestSignedMs = 0;

  for (const n of run.notes) {
    if (n.state !== 'active') continue;
    const isPlasmaMatch = n.kind === 'plasma' && (laneHint === 'both' || n.lane === laneHint);
    const isBothMatch = n.kind === 'both' && laneHint === 'both';
    if (!isPlasmaMatch && !isBothMatch) continue;
    const signedMs = (beat - n.beat) * msPerBeat;
    const absMs = Math.abs(signedMs);
    if (absMs <= goodMs && absMs < bestAbsMs) {
      best = n;
      bestAbsMs = absMs;
      bestSignedMs = signedMs;
    }
  }

  if (!best) {
    run.drumSwing = Math.max(run.drumSwing, 0.55);
    cb?.onEmptyTap?.('both');
    return null;
  }

  const rawGrade: 'perfect' | 'good' = bestAbsMs <= perfMs ? 'perfect' : 'good';
  best.state = 'hit';
  best.grade = rawGrade;
  return registerSuccessfulHit(run, best, rawGrade, bestSignedMs, cb);
}

export function pressLaneInput(
  run: RhythmRunState,
  meta: MetaSaveState,
  lane: NoteLane,
  inputBeat?: number,
  cb?: SimEventCallbacks,
): BeatJudge | null {
  if (run.phase !== 'playing') return null;
  if (lane === 'both') {
    return pressParryInput(run, meta, 'both', inputBeat, cb);
  }

  const beat = inputBeat ?? run.stageBeat;
  const msPerBeat = secPerBeat(run) * 1000;
  const perfMs = getPerfectWindowMs(run);
  const goodMs = getGoodWindowMs(run);

  // Track held pads & receptor flash
  if (lane === 'left') {
    run.leftHeld = true;
    run.leftFlash = 1;
    run.lastLeftPressBeat = beat;
    run.armyLane = 'left';
  } else {
    run.rightHeld = true;
    run.rightFlash = 1;
    run.lastRightPressBeat = beat;
    run.armyLane = 'right';
  }

  const activeQte = getActiveQte(run);
  if (activeQte) {
    const chordQte =
      (lane === 'left' && Math.abs(beat - run.lastRightPressBeat) * msPerBeat <= CHORD_WINDOW_MS) ||
      (lane === 'right' && Math.abs(beat - run.lastLeftPressBeat) * msPerBeat <= CHORD_WINDOW_MS);
    return handleActiveQteInput(run, meta, activeQte, chordQte ? 'both' : lane, beat, cb);
  }

  // Check if two thumbs pressed LEFT + RIGHT within CHORD_WINDOW_MS -> qualifies as a `both` chord!
  const chordReady =
    (lane === 'left' &&
      (run.rightHeld || Math.abs(beat - run.lastRightPressBeat) * msPerBeat <= CHORD_WINDOW_MS)) ||
    (lane === 'right' &&
      (run.leftHeld || Math.abs(beat - run.lastLeftPressBeat) * msPerBeat <= CHORD_WINDOW_MS));

  // Find the closest active note matching this lane within `goodMs`
  let best: LiveNote | null = null;
  let bestAbsMs = Infinity;
  let bestSignedMs = 0;

  for (const n of run.notes) {
    if (n.state !== 'active') continue;
    const laneMatch = n.lane === 'both' ? chordReady : n.lane === lane;
    if (!laneMatch) continue;
    const signedMs = (beat - n.beat) * msPerBeat;
    const absMs = Math.abs(signedMs);
    if (absMs <= goodMs && absMs < bestAbsMs) {
      best = n;
      bestAbsMs = absMs;
      bestSignedMs = signedMs;
    }
  }

  if (!best) {
    // Clean empty-lane cleave (never punishes tapping an empty road!)
    run.drumSwing = Math.max(run.drumSwing, 0.55);
    cb?.onEmptyTap?.(lane);
    return null;
  }

  // Wrong-verb TRADE on cyan Plasma Orb: striking instead of flicking UP / Parrying trades hits!
  if (best.kind === 'plasma') {
    damageBoss(run, 1, 0);
    pushEffect(run, { kind: 'hit_burst', x: laneToX(best.lane), y: 0.62, duration: 0.25 });
    const hurt = applyWarbandDamage(run, meta, laneToX(best.lane), 'PARRY IT! ↑', TRADE_MORALE, cb);
    if (hurt) {
      best.state = 'missed';
      best.grade = 'miss';
      run.misses += 1;
      cb?.onTradeHit?.(lane);
      return 'miss';
    }
    best.state = 'dodged';
    return null;
  }

  // Handle Red Spiked Mortar MINE!
  if (best.kind === 'mine') {
    const canSmash = hasBoon(run, 'hazard_smasher') && bestAbsMs <= perfMs;
    if (canSmash) {
      best.state = 'hit';
      best.grade = 'perfect';
      return registerSuccessfulHit(run, best, 'perfect', bestSignedMs, cb);
    }
    pushEffect(run, { kind: 'mine_boom', x: laneToX(best.lane), y: 0.62, duration: 0.4 });
    const hurt = applyWarbandDamage(run, meta, laneToX(best.lane), 'MINE BOOM!', MINE_MORALE, cb);
    if (hurt) {
      best.state = 'missed';
      best.grade = 'miss';
      run.misses += 1;
      cb?.onNoteMiss?.('mine');
      return 'miss';
    }
    best.state = 'dodged';
    return null;
  }

  const rawGrade: 'perfect' | 'good' = bestAbsMs <= perfMs ? 'perfect' : 'good';
  if (best.kind === 'hold' && best.duration > 0) {
    best.state = 'holding';
    best.grade = rawGrade;
    best.holdProgress = 0;
    return registerSuccessfulHit(run, best, rawGrade, bestSignedMs, cb);
  }

  best.state = 'hit';
  best.grade = rawGrade;
  return registerSuccessfulHit(run, best, rawGrade, bestSignedMs, cb);
}

/**
 * A lane released while the run is paused (audio stalled): clear the held state so the lane
 * can't stay stuck "held" (auto-completing holds, turning single presses into chords), and
 * end any hold on that lane without judging it, since there was no beat to judge against.
 */
export function releaseLaneWhilePaused(run: RhythmRunState, lane: LaneSide): void {
  if (lane === 'left') run.leftHeld = false;
  else run.rightHeld = false;
  for (const n of run.notes) {
    if (n.state === 'holding' && n.lane === lane) n.state = 'dodged';
  }
}

export function releaseLaneInput(
  run: RhythmRunState,
  meta: MetaSaveState,
  lane: LaneSide,
  inputBeat?: number,
  cb?: SimEventCallbacks,
): void {
  if (lane === 'left') run.leftHeld = false;
  else run.rightHeld = false;
  if (run.phase !== 'playing') return;

  const beat = inputBeat ?? run.stageBeat;
  const msPerBeat = secPerBeat(run) * 1000;
  const goodMs = getGoodWindowMs(run);

  for (const n of run.notes) {
    if (n.state !== 'holding' || n.lane !== lane) continue;
    const endBeat = n.beat + n.duration;
    const remainingMs = (endBeat - beat) * msPerBeat;
    if (remainingMs <= goodMs) {
      completeHoldNote(run, n, cb);
    } else {
      dropHoldNote(run, meta, n, cb);
      if (run.phase !== 'playing') return;
    }
  }
}

/** A hold let go before its end: the tail counts as a miss unless shielded. */
function dropHoldNote(
  run: RhythmRunState,
  meta: MetaSaveState,
  note: LiveNote,
  cb?: SimEventCallbacks,
): void {
  if (note.state !== 'holding') return;
  const hurt = applyWarbandDamage(run, meta, laneToX(note.lane), 'DROPPED!', DROP_MORALE, cb);
  if (hurt) {
    note.state = 'missed';
    note.grade = 'miss';
    run.misses += 1;
    cb?.onNoteMiss?.(note.kind);
  } else {
    note.state = 'dodged';
  }
}

function completeHoldNote(run: RhythmRunState, note: LiveNote, cb?: SimEventCallbacks): void {
  if (note.state !== 'holding') return;
  note.state = 'hit';
  note.holdProgress = 1;
  const chLvl = boonLevel(run, 'chainsaw_hold');
  const chHeatBonus = chLvl === 1 ? 15 : chLvl === 2 ? 25 : chLvl >= 3 ? 35 : 0;
  const bonusHeat =
    10 + chHeatBonus + (run.commanderSpec.starterPerk === 'hold_overcharge' ? 8 : 0);
  const bonusDmg = chLvl > 0 ? 10 + (chLvl - 1) * 4 : 5;
  addHeat(run, bonusHeat);
  addScrap(run, 5);
  damageBoss(run, bonusDmg, 1.4);
  pushEffect(run, { kind: 'hit_burst', x: laneToX(note.lane), y: 0.6, duration: 0.36 });
  pushJudge(run, 'BREACHED!!', '#fef08a', laneToX(note.lane), 0.51);
  cb?.onHoldComplete?.(note.lane);
}

export function triggerOverdrive(run: RhythmRunState, cb?: SimEventCallbacks): boolean {
  if (run.phase !== 'playing') return false;
  if (run.heat < getOverdriveThreshold(run)) return false;

  run.heat = 0;
  // Overdrive scores rather than plays for you: a Fever window where every hit counts double.
  run.feverBeatsLeft = FEVER_BEATS + boonLevel(run, 'fever_surge') * 4;
  damageBoss(run, 18, 2.5);
  pushEffect(run, { kind: 'overdrive_drop', x: 0.5, y: 0.4, duration: 0.65 });
  pushJudge(run, 'OVERDRIVE ROK-DROP!!', '#f97316', 0.5, 0.44);
  cb?.onOverdrive?.();
  return true;
}

// =============================================================================
// Per-Frame Step (Scrolls Song, Completes Holds, Catches Missed Notes & Stage End)
// =============================================================================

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

  const prevBeat = run.stageBeat;
  run.stageTime += safeDt;
  if (audioStageBeat !== undefined && Number.isFinite(audioStageBeat)) {
    run.stageBeat = Math.max(run.stageBeat, audioStageBeat);
  } else {
    run.stageBeat += safeDt * (run.bpm / 60);
  }
  const beatDelta = Math.max(0, run.stageBeat - prevBeat);
  run.visualBeat = Math.max(0, run.stageBeat + visualOffsetBeats);

  if (run.feverBeatsLeft > 0) {
    run.feverBeatsLeft = Math.max(0, run.feverBeatsLeft - beatDelta);
  }

  // Smooth visual motion & timers
  run.scrollDist = run.visualBeat;
  const targetLaneVal = run.armyLane === 'left' ? 0 : 1;
  run.armyLaneVisual += (targetLaneVal - run.armyLaneVisual) * Math.min(1, safeDt * 22);
  run.leftFlash = Math.max(0, run.leftFlash - safeDt * 6.5);
  run.rightFlash = Math.max(0, run.rightFlash - safeDt * 6.5);
  run.parryFlash = Math.max(0, run.parryFlash - safeDt * 6.5);
  run.drumSwing = Math.max(0, run.drumSwing - safeDt * 4.5);
  run.drumPerfectFlash = Math.max(0, run.drumPerfectFlash - safeDt * 3.2);
  run.chantBackTimer = Math.max(0, run.chantBackTimer - safeDt);
  run.playerHitFlash = Math.max(0, run.playerHitFlash - safeDt);
  run.bossStaggerTimer = Math.max(0, run.bossStaggerTimer - safeDt);
  run.bossHitFlash = Math.max(0, run.bossHitFlash - safeDt);
  run.missDuckTimer = Math.max(0, run.missDuckTimer - safeDt);

  // Announce section transitions cleanly
  const stage = getCurrentStage(run);
  const curSection = stage.sections.find(
    (s) => run.stageBeat >= s.startBeat && run.stageBeat < s.endBeat,
  );
  if (curSection && curSection.label !== run.lastSectionLabel) {
    run.lastSectionLabel = curSection.label;
    setBanner(run, curSection.label, run.stageIndex === 2 ? 'warn' : 'info', 1.8);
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

  const missGraceBeats = (getGoodWindowMs(run) / 1000) * (run.bpm / 60);

  // Update active & holding notes
  for (const n of run.notes) {
    if (n.state === 'holding') {
      const held = n.lane === 'left' ? run.leftHeld : run.rightHeld;
      n.holdProgress = Math.max(
        0,
        Math.min(1, (run.stageBeat - n.beat) / Math.max(0.25, n.duration)),
      );
      if (held && run.stageBeat >= n.beat + n.duration - 0.12) {
        completeHoldNote(run, n, cb);
      } else if (!held) {
        dropHoldNote(run, meta, n, cb);
        if (run.phase !== 'playing') return;
      }
      continue;
    }

    if (n.state !== 'active') continue;
    if (run.stageBeat > n.beat + missGraceBeats) {
      if (n.kind === 'mine') {
        n.state = 'dodged';
        addHeat(run, 5);
        pushJudge(run, 'DODGED!', '#4ade80', laneToX(n.lane), 0.57);
      } else if (n.kind === 'cell') {
        // Optional bonus cell missed — zero Heart penalty!
        n.state = 'missed';
      } else {
        const hurt = applyWarbandDamage(run, meta, laneToX(n.lane), 'MISS!', MISS_MORALE, cb);
        if (hurt) {
          n.state = 'missed';
          n.grade = 'miss';
          run.misses += 1;
          cb?.onNoteMiss?.(n.kind);
        } else {
          n.state = 'dodged';
        }
        if (run.phase !== 'playing') return;
      }
    }
  }

  // Update Playfield Rhythm QTEs (Mash Clash, Zigzag Chain, Stealth Silence, Big Finale)
  for (const q of run.qtes) {
    if (q.state === 'upcoming' && run.stageBeat >= q.startBeat) {
      q.state = 'active';
      setBanner(run, q.label, q.kind === 'stealth' || q.kind === 'finale' ? 'warn' : 'info', 2.2);
    }
    if (q.state !== 'active') continue;

    if (q.kind === 'finale') {
      for (const s of q.steps) {
        if (s.state === 'active' && run.stageBeat > s.beat + missGraceBeats * 1.4) {
          s.state = 'missed';
          const hurt = applyWarbandDamage(run, meta, 0.5, `${s.label} MISSED`, 10, cb);
          if (hurt) run.misses += 1;
          cb?.onQteFail?.('finale');
          if (run.phase !== 'playing') return;
        }
      }
      if (run.stageBeat >= q.endBeat + missGraceBeats) {
        const hits = q.steps.filter((s) => s.state === 'hit').length;
        q.state = hits >= 2 ? 'succeeded' : 'failed';
      }
      continue;
    }

    if (run.stageBeat > q.endBeat + missGraceBeats * 1.2) {
      if (q.kind === 'stealth') {
        if (!q.spotted) {
          q.state = 'succeeded';
          addHeat(run, 10);
          pushJudge(run, 'SLIPPED PAST!', '#4ade80', 0.5, 0.5);
          cb?.onQteSuccess?.('stealth');
        } else {
          q.state = 'failed';
        }
      } else {
        q.state = 'failed';
        const failLabel = q.kind === 'mash' ? 'OVERRUN!' : 'CHAIN BROKEN!';
        const hurt = applyWarbandDamage(run, meta, 0.5, failLabel, QTE_FAIL_MORALE, cb);
        if (hurt) run.misses += 1;
        cb?.onQteFail?.(q.kind);
        if (run.phase !== 'playing') return;
      }
    }
  }

  // Stage song complete!
  if (run.stageBeat >= stage.totalBeats) {
    const acc = getStageAccuracy(run);
    addScrap(run, run.stageIndex === 0 ? 40 : run.stageIndex === 1 ? 75 : 140);
    if (run.stageIndex < 2) {
      if (acc >= 0.85) {
        addScrap(run, 30);
        run.microBoons.push('S-RANK +30 SCRAP');
      } else if (acc >= 0.7) {
        addScrap(run, 15);
        run.microBoons.push('A-RANK +15 SCRAP');
      }
      run.lullOffer = rollLullOffer(run, meta);
      run.lullLoopBeat = 0;
      run.phase = 'lull';
      cb?.onPhaseChange?.('lull');
    } else {
      // Stage 3 Boss Defeated -> BIG FINALE NUKE & VICTORY!
      run.bossHp = 0;
      pushEffect(run, { kind: 'finale_nuke', x: 0.5, y: 0.34, duration: 0.95 });
      cb?.onFinaleBoom?.();
      const totalAcc = getRunAccuracy(run);
      const moraleFrac = run.morale / Math.max(1, run.maxMorale);
      const stars: 1 | 2 | 3 =
        totalAcc >= 0.8 && moraleFrac >= 0.5 ? 3 : totalAcc >= 0.62 && moraleFrac >= 0.25 ? 2 : 1;
      run.starsEarned = stars;
      run.bankedPayout = run.scrapPot;
      bankRunReward(meta, run.bankedPayout, true, stars, run.difficultyTier);
      run.phase = 'victory';
      cb?.onPhaseChange?.('victory');
    }
  }
}
