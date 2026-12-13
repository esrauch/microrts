/**
 * Pure data types for Space Orc Rhythm Commander — Battlefield-as-Note-Highway
 * (Muse Dash × Taiko × Guitar Hero in a 2-lane vertical heavy-metal pixel battlefield).
 * Zero DOM/Canvas imports.
 */

export type BeatJudge = 'perfect' | 'good' | 'miss';

export type LaneSide = 'left' | 'right';

export type NoteLane = 'left' | 'right' | 'both';

export type NoteKind =
  | 'trooper' // Tap LEFT or RIGHT on impact -> cleave & explode Trooper!
  | 'plasma' // FLICK UP / tap PARRY ([W/↑/S]) -> deflect cyan orb straight back into Boss!
  | 'hold' // Press & HOLD LEFT or RIGHT through Armored Bunker / Siege Beam!
  | 'both' // Tap LEFT+RIGHT together (or center PARRY/SLAM pad) -> Twin-Drummer golden shockwave!
  | 'cell' // Bonus green Prison Cell -> smash for +20 Morale & extra harmony stem (no penalty if missed)
  | 'mine'; // Red Spiked Mortar Mine -> DO NOT TAP! Dodge (or Perfect-smash with Hazard Smasher boon!)

export type QteKind = 'mash' | 'chain' | 'stealth' | 'finale';

export interface ChainNode {
  readonly x: number;
  readonly y: number;
  readonly lane: LaneSide;
  hit: boolean;
}

export interface FinaleStep {
  readonly beat: number;
  readonly verb: 'left' | 'right' | 'parry' | 'both';
  readonly label: 'LOCK!' | 'ARM!' | 'PAINT!' | 'DETONATE!!';
  state: 'active' | 'hit' | 'missed';
}

export interface ChartQteSpec {
  readonly kind: QteKind;
  readonly startBeat: number;
  readonly endBeat: number;
  readonly label: string;
  readonly targetHits?: number;
  readonly chainNodes?: number;
  readonly mirrored?: boolean;
}

export interface LiveQte {
  readonly id: number;
  readonly kind: QteKind;
  readonly startBeat: number;
  readonly endBeat: number;
  readonly label: string;
  state: 'upcoming' | 'active' | 'succeeded' | 'failed';
  hits: number;
  readonly targetHits: number;
  readonly nodes: ChainNode[];
  spotted: boolean;
  readonly steps: FinaleStep[];
}

export type BoonFamily = 'brutality' | 'cunning' | 'rhythm';

export type RhythmPhase =
  'commander_draft' | 'calibrating' | 'playing' | 'lull' | 'victory' | 'defeat' | 'war_camp';

export type MusicFeel = 'straight' | 'swing';

/** A single transcribed note on the 2-lane battlefield highway. */
export interface ChartNoteSpec {
  /** Exact beat (fractional beats supported: e.g., 4.0, 4.5 for 8th-note gallops!). */
  readonly beat: number;
  readonly lane: NoteLane;
  readonly kind: NoteKind;
  /** Length in beats for `hold` notes (`0` for tap notes). */
  readonly duration?: number;
}

/** Live runtime state of a chart note during play. */
export interface LiveNote {
  readonly id: number;
  readonly beat: number;
  readonly lane: NoteLane;
  readonly kind: NoteKind;
  readonly duration: number;
  /** Lifecycle state: upcoming -> holding (for holds) -> hit | missed | dodged. */
  state: 'active' | 'holding' | 'hit' | 'missed' | 'dodged';
  grade: BeatJudge | null;
  /** Progress (`0..1`) while holding a bunker/beam note. */
  holdProgress: number;
}

/**
 * A 4-bar musical section with full drums, driving bass, catchy lead melody, and harmony stem.
 * Songs stitch distinct sections (Intro -> Verse -> Cell Breach -> Chorus -> Breakdown -> Climax)
 * so every stage feels like a real arcade soundtrack rather than a 4-bar loop!
 */
export interface MusicSectionSpec {
  readonly id: string;
  readonly bars: number;
  readonly feel: MusicFeel;
  /** 16th-note arrays of length `bars * 16`. */
  readonly kick: readonly number[];
  readonly snare: readonly number[];
  readonly hat: readonly number[];
  /** Bass MIDI notes (`0` = rest). */
  readonly bass: readonly number[];
  /** Catchy main lead guitar/synth melody MIDI notes (`0` = rest). */
  readonly lead: readonly number[];
  /** Harmony / brass power-chord layer unlocked by rescued Orc cells & high Heat (`0` = rest). */
  readonly harmony: readonly number[];
}

export interface SongSectionRef {
  readonly sectionId: string;
  readonly startBeat: number;
  readonly endBeat: number;
  readonly label: string;
}

