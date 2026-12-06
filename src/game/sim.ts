/**
 * Pure deterministic mission simulation (`createMission`, `applyCommand`,
 * `stepMission`). Zero Canvas or DOM dependencies.
 */
import { stepEnemyAI } from './ai';
import {
  BUILDING_DEFS,
  HQ_TIERS,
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
  allowedBuildingsForPad,
} from './defs';
import { levelOneMap, walkable } from './map';
import { findNextWaypoint } from './path';
import type {
  Building,
  Command,
  GameState,
  MissionRating,
  Pad,
  ResourceCost,
  ResourceNode,
  Side,
  Unit,
  UnitKind,
  Vec2,
} from './types';

const AGGRO_RADIUS = 4.2;
const CLAIM_RADIUS = 1.9;
const CLAIM_RATE = 0.35; // ~2.9s to claim a neutral pad

export const otherSide = (side: Side): Side => (side === 'player' ? 'enemy' : 'player');

export function getUnitCap(state: GameState, side: Side): number {
  const tier = state.sides[side].hqTier;
  return HQ_TIERS[tier]?.cap ?? 10;
}

/** Alive units + units currently queued for training. */
export function getUnitCount(state: GameState, side: Side): number {
  let count = 0;
  for (const u of state.units) {
    if (u.side === side) count++;
  }
  for (const b of state.buildings) {
    if (b.side === side) count += b.trainQueue.length;
  }
  return count;
}

export function getQueuedCount(state: GameState, side: Side, kind: UnitKind): number {
  let count = 0;
  for (const b of state.buildings) {
    if (b.side !== side) continue;
    for (const q of b.trainQueue) {
      if (q === kind) count++;
    }
  }
  return count;
}

