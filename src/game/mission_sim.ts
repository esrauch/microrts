/**
 * Pure headless simulation for the sneaky-hero single-player RTS campaign
 * (Mission 2: "Prison Break" vertical slice).
 * Zero Canvas, DOM, or rendering imports.
 */
import {
  DEFAULT_LOADOUT,
  MISSION_UNIT_DEFS,
  SUIT_GEAR_DEFS,
  WEAPON_GEAR_DEFS,
  getAbilitySpec,
} from './loadout';
import { walkable, type GameMap } from './map';
import type {
  AbilitySlot,
  Difficulty,
  HeroLoadout,
  MissionCommand,
  MissionState,
  MissionUnit,
  MissionUnitKind,
  Vec2,
} from './mission_types';
import { findNextWaypoint, stepToward } from './path';
import { buildPrisonBreakLayout } from './prison_break';

const DIFFICULTY_SCALE: Record<Difficulty, { hp: number; dmg: number }> = {
  standard: { hp: 1.0, dmg: 1.0 },
  hard: { hp: 1.25, dmg: 1.2 },
  brutal: { hp: 1.5, dmg: 1.4 },
};

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

/** Distance from point `(px, py)` to line segment `(x1, y1)-(x2, y2)`. */
function distToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / lenSq));
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

