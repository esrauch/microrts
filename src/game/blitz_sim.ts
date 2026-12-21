/**
 * Pure Headless Fixed-Timestep Simulation for CHOPPA BLITZ —
 * Portrait (18x24) Fruit Ninja x Hades x Genji Space Orc Berserker Slasher.
 * Strictly zero Canvas/DOM/WebAudio dependencies so it stays 100% deterministic & testable.
 */
import {
  ASPECT_META,
  BLITZ_BOONS,
  BOON_MAP,
  computeStatsSnapshot,
  formatNum,
  getChamberGoldScale,
  getChamberHpScale,
  rollDraftOptions,
  rollRarity,
} from './blitz_boons';
import { ARENA_H, ARENA_W, BLITZ_CHAMBERS, buildBlitzBoss, TOTAL_CHAMBERS } from './blitz_chambers';
import type {
  BlitzAudioEvent,
  BlitzBoss,
  BlitzComputedStats,
  BlitzEnemy,
  BlitzProp,
  BlitzRunState,
  BoonAspect,
  BoonId,
  BoonRarity,
  DeathKind,
  DoorOption,
  EnemyArchetype,
  ShopItem,
  SwipePreview,
  SwipePreviewTarget,
  Vec2,
} from './blitz_types';

const MIN_SWIPE_LEN = 3.6;
const MAX_SWIPE_LEN = 11.5;
const WORLD_TIME_SCALE = 0.8; // Calmer, more deliberate tactical tempo
const BASE_SWIPE_CD = 0.34;
const WAAAGH_SWIPE_CD = 0.22;
const BASE_PIP_REGEN = 1 / 1.15; // 1.15s per pip so Kill/Deflect resets truly matter!
const BASE_FOCUS_MAX = 1.3;
const BASE_FOCUS_REGEN = 0.85;
const MAX_SPLATTERS = 48;
const MAX_PARTICLES = 150;
const MAX_VFX = 64;
const MAX_CORPSES = 24;

// =============================================================================
// Deterministic PRNG & Math Helpers
// =============================================================================

function nextRand(run: BlitzRunState): number {
  let t = (run.rngState + 0x6d2b79f5) | 0;
  run.rngState = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clampArena(pos: Vec2): Vec2 {
  return {
    x: clamp(pos.x, 1.2, ARENA_W - 1.2),
    y: clamp(pos.y, 1.3, ARENA_H - 1.2),
  };
}

function hasBoon(run: BlitzRunState, id: BoonId): boolean {
  return run.boons.includes(id);
}

export function computeOrcStats(run: BlitzRunState): BlitzComputedStats {
  return computeStatsSnapshot({
    hp: run.orc.hp,
    maxHp: run.orc.maxHp,
    teef: run.teef,
    chamberIndex: run.chamberIndex,
    boons: run.boons,
    boonLevels: run.boonLevels,
    boonRarities: run.boonRarities,
  });
}

export function previewStatsWithBoon(
  run: BlitzRunState,
  boonId: BoonId,
  rarity: BoonRarity,
  isUpgrade: boolean,
): BlitzComputedStats {
  const nextBoons = run.boons.includes(boonId) ? [...run.boons] : [...run.boons, boonId];
  const nextLevels: Partial<Record<BoonId, number>> = { ...run.boonLevels };
  const nextRarities: Partial<Record<BoonId, BoonRarity>> = { ...run.boonRarities };
  if (isUpgrade || run.boons.includes(boonId)) {
    nextLevels[boonId] = Math.min(3, (nextLevels[boonId] ?? 1) + 1);
  } else {
    nextLevels[boonId] = 1;
    nextRarities[boonId] = rarity;
  }
  let hp = run.orc.hp;
  let maxHp = run.orc.maxHp;
  if (boonId === 'iron_hide' && !nextBoons.includes('blood_drunk')) {
    maxHp += 2;
    hp = Math.min(maxHp, hp + 2);
  } else if (boonId === 'blood_drunk') {
    maxHp = Math.min(maxHp, 3);
    hp = Math.min(hp, 3);
  } else if (boonId === 'greed_choppa' && hp > 1) {
    hp -= 1;
  }
  return computeStatsSnapshot({
    hp,
    maxHp,
    teef: run.teef,
    chamberIndex: run.chamberIndex,
    boons: nextBoons,
    boonLevels: nextLevels,
    boonRarities: nextRarities,
  });
}

function addTeef(run: BlitzRunState, baseAmount: number): void {
  let mult = getChamberGoldScale(run.chamberIndex);
  if (hasBoon(run, 'glass_berserker')) mult *= 1.35;
  if (hasBoon(run, 'greed_choppa')) mult *= 1.5;
  run.teef += Math.max(1, Math.round(baseAmount * mult));
}

/**
 * Applies Fire / Lightning / AoE proc damage respecting enemy defenses:
 * - Active Aegis Repulsor 360° Dome = IMMUNE (0 dmg) until shattered by Parry / Coil / WAAAGH!!
 * - Active Shield-Warden Front Shield = 80% elemental resistance until flanked or shattered!
 */
function damageEnemyElemental(
  run: BlitzRunState,
  enemy: BlitzEnemy,
  rawAmount: number,
  deathKind: DeathKind,
): boolean {
  if (run.phase !== 'playing' || enemy.hp <= 0) return false;
  const pierce = run.orc.waaaghTimer > 0;
  if (enemy.repulsorBubble && !pierce) {
    spawnParticles(run, enemy.pos, 5, '#e879f9', '#38bdf8', 2, 7, 1.5, 3, 0.1, 0.25, true);
    return false;
  }
  if (enemy.shieldFront && !pierce) {
    spawnParticles(run, enemy.pos, 4, '#38bdf8', '#facc15', 2, 6, 1.5, 2.5, 0.1, 0.22, true);
    return damageEnemy(run, enemy, Math.max(1, Math.round(rawAmount * 0.1)), 0, deathKind);
  }
  return damageEnemy(run, enemy, rawAmount, 0, deathKind);
}

/** Unified ⚡ Lightning M–N Chain-Jump strike! Skips immune Repulsor Domes & resists Front Shields. */
function triggerChainLightning(
  run: BlitzRunState,
  origin: Vec2,
  dmg: number,
  minJumps: number,
  maxJumps: number,
  color = '#38bdf8',
): number {
  const totalJumps = minJumps + Math.floor(nextRand(run) * Math.max(1, maxJumps - minJumps + 1));
  const pierce = run.orc.waaaghTimer > 0;
  let curPos = { ...origin };
  const hitIds = new Set<number>();
  let kills = 0;

  for (let step = 0; step < totalJumps; step++) {
    let bestEnemy: BlitzEnemy | null = null;
    let bestD = Infinity;
    for (const e of run.enemies) {
      if (e.hp <= 0 || hitIds.has(e.id)) continue;
      if (e.repulsorBubble && !pierce) continue;
      const d = dist(curPos, e.pos);
      if (d <= 8.5 && d < bestD) {
        bestD = d;
        bestEnemy = e;
      }
    }
    if (bestEnemy) {
      hitIds.add(bestEnemy.id);
      pushVfx(run, {
        kind: 'lightning',
        pos: { ...curPos },
        targetPos: { ...bestEnemy.pos },
        color,
        duration: 0.28,
      });
      curPos = { ...bestEnemy.pos };
      if (damageEnemyElemental(run, bestEnemy, dmg, 'electrocute')) kills += 1;
    } else if (run.boss && run.boss.hp > 0 && !hitIds.has(run.boss.id)) {
      hitIds.add(run.boss.id);
      pushVfx(run, {
        kind: 'lightning',
        pos: { ...curPos },
        targetPos: { ...run.boss.pos },
        color,
        duration: 0.28,
      });
      curPos = { ...run.boss.pos };
      if (damageBoss(run, dmg, 'electrocute')) kills += 1;
    } else {
      break;
    }
  }
  return kills;
}

/** Unified 🔥 Fire AoE explosion! Respects Repulsor Dome immunity & Shield-Warden resistance. */
function triggerFireAoE(
  run: BlitzRunState,
  center: Vec2,
  dmg: number,
  radius: number,
  ignoreEnemyId: number | null = null,
): number {
  pushVfx(run, {
    kind: 'explosion',
    pos: { ...center },
    radius,
    color: '#f97316',
    duration: 0.42,
  });
  let kills = 0;
  for (let i = run.mines.length - 1; i >= 0; i--) {
    const m = run.mines[i];
    if (m && dist(center, m.pos) <= radius + 0.35) {
      pushFloatText(run, m.pos, 'MINE CLEARED!', '#4ade80');
      run.mines.splice(i, 1);
    }
  }
  for (const other of run.enemies) {
    if (
      other.hp > 0 &&
      other.id !== ignoreEnemyId &&
      dist(center, other.pos) <= radius + other.radius
    ) {
      if (damageEnemyElemental(run, other, dmg, 'incinerate')) kills += 1;
    }
  }
  if (run.boss && run.boss.hp > 0 && dist(center, run.boss.pos) <= radius + run.boss.radius) {
    if (damageBoss(run, dmg, 'incinerate')) kills += 1;
  }
  return kills;
}

function emitAudio(run: BlitzRunState, ev: BlitzAudioEvent): void {
  run.audioEvents.push(ev);
}

function pushShake(run: BlitzRunState, intensity: number): void {
  if (intensity > run.shakeIntensity) run.shakeIntensity = Math.min(18, intensity);
}

function pushBanner(run: BlitzRunState, text: string, color: string, duration = 2.6): void {
  run.bannerText = text;
  run.bannerColor = color;
  run.bannerTimer = duration;
}

function pushCallout(run: BlitzRunState, text: string, color: string, duration = 1.35): void {
  const existing = run.calloutRail.find((c) => c.text === text && c.age < 0.35);
  if (existing) {
    existing.age = 0;
    return;
  }
  run.calloutRail.push({
    id: run.nextId++,
    text,
    color,
    age: 0,
    duration,
  });
  if (run.calloutRail.length > 2) {
    run.calloutRail.shift();
  }
}

function pushVfx(run: BlitzRunState, vfx: Omit<BlitzRunState['vfx'][number], 'id' | 'age'>): void {
  if (run.vfx.length >= MAX_VFX) run.vfx.shift();
  run.vfx.push({ ...vfx, id: run.nextId++, age: 0 });
}

function pushFloatText(
  run: BlitzRunState,
  pos: Vec2,
  text: string,
  color: string,
  big = false,
): void {
  pushVfx(run, {
    kind: 'float_text',
    pos: { x: pos.x, y: pos.y - 0.5 },
    color,
    text,
    big,
    duration: big ? 1.15 : 0.85,
  });
}

function pushSplatter(
  run: BlitzRunState,
  x: number,
  y: number,
  radius: number,
  color: string,
  kind: 'blood' | 'scorch' | 'crater',
): void {
  if (run.splatters.length >= MAX_SPLATTERS) run.splatters.shift();
  run.splatters.push({
    id: run.nextId++,
    x,
    y,
    radius,
    color,
    kind,
    seed: Math.floor(nextRand(run) * 9999),
  });
}

function pushCorpse(
  run: BlitzRunState,
  pos: Vec2,
  vx: number,
  vy: number,
  angle: number,
  kind: DeathKind,
): void {
  if (run.corpses.length >= MAX_CORPSES) run.corpses.shift();
  run.corpses.push({
    id: run.nextId++,
    x: pos.x,
    y: pos.y,
    vx,
    vy,
    angle,
    kind,
    age: 0,
    duration: 1.05,
  });
}

function spawnParticles(
  run: BlitzRunState,
  pos: Vec2,
  count: number,
  color1: string,
  color2: string,
  spdMin: number,
  spdMax: number,
  sizeMin: number,
  sizeMax: number,
  lifeMin: number,
  lifeMax: number,
  additive = false,
): void {
  for (let i = 0; i < count; i++) {
    if (run.particles.length >= MAX_PARTICLES) run.particles.shift();
    const ang = nextRand(run) * Math.PI * 2;
    const spd = spdMin + nextRand(run) * (spdMax - spdMin);
    run.particles.push({
      id: run.nextId++,
      x: pos.x + (nextRand(run) - 0.5) * 0.35,
      y: pos.y + (nextRand(run) - 0.5) * 0.35,
      z: 0.2 + nextRand(run) * 0.45,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      vz: 2.5 + nextRand(run) * 5.0,
      color: i % 2 === 0 ? color1 : color2,
      size: sizeMin + nextRand(run) * (sizeMax - sizeMin),
      age: 0,
      life: lifeMin + nextRand(run) * (lifeMax - lifeMin),
      additive,
    });
  }
}

/** Closest point parameter t in [0, 1] and distance from point p to segment a->b. */
function pointToSegment(p: Vec2, a: Vec2, b: Vec2): { t: number; dist: number; closest: Vec2 } {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) {
    return { t: 0, dist: dist(p, a), closest: { ...a } };
  }
  const t = clamp(((p.x - a.x) * vx + (p.y - a.y) * vy) / lenSq, 0, 1);
  const cx = a.x + vx * t;
  const cy = a.y + vy * t;
  return { t, dist: Math.hypot(p.x - cx, p.y - cy), closest: { x: cx, y: cy } };
}

function pushOutOfPillars(pos: Vec2, radius: number, props: readonly BlitzProp[]): void {
  for (const p of props) {
    if (!p.intact || p.kind !== 'pillar') continue;
    const minD = radius + p.radius;
    const dx = pos.x - p.pos.x;
    const dy = pos.y - p.pos.y;
    const d = Math.hypot(dx, dy);
    if (d < minD) {
      const ang = d > 0.001 ? Math.atan2(dy, dx) : Math.PI / 2;
      pos.x = p.pos.x + Math.cos(ang) * minD;
      pos.y = p.pos.y + Math.sin(ang) * minD;
    }
  }
}

// =============================================================================
// Initialization, Chambers & Wave Spawning
// =============================================================================

function spawnEnemy(
  run: BlitzRunState,
  archetype: EnemyArchetype,
  x: number,
  y: number,
  isElite = false,
): void {
  const hpMap: Record<EnemyArchetype, number> = {
    trooper: 60,
    swarmer: 48,
    gunner: 65,
    shield_warden: 105,
    sniper: 58,
    repulsor: 130,
    grot: 35,
  };
  const spdMap: Record<EnemyArchetype, number> = {
    trooper: 1.45,
    swarmer: 2.25,
    gunner: 1.2,
    shield_warden: 1.05,
    sniper: 1.1,
    repulsor: 0.78,
    grot: 2.55,
  };
  const cdMap: Record<EnemyArchetype, number> = {
    trooper: 1.9,
    swarmer: 1.5,
    gunner: 2.45,
    shield_warden: 2.2,
    sniper: 2.85,
    repulsor: 2.65,
    grot: 99,
  };
  const hpScale = getChamberHpScale(run.chamberIndex);
  const maxHp = Math.round(hpMap[archetype] * hpScale * (isElite ? 2.2 : 1.0));
  run.enemies.push({
    id: run.nextId++,
    archetype,
    isElite,
    pos: clampArena({ x, y }),
    vel: { x: 0, y: 0 },
    radius:
      (archetype === 'repulsor' ? 0.92 : archetype === 'shield_warden' ? 0.84 : 0.68) *
      (isElite ? 1.2 : 1.0),
    hp: maxHp,
    maxHp,
    facing: Math.PI / 2,
    moveSpeed: spdMap[archetype],
    attackCd: cdMap[archetype],
    attackTimer: archetype === 'repulsor' ? 0.45 + nextRand(run) * 0.35 : 0.6 + nextRand(run) * 0.8,
    windupTimer: 0,
    shieldFront: archetype === 'shield_warden',
    repulsorBubble: archetype === 'repulsor',
    doomMarked: false,
    hitFlash: 0,
    stunTimer: 0,
    walkCycle: 0,
  });
}

