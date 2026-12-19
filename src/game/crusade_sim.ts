/**
 * Pure Headless Simulation Engine for Space Orc Crusade (Territory & Socket-Base RTS).
 * Zero DOM/Canvas/WebAudio imports — 100% testable in Node via Vitest.
 */
import {
  createDirectorateAiState,
  notifyDirectorateUnderAttack,
  stepDirectorateAi,
} from './crusade_ai';
import {
  buildCrusadeMission,
  computeCrusadeDamage,
  fillRect,
  getArmorMultiplier,
  getBasePadSpec,
  getHeroKitSpec,
  getHqTierSpec,
  getMekUpgradeSpec,
  getMissionCatalogEntry,
  getWarbandSpec,
  isWalkable,
  makeEnemyUnit,
  pickWarGodLine,
} from './crusade_content';
import { createFogGrid, updateFogGrid } from './crusade_fog';
import {
  BASE_STARTING_SCRAP,
  BASE_WARBAND_POP_CAP,
  HERO_REZ_SECONDS,
  markMissionCleared,
} from './crusade_meta';
import type {
  BannerMode,
  BasePadKind,
  CrusadeAudioEvent,
  CrusadeCage,
  CrusadeMap,
  CrusadeMissionIndex,
  CrusadePos,
  CrusadeRunState,
  CrusadeSpellSlot,
  CrusadeUnit,
  CrusadeVfxEvent,
  MekUpgradeId,
  SquadGroupId,
  TrainableUnitKind,
} from './crusade_types';

type Vec2 = CrusadePos;

const MAX_FURY = 150;
const MAX_TRAIN_QUEUE = 6;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function pushVfx(run: CrusadeRunState, vfx: Omit<CrusadeVfxEvent, 'id' | 'age'>): void {
  run.vfx.push({ ...vfx, id: run.nextId++, age: 0 });
}

function emitAudio(run: CrusadeRunState, ev: CrusadeAudioEvent): void {
  if (run.audioEvents.length < 32) {
    run.audioEvents.push(ev);
  }
}

function announceWarGod(run: CrusadeRunState, line: string, duration = 4.2): void {
  run.warGodLine = line;
  run.warGodTimer = duration;
}

export function hasMekUpgrade(run: CrusadeRunState, id: MekUpgradeId): boolean {
  return run.mekUpgrades.includes(id);
}

export function getCrusadeHero(run: CrusadeRunState): CrusadeUnit | undefined {
  return run.units.find((u) => u.isHero && u.hp > 0);
}

export function getWarCampHq(run: CrusadeRunState): CrusadeUnit | undefined {
  return run.units.find((u) => u.kind === 'war_camp_hq' && u.team === 'player' && u.hp > 0);
}

export function getUnitSquadGroup(u: CrusadeUnit): Exclude<SquadGroupId, 'all'> | null {
  if (u.team !== 'player' || u.isStructure) return null;
  if (u.isHero) return 'hero';
  if (u.kind === 'choppa' || u.kind === 'meganob') return 'boyz';
  if (u.kind === 'shoota' || u.kind === 'burna') return 'dakka';
  if (u.kind === 'buggy' || u.kind === 'battlewagon' || u.kind === 'hijacked_walker') return 'rigs';
  return 'boyz';
}

export function getEffectivePopCap(run: CrusadeRunState): number {
  const base = BASE_WARBAND_POP_CAP;
  let totemBonus = 0;
  for (const p of run.basePads) {
    if (p.team === 'player' && p.kind === 'waaagh_totem' && p.buildProgress >= 1 && p.hp > 0) {
      totemBonus += 6;
    }
  }
  return base + totemBonus;
}

export function getWarbandPop(run: CrusadeRunState): number {
  let pop = 0;
  for (const u of run.units) {
    if (u.team === 'player' && !u.isHero && !u.isStructure && u.hp > 0) {
      pop += u.popCost;
    }
  }
  for (const q of run.trainQueue) {
    pop += getWarbandSpec(q.kind).popCost;
  }
  return pop;
}

export function getActiveDropPoint(run: CrusadeRunState): Vec2 {
  for (let i = run.outposts.length - 1; i >= 0; i--) {
    const o = run.outposts[i];
    if (o && o.captured) return o.dropPos;
  }
  return { x: run.campPos.x, y: Math.max(2, run.campPos.y - 3) };
}

export function getPadScrapCost(
  _run: CrusadeRunState,
  kind: Exclude<BasePadKind, 'empty'>,
): number {
  return getBasePadSpec(kind).scrapCost;
}

export function getReinforceCost(_run: CrusadeRunState, kind: TrainableUnitKind): number {
  return getWarbandSpec(kind).scrapCost;
}

export function hasOperationalPad(run: CrusadeRunState, kind: 'boyz_hut' | 'mek_shop'): boolean {
  return run.basePads.some(
    (p) => p.team === 'player' && p.kind === kind && p.buildProgress >= 1 && p.hp > 0,
  );
}

// =============================================================================
// Exact Grid DDA Line-of-Sight, Full-Map Bounded BFS & Speed-Preserving Slide
// (Ported directly from SC2 baseline `path.ts` — zero corner-clipping or 900-tile cap!)
// =============================================================================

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
  if (lenSq < 1e-9) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

export function findNearestWalkable(map: CrusadeMap, pos: Vec2): Vec2 {
  const cx = clamp(Math.floor(pos.x), 0, map.width - 1);
  const cy = clamp(Math.floor(pos.y), 0, map.height - 1);
  if (isWalkable(map, cx, cy)) {
    return {
      x: clamp(pos.x, 0.5, map.width - 0.5),
      y: clamp(pos.y, 0.5, map.height - 0.5),
    };
  }
  for (let r = 1; r <= 6; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (isWalkable(map, nx, ny)) {
          return { x: nx + 0.5, y: ny + 0.5 };
        }
      }
    }
  }
  return { x: cx + 0.5, y: cy + 0.5 };
}

function hasClearSight(map: CrusadeMap, from: Vec2, to: Vec2): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  let tx = Math.floor(from.x);
  let ty = Math.floor(from.y);
  const stepX = dx > 0 ? 1 : -1;
  const stepY = dy > 0 ? 1 : -1;
  const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  let tMaxX = dx > 0 ? (tx + 1 - from.x) / dx : dx < 0 ? (from.x - tx) / -dx : Infinity;
  let tMaxY = dy > 0 ? (ty + 1 - from.y) / dy : dy < 0 ? (from.y - ty) / -dy : Infinity;

  const maxSteps = Math.abs(Math.floor(to.x) - tx) + Math.abs(Math.floor(to.y) - ty) + 2;
  for (let i = 0; i <= maxSteps; i++) {
    if (!isWalkable(map, tx, ty)) return false;
    if (Math.min(tMaxX, tMaxY) >= 1) return true;
    if (Math.abs(tMaxX - tMaxY) < 1e-9) {
      if (!isWalkable(map, tx + stepX, ty) || !isWalkable(map, tx, ty + stepY)) return false;
      tx += stepX;
      ty += stepY;
      tMaxX += tDeltaX;
      tMaxY += tDeltaY;
    } else if (tMaxX < tMaxY) {
      tx += stepX;
      tMaxX += tDeltaX;
    } else {
      ty += stepY;
      tMaxY += tDeltaY;
    }
  }
  return false;
}

const BFS_DIRS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
];

function findCrusadeWaypoint(map: CrusadeMap, from: Vec2, to: Vec2): Vec2 | null {
  if (hasClearSight(map, from, to)) return to;
  const sx = clamp(Math.floor(from.x), 0, map.width - 1);
  const sy = clamp(Math.floor(from.y), 0, map.height - 1);
  const snappedGoal = findNearestWalkable(map, to);
  const gx = clamp(Math.floor(snappedGoal.x), 0, map.width - 1);
  const gy = clamp(Math.floor(snappedGoal.y), 0, map.height - 1);

  if (!isWalkable(map, gx, gy)) return null;
  const startIdx = sy * map.width + sx;
  const goalIdx = gy * map.width + gx;
  if (startIdx === goalIdx) return snappedGoal;

  const total = map.width * map.height;
  const parent = new Int32Array(total);
  parent.fill(-1);
  parent[startIdx] = startIdx;

  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  queue[tail++] = startIdx;

  let reached = false;
  for (let iter = 0; iter < total && head < tail; iter++) {
    const cur = queue[head++] ?? 0;
    if (cur === goalIdx) {
      reached = true;
      break;
    }
    const cx = cur % map.width;
    const cy = Math.floor(cur / map.width);
    for (const [dx, dy] of BFS_DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!isWalkable(map, nx, ny)) continue;
      if (
        dx !== 0 &&
        dy !== 0 &&
        (!isWalkable(map, cx + dx, cy) || !isWalkable(map, cx, cy + dy))
      ) {
        continue;
      }
      const nIdx = ny * map.width + nx;
      if ((parent[nIdx] ?? -1) !== -1) continue;
      parent[nIdx] = cur;
      queue[tail++] = nIdx;
    }
  }

  if (!reached) return null;
  let node = goalIdx;
  let prev = goalIdx;
  for (let step = 0; step < total; step++) {
    const p = parent[node] ?? startIdx;
    if (p === startIdx) {
      prev = node;
      break;
    }
    node = p;
  }
  return { x: (prev % map.width) + 0.5, y: Math.floor(prev / map.width) + 0.5 };
}

/** Speed-preserving wall-slide step (ported from baseline `stepToward`). */
function stepTowardCrusade(map: CrusadeMap, pos: Vec2, target: Vec2, stepDist: number): boolean {
  const dx = target.x - pos.x;
  const dy = target.y - pos.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return false;
  const step = Math.min(len, stepDist);
  const nx = pos.x + (dx / len) * step;
  const ny = pos.y + (dy / len) * step;
  const sx = pos.x + Math.sign(dx) * Math.min(Math.abs(dx), step);
  const sy = pos.y + Math.sign(dy) * Math.min(Math.abs(dy), step);
  const tries: readonly (readonly [number, number])[] =
    Math.abs(dx) >= Math.abs(dy)
      ? [
          [nx, ny],
          [sx, pos.y],
          [pos.x, sy],
        ]
      : [
          [nx, ny],
          [pos.x, sy],
          [sx, pos.y],
        ];
  for (const [x, y] of tries) {
    if (isWalkable(map, Math.floor(x), Math.floor(y))) {
      pos.x = x;
      pos.y = y;
      return true;
    }
  }
  return false;
}

// =============================================================================
// Unit Factories
// =============================================================================

function makeHeroUnit(run: CrusadeRunState, pos: Vec2): CrusadeUnit {
  const spec = run.heroClass;
  const maxHp = spec.maxHp;
  const speed = spec.speed * (hasMekUpgrade(run, 'super_fuel') ? 1.2 : 1);
  return {
    id: run.nextId++,
    team: 'player',
    kind: spec.id,
    isHero: true,
    isStructure: false,
    isAir: false,
    armorClass: 'armored',
    armor: spec.id === 'megaboss' ? 2 : 1,
    minRange: 0,
    fireWhileMoving: false,
    sightRadius: spec.id === 'kommando' ? 10.2 : 8.8,
    popCost: 0,
    pos: { x: pos.x, y: pos.y },
    heading: -Math.PI / 2,
    hp: maxHp,
    maxHp,
    shield: 0,
    radius: 0.62,
    speed,
    range: spec.range,
    damage: spec.damage,
    attackCooldown: 0,
    maxAttackCooldown: spec.attackCooldown,
    cloaked: spec.permaCloak,
    cloakTimer: 0,
    detected: false,
    stunTimer: 0,
    buffTimer: 0,
    empDisabledTimer: 0,
    detectRadius: spec.id === 'kommando' ? 6.0 : 0,
    lifeTimer: null,
    moveTarget: null,
    attackMoveTarget: null,
    orderHold: false,
    stationed: false,
    attackTargetId: null,
    patrolA: null,
    patrolB: null,
    patrolForward: true,
    bossCycle: 0,
    bossAttackTimer: 0,
    shieldBashCd: 0,
    hitFlash: 0,
    attackAnimTimer: 0,
    walkAnimTimer: 0,
    walkCycleDist: 0,
    label: spec.name.toUpperCase(),
  };
}

function makeWarCampHqUnit(run: CrusadeRunState, pos: Vec2): CrusadeUnit {
  return {
    id: run.nextId++,
    team: 'player',
    kind: 'war_camp_hq',
    isHero: false,
    isStructure: true,
    isAir: false,
    armorClass: 'structure',
    armor: 3,
    minRange: 0,
    fireWhileMoving: false,
    sightRadius: 10.5,
    popCost: 0,
    pos: { x: pos.x, y: pos.y },
    heading: -Math.PI / 2,
    hp: 950,
    maxHp: 950,
    shield: 0,
    radius: 1.75,
    speed: 0,
    range: 7.2,
    damage: 18,
    attackCooldown: 0.2,
    maxAttackCooldown: 0.95,
    cloaked: false,
    cloakTimer: 0,
    detected: false,
    stunTimer: 0,
    buffTimer: 0,
    empDisabledTimer: 0,
    detectRadius: 7.0,
    lifeTimer: null,
    moveTarget: null,
    attackMoveTarget: null,
    orderHold: false,
    stationed: false,
    attackTargetId: null,
    patrolA: null,
    patrolB: null,
    patrolForward: true,
    bossCycle: 0,
    bossAttackTimer: 0,
    shieldBashCd: 0,
    hitFlash: 0,
    attackAnimTimer: 0,
    walkAnimTimer: 0,
    walkCycleDist: 0,
    label: 'ORC WAR-CAMP HQ',
  };
}

function makeWarbandUnit(run: CrusadeRunState, kind: TrainableUnitKind, pos: Vec2): CrusadeUnit {
  const s = getWarbandSpec(kind);
  const speedMul = hasMekUpgrade(run, 'super_fuel') ? 1.2 : 1;
  const isInfantry =
    kind === 'choppa' || kind === 'shoota' || kind === 'burna' || kind === 'meganob';
  const hpMul = isInfantry && hasMekUpgrade(run, 'spiky_armor') ? 1.25 : 1;
  const isRanged =
    kind === 'shoota' || kind === 'burna' || kind === 'buggy' || kind === 'battlewagon';
  const dakkaMek = hasMekUpgrade(run, 'moar_dakka') && isRanged;
  const maxHp = Math.round(s.maxHp * hpMul);
  const cdMul = dakkaMek ? 0.78 : 1;
  return {
    id: run.nextId++,
    team: 'player',
    kind,
    isHero: false,
    isStructure: false,
    isAir: false,
    armorClass: s.armorClass,
    armor: s.armor,
    minRange: 0,
    fireWhileMoving: s.fireWhileMoving ?? false,
    sightRadius: s.sightRadius,
    popCost: s.popCost,
    pos: { x: pos.x, y: pos.y },
    heading: -Math.PI / 2,
    hp: maxHp,
    maxHp,
    shield: 0,
    radius: s.radius,
    speed: s.speed * speedMul,
    range: s.range + (dakkaMek ? 1.2 : 0),
    damage: s.damage,
    attackCooldown: 0.15,
    maxAttackCooldown: s.attackCooldown * cdMul,
    cloaked: false,
    cloakTimer: 0,
    detected: false,
    stunTimer: 0,
    buffTimer: 0,
    empDisabledTimer: 0,
    detectRadius: 0,
    lifeTimer: null,
    moveTarget: null,
    attackMoveTarget: null,
    orderHold: false,
    stationed: false,
    attackTargetId: null,
    patrolA: null,
    patrolB: null,
    patrolForward: true,
    bossCycle: 0,
    bossAttackTimer: 0,
    shieldBashCd: 0,
    hitFlash: 0,
    attackAnimTimer: 0,
    walkAnimTimer: 0,
    walkCycleDist: 0,
  };
}

function makeGrotTurret(run: CrusadeRunState, pos: Vec2): CrusadeUnit {
  const dakkaMek = hasMekUpgrade(run, 'moar_dakka');
  return {
    id: run.nextId++,
    team: 'player',
    kind: 'grot_turret',
    isHero: false,
    isStructure: true,
    isAir: false,
    armorClass: 'structure',
    armor: 1,
    minRange: 0,
    fireWhileMoving: false,
    sightRadius: 8.0,
    popCost: 0,
    pos: { x: pos.x, y: pos.y },
    heading: -Math.PI / 2,
    hp: 155,
    maxHp: 155,
    shield: 0,
    radius: 0.55,
    speed: 0,
    range: 7.5 + (dakkaMek ? 1.2 : 0),
    damage: 19,
    attackCooldown: 0.2,
    maxAttackCooldown: dakkaMek ? 0.48 : 0.6,
    cloaked: false,
    cloakTimer: 0,
    detected: false,
    stunTimer: 0,
    buffTimer: 0,
    empDisabledTimer: 0,
    detectRadius: 5.5,
    lifeTimer: 32,
    moveTarget: null,
    attackMoveTarget: null,
    orderHold: false,
    stationed: false,
    attackTargetId: null,
    patrolA: null,
    patrolB: null,
    patrolForward: true,
    bossCycle: 0,
    bossAttackTimer: 0,
    shieldBashCd: 0,
    hitFlash: 0,
    attackAnimTimer: 0,
    walkAnimTimer: 0,
    walkCycleDist: 0,
    label: 'GROT TURRET',
  };
}

