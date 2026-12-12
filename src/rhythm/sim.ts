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
import {
  getLeadingBoonFamily,
  MICRO_BOONS,
  stitchCampaignStages,
  type MicroBoonSpec,
} from './content';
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
  BoonFamily,
  BoonSpec,
  LaneSide,
  MetaSaveState,
  QteKind,
  RhythmEffect,
  RhythmRunState,
  StitchedPhrase,
  StitchedStage,
} from './types';

export const STANDARD_PERFECT_MS = 65;
export const STANDARD_GOOD_MS = 135;
export const ASSIST_PERFECT_MS = 110;
export const ASSIST_GOOD_MS = 180;

/** Scrap bounty for razing a stage 1/2 outpost before the stage ends. */
export const OUTPOST_BOUNTY = 15;

/** Finale damage multiplier by Finale tier (0 = finale not started). */
export const FINALE_TIER_DMG_MUL = [1, 1, 1.35, 1.75] as const;

/** Morale chipped by a missed march beat (calls carry their own `moralePenalty`). */
export const MARCH_MISS_MORALE = 3;
export const MARCH_MISS_HEAT_LOSS = 4;
/** Morale regained at each bar line after a bar with no Morale lost. */
export const CLEAN_BAR_MORALE_REGEN = 0.5;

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

/** Which input family is being judged: beat buttons, GUARD volleys, or playfield calls. */
export type JudgeMode = 'strike' | 'guard' | 'field';

export function getTimingWindowsMs(
  run: RhythmRunState,
  mode: JudgeMode = 'strike',
): { perfect: number; good: number } {
  const basePerfect = run.assistMode ? ASSIST_PERFECT_MS : STANDARD_PERFECT_MS;
  const baseGood = run.assistMode ? ASSIST_GOOD_MS : STANDARD_GOOD_MS;
  const mul = mode === 'guard' ? (run.commander?.trait.guardWindowMul ?? 1) : 1;
  const sharp = mode === 'field' ? ([0, 15, 25, 35][boonLevel(run, 'sharp_eyes')] ?? 0) : 0;
  return {
    perfect: Math.round(basePerfect * mul) + sharp,
    good: Math.max(Math.round(baseGood * mul), Math.round(basePerfect * mul) + sharp),
  };
}

export function judgeOffsetMs(
  run: RhythmRunState,
  signedOffsetMs: number,
  mode: JudgeMode = 'strike',
): BeatJudge {
  const abs = Math.abs(signedOffsetMs);
  const win = getTimingWindowsMs(run, mode);
  if (abs <= win.perfect) return 'perfect';
  if (abs <= win.good) return 'good';
  return 'miss';
}

/** Signed ms between an input at `atBeat` (default: now) and `targetBeat`; positive = late. */
export function computeBeatOffsetMs(
  run: RhythmRunState,
  targetBeat: number,
  atBeat: number = run.stageBeat,
): number {
  const secPerBeat = 60 / Math.max(60, run.bpm);
  return (atBeat - targetBeat) * secPerBeat * 1000;
}

function msToBeats(run: RhythmRunState, ms: number): number {
  return (ms / 1000) * (Math.max(60, run.bpm) / 60);
}

/** Next required march beat that hasn't passed yet, or null when the march is done. */
export function getNextMarchBeat(run: RhythmRunState): number | null {
  const beats = getCurrentStage(run).marchBeats;
  for (let i = run.marchCursor; i < beats.length; i++) {
    const b = beats[i] ?? 0;
    if (b >= run.stageBeat - 0.5) return b;
  }
  return null;
}

/** True while no STRIKE is needed for the next beat or so (the thumb belongs to a call). */
export function isMarchResting(run: RhythmRunState): boolean {
  const next = getNextMarchBeat(run);
  return next === null || next - run.stageBeat > 1.5;
}

export function hasBoon(run: RhythmRunState, boonId: string): boolean {
  return run.boons.some((b) => b.id === boonId);
}

/** Level of an owned boon (0 = not owned). */
export function boonLevel(run: RhythmRunState, boonId: string): number {
  return run.boonLevels[boonId] ?? 0;
}

/** Per-level value of a boon effect (0 when not owned). */
function boonValue(run: RhythmRunState, boonId: string, perLevel: readonly number[]): number {
  const lvl = boonLevel(run, boonId);
  return lvl > 0 ? (perLevel[Math.min(lvl, perLevel.length) - 1] ?? 0) : 0;
}

/** Distinct owned boons of a family (2 and 3 unlock family set bonuses). */
export function familyCount(run: RhythmRunState, family: BoonFamily): number {
  return run.boons.filter((b) => b.family === family).length;
}

/** Heat needed to fire Overdrive (Rhythm ×3 lowers it). */
export function getOverdriveThreshold(run: RhythmRunState): number {
  return familyCount(run, 'rhythm') >= 3 ? 80 : 100;
}

