/**
 * Pure headless simulation of the HQ Walker's endless climb.
 * Zero Canvas, DOM, or rendering imports.
 *
 * One long-lived state per run: the HQ Walker crawls upward (stopping while
 * an enemy, wall or building blocks the road), Ore burns as fuel and is
 * earned by advancing and by claimed capture spots, escorting squads fight
 * around the hull, and every `CLIMB.checkpointDistance` tiles the climb pauses
 * at a checkpoint (`outcome: 'checkpoint'`) until `applyLoadout` resumes it.
 */
import { buildClimbLayout } from './arenas';
import { CLIMB, THREAT_TUNING, UNIT_DEFS } from './defs';
import { walkable, type GameMap } from './map';
import {
  GENERAL_PAD_DEFS,
  WEAPON_PAD_DEFS,
  computeGeneralStats,
  computeWeaponStats,
  type UnitTag,
} from './modules';
import { findNextWaypoint, stepToward } from './path';
import { createRng } from './rng';
import { crawlSpeedMultiplier, getModContext, type RunState } from './run';
import type {
  AbilitySlotState,
  ArenaCommand,
  ArenaState,
  DeckBayState,
  Derelict,
  EnemyUnitKind,
  HqWalkerState,
  MountFacing,
  PlayerUnitKind,
  SquadSlotState,
  Unit,
  Vec2,
  WeaponTurretState,
} from './types';

const DERELICT_CAPTURE_RADIUS = 4.4;
const COLLECTOR_MAX_HP = 180;
const HQ_HALF_W = 11.4;
const HQ_HALF_H = 5.2;
const HQ_RADIUS = 6.8;
const HQ_WALK_IN_SEC = 1.4;
const PSIONIC_SHIELD_PERIOD = 9.0;
const PSIONIC_SHIELD_UP_SEC = 5.5;
/** Half-width of a mount's firing arc (radians): symmetric front-left / front-right cover all approaches. */
const ARC_HALF = (100 * Math.PI) / 180;

/** Inline Weapon Pad hardpoint offsets on the colossal full-deck HQ Walker's shoulders. */
export const HQ_WEAPON_OFFSETS: readonly (readonly [number, number])[] = [
  [-7.4, -3.55],
  [7.4, -3.55],
  [0, -4.1],
];

/** Symmetric shoulder facings so both flanks are defended out of the box. */
export const HQ_WEAPON_FACINGS: readonly MountFacing[] = ['front_left', 'front_right', 'front'];

/** Inline General Pad deck bay offsets across the colossal HQ Walker's lower command deck. */
export const HQ_GENERAL_OFFSETS: readonly (readonly [number, number])[] = [
  [-7.0, 1.35],
  [-2.35, 1.35],
  [2.35, 1.35],
  [7.0, 1.35],
  [0, 3.8],
];

/** Escort formation x offsets from the hull's center, one per squad in mount order. */
const SQUAD_FORMATION_X: readonly number[] = [-6.5, 6.5, -2.2, 2.2, 0];

const FACING_ANGLE: Record<MountFacing, number> = {
  front: -Math.PI / 2,
  front_left: (-115 * Math.PI) / 180,
  front_right: (-65 * Math.PI) / 180,
  right: 0,
  left: Math.PI,
};

/** Nearest point on the HQ Walker's armored hull box to `(x, y)`. */
export function nearestHqHullPoint(hq: HqWalkerState, x: number, y: number): Vec2 {
  return {
    x: Math.max(hq.x - hq.halfW, Math.min(hq.x + hq.halfW, x)),
    y: Math.max(hq.y - hq.halfH, Math.min(hq.y + hq.halfH, y)),
  };
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

function nextRng(arena: ArenaState): ReturnType<typeof createRng> {
  const rng = createRng(arena.rngState);
  arena.rngState = createRng(arena.rngState + 0x9e3779b9).state();
  return rng;
}

/** Clamp a world point to the nearest walkable tile (bounded spiral). */
export function nearestWalkable(map: GameMap, x: number, y: number): Vec2 {
  const cx = Math.max(0.5, Math.min(map.width - 0.5, x));
  const cy = Math.max(0.5, Math.min(map.height - 0.5, y));
  if (walkable(map, cx, cy)) return { x: cx, y: cy };
  const bx = Math.floor(cx);
  const by = Math.floor(cy);
  for (let r = 1; r <= 6; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        if (walkable(map, bx + dx + 0.5, by + dy + 0.5)) {
          return { x: bx + dx + 0.5, y: by + dy + 0.5 };
        }
      }
    }
  }
  return { x: cx, y: cy };
}

function guardPosNearHq(arena: ArenaState, idx: number): Vec2 {
  const spreadX = -8.0 + (idx % 5) * 4.0;
  const frontY = arena.hq.y - arena.hq.halfH - 6.2 - (idx % 2) * 1.4;
  return nearestWalkable(arena.map, arena.hq.x + spreadX, frontY);
}

/** Whether a mounted weapon at `(mx, my)` facing `facing` can fire at `(tx, ty)`. */
function inArc(
  arc: 'mount' | 'any',
  facing: MountFacing,
  mx: number,
  my: number,
  tx: number,
  ty: number,
): boolean {
  if (arc === 'any') return true;
  const angle = Math.atan2(ty - my, tx - mx);
  let diff = angle - FACING_ANGLE[facing];
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  return Math.abs(diff) <= ARC_HALF;
}

function newDerelict(arena: ArenaState, pos: Vec2): Derelict {
  return {
    id: arena.nextId++,
    x: pos.x,
    y: pos.y,
    oreTotal: CLIMB.spotOre,
    oreRemaining: CLIMB.spotOre,
    state: 'neutral',
    captureProgress: 0,
    collectorHp: 0,
    collectorMaxHp: COLLECTOR_MAX_HP,
    animTime: 0,
  };
}

/** Spawn an Ore vein along with tethered guard enemies that attack unescorted Harvesters. */
function spawnOreVein(arena: ArenaState, pos: Vec2, guardCount: number): Derelict {
  const vein = newDerelict(arena, pos);
  arena.derelicts.push(vein);
  for (let i = 0; i < guardCount; i++) {
    const angle = (i / Math.max(1, guardCount)) * Math.PI * 2 + 0.5;
    const kind: EnemyUnitKind = i % 2 === 1 ? 'spitter' : 'runner';
    const guard = spawnEnemyUnit(arena, kind, {
      x: pos.x + Math.cos(angle) * 1.8,
      y: Math.max(1.5, pos.y + Math.sin(angle) * 1.4),
    });
    guard.guardOreId = vein.id;
  }
  return vein;
}

/** Whether there is at least one on-screen Ore vein with Ore left for a Harvester to gather. */
export function hasHarvestableOre(arena: ArenaState): boolean {
  return arena.derelicts.some(
    (d) => d.oreRemaining > 0.01 && d.y > 0 && d.y < arena.map.height - 1,
  );
}

/** Nearest on-screen Ore vein with remaining Ore, preferring veins not yet claimed by another Harvester. */
function pickNextOreVein(
  arena: ArenaState,
  fromX: number,
  fromY: number,
  selfId: number,
): Derelict | null {
  const claimed = new Set<number>();
  for (const u of arena.units) {
    if (u.hp > 0 && u.id !== selfId && u.kind === 'harvester' && u.harvester?.targetOreId != null) {
      claimed.add(u.harvester.targetOreId);
    }
  }
  let bestUnclaimed: Derelict | null = null;
  let bestUnclaimedDist = Infinity;
  let bestAny: Derelict | null = null;
  let bestAnyDist = Infinity;
  for (const d of arena.derelicts) {
    if (d.oreRemaining <= 0.01 || d.y <= 0 || d.y >= arena.map.height - 1) continue;
    const dd = dist(fromX, fromY, d.x, d.y);
    if (dd < bestAnyDist) {
      bestAnyDist = dd;
      bestAny = d;
    }
    if (!claimed.has(d.id) && dd < bestUnclaimedDist) {
      bestUnclaimedDist = dd;
      bestUnclaimed = d;
    }
  }
  return bestUnclaimed ?? bestAny;
}

function buildTurrets(run: RunState, prev: readonly WeaponTurretState[]): WeaponTurretState[] {
  const ctx = getModContext(run);
  const turrets: WeaponTurretState[] = [];
  for (let i = 0; i < run.weaponPads.length; i++) {
    const pad = run.weaponPads[i];
    if (!pad) continue;
    const def = WEAPON_PAD_DEFS[pad.id];
    const stats = computeWeaponStats(pad, ctx);
    const offset = HQ_WEAPON_OFFSETS[i % HQ_WEAPON_OFFSETS.length] ?? [0, -2.35];
    const old = prev.find((t) => t.slotIndex === i && t.padId === pad.id);
    turrets.push({
      slotIndex: i,
      padId: pad.id,
      offsetX: offset[0],
      offsetY: offset[1],
      facing: HQ_WEAPON_FACINGS[i % HQ_WEAPON_FACINGS.length] ?? 'front',
      heading: old?.heading ?? -Math.PI / 2,
      attackCd: old?.attackCd ?? (def.manual ? stats.cooldown : 0.25),
      maxCd: stats.cooldown,
      charges: old ? Math.min(old.charges, stats.maxCharges) : def.manual ? 1 : 0,
      maxCharges: stats.maxCharges,
      animTime: old?.animTime ?? 0,
    });
  }
  return turrets;
}

function buildDeckBays(run: RunState): DeckBayState[] {
  const deckBays: DeckBayState[] = [];
  for (let i = 0; i < run.generalPads.length; i++) {
    const pad = run.generalPads[i];
    const offset = HQ_GENERAL_OFFSETS[i % HQ_GENERAL_OFFSETS.length] ?? [0, 0.35];
    deckBays.push({
      slotIndex: i,
      padId: pad ? pad.id : null,
      offsetX: offset[0],
      offsetY: offset[1],
      fireFlash: 0,
    });
  }
  return deckBays;
}