// =============================================================================
// Linear 10-Mission Single-Player RTS Campaign Lifecycle
// =============================================================================

export function createCrusadeRun(
  seedOverride?: number,
  initialMission: CrusadeMissionIndex = 0,
  tier = 0,
): CrusadeRunState {
  const seed = (seedOverride ?? (Date.now() ^ 0x9e3779b9) >>> 0) || 1337;
  const entry = getMissionCatalogEntry(initialMission);
  const heroClass = getHeroKitSpec(entry.kitId);
  const idRef = { nextId: 1 };
  const bp = buildCrusadeMission(initialMission, tier, seed, idRef);

  return {
    seed,
    tier,
    phase: 'briefing',
    missionIndex: initialMission,
    selectedMission: initialMission,
    winCondition: entry.winCondition,
    missionId: bp.id,
    missionTitle: bp.title,
    missionSubtitle: bp.subtitle,
    biome: bp.biome,
    hasHq: bp.hasHq,

    heroClass,
    spellCooldowns: [0, 0, 0, 0, 0],
    heroRezTimer: 0,

    scrap: BASE_STARTING_SCRAP,
    scrapFrac: 0,
    fury: 0,
    maxFury: MAX_FURY,
    combatIdleTimer: 0,
    maxWarbandPop: BASE_WARBAND_POP_CAP,

    hqTier: 1,
    hqUpgradeTimer: 0,
    hqUpgradeDuration: 0,
    mekUpgrades: [],
    activeMekResearch: null,
    trainQueue: [],

    activeGroup: 'all',
    selectedUnitIds: [],
    bannerMode: 'follow',
    rallyPos: { ...bp.heroSpawn },
    campPos: { ...bp.campPos },
    enemyWaveOrigin: { ...bp.enemyWaveOrigin },
    enemyWaveTimer: 28,

    map: bp.map,
    fog: createFogGrid(bp.map),
    rememberedEnemyStructures: [],
    ai: createDirectorateAiState(initialMission, bp.aiEnabled, tier),
    units: bp.units,
    outposts: bp.outposts,
    basePads: bp.basePads,
    scrapNodes: bp.scrapNodes,
    cages: bp.cages,
    scrapDrops: bp.scrapDrops,
    worldCycle: bp.worldCycle ?? null,
    convoySystem: bp.convoySystem ?? null,
    lockShrines: bp.lockShrines ?? [],
    lockHoldTimer: 0,
    duel: bp.duel ?? null,
    telegraphs: [],
    projectiles: [],
    vfx: [],
    audioEvents: [],

    warGodLine: pickWarGodLine('missionStart', seed),
    warGodTimer: 4.5,
    deathRoast: '',
    objectiveText: bp.objectiveSummary,

    missionTime: 0,
    totalTime: 0,
    kills: 0,
    outpostsCaptured: 0,
    cagesFreed: 0,
    nextId: idRef.nextId + 10,
  };
}

export function selectCampaignMission(
  run: CrusadeRunState,
  missionIndex: CrusadeMissionIndex,
): void {
  run.selectedMission = missionIndex;
  const entry = getMissionCatalogEntry(missionIndex);
  run.heroClass = getHeroKitSpec(entry.kitId);
}

export function deployCampaignMission(
  run: CrusadeRunState,
  missionOverride?: CrusadeMissionIndex,
): void {
  const idx = missionOverride ?? run.selectedMission;
  run.selectedMission = idx;
  enterCrusadeMission(run, idx);
}

export function retryCampaignMission(run: CrusadeRunState): void {
  enterCrusadeMission(run, run.missionIndex);
}

export function advanceNextCampaignMission(run: CrusadeRunState): void {
  if (run.missionIndex < 9) {
    const nextIdx = (run.missionIndex + 1) as CrusadeMissionIndex;
    run.selectedMission = nextIdx;
    enterCrusadeMission(run, nextIdx);
  } else {
    run.phase = 'briefing';
  }
}

export function returnToMissionSelect(run: CrusadeRunState): void {
  run.selectedMission = run.missionIndex;
  run.phase = 'briefing';
}

export function enterCrusadeMission(run: CrusadeRunState, missionIndex: CrusadeMissionIndex): void {
  const entry = getMissionCatalogEntry(missionIndex);
  const idRef = { nextId: run.nextId };
  const bp = buildCrusadeMission(missionIndex, run.tier, run.seed, idRef);
  run.nextId = idRef.nextId + 10;

  run.missionIndex = missionIndex;
  run.selectedMission = missionIndex;
  run.winCondition = entry.winCondition;
  run.heroClass = getHeroKitSpec(entry.kitId);
  run.missionId = bp.id;
  run.missionTitle = bp.title;
  run.missionSubtitle = bp.subtitle;
  run.biome = bp.biome;
  run.hasHq = bp.hasHq;
  run.map = bp.map;
  run.fog = createFogGrid(bp.map);
  run.rememberedEnemyStructures = [];
  run.ai = createDirectorateAiState(missionIndex, bp.aiEnabled, run.tier);
  run.campPos = { ...bp.campPos };
  run.enemyWaveOrigin = { ...bp.enemyWaveOrigin };
  run.enemyWaveTimer = 28;
  run.outposts = bp.outposts;
  run.basePads = bp.basePads;
  run.scrapNodes = bp.scrapNodes;
  run.cages = bp.cages;
  run.scrapDrops = bp.scrapDrops;
  run.worldCycle = bp.worldCycle ?? null;
  run.convoySystem = bp.convoySystem ?? null;
  run.lockShrines = bp.lockShrines ?? [];
  run.lockHoldTimer = 0;
  run.duel = bp.duel ?? null;
  run.telegraphs = [];
  run.projectiles = [];
  run.vfx = [];
  run.audioEvents = [];
  run.missionTime = 0;
  run.kills = 0;
  run.outpostsCaptured = 0;
  run.cagesFreed = 0;
  run.spellCooldowns = [0, 0, 0, 0, 0];
  run.heroRezTimer = 0;
  run.hqTier = 1;
  run.hqUpgradeTimer = 0;
  run.hqUpgradeDuration = 0;
  run.mekUpgrades = [];
  run.activeMekResearch = null;
  run.trainQueue = [];
  run.fury = 0;
  run.combatIdleTimer = 0;
  run.scrap = BASE_STARTING_SCRAP + (missionIndex >= 4 ? 35 : 0);
  run.scrapFrac = 0;
  run.bannerMode = 'follow';
  run.activeGroup = 'all';
  run.selectedUnitIds = [];
  run.rallyPos = { x: bp.heroSpawn.x, y: bp.heroSpawn.y - 2 };
  run.objectiveText = bp.objectiveSummary;

  const units: CrusadeUnit[] = [...bp.units];
  if (bp.hasHq) {
    units.push(makeWarCampHqUnit(run, bp.campPos));
  }
  const hero = makeHeroUnit(run, bp.heroSpawn);
  units.push(hero);

  // Starting Warband Boyz (3 Choppas + 2 Shootas)
  for (let i = 0; i < 3; i++) {
    units.push(
      makeWarbandUnit(run, 'choppa', {
        x: bp.heroSpawn.x + (i - 1) * 1.4,
        y: bp.heroSpawn.y + 1.4,
      }),
    );
  }
  for (let i = 0; i < 2; i++) {
    units.push(
      makeWarbandUnit(run, 'shoota', {
        x: bp.heroSpawn.x + (i === 0 ? -1.4 : 1.4),
        y: bp.heroSpawn.y + 2.5,
      }),
    );
  }

  run.units = units;
  run.maxWarbandPop = getEffectivePopCap(run);
  run.selectedUnitIds = units.filter((u) => u.team === 'player' && !u.isStructure).map((u) => u.id);
  run.phase = 'playing';

  updateFogGrid(run, 0);

  pushVfx(run, {
    kind: 'drop_pod',
    pos: bp.heroSpawn,
    radius: 3.0,
    text: 'WAAAGH!!',
    color: '#facc15',
    duration: 1.0,
  });
  emitAudio(run, 'waaagh');
  announceWarGod(
    run,
    entry.winCondition === 'kill_void_maw'
      ? pickWarGodLine('bossIntro', run.seed)
      : pickWarGodLine('missionStart', run.seed + missionIndex * 13),
    4.6,
  );
}

// =============================================================================
// Economy, Base Pads, HQ Tech Tiering, Mek Upgrades & Unit Production Queues
// =============================================================================

function addFury(run: CrusadeRunState, rawAmount: number, nearPos?: Vec2): void {
  if (rawAmount <= 0) return;
  run.combatIdleTimer = 0;
  let mul = 1;
  if (hasMekUpgrade(run, 'super_fuel')) mul *= 1.25;
  if (nearPos) {
    const nearTotem = run.basePads.some(
      (p) =>
        p.team === 'player' &&
        p.kind === 'waaagh_totem' &&
        p.buildProgress >= 1 &&
        p.hp > 0 &&
        dist(p.pos, nearPos) <= 9.5,
    );
    if (nearTotem) mul *= 1.25;
  }
  run.fury = Math.min(run.maxFury, run.fury + rawAmount * mul);
}

export function buildOnBasePad(
  run: CrusadeRunState,
  padId: number,
  kind: Exclude<BasePadKind, 'empty'>,
): boolean {
  if (run.phase !== 'playing') return false;
  const pad = run.basePads.find((p) => p.id === padId);
  if (!pad || pad.team !== 'player' || pad.kind !== 'empty') return false;
  const spec = getBasePadSpec(kind);
  if (run.hqTier < spec.requiredTier) {
    emitAudio(run, 'error');
    return false;
  }
  const scrapCost = getPadScrapCost(run, kind);
  if (run.scrap < scrapCost || run.fury < spec.furyCost) {
    emitAudio(run, 'error');
    return false;
  }
  run.scrap -= scrapCost;
  run.fury = Math.max(0, run.fury - spec.furyCost);
  pad.kind = kind;
  pad.maxHp = spec.maxHp;
  pad.hp = Math.round(spec.maxHp * 0.25);
  pad.buildTime = spec.buildTime;
  pad.buildProgress = 0.01;
  pad.attackCooldown = 0;
  run.maxWarbandPop = getEffectivePopCap(run);
  pushVfx(run, {
    kind: 'drop_pod',
    pos: pad.pos,
    radius: 1.8,
    text: `BUILD ${spec.shortName}`,
    color: '#facc15',
    duration: 0.7,
  });
  emitAudio(run, 'build_done');
  return true;
}

export function repairBasePad(run: CrusadeRunState, padId: number): boolean {
  if (run.phase !== 'playing') return false;
  const pad = run.basePads.find((p) => p.id === padId);
  if (!pad || pad.team !== 'player' || pad.kind === 'empty' || pad.buildProgress < 1) return false;
  if (pad.hp >= pad.maxHp) return false;
  const cost = 20;
  if (run.scrap < cost) {
    emitAudio(run, 'error');
    return false;
  }
  run.scrap -= cost;
  pad.hp = pad.maxHp;
  pushVfx(run, {
    kind: 'heal',
    pos: pad.pos,
    radius: 2.0,
    text: 'FIXED!',
    color: '#4ade80',
    duration: 0.7,
  });
  emitAudio(run, 'build_done');
  return true;
}

export function salvageBasePad(run: CrusadeRunState, padId: number): boolean {
  if (run.phase !== 'playing') return false;
  const pad = run.basePads.find((p) => p.id === padId);
  if (!pad || pad.team !== 'player' || pad.kind === 'empty') return false;
  const refund = Math.round(getPadScrapCost(run, pad.kind) * 0.5);
  run.scrap += refund;
  pad.kind = 'empty';
  pad.hp = 0;
  pad.maxHp = 0;
  pad.buildProgress = 0;
  run.trainQueue = run.trainQueue.filter((q) => q.padId !== pad.id);
  run.maxWarbandPop = getEffectivePopCap(run);
  pushVfx(run, {
    kind: 'float_text',
    pos: pad.pos,
    text: `+${refund}⚙`,
    color: '#facc15',
    duration: 0.8,
  });
  return true;
}

export function startHqTierUpgrade(run: CrusadeRunState): boolean {
  if (run.phase !== 'playing' || !run.hasHq || run.hqUpgradeTimer > 0) return false;
  if (run.hqTier >= 3) return false;
  const hq = getWarCampHq(run);
  if (!hq) return false;
  const nextTier = (run.hqTier + 1) as 2 | 3;
  const spec = getHqTierSpec(nextTier);
  if (run.scrap < spec.scrapCost || run.fury < spec.furyCost) {
    emitAudio(run, 'error');
    return false;
  }
  run.scrap -= spec.scrapCost;
  run.fury = Math.max(0, run.fury - spec.furyCost);
  run.hqUpgradeDuration = spec.duration;
  run.hqUpgradeTimer = spec.duration;
  pushVfx(run, {
    kind: 'waaagh',
    pos: hq.pos,
    radius: 3.6,
    text: `UPGRADING ${spec.name}`,
    color: '#fb923c',
    duration: 1.0,
  });
  emitAudio(run, 'build_done');
  return true;
}

export function startMekUpgrade(run: CrusadeRunState, id: MekUpgradeId): boolean {
  if (run.phase !== 'playing' || run.activeMekResearch !== null) return false;
  if (run.mekUpgrades.includes(id)) return false;
  if (!hasOperationalPad(run, 'mek_shop')) {
    emitAudio(run, 'error');
    return false;
  }
  const spec = getMekUpgradeSpec(id);
  if (run.hqTier < spec.requiredTier) {
    emitAudio(run, 'error');
    return false;
  }
  if (run.scrap < spec.scrapCost || run.fury < spec.furyCost) {
    emitAudio(run, 'error');
    return false;
  }
  run.scrap -= spec.scrapCost;
  run.fury = Math.max(0, run.fury - spec.furyCost);
  run.activeMekResearch = { id, remaining: spec.duration, duration: spec.duration };
  emitAudio(run, 'build_done');
  return true;
}

function applyMekUpgradeRetroactively(run: CrusadeRunState, id: MekUpgradeId): void {
  for (const u of run.units) {
    if (u.team !== 'player' || u.hp <= 0) continue;
    if (id === 'spiky_armor') {
      if (
        u.kind === 'choppa' ||
        u.kind === 'shoota' ||
        u.kind === 'burna' ||
        u.kind === 'meganob'
      ) {
        const bonus = Math.round(u.maxHp * 0.25);
        u.maxHp += bonus;
        u.hp += bonus;
      }
    } else if (id === 'moar_dakka') {
      if (
        u.kind === 'shoota' ||
        u.kind === 'burna' ||
        u.kind === 'buggy' ||
        u.kind === 'battlewagon' ||
        u.kind === 'grot_turret'
      ) {
        u.range += 1.2;
        u.maxAttackCooldown *= 0.78;
      }
    } else if (id === 'super_fuel' && !u.isStructure) {
      u.speed *= 1.2;
    }
  }
}

export function queueUnitTraining(run: CrusadeRunState, kind: TrainableUnitKind): boolean {
  if (run.phase !== 'playing') return false;
  if (run.trainQueue.length >= MAX_TRAIN_QUEUE) return false;

  const spec = getWarbandSpec(kind);
  const cost = getReinforceCost(run, kind);
  if (run.scrap < cost || run.fury < spec.furyCost) {
    emitAudio(run, 'error');
    return false;
  }
  run.maxWarbandPop = getEffectivePopCap(run);
  if (getWarbandPop(run) + spec.popCost > run.maxWarbandPop) {
    emitAudio(run, 'error');
    return false;
  }

  // Locate operational matching production pad (Boyz Hut or Mek-Shop)
  const matchingPads = run.basePads.filter(
    (p) => p.team === 'player' && p.kind === spec.requiredPad && p.buildProgress >= 1 && p.hp > 0,
  );

  // On no-HQ missions (M2 stealth raid), allow T1 drop-pod reinforcements directly at active drop point
  if (matchingPads.length === 0) {
    if (!run.hasHq && spec.requiredTier === 1) {
      run.scrap -= cost;
      const drop = getActiveDropPoint(run);
      const unit = makeWarbandUnit(run, kind, {
        x: clamp(drop.x + ((run.nextId % 3) - 1) * 1.1, 2, run.map.width - 2),
        y: clamp(drop.y, 2, run.map.height - 2),
      });
      run.units.push(unit);
      pushVfx(run, {
        kind: 'drop_pod',
        pos: drop,
        radius: 1.8,
        text: `+${spec.shortName}`,
        color: '#4ade80',
        duration: 0.7,
      });
      emitAudio(run, 'train_done');
      return true;
    }
    emitAudio(run, 'error');
    return false;
  }

  if (run.hqTier < spec.requiredTier) {
    emitAudio(run, 'error');
    return false;
  }

  // Pick the least-busy matching pad for parallel queues!
  const padLoads = new Map<number, number>();
  for (const p of matchingPads) padLoads.set(p.id, 0);
  for (const q of run.trainQueue) {
    if (padLoads.has(q.padId)) padLoads.set(q.padId, (padLoads.get(q.padId) ?? 0) + 1);
  }
  const chosenPad = [...matchingPads].sort(
    (a, b) => (padLoads.get(a.id) ?? 0) - (padLoads.get(b.id) ?? 0),
  )[0];
  if (!chosenPad) return false;

  const dur = Math.max(1.5, spec.trainTime);

  run.scrap -= cost;
  run.fury = Math.max(0, run.fury - spec.furyCost);
  run.trainQueue.push({
    id: run.nextId++,
    kind,
    padId: chosenPad.id,
    remaining: dur,
    duration: dur,
  });
  return true;
}

