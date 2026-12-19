/**
 * Pure simulation engine for GET TO DA CHOPPAH —
 * Zero-Steering, 0.5-APM Heavy Metal (1981) × Cuphead Timed Auto-Runner.
 *
 * Design pillars:
 * - Zero steering: Berserker charges straight north down a fortified highway.
 * - ~0.45 APM deliberate pacing: 1 big, unmistakable color-coded set-piece every ~2.3 seconds.
 * - Anti-spam discipline: pressing early or hitting the wrong button commits a 0.85s WHIFF lockout.
 * - Zero unavoidable chip damage: every hit in `hitsTaken` is strictly a failed/mistimed counter.
 * - 5-Rage-Skull Power Fantasy: 1-4 Skulls = omni-counter EX Wave; 5/5 Skulls = 7s GOD-BERSERK MODE
 *   automatically smashing straight through lasers, bunkers, shields & bosses on contact!
 */
import {
  ALTAR_MUTATION_INFO,
  buildEndlessBatchKinds,
  buildStageSetPieces,
  CHOPPAH_STAGES,
  HIGHWAY_X,
  makeSetPiece,
  SET_PIECE_SPACING,
} from './choppah_stages';
import type {
  AftermathDecalKind,
  AltarMutationId,
  BerserkerState,
  BossAttackKind,
  ChoppahAudioEvent,
  ChoppahBiome,
  ChoppahEnemyKind,
  ChoppahParticle,
  ChoppahRunState,
  ChoppahSetPiece,
  ChoppahStageIndex,
  CounterButton,
  CounterColor,
  DeathKind,
  FrenzyRank,
  PacingBossState,
} from './choppah_types';
import type { Vec2 } from './mission_types';

export const MAX_RAGE_ENERGY = 500; // 5 Cuphead-style Rage Skulls (100 each)
export const SKULL_COST = 100;
const MAX_PARTICLES = 420;
const MAX_DEATH_ANIMS = 72;
const MAX_DECALS = 90;
const BASE_RUN_SPEED = 4.7;
const WHIFF_LOCKOUT = 0.85;

