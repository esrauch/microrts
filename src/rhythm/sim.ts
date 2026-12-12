/**
 * Pure headless Space Orc Rhythm Commander simulation (zero DOM/Canvas imports).
 *
 * Implements the full vertical slice core loop:
 * - Weighted-RNG 1-run Commander Draft with upside/downside Traits
 * - 3-Stage Campaign (100 -> 112 -> 124 BPM) + Lulls #1 & #2 (boon pick or cash-out)
 * - 2 Beat Buttons (STRIKE + GUARD/HOLD) + Heat Overdrive Rok-Drop
 * - All 6 Playfield QTEs (snipe, chain, hold_counter, stealth_silence, lane_shuffle, finale_step)
 * - Warband Morale fail-state (proving idle play wipes and cannot clear!)
 * - Warband Chant-Back on 4/4 Perfect bars
 * - Stage 3 Rival God Boss + Multi-Beat Big Finale + Sudden-Death Outro soft-fail
 * - Assist Mode timing & Rolling Auto-Recalibration offset detector
 */
import { createRng } from '../game/rng';
import { getLeadingBoonFamily, stitchCampaignStages } from './content';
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
  ActiveQteState,
  BeatJudge,
  BoonSpec,
  LaneSide,
  MetaSaveState,
  RhythmEffect,
  RhythmRunState,
  StitchedPhrase,
  StitchedStage,
} from './types';

export const STANDARD_PERFECT_MS = 65;
export const STANDARD_GOOD_MS = 135;
export const ASSIST_PERFECT_MS = 110;
export const ASSIST_GOOD_MS = 180;

export interface SimEventCallbacks {
  onBeat?: (beatIndex: number, isDownbeat: boolean) => void;
  onStrike?: (judge: BeatJudge) => void;
  onGuard?: (judge: BeatJudge) => void;
  onChantBack?: () => void;
  onQteResult?: (kind: ActiveQteState['spec']['kind'], judge: BeatJudge) => void;
  onOverdrive?: () => void;
  onFinaleBoom?: () => void;
  onPhaseChange?: (phase: RhythmRunState['phase']) => void;
}

function nextId(run: RhythmRunState): number {
  run.nextId += 1;
  return run.nextId;
}

export function getTimingWindowsMs(
  run: RhythmRunState,
  isGuard = false,
): { perfect: number; good: number } {
  const basePerfect = run.assistMode ? ASSIST_PERFECT_MS : STANDARD_PERFECT_MS;
  const baseGood = run.assistMode ? ASSIST_GOOD_MS : STANDARD_GOOD_MS;
  const mul = isGuard ? (run.commander?.trait.guardWindowMul ?? 1) : 1;
  return {
    perfect: Math.round(basePerfect * mul),
    good: Math.round(baseGood * mul),
  };
}

export function judgeOffsetMs(
  run: RhythmRunState,
  signedOffsetMs: number,
  isGuard = false,
): BeatJudge {
  const abs = Math.abs(signedOffsetMs);
  const win = getTimingWindowsMs(run, isGuard);
  if (abs <= win.perfect) return 'perfect';
  if (abs <= win.good) return 'good';
  return 'miss';
}

export function computeBeatOffsetMs(run: RhythmRunState, targetBeat: number): number {
  const secPerBeat = 60 / Math.max(60, run.bpm);
  return (run.stageBeat - targetBeat) * secPerBeat * 1000;
}

export function nearestBeat(stageBeat: number): number {
  return Math.max(0, Math.round(stageBeat));
}

export function hasBoon(run: RhythmRunState, boonId: string): boolean {
  return run.boons.some((b) => b.id === boonId);
}

export function getCurrentStage(run: RhythmRunState): StitchedStage {
  return run.stages[run.stageIndex];
}

export function getActiveStitchedPhrase(run: RhythmRunState): StitchedPhrase | null {
  const stage = getCurrentStage(run);
  for (const sp of stage.phrases) {
    if (run.stageBeat >= sp.startBeat && run.stageBeat < sp.endBeat) {
      return sp;
    }
  }
  return stage.phrases[stage.phrases.length - 1] ?? null;
}

function addJudgeText(run: RhythmRunState, text: string, color: string, x = 0.5, y = 0.62): void {
  run.judges.push({
    id: nextId(run),
    text,
    color,
    x,
    y,
    age: 0,
    life: 0.72,
  });
  if (run.judges.length > 14) {
    run.judges.shift();
  }
}

function addEffect(
  run: RhythmRunState,
  kind: RhythmEffect['kind'],
  x: number,
  y: number,
  duration: number,
  extra?: Partial<Pick<RhythmEffect, 'x2' | 'y2' | 'safeLane' | 'points'>>,
): void {
  run.effects.push({
    id: nextId(run),
    kind,
    x,
    y,
    ...extra,
    age: 0,
    duration,
  });
  if (run.effects.length > 20) {
    run.effects.shift();
  }
}

function setBanner(
  run: RhythmRunState,
  text: string,
  tone: 'info' | 'good' | 'warn',
  ttl = 2.4,
): void {
  run.banner = { text, tone, ttl };
}

function recordOffsetSample(run: RhythmRunState, signedOffsetMs: number): void {
  if (Math.abs(signedOffsetMs) > 220) return;
  run.offsetSamplesMs.push(signedOffsetMs);
  if (run.offsetSamplesMs.length > 24) {
    run.offsetSamplesMs.shift();
  }
  if (run.offsetSamplesMs.length >= 12) {
    const sum = run.offsetSamplesMs.reduce((a, b) => a + b, 0);
    const avg = sum / run.offsetSamplesMs.length;
    if (Math.abs(avg) >= 25) {
      run.suggestedOffsetDeltaMs = Math.round(avg / 5) * 5;
    } else {
      run.suggestedOffsetDeltaMs = null;
    }
  }
}

