/**
 * Static scale constants and unit combat stat tables for the HQ Walker roguelike.
 * Pure data (zero Canvas/DOM imports).
 */
import type { UnitTag } from './modules';
import type { UnitKind } from './types';

/**
 * Single-source-of-truth scale knobs:
 * - `baseWidth x baseHeight * map` = `32 x 50` tiles (`512 x 800` art px at `16px/tile`),
 *   filling 1080p+ phone screens at `2x` integer scale.
 * - `entity`: unit/sprite footprint scale in tiles (`1.4`).
 */
export const WORLD_SCALE = {
  baseWidth: 16,
  baseHeight: 25,
  map: 2,
  entity: 1.4,
  speed: 1.0,
} as const;

export const MAP_WIDTH = Math.round(WORLD_SCALE.baseWidth * WORLD_SCALE.map);
export const MAP_HEIGHT = Math.round(WORLD_SCALE.baseHeight * WORLD_SCALE.map);
export const MAP_SX = MAP_WIDTH / 12;
export const MAP_SY = MAP_HEIGHT / 20;

const E = WORLD_SCALE.entity;
const S = WORLD_SCALE.speed;

export interface UnitStatDef {
  readonly kind: UnitKind;
  readonly name: string;
  readonly spriteId: string;
  readonly hp: number;
  readonly shield: number;
  readonly speed: number;
  readonly range: number;
  readonly damage: number;
  readonly bonusTag?: UnitTag;
  readonly bonusDamage?: number;
  readonly splashRadius: number;
  readonly attackCooldown: number;
  readonly tags: readonly UnitTag[];
  readonly radius: number;
  readonly tracerColor: string;
  readonly isStatic?: boolean;
  readonly isAir?: boolean;
  readonly isHealer?: 'bio' | 'mech';
  readonly isSpotter?: boolean;
}

