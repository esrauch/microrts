/**
 * Pure simulation types for the HQ Walker's endless climb.
 * Zero Canvas, DOM, or rendering imports.
 */
import type { GameMap } from './map';
import type { GeneralPadId, UnitTag, WeaponPadId } from './modules';

export type Side = 'player' | 'enemy';

export type PlayerUnitKind =
  | 'trooper'
  | 'shotgun'
  | 'tank'
  | 'gunship'
  | 'medic'
  | 'drone'
  | 'spotter'
  | 'bunker_turret'
  | 'harvester';

/** `barricade` (a wall) and `nest` (a Swarm building) are static: they block the road until destroyed. */
export type EnemyUnitKind = 'runner' | 'spitter' | 'blade' | 'prism' | 'barricade' | 'nest';

export type UnitKind = PlayerUnitKind | EnemyUnitKind;

export type UnitAnimState = 'idle' | 'walk' | 'attack';

export type ThreatTier = 'green' | 'amber' | 'red';

/** `checkpoint`: the climb paused at a checkpoint; `destroyed`: the hull is gone. */
export type ArenaOutcome = 'playing' | 'checkpoint' | 'destroyed';

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

/** Which way a mount's firing arc points: straight ahead or angled left/right. */
export type MountFacing = 'front' | 'front_left' | 'front_right' | 'left' | 'right';

export interface WeaponTurretState {
  readonly slotIndex: number;
  readonly padId: WeaponPadId;
  /** Offset from HQ Walker center in tiles. */
  readonly offsetX: number;
  readonly offsetY: number;
  readonly facing: MountFacing;
  heading: number;
  /** Auto-turrets: time to the next shot. Artillery: time to the next charge. */
  attackCd: number;
  maxCd: number;
  /** Stored shots for artillery (fired by its button); auto-turrets don't use charges. */
  charges: number;
  maxCharges: number;
  animTime: number;
}

export interface DeckBayState {
  readonly slotIndex: number;
  readonly padId: GeneralPadId | null;
  /** Inline deck bay offset from HQ Walker center in tiles. */
  readonly offsetX: number;
  readonly offsetY: number;
  /** Remaining flash/open-hatch animation seconds after firing this bay. */
  fireFlash: number;
}

export interface HqWalkerState {
  readonly x: number;
  readonly y: number;
  /** World-space hull collision half-extents (matches half-screen colossal walker). */
  readonly halfW: number;
  readonly halfH: number;
  hp: number;
  maxHp: number;
  readonly radius: number;
  /** `0..1`: HQ Walker stomps in from below during the opening 1.4s. */
  walkInProgress: number;
  animTime: number;
  turrets: WeaponTurretState[];
  deckBays: DeckBayState[];
}

/** A bar ability: a missile pad (`strike`), static defense drop, or utility like the Repair Pod. */
export interface AbilitySlotState {
  readonly slotIndex: number;
  readonly padId: GeneralPadId;
  charges: number;
  readonly maxCharges: number;
  cdTimer: number;
  readonly cooldown: number;
  readonly activeCap: number;
  activeCount: number;
  /** Hull healed since the last checkpoint (capped so you can't wait out damage). */
  healUsed: number;
  readonly healCap: number;
}

/**
 * A unit pad's escorting squad. It keeps `size` units on the field; each one
 * lost is replaced at the HQ Walker's prow after `respawnCd` seconds.
 */
export interface SquadSlotState {
  readonly slotIndex: number;
  readonly padId: GeneralPadId;
  readonly size: number;
  readonly respawnCd: number;
  respawnTimer: number;
  /** Formation x offset from the HQ Walker's center (squads spread across the road). */
  readonly formationX: number;
  /** Hull healed by this squad (Drones) since the last checkpoint. */
  healUsed: number;
  readonly healCap: number;
}

export type DerelictState = 'neutral' | 'capturing' | 'collecting' | 'emptied';

/** A capture spot: once player units claim it, it mines Ore automatically until it scrolls away. */
export interface Derelict {
  readonly id: number;
  readonly x: number;
  y: number;
  readonly oreTotal: number;
  oreRemaining: number;
  state: DerelictState;
  /** `0..1` capture progress by nearby player units. */
  captureProgress: number;
  collectorHp: number;
  readonly collectorMaxHp: number;
  animTime: number;
}

/** A squad's one command: move to a point and hold for a while (fighting whatever comes in range). */
export interface SquadOrder {
  readonly x: number;
  readonly y: number;
  holdLeft: number;
}

export interface HarvesterState {
  phase: 'to_ore' | 'mining' | 'returning';
  targetOreId: number | null;
  cargo: number;
  mineTimer: number;
}

