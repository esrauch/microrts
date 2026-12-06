/**
 * Pure deterministic mission simulation (`createMission`, `applyCommand`,
 * `stepMission`). Zero Canvas or DOM dependencies.
 *
 * Core loop:
 * - No HQ; fixed combat unit cap per level (upgraded between levels).
 * - Resource buildings (Ore Depot / Extractor) automatically spawn and rebuild
 *   their own workers (GLA Supply Stash style).
 * - Single Banner cursor per side; bottom bar trains units, rallies one unit
 *   type or the whole army to the Banner, and fires Orbital Strike at the Banner.
 */
import { stepEnemyAI } from './ai';
import {
  BUILDING_DEFS,
  DAY_NIGHT,
  DEFAULT_UNIT_CAP,
  LAST_STAND,
  MINE_CYCLE_CORE_SEC,
  MINE_CYCLE_ORE_SEC,
  MINE_YIELD_CORE,
  MINE_YIELD_ORE,
  MISSION_TIME_LIMIT_SEC,
  ORBITAL_STRIKE,
  SELL_REFUND_RATE,
  SIDE_COMBAT_UNITS,
  STARTING_CORES,
  STARTING_ORE,
  UNIT_DEFS,
  WORKER_RESPAWN_SEC,
  WORLD_SCALE,
  allowedBuildingsForPad,
  autoUnitForBuilding,
} from './defs';
import { lastStandMap, levelOneMap, walkable } from './map';
import { findNextWaypoint, stepToward } from './path';
import type {
  Building,
  BuildingKind,
  Command,
  GameState,
  MissionId,
  MissionRating,
  Pad,
  ResourceCost,
  ResourceNode,
  Side,
  Unit,
  Vec2,
  WaveFront,
} from './types';

const AGGRO_RADIUS = 4.2 * WORLD_SCALE.entity;
const CLAIM_RADIUS = 1.9 * WORLD_SCALE.entity;
const CLAIM_RATE = 0.35; // ~2.9s to claim a neutral pad

export const otherSide = (side: Side): Side => (side === 'player' ? 'enemy' : 'player');

export function getUnitCap(state: GameState): number {
  return state.unitCap;
}

/** Alive combat units + combat units currently mid-production. */
export function getUnitCount(state: GameState, side: Side): number {
  let count = 0;
  for (const u of state.units) {
    if (u.side === side && u.kind !== 'worker') count++;
  }
  for (const b of state.buildings) {
    if (b.side === side && b.producing !== null) count++;
  }
  return count;
}

export function hasCompletedBuilding(state: GameState, side: Side, kind: BuildingKind): boolean {
  return state.buildings.some((b) => b.side === side && b.kind === kind && b.progress >= 1);
}

export function canAfford(state: GameState, side: Side, cost: ResourceCost): boolean {
  const s = state.sides[side];
  return s.ore >= cost.ore && s.cores >= cost.cores;
}

function spend(state: GameState, side: Side, cost: ResourceCost): void {
  const s = state.sides[side];
  s.ore -= cost.ore;
  s.cores -= cost.cores;
}

function clampWalkable(state: GameState, x: number, y: number): Vec2 {
  const cx = Math.max(0.5, Math.min(state.map.width - 0.5, x));
  const cy = Math.max(0.5, Math.min(state.map.height - 0.5, y));
  if (walkable(state.map, cx, cy)) return { x: cx, y: cy };

  const ix = Math.floor(cx);
  const iy = Math.floor(cy);
  for (let r = 1; r <= 6; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (walkable(state.map, ix + dx, iy + dy)) {
          return { x: ix + dx + 0.5, y: iy + dy + 0.5 };
        }
      }
    }
  }
  return { x: cx, y: cy };
}

function spawnWorkerFor(state: GameState, b: Building, offsetIndex: number): void {
  const wDef = UNIT_DEFS.worker;
  const spread = (offsetIndex % 2 === 0 ? -0.55 : 0.55) * WORLD_SCALE.entity;
  const pos = clampWalkable(
    state,
    b.x + spread,
    b.y + (b.side === 'player' ? 0.7 : -0.7) * WORLD_SCALE.entity,
  );
  state.units.push({
    id: state.nextId++,
    side: b.side,
    kind: 'worker',
    homeBuildingId: b.id,
    rally: null,
    x: pos.x,
    y: pos.y,
    hp: wDef.hp,
    maxHp: wDef.hp,
    heading: b.side === 'player' ? -Math.PI / 2 : Math.PI / 2,
    anim: 'idle',
    animTime: 0,
    attackCd: 0,
    mineTimer: 0,
  });
}

