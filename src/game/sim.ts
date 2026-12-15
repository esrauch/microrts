/**
 * Pure headless side-view simulation engine for BREACH BOYZ.
 * Zero Canvas, DOM, or Web Audio dependencies; every loop is strictly bounded.
 */
import { createRng } from './rng';
import {
  carveCircle,
  carveHorizontalJet,
  createTerrainGrid,
  getCell,
  isHazard,
  isSolid,
  pourRubblePile,
  shatterGlassCircle,
  stampTerrainShapes,
} from './terrain_grid';
import {
  MAT_AIR,
  MAT_GLASS,
  MAT_LAVA,
  type AudioEvent,
  type Contraption,
  type EnemyEntity,
  type EnemyKind,
  type GameState,
  type OrcEntity,
  type Projectile,
  type StageSpec,
  type ToyId,
  type VfxEvent,
  type VfxKind,
} from './types';

export const GRAVITY = 340;
export const WALK_SPEED = 38;
export const SQUIG_SPEED = 78;
export const BURNA_SPEED = 34;
export const MAX_STEP_UP = 10;
export const FALL_SPLAT_HEIGHT = 140;
export const ROKKIT_FUEL = 1.25;
export const ROKKIT_SPEED = 205;
export const ROKKIT_GRAVITY = 210;
export const ROKKIT_GUST_ACCEL = 380;
export const BAZOOKA_SPEED = 250;
export const BAZOOKA_GRAVITY = 145;
export const BAZOOKA_BLAST_R = 26;
export const BAZOOKA_SHOCKWAVE_R = 52;
export const SQUIG_FUSE = 3.4;
export const SQUIG_BLAST_R = 34;
export const BURNA_DURATION = 2.2;
export const JUNK_DROP_SPEED = 340;
export const JUNK_GRAINS = 950;
export const PURPLE_RADIUS = 52;
export const PURPLE_DURATION = 7.0;
export const SNAP_RADIUS = 56;

const VICTORY_QUIPS: readonly string[] = [
  'GNARLY BREACH, BOYZ!! GOOD VIBRATIONS, ZERO BUNKER LEFT!!',
  "SURFIN' DA SHRAPNEL!! WOULDN'T IT BE NICE TO BLOW UP ANUVVA ONE?!",
  'TOTAL HANG-TEN KRUMPIN!! DA DIRECTORATE JUST CAUGHT A WIPEOUT!!',
  'WAAAGH-ABUNGA!! DAT REACTOR WENT UP FASTER THAN A LITTLE DEUCE BUGGY!!',
];

const DEFEAT_QUIPS: readonly string[] = [
  "TOTAL WIPEOUT!! WOULDN'T IT BE NICE IF YA DIDN'T DIVE INTO DA LAVA TUBE?!",
  'BAD VIBRATIONS!! ALL DA BOYZ GOT TURNED TO SCRAP-SOUP — DROP MORE!!',
  "WIPEOUT ON DA REEF!! GIVE 'EM MORE ROKKITS NEXT TIME, WAR-GOD!!",
];

function enemyDefaults(kind: EnemyKind): { w: number; h: number; hp: number } {
  switch (kind) {
    case 'trooper':
      return { w: 14, h: 22, hp: 32 };
    case 'warden':
      return { w: 18, h: 26, hp: 75 };
    case 'laser_turret':
      return { w: 22, h: 22, hp: 48 };
    case 'bunker':
      return { w: 34, h: 28, hp: 110 };
    case 'siege_walker':
      return { w: 32, h: 40, hp: 175 };
    case 'reactor_core':
      return { w: 36, h: 46, hp: 115 };
    case 'power_switch':
      return { w: 16, h: 18, hp: 32 };
    case 'void_nest':
      return { w: 30, h: 28, hp: 105 };
    case 'void_brood':
      return { w: 16, h: 18, hp: 28 };
    case 'void_maw':
      return { w: 58, h: 64, hp: 560 };
  }
}

function nextRand(state: GameState): number {
  const rng = createRng(state.rngState);
  const val = rng.next();
  state.rngState = rng.state();
  return val;
}

export function pushAudio(state: GameState, ev: AudioEvent): void {
  if (state.audioQueue.length < 32) {
    state.audioQueue.push(ev);
  }
}

export function pushVfx(
  state: GameState,
  kind: VfxKind,
  x: number,
  y: number,
  duration: number,
  opts?: {
    vx?: number | undefined;
    vy?: number | undefined;
    dir?: 1 | -1 | undefined;
    radius?: number | undefined;
    text?: string | undefined;
    color?: string | undefined;
  },
): void {
  if (state.vfx.length >= 160) {
    state.vfx.shift();
  }
  const ev: VfxEvent = {
    id: state.nextEntityId++,
    kind,
    x,
    y,
    age: 0,
    duration,
    vx: opts?.vx,
    vy: opts?.vy,
    dir: opts?.dir,
    radius: opts?.radius,
    text: opts?.text,
    color: opts?.color,
  };
  state.vfx.push(ev);
}

export function createStageState(stage: StageSpec): GameState {
  const terrain = createTerrainGrid(stage.width, stage.height);
  stampTerrainShapes(terrain, stage.terrain);

  let nextId = 1;
  const enemies: EnemyEntity[] = stage.enemies.map((sp) => {
    const def = enemyDefaults(sp.kind);
    const maxHp = sp.hp ?? def.hp;
    return {
      id: nextId++,
      kind: sp.kind,
      x: sp.x,
      y: sp.y,
      width: def.w,
      height: def.h,
      dir: sp.dir ?? -1,
      hp: maxHp,
      maxHp,
      alive: true,
      fireCooldown: sp.kind === 'void_maw' ? 2.4 : 0.8 + (nextId % 5) * 0.25,
      attackAnim: 0,
      hitFlash: 0,
      animTime: (nextId % 7) * 0.3,
      linkId: sp.linkId,
      patrolMinX: sp.patrolMinX,
      patrolMaxX: sp.patrolMaxX,
      bossPhase: sp.kind === 'void_maw' ? 1 : undefined,
      bossTelegraph: sp.kind === 'void_maw' ? 0 : undefined,
      bossAction: sp.kind === 'void_maw' ? 'idle' : undefined,
    };
  });

  const contraptions: Contraption[] = stage.contraptions.map((sp) => ({
    id: nextId++,
    kind: sp.kind,
    x: sp.x,
    y: sp.y,
    width:
      sp.width ??
      (sp.kind === 'laser_gate'
        ? 10
        : sp.kind === 'klona_vat'
          ? 28
          : sp.kind === 'tellyporta'
            ? 24
            : sp.kind === 'jump_pad'
              ? 26
              : sp.kind === 'stalactite'
                ? 22
                : 20),
    height:
      sp.height ??
      (sp.kind === 'laser_gate'
        ? 56
        : sp.kind === 'klona_vat'
          ? 38
          : sp.kind === 'tellyporta'
            ? 36
            : sp.kind === 'jump_pad'
              ? 10
              : sp.kind === 'stalactite'
                ? 26
                : 20),
    active: true,
    linkId: sp.linkId,
    vx: sp.vx,
    vy: sp.vy,
    dir: sp.dir,
    rewardToy: sp.rewardToy,
    rewardCount: sp.rewardCount,
    pulseTimer: 0,
    falling: sp.kind === 'stalactite' ? false : undefined,
    fallVy: sp.kind === 'stalactite' ? 0 : undefined,
  }));

  const cratesTotal = contraptions.filter((c) => c.kind === 'loot_crate').length;

  const state: GameState = {
    stage,
    terrain,
    phase: 'playing',
    time: 0,
    spawnTimer: 0.25, // first Boy charges out almost immediately!
    orcsRemainingInPod: stage.totalOrcs,
    orcsSpawned: 0,
    orcsLost: 0,
    orcsCloned: 0,
    enemiesKilled: 0,
    cratesCollected: 0,
    cratesTotal,
    toys: { ...stage.toys },
    orcs: [],
    enemies,
    contraptions,
    projectiles: [],
    fallingJunk: [],
    vfx: [],
    audioQueue: [],
    nextEntityId: nextId,
    rngState: (stage.id * 2654435761) >>> 0 || 0x12345678,
    bannerText: stage.wargodTip,
    bannerTimer: 4.5,
    screenShake: 0,
    result: null,
  };

  return state;
}

/** Orcs that just bounce between walls never die, so every stage has a time limit. */
export const DEFAULT_TIME_LIMIT_PAR_MUL = 2.5;

