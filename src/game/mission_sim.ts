/**
 * Pure headless simulation of StarCraft II's "Breakout" mission mechanics.
 * Zero Canvas, DOM, or rendering imports.
 */
import { BREAKOUT_SPELLS, MISSION_UNIT_DEFS } from './loadout';
import { walkable, type GameMap } from './map';
import type {
  Difficulty,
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

const HERO_PASSIVE_ENERGY_REGEN = 2.2; // Intentionally low: Consumption on Raynor's wave is your battery!

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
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

/** Best allied bio unit within Consumption range (prefers high-HP Marauders, never kills). */
export function findConsumptionTarget(mission: MissionState): MissionUnit | null {
  const hero = getHero(mission);
  if (!hero) return null;
  const maxR = BREAKOUT_SPELLS[2].range;
  let best: MissionUnit | null = null;
  let bestScore = -1;
  for (const u of mission.units) {
    if (u.side !== 'player' || u.isHero || !u.isBio || u.hp <= 20) continue;
    if (dist(hero.x, hero.y, u.x, u.y) > maxR) continue;
    const score = u.hp + (u.kind === 'marauder' ? 60 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = u;
    }
  }
  return best;
}

function setBanner(
  mission: MissionState,
  text: string,
  tone: 'info' | 'good' | 'warn' = 'info',
  duration = 4.6,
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
  const maxHp = Math.round(def.hp * scale.hp);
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
    isBio: def.isBio ?? false,
    isHero: opts.isHero ?? false,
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
    stunTimer: 0,
    detectRadius: def.detectRadius ?? 0,
    minRange: def.minRange ?? 0,
    ...(opts.patrol ? { patrol: opts.patrol } : {}),
    patrolIndex: 0,
    fleeTimer: 0,
    moveGoal: null,
    targetId: null,
    laneIndex: opts.laneIndex ?? 0,
    spawnTimer: opts.kind === 'factory' ? 12 : opts.kind === 'starport' ? 22 : 0,
    guardPos: { x: pos.x, y: pos.y },
    specialCd: 0,
  };
  mission.units.push(unit);
  return unit;
}

export function saveCheckpoint(mission: MissionState, label: string): void {
  const copy: MissionState = { ...mission, checkpoint: null };
  mission.checkpoint = { label, json: JSON.stringify(copy) };
}

export function restoreCheckpoint(mission: MissionState): boolean {
  if (!mission.checkpoint) return false;
  const saved = mission.checkpoint;
  const parsed = JSON.parse(saved.json) as MissionState;
  mission.hero = parsed.hero;
  mission.units = parsed.units;
  mission.outposts = parsed.outposts;
  mission.cells = parsed.cells;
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
  mission.paused = false;
  mission.outcome = 'playing';
  mission.nextId = parsed.nextId;
  mission.checkpoint = saved;
  setBanner(mission, `Checkpoint restored: ${saved.label}`, 'info', 3.5);
  return true;
}

/** Create the authentic Breakout vertical slice mission. */
export function createPrisonBreakMission(difficulty: Difficulty = 'standard'): MissionState {
  const layout = buildPrisonBreakLayout();
  const mission: MissionState = {
    id: 'breakout',
    title: 'Breakout · New Folsom Prison',
    difficulty,
    map: layout.map,
    laneWaypoints: layout.laneWaypoints,
    hero: {
      energy: 140,
      maxEnergy: 200,
      psiShieldTimer: 0,
      cooldowns: [0, 0, 0, 0],
      unlocked: {
        mindBlast: true,
        psiShield: false,
        consumption: false,
        nuke: false,
      },
      detected: false,
      empRevealTimer: 0,
      nukeCharges: 0,
      maxNukeCharges: 4,
      lowestHp: MISSION_UNIT_DEFS.hero.hp,
    },
    units: [],
    outposts: layout.outposts.map((o) => ({ ...o })),
    cells: layout.cells.map((c) => ({ ...c })),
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
    paused: false,
    outcome: 'playing',
    nextId: 100,
    banner: {
      text: 'Perma-Cloaked! Use Mind Blast (Q) to stun Turrets & clear the road for Raynor.',
      tone: 'info',
      remaining: 6.0,
    },
    checkpoint: null,
  };

  spawnUnit(mission, {
    side: 'player',
    kind: 'hero',
    x: layout.heroSpawn.x,
    y: layout.heroSpawn.y,
    isHero: true,
  });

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

  spawnAlliedWave(mission);
  saveCheckpoint(mission, 'Mission Start');
  return mission;
}