/** Compatibility alias for 1-tap reinforcement callers/tests. */
export function reinforceWarband(run: CrusadeRunState, kind: TrainableUnitKind): boolean {
  return queueUnitTraining(run, kind);
}

// =============================================================================
// Hybrid Squad Selection & RTS Orders (ALL / HERO / BOYZ / DAKKA / RIGS)
// =============================================================================

export function selectSquadGroup(run: CrusadeRunState, group: SquadGroupId): void {
  run.activeGroup = group;
  run.selectedUnitIds = run.units
    .filter((u) => {
      if (u.team !== 'player' || u.isStructure || u.hp <= 0) return false;
      if (group === 'all') return true;
      return getUnitSquadGroup(u) === group;
    })
    .map((u) => u.id);
}

export function selectUnitsInBox(run: CrusadeRunState, minPos: Vec2, maxPos: Vec2): number {
  const x0 = Math.min(minPos.x, maxPos.x);
  const x1 = Math.max(minPos.x, maxPos.x);
  const y0 = Math.min(minPos.y, maxPos.y);
  const y1 = Math.max(minPos.y, maxPos.y);
  const picked = run.units
    .filter(
      (u) =>
        u.team === 'player' &&
        !u.isStructure &&
        u.hp > 0 &&
        u.pos.x >= x0 &&
        u.pos.x <= x1 &&
        u.pos.y >= y0 &&
        u.pos.y <= y1,
    )
    .map((u) => u.id);
  if (picked.length > 0) {
    run.selectedUnitIds = picked;
    if (picked.length === 1) {
      const only = run.units.find((u) => u.id === picked[0]);
      run.activeGroup = only ? (only.isHero ? 'hero' : (getUnitSquadGroup(only) ?? 'all')) : 'all';
    } else {
      run.activeGroup = 'all';
    }
  }
  return picked.length;
}

export function selectSingleUnit(run: CrusadeRunState, unitId: number, additive = false): boolean {
  const target = run.units.find(
    (u) => u.id === unitId && u.team === 'player' && !u.isStructure && u.hp > 0,
  );
  if (!target) return false;
  if (additive) {
    const idx = run.selectedUnitIds.indexOf(target.id);
    if (idx >= 0 && run.selectedUnitIds.length > 1) {
      run.selectedUnitIds.splice(idx, 1);
    } else if (idx < 0) {
      run.selectedUnitIds.push(target.id);
    }
    run.activeGroup = 'all';
  } else {
    run.selectedUnitIds = [target.id];
    run.activeGroup = target.isHero ? 'hero' : (getUnitSquadGroup(target) ?? 'all');
  }
  return true;
}

function resolveSelectedUnits(run: CrusadeRunState): CrusadeUnit[] {
  const idSet = new Set(run.selectedUnitIds);
  let selected = run.units.filter(
    (u) => u.team === 'player' && !u.isStructure && u.hp > 0 && idSet.has(u.id),
  );
  if (selected.length === 0) {
    // Fallback to activeGroup (or Hero)
    selected = run.units.filter((u) => {
      if (u.team !== 'player' || u.isStructure || u.hp <= 0) return false;
      if (run.activeGroup === 'all') return true;
      return getUnitSquadGroup(u) === run.activeGroup;
    });
    if (selected.length === 0) {
      const h = getCrusadeHero(run);
      if (h) selected = [h];
    }
    run.selectedUnitIds = selected.map((u) => u.id);
  }
  return selected;
}

export function commandSelectionMove(run: CrusadeRunState, target: Vec2, attackMove = false): void {
  if (run.phase !== 'playing') return;
  const clamped = findNearestWalkable(run.map, {
    x: clamp(target.x, 1.5, run.map.width - 1.5),
    y: clamp(target.y, 1.5, run.map.height - 1.5),
  });
  const selected = resolveSelectedUnits(run);
  const cols = Math.max(1, Math.ceil(Math.sqrt(selected.length)));
  for (let i = 0; i < selected.length; i++) {
    const u = selected[i];
    if (!u) continue;
    const ox = selected.length > 1 ? ((i % cols) - (cols - 1) * 0.5) * 1.15 : 0;
    const oy =
      selected.length > 1
        ? (Math.floor(i / cols) - Math.floor((selected.length - 1) / cols) * 0.5) * 1.15
        : 0;
    const rawDest = {
      x: clamp(clamped.x + ox, 1.5, run.map.width - 1.5),
      y: clamp(clamped.y + oy, 1.5, run.map.height - 1.5),
    };
    const dest = u.isAir ? rawDest : findNearestWalkable(run.map, rawDest);
    u.orderHold = false;
    u.stationed = true;
    u.attackTargetId = null;
    u.cachedGoal = null;
    u.cachedWaypoint = null;
    if (attackMove) {
      u.attackMoveTarget = dest;
      u.moveTarget = null;
    } else {
      u.moveTarget = dest;
      u.attackMoveTarget = null;
    }
  }
  pushVfx(run, {
    kind: attackMove ? 'attack_order' : 'move_order',
    pos: clamped,
    radius: 1.15,
    color: attackMove ? '#ef4444' : '#4ade80',
    duration: 0.45,
  });
}

export function commandSelectionAttack(run: CrusadeRunState, enemyId: number): void {
  if (run.phase !== 'playing') return;
  const enemy = run.units.find((u) => u.id === enemyId && u.team === 'enemy' && u.hp > 0);
  if (!enemy) return;
  const selected = resolveSelectedUnits(run);
  for (const u of selected) {
    u.orderHold = false;
    u.stationed = true;
    u.attackTargetId = enemy.id;
    u.moveTarget = null;
    u.attackMoveTarget = null;
    u.cachedGoal = null;
    u.cachedWaypoint = null;
  }
  pushVfx(run, {
    kind: 'attack_order',
    pos: { ...enemy.pos },
    radius: Math.max(1.0, enemy.radius + 0.45),
    color: '#ef4444',
    duration: 0.5,
  });
}

export function setSelectionHold(run: CrusadeRunState): void {
  if (run.phase !== 'playing') return;
  const selected = resolveSelectedUnits(run);
  for (const u of selected) {
    u.orderHold = true;
    u.stationed = true;
    u.moveTarget = null;
    u.attackMoveTarget = null;
    u.attackTargetId = null;
  }
}

export function commandHeroMove(run: CrusadeRunState, target: Vec2): void {
  if (run.phase !== 'playing') return;
  const hero = getCrusadeHero(run);
  if (!hero) return;
  hero.orderHold = false;
  hero.stationed = true;
  hero.moveTarget = findNearestWalkable(run.map, {
    x: clamp(target.x, 1.5, run.map.width - 1.5),
    y: clamp(target.y, 1.5, run.map.height - 1.5),
  });
  hero.attackMoveTarget = null;
  hero.attackTargetId = null;
  hero.cachedGoal = null;
  hero.cachedWaypoint = null;
}

/**
 * Standard RTS Context Click / Tap:
 * - Click/tap enemy -> Focus-Attack
 * - Click/tap cage -> Attack-Move to smash cage
 * - Click/tap empty ground -> PURE MOVE (so you can always retreat, kite, dodge telegraphs & stealth!)
 */
export function commandHeroAttackOrMove(run: CrusadeRunState, target: Vec2): void {
  if (run.phase !== 'playing') return;
  const tappedEnemy = run.units
    .filter(
      (u) => u.team === 'enemy' && u.hp > 0 && dist(u.pos, target) <= Math.max(1.5, u.radius + 0.8),
    )
    .sort((a, b) => dist(a.pos, target) - dist(b.pos, target))[0];
  if (tappedEnemy) {
    commandSelectionAttack(run, tappedEnemy.id);
    return;
  }
  const tappedCage = run.cages.find((c) => !c.freed && dist(c.pos, target) <= 1.6);
  if (tappedCage) {
    commandSelectionMove(run, tappedCage.pos, true);
    return;
  }
  commandSelectionMove(run, target, false);
}

export function setWarbandBannerMode(run: CrusadeRunState, mode: BannerMode): void {
  run.bannerMode = mode;
  if (mode === 'hold') {
    const hero = getCrusadeHero(run);
    if (hero) run.rallyPos = { x: hero.pos.x, y: hero.pos.y };
    setSelectionHold(run);
  }
}

export function placeWarbandRally(run: CrusadeRunState, worldPos: Vec2): void {
  run.rallyPos = {
    x: clamp(worldPos.x, 2, run.map.width - 2),
    y: clamp(worldPos.y, 2, run.map.height - 2),
  };
  if (run.bannerMode === 'follow') {
    run.bannerMode = 'charge';
  }
  pushVfx(run, {
    kind: 'waaagh',
    pos: run.rallyPos,
    radius: 2.2,
    text: 'RALLY HERE!',
    color: '#facc15',
    duration: 0.7,
  });
}

// =============================================================================
// Combat, Armor Counters & Hero Abilities
// =============================================================================

function damageCage(run: CrusadeRunState, cage: CrusadeCage, dmg: number): void {
  if (cage.freed) return;
  cage.hp = Math.max(0, cage.hp - dmg);
  if (cage.hp === 0) {
    cage.freed = true;
    run.cagesFreed += 1;
    addFury(run, 15, cage.pos);
    for (let i = 0; i < cage.grantCount; i++) {
      const spawned = makeWarbandUnit(run, cage.grantKind, {
        x: clamp(cage.pos.x + (i - (cage.grantCount - 1) / 2) * 1.1, 2, run.map.width - 2),
        y: clamp(cage.pos.y + 0.9, 2, run.map.height - 2),
      });
      run.units.push(spawned);
    }
    pushVfx(run, {
      kind: 'explosion',
      pos: cage.pos,
      radius: 2.4,
      text: cage.label,
      color: '#4ade80',
      duration: 1.1,
    });
    emitAudio(run, 'capture');
    announceWarGod(run, pickWarGodLine('cageFreed', run.cagesFreed), 3.6);
  }
}

function dealDamage(
  run: CrusadeRunState,
  target: CrusadeUnit,
  rawDamage: number,
  attacker: CrusadeUnit | null,
  attackerKindOverride?: CrusadeUnit['kind'],
  opts?: { readonly ignoreArmor?: boolean; readonly attackerTeamOverride?: 'player' | 'enemy' },
): number {
  if (target.hp <= 0) return 0;
  const atkKind = attacker?.kind ?? attackerKindOverride;
  const dmg = computeCrusadeDamage(rawDamage, atkKind, target, opts);

  const absorbed = Math.min(target.shield, dmg);
  target.shield -= absorbed;
  const net = Math.max(0, dmg - absorbed);
  target.hp = Math.max(0, target.hp - net);
  target.hitFlash = 0.16;

  // Combat-only Waaagh! Fury gain (now works for BOTH melee AND ranged hits!)
  const atkTeam = attacker?.team ?? opts?.attackerTeamOverride;
  if (atkTeam === 'player') {
    addFury(run, Math.max(0.7, net * 0.065), attacker?.pos ?? target.pos);
  } else if (target.team === 'player') {
    addFury(run, Math.max(0.4, net * 0.03), target.pos);
  }

  // Notify Iron Directorate AI if one of its structures is raided!
  if (target.team === 'enemy' && target.isStructure) {
    notifyDirectorateUnderAttack(run, target.pos);
  }

  // Spiky Armor Mek-Upgrade melee thorn reflection!
  if (
    target.team === 'player' &&
    !target.isHero &&
    attacker &&
    attacker.team === 'enemy' &&
    dist(target.pos, attacker.pos) <= 2.8
  ) {
    const thornRatio = hasMekUpgrade(run, 'spiky_armor') ? 0.15 : 0;
    if (thornRatio > 0) {
      attacker.hp = Math.max(0, attacker.hp - Math.round(rawDamage * thornRatio));
      attacker.hitFlash = 0.12;
    }
  }

  if (target.hp === 0 && target.team === 'enemy') {
    onEnemyKilled(run, target);
  }
  return net;
}

function applyCrusadeRadialSplash(
  run: CrusadeRunState,
  attackerTeam: 'player' | 'enemy',
  origin: Vec2,
  radius: number,
  baseDamage: number,
  attacker: CrusadeUnit | null,
  attackerKind: CrusadeUnit['kind'],
  falloff = true,
): void {
  for (const u of run.units) {
    if (u.hp <= 0 || u.team === attackerTeam) continue;
    const d = dist(origin, u.pos);
    if (d > radius + u.radius) continue;
    let mult = 1.0;
    if (falloff) {
      if (d > radius * 0.7) mult = 0.25;
      else if (d > radius * 0.42) mult = 0.5;
    }
    dealDamage(run, u, Math.max(1, Math.round(baseDamage * mult)), attacker, attackerKind, {
      attackerTeamOverride: attackerTeam,
    });
  }
}

/** Authentic Hellion-style piercing straight-line flame jet for Burna Boyz! */
function applyCrusadeLineFlame(
  run: CrusadeRunState,
  attacker: CrusadeUnit,
  target: CrusadeUnit,
  baseDamage: number,
  length: number,
  halfWidth: number,
): void {
  const dx = target.pos.x - attacker.pos.x;
  const dy = target.pos.y - attacker.pos.y;
  const d = Math.max(1e-4, Math.hypot(dx, dy));
  const ex = attacker.pos.x + (dx / d) * length;
  const ey = attacker.pos.y + (dy / d) * length;

  for (const u of run.units) {
    if (u.hp <= 0 || u.team === attacker.team || u.isAir) continue;
    const perp = pointToSegmentDist(u.pos.x, u.pos.y, attacker.pos.x, attacker.pos.y, ex, ey);
    if (perp <= halfWidth + u.radius) {
      dealDamage(run, u, baseDamage, attacker);
    }
  }
  pushVfx(run, {
    kind: 'flame_line',
    pos: { ...attacker.pos },
    targetPos: { x: ex, y: ey },
    radius: halfWidth,
    color: '#fb923c',
    duration: 0.28,
  });
  emitAudio(run, 'burna');
}

function onEnemyKilled(run: CrusadeRunState, dead: CrusadeUnit): void {
  run.kills += 1;
  const baseScrap =
    dead.kind === 'void_maw'
      ? 140
      : dead.kind === 'fortress_hq' ||
          dead.kind === 'reactor_core' ||
          dead.kind === 'staging_base' ||
          dead.kind === 'coolant_spire'
        ? 85
        : dead.kind === 'infested_hut'
          ? 35
          : dead.kind === 'outpost_hq' ||
              dead.kind === 'siege_walker' ||
              dead.kind === 'bunker' ||
              dead.kind === 'void_nest'
            ? 36
            : dead.kind === 'sensor_turret' || dead.kind === 'shield_warden'
              ? 20
              : 12;

  const furyReward =
    dead.kind === 'coolant_spire'
      ? 25
      : dead.kind === 'infested_hut'
        ? 15
        : dead.isStructure
          ? 14
          : dead.kind === 'siege_walker' || dead.kind === 'void_maw' || dead.kind === 'scrap_train'
            ? 18
            : 6;
  addFury(run, furyReward, dead.pos);

  const scrapGain = Math.max(4, baseScrap);
  run.scrap += scrapGain;

  // Outbreak Infested Void-Hut pops 2 angry Void Broods on collapse!
  if (dead.kind === 'infested_hut') {
    for (let k = 0; k < 2; k++) {
      const b = makeEnemyUnit(
        run.nextId++,
        'void_brood',
        {
          x: clamp(dead.pos.x + (k === 0 ? -0.9 : 0.9), 2, run.map.width - 2),
          y: clamp(dead.pos.y + 0.7, 2, run.map.height - 2),
        },
        run.tier,
      );
      b.attackMoveTarget = { x: run.campPos.x, y: run.campPos.y };
      run.units.push(b);
    }
    pushVfx(run, {
      kind: 'float_text',
      pos: dead.pos,
      text: `+${scrapGain}⚙ HUT BURNED!`,
      color: '#fb923c',
      duration: 1.0,
    });
  }

  // Great Scrap-Train Heist: credit destroyed convoy & shower bonus Scrap/Fury!
  if (dead.kind === 'scrap_train' && run.convoySystem) {
    const conv = run.convoySystem.active.find((c) => c.unitId === dead.id && !c.destroyed);
    if (conv && !conv.escaped) {
      conv.destroyed = true;
      run.convoySystem.destroyedCount += 1;
      const bonusScrap = conv.scrapReward;
      run.scrap += bonusScrap;
      addFury(run, conv.furyReward, dead.pos);
      pushVfx(run, {
        kind: 'meteor',
        pos: dead.pos,
        radius: 3.4,
        text: `TRAIN LOOTED! +${bonusScrap}⚙`,
        color: '#facc15',
        duration: 1.25,
      });
      announceWarGod(
        run,
        `DERAILED!! ${conv.label} SMASHED (${run.convoySystem.destroyedCount}/${run.convoySystem.targetDestroyed}) — LOOT DA SCRAP!!`,
        4.2,
      );
    }
  }

  // Authentic SC2 Bunker pop-out: destroying a Directorate Bunker ejects 2 surviving Troopers!
  if (dead.kind === 'bunker') {
    for (let k = 0; k < 2; k++) {
      const pos = findNearestWalkable(run.map, {
        x: clamp(dead.pos.x + (k === 0 ? -0.9 : 0.9), 2, run.map.width - 2),
        y: clamp(dead.pos.y + 0.8, 2, run.map.height - 2),
      });
      const t = makeEnemyUnit(run.nextId++, 'tin_trooper', pos, run.tier);
      run.units.push(t);
    }
  }

  pushVfx(run, {
    kind: 'explosion',
    pos: dead.pos,
    radius: dead.isStructure || dead.kind === 'void_maw' ? 2.6 : 1.1,
    duration: 0.45,
  });
  emitAudio(run, 'explosion');
}