/** Clamp world coordinates to the nearest walkable tile (bounded spiral). */
export function nearestWalkable(map: GameMap, x: number, y: number): Vec2 {
  const cx = Math.max(0.5, Math.min(map.width - 0.5, x));
  const cy = Math.max(0.5, Math.min(map.height - 0.5, y));
  if (walkable(map, cx, cy)) return { x: cx, y: cy };
  const bx = Math.floor(cx);
  const by = Math.floor(cy);
  for (let r = 1; r <= 7; r++) {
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

export function getHero(mission: MissionState): MissionUnit | null {
  return mission.units.find((u) => u.isHero && u.hp > 0) ?? null;
}

export function getHackedUnit(mission: MissionState): MissionUnit | null {
  if (mission.hero.hackedUnitId === null) return null;
  return mission.units.find((u) => u.id === mission.hero.hackedUnitId && u.hp > 0) ?? null;
}

export function isNearArmoryBox(mission: MissionState): boolean {
  const hero = getHero(mission);
  if (!hero) return false;
  return mission.armoryBoxes.some((b) => dist(hero.x, hero.y, b.x, b.y) <= b.radius + 1.2);
}

function setBanner(
  mission: MissionState,
  text: string,
  tone: 'info' | 'good' | 'warn' = 'info',
  duration = 4.2,
): void {
  mission.banner = { text, tone, remaining: duration };
}

function spawnUnit(
  mission: MissionState,
  opts: {
    side: 'player' | 'enemy';
    kind: MissionUnitKind;
    x: number;
    y: number;
    isHero?: boolean;
    isAllyWave?: boolean;
    laneIndex?: number;
    outpostId?: string | null;
    cellId?: string | null;
    patrol?: readonly Vec2[];
  },
): MissionUnit {
  const def = MISSION_UNIT_DEFS[opts.kind];
  const scale = opts.side === 'enemy' ? DIFFICULTY_SCALE[mission.difficulty] : { hp: 1, dmg: 1 };
  const suitDef = SUIT_GEAR_DEFS[mission.loadout.suit];
  const maxHp = opts.isHero ? suitDef.maxHp : Math.round(def.hp * scale.hp);
  const pos =
    def.isAir || def.isStatic
      ? { x: opts.x, y: opts.y }
      : nearestWalkable(mission.map, opts.x, opts.y);

  const unit: MissionUnit = {
    id: mission.nextId++,
    side: opts.side,
    kind: opts.kind,
    isStatic: def.isStatic ?? false,
    isAir: def.isAir ?? false,
    isStructure: def.isStructure ?? false,
    isHero: opts.isHero ?? false,
    hacked: false,
    isAllyWave: opts.isAllyWave ?? false,
    outpostId: opts.outpostId ?? null,
    cellId: opts.cellId ?? null,
    x: pos.x,
    y: pos.y,
    hp: maxHp,
    maxHp,
    shield: 0,
    maxShield: 0,
    heading: opts.side === 'player' ? -Math.PI / 2 : Math.PI / 2,
    anim: 'idle',
    animTime: 0,
    attackCd: 0.2,
    empTimer: 0,
    detectRadius: def.detectRadius ?? 0,
    ...(opts.patrol ? { patrol: opts.patrol } : {}),
    patrolIndex: 0,
    moveGoal: null,
    targetId: null,
    laneIndex: opts.laneIndex ?? 0,
    spawnTimer: opts.kind === 'barracks' ? 14 : opts.kind === 'factory' ? 18 : 0,
    guardPos: { x: pos.x, y: pos.y },
  };
  mission.units.push(unit);
  return unit;
}

/** Save a clean JSON checkpoint snapshot of the mission state. */
export function saveCheckpoint(mission: MissionState, label: string): void {
  const copy: MissionState = { ...mission, checkpoint: null };
  mission.checkpoint = { label, json: JSON.stringify(copy) };
}

/** Restore the last saved checkpoint in-place (preserving the checkpoint itself for retries). */
export function restoreCheckpoint(mission: MissionState): boolean {
  if (!mission.checkpoint) return false;
  const saved = mission.checkpoint;
  const parsed = JSON.parse(saved.json) as MissionState;
  mission.loadout = parsed.loadout;
  mission.hero = parsed.hero;
  mission.calldown = parsed.calldown;
  mission.units = parsed.units;
  mission.laserGates = parsed.laserGates;
  mission.outposts = parsed.outposts;
  mission.cells = parsed.cells;
  mission.armoryBoxes = parsed.armoryBoxes;
  mission.pickups = parsed.pickups;
  mission.tracers = parsed.tracers;
  mission.effects = parsed.effects;
  mission.pendingStrikes = parsed.pendingStrikes;
  mission.deaths = parsed.deaths;
  mission.waveTimer = parsed.waveTimer;
  mission.waveCount = parsed.waveCount;
  mission.camera = parsed.camera;
  mission.time = parsed.time;
  mission.kills = parsed.kills;
  mission.nukeKills = parsed.nukeKills;
  mission.hackKills = parsed.hackKills;
  mission.paused = false;
  mission.outcome = 'playing';
  mission.nextId = parsed.nextId;
  mission.rngState = parsed.rngState;
  mission.checkpoint = saved;
  setBanner(mission, `Checkpoint restored: ${saved.label}`, 'info', 3.5);
  return true;
}

/** Create Mission 2: "Prison Break" (Breakout vertical slice). */
export function createPrisonBreakMission(
  difficulty: Difficulty = 'standard',
  loadout: HeroLoadout = DEFAULT_LOADOUT,
): MissionState {
  const layout = buildPrisonBreakLayout();
  const mission: MissionState = {
    id: 'prison_break',
    title: 'Mission 2 · Prison Break',
    difficulty,
    map: layout.map,
    laneWaypoints: layout.laneWaypoints,
    loadout: { ...loadout },
    hero: {
      energy: 120,
      maxEnergy: 120,
      cooldowns: [0, 0, 0, 0],
      shieldTimer: 0,
      detected: false,
      revealTimer: 0,
      hackedUnitId: null,
    },
    calldown: {
      kind: 'orbital',
      charges: 1,
      maxCharges: 1,
      cdTimer: 0,
      cooldown: 38,
    },
    units: [],
    laserGates: layout.laserGates.map((g) => ({ ...g })),
    outposts: layout.outposts.map((o) => ({ ...o })),
    cells: layout.cells.map((c) => ({ ...c })),
    armoryBoxes: layout.armoryBoxes.map((b) => ({ ...b })),
    pickups: layout.pickups.map((p, idx) => ({
      id: idx + 1,
      kind: p.kind,
      x: p.x,
      y: p.y,
      amount: p.amount,
      collected: false,
    })),
    tracers: [],
    effects: [],
    pendingStrikes: [],
    deaths: [],
    waveTimer: 22,
    waveInterval: 24,
    waveCount: 0,
    camera: { x: layout.heroSpawn.x, y: layout.heroSpawn.y - 5 },
    time: 0,
    kills: 0,
    nukeKills: 0,
    hackKills: 0,
    paused: false,
    outcome: 'playing',
    nextId: 100,
    rngState: 0x13579bdf,
    banner: {
      text: 'Cloaked! Stay out of red detector rings & clear the road for Allied waves.',
      tone: 'info',
      remaining: 6.0,
    },
    checkpoint: null,
  };

  // Spawn the Spec-Ops Hero
  spawnUnit(mission, {
    side: 'player',
    kind: 'hero',
    x: layout.heroSpawn.x,
    y: layout.heroSpawn.y,
    isHero: true,
  });

  // Spawn all handcrafted map structures, patrols & defenders
  for (const spec of layout.units) {
    spawnUnit(mission, {
      side: spec.side,
      kind: spec.kind,
      x: spec.x,
      y: spec.y,
      outpostId: spec.outpostId ?? null,
      cellId: spec.cellId ?? null,
      ...(spec.patrol ? { patrol: spec.patrol } : {}),
    });
  }

  // Launch opening Allied wave immediately so the lane feels alive right away
  spawnAlliedWave(mission);
  saveCheckpoint(mission, 'Mission Start');
  return mission;
}

/** Spawn an autonomous Allied wave at the furthest captured outpost (or Allied Base). */
function spawnAlliedWave(mission: MissionState): void {
  let spawnLane = 0;
  for (const op of mission.outposts) {
    if (op.captured && op.spawnLaneIndex > spawnLane) {
      spawnLane = op.spawnLaneIndex;
    }
  }
  const origin = mission.laneWaypoints[spawnLane] ?? { x: 18, y: 86 };
  const hasOutpost1 = mission.outposts[0]?.captured ?? false;
  const freedA = mission.cells.find((c) => c.id === 'cell_a')?.freed ?? false;
  const freedB = mission.cells.find((c) => c.id === 'cell_b')?.freed ?? false;

  const roster: MissionUnitKind[] = ['trooper', 'trooper', 'trooper', 'trooper', 'medic'];
  if (hasOutpost1) roster.push('shotgun', 'shotgun', 'medic');
  if (freedA) roster.push('walker');
  if (freedB) roster.push('tank');

  // Cap live allied wave units so battles stay readable and fast
  const aliveAllies = mission.units.filter(
    (u) => u.side === 'player' && u.isAllyWave && u.hp > 0,
  ).length;
  if (aliveAllies >= 22) return;

  mission.waveCount += 1;
  for (let i = 0; i < roster.length; i++) {
    const kind = roster[i];
    if (!kind) continue;
    const col = (i % 4) - 1.5;
    const row = Math.floor(i / 4);
    spawnUnit(mission, {
      side: 'player',
      kind,
      x: origin.x + col * 1.4,
      y: origin.y + row * 1.2,
      isAllyWave: true,
      laneIndex: Math.min(mission.laneWaypoints.length - 1, spawnLane + 1),
    });
  }
}

/** Find nearest enemy unit to `(x, y)` within `maxRadius`, optionally requiring hackable. */
export function findNearestEnemy(
  mission: MissionState,
  x: number,
  y: number,
  maxRadius: number,
  opts?: { hackableOnly?: boolean; fromX?: number; fromY?: number; maxCastRange?: number },
): MissionUnit | null {
  let best: MissionUnit | null = null;
  let bestD = maxRadius;
  for (const u of mission.units) {
    if (u.side !== 'enemy' || u.hp <= 0) continue;
    if (opts?.hackableOnly && !MISSION_UNIT_DEFS[u.kind].hackable) continue;
    if (
      opts?.fromX !== undefined &&
      opts.fromY !== undefined &&
      opts.maxCastRange !== undefined &&
      dist(opts.fromX, opts.fromY, u.x, u.y) > opts.maxCastRange + MISSION_UNIT_DEFS[u.kind].radius
    ) {
      continue;
    }
    const d = dist(x, y, u.x, u.y);
    if (d <= bestD + MISSION_UNIT_DEFS[u.kind].radius) {
      bestD = d;
      best = u;
    }
  }
  return best;
}

function dealDamage(
  mission: MissionState,
  target: MissionUnit,
  rawDmg: number,
  source: 'hero' | 'hacked' | 'nuke' | 'other',
): boolean {
  if (target.hp <= 0) return false;
  let dmg = rawDmg;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, dmg);
    target.shield -= absorbed;
    dmg -= absorbed;
  }
  if (dmg > 0) target.hp -= dmg;
  if (target.hp <= 0) {
    target.hp = 0;
    const def = MISSION_UNIT_DEFS[target.kind];
    mission.deaths.push({
      id: mission.nextId++,
      spriteId: def.spriteId,
      side: target.side,
      x: target.x,
      y: target.y,
      elapsed: 0,
      duration: target.isStructure ? 0.95 : 0.65,
    });
    if (target.side === 'enemy') {
      mission.kills += 1;
      if (source === 'nuke') mission.nukeKills += 1;
      if (source === 'hacked') mission.hackKills += 1;
    }
    if (mission.hero.hackedUnitId === target.id) {
      mission.hero.hackedUnitId = null;
    }
    return true;
  }
  return false;
}

