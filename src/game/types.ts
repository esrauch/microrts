/**
 * Pure simulation types for `microrts`. Zero Canvas, DOM, or rendering imports.
 */
import type { GameMap } from './map';

export type Side = 'player' | 'enemy';
export type PadOwner = Side | 'neutral';
export type PadKind = 'production' | 'defense' | 'resource' | 'neutral';

export type CombatUnitKind = 'trooper' | 'walker' | 'runner' | 'spitter';
export type UnitKind = 'worker' | CombatUnitKind;
export type BuildingKind = 'hq' | 'barracks' | 'factory' | 'tower' | 'extractor';
export type BuildableKind = Exclude<BuildingKind, 'hq'>;

export type UnitTag = 'bio' | 'mech' | 'light' | 'armoured';
export type UnitAnimState = 'idle' | 'walk' | 'attack' | 'mine';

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
  readonly padId: number | null;
  readonly x: number;
  readonly y: number;
  hp: number;
  readonly maxHp: number;
  /** `0..1`, where `1` means construction is complete. */
  progress: number;
  readonly buildTime: number;
  readonly trainQueue: UnitKind[];
  trainTimer: number;
  attackCd: number;
  turretHeading: number;
  animTime: number;
}

export interface Unit {
  readonly id: number;
  readonly side: Side;
  readonly kind: UnitKind;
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

export interface RallyFlag {
  readonly side: Side;
  readonly kind: CombatUnitKind;
  x: number;
  y: number;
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
  hqTier: number;
}

export type MissionOutcome = 'playing' | 'victory' | 'defeat';

export interface MissionRating {
  readonly stars: 1 | 2 | 3;
  readonly timeLeftSec: number;
  readonly hqHpFrac: number;
  readonly neutralPadsHeld: number;
}

export interface GameState {
  readonly map: GameMap;
  time: number;
  readonly timeLimit: number;
  paused: boolean;
  outcome: MissionOutcome;
  rating: MissionRating | null;
  nextId: number;
  readonly sides: Record<Side, SideState>;
  readonly pads: Pad[];
  readonly nodes: ResourceNode[];
  readonly buildings: Building[];
  readonly units: Unit[];
  readonly flags: RallyFlag[];
  readonly tracers: Tracer[];
  readonly strikes: StrikeEffect[];
  readonly deaths: DeathEffect[];
}

export type Command =
  | { readonly type: 'build'; readonly padId: number; readonly kind: BuildableKind }
  | { readonly type: 'sell'; readonly padId: number }
  | { readonly type: 'train'; readonly kind: UnitKind }
  | { readonly type: 'upgradeHq' }
  | {
      readonly type: 'moveFlag';
      readonly kind: CombatUnitKind;
      readonly x: number;
      readonly y: number;
    }
  | { readonly type: 'castStrike'; readonly x: number; readonly y: number }
  | { readonly type: 'togglePause' };
