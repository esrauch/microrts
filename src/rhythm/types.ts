/**
 * Pure data types for Space Orc Rhythm Commander — Patapon-Style Drummed Commands.
 * Zero DOM/Canvas/WebAudio imports so sim, validator, and bots run cleanly in Node.
 */

export type BeatJudge = 'perfect' | 'good' | 'miss';

/** Two war-drums: low left drum (DUM) and high right drum (KA). */
export type DrumId = 'dum' | 'ka';

export type DrumPattern = readonly [DrumId, DrumId, DrumId];

export type CommandId =
  | 'march' // DUM DUM DUM — advance 1 band (2 in Fever); blocked by contact
  | 'attack' // DUM DUM KA  — strike enemies in range (melee band 1; Lootas reach band 3)
  | 'defend' // KA  KA  DUM — shields up: blocks/parries enemy attacks landing this bar
  | 'charge' // DUM KA  KA  — rush forward & strike hard; leaves you exposed
  | 'retreat' // KA  DUM DUM — fall back 1 band out of a wind-up's reach
  | 'volley' // DUM KA  DUM — ranged barrage hitting up to band 4 (5 with Long Volley)
  | 'rally' // KA  DUM KA  — restore Morale & reinforce Fever
  | 'war_call'; // KA  KA  KA  — full Fever only: massive War God's Call AoE strike

export interface CommandSpec {
  readonly id: CommandId;
  readonly name: string;
  readonly pattern: DrumPattern;
  readonly shortDesc: string;
  readonly chantText: string;
  readonly starter: boolean;
  readonly requiresFever?: boolean;
}

export type UnitClassId = 'boyz' | 'shield_boyz' | 'lootas' | 'burnas';

export interface UnitClassSpec {
  readonly id: UnitClassId;
  readonly name: string;
  readonly role: string;
  readonly desc: string;
  readonly unlockCost: number;
}

export interface ClassGearSpec {
  readonly unitClass: UnitClassId;
  readonly name: string;
  readonly rank1Desc: string;
  readonly rank2Desc: string;
  readonly rank1Cost: number;
  readonly rank2Cost: number;
}

export type ClassGearLevels = Readonly<Record<UnitClassId, number>>;

export type BoonFamily = 'brutality' | 'cunning' | 'rhythm';

export type RhythmPhase =
  'commander_draft' | 'calibrating' | 'playing' | 'lull' | 'victory' | 'defeat' | 'war_camp';

export type MusicFeel = 'straight' | 'swing';

// =============================================================================
// Chant Engine State (4/4 alternating Call / Response bars)
// =============================================================================

export type BarKind = 'count_in' | 'call' | 'response';

export interface ChantHitSlot {
  readonly drum: DrumId;
  readonly judge: 'perfect' | 'good';
  readonly signedErrorMs: number;
  readonly beat: number;
}

export interface RecognizedChant {
  readonly command: CommandId;
  readonly potency: number;
  readonly allPerfect: boolean;
  readonly barIndex: number;
}

export interface ChantState {
  barIndex: number;
  barKind: BarKind;
  /** Bar index currently reserved for warband chant-back / callout telegraph (null = free-entry call!). */
  responseBarIndex: number | null;
  /** 0..4 beat offset within the current bar. */
  barBeat: number;
  /** Three drum slots for beats 1, 2, 3 of the active call bar. */
  slots: [ChantHitSlot | null, ChantHitSlot | null, ChantHitSlot | null];
  /** Tracks which call bar owns `slots` (handles early Beat 1 hits before boundary). */
  slotsBarIndex: number;
  brokenThisBar: boolean;
  stallReason: string | null;
  lastRecognized: RecognizedChant | null;
  /** Recent successfully executed commands (for combo capstones). */
  commandHistory: CommandId[];
  cleanStreak: number;
  perfectStreak: number;
  fever: boolean;
  feverBars: number;
  /** R1: cycles remaining before War God's Call can be invoked again. */
  warCallCooldownCycles: number;
  /** R1: after a War God's Call, Fever requires the full clean streak (no 3-Perfect shortcut). */
  warCallRequiresFullStreak: boolean;
  /** Clean uses per command — command card fades an entry after 3 clean uses, resets on fumble. */
  masteryCounts: Partial<Record<CommandId, number>>;
  /** Auto-recalibration rolling timing samples. */
  offsetSamplesMs: number[];
  suggestedOffsetDeltaMs: number | null;
  /** Most recent drum strike for drummer visuals and live timing readout. */
  lastDrumHit: {
    readonly drum: DrumId;
    readonly judge: BeatJudge;
    readonly signedErrorMs: number;
    age: number;
  } | null;
}

