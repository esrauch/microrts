/**
 * Pure simulation engine for GET TO DA CHOPPAH —
 * Immortal Space Orc Berserker ARPG (zero Canvas/DOM/WebAudio dependencies).
 *
 * Core loop:
 * - Unkillable God-Mode Carnage Clock (3:00): heavy hits knock you back & drain Frenzy, never kill you.
 * - Kill-Reset + Volatile Chain-Detonations: Leap Krump resets on kill; Choppa-Nado extends on kill & reflects plasma;
 *   Klaw Harpoon yanks packs OR zips you into heavies/barrels; War-God Meteor obliterates arenas.
 * - 5 bespoke weapon-matched enemy death modes: bisected, vaporized, electrocuted, cratered, shredded.
 */
import { ALTAR_MUTATION_INFO, buildChoppahStage, makeChoppahEnemy } from './choppah_stages';
import type {
  AftermathDecalKind,
  AltarMutationId,
  BerserkerState,
  ChoppahAudioEvent,
  ChoppahEnemy,
  ChoppahInput,
  ChoppahMap,
  ChoppahParticle,
  ChoppahProp,
  ChoppahRunState,
  ChoppahStageIndex,
  DeathKind,
  FrenzyRank,
  MutableVec2,
} from './choppah_types';
import type { Vec2 } from './mission_types';

const MAX_PARTICLES = 460;
const MAX_DEATH_ANIMS = 84;
const MAX_CHAIN_BLASTS = 32;
const CLOCK_SECONDS = 180;

const WAR_GOD_TAUNTS = [
  'GET TO DA CHOPPAH!! KEEP DAT KILL CHAIN BURNIN’!!',
  'MORK LOVES A GOOD CHAIN-DETONATION!! BLOW ‘EM ALL UP!!',
  'YE CAN’T DIE, YA GIT — ONLY SLOW DOWN!! MORE SPEED!!',
  'SMASH DA ALTARZ!! LEAP DA CHASMZ!! CHOP EVERYTHING!!',
] as const;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function nextRand(run: ChoppahRunState): number {
  let t = (run.rngState + 0x6d2b79f5) | 0;
  run.rngState = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function isChoppahWalkable(map: ChoppahMap, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return false;
  const t = map.tiles[ty * map.width + tx];
  return t === 'ground' || t === 'road';
}

export function findNearestWalkableTile(map: ChoppahMap, pos: Vec2): Vec2 {
  const cx = clamp(Math.floor(pos.x), 1, map.width - 2);
  const cy = clamp(Math.floor(pos.y), 1, map.height - 2);
  if (isChoppahWalkable(map, cx, cy)) {
    return { x: clamp(pos.x, 1.5, map.width - 1.5), y: clamp(pos.y, 1.5, map.height - 1.5) };
  }
  for (let r = 1; r <= 7; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        if (isChoppahWalkable(map, cx + dx, cy + dy)) {
          return { x: cx + dx + 0.5, y: cy + dy + 0.5 };
        }
      }
    }
  }
  return { x: map.width * 0.5, y: map.height * 0.5 };
}

export function computeFrenzyRank(score: number): FrenzyRank {
  if (score >= 760) return 'WAAAGH';
  if (score >= 560) return 'SS';
  if (score >= 380) return 'S';
  if (score >= 220) return 'A';
  if (score >= 95) return 'B';
  return 'C';
}

export function getFrenzyTierIndex(rank: FrenzyRank): number {
  switch (rank) {
    case 'C':
      return 0;
    case 'B':
      return 1;
    case 'A':
      return 2;
    case 'S':
      return 3;
    case 'SS':
      return 4;
    case 'WAAAGH':
      return 5;
  }
}

export function hasMutation(b: BerserkerState, id: AltarMutationId): boolean {
  return b.mutations.includes(id);
}

function emitAudio(run: ChoppahRunState, ev: ChoppahAudioEvent): void {
  if (run.audioEvents.length < 40) run.audioEvents.push(ev);
}

function pushShake(run: ChoppahRunState, intensity: number, dirX = 0, dirY = 1): void {
  if (intensity > run.shakeIntensity) {
    run.shakeIntensity = Math.min(18, intensity);
    const len = Math.hypot(dirX, dirY);
    run.shakeDirX = len > 0.01 ? dirX / len : 0;
    run.shakeDirY = len > 0.01 ? dirY / len : 1;
  }
}

function pushHitStop(run: ChoppahRunState, seconds: number): void {
  run.hitStopTimer = Math.max(run.hitStopTimer, Math.min(0.085, seconds));
}

function pushDecal(
  run: ChoppahRunState,
  kind: AftermathDecalKind,
  x: number,
  y: number,
  radius: number,
  angle = 0,
): void {
  run.pendingDecals.push({
    id: run.nextId++,
    kind,
    x,
    y,
    radius,
    angle,
    seed: Math.floor(nextRand(run) * 10000),
  });
}

function spawnParticle(run: ChoppahRunState, p: Omit<ChoppahParticle, 'id' | 'age'>): void {
  if (run.particles.length >= MAX_PARTICLES) {
    run.particles.shift();
  }
  run.particles.push({ ...p, id: run.nextId++, age: 0 });
}

function spawnParticleBurst(
  run: ChoppahRunState,
  pos: Vec2,
  count: number,
  kind: ChoppahParticle['kind'],
  color: string,
  color2: string,
  speedMin: number,
  speedMax: number,
  sizeMin: number,
  sizeMax: number,
  lifeMin: number,
  lifeMax: number,
  additive = false,
  coneAngle?: number,
  coneSpread?: number,
): void {
  for (let i = 0; i < count; i++) {
    const ang =
      coneAngle !== undefined && coneSpread !== undefined
        ? coneAngle + (nextRand(run) - 0.5) * coneSpread
        : nextRand(run) * Math.PI * 2;
    const spd = speedMin + nextRand(run) * (speedMax - speedMin);
    const sz = sizeMin + nextRand(run) * (sizeMax - sizeMin);
    const life = lifeMin + nextRand(run) * (lifeMax - lifeMin);
    spawnParticle(run, {
      kind,
      x: pos.x + (nextRand(run) - 0.5) * 0.35,
      y: pos.y + (nextRand(run) - 0.5) * 0.35,
      z: 0.15 + nextRand(run) * 0.45,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      vz: 2.2 + nextRand(run) * 4.5,
      color: i % 2 === 0 ? color : color2,
      color2,
      size: sz,
      life,
      additive,
    });
  }
}

function makeInitialBerserker(pos: Vec2): BerserkerState {
  return {
    pos: { x: pos.x, y: pos.y },
    vx: 0,
    vy: 0,
    z: 0,
    facing: -Math.PI / 2,
    radius: 0.58,
    speed: 7.4,
    action: 'idle',
    actionTimer: 0,
    actionDuration: 0.2,
    comboStep: 0,
    comboStepResetTimer: 0,
    swingCooldown: 0,
    walkCycleDist: 0,
    leapCd: 0,
    leapMaxCd: 4.0,
    leapResetFlash: 0,
    leapFrom: null,
    leapTo: null,
    leapTimer: 0,
    leapDuration: 0.26,
    harpoonCd: 0,
    harpoonMaxCd: 4.8,
    harpoonZipTo: null,
    harpoonZipTimer: 0,
    harpoonZipDuration: 0.16,
    spinCd: 0,
    spinMaxCd: 6.5,
    spinTimer: 0,
    spinMaxDuration: 2.2,
    spinTickTimer: 0,
    ultCharge: 35,
    meteorTimer: 0,
    meteorTarget: null,
    armorCrackTimer: 0,
    invulnTimer: 0,
    mutations: [],
  };
}

export function createChoppahRun(seed = 1981, stageIndex: ChoppahStageIndex = 0): ChoppahRunState {
  const run: ChoppahRunState = {
    seed,
    rngState: seed | 0,
    nextId: 1,
    phase: 'title',
    stageIndex,
    stageId: '',
    stageTitle: '',
    stageSubtitle: '',
    biome: 'volcanic_scrap',
    map: { width: 36, height: 104, tiles: [] },
    berserker: makeInitialBerserker({ x: 18, y: 96 }),
    enemies: [],
    props: [],
    projectiles: [],
    telegraphs: [],
    deathAnims: [],
    particles: [],
    vfx: [],
    afterimages: [],
    pendingDecals: [],
    audioEvents: [],
    dropChoppahPos: { x: 18, y: 8.5 },
    bossId: null,
    bossDefeated: false,
    clockRemaining: CLOCK_SECONDS,
    clockMax: CLOCK_SECONDS,
    elapsed: 0,
    comboCount: 0,
    bestCombo: 0,
    comboTimer: 0,
    comboMaxTimer: 4.6,
    frenzyScore: 0,
    frenzyRank: 'C',
    score: 0,
    totalKills: 0,
    deathCounts: {
      bisected: 0,
      cratered: 0,
      vaporized: 0,
      shredded: 0,
      electrocuted: 0,
    },
    altarsSmashed: 0,
    timesHit: 0,
    hitStopTimer: 0,
    shakeIntensity: 0,
    shakeDirX: 0,
    shakeDirY: 1,
    rankFlashTimer: 0,
    warGodLine: WAR_GOD_TAUNTS[0],
    warGodTimer: 4.5,
    finalRank: 'C',
  };
  loadChoppahStage(run, stageIndex, 'title');
  return run;
}

