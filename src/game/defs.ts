/**
 * Static balance tables for units, buildings, GLA-style auto-workers, and Fleet assets.
 */
import type {
  BuildingKind,
  CombatUnitKind,
  Pad,
  ResourceCost,
  Side,
  UnitKind,
  UnitTag,
} from './types';

export interface UnitDef {
  readonly kind: UnitKind;
  readonly name: string;
  readonly cost: ResourceCost;
  readonly hp: number;
  readonly speed: number;
  readonly range: number;
  readonly damage: number;
  readonly bonusTag?: UnitTag;
  readonly bonusDamage?: number;
  readonly splashRadius: number;
  readonly attackCooldown: number;
  readonly trainTime: number;
  readonly producer: BuildingKind;
  readonly tags: readonly UnitTag[];
  readonly radius: number;
  readonly tracerColor: string;
}

export interface BuildingDef {
  readonly kind: BuildingKind;
  readonly name: string;
  readonly cost: ResourceCost;
  readonly hp: number;
  readonly buildTime: number;
  readonly range: number;
  readonly damage: number;
  readonly attackCooldown: number;
  readonly radius: number;
  readonly tracerColor: string;
  /** Sprite sheet ID in `public/sprites/manifest.json`. */
  readonly spriteId: string;
  /** Number of GLA-style workers automatically maintained by this building (0 for non-resource). */
  readonly workersMaintained: number;
}

/**
 * Single-source-of-truth scale knobs for tweaking battlefield size, unit size,
 * and pacing without hunting down magic numbers:
 * - `map`: map grid multiplier relative to the base 12x20 layout (`2` -> 24x40).
 * - `entity`: unit/building/pad footprint & weapon-range scale in tiles
 *   (`1.4` at `map: 2` renders entities at `1.4 / 2 = 0.70x` screen size, i.e. -30%).
 * - `speed`: movement speed multiplier in tiles/sec (`1.0` at `map: 2` makes
 *   units cross the screen 2x slower).
 */
export const WORLD_SCALE = {
  /** Base portrait grid dimensions (`16x25` * 2 = `32x50` = `512x800` art px at 16px/tile, filling 1080p+ phones at 2x). */
  baseWidth: 16,
  baseHeight: 25,
  map: 2,
  entity: 1.4,
  speed: 1.0,
} as const;

export const MAP_WIDTH = Math.round(WORLD_SCALE.baseWidth * WORLD_SCALE.map);
export const MAP_HEIGHT = Math.round(WORLD_SCALE.baseHeight * WORLD_SCALE.map);
/** Horizontal and vertical scale factors from the 12x20 design coordinate system. */
export const MAP_SX = MAP_WIDTH / 12;
export const MAP_SY = MAP_HEIGHT / 20;

const E = WORLD_SCALE.entity;
const S = WORLD_SCALE.speed;

export const MISSION_TIME_LIMIT_SEC = 210; // 3:30
export const DEFAULT_UNIT_CAP = 12;
export const STARTING_ORE = 100;
export const STARTING_CORES = 0;
export const SELL_REFUND_RATE = 0.5;
export const WORKER_RESPAWN_SEC = 5.0;

/** Day/Night Siege gimmick tuning (25s sunlit push -> 25s Swarm frenzy night). */
export const DAY_NIGHT = {
  dayDuration: 25,
  nightDuration: 25,
  warningSec: 5,
  enemyDayProdRate: 0.35,
  enemyNightProdRate: 2.0,
  enemyNightSpeedMul: 1.25,
} as const;

/** Two-Front Last Stand survival defense tuning (2:30 survive against North/South waves). */
export const LAST_STAND = {
  timeLimitSec: 150,
  firstWaveDelaySec: 12,
  waveIntervalSec: 22,
  warningSec: 6,
} as const;

export const ORBITAL_STRIKE = {
  name: 'Orbital Strike',
  damage: 90,
  buildingDamageScale: 0.45,
  radius: 2.1 * E,
  cooldown: 26,
  impactDelay: 0.25,
  duration: 0.7,
} as const;

