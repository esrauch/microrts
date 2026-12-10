/**
 * Pure simulation types for the exact SC2 "Breakout" mechanical prototype.
 * Zero Canvas, DOM, or rendering imports.
 */
import type { GameMap } from './map';
import type { Vec2 } from './types';

export type { Vec2 };

export type Side = 'player' | 'enemy';

export type Difficulty = 'standard' | 'hard' | 'brutal';

export type ArmorClass = 'light' | 'armored' | 'none';

export type MissionUnitKind =
  | 'hero'
  | 'marine'
  | 'marauder'
  | 'medic'
  | 'scv'
  | 'hellion'
  | 'diamondback'
  | 'siege_tank'
  | 'thor'
  | 'battlecruiser'
  | 'ghost'
  | 'raven'
  | 'turret'
  | 'bunker'
  | 'factory'
  | 'starport'
  | 'prison_hq'
  | 'ally_hq';

export type UnitAnimState = 'idle' | 'walk' | 'attack';

export interface MissionUnit {
  readonly id: number;
  side: Side;
  readonly kind: MissionUnitKind;
  readonly isStatic: boolean;
  readonly isAir: boolean;
  readonly isStructure: boolean;
  readonly isBio: boolean;
  readonly isHero: boolean;
  readonly isAllyWave: boolean;
  /** Base/Outpost ID this enemy unit or structure belongs to (`base_1`, `base_2`, or null). */
  readonly outpostId: string | null;
  /** Cell Block ID this enemy guard belongs to (`cell_a`, `cell_b`, or null). */
  readonly cellId: string | null;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  heading: number;
  anim: UnitAnimState;
  animTime: number;
  attackCd: number;
  /** Remaining Mind Blast stun duration in seconds (disables attacks AND detection!). */
  stunTimer: number;
  /** Detection radius in tiles (`0` for non-detectors). */
  readonly detectRadius: number;
  /** Minimum firing range in tiles (Siege Tanks in Siege Mode cannot shoot inside their deadzone!). */
  readonly minRange: number;
  /** True when a Siege Tank is deployed in immobile Siege Mode. */
  sieged: boolean;
  /** Remaining deploy/undeploy transition time for Siege Tanks. */
  siegeTransition: number;
  /** Optional back-and-forth patrol waypoints for Ravens. */
  patrol?: readonly Vec2[];
  patrolIndex: number;
  /** Flee timer when a Raven takes damage (forces Mind Blast stun to finish it!). */
  fleeTimer: number;
  /** Manual move destination for Hero. */
  moveGoal: Vec2 | null;
  /** Locked enemy target ID for Hero. */
  targetId: number | null;
  /** Current lane waypoint index for autonomous AI Allied waves. */
  laneIndex: number;
  /** Enemy production building spawn timer (Factory -> Hellions/SCVs, Starport -> Ravens). */
  spawnTimer: number;
  /** Guard leash anchor so garrisoned enemies hold their positions. */
  readonly guardPos: Vec2;
  /** Special ability cooldown (e.g. Dominion Ghost EMP ambush). */
  specialCd: number;
}

export interface OutpostState {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  captured: boolean;
  readonly spawnLaneIndex: number;
  readonly rewardLabel: string;
  readonly unlocksNukes: boolean;
}

export interface PrisonCellState {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly rewardUnit: 'diamondback' | 'siege_tank';
  readonly rewardLabel: string;
  freed: boolean;
}

export interface MissionTracer {
  readonly id: number;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly color: string;
  readonly width: number;
  ttl: number;
  readonly maxTtl: number;
}

export interface MissionEffect {
  readonly id: number;
  readonly kind:
    'mind_blast' | 'psi_shield' | 'consumption' | 'nuke_blast' | 'ghost_emp' | 'tank_shell';
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  elapsed: number;
  readonly duration: number;
}

export interface PendingStrike {
  readonly id: number;
  readonly kind: 'nuke' | 'ghost_emp';
  readonly attackerSide: Side;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly damage: number;
  readonly bonusStructure: number;
  elapsed: number;
  readonly delay: number;
}

export interface MissionDeath {
  readonly id: number;
  readonly spriteId: string;
  readonly side: Side;
  readonly x: number;
  readonly y: number;
  elapsed: number;
  readonly duration: number;
}

export interface SpellUnlocks {
  mindBlast: boolean;
  psiShield: boolean;
  consumption: boolean;
  nuke: boolean;
}

export interface HeroRuntimeState {
  energy: number;
  maxEnergy: number;
  /** Remaining Psi Shield duration (up to 10s, absorbs up to 300 dmg). */
  psiShieldTimer: number;
  /** Cooldowns in seconds for Q (Mind Blast), W (Psi Shield), E (Consumption), R (Nuke). */
  cooldowns: [number, number, number, number];
  unlocked: SpellUnlocks;
  /** True while inside an active detector radius or revealed by a Ghost EMP. */
  detected: boolean;
  /** Remaining decloak seconds from a Dominion Ghost EMP hit. */
  empRevealTimer: number;
  /** Remaining nuke charges (4 unlocked upon capturing Base 2). */
  nukeCharges: number;
  maxNukeCharges: number;
  /** Lowest HP Tosh reached (for the "Cool Hand Tosh" achievement!). */
  lowestHp: number;
}

export type MissionOutcome = 'playing' | 'victory' | 'defeat';

export interface BannerNotice {
  readonly text: string;
  readonly tone: 'info' | 'good' | 'warn';
  remaining: number;
}

export interface MissionSnapshot {
  readonly label: string;
  readonly json: string;
}

export interface MissionState {
  readonly id: string;
  readonly title: string;
  readonly difficulty: Difficulty;
  readonly map: GameMap;
  readonly laneWaypoints: readonly Vec2[];
  readonly psiShieldTrigger: { readonly x: number; readonly y: number; readonly radius: number };
  readonly consumptionTrigger: { readonly x: number; readonly y: number; readonly radius: number };
  readonly fortressRect: {
    readonly x0: number;
    readonly y0: number;
    readonly x1: number;
    readonly y1: number;
  };
  hero: HeroRuntimeState;
  units: MissionUnit[];
  outposts: OutpostState[];
  cells: PrisonCellState[];
  tracers: MissionTracer[];
  effects: MissionEffect[];
  pendingStrikes: PendingStrike[];
  deaths: MissionDeath[];
  waveTimer: number;
  readonly waveInterval: number;
  waveCount: number;
  camera: Vec2;
  time: number;
  kills: number;
  nukeKills: number;
  paused: boolean;
  outcome: MissionOutcome;
  nextId: number;
  banner: BannerNotice | null;
  checkpoint: MissionSnapshot | null;
}

export type SpellSlot = 0 | 1 | 2 | 3;

export type MissionCommand =
  | { readonly type: 'moveHero'; readonly x: number; readonly y: number }
  | { readonly type: 'attackTarget'; readonly targetId: number }
  | { readonly type: 'castMindBlast'; readonly x: number; readonly y: number }
  | { readonly type: 'castPsiShield' }
  | { readonly type: 'castConsumption'; readonly targetId?: number }
  | { readonly type: 'castNuke'; readonly x: number; readonly y: number }
  | { readonly type: 'togglePause' }
  | { readonly type: 'reloadCheckpoint' };
