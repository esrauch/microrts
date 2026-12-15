/**
 * Pure deterministic continuous-physics simulation engine for BREACH BOYZ (v2.1).
 * War-Glyph tile orders on an 8x12 grid of 42px blocks (336x504) + indoor JUNK ramps/bridges
 * + Binary Light Combat + Breach Quota.
 * ZERO Canvas, DOM, Web Audio, Math.random, or wall-clock dependencies.
 */
import {
  buildIndoorJunk,
  canCarveMat,
  carveCircle,
  carveHorizontalJet,
  carveVerticalDrill,
  createTerrainGrid,
  getCell,
  hasLineOfSight,
  isHazard,
  isSolid,
  shatterGlassCircle,
  stampTerrainShapes,
} from './terrain_grid';
import {
  GRID_COLS,
  GRID_ROWS,
  MAT_AIR,
  MAT_GLASS,
  MAT_LAVA,
  TILE_SIZE,
  TOY_META,
  type AudioEvent,
  type Contraption,
  type EnemyEntity,
  type EnemyKind,
  type GameState,
  type GlyphDir,
  type OrcEntity,
  type PodRate,
  type StageSpec,
  type ToyId,
  type VfxEvent,
  type VfxKind,
  type WarGlyph,
} from './types';

export const GRAVITY = 340;
export const WALK_SPEED = 40;
export const CLIMB_SPEED = 52;
export const GLIDE_SPEED = 56;
export const BURNA_SPEED = 36;
export const BURNA_MAX_DIST = TILE_SIZE * 4; // 4 blocks = 168px
export const BURNA_MAX_TIME = 5.0;
export const DRILL_SPEED = 42;
export const SQUIG_SPEED = 52;
export const MAX_STEP_UP = 10;
export const FALL_SPLAT_HEIGHT = 147; // 3.5 blocks: <=3 blocks (126px) safe, >=4 blocks (168px) SPLAT
export const SQUIG_FUSE = 1.5; // Fixed 1.5s fuse (no second tap!)
export const SQUIG_BLAST_R = 63; // 1.5 blocks
export const RUSH_INTERVAL = 0.28;

const VICTORY_QUIPS: readonly string[] = [
  'GNARLY BREACH, BOYZ!! GOOD VIBRATIONS, ZERO CORE LEFT STANDIN!!',
  "SURFIN' DA SHRAPNEL!! WOULDN'T IT BE NICE TO BLOW UP ANUVVA SPIRE?!",
  'TOTAL HANG-TEN KRUMPIN!! DA DIRECTORATE JUST CAUGHT A WIPEOUT!!',
  'WAAAGH-ABUNGA!! DAT REACTOR WENT CRITICAL FASTER THAN A LITTLE DEUCE BUGGY!!',
];

const DEFEAT_QUIPS: readonly string[] = [
  "SHAMEFUL WIPEOUT!! WOULDN'T IT BE NICE IF YA DIDN'T SPLAT IN DA LAVA TUBE?!",
  'NOT ENUFF BOYZ IN DA CORE!! PAINT YER WAR-GLYPHS ON HOLD FIRST, WAR-GOD!!',
  'TIME UP ON DA REEF!! FLIP DA POD TO RUSH ONCE DA HIGHWAY IS CLEAR!!',
];

function enemyDefaults(kind: EnemyKind): { w: number; h: number; sight: number } {
  switch (kind) {
    case 'trooper':
      return { w: 18, h: 24, sight: 112 };
    case 'warden':
      return { w: 20, h: 28, sight: 0 };
    case 'laser_turret':
      return { w: 24, h: 24, sight: 168 };
    case 'bunker':
      return { w: 34, h: 28, sight: 140 };
    case 'siege_walker':
      return { w: 34, h: 38, sight: 150 };
    case 'reactor_core':
      return { w: 38, h: 42, sight: 0 };
    case 'power_switch':
      return { w: 18, h: 20, sight: 0 };
    case 'void_maw':
      return { w: 64, h: 68, sight: 168 };
  }
}

export function getTimeLimitSec(spec: StageSpec): number {
  return spec.timeLimitSec;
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
    x2?: number | undefined;
    y2?: number | undefined;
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
    x2: opts?.x2,
    y2: opts?.y2,
    vx: opts?.vx,
    vy: opts?.vy,
    dir: opts?.dir,
    radius: opts?.radius,
    age: 0,
    duration,
    text: opts?.text,
    color: opts?.color,
  };
  state.vfx.push(ev);
}