export const UNIT_DEFS: Record<UnitKind, UnitDef> = {
  worker: {
    kind: 'worker',
    name: 'Worker',
    cost: { ore: 0, cores: 0 },
    hp: 45,
    speed: 2.1 * S,
    range: 0,
    damage: 0,
    splashRadius: 0,
    attackCooldown: 1,
    trainTime: WORKER_RESPAWN_SEC,
    producer: 'refinery',
    tags: ['mech', 'light'],
    radius: 0.32 * E,
    tracerColor: '#9ef0ff',
  },
  trooper: {
    kind: 'trooper',
    name: 'Trooper',
    cost: { ore: 30, cores: 0 },
    hp: 65,
    speed: 2.2 * S,
    range: 2.7 * E,
    damage: 11,
    splashRadius: 0,
    attackCooldown: 0.65,
    trainTime: 4.5,
    producer: 'barracks',
    tags: ['bio', 'light'],
    radius: 0.34 * E,
    tracerColor: '#ffe066',
  },
  walker: {
    kind: 'walker',
    name: 'Walker',
    cost: { ore: 60, cores: 20 },
    hp: 200,
    speed: 1.3 * S,
    range: 3.9 * E,
    damage: 28,
    bonusTag: 'armoured',
    bonusDamage: 10,
    splashRadius: 0.95 * E,
    attackCooldown: 1.45,
    trainTime: 7.0,
    producer: 'factory',
    tags: ['mech', 'armoured'],
    radius: 0.48 * E,
    tracerColor: '#ffaa33',
  },
  runner: {
    kind: 'runner',
    name: 'Runner',
    cost: { ore: 25, cores: 0 },
    hp: 48,
    speed: 2.8 * S,
    range: 0.85 * E,
    damage: 9,
    splashRadius: 0,
    attackCooldown: 0.55,
    trainTime: 4.0,
    producer: 'barracks',
    tags: ['bio', 'light'],
    radius: 0.3 * E,
    tracerColor: '#ff8a7a',
  },
  spitter: {
    kind: 'spitter',
    name: 'Spitter',
    cost: { ore: 50, cores: 18 },
    hp: 85,
    speed: 1.9 * S,
    range: 3.1 * E,
    damage: 15,
    bonusTag: 'armoured',
    bonusDamage: 6,
    splashRadius: 0,
    attackCooldown: 1.0,
    trainTime: 6.0,
    producer: 'factory',
    tags: ['bio', 'light'],
    radius: 0.36 * E,
    tracerColor: '#90ff4d',
  },
};

export const BUILDING_DEFS: Record<BuildingKind, BuildingDef> = {
  barracks: {
    kind: 'barracks',
    name: 'Barracks',
    cost: { ore: 65, cores: 0 },
    hp: 280,
    buildTime: 4.0,
    range: 0,
    damage: 0,
    attackCooldown: 1,
    radius: 0.62 * E,
    tracerColor: '#ffe066',
    spriteId: 'barracks',
    workersMaintained: 0,
  },
  factory: {
    kind: 'factory',
    name: 'Factory',
    cost: { ore: 90, cores: 25 },
    hp: 320,
    buildTime: 5.5,
    range: 0,
    damage: 0,
    attackCooldown: 1,
    radius: 0.65 * E,
    tracerColor: '#ffaa33',
    spriteId: 'factory',
    workersMaintained: 0,
  },
  tower: {
    kind: 'tower',
    name: 'Tower',
    cost: { ore: 60, cores: 0 },
    hp: 260,
    buildTime: 3.5,
    range: 3.7 * E,
    damage: 15,
    attackCooldown: 0.72,
    radius: 0.52 * E,
    tracerColor: '#ffe066',
    spriteId: 'tower',
    workersMaintained: 0,
  },
  refinery: {
    kind: 'refinery',
    name: 'Ore Depot',
    cost: { ore: 75, cores: 0 },
    hp: 320,
    buildTime: 4.0,
    range: 0,
    damage: 0,
    attackCooldown: 1,
    radius: 0.68 * E,
    tracerColor: '#52c8ff',
    spriteId: 'hq',
    workersMaintained: 2,
  },
  extractor: {
    kind: 'extractor',
    name: 'Extractor',
    cost: { ore: 60, cores: 0 },
    hp: 240,
    buildTime: 3.5,
    range: 0,
    damage: 0,
    attackCooldown: 1,
    radius: 0.55 * E,
    tracerColor: '#52e0ff',
    spriteId: 'extractor',
    workersMaintained: 2,
  },
};

export const SIDE_COMBAT_UNITS: Record<Side, readonly CombatUnitKind[]> = {
  player: ['trooper', 'walker'],
  enemy: ['runner', 'spitter'],
};

/**
 * Which buildings are allowed on each pad:
 * - `production`: Barracks or Factory (base only).
 * - `defense`: Tower.
 * - `resource`: Ore Depot (on Ore pad) or Extractor (on Core pad).
 * - `neutral` (forward pads): ONLY Resource or Tower — never production!
 */
export function allowedBuildingsForPad(
  pad: Pick<Pad, 'kind' | 'resourceKind'>,
): readonly BuildingKind[] {
  const resBuilding: BuildingKind = pad.resourceKind === 'ore' ? 'refinery' : 'extractor';
  switch (pad.kind) {
    case 'production':
      return ['barracks', 'factory'];
    case 'defense':
      return ['tower'];
    case 'resource':
      return [resBuilding];
    case 'neutral':
      return pad.resourceKind ? [resBuilding, 'tower'] : ['tower'];
  }
}

export const MINE_CYCLE_ORE_SEC = 1.4;
export const MINE_YIELD_ORE = 11;
export const MINE_CYCLE_CORE_SEC = 1.5;
export const MINE_YIELD_CORE = 7;

/** Which combat unit a production building automatically pumps for `side`. */
export function autoUnitForBuilding(side: Side, kind: BuildingKind): CombatUnitKind | null {
  if (kind === 'barracks') return side === 'player' ? 'trooper' : 'runner';
  if (kind === 'factory') return side === 'player' ? 'walker' : 'spitter';
  return null;
}