export function castHeroAbility(
  run: CrusadeRunState,
  slot: CrusadeSpellSlot,
  targetWorld?: Vec2,
): boolean {
  if (run.phase !== 'playing') return false;
  const hero = getCrusadeHero(run);
  if (!hero || hero.stunTimer > 0) return false;
  if (run.spellCooldowns[slot] > 0) return false;

  const spec = run.heroClass.abilities[slot];
  if (spec.furyCost > 0 && run.fury < spec.furyCost) {
    emitAudio(run, 'error');
    return false;
  }

  const rawTarget = targetWorld ?? {
    x: hero.pos.x + Math.cos(hero.heading) * Math.min(spec.range, 5),
    y: hero.pos.y + Math.sin(hero.heading) * Math.min(spec.range, 5),
  };
  const dx = rawTarget.x - hero.pos.x;
  const dy = rawTarget.y - hero.pos.y;
  const d = Math.hypot(dx, dy);
  const clampedDist = Math.min(d, spec.range);
  const target: Vec2 = {
    x: clamp(d > 0.01 ? hero.pos.x + (dx / d) * clampedDist : hero.pos.x, 1.5, run.map.width - 1.5),
    y: clamp(
      d > 0.01 ? hero.pos.y + (dy / d) * clampedDist : hero.pos.y,
      1.5,
      run.map.height - 1.5,
    ),
  };

  const cd = spec.cooldown;
  const kit = run.heroClass.kitId;
  hero.attackAnimTimer = 0.34;
  if (d > 0.05) {
    hero.heading = Math.atan2(dy, dx);
  }

  const spendFury = (): void => {
    if (spec.furyCost > 0) {
      run.fury = Math.max(0, run.fury - spec.furyCost);
    }
  };

  const triggerDashArc = (from: Vec2, to: Vec2, duration = 0.16): void => {
    hero.dashFrom = { x: from.x, y: from.y };
    hero.dashTo = { x: to.x, y: to.y };
    hero.dashDuration = duration;
    hero.dashTimer = duration;
    hero.cachedGoal = null;
    hero.cachedWaypoint = null;
  };

  // --- SLOT 4 (F): SC2-AUTHENTIC ULTIMATE / ORBITAL CALLDOWN ---
  if (slot === 4) {
    spendFury();
    const t3Boost = run.hqTier >= 3 ? 1.25 : 1.0;
    const isNuke = kit === 'kommando';
    const isApoc = kit === 'primal';
    const tKind =
      kit === 'mekboss'
        ? 'junk_heap'
        : kit === 'kommando' || kit === 'highlord'
          ? 'artillery'
          : 'rok_drop';
    const fuse = isNuke ? 4.5 : isApoc ? 1.4 : 2.2;
    const baseDmg = isNuke ? 520 : isApoc ? 320 : 250;
    run.telegraphs.push({
      id: run.nextId++,
      kind: tKind,
      team: 'player',
      pos: target,
      dir: 0,
      radius: spec.radius * (run.hqTier >= 3 ? 1.15 : 1),
      coneHalfAngle: Math.PI,
      timer: fuse,
      maxTimer: fuse,
      damage: Math.round(baseDmg * t3Boost),
      sourceId: hero.id,
    });
    emitAudio(run, 'waaagh');
    announceWarGod(
      run,
      isNuke
        ? 'NUCLEAR ROK-LAUNCH DETECTED!! CLEAR DA BLAST ZONE (4.5s)!!'
        : isApoc
          ? 'APOKALYPSE WAR-STORM!! KRUMP EVERYTHING IN SIGHT!!'
          : pickWarGodLine('calldown', run.nextId),
      3.4,
    );
    run.spellCooldowns[slot] = cd;
    return true;
  }

  // --- 1. WoL RAIDER KIT (Warboss Gorgutz: Cleave, Stim, Drop-Pod Boyz, Jump Slam) ---
  if (kit === 'raider') {
    if (slot === 0) {
      for (const e of run.units) {
        if (e.team === 'enemy' && e.hp > 0 && dist(hero.pos, e.pos) <= spec.radius) {
          dealDamage(run, e, 90, hero);
        }
      }
      for (const c of run.cages) {
        if (!c.freed && dist(hero.pos, c.pos) <= spec.radius + 0.5) {
          damageCage(run, c, 90);
        }
      }
      pushVfx(run, {
        kind: 'explosion',
        pos: hero.pos,
        radius: spec.radius,
        text: 'CHOPPA!!',
        color: '#fb923c',
        duration: 0.4,
      });
      emitAudio(run, 'choppa');
    } else if (slot === 1) {
      for (const a of run.units) {
        if (a.team === 'player' && a.hp > 0 && dist(hero.pos, a.pos) <= spec.radius) {
          a.buffTimer = Math.max(a.buffTimer, 6.0);
          a.shield = Math.max(a.shield, a.isHero ? 95 : 42);
        }
      }
      addFury(run, 10, hero.pos);
      pushVfx(run, {
        kind: 'waaagh',
        pos: hero.pos,
        radius: 5.5,
        text: 'WAAAGH! STIM!',
        color: '#facc15',
        duration: 0.9,
      });
      emitAudio(run, 'waaagh');
    } else if (slot === 2) {
      // WoL Drop-Pod Reinforcements (2 instant Choppa Boyz!)
      spendFury();
      const land = isWalkable(run.map, Math.floor(target.x), Math.floor(target.y))
        ? target
        : hero.pos;
      for (let k = 0; k < 2; k++) {
        const u = makeWarbandUnit(run, 'choppa', {
          x: clamp(land.x + (k === 0 ? -0.8 : 0.8), 2, run.map.width - 2),
          y: clamp(land.y, 2, run.map.height - 2),
        });
        u.attackMoveTarget = { x: land.x, y: land.y };
        run.units.push(u);
      }
      pushVfx(run, {
        kind: 'drop_pod',
        pos: land,
        radius: 2.5,
        text: 'DROP-POD BOYZ!',
        color: '#4ade80',
        duration: 0.9,
      });
      emitAudio(run, 'train_done');
    } else {
      const prev = { ...hero.pos };
      const land = findNearestWalkable(run.map, target);
      hero.pos.x = land.x;
      hero.pos.y = land.y;
      hero.moveTarget = null;
      triggerDashArc(prev, land, 0.18);
      for (const e of run.units) {
        if (e.team === 'enemy' && e.hp > 0 && dist(land, e.pos) <= spec.radius) {
          dealDamage(run, e, 75, hero);
          if (!e.isStructure) e.stunTimer = Math.max(e.stunTimer, 2.2);
        }
      }
      pushVfx(run, {
        kind: 'explosion',
        pos: land,
        radius: spec.radius,
        text: 'JUMP SLAM!!',
        color: '#f97316',
        duration: 0.55,
      });
      emitAudio(run, 'explosion');
    }
  } else if (kit === 'highlord') {
    // --- 2. LotV ALARAK + SPEAR OF ADUN KIT (Deadly Charge, Destruction Wave, Shield Overcharge, Warp-In) ---
    if (slot === 0) {
      // Deadly Charge: lunge straight onto target enemy or point!
      const prev = { ...hero.pos };
      const foe = run.units
        .filter((e) => e.team === 'enemy' && e.hp > 0 && dist(target, e.pos) <= 3.6)
        .sort((a, b) => dist(target, a.pos) - dist(target, b.pos))[0];
      const dest = foe
        ? {
            x: clamp(foe.pos.x - Math.cos(hero.heading) * 1.1, 2, run.map.width - 2),
            y: clamp(foe.pos.y - Math.sin(hero.heading) * 1.1, 2, run.map.height - 2),
          }
        : target;
      const land = findNearestWalkable(run.map, dest);
      hero.pos.x = land.x;
      hero.pos.y = land.y;
      hero.moveTarget = null;
      triggerDashArc(prev, land, 0.16);
      if (foe) {
        dealDamage(run, foe, 125, hero);
        if (!foe.isStructure) foe.stunTimer = Math.max(foe.stunTimer, 1.5);
      } else {
        for (const e of run.units) {
          if (e.team === 'enemy' && e.hp > 0 && dist(land, e.pos) <= spec.radius) {
            dealDamage(run, e, 90, hero);
          }
        }
      }
      pushVfx(run, {
        kind: 'explosion',
        pos: land,
        radius: spec.radius,
        text: 'DEADLY CHARGE!',
        color: '#ef4444',
        duration: 0.5,
      });
      emitAudio(run, 'choppa');
    } else if (slot === 1) {
      // Destruction Wave: massive knockback + stun to clear Shrines & Rak'Waaagh! clashes!
      for (const e of run.units) {
        if (e.team === 'enemy' && e.hp > 0 && dist(hero.pos, e.pos) <= spec.radius) {
          dealDamage(run, e, 65, hero);
          if (!e.isStructure && e.kind !== 'void_maw') {
            e.stunTimer = Math.max(e.stunTimer, 2.0);
            const ang = Math.atan2(e.pos.y - hero.pos.y, e.pos.x - hero.pos.x);
            for (let step = 3; step >= 1; step--) {
              const nx = clamp(e.pos.x + Math.cos(ang) * step, 2, run.map.width - 2);
              const ny = clamp(e.pos.y + Math.sin(ang) * step, 2, run.map.height - 2);
              if (isWalkable(run.map, Math.floor(nx), Math.floor(ny))) {
                e.pos.x = nx;
                e.pos.y = ny;
                break;
              }
            }
          }
        }
      }
      pushVfx(run, {
        kind: 'emp',
        pos: hero.pos,
        radius: spec.radius,
        text: 'KRUMP WAVE!!',
        color: '#f97316',
        duration: 0.55,
      });
      emitAudio(run, 'explosion');
    } else if (slot === 2) {
      // Spear of Adun Shield Overcharge!
      for (const a of run.units) {
        if (a.team === 'player' && a.hp > 0 && dist(hero.pos, a.pos) <= spec.radius) {
          a.shield = Math.max(a.shield, a.isHero ? 160 : 110);
          a.buffTimer = Math.max(a.buffTimer, 6.0);
        }
      }
      pushVfx(run, {
        kind: 'waaagh',
        pos: hero.pos,
        radius: 6.0,
        text: 'SHIELD OVERCHARGE!',
        color: '#38bdf8',
        duration: 0.9,
      });
      emitAudio(run, 'waaagh');
    } else {
      // Spear of Adun Warp-In Boyz (1 Choppa + 1 Shoota directly into the fight!)
      spendFury();
      const land = isWalkable(run.map, Math.floor(target.x), Math.floor(target.y))
        ? target
        : hero.pos;
      const kinds: readonly TrainableUnitKind[] = ['choppa', 'shoota'];
      for (let k = 0; k < kinds.length; k++) {
        const uk = kinds[k];
        if (!uk) continue;
        const u = makeWarbandUnit(run, uk, {
          x: clamp(land.x + (k === 0 ? -0.9 : 0.9), 2, run.map.width - 2),
          y: clamp(land.y, 2, run.map.height - 2),
        });
        u.attackMoveTarget = { x: land.x, y: land.y };
        run.units.push(u);
      }
      pushVfx(run, {
        kind: 'drop_pod',
        pos: land,
        radius: 2.6,
        text: 'WARP-IN BOYZ!',
        color: '#38bdf8',
        duration: 0.9,
      });
      emitAudio(run, 'train_done');
    }
  } else if (kit === 'kommando') {
    // --- 3. WoL TOSH / NOVA STEALTH KIT (Snipe, Domination, Mind-EMP, Shadow Roll) ---
    if (slot === 0) {
      const foe = run.units
        .filter((e) => e.team === 'enemy' && e.hp > 0 && dist(target, e.pos) <= 4.5)
        .sort((a, b) => dist(target, a.pos) - dist(target, b.pos))[0];
      const aim = foe ? foe.pos : target;
      if (foe) {
        const dmg = foe.kind === 'sensor_turret' ? 195 : 135;
        dealDamage(run, foe, dmg, hero, undefined, { ignoreArmor: true });
        pushVfx(run, {
          kind: 'float_text',
          pos: foe.pos,
          text: `SNIPED -${dmg}`,
          color: '#c084fc',
          duration: 0.8,
        });
      }
      run.projectiles.push({
        id: run.nextId++,
        team: 'player',
        kind: 'snipe',
        attackerId: hero.id,
        attackerKind: hero.kind,
        targetUnitId: foe?.id ?? null,
        from: { ...hero.pos },
        pos: { ...hero.pos },
        targetPos: { ...aim },
        speed: 44,
        damage: 0,
        splash: 0,
        color: '#c084fc',
        age: 0,
        maxAge: 0.25,
      });
      emitAudio(run, 'snipe');
    } else if (slot === 1) {
      const victim = run.units
        .filter(
          (e) =>
            e.team === 'enemy' &&
            e.hp > 0 &&
            !e.isStructure &&
            e.kind !== 'void_maw' &&
            e.kind !== 'scrap_train' &&
            dist(target, e.pos) <= 4.5,
        )
        .sort((a, b) => {
          const prio = (u: CrusadeUnit): number => (u.kind === 'siege_walker' ? -10 : 0);
          return prio(a) + dist(target, a.pos) - (prio(b) + dist(target, b.pos));
        })[0];
      if (!victim) {
        pushVfx(run, {
          kind: 'float_text',
          pos: target,
          text: 'NO TARGET TO LOOT!',
          color: '#f87171',
          duration: 0.7,
        });
        emitAudio(run, 'error');
        return false;
      }
      victim.team = 'player';
      victim.hp = victim.maxHp;
      victim.attackTargetId = null;
      victim.patrolA = null;
      victim.patrolB = null;
      pushVfx(run, {
        kind: 'waaagh',
        pos: victim.pos,
        radius: 2.6,
        text: 'LOOTED!!',
        color: '#c084fc',
        duration: 1.0,
      });
      emitAudio(run, 'capture');
      announceWarGod(run, pickWarGodLine('hijack', run.nextId), 3.4);
    } else if (slot === 2) {
      for (const e of run.units) {
        if (e.team === 'enemy' && e.hp > 0 && dist(target, e.pos) <= spec.radius) {
          dealDamage(run, e, 45, hero, undefined, { ignoreArmor: true });
          e.empDisabledTimer = Math.max(e.empDisabledTimer, 5.0);
          if (!e.isStructure) {
            e.stunTimer = Math.max(e.stunTimer, e.kind === 'void_maw' ? 1.4 : 3.5);
          }
        }
      }
      pushVfx(run, {
        kind: 'emp',
        pos: target,
        radius: spec.radius,
        text: 'MIND-EMP!',
        color: '#a855f7',
        duration: 0.8,
      });
      emitAudio(run, 'zap');
    } else {
      const prev = { ...hero.pos };
      const land = findNearestWalkable(run.map, target);
      hero.pos.x = land.x;
      hero.pos.y = land.y;
      hero.moveTarget = null;
      triggerDashArc(prev, land, 0.14);
      hero.cloakTimer = Math.max(hero.cloakTimer, 2.5);
      hero.cloaked = true;
      pushVfx(run, {
        kind: 'emp',
        pos: land,
        radius: 1.8,
        text: 'SHADOW ROLL!',
        color: '#c084fc',
        duration: 0.5,
      });
      emitAudio(run, 'snipe');
    }
  } else if (kit === 'mekboss') {
    // --- 4. WoL SWANN / LotV KARAX KIT (Anti-Armor Tesla Zap, Flaming Betty Turret, Repair Beam, Telly-Mine) ---
    if (slot === 0) {
      const targets = run.units
        .filter((e) => e.team === 'enemy' && e.hp > 0 && dist(target, e.pos) <= spec.radius + 1.5)
        .sort((a, b) => dist(target, a.pos) - dist(target, b.pos))
        .slice(0, 4);
      let prev = hero.pos;
      for (const t of targets) {
        const dmg = t.armorClass === 'armored' ? 105 : 74;
        dealDamage(run, t, dmg, hero, undefined, { ignoreArmor: true });
        t.empDisabledTimer = Math.max(t.empDisabledTimer, 2.5);
        pushVfx(run, { kind: 'lightning', pos: prev, targetPos: t.pos, duration: 0.35 });
        prev = t.pos;
      }
      if (targets.length === 0) {
        pushVfx(run, { kind: 'lightning', pos: hero.pos, targetPos: target, duration: 0.3 });
      }
      emitAudio(run, 'zap');
    } else if (slot === 1) {
      const pos = isWalkable(run.map, Math.floor(target.x), Math.floor(target.y))
        ? target
        : hero.pos;
      const turrets = run.units.filter((u) => u.kind === 'grot_turret' && u.hp > 0);
      if (turrets.length >= 2 && turrets[0]) {
        turrets[0].hp = 0;
      }
      run.units.push(makeGrotTurret(run, pos));
      pushVfx(run, {
        kind: 'drop_pod',
        pos,
        radius: 1.8,
        text: 'BETTY UP!',
        color: '#38bdf8',
        duration: 0.7,
      });
      emitAudio(run, 'build_done');
    } else if (slot === 2) {
      for (const a of run.units) {
        if (a.team === 'player' && a.hp > 0 && dist(hero.pos, a.pos) <= spec.radius) {
          a.hp = Math.min(a.maxHp, a.hp + 95);
          a.buffTimer = Math.max(a.buffTimer, 5.0);
        }
      }
      for (const p of run.basePads) {
        if (
          p.team === 'player' &&
          p.kind !== 'empty' &&
          p.hp > 0 &&
          dist(hero.pos, p.pos) <= spec.radius
        ) {
          p.hp = Math.min(p.maxHp, p.hp + 120);
        }
      }
      pushVfx(run, {
        kind: 'heal',
        pos: hero.pos,
        radius: 4.5,
        text: 'REPAIR BEAM!',
        color: '#4ade80',
        duration: 0.85,
      });
      emitAudio(run, 'build_done');
    } else {
      const oldPos = { ...hero.pos };
      const land = findNearestWalkable(run.map, target);
      hero.pos.x = land.x;
      hero.pos.y = land.y;
      hero.moveTarget = null;
      triggerDashArc(oldPos, land, 0.14);
      for (const e of run.units) {
        if (e.team === 'enemy' && e.hp > 0 && dist(oldPos, e.pos) <= spec.radius) {
          const mineDmg = e.armorClass === 'armored' ? 120 : 85;
          dealDamage(run, e, mineDmg, hero);
          if (!e.isStructure) e.stunTimer = Math.max(e.stunTimer, 2.0);
        }
      }
      pushVfx(run, {
        kind: 'explosion',
        pos: oldPos,
        radius: spec.radius,
        text: 'SQUIG-MINE!',
        color: '#fb923c',
        duration: 0.55,
      });
      emitAudio(run, 'explosion');
    }
  } else {
    // --- 5. HotS PRIMAL KERRIGAN KIT (Leaping Strike, Kinetic Blast, Mend, Psionic Shift) ---
    if (slot === 0) {
      // Leaping Strike: leap straight to target foe/point for high single-target burst!
      const prev = { ...hero.pos };
      const foe = run.units
        .filter((e) => e.team === 'enemy' && e.hp > 0 && dist(target, e.pos) <= 3.6)
        .sort((a, b) => dist(target, a.pos) - dist(target, b.pos))[0];
      const dest = foe
        ? {
            x: clamp(foe.pos.x - Math.cos(hero.heading) * 1.0, 2, run.map.width - 2),
            y: clamp(foe.pos.y - Math.sin(hero.heading) * 1.0, 2, run.map.height - 2),
          }
        : target;
      const land = findNearestWalkable(run.map, dest);
      hero.pos.x = land.x;
      hero.pos.y = land.y;
      hero.moveTarget = null;
      triggerDashArc(prev, land, 0.17);
      if (foe) {
        dealDamage(run, foe, 115, hero);
        if (!foe.isStructure) foe.stunTimer = Math.max(foe.stunTimer, 1.5);
      } else {
        for (const e of run.units) {
          if (e.team === 'enemy' && e.hp > 0 && dist(land, e.pos) <= spec.radius) {
            dealDamage(run, e, 85, hero);
          }
        }
      }
      pushVfx(run, {
        kind: 'explosion',
        pos: land,
        radius: spec.radius,
        text: 'LEAP KRUMP!',
        color: '#4ade80',
        duration: 0.5,
      });
      emitAudio(run, 'choppa');
    } else if (slot === 1) {
      // Kinetic Blast: long-range 145-dmg spike against Coolant Spires & Void-Maw!
      const foe = run.units
        .filter((e) => e.team === 'enemy' && e.hp > 0 && dist(target, e.pos) <= 4.2)
        .sort((a, b) => dist(target, a.pos) - dist(target, b.pos))[0];
      const aim = foe ? foe.pos : target;
      if (foe) {
        dealDamage(run, foe, 145, hero, undefined, { ignoreArmor: true });
        pushVfx(run, {
          kind: 'float_text',
          pos: foe.pos,
          text: 'KINETIC -145!',
          color: '#facc15',
          duration: 0.85,
        });
      }
      pushVfx(run, {
        kind: 'explosion',
        pos: aim,
        radius: spec.radius,
        text: 'KINETIC BLAST!',
        color: '#c084fc',
        duration: 0.45,
      });
      emitAudio(run, 'explosion');
    } else if (slot === 2) {
      // Mend: instant Hero + nearby army AoE heal!
      for (const a of run.units) {
        if (a.team === 'player' && a.hp > 0 && dist(hero.pos, a.pos) <= spec.radius) {
          a.hp = Math.min(a.maxHp, a.hp + (a.isHero ? 115 : 85));
          a.buffTimer = Math.max(a.buffTimer, 4.0);
        }
      }
      pushVfx(run, {
        kind: 'heal',
        pos: hero.pos,
        radius: 5.0,
        text: 'WAAAGH! MEND!',
        color: '#4ade80',
        duration: 0.85,
      });
      emitAudio(run, 'build_done');
    } else {
      // Psionic Shift: dash through foes dealing AoE trail damage!
      const startPos = { ...hero.pos };
      const land = findNearestWalkable(run.map, target);
      hero.pos.x = land.x;
      hero.pos.y = land.y;
      hero.moveTarget = null;
      triggerDashArc(startPos, land, 0.16);
      for (const e of run.units) {
        if (e.team === 'enemy' && e.hp > 0) {
          // Check proximity to dash line segment
          const segLen = Math.max(0.01, dist(startPos, land));
          const tProj = clamp(
            ((e.pos.x - startPos.x) * (land.x - startPos.x) +
              (e.pos.y - startPos.y) * (land.y - startPos.y)) /
              (segLen * segLen),
            0,
            1,
          );
          const closest = {
            x: startPos.x + (land.x - startPos.x) * tProj,
            y: startPos.y + (land.y - startPos.y) * tProj,
          };
          if (dist(e.pos, closest) <= spec.radius) {
            dealDamage(run, e, 55, hero);
          }
        }
      }
      pushVfx(run, {
        kind: 'lightning',
        pos: startPos,
        targetPos: land,
        duration: 0.45,
      });
      pushVfx(run, {
        kind: 'emp',
        pos: land,
        radius: spec.radius,
        text: 'PSI-CHARGE!',
        color: '#a855f7',
        duration: 0.5,
      });
      emitAudio(run, 'zap');
    }
  }

  run.spellCooldowns[slot] = cd;
  return true;
}

