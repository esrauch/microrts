/**
 * Pure data types for Space Orc Rhythm Commander — 2-Lane Beat-Stepped Tactical Action.
 * Zero DOM/Canvas imports so all simulation, wave generation, and bot tests run headlessly.
 */

export type BeatJudge = 'perfect' | 'good' | 'miss';

export type LaneSide = 'left' | 'right';

export type BoonFamily = 'brutality' | 'cunning' | 'rhythm';

export type PlayerActionKind = 'strike' | 'guard' | 'swap' | 'overdrive';

export type RhythmPhase =
  'commander_draft' | 'calibrating' | 'playing' | 'lull' | 'victory' | 'defeat' | 'war_camp';

export type MusicFeel = 'straight' | 'swing' | 'halftime';

/**
 * Backing groove for a stage/lull. Intentionally leaves the lead slot open so the
 * player's STRIKE, GUARD, and SWAP taps play the actual melodic riffs, snares, and fills!
 */
export interface MusicGrooveSpec {
  readonly id: string;
  readonly bars: number;
  readonly feel: MusicFeel;
  /** Sub-kick & pulse drum hits per 16th-step (0..1). */
  readonly kick: readonly number[];
  /** Quiet backbeat ghost snare / rim hits (player STRIKE supplies the main punch). */
  readonly backbeat: readonly number[];
  /** Hi-hat pulse (0..1). */
  readonly hat: readonly number[];
  /** Heavy bassline MIDI notes per 16th-step (0 = rest). */
  readonly bass: readonly number[];
  /** Melodic power-chord riff MIDI notes triggered by the player's STRIKEs (1 per beat). */
  readonly leadRiff: readonly number[];
  /** Brass/chant accent notes unlocked by rescued Orc cells & Heat. */
  readonly brassStem: readonly number[];
}

// =============================================================================
// Live Tactical Battlefield Entities (Left/Right Lanes × Rows 0..3)
// =============================================================================

export type EnemyKind = 'trooper' | 'bunker' | 'mortar' | 'cell' | 'boss';

export type EnemyIntent =
  | 'march' // Advancing down the lane
  | 'aim_shot' // Parriable projectile down its own lane (`telegraphBeats` -> 0 fires!)
  | 'bunker_blast' // Heavy parriable bunker cannon blast (`telegraphBeats` -> 0 fires!)
  | 'mortar_lock' // UNBLOCKABLE red hazard painted on `targetLane` (`telegraphBeats` -> 0 hits!)
  | 'boss_plasma' // Parriable Boss plasma volley on `targetLane` (parry STAGGERS Boss!)
  | 'boss_sweep' // UNBLOCKABLE Boss lane beam on `targetLane` (must SWAP!)
  | 'staggered' // Boss or Bunker stunned/cracked — takes 2× damage!
  | 'captive'; // Prison cell waiting to be smashed open

export interface EnemyUnit {
  readonly id: number;
  readonly kind: EnemyKind;
  lane: LaneSide;
  /** Depth row: 0 = horizon backline, 1 = mid-back, 2 = mid-front, 3 = clash line. */
  row: number;
  /** Smoothly interpolated visual row for juicy marching & knockback recoil. */
  visualRow: number;
  hp: number;
  maxHp: number;
  /** Armored enemies take reduced damage from plain strikes unless cracked/pierced/flanked. */
  armored: boolean;
  /** Current tactical action & countdown (in beats; fires when it ticks down to 0). */
  intent: EnemyIntent;
  telegraphBeats: number;
  /** Target lane for attacks (usually `this.lane`, or chosen L/R for Boss & Mortar). */
  targetLane: LaneSide;
  /** Cooldown beats before starting the next windup. */
  cooldownBeats: number;
  /** Boss pattern index to cycle readable attacks cleanly. */
  patternStep: number;
  /** Visual hit-flash timer (seconds). */
  hitFlash: number;
  /** Visual attack-flare timer (seconds). */
  attackFlash: number;
}

/** One authored spawn entry inside a tactical wave template. */
export interface WaveSpawnSpec {
  readonly kind: EnemyKind;
  readonly lane: LaneSide;
  readonly row: number;
  readonly hp: number;
  readonly armored?: boolean;
  /** Initial beats before first attack windup so waves stagger cleanly. */
  readonly initialCooldown: number;
}

export interface WaveTemplateSpec {
  readonly id: string;
  readonly stage: 1 | 2 | 3;
  readonly waveIndex: 0 | 1 | 2;
  readonly name: string;
  readonly isBossWave?: boolean;
  readonly spawns: readonly WaveSpawnSpec[];
}

// =============================================================================
// Commanders, Traits & Rule-Breaking War God Boons
// =============================================================================

export interface CommanderTraitSpec {
  readonly id: string;
  readonly name: string;
  readonly upside: string;
  readonly downside: string;
  readonly heatGainMul?: number;
  readonly guardWindowMul?: number;
  readonly bonusHearts?: number;
  readonly scrapMul?: number;
  readonly softAudioCue?: boolean;
  readonly bonusBpm?: number;
  readonly swapBonusHeat?: number;
}

export interface CommanderArchetypeSpec {
  readonly id: string;
  readonly name: string;
  readonly title: string;
  readonly specialty: string;
  readonly rarity: 'common' | 'rare' | 'epic';
  readonly startingFamily: BoonFamily;
  /** Signature starter perk applied from Beat 0! */
  readonly starterPerk: 'pierce_perfect' | 'flank_crit' | 'parry_spark';
  readonly startingHearts: number;
  readonly heatGainMul: number;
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
  readonly levels: readonly string[];
  readonly maxLevel: number;
  readonly unlockCost: number;
}