export interface StageSongConfig {
  readonly stage: 1 | 2 | 3;
  readonly title: string;
  readonly bpm: number;
  readonly totalBeats: number;
  readonly hasBoss: boolean;
  readonly bossLabel: string;
  readonly sections: readonly SongSectionRef[];
  readonly notes: readonly ChartNoteSpec[];
  readonly qtes: readonly ChartQteSpec[];
}

// =============================================================================
// Commanders, Traits & Highway-Changing War God Boons
// =============================================================================

export interface CommanderTraitSpec {
  readonly id: string;
  readonly name: string;
  readonly upside: string;
  readonly downside: string;
  readonly heatGainMul?: number;
  readonly windowMul?: number;
  readonly bonusMorale?: number;
  readonly scrapMul?: number;
  readonly softAudioCue?: boolean;
  readonly bonusBpm?: number;
}

export interface CommanderArchetypeSpec {
  readonly id: string;
  readonly name: string;
  readonly title: string;
  readonly specialty: string;
  readonly rarity: 'common' | 'rare' | 'epic';
  readonly startingFamily: BoonFamily;
  readonly starterPerk: 'cleave_power' | 'flank_switch' | 'hold_overcharge';
  /** Size of the Warband Morale gauge at run start. */
  readonly startingMorale: number;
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
    | 'both_shockwave'
    | 'hold_sparks'
    | 'mine_boom'
    | 'cell_freed'
    | 'boss_tracer'
    | 'overdrive_drop'
    | 'finale_nuke'
    | 'chant_back'
    | 'chain_arc'
    | 'clash_burst'
    | 'stealth_ambush';
  readonly x: number;
  readonly y: number;
  readonly x2?: number;
  readonly y2?: number;
  readonly lane?: NoteLane;
  age: number;
  readonly duration: number;
}

export interface MetaSaveState {
  warScrap: number;
  unlockedCommanders: string[];
  unlockedBoons: string[];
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
  assistMode: boolean;
  assistUsed: boolean;

  commanderChoices: RolledCommander[];
  rerollsLeft: number;
  commander: RolledCommander | null;
  commanderSpec: CommanderArchetypeSpec;

  readonly stages: readonly [StageSongConfig, StageSongConfig, StageSongConfig];
  stageIndex: 0 | 1 | 2;
  stageBeat: number;
  visualBeat: number;
  stageTime: number;
  bpm: number;

  /** Live notes for the current stage song. */
  notes: LiveNote[];
  /** Playfield Rhythm QTE set-pieces (Mash Clash, Zigzag Chain, Stealth Silence, Big Finale). */
  qtes: LiveQte[];
  /**
   * Warband Morale gauge: misses, dropped holds and mines drain it, hits slowly refill it,
   * rescued cells restore a chunk. Routed at 0.
   */
  morale: number;
  maxMorale: number;
  /** Stage Outpost / Stage 3 Boss visual HP (driven directly by your note hits & parries!). */
  bossHp: number;
  bossMaxHp: number;
  bossStaggerTimer: number;
  bossHitFlash: number;

  /** Live input & animation state for both lanes. */
  armyLane: LaneSide;
  armyLaneVisual: number; // 0 = left, 1 = right
  leftHeld: boolean;
  rightHeld: boolean;
  leftFlash: number; // 0..1 receptor glow decay
  rightFlash: number;
  parryFlash: number;
  /** Recent press timestamps (in beats) to support two-thumb `BOTH` chord detection! */
  lastLeftPressBeat: number;
  lastRightPressBeat: number;
  lastHitLane: LaneSide | null;

  /** Rhythm flow, Fever/Heat & Audio ducking. */
  scrollDist: number;
  heat: number; // 0..100
  feverBeatsLeft: number;
  combo: number;
  maxCombo: number;
  perfects: number;
  goods: number;
  misses: number;
  /** Consecutive hits without missing (every 12 -> Warband Chant-Back!). */
  chantStreak: number;
  drumSwing: number;
  drumPerfectFlash: number;
  chantBackTimer: number;
  playerHitFlash: number;
  /** Seconds to duck lead guitar slightly right after a miss (classic Guitar Hero feel!). */
  missDuckTimer: number;
  lastSectionLabel: string;

  /** Rescued cells & Boons. */
  rescuedCells: number;
  boons: BoonSpec[];
  boonLevels: Record<string, number>;
  lullOffer: BoonSpec[];
  microBoons: string[];
  stageStartJudged: { perfects: number; goods: number; misses: number };
  shieldSavesLeft: number;
  lullLoopBeat: number;

  scrapPot: number;
  bankedPayout: number;
  starsEarned: 0 | 1 | 2 | 3;

  offsetSamplesMs: number[];
  suggestedOffsetDeltaMs: number | null;

  judges: FloatingJudge[];
  effects: RhythmEffect[];
  banner: { text: string; tone: 'info' | 'good' | 'warn'; ttl: number } | null;
  nextId: number;
}