function waveFrontFor(waveNum: number): WaveFront {
  const mod = (waveNum - 1) % 3;
  if (mod === 0) return 'north';
  if (mod === 1) return 'south';
  return 'both';
}

/** Initialize a mission (`'day-night'` S-curve siege or `'last-stand'` two-front defense). */
export function createMission(
  missionId: MissionId = 'day-night',
  unitCap = DEFAULT_UNIT_CAP,
): GameState {
  const isDefense = missionId === 'last-stand';
  const layout = isDefense ? lastStandMap() : levelOneMap();
  let nextId = 1;
  const alloc = (): number => nextId++;

  const pads: Pad[] = layout.pads.map((p) => ({
    id: alloc(),
    kind: p.kind,
    owner: p.owner,
    x: p.x,
    y: p.y,
    resourceKind: p.resourceKind,
    buildingId: null,
    claimProgress: p.owner === 'player' ? 1 : p.owner === 'enemy' ? -1 : 0,
  }));

  const nodes: ResourceNode[] = layout.nodes.map((n) => ({
    id: alloc(),
    kind: n.kind,
    x: n.x,
    y: n.y,
    padId: n.padIndex !== null ? (pads[n.padIndex]?.id ?? null) : null,
  }));

  const state: GameState = {
    missionId,
    map: layout.map,
    time: 0,
    timeLimit: isDefense ? LAST_STAND.timeLimitSec : MISSION_TIME_LIMIT_SEC,
    unitCap,
    dayNight: isDefense
      ? null
      : {
          phase: 'day',
          phaseTimeLeft: DAY_NIGHT.dayDuration,
          cycle: 1,
          warning: false,
        },
    wave: isDefense
      ? {
          nextWave: 1,
          timeUntilNext: LAST_STAND.firstWaveDelaySec,
          nextFront: waveFrontFor(1),
          warning: false,
        }
      : null,
    paused: false,
    outcome: 'playing',
    rating: null,
    nextId,
    sides: {
      player: {
        ore: STARTING_ORE,
        cores: STARTING_CORES,
        strikeCd: 0,
        banner: isDefense
          ? { x: 6.0 * WORLD_SCALE.map, y: 7.2 * WORLD_SCALE.map }
          : { x: 6.8 * WORLD_SCALE.map, y: 16.0 * WORLD_SCALE.map },
      },
      enemy: {
        ore: STARTING_ORE,
        cores: STARTING_CORES,
        strikeCd: 0,
        banner: { x: 5.2 * WORLD_SCALE.map, y: 4.0 * WORLD_SCALE.map },
      },
    },
    pads,
    nodes,
    buildings: [],
    units: [],
    pings: [],
    tracers: [],
    strikes: [],
    deaths: [],
  };

  // Spawn pre-built starting buildings (Barracks + Ore Depot per side) and their GLA workers.
  layout.pads.forEach((seed, idx) => {
    const pad = pads[idx];
    if (!pad || !seed.initialBuilding || pad.owner === 'neutral') return;
    const def = BUILDING_DEFS[seed.initialBuilding];
    const b: Building = {
      id: state.nextId++,
      side: pad.owner,
      kind: seed.initialBuilding,
      padId: pad.id,
      x: pad.x,
      y: pad.y,
      hp: def.hp,
      maxHp: def.hp,
      progress: 1,
      buildTime: def.buildTime,
      producing: null,
      trainTimer: 0,
      workerRespawnTimer: 0,
      attackCd: 0,
      turretHeading: pad.owner === 'player' ? -Math.PI / 2 : Math.PI / 2,
      animTime: 0,
    };
    pad.buildingId = b.id;
    state.buildings.push(b);
    for (let w = 0; w < def.workersMaintained; w++) {
      spawnWorkerFor(state, b, w);
    }
  });

  return state;
}