function spawnWave(run: BlitzRunState, waveIdx: number): void {
  const meta = BLITZ_CHAMBERS[run.chamberIndex];
  if (!meta) return;
  const wave = meta.waves[waveIdx];
  if (!wave) return;
  run.waveIndex = waveIdx;
  for (const e of wave.enemies) {
    spawnEnemy(run, e.archetype, e.x, e.y);
  }
  if (wave.mines) {
    for (const m of wave.mines) {
      run.mines.push({
        id: run.nextId++,
        pos: clampArena({ x: m.x, y: m.y }),
        vel: { x: (m.vx ?? 0) * 0.55, y: (m.vy ?? 0) * 0.55 },
        radius: 0.72,
        pulsePhase: nextRand(run) * Math.PI * 2,
      });
    }
  }
}

function loadChamber(run: BlitzRunState, chamberIndex: number): void {
  const meta = BLITZ_CHAMBERS[chamberIndex] ?? BLITZ_CHAMBERS[0];
  if (!meta) throw new Error(`Invalid chamberIndex ${chamberIndex}`);
  run.chamberIndex = meta.index;
  run.biome = meta.biome;
  run.chamberCode = meta.code;
  run.chamberTitle = meta.title;
  run.waveIndex = 0;
  run.totalWaves = meta.waves.length;
  run.chamberClearDelay = 0;
  run.elapsed = 0;
  run.hitstopTimer = 0;
  run.timeScale = 1;
  run.rangedDirectorCd = 0.25;
  run.damageIndicator = null;
  run.calloutRail = [];

  run.orc.pos = { x: ARENA_W * 0.5, y: ARENA_H - 4.2 };
  run.orc.facing = -Math.PI / 2;
  run.orc.dashPips = run.orc.maxDashPips;
  run.orc.swipeCd = 0;
  run.orc.maxSwipeCd = BASE_SWIPE_CD;
  run.orc.focus = run.orc.maxFocus;
  run.orc.parryGraceTimer = 0;
  run.orc.invulnTimer = 0.6;
  run.orc.dashAnimTimer = 0;
  run.orc.dashInterp = null;
  run.orc.dashTrail = [];

  run.enemies = [];
  run.mines = [];
  run.projectiles = [];
  run.telegraphs = [];
  run.ribbons = [];
  run.corpses = [];
  run.splatters = [];
  run.particles = [];
  run.vfx = [];

  run.props = meta.props.map((p) => ({
    id: run.nextId++,
    kind: p.kind,
    pos: { x: p.x, y: p.y },
    radius: p.kind === 'pillar' ? 1.0 : 0.82,
    intact: true,
    respawnTimer: 0,
    hitFlash: 0,
  }));

  if (meta.isBoss && meta.bossId) {
    run.boss = buildBlitzBoss(meta.bossId, () => run.nextId++);
    // Give every Boss real arena presence right from second 0 (escorts + patrolling mines)!
    if (meta.bossId === 'scrap_colossus') {
      spawnEnemy(run, 'shield_warden', 4.2, 9.6, false);
      run.mines.push(
        {
          id: run.nextId++,
          pos: { x: 4.5, y: 14.5 },
          vel: { x: 1.4, y: 0 },
          radius: 0.72,
          pulsePhase: 0,
        },
        {
          id: run.nextId++,
          pos: { x: 13.5, y: 14.5 },
          vel: { x: -1.4, y: 0 },
          radius: 0.72,
          pulsePhase: 1.6,
        },
      );
    } else if (meta.bossId === 'magma_pyrox') {
      spawnEnemy(run, 'repulsor', 13.6, 8.8, false);
      run.mines.push(
        {
          id: run.nextId++,
          pos: { x: 4.0, y: 13.2 },
          vel: { x: 1.6, y: 0.3 },
          radius: 0.72,
          pulsePhase: 0,
        },
        {
          id: run.nextId++,
          pos: { x: 14.0, y: 16.0 },
          vel: { x: -1.6, y: -0.3 },
          radius: 0.72,
          pulsePhase: 2.0,
        },
      );
    } else if (meta.bossId === 'void_archon') {
      spawnEnemy(run, 'repulsor', 4.2, 8.2, false);
      spawnEnemy(run, 'sniper', 13.8, 8.2, false);
      run.mines.push(
        {
          id: run.nextId++,
          pos: { x: 5.5, y: 14.2 },
          vel: { x: 1.7, y: 0.4 },
          radius: 0.72,
          pulsePhase: 0,
        },
        {
          id: run.nextId++,
          pos: { x: 12.5, y: 16.2 },
          vel: { x: -1.7, y: -0.4 },
          radius: 0.72,
          pulsePhase: 2.1,
        },
      );
    }
    pushBanner(run, `${run.boss.name} — ${run.boss.subtitle}`, '#facc15', 4.5);
  } else if (run.pendingReward === 'grot_pinata') {
    run.boss = null;
    run.totalWaves = 1;
    run.pinataTimer = 11.0;
    run.chamberTitle = 'GROT PINATA BLITZ!!';
    for (let k = 0; k < 8; k++) {
      spawnEnemy(run, 'grot', 3.0 + nextRand(run) * 12.0, 4.0 + nextRand(run) * 12.0, false);
    }
    pushBanner(run, 'GROT PINATA!! 11s TO SLICE TREASURE GROTS FOR TEEF!!', '#facc15', 3.2);
  } else {
    run.boss = null;
    run.pinataTimer = 0;
    spawnWave(run, 0);
    if (run.pendingReward === 'elite_room') {
      // Inject a biome Elite Mini-Boss for guaranteed Epic/Duo Boon + 80 Teef!
      const eliteKind: EnemyArchetype =
        meta.biome === 'volcanic'
          ? 'shield_warden'
          : meta.biome === 'foundry'
            ? 'repulsor'
            : 'sniper';
      spawnEnemy(run, eliteKind, 9.0, 6.2, true);
      pushBanner(run, `ELITE CHAMBER ${meta.code}!! KILL ELITE FOR EPIC/DUO BOON!`, '#e879f9', 3.2);
    } else {
      pushBanner(run, `CHAMBER ${meta.code}: ${meta.title}`, '#4ade80', 2.8);
    }
  }
}

export function createBlitzRun(seed = 1981): BlitzRunState {
  const run: BlitzRunState = {
    seed,
    rngState: seed | 0,
    nextId: 10,
    phase: 'title',
    chamberIndex: 0,
    biome: 'volcanic',
    chamberCode: '1-1',
    chamberTitle: 'SCRAP-YARD WARM-UP',
    waveIndex: 0,
    totalWaves: 2,
    chamberClearDelay: 0,
    elapsed: 0,
    totalRunElapsed: 0,
    hitstopTimer: 0,
    timeScale: 1,
    shakeIntensity: 0,
    rangedDirectorCd: 0,
    damageIndicator: null,
    calloutRail: [],
    orc: {
      pos: { x: ARENA_W * 0.5, y: ARENA_H - 4.2 },
      radius: 0.72,
      facing: -Math.PI / 2,
      hp: 5,
      maxHp: 5,
      invulnTimer: 0,
      hitFlash: 0,
      dashPips: 3,
      maxDashPips: 3,
      swipeCd: 0,
      maxSwipeCd: BASE_SWIPE_CD,
      focus: BASE_FOCUS_MAX,
      maxFocus: BASE_FOCUS_MAX,
      parryGraceTimer: 0,
      rage: 0,
      waaaghTimer: 0,
      dashAnimTimer: 0,
      dashPose: 'slash_a',
      dashInterp: null,
      dashTrail: [],
      blitzTier: 0,
      blitzTimer: 0,
      comboCount: 0,
      bestCombo: 0,
    },
    enemies: [],
    boss: null,
    mines: [],
    props: [],
    projectiles: [],
    telegraphs: [],
    ribbons: [],
    corpses: [],
    splatters: [],
    particles: [],
    vfx: [],
    audioEvents: [],
    boons: [],
    boonLevels: {},
    boonRarities: {},
    draftChoices: [],
    draftOptions: [],
    doorOptions: [],
    shopItems: [],
    pendingReward: 'boon_aspect',
    pendingAspect: null,
    pinataTimer: 0,
    slashCount: 0,
    teef: 0,
    bannerText: '',
    bannerColor: '#facc15',
    bannerTimer: 0,
    score: 0,
    totalKills: 0,
    totalDeflects: 0,
    totalBackstabs: 0,
    totalMultiSlices: 0,
    bossesDefeated: 0,
  };
  loadChamber(run, 0);
  run.phase = 'title';
  return run;
}

export function startBlitzRun(run: BlitzRunState, startChamber = 0): void {
  run.rngState = (run.seed + Math.floor(run.totalRunElapsed * 100) + 31) | 0;
  run.nextId = 10;
  run.totalRunElapsed = 0;
  run.boons = [];
  run.boonLevels = {};
  run.boonRarities = {};
  run.draftChoices = [];
  run.draftOptions = [];
  run.doorOptions = [];
  run.shopItems = [];
  run.pendingReward = 'boon_aspect';
  run.pendingAspect = null;
  run.pinataTimer = 0;
  run.slashCount = 0;
  run.teef = 0;
  run.score = 0;
  run.totalKills = 0;
  run.totalDeflects = 0;
  run.totalBackstabs = 0;
  run.totalMultiSlices = 0;
  run.bossesDefeated = 0;

  run.orc.maxHp = 5;
  run.orc.hp = 5;
  run.orc.maxDashPips = 3;
  run.orc.dashPips = 3;
  run.orc.swipeCd = 0;
  run.orc.maxSwipeCd = BASE_SWIPE_CD;
  run.orc.maxFocus = BASE_FOCUS_MAX;
  run.orc.focus = BASE_FOCUS_MAX;
  run.orc.parryGraceTimer = 0;
  run.orc.dashInterp = null;
  run.orc.dashTrail = [];
  run.orc.rage = 0;
  run.orc.waaaghTimer = 0;
  run.orc.blitzTier = 0;
  run.orc.blitzTimer = 0;
  run.orc.comboCount = 0;
  run.orc.bestCombo = 0;

  // Give realistic starter boons/levels if jumping straight to a Boss practice chamber!
  if (startChamber === 3) {
    run.boons = ['storm_wake', 'triple_split_deflect', 'magma_trail'];
    run.boonRarities = { storm_wake: 'rare', triple_split_deflect: 'common', magma_trail: 'rare' };
  } else if (startChamber === 7) {
    run.boons = [
      'storm_wake',
      'triple_split_deflect',
      'cinder_nova',
      'wall_slam_shockwave',
      'magma_trail',
      'titan_breaker',
      'merciful_krump',
    ];
    run.boonRarities = {
      storm_wake: 'rare',
      triple_split_deflect: 'rare',
      cinder_nova: 'epic',
      wall_slam_shockwave: 'rare',
      magma_trail: 'rare',
      titan_breaker: 'common',
      merciful_krump: 'duo',
    };
    run.boonLevels = { storm_wake: 2, cinder_nova: 2 };
  } else if (startChamber === 11) {
    run.boons = [
      'storm_wake',
      'arc_surge',
      'triple_split_deflect',
      'cinder_nova',
      'magma_trail',
      'blazing_warcry',
      'wall_slam_shockwave',
      'titan_breaker',
      'aftershock_dive',
      'tempest_blade',
      'merciful_krump',
      'molten_juggernaut',
    ];
    run.boonRarities = {
      storm_wake: 'rare',
      arc_surge: 'epic',
      triple_split_deflect: 'rare',
      cinder_nova: 'epic',
      magma_trail: 'rare',
      blazing_warcry: 'epic',
      wall_slam_shockwave: 'rare',
      titan_breaker: 'epic',
      aftershock_dive: 'rare',
      tempest_blade: 'duo',
      merciful_krump: 'duo',
      molten_juggernaut: 'duo',
    };
    run.boonLevels = {
      storm_wake: 2,
      cinder_nova: 2,
      wall_slam_shockwave: 2,
      merciful_krump: 2,
    };
  }

  loadChamber(run, clamp(startChamber, 0, TOTAL_CHAMBERS - 1));
  run.phase = 'playing';
}

function applyBoonGrant(
  run: BlitzRunState,
  boonId: BoonId,
  rarity: BoonRarity,
  isUpgrade: boolean,
): void {
  if (isUpgrade || run.boons.includes(boonId)) {
    run.boonLevels[boonId] = Math.min(3, (run.boonLevels[boonId] ?? 1) + 1);
  } else {
    run.boons.push(boonId);
    run.boonLevels[boonId] = 1;
    run.boonRarities[boonId] = rarity;
  }

  if (boonId === 'overcharged_pips') {
    run.orc.maxDashPips = Math.max(run.orc.maxDashPips, 4);
    run.orc.dashPips = run.orc.maxDashPips;
  } else if (boonId === 'chronos_master') {
    run.orc.maxFocus = BASE_FOCUS_MAX * 1.6;
    run.orc.focus = run.orc.maxFocus;
  } else if (boonId === 'iron_hide') {
    if (!hasBoon(run, 'blood_drunk')) {
      run.orc.maxHp += 2;
      run.orc.hp = Math.min(run.orc.maxHp, run.orc.hp + 2);
    }
  } else if (boonId === 'blood_drunk') {
    run.orc.maxDashPips = Math.min(5, run.orc.maxDashPips + 1);
    run.orc.dashPips = run.orc.maxDashPips;
    run.orc.maxHp = Math.min(run.orc.maxHp, 3);
    run.orc.hp = Math.min(run.orc.hp, 3);
  } else if (boonId === 'greed_choppa') {
    if (run.orc.hp > 1) run.orc.hp -= 1;
  }
}

function buildDoorOptions(run: BlitzRunState, targetChamberIndex: number): DoorOption[] {
  const targetMeta = BLITZ_CHAMBERS[targetChamberIndex];
  const allAspects: BoonAspect[] = ['gork_thunder', 'mork_kreep', 'pyro_waaagh', 'iron_crusher'];
  const pickAspect = (exclude?: BoonAspect): BoonAspect => {
    const pool = exclude ? allAspects.filter((a) => a !== exclude) : allAspects;
    return pool[Math.floor(nextRand(run) * pool.length)] ?? 'gork_thunder';
  };

  // Pre-boss fork: Boss Gate vs Mek-Shop (or Painboy if injured!)
  if (targetMeta?.isBoss) {
    const needsHeal = run.orc.hp <= Math.max(2, Math.floor(run.orc.maxHp * 0.6));
    return [
      {
        id: 'door_boss',
        kind: 'boss_gate',
        title: `BOSS: ${targetMeta.title}`,
        subtitle: 'Boss fight',
        color: '#ef4444',
        targetChamberIndex,
      },
      needsHeal
        ? {
            id: 'door_painboy',
            kind: 'painboy',
            title: 'PAINBOY',
            subtitle: '+3 ♥ or +2 Max ♥',
            color: '#4ade80',
            targetChamberIndex,
          }
        : {
            id: 'door_shop',
            kind: 'mek_shop',
            title: 'MEK-SHOP',
            subtitle: `🪙 ${formatNum(run.teef)} Teef`,
            color: '#facc15',
            targetChamberIndex,
          },
    ];
  }

  // Standard 2-Door Fork
  const aspectA = pickAspect();
  const metaA = ASPECT_META[aspectA];
  const leftDoor: DoorOption = {
    id: 'door_left',
    kind: 'boon_aspect',
    aspect: aspectA,
    title: metaA.name,
    subtitle: metaA.short,
    color: metaA.color,
    targetChamberIndex,
  };

  // Right door offers strategic risk/reward variety!
  const r = nextRand(run);
  let rightDoor: DoorOption;
  if (run.orc.hp <= 2 && r < 0.55) {
    rightDoor = {
      id: 'door_right',
      kind: 'painboy',
      title: 'PAINBOY',
      subtitle: '+3 ♥ or +2 Max ♥',
      color: '#4ade80',
      targetChamberIndex,
    };
  } else if (run.teef >= 60 && r < 0.4) {
    rightDoor = {
      id: 'door_right',
      kind: 'mek_shop',
      title: 'MEK-SHOP',
      subtitle: `🪙 ${formatNum(run.teef)} Teef`,
      color: '#facc15',
      targetChamberIndex,
    };
  } else if (r < 0.65) {
    rightDoor = {
      id: 'door_right',
      kind: 'elite_room',
      title: '☠ ELITE',
      subtitle: 'Epic/Duo Boon + Teef',
      color: '#e879f9',
      targetChamberIndex,
    };
  } else if (r < 0.85) {
    rightDoor = {
      id: 'door_right',
      kind: 'grot_pinata',
      title: '🪙 GROT PINATA',
      subtitle: 'Bonus Teef round',
      color: '#fbbf24',
      targetChamberIndex,
    };
  } else {
    const aspectB = pickAspect(aspectA);
    const metaB = ASPECT_META[aspectB];
    rightDoor = {
      id: 'door_right',
      kind: 'boon_aspect',
      aspect: aspectB,
      title: metaB.name,
      subtitle: metaB.short,
      color: metaB.color,
      targetChamberIndex,
    };
  }

  return [leftDoor, rightDoor];
}

