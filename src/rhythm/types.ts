/**
 * Pure data types for Space Orc Rhythm Commander (zero DOM/Canvas imports).
 * Clean IP-agnostic schema so original Space Orc vocabulary can stay standalone
 * or reskin 1:1 to a licensed IP without touching gameplay code.
 */

export type BeatJudge = 'perfect' | 'good' | 'miss';

export type LaneSide = 'left' | 'right';

export type BoonFamily = 'brutality' | 'cunning';

export type QteKind =
  'parry' | 'snipe' | 'chain' | 'hold_counter' | 'stealth_silence' | 'lane_shuffle' | 'finale_step';

export type RhythmPhase =
  | 'commander_draft'
  | 'calibrating'
  | 'playing'
  | 'lull'
  | 'sudden_death'
  | 'victory'
  | 'defeat'
  | 'war_camp';

export type MusicFeel = 'straight' | 'swing' | 'halftime';

export interface MusicPhraseSpec {
  readonly id: string;
  readonly bars: number;
  readonly feel: MusicFeel;
  /** 16-step per bar kick pattern (length = 16). */
  readonly kickSteps: readonly number[];
  /** 16-step per bar snare/tom pattern. */
  readonly snareSteps: readonly number[];
  /** 16-step bass MIDI notes (0 = rest). */
  readonly bassNotes: readonly number[];
  /** 16-step lead/chant accent notes (0 = rest). */
  readonly leadNotes: readonly number[];
  /** True during quiet searchlight stealth bridges (drops heavy kick/lead). */
  readonly quiet?: boolean;
}

export interface QteTargetPoint {
  /** Normalized portrait playfield X (`0.15..0.85`). */
  readonly x: number;
  /** Normalized portrait playfield Y (`0.18..0.68`). */
  readonly y: number;
  readonly label?: string;
}

export interface QteCallSpec {
  /** Beat index within the phrase where this QTE resolves (e.g. beat 7 = Bar 2 Beat 4). */
  readonly beatOffset: number;
  /** Beat index within the phrase where telegraph appears (must be <= beatOffset - 4!). */
  readonly telegraphOffset: number;
  /** Beat duration of the active gesture window (e.g. 2 beats for Stealth Silence or Hold). */
  readonly durationBeats: number;
  readonly kind: QteKind;
  readonly label: string;
  /** For `lane_shuffle`, which half of the vertical lane is SAFE. */
  readonly safeLane?: LaneSide;
  /** Target point(s) in normalized playfield space (`snipe` = 1 pt, `chain` = 3 pts). */
  readonly points: readonly QteTargetPoint[];
  /** If true, passing this QTE rescues a caged Orc cell (new unit + musical stem!). */
  readonly rescuesCell?: boolean;
  /** Optional damage dealt to enemy counter / Boss on Perfect/Good. */
  readonly damage?: number;
  /** Optional Morale penalty on Miss. */
  readonly moralePenalty?: number;
}

export interface ChartPhraseSpec {
  readonly id: string;
  readonly stage: 1 | 2 | 3;
  readonly name: string;
  readonly bars: number;
  readonly musicId: string;
  /** Enemy prop archetype shown at the top of the lane during this phrase. */
  readonly encounterKind: 'march' | 'bunker' | 'cell' | 'volley' | 'boss';
  readonly calls: readonly QteCallSpec[];
}

export interface ActiveQteState {
  readonly id: number;
  readonly spec: QteCallSpec;
  readonly telegraphBeat: number;
  readonly resolveBeat: number;
  /** Live finger-linked node indices for `chain` swipe. */
  chainHits: number[];
  /** True while holding GUARD for `hold_counter`. */
  holding: boolean;
  /** True if player stayed silent during `stealth_silence` sweep beats. */
  stealthIntact: boolean;
  resolved: boolean;
  result: BeatJudge | null;
}

export interface CommanderTraitSpec {
  readonly id: string;
  readonly name: string;
  readonly upside: string;
  readonly downside: string;
  readonly heatGainMul?: number;
  readonly guardWindowMul?: number;
  readonly moraleMaxBonus?: number;
  readonly shuffleDelayBeats?: number;
  readonly scrapMul?: number;
  readonly softAudioCue?: boolean;
  readonly chainBonusDmg?: number;
  readonly missMoraleChip?: number;
}

export interface CommanderArchetypeSpec {
  readonly id: string;
  readonly name: string;
  readonly title: string;
  readonly specialty: string;
  readonly rarity: 'common' | 'rare' | 'epic';
  readonly startingFamily: BoonFamily;
  readonly strikeDmgMul: number;
  readonly snipeDmgMul: number;
  readonly chainDmgMul: number;
  readonly heatGainMul: number;
  /** Meta unlock cost in War-Scrap (`0` = unlocked at start). */
  readonly unlockCost: number;
}

export interface RolledCommander {
  readonly archetypeId: string;
  readonly name: string;
  readonly title: string;
  readonly trait: CommanderTraitSpec;
  readonly seed: number;
}

export interface BoonSpec {
  readonly id: string;
  readonly name: string;
  readonly family: BoonFamily;
  readonly desc: string;
  readonly kind: 'army_stem' | 'beat_kit' | 'heat_finale';
  /** Meta unlock cost in War-Scrap (`0` = in starting pool). */
  readonly unlockCost: number;
}