/** Validate and apply a player or AI command (works while tactically paused). */
export function applyCommand(state: GameState, side: Side, cmd: Command): boolean {
  if (state.outcome !== 'playing') return false;

  switch (cmd.type) {
    case 'togglePause': {
      state.paused = !state.paused;
      return true;
    }

    case 'moveBanner': {
      state.sides[side].banner = clampWalkable(state, cmd.x, cmd.y);
      return true;
    }

    case 'rallyUnit': {
      if (!SIDE_COMBAT_UNITS[side].includes(cmd.kind)) return false;
      const b = state.sides[side].banner;
      for (const u of state.units) {
        if (u.side === side && u.kind === cmd.kind && u.hp > 0) {
          u.rally = { x: b.x, y: b.y };
        }
      }
      if (side === 'player') {
        state.pings.push({
          id: state.nextId++,
          x: b.x,
          y: b.y,
          color: '#7be0ff',
          ttl: 0.45,
          maxTtl: 0.45,
        });
      }
      return true;
    }

    case 'rallyAll': {
      const b = state.sides[side].banner;
      for (const u of state.units) {
        if (u.side === side && u.kind !== 'worker' && u.hp > 0) {
          u.rally = { x: b.x, y: b.y };
        }
      }
      if (side === 'player') {
        state.pings.push({
          id: state.nextId++,
          x: b.x,
          y: b.y,
          color: '#ffe066',
          ttl: 0.5,
          maxTtl: 0.5,
        });
      }
      return true;
    }

    case 'build': {
      const pad = state.pads.find((p) => p.id === cmd.padId);
      if (!pad || pad.owner !== side || pad.buildingId !== null) return false;
      if (!allowedBuildingsForPad(pad).includes(cmd.kind)) return false;
      const def = BUILDING_DEFS[cmd.kind];
      if (!canAfford(state, side, def.cost)) return false;
      spend(state, side, def.cost);

      const id = state.nextId++;
      const building: Building = {
        id,
        side,
        kind: cmd.kind,
        padId: pad.id,
        x: pad.x,
        y: pad.y,
        hp: def.hp,
        maxHp: def.hp,
        progress: def.buildTime > 0 ? 0.05 : 1,
        buildTime: def.buildTime,
        producing: null,
        trainTimer: 0,
        workerRespawnTimer: 0,
        attackCd: 0,
        turretHeading: side === 'player' ? -Math.PI / 2 : Math.PI / 2,
        animTime: 0,
      };
      pad.buildingId = id;
      state.buildings.push(building);
      return true;
    }

    case 'sell': {
      const pad = state.pads.find((p) => p.id === cmd.padId);
      if (!pad || pad.owner !== side || pad.buildingId === null) return false;
      const idx = state.buildings.findIndex((b) => b.id === pad.buildingId);
      if (idx === -1) return false;
      const b = state.buildings[idx];
      if (!b) return false;

      const def = BUILDING_DEFS[b.kind];
      state.sides[side].ore += Math.floor(def.cost.ore * SELL_REFUND_RATE);
      state.sides[side].cores += Math.floor(def.cost.cores * SELL_REFUND_RATE);
      state.buildings.splice(idx, 1);
      pad.buildingId = null;
      return true;
    }

    case 'castStrike': {
      const s = state.sides[side];
      if (s.strikeCd > 0) return false;
      s.strikeCd = ORBITAL_STRIKE.cooldown;
      state.strikes.push({
        id: state.nextId++,
        side,
        x: s.banner.x,
        y: s.banner.y,
        elapsed: 0,
        duration: ORBITAL_STRIKE.duration,
        applied: false,
      });
      return true;
    }
  }
}

function dealUnitDamage(unit: Unit, baseDamage: number, bonusTag?: string, bonusDamage = 0): void {
  const def = UNIT_DEFS[unit.kind];
  const bonus = bonusTag && def.tags.includes(bonusTag as never) ? bonusDamage : 0;
  unit.hp -= baseDamage + bonus;
}

