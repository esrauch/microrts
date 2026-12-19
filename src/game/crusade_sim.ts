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
  CRUSADE_ACTS,
  fillRect,
  getArmorMultiplier,
  getBasePadSpec,
  getHeroClassSpec,
  getHqTierSpec,
  getMekUpgradeSpec,
  getMissionActIndex,
  getWarbandSpec,
  isWalkable,
  makeEnemyUnit,
  pickWarGodLine,
  WAR_GOD_BLESSINGS,
} from './crusade_content';
import { createFogGrid, updateFogGrid } from './crusade_fog';
import {
  clearCrusadeCheckpoint,
  getActiveFavorLevel,
  getAltarRerolls,
  getBaseWarbandPopCap,
  getGlorySalvageRatio,
  getStartingScrap,
  rollHeroCandidates,
  saveCrusadeCheckpoint,
  saveCrusadeMeta,
} from './crusade_meta';
import type {
  BannerMode,
  BasePadKind,
  BlessingId,
  CrusadeAudioEvent,
  CrusadeCage,
  CrusadeMap,
  CrusadeMetaState,
  CrusadeMissionIndex,
  CrusadePos,
  CrusadeRunState,
  CrusadeSaveCheckpoint,
  CrusadeSpellSlot,
  CrusadeUnit,
  CrusadeVfxEvent,
  MekUpgradeId,
  SquadGroupId,
  TrainableUnitKind,
} from './crusade_types';
import { createRng } from './rng';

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