export function loadChoppahStage(
  run: ChoppahRunState,
  stageIndex: ChoppahStageIndex,
  targetPhase: 'title' | 'playing' = 'playing',
): void {
  run.stageIndex = stageIndex;
  run.rngState = (run.seed + stageIndex * 9973) | 0;
  run.nextId = 1;
  const built = buildChoppahStage(stageIndex, () => run.nextId++);
  run.phase = targetPhase;
  run.stageId = built.meta.id;
  run.stageTitle = built.meta.title;
  run.stageSubtitle = built.meta.subtitle;
  run.biome = built.meta.biome;
  run.map = built.map;
  run.berserker = makeInitialBerserker(built.spawnPos);
  run.enemies = built.enemies;
  run.props = built.props;
  run.projectiles = [];
  run.telegraphs = [];
  run.deathAnims = [];
  run.particles = [];
  run.vfx = [];
  run.afterimages = [];
  run.pendingDecals = [];
  run.audioEvents = [];
  run.dropChoppahPos = { ...built.dropChoppahPos };
  run.bossId = built.bossId;
  run.bossDefeated = false;
  run.clockRemaining = CLOCK_SECONDS;
  run.clockMax = CLOCK_SECONDS;
  run.elapsed = 0;
  run.comboCount = 0;
  run.bestCombo = 0;
  run.comboTimer = 0;
  run.frenzyScore = 0;
  run.frenzyRank = 'C';
  run.score = 0;
  run.totalKills = 0;
  run.deathCounts = {
    bisected: 0,
    cratered: 0,
    vaporized: 0,
    shredded: 0,
    electrocuted: 0,
  };
  run.altarsSmashed = 0;
  run.timesHit = 0;
  run.hitStopTimer = 0;
  run.shakeIntensity = 0;
  run.rankFlashTimer = 0;
  run.warGodLine = WAR_GOD_TAUNTS[stageIndex % WAR_GOD_TAUNTS.length] ?? WAR_GOD_TAUNTS[0];
  run.warGodTimer = 4.2;
  run.finalRank = 'C';
}

export function startChoppahStage(run: ChoppahRunState, stageIndex?: ChoppahStageIndex): void {
  loadChoppahStage(run, stageIndex ?? run.stageIndex, 'playing');
  emitAudio(run, 'boss_roar');
}

// =============================================================================
// Frenzy / Combo / Death Animation & Bounded Chain-Detonation Engine
// =============================================================================

function registerKillFrenzy(
  run: ChoppahRunState,
  enemy: ChoppahEnemy,
  deathKind: DeathKind,
  fromAbilityOrChain: boolean,
): void {
  const prevRank = run.frenzyRank;
  run.totalKills += 1;
  run.deathCounts[deathKind] = (run.deathCounts[deathKind] ?? 0) + 1;
  run.comboCount += 1;
  if (run.comboCount > run.bestCombo) run.bestCombo = run.comboCount;
  run.comboTimer = run.comboMaxTimer;

  const mult = 1 + Math.min(4, Math.floor(run.comboCount / 6) * 0.5);
  run.score += Math.round(enemy.scoreValue * mult);

  const frenzyGain = enemy.isBoss
    ? 220
    : enemy.kind === 'walker'
      ? 75
      : enemy.kind === 'warden'
        ? 42
        : 26;
  run.frenzyScore = clamp(run.frenzyScore + frenzyGain * (fromAbilityOrChain ? 1.25 : 1), 0, 1000);
  run.frenzyRank = computeFrenzyRank(run.frenzyScore);

  const ultGain = enemy.isBoss ? 40 : fromAbilityOrChain ? 9 : 6;
  run.berserker.ultCharge = Math.min(100, run.berserker.ultCharge + ultGain);

  if (
    run.frenzyRank !== prevRank &&
    getFrenzyTierIndex(run.frenzyRank) > getFrenzyTierIndex(prevRank)
  ) {
    run.rankFlashTimer = 0.75;
    emitAudio(run, 'rank_up');
    run.vfx.push({
      id: run.nextId++,
      kind: 'rank_banner',
      pos: { x: run.berserker.pos.x, y: run.berserker.pos.y - 1.2 },
      text:
        run.frenzyRank === 'WAAAGH' ? 'WAAAGH!! OVERDRIVE!!' : `${run.frenzyRank}-RANK CARNAGE!!`,
      color: run.frenzyRank === 'WAAAGH' ? '#4ade80' : '#facc15',
      age: 0,
      duration: 1.0,
    });
  }

  // Choppa-Nado extends spin duration on every kill!
  if (run.berserker.spinTimer > 0) {
    run.berserker.spinTimer = Math.min(5.0, run.berserker.spinTimer + 0.35);
  }

  // Spawn bespoke weapon-matched enemy death animation & particle fountain!
  spawnEnemyDeathSpectacle(run, enemy, deathKind);

  if (enemy.isBoss) {
    run.bossDefeated = true;
    run.clockRemaining = Math.min(run.clockMax, run.clockRemaining + 20);
    pushHitStop(run, 0.08);
    pushShake(run, 16, 0, 1);
    run.warGodLine = 'BOSS KRUMPED!! GET TO DA CHOPPAH NOW!! (+20s)';
    run.warGodTimer = 6.0;
    emitAudio(run, 'meteor_boom');
    run.vfx.push({
      id: run.nextId++,
      kind: 'comet_nova',
      pos: { ...enemy.pos },
      radius: 5.2,
      text: `${enemy.name} OBLITERATED!!`,
      color: '#4ade80',
      age: 0,
      duration: 1.15,
    });
  }
}

function spawnEnemyDeathSpectacle(
  run: ChoppahRunState,
  enemy: ChoppahEnemy,
  deathKind: DeathKind,
): void {
  if (run.deathAnims.length >= MAX_DEATH_ANIMS) {
    run.deathAnims.shift();
  }
  const duration =
    deathKind === 'electrocuted'
      ? 0.68
      : deathKind === 'vaporized'
        ? 0.62
        : deathKind === 'bisected'
          ? 0.72
          : 0.58;
  run.deathAnims.push({
    id: run.nextId++,
    pos: { x: enemy.pos.x, y: enemy.pos.y },
    vel: { x: enemy.vx * 0.45, y: enemy.vy * 0.45 },
    heading: enemy.heading,
    enemyKind: enemy.kind,
    deathKind,
    age: 0,
    duration,
    stampedDecal: false,
  });

  if (deathKind === 'bisected') {
    emitAudio(run, 'death_bisect');
    spawnParticleBurst(
      run,
      enemy.pos,
      14,
      'blood',
      '#dc2626',
      '#991b1b',
      2.5,
      9.5,
      2,
      4,
      0.25,
      0.65,
    );
    spawnParticleBurst(
      run,
      enemy.pos,
      8,
      'spark',
      '#fef08a',
      '#f97316',
      4,
      12,
      1.5,
      3,
      0.15,
      0.35,
      true,
    );
    pushDecal(run, 'splatter_crimson', enemy.pos.x, enemy.pos.y, 1.15, enemy.heading);
  } else if (deathKind === 'vaporized') {
    emitAudio(run, 'death_vaporize');
    spawnParticleBurst(
      run,
      enemy.pos,
      16,
      'ember',
      '#f97316',
      '#4ade80',
      3,
      11,
      2,
      4.5,
      0.25,
      0.65,
      true,
    );
    spawnParticleBurst(run, enemy.pos, 7, 'smoke', '#334155', '#0f172a', 1, 4, 3, 6, 0.35, 0.8);
  } else if (deathKind === 'electrocuted') {
    emitAudio(run, 'death_electrocute');
    spawnParticleBurst(
      run,
      enemy.pos,
      16,
      'lightning',
      '#38bdf8',
      '#e0f2fe',
      3,
      13,
      1.5,
      3.5,
      0.18,
      0.45,
      true,
    );
    spawnParticleBurst(
      run,
      enemy.pos,
      6,
      'smoke',
      '#1e293b',
      '#38bdf8',
      1,
      3.5,
      2.5,
      4.5,
      0.3,
      0.65,
    );
  } else if (deathKind === 'cratered') {
    emitAudio(run, 'death_crater');
    spawnParticleBurst(
      run,
      enemy.pos,
      14,
      'armor_shard',
      '#94a3b8',
      '#facc15',
      3,
      11,
      2,
      4.5,
      0.3,
      0.7,
    );
    spawnParticleBurst(run, enemy.pos, 10, 'blood', '#ef4444', '#7f1d1d', 2, 8, 2, 4, 0.25, 0.6);
  } else {
    emitAudio(run, 'death_shred');
    spawnParticleBurst(
      run,
      enemy.pos,
      16,
      'armor_shard',
      '#cbd5e1',
      '#ef4444',
      4.5,
      14,
      2,
      4,
      0.25,
      0.65,
    );
    spawnParticleBurst(run, enemy.pos, 12, 'blood', '#dc2626', '#f97316', 3, 11, 2, 4, 0.2, 0.55);
  }
}

interface PendingBlast {
  readonly pos: Vec2;
  readonly radius: number;
  readonly damage: number;
  readonly kind: 'volatile' | 'barrel';
  readonly napalm: boolean;
}

