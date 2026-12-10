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

/** Slow SC2-like passive energy regen so Consumption on Raynor's wave is your real battery! */
const HERO_PASSIVE_ENERGY_REGEN = 0.85;

/** Tank Mode (mobile) stats for Siege Tanks when unsieged. */
const TANK_MODE_RANGE = 6.8;
const TANK_MODE_DAMAGE = 15;
const TANK_MODE_BONUS_ARMORED = 10;
const TANK_MODE_COOLDOWN = 1.04;
const SIEGE_DEPLOY_SECONDS = 1.2;

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

/** Distance from point (px, py) to line segment (ax, ay)-(bx, by). */
function pointToSegmentDist(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-6) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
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

/** Whether `attacker` is allowed to shoot `target` (enforces SC2 ground-only & air-only weapons!). */
export function canAttackTarget(attacker: MissionUnit, target: MissionUnit): boolean {
  const def = MISSION_UNIT_DEFS[attacker.kind];
  if (target.isAir) return def.canHitAir;
  return def.canHitGround;
}

/** Compute effective weapon damage after Light/Armored/Structure bonuses and target Armor reduction. */
export function computeWeaponDamage(
  baseDamage: number,
  target: MissionUnit,
  opts?: {
    bonusLight?: number;
    bonusArmored?: number;
    bonusStructure?: number;
    ignoreArmor?: boolean;
  },
): number {
  const tDef = MISSION_UNIT_DEFS[target.kind];
  let raw = baseDamage;
  if (tDef.armorClass === 'light' && opts?.bonusLight) raw += opts.bonusLight;
  if (tDef.armorClass === 'armored' && opts?.bonusArmored) raw += opts.bonusArmored;
  if (target.isStructure && opts?.bonusStructure) raw += opts.bonusStructure;
  const armor = opts?.ignoreArmor ? 0 : tDef.armor;
  return Math.max(1, Math.round(raw - armor));
}

/** Effective range / minRange / speed for a unit (handles Siege Tank Siege Mode vs Tank Mode!). */
function effectiveRange(u: MissionUnit): number {
  const def = MISSION_UNIT_DEFS[u.kind];
  if (u.kind === 'siege_tank' && !u.sieged) return TANK_MODE_RANGE;
  return def.range;
}

function effectiveMinRange(u: MissionUnit): number {
  if (u.kind === 'siege_tank' && !u.sieged) return 0;
  return u.minRange;
}

/** Best allied bio unit within Consumption range (prefers high-HP Marauders, non-lethal). */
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
    sieged?: boolean;
  },
): MissionUnit {
  const def = MISSION_UNIT_DEFS[opts.kind];
  const scale = opts.side === 'enemy' ? DIFFICULTY_SCALE[mission.difficulty] : { hp: 1, dmg: 1 };
  const maxHp = Math.round(def.hp * scale.hp);
  const pos =
    def.isAir || def.isStatic
      ? { x: opts.x, y: opts.y }
      : nearestWalkable(mission.map, opts.x, opts.y);

  // Enemy Siege Tanks spawn deployed in immobile Siege Mode; Allied Siege Tanks spawn mobile in Tank Mode!
  const defaultSieged = opts.kind === 'siege_tank' && opts.side === 'enemy';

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
    attackCd: 0,
    stunTimer: 0,
    detectRadius: def.detectRadius ?? 0,
    minRange: def.minRange ?? 0,
    sieged: opts.sieged ?? defaultSieged,
    siegeTransition: 0,
    ...(opts.patrol ? { patrol: opts.patrol } : {}),
    patrolIndex: 0,
    fleeTimer: 0,
    moveGoal: null,
    targetId: null,
    laneIndex: opts.laneIndex ?? 0,
    spawnTimer: opts.kind === 'starport' ? 24 : 10,
    guardPos: { x: pos.x, y: pos.y },
    specialCd: 0,
  };
  mission.units.push(unit);
  return unit;
}

function saveCheckpoint(mission: MissionState, label: string): void {
  const snapshot: MissionState = { ...mission, checkpoint: null };
  mission.checkpoint = { label, json: JSON.stringify(snapshot) };
}

