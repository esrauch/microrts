/**
 * Pure headless HQ Walker arena simulation.
 * Zero Canvas, DOM, or rendering imports.
 */
import { buildArenaLayout } from './arenas';
import { DAY_NIGHT_TUNING, MAGMA_TUNING, THREAT_TUNING, UNIT_DEFS } from './defs';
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
import { crawlSpeedMultiplier, currentNode, getModContext, type RunState } from './run';
import type {
  AbilitySlotState,
  ArenaCommand,
  ArenaState,
  DeckBayState,
  Derelict,
  EnemyUnitKind,
  HqWalkerState,
  PlayerUnitKind,
  Unit,
  Vec2,
  WeaponTurretState,
} from './types';

const DERELICT_CAPTURE_RADIUS = 4.4;
const COLLECTOR_BUILD_SEC = 2.0;
const COLLECTOR_MAX_HP = 180;
const BASE_SALVAGE_ORE_PER_SEC = 6.0;
const DEFAULT_CRAWL_SPEED = 1.05;
const LAST_STAND_SURVIVE_SEC = 55;
const HQ_HALF_W = 6.8;
const HQ_HALF_H = 3.1;
const HQ_RADIUS = 4.2;
const HQ_WALK_IN_SEC = 1.4;
const PSIONIC_SHIELD_PERIOD = 9.0;
const PSIONIC_SHIELD_UP_SEC = 5.5;

/** Inline Weapon Pad hardpoint offsets on the colossal HQ Walker's forward shoulders. */
export const HQ_WEAPON_OFFSETS: readonly (readonly [number, number])[] = [
  [-4.2, -2.35],
  [4.2, -2.35],
  [0, -2.85],
];

/** Inline General Pad deck bay offsets across the colossal HQ Walker's mid-deck. */
export const HQ_GENERAL_OFFSETS: readonly (readonly [number, number])[] = [
  [-4.05, 0.35],
  [-1.35, 0.35],
  [1.35, 0.35],
  [4.05, 0.35],
  [0, 2.05],
];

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
  const spreadX = -5.5 + (idx % 5) * 2.75;
  const frontY = arena.hq.y - arena.hq.halfH - 2.4 - (idx % 2) * 1.1;
  return nearestWalkable(arena.map, arena.hq.x + spreadX, frontY);
}