function buildShopItems(run: BlitzRunState): ShopItem[] {
  const targetIdx =
    run.doorOptions[0]?.targetChamberIndex ?? Math.min(TOTAL_CHAMBERS - 1, run.chamberIndex + 1);
  const gScale = getChamberGoldScale(targetIdx);
  const price = (base: number): number => Math.max(25, Math.round((base * gScale) / 5) * 5);

  const items: ShopItem[] = [
    {
      id: 'shop_heal',
      kind: 'heal',
      title: 'SQUIG STEW (+2 ♥)',
      subtitle: 'Restore 2 Hearts immediately.',
      cost: price(115),
      color: '#4ade80',
      purchased: false,
    },
    {
      id: 'shop_maxhp',
      kind: 'max_hp',
      title: 'IRON PLATING (+1 MAX ♥)',
      subtitle: 'Gain +1 Max Heart & restore 1 Heart.',
      cost: price(190),
      color: '#facc15',
      purchased: false,
    },
  ];

  // Upgrade an owned boon (Lv+1)
  const upgradable = run.boons.filter(
    (id) => BOON_MAP[id].aspect !== 'cursed' && (run.boonLevels[id] ?? 1) < 3,
  );
  if (upgradable.length > 0) {
    const upId = upgradable[Math.floor(nextRand(run) * upgradable.length)];
    if (upId) {
      const spec = BOON_MAP[upId];
      const nextLv = (run.boonLevels[upId] ?? 1) + 1;
      items.push({
        id: 'shop_upgrade',
        kind: 'upgrade',
        title: `UPGRADE: ${spec.name} Lv.${nextLv}`,
        subtitle: spec.summary,
        cost: price(165),
        color: spec.color,
        boonId: upId,
        purchased: false,
      });
    }
  }

  // Buy a Rare/Epic War-God Boon directly
  const rolled = rollDraftOptions(run.boons, run.boonLevels, () => nextRand(run), {
    isElite: true,
  });
  const sale = rolled[0];
  if (sale && !sale.isUpgrade) {
    const spec = BOON_MAP[sale.id];
    const rarity = sale.rarity === 'common' ? rollRarity(() => nextRand(run), true) : sale.rarity;
    const baseCost = rarity === 'duo' ? 285 : rarity === 'epic' ? 240 : 185;
    items.push({
      id: 'shop_boon',
      kind: 'boon',
      title: `${rarity.toUpperCase()} · ${spec.name}`,
      subtitle: spec.summary,
      cost: price(baseCost),
      color: spec.color,
      boonId: sale.id,
      rarity,
      purchased: false,
    });
  }

  return items;
}

export function selectBoon(run: BlitzRunState, boonId: BoonId): boolean {
  if (run.phase !== 'boon_draft') return false;
  if (!run.draftChoices.includes(boonId)) return false;
  const opt = run.draftOptions.find((o) => o.id === boonId);
  applyBoonGrant(run, boonId, opt?.rarity ?? 'common', Boolean(opt?.isUpgrade));
  emitAudio(run, 'boon_pick');

  // Biome transition heal (+1 Heart after beating Boss 1 or Boss 2!)
  if (run.chamberIndex === 3 || run.chamberIndex === 7) {
    run.orc.hp = Math.min(run.orc.maxHp, run.orc.hp + 1);
  }

  const nextIdx = run.chamberIndex + 1;
  if (nextIdx >= TOTAL_CHAMBERS) {
    run.phase = 'victory';
    emitAudio(run, 'victory');
    return true;
  }

  // Open Hades 2-Door Fork for the next chamber!
  run.doorOptions = buildDoorOptions(run, nextIdx);
  run.phase = 'door_choice';
  return true;
}

export function chooseDoor(run: BlitzRunState, doorId: string): boolean {
  if (run.phase !== 'door_choice') return false;
  const door = run.doorOptions.find((d) => d.id === doorId);
  if (!door) return false;
  emitAudio(run, 'boon_pick');

  if (door.kind === 'mek_shop') {
    run.pendingReward = 'boon_aspect';
    run.pendingAspect = null;
    run.shopItems = buildShopItems(run);
    run.phase = 'shop';
    return true;
  }
  if (door.kind === 'painboy') {
    run.pendingReward = 'boon_aspect';
    run.pendingAspect = null;
    run.phase = 'painboy';
    return true;
  }

  run.pendingReward = door.kind;
  run.pendingAspect = door.aspect ?? null;
  loadChamber(run, door.targetChamberIndex);
  run.phase = 'playing';
  return true;
}

export function buyShopItem(run: BlitzRunState, itemId: string): boolean {
  if (run.phase !== 'shop') return false;
  const item = run.shopItems.find((x) => x.id === itemId && !x.purchased);
  if (!item || run.teef < item.cost) return false;
  run.teef -= item.cost;
  item.purchased = true;
  emitAudio(run, 'boon_pick');

  if (item.kind === 'heal') {
    run.orc.hp = Math.min(run.orc.maxHp, run.orc.hp + 2);
  } else if (item.kind === 'max_hp') {
    if (!hasBoon(run, 'blood_drunk')) {
      run.orc.maxHp += 1;
      run.orc.hp = Math.min(run.orc.maxHp, run.orc.hp + 1);
    }
  } else if (item.kind === 'upgrade' && item.boonId) {
    applyBoonGrant(run, item.boonId, run.boonRarities[item.boonId] ?? 'common', true);
  } else if (item.kind === 'boon' && item.boonId) {
    applyBoonGrant(run, item.boonId, item.rarity ?? 'rare', false);
  }
  return true;
}

export function leaveShop(run: BlitzRunState): boolean {
  if (run.phase !== 'shop') return false;
  const targetIdx =
    run.doorOptions[0]?.targetChamberIndex ?? Math.min(TOTAL_CHAMBERS - 1, run.chamberIndex + 1);
  run.pendingReward = 'boon_aspect';
  run.pendingAspect = null;
  loadChamber(run, targetIdx);
  run.phase = 'playing';
  return true;
}

export function choosePainboy(run: BlitzRunState, choice: 'heal' | 'max_hp'): boolean {
  if (run.phase !== 'painboy') return false;
  emitAudio(run, 'boon_pick');
  if (choice === 'heal') {
    run.orc.hp = Math.min(run.orc.maxHp, run.orc.hp + 3);
  } else if (!hasBoon(run, 'blood_drunk')) {
    run.orc.maxHp += 2;
    run.orc.hp = Math.min(run.orc.maxHp, run.orc.hp + 1);
  }
  const targetIdx =
    run.doorOptions[0]?.targetChamberIndex ?? Math.min(TOTAL_CHAMBERS - 1, run.chamberIndex + 1);
  run.pendingReward = 'boon_aspect';
  run.pendingAspect = null;
  loadChamber(run, targetIdx);
  run.phase = 'playing';
  return true;
}

// =============================================================================
// Rage / Auto-WAAAGH!! Dragonblade Frenzy (Zero Button — 100% Rage Auto-Erupts!)
// =============================================================================

function addRage(run: BlitzRunState, baseAmount: number): void {
  if (run.orc.waaaghTimer > 0) return;
  const mult = hasBoon(run, 'fury_furnace') ? 1.45 : 1.0;
  run.orc.rage = Math.min(100, run.orc.rage + baseAmount * mult);
  const hasHostiles = (run.boss !== null && run.boss.hp > 0) || run.enemies.some((e) => e.hp > 0);
  if (run.orc.rage >= 100 && run.phase === 'playing' && hasHostiles) {
    activateWaaagh(run);
  }
}

export function activateWaaagh(run: BlitzRunState): boolean {
  if (run.phase !== 'playing') return false;
  if (run.orc.rage < 100 || run.orc.waaaghTimer > 0) return false;
  run.orc.rage = 0;
  run.orc.waaaghTimer = hasBoon(run, 'fury_furnace') ? 4.5 : 3.2;
  run.orc.dashPips = run.orc.maxDashPips;
  run.orc.invulnTimer = Math.max(run.orc.invulnTimer, 0.85);
  run.orc.dashAnimTimer = 0.45;
  run.orc.dashPose = 'roar';
  emitAudio(run, 'waaagh');
  pushShake(run, 14);
  pushVfx(run, {
    kind: 'ring_burst',
    pos: { ...run.orc.pos },
    radius: 6.5,
    color: '#4ade80',
    duration: 0.55,
  });
  spawnParticles(run, run.orc.pos, 26, '#4ade80', '#facc15', 4, 14, 2.5, 5.5, 0.3, 0.75, true);
  pushCallout(run, 'WAAAGH!! FRENZY!!', '#4ade80', 1.5);
  pushBanner(run, 'WAAAGH!! FRENZY — INFINITE PIPS & SHIELD PIERCE!!', '#4ade80', 2.6);

  // Built-in shockwave clears nearby mines & enemy shots so auto-trigger always opens a safe window!
  const shockRad = 5.5;
  run.mines = run.mines.filter((m) => dist(m.pos, run.orc.pos) > shockRad);
  run.projectiles = run.projectiles.filter(
    (p) => p.team === 'player' || dist(p.pos, run.orc.pos) > shockRad,
  );

  // Blazing Warcry boon: auto-WAAAGH!! upgrades into an arena-wide 🔥 Firestorm!
  if (hasBoon(run, 'blazing_warcry')) {
    const stats = computeOrcStats(run);
    const fireDmg = Math.max(stats.fireDmg, stats.meleeDmg) * 2;
    run.mines = [];
    run.projectiles = run.projectiles.filter((p) => p.team === 'player');
    pushCallout(run, 'WAAAGH INFERNO!!', '#f97316', 1.45);
    triggerFireAoE(run, run.orc.pos, Math.round(fireDmg), Math.max(7.5, stats.fireRadius * 2.2));
  }
  return true;
}

// =============================================================================
// Orc-Anchored Swift Strike Preview & Execution (Fruit Ninja x Genji x Katana Zero)
// =============================================================================

function computeSwipeEnd(
  run: BlitzRunState,
  dx: number,
  dy: number,
): { end: Vec2; valid: boolean } {
  const rawLen = Math.hypot(dx, dy);
  if (rawLen < 0.75) {
    return { end: { ...run.orc.pos }, valid: false };
  }
  const maxLen = hasBoon(run, 'phantom_edge') ? MAX_SWIPE_LEN * 1.28 : MAX_SWIPE_LEN;
  const len = clamp(rawLen * 1.15, MIN_SWIPE_LEN, maxLen);
  const ux = dx / rawLen;
  const uy = dy / rawLen;
  const start = run.orc.pos;
  let bestT = 1.0;

  // Stop cleanly in front of any intact Obsidian Pillar directly blocking the landing path
  for (const p of run.props) {
    if (!p.intact || p.kind !== 'pillar') continue;
    const rawEnd = { x: start.x + ux * len, y: start.y + uy * len };
    const hit = pointToSegment(p.pos, start, rawEnd);
    const blockRad = p.radius + run.orc.radius * 0.65;
    if (hit.dist < blockRad && hit.t > 0.05) {
      const backoff = Math.sqrt(Math.max(0, blockRad * blockRad - hit.dist * hit.dist)) / len;
      const stopT = Math.max(0.05, hit.t - backoff);
      if (stopT < bestT) bestT = stopT;
    }
  }

  const end = clampArena({
    x: start.x + ux * len * bestT,
    y: start.y + uy * len * bestT,
  });
  pushOutOfPillars(end, run.orc.radius, run.props);
  return { end: clampArena(end), valid: dist(start, end) >= 0.8 };
}

function getNearestHostilePos(
  run: BlitzRunState,
  from: Vec2,
  preferId: number | null,
): Vec2 | null {
  if (preferId !== null) {
    if (run.boss && run.boss.hp > 0 && run.boss.id === preferId) return run.boss.pos;
    const pref = run.enemies.find((e) => e.hp > 0 && e.id === preferId);
    if (pref) return pref.pos;
  }
  let bestD = Infinity;
  let best: Vec2 | null = null;
  for (const e of run.enemies) {
    if (e.hp <= 0) continue;
    const d = dist(from, e.pos);
    if (d < bestD) {
      bestD = d;
      best = e.pos;
    }
  }
  if (run.boss && run.boss.hp > 0) {
    const bd = dist(from, run.boss.pos);
    if (bd < bestD) best = run.boss.pos;
  }
  return best;
}