/** Raynor's periodic attack wave from his furthest captured base. */
function spawnAlliedWave(mission: MissionState): void {
  let spawnLane = 0;
  for (const op of mission.outposts) {
    if (op.captured && op.spawnLaneIndex > spawnLane) {
      spawnLane = op.spawnLaneIndex;
    }
  }
  const origin = mission.laneWaypoints[spawnLane] ?? { x: 20, y: 92 };
  const hasBase1 = mission.outposts[0]?.captured ?? false;
  const freedA = mission.cells.find((c) => c.id === 'cell_a')?.freed ?? false;
  const freedB = mission.cells.find((c) => c.id === 'cell_b')?.freed ?? false;

  const roster: MissionUnitKind[] = ['marine', 'marine', 'marine', 'marine', 'medic'];
  if (hasBase1) roster.push('marauder', 'marauder', 'medic');
  if (freedA) roster.push('diamondback');
  if (freedB) roster.push('siege_tank');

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

export function findNearestEnemy(
  mission: MissionState,
  x: number,
  y: number,
  maxRadius: number,
  minRadius = 0,
): MissionUnit | null {
  let best: MissionUnit | null = null;
  let bestD = maxRadius;
  for (const u of mission.units) {
    if (u.side !== 'enemy' || u.hp <= 0) continue;
    const d = dist(x, y, u.x, u.y);
    if (d < minRadius) continue;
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
  source: 'hero' | 'nuke' | 'other',
): boolean {
  if (target.hp <= 0) return false;
  let dmg = rawDmg;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, dmg);
    target.shield -= absorbed;
    dmg -= absorbed;
  }
  if (dmg > 0) target.hp -= dmg;
  if (target.isHero) {
    mission.hero.lowestHp = Math.min(mission.hero.lowestHp, Math.max(0, target.hp));
  }
  // Ravens flee briefly when shot unless Mind-Blast stunned!
  if (target.kind === 'raven' && target.stunTimer <= 0 && target.hp > 0) {
    target.fleeTimer = 2.6;
  }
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
  source: 'hero' | 'nuke' | 'other',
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

  // Q: Mind Blast (50 Energy, AoE 2.5, 65 dmg + 2.5s stun that disables detection!)
  if (cmd.type === 'castMindBlast') {
    const spec = BREAKOUT_SPELLS[0];
    if (
      !mission.hero.unlocked.mindBlast ||
      mission.hero.cooldowns[0] > 0 ||
      mission.hero.energy < spec.energyCost
    ) {
      return false;
    }
    const d = dist(hero.x, hero.y, cmd.x, cmd.y);
    const scale = d > spec.range && d > 1e-4 ? spec.range / d : 1;
    const tx = Math.max(1, Math.min(mission.map.width - 1, hero.x + (cmd.x - hero.x) * scale));
    const ty = Math.max(1, Math.min(mission.map.height - 1, hero.y + (cmd.y - hero.y) * scale));

    mission.hero.energy -= spec.energyCost;
    mission.hero.cooldowns[0] = spec.cooldown;
    hero.heading = Math.atan2(ty - hero.y, tx - hero.x);
    hero.anim = 'attack';

    for (const u of mission.units) {
      if (u.side !== 'enemy' || u.hp <= 0) continue;
      if (dist(tx, ty, u.x, u.y) <= spec.radius + MISSION_UNIT_DEFS[u.kind].radius) {
        u.stunTimer = Math.max(u.stunTimer, 2.5);
        dealDamage(mission, u, 65, 'hero');
      }
    }
    mission.effects.push({
      id: mission.nextId++,
      kind: 'mind_blast',
      x: tx,
      y: ty,
      radius: spec.radius,
      elapsed: 0,
      duration: 0.5,
    });
    return true;
  }

  // W: Psi Shield (30 Energy, instant 300-HP shield for 10s!)
  if (cmd.type === 'castPsiShield') {
    const spec = BREAKOUT_SPELLS[1];
    if (
      !mission.hero.unlocked.psiShield ||
      mission.hero.cooldowns[1] > 0 ||
      mission.hero.energy < spec.energyCost
    ) {
      return false;
    }
    mission.hero.energy -= spec.energyCost;
    mission.hero.cooldowns[1] = spec.cooldown;
    hero.maxShield = 300;
    hero.shield = 300;
    mission.hero.psiShieldTimer = 10.0;
    mission.effects.push({
      id: mission.nextId++,
      kind: 'psi_shield',
      x: hero.x,
      y: hero.y,
      radius: 1.5,
      elapsed: 0,
      duration: 0.45,
    });
    return true;
  }

  // E: Consumption (0 Energy, siphons HP from nearest healthy friendly bio unit for +90 Energy!)
  if (cmd.type === 'castConsumption') {
    const spec = BREAKOUT_SPELLS[2];
    if (!mission.hero.unlocked.consumption || mission.hero.cooldowns[2] > 0) return false;
    const ally =
      (cmd.targetId !== undefined
        ? mission.units.find(
            (u) =>
              u.id === cmd.targetId &&
              u.side === 'player' &&
              !u.isHero &&
              u.isBio &&
              u.hp > 20 &&
              dist(hero.x, hero.y, u.x, u.y) <= spec.range,
          )
        : null) ?? findConsumptionTarget(mission);
    if (!ally) return false;

    const drain = Math.min(60, ally.hp - 15);
    if (drain <= 0) return false;
    ally.hp -= drain;
    const energyGain = Math.round(drain * 1.5); // up to +90 Energy from a Marauder!
    mission.hero.energy = Math.min(mission.hero.maxEnergy, mission.hero.energy + energyGain);
    mission.hero.cooldowns[2] = spec.cooldown;
    hero.heading = Math.atan2(ally.y - hero.y, ally.x - hero.x);

    mission.tracers.push({
      id: mission.nextId++,
      x1: ally.x,
      y1: ally.y,
      x2: hero.x,
      y2: hero.y,
      color: '#d966ff',
      width: 3,
      ttl: 0.35,
      maxTtl: 0.35,
    });
    mission.effects.push({
      id: mission.nextId++,
      kind: 'consumption',
      x: hero.x,
      y: hero.y,
      radius: 1.4,
      elapsed: 0,
      duration: 0.4,
    });
    return true;
  }

  // R: Fast Tosh Tactical Nuke (4 charges unlocked at Base 2, 2.0s launch, 600 dmg!)
  if (cmd.type === 'castNuke') {
    const spec = BREAKOUT_SPELLS[3];
    if (
      !mission.hero.unlocked.nuke ||
      mission.hero.nukeCharges < 1 ||
      mission.hero.cooldowns[3] > 0
    ) {
      return false;
    }
    const d = dist(hero.x, hero.y, cmd.x, cmd.y);
    const scale = d > spec.range && d > 1e-4 ? spec.range / d : 1;
    const tx = Math.max(1, Math.min(mission.map.width - 1, hero.x + (cmd.x - hero.x) * scale));
    const ty = Math.max(1, Math.min(mission.map.height - 1, hero.y + (cmd.y - hero.y) * scale));

    mission.hero.nukeCharges -= 1;
    mission.hero.cooldowns[3] = spec.cooldown;
    hero.heading = Math.atan2(ty - hero.y, tx - hero.x);
    mission.pendingStrikes.push({
      id: mission.nextId++,
      kind: 'nuke',
      attackerSide: 'player',
      x: tx,
      y: ty,
      radius: spec.radius,
      damage: 600,
      elapsed: 0,
      delay: 2.0,
    });
    setBanner(mission, '☢ NUCLEAR LAUNCH DETECTED — 2.0s!', 'warn', 2.4);
    return true;
  }

  return false;
}

