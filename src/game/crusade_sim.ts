/**
 * Pure Headless Space Orc Crusade Simulation Engine.
 * Zero Canvas / DOM / WebAudio imports — 100% deterministic & Vitest-testable.
 *
 * Implements:
 * - Hero-direct movement, auto-attack, focus-attack, cloak/detector checks, and 15 abilities (3 classes × 5)
 * - 1-tap Warband Banner (`follow` / `charge` / `hold` + placeable Rally Flag)
 * - Scrap auto-collection + 1-tap Scrap Reinforcements (Choppa, Shoota, Burna, Buggy) up to pop cap
 * - Outpost captures (shifting reinforcement drop-point forward) & Guarded Orc Cages
 * - Iron Directorate AI + Counter-Waves + Giant Void-Maw Leviathan telegraphed boss fights
 * - Roguelite Reincarnation Draft, Intermission War-God Blessings, and Death Roasts
 */
import {
  buildCrusadeMission,
  getHeroClassSpec,
  getWarbandSpec,
  isWalkable,
  makeEnemyUnit,
  pickWarGodLine,
  WAR_GOD_BLESSINGS,
} from './crusade_content';
import {
  bankCrusadeResult,
  getActiveFavorLevel,
  getAltarRerolls,
  getBaseWarbandPopCap,
  getStartingScrap,
  rollHeroCandidates,
} from './crusade_meta';
import type {
  BannerMode,
  BlessingId,
  CrusadeMetaState,
  CrusadePos,
  CrusadeRunState,
  CrusadeSpellSlot,
  CrusadeUnit,
  CrusadeVfxEvent,
  HeroClassSpec,
  ProjectileKind,
  WarbandUnitKind,
} from './crusade_types';
import { createRng } from './rng';

type Vec2 = CrusadePos;

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function normalizeAngle(a: number): number {
  let r = a;
  let guard = 0;
  while (r > Math.PI && guard < 8) {
    r -= Math.PI * 2;
    guard += 1;
  }
  while (r < -Math.PI && guard < 16) {
    r += Math.PI * 2;
    guard += 1;
  }
  return r;
}

export function getCrusadeHero(run: CrusadeRunState): CrusadeUnit | undefined {
  return run.units.find((u) => u.isHero && u.hp > 0);
}

export function getWarbandPop(run: CrusadeRunState): number {
  let pop = 0;
  for (const u of run.units) {
    if (u.team === 'player' && !u.isHero && u.hp > 0) {
      pop += u.popCost;
    }
  }
  return pop;
}

export function hasBlessing(run: CrusadeRunState, id: BlessingId): boolean {
  return run.blessings.includes(id);
}

export function getReinforceCost(
  run: CrusadeRunState,
  kind: 'choppa' | 'shoota' | 'burna' | 'buggy',
): number {
  const base = getWarbandSpec(kind).scrapCost;
  return hasBlessing(run, 'double_warband') ? Math.round(base * 0.8) : base;
}

export function getActiveDropPoint(run: CrusadeRunState): Vec2 {
  // Drop reinforcements at the northernmost (furthest) captured Outpost, or War-Camp!
  let best = run.campPos;
  for (const o of run.outposts) {
    if (o.captured && o.dropPos.y < best.y) {
      best = o.dropPos;
    }
  }
  return best;
}

function pushVfx(run: CrusadeRunState, ev: Omit<CrusadeVfxEvent, 'id' | 'age'>): void {
  run.vfx.push({ ...ev, id: run.nextId++, age: 0 });
  if (run.vfx.length > 48) run.vfx.shift();
}

function announceWarGod(run: CrusadeRunState, line: string, duration = 4.2): void {
  run.warGodLine = line;
  run.warGodTimer = duration;
}