export function previewSwipeCut(run: BlitzRunState, dx: number, dy: number): SwipePreview {
  const start = { ...run.orc.pos };
  const { end, valid } = computeSwipeEnd(run, dx, dy);
  const hasPip = run.orc.dashPips >= 0.99 || run.orc.waaaghTimer > 0;
  const onCooldown = run.orc.swipeCd > 0.001;
  if (!valid) {
    return {
      start,
      end,
      valid: false,
      hasPip,
      onCooldown,
      targets: [],
      killCount: 0,
      deflectCount: 0,
      hitsMine: false,
      hitsBarrier: false,
      willRefundPip: false,
    };
  }

  const segLen = Math.max(0.01, dist(start, end));
  const dirX = (end.x - start.x) / segLen;
  const dirY = (end.y - start.y) / segLen;
  const isWaaagh = run.orc.waaaghTimer > 0;
  const slashWidth = (isWaaagh ? 1.75 : 1.18) + (hasBoon(run, 'phantom_edge') ? 0.35 : 0);

  const hits: { t: number; item: SwipePreviewTarget }[] = [];
  let mineStopT = 2.0;
  let barrierStopT = 2.0;
  let barrierBlocker: { t: number; e: BlitzEnemy; isBubble: boolean } | null = null;

  // 1. Check Mines first so preview truncates visually at mine danger
  for (const m of run.mines) {
    const seg = pointToSegment(m.pos, start, end);
    if (seg.dist <= m.radius + 0.45) {
      if (seg.t < mineStopT) mineStopT = seg.t;
      hits.push({ t: seg.t, item: { id: m.id, pos: { ...m.pos }, kind: 'mine' } });
    }
  }

  // 2. Check Solid Barriers (Shield-Warden front arcs & Aegis Repulsor 360° domes!)
  //    These physically STOP the Orc in front of the barrier instead of phasing through!
  if (!isWaaagh) {
    for (const e of run.enemies) {
      if (e.hp <= 0) continue;
      if (!e.shieldFront && !e.repulsorBubble) continue;
      const seg = pointToSegment(e.pos, start, end);
      // Never let a barrier behind our swipe direction block us from dashing AWAY from it!
      if (seg.t <= 0.01 || seg.dist > e.radius + slashWidth * 0.92) continue;

      let blocks = false;
      if (e.repulsorBubble) {
        blocks = true;
      } else if (e.shieldFront) {
        const toStartX = start.x - e.pos.x;
        const toStartY = start.y - e.pos.y;
        const toStartLen = Math.max(0.01, Math.hypot(toStartX, toStartY));
        const startInFront =
          (Math.cos(e.facing) * toStartX + Math.sin(e.facing) * toStartY) / toStartLen;
        const faceDot = Math.cos(e.facing) * dirX + Math.sin(e.facing) * dirY;
        // Clean ~105° front shield cone so flanking side or back feels generous & honest!
        if (faceDot < -0.42 && startInFront > 0.35) {
          blocks = true;
        }
      }

      if (blocks && seg.t < barrierStopT) {
        barrierStopT = seg.t;
        barrierBlocker = { t: seg.t, e, isBubble: e.repulsorBubble };
      }
    }
  }

  const hitsMine = mineStopT <= 1.0 && mineStopT <= barrierStopT;
  const hitsBarrier = !hitsMine && barrierStopT <= 1.0 && barrierBlocker !== null;
  const effectiveStopT = hitsMine ? mineStopT : hitsBarrier ? barrierStopT : 2.0;

  // Compute physical landing point (stop right IN FRONT of a blocking shield/dome!)
  let finalEnd = end;
  if (hitsMine) {
    finalEnd = {
      x: start.x + (end.x - start.x) * mineStopT,
      y: start.y + (end.y - start.y) * mineStopT,
    };
  } else if (hitsBarrier && barrierBlocker) {
    const recoilDist = barrierBlocker.e.radius + run.orc.radius + 0.55;
    const stopDist = Math.max(0.35, barrierStopT * segLen - recoilDist);
    finalEnd = clampArena({
      x: start.x + dirX * stopDist,
      y: start.y + dirY * stopDist,
    });
    pushOutOfPillars(finalEnd, run.orc.radius, run.props);
  }

  // Filter any mine markers beyond an earlier solid barrier
  for (let i = hits.length - 1; i >= 0; i--) {
    const h = hits[i];
    if (h && h.t > effectiveStopT + 0.02) hits.splice(i, 1);
  }

  // 3. Collect enemies up to effectiveStopT
  const enemyHits: {
    t: number;
    e: BlitzEnemy;
    blocked: boolean;
    blockedBubble: boolean;
    backstab: boolean;
  }[] = [];
  for (const e of run.enemies) {
    if (e.hp <= 0) continue;
    const seg = pointToSegment(e.pos, start, end);
    if (seg.dist <= e.radius + slashWidth && seg.t <= effectiveStopT + 0.02) {
      const blockedBubble = e.repulsorBubble && !isWaaagh;
      let blockedShield = false;
      let backstab = false;
      if (!blockedBubble && e.shieldFront && !isWaaagh) {
        const toStartX = start.x - e.pos.x;
        const toStartY = start.y - e.pos.y;
        const toStartLen = Math.max(0.01, Math.hypot(toStartX, toStartY));
        const startInFront =
          (Math.cos(e.facing) * toStartX + Math.sin(e.facing) * toStartY) / toStartLen;
        const faceDot = Math.cos(e.facing) * dirX + Math.sin(e.facing) * dirY;
        blockedShield = faceDot < -0.42 && startInFront > 0.35;
        backstab = !blockedShield && (faceDot > 0.05 || startInFront < 0.05);
      }
      enemyHits.push({
        t: seg.t,
        e,
        blocked: blockedShield || blockedBubble,
        blockedBubble,
        backstab,
      });
    }
  }

  const stats = computeOrcStats(run);
  const unblockedCount = enemyHits.filter((x) => !x.blocked).length;
  const baseDmg = isWaaagh ? Math.round(stats.meleeDmg * 1.55) : stats.meleeDmg;
  const multiBonus = 1 + Math.max(0, unblockedCount - 1) * 0.25;
  const butcherMult = stats.critMult;
  const titanMult = hasBoon(run, 'titan_breaker') ? 1.35 : 1.0;

  let killCount = 0;
  for (const eh of enemyHits) {
    const critMult =
      eh.backstab || (unblockedCount >= 3 && hasBoon(run, 'backstab_butcher')) ? butcherMult : 1.0;
    const vsHeavy = eh.e.isElite || eh.e.stunTimer > 0 ? titanMult : 1.0;
    const dmg = eh.blocked ? 0 : Math.round(baseDmg * multiBonus * critMult * vsHeavy);
    const willKill = !eh.blocked && dmg >= eh.e.hp;
    if (willKill) killCount += 1;
    hits.push({
      t: eh.t,
      item: {
        id: eh.e.id,
        pos: { ...eh.e.pos },
        kind: 'enemy',
        willKill,
        blockedByShield: eh.blocked && !eh.blockedBubble,
        blockedByBubble: eh.blockedBubble,
        backstab: eh.backstab,
      },
    });
  }

  // 4. Boss in cut (before any barrier)
  if (run.boss && run.boss.hp > 0) {
    const seg = pointToSegment(run.boss.pos, start, end);
    if (seg.dist <= run.boss.radius + slashWidth && seg.t <= effectiveStopT + 0.02) {
      const stagMult = run.boss.staggerTimer > 0 ? 2.0 : 1.0;
      const dmg = Math.round(baseDmg * multiBonus * stagMult);
      const willKill = dmg >= run.boss.hp;
      if (willKill) killCount += 1;
      hits.push({
        t: seg.t,
        item: { id: run.boss.id, pos: { ...run.boss.pos }, kind: 'boss', willKill },
      });
    }
  }

  // 5. Deflectable Projectiles in cut
  let deflectCount = 0;
  for (const pr of run.projectiles) {
    if (pr.team !== 'enemy' || !pr.deflectable) continue;
    const seg = pointToSegment(pr.pos, start, end);
    if (seg.dist <= pr.radius + slashWidth + 0.65 && seg.t <= effectiveStopT + 0.02) {
      deflectCount += 1;
      const targetPos = getNearestHostilePos(run, pr.pos, pr.sourceId);
      const ang = targetPos
        ? Math.atan2(targetPos.y - pr.pos.y, targetPos.x - pr.pos.x)
        : Math.atan2(-pr.vel.y, -pr.vel.x);
      hits.push({
        t: seg.t,
        item: {
          id: pr.id,
          pos: { ...pr.pos },
          kind: 'bullet',
          deflectDir: { x: Math.cos(ang), y: Math.sin(ang) },
        },
      });
    }
  }

  // 6. Plasma Coils in cut
  let hitsCoil = false;
  for (const p of run.props) {
    if (!p.intact || p.kind !== 'plasma_coil') continue;
    const seg = pointToSegment(p.pos, start, end);
    if (seg.dist <= p.radius + slashWidth * 0.85 && seg.t <= effectiveStopT + 0.02) {
      hitsCoil = true;
      hits.push({ t: seg.t, item: { id: p.id, pos: { ...p.pos }, kind: 'coil' } });
    }
  }

  hits.sort((a, b) => a.t - b.t);
  return {
    start,
    end: finalEnd,
    valid: true,
    hasPip,
    onCooldown,
    targets: hits.map((h) => h.item),
    killCount,
    deflectCount,
    hitsMine,
    hitsBarrier,
    willRefundPip: !hitsMine && (killCount > 0 || deflectCount > 0 || hitsCoil),
  };
}

// =============================================================================
// Damage, Deaths, Coils, Mines & Duo Triggers
// =============================================================================

export function triggerParryGraceIfNear(run: BlitzRunState): boolean {
  if (run.phase !== 'playing') return false;
  const nearThreat = run.projectiles.some(
    (pr) => pr.team === 'enemy' && pr.deflectable && dist(pr.pos, run.orc.pos) <= 3.6,
  );
  if (nearThreat) {
    run.orc.parryGraceTimer = Math.max(run.orc.parryGraceTimer, 0.28);
    return true;
  }
  return false;
}

function hurtOrc(run: BlitzRunState, hearts: number, sourcePos?: Vec2, sourceLabel = 'HIT!'): void {
  if (run.phase !== 'playing' || run.orc.invulnTimer > 0) return;
  const isHeavySource =
    sourceLabel === 'MINE!' ||
    sourceLabel === 'BOSS!' ||
    sourceLabel === 'SLAM!' ||
    sourceLabel === 'MAGMA!' ||
    sourceLabel === 'DONUT!';
  const actualHearts = hasBoon(run, 'glass_berserker') && isHeavySource ? hearts * 2 : hearts;
  run.orc.hp = Math.max(0, run.orc.hp - actualHearts);
  run.orc.invulnTimer = 1.15;
  run.orc.hitFlash = 0.28;
  run.orc.blitzTier = 0;
  run.orc.comboCount = 0;
  run.hitstopTimer = Math.max(run.hitstopTimer, 0.11);
  run.damageIndicator = {
    angle: sourcePos ? Math.atan2(sourcePos.y - run.orc.pos.y, sourcePos.x - run.orc.pos.x) : null,
    label: sourceLabel,
    age: 0,
    duration: 0.85,
  };
  emitAudio(run, 'hurt');
  pushShake(run, 13);
  pushFloatText(run, run.orc.pos, `-${actualHearts} ♥`, '#ef4444', true);
  spawnParticles(run, run.orc.pos, 14, '#ef4444', '#facc15', 3, 10, 2.5, 4.5, 0.2, 0.5);

  // Molten Juggernaut Duo: taking a hit erupts a huge 🔥 Revenge Fire Nova & +40% Rage!
  if (run.orc.hp > 0 && hasBoon(run, 'molten_juggernaut')) {
    const stats = computeOrcStats(run);
    addRage(run, 16);
    pushCallout(run, 'MOLTEN JUGGERNAUT REVENGE!!', '#e879f9', 1.4);
    triggerFireAoE(
      run,
      run.orc.pos,
      Math.round(Math.max(stats.fireDmg, stats.meleeDmg) * 1.8),
      Math.max(4.5, stats.fireRadius * 1.4),
    );
  }

  if (run.orc.hp <= 0) {
    run.phase = 'defeat';
    pushBanner(run, 'KRUMPED IN GLORY!! TAP RETRY FOR INSTANT REVENGE!', '#ef4444', 6);
  }
}

function killEnemy(
  run: BlitzRunState,
  enemy: BlitzEnemy,
  slashAngle: number,
  deathKind: DeathKind,
): void {
  enemy.hp = 0;
  run.totalKills += 1;
  run.orc.comboCount += 1;
  if (run.orc.comboCount > run.orc.bestCombo) run.orc.bestCombo = run.orc.comboCount;
  run.score +=
    (enemy.isElite ? 450 : enemy.archetype === 'grot' ? 200 : 100) * (1 + run.orc.blitzTier);
  addRage(run, hasBoon(run, 'glass_berserker') ? 10 : 5);
  addTeef(run, enemy.isElite ? 18 : enemy.archetype === 'grot' ? 7 : 2);
  if (enemy.archetype === 'grot') {
    pushFloatText(run, enemy.pos, '+12 TEEF!', '#facc15', false);
  } else if (enemy.isElite) {
    pushCallout(run, 'ELITE KRUMPED! +35 TEEF!', '#e879f9', 1.45);
  }

  const splatColor =
    deathKind === 'electrocute' ? '#38bdf8' : deathKind === 'incinerate' ? '#f97316' : '#991b1b';
  pushSplatter(
    run,
    enemy.pos.x,
    enemy.pos.y,
    deathKind === 'pancake' ? 1.3 : 1.1,
    splatColor,
    deathKind === 'pancake' ? 'crater' : deathKind === 'incinerate' ? 'scorch' : 'blood',
  );
  pushCorpse(
    run,
    enemy.pos,
    Math.cos(slashAngle) * 3.8,
    Math.sin(slashAngle) * 3.8,
    slashAngle,
    deathKind,
  );
  spawnParticles(
    run,
    enemy.pos,
    12,
    deathKind === 'electrocute' ? '#38bdf8' : deathKind === 'incinerate' ? '#f97316' : '#ef4444',
    '#fef08a',
    3,
    11,
    2,
    4.5,
    0.2,
    0.55,
    deathKind === 'electrocute' || deathKind === 'incinerate',
  );

  // Unified 🔥 Fire AoE Nova on kills whenever Fire is unlocked!
  const killStats = computeOrcStats(run);
  if (killStats.fireUnlocked) {
    const novaMult = hasBoon(run, 'cinder_nova') ? 0.95 : 0.6;
    triggerFireAoE(
      run,
      enemy.pos,
      Math.round(killStats.fireDmg * novaMult),
      killStats.fireRadius,
      enemy.id,
    );
  }
}

function damageEnemy(
  run: BlitzRunState,
  enemy: BlitzEnemy,
  amount: number,
  slashAngle: number,
  deathKind: DeathKind,
): boolean {
  if (run.phase !== 'playing' || enemy.hp <= 0) return false;
  enemy.hp = Math.max(0, enemy.hp - amount);
  enemy.hitFlash = 0.16;
  if (enemy.hp <= 0) {
    killEnemy(run, enemy, slashAngle, deathKind);
    return true;
  }
  return false;
}

function damageBoss(
  run: BlitzRunState,
  rawAmount: number,
  _deathKind: DeathKind,
  pierceArmor = false,
): boolean {
  const b = run.boss;
  if (run.phase !== 'playing' || !b || b.hp <= 0) return false;
  if (b.invulnTimer > 0) return false;

  // Boss Armor rewards Parries, Plasma Coils, and Pillar Staggers (2x!) over raw face-spam!
  const armorMult = b.staggerTimer > 0 ? 2.0 : pierceArmor ? 1.0 : 0.68;
  // Cap any single damage instance at 18% of Boss max HP so no build can 1-shot a Boss!
  const singleHitCap = Math.max(80, Math.round(b.maxHp * 0.18));
  let dmg = Math.min(singleHitCap, Math.max(1, Math.round(rawAmount * armorMult)));

  // Hades-style 50% HP Phase-2 Enrage Gate: guarantees every Boss unleashes Phase 2!
  const halfHp = Math.ceil(b.maxHp * 0.5);
  let triggeredPhase2 = false;
  if (!b.phase2Triggered && b.hp > halfHp && b.hp - dmg <= halfHp) {
    dmg = Math.max(1, b.hp - halfHp);
    b.phase2Triggered = true;
    b.invulnTimer = 0.55;
    b.abilityCd = Math.min(b.abilityCd, 0.55);
    triggeredPhase2 = true;
  }

  b.hp = Math.max(0, b.hp - dmg);
  b.hitFlash = 0.16;
  run.score += dmg;
  // Proportional Rage gain on Boss hits prevents permanent infinite WAAAGH!! loops!
  addRage(run, Math.min(4, Math.max(1, (dmg / Math.max(1, b.maxHp)) * 30)));

  if (dmg >= 35) {
    pushFloatText(
      run,
      { x: b.pos.x + (nextRand(run) - 0.5) * 1.4, y: b.pos.y - 1.1 },
      `-${formatNum(dmg)}${b.staggerTimer > 0 ? '!!' : ''}`,
      b.staggerTimer > 0 ? '#facc15' : '#f8fafc',
      b.staggerTimer > 0,
    );
  }

  if (triggeredPhase2) {
    emitAudio(run, 'waaagh');
    pushShake(run, 14);
    pushVfx(run, {
      kind: 'ring_burst',
      pos: { ...b.pos },
      radius: 6.2,
      color: '#ef4444',
      duration: 0.55,
    });
    pushCallout(run, 'PHASE 2!!', '#ef4444', 1.6);
    // Deploy Phase-2 Reinforcements & Mine pressure immediately!
    if (run.enemies.length < 3) {
      if (b.bossId === 'scrap_colossus') {
        spawnEnemy(run, 'shield_warden', 4.5, 11.5, false);
        spawnEnemy(run, 'gunner', 13.5, 11.5, false);
      } else if (b.bossId === 'magma_pyrox') {
        spawnEnemy(run, 'repulsor', 4.2, 10.5, false);
        spawnEnemy(run, 'repulsor', 13.8, 10.5, false);
      } else {
        spawnEnemy(run, 'repulsor', 4.2, 10.2, false);
        spawnEnemy(run, 'shield_warden', 13.8, 10.2, false);
      }
    }
    if (run.mines.length < 3) {
      run.mines.push({
        id: run.nextId++,
        pos: clampArena({ x: 9.0, y: 15.0 }),
        vel: { x: 1.8, y: 0 },
        radius: 0.72,
        pulsePhase: 0.7,
      });
    }
    return false;
  }

  if (b.hp <= 0) {
    const bossName = b.name;
    const bossPos = { ...b.pos };
    run.boss = null;
    run.bossesDefeated += 1;
    run.score += 1500;
    addTeef(run, 30);
    run.hitstopTimer = Math.max(run.hitstopTimer, 0.12);
    pushShake(run, 18);
    emitAudio(run, 'coil_boom');
    pushVfx(run, {
      kind: 'explosion',
      pos: bossPos,
      radius: 5.5,
      color: '#facc15',
      duration: 0.75,
    });
    spawnParticles(run, bossPos, 36, '#f97316', '#facc15', 4, 16, 3, 6, 0.35, 0.9, true);
    run.enemies = [];
    run.mines = [];
    run.projectiles = [];
    run.telegraphs = [];
    run.chamberClearDelay = 0.95;
    pushBanner(run, `${bossName} OBLITERATED!!`, '#4ade80', 2.5);
    return true;
  }
  return false;
}