const BIOME_CYCLE: readonly ChoppahBiome[] = ['volcanic_scrap', 'gilded_foundry', 'void_crater'];
const BOSS_CYCLE: readonly {
  readonly kind: PacingBossState['kind'];
  readonly name: string;
}[] = [
  { kind: 'boss_walker', name: 'IRON DREAD-WALKER' },
  { kind: 'boss_juggernaut', name: 'ARMORED SIEGE-JUGGERNAUT' },
  { kind: 'boss_void_maw', name: 'DA VOID-MAW LEVIATHAN' },
];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function nextRand(run: ChoppahRunState): number {
  let t = (run.rngState + 0x6d2b79f5) | 0;
  run.rngState = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function getRageSkulls(b: BerserkerState): number {
  return Math.floor(b.rageEnergy / SKULL_COST);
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

function addRage(run: ChoppahRunState, amount: number): void {
  if (run.berserker.godBerserkTimer > 0) return;
  run.berserker.rageEnergy = clamp(run.berserker.rageEnergy + amount, 0, MAX_RAGE_ENERGY);
}

function emitAudio(run: ChoppahRunState, ev: ChoppahAudioEvent): void {
  if (run.audioEvents.length < 44) run.audioEvents.push(ev);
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
): void {
  if (run.decals.length >= MAX_DECALS) {
    run.decals.shift();
  }
  run.decals.push({
    id: run.nextId++,
    kind,
    x,
    y,
    radius,
    seed: Math.floor(nextRand(run) * 10000),
  });
}

function spawnParticle(run: ChoppahRunState, p: Omit<ChoppahParticle, 'id' | 'age'>): void {
  if (run.particles.length >= MAX_PARTICLES) run.particles.shift();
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
): void {
  for (let i = 0; i < count; i++) {
    const ang = nextRand(run) * Math.PI * 2;
    const spd = speedMin + nextRand(run) * (speedMax - speedMin);
    const sz = sizeMin + nextRand(run) * (sizeMax - sizeMin);
    const life = lifeMin + nextRand(run) * (lifeMax - lifeMin);
    spawnParticle(run, {
      kind,
      x: pos.x + (nextRand(run) - 0.5) * 0.4,
      y: pos.y + (nextRand(run) - 0.5) * 0.4,
      z: 0.15 + nextRand(run) * 0.5,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      vz: 2.4 + nextRand(run) * 4.8,
      color: i % 2 === 0 ? color : color2,
      size: sz,
      life,
      additive,
    });
  }
}

function spawnDeathSpectacle(
  run: ChoppahRunState,
  pos: Vec2,
  enemyKind: ChoppahEnemyKind,
  deathKind: DeathKind,
): void {
  run.totalKills += 1;
  run.deathCounts[deathKind] = (run.deathCounts[deathKind] ?? 0) + 1;
  if (run.deathAnims.length >= MAX_DEATH_ANIMS) run.deathAnims.shift();
  const duration = deathKind === 'electrocuted' ? 0.68 : deathKind === 'vaporized' ? 0.62 : 0.66;
  run.deathAnims.push({
    id: run.nextId++,
    pos: { x: pos.x, y: pos.y },
    vel: { x: (nextRand(run) - 0.5) * 3.5, y: -3.2 - nextRand(run) * 3.0 },
    heading: -Math.PI / 2,
    enemyKind,
    deathKind,
    age: 0,
    duration,
    stampedDecal: false,
  });

  if (deathKind === 'bisected') {
    emitAudio(run, 'death_bisect');
    spawnParticleBurst(run, pos, 12, 'blood', '#dc2626', '#991b1b', 2.5, 9, 2, 4, 0.25, 0.6);
    spawnParticleBurst(run, pos, 8, 'spark', '#fef08a', '#f97316', 4, 12, 1.5, 3, 0.15, 0.35, true);
  } else if (deathKind === 'vaporized') {
    emitAudio(run, 'death_vaporize');
    spawnParticleBurst(run, pos, 14, 'ember', '#f97316', '#4ade80', 3, 11, 2, 4.5, 0.25, 0.6, true);
    spawnParticleBurst(run, pos, 6, 'smoke', '#334155', '#0f172a', 1, 4, 3, 6, 0.35, 0.75);
  } else if (deathKind === 'electrocuted') {
    emitAudio(run, 'death_electrocute');
    spawnParticleBurst(
      run,
      pos,
      16,
      'lightning',
      '#38bdf8',
      '#f472b6',
      3,
      13,
      1.5,
      3.5,
      0.18,
      0.45,
      true,
    );
  } else if (deathKind === 'cratered') {
    emitAudio(run, 'death_crater');
    spawnParticleBurst(run, pos, 14, 'armor_shard', '#94a3b8', '#facc15', 3, 11, 2, 4.5, 0.3, 0.65);
  } else {
    emitAudio(run, 'death_shred');
    spawnParticleBurst(run, pos, 14, 'armor_shard', '#38bdf8', '#ef4444', 4.5, 13, 2, 4, 0.25, 0.6);
  }
}

function makeInitialBerserker(): BerserkerState {
  return {
    pos: { x: HIGHWAY_X, y: 0 },
    z: 0,
    runSpeed: BASE_RUN_SPEED,
    action: 'run',
    actionTimer: 0,
    actionDuration: 0.25,
    comboStep: 0,
    walkCycleDist: 0,
    whiffTimer: 0,
    stumbleTimer: 0,
    leapTimer: 0,
    leapDuration: 0.44,
    leapStartY: 0,
    leapEndY: 0,
    rageEnergy: 100, // Start with 1 Rage Skull ready for an EX Wave clutch!
    godBerserkTimer: 0,
    godBerserkDuration: 7.0,
    armorCrackTimer: 0,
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
    isEndless: false,
    stageId: '',
    stageTitle: '',
    stageSubtitle: '',
    biome: 'volcanic_scrap',
    berserker: makeInitialBerserker(),
    setPieces: [],
    nextSpawnY: -13.5,
    endlessChunksCleared: 0,
    bossesSlain: 0,
    boss: null,
    bossDefeated: false,
    bossTriggerY: -150,
    dropChoppahY: null,
    activePromptColor: null,
    activePromptButton: null,
    activePromptInSweetSpot: false,
    elapsed: 0,
    distanceMeters: 0,
    streak: 0,
    bestStreak: 0,
    frenzyScore: 0,
    frenzyRank: 'C',
    score: 0,
    totalKills: 0,
    hitsTaken: 0,
    perfectCounters: 0,
    whiffCount: 0,
    parryCount: 0,
    perfectVaultCount: 0,
    shieldRipCount: 0,
    bunkersBreached: 0,
    deathCounts: {
      bisected: 0,
      cratered: 0,
      vaporized: 0,
      shredded: 0,
      electrocuted: 0,
    },
    deathAnims: [],
    particles: [],
    vfx: [],
    afterimages: [],
    decals: [],
    audioEvents: [],
    hitStopTimer: 0,
    shakeIntensity: 0,
    shakeDirX: 0,
    shakeDirY: 1,
    rankFlashTimer: 0,
    parryFlashTimer: 0,
    warGodLine: 'NO STEERIN’! READ DA COLOR — TIME DA RIGHT BUTTON!',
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
  const meta = CHOPPAH_STAGES[stageIndex] ?? CHOPPAH_STAGES[0];
  if (!meta) throw new Error(`Invalid stageIndex ${stageIndex}`);
  run.stageIndex = stageIndex;
  run.isEndless = meta.isEndless;
  run.rngState = (run.seed + stageIndex * 9973) | 0;
  run.nextId = 1;
  run.phase = targetPhase;
  run.stageId = meta.id;
  run.stageTitle = meta.title;
  run.stageSubtitle = meta.subtitle;
  run.biome = meta.biome;
  run.berserker = makeInitialBerserker();

  const built = buildStageSetPieces(stageIndex, () => run.nextId++, -13.5);
  run.setPieces = built.setPieces;
  run.nextSpawnY = built.endY;
  run.bossTriggerY = built.endY + 2.5;
  run.endlessChunksCleared = 0;
  run.bossesSlain = 0;
  run.boss = null;
  run.bossDefeated = false;
  run.dropChoppahY = null;
  run.activePromptColor = null;
  run.activePromptButton = null;
  run.activePromptInSweetSpot = false;

  run.elapsed = 0;
  run.distanceMeters = 0;
  run.streak = 0;
  run.bestStreak = 0;
  run.frenzyScore = 0;
  run.frenzyRank = 'C';
  run.score = 0;
  run.totalKills = 0;
  run.hitsTaken = 0;
  run.perfectCounters = 0;
  run.whiffCount = 0;
  run.parryCount = 0;
  run.perfectVaultCount = 0;
  run.shieldRipCount = 0;
  run.bunkersBreached = 0;
  run.deathCounts = {
    bisected: 0,
    cratered: 0,
    vaporized: 0,
    shredded: 0,
    electrocuted: 0,
  };
  run.deathAnims = [];
  run.particles = [];
  run.vfx = [];
  run.afterimages = [];
  run.decals = [];
  run.audioEvents = [];
  run.hitStopTimer = 0;
  run.shakeIntensity = 0;
  run.rankFlashTimer = 0;
  run.parryFlashTimer = 0;
  run.warGodLine = 'WAIT FOR DA SWEET SPOT! PINK=CHOPPA · ORANGE=LEAP · CYAN=HARPOON!';
  run.warGodTimer = 4.6;
  run.finalRank = 'C';
}

export function startChoppahStage(run: ChoppahRunState, stageIndex?: ChoppahStageIndex): void {
  loadChoppahStage(run, stageIndex ?? run.stageIndex, 'playing');
  emitAudio(run, 'boss_roar');
}

// =============================================================================
// Timing Window Helpers (The Heart of the 0.5-APM Deliberate Counter Feel!)
// =============================================================================

function getSetPieceWindow(
  sp: ChoppahSetPiece,
  b: BerserkerState,
): { minAhead: number; maxAhead: number; ahead: number } {
  const threatY = sp.kind === 'pink_rocket' || sp.kind === 'lava_laser' ? sp.threatY : sp.y;
  const ahead = b.pos.y - threatY;
  const hyperBonus = hasMutation(b, 'hyper_parry') ? 0.8 : 0;
  if (sp.kind === 'barrel_squad') {
    return { minAhead: -0.35, maxAhead: 4.4 + hyperBonus, ahead };
  }
  if (sp.kind === 'pink_rocket') {
    return { minAhead: -0.35, maxAhead: 4.5 + hyperBonus, ahead };
  }
  if (sp.kind === 'lava_laser') {
    return { minAhead: 0.1, maxAhead: 5.4, ahead };
  }
  if (sp.kind === 'flame_bunker') {
    return { minAhead: 0.6, maxAhead: 5.8, ahead };
  }
  if (sp.kind === 'cyan_bunker') {
    return { minAhead: 0.3, maxAhead: 6.8, ahead };
  }
  // rampage_altar
  return { minAhead: -0.5, maxAhead: 4.8, ahead };
}

function getBossCounterWindow(
  boss: PacingBossState,
  b: BerserkerState,
): {
  button: 'choppa' | 'leap' | 'harpoon';
  color: CounterColor;
  inSweetSpot: boolean;
} | null {
  if (boss.attackCountered) return null;
  if (boss.phase !== 'active' && !(boss.attackKind === 'cyan_lock' && boss.phase === 'windup')) {
    return null;
  }
  const hyperBonus = hasMutation(b, 'hyper_parry') ? 0.7 : 0;
  if (boss.attackKind === 'pink_orb') {
    const ahead = b.pos.y - boss.attackThreatY;
    return {
      button: 'choppa',
      color: 'pink',
      inSweetSpot: ahead >= -0.4 && ahead <= 4.5 + hyperBonus,
    };
  }
  if (boss.attackKind === 'orange_wave') {
    const ahead = b.pos.y - boss.attackThreatY;
    return {
      button: 'leap',
      color: 'orange',
      inSweetSpot: ahead >= 0.0 && ahead <= 5.2,
    };
  }
  // cyan_lock: Harpoon-Rip anytime during its active glowing Cyan Chest Lock!
  return {
    button: 'harpoon',
    color: 'cyan',
    inSweetSpot: boss.phase === 'active',
  };
}

function awardCounterStreak(run: ChoppahRunState, rageGain: number, points: number): void {
  const prevRank = run.frenzyRank;
  run.perfectCounters += 1;
  run.streak += 1;
  if (run.streak > run.bestStreak) run.bestStreak = run.streak;
  const mult = 1 + Math.min(4, Math.floor(run.streak / 3) * 0.5);
  run.score += Math.round(points * mult);
  addRage(run, rageGain);
  run.frenzyScore = clamp(run.frenzyScore + 115, 0, 1000);
  run.frenzyRank = computeFrenzyRank(run.frenzyScore);

  if (
    run.frenzyRank !== prevRank &&
    getFrenzyTierIndex(run.frenzyRank) > getFrenzyTierIndex(prevRank)
  ) {
    run.rankFlashTimer = 0.7;
    emitAudio(run, 'rank_up');
    run.vfx.push({
      id: run.nextId++,
      kind: 'rank_banner',
      pos: { x: HIGHWAY_X, y: run.berserker.pos.y - 2.0 },
      text:
        run.frenzyRank === 'WAAAGH' ? 'WAAAGH!! UNSTOPPABLE!!' : `${run.frenzyRank}-RANK STREAK!!`,
      color: run.frenzyRank === 'WAAAGH' ? '#4ade80' : '#facc15',
      age: 0,
      duration: 0.95,
    });
  }
}

function inflictMistimedHit(run: ChoppahRunState, reason: string): void {
  const b = run.berserker;
  if (b.godBerserkTimer > 0) return;

  run.hitsTaken += 1;
  run.streak = 0;
  b.armorCrackTimer = 0.55;
  b.stumbleTimer = 0.42;
  b.action = 'stumble';
  b.actionDuration = 0.38;
  b.actionTimer = 0.38;
  b.rageEnergy = Math.max(0, b.rageEnergy - SKULL_COST);
  run.frenzyScore = Math.max(0, run.frenzyScore - 200);
  run.frenzyRank = computeFrenzyRank(run.frenzyScore);

  emitAudio(run, 'armor_crack');
  pushHitStop(run, 0.04);
  pushShake(run, 11, 0, 1);
  spawnParticleBurst(run, b.pos, 18, 'spark', '#ef4444', '#fef08a', 4, 13, 2, 4.5, 0.2, 0.45, true);
  run.vfx.push({
    id: run.nextId++,
    kind: 'float_text',
    pos: { x: HIGHWAY_X, y: b.pos.y - 1.2 },
    text: `${reason} (+1 HIT)`,
    color: '#ef4444',
    age: 0,
    duration: 0.95,
  });
}

// =============================================================================
// Set-Piece & Boss Counter Resolution (Glorious Heavy Metal Payoffs!)
// =============================================================================

function clearActivePrompt(run: ChoppahRunState): void {
  run.activePromptColor = null;
  run.activePromptButton = null;
  run.activePromptInSweetSpot = false;
}

function resolveSetPieceSuccess(
  run: ChoppahRunState,
  sp: ChoppahSetPiece,
  viaGodOrEx = false,
): void {
  if (sp.resolved) return;
  sp.resolved = true;
  clearActivePrompt(run);
  const b = run.berserker;
  const center: Vec2 = { x: HIGHWAY_X, y: sp.y };

  if (sp.kind === 'barrel_squad') {
    b.action = b.comboStep === 0 ? 'swing0' : b.comboStep === 1 ? 'swing1' : 'swing2';
    b.comboStep = ((b.comboStep + 1) % 3) as 0 | 1 | 2;
    b.actionDuration = 0.28;
    b.actionTimer = 0.28;
    emitAudio(run, 'choppa_3');
    emitAudio(run, 'barrel_boom');
    pushHitStop(run, 0.055);
    pushShake(run, 10, 0, -1);
    pushDecal(run, 'crater', HIGHWAY_X, sp.y, 2.5);
    run.vfx.push(
      {
        id: run.nextId++,
        kind: 'slash_arc',
        pos: { x: HIGHWAY_X, y: b.pos.y - 1.2 },
        angle: -Math.PI / 2,
        radius: 4.2,
        variant: 2,
        age: 0,
        duration: 0.26,
      },
      {
        id: run.nextId++,
        kind: 'explosion',
        pos: center,
        radius: 4.6,
        text: viaGodOrEx ? 'GOD-SMASHED!!' : 'CHAIN CLEAVE!! +1 SKULL',
        color: '#facc15',
        age: 0,
        duration: 0.55,
      },
    );
    for (const v of sp.visuals) {
      v.alive = false;
      if (v.kind === 'trooper') {
        spawnDeathSpectacle(
          run,
          { x: HIGHWAY_X + v.ox, y: sp.y + v.oy },
          'trooper',
          Math.abs(v.ox) > 1.2 ? 'vaporized' : 'bisected',
        );
      }
    }
    awardCounterStreak(run, SKULL_COST, 500);
    return;
  }

  if (sp.kind === 'pink_rocket') {
    sp.reflected = true;
    b.action = 'swing2';
    b.actionDuration = 0.28;
    b.actionTimer = 0.28;
    run.parryCount += 1;
    run.parryFlashTimer = 0.26;
    emitAudio(run, 'parry_slap');
    pushHitStop(run, 0.065);
    pushShake(run, 10, 0, -1);
    run.vfx.push({
      id: run.nextId++,
      kind: 'parry_flash',
      pos: { x: HIGHWAY_X, y: sp.threatY },
      radius: 3.4,
      color: '#f472b6',
      text: 'PARRY!! +1 SKULL!!',
      age: 0,
      duration: 0.75,
    });
    spawnParticleBurst(
      run,
      { x: HIGHWAY_X, y: sp.threatY },
      22,
      'spark',
      '#f472b6',
      '#fef08a',
      5,
      15,
      2,
      4.5,
      0.18,
      0.45,
      true,
    );
    awardCounterStreak(run, SKULL_COST, 650);
    return;
  }

  if (sp.kind === 'lava_laser' || sp.kind === 'flame_bunker') {
    const isBunker = sp.kind === 'flame_bunker';
    if (!viaGodOrEx) {
      b.leapStartY = b.pos.y;
      b.leapEndY = sp.y - (isBunker ? 0.5 : 2.6);
      b.leapDuration = 0.44;
      b.leapTimer = b.leapDuration;
      b.action = 'leap_up';
      b.actionDuration = b.leapDuration;
      b.actionTimer = b.leapDuration;
      emitAudio(run, 'leap_launch');
    }
    run.perfectVaultCount += 1;
    if (isBunker) run.bunkersBreached += 1;
    emitAudio(run, isBunker ? 'bunker_breach' : 'perfect_vault');
    pushHitStop(run, isBunker ? 0.068 : 0.045);
    pushShake(run, isBunker ? 13 : 9, 0, 1);
    pushDecal(
      run,
      isBunker ? 'bunker_ruin' : 'crater',
      HIGHWAY_X,
      sp.y - (isBunker ? 0 : 2.5),
      2.4,
    );
    run.vfx.push({
      id: run.nextId++,
      kind: isBunker ? 'comet_nova' : 'shockwave',
      pos: { x: HIGHWAY_X, y: sp.y - (isBunker ? 0 : 2.4) },
      radius: isBunker ? 5.2 : 3.8,
      color: '#fb923c',
      text: isBunker ? 'BUNKER BREACHED!! +1.5 SKULLS' : 'PERFECT VAULT!! +1 SKULL',
      age: 0,
      duration: 0.85,
    });
    for (const v of sp.visuals) {
      if (v.kind === 'trooper' || v.kind === 'bunker' || v.kind === 'barrel') {
        v.alive = false;
        if (v.kind === 'trooper') {
          spawnDeathSpectacle(
            run,
            { x: HIGHWAY_X + v.ox, y: sp.y + v.oy },
            'trooper',
            isBunker ? 'vaporized' : 'cratered',
          );
        }
      }
    }
    if (hasMutation(b, 'chain_lightning_leap')) {
      run.vfx.push({
        id: run.nextId++,
        kind: 'lightning_bolt',
        pos: { x: HIGHWAY_X, y: sp.y },
        targetPos: { x: HIGHWAY_X - 3, y: sp.y - 2 },
        color: '#38bdf8',
        age: 0,
        duration: 0.35,
      });
    }
    awardCounterStreak(run, isBunker ? 150 : SKULL_COST, isBunker ? 850 : 600);
    return;
  }

  if (sp.kind === 'cyan_bunker') {
    b.action = 'harpoon';
    b.actionDuration = 0.3;
    b.actionTimer = 0.3;
    run.shieldRipCount += 1;
    run.bunkersBreached += 1;
    emitAudio(run, 'shield_rip');
    pushHitStop(run, 0.06);
    pushShake(run, 11, 0, -1);
    pushDecal(run, 'bunker_ruin', HIGHWAY_X, sp.y - 0.4, 2.3);
    run.vfx.push(
      {
        id: run.nextId++,
        kind: 'harpoon_chain',
        pos: { ...b.pos },
        targetPos: center,
        color: '#38bdf8',
        age: 0,
        duration: 0.32,
      },
      {
        id: run.nextId++,
        kind: 'shield_shatter',
        pos: center,
        radius: 4.5,
        color: '#38bdf8',
        text: 'SHIELD RIP!! +1 SKULL!!',
        age: 0,
        duration: 0.85,
      },
    );
    for (const v of sp.visuals) {
      v.alive = false;
      if (v.kind === 'warden' || v.kind === 'trooper') {
        spawnDeathSpectacle(run, { x: HIGHWAY_X + v.ox, y: sp.y + v.oy }, v.kind, 'shredded');
      }
    }
    awardCounterStreak(run, SKULL_COST, 750);
    return;
  }

  // Bonus War-God Rampage Altar!
  const mut = sp.mutation ?? 'chain_lightning_leap';
  const info = ALTAR_MUTATION_INFO[mut];
  if (!b.mutations.includes(mut)) b.mutations.push(mut);
  for (const v of sp.visuals) v.alive = false;
  emitAudio(run, 'altar_smash');
  pushHitStop(run, 0.05);
  pushShake(run, 10, 0, -1);
  pushDecal(run, 'scorch', HIGHWAY_X, sp.y, 2.4);
  run.warGodLine = info.banner;
  run.warGodTimer = 4.0;
  run.vfx.push({
    id: run.nextId++,
    kind: 'comet_nova',
    pos: center,
    radius: 4.2,
    text: info.banner,
    color: info.color,
    age: 0,
    duration: 1.0,
  });
  awardCounterStreak(run, 200, 700);
}

function damagePacingBoss(run: ChoppahRunState, bars: number, label: string, color: string): void {
  const boss = run.boss;
  if (!boss || boss.hp <= 0) return;
  clearActivePrompt(run);
  boss.hp = Math.max(0, boss.hp - bars);
  boss.hitFlash = 0.24;
  boss.phase = 'staggered';
  boss.timer = 1.0;
  pushHitStop(run, 0.065);
  pushShake(run, 13, 0, -1);
  run.vfx.push({
    id: run.nextId++,
    kind: 'comet_nova',
    pos: { ...boss.pos },
    radius: 4.6,
    text: label,
    color,
    age: 0,
    duration: 0.9,
  });
  spawnParticleBurst(run, boss.pos, 26, 'ember', color, '#fef08a', 5, 16, 2.5, 5, 0.25, 0.7, true);

  if (boss.hp <= 0) {
    run.bossesSlain += 1;
    run.score += 3000;
    spawnDeathSpectacle(run, boss.pos, boss.kind, 'vaporized');
    pushDecal(run, 'crater', boss.pos.x, boss.pos.y, 4.0);
    emitAudio(run, 'bunker_breach');
    run.boss = null;

    if (run.isEndless) {
      // Endless Mode: cycle to next planetary biome and stream 10 more choreographed set-pieces!
      run.endlessChunksCleared += 1;
      run.biome = BIOME_CYCLE[run.endlessChunksCleared % BIOME_CYCLE.length] ?? 'volcanic_scrap';
      run.berserker.runSpeed = Math.min(6.2, BASE_RUN_SPEED + run.endlessChunksCleared * 0.28);
      const kinds = buildEndlessBatchKinds(run.endlessChunksCleared, 10);
      let cursor = run.berserker.pos.y - 14.5;
      for (let i = 0; i < kinds.length; i++) {
        const k = kinds[i] ?? 'barrel_squad';
        run.setPieces.push(
          makeSetPiece(run.nextId++, k, cursor, run.endlessChunksCleared * 13 + i),
        );
        cursor -= SET_PIECE_SPACING;
      }
      run.nextSpawnY = cursor;
      run.bossTriggerY = cursor + 2.5;
      run.warGodLine = `BOSS #${run.bossesSlain} KRUMPED!! ENDLESS WAVE ${run.endlessChunksCleared + 1} — KEEP CHARGIN’!!`;
      run.warGodTimer = 4.5;
    } else {
      // Stage Mode: Drop-Choppah swoops in 11 tiles ahead for extraction!
      run.bossDefeated = true;
      run.dropChoppahY = run.berserker.pos.y - 11.5;
      run.warGodLine = 'BOSS OBLITERATED!! BOARD DA DROP-CHOPPAH!!';
      run.warGodTimer = 5.0;
    }
  }
}

// =============================================================================
// Player Input: The 4 Deliberate 0.5-APM Counter Buttons!
// =============================================================================

export function pressCounterButton(run: ChoppahRunState, button: CounterButton): boolean {
  if (run.phase !== 'playing') return false;
  const b = run.berserker;

  // 4th Button: RAGE / GOD-BERSERK (Never blocked by whiff lockout — always feels heroic!)
  if (button === 'rage') {
    if (b.godBerserkTimer > 0) return false;
    if (b.rageEnergy >= MAX_RAGE_ENERGY) {
      // 5 / 5 SKULLS -> 7 SECONDS OF WAAAGH!! GOD-BERSERK MODE!!
      b.rageEnergy = 0;
      b.whiffTimer = 0;
      b.stumbleTimer = 0;
      b.godBerserkTimer = b.godBerserkDuration;
      clearActivePrompt(run);
      b.action = 'god_roar';
      b.actionDuration = 0.35;
      b.actionTimer = 0.35;
      run.rankFlashTimer = 0.85;
      run.frenzyScore = 1000;
      run.frenzyRank = 'WAAAGH';
      run.warGodLine = 'WAAAGH!! GOD-BERSERK!! AUTOMATICALLY SMASH THRU EVERY SET-PIECE!!';
      run.warGodTimer = 5.0;
      emitAudio(run, 'god_berserk');
      pushHitStop(run, 0.065);
      pushShake(run, 15, 0, -1);
      run.vfx.push({
        id: run.nextId++,
        kind: 'comet_nova',
        pos: { ...b.pos },
        radius: 5.5,
        text: 'WAAAGH!! GOD-BERSERK!!',
        color: '#4ade80',
        age: 0,
        duration: 1.0,
      });
      return true;
    }
    if (b.rageEnergy >= SKULL_COST) {
      // 1-4 SKULLS -> EX CHOPPA-NADO WAVE (Omni-counter clearing next set-piece OR Boss attack!)
      b.rageEnergy = Math.max(0, b.rageEnergy - SKULL_COST);
      b.whiffTimer = 0;
      b.action = 'spin';
      b.actionDuration = 0.35;
      b.actionTimer = 0.35;
      emitAudio(run, 'ex_wave');
      pushHitStop(run, 0.045);
      pushShake(run, 11, 0, -1);
      run.vfx.push({
        id: run.nextId++,
        kind: 'ex_wave',
        pos: { x: HIGHWAY_X, y: b.pos.y - 2.0 },
        targetPos: { x: HIGHWAY_X, y: b.pos.y - 10.5 },
        angle: -Math.PI / 2,
        radius: 3.8,
        text: 'EX MEGA-CHOPPA!!',
        color: '#4ade80',
        age: 0,
        duration: 0.45,
      });

      // Clear any upcoming set-piece within 9 tiles OR hit the Pacing Boss!
      const nextSp = run.setPieces.find(
        (sp) => !sp.resolved && !sp.hitPlayer && b.pos.y - sp.y >= -0.5 && b.pos.y - sp.y <= 9.5,
      );
      if (nextSp) {
        resolveSetPieceSuccess(run, nextSp, true);
      } else if (run.boss) {
        run.boss.attackCountered = true;
        damagePacingBoss(run, 1, 'EX MEGA-SLASH!! -1 BAR', '#4ade80');
      }
      return true;
    }
    return false;
  }

  // Anti-spam lockout: if you whiffed recently, you're stuck in recovery!
  if (b.whiffTimer > 0) return false;

  // 1. Check Pacing Boss Showdown counter window first!
  if (run.boss) {
    const bw = getBossCounterWindow(run.boss, b);
    if (bw && bw.inSweetSpot && bw.button === button) {
      run.boss.attackCountered = true;
      if (button === 'choppa') {
        run.boss.attackReflected = true;
        run.parryCount += 1;
        run.parryFlashTimer = 0.28;
        b.action = 'swing2';
        b.actionDuration = 0.28;
        b.actionTimer = 0.28;
        emitAudio(run, 'parry_slap');
        awardCounterStreak(run, SKULL_COST, 900);
        damagePacingBoss(run, 1, 'BOSS PARRY!! +1 SKULL', '#f472b6');
      } else if (button === 'leap') {
        b.leapStartY = b.pos.y;
        b.leapEndY = b.pos.y - 2.2;
        b.leapDuration = 0.42;
        b.leapTimer = b.leapDuration;
        b.action = 'leap_up';
        b.actionDuration = b.leapDuration;
        b.actionTimer = b.leapDuration;
        run.perfectVaultCount += 1;
        emitAudio(run, 'leap_launch');
        emitAudio(run, 'perfect_vault');
        awardCounterStreak(run, SKULL_COST, 900);
        damagePacingBoss(run, 1, 'LEAP COUNTER!! +1 SKULL', '#fb923c');
      } else {
        b.action = 'harpoon';
        b.actionDuration = 0.3;
        b.actionTimer = 0.3;
        run.shieldRipCount += 1;
        emitAudio(run, 'shield_rip');
        run.vfx.push({
          id: run.nextId++,
          kind: 'harpoon_chain',
          pos: { ...b.pos },
          targetPos: { ...run.boss.pos },
          color: '#38bdf8',
          age: 0,
          duration: 0.32,
        });
        awardCounterStreak(run, SKULL_COST, 900);
        damagePacingBoss(run, 1, 'ARMOR RIPPED!! +1 SKULL', '#38bdf8');
      }
      return true;
    }
  }

  // 2. Check active Set-Piece Strike-Zone window!
  for (const sp of run.setPieces) {
    if (sp.resolved || sp.hitPlayer) continue;
    const w = getSetPieceWindow(sp, b);
    const matchesButton =
      sp.kind === 'rampage_altar'
        ? button === 'choppa' || button === 'leap'
        : sp.requiredButton === button;
    if (matchesButton && w.ahead >= w.minAhead && w.ahead <= w.maxAhead) {
      resolveSetPieceSuccess(run, sp, false);
      return true;
    }
  }

  // 3. WHIFF! (Pressed too early or wrong counter button -> 0.85s anti-spam lockout!)
  b.whiffTimer = WHIFF_LOCKOUT;
  b.action = 'whiff';
  b.actionDuration = 0.32;
  b.actionTimer = 0.32;
  run.whiffCount += 1;
  emitAudio(run, 'whiff');
  run.vfx.push({
    id: run.nextId++,
    kind: 'float_text',
    pos: { x: HIGHWAY_X, y: b.pos.y - 1.2 },
    text: 'WHIFF!!',
    color: '#94a3b8',
    age: 0,
    duration: 0.65,
  });
  return false;
}

// =============================================================================
// Main Fixed-Timestep Auto-Runner Simulation Loop
// =============================================================================

export function stepChoppah(run: ChoppahRunState, dt: number): void {
  if (run.phase !== 'playing') return;
  const rawDt = Math.min(0.08, Math.max(0, dt));

  run.shakeIntensity = Math.max(0, run.shakeIntensity - 34 * rawDt);
  run.rankFlashTimer = Math.max(0, run.rankFlashTimer - rawDt);
  run.parryFlashTimer = Math.max(0, run.parryFlashTimer - rawDt);
  if (run.warGodTimer > 0) run.warGodTimer = Math.max(0, run.warGodTimer - rawDt);

  if (run.hitStopTimer > 0) {
    run.hitStopTimer = Math.max(0, run.hitStopTimer - rawDt);
    return;
  }

  run.elapsed += rawDt;
  const b = run.berserker;
  const isGod = b.godBerserkTimer > 0;

  if (b.godBerserkTimer > 0) b.godBerserkTimer = Math.max(0, b.godBerserkTimer - rawDt);
  if (b.whiffTimer > 0) b.whiffTimer = Math.max(0, b.whiffTimer - rawDt);
  if (b.stumbleTimer > 0) b.stumbleTimer = Math.max(0, b.stumbleTimer - rawDt);
  if (b.armorCrackTimer > 0) b.armorCrackTimer = Math.max(0, b.armorCrackTimer - rawDt);
  if (b.actionTimer > 0) {
    b.actionTimer = Math.max(0, b.actionTimer - rawDt);
    if (b.actionTimer === 0 && b.leapTimer <= 0) b.action = 'run';
  }

  // Gentle Frenzy decay when not in God-Berserk
  if (!isGod) {
    run.frenzyScore = Math.max(0, run.frenzyScore - 16 * rawDt);
    run.frenzyRank = computeFrenzyRank(run.frenzyScore);
  }

  // 1. Auto-Charge Forward Straight North (Zero Steering!)
  const prevY = b.pos.y;
  if (b.leapTimer > 0) {
    b.leapTimer = Math.max(0, b.leapTimer - rawDt);
    const frac = 1 - b.leapTimer / Math.max(0.01, b.leapDuration);
    b.pos.y = b.leapStartY + (b.leapEndY - b.leapStartY) * frac;
    b.z = Math.sin(frac * Math.PI) * 4.2;
    if (run.afterimages.length < 20) {
      run.afterimages.push({
        id: run.nextId++,
        x: b.pos.x,
        y: b.pos.y,
        z: b.z,
        action: 'leap_up',
        color: isGod ? '#4ade80' : '#fb923c',
        age: 0,
        life: 0.2,
      });
    }
    if (b.leapTimer === 0) {
      b.z = 0;
      b.action = 'leap_slam';
      b.actionDuration = 0.2;
      b.actionTimer = 0.2;
      emitAudio(run, 'leap_slam');
    }
  } else {
    const speedMult = isGod ? 1.42 : b.stumbleTimer > 0 ? 0.48 : 1.0;
    const step = b.runSpeed * speedMult * rawDt;
    b.pos.y -= step;
    b.walkCycleDist += step;
    b.z = 0;
  }
  run.distanceMeters += Math.max(0, prevY - b.pos.y);

  // Flame trail during God-Berserk or high Frenzy
  if (isGod && nextRand(run) < 0.7) {
    spawnParticle(run, {
      kind: 'flame_trail',
      x: b.pos.x + (nextRand(run) - 0.5) * 0.8,
      y: b.pos.y + 0.5,
      z: 0.2,
      vx: (nextRand(run) - 0.5) * 1.5,
      vy: 2.5,
      vz: 2.2,
      color: '#4ade80',
      size: 3.6,
      life: 0.28,
      additive: true,
    });
  }

  // 2. Step Choreographed Set-Pieces (Moving Pink Orbs / Laser Bars, God-Berserk Auto-Smash, & Missed Hits)
  let nextPromptColor: CounterColor | null = null;
  let nextPromptBtn: 'choppa' | 'leap' | 'harpoon' | null = null;
  let nextPromptSweet = false;
  let closestPromptDist = Infinity;

  for (const sp of run.setPieces) {
    const aheadCenter = b.pos.y - sp.y;

    // Reflected Pink Mega-Orb flies straight back into its Siege Walker shooter!
    if (sp.reflected && !sp.reflectedHit) {
      sp.threatY -= 26 * rawDt;
      if (sp.threatY <= sp.y - 1.0) {
        sp.reflectedHit = true;
        for (const v of sp.visuals) {
          v.alive = false;
          if (v.kind === 'walker' || v.kind === 'trooper') {
            spawnDeathSpectacle(
              run,
              { x: HIGHWAY_X + v.ox, y: sp.y + v.oy },
              v.kind,
              'electrocuted',
            );
          }
        }
        pushDecal(run, 'carbon_outline', HIGHWAY_X, sp.y - 1.4, 2.0);
        run.vfx.push({
          id: run.nextId++,
          kind: 'volatile_skull',
          pos: { x: HIGHWAY_X, y: sp.y - 1.4 },
          radius: 3.8,
          color: '#f472b6',
          age: 0,
          duration: 0.5,
        });
      }
      continue;
    }

    if (sp.resolved || sp.hitPlayer) continue;

    // Launch moving Pink Orb / Laser Bar cleanly when ~14 tiles ahead so timing is super readable!
    if (!sp.launched && aheadCenter <= 14.5) {
      sp.launched = true;
      sp.threatY = sp.y + (sp.kind === 'pink_rocket' ? 0.5 : 0);
      if (sp.kind === 'pink_rocket') emitAudio(run, 'boss_telegraph');
    }
    if (sp.launched && sp.threatSpeed > 0) {
      sp.threatY += sp.threatSpeed * rawDt;
    }

    const w = getSetPieceWindow(sp, b);

    // WAAAGH!! GOD-BERSERK automatically smashes through every set-piece on approach!
    if (isGod && w.ahead <= 3.6 && w.ahead >= -1.0) {
      resolveSetPieceSuccess(run, sp, true);
      continue;
    }

    // Track upcoming Strike-Zone UI highlight
    if (w.ahead > -0.35 && w.ahead < 11.5 && w.ahead < closestPromptDist) {
      closestPromptDist = w.ahead;
      nextPromptColor = sp.color;
      nextPromptBtn = sp.requiredButton;
      nextPromptSweet = w.ahead >= w.minAhead && w.ahead <= w.maxAhead;
    }

    // Missed Counter! Threat crossed past our Berserker -> Clean, fair +1 HIT TAKEN!
    const missThreshold = sp.kind === 'flame_bunker' ? 0.45 : -0.35;
    if (w.ahead < missThreshold) {
      sp.hitPlayer = true;
      if (sp.kind !== 'rampage_altar') {
        const msg =
          sp.kind === 'pink_rocket'
            ? 'MISSED PARRY!'
            : sp.kind === 'lava_laser' || sp.kind === 'flame_bunker'
              ? 'MISSED LEAP!'
              : sp.kind === 'cyan_bunker'
                ? 'BLOCKED BY CYAN!'
                : 'MISSED CHOPPA!';
        inflictMistimedHit(run, msg);
      }
    }
  }

  // Prune far-behind set-pieces so Endless Mode uses O(1) memory!
  run.setPieces = run.setPieces.filter((sp) => b.pos.y - sp.y > -24);

  // 3. Trigger & Step Pacing Mega-Boss Showdown!
  if (!run.boss && !run.bossDefeated && b.pos.y <= run.bossTriggerY) {
    const meta = CHOPPAH_STAGES[run.stageIndex] ?? CHOPPAH_STAGES[0];
    const bossSpec = run.isEndless
      ? (BOSS_CYCLE[run.bossesSlain % BOSS_CYCLE.length] ?? BOSS_CYCLE[0])
      : { kind: meta?.bossKind ?? 'boss_walker', name: meta?.bossName ?? 'IRON DREAD-WALKER' };
    const bossHp = 5 + Math.min(3, run.stageIndex + run.bossesSlain);
    run.boss = {
      id: run.nextId++,
      kind: bossSpec?.kind ?? 'boss_walker',
      name: bossSpec?.name ?? 'IRON DREAD-WALKER',
      pos: { x: HIGHWAY_X, y: b.pos.y - 8.0 },
      hp: bossHp,
      maxHp: bossHp,
      hitFlash: 0,
      cycleIndex: 0,
      phase: 'pacing',
      timer: 1.2,
      attackKind: 'pink_orb',
      attackThreatY: b.pos.y - 8.0,
      attackCountered: false,
      attackReflected: false,
      godSmashCd: 0,
    };
    emitAudio(run, 'boss_roar');
    run.warGodLine = `${run.boss.name} SHOWDOWN!! COUNTER EVERY ATTACK FOR 0-HIT GLORY!!`;
    run.warGodTimer = 4.5;
  }

  if (run.boss) {
    const boss = run.boss;
    // Boss paces straight ahead of your charge down the endless extraction highway!
    boss.pos.x = HIGHWAY_X;
    boss.pos.y = b.pos.y - 7.8;
    if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - rawDt);

    // God-Berserk automatically batters the Pacing Boss every 1.15s!
    if (isGod) {
      boss.godSmashCd -= rawDt;
      if (boss.godSmashCd <= 0) {
        boss.godSmashCd = 1.15;
        boss.attackCountered = true;
        damagePacingBoss(run, 1, 'GOD-BERSERK SMASH!!', '#4ade80');
      }
    }

    if (run.boss) {
      boss.timer -= rawDt;
      if (boss.phase === 'staggered') {
        if (boss.timer <= 0) {
          boss.phase = 'pacing';
          boss.timer = 0.9;
        }
      } else if (boss.phase === 'pacing') {
        if (boss.timer <= 0) {
          const order: readonly BossAttackKind[] = ['pink_orb', 'orange_wave', 'cyan_lock'];
          boss.attackKind = order[boss.cycleIndex % order.length] ?? 'pink_orb';
          boss.cycleIndex += 1;
          boss.attackCountered = false;
          boss.attackReflected = false;
          boss.phase = 'windup';
          boss.timer = 1.15; // Big, slow, super-readable Cuphead wind-up!
          boss.attackThreatY = boss.pos.y + 1.2;
          emitAudio(run, 'boss_telegraph');
        }
      } else if (boss.phase === 'windup') {
        boss.attackThreatY = boss.pos.y + 1.2;
        if (boss.timer <= 0) {
          boss.phase = 'active';
          boss.timer = boss.attackKind === 'cyan_lock' ? 1.25 : 2.2;
        }
      } else if (boss.phase === 'active') {
        if (boss.attackKind === 'pink_orb' || boss.attackKind === 'orange_wave') {
          if (!boss.attackCountered) {
            boss.attackThreatY += (boss.attackKind === 'pink_orb' ? 4.8 : 4.2) * rawDt;
            const ahead = b.pos.y - boss.attackThreatY;
            if (ahead < -0.4) {
              boss.attackCountered = true;
              inflictMistimedHit(
                run,
                boss.attackKind === 'pink_orb' ? 'MISSED BOSS PARRY!' : 'MISSED BOSS LEAP!',
              );
              boss.phase = 'pacing';
              boss.timer = 1.05;
            }
          } else {
            boss.phase = 'pacing';
            boss.timer = 0.9;
          }
        } else {
          // cyan_lock: Must Harpoon-Rip before the 1.25s Cyan Mega-Cannon fires!
          if (boss.timer <= 0) {
            if (!boss.attackCountered) {
              inflictMistimedHit(run, 'MISSED CYAN HARPOON!');
            }
            boss.phase = 'pacing';
            boss.timer = 1.05;
          }
        }
      }

      // Update Strike-Zone UI highlight for Boss Attacks!
      const bw = getBossCounterWindow(boss, b);
      if (bw) {
        nextPromptColor = bw.color;
        nextPromptBtn = bw.button;
        nextPromptSweet = bw.inSweetSpot;
      } else if (boss.phase === 'windup') {
        nextPromptColor =
          boss.attackKind === 'pink_orb'
            ? 'pink'
            : boss.attackKind === 'orange_wave'
              ? 'orange'
              : 'cyan';
        nextPromptBtn =
          boss.attackKind === 'pink_orb'
            ? 'choppa'
            : boss.attackKind === 'orange_wave'
              ? 'leap'
              : 'harpoon';
        nextPromptSweet = false;
      }
    }
  }

  run.activePromptColor = nextPromptColor;
  run.activePromptButton = nextPromptBtn;
  run.activePromptInSweetSpot = nextPromptSweet;

  // 4. Age Death Anims, Particles, VFX & Afterimages
  for (let i = run.deathAnims.length - 1; i >= 0; i--) {
    const da = run.deathAnims[i];
    if (!da) continue;
    da.age += rawDt;
    da.pos.x += da.vel.x * rawDt;
    da.pos.y += da.vel.y * rawDt;
    da.vel.x *= Math.exp(-6 * rawDt);
    da.vel.y *= Math.exp(-6 * rawDt);
    if (!da.stampedDecal && da.age >= da.duration * 0.72) {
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
      pushDecal(run, decalKind, da.pos.x, da.pos.y, 1.0);
    }
    if (da.age >= da.duration) run.deathAnims.splice(i, 1);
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

  // 5. Stage Clear: Board the Drop-Choppah Extraction Gunship!
  if (run.dropChoppahY !== null && b.pos.y <= run.dropChoppahY + 1.4) {
    run.phase = 'stage_clear';
    const noHitBonus = run.hitsTaken === 0 ? 5000 : Math.max(0, 2000 - run.hitsTaken * 500);
    run.score += noHitBonus + run.bestStreak * 200;
    run.finalRank = computeFinalStageRank(run);
    emitAudio(run, 'stage_clear');
  }
}

export function computeFinalStageRank(run: ChoppahRunState): FrenzyRank {
  if (run.hitsTaken === 0 && run.perfectCounters >= 8) return 'WAAAGH';
  if (run.hitsTaken <= 1) return 'SS';
  if (run.hitsTaken <= 2) return 'S';
  if (run.hitsTaken <= 4) return 'A';
  if (run.hitsTaken <= 6) return 'B';
  return 'C';
}
