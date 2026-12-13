/**
 * Slim Run Layer for Patapon-Style Space Orc Rhythm Commander.
 * Coordinates `chant.ts`, `battle.ts`, and `callout.ts` across 3 stages, lulls,
 * Commander draft, Sudden-Death Outro, Cash Out, and War-Scrap payouts.
 * Zero DOM/Canvas/WebAudio imports.
 */
import { createRng } from '../game/rng';
import {
  BASE_MORALE,
  createBattleState,
  findEncounterAtPos,
  getIncomingThreat,
  isStageCleared,
  isWarbandDefeated,
  livingEnemies,
  prepareEnemyTelegraphs,
  resolveResponseBar,
  type BattleModifiers,
} from './battle';
import {
  createCalloutState,
  finalizeCalloutBar,
  isCalloutAnswerActive,
  recordCalloutHit,
  resetCalloutState,
  startCallout,
  startFinaleChain,
} from './callout';
import {
  BASE_FEVER_CLEAN_STREAK,
  COMMAND_SPECS,
  createChantState,
  dropFever,
  finalizeCallBar,
  getBarKind,
  getResponseSyllables,
  recordDrumHit,
  resetChantForStage,
  STARTER_COMMANDS,
  syncChantClock,
} from './chant';
import { buildCampaignStages, WAR_GOD_BOONS } from './content';
import {
  bankRunReward,
  getCommanderArchetype,
  getCommanderRerolls,
  getEffectiveGearLevels,
  getSalvageRatio,
  getStartingStreak,
  getUnlockedBoons,
  rollCommanderChoices,
  saveMetaSave,
  unlockRosterClass,
} from './meta';
import type {
  BeatJudge,
  BoonFamily,
  BoonSpec,
  CommandId,
  DrumId,
  DrumPattern,
  MetaSaveState,
  MiracleKind,
  RhythmEffect,
  RhythmPhase,
  RhythmRunState,
  StageConfig,
} from './types';

export interface SimEventCallbacks {
  onDrumHit?: (drum: DrumId, judge: BeatJudge, brokeChain: boolean) => void;
  onChantRecognized?: (
    command: CommandId,
    potency: number,
    enteredFever: boolean,
    startBeat: number,
  ) => void;
  onStall?: (reason: string) => void;
  onCalloutTelegraph?: (pattern: DrumPattern | null, isSilence: boolean, startBeat: number) => void;
  onCalloutResult?: (succeeded: boolean, isFinaleComplete: boolean) => void;
  onEnemyHit?: (damage: number) => void;
  onCellFreed?: (command: CommandId) => void;
  onPhaseChange?: (phase: RhythmPhase) => void;
}

// =============================================================================
// Query Helpers
// =============================================================================