export function getTimeLimitSec(stage: StageSpec): number {
  return stage.timeLimitSec ?? Math.round(stage.parTimeSec * DEFAULT_TIME_LIMIT_PAR_MUL);
}

export function isObjectiveEnemy(enemy: EnemyEntity): boolean {
  return enemy.kind === 'reactor_core' || enemy.kind === 'void_maw';
}

export function getObjectiveHpRatio(state: GameState): {
  hp: number;
  maxHp: number;
  ratio: number;
} {
  let hp = 0;
  let maxHp = 0;
  for (const e of state.enemies) {
    if (isObjectiveEnemy(e)) {
      maxHp += e.maxHp;
      if (e.alive) hp += Math.max(0, e.hp);
    }
  }
  return { hp, maxHp, ratio: maxHp > 0 ? hp / maxHp : 0 };
}

export function getLivingOrcCount(state: GameState): number {
  let count = 0;
  for (const o of state.orcs) {
    if (o.alive) count += 1;
  }
  return count;
}

export function getSurvivorCount(state: GameState): number {
  return state.orcsRemainingInPod + getLivingOrcCount(state);
}

/**
 * Finds the nearest living Orc within `maxRadius` (36px generous mobile thumb snap!).
 * Optionally prefers Orcs matching a predicate (e.g. active squig or non-rokkit).
 */
export function findNearestOrc(
  state: GameState,
  wx: number,
  wy: number,
  maxRadius = SNAP_RADIUS,
  predicate?: (orc: OrcEntity) => boolean,
): OrcEntity | null {
  let best: OrcEntity | null = null;
  let bestDist = maxRadius;
  for (const orc of state.orcs) {
    if (!orc.alive) continue;
    if (predicate && !predicate(orc)) continue;
    const cx = orc.x;
    const cy = orc.y - 10;
    const d = Math.hypot(wx - cx, wy - cy);
    if (d <= bestDist) {
      bestDist = d;
      best = orc;
    }
  }
  return best;
}

export function findBestBazookaOrc(state: GameState, aimX: number, aimY: number): OrcEntity | null {
  let best: OrcEntity | null = null;
  let bestScore = Infinity;
  for (const orc of state.orcs) {
    if (!orc.alive) continue;
    const d = Math.hypot(aimX - orc.x, aimY - (orc.y - 12));
    // Prefer an Orc within comfortable firing range (~25..240px away)
    const penalty = d < 18 ? 140 : 0;
    const score = d + penalty;
    if (score < bestScore) {
      bestScore = score;
      best = orc;
    }
  }
  return best;
}

export function computeRokkitVelocity(
  orcX: number,
  orcY: number,
  aimX: number,
  aimY: number,
): { vx: number; vy: number } {
  const dx = aimX - orcX;
  const dy = aimY - (orcY - 10);
  const len = Math.hypot(dx, dy);
  if (len < 8) {
    // Quick tap: heroic forward-up ballistic hop!
    return { vx: ROKKIT_SPEED * 0.68, vy: -ROKKIT_SPEED * 0.78 };
  }
  // Drag distance scales power cleanly so short drags hop ledges & long drags cross chasms
  const power = Math.max(0.62, Math.min(1.22, len / 82));
  let vx = (dx / len) * ROKKIT_SPEED * power;
  let vy = (dy / len) * ROKKIT_SPEED * power;
  // Always give a slight upward liftoff kick if aimed nearly horizontal so Orc never clips his own floor!
  if (vy > -45 && dy <= 28) {
    vy = Math.min(vy, -78);
  }
  if (Math.abs(vx) < 18 && Math.abs(dx) > 4) {
    vx = Math.sign(dx) * 32;
  }
  return { vx, vy };
}

export function computeBazookaVelocity(
  orcX: number,
  orcY: number,
  aimX: number,
  aimY: number,
): { vx: number; vy: number } {
  const dx = aimX - orcX;
  const dy = aimY - (orcY - 12);
  const len = Math.hypot(dx, dy);
  if (len < 6) {
    return { vx: BAZOOKA_SPEED * 0.85, vy: -BAZOOKA_SPEED * 0.45 };
  }
  // Slightly scale speed by drag length so short drags lob and long drags laser-arc
  const power = Math.max(0.68, Math.min(1.15, len / 78));
  return {
    vx: (dx / len) * BAZOOKA_SPEED * power,
    vy: (dy / len) * BAZOOKA_SPEED * power,
  };
}

export function previewTrajectory(
  startX: number,
  startY: number,
  vx: number,
  vy: number,
  gravity: number,
  steps = 16,
  dtStep = 0.06,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  let x = startX;
  let y = startY;
  let cvy = vy;
  const bounded = Math.max(1, Math.min(40, steps));
  for (let i = 0; i < bounded; i++) {
    cvy += gravity * dtStep;
    x += vx * dtStep;
    y += cvy * dtStep;
    pts.push({ x, y });
  }
  return pts;
}

function spawnOrcFromPod(state: GameState): void {
  const pod = state.stage.dropPod;
  const orc: OrcEntity = {
    id: state.nextEntityId++,
    x: pod.x + pod.dir * 8,
    y: pod.y,
    vx: 0,
    vy: 0,
    dir: pod.dir,
    hp: 60,
    maxHp: 60,
    state: 'charging',
    fallStartY: pod.y,
    safeLanding: false,
    rokkitFuel: 0,
    rokkitMaxFuel: ROKKIT_FUEL,
    squigFuse: 0,
    burnaTimer: 0,
    purpleTimer: 0,
    attackTimer: 0,
    attackCooldown: 0,
    animTime: nextRand(state) * 2,
    alive: true,
    contraptionCd: {},
  };
  state.orcs.push(orc);
  state.orcsRemainingInPod -= 1;
  state.orcsSpawned += 1;
}

function killOrc(
  state: GameState,
  orc: OrcEntity,
  reason: 'splat' | 'lava' | 'laser' | 'combat',
): void {
  if (!orc.alive) return;
  orc.alive = false;
  state.orcsLost += 1;
  pushVfx(state, 'blood_splat', orc.x, orc.y - 8, 0.55);
  if (reason === 'lava') {
    pushVfx(state, 'flame_puff', orc.x, orc.y - 6, 0.45);
    pushVfx(state, 'floating_text', orc.x, orc.y - 16, 0.9, {
      vy: -22,
      text: 'SIZZLE!',
      color: '#ff9640',
    });
  } else if (reason === 'splat') {
    pushVfx(state, 'floating_text', orc.x, orc.y - 16, 0.9, {
      vy: -20,
      text: 'SPLAT!',
      color: '#ff5c5c',
    });
  } else if (reason === 'laser') {
    pushVfx(state, 'muzzle_spark', orc.x, orc.y - 10, 0.35);
    pushVfx(state, 'floating_text', orc.x, orc.y - 16, 0.9, {
      vy: -24,
      text: 'ZAPPED!',
      color: '#63f0ff',
    });
  }
  pushAudio(state, 'splat');
}

export function damageEnemy(
  state: GameState,
  enemy: EnemyEntity,
  amount: number,
  source: 'choppa' | 'explosion' | 'burna' | 'junk' | 'stalactite',
): void {
  if (!enemy.alive) return;
  // The Void-Maw's hide shrugs off plain choppa swings: it has to be crushed or blown up.
  if (enemy.kind === 'void_maw' && source === 'choppa') {
    enemy.hitFlash = 0.08;
    return;
  }
  enemy.hp -= amount;
  enemy.hitFlash = 0.16;
  pushVfx(state, 'muzzle_spark', enemy.x, enemy.y - enemy.height * 0.5, 0.25);

  if (enemy.hp <= 0) {
    enemy.alive = false;
    state.enemiesKilled += 1;
    const isBig =
      enemy.kind === 'reactor_core' ||
      enemy.kind === 'siege_walker' ||
      enemy.kind === 'bunker' ||
      enemy.kind === 'void_maw';
    pushVfx(
      state,
      isBig ? 'explosion_big' : 'explosion_small',
      enemy.x,
      enemy.y - enemy.height * 0.45,
      0.65,
    );
    if (enemy.kind === 'reactor_core' || enemy.kind === 'void_maw') {
      pushVfx(state, 'nuke_ring', enemy.x, enemy.y - enemy.height * 0.5, 0.85, { radius: 64 });
      state.screenShake = Math.max(state.screenShake, 0.6);
      pushAudio(state, 'explosion_big');
      pushVfx(state, 'floating_text', enemy.x, enemy.y - enemy.height - 8, 1.3, {
        vy: -22,
        text: enemy.kind === 'void_maw' ? 'LEVIATHAN KRUMPED!!' : 'CORE BREACHED!!',
        color: '#ffe066',
      });
    } else {
      pushAudio(state, isBig ? 'explosion_big' : 'explosion_small');
    }

    // Power Switch disables all linked Laser Gates!
    if (enemy.kind === 'power_switch' && enemy.linkId) {
      let disabled = 0;
      for (const c of state.contraptions) {
        if (c.kind === 'laser_gate' && c.linkId === enemy.linkId && c.active) {
          c.active = false;
          disabled += 1;
          pushVfx(state, 'explosion_small', c.x, c.y - c.height * 0.5, 0.5);
        }
      }
      if (disabled > 0) {
        state.bannerText = 'LASER GATE SMASHED!! CHARGE ON IN, BOYZ!!';
        state.bannerTimer = 2.8;
        pushAudio(state, 'waaagh');
      }
    }

    if (source === 'junk' || source === 'stalactite') {
      pushVfx(state, 'floating_text', enemy.x, enemy.y - enemy.height - 6, 1.0, {
        vy: -24,
        text: source === 'stalactite' ? 'CRUSHED!!' : 'SQUISHED!!',
        color: '#ffd166',
      });
    }
  }
}

