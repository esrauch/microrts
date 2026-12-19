/**
 * Pure headless simulation for multi-mission single-hero RTS scenarios:
 * - Mission 1: StarCraft II "Breakout" (Tosh + Raynor autonomous waves)
 * - Mission 2: StarCraft II "Ghost of a Chance" (Nova + Snipe, Domination, Squad Orders, 3 Sections)
 *
 * Zero Canvas, DOM, or rendering imports.
 */
import { buildEnemyWithinLayout } from './enemy_within';
import { buildGhostOfAChanceLayout } from './ghost_of_a_chance';
import {
  BREAKOUT_SPELLS,
  HERO_COMBAT_PROFILES,
  KERRIGAN_SPELLS,
  MISSION_UNIT_DEFS,
  NIADRA_SPELLS,
  NOVA_SPELLS,
  URSADON_HOST_SPELLS,
  type HeroCombatProfile,
} from './loadout';
import { walkable, type GameMap } from './map';
import type {
  Difficulty,
  MissionCommand,
  MissionId,
  MissionState,
  MissionUnit,
  MissionUnitKind,
  ReinforcementDropSpec,
  SpellSlot,
  SpellSpec,
  Vec2,
} from './mission_types';
import { findNextWaypoint, stepToward } from './path';
import { buildPrisonBreakLayout } from './prison_break';
import { buildSupremeLayout } from './supreme';

const DIFFICULTY_SCALE: Record<Difficulty, { hp: number; dmg: number }> = {
  standard: { hp: 1.0, dmg: 1.0 },
  hard: { hp: 1.25, dmg: 1.2 },
  brutal: { hp: 1.5, dmg: 1.4 },
};

/** Slow SC2-like passive energy regen so Consumption (Tosh) & smart casting (Nova) matter! */
const TOSH_PASSIVE_ENERGY_REGEN = 0.85;
const NOVA_PASSIVE_ENERGY_REGEN = 2.4;
const NIADRA_PASSIVE_ENERGY_REGEN = 6.2;
const KERRIGAN_PASSIVE_ENERGY_REGEN = 14.0; // Authentic SC2 Supreme rapid energy regen!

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

export function getDominatedUnit(mission: MissionState): MissionUnit | null {
  if (mission.hero.dominatedUnitId === null) return null;
  return (
    mission.units.find(
      (u) =>
        u.id === mission.hero.dominatedUnitId && u.side === 'player' && u.dominated && u.hp > 0,
    ) ?? null
  );
}

export function getHostedUrsadon(mission: MissionState): MissionUnit | null {
  const id = mission.enemyWithin?.hostedUrsadonId;
  if (id === null || id === undefined) return null;
  return mission.units.find((u) => u.id === id && u.hp > 0) ?? null;
}

/** Active command-bar spell spec for slot 0..3 (swaps to Ursadon Leap / Consume Host while piloting!). */
export function getActiveSpellSpec(mission: MissionState, slot: 0 | 1 | 2 | 3): SpellSpec {
  if (
    mission.enemyWithin?.hostedUrsadonId !== null &&
    mission.enemyWithin?.hostedUrsadonId !== undefined
  ) {
    if (slot === 0) return URSADON_HOST_SPELLS[0];
    if (slot === 1) return URSADON_HOST_SPELLS[1];
  }
  return mission.spells[slot];
}

export function getActiveBoss(mission: MissionState): MissionUnit | null {
  const id = mission.supreme?.activeBossId;
  if (id === null || id === undefined) return null;
  return mission.units.find((u) => u.id === id && u.hp > 0) ?? null;
}

export function getHeroCombatProfile(mission: MissionState): HeroCombatProfile {
  if (mission.heroKit === 'nova') return HERO_COMBAT_PROFILES.nova;
  if (mission.heroKit === 'kerrigan') return HERO_COMBAT_PROFILES.kerrigan;
  if (mission.heroKit === 'niadra') {
    const tier = mission.enemyWithin?.evolutionTier ?? 0;
    if (tier >= 3) return HERO_COMBAT_PROFILES.niadra_stage3;
    if (tier === 2) return HERO_COMBAT_PROFILES.niadra_stage2;
    if (tier === 1) return HERO_COMBAT_PROFILES.niadra_stage1;
    return HERO_COMBAT_PROFILES.niadra_larva;
  }
  return HERO_COMBAT_PROFILES.tosh;
}

/** Whether `attacker` is allowed to shoot `target` (enforces SC2 ground-only & air-only weapons!). */
export function canAttackTarget(
  attacker: MissionUnit,
  target: MissionUnit,
  mission?: MissionState,
): boolean {
  if (target.burrowed || target.kind === 'xelnaga_relic') return false;
  if (attacker.isHero && mission) {
    const prof = getHeroCombatProfile(mission);
    if (prof.damage <= 0) return false;
    return target.isAir ? prof.canHitAir : true;
  }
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
    armorOverride?: number;
  },
): number {
  const tDef = MISSION_UNIT_DEFS[target.kind];
  let raw = baseDamage;
  if (tDef.armorClass === 'light' && opts?.bonusLight) raw += opts.bonusLight;
  if (tDef.armorClass === 'armored' && opts?.bonusArmored) raw += opts.bonusArmored;
  if (target.isStructure && opts?.bonusStructure) raw += opts.bonusStructure;
  const armor = opts?.ignoreArmor ? 0 : (opts?.armorOverride ?? tDef.armor);
  return Math.max(1, Math.round(raw - armor));
}

function effectiveRange(u: MissionUnit): number {
  const def = MISSION_UNIT_DEFS[u.kind];
  if (u.kind === 'siege_tank' && !u.sieged) return TANK_MODE_RANGE;
  return def.range;
}

function effectiveMinRange(u: MissionUnit): number {
  if (u.kind === 'siege_tank' && !u.sieged) return 0;
  return u.minRange;
}

function syncUnlockSlots(mission: MissionState): void {
  if (mission.heroKit === 'tosh') {
    mission.hero.unlockedSlots = [
      mission.hero.unlocked.mindBlast,
      mission.hero.unlocked.psiShield,
      mission.hero.unlocked.consumption,
      mission.hero.unlocked.nuke,
    ];
  } else {
    mission.hero.unlocked.nuke = mission.hero.unlockedSlots[3];
  }
}

/** Best allied bio unit within Consumption range (prefers high-HP Marauders, non-lethal). */
export function findConsumptionTarget(mission: MissionState): MissionUnit | null {
  if (mission.heroKit !== 'tosh') return null;
  const hero = getHero(mission);
  if (!hero) return null;
  const maxR = BREAKOUT_SPELLS[2].range;
  let best: MissionUnit | null = null;
  let bestScore = -1;
  for (const u of mission.units) {
    if (
      u.side !== 'player' ||
      u.isHero ||
      !u.isBio ||
      u.hp <= 20 ||
      u.sectionIndex !== mission.sectionIndex
    ) {
      continue;
    }
    if (dist(hero.x, hero.y, u.x, u.y) > maxR) continue;
    const score = u.hp + (u.kind === 'marauder' ? 60 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = u;
    }
  }
  return best;
}