export function applySuggestedCalibration(run: RhythmRunState, meta: MetaSaveState): number {
  const delta = run.suggestedOffsetDeltaMs ?? 0;
  if (delta === 0) return meta.calibrationMs;
  meta.calibrationMs = Math.max(-250, Math.min(250, meta.calibrationMs + delta));
  run.offsetSamplesMs = [];
  run.suggestedOffsetDeltaMs = null;
  saveMetaSave(meta);
  setBanner(
    run,
    `CALIBRATION UPDATED: ${meta.calibrationMs >= 0 ? '+' : ''}${meta.calibrationMs}ms`,
    'info',
    2.2,
  );
  return meta.calibrationMs;
}

function spawnStageQtes(run: RhythmRunState, stage: StitchedStage): ActiveQteState[] {
  const qtes: ActiveQteState[] = [];
  for (const sp of stage.phrases) {
    for (const call of sp.phrase.calls) {
      qtes.push({
        id: nextId(run),
        spec: call,
        telegraphBeat: sp.startBeat + call.telegraphOffset,
        resolveBeat: sp.startBeat + call.beatOffset,
        chainHits: [],
        holding: false,
        stealthIntact: true,
        resolved: false,
        result: null,
      });
    }
  }
  return qtes;
}

function configureStage(run: RhythmRunState, stageIndex: 0 | 1 | 2): void {
  run.stageIndex = stageIndex;
  const stage = run.stages[stageIndex];
  run.stageBeat = 0;
  run.stageTime = 0;
  run.bpm = stage.bpm;
  run.lastJudgedBeat = -1;
  run.lastBeatTicked = -1;
  run.barPerfects = 0;
  run.guardHeld = false;
  run.finaleActive = false;
  run.finaleGradeHits = 0;
  run.suddenDeath = false;
  run.qtes = spawnStageQtes(run, stage);

  const tierScale = 1 + run.difficultyTier * 0.16;
  if (stageIndex === 0) {
    run.bossMaxHp = Math.round(520 * tierScale);
    run.bossLabel = 'OUTPOST GARRISON';
  } else if (stageIndex === 1) {
    run.bossMaxHp = Math.round(780 * tierScale);
    run.bossLabel = 'CITADEL FORTRESS';
  } else {
    run.bossMaxHp = Math.round(1350 * tierScale);
    run.bossLabel = 'PLAGUE SOVEREIGN';
  }
  run.bossHp = run.bossMaxHp;
  setBanner(run, `${stage.title.toUpperCase()} · ${stage.bpm} BPM`, 'info', 2.4);
}