function flushChainBlasts(run: ChoppahRunState, initialQueue: PendingBlast[]): number {
  let chainKills = 0;
  let blastsFired = 0;
  let lastBlastPos: Vec2 | null = null;
  const queue: PendingBlast[] = [...initialQueue];
  for (let iter = 0; iter < MAX_CHAIN_BLASTS && queue.length > 0; iter++) {
    const blast = queue.shift();
    if (!blast) break;
    blastsFired += 1;
    lastBlastPos = blast.pos;
    const isBarrel = blast.kind === 'barrel';
    emitAudio(run, isBarrel ? 'barrel_boom' : 'volatile_boom');
    pushShake(run, isBarrel ? 10 : 7.5, 0, 1);
    pushHitStop(run, isBarrel ? 0.038 : 0.025);
    pushDecal(
      run,
      isBarrel ? 'crater' : 'scorch',
      blast.pos.x,
      blast.pos.y,
      blast.radius * 0.55,
      0,
    );

    run.vfx.push({
      id: run.nextId++,
      kind: isBarrel ? 'explosion' : 'volatile_skull',
      pos: { ...blast.pos },
      radius: blast.radius,
      color: isBarrel ? '#f97316' : '#4ade80',
      text: isBarrel && iter === 0 ? 'BOOM!!' : undefined,
      age: 0,
      duration: isBarrel ? 0.48 : 0.52,
    });
    spawnParticleBurst(
      run,
      blast.pos,
      isBarrel ? 22 : 16,
      'ember',
      '#f97316',
      isBarrel ? '#fef08a' : '#4ade80',
      4,
      15,
      2,
      5,
      0.22,
      0.6,
      true,
    );

    // Damage enemies in blast radius — killing primed or chain targets queues MORE volatile blasts!
    for (const e of run.enemies) {
      if (e.hp <= 0) continue;
      const d = dist(blast.pos, e.pos);
      if (d > blast.radius + e.radius) continue;
      const ang = Math.atan2(e.pos.y - blast.pos.y, e.pos.x - blast.pos.x);
      const knock = e.isBoss ? 2.5 : e.kind === 'walker' ? 5.5 : 13.0;
      e.vx += Math.cos(ang) * knock;
      e.vy += Math.sin(ang) * knock;
      e.hitFlash = 0.16;
      if (blast.napalm) e.burnTimer = Math.max(e.burnTimer, 3.5);
      const wasVolatile = e.volatileTimer > 0;
      e.hp -= blast.damage;
      if (e.hp <= 0) {
        chainKills += 1;
        registerKillFrenzy(run, e, 'vaporized', true);
        if ((wasVolatile || isBarrel || iter < 4) && queue.length < MAX_CHAIN_BLASTS) {
          queue.push({
            pos: { ...e.pos },
            radius: 3.3,
            damage: 58,
            kind: 'volatile',
            napalm: hasMutation(run.berserker, 'napalm_detonations'),
          });
        }
      } else {
        e.volatileTimer = Math.max(e.volatileTimer, 3.5);
      }
    }

    // Domino into adjacent Promethium Barrels & Destructible Barricades!
    for (const prop of run.props) {
      if (prop.destroyed) continue;
      const d = dist(blast.pos, prop.pos);
      if (d > blast.radius + prop.radius + 0.35) continue;
      damageProp(run, prop, blast.damage, queue);
    }
  }
  if (blastsFired >= 2 && lastBlastPos) {
    run.vfx.push({
      id: run.nextId++,
      kind: 'float_text',
      pos: { x: lastBlastPos.x, y: lastBlastPos.y - 0.8 },
      text: blastsFired >= 5 ? `MEGA-CHAIN x${blastsFired}!!` : `CHAIN x${blastsFired}!!`,
      color: '#4ade80',
      age: 0,
      duration: 0.9,
    });
  }
  return chainKills;
}

function damageProp(
  run: ChoppahRunState,
  prop: ChoppahProp,
  dmg: number,
  blastQueue?: PendingBlast[],
): boolean {
  if (prop.destroyed) return false;
  prop.hp -= dmg;
  prop.hitFlash = 0.14;
  if (prop.kind === 'barrel' && prop.hp > 0 && prop.fuseTimer <= 0) {
    prop.fuseTimer = 0.32; // Sparking critical barrel!
  }
  if (prop.hp > 0) return false;

  prop.destroyed = true;
  if (prop.kind === 'barrel') {
    const blast: PendingBlast = {
      pos: { ...prop.pos },
      radius: 4.5,
      damage: 115,
      kind: 'barrel',
      napalm: hasMutation(run.berserker, 'napalm_detonations'),
    };
    if (blastQueue) {
      blastQueue.push(blast);
    } else {
      flushChainBlasts(run, [blast]);
    }
    return true;
  }

  if (prop.kind === 'barricade') {
    emitAudio(run, 'death_crater');
    pushShake(run, 5.5, 0, -1);
    pushDecal(run, 'rubble', prop.pos.x, prop.pos.y, 1.35, 0);
    spawnParticleBurst(
      run,
      prop.pos,
      18,
      'armor_shard',
      '#94a3b8',
      '#d97706',
      3.5,
      11,
      2.5,
      5,
      0.3,
      0.7,
    );
    run.vfx.push({
      id: run.nextId++,
      kind: 'explosion',
      pos: { ...prop.pos },
      radius: 1.9,
      text: 'SMASHED!',
      color: '#facc15',
      age: 0,
      duration: 0.4,
    });
    return true;
  }

  // ZERO-PAUSE WAR-GOD ALTAR SMASH!
  const mut = prop.mutation ?? 'chain_lightning_leap';
  const info = ALTAR_MUTATION_INFO[mut];
  run.altarsSmashed += 1;
  if (!run.berserker.mutations.includes(mut)) {
    run.berserker.mutations.push(mut);
  }
  if (mut === 'carnage_overdrive') {
    run.clockRemaining = Math.min(run.clockMax, run.clockRemaining + 15);
  }
  run.berserker.ultCharge = Math.min(100, run.berserker.ultCharge + 28);
  run.frenzyScore = Math.min(1000, run.frenzyScore + 120);
  run.frenzyRank = computeFrenzyRank(run.frenzyScore);
  run.comboTimer = run.comboMaxTimer;
  run.warGodLine = info.banner;
  run.warGodTimer = 4.2;
  emitAudio(run, 'altar_smash');
  pushHitStop(run, 0.05);
  pushShake(run, 11, 0, -1);
  pushDecal(run, 'scorch', prop.pos.x, prop.pos.y, 2.4, 0);
  spawnParticleBurst(
    run,
    prop.pos,
    26,
    'ember',
    '#4ade80',
    '#facc15',
    4,
    14,
    2,
    5,
    0.3,
    0.75,
    true,
  );
  run.vfx.push({
    id: run.nextId++,
    kind: 'comet_nova',
    pos: { ...prop.pos },
    radius: 3.6,
    text: info.banner,
    color: info.color,
    age: 0,
    duration: 1.1,
  });
  return true;
}

function damageEnemyDirect(
  run: ChoppahRunState,
  enemy: ChoppahEnemy,
  damage: number,
  deathKind: DeathKind,
  knockFrom: Vec2,
  knockStrength: number,
  opts?: { markVolatile?: boolean; triggerChainOnKill?: boolean; blastQueue?: PendingBlast[] },
): boolean {
  if (enemy.hp <= 0) return false;
  enemy.awakened = true;
  enemy.hitFlash = 0.14;
  const ang = Math.atan2(enemy.pos.y - knockFrom.y, enemy.pos.x - knockFrom.x);
  const resist = enemy.isBoss ? 0.18 : enemy.kind === 'walker' ? 0.42 : 1.0;
  enemy.vx += Math.cos(ang) * knockStrength * resist;
  enemy.vy += Math.sin(ang) * knockStrength * resist;

  const wasVolatile = enemy.volatileTimer > 0;
  if (opts?.markVolatile) {
    enemy.volatileTimer = Math.max(enemy.volatileTimer, 4.5);
  }
  enemy.hp -= damage;

  if (enemy.hp <= 0) {
    const chainEligible = Boolean(opts?.triggerChainOnKill || wasVolatile);
    registerKillFrenzy(run, enemy, deathKind, chainEligible);
    if (chainEligible) {
      const blast: PendingBlast = {
        pos: { ...enemy.pos },
        radius: 3.4,
        damage: 62,
        kind: 'volatile',
        napalm: hasMutation(run.berserker, 'napalm_detonations'),
      };
      if (opts?.blastQueue) {
        opts.blastQueue.push(blast);
      } else {
        flushChainBlasts(run, [blast]);
      }
    }
    return true;
  }
  return false;
}

// =============================================================================
// Berserker Abilities (Chain-Choppa, Leap Krump, Klaw Harpoon, Choppa-Nado, Meteor)
// =============================================================================