// =============================================================================
// Linear Campaign Transitions (Mission Complete / Mission Failed)
// =============================================================================

function finishMissionVictory(run: CrusadeRunState): void {
  markMissionCleared(run.missionIndex);
  run.phase = 'victory';
  emitAudio(run, 'tier_up');
  announceWarGod(
    run,
    run.missionIndex >= 9
      ? pickWarGodLine('victory', run.seed)
      : `MISSION ${run.missionIndex + 1}/10 COMPLETE!! ONWARD TO DA NEXT FIGHT!!`,
    6,
  );
}

function finishMissionDefeat(run: CrusadeRunState): void {
  run.deathRoast = pickWarGodLine('deathRoasts', run.seed + run.kills * 17);
  run.phase = 'defeat';
  emitAudio(run, 'explosion');
}

// =============================================================================
// Core Fixed-Timestep Simulation Step
// =============================================================================

function moveUnitToward(run: CrusadeRunState, u: CrusadeUnit, dest: Vec2, dt: number): void {
  if (u.speed <= 0) return;

  // Local Waaagh! Totem aura (+15% speed) + Waaagh! Horn buff (+40%)
  let spdMul = u.buffTimer > 0 ? 1.4 : 1;
  if (u.team === 'player') {
    const nearTotem = run.basePads.some(
      (p) =>
        p.team === 'player' &&
        p.kind === 'waaagh_totem' &&
        p.buildProgress >= 1 &&
        p.hp > 0 &&
        dist(p.pos, u.pos) <= 9.5,
    );
    if (nearTotem) spdMul *= 1.15;
  }
  const stepDist = u.speed * spdMul * dt;

  // True Air Flight: Recon Drones glide smoothly over cliffs & chasms!
  if (u.isAir) {
    const dx = dest.x - u.pos.x;
    const dy = dest.y - u.pos.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.08) return;
    const s = Math.min(d, stepDist);
    u.pos.x = clamp(u.pos.x + (dx / d) * s, 1.0, run.map.width - 1.0);
    u.pos.y = clamp(u.pos.y + (dy / d) * s, 1.0, run.map.height - 1.0);
    u.heading = Math.atan2(dy, dx);
    u.walkCycleDist += s;
    u.walkAnimTimer = 0.14;
    return;
  }

  // Cached per-unit full-map DDA/BFS waypoint (repath every 0.35s or when goal shifts)
  u.repathTimer = Math.max(0, (u.repathTimer ?? 0) - dt);
  const goalChanged = !u.cachedGoal || dist(u.cachedGoal, dest) > 1.0;
  const reachedCached = u.cachedWaypoint ? dist(u.pos, u.cachedWaypoint) <= 0.35 : true;
  if (goalChanged || reachedCached || u.repathTimer <= 0) {
    u.cachedWaypoint = findCrusadeWaypoint(run.map, u.pos, dest);
    u.cachedGoal = { x: dest.x, y: dest.y };
    u.repathTimer = 0.35;
  }
  const wp = u.cachedWaypoint;
  if (!wp) return;

  const dx = wp.x - u.pos.x;
  const dy = wp.y - u.pos.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.06) return;

  const oldX = u.pos.x;
  const oldY = u.pos.y;
  const movedOk = stepTowardCrusade(run.map, u.pos, wp, stepDist);
  const moved = Math.hypot(u.pos.x - oldX, u.pos.y - oldY);
  if (movedOk && moved > 0.001) {
    u.heading = Math.atan2(u.pos.y - oldY, u.pos.x - oldX);
    u.walkCycleDist += moved;
    u.walkAnimTimer = 0.14;
  } else {
    u.repathTimer = 0; // force fresh waypoint if obstructed
  }
}

function fireWeapon(run: CrusadeRunState, attacker: CrusadeUnit, target: CrusadeUnit): void {
  const dmg = Math.round(attacker.damage * (attacker.buffTimer > 0 ? 1.35 : 1));
  attacker.heading = Math.atan2(target.pos.y - attacker.pos.y, target.pos.x - attacker.pos.x);
  attacker.attackAnimTimer = 0.28;

  // 1. Melee attacks (Choppa, Mega-Nob, Warboss, Void Brood, Shield Warden w/ Shock-Baton!)
  if (attacker.range <= 2.2) {
    dealDamage(run, target, dmg, attacker);
    if (
      attacker.kind === 'shield_warden' &&
      attacker.shieldBashCd <= 0 &&
      !target.isStructure &&
      target.hp > 0
    ) {
      attacker.shieldBashCd = 5.5;
      target.stunTimer = Math.max(target.stunTimer, 0.85);
      pushVfx(run, {
        kind: 'emp',
        pos: { ...target.pos },
        radius: 1.1,
        text: 'ZAP!',
        color: '#38bdf8',
        duration: 0.45,
      });
    }
    pushVfx(run, {
      kind: 'scorch',
      pos: target.pos,
      radius: attacker.kind === 'meganob' || attacker.isHero ? 1.15 : 0.85,
      dir: attacker.heading,
      team: attacker.team,
      color: attacker.team === 'player' ? '#facc15' : '#ef4444',
      duration: 0.24,
    });
    emitAudio(run, 'choppa');
    return;
  }

  // 2. Authentic Hellion-style piercing straight-line flame jet for Burna Boyz!
  if (attacker.kind === 'burna') {
    applyCrusadeLineFlame(run, attacker, target, dmg, attacker.range + 0.8, 0.72);
    return;
  }

  let pKind: 'dakka' | 'snipe' | 'zap' | 'flame' | 'shell' | 'lobba' | 'acid' = 'dakka';
  let color = attacker.team === 'player' ? '#facc15' : '#f87171';
  let splash = 0;
  let falloff = false;
  if (attacker.kind === 'scrapmek') {
    pKind = 'zap';
    color = '#38bdf8';
    emitAudio(run, 'zap');
  } else if (attacker.kind === 'kommando') {
    pKind = 'snipe';
    color = '#c084fc';
    emitAudio(run, 'snipe');
  } else if (attacker.kind === 'battlewagon') {
    pKind = 'lobba';
    color = '#f97316';
    splash = 2.4;
    falloff = true;
    emitAudio(run, 'shell');
  } else if (attacker.kind === 'siege_walker' || attacker.kind === 'hijacked_walker') {
    pKind = 'shell';
    color = '#fb923c';
    splash = 2.0;
    falloff = true;
    emitAudio(run, 'shell');
  } else if (attacker.kind === 'void_maw') {
    pKind = 'acid';
    color = '#4ade80';
    splash = 1.8;
    falloff = true;
    emitAudio(run, 'burna');
  } else {
    emitAudio(run, 'dakka');
  }

  run.projectiles.push({
    id: run.nextId++,
    team: attacker.team,
    kind: pKind,
    attackerId: attacker.id,
    attackerKind: attacker.kind,
    targetUnitId: target.id,
    from: { ...attacker.pos },
    pos: { ...attacker.pos },
    targetPos: { ...target.pos },
    speed: pKind === 'shell' || pKind === 'lobba' ? 16 : 26,
    damage: dmg,
    splash,
    falloff,
    color,
    age: 0,
    maxAge: 1.4,
  });
}

function stepScrapNodes(run: CrusadeRunState, dt: number): void {
  let incomePerSec = 0;

  for (const n of run.scrapNodes) {
    let playerCount = 0;
    let enemyCount = 0;
    for (const u of run.units) {
      if (u.hp <= 0 || u.isStructure) continue;
      if (dist(u.pos, n.pos) <= n.radius) {
        if (u.team === 'player') playerCount++;
        else enemyCount++;
      }
    }

    if (playerCount > 0 && enemyCount === 0) {
      n.captureTeam = 'player';
      if (n.captureProgress < 1) {
        n.captureProgress = Math.min(1, n.captureProgress + (0.28 + playerCount * 0.06) * dt);
        if (n.captureProgress >= 1 && n.owner !== 'player') {
          n.owner = 'player';
          addFury(run, 12, n.pos);
          pushVfx(run, {
            kind: 'waaagh',
            pos: n.pos,
            radius: 3.0,
            text: `${n.name} (+${n.incomePerSec}⚙/s)`,
            color: '#4ade80',
            duration: 1.1,
          });
          emitAudio(run, 'capture');
          announceWarGod(run, pickWarGodLine('nodeCaptured', run.nextId), 3.4);
        }
      }
    } else if (enemyCount > 0 && playerCount === 0) {
      n.captureTeam = 'enemy';
      if (n.captureProgress > -1) {
        n.captureProgress = Math.max(-1, n.captureProgress - (0.24 + enemyCount * 0.05) * dt);
        if (n.captureProgress <= -1 && n.owner !== 'enemy') {
          n.owner = 'enemy';
          pushVfx(run, {
            kind: 'float_text',
            pos: n.pos,
            text: `${n.name} LOST!`,
            color: '#ef4444',
            duration: 1.0,
          });
        }
      }
    } else {
      n.captureTeam = null;
    }

    if (n.owner === 'player') {
      incomePerSec += n.incomePerSec;
    }
  }

  // Passive Scrap tick from captured nodes (+ tiny War-Camp trickle when HQ stands)
  const baseTrickle = run.hasHq && getWarCampHq(run) ? 1.5 : 0;
  run.scrapFrac += (incomePerSec + baseTrickle) * dt;
  if (run.scrapFrac >= 1) {
    const whole = Math.floor(run.scrapFrac);
    run.scrap += whole;
    run.scrapFrac -= whole;
  }
}