export function createArenaState(run: RunState): ArenaState {
  const node = currentNode(run);
  const layout = buildArenaLayout(node.gimmick, run.seed + run.arenasCleared * 31);
  const ctx = getModContext(run);

  const turrets: WeaponTurretState[] = [];
  for (let i = 0; i < run.weaponPads.length; i++) {
    const pad = run.weaponPads[i];
    if (!pad) continue;
    const stats = computeWeaponStats(pad, ctx);
    const offset = HQ_WEAPON_OFFSETS[i % HQ_WEAPON_OFFSETS.length] ?? [0, -2.35];
    turrets.push({
      slotIndex: i,
      padId: pad.id,
      offsetX: offset[0],
      offsetY: offset[1],
      heading: -Math.PI / 2,
      attackCd: WEAPON_PAD_DEFS[pad.id].manual ? 0 : 0.25,
      maxCd: stats.cooldown,
      animTime: 0,
    });
  }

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

  const abilities: AbilitySlotState[] = [];
  for (let i = 0; i < run.generalPads.length; i++) {
    const pad = run.generalPads[i];
    if (!pad) continue;
    const def = GENERAL_PAD_DEFS[pad.id];
    const stats = computeGeneralStats(pad, ctx);
    abilities.push({
      slotIndex: i,
      padId: pad.id,
      charges: 1, // Start with 1 charge ready on every mounted bar ability.
      maxCharges: stats.maxCharges,
      cdTimer: stats.cooldown * 0.5,
      cooldown: stats.cooldown,
      activeCap: stats.activeCap,
      activeCount: 0,
      arenaHealUsed: 0,
      arenaHealCap: def.arenaHealCap,
    });
  }

  let nextId = 1;
  // Sort capture spots bottom-to-top (descending y) so advancing units claim them in sequence.
  const sortedSeeds = [...layout.derelicts].sort((a, b) => b.y - a.y);
  const derelicts: Derelict[] = sortedSeeds.map((d) => ({
    id: nextId++,
    x: d.x,
    y: d.y,
    oreTotal: d.oreTotal,
    oreRemaining: d.oreTotal,
    nearHq: d.nearHq,
    state: 'neutral',
    captureProgress: 0,
    buildProgress: 0,
    collectorHp: 0,
    collectorMaxHp: COLLECTOR_MAX_HP,
    animTime: 0,
  }));

  const bossProfile = node.kind === 'boss' ? run.route.boss : null;

  const arena: ArenaState = {
    map: layout.map,
    node,
    gimmick: node.gimmick,
    bossProfile,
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
      turrets,
      deckBays,
    },
    spawnPoints: layout.spawnPoints,
    abilities,
    derelicts,
    units: [],
    tracers: [],
    strikes: [],
    dropPods: [],
    deaths: [],
    hazards: [],
    dayNight:
      node.gimmick === 'day-night'
        ? {
            phase: 'day',
            phaseTimeLeft: DAY_NIGHT_TUNING.dayDuration,
            cycle: 1,
            warning: false,
          }
        : null,
    magma:
      layout.magmaBasin !== null
        ? {
            basin: layout.magmaBasin,
            phase: 'calm',
            phaseTimeLeft: MAGMA_TUNING.calmSec,
            tickTimer: 0,
          }
        : null,
    distanceTarget:
      node.gimmick === 'last-stand' || node.gimmick === 'boss' ? 0 : node.distanceTarget,
    surviveTargetSec: node.gimmick === 'last-stand' ? LAST_STAND_SURVIVE_SEC : 0,
    bankOreEarned: 0,
    totalOreSalvaged: 0,
    threat: node.kind === 'elite' ? 30 : 0,
    threatTier: 'green',
    crawlSpeed:
      node.gimmick === 'last-stand' || node.gimmick === 'boss'
        ? 0
        : DEFAULT_CRAWL_SPEED * crawlSpeedMultiplier(run),
    scrollY: 0,
    scrollTileAccum: 0,
    scrollRow: 0,
    time: 0,
    paused: false,
    outcome: 'playing',
    nextId,
    rngState: (run.seed * 2654435761 + run.arenasCleared * 97 + 17) >>> 0 || 1,
    spawnTimer: 2.5,
    bossHazardTimer: 6.5,
    bossId: null,
    kills: 0,
    killsByPad: {},
    friendlyDeaths: 0,
    victoryBroadcastKills: 0,
    victoryBroadcastStacks: 0,
    victoryBroadcastTimer: 0,
    penalTimer: 12.0,
  };

  // Spawn Act Boss at the north edge on Boss arenas.
  if (bossProfile) {
    const bossPos = nearestWalkable(arena.map, arena.map.width / 2, 7.5);
    const bossShield = bossProfile.twist === 'damage_cap' ? 240 : 0;
    const boss: Unit = {
      id: arena.nextId++,
      side: 'enemy',
      kind: 'brood_tyrant',
      isBoss: true,
      isStatic: false,
      isAir: false,
      sourcePadSlot: null,
      sourcePadKey: null,
      penal: false,
      tags: UNIT_DEFS.brood_tyrant.tags,
      x: bossPos.x,
      y: bossPos.y,
      hp: bossProfile.hp,
      maxHp: bossProfile.hp,
      shield: bossShield,
      maxShield: bossShield,
      shieldCycle: 0,
      heading: Math.PI / 2,
      anim: 'walk',
      animTime: 0,
      attackCd: 1.0,
      anchor: { x: arena.hq.x, y: arena.hq.y },
      boundDerelictId: null,
      kills: 0,
      rank: 0,
      baseDmgMul: 1 + (run.act - 1) * 0.25,
    };
    arena.units.push(boss);
    arena.bossId = boss.id;
  }

  return arena;
}

function recordPadKill(arena: ArenaState, key: string | null): void {
  if (!key) return;
  arena.killsByPad[key] = (arena.killsByPad[key] ?? 0) + 1;
}

function broadcastDamageMul(arena: ArenaState): number {
  return 1 + arena.victoryBroadcastStacks * 0.2;
}

/**
 * Sequential upward march goal for player combat squads:
 * 1. First uncaptured node in bottom-to-top order (`neutral` or `capturing`).
 * 2. Once all nodes are captured, hold at the topmost node (`min y`).
 */