function triggerStalactitesNear(state: GameState, cx: number, cy: number, radius: number): void {
  for (const c of state.contraptions) {
    if (c.kind !== 'stalactite' || !c.active || c.falling) continue;
    const d = Math.hypot(c.x - cx, c.y + c.height * 0.4 - cy);
    if (d <= radius + 22) {
      c.falling = true;
      c.fallVy = 30;
      pushVfx(state, 'floating_text', c.x, c.y + 8, 0.9, {
        vy: -16,
        text: 'TIMBER!!',
        color: '#ffe066',
      });
    }
  }
}

export function explodeAt(
  state: GameState,
  cx: number,
  cy: number,
  radius: number,
  power: 1 | 2,
  damage: number,
  shockwave: boolean,
  sourceOrcId?: number,
): void {
  const seed = (Math.floor(state.time * 100) + Math.floor(cx * 7) + Math.floor(cy * 13)) | 0;
  carveCircle(state.terrain, cx, cy, radius, power, seed);
  triggerStalactitesNear(state, cx, cy, radius);

  const big = radius >= 22;
  pushVfx(state, big ? 'explosion_big' : 'explosion_small', cx, cy, big ? 0.6 : 0.42, { radius });
  if (shockwave) {
    pushVfx(state, 'shockwave_ring', cx, cy, 0.48, { radius: BAZOOKA_SHOCKWAVE_R });
  }
  pushAudio(state, big ? 'explosion_big' : 'explosion_small');
  state.screenShake = Math.max(state.screenShake, big ? 0.32 : 0.16);

  // Damage enemies in blast radius
  for (const enemy of state.enemies) {
    if (!enemy.alive) continue;
    const ex = enemy.x;
    const ey = enemy.y - enemy.height * 0.5;
    const d = Math.hypot(ex - cx, ey - cy);
    const hitR = radius + Math.max(enemy.width, enemy.height) * 0.45;
    if (d <= hitR) {
      const falloff = Math.max(0.45, 1 - (d / Math.max(1, hitR)) * 0.55);
      damageEnemy(state, enemy, Math.round(damage * falloff), 'explosion');
    }
  }

  // Shockwave rocket-jumps nearby Boyz!
  if (shockwave) {
    let bounced = 0;
    for (const orc of state.orcs) {
      if (!orc.alive || orc.id === sourceOrcId) continue;
      const dx = orc.x - cx;
      const dy = orc.y - 10 - cy;
      const d = Math.hypot(dx, dy);
      if (d <= BAZOOKA_SHOCKWAVE_R) {
        const nx = d < 3 ? orc.dir * 0.45 : dx / d;
        const factor = Math.max(0.55, 1 - d / (BAZOOKA_SHOCKWAVE_R * 1.25));
        orc.vx = nx * 138 * factor;
        orc.vy = -172 * factor;
        orc.y = Math.max(12, orc.y - 3);
        orc.state = 'knockback';
        orc.fallStartY = orc.y;
        orc.safeLanding = true;
        if (Math.abs(orc.vx) > 8) orc.dir = orc.vx >= 0 ? 1 : -1;
        bounced += 1;
      }
    }
    if (bounced > 0) {
      pushVfx(state, 'floating_text', cx, cy - 18, 0.9, {
        vy: -24,
        text: 'SURFIN SHOCKWAVE!!',
        color: '#ffe066',
      });
    }
  }
}

// ---------------------------------------------------------------------------
// THE 6 EXPLOSIVE WAR-GOD TOYS
// ---------------------------------------------------------------------------

/** Toy 1: Swipe-to-Rokkit */
export function launchRokkit(state: GameState, orcId: number, aimX: number, aimY: number): boolean {
  if (state.phase !== 'playing') return false;
  if (state.toys.rokkit <= 0) {
    pushAudio(state, 'error');
    return false;
  }
  const orc = state.orcs.find((o) => o.id === orcId && o.alive);
  if (!orc) return false;

  const { vx, vy } = computeRokkitVelocity(orc.x, orc.y, aimX, aimY);
  state.toys.rokkit -= 1;
  orc.state = 'rokkit';
  orc.vx = vx;
  orc.vy = vy;
  orc.dir = vx >= 0 ? 1 : -1;
  orc.rokkitFuel = ROKKIT_FUEL;
  orc.rokkitMaxFuel = ROKKIT_FUEL;
  orc.fallStartY = orc.y;
  orc.safeLanding = true;
  orc.y = Math.max(12, orc.y - 6);

  pushVfx(state, 'flame_puff', orc.x - orc.dir * 6, orc.y - 8, 0.35);
  pushVfx(state, 'floating_text', orc.x, orc.y - 20, 0.85, {
    vy: -20,
    text: 'WAAAGH-KET!!',
    color: '#ff9640',
  });
  pushAudio(state, 'rokkit_whoosh');
  return true;
}

/** Toy 1 mid-flight War-God Gust steering (L2 Fan + SuperLem). */
export function steerRokkitGust(
  state: GameState,
  orcId: number,
  targetX: number,
  targetY: number,
  dt: number,
): boolean {
  if (state.phase !== 'playing') return false;
  const orc = state.orcs.find((o) => o.id === orcId && o.alive && o.state === 'rokkit');
  if (!orc) return false;
  const dx = targetX - orc.x;
  const dy = targetY - (orc.y - 10);
  const len = Math.hypot(dx, dy);
  if (len < 4) return false;
  const desiredVx = (dx / len) * ROKKIT_SPEED;
  const desiredVy = (dy / len) * ROKKIT_SPEED;
  const blend = Math.min(1, (ROKKIT_GUST_ACCEL * dt) / ROKKIT_SPEED);
  orc.vx += (desiredVx - orc.vx) * blend;
  orc.vy += (desiredVy - orc.vy) * blend;
  const curLen = Math.hypot(orc.vx, orc.vy);
  if (curLen > 1) {
    orc.vx = (orc.vx / curLen) * ROKKIT_SPEED;
    orc.vy = (orc.vy / curLen) * ROKKIT_SPEED;
  }
  if (Math.abs(orc.vx) > 6) orc.dir = orc.vx >= 0 ? 1 : -1;
  return true;
}

/** Toy 2: Shockwave Bazooka / Lobba */
export function fireBazooka(state: GameState, orcId: number, aimX: number, aimY: number): boolean {
  if (state.phase !== 'playing') return false;
  if (state.toys.bazooka <= 0) {
    pushAudio(state, 'error');
    return false;
  }
  const orc = state.orcs.find((o) => o.id === orcId && o.alive);
  if (!orc) return false;

  const { vx, vy } = computeBazookaVelocity(orc.x, orc.y, aimX, aimY);
  state.toys.bazooka -= 1;
  orc.dir = vx >= 0 ? 1 : -1;
  const sx = orc.x + orc.dir * 8;
  const sy = orc.y - 13;
  const proj: Projectile = {
    id: state.nextEntityId++,
    kind: 'bazooka',
    fromPlayer: true,
    x: sx,
    y: sy,
    vx,
    vy,
    gravity: BAZOOKA_GRAVITY,
    damage: 95,
    blastRadius: BAZOOKA_BLAST_R,
    carvePower: 2,
    life: 3.4,
    alive: true,
  };
  state.projectiles.push(proj);
  pushVfx(state, 'muzzle_spark', sx, sy, 0.28);
  pushAudio(state, 'bazooka_fire');
  return true;
}