/** Bar abilities: every General pad except unit pads (which field escorting squads). */
function buildAbilities(run: RunState, prev: readonly AbilitySlotState[]): AbilitySlotState[] {
  const ctx = getModContext(run);
  const abilities: AbilitySlotState[] = [];
  for (let i = 0; i < run.generalPads.length; i++) {
    const pad = run.generalPads[i];
    if (!pad) continue;
    const def = GENERAL_PAD_DEFS[pad.id];
    if (def.category === 'unit') continue;
    const stats = computeGeneralStats(pad, ctx);
    const old = prev.find((a) => a.slotIndex === i && a.padId === pad.id);
    abilities.push({
      slotIndex: i,
      padId: pad.id,
      charges: old ? Math.min(old.charges, stats.maxCharges) : 1,
      maxCharges: stats.maxCharges,
      cdTimer: old?.cdTimer ?? stats.cooldown * 0.5,
      cooldown: stats.cooldown,
      activeCap: stats.activeCap,
      activeCount: 0,
      healUsed: 0,
      healCap: def.healCap,
    });
  }
  return abilities;
}

function buildSquads(run: RunState, prev: readonly SquadSlotState[]): SquadSlotState[] {
  const ctx = getModContext(run);
  const squads: SquadSlotState[] = [];
  for (let i = 0; i < run.generalPads.length; i++) {
    const pad = run.generalPads[i];
    if (!pad) continue;
    const def = GENERAL_PAD_DEFS[pad.id];
    if (def.category !== 'unit') continue;
    const stats = computeGeneralStats(pad, ctx);
    const old = prev.find((q) => q.slotIndex === i && q.padId === pad.id);
    squads.push({
      slotIndex: i,
      padId: pad.id,
      size: Math.max(1, stats.activeCap),
      respawnCd: stats.cooldown,
      respawnTimer: old?.respawnTimer ?? stats.cooldown,
      formationX: SQUAD_FORMATION_X[squads.length % SQUAD_FORMATION_X.length] ?? 0,
      healUsed: 0,
      healCap: def.healCap,
    });
  }
  return squads;
}

/** Start a climb: the opening screen, the HQ Walker's loadout, and each squad's first units. */
export function createArenaState(run: RunState): ArenaState {
  const layout = buildClimbLayout(run.seed);

  const arena: ArenaState = {
    map: layout.map,
    hq: {
      x: layout.hqPos.x,
      y: layout.hqPos.y,
      halfW: HQ_HALF_W,
      halfH: HQ_HALF_H,
      hp: run.hullHp,
      maxHp: run.maxHullHp,
      radius: HQ_RADIUS,
      walkInProgress: 0,
      animTime: 0,
      turrets: buildTurrets(run, []),
      deckBays: buildDeckBays(run),
    },
    spawnPoints: layout.spawnPoints,
    abilities: buildAbilities(run, []),
    squads: buildSquads(run, []),
    derelicts: [],
    units: [],
    tracers: [],
    strikes: [],
    dropPods: [],
    deaths: [],
    totalOreSalvaged: 0,
    threat: 0,
    threatTier: 'green',
    crawlSpeed: CLIMB.crawlSpeed * crawlSpeedMultiplier(run),
    blocked: false,
    timeStalled: 0,
    scrollY: 0,
    scrollTileAccum: 0,
    scrollRow: 0,
    nextCheckpointAt: CLIMB.checkpointDistance,
    time: 0,
    paused: false,
    outcome: 'playing',
    nextId: 1,
    rngState: (run.seed * 2654435761 + 17) >>> 0 || 1,
    spawnTimer: 6,
    nextObstacleRow: 18,
    kills: 0,
    friendlyDeaths: 0,
    victoryBroadcastKills: 0,
    victoryBroadcastStacks: 0,
    victoryBroadcastTimer: 0,
    penalTimer: 12.0,
  };

  // Opening Ore veins, bottom-to-top, each guarded by enemies so pushing squads ahead pays off.
  const front = arena.hq.y - arena.hq.halfH;
  for (const spot of [...layout.spots].sort((a, b) => b.y - a.y)) {
    const guards = spot.y < front - 6 ? 2 : 0;
    spawnOreVein(arena, spot, guards);
  }

  // Each squad starts with its pad's opening squad size; the rest arrive by cooldown.
  for (const squad of arena.squads) {
    const pad = run.generalPads[squad.slotIndex];
    if (!pad) continue;
    const opening = Math.min(squad.size, computeGeneralStats(pad, getModContext(run)).squadSize);
    for (let i = 0; i < opening; i++) spawnSquadUnit(arena, run, squad);
  }

  return arena;
}

/**
 * Resume the climb after a checkpoint: rebuild weapons, bar abilities and
 * squads from the run's (possibly new) pads, sync the hull, and set the next
 * checkpoint. Units from a pad that was replaced or removed leave the field.
 */
export function applyLoadout(arena: ArenaState, run: RunState): void {
  const prevSquads = arena.squads;
  arena.hq.turrets = buildTurrets(run, arena.hq.turrets);
  arena.hq.deckBays = buildDeckBays(run);
  arena.abilities = buildAbilities(run, arena.abilities);
  arena.squads = buildSquads(run, prevSquads);
  arena.hq.maxHp = run.maxHullHp;
  arena.hq.hp = run.hullHp;
  arena.crawlSpeed = CLIMB.crawlSpeed * crawlSpeedMultiplier(run);

  for (let i = arena.units.length - 1; i >= 0; i--) {
    const u = arena.units[i];
    if (!u || u.side !== 'player' || u.sourcePadSlot === null) continue;
    const pad = run.generalPads[u.sourcePadSlot];
    const expectedKind = pad?.id === 'harvester_pod' ? 'harvester' : pad?.id;
    if (!pad || expectedKind !== u.kind) arena.units.splice(i, 1);
  }

  // Spawn opening members immediately for any newly mounted Unit Pad so the player gets their new squad right away.
  const ctx = getModContext(run);
  for (const squad of arena.squads) {
    const existed = prevSquads.some(
      (p) => p.slotIndex === squad.slotIndex && p.padId === squad.padId,
    );
    if (existed) continue;
    const pad = run.generalPads[squad.slotIndex];
    if (!pad) continue;
    const opening = Math.min(squad.size, computeGeneralStats(pad, ctx).squadSize);
    for (let i = 0; i < opening; i++) spawnSquadUnit(arena, run, squad);
  }

  arena.nextCheckpointAt = arena.scrollY + CLIMB.checkpointDistance;
  arena.outcome = 'playing';
}

/** Altitude in display meters. */
export function altitudeMeters(arena: ArenaState): number {
  return Math.floor(arena.scrollY * CLIMB.metersPerTile);
}

/** Seconds of fuel left at the current burn rate (ignoring income). */
export function fuelSecondsLeft(ore: number): number {
  return Math.max(0, Math.floor(ore / CLIMB.oreBurnPerSec));
}

function recordPadKill(arena: ArenaState, run: RunState, key: string | null): void {
  arena.kills += 1;
  run.totalKills += 1;
  if (!key) return;
  run.killsByPad[key] = (run.killsByPad[key] ?? 0) + 1;
}

function broadcastDamageMul(arena: ArenaState): number {
  return 1 + arena.victoryBroadcastStacks * 0.2;
}

/**
 * Spread-out escort formation ahead of the HQ Walker's front edge.
 * Frontline combat squads fan out across the full width of the walker in a
 * gentle forward arc; support healers sit just behind them, still ahead of the prow.
 */
function escortFormationSpot(arena: ArenaState, u: Unit): Vec2 {
  const isHealer = UNIT_DEFS[u.kind].isHealer !== undefined;
  const group = arena.units
    .filter(
      (m) =>
        m.side === 'player' &&
        m.hp > 0 &&
        !m.isStatic &&
        m.kind !== 'harvester' &&
        m.sourcePadSlot !== null &&
        (UNIT_DEFS[m.kind].isHealer !== undefined) === isHealer,
    )
    .sort((a, b) => (a.sourcePadSlot ?? 0) - (b.sourcePadSlot ?? 0) || a.id - b.id);

  const idx = Math.max(
    0,
    group.findIndex((m) => m.id === u.id),
  );
  const total = Math.max(1, group.length);
  const maxPerRow = isHealer ? 5 : 6;
  const row = Math.floor(idx / maxPerRow);
  const col = idx % maxPerRow;
  const rowCount = Math.min(maxPerRow, total - row * maxPerRow);

  const maxSpan = isHealer ? 15.0 : 19.0;
  const spacing = isHealer ? 4.0 : 4.6;
  const span = Math.min(maxSpan, Math.max(0, (rowCount - 1) * spacing));
  const offsetX = rowCount <= 1 ? 0 : -span / 2 + (col / (rowCount - 1)) * span;

  const front = arena.hq.y - arena.hq.halfH;
  const baseY = isHealer ? front - 5.2 : front - 7.5;
  const normX = span > 0 ? offsetX / (span / 2) : 0;
  const arcForward = isHealer ? 0 : (1 - normX * normX) * 1.5;

  const x = arena.hq.x + offsetX;
  const y = baseY - row * 2.2 - arcForward;
  return u.isAir ? { x, y } : nearestWalkable(arena.map, x, y);
}