function applySplash(
  mission: MissionState,
  attackerSide: 'player' | 'enemy',
  x: number,
  y: number,
  radius: number,
  damage: number,
  source: 'hero' | 'hacked' | 'nuke' | 'other',
): number {
  let kills = 0;
  for (const u of mission.units) {
    if (u.hp <= 0 || u.side === attackerSide) continue;
    if (dist(x, y, u.x, u.y) <= radius + MISSION_UNIT_DEFS[u.kind].radius) {
      if (dealDamage(mission, u, damage, source)) kills++;
    }
  }
  return kills;
}

/** Issue a player command (move, attack, ability, calldown, hacked unit order, loadout swap). */
export function issueMissionCommand(mission: MissionState, cmd: MissionCommand): boolean {
  if (cmd.type === 'togglePause') {
    mission.paused = !mission.paused;
    return true;
  }
  if (cmd.type === 'reloadCheckpoint') {
    return restoreCheckpoint(mission);
  }
  if (mission.outcome !== 'playing') return false;

  const hero = getHero(mission);
  if (!hero) return false;

  if (cmd.type === 'swapLoadout') {
    if (!isNearArmoryBox(mission)) return false;
    const prevRatio = hero.hp / Math.max(1, hero.maxHp);
    mission.loadout = { ...cmd.loadout };
    const newSuit = SUIT_GEAR_DEFS[mission.loadout.suit];
    hero.maxHp = newSuit.maxHp;
    hero.hp = Math.max(1, Math.round(hero.maxHp * prevRatio));
    setBanner(
      mission,
      `Loadout: ${WEAPON_GEAR_DEFS[cmd.loadout.weapon].name} · ${newSuit.name}`,
      'good',
      3.2,
    );
    return true;
  }

  if (cmd.type === 'moveHero') {
    hero.moveGoal = nearestWalkable(mission.map, cmd.x, cmd.y);
    hero.targetId = null;
    return true;
  }

  if (cmd.type === 'attackTarget') {
    const t = mission.units.find((u) => u.id === cmd.targetId && u.side === 'enemy' && u.hp > 0);
    if (!t) return false;
    hero.targetId = t.id;
    hero.moveGoal = null;
    return true;
  }

  if (cmd.type === 'orderHacked') {
    const hacked = getHackedUnit(mission);
    if (!hacked) return false;
    if (cmd.targetId !== undefined) {
      const t = mission.units.find((u) => u.id === cmd.targetId && u.side === 'enemy' && u.hp > 0);
      if (t) {
        hacked.targetId = t.id;
        hacked.moveGoal = null;
        return true;
      }
    }
    hacked.moveGoal = hacked.isAir
      ? { x: cmd.x, y: cmd.y }
      : nearestWalkable(mission.map, cmd.x, cmd.y);
    hacked.targetId = null;
    return true;
  }

  if (cmd.type === 'calldown') {
    if (mission.calldown.charges < 1) return false;
    const maxRange = mission.calldown.kind === 'nuke' ? 15.5 : 14.0;
    const d = dist(hero.x, hero.y, cmd.x, cmd.y);
    const tx = d <= maxRange ? cmd.x : hero.x + ((cmd.x - hero.x) / d) * maxRange;
    const ty = d <= maxRange ? cmd.y : hero.y + ((cmd.y - hero.y) / d) * maxRange;
    const clampedX = Math.max(1, Math.min(mission.map.width - 1, tx));
    const clampedY = Math.max(1, Math.min(mission.map.height - 1, ty));

    if (mission.calldown.charges >= mission.calldown.maxCharges) {
      mission.calldown.cdTimer = mission.calldown.cooldown;
    }
    mission.calldown.charges -= 1;
    hero.heading = Math.atan2(clampedY - hero.y, clampedX - hero.x);

    if (mission.calldown.kind === 'nuke') {
      mission.pendingStrikes.push({
        id: mission.nextId++,
        kind: 'nuke',
        x: clampedX,
        y: clampedY,
        radius: 5.6,
        damage: 500,
        elapsed: 0,
        delay: 2.4,
      });
      setBanner(mission, '☢ NUCLEAR LAUNCH DETECTED — 2.4s to impact!', 'warn', 2.8);
    } else {
      mission.pendingStrikes.push({
        id: mission.nextId++,
        kind: 'orbital',
        x: clampedX,
        y: clampedY,
        radius: 3.4,
        damage: 220,
        elapsed: 0,
        delay: 0.85,
      });
      setBanner(mission, 'Orbital Strike inbound!', 'info', 2.0);
    }
    return true;
  }

  if (cmd.type === 'useAbility') {
    return executeHeroAbility(mission, hero, cmd.slot, cmd.x, cmd.y, cmd.targetId);
  }

  return false;
}