/** Toy 3: Red Squig-Bomber (activate on Orc, or detonate immediately if already squig_sprint!). */
export function activateSquigBomber(state: GameState, orcId: number): boolean {
  if (state.phase !== 'playing') return false;
  const orc = state.orcs.find((o) => o.id === orcId && o.alive);
  if (!orc) return false;

  // Tapping an active Squig-Bomber detonates him instantaneously mid-air!
  if (orc.state === 'squig_sprint') {
    return detonateSquig(state, orcId);
  }
  if (state.toys.squig <= 0) {
    pushAudio(state, 'error');
    return false;
  }
  state.toys.squig -= 1;
  orc.state = 'squig_sprint';
  orc.squigFuse = SQUIG_FUSE;
  orc.fallStartY = orc.y;
  pushVfx(state, 'floating_text', orc.x, orc.y - 20, 0.85, {
    vy: -22,
    text: 'RED GOEZ FASTA!!',
    color: '#ff4d4d',
  });
  pushAudio(state, 'squig_squeal');
  return true;
}

export function detonateSquig(state: GameState, orcId: number): boolean {
  const orc = state.orcs.find((o) => o.id === orcId && o.alive);
  if (!orc) return false;
  const bx = orc.x;
  const by = orc.y - 10;
  orc.alive = false;
  state.orcsLost += 1;
  explodeAt(state, bx, by, SQUIG_BLAST_R, 2, 130, true, orc.id);
  pushVfx(state, 'floating_text', bx, by - 16, 0.95, {
    vy: -26,
    text: 'SQUIG-BOOM!!',
    color: '#ff7043',
  });
  return true;
}

/** Toy 4: Overcharged Burna-Jet */
export function activateBurnaJet(state: GameState, orcId: number): boolean {
  if (state.phase !== 'playing') return false;
  if (state.toys.burna <= 0) {
    pushAudio(state, 'error');
    return false;
  }
  const orc = state.orcs.find((o) => o.id === orcId && o.alive);
  if (!orc) return false;

  state.toys.burna -= 1;
  orc.state = 'burna';
  orc.burnaTimer = BURNA_DURATION;
  pushVfx(state, 'flame_puff', orc.x + orc.dir * 12, orc.y - 11, 0.35);
  pushVfx(state, 'floating_text', orc.x, orc.y - 20, 0.85, {
    vy: -20,
    text: 'BURNA-TIME!!',
    color: '#ffb74d',
  });
  pushAudio(state, 'burna');
  return true;
}

/** Toy 5: Orbital Junk-Pour */
export function dropOrbitalJunk(state: GameState, targetX: number): boolean {
  if (state.phase !== 'playing') return false;
  if (state.toys.junk_pour <= 0) {
    pushAudio(state, 'error');
    return false;
  }
  const clampedX = Math.max(16, Math.min(state.terrain.width - 16, targetX));
  state.toys.junk_pour -= 1;
  state.fallingJunk.push({
    id: state.nextEntityId++,
    x: clampedX,
    y: 6,
    vy: JUNK_DROP_SPEED,
    grains: JUNK_GRAINS,
    alive: true,
  });
  pushVfx(state, 'floating_text', clampedX, 24, 0.85, {
    vy: 28,
    text: 'INCOMIN HOT-ROD!!',
    color: '#ffad42',
  });
  pushAudio(state, 'rokkit_whoosh');
  return true;
}

/** Toy 6: Purple Paint Splash */
export function splashPurplePaint(state: GameState, wx: number, wy: number): boolean {
  if (state.phase !== 'playing') return false;
  if (state.toys.purple <= 0) {
    pushAudio(state, 'error');
    return false;
  }
  state.toys.purple -= 1;
  let coated = 0;
  for (const orc of state.orcs) {
    if (!orc.alive) continue;
    const d = Math.hypot(orc.x - wx, orc.y - 10 - wy);
    if (d <= PURPLE_RADIUS) {
      orc.purpleTimer = PURPLE_DURATION;
      coated += 1;
    }
  }
  pushVfx(state, 'purple_splash', wx, wy, 0.65, { radius: PURPLE_RADIUS });
  pushVfx(state, 'floating_text', wx, wy - 14, 0.95, {
    vy: -20,
    text: coated > 0 ? `SNEAKY PURPLE ×${coated}!!` : 'SPLASH!!',
    color: '#d47cff',
  });
  pushAudio(state, 'purple_splat');
  return true;
}

/** Unified convenience helper for tapping a single toy target. */
export function applyTapToy(state: GameState, toy: ToyId, wx: number, wy: number): boolean {
  if (toy === 'junk_pour') return dropOrbitalJunk(state, wx);
  if (toy === 'purple') return splashPurplePaint(state, wx, wy);
  if (toy === 'squig') {
    const activeSquig = findNearestOrc(
      state,
      wx,
      wy,
      SNAP_RADIUS + 8,
      (o) => o.state === 'squig_sprint',
    );
    if (activeSquig) return detonateSquig(state, activeSquig.id);
    const orc = findNearestOrc(state, wx, wy, SNAP_RADIUS);
    return orc ? activateSquigBomber(state, orc.id) : false;
  }
  if (toy === 'burna') {
    const orc = findNearestOrc(state, wx, wy, SNAP_RADIUS);
    return orc ? activateBurnaJet(state, orc.id) : false;
  }
  return false;
}

// ---------------------------------------------------------------------------
// SIMULATION STEP
// ---------------------------------------------------------------------------