function spawnPlayerUnit(
  arena: ArenaState,
  run: RunState,
  kind: PlayerUnitKind,
  x: number,
  y: number,
  opts: {
    slotIndex: number | null;
    padKey: string | null;
    hpMul: number;
    dmgMul: number;
    tags: readonly UnitTag[];
    penal: boolean;
  },
): Unit {
  const def = UNIT_DEFS[kind];
  const pos = def.isAir ? { x, y } : nearestWalkable(arena.map, x, y);

  // Ace Crews: +40% HP & damage while this pad has <= 2 active units (including this spawn).
  let aceMul = 1;
  if (opts.slotIndex !== null && run.edicts.includes('ace_crews')) {
    const currentCount = arena.units.filter(
      (u) => u.side === 'player' && u.sourcePadSlot === opts.slotIndex && u.hp > 0,
    ).length;
    if (currentCount + 1 <= 2) aceMul = 1.4;
  }

  const maxHp = Math.max(15, Math.round(def.hp * opts.hpMul * aceMul));
  const unit: Unit = {
    id: arena.nextId++,
    side: 'player',
    kind,
    isStatic: def.isStatic ?? false,
    isAir: def.isAir ?? false,
    sourcePadSlot: opts.slotIndex,
    sourcePadKey: opts.padKey,
    penal: opts.penal,
    tags: opts.tags,
    x: pos.x,
    y: pos.y,
    hp: maxHp,
    maxHp,
    shield: 0,
    maxShield: 0,
    shieldCycle: 0,
    heading: -Math.PI / 2,
    anim: 'idle',
    animTime: 0,
    attackCd: 0.2,
    anchor: { x: pos.x, y: pos.y },
    order: null,
    kills: 0,
    rank: 0,
    baseDmgMul: opts.dmgMul * aceMul,
  };
  arena.units.push(unit);
  return unit;
}

/** One new squad member, out of the HQ Walker's prow into its spread-out formation lane. */
function spawnSquadUnit(arena: ArenaState, run: RunState, squad: SquadSlotState): Unit | null {
  const pad = run.generalPads[squad.slotIndex];
  if (!pad) return null;
  const stats = computeGeneralStats(pad, getModContext(run));
  const unit = spawnPlayerUnit(
    arena,
    run,
    pad.id as PlayerUnitKind,
    arena.hq.x,
    arena.hq.y - arena.hq.halfH - 1.2,
    {
      slotIndex: squad.slotIndex,
      padKey: `g:${pad.id}`,
      hpMul: stats.hpMul,
      dmgMul: stats.dmgMul,
      tags: stats.tags,
      penal: false,
    },
  );
  const spot = escortFormationSpot(arena, unit);
  const prowPos = unit.isAir
    ? { x: spot.x, y: arena.hq.y - arena.hq.halfH - 1.2 }
    : nearestWalkable(arena.map, spot.x, arena.hq.y - arena.hq.halfH - 1.2);
  unit.x = prowPos.x;
  unit.y = prowPos.y;
  unit.anchor = spot;
  return unit;
}

export function spawnEnemyUnit(arena: ArenaState, kind: EnemyUnitKind, pos: Vec2): Unit {
  const def = UNIT_DEFS[kind];
  const altitudeScale = 1 + (arena.scrollY / CLIMB.checkpointDistance) * 0.18;
  const redScale =
    arena.threat > THREAT_TUNING.redAt ? 1 + (arena.threat - THREAT_TUNING.redAt) * 0.004 : 1;
  const maxHp = Math.round(def.hp * altitudeScale * redScale);
  const maxShield = Math.round(def.shield * altitudeScale);
  const safe = def.isStatic ? pos : nearestWalkable(arena.map, pos.x, pos.y);

  const unit: Unit = {
    id: arena.nextId++,
    side: 'enemy',
    kind,
    isStatic: def.isStatic ?? false,
    isAir: false,
    sourcePadSlot: null,
    sourcePadKey: null,
    penal: false,
    tags: def.tags,
    x: safe.x,
    y: safe.y,
    hp: maxHp,
    maxHp,
    shield: maxShield,
    maxShield,
    shieldCycle: 0,
    heading: Math.atan2(arena.hq.y - safe.y, arena.hq.x - safe.x),
    anim: def.isStatic ? 'idle' : 'walk',
    animTime: 0,
    attackCd: def.isStatic ? def.attackCooldown * 0.5 : 0.3,
    anchor: { x: arena.hq.x, y: arena.hq.y },
    order: null,
    kills: 0,
    rank: 0,
    baseDmgMul: altitudeScale * redScale,
  };
  arena.units.push(unit);
  return unit;
}

function syncActiveCounts(arena: ArenaState): void {
  for (const ab of arena.abilities) {
    ab.activeCount = 0;
  }
  for (const u of arena.units) {
    if (u.side === 'player' && u.hp > 0 && u.sourcePadSlot !== null) {
      const ab = arena.abilities.find((a) => a.slotIndex === u.sourcePadSlot);
      if (ab) ab.activeCount++;
    }
  }
}

/** Living members of a squad. */
export function squadMembers(arena: ArenaState, slotIndex: number): Unit[] {
  return arena.units.filter(
    (u) => u.side === 'player' && u.hp > 0 && !u.isStatic && u.sourcePadSlot === slotIndex,
  );
}

/**
 * Where artillery aims, on its own: splash weapons pick the densest pack in
 * range and arc, the rest pick the toughest (shielded first) enemy.
 */
function aimArtillery(arena: ArenaState, turret: WeaponTurretState, run: RunState): Unit | null {
  const pad = run.weaponPads[turret.slotIndex];
  if (!pad) return null;
  const def = WEAPON_PAD_DEFS[pad.id];
  const stats = computeWeaponStats(pad, getModContext(run));
  const mx = arena.hq.x + turret.offsetX;
  const my = arena.hq.y + turret.offsetY;
  const canHit = (u: Unit): boolean =>
    u.side === 'enemy' &&
    u.hp > 0 &&
    u.y > 0 &&
    dist(mx, my, u.x, u.y) <= stats.range &&
    inArc(def.arc, turret.facing, mx, my, u.x, u.y);

  let best: Unit | null = null;
  let bestScore = -Infinity;
  for (const u of arena.units) {
    if (!canHit(u)) continue;
    let score: number;
    if (def.splashRadius >= 2) {
      score = 0;
      for (const o of arena.units) {
        if (o.side === 'enemy' && o.hp > 0 && dist(u.x, u.y, o.x, o.y) <= stats.splashRadius) {
          score++;
        }
      }
    } else {
      score = u.hp + u.shield * 1.5;
    }
    // Ties go to whatever is closest to the hull.
    score -= dist(arena.hq.x, arena.hq.y, u.x, u.y) * 0.001;
    if (score > bestScore) {
      bestScore = score;
      best = u;
    }
  }
  return best;
}

/** The enemy a manual artillery turret is currently locked onto, or null if none is in arc. */
export function getArtilleryTarget(
  arena: ArenaState,
  turret: WeaponTurretState,
  run: RunState,
): Unit | null {
  return aimArtillery(arena, turret, run);
}

/** Whether a manual artillery turret currently has any enemy inside its range and arc. */
export function hasArtilleryTarget(
  arena: ArenaState,
  turret: WeaponTurretState,
  run: RunState,
): boolean {
  return aimArtillery(arena, turret, run) !== null;
}