export interface Unit {
  readonly id: number;
  readonly side: Side;
  readonly kind: UnitKind;
  readonly isStatic: boolean;
  readonly isAir: boolean;
  /** General pad slot index that spawned this player unit (null for penal/enemy). */
  readonly sourcePadSlot: number | null;
  /** Tracking key for `Commendation Medals` (e.g. `g:trooper`). */
  readonly sourcePadKey: string | null;
  /** True if spawned by the Penal Battalion mandate (explodes on death). */
  readonly penal: boolean;
  readonly tags: readonly UnitTag[];
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  /** Psionic Elite rhythmic shield cycle timer (seconds). */
  shieldCycle: number;
  heading: number;
  anim: UnitAnimState;
  animTime: number;
  /** Time to the next attack (for a `nest`, to the next spawn). */
  attackCd: number;
  /** Where this unit returns to when idle (its escort formation spot, or its spawn spot). */
  anchor: Vec2;
  /** The squad's current command, or null to follow its own AI. */
  order: SquadOrder | null;
  kills: number;
  rank: number;
  /** Base damage multiplier from Refits & Edicts at spawn time. */
  readonly baseDmgMul: number;
  /** Autonomous Ore-gathering state for `harvester` units. */
  harvester?: HarvesterState;
  /** Ore vein ID this enemy is tethered to guard until cleared or scrolled near the walker. */
  guardOreId?: number | null;
}

export interface Tracer {
  readonly id: number;
  readonly x1: number;
  y1: number;
  readonly x2: number;
  y2: number;
  readonly color: string;
  ttl: number;
  readonly maxTtl: number;
  readonly splashRadius: number;
}

export interface StrikeEffect {
  readonly id: number;
  readonly kind: 'orbital_strike' | 'barrage' | 'repair_pod';
  readonly sourcePadKey: string | null;
  readonly slotIndex: number | null;
  readonly x: number;
  y: number;
  readonly radius: number;
  readonly damage: number;
  elapsed: number;
  readonly impactDelay: number;
  readonly duration: number;
  applied: boolean;
}

export interface DropPodEffect {
  readonly id: number;
  readonly fromX: number;
  readonly fromY: number;
  readonly x: number;
  y: number;
  elapsed: number;
  readonly duration: number;
}

export interface DeathEffect {
  readonly id: number;
  readonly spriteId: string;
  readonly side: Side;
  readonly x: number;
  y: number;
  elapsed: number;
  readonly duration: number;
}

export interface ArenaState {
  readonly map: GameMap;
  readonly hq: HqWalkerState;
  readonly spawnPoints: readonly Vec2[];
  abilities: AbilitySlotState[];
  squads: SquadSlotState[];
  readonly derelicts: Derelict[];
  readonly units: Unit[];
  readonly tracers: Tracer[];
  readonly strikes: StrikeEffect[];
  readonly dropPods: DropPodEffect[];
  readonly deaths: DeathEffect[];
  totalOreSalvaged: number;
  /** Uncapped difficulty (0..100 green, 100..180 amber, 180+ red), driven by altitude. */
  threat: number;
  threatTier: ThreatTier;
  /** Upward crawl speed in tiles/sec while the road is clear. */
  crawlSpeed: number;
  /** True while an enemy, wall or building blocks the road ahead of the hull. */
  blocked: boolean;
  timeStalled: number;
  /** Total distance crawled upward in tiles (the altitude). */
  scrollY: number;
  /** Sub-tile scroll accumulator in `[0, 1)` for smooth pixel-level rendering. */
  scrollTileAccum: number;
  /** Integer count of map rows scrolled in so far (drives incremental terrain rendering). */
  scrollRow: number;
  /** Altitude (tiles) of the next checkpoint. */
  nextCheckpointAt: number;
  time: number;
  paused: boolean;
  outcome: ArenaOutcome;
  nextId: number;
  rngState: number;
  spawnTimer: number;
  /** Map row (`scrollRow`) at which the next wall or building may appear. */
  nextObstacleRow: number;
  kills: number;
  friendlyDeaths: number;
  victoryBroadcastKills: number;
  victoryBroadcastStacks: number;
  victoryBroadcastTimer: number;
  penalTimer: number;
}

export type ArenaCommand =
  | {
      readonly type: 'useAbility';
      readonly slotIndex: number;
      readonly x?: number;
      readonly y?: number;
    }
  | { readonly type: 'fireWeapon'; readonly slotIndex: number }
  | {
      readonly type: 'orderSquad';
      readonly slotIndex: number;
      readonly x: number;
      readonly y: number;
    }
  | { readonly type: 'togglePause' };