// =============================================================================
// Visual Feedback, Meta Save & Run State
// =============================================================================

export interface DamageLog {
  trooperHits: number;
  bunkerHits: number;
  mortarHits: number;
  bossHits: number;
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
    | 'strike_volley'
    | 'rail_beam'
    | 'flame_sweep'
    | 'ram_slam'
    | 'parry_reflect'
    | 'guard_clang'
    | 'enemy_shot'
    | 'mortar_blast'
    | 'boss_beam'
    | 'enemy_boom'
    | 'cell_freed'
    | 'overdrive_drop'
    | 'finale_nuke'
    | 'chant_back';
  readonly x: number;
  readonly y: number;
  readonly x2?: number;
  readonly y2?: number;
  readonly lane?: LaneSide;
  age: number;
  readonly duration: number;
}

export interface MetaSaveState {
  warScrap: number;
  unlockedCommanders: string[];
  unlockedBoons: string[];
  commanderRerollsLevel: number; // 0..2
  startingHeatLevel: number; // 0..2
  salvageLevel: number; // 0..3
  highestDifficultyTier: number;
  selectedDifficultyTier: number;
  calibrationMs: number;
  visualOffsetMs: number;
  assistMode: boolean;
  muted: boolean;
  bestStars: number;
  totalRuns: number;
}

export interface StageConfig {
  readonly stage: 1 | 2 | 3;
  readonly title: string;
  readonly bpm: number;
  readonly grooveId: string;
  readonly waves: readonly [WaveTemplateSpec, WaveTemplateSpec, WaveTemplateSpec];
}

export interface RhythmRunState {
  readonly seed: number;
  phase: RhythmPhase;
  readonly difficultyTier: number;
  assistMode: boolean;
  assistUsed: boolean;

  /** Pre-run weighted-RNG Commander Draft. */
  commanderChoices: RolledCommander[];
  rerollsLeft: number;
  commander: RolledCommander | null;
  commanderSpec: CommanderArchetypeSpec;

  /** 3-stage campaign layout (each stage = 3 discrete tactical waves). */
  readonly stages: readonly [StageConfig, StageConfig, StageConfig];
  stageIndex: 0 | 1 | 2;
  waveIndex: 0 | 1 | 2;
  /** Beat counter inside the current stage (advances strictly with audio clock). */
  stageBeat: number;
  visualBeat: number;
  stageTime: number;
  bpm: number;

  /** Live 2-lane tactical board! */
  enemies: EnemyUnit[];
  /** Discrete Warband Hearts (every heart = visible Orc health; 0 = Routed!). */
  hearts: number;
  maxHearts: number;
  /** Tracks whether player took a hit during the current wave (for Blood Rally boon). */
  tookHitThisWave: boolean;
  damageLog: DamageLog;

  /** Player tactical position & beat-stepped combat state. */
  armyLane: LaneSide;
  armyLaneVisual: number; // 0 = left, 1 = right
  scrollDist: number;
  /** Beat index when player last executed an action (prevents double-judging same slot). */
  lastActionBeat: number;
  /** Fractional half-beat index used by Double-Time Dakka (`&` off-beats). */
  lastHalfBeat: number;
  /** Beat index currently protected by a live GUARD / PARRY. */
  guardActiveBeat: number;
  /** Consecutive pure STRIKEs without guarding/swapping (powers Blood-Drum Frenzy!). */
  strikeStreak: number;
  /** True right after a SWAP until next beat (powers Ambush Flank crit!). */
  flankReady: boolean;
  /** True when player intentionally rested/guarded with Rail-Slug Charge boon! */
  chargeReady: boolean;
  /** Last integer beat processed by the enemy AI / board stepper. */
  lastTickedBeat: number;
  /** Beats of quiet pause between waves while new enemies march in from the horizon. */
  waveIntroBeats: number;

  /** Rhythm flow & Heat. */
  heat: number; // 0..100
  combo: number;
  maxCombo: number;
  perfects: number;
  goods: number;
  misses: number;
  kills: number;
  parries: number;
  /** Consecutive on-beat Perfects (every 4 -> Warband Chant-Back!). */
  barPerfects: number;
  drumSwing: number;
  drumPerfectFlash: number;
  chantBackTimer: number;
  /** Brief flash when player takes a hit (seconds). */
  playerHitFlash: number;

  /** Rescued Orc cells (each adds Raider/Gunner firepower + brass music stem!). */
  rescuedCells: number;
  boons: BoonSpec[];
  boonLevels: Record<string, number>;
  lullOffer: BoonSpec[];
  microBoons: string[];
  stageStartJudged: { perfects: number; goods: number; misses: number };
  tempoShieldLeft: number;
  lullLoopBeat: number;

  /** Stage payout & meta tracking. */
  scrapPot: number;
  bankedPayout: number;
  starsEarned: 0 | 1 | 2 | 3;

  /** Auto-recalibration rolling error samples. */
  offsetSamplesMs: number[];
  suggestedOffsetDeltaMs: number | null;

  judges: FloatingJudge[];
  effects: RhythmEffect[];
  banner: { text: string; tone: 'info' | 'good' | 'warn'; ttl: number } | null;
  nextId: number;
}
