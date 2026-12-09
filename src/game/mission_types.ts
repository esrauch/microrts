/**
 * Pure simulation types for the sneaky-hero single-player RTS campaign.
 * Zero Canvas, DOM, or rendering imports.
 */
import type { GameMap } from './map';
import type { Vec2 } from './types';

export type { Vec2 };

export type Side = 'player' | 'enemy';

export type Difficulty = 'standard' | 'hard' | 'brutal';

export type WeaponGearId = 'canister_rifle' | 'mono_blade' | 'plasma_rail';
export type SuitGearId = 'shadow_cloak' | 'turbo_jump' | 'psi_barrier';
export type GadgetGearId = 'neural_emp' | 'c4_flash';

export interface HeroLoadout {
  weapon: WeaponGearId;
  suit: SuitGearId;
  gadget: GadgetGearId;
}

export type MissionUnitKind =
  | 'hero'
  | 'trooper'
  | 'shotgun'
  | 'medic'
  | 'walker'
  | 'tank'
  | 'recon_drone'
  | 'sensor_tower'
  | 'bunker'
  | 'barracks'
  | 'factory'
  | 'prison_hq'
  | 'ally_hq'
  | 'cell_gate';

export type UnitAnimState = 'idle' | 'walk' | 'attack';

export interface MissionUnit {
  readonly id: number;
  side: Side;
  readonly kind: MissionUnitKind;
  readonly isStatic: boolean;
  readonly isAir: boolean;
  readonly isStructure: boolean;
  /** True for the player's primary sneaky Spec-Ops hero. */
  readonly isHero: boolean;
  /** True when currently hijacked via Hack/Dominate. */
  hacked: boolean;
  /** True for AI-controlled autonomous allied base wave units. */
  readonly isAllyWave: boolean;
  /** Outpost ID this enemy unit/structure defends (null if not tied to an outpost). */
  readonly outpostId: string | null;
  /** Cell Block ID this enemy unit/gate guards (null if not tied to a cell). */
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
  /** Remaining stun/EMP disable duration in seconds (disables attacks AND detection!). */
  empTimer: number;
  /** Detection radius in tiles (0 for non-detectors). */
  readonly detectRadius: number;
  /** Optional back-and-forth patrol waypoints for patrolling Recon Drones / guards. */
  patrol?: readonly Vec2[];
  patrolIndex: number;
  /** Manual move/attack waypoint for Hero or Hacked unit. */
  moveGoal: Vec2 | null;
  /** Locked target unit ID (for Hero tap-to-attack or Hacked unit focus). */
  targetId: number | null;
  /** Current lane waypoint index for autonomous AI Allied waves. */
  laneIndex: number;
  /** Enemy production building spawn timer (seconds). */
  spawnTimer: number;
  /** Guard leash anchor so garrisoned enemies don't wander across the whole map. */
  readonly guardPos: Vec2;
}

export interface LaserGate {
  readonly id: string;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  /** Remaining EMP disable seconds (`> 0` means safe to walk through). */
  disabledTimer: number;
  /** Cooldown before triggering another alarm burst. */
  alarmCd: number;
}

export interface OutpostState {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  captured: boolean;
  /** Waypoint index where allied waves spawn once this outpost is captured. */
  readonly spawnLaneIndex: number;
  readonly waveBonusLabel: string;
  /** If true, capturing this outpost unlocks Tactical Nukes on the Calldown slot. */
  readonly unlocksNukes: boolean;
}

export interface PrisonCellState {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly rewardUnit: 'walker' | 'tank';
  readonly rewardLabel: string;
  freed: boolean;
}

export interface ArmoryBoxState {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface PickupCrate {
  readonly id: number;
  readonly kind: 'medkit' | 'energy';
  readonly x: number;
  readonly y: number;
  readonly amount: number;
  collected: boolean;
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
  readonly kind: 'emp' | 'blink' | 'nuke_blast' | 'orbital' | 'c4' | 'heal' | 'hack' | 'alarm';
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  elapsed: number;
  readonly duration: number;
}

export interface PendingStrike {
  readonly id: number;
  readonly kind: 'orbital' | 'nuke' | 'c4';
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly damage: number;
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

export interface HeroRuntimeState {
  energy: number;
  maxEnergy: number;
  /** Cooldowns in seconds for slots 0..3 (`Q/W/E/R`). */
  cooldowns: [number, number, number, number];
  /** Temporary shield timer (e.g. Psi-Barrier Blink). */
  shieldTimer: number;
  /** True while inside an active detector radius or alarm reveal window. */
  detected: boolean;
  /** Remaining reveal seconds from tripping a laser gate or EMP trap. */
  revealTimer: number;
  /** Currently dominated enemy unit ID (at most 1 at a time). */
  hackedUnitId: number | null;
}

export interface CalldownState {
  kind: 'orbital' | 'nuke';
  charges: number;
  maxCharges: number;
  cdTimer: number;
  cooldown: number;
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
  loadout: HeroLoadout;
  hero: HeroRuntimeState;
  calldown: CalldownState;
  units: MissionUnit[];
  laserGates: LaserGate[];
  outposts: OutpostState[];
  cells: PrisonCellState[];
  armoryBoxes: ArmoryBoxState[];
  pickups: PickupCrate[];
  tracers: MissionTracer[];
  effects: MissionEffect[];
  pendingStrikes: PendingStrike[];
  deaths: MissionDeath[];
  /** Seconds until the next autonomous Allied wave spawns. */
  waveTimer: number;
  readonly waveInterval: number;
  waveCount: number;
  /** Current camera center in world tiles (smoothly tracks hero unless panned). */
  camera: Vec2;
  /** Hero stats & debrief counters. */
  time: number;
  kills: number;
  nukeKills: number;
  hackKills: number;
  paused: boolean;
  outcome: MissionOutcome;
  nextId: number;
  rngState: number;
  banner: BannerNotice | null;
  /** Most recent checkpoint snapshot (JSON-serialized MissionState without nested snapshot). */
  checkpoint: MissionSnapshot | null;
}

export type AbilitySlot = 0 | 1 | 2 | 3;

export type MissionCommand =
  | { readonly type: 'moveHero'; readonly x: number; readonly y: number }
  | { readonly type: 'attackTarget'; readonly targetId: number }
  | {
      readonly type: 'useAbility';
      readonly slot: AbilitySlot;
      readonly x: number;
      readonly y: number;
      readonly targetId?: number;
    }
  | { readonly type: 'calldown'; readonly x: number; readonly y: number }
  | {
      readonly type: 'orderHacked';
      readonly x: number;
      readonly y: number;
      readonly targetId?: number;
    }
  | { readonly type: 'swapLoadout'; readonly loadout: HeroLoadout }
  | { readonly type: 'togglePause' }
  | { readonly type: 'reloadCheckpoint' };