/** Create a brand-new Rhythm Commander run starting at the weighted Commander Draft. */
export function createRhythmRun(
  meta: MetaSaveState,
  seed: number = Date.now() % 1_000_000,
): RhythmRunState {
  const stages = stitchCampaignStages(seed, meta.selectedDifficultyTier);
  const choices = rollCommanderChoices(meta, seed ^ 0x51a7);
  const defaultSpec = getCommanderArchetype(choices[0]?.archetypeId ?? 'ironjaw');

  const run: RhythmRunState = {
    seed,
    phase: 'commander_draft',
    difficultyTier: meta.selectedDifficultyTier,
    assistMode: meta.assistMode,
    commanderChoices: choices,
    rerollsLeft: getCommanderRerolls(meta),
    commander: null,
    commanderSpec: defaultSpec,
    stages,
    stageIndex: 0,
    stageBeat: 0,
    stageTime: 0,
    bpm: stages[0].bpm,
    morale: 100,
    maxMorale: 100,
    heat: getStartingHeat(meta),
    combo: 0,
    maxCombo: 0,
    perfects: 0,
    goods: 0,
    misses: 0,
    barPerfects: 0,
    lastJudgedBeat: -1,
    lastBeatTicked: -1,
    armyLane: 'left',
    armyLaneVisual: 0,
    scrollDist: 0,
    drumSwing: 0,
    drumPerfectFlash: 0,
    chantBackTimer: 0,
    guardHeld: false,
    bossHp: 520,
    bossMaxHp: 520,
    bossLabel: 'OUTPOST GARRISON',
    rescuedCells: 0,
    boons: [],
    lullOffer: [],
    lullLoopBeat: 0,
    qtes: [],
    finaleActive: false,
    finaleGradeHits: 0,
    suddenDeath: false,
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
  return run;
}

export function rerollCommanderDraft(run: RhythmRunState, meta: MetaSaveState): boolean {
  if (run.phase !== 'commander_draft' || run.rerollsLeft <= 0) return false;
  run.rerollsLeft -= 1;
  run.commanderChoices = rollCommanderChoices(meta, run.seed + (3 - run.rerollsLeft) * 7919);
  return true;
}

export function selectCommander(
  run: RhythmRunState,
  meta: MetaSaveState,
  choiceIndex: number,
  cb?: SimEventCallbacks,
): boolean {
  if (run.phase !== 'commander_draft') return false;
  const picked = run.commanderChoices[choiceIndex];
  if (!picked) return false;

  const spec = getCommanderArchetype(picked.archetypeId);
  run.commander = picked;
  run.commanderSpec = spec;
  run.maxMorale = 100 + (picked.trait.moraleMaxBonus ?? 0);
  run.morale = run.maxMorale;
  run.heat = getStartingHeat(meta);
  run.phase = 'playing';
  configureStage(run, 0);
  cb?.onPhaseChange?.('playing');
  return true;
}

function addHeat(run: RhythmRunState, base: number, isStrike = false): void {
  const archMul = run.commanderSpec.heatGainMul;
  const traitMul = isStrike ? (run.commander?.trait.heatGainMul ?? 1) : 1;
  run.heat = Math.min(100, run.heat + base * archMul * traitMul);
}

function damageBoss(run: RhythmRunState, rawDamage: number): void {
  const heatMul = 1 + (run.heat / 100) * 0.45;
  const cellMul = 1 + run.rescuedCells * 0.1;
  const dmg = Math.round(rawDamage * heatMul * cellMul);
  run.bossHp = Math.max(0, run.bossHp - dmg);
}

function damageMorale(
  run: RhythmRunState,
  meta: MetaSaveState,
  baseAmount: number,
  cb?: SimEventCallbacks,
): void {
  const traitChip = run.commander?.trait.missMoraleChip ?? 0;
  const tierMul = 1 + run.difficultyTier * 0.14;
  const total = Math.round((baseAmount + traitChip) * tierMul);
  run.morale = Math.max(0, run.morale - total);
  if (run.morale <= 0 && (run.phase === 'playing' || run.phase === 'sudden_death')) {
    run.phase = 'defeat';
    run.starsEarned = 0;
    const scrapMul = run.commander?.trait.scrapMul ?? 1;
    run.bankedPayout = Math.round(Math.max(15, run.scrapPot) * scrapMul * getSalvageRatio(meta));
    bankRunReward(meta, run.bankedPayout, false, 0, run.difficultyTier);
    setBanner(run, `WARBAND ROUTED · SALVAGED ${run.bankedPayout} SCRAP`, 'warn', 4);
    cb?.onPhaseChange?.('defeat');
  }
}

function registerJudge(
  run: RhythmRunState,
  judge: BeatJudge,
  x: number,
  y: number,
  labelOverride?: string,
  cb?: SimEventCallbacks,
): void {
  if (judge === 'perfect') {
    run.perfects += 1;
    run.combo += 1;
    run.maxCombo = Math.max(run.maxCombo, run.combo);
    run.barPerfects += 1;
    run.drumSwing = 1.0;
    run.drumPerfectFlash = 1.0;
    addJudgeText(run, labelOverride ?? 'PERFECT!', '#facc15', x, y);
    if (run.barPerfects >= 4) {
      run.barPerfects = 0;
      run.chantBackTimer = 1.15;
      run.morale = Math.min(run.maxMorale, run.morale + 5);
      addHeat(run, hasBoon(run, 'heavy_drummers') ? 14 : 6);
      if (hasBoon(run, 'heavy_drummers')) {
        damageBoss(run, 48);
      }
      run.scrapPot += 6;
      addEffect(run, 'chant_back', 0.5, 0.72, 0.85);
      addJudgeText(run, 'WARBAND CHANT!', '#4ade80', 0.5, 0.54);
      cb?.onChantBack?.();
    }
  } else if (judge === 'good') {
    run.goods += 1;
    run.combo += 1;
    run.maxCombo = Math.max(run.maxCombo, run.combo);
    run.barPerfects = 0;
    run.drumSwing = 0.82;
    addJudgeText(run, labelOverride ?? 'GOOD', '#38bdf8', x, y);
  } else {
    run.misses += 1;
    run.combo = 0;
    run.barPerfects = 0;
    addJudgeText(run, labelOverride ?? 'MISS', '#f87171', x, y);
  }
}

export function isBeatInStealthSilence(run: RhythmRunState, beat: number): boolean {
  for (const q of run.qtes) {
    if (q.resolved || q.spec.kind !== 'stealth_silence') continue;
    const quietStart = q.resolveBeat - q.spec.durationBeats;
    if (beat >= quietStart - 0.15 && beat <= q.resolveBeat - 0.35) {
      return true;
    }
  }
  return false;
}

export function isBeatInHoldCounter(run: RhythmRunState, beat: number): boolean {
  for (const q of run.qtes) {
    if (q.resolved || q.spec.kind !== 'hold_counter' || !q.holding) continue;
    const holdStart = q.resolveBeat - q.spec.durationBeats;
    if (beat >= holdStart - 0.3 && beat <= q.resolveBeat + 0.3) {
      return true;
    }
  }
  return false;
}

export function getUpcomingGuardCue(run: RhythmRunState): 'parry' | 'hold' | null {
  for (const q of run.qtes) {
    if (q.resolved) continue;
    if (
      q.spec.kind === 'parry' &&
      run.stageBeat >= q.telegraphBeat - 0.15 &&
      run.stageBeat <= q.resolveBeat + 0.3
    ) {
      return 'parry';
    }
    if (
      q.spec.kind === 'hold_counter' &&
      run.stageBeat >= q.telegraphBeat - 0.15 &&
      run.stageBeat <= q.resolveBeat + 0.3
    ) {
      return 'hold';
    }
  }
  return null;
}

function tripActiveStealthSilence(
  run: RhythmRunState,
  meta: MetaSaveState,
  cb?: SimEventCallbacks,
): boolean {
  for (const q of run.qtes) {
    if (q.resolved || q.spec.kind !== 'stealth_silence') continue;
    const quietStart = q.resolveBeat - q.spec.durationBeats;
    if (run.stageBeat >= quietStart - 0.2 && run.stageBeat <= q.resolveBeat - 0.45) {
      if (q.stealthIntact) {
        q.stealthIntact = false;
        addJudgeText(run, 'SPOTTED!', '#ef4444', 0.5, 0.42);
        setBanner(run, 'SEARCHLIGHT TRIPPED — HANDS OFF ON SILENCE!', 'warn', 1.8);
        damageMorale(run, meta, 10, cb);
      }
      return true;
    }
  }
  return false;
}

function findResolvableQte(
  run: RhythmRunState,
  kinds: readonly ActiveQteState['spec']['kind'][],
  maxBeatDist = 0.65,
): ActiveQteState | null {
  let best: ActiveQteState | null = null;
  let bestDist = Infinity;
  for (const q of run.qtes) {
    if (q.resolved || !kinds.includes(q.spec.kind)) continue;
    const dist = Math.abs(run.stageBeat - q.resolveBeat);
    if (dist <= maxBeatDist && dist < bestDist) {
      best = q;
      bestDist = dist;
    }
  }
  return best;
}

function resolveQteOutcome(
  run: RhythmRunState,
  meta: MetaSaveState,
  q: ActiveQteState,
  judge: BeatJudge,
  cb?: SimEventCallbacks,
): void {
  if (q.resolved) return;
  q.resolved = true;
  q.result = judge;
  const pt = q.spec.points[0] ?? { x: 0.5, y: 0.36 };
  const baseDmg = q.spec.damage ?? 80;

  if (judge === 'miss') {
    registerJudge(
      run,
      'miss',
      pt.x,
      pt.y,
      q.spec.kind === 'lane_shuffle' || q.spec.kind === 'parry' ? 'HIT!' : 'MISS!',
      cb,
    );
    if (q.spec.kind === 'lane_shuffle' && q.spec.safeLane) {
      addEffect(run, 'lane_blast', pt.x, pt.y, 0.65, { safeLane: q.spec.safeLane });
    }
    damageMorale(run, meta, q.spec.moralePenalty ?? 12, cb);
    cb?.onQteResult?.(q.spec.kind, 'miss');
    return;
  }

  const mul = judge === 'perfect' ? 1.0 : 0.7;
  let dmg = baseDmg * mul;
  let heatBonus = judge === 'perfect' ? 12 : 7;

  if (q.spec.kind === 'parry') {
    if (judge === 'perfect' && hasBoon(run, 'reflect_guard')) {
      dmg *= 2.0;
    }
    run.morale = Math.min(run.maxMorale, run.morale + (judge === 'perfect' ? 6 : 3));
    heatBonus = judge === 'perfect' ? 9 : 5;
    addEffect(run, 'guard_clang', run.armyLane === 'left' ? 0.32 : 0.68, 0.62, 0.42);
    addEffect(run, 'snipe_beam', run.armyLane === 'left' ? 0.32 : 0.68, 0.62, 0.35, {
      x2: 0.5,
      y2: 0.28,
    });
  } else if (q.spec.kind === 'snipe') {
    dmg *= run.commanderSpec.snipeDmgMul;
    if (judge === 'perfect' && hasBoon(run, 'piercing_snipe')) {
      dmg *= 1.45;
      heatBonus += 12;
    }
    addEffect(run, 'snipe_beam', run.armyLane === 'left' ? 0.3 : 0.7, 0.74, 0.45, {
      x2: pt.x,
      y2: pt.y,
    });
  } else if (q.spec.kind === 'chain') {
    dmg *= run.commanderSpec.chainDmgMul * (run.commander?.trait.chainBonusDmg ?? 1);
    if (hasBoon(run, 'arc_chain')) {
      dmg *= 1.4;
      heatBonus *= 2;
    }
    addEffect(run, 'chain_arc', pt.x, pt.y, 0.55, { points: q.spec.points });
  } else if (q.spec.kind === 'hold_counter') {
    if (judge === 'perfect' && hasBoon(run, 'reflect_guard')) {
      dmg *= 2.0;
      run.morale = Math.min(run.maxMorale, run.morale + 10);
    }
    addEffect(run, 'guard_clang', 0.5, 0.62, 0.45);
  } else if (q.spec.kind === 'stealth_silence') {
    dmg *= run.commanderSpec.snipeDmgMul;
    if (q.spec.rescuesCell) {
      run.rescuedCells += 1;
      run.morale = Math.min(run.maxMorale, run.morale + 10);
      addEffect(run, 'cell_freed', pt.x, pt.y, 0.8);
      setBanner(run, `ORC CELL FREED! (+WARBAND UNIT & STEM!)`, 'good', 2.2);
    }
  } else if (q.spec.kind === 'lane_shuffle') {
    if (q.spec.safeLane) {
      addEffect(run, 'lane_blast', pt.x, pt.y, 0.55, { safeLane: q.spec.safeLane });
    }
    if (judge === 'perfect' && hasBoon(run, 'shuffle_blitz')) {
      dmg += 65;
      run.morale = Math.min(run.maxMorale, run.morale + 8);
    }
  } else if (q.spec.kind === 'finale_step') {
    run.finaleGradeHits += 1;
    // Heat directly upgrades the Big Finale boom!
    const heatFinaleMul = 1 + (run.heat / 100) * 0.65;
    dmg *= heatFinaleMul;
    if (q.spec.label.includes('DETONATE')) {
      addEffect(run, 'finale_nuke', pt.x, pt.y, 1.35);
      cb?.onFinaleBoom?.();
    } else {
      addEffect(run, 'snipe_beam', 0.5, 0.74, 0.4, { x2: pt.x, y2: pt.y });
    }
  }

  if (q.spec.rescuesCell && q.spec.kind !== 'stealth_silence') {
    run.rescuedCells += 1;
    run.morale = Math.min(run.maxMorale, run.morale + 8);
    addEffect(run, 'cell_freed', pt.x, pt.y, 0.8);
    setBanner(run, `ORC CELL FREED! (+WARBAND UNIT & STEM!)`, 'good', 2.0);
  }

  damageBoss(run, dmg);
  addHeat(run, heatBonus);
  run.scrapPot += judge === 'perfect' ? 14 : 9;
  run.lastJudgedBeat = Math.max(run.lastJudgedBeat, q.resolveBeat);
  registerJudge(
    run,
    judge,
    pt.x,
    pt.y,
    q.spec.kind === 'parry'
      ? judge === 'perfect'
        ? 'PARRY!'
        : 'DEFLECT'
      : judge === 'perfect'
        ? `${q.spec.kind === 'finale_step' ? 'CRUSH!!' : 'PERFECT!'}`
        : 'GOOD',
    cb,
  );
  cb?.onQteResult?.(q.spec.kind, judge);
}

/** Beat Button 1: STRIKE (fires main army attack + drummer smash on the beat). */
export function hitStrikeButton(
  run: RhythmRunState,
  meta: MetaSaveState,
  explicitOffsetMs?: number,
  cb?: SimEventCallbacks,
): BeatJudge {
  if (run.phase !== 'playing' && run.phase !== 'sudden_death') return 'miss';

  if (tripActiveStealthSilence(run, meta, cb)) {
    cb?.onStrike?.('miss');
    return 'miss';
  }

  // Pressing STRIKE into a telegraphed enemy attack ('parry') trades hits: minor chip + Morale loss!
  const parryQte = findResolvableQte(run, ['parry'], 0.42);
  if (parryQte) {
    damageBoss(run, 10);
    run.lastJudgedBeat = Math.max(run.lastJudgedBeat, parryQte.resolveBeat);
    addJudgeText(run, 'TRADED! GUARD!', '#f87171', 0.5, 0.52);
    resolveQteOutcome(run, meta, parryQte, 'miss', cb);
    cb?.onStrike?.('miss');
    return 'miss';
  }

  // If a Beat-4 stealth breach or finale_step is right here, Strike can trigger it too!
  const qte = findResolvableQte(run, ['stealth_silence', 'finale_step'], 0.45);
  if (qte) {
    const offMs = explicitOffsetMs ?? computeBeatOffsetMs(run, qte.resolveBeat);
    recordOffsetSample(run, offMs);
    const judge =
      qte.spec.kind === 'stealth_silence' && !qte.stealthIntact
        ? 'miss'
        : judgeOffsetMs(run, offMs, false);
    resolveQteOutcome(run, meta, qte, judge, cb);
    cb?.onStrike?.(judge);
    return judge;
  }

  const targetBeat = nearestBeat(run.stageBeat);
  if (targetBeat <= run.lastJudgedBeat) {
    return 'good';
  }

  const offMs = explicitOffsetMs ?? computeBeatOffsetMs(run, targetBeat);
  recordOffsetSample(run, offMs);
  const judge = judgeOffsetMs(run, offMs, false);
  run.lastJudgedBeat = targetBeat;

  const laneX = run.armyLane === 'left' ? 0.3 : 0.7;
  if (judge === 'miss') {
    registerJudge(run, 'miss', laneX, 0.66, undefined, cb);
    damageMorale(run, meta, 6, cb);
  } else {
    const gunMul = hasBoon(run, 'gunner_stem') ? 1.25 : 1.0;
    const dmg = (judge === 'perfect' ? 28 : 18) * run.commanderSpec.strikeDmgMul * gunMul;
    damageBoss(run, dmg);
    addHeat(run, judge === 'perfect' ? 6.5 : 3.5, true);
    run.scrapPot += judge === 'perfect' ? 3 : 2;
    addEffect(run, 'drum_boom', laneX, 0.72, 0.32);
    registerJudge(run, judge, laneX, 0.66, undefined, cb);
  }
  cb?.onStrike?.(judge);
  return judge;
}

/** Beat Button 2: GUARD / HOLD (blocks attacks, holds & releases on beat for Hold-Counters). */
export function setGuardButton(
  run: RhythmRunState,
  meta: MetaSaveState,
  held: boolean,
  explicitOffsetMs?: number,
  cb?: SimEventCallbacks,
): BeatJudge | null {
  if (run.phase !== 'playing' && run.phase !== 'sudden_death') {
    run.guardHeld = false;
    return null;
  }
  run.guardHeld = held;

  // Pressing GUARD parries incoming enemy attack beats, starts hold_counter, OR braces defensively.
  if (held) {
    const parryQte = findResolvableQte(run, ['parry'], 0.45);
    if (parryQte) {
      const offMs = explicitOffsetMs ?? computeBeatOffsetMs(run, parryQte.resolveBeat);
      recordOffsetSample(run, offMs);
      const judge = judgeOffsetMs(run, offMs, true);
      resolveQteOutcome(run, meta, parryQte, judge, cb);
      cb?.onGuard?.(judge);
      return judge;
    }
    for (const q of run.qtes) {
      if (q.resolved || q.spec.kind !== 'hold_counter') continue;
      if (
        run.stageBeat >= q.resolveBeat - q.spec.durationBeats - 0.6 &&
        run.stageBeat <= q.resolveBeat + 0.35
      ) {
        q.holding = true;
        run.lastJudgedBeat = Math.max(run.lastJudgedBeat, Math.floor(run.stageBeat));
        addEffect(run, 'guard_clang', 0.5, 0.68, 0.35);
        return 'good';
      }
    }
    const targetBeat = nearestBeat(run.stageBeat);
    if (targetBeat > run.lastJudgedBeat) {
      const offMs = explicitOffsetMs ?? computeBeatOffsetMs(run, targetBeat);
      recordOffsetSample(run, offMs);
      const judge = judgeOffsetMs(run, offMs, true);
      run.lastJudgedBeat = targetBeat;
      if (judge !== 'miss') {
        run.morale = Math.min(run.maxMorale, run.morale + (judge === 'perfect' ? 3 : 1));
        addHeat(run, judge === 'perfect' ? 4 : 2);
        addEffect(run, 'guard_clang', 0.5, 0.68, 0.35);
      } else {
        damageMorale(run, meta, 5, cb);
      }
      registerJudge(run, judge, 0.5, 0.64, judge === 'miss' ? 'MISS' : 'GUARD!', cb);
      cb?.onGuard?.(judge);
      return judge;
    }
    return null;
  }

  // Releasing GUARD resolves an active hold_counter on the release beat!
  for (const q of run.qtes) {
    if (q.resolved || q.spec.kind !== 'hold_counter' || !q.holding) continue;
    q.holding = false;
    const offMs = explicitOffsetMs ?? computeBeatOffsetMs(run, q.resolveBeat);
    recordOffsetSample(run, offMs);
    const judge = judgeOffsetMs(run, offMs, true);
    resolveQteOutcome(run, meta, q, judge, cb);
    cb?.onGuard?.(judge);
    return judge;
  }
  return null;
}

/** Shift the whole warband between Left / Right vertical tracks (also triggered by tapping playfield halves). */
export function shiftWarbandLane(
  run: RhythmRunState,
  meta: MetaSaveState,
  lane: LaneSide,
  explicitOffsetMs?: number,
  cb?: SimEventCallbacks,
): BeatJudge | null {
  if (run.phase !== 'playing' && run.phase !== 'sudden_death') return null;
  run.armyLane = lane;

  const qte = findResolvableQte(run, ['lane_shuffle'], 1.25);
  if (qte && qte.spec.safeLane === lane) {
    const offMs = explicitOffsetMs ?? computeBeatOffsetMs(run, qte.resolveBeat);
    // Shifting slightly early into safety is always at least GOOD; hitting on beat is PERFECT!
    const rawJudge = judgeOffsetMs(run, offMs, false);
    const judge: BeatJudge = rawJudge === 'perfect' ? 'perfect' : 'good';
    resolveQteOutcome(run, meta, qte, judge, cb);
    return judge;
  }
  return null;
}

/** Playfield tap (normalized `nx`, `ny` in `0..1`): triggers Snipe, Stealth Cell Pop, Finale Step, or Lane Shuffle. */
export function tapPlayfield(
  run: RhythmRunState,
  meta: MetaSaveState,
  nx: number,
  ny: number,
  explicitOffsetMs?: number,
  cb?: SimEventCallbacks,
): BeatJudge | null {
  if (run.phase !== 'playing' && run.phase !== 'sudden_death') return null;

  if (tripActiveStealthSilence(run, meta, cb)) {
    return 'miss';
  }

  // 1. Check direct target-point QTEs (`snipe`, `stealth_silence` Beat 4, `finale_step`)
  const targetQte = findResolvableQte(run, ['snipe', 'stealth_silence', 'finale_step'], 0.75);
  if (targetQte) {
    const pt = targetQte.spec.points[0] ?? { x: 0.5, y: 0.32 };
    const dist = Math.hypot(nx - pt.x, ny - pt.y);
    if (dist <= 0.34) {
      const offMs = explicitOffsetMs ?? computeBeatOffsetMs(run, targetQte.resolveBeat);
      recordOffsetSample(run, offMs);
      const judge =
        targetQte.spec.kind === 'stealth_silence' && !targetQte.stealthIntact
          ? 'miss'
          : judgeOffsetMs(run, offMs, false);
      resolveQteOutcome(run, meta, targetQte, judge, cb);
      return judge;
    }
  }

  // 2. Check chain starting node tap
  dragPlayfieldChain(run, meta, nx, ny, explicitOffsetMs, cb);

  // 3. Otherwise treat tap on Left/Right lane half as a Lane Shuffle command!
  const lane: LaneSide = nx < 0.5 ? 'left' : 'right';
  return shiftWarbandLane(run, meta, lane, explicitOffsetMs, cb);
}

/** Playfield drag/swipe for Zigzag Chain QTEs (links nodes 0 -> 1 -> 2 and snaps on Beat 4). */
export function dragPlayfieldChain(
  run: RhythmRunState,
  meta: MetaSaveState,
  nx: number,
  ny: number,
  explicitOffsetMs?: number,
  cb?: SimEventCallbacks,
): boolean {
  if (run.phase !== 'playing' && run.phase !== 'sudden_death') return false;

  for (const q of run.qtes) {
    if (q.resolved || q.spec.kind !== 'chain') continue;
    const windowStart = q.resolveBeat - q.spec.durationBeats - 0.8;
    const windowEnd = q.resolveBeat + 0.45;
    if (run.stageBeat < windowStart || run.stageBeat > windowEnd) continue;

    const nextNodeIdx = q.chainHits.length;
    const node = q.spec.points[nextNodeIdx];
    if (!node) continue;

    if (Math.hypot(nx - node.x, ny - node.y) <= 0.2) {
      q.chainHits.push(nextNodeIdx);
      run.lastJudgedBeat = Math.max(run.lastJudgedBeat, Math.floor(run.stageBeat));
      if (q.chainHits.length >= q.spec.points.length) {
        const offMs = explicitOffsetMs ?? computeBeatOffsetMs(run, q.resolveBeat);
        const judge =
          Math.abs(offMs) <= getTimingWindowsMs(run, false).perfect + 40 ? 'perfect' : 'good';
        resolveQteOutcome(run, meta, q, judge, cb);
      }
      return true;
    }
  }
  return false;
}

/** Mid-run Heat Overdrive button (100% Heat -> Rok-Drop barrage!). */
export function triggerOverdrive(run: RhythmRunState, cb?: SimEventCallbacks): boolean {
  if (run.phase !== 'playing' && run.phase !== 'sudden_death') return false;
  if (run.heat < 100) return false;
  run.heat = 0;
  const dmg = 260 + run.rescuedCells * 35;
  damageBoss(run, dmg);
  run.morale = Math.min(run.maxMorale, run.morale + 18);
  run.scrapPot += 25;
  addEffect(run, 'overdrive_drop', 0.5, 0.3, 0.95);
  addJudgeText(run, 'ROK-DROP!!', '#f97316', 0.5, 0.34);
  setBanner(run, 'OVERDRIVE ROK-DROP! HEAVY SIEGE BLAST!', 'good', 2.2);
  cb?.onOverdrive?.();
  return true;
}

function rollLullBoons(run: RhythmRunState, meta: MetaSaveState): BoonSpec[] {
  const rng = createRng(run.seed + (run.stageIndex + 1) * 4099);
  const owned = new Set(run.boons.map((b) => b.id));
  const pool = getUnlockedBoons(meta).filter((b) => !owned.has(b.id));
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    const tmp = shuffled[i];
    const other = shuffled[j];
    if (tmp && other) {
      shuffled[i] = other;
      shuffled[j] = tmp;
    }
  }
  return shuffled.slice(0, Math.min(3, shuffled.length));
}