function detonateMercifulMarks(run: BlitzRunState): void {
  if (!hasBoon(run, 'merciful_krump')) return;
  const stats = computeOrcStats(run);
  const doomDmg = Math.round((stats.fireDmg + stats.lightningDmg) * 0.85);
  let detonated = 0;
  for (const e of run.enemies) {
    if (e.hp > 0 && e.doomMarked) {
      e.doomMarked = false;
      detonated += 1;
      pushVfx(run, {
        kind: 'explosion',
        pos: { ...e.pos },
        radius: Math.max(2.4, stats.fireRadius),
        color: '#e879f9',
        duration: 0.35,
      });
      damageEnemyElemental(run, e, doomDmg, 'electrocute');
    }
  }
  if (run.boss && run.boss.hp > 0 && run.boss.doomMarked) {
    run.boss.doomMarked = false;
    detonated += 1;
    pushVfx(run, {
      kind: 'explosion',
      pos: { ...run.boss.pos },
      radius: Math.max(3.0, stats.fireRadius),
      color: '#e879f9',
      duration: 0.4,
    });
    damageBoss(run, doomDmg, 'electrocute');
  }
  if (detonated > 0) {
    pushCallout(run, `MERCIFUL KRUMP x${detonated}!!`, '#e879f9', 1.45);
  }
}

function detonatePlasmaCoil(run: BlitzRunState, prop: BlitzProp): number {
  if (!prop.intact || prop.kind !== 'plasma_coil') return 0;
  const stats = computeOrcStats(run);
  const coilDmg = Math.round(stats.meleeDmg * 2.4);
  prop.intact = false;
  prop.respawnTimer = 14.0;
  emitAudio(run, 'coil_boom');
  pushShake(run, 13);
  pushVfx(run, {
    kind: 'explosion',
    pos: { ...prop.pos },
    radius: 4.3,
    color: '#38bdf8',
    duration: 0.5,
  });
  pushSplatter(run, prop.pos.x, prop.pos.y, 2.2, '#0284c7', 'scorch');
  spawnParticles(run, prop.pos, 24, '#38bdf8', '#fef08a', 4, 14, 2.5, 5.5, 0.25, 0.7, true);
  pushCallout(run, 'COIL DETONATED!!', '#38bdf8', 1.25);

  let coilKills = 0;
  for (let i = run.mines.length - 1; i >= 0; i--) {
    const m = run.mines[i];
    if (m && dist(prop.pos, m.pos) <= 4.5) run.mines.splice(i, 1);
  }
  for (const e of run.enemies) {
    if (e.hp > 0 && dist(prop.pos, e.pos) <= 4.3 + e.radius) {
      e.shieldFront = false;
      e.repulsorBubble = false;
      if (damageEnemy(run, e, coilDmg, 0, 'gib')) coilKills += 1;
    }
  }
  if (run.boss && run.boss.hp > 0 && dist(prop.pos, run.boss.pos) <= 4.3 + run.boss.radius) {
    if (damageBoss(run, coilDmg, 'gib', true)) coilKills += 1;
  }
  return coilKills;
}

export function executeSwipeCut(run: BlitzRunState, dx: number, dy: number): boolean {
  if (run.phase !== 'playing') return false;
  if (run.orc.swipeCd > 0.001) return false;
  const preview = previewSwipeCut(run, dx, dy);
  if (!preview.valid || !preview.hasPip) return false;

  const isWaaagh = run.orc.waaaghTimer > 0;
  const cd = isWaaagh ? WAAAGH_SWIPE_CD : BASE_SWIPE_CD;
  run.orc.swipeCd = cd;
  run.orc.maxSwipeCd = cd;
  if (!isWaaagh) {
    run.orc.dashPips = Math.max(0, run.orc.dashPips - 1.0);
  }

  const start = preview.start;
  const end = preview.end;
  const slashAngle = Math.atan2(end.y - start.y, end.x - start.x);
  run.orc.facing = slashAngle;
  run.orc.pos = { ...end };
  run.orc.parryGraceTimer = 0;
  run.orc.dashAnimTimer = 0.28;
  run.orc.dashPose = isWaaagh ? 'spin' : run.orc.dashPose === 'slash_a' ? 'slash_b' : 'slash_a';
  // Smooth 75ms visual dash travel + 4 fading pixel-art afterimage ghosts so your eye never loses the Orc!
  run.orc.dashInterp = {
    startX: start.x,
    startY: start.y,
    endX: end.x,
    endY: end.y,
    elapsed: 0,
    duration: 0.075,
  };
  for (let g = 0; g < 4; g++) {
    const frac = g / 4;
    run.orc.dashTrail.push({
      x: start.x + (end.x - start.x) * frac,
      y: start.y + (end.y - start.y) * frac,
      facing: slashAngle,
      pose: run.orc.dashPose,
      isWaaagh,
      age: g * 0.015,
      duration: 0.24,
    });
  }
  if (run.orc.dashTrail.length > 10) {
    run.orc.dashTrail.splice(0, run.orc.dashTrail.length - 10);
  }

  // Tapered Fruit-Ninja Blade Ribbon along the exact strike stroke!
  const ribbonColor = isWaaagh
    ? '#4ade80'
    : hasBoon(run, 'storm_wake')
      ? '#38bdf8'
      : hasBoon(run, 'magma_trail')
        ? '#f97316'
        : '#facc15';
  run.ribbons.push({
    id: run.nextId++,
    x1: start.x,
    y1: start.y,
    x2: end.x,
    y2: end.y,
    color: ribbonColor,
    coreColor: '#ffffff',
    width: isWaaagh ? 1.35 : 0.72,
    isWaaagh,
    age: 0,
    duration: 0.34,
  });

  // Resolve Mine Impact first (stops combo & hurts Orc BEFORE granting dash i-frames!)
  if (preview.hitsMine) {
    const mineTarget = preview.targets.find((t) => t.kind === 'mine');
    if (mineTarget) {
      const mIdx = run.mines.findIndex((m) => m.id === mineTarget.id);
      if (mIdx >= 0) run.mines.splice(mIdx, 1);
      emitAudio(run, 'mine_boom');
      pushVfx(run, {
        kind: 'explosion',
        pos: { ...mineTarget.pos },
        radius: 3.4,
        color: '#ef4444',
        duration: 0.5,
      });
      pushSplatter(run, mineTarget.pos.x, mineTarget.pos.y, 1.8, '#991b1b', 'crater');
      // Bounce back safely away from mine blast
      run.orc.pos = clampArena({
        x: mineTarget.pos.x - Math.cos(slashAngle) * 2.1,
        y: mineTarget.pos.y - Math.sin(slashAngle) * 2.1,
      });
      pushOutOfPillars(run.orc.pos, run.orc.radius, run.props);
      run.orc.dashInterp = {
        startX: start.x,
        startY: start.y,
        endX: run.orc.pos.x,
        endY: run.orc.pos.y,
        elapsed: 0,
        duration: 0.06,
      };
      hurtOrc(run, 1, mineTarget.pos, 'MINE!');
      return true;
    }
  }

  // Grant crisp Swift-Strike dash i-frames when NOT slicing into a Mine!
  run.orc.invulnTimer = Math.max(run.orc.invulnTimer, 0.12);

  // Resolve Deflects, Coils, Enemies, & Boss in spatial order!
  let kills = 0;
  let deflects = 0;
  let coils = 0;
  let blockedCount = 0;
  let hitAny = false;

  const stats = computeOrcStats(run);
  const enemyTargets = preview.targets.filter(
    (t) => t.kind === 'enemy' && !t.blockedByShield && !t.blockedByBubble,
  );
  const baseDmg = isWaaagh ? Math.round(stats.meleeDmg * 1.55) : stats.meleeDmg;
  const multiBonus = 1 + Math.max(0, enemyTargets.length - 1) * 0.25;
  const butcherMult = stats.critMult;
  const titanMult = hasBoon(run, 'titan_breaker') ? 1.35 : 1.0;
  run.slashCount += 1;

  for (const t of preview.targets) {
    if (run.phase !== 'playing') break;

    if (t.kind === 'bullet') {
      const pr = run.projectiles.find((p) => p.id === t.id && p.team === 'enemy');
      if (pr && t.deflectDir) {
        deflects += 1;
        run.totalDeflects += 1;
        hitAny = true;
        addRage(run, 6);
        if (deflects <= 3) addTeef(run, 3);
        if (hasBoon(run, 'tempest_blade')) {
          run.orc.dashPips = Math.min(run.orc.maxDashPips, run.orc.dashPips + 1.0);
          kills += triggerChainLightning(
            run,
            pr.pos,
            stats.lightningDmg,
            stats.lightningMinJumps,
            stats.lightningMaxJumps,
            '#e879f9',
          );
        }
        pr.team = 'player';
        pr.deflectable = false;
        pr.color = '#38bdf8';
        pr.damage = stats.parryDmg;
        pr.bouncesLeft = stats.parryBounces;
        pr.homing = true;
        const speed = Math.max(20, Math.hypot(pr.vel.x, pr.vel.y) * 2.2);
        pr.vel.x = t.deflectDir.x * speed;
        pr.vel.y = t.deflectDir.y * speed;
        pr.age = 0;
        pr.life = 2.2;
        emitAudio(run, 'deflect');
        pushFloatText(run, pr.pos, 'DEFLECT!!', '#38bdf8', true);
        spawnParticles(run, pr.pos, 10, '#38bdf8', '#ffffff', 4, 12, 2, 4, 0.15, 0.4, true);

        // Triple-Split Deflect boon: spawn extra homing flank rokkits!
        if (stats.parrySplits > 1) {
          const baseAng = Math.atan2(t.deflectDir.y, t.deflectDir.x);
          const extraCount = stats.parrySplits - 1;
          for (let s = 0; s < extraCount; s++) {
            const spread = (s % 2 === 0 ? -1 : 1) * (0.28 + Math.floor(s / 2) * 0.16);
            run.projectiles.push({
              id: run.nextId++,
              team: 'player',
              pos: { ...pr.pos },
              vel: {
                x: Math.cos(baseAng + spread) * speed * 0.95,
                y: Math.sin(baseAng + spread) * speed * 0.95,
              },
              radius: 0.45,
              damage: Math.round(stats.parryDmg * 0.55),
              deflectable: false,
              color: '#4ade80',
              bouncesLeft: Math.max(0, stats.parryBounces - 1),
              homing: true,
              sourceId: null,
              age: 0,
              life: 2.2,
            });
          }
        }

        // Static Deflect boon: unleash unified ⚡ M–N Chain Lightning!
        if (hasBoon(run, 'static_deflect') && stats.lightningUnlocked) {
          kills += triggerChainLightning(
            run,
            pr.pos,
            stats.lightningDmg,
            stats.lightningMinJumps,
            stats.lightningMaxJumps,
          );
        }
        detonateMercifulMarks(run);
      }
    } else if (t.kind === 'coil') {
      const prop = run.props.find((p) => p.id === t.id && p.intact);
      if (prop) {
        coils += 1;
        hitAny = true;
        kills += detonatePlasmaCoil(run, prop);
      }
    } else if (t.kind === 'enemy') {
      const e = run.enemies.find((x) => x.id === t.id && x.hp > 0);
      if (!e) continue;
      if (t.blockedByBubble) {
        blockedCount += 1;
        emitAudio(run, 'shield_clang');
        pushShake(run, 6);
        pushFloatText(run, e.pos, 'PARRY!', '#e879f9', true);
        spawnParticles(run, e.pos, 10, '#e879f9', '#38bdf8', 3, 10, 2, 3.8, 0.15, 0.38, true);
        continue;
      }
      if (t.blockedByShield) {
        blockedCount += 1;
        emitAudio(run, 'shield_clang');
        pushShake(run, 6);
        pushFloatText(run, e.pos, 'SHIELD!', '#facc15', true);
        spawnParticles(run, e.pos, 10, '#38bdf8', '#facc15', 3, 9, 2, 3.5, 0.15, 0.35, true);
        continue;
      }
      hitAny = true;
      const isCrit =
        Boolean(t.backstab) || (enemyTargets.length >= 3 && hasBoon(run, 'backstab_butcher'));
      const vsHeavy = e.isElite || e.stunTimer > 0 ? titanMult : 1.0;
      const dmg = Math.round(baseDmg * multiBonus * (isCrit ? butcherMult : 1.0) * vsHeavy);
      const dKind: DeathKind =
        isCrit && enemyTargets.length >= 3
          ? 'gib'
          : hasBoon(run, 'storm_wake')
            ? 'electrocute'
            : hasBoon(run, 'magma_trail')
              ? 'incinerate'
              : 'bisect';
      if (hasBoon(run, 'merciful_krump')) e.doomMarked = true;
      pushVfx(run, {
        kind: 'slash_arc',
        pos: { ...e.pos },
        angle: slashAngle,
        radius: 1.8,
        color: isWaaagh ? '#4ade80' : isCrit ? '#facc15' : '#f97316',
        duration: 0.22,
      });
      if (t.backstab) {
        run.totalBackstabs += 1;
        addTeef(run, 3);
        pushFloatText(run, e.pos, `CRIT -${formatNum(dmg)}`, '#4ade80', false);
      }
      // Wall-Slam Shockwave boon knockback!
      if (hasBoon(run, 'wall_slam_shockwave')) {
        e.vel.x += Math.cos(slashAngle) * 14.5;
        e.vel.y += Math.sin(slashAngle) * 14.5;
      }
      if (damageEnemy(run, e, dmg, slashAngle, dKind)) {
        kills += 1;
      }
    } else if (t.kind === 'boss' && run.boss && run.boss.hp > 0) {
      hitAny = true;
      const dmg = Math.round(baseDmg * multiBonus * titanMult);
      if (hasBoon(run, 'merciful_krump')) run.boss.doomMarked = true;
      pushVfx(run, {
        kind: 'slash_arc',
        pos: { ...run.boss.pos },
        angle: slashAngle,
        radius: 2.6,
        color: isWaaagh ? '#4ade80' : '#facc15',
        duration: 0.26,
      });
      if (damageBoss(run, dmg, 'bisect')) kills += 1;
    }
  }

  // Unified Elemental Triggers along Swift Strikes (require contact — no whiff-casting in empty air!)
  const landedContact = hitAny || deflects > 0;
  // 1. ⚡ LIGHTNING: Chains to M–N enemies from landing point on hit or parry!
  if (stats.lightningUnlocked && landedContact) {
    kills += triggerChainLightning(
      run,
      end,
      Math.round(stats.lightningDmg * 0.65),
      stats.lightningMinJumps,
      stats.lightningMaxJumps,
    );
    if (hasBoon(run, 'arc_surge') && run.slashCount % 2 === 0) {
      kills += triggerChainLightning(
        run,
        start,
        stats.lightningDmg,
        stats.lightningMinJumps,
        stats.lightningMaxJumps,
        '#7dd3fc',
      );
    }
    detonateMercifulMarks(run);
  }
  // 2. 🔥 FIRE: Leaves an AoE Fire Trail (skipped if stopped cold by a front shield/dome!)
  if (stats.fireUnlocked && (blockedCount === 0 || landedContact)) {
    run.telegraphs.push({
      id: run.nextId++,
      team: 'player',
      kind: 'fire_trail',
      pos: { ...start },
      endPos: { ...end },
      radius: Math.max(1.2, stats.fireRadius * 0.65),
      damage: Math.round(stats.fireDmg * 0.32),
      color: '#f97316',
      age: 0,
      duration: 2.0,
      tickTimer: 0.45,
    });
  }
  if (hasBoon(run, 'aftershock_dive') && (blockedCount === 0 || landedContact)) {
    const aftDmg = Math.round(stats.meleeDmg * 0.75);
    pushVfx(run, {
      kind: 'ring_burst',
      pos: { ...end },
      radius: 2.9,
      color: '#facc15',
      duration: 0.35,
    });
    for (const e of run.enemies) {
      if (e.hp > 0 && dist(end, e.pos) <= 2.9 + e.radius) {
        if (!e.repulsorBubble && !e.shieldFront) {
          e.stunTimer = Math.max(e.stunTimer, 1.0);
        }
        if (damageEnemyElemental(run, e, aftDmg, 'pancake')) kills += 1;
      }
    }
    if (run.boss && run.boss.hp > 0 && dist(end, run.boss.pos) <= 2.9 + run.boss.radius) {
      damageBoss(run, aftDmg, 'pancake');
    }
    if (hasBoon(run, 'thunder_quake') && stats.lightningUnlocked && landedContact) {
      kills += triggerChainLightning(
        run,
        end,
        stats.lightningDmg,
        stats.lightningMinJumps,
        stats.lightningMaxJumps,
      );
    }
  }

  // GENJI RESET + FRUIT NINJA BLITZ COMBOS + HITSTOP!
  const didReset = kills > 0 || deflects > 0 || coils > 0;
  if (didReset) {
    run.orc.dashPips = Math.min(run.orc.maxDashPips, run.orc.dashPips + 1.0);
  }

  const totalAction = kills + deflects;
  if (totalAction >= 3) {
    run.totalMultiSlices += 1;
    run.orc.blitzTier = Math.min(5, run.orc.blitzTier + 1);
    run.orc.blitzTimer = 4.0;
    addRage(run, 10);
    addTeef(run, 7);
    run.hitstopTimer = Math.max(run.hitstopTimer, 0.075);
    pushShake(run, 12);
    emitAudio(run, 'kill_3');
    pushCallout(run, `${totalAction}x KRUMP BLITZ!!`, '#facc15', 1.4);
    if (hasBoon(run, 'god_blade_overdrive')) {
      run.orc.waaaghTimer = Math.max(run.orc.waaaghTimer, 1.4);
      pushCallout(run, 'GOD-BLADE OVERDRIVE!!', '#e879f9', 1.45);
    }
  } else if (totalAction === 2) {
    run.totalMultiSlices += 1;
    run.orc.blitzTimer = Math.max(run.orc.blitzTimer, 3.2);
    addRage(run, 5);
    addTeef(run, 4);
    run.hitstopTimer = Math.max(run.hitstopTimer, 0.05);
    pushShake(run, 8);
    emitAudio(run, 'kill_2');
    pushCallout(run, 'DOUBLE SLICE!!', '#4ade80', 1.2);
  } else if (kills === 1) {
    run.orc.blitzTimer = Math.max(run.orc.blitzTimer, 2.5);
    run.hitstopTimer = Math.max(run.hitstopTimer, 0.042);
    pushShake(run, 6);
    emitAudio(run, 'kill_1');
  } else if (deflects > 0) {
    run.hitstopTimer = Math.max(run.hitstopTimer, 0.05);
    pushShake(run, 7);
  } else if (hitAny) {
    run.hitstopTimer = Math.max(run.hitstopTimer, 0.032);
    pushShake(run, 5);
    emitAudio(run, 'slash_crit');
  } else if (blockedCount === 0) {
    emitAudio(run, 'slash');
  }

  return true;
}