function updateStrikes(state: GameState, dt: number): void {
  for (const side of ['player', 'enemy'] as const) {
    if (state.sides[side].strikeCd > 0) {
      state.sides[side].strikeCd = Math.max(0, state.sides[side].strikeCd - dt);
    }
  }
  for (let i = state.strikes.length - 1; i >= 0; i--) {
    const st = state.strikes[i];
    if (!st) continue;
    st.elapsed += dt;
    if (!st.applied && st.elapsed >= ORBITAL_STRIKE.impactDelay) {
      st.applied = true;
      const enemy = otherSide(st.side);
      for (const u of state.units) {
        if (u.side !== enemy) continue;
        if (Math.hypot(u.x - st.x, u.y - st.y) <= ORBITAL_STRIKE.radius) {
          u.hp -= ORBITAL_STRIKE.damage;
        }
      }
      for (const b of state.buildings) {
        if (b.side !== enemy) continue;
        const r = ORBITAL_STRIKE.radius + BUILDING_DEFS[b.kind].radius * 0.5;
        if (Math.hypot(b.x - st.x, b.y - st.y) <= r) {
          b.hp -= ORBITAL_STRIKE.damage * ORBITAL_STRIKE.buildingDamageScale;
        }
      }
    }
    if (st.elapsed >= st.duration) {
      state.strikes.splice(i, 1);
    }
  }
}

function updateBuildings(state: GameState, dt: number): void {
  for (const b of state.buildings) {
    b.animTime += dt;
    const bDef = BUILDING_DEFS[b.kind];

    if (b.progress < 1) {
      b.progress = Math.min(1, b.progress + dt / Math.max(0.1, b.buildTime));
      // Immediately spawn initial GLA workers when a resource building finishes construction.
      if (b.progress >= 1 && bDef.workersMaintained > 0) {
        for (let w = 0; w < bDef.workersMaintained; w++) {
          spawnWorkerFor(state, b, w);
        }
      }
      continue;
    }

    // GLA-style automatic worker maintenance: rebuild killed workers for free.
    if (bDef.workersMaintained > 0) {
      let alive = 0;
      for (const u of state.units) {
        if (u.kind === 'worker' && u.homeBuildingId === b.id && u.hp > 0) alive++;
      }
      if (alive < bDef.workersMaintained) {
        b.workerRespawnTimer += dt;
        if (b.workerRespawnTimer >= WORKER_RESPAWN_SEC) {
          b.workerRespawnTimer = 0;
          spawnWorkerFor(state, b, alive);
        }
      } else {
        b.workerRespawnTimer = 0;
      }
    }

    // Automatic combat unit production: pump as fast as resources & unit cap allow.
    const autoKind = autoUnitForBuilding(b.side, b.kind);
    if (autoKind) {
      const def = UNIT_DEFS[autoKind];
      if (b.producing === null) {
        if (getUnitCount(state, b.side) < state.unitCap && canAfford(state, b.side, def.cost)) {
          spend(state, b.side, def.cost);
          b.producing = autoKind;
          b.trainTimer = 0;
        }
      }
      if (b.producing !== null) {
        const prodRate =
          b.side === 'enemy' && state.dayNight
            ? state.dayNight.phase === 'night'
              ? DAY_NIGHT.enemyNightProdRate
              : DAY_NIGHT.enemyDayProdRate
            : 1;
        b.trainTimer += dt * prodRate;
        if (b.trainTimer >= def.trainTime) {
          const spawned = b.producing;
          b.producing = null;
          b.trainTimer = 0;
          const spawnDir = b.side === 'player' ? -1 : 1;
          const pos = clampWalkable(
            state,
            b.x + Math.sin(b.id * 3 + state.time) * 0.4 * WORLD_SCALE.entity,
            b.y + spawnDir * 0.9 * WORLD_SCALE.entity,
          );
          state.units.push({
            id: state.nextId++,
            side: b.side,
            kind: spawned,
            homeBuildingId: null,
            rally: null,
            x: pos.x,
            y: pos.y,
            hp: def.hp,
            maxHp: def.hp,
            heading: b.side === 'player' ? -Math.PI / 2 : Math.PI / 2,
            anim: 'idle',
            animTime: 0,
            attackCd: 0,
            mineTimer: 0,
          });
        }
      }
    }

    // Tower defensive weapons.
    if (bDef.damage <= 0) continue;
    if (b.attackCd > 0) b.attackCd = Math.max(0, b.attackCd - dt);

    const enemy = otherSide(b.side);
    let target: Unit | null = null;
    let bestDist = bDef.range;
    for (const u of state.units) {
      if (u.side !== enemy || u.hp <= 0) continue;
      const d = Math.hypot(u.x - b.x, u.y - b.y);
      if (d <= bestDist) {
        bestDist = d;
        target = u;
      }
    }
    if (target) {
      b.turretHeading = Math.atan2(target.y - b.y, target.x - b.x);
      if (b.attackCd <= 0) {
        b.attackCd = bDef.attackCooldown;
        target.hp -= bDef.damage;
        state.tracers.push({
          id: state.nextId++,
          x1: b.x,
          y1: b.y,
          x2: target.x,
          y2: target.y,
          color: bDef.tracerColor,
          ttl: 0.14,
          maxTtl: 0.14,
          splashRadius: 0,
        });
      }
    }
  }
}