function stepBasePadsAndProduction(run: CrusadeRunState, dt: number): void {
  // 1. Base Pad construction progress + Scrap-Turret defense firing!
  for (const pad of run.basePads) {
    if (pad.team !== 'player' || pad.kind === 'empty') continue;

    if (pad.buildProgress < 1) {
      pad.buildProgress = Math.min(1, pad.buildProgress + dt / Math.max(0.5, pad.buildTime));
      pad.hp = Math.min(pad.maxHp, Math.round(pad.maxHp * (0.25 + 0.75 * pad.buildProgress)));
      if (pad.buildProgress >= 1) {
        pad.hp = pad.maxHp;
        run.maxWarbandPop = getEffectivePopCap(run);
        pushVfx(run, {
          kind: 'waaagh',
          pos: pad.pos,
          radius: 2.2,
          text: `${getBasePadSpec(pad.kind).shortName} READY!`,
          color: '#4ade80',
          duration: 0.8,
        });
        emitAudio(run, 'build_done');
      }
      continue;
    }

    if (pad.hp <= 0) {
      pad.kind = 'empty';
      pad.buildProgress = 0;
      pad.maxHp = 0;
      run.trainQueue = run.trainQueue.filter((q) => q.padId !== pad.id);
      run.maxWarbandPop = getEffectivePopCap(run);
      pushVfx(run, { kind: 'explosion', pos: pad.pos, radius: 2.2, duration: 0.45 });
      emitAudio(run, 'explosion');
      continue;
    }

    // Operational Scrap-Turret pad fires at nearby enemies!
    if (pad.kind === 'scrap_turret') {
      if (pad.attackCooldown > 0) pad.attackCooldown = Math.max(0, pad.attackCooldown - dt);
      if (pad.attackCooldown <= 0) {
        const range = 8.2 + (hasMekUpgrade(run, 'moar_dakka') ? 1.2 : 0);
        const target = run.units
          .filter((e) => e.team === 'enemy' && e.hp > 0 && dist(pad.pos, e.pos) <= range)
          .sort((a, b) => dist(pad.pos, a.pos) - dist(pad.pos, b.pos))[0];
        if (target) {
          pad.attackCooldown = hasMekUpgrade(run, 'moar_dakka') ? 0.52 : 0.68;
          run.projectiles.push({
            id: run.nextId++,
            team: 'player',
            kind: 'dakka',
            attackerId: null,
            attackerKind: 'grot_turret',
            targetUnitId: target.id,
            from: { ...pad.pos },
            pos: { ...pad.pos },
            targetPos: { ...target.pos },
            speed: 26,
            damage: 21,
            splash: 0,
            color: '#facc15',
            age: 0,
            maxAge: 1.0,
          });
          emitAudio(run, 'dakka');
        }
      }
    }
  }

  // 2. HQ Tier Upgrade Timer (T1 -> T2 -> T3)
  if (run.hqUpgradeTimer > 0) {
    run.hqUpgradeTimer = Math.max(0, run.hqUpgradeTimer - dt);
    if (run.hqUpgradeTimer === 0 && run.hqTier < 3) {
      run.hqTier = (run.hqTier + 1) as 2 | 3;
      run.hqUpgradeDuration = 0;
      const spec = getHqTierSpec(run.hqTier);
      pushVfx(run, {
        kind: 'waaagh',
        pos: run.campPos,
        radius: 5.0,
        text: `${spec.name} ONLINE!`,
        color: '#facc15',
        duration: 1.4,
      });
      emitAudio(run, 'tier_up');
      announceWarGod(run, pickWarGodLine('tierUp', run.hqTier), 4.0);
    }
  }

  // 3. Mek-Shop Tech Research Timer
  if (run.activeMekResearch) {
    run.activeMekResearch.remaining = Math.max(0, run.activeMekResearch.remaining - dt);
    if (run.activeMekResearch.remaining === 0) {
      const doneId = run.activeMekResearch.id;
      run.activeMekResearch = null;
      if (!run.mekUpgrades.includes(doneId)) {
        run.mekUpgrades.push(doneId);
        applyMekUpgradeRetroactively(run, doneId);
      }
      pushVfx(run, {
        kind: 'waaagh',
        pos: run.campPos,
        radius: 3.4,
        text: `${getMekUpgradeSpec(doneId).shortName} DONE!`,
        color: '#38bdf8',
        duration: 1.1,
      });
      emitAudio(run, 'tier_up');
    }
  }

  // 4. Parallel Unit Training Queues (1 active item per padId at a time!)
  const activePadIds = new Set<number>();
  const completed: number[] = [];
  for (let i = 0; i < run.trainQueue.length; i++) {
    const q = run.trainQueue[i];
    if (!q || activePadIds.has(q.padId)) continue;
    activePadIds.add(q.padId);
    q.remaining -= dt;
    if (q.remaining <= 0) {
      completed.push(i);
      const pad = run.basePads.find((p) => p.id === q.padId);
      const spawnOrigin = pad ? pad.pos : getActiveDropPoint(run);
      const unit = makeWarbandUnit(run, q.kind, {
        x: clamp(spawnOrigin.x + ((run.nextId % 3) - 1) * 1.0, 2, run.map.width - 2),
        y: clamp(spawnOrigin.y - 1.5, 2, run.map.height - 2),
      });
      // Auto-march newly trained unit toward Rally Flag!
      unit.attackMoveTarget = { x: run.rallyPos.x, y: run.rallyPos.y };
      run.units.push(unit);
      if (run.activeGroup === 'all' || getUnitSquadGroup(unit) === run.activeGroup) {
        run.selectedUnitIds.push(unit.id);
      }
      pushVfx(run, {
        kind: 'drop_pod',
        pos: unit.pos,
        radius: 1.4,
        text: `${getWarbandSpec(q.kind).shortName} READY`,
        color: '#4ade80',
        duration: 0.75,
      });
      emitAudio(run, 'train_done');
    }
  }
  for (let i = completed.length - 1; i >= 0; i--) {
    const idx = completed[i];
    if (idx !== undefined) run.trainQueue.splice(idx, 1);
  }
}

function stepVoidMawBoss(run: CrusadeRunState, boss: CrusadeUnit, dt: number): void {
  const target =
    getCrusadeHero(run) ?? run.units.find((u) => u.team === 'player' && !u.isStructure && u.hp > 0);
  if (!target) return;
  const distToTarget = dist(boss.pos, target.pos);
  if (distToTarget > 17) return;

  boss.bossAttackTimer -= dt;
  if (boss.bossAttackTimer > 0) return;

  const cycle = boss.bossCycle % 3;
  boss.bossCycle += 1;
  const angleToTarget = Math.atan2(target.pos.y - boss.pos.y, target.pos.x - boss.pos.x);
  boss.heading = angleToTarget;
  boss.attackAnimTimer = 0.55;

  if (cycle === 0) {
    run.telegraphs.push({
      id: run.nextId++,
      kind: 'boss_cone',
      team: 'enemy',
      pos: { ...boss.pos },
      dir: angleToTarget,
      radius: 8.5,
      coneHalfAngle: 0.48,
      timer: 1.55,
      maxTimer: 1.55,
      damage: Math.round(78 * (1 + run.tier * 0.15)),
      sourceId: boss.id,
    });
    boss.bossAttackTimer = 5.2;
  } else if (cycle === 1) {
    run.telegraphs.push({
      id: run.nextId++,
      kind: 'boss_burrow',
      team: 'enemy',
      pos: { ...target.pos },
      dir: 0,
      radius: 3.4,
      coneHalfAngle: Math.PI,
      timer: 1.65,
      maxTimer: 1.65,
      damage: Math.round(88 * (1 + run.tier * 0.15)),
      sourceId: boss.id,
    });
    boss.bossAttackTimer = 5.5;
  } else {
    run.telegraphs.push({
      id: run.nextId++,
      kind: 'boss_sweep',
      team: 'enemy',
      pos: { ...boss.pos },
      dir: angleToTarget,
      radius: 6.5,
      coneHalfAngle: 1.05,
      timer: 1.6,
      maxTimer: 1.6,
      damage: Math.round(72 * (1 + run.tier * 0.15)),
      sourceId: boss.id,
    });
    const broodAlive = run.units.filter((u) => u.kind === 'void_brood' && u.hp > 0).length;
    if (broodAlive < 5) {
      run.units.push(
        makeEnemyUnit(
          run.nextId++,
          'void_brood',
          { x: boss.pos.x - 2.2, y: boss.pos.y + 1.8 },
          run.tier,
        ),
        makeEnemyUnit(
          run.nextId++,
          'void_brood',
          { x: boss.pos.x + 2.2, y: boss.pos.y + 1.8 },
          run.tier,
        ),
      );
    }
    boss.bossAttackTimer = 5.6;
  }
}

function pickBestCombatTarget(
  attacker: CrusadeUnit,
  candidates: readonly CrusadeUnit[],
  maxRange: number,
): CrusadeUnit | undefined {
  let best: CrusadeUnit | undefined;
  let bestTier = 99;
  let bestDist = Infinity;
  for (const c of candidates) {
    const d = dist(attacker.pos, c.pos);
    if (d > maxRange + c.radius) continue;
    if (attacker.minRange > 0 && d < attacker.minRange) continue;
    // SC2 Threat Priority: active combat units & firing defenses (tier 0) before passive buildings (tier 1)
    const isThreat = !c.isStructure || (c.damage > 0 && c.range > 0 && c.empDisabledTimer <= 0);
    const tier = isThreat ? 0 : 1;
    if (tier < bestTier || (tier === bestTier && d < bestDist)) {
      best = c;
      bestTier = tier;
      bestDist = d;
    }
  }
  return best;
}