// =============================================================================
// Boss Choreography (Boss 1 Scrap-Colossus & Boss 2 Magma Overlord Pyrox)
// =============================================================================

function triggerBossAbility(run: BlitzRunState, b: BlitzBoss): void {
  b.scriptStep += 1;
  const enraged = b.hp <= b.maxHp * 0.5;
  const toOrc = Math.atan2(run.orc.pos.y - b.pos.y, run.orc.pos.x - b.pos.x);
  b.facing = toOrc;

  if (b.bossId === 'scrap_colossus') {
    const step = b.scriptStep % 3;
    if (step === 1) {
      b.cast = {
        kind: 'gatling_fan',
        name: 'GATLING BARRAGE',
        elapsed: 0,
        duration: enraged ? 0.68 : 0.85,
        targetPos: { ...run.orc.pos },
        angle: toOrc,
      };
    } else if (step === 2) {
      // Twin-Ring Crushing Slam (on Orc + offset ring in Phase 2!)
      const slamDur = enraged ? 0.98 : 1.18;
      b.cast = {
        kind: 'overhead_slam',
        name: 'CRUSHING SLAM',
        elapsed: 0,
        duration: slamDur,
        targetPos: { ...run.orc.pos },
        angle: toOrc,
      };
      run.telegraphs.push({
        id: run.nextId++,
        team: 'enemy',
        kind: 'circle',
        pos: { ...run.orc.pos },
        radius: 3.9,
        damage: 1,
        color: '#ef4444',
        age: 0,
        duration: slamDur,
      });
      if (enraged) {
        run.telegraphs.push({
          id: run.nextId++,
          team: 'enemy',
          kind: 'circle',
          pos: { ...b.pos },
          radius: 4.2,
          damage: 1,
          color: '#f97316',
          age: 0,
          duration: slamDur + 0.35,
        });
      }
    } else {
      // Fast Bull-Charge — bait into Obsidian Pillar for 2x Stagger!
      const endPos = clampArena({
        x: b.pos.x + Math.cos(toOrc) * 15,
        y: b.pos.y + Math.sin(toOrc) * 15,
      });
      const chargeDur = enraged ? 0.95 : 1.15;
      b.cast = {
        kind: 'bull_charge',
        name: 'BULL-CHARGE',
        elapsed: 0,
        duration: chargeDur,
        targetPos: endPos,
        angle: toOrc,
      };
      run.telegraphs.push({
        id: run.nextId++,
        team: 'enemy',
        kind: 'line',
        pos: { ...b.pos },
        endPos,
        width: 2.9,
        radius: 15,
        damage: 0,
        color: '#facc15',
        age: 0,
        duration: chargeDur,
      });
    }
    return;
  }

  // Boss 3: Void Archon Nyx!
  if (b.bossId === 'void_archon') {
    const step = b.scriptStep % 3;
    if (step === 1) {
      b.cast = {
        kind: 'void_orb_barrage',
        name: 'VOID ORB BARRAGE',
        elapsed: 0,
        duration: enraged ? 0.65 : 0.82,
        targetPos: { ...run.orc.pos },
        angle: toOrc,
      };
    } else if (step === 2) {
      // Solar Cross-Beams + Phase-2 center Nova!
      const vx = run.orc.pos.x < 9 ? 5.8 : 12.2;
      const hy = run.orc.pos.y < 12 ? 9.2 : 15.2;
      const beamDur = enraged ? 1.12 : 1.32;
      run.telegraphs.push({
        id: run.nextId++,
        team: 'enemy',
        kind: 'band',
        pos: { x: vx, y: ARENA_H * 0.5 },
        radius: 2.8,
        bandXMin: vx - 2.8,
        bandXMax: vx + 2.8,
        damage: 1,
        color: '#facc15',
        age: 0,
        duration: beamDur,
      });
      run.telegraphs.push({
        id: run.nextId++,
        team: 'enemy',
        kind: 'band',
        pos: { x: ARENA_W * 0.5, y: hy },
        radius: 2.8,
        bandYMin: hy - 2.8,
        bandYMax: hy + 2.8,
        damage: 1,
        color: '#facc15',
        age: 0,
        duration: beamDur,
      });
      if (enraged) {
        // Phase-2 Solar Cross adds 2 crisp parryable Void Orbs without cluttering the safe quadrants!
        for (const off of [-0.28, 0.28]) {
          const ang = toOrc + off;
          run.projectiles.push({
            id: run.nextId++,
            team: 'enemy',
            pos: { x: b.pos.x + Math.cos(ang) * 1.7, y: b.pos.y + Math.sin(ang) * 1.7 },
            vel: { x: Math.cos(ang) * 6.8, y: Math.sin(ang) * 6.8 },
            radius: 0.52,
            damage: 1,
            deflectable: true,
            color: '#a855f7',
            bouncesLeft: 0,
            homing: false,
            sourceId: b.id,
            age: 0,
            life: 4.4,
          });
        }
      }
      b.abilityCd = enraged ? 1.25 : 1.7;
    } else {
      // Warp Blink & Tight Void Donut + Swarmers
      b.pos = clampArena({
        x: b.pos.x < 9 ? 12.8 : 5.2,
        y: 6.2 + nextRand(run) * 4.5,
      });
      run.telegraphs.push({
        id: run.nextId++,
        team: 'enemy',
        kind: 'donut',
        pos: { ...b.pos },
        innerRadius: 3.3,
        radius: 15.5,
        damage: 1,
        color: '#a855f7',
        age: 0,
        duration: enraged ? 1.18 : 1.38,
      });
      if (run.enemies.length < 3) {
        spawnEnemy(run, 'swarmer', b.pos.x - 2.2, b.pos.y + 1.8);
        spawnEnemy(run, 'swarmer', b.pos.x + 2.2, b.pos.y + 1.8);
      }
      b.abilityCd = enraged ? 1.4 : 1.85;
    }
    return;
  }

  // Boss 2: Magma Overlord Pyrox!
  const step = b.scriptStep % 3;
  if (step === 1) {
    b.cast = {
      kind: 'fireball_volley',
      name: 'MAGMA VOLLEY',
      elapsed: 0,
      duration: enraged ? 0.65 : 0.82,
      targetPos: { ...run.orc.pos },
      angle: toOrc,
    };
  } else if (step === 2) {
    // 3-Band Magma Safety Dance — ALWAYS leaves 1 crystal-clear safe lane (NEVER overlaps all 3!)
    const safeLane = Math.floor(b.scriptStep / 3) % 3;
    const danceDur = enraged ? 1.22 : 1.4;
    for (let lane = 0; lane < 3; lane++) {
      if (lane === safeLane) continue;
      run.telegraphs.push({
        id: run.nextId++,
        team: 'enemy',
        kind: 'band',
        pos: { x: lane * 6 + 3, y: ARENA_H * 0.5 },
        radius: 3,
        bandXMin: lane * 6,
        bandXMax: (lane + 1) * 6,
        damage: 1,
        color: '#f97316',
        age: 0,
        duration: danceDur,
      });
    }
    if (enraged) {
      // Phase-2 Dance adds 2 crisp parryable fireballs while keeping the safe lane 100% readable!
      for (const off of [-0.24, 0.24]) {
        const ang = toOrc + off;
        run.projectiles.push({
          id: run.nextId++,
          team: 'enemy',
          pos: { x: b.pos.x + Math.cos(ang) * 1.6, y: b.pos.y + Math.sin(ang) * 1.6 },
          vel: { x: Math.cos(ang) * 6.8, y: Math.sin(ang) * 6.8 },
          radius: 0.45,
          damage: 1,
          deflectable: true,
          color: '#f97316',
          bouncesLeft: 0,
          homing: false,
          sourceId: b.id,
          age: 0,
          life: 4.2,
        });
      }
    }
    b.abilityCd = enraged ? 1.25 : 1.7;
  } else {
    // Tight Molten Donut Ring (Safe Eye stays 100% clear of other telegraphs!) + Drifting Mine
    run.telegraphs.push({
      id: run.nextId++,
      team: 'enemy',
      kind: 'donut',
      pos: { ...b.pos },
      innerRadius: 3.3,
      radius: 15.0,
      damage: 1,
      color: '#f97316',
      age: 0,
      duration: enraged ? 1.24 : 1.42,
    });
    if (run.mines.length < 3) {
      run.mines.push({
        id: run.nextId++,
        pos: clampArena({ x: 3.5 + nextRand(run) * 11, y: 12 + nextRand(run) * 7 }),
        vel: { x: (nextRand(run) - 0.5) * 2.0, y: 0 },
        radius: 0.72,
        pulsePhase: 0,
      });
    }
    b.abilityCd = enraged ? 1.25 : 1.7;
  }
}

function finishBossCast(run: BlitzRunState, b: BlitzBoss): void {
  const cast = b.cast;
  b.cast = null;
  if (!cast) return;
  const enraged = b.hp <= b.maxHp * 0.5;

  if (cast.kind === 'void_orb_barrage') {
    const count = enraged ? 7 : 5;
    const spread = enraged ? 1.25 : 1.02;
    const spd = enraged ? 7.6 : 6.8;
    for (let i = 0; i < count; i++) {
      const ang = cast.angle - spread * 0.5 + (spread * i) / (count - 1);
      run.projectiles.push({
        id: run.nextId++,
        team: 'enemy',
        pos: { x: b.pos.x + Math.cos(ang) * 1.7, y: b.pos.y + Math.sin(ang) * 1.7 },
        vel: { x: Math.cos(ang) * spd, y: Math.sin(ang) * spd },
        radius: 0.54,
        damage: 1,
        deflectable: true,
        color: '#a855f7',
        bouncesLeft: 0,
        homing: false,
        sourceId: b.id,
        age: 0,
        life: 4.6,
      });
    }
    emitAudio(run, 'boss_slam');
    b.abilityCd = enraged ? 1.25 : 1.75;
    return;
  }

  if (cast.kind === 'gatling_fan' || cast.kind === 'fireball_volley') {
    const count = enraged ? 7 : 5;
    const spread = enraged ? 1.18 : 0.96;
    const spd = (cast.kind === 'fireball_volley' ? 7.4 : 6.8) * (enraged ? 1.1 : 1.0);
    const col = cast.kind === 'fireball_volley' ? '#f97316' : '#f472b6';
    for (let i = 0; i < count; i++) {
      const ang = cast.angle - spread * 0.5 + (spread * i) / (count - 1);
      run.projectiles.push({
        id: run.nextId++,
        team: 'enemy',
        pos: { x: b.pos.x + Math.cos(ang) * 1.6, y: b.pos.y + Math.sin(ang) * 1.6 },
        vel: { x: Math.cos(ang) * spd, y: Math.sin(ang) * spd },
        radius: 0.45,
        damage: 1,
        deflectable: true,
        color: col,
        bouncesLeft: 0,
        homing: false,
        sourceId: b.id,
        age: 0,
        life: 4.2,
      });
    }
    emitAudio(run, 'boss_slam');
    b.abilityCd = enraged ? 1.25 : 1.75;
  } else if (cast.kind === 'overhead_slam') {
    emitAudio(run, 'boss_slam');
    pushShake(run, 12);
    b.abilityCd = enraged ? 1.2 : 1.65;
  } else if (cast.kind === 'bull_charge') {
    b.charging = true;
    b.chargeDir = { x: Math.cos(cast.angle), y: Math.sin(cast.angle) };
    b.chargeTimer = 1.15;
    emitAudio(run, 'boss_slam');
    b.abilityCd = enraged ? 1.35 : 1.85;
  }
}