export function createStageState(stage: StageSpec, initialPodRate: PodRate = 'hold'): GameState {
  const terrain = createTerrainGrid(stage.width, stage.height);
  stampTerrainShapes(terrain, stage.terrain);

  let nextId = 1;
  const enemies: EnemyEntity[] = stage.enemies.map((sp) => {
    const def = enemyDefaults(sp.kind);
    return {
      id: nextId++,
      kind: sp.kind,
      x: sp.x,
      y: sp.y,
      width: def.w,
      height: def.h,
      dir: sp.dir ?? -1,
      alive: true,
      fireCooldown: sp.kind === 'void_maw' ? 1.8 : sp.kind === 'laser_turret' ? 1.0 : 0.35,
      attackAnim: 0,
      animTime: (nextId % 5) * 0.25,
      sightRange: sp.sightRange ?? def.sight,
      linkId: sp.linkId,
      patrolMinX: sp.patrolMinX,
      patrolMaxX: sp.patrolMaxX,
      bossArmorHits: sp.kind === 'void_maw' ? 0 : undefined,
      bossVulnerable: sp.kind === 'void_maw' ? false : undefined,
      bossStunTimer: sp.kind === 'void_maw' ? 0 : undefined,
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
            ? 26
            : sp.kind === 'jump_pad'
              ? 28
              : sp.kind === 'stalactite'
                ? 24
                : 20),
    height:
      sp.height ??
      (sp.kind === 'laser_gate'
        ? TILE_SIZE
        : sp.kind === 'klona_vat'
          ? 38
          : sp.kind === 'tellyporta'
            ? 36
            : sp.kind === 'jump_pad'
              ? 8
              : sp.kind === 'stalactite'
                ? 28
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

  return {
    stage,
    terrain,
    phase: 'playing',
    podRate: initialPodRate,
    time: 0,
    simStep: 0,
    spawnTimer: 0.15,
    nextPodIndex: 0,
    orcsRemainingInPod: stage.totalOrcs,
    orcsSpawned: 0,
    orcsBreached: 0,
    orcsLost: 0,
    orcsCloned: 0,
    enemiesKilled: 0,
    cratesCollected: 0,
    cratesTotal,
    toys: { ...stage.toys },
    glyphs: [],
    orcs: [],
    enemies,
    contraptions,
    vfx: [],
    audioQueue: [],
    nextEntityId: nextId,
    bannerText: stage.wargodTip,
    bannerTimer: 5.5,
    screenShake: 0,
    result: null,
  };
}

export function setPodRate(state: GameState, rate: PodRate): void {
  if (state.phase !== 'playing') return;
  state.podRate = rate;
  if (rate === 'rush' && state.spawnTimer > RUSH_INTERVAL) {
    state.spawnTimer = 0.05;
  } else if (rate === 'norm' && state.spawnTimer > state.stage.spawnInterval) {
    state.spawnTimer = 0.08;
  }
}

export function getLivingOrcCount(state: GameState): number {
  let count = 0;
  for (const o of state.orcs) {
    if (o.alive) count += 1;
  }
  return count;
}

export function getPotentialBreachCount(state: GameState): number {
  return state.orcsBreached + state.orcsRemainingInPod + getLivingOrcCount(state);
}

function spawnOrcFromPod(state: GameState): void {
  const pods = state.stage.dropPods;
  const pod = pods[state.nextPodIndex % pods.length];
  if (!pod) return;
  state.nextPodIndex += 1;

  const orc: OrcEntity = {
    id: state.nextEntityId++,
    x: pod.x + pod.dir * 6,
    y: pod.y,
    vx: 0,
    vy: 0,
    dir: pod.dir,
    state: 'charging',
    hasRokkit: false,
    fallStartY: pod.y,
    safeLanding: false,
    squigFuse: 0,
    burnaTimer: 0,
    burnaDist: 0,
    burnaCarvedAny: false,
    drillDepth: 0,
    shieldFlash: 0,
    animTime: (state.orcsSpawned % 4) * 0.15,
    alive: true,
    breached: false,
    contraptionCd: {},
    lastGlyphId: -1,
  };
  state.orcs.push(orc);
  state.orcsRemainingInPod -= 1;
  state.orcsSpawned += 1;
}

function killOrc(
  state: GameState,
  orc: OrcEntity,
  reason: 'splat' | 'lava' | 'laser' | 'combat',
  fallBlocks?: number,
): void {
  if (!orc.alive) return;
  orc.alive = false;
  state.orcsLost += 1;
  pushVfx(state, 'blood_splat', orc.x, orc.y - 8, 0.5);
  if (reason === 'lava') {
    pushVfx(state, 'flame_puff', orc.x, orc.y - 6, 0.4);
    pushVfx(state, 'floating_text', orc.x, orc.y - 16, 0.9, {
      vy: -20,
      text: 'OOPS! SIZZLE!',
      color: '#ff9640',
    });
  } else if (reason === 'splat') {
    const label = fallBlocks ? `${fallBlocks} ▼ SPLAT!` : 'OOPS! SPLAT!';
    pushVfx(state, 'floating_text', orc.x, orc.y - 16, 1.0, {
      vy: -20,
      text: label,
      color: '#ff5c5c',
    });
  } else if (reason === 'laser') {
    pushVfx(state, 'muzzle_spark', orc.x, orc.y - 10, 0.35);
    pushVfx(state, 'floating_text', orc.x, orc.y - 16, 0.9, {
      vy: -22,
      text: 'ZAPPED!',
      color: '#63f0ff',
    });
  }
  pushAudio(state, 'splat');
}

export function killBinaryEnemy(
  state: GameState,
  enemy: EnemyEntity,
  source: 'burna' | 'squig' | 'junk' | 'flank' | 'stalactite' | 'switch',
): void {
  if (!enemy.alive) return;
  // Core Shield Rule: Reactor Core is 100% immune to ALL glyph effects!
  if (enemy.kind === 'reactor_core') return;

  // Stage 20 Void-Maw Boss: only hanging stalactites crack its carapace open!
  if (enemy.kind === 'void_maw') {
    if (source !== 'stalactite') return;
    const hits = (enemy.bossArmorHits ?? 0) + 1;
    enemy.bossArmorHits = hits;
    enemy.bossStunTimer = 1.2;
    pushVfx(state, 'explosion_big', enemy.x, enemy.y - 40, 0.65, { radius: 28 });
    pushAudio(state, 'explosion_big');
    state.screenShake = Math.max(state.screenShake, 0.45);
    if (hits >= 2 && !enemy.bossVulnerable) {
      enemy.bossVulnerable = true;
      state.bannerText = 'MAW STUNNED WIDE OPEN!! RUSH ALL BOYZ IN!!';
      state.bannerTimer = 4.0;
      pushVfx(state, 'floating_text', enemy.x, enemy.y - 72, 1.4, {
        vy: -18,
        text: 'MAW OPEN!!',
        color: '#72ff8a',
      });
      pushAudio(state, 'waaagh');
    } else {
      pushVfx(state, 'floating_text', enemy.x, enemy.y - 72, 1.1, {
        vy: -18,
        text: `ARMOR CRACKED (${hits}/2)!`,
        color: '#ffe066',
      });
    }
    return;
  }

  // Armored Bunkers & Siege Walkers are immune to Burna, Junk burying, & melee flank!
  if (
    (enemy.kind === 'bunker' || enemy.kind === 'siege_walker') &&
    (source === 'burna' || source === 'flank' || source === 'junk')
  ) {
    return;
  }

  enemy.alive = false;
  state.enemiesKilled += 1;

  const isHeavy = enemy.kind === 'bunker' || enemy.kind === 'siege_walker';
  pushVfx(
    state,
    isHeavy ? 'explosion_big' : 'explosion_small',
    enemy.x,
    enemy.y - enemy.height * 0.45,
    0.55,
  );
  pushAudio(state, isHeavy ? 'explosion_big' : 'explosion_small');

  if (source === 'junk' || source === 'stalactite') {
    pushVfx(state, 'floating_text', enemy.x, enemy.y - enemy.height - 6, 0.95, {
      vy: -22,
      text: source === 'stalactite' ? 'CRUSHED!!' : 'BURIED!!',
      color: '#ffd166',
    });
  } else if (source === 'flank') {
    pushVfx(state, 'floating_text', enemy.x, enemy.y - enemy.height - 6, 0.85, {
      vy: -20,
      text: 'KRUMPED!!',
      color: '#88f796',
    });
  }

  // Power Switch disables all linked Laser Gates & linked Sensor Turrets!
  if (enemy.kind === 'power_switch' && enemy.linkId) {
    let disabled = 0;
    for (const c of state.contraptions) {
      if (c.kind === 'laser_gate' && c.linkId === enemy.linkId && c.active) {
        c.active = false;
        disabled += 1;
        pushVfx(state, 'explosion_small', c.x, c.y - c.height * 0.5, 0.45);
      }
    }
    for (const other of state.enemies) {
      if (other.alive && other.kind === 'laser_turret' && other.linkId === enemy.linkId) {
        other.alive = false;
        disabled += 1;
        pushVfx(state, 'explosion_small', other.x, other.y - 12, 0.45);
      }
    }
    if (disabled > 0) {
      state.bannerText = 'POWER KILLED!! LASERS DOWN — RUSH IN, BOYZ!!';
      state.bannerTimer = 3.0;
      pushAudio(state, 'waaagh');
    }
  }
}

function triggerStalactitesNear(state: GameState, cx: number, cy: number, radius: number): void {
  for (const c of state.contraptions) {
    if (c.kind !== 'stalactite' || !c.active || c.falling) continue;
    const d = Math.hypot(c.x - cx, c.y + c.height * 0.4 - cy);
    if (d <= radius + 24) {
      c.falling = true;
      c.fallVy = 30;
      pushVfx(state, 'floating_text', c.x, c.y + 8, 0.9, {
        vy: -14,
        text: 'TIMBER!!',
        color: '#ffe066',
      });
    }
  }
}

// ---------------------------------------------------------------------------
// WAR-GLYPH TILE ORDERS (8×12 GRID OF 42px BLOCKS)
// ---------------------------------------------------------------------------

export function tileCenter(col: number, row: number): { x: number; y: number } {
  return {
    x: col * TILE_SIZE + TILE_SIZE * 0.5,
    y: row * TILE_SIZE + TILE_SIZE * 0.5,
  };
}

export function worldToTile(wx: number, wy: number): { col: number; row: number } {
  return {
    col: Math.max(0, Math.min(GRID_COLS - 1, Math.floor(wx / TILE_SIZE))),
    row: Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(wy / TILE_SIZE))),
  };
}

function isTileEmptyAir(state: GameState, col: number, row: number): boolean {
  const cx = col * TILE_SIZE + TILE_SIZE * 0.5;
  const cy = row * TILE_SIZE + TILE_SIZE * 0.5;
  const mat = getCell(state.terrain, cx, cy);
  return mat === MAT_AIR;
}

function isTileStanding(state: GameState, col: number, row: number): boolean {
  if (!isTileEmptyAir(state, col, row)) return false;
  const cx = col * TILE_SIZE + TILE_SIZE * 0.5;
  const footY = (row + 1) * TILE_SIZE;
  return (
    isSolid(state.terrain, cx, footY + 2) ||
    isSolid(state.terrain, cx - 10, footY + 2) ||
    isSolid(state.terrain, cx + 10, footY + 2) ||
    isSolid(state.terrain, cx, footY - 2)
  );
}

function hasNobInTile(state: GameState, col: number, row: number): boolean {
  const x0 = col * TILE_SIZE;
  const y0 = row * TILE_SIZE;
  return state.orcs.some(
    (o) =>
      o.alive &&
      o.state === 'nob' &&
      o.x >= x0 &&
      o.x < x0 + TILE_SIZE &&
      o.y - 10 >= y0 &&
      o.y - 10 < y0 + TILE_SIZE,
  );
}

function isPitStopperSlot(state: GameState, glyph: ToyId, col: number, row: number): boolean {
  if (glyph !== 'nob' && glyph !== 'burna') return false;
  if (row <= 0) return false;
  const cx = col * TILE_SIZE + TILE_SIZE * 0.5;
  const cy = row * TILE_SIZE + TILE_SIZE * 0.5;
  const mat = getCell(state.terrain, cx, cy);
  if (!canCarveMat(mat, 1)) return false;
  // Valid if there is a DRILL glyph above in this column OR a drilling Boy above in this column!
  const drillAbove = state.glyphs.some((g) => g.glyph === 'drill' && g.col === col && g.row < row);
  if (drillAbove) return true;
  return state.orcs.some(
    (o) =>
      o.alive &&
      o.state === 'drilling' &&
      Math.floor(o.x / TILE_SIZE) === col &&
      o.y < (row + 1) * TILE_SIZE,
  );
}

export function canPlaceGlyph(
  state: GameState,
  glyph: ToyId,
  col: number,
  row: number,
): { ok: boolean; reason?: string; cycleExisting?: WarGlyph } {
  if (state.phase !== 'playing') return { ok: false, reason: 'STAGE OVER' };
  if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) {
    return { ok: false, reason: 'OUT OF BOUNDS' };
  }

  const existing = state.glyphs.find((g) => g.col === col && g.row === row);
  if (existing) {
    if (existing.glyph === glyph && TOY_META[glyph].directional) {
      return { ok: true, cycleExisting: existing };
    }
    return { ok: false, reason: 'TILE OCCUPIED' };
  }

  if (state.toys[glyph] <= 0) {
    return { ok: false, reason: `NO ${glyph.toUpperCase()} LEFT` };
  }

  // Rule §3.2: Glyphs on a Nob's tile (DRILL or SQUIG) apply to the Nob himself!
  if (hasNobInTile(state, col, row)) {
    if (glyph === 'drill') {
      const cx = col * TILE_SIZE + TILE_SIZE * 0.5;
      const footY = (row + 1) * TILE_SIZE;
      if (canCarveMat(getCell(state.terrain, cx, footY + 2), 1)) {
        return { ok: true };
      }
      return { ok: false, reason: 'STEEL UNDER NOB' };
    }
    if (glyph === 'squig') {
      return { ok: true };
    }
    return { ok: false, reason: 'NOB ALREADY HERE' };
  }

  // Rule §3.2: Cancellation stopper glyph (NOB or BURNA) inside SOFT terrain directly below a DRILL!
  if (isPitStopperSlot(state, glyph, col, row)) {
    return { ok: true };
  }

  // Rule §3.1: ROKKIT can be placed on ANY empty AIR tile (including open shafts for mid-fall saves!)
  if (glyph === 'rokkit') {
    if (!isTileEmptyAir(state, col, row)) return { ok: false, reason: 'SOLID BLOCK' };
    return { ok: true };
  }

  // All other glyphs require an empty standing tile above solid ground
  if (!isTileEmptyAir(state, col, row)) {
    return { ok: false, reason: 'SOLID BLOCK' };
  }
  if (!isTileStanding(state, col, row)) {
    return { ok: false, reason: 'NEEDS GROUND' };
  }

  if (glyph === 'drill') {
    const cx = col * TILE_SIZE + TILE_SIZE * 0.5;
    const footY = (row + 1) * TILE_SIZE;
    if (
      !canCarveMat(getCell(state.terrain, cx, footY + 2), 1) &&
      !canCarveMat(getCell(state.terrain, cx, footY + 6), 1)
    ) {
      return { ok: false, reason: 'TOO HARD TO DRILL' };
    }
  }

  return { ok: true };
}