export const UNIT_DEFS: Record<UnitKind, UnitStatDef> = {
  // --- Player Roster ---
  trooper: {
    kind: 'trooper',
    name: 'Trooper',
    spriteId: 'trooper',
    hp: 68,
    shield: 0,
    speed: 3.1 * S,
    range: 4.0 * E,
    damage: 11,
    splashRadius: 0,
    attackCooldown: 0.62,
    tags: ['bio', 'light'],
    radius: 0.36 * E,
    tracerColor: '#ffe066',
  },
  shotgun: {
    kind: 'shotgun',
    name: 'Shotgun',
    spriteId: 'shotgun',
    hp: 125,
    shield: 0,
    speed: 2.6 * S,
    range: 2.4 * E,
    damage: 22,
    bonusTag: 'light',
    bonusDamage: 8,
    splashRadius: 1.1 * E,
    attackCooldown: 0.95,
    tags: ['bio', 'armoured'],
    radius: 0.42 * E,
    tracerColor: '#ffb84d',
  },
  tank: {
    kind: 'tank',
    name: 'Tank',
    spriteId: 'tank',
    hp: 260,
    shield: 0,
    speed: 1.8 * S,
    range: 5.4 * E,
    damage: 34,
    bonusTag: 'armoured',
    bonusDamage: 14,
    splashRadius: 1.35 * E,
    attackCooldown: 1.45,
    tags: ['mech', 'armoured'],
    radius: 0.54 * E,
    tracerColor: '#ffaa33',
  },
  gunship: {
    kind: 'gunship',
    name: 'Gunship',
    spriteId: 'gunship',
    hp: 150,
    shield: 0,
    speed: 4.1 * S,
    range: 4.8 * E,
    damage: 18,
    splashRadius: 0,
    attackCooldown: 0.65,
    tags: ['mech', 'air'],
    radius: 0.48 * E,
    tracerColor: '#7ce8ff',
    isAir: true,
  },
  medic: {
    kind: 'medic',
    name: 'Medic',
    spriteId: 'medic',
    hp: 80,
    shield: 0,
    speed: 3.0 * S,
    range: 3.4 * E,
    damage: 16, // heal amount per tick
    splashRadius: 0,
    attackCooldown: 0.9,
    tags: ['bio', 'light'],
    radius: 0.36 * E,
    tracerColor: '#56ff9a',
    isHealer: 'bio',
  },
  drone: {
    kind: 'drone',
    name: 'Drone',
    spriteId: 'drone',
    hp: 75,
    shield: 0,
    speed: 3.6 * S,
    range: 3.2 * E,
    damage: 14, // repair amount per tick
    splashRadius: 0,
    attackCooldown: 0.95,
    tags: ['mech', 'air'],
    radius: 0.34 * E,
    tracerColor: '#6be5ff',
    isAir: true,
    isHealer: 'mech',
  },
  spotter: {
    kind: 'spotter',
    name: 'Spotter',
    spriteId: 'spotter',
    hp: 72,
    shield: 0,
    speed: 3.2 * S,
    range: 5.0 * E,
    damage: 9,
    splashRadius: 0,
    attackCooldown: 0.85,
    tags: ['bio', 'light'],
    radius: 0.36 * E,
    tracerColor: '#ff70d9',
    isSpotter: true,
  },
  bunker_turret: {
    kind: 'bunker_turret',
    name: 'Bunker Turret',
    spriteId: 'tower',
    hp: 250,
    shield: 0,
    speed: 0,
    range: 5.2 * E,
    damage: 17,
    splashRadius: 0,
    attackCooldown: 0.6,
    tags: ['mech', 'armoured'],
    radius: 0.56 * E,
    tracerColor: '#ffe066',
    isStatic: true,
  },

  // --- Enemy Roster (Swarm, Psionic Elite, Boss) ---
  runner: {
    kind: 'runner',
    name: 'Runner',
    spriteId: 'runner',
    hp: 46,
    shield: 0,
    speed: 3.6 * S,
    range: 1.0 * E,
    damage: 8,
    splashRadius: 0,
    attackCooldown: 0.58,
    tags: ['bio', 'light'],
    radius: 0.34 * E,
    tracerColor: '#ff8a7a',
  },
  spitter: {
    kind: 'spitter',
    name: 'Spitter',
    spriteId: 'spitter',
    hp: 82,
    shield: 0,
    speed: 2.4 * S,
    range: 4.2 * E,
    damage: 13,
    bonusTag: 'armoured',
    bonusDamage: 5,
    splashRadius: 0,
    attackCooldown: 1.05,
    tags: ['bio', 'light'],
    radius: 0.4 * E,
    tracerColor: '#90ff4d',
  },
  blade: {
    kind: 'blade',
    name: 'Blade',
    spriteId: 'blade',
    hp: 95,
    shield: 70,
    speed: 3.1 * S,
    range: 1.15 * E,
    damage: 16,
    splashRadius: 0,
    attackCooldown: 0.72,
    tags: ['bio', 'armoured'],
    radius: 0.42 * E,
    tracerColor: '#66f0ff',
  },
  prism: {
    kind: 'prism',
    name: 'Prism',
    spriteId: 'prism',
    hp: 105,
    shield: 85,
    speed: 2.3 * S,
    range: 5.0 * E,
    damage: 20,
    bonusTag: 'armoured',
    bonusDamage: 8,
    splashRadius: 0,
    attackCooldown: 1.15,
    tags: ['mech', 'armoured'],
    radius: 0.46 * E,
    tracerColor: '#b388ff',
  },
  brood_tyrant: {
    kind: 'brood_tyrant',
    name: 'Brood Tyrant',
    spriteId: 'brood_tyrant',
    hp: 950,
    shield: 0,
    speed: 1.35 * S,
    range: 2.1 * E,
    damage: 34,
    splashRadius: 1.6 * E,
    attackCooldown: 1.35,
    tags: ['bio', 'armoured'],
    radius: 1.2 * E,
    tracerColor: '#ff5555',
  },
};

export const THREAT_TUNING = {
  amberAt: 100,
  redAt: 180,
  /** Threat points added per second (scales slightly with act). */
  basePerSec: 1.65,
} as const;

export const DAY_NIGHT_TUNING = {
  dayDuration: 22,
  nightDuration: 20,
  warningSec: 5,
  nightSpeedMul: 1.25,
  nightSpawnMul: 1.55,
} as const;

export const MAGMA_TUNING = {
  calmSec: 18,
  warningSec: 5,
  surgeSec: 8,
  damagePerSec: 38,
} as const;