function healMorale(run: RhythmRunState, amount: number): void {
  run.morale = Math.min(run.maxMorale, run.morale + amount);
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
  if (run.offsetSamplesMs.length >= 16) {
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
        chainJudges: [],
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
  run.marchCursor = 0;
  run.moraleLostThisBar = 0;
  run.barPerfects = 0;
  run.guardHeld = false;
  run.finaleActive = false;
  run.finaleGradeHits = 0;
  run.finaleTier = 0;
  run.outpostRazed = false;
  run.suddenDeath = false;
  run.qtes = spawnStageQtes(run, stage);
  run.stageStartJudged = { perfects: run.perfects, goods: run.goods, misses: run.misses };
  run.secondWindUsed = false;
  run.tempoLockLeft = boonLevel(run, 'tempo_lock');

  const tierScale = 1 + run.difficultyTier * 0.16;
  if (stageIndex === 0) {
    run.bossMaxHp = Math.round(2400 * tierScale);
    run.bossLabel = 'OUTPOST GARRISON';
  } else if (stageIndex === 1) {
    run.bossMaxHp = Math.round(4200 * tierScale);
    run.bossLabel = 'CITADEL FORTRESS';
  } else {
    run.bossMaxHp = Math.round(12000 * tierScale);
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
    assistUsed: false,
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
    marchCursor: 0,
    moraleLostThisBar: 0,
    moraleLog: { marchMisses: 0, marchMoraleLost: 0, callMoraleLost: {}, callFails: {} },
    armyLane: 'left',
    armyLaneVisual: 0,
    scrollDist: 0,
    drumSwing: 0,
    drumPerfectFlash: 0,
    chantBackTimer: 0,
    guardHeld: false,
    bossHp: 2400,
    bossMaxHp: 2400,
    bossLabel: 'OUTPOST GARRISON',
    rescuedCells: 0,
    boons: [],
    boonLevels: {},
    lullOffer: [],
    microBoons: [],
    stageStartJudged: { perfects: 0, goods: 0, misses: 0 },
    secondWindUsed: false,
    tempoLockLeft: 0,
    lullLoopBeat: 0,
    qtes: [],
    finaleActive: false,
    finaleGradeHits: 0,
    finaleTier: 0,
    outpostRazed: false,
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

/**
 * Toggle Assist Mode. Once a run has started, turning it on badges the results for the
 * rest of the run, even if it is turned off again.
 */
export function setAssistMode(run: RhythmRunState, on: boolean): void {
  run.assistMode = on;
  if (on && run.phase !== 'commander_draft') run.assistUsed = true;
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
  run.assistUsed = run.assistMode;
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

type MoraleSource = 'march' | QteKind;

function damageMorale(
  run: RhythmRunState,
  meta: MetaSaveState,
  baseAmount: number,
  source: MoraleSource,
  cb?: SimEventCallbacks,
): void {
  const traitChip = run.commander?.trait.missMoraleChip ?? 0;
  const tierMul = 1 + run.difficultyTier * 0.14;
  let mul = tierMul;
  if (source === 'march') mul *= 1 - boonValue(run, 'iron_hide', [0.5, 0.75, 1]);
  else if (familyCount(run, 'cunning') >= 3) mul *= 0.7;
  const total = Math.round((baseAmount + traitChip) * mul * 10) / 10;
  if (total <= 0) return;
  run.morale = Math.max(0, run.morale - total);
  if (run.morale <= 0 && hasBoon(run, 'second_wind') && !run.secondWindUsed) {
    run.secondWindUsed = true;
    run.morale = boonValue(run, 'second_wind', [15, 25, 35]);
    setBanner(run, 'SECOND WIND! THE WARBAND STANDS!', 'good', 2.2);
  }
  run.moraleLostThisBar += total;
  if (source === 'march') {
    run.moraleLog.marchMoraleLost += total;
  } else {
    run.moraleLog.callMoraleLost[source] = (run.moraleLog.callMoraleLost[source] ?? 0) + total;
  }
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
    if (run.barPerfects >= (familyCount(run, 'rhythm') >= 2 ? 3 : 4)) {
      run.barPerfects = 0;
      run.chantBackTimer = 1.15;
      healMorale(run, 2 + boonValue(run, 'war_chant', [3, 5, 7]));
      addHeat(run, 6 + boonValue(run, 'heavy_drummers', [6, 9, 12]));
      if (hasBoon(run, 'heavy_drummers')) {
        damageBoss(run, boonValue(run, 'heavy_drummers', [40, 70, 100]));
      }
      run.scrapPot += 2;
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
    breakCombo(run);
    addJudgeText(run, labelOverride ?? 'MISS', '#f87171', x, y);
  }
}

/** Reset combo and the Chant-Back streak, unless a Tempo Lock charge absorbs it. */
function breakCombo(run: RhythmRunState): void {
  run.barPerfects = 0;
  if (run.tempoLockLeft > 0) {
    run.tempoLockLeft -= 1;
    return;
  }
  run.combo = 0;
}

/** The telegraphed GUARD call (parry or hold-counter) currently being cued, if any. */
export function getUpcomingGuardCall(run: RhythmRunState): ActiveQteState | null {
  for (const q of run.qtes) {
    if (q.resolved || (q.spec.kind !== 'parry' && q.spec.kind !== 'hold_counter')) continue;
    if (run.stageBeat >= q.telegraphBeat - 0.15 && run.stageBeat <= q.resolveBeat + 0.3) return q;
  }
  return null;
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
  at: number,
  cb?: SimEventCallbacks,
): boolean {
  for (const q of run.qtes) {
    if (q.resolved || q.spec.kind !== 'stealth_silence') continue;
    const quietStart = q.resolveBeat - q.spec.durationBeats;
    if (at >= quietStart - 0.2 && at <= q.resolveBeat - 0.45) {
      if (q.stealthIntact) {
        q.stealthIntact = false;
        addJudgeText(run, 'SPOTTED!', '#ef4444', 0.5, 0.42);
        setBanner(run, 'SEARCHLIGHT TRIPPED — HANDS OFF ON SILENCE!', 'warn', 1.8);
        damageMorale(run, meta, 10, 'stealth_silence', cb);
      }
      return true;
    }
  }
  return false;
}

function findResolvableQte(
  run: RhythmRunState,
  kinds: readonly ActiveQteState['spec']['kind'][],
  maxBeatDist: number,
  at: number,
): ActiveQteState | null {
  let best: ActiveQteState | null = null;
  let bestDist = Infinity;
  for (const q of run.qtes) {
    if (q.resolved || !kinds.includes(q.spec.kind)) continue;
    const dist = Math.abs(at - q.resolveBeat);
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
    run.moraleLog.callFails[q.spec.kind] = (run.moraleLog.callFails[q.spec.kind] ?? 0) + 1;
    damageMorale(run, meta, q.spec.moralePenalty ?? 12, q.spec.kind, cb);
    cb?.onQteResult?.(q.spec.kind, 'miss');
    return;
  }

  const mul = judge === 'perfect' ? 1.0 : 0.7;
  let dmg = baseDmg * mul;
  let heatBonus = judge === 'perfect' ? 12 : 7;

  if (
    q.spec.kind !== 'parry' &&
    q.spec.kind !== 'hold_counter' &&
    familyCount(run, 'cunning') >= 2
  ) {
    dmg *= 1.1;
  }
  if (judge === 'perfect' && (q.spec.kind === 'parry' || q.spec.kind === 'hold_counter')) {
    dmg *= 1 + boonValue(run, 'reflect_guard', [0.5, 1, 1.5]);
    healMorale(run, boonValue(run, 'reflect_guard', [2, 3, 4]));
  }

  if (q.spec.kind === 'parry') {
    healMorale(run, judge === 'perfect' ? 1 : 0);
    heatBonus = judge === 'perfect' ? 9 : 5;
    addEffect(run, 'guard_clang', run.armyLane === 'left' ? 0.32 : 0.68, 0.62, 0.42);
    addEffect(run, 'snipe_beam', run.armyLane === 'left' ? 0.32 : 0.68, 0.62, 0.35, {
      x2: 0.5,
      y2: 0.28,
    });
  } else if (q.spec.kind === 'snipe') {
    dmg *= run.commanderSpec.snipeDmgMul;
    if (judge === 'perfect' && hasBoon(run, 'piercing_snipe')) {
      dmg *= 1 + boonValue(run, 'piercing_snipe', [0.3, 0.5, 0.7]);
      heatBonus += boonValue(run, 'piercing_snipe', [8, 12, 16]);
    }
    addEffect(run, 'snipe_beam', run.armyLane === 'left' ? 0.3 : 0.7, 0.74, 0.45, {
      x2: pt.x,
      y2: pt.y,
    });
  } else if (q.spec.kind === 'chain') {
    dmg *= run.commanderSpec.chainDmgMul * (run.commander?.trait.chainBonusDmg ?? 1);
    if (hasBoon(run, 'arc_chain')) {
      dmg *= 1 + boonValue(run, 'arc_chain', [0.25, 0.4, 0.6]);
      heatBonus *= 2;
    }
    addEffect(run, 'chain_arc', pt.x, pt.y, 0.55, { points: q.spec.points });
  } else if (q.spec.kind === 'hold_counter') {
    addEffect(run, 'guard_clang', 0.5, 0.62, 0.45);
  } else if (q.spec.kind === 'stealth_silence') {
    dmg *= run.commanderSpec.snipeDmgMul * (1 + boonValue(run, 'shadow_step', [0.5, 1, 1.5]));
    healMorale(run, boonValue(run, 'shadow_step', [5, 8, 12]));
    if (q.spec.rescuesCell) {
      run.rescuedCells += 1;
      healMorale(run, 6);
      addEffect(run, 'cell_freed', pt.x, pt.y, 0.8);
      setBanner(run, `ORC CELL FREED! (+WARBAND UNIT & STEM!)`, 'good', 2.2);
    }
  } else if (q.spec.kind === 'lane_shuffle') {
    if (q.spec.safeLane) {
      addEffect(run, 'lane_blast', pt.x, pt.y, 0.55, { safeLane: q.spec.safeLane });
    }
    if (judge === 'perfect' && hasBoon(run, 'shuffle_blitz')) {
      dmg += boonValue(run, 'shuffle_blitz', [40, 70, 100]);
      healMorale(run, boonValue(run, 'shuffle_blitz', [4, 6, 8]));
    }
  } else if (q.spec.kind === 'finale_step') {
    run.finaleGradeHits += 1;
    // The Finale tier (locked in from Heat when the finale began) scales every step.
    dmg *= FINALE_TIER_DMG_MUL[run.finaleTier] ?? 1;
    if (q.spec.label.includes('DETONATE')) {
      addEffect(run, 'finale_nuke', pt.x, pt.y, 1.35);
      cb?.onFinaleBoom?.();
    } else {
      addEffect(run, 'snipe_beam', 0.5, 0.74, 0.4, { x2: pt.x, y2: pt.y });
    }
  }

  if (q.spec.rescuesCell && q.spec.kind !== 'stealth_silence') {
    run.rescuedCells += 1;
    healMorale(run, 6);
    addEffect(run, 'cell_freed', pt.x, pt.y, 0.8);
    setBanner(run, `ORC CELL FREED! (+WARBAND UNIT & STEM!)`, 'good', 2.0);
  }

  damageBoss(run, dmg);
  addHeat(run, heatBonus);
  run.scrapPot += (judge === 'perfect' ? 4 : 3) + boonValue(run, 'scavengers', [1, 2, 3]);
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

/** A missed march beat: breaks combo, bleeds Heat, and chips a little Morale. */
function chargeMarchMiss(run: RhythmRunState, meta: MetaSaveState, cb?: SimEventCallbacks): void {
  run.misses += 1;
  breakCombo(run);
  run.heat = Math.max(0, run.heat - MARCH_MISS_HEAT_LOSS);
  run.moraleLog.marchMisses += 1;
  addJudgeText(run, 'MISS', '#f87171', run.armyLane === 'left' ? 0.3 : 0.7, 0.68);
  damageMorale(run, meta, MARCH_MISS_MORALE, 'march', cb);
}

/** An input that matched nothing on the chart: breaks combo, costs no Morale. */
function registerStrayInput(run: RhythmRunState, label: string): void {
  breakCombo(run);
  addJudgeText(run, label, '#94a3b8', run.armyLane === 'left' ? 0.3 : 0.7, 0.68);
}

/**
 * Beat Button 1: STRIKE, judged against the nearest required march beat (beats 1 & 3).
 * `atBeat` is the stage beat at which the input actually happened (from its event timestamp).
 */
export function hitStrikeButton(
  run: RhythmRunState,
  meta: MetaSaveState,
  atBeat?: number,
  cb?: SimEventCallbacks,
): BeatJudge {
  if (run.phase !== 'playing' && run.phase !== 'sudden_death') return 'miss';
  const at = atBeat ?? run.stageBeat;

  if (tripActiveStealthSilence(run, meta, at, cb)) {
    cb?.onStrike?.('miss');
    return 'miss';
  }

  // Pressing STRIKE into a telegraphed enemy attack ('parry') trades hits: Morale loss!
  const parryQte = findResolvableQte(run, ['parry'], 0.42, at);
  if (parryQte) {
    damageBoss(run, 10);
    addJudgeText(run, 'TRADED! GUARD!', '#f87171', 0.5, 0.52);
    resolveQteOutcome(run, meta, parryQte, 'miss', cb);
    cb?.onStrike?.('miss');
    return 'miss';
  }

  const marchBeats = getCurrentStage(run).marchBeats;
  let best = -1;
  let bestDist = Infinity;
  for (let i = run.marchCursor; i < marchBeats.length && i < run.marchCursor + 3; i++) {
    const dist = Math.abs(at - (marchBeats[i] ?? 0));
    if (dist < bestDist) {
      best = i;
      bestDist = dist;
    }
  }
  if (best < 0 || bestDist > 0.5) {
    registerStrayInput(run, 'OFFBEAT');
    cb?.onStrike?.('miss');
    return 'miss';
  }

  // Any march beats skipped on the way to this one were missed.
  for (let i = run.marchCursor; i < best; i++) {
    chargeMarchMiss(run, meta, cb);
    if (run.phase !== 'playing' && run.phase !== 'sudden_death') return 'miss';
  }
  const targetBeat = marchBeats[best] ?? 0;
  run.marchCursor = best + 1;
  run.lastJudgedBeat = Math.max(run.lastJudgedBeat, targetBeat);

  const offMs = computeBeatOffsetMs(run, targetBeat, at);
  recordOffsetSample(run, offMs);
  const judge = judgeOffsetMs(run, offMs, 'strike');

  const laneX = run.armyLane === 'left' ? 0.3 : 0.7;
  if (judge === 'miss') {
    chargeMarchMiss(run, meta, cb);
  } else {
    let mul = run.commanderSpec.strikeDmgMul * (1 + boonValue(run, 'gunner_stem', [0.2, 0.4, 0.6]));
    mul *= 1 + Math.min(run.combo * 0.01, boonValue(run, 'red_haze', [0.15, 0.25, 0.35]));
    const brutality = familyCount(run, 'brutality');
    if (brutality >= 2) mul *= 1.1;
    if (brutality >= 3 && targetBeat % 4 === 0) mul *= 2;
    damageBoss(run, (judge === 'perfect' ? 28 : 18) * mul);
    const hornMul = 1 + boonValue(run, 'war_horn', [0.25, 0.5, 0.75]);
    addHeat(run, (judge === 'perfect' ? 6.5 : 3.5) * hornMul, true);
    run.scrapPot += judge === 'perfect' ? 1 : 0;
    addEffect(run, 'drum_boom', laneX, 0.72, 0.32);
    registerJudge(run, judge, laneX, 0.66, undefined, cb);
  }
  cb?.onStrike?.(judge);
  return judge;
}

/** Beat Button 2: GUARD / HOLD. Only telegraphed volleys (parry, hold-counter) use it. */
export function setGuardButton(
  run: RhythmRunState,
  meta: MetaSaveState,
  held: boolean,
  atBeat?: number,
  cb?: SimEventCallbacks,
): BeatJudge | null {
  if (run.phase !== 'playing' && run.phase !== 'sudden_death') {
    run.guardHeld = false;
    return null;
  }
  run.guardHeld = held;
  const at = atBeat ?? run.stageBeat;

  if (held) {
    if (tripActiveStealthSilence(run, meta, at, cb)) {
      cb?.onGuard?.('miss');
      return 'miss';
    }
    const parryQte = findResolvableQte(run, ['parry'], 0.45, at);
    if (parryQte) {
      const offMs = computeBeatOffsetMs(run, parryQte.resolveBeat, at);
      recordOffsetSample(run, offMs);
      const judge = judgeOffsetMs(run, offMs, 'guard');
      resolveQteOutcome(run, meta, parryQte, judge, cb);
      cb?.onGuard?.(judge);
      return judge;
    }
    for (const q of run.qtes) {
      if (q.resolved || q.spec.kind !== 'hold_counter') continue;
      if (at >= q.resolveBeat - q.spec.durationBeats - 0.6 && at <= q.resolveBeat - 0.3) {
        q.holding = true;
        addEffect(run, 'guard_clang', 0.5, 0.68, 0.35);
        return 'good';
      }
    }
    return null;
  }

  // Releasing GUARD resolves an active hold_counter, judged on the release beat.
  for (const q of run.qtes) {
    if (q.resolved || q.spec.kind !== 'hold_counter' || !q.holding) continue;
    q.holding = false;
    const offMs = computeBeatOffsetMs(run, q.resolveBeat, at);
    recordOffsetSample(run, offMs);
    const judge = judgeOffsetMs(run, offMs, 'guard');
    resolveQteOutcome(run, meta, q, judge, cb);
    cb?.onGuard?.(judge);
    return judge;
  }
  return null;
}

/**
 * Lane Shuffle: a horizontal swipe (or A/D). The swipe's direction and timing are what
 * is judged; already standing in the safe lane earns nothing on its own.
 */
export function shiftWarbandLane(
  run: RhythmRunState,
  meta: MetaSaveState,
  lane: LaneSide,
  atBeat?: number,
  cb?: SimEventCallbacks,
): BeatJudge | null {
  if (run.phase !== 'playing' && run.phase !== 'sudden_death') return null;
  const at = atBeat ?? run.stageBeat;
  if (tripActiveStealthSilence(run, meta, at, cb)) return 'miss';
  run.armyLane = lane;

  const qte = findResolvableQte(run, ['lane_shuffle'], 0.75, at);
  if (!qte) return null;
  const judge: BeatJudge =
    qte.spec.safeLane === lane
      ? judgeOffsetMs(run, computeBeatOffsetMs(run, qte.resolveBeat, at), 'field')
      : 'miss';
  if (judge !== 'miss') recordOffsetSample(run, computeBeatOffsetMs(run, qte.resolveBeat, at));
  resolveQteOutcome(run, meta, qte, judge, cb);
  return judge;
}

/** Radius (normalized playfield units) within which a tap counts as hitting a call's target. */
export const TAP_TARGET_RADIUS = 0.34;

/**
 * Playfield tap (normalized `nx`, `ny`): triggers Snipe, Stealth breach, Finale step, or a
 * Chain's first node. A tap that hits no active target does nothing.
 */
export function tapPlayfield(
  run: RhythmRunState,
  meta: MetaSaveState,
  nx: number,
  ny: number,
  atBeat?: number,
  cb?: SimEventCallbacks,
): BeatJudge | null {
  if (run.phase !== 'playing' && run.phase !== 'sudden_death') return null;
  const at = atBeat ?? run.stageBeat;

  if (tripActiveStealthSilence(run, meta, at, cb)) {
    return 'miss';
  }

  const targetQte = findResolvableQte(run, ['snipe', 'stealth_silence', 'finale_step'], 0.75, at);
  if (targetQte) {
    const pt = targetQte.spec.points[0] ?? { x: 0.5, y: 0.32 };
    if (Math.hypot(nx - pt.x, ny - pt.y) <= TAP_TARGET_RADIUS) {
      const offMs = computeBeatOffsetMs(run, targetQte.resolveBeat, at);
      recordOffsetSample(run, offMs);
      const judge =
        targetQte.spec.kind === 'stealth_silence' && !targetQte.stealthIntact
          ? 'miss'
          : judgeOffsetMs(run, offMs, 'field');
      resolveQteOutcome(run, meta, targetQte, judge, cb);
      return judge;
    }
  }

  dragPlayfieldChain(run, meta, nx, ny, atBeat, cb);
  return null;
}

/** Beat at which chain node `idx` should be touched: nodes are spread evenly over the call. */
export function getChainNodeBeat(q: ActiveQteState, idx: number): number {
  const n = Math.max(2, q.spec.points.length);
  const start = q.resolveBeat - q.spec.durationBeats;
  return start + (idx * q.spec.durationBeats) / (n - 1);
}

/** Chains are dragged, which is less precise than a tap: windows are widened by this factor. */
const CHAIN_WINDOW_MUL = 1.4;

/**
 * Playfield drag for Zigzag Chain calls. Every node is judged on when the finger reaches it;
 * the chain's grade is its worst node.
 */
export function dragPlayfieldChain(
  run: RhythmRunState,
  meta: MetaSaveState,
  nx: number,
  ny: number,
  atBeat?: number,
  cb?: SimEventCallbacks,
): boolean {
  if (run.phase !== 'playing' && run.phase !== 'sudden_death') return false;
  const at = atBeat ?? run.stageBeat;

  for (const q of run.qtes) {
    if (q.resolved || q.spec.kind !== 'chain') continue;
    const windowStart = q.resolveBeat - q.spec.durationBeats - 0.8;
    const windowEnd = q.resolveBeat + 0.45;
    if (at < windowStart || at > windowEnd) continue;

    const nextNodeIdx = q.chainHits.length;
    const node = q.spec.points[nextNodeIdx];
    if (!node) continue;

    if (Math.hypot(nx - node.x, ny - node.y) <= 0.2) {
      const offMs = computeBeatOffsetMs(run, getChainNodeBeat(q, nextNodeIdx), at);
      const win = getTimingWindowsMs(run, 'field');
      const abs = Math.abs(offMs);
      const nodeJudge: BeatJudge =
        abs <= win.perfect * CHAIN_WINDOW_MUL
          ? 'perfect'
          : abs <= win.good * CHAIN_WINDOW_MUL
            ? 'good'
            : 'miss';
      q.chainHits.push(nextNodeIdx);
      q.chainJudges.push(nodeJudge);
      if (q.chainHits.length >= q.spec.points.length) {
        const judge: BeatJudge = q.chainJudges.includes('miss')
          ? 'miss'
          : q.chainJudges.includes('good')
            ? 'good'
            : 'perfect';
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
  if (run.heat < getOverdriveThreshold(run)) return false;
  run.heat = 100 * boonValue(run, 'heat_sink', [0.2, 0.35, 0.5]);
  const dmg = (260 + run.rescuedCells * 35) * (1 + boonValue(run, 'overcharge', [0.25, 0.5, 0.75]));
  damageBoss(run, dmg);
  run.morale = Math.min(run.maxMorale, run.morale + 18);
  run.scrapPot += 8;
  addEffect(run, 'overdrive_drop', 0.5, 0.3, 0.95);
  addJudgeText(run, 'ROK-DROP!!', '#f97316', 0.5, 0.34);
  setBanner(run, 'OVERDRIVE ROK-DROP! HEAVY SIEGE BLAST!', 'good', 2.2);
  cb?.onOverdrive?.();
  return true;
}

/**
 * Lull offer: 3 cards drawn without replacement from unowned unlocked boons plus owned
 * boons that can still level up. Families you already own (and your Commander's
 * starting family) are weighted up so builds can form.
 */
function rollLullBoons(run: RhythmRunState, meta: MetaSaveState): BoonSpec[] {
  const rng = createRng(run.seed + (run.stageIndex + 1) * 4099);
  const candidates = getUnlockedBoons(meta).filter((b) => boonLevel(run, b.id) < b.maxLevel);
  const weightOf = (b: BoonSpec): number => {
    let w = 1 + familyCount(run, b.family) * 1.5;
    if (b.family === run.commanderSpec.startingFamily) w += 1;
    if (hasBoon(run, b.id)) w *= 0.8;
    return w;
  };
  const offer: BoonSpec[] = [];
  const pool = [...candidates];
  for (let pick = 0; pick < 3 && pool.length > 0; pick++) {
    const total = pool.reduce((sum, b) => sum + weightOf(b), 0);
    let roll = rng.next() * total;
    let idx = pool.length - 1;
    for (let i = 0; i < pool.length; i++) {
      roll -= weightOf(pool[i] as BoonSpec);
      if (roll <= 0) {
        idx = i;
        break;
      }
    }
    const [chosen] = pool.splice(idx, 1);
    if (chosen) offer.push(chosen);
  }
  return offer;
}

/** Add a boon to the run, or level it up if already owned. */
export function grantBoon(run: RhythmRunState, spec: BoonSpec): void {
  const lvl = boonLevel(run, spec.id);
  if (lvl === 0) {
    run.boons.push(spec);
    run.boonLevels[spec.id] = 1;
  } else {
    run.boonLevels[spec.id] = Math.min(spec.maxLevel, lvl + 1);
  }
}

/** Accuracy over the current stage only (Perfect = 1, Good = 0.6). */
export function getStageAccuracy(run: RhythmRunState): number {
  const p = run.perfects - run.stageStartJudged.perfects;
  const g = run.goods - run.stageStartJudged.goods;
  const m = run.misses - run.stageStartJudged.misses;
  return (p + g * 0.6) / Math.max(1, p + g + m);
}

/** Free micro-boon from the stage's grade: better play earns a bigger reward. */
function grantStageMicroBoon(run: RhythmRunState): MicroBoonSpec {
  const acc = getStageAccuracy(run);
  const levelable = run.boons.filter((b) => boonLevel(run, b.id) < b.maxLevel);
  let micro: MicroBoonSpec;
  if (acc >= 0.9 && levelable.length > 0) {
    micro = MICRO_BOONS.level_up;
    const rng = createRng(run.seed + run.stageIndex * 131 + 7);
    const target = rng.pick(levelable);
    grantBoon(run, target);
    run.microBoons.push(`${micro.name}: ${target.name} LV${boonLevel(run, target.id)}`);
    return micro;
  }
  if (acc >= 0.75) {
    micro = MICRO_BOONS.iron_ration;
    run.maxMorale += 10;
    healMorale(run, 10);
  } else if (acc >= 0.55) {
    micro = MICRO_BOONS.war_paint;
    run.maxMorale += 6;
    healMorale(run, 6);
  } else {
    micro = MICRO_BOONS.drum_skins;
    addHeat(run, 15);
  }
  run.microBoons.push(micro.name);
  return micro;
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
    grantBoon(run, picked);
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
  const victoryBonus = 60 + stars * 20;
  run.scrapPot += victoryBonus;
  run.bankedPayout = Math.round(run.scrapPot * tierBonus * scrapMul);
  run.starsEarned = stars;
  run.phase = 'victory';
  addEffect(run, 'finale_nuke', 0.5, 0.26, 1.4);
  bankRunReward(meta, run.bankedPayout, true, stars, run.difficultyTier);

  const family = getLeadingBoonFamily(run.boons, run.commanderSpec.startingFamily);
  const finaleName =
    family === 'brutality'
      ? 'ORBITAL ROK-BARRAGE'
      : family === 'cunning'
        ? 'WARP-ARC DETONATION'
        : 'GRAND WAR-CHANT';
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
    if (audioStageBeat !== undefined) {
      run.lullLoopBeat = Math.max(run.lullLoopBeat, audioStageBeat);
    } else {
      run.lullLoopBeat += dt * (run.bpm / 60);
    }
    run.visualBeat = run.lullLoopBeat - msToBeats(run, meta.visualOffsetMs);
    run.scrollDist += dt * 0.45;
    return;
  }
  if (run.phase !== 'playing' && run.phase !== 'sudden_death') {
    return;
  }

  run.stageTime += dt;
  const beatsPerSec = run.bpm / 60;
  if (audioStageBeat !== undefined) {
    // Stay locked to the audio clock (monotonic against tiny jitter/recalibration dips);
    // never fall back to `+= dt` while the audio clock is active or stageBeat runs away.
    run.stageBeat = Math.max(run.stageBeat, audioStageBeat);
  } else {
    run.stageBeat += dt * beatsPerSec;
  }
  run.visualBeat = run.stageBeat - msToBeats(run, meta.visualOffsetMs);
  run.scrollDist += dt * (1.8 + (run.heat / 100) * 0.7);

  // Beat ticks: clean bars (no Morale lost) regenerate a little Morale.
  const floorBeat = Math.floor(run.stageBeat);
  for (let ticks = 0; run.lastBeatTicked < floorBeat && ticks < 16; ticks++) {
    run.lastBeatTicked += 1;
    const b = run.lastBeatTicked;
    // The warband stomps hard on march beats and sways on the others.
    const stomp = getCurrentStage(run).marchBeats.includes(b) ? 0.85 : 0.45;
    run.drumSwing = Math.max(run.drumSwing, stomp);
    cb?.onBeat?.(b, b % 4 === 0);
    if (b > 0 && b % 4 === 0) {
      if (run.moraleLostThisBar <= 0) {
        run.morale = Math.min(run.maxMorale, run.morale + CLEAN_BAR_MORALE_REGEN);
      }
      run.moraleLostThisBar = 0;
    }
  }

  // March beats whose window has fully passed without a STRIKE are misses.
  const marchBeats = getCurrentStage(run).marchBeats;
  const lateBeats = msToBeats(run, getTimingWindowsMs(run, 'strike').good);
  for (let i = 0; i < 16 && run.marchCursor < marchBeats.length; i++) {
    const mb = marchBeats[run.marchCursor] ?? 0;
    if (run.stageBeat <= mb + lateBeats) break;
    run.marchCursor += 1;
    chargeMarchMiss(run, meta, cb);
    if (run.phase !== 'playing' && run.phase !== 'sudden_death') return;
  }

  // Engage early-held GUARD seamlessly when a hold_counter window opens, and expire overdue QTEs
  for (const q of run.qtes) {
    if (q.resolved) continue;
    if (
      q.spec.kind === 'hold_counter' &&
      !q.holding &&
      run.guardHeld &&
      run.stageBeat >= q.resolveBeat - q.spec.durationBeats - 0.6 &&
      run.stageBeat <= q.resolveBeat - 0.3
    ) {
      q.holding = true;
      addEffect(run, 'guard_clang', 0.5, 0.68, 0.35);
    }
    if (run.stageBeat > q.resolveBeat + 0.38) {
      q.holding = false;
      resolveQteOutcome(run, meta, q, 'miss', cb);
      if (run.phase !== 'playing' && run.phase !== 'sudden_death') return;
    }
  }

  const stage = getCurrentStage(run);
  if (run.stageIndex === 2 && !run.finaleActive && run.stageBeat >= stage.totalBeats - 16) {
    run.finaleActive = true;
    run.finaleTier = run.heat >= 80 ? 3 : run.heat >= 45 ? 2 : 1;
    setBanner(
      run,
      `BIG FINALE · TIER ${run.finaleTier}! LOCK · ARM · PAINT · DETONATE!!`,
      'good',
      3.2,
    );
  }

  // Razing a stage 1/2 outpost early pays a bounty (the stage still plays out).
  if (run.stageIndex < 2 && run.bossHp <= 0 && !run.outpostRazed) {
    run.outpostRazed = true;
    run.scrapPot += OUTPOST_BOUNTY;
    setBanner(run, `${run.bossLabel} RAZED! +${OUTPOST_BOUNTY} SCRAP`, 'good', 2.2);
  }

  // Early Boss kill during Sudden Death wins immediately (capped at 1★)!
  if (run.phase === 'sudden_death' && run.bossHp <= 0) {
    finishCampaignVictory(run, meta, cb);
    return;
  }

  // Stage completion checks
  if (run.stageBeat >= stage.totalBeats) {
    if (run.stageIndex === 0 || run.stageIndex === 1) {
      const clearBonus = run.stageIndex === 0 ? 20 : 35;
      run.scrapPot += clearBonus;
      run.phase = 'lull';
      run.lullLoopBeat = 0;
      const micro = grantStageMicroBoon(run);
      run.lullOffer = rollLullBoons(run, meta);
      setBanner(
        run,
        `STAGE ${run.stageIndex + 1} CLEARED! ${micro.name.toUpperCase()} · PICK A BOON OR CASH OUT`,
        'good',
        3.2,
      );
      cb?.onPhaseChange?.('lull');
    } else {
      // Stage 3 Boss end
      if (run.bossHp <= 0) {
        finishCampaignVictory(run, meta, cb);
      } else {
        // Soft-fail Sudden-Death Outro (loops last 32 beats of boss combat, stars capped at 1★!)
        run.phase = 'sudden_death';
        run.suddenDeath = true;
        run.stageBeat = Math.max(0, stage.totalBeats - 32);
        run.lastBeatTicked = Math.floor(run.stageBeat);
        run.lastJudgedBeat = run.lastBeatTicked;
        run.marchCursor = stage.marchBeats.findIndex((b) => b >= run.stageBeat + 1);
        if (run.marchCursor < 0) run.marchCursor = stage.marchBeats.length;
        run.qtes = spawnStageQtes(run, stage).filter((q) => q.telegraphBeat >= run.stageBeat);
        setBanner(run, 'SUDDEN DEATH OUTRO — FINISH THE SOVEREIGN (1★ CAP)!', 'warn', 3.2);
        cb?.onPhaseChange?.('sudden_death');
      }
    }
  }
}