function nextGlyphDir(cur: GlyphDir): GlyphDir {
  if (cur === 0) return -1;
  if (cur === -1) return 1;
  return 0;
}

/** Paint a War-Glyph onto tile `(col, row)`, or cycle direction if tapping an existing BURNA/JUNK glyph. */
export function placeGlyph(
  state: GameState,
  glyph: ToyId,
  col: number,
  row: number,
  dir?: GlyphDir,
): boolean {
  const check = canPlaceGlyph(state, glyph, col, row);
  const { x: cx, y: cy } = tileCenter(col, row);

  if (!check.ok) {
    pushAudio(state, 'error');
    if (check.reason) {
      pushVfx(state, 'floating_text', cx, cy - 8, 0.75, {
        vy: -16,
        text: check.reason,
        color: '#ff7878',
      });
    }
    return false;
  }

  if (check.cycleExisting) {
    check.cycleExisting.dir = dir !== undefined ? dir : nextGlyphDir(check.cycleExisting.dir);
    const arrow = check.cycleExisting.dir === -1 ? '◀' : check.cycleExisting.dir === 1 ? '▶' : '⇄';
    pushVfx(state, 'floating_text', cx, cy - 12, 0.55, {
      vy: -14,
      text: `${glyph.toUpperCase()} ${arrow}`,
      color: '#ffe066',
    });
    pushAudio(state, 'choppa');
    return true;
  }

  state.toys[glyph] -= 1;
  const g: WarGlyph = {
    id: state.nextEntityId++,
    glyph,
    col,
    row,
    dir: TOY_META[glyph].directional ? (dir ?? 0) : 0,
    placedAt: state.time,
  };
  state.glyphs.push(g);
  pushVfx(state, 'muzzle_spark', cx, cy, 0.25);
  pushAudio(state, 'choppa');
  return true;
}

/** Remove the most recently placed unfired War-Glyph and refund its charge. */
export function undoLastGlyph(state: GameState): boolean {
  if (state.phase !== 'playing' || state.glyphs.length === 0) return false;
  const removed = state.glyphs.pop();
  if (!removed) return false;
  state.toys[removed.glyph] += 1;
  const { x: cx, y: cy } = tileCenter(removed.col, removed.row);
  pushVfx(state, 'floating_text', cx, cy - 10, 0.65, {
    vy: -14,
    text: 'UNDO!',
    color: '#9fd8ff',
  });
  pushAudio(state, 'choppa');
  return true;
}