/** Find nearest enemy eligible for Nova's Snipe (biological, non-structure, active section). */
export function findSnipeTarget(
  mission: MissionState,
  x: number,
  y: number,
  snapRadius = 2.6,
): MissionUnit | null {
  let best: MissionUnit | null = null;
  let bestD = snapRadius;
  for (const u of mission.units) {
    if (
      u.side !== 'enemy' ||
      u.hp <= 0 ||
      u.sectionIndex !== mission.sectionIndex ||
      !u.isBio ||
      u.isStructure ||
      u.caged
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

/** Find nearest enemy eligible for Nova's Domination (non-structure, non-hero, non-spectre, uncaged). */
export function findDominationTarget(
  mission: MissionState,
  x: number,
  y: number,
  snapRadius = 2.8,
): MissionUnit | null {
  let best: MissionUnit | null = null;
  let bestD = snapRadius;
  for (const u of mission.units) {
    if (
      u.side !== 'enemy' ||
      u.hp <= 0 ||
      u.sectionIndex !== mission.sectionIndex ||
      u.isStructure ||
      u.isHero ||
      u.kind === 'spectre' ||
      u.caged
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
    sectionIndex?: number;
    isHero?: boolean;
    isAllyWave?: boolean;
    isSquad?: boolean;
    laneIndex?: number;
    outpostId?: string | null;
    cellId?: string | null;
    gateId?: string | null;
    zoneTag?: string | null;
    label?: string | null;
    patrol?: readonly Vec2[];
    sieged?: boolean;
    caged?: boolean;
    isSwarm?: boolean;
    passivePrey?: boolean;
    biomassValue?: number;
    supplyCost?: number;
    purgePrey?: boolean;
    clearGateId?: string | null;
    isBoss?: boolean;
    phaseTimer?: number;
  },
): MissionUnit {
  const def = MISSION_UNIT_DEFS[opts.kind];
  const scale =
    opts.side === 'enemy' && !opts.passivePrey
      ? DIFFICULTY_SCALE[mission.difficulty]
      : { hp: 1, dmg: 1 };
  // Keep enemy Spectres exact 100 HP on Standard/Hard so Nova's 125-dmg Snipe cleanly 1-shots them!
  const hpMult = opts.kind === 'spectre' && mission.difficulty !== 'brutal' ? 1.0 : scale.hp;
  const maxHp = Math.round(def.hp * hpMult);
  const maxShield = def.maxShield ? Math.round(def.maxShield * scale.hp) : 0;
  const pos =
    def.isAir || def.isStatic || opts.caged
      ? { x: opts.x, y: opts.y }
      : nearestWalkable(mission.map, opts.x, opts.y);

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
    isSquad: opts.isSquad ?? false,
    dominated: false,
    sectionIndex: opts.sectionIndex ?? mission.sectionIndex,
    outpostId: opts.outpostId ?? null,
    cellId: opts.cellId ?? null,
    gateId: opts.gateId ?? null,
    zoneTag: opts.zoneTag ?? null,
    label: opts.label ?? null,
    x: pos.x,
    y: pos.y,
    hp: maxHp,
    maxHp,
    shield: maxShield,
    maxShield,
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
    specialCd: opts.kind === 'spectre' ? 2.5 : 0,
    caged: opts.caged ?? false,
    ...(opts.isSwarm ? { isSwarm: true } : {}),
    ...(opts.passivePrey ? { passivePrey: true } : {}),
    ...(opts.biomassValue !== undefined ? { biomassValue: opts.biomassValue } : {}),
    ...(opts.supplyCost !== undefined ? { supplyCost: opts.supplyCost } : {}),
    ...(opts.purgePrey ? { purgePrey: true } : {}),
    clearGateId: opts.clearGateId ?? null,
    shieldRegenDelay: 0,
    ...(opts.isBoss ? { isBoss: true, bossPhase: 0, bossPatternIndex: 0 } : {}),
    ...(opts.phaseTimer !== undefined ? { phaseTimer: opts.phaseTimer } : {}),
  };
  mission.units.push(unit);
  return unit;
}

function spawnSquadGroup(
  mission: MissionState,
  origin: Vec2,
  specs: readonly ReinforcementDropSpec[],
  sectionIndex: number,
): Vec2 | null {
  if (specs.length === 0) return null;
  let sx = 0;
  let sy = 0;
  for (const s of specs) {
    const u = spawnUnit(mission, {
      side: 'player',
      kind: s.kind,
      x: origin.x + s.dx,
      y: origin.y + s.dy,
      sectionIndex,
      isSquad: !mission.supreme,
      ...(mission.supreme ? { isSwarm: true } : {}),
      sieged: false,
    });
    sx += u.x;
    sy += u.y;
  }
  return { x: sx / specs.length, y: sy / specs.length };
}

function syncGateTiles(mission: MissionState): void {
  const { width, height, tiles } = mission.map;
  for (const g of mission.gates) {
    const targetTile = g.open ? 'grass' : 'rock';
    for (const gt of g.tiles) {
      const tx = Math.floor(gt.x);
      const ty = Math.floor(gt.y);
      if (tx >= 0 && tx < width && ty >= 0 && ty < height) {
        tiles[ty * width + tx] = targetTile;
      }
    }
  }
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
  mission.sectionIndex = parsed.sectionIndex;
  mission.gates = parsed.gates;
  mission.silos = parsed.silos;
  mission.reinforcementZones = parsed.reinforcementZones;
  mission.squadOrder = parsed.squadOrder;
  mission.spectresKilled = parsed.spectresKilled;
  mission.enemyWithin = parsed.enemyWithin;
  mission.supreme = parsed.supreme;
  mission.hazards = parsed.hazards;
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
  syncGateTiles(mission);
  syncUnlockSlots(mission);
  setBanner(mission, `Checkpoint restored: ${saved.label}`, 'info', 3.5);
  return true;
}

/** Create the authentic Breakout vertical slice mission. */
export function createPrisonBreakMission(difficulty: Difficulty = 'standard'): MissionState {
  const layout = buildPrisonBreakLayout();
  const mission: MissionState = {
    id: 'breakout',
    title: 'Breakout · New Folsom Prison',
    heroName: 'Tosh',
    heroKit: 'tosh',
    theme: 'volcanic',
    difficulty,
    map: layout.map,
    spells: BREAKOUT_SPELLS,
    hasWaves: true,
    laneWaypoints: layout.laneWaypoints,
    psiShieldTrigger: layout.psiShieldTrigger,
    consumptionTrigger: layout.consumptionTrigger,
    fortressRect: layout.fortressRect,
    sections: [],
    sectionIndex: 0,
    gates: [],
    silos: [],
    reinforcementZones: [],
    squadOrder: null,
    spectresKilled: 0,
    spectresTotal: 0,
    enemyWithin: null,
    supreme: null,
    hazards: [],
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
      unlockedSlots: [true, false, false, false],
      detected: false,
      empRevealTimer: 0,
      nukeCharges: 0,
      maxNukeCharges: 4,
      lowestHp: HERO_COMBAT_PROFILES.tosh.hp,
      dominatedUnitId: null,
      dominatedKills: 0,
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

/** Create the authentic 3-section SC2 "Ghost of a Chance" mission. */
export function createGhostOfAChanceMission(difficulty: Difficulty = 'standard'): MissionState {
  const layout = buildGhostOfAChanceLayout();
  const sec0 = layout.sections[0];
  if (!sec0) throw new Error('Ghost of a Chance layout missing section 0');
  const mission: MissionState = {
    id: 'ghost_of_a_chance',
    title: 'Ghost of a Chance · Orbital Complex',
    heroName: 'Nova',
    heroKit: 'nova',
    theme: 'orbital',
    difficulty,
    map: layout.map,
    spells: NOVA_SPELLS,
    hasWaves: false,
    laneWaypoints: [],
    psiShieldTrigger: { x: -100, y: -100, radius: 0 },
    consumptionTrigger: { x: -100, y: -100, radius: 0 },
    fortressRect: { x0: 0, y0: 0, x1: 0, y1: 0 },
    sections: layout.sections,
    sectionIndex: 0,
    gates: layout.gates.map((g) => ({ ...g, tiles: g.tiles.map((t) => ({ ...t })) })),
    silos: layout.silos.map((s) => ({ ...s })),
    reinforcementZones: layout.reinforcementZones.map((rz) => ({ ...rz })),
    squadOrder: null,
    spectresKilled: 0,
    spectresTotal: layout.spectresTotal,
    enemyWithin: null,
    supreme: null,
    hazards: [],
    hero: {
      energy: 150,
      maxEnergy: 250,
      psiShieldTimer: 0,
      cooldowns: [0, 0, 0, 0],
      unlocked: {
        mindBlast: true,
        psiShield: true,
        consumption: true,
        nuke: false,
      },
      unlockedSlots: [true, true, true, false],
      detected: false,
      empRevealTimer: 0,
      nukeCharges: 0,
      maxNukeCharges: 4,
      lowestHp: HERO_COMBAT_PROFILES.nova.hp,
      dominatedUnitId: null,
      dominatedKills: 0,
    },
    units: [],
    outposts: [],
    cells: [],
    tracers: [],
    effects: [],
    pendingStrikes: [],
    deaths: [],
    waveTimer: 0,
    waveInterval: 0,
    waveCount: 0,
    camera: { x: sec0.heroSpawn.x - 2, y: sec0.heroSpawn.y - 2 },
    time: 0,
    kills: 0,
    nukeKills: 0,
    paused: false,
    outcome: 'playing',
    nextId: 100,
    banner: {
      text: sec0.introBanner,
      tone: 'info',
      remaining: 7.0,
    },
    checkpoint: null,
  };

  const nova = spawnUnit(mission, {
    side: 'player',
    kind: 'hero',
    x: sec0.heroSpawn.x,
    y: sec0.heroSpawn.y,
    sectionIndex: 0,
    isHero: true,
  });
  nova.hp = HERO_COMBAT_PROFILES.nova.hp;
  nova.maxHp = HERO_COMBAT_PROFILES.nova.hp;

  const squadPos = spawnSquadGroup(mission, sec0.heroSpawn, sec0.startSquad, 0);
  if (squadPos) {
    mission.squadOrder = { x: squadPos.x, y: squadPos.y, targetId: null };
  }

  for (const spec of layout.units) {
    spawnUnit(mission, {
      side: spec.side,
      kind: spec.kind,
      x: spec.x,
      y: spec.y,
      sectionIndex: spec.sectionIndex,
      isSquad: spec.isSquad ?? false,
      gateId: spec.gateId ?? null,
      zoneTag: spec.zoneTag ?? null,
      label: spec.label ?? null,
      ...(spec.patrol ? { patrol: spec.patrol } : {}),
      ...(spec.sieged !== undefined ? { sieged: spec.sieged } : {}),
      ...(spec.caged !== undefined ? { caged: spec.caged } : {}),
    });
  }

  saveCheckpoint(mission, sec0.name);
  return mission;
}

/** Create the authentic SC2 Heart of the Swarm "Enemy Within" mission (Niadra mobile Hive). */
export function createEnemyWithinMission(difficulty: Difficulty = 'standard'): MissionState {
  const layout = buildEnemyWithinLayout();
  const mission: MissionState = {
    id: 'enemy_within',
    title: 'Enemy Within · Protoss Ark Ship',
    heroName: 'Niadra',
    heroKit: 'niadra',
    theme: 'protoss_ship',
    difficulty,
    map: layout.map,
    spells: NIADRA_SPELLS,
    hasWaves: false,
    laneWaypoints: [],
    psiShieldTrigger: { x: -100, y: -100, radius: 0 },
    consumptionTrigger: { x: -100, y: -100, radius: 0 },
    fortressRect: { x0: 0, y0: 0, x1: 0, y1: 0 },
    sections: [],
    sectionIndex: 0,
    gates: layout.gates.map((g) => ({ ...g, tiles: g.tiles.map((t) => ({ ...t })) })),
    silos: [],
    reinforcementZones: [],
    squadOrder: null,
    spectresKilled: 0,
    spectresTotal: 0,
    enemyWithin: {
      evolutionTier: 0,
      biomass: 0,
      supplyUsed: 0,
      maxSupply: 12,
      stage: 'hunt_biomass',
      hostedUrsadonId: null,
      larvaHidden: false,
      cocoonTimer: null,
      bonusPurgeAlerted: false,
      steamVents: layout.steamVents,
      ventZone: layout.ventZone,
      stasisSafeZone: layout.stasisSafeZone,
      warpBlastRect: layout.warpBlastRect,
      meltdownTimer: null,
      podLaunchTimer: null,
      minPodTimerAtClear: 85,
      bonusUrsadonInfested: false,
      ursadonKills: 0,
      escapePodsTotal: layout.escapePodsTotal,
      bridgeMinX: layout.bridgeMinX,
      protossKilled: 0,
      protossTotal: layout.protossTotal,
    },
    supreme: null,
    hazards: [],
    hero: {
      energy: 100,
      maxEnergy: 200,
      psiShieldTimer: 0,
      cooldowns: [0, 0, 0, 0],
      unlocked: {
        mindBlast: true,
        psiShield: false,
        consumption: false,
        nuke: false,
      },
      unlockedSlots: [true, false, false, false],
      detected: true,
      empRevealTimer: 0,
      nukeCharges: 0,
      maxNukeCharges: 0,
      lowestHp: HERO_COMBAT_PROFILES.niadra_larva.hp,
      dominatedUnitId: null,
      dominatedKills: 0,
    },
    units: [],
    outposts: [],
    cells: [],
    tracers: [],
    effects: [],
    pendingStrikes: [],
    deaths: [],
    waveTimer: 0,
    waveInterval: 0,
    waveCount: 0,
    camera: { x: layout.heroSpawn.x - 1, y: layout.heroSpawn.y - 2 },
    time: 0,
    kills: 0,
    nukeKills: 0,
    paused: false,
    outcome: 'playing',
    nextId: 100,
    banner: {
      text: 'Tiny Zerg Larva! Hide in Steam Vents to slip past patrols, then press Q to hijack the Giant Ursadon!',
      tone: 'info',
      remaining: 7.5,
    },
    checkpoint: null,
  };

  // Niadra starts as a tiny 45-HP non-combat stealth Parasite, growing up to a 650-HP Apex Broodmother!
  const niadra = spawnUnit(mission, {
    side: 'player',
    kind: 'hero',
    x: layout.heroSpawn.x,
    y: layout.heroSpawn.y,
    isHero: true,
  });
  niadra.hp = HERO_COMBAT_PROFILES.niadra_larva.hp;
  niadra.maxHp = HERO_COMBAT_PROFILES.niadra_larva.hp;

  for (const spec of layout.units) {
    spawnUnit(mission, {
      side: spec.side,
      kind: spec.kind,
      x: spec.x,
      y: spec.y,
      ...(spec.passivePrey ? { passivePrey: true } : {}),
      ...(spec.biomassValue !== undefined ? { biomassValue: spec.biomassValue } : {}),
      ...(spec.purgePrey ? { purgePrey: true } : {}),
      ...(spec.patrol ? { patrol: spec.patrol } : {}),
      clearGateId: spec.clearGateId ?? null,
      zoneTag: spec.zoneTag ?? null,
      label: spec.label ?? null,
    });
  }

  saveCheckpoint(mission, 'Stasis Zoo Entry');
  return mission;
}

/** Create Mission 4: SC2 HotS "Supreme" (Primal Kerrigan Telegraphed-Boss Gauntlet). */
export function createSupremeMission(difficulty: Difficulty = 'standard'): MissionState {
  const layout = buildSupremeLayout();
  const mission: MissionState = {
    id: 'supreme',
    title: 'Supreme · Zerus Volcanic Jungle',
    heroName: 'Primal Kerrigan',
    heroKit: 'kerrigan',
    theme: 'zerus_jungle',
    difficulty,
    map: layout.map,
    spells: KERRIGAN_SPELLS,
    hasWaves: false,
    laneWaypoints: [],
    psiShieldTrigger: { x: -100, y: -100, radius: 0 },
    consumptionTrigger: { x: -100, y: -100, radius: 0 },
    fortressRect: { x0: 0, y0: 0, x1: 0, y1: 0 },
    sections: [],
    sectionIndex: 0,
    gates: layout.gates.map((g) => ({ ...g, tiles: g.tiles.map((t) => ({ ...t })) })),
    silos: [],
    reinforcementZones: layout.reinforcementZones.map((rz) => ({ ...rz })),
    squadOrder: null,
    spectresKilled: 0,
    spectresTotal: 0,
    enemyWithin: null,
    supreme: {
      bossesKilled: 0,
      bossesTotal: 4,
      activeBossId: null,
      relicsCollected: 0,
      relicsTotal: layout.relicsTotal,
      kerriganKills: 0,
      arenas: layout.arenas.map((a) => ({ ...a })),
    },
    hazards: [],
    hero: {
      energy: 150,
      maxEnergy: 150,
      psiShieldTimer: 0,
      cooldowns: [0, 0, 0, 0],
      unlocked: {
        mindBlast: true,
        psiShield: true,
        consumption: true,
        nuke: true,
      },
      unlockedSlots: [true, true, true, true],
      detected: true,
      empRevealTimer: 0,
      nukeCharges: 0,
      maxNukeCharges: 0,
      lowestHp: HERO_COMBAT_PROFILES.kerrigan.hp,
      dominatedUnitId: null,
      dominatedKills: 0,
    },
    units: [],
    outposts: [],
    cells: [],
    tracers: [],
    effects: [],
    pendingStrikes: [],
    deaths: [],
    waveTimer: 0,
    waveInterval: 0,
    waveCount: 0,
    camera: { x: layout.heroSpawn.x, y: layout.heroSpawn.y + 1 },
    time: 0,
    kills: 0,
    nukeKills: 0,
    paused: false,
    outcome: 'playing',
    nextId: 100,
    banner: {
      text: 'PRIMAL KERRIGAN AWAKENED! Leap (Q), Shift-Dash (W), Mend (E), Banelings (R) — dodge red boss telegraphs!',
      tone: 'info',
      remaining: 7.5,
    },
    checkpoint: null,
  };

  const kerrigan = spawnUnit(mission, {
    side: 'player',
    kind: 'hero',
    x: layout.heroSpawn.x,
    y: layout.heroSpawn.y,
    isHero: true,
  });
  kerrigan.hp = HERO_COMBAT_PROFILES.kerrigan.hp;
  kerrigan.maxHp = HERO_COMBAT_PROFILES.kerrigan.hp;

  for (const spec of layout.units) {
    spawnUnit(mission, {
      side: spec.side,
      kind: spec.kind,
      x: spec.x,
      y: spec.y,
      ...(spec.side === 'player' ? { isSwarm: true } : {}),
      ...(spec.isBoss ? { isBoss: true } : {}),
      ...(spec.kind === 'primal_egg' ? { phaseTimer: 7.5 } : {}),
      clearGateId: spec.clearGateId ?? null,
      zoneTag: spec.zoneTag ?? null,
      label: spec.label ?? null,
    });
  }

  saveCheckpoint(mission, 'Zerus Landing');
  return mission;
}

/** Generalized mission factory used by the Level Selector & main loop. */
export function createMission(id: MissionId, difficulty: Difficulty = 'standard'): MissionState {
  if (id === 'ghost_of_a_chance') {
    return createGhostOfAChanceMission(difficulty);
  }
  if (id === 'enemy_within') {
    return createEnemyWithinMission(difficulty);
  }
  if (id === 'supreme') {
    return createSupremeMission(difficulty);
  }
  return createPrisonBreakMission(difficulty);
}

/** Raynor's autonomous waves matching exact Breakout progression. */
function spawnAlliedWave(mission: MissionState): void {
  if (!mission.hasWaves) return;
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
  skipPassivePrey = false,
): MissionUnit | null {
  let best: MissionUnit | null = null;
  let bestD = maxRadius;
  for (const u of mission.units) {
    if (u.side !== 'enemy' || u.hp <= 0 || u.sectionIndex !== mission.sectionIndex || u.caged) {
      continue;
    }
    if (skipPassivePrey && u.passivePrey) continue;
    if (attacker && !canAttackTarget(attacker, u, mission)) continue;
    const d = dist(x, y, u.x, u.y);
    if (d < minRadius) continue;
    if (d <= bestD + MISSION_UNIT_DEFS[u.kind].radius) {
      bestD = d;
      best = u;
    }
  }
  return best;
}

/** Recompute Niadra's live Swarm supply consumption. */
function recomputeSwarmSupply(mission: MissionState): number {
  const ew = mission.enemyWithin;
  if (!ew) return 0;
  let used = 0;
  for (const u of mission.units) {
    if (u.side === 'player' && u.isSwarm && u.hp > 0) {
      used += u.supplyCost ?? 0;
    }
  }
  ew.supplyUsed = used;
  return used;
}

/** Complete the Vent Shaft Cocoon transformation into Broodmother Niadra (Stage 1)! */
function hatchIntoBroodmother(mission: MissionState, hero: MissionUnit): void {
  const ew = mission.enemyWithin;
  if (!ew || ew.evolutionTier >= 1) return;
  ew.evolutionTier = 1;
  ew.cocoonTimer = null;
  ew.larvaHidden = false;
  ew.maxSupply = 12;
  mission.hero.unlockedSlots[1] = true;
  hero.maxHp = HERO_COMBAT_PROFILES.niadra_stage1.hp;
  hero.hp = HERO_COMBAT_PROFILES.niadra_stage1.hp;
  if (ew.stage === 'hunt_biomass' || ew.stage === 'find_vent') {
    ew.stage = 'destroy_warp';
  }
  // Birth 4 starter Zerglings right out of the vent!
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const pos = nearestWalkable(
      mission.map,
      hero.x + Math.cos(a) * 1.4,
      hero.y + Math.sin(a) * 1.4,
    );
    spawnUnit(mission, {
      side: 'player',
      kind: 'zergling',
      x: pos.x,
      y: pos.y,
      isSwarm: true,
      supplyCost: 1,
    });
  }
  recomputeSwarmSupply(mission);
  mission.effects.push({
    id: mission.nextId++,
    kind: 'cocoon_hatch',
    x: hero.x,
    y: hero.y,
    radius: 3.0,
    elapsed: 0,
    duration: 0.75,
  });
  saveCheckpoint(mission, 'Broodmother Hatched');
  setBanner(
    mission,
    '✦ HATCHED INTO BROODMOTHER NIADRA! Free Zerglings (W), ranged spines & Regen Aura — hunt wildlife to grow!',
    'good',
    6.5,
  );
  // Check higher tiers in case player already banked >= 220 Biomass before cocooning
  checkHigherBroodmotherTiers(mission, hero);
}

function checkHigherBroodmotherTiers(mission: MissionState, hero: MissionUnit): void {
  const ew = mission.enemyWithin;
  if (!ew || ew.evolutionTier < 1) return;
  if (ew.biomass >= 220 && ew.evolutionTier < 2) {
    ew.evolutionTier = 2;
    ew.maxSupply = 20;
    mission.hero.unlockedSlots[2] = true;
    hero.maxHp = HERO_COMBAT_PROFILES.niadra_stage2.hp;
    hero.hp = Math.min(hero.maxHp, hero.hp + 150);
    mission.effects.push({
      id: mission.nextId++,
      kind: 'cocoon_hatch',
      x: hero.x,
      y: hero.y,
      radius: 2.8,
      elapsed: 0,
      duration: 0.65,
    });
    setBanner(
      mission,
      '✦ STAGE 2 MATURE BROODMOTHER! Larger carapace, 20 Supply & free SPAWN ROACHES (E)!',
      'good',
      5.5,
    );
  }
  if (ew.biomass >= 340 && ew.evolutionTier < 3) {
    ew.evolutionTier = 3;
    ew.maxSupply = 28;
    mission.hero.unlockedSlots[3] = true;
    hero.maxHp = HERO_COMBAT_PROFILES.niadra_stage3.hp;
    hero.hp = Math.min(hero.maxHp, hero.hp + 200);
    mission.effects.push({
      id: mission.nextId++,
      kind: 'cocoon_hatch',
      x: hero.x,
      y: hero.y,
      radius: 3.2,
      elapsed: 0,
      duration: 0.7,
    });
    setBanner(
      mission,
      '✦ STAGE 3 APEX BROODMOTHER! Max size, 28 Supply & free SPAWN HYDRALISKS (R)!',
      'good',
      5.5,
    );
  }
}

/** Award Biomass to Niadra from consumed wildlife & infested Giant Ursadons! */
function awardBiomass(mission: MissionState, amount: number): void {
  const ew = mission.enemyWithin;
  if (!ew || amount <= 0) return;
  ew.biomass += amount;
  const hero = getHero(mission);
  if (!hero) return;

  if (ew.biomass >= 100 && ew.evolutionTier === 0 && ew.stage === 'hunt_biomass') {
    ew.stage = 'find_vent';
    if (ew.hostedUrsadonId !== null) {
      setBanner(
        mission,
        '✦ 100 Biomass ready! Press W (Consume Host) then crawl into the glowing VENT SHAFT to evolve!',
        'good',
        6.0,
      );
    } else {
      setBanner(
        mission,
        '✦ 100 Biomass gathered! Crawl into the glowing green VENT SHAFT to cocoon into Broodmother Niadra!',
        'good',
        6.0,
      );
    }
    return;
  }
  checkHigherBroodmotherTiers(mission, hero);
}

function dealDamage(
  mission: MissionState,
  target: MissionUnit,
  rawDmg: number,
  source: 'hero' | 'nuke' | 'dominated' | 'ursadon' | 'other',
): boolean {
  if (target.hp <= 0) return false;
  if (target.maxShield > 0) {
    target.shieldRegenDelay = 5.0;
  }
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
  // Enemy Ravens flee briefly when shot unless Mind-Blast stunned!
  if (
    target.side === 'enemy' &&
    target.kind === 'raven' &&
    target.stunTimer <= 0 &&
    target.hp > 0
  ) {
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

    if (target.id === mission.hero.dominatedUnitId) {
      mission.hero.dominatedUnitId = null;
    }

    // If Larva Niadra's piloted Giant Ursadon is slain in battle, eject Niadra alive at its position!
    if (mission.enemyWithin && target.id === mission.enemyWithin.hostedUrsadonId) {
      mission.enemyWithin.hostedUrsadonId = null;
      if (mission.enemyWithin.evolutionTier === 0) {
        mission.hero.unlockedSlots[1] = false;
      }
      const hero = getHero(mission);
      if (hero) {
        hero.x = target.x;
        hero.y = target.y;
        hero.moveGoal = null;
        hero.targetId = null;
      }
      setBanner(
        mission,
        '⚠ Giant Ursadon slain — Larva Niadra ejected! Hide in Steam Vents!',
        'warn',
        4.5,
      );
    }

    if (target.side === 'enemy') {
      mission.kills += 1;
      if (source === 'nuke') mission.nukeKills += 1;
      if (source === 'dominated') mission.hero.dominatedKills += 1;
      if (mission.supreme) {
        if (source === 'hero') mission.supreme.kerriganKills += 1;
        if (target.isBoss) {
          mission.supreme.bossesKilled += 1;
          if (mission.supreme.activeBossId === target.id) {
            mission.supreme.activeBossId = null;
          }
          for (const a of mission.supreme.arenas) {
            if (a.bossKind === target.kind) a.defeated = true;
          }
          // Cancel any active telegraphed hazards projected by the slain boss!
          for (let hi = mission.hazards.length - 1; hi >= 0; hi--) {
            if (mission.hazards[hi]?.bossId === target.id) mission.hazards.splice(hi, 1);
          }
          if (target.kind !== 'zurvan') {
            setBanner(
              mission,
              `✦ ${(target.label ?? target.kind).toUpperCase()} SLAIN (${mission.supreme.bossesKilled}/${mission.supreme.bossesTotal})! Push onward!`,
              'good',
              5.5,
            );
          }
        }
      }
      if (mission.enemyWithin) {
        if (source === 'ursadon') mission.enemyWithin.ursadonKills += 1;
        if (!target.passivePrey) mission.enemyWithin.protossKilled += 1;
        // Only award wildlife Biomass if Niadra/player forces consumed it (Protoss purge DENIES Biomass!).
        if (target.biomassValue && source !== 'other') {
          awardBiomass(mission, target.biomassValue);
        }
      }
      if (target.kind === 'spectre') {
        mission.spectresKilled += 1;
      }

      // Opening linked Security Gate when its Gate Control console is destroyed!
      if (target.gateId) {
        const gate = mission.gates.find((g) => g.id === target.gateId && !g.open);
        if (gate) {
          gate.open = true;
          syncGateTiles(mission);
          setBanner(mission, `✓ ${gate.name} opened!`, 'good', 4.5);
        }
      }

      // Destroying Containment Debris awakens the Caged Thor in Section 3!
      if (target.kind === 'debris' && target.zoneTag) {
        let awakened = 0;
        for (const cagedUnit of mission.units) {
          if (cagedUnit.caged && cagedUnit.zoneTag === target.zoneTag && cagedUnit.hp > 0) {
            cagedUnit.caged = false;
            awakened++;
          }
        }
        if (awakened > 0) {
          setBanner(
            mission,
            '⚠ Containment breached! Thor unleashed — Dominate (W) it for heavy firepower!',
            'good',
            5.0,
          );
        }
      }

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
            sectionIndex: target.sectionIndex,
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
  source: 'hero' | 'nuke' | 'dominated' | 'ursadon' | 'other',
  opts?: {
    groundOnly?: boolean;
    falloff?: boolean;
    ignoreArmor?: boolean;
    bonusStructure?: number;
  },
): number {
  let kills = 0;
  for (const u of mission.units) {
    if (
      u.hp <= 0 ||
      u.side === attackerSide ||
      u.sectionIndex !== mission.sectionIndex ||
      u.caged ||
      (attackerSide === 'player' && u.passivePrey)
    ) {
      continue;
    }
    if (opts?.groundOnly && u.isAir) continue;
    const d = dist(x, y, u.x, u.y);
    const maxR = radius + MISSION_UNIT_DEFS[u.kind].radius;
    if (d > maxR) continue;
    let mult = 1.0;
    if (opts?.falloff) {
      if (d > radius * 0.7) mult = 0.25;
      else if (d > radius * 0.42) mult = 0.5;
    }
    const dmg = computeWeaponDamage(Math.round(baseDamage * mult), u, {
      ...(opts?.bonusStructure ? { bonusStructure: Math.round(opts.bonusStructure * mult) } : {}),
      ...(opts?.ignoreArmor ? { ignoreArmor: true } : {}),
      ...(u.isHero ? { armorOverride: getHeroCombatProfile(mission).armor } : {}),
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
    if (
      u.hp <= 0 ||
      u.side === attacker.side ||
      u.isAir ||
      u.sectionIndex !== mission.sectionIndex ||
      u.caged
    ) {
      continue;
    }
    const perp = pointToSegmentDist(u.x, u.y, attacker.x, attacker.y, ex, ey);
    if (perp <= halfWidth + MISSION_UNIT_DEFS[u.kind].radius) {
      const dmg = computeWeaponDamage(baseDamage, u, {
        bonusLight,
        ...(u.isHero ? { armorOverride: getHeroCombatProfile(mission).armor } : {}),
      });
      dealDamage(mission, u, dmg, attacker.dominated ? 'dominated' : 'other');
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

function fireYamatoCannon(mission: MissionState, bc: MissionUnit, target: MissionUnit): void {
  bc.specialCd = 12.0;
  bc.attackCd = Math.max(bc.attackCd, 0.8);
  bc.heading = Math.atan2(target.y - bc.y, target.x - bc.x);
  bc.anim = 'attack';
  dealDamage(mission, target, 240, bc.dominated ? 'dominated' : 'other');
  mission.tracers.push({
    id: mission.nextId++,
    x1: bc.x,
    y1: bc.y,
    x2: target.x,
    y2: target.y,
    color: '#ff9a3c',
    width: 4.5,
    ttl: 0.34,
    maxTtl: 0.34,
  });
  mission.effects.push({
    id: mission.nextId++,
    kind: 'yamato_hit',
    x: target.x,
    y: target.y,
    radius: 1.9,
    elapsed: 0,
    duration: 0.55,
  });
  setBanner(mission, '✦ Yamato Cannon fired — 240 dmg!', 'good', 2.8);
}

function castMindBlastImpl(
  mission: MissionState,
  hero: MissionUnit,
  x: number,
  y: number,
): boolean {
  const spec = mission.spells[0];
  if (
    spec.id !== 'mind_blast' ||
    !mission.hero.unlocked.mindBlast ||
    mission.hero.cooldowns[0] > 0 ||
    mission.hero.energy < spec.energyCost
  ) {
    return false;
  }
  const d = dist(hero.x, hero.y, x, y);
  const scale = d > spec.range && d > 1e-4 ? spec.range / d : 1;
  const tx = Math.max(1, Math.min(mission.map.width - 1, hero.x + (x - hero.x) * scale));
  const ty = Math.max(1, Math.min(mission.map.height - 1, hero.y + (y - hero.y) * scale));

  mission.hero.energy -= spec.energyCost;
  mission.hero.cooldowns[0] = spec.cooldown;
  hero.heading = Math.atan2(ty - hero.y, tx - hero.x);
  hero.anim = 'attack';

  for (const u of mission.units) {
    if (u.side !== 'enemy' || u.hp <= 0 || u.sectionIndex !== mission.sectionIndex) continue;
    if (dist(tx, ty, u.x, u.y) <= spec.radius + MISSION_UNIT_DEFS[u.kind].radius) {
      u.stunTimer = Math.max(u.stunTimer, 2.5);
      dealDamage(mission, u, 35, 'hero');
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

function castPsiShieldImpl(mission: MissionState, hero: MissionUnit): boolean {
  const spec = mission.spells[1];
  if (
    spec.id !== 'psi_shield' ||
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

function castConsumptionImpl(mission: MissionState, hero: MissionUnit, targetId?: number): boolean {
  const spec = mission.spells[2];
  if (
    spec.id !== 'consumption' ||
    !mission.hero.unlocked.consumption ||
    mission.hero.cooldowns[2] > 0
  ) {
    return false;
  }
  const ally =
    (targetId !== undefined
      ? mission.units.find(
          (u) =>
            u.id === targetId &&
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
  const energyGain = drain * 2;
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

function castSnipeImpl(
  mission: MissionState,
  hero: MissionUnit,
  x: number,
  y: number,
  targetId?: number,
): boolean {
  const spec = mission.spells[0];
  if (
    spec.id !== 'snipe' ||
    !mission.hero.unlockedSlots[0] ||
    mission.hero.cooldowns[0] > 0 ||
    mission.hero.energy < spec.energyCost
  ) {
    return false;
  }
  const target =
    (targetId !== undefined
      ? mission.units.find(
          (u) =>
            u.id === targetId &&
            u.side === 'enemy' &&
            u.hp > 0 &&
            u.isBio &&
            !u.isStructure &&
            u.sectionIndex === mission.sectionIndex,
        )
      : null) ?? findSnipeTarget(mission, x, y, 2.8);
  if (!target) {
    setBanner(
      mission,
      'Snipe requires a biological enemy target (Marines, Spectres, Marauders)!',
      'info',
      2.4,
    );
    return false;
  }
  if (
    dist(hero.x, hero.y, target.x, target.y) >
    spec.range + MISSION_UNIT_DEFS[target.kind].radius
  ) {
    setBanner(mission, 'Target out of Snipe range — move Nova closer!', 'info', 2.2);
    return false;
  }

  mission.hero.energy -= spec.energyCost;
  mission.hero.cooldowns[0] = spec.cooldown;
  hero.heading = Math.atan2(target.y - hero.y, target.x - hero.x);
  hero.anim = 'attack';

  // Faithful SC2 Nova Snipe: 125 armor-ignoring damage vs biological targets!
  dealDamage(mission, target, 125, 'hero');
  mission.tracers.push({
    id: mission.nextId++,
    x1: hero.x,
    y1: hero.y,
    x2: target.x,
    y2: target.y,
    color: '#66f5ff',
    width: 3.2,
    ttl: 0.24,
    maxTtl: 0.24,
  });
  mission.effects.push({
    id: mission.nextId++,
    kind: 'snipe_hit',
    x: target.x,
    y: target.y,
    radius: 1.4,
    elapsed: 0,
    duration: 0.36,
  });
  return true;
}

function castDominationImpl(
  mission: MissionState,
  hero: MissionUnit,
  x: number,
  y: number,
  targetId?: number,
): boolean {
  const spec = mission.spells[1];
  if (
    spec.id !== 'domination' ||
    !mission.hero.unlockedSlots[1] ||
    mission.hero.cooldowns[1] > 0 ||
    mission.hero.energy < spec.energyCost
  ) {
    return false;
  }
  const target =
    (targetId !== undefined
      ? mission.units.find(
          (u) =>
            u.id === targetId &&
            u.side === 'enemy' &&
            u.hp > 0 &&
            !u.isStructure &&
            !u.isHero &&
            u.kind !== 'spectre' &&
            !u.caged &&
            u.sectionIndex === mission.sectionIndex,
        )
      : null) ?? findDominationTarget(mission, x, y, 2.8);
  if (!target) {
    setBanner(
      mission,
      'Domination targets a non-structure enemy unit (Siege Tank, Raven, Battlecruiser, Thor)!',
      'info',
      2.6,
    );
    return false;
  }
  if (
    dist(hero.x, hero.y, target.x, target.y) >
    spec.range + MISSION_UNIT_DEFS[target.kind].radius
  ) {
    setBanner(mission, 'Target out of Domination range — move Nova closer!', 'info', 2.2);
    return false;
  }

  // Release any previously dominated unit back to enemy control (SC2: 1 dominated unit at a time!)
  const prev = getDominatedUnit(mission);
  if (prev) {
    prev.side = 'enemy';
    prev.dominated = false;
    prev.isSquad = false;
    prev.guardPos = { x: prev.x, y: prev.y };
  }

  mission.hero.energy -= spec.energyCost;
  mission.hero.cooldowns[1] = spec.cooldown;
  hero.heading = Math.atan2(target.y - hero.y, target.x - hero.x);
  hero.anim = 'attack';

  target.side = 'player';
  target.dominated = true;
  target.isSquad = true;
  target.stunTimer = 0;
  target.fleeTimer = 0;
  delete target.patrol;
  if (target.kind === 'battlecruiser') {
    target.specialCd = 0; // Ready to fire Yamato Cannon on order!
  }
  mission.hero.dominatedUnitId = target.id;

  mission.tracers.push({
    id: mission.nextId++,
    x1: hero.x,
    y1: hero.y,
    x2: target.x,
    y2: target.y,
    color: '#d966ff',
    width: 3.2,
    ttl: 0.42,
    maxTtl: 0.42,
  });
  mission.effects.push({
    id: mission.nextId++,
    kind: 'domination_cast',
    x: target.x,
    y: target.y,
    radius: 2.0,
    elapsed: 0,
    duration: 0.55,
  });
  const displayName = target.label ?? MISSION_UNIT_DEFS[target.kind].name;
  setBanner(
    mission,
    `✦ Dominated ${displayName}! Tap ORDER (E) to direct it${target.kind === 'battlecruiser' ? ' (Yamato ready!)' : ''}!`,
    'good',
    4.2,
  );
  return true;
}

function castSquadOrderImpl(
  mission: MissionState,
  hero: MissionUnit,
  x: number,
  y: number,
  targetId?: number,
): boolean {
  const spec = mission.spells[2];
  if (
    spec.id !== 'squad_order' ||
    !mission.hero.unlockedSlots[2] ||
    mission.hero.cooldowns[2] > 0
  ) {
    return false;
  }
  mission.hero.cooldowns[2] = spec.cooldown;

  const target =
    (targetId !== undefined
      ? mission.units.find(
          (u) =>
            u.id === targetId &&
            u.side === 'enemy' &&
            u.hp > 0 &&
            u.sectionIndex === mission.sectionIndex &&
            !u.caged,
        )
      : null) ?? findNearestEnemy(mission, x, y, 2.2);

  if (target) {
    mission.squadOrder = { x: target.x, y: target.y, targetId: target.id };
    // Immediate Yamato Cannon launch if Nova controls a ready Battlecruiser in range!
    const domBc = mission.units.find(
      (u) =>
        u.side === 'player' &&
        u.isSquad &&
        u.kind === 'battlecruiser' &&
        u.hp > 0 &&
        u.specialCd <= 0 &&
        u.sectionIndex === mission.sectionIndex &&
        dist(u.x, u.y, target.x, target.y) <= 11.5,
    );
    if (domBc) {
      fireYamatoCannon(mission, domBc, target);
    }
    return true;
  }

  // Clicking right on Nova sets squad to escort Nova cleanly
  if (dist(hero.x, hero.y, x, y) <= 2.2) {
    mission.squadOrder = null;
    setBanner(mission, 'Squad set to Escort Nova.', 'info', 2.0);
    return true;
  }

  const dest = nearestWalkable(mission.map, x, y);
  mission.squadOrder = { x: dest.x, y: dest.y, targetId: null };
  return true;
}

function castNukeImpl(mission: MissionState, hero: MissionUnit, x: number, y: number): boolean {
  const spec = mission.spells[3];
  if (
    spec.id !== 'nuke' ||
    !mission.hero.unlockedSlots[3] ||
    mission.hero.nukeCharges < 1 ||
    mission.hero.cooldowns[3] > 0
  ) {
    return false;
  }
  const d = dist(hero.x, hero.y, x, y);
  const scale = d > spec.range && d > 1e-4 ? spec.range / d : 1;
  const tx = Math.max(1, Math.min(mission.map.width - 1, hero.x + (x - hero.x) * scale));
  const ty = Math.max(1, Math.min(mission.map.height - 1, hero.y + (y - hero.y) * scale));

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

/** Giant Ursadon Leap Slam: vaults onto target point, dealing 45 AoE damage + 2.2s stun! */
function executeUrsadonLeap(
  mission: MissionState,
  ursadon: MissionUnit,
  targetX: number,
  targetY: number,
): boolean {
  const dx = targetX - ursadon.x;
  const dy = targetY - ursadon.y;
  const d = Math.hypot(dx, dy);
  const maxRange = 6.0;
  const destRaw =
    d > maxRange && d > 1e-4
      ? { x: ursadon.x + (dx / d) * maxRange, y: ursadon.y + (dy / d) * maxRange }
      : { x: targetX, y: targetY };
  const dest = nearestWalkable(mission.map, destRaw.x, destRaw.y);
  const oldX = ursadon.x;
  const oldY = ursadon.y;
  ursadon.x = dest.x;
  ursadon.y = dest.y;
  ursadon.heading = Math.atan2(dest.y - oldY, dest.x - oldX);
  ursadon.anim = 'attack';
  ursadon.moveGoal = null;

  mission.tracers.push({
    id: mission.nextId++,
    x1: oldX,
    y1: oldY,
    x2: dest.x,
    y2: dest.y,
    color: '#c6ff6b',
    width: 3.4,
    ttl: 0.25,
    maxTtl: 0.25,
  });
  mission.effects.push({
    id: mission.nextId++,
    kind: 'ursadon_leap',
    x: dest.x,
    y: dest.y,
    radius: 2.5,
    elapsed: 0,
    duration: 0.5,
  });

  // Stun & slam all non-passive Protoss within 2.4 tiles!
  for (const e of mission.units) {
    if (e.side !== 'enemy' || e.hp <= 0 || e.passivePrey || e.isAir) continue;
    if (dist(dest.x, dest.y, e.x, e.y) <= 2.4 + MISSION_UNIT_DEFS[e.kind].radius) {
      if (!e.isStructure) e.stunTimer = Math.max(e.stunTimer, 2.2);
      const dmg = computeWeaponDamage(45, e);
      dealDamage(mission, e, dmg, 'ursadon');
    }
  }
  return true;
}

/** Larva Niadra bursts out of her piloted Giant Ursadon, consuming it for +100 Biomass! */
function castConsumeHostImpl(mission: MissionState, hero: MissionUnit): boolean {
  const ew = mission.enemyWithin;
  if (!ew || ew.hostedUrsadonId === null) return false;
  const host = getHostedUrsadon(mission);
  if (!host) {
    ew.hostedUrsadonId = null;
    if (ew.evolutionTier === 0) mission.hero.unlockedSlots[1] = false;
    return false;
  }

  const bio = Math.max(100, host.biomassValue ?? 100);
  hero.x = host.x;
  hero.y = host.y;
  hero.hp = hero.maxHp;
  hero.moveGoal = null;
  hero.targetId = null;

  ew.hostedUrsadonId = null;
  if (ew.evolutionTier === 0) {
    mission.hero.unlockedSlots[1] = false;
  }
  mission.hero.cooldowns[0] = 0;

  // Destroy the consumed host cleanly without triggering the "slain in battle" warning
  host.hp = 0;
  mission.deaths.push({
    id: mission.nextId++,
    spriteId: MISSION_UNIT_DEFS.ursadon.spriteId,
    side: 'player',
    x: host.x,
    y: host.y,
    elapsed: 0,
    duration: 0.7,
  });
  mission.effects.push({
    id: mission.nextId++,
    kind: 'bio_consume',
    x: host.x,
    y: host.y,
    radius: 2.5,
    elapsed: 0,
    duration: 0.55,
  });

  awardBiomass(mission, bio);
  setBanner(
    mission,
    `✦ CONSUMED GIANT URSADON (+${bio} Biomass)! Crawl into the glowing green VENT SHAFT to evolve!`,
    'good',
    6.0,
  );
  return true;
}

function castParasiticConsumeImpl(
  mission: MissionState,
  hero: MissionUnit,
  x: number,
  y: number,
  targetId?: number,
): boolean {
  const ew = mission.enemyWithin;
  if (!ew || !mission.hero.unlockedSlots[0] || mission.hero.cooldowns[0] > 0) {
    return false;
  }
  if (ew.cocoonTimer !== null) return false;

  // While Larva Niadra is piloting a Giant Ursadon, Q is Giant Ursadon LEAP SLAM!
  const hosted = getHostedUrsadon(mission);
  if (hosted) {
    mission.hero.cooldowns[0] = URSADON_HOST_SPELLS[0].cooldown;
    executeUrsadonLeap(mission, hosted, x, y);
    hero.x = hosted.x;
    hero.y = hosted.y;
    return true;
  }

  const spec = mission.spells[0];
  if (spec.id !== 'parasitic_consume') return false;

  let target: MissionUnit | null = null;
  if (targetId !== undefined) {
    target =
      mission.units.find(
        (u) => u.id === targetId && u.side === 'enemy' && u.hp > 0 && u.passivePrey,
      ) ?? null;
  }
  if (!target) {
    // Only target passive wildlife (Giant Ursadons & Stasis Critters/Cubs) — authentic SC2!
    let bestScore = -Infinity;
    for (const u of mission.units) {
      if (u.side !== 'enemy' || u.hp <= 0 || !u.passivePrey) continue;
      const dTap = dist(x, y, u.x, u.y);
      if (dTap > 3.2 + MISSION_UNIT_DEFS[u.kind].radius) continue;
      const bonus = u.kind === 'ursadon' ? 10 : 6;
      const score = bonus - dTap;
      if (score > bestScore) {
        bestScore = score;
        target = u;
      }
    }
  }
  if (!target) {
    setBanner(
      mission,
      ew.evolutionTier === 0
        ? 'Parasitic Invasion (Q) targets the Giant Ursadon or Cubs — avoid Protoss patrols!'
        : 'Parasitic Invasion (Q) devours native Wildlife for Biomass or infests Giant Ursadons!',
      'info',
      2.6,
    );
    return false;
  }
  if (
    dist(hero.x, hero.y, target.x, target.y) >
    spec.range + MISSION_UNIT_DEFS[target.kind].radius
  ) {
    hero.moveGoal = nearestWalkable(mission.map, target.x, target.y);
    setBanner(mission, 'Moving closer to Infest / Consume...', 'info', 1.8);
    return false;
  }

  mission.hero.cooldowns[0] = spec.cooldown;
  hero.heading = Math.atan2(target.y - hero.y, target.x - hero.x);
  hero.anim = 'attack';

  mission.tracers.push({
    id: mission.nextId++,
    x1: hero.x,
    y1: hero.y,
    x2: target.x,
    y2: target.y,
    color: '#66ff88',
    width: 3.0,
    ttl: 0.28,
    maxTtl: 0.28,
  });
  mission.effects.push({
    id: mission.nextId++,
    kind: 'bio_consume',
    x: target.x,
    y: target.y,
    radius: 1.6,
    elapsed: 0,
    duration: 0.45,
  });

  // 1A. As Larva (Tier 0): crawl INSIDE & directly pilot Giant Ursadon #1!
  if (target.kind === 'ursadon' && ew.evolutionTier === 0) {
    target.side = 'player';
    target.passivePrey = false;
    target.isSwarm = false;
    target.supplyCost = 0;
    target.moveGoal = null;
    target.targetId = null;
    ew.hostedUrsadonId = target.id;
    ew.larvaHidden = false;
    hero.x = target.x;
    hero.y = target.y;
    hero.moveGoal = null;
    hero.targetId = null;
    mission.hero.cooldowns[0] = 0; // Leap ready immediately!
    mission.hero.unlockedSlots[1] = true; // Unlock W: Consume Host while piloting!
    setBanner(
      mission,
      '✦ HIJACKED GIANT URSADON! Smash the Protoss guards (Q: Leap Stun), then press W (Consume Host) for +100 Biomass!',
      'good',
      6.5,
    );
    return true;
  }

  // 1B. As Broodmother (Tier >= 1): infest Bonus Giant Ursadon #2 as a permanent 0-supply allied cleaver!
  if (target.kind === 'ursadon') {
    target.side = 'player';
    target.passivePrey = false;
    target.isSwarm = true;
    target.supplyCost = 0;
    const bio = target.biomassValue ?? 50;
    target.biomassValue = 0;
    awardBiomass(mission, bio);
    if (target.zoneTag === 'bonus_ursadon') {
      ew.bonusUrsadonInfested = true;
      setBanner(
        mission,
        `★ BONUS: Alpha Giant Ursadon infested! +${bio} Biomass — joins your Swarm!`,
        'good',
        5.5,
      );
    } else {
      setBanner(mission, `✦ Giant Ursadon infested! +${bio} Biomass!`, 'good', 4.5);
    }
    return true;
  }

  // 2. Consume Stasis Critter / Ursadon Cub -> instant devour for Biomass & HP heal!
  if (target.kind === 'critter') {
    hero.hp = Math.min(hero.maxHp, hero.hp + (ew.evolutionTier === 0 ? 20 : 40));
    dealDamage(mission, target, 999, 'hero');
    return true;
  }

  return false;
}

function castSpawnSwarmImpl(
  mission: MissionState,
  hero: MissionUnit,
  slot: 1 | 2 | 3,
  kind: 'zergling' | 'roach' | 'hydralisk',
  count: number,
  supplyEach: number,
): boolean {
  const spec = mission.spells[slot];
  const ew = mission.enemyWithin;
  if (
    !ew ||
    !mission.hero.unlockedSlots[slot] ||
    mission.hero.cooldowns[slot] > 0 ||
    mission.hero.energy < spec.energyCost
  ) {
    return false;
  }
  const used = recomputeSwarmSupply(mission);
  const avail = ew.maxSupply - used;
  const actualCount = Math.min(count, Math.floor(avail / supplyEach));
  if (actualCount <= 0) {
    setBanner(
      mission,
      `Swarm supply full (${used}/${ew.maxSupply}) — gather more Biomass to evolve!`,
      'info',
      2.5,
    );
    return false;
  }

  mission.hero.energy -= spec.energyCost;
  mission.hero.cooldowns[slot] = spec.cooldown;
  for (let i = 0; i < actualCount; i++) {
    const a = (i / Math.max(1, actualCount)) * Math.PI * 2 + mission.time;
    spawnUnit(mission, {
      side: 'player',
      kind,
      x: hero.x + Math.cos(a) * 1.35,
      y: hero.y + Math.sin(a) * 1.35,
      isSwarm: true,
      supplyCost: supplyEach,
    });
  }
  recomputeSwarmSupply(mission);
  mission.effects.push({
    id: mission.nextId++,
    kind: 'swarm_spawn',
    x: hero.x,
    y: hero.y,
    radius: 2.0,
    elapsed: 0,
    duration: 0.45,
  });
  return true;
}

// =============================================================================
// Primal Kerrigan Abilities (Mission 4: Supreme)
// =============================================================================

function castLeapingStrikeImpl(
  mission: MissionState,
  hero: MissionUnit,
  x: number,
  y: number,
  targetId?: number,
): boolean {
  const spec = mission.spells[0];
  if (
    spec.id !== 'leaping_strike' ||
    !mission.hero.unlockedSlots[0] ||
    mission.hero.cooldowns[0] > 0 ||
    mission.hero.energy < spec.energyCost
  ) {
    return false;
  }
  let tx = x;
  let ty = y;
  let primary: MissionUnit | null = null;
  if (targetId !== undefined) {
    primary =
      mission.units.find(
        (u) =>
          u.id === targetId &&
          u.side === 'enemy' &&
          u.hp > 0 &&
          !u.burrowed &&
          u.kind !== 'xelnaga_relic',
      ) ?? null;
    if (primary) {
      tx = primary.x;
      ty = primary.y;
    }
  }
  const dx = tx - hero.x;
  const dy = ty - hero.y;
  const d = Math.hypot(dx, dy);
  const clamped =
    d > spec.range && d > 1e-4
      ? { x: hero.x + (dx / d) * spec.range, y: hero.y + (dy / d) * spec.range }
      : { x: tx, y: ty };
  const dest = nearestWalkable(mission.map, clamped.x, clamped.y);
  const oldX = hero.x;
  const oldY = hero.y;

  mission.hero.energy -= spec.energyCost;
  mission.hero.cooldowns[0] = spec.cooldown;
  hero.x = dest.x;
  hero.y = dest.y;
  hero.heading = Math.atan2(dest.y - oldY, dest.x - oldX);
  hero.anim = 'attack';
  hero.moveGoal = null;

  mission.tracers.push({
    id: mission.nextId++,
    x1: oldX,
    y1: oldY,
    x2: dest.x,
    y2: dest.y,
    color: '#d96bff',
    width: 3.4,
    ttl: 0.28,
    maxTtl: 0.28,
  });
  mission.effects.push({
    id: mission.nextId++,
    kind: 'leap_strike',
    x: dest.x,
    y: dest.y,
    radius: spec.radius,
    elapsed: 0,
    duration: 0.5,
  });

  // Heavy 150 primary strike on nearest target within impact + 60 AoE shockwave!
  if (!primary) {
    primary = findNearestEnemy(mission, dest.x, dest.y, spec.radius + 0.6, 0, hero);
  }
  for (const e of mission.units) {
    if (e.side !== 'enemy' || e.hp <= 0 || e.burrowed || e.kind === 'xelnaga_relic') continue;
    if (dist(dest.x, dest.y, e.x, e.y) <= spec.radius + MISSION_UNIT_DEFS[e.kind].radius) {
      const dmg = e.id === primary?.id ? 150 : 60;
      dealDamage(mission, e, dmg, 'hero');
    }
  }
  return true;
}

function castPsionicShiftImpl(
  mission: MissionState,
  hero: MissionUnit,
  x: number,
  y: number,
): boolean {
  const spec = mission.spells[1];
  if (
    spec.id !== 'psionic_shift' ||
    !mission.hero.unlockedSlots[1] ||
    mission.hero.cooldowns[1] > 0 ||
    mission.hero.energy < spec.energyCost
  ) {
    return false;
  }
  const dx = x - hero.x;
  const dy = y - hero.y;
  const rawD = Math.hypot(dx, dy);
  const ux = rawD > 1e-4 ? dx / rawD : Math.cos(hero.heading);
  const uy = rawD > 1e-4 ? dy / rawD : Math.sin(hero.heading);
  const dashLen = Math.min(spec.range, Math.max(2.5, rawD));

  // Walk ray in 0.4-tile increments so Psionic Shift dashes cleanly across arena floor without clipping walls!
  let destX = hero.x;
  let destY = hero.y;
  const steps = Math.max(1, Math.ceil(dashLen / 0.4));
  for (let i = 1; i <= steps; i++) {
    const nx = hero.x + ux * ((dashLen * i) / steps);
    const ny = hero.y + uy * ((dashLen * i) / steps);
    if (!walkable(mission.map, nx, ny)) break;
    destX = nx;
    destY = ny;
  }

  const oldX = hero.x;
  const oldY = hero.y;
  mission.hero.energy -= spec.energyCost;
  mission.hero.cooldowns[1] = spec.cooldown;
  hero.x = destX;
  hero.y = destY;
  hero.heading = Math.atan2(uy, ux);
  hero.anim = 'attack';
  hero.moveGoal = null;
  hero.targetId = null;

  mission.tracers.push({
    id: mission.nextId++,
    x1: oldX,
    y1: oldY,
    x2: destX,
    y2: destY,
    color: '#ff70e0',
    width: 5.5,
    ttl: 0.34,
    maxTtl: 0.34,
  });
  mission.effects.push({
    id: mission.nextId++,
    kind: 'psi_shift',
    x: destX,
    y: destY,
    radius: 1.8,
    elapsed: 0,
    duration: 0.45,
  });

  // Slice every enemy, Primal Egg, and Baneling along the dash path for 85 damage!
  for (const e of mission.units) {
    if (e.side !== 'enemy' || e.hp <= 0 || e.burrowed || e.kind === 'xelnaga_relic') continue;
    const perp = pointToSegmentDist(e.x, e.y, oldX, oldY, destX, destY);
    if (perp <= spec.radius + MISSION_UNIT_DEFS[e.kind].radius) {
      dealDamage(mission, e, 85, 'hero');
    }
  }
  return true;
}

function castMendImpl(mission: MissionState, hero: MissionUnit): boolean {
  const spec = mission.spells[2];
  if (
    spec.id !== 'mend' ||
    !mission.hero.unlockedSlots[2] ||
    mission.hero.cooldowns[2] > 0 ||
    mission.hero.energy < spec.energyCost
  ) {
    return false;
  }
  mission.hero.energy -= spec.energyCost;
  mission.hero.cooldowns[2] = spec.cooldown;
  hero.hp = Math.min(hero.maxHp, hero.hp + 160);
  for (const u of mission.units) {
    if (u.side !== 'player' || u.isHero || u.hp <= 0) continue;
    if (dist(hero.x, hero.y, u.x, u.y) <= spec.radius) {
      u.hp = Math.min(u.maxHp, u.hp + 110);
    }
  }
  mission.effects.push({
    id: mission.nextId++,
    kind: 'mend_wave',
    x: hero.x,
    y: hero.y,
    radius: spec.radius,
    elapsed: 0,
    duration: 0.65,
  });
  return true;
}

function castSpawnBanelingsImpl(mission: MissionState, hero: MissionUnit): boolean {
  const spec = mission.spells[3];
  if (
    spec.id !== 'spawn_banelings' ||
    !mission.hero.unlockedSlots[3] ||
    mission.hero.cooldowns[3] > 0 ||
    mission.hero.energy < spec.energyCost
  ) {
    return false;
  }
  mission.hero.energy -= spec.energyCost;
  mission.hero.cooldowns[3] = spec.cooldown;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + mission.time;
    const pos = nearestWalkable(
      mission.map,
      hero.x + Math.cos(a) * 1.4,
      hero.y + Math.sin(a) * 1.4,
    );
    spawnUnit(mission, {
      side: 'player',
      kind: 'baneling',
      x: pos.x,
      y: pos.y,
      isSwarm: true,
    });
  }
  mission.effects.push({
    id: mission.nextId++,
    kind: 'swarm_spawn',
    x: hero.x,
    y: hero.y,
    radius: 2.2,
    elapsed: 0,
    duration: 0.45,
  });
  return true;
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
    if (
      mission.enemyWithin?.cocoonTimer !== null &&
      mission.enemyWithin?.cocoonTimer !== undefined
    ) {
      return false;
    }
    const hosted = getHostedUrsadon(mission);
    if (hosted) {
      hosted.moveGoal = nearestWalkable(mission.map, cmd.x, cmd.y);
      hosted.targetId = null;
      return true;
    }
    hero.moveGoal = nearestWalkable(mission.map, cmd.x, cmd.y);
    hero.targetId = null;
    return true;
  }

  if (cmd.type === 'attackTarget') {
    if (
      mission.enemyWithin?.cocoonTimer !== null &&
      mission.enemyWithin?.cocoonTimer !== undefined
    ) {
      return false;
    }
    const t = mission.units.find(
      (u) =>
        u.id === cmd.targetId &&
        u.side === 'enemy' &&
        u.hp > 0 &&
        u.sectionIndex === mission.sectionIndex &&
        !u.caged,
    );
    if (!t) return false;
    const hosted = getHostedUrsadon(mission);
    if (hosted) {
      if (!canAttackTarget(hosted, t, mission)) return false;
      hosted.targetId = t.id;
      hosted.moveGoal = null;
      return true;
    }
    // Clicking passive wildlife in Enemy Within conveniently triggers Parasitic Invasion (Q)!
    if (mission.enemyWithin && t.passivePrey) {
      return castParasiticConsumeImpl(mission, hero, t.x, t.y, t.id);
    }
    if (!canAttackTarget(hero, t, mission)) {
      if (mission.enemyWithin?.evolutionTier === 0) {
        setBanner(
          mission,
          'Larva cannot fight Protoss! Hide in Steam Vents and press Q to hijack the Giant Ursadon!',
          'warn',
          3.2,
        );
      }
      return false;
    }
    hero.targetId = t.id;
    hero.moveGoal = null;
    return true;
  }

  if (cmd.type === 'castSpell') {
    if (
      mission.enemyWithin?.hostedUrsadonId !== null &&
      mission.enemyWithin?.hostedUrsadonId !== undefined
    ) {
      if (cmd.slot === 1) return castConsumeHostImpl(mission, hero);
    }
    const spec = mission.spells[cmd.slot];
    const x = cmd.x ?? hero.x;
    const y = cmd.y ?? hero.y;
    switch (spec.id) {
      case 'mind_blast':
        return castMindBlastImpl(mission, hero, x, y);
      case 'psi_shield':
        return castPsiShieldImpl(mission, hero);
      case 'consumption':
        return castConsumptionImpl(mission, hero, cmd.targetId);
      case 'nuke':
        return castNukeImpl(mission, hero, x, y);
      case 'snipe':
        return castSnipeImpl(mission, hero, x, y, cmd.targetId);
      case 'domination':
        return castDominationImpl(mission, hero, x, y, cmd.targetId);
      case 'squad_order':
        return castSquadOrderImpl(mission, hero, x, y, cmd.targetId);
      case 'parasitic_consume':
        return castParasiticConsumeImpl(mission, hero, x, y, cmd.targetId);
      case 'spawn_zerglings':
        return castSpawnSwarmImpl(mission, hero, 1, 'zergling', 4, 1);
      case 'spawn_roaches':
        return castSpawnSwarmImpl(mission, hero, 2, 'roach', 2, 2);
      case 'spawn_hydralisks':
        return castSpawnSwarmImpl(mission, hero, 3, 'hydralisk', 2, 2);
      case 'leaping_strike':
        return castLeapingStrikeImpl(mission, hero, x, y, cmd.targetId);
      case 'psionic_shift':
        return castPsionicShiftImpl(mission, hero, x, y);
      case 'mend':
        return castMendImpl(mission, hero);
      case 'spawn_banelings':
        return castSpawnBanelingsImpl(mission, hero);
    }
  }

  if (cmd.type === 'castMindBlast') return castMindBlastImpl(mission, hero, cmd.x, cmd.y);
  if (cmd.type === 'castPsiShield') return castPsiShieldImpl(mission, hero);
  if (cmd.type === 'castConsumption') return castConsumptionImpl(mission, hero, cmd.targetId);
  if (cmd.type === 'castNuke') return castNukeImpl(mission, hero, cmd.x, cmd.y);
  if (cmd.type === 'castSnipe') return castSnipeImpl(mission, hero, cmd.x, cmd.y, cmd.targetId);
  if (cmd.type === 'castDomination') {
    return castDominationImpl(mission, hero, cmd.x, cmd.y, cmd.targetId);
  }
  if (cmd.type === 'orderSquad')
    return castSquadOrderImpl(mission, hero, cmd.x, cmd.y, cmd.targetId);

  return false;
}

/** Whether Hero is currently revealed by an active (non-stunned) detector or Ghost EMP. */
export function isHeroDetected(mission: MissionState): boolean {
  const hero = getHero(mission);
  if (!hero) return false;
  if (mission.heroKit === 'kerrigan') return true;
  if (mission.heroKit === 'niadra') {
    const ew = mission.enemyWithin;
    if (!ew) return true;
    // Hidden inside a hijacked Giant Ursadon or invulnerable inside the Vent Cocoon!
    if (ew.hostedUrsadonId !== null || ew.cocoonTimer !== null) return false;
    // Tiny Larva (Stage 0) hides from patrolling Zealots inside Chamber 1 Steam Vents!
    if (ew.evolutionTier === 0) {
      ew.larvaHidden = ew.steamVents.some((v) => dist(hero.x, hero.y, v.x, v.y) <= v.radius);
      return !ew.larvaHidden;
    }
    ew.larvaHidden = false;
    return true;
  }
  if (mission.hero.empRevealTimer > 0) return true;
  for (const u of mission.units) {
    if (
      u.side !== 'enemy' ||
      u.hp <= 0 ||
      u.detectRadius <= 0 ||
      u.stunTimer > 0 ||
      u.sectionIndex !== mission.sectionIndex
    ) {
      continue;
    }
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

  const src: 'hero' | 'dominated' | 'ursadon' | 'other' = u.isHero
    ? 'hero'
    : u.dominated
      ? 'dominated'
      : u.kind === 'ursadon'
        ? 'ursadon'
        : 'other';

  // Volatile Primal Baneling suicide acid detonation!
  if (u.kind === 'baneling') {
    applyRadialSplash(
      mission,
      u.side,
      u.x,
      u.y,
      def.splashRadius,
      Math.round(def.damage * dmgScale),
      u.side === 'player' ? 'hero' : 'other',
      { groundOnly: true },
    );
    mission.effects.push({
      id: mission.nextId++,
      kind: 'baneling_pop',
      x: u.x,
      y: u.y,
      radius: def.splashRadius,
      elapsed: 0,
      duration: 0.48,
    });
    u.hp = 0;
    return;
  }

  // Giant Ursadon heavy melee cleave splash!
  if (u.kind === 'ursadon' && def.splashRadius > 0) {
    applyRadialSplash(
      mission,
      u.side,
      target.x,
      target.y,
      def.splashRadius,
      Math.round(def.damage * dmgScale),
      src,
      { groundOnly: true },
    );
    mission.tracers.push({
      id: mission.nextId++,
      x1: u.x,
      y1: u.y,
      x2: target.x,
      y2: target.y,
      color: def.tracerColor,
      width: 3.2,
      ttl: 0.16,
      maxTtl: 0.16,
    });
    return;
  }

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

  if (u.kind === 'siege_tank' && u.sieged) {
    const shellDmg = Math.round(def.damage * dmgScale);
    applyRadialSplash(mission, u.side, target.x, target.y, def.splashRadius, shellDmg, src, {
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

  const heroProf = u.isHero ? getHeroCombatProfile(mission) : null;
  const baseDmg = heroProf
    ? Math.round(heroProf.damage * dmgScale)
    : u.kind === 'siege_tank'
      ? Math.round(TANK_MODE_DAMAGE * dmgScale)
      : Math.round(def.damage * dmgScale);
  const bonusArmored = heroProf
    ? 0
    : u.kind === 'siege_tank'
      ? Math.round(TANK_MODE_BONUS_ARMORED * dmgScale)
      : Math.round((def.bonusArmored ?? 0) * dmgScale);
  const bonusLight = heroProf ? 0 : Math.round((def.bonusLight ?? 0) * dmgScale);
  const bonusStructure = heroProf ? 0 : Math.round((def.bonusStructure ?? 0) * dmgScale);

  const finalDmg = computeWeaponDamage(baseDmg, target, {
    bonusLight,
    bonusArmored,
    bonusStructure,
    ...(target.isHero ? { armorOverride: getHeroCombatProfile(mission).armor } : {}),
  });
  dealDamage(mission, target, finalDmg, src);

  mission.tracers.push({
    id: mission.nextId++,
    x1: u.x,
    y1: u.y,
    x2: target.x,
    y2: target.y,
    color: heroProf ? heroProf.tracerColor : def.tracerColor,
    width: u.kind === 'diamondback' || u.kind === 'thor' ? 2.2 : 1.5,
    ttl: 0.14,
    maxTtl: 0.14,
  });
}

function checkProgressiveUnlocks(mission: MissionState, hero: MissionUnit): void {
  if (mission.heroKit !== 'tosh') return;
  const psi = mission.psiShieldTrigger;
  if (
    !mission.hero.unlocked.psiShield &&
    (dist(hero.x, hero.y, psi.x, psi.y) <= psi.radius || mission.outposts[0]?.captured)
  ) {
    mission.hero.unlocked.psiShield = true;
    syncUnlockSlots(mission);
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
    syncUnlockSlots(mission);
    setBanner(
      mission,
      '✦ Unlocked CONSUMPTION (E)! Siphon half HP off Raynor’s Marauders for 2× Energy!',
      'good',
      5.5,
    );
  }
}

function stepHero(mission: MissionState, hero: MissionUnit, dt: number): void {
  const def = getHeroCombatProfile(mission);
  const regen =
    mission.heroKit === 'kerrigan'
      ? KERRIGAN_PASSIVE_ENERGY_REGEN
      : mission.heroKit === 'niadra'
        ? NIADRA_PASSIVE_ENERGY_REGEN
        : mission.heroKit === 'nova'
          ? NOVA_PASSIVE_ENERGY_REGEN
          : TOSH_PASSIVE_ENERGY_REGEN;
  mission.hero.energy = Math.min(mission.hero.maxEnergy, mission.hero.energy + regen * dt);
  // Primal Kerrigan organic regeneration + Xel'Naga Relic auto-collection!
  if (mission.heroKit === 'kerrigan' && mission.supreme) {
    if (hero.hp < hero.maxHp) {
      hero.hp = Math.min(hero.maxHp, hero.hp + 3.5 * dt);
    }
    for (const r of mission.units) {
      if (r.kind !== 'xelnaga_relic' || r.hp <= 0) continue;
      if (dist(hero.x, hero.y, r.x, r.y) <= 2.2) {
        r.hp = 0;
        mission.supreme.relicsCollected += 1;
        hero.hp = Math.min(hero.maxHp, hero.hp + 120);
        mission.effects.push({
          id: mission.nextId++,
          kind: 'relic_pickup',
          x: r.x,
          y: r.y,
          radius: 2.2,
          elapsed: 0,
          duration: 0.7,
        });
        setBanner(
          mission,
          `★ BONUS: Xel'Naga Relic collected (${mission.supreme.relicsCollected}/${mission.supreme.relicsTotal}) · +120 HP!`,
          'good',
          4.5,
        );
      }
    }
  }
  // Zerg Broodmother organic regeneration + SC2 Regeneration Aura healing nearby Swarm & Ursadon!
  if (mission.heroKit === 'niadra') {
    const ew = mission.enemyWithin;
    if (hero.hp < hero.maxHp) {
      const hpRegen = (ew?.evolutionTier ?? 0) >= 1 ? 5.0 : 1.5;
      hero.hp = Math.min(hero.maxHp, hero.hp + hpRegen * dt);
    }
    if (ew && ew.evolutionTier >= 1 && def.regenAura) {
      for (const ally of mission.units) {
        if (ally.side !== 'player' || !ally.isSwarm || ally.hp <= 0 || ally.hp >= ally.maxHp) {
          continue;
        }
        if (dist(hero.x, hero.y, ally.x, ally.y) <= 6.5) {
          ally.hp = Math.min(ally.maxHp, ally.hp + def.regenAura * dt);
        }
      }
    }
  }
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

  // --- Enemy Within: Cocoon Evolution in Ventilation Shaft ---
  if (mission.enemyWithin) {
    const ew = mission.enemyWithin;
    if (ew.cocoonTimer !== null) {
      hero.moveGoal = null;
      hero.targetId = null;
      hero.anim = 'idle';
      ew.cocoonTimer = Math.max(0, ew.cocoonTimer - dt);
      if (ew.cocoonTimer <= 0) {
        hatchIntoBroodmother(mission, hero);
      }
      return;
    }

    // --- Enemy Within: Directly Piloting Hijacked Giant Ursadon ---
    const hosted = getHostedUrsadon(mission);
    if (hosted) {
      const uDef = MISSION_UNIT_DEFS.ursadon;
      if (hosted.hp < hosted.maxHp) {
        hosted.hp = Math.min(hosted.maxHp, hosted.hp + 3.5 * dt);
      }
      let acted = false;
      if (hosted.targetId !== null) {
        const target = mission.units.find(
          (e) => e.id === hosted.targetId && e.side === 'enemy' && e.hp > 0 && !e.passivePrey,
        );
        if (!target || !canAttackTarget(hosted, target, mission)) {
          hosted.targetId = null;
        } else {
          const reach = uDef.range + MISSION_UNIT_DEFS[target.kind].radius;
          if (dist(hosted.x, hosted.y, target.x, target.y) <= reach) {
            if (hosted.attackCd <= 0) {
              hosted.attackCd = uDef.attackCooldown;
              fireAttack(mission, hosted, target, 1.0);
            } else {
              hosted.heading = Math.atan2(target.y - hosted.y, target.x - hosted.x);
              hosted.anim = 'idle';
            }
          } else {
            moveUnit(mission.map, hosted, target, uDef.speed * dt);
          }
          acted = true;
        }
      }
      if (!acted && hosted.moveGoal) {
        if (dist(hosted.x, hosted.y, hosted.moveGoal.x, hosted.moveGoal.y) > 0.45) {
          moveUnit(mission.map, hosted, hosted.moveGoal, uDef.speed * dt);
          acted = true;
        } else {
          hosted.moveGoal = null;
        }
      }
      if (!acted) {
        const inRange = findNearestEnemy(
          mission,
          hosted.x,
          hosted.y,
          uDef.range + 0.6,
          0,
          hosted,
          true,
        );
        if (inRange) {
          if (hosted.attackCd <= 0) {
            hosted.attackCd = uDef.attackCooldown;
            fireAttack(mission, hosted, inRange, 1.0);
          } else {
            hosted.heading = Math.atan2(inRange.y - hosted.y, inRange.x - hosted.x);
            hosted.anim = 'idle';
          }
        } else {
          hosted.anim = 'idle';
        }
      }
      hero.x = hosted.x;
      hero.y = hosted.y;
      hero.heading = hosted.heading;
      hero.anim = 'idle';
      return;
    }

    // --- Enemy Within: Larva crawling into the Vent Shaft at >= 100 Biomass ---
    if (
      ew.evolutionTier === 0 &&
      ew.biomass >= 100 &&
      dist(hero.x, hero.y, ew.ventZone.x, ew.ventZone.y) <= ew.ventZone.radius
    ) {
      ew.cocoonTimer = 2.2;
      hero.moveGoal = null;
      hero.targetId = null;
      mission.effects.push({
        id: mission.nextId++,
        kind: 'cocoon_hatch',
        x: hero.x,
        y: hero.y,
        radius: 2.0,
        elapsed: 0,
        duration: 0.9,
      });
      setBanner(
        mission,
        '✦ COCOONING IN VENT SHAFT — Evolving into Broodmother Niadra...',
        'good',
        2.5,
      );
      return;
    }
  }

  checkProgressiveUnlocks(mission, hero);

  // Locked enemy target
  if (hero.targetId !== null) {
    const target = mission.units.find(
      (u) =>
        u.id === hero.targetId &&
        u.side === 'enemy' &&
        u.hp > 0 &&
        u.sectionIndex === mission.sectionIndex &&
        !u.caged,
    );
    if (!target || !canAttackTarget(hero, target, mission)) {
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

  // Idle auto-fire at nearest hostile enemy in hero weapon range (skip passive prey for Niadra!)
  if (def.damage <= 0) {
    hero.anim = 'idle';
    return;
  }
  const inRange = findNearestEnemy(
    mission,
    hero.x,
    hero.y,
    def.range,
    0,
    hero,
    mission.heroKit === 'niadra',
  );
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

function stepSquadUnit(mission: MissionState, u: MissionUnit, dt: number): void {
  const def = MISSION_UNIT_DEFS[u.kind];
  u.specialCd = Math.max(0, u.specialCd - dt);

  if (u.kind === 'siege_tank' && u.siegeTransition > 0) {
    u.siegeTransition = Math.max(0, u.siegeTransition - dt);
    u.anim = 'idle';
    return;
  }

  // Player Medics heal injured squadmates & Hero
  if (def.isHealer) {
    let bestAlly: MissionUnit | null = null;
    let bestRatio = 0.99;
    for (const p of mission.units) {
      if (
        p.side !== 'player' ||
        p.hp <= 0 ||
        !p.isBio ||
        p.id === u.id ||
        p.sectionIndex !== mission.sectionIndex
      ) {
        continue;
      }
      const ratio = p.hp / Math.max(1, p.maxHp);
      if (ratio < bestRatio && dist(u.x, u.y, p.x, p.y) <= 10.0) {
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
  }

  const order = mission.squadOrder;
  const focusTarget =
    order?.targetId !== null && order?.targetId !== undefined
      ? (mission.units.find(
          (e) =>
            e.id === order.targetId &&
            e.side === 'enemy' &&
            e.hp > 0 &&
            e.sectionIndex === mission.sectionIndex &&
            !e.caged,
        ) ?? null)
      : null;

  // Player Raven spots near the squad order or hero (0 weapons)
  if (u.kind === 'raven') {
    const hero = getHero(mission);
    const goal = focusTarget ?? (order ? { x: order.x, y: order.y } : hero);
    if (goal && dist(u.x, u.y, goal.x, goal.y) > 2.4) {
      moveUnit(mission.map, u, goal, def.speed * dt);
    } else {
      u.anim = 'idle';
    }
    return;
  }

  // Dominated/Allied Siege Tank auto-siege & undeploy when moving to a far order
  if (u.kind === 'siege_tank') {
    const siegeTarget =
      focusTarget &&
      canAttackTarget(u, focusTarget) &&
      dist(u.x, u.y, focusTarget.x, focusTarget.y) <= 11.4 &&
      dist(u.x, u.y, focusTarget.x, focusTarget.y) >= 2.6
        ? focusTarget
        : findNearestEnemy(mission, u.x, u.y, 11.2, 2.8, u);
    const farOrder = order && !focusTarget && dist(u.x, u.y, order.x, order.y) > 4.2;
    if (!u.sieged && siegeTarget && !farOrder) {
      u.sieged = true;
      u.siegeTransition = SIEGE_DEPLOY_SECONDS;
      u.anim = 'idle';
      return;
    }
    if (u.sieged && (!siegeTarget || farOrder)) {
      u.sieged = false;
      u.siegeTransition = SIEGE_DEPLOY_SECONDS;
      u.anim = 'idle';
      return;
    }
  }

  // Combat target selection: obey focus target first, else engage nearby enemy!
  if (!def.isHealer && (def.canHitGround || def.canHitAir)) {
    const r = effectiveRange(u);
    const minR = effectiveMinRange(u);
    const cd = u.kind === 'siege_tank' && !u.sieged ? TANK_MODE_COOLDOWN : def.attackCooldown;

    if (focusTarget && canAttackTarget(u, focusTarget)) {
      const d = dist(u.x, u.y, focusTarget.x, focusTarget.y);
      // Dominated Battlecruiser auto-fires Yamato Cannon on ordered focus target if ready!
      if (u.kind === 'battlecruiser' && u.specialCd <= 0 && d <= 10.5) {
        fireYamatoCannon(mission, u, focusTarget);
        return;
      }
      if (d <= r + MISSION_UNIT_DEFS[focusTarget.kind].radius && d >= minR) {
        if (u.attackCd <= 0) {
          u.attackCd = cd;
          fireAttack(mission, u, focusTarget, 1.0);
        } else {
          u.heading = Math.atan2(focusTarget.y - u.y, focusTarget.x - u.x);
          u.anim = 'idle';
        }
        return;
      }
      if (!(u.kind === 'siege_tank' && u.sieged)) {
        moveUnit(mission.map, u, focusTarget, def.speed * dt);
        return;
      }
    }

    const inRange = findNearestEnemy(mission, u.x, u.y, r, minR, u);
    if (inRange) {
      if (u.attackCd <= 0) {
        u.attackCd = cd;
        fireAttack(mission, u, inRange, 1.0);
      } else {
        u.heading = Math.atan2(inRange.y - u.y, inRange.x - u.x);
        if (!def.fireWhileMoving) u.anim = 'idle';
      }
      if (!def.fireWhileMoving) return;
    } else if (u.kind === 'siege_tank' && u.sieged) {
      u.anim = 'idle';
      return;
    }
  }

  if (u.kind === 'siege_tank' && u.sieged) {
    u.anim = 'idle';
    return;
  }

  // Move to Squad Order point or trail behind Nova at safe escort distance
  if (order) {
    if (dist(u.x, u.y, order.x, order.y) > 1.8) {
      moveUnit(mission.map, u, { x: order.x, y: order.y }, def.speed * dt);
    } else {
      u.anim = 'idle';
    }
  } else {
    const hero = getHero(mission);
    if (hero && dist(u.x, u.y, hero.x, hero.y) > 4.2) {
      moveUnit(mission.map, u, hero, def.speed * dt);
    } else {
      u.anim = 'idle';
    }
  }
}

function stepSwarmUnit(mission: MissionState, u: MissionUnit, dt: number): void {
  const def = MISSION_UNIT_DEFS[u.kind];
  u.specialCd = Math.max(0, u.specialCd - dt);
  // Zerg organic HP regeneration (Roaches regenerate rapidly!)
  if (u.hp < u.maxHp) {
    const regen = u.kind === 'roach' ? 4.5 : u.kind === 'ursadon' ? 3.5 : 1.2;
    u.hp = Math.min(u.maxHp, u.hp + regen * dt);
  }

  // Infested Bonus Giant Ursadon auto-casts Leap Slam on Protoss packs!
  if (u.kind === 'ursadon' && u.specialCd <= 0) {
    const leapTarget = findNearestEnemy(mission, u.x, u.y, 5.6, 2.2, u, true);
    if (leapTarget) {
      u.specialCd = 8.0;
      executeUrsadonLeap(mission, u, leapTarget.x, leapTarget.y);
      return;
    }
  }

  const hero = getHero(mission);
  // 1. Focus-fire Niadra's locked enemy target if non-passive (so Zerglings never kill uninfested Ursadons!)
  if (hero && hero.targetId !== null) {
    const focus = mission.units.find(
      (e) => e.id === hero.targetId && e.side === 'enemy' && e.hp > 0 && !e.passivePrey,
    );
    if (focus && canAttackTarget(u, focus)) {
      const reach = def.range + MISSION_UNIT_DEFS[focus.kind].radius;
      if (dist(u.x, u.y, focus.x, focus.y) <= reach) {
        if (u.attackCd <= 0) {
          u.attackCd = def.attackCooldown;
          fireAttack(mission, u, focus, 1.0);
        } else {
          u.heading = Math.atan2(focus.y - u.y, focus.x - u.x);
          u.anim = 'idle';
        }
        return;
      }
      moveUnit(mission.map, u, focus, def.speed * dt);
      return;
    }
  }

  // 2. Engage any hostile Protoss within weapon range or nearby aggro range (7.5 tiles)
  const inRange = findNearestEnemy(mission, u.x, u.y, def.range, 0, u, true);
  if (inRange) {
    if (u.attackCd <= 0) {
      u.attackCd = def.attackCooldown;
      fireAttack(mission, u, inRange, 1.0);
    } else {
      u.heading = Math.atan2(inRange.y - u.y, inRange.x - u.x);
      u.anim = 'idle';
    }
    return;
  }

  const nearby = findNearestEnemy(mission, u.x, u.y, 7.5, 0, u, true);
  if (nearby && (!hero || dist(hero.x, hero.y, nearby.x, nearby.y) <= 10.5)) {
    moveUnit(mission.map, u, nearby, def.speed * dt);
    return;
  }

  // 3. Flow tightly around Niadra as a living mobile Hive pack
  if (hero && dist(u.x, u.y, hero.x, hero.y) > 2.5) {
    moveUnit(mission.map, u, hero, def.speed * dt);
  } else {
    u.anim = 'idle';
  }
}

function stepAllyUnit(mission: MissionState, u: MissionUnit, dt: number): void {
  if (mission.enemyWithin?.hostedUrsadonId === u.id) return;
  if (u.isSwarm) {
    stepSwarmUnit(mission, u, dt);
    return;
  }
  if (u.isSquad) {
    stepSquadUnit(mission, u, dt);
    return;
  }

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
      if (!def.fireWhileMoving) {
        return;
      }
    } else if (u.kind === 'siege_tank' && u.sieged) {
      u.anim = 'idle';
      return;
    }

    if (!(u.kind === 'siege_tank' && u.sieged)) {
      const nearby = findNearestEnemy(mission, u.x, u.y, Math.max(r + 1.0, 6.4), 0, u);
      if (nearby && nearby.cellId === null) {
        const dToNearby = dist(u.x, u.y, nearby.x, nearby.y);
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
  if (u.caged) {
    u.anim = 'idle';
    return;
  }
  if (u.kind === 'xelnaga_relic') {
    u.anim = 'idle';
    return;
  }
  // Primal Egg countdown -> hatches into 2 Primal Zerglings if Kerrigan doesn't Shift-dash through them!
  if (u.kind === 'primal_egg') {
    const hero = getHero(mission);
    if (hero && dist(hero.x, hero.y, u.x, u.y) <= 22) {
      u.phaseTimer = Math.max(0, (u.phaseTimer ?? 7.5) - dt);
      if (u.phaseTimer <= 0) {
        u.hp = 0;
        for (let k = 0; k < 2; k++) {
          const pos = nearestWalkable(mission.map, u.x + (k === 0 ? -0.5 : 0.5), u.y);
          spawnUnit(mission, { side: 'enemy', kind: 'zergling', x: pos.x, y: pos.y });
        }
        mission.effects.push({
          id: mission.nextId++,
          kind: 'swarm_spawn',
          x: u.x,
          y: u.y,
          radius: 1.5,
          elapsed: 0,
          duration: 0.4,
        });
      }
    }
    u.anim = 'idle';
    return;
  }
  // Supreme Telegraphed Primal Bosses (Yagdra, Kraith, Slivan, Zurvan)
  if (u.isBoss) {
    stepBossUnit(mission, u, dt);
    return;
  }
  // Protoss Plasma Shield passive regeneration after 5s out of combat!
  if (u.maxShield > 0 && u.shield < u.maxShield) {
    const delay = (u.shieldRegenDelay ?? 0) - dt;
    u.shieldRegenDelay = Math.max(0, delay);
    if (delay <= 0) {
      u.shield = Math.min(u.maxShield, u.shield + 9.0 * dt);
    }
  }
  // Passive Stasis Critters & uninfested Giant Ursadons gently pace near their pen (never aggro!)
  if (u.passivePrey) {
    const defPrey = MISSION_UNIT_DEFS[u.kind];
    const angle = mission.time * 0.45 + u.id * 1.7;
    const wanderGoal = {
      x: u.guardPos.x + Math.cos(angle) * 1.4,
      y: u.guardPos.y + Math.sin(angle) * 1.4,
    };
    if (dist(u.x, u.y, wanderGoal.x, wanderGoal.y) > 0.4) {
      moveUnit(mission.map, u, wanderGoal, defPrey.speed * 0.45 * dt);
    } else {
      u.anim = 'idle';
    }
    return;
  }
  if (u.stunTimer > 0) {
    u.stunTimer = Math.max(0, u.stunTimer - dt);
    u.anim = 'idle';
    return;
  }

  const def = MISSION_UNIT_DEFS[u.kind];
  const dmgScale = DIFFICULTY_SCALE[mission.difficulty].dmg;
  u.specialCd = Math.max(0, u.specialCd - dt);

  if (u.kind === 'gateway') {
    const hero = getHero(mission);
    if (!hero || dist(u.x, u.y, hero.x, hero.y) > 26) return;
    u.spawnTimer -= dt;
    if (u.spawnTimer <= 0) {
      u.spawnTimer = 22;
      const nearbyDefenders = mission.units.filter(
        (e) =>
          e.side === 'enemy' &&
          !e.isStructure &&
          !e.passivePrey &&
          e.hp > 0 &&
          dist(e.x, e.y, u.x, u.y) <= 13,
      ).length;
      if (nearbyDefenders < 5) {
        const warpKind = mission.time % 44 < 22 ? 'zealot' : 'stalker';
        spawnUnit(mission, {
          side: 'enemy',
          kind: warpKind,
          x: u.x,
          y: u.y + 1.8,
        });
      }
    }
    return;
  }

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

  if (def.isHealer) {
    let bestAlly: MissionUnit | null = null;
    let bestRatio = 0.99;
    for (const e of mission.units) {
      if (
        e.side !== 'enemy' ||
        e.hp <= 0 ||
        !e.isBio ||
        e.id === u.id ||
        e.sectionIndex !== mission.sectionIndex
      ) {
        continue;
      }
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

  // Dominion Ghost EMP Ambush (Breakout)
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

  // Enemy Tosh Spectre Tactical Nuke Ambush (Ghost of a Chance!):
  // If any non-cloaked player unit enters sight (9.5 tiles), Spectre calls a 4.5s Enemy Nuke!
  // Killing the Spectre cancels the Nuke!
  if (u.kind === 'spectre' && u.specialCd <= 0) {
    const visiblePlayer = mission.units.find(
      (p) =>
        p.side === 'player' &&
        p.hp > 0 &&
        p.sectionIndex === mission.sectionIndex &&
        (!p.isHero || mission.hero.detected) &&
        dist(u.x, u.y, p.x, p.y) <= 9.5,
    );
    if (visiblePlayer) {
      u.specialCd = 22.0;
      u.heading = Math.atan2(visiblePlayer.y - u.y, visiblePlayer.x - u.x);
      mission.pendingStrikes.push({
        id: mission.nextId++,
        kind: 'nuke',
        attackerSide: 'enemy',
        casterUnitId: u.id,
        x: visiblePlayer.x,
        y: visiblePlayer.y,
        radius: 4.8,
        damage: 300,
        bonusStructure: 100,
        elapsed: 0,
        delay: 4.5,
      });
      setBanner(
        mission,
        '☢ ENEMY SPECTRE LAUNCHING NUKE! Pull squad back or SNIPE (Q) the Spectre to cancel!',
        'warn',
        4.5,
      );
    }
  }

  const r = effectiveRange(u);
  const minR = effectiveMinRange(u);
  if (r <= 0 || (!def.canHitGround && !def.canHitAir)) return;

  const isImmobile = u.isStatic || (u.kind === 'siege_tank' && u.sieged);

  const isStealthLarva =
    mission.enemyWithin?.evolutionTier === 0 && mission.enemyWithin.hostedUrsadonId === null;
  let target: MissionUnit | null = null;
  let bestDist = isImmobile ? r : isStealthLarva ? 5.2 : Math.max(r + 2.0, 8.5);
  for (const p of mission.units) {
    if (p.side !== 'player' || p.hp <= 0 || p.sectionIndex !== mission.sectionIndex) continue;
    if (!canAttackTarget(u, p)) continue;
    if (p.isHero && !mission.hero.detected) continue;
    const d = dist(u.x, u.y, p.x, p.y);
    if (d < minR) continue;
    if (d <= bestDist + MISSION_UNIT_DEFS[p.kind].radius) {
      bestDist = d;
      target = p;
    }
  }

  // Protoss Purge Squads actively race to hunt & kill passive critters / Bonus Alpha Ursadon once Niadra nears!
  if (!target && u.purgePrey && !isImmobile) {
    const hero = getHero(mission);
    if (hero && dist(hero.x, hero.y, u.x, u.y) <= 18) {
      let bestPrey: MissionUnit | null = null;
      let bestPreyD = 12.0;
      for (const prey of mission.units) {
        if (!prey.passivePrey || prey.hp <= 0) continue;
        if (!canAttackTarget(u, prey)) continue;
        const d = dist(u.x, u.y, prey.x, prey.y);
        if (d < bestPreyD) {
          bestPreyD = d;
          bestPrey = prey;
        }
      }
      if (bestPrey) {
        if (
          mission.enemyWithin &&
          !mission.enemyWithin.bonusPurgeAlerted &&
          bestPrey.zoneTag === 'bonus_ursadon'
        ) {
          mission.enemyWithin.bonusPurgeAlerted = true;
          setBanner(
            mission,
            '⚠ Protoss Purge Squad executing the Alpha Giant Ursadon! Rush in and INFEST (Q) it!',
            'warn',
            5.5,
          );
        }
        const reach = r + MISSION_UNIT_DEFS[bestPrey.kind].radius;
        if (dist(u.x, u.y, bestPrey.x, bestPrey.y) <= reach) {
          if (u.attackCd <= 0) {
            u.attackCd = def.attackCooldown;
            fireAttack(mission, u, bestPrey, dmgScale * 0.75);
          }
          return;
        }
        moveUnit(mission.map, u, bestPrey, def.speed * 0.85 * dt);
        return;
      }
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
    if (!isImmobile && (u.patrol?.length || dist(u.x, u.y, u.guardPos.x, u.guardPos.y) <= 6.5)) {
      moveUnit(mission.map, u, target, def.speed * dt);
      return;
    }
  }

  // Non-raven patrolling guards (e.g., Chamber 1 Zealots) walk their patrol waypoints!
  if (!isImmobile && u.patrol && u.patrol.length > 0) {
    const wp = u.patrol[u.patrolIndex % u.patrol.length];
    if (wp) {
      if (dist(u.x, u.y, wp.x, wp.y) <= 0.55) {
        u.patrolIndex = (u.patrolIndex + 1) % u.patrol.length;
      } else {
        moveUnit(mission.map, u, wp, def.speed * 0.72 * dt);
      }
      return;
    }
  }

  if (!isImmobile && dist(u.x, u.y, u.guardPos.x, u.guardPos.y) > 1.2) {
    moveUnit(mission.map, u, u.guardPos, def.speed * dt);
  } else {
    u.anim = 'idle';
  }
}

function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Tick & resolve all active red ground-telegraphed boss hazards (circles, lines, cones, 1/3 sectors). */
function stepTelegraphedHazards(mission: MissionState, dt: number): void {
  for (let i = mission.hazards.length - 1; i >= 0; i--) {
    const h = mission.hazards[i];
    if (!h) continue;
    const boss = mission.units.find((u) => u.id === h.bossId && u.hp > 0);
    if (!boss) {
      mission.hazards.splice(i, 1);
      continue;
    }
    h.elapsed += dt;
    if (h.elapsed < h.delay) continue;

    // Resolve hazard impact!
    const dmgScale = DIFFICULTY_SCALE[mission.difficulty].dmg;
    const rawDmg = Math.round(h.damage * dmgScale);
    for (const u of mission.units) {
      if (u.hp <= 0 || u.side === h.attackerSide || u.sectionIndex !== mission.sectionIndex) {
        continue;
      }
      const uR = MISSION_UNIT_DEFS[u.kind].radius;
      let hit = false;
      if (h.shape === 'circle') {
        hit = dist(u.x, u.y, h.x, h.y) <= h.radius + uR;
      } else if (h.shape === 'line' && h.x2 !== undefined && h.y2 !== undefined) {
        hit = pointToSegmentDist(u.x, u.y, h.x, h.y, h.x2, h.y2) <= (h.halfWidth ?? 1.6) + uR;
      } else if (
        (h.shape === 'cone' || h.shape === 'sector') &&
        h.angle !== undefined &&
        h.halfArc !== undefined
      ) {
        const d = dist(u.x, u.y, h.x, h.y);
        if (d <= h.radius + uR) {
          const ang = Math.atan2(u.y - h.y, u.x - h.x);
          hit = Math.abs(angleDiff(ang, h.angle)) <= h.halfArc;
        }
      }
      if (hit) {
        if (h.stun && !u.isStructure) u.stunTimer = Math.max(u.stunTimer, h.stun);
        const finalDmg = computeWeaponDamage(rawDmg, u, {
          ...(u.isHero ? { armorOverride: getHeroCombatProfile(mission).armor } : {}),
        });
        dealDamage(mission, u, finalDmg, 'other');
      }
    }

    // If Kraith Charge, physically vault Kraith down the red lane & drop ceiling Primal Zerglings!
    if (h.bossCharge && h.x2 !== undefined && h.y2 !== undefined) {
      const dest = nearestWalkable(mission.map, h.x2, h.y2);
      mission.tracers.push({
        id: mission.nextId++,
        x1: boss.x,
        y1: boss.y,
        x2: dest.x,
        y2: dest.y,
        color: '#ff5247',
        width: 6.0,
        ttl: 0.35,
        maxTtl: 0.35,
      });
      boss.x = dest.x;
      boss.y = dest.y;
      boss.heading = Math.atan2(h.y2 - h.y, h.x2 - h.x);
      boss.anim = 'attack';
    }
    if (h.spawnOnResolve && h.x2 !== undefined && h.y2 !== undefined) {
      for (let k = 0; k < h.spawnOnResolve; k++) {
        const frac = (k + 1) / (h.spawnOnResolve + 1);
        const sx = h.x + (h.x2 - h.x) * frac + (k % 2 === 0 ? -1.4 : 1.4);
        const sy = h.y + (h.y2 - h.y) * frac + (k % 2 === 0 ? 1.2 : -1.2);
        const pos = nearestWalkable(mission.map, sx, sy);
        spawnUnit(mission, { side: 'enemy', kind: 'zergling', x: pos.x, y: pos.y });
      }
    }

    // Impact VFX burst at hazard center/endpoint
    const fxX =
      h.shape === 'line' && h.x2 !== undefined
        ? (h.x + h.x2) * 0.5
        : h.shape === 'cone' || h.shape === 'sector'
          ? h.x + Math.cos(h.angle ?? 0) * (h.radius * 0.55)
          : h.x;
    const fxY =
      h.shape === 'line' && h.y2 !== undefined
        ? (h.y + h.y2) * 0.5
        : h.shape === 'cone' || h.shape === 'sector'
          ? h.y + Math.sin(h.angle ?? 0) * (h.radius * 0.55)
          : h.y;
    mission.effects.push({
      id: mission.nextId++,
      kind: 'boss_slam',
      x: fxX,
      y: fxY,
      radius: h.shape === 'sector' ? 8.5 : Math.min(5.5, h.radius),
      elapsed: 0,
      duration: 0.65,
    });
    mission.hazards.splice(i, 1);
  }
}

/** Telegraphed Boss AI for all 4 Supreme Primal Leaders (Yagdra, Kraith, Slivan, Zurvan)! */
function stepBossUnit(mission: MissionState, boss: MissionUnit, dt: number): void {
  const sup = mission.supreme;
  const hero = getHero(mission);
  if (!sup || !hero) return;

  const arena = sup.arenas.find((a) => a.bossKind === boss.kind);
  if (!arena || !arena.triggered) {
    boss.anim = 'idle';
    return;
  }

  const def = MISSION_UNIT_DEFS[boss.kind];
  const dmgScale = DIFFICULTY_SCALE[mission.difficulty].dmg;
  const hpRatio = boss.hp / Math.max(1, boss.maxHp);
  boss.specialCd = Math.max(0, boss.specialCd - dt);

  // --- YAGDRA: Burrow + Egg Phase (at <=65% and <=30% HP) ---
  if (boss.kind === 'yagdra') {
    if (boss.burrowed) {
      boss.phaseTimer = Math.max(0, (boss.phaseTimer ?? 0) - dt);
      if (boss.phaseTimer <= 0) {
        boss.burrowed = false;
        boss.specialCd = 1.6;
        setBanner(mission, '⚠ YAGDRA RESURFACED! Dodge his red Flame Cone!', 'warn', 3.5);
      }
      boss.anim = 'idle';
      return;
    }
    const phase = boss.bossPhase ?? 0;
    if ((phase === 0 && hpRatio <= 0.65) || (phase === 1 && hpRatio <= 0.3)) {
      boss.bossPhase = phase + 1;
      boss.burrowed = true;
      boss.phaseTimer = 4.2;
      // Erupt 6 Primal Eggs around the Molten Pit (Psionic Shift W destroys them before hatching!)
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI * 2) / 6 + mission.time;
        const pos = nearestWalkable(
          mission.map,
          arena.x + Math.cos(a) * 6.0,
          arena.y + Math.sin(a) * 5.0,
        );
        spawnUnit(mission, {
          side: 'enemy',
          kind: 'primal_egg',
          x: pos.x,
          y: pos.y,
          phaseTimer: 7.0,
        });
      }
      setBanner(
        mission,
        '⚠ YAGDRA BURROWED! Dash (W: Psionic Shift) through the Primal Eggs before they hatch!',
        'warn',
        4.5,
      );
      return;
    }
    if (boss.specialCd <= 0) {
      const pat = (boss.bossPatternIndex ?? 0) % 2;
      boss.bossPatternIndex = pat + 1;
      boss.specialCd = 3.8;
      if (pat === 0) {
        // Telegraphed Flame Cone aimed at Kerrigan!
        const ang = Math.atan2(hero.y - boss.y, hero.x - boss.x);
        mission.hazards.push({
          id: mission.nextId++,
          bossId: boss.id,
          attackerSide: 'enemy',
          shape: 'cone',
          x: boss.x,
          y: boss.y,
          radius: 9.5,
          angle: ang,
          halfArc: (26 * Math.PI) / 180,
          elapsed: 0,
          delay: 1.45,
          damage: 120,
          label: 'FLAME CONE',
        });
      } else {
        // 3 Staggered Molten Lob Red Circles!
        for (let k = 0; k < 3; k++) {
          const ox = k === 0 ? 0 : Math.cos(mission.time + k * 2.1) * 3.8;
          const oy = k === 0 ? 0 : Math.sin(mission.time + k * 2.1) * 3.8;
          mission.hazards.push({
            id: mission.nextId++,
            bossId: boss.id,
            attackerSide: 'enemy',
            shape: 'circle',
            x: hero.x + ox,
            y: hero.y + oy,
            radius: 2.6,
            elapsed: 0,
            delay: 1.35 + k * 0.25,
            damage: 105,
            label: 'MOLTEN LOB',
          });
        }
      }
    }
  }

  // --- KRAITH: Wide Red Charge Lanes (dropping Primal Zerglings!) + Seismic Slam ---
  if (boss.kind === 'kraith' && boss.specialCd <= 0) {
    const pat = (boss.bossPatternIndex ?? 0) % 2;
    boss.bossPatternIndex = pat + 1;
    boss.specialCd = 4.2;
    if (pat === 0) {
      const dx = hero.x - boss.x;
      const dy = hero.y - boss.y;
      const len = Math.max(1e-4, Math.hypot(dx, dy));
      const chargeLen = 13.0;
      const rawEnd = {
        x: Math.max(48, Math.min(76, boss.x + (dx / len) * chargeLen)),
        y: Math.max(12, Math.min(33, boss.y + (dy / len) * chargeLen)),
      };
      const end = nearestWalkable(mission.map, rawEnd.x, rawEnd.y);
      mission.hazards.push({
        id: mission.nextId++,
        bossId: boss.id,
        attackerSide: 'enemy',
        shape: 'line',
        x: boss.x,
        y: boss.y,
        x2: end.x,
        y2: end.y,
        radius: chargeLen,
        halfWidth: 2.0,
        elapsed: 0,
        delay: 1.55,
        damage: 165,
        stun: 1.4,
        bossCharge: true,
        spawnOnResolve: 4,
        label: 'PRIMAL CHARGE!',
      });
    } else {
      mission.hazards.push({
        id: mission.nextId++,
        bossId: boss.id,
        attackerSide: 'enemy',
        shape: 'circle',
        x: boss.x,
        y: boss.y,
        radius: 5.0,
        elapsed: 0,
        delay: 1.4,
        damage: 135,
        stun: 1.2,
        label: 'SEISMIC SLAM',
      });
    }
  }

  // --- SLIVAN: Acid Pools + Caustic Nova + Rolling Primal Baneling Swarms ---
  if (boss.kind === 'slivan' && boss.specialCd <= 0) {
    const pat = (boss.bossPatternIndex ?? 0) % 3;
    boss.bossPatternIndex = pat + 1;
    boss.specialCd = 3.8;
    if (pat === 0) {
      for (let k = 0; k < 3; k++) {
        const ox = k === 0 ? 0 : Math.cos(mission.time * 1.3 + k * 2.2) * 4.0;
        const oy = k === 0 ? 0 : Math.sin(mission.time * 1.3 + k * 2.2) * 4.0;
        mission.hazards.push({
          id: mission.nextId++,
          bossId: boss.id,
          attackerSide: 'enemy',
          shape: 'circle',
          x: hero.x + ox,
          y: hero.y + oy,
          radius: 2.8,
          elapsed: 0,
          delay: 1.4 + k * 0.2,
          damage: 115,
          label: 'ACID POOL',
        });
      }
    } else if (pat === 1) {
      // Spawn 5 volatile enemy Primal Banelings!
      for (let k = 0; k < 5; k++) {
        const a = (k * Math.PI * 2) / 5 + mission.time;
        const pos = nearestWalkable(
          mission.map,
          boss.x + Math.cos(a) * 2.5,
          boss.y + Math.sin(a) * 2.5,
        );
        spawnUnit(mission, { side: 'enemy', kind: 'baneling', x: pos.x, y: pos.y });
      }
      setBanner(
        mission,
        '⚠ SLIVAN SPAWNED BANELINGS! Slice them with Psionic Shift (W) before they explode!',
        'warn',
        3.5,
      );
    } else {
      mission.hazards.push({
        id: mission.nextId++,
        bossId: boss.id,
        attackerSide: 'enemy',
        shape: 'circle',
        x: boss.x,
        y: boss.y,
        radius: 5.5,
        elapsed: 0,
        delay: 1.55,
        damage: 145,
        label: 'CAUSTIC NOVA',
      });
    }
  }

  // --- ZURVAN, THE ANCIENT ONE: Tentacle Slams, Lightning Beams, Maw Waves & 1/3-Arena Sector Sweeps (<=25% HP)! ---
  if (boss.kind === 'zurvan') {
    if ((boss.bossPhase ?? 0) === 0 && hpRatio <= 0.25) {
      boss.bossPhase = 1;
      boss.specialCd = 1.2;
      setBanner(
        mission,
        '⚠ ZURVAN STANDS UP (≤25% HP)! Dodge out of his massive 1/3-ARENA SECTOR SWEEPS!',
        'warn',
        6.0,
      );
    }
    if (boss.specialCd <= 0) {
      if ((boss.bossPhase ?? 0) >= 1) {
        // Phase 2 Enrage: 1/3-Arena Sector Sweep aimed at whichever third Kerrigan is standing in!
        boss.specialCd = 3.3;
        const angToHero = Math.atan2(hero.y - boss.y, hero.x - boss.x);
        // Three thirds across the southern semicircular platform: Right (~42°), Center (~90°), Left (~138°)
        const sectors = [(42 * Math.PI) / 180, (90 * Math.PI) / 180, (138 * Math.PI) / 180];
        let bestSector = sectors[1] ?? Math.PI / 2;
        let bestDelta = Infinity;
        for (const s of sectors) {
          const d = Math.abs(angleDiff(angToHero, s));
          if (d < bestDelta) {
            bestDelta = d;
            bestSector = s;
          }
        }
        mission.hazards.push({
          id: mission.nextId++,
          bossId: boss.id,
          attackerSide: 'enemy',
          shape: 'sector',
          x: boss.x,
          y: boss.y,
          radius: 25.0,
          angle: bestSector,
          halfArc: (24 * Math.PI) / 180,
          elapsed: 0,
          delay: 1.95,
          damage: 220,
          stun: 1.2,
          label: 'SECTOR SWEEP!',
        });
      } else {
        const pat = (boss.bossPatternIndex ?? 0) % 3;
        boss.bossPatternIndex = pat + 1;
        boss.specialCd = 3.6;
        if (pat === 0) {
          // 3 Large Tentacle Slams!
          for (let k = 0; k < 3; k++) {
            const ox = k === 0 ? 0 : Math.cos(mission.time + k * 2.1) * 4.8;
            const oy = k === 0 ? 0 : Math.sin(mission.time + k * 2.1) * 4.8;
            mission.hazards.push({
              id: mission.nextId++,
              bossId: boss.id,
              attackerSide: 'enemy',
              shape: 'circle',
              x: hero.x + ox,
              y: Math.max(53, hero.y + oy),
              radius: 3.2,
              elapsed: 0,
              delay: 1.45 + k * 0.22,
              damage: 135,
              stun: 1.0,
              label: 'TENTACLE SLAM',
            });
          }
        } else if (pat === 1) {
          // Ancient Lightning Beam across the platform!
          const dx = hero.x - boss.x;
          const dy = hero.y - boss.y;
          const len = Math.max(1e-4, Math.hypot(dx, dy));
          mission.hazards.push({
            id: mission.nextId++,
            bossId: boss.id,
            attackerSide: 'enemy',
            shape: 'line',
            x: boss.x,
            y: boss.y,
            x2: boss.x + (dx / len) * 20.0,
            y2: boss.y + (dy / len) * 20.0,
            radius: 20.0,
            halfWidth: 2.1,
            elapsed: 0,
            delay: 1.65,
            damage: 160,
            label: 'ANCIENT BEAM',
          });
        } else {
          // Maw Spawn: spits 4 Primal Zerglings + 2 Roaches onto the platform!
          const spawnKinds: MissionUnitKind[] = [
            'zergling',
            'zergling',
            'zergling',
            'zergling',
            'roach',
            'roach',
          ];
          for (let k = 0; k < spawnKinds.length; k++) {
            const kind = spawnKinds[k];
            if (!kind) continue;
            const pos = nearestWalkable(mission.map, boss.x + (k - 2.5) * 1.6, boss.y + 4.2);
            spawnUnit(mission, { side: 'enemy', kind, x: pos.x, y: pos.y });
          }
        }
      }
    }
  }

  // Standard Boss Auto-Attack & Arena Pursuit (except stationary Zurvan)
  let target: MissionUnit | null = null;
  let bestD = 16.0;
  for (const p of mission.units) {
    if (p.side !== 'player' || p.hp <= 0) continue;
    const d = dist(boss.x, boss.y, p.x, p.y);
    if (d < bestD) {
      bestD = d;
      target = p;
    }
  }
  if (target) {
    const reach = def.range + MISSION_UNIT_DEFS[target.kind].radius;
    if (bestD <= reach) {
      if (boss.attackCd <= 0) {
        boss.attackCd = def.attackCooldown;
        fireAttack(mission, boss, target, dmgScale);
      } else {
        boss.heading = Math.atan2(target.y - boss.y, target.x - boss.x);
        boss.anim = 'idle';
      }
    } else if (!def.isStatic && dist(boss.x, boss.y, arena.x, arena.y) <= 13.0) {
      moveUnit(mission.map, boss, target, def.speed * dt);
    } else {
      boss.anim = 'idle';
    }
  } else {
    boss.anim = 'idle';
  }
}

function stepPendingStrikes(mission: MissionState, dt: number): void {
  for (let i = mission.pendingStrikes.length - 1; i >= 0; i--) {
    const s = mission.pendingStrikes[i];
    if (!s) continue;

    // Faithful SC2: killing or stunning an enemy Spectre cancels its channeled Tactical Nuke!
    if (s.casterUnitId !== undefined) {
      const caster = mission.units.find(
        (u) => u.id === s.casterUnitId && u.side === 'enemy' && u.hp > 0 && u.stunTimer <= 0,
      );
      if (!caster) {
        mission.pendingStrikes.splice(i, 1);
        setBanner(mission, '✓ Enemy Spectre neutralized — Tactical Nuke cancelled!', 'good', 3.2);
        continue;
      }
    }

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

function advanceToNextSection(mission: MissionState): void {
  const nextIdx = mission.sectionIndex + 1;
  const nextSec = mission.sections[nextIdx];
  const hero = getHero(mission);
  if (!nextSec || !hero) return;

  // Release old section's player squad & dominated units (faithful SC2: units don't carry over, unused Nukes DO!)
  for (let i = mission.units.length - 1; i >= 0; i--) {
    const u = mission.units[i];
    if (!u || u.isHero) continue;
    if (u.side === 'player' && u.sectionIndex === mission.sectionIndex) {
      mission.units.splice(i, 1);
    }
  }
  mission.hero.dominatedUnitId = null;
  mission.pendingStrikes = [];
  mission.squadOrder = null;

  mission.sectionIndex = nextIdx;
  hero.sectionIndex = nextIdx;
  hero.x = nextSec.heroSpawn.x;
  hero.y = nextSec.heroSpawn.y;
  hero.hp = hero.maxHp;
  hero.attackCd = 0;
  hero.moveGoal = null;
  hero.targetId = null;
  mission.hero.energy = Math.max(mission.hero.energy, 150);
  mission.camera = { x: nextSec.heroSpawn.x - 2, y: nextSec.heroSpawn.y - 2 };

  const squadPos = spawnSquadGroup(mission, nextSec.heroSpawn, nextSec.startSquad, nextIdx);
  if (squadPos) {
    mission.squadOrder = { x: squadPos.x, y: squadPos.y, targetId: null };
  }

  saveCheckpoint(mission, nextSec.name);
  setBanner(mission, nextSec.introBanner, 'good', 6.8);
}

function checkObjectives(mission: MissionState): void {
  const hero = getHero(mission);
  if (!hero) {
    mission.outcome = 'defeat';
    return;
  }

  // --- Breakout-style Outposts & Cell Blocks ---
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
      syncUnlockSlots(mission);
      spawnAlliedWave(mission);
      saveCheckpoint(mission, `${op.name} Captured`);
      setBanner(mission, `✓ ${op.name} captured! ${op.rewardLabel}`, 'good', 5.2);
    }
  }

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

  // --- Ghost of a Chance-style Capturable Nuke Silos ---
  for (const silo of mission.silos) {
    if (silo.captured || silo.sectionIndex !== mission.sectionIndex) continue;
    const playerNear = mission.units.some(
      (u) =>
        u.side === 'player' &&
        u.hp > 0 &&
        u.sectionIndex === mission.sectionIndex &&
        dist(u.x, u.y, silo.x, silo.y) <= 3.6,
    );
    if (!playerNear) continue;
    const enemyGuarding = mission.units.some(
      (u) =>
        u.side === 'enemy' &&
        u.hp > 0 &&
        u.sectionIndex === mission.sectionIndex &&
        dist(u.x, u.y, silo.x, silo.y) <= 5.5,
    );
    if (!enemyGuarding) {
      silo.captured = true;
      mission.hero.unlockedSlots[3] = true;
      mission.hero.unlocked.nuke = true;
      mission.hero.nukeCharges = Math.min(
        mission.hero.maxNukeCharges,
        mission.hero.nukeCharges + silo.charges,
      );
      setBanner(
        mission,
        `☢ Captured ${silo.name}! +${silo.charges} Tactical Nukes (R) — unused charges carry over!`,
        'good',
        5.5,
      );
    }
  }

  // --- Ghost of a Chance-style Reinforcement Drop Zones ---
  for (const rz of mission.reinforcementZones) {
    if (rz.triggered || rz.sectionIndex !== mission.sectionIndex) continue;
    const enemiesLeft = mission.units.some(
      (u) =>
        u.side === 'enemy' &&
        u.hp > 0 &&
        u.sectionIndex === mission.sectionIndex &&
        u.zoneTag === rz.triggerTag,
    );
    if (!enemiesLeft) {
      rz.triggered = true;
      const dropPos = spawnSquadGroup(mission, { x: rz.x, y: rz.y }, rz.units, rz.sectionIndex);
      if (dropPos) {
        mission.squadOrder = { x: dropPos.x, y: dropPos.y, targetId: null };
      }
      saveCheckpoint(mission, rz.name);
      setBanner(mission, rz.bannerText, 'good', 5.5);
    }
  }

  // --- Generalized Room-Clear Security Bulkheads ---
  for (const gate of mission.gates) {
    if (gate.open || !gate.unlockOnClear || gate.sectionIndex !== mission.sectionIndex) continue;
    const guardsLeft = mission.units.some(
      (u) => u.side === 'enemy' && u.hp > 0 && u.clearGateId === gate.id,
    );
    if (!guardsLeft) {
      gate.open = true;
      syncGateTiles(mission);
      setBanner(mission, `✓ ${gate.name} unsealed!`, 'good', 4.5);
    }
  }

  // --- Supreme: Boss Arena Engagement Checkpoints & Victory on Zurvan's Death ---
  if (mission.supreme) {
    const sup = mission.supreme;
    for (const arena of sup.arenas) {
      if (arena.triggered || arena.defeated) continue;
      if (dist(hero.x, hero.y, arena.x, arena.y) <= arena.triggerRadius) {
        arena.triggered = true;
        const boss = mission.units.find(
          (u) => u.side === 'enemy' && u.kind === arena.bossKind && u.hp > 0,
        );
        if (boss) {
          sup.activeBossId = boss.id;
          boss.specialCd = 1.6;
          saveCheckpoint(mission, arena.bossName);
          setBanner(
            mission,
            `⚠ BOSS ENGAGED: ${arena.bossName.toUpperCase()}! Dodge red telegraphs with movement & Psionic Shift (W)!`,
            'warn',
            5.5,
          );
        }
      }
    }
    const zurvanAlive = mission.units.some(
      (u) => u.side === 'enemy' && u.kind === 'zurvan' && u.hp > 0,
    );
    if (!zurvanAlive) {
      mission.outcome = 'victory';
      setBanner(
        mission,
        'SUPREME COMPLETE — Zurvan & all Primal Pack Leaders defeated! Kerrigan reigns supreme!',
        'good',
        10,
      );
    }
    return;
  }

  // --- Enemy Within: Warp Drive Meltdown, Stasis Safe Zone & Timed Escape Pods ---
  if (mission.enemyWithin) {
    const ew = mission.enemyWithin;
    recomputeSwarmSupply(mission);

    if (ew.stage === 'hunt_biomass' || ew.stage === 'find_vent' || ew.stage === 'destroy_warp') {
      const warpAlive = mission.units.some(
        (u) => u.side === 'enemy' && u.kind === 'warp_drive' && u.hp > 0,
      );
      if (!warpAlive) {
        ew.stage = 'escape_meltdown';
        ew.meltdownTimer = 26.0;
        saveCheckpoint(mission, 'Warp Drive Destroyed');
        setBanner(
          mission,
          '⚠ WARP DRIVE MELTDOWN (26s)! Sprint Niadra 2 rooms north-east into the STASIS SAFE ZONE!',
          'warn',
          6.8,
        );
      }
    } else if (ew.stage === 'escape_meltdown') {
      const sz = ew.stasisSafeZone;
      const niadraSafe = dist(hero.x, hero.y, sz.x, sz.y) <= sz.radius;
      if (niadraSafe || (ew.meltdownTimer ?? 0) <= 0) {
        // Trigger Warp Overload plasma blast across Engine Core + Antechamber!
        const br = ew.warpBlastRect;
        for (const u of mission.units) {
          if (u.hp <= 0) continue;
          if (u.x >= br.x0 && u.x <= br.x1 && u.y >= br.y0 && u.y <= br.y1) {
            dealDamage(mission, u, 800, 'nuke');
          }
        }
        mission.effects.push({
          id: mission.nextId++,
          kind: 'warp_overload',
          x: (br.x0 + br.x1) * 0.5,
          y: (br.y0 + br.y1) * 0.5,
          radius: 10.5,
          elapsed: 0,
          duration: 1.4,
        });
        const bridgeGate = mission.gates.find((g) => g.id === 'gate_bridge');
        if (bridgeGate && !bridgeGate.open) {
          bridgeGate.open = true;
          syncGateTiles(mission);
        }
        ew.meltdownTimer = null;
        if (hero.hp <= 0) {
          mission.outcome = 'defeat';
          setBanner(mission, 'DEFEAT — Niadra was caught in the Warp Drive overload!', 'warn', 8);
          return;
        }
        ew.stage = 'destroy_pods';
        ew.podLaunchTimer = 85.0;
        saveCheckpoint(mission, 'Bridge Breach');
        setBanner(
          mission,
          `✦ Survived Warp Meltdown! Bridge open — destroy all ${ew.escapePodsTotal} ESCAPE PODS & Bridge Protoss (85s)!`,
          'good',
          6.8,
        );
      }
    } else if (ew.stage === 'destroy_pods') {
      const podsLeft = mission.units.filter(
        (u) => u.side === 'enemy' && u.kind === 'escape_pod' && u.hp > 0,
      ).length;
      const bridgeProtossLeft = mission.units.filter(
        (u) => u.side === 'enemy' && !u.passivePrey && u.hp > 0 && u.x >= ew.bridgeMinX,
      ).length;
      if (podsLeft === 0 && ew.podLaunchTimer !== null) {
        ew.minPodTimerAtClear = Math.max(0, ew.podLaunchTimer);
        ew.podLaunchTimer = null;
        if (bridgeProtossLeft > 0) {
          setBanner(
            mission,
            `✓ All ${ew.escapePodsTotal} Escape Pods destroyed! Purge remaining Bridge Protoss (${bridgeProtossLeft})!`,
            'good',
            4.5,
          );
        }
      }
      if (podsLeft === 0 && bridgeProtossLeft === 0) {
        mission.outcome = 'victory';
        setBanner(
          mission,
          'ENEMY WITHIN COMPLETE — Bridge purged & all Escape Pods destroyed!',
          'good',
          10,
        );
      } else if (podsLeft > 0 && (ew.podLaunchTimer ?? 0) <= 0) {
        mission.outcome = 'defeat';
        setBanner(mission, 'DEFEAT — Protoss Escape Pods launched into space!', 'warn', 8);
      }
    }
    return;
  }

  // --- Victory / Section Advancement ---
  if (mission.sections.length > 0) {
    const reactorAlive = mission.units.some(
      (u) =>
        u.side === 'enemy' &&
        u.kind === 'objective_reactor' &&
        u.sectionIndex === mission.sectionIndex &&
        u.hp > 0,
    );
    if (!reactorAlive) {
      if (mission.sectionIndex < mission.sections.length - 1) {
        advanceToNextSection(mission);
      } else {
        mission.outcome = 'victory';
        setBanner(mission, 'GHOST OF A CHANCE COMPLETE — Psi-Indoctrinator destroyed!', 'good', 10);
      }
    }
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

  if (mission.hasWaves) {
    mission.waveTimer -= clampedDt;
    if (mission.waveTimer <= 0) {
      mission.waveTimer = mission.waveInterval;
      spawnAlliedWave(mission);
    }
  }

  if (mission.enemyWithin) {
    if (mission.enemyWithin.meltdownTimer !== null) {
      mission.enemyWithin.meltdownTimer = Math.max(
        0,
        mission.enemyWithin.meltdownTimer - clampedDt,
      );
    }
    if (mission.enemyWithin.podLaunchTimer !== null) {
      mission.enemyWithin.podLaunchTimer = Math.max(
        0,
        mission.enemyWithin.podLaunchTimer - clampedDt,
      );
    }
  }

  mission.hero.detected = isHeroDetected(mission);

  const count = mission.units.length;
  for (let i = 0; i < count; i++) {
    const u = mission.units[i];
    if (!u || u.hp <= 0 || u.sectionIndex !== mission.sectionIndex) continue;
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
  if (mission.hazards.length > 0) {
    stepTelegraphedHazards(mission, clampedDt);
  }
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

export type { SpellSlot };