function stepOrcs(state: GameState, dt: number): void {
  const { terrain } = state;
  const newClones: OrcEntity[] = [];

  for (const orc of state.orcs) {
    if (!orc.alive) continue;
    orc.animTime += dt;
    if (orc.purpleTimer > 0) orc.purpleTimer = Math.max(0, orc.purpleTimer - dt);
    if (orc.attackTimer > 0) orc.attackTimer = Math.max(0, orc.attackTimer - dt);
    if (orc.attackCooldown > 0) orc.attackCooldown = Math.max(0, orc.attackCooldown - dt);

    for (const key of Object.keys(orc.contraptionCd)) {
      const id = Number(key);
      const rem = (orc.contraptionCd[id] ?? 0) - dt;
      orc.contraptionCd[id] = rem <= 0 ? 0 : rem;
    }

    // 1. Check Lava / Bottom-of-world hazard
    if (
      orc.y >= terrain.height - 2 ||
      isHazard(terrain, orc.x, orc.y) ||
      isHazard(terrain, orc.x, orc.y - 4)
    ) {
      killOrc(state, orc, 'lava');
      continue;
    }

    // 2. Check Contraption interactions
    let warpedOrDead = false;
    for (const c of state.contraptions) {
      if (!c.active) continue;
      if (c.kind === 'laser_gate') {
        if (orc.purpleTimer <= 0) {
          const inX = Math.abs(orc.x - c.x) <= c.width * 0.5 + 4;
          const inY = orc.y - 6 >= c.y - c.height && orc.y - 6 <= c.y;
          if (inX && inY) {
            killOrc(state, orc, 'laser');
            warpedOrDead = true;
            break;
          }
        }
        continue;
      }

      if (c.kind === 'one_way') {
        const allowed = c.dir ?? 1;
        const inX = Math.abs(orc.x - c.x) <= c.width * 0.5 + 4;
        const inY = orc.y - 6 >= c.y - c.height && orc.y - 6 <= c.y + 4;
        if (inX && inY && orc.dir !== allowed && orc.state !== 'rokkit') {
          orc.dir = allowed;
          orc.x = c.x + allowed * (c.width * 0.5 + 5);
        }
        continue;
      }

      if (c.kind === 'loot_crate') {
        const d = Math.hypot(orc.x - c.x, orc.y - 10 - (c.y - c.height * 0.5));
        if (d <= 20) {
          c.active = false;
          const rewardToy = c.rewardToy ?? 'rokkit';
          const rewardCount = c.rewardCount ?? 1;
          state.toys[rewardToy] += rewardCount;
          state.cratesCollected += 1;
          pushVfx(state, 'klona_pop', c.x, c.y - 10, 0.45);
          pushVfx(state, 'floating_text', c.x, c.y - 22, 1.1, {
            vy: -22,
            text: `+${rewardCount} ${rewardToy.toUpperCase()}!`,
            color: '#ffe066',
          });
          pushAudio(state, 'loot_pickup');
        }
        continue;
      }

      if (c.kind === 'jump_pad') {
        const cd = orc.contraptionCd[c.id] ?? 0;
        if (cd <= 0 && Math.abs(orc.x - c.x) <= c.width * 0.5 + 5 && Math.abs(orc.y - c.y) <= 12) {
          orc.contraptionCd[c.id] = 0.45;
          orc.vx = c.vx ?? orc.dir * 95;
          orc.vy = c.vy ?? -195;
          orc.y = Math.min(orc.y, c.y - 4);
          orc.state = 'knockback';
          orc.fallStartY = orc.y;
          orc.safeLanding = true;
          if (Math.abs(orc.vx) > 6) orc.dir = orc.vx >= 0 ? 1 : -1;
          c.pulseTimer = 0.35;
          pushVfx(state, 'shockwave_ring', c.x, c.y - 4, 0.3, { radius: 18 });
          pushAudio(state, 'jump_pad');
        }
        continue;
      }

      if (c.kind === 'klona_vat') {
        const cd = orc.contraptionCd[c.id] ?? 0;
        const inX = Math.abs(orc.x - c.x) <= c.width * 0.5 + 6;
        const inY = orc.y >= c.y - c.height && orc.y <= c.y + 6;
        if (cd <= 0 && inX && inY && state.orcs.length + newClones.length < 56) {
          orc.contraptionCd[c.id] = 3.0;
          const clone: OrcEntity = {
            ...orc,
            id: state.nextEntityId++,
            x: Math.max(8, Math.min(terrain.width - 8, orc.x + orc.dir * 8)),
            y: Math.max(12, orc.y - 2),
            contraptionCd: { ...orc.contraptionCd, [c.id]: 3.0 },
          };
          newClones.push(clone);
          state.orcsCloned += 1;
          c.pulseTimer = 0.5;
          pushVfx(state, 'klona_pop', c.x, c.y - c.height * 0.5, 0.5);
          pushVfx(state, 'floating_text', c.x, c.y - c.height - 6, 0.9, {
            vy: -22,
            text: 'KLONED!!',
            color: '#72ff8a',
          });
          pushAudio(state, 'klona_pop');
        }
        continue;
      }

      if (c.kind === 'tellyporta' && c.linkId) {
        const cd = orc.contraptionCd[c.id] ?? 0;
        const inX = Math.abs(orc.x - c.x) <= c.width * 0.5 + 4;
        const inY = orc.y - 8 >= c.y - c.height && orc.y - 8 <= c.y + 4;
        if (cd <= 0 && inX && inY) {
          const dest = state.contraptions.find(
            (other) =>
              other.kind === 'tellyporta' &&
              other.id !== c.id &&
              other.linkId === c.linkId &&
              other.active,
          );
          if (dest) {
            orc.contraptionCd[c.id] = 0.95;
            orc.contraptionCd[dest.id] = 0.95;
            orc.x = dest.x;
            orc.y = dest.y - 4;
            orc.fallStartY = orc.y;
            // Preserve velocity (or give exit portal's boost if walking through!)
            if (orc.state === 'charging' || orc.state === 'squig_sprint' || orc.state === 'burna') {
              if (dest.vx !== undefined || dest.vy !== undefined) {
                orc.vx = dest.vx ?? orc.dir * 80;
                orc.vy = dest.vy ?? -80;
                orc.state = 'knockback';
              }
            }
            c.pulseTimer = 0.45;
            dest.pulseTimer = 0.45;
            pushVfx(state, 'portal_flash', c.x, c.y - c.height * 0.5, 0.4);
            pushVfx(state, 'portal_flash', dest.x, dest.y - dest.height * 0.5, 0.4);
            pushAudio(state, 'portal_warp');
          }
        }
      }
    }
    if (warpedOrDead || !orc.alive) continue;

    // 3. State-specific movement & actions
    if (orc.state === 'rokkit') {
      orc.rokkitFuel -= dt;
      // Ballistic rocket arc: matches dotted previewTrajectory(ROKKIT_GRAVITY) cleanly!
      orc.vy = Math.min(280, orc.vy + ROKKIT_GRAVITY * dt);
      const nx = orc.x + orc.vx * dt;
      const ny = orc.y + orc.vy * dt;
      orc.safeLanding = true;

      // Exhaust puff trail
      if (Math.floor((orc.animTime + dt) * 18) !== Math.floor(orc.animTime * 18)) {
        pushVfx(state, 'flame_puff', orc.x - Math.sign(orc.vx || 1) * 5, orc.y - 8, 0.2);
      }

      // Check glass shatter along path
      if (
        getCell(terrain, nx, ny - 8) === MAT_GLASS ||
        getCell(terrain, nx, ny - 4) === MAT_GLASS
      ) {
        shatterGlassCircle(terrain, nx, ny - 8, 15);
        pushVfx(state, 'muzzle_spark', nx, ny - 8, 0.3);
      }

      // Enemy impact while rocketing!
      let hitEnemy: EnemyEntity | null = null;
      for (const e of state.enemies) {
        if (!e.alive) continue;
        if (
          Math.abs(nx - e.x) <= e.width * 0.5 + 8 &&
          ny - 8 >= e.y - e.height - 4 &&
          ny - 8 <= e.y + 4
        ) {
          hitEnemy = e;
          break;
        }
      }

      const liftoffGrace = orc.rokkitFuel > orc.rokkitMaxFuel - 0.14;
      const headSolid = isSolid(terrain, nx, ny - 10);
      const footSolid = !liftoffGrace && isSolid(terrain, nx, ny);

      // Gentle ceiling deflection instead of exploding in the sky!
      if (ny <= 12) {
        orc.y = 13;
        orc.vy = Math.max(25, Math.abs(orc.vy) * 0.35);
      }

      // Descending cleanly onto flat floor? Retro-thruster TOUCHDOWN alive & charging!
      if (!hitEnemy && orc.vy > 10 && footSolid && !headSolid) {
        orc.x = Math.max(8, Math.min(terrain.width - 8, nx));
        orc.y = Math.floor(ny);
        orc.state = 'charging';
        orc.vx = 0;
        orc.vy = 0;
        orc.rokkitFuel = 0;
        orc.safeLanding = false;
        orc.fallStartY = orc.y;
        pushVfx(state, 'muzzle_spark', orc.x, orc.y - 2, 0.25);
        continue;
      }

      const hitSideWall = nx <= 6 || nx >= terrain.width - 6 || (!liftoffGrace && headSolid);

      if (hitEnemy || hitSideWall) {
        // Blow a clean wall-breach crater & stay ALIVE (no backward bounce into lava!)
        explodeAt(state, nx, ny - 8, 20, 1, 68, false, orc.id);
        orc.state = 'knockback';
        orc.vx = hitEnemy ? 0 : Math.sign(orc.vx || orc.dir) * 14;
        orc.vy = -30;
        orc.fallStartY = orc.y;
        orc.safeLanding = true;
        orc.rokkitFuel = 0;
        continue;
      }

      orc.x = nx;
      orc.y = Math.max(12, ny);
      orc.fallStartY = orc.y;

      if (orc.rokkitFuel <= 0) {
        orc.state = 'knockback';
        orc.fallStartY = orc.y;
        orc.safeLanding = true;
      }
      continue;
    }

    if (orc.state === 'knockback' || orc.state === 'falling') {
      orc.vy = Math.min(340, orc.vy + GRAVITY * dt);
      const nextX = orc.x + orc.vx * dt;
      const nextY = orc.y + orc.vy * dt;

      // Reset fallStartY at apex of upward arc so rocket-jumps & jump-pads feel generous
      if (orc.vy < 0) {
        orc.fallStartY = Math.min(orc.fallStartY, orc.y);
      }

      // Horizontal wall check
      if (nextX <= 6 || nextX >= terrain.width - 6 || isSolid(terrain, nextX, orc.y - 8)) {
        if (orc.squigFuse > 0) {
          detonateSquig(state, orc.id);
          continue;
        }
        orc.vx = -orc.vx * 0.35;
        orc.dir = orc.vx >= 0 ? 1 : -1;
      } else {
        orc.x = nextX;
      }

      // Ceiling check
      if (orc.vy < 0 && (nextY <= 12 || isSolid(terrain, orc.x, nextY - 14))) {
        if (getCell(terrain, orc.x, nextY - 14) === MAT_GLASS) {
          shatterGlassCircle(terrain, orc.x, nextY - 14, 12);
        }
        orc.vy = 20;
      }

      // Ground check (substep so fast falls never tunnel thin floors)
      let landed = false;
      const dy = nextY - orc.y;
      const steps = Math.max(1, Math.min(20, Math.ceil(Math.abs(dy) / 2)));
      for (let s = 1; s <= steps; s++) {
        const sy = orc.y + (dy * s) / steps;
        if (isHazard(terrain, orc.x, sy)) {
          orc.y = sy;
          killOrc(state, orc, 'lava');
          landed = true;
          break;
        }
        if (orc.vy >= 0 && isSolid(terrain, orc.x, sy)) {
          orc.y = Math.floor(sy);
          const fallDist = orc.y - orc.fallStartY;
          if (orc.squigFuse > 0) {
            if (fallDist > 125) {
              detonateSquig(state, orc.id);
            } else {
              orc.state = 'squig_sprint';
              orc.vx = 0;
              orc.vy = 0;
            }
          } else if (!orc.safeLanding && fallDist > FALL_SPLAT_HEIGHT) {
            killOrc(state, orc, 'splat');
          } else {
            orc.state = orc.burnaTimer > 0 ? 'burna' : 'charging';
            orc.vx = 0;
            orc.vy = 0;
            orc.safeLanding = false;
          }
          landed = true;
          break;
        }
      }
      if (!landed) {
        orc.y = nextY;
        if (orc.squigFuse > 0) {
          orc.squigFuse -= dt;
          if (orc.squigFuse <= 0) {
            detonateSquig(state, orc.id);
            continue;
          }
        }
      }
      continue;
    }

    // Grounded states: charging, squig_sprint, burna, chopping
    if (orc.state === 'squig_sprint') {
      orc.squigFuse -= dt;
      if (orc.squigFuse <= 0) {
        detonateSquig(state, orc.id);
        continue;
      }
    }

    if (orc.state === 'burna') {
      orc.burnaTimer -= dt;
      // Carve strictly ABOVE the Orc's feet baseline (y - 23 .. y - 1) so Burna never digs a pit under his own boots!
      const carved = carveHorizontalJet(terrain, orc.x + orc.dir * 4, orc.y - 12, orc.dir, 28, 11);
      if (carved > 0 || Math.floor((orc.animTime + dt) * 10) !== Math.floor(orc.animTime * 10)) {
        pushVfx(state, 'flame_puff', orc.x + orc.dir * 16, orc.y - 10, 0.25, { dir: orc.dir });
      }
      // Roast any enemy in the 42px forward flame cone (ignores Shield Warden shield!)
      for (const enemy of state.enemies) {
        if (!enemy.alive) continue;
        const dx = (enemy.x - orc.x) * orc.dir;
        const dy = Math.abs(enemy.y - orc.y);
        if (dx >= -4 && dx <= 42 && dy <= 26) {
          damageEnemy(state, enemy, 75 * dt, 'burna');
        }
      }
      if (orc.burnaTimer <= 0) {
        orc.state = 'charging';
      }
    }

    // Melee combat check against enemies in front
    let targetEnemy: EnemyEntity | null = null;
    for (const enemy of state.enemies) {
      if (!enemy.alive) continue;
      const dx = enemy.x - orc.x;
      const absDx = Math.abs(dx);
      const dy = Math.abs(enemy.y - orc.y);
      if (absDx <= enemy.width * 0.5 + 10 && dy <= 22) {
        targetEnemy = enemy;
        break;
      }
    }

    if (targetEnemy) {
      if (orc.state === 'squig_sprint') {
        detonateSquig(state, orc.id);
        continue;
      }
      orc.dir = targetEnemy.x >= orc.x ? 1 : -1;
      if (orc.state !== 'burna') orc.state = 'chopping';
      if (orc.attackCooldown <= 0) {
        orc.attackCooldown = 0.58;
        orc.attackTimer = 0.24;
        // Shield Warden blocks frontal melee chops!
        if (targetEnemy.kind === 'warden' && orc.dir !== targetEnemy.dir) {
          orc.vx = -orc.dir * 82;
          orc.vy = -58;
          orc.y = Math.max(12, orc.y - 2);
          orc.state = 'knockback';
          orc.fallStartY = orc.y;
          pushVfx(
            state,
            'muzzle_spark',
            targetEnemy.x + targetEnemy.dir * 8,
            targetEnemy.y - 12,
            0.25,
          );
          pushVfx(state, 'floating_text', targetEnemy.x, targetEnemy.y - 26, 0.75, {
            vy: -18,
            text: 'CLANG! SHIELD!',
            color: '#9fd8ff',
          });
          pushAudio(state, 'choppa');
        } else {
          damageEnemy(state, targetEnemy, 24, 'choppa');
          pushVfx(state, 'slash', orc.x + orc.dir * 10, orc.y - 11, 0.22, { dir: orc.dir });
          pushAudio(state, 'choppa');
        }
      }
      continue;
    } else if (orc.state === 'chopping') {
      orc.state = 'charging';
    }

    // Grounded horizontal movement + slope climb + ledge check
    const speed =
      orc.state === 'squig_sprint' ? SQUIG_SPEED : orc.state === 'burna' ? BURNA_SPEED : WALK_SPEED;
    const nextX = orc.x + orc.dir * speed * dt;

    // Check if there's solid ground directly beneath or within MAX_STEP_UP
    let stepped = false;
    if (nextX > 6 && nextX < terrain.width - 6) {
      // Check wall at torso height (y - 9) after stepping up
      for (let up = 0; up <= MAX_STEP_UP; up++) {
        const testY = orc.y - up;
        const headClear =
          !isSolid(terrain, nextX, testY - 12) && !isSolid(terrain, nextX, testY - 6);
        const footClear = !isSolid(terrain, nextX, testY - 1);
        if (headClear && footClear) {
          orc.x = nextX;
          orc.y = testY;
          stepped = true;
          break;
        }
      }
    }

    if (!stepped) {
      if (orc.state === 'squig_sprint') {
        detonateSquig(state, orc.id);
        continue;
      }
      // Reached a wall (even while Burna if Reinforced/Steel): turn around!
      orc.dir = orc.dir === 1 ? -1 : 1;
    }

    // Check if floor dropped away beneath feet
    let supported = false;
    for (let down = 0; down <= 4; down++) {
      if (isSolid(terrain, orc.x, orc.y + down)) {
        orc.y += down;
        supported = true;
        break;
      }
    }
    if (!supported) {
      if (orc.state === 'squig_sprint') {
        // Red Squig-Bombers recklessly LEAP off ledges!
        orc.vx = orc.dir * 92;
        orc.vy = -112;
        orc.state = 'knockback';
        orc.fallStartY = orc.y;
      } else {
        orc.state = 'falling';
        orc.vx = orc.dir * 16;
        orc.vy = 0;
        orc.fallStartY = orc.y;
      }
    }
  }

  for (const clone of newClones) {
    state.orcs.push(clone);
  }
}