export function hasBlessing(run: CrusadeRunState, id: BlessingId): boolean {
  return run.blessings.includes(id);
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

export function getEffectivePopCap(run: CrusadeRunState, meta: CrusadeMetaState): number {
  const base = getBaseWarbandPopCap(meta);
  const perTotem = hasBlessing(run, 'double_warband') ? 8 : 6;
  let totemBonus = 0;
  for (const p of run.basePads) {
    if (p.team === 'player' && p.kind === 'waaagh_totem' && p.buildProgress >= 1 && p.hp > 0) {
      totemBonus += perTotem;
    }
  }
  const blessingFlat = hasBlessing(run, 'double_warband') ? 3 : 0;
  return base + totemBonus + blessingFlat;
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

export function getPadScrapCost(run: CrusadeRunState, kind: Exclude<BasePadKind, 'empty'>): number {
  const spec = getBasePadSpec(kind);
  const mul = run.heroCandidate?.quirk.padCostMul ?? 1;
  return Math.max(20, Math.round(spec.scrapCost * mul));
}

export function getReinforceCost(run: CrusadeRunState, kind: TrainableUnitKind): number {
  const spec = getWarbandSpec(kind);
  return hasBlessing(run, 'double_warband')
    ? Math.max(15, Math.round(spec.scrapCost * 0.85))
    : spec.scrapCost;
}

export function hasOperationalPad(run: CrusadeRunState, kind: 'boyz_hut' | 'mek_shop'): boolean {
  return run.basePads.some(
    (p) => p.team === 'player' && p.kind === kind && p.buildProgress >= 1 && p.hp > 0,
  );
}

// =============================================================================
// Bounded Grid Line-of-Sight & Waypoint Pathfinding (Zero Unbounded Loops)
// =============================================================================

function hasClearSight(map: CrusadeMap, from: Vec2, to: Vec2): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const steps = Math.min(64, Math.ceil(Math.hypot(dx, dy) * 2.5));
  if (steps <= 0) return true;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const tx = Math.floor(from.x + dx * t);
    const ty = Math.floor(from.y + dy * t);
    if (!isWalkable(map, tx, ty)) return false;
  }
  return true;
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

function findCrusadeWaypoint(map: CrusadeMap, from: Vec2, to: Vec2): Vec2 {
  if (hasClearSight(map, from, to)) return to;
  const sx = clamp(Math.floor(from.x), 0, map.width - 1);
  const sy = clamp(Math.floor(from.y), 0, map.height - 1);
  let gx = clamp(Math.floor(to.x), 0, map.width - 1);
  let gy = clamp(Math.floor(to.y), 0, map.height - 1);

  if (!isWalkable(map, gx, gy)) {
    // Nudge to nearest walkable neighbor around cliff/structure
    let found = false;
    for (let r = 1; r <= 3 && !found; r++) {
      for (const [dx, dy] of BFS_DIRS) {
        if (isWalkable(map, gx + dx * r, gy + dy * r)) {
          gx += dx * r;
          gy += dy * r;
          found = true;
          break;
        }
      }
    }
    if (!found) return to;
  }

  const startIdx = sy * map.width + sx;
  const goalIdx = gy * map.width + gx;
  if (startIdx === goalIdx) return to;

  const total = map.width * map.height;
  const parent = new Int32Array(total);
  parent.fill(-1);
  parent[startIdx] = startIdx;

  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  queue[tail++] = startIdx;

  let reached = false;
  const maxExpand = Math.min(total, 900);
  for (let iter = 0; iter < maxExpand && head < tail; iter++) {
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

  if (!reached) return to;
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

// =============================================================================
// Unit Factories
// =============================================================================

function makeHeroUnit(run: CrusadeRunState, pos: Vec2): CrusadeUnit {
  const spec = run.heroClass;
  const q = run.heroCandidate?.quirk;
  const maxHp = Math.round(spec.maxHp * (q?.hpMul ?? 1));
  const speed = spec.speed * (q?.speedMul ?? 1) * (hasMekUpgrade(run, 'super_fuel') ? 1.2 : 1);
  return {
    id: run.nextId++,
    team: 'player',
    kind: spec.id,
    isHero: true,
    isStructure: false,
    armorClass: 'armored',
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
    attackTargetId: null,
    patrolA: null,
    patrolB: null,
    patrolForward: true,
    bossCycle: 0,
    bossAttackTimer: 0,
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
    armorClass: 'structure',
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
    attackTargetId: null,
    patrolA: null,
    patrolB: null,
    patrolForward: true,
    bossCycle: 0,
    bossAttackTimer: 0,
    hitFlash: 0,
    attackAnimTimer: 0,
    walkAnimTimer: 0,
    walkCycleDist: 0,
    label: 'ORC WAR-CAMP HQ',
  };
}

function makeWarbandUnit(run: CrusadeRunState, kind: TrainableUnitKind, pos: Vec2): CrusadeUnit {
  const s = getWarbandSpec(kind);
  const speedMul =
    (run.heroCandidate?.quirk.speedMul ?? 1) * (hasMekUpgrade(run, 'super_fuel') ? 1.2 : 1);
  const isInfantry =
    kind === 'choppa' || kind === 'shoota' || kind === 'burna' || kind === 'meganob';
  const hpMul =
    (hasBlessing(run, 'spiky_plates') ? 1.25 : 1) *
    (isInfantry && hasMekUpgrade(run, 'spiky_armor') ? 1.25 : 1);
  const isRanged =
    kind === 'shoota' || kind === 'burna' || kind === 'buggy' || kind === 'battlewagon';
  const dakkaBlessing = hasBlessing(run, 'moar_dakka') && (kind === 'shoota' || kind === 'buggy');
  const dakkaMek = hasMekUpgrade(run, 'moar_dakka') && isRanged;
  const maxHp = Math.round(s.maxHp * hpMul);
  const cdMul = (dakkaBlessing ? 0.72 : 1) * (dakkaMek ? 0.78 : 1);
  return {
    id: run.nextId++,
    team: 'player',
    kind,
    isHero: false,
    isStructure: false,
    armorClass: s.armorClass,
    sightRadius: s.sightRadius,
    popCost: s.popCost,
    pos: { x: pos.x, y: pos.y },
    heading: -Math.PI / 2,
    hp: maxHp,
    maxHp,
    shield: 0,
    radius: s.radius,
    speed: s.speed * speedMul,
    range: s.range + (dakkaBlessing ? 1.8 : 0) + (dakkaMek ? 1.2 : 0),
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
    attackTargetId: null,
    patrolA: null,
    patrolB: null,
    patrolForward: true,
    bossCycle: 0,
    bossAttackTimer: 0,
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
    armorClass: 'structure',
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
    attackTargetId: null,
    patrolA: null,
    patrolB: null,
    patrolForward: true,
    bossCycle: 0,
    bossAttackTimer: 0,
    hitFlash: 0,
    attackAnimTimer: 0,
    walkAnimTimer: 0,
    walkCycleDist: 0,
    label: 'GROT TURRET',
  };
}

// =============================================================================
// Run Lifecycle: Draft -> Playing (M1..M5) -> Intermission -> Victory / Defeat
// =============================================================================

export function createCrusadeRun(meta: CrusadeMetaState, seedOverride?: number): CrusadeRunState {
  const seed = (seedOverride ?? (Date.now() ^ ((meta.totalRuns + 1) * 2654435761)) >>> 0) || 1337;
  const candidates = rollHeroCandidates(meta, seed ^ 0x4b1d);
  const firstClass = getHeroClassSpec(candidates[0]?.classId ?? 'megaboss');
  const idRef = { nextId: 1 };
  const bp = buildCrusadeMission(0, meta.selectedTier, seed, idRef);

  return {
    seed,
    tier: meta.selectedTier,
    phase: 'draft',
    actIndex: 0,
    missionIndex: 0,
    selectedStartMission: 0,
    selectedNextMission: 1,
    missionId: bp.id,
    missionTitle: bp.title,
    missionSubtitle: bp.subtitle,
    biome: bp.biome,
    hasHq: bp.hasHq,

    candidates,
    rerollsLeft: getAltarRerolls(meta),
    heroCandidate: null,
    heroClass: firstClass,
    spellCooldowns: [0, 0, 0, 0, 0],
    heroRezTimer: 0,

    blessings: [],
    intermissionOffer: [],

    gloryPot: 0,
    bankedGlory: 0,
    scrap: getStartingScrap(meta),
    scrapFrac: 0,
    fury: 0,
    maxFury: MAX_FURY,
    combatIdleTimer: 0,
    maxWarbandPop: getBaseWarbandPopCap(meta),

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
    ai: createDirectorateAiState(0, bp.aiEnabled, meta.selectedTier),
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

export function resumeCrusadeFromCheckpoint(
  meta: CrusadeMetaState,
  snap: CrusadeSaveCheckpoint,
): CrusadeRunState {
  const run = createCrusadeRun(meta, snap.seed);
  run.heroCandidate = snap.heroCandidate;
  run.heroClass = getHeroClassSpec(snap.heroCandidate.classId);
  run.blessings = [...snap.blessings];
  run.gloryPot = snap.gloryPot;
  run.totalTime = snap.totalTime;
  run.kills = snap.kills;
  run.outpostsCaptured = snap.outpostsCaptured;
  run.cagesFreed = snap.cagesFreed;
  enterCrusadeMission(run, meta, snap.missionIndex);
  return run;
}

export function rerollCrusadeDraft(run: CrusadeRunState, meta: CrusadeMetaState): boolean {
  if (run.phase !== 'draft' || run.rerollsLeft <= 0) return false;
  run.rerollsLeft -= 1;
  run.candidates = rollHeroCandidates(meta, run.seed + (3 - run.rerollsLeft) * 9973);
  return true;
}

export function setSelectedStartMission(
  run: CrusadeRunState,
  missionIndex: CrusadeMissionIndex,
): void {
  if (run.phase !== 'draft') return;
  run.selectedStartMission = missionIndex;
}

export function setSelectedNextMission(
  run: CrusadeRunState,
  missionIndex: CrusadeMissionIndex,
): void {
  if (run.phase !== 'intermission') return;
  run.selectedNextMission = missionIndex;
}

export function selectCrusadeHero(
  run: CrusadeRunState,
  meta: CrusadeMetaState,
  candidateIndex: number,
  missionOverride?: CrusadeMissionIndex,
): boolean {
  const cand = run.candidates[candidateIndex];
  if (!cand) return false;
  clearCrusadeCheckpoint();
  run.heroCandidate = cand;
  run.heroClass = getHeroClassSpec(cand.classId);
  meta.totalRuns += 1;
  saveCrusadeMeta(meta);
  enterCrusadeMission(run, meta, missionOverride ?? run.selectedStartMission);
  return true;
}

export function enterCrusadeMission(
  run: CrusadeRunState,
  meta: CrusadeMetaState,
  missionIndex: CrusadeMissionIndex,
): void {
  const idRef = { nextId: run.nextId };
  const bp = buildCrusadeMission(missionIndex, run.tier, run.seed, idRef);
  run.nextId = idRef.nextId + 10;

  run.missionIndex = missionIndex;
  run.actIndex = getMissionActIndex(missionIndex);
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
  run.scrap = getStartingScrap(meta) + (missionIndex >= 2 ? 35 : 0);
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

  // Starting Warband Boyz (3 Choppas + 2 Shootas, adjusted by Klepto-Boss quirk)
  const choppaCount = Math.max(2, 3 + (run.heroCandidate?.quirk.startingBoyzDelta ?? 0));
  for (let i = 0; i < choppaCount; i++) {
    units.push(
      makeWarbandUnit(run, 'choppa', {
        x: bp.heroSpawn.x + (i - (choppaCount - 1) / 2) * 1.4,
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
  run.maxWarbandPop = getEffectivePopCap(run, meta);
  run.selectedUnitIds = units.filter((u) => u.team === 'player' && !u.isStructure).map((u) => u.id);
  run.phase = 'playing';

  const favor = getActiveFavorLevel(meta, run.tier);
  updateFogGrid(run, favor * 1.5);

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
    missionIndex === 4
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
  let mul = run.heroCandidate?.quirk.furyMul ?? 1;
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
  meta: CrusadeMetaState,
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
  run.maxWarbandPop = getEffectivePopCap(run, meta);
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

export function salvageBasePad(
  run: CrusadeRunState,
  meta: CrusadeMetaState,
  padId: number,
): boolean {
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
  run.maxWarbandPop = getEffectivePopCap(run, meta);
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

export function queueUnitTraining(
  run: CrusadeRunState,
  meta: CrusadeMetaState,
  kind: TrainableUnitKind,
): boolean {
  if (run.phase !== 'playing') return false;
  if (!meta.unlockedWarband.includes(kind)) return false;
  if (run.trainQueue.length >= MAX_TRAIN_QUEUE) return false;

  const spec = getWarbandSpec(kind);
  const cost = getReinforceCost(run, kind);
  if (run.scrap < cost || run.fury < spec.furyCost) {
    emitAudio(run, 'error');
    return false;
  }
  run.maxWarbandPop = getEffectivePopCap(run, meta);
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

  const trainMul = hasBlessing(run, 'double_warband') ? 0.75 : 1;
  const dur = Math.max(1.5, spec.trainTime * trainMul);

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
export function reinforceWarband(
  run: CrusadeRunState,
  meta: CrusadeMetaState,
  kind: TrainableUnitKind,
): boolean {
  return queueUnitTraining(run, meta, kind);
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

export function commandSelectionMove(run: CrusadeRunState, target: Vec2, attackMove = true): void {
  if (run.phase !== 'playing') return;
  const clamped: Vec2 = {
    x: clamp(target.x, 1.5, run.map.width - 1.5),
    y: clamp(target.y, 1.5, run.map.height - 1.5),
  };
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
    const dest = {
      x: clamp(clamped.x + ox, 1.5, run.map.width - 1.5),
      y: clamp(clamped.y + oy, 1.5, run.map.height - 1.5),
    };
    u.orderHold = false;
    u.attackTargetId = null;
    if (attackMove) {
      u.attackMoveTarget = dest;
      u.moveTarget = null;
    } else {
      u.moveTarget = dest;
      u.attackMoveTarget = null;
    }
  }
}

export function commandSelectionAttack(run: CrusadeRunState, enemyId: number): void {
  if (run.phase !== 'playing') return;
  const enemy = run.units.find((u) => u.id === enemyId && u.team === 'enemy' && u.hp > 0);
  if (!enemy) return;
  const selected = resolveSelectedUnits(run);
  for (const u of selected) {
    u.orderHold = false;
    u.attackTargetId = enemy.id;
    u.moveTarget = null;
    u.attackMoveTarget = null;
  }
}

export function setSelectionHold(run: CrusadeRunState): void {
  if (run.phase !== 'playing') return;
  const selected = resolveSelectedUnits(run);
  for (const u of selected) {
    u.orderHold = true;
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
  hero.moveTarget = {
    x: clamp(target.x, 1.5, run.map.width - 1.5),
    y: clamp(target.y, 1.5, run.map.height - 1.5),
  };
  hero.attackMoveTarget = null;
  hero.attackTargetId = null;
}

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
  commandSelectionMove(run, target, true);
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
  if (hasBlessing(run, 'purple_bucket')) {
    for (const u of resolveSelectedUnits(run)) {
      if (!u.isStructure) {
        u.cloakTimer = Math.max(u.cloakTimer, 3.5);
        u.cloaked = true;
      }
    }
    pushVfx(run, {
      kind: 'emp',
      pos: run.rallyPos,
      radius: 3.2,
      text: 'SNEAKY PURPLE!',
      color: '#c084fc',
      duration: 0.9,
    });
  } else {
    pushVfx(run, {
      kind: 'waaagh',
      pos: run.rallyPos,
      radius: 2.2,
      text: 'RALLY HERE!',
      color: '#facc15',
      duration: 0.7,
    });
  }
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
    run.gloryPot += 35;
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
): number {
  if (target.hp <= 0) return 0;
  let dmg = rawDamage;

  const atkKind = attacker?.kind ?? attackerKindOverride;
  if (atkKind) {
    dmg = Math.round(dmg * getArmorMultiplier(atkKind, target.armorClass));
  }

  // Lucky Grot Mascot critical hits!
  const critChance = run.heroCandidate?.quirk.critChance ?? 0;
  if (attacker && attacker.team === 'player' && critChance > 0) {
    const roll = ((run.nextId * 1103515245 + Math.floor(run.totalTime * 100)) >>> 0) % 100;
    if (roll < critChance * 100) {
      dmg = Math.round(dmg * 1.8);
      pushVfx(run, {
        kind: 'float_text',
        pos: target.pos,
        text: `KRIT ${dmg}!`,
        color: '#facc15',
        duration: 0.55,
      });
    }
  }

  const absorbed = Math.min(target.shield, dmg);
  target.shield -= absorbed;
  const net = Math.max(0, dmg - absorbed);
  target.hp = Math.max(0, target.hp - net);
  target.hitFlash = 0.16;

  // Combat-only Waaagh! Fury gain!
  if (attacker?.team === 'player') {
    addFury(run, Math.max(0.6, net * 0.06), attacker.pos);
  } else if (target.team === 'player') {
    addFury(run, Math.max(0.4, net * 0.03), target.pos);
  }

  // Notify Iron Directorate AI if one of its structures is raided!
  if (target.team === 'enemy' && target.isStructure) {
    notifyDirectorateUnderAttack(run, target.pos);
  }

  // Spiky Scrap-Plates / Spiky Armor melee thorn reflection!
  if (
    target.team === 'player' &&
    !target.isHero &&
    attacker &&
    attacker.team === 'enemy' &&
    dist(target.pos, attacker.pos) <= 2.8
  ) {
    const thornRatio =
      (hasBlessing(run, 'spiky_plates') ? 0.3 : 0) + (hasMekUpgrade(run, 'spiky_armor') ? 0.15 : 0);
    if (thornRatio > 0) {
      attacker.hp = Math.max(0, attacker.hp - Math.round(rawDamage * thornRatio));
      attacker.hitFlash = 0.12;
    }
  }

  if (target.hp === 0 && target.team === 'enemy') {
    onEnemyKilled(run, target, attacker);
  }
  return net;
}

function onEnemyKilled(run: CrusadeRunState, dead: CrusadeUnit, killer: CrusadeUnit | null): void {
  run.kills += 1;
  const scrapMul = run.heroCandidate?.quirk.scrapMul ?? 1;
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
  const baseGlory =
    dead.kind === 'void_maw'
      ? 180
      : dead.kind === 'fortress_hq' ||
          dead.kind === 'reactor_core' ||
          dead.kind === 'staging_base' ||
          dead.kind === 'coolant_spire'
        ? 90
        : dead.kind === 'scrap_train'
          ? 70
          : dead.kind === 'outpost_hq' ||
              dead.kind === 'siege_walker' ||
              dead.kind === 'void_nest' ||
              dead.kind === 'infested_hut'
            ? 35
            : 10;

  const furyReward =
    dead.kind === 'coolant_spire'
      ? 25
      : dead.kind === 'infested_hut'
        ? 15
        : dead.isStructure
          ? 14 + (hasBlessing(run, 'loot_happy') ? 20 : 0)
          : dead.kind === 'siege_walker' || dead.kind === 'void_maw' || dead.kind === 'scrap_train'
            ? 18
            : 6;
  addFury(run, furyReward, dead.pos);

  const scrapGain = Math.max(4, Math.round(baseScrap * scrapMul));
  run.scrap += scrapGain;
  run.gloryPot += Math.round(baseGlory * (1 + run.tier * 0.25));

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
      const bonusScrap = Math.round(conv.scrapReward * scrapMul);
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

  pushVfx(run, {
    kind: 'explosion',
    pos: dead.pos,
    radius: dead.isStructure || dead.kind === 'void_maw' ? 2.6 : 1.1,
    duration: 0.45,
  });
  emitAudio(run, 'explosion');

  // Explosive Choppas blessing: Hero / Choppa / Mega-Nob melee kills explode!
  if (
    hasBlessing(run, 'explosive_choppas') &&
    killer &&
    killer.team === 'player' &&
    (killer.isHero || killer.kind === 'choppa' || killer.kind === 'meganob')
  ) {
    for (const other of run.units) {
      if (other.team === 'enemy' && other.hp > 0 && other.id !== dead.id) {
        if (dist(dead.pos, other.pos) <= 2.6) {
          other.hp = Math.max(0, other.hp - 35);
          other.hitFlash = 0.16;
        }
      }
    }
    pushVfx(run, { kind: 'explosion', pos: dead.pos, radius: 2.4, duration: 0.4 });
  }
}

export function castHeroAbility(
  run: CrusadeRunState,
  meta: CrusadeMetaState,
  slot: CrusadeSpellSlot,
  targetWorld?: Vec2,
): boolean {
  if (run.phase !== 'playing') return false;
  const hero = getCrusadeHero(run);
  if (!hero || hero.stunTimer > 0) return false;
  if (run.spellCooldowns[slot] > 0) return false;

  const spec = run.heroClass.abilities[slot];
  const abMul = run.heroCandidate?.quirk.abilityMul ?? 1;
  const favor = getActiveFavorLevel(meta, run.tier);
  const calldownMul = (run.heroCandidate?.quirk.calldownCooldownMul ?? 1) * (1 - favor * 0.12);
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

  let cd = spec.cooldown * (abMul > 1 ? 0.88 : 1);
  if (slot === 4) cd *= calldownMul;
  hero.attackAnimTimer = 0.34;
  if (d > 0.05) {
    hero.heading = Math.atan2(dy, dx);
  }

  const applyChainZap = (origin: Vec2): void => {
    if (!hasBlessing(run, 'chain_zap')) return;
    const foes = run.units
      .filter((u) => u.team === 'enemy' && u.hp > 0 && dist(origin, u.pos) <= 5.5)
      .sort((a, b) => dist(origin, a.pos) - dist(origin, b.pos))
      .slice(0, 3);
    for (const f of foes) {
      dealDamage(run, f, Math.round(28 * abMul), hero);
      f.empDisabledTimer = Math.max(f.empDisabledTimer, 2.0);
      pushVfx(run, { kind: 'lightning', pos: origin, targetPos: f.pos, duration: 0.28 });
    }
  };

  // --- SLOT 4: WAR-GOD CALLDOWN (Supercharged at T3 HQ!) ---
  if (slot === 4) {
    const t3Boost = run.hqTier >= 3 ? 1.35 : 1.0;
    const tKind =
      run.heroClass.id === 'megaboss'
        ? 'rok_drop'
        : run.heroClass.id === 'kommando'
          ? 'artillery'
          : 'junk_heap';
    run.telegraphs.push({
      id: run.nextId++,
      kind: tKind,
      team: 'player',
      pos: target,
      dir: 0,
      radius: spec.radius * (run.hqTier >= 3 ? 1.2 : 1),
      coneHalfAngle: Math.PI,
      timer: 1.6,
      maxTimer: 1.6,
      damage: Math.round(235 * abMul * t3Boost),
      sourceId: hero.id,
    });
    emitAudio(run, 'waaagh');
    announceWarGod(run, pickWarGodLine('calldown', run.nextId), 3.2);
    run.spellCooldowns[slot] = cd;
    return true;
  }

  // --- MEGA-BOSS KIT ---
  if (run.heroClass.id === 'megaboss') {
    if (slot === 0) {
      for (const e of run.units) {
        if (e.team === 'enemy' && e.hp > 0 && dist(hero.pos, e.pos) <= spec.radius) {
          dealDamage(run, e, Math.round(88 * abMul), hero);
        }
      }
      for (const c of run.cages) {
        if (!c.freed && dist(hero.pos, c.pos) <= spec.radius + 0.5) {
          damageCage(run, c, Math.round(88 * abMul));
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
      applyChainZap(hero.pos);
    } else if (slot === 1) {
      for (const a of run.units) {
        if (a.team === 'player' && a.hp > 0 && dist(hero.pos, a.pos) <= spec.radius) {
          a.buffTimer = Math.max(a.buffTimer, 6.0);
          a.shield = Math.max(a.shield, a.isHero ? 95 : 42);
        }
      }
      addFury(run, 12, hero.pos);
      pushVfx(run, {
        kind: 'waaagh',
        pos: hero.pos,
        radius: 5.5,
        text: 'WAAAGH!!',
        color: '#facc15',
        duration: 0.9,
      });
      emitAudio(run, 'waaagh');
    } else if (slot === 2) {
      for (const e of run.units) {
        if (e.team === 'enemy' && e.hp > 0 && dist(hero.pos, e.pos) <= spec.radius) {
          dealDamage(run, e, Math.round(45 * abMul), hero);
          if (!e.isStructure) {
            e.stunTimer = Math.max(e.stunTimer, e.kind === 'void_maw' ? 1.4 : 3.5);
            const ang = Math.atan2(e.pos.y - hero.pos.y, e.pos.x - hero.pos.x);
            const nx = e.pos.x + Math.cos(ang) * 1.4;
            const ny = e.pos.y + Math.sin(ang) * 1.4;
            if (isWalkable(run.map, Math.floor(nx), Math.floor(ny))) {
              e.pos.x = nx;
              e.pos.y = ny;
            }
          }
        }
      }
      pushVfx(run, {
        kind: 'emp',
        pos: hero.pos,
        radius: spec.radius,
        text: 'BONK!!',
        color: '#facc15',
        duration: 0.5,
      });
      emitAudio(run, 'explosion');
      applyChainZap(hero.pos);
    } else {
      const land = isWalkable(run.map, Math.floor(target.x), Math.floor(target.y))
        ? target
        : hero.pos;
      hero.pos.x = land.x;
      hero.pos.y = land.y;
      hero.moveTarget = null;
      for (const e of run.units) {
        if (e.team === 'enemy' && e.hp > 0 && dist(land, e.pos) <= spec.radius) {
          dealDamage(run, e, Math.round(70 * abMul), hero);
          if (!e.isStructure) e.stunTimer = Math.max(e.stunTimer, 1.5);
        }
      }
      pushVfx(run, {
        kind: 'explosion',
        pos: land,
        radius: spec.radius,
        text: 'SLAM!!',
        color: '#f97316',
        duration: 0.55,
      });
      emitAudio(run, 'explosion');
      applyChainZap(land);
    }
  } else if (run.heroClass.id === 'kommando') {
    if (slot === 0) {
      const foe = run.units
        .filter((e) => e.team === 'enemy' && e.hp > 0 && dist(target, e.pos) <= 4.5)
        .sort((a, b) => dist(target, a.pos) - dist(target, b.pos))[0];
      const aim = foe ? foe.pos : target;
      if (foe) {
        const dmg = Math.round((foe.kind === 'sensor_turret' ? 190 : 125) * abMul);
        dealDamage(run, foe, dmg, hero);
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
        attackerKind: hero.kind,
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
      applyChainZap(aim);
    } else if (slot === 1) {
      const victim = run.units
        .filter(
          (e) =>
            e.team === 'enemy' &&
            e.hp > 0 &&
            !e.isStructure &&
            e.kind !== 'void_maw' &&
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
          dealDamage(run, e, Math.round(32 * abMul), hero);
          e.empDisabledTimer = Math.max(e.empDisabledTimer, 4.5);
          if (!e.isStructure)
            e.stunTimer = Math.max(e.stunTimer, e.kind === 'void_maw' ? 1.2 : 3.2);
        }
      }
      pushVfx(run, {
        kind: 'emp',
        pos: target,
        radius: spec.radius,
        text: 'SMOKE-SQUIG!',
        color: '#a855f7',
        duration: 0.8,
      });
      emitAudio(run, 'zap');
      applyChainZap(target);
    } else {
      const land = isWalkable(run.map, Math.floor(target.x), Math.floor(target.y))
        ? target
        : hero.pos;
      hero.pos.x = land.x;
      hero.pos.y = land.y;
      hero.moveTarget = null;
      hero.cloakTimer = Math.max(hero.cloakTimer, 3.0);
      hero.cloaked = true;
      pushVfx(run, {
        kind: 'emp',
        pos: land,
        radius: 1.8,
        text: 'SNEAKY!',
        color: '#c084fc',
        duration: 0.5,
      });
      emitAudio(run, 'snipe');
    }
  } else {
    // --- SCRAP-MEK KIT ---
    if (slot === 0) {
      const targets = run.units
        .filter((e) => e.team === 'enemy' && e.hp > 0 && dist(target, e.pos) <= spec.radius + 1.5)
        .sort((a, b) => dist(target, a.pos) - dist(target, b.pos))
        .slice(0, 4);
      let prev = hero.pos;
      for (const t of targets) {
        dealDamage(run, t, Math.round(74 * abMul), hero);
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
        text: 'TURRET UP!',
        color: '#38bdf8',
        duration: 0.7,
      });
      emitAudio(run, 'build_done');
    } else if (slot === 2) {
      for (const a of run.units) {
        if (a.team === 'player' && a.hp > 0 && dist(hero.pos, a.pos) <= spec.radius) {
          a.hp = Math.min(a.maxHp, a.hp + Math.round(85 * abMul));
          a.buffTimer = Math.max(a.buffTimer, 5.0);
        }
      }
      // Also duct-tape nearby damaged player Base Pads!
      for (const p of run.basePads) {
        if (
          p.team === 'player' &&
          p.kind !== 'empty' &&
          p.hp > 0 &&
          dist(hero.pos, p.pos) <= spec.radius
        ) {
          p.hp = Math.min(p.maxHp, p.hp + Math.round(110 * abMul));
        }
      }
      pushVfx(run, {
        kind: 'heal',
        pos: hero.pos,
        radius: 4.5,
        text: 'DUCT-TAPED!!',
        color: '#4ade80',
        duration: 0.85,
      });
      emitAudio(run, 'build_done');
    } else {
      const oldPos = { ...hero.pos };
      const land = isWalkable(run.map, Math.floor(target.x), Math.floor(target.y))
        ? target
        : hero.pos;
      hero.pos.x = land.x;
      hero.pos.y = land.y;
      hero.moveTarget = null;
      for (const e of run.units) {
        if (e.team === 'enemy' && e.hp > 0 && dist(oldPos, e.pos) <= spec.radius) {
          dealDamage(run, e, Math.round(82 * abMul), hero);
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
      applyChainZap(oldPos);
    }
  }

  run.spellCooldowns[slot] = cd;
  return true;
}

// =============================================================================
// Intermission & Progression Transitions (5-Mission Crusade + Auto-Save)
// =============================================================================

function buildIntermissionOffer(run: CrusadeRunState): BlessingId[] {
  const rng = createRng(run.seed + (run.missionIndex + 1) * 5113);
  const avail = WAR_GOD_BLESSINGS.map((b) => b.id).filter((id) => !run.blessings.includes(id));
  const pool = avail.length >= 3 ? avail : WAR_GOD_BLESSINGS.map((b) => b.id);
  const picked: BlessingId[] = [];
  for (let i = 0; i < 3 && pool.length > 0; i++) {
    const idx = rng.int(pool.length);
    const id = pool.splice(idx, 1)[0];
    if (id) picked.push(id);
  }
  return picked;
}

export function pickCrusadeBlessing(
  run: CrusadeRunState,
  meta: CrusadeMetaState,
  offerIndex: number,
  nextMissionOverride?: CrusadeMissionIndex,
): boolean {
  if (run.phase !== 'intermission') return false;
  const id = run.intermissionOffer[offerIndex];
  if (!id) return false;
  if (!run.blessings.includes(id)) run.blessings.push(id);
  const nextIdx = nextMissionOverride ?? run.selectedNextMission;
  saveCrusadeCheckpoint(run, nextIdx);
  enterCrusadeMission(run, meta, nextIdx);
  return true;
}

export function patchUpAtIntermission(
  run: CrusadeRunState,
  meta: CrusadeMetaState,
  nextMissionOverride?: CrusadeMissionIndex,
): boolean {
  if (run.phase !== 'intermission') return false;
  run.gloryPot += 45;
  const nextIdx = nextMissionOverride ?? run.selectedNextMission;
  saveCrusadeCheckpoint(run, nextIdx);
  enterCrusadeMission(run, meta, nextIdx);
  run.scrap += 60;
  return true;
}

function finishMissionVictory(run: CrusadeRunState, meta: CrusadeMetaState): void {
  run.gloryPot += 110 + run.actIndex * 45 + run.tier * 35;
  if (run.actIndex < 4) {
    const nextAct = CRUSADE_ACTS[run.actIndex + 1];
    const defaultNext = nextAct
      ? nextAct.classicMission
      : (Math.min(4, run.actIndex + 1) as CrusadeMissionIndex);
    run.selectedNextMission = defaultNext;
    run.intermissionOffer = buildIntermissionOffer(run);
    run.phase = 'intermission';
    saveCrusadeCheckpoint(run, defaultNext);
    emitAudio(run, 'tier_up');
    announceWarGod(
      run,
      `ACT ${run.actIndex + 1} KRUMPED!! PICK A WAR-GOD BLESSING & CHOOSE ACT ${run.actIndex + 2}!!`,
      6,
    );
    return;
  }

  // FULL 5-MISSION CRUSADE VICTORY!
  const jackpot = run.gloryPot + 240 + run.tier * 90;
  run.bankedGlory = jackpot;
  meta.glory += jackpot;
  meta.totalWins += 1;
  if (run.tier >= meta.highestTier && meta.highestTier < 5) {
    meta.highestTier = run.tier + 1;
  }
  if (!meta.unlockedClasses.includes('scrapmek')) {
    meta.unlockedClasses.push('scrapmek');
  }
  saveCrusadeMeta(meta);
  clearCrusadeCheckpoint();
  run.phase = 'victory';
  emitAudio(run, 'tier_up');
  announceWarGod(run, pickWarGodLine('victory', run.seed), 8);
}

function finishMissionDefeat(run: CrusadeRunState, meta: CrusadeMetaState): void {
  const ratio = getGlorySalvageRatio(meta);
  const salvaged = Math.max(25, Math.round(run.gloryPot * ratio));
  run.bankedGlory = salvaged;
  run.deathRoast = pickWarGodLine('deathRoasts', run.seed + meta.totalDeaths * 17);
  meta.glory += salvaged;
  meta.totalDeaths += 1;
  saveCrusadeMeta(meta);
  clearCrusadeCheckpoint();
  run.phase = 'defeat';
  emitAudio(run, 'explosion');
}

// =============================================================================
// Core Fixed-Timestep Simulation Step
// =============================================================================

function moveUnitToward(run: CrusadeRunState, u: CrusadeUnit, dest: Vec2, dt: number): void {
  if (u.speed <= 0) return;
  const wp = findCrusadeWaypoint(run.map, u.pos, dest);
  const dx = wp.x - u.pos.x;
  const dy = wp.y - u.pos.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.08) return;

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

  const step = Math.min(d, u.speed * spdMul * dt);
  u.heading = Math.atan2(dy, dx);
  const nx = u.pos.x + (dx / d) * step;
  const ny = u.pos.y + (dy / d) * step;

  const oldX = u.pos.x;
  const oldY = u.pos.y;
  if (isWalkable(run.map, Math.floor(nx), Math.floor(ny))) {
    u.pos.x = nx;
    u.pos.y = ny;
  } else if (isWalkable(run.map, Math.floor(nx), Math.floor(u.pos.y))) {
    u.pos.x = nx;
  } else if (isWalkable(run.map, Math.floor(u.pos.x), Math.floor(ny))) {
    u.pos.y = ny;
  }
  const moved = Math.hypot(u.pos.x - oldX, u.pos.y - oldY);
  if (moved > 0.001) {
    u.walkCycleDist += moved;
    u.walkAnimTimer = 0.14;
  }
}

function fireWeapon(run: CrusadeRunState, attacker: CrusadeUnit, target: CrusadeUnit): void {
  const dmg = Math.round(attacker.damage * (attacker.buffTimer > 0 ? 1.35 : 1));
  attacker.heading = Math.atan2(target.pos.y - attacker.pos.y, target.pos.x - attacker.pos.x);
  attacker.attackAnimTimer = 0.28;

  if (attacker.range <= 2.2) {
    dealDamage(run, target, dmg, attacker);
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

  let pKind: 'dakka' | 'snipe' | 'zap' | 'flame' | 'shell' | 'lobba' | 'acid' = 'dakka';
  let color = attacker.team === 'player' ? '#facc15' : '#f87171';
  let splash = 0;
  if (attacker.kind === 'burna') {
    pKind = 'flame';
    color = '#fb923c';
    splash = 1.7;
    emitAudio(run, 'burna');
  } else if (attacker.kind === 'scrapmek') {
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
    emitAudio(run, 'shell');
  } else if (attacker.kind === 'siege_walker' || attacker.kind === 'hijacked_walker') {
    pKind = 'shell';
    color = '#fb923c';
    splash = 2.0;
    emitAudio(run, 'shell');
  } else if (attacker.kind === 'void_maw') {
    pKind = 'acid';
    color = '#4ade80';
    splash = 1.8;
    emitAudio(run, 'burna');
  } else {
    emitAudio(run, 'dakka');
  }

  run.projectiles.push({
    id: run.nextId++,
    team: attacker.team,
    kind: pKind,
    attackerKind: attacker.kind,
    from: { ...attacker.pos },
    pos: { ...attacker.pos },
    targetPos: { ...target.pos },
    speed: pKind === 'shell' || pKind === 'lobba' ? 14 : 22,
    damage: dmg,
    splash,
    color,
    age: 0,
    maxAge: 1.4,
  });
}

function stepScrapNodes(run: CrusadeRunState, dt: number): void {
  const scrapMul = run.heroCandidate?.quirk.scrapMul ?? 1;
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
          run.gloryPot += 25;
          addFury(run, 12 + (hasBlessing(run, 'loot_happy') ? 20 : 0), n.pos);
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
      incomePerSec += n.incomePerSec * scrapMul;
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

function stepBasePadsAndProduction(run: CrusadeRunState, meta: CrusadeMetaState, dt: number): void {
  // 1. Base Pad construction progress + Scrap-Turret defense firing!
  for (const pad of run.basePads) {
    if (pad.team !== 'player' || pad.kind === 'empty') continue;

    if (pad.buildProgress < 1) {
      pad.buildProgress = Math.min(1, pad.buildProgress + dt / Math.max(0.5, pad.buildTime));
      pad.hp = Math.min(pad.maxHp, Math.round(pad.maxHp * (0.25 + 0.75 * pad.buildProgress)));
      if (pad.buildProgress >= 1) {
        pad.hp = pad.maxHp;
        run.maxWarbandPop = getEffectivePopCap(run, meta);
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
      run.maxWarbandPop = getEffectivePopCap(run, meta);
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
            attackerKind: 'grot_turret',
            from: { ...pad.pos },
            pos: { ...pad.pos },
            targetPos: { ...target.pos },
            speed: 24,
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

export function stepCrusade(run: CrusadeRunState, meta: CrusadeMetaState, dt: number): void {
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
  stepBasePadsAndProduction(run, meta, clampedDt);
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

  // Hero out-of-combat regen ("Too Angry to Die" quirk)
  const hero = getCrusadeHero(run);
  const regen = run.heroCandidate?.quirk.outOfCombatRegen ?? 0;
  if (hero && regen > 0 && hero.hitFlash <= 0 && hero.hp < hero.maxHp) {
    hero.hp = Math.min(hero.maxHp, hero.hp + regen * clampedDt);
  }

  // 4. Auto-collect nearby Scrap Drops
  const scrapMul = run.heroCandidate?.quirk.scrapMul ?? 1;
  for (let i = run.scrapDrops.length - 1; i >= 0; i--) {
    const s = run.scrapDrops[i];
    if (!s) continue;
    s.age += clampedDt;
    const collector = run.units.find(
      (u) => u.team === 'player' && !u.isStructure && u.hp > 0 && dist(u.pos, s.pos) <= 2.6,
    );
    if (collector) {
      const amt = Math.round(s.amount * scrapMul);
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

  // 5. Outpost Capture (unlocks Outpost Base Pads!) & Turbo-Grot Healing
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
        run.gloryPot += 60;
        addFury(run, 18 + (hasBlessing(run, 'loot_happy') ? 20 : 0), o.pos);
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
    } else if (hasBlessing(run, 'turbo_grots')) {
      o.healPulseTimer += clampedDt;
      if (o.healPulseTimer >= 18) {
        o.healPulseTimer = 0;
        run.scrap += 12;
        for (const p of run.units) {
          if (p.team === 'player' && p.hp > 0 && dist(p.pos, o.pos) <= 7.0) {
            p.hp = Math.min(p.maxHp, p.hp + 30);
          }
        }
        pushVfx(run, {
          kind: 'heal',
          pos: o.pos,
          radius: 3.5,
          text: '+12⚙',
          color: '#4ade80',
          duration: 0.8,
        });
      }
    }
  }

  // 6. Unit AI & Combat (Hero, Squad-Controlled Army, Structures, Directorate, Void-Maw)
  const aggroBonus = run.heroCandidate?.quirk.aggroBonus ?? 0;
  for (const u of run.units) {
    if (u.hp <= 0 || u.stunTimer > 0) continue;

    if (u.team === 'player') {
      if (u.isStructure) {
        const enemy = run.units
          .filter((e) => e.team === 'enemy' && e.hp > 0 && dist(u.pos, e.pos) <= u.range + e.radius)
          .sort((a, b) => dist(u.pos, a.pos) - dist(u.pos, b.pos))[0];
        if (enemy && u.attackCooldown <= 0) {
          fireWeapon(run, u, enemy);
          u.attackCooldown = u.maxAttackCooldown;
        }
        continue;
      }

      // Direct move order (non-attack-move) takes priority until arrived
      if (u.moveTarget) {
        if (dist(u.pos, u.moveTarget) <= 0.35) {
          u.moveTarget = null;
        } else {
          moveUnitToward(run, u, u.moveTarget, clampedDt);
          continue;
        }
      }

      // Explicit attack target
      let targetEnemy =
        u.attackTargetId !== null
          ? run.units.find((e) => e.id === u.attackTargetId && e.team === 'enemy' && e.hp > 0)
          : undefined;
      if (!targetEnemy) u.attackTargetId = null;

      // Auto-acquire nearby enemies (constrained by Hold stance or scan radius)
      if (!targetEnemy) {
        const scanRange = u.orderHold
          ? u.range + 0.6
          : u.attackMoveTarget
            ? Math.max(u.range + 3.0, 6.5)
            : Math.max(u.range + 2.2, 5.5);
        targetEnemy = run.units
          .filter((e) => e.team === 'enemy' && e.hp > 0 && dist(u.pos, e.pos) <= scanRange)
          .sort((a, b) => dist(u.pos, a.pos) - dist(u.pos, b.pos))[0];
      }

      if (targetEnemy) {
        if (dist(u.pos, targetEnemy.pos) <= u.range + targetEnemy.radius) {
          if (u.attackCooldown <= 0) {
            fireWeapon(run, u, targetEnemy);
            u.attackCooldown = u.maxAttackCooldown * (u.buffTimer > 0 ? 0.72 : 1);
          }
        } else if (!u.orderHold) {
          moveUnitToward(run, u, targetEnemy.pos, clampedDt);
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

      // Follow Attack-Move destination or Warband Banner anchor
      if (u.attackMoveTarget) {
        if (dist(u.pos, u.attackMoveTarget) <= 0.6) {
          u.attackMoveTarget = null;
        } else {
          moveUnitToward(run, u, u.attackMoveTarget, clampedDt);
        }
      } else if (!u.isHero && !u.orderHold && run.bannerMode === 'follow' && hero) {
        if (dist(u.pos, hero.pos) > 3.2) {
          moveUnitToward(run, u, hero.pos, clampedDt);
        }
      } else if (!u.isHero && !u.orderHold && run.bannerMode === 'charge') {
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

      const aggroRange = (u.isStructure ? u.range : Math.max(u.range + 3.2, 8.2)) + aggroBonus;
      const target = run.units
        .filter(
          (p) =>
            p.team === 'player' &&
            p.hp > 0 &&
            !p.cloaked &&
            dist(u.pos, p.pos) <= aggroRange + p.radius,
        )
        .sort((a, b) => dist(u.pos, a.pos) - dist(u.pos, b.pos))[0];

      // Armored Scrap-Trains fire mounted turrets while rolling, NEVER leave their rail track!
      if (u.kind === 'scrap_train') {
        if (target && dist(u.pos, target.pos) <= u.range + target.radius && u.attackCooldown <= 0) {
          fireWeapon(run, u, target);
          u.attackCooldown = u.maxAttackCooldown;
        }
        continue;
      }

      if (target) {
        if (dist(u.pos, target.pos) <= u.range + target.radius) {
          if (u.attackCooldown <= 0) {
            fireWeapon(run, u, target);
            u.attackCooldown = u.maxAttackCooldown;
          }
        } else if (!u.isStructure) {
          moveUnitToward(run, u, target.pos, clampedDt);
        }
      } else if (!u.isStructure) {
        // Also attack enemy-spotted player Base Pads when raiding!
        const nearbyPad = run.basePads.find(
          (p) =>
            p.team === 'player' &&
            p.kind !== 'empty' &&
            p.hp > 0 &&
            dist(u.pos, p.pos) <= Math.max(u.range + 3, 7),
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

  // 7. Soft Unit Separation (zero overlap clumping)
  const mobiles = run.units.filter((u) => !u.isStructure && u.hp > 0);
  for (let i = 0; i < mobiles.length; i++) {
    const a = mobiles[i];
    if (!a) continue;
    for (let j = i + 1; j < mobiles.length; j++) {
      const b = mobiles[j];
      if (!b) continue;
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
        if (isWalkable(run.map, Math.floor(ax), Math.floor(ay))) {
          a.pos.x = ax;
          a.pos.y = ay;
        }
        if (isWalkable(run.map, Math.floor(bx), Math.floor(by))) {
          b.pos.x = bx;
          b.pos.y = by;
        }
      }
    }
  }

  // 8. Projectiles
  for (let i = run.projectiles.length - 1; i >= 0; i--) {
    const p = run.projectiles[i];
    if (!p) continue;
    p.age += clampedDt;
    const dx = p.targetPos.x - p.pos.x;
    const dy = p.targetPos.y - p.pos.y;
    const d = Math.hypot(dx, dy);
    const step = p.speed * clampedDt;
    if (d <= step + 0.25 || p.age >= p.maxAge) {
      if (p.damage > 0) {
        const hitRadius = Math.max(0.95, p.splash);
        for (const u of run.units) {
          if (u.hp > 0 && u.team !== p.team && dist(u.pos, p.targetPos) <= hitRadius + u.radius) {
            dealDamage(run, u, p.damage, null, p.attackerKind);
            if (p.splash <= 0) break;
          }
        }
        if (p.splash > 0) {
          pushVfx(run, { kind: 'explosion', pos: p.targetPos, radius: p.splash, duration: 0.35 });
        } else {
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
        dealDamage(run, u, t.damage, src);
      }
      if (t.team === 'player') {
        for (const c of run.cages) {
          if (!c.freed && dist(t.pos, c.pos) <= t.radius + 0.8) {
            damageCage(run, c, t.damage);
          }
        }
        if (t.kind === 'junk_heap') {
          run.scrap += 55;
          pushVfx(run, {
            kind: 'float_text',
            pos: t.pos,
            text: '+55⚙ JUNK WINDFALL!',
            color: '#facc15',
            duration: 1.0,
          });
        }
        if (hasBlessing(run, 'overcharged_rok')) {
          for (let k = 0; k < 3; k++) {
            run.units.push(
              makeWarbandUnit(run, 'choppa', {
                x: clamp(t.pos.x + (k - 1) * 1.1, 2, run.map.width - 2),
                y: clamp(t.pos.y, 2, run.map.height - 2),
              }),
            );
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
  stepConvoySystem(run, meta, clampedDt);
  if (run.phase !== 'playing') return;
  stepLockShrines(run, clampedDt);
  stepDuelTugOfWar(run, clampedDt);

  // 11. Update Fog of War Vision Grid!
  const favor = getActiveFavorLevel(meta, run.tier);
  updateFogGrid(run, favor * 1.5);

  // 12. Check Hero Death / War-Camp Rez vs. HQ Loss & Mission Win Conditions!
  const heroAlive = Boolean(getCrusadeHero(run));
  const hqAlive = Boolean(getWarCampHq(run));

  if (run.hasHq) {
    if (!hqAlive) {
      finishMissionDefeat(run, meta);
      return;
    }
    if (!heroAlive && run.heroRezTimer <= 0) {
      const rezTime = Math.max(8, 15 - favor * 3);
      run.heroRezTimer = rezTime;
      const scrapPenalty = Math.min(run.scrap, 40);
      run.scrap -= scrapPenalty;
      run.fury = Math.floor(run.fury * 0.5);
      emitAudio(run, 'explosion');
      announceWarGod(run, pickWarGodLine('heroRezStart', run.nextId), 4.5);
    }
  } else if (!heroAlive) {
    // Mission 2 stealth raid has NO HQ -> Hero death ends the Crusade!
    finishMissionDefeat(run, meta);
    return;
  }

  // Mission-Specific Win Conditions (M1..M5 Classic + M6..M10 S-Tier SC2 Ports!)
  if (run.missionIndex === 0 || run.missionIndex === 3) {
    const citadelAlive = run.units.some((u) => u.kind === 'fortress_hq' && u.hp > 0);
    if (!citadelAlive) finishMissionVictory(run, meta);
  } else if (run.missionIndex === 1) {
    const reactorsLeft = run.units.filter((u) => u.kind === 'reactor_core' && u.hp > 0).length;
    run.objectiveText = `No HQ (keep Hero alive!) — Destroy Gilded Reactors (${3 - reactorsLeft}/3)`;
    if (reactorsLeft === 0) finishMissionVictory(run, meta);
  } else if (run.missionIndex === 2) {
    const basesLeft = run.units.filter((u) => u.kind === 'staging_base' && u.hp > 0).length;
    run.objectiveText = `Defend War-Camp & crush Artillery Staging Bases (${2 - basesLeft}/2)`;
    if (basesLeft === 0) finishMissionVictory(run, meta);
  } else if (run.missionIndex === 4) {
    const bossAlive = run.units.some((u) => u.kind === 'void_maw' && u.hp > 0);
    if (!bossAlive) finishMissionVictory(run, meta);
  } else if (run.missionIndex === 5) {
    const owned = run.lockShrines.filter((s) => s.owner === 'player').length;
    const total = run.lockShrines.length;
    if (owned >= total && total > 0) {
      const rem = Math.max(0, 10 - run.lockHoldTimer).toFixed(1);
      run.objectiveText = `ALL ${total}/${total} SHRINES LOCKED!! HOLD FOR ${rem}s!`;
      if (run.lockHoldTimer >= 10) finishMissionVictory(run, meta);
    } else {
      run.objectiveText = `Capture & hold all 3 Celestial Shrines simultaneously (${owned}/${total})`;
    }
  } else if (run.missionIndex === 6 && run.convoySystem) {
    const cs = run.convoySystem;
    run.objectiveText = `Scrap-Trains Looted ${cs.destroyedCount}/${cs.targetDestroyed} · Escaped ${cs.escapedCount}/${cs.maxEscaped}`;
    if (cs.destroyedCount >= cs.targetDestroyed) {
      finishMissionVictory(run, meta);
    } else if (cs.escapedCount >= cs.maxEscaped) {
      finishMissionDefeat(run, meta);
    }
  } else if (run.missionIndex === 7 && run.worldCycle) {
    const hutsLeft = run.units.filter((u) => u.kind === 'infested_hut' && u.hp > 0).length;
    const tag =
      run.worldCycle.phase === 'night'
        ? `NIGHT ${run.worldCycle.cycleCount} (${Math.ceil(run.worldCycle.phaseTimer)}s)`
        : `DAY ${run.worldCycle.cycleCount + 1} (${Math.ceil(run.worldCycle.phaseTimer)}s)`;
    run.objectiveText = `${tag} — Burn Infested Void-Huts (${12 - hutsLeft}/12)`;
    if (hutsLeft === 0) finishMissionVictory(run, meta);
  } else if (run.missionIndex === 8 && run.worldCycle) {
    const spiresLeft = run.units.filter((u) => u.kind === 'coolant_spire' && u.hp > 0).length;
    const tag =
      run.worldCycle.phase === 'freeze'
        ? `CRYO-FREEZE! FOES FROZEN (${Math.ceil(run.worldCycle.phaseTimer)}s)`
        : `Next Freeze: ${Math.ceil(run.worldCycle.phaseTimer)}s`;
    run.objectiveText = `${tag} — Smash Cryo-Coolant Spires (${3 - spiresLeft}/3)`;
    if (spiresLeft === 0) finishMissionVictory(run, meta);
  } else if (run.missionIndex === 9 && run.duel) {
    const pct = Math.round(run.duel.progress * 100);
    run.objectiveText = `DUEL ${pct}% (ORCS +${run.duel.playerPower} vs FOES -${run.duel.enemyPower}) — Shove Rival to SE Pit!`;
    if (run.duel.progress >= 1) {
      finishMissionVictory(run, meta);
    } else if (run.duel.progress <= 0) {
      finishMissionDefeat(run, meta);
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

function stepConvoySystem(run: CrusadeRunState, _meta: CrusadeMetaState, dt: number): void {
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
        run.gloryPot += 25;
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