export function triggerPrimaryChoppa(run: ChoppahRunState, aimAngle: number): boolean {
  if (run.phase !== 'playing') return false;
  const b = run.berserker;
  if (b.swingCooldown > 0 || b.leapTimer > 0 || b.meteorTimer > 0 || b.spinTimer > 0) return false;

  b.facing = aimAngle;
  const step = b.comboStep;
  b.comboStep = ((step + 1) % 3) as 0 | 1 | 2;
  b.comboStepResetTimer = 0.85;
  b.swingCooldown = step === 2 ? 0.34 : 0.22;
  b.action = step === 0 ? 'swing0' : step === 1 ? 'swing1' : 'swing2';
  b.actionDuration = step === 2 ? 0.28 : 0.2;
  b.actionTimer = b.actionDuration;

  // Forward lunge momentum on choppa swing!
  const lunge = step === 2 ? 4.4 : 2.5;
  b.vx += Math.cos(aimAngle) * lunge;
  b.vy += Math.sin(aimAngle) * lunge;

  const tierIdx = getFrenzyTierIndex(run.frenzyRank);
  const reach = (step === 2 ? 3.45 : 2.95) * (1 + tierIdx * 0.075);
  const halfCone = step === 2 ? 1.75 : 1.18;
  const dmg = Math.round((step === 2 ? 58 : 34) * (1 + tierIdx * 0.08));
  const knock = step === 2 ? 15.5 : 9.5;

  emitAudio(run, step === 0 ? 'choppa_1' : step === 1 ? 'choppa_2' : 'choppa_3');

  const arcVariant = tierIdx >= 4 ? 2 : step === 2 || tierIdx >= 2 ? 1 : 0;
  run.vfx.push({
    id: run.nextId++,
    kind: 'slash_arc',
    pos: { x: b.pos.x + Math.cos(aimAngle) * 0.85, y: b.pos.y + Math.sin(aimAngle) * 0.85 },
    angle: aimAngle,
    radius: reach,
    variant: arcVariant,
    age: 0,
    duration: step === 2 ? 0.24 : 0.17,
  });
  spawnParticleBurst(
    run,
    { x: b.pos.x + Math.cos(aimAngle) * 1.1, y: b.pos.y + Math.sin(aimAngle) * 1.1 },
    step === 2 ? 14 : 8,
    'spark',
    arcVariant === 2 ? '#4ade80' : '#facc15',
    '#f97316',
    4,
    12,
    1.5,
    3.5,
    0.12,
    0.32,
    true,
    aimAngle,
    halfCone * 1.5,
  );

  // Hit 3 deflects incoming enemy shots right back at them!
  if (step === 2) {
    reflectNearbyProjectiles(run, b.pos, reach + 0.5);
  }

  const blastQueue: PendingBlast[] = [];
  let kills = 0;
  let hits = 0;
  for (const e of run.enemies) {
    if (e.hp <= 0) continue;
    const d = dist(b.pos, e.pos);
    if (d > reach + e.radius) continue;
    const ang = Math.atan2(e.pos.y - b.pos.y, e.pos.x - b.pos.x);
    if (d > 1.1 && Math.abs(angleDiff(ang, aimAngle)) > halfCone) continue;
    hits += 1;
    const killed = damageEnemyDirect(run, e, dmg, 'bisected', b.pos, knock, {
      markVolatile: true,
      triggerChainOnKill: step === 2,
      blastQueue,
    });
    if (killed) kills += 1;
  }

  for (const prop of run.props) {
    if (prop.destroyed) continue;
    const d = dist(b.pos, prop.pos);
    if (d > reach + prop.radius) continue;
    const ang = Math.atan2(prop.pos.y - b.pos.y, prop.pos.x - b.pos.x);
    if (d > 1.2 && Math.abs(angleDiff(ang, aimAngle)) > halfCone) continue;
    damageProp(run, prop, dmg * 1.2, blastQueue);
  }

  if (blastQueue.length > 0) {
    kills += flushChainBlasts(run, blastQueue);
  }

  if (kills >= 2) {
    pushHitStop(run, 0.045);
    pushShake(run, 8.5, Math.cos(aimAngle), Math.sin(aimAngle));
  } else if (kills === 1 || step === 2) {
    pushHitStop(run, hits > 0 ? 0.025 : 0);
    pushShake(run, hits > 0 ? 5.5 : 2.2, Math.cos(aimAngle), Math.sin(aimAngle));
  } else if (hits > 0) {
    pushShake(run, 3.2, Math.cos(aimAngle), Math.sin(aimAngle));
  }
  return true;
}

export function castLeapKrump(run: ChoppahRunState, targetWorld: Vec2): boolean {
  if (run.phase !== 'playing') return false;
  const b = run.berserker;
  if (b.leapCd > 0 || b.leapTimer > 0 || b.meteorTimer > 0) return false;

  const maxRange = 9.5;
  const dx = targetWorld.x - b.pos.x;
  const dy = targetWorld.y - b.pos.y;
  const d = Math.hypot(dx, dy);
  const clampedDist = d > 0.05 ? Math.min(maxRange, d) : 6.0;
  const ang = d > 0.05 ? Math.atan2(dy, dx) : b.facing;
  const rawDest = {
    x: clamp(b.pos.x + Math.cos(ang) * clampedDist, 2, run.map.width - 2),
    y: clamp(b.pos.y + Math.sin(ang) * clampedDist, 2, run.map.height - 2),
  };
  const landPos = findNearestWalkableTile(run.map, rawDest);

  b.facing = ang;
  b.leapCd = b.leapMaxCd;
  b.leapFrom = { ...b.pos };
  b.leapTo = landPos;
  b.leapDuration = 0.25;
  b.leapTimer = b.leapDuration;
  b.spinTimer = 0;
  b.action = 'leap_up';
  b.actionDuration = b.leapDuration;
  b.actionTimer = b.leapDuration;
  b.invulnTimer = Math.max(b.invulnTimer, b.leapDuration + 0.12);

  emitAudio(run, 'leap_launch');
  spawnParticleBurst(run, b.pos, 12, 'spark', '#facc15', '#f97316', 2.5, 8, 2, 4, 0.15, 0.35, true);
  return true;
}

function landLeapKrump(run: ChoppahRunState): void {
  const b = run.berserker;
  if (b.leapTo) {
    b.pos.x = b.leapTo.x;
    b.pos.y = b.leapTo.y;
  }
  b.z = 0;
  b.leapFrom = null;
  b.leapTo = null;
  b.action = 'leap_slam';
  b.actionDuration = 0.22;
  b.actionTimer = 0.22;

  const tierIdx = getFrenzyTierIndex(run.frenzyRank);
  const radius = 3.55 * (1 + tierIdx * 0.06);
  const dmg = Math.round(90 * (1 + tierIdx * 0.1));

  emitAudio(run, 'leap_slam');
  pushShake(run, 10.5, 0, 1);
  pushDecal(run, 'crater', b.pos.x, b.pos.y, radius * 0.55, 0);
  run.vfx.push({
    id: run.nextId++,
    kind: 'shockwave',
    pos: { ...b.pos },
    radius,
    color: '#facc15',
    age: 0,
    duration: 0.42,
  });
  spawnParticleBurst(run, b.pos, 22, 'ember', '#facc15', '#f97316', 4, 14, 2, 4.5, 0.2, 0.5, true);

  const blastQueue: PendingBlast[] = [];
  let kills = 0;
  let barrelsPopped = 0;

  for (const e of run.enemies) {
    if (e.hp <= 0) continue;
    if (dist(b.pos, e.pos) <= radius + e.radius) {
      e.stunTimer = Math.max(e.stunTimer, e.isBoss ? 0.5 : 1.2);
      const killed = damageEnemyDirect(run, e, dmg, 'cratered', b.pos, 14.0, {
        markVolatile: true,
        triggerChainOnKill: true,
        blastQueue,
      });
      if (killed) kills += 1;
    }
  }

  for (const prop of run.props) {
    if (prop.destroyed) continue;
    if (dist(b.pos, prop.pos) <= radius + prop.radius) {
      const wasBarrel = prop.kind === 'barrel';
      if (damageProp(run, prop, dmg * 1.4, blastQueue) && wasBarrel) {
        barrelsPopped += 1;
      }
    }
  }

  // Altar Mutation: CHAIN-LIGHTNING LEAP forks 4 bolts into nearby foes!
  if (hasMutation(b, 'chain_lightning_leap')) {
    const zapTargets = run.enemies
      .filter((e) => e.hp > 0 && dist(b.pos, e.pos) <= 7.8)
      .sort((a, c) => dist(b.pos, a.pos) - dist(b.pos, c.pos))
      .slice(0, 4);
    for (const zt of zapTargets) {
      run.vfx.push({
        id: run.nextId++,
        kind: 'lightning_bolt',
        pos: { ...b.pos },
        targetPos: { ...zt.pos },
        color: '#38bdf8',
        age: 0,
        duration: 0.34,
      });
      const killed = damageEnemyDirect(run, zt, 68, 'electrocuted', b.pos, 6.0, {
        triggerChainOnKill: true,
        blastQueue,
      });
      if (killed) kills += 1;
    }
  }

  if (blastQueue.length > 0) {
    kills += flushChainBlasts(run, blastQueue);
  }

  // CORE KILL-RESET HOOK: Any kill or barrel blast INSTANTLY resets Leap Krump cooldown!
  if (kills > 0 || barrelsPopped > 0) {
    b.leapCd = 0;
    b.leapResetFlash = 0.7;
    pushHitStop(run, kills >= 2 ? 0.055 : 0.032);
    emitAudio(run, 'q_reset');
    run.vfx.push({
      id: run.nextId++,
      kind: 'float_text',
      pos: { x: b.pos.x, y: b.pos.y - 1.1 },
      text: kills >= 3 ? `x${kills} LEAP RESET!!` : 'LEAP RESET!!',
      color: '#4ade80',
      age: 0,
      duration: 0.85,
    });
  }
}