export function pickLullBoon(
  run: RhythmRunState,
  boonIndex: number,
  cb?: SimEventCallbacks,
): boolean {
  if (run.phase !== 'lull') return false;
  const picked = run.lullOffer[boonIndex];
  if (!picked && run.lullOffer.length > 0) return false;
  if (picked) {
    run.boons.push(picked);
  }
  const nextStage = Math.min(2, run.stageIndex + 1) as 0 | 1 | 2;
  run.phase = 'playing';
  run.lullOffer = [];
  configureStage(run, nextStage);
  cb?.onPhaseChange?.('playing');
  return true;
}

/** Early risk/reward Cash-Out at a Lull (banks 100% of current pot without risking Stage 2/3). */
export function cashOutAtLull(
  run: RhythmRunState,
  meta: MetaSaveState,
  cb?: SimEventCallbacks,
): boolean {
  if (run.phase !== 'lull') return false;
  const scrapMul = run.commander?.trait.scrapMul ?? 1;
  run.bankedPayout = Math.round(run.scrapPot * scrapMul);
  run.starsEarned = 1;
  run.phase = 'victory';
  bankRunReward(meta, run.bankedPayout, false, 1, run.difficultyTier);
  setBanner(run, `CASHED OUT! BANKED ${run.bankedPayout} WAR-SCRAP`, 'good', 4);
  cb?.onPhaseChange?.('victory');
  return true;
}