export function upwardMarchGoal(arena: ArenaState): Vec2 {
  for (const d of arena.derelicts) {
    if (d.state === 'neutral' || d.state === 'capturing') {
      return { x: d.x, y: d.y };
    }
  }
  const topmost = arena.derelicts[arena.derelicts.length - 1];
  if (topmost) return { x: topmost.x, y: topmost.y };
  return { x: arena.hq.x, y: Math.max(6, arena.hq.y - 12) };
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
    isBoss: false,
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
    anchor: def.isStatic ? { x: pos.x, y: pos.y } : upwardMarchGoal(arena),
    boundDerelictId: null,
    kills: 0,
    rank: 0,
    baseDmgMul: opts.dmgMul * aceMul,
  };
  arena.units.push(unit);
  return unit;
}

function spawnEnemyUnit(arena: ArenaState, run: RunState, kind: EnemyUnitKind, pos: Vec2): Unit {
  const def = UNIT_DEFS[kind];
  const actScale = 1 + (run.act - 1) * 0.22;
  const redScale =
    arena.threat > THREAT_TUNING.redAt ? 1 + (arena.threat - THREAT_TUNING.redAt) * 0.012 : 1;
  const maxHp = Math.round(def.hp * actScale * redScale);
  const maxShield = Math.round(def.shield * actScale);
  const safe = nearestWalkable(arena.map, pos.x, pos.y);

  const unit: Unit = {
    id: arena.nextId++,
    side: 'enemy',
    kind,
    isBoss: false,
    isStatic: false,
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
    anim: 'walk',
    animTime: 0,
    attackCd: 0.3,
    anchor: { x: arena.hq.x, y: arena.hq.y },
    boundDerelictId: null,
    kills: 0,
    rank: 0,
    baseDmgMul: actScale * redScale,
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

export function issueArenaCommand(arena: ArenaState, run: RunState, cmd: ArenaCommand): boolean {
  if (cmd.type === 'togglePause') {
    arena.paused = !arena.paused;
    return true;
  }
  if (arena.outcome !== 'playing') return false;

  if (cmd.type === 'fireManualWeapon') {
    const ctx = getModContext(run);
    const bMul = broadcastDamageMul(arena);
    const tx = Math.max(0.5, Math.min(arena.map.width - 0.5, cmd.x));
    const ty = Math.max(0.5, Math.min(arena.map.height - 0.5, cmd.y));

    for (const turret of arena.hq.turrets) {
      const pad = run.weaponPads[turret.slotIndex];
      if (!pad) continue;
      const def = WEAPON_PAD_DEFS[pad.id];
      if (!def.manual || turret.attackCd > 0) continue;

      const stats = computeWeaponStats(pad, ctx);
      const sx = arena.hq.x + turret.offsetX;
      const sy = arena.hq.y + turret.offsetY;
      turret.heading = Math.atan2(ty - sy, tx - sx);
      turret.attackCd = stats.cooldown;
      turret.maxCd = stats.cooldown;

      const dmg = stats.damage * bMul;
      const padKey = `w:${pad.id}`;
      applySplashDamage(
        arena,
        run,
        'player',
        tx,
        ty,
        Math.max(1.2, stats.splashRadius),
        dmg,
        padKey,
        null,
        def.bonusTag,
        def.bonusDamage,
      );

      arena.tracers.push({
        id: arena.nextId++,
        x1: sx,
        y1: sy,
        x2: tx,
        y2: ty,
        color: def.tracerColor,
        ttl: 0.22,
        maxTtl: 0.22,
        splashRadius: Math.max(1.2, stats.splashRadius),
      });
      return true;
    }
    return false;
  }

  if (cmd.type === 'buildCollector') {
    const d = arena.derelicts.find((n) => n.id === cmd.derelictId);
    if (!d || d.state !== 'captured') return false;
    d.state = 'building';
    d.buildProgress = 0;
    d.collectorHp = Math.round(d.collectorMaxHp * 0.4);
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

    if (def.category === 'utility' && pad.id === 'repair_pod') {
      const remainingCap = Math.max(0, ab.arenaHealCap - ab.arenaHealUsed);
      const missingHull = Math.max(0, arena.hq.maxHp - arena.hq.hp);
      const heal = Math.min(stats.power, remainingCap, missingHull);
      if (heal <= 0) return false;
      ab.charges -= 1;
      ab.arenaHealUsed += heal;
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

    // Unit release (from HQ Walker bay) or targeted Drop Pod (air / static defense)
    syncActiveCounts(arena);
    const room = stats.activeCap - ab.activeCount;
    if (room <= 0) return false;

    const toSpawn = Math.min(stats.squadSize, room);
    ab.charges -= 1;
    if (bay) bay.fireFlash = 0.55;

    let spawnCenter: Vec2;
    if (def.targeted) {
      spawnCenter = def.tags.includes('air')
        ? { x: tx, y: ty }
        : nearestWalkable(arena.map, tx, ty);
      arena.dropPods.push({
        id: arena.nextId++,
        fromX: bayX,
        fromY: bayY,
        x: spawnCenter.x,
        y: spawnCenter.y,
        elapsed: 0,
        duration: 0.55,
      });
    } else {
      // Standard ground units deploy directly out of the HQ Walker's prow & march upward!
      spawnCenter = nearestWalkable(arena.map, bayX, arena.hq.y - arena.hq.halfH - 0.9);
    }

    for (let i = 0; i < toSpawn; i++) {
      const ox = toSpawn === 1 ? 0 : i === 0 ? -0.55 : 0.55;
      const oy = toSpawn === 1 ? 0 : i % 2 === 0 ? -0.25 : 0.25;
      spawnPlayerUnit(
        arena,
        run,
        pad.id as PlayerUnitKind,
        spawnCenter.x + ox,
        spawnCenter.y + oy,
        {
          slotIndex: ab.slotIndex,
          padKey: `g:${pad.id}`,
          hpMul: stats.hpMul,
          dmgMul: stats.dmgMul,
          tags: stats.tags,
          penal: false,
        },
      );
    }
    syncActiveCounts(arena);
    return true;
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

  // Act 2 Boss Twist: single-hit damage cap.
  let dmg = rawDamage;
  if (target.isBoss && arena.bossProfile?.twist === 'damage_cap') {
    dmg = Math.min(65, dmg);
  }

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
    duration: victim.isBoss ? 1.2 : 0.65,
  });

  if (victim.side === 'enemy') {
    arena.kills += 1;
    recordPadKill(arena, sourcePadKey);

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

    if (victim.isBoss && victim.id === arena.bossId) {
      arena.outcome = 'boss_killed';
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
  const bossJamsStrikes = arena.bossProfile?.twist === 'four_front';

  for (const ab of arena.abilities) {
    if (ab.charges >= ab.maxCharges) {
      ab.cdTimer = ab.cooldown;
      continue;
    }
    const def = GENERAL_PAD_DEFS[ab.padId];
    let rate = 1.0;
    if (def.category === 'strike') {
      if (hasSpotter) rate *= 1.35;
      if (bossJamsStrikes) rate *= 0.65;
    }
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
      const p1 = guardPosNearHq(arena, Math.floor(arena.time));
      const p2 = guardPosNearHq(arena, Math.floor(arena.time) + 1);
      spawnPlayerUnit(arena, run, 'trooper', p1.x, p1.y, {
        slotIndex: null,
        padKey: 'g:trooper',
        hpMul: 0.9,
        dmgMul: 1.0,
        tags: ['bio', 'light'],
        penal: true,
      });
      spawnPlayerUnit(arena, run, 'trooper', p2.x, p2.y, {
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

function stepDerelicts(arena: ArenaState, run: RunState, dt: number): void {
  const speedMul = run.edicts.includes('salvage_rigs') ? 1.5 : 1.0;
  const oreMul = run.mandates.includes('forced_march') ? 1.5 : 1.0;

  for (const d of arena.derelicts) {
    if (d.state === 'emptied') continue;
    d.animTime += dt;

    if (d.state === 'neutral' || d.state === 'capturing') {
      let friendly = 0;
      let enemies = 0;
      for (const u of arena.units) {
        if (u.hp <= 0 || u.isStatic) continue;
        if (dist(u.x, u.y, d.x, d.y) <= DERELICT_CAPTURE_RADIUS) {
          if (u.side === 'player') friendly++;
          else enemies++;
        }
      }
      if (friendly > enemies) {
        d.state = 'capturing';
        const capRate = 0.36 * (1 + Math.min(4, friendly - 1) * 0.25);
        d.captureProgress = Math.min(1, d.captureProgress + capRate * dt);
        if (d.captureProgress >= 1) {
          d.state = 'captured';
        }
      } else {
        d.state = d.captureProgress > 0.01 ? 'capturing' : 'neutral';
      }
      continue;
    }

    if (d.state === 'building') {
      d.buildProgress = Math.min(1, d.buildProgress + dt / COLLECTOR_BUILD_SEC);
      d.collectorHp = Math.min(
        d.collectorMaxHp,
        d.collectorHp + (d.collectorMaxHp * 0.6 * dt) / COLLECTOR_BUILD_SEC,
      );
      if (d.buildProgress >= 1) {
        d.state = 'collecting';
        d.collectorHp = d.collectorMaxHp;
      }
      continue;
    }

    if (d.state === 'collecting') {
      const rate = BASE_SALVAGE_ORE_PER_SEC * speedMul;
      const mined = Math.min(d.oreRemaining, rate * dt);
      d.oreRemaining -= mined;

      const gained = mined * oreMul;
      arena.totalOreSalvaged += gained;
      arena.bankOreEarned += gained;

      if (d.oreRemaining <= 0.01) {
        d.oreRemaining = 0;
        d.state = 'emptied';
      }
    }
  }
}

function stepHqWeapons(arena: ArenaState, run: RunState, dt: number): void {
  const ctx = getModContext(run);
  const bMul = broadcastDamageMul(arena);

  for (const turret of arena.hq.turrets) {
    turret.animTime += dt;
    turret.attackCd = Math.max(0, turret.attackCd - dt);
    const pad = run.weaponPads[turret.slotIndex];
    if (!pad) continue;

    const def = WEAPON_PAD_DEFS[pad.id];
    // Manual-fire weapons are fired by tapping the battlefield, not automatically.
    if (def.manual) continue;
    const stats = computeWeaponStats(pad, ctx);
    turret.maxCd = stats.cooldown;
    const tx = arena.hq.x + turret.offsetX;
    const ty = arena.hq.y + turret.offsetY;

    let target: Unit | null = null;
    let bestDist = stats.range;
    for (const u of arena.units) {
      if (u.side !== 'enemy' || u.hp <= 0) continue;
      const d = dist(tx, ty, u.x, u.y);
      if (d <= bestDist) {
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

function stepThreatAndSpawner(arena: ArenaState, run: RunState, dt: number): void {
  const actRate = 1 + (run.act - 1) * 0.2;
  arena.threat += THREAT_TUNING.basePerSec * actRate * dt;
  arena.threatTier =
    arena.threat >= THREAT_TUNING.redAt
      ? 'red'
      : arena.threat >= THREAT_TUNING.amberAt
        ? 'amber'
        : 'green';

  const nightMul = arena.dayNight?.phase === 'night' ? DAY_NIGHT_TUNING.nightSpawnMul : 1.0;
  arena.spawnTimer -= dt * nightMul;

  if (arena.spawnTimer <= 0) {
    const rng = nextRng(arena);
    const tierScale =
      arena.threatTier === 'red'
        ? 1.8 + (arena.threat - THREAT_TUNING.redAt) * 0.035
        : arena.threatTier === 'amber'
          ? 1.25
          : 0.85;
    const mandateScale = run.mandates.includes('forced_march') ? 1.25 : 1.0;
    const count = Math.min(
      14,
      Math.max(2, Math.round((2 + run.act * 0.8) * tierScale * mandateScale)),
    );
    const sp = rng.pick(arena.spawnPoints);

    for (let i = 0; i < count; i++) {
      const kind = pickEnemyKind(arena, rng);
      const jitterX = (rng.next() - 0.5) * 3.0;
      const jitterY = (rng.next() - 0.5) * 2.0;
      spawnEnemyUnit(arena, run, kind, { x: sp.x + jitterX, y: sp.y + jitterY });
    }

    const baseInterval = arena.node.kind === 'boss' ? 9.5 : 7.8;
    const redFast = arena.threatTier === 'red' ? 0.58 : arena.threatTier === 'amber' ? 0.8 : 1.0;
    arena.spawnTimer = Math.max(2.2, baseInterval * redFast);
  }

  // Boss periodic acid hazards (Act 1 Brood Tyrant twist).
  if (arena.bossProfile?.twist === 'acid_hazards' && arena.bossId !== null) {
    arena.bossHazardTimer -= dt;
    if (arena.bossHazardTimer <= 0) {
      arena.bossHazardTimer = 7.5;
      const rng = nextRng(arena);
      const playerUnits = arena.units.filter((u) => u.side === 'player' && u.hp > 0);
      const target = playerUnits.length > 0 ? rng.pick(playerUnits) : arena.hq;
      arena.hazards.push({
        id: arena.nextId++,
        kind: 'acid',
        x: target.x + (rng.next() - 0.5) * 2,
        y: target.y + (rng.next() - 0.5) * 2,
        radius: 2.6,
        damage: 45,
        elapsed: 0,
        telegraphSec: 1.5,
        duration: 2.1,
        applied: false,
      });
    }
  }
}

function pickEnemyKind(arena: ArenaState, rng: ReturnType<typeof createRng>): EnemyUnitKind {
  const r = rng.next();
  const faction = arena.node.faction;
  if (faction === 'swarm') {
    return r < 0.72 ? 'runner' : 'spitter';
  }
  if (faction === 'psionic') {
    return r < 0.55 ? 'blade' : 'prism';
  }
  // Mixed
  if (arena.threat >= THREAT_TUNING.amberAt && r > 0.65) {
    return r > 0.84 ? 'prism' : 'blade';
  }
  return r < 0.65 ? 'runner' : 'spitter';
}

function stepGimmicks(arena: ArenaState, run: RunState, dt: number): void {
  if (arena.dayNight) {
    arena.dayNight.phaseTimeLeft -= dt;
    arena.dayNight.warning =
      arena.dayNight.phase === 'day' && arena.dayNight.phaseTimeLeft <= DAY_NIGHT_TUNING.warningSec;
    if (arena.dayNight.phaseTimeLeft <= 0) {
      if (arena.dayNight.phase === 'day') {
        arena.dayNight.phase = 'night';
        arena.dayNight.phaseTimeLeft = DAY_NIGHT_TUNING.nightDuration;
      } else {
        arena.dayNight.phase = 'day';
        arena.dayNight.cycle += 1;
        arena.dayNight.phaseTimeLeft = DAY_NIGHT_TUNING.dayDuration;
      }
      arena.dayNight.warning = false;
    }
  }

  if (arena.magma) {
    const m = arena.magma;
    m.phaseTimeLeft -= dt;
    if (m.phaseTimeLeft <= 0) {
      if (m.phase === 'calm') {
        m.phase = 'warning';
        m.phaseTimeLeft = MAGMA_TUNING.warningSec;
      } else if (m.phase === 'warning') {
        m.phase = 'surging';
        m.phaseTimeLeft = MAGMA_TUNING.surgeSec;
        m.tickTimer = 0;
      } else {
        m.phase = 'calm';
        m.phaseTimeLeft = MAGMA_TUNING.calmSec;
      }
    }

    if (m.phase === 'surging') {
      m.tickTimer += dt;
      if (m.tickTimer >= 0.4) {
        const dmg = MAGMA_TUNING.damagePerSec * m.tickTimer;
        m.tickTimer = 0;
        const b = m.basin;
        for (const u of arena.units) {
          if (u.hp <= 0 || u.isAir) continue;
          if (u.x >= b.x0 && u.x <= b.x1 && u.y >= b.y0 && u.y <= b.y1) {
            dealDamageToUnit(arena, run, u, dmg, null, null);
          }
        }
      }
    }
  }
}

function stepStrikesAndHazards(arena: ArenaState, run: RunState, dt: number): void {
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

  for (let i = arena.hazards.length - 1; i >= 0; i--) {
    const h = arena.hazards[i];
    if (!h) continue;
    h.elapsed += dt;
    if (!h.applied && h.elapsed >= h.telegraphSec) {
      h.applied = true;
      // Hits player units and HQ Walker if inside telegraph zone!
      for (const u of arena.units) {
        if (u.side !== 'player' || u.hp <= 0) continue;
        if (dist(h.x, h.y, u.x, u.y) <= h.radius + UNIT_DEFS[u.kind].radius) {
          dealDamageToUnit(arena, run, u, h.damage, null, null);
        }
      }
      if (dist(h.x, h.y, arena.hq.x, arena.hq.y) <= h.radius + arena.hq.radius) {
        arena.hq.hp = Math.max(0, arena.hq.hp - h.damage * 0.75);
      }
    }
    if (h.elapsed >= h.duration) {
      arena.hazards.splice(i, 1);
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
  const nightSpeed = arena.dayNight?.phase === 'night' ? DAY_NIGHT_TUNING.nightSpeedMul : 1.0;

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

    // Healer units (Medic / Drone)
    if (u.side === 'player' && def.isHealer) {
      stepHealerUnit(arena, u, def.isHealer, dt);
      continue;
    }

    if (u.side === 'player') {
      stepPlayerCombatUnit(arena, run, u, trooperCount, turretCount, bMul, dt);
    } else {
      stepEnemyUnit(arena, run, u, nightSpeed, dt);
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

function stepHealerUnit(arena: ArenaState, u: Unit, mode: 'bio' | 'mech', dt: number): void {
  const def = UNIT_DEFS[u.kind];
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

  // Drone can also repair HQ Walker hull up to its per-arena heal cap!
  if (mode === 'mech' && arena.hq.hp < arena.hq.maxHp && u.sourcePadSlot !== null) {
    const ab = arena.abilities.find((a) => a.slotIndex === u.sourcePadSlot);
    if (ab && ab.arenaHealUsed < ab.arenaHealCap) {
      const d = dist(u.x, u.y, arena.hq.x, arena.hq.y);
      if (d <= def.range + arena.hq.radius) {
        u.anim = 'attack';
        u.heading = Math.atan2(arena.hq.y - u.y, arena.hq.x - u.x);
        if (u.attackCd <= 0) {
          u.attackCd = def.attackCooldown;
          const heal = Math.min(
            def.damage,
            ab.arenaHealCap - ab.arenaHealUsed,
            arena.hq.maxHp - arena.hq.hp,
          );
          if (heal > 0) {
            ab.arenaHealUsed += heal;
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
  }

  // Otherwise hold near anchor
  if (dist(u.x, u.y, u.anchor.x, u.anchor.y) > 1.2) {
    moveUnitToward(arena.map, u, u.anchor, def.speed * dt);
  } else {
    u.anim = 'idle';
  }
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

  // Find nearest enemy in weapon range or aggro leash around anchor.
  let target: Unit | null = null;
  let bestDist = Infinity;
  const searchRadius = u.isStatic ? def.range : Math.max(def.range, 6.8);

  for (const e of arena.units) {
    if (e.side !== 'enemy' || e.hp <= 0) continue;
    const d = dist(u.x, u.y, e.x, e.y);
    if (d <= searchRadius && d < bestDist) {
      bestDist = d;
      target = e;
    }
  }

  if (target && bestDist <= def.range + UNIT_DEFS[target.kind].radius) {
    u.anim = 'attack';
    u.heading = Math.atan2(target.y - u.y, target.x - u.x);
    if (u.attackCd <= 0) {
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
          def.bonusTag && def.bonusDamage && target.tags.includes(def.bonusTag)
            ? def.bonusDamage
            : 0;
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
    return;
  }

  if (u.isStatic) {
    u.anim = 'idle';
    return;
  }

  // Continuously march upwards to claim capture spots in sequence, stopping at the topmost.
  const marchGoal = upwardMarchGoal(arena);
  u.anchor = marchGoal;
  const goal = target && bestDist <= 6.8 ? target : marchGoal;

  if (dist(u.x, u.y, goal.x, goal.y) > 1.2) {
    moveUnitToward(arena.map, u, goal, def.speed * dt);
  } else {
    u.anim = 'idle';
  }
}

function stepEnemyUnit(
  arena: ArenaState,
  run: RunState,
  u: Unit,
  nightSpeed: number,
  dt: number,
): void {
  const def = UNIT_DEFS[u.kind];

  // Pick closest player unit within aggro range, or HQ Walker.
  let targetUnit: Unit | null = null;
  let bestDist = 7.5;
  for (const p of arena.units) {
    if (p.side !== 'player' || p.hp <= 0) continue;
    const d = dist(u.x, u.y, p.x, p.y);
    if (d < bestDist) {
      bestDist = d;
      targetUnit = p;
    }
  }

  // Also check for nearby player Resource Collectors (Extractors) on captured nodes.
  let targetCollector: Derelict | null = null;
  let bestCollectorDist = 6.5;
  for (const d of arena.derelicts) {
    if ((d.state !== 'building' && d.state !== 'collecting') || d.collectorHp <= 0) continue;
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
      if (u.isBoss) {
        // Boss telegraphs heavy ground slam!
        arena.hazards.push({
          id: arena.nextId++,
          kind: 'boss_slam',
          x: targetUnit.x,
          y: targetUnit.y,
          radius: 2.5,
          damage: Math.round(def.damage * u.baseDmgMul * 1.4),
          elapsed: 0,
          telegraphSec: 1.0,
          duration: 1.4,
          applied: false,
        });
      } else {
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
        targetCollector.buildProgress = 0;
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

  const goal = targetUnit ?? targetCollector ?? hullPt;
  moveUnitToward(arena.map, u, goal, def.speed * nightSpeed * dt);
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

function stepContinuousCrawl(arena: ArenaState, run: RunState, dt: number): void {
  if (arena.crawlSpeed <= 0) return;
  const dy = arena.crawlSpeed * dt;
  arena.scrollY += dy;
  arena.scrollTileAccum += dy;

  while (arena.scrollTileAccum >= 1) {
    arena.scrollTileAccum -= 1;
    arena.scrollRow += 1;
    scrollMapDownOneRow(arena);
  }

  const bottomCutoff = arena.map.height + 2.5;

  // Scroll derelicts / built Extractors downward; leave behind those that pass off-screen.
  for (let i = arena.derelicts.length - 1; i >= 0; i--) {
    const d = arena.derelicts[i];
    if (!d) continue;
    d.y += dy;
    if (d.y > bottomCutoff) {
      arena.derelicts.splice(i, 1);
    }
  }

  // Spawn fresh capture nodes ahead near the top as the crawler advances!
  let minDerelictY = Infinity;
  for (const d of arena.derelicts) {
    if (d.y < minDerelictY) minDerelictY = d.y;
  }
  if (minDerelictY > 11.5 && arena.derelicts.length < 5) {
    const rng = nextRng(arena);
    const laneX = arena.scrollRow % 2 === 0 ? 9 + rng.next() * 5 : 18 + rng.next() * 5;
    const pos = nearestWalkable(arena.map, laneX, 3.0);
    arena.derelicts.push({
      id: arena.nextId++,
      x: pos.x,
      y: pos.y,
      oreTotal: 45,
      oreRemaining: 45,
      nearHq: false,
      state: 'neutral',
      captureProgress: 0,
      buildProgress: 0,
      collectorHp: 0,
      collectorMaxHp: COLLECTOR_MAX_HP,
      animTime: 0,
    });
    // Keep derelicts sorted bottom-to-top (descending y) for sequential capture.
    arena.derelicts.sort((a, b) => b.y - a.y);
  }

  // Scroll units downward; static defenses (Bunker Turrets) get left behind off the bottom!
  for (let i = arena.units.length - 1; i >= 0; i--) {
    const u = arena.units[i];
    if (!u) continue;
    u.y += dy;
    u.anchor = { x: u.anchor.x, y: u.anchor.y + dy };

    if (u.isStatic && u.y > bottomCutoff) {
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
  for (const h of arena.hazards) {
    h.y += dy;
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
  stepGimmicks(arena, run, clampedDt);
  stepThreatAndSpawner(arena, run, clampedDt);
  stepDerelicts(arena, run, clampedDt);
  stepHqWeapons(arena, run, clampedDt);
  stepStrikesAndHazards(arena, run, clampedDt);
  stepUnits(arena, run, clampedDt);
  stepEffects(arena, clampedDt);
  syncActiveCounts(arena);

  if (arena.hq.hp <= 0 && arena.outcome === 'playing') {
    arena.hq.hp = 0;
    arena.outcome = 'destroyed';
  } else if (arena.outcome === 'playing') {
    if (arena.distanceTarget > 0 && arena.scrollY >= arena.distanceTarget) {
      arena.outcome = 'cleared';
    } else if (arena.surviveTargetSec > 0 && arena.time >= arena.surviveTargetSec) {
      arena.outcome = 'cleared';
    }
  }
}