export function castKlawHarpoon(run: ChoppahRunState, aimAngle: number): boolean {
  if (run.phase !== 'playing') return false;
  const b = run.berserker;
  if (b.harpoonCd > 0 || b.leapTimer > 0 || b.meteorTimer > 0) return false;

  b.facing = aimAngle;
  b.harpoonCd = b.harpoonMaxCd;
  b.action = 'harpoon';
  b.actionDuration = 0.24;
  b.actionTimer = 0.24;
  emitAudio(run, 'harpoon_fire');

  const angles = hasMutation(b, 'twin_harpoon') ? [aimAngle - 0.2, aimAngle + 0.2] : [aimAngle];
  const range = 12.5;
  const blastQueue: PendingBlast[] = [];
  let zippedTarget: Vec2 | null = null;
  let yankedCount = 0;

  for (const ang of angles) {
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);
    const tip = { x: b.pos.x + ux * range, y: b.pos.y + uy * range };

    // Find closest enemy or prop along harpoon ray (width 1.4 tiles)
    let bestDist = range + 1;
    let hitEnemy: ChoppahEnemy | null = null;
    let hitProp: ChoppahProp | null = null;

    for (const e of run.enemies) {
      if (e.hp <= 0) continue;
      const rx = e.pos.x - b.pos.x;
      const ry = e.pos.y - b.pos.y;
      const proj = rx * ux + ry * uy;
      if (proj < 0.5 || proj > range) continue;
      const perp = Math.abs(-rx * uy + ry * ux);
      if (perp <= 1.35 + e.radius && proj < bestDist) {
        bestDist = proj;
        hitEnemy = e;
        hitProp = null;
      }
    }

    for (const p of run.props) {
      if (p.destroyed) continue;
      const rx = p.pos.x - b.pos.x;
      const ry = p.pos.y - b.pos.y;
      const proj = rx * ux + ry * uy;
      if (proj < 0.5 || proj > range) continue;
      const perp = Math.abs(-rx * uy + ry * ux);
      if (perp <= 1.35 + p.radius && proj < bestDist) {
        bestDist = proj;
        hitProp = p;
        hitEnemy = null;
      }
    }

    const endPos = hitEnemy ? { ...hitEnemy.pos } : hitProp ? { ...hitProp.pos } : tip;
    run.vfx.push({
      id: run.nextId++,
      kind: 'harpoon_chain',
      pos: { ...b.pos },
      targetPos: endPos,
      angle: ang,
      color: '#facc15',
      age: 0,
      duration: 0.28,
    });

    if (hitEnemy && !hitEnemy.isBoss && hitEnemy.kind !== 'walker') {
      // YANK PACK INWARD straight into your Choppa!
      emitAudio(run, 'harpoon_yank');
      const pullOrigin = { ...hitEnemy.pos };
      for (const e of run.enemies) {
        if (e.hp <= 0 || e.isBoss || e.kind === 'walker') continue;
        if (dist(pullOrigin, e.pos) <= 3.8) {
          const pullSpot = findNearestWalkableTile(run.map, {
            x: b.pos.x + ux * 1.85 + (nextRand(run) - 0.5) * 0.9,
            y: b.pos.y + uy * 1.85 + (nextRand(run) - 0.5) * 0.9,
          });
          e.pos.x = pullSpot.x;
          e.pos.y = pullSpot.y;
          e.stunTimer = Math.max(e.stunTimer, 0.95);
          damageEnemyDirect(run, e, 34, 'shredded', endPos, 3.0, {
            markVolatile: true,
            triggerChainOnKill: true,
            blastQueue,
          });
          yankedCount += 1;
        }
      }
    } else if (hitEnemy || hitProp) {
      // ZIP BERSERKER STRAIGHT INTO HEAVY / BOSS / BARREL / BARRICADE / ALTAR!
      const anchor = hitEnemy ? hitEnemy.pos : hitProp ? hitProp.pos : endPos;
      zippedTarget = findNearestWalkableTile(run.map, {
        x: anchor.x - ux * 1.15,
        y: anchor.y - uy * 1.15,
      });
    }
  }

  if (yankedCount > 0) {
    pushShake(run, 6.5, -Math.cos(aimAngle), -Math.sin(aimAngle));
    run.vfx.push({
      id: run.nextId++,
      kind: 'float_text',
      pos: { x: b.pos.x, y: b.pos.y - 1.1 },
      text: yankedCount >= 3 ? `YANKED x${yankedCount}!!` : 'GET OVER ‘ERE!!',
      color: '#facc15',
      age: 0,
      duration: 0.75,
    });
  }

  if (zippedTarget) {
    emitAudio(run, 'harpoon_yank');
    b.harpoonZipTo = zippedTarget;
    b.harpoonZipDuration = 0.16;
    b.harpoonZipTimer = b.harpoonZipDuration;
    b.invulnTimer = Math.max(b.invulnTimer, 0.28);
  }

  if (blastQueue.length > 0) {
    flushChainBlasts(run, blastQueue);
  }
  return true;
}

function finishHarpoonZip(run: ChoppahRunState): void {
  const b = run.berserker;
  if (b.harpoonZipTo) {
    b.pos.x = b.harpoonZipTo.x;
    b.pos.y = b.harpoonZipTo.y;
  }
  b.harpoonZipTo = null;
  const radius = 3.3;
  const blastQueue: PendingBlast[] = [];
  pushShake(run, 9.0, Math.cos(b.facing), Math.sin(b.facing));
  run.vfx.push({
    id: run.nextId++,
    kind: 'shockwave',
    pos: { ...b.pos },
    radius,
    color: '#f97316',
    age: 0,
    duration: 0.35,
  });
  for (const e of run.enemies) {
    if (e.hp > 0 && dist(b.pos, e.pos) <= radius + e.radius) {
      e.stunTimer = Math.max(e.stunTimer, e.isBoss ? 0.5 : 1.1);
      damageEnemyDirect(run, e, 82, 'shredded', b.pos, 12.0, {
        markVolatile: true,
        triggerChainOnKill: true,
        blastQueue,
      });
    }
  }
  for (const prop of run.props) {
    if (!prop.destroyed && dist(b.pos, prop.pos) <= radius + prop.radius) {
      damageProp(run, prop, 110, blastQueue);
    }
  }
  if (blastQueue.length > 0) {
    flushChainBlasts(run, blastQueue);
  }
}

export function castChoppaNado(run: ChoppahRunState): boolean {
  if (run.phase !== 'playing') return false;
  const b = run.berserker;
  if (b.spinCd > 0 || b.spinTimer > 0 || b.leapTimer > 0 || b.meteorTimer > 0) return false;

  b.spinCd = b.spinMaxCd;
  b.spinTimer = b.spinMaxDuration;
  b.spinTickTimer = 0;
  b.action = 'spin';
  emitAudio(run, 'spin_start');
  pushShake(run, 5.5, 0, 0);
  run.vfx.push({
    id: run.nextId++,
    kind: 'float_text',
    pos: { x: b.pos.x, y: b.pos.y - 1.2 },
    text: 'CHOPPA-NADO!!',
    color: '#f97316',
    age: 0,
    duration: 0.85,
  });
  return true;
}

function reflectNearbyProjectiles(run: ChoppahRunState, center: Vec2, radius: number): number {
  let count = 0;
  for (const p of run.projectiles) {
    if (p.team !== 'enemy' || p.reflected) continue;
    if (dist(center, p.pos) <= radius + p.radius) {
      p.team = 'player';
      p.reflected = true;
      p.vx = -p.vx * 2.1;
      p.vy = -p.vy * 2.1;
      p.damage = Math.max(58, p.damage * 3);
      p.age = 0;
      p.maxAge = 1.6;
      count += 1;
      emitAudio(run, 'spin_reflect');
      spawnParticleBurst(
        run,
        p.pos,
        8,
        'lightning',
        '#38bdf8',
        '#fef08a',
        4,
        11,
        1.5,
        3,
        0.14,
        0.3,
        true,
      );
    }
  }
  return count;
}

export function castWarGodMeteor(run: ChoppahRunState, targetWorld: Vec2): boolean {
  if (run.phase !== 'playing') return false;
  const b = run.berserker;
  if (b.ultCharge < 100 || b.meteorTimer > 0) return false;

  const maxRange = 13.0;
  const dx = targetWorld.x - b.pos.x;
  const dy = targetWorld.y - b.pos.y;
  const d = Math.hypot(dx, dy);
  const clamped = d > 0.05 ? Math.min(maxRange, d) : 4.5;
  const ang = d > 0.05 ? Math.atan2(dy, dx) : b.facing;
  const land = findNearestWalkableTile(run.map, {
    x: clamp(b.pos.x + Math.cos(ang) * clamped, 2.5, run.map.width - 2.5),
    y: clamp(b.pos.y + Math.sin(ang) * clamped, 2.5, run.map.height - 2.5),
  });

  b.ultCharge = 0;
  b.spinTimer = 0;
  b.leapTimer = 0;
  b.meteorTarget = land;
  b.meteorTimer = 0.48;
  b.invulnTimer = 0.95;
  b.action = 'meteor_up';
  emitAudio(run, 'meteor_launch');

  run.telegraphs.push({
    id: run.nextId++,
    kind: 'meteor_zone',
    team: 'player',
    pos: { ...land },
    dir: 0,
    radius: 6.2,
    coneHalfAngle: Math.PI,
    timer: 0.48,
    maxTimer: 0.48,
    damage: 0,
  });
  run.vfx.push({
    id: run.nextId++,
    kind: 'float_text',
    pos: { x: b.pos.x, y: b.pos.y - 1.4 },
    text: 'WAR-GOD METEOR!!',
    color: '#4ade80',
    age: 0,
    duration: 1.0,
  });
  return true;
}