export function issueArenaCommand(arena: ArenaState, run: RunState, cmd: ArenaCommand): boolean {
  if (cmd.type === 'togglePause') {
    arena.paused = !arena.paused;
    return true;
  }
  if (arena.outcome !== 'playing') return false;

  if (cmd.type === 'orderSquad') {
    const members = squadMembers(arena, cmd.slotIndex);
    if (members.length === 0) return false;
    const clampedX = Math.max(0.5, Math.min(arena.map.width - 0.5, cmd.x));
    const clampedY = Math.max(0.5, Math.min(arena.map.height - 0.5, cmd.y));
    const groundGoal = nearestWalkable(arena.map, clampedX, clampedY);
    for (const u of members) {
      const dest = u.isAir ? { x: clampedX, y: clampedY } : groundGoal;
      u.order = {
        x: dest.x,
        y: dest.y,
        holdLeft: CLIMB.orderHoldSec,
      };
    }
    return true;
  }

  if (cmd.type === 'fireWeapon') {
    const turret = arena.hq.turrets.find((t) => t.slotIndex === cmd.slotIndex);
    const pad = run.weaponPads[cmd.slotIndex];
    if (!turret || !pad) return false;
    const def = WEAPON_PAD_DEFS[pad.id];
    if (!def.manual || turret.charges < 1) return false;
    const target = aimArtillery(arena, turret, run);
    if (!target) return false;

    const stats = computeWeaponStats(pad, getModContext(run));
    const sx = arena.hq.x + turret.offsetX;
    const sy = arena.hq.y + turret.offsetY;
    turret.heading = Math.atan2(target.y - sy, target.x - sx);
    if (turret.charges >= turret.maxCharges) turret.attackCd = stats.cooldown;
    turret.charges -= 1;
    turret.maxCd = stats.cooldown;

    const radius = Math.max(1.2, stats.splashRadius);
    const bMul = broadcastDamageMul(arena);
    const dmg = stats.damage * bMul;
    const bonusDmg = stats.bonusDamage * bMul;
    let tracerEndX = target.x;
    let tracerEndY = target.y;

    if (def.piercing) {
      const dx = target.x - sx;
      const dy = target.y - sy;
      const len = Math.max(1e-4, Math.hypot(dx, dy));
      const ux = dx / len;
      const uy = dy / len;
      const beamLen = Math.max(len + 4, Math.min(stats.range, 44));
      tracerEndX = Math.max(0.5, Math.min(arena.map.width - 0.5, sx + ux * beamLen));
      tracerEndY = Math.max(0.5, Math.min(arena.map.height - 0.5, sy + uy * beamLen));
      applyBeamDamage(
        arena,
        run,
        sx,
        sy,
        tracerEndX,
        tracerEndY,
        radius,
        dmg,
        `w:${pad.id}`,
        def.bonusTag,
        bonusDmg,
      );
    } else {
      applySplashDamage(
        arena,
        run,
        'player',
        target.x,
        target.y,
        radius,
        dmg,
        `w:${pad.id}`,
        null,
        def.bonusTag,
        bonusDmg,
      );
    }
    arena.tracers.push({
      id: arena.nextId++,
      x1: sx,
      y1: sy,
      x2: tracerEndX,
      y2: tracerEndY,
      color: def.tracerColor,
      ttl: def.piercing ? 0.28 : 0.22,
      maxTtl: def.piercing ? 0.28 : 0.22,
      splashRadius: def.piercing ? 0 : radius,
    });
    return true;
  }

  if (cmd.type === 'useAbility') {
    const ab = arena.abilities.find((a) => a.slotIndex === cmd.slotIndex);
    const pad = run.generalPads[cmd.slotIndex];
    if (!ab || !pad) return false;
    if (ab.charges < 1) return false;

    const def = GENERAL_PAD_DEFS[pad.id];
    const stats = computeGeneralStats(pad, getModContext(run));
    const bay = arena.hq.deckBays.find((b) => b.slotIndex === cmd.slotIndex);
    const bayX = arena.hq.x + (bay?.offsetX ?? 0);
    const bayY = arena.hq.y + (bay?.offsetY ?? 0);

    if (def.category === 'utility' && pad.id === 'harvester_pod') {
      syncActiveCounts(arena);
      if (stats.activeCap - ab.activeCount <= 0) return false;
      const targetOre = pickNextOreVein(arena, bayX, bayY, -1);
      if (!targetOre) return false;
      ab.charges -= 1;
      if (bay) bay.fireFlash = 0.55;
      const launchY = arena.hq.y - arena.hq.halfH - 1.0;
      const harv = spawnPlayerUnit(arena, run, 'harvester', bayX, launchY, {
        slotIndex: ab.slotIndex,
        padKey: `g:${pad.id}`,
        hpMul: stats.hpMul,
        dmgMul: stats.dmgMul,
        tags: stats.tags,
        penal: false,
      });
      harv.harvester = {
        phase: 'to_ore',
        targetOreId: targetOre.id,
        cargo: 0,
        mineTimer: 0,
      };
      syncActiveCounts(arena);
      return true;
    }

    if (def.category === 'utility' && pad.id === 'repair_pod') {
      const remainingCap = Math.max(0, ab.healCap - ab.healUsed);
      const missingHull = Math.max(0, arena.hq.maxHp - arena.hq.hp);
      const heal = Math.min(stats.power, remainingCap, missingHull);
      if (heal <= 0) return false;
      ab.charges -= 1;
      ab.healUsed += heal;
      if (bay) bay.fireFlash = 0.6;
      arena.hq.hp = Math.min(arena.hq.maxHp, arena.hq.hp + heal);
      arena.strikes.push({
        id: arena.nextId++,
        kind: 'repair_pod',
        sourcePadKey: `g:${pad.id}`,
        slotIndex: ab.slotIndex,
        x: bayX,
        y: bayY,
        radius: stats.effectRadius,
        damage: 0,
        elapsed: 0,
        impactDelay: 0,
        duration: 0.9,
        applied: true,
      });
      return true;
    }

    const tx = Math.max(0.5, Math.min(arena.map.width - 0.5, cmd.x ?? arena.hq.x));
    const ty = Math.max(0.5, Math.min(arena.map.height - 0.5, cmd.y ?? arena.hq.y - 6));

    if (def.category === 'strike') {
      ab.charges -= 1;
      if (bay) bay.fireFlash = 0.65;
      arena.tracers.push({
        id: arena.nextId++,
        x1: bayX,
        y1: bayY,
        x2: tx,
        y2: ty,
        color: '#ffaa44',
        ttl: 0.25,
        maxTtl: 0.25,
        splashRadius: 0,
      });
      arena.strikes.push({
        id: arena.nextId++,
        kind: pad.id === 'barrage' ? 'barrage' : 'orbital_strike',
        sourcePadKey: `g:${pad.id}`,
        slotIndex: ab.slotIndex,
        x: tx,
        y: ty,
        radius: stats.effectRadius,
        damage: stats.power,
        elapsed: 0,
        impactDelay: pad.id === 'barrage' ? 0.35 : 0.25,
        duration: pad.id === 'barrage' ? 1.0 : 0.75,
        applied: false,
      });
      return true;
    }

    if (def.category === 'defense') {
      // Static defense: a drop pod lands where you aimed.
      syncActiveCounts(arena);
      if (stats.activeCap - ab.activeCount <= 0) return false;
      ab.charges -= 1;
      if (bay) bay.fireFlash = 0.55;
      const spot = nearestWalkable(arena.map, tx, ty);
      arena.dropPods.push({
        id: arena.nextId++,
        fromX: bayX,
        fromY: bayY,
        x: spot.x,
        y: spot.y,
        elapsed: 0,
        duration: 0.55,
      });
      spawnPlayerUnit(arena, run, pad.id as PlayerUnitKind, spot.x, spot.y, {
        slotIndex: ab.slotIndex,
        padKey: `g:${pad.id}`,
        hpMul: stats.hpMul,
        dmgMul: stats.dmgMul,
        tags: stats.tags,
        penal: false,
      });
      syncActiveCounts(arena);
      return true;
    }
    return false;
  }

  return false;
}

function dealDamageToUnit(
  arena: ArenaState,
  run: RunState,
  target: Unit,
  rawDamage: number,
  sourcePadKey: string | null,
  killerUnit: Unit | null,
): boolean {
  if (target.hp <= 0) return false;
  let dmg = rawDamage;

  // Absorb with psionic shield first.
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, dmg);
    target.shield -= absorbed;
    dmg -= absorbed;
  }

  if (dmg > 0) {
    target.hp -= dmg;
  }

  if (target.hp <= 0) {
    target.hp = 0;
    onUnitKilled(arena, run, target, sourcePadKey, killerUnit);
    return true;
  }
  return false;
}

function onUnitKilled(
  arena: ArenaState,
  run: RunState,
  victim: Unit,
  sourcePadKey: string | null,
  killerUnit: Unit | null,
): void {
  const def = UNIT_DEFS[victim.kind];
  arena.deaths.push({
    id: arena.nextId++,
    spriteId: def.spriteId,
    side: victim.side,
    x: victim.x,
    y: victim.y,
    elapsed: 0,
    duration: victim.isStatic && victim.side === 'enemy' ? 1.0 : 0.65,
  });

  if (victim.side === 'enemy') {
    recordPadKill(arena, run, sourcePadKey);

    // Battlefield Promotion: killer unit gains +10% damage & max HP per kill (up to 5 ranks).
    if (killerUnit && killerUnit.hp > 0 && run.edicts.includes('battlefield_promotion')) {
      killerUnit.kills += 1;
      if (killerUnit.rank < 5) {
        killerUnit.rank += 1;
        const hpGain = Math.round(killerUnit.maxHp * 0.1);
        killerUnit.maxHp += hpGain;
        killerUnit.hp = Math.min(killerUnit.maxHp, killerUnit.hp + hpGain);
      }
    }

    // Victory Broadcast: every 10 kills grants +20% damage for 8s (stacking).
    if (run.edicts.includes('victory_broadcast')) {
      arena.victoryBroadcastKills += 1;
      if (arena.victoryBroadcastKills >= 10) {
        arena.victoryBroadcastKills -= 10;
        arena.victoryBroadcastStacks = Math.min(5, arena.victoryBroadcastStacks + 1);
        arena.victoryBroadcastTimer = 8.0;
      }
    }
  } else {
    // Player unit died
    arena.friendlyDeaths += 1;

    // Martyr Protocol: every 5 friendly deaths grants +1 Orbital Strike charge (capped).
    if (run.edicts.includes('martyr_protocol') && arena.friendlyDeaths % 5 === 0) {
      const strikeSlot = arena.abilities.find((a) => a.padId === 'orbital_strike');
      if (strikeSlot && strikeSlot.charges < strikeSlot.maxCharges) {
        strikeSlot.charges += 1;
      }
    }

    // Penal Battalion: explodes on death, hurting enemies AND nearby allies!
    if (victim.penal) {
      applyPenalExplosion(arena, run, victim.x, victim.y);
    }

    // Salvage Scuttling: destroyed Bunker Turret detonates for heavy splash.
    if (victim.isStatic && run.edicts.includes('salvage_scuttling')) {
      applySplashDamage(
        arena,
        run,
        'player',
        victim.x,
        victim.y,
        3.2,
        85,
        victim.sourcePadKey,
        null,
      );
    }
  }
}

function applyPenalExplosion(arena: ArenaState, run: RunState, x: number, y: number): void {
  const radius = 2.4;
  for (const u of arena.units) {
    if (u.hp <= 0) continue;
    if (dist(x, y, u.x, u.y) <= radius) {
      dealDamageToUnit(arena, run, u, u.side === 'enemy' ? 42 : 24, 'g:trooper', null);
    }
  }
}

function applyBeamDamage(
  arena: ArenaState,
  run: RunState,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  halfWidth: number,
  damage: number,
  sourcePadKey: string | null,
  bonusTag?: UnitTag,
  bonusDamage?: number,
): number {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = Math.max(1e-6, vx * vx + vy * vy);
  let kills = 0;
  for (const u of arena.units) {
    if (u.hp <= 0 || u.side !== 'enemy') continue;
    const t = Math.max(0, Math.min(1, ((u.x - x1) * vx + (u.y - y1) * vy) / lenSq));
    const px = x1 + t * vx;
    const py = y1 + t * vy;
    if (dist(u.x, u.y, px, py) <= halfWidth + UNIT_DEFS[u.kind].radius) {
      const extra = bonusTag && bonusDamage && u.tags.includes(bonusTag) ? bonusDamage : 0;
      if (dealDamageToUnit(arena, run, u, damage + extra, sourcePadKey, null)) {
        kills++;
      }
    }
  }
  return kills;
}

function applySplashDamage(
  arena: ArenaState,
  run: RunState,
  attackerSide: 'player' | 'enemy',
  x: number,
  y: number,
  radius: number,
  damage: number,
  sourcePadKey: string | null,
  killerUnit: Unit | null,
  bonusTag?: UnitTag,
  bonusDamage?: number,
): number {
  let kills = 0;
  for (const u of arena.units) {
    if (u.hp <= 0 || u.side === attackerSide) continue;
    if (dist(x, y, u.x, u.y) <= radius + UNIT_DEFS[u.kind].radius) {
      const extra = bonusTag && bonusDamage && u.tags.includes(bonusTag) ? bonusDamage : 0;
      if (dealDamageToUnit(arena, run, u, damage + extra, sourcePadKey, killerUnit)) {
        kills++;
      }
    }
  }
  return kills;
}