function executeHeroAbility(
  mission: MissionState,
  hero: MissionUnit,
  slot: AbilitySlot,
  tx: number,
  ty: number,
  targetId?: number,
): boolean {
  const spec = getAbilitySpec(mission.loadout, slot);
  if (mission.hero.cooldowns[slot] > 0 || mission.hero.energy < spec.energyCost) return false;

  const spend = (): void => {
    mission.hero.energy = Math.max(0, mission.hero.energy - spec.energyCost);
    mission.hero.cooldowns[slot] = spec.cooldown;
  };

  if (spec.id === 'snipe') {
    const target =
      (targetId !== undefined
        ? mission.units.find(
            (u) =>
              u.id === targetId &&
              u.side === 'enemy' &&
              u.hp > 0 &&
              dist(hero.x, hero.y, u.x, u.y) <= spec.range + MISSION_UNIT_DEFS[u.kind].radius,
          )
        : null) ??
      findNearestEnemy(mission, tx, ty, 3.8, {
        fromX: hero.x,
        fromY: hero.y,
        maxCastRange: spec.range,
      });
    if (!target) return false;
    spend();
    hero.heading = Math.atan2(target.y - hero.y, target.x - hero.x);
    hero.anim = 'attack';
    dealDamage(mission, target, 160, 'hero');
    mission.tracers.push({
      id: mission.nextId++,
      x1: hero.x,
      y1: hero.y,
      x2: target.x,
      y2: target.y,
      color: '#66f5ff',
      width: 3,
      ttl: 0.28,
      maxTtl: 0.28,
    });
    return true;
  }

  if (spec.id === 'blade_dash') {
    const d = dist(hero.x, hero.y, tx, ty);
    const scale = d > spec.range && d > 1e-4 ? spec.range / d : 1;
    const dest = nearestWalkable(
      mission.map,
      hero.x + (tx - hero.x) * scale,
      hero.y + (ty - hero.y) * scale,
    );
    spend();
    const ox = hero.x;
    const oy = hero.y;
    hero.heading = Math.atan2(dest.y - oy, dest.x - ox);
    hero.x = dest.x;
    hero.y = dest.y;
    hero.moveGoal = null;
    hero.anim = 'attack';
    for (const u of mission.units) {
      if (u.side !== 'enemy' || u.hp <= 0) continue;
      if (
        distToSegment(u.x, u.y, ox, oy, dest.x, dest.y) <=
        spec.radius + MISSION_UNIT_DEFS[u.kind].radius
      ) {
        dealDamage(mission, u, 125, 'hero');
      }
    }
    mission.tracers.push({
      id: mission.nextId++,
      x1: ox,
      y1: oy,
      x2: dest.x,
      y2: dest.y,
      color: '#56fff2',
      width: 4,
      ttl: 0.24,
      maxTtl: 0.24,
    });
    mission.effects.push({
      id: mission.nextId++,
      kind: 'blink',
      x: dest.x,
      y: dest.y,
      radius: spec.radius,
      elapsed: 0,
      duration: 0.35,
    });
    return true;
  }

  if (spec.id === 'rail_pierce') {
    const dx = tx - hero.x;
    const dy = ty - hero.y;
    const len = Math.max(1e-4, Math.hypot(dx, dy));
    const endX = Math.max(0.5, Math.min(mission.map.width - 0.5, hero.x + (dx / len) * spec.range));
    const endY = Math.max(
      0.5,
      Math.min(mission.map.height - 0.5, hero.y + (dy / len) * spec.range),
    );
    spend();
    hero.heading = Math.atan2(dy, dx);
    hero.anim = 'attack';
    for (const u of mission.units) {
      if (u.side !== 'enemy' || u.hp <= 0) continue;
      if (
        distToSegment(u.x, u.y, hero.x, hero.y, endX, endY) <=
        spec.radius + MISSION_UNIT_DEFS[u.kind].radius
      ) {
        dealDamage(mission, u, 155, 'hero');
      }
    }
    mission.tracers.push({
      id: mission.nextId++,
      x1: hero.x,
      y1: hero.y,
      x2: endX,
      y2: endY,
      color: '#7be8ff',
      width: 4,
      ttl: 0.3,
      maxTtl: 0.3,
    });
    return true;
  }

  if (spec.id === 'hack') {
    const target =
      (targetId !== undefined
        ? mission.units.find(
            (u) =>
              u.id === targetId &&
              u.side === 'enemy' &&
              u.hp > 0 &&
              MISSION_UNIT_DEFS[u.kind].hackable &&
              dist(hero.x, hero.y, u.x, u.y) <= spec.range + MISSION_UNIT_DEFS[u.kind].radius,
          )
        : null) ??
      findNearestEnemy(mission, tx, ty, 3.8, {
        hackableOnly: true,
        fromX: hero.x,
        fromY: hero.y,
        maxCastRange: spec.range,
      });
    if (!target) return false;
    spend();
    // Release/destroy any previously dominated unit (max 1 at a time)
    const prev = getHackedUnit(mission);
    if (prev) {
      dealDamage(mission, prev, prev.hp + prev.shield + 10, 'other');
    }
    target.side = 'player';
    target.hacked = true;
    target.empTimer = 0;
    target.moveGoal = null;
    target.targetId = null;
    target.hp = Math.min(target.maxHp, target.hp + Math.round(target.maxHp * 0.35));
    mission.hero.hackedUnitId = target.id;
    hero.heading = Math.atan2(target.y - hero.y, target.x - hero.x);
    mission.tracers.push({
      id: mission.nextId++,
      x1: hero.x,
      y1: hero.y,
      x2: target.x,
      y2: target.y,
      color: '#52ffe8',
      width: 2,
      ttl: 0.35,
      maxTtl: 0.35,
    });
    mission.effects.push({
      id: mission.nextId++,
      kind: 'hack',
      x: target.x,
      y: target.y,
      radius: 1.6,
      elapsed: 0,
      duration: 0.55,
    });
    setBanner(mission, `Hacked ${MISSION_UNIT_DEFS[target.kind].name}!`, 'good', 2.5);
    return true;
  }

  if (spec.id === 'c4') {
    const d = dist(hero.x, hero.y, tx, ty);
    const scale = d > spec.range && d > 1e-4 ? spec.range / d : 1;
    const cx = Math.max(1, Math.min(mission.map.width - 1, hero.x + (tx - hero.x) * scale));
    const cy = Math.max(1, Math.min(mission.map.height - 1, hero.y + (ty - hero.y) * scale));
    spend();
    hero.heading = Math.atan2(cy - hero.y, cx - hero.x);
    mission.pendingStrikes.push({
      id: mission.nextId++,
      kind: 'c4',
      x: cx,
      y: cy,
      radius: spec.radius,
      damage: 340,
      elapsed: 0,
      delay: 1.5,
    });
    setBanner(mission, 'C4 planted — 1.5s!', 'info', 1.8);
    return true;
  }

  if (spec.id === 'emp') {
    const d = dist(hero.x, hero.y, tx, ty);
    const scale = d > spec.range && d > 1e-4 ? spec.range / d : 1;
    const ex = Math.max(1, Math.min(mission.map.width - 1, hero.x + (tx - hero.x) * scale));
    const ey = Math.max(1, Math.min(mission.map.height - 1, hero.y + (ty - hero.y) * scale));
    spend();
    hero.heading = Math.atan2(ey - hero.y, ex - hero.x);
    for (const u of mission.units) {
      if (u.side !== 'enemy' || u.hp <= 0) continue;
      if (dist(ex, ey, u.x, u.y) <= spec.radius + MISSION_UNIT_DEFS[u.kind].radius) {
        u.empTimer = Math.max(u.empTimer, 4.5);
        dealDamage(mission, u, 45, 'hero');
      }
    }
    for (const g of mission.laserGates) {
      if (distToSegment(ex, ey, g.x1, g.y1, g.x2, g.y2) <= spec.radius + 0.6) {
        g.disabledTimer = Math.max(g.disabledTimer, 6.0);
      }
    }
    mission.effects.push({
      id: mission.nextId++,
      kind: 'emp',
      x: ex,
      y: ey,
      radius: spec.radius,
      elapsed: 0,
      duration: 0.55,
    });
    return true;
  }

  if (spec.id === 'blink') {
    const d = dist(hero.x, hero.y, tx, ty);
    const scale = d > spec.range && d > 1e-4 ? spec.range / d : 1;
    const rawX = hero.x + (tx - hero.x) * scale;
    const rawY = hero.y + (ty - hero.y) * scale;
    const dest = nearestWalkable(mission.map, rawX, rawY);
    spend();
    const ox = hero.x;
    const oy = hero.y;
    hero.x = dest.x;
    hero.y = dest.y;
    hero.heading = Math.atan2(dest.y - oy, dest.x - ox);
    hero.moveGoal = null;
    const suitDef = SUIT_GEAR_DEFS[mission.loadout.suit];
    if (suitDef.blinkShield > 0) {
      hero.maxShield = suitDef.blinkShield;
      hero.shield = suitDef.blinkShield;
      mission.hero.shieldTimer = 5.0;
    }
    mission.tracers.push({
      id: mission.nextId++,
      x1: ox,
      y1: oy,
      x2: dest.x,
      y2: dest.y,
      color: '#66f0ff',
      width: 2,
      ttl: 0.22,
      maxTtl: 0.22,
    });
    mission.effects.push({
      id: mission.nextId++,
      kind: 'blink',
      x: dest.x,
      y: dest.y,
      radius: 1.3,
      elapsed: 0,
      duration: 0.35,
    });
    return true;
  }

  return false;
}