export function hasCompletedBuilding(
  state: GameState,
  side: Side,
  kind: Building['kind'],
): boolean {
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

  // Search expanding ring for nearest walkable tile center.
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

/** Initialize Level 1 with symmetric HQs, starting workers, pads, nodes, and rally flags. */
export function createMission(): GameState {
  const layout = levelOneMap();
  let nextId = 1;
  const alloc = (): number => nextId++;

  const pads: Pad[] = layout.pads.map((p) => ({
    id: alloc(),
    kind: p.kind,
    owner: p.owner,
    x: p.x,
    y: p.y,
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

  const hqDef = BUILDING_DEFS.hq;
  const buildings: Building[] = [
    {
      id: alloc(),
      side: 'player',
      kind: 'hq',
      padId: null,
      x: layout.playerHq.x,
      y: layout.playerHq.y,
      hp: hqDef.hp,
      maxHp: hqDef.hp,
      progress: 1,
      buildTime: 0,
      trainQueue: [],
      trainTimer: 0,
      attackCd: 0,
      turretHeading: -Math.PI / 2,
      animTime: 0,
    },
    {
      id: alloc(),
      side: 'enemy',
      kind: 'hq',
      padId: null,
      x: layout.enemyHq.x,
      y: layout.enemyHq.y,
      hp: hqDef.hp,
      maxHp: hqDef.hp,
      progress: 1,
      buildTime: 0,
      trainQueue: [],
      trainTimer: 0,
      attackCd: 0,
      turretHeading: Math.PI / 2,
      animTime: 0,
    },
  ];

  const workerDef = UNIT_DEFS.worker;
  const makeWorker = (side: Side, x: number, y: number): Unit => ({
    id: alloc(),
    side,
    kind: 'worker',
    x,
    y,
    hp: workerDef.hp,
    maxHp: workerDef.hp,
    heading: side === 'player' ? -Math.PI / 2 : Math.PI / 2,
    anim: 'idle',
    animTime: 0,
    attackCd: 0,
    mineTimer: 0,
  });

  const units: Unit[] = [
    makeWorker('player', 3.5, 17.6),
    makeWorker('player', 7.5, 17.6),
    makeWorker('enemy', 8.5, 2.4),
    makeWorker('enemy', 4.5, 2.4),
  ];

  const flags = [
    { side: 'player' as const, kind: 'trooper' as const, x: 4.5, y: 13.8 },
    { side: 'player' as const, kind: 'walker' as const, x: 6.8, y: 13.8 },
    { side: 'enemy' as const, kind: 'runner' as const, x: 7.5, y: 6.2 },
    { side: 'enemy' as const, kind: 'spitter' as const, x: 5.2, y: 6.2 },
  ];

  return {
    map: layout.map,
    time: 0,
    timeLimit: MISSION_TIME_LIMIT_SEC,
    paused: false,
    outcome: 'playing',
    rating: null,
    nextId,
    sides: {
      player: { ore: STARTING_ORE, cores: STARTING_CORES, strikeCd: 0, hqTier: 0 },
      enemy: { ore: STARTING_ORE, cores: STARTING_CORES, strikeCd: 0, hqTier: 0 },
    },
    pads,
    nodes,
    buildings,
    units,
    flags,
    tracers: [],
    strikes: [],
    deaths: [],
  };
}

/** Validate and apply a player or AI command (works while tactically paused). */
export function applyCommand(state: GameState, side: Side, cmd: Command): boolean {
  if (state.outcome !== 'playing') return false;

  switch (cmd.type) {
    case 'togglePause': {
      state.paused = !state.paused;
      return true;
    }

    case 'moveFlag': {
      if (!SIDE_COMBAT_UNITS[side].includes(cmd.kind)) return false;
      const flag = state.flags.find((f) => f.side === side && f.kind === cmd.kind);
      if (!flag) return false;
      const pos = clampWalkable(state, cmd.x, cmd.y);
      flag.x = pos.x;
      flag.y = pos.y;
      return true;
    }

    case 'build': {
      const pad = state.pads.find((p) => p.id === cmd.padId);
      if (!pad || pad.owner !== side || pad.buildingId !== null) return false;
      if (!allowedBuildingsForPad(pad.kind).includes(cmd.kind)) return false;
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
        trainQueue: [],
        trainTimer: 0,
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
      if (!b || b.kind === 'hq') return false;

      const def = BUILDING_DEFS[b.kind];
      state.sides[side].ore += Math.floor(def.cost.ore * SELL_REFUND_RATE);
      state.sides[side].cores += Math.floor(def.cost.cores * SELL_REFUND_RATE);
      state.buildings.splice(idx, 1);
      pad.buildingId = null;
      return true;
    }

    case 'train': {
      if (cmd.kind !== 'worker' && !SIDE_COMBAT_UNITS[side].includes(cmd.kind)) return false;
      if (getUnitCount(state, side) >= getUnitCap(state, side)) return false;
      const def = UNIT_DEFS[cmd.kind];
      if (!canAfford(state, side, def.cost)) return false;

      // Pick the completed producer with the shortest queue.
      let producer: Building | null = null;
      for (const b of state.buildings) {
        if (b.side !== side || b.kind !== def.producer || b.progress < 1) continue;
        if (!producer || b.trainQueue.length < producer.trainQueue.length) {
          producer = b;
        }
      }
      if (!producer) return false;
      spend(state, side, def.cost);
      producer.trainQueue.push(cmd.kind);
      return true;
    }

    case 'upgradeHq': {
      const s = state.sides[side];
      const tierInfo = HQ_TIERS[s.hqTier];
      if (!tierInfo || !tierInfo.upgradeCost) return false;
      if (!canAfford(state, side, tierInfo.upgradeCost)) return false;
      spend(state, side, tierInfo.upgradeCost);
      s.hqTier += 1;
      return true;
    }

    case 'castStrike': {
      const s = state.sides[side];
      if (s.strikeCd > 0) return false;
      s.strikeCd = ORBITAL_STRIKE.cooldown;
      state.strikes.push({
        id: state.nextId++,
        side,
        x: Math.max(0.5, Math.min(state.map.width - 0.5, cmd.x)),
        y: Math.max(0.5, Math.min(state.map.height - 0.5, cmd.y)),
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
    if (b.progress < 1) {
      b.progress = Math.min(1, b.progress + dt / Math.max(0.1, b.buildTime));
      continue;
    }

    // Unit training queue.
    const nextKind = b.trainQueue[0];
    if (nextKind) {
      const def = UNIT_DEFS[nextKind];
      b.trainTimer += dt;
      if (b.trainTimer >= def.trainTime) {
        b.trainTimer = 0;
        b.trainQueue.shift();
        const spawnDir = b.side === 'player' ? -1 : 1;
        const pos = clampWalkable(
          state,
          b.x + Math.sin(b.id * 3 + state.time) * 0.4,
          b.y + spawnDir * 0.9,
        );
        state.units.push({
          id: state.nextId++,
          side: b.side,
          kind: nextKind,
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

    // Tower & HQ defensive weapons.
    const bDef = BUILDING_DEFS[b.kind];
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
  for (const side of ['player', 'enemy'] as const) {
    const sideWorkers = state.units.filter(
      (u) => u.side === side && u.kind === 'worker' && u.hp > 0,
    );
    const oreNodes = state.nodes.filter(
      (n) =>
        n.kind === 'ore' &&
        (side === 'player' ? n.y > state.map.height / 2 : n.y < state.map.height / 2),
    );
    const activeCoreNodes = state.nodes.filter((n) => {
      if (n.kind !== 'core' || n.padId === null) return false;
      const pad = state.pads.find((p) => p.id === n.padId);
      if (!pad || pad.owner !== side || pad.buildingId === null) return false;
      const b = state.buildings.find((bld) => bld.id === pad.buildingId);
      return b !== undefined && b.kind === 'extractor' && b.progress >= 1;
    });

    sideWorkers.forEach((w, idx) => {
      const def = UNIT_DEFS.worker;
      // Assign every 3rd worker (or the 2nd worker if only 2 exist) to Cores once an Extractor is ready.
      const mineCore = activeCoreNodes.length > 0 && idx % 2 === 1;
      const targetNode = mineCore
        ? activeCoreNodes[idx % activeCoreNodes.length]
        : oreNodes[idx % Math.max(1, oreNodes.length)];
      if (!targetNode) return;

      const dist = Math.hypot(targetNode.x - w.x, targetNode.y - w.y);
      if (dist <= 1.05) {
        w.heading = Math.atan2(targetNode.y - w.y, targetNode.x - w.x);
        w.anim = 'mine';
        w.animTime += dt;
        w.mineTimer += dt;
        const cycle = mineCore ? MINE_CYCLE_CORE_SEC : MINE_CYCLE_ORE_SEC;
        if (w.mineTimer >= cycle) {
          w.mineTimer -= cycle;
          if (mineCore) state.sides[side].cores += MINE_YIELD_CORE;
          else state.sides[side].ore += MINE_YIELD_ORE;
        }
      } else {
        const wp = findNextWaypoint(state.map, w, targetNode);
        if (wp) {
          const dx = wp.x - w.x;
          const dy = wp.y - w.y;
          const len = Math.hypot(dx, dy) || 1;
          const step = Math.min(len, def.speed * dt);
          w.x += (dx / len) * step;
          w.y += (dy / len) * step;
          w.heading = Math.atan2(dy, dx);
          w.anim = 'walk';
          w.animTime += dt;
        }
      }
    });
  }
}

function updateCombatUnits(state: GameState, dt: number): void {
  for (const u of state.units) {
    if (u.kind === 'worker' || u.hp <= 0) continue;
    const def = UNIT_DEFS[u.kind];
    if (u.attackCd > 0) u.attackCd = Math.max(0, u.attackCd - dt);

    const enemy = otherSide(u.side);
    const flag = state.flags.find((f) => f.side === u.side && f.kind === u.kind);

    // Find nearest enemy unit or building within aggro/weapon range.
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
      // Slightly prefer enemy combat units over buildings unless the building is much closer.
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

    // Move toward aggro target or rally flag.
    const dest = targetPos ?? flag;
    if (!dest) {
      u.anim = 'idle';
      u.animTime += dt;
      continue;
    }
    const distToDest = Math.hypot(dest.x - u.x, dest.y - u.y);
    if (!targetPos && distToDest <= 0.75) {
      u.anim = 'idle';
      u.animTime += dt;
      continue;
    }

    const wp = findNextWaypoint(state.map, u, dest);
    if (wp) {
      const dx = wp.x - u.x;
      const dy = wp.y - u.y;
      const len = Math.hypot(dx, dy) || 1;
      const step = Math.min(len, def.speed * dt);
      const nx = u.x + (dx / len) * step;
      const ny = u.y + (dy / len) * step;
      if (walkable(state.map, nx, ny)) {
        u.x = nx;
        u.y = ny;
      }
      u.heading = Math.atan2(dy, dx);
      u.anim = 'walk';
      u.animTime += dt;
    } else {
      u.anim = 'idle';
      u.animTime += dt;
    }
  }

  // Soft unit separation so squads fan out naturally around flags and chokepoints.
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
      spriteId: b.kind,
      side: b.side,
      x: b.x,
      y: b.y,
      elapsed: 0,
      duration: 0.45,
    });
    if (b.padId !== null) {
      const pad = state.pads.find((p) => p.id === b.padId);
      if (pad) pad.buildingId = null;
    }
    state.buildings.splice(i, 1);
  }
  for (let i = state.tracers.length - 1; i >= 0; i--) {
    const t = state.tracers[i];
    if (!t) continue;
    t.ttl -= dt;
    if (t.ttl <= 0) state.tracers.splice(i, 1);
  }
  for (let i = state.deaths.length - 1; i >= 0; i--) {
    const d = state.deaths[i];
    if (!d) continue;
    d.elapsed += dt;
    if (d.elapsed >= d.duration) state.deaths.splice(i, 1);
  }
}

function evaluateOutcome(state: GameState): void {
  const playerHq = state.buildings.find((b) => b.side === 'player' && b.kind === 'hq');
  const enemyHq = state.buildings.find((b) => b.side === 'enemy' && b.kind === 'hq');

  if (!enemyHq) {
    state.outcome = 'victory';
    const timeLeftSec = Math.max(0, state.timeLimit - state.time);
    const hqHpFrac = playerHq ? Math.max(0, playerHq.hp / playerHq.maxHp) : 0;
    const neutralPadsHeld = state.pads.filter(
      (p) => p.kind === 'neutral' && p.owner === 'player',
    ).length;

    let stars: 1 | 2 | 3 = 1;
    if (hqHpFrac >= 0.65) stars = 2;
    if (stars === 2 && (timeLeftSec >= 45 || neutralPadsHeld >= 1)) stars = 3;
    const rating: MissionRating = { stars, timeLeftSec, hqHpFrac, neutralPadsHeld };
    state.rating = rating;
  } else if (!playerHq || state.time >= state.timeLimit) {
    state.outcome = 'defeat';
    state.rating = {
      stars: 1,
      timeLeftSec: Math.max(0, state.timeLimit - state.time),
      hqHpFrac: playerHq ? Math.max(0, playerHq.hp / playerHq.maxHp) : 0,
      neutralPadsHeld: state.pads.filter((p) => p.kind === 'neutral' && p.owner === 'player')
        .length,
    };
  }
}

/** Advance the mission simulation by `dt` seconds (fixed-timestep safe). */
export function stepMission(state: GameState, dt: number, runAi = true): void {
  if (state.paused || state.outcome !== 'playing') return;

  state.time += dt;
  if (runAi) stepEnemyAI(state, dt);

  updateStrikes(state, dt);
  updateBuildings(state, dt);
  updateNeutralPads(state, dt);
  updateWorkers(state, dt);
  updateCombatUnits(state, dt);
  cleanupDestroyed(state, dt);
  evaluateOutcome(state);
}