function finishCampaignVictory(
  run: RhythmRunState,
  meta: MetaSaveState,
  cb?: SimEventCallbacks,
): void {
  const totalJudged = Math.max(1, run.perfects + run.goods + run.misses);
  const accuracy = (run.perfects + run.goods * 0.6) / totalJudged;

  let stars: 1 | 2 | 3 = 1;
  if (!run.suddenDeath) {
    if (accuracy >= 0.78 && run.morale >= 55) stars = 3;
    else if (accuracy >= 0.52) stars = 2;
  }

  const tierBonus = 1 + run.difficultyTier * 0.25;
  const scrapMul = run.commander?.trait.scrapMul ?? 1;
  const victoryBonus = 140 + stars * 40;
  run.scrapPot += victoryBonus;
  run.bankedPayout = Math.round(run.scrapPot * tierBonus * scrapMul);
  run.starsEarned = stars;
  run.phase = 'victory';
  addEffect(run, 'finale_nuke', 0.5, 0.26, 1.4);
  bankRunReward(meta, run.bankedPayout, true, stars, run.difficultyTier);

  const family = getLeadingBoonFamily(run.boons, run.commanderSpec.startingFamily);
  const finaleName = family === 'brutality' ? 'ORBITAL ROK-BARRAGE' : 'WARP-ARC DETONATION';
  setBanner(
    run,
    `CAMPAIGN VICTORY · ${finaleName} · ${stars}★ (+${run.bankedPayout} SCRAP)`,
    'good',
    5,
  );
  cb?.onFinaleBoom?.();
  cb?.onPhaseChange?.('victory');
}