/** Whether the Hero is currently revealed by any active enemy detector or laser alarm. */
export function isHeroDetected(mission: MissionState): boolean {
  const hero = getHero(mission);
  if (!hero) return false;
  if (mission.hero.revealTimer > 0) return true;
  for (const u of mission.units) {
    if (u.side !== 'enemy' || u.hp <= 0 || u.detectRadius <= 0 || u.empTimer > 0) continue;
    if (dist(hero.x, hero.y, u.x, u.y) <= u.detectRadius) return true;
  }
  return false;
}

function moveUnit(map: GameMap, u: MissionUnit, goal: Vec2, stepDist: number): void {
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
    } else {
      u.anim = 'idle';
    }
    return;
  }
  const wp = findNextWaypoint(map, u, goal);
  if (!wp) {
    u.anim = 'idle';
    return;
  }
  const px = u.x;
  const py = u.y;
  const moved = stepToward(map, u, wp, stepDist);
  if (moved) {
    u.heading = Math.atan2(u.y - py, u.x - px);
    u.anim = 'walk';
  } else {
    u.anim = 'idle';
  }
}

function fireWeaponAttack(
  mission: MissionState,
  u: MissionUnit,
  target: MissionUnit,
  dmg: number,
  splashRadius: number,
  color: string,
): void {
  u.anim = 'attack';
  u.heading = Math.atan2(target.y - u.y, target.x - u.x);
  const src = u.isHero ? 'hero' : u.hacked ? 'hacked' : 'other';
  if (splashRadius > 0) {
    applySplash(mission, u.side, target.x, target.y, splashRadius, dmg, src);
  } else {
    dealDamage(mission, target, dmg, src);
  }
  mission.tracers.push({
    id: mission.nextId++,
    x1: u.x,
    y1: u.y,
    x2: target.x,
    y2: target.y,
    color,
    width: splashRadius > 0 ? 2 : 1.5,
    ttl: 0.14,
    maxTtl: 0.14,
  });
}