function updateNeutralPads(state: GameState, dt: number): void {
  for (const pad of state.pads) {
    if (pad.kind !== 'neutral' || pad.buildingId !== null) continue;
    let playerNear = false;
    let enemyNear = false;
    for (const u of state.units) {
      if (u.hp <= 0 || u.kind === 'worker') continue;
      if (Math.hypot(u.x - pad.x, u.y - pad.y) <= CLAIM_RADIUS) {
        if (u.side === 'player') playerNear = true;
        else enemyNear = true;
      }
    }
    if (playerNear && !enemyNear) {
      pad.claimProgress = Math.min(1, pad.claimProgress + CLAIM_RATE * dt);
      if (pad.claimProgress >= 1) pad.owner = 'player';
    } else if (enemyNear && !playerNear) {
      pad.claimProgress = Math.max(-1, pad.claimProgress - CLAIM_RATE * dt);
      if (pad.claimProgress <= -1) pad.owner = 'enemy';
    }
  }
}

function updateWorkers(state: GameState, dt: number): void {
  const def = UNIT_DEFS.worker;
  for (const w of state.units) {
    if (w.kind !== 'worker' || w.hp <= 0) continue;
    const home = state.buildings.find((b) => b.id === w.homeBuildingId && b.hp > 0);
    if (!home) {
      // Orphaned worker (resource building destroyed or sold) idles in place.
      w.anim = 'idle';
      w.animTime += dt;
      continue;
    }
    const targetNode = state.nodes.find((n) => n.padId === home.padId);
    if (!targetNode) continue;

    const isCore = targetNode.kind === 'core';
    const dist = Math.hypot(targetNode.x - w.x, targetNode.y - w.y);
    if (dist <= 1.15 * WORLD_SCALE.entity) {
      w.heading = Math.atan2(targetNode.y - w.y, targetNode.x - w.x);
      w.anim = 'mine';
      w.animTime += dt;
      w.mineTimer += dt;
      const cycle = isCore ? MINE_CYCLE_CORE_SEC : MINE_CYCLE_ORE_SEC;
      if (w.mineTimer >= cycle) {
        w.mineTimer -= cycle;
        if (isCore) state.sides[w.side].cores += MINE_YIELD_CORE;
        else state.sides[w.side].ore += MINE_YIELD_ORE;
      }
    } else {
      const wp = findNextWaypoint(state.map, w, targetNode);
      if (wp) {
        w.heading = Math.atan2(wp.y - w.y, wp.x - w.x);
        stepToward(state.map, w, wp, def.speed * dt);
        w.anim = 'walk';
        w.animTime += dt;
      }
    }
  }
}