/** Step the simulation forward by `dtSeconds` (or sync directly to `audioStageBeat`). */
export function stepRhythmRun(
  run: RhythmRunState,
  meta: MetaSaveState,
  dtSeconds: number,
  audioStageBeat?: number,
  cb?: SimEventCallbacks,
): void {
  const dt = Math.max(0, Math.min(0.1, dtSeconds));

  // Decay visual juice smoothly in all phases
  run.drumSwing = Math.max(0, run.drumSwing - dt * 3.4);
  run.drumPerfectFlash = Math.max(0, run.drumPerfectFlash - dt * 2.5);
  run.chantBackTimer = Math.max(0, run.chantBackTimer - dt);
  if (run.banner) {
    run.banner.ttl -= dt;
    if (run.banner.ttl <= 0) run.banner = null;
  }
  for (let i = run.judges.length - 1; i >= 0; i--) {
    const j = run.judges[i];
    if (!j) continue;
    j.age += dt;
    if (j.age >= j.life) run.judges.splice(i, 1);
  }
  for (let i = run.effects.length - 1; i >= 0; i--) {
    const e = run.effects[i];
    if (!e) continue;
    e.age += dt;
    if (e.age >= e.duration) run.effects.splice(i, 1);
  }

  const targetLaneX = run.armyLane === 'left' ? 0 : 1;
  const shiftSpeed = run.commander?.trait.shuffleDelayBeats ? 6.5 : 11.5;
  run.armyLaneVisual += (targetLaneX - run.armyLaneVisual) * Math.min(1, dt * shiftSpeed);

  if (run.phase === 'lull') {
    run.lullLoopBeat += dt * (run.bpm / 60);
    run.scrollDist += dt * 0.45;
    return;
  }
  if (run.phase !== 'playing' && run.phase !== 'sudden_death') {
    return;
  }

  run.stageTime += dt;
  const beatsPerSec = run.bpm / 60;
  if (audioStageBeat !== undefined && audioStageBeat > run.stageBeat) {
    run.stageBeat = audioStageBeat;
  } else {
    run.stageBeat += dt * beatsPerSec;
  }
  run.scrollDist += dt * (1.8 + (run.heat / 100) * 0.7);

  // Process beat ticks (bounded to max 16 per step to forbid unbounded loops)
  const floorBeat = Math.floor(run.stageBeat);
  let ticksProcessed = 0;
  while (run.lastBeatTicked < floorBeat && ticksProcessed < 16) {
    run.lastBeatTicked += 1;
    ticksProcessed += 1;
    const b = run.lastBeatTicked;
    run.drumSwing = Math.max(run.drumSwing, 0.68);
    cb?.onBeat?.(b, b % 4 === 0);

    // Check missed basic beat on `b - 1` (starts from beat 2 so player gets 2 count-in beats).
    // Holding GUARD only suppresses beat misses while actively soaking a `hold_counter` barrage!
    const prevBeat = b - 1;
    const isOverdueParry = run.qtes.some(
      (q) => !q.resolved && q.spec.kind === 'parry' && q.resolveBeat === prevBeat,
    );
    if (
      prevBeat >= 2 &&
      run.lastJudgedBeat < prevBeat &&
      !isBeatInStealthSilence(run, prevBeat) &&
      !isBeatInHoldCounter(run, prevBeat) &&
      !isOverdueParry
    ) {
      run.misses += 1;
      run.combo = 0;
      run.barPerfects = 0;
      addJudgeText(run, 'MISS', '#f87171', run.armyLane === 'left' ? 0.3 : 0.7, 0.68);
      damageMorale(run, meta, 4.5, cb);
      if (run.phase !== 'playing' && run.phase !== 'sudden_death') return;
    }
  }

  // Expire / resolve overdue QTEs
  for (const q of run.qtes) {
    if (q.resolved) continue;
    if (run.stageBeat > q.resolveBeat + 0.38) {
      if (q.spec.kind === 'lane_shuffle' && q.spec.safeLane === run.armyLane) {
        resolveQteOutcome(run, meta, q, 'good', cb);
      } else if (q.spec.kind === 'hold_counter' && q.holding) {
        q.holding = false;
        resolveQteOutcome(run, meta, q, 'good', cb);
      } else {
        resolveQteOutcome(run, meta, q, 'miss', cb);
      }
      if (run.phase !== 'playing' && run.phase !== 'sudden_death') return;
    }
  }

  const stage = getCurrentStage(run);
  if (run.stageIndex === 2 && !run.finaleActive && run.stageBeat >= stage.totalBeats - 16) {
    run.finaleActive = true;
    setBanner(run, 'BIG FINALE! 1·LOCK · 2·ARM · 3·PAINT · 4·DETONATE!!', 'good', 3.2);
  }

  // Early Boss kill during Sudden Death wins immediately (capped at 1★)!
  if (run.phase === 'sudden_death' && run.bossHp <= 0) {
    finishCampaignVictory(run, meta, cb);
    return;
  }

  // Stage completion checks
  if (run.stageBeat >= stage.totalBeats) {
    if (run.stageIndex === 0 || run.stageIndex === 1) {
      const clearBonus = run.stageIndex === 0 ? 55 : 95;
      run.scrapPot += clearBonus;
      run.phase = 'lull';
      run.lullLoopBeat = 0;
      run.lullOffer = rollLullBoons(run, meta);
      setBanner(
        run,
        `STAGE ${run.stageIndex + 1} CLEARED! PICK A WAR GOD BOON OR CASH OUT`,
        'good',
        3.2,
      );
      cb?.onPhaseChange?.('lull');
    } else {
      // Stage 3 Boss end
      if (run.bossHp <= 0 || run.finaleGradeHits >= 2) {
        finishCampaignVictory(run, meta, cb);
      } else {
        // Soft-fail Sudden-Death Outro (loops last 16 beats of boss combat, stars capped at 1★!)
        run.phase = 'sudden_death';
        run.suddenDeath = true;
        run.stageBeat = Math.max(0, stage.totalBeats - 32);
        run.lastBeatTicked = Math.floor(run.stageBeat);
        run.lastJudgedBeat = run.lastBeatTicked;
        run.qtes = spawnStageQtes(run, stage).filter((q) => q.resolveBeat >= run.stageBeat);
        setBanner(run, 'SUDDEN DEATH OUTRO — FINISH THE SOVEREIGN (1★ CAP)!', 'warn', 3.2);
        cb?.onPhaseChange?.('sudden_death');
      }
    }
  }
}