function makeHeroUnit(
  id: number,
  spec: HeroClassSpec,
  spawn: Vec2,
  quirkHpMul: number,
  quirkSpeedMul: number,
): CrusadeUnit {
  const maxHp = Math.round(spec.maxHp * quirkHpMul);
  return {
    id,
    team: 'player',
    kind: spec.id,
    isHero: true,
    isStructure: false,
    popCost: 0,
    pos: { x: spawn.x, y: spawn.y },
    heading: -Math.PI / 2,
    hp: maxHp,
    maxHp,
    shield: 0,
    radius: 0.58,
    speed: spec.speed * quirkSpeedMul,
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
    detectRadius: 0,
    lifeTimer: null,
    moveTarget: null,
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

function makeWarbandUnit(
  run: CrusadeRunState,
  kind: 'choppa' | 'shoota' | 'burna' | 'buggy',
  pos: Vec2,
): CrusadeUnit {
  const s = getWarbandSpec(kind);
  const speedMul = run.heroCandidate?.quirk.speedMul ?? 1;
  const hpMul = hasBlessing(run, 'spiky_plates') ? 1.35 : 1;
  const dakkaBonus = hasBlessing(run, 'moar_dakka') && (kind === 'shoota' || kind === 'buggy');
  const maxHp = Math.round(s.maxHp * hpMul);
  return {
    id: run.nextId++,
    team: 'player',
    kind,
    isHero: false,
    isStructure: false,
    popCost: 1,
    pos: { x: pos.x, y: pos.y },
    heading: -Math.PI / 2,
    hp: maxHp,
    maxHp,
    shield: 0,
    radius: s.radius,
    speed: s.speed * speedMul,
    range: s.range + (dakkaBonus ? 2 : 0),
    damage: s.damage,
    attackCooldown: 0.15,
    maxAttackCooldown: dakkaBonus ? s.attackCooldown * 0.72 : s.attackCooldown,
    cloaked: false,
    cloakTimer: 0,
    detected: false,
    stunTimer: 0,
    buffTimer: 0,
    empDisabledTimer: 0,
    detectRadius: 0,
    lifeTimer: null,
    moveTarget: null,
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
  return {
    id: run.nextId++,
    team: 'player',
    kind: 'grot_turret',
    isHero: false,
    isStructure: true,
    popCost: 0,
    pos: { x: pos.x, y: pos.y },
    heading: -Math.PI / 2,
    hp: 140,
    maxHp: 140,
    shield: 0,
    radius: 0.55,
    speed: 0,
    range: 7.5,
    damage: 18,
    attackCooldown: 0.2,
    maxAttackCooldown: 0.6,
    cloaked: false,
    cloakTimer: 0,
    detected: false,
    stunTimer: 0,
    buffTimer: 0,
    empDisabledTimer: 0,
    detectRadius: 0,
    lifeTimer: 28,
    moveTarget: null,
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
// Run Lifecycle: Draft -> Playing -> Intermission -> Victory / Defeat -> Altar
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
    missionIndex: 0,
    missionId: bp.id,
    missionTitle: bp.title,
    missionSubtitle: bp.subtitle,
    biome: bp.biome,

    candidates,
    rerollsLeft: getAltarRerolls(meta),
    heroCandidate: null,
    heroClass: firstClass,
    spellCooldowns: [0, 0, 0, 0, 0],

    blessings: [],
    intermissionOffer: [],

    gloryPot: 0,
    bankedGlory: 0,
    scrap: getStartingScrap(meta),
    maxWarbandPop: getBaseWarbandPopCap(meta),

    bannerMode: 'follow',
    rallyPos: { x: bp.heroSpawn.x, y: bp.heroSpawn.y - 3 },
    campPos: bp.campPos,
    enemyWaveOrigin: bp.enemyWaveOrigin,
    enemyWaveTimer: 22,

    map: bp.map,
    units: bp.units,
    outposts: bp.outposts,
    cages: bp.cages,
    scrapDrops: bp.scrapDrops,
    telegraphs: [],
    projectiles: [],
    vfx: [],

    warGodLine: pickWarGodLine('missionStart', seed),
    warGodTimer: 4.5,
    deathRoast: '',
    objectiveText: bp.objectiveSummary,

    missionTime: 0,
    totalTime: 0,
    kills: 0,
    outpostsCaptured: 0,
    cagesFreed: 0,
    nextId: idRef.nextId,
  };
}

export function rerollCrusadeDraft(run: CrusadeRunState, meta: CrusadeMetaState): boolean {
  if (run.phase !== 'draft' || run.rerollsLeft <= 0) return false;
  run.rerollsLeft -= 1;
  run.candidates = rollHeroCandidates(meta, (run.seed + (run.rerollsLeft + 1) * 7919) >>> 0);
  return true;
}

export function selectCrusadeHero(
  run: CrusadeRunState,
  meta: CrusadeMetaState,
  index: number,
): void {
  const picked = run.candidates[index] ?? run.candidates[0];
  if (!picked) return;
  run.heroCandidate = picked;
  run.heroClass = getHeroClassSpec(picked.classId);
  enterCrusadeMission(run, meta, 0);
}

export function enterCrusadeMission(
  run: CrusadeRunState,
  meta: CrusadeMetaState,
  missionIndex: 0 | 1 | 2,
): void {
  const idRef = { nextId: run.nextId };
  const bp = buildCrusadeMission(missionIndex, run.tier, run.seed, idRef);
  run.nextId = idRef.nextId;

  run.missionIndex = missionIndex;
  run.missionId = bp.id;
  run.missionTitle = bp.title;
  run.missionSubtitle = bp.subtitle;
  run.biome = bp.biome;
  run.map = bp.map;
  run.campPos = bp.campPos;
  run.enemyWaveOrigin = bp.enemyWaveOrigin;
  run.enemyWaveTimer = missionIndex === 2 ? 28 : 22;
  run.outposts = bp.outposts;
  run.cages = bp.cages;
  run.scrapDrops = bp.scrapDrops;
  run.telegraphs = [];
  run.projectiles = [];
  run.vfx = [];
  run.spellCooldowns = [0, 0, 0, 0, 0];
  run.missionTime = 0;
  run.objectiveText = bp.objectiveSummary;
  run.bannerMode = 'follow';
  run.rallyPos = { x: bp.heroSpawn.x, y: bp.heroSpawn.y - 3 };

  run.maxWarbandPop = getBaseWarbandPopCap(meta) + (hasBlessing(run, 'double_warband') ? 3 : 0);
  run.scrap = Math.max(run.scrap, getStartingScrap(meta));

  // Spawn Hero + Starting Warband (3 Choppa Boyz + 2 Shoota Boyz, adjusted by Klepto-Boss quirk)
  const quirk = run.heroCandidate?.quirk;
  const hero = makeHeroUnit(
    run.nextId++,
    run.heroClass,
    bp.heroSpawn,
    quirk?.hpMul ?? 1,
    quirk?.speedMul ?? 1,
  );
  const units: CrusadeUnit[] = [hero, ...bp.units];

  const choppaCount = Math.max(1, 3 + (quirk?.startingBoyzDelta ?? 0));
  for (let i = 0; i < choppaCount; i++) {
    units.push(
      makeWarbandUnit(run, 'choppa', {
        x: bp.heroSpawn.x - 1.6 + i * 1.6,
        y: bp.heroSpawn.y + 1.4,
      }),
    );
  }
  for (let i = 0; i < 2; i++) {
    units.push(
      makeWarbandUnit(run, 'shoota', {
        x: bp.heroSpawn.x - 1.2 + i * 2.4,
        y: bp.heroSpawn.y + 2.6,
      }),
    );
  }

  run.units = units;
  run.phase = 'playing';

  announceWarGod(
    run,
    missionIndex === 2
      ? pickWarGodLine('bossStart', run.seed)
      : pickWarGodLine('missionStart', run.seed + missionIndex),
    5.0,
  );
  pushVfx(run, { kind: 'drop_pod', pos: bp.heroSpawn, radius: 2.5, duration: 0.7 });
}

function rollIntermissionBlessings(run: CrusadeRunState): BlessingId[] {
  const rng = createRng((run.seed + (run.missionIndex + 1) * 4099) >>> 0);
  const pool = WAR_GOD_BLESSINGS.map((b) => b.id).filter((id) => !run.blessings.includes(id));
  const picks: BlessingId[] = [];
  const copy = [...pool];
  for (let i = 0; i < 3 && copy.length > 0; i++) {
    const idx = rng.int(copy.length);
    const chosen = copy.splice(idx, 1)[0];
    if (chosen) picks.push(chosen);
  }
  return picks;
}

export function pickCrusadeBlessing(
  run: CrusadeRunState,
  meta: CrusadeMetaState,
  index: number,
): void {
  if (run.phase !== 'intermission') return;
  const chosen = run.intermissionOffer[index];
  if (chosen && !run.blessings.includes(chosen)) {
    run.blessings.push(chosen);
  }
  const next = (run.missionIndex + 1) as 0 | 1 | 2;
  enterCrusadeMission(run, meta, next);
}

export function patchUpAtIntermission(run: CrusadeRunState, meta: CrusadeMetaState): void {
  if (run.phase !== 'intermission') return;
  run.scrap += 55;
  const next = (run.missionIndex + 1) as 0 | 1 | 2;
  enterCrusadeMission(run, meta, next);
}

// =============================================================================
// Player Commands: Hero Move/Attack, Warband Banner, Scrap Reinforcements, Spells
// =============================================================================

export function commandHeroMove(run: CrusadeRunState, worldPos: Vec2): void {
  if (run.phase !== 'playing') return;
  const hero = getCrusadeHero(run);
  if (!hero) return;
  hero.moveTarget = {
    x: clamp(worldPos.x, 1.5, run.map.width - 1.5),
    y: clamp(worldPos.y, 1.5, run.map.height - 1.5),
  };
  hero.attackTargetId = null;
}

export function commandHeroAttackOrMove(run: CrusadeRunState, worldPos: Vec2): void {
  if (run.phase !== 'playing') return;
  const hero = getCrusadeHero(run);
  if (!hero) return;

  // Check if player tapped near an enemy or guarded cage
  let bestEnemy: CrusadeUnit | null = null;
  let bestDist = 1.65;
  for (const u of run.units) {
    if (u.team !== 'enemy' || u.hp <= 0) continue;
    const d = dist(worldPos, u.pos) - u.radius * 0.5;
    if (d < bestDist) {
      bestDist = d;
      bestEnemy = u;
    }
  }
  if (bestEnemy) {
    hero.attackTargetId = bestEnemy.id;
    hero.moveTarget = { x: bestEnemy.pos.x, y: bestEnemy.pos.y };
    return;
  }

  // Check cages
  const cage = run.cages.find((c) => !c.freed && dist(worldPos, c.pos) <= 1.8);
  if (cage) {
    hero.moveTarget = { x: cage.pos.x, y: cage.pos.y };
    hero.attackTargetId = null;
    return;
  }

  commandHeroMove(run, worldPos);
}

export function setWarbandBannerMode(run: CrusadeRunState, mode: BannerMode): void {
  run.bannerMode = mode;
  const hero = getCrusadeHero(run);
  if (hero && mode === 'hold') {
    run.rallyPos = { x: hero.pos.x, y: hero.pos.y };
  }
  pushVfx(run, {
    kind: 'float_text',
    pos: hero ? { x: hero.pos.x, y: hero.pos.y - 1.1 } : run.rallyPos,
    text: `BOYZ: ${mode.toUpperCase()}!`,
    color: '#facc15',
    duration: 1.0,
  });
}

export function placeWarbandRally(run: CrusadeRunState, worldPos: Vec2): void {
  run.rallyPos = {
    x: clamp(worldPos.x, 2, run.map.width - 2),
    y: clamp(worldPos.y, 2, run.map.height - 2),
  };
  if (run.bannerMode === 'follow') {
    run.bannerMode = 'charge';
  }
  // Purple Paint Bucket blessing: Rally cloaks the entire Warband for 4s!
  if (hasBlessing(run, 'purple_bucket')) {
    for (const u of run.units) {
      if (u.team === 'player' && !u.isHero && u.hp > 0) {
        u.cloakTimer = Math.max(u.cloakTimer, 4.0);
        u.cloaked = true;
      }
    }
  }
  pushVfx(run, {
    kind: 'waaagh',
    pos: run.rallyPos,
    radius: 2.2,
    text: 'RALLY HERE!!',
    color: '#facc15',
    duration: 0.9,
  });
}

export function reinforceWarband(
  run: CrusadeRunState,
  meta: CrusadeMetaState,
  kind: 'choppa' | 'shoota' | 'burna' | 'buggy',
): boolean {
  if (run.phase !== 'playing') return false;
  if (!meta.unlockedWarband.includes(kind)) return false;
  const spec = getWarbandSpec(kind);
  const cost = getReinforceCost(run, kind);
  if (run.scrap < cost) return false;
  const curPop = getWarbandPop(run);
  if (curPop >= run.maxWarbandPop) return false;

  const spawnCount = Math.min(spec.countPerDrop, run.maxWarbandPop - curPop);
  if (spawnCount <= 0) return false;

  run.scrap -= cost;
  const drop = getActiveDropPoint(run);
  for (let i = 0; i < spawnCount; i++) {
    const offX = (i - (spawnCount - 1) / 2) * 1.2;
    const pos: Vec2 = {
      x: clamp(drop.x + offX, 2.5, run.map.width - 2.5),
      y: clamp(drop.y + 0.8, 2.5, run.map.height - 2.5),
    };
    const u = makeWarbandUnit(run, kind, pos);
    u.moveTarget = { x: run.rallyPos.x, y: run.rallyPos.y };
    run.units.push(u);
  }
  pushVfx(run, {
    kind: 'drop_pod',
    pos: drop,
    radius: 2.0,
    text: `+${spawnCount} ${spec.shortName}!`,
    color: '#4ade80',
    duration: 0.85,
  });
  return true;
}

function dealDamage(
  run: CrusadeRunState,
  target: CrusadeUnit,
  rawDamage: number,
  attacker: CrusadeUnit | null,
): number {
  if (target.hp <= 0 || rawDamage <= 0) return 0;
  let dmg = rawDamage;
  // Lucky Grot critical hits!
  if (attacker && attacker.team === 'player') {
    const crit = run.heroCandidate?.quirk.critChance ?? 0;
    if (crit > 0 && ((run.nextId + Math.floor(run.totalTime * 60)) % 100) / 100 < crit) {
      dmg = Math.round(dmg * 1.8);
    }
  }
  const absorbed = Math.min(target.shield, dmg);
  target.shield -= absorbed;
  const net = Math.max(0, dmg - absorbed);
  target.hp = Math.max(0, target.hp - net);
  target.hitFlash = 0.16;

  // Spiky Scrap-Plates reflects melee/close hits on Warband units!
  if (
    target.team === 'player' &&
    !target.isHero &&
    attacker &&
    attacker.team === 'enemy' &&
    hasBlessing(run, 'spiky_plates') &&
    dist(target.pos, attacker.pos) <= 2.8
  ) {
    attacker.hp = Math.max(0, attacker.hp - Math.round(rawDamage * 0.3));
    attacker.hitFlash = 0.12;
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
      ? 120
      : dead.kind === 'fortress_hq' || dead.kind === 'reactor_core'
        ? 80
        : dead.kind === 'outpost_hq' || dead.kind === 'siege_walker' || dead.kind === 'bunker'
          ? 32
          : dead.kind === 'sensor_turret' || dead.kind === 'shield_warden'
            ? 18
            : 11;
  const baseGlory =
    dead.kind === 'void_maw'
      ? 160
      : dead.kind === 'fortress_hq' || dead.kind === 'reactor_core'
        ? 90
        : dead.kind === 'outpost_hq' || dead.kind === 'siege_walker'
          ? 30
          : 10;

  const scrapGain = Math.max(4, Math.round(baseScrap * scrapMul));
  run.scrap += scrapGain;
  run.gloryPot += Math.round(baseGlory * (1 + run.tier * 0.25));

  pushVfx(run, {
    kind: 'explosion',
    pos: dead.pos,
    radius: dead.isStructure || dead.kind === 'void_maw' ? 2.6 : 1.1,
    duration: 0.45,
  });

  // Explosive Choppas blessing: melee kills explode!
  if (
    hasBlessing(run, 'explosive_choppas') &&
    killer &&
    killer.team === 'player' &&
    (killer.isHero || killer.kind === 'choppa')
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
  // Clamp point target inside ability range & map bounds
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
      .slice(0, 2);
    for (const f of foes) {
      dealDamage(run, f, Math.round(28 * abMul), hero);
      f.empDisabledTimer = Math.max(f.empDisabledTimer, 2.0);
      pushVfx(run, { kind: 'lightning', pos: origin, targetPos: f.pos, duration: 0.28 });
    }
  };

  // --- SLOT 4: WAR-GOD CALLDOWN (All 3 classes) ---
  if (slot === 4) {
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
      radius: spec.radius,
      coneHalfAngle: Math.PI,
      timer: 1.6,
      maxTimer: 1.6,
      damage: Math.round(230 * abMul),
      sourceId: hero.id,
    });
    announceWarGod(run, pickWarGodLine('calldown', run.nextId), 3.2);
    run.spellCooldowns[slot] = cd;
    return true;
  }

  // --- MEGA-BOSS KIT ---
  if (run.heroClass.id === 'megaboss') {
    if (slot === 0) {
      // BIG CHOPPA CLEAVE
      for (const e of run.units) {
        if (e.team === 'enemy' && e.hp > 0 && dist(hero.pos, e.pos) <= spec.radius) {
          dealDamage(run, e, Math.round(85 * abMul), hero);
        }
      }
      for (const c of run.cages) {
        if (!c.freed && dist(hero.pos, c.pos) <= spec.radius + 0.5) {
          damageCage(run, c, Math.round(85 * abMul));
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
      applyChainZap(hero.pos);
    } else if (slot === 1) {
      // WAAAGH! HORN
      for (const a of run.units) {
        if (a.team === 'player' && a.hp > 0 && dist(hero.pos, a.pos) <= spec.radius) {
          a.buffTimer = Math.max(a.buffTimer, 6.0);
          a.shield = Math.max(a.shield, a.isHero ? 90 : 40);
        }
      }
      pushVfx(run, {
        kind: 'waaagh',
        pos: hero.pos,
        radius: 5.5,
        text: 'WAAAGH!!',
        color: '#facc15',
        duration: 0.75,
      });
    } else if (slot === 2) {
      // HEADBUTT STUN
      for (const e of run.units) {
        if (e.team === 'enemy' && e.hp > 0 && dist(hero.pos, e.pos) <= spec.radius) {
          dealDamage(run, e, Math.round(52 * abMul), hero);
          e.stunTimer = Math.max(e.stunTimer, 3.5);
          if (!e.isStructure && e.kind !== 'void_maw') {
            const ang = Math.atan2(e.pos.y - hero.pos.y, e.pos.x - hero.pos.x);
            const nx = clamp(e.pos.x + Math.cos(ang) * 1.8, 2, run.map.width - 2);
            const ny = clamp(e.pos.y + Math.sin(ang) * 1.8, 2, run.map.height - 2);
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
        color: '#f59e0b',
        duration: 0.45,
      });
      applyChainZap(hero.pos);
    } else if (slot === 3) {
      // JUMP-PACK SLAM
      if (!isWalkable(run.map, Math.floor(target.x), Math.floor(target.y))) return false;
      hero.pos.x = target.x;
      hero.pos.y = target.y;
      hero.moveTarget = null;
      for (const e of run.units) {
        if (e.team === 'enemy' && e.hp > 0 && dist(hero.pos, e.pos) <= spec.radius) {
          dealDamage(run, e, Math.round(78 * abMul), hero);
          e.stunTimer = Math.max(e.stunTimer, 1.5);
        }
      }
      pushVfx(run, {
        kind: 'explosion',
        pos: hero.pos,
        radius: spec.radius,
        text: 'SLAM!!',
        color: '#f97316',
        duration: 0.5,
      });
      applyChainZap(hero.pos);
    }
  } else if (run.heroClass.id === 'kommando') {
    // --- PURPLE KOMMANDO KIT ---
    if (slot === 0) {
      // SNEAKY SNIPE (picks enemy closest to target point)
      const foe = run.units
        .filter((u) => u.team === 'enemy' && u.hp > 0 && dist(target, u.pos) <= 3.0)
        .sort((a, b) => dist(target, a.pos) - dist(target, b.pos))[0];
      const aimPos = foe ? foe.pos : target;
      if (foe) {
        dealDamage(run, foe, Math.round(145 * abMul), hero);
      }
      run.projectiles.push({
        id: run.nextId++,
        team: 'player',
        kind: 'snipe',
        from: { ...hero.pos },
        pos: { ...hero.pos },
        targetPos: { ...aimPos },
        speed: 48,
        damage: 0,
        splash: 0,
        color: '#c084fc',
        age: 0,
        maxAge: 0.25,
      });
      pushVfx(run, {
        kind: 'float_text',
        pos: aimPos,
        text: foe ? 'SNIPED!' : 'WHIFF!',
        color: '#d8b4fe',
        duration: 0.7,
      });
      applyChainZap(aimPos);
    } else if (slot === 1) {
      // LOOT & HIJACK (steals 1 non-structure, non-boss enemy!)
      const foe = run.units
        .filter(
          (u) =>
            u.team === 'enemy' &&
            u.hp > 0 &&
            !u.isStructure &&
            u.kind !== 'void_maw' &&
            dist(target, u.pos) <= 3.5,
        )
        .sort((a, b) => b.maxHp - a.maxHp)[0];
      if (!foe) return false;
      // Only 1 hijacked unit at a time
      for (const prev of run.units) {
        if (prev.team === 'player' && prev.kind === 'hijacked_walker' && prev.hp > 0) {
          prev.hp = 0;
        }
      }
      foe.team = 'player';
      (foe as { kind: WarbandUnitKind }).kind = 'hijacked_walker';
      foe.lifeTimer = 35;
      foe.hp = foe.maxHp;
      foe.attackTargetId = null;
      foe.moveTarget = { ...run.rallyPos };
      pushVfx(run, {
        kind: 'waaagh',
        pos: foe.pos,
        radius: 2.0,
        text: 'LOOTED!!',
        color: '#c084fc',
        duration: 0.9,
      });
    } else if (slot === 2) {
      // SMOKE-SQUIG EMP
      for (const e of run.units) {
        if (e.team === 'enemy' && e.hp > 0 && dist(target, e.pos) <= spec.radius) {
          e.empDisabledTimer = Math.max(e.empDisabledTimer, 4.8);
          e.stunTimer = Math.max(e.stunTimer, e.isStructure ? 4.8 : 3.2);
          dealDamage(run, e, Math.round(35 * abMul), hero);
        }
      }
      pushVfx(run, {
        kind: 'emp',
        pos: target,
        radius: spec.radius,
        text: 'SMOKE-SQUIG!',
        color: '#a855f7',
        duration: 0.65,
      });
      applyChainZap(target);
    } else if (slot === 3) {
      // PURPLE ROLL (Blink)
      if (!isWalkable(run.map, Math.floor(target.x), Math.floor(target.y))) return false;
      pushVfx(run, {
        kind: 'emp',
        pos: { ...hero.pos },
        radius: 1.2,
        color: '#a855f7',
        duration: 0.35,
      });
      hero.pos.x = target.x;
      hero.pos.y = target.y;
      hero.moveTarget = null;
      hero.cloakTimer = Math.max(hero.cloakTimer, 2.5);
      hero.cloaked = true;
      pushVfx(run, {
        kind: 'emp',
        pos: { ...hero.pos },
        radius: 1.5,
        text: 'POOF!',
        color: '#c084fc',
        duration: 0.45,
      });
    }
  } else {
    // --- SCRAP-MEK KIT ---
    if (slot === 0) {
      // KUSTOM ZAP-BLASTA (chain lightning up to 4 foes)
      const hits = run.units
        .filter((u) => u.team === 'enemy' && u.hp > 0 && dist(target, u.pos) <= spec.radius + 1.5)
        .sort((a, b) => dist(target, a.pos) - dist(target, b.pos))
        .slice(0, 4);
      let prevPos = hero.pos;
      for (const f of hits) {
        dealDamage(run, f, Math.round(68 * abMul), hero);
        f.empDisabledTimer = Math.max(f.empDisabledTimer, 1.8);
        pushVfx(run, { kind: 'lightning', pos: prevPos, targetPos: f.pos, duration: 0.35 });
        prevPos = f.pos;
      }
      if (hits.length === 0) {
        pushVfx(run, { kind: 'lightning', pos: hero.pos, targetPos: target, duration: 0.3 });
      }
      applyChainZap(target);
    } else if (slot === 1) {
      // DROP GROT-TURRET (max 2 active)
      if (!isWalkable(run.map, Math.floor(target.x), Math.floor(target.y))) return false;
      const existing = run.units.filter(
        (u) => u.team === 'player' && u.kind === 'grot_turret' && u.hp > 0,
      );
      if (existing.length >= 2 && existing[0]) {
        existing[0].hp = 0;
      }
      run.units.push(makeGrotTurret(run, target));
      pushVfx(run, {
        kind: 'drop_pod',
        pos: target,
        radius: 1.6,
        text: 'TURRET UP!',
        color: '#38bdf8',
        duration: 0.6,
      });
    } else if (slot === 2) {
      // DUCT-TAPE REPAIR WAVE
      for (const a of run.units) {
        if (a.team === 'player' && a.hp > 0 && dist(hero.pos, a.pos) <= spec.radius) {
          a.hp = Math.min(a.maxHp, a.hp + Math.round(85 * abMul));
          a.buffTimer = Math.max(a.buffTimer, 5.0);
        }
      }
      pushVfx(run, {
        kind: 'heal',
        pos: hero.pos,
        radius: 6.0,
        text: 'DUCT-TAPED!!',
        color: '#4ade80',
        duration: 0.7,
      });
    } else if (slot === 3) {
      // TELLY-HOP + SQUIG-MINE
      if (!isWalkable(run.map, Math.floor(target.x), Math.floor(target.y))) return false;
      const oldPos = { ...hero.pos };
      hero.pos.x = target.x;
      hero.pos.y = target.y;
      hero.moveTarget = null;
      // Squig-Mine blasts enemies at oldPos!
      for (const e of run.units) {
        if (e.team === 'enemy' && e.hp > 0 && dist(oldPos, e.pos) <= spec.radius + 0.5) {
          dealDamage(run, e, Math.round(80 * abMul), hero);
          e.stunTimer = Math.max(e.stunTimer, 1.5);
        }
      }
      pushVfx(run, {
        kind: 'explosion',
        pos: oldPos,
        radius: 2.5,
        text: 'SQUIG BOOM!',
        color: '#38bdf8',
        duration: 0.5,
      });
      applyChainZap(oldPos);
    }
  }

  run.spellCooldowns[slot] = cd;
  return true;
}

function damageCage(
  run: CrusadeRunState,
  cage: CrusadeRunState['cages'][number],
  dmg: number,
): void {
  if (cage.freed || dmg <= 0) return;
  cage.hp = Math.max(0, cage.hp - dmg);
  if (cage.hp === 0) {
    cage.freed = true;
    run.cagesFreed += 1;
    run.gloryPot += 40;
    for (let i = 0; i < cage.grantCount; i++) {
      const u = makeWarbandUnit(run, cage.grantKind, {
        x: cage.pos.x + (i - (cage.grantCount - 1) / 2) * 1.0,
        y: cage.pos.y + 0.6,
      });
      run.units.push(u);
    }
    pushVfx(run, {
      kind: 'drop_pod',
      pos: cage.pos,
      radius: 2.4,
      text: `FREED ${cage.grantKind.toUpperCase()}!`,
      color: '#4ade80',
      duration: 1.0,
    });
    announceWarGod(run, pickWarGodLine('cageFreed', run.nextId), 3.5);
  }
}

// =============================================================================
// Core 60 Hz Simulation Step
// =============================================================================

function moveUnitToward(run: CrusadeRunState, u: CrusadeUnit, target: Vec2, dt: number): void {
  const dx = target.x - u.pos.x;
  const dy = target.y - u.pos.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.08) return;
  const effSpeed = u.speed * (u.buffTimer > 0 ? 1.35 : 1);
  const step = Math.min(d, effSpeed * dt);
  u.heading = Math.atan2(dy, dx);
  const nx = u.pos.x + (dx / d) * step;
  const ny = u.pos.y + (dy / d) * step;

  // Slide cleanly around cliffs/chasms/walls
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
    // Melee attack (direct hit!)
    dealDamage(run, target, dmg, attacker);
    pushVfx(run, {
      kind: 'scorch',
      pos: target.pos,
      radius: 0.7,
      color: attacker.team === 'player' ? '#facc15' : '#ef4444',
      duration: 0.18,
    });
    return;
  }

  let pKind: ProjectileKind = 'dakka';
  let color = attacker.team === 'player' ? '#facc15' : '#ef4444';
  let splash = 0;
  if (attacker.kind === 'burna') {
    pKind = 'flame';
    color = '#f97316';
    splash = 1.6;
  } else if (attacker.kind === 'scrapmek') {
    pKind = 'zap';
    color = '#38bdf8';
  } else if (attacker.kind === 'kommando') {
    pKind = 'snipe';
    color = '#c084fc';
  } else if (attacker.kind === 'siege_walker' || attacker.kind === 'hijacked_walker') {
    pKind = 'shell';
    color = '#fb923c';
    splash = 2.0;
  } else if (attacker.kind === 'void_maw') {
    pKind = 'acid';
    color = '#4ade80';
    splash = 1.8;
  }

  run.projectiles.push({
    id: run.nextId++,
    team: attacker.team,
    kind: pKind,
    from: { ...attacker.pos },
    pos: { ...attacker.pos },
    targetPos: { ...target.pos },
    speed: pKind === 'shell' ? 14 : 22,
    damage: dmg,
    splash,
    color,
    age: 0,
    maxAge: 1.4,
  });
}

function stepVoidMawBoss(run: CrusadeRunState, boss: CrusadeUnit, dt: number): void {
  const hero = getCrusadeHero(run);
  if (!hero) return;
  const distToHero = dist(boss.pos, hero.pos);
  if (distToHero > 16) return;

  boss.bossAttackTimer -= dt;
  if (boss.bossAttackTimer > 0) return;

  const cycle = boss.bossCycle % 3;
  boss.bossCycle += 1;
  const angleToHero = Math.atan2(hero.pos.y - boss.pos.y, hero.pos.x - boss.pos.x);
  boss.heading = angleToHero;
  boss.attackAnimTimer = 0.55;

  if (cycle === 0) {
    // Telegraphed Acid Cone Spit
    run.telegraphs.push({
      id: run.nextId++,
      kind: 'boss_cone',
      team: 'enemy',
      pos: { ...boss.pos },
      dir: angleToHero,
      radius: 8.5,
      coneHalfAngle: 0.48,
      timer: 1.55,
      maxTimer: 1.55,
      damage: Math.round(78 * (1 + run.tier * 0.15)),
      sourceId: boss.id,
    });
    boss.bossAttackTimer = 5.2;
  } else if (cycle === 1) {
    // Telegraphed Burrow Tremor Slam right under the Hero!
    run.telegraphs.push({
      id: run.nextId++,
      kind: 'boss_burrow',
      team: 'enemy',
      pos: { ...hero.pos },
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
    // 120° Tail Sweep + Spawn 2 Void Brood adds!
    run.telegraphs.push({
      id: run.nextId++,
      kind: 'boss_sweep',
      team: 'enemy',
      pos: { ...boss.pos },
      dir: angleToHero,
      radius: 6.5,
      coneHalfAngle: 1.05,
      timer: 1.6,
      maxTimer: 1.6,
      damage: Math.round(72 * (1 + run.tier * 0.15)),
      sourceId: boss.id,
    });
    const broodAlive = run.units.filter((u) => u.kind === 'void_brood' && u.hp > 0).length;
    if (broodAlive < 4) {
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
    boss.bossAttackTimer = 5.8;
  }
}

export function stepCrusade(run: CrusadeRunState, meta: CrusadeMetaState, dt: number): void {
  if (run.phase !== 'playing') return;
  const clampedDt = Math.min(0.05, Math.max(0, dt));
  run.missionTime += clampedDt;
  run.totalTime += clampedDt;

  if (run.warGodTimer > 0) run.warGodTimer = Math.max(0, run.warGodTimer - clampedDt);
  for (let i = 0; i < 5; i++) {
    run.spellCooldowns[i] = Math.max(0, (run.spellCooldowns[i] ?? 0) - clampedDt);
  }

  // 1. Update Cloaking & Detector Grid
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
      u.detected = wantsCloak && activeDetectors.some((d) => dist(u.pos, d.pos) <= d.detectRadius);
      u.cloaked = wantsCloak && !u.detected;
    }
  }

  // 2. Hero Out-of-Combat Regen (Too Angry to Die quirk + mild base recovery near Camp/Outpost)
  const hero = getCrusadeHero(run);
  if (hero) {
    const quirkRegen = run.heroCandidate?.quirk.outOfCombatRegen ?? 0;
    const nearFriendlyDrop =
      dist(hero.pos, run.campPos) <= 4.5 ||
      run.outposts.some((o) => o.captured && dist(hero.pos, o.pos) <= 4.5);
    const enemyNearby = run.units.some(
      (e) => e.team === 'enemy' && e.hp > 0 && dist(hero.pos, e.pos) <= 7.0,
    );
    const regenRate = (nearFriendlyDrop ? 12 : 0) + (!enemyNearby ? quirkRegen : 0);
    if (regenRate > 0) {
      hero.hp = Math.min(hero.maxHp, hero.hp + regenRate * clampedDt);
    }
  }

  // 3. Auto-Collect Scrap Drops (generous magnetic radius around Hero & Warband!)
  const scrapMul = run.heroCandidate?.quirk.scrapMul ?? 1;
  for (let i = run.scrapDrops.length - 1; i >= 0; i--) {
    const s = run.scrapDrops[i];
    if (!s) continue;
    s.age += clampedDt;
    const collector = run.units.find(
      (u) => u.team === 'player' && u.hp > 0 && dist(u.pos, s.pos) <= 4.0,
    );
    if (collector) {
      const gain = Math.max(5, Math.round(s.amount * scrapMul));
      run.scrap += gain;
      pushVfx(run, {
        kind: 'float_text',
        pos: s.pos,
        text: `+${gain}⚙`,
        color: '#facc15',
        duration: 0.75,
      });
      run.scrapDrops.splice(i, 1);
    }
  }

  // 4. Outpost Captures & Turbo-Grot Outpost Pulses
  for (const o of run.outposts) {
    if (!o.captured) {
      const guardsAlive = run.units.some(
        (e) => e.team === 'enemy' && e.hp > 0 && dist(e.pos, o.pos) <= o.radius + 1.5,
      );
      const orcNear = run.units.some(
        (p) => p.team === 'player' && p.hp > 0 && dist(p.pos, o.pos) <= o.radius,
      );
      if (!guardsAlive && orcNear) {
        o.captured = true;
        run.outpostsCaptured += 1;
        run.scrap += 30;
        run.gloryPot += 55;
        pushVfx(run, {
          kind: 'waaagh',
          pos: o.pos,
          radius: 4.5,
          text: `${o.name} CAPTURED!`,
          color: '#4ade80',
          duration: 1.2,
        });
        announceWarGod(run, pickWarGodLine('outpostCaptured', run.outpostsCaptured), 4.0);
      }
    } else if (hasBlessing(run, 'turbo_grots')) {
      o.healPulseTimer += clampedDt;
      if (o.healPulseTimer >= 15) {
        o.healPulseTimer = 0;
        run.scrap += 12;
        for (const p of run.units) {
          if (p.team === 'player' && p.hp > 0 && dist(p.pos, o.pos) <= 6.5) {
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

  // 5. Unit AI & Combat (Hero, Warband Banner Boyz, Iron Directorate, Void-Maw Boss)
  const aggroBonus = run.heroCandidate?.quirk.aggroBonus ?? 0;
  for (const u of run.units) {
    if (u.hp <= 0 || u.stunTimer > 0) continue;

    if (u.team === 'player') {
      if (u.isHero) {
        // Hero AI: pursue attackTargetId or moveTarget, or auto-engage nearby foes when idle
        let targetEnemy =
          u.attackTargetId !== null
            ? run.units.find((e) => e.id === u.attackTargetId && e.team === 'enemy' && e.hp > 0)
            : undefined;
        if (!targetEnemy && !u.moveTarget) {
          targetEnemy = run.units
            .filter((e) => e.team === 'enemy' && e.hp > 0 && dist(u.pos, e.pos) <= u.range + 1.5)
            .sort((a, b) => dist(u.pos, a.pos) - dist(u.pos, b.pos))[0];
        }
        if (targetEnemy) {
          if (dist(u.pos, targetEnemy.pos) <= u.range + targetEnemy.radius) {
            if (u.attackCooldown <= 0) {
              fireWeapon(run, u, targetEnemy);
              u.attackCooldown = u.maxAttackCooldown * (u.buffTimer > 0 ? 0.72 : 1);
            }
          } else {
            moveUnitToward(run, u, targetEnemy.pos, clampedDt);
          }
        } else {
          // Check if tapping a nearby cage
          const nearCage = run.cages.find(
            (c) => !c.freed && dist(u.pos, c.pos) <= Math.max(2.2, u.range),
          );
          if (nearCage && u.attackCooldown <= 0) {
            u.heading = Math.atan2(nearCage.pos.y - u.pos.y, nearCage.pos.x - u.pos.x);
            u.attackAnimTimer = 0.28;
            damageCage(run, nearCage, u.damage);
            u.attackCooldown = u.maxAttackCooldown;
          }
          if (u.moveTarget) {
            if (dist(u.pos, u.moveTarget) <= 0.3) u.moveTarget = null;
            else moveUnitToward(run, u, u.moveTarget, clampedDt);
          }
        }
      } else {
        // Warband Unit AI (obeys BannerMode: FOLLOW / CHARGE / HOLD + Rally Flag!)
        const anchor = run.bannerMode === 'follow' && hero ? hero.pos : run.rallyPos;
        const leash = run.bannerMode === 'hold' ? 4.5 : run.bannerMode === 'charge' ? 14 : 7.5;
        const enemy = run.units
          .filter(
            (e) =>
              e.team === 'enemy' && e.hp > 0 && dist(u.pos, e.pos) <= Math.max(u.range + 3, leash),
          )
          .sort((a, b) => dist(u.pos, a.pos) - dist(u.pos, b.pos))[0];

        if (u.isStructure) {
          if (enemy && dist(u.pos, enemy.pos) <= u.range + enemy.radius && u.attackCooldown <= 0) {
            fireWeapon(run, u, enemy);
            u.attackCooldown = u.maxAttackCooldown;
          }
          continue;
        }

        if (enemy && (run.bannerMode !== 'hold' || dist(u.pos, anchor) <= 5.5)) {
          if (dist(u.pos, enemy.pos) <= u.range + enemy.radius) {
            if (u.attackCooldown <= 0) {
              fireWeapon(run, u, enemy);
              u.attackCooldown = u.maxAttackCooldown * (u.buffTimer > 0 ? 0.72 : 1);
            }
          } else {
            moveUnitToward(run, u, enemy.pos, clampedDt);
          }
        } else {
          // Also smash nearby cages automatically!
          const cage = run.cages.find((c) => !c.freed && dist(u.pos, c.pos) <= u.range + 2.5);
          if (cage) {
            if (dist(u.pos, cage.pos) <= u.range + 0.8 && u.attackCooldown <= 0) {
              u.heading = Math.atan2(cage.pos.y - u.pos.y, cage.pos.x - u.pos.x);
              u.attackAnimTimer = 0.28;
              damageCage(run, cage, u.damage);
              u.attackCooldown = u.maxAttackCooldown;
            } else {
              moveUnitToward(run, u, cage.pos, clampedDt);
            }
          } else if (dist(u.pos, anchor) > 2.2) {
            moveUnitToward(run, u, anchor, clampedDt);
          }
        }
      }
    } else {
      // ENEMY AI (Iron Directorate + Void-Maw Boss!)
      if (u.kind === 'void_maw') {
        stepVoidMawBoss(run, u, clampedDt);
      }

      const sightRange = Math.max(u.range + 2.5, 8.5) + aggroBonus;
      const targetPlayer = run.units
        .filter(
          (p) => p.team === 'player' && p.hp > 0 && !p.cloaked && dist(u.pos, p.pos) <= sightRange,
        )
        .sort((a, b) => dist(u.pos, a.pos) - dist(u.pos, b.pos))[0];

      if (targetPlayer) {
        if (dist(u.pos, targetPlayer.pos) <= u.range + targetPlayer.radius) {
          if (u.attackCooldown <= 0) {
            fireWeapon(run, u, targetPlayer);
            u.attackCooldown = u.maxAttackCooldown;
          }
        } else if (!u.isStructure && u.speed > 0) {
          moveUnitToward(run, u, targetPlayer.pos, clampedDt);
        }
      } else if (u.patrolA && u.patrolB && !u.isStructure) {
        const dest = u.patrolForward ? u.patrolB : u.patrolA;
        if (dist(u.pos, dest) <= 0.5) u.patrolForward = !u.patrolForward;
        else moveUnitToward(run, u, dest, clampedDt);
      } else if (u.moveTarget && !u.isStructure) {
        if (dist(u.pos, u.moveTarget) <= 0.6) u.moveTarget = null;
        else moveUnitToward(run, u, u.moveTarget, clampedDt);
      }
    }
  }

  // 6. Soft Unit Separation (keeps Warband & Troopers readable without stacking)
  const mobile = run.units.filter((u) => u.hp > 0 && !u.isStructure);
  for (let i = 0; i < mobile.length; i++) {
    const a = mobile[i];
    if (!a) continue;
    for (let j = i + 1; j < mobile.length; j++) {
      const b = mobile[j];
      if (!b) continue;
      const dx = b.pos.x - a.pos.x;
      const dy = b.pos.y - a.pos.y;
      const d = Math.hypot(dx, dy);
      const minD = (a.radius + b.radius) * 0.85;
      if (d > 0.001 && d < minD) {
        const push = (minD - d) * 0.35;
        const px = (dx / d) * push;
        const py = (dy / d) * push;
        if (isWalkable(run.map, Math.floor(a.pos.x - px), Math.floor(a.pos.y - py))) {
          a.pos.x -= px;
          a.pos.y -= py;
        }
        if (isWalkable(run.map, Math.floor(b.pos.x + px), Math.floor(b.pos.y + py))) {
          b.pos.x += px;
          b.pos.y += py;
        }
      }
    }
  }

  // 7. Periodic Directorate Counter-Patrols (pushback so stalling fails!)
  run.enemyWaveTimer -= clampedDt;
  if (run.enemyWaveTimer <= 0) {
    run.enemyWaveTimer = Math.max(16, 26 - run.tier * 2);
    const enemyAlive = run.units.filter((u) => u.team === 'enemy' && u.hp > 0).length;
    if (enemyAlive < 24) {
      const origin = run.enemyWaveOrigin;
      const t1 = makeEnemyUnit(
        run.nextId++,
        'tin_trooper',
        { x: origin.x - 1, y: origin.y },
        run.tier,
      );
      const t2 = makeEnemyUnit(
        run.nextId++,
        'tin_trooper',
        { x: origin.x + 1, y: origin.y },
        run.tier,
      );
      const marchDest = hero ? { ...hero.pos } : { ...run.campPos };
      t1.moveTarget = marchDest;
      t2.moveTarget = marchDest;
      run.units.push(t1, t2);
    }
  }

  // 8. Step Projectiles
  for (let i = run.projectiles.length - 1; i >= 0; i--) {
    const p = run.projectiles[i];
    if (!p) continue;
    p.age += clampedDt;
    const dx = p.targetPos.x - p.pos.x;
    const dy = p.targetPos.y - p.pos.y;
    const d = Math.hypot(dx, dy);
    const step = p.speed * clampedDt;
    if (d <= step || p.age >= p.maxAge) {
      if (p.damage > 0) {
        const hitRadius = Math.max(0.95, p.splash);
        for (const u of run.units) {
          if (u.hp <= 0 || u.team === p.team) continue;
          if (dist(p.targetPos, u.pos) <= hitRadius + u.radius) {
            dealDamage(run, u, p.damage, null);
            if (p.splash <= 0) break;
          }
        }
        if (p.splash > 0) {
          pushVfx(run, { kind: 'explosion', pos: p.targetPos, radius: p.splash, duration: 0.35 });
        }
      }
      run.projectiles.splice(i, 1);
    } else {
      p.pos.x += (dx / d) * step;
      p.pos.y += (dy / d) * step;
    }
  }

  // 9. Step Ground Telegraphs (War-God Calldowns & Void-Maw Boss Attacks!)
  for (let i = run.telegraphs.length - 1; i >= 0; i--) {
    const t = run.telegraphs[i];
    if (!t) continue;
    t.timer -= clampedDt;
    if (t.timer <= 0) {
      const source = run.units.find((u) => u.id === t.sourceId) ?? null;
      for (const u of run.units) {
        if (u.hp <= 0 || u.team === t.team) continue;
        const d = dist(t.pos, u.pos);
        if (d > t.radius + u.radius) continue;
        if (t.coneHalfAngle < Math.PI - 0.05) {
          const ang = Math.atan2(u.pos.y - t.pos.y, u.pos.x - t.pos.x);
          if (Math.abs(normalizeAngle(ang - t.dir)) > t.coneHalfAngle) continue;
        }
        dealDamage(run, u, t.damage, source);
      }

      if (t.team === 'player') {
        // War-God Calldown impact!
        pushVfx(run, {
          kind: 'meteor',
          pos: t.pos,
          radius: t.radius,
          text: 'KABOOM!!',
          color: '#facc15',
          duration: 0.9,
        });
        if (t.kind === 'junk_heap') {
          run.scrap += 45;
          pushVfx(run, {
            kind: 'float_text',
            pos: t.pos,
            text: '+45⚙ SCRAP!',
            color: '#facc15',
            duration: 1.0,
          });
        }
        if (hasBlessing(run, 'overcharged_rok')) {
          for (let k = 0; k < 2; k++) {
            run.units.push(
              makeWarbandUnit(run, 'choppa', { x: t.pos.x + (k ? 0.9 : -0.9), y: t.pos.y }),
            );
          }
        }
      } else {
        // Boss telegraph impact!
        if (t.kind === 'boss_burrow' && source && source.hp > 0) {
          if (isWalkable(run.map, Math.floor(t.pos.x), Math.floor(t.pos.y))) {
            source.pos.x = t.pos.x;
            source.pos.y = t.pos.y;
          }
        }
        pushVfx(run, {
          kind: 'explosion',
          pos: t.pos,
          radius: t.kind === 'boss_cone' ? 3.0 : t.radius,
          color: '#4ade80',
          duration: 0.65,
        });
      }
      run.telegraphs.splice(i, 1);
    }
  }

  // 10. Step VFX & prune dead units
  for (let i = run.vfx.length - 1; i >= 0; i--) {
    const v = run.vfx[i];
    if (!v) continue;
    v.age += clampedDt;
    if (v.age >= v.duration) run.vfx.splice(i, 1);
  }
  run.units = run.units.filter((u) => u.hp > 0);

  // 11. Check Defeat (Hero dies -> Roguelite Reincarnation!) or Mission Victory!
  const aliveHero = getCrusadeHero(run);
  if (!aliveHero) {
    run.deathRoast = pickWarGodLine('deathRoast', run.seed + Math.floor(run.totalTime * 10));
    run.bankedGlory = bankCrusadeResult(meta, run.gloryPot, false, run.tier);
    run.phase = 'defeat';
    return;
  }

  const missionWon =
    run.missionIndex === 0
      ? !run.units.some((u) => u.kind === 'fortress_hq' && u.hp > 0)
      : run.missionIndex === 1
        ? !run.units.some((u) => u.kind === 'reactor_core' && u.hp > 0)
        : !run.units.some((u) => u.kind === 'void_maw' && u.hp > 0);

  if (missionWon) {
    run.gloryPot += 85 + run.missionIndex * 45;
    if (run.missionIndex >= 2) {
      run.bankedGlory = bankCrusadeResult(meta, run.gloryPot, true, run.tier);
      run.warGodLine = pickWarGodLine('victory', run.seed);
      run.phase = 'victory';
    } else {
      run.intermissionOffer = rollIntermissionBlessings(run);
      run.warGodLine = 'SECTOR KRUMPED!! PICK A WAR-GOD BLESSIN’ FER DA NEXT ROUND!!';
      run.phase = 'intermission';
    }
  }
}