function landWarGodMeteor(run: ChoppahRunState): void {
  const b = run.berserker;
  if (b.meteorTarget) {
    b.pos.x = b.meteorTarget.x;
    b.pos.y = b.meteorTarget.y;
  }
  b.z = 0;
  b.meteorTarget = null;
  b.action = 'meteor_slam';
  b.actionDuration = 0.35;
  b.actionTimer = 0.35;

  const radius = 6.2;
  emitAudio(run, 'meteor_boom');
  pushHitStop(run, 0.075);
  pushShake(run, 17.5, 0, 1);
  pushDecal(run, 'crater', b.pos.x, b.pos.y, 4.2, 0);
  run.vfx.push({
    id: run.nextId++,
    kind: 'comet_nova',
    pos: { ...b.pos },
    radius,
    text: 'WAAAGH!! KABOOM!!',
    color: '#facc15',
    age: 0,
    duration: 0.95,
  });
  spawnParticleBurst(
    run,
    b.pos,
    42,
    'ember',
    '#facc15',
    '#4ade80',
    5,
    19,
    2.5,
    5.5,
    0.3,
    0.85,
    true,
  );

  const blastQueue: PendingBlast[] = [];
  for (const e of run.enemies) {
    if (e.hp <= 0) continue;
    if (dist(b.pos, e.pos) <= radius + e.radius) {
      e.stunTimer = Math.max(e.stunTimer, e.isBoss ? 1.2 : 2.2);
      const dmg = e.isBoss ? 440 : 280;
      damageEnemyDirect(run, e, dmg, 'cratered', b.pos, 18.0, {
        markVolatile: true,
        triggerChainOnKill: true,
        blastQueue,
      });
    }
  }
  for (const prop of run.props) {
    if (!prop.destroyed && dist(b.pos, prop.pos) <= radius + prop.radius) {
      damageProp(run, prop, 400, blastQueue);
    }
  }
  if (blastQueue.length > 0) {
    flushChainBlasts(run, blastQueue);
  }
  // Reset Leap Krump too so you can immediately vault out of the crater!
  b.leapCd = 0;
  b.leapResetFlash = 0.65;
}

// =============================================================================
// Immortal Damage Handling (Knockback + Armor Crack + Frenzy Drain — NEVER DIES!)
// =============================================================================

function hitImmortalBerserker(
  run: ChoppahRunState,
  fromPos: Vec2,
  knockStrength: number,
  frenzyDrain: number,
): void {
  const b = run.berserker;
  if (b.invulnTimer > 0) return;

  run.timesHit += 1;
  b.armorCrackTimer = 0.42;
  b.invulnTimer = 0.6;
  const ang = Math.atan2(b.pos.y - fromPos.y, b.pos.x - fromPos.x);
  b.vx += Math.cos(ang) * knockStrength;
  b.vy += Math.sin(ang) * knockStrength;

  run.frenzyScore = Math.max(0, run.frenzyScore - frenzyDrain);
  run.frenzyRank = computeFrenzyRank(run.frenzyScore);
  run.comboTimer = Math.max(0, run.comboTimer - 1.2);

  emitAudio(run, 'armor_crack');
  pushHitStop(run, 0.025);
  pushShake(run, 7.5, Math.cos(ang), Math.sin(ang));
  spawnParticleBurst(run, b.pos, 12, 'spark', '#f87171', '#fef08a', 4, 12, 2, 4, 0.18, 0.4, true);
  run.vfx.push({
    id: run.nextId++,
    kind: 'float_text',
    pos: { x: b.pos.x, y: b.pos.y - 1.1 },
    text: 'ARMOR CRACK!!',
    color: '#f87171',
    age: 0,
    duration: 0.65,
  });
}

// =============================================================================
// Physics Movement Helper (Wall-Sliding + Barricade Blocking)
// =============================================================================

function moveEntityWithCollisions(
  run: ChoppahRunState,
  pos: MutableVec2,
  dx: number,
  dy: number,
  radius: number,
): boolean {
  const blockedByProp = (nx: number, ny: number): boolean => {
    for (const p of run.props) {
      if (p.destroyed || p.kind === 'barrel') continue;
      if (Math.hypot(nx - p.pos.x, ny - p.pos.y) < radius + p.radius * 0.82) return true;
    }
    return false;
  };
  const canStand = (nx: number, ny: number): boolean => {
    const r = radius * 0.68;
    return (
      isChoppahWalkable(run.map, Math.floor(nx - r), Math.floor(ny - r)) &&
      isChoppahWalkable(run.map, Math.floor(nx + r), Math.floor(ny - r)) &&
      isChoppahWalkable(run.map, Math.floor(nx - r), Math.floor(ny + r)) &&
      isChoppahWalkable(run.map, Math.floor(nx + r), Math.floor(ny + r)) &&
      !blockedByProp(nx, ny)
    );
  };

  const nx = pos.x + dx;
  const ny = pos.y + dy;
  if (canStand(nx, ny)) {
    pos.x = nx;
    pos.y = ny;
    return true;
  }
  let moved = false;
  if (Math.abs(dx) > 1e-5 && canStand(nx, pos.y)) {
    pos.x = nx;
    moved = true;
  }
  if (Math.abs(dy) > 1e-5 && canStand(pos.x, ny)) {
    pos.y = ny;
    moved = true;
  }
  return moved;
}

// =============================================================================
// Main Fixed-Timestep Simulation Loop
// =============================================================================