// =============================================================================
// Battlefield Column, Enemies, Cells & Call-Outs
// =============================================================================

export type EnemyKind =
  'trooper' | 'gunner' | 'brute' | 'shield_bearer' | 'mortar' | 'barricade' | 'elite' | 'champion';

export type EnemyIntent =
  | 'idle'
  | 'advance'
  | 'shoot'
  | 'windup'
  | 'swing'
  | 'mortar_blast'
  | 'boss_sweep'
  | 'boss_slam'
  | 'boss_summon'
  | 'callout'
  | 'silence_callout'
  | 'staggered';

export type WindupTarget = 'swing' | 'mortar_blast' | 'boss_sweep' | 'boss_slam';

export interface BattleEnemy {
  readonly id: number;
  readonly kind: EnemyKind;
  readonly name: string;
  /** Band coordinate along the column (`pos - warbandPos` = distance in bands). */
  pos: number;
  hp: number;
  readonly maxHp: number;
  readonly range: number;
  readonly baseDamage: number;
  intent: EnemyIntent;
  intentDamage: number;
  /** R5: Which named attack lands on the bar after `intent === 'windup'`. */
  pendingAttack: WindupTarget | null;
  /** Internal cycle counter for alternating fire / wind-up / advance beats. */
  cycle: number;
  /** R5: Champion boss 4-attack signature rotation index (0=Sweep, 1=Callout, 2=Slam, 3=Summon). */
  bossPatternStep: number;
  staggerBars: number;
  hitFlash: number;
  /** Call-out pattern assigned when `intent === 'callout'`. */
  calloutPattern: DrumPattern | null;
  /** Champion Finale trigger flag so the 3-call Finale launches once. */
  finaleTriggered: boolean;
  /** True if spawned by the Champion's Summon attack (priority Volley target). */
  isSummoned?: boolean;
}

export interface BattleCell {
  readonly id: number;
  readonly pos: number;
  hp: number;
  readonly maxHp: number;
  readonly teachesCommand: CommandId;
  readonly grantsUnit: UnitClassId;
  readonly label: string;
  freed: boolean;
}

export interface FireBand {
  readonly pos: number;
  barsLeft: number;
}

export interface WarbandUnit {
  readonly id: number;
  readonly unitClass: UnitClassId;
  /** Formation row: 0 = shields front, 1 = melee/spear/burna middle, 2 = ranged back. */
  readonly row: 0 | 1 | 2;
  readonly range: number;
  hp: number;
  readonly maxHp: number;
  alive: boolean;
  hitFlash: number;
}

export type MiracleKind = 'quake' | 'storm' | 'blood_rain' | 'thunder';

export interface ActiveMiracle {
  readonly kind: MiracleKind;
  barsLeft: number;
}

export interface BattleState {
  /** Integer column position of the warband front. */
  warbandPos: number;
  warbandVisualPos: number;
  /** Reaching this band with all enemies defeated clears the stage. */
  stageGoalPos: number;
  /** Warboss Flag-Bearer HP (mirrors `morale` for backwards-compatible telemetry/HUD). */
  morale: number;
  maxMorale: number;
  /** R3: Individual units in formation (shields front, spears/burnas middle, lootas back). */
  units: WarbandUnit[];
  /** Number of units that have fallen in this run (restorable at Lull Reinforcement). */
  fallenUnits: number;
  /** R4: Charge (`DUM KA KA`) empowers the very next Attack (assault) or Defend (parry). */
  chargedReady: boolean;
  /** R4: Active War God Miracle weather/battlefield state. */
  activeMiracle: ActiveMiracle | null;
  squad: UnitClassId[];
  knownCommands: CommandId[];
  enemies: BattleEnemy[];
  cells: BattleCell[];
  fireBands: FireBand[];
  activeOrder: CommandId | null;
  activeOrderPotency: number;
  stalledThisBar: boolean;
  defendingThisBar: boolean;
  exposedThisBar: boolean;
  /** True once the response bar's beat-3 resolution has fired for the current bar. */
  resolvedResponseBar: number;
  /** True once telegraphs for the current call bar have been prepared. */
  preparedCallBar: number;
  suddenDeath: boolean;
  /** Stage stats for stars & telemetry. */
  cleanChants: number;
  perfectChants: number;
  stalls: number;
  calloutsWon: number;
  calloutsFailed: number;
  enemiesDefeated: number;
}