function restoreCheckpoint(mission: MissionState): boolean {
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
    psiShieldTrigger: layout.psiShieldTrigger,
    consumptionTrigger: layout.consumptionTrigger,
    fortressRect: layout.fortressRect,
    hero: {
      energy: 150,
      maxEnergy: 250,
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
    camera: { x: layout.heroSpawn.x - 2, y: layout.heroSpawn.y - 2 },
    time: 0,
    kills: 0,
    nukeKills: 0,
    paused: false,
    outcome: 'playing',
    nextId: 100,
    banner: {
      text: 'Perma-Cloaked! Turrets only detect (no ground gun) — Mind Blast (Q) to stun & clear!',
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

/** Raynor's autonomous waves matching exact Breakout progression. */
function spawnAlliedWave(mission: MissionState): void {
  let spawnLane = 0;
  for (const op of mission.outposts) {
    if (op.captured && op.spawnLaneIndex > spawnLane) {
      spawnLane = op.spawnLaneIndex;
    }
  }
  const origin = mission.laneWaypoints[spawnLane] ?? { x: 81, y: 52 };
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
  attacker?: MissionUnit,
): MissionUnit | null {
  let best: MissionUnit | null = null;
  let bestD = maxRadius;
  for (const u of mission.units) {
    if (u.side !== 'enemy' || u.hp <= 0) continue;
    if (attacker && !canAttackTarget(attacker, u)) continue;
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

      // Faithful SC2 Bunker pop-out: destroying an enemy Bunker ejects 3 garrisoned Marines!
      if (target.kind === 'bunker') {
        const offsets = [
          { dx: -0.7, dy: 0.3 },
          { dx: 0.7, dy: 0.3 },
          { dx: 0.0, dy: -0.6 },
        ];
        for (const o of offsets) {
          spawnUnit(mission, {
            side: 'enemy',
            kind: 'marine',
            x: target.x + o.dx,
            y: target.y + o.dy,
            outpostId: target.outpostId,
            cellId: target.cellId,
          });
        }
      }
    }
    return true;
  }
  return false;
}

function applyRadialSplash(
  mission: MissionState,
  attackerSide: 'player' | 'enemy',
  x: number,
  y: number,
  radius: number,
  baseDamage: number,
  source: 'hero' | 'nuke' | 'other',
  opts?: {
    groundOnly?: boolean;
    falloff?: boolean;
    ignoreArmor?: boolean;
    bonusStructure?: number;
  },
): number {
  let kills = 0;
  for (const u of mission.units) {
    if (u.hp <= 0 || u.side === attackerSide) continue;
    if (opts?.groundOnly && u.isAir) continue;
    const d = dist(x, y, u.x, u.y);
    const maxR = radius + MISSION_UNIT_DEFS[u.kind].radius;
    if (d > maxR) continue;
    // Authentic SC2 Siege Tank radial splash falloff: 100% inner / 50% mid / 25% outer
    let mult = 1.0;
    if (opts?.falloff) {
      if (d > radius * 0.7) mult = 0.25;
      else if (d > radius * 0.42) mult = 0.5;
    }
    const dmg = computeWeaponDamage(Math.round(baseDamage * mult), u, {
      ...(opts?.bonusStructure ? { bonusStructure: Math.round(opts.bonusStructure * mult) } : {}),
      ...(opts?.ignoreArmor ? { ignoreArmor: true } : {}),
    });
    if (dealDamage(mission, u, dmg, source)) kills++;
  }
  return kills;
}

/** Hellion straight-line flame attack (damages all ground enemies along a narrow beam!). */
function applyLineFlame(
  mission: MissionState,
  attacker: MissionUnit,
  target: MissionUnit,
  baseDamage: number,
  bonusLight: number,
  length: number,
  halfWidth: number,
): void {
  const dx = target.x - attacker.x;
  const dy = target.y - attacker.y;
  const d = Math.max(1e-4, Math.hypot(dx, dy));
  const ex = attacker.x + (dx / d) * length;
  const ey = attacker.y + (dy / d) * length;

  for (const u of mission.units) {
    if (u.hp <= 0 || u.side === attacker.side || u.isAir) continue;
    const perp = pointToSegmentDist(u.x, u.y, attacker.x, attacker.y, ex, ey);
    if (perp <= halfWidth + MISSION_UNIT_DEFS[u.kind].radius) {
      const dmg = computeWeaponDamage(baseDamage, u, { bonusLight });
      dealDamage(mission, u, dmg, 'other');
    }
  }

  mission.tracers.push({
    id: mission.nextId++,
    x1: attacker.x,
    y1: attacker.y,
    x2: ex,
    y2: ey,
    color: '#ff6b26',
    width: 5,
    ttl: 0.24,
    maxTtl: 0.24,
  });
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
    if (!t || !canAttackTarget(hero, t)) return false;
    hero.targetId = t.id;
    hero.moveGoal = null;
    return true;
  }

  // Q: Mind Blast (50 Energy, AoE 2.5, 35 armor-ignoring dmg + 2.5s stun disabling detection!)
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
        dealDamage(mission, u, 35, 'hero'); // Faithful SC2 Mind Blast: 35 spell dmg!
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

  // W: Psi Shield (30 Energy, 18s cd, instant 300-HP shield for 10s!)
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

  // E: Consumption (0 Energy, 10s cd, drains HALF of healthy ally bio HP non-lethally for 2x Energy!)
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

    const drain = Math.min(Math.floor(ally.hp * 0.5), ally.hp - 10);
    if (drain <= 0) return false;
    ally.hp -= drain;
    const energyGain = drain * 2; // Authentic SC2: 2 Energy per 1 HP drained!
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

  // R: Tosh Tactical Nuke (4 charges unlocked at Base 2, 4.5s drop, 750 + 200 vs structures!)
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
      damage: 750,
      bonusStructure: 200,
      elapsed: 0,
      delay: 4.5,
    });
    setBanner(mission, '☢ NUCLEAR LAUNCH DETECTED — 4.5s!', 'warn', 4.5);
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
  dmgScale = 1.0,
): void {
  const def = MISSION_UNIT_DEFS[u.kind];
  u.anim = 'attack';
  u.heading = Math.atan2(target.y - u.y, target.x - u.x);

  // Hellion: straight line flame attack (+6 vs Light)!
  if (def.lineSplash) {
    applyLineFlame(
      mission,
      u,
      target,
      Math.round(def.damage * dmgScale),
      Math.round((def.bonusLight ?? 0) * dmgScale),
      def.range + 0.5,
      def.splashRadius,
    );
    return;
  }

  // Siege Tank in Siege Mode: instant hitscan 60-dmg shell with radial splash falloff!
  if (u.kind === 'siege_tank' && u.sieged) {
    const shellDmg = Math.round(def.damage * dmgScale);
    applyRadialSplash(mission, u.side, target.x, target.y, def.splashRadius, shellDmg, 'other', {
      groundOnly: true,
      falloff: true,
    });
    mission.tracers.push({
      id: mission.nextId++,
      x1: u.x,
      y1: u.y,
      x2: target.x,
      y2: target.y,
      color: '#ff9a3c',
      width: 2.5,
      ttl: 0.18,
      maxTtl: 0.18,
    });
    mission.effects.push({
      id: mission.nextId++,
      kind: 'tank_shell',
      x: target.x,
      y: target.y,
      radius: def.splashRadius,
      elapsed: 0,
      duration: 0.38,
    });
    return;
  }

  // Siege Tank in Tank Mode (mobile): single-target 15 (+10 vs Armored)
  const baseDmg =
    u.kind === 'siege_tank'
      ? Math.round(TANK_MODE_DAMAGE * dmgScale)
      : Math.round(def.damage * dmgScale);
  const bonusArmored =
    u.kind === 'siege_tank'
      ? Math.round(TANK_MODE_BONUS_ARMORED * dmgScale)
      : Math.round((def.bonusArmored ?? 0) * dmgScale);
  const bonusLight = Math.round((def.bonusLight ?? 0) * dmgScale);
  const bonusStructure = Math.round((def.bonusStructure ?? 0) * dmgScale);

  const src = u.isHero ? 'hero' : 'other';
  const finalDmg = computeWeaponDamage(baseDmg, target, {
    bonusLight,
    bonusArmored,
    bonusStructure,
  });
  dealDamage(mission, target, finalDmg, src);

  mission.tracers.push({
    id: mission.nextId++,
    x1: u.x,
    y1: u.y,
    x2: target.x,
    y2: target.y,
    color: def.tracerColor,
    width: u.kind === 'diamondback' || u.kind === 'thor' ? 2.2 : 1.5,
    ttl: 0.14,
    maxTtl: 0.14,
  });
}