function executeGlyphOnOrc(state: GameState, g: WarGlyph, orc: OrcEntity): boolean {
  const { x: cx } = tileCenter(g.col, g.row);

  switch (g.glyph) {
    case 'rokkit': {
      if (orc.hasRokkit) return false;
      orc.hasRokkit = true;
      orc.safeLanding = true;
      if (orc.state === 'falling') {
        orc.state = 'gliding';
      }
      pushVfx(state, 'flame_puff', orc.x, orc.y - 10, 0.35);
      pushVfx(state, 'floating_text', orc.x, orc.y - 22, 0.9, {
        vy: -20,
        text: 'ROKKIT-BOY!!',
        color: '#ffad42',
      });
      pushAudio(state, 'rokkit_whoosh');
      return true;
    }

    case 'nob': {
      if (orc.state === 'nob') return false;
      orc.x = cx;
      // Snap cleanly down to floor if drilling into a holding pit
      for (let down = 0; down <= 12; down++) {
        if (isSolid(state.terrain, orc.x, orc.y + down)) {
          orc.y = Math.floor(orc.y + down);
          break;
        }
      }
      orc.state = 'nob';
      orc.vx = 0;
      orc.vy = 0;
      orc.burnaTimer = 0;
      orc.squigFuse = 0;
      pushVfx(state, 'muzzle_spark', orc.x + orc.dir * 6, orc.y - 10, 0.3);
      pushVfx(state, 'floating_text', orc.x, orc.y - 22, 0.85, {
        vy: -18,
        text: 'HOLD DA LINE!!',
        color: '#ffd166',
      });
      pushAudio(state, 'shield_clang');
      return true;
    }

    case 'junk': {
      const dir: 1 | -1 = g.dir !== 0 ? g.dir : orc.dir;
      orc.dir = dir;
      const res = buildIndoorJunk(state.terrain, g.col, g.row, TILE_SIZE, dir);
      // Lift any friendly Boy standing inside the newly poured ramp onto its top surface!
      if (res.placed > 0) {
        for (const o of state.orcs) {
          if (!o.alive || o.state === 'nob') continue;
          if (
            o.x >= res.minX - 2 &&
            o.x <= res.maxX + 2 &&
            o.y >= res.minY &&
            o.y <= res.maxY + 6
          ) {
            for (let lift = 0; lift < TILE_SIZE * 3 + 12; lift++) {
              if (!isSolid(state.terrain, o.x, o.y - lift - 2)) {
                o.y = Math.max(12, o.y - lift);
                break;
              }
            }
          }
        }
        // Bury any Trooper, Warden, or Laser Turret inside the poured scrap footprint!
        for (const e of state.enemies) {
          if (!e.alive || e.kind === 'reactor_core' || e.kind === 'void_maw') continue;
          if (
            e.x + e.width * 0.4 >= res.minX &&
            e.x - e.width * 0.4 <= res.maxX &&
            e.y >= res.minY - 6 &&
            e.y - e.height <= res.maxY + 6
          ) {
            killBinaryEnemy(state, e, 'junk');
          }
        }
      }
      const midX = res.placed > 0 ? (res.minX + res.maxX) * 0.5 : cx;
      const midY = res.placed > 0 ? res.minY : orc.y - 12;
      pushVfx(state, 'explosion_small', midX, midY, 0.45, { radius: 22 });
      pushVfx(state, 'floating_text', midX, midY - 12, 0.95, {
        vy: -20,
        text: res.kind === 'bridge' ? 'SCRAP BRIDGE!!' : 'SCRAP RAMP!!',
        color: '#ffe066',
      });
      pushAudio(state, 'junk_slam');
      state.screenShake = Math.max(state.screenShake, 0.22);
      return true;
    }

    case 'burna': {
      if (orc.state === 'burna') return false;
      if (g.dir !== 0) orc.dir = g.dir;
      // If cancelling a drill mid-pit, snap cleanly to pit floor!
      if (orc.state === 'drilling') {
        for (let down = 0; down <= 12; down++) {
          if (isSolid(state.terrain, orc.x, orc.y + down)) {
            orc.y = Math.floor(orc.y + down);
            break;
          }
        }
      }
      orc.state = 'burna';
      orc.burnaTimer = BURNA_MAX_TIME;
      orc.burnaDist = 0;
      orc.burnaCarvedAny = false;
      pushVfx(state, 'flame_puff', orc.x + orc.dir * 12, orc.y - 10, 0.35, { dir: orc.dir });
      pushVfx(state, 'floating_text', orc.x, orc.y - 22, 0.85, {
        vy: -18,
        text: 'BURNA-BREACH!!',
        color: '#ffb74d',
      });
      pushAudio(state, 'burna');
      return true;
    }

    case 'drill': {
      if (orc.state === 'drilling') return false;
      const matBelow = getCell(state.terrain, cx, orc.y + 1);
      const matBelow2 = getCell(state.terrain, cx, orc.y + 4);
      if (!canCarveMat(matBelow, 1) && !canCarveMat(matBelow2, 1)) {
        return false;
      }
      orc.x = cx;
      orc.state = 'drilling';
      orc.drillDepth = 0;
      orc.vx = 0;
      orc.vy = 0;
      pushVfx(state, 'muzzle_spark', orc.x, orc.y, 0.3);
      pushVfx(state, 'floating_text', orc.x, orc.y - 22, 0.85, {
        vy: -18,
        text: 'STOMPA-DRILL!!',
        color: '#ffe066',
      });
      pushAudio(state, 'drill_buzz');
      return true;
    }

    case 'squig': {
      if (orc.state === 'squig') return false;
      orc.state = 'squig';
      orc.squigFuse = SQUIG_FUSE;
      pushVfx(state, 'floating_text', orc.x, orc.y - 22, 0.85, {
        vy: -20,
        text: 'SQUIG-BOMB!!',
        color: '#ff5252',
      });
      pushAudio(state, 'squig_squeal');
      return true;
    }
  }
}

function stepGlyphs(state: GameState): void {
  if (state.glyphs.length === 0) return;

  const remaining: WarGlyph[] = [];
  for (const g of state.glyphs) {
    const x0 = g.col * TILE_SIZE;
    const x1 = x0 + TILE_SIZE;
    const y0 = g.row * TILE_SIZE;
    const y1 = y0 + TILE_SIZE;

    // Deterministic lowest-id Boy whose body center enters this tile!
    let candidate: OrcEntity | null = null;
    for (const orc of state.orcs) {
      if (!orc.alive) continue;
      if (orc.lastGlyphId === g.id) continue;

      const bodyX = orc.x;
      const bodyY = orc.y - 12;
      // Drilling Boy triggers a stopper glyph below him once his feet finish carving the full 42px block!
      const inTile =
        orc.state === 'drilling' && g.glyph !== 'drill'
          ? bodyX >= x0 + 2 && bodyX <= x1 - 2 && orc.y >= y1 - 4 && orc.y <= y1 + 6
          : bodyX >= x0 + 2 && bodyX <= x1 - 2 && bodyY >= y0 && bodyY <= y1;
      if (!inTile) continue;

      // Airborne rule: only ROKKIT fires on falling/gliding Boyz
      const airborne =
        orc.state === 'falling' || orc.state === 'gliding' || orc.state === 'climbing';
      if (airborne && g.glyph !== 'rokkit') continue;

      // Nob rule: only DRILL or SQUIG fires on a standing Nob
      if (orc.state === 'nob' && g.glyph !== 'drill' && g.glyph !== 'squig') continue;

      // Skip rule: never fire on a Boy who already has this exact ability/state
      if (g.glyph === 'rokkit' && orc.hasRokkit) continue;
      if (g.glyph === 'nob' && orc.state === 'nob') continue;
      if (g.glyph === 'burna' && orc.state === 'burna') continue;
      if (g.glyph === 'drill' && orc.state === 'drilling') continue;
      if (g.glyph === 'squig' && orc.state === 'squig') continue;

      // For DRILL, require standing over carvable terrain
      if (g.glyph === 'drill') {
        const cx = x0 + TILE_SIZE * 0.5;
        if (
          !canCarveMat(getCell(state.terrain, cx, orc.y + 1), 1) &&
          !canCarveMat(getCell(state.terrain, cx, orc.y + 4), 1)
        ) {
          continue;
        }
      }

      if (!candidate || orc.id < candidate.id) {
        candidate = orc;
      }
    }

    if (candidate && executeGlyphOnOrc(state, g, candidate)) {
      candidate.lastGlyphId = g.id;
      // Glyph is now spent (removed from state.glyphs)!
    } else {
      remaining.push(g);
    }
  }

  state.glyphs = remaining;
}