export type CalloutKind = 'pattern' | 'silence' | 'finale';

export interface ActiveCallout {
  readonly id: number;
  readonly sourceEnemyId: number;
  readonly kind: CalloutKind;
  readonly label: string;
  /** Pattern the player must echo on beats 1-2-3 (`null` for silence calls). */
  readonly pattern: DrumPattern | null;
  readonly telegraphBar: number;
  readonly answerBar: number;
  readonly damage: number;
  /** Finale step tracker (`1..3` for 3-call Finale, `1/1` otherwise). */
  readonly stepIndex: number;
  readonly totalSteps: number;
  slots: [ChantHitSlot | null, ChantHitSlot | null, ChantHitSlot | null];
  broken: boolean;
  resolved: boolean;
  succeeded: boolean | null;
}

export interface CalloutState {
  active: ActiveCallout | null;
  finaleQueue: readonly DrumPattern[];
  finaleSourceEnemyId: number | null;
  finaleStep: number;
  finaleTotalSteps: number;
}

// =============================================================================
// Music Sections, Encounters & Stage Config
// =============================================================================

export interface MusicSectionSpec {
  readonly id: string;
  readonly bars: number;
  readonly feel: MusicFeel;
  readonly kick: readonly number[];
  readonly snare: readonly number[];
  readonly hat: readonly number[];
  readonly bass: readonly number[];
  readonly lead: readonly number[];
  readonly harmony: readonly number[];
}

export interface SongSectionRef {
  readonly sectionId: string;
  readonly startBeat: number;
  readonly endBeat: number;
  readonly label: string;
}

export interface EncounterEnemySpec {
  readonly kind: EnemyKind;
  /** Offset in bands from the encounter's anchor position. */
  readonly offset: number;
  readonly hpMul?: number;
}

export interface EncounterCellSpec {
  readonly offset: number;
  readonly teachesCommand: CommandId;
  readonly grantsUnit: UnitClassId;
  readonly label: string;
}

export interface EncounterPhraseSpec {
  readonly id: string;
  readonly label: string;
  readonly sectionId: string;
  /** Band span occupied by this encounter. */
  readonly lengthBands: number;
  readonly enemies: readonly EncounterEnemySpec[];
  readonly cell?: EncounterCellSpec;
  /** Optional silence searchlight call-out triggered on entering this encounter. */
  readonly hasSilenceCall?: boolean;
}

export interface PlacedEncounter {
  readonly phrase: EncounterPhraseSpec;
  readonly startPos: number;
  readonly endPos: number;
}

export interface StageConfig {
  readonly stage: 1 | 2 | 3;
  readonly title: string;
  readonly bpm: number;
  /** Standard song length in beats; exceeding it triggers Sudden-Death Outro (1★ cap). */
  readonly songBeats: number;
  readonly hasChampion: boolean;
  readonly bossLabel: string;
  readonly sections: readonly SongSectionRef[];
  readonly encounters: readonly PlacedEncounter[];
  readonly stageGoalPos: number;
}

// =============================================================================
// Commanders, Traits, Boons & Meta Save
// =============================================================================