export interface StitchedPhrase {
  readonly phrase: ChartPhraseSpec;
  readonly music: MusicPhraseSpec;
  readonly startBeat: number;
  readonly endBeat: number;
}

export interface StitchedStage {
  readonly stage: 1 | 2 | 3;
  readonly title: string;
  readonly bpm: number;
  readonly startBeat: number;
  readonly totalBeats: number;
  readonly phrases: readonly StitchedPhrase[];
}

export interface FloatingJudge {
  readonly id: number;
  readonly text: string;
  readonly color: string;
  readonly x: number;
  readonly y: number;
  age: number;
  readonly life: number;
}

export interface RhythmEffect {
  readonly id: number;
  readonly kind:
    | 'drum_boom'
    | 'snipe_beam'
    | 'chain_arc'
    | 'guard_clang'
    | 'lane_blast'
    | 'overdrive_drop'
    | 'finale_nuke'
    | 'cell_freed'
    | 'chant_back';
  readonly x: number;
  readonly y: number;
  readonly x2?: number;
  readonly y2?: number;
  readonly safeLane?: LaneSide;
  readonly points?: readonly QteTargetPoint[];
  age: number;
  readonly duration: number;
}

export interface MetaSaveState {
  warScrap: number;
  unlockedCommanders: string[];
  unlockedBoons: string[];
  /** Modest capped War-Camp QoL upgrades (skill stays king!). */
  commanderRerollsLevel: number; // 0..2
  startingHeatLevel: number; // 0..2 (+10% starting Heat per rank)
  salvageLevel: number; // 0..3 (25% -> 40% wipe salvage)
  /** Stacking difficulty tiers unlocked by Stage 3 wins (`0` = Base, `1+` = Iron Tier). */
  highestDifficultyTier: number;
  selectedDifficultyTier: number;
  /** Audio/touch calibration offset in milliseconds. */
  calibrationMs: number;
  assistMode: boolean;
  muted: boolean;
  bestStars: number;
  totalRuns: number;
}

export interface RhythmRunState {
  readonly seed: number;
  phase: RhythmPhase;
  readonly difficultyTier: number;
  assistMode: boolean;

  /** Pre-run weighted-RNG Commander Draft (`3` offered Commanders). */
  commanderChoices: RolledCommander[];
  rerollsLeft: number;
  commander: RolledCommander | null;
  commanderSpec: CommanderArchetypeSpec;

  /** Stitched 3-stage campaign track. */
  readonly stages: readonly [StitchedStage, StitchedStage, StitchedStage];
  stageIndex: 0 | 1 | 2;
  /** Continuous beat position within the current stage (`0 .. stage.totalBeats`). */
  stageBeat: number;
  /** Total elapsed seconds inside the active stage/lull. */
  stageTime: number;
  /** Current BPM (scales cleanly with stage & difficulty tier). */
  bpm: number;

  /** Core combat / rhythm state. */
  morale: number;
  maxMorale: number;
  heat: number; // 0..100
  combo: number;
  maxCombo: number;
  perfects: number;
  goods: number;
  misses: number;
  /** Number of consecutive Perfect hits inside the current 4-beat bar (4 -> Chant-Back!). */
  barPerfects: number;
  lastJudgedBeat: number;
  lastBeatTicked: number;
  /** Current safe track occupied by the Space Orc warband. */
  armyLane: LaneSide;
  /** Visual interpolation X (`0` = left, `1` = right) for smooth lane shuffling. */
  armyLaneVisual: number;
  /** Scroll distance upward along the vertical two-track battlefield. */
  scrollDist: number;
  /** Orc Drummer animation state (`0..1` punch decay on each beat hit). */
  drumSwing: number;
  drumPerfectFlash: number;
  /** Warband chant-back weapon-raise timer (seconds, visible when muted!). */
  chantBackTimer: number;
  /** Guard button currently held down. */
  guardHeld: boolean;
  /** Enemy / Stage 3 Boss health bar (Stage 1 & 2 = Outpost/Counter HP, Stage 3 = Rival God Boss HP). */
  bossHp: number;
  bossMaxHp: number;
  bossLabel: string;
  /** Number of rescued Orc cells (each adds unit visuals + musical stem layer!). */
  rescuedCells: number;
  /** Active run-only War God boons + current lull offer. */
  boons: BoonSpec[];
  lullOffer: BoonSpec[];
  lullLoopBeat: number;

  /** Active & upcoming QTEs for the current stage. */
  qtes: ActiveQteState[];
  /** True during the Stage 3 Multi-Beat Big Finale sequence. */
  finaleActive: boolean;
  finaleGradeHits: number;
  /** Sudden-death outro active (soft-fail on Stage 3 timeout -> caps stars at 1). */
  suddenDeath: boolean;
  /** Accumulated War-Scrap pot (scales steeply Stage 1 -> Stage 2 -> Stage 3 Victory). */
  scrapPot: number;
  /** Final payout banked on Victory / Cash Out / Wipe. */
  bankedPayout: number;
  starsEarned: 0 | 1 | 2 | 3;

  /** Auto-recalibration rolling signed error samples (ms: positive = late, negative = early). */
  offsetSamplesMs: number[];
  suggestedOffsetDeltaMs: number | null;

  /** Short-lived visual feedback & banners. */
  judges: FloatingJudge[];
  effects: RhythmEffect[];
  banner: { text: string; tone: 'info' | 'good' | 'warn'; ttl: number } | null;
  nextId: number;
}