export function stepCrusade(run: CrusadeRunState, dt: number): void {
  if (run.phase !== 'playing') return;
  const clampedDt = Math.min(0.1, Math.max(0, dt));
  run.missionTime += clampedDt;
  run.totalTime += clampedDt;
  run.combatIdleTimer += clampedDt;

  // Gentle out-of-combat Waaagh! Fury decay after 8s idle
  if (run.combatIdleTimer > 8 && run.fury > 0) {
    run.fury = Math.max(0, run.fury - 1.2 * clampedDt);
  }

  if (run.warGodTimer > 0) {
    run.warGodTimer = Math.max(0, run.warGodTimer - clampedDt);
  }

  for (let i = 0; i < 5; i++) {
    run.spellCooldowns[i] = Math.max(0, (run.spellCooldowns[i] ?? 0) - clampedDt);
  }

  // 1. Hero War-Camp Reincarnation Timer (when HQ stands!)
  if (run.heroRezTimer > 0) {
    run.heroRezTimer = Math.max(0, run.heroRezTimer - clampedDt);
    if (run.heroRezTimer === 0 && getWarCampHq(run)) {
      const rezHero = makeHeroUnit(run, {
        x: run.campPos.x,
        y: Math.max(2, run.campPos.y - 2.8),
      });
      run.units.push(rezHero);
      run.selectedUnitIds.push(rezHero.id);
      pushVfx(run, {
        kind: 'drop_pod',
        pos: rezHero.pos,
        radius: 3.0,
        text: 'BOSS IS BACK!!',
        color: '#facc15',
        duration: 1.1,
      });
      emitAudio(run, 'rez');
      announceWarGod(run, pickWarGodLine('heroRezDone', run.nextId), 4.0);
    }
  }

  // 2. Scrap Nodes, Base Pads, HQ Tiers, Mek Upgrades, Unit Training Queues & Directorate AI
  stepScrapNodes(run, clampedDt);
  stepBasePadsAndProduction(run, clampedDt);
  stepDirectorateAi(run, clampedDt);

  // 3. Cloaking, Detectors & Timers
  const activeDetectors = run.units.filter(
    (u) => u.team === 'enemy' && u.hp > 0 && u.detectRadius > 0 && u.empDisabledTimer <= 0,
  );
  for (const u of run.units) {
    if (u.hp <= 0) continue;
    if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - clampedDt);
    if (u.attackAnimTimer > 0) u.attackAnimTimer = Math.max(0, u.attackAnimTimer - clampedDt);
    if (u.walkAnimTimer > 0) u.walkAnimTimer = Math.max(0, u.walkAnimTimer - clampedDt);
    if (u.stunTimer > 0) u.stunTimer = Math.max(0, u.stunTimer - clampedDt);
    if (u.buffTimer > 0) u.buffTimer = Math.max(0, u.buffTimer - clampedDt);
    if (u.empDisabledTimer > 0) u.empDisabledTimer = Math.max(0, u.empDisabledTimer - clampedDt);
    if (u.attackCooldown > 0) u.attackCooldown = Math.max(0, u.attackCooldown - clampedDt);
    if (u.shieldBashCd > 0) u.shieldBashCd = Math.max(0, u.shieldBashCd - clampedDt);
    if (u.dashTimer && u.dashTimer > 0) {
      u.dashTimer = Math.max(0, u.dashTimer - clampedDt);
      if (u.dashTimer === 0) {
        u.dashFrom = null;
        u.dashTo = null;
      }
    }
    if (u.lifeTimer !== null) {
      u.lifeTimer -= clampedDt;
      if (u.lifeTimer <= 0) {
        u.hp = 0;
        continue;
      }
    }
    if (u.team === 'player') {
      if (u.cloakTimer > 0) {
        u.cloakTimer = Math.max(0, u.cloakTimer - clampedDt);
      }
      const wantsCloak = (u.isHero && run.heroClass.permaCloak) || u.cloakTimer > 0;
      const spotted = activeDetectors.some((d) => dist(d.pos, u.pos) <= d.detectRadius);
      u.detected = spotted;
      u.cloaked = wantsCloak && !spotted;
    }
  }

  // 4. Auto-collect nearby Scrap Drops
  for (let i = run.scrapDrops.length - 1; i >= 0; i--) {
    const s = run.scrapDrops[i];
    if (!s) continue;
    s.age += clampedDt;
    const collector = run.units.find(
      (u) => u.team === 'player' && !u.isStructure && u.hp > 0 && dist(u.pos, s.pos) <= 2.6,
    );
    if (collector) {
      const amt = s.amount;
      run.scrap += amt;
      pushVfx(run, {
        kind: 'float_text',
        pos: s.pos,
        text: `+${amt}⚙`,
        color: '#facc15',
        duration: 0.7,
      });
      run.scrapDrops.splice(i, 1);
    }
  }

  // 5. Outpost Capture (unlocks Outpost Base Pads!)
  for (const o of run.outposts) {
    if (!o.captured) {
      const guardsAlive = run.units.some(
        (e) => e.team === 'enemy' && e.hp > 0 && dist(e.pos, o.pos) <= o.radius + 2.0,
      );
      const orcNear = run.units.some(
        (p) => p.team === 'player' && !p.isStructure && p.hp > 0 && dist(p.pos, o.pos) <= o.radius,
      );
      if (!guardsAlive && orcNear) {
        o.captured = true;
        run.outpostsCaptured += 1;
        run.scrap += 40;
        addFury(run, 18, o.pos);
        // Flip Outpost Base Pads to player control!
        for (const pad of run.basePads) {
          if (pad.ownerSiteId === o.id) pad.team = 'player';
        }
        pushVfx(run, {
          kind: 'waaagh',
          pos: o.pos,
          radius: 4.5,
          text: `${o.name} CAPTURED!`,
          color: '#4ade80',
          duration: 1.2,
        });
        emitAudio(run, 'capture');
        announceWarGod(run, pickWarGodLine('outpostCaptured', run.outpostsCaptured), 4.0);
      }
    }
  }

  // 6. Unit AI & Combat (Hero, Squad-Controlled Army, Structures, Directorate, Void-Maw)
  const hero = getCrusadeHero(run);
  const aliveEnemies = run.units.filter((e) => e.team === 'enemy' && e.hp > 0);
  const aliveVisiblePlayers = run.units.filter(
    (p) => p.team === 'player' && p.hp > 0 && !p.cloaked,
  );
  for (const u of run.units) {
    if (u.hp <= 0 || u.stunTimer > 0) continue;

    if (u.team === 'player') {
      if (u.isStructure) {
        const enemy = pickBestCombatTarget(u, aliveEnemies, u.range);
        if (enemy && u.attackCooldown <= 0) {
          fireWeapon(run, u, enemy);
          u.attackCooldown = u.maxAttackCooldown;
        }
        continue;
      }

      // Direct move order (non-attack-move) takes priority until arrived!
      // War-Buggies (fireWhileMoving) strafe and shoot without stopping!
      if (u.moveTarget) {
        if (dist(u.pos, u.moveTarget) <= 0.35) {
          u.moveTarget = null;
        } else {
          moveUnitToward(run, u, u.moveTarget, clampedDt);
          if (u.fireWhileMoving && u.attackCooldown <= 0) {
            const driveBy = pickBestCombatTarget(u, aliveEnemies, u.range);
            if (driveBy) {
              fireWeapon(run, u, driveBy);
              u.attackCooldown = u.maxAttackCooldown * (u.buffTimer > 0 ? 0.72 : 1);
            }
          }
          continue;
        }
      }

      // Explicit attack target
      let targetEnemy =
        u.attackTargetId !== null
          ? aliveEnemies.find((e) => e.id === u.attackTargetId && e.hp > 0)
          : undefined;
      if (!targetEnemy) u.attackTargetId = null;

      // Auto-acquire nearby enemies with SC2 threat priority & minRange respect
      if (!targetEnemy) {
        const scanRange = u.orderHold
          ? u.range + 0.6
          : u.attackMoveTarget
            ? Math.max(u.range + 3.0, 6.5)
            : Math.max(u.range + 2.2, 5.5);
        targetEnemy = pickBestCombatTarget(u, aliveEnemies, scanRange);
      }

      if (targetEnemy) {
        const dToTarget = dist(u.pos, targetEnemy.pos);
        if (u.minRange > 0 && dToTarget < u.minRange) {
          // Inside minimum-range deadzone: try shooting a valid outer target, otherwise hold/step back
          const altTarget = pickBestCombatTarget(u, aliveEnemies, u.range);
          if (altTarget && u.attackCooldown <= 0) {
            fireWeapon(run, u, altTarget);
            u.attackCooldown = u.maxAttackCooldown * (u.buffTimer > 0 ? 0.72 : 1);
          } else if (!u.orderHold) {
            const ang = Math.atan2(u.pos.y - targetEnemy.pos.y, u.pos.x - targetEnemy.pos.x);
            moveUnitToward(
              run,
              u,
              { x: u.pos.x + Math.cos(ang) * 2.0, y: u.pos.y + Math.sin(ang) * 2.0 },
              clampedDt,
            );
          }
          continue;
        }
        if (dToTarget <= u.range + targetEnemy.radius) {
          if (u.attackCooldown <= 0) {
            fireWeapon(run, u, targetEnemy);
            u.attackCooldown = u.maxAttackCooldown * (u.buffTimer > 0 ? 0.72 : 1);
          }
        } else if (!u.orderHold) {
          moveUnitToward(run, u, targetEnemy.pos, clampedDt);
          if (u.fireWhileMoving && u.attackCooldown <= 0) {
            const inRange = pickBestCombatTarget(u, aliveEnemies, u.range);
            if (inRange) {
              fireWeapon(run, u, inRange);
              u.attackCooldown = u.maxAttackCooldown * (u.buffTimer > 0 ? 0.72 : 1);
            }
          }
        }
        continue;
      }

      // Auto-smash nearby cages!
      const nearCage = run.cages.find(
        (c) =>
          !c.freed &&
          dist(u.pos, c.pos) <= (u.orderHold ? u.range + 0.8 : Math.max(2.6, u.range + 1.8)),
      );
      if (nearCage) {
        if (dist(u.pos, nearCage.pos) <= u.range + 0.9) {
          if (u.attackCooldown <= 0) {
            u.heading = Math.atan2(nearCage.pos.y - u.pos.y, nearCage.pos.x - u.pos.x);
            u.attackAnimTimer = 0.28;
            damageCage(run, nearCage, u.damage);
            u.attackCooldown = u.maxAttackCooldown;
          }
        } else if (!u.orderHold) {
          moveUnitToward(run, u, nearCage.pos, clampedDt);
        }
        continue;
      }

      // Follow Attack-Move destination or Warband Banner anchor (never pull stationed squads!)
      if (u.attackMoveTarget) {
        if (dist(u.pos, u.attackMoveTarget) <= 0.6) {
          u.attackMoveTarget = null;
        } else {
          moveUnitToward(run, u, u.attackMoveTarget, clampedDt);
        }
      } else if (!u.isHero && !u.orderHold && !u.stationed && run.bannerMode === 'follow' && hero) {
        if (dist(u.pos, hero.pos) > 3.2) {
          moveUnitToward(run, u, hero.pos, clampedDt);
        }
      } else if (!u.isHero && !u.orderHold && !u.stationed && run.bannerMode === 'charge') {
        if (dist(u.pos, run.rallyPos) > 2.4) {
          moveUnitToward(run, u, run.rallyPos, clampedDt);
        }
      }
    } else {
      // --- ENEMY AI UNIT ---
      if (u.empDisabledTimer > 0 && u.isStructure) continue;
      // P1 Cryo-Coolant Freeze locks ALL Directorate units & turrets solid!
      if (run.worldCycle?.kind === 'cryo_freeze' && run.worldCycle.phase === 'freeze') {
        continue;
      }
      if (u.kind === 'void_maw') {
        stepVoidMawBoss(run, u, clampedDt);
      }

      const aggroRange = u.isStructure ? u.range : Math.max(u.range + 3.2, 8.2);
      const target = pickBestCombatTarget(u, aliveVisiblePlayers, aggroRange);

      // Armored Scrap-Trains fire mounted turrets while rolling, NEVER leave their rail track!
      if (u.kind === 'scrap_train') {
        if (target && dist(u.pos, target.pos) <= u.range + target.radius && u.attackCooldown <= 0) {
          fireWeapon(run, u, target);
          u.attackCooldown = u.maxAttackCooldown;
        }
        continue;
      }

      if (target) {
        const dToTarget = dist(u.pos, target.pos);
        if (dToTarget <= u.range + target.radius && dToTarget >= u.minRange) {
          if (u.attackCooldown <= 0) {
            fireWeapon(run, u, target);
            u.attackCooldown = u.maxAttackCooldown;
          }
        } else if (!u.isStructure && dToTarget > u.range + target.radius) {
          moveUnitToward(run, u, target.pos, clampedDt);
        }
      } else if (!u.isStructure) {
        // Also attack enemy-spotted player Base Pads when raiding (respecting minRange)!
        const nearbyPad = run.basePads.find(
          (p) =>
            p.team === 'player' &&
            p.kind !== 'empty' &&
            p.hp > 0 &&
            dist(u.pos, p.pos) <= Math.max(u.range + 3, 7) &&
            (u.minRange <= 0 || dist(u.pos, p.pos) >= u.minRange),
        );
        if (nearbyPad) {
          if (dist(u.pos, nearbyPad.pos) <= u.range + 1.0) {
            if (u.attackCooldown <= 0) {
              u.attackAnimTimer = 0.28;
              u.heading = Math.atan2(nearbyPad.pos.y - u.pos.y, nearbyPad.pos.x - u.pos.x);
              nearbyPad.hp = Math.max(
                0,
                nearbyPad.hp - Math.round(u.damage * getArmorMultiplier(u.kind, 'structure')),
              );
              u.attackCooldown = u.maxAttackCooldown;
            }
          } else {
            moveUnitToward(run, u, nearbyPad.pos, clampedDt);
          }
        } else if (u.attackMoveTarget) {
          if (dist(u.pos, u.attackMoveTarget) <= 1.2) {
            u.attackMoveTarget = null;
          } else {
            moveUnitToward(run, u, u.attackMoveTarget, clampedDt);
          }
        } else if (u.patrolA && u.patrolB) {
          const dest = u.patrolForward ? u.patrolB : u.patrolA;
          if (dist(u.pos, dest) <= 0.6) u.patrolForward = !u.patrolForward;
          else moveUnitToward(run, u, dest, clampedDt);
        }
      }
    }
  }

  // 7. Soft Unit Separation + Solid Structure / Base-Pad Collision Push-Out
  const mobiles = run.units.filter((u) => !u.isStructure && u.kind !== 'scrap_train' && u.hp > 0);
  for (let i = 0; i < mobiles.length; i++) {
    const a = mobiles[i];
    if (!a) continue;
    for (let j = i + 1; j < mobiles.length; j++) {
      const b = mobiles[j];
      if (!b || a.isAir !== b.isAir) continue;
      const minD = (a.radius + b.radius) * 0.88;
      const dx = b.pos.x - a.pos.x;
      const dy = b.pos.y - a.pos.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.001 && d < minD) {
        const push = (minD - d) * 0.35;
        const ux = dx / d;
        const uy = dy / d;
        const ax = a.pos.x - ux * push;
        const ay = a.pos.y - uy * push;
        const bx = b.pos.x + ux * push;
        const by = b.pos.y + uy * push;
        if (a.isAir || isWalkable(run.map, Math.floor(ax), Math.floor(ay))) {
          a.pos.x = clamp(ax, 1.2, run.map.width - 1.2);
          a.pos.y = clamp(ay, 1.2, run.map.height - 1.2);
        }
        if (b.isAir || isWalkable(run.map, Math.floor(bx), Math.floor(by))) {
          b.pos.x = clamp(bx, 1.2, run.map.width - 1.2);
          b.pos.y = clamp(by, 1.2, run.map.height - 1.2);
        }
      }
    }
  }

  // Push mobile ground units cleanly outside solid structures & constructed Base Pads!
  const solidStructures = run.units.filter((u) => u.isStructure && u.hp > 0);
  const builtPads = run.basePads.filter((pad) => pad.kind !== 'empty' && pad.hp > 0);
  for (const m of mobiles) {
    if (m.isAir) continue;
    for (const s of solidStructures) {
      const minD = m.radius + s.radius * 0.86;
      const dx = m.pos.x - s.pos.x;
      const dy = m.pos.y - s.pos.y;
      const d = Math.hypot(dx, dy);
      if (d < minD) {
        const ux = d > 0.001 ? dx / d : 0;
        const uy = d > 0.001 ? dy / d : 1;
        const nx = clamp(s.pos.x + ux * minD, 1.2, run.map.width - 1.2);
        const ny = clamp(s.pos.y + uy * minD, 1.2, run.map.height - 1.2);
        if (isWalkable(run.map, Math.floor(nx), Math.floor(ny))) {
          m.pos.x = nx;
          m.pos.y = ny;
        }
      }
    }
    for (const pad of builtPads) {
      const minD = m.radius + 0.95;
      const dx = m.pos.x - pad.pos.x;
      const dy = m.pos.y - pad.pos.y;
      const d = Math.hypot(dx, dy);
      if (d < minD) {
        const ux = d > 0.001 ? dx / d : 0;
        const uy = d > 0.001 ? dy / d : 1;
        const nx = clamp(pad.pos.x + ux * minD, 1.2, run.map.width - 1.2);
        const ny = clamp(pad.pos.y + uy * minD, 1.2, run.map.height - 1.2);
        if (isWalkable(run.map, Math.floor(nx), Math.floor(ny))) {
          m.pos.x = nx;
          m.pos.y = ny;
        }
      }
    }
  }

  // 8. Target-Tracking Projectiles & Splash Falloff (with Attacker Fury Attribution!)
  for (let i = run.projectiles.length - 1; i >= 0; i--) {
    const p = run.projectiles[i];
    if (!p) continue;
    p.age += clampedDt;
    if (p.targetUnitId !== null) {
      const tracked = run.units.find((u) => u.id === p.targetUnitId && u.hp > 0);
      if (tracked) {
        p.targetPos.x = tracked.pos.x;
        p.targetPos.y = tracked.pos.y;
      }
    }
    const dx = p.targetPos.x - p.pos.x;
    const dy = p.targetPos.y - p.pos.y;
    const d = Math.hypot(dx, dy);
    const step = p.speed * clampedDt;
    if (d <= step + 0.25 || p.age >= p.maxAge) {
      if (p.damage > 0) {
        const attacker =
          p.attackerId !== null ? (run.units.find((u) => u.id === p.attackerId) ?? null) : null;
        if (p.splash > 0) {
          applyCrusadeRadialSplash(
            run,
            p.team,
            p.targetPos,
            p.splash,
            p.damage,
            attacker,
            p.attackerKind,
            Boolean(p.falloff),
          );
          pushVfx(run, { kind: 'explosion', pos: p.targetPos, radius: p.splash, duration: 0.35 });
        } else {
          let hitTarget =
            p.targetUnitId !== null
              ? run.units.find((u) => u.id === p.targetUnitId && u.hp > 0 && u.team !== p.team)
              : undefined;
          if (!hitTarget) {
            hitTarget = run.units
              .filter(
                (u) => u.hp > 0 && u.team !== p.team && dist(u.pos, p.targetPos) <= 0.95 + u.radius,
              )
              .sort((a, b) => dist(a.pos, p.targetPos) - dist(b.pos, p.targetPos))[0];
          }
          if (hitTarget) {
            dealDamage(run, hitTarget, p.damage, attacker, p.attackerKind, {
              attackerTeamOverride: p.team,
            });
          }
          pushVfx(run, {
            kind: 'scorch',
            pos: p.targetPos,
            radius: 0.65,
            team: p.team,
            color: p.color,
            duration: 0.2,
          });
        }
      }
      run.projectiles.splice(i, 1);
    } else {
      p.pos.x += (dx / d) * step;
      p.pos.y += (dy / d) * step;
    }
  }

  // 9. Telegraphs (War-God Calldowns & Void-Maw Boss AoEs!)
  for (let i = run.telegraphs.length - 1; i >= 0; i--) {
    const t = run.telegraphs[i];
    if (!t) continue;
    t.timer -= clampedDt;
    if (t.timer <= 0) {
      const src = run.units.find((u) => u.id === t.sourceId) ?? null;
      for (const u of run.units) {
        if (u.hp <= 0 || u.team === t.team) continue;
        const d = dist(t.pos, u.pos);
        if (d > t.radius + u.radius) continue;
        if (t.coneHalfAngle < Math.PI - 0.05) {
          const ang = Math.atan2(u.pos.y - t.pos.y, u.pos.x - t.pos.x);
          let diff = ang - t.dir;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) > t.coneHalfAngle) continue;
        }
        const structBonus =
          t.kind === 'artillery' && run.heroClass.kitId === 'kommando' && u.isStructure ? 200 : 0;
        dealDamage(run, u, t.damage + structBonus, src, undefined, {
          ignoreArmor: t.team === 'player',
          attackerTeamOverride: t.team,
        });
      }
      if (t.team === 'player') {
        for (const c of run.cages) {
          if (!c.freed && dist(t.pos, c.pos) <= t.radius + 0.8) {
            damageCage(run, c, t.damage);
          }
        }
        if (t.kind === 'junk_heap') {
          run.scrap += 50;
          pushVfx(run, {
            kind: 'float_text',
            pos: t.pos,
            text: '+50⚙ JUNK WINDFALL!',
            color: '#facc15',
            duration: 1.0,
          });
        }
        // Primal Apocalypse stuns enemies hit!
        if (t.kind === 'rok_drop' && run.heroClass.kitId === 'primal') {
          for (const e of run.units) {
            if (
              e.team === 'enemy' &&
              e.hp > 0 &&
              !e.isStructure &&
              dist(t.pos, e.pos) <= t.radius
            ) {
              e.stunTimer = Math.max(e.stunTimer, e.kind === 'void_maw' ? 1.2 : 2.5);
            }
          }
        }
      }
      pushVfx(run, {
        kind: t.team === 'player' ? 'meteor' : 'explosion',
        pos: t.pos,
        radius: t.radius,
        text: t.team === 'player' ? 'KABOOM!!' : undefined,
        color: t.team === 'player' ? '#facc15' : '#4ade80',
        duration: 0.75,
      });
      emitAudio(run, 'explosion');
      run.telegraphs.splice(i, 1);
    }
  }

  // 10. Age VFX & Clean up dead units
  for (let i = run.vfx.length - 1; i >= 0; i--) {
    const v = run.vfx[i];
    if (!v) continue;
    v.age += clampedDt;
    if (v.age >= v.duration) run.vfx.splice(i, 1);
  }
  run.units = run.units.filter((u) => u.hp > 0);
  const aliveIdSet = new Set(run.units.map((u) => u.id));
  run.selectedUnitIds = run.selectedUnitIds.filter((id) => aliveIdSet.has(id));

  // 10b. Step Reusable SC2 Mission Primitives (P1 World Cycle, P2 Convoy, P3 Shrines & Duel!)
  stepWorldCycle(run, clampedDt);
  stepConvoySystem(run, clampedDt);
  if (run.phase !== 'playing') return;
  stepLockShrines(run, clampedDt);
  stepDuelTugOfWar(run, clampedDt);

  // 11. Update Fog of War Vision Grid!
  updateFogGrid(run, 0);

  // 12. Check Hero Death / War-Camp Rez vs. HQ Loss & Mission Win Conditions!
  const heroAlive = Boolean(getCrusadeHero(run));
  const hqAlive = Boolean(getWarCampHq(run));

  if (run.hasHq) {
    if (!hqAlive) {
      finishMissionDefeat(run);
      return;
    }
    if (!heroAlive && run.heroRezTimer <= 0) {
      run.heroRezTimer = HERO_REZ_SECONDS;
      const scrapPenalty = Math.min(run.scrap, 40);
      run.scrap -= scrapPenalty;
      run.fury = Math.floor(run.fury * 0.5);
      emitAudio(run, 'explosion');
      announceWarGod(run, pickWarGodLine('heroRezStart', run.nextId), 4.5);
    }
  } else if (!heroAlive) {
    // Mission 2 stealth raid has NO HQ -> Hero death ends the Crusade!
    finishMissionDefeat(run);
    return;
  }

  // Mission-Specific Win Conditions (M01..M10 Linear Campaign)
  if (run.winCondition === 'destroy_citadel') {
    const citadelAlive = run.units.some((u) => u.kind === 'fortress_hq' && u.hp > 0);
    if (!citadelAlive) finishMissionVictory(run);
  } else if (run.winCondition === 'destroy_reactors') {
    const reactorsLeft = run.units.filter((u) => u.kind === 'reactor_core' && u.hp > 0).length;
    run.objectiveText = `No HQ (keep Hero alive!) — Destroy Gilded Reactors (${3 - reactorsLeft}/3)`;
    if (reactorsLeft === 0) finishMissionVictory(run);
  } else if (run.winCondition === 'destroy_staging_bases') {
    const basesLeft = run.units.filter((u) => u.kind === 'staging_base' && u.hp > 0).length;
    run.objectiveText = `Defend War-Camp & crush Artillery Staging Bases (${2 - basesLeft}/2)`;
    if (basesLeft === 0) finishMissionVictory(run);
  } else if (run.winCondition === 'kill_void_maw') {
    const bossAlive = run.units.some((u) => u.kind === 'void_maw' && u.hp > 0);
    if (!bossAlive) finishMissionVictory(run);
  } else if (run.winCondition === 'hold_shrines') {
    const owned = run.lockShrines.filter((s) => s.owner === 'player').length;
    const total = run.lockShrines.length;
    if (owned >= total && total > 0) {
      const rem = Math.max(0, 10 - run.lockHoldTimer).toFixed(1);
      run.objectiveText = `ALL ${total}/${total} SHRINES LOCKED!! HOLD FOR ${rem}s!`;
      if (run.lockHoldTimer >= 10) finishMissionVictory(run);
    } else {
      run.objectiveText = `Capture & hold all 3 Celestial Shrines simultaneously (${owned}/${total})`;
    }
  } else if (run.winCondition === 'derail_trains' && run.convoySystem) {
    const cs = run.convoySystem;
    run.objectiveText = `Scrap-Trains Looted ${cs.destroyedCount}/${cs.targetDestroyed} · Escaped ${cs.escapedCount}/${cs.maxEscaped}`;
    if (cs.destroyedCount >= cs.targetDestroyed) {
      finishMissionVictory(run);
    } else if (cs.escapedCount >= cs.maxEscaped) {
      finishMissionDefeat(run);
    }
  } else if (run.winCondition === 'burn_huts' && run.worldCycle) {
    const hutsLeft = run.units.filter((u) => u.kind === 'infested_hut' && u.hp > 0).length;
    const tag =
      run.worldCycle.phase === 'night'
        ? `NIGHT ${run.worldCycle.cycleCount} (${Math.ceil(run.worldCycle.phaseTimer)}s)`
        : `DAY ${run.worldCycle.cycleCount + 1} (${Math.ceil(run.worldCycle.phaseTimer)}s)`;
    run.objectiveText = `${tag} — Burn Infested Void-Huts (${12 - hutsLeft}/12)`;
    if (hutsLeft === 0) finishMissionVictory(run);
  } else if (run.winCondition === 'destroy_spires' && run.worldCycle) {
    const spiresLeft = run.units.filter((u) => u.kind === 'coolant_spire' && u.hp > 0).length;
    const tag =
      run.worldCycle.phase === 'freeze'
        ? `CRYO-FREEZE! FOES FROZEN (${Math.ceil(run.worldCycle.phaseTimer)}s)`
        : `Next Freeze: ${Math.ceil(run.worldCycle.phaseTimer)}s`;
    run.objectiveText = `${tag} — Smash Cryo-Coolant Spires (${3 - spiresLeft}/3)`;
    if (spiresLeft === 0) finishMissionVictory(run);
  } else if (run.winCondition === 'push_duel' && run.duel) {
    const pct = Math.round(run.duel.progress * 100);
    run.objectiveText = `DUEL ${pct}% (ORCS +${run.duel.playerPower} vs FOES -${run.duel.enemyPower}) — Shove Rival to SE Pit!`;
    if (run.duel.progress >= 1) {
      finishMissionVictory(run);
    } else if (run.duel.progress <= 0) {
      finishMissionDefeat(run);
    }
  }
}