export interface CommanderTraitSpec {
  readonly id: string;
  readonly name: string;
  readonly upside: string;
  readonly downside: string;
  /** Attack builds Fever twice as fast (Blood-Drunk). */
  readonly attackDoubleFever?: boolean;
  /** Defend's Perfect window multiplier (Blood-Drunk: 0.72). */
  readonly defendWindowMul?: number;
  /** Bonus starting/max Morale fraction (Heavy-Footed: +0.3). */
  readonly moraleMul?: number;
  /** March capped at 1 band even in Fever (Heavy-Footed). */
  readonly heavyMarch?: boolean;
  readonly scrapMul?: number;
  readonly softAudioCue?: boolean;
  /** Fever starts 1 clean chant earlier (Red-Painted). */
  readonly fastFever?: boolean;
  readonly bonusBpm?: number;
}

export interface CommanderArchetypeSpec {
  readonly id: string;
  readonly name: string;
  readonly title: string;
  readonly specialty: string;
  readonly rarity: 'common' | 'rare' | 'epic';
  readonly startingFamily: BoonFamily;
  readonly starterPerk: 'cleave_power' | 'flank_charge' | 'volley_mek';
  readonly startingMorale: number;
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
  readonly kind: 'effect' | 'combo';
  readonly rarity: 'common' | 'rare';
  readonly levels: readonly string[];
  readonly maxLevel: number;
  readonly unlockCost: number;
}

// =============================================================================
// Visual Feedback, Meta Save & Top-Level Run State
// =============================================================================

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
    | 'hit_burst'
    | 'parry_beam'
    | 'shield_block'
    | 'volley_salvo'
    | 'charge_slash'
    | 'cell_freed'
    | 'war_call_nuke'
    | 'enemy_hit'
    | 'rally_wave';
  /** Normalized X (0..1) and band offset from warband front. */
  readonly x: number;
  readonly band: number;
  readonly targetBand?: number;
  age: number;
  readonly duration: number;
}

export interface MetaSaveState {
  warScrap: number;
  unlockedCommanders: string[];
  unlockedBoons: string[];
  unlockedClasses: UnitClassId[];
  selectedSquad: [UnitClassId, UnitClassId, UnitClassId];
  /** R6: Per-class crafted gear IDs (capped per difficulty tier at run start). */
  gearLoadout: Record<UnitClassId, string[]>;
  commanderRerollsLevel: number;
  startingHeatLevel: number;
  salvageLevel: number;
  highestDifficultyTier: number;
  selectedDifficultyTier: number;
  calibrationMs: number;
  visualOffsetMs: number;
  assistMode: boolean;
  muted: boolean;
  bestStars: number;
  totalRuns: number;
}

export interface RhythmRunState {
  readonly seed: number;
  phase: RhythmPhase;
  readonly difficultyTier: number;
  /** R6: Active tier-capped gear ranks per unit class for this run. */
  readonly classGear: ClassGearLevels;
  assistMode: boolean;
  assistUsed: boolean;

  commanderChoices: RolledCommander[];
  rerollsLeft: number;
  commander: RolledCommander | null;
  commanderSpec: CommanderArchetypeSpec;

  readonly stages: readonly [StageConfig, StageConfig, StageConfig];
  stageIndex: 0 | 1 | 2;
  stageBeat: number;
  visualBeat: number;
  stageTime: number;
  bpm: number;

  chant: ChantState;
  battle: BattleState;
  callout: CalloutState;

  /** Visual timers & audio ducking. */
  drumSwing: number;
  leftDrumFlash: number;
  rightDrumFlash: number;
  playerHitFlash: number;
  missDuckTimer: number;
  /** Brief timer showing "THE WARBAND HESITATES" on stall without locking out the next bar. */
  stallFlashTimer: number;
  /** Tracks last integer beat index that popped a beat-by-beat warband chant syllable. */
  lastChantEchoBeat: number;
  lastSectionLabel: string;
  /** Tracks which silence encounter indices have fired. */
  triggeredSilenceEncounters: number[];

  boons: BoonSpec[];
  boonLevels: Record<string, number>;
  lullOffer: BoonSpec[];
  lullLoopBeat: number;
  rescuedCells: number;

  scrapPot: number;
  bankedPayout: number;
  starsEarned: 0 | 1 | 2 | 3;

  judges: FloatingJudge[];
  effects: RhythmEffect[];
  banner: { text: string; tone: 'info' | 'good' | 'warn'; ttl: number } | null;
  nextId: number;
}