function updateCombatUnits(state: GameState, dt: number): void {
  for (const u of state.units) {
    if (u.kind === 'worker' || u.hp <= 0) continue;
    const def = UNIT_DEFS[u.kind];
    if (u.attackCd > 0) u.attackCd = Math.max(0, u.attackCd - dt);

    const enemy = otherSide(u.side);
    const rally = u.rally;

    let targetUnit: Unit | null = null;
    let targetBuilding: Building | null = null;
    let bestScore = Math.max(AGGRO_RADIUS, def.range + 0.5);

    for (const eu of state.units) {
      if (eu.side !== enemy || eu.hp <= 0) continue;
      const d = Math.hypot(eu.x - u.x, eu.y - u.y) - UNIT_DEFS[eu.kind].radius;
      if (d < bestScore) {
        bestScore = d;
        targetUnit = eu;
        targetBuilding = null;
      }
    }
    for (const eb of state.buildings) {
      if (eb.side !== enemy || eb.hp <= 0) continue;
      const d = Math.hypot(eb.x - u.x, eb.y - u.y) - BUILDING_DEFS[eb.kind].radius;
      const weighted = d + (targetUnit ? 0.8 : 0);
      if (weighted < bestScore) {
        bestScore = d;
        targetUnit = null;
        targetBuilding = eb;
      }
    }

    const targetPos = targetUnit ?? targetBuilding;
    const targetRadius = targetUnit
      ? UNIT_DEFS[targetUnit.kind].radius
      : targetBuilding
        ? BUILDING_DEFS[targetBuilding.kind].radius
        : 0;

    if (targetPos) {
      const dist = Math.hypot(targetPos.x - u.x, targetPos.y - u.y);
      if (dist <= def.range + targetRadius) {
        u.heading = Math.atan2(targetPos.y - u.y, targetPos.x - u.x);
        u.anim = 'attack';
        u.animTime += dt;
        if (u.attackCd <= 0) {
          u.attackCd = def.attackCooldown;
          if (def.splashRadius > 0) {
            for (const eu of state.units) {
              if (eu.side !== enemy || eu.hp <= 0) continue;
              if (Math.hypot(eu.x - targetPos.x, eu.y - targetPos.y) <= def.splashRadius) {
                dealUnitDamage(eu, def.damage, def.bonusTag, def.bonusDamage ?? 0);
              }
            }
            if (targetBuilding) {
              targetBuilding.hp -= def.damage;
            }
          } else if (targetUnit) {
            dealUnitDamage(targetUnit, def.damage, def.bonusTag, def.bonusDamage ?? 0);
          } else if (targetBuilding) {
            targetBuilding.hp -= def.damage;
          }
          state.tracers.push({
            id: state.nextId++,
            x1: u.x,
            y1: u.y,
            x2: targetPos.x,
            y2: targetPos.y,
            color: def.tracerColor,
            ttl: 0.14,
            maxTtl: 0.14,
            splashRadius: def.splashRadius,
          });
        }
        continue;
      }
    }

    const dest = targetPos ?? rally;
    if (!dest) {
      u.anim = 'idle';
      u.animTime += dt;
      continue;
    }
    const distToDest = Math.hypot(dest.x - u.x, dest.y - u.y);
    if (!targetPos && distToDest <= 0.75 * WORLD_SCALE.entity) {
      u.anim = 'idle';
      u.animTime += dt;
      continue;
    }

    const wp = findNextWaypoint(state.map, u, dest);
    if (wp) {
      const speedMul =
        u.side === 'enemy' && state.dayNight?.phase === 'night' ? DAY_NIGHT.enemyNightSpeedMul : 1;
      u.heading = Math.atan2(wp.y - u.y, wp.x - u.x);
      stepToward(state.map, u, wp, def.speed * speedMul * dt);
      u.anim = 'walk';
      u.animTime += dt;
    } else {
      u.anim = 'idle';
      u.animTime += dt;
    }
  }

  // Soft unit separation
  for (let i = 0; i < state.units.length; i++) {
    const a = state.units[i];
    if (!a || a.hp <= 0) continue;
    const ra = UNIT_DEFS[a.kind].radius;
    for (let j = i + 1; j < state.units.length; j++) {
      const b = state.units[j];
      if (!b || b.hp <= 0) continue;
      const minDist = ra + UNIT_DEFS[b.kind].radius;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 1e-4 && d < minDist) {
        const push = (minDist - d) * 0.35;
        const px = (dx / d) * push;
        const py = (dy / d) * push;
        if (walkable(state.map, a.x - px, a.y - py)) {
          a.x -= px;
          a.y -= py;
        }
        if (walkable(state.map, b.x + px, b.y + py)) {
          b.x += px;
          b.y += py;
        }
      }
    }
  }
}