function stepAbilityRecharges(arena: ArenaState, run: RunState, dt: number): void {
  const hasSpotter = arena.units.some(
    (u) => u.side === 'player' && u.kind === 'spotter' && u.hp > 0,
  );

  for (const ab of arena.abilities) {
    if (ab.charges >= ab.maxCharges) {
      ab.cdTimer = ab.cooldown;
      continue;
    }
    const def = GENERAL_PAD_DEFS[ab.padId];
    const rate = def.category === 'strike' && hasSpotter ? 1.35 : 1.0;
    ab.cdTimer -= dt * rate;
    if (ab.cdTimer <= 0) {
      ab.charges = Math.min(ab.maxCharges, ab.charges + 1);
      ab.cdTimer = ab.cooldown;
    }
  }

  // Penal Battalion mandate: free exploding Troopers every 20s.
  if (run.mandates.includes('penal_battalion')) {
    arena.penalTimer -= dt;
    if (arena.penalTimer <= 0) {
      arena.penalTimer = 20.0;
      for (let k = 0; k < 2; k++) {
        const p = guardPosNearHq(arena, Math.floor(arena.time) + k);
        spawnPlayerUnit(arena, run, 'trooper', p.x, p.y, {
          slotIndex: null,
          padKey: 'g:trooper',
          hpMul: 0.9,
          dmgMul: 1.0,
          tags: ['bio', 'light'],
          penal: true,
        });
      }
    }
  }
}

/** Keep every squad at full size: each missing member returns after the pad's cooldown. */
function stepSquads(arena: ArenaState, run: RunState, dt: number): void {
  for (const squad of arena.squads) {
    const alive = squadMembers(arena, squad.slotIndex).length;
    if (alive >= squad.size) {
      squad.respawnTimer = squad.respawnCd;
      continue;
    }
    squad.respawnTimer -= dt;
    if (squad.respawnTimer <= 0) {
      spawnSquadUnit(arena, run, squad);
      squad.respawnTimer = squad.respawnCd;
    }
  }
}

/** Ore burns every second as fuel; out of Ore, the hull burns instead. */
function stepOre(arena: ArenaState, run: RunState, dt: number): void {
  run.bankOre -= CLIMB.oreBurnPerSec * dt;
  if (run.bankOre < 0) {
    run.bankOre = 0;
    arena.hq.hp = Math.max(0, arena.hq.hp - CLIMB.hullBurnPerSec * dt);
  }
}

function stepDerelicts(arena: ArenaState, _run: RunState, dt: number): void {
  for (const d of arena.derelicts) {
    if (d.state === 'emptied') continue;
    d.animTime += dt;
    if (d.oreRemaining <= 0.01) {
      d.oreRemaining = 0;
      d.state = 'emptied';
    }
  }
}

function stepHqWeapons(arena: ArenaState, run: RunState, dt: number): void {
  const ctx = getModContext(run);
  const bMul = broadcastDamageMul(arena);
  for (const turret of arena.hq.turrets) {
    turret.animTime += dt;
    const pad = run.weaponPads[turret.slotIndex];
    if (!pad) continue;
    const def = WEAPON_PAD_DEFS[pad.id];
    const stats = computeWeaponStats(pad, ctx);
    turret.maxCd = stats.cooldown;

    if (def.manual) {
      // Artillery recharges its stored shots and turns toward what it would hit.
      if (turret.charges < turret.maxCharges) {
        turret.attackCd -= dt;
        if (turret.attackCd <= 0) {
          turret.charges += 1;
          turret.attackCd = stats.cooldown;
        }
      }
      const aim = aimArtillery(arena, turret, run);
      if (aim) {
        turret.heading = Math.atan2(
          aim.y - (arena.hq.y + turret.offsetY),
          aim.x - (arena.hq.x + turret.offsetX),
        );
      }
      continue;
    }

    turret.attackCd = Math.max(0, turret.attackCd - dt);
    const tx = arena.hq.x + turret.offsetX;
    const ty = arena.hq.y + turret.offsetY;
    const canHit = (u: Unit): boolean =>
      u.side === 'enemy' &&
      u.hp > 0 &&
      dist(tx, ty, u.x, u.y) <= stats.range &&
      inArc(def.arc, turret.facing, tx, ty, u.x, u.y);

    let target: Unit | null = null;
    let bestDist = Infinity;
    for (const u of arena.units) {
      if (!canHit(u)) continue;
      const d = dist(tx, ty, u.x, u.y);
      if (d < bestDist) {
        bestDist = d;
        target = u;
      }
    }

    if (!target) continue;
    turret.heading = Math.atan2(target.y - ty, target.x - tx);
    if (turret.attackCd > 0) continue;

    turret.attackCd = stats.cooldown;
    const baseDmg = stats.damage * bMul;
    const padKey = `w:${pad.id}`;

    if (stats.splashRadius > 0) {
      applySplashDamage(
        arena,
        run,
        'player',
        target.x,
        target.y,
        stats.splashRadius,
        baseDmg,
        padKey,
        null,
        def.bonusTag,
        def.bonusDamage,
      );
    } else {
      const extra =
        def.bonusTag && def.bonusDamage && target.tags.includes(def.bonusTag) ? def.bonusDamage : 0;
      dealDamageToUnit(arena, run, target, baseDmg + extra, padKey, null);
    }

    arena.tracers.push({
      id: arena.nextId++,
      x1: tx,
      y1: ty,
      x2: target.x,
      y2: target.y,
      color: def.tracerColor,
      ttl: 0.16,
      maxTtl: 0.16,
      splashRadius: stats.splashRadius,
    });
  }
}

/** Where the next wave arrives: ahead of the walker or from upper flanks, never behind it. */
function waveOrigin(arena: ArenaState, rng: ReturnType<typeof createRng>): Vec2 {
  const flankChance = Math.min(0.35, 0.1 + arena.scrollY / 1000);
  const front = arena.hq.y - arena.hq.halfH;
  if (rng.next() < flankChance) {
    const x = rng.next() < 0.5 ? 2.5 : arena.map.width - 2.5;
    const maxFlankY = Math.max(8, front - 10);
    return { x, y: 4 + rng.next() * (maxFlankY - 4) };
  }
  return rng.pick(arena.spawnPoints);
}

function stepThreatAndSpawner(arena: ArenaState, run: RunState, dt: number): void {
  arena.threat = arena.scrollY * THREAT_TUNING.perTile + arena.time * THREAT_TUNING.perSec;
  arena.threatTier =
    arena.threat >= THREAT_TUNING.redAt
      ? 'red'
      : arena.threat >= THREAT_TUNING.amberAt
        ? 'amber'
        : 'green';

  arena.spawnTimer -= dt;
  if (arena.spawnTimer > 0) return;

  const rng = nextRng(arena);
  const tierScale =
    arena.threatTier === 'red'
      ? 1.8 + (arena.threat - THREAT_TUNING.redAt) * 0.012
      : arena.threatTier === 'amber'
        ? 1.25
        : 0.85;
  const mandateScale = run.mandates.includes('forced_march') ? 1.25 : 1.0;
  const count = Math.min(14, Math.max(2, Math.round(2.2 * tierScale * mandateScale)));
  const origin = waveOrigin(arena, rng);

  for (let i = 0; i < count; i++) {
    const kind = pickEnemyKind(arena, rng);
    const jitterX = (rng.next() - 0.5) * 3.0;
    const jitterY = (rng.next() - 0.5) * 2.0;
    spawnEnemyUnit(arena, kind, { x: origin.x + jitterX, y: origin.y + jitterY });
  }

  const redFast = arena.threatTier === 'red' ? 0.58 : arena.threatTier === 'amber' ? 0.8 : 1.0;
  arena.spawnTimer = Math.max(2.2, (arena.threatTier === 'green' ? 9 : 7.8) * redFast);
}

/** The enemy mix by altitude band: Swarm first, then Psionic Elite joining in. */
function pickEnemyKind(arena: ArenaState, rng: ReturnType<typeof createRng>): EnemyUnitKind {
  const band = Math.floor(arena.scrollY / CLIMB.checkpointDistance);
  const r = rng.next();
  if (band >= 2 && r > 0.82) return 'prism';
  if (band >= 1 && r > 0.66) return 'blade';
  return r < 0.4 ? 'spitter' : 'runner';
}

/**
 * Walls and enemy buildings ahead, placed as new rows scroll in. A barricade
 * line sits across the hull's lane; nests sit in or beside the road.
 */
function placeObstacles(arena: ArenaState): void {
  if (arena.scrollRow < arena.nextObstacleRow) return;
  const rng = nextRng(arena);
  const band = Math.floor(arena.scrollY / CLIMB.checkpointDistance);
  const y = 1.0;

  if (rng.next() < 0.55) {
    // A barricade line across part of the lane, leaving a gap on one side.
    const segments = 2 + (rng.next() < 0.4 + band * 0.1 ? 1 : 0);
    const startX = arena.hq.x - 3.6 + rng.next() * 2.4;
    for (let i = 0; i < segments; i++) {
      spawnEnemyUnit(arena, 'barricade', { x: startX + i * 2.6, y });
    }
  } else {
    const inRoad = rng.next() < 0.35 + band * 0.05;
    const side = rng.next() < 0.5 ? -1 : 1;
    const rawX = inRoad ? arena.hq.x + side * 2.5 : arena.hq.x + side * 10.5;
    const x = Math.max(4.5, Math.min(arena.map.width - 4.5, rawX));
    spawnEnemyUnit(arena, 'nest', { x, y });
  }

  const gap = Math.max(10, 24 - band * 3);
  arena.nextObstacleRow = arena.scrollRow + gap + Math.floor(rng.next() * 8);
}