export function stepChoppah(run: ChoppahRunState, dt: number, input: ChoppahInput): void {
  if (run.phase !== 'playing') return;
  const rawDt = Math.min(0.08, Math.max(0, dt));

  // Decay screen shake & hit-stop freeze frames (visual punch without losing responsiveness)
  run.shakeIntensity = Math.max(0, run.shakeIntensity - 34 * rawDt);
  run.rankFlashTimer = Math.max(0, run.rankFlashTimer - rawDt);
  if (run.warGodTimer > 0) run.warGodTimer = Math.max(0, run.warGodTimer - rawDt);

  if (run.hitStopTimer > 0) {
    run.hitStopTimer = Math.max(0, run.hitStopTimer - rawDt);
    return;
  }

  run.elapsed += rawDt;
  run.clockRemaining = Math.max(0, run.clockRemaining - rawDt);
  if (run.clockRemaining <= 0) {
    run.phase = 'clock_out';
    run.finalRank = computeFinalStageRank(run);
    emitAudio(run, 'clock_out');
    return;
  }

  // Combo & Frenzy Decay
  if (run.comboTimer > 0) {
    run.comboTimer = Math.max(0, run.comboTimer - rawDt);
    if (run.comboTimer === 0) {
      run.comboCount = 0;
    }
  }
  const decayRate = run.comboTimer > 0 ? 12 : 68;
  run.frenzyScore = Math.max(0, run.frenzyScore - decayRate * rawDt);
  run.frenzyRank = computeFrenzyRank(run.frenzyScore);

  const b = run.berserker;
  const tierIdx = getFrenzyTierIndex(run.frenzyRank);

  // Cooldowns & timers
  b.swingCooldown = Math.max(0, b.swingCooldown - rawDt);
  b.comboStepResetTimer = Math.max(0, b.comboStepResetTimer - rawDt);
  if (b.comboStepResetTimer === 0) b.comboStep = 0;
  b.leapCd = Math.max(0, b.leapCd - rawDt);
  b.leapResetFlash = Math.max(0, b.leapResetFlash - rawDt);
  b.harpoonCd = Math.max(0, b.harpoonCd - rawDt);
  b.spinCd = Math.max(0, b.spinCd - rawDt);
  b.armorCrackTimer = Math.max(0, b.armorCrackTimer - rawDt);
  b.invulnTimer = Math.max(0, b.invulnTimer - rawDt);
  if (b.actionTimer > 0) b.actionTimer = Math.max(0, b.actionTimer - rawDt);

  // 1. Berserker Active Movement States (Meteor -> Leap -> Harpoon-Zip -> Normal/Spin)
  if (b.meteorTimer > 0) {
    b.meteorTimer = Math.max(0, b.meteorTimer - rawDt);
    const frac = 1 - b.meteorTimer / 0.48;
    b.z = Math.sin(frac * Math.PI) * 9.5;
    if (b.meteorTarget) {
      b.pos.x += (b.meteorTarget.x - b.pos.x) * Math.min(1, rawDt * 8);
      b.pos.y += (b.meteorTarget.y - b.pos.y) * Math.min(1, rawDt * 8);
    }
    if (b.meteorTimer === 0) {
      landWarGodMeteor(run);
    }
  } else if (b.leapTimer > 0) {
    b.leapTimer = Math.max(0, b.leapTimer - rawDt);
    const frac = 1 - b.leapTimer / Math.max(0.01, b.leapDuration);
    if (b.leapFrom && b.leapTo) {
      b.pos.x = b.leapFrom.x + (b.leapTo.x - b.leapFrom.x) * frac;
      b.pos.y = b.leapFrom.y + (b.leapTo.y - b.leapFrom.y) * frac;
    }
    b.z = Math.sin(frac * Math.PI) * 3.8;
    if (run.afterimages.length < 24) {
      run.afterimages.push({
        id: run.nextId++,
        x: b.pos.x,
        y: b.pos.y,
        z: b.z,
        facing: b.facing,
        action: 'leap_up',
        color: '#facc15',
        age: 0,
        life: 0.22,
      });
    }
    if (b.leapTimer === 0) {
      landLeapKrump(run);
    }
  } else if (b.harpoonZipTimer > 0) {
    b.harpoonZipTimer = Math.max(0, b.harpoonZipTimer - rawDt);
    const frac = 1 - b.harpoonZipTimer / Math.max(0.01, b.harpoonZipDuration);
    if (b.harpoonZipTo) {
      b.pos.x += (b.harpoonZipTo.x - b.pos.x) * Math.min(1, frac * 0.65 + 0.35);
      b.pos.y += (b.harpoonZipTo.y - b.pos.y) * Math.min(1, frac * 0.65 + 0.35);
    }
    run.afterimages.push({
      id: run.nextId++,
      x: b.pos.x,
      y: b.pos.y,
      z: 0.2,
      facing: b.facing,
      action: 'harpoon',
      color: '#f97316',
      age: 0,
      life: 0.2,
    });
    if (b.harpoonZipTimer === 0) {
      finishHarpoonZip(run);
    }
  } else {
    // Normal / Choppa-Nado Movement
    const inputLen = Math.hypot(input.moveX, input.moveY);
    const mx = inputLen > 0.01 ? input.moveX / Math.max(1, inputLen) : 0;
    const my = inputLen > 0.01 ? input.moveY / Math.max(1, inputLen) : 0;
    const spinBoost = b.spinTimer > 0 ? 1.45 : 1.0;
    const frenzyBoost = 1 + tierIdx * 0.055;
    const moveSpd = b.speed * spinBoost * frenzyBoost;

    const dx = (mx * moveSpd + b.vx) * rawDt;
    const dy = (my * moveSpd + b.vy) * rawDt;
    if (Math.hypot(dx, dy) > 0.0005) {
      const oldX = b.pos.x;
      const oldY = b.pos.y;
      moveEntityWithCollisions(run, b.pos, dx, dy, b.radius);
      b.walkCycleDist += Math.hypot(b.pos.x - oldX, b.pos.y - oldY);
    }
    const damp = Math.exp(-10 * rawDt);
    b.vx *= damp;
    b.vy *= damp;

    if (b.actionTimer <= 0) {
      b.facing = input.aimAngle;
      if (b.spinTimer > 0) {
        b.action = 'spin';
      } else if (inputLen > 0.1) {
        b.action = 'run';
      } else {
        b.action = 'idle';
      }
    }

    // Evolving Waaagh! flame trail particles at high Frenzy!
    if (tierIdx >= 2 && inputLen > 0.15 && nextRand(run) < 0.35 + tierIdx * 0.1) {
      spawnParticle(run, {
        kind: 'flame_trail',
        x: b.pos.x + (nextRand(run) - 0.5) * 0.5,
        y: b.pos.y + (nextRand(run) - 0.5) * 0.4,
        z: 0.1,
        vx: -mx * 1.8,
        vy: -my * 1.8,
        vz: 1.5 + nextRand(run) * 2.0,
        color: tierIdx >= 4 ? '#4ade80' : '#f97316',
        color2: '#facc15',
        size: 2.2 + tierIdx * 0.5,
        life: 0.24,
        additive: true,
      });
    }

    // Active Choppa-Nado Whirlwind!
    if (b.spinTimer > 0) {
      b.spinTimer = Math.max(0, b.spinTimer - rawDt);
      b.spinTickTimer -= rawDt;
      const reflectRad = hasMutation(b, 'reflect_storm') ? 3.8 : 2.9;
      reflectNearbyProjectiles(run, b.pos, reflectRad);

      if (b.spinTickTimer <= 0) {
        b.spinTickTimer = 0.15;
        const spinRad = 2.75 * (1 + tierIdx * 0.05);
        const blastQueue: PendingBlast[] = [];
        for (const e of run.enemies) {
          if (e.hp > 0 && dist(b.pos, e.pos) <= spinRad + e.radius) {
            damageEnemyDirect(run, e, 30, 'shredded', b.pos, 8.5, {
              markVolatile: true,
              triggerChainOnKill: true,
              blastQueue,
            });
          }
        }
        for (const prop of run.props) {
          if (!prop.destroyed && dist(b.pos, prop.pos) <= spinRad + prop.radius) {
            damageProp(run, prop, 34, blastQueue);
          }
        }
        if (blastQueue.length > 0) {
          flushChainBlasts(run, blastQueue);
        }
        spawnParticleBurst(
          run,
          b.pos,
          6,
          'spark',
          '#facc15',
          '#f97316',
          5,
          11,
          1.5,
          3,
          0.12,
          0.25,
          true,
        );
      }
    } else if (input.holdingPrimary) {
      triggerPrimaryChoppa(run, input.aimAngle);
    }
  }

  // 2. Sparking Fuse Barrels
  for (const prop of run.props) {
    if (prop.hitFlash > 0) prop.hitFlash = Math.max(0, prop.hitFlash - rawDt);
    if (!prop.destroyed && prop.kind === 'barrel' && prop.fuseTimer > 0) {
      prop.fuseTimer -= rawDt;
      if (nextRand(run) < 0.5) {
        spawnParticle(run, {
          kind: 'spark',
          x: prop.pos.x,
          y: prop.pos.y,
          z: 0.5,
          vx: (nextRand(run) - 0.5) * 6,
          vy: (nextRand(run) - 0.5) * 6,
          vz: 4,
          color: '#fef08a',
          size: 2.2,
          life: 0.2,
          additive: true,
        });
      }
      if (prop.fuseTimer <= 0) {
        damageProp(run, prop, 999);
      }
    }
  }

  // 3. Enemy AI, Knockback Dominoes, Burn DoTs & Boss Patterns
  const barrelQueue: PendingBlast[] = [];
  for (const e of run.enemies) {
    if (e.hp <= 0) continue;
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - rawDt);
    if (e.attackAnimTimer > 0) e.attackAnimTimer = Math.max(0, e.attackAnimTimer - rawDt);
    if (e.volatileTimer > 0) e.volatileTimer = Math.max(0, e.volatileTimer - rawDt);
    if (e.stunTimer > 0) e.stunTimer = Math.max(0, e.stunTimer - rawDt);
    if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - rawDt);

    // Napalm Burn DoT
    if (e.burnTimer > 0) {
      e.burnTimer = Math.max(0, e.burnTimer - rawDt);
      e.burnTickTimer -= rawDt;
      if (e.burnTickTimer <= 0) {
        e.burnTickTimer = 0.4;
        damageEnemyDirect(run, e, 16, 'vaporized', e.pos, 0, {
          triggerChainOnKill: true,
          blastQueue: barrelQueue,
        });
        if (e.hp <= 0) continue;
      }
    }

    // Apply Knockback Physics — flying enemies crash into red barrels & detonate them!
    const kbSpeed = Math.hypot(e.vx, e.vy);
    if (kbSpeed > 0.35) {
      moveEntityWithCollisions(run, e.pos, e.vx * rawDt, e.vy * rawDt, e.radius);
      if (kbSpeed > 5.5) {
        for (const prop of run.props) {
          if (
            !prop.destroyed &&
            prop.kind === 'barrel' &&
            dist(e.pos, prop.pos) <= e.radius + prop.radius + 0.35
          ) {
            damageProp(run, prop, 30, barrelQueue);
          }
        }
      }
      const damp = Math.exp(-8.5 * rawDt);
      e.vx *= damp;
      e.vy *= damp;
    }

    if (e.stunTimer > 0) continue;

    const dToHero = dist(e.pos, b.pos);
    if (!e.awakened && dToHero <= (e.isBoss ? 15.5 : 13.5)) {
      e.awakened = true;
      if (e.isBoss) {
        emitAudio(run, 'boss_roar');
        run.warGodLine = `${e.name} AWAKENS!! KRUMP IT TO UNLOCK DA CHOPPAH!!`;
        run.warGodTimer = 4.5;
      }
    }
    if (!e.awakened) continue;

    const ang = Math.atan2(b.pos.y - e.pos.y, b.pos.x - e.pos.x);
    e.heading = ang;

    // Boss Signature Telegraphs!
    if (e.isBoss) {
      e.bossTimer -= rawDt;
      if (e.bossTimer <= 0) {
        const cyc = e.bossCycle % 3;
        e.bossCycle += 1;
        e.attackAnimTimer = 0.45;
        if (cyc === 0) {
          run.telegraphs.push({
            id: run.nextId++,
            kind: 'boss_stomp',
            team: 'enemy',
            pos: { ...b.pos },
            dir: 0,
            radius: 3.4,
            coneHalfAngle: Math.PI,
            timer: 1.15,
            maxTimer: 1.15,
            damage: 25,
          });
          e.bossTimer = 3.2;
        } else if (cyc === 1) {
          run.telegraphs.push({
            id: run.nextId++,
            kind: 'boss_cone',
            team: 'enemy',
            pos: { ...e.pos },
            dir: ang,
            radius: 8.5,
            coneHalfAngle: 0.46,
            timer: 1.25,
            maxTimer: 1.25,
            damage: 25,
          });
          e.bossTimer = 3.4;
        } else {
          // 5-way reflectable plasma barrage!
          for (let k = -2; k <= 2; k++) {
            const sa = ang + k * 0.22;
            run.projectiles.push({
              id: run.nextId++,
              team: 'enemy',
              kind: e.kind === 'boss_void_maw' ? 'acid' : 'plasma',
              from: { ...e.pos },
              pos: { ...e.pos },
              vx: Math.cos(sa) * 10.5,
              vy: Math.sin(sa) * 10.5,
              radius: 0.38,
              damage: 18,
              splash: 0,
              reflected: false,
              age: 0,
              maxAge: 2.0,
            });
          }
          emitAudio(run, 'enemy_shot');
          // Spawn 2 Troopers for chain-kill fuel during boss fight!
          if (run.enemies.filter((x) => x.hp > 0 && !x.isBoss).length < 6) {
            run.enemies.push(
              makeChoppahEnemy(
                run.nextId++,
                'trooper',
                findNearestWalkableTile(run.map, { x: e.pos.x - 2.6, y: e.pos.y + 1.8 }),
                run.stageIndex,
              ),
              makeChoppahEnemy(
                run.nextId++,
                'trooper',
                findNearestWalkableTile(run.map, { x: e.pos.x + 2.6, y: e.pos.y + 1.8 }),
                run.stageIndex,
              ),
            );
          }
          e.bossTimer = 3.5;
        }
      }
    }

    if (dToHero <= e.range + b.radius) {
      if (e.attackCooldown <= 0) {
        e.attackCooldown = e.maxAttackCooldown;
        e.attackAnimTimer = 0.28;
        if (e.kind === 'warden') {
          hitImmortalBerserker(run, e.pos, 10.5, 95);
        } else {
          const pSpeed = e.kind === 'walker' || e.isBoss ? 11.5 : 13.0;
          run.projectiles.push({
            id: run.nextId++,
            team: 'enemy',
            kind:
              e.kind === 'walker' || e.kind === 'boss_walker' || e.kind === 'boss_juggernaut'
                ? 'shell'
                : e.kind === 'boss_void_maw'
                  ? 'acid'
                  : 'plasma',
            from: { ...e.pos },
            pos: { ...e.pos },
            vx: Math.cos(ang) * pSpeed,
            vy: Math.sin(ang) * pSpeed,
            radius: e.kind === 'walker' ? 0.38 : 0.28,
            damage: e.damage,
            splash: e.kind === 'walker' ? 1.4 : 0,
            reflected: false,
            age: 0,
            maxAge: 1.8,
          });
          emitAudio(run, 'enemy_shot');
        }
      }
    } else if (dToHero > e.range * 0.85) {
      const oldX = e.pos.x;
      const oldY = e.pos.y;
      moveEntityWithCollisions(
        run,
        e.pos,
        Math.cos(ang) * e.speed * rawDt,
        Math.sin(ang) * e.speed * rawDt,
        e.radius,
      );
      e.walkCycleDist += Math.hypot(e.pos.x - oldX, e.pos.y - oldY);
    }
  }
  if (barrelQueue.length > 0) {
    flushChainBlasts(run, barrelQueue);
  }

  // Soft separation among alive enemies
  const alive = run.enemies.filter((e) => e.hp > 0);
  for (let i = 0; i < alive.length; i++) {
    const a = alive[i];
    if (!a) continue;
    for (let j = i + 1; j < alive.length; j++) {
      const c = alive[j];
      if (!c) continue;
      const minD = (a.radius + c.radius) * 0.92;
      const dx = c.pos.x - a.pos.x;
      const dy = c.pos.y - a.pos.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.001 && d < minD) {
        const push = (minD - d) * 0.35;
        const ux = dx / d;
        const uy = dy / d;
        if (!a.isBoss) {
          a.pos.x -= ux * push;
          a.pos.y -= uy * push;
        }
        if (!c.isBoss) {
          c.pos.x += ux * push;
          c.pos.y += uy * push;
        }
      }
    }
  }

  // 4. Projectiles (Enemy plasma & Reflected Player plasma -> Electrocuted deaths!)
  const projBlastQueue: PendingBlast[] = [];
  for (let i = run.projectiles.length - 1; i >= 0; i--) {
    const p = run.projectiles[i];
    if (!p) continue;
    p.age += rawDt;
    p.pos.x += p.vx * rawDt;
    p.pos.y += p.vy * rawDt;

    if (
      p.age >= p.maxAge ||
      !isChoppahWalkable(run.map, Math.floor(p.pos.x), Math.floor(p.pos.y))
    ) {
      run.projectiles.splice(i, 1);
      continue;
    }

    if (p.team === 'enemy') {
      if (dist(p.pos, b.pos) <= p.radius + b.radius) {
        hitImmortalBerserker(
          run,
          p.pos,
          p.kind === 'shell' ? 12.0 : 6.0,
          p.kind === 'shell' ? 110 : 55,
        );
        run.projectiles.splice(i, 1);
      }
    } else {
      // Reflected shot electrocutes enemies & pops barrels!
      let hit = false;
      for (const e of run.enemies) {
        if (e.hp > 0 && dist(p.pos, e.pos) <= p.radius + e.radius + 0.25) {
          damageEnemyDirect(run, e, p.damage, 'electrocuted', p.pos, 9.0, {
            triggerChainOnKill: true,
            blastQueue: projBlastQueue,
          });
          hit = true;
          break;
        }
      }
      if (!hit) {
        for (const prop of run.props) {
          if (!prop.destroyed && dist(p.pos, prop.pos) <= p.radius + prop.radius) {
            damageProp(run, prop, p.damage, projBlastQueue);
            hit = true;
            break;
          }
        }
      }
      if (hit) run.projectiles.splice(i, 1);
    }
  }
  if (projBlastQueue.length > 0) {
    flushChainBlasts(run, projBlastQueue);
  }

  // 5. Telegraphs (Boss Stomp & Acid Cone)
  for (let i = run.telegraphs.length - 1; i >= 0; i--) {
    const t = run.telegraphs[i];
    if (!t) continue;
    t.timer -= rawDt;
    if (t.timer <= 0) {
      if (t.team === 'enemy') {
        const d = dist(t.pos, b.pos);
        let inZone = d <= t.radius + b.radius;
        if (inZone && t.coneHalfAngle < Math.PI - 0.05) {
          const ang = Math.atan2(b.pos.y - t.pos.y, b.pos.x - t.pos.x);
          if (Math.abs(angleDiff(ang, t.dir)) > t.coneHalfAngle) inZone = false;
        }
        if (inZone) {
          hitImmortalBerserker(run, t.pos, 15.0, 145);
        }
        pushShake(run, 8.5, 0, 1);
        run.vfx.push({
          id: run.nextId++,
          kind: 'explosion',
          pos: { ...t.pos },
          radius: t.radius * 0.75,
          color: '#ef4444',
          age: 0,
          duration: 0.42,
        });
      }
      run.telegraphs.splice(i, 1);
    }
  }

  // 6. Age Death Anims (stamp weapon-matched permanent decals when done!), Particles, VFX & Afterimages
  for (let i = run.deathAnims.length - 1; i >= 0; i--) {
    const da = run.deathAnims[i];
    if (!da) continue;
    da.age += rawDt;
    da.pos.x += da.vel.x * rawDt;
    da.pos.y += da.vel.y * rawDt;
    da.vel.x *= Math.exp(-6 * rawDt);
    da.vel.y *= Math.exp(-6 * rawDt);
    if (!da.stampedDecal && da.age >= da.duration * 0.75) {
      da.stampedDecal = true;
      const decalKind: AftermathDecalKind =
        da.deathKind === 'bisected'
          ? 'bisected_remains'
          : da.deathKind === 'vaporized'
            ? 'carbon_outline'
            : da.deathKind === 'cratered'
              ? 'crater'
              : da.deathKind === 'electrocuted'
                ? 'scorch'
                : 'splatter_crimson';
      pushDecal(run, decalKind, da.pos.x, da.pos.y, 1.05, da.heading);
    }
    if (da.age >= da.duration) {
      run.deathAnims.splice(i, 1);
    }
  }

  for (let i = run.particles.length - 1; i >= 0; i--) {
    const p = run.particles[i];
    if (!p) continue;
    p.age += rawDt;
    if (p.age >= p.life) {
      run.particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * rawDt;
    p.y += p.vy * rawDt;
    p.z += p.vz * rawDt;
    if (p.kind !== 'smoke' && p.kind !== 'flame_trail') {
      p.vz -= 16 * rawDt;
      if (p.z < 0) {
        p.z = 0;
        p.vz = Math.abs(p.vz) * 0.38;
        p.vx *= 0.62;
        p.vy *= 0.62;
      }
    }
  }

  for (let i = run.vfx.length - 1; i >= 0; i--) {
    const v = run.vfx[i];
    if (!v) continue;
    v.age += rawDt;
    if (v.age >= v.duration) run.vfx.splice(i, 1);
  }

  for (let i = run.afterimages.length - 1; i >= 0; i--) {
    const a = run.afterimages[i];
    if (!a) continue;
    a.age += rawDt;
    if (a.age >= a.life) run.afterimages.splice(i, 1);
  }

  // Clean dead enemies
  run.enemies = run.enemies.filter((e) => e.hp > 0);

  // 7. Check Stage Clear: Boss defeated AND Berserker reaches the Drop-Choppah Extraction Pad!
  if (run.bossDefeated && dist(b.pos, run.dropChoppahPos) <= 3.6) {
    run.phase = 'stage_clear';
    run.score += Math.round(run.clockRemaining * 40 + run.bestCombo * 120);
    run.finalRank = computeFinalStageRank(run);
    emitAudio(run, 'stage_clear');
  }
}

export function computeFinalStageRank(run: ChoppahRunState): FrenzyRank {
  if (run.phase === 'clock_out') return 'C';
  const pts =
    run.bestCombo * 18 + run.clockRemaining * 5 + run.altarsSmashed * 140 - run.timesHit * 22;
  if (pts >= 1050) return 'WAAAGH';
  if (pts >= 820) return 'SS';
  if (pts >= 620) return 'S';
  if (pts >= 440) return 'A';
  if (pts >= 260) return 'B';
  return 'C';
}