function stepHero(mission: MissionState, hero: MissionUnit, dt: number): void {
  const weapon = WEAPON_GEAR_DEFS[mission.loadout.weapon];
  const suit = SUIT_GEAR_DEFS[mission.loadout.suit];

  // Energy regen & cooldowns
  mission.hero.energy = Math.min(
    mission.hero.maxEnergy,
    mission.hero.energy + suit.energyRegen * dt,
  );
  for (let i = 0; i < 4; i++) {
    mission.hero.cooldowns[i] = Math.max(0, (mission.hero.cooldowns[i] ?? 0) - dt);
  }
  if (mission.hero.revealTimer > 0) {
    mission.hero.revealTimer = Math.max(0, mission.hero.revealTimer - dt);
  }
  if (mission.hero.shieldTimer > 0) {
    mission.hero.shieldTimer = Math.max(0, mission.hero.shieldTimer - dt);
    if (mission.hero.shieldTimer <= 0) {
      hero.shield = 0;
      hero.maxShield = 0;
    }
  }

  // Pick up nearby supply crates
  for (const crate of mission.pickups) {
    if (crate.collected) continue;
    if (dist(hero.x, hero.y, crate.x, crate.y) <= 1.5) {
      crate.collected = true;
      if (crate.kind === 'medkit') {
        hero.hp = Math.min(hero.maxHp, hero.hp + crate.amount);
        setBanner(mission, `Medkit +${crate.amount} HP`, 'good', 2.0);
      } else {
        mission.hero.energy = Math.min(mission.hero.maxEnergy, mission.hero.energy + crate.amount);
        setBanner(mission, `Energy Cell +${crate.amount} Energy`, 'good', 2.0);
      }
      mission.effects.push({
        id: mission.nextId++,
        kind: 'heal',
        x: hero.x,
        y: hero.y,
        radius: 1.4,
        elapsed: 0,
        duration: 0.45,
      });
    }
  }

  // Check active Laser Gates
  for (const g of mission.laserGates) {
    if (g.disabledTimer > 0) {
      g.disabledTimer = Math.max(0, g.disabledTimer - dt);
      continue;
    }
    if (g.alarmCd > 0) {
      g.alarmCd = Math.max(0, g.alarmCd - dt);
      continue;
    }
    if (distToSegment(hero.x, hero.y, g.x1, g.y1, g.x2, g.y2) <= 0.85) {
      g.alarmCd = 8.0;
      mission.hero.revealTimer = Math.max(mission.hero.revealTimer, 4.0);
      dealDamage(mission, hero, 25, 'other');
      mission.effects.push({
        id: mission.nextId++,
        kind: 'alarm',
        x: hero.x,
        y: hero.y,
        radius: 3.5,
        elapsed: 0,
        duration: 0.7,
      });
      spawnUnit(mission, { side: 'enemy', kind: 'trooper', x: g.x1 + 2, y: g.y1 - 2.5 });
      spawnUnit(mission, { side: 'enemy', kind: 'trooper', x: g.x2 - 2, y: g.y2 - 2.5 });
      setBanner(mission, '⚠ Laser Tripwire triggered! Decloaked for 4s!', 'warn', 3.0);
    }
  }

  // Locked attack target
  if (hero.targetId !== null) {
    const target = mission.units.find(
      (u) => u.id === hero.targetId && u.side === 'enemy' && u.hp > 0,
    );
    if (!target) {
      hero.targetId = null;
    } else {
      const range = weapon.attackRange + MISSION_UNIT_DEFS[target.kind].radius;
      if (dist(hero.x, hero.y, target.x, target.y) <= range) {
        if (hero.attackCd <= 0) {
          hero.attackCd = weapon.attackCooldown;
          fireWeaponAttack(mission, hero, target, weapon.attackDamage, 0, weapon.tracerColor);
        } else {
          hero.anim = 'idle';
        }
        return;
      }
      moveUnit(mission.map, hero, target, suit.moveSpeed * dt);
      return;
    }
  }

  // Manual move order
  if (hero.moveGoal) {
    if (dist(hero.x, hero.y, hero.moveGoal.x, hero.moveGoal.y) > 0.35) {
      moveUnit(mission.map, hero, hero.moveGoal, suit.moveSpeed * dt);
      return;
    }
    hero.moveGoal = null;
  }

  // Idle auto-fire at nearest enemy in weapon range (does NOT break cloak!)
  const inRange = findNearestEnemy(mission, hero.x, hero.y, weapon.attackRange);
  if (inRange) {
    if (hero.attackCd <= 0) {
      hero.attackCd = weapon.attackCooldown;
      fireWeaponAttack(mission, hero, inRange, weapon.attackDamage, 0, weapon.tracerColor);
    } else {
      hero.heading = Math.atan2(inRange.y - hero.y, inRange.x - hero.x);
      hero.anim = 'idle';
    }
  } else {
    hero.anim = 'idle';
  }
}

function stepHackedUnit(mission: MissionState, u: MissionUnit, dt: number): void {
  const def = MISSION_UNIT_DEFS[u.kind];
  const hero = getHero(mission);

  // Locked target
  if (u.targetId !== null) {
    const t = mission.units.find((e) => e.id === u.targetId && e.side === 'enemy' && e.hp > 0);
    if (!t) {
      u.targetId = null;
    } else if (
      def.range > 0 &&
      dist(u.x, u.y, t.x, t.y) <= def.range + MISSION_UNIT_DEFS[t.kind].radius
    ) {
      if (u.attackCd <= 0) {
        u.attackCd = def.attackCooldown;
        fireWeaponAttack(mission, u, t, def.damage, def.splashRadius, '#52ffe8');
      }
      return;
    } else {
      moveUnit(mission.map, u, t, def.speed * dt);
      return;
    }
  }

  // Manual move order
  if (u.moveGoal) {
    if (dist(u.x, u.y, u.moveGoal.x, u.moveGoal.y) > 0.6) {
      moveUnit(mission.map, u, u.moveGoal, def.speed * dt);
      return;
    }
    u.moveGoal = null;
  }

  // Engage nearest enemy in range/aggro
  if (def.range > 0) {
    const near = findNearestEnemy(mission, u.x, u.y, def.range);
    if (near) {
      if (u.attackCd <= 0) {
        u.attackCd = def.attackCooldown;
        fireWeaponAttack(mission, u, near, def.damage, def.splashRadius, '#52ffe8');
      }
      return;
    }
    const aggro = findNearestEnemy(mission, u.x, u.y, Math.max(def.range + 2.5, 8.5));
    if (aggro) {
      moveUnit(mission.map, u, aggro, def.speed * dt);
      return;
    }
  }

  // Otherwise escort the Hero at a comfortable offset
  if (hero && dist(u.x, u.y, hero.x, hero.y) > 3.2) {
    moveUnit(mission.map, u, { x: hero.x + 1.5, y: hero.y + 1.2 }, def.speed * dt);
  } else {
    u.anim = 'idle';
  }
}