/** Whether Tosh is currently revealed by an active (non-stunned) detector or Ghost EMP. */
export function isHeroDetected(mission: MissionState): boolean {
  const hero = getHero(mission);
  if (!hero) return false;
  if (mission.hero.empRevealTimer > 0) return true;
  for (const u of mission.units) {
    if (u.side !== 'enemy' || u.hp <= 0 || u.detectRadius <= 0 || u.stunTimer > 0) continue;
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

function fireAttack(
  mission: MissionState,
  u: MissionUnit,
  target: MissionUnit,
  dmg: number,
  splashRadius: number,
  color: string,
): void {
  const def = MISSION_UNIT_DEFS[u.kind];
  u.anim = 'attack';
  u.heading = Math.atan2(target.y - u.y, target.x - u.x);

  // Enemy Siege Tanks fire telegraphed dodgeable artillery shells!
  if (def.telegraphedArtillery && u.side === 'enemy') {
    mission.pendingStrikes.push({
      id: mission.nextId++,
      kind: 'tank_shell',
      attackerSide: 'enemy',
      x: target.x,
      y: target.y,
      radius: splashRadius,
      damage: dmg,
      elapsed: 0,
      delay: 0.65,
    });
    mission.tracers.push({
      id: mission.nextId++,
      x1: u.x,
      y1: u.y,
      x2: target.x,
      y2: target.y,
      color: '#ff9a3c',
      width: 2,
      ttl: 0.16,
      maxTtl: 0.16,
    });
    return;
  }

  const src = u.isHero ? 'hero' : 'other';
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

function checkProgressiveUnlocks(mission: MissionState, hero: MissionUnit): void {
  if (!mission.hero.unlocked.psiShield && hero.y <= 75.5) {
    mission.hero.unlocked.psiShield = true;
    setBanner(
      mission,
      '✦ Unlocked PSI SHIELD (W)! Pop it to survive Turrets & dive inside Tank deadzones!',
      'good',
      5.5,
    );
  }
  if (!mission.hero.unlocked.consumption && (hero.y <= 55.0 || mission.outposts[0]?.captured)) {
    mission.hero.unlocked.consumption = true;
    setBanner(
      mission,
      '✦ Unlocked CONSUMPTION (E)! Siphon Energy off Raynor’s Marauders & Marines!',
      'good',
      5.5,
    );
  }
}

function stepHero(mission: MissionState, hero: MissionUnit, dt: number): void {
  const def = MISSION_UNIT_DEFS.hero;
  mission.hero.energy = Math.min(
    mission.hero.maxEnergy,
    mission.hero.energy + HERO_PASSIVE_ENERGY_REGEN * dt,
  );
  for (let i = 0; i < 4; i++) {
    mission.hero.cooldowns[i] = Math.max(0, (mission.hero.cooldowns[i] ?? 0) - dt);
  }
  if (mission.hero.empRevealTimer > 0) {
    mission.hero.empRevealTimer = Math.max(0, mission.hero.empRevealTimer - dt);
  }
  if (mission.hero.psiShieldTimer > 0) {
    mission.hero.psiShieldTimer = Math.max(0, mission.hero.psiShieldTimer - dt);
    if (mission.hero.psiShieldTimer <= 0) {
      hero.shield = 0;
      hero.maxShield = 0;
    }
  }

  checkProgressiveUnlocks(mission, hero);

  // Locked enemy target
  if (hero.targetId !== null) {
    const target = mission.units.find(
      (u) => u.id === hero.targetId && u.side === 'enemy' && u.hp > 0,
    );
    if (!target) {
      hero.targetId = null;
    } else {
      const reach = def.range + MISSION_UNIT_DEFS[target.kind].radius;
      if (dist(hero.x, hero.y, target.x, target.y) <= reach) {
        if (hero.attackCd <= 0) {
          hero.attackCd = def.attackCooldown;
          fireAttack(mission, hero, target, def.damage, 0, def.tracerColor);
        } else {
          hero.heading = Math.atan2(target.y - hero.y, target.x - hero.x);
          hero.anim = 'idle';
        }
        return;
      }
      moveUnit(mission.map, hero, target, def.speed * dt);
      return;
    }
  }

  // Manual move order
  if (hero.moveGoal) {
    if (dist(hero.x, hero.y, hero.moveGoal.x, hero.moveGoal.y) > 0.35) {
      moveUnit(mission.map, hero, hero.moveGoal, def.speed * dt);
      return;
    }
    hero.moveGoal = null;
  }

  // Idle auto-fire at nearest enemy in rifle range (5.8 tiles)
  const inRange = findNearestEnemy(mission, hero.x, hero.y, def.range);
  if (inRange) {
    if (hero.attackCd <= 0) {
      hero.attackCd = def.attackCooldown;
      fireAttack(mission, hero, inRange, def.damage, 0, def.tracerColor);
    } else {
      hero.heading = Math.atan2(inRange.y - hero.y, inRange.x - hero.x);
      hero.anim = 'idle';
    }
  } else {
    hero.anim = 'idle';
  }
}

function stepAllyUnit(mission: MissionState, u: MissionUnit, dt: number): void {
  const def = MISSION_UNIT_DEFS[u.kind];

  if (u.isStatic) {
    if (def.range > 0) {
      const t = findNearestEnemy(mission, u.x, u.y, def.range);
      if (t && u.attackCd <= 0) {
        u.attackCd = def.attackCooldown;
        fireAttack(mission, u, t, def.damage, def.splashRadius, def.tracerColor);
      }
    }
    return;
  }

  // Raynor's Medics heal injured Marines, Marauders, AND Tosh!
  if (def.isHealer) {
    let bestAlly: MissionUnit | null = null;
    let bestRatio = 0.99;
    for (const p of mission.units) {
      if (p.side !== 'player' || p.hp <= 0 || !p.isBio || p.id === u.id) continue;
      const ratio = p.hp / Math.max(1, p.maxHp);
      if (ratio < bestRatio && dist(u.x, u.y, p.x, p.y) <= 9.0) {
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
    // Combat wave unit (respects Siege Tank minRange too!)
    const inRange = findNearestEnemy(mission, u.x, u.y, def.range, u.minRange);
    if (inRange) {
      if (u.attackCd <= 0) {
        u.attackCd = def.attackCooldown;
        fireAttack(mission, u, inRange, def.damage, def.splashRadius, def.tracerColor);
      } else {
        u.heading = Math.atan2(inRange.y - u.y, inRange.x - u.x);
        u.anim = 'idle';
      }
      return;
    }
    // Keep Raynor's lane waves focused on the main road (don't wander off into Cell Blocks A/B!)
    const nearby = findNearestEnemy(mission, u.x, u.y, Math.max(def.range + 1.0, 6.4));
    if (nearby && Math.abs(nearby.x - 20) <= 6.8) {
      moveUnit(mission.map, u, nearby, def.speed * dt);
      return;
    }
  }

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
  if (u.stunTimer > 0) {
    u.stunTimer = Math.max(0, u.stunTimer - dt);
    u.anim = 'idle';
    return;
  }

  const def = MISSION_UNIT_DEFS[u.kind];
  const dmgScale = DIFFICULTY_SCALE[mission.difficulty].dmg;
  u.specialCd = Math.max(0, u.specialCd - dt);

  // Enemy Factory: produces Hellions AND repairs nearby base Bunkers/Turrets/Tanks (enforces deadlock!)
  if (u.kind === 'factory') {
    for (const ally of mission.units) {
      if (
        ally.side !== 'enemy' ||
        ally.hp <= 0 ||
        ally.hp >= ally.maxHp ||
        ally.id === u.id ||
        ally.stunTimer > 0
      ) {
        continue;
      }
      if (
        (ally.isStructure || ally.kind === 'siege_tank') &&
        dist(ally.x, ally.y, u.x, u.y) <= 10.5
      ) {
        ally.hp = Math.min(ally.maxHp, ally.hp + 12 * dt);
      }
    }
    u.spawnTimer -= dt;
    if (u.spawnTimer <= 0) {
      u.spawnTimer = 14;
      const nearby = mission.units.filter(
        (e) => e.side === 'enemy' && !e.isStructure && e.hp > 0 && dist(e.x, e.y, u.x, u.y) <= 10,
      ).length;
      if (nearby < 5) {
        spawnUnit(mission, {
          side: 'enemy',
          kind: 'hellion',
          x: u.x,
          y: u.y + 2.2,
          outpostId: u.outpostId,
        });
      }
    }
    return;
  }

  // Enemy Starport: rebuilds patrolling Fortress Ravens until Tosh destroys the Starport!
  if (u.kind === 'starport') {
    u.spawnTimer -= dt;
    if (u.spawnTimer <= 0) {
      u.spawnTimer = 26;
      const fortressRavens = mission.units.filter(
        (e) => e.side === 'enemy' && e.kind === 'raven' && e.hp > 0 && e.y <= 22,
      ).length;
      if (fortressRavens < 2) {
        spawnUnit(mission, {
          side: 'enemy',
          kind: 'raven',
          x: u.x,
          y: u.y + 1.5,
          patrol: [
            { x: 12, y: u.y + 2 },
            { x: 28, y: u.y + 2 },
          ],
        });
      }
    }
    return;
  }

  // Patrolling Raven: flees briefly when damaged unless stunned by Mind Blast!
  if (u.kind === 'raven') {
    const hero = getHero(mission);
    if (u.fleeTimer > 0 && hero) {
      u.fleeTimer = Math.max(0, u.fleeTimer - dt);
      const dx = u.x - hero.x;
      const dy = u.y - hero.y;
      const len = Math.max(1e-4, Math.hypot(dx, dy));
      const fleeGoal = {
        x: Math.max(3, Math.min(mission.map.width - 3, u.x + (dx / len) * 5)),
        y: Math.max(5, Math.min(mission.map.height - 5, u.y + (dy / len) * 5)),
      };
      moveUnit(mission.map, u, fleeGoal, def.speed * 1.25 * dt);
      return;
    }
    if (u.patrol && u.patrol.length > 0) {
      const wp = u.patrol[u.patrolIndex % u.patrol.length];
      if (wp) {
        if (dist(u.x, u.y, wp.x, wp.y) <= 0.6) {
          u.patrolIndex = (u.patrolIndex + 1) % u.patrol.length;
        } else {
          moveUnit(mission.map, u, wp, def.speed * dt);
        }
      }
    }
    return;
  }

  // Enemy Medic (Cell Block B): heals nearby injured enemy bio guards!
  if (def.isHealer) {
    let bestAlly: MissionUnit | null = null;
    let bestRatio = 0.99;
    for (const e of mission.units) {
      if (e.side !== 'enemy' || e.hp <= 0 || !e.isBio || e.id === u.id) continue;
      const r = e.hp / Math.max(1, e.maxHp);
      if (r < bestRatio && dist(u.x, u.y, e.x, e.y) <= 8.0) {
        bestRatio = r;
        bestAlly = e;
      }
    }
    if (bestAlly) {
      if (dist(u.x, u.y, bestAlly.x, bestAlly.y) <= def.range) {
        u.anim = 'attack';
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
            ttl: 0.16,
            maxTtl: 0.16,
          });
        }
        return;
      }
      moveUnit(mission.map, u, bestAlly, def.speed * dt);
      return;
    }
  }

  // Dominion Ghost EMP Ambush! Fires a telegraphed EMP at Tosh if Tosh walks near the center road!
  if (u.kind === 'ghost' && u.specialCd <= 0) {
    const hero = getHero(mission);
    if (hero && dist(u.x, u.y, hero.x, hero.y) <= 6.2) {
      u.specialCd = 11.0;
      u.heading = Math.atan2(hero.y - u.y, hero.x - u.x);
      mission.pendingStrikes.push({
        id: mission.nextId++,
        kind: 'ghost_emp',
        attackerSide: 'enemy',
        x: hero.x,
        y: hero.y,
        radius: 3.0,
        damage: 0,
        elapsed: 0,
        delay: 0.75,
      });
      setBanner(mission, '⚠ Dominion Ghost firing EMP — move out of the purple ring!', 'warn', 2.8);
    }
  }

  if (def.range <= 0) return;

  // Find closest VISIBLE player unit outside `u.minRange` (Siege Tank deadzone!)
  let target: MissionUnit | null = null;
  let bestDist = u.isStatic ? def.range : Math.max(def.range + 2.0, 8.5);
  for (const p of mission.units) {
    if (p.side !== 'player' || p.hp <= 0) continue;
    if (p.isHero && !mission.hero.detected) continue;
    const d = dist(u.x, u.y, p.x, p.y);
    if (d < u.minRange) continue; // Inside Siege Tank deadzone -> Tank cannot shoot!
    if (d <= bestDist + MISSION_UNIT_DEFS[p.kind].radius) {
      bestDist = d;
      target = p;
    }
  }

  if (target) {
    const reach = def.range + MISSION_UNIT_DEFS[target.kind].radius;
    const d = dist(u.x, u.y, target.x, target.y);
    if (d <= reach && d >= u.minRange) {
      if (u.attackCd <= 0) {
        u.attackCd = def.attackCooldown;
        fireAttack(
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
    const leash = u.kind === 'siege_tank' ? 2.5 : 6.5;
    if (!u.isStatic && dist(u.x, u.y, u.guardPos.x, u.guardPos.y) <= leash) {
      moveUnit(mission.map, u, target, def.speed * dt);
      return;
    }
  }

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
      if (s.kind === 'ghost_emp') {
        const hero = getHero(mission);
        if (hero && dist(s.x, s.y, hero.x, hero.y) <= s.radius + 0.5) {
          mission.hero.energy = 0;
          hero.shield = 0;
          mission.hero.psiShieldTimer = 0;
          mission.hero.empRevealTimer = 5.0;
          setBanner(
            mission,
            'EMP HIT! Energy drained & decloaked 5s — fall back to Raynor for Consumption!',
            'warn',
            4.0,
          );
        }
        mission.effects.push({
          id: mission.nextId++,
          kind: 'ghost_emp',
          x: s.x,
          y: s.y,
          radius: s.radius,
          elapsed: 0,
          duration: 0.6,
        });
      } else {
        applySplash(
          mission,
          s.attackerSide,
          s.x,
          s.y,
          s.radius,
          s.damage,
          s.kind === 'nuke' ? 'nuke' : 'other',
        );
        mission.effects.push({
          id: mission.nextId++,
          kind: s.kind === 'nuke' ? 'nuke_blast' : 'tank_shell',
          x: s.x,
          y: s.y,
          radius: s.radius,
          elapsed: 0,
          duration: s.kind === 'nuke' ? 1.3 : 0.4,
        });
      }
      mission.pendingStrikes.splice(i, 1);
    }
  }
}

function checkObjectives(mission: MissionState): void {
  // 1. Outpost captures (Base 1 -> Marauders+Medics+Consumption; Base 2 -> 4 Tactical Nukes!)
  for (const op of mission.outposts) {
    if (op.captured) continue;
    const remaining = mission.units.some(
      (u) => u.side === 'enemy' && u.hp > 0 && u.outpostId === op.id,
    );
    if (!remaining) {
      op.captured = true;
      if (op.id === 'base_1') {
        mission.hero.unlocked.consumption = true;
      }
      if (op.unlocksNukes) {
        mission.hero.unlocked.nuke = true;
        mission.hero.nukeCharges = mission.hero.maxNukeCharges;
      }
      spawnAlliedWave(mission);
      saveCheckpoint(mission, `${op.name} Captured`);
      setBanner(mission, `✓ ${op.name} captured! ${op.rewardLabel}`, 'good', 5.2);
    }
  }

  // 2. Cell Block A & B: freed once all enemy guards & turrets at that cell block are killed!
  for (const cell of mission.cells) {
    if (cell.freed) continue;
    const guardsLeft = mission.units.some(
      (u) => u.side === 'enemy' && u.hp > 0 && u.cellId === cell.id,
    );
    if (!guardsLeft) {
      cell.freed = true;
      const laneIdx = cell.id === 'cell_a' ? 3 : 5;
      for (let k = 0; k < 2; k++) {
        spawnUnit(mission, {
          side: 'player',
          kind: cell.rewardUnit,
          x: cell.x + (k === 0 ? -1.2 : 1.2),
          y: cell.y,
          isAllyWave: true,
          laneIndex: laneIdx,
        });
      }
      setBanner(mission, `★ ${cell.name} freed! ${cell.rewardLabel}`, 'good', 5.0);
    }
  }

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
    setBanner(mission, 'BREAKOUT COMPLETE — Main Prison Base destroyed!', 'good', 10);
  }
}

export function stepMission(mission: MissionState, dt: number): void {
  if (mission.paused || mission.outcome !== 'playing') return;
  const clampedDt = Math.min(0.1, Math.max(0, dt));
  mission.time += clampedDt;

  if (mission.banner) {
    mission.banner.remaining -= clampedDt;
    if (mission.banner.remaining <= 0) mission.banner = null;
  }

  mission.waveTimer -= clampedDt;
  if (mission.waveTimer <= 0) {
    mission.waveTimer = mission.waveInterval;
    spawnAlliedWave(mission);
  }

  mission.hero.detected = isHeroDetected(mission);

  for (const u of mission.units) {
    if (u.hp <= 0) continue;
    u.animTime += clampedDt;
    u.attackCd = Math.max(0, u.attackCd - clampedDt);

    if (u.isHero) {
      stepHero(mission, u, clampedDt);
    } else if (u.side === 'player') {
      stepAllyUnit(mission, u, clampedDt);
    } else {
      stepEnemyUnit(mission, u, clampedDt);
    }
  }

  for (let i = mission.units.length - 1; i >= 0; i--) {
    const u = mission.units[i];
    if (u && u.hp <= 0) mission.units.splice(i, 1);
  }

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
