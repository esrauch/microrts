/**
 * Pure simulation types for `microrts`. Zero Canvas, DOM, or rendering imports.
 */
import type { GameMap } from './map';

export type Side = 'player' | 'enemy';
export type PadOwner = Side | 'neutral';
export type PadKind = 'production' | 'defense' | 'resource' | 'neutral';

export type CombatUnitKind = 'trooper' | 'walker' | 'runner' | 'spitter';
export type UnitKind = 'worker' | CombatUnitKind;
export type BuildingKind = 'barracks' | 'factory' | 'tower' | 'refinery' | 'extractor';

export type UnitTag = 'bio' | 'mech' | 'light' | 'armoured';
export type UnitAnimState = 'idle' | 'walk' | 'attack' | 'mine';
export type MissionId = 'day-night' | 'last-stand';
export type DayNightPhase = 'day' | 'night';
export type WaveFront = 'north' | 'south' | 'both';

export interface DayNightState {
  phase: DayNightPhase;
  phaseTimeLeft: number;
  cycle: number;
  /** True during the final warning seconds before Night falls. */
  warning: boolean;
}

export interface WaveState {
  /** Next wave number (1-indexed). */
  nextWave: number;
  /** Seconds until the next wave spawns. */
  timeUntilNext: number;
  /** Which front(s) the incoming wave will attack from. */
  nextFront: WaveFront;
  /** True during the final warning seconds before the wave hits. */
  warning: boolean;
}

export interface ResourceCost {
  readonly ore: number;
  readonly cores: number;
}

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

export interface Pad {
  readonly id: number;
  readonly kind: PadKind;
  owner: PadOwner;
  readonly x: number;
  readonly y: number;
  /** Resource type available on this pad, if any (`ore` -> Refinery, `core` -> Extractor). */
  readonly resourceKind: 'ore' | 'core' | null;
  buildingId: number | null;
  /** `-1` = enemy, `0` = neutral, `+1` = player (used to claim neutral pads). */
  claimProgress: number;
}

export interface ResourceNode {
  readonly id: number;
  readonly kind: 'ore' | 'core';
  readonly x: number;
  readonly y: number;
  readonly padId: number | null;
}

export interface Building {
  readonly id: number;
  readonly side: Side;
  readonly kind: BuildingKind;
  readonly padId: number;
  readonly x: number;
  readonly y: number;
  hp: number;
  readonly maxHp: number;
  /** `0..1`, where `1` means construction is complete. */
  progress: number;
  readonly buildTime: number;
  /** Currently auto-producing unit kind (null when waiting for resources/cap). */
  producing: CombatUnitKind | null;
  trainTimer: number;
  /** GLA-style worker auto-rebuild timer for resource buildings (`refinery` / `extractor`). */
  workerRespawnTimer: number;
  attackCd: number;
  turretHeading: number;
  animTime: number;
}

export interface Unit {
  readonly id: number;
  readonly side: Side;
  readonly kind: UnitKind;
  /** For workers, the resource building (`refinery` / `extractor`) that owns & rebuilds them. */
  readonly homeBuildingId: number | null;
  /** Per-unit rally destination (`null` on spawn: new units hold at base until rallied). */
  rally: Vec2 | null;
  x: number;
  y: number;
  hp: number;
  readonly maxHp: number;
  /** Facing angle in radians (`Math.atan2(dy, dx)`). */
  heading: number;
  anim: UnitAnimState;
  animTime: number;
  attackCd: number;
  mineTimer: number;
}

export interface RallyPing {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly color: string;
  ttl: number;
  readonly maxTtl: number;
}

export interface Tracer {
  readonly id: number;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly color: string;
  ttl: number;
  readonly maxTtl: number;
  readonly splashRadius: number;
}

export interface StrikeEffect {
  readonly id: number;
  readonly side: Side;
  readonly x: number;
  readonly y: number;
  elapsed: number;
  readonly duration: number;
  applied: boolean;
}

export interface DeathEffect {
  readonly id: number;
  readonly spriteId: string;
  readonly side: Side;
  readonly x: number;
  readonly y: number;
  elapsed: number;
  readonly duration: number;
}

export interface SideState {
  ore: number;
  cores: number;
  strikeCd: number;
  /** Single commander Banner / cursor position on the map. */
  banner: Vec2;
}

export type MissionOutcome = 'playing' | 'victory' | 'defeat';

export interface MissionRating {
  readonly stars: 1 | 2 | 3;
  readonly timeLeftSec: number;
  readonly buildingsLeft: number;
  readonly neutralPadsHeld: number;
}

export interface GameState {
  readonly missionId: MissionId;
  readonly map: GameMap;
  time: number;
  readonly timeLimit: number;
  /** Fixed combat unit cap for this level (upgraded only between levels). */
  readonly unitCap: number;
  readonly dayNight: DayNightState | null;
  readonly wave: WaveState | null;
  paused: boolean;
  outcome: MissionOutcome;
  rating: MissionRating | null;
  nextId: number;
  readonly sides: Record<Side, SideState>;
  readonly pads: Pad[];
  readonly nodes: ResourceNode[];
  readonly buildings: Building[];
  readonly units: Unit[];
  readonly pings: RallyPing[];
  readonly tracers: Tracer[];
  readonly strikes: StrikeEffect[];
  readonly deaths: DeathEffect[];
}

export type Command =
  | { readonly type: 'build'; readonly padId: number; readonly kind: BuildingKind }
  | { readonly type: 'sell'; readonly padId: number }
  | { readonly type: 'moveBanner'; readonly x: number; readonly y: number }
  | { readonly type: 'rallyUnit'; readonly kind: CombatUnitKind }
  | { readonly type: 'rallyAll' }
  | { readonly type: 'castStrike' }
  | { readonly type: 'togglePause' };
