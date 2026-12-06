/**
 * Static balance tables for units, buildings, HQ tiers, and Fleet assets.
 */
import type {
  BuildableKind,
  BuildingKind,
  CombatUnitKind,
  PadKind,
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
}

export const MISSION_TIME_LIMIT_SEC = 210; // 3:30
export const STARTING_ORE = 120;
export const STARTING_CORES = 0;
export const SELL_REFUND_RATE = 0.5;

export const HQ_TIERS: readonly {
  readonly cap: number;
  readonly upgradeCost: ResourceCost | null;
}[] = [
  { cap: 10, upgradeCost: { ore: 95, cores: 0 } },
  { cap: 16, upgradeCost: { ore: 135, cores: 35 } },
  { cap: 22, upgradeCost: null },
];

export const ORBITAL_STRIKE = {
  name: 'Orbital Strike',
  damage: 90,
  buildingDamageScale: 0.45,
  radius: 2.1,
  cooldown: 26,
  impactDelay: 0.25,
  duration: 0.7,
} as const;

export const UNIT_DEFS: Record<UnitKind, UnitDef> = {
  worker: {
    kind: 'worker',
    name: 'Worker',
    cost: { ore: 40, cores: 0 },
    hp: 45,
    speed: 2.1,
    range: 0,
    damage: 0,
    splashRadius: 0,
    attackCooldown: 1,
    trainTime: 3.5,
    producer: 'hq',
    tags: ['mech', 'light'],
    radius: 0.32,
    tracerColor: '#9ef0ff',
  },
  trooper: {
    kind: 'trooper',
    name: 'Trooper',
    cost: { ore: 35, cores: 0 },
    hp: 65,
    speed: 2.2,
    range: 2.7,
    damage: 11,
    splashRadius: 0,
    attackCooldown: 0.65,
    trainTime: 3.0,
    producer: 'barracks',
    tags: ['bio', 'light'],
    radius: 0.34,
    tracerColor: '#ffe066',
  },
  walker: {
    kind: 'walker',
    name: 'Walker',
    cost: { ore: 85, cores: 30 },
    hp: 200,
    speed: 1.3,
    range: 3.9,
    damage: 28,
    bonusTag: 'armoured',
    bonusDamage: 10,
    splashRadius: 0.95,
    attackCooldown: 1.45,
    trainTime: 5.5,
    producer: 'factory',
    tags: ['mech', 'armoured'],
    radius: 0.48,
    tracerColor: '#ffaa33',
  },
  runner: {
    kind: 'runner',
    name: 'Runner',
    cost: { ore: 28, cores: 0 },
    hp: 48,
    speed: 2.8,
    range: 0.85,
    damage: 9,
    splashRadius: 0,
    attackCooldown: 0.55,
    trainTime: 2.5,
    producer: 'barracks',
    tags: ['bio', 'light'],
    radius: 0.3,
    tracerColor: '#ff8a7a',
  },
  spitter: {
    kind: 'spitter',
    name: 'Spitter',
    cost: { ore: 60, cores: 20 },
    hp: 85,
    speed: 1.9,
    range: 3.1,
    damage: 15,
    bonusTag: 'armoured',
    bonusDamage: 6,
    splashRadius: 0,
    attackCooldown: 1.0,
    trainTime: 4.2,
    producer: 'factory',
    tags: ['bio', 'light'],
    radius: 0.36,
    tracerColor: '#90ff4d',
  },
};

export const BUILDING_DEFS: Record<BuildingKind, BuildingDef> = {
  hq: {
    kind: 'hq',
    name: 'HQ',
    cost: { ore: 0, cores: 0 },
    hp: 650,
    buildTime: 0,
    range: 3.4,
    damage: 13,
    attackCooldown: 0.85,
    radius: 0.85,
    tracerColor: '#7be0ff',
  },
  barracks: {
    kind: 'barracks',
    name: 'Barracks',
    cost: { ore: 65, cores: 0 },
    hp: 230,
    buildTime: 4.0,
    range: 0,
    damage: 0,
    attackCooldown: 1,
    radius: 0.62,
    tracerColor: '#ffe066',
  },
  factory: {
    kind: 'factory',
    name: 'Factory',
    cost: { ore: 90, cores: 25 },
    hp: 290,
    buildTime: 5.5,
    range: 0,
    damage: 0,
    attackCooldown: 1,
    radius: 0.65,
    tracerColor: '#ffaa33',
  },
  tower: {
    kind: 'tower',
    name: 'Tower',
    cost: { ore: 60, cores: 0 },
    hp: 250,
    buildTime: 3.5,
    range: 3.6,
    damage: 15,
    attackCooldown: 0.72,
    radius: 0.52,
    tracerColor: '#ffe066',
  },
  extractor: {
    kind: 'extractor',
    name: 'Extractor',
    cost: { ore: 55, cores: 0 },
    hp: 200,
    buildTime: 3.5,
    range: 0,
    damage: 0,
    attackCooldown: 1,
    radius: 0.55,
    tracerColor: '#52e0ff',
  },
};

export const SIDE_COMBAT_UNITS: Record<Side, readonly CombatUnitKind[]> = {
  player: ['trooper', 'walker'],
  enemy: ['runner', 'spitter'],
};

/** Which buildings are allowed on each pad type (strict pad roles per GAME.md). */
export function allowedBuildingsForPad(padKind: PadKind): readonly BuildableKind[] {
  switch (padKind) {
    case 'production':
      return ['barracks', 'factory'];
    case 'defense':
      return ['tower'];
    case 'resource':
      return ['extractor'];
    case 'neutral':
      return ['barracks', 'factory', 'tower'];
  }
}

export const MINE_CYCLE_ORE_SEC = 1.4;
export const MINE_YIELD_ORE = 9;
export const MINE_CYCLE_CORE_SEC = 1.6;
export const MINE_YIELD_CORE = 6;