export function detonateSquig(state: GameState, orcId: number): boolean {
  const orc = state.orcs.find((o) => o.id === orcId && o.alive);
  if (!orc) return false;
  const bx = orc.x;
  const by = orc.y - 12;
  orc.alive = false;
  state.orcsLost += 1;

  const seed = state.stage.id * 997 + Math.floor(bx * 7 + by * 13);
  carveCircle(state.terrain, bx, by, SQUIG_BLAST_R, 2, seed);
  triggerStalactitesNear(state, bx, by, SQUIG_BLAST_R);

  pushVfx(state, 'explosion_big', bx, by, 0.65, { radius: SQUIG_BLAST_R });
  pushVfx(state, 'shockwave_ring', bx, by, 0.48, { radius: SQUIG_BLAST_R + 10 });
  pushVfx(state, 'floating_text', bx, by - 18, 0.9, {
    vy: -24,
    text: 'KABOOM!!',
    color: '#ff784f',
  });
  pushAudio(state, 'explosion_big');
  state.screenShake = Math.max(state.screenShake, 0.38);

  // Destroy ALL non-core binary enemies within blast radius (including Reinforced Bunkers & Walkers!)
  for (const enemy of state.enemies) {
    if (!enemy.alive || enemy.kind === 'reactor_core' || enemy.kind === 'void_maw') continue;
    const d = Math.hypot(enemy.x - bx, enemy.y - enemy.height * 0.5 - by);
    if (d <= SQUIG_BLAST_R + Math.max(enemy.width, enemy.height) * 0.45) {
      killBinaryEnemy(state, enemy, 'squig');
    }
  }
  return true;
}

// ---------------------------------------------------------------------------
// SIMULATION STEP (100% DETERMINISTIC)
// ---------------------------------------------------------------------------

function breachCore(state: GameState, orc: OrcEntity, targetX: number, targetY: number): void {
  orc.alive = false;
  orc.breached = true;
  state.orcsBreached += 1;
  pushVfx(state, 'muzzle_spark', targetX, targetY - 18, 0.35);
  pushVfx(state, 'floating_text', targetX, targetY - 36, 0.9, {
    vy: -22,
    text: `GLORY ${state.orcsBreached}/${state.stage.breachQuota}!`,
    color: '#72ff8a',
  });
  pushAudio(state, 'core_breach');
}