function stepEnemies(state: GameState, dt: number): void {
  const { terrain } = state;
  const broodCount = state.enemies.filter((e) => e.alive && e.kind === 'void_brood').length;

  for (const enemy of state.enemies) {
    if (!enemy.alive) continue;
    enemy.animTime += dt;
    if (enemy.attackAnim > 0) enemy.attackAnim = Math.max(0, enemy.attackAnim - dt);
    if (enemy.hitFlash > 0) enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
    if (enemy.fireCooldown > 0) enemy.fireCooldown -= dt;

    // Gravity for ground units if terrain beneath them gets blown away!
    if (
      enemy.kind === 'trooper' ||
      enemy.kind === 'warden' ||
      enemy.kind === 'siege_walker' ||
      enemy.kind === 'void_brood'
    ) {
      if (!isSolid(terrain, enemy.x, enemy.y + 1)) {
        enemy.y += 140 * dt;
        if (enemy.y >= terrain.height - 2 || isHazard(terrain, enemy.x, enemy.y)) {
          damageEnemy(state, enemy, 999, 'explosion');
          continue;
        }
      }
    }

    // Patrol movement for mobile units
    if (
      (enemy.kind === 'trooper' || enemy.kind === 'warden' || enemy.kind === 'siege_walker') &&
      enemy.patrolMinX !== undefined &&
      enemy.patrolMaxX !== undefined
    ) {
      const spd = enemy.kind === 'siege_walker' ? 14 : enemy.kind === 'warden' ? 18 : 24;
      const nx = enemy.x + enemy.dir * spd * dt;
      if (nx < enemy.patrolMinX || nx > enemy.patrolMaxX || isSolid(terrain, nx, enemy.y - 8)) {
        enemy.dir = enemy.dir === 1 ? -1 : 1;
      } else if (isSolid(terrain, nx, enemy.y + 2)) {
        enemy.x = nx;
      } else {
        enemy.dir = enemy.dir === 1 ? -1 : 1;
      }
    }

    // Void Brood actively hunts nearest non-purple Orc
    if (enemy.kind === 'void_brood') {
      let target: OrcEntity | null = null;
      let bestD = 180;
      for (const orc of state.orcs) {
        if (!orc.alive || orc.purpleTimer > 0) continue;
        const d = Math.hypot(orc.x - enemy.x, orc.y - enemy.y);
        if (d < bestD) {
          bestD = d;
          target = orc;
        }
      }
      if (target) {
        enemy.dir = target.x >= enemy.x ? 1 : -1;
        if (bestD > 14) {
          const nx = enemy.x + enemy.dir * 42 * dt;
          if (!isSolid(terrain, nx, enemy.y - 6) && isSolid(terrain, nx, enemy.y + 3)) {
            enemy.x = nx;
          }
        } else if (enemy.fireCooldown <= 0) {
          enemy.fireCooldown = 0.9;
          enemy.attackAnim = 0.25;
          target.hp -= 16;
          pushVfx(state, 'slash', target.x, target.y - 10, 0.2, { dir: enemy.dir });
          if (target.hp <= 0) killOrc(state, target, 'combat');
        }
      }
      continue;
    }

    // Void Nest spawns Void Brood periodically
    if (enemy.kind === 'void_nest') {
      if (enemy.fireCooldown <= 0 && broodCount < 5) {
        enemy.fireCooldown = 6.2;
        state.enemies.push({
          id: state.nextEntityId++,
          kind: 'void_brood',
          x: enemy.x - 14,
          y: enemy.y,
          width: 16,
          height: 18,
          dir: -1,
          hp: 28,
          maxHp: 28,
          alive: true,
          fireCooldown: 0.6,
          attackAnim: 0,
          hitFlash: 0,
          animTime: 0,
        });
      }
      continue;
    }

    // Stage 16 Void-Maw Leviathan Boss AI!
    if (enemy.kind === 'void_maw') {
      if (enemy.bossTelegraph && enemy.bossTelegraph > 0) {
        enemy.bossTelegraph -= dt;
        if (enemy.bossTelegraph <= 0) {
          enemy.attackAnim = 0.45;
          if (enemy.bossAction === 'acid_spit') {
            for (let i = 0; i < 3; i++) {
              const angle = Math.PI * (0.72 + i * 0.11);
              const spd = 155 + i * 24;
              state.projectiles.push({
                id: state.nextEntityId++,
                kind: 'void_acid',
                fromPlayer: false,
                x: enemy.x - 24,
                y: enemy.y - 34,
                vx: Math.cos(angle) * spd,
                vy: -Math.sin(angle) * spd * 0.68,
                gravity: 170,
                damage: 24,
                blastRadius: 14,
                carvePower: 1,
                life: 3.0,
                alive: true,
              });
            }
            pushAudio(state, 'bazooka_fire');
          } else if (enemy.bossAction === 'spawn_brood' && broodCount < 5) {
            for (let i = 0; i < 2; i++) {
              state.enemies.push({
                id: state.nextEntityId++,
                kind: 'void_brood',
                x: enemy.x - 32 - i * 16,
                y: enemy.y,
                width: 16,
                height: 18,
                dir: -1,
                hp: 28,
                maxHp: 28,
                alive: true,
                fireCooldown: 0.6,
                attackAnim: 0,
                hitFlash: 0,
                animTime: 0,
              });
            }
            pushAudio(state, 'squig_squeal');
          }
          enemy.bossAction = 'idle';
          enemy.fireCooldown = 3.2;
        }
      } else if (enemy.fireCooldown <= 0) {
        const roll = nextRand(state);
        enemy.bossAction = roll < 0.65 ? 'acid_spit' : 'spawn_brood';
        enemy.bossTelegraph = 1.05;
        pushVfx(state, 'floating_text', enemy.x - 16, enemy.y - enemy.height - 8, 1.0, {
          vy: -16,
          text: enemy.bossAction === 'acid_spit' ? 'ACID ROAR!!' : 'BROOD SURGE!!',
          color: '#6eff9d',
        });
      }
      continue;
    }

    // Ranged Directorate enemies (ignore purple-painted Orcs!)
    if (
      enemy.kind === 'trooper' ||
      enemy.kind === 'laser_turret' ||
      enemy.kind === 'bunker' ||
      enemy.kind === 'siege_walker'
    ) {
      if (enemy.fireCooldown > 0) continue;
      const range =
        enemy.kind === 'siege_walker'
          ? 180
          : enemy.kind === 'bunker'
            ? 165
            : enemy.kind === 'laser_turret'
              ? 155
              : 135;

      let target: OrcEntity | null = null;
      let bestD = range;
      for (const orc of state.orcs) {
        if (!orc.alive || orc.purpleTimer > 0) continue;
        const d = Math.hypot(orc.x - enemy.x, orc.y - 10 - (enemy.y - enemy.height * 0.5));
        if (d < bestD) {
          bestD = d;
          target = orc;
        }
      }

      if (target) {
        const sx = enemy.x + (target.x >= enemy.x ? 1 : -1) * (enemy.width * 0.4);
        const sy = enemy.y - enemy.height * 0.55;
        const dx = target.x - sx;
        const dy = target.y - 10 - sy;
        const len = Math.max(1, Math.hypot(dx, dy));
        enemy.dir = dx >= 0 ? 1 : -1;
        enemy.attackAnim = 0.22;

        if (enemy.kind === 'siege_walker') {
          enemy.fireCooldown = 1.95;
          state.projectiles.push({
            id: state.nextEntityId++,
            kind: 'walker_shell',
            fromPlayer: false,
            x: sx,
            y: sy,
            vx: (dx / len) * 195,
            vy: (dy / len) * 195 - 18,
            gravity: 70,
            damage: 28,
            blastRadius: 12,
            carvePower: 1,
            life: 2.2,
            alive: true,
          });
          pushAudio(state, 'bazooka_fire');
        } else {
          enemy.fireCooldown =
            enemy.kind === 'laser_turret' ? 0.95 : enemy.kind === 'bunker' ? 1.1 : 1.3;
          state.projectiles.push({
            id: state.nextEntityId++,
            kind: 'dir_laser',
            fromPlayer: false,
            x: sx,
            y: sy,
            vx: (dx / len) * 230,
            vy: (dy / len) * 230,
            gravity: 0,
            damage: enemy.kind === 'laser_turret' ? 20 : 15,
            blastRadius: 0,
            carvePower: 0,
            life: 1.4,
            alive: true,
          });
          pushAudio(state, 'dakka');
        }
        pushVfx(state, 'muzzle_spark', sx, sy, 0.2);
      }
    }
  }
}