function stepStrikes(arena: ArenaState, run: RunState, dt: number): void {
  for (let i = arena.strikes.length - 1; i >= 0; i--) {
    const s = arena.strikes[i];
    if (!s) continue;
    s.elapsed += dt;
    if (!s.applied && s.elapsed >= s.impactDelay) {
      s.applied = true;
      const kills = applySplashDamage(
        arena,
        run,
        'player',
        s.x,
        s.y,
        s.radius,
        s.damage * broadcastDamageMul(arena),
        s.sourcePadKey,
        null,
      );
      // Spotters' Bounty: kills by strikes refund 2s of cooldown.
      if (kills > 0 && s.slotIndex !== null && run.edicts.includes('spotters_bounty')) {
        const ab = arena.abilities.find((a) => a.slotIndex === s.slotIndex);
        if (ab && ab.charges < ab.maxCharges) {
          ab.cdTimer = Math.max(0.05, ab.cdTimer - kills * 2.0);
        }
      }
    }
    if (s.elapsed >= s.duration) {
      arena.strikes.splice(i, 1);
    }
  }
}

function stepUnits(arena: ArenaState, run: RunState, dt: number): void {
  const trooperCount = arena.units.filter(
    (u) => u.side === 'player' && u.kind === 'trooper' && u.hp > 0,
  ).length;
  const turretCount =
    arena.hq.turrets.length +
    arena.units.filter((u) => u.side === 'player' && u.isStatic && u.hp > 0).length;
  const bMul = broadcastDamageMul(arena);

  for (const u of arena.units) {
    if (u.hp <= 0) continue;
    const def = UNIT_DEFS[u.kind];
    u.animTime += dt;
    u.attackCd = Math.max(0, u.attackCd - dt);

    // Psionic Elite rhythmic shields (up 5.5s, dropped 3.5s, then recharge).
    if (u.maxShield > 0) {
      const prev = u.shieldCycle;
      u.shieldCycle = (u.shieldCycle + dt) % PSIONIC_SHIELD_PERIOD;
      if (u.shieldCycle >= PSIONIC_SHIELD_UP_SEC) {
        u.shield = 0; // Shield drops during vulnerability window!
      } else if (prev >= PSIONIC_SHIELD_UP_SEC) {
        u.shield = u.maxShield; // Shield re-energizes on new cycle!
      }
    }

    if (u.side === 'player') {
      if (u.kind === 'harvester') {
        stepHarvesterUnit(arena, run, u, dt);
      } else {
        if (!u.isStatic) refreshEscortAnchor(arena, u);
        if (def.isHealer) {
          stepHealerUnit(arena, u, def.isHealer, dt);
        } else {
          stepPlayerCombatUnit(arena, run, u, trooperCount, turretCount, bMul, dt);
        }
      }
    } else {
      stepEnemyUnit(arena, run, u, dt);
    }
  }

  // Remove dead units
  for (let i = arena.units.length - 1; i >= 0; i--) {
    const u = arena.units[i];
    if (u && u.hp <= 0) {
      arena.units.splice(i, 1);
    }
  }
}

/** A squad member's anchor is its spread-out formation spot ahead of the hull (penal troopers hold where they are). */
function refreshEscortAnchor(arena: ArenaState, u: Unit): void {
  if (u.sourcePadSlot === null) return;
  u.anchor = escortFormationSpot(arena, u);
}

/** Fast, fragile Harvester loop: zip to Ore vein -> drill 10 Ore -> ferry back to HQ Walker. */
function stepHarvesterUnit(arena: ArenaState, run: RunState, u: Unit, dt: number): void {
  const def = UNIT_DEFS[u.kind];
  const hs = (u.harvester ??= {
    phase: 'to_ore',
    targetOreId: null,
    cargo: 0,
    mineTimer: 0,
  });

  if (hs.phase === 'to_ore') {
    let ore =
      hs.targetOreId != null
        ? (arena.derelicts.find((d) => d.id === hs.targetOreId && d.oreRemaining > 0.01) ?? null)
        : null;
    if (!ore || ore.y >= arena.map.height - 1) {
      ore = pickNextOreVein(arena, u.x, u.y, u.id);
      hs.targetOreId = ore?.id ?? null;
    }
    if (!ore) {
      hs.phase = 'returning';
      return;
    }
    if (dist(u.x, u.y, ore.x, ore.y) <= 1.8) {
      hs.phase = 'mining';
      hs.mineTimer = run.edicts.includes('salvage_rigs') ? 0.8 : 1.2;
      u.anim = 'attack';
      u.heading = Math.atan2(ore.y - u.y, ore.x - u.x);
      return;
    }
    moveUnitToward(arena.map, u, ore, def.speed * dt);
    return;
  }

  if (hs.phase === 'mining') {
    const ore =
      hs.targetOreId != null
        ? (arena.derelicts.find((d) => d.id === hs.targetOreId && d.oreRemaining > 0.01) ?? null)
        : null;
    if (!ore || dist(u.x, u.y, ore.x, ore.y) > 2.6) {
      hs.phase = hs.cargo > 0 ? 'returning' : 'to_ore';
      return;
    }
    u.anim = 'attack';
    u.heading = Math.atan2(ore.y - u.y, ore.x - u.x);
    hs.mineTimer -= dt;
    if (hs.mineTimer <= 0) {
      const load = Math.min(10, ore.oreRemaining);
      ore.oreRemaining -= load;
      if (ore.oreRemaining <= 0.01) {
        ore.oreRemaining = 0;
        ore.state = 'emptied';
      }
      hs.cargo += load;
      hs.phase = 'returning';
    }
    return;
  }

  // Returning to HQ Walker prow to deposit Ore
  const dropPt = nearestHqHullPoint(arena.hq, u.x, u.y);
  if (dist(u.x, u.y, dropPt.x, dropPt.y) <= 1.7) {
    if (hs.cargo > 0) {
      const oreMul = run.mandates.includes('forced_march') ? 1.5 : 1.0;
      const gained = hs.cargo * oreMul;
      arena.totalOreSalvaged += gained;
      run.totalOreSalvaged += gained;
      run.bankOre += gained;
      hs.cargo = 0;
    }
    const next = pickNextOreVein(arena, u.x, u.y, u.id);
    if (next) {
      hs.targetOreId = next.id;
      hs.phase = 'to_ore';
    } else {
      // Dock cleanly back into the walker (not a death)
      u.hp = 0;
    }
    return;
  }
  moveUnitToward(arena.map, u, dropPt, def.speed * dt);
}

function stepHealerUnit(arena: ArenaState, u: Unit, mode: 'bio' | 'mech', dt: number): void {
  const def = UNIT_DEFS[u.kind];
  if (followMoveOrder(arena, u, dt)) return;

  let bestAlly: Unit | null = null;
  let bestRatio = 0.99;
  for (const ally of arena.units) {
    if (ally.side !== 'player' || ally.hp <= 0 || ally.id === u.id) continue;
    if (!ally.tags.includes(mode)) continue;
    const ratio = ally.hp / ally.maxHp;
    if (ratio < bestRatio && dist(u.x, u.y, ally.x, ally.y) <= 14) {
      bestRatio = ratio;
      bestAlly = ally;
    }
  }

  if (bestAlly) {
    const d = dist(u.x, u.y, bestAlly.x, bestAlly.y);
    if (d <= def.range) {
      u.anim = 'attack';
      u.heading = Math.atan2(bestAlly.y - u.y, bestAlly.x - u.x);
      if (u.attackCd <= 0) {
        u.attackCd = def.attackCooldown;
        bestAlly.hp = Math.min(bestAlly.maxHp, bestAlly.hp + def.damage);
        arena.tracers.push({
          id: arena.nextId++,
          x1: u.x,
          y1: u.y,
          x2: bestAlly.x,
          y2: bestAlly.y,
          color: def.tracerColor,
          ttl: 0.2,
          maxTtl: 0.2,
          splashRadius: 0,
        });
      }
    } else {
      moveUnitToward(arena.map, u, bestAlly, def.speed * dt);
    }
    return;
  }

  // A Drone can also repair the HQ Walker's hull, up to its squad's cap between checkpoints.
  const squad = arena.squads.find((q) => q.slotIndex === u.sourcePadSlot);
  if (mode === 'mech' && squad && arena.hq.hp < arena.hq.maxHp && squad.healUsed < squad.healCap) {
    const d = dist(u.x, u.y, arena.hq.x, arena.hq.y);
    if (d <= def.range + arena.hq.radius) {
      u.anim = 'attack';
      u.heading = Math.atan2(arena.hq.y - u.y, arena.hq.x - u.x);
      if (u.attackCd <= 0) {
        u.attackCd = def.attackCooldown;
        const heal = Math.min(
          def.damage,
          squad.healCap - squad.healUsed,
          arena.hq.maxHp - arena.hq.hp,
        );
        if (heal > 0) {
          squad.healUsed += heal;
          arena.hq.hp += heal;
          arena.tracers.push({
            id: arena.nextId++,
            x1: u.x,
            y1: u.y,
            x2: arena.hq.x,
            y2: arena.hq.y,
            color: def.tracerColor,
            ttl: 0.2,
            maxTtl: 0.2,
            splashRadius: 0,
          });
        }
      }
      return;
    }
    moveUnitToward(arena.map, u, arena.hq, def.speed * dt);
    return;
  }

  // Otherwise hold the formation spot.
  if (dist(u.x, u.y, u.anchor.x, u.anchor.y) > 0.5) {
    moveUnitToward(arena.map, u, u.anchor, def.speed * dt);
  } else {
    u.anim = 'idle';
  }
}

/**
 * Carry out a move order: walk to the point, then hold there for a while.
 * Returns true while the order still governs movement (attacks in range still happen).
 */
function followMoveOrder(arena: ArenaState, u: Unit, dt: number): boolean {
  const order = u.order;
  if (!order) return false;
  if (dist(u.x, u.y, order.x, order.y) > 1.0) {
    moveUnitToward(arena.map, u, order, UNIT_DEFS[u.kind].speed * dt);
    return true;
  }
  order.holdLeft -= dt;
  const claimedHere = arena.derelicts.some(
    (d) => d.state === 'collecting' && dist(d.x, d.y, order.x, order.y) <= DERELICT_CAPTURE_RADIUS,
  );
  if (order.holdLeft <= 0 || claimedHere) {
    u.order = null;
    return false;
  }
  u.anim = 'idle';
  return true;
}