function cleanupDestroyed(state: GameState, dt: number): void {
  for (let i = state.units.length - 1; i >= 0; i--) {
    const u = state.units[i];
    if (!u || u.hp > 0) continue;
    state.deaths.push({
      id: state.nextId++,
      spriteId: u.kind,
      side: u.side,
      x: u.x,
      y: u.y,
      elapsed: 0,
      duration: 0.5,
    });
    state.units.splice(i, 1);
  }
  for (let i = state.buildings.length - 1; i >= 0; i--) {
    const b = state.buildings[i];
    if (!b || b.hp > 0) continue;
    state.deaths.push({
      id: state.nextId++,
      spriteId: BUILDING_DEFS[b.kind].spriteId,
      side: b.side,
      x: b.x,
      y: b.y,
      elapsed: 0,
      duration: 0.45,
    });
    const pad = state.pads.find((p) => p.id === b.padId);
    if (pad) pad.buildingId = null;
    state.buildings.splice(i, 1);
  }
  for (let i = state.tracers.length - 1; i >= 0; i--) {
    const t = state.tracers[i];
    if (!t) continue;
    t.ttl -= dt;
    if (t.ttl <= 0) state.tracers.splice(i, 1);
  }
  for (let i = state.pings.length - 1; i >= 0; i--) {
    const p = state.pings[i];
    if (!p) continue;
    p.ttl -= dt;
    if (p.ttl <= 0) state.pings.splice(i, 1);
  }
  for (let i = state.deaths.length - 1; i >= 0; i--) {
    const d = state.deaths[i];
    if (!d) continue;
    d.elapsed += dt;
    if (d.elapsed >= d.duration) state.deaths.splice(i, 1);
  }
}

function evaluateOutcome(state: GameState): void {
  const playerBuildings = state.buildings.filter((b) => b.side === 'player').length;
  const neutralPadsHeld = state.pads.filter(
    (p) => p.kind === 'neutral' && p.owner === 'player',
  ).length;
  const timeLeftSec = Math.max(0, state.timeLimit - state.time);

  if (state.missionId === 'last-stand') {
    if (playerBuildings === 0) {
      state.outcome = 'defeat';
      state.rating = { stars: 1, timeLeftSec, buildingsLeft: 0, neutralPadsHeld };
    } else if (state.time >= state.timeLimit) {
      state.outcome = 'victory';
      let stars: 1 | 2 | 3 = 1;
      if (playerBuildings >= 3) stars = 2;
      if (stars === 2 && (playerBuildings >= 4 || neutralPadsHeld >= 1)) stars = 3;
      state.rating = { stars, timeLeftSec: 0, buildingsLeft: playerBuildings, neutralPadsHeld };
    }
    return;
  }

  const enemyBuildings = state.buildings.filter((b) => b.side === 'enemy').length;
  if (enemyBuildings === 0) {
    state.outcome = 'victory';
    let stars: 1 | 2 | 3 = 1;
    if (timeLeftSec >= 45 || playerBuildings >= 3) stars = 2;
    if (stars === 2 && (neutralPadsHeld >= 1 || (timeLeftSec >= 60 && playerBuildings >= 3))) {
      stars = 3;
    }
    const rating: MissionRating = {
      stars,
      timeLeftSec,
      buildingsLeft: playerBuildings,
      neutralPadsHeld,
    };
    state.rating = rating;
  } else if (playerBuildings === 0 || state.time >= state.timeLimit) {
    state.outcome = 'defeat';
    state.rating = {
      stars: 1,
      timeLeftSec,
      buildingsLeft: playerBuildings,
      neutralPadsHeld,
    };
  }
}

function spawnNightWave(state: GameState): void {
  if (!state.dayNight) return;
  const spawner = state.buildings.find((b) => b.side === 'enemy' && b.progress >= 1);
  if (!spawner) return;
  const playerTarget = state.buildings.find((b) => b.side === 'player');
  const runners = Math.min(6, 2 + state.dayNight.cycle);
  const spitters = state.dayNight.cycle >= 2 ? Math.min(2, state.dayNight.cycle - 1) : 0;

  const spawn = (kind: 'runner' | 'spitter', i: number): void => {
    const def = UNIT_DEFS[kind];
    const pos = clampWalkable(
      state,
      spawner.x + ((i % 3) - 1) * 0.6 * WORLD_SCALE.entity,
      spawner.y + 0.9 * WORLD_SCALE.entity,
    );
    state.units.push({
      id: state.nextId++,
      side: 'enemy',
      kind,
      homeBuildingId: null,
      rally: playerTarget ? { x: playerTarget.x, y: playerTarget.y } : null,
      x: pos.x,
      y: pos.y,
      hp: def.hp,
      maxHp: def.hp,
      heading: Math.PI / 2,
      anim: 'walk',
      animTime: 0,
      attackCd: 0,
      mineTimer: 0,
    });
  };
  for (let i = 0; i < runners; i++) spawn('runner', i);
  for (let i = 0; i < spitters; i++) spawn('spitter', runners + i);
}