function stepProjectiles(state: GameState, dt: number): void {
  const { terrain } = state;
  for (const p of state.projectiles) {
    if (!p.alive) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.alive = false;
      continue;
    }

    p.vy += p.gravity * dt;
    const nx = p.x + p.vx * dt;
    const ny = p.y + p.vy * dt;

    // Substep collision so fast rockets never skip thin walls
    const dist = Math.hypot(nx - p.x, ny - p.y);
    const steps = Math.max(1, Math.min(18, Math.ceil(dist / 3)));
    let hit = false;

    for (let s = 1; s <= steps; s++) {
      const px = p.x + ((nx - p.x) * s) / steps;
      const py = p.y + ((ny - p.y) * s) / steps;

      if (px <= 2 || px >= terrain.width - 2 || py >= terrain.height - 2) {
        p.x = px;
        p.y = py;
        hit = true;
        break;
      }

      if (isSolid(terrain, px, py)) {
        p.x = px;
        p.y = py;
        hit = true;
        break;
      }

      if (p.fromPlayer) {
        for (const e of state.enemies) {
          if (!e.alive) continue;
          if (Math.abs(px - e.x) <= e.width * 0.5 + 4 && py >= e.y - e.height && py <= e.y) {
            p.x = px;
            p.y = py;
            hit = true;
            break;
          }
        }
        if (hit) break;
      } else {
        for (const orc of state.orcs) {
          if (!orc.alive || (p.kind === 'dir_laser' && orc.purpleTimer > 0)) continue;
          if (Math.abs(px - orc.x) <= 8 && py >= orc.y - 18 && py <= orc.y) {
            p.x = px;
            p.y = py;
            orc.hp -= p.damage;
            pushVfx(state, 'muzzle_spark', px, py, 0.2);
            if (orc.hp <= 0) killOrc(state, orc, 'combat');
            hit = true;
            break;
          }
        }
        if (hit) break;
      }
    }

    if (hit) {
      p.alive = false;
      if (p.blastRadius > 0 && p.carvePower !== 0) {
        explodeAt(state, p.x, p.y, p.blastRadius, p.carvePower, p.damage, p.kind === 'bazooka');
        if (!p.fromPlayer) {
          for (const orc of state.orcs) {
            if (!orc.alive) continue;
            if (Math.hypot(orc.x - p.x, orc.y - 10 - p.y) <= p.blastRadius + 6) {
              orc.hp -= p.damage;
              if (orc.hp <= 0) killOrc(state, orc, 'combat');
            }
          }
        }
      } else {
        pushVfx(state, 'muzzle_spark', p.x, p.y, 0.18);
      }
    } else {
      p.x = nx;
      p.y = ny;
    }
  }
}