// =============================================================================
// Reusable SC2-Port Mission Primitive Steppers (P1, P2, P3)
// =============================================================================

function stepWorldCycle(run: CrusadeRunState, dt: number): void {
  const wc = run.worldCycle;
  if (!wc) return;
  wc.phaseTimer -= dt;

  if (wc.kind === 'day_night') {
    if (wc.phaseTimer <= 0) {
      if (wc.phase === 'day') {
        wc.phase = 'night';
        wc.cycleCount += 1;
        wc.phaseTimer = wc.activeDuration;
        wc.spawnTickTimer = 2.0;
        emitAudio(run, 'waaagh');
        announceWarGod(
          run,
          `NIGHT ${wc.cycleCount} FALLS!! VOID-SQUIGS SWARMIN' DA CHOKES — HOLD DA LINE!!`,
          4.5,
        );
        // Night 2 shatters the SW Backdoor Barricade (classic WoL Outbreak twist!)
        if (wc.cycleCount >= 2 && !wc.barricadeBroken && wc.barricadeRect) {
          wc.barricadeBroken = true;
          const r = wc.barricadeRect;
          fillRect(run.map, r.x, r.y, r.w, r.h, 'road');
          pushVfx(run, {
            kind: 'explosion',
            pos: { x: r.x + r.w * 0.5, y: r.y + r.h * 0.5 },
            radius: 3.0,
            text: 'SW WALL BREACHED!!',
            color: '#ef4444',
            duration: 1.4,
          });
          emitAudio(run, 'explosion');
          announceWarGod(
            run,
            'DA SW BACKDOOR BARRICADE JUST BLEW OPEN!! PLUG THAT THIRD CHOKE!!',
            5.0,
          );
        }
      } else {
        wc.phase = 'day';
        wc.phaseTimer = wc.calmDuration;
        emitAudio(run, 'tier_up');
        announceWarGod(run, 'DAYLIGHT!! GET OUT THERE AN’ TORCH DEM INFESTED HUTS!!', 4.2);
      }
    }

    if (wc.phase === 'night') {
      wc.spawnTickTimer -= dt;
      if (wc.spawnTickTimer <= 0) {
        wc.spawnTickTimer = Math.max(5.5, 8.2 - wc.cycleCount * 0.8);
        const huts = run.units.filter((u) => u.kind === 'infested_hut' && u.hp > 0);
        const mobileBroods = run.units.filter(
          (u) => u.team === 'enemy' && !u.isStructure && u.hp > 0,
        ).length;
        if (huts.length > 0 && mobileBroods < 14 + run.tier * 2) {
          const spawnFrom = Math.min(3, huts.length);
          const offset = Math.floor(run.missionTime * 3) % huts.length;
          for (let i = 0; i < spawnFrom; i++) {
            const hut = huts[(offset + i * 3) % huts.length];
            if (!hut) continue;
            const kind = wc.cycleCount >= 2 && i === 0 ? 'shield_warden' : 'void_brood';
            const mob = makeEnemyUnit(
              run.nextId++,
              kind,
              {
                x: clamp(hut.pos.x + (hut.pos.x < 27 ? 1.5 : -1.5), 2, run.map.width - 2),
                y: clamp(hut.pos.y + (hut.pos.y < 22 ? 1.5 : -1.5), 2, run.map.height - 2),
              },
              run.tier,
            );
            mob.attackMoveTarget = { x: run.campPos.x, y: run.campPos.y };
            run.units.push(mob);
          }
        }
      }
    }
  } else if (wc.kind === 'cryo_freeze') {
    if (wc.phaseTimer <= 0) {
      if (wc.phase === 'clear') {
        wc.phase = 'freeze';
        wc.cycleCount += 1;
        wc.phaseTimer = wc.activeDuration;
        emitAudio(run, 'tier_up');
        announceWarGod(
          run,
          'CRYO FLASH-FREEZE!! TIN-CANS FROZEN SOLID — SMASH DA COOLANT SPIRES NOW!!',
          4.5,
        );
      } else {
        wc.phase = 'clear';
        wc.phaseTimer = wc.calmDuration;
        emitAudio(run, 'waaagh');
        announceWarGod(run, 'FOUNDRY THAWED!! DIRECTORATE GUNZ BACK ONLINE — WATCH OUT!!', 4.0);
      }
    }
  }
}

function stepConvoySystem(run: CrusadeRunState, dt: number): void {
  const cs = run.convoySystem;
  if (!cs) return;

  // 1. Spawn scheduled Scrap-Trains along their W->E rail tracks
  while (cs.nextScheduleIdx < cs.schedule.length) {
    const sched = cs.schedule[cs.nextScheduleIdx];
    if (!sched || run.missionTime < sched.spawnTime) break;
    cs.nextScheduleIdx += 1;

    const track = cs.tracks[sched.trackIndex] ?? cs.tracks[0];
    const startPos = track?.[0];
    if (!track || !startPos) continue;
    const hpScale = 1 + run.tier * 0.16;

    const trainUnit = makeEnemyUnit(run.nextId++, 'scrap_train', startPos, run.tier);
    trainUnit.maxHp = Math.round(sched.hp * hpScale);
    trainUnit.hp = trainUnit.maxHp;
    trainUnit.speed = sched.speed;
    trainUnit.heading = 0;
    run.units.push(trainUnit);

    cs.active.push({
      id: run.nextId++,
      unitId: trainUnit.id,
      label: sched.label,
      trackIndex: sched.trackIndex,
      express: sched.express,
      waypoints: track,
      waypointIdx: 1,
      speed: sched.speed,
      scrapReward: sched.scrapReward,
      furyReward: sched.furyReward,
      escaped: false,
      destroyed: false,
    });

    // Spawn rail escorts alongside train
    const endPos = track[track.length - 1] ?? startPos;
    for (let i = 0; i < sched.escorts.length; i++) {
      const ek = sched.escorts[i];
      if (!ek) continue;
      const esc = makeEnemyUnit(
        run.nextId++,
        ek,
        {
          x: clamp(startPos.x + 1.5 + (i % 2) * 1.2, 2, run.map.width - 2),
          y: clamp(startPos.y + (i % 2 === 0 ? -1.4 : 1.4), 2, run.map.height - 2),
        },
        run.tier,
      );
      esc.attackMoveTarget = { x: endPos.x, y: endPos.y };
      run.units.push(esc);
    }

    // Trackside bunker escalation (Train #2) & roaming Kill-Squad (Train #3)!
    if (sched.trackBunkerPos) {
      const b = makeEnemyUnit(run.nextId++, 'bunker', sched.trackBunkerPos, run.tier);
      run.units.push(b);
      pushVfx(run, {
        kind: 'drop_pod',
        pos: sched.trackBunkerPos,
        radius: 2.2,
        text: 'RAIL BUNKER!',
        color: '#ef4444',
        duration: 1.1,
      });
    }
    if (sched.spawnsKillSquad) {
      for (let i = 0; i < 3; i++) {
        const k = makeEnemyUnit(
          run.nextId++,
          i < 2 ? 'shield_warden' : 'tin_trooper',
          { x: 6 + i * 1.2, y: 21 },
          run.tier,
        );
        k.attackMoveTarget = { x: run.campPos.x, y: run.campPos.y };
        run.units.push(k);
      }
    }

    emitAudio(run, 'waaagh');
    announceWarGod(
      run,
      `${sched.label} ENTERIN' DA ${sched.trackIndex === 0 ? 'NORTH' : 'SOUTH'} TRACK!! INTERCEPT IT!!`,
      4.5,
    );
  }

  // 2. Advance every active Scrap-Train strictly along its rail waypoints
  for (const conv of cs.active) {
    if (conv.destroyed || conv.escaped) continue;
    const u = run.units.find((unit) => unit.id === conv.unitId && unit.hp > 0);
    if (!u) {
      conv.destroyed = true;
      continue;
    }
    const wp = conv.waypoints[conv.waypointIdx];
    if (!wp) {
      conv.escaped = true;
      u.hp = 0;
      cs.escapedCount += 1;
      emitAudio(run, 'error');
      announceWarGod(
        run,
        `${conv.label} ESCAPED!! (${cs.escapedCount}/${cs.maxEscaped} MAX!) STEP ON DA GAS!!`,
        4.5,
      );
      continue;
    }
    const dx = wp.x - u.pos.x;
    const dy = wp.y - u.pos.y;
    const d = Math.hypot(dx, dy);
    const step = conv.speed * dt;
    u.heading = Math.atan2(dy, dx);
    u.walkAnimTimer = 0.2;
    u.walkCycleDist += step;
    if (d <= step + 0.1) {
      u.pos.x = wp.x;
      u.pos.y = wp.y;
      conv.waypointIdx += 1;
    } else {
      u.pos.x += (dx / d) * step;
      u.pos.y += (dy / d) * step;
    }
  }
}

function stepLockShrines(run: CrusadeRunState, dt: number): void {
  if (run.lockShrines.length === 0) return;

  for (const s of run.lockShrines) {
    let pCount = 0;
    let eCount = 0;
    for (const u of run.units) {
      if (u.hp <= 0 || u.isStructure) continue;
      if (dist(u.pos, s.pos) <= s.radius) {
        if (u.team === 'player') pCount += u.isHero ? 2 : 1;
        else eCount += 1;
      }
    }

    const prevOwner = s.owner;
    if (pCount > eCount) {
      s.captureProgress = clamp(
        s.captureProgress + (dt / 6.0) * Math.min(2, pCount - eCount),
        -1,
        1,
      );
      if (s.captureProgress >= 1) s.owner = 'player';
      else if (s.captureProgress > -0.2 && s.owner === 'enemy') s.owner = 'neutral';
    } else if (eCount > pCount) {
      s.captureProgress = clamp(
        s.captureProgress - (dt / 6.0) * Math.min(2, eCount - pCount),
        -1,
        1,
      );
      if (s.captureProgress <= -1) s.owner = 'enemy';
      else if (s.captureProgress < 0.2 && s.owner === 'player') s.owner = 'neutral';
    }

    if (s.owner === 'player') {
      run.scrapFrac += s.incomePerSec * dt;
      if (prevOwner !== 'player') {
        addFury(run, 20, s.pos);
        emitAudio(run, 'capture');
        pushVfx(run, {
          kind: 'waaagh',
          pos: s.pos,
          radius: 4.0,
          text: `${s.name} LOCKED!`,
          color: '#4ade80',
          duration: 1.2,
        });
        announceWarGod(run, `${s.name} LOCKED!! HOLD ALL 3 SHRINES AT ONCE!!`, 4.0);
        notifyDirectorateUnderAttack(run, s.pos);
      }
    } else if (prevOwner === 'player') {
      emitAudio(run, 'error');
      announceWarGod(run, `DA TIN-CANS RETOOK ${s.name}!! GET BACK THERE AN' KRUMP 'EM!!`, 4.0);
    }
  }

  const allPlayer = run.lockShrines.every((s) => s.owner === 'player');
  if (allPlayer) {
    run.lockHoldTimer += dt;
  } else {
    run.lockHoldTimer = Math.max(0, run.lockHoldTimer - dt * 1.5);
  }
}

function stepDuelTugOfWar(run: CrusadeRunState, dt: number): void {
  const duel = run.duel;
  if (!duel) return;

  const duelPos: Vec2 = {
    x: duel.startPos.x + (duel.endPos.x - duel.startPos.x) * duel.progress,
    y: duel.startPos.y + (duel.endPos.y - duel.startPos.y) * duel.progress,
  };

  let pPower = 0;
  let ePower = 0;
  for (const u of run.units) {
    if (u.hp <= 0 || u.isStructure) continue;
    if (dist(u.pos, duelPos) <= duel.pushRadius) {
      if (u.team === 'player') {
        pPower += u.isHero ? 3 : u.kind === 'meganob' || u.kind === 'battlewagon' ? 2 : 1;
      } else {
        ePower += u.kind === 'siege_walker' || u.kind === 'shield_warden' ? 2 : 1;
      }
    }
  }
  duel.playerPower = pPower;
  duel.enemyPower = ePower;

  const net = pPower - ePower;
  if (net !== 0) {
    // Net +6 Orcs pushes ~0.05/s (crossing the whole trench cleanly once cleared!)
    duel.progress = clamp(duel.progress + net * 0.0082 * dt, 0, 1);
  }

  // Checkpoint counter-waves at 56% and 78% push!
  if (duel.progress >= 0.56 && !duel.checkpoint33Fired) {
    duel.checkpoint33Fired = true;
    for (let i = 0; i < 3; i++) {
      const kind = i === 0 ? 'shield_warden' : 'tin_trooper';
      const u = makeEnemyUnit(run.nextId++, kind, { x: 43, y: 18 + i * 1.3 }, run.tier);
      u.attackMoveTarget = { ...duelPos };
      run.units.push(u);
    }
    announceWarGod(run, "HE'S SLIPPIN'!! DIRECTORATE FLANKERS CHARGIN' DA DUEL!!", 4.2);
  }
  if (duel.progress >= 0.78 && !duel.checkpoint66Fired) {
    duel.checkpoint66Fired = true;
    const kinds = ['siege_walker', 'shield_warden', 'shield_warden'] as const;
    for (let i = 0; i < kinds.length; i++) {
      const k = kinds[i];
      if (!k) continue;
      const u = makeEnemyUnit(run.nextId++, k, { x: 43, y: 29 + i * 1.2 }, run.tier);
      u.attackMoveTarget = { ...duelPos };
      run.units.push(u);
    }
    announceWarGod(run, "ONE LAST SHOVE!! WATCH OUT FER DA BOSS'S SIEGE WALKERS!!", 4.5);
  }

  // Periodic trench contest wave if player stalls passively
  duel.waveTimer -= dt;
  if (duel.waveTimer <= 0) {
    duel.waveTimer = Math.max(20, 28 - run.tier * 2);
    const aliveEnemies = run.units.filter(
      (u) => u.team === 'enemy' && !u.isStructure && u.hp > 0,
    ).length;
    if (aliveEnemies < 14) {
      for (let i = 0; i < 2; i++) {
        const u = makeEnemyUnit(run.nextId++, 'tin_trooper', { x: 42, y: 26 + i * 1.5 }, run.tier);
        u.attackMoveTarget = { ...duelPos };
        run.units.push(u);
      }
    }
  }
}