// =============================================================================
// Main Fixed-Timestep Pure Real-Time Loop (with Hitstop & Bullet-Time Focus!)
// =============================================================================

export function stepBlitz(run: BlitzRunState, rawDtInput: number, aimingSlowMo = false): void {
  if (run.phase !== 'playing') return;
  const realDt = clamp(rawDtInput, 0, 0.05);
  run.totalRunElapsed += realDt;

  // Screen shake, banners, callout rail, damage indicator, swipe cadence CD & smooth dash ghosts tick in real time!
  run.shakeIntensity = Math.max(0, run.shakeIntensity - 34 * realDt);
  if (run.orc.swipeCd > 0) run.orc.swipeCd = Math.max(0, run.orc.swipeCd - realDt);
  if (run.bannerTimer > 0) run.bannerTimer = Math.max(0, run.bannerTimer - realDt);
  if (run.damageIndicator) {
    run.damageIndicator.age += realDt;
    if (run.damageIndicator.age >= run.damageIndicator.duration) run.damageIndicator = null;
  }
  for (let i = run.calloutRail.length - 1; i >= 0; i--) {
    const item = run.calloutRail[i];
    if (!item) continue;
    item.age += realDt;
    if (item.age >= item.duration) run.calloutRail.splice(i, 1);
  }
  if (run.orc.dashInterp) {
    run.orc.dashInterp.elapsed += realDt;
    if (run.orc.dashInterp.elapsed >= run.orc.dashInterp.duration) {
      run.orc.dashInterp = null;
    }
  }
  for (let i = run.orc.dashTrail.length - 1; i >= 0; i--) {
    const g = run.orc.dashTrail[i];
    if (!g) continue;
    g.age += realDt;
    if (g.age >= g.duration) run.orc.dashTrail.splice(i, 1);
  }

  // Hitstop micro-freeze (preserves crisp physical impact crunch!)
  if (run.hitstopTimer > 0) {
    run.hitstopTimer = Math.max(0, run.hitstopTimer - realDt);
    return;
  }

  // Katana Zero Bullet-Time Focus Gauge + Free Clutch Parry Grace while hold-dragging
  if (aimingSlowMo && run.orc.parryGraceTimer > 0) {
    run.timeScale = 0.22;
    run.orc.parryGraceTimer = Math.max(0, run.orc.parryGraceTimer - realDt);
  } else if (aimingSlowMo && run.orc.focus > 0.03) {
    run.timeScale = 0.22;
    run.orc.focus = Math.max(0, run.orc.focus - realDt);
  } else {
    run.timeScale = 1.0;
    run.orc.parryGraceTimer = Math.max(0, run.orc.parryGraceTimer - realDt);
    const focusRegen = hasBoon(run, 'chronos_master') ? BASE_FOCUS_REGEN * 1.5 : BASE_FOCUS_REGEN;
    run.orc.focus = Math.min(run.orc.maxFocus, run.orc.focus + focusRegen * realDt);
    // Chamber 1-1 Wave 2 gentle Parry tutorial slow-mo when the 1st orb flies in!
    if (run.chamberIndex === 0 && run.waveIndex === 1 && run.totalDeflects === 0) {
      const tutorialOrb = run.projectiles.some(
        (p) =>
          p.team === 'enemy' && p.deflectable && p.age >= 0.15 && dist(p.pos, run.orc.pos) <= 7.8,
      );
      if (tutorialOrb) run.timeScale = 0.35;
    }
  }

  const dt = realDt * run.timeScale * WORLD_TIME_SCALE;
  run.elapsed += dt;
  if (run.rangedDirectorCd > 0) run.rangedDirectorCd = Math.max(0, run.rangedDirectorCd - dt);

  // 1. Orc Timers, Dash Pip Recharge & Blitz Decay
  const orc = run.orc;
  if (orc.invulnTimer > 0) orc.invulnTimer = Math.max(0, orc.invulnTimer - dt);
  if (orc.hitFlash > 0) orc.hitFlash = Math.max(0, orc.hitFlash - realDt);
  if (orc.dashAnimTimer > 0) orc.dashAnimTimer = Math.max(0, orc.dashAnimTimer - realDt);
  if (orc.waaaghTimer > 0) orc.waaaghTimer = Math.max(0, orc.waaaghTimer - dt);
  if (orc.blitzTimer > 0) {
    orc.blitzTimer = Math.max(0, orc.blitzTimer - dt);
    if (orc.blitzTimer === 0) {
      orc.blitzTier = 0;
      orc.comboCount = 0;
    }
  }

  const pipRate =
    BASE_PIP_REGEN *
    (hasBoon(run, 'overcharged_pips') ? 1.3 : 1.0) *
    (orc.waaaghTimer > 0 ? 2.4 : 1.0);
  if (orc.dashPips < orc.maxDashPips) {
    orc.dashPips = Math.min(orc.maxDashPips, orc.dashPips + pipRate * dt);
  }

  // 2. Chamber Clear Transition -> Next Wave, Grot Pinata Exit, OR War-God Boon Draft!
  if (run.chamberClearDelay > 0) {
    run.chamberClearDelay = Math.max(0, run.chamberClearDelay - realDt);
    if (run.chamberClearDelay === 0) {
      if (run.chamberIndex >= TOTAL_CHAMBERS - 1) {
        run.phase = 'victory';
        emitAudio(run, 'victory');
      } else if (run.pendingReward === 'grot_pinata') {
        const nextIdx = Math.min(TOTAL_CHAMBERS - 1, run.chamberIndex + 1);
        run.doorOptions = buildDoorOptions(run, nextIdx);
        run.phase = 'door_choice';
      } else {
        const opts = rollDraftOptions(run.boons, run.boonLevels, () => nextRand(run), {
          preferAspect: run.pendingAspect,
          isElite: run.pendingReward === 'elite_room',
        });
        run.draftOptions = opts;
        run.draftChoices = opts.map((o) => o.id);
        run.phase = 'boon_draft';
      }
      return;
    }
  }

  // 2b. Grot Pinata Bonus Room 11s Countdown & Continuous Spawning!
  if (run.pendingReward === 'grot_pinata' && run.pinataTimer > 0 && run.chamberClearDelay === 0) {
    run.pinataTimer = Math.max(0, run.pinataTimer - dt);
    if (run.enemies.length < 6 && run.pinataTimer > 1.2) {
      spawnEnemy(run, 'grot', 2.5 + nextRand(run) * 13.0, 3.5 + nextRand(run) * 14.0, false);
    }
    if (run.pinataTimer === 0) {
      run.enemies = [];
      run.chamberClearDelay = 0.7;
      emitAudio(run, 'chamber_clear');
      pushBanner(run, `PINATA COMPLETE!! ${run.teef} TEEF IN DA STASH!`, '#facc15', 2.2);
    }
  }

  // 3. Props (Plasma Coil Respawn)
  for (const p of run.props) {
    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);
    if (!p.intact && p.kind === 'plasma_coil' && p.respawnTimer > 0) {
      p.respawnTimer = Math.max(0, p.respawnTimer - dt);
      if (p.respawnTimer === 0) {
        p.intact = true;
        pushFloatText(run, p.pos, 'COIL ARMED!', '#38bdf8');
      }
    }
  }

  // 4. Spiked Red Plasma Mines (Gentle patrol drift bouncing cleanly off walls)
  for (const m of run.mines) {
    m.pulsePhase += dt * 6;
    m.pos.x += m.vel.x * dt;
    m.pos.y += m.vel.y * dt;
    if (m.pos.x <= 2.0 || m.pos.x >= ARENA_W - 2.0) m.vel.x *= -1;
    if (m.pos.y <= 3.0 || m.pos.y >= ARENA_H - 2.5) m.vel.y *= -1;
    m.pos = clampArena(m.pos);
  }

  // 5. Enemies (Movement, Shield Facing, Ranged Volleys, Wall-Slam Knockback!)
  for (let i = run.enemies.length - 1; i >= 0; i--) {
    const e = run.enemies[i];
    if (!e || e.hp <= 0) {
      run.enemies.splice(i, 1);
      continue;
    }
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - realDt);
    if (e.stunTimer > 0) {
      e.stunTimer = Math.max(0, e.stunTimer - dt);
      continue;
    }

    // Wall-Slam Knockback Physics (Hades Poseidon-style wall crunch!)
    if (Math.hypot(e.vel.x, e.vel.y) > 0.4) {
      e.pos.x += e.vel.x * dt;
      e.pos.y += e.vel.y * dt;
      const damp = Math.exp(-6.0 * dt);
      e.vel.x *= damp;
      e.vel.y *= damp;
      const hitWall =
        e.pos.x <= 1.35 ||
        e.pos.x >= ARENA_W - 1.35 ||
        e.pos.y <= 1.45 ||
        e.pos.y >= ARENA_H - 1.35;
      const hitPillar = run.props.some(
        (p) => p.intact && p.kind === 'pillar' && dist(e.pos, p.pos) <= p.radius + e.radius + 0.15,
      );
      if (hitWall || hitPillar) {
        const wsStats = computeOrcStats(run);
        const wsDmg = Math.round(wsStats.meleeDmg * 2.1);
        e.vel.x = 0;
        e.vel.y = 0;
        emitAudio(run, 'wall_slam');
        pushShake(run, 8);
        pushFloatText(run, e.pos, `SLAM -${formatNum(wsDmg)}`, '#facc15', true);
        damageEnemy(run, e, wsDmg, 0, 'pancake');
        if (hasBoon(run, 'thunder_quake') && wsStats.lightningUnlocked) {
          triggerChainLightning(
            run,
            e.pos,
            wsStats.lightningDmg,
            wsStats.lightningMinJumps,
            wsStats.lightningMaxJumps,
          );
        }
      }
      e.pos = clampArena(e.pos);
      pushOutOfPillars(e.pos, e.radius, run.props);
      if (e.hp <= 0) {
        run.enemies.splice(i, 1);
        continue;
      }
    }

    const dToOrc = dist(e.pos, orc.pos);
    const angToOrc = Math.atan2(orc.pos.y - e.pos.y, orc.pos.x - e.pos.x);
    // Shield-Wardens turn VERY slowly (~27°/s) so sidestepping & backstabbing feels generous & crisp!
    if (e.shieldFront) {
      const diff = wrapAngle(angToOrc - e.facing);
      e.facing += clamp(diff, -0.48 * dt, 0.48 * dt);
    } else {
      e.facing = angToOrc;
    }

    if (e.archetype === 'grot') {
      // Treasure Grots flee away from the Orc and bounce cleanly off arena walls!
      const fleeAng = angToOrc + Math.PI + Math.sin(run.elapsed * 3.5 + e.id) * 0.5;
      const step = e.moveSpeed * dt;
      e.pos.x += Math.cos(fleeAng) * step;
      e.pos.y += Math.sin(fleeAng) * step;
      e.facing = fleeAng;
      e.walkCycle += step;
      pushOutOfPillars(e.pos, e.radius, run.props);
      e.pos = clampArena(e.pos);
      continue;
    }

    const isRanged =
      e.archetype === 'gunner' || e.archetype === 'sniper' || e.archetype === 'repulsor';
    const desiredDist =
      e.archetype === 'sniper'
        ? 10.2
        : e.archetype === 'repulsor'
          ? 8.5
          : e.archetype === 'gunner'
            ? 7.4
            : 1.1;
    if (e.windupTimer <= 0) {
      if (dToOrc > desiredDist + 0.5) {
        const step = e.moveSpeed * dt;
        e.pos.x += Math.cos(angToOrc) * step;
        e.pos.y += Math.sin(angToOrc) * step;
        e.walkCycle += step;
        pushOutOfPillars(e.pos, e.radius, run.props);
        e.pos = clampArena(e.pos);
      } else if (isRanged && dToOrc < desiredDist - 2.4) {
        // Ranged enemies backpedal when you rush them so deflecting shots pays off!
        const step = e.moveSpeed * 0.8 * dt;
        e.pos.x -= Math.cos(angToOrc) * step;
        e.pos.y -= Math.sin(angToOrc) * step;
        e.walkCycle += step;
        pushOutOfPillars(e.pos, e.radius, run.props);
        e.pos = clampArena(e.pos);
      }
    }

    if (e.windupTimer > 0) {
      e.windupTimer = Math.max(0, e.windupTimer - dt);
      if (e.windupTimer === 0 && isRanged) {
        e.attackTimer = e.attackCd;
        if (e.archetype === 'repulsor') {
          // Big, super-readable magenta-cyan Plasma Orb meant to be PARRIED back!
          run.projectiles.push({
            id: run.nextId++,
            team: 'enemy',
            pos: { x: e.pos.x + Math.cos(angToOrc) * 1.0, y: e.pos.y + Math.sin(angToOrc) * 1.0 },
            vel: { x: Math.cos(angToOrc) * 6.0, y: Math.sin(angToOrc) * 6.0 },
            radius: 0.56,
            damage: 1,
            deflectable: true,
            color: '#e879f9',
            bouncesLeft: 0,
            homing: false,
            sourceId: e.id,
            age: 0,
            life: 4.8,
          });
        } else {
          const speed = e.archetype === 'sniper' ? 8.4 : 5.8;
          const shots = e.archetype === 'gunner' ? [-0.15, 0.15] : [0];
          for (const off of shots) {
            const a = angToOrc + off;
            run.projectiles.push({
              id: run.nextId++,
              team: 'enemy',
              pos: { x: e.pos.x + Math.cos(a) * 0.85, y: e.pos.y + Math.sin(a) * 0.85 },
              vel: { x: Math.cos(a) * speed, y: Math.sin(a) * speed },
              radius: 0.44,
              damage: 1,
              deflectable: true,
              color: e.archetype === 'sniper' ? '#facc15' : '#f472b6',
              bouncesLeft: 0,
              homing: false,
              sourceId: e.id,
              age: 0,
              life: 4.6,
            });
          }
        }
      }
    } else {
      e.attackTimer -= dt;
      if (e.attackTimer <= 0) {
        if (isRanged) {
          // Token-Based Attack Director: max 2 ranged windups at once, staggered >= 0.55s!
          const activeWindups = run.enemies.filter((x) => x.hp > 0 && x.windupTimer > 0).length;
          if (activeWindups < 2 && run.rangedDirectorCd <= 0) {
            e.windupTimer =
              e.archetype === 'sniper' ? 0.78 : e.archetype === 'repulsor' ? 0.68 : 0.48;
            run.rangedDirectorCd = 0.55;
          }
        } else if (dToOrc <= e.radius + orc.radius + 0.5) {
          e.attackTimer = e.attackCd;
          hurtOrc(run, 1, e.pos, 'MELEE!');
        }
      }
    }
  }
  if (run.phase !== 'playing') return;

  // 6. Boss AI
  if (run.boss && run.boss.hp > 0) {
    const b = run.boss;
    if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - realDt);
    if (b.invulnTimer > 0) b.invulnTimer = Math.max(0, b.invulnTimer - realDt);
    if (b.staggerTimer > 0) {
      b.staggerTimer = Math.max(0, b.staggerTimer - dt);
    } else if (b.charging) {
      b.chargeTimer = Math.max(0, b.chargeTimer - dt);
      const nx = b.pos.x + b.chargeDir.x * 12.6 * dt;
      const ny = b.pos.y + b.chargeDir.y * 12.6 * dt;
      const hitWall = nx <= 1.35 || nx >= ARENA_W - 1.35 || ny <= 1.45 || ny >= ARENA_H - 1.35;
      b.pos = clampArena({ x: nx, y: ny });

      let crashed = false;
      for (const p of run.props) {
        if (!p.intact || p.kind !== 'pillar') continue;
        if (dist(b.pos, p.pos) <= b.radius + p.radius + 0.15) {
          p.intact = false;
          b.charging = false;
          b.staggerTimer = 3.5;
          emitAudio(run, 'pillar_crash');
          pushShake(run, 16);
          pushSplatter(run, p.pos.x, p.pos.y, 2.0, '#64748b', 'crater');
          pushVfx(run, {
            kind: 'explosion',
            pos: { ...p.pos },
            radius: 3.6,
            color: '#facc15',
            duration: 0.55,
          });
          const crashDmg = Math.round(computeOrcStats(run).meleeDmg * 2.2);
          damageBoss(run, crashDmg, 'pancake', true);
          pushCallout(run, 'STUN 2x!!', '#facc15', 1.6);
          run.orc.dashPips = run.orc.maxDashPips;
          crashed = true;
          break;
        }
      }
      if (!crashed) {
        if (dist(b.pos, orc.pos) <= b.radius + orc.radius) hurtOrc(run, 1, b.pos, 'BOSS!');
        if (b.chargeTimer <= 0 || hitWall) b.charging = false;
      }
    } else if (b.cast) {
      b.cast.elapsed += dt;
      if (b.cast.elapsed >= b.cast.duration) finishBossCast(run, b);
    } else {
      const d = dist(b.pos, orc.pos);
      const hasArenaTelegraph = run.telegraphs.some(
        (t) => t.team === 'enemy' && (t.kind === 'band' || t.kind === 'donut'),
      );
      b.facing = Math.atan2(orc.pos.y - b.pos.y, orc.pos.x - b.pos.x);
      if (d > b.radius + orc.radius + 1.2) {
        const step = (b.hp <= b.maxHp * 0.5 ? 2.6 : 2.1) * dt;
        b.pos.x += Math.cos(b.facing) * step;
        b.pos.y += Math.sin(b.facing) * step;
        b.walkCycle += step;
        b.pos = clampArena(b.pos);
      } else if (
        !hasArenaTelegraph &&
        b.abilityCd > 0.35 &&
        !run.telegraphs.some((t) => t.team === 'enemy' && t.kind === 'circle')
      ) {
        // Anti-Face-Camp Cleave Punish! Never fires inside a Donut/Band safe zone!
        run.telegraphs.push({
          id: run.nextId++,
          team: 'enemy',
          kind: 'circle',
          pos: { ...b.pos },
          radius: b.radius + 2.2,
          damage: 1,
          color: '#ef4444',
          age: 0,
          duration: 0.85,
        });
        b.abilityCd = Math.max(0.55, b.abilityCd - 0.75);
      }
      // Pause next Boss ability while an arena-wide Band/Donut resolves so red telegraphs NEVER stack!
      if (!hasArenaTelegraph) {
        b.abilityCd -= dt;
        if (b.abilityCd <= 0) triggerBossAbility(run, b);
      }
    }
  }
  if (run.phase !== 'playing') return;

  // 7. Projectiles (Enemy Deflectable Shells & Deflected Player Counter-Rokkits!)
  for (let i = run.projectiles.length - 1; i >= 0; i--) {
    if (run.phase !== 'playing') return;
    const pr = run.projectiles[i];
    if (!pr) continue;
    pr.age += dt;
    if (pr.age >= pr.life) {
      run.projectiles.splice(i, 1);
      continue;
    }

    if (pr.team === 'player' && pr.homing) {
      const target = getNearestHostilePos(run, pr.pos, pr.sourceId);
      if (target) {
        const spd = Math.hypot(pr.vel.x, pr.vel.y);
        const curAng = Math.atan2(pr.vel.y, pr.vel.x);
        const desAng = Math.atan2(target.y - pr.pos.y, target.x - pr.pos.x);
        const diff = wrapAngle(desAng - curAng);
        const nextAng = curAng + clamp(diff, -7.5 * dt, 7.5 * dt);
        pr.vel.x = Math.cos(nextAng) * spd;
        pr.vel.y = Math.sin(nextAng) * spd;
      }
    }

    pr.pos.x += pr.vel.x * dt;
    pr.pos.y += pr.vel.y * dt;

    if (pr.pos.x < 0.5 || pr.pos.x > ARENA_W - 0.5 || pr.pos.y < 0.5 || pr.pos.y > ARENA_H - 0.5) {
      run.projectiles.splice(i, 1);
      continue;
    }

    // Pillars block enemy bullets for cover, while deflected player counter-shots soar straight through!
    if (pr.team === 'enemy') {
      const hitPillar = run.props.some(
        (p) => p.intact && p.kind === 'pillar' && dist(pr.pos, p.pos) <= p.radius + pr.radius * 0.5,
      );
      if (hitPillar) {
        spawnParticles(run, pr.pos, 5, pr.color, '#ffffff', 2, 7, 2, 3, 0.1, 0.25, true);
        run.projectiles.splice(i, 1);
        continue;
      }
    }

    if (pr.team === 'enemy') {
      if (dist(pr.pos, orc.pos) <= pr.radius + orc.radius * 0.8) {
        hurtOrc(run, pr.damage, pr.pos, 'SHOT!');
        run.projectiles.splice(i, 1);
      }
    } else {
      // Deflected player bullet! Can blow up Spiked Mines safely, detonate Coils, & destroy enemies/boss!
      let consumed = false;
      for (let mIdx = run.mines.length - 1; mIdx >= 0; mIdx--) {
        const m = run.mines[mIdx];
        if (m && dist(pr.pos, m.pos) <= pr.radius + m.radius) {
          pushVfx(run, {
            kind: 'explosion',
            pos: { ...m.pos },
            radius: 3.0,
            color: '#4ade80',
            duration: 0.4,
          });
          pushFloatText(run, m.pos, 'MINE SNIPED!!', '#4ade80', true);
          run.mines.splice(mIdx, 1);
          consumed = true;
          break;
        }
      }
      if (!consumed) {
        for (const p of run.props) {
          if (p.intact && p.kind === 'plasma_coil' && dist(pr.pos, p.pos) <= p.radius + pr.radius) {
            detonatePlasmaCoil(run, p);
            consumed = true;
            break;
          }
        }
      }
      if (
        !consumed &&
        run.boss &&
        run.boss.hp > 0 &&
        dist(pr.pos, run.boss.pos) <= run.boss.radius + pr.radius
      ) {
        // Bosses resist single-volley deflect cheese: scales cleanly with Parry Boss Dmg,
        // capped per projectile so even Triple-Split + Pinball chunks ~35-45% instead of 1-shotting!
        const bStats = computeOrcStats(run);
        const isSplit = pr.damage < bStats.parryDmg * 0.75;
        const rawBossDmg = isSplit ? Math.round(bStats.parryBossDmg * 0.52) : bStats.parryBossDmg;
        const capPerProj = Math.round(run.boss.maxHp * (isSplit ? 0.018 : 0.04));
        const bossBulletDmg = Math.min(rawBossDmg, Math.max(12, capPerProj));
        const killedBoss = damageBoss(run, bossBulletDmg, 'gib', true);
        consumed = true;
        if (killedBoss) break;
      }
      if (!consumed) {
        for (const e of run.enemies) {
          if (e.hp > 0 && dist(pr.pos, e.pos) <= e.radius + pr.radius + 0.2) {
            const ang = Math.atan2(pr.vel.y, pr.vel.x);
            if (e.repulsorBubble) {
              // Deflected shot SHATTERS the Aegis Repulsor dome for an instant PARRY KRUMP!!
              e.repulsorBubble = false;
              addRage(run, 10);
              run.hitstopTimer = Math.max(run.hitstopTimer, 0.065);
              pushShake(run, 12);
              emitAudio(run, 'coil_boom');
              pushVfx(run, {
                kind: 'ring_burst',
                pos: { ...e.pos },
                radius: 2.8,
                color: '#e879f9',
                duration: 0.35,
              });
              pushCallout(run, 'PARRY KRUMP!!', '#e879f9', 1.4);
              damageEnemy(run, e, Math.max(pr.damage, e.hp), ang, 'electrocute');
            } else if (e.shieldFront) {
              // Deflected shot SHATTERS Shield-Warden's front barrier!
              e.shieldFront = false;
              e.stunTimer = Math.max(e.stunTimer, 1.6);
              pushShake(run, 9);
              emitAudio(run, 'deflect');
              pushVfx(run, {
                kind: 'ring_burst',
                pos: { ...e.pos },
                radius: 2.2,
                color: '#facc15',
                duration: 0.3,
              });
              pushCallout(run, 'SHIELD SHATTERED!!', '#facc15', 1.35);
              damageEnemy(run, e, pr.damage, ang, 'gib');
            } else {
              damageEnemy(run, e, pr.damage, ang, 'gib');
            }
            if (pr.bouncesLeft > 0) {
              pr.bouncesLeft -= 1;
              pr.sourceId = null;
              const nextTarget = getNearestHostilePos(run, pr.pos, null);
              if (nextTarget) {
                const ba = Math.atan2(nextTarget.y - pr.pos.y, nextTarget.x - pr.pos.x);
                const spd = Math.hypot(pr.vel.x, pr.vel.y);
                pr.vel.x = Math.cos(ba) * spd;
                pr.vel.y = Math.sin(ba) * spd;
              } else {
                consumed = true;
              }
            } else {
              consumed = true;
            }
            break;
          }
        }
      }
      if (consumed) run.projectiles.splice(i, 1);
    }
  }
  if (run.phase !== 'playing') return;

  // 8. Telegraphs & Player Boon Trails (Fire / Lightning along swipe lines!)
  for (let i = run.telegraphs.length - 1; i >= 0; i--) {
    if (run.phase !== 'playing') return;
    const t = run.telegraphs[i];
    if (!t) continue;
    t.age += dt;

    if ((t.kind === 'fire_trail' || t.kind === 'lightning_trail') && t.endPos) {
      t.tickTimer = (t.tickTimer ?? 0.3) - dt;
      if (t.tickTimer <= 0) {
        t.tickTimer = t.kind === 'lightning_trail' ? 0.35 : 0.6;
        const dKind: DeathKind = t.kind === 'lightning_trail' ? 'electrocute' : 'incinerate';
        for (const e of run.enemies) {
          if (e.hp > 0 && pointToSegment(e.pos, t.pos, t.endPos).dist <= t.radius + e.radius) {
            damageEnemyElemental(run, e, t.damage, dKind);
          }
        }
        if (
          run.boss &&
          run.boss.hp > 0 &&
          pointToSegment(run.boss.pos, t.pos, t.endPos).dist <= t.radius + run.boss.radius
        ) {
          damageBoss(run, t.damage, dKind);
        }
        if (t.kind === 'lightning_trail') detonateMercifulMarks(run);
      }
      if (t.age >= t.duration) run.telegraphs.splice(i, 1);
      continue;
    }

    if (t.age >= t.duration) {
      if (t.team === 'enemy' && t.damage > 0) {
        if (t.kind === 'circle') {
          pushVfx(run, {
            kind: 'explosion',
            pos: { ...t.pos },
            radius: t.radius,
            color: t.color,
            duration: 0.4,
          });
          if (dist(orc.pos, t.pos) <= t.radius) hurtOrc(run, t.damage, t.pos, 'SLAM!');
        } else if (t.kind === 'band' && t.bandXMin !== undefined && t.bandXMax !== undefined) {
          pushShake(run, 9);
          if (orc.pos.x >= t.bandXMin && orc.pos.x <= t.bandXMax) {
            hurtOrc(run, t.damage, { x: (t.bandXMin + t.bandXMax) * 0.5, y: orc.pos.y }, 'MAGMA!');
          }
        } else if (t.kind === 'band' && t.bandYMin !== undefined && t.bandYMax !== undefined) {
          pushShake(run, 9);
          if (orc.pos.y >= t.bandYMin && orc.pos.y <= t.bandYMax) {
            hurtOrc(run, t.damage, { x: orc.pos.x, y: (t.bandYMin + t.bandYMax) * 0.5 }, 'BEAM!');
          }
        } else if (t.kind === 'donut' && t.innerRadius !== undefined) {
          pushShake(run, 9);
          const d = dist(orc.pos, t.pos);
          if (d >= t.innerRadius && d <= t.radius) hurtOrc(run, t.damage, t.pos, 'DONUT!');
        }
      }
      run.telegraphs.splice(i, 1);
    }
  }
  if (run.phase !== 'playing') return;

  // 9. Check Wave / Chamber Completion!
  if (
    run.chamberClearDelay === 0 &&
    run.pendingReward !== 'grot_pinata' &&
    !run.boss &&
    run.enemies.length === 0
  ) {
    if (run.waveIndex + 1 < run.totalWaves) {
      spawnWave(run, run.waveIndex + 1);
      pushBanner(run, `WAVE ${run.waveIndex + 1} / ${run.totalWaves}!!`, '#facc15', 2.0);
    } else {
      run.mines = [];
      run.projectiles = [];
      run.chamberClearDelay = 0.7;
      emitAudio(run, 'chamber_clear');
      pushBanner(run, `CHAMBER ${run.chamberCode} CLEARED!! PICK A WAR-GOD BOON!`, '#4ade80', 2.2);
    }
  }

  // 10. Step Ribbons, Corpses, Particles & VFX (in real time so juice stays snappy!)
  for (let i = run.ribbons.length - 1; i >= 0; i--) {
    const r = run.ribbons[i];
    if (!r) continue;
    r.age += realDt;
    if (r.age >= r.duration) run.ribbons.splice(i, 1);
  }
  for (let i = run.corpses.length - 1; i >= 0; i--) {
    const c = run.corpses[i];
    if (!c) continue;
    c.age += realDt;
    c.x += c.vx * realDt;
    c.y += c.vy * realDt;
    c.vx *= Math.exp(-5.5 * realDt);
    c.vy *= Math.exp(-5.5 * realDt);
    if (c.age >= c.duration) run.corpses.splice(i, 1);
  }
  for (let i = run.particles.length - 1; i >= 0; i--) {
    const pt = run.particles[i];
    if (!pt) continue;
    pt.age += realDt;
    if (pt.age >= pt.life) {
      run.particles.splice(i, 1);
      continue;
    }
    pt.x += pt.vx * realDt;
    pt.y += pt.vy * realDt;
    pt.z += pt.vz * realDt;
    pt.vz -= 16 * realDt;
    if (pt.z < 0) {
      pt.z = 0;
      pt.vz = Math.abs(pt.vz) * 0.35;
      pt.vx *= 0.6;
      pt.vy *= 0.6;
    }
  }
  for (let i = run.vfx.length - 1; i >= 0; i--) {
    const v = run.vfx[i];
    if (!v) continue;
    v.age += realDt;
    if (v.age >= v.duration) run.vfx.splice(i, 1);
  }
}

export { BLITZ_BOONS, BOON_MAP };