export function getCurrentStage(run: RhythmRunState): StageConfig {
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

export function getFeverThreshold(run: RhythmRunState): number {
  let req = BASE_FEVER_CLEAN_STREAK;
  if (run.commander?.trait.fastFever) req -= 1;
  if (familyCount(run, 'rhythm') >= 2) req -= 1;
  return Math.max(3, req);
}

export function resolveMiracleKind(run: RhythmRunState): MiracleKind {
  const bru = familyCount(run, 'brutality');
  const cun = familyCount(run, 'cunning');
  const rhy = familyCount(run, 'rhythm');
  const top = Math.max(bru, cun, rhy);
  if (top === 0) {
    const start = run.commanderSpec.startingFamily;
    return start === 'brutality' ? 'quake' : start === 'cunning' ? 'storm' : 'blood_rain';
  }
  const winners = [
    bru === top ? 'quake' : null,
    cun === top ? 'storm' : null,
    rhy === top ? 'blood_rain' : null,
  ].filter((x): x is MiracleKind => x !== null);
  return winners.length > 1 ? 'thunder' : (winners[0] ?? 'quake');
}

export function getBattleModifiers(run: RhythmRunState): BattleModifiers {
  return {
    cleaveAttack: boonLevel(run, 'cleave_attack'),
    spikedShields: boonLevel(run, 'spiked_shields'),
    scorchedMarch: boonLevel(run, 'scorched_march'),
    warSong: boonLevel(run, 'war_song'),
    longVolley: boonLevel(run, 'long_volley'),
    counterStrike: boonLevel(run, 'counter_strike'),
    momentum: boonLevel(run, 'momentum'),
    starterPerk: run.commanderSpec.starterPerk,
    heavyMarch: Boolean(run.commander?.trait.heavyMarch),
    miracleKind: resolveMiracleKind(run),
    classGear: run.classGear,
  };
}

// =============================================================================
// Internal Helpers
// =============================================================================

function pushJudge(run: RhythmRunState, text: string, color: string, x = 0.5, y = 0.56): void {
  run.judges.push({ id: run.nextId++, text, color, x, y, age: 0, life: 0.72 });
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
  ttl = 2.0,
): void {
  run.banner = { text, tone, ttl };
}

function addScrap(run: RhythmRunState, base: number): void {
  const mul = (run.commander?.trait.scrapMul ?? 1) * (familyCount(run, 'cunning') >= 2 ? 1.2 : 1);
  run.scrapPot += Math.max(1, Math.round(base * mul));
}

function triggerDefeat(run: RhythmRunState, meta: MetaSaveState, cb?: SimEventCallbacks): void {
  if (run.phase === 'defeat') return;
  run.starsEarned = 0;
  run.bankedPayout = Math.round(run.scrapPot * getSalvageRatio(meta));
  bankRunReward(meta, run.bankedPayout, false, 0, run.difficultyTier);
  run.phase = 'defeat';
  cb?.onPhaseChange?.('defeat');
}

// =============================================================================
// Run Lifecycle & Stage Transitions
// =============================================================================

export function createRhythmRun(meta: MetaSaveState, seedOverride?: number): RhythmRunState {
  const seed = (seedOverride ?? (Date.now() ^ (meta.totalRuns * 2654435761)) >>> 0) || 1337;
  const stages = buildCampaignStages(seed, meta.selectedDifficultyTier, 0);
  const choices = rollCommanderChoices(meta, seed ^ 0x51a7);
  const defaultSpec = getCommanderArchetype(choices[0]?.archetypeId ?? 'ironjaw');
  const nextIdRef = { nextId: 1 };
  const classGear = getEffectiveGearLevels(meta, meta.selectedDifficultyTier);
  const battle = createBattleState(
    stages[0],
    meta.selectedSquad,
    STARTER_COMMANDS,
    defaultSpec.startingMorale,
    defaultSpec.startingMorale,
    nextIdRef,
    undefined,
    classGear,
  );

  return {
    seed,
    phase: 'commander_draft',
    difficultyTier: meta.selectedDifficultyTier,
    classGear,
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

    chant: createChantState(getStartingStreak(meta)),
    battle,
    callout: createCalloutState(),

    drumSwing: 0,
    leftDrumFlash: 0,
    rightDrumFlash: 0,
    playerHitFlash: 0,
    missDuckTimer: 0,
    stallFlashTimer: 0,
    lastChantEchoBeat: -1,
    lastSectionLabel: '',
    triggeredSilenceEncounters: [],

    boons: [],
    boonLevels: {},
    lullOffer: [],
    lullLoopBeat: 0,
    rescuedCells: 0,

    scrapPot: 0,
    bankedPayout: 0,
    starsEarned: 0,

    judges: [],
    effects: [],
    banner: null,
    nextId: nextIdRef.nextId,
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
  (run as { classGear: typeof run.classGear }).classGear = getEffectiveGearLevels(
    meta,
    run.difficultyTier,
  );

  if (picked.trait.bonusBpm) {
    const adjusted = buildCampaignStages(run.seed, run.difficultyTier, picked.trait.bonusBpm);
    (run as { stages: readonly [StageConfig, StageConfig, StageConfig] }).stages = adjusted;
  }

  const maxMorale = Math.round(
    (spec.startingMorale || BASE_MORALE) * (picked.trait.moraleMul ?? 1),
  );
  run.battle.maxMorale = maxMorale;
  run.battle.morale = maxMorale;
  run.battle.squad = [...meta.selectedSquad];
  run.battle.knownCommands = [...STARTER_COMMANDS, 'charge'];

  enterStage(run, meta, 0, cb);
}

function enterStage(
  run: RhythmRunState,
  meta: MetaSaveState,
  stageIdx: 0 | 1 | 2,
  cb?: SimEventCallbacks,
): void {
  run.stageIndex = stageIdx;
  const stage = run.stages[stageIdx];
  run.bpm = stage.bpm;
  run.stageBeat = 0;
  run.visualBeat = 0;
  run.stageTime = 0;
  run.drumSwing = 0;
  run.leftDrumFlash = 0;
  run.rightDrumFlash = 0;
  run.playerHitFlash = 0;
  run.missDuckTimer = 0;
  run.stallFlashTimer = 0;
  run.lastChantEchoBeat = -1;
  run.lastSectionLabel = '';
  run.triggeredSilenceEncounters = [];

  const nextIdRef = { nextId: run.nextId };
  const prevBattle = run.battle;
  const carryMorale =
    stageIdx === 0 ? prevBattle.maxMorale : Math.min(prevBattle.maxMorale, prevBattle.morale);
  run.battle = createBattleState(
    stage,
    stageIdx === 0 ? meta.selectedSquad : prevBattle.squad,
    stageIdx === 0 ? [...STARTER_COMMANDS, 'charge'] : prevBattle.knownCommands,
    carryMorale,
    prevBattle.maxMorale,
    nextIdRef,
    stageIdx === 0 ? undefined : prevBattle.units,
    run.classGear,
  );
  run.nextId = nextIdRef.nextId;

  resetChantForStage(run.chant, stageIdx === 0 ? getStartingStreak(meta) : 0);
  resetCalloutState(run.callout);

  run.phase = 'playing';
  setBanner(run, `${stage.title} · ${stage.bpm} BPM`, 'info', 2.2);
  cb?.onPhaseChange?.('playing');
}

function rollLullOffer(run: RhythmRunState, meta: MetaSaveState): BoonSpec[] {
  const pool = getUnlockedBoons(meta).filter((b) => boonLevel(run, b.id) < b.maxLevel);
  const source = pool.length > 0 ? pool : [...WAR_GOD_BOONS];
  const rng = createRng((run.seed + (run.stageIndex + 1) * 4099) >>> 0);
  const copy = [...source];
  const picks: BoonSpec[] = [];
  // Offer 2 common effect boons + 1 rare combo capstone when available!
  const combos = copy.filter((b) => b.kind === 'combo');
  const effects = copy.filter((b) => b.kind === 'effect');
  for (let i = 0; i < 2 && effects.length > 0; i++) {
    const idx = rng.int(effects.length);
    const item = effects.splice(idx, 1)[0];
    if (item) picks.push(item);
  }
  if (combos.length > 0) {
    const item = combos[rng.int(combos.length)];
    if (item) picks.push(item);
  }
  while (picks.length < 3 && effects.length > 0) {
    const item = effects.splice(rng.int(effects.length), 1)[0];
    if (item) picks.push(item);
  }
  return picks;
}

export function pickLullBoon(
  run: RhythmRunState,
  meta: MetaSaveState,
  index: number,
  cb?: SimEventCallbacks,
): void {
  if (run.phase !== 'lull') return;
  const picked = run.lullOffer[index] ?? run.lullOffer[0];
  if (picked) {
    const cur = boonLevel(run, picked.id);
    if (cur === 0) run.boons.push(picked);
    run.boonLevels[picked.id] = Math.min(picked.maxLevel, cur + 1);
  }
  enterStage(run, meta, Math.min(2, run.stageIndex + 1) as 0 | 1 | 2, cb);
}

/** R3: Lull Reinforcement — alternative to picking a Boon; revives fallen units & heals Flag-Bearer. */
export function reinforceAtLull(
  run: RhythmRunState,
  meta: MetaSaveState,
  cb?: SimEventCallbacks,
): void {
  if (run.phase !== 'lull') return;
  for (const u of run.battle.units) {
    u.alive = true;
    u.hp = u.maxHp;
    u.hitFlash = 0;
  }
  run.battle.fallenUnits = 0;
  run.battle.morale = Math.min(run.battle.maxMorale, run.battle.morale + 10);
  enterStage(run, meta, Math.min(2, run.stageIndex + 1) as 0 | 1 | 2, cb);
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
  if (run.chant.suggestedOffsetDeltaMs === null) return false;
  meta.calibrationMs = Math.max(
    -250,
    Math.min(250, meta.calibrationMs + run.chant.suggestedOffsetDeltaMs),
  );
  saveMetaSave(meta);
  run.chant.offsetSamplesMs = [];
  run.chant.suggestedOffsetDeltaMs = null;
  setBanner(
    run,
    `CALIBRATION SET TO ${meta.calibrationMs >= 0 ? '+' : ''}${meta.calibrationMs}ms`,
    'good',
    2,
  );
  return true;
}

// =============================================================================
// Drum Input (Two Drums Only: DUM / KA)
// =============================================================================

export function pressDrumInput(
  run: RhythmRunState,
  drum: DrumId,
  inputBeat?: number,
  cb?: SimEventCallbacks,
): BeatJudge | null {
  if (run.phase !== 'playing') return null;
  const beat = inputBeat ?? run.stageBeat;
  run.drumSwing = 1;
  if (drum === 'dum') run.leftDrumFlash = 1;
  else run.rightDrumFlash = 1;

  // If answering an active Enemy Call-Out (or Silence Call) on its answer bar:
  if (isCalloutAnswerActive(run.callout, beat)) {
    const res = recordCalloutHit(run.callout, run.chant, drum, beat, run.bpm, run.assistMode);
    if (res.judge === 'miss') {
      run.missDuckTimer = 0.35;
      const ms = Math.round(Math.abs(res.signedErrorMs));
      const timingLbl = res.signedErrorMs < 0 ? `EARLY (-${ms}ms)` : `LATE (+${ms}ms)`;
      pushJudge(
        run,
        res.brokeSilence ? 'SPOTTED!!' : res.wrongDrum ? 'WRONG DRUM!' : timingLbl,
        '#ef4444',
        0.5,
        0.52,
      );
      cb?.onDrumHit?.(drum, 'miss', true);
    } else {
      pushJudge(
        run,
        drum === 'dum' ? 'DUM!' : 'KA!',
        res.judge === 'perfect' ? '#7dd3fc' : '#86efac',
        drum === 'dum' ? 0.36 : 0.64,
        0.6,
      );
      cb?.onDrumHit?.(drum, res.judge, false);
    }
    return res.judge;
  }

  const res = recordDrumHit(
    run.chant,
    drum,
    beat,
    run.bpm,
    run.assistMode,
    run.commander?.trait.defendWindowMul ?? 1,
  );
  if (res.brokeChain) {
    run.missDuckTimer = 0.38;
    pushJudge(run, res.reason ?? 'BROKEN!', '#ef4444', 0.5, 0.56);
    cb?.onDrumHit?.(drum, 'miss', true);
  } else {
    pushJudge(
      run,
      drum === 'dum' ? 'DUM!' : 'KA!',
      res.judge === 'perfect' ? '#fef08a' : '#86efac',
      drum === 'dum' ? 0.36 : 0.64,
      0.62,
    );
    cb?.onDrumHit?.(drum, res.judge, false);
  }
  return res.judge;
}

// =============================================================================
// Per-Frame Step (Bar Transitions, Telegraphs, Call-Outs, Beat-3 Resolution)
// =============================================================================

function completeStageOrCampaign(
  run: RhythmRunState,
  meta: MetaSaveState,
  cb?: SimEventCallbacks,
): void {
  const stageScrap = run.stageIndex === 0 ? 45 : run.stageIndex === 1 ? 80 : 160;
  addScrap(run, stageScrap);

  if (run.stageIndex < 2) {
    run.lullOffer = rollLullOffer(run, meta);
    run.lullLoopBeat = 0;
    run.phase = 'lull';
    cb?.onPhaseChange?.('lull');
    return;
  }

  // Stage 3 Campaign Victory!
  const moraleFrac = run.battle.morale / Math.max(1, run.battle.maxMorale);
  const totalCalls = Math.max(1, run.battle.cleanChants + run.battle.stalls);
  const quality = run.battle.cleanChants / totalCalls;
  let stars: 1 | 2 | 3 =
    moraleFrac >= 0.55 && quality >= 0.72 ? 3 : moraleFrac >= 0.25 && quality >= 0.5 ? 2 : 1;
  if (run.battle.suddenDeath) stars = 1;

  run.starsEarned = stars;
  run.bankedPayout = run.scrapPot;
  bankRunReward(meta, run.bankedPayout, true, stars, run.difficultyTier);
  run.phase = 'victory';
  cb?.onPhaseChange?.('victory');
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

  const prevBar = Math.floor(run.stageBeat / 4);
  run.stageTime += safeDt;
  if (audioStageBeat !== undefined && Number.isFinite(audioStageBeat)) {
    run.stageBeat = Math.max(run.stageBeat, audioStageBeat);
  } else {
    run.stageBeat += safeDt * (run.bpm / 60);
  }
  run.visualBeat = Math.max(0, run.stageBeat + visualOffsetBeats);
  syncChantClock(run.chant, run.stageBeat);

  // Decay visual timers
  run.battle.warbandVisualPos +=
    (run.battle.warbandPos - run.battle.warbandVisualPos) * Math.min(1, safeDt * 10);
  run.drumSwing = Math.max(0, run.drumSwing - safeDt * 4.5);
  run.leftDrumFlash = Math.max(0, run.leftDrumFlash - safeDt * 6.5);
  run.rightDrumFlash = Math.max(0, run.rightDrumFlash - safeDt * 6.5);
  run.playerHitFlash = Math.max(0, run.playerHitFlash - safeDt);
  run.missDuckTimer = Math.max(0, run.missDuckTimer - safeDt);
  run.stallFlashTimer = Math.max(0, run.stallFlashTimer - safeDt);
  if (run.chant.lastDrumHit) run.chant.lastDrumHit.age += safeDt;
  for (const e of run.battle.enemies) {
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - safeDt);
  }
  for (const u of run.battle.units) {
    if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - safeDt);
  }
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

  const stage = getCurrentStage(run);
  if (!run.battle.suddenDeath && run.stageBeat >= stage.songBeats) {
    run.battle.suddenDeath = true;
    setBanner(run, 'SUDDEN DEATH OUTRO! FINISH THEM! (1★ CAP)', 'warn', 3.0);
  }

  // Update encounter section banner as warband advances along the column
  const encInfo = findEncounterAtPos(stage, run.battle.warbandPos);
  if (encInfo && encInfo.encounter.phrase.label !== run.lastSectionLabel) {
    run.lastSectionLabel = encInfo.encounter.phrase.label;
    setBanner(run, encInfo.encounter.phrase.label, 'info', 1.8);
  }

  const curBar = run.chant.barIndex;

  const prepareCallBar = (bar: number): void => {
    if (run.callout.active && run.callout.active.resolved) {
      run.callout.active = null;
    }
    const allowNewCallout = !run.callout.active;
    const calloutReq = prepareEnemyTelegraphs(
      run.battle,
      bar,
      allowNewCallout,
      run.seed + bar * 13,
    );
    if (calloutReq && !run.callout.active) {
      if (calloutReq.isFinale) {
        startFinaleChain(
          run.callout,
          run.nextId++,
          calloutReq.enemy.id,
          bar + 1,
          calloutReq.damage,
        );
        setBanner(run, 'BOSS FINALE NEXT BAR! LISTEN CLOSE!', 'warn', 2.2);
      } else {
        startCallout(run.callout, run.nextId++, {
          sourceEnemyId: calloutReq.enemy.id,
          kind: 'pattern',
          label: `${calloutReq.enemy.name.toUpperCase()} CALLS!`,
          pattern: calloutReq.pattern,
          telegraphBar: bar + 1,
          damage: calloutReq.damage,
        });
      }
    } else if (
      allowNewCallout &&
      encInfo &&
      encInfo.encounter.phrase.hasSilenceCall &&
      !run.triggeredSilenceEncounters.includes(encInfo.index) &&
      !getIncomingThreat(run.battle).hasHeavySwing
    ) {
      run.triggeredSilenceEncounters.push(encInfo.index);
      startCallout(run.callout, run.nextId++, {
        sourceEnemyId: -1,
        kind: 'silence',
        label: 'SEARCHLIGHT SWEEP! SILENCE!',
        pattern: null,
        telegraphBar: bar + 1,
        damage: 20,
      });
    }
  };

  const applyBattleResolution = (
    resolveBar: number,
    cmd: CommandId | null,
    potency: number,
    allPerf: boolean,
  ): boolean => {
    const events = resolveResponseBar(
      run.battle,
      resolveBar,
      cmd,
      potency,
      allPerf,
      run.chant.fever,
      run.chant.commandHistory,
      getBattleModifiers(run),
    );

    if (cmd === 'war_call') {
      run.chant.fever = false;
      run.chant.cleanStreak = 0;
      run.chant.perfectStreak = 0;
      run.chant.warCallCooldownCycles = 8;
      run.chant.warCallRequiresFullStreak = true;
      pushEffect(run, { kind: 'war_call_nuke', x: 0.5, band: 2, duration: 0.85 });
      const mLabel =
        events.miracleTriggered === 'storm'
          ? 'MIRACLE: STORM!!'
          : events.miracleTriggered === 'blood_rain'
            ? 'MIRACLE: BLOOD-RAIN!!'
            : events.miracleTriggered === 'thunder'
              ? 'MIRACLE: THUNDER!!'
              : 'MIRACLE: QUAKE!!';
      pushJudge(run, mLabel, '#facc15', 0.5, 0.36);
    } else if (cmd === 'charge') {
      pushEffect(run, { kind: 'rally_wave', x: 0.5, band: 0, duration: 0.35 });
    } else if (cmd === 'volley' && events.damageDealt > 0) {
      pushEffect(run, { kind: 'volley_salvo', x: 0.5, band: 0, targetBand: 4, duration: 0.32 });
    } else if (cmd === 'attack' && events.damageDealt > 0) {
      pushEffect(run, {
        kind: events.chargedAction === 'assault' ? 'charge_slash' : 'hit_burst',
        x: 0.5,
        band: 1,
        duration: 0.3,
      });
    } else if (cmd === 'rally' && events.moraleHealed > 0) {
      pushEffect(run, { kind: 'rally_wave', x: 0.5, band: 0, duration: 0.4 });
      pushJudge(run, `+${events.moraleHealed} FLAG`, '#4ade80', 0.5, 0.5);
    }

    if (events.comboTriggered) {
      pushJudge(run, events.comboTriggered, '#facc15', 0.5, 0.36);
    }
    if (events.shieldShattered) {
      pushJudge(run, 'SHIELD SHATTERED!', '#facc15', 0.5, 0.42);
    }
    if (events.bossSummonedCount > 0) {
      setBanner(run, 'SOVEREIGN SUMMONS THRALLS! VOLLEY!', 'warn', 2.0);
    }
    if (events.dodgedBlast > 0) {
      pushJudge(run, `DODGED BLAST ${events.dodgedBlast}!`, '#4ade80', 0.5, 0.48);
    } else if (events.dodgedSwing > 0) {
      pushJudge(run, `DODGED SWING ${events.dodgedSwing}!`, '#4ade80', 0.5, 0.48);
    }
    if (events.damageBlocked > 0) {
      pushEffect(run, { kind: 'shield_block', x: 0.5, band: 0, duration: 0.34 });
      const blockLabel =
        events.damageReflected > 0
          ? `REFLECTED ${events.damageReflected}!`
          : events.chargedAction === 'parry'
            ? `CHARGED PARRY! STUNNED!`
            : events.staggeredAttackers > 0
              ? `PARRIED ${events.damageBlocked}! STUN!`
              : events.blockedSwing > 0
                ? `BLOCKED SWING ${events.blockedSwing}!`
                : `BLOCKED FIRE ${events.damageBlocked}!`;
      pushJudge(run, blockLabel, '#7dd3fc', 0.5, 0.5);
    }
    if (events.fallenUnitClasses.length > 0) {
      const label =
        events.fallenUnitClasses.length === 1
          ? `${events.fallenUnitClasses[0]?.replace('_', ' ').toUpperCase()} FELL!`
          : `${events.fallenUnitClasses.length} ORCS FELL!`;
      pushJudge(run, label, '#f87171', 0.5, 0.62);
    }
    if (events.damageTaken > 0) {
      run.playerHitFlash = 0.28;
      pushEffect(run, { kind: 'enemy_hit', x: 0.5, band: 0, duration: 0.3 });
      pushJudge(run, `-${events.damageTaken} DMG`, '#ef4444', 0.5, 0.56);
      cb?.onEnemyHit?.(events.damageTaken);
    }
    if (events.killedEnemyIds.length > 0) {
      addScrap(run, events.killedEnemyIds.length * 10);
    }
    if (events.freedCell) {
      run.rescuedCells += 1;
      unlockRosterClass(meta, events.freedCell.grantsUnit);
      addScrap(run, 20);
      pushEffect(run, { kind: 'cell_freed', x: 0.5, band: 1, duration: 0.5 });
      const learned = COMMAND_SPECS[events.freedCell.teachesCommand];
      setBanner(run, `FREED! LEARNED ${learned.name}!`, 'good', 2.4);
      cb?.onCellFreed?.(events.freedCell.teachesCommand);
    }

    if (isWarbandDefeated(run.battle)) {
      triggerDefeat(run, meta, cb);
      return true;
    }
    return false;
  };

  // Handle bar transitions cleanly (free-entry 3-hit chants: no dead lockout bars!)
  if (curBar > prevBar) {
    for (let bar = prevBar + 1; bar <= curBar; bar++) {
      const prevKind = getBarKind(bar - 1, run.chant.responseBarIndex);

      if (prevKind === 'count_in') {
        run.chant.responseBarIndex = null;
        prepareCallBar(bar);
      } else if (prevKind === 'response') {
        // Warband finished chanting back / enemy finished telegraphing -> open Call bar!
        run.chant.responseBarIndex = null;
        run.battle.activeOrder = null;
        run.battle.stalledThisBar = false;
        if (run.callout.active && run.callout.active.answerBar === bar) {
          setBanner(
            run,
            run.callout.active.kind === 'silence'
              ? 'SEARCHLIGHT! HANDS OFF!'
              : `ECHO NOW! ${run.callout.active.label}`,
            'warn',
            1.8,
          );
        } else {
          prepareCallBar(bar);
        }
      } else {
        // Completed a Call bar (bar - 1)
        const callBar = bar - 1;
        if (run.callout.active && run.callout.active.answerBar === callBar) {
          const res = finalizeCalloutBar(run.callout);
          if (res) {
            const source = run.battle.enemies.find((e) => e.id === res.callout.sourceEnemyId);
            if (res.succeeded) {
              run.battle.calloutsWon += 1;
              run.chant.cleanStreak += 1;
              if (res.allPerfect) run.chant.perfectStreak += 1;
              if (familyCount(run, 'rhythm') >= 3) {
                run.battle.morale = Math.min(run.battle.maxMorale, run.battle.morale + 8);
              }
              if (source && source.hp > 0) {
                source.staggerBars = 2;
                const counterDmg = res.callout.kind === 'finale' ? 28 : 18;
                source.hp = Math.max(0, source.hp - counterDmg);
                source.hitFlash = 0.25;
                if (source.hp === 0) run.battle.enemiesDefeated += 1;
              }
              addScrap(run, 18);
              pushEffect(run, {
                kind: 'parry_beam',
                x: 0.5,
                band: 0,
                targetBand: 3,
                duration: 0.36,
              });
              pushJudge(
                run,
                res.callout.kind === 'silence'
                  ? 'UNSEEN! +SCRAP'
                  : res.finaleCompleted
                    ? 'FINALE PARRIED!!'
                    : 'CALL PARRIED!!',
                '#7dd3fc',
                0.5,
                0.44,
              );
              if (res.finaleCompleted && source) {
                source.hp = 0;
                pushEffect(run, { kind: 'war_call_nuke', x: 0.5, band: 2, duration: 0.9 });
                pushJudge(run, 'WAR GOD FINALE!!', '#fef08a', 0.5, 0.36);
              }
              cb?.onCalloutResult?.(true, res.finaleCompleted);
            } else {
              run.battle.calloutsFailed += 1;
              dropFever(run.chant, 'CALL-OUT FAILED!');
              run.battle.morale = Math.max(0, run.battle.morale - res.callout.damage);
              run.playerHitFlash = 0.32;
              run.missDuckTimer = 0.45;
              pushEffect(run, { kind: 'enemy_hit', x: 0.5, band: 0, duration: 0.35 });
              pushJudge(
                run,
                res.callout.kind === 'silence'
                  ? `SPOTTED! -${res.callout.damage}`
                  : `CALL HIT! -${res.callout.damage}`,
                '#ef4444',
                0.5,
                0.46,
              );
              cb?.onCalloutResult?.(false, false);
              if (isWarbandDefeated(run.battle)) {
                triggerDefeat(run, meta, cb);
                return;
              }
            }

            if (res.nextFinalePattern && source && source.hp > 0) {
              const nextCo = startCallout(run.callout, run.nextId++, {
                sourceEnemyId: source.id,
                kind: 'finale',
                label: `FINALE DUEL ${run.callout.finaleStep}/${run.callout.finaleTotalSteps}!`,
                pattern: res.nextFinalePattern,
                telegraphBar: bar,
                damage: res.callout.damage,
                stepIndex: run.callout.finaleStep,
                totalSteps: run.callout.finaleTotalSteps,
              });
              run.chant.responseBarIndex = bar;
              run.battle.resolvedResponseBar = bar;
              run.battle.activeOrder = null;
              run.battle.stalledThisBar = false;
              cb?.onCalloutTelegraph?.(nextCo.pattern, false, bar * 4);
            } else if (res.succeeded) {
              run.chant.responseBarIndex = bar;
              run.battle.resolvedResponseBar = bar;
              run.battle.activeOrder = null;
              run.battle.stalledThisBar = false;
            } else {
              // Free-entry recovery right on `bar` after a missed Call-Out!
              run.chant.responseBarIndex = null;
              run.battle.activeOrder = null;
              run.battle.stalledThisBar = false;
              prepareCallBar(bar);
            }
          }
        } else {
          // Normal Call Bar -> recognize 3-hit command!
          const fin = finalizeCallBar(run.chant, callBar, {
            knownCommands: run.battle.knownCommands,
            feverThreshold: getFeverThreshold(run),
            attackDoubleFever: Boolean(run.commander?.trait.attackDoubleFever),
            keepFeverOnAlternate: hasBoon(run, 'drum_circle'),
          });
          const telegraphNow =
            run.callout.active &&
            !run.callout.active.resolved &&
            run.callout.active.telegraphBar === bar
              ? run.callout.active
              : null;

          if (fin.ok && fin.command) {
            run.battle.cleanChants += 1;
            if (fin.allPerfect) run.battle.perfectChants += 1;
            run.battle.activeOrder = fin.command;
            run.battle.activeOrderPotency = fin.potency;
            run.battle.stalledThisBar = false;
            run.stallFlashTimer = 0;
            if (fin.enteredFever) {
              pushJudge(run, 'WAAAGH! FEVER!!', '#f97316', 0.5, 0.36);
            }
            cb?.onChantRecognized?.(fin.command, fin.potency, fin.enteredFever, bar * 4);
            if (telegraphNow) {
              setBanner(
                run,
                telegraphNow.kind === 'silence'
                  ? 'SEARCHLIGHT NEXT BAR! STAY SILENT!'
                  : `LISTEN! ${telegraphNow.label}`,
                'warn',
                2.0,
              );
              cb?.onCalloutTelegraph?.(
                telegraphNow.pattern,
                telegraphNow.kind === 'silence',
                bar * 4,
              );
            }
          } else {
            run.battle.stalls += 1;
            run.battle.activeOrder = null;
            run.battle.activeOrderPotency = 0;
            run.battle.stalledThisBar = true;
            run.stallFlashTimer = 1.15;
            run.missDuckTimer = 0.28;
            pushJudge(run, fin.reason ?? 'STALLED!', '#f97316', 0.5, 0.48);
            cb?.onStall?.(fin.reason ?? 'STALLED!');

            // Enemies still punish stalled/idle bars immediately so timing + choice matter!
            if (applyBattleResolution(callBar, null, 0, false)) return;

            if (telegraphNow) {
              // Reserve `bar` so the enemy plays its Call-Out telegraph cleanly before you echo on `bar + 1`.
              run.chant.responseBarIndex = bar;
              run.battle.resolvedResponseBar = bar;
              setBanner(
                run,
                telegraphNow.kind === 'silence'
                  ? 'SEARCHLIGHT NEXT BAR! STAY SILENT!'
                  : `LISTEN! ${telegraphNow.label}`,
                'warn',
                2.0,
              );
              cb?.onCalloutTelegraph?.(
                telegraphNow.pattern,
                telegraphNow.kind === 'silence',
                bar * 4,
              );
            } else {
              // FREE ENTRY: no dead-bar lockout! `bar` is immediately open for a fresh Beat 1!
              run.chant.responseBarIndex = null;
              prepareCallBar(bar);
            }
          }
        }
      }
    }
    // Re-sync barKind immediately after transition updates to `responseBarIndex`.
    syncChantClock(run.chant, run.stageBeat);
  }

  const curKind = run.chant.barKind;

  // Pop warband chant-back syllables beat-by-beat (Beats 1, 2, 3, 4) in lockstep with audio!
  if (curKind === 'response' && run.battle.activeOrder) {
    const intBeat = Math.floor(run.stageBeat);
    if (intBeat > run.lastChantEchoBeat) {
      run.lastChantEchoBeat = intBeat;
      const slot = intBeat % 4;
      const syllables = getResponseSyllables(run.battle.activeOrder);
      const text = syllables[slot] ?? 'HUP!';
      const xPos = slot === 3 ? 0.5 : 0.28 + slot * 0.22;
      const color = slot === 3 ? '#4ade80' : run.chant.fever ? '#facc15' : '#fef08a';
      pushJudge(run, text, color, xPos, 0.56);
    }
  }

  // Beat 3 of every Response bar (barBeat >= 2.0): resolve warband command & enemy attacks together!
  if (
    curKind === 'response' &&
    run.chant.barBeat >= 2.0 &&
    run.battle.resolvedResponseBar < curBar
  ) {
    const rec = run.chant.lastRecognized;
    const cmd = rec && rec.barIndex === curBar - 1 ? rec.command : null;
    const potency = rec && rec.barIndex === curBar - 1 ? rec.potency : 0;
    const allPerf = rec && rec.barIndex === curBar - 1 ? rec.allPerfect : false;
    if (applyBattleResolution(curBar, cmd, potency, allPerf)) return;
  }

  // Stage Clear check: all living enemies defeated and warband reached stage exit (or Champion slain!)
  const championSlain =
    stage.hasChampion && livingEnemies(run.battle).every((e) => e.kind !== 'champion');
  if (isStageCleared(run.battle) || (championSlain && livingEnemies(run.battle).length === 0)) {
    completeStageOrCampaign(run, meta, cb);
  }
}