function stepFallingJunkAndStalactites(state: GameState, dt: number): void {
  const { terrain } = state;

  // Orbital Junk-Pour hot-rods!
  for (const j of state.fallingJunk) {
    if (!j.alive) continue;
    const ny = j.y + j.vy * dt;
    const steps = Math.max(1, Math.min(24, Math.ceil((ny - j.y) / 3)));
    let landed = false;

    for (let s = 1; s <= steps; s++) {
      const jy = j.y + ((ny - j.y) * s) / steps;

      // Shatter GLASS skylight roofs on the way down!
      if (getCell(terrain, j.x, jy) === MAT_GLASS) {
        shatterGlassCircle(terrain, j.x, jy, 18);
        pushVfx(state, 'muzzle_spark', j.x, jy, 0.35);
      }

      // Squish enemies directly beneath the flaming scrap-buggy!
      for (const e of state.enemies) {
        if (!e.alive) continue;
        if (Math.abs(j.x - e.x) <= e.width * 0.5 + 14 && jy >= e.y - e.height && jy <= e.y + 4) {
          damageEnemy(state, e, 120, 'junk');
        }
      }

      const cell = getCell(terrain, j.x, jy);
      if ((cell !== MAT_AIR && cell !== MAT_GLASS) || jy >= terrain.height - 4) {
        j.y = jy;
        j.alive = false;
        landed = true;
        const poured = pourRubblePile(
          terrain,
          j.x,
          jy,
          j.grains,
          Math.floor(state.time * 100 + j.x),
        );
        pushVfx(state, 'explosion_small', j.x, jy - 4, 0.5, { radius: 22 });
        pushAudio(state, 'junk_slam');
        state.screenShake = Math.max(state.screenShake, 0.25);
        if (poured.lavaPlugged > 0) {
          pushVfx(state, 'floating_text', j.x, jy - 18, 1.0, {
            vy: -22,
            text: 'LAVA PLUGGED!!',
            color: '#ffe066',
          });
        }
        break;
      }
    }

    if (!landed) {
      j.y = ny;
      if (Math.floor((state.time + dt) * 18) !== Math.floor(state.time * 18)) {
        pushVfx(state, 'flame_puff', j.x, j.y - 10, 0.22);
      }
    }
  }

  // Falling ceiling stalactites (Stage 15 & Stage 16 Void-Maw Boss!)
  for (const c of state.contraptions) {
    if (c.pulseTimer > 0) c.pulseTimer = Math.max(0, c.pulseTimer - dt);
    if (c.kind !== 'stalactite' || !c.active || !c.falling) continue;

    c.fallVy = Math.min(360, (c.fallVy ?? 40) + GRAVITY * 1.15 * dt);
    c.y += c.fallVy * dt;

    for (const e of state.enemies) {
      if (!e.alive) continue;
      if (
        Math.abs(c.x - e.x) <= e.width * 0.5 + 16 &&
        c.y + c.height >= e.y - e.height &&
        c.y <= e.y
      ) {
        damageEnemy(state, e, 185, 'stalactite');
        c.active = false;
        pushVfx(state, 'explosion_big', c.x, c.y + c.height * 0.5, 0.65);
        pushAudio(state, 'explosion_big');
        state.screenShake = Math.max(state.screenShake, 0.45);
        break;
      }
    }
    if (!c.active) continue;

    const tipCell = getCell(terrain, c.x, c.y + c.height);
    if (
      tipCell === MAT_LAVA ||
      (tipCell !== MAT_AIR && c.y > 40) ||
      c.y + c.height >= terrain.height - 2
    ) {
      c.active = false;
      explodeAt(state, c.x, c.y + c.height, 18, 1, 90, false);
    }
  }
}

function finalizeOutcome(state: GameState): void {
  if (state.phase !== 'playing') return;

  const objEnemies = state.enemies.filter(isObjectiveEnemy);
  const allObjDead = objEnemies.length > 0 && objEnemies.every((e) => !e.alive);

  if (allObjDead) {
    state.phase = 'victory';
    const survivors = getSurvivorCount(state);
    const hitSurvivorPar =
      survivors >= state.stage.parSurvivors || state.time <= state.stage.parTimeSec;
    const hitAllCrates = state.cratesTotal === 0 || state.cratesCollected >= state.cratesTotal;
    let stars: 1 | 2 | 3 = 1;
    if (hitSurvivorPar && hitAllCrates && survivors >= state.stage.parSurvivors) {
      stars = 3;
    } else if (hitSurvivorPar || hitAllCrates) {
      stars = 2;
    }
    const quip =
      VICTORY_QUIPS[(state.stage.id - 1) % VICTORY_QUIPS.length] ?? 'GNARLY BREACH, BOYZ!!';
    state.result = {
      stageId: state.stage.id,
      victory: true,
      stars,
      survivors,
      parSurvivors: state.stage.parSurvivors,
      cratesCollected: state.cratesCollected,
      cratesTotal: state.cratesTotal,
      elapsedSec: Math.round(state.time * 10) / 10,
      parTimeSec: state.stage.parTimeSec,
      kills: state.enemiesKilled,
      wargodLine: quip,
    };
    pushAudio(state, 'victory_surf');
    return;
  }

  const wipedOut =
    state.orcsRemainingInPod <= 0 &&
    getLivingOrcCount(state) === 0 &&
    state.projectiles.length === 0;
  const timedOut = state.time >= getTimeLimitSec(state.stage);
  if (wipedOut || timedOut) {
    state.phase = 'defeat';
    const quip = timedOut
      ? 'DA WAR-GOD GOT BORED!! TOO SLOW, BOYZ!!'
      : (DEFEAT_QUIPS[(state.stage.id - 1) % DEFEAT_QUIPS.length] ??
        'TOTAL WIPEOUT!! DROP MORE BOYZ!!');
    state.result = {
      stageId: state.stage.id,
      victory: false,
      stars: 0,
      survivors: 0,
      parSurvivors: state.stage.parSurvivors,
      cratesCollected: state.cratesCollected,
      cratesTotal: state.cratesTotal,
      elapsedSec: Math.round(state.time * 10) / 10,
      parTimeSec: state.stage.parTimeSec,
      kills: state.enemiesKilled,
      wargodLine: quip,
    };
    pushAudio(state, 'defeat_wipeout');
  }
}

export function stepGame(state: GameState, rawDt: number): void {
  if (state.phase !== 'playing') {
    // Still animate lingering explosions & shake on victory/defeat screen
    const dt = Math.min(0.05, Math.max(0, rawDt));
    if (state.screenShake > 0) state.screenShake = Math.max(0, state.screenShake - dt);
    for (const v of state.vfx) v.age += dt;
    state.vfx = state.vfx.filter((v) => v.age < v.duration);
    return;
  }

  const dt = Math.min(0.04, Math.max(0, rawDt));
  if (dt <= 0) return;

  state.time += dt;
  if (state.bannerTimer > 0) state.bannerTimer = Math.max(0, state.bannerTimer - dt);
  if (state.screenShake > 0) state.screenShake = Math.max(0, state.screenShake - dt);

  // Drop-Pod Spawner
  if (state.orcsRemainingInPod > 0) {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnOrcFromPod(state);
      state.spawnTimer = state.stage.spawnInterval;
    }
  }

  stepOrcs(state, dt);
  stepEnemies(state, dt);
  stepProjectiles(state, dt);
  stepFallingJunkAndStalactites(state, dt);

  // Advance & prune VFX, projectiles, junk, dead orcs
  for (const v of state.vfx) {
    v.age += dt;
    if (v.vx !== undefined) v.x += v.vx * dt;
    if (v.vy !== undefined) v.y += v.vy * dt;
  }
  state.vfx = state.vfx.filter((v) => v.age < v.duration);
  state.projectiles = state.projectiles.filter((p) => p.alive);
  state.fallingJunk = state.fallingJunk.filter((j) => j.alive);
  if (state.orcs.length > 48) {
    state.orcs = state.orcs.filter((o) => o.alive);
  }

  finalizeOutcome(state);
}