function attackUnit(
  arena: ArenaState,
  run: RunState,
  u: Unit,
  target: Unit,
  trooperCount: number,
  turretCount: number,
  bMul: number,
): void {
  const def = UNIT_DEFS[u.kind];
  u.anim = 'attack';
  u.heading = Math.atan2(target.y - u.y, target.x - u.x);
  if (u.attackCd > 0) return;
  u.attackCd = def.attackCooldown;
  let dmgMul = u.baseDmgMul * bMul * (1 + u.rank * 0.1);
  if (u.kind === 'trooper' && run.edicts.includes('strength_in_numbers')) {
    dmgMul *= 1 + Math.max(0, trooperCount - 1) * 0.05;
  }
  if (u.isStatic && run.edicts.includes('interlocking_fire')) {
    dmgMul *= 1 + turretCount * 0.15;
  }
  const dmg = def.damage * dmgMul;

  if (def.splashRadius > 0) {
    applySplashDamage(
      arena,
      run,
      'player',
      target.x,
      target.y,
      def.splashRadius,
      dmg,
      u.sourcePadKey,
      u,
      def.bonusTag,
      def.bonusDamage,
    );
  } else {
    const extra =
      def.bonusTag && def.bonusDamage && target.tags.includes(def.bonusTag) ? def.bonusDamage : 0;
    dealDamageToUnit(arena, run, target, dmg + extra, u.sourcePadKey, u);
  }

  arena.tracers.push({
    id: arena.nextId++,
    x1: u.x,
    y1: u.y,
    x2: target.x,
    y2: target.y,
    color: def.tracerColor,
    ttl: 0.14,
    maxTtl: 0.14,
    splashRadius: def.splashRadius,
  });
}

function inRangeOf(u: Unit, target: Unit): boolean {
  return (
    dist(u.x, u.y, target.x, target.y) <= UNIT_DEFS[u.kind].range + UNIT_DEFS[target.kind].radius
  );
}

function stepPlayerCombatUnit(
  arena: ArenaState,
  run: RunState,
  u: Unit,
  trooperCount: number,
  turretCount: number,
  bMul: number,
  dt: number,
): void {
  const def = UNIT_DEFS[u.kind];

  // Nearest enemy in weapon range (statics only shoot what's in range).
  let inRange: Unit | null = null;
  let inRangeDist = Infinity;
  for (const e of arena.units) {
    if (e.side !== 'enemy' || e.hp <= 0 || !inRangeOf(u, e)) continue;
    const d = dist(u.x, u.y, e.x, e.y);
    if (d < inRangeDist) {
      inRangeDist = d;
      inRange = e;
    }
  }

  // 1. A move order: walk there (firing on the move if an enemy is in range) and hold.
  if (u.order) {
    const moving = dist(u.x, u.y, u.order.x, u.order.y) > 1.0;
    if (moving) {
      if (inRange && u.attackCd <= 0) {
        attackUnit(arena, run, u, inRange, trooperCount, turretCount, bMul);
      }
      if (followMoveOrder(arena, u, dt)) return;
    } else {
      if (inRange) {
        attackUnit(arena, run, u, inRange, trooperCount, turretCount, bMul);
        u.order.holdLeft -= dt;
        const claimedHere = arena.derelicts.some(
          (d) =>
            d.state === 'collecting' &&
            u.order !== null &&
            dist(d.x, d.y, u.order.x, u.order.y) <= DERELICT_CAPTURE_RADIUS,
        );
        if (u.order.holdLeft <= 0 || claimedHere) u.order = null;
        return;
      }
      if (followMoveOrder(arena, u, dt)) return;
    }
  }

  if (u.isStatic) {
    if (inRange) attackUnit(arena, run, u, inRange, trooperCount, turretCount, bMul);
    else u.anim = 'idle';
    return;
  }

  // 2. Escort: engage enemies near the formation spot or attacking the hull, else hold the
  //    formation spot.
  const nearAnchor = (e: Unit): boolean => {
    if (dist(u.anchor.x, u.anchor.y, e.x, e.y) <= CLIMB.escortLeash) return true;
    const hull = nearestHqHullPoint(arena.hq, e.x, e.y);
    return dist(hull.x, hull.y, e.x, e.y) <= 3;
  };
  let target: Unit | null = null;
  let bestDist = Infinity;
  for (const e of arena.units) {
    if (e.side !== 'enemy' || e.hp <= 0 || !nearAnchor(e)) continue;
    const d = dist(u.x, u.y, e.x, e.y);
    if (d < bestDist) {
      bestDist = d;
      target = e;
    }
  }

  if (target) {
    if (inRangeOf(u, target)) {
      attackUnit(arena, run, u, target, trooperCount, turretCount, bMul);
    } else if (inRange) {
      attackUnit(arena, run, u, inRange, trooperCount, turretCount, bMul);
    } else {
      moveUnitToward(arena.map, u, target, def.speed * dt);
    }
    return;
  }
  if (inRange) {
    attackUnit(arena, run, u, inRange, trooperCount, turretCount, bMul);
    return;
  }
  if (dist(u.x, u.y, u.anchor.x, u.anchor.y) > 0.5) {
    moveUnitToward(arena.map, u, u.anchor, def.speed * dt);
  } else {
    u.anim = 'idle';
  }
}

function stepEnemyUnit(arena: ArenaState, run: RunState, u: Unit, dt: number): void {
  const def = UNIT_DEFS[u.kind];

  if (u.isStatic) {
    // A nest spawns Runners while it's on screen; a barricade just stands in the way.
    if (u.kind === 'nest' && u.y > 0 && u.y < arena.map.height && u.attackCd <= 0) {
      u.attackCd = def.attackCooldown;
      const front = arena.hq.y - arena.hq.halfH;
      spawnEnemyUnit(arena, 'runner', { x: u.x, y: Math.min(u.y + 1.6, front - 0.5) });
    }
    return;
  }

  // Ore vein guards hold around their vein until it is emptied or scrolls close to the walker.
  let guardVein: Derelict | null = null;
  if (u.guardOreId != null) {
    const v = arena.derelicts.find((d) => d.id === u.guardOreId);
    if (v && v.oreRemaining > 0.01 && v.y < arena.hq.y - arena.hq.halfH - 4.0) {
      guardVein = v;
    } else {
      u.guardOreId = null;
    }
  }

  // Pick closest player unit within aggro range, or HQ Walker.
  let targetUnit: Unit | null = null;
  let bestDist = guardVein ? 8.5 : 7.5;
  for (const p of arena.units) {
    if (p.side !== 'player' || p.hp <= 0) continue;
    if (guardVein && dist(guardVein.x, guardVein.y, p.x, p.y) > 8.5) continue;
    const d = dist(u.x, u.y, p.x, p.y);
    if (d < bestDist) {
      bestDist = d;
      targetUnit = p;
    }
  }

  // Also check for nearby claimed capture spots (their collectors can be destroyed).
  let targetCollector: Derelict | null = null;
  let bestCollectorDist = 6.5;
  for (const d of arena.derelicts) {
    if (d.state !== 'collecting' || d.collectorHp <= 0) continue;
    const dd = dist(u.x, u.y, d.x, d.y);
    if (dd < bestCollectorDist) {
      bestCollectorDist = dd;
      targetCollector = d;
    }
  }

  const hullPt = nearestHqHullPoint(arena.hq, u.x, u.y);
  const hqDist = dist(u.x, u.y, hullPt.x, hullPt.y);
  const hitUnit = targetUnit && bestDist <= def.range + UNIT_DEFS[targetUnit.kind].radius;
  const hitCollector = targetCollector && bestCollectorDist <= def.range + 0.9;
  const hitHq = hqDist <= def.range;

  if (hitUnit && targetUnit) {
    u.anim = 'attack';
    u.heading = Math.atan2(targetUnit.y - u.y, targetUnit.x - u.x);
    if (u.attackCd <= 0) {
      u.attackCd = def.attackCooldown;
      const dmg = def.damage * u.baseDmgMul;
      const extra =
        def.bonusTag && def.bonusDamage && targetUnit.tags.includes(def.bonusTag)
          ? def.bonusDamage
          : 0;
      dealDamageToUnit(arena, run, targetUnit, dmg + extra, null, null);
      arena.tracers.push({
        id: arena.nextId++,
        x1: u.x,
        y1: u.y,
        x2: targetUnit.x,
        y2: targetUnit.y,
        color: def.tracerColor,
        ttl: 0.14,
        maxTtl: 0.14,
        splashRadius: 0,
      });
    }
    return;
  }

  if (hitCollector && targetCollector) {
    u.anim = 'attack';
    u.heading = Math.atan2(targetCollector.y - u.y, targetCollector.x - u.x);
    if (u.attackCd <= 0) {
      u.attackCd = def.attackCooldown;
      const dmg = def.damage * u.baseDmgMul;
      targetCollector.collectorHp = Math.max(0, targetCollector.collectorHp - dmg);
      arena.tracers.push({
        id: arena.nextId++,
        x1: u.x,
        y1: u.y,
        x2: targetCollector.x,
        y2: targetCollector.y,
        color: def.tracerColor,
        ttl: 0.16,
        maxTtl: 0.16,
        splashRadius: 0,
      });
      if (targetCollector.collectorHp <= 0) {
        arena.deaths.push({
          id: arena.nextId++,
          spriteId: 'extractor',
          side: 'player',
          x: targetCollector.x,
          y: targetCollector.y,
          elapsed: 0,
          duration: 0.65,
        });
        targetCollector.state = 'neutral';
        targetCollector.captureProgress = 0;
      }
    }
    return;
  }

  if (hitHq) {
    u.anim = 'attack';
    u.heading = Math.atan2(hullPt.y - u.y, hullPt.x - u.x);
    if (u.attackCd <= 0) {
      u.attackCd = def.attackCooldown;
      const dmg = def.damage * u.baseDmgMul;
      arena.hq.hp = Math.max(0, arena.hq.hp - dmg);
      arena.tracers.push({
        id: arena.nextId++,
        x1: u.x,
        y1: u.y,
        x2: hullPt.x,
        y2: hullPt.y,
        color: def.tracerColor,
        ttl: 0.16,
        maxTtl: 0.16,
        splashRadius: 0,
      });
    }
    return;
  }

  const goal =
    targetUnit ?? targetCollector ?? (guardVein ? { x: guardVein.x, y: guardVein.y } : hullPt);
  if (guardVein && !targetUnit && dist(u.x, u.y, guardVein.x, guardVein.y) <= 2.2) {
    u.anim = 'idle';
    return;
  }
  moveUnitToward(arena.map, u, goal, def.speed * dt);
  // Enemies can never walk past the walker's front edge or end up behind it.
  const maxEnemyY = arena.hq.y - arena.hq.halfH - def.radius * 0.5;
  if (u.y > maxEnemyY) u.y = maxEnemyY;
}