function updateDayNight(state: GameState, dt: number): void {
  const dn = state.dayNight;
  if (!dn) return;
  dn.phaseTimeLeft -= dt;
  if (dn.phaseTimeLeft <= 0) {
    if (dn.phase === 'day') {
      dn.phase = 'night';
      dn.phaseTimeLeft = DAY_NIGHT.nightDuration;
      dn.warning = false;
      spawnNightWave(state);
    } else {
      dn.phase = 'day';
      dn.cycle += 1;
      dn.phaseTimeLeft = DAY_NIGHT.dayDuration;
      dn.warning = false;
    }
  } else {
    dn.warning = dn.phase === 'day' && dn.phaseTimeLeft <= DAY_NIGHT.warningSec;
  }
}

function spawnLastStandWave(state: GameState, waveNum: number, front: WaveFront): void {
  const target = state.buildings.find((b) => b.side === 'player') ?? {
    x: state.map.width / 2,
    y: state.map.height / 2,
  };
  const spawnAtEdge = (edge: 'north' | 'south'): void => {
    const margin = 1.1 * WORLD_SCALE.map;
    const y = edge === 'north' ? margin : state.map.height - margin;
    const heading = edge === 'north' ? Math.PI / 2 : -Math.PI / 2;
    const runners = Math.min(6, 3 + Math.floor(waveNum * 0.7));
    const spitters = waveNum >= 3 ? Math.min(2, Math.floor((waveNum - 1) / 2)) : 0;

    const add = (kind: 'runner' | 'spitter', idx: number, total: number): void => {
      const def = UNIT_DEFS[kind];
      const spreadX = (3.5 + ((idx + 0.5) / Math.max(1, total)) * 5.0) * WORLD_SCALE.map;
      const pos = clampWalkable(state, spreadX, y);
      state.units.push({
        id: state.nextId++,
        side: 'enemy',
        kind,
        homeBuildingId: null,
        rally: { x: target.x, y: target.y },
        x: pos.x,
        y: pos.y,
        hp: def.hp,
        maxHp: def.hp,
        heading,
        anim: 'walk',
        animTime: 0,
        attackCd: 0,
        mineTimer: 0,
      });
    };
    for (let i = 0; i < runners; i++) add('runner', i, runners);
    for (let i = 0; i < spitters; i++) add('spitter', i, spitters);
  };

  if (front === 'north' || front === 'both') spawnAtEdge('north');
  if (front === 'south' || front === 'both') spawnAtEdge('south');
}

function updateWaves(state: GameState, dt: number): void {
  const w = state.wave;
  if (!w) return;
  w.timeUntilNext -= dt;
  if (w.timeUntilNext <= 0) {
    spawnLastStandWave(state, w.nextWave, w.nextFront);
    w.nextWave += 1;
    w.nextFront = waveFrontFor(w.nextWave);
    w.timeUntilNext = LAST_STAND.waveIntervalSec;
    w.warning = false;
  } else {
    w.warning = w.timeUntilNext <= LAST_STAND.warningSec;
  }
}

/** Advance the mission simulation by `dt` seconds (fixed-timestep safe). */
export function stepMission(state: GameState, dt: number, runAi = true): void {
  if (state.paused || state.outcome !== 'playing') return;

  state.time += dt;
  updateDayNight(state, dt);
  updateWaves(state, dt);
  if (runAi) stepEnemyAI(state, dt);

  updateStrikes(state, dt);
  updateBuildings(state, dt);
  updateNeutralPads(state, dt);
  updateWorkers(state, dt);
  updateCombatUnits(state, dt);
  cleanupDestroyed(state, dt);
  evaluateOutcome(state);
}