function stepAllyUnit(mission: MissionState, u: MissionUnit, dt: number): void {
  const def = MISSION_UNIT_DEFS[u.kind];

  // Allied HQ / static structures shoot nearby enemies
  if (u.isStatic) {
    if (def.range > 0) {
      const t = findNearestEnemy(mission, u.x, u.y, def.range);
      if (t && u.attackCd <= 0) {
        u.attackCd = def.attackCooldown;
        fireWeaponAttack(mission, u, t, def.damage, def.splashRadius, def.tracerColor);
      }
    }
    return;
  }

  // Allied Medic heals injured allies AND the Hero!
  if (def.isHealer) {
    let bestAlly: MissionUnit | null = null;
    let bestRatio = 0.99;
    for (const p of mission.units) {
      if (p.side !== 'player' || p.hp <= 0 || p.isStructure || p.id === u.id) continue;
      const ratio = p.hp / Math.max(1, p.maxHp);
      if (ratio < bestRatio && dist(u.x, u.y, p.x, p.y) <= 8.5) {
        bestRatio = ratio;
        bestAlly = p;
      }
    }
    if (bestAlly) {
      if (dist(u.x, u.y, bestAlly.x, bestAlly.y) <= def.range) {
        u.anim = 'attack';
        u.heading = Math.atan2(bestAlly.y - u.y, bestAlly.x - u.x);
        if (u.attackCd <= 0) {
          u.attackCd = def.attackCooldown;
          bestAlly.hp = Math.min(bestAlly.maxHp, bestAlly.hp + def.damage);
          mission.tracers.push({
            id: mission.nextId++,
            x1: u.x,
            y1: u.y,
            x2: bestAlly.x,
            y2: bestAlly.y,
            color: '#56ff9a',
            width: 2,
            ttl: 0.18,
            maxTtl: 0.18,
          });
        }
        return;
      }
      moveUnit(mission.map, u, bestAlly, def.speed * dt);
      return;
    }
  } else {
    // Combat wave unit: attack nearest enemy in range, or aggro enemies near the lane
    const inRange = findNearestEnemy(mission, u.x, u.y, def.range);
    if (inRange) {
      if (u.attackCd <= 0) {
        u.attackCd = def.attackCooldown;
        fireWeaponAttack(mission, u, inRange, def.damage, def.splashRadius, def.tracerColor);
      } else {
        u.heading = Math.atan2(inRange.y - u.y, inRange.x - u.x);
        u.anim = 'idle';
      }
      return;
    }
    // Keep autonomous lane waves focused on the road (don't wander off into side Cell Blocks).
    const nearby = findNearestEnemy(mission, u.x, u.y, Math.max(def.range + 1.2, 6.2));
    if (nearby && Math.abs(nearby.x - 18) <= 6.5) {
      moveUnit(mission.map, u, nearby, def.speed * dt);
      return;
    }
  }

  // March north along the main lane waypoints toward the Main Prison HQ
  const wp = mission.laneWaypoints[u.laneIndex];
  if (!wp) {
    u.anim = 'idle';
    return;
  }
  if (dist(u.x, u.y, wp.x, wp.y) <= 2.4 && u.laneIndex < mission.laneWaypoints.length - 1) {
    u.laneIndex += 1;
  }
  moveUnit(mission.map, u, mission.laneWaypoints[u.laneIndex] ?? wp, def.speed * dt);
}

function stepEnemyUnit(mission: MissionState, u: MissionUnit, dt: number): void {
  if (u.empTimer > 0) {
    u.empTimer = Math.max(0, u.empTimer - dt);
    u.anim = 'idle';
    return;
  }

  const def = MISSION_UNIT_DEFS[u.kind];
  const dmgScale = DIFFICULTY_SCALE[mission.difficulty].dmg;

  // Enemy production structures reinforce their garrison AND repair nearby outpost fortifications
  // while intact — creating a true deadlock that unassisted allied waves cannot chip away.
  if (u.kind === 'barracks' || u.kind === 'factory') {
    for (const ally of mission.units) {
      if (
        ally.side !== 'enemy' ||
        ally.hp <= 0 ||
        ally.hp >= ally.maxHp ||
        ally.id === u.id ||
        ally.empTimer > 0
      ) {
        continue;
      }
      if ((ally.isStructure || ally.kind === 'tank') && dist(ally.x, ally.y, u.x, u.y) <= 10) {
        ally.hp = Math.min(ally.maxHp, ally.hp + 10 * dt);
      }
    }
    u.spawnTimer -= dt;
    if (u.spawnTimer <= 0) {
      u.spawnTimer = u.kind === 'barracks' ? 14 : 18;
      const nearbyDefenders = mission.units.filter(
        (e) => e.side === 'enemy' && !e.isStructure && e.hp > 0 && dist(e.x, e.y, u.x, u.y) <= 10,
      ).length;
      if (nearbyDefenders < 5) {
        spawnUnit(mission, {
          side: 'enemy',
          kind: u.kind === 'barracks' ? 'trooper' : 'walker',
          x: u.x,
          y: u.y + 2.2,
          outpostId: u.outpostId,
        });
      }
    }
    return;
  }

  // Patrolling Recon Drones follow their patrol route
  if (u.kind === 'recon_drone' && u.patrol && u.patrol.length > 0) {
    const wp = u.patrol[u.patrolIndex % u.patrol.length];
    if (wp) {
      if (dist(u.x, u.y, wp.x, wp.y) <= 0.6) {
        u.patrolIndex = (u.patrolIndex + 1) % u.patrol.length;
      } else {
        moveUnit(mission.map, u, wp, def.speed * dt);
      }
    }
    return;
  }

  if (def.range <= 0) return;

  // Find closest VISIBLE player unit (cloaked hero is invisible unless detected!)
  let target: MissionUnit | null = null;
  let bestDist = u.isStatic ? def.range : Math.max(def.range + 2.5, 9.0);
  for (const p of mission.units) {
    if (p.side !== 'player' || p.hp <= 0) continue;
    if (p.isHero && !mission.hero.detected) continue;
    const d = dist(u.x, u.y, p.x, p.y);
    if (d <= bestDist + MISSION_UNIT_DEFS[p.kind].radius) {
      bestDist = d;
      target = p;
    }
  }

  if (target) {
    const reach = def.range + MISSION_UNIT_DEFS[target.kind].radius;
    if (dist(u.x, u.y, target.x, target.y) <= reach) {
      if (u.attackCd <= 0) {
        u.attackCd = def.attackCooldown;
        fireWeaponAttack(
          mission,
          u,
          target,
          Math.round(def.damage * dmgScale),
          def.splashRadius,
          def.tracerColor,
        );
      } else {
        u.heading = Math.atan2(target.y - u.y, target.x - u.x);
        u.anim = 'idle';
      }
      return;
    }
    const leash = u.kind === 'tank' ? 3.5 : 7.0;
    if (!u.isStatic && dist(u.x, u.y, u.guardPos.x, u.guardPos.y) <= leash) {
      moveUnit(mission.map, u, target, def.speed * dt);
      return;
    }
  }

  // Return to guard post if pulled away
  if (!u.isStatic && dist(u.x, u.y, u.guardPos.x, u.guardPos.y) > 1.2) {
    moveUnit(mission.map, u, u.guardPos, def.speed * dt);
  } else {
    u.anim = 'idle';
  }
}