function checkProgressiveUnlocks(mission: MissionState, hero: MissionUnit): void {
  const psi = mission.psiShieldTrigger;
  if (
    !mission.hero.unlocked.psiShield &&
    (dist(hero.x, hero.y, psi.x, psi.y) <= psi.radius || mission.outposts[0]?.captured)
  ) {
    mission.hero.unlocked.psiShield = true;
    setBanner(
      mission,
      '✦ Unlocked PSI SHIELD (W)! Pop it to survive turrets & dive inside Tank deadzones!',
      'good',
      5.5,
    );
  }
  const con = mission.consumptionTrigger;
  if (
    !mission.hero.unlocked.consumption &&
    (dist(hero.x, hero.y, con.x, con.y) <= con.radius || mission.outposts[0]?.captured)
  ) {
    mission.hero.unlocked.consumption = true;
    setBanner(
      mission,
      '✦ Unlocked CONSUMPTION (E)! Siphon half HP off Raynor’s Marauders for 2× Energy!',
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
          fireAttack(mission, hero, target, 1.0);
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

  // Idle auto-fire at nearest enemy in rifle range (5.4 tiles)
  const inRange = findNearestEnemy(mission, hero.x, hero.y, def.range, 0, hero);
  if (inRange) {
    if (hero.attackCd <= 0) {
      hero.attackCd = def.attackCooldown;
      fireAttack(mission, hero, inRange, 1.0);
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
    if (def.range > 0 && (def.canHitGround || def.canHitAir)) {
      const t = findNearestEnemy(mission, u.x, u.y, def.range, 0, u);
      if (t && u.attackCd <= 0) {
        u.attackCd = def.attackCooldown;
        fireAttack(mission, u, t, 1.0);
      }
    }
    return;
  }

  // Siege Tank deploy/undeploy transition
  if (u.kind === 'siege_tank' && u.siegeTransition > 0) {
    u.siegeTransition = Math.max(0, u.siegeTransition - dt);
    u.anim = 'idle';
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
    // Allied Siege Tank auto-siege logic: deploy when ground enemy is in Siege range [3.0..11.2], undeploy when clear!
    if (u.kind === 'siege_tank') {
      const siegeTarget = findNearestEnemy(mission, u.x, u.y, 11.2, 2.8, u);
      const anyNearby = findNearestEnemy(mission, u.x, u.y, 11.5, 0, u);
      if (!u.sieged && siegeTarget) {
        u.sieged = true;
        u.siegeTransition = SIEGE_DEPLOY_SECONDS;
        u.anim = 'idle';
        return;
      }
      if (u.sieged && !anyNearby) {
        u.sieged = false;
        u.siegeTransition = SIEGE_DEPLOY_SECONDS;
        u.anim = 'idle';
        return;
      }
    }

    const r = effectiveRange(u);
    const minR = effectiveMinRange(u);
    const cd = u.kind === 'siege_tank' && !u.sieged ? TANK_MODE_COOLDOWN : def.attackCooldown;
    const inRange = findNearestEnemy(mission, u.x, u.y, r, minR, u);
    if (inRange) {
      if (u.attackCd <= 0) {
        u.attackCd = cd;
        fireAttack(mission, u, inRange, 1.0);
      } else {
        u.heading = Math.atan2(inRange.y - u.y, inRange.x - u.x);
        if (!def.fireWhileMoving) u.anim = 'idle';
      }
      // Faithful SC2 Diamondback: fires its railgun WHILE continuing to move!
      if (!def.fireWhileMoving) {
        return;
      }
    } else if (u.kind === 'siege_tank' && u.sieged) {
      // Deployed Siege Tanks cannot move while sieged
      u.anim = 'idle';
      return;
    }

    // Keep Raynor's lane waves focused on the main road (don't wander off into optional Cell Blocks A/B!)
    if (!(u.kind === 'siege_tank' && u.sieged)) {
      const nearby = findNearestEnemy(mission, u.x, u.y, Math.max(r + 1.0, 6.4), 0, u);
      if (nearby && nearby.cellId === null) {
        const dToNearby = dist(u.x, u.y, nearby.x, nearby.y);
        // Diamondbacks smoothly close to ~3.5 tiles while firing on the move!
        if (!def.fireWhileMoving || dToNearby > 3.5) {
          moveUnit(mission.map, u, nearby, def.speed * dt);
          return;
        }
      }
    }
  }

  if (u.kind === 'siege_tank' && u.sieged) {
    u.anim = 'idle';
    return;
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

  // Enemy Factory: produces Hellions and replaces lost base SCVs (no magic self-repair!)
  if (u.kind === 'factory') {
    u.spawnTimer -= dt;
    if (u.spawnTimer <= 0) {
      u.spawnTimer = 15;
      const baseScvs = mission.units.filter(
        (e) =>
          e.side === 'enemy' &&
          e.kind === 'scv' &&
          e.hp > 0 &&
          e.outpostId === u.outpostId &&
          dist(e.x, e.y, u.x, u.y) <= 12,
      ).length;
      if (baseScvs < 2) {
        spawnUnit(mission, {
          side: 'enemy',
          kind: 'scv',
          x: u.x,
          y: u.y + 2.0,
          outpostId: u.outpostId,
        });
      } else {
        const nearbyMobile = mission.units.filter(
          (e) =>
            e.side === 'enemy' &&
            !e.isStructure &&
            e.kind !== 'scv' &&
            e.hp > 0 &&
            dist(e.x, e.y, u.x, u.y) <= 10,
        ).length;
        if (nearbyMobile < 5) {
          spawnUnit(mission, {
            side: 'enemy',
            kind: 'hellion',
            x: u.x,
            y: u.y + 2.2,
            outpostId: u.outpostId,
          });
        }
      }
    }
    return;
  }

  // Enemy Starport: rebuilds patrolling Fortress Ravens until Tosh destroys the Starport!
  if (u.kind === 'starport') {
    u.spawnTimer -= dt;
    if (u.spawnTimer <= 0) {
      u.spawnTimer = 26;
      const f = mission.fortressRect;
      const fortressRavens = mission.units.filter(
        (e) =>
          e.side === 'enemy' &&
          e.kind === 'raven' &&
          e.hp > 0 &&
          e.x >= f.x0 &&
          e.x <= f.x1 &&
          e.y >= f.y0 &&
          e.y <= f.y1,
      ).length;
      if (fortressRavens < 2) {
        spawnUnit(mission, {
          side: 'enemy',
          kind: 'raven',
          x: u.x,
          y: u.y + 1.5,
          patrol: [
            { x: 10, y: 15 },
            { x: 24, y: 15 },
          ],
        });
      }
    }
    return;
  }

  // Enemy SCV: repairs nearby damaged friendly Bunkers, Turrets, Siege Tanks, and structures!
  if (def.isRepairer) {
    let bestTarget: MissionUnit | null = null;
    let bestRatio = 0.99;
    for (const ally of mission.units) {
      if (ally.side !== 'enemy' || ally.hp <= 0 || ally.id === u.id) continue;
      const aDef = MISSION_UNIT_DEFS[ally.kind];
      if (!aDef.isMech && !ally.isStructure) continue;
      if (ally.kind === 'scv') continue;
      const r = ally.hp / Math.max(1, ally.maxHp);
      if (r < bestRatio && dist(u.guardPos.x, u.guardPos.y, ally.x, ally.y) <= 9.5) {
        bestRatio = r;
        bestTarget = ally;
      }
    }
    if (bestTarget) {
      const reach = def.range + MISSION_UNIT_DEFS[bestTarget.kind].radius;
      if (dist(u.x, u.y, bestTarget.x, bestTarget.y) <= reach) {
        u.anim = 'attack';
        u.heading = Math.atan2(bestTarget.y - u.y, bestTarget.x - u.x);
        if (u.attackCd <= 0) {
          u.attackCd = def.attackCooldown;
          bestTarget.hp = Math.min(bestTarget.maxHp, bestTarget.hp + def.damage);
          mission.tracers.push({
            id: mission.nextId++,
            x1: u.x,
            y1: u.y,
            x2: bestTarget.x,
            y2: bestTarget.y,
            color: '#ffd24c',
            width: 2,
            ttl: 0.16,
            maxTtl: 0.16,
          });
        }
        return;
      }
      moveUnit(mission.map, u, bestTarget, def.speed * dt);
      return;
    }
    if (dist(u.x, u.y, u.guardPos.x, u.guardPos.y) > 1.2) {
      moveUnit(mission.map, u, u.guardPos, def.speed * dt);
    } else {
      u.anim = 'idle';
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

  // Dominion Ghost EMP Ambush! Not a passive detector — fires EMP if Tosh walks down the center road (hugging the south wall avoids it!)
  if (u.kind === 'ghost' && u.specialCd <= 0) {
    const hero = getHero(mission);
    if (hero && dist(u.x, u.y, hero.x, hero.y) <= 5.6) {
      u.specialCd = 14.0;
      u.heading = Math.atan2(hero.y - u.y, hero.x - u.x);
      mission.pendingStrikes.push({
        id: mission.nextId++,
        kind: 'ghost_emp',
        attackerSide: 'enemy',
        x: hero.x,
        y: hero.y,
        radius: 2.8,
        damage: 0,
        bonusStructure: 0,
        elapsed: 0,
        delay: 0.35,
      });
      setBanner(mission, '⚠ Dominion Ghost firing EMP Round!', 'warn', 2.8);
    }
  }

  const r = effectiveRange(u);
  const minR = effectiveMinRange(u);
  if (r <= 0 || (!def.canHitGround && !def.canHitAir)) return;

  const isImmobile = u.isStatic || (u.kind === 'siege_tank' && u.sieged);

  // Find closest VISIBLE valid player unit outside `minR` (Siege Tank deadzone + air/ground check!)
  let target: MissionUnit | null = null;
  let bestDist = isImmobile ? r : Math.max(r + 2.0, 8.5);
  for (const p of mission.units) {
    if (p.side !== 'player' || p.hp <= 0) continue;
    if (!canAttackTarget(u, p)) continue;
    if (p.isHero && !mission.hero.detected) continue;
    const d = dist(u.x, u.y, p.x, p.y);
    if (d < minR) continue; // Inside Siege Tank deadzone -> Tank cannot shoot!
    if (d <= bestDist + MISSION_UNIT_DEFS[p.kind].radius) {
      bestDist = d;
      target = p;
    }
  }

  if (target) {
    const reach = r + MISSION_UNIT_DEFS[target.kind].radius;
    const d = dist(u.x, u.y, target.x, target.y);
    if (d <= reach && d >= minR) {
      if (u.attackCd <= 0) {
        u.attackCd = def.attackCooldown;
        fireAttack(mission, u, target, dmgScale);
      } else {
        u.heading = Math.atan2(target.y - u.y, target.x - u.x);
        u.anim = 'idle';
      }
      return;
    }
    if (!isImmobile && dist(u.x, u.y, u.guardPos.x, u.guardPos.y) <= 6.5) {
      moveUnit(mission.map, u, target, def.speed * dt);
      return;
    }
  }

  if (!isImmobile && dist(u.x, u.y, u.guardPos.x, u.guardPos.y) > 1.2) {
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
          mission.hero.energy = Math.max(0, mission.hero.energy - 100);
          hero.shield = 0;
          mission.hero.psiShieldTimer = 0;
          mission.hero.empRevealTimer = 10.0;
          setBanner(
            mission,
            'EMP HIT! -100 Energy & decloaked 10s — retreat to Raynor for cloak & Consumption!',
            'warn',
            4.5,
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
        applyRadialSplash(mission, s.attackerSide, s.x, s.y, s.radius, s.damage, 'nuke', {
          ignoreArmor: true,
          bonusStructure: s.bonusStructure,
        });
        mission.effects.push({
          id: mission.nextId++,
          kind: 'nuke_blast',
          x: s.x,
          y: s.y,
          radius: s.radius,
          elapsed: 0,
          duration: 1.3,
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
      const laneIdx = cell.id === 'cell_a' ? 4 : 6;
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

  // Snapshot length so units popped out of dying Bunkers step on the next tick cleanly.
  const count = mission.units.length;
  for (let i = 0; i < count; i++) {
    const u = mission.units[i];
    if (!u || u.hp <= 0) continue;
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