function stepOrcs(state: GameState, dt: number): void {
  const { terrain } = state;
  const newClones: OrcEntity[] = [];

  for (const orc of state.orcs) {
    if (!orc.alive) continue;
    orc.animTime += dt;
    if (orc.shieldFlash > 0) orc.shieldFlash = Math.max(0, orc.shieldFlash - dt);

    for (const key of Object.keys(orc.contraptionCd)) {
      const id = Number(key);
      const rem = (orc.contraptionCd[id] ?? 0) - dt;
      orc.contraptionCd[id] = rem <= 0 ? 0 : rem;
    }

    // 1. Lava / bottom pit check
    if (
      orc.y >= terrain.height - 2 ||
      isHazard(terrain, orc.x, orc.y) ||
      isHazard(terrain, orc.x, orc.y - 4)
    ) {
      killOrc(state, orc, 'lava');
      continue;
    }

    // 2. Check Reactor Core / Vulnerable Void-Maw Breach Goal & Power Switches!
    let finished = false;
    for (const e of state.enemies) {
      if (!e.alive) continue;
      if (e.kind === 'reactor_core') {
        if (Math.abs(orc.x - e.x) <= 22 && orc.y >= e.y - 38 && orc.y <= e.y + 8) {
          breachCore(state, orc, e.x, e.y);
          finished = true;
          break;
        }
      } else if (e.kind === 'void_maw' && e.bossVulnerable) {
        if (Math.abs(orc.x - e.x) <= 36 && orc.y >= e.y - 52 && orc.y <= e.y + 8) {
          breachCore(state, orc, e.x, e.y);
          finished = true;
          break;
        }
      } else if (e.kind === 'power_switch') {
        if (Math.abs(orc.x - e.x) <= 18 && Math.abs(orc.y - e.y) <= 22) {
          killBinaryEnemy(state, e, 'switch');
        }
      }
    }
    if (finished || !orc.alive) continue;

    // 3. Contraption interactions
    let deadOrWarped = false;
    for (const c of state.contraptions) {
      if (!c.active) continue;

      if (c.kind === 'laser_gate') {
        const inX = Math.abs(orc.x - c.x) <= c.width * 0.5 + 3;
        const inY = orc.y - 6 >= c.y - c.height && orc.y - 6 <= c.y;
        if (inX && inY) {
          killOrc(state, orc, 'laser');
          deadOrWarped = true;
          break;
        }
        continue;
      }

      if (c.kind === 'one_way') {
        const allowed = c.dir ?? 1;
        const inX = Math.abs(orc.x - c.x) <= c.width * 0.5 + 4;
        const inY = orc.y - 6 >= c.y - c.height && orc.y - 6 <= c.y + 4;
        if (inX && inY && orc.dir !== allowed && orc.state !== 'nob') {
          orc.dir = allowed;
          orc.x = c.x + allowed * (c.width * 0.5 + 5);
        }
        continue;
      }

      if (c.kind === 'loot_crate') {
        const d = Math.hypot(orc.x - c.x, orc.y - 10 - (c.y - c.height * 0.5));
        if (d <= 22) {
          c.active = false;
          const rewardToy = c.rewardToy ?? 'rokkit';
          const rewardCount = c.rewardCount ?? 1;
          state.toys[rewardToy] += rewardCount;
          state.cratesCollected += 1;
          pushVfx(state, 'klona_pop', c.x, c.y - 10, 0.45);
          pushVfx(state, 'floating_text', c.x, c.y - 22, 1.0, {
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
        if (
          cd <= 0 &&
          orc.state !== 'nob' &&
          Math.abs(orc.x - c.x) <= c.width * 0.5 + 5 &&
          Math.abs(orc.y - c.y) <= 10
        ) {
          orc.contraptionCd[c.id] = 0.5;
          orc.vx = c.vx ?? orc.dir * 82;
          orc.vy = c.vy ?? -220;
          orc.y = Math.min(orc.y, c.y - 4);
          orc.state = 'falling';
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
        const inX = Math.abs(orc.x - c.x) <= c.width * 0.5 + 5;
        const inY = orc.y >= c.y - c.height && orc.y <= c.y + 6;
        if (
          cd <= 0 &&
          orc.state !== 'nob' &&
          inX &&
          inY &&
          state.orcs.length + newClones.length < 56
        ) {
          orc.contraptionCd[c.id] = 3.5;
          const clone: OrcEntity = {
            ...orc,
            id: state.nextEntityId++,
            x: Math.max(8, Math.min(terrain.width - 8, orc.x + orc.dir * 10)),
            y: Math.max(12, orc.y - 1),
            // Clone gets slight extra fuse if cloned as a lit Squig so it walks past the first crater!
            squigFuse: orc.state === 'squig' ? orc.squigFuse + 0.55 : orc.squigFuse,
            contraptionCd: { ...orc.contraptionCd, [c.id]: 3.5 },
          };
          newClones.push(clone);
          state.orcsCloned += 1;
          c.pulseTimer = 0.5;
          pushVfx(state, 'klona_pop', c.x, c.y - c.height * 0.5, 0.5);
          pushVfx(state, 'floating_text', c.x, c.y - c.height - 6, 0.85, {
            vy: -20,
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
        if (cd <= 0 && orc.state !== 'nob' && inX && inY) {
          const dest = state.contraptions.find(
            (other) =>
              other.kind === 'tellyporta' &&
              other.id !== c.id &&
              other.linkId === c.linkId &&
              other.active,
          );
          if (dest) {
            orc.contraptionCd[c.id] = 1.0;
            orc.contraptionCd[dest.id] = 1.0;
            orc.x = dest.x;
            orc.y = dest.y - 2;
            orc.fallStartY = orc.y;
            if (dest.dir !== undefined) orc.dir = dest.dir;
            c.pulseTimer = 0.45;
            dest.pulseTimer = 0.45;
            pushVfx(state, 'portal_flash', c.x, c.y - c.height * 0.5, 0.4);
            pushVfx(state, 'portal_flash', dest.x, dest.y - dest.height * 0.5, 0.4);
            pushAudio(state, 'portal_warp');
          }
        }
      }
    }
    if (deadOrWarped || !orc.alive) continue;

    // 4. State-specific deterministic physics
    if (orc.state === 'nob') {
      // If floor beneath Shield-Nob is drilled/blasted away, he resumes walking!
      const supported = isSolid(terrain, orc.x, orc.y + 1);
      if (!supported) {
        orc.state = 'falling';
        orc.vx = 0;
        orc.vy = 0;
        orc.fallStartY = orc.y;
        pushVfx(state, 'floating_text', orc.x, orc.y - 20, 0.85, {
          vy: -18,
          text: 'FREED!!',
          color: '#72ff8a',
        });
      }
      continue;
    }

    if (orc.state === 'squig') {
      orc.squigFuse -= dt;
      if (orc.squigFuse <= 0) {
        detonateSquig(state, orc.id);
        continue;
      }
    }

    if (orc.state === 'drilling') {
      // Jackhammer straight down through SOFT / GLASS / RUBBLE (exact 42px block column!)
      const stepDown = DRILL_SPEED * dt;
      const carveDepth = Math.ceil(stepDown + 1);
      const col = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(orc.x / TILE_SIZE)));
      const colCenter = col * TILE_SIZE + TILE_SIZE * 0.5 - 0.5;
      const res = carveVerticalDrill(
        terrain,
        colCenter,
        orc.y - 1,
        TILE_SIZE * 0.5 - 1,
        carveDepth,
      );
      if (Math.floor((orc.animTime + dt) * 10) !== Math.floor(orc.animTime * 10)) {
        pushVfx(state, 'muzzle_spark', orc.x, orc.y + 1, 0.2);
      }
      if (res.hitHard && res.removed === 0) {
        orc.state = 'charging';
        pushVfx(state, 'floating_text', orc.x, orc.y - 20, 0.75, {
          vy: -16,
          text: 'STEEL!',
          color: '#ffd166',
        });
        continue;
      }
      orc.y += stepDown;
      orc.drillDepth += stepDown;

      // Probe below freshly carved slice to detect breaking through a floor into open air!
      const probeY = orc.y + 4;
      const floorBelow =
        isSolid(terrain, colCenter, probeY) ||
        isSolid(terrain, colCenter - 12, probeY) ||
        isSolid(terrain, colCenter + 12, probeY);
      if (!floorBelow) {
        carveVerticalDrill(terrain, colCenter, orc.y - 1, TILE_SIZE * 0.5 - 1, 5);
        orc.state = 'falling';
        orc.vx = 0;
        orc.vy = 22;
        orc.fallStartY = orc.y;
      }
      continue;
    }

    if (orc.state === 'climbing') {
      const ny = orc.y - CLIMB_SPEED * dt;
      if (Math.floor((orc.animTime + dt) * 16) !== Math.floor(orc.animTime * 16)) {
        pushVfx(state, 'flame_puff', orc.x, orc.y - 2, 0.2);
      }

      // Shatter GLASS panes directly overhead/ahead!
      if (getCell(terrain, orc.x, ny - 14) === MAT_GLASS) {
        shatterGlassCircle(terrain, orc.x, ny - 14, 16);
        pushVfx(state, 'muzzle_spark', orc.x, ny - 14, 0.25);
      }

      // Hit ceiling or overhang -> bounce back and retro-glide down safely!
      if (ny <= 16 || isSolid(terrain, orc.x, ny - 15)) {
        orc.dir = orc.dir === 1 ? -1 : 1;
        orc.state = 'gliding';
        orc.vx = orc.dir * 20;
        orc.vy = 20;
        orc.fallStartY = orc.y;
        orc.safeLanding = true;
        continue;
      }

      orc.y = ny;
      const wallAheadHead = isSolid(terrain, orc.x + orc.dir * 6, orc.y - 10);
      const wallAheadMid = isSolid(terrain, orc.x + orc.dir * 6, orc.y - 4);
      const ledgeFoot = isSolid(terrain, orc.x + orc.dir * 6, orc.y + 4);
      if (!wallAheadHead && !wallAheadMid && ledgeFoot) {
        orc.x = Math.max(8, Math.min(terrain.width - 8, orc.x + orc.dir * 6));
        orc.state = 'charging';
        orc.fallStartY = orc.y;
        for (let down = 0; down <= 6; down++) {
          if (isSolid(terrain, orc.x, orc.y + down)) {
            orc.y = Math.floor(orc.y + down);
            break;
          }
        }
      } else if (!wallAheadHead && !wallAheadMid && !ledgeFoot) {
        orc.state = 'gliding';
        orc.vx = orc.dir * 22;
        orc.vy = 10;
        orc.fallStartY = orc.y;
        orc.safeLanding = true;
      }
      continue;
    }

    if (orc.state === 'falling' || orc.state === 'gliding') {
      // Auto-deploy Rokkit retro-thrusters on drops > 16px!
      if (orc.hasRokkit && orc.vy > 0 && orc.y - orc.fallStartY > 16) {
        orc.state = 'gliding';
        orc.safeLanding = true;
      }

      if (orc.state === 'gliding') {
        orc.vy = GLIDE_SPEED;
        if (Math.floor((orc.animTime + dt) * 12) !== Math.floor(orc.animTime * 12)) {
          pushVfx(state, 'flame_puff', orc.x, orc.y - 4, 0.18);
        }
      } else {
        orc.vy = Math.min(340, orc.vy + GRAVITY * dt);
      }

      if (orc.vy < 0) {
        orc.fallStartY = Math.min(orc.fallStartY, orc.y);
      }

      const nextX = orc.x + orc.vx * dt;
      const nextY = orc.y + orc.vy * dt;

      if (nextX <= 4 || nextX >= terrain.width - 4 || isSolid(terrain, nextX, orc.y - 8)) {
        orc.vx = -orc.vx * 0.25;
        if (Math.abs(orc.vx) > 4) orc.dir = orc.vx >= 0 ? 1 : -1;
      } else {
        orc.x = nextX;
      }

      // Drop-squish any Trooper, Warden, or Laser Turret directly beneath a falling Boy!
      if (orc.vy > 30) {
        for (const e of state.enemies) {
          if (!e.alive) continue;
          if (e.kind === 'trooper' || e.kind === 'warden' || e.kind === 'laser_turret') {
            if (
              Math.abs(orc.x - e.x) <= e.width * 0.5 + 8 &&
              nextY >= e.y - e.height &&
              orc.y <= e.y
            ) {
              killBinaryEnemy(state, e, 'flank');
            }
          }
        }
      }

      // Substep ground check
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
          if (!orc.safeLanding && !orc.hasRokkit && fallDist > FALL_SPLAT_HEIGHT) {
            const blocks = Math.max(4, Math.round(fallDist / TILE_SIZE));
            killOrc(state, orc, 'splat', blocks);
          } else {
            orc.state = orc.squigFuse > 0 ? 'squig' : 'charging';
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
      }
      continue;
    }

    // Grounded states: charging, burna, squig
    if (orc.state === 'burna') {
      orc.burnaTimer -= dt;
      // Carve 1-block-tall (34px) horizontal tunnel strictly above boots (y - 35 .. y - 1)
      const res = carveHorizontalJet(terrain, orc.x + orc.dir * 3, orc.y - 18, orc.dir, 26, 17);
      if (res.removed > 0) orc.burnaCarvedAny = true;
      if (Math.floor((orc.animTime + dt) * 11) !== Math.floor(orc.animTime * 11)) {
        pushVfx(state, 'flame_puff', orc.x + orc.dir * 16, orc.y - 12, 0.22, { dir: orc.dir });
      }
      // Roast Troopers, Sensor Turrets & Shield Wardens in front (ignores frontal shield!)
      for (const e of state.enemies) {
        if (!e.alive) continue;
        if (e.kind === 'trooper' || e.kind === 'warden' || e.kind === 'laser_turret') {
          const dx = (e.x - orc.x) * orc.dir;
          const dy = Math.abs(e.y - orc.y);
          if (dx >= -4 && dx <= 38 && dy <= 28) {
            killBinaryEnemy(state, e, 'burna');
          }
        }
      }
      if (
        (res.hitHard && res.removed === 0) ||
        orc.burnaTimer <= 0 ||
        orc.burnaDist >= BURNA_MAX_DIST
      ) {
        orc.state = 'charging';
      }
    }

    // Shield-Nob Blocker bounce check!
    let bouncedByNob = false;
    for (const other of state.orcs) {
      if (!other.alive || other.id === orc.id || other.state !== 'nob') continue;
      const dx = other.x - orc.x;
      if (Math.abs(dx) <= 9 && Math.abs(other.y - orc.y) <= 18) {
        if (dx * orc.dir > 0 || Math.abs(dx) < 3) {
          orc.dir = dx >= 0 ? -1 : 1;
          orc.x = other.x + orc.dir * 10;
          bouncedByNob = true;
          break;
        }
      }
    }
    if (bouncedByNob) continue;

    // Binary enemy contact check (Shield Warden hostile-blocker bounce OR rear flank krump!)
    let bouncedByWarden = false;
    for (const e of state.enemies) {
      if (!e.alive) continue;
      if (e.kind === 'warden') {
        const dx = e.x - orc.x;
        if (Math.abs(dx) <= 14 && Math.abs(e.y - orc.y) <= 18) {
          const hittingFront = (e.dir === -1 && orc.x < e.x) || (e.dir === 1 && orc.x > e.x);
          if (hittingFront) {
            orc.dir = e.dir;
            orc.x = e.x + e.dir * 15;
            pushVfx(state, 'muzzle_spark', e.x + e.dir * 8, e.y - 12, 0.22);
            pushVfx(state, 'floating_text', e.x, e.y - 26, 0.65, {
              vy: -16,
              text: 'CLANG!',
              color: '#9fd8ff',
            });
            pushAudio(state, 'shield_clang');
            bouncedByWarden = true;
            break;
          } else {
            killBinaryEnemy(state, e, 'flank');
          }
        }
      } else if (e.kind === 'trooper') {
        const dx = e.x - orc.x;
        if (Math.abs(dx) <= 12 && Math.abs(e.y - orc.y) <= 18) {
          const fromBehind = (e.dir === -1 && orc.x > e.x) || (e.dir === 1 && orc.x < e.x);
          if (fromBehind) {
            killBinaryEnemy(state, e, 'flank');
          }
        }
      }
    }
    if (bouncedByWarden) continue;

    // Grounded horizontal movement + slope climb + wall check
    const speed =
      orc.state === 'squig' ? SQUIG_SPEED : orc.state === 'burna' ? BURNA_SPEED : WALK_SPEED;
    const stepX = speed * dt;
    const nextX = orc.x + orc.dir * stepX;

    let stepped = false;
    if (nextX > 4 && nextX < terrain.width - 4) {
      for (let up = 0; up <= MAX_STEP_UP; up++) {
        const testY = orc.y - up;
        const headClear =
          !isSolid(terrain, nextX, testY - 14) && !isSolid(terrain, nextX, testY - 7);
        const footClear = !isSolid(terrain, nextX, testY - 1);
        if (headClear && footClear) {
          orc.x = nextX;
          orc.y = testY;
          if (orc.state === 'burna') orc.burnaDist += stepX;
          stepped = true;
          break;
        }
      }
    }

    if (!stepped) {
      // Lit Squig-Bomber presses right against the wall/bulkhead instead of bouncing away from his target!
      if (orc.state === 'squig') {
        continue;
      }
      // Rokkit-Trailblazer auto-climbs interior vertical walls (bounces off outer tower border cols 0 & 7!)
      if (
        orc.hasRokkit &&
        orc.state === 'charging' &&
        nextX > TILE_SIZE + 2 &&
        nextX < terrain.width - TILE_SIZE - 2
      ) {
        orc.state = 'climbing';
        pushVfx(state, 'flame_puff', orc.x, orc.y - 6, 0.25);
        pushAudio(state, 'rokkit_whoosh');
        continue;
      }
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
      orc.state = 'falling';
      orc.vx = orc.dir * 14;
      orc.vy = 0;
      orc.fallStartY = orc.y;
    }
  }

  for (const clone of newClones) {
    state.orcs.push(clone);
  }
}

function stepEnemies(state: GameState, dt: number): void {
  const { terrain } = state;

  for (const enemy of state.enemies) {
    if (!enemy.alive) continue;
    enemy.animTime += dt;
    if (enemy.attackAnim > 0) enemy.attackAnim = Math.max(0, enemy.attackAnim - dt);
    if (enemy.fireCooldown > 0) enemy.fireCooldown -= dt;
    if (enemy.bossStunTimer && enemy.bossStunTimer > 0) {
      enemy.bossStunTimer = Math.max(0, enemy.bossStunTimer - dt);
    }

    // Gravity for mobile ground units if floor underneath is drilled/blasted away!
    if (enemy.kind === 'trooper' || enemy.kind === 'warden' || enemy.kind === 'siege_walker') {
      if (!isSolid(terrain, enemy.x, enemy.y + 1)) {
        enemy.y += 160 * dt;
        if (enemy.y >= terrain.height - 2 || isHazard(terrain, enemy.x, enemy.y)) {
          killBinaryEnemy(state, enemy, 'stalactite');
          continue;
        }
      }
    }

    // Patrol for Troopers / Wardens / Walkers
    if (
      (enemy.kind === 'trooper' || enemy.kind === 'warden' || enemy.kind === 'siege_walker') &&
      enemy.patrolMinX !== undefined &&
      enemy.patrolMaxX !== undefined
    ) {
      const spd = enemy.kind === 'siege_walker' ? 14 : enemy.kind === 'warden' ? 16 : 22;
      const nx = enemy.x + enemy.dir * spd * dt;
      if (nx < enemy.patrolMinX || nx > enemy.patrolMaxX || isSolid(terrain, nx, enemy.y - 8)) {
        enemy.dir = enemy.dir === 1 ? -1 : 1;
      } else if (isSolid(terrain, nx, enemy.y + 2)) {
        enemy.x = nx;
      } else {
        enemy.dir = enemy.dir === 1 ? -1 : 1;
      }
    }

    // Binary Laser Sightline Check
    const canZap =
      enemy.kind === 'trooper' ||
      enemy.kind === 'laser_turret' ||
      enemy.kind === 'bunker' ||
      enemy.kind === 'siege_walker' ||
      (enemy.kind === 'void_maw' && !enemy.bossVulnerable && (enemy.bossStunTimer ?? 0) <= 0);

    if (canZap && enemy.sightRange > 0 && enemy.fireCooldown <= 0) {
      const gunX = enemy.x + enemy.dir * (enemy.width * 0.45);
      const gunY = enemy.y - enemy.height * 0.48;

      let hitOrc: OrcEntity | null = null;
      let hitDist = enemy.sightRange;
      for (const orc of state.orcs) {
        if (!orc.alive) continue;
        const dx = (orc.x - gunX) * enemy.dir;
        const dy = Math.abs(orc.y - 10 - gunY);
        if (dx > 0 && dx <= hitDist && dy <= 18) {
          if (hasLineOfSight(terrain, gunX, gunY, orc.x, orc.y - 10)) {
            hitDist = dx;
            hitOrc = orc;
          }
        }
      }

      if (hitOrc) {
        enemy.attackAnim = 0.22;
        enemy.fireCooldown = enemy.kind === 'void_maw' ? 0.9 : 0.42;
        pushVfx(state, 'laser_beam', gunX, gunY, 0.18, {
          x2: hitOrc.x,
          y2: hitOrc.y - 10,
          color: enemy.kind === 'void_maw' ? '#6eff9d' : '#ff3d68',
        });

        // Shield-Nob Blocker tanks enemy laser fire forever!
        if (hitOrc.state === 'nob') {
          hitOrc.shieldFlash = 0.22;
          pushVfx(state, 'muzzle_spark', hitOrc.x - enemy.dir * 6, hitOrc.y - 10, 0.2);
          pushAudio(state, 'shield_clang');
        } else {
          killOrc(state, hitOrc, 'laser');
          pushAudio(state, 'dakka');
        }
      }
    }
  }
}

function stepStalactites(state: GameState, dt: number): void {
  const { terrain } = state;

  for (const c of state.contraptions) {
    if (c.pulseTimer > 0) c.pulseTimer = Math.max(0, c.pulseTimer - dt);
    if (c.kind !== 'stalactite' || !c.active) continue;

    if (!c.falling) {
      // Falls when ceiling anchor pixel directly above stalactite is drilled or blasted away!
      if (!isSolid(terrain, c.x, c.y - 2)) {
        c.falling = true;
        c.fallVy = 30;
        pushVfx(state, 'floating_text', c.x, c.y + 8, 0.85, {
          vy: -14,
          text: 'TIMBER!!',
          color: '#ffe066',
        });
      }
      continue;
    }

    c.fallVy = Math.min(360, (c.fallVy ?? 40) + GRAVITY * 1.15 * dt);
    c.y += c.fallVy * dt;

    for (const e of state.enemies) {
      if (!e.alive || e.kind === 'reactor_core') continue;
      if (
        Math.abs(c.x - e.x) <= e.width * 0.5 + 22 &&
        c.y + c.height >= e.y - e.height &&
        c.y <= e.y
      ) {
        killBinaryEnemy(state, e, 'stalactite');
        c.active = false;
        pushVfx(state, 'explosion_big', c.x, c.y + c.height * 0.5, 0.6);
        pushAudio(state, 'explosion_big');
        state.screenShake = Math.max(state.screenShake, 0.4);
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
      carveCircle(terrain, c.x, c.y + c.height, 16, 1, state.stage.id * 71 + Math.floor(c.x));
      pushVfx(state, 'explosion_small', c.x, c.y + c.height, 0.5);
      pushAudio(state, 'explosion_small');
    }
  }
}

function finalizeOutcome(state: GameState): void {
  if (state.phase !== 'playing') return;

  // 1. Victory: Breach Quota reached!
  if (state.orcsBreached >= state.stage.breachQuota) {
    state.phase = 'victory';
    for (const e of state.enemies) {
      if (e.alive && (e.kind === 'reactor_core' || e.kind === 'void_maw')) {
        e.alive = false;
        pushVfx(state, 'explosion_big', e.x, e.y - e.height * 0.5, 0.75, { radius: 40 });
        pushVfx(state, 'nuke_ring', e.x, e.y - e.height * 0.5, 0.9, { radius: 64 });
      }
    }
    state.screenShake = 0.65;

    const hitPar =
      state.orcsBreached >= state.stage.parBreach || state.time <= state.stage.parTimeSec;
    const hitCrates = state.cratesTotal === 0 || state.cratesCollected >= state.cratesTotal;
    let stars: 1 | 2 | 3 = 1;
    if (hitPar && hitCrates) stars = 3;
    else if (hitPar || hitCrates) stars = 2;

    const quip =
      VICTORY_QUIPS[(state.stage.id - 1) % VICTORY_QUIPS.length] ?? 'GNARLY BREACH, BOYZ!!';
    state.result = {
      stageId: state.stage.id,
      victory: true,
      stars,
      breached: state.orcsBreached,
      breachQuota: state.stage.breachQuota,
      parBreach: state.stage.parBreach,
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

  // 2. Defeat: Timeout OR mathematically impossible to reach quota (unless active Klona-Vat + Boyz exist)
  const living = getLivingOrcCount(state);
  const hasActiveKlona = state.contraptions.some((c) => c.kind === 'klona_vat' && c.active);
  const wipedOut = state.orcsRemainingInPod <= 0 && living === 0;
  const hopeless =
    !hasActiveKlona &&
    state.orcsBreached + state.orcsRemainingInPod + living < state.stage.breachQuota;
  const timedOut = state.time >= state.stage.timeLimitSec;

  if (wipedOut || hopeless || timedOut) {
    state.phase = 'defeat';
    const quip = timedOut
      ? (DEFEAT_QUIPS[2] ?? 'TIME UP!!')
      : (DEFEAT_QUIPS[(state.stage.id - 1) % 2] ?? 'SHAMEFUL WIPEOUT!!');
    state.result = {
      stageId: state.stage.id,
      victory: false,
      stars: 0,
      breached: state.orcsBreached,
      breachQuota: state.stage.breachQuota,
      parBreach: state.stage.parBreach,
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
    const dt = Math.min(0.05, Math.max(0, rawDt));
    if (state.screenShake > 0) state.screenShake = Math.max(0, state.screenShake - dt);
    for (const v of state.vfx) v.age += dt;
    state.vfx = state.vfx.filter((v) => v.age < v.duration);
    return;
  }

  const dt = Math.min(0.04, Math.max(0, rawDt));
  if (dt <= 0) return;

  state.time += dt;
  state.simStep += 1;
  if (state.bannerTimer > 0) state.bannerTimer = Math.max(0, state.bannerTimer - dt);
  if (state.screenShake > 0) state.screenShake = Math.max(0, state.screenShake - dt);

  // Drop-Pod Spawner (respects HOLD / NORM / RUSH)
  if (state.podRate !== 'hold' && state.orcsRemainingInPod > 0) {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnOrcFromPod(state);
      state.spawnTimer = state.podRate === 'rush' ? RUSH_INTERVAL : state.stage.spawnInterval;
    }
  }

  stepGlyphs(state);
  stepOrcs(state, dt);
  stepEnemies(state, dt);
  stepStalactites(state, dt);

  for (const v of state.vfx) {
    v.age += dt;
    if (v.vx !== undefined) v.x += v.vx * dt;
    if (v.vy !== undefined) v.y += v.vy * dt;
  }
  state.vfx = state.vfx.filter((v) => v.age < v.duration);
  if (state.orcs.length > 52) {
    state.orcs = state.orcs.filter((o) => o.alive);
  }

  finalizeOutcome(state);
}
