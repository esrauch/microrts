/**
 * Pure simulation types for the HQ Walker roguelike arena.
 * Zero Canvas, DOM, or rendering imports.
 */
import type { GameMap } from './map';
import type { GeneralPadId, UnitTag, WeaponPadId } from './modules';
import type { ActNode, ArenaGimmick, BossProfile } from './run';

export type Side = 'player' | 'enemy';

export type PlayerUnitKind =
  'trooper' | 'shotgun' | 'tank' | 'gunship' | 'medic' | 'drone' | 'spotter' | 'bunker_turret';

export type EnemyUnitKind = 'runner' | 'spitter' | 'blade' | 'prism' | 'brood_tyrant';

export type UnitKind = PlayerUnitKind | EnemyUnitKind;

export type UnitAnimState = 'idle' | 'walk' | 'attack';

export type ThreatTier = 'green' | 'amber' | 'red';

export type ArenaOutcome = 'playing' | 'cleared' | 'boss_killed' | 'destroyed';

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

export interface RectZone {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export interface WeaponTurretState {
  readonly slotIndex: number;
  readonly padId: WeaponPadId;
  /** Offset from HQ Walker center in tiles. */
  readonly offsetX: number;
  readonly offsetY: number;
  heading: number;
  attackCd: number;
  maxCd: number;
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
  readonly maxHp: number;
  readonly radius: number;
  /** `0..1`: HQ Walker stomps in from below during opening 1.5s, then halts. */
  walkInProgress: number;
  animTime: number;
  readonly turrets: WeaponTurretState[];
  readonly deckBays: DeckBayState[];
}

export interface AbilitySlotState {
  readonly slotIndex: number;
  readonly padId: GeneralPadId;
  charges: number;
  readonly maxCharges: number;
  cdTimer: number;
  readonly cooldown: number;
  readonly activeCap: number;
  activeCount: number;
  arenaHealUsed: number;
  readonly arenaHealCap: number;
}

export type DerelictState =
  'neutral' | 'capturing' | 'captured' | 'building' | 'collecting' | 'emptied';

export interface Derelict {
  readonly id: number;
  readonly x: number;
  y: number;
  readonly oreTotal: number;
  oreRemaining: number;
  /** Whether this node is part of the guaranteed near-HQ fuel budget. */
  readonly nearHq: boolean;
  state: DerelictState;
  /** `0..1` capture progress by advancing player units. */
  captureProgress: number;
  /** `0..1` Extractor construction progress once player taps a captured node. */
  buildProgress: number;
  collectorHp: number;
  readonly collectorMaxHp: number;
  animTime: number;
}

export interface Unit {
  readonly id: number;
  readonly side: Side;
  readonly kind: UnitKind;
  readonly isBoss: boolean;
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
  attackCd: number;
  /** Position this squad holds/defends. */
  anchor: Vec2;
  /** Derelict id this squad is currently salvaging (auto-falls back to HQ when emptied). */
  boundDerelictId: number | null;
  kills: number;
  rank: number;
  /** Base damage multiplier from Refits & Edicts at spawn time. */
  readonly baseDmgMul: number;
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

export interface HazardZone {
  readonly id: number;
  readonly kind: 'boss_slam' | 'acid';
  readonly x: number;
  y: number;
  readonly radius: number;
  readonly damage: number;
  elapsed: number;
  readonly telegraphSec: number;
  readonly duration: number;
  applied: boolean;
}

export interface DayNightState {
  phase: 'day' | 'night';
  phaseTimeLeft: number;
  cycle: number;
  warning: boolean;
}

export interface MagmaState {
  readonly basin: RectZone;
  phase: 'calm' | 'warning' | 'surging';
  phaseTimeLeft: number;
  tickTimer: number;
}

export interface ArenaState {
  readonly map: GameMap;
  readonly node: ActNode;
  readonly gimmick: ArenaGimmick;
  readonly bossProfile: BossProfile | null;
  readonly hq: HqWalkerState;
  readonly spawnPoints: readonly Vec2[];
  readonly abilities: AbilitySlotState[];
  readonly derelicts: Derelict[];
  readonly units: Unit[];
  readonly tracers: Tracer[];
  readonly strikes: StrikeEffect[];
  readonly dropPods: DropPodEffect[];
  readonly deaths: DeathEffect[];
  readonly hazards: HazardZone[];
  readonly dayNight: DayNightState | null;
  readonly magma: MagmaState | null;
  /** Distance in tiles required to clear this marching sector (`0` for Last Stand / Boss). */
  readonly distanceTarget: number;
  /** Seconds to survive on a halted Last Stand sector (`0` otherwise). */
  readonly surviveTargetSec: number;
  /** Ore earned into the run bank during this sector. */
  bankOreEarned: number;
  totalOreSalvaged: number;
  /** Uncapped threat meter (0..100 green, 100..180 amber, 180+ red). */
  threat: number;
  threatTier: ThreatTier;
  /** Continuous upward crawl speed in tiles/sec (`0` when halted on Last Stand / Boss). */
  crawlSpeed: number;
  /** Total distance crawled upward in tiles. */
  scrollY: number;
  /** Sub-tile scroll accumulator in `[0, 1)` for smooth pixel-level rendering. */
  scrollTileAccum: number;
  /** Integer count of map rows scrolled in so far (drives incremental terrain rendering). */
  scrollRow: number;
  time: number;
  paused: boolean;
  outcome: ArenaOutcome;
  nextId: number;
  rngState: number;
  spawnTimer: number;
  bossHazardTimer: number;
  bossId: number | null;
  kills: number;
  readonly killsByPad: Record<string, number>;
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
  | { readonly type: 'fireManualWeapon'; readonly x: number; readonly y: number }
  | { readonly type: 'buildCollector'; readonly derelictId: number }
  | { readonly type: 'togglePause' };