function stepPendingStrikes(mission: MissionState, dt: number): void {
  for (let i = mission.pendingStrikes.length - 1; i >= 0; i--) {
    const s = mission.pendingStrikes[i];
    if (!s) continue;
    s.elapsed += dt;
    if (s.elapsed >= s.delay) {
      applySplash(
        mission,
        'player',
        s.x,
        s.y,
        s.radius,
        s.damage,
        s.kind === 'nuke' ? 'nuke' : 'hero',
      );
      mission.effects.push({
        id: mission.nextId++,
        kind: s.kind === 'nuke' ? 'nuke_blast' : s.kind === 'c4' ? 'c4' : 'orbital',
        x: s.x,
        y: s.y,
        radius: s.radius,
        elapsed: 0,
        duration: s.kind === 'nuke' ? 1.3 : 0.75,
      });
      mission.pendingStrikes.splice(i, 1);
    }
  }
}

function checkObjectives(mission: MissionState): void {
  // 1. Outpost captures: captured once all enemy defenders & structures tied to that outpost are cleared!
  for (const op of mission.outposts) {
    if (op.captured) continue;
    const remaining = mission.units.some(
      (u) => u.side === 'enemy' && u.hp > 0 && u.outpostId === op.id,
    );
    if (!remaining) {
      op.captured = true;
      if (op.unlocksNukes) {
        mission.calldown = {
          kind: 'nuke',
          charges: 3,
          maxCharges: 3,
          cdTimer: 0,
          cooldown: 35,
        };
      }
      // Deploy immediate allied reinforcement wave at the newly captured outpost!
      spawnAlliedWave(mission);
      saveCheckpoint(mission, `${op.name} Captured`);
      setBanner(
        mission,
        `✓ ${op.name} captured! Checkpoint saved · ${op.waveBonusLabel}`,
        'good',
        5.0,
      );
    }
  }

  // 2. Prison Cell rescues: freed once the Cell Gate is destroyed!
  for (const cell of mission.cells) {
    if (cell.freed) continue;
    const gateAlive = mission.units.some(
      (u) => u.side === 'enemy' && u.hp > 0 && u.kind === 'cell_gate' && u.cellId === cell.id,
    );
    if (!gateAlive) {
      cell.freed = true;
      // Spawn 2 rescued units immediately to join the push
      const laneIdx = cell.id === 'cell_a' ? 3 : 5;
      for (let k = 0; k < 2; k++) {
        spawnUnit(mission, {
          side: 'player',
          kind: cell.rewardUnit,
          x: cell.x + (k === 0 ? -1.1 : 1.1),
          y: cell.y,
          isAllyWave: true,
          laneIndex: laneIdx,
        });
      }
      setBanner(mission, `★ ${cell.name} freed! ${cell.rewardLabel}`, 'good', 4.5);
    }
  }

  // 3. Win / Lose conditions
  const hero = getHero(mission);
  if (!hero) {
    mission.outcome = 'defeat';
    return;
  }
  const hqAlive = mission.units.some(
    (u) => u.side === 'enemy' && u.kind === 'prison_hq' && u.hp > 0,
  );
  if (!hqAlive) {
    mission.outcome = 'victory';
    setBanner(mission, 'MISSION COMPLETE — Main Prison HQ destroyed!', 'good', 10);
  }
}

/** Advance the mission simulation by `dt` seconds. */
export function stepMission(mission: MissionState, dt: number): void {
  if (mission.paused || mission.outcome !== 'playing') return;
  const clampedDt = Math.min(0.1, Math.max(0, dt));
  mission.time += clampedDt;

  if (mission.banner) {
    mission.banner.remaining -= clampedDt;
    if (mission.banner.remaining <= 0) mission.banner = null;
  }

  // Recharge calldown charges
  if (mission.calldown.charges < mission.calldown.maxCharges) {
    mission.calldown.cdTimer -= clampedDt;
    if (mission.calldown.cdTimer <= 0) {
      mission.calldown.charges += 1;
      mission.calldown.cdTimer = mission.calldown.cooldown;
    }
  }

  // Autonomous Allied Base wave timer
  mission.waveTimer -= clampedDt;
  if (mission.waveTimer <= 0) {
    mission.waveTimer = mission.waveInterval;
    spawnAlliedWave(mission);
  }

  // Update Hero detection status before units choose targets
  mission.hero.detected = isHeroDetected(mission);

  // Step all living units
  for (const u of mission.units) {
    if (u.hp <= 0) continue;
    u.animTime += clampedDt;
    u.attackCd = Math.max(0, u.attackCd - clampedDt);

    if (u.isHero) {
      stepHero(mission, u, clampedDt);
    } else if (u.hacked && u.side === 'player') {
      stepHackedUnit(mission, u, clampedDt);
    } else if (u.side === 'player') {
      stepAllyUnit(mission, u, clampedDt);
    } else {
      stepEnemyUnit(mission, u, clampedDt);
    }
  }

  // Remove dead units
  for (let i = mission.units.length - 1; i >= 0; i--) {
    const u = mission.units[i];
    if (u && u.hp <= 0) mission.units.splice(i, 1);
  }

  // Step pending strikes & transient VFX
  stepPendingStrikes(mission, clampedDt);
  for (let i = mission.tracers.length - 1; i >= 0; i--) {
    const t = mission.tracers[i];
    if (!t) continue;
    t.ttl -= clampedDt;
    if (t.ttl <= 0) mission.tracers.splice(i, 1);
  }
  for (let i = mission.effects.length - 1; i >= 0; i--) {
    const e = mission.effects[i];
    if (!e) continue;
    e.elapsed += clampedDt;
    if (e.elapsed >= e.duration) mission.effects.splice(i, 1);
  }
  for (let i = mission.deaths.length - 1; i >= 0; i--) {
    const d = mission.deaths[i];
    if (!d) continue;
    d.elapsed += clampedDt;
    if (d.elapsed >= d.duration) mission.deaths.splice(i, 1);
  }

  checkObjectives(mission);
}