function moveUnitToward(map: GameMap, u: Unit, goal: Vec2, stepDist: number): void {
  if (u.isAir) {
    const dx = goal.x - u.x;
    const dy = goal.y - u.y;
    const len = Math.hypot(dx, dy);
    if (len > 1e-4) {
      const s = Math.min(len, stepDist);
      u.x += (dx / len) * s;
      u.y += (dy / len) * s;
      u.heading = Math.atan2(dy, dx);
      u.anim = 'walk';
    }
    return;
  }
  const wp = findNextWaypoint(map, u, goal);
  if (!wp) {
    u.anim = 'idle';
    return;
  }
  const prevX = u.x;
  const prevY = u.y;
  const moved = stepToward(map, u, wp, stepDist);
  if (moved) {
    u.heading = Math.atan2(u.y - prevY, u.x - prevX);
    u.anim = 'walk';
  } else {
    u.anim = 'idle';
  }
}

function stepEffects(arena: ArenaState, dt: number): void {
  for (let i = arena.tracers.length - 1; i >= 0; i--) {
    const t = arena.tracers[i];
    if (!t) continue;
    t.ttl -= dt;
    if (t.ttl <= 0) arena.tracers.splice(i, 1);
  }
  for (let i = arena.dropPods.length - 1; i >= 0; i--) {
    const p = arena.dropPods[i];
    if (!p) continue;
    p.elapsed += dt;
    if (p.elapsed >= p.duration) arena.dropPods.splice(i, 1);
  }
  for (let i = arena.deaths.length - 1; i >= 0; i--) {
    const d = arena.deaths[i];
    if (!d) continue;
    d.elapsed += dt;
    if (d.elapsed >= d.duration) arena.deaths.splice(i, 1);
  }
}

function scrollMapDownOneRow(arena: ArenaState): void {
  const { width, height, tiles } = arena.map;
  // Shift all existing rows down by 1 (bottom row scrolls off screen).
  for (let y = height - 1; y >= 1; y--) {
    const dst = y * width;
    const src = (y - 1) * width;
    for (let x = 0; x < width; x++) {
      tiles[dst + x] = tiles[src + x] ?? 'grass';
    }
  }
  // Generate a clean top row with occasional scenic rock/water ridges on the far flanks
  // while keeping the central crawler highway (x = 5..26) clear and walkable.
  const row = arena.scrollRow;
  const waveL = Math.sin(row * 0.23) > 0.35;
  const waveR = Math.cos(row * 0.19 + 1.2) > 0.35;
  for (let x = 0; x < width; x++) {
    if (x <= 1 && waveL) tiles[x] = 'water';
    else if (x <= 3 && waveL) tiles[x] = 'rock';
    else if (x >= width - 2 && waveR) tiles[x] = 'water';
    else if (x >= width - 4 && waveR) tiles[x] = 'rock';
    else tiles[x] = 'grass';
  }
}

/**
 * Whether any living enemy, wall or building has reached the blocking zone ahead
 * of the HQ Walker. Any enemy anywhere across the map stops the walker so no
 * enemy is ever scrolled past or left behind it.
 */
export function isBlocked(arena: ArenaState): boolean {
  const front = arena.hq.y - arena.hq.halfH;
  for (const u of arena.units) {
    if (u.side !== 'enemy' || u.hp <= 0) continue;
    const r = UNIT_DEFS[u.kind].radius;
    if (u.y >= front - CLIMB.blockBand - r) return true;
  }
  return false;
}

function stepContinuousCrawl(arena: ArenaState, run: RunState, dt: number): void {
  arena.blocked = isBlocked(arena);
  if (arena.blocked) {
    arena.timeStalled += dt;
    return;
  }
  const dy = arena.crawlSpeed * dt;
  if (dy <= 0) return;
  arena.scrollY += dy;
  arena.scrollTileAccum += dy;
  run.bankOre += dy * CLIMB.orePerTile * (run.mandates.includes('forced_march') ? 1.3 : 1);

  while (arena.scrollTileAccum >= 1) {
    arena.scrollTileAccum -= 1;
    arena.scrollRow += 1;
    scrollMapDownOneRow(arena);
    placeObstacles(arena);
  }

  const bottomCutoff = arena.map.height + 2.5;

  // Scroll capture spots downward; they're left behind once they pass off-screen.
  for (let i = arena.derelicts.length - 1; i >= 0; i--) {
    const d = arena.derelicts[i];
    if (!d) continue;
    d.y += dy;
    if (d.y > bottomCutoff) {
      arena.derelicts.splice(i, 1);
    }
  }

  // Fresh guarded Ore veins ahead, alternating sides of the road.
  let minDerelictY = Infinity;
  for (const d of arena.derelicts) {
    if (d.y < minDerelictY) minDerelictY = d.y;
  }
  if (minDerelictY > 3 + CLIMB.spotSpacing && arena.derelicts.length < 5) {
    const rng = nextRng(arena);
    const laneX = arena.scrollRow % 2 === 0 ? 7 + rng.next() * 6 : 19 + rng.next() * 6;
    const band = Math.floor(arena.scrollY / CLIMB.checkpointDistance);
    const guardCount = band >= 2 ? 3 : 2;
    spawnOreVein(arena, nearestWalkable(arena.map, laneX, 3.0), guardCount);
    arena.derelicts.sort((a, b) => b.y - a.y);
  }

  // Scroll units downward; static defenses (Bunker Turrets) get left behind off the bottom!
  for (let i = arena.units.length - 1; i >= 0; i--) {
    const u = arena.units[i];
    if (!u) continue;
    u.y += dy;
    u.anchor = { x: u.anchor.x, y: u.anchor.y + dy };
    if (u.order) {
      u.order = { ...u.order, y: u.order.y + dy };
    }

    if (u.isStatic && u.side === 'player' && u.y > bottomCutoff) {
      if (run.edicts.includes('salvage_scuttling')) {
        applySplashDamage(
          arena,
          run,
          'player',
          u.x,
          arena.map.height - 1,
          3.4,
          85,
          u.sourcePadKey,
          null,
        );
      }
      arena.units.splice(i, 1);
      continue;
    }
    if (u.side === 'enemy' && u.y > bottomCutoff) {
      arena.units.splice(i, 1);
      continue;
    }
    // Keep living mobile friendly units on-screen with the crawler.
    if (u.side === 'player' && !u.isStatic && u.y > arena.map.height - 1.2) {
      u.y = arena.map.height - 1.2;
    }
  }

  // Scroll transient VFX with the ground
  for (const t of arena.tracers) {
    t.y1 += dy;
    t.y2 += dy;
  }
  for (const s of arena.strikes) {
    if (s.kind !== 'repair_pod') {
      s.y += dy;
    }
  }
  for (const p of arena.dropPods) {
    p.y += dy;
  }
  for (const d of arena.deaths) {
    d.y += dy;
  }
}

/** Survivors rank up at a checkpoint: +1 rank (each worth +10% damage) and full health. */
function rankUpSurvivors(arena: ArenaState): void {
  for (const u of arena.units) {
    if (u.side !== 'player' || u.hp <= 0 || u.isStatic || u.sourcePadSlot === null) continue;
    u.rank += 1;
    u.hp = u.maxHp;
  }
}

export function stepArena(arena: ArenaState, run: RunState, dt: number): void {
  if (arena.paused || arena.outcome !== 'playing') return;
  const clampedDt = Math.min(0.1, Math.max(0, dt));
  arena.time += clampedDt;
  arena.hq.animTime += clampedDt;
  if (arena.hq.walkInProgress < 1) {
    arena.hq.walkInProgress = Math.min(1, arena.hq.walkInProgress + clampedDt / HQ_WALK_IN_SEC);
  }
  for (const bay of arena.hq.deckBays) {
    if (bay.fireFlash > 0) bay.fireFlash = Math.max(0, bay.fireFlash - clampedDt);
  }

  stepContinuousCrawl(arena, run, clampedDt);

  if (arena.victoryBroadcastTimer > 0) {
    arena.victoryBroadcastTimer -= clampedDt;
    if (arena.victoryBroadcastTimer <= 0) {
      arena.victoryBroadcastTimer = 0;
      arena.victoryBroadcastStacks = 0;
    }
  }

  stepAbilityRecharges(arena, run, clampedDt);
  stepSquads(arena, run, clampedDt);
  stepThreatAndSpawner(arena, run, clampedDt);
  stepDerelicts(arena, run, clampedDt);
  stepOre(arena, run, clampedDt);
  stepHqWeapons(arena, run, clampedDt);
  stepStrikes(arena, run, clampedDt);
  stepUnits(arena, run, clampedDt);
  stepEffects(arena, clampedDt);
  syncActiveCounts(arena);

  if (arena.hq.hp <= 0) {
    arena.hq.hp = 0;
    arena.outcome = 'destroyed';
  } else if (arena.scrollY >= arena.nextCheckpointAt) {
    rankUpSurvivors(arena);
    arena.outcome = 'checkpoint';
  }
}
