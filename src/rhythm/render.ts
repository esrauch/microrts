/**
 * 100% Consistent Retro Metal Slug / Neo Geo Pixel-Art Renderer for Space Orc Rhythm Commander.
 *
 * Strict pixel discipline:
 * - Fixed `224px`-wide arcade retro framebuffer (exact 1:1 native art pixels for all 16 sheets
 *   under `public/art/rhythm/`: 224x224 scrolling biomes, 224x56 bastion horizons, 46-108px
 *   three-quarter sprites with 1px dark outlines, and scrolling battlefield props).
 * - Full arcade Combat Juice (kept strictly renderer-local so `src/rhythm/sim.ts` stays pure):
 *   * Synchronized muzzle flashes, fast pixel tracer volleys, and brass shell casings on STRIKE.
 *   * Crisp 1-frame solid-white Neo Geo enemy hit-flash + knockback recoil + pixel impact sparks.
 *   * Micro screen-shake scaled by hit weight (STRIKE < PARRY < SNIPE/CHAIN < OVERDRIVE/FINALE).
 *   * Smooth enemy slide-ins and retro flipbook fireball/smoke detonations on phrase transitions.
 *   * Rising glowing pixel embers & hotter war-drum shockwaves escalating with Heat.
 * - ALL QTE telegraphs, parry bolts, reticles, lightning chains, searchlight sweeps, and hazard
 *   stripes are rasterized INSIDE the 224px pixel buffer using integer pixel primitives.
 */
import type { PaintedArtBank } from '../render/art_bank';
import {
  getActiveStitchedPhrase,
  getChainNodeBeat,
  getCurrentStage,
  getOverdriveThreshold,
  hasBoon,
} from './sim';
import type { ActiveQteState, RhythmRunState } from './types';

export interface PlayfieldRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * Portrait playfield box: fills 100% width on phones; centers a crisp portrait
 * stage column on desktop widescreen so thumb/cursor geometry stays ergonomic.
 */
export function computePlayfieldRect(cssW: number, cssH: number): PlayfieldRect {
  const maxW = Math.min(cssW, Math.max(360, Math.round(cssH * 0.56)));
  const x = Math.round((cssW - maxW) / 2);
  return { x, y: 0, w: maxW, h: cssH };
}

let retroBuf: HTMLCanvasElement | null = null;
let retroCtx: CanvasRenderingContext2D | null = null;
let flashBuf: HTMLCanvasElement | null = null;
let flashCtx: CanvasRenderingContext2D | null = null;

function ensureRetroBuffer(w: number, h: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!retroBuf) {
    retroBuf = document.createElement('canvas');
    retroCtx = retroBuf.getContext('2d');
  }
  if (retroBuf.width !== w || retroBuf.height !== h) {
    retroBuf.width = w;
    retroBuf.height = h;
  }
  if (retroCtx) retroCtx.imageSmoothingEnabled = false;
  return retroCtx;
}

function ensureFlashBuffer(size: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!flashBuf) {
    flashBuf = document.createElement('canvas');
    flashCtx = flashBuf.getContext('2d');
  }
  if (flashBuf.width !== size || flashBuf.height !== size) {
    flashBuf.width = size;
    flashBuf.height = size;
  }
  if (flashCtx) flashCtx.imageSmoothingEnabled = false;
  return flashCtx;
}

// =============================================================================
// Renderer-Local Combat Juice State (purely visual — never mutates sim state!)
// =============================================================================

interface PixelTracer {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  color: string;
  core: string;
}

interface PixelSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  age: number;
  life: number;
  color: string;
  size: number;
}

interface PixelBoom {
  x: number;
  y: number;
  age: number;
  life: number;
  size: number;
  smoke: boolean;
}

interface HeatEmber {
  x: number;
  y: number;
  vy: number;
  vx: number;
  age: number;
  life: number;
  color: string;
  size: number;
}

interface JuiceState {
  seed: number;
  stageIndex: number;
  lastStageTime: number;
  lastPerfMs: number;
  lastBossHp: number;
  lastMorale: number;
  lastHits: number;
  lastMisses: number;
  lastPhraseId: string;
  lastOutpostRazed: boolean;
  shakeAmp: number;
  shakeTimer: number;
  shakeDur: number;
  enemyFlashTimer: number;
  enemyRecoilY: number;
  enemySlideOffset: number;
  muzzleFlashTimer: number;
  playerHitFlash: number;
  tracers: PixelTracer[];
  sparks: PixelSpark[];
  booms: PixelBoom[];
  embers: HeatEmber[];
  emberSpawnAccum: number;
  rngState: number;
}

const juice: JuiceState = {
  seed: -1,
  stageIndex: -1,
  lastStageTime: 0,
  lastPerfMs: 0,
  lastBossHp: 0,
  lastMorale: 100,
  lastHits: 0,
  lastMisses: 0,
  lastPhraseId: '',
  lastOutpostRazed: false,
  shakeAmp: 0,
  shakeTimer: 0,
  shakeDur: 0.15,
  enemyFlashTimer: 0,
  enemyRecoilY: 0,
  enemySlideOffset: 0,
  muzzleFlashTimer: 0,
  playerHitFlash: 0,
  tracers: [],
  sparks: [],
  booms: [],
  embers: [],
  emberSpawnAccum: 0,
  rngState: 0x13579bdf,
};

function juiceRand(): number {
  let x = juice.rngState | 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  juice.rngState = x;
  return ((x >>> 0) % 10000) / 10000;
}

function triggerShake(amp: number, dur: number): void {
  if (amp >= juice.shakeAmp || juice.shakeTimer <= 0.02) {
    juice.shakeAmp = Math.min(7, amp);
    juice.shakeTimer = dur;
    juice.shakeDur = dur;
  }
}

function spawnImpactSparks(
  cx: number,
  cy: number,
  count: number,
  palette: readonly string[],
): void {
  for (let i = 0; i < count; i++) {
    const angle = juiceRand() * Math.PI * 2;
    const speed = 28 + juiceRand() * 78;
    juice.sparks.push({
      x: cx + (juiceRand() - 0.5) * 14,
      y: cy + (juiceRand() - 0.5) * 10,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 22,
      gravity: 165,
      age: 0,
      life: 0.16 + juiceRand() * 0.2,
      color: palette[Math.floor(juiceRand() * palette.length)] ?? '#fef08a',
      size: juiceRand() > 0.55 ? 2 : 1,
    });
  }
  if (juice.sparks.length > 90) {
    juice.sparks.splice(0, juice.sparks.length - 90);
  }
}

function spawnShellCasings(cx: number, cy: number, count: number): void {
  for (let i = 0; i < count; i++) {
    juice.sparks.push({
      x: cx + (juiceRand() - 0.5) * 8,
      y: cy,
      vx: 22 + juiceRand() * 32,
      vy: -34 - juiceRand() * 24,
      gravity: 210,
      age: 0,
      life: 0.28 + juiceRand() * 0.14,
      color: i % 2 === 0 ? '#facc15' : '#d97706',
      size: 2,
    });
  }
}

function spawnVolleyTracers(
  laneCenterX: number,
  warbandY: number,
  targetY: number,
  rw: number,
  isParryCounter: boolean,
  raiderCount: number,
  hasGunner: boolean,
  highHeat: boolean,
): void {
  const color = isParryCounter ? '#38bdf8' : highHeat ? '#ef4444' : '#f97316';
  const core = isParryCounter ? '#e0f2fe' : '#fef9c3';
  const origins: Array<{ x: number; y: number }> = [
    { x: laneCenterX - 6, y: warbandY - 26 },
    { x: laneCenterX + 6, y: warbandY - 26 },
  ];
  for (let i = 0; i < Math.min(3, raiderCount); i++) {
    const side = i % 2 === 0 ? -1 : 1;
    origins.push({ x: laneCenterX + side * (24 + Math.floor(i / 2) * 10), y: warbandY - 18 });
  }
  if (hasGunner) {
    origins.push({ x: laneCenterX + 34, y: warbandY - 8 });
    origins.push({ x: laneCenterX + 36, y: warbandY - 12 });
  }

  for (const o of origins) {
    const tx = Math.max(24, Math.min(rw - 24, rw * 0.5 + (juiceRand() - 0.5) * 86));
    const dx = tx - o.x;
    const dy = targetY - o.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const speed = 340 + juiceRand() * 90;
    juice.tracers.push({
      x: o.x,
      y: o.y,
      vx: (dx / dist) * speed,
      vy: (dy / dist) * speed,
      age: 0,
      life: Math.max(0.08, dist / speed),
      color,
      core,
    });
  }
  if (juice.tracers.length > 48) {
    juice.tracers.splice(0, juice.tracers.length - 48);
  }
}

function updateJuice(
  run: RhythmRunState,
  rw: number,
  rh: number,
  phraseId: string,
  laneCenterX: number,
  warbandY: number,
  enemyTargetY: number,
  raiderCount: number,
  hasGunner: boolean,
): void {
  const nowMs = typeof performance !== 'undefined' ? performance.now() : 0;
  const reset = juice.seed !== run.seed || juice.stageIndex !== run.stageIndex;
  if (reset) {
    juice.seed = run.seed;
    juice.stageIndex = run.stageIndex;
    juice.lastStageTime = run.stageTime;
    juice.lastPerfMs = nowMs;
    juice.lastBossHp = run.bossHp;
    juice.lastMorale = run.morale;
    juice.lastHits = run.perfects + run.goods;
    juice.lastMisses = run.misses;
    juice.lastPhraseId = phraseId;
    juice.lastOutpostRazed = run.outpostRazed;
    juice.shakeAmp = 0;
    juice.shakeTimer = 0;
    juice.enemyFlashTimer = 0;
    juice.enemyRecoilY = 0;
    juice.enemySlideOffset = -44;
    juice.muzzleFlashTimer = 0;
    juice.playerHitFlash = 0;
    juice.tracers = [];
    juice.sparks = [];
    juice.booms = [];
    juice.embers = [];
    juice.emberSpawnAccum = 0;
    juice.rngState = run.seed ^ ((run.stageIndex + 1) * 0x9e3779b9) || 0x13579bdf;
    return;
  }

  let dt = run.stageTime - juice.lastStageTime;
  if (dt <= 0 || dt > 0.1) {
    const perfDt = juice.lastPerfMs > 0 ? (nowMs - juice.lastPerfMs) / 1000 : 1 / 60;
    dt = Math.max(0.001, Math.min(0.05, perfDt));
  }
  juice.lastStageTime = run.stageTime;
  juice.lastPerfMs = nowMs;

  // Detect hits (STRIKE / PARRY / QTE landed)
  const totalHits = run.perfects + run.goods;
  const hitDelta = totalHits - juice.lastHits;
  if (hitDelta > 0) {
    const isPerfectHit = run.drumPerfectFlash > 0.18;
    const isParryCounter = run.effects.some((e) => e.kind === 'guard_clang' && e.age < 0.08);
    juice.muzzleFlashTimer = 0.1;
    triggerShake(isParryCounter ? 2.4 : isPerfectHit ? 1.8 : 1.0, 0.11);
    spawnVolleyTracers(
      laneCenterX,
      warbandY,
      enemyTargetY,
      rw,
      isParryCounter,
      raiderCount,
      hasGunner,
      run.heat >= 70,
    );
    spawnShellCasings(laneCenterX + 8, warbandY - 14, hasGunner ? 4 : 2);
  }
  juice.lastHits = totalHits;

  // Detect Boss / Outpost HP damage -> white enemy hit-flash + knockback recoil + sparks!
  const hpDrop = juice.lastBossHp - run.bossHp;
  if (hpDrop > 0) {
    juice.enemyFlashTimer = hpDrop >= 35 ? 0.15 : 0.095;
    juice.enemyRecoilY = -Math.min(8, 2.5 + hpDrop * 0.12);
    const heavy = hpDrop >= 35;
    if (heavy) {
      triggerShake(4.8, 0.24);
      juice.booms.push({
        x: rw * 0.5 + (juiceRand() - 0.5) * 44,
        y: enemyTargetY - 6 + (juiceRand() - 0.5) * 14,
        age: 0,
        life: 0.36,
        size: 56,
        smoke: false,
      });
    }
    spawnImpactSparks(
      rw * 0.5 + (juiceRand() - 0.5) * 50,
      enemyTargetY - 4,
      heavy ? 18 : 8,
      heavy ? ['#ffffff', '#fef08a', '#f97316', '#ef4444'] : ['#fef08a', '#f97316', '#ffffff'],
    );
  }
  juice.lastBossHp = run.bossHp;

  // Detect player damage / miss -> red hit edge flash & thud shake
  if (run.morale < juice.lastMorale - 0.5 || run.misses > juice.lastMisses) {
    if (run.morale < juice.lastMorale - 0.5) {
      juice.playerHitFlash = 0.22;
      triggerShake(3.4, 0.18);
      spawnImpactSparks(laneCenterX, warbandY - 12, 10, ['#ef4444', '#fca5a5', '#facc15']);
    }
  }
  juice.lastMorale = run.morale;
  juice.lastMisses = run.misses;

  // Detect Phrase transitions or Outpost razed -> fireball detonations + smooth slide-in!
  const phraseChanged = phraseId !== '' && phraseId !== juice.lastPhraseId;
  const outpostJustRazed = run.outpostRazed && !juice.lastOutpostRazed;
  if (phraseChanged || outpostJustRazed) {
    const boomCount = outpostJustRazed ? 4 : 3;
    for (let i = 0; i < boomCount; i++) {
      const bx = rw * (0.24 + (i / Math.max(1, boomCount - 1)) * 0.52);
      const by = enemyTargetY - 10 + (juiceRand() - 0.5) * 14;
      juice.booms.push({
        x: bx,
        y: by,
        age: -i * 0.05,
        life: 0.42,
        size: outpostJustRazed ? 66 : 48,
        smoke: false,
      });
      juice.booms.push({
        x: bx + (juiceRand() - 0.5) * 12,
        y: by - 6,
        age: -i * 0.05 - 0.06,
        life: 0.55,
        size: 40,
        smoke: true,
      });
    }
    triggerShake(outpostJustRazed ? 5.5 : 3.2, outpostJustRazed ? 0.3 : 0.18);
    juice.enemySlideOffset = -44;
  }
  juice.lastPhraseId = phraseId;
  juice.lastOutpostRazed = run.outpostRazed;

  // Decay timers
  if (juice.shakeTimer > 0) {
    juice.shakeTimer = Math.max(0, juice.shakeTimer - dt);
    if (juice.shakeTimer <= 0) juice.shakeAmp = 0;
  }
  if (juice.enemyFlashTimer > 0) juice.enemyFlashTimer = Math.max(0, juice.enemyFlashTimer - dt);
  if (juice.muzzleFlashTimer > 0) juice.muzzleFlashTimer = Math.max(0, juice.muzzleFlashTimer - dt);
  if (juice.playerHitFlash > 0) juice.playerHitFlash = Math.max(0, juice.playerHitFlash - dt);
  juice.enemyRecoilY += (0 - juice.enemyRecoilY) * Math.min(1, dt * 18);
  if (Math.abs(juice.enemyRecoilY) < 0.15) juice.enemyRecoilY = 0;
  juice.enemySlideOffset += (0 - juice.enemySlideOffset) * Math.min(1, dt * 8.5);
  if (Math.abs(juice.enemySlideOffset) < 0.25) juice.enemySlideOffset = 0;

  // Advance tracers
  for (let i = juice.tracers.length - 1; i >= 0; i--) {
    const tr = juice.tracers[i];
    if (!tr) continue;
    tr.age += dt;
    tr.x += tr.vx * dt;
    tr.y += tr.vy * dt;
    if (tr.age >= tr.life) {
      spawnImpactSparks(tr.x, tr.y, 3, [tr.core, tr.color]);
      juice.tracers.splice(i, 1);
    }
  }

  // Advance sparks & shell casings
  for (let i = juice.sparks.length - 1; i >= 0; i--) {
    const sp = juice.sparks[i];
    if (!sp) continue;
    sp.age += dt;
    sp.vy += sp.gravity * dt;
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    if (sp.age >= sp.life) juice.sparks.splice(i, 1);
  }

  // Advance flipbook explosions & smoke
  for (let i = juice.booms.length - 1; i >= 0; i--) {
    const bm = juice.booms[i];
    if (!bm) continue;
    bm.age += dt;
    if (bm.age >= bm.life) juice.booms.splice(i, 1);
  }

  // Escalating Heat Embers (drifting upward as Warband Heat builds!)
  const heatRate =
    run.finaleActive || run.heat >= getOverdriveThreshold(run)
      ? 36
      : run.heat >= 60
        ? 18
        : run.heat >= 25
          ? 7
          : 2;
  juice.emberSpawnAccum += dt * heatRate;
  let spawnGuard = 0;
  while (juice.emberSpawnAccum >= 1 && spawnGuard < 6) {
    juice.emberSpawnAccum -= 1;
    spawnGuard += 1;
    const hot = run.heat >= 70 || run.finaleActive;
    const colors = hot
      ? ['#fef08a', '#facc15', '#f97316', '#ef4444']
      : run.stageIndex === 2
        ? ['#a3e635', '#facc15', '#f97316']
        : ['#f97316', '#fb923c', '#facc15'];
    juice.embers.push({
      x: 12 + juiceRand() * (rw - 24),
      y: rh * (0.68 + juiceRand() * 0.14),
      vx: (juiceRand() - 0.5) * 14,
      vy: -(28 + juiceRand() * (hot ? 54 : 32)),
      age: 0,
      life: 0.9 + juiceRand() * 0.9,
      color: colors[Math.floor(juiceRand() * colors.length)] ?? '#f97316',
      size: hot && juiceRand() > 0.55 ? 2 : 1,
    });
  }
  if (juice.embers.length > 64) {
    juice.embers.splice(0, juice.embers.length - 64);
  }
  for (let i = juice.embers.length - 1; i >= 0; i--) {
    const em = juice.embers[i];
    if (!em) continue;
    em.age += dt;
    em.x += em.vx * dt;
    em.y += em.vy * dt;
    if (em.age >= em.life || em.y < rh * 0.12) juice.embers.splice(i, 1);
  }
}

// =============================================================================
// Strict Integer Pixel-Art Primitives (zero anti-aliasing inside retro buffer!)
// =============================================================================

function pxDot(ctx: CanvasRenderingContext2D, x: number, y: number, s = 1): void {
  ctx.fillRect(Math.round(x), Math.round(y), s, s);
}

/** Integer Bresenham line with square pixel brush `size`. */
function pxLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  size = 1,
): void {
  ctx.fillStyle = color;
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;
  const half = Math.floor(size / 2);
  let guard = 0;
  while (guard < 600) {
    ctx.fillRect(ix0 - half, iy0 - half, size, size);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
    guard += 1;
  }
}

/** Integer Midpoint pixel circle outline (authentic stepped retro pixels!). */
function pxCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  thickness = 1,
): void {
  const r = Math.max(1, Math.round(radius));
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  ctx.fillStyle = color;
  for (let t = 0; t < thickness; t++) {
    const rt = Math.max(1, r - t);
    let x = rt;
    let y = 0;
    let err = 1 - x;
    let guard = 0;
    while (x >= y && guard < 300) {
      pxDot(ctx, icx + x, icy + y);
      pxDot(ctx, icx + y, icy + x);
      pxDot(ctx, icx - y, icy + x);
      pxDot(ctx, icx - x, icy + y);
      pxDot(ctx, icx - x, icy - y);
      pxDot(ctx, icx - y, icy - x);
      pxDot(ctx, icx + y, icy - x);
      pxDot(ctx, icx + x, icy - y);
      y += 1;
      if (err < 0) {
        err += 2 * y + 1;
      } else {
        x -= 1;
        err += 2 * (y - x) + 1;
      }
      guard += 1;
    }
  }
}

/** Crisp pixel-stepped horizontal ellipse shadow grounded beneath 3/4 units. */
function pxShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): void {
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  ctx.fillStyle = 'rgba(4, 6, 9, 0.58)';
  for (let dy = -ry; dy <= ry; dy++) {
    const span = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry + 0.01))));
    if (span > 0) {
      ctx.fillRect(icx - span, icy + dy, span * 2, 1);
    }
  }
}

/** Pixel checkerboard / diagonal hazard stripes for danger lanes & searchlights. */
function pxHazardRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  stride = 6,
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const iw = Math.round(w);
  const ih = Math.round(h);
  ctx.fillStyle = color;
  for (let py = 0; py < ih; py += 2) {
    for (let px = 0; px < iw; px += 2) {
      if (Math.floor((px + py) / stride) % 2 === 0) {
        ctx.fillRect(ix + px, iy + py, 2, 2);
      }
    }
  }
}

function pxFrameRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  border: string,
  thickness = 1,
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const iw = Math.round(w);
  const ih = Math.round(h);
  ctx.fillStyle = border;
  ctx.fillRect(ix, iy, iw, thickness);
  ctx.fillRect(ix, iy + ih - thickness, iw, thickness);
  ctx.fillRect(ix, iy, thickness, ih);
  ctx.fillRect(ix + iw - thickness, iy, thickness, ih);
}

/**
 * Blit a single square frame from a horizontal Metal Slug pixel strip at exact 1:1 native pixels,
 * bottom-anchored to `(cx, bottomY)`. Supports authentic Neo Geo solid-white hit-flash!
 */
function drawStripFrame(
  ctx: CanvasRenderingContext2D,
  sheet: HTMLImageElement | null,
  numFrames: number,
  frameIdx: number,
  cx: number,
  bottomY: number,
  hitFlash = false,
): boolean {
  if (!sheet || sheet.width === 0 || sheet.height === 0) return false;
  const cellSize = Math.floor(sheet.width / numFrames);
  const f = Math.max(0, Math.min(numFrames - 1, Math.floor(frameIdx)));
  const dx = Math.round(cx - cellSize / 2);
  const dy = Math.round(bottomY - sheet.height);

  ctx.drawImage(sheet, f * cellSize, 0, cellSize, sheet.height, dx, dy, cellSize, sheet.height);

  if (hitFlash) {
    const fctx = ensureFlashBuffer(Math.max(cellSize, sheet.height));
    if (fctx && flashBuf) {
      fctx.globalCompositeOperation = 'source-over';
      fctx.clearRect(0, 0, flashBuf.width, flashBuf.height);
      fctx.drawImage(sheet, f * cellSize, 0, cellSize, sheet.height, 0, 0, cellSize, sheet.height);
      fctx.globalCompositeOperation = 'source-atop';
      fctx.fillStyle = '#fef9c3';
      fctx.fillRect(0, 0, cellSize, sheet.height);
      ctx.save();
      ctx.globalAlpha = 0.68;
      ctx.drawImage(flashBuf, 0, 0, cellSize, sheet.height, dx, dy, cellSize, sheet.height);
      ctx.restore();
    }
  }
  return true;
}

function drawVfxFrame(
  ctx: CanvasRenderingContext2D,
  sheet: HTMLImageElement | null,
  cols: number,
  rows: number,
  frameIdx: number,
  cx: number,
  cy: number,
  size: number,
  alpha = 1,
): void {
  if (!sheet) return;
  const fw = sheet.width / cols;
  const fh = sheet.height / rows;
  const f = Math.max(0, Math.min(cols * rows - 1, Math.floor(frameIdx)));
  const col = f % cols;
  const row = Math.floor(f / cols);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(
    sheet,
    col * fw,
    row * fh,
    fw,
    fh,
    Math.round(cx - size / 2),
    Math.round(cy - size / 2),
    Math.round(size),
    Math.round(size),
  );
  ctx.restore();
}

interface PixelCalloutLabel {
  readonly text: string;
  readonly nx: number;
  readonly ny: number;
  readonly color: string;
  readonly bg?: string;
}

export function renderRhythmFrame(
  ctx: CanvasRenderingContext2D,
  cssW: number,
  cssH: number,
  dpr: number,
  run: RhythmRunState,
  art: PaintedArtBank,
  calibrationBeat: number | null,
): void {
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Dark iron cabinet flank backdrop outside portrait frame
  ctx.fillStyle = '#07090c';
  ctx.fillRect(0, 0, cssW, cssH);

  const pf = computePlayfieldRect(cssW, cssH);
  // Fixed 224px-wide arcade retro framebuffer -> exact 1:1 native pixels for all 16 Metal Slug sheets!
  const rw = 224;
  const rh = Math.max(300, Math.round((rw * pf.h) / Math.max(1, pf.w)));
  const rctx = ensureRetroBuffer(rw, rh);

  const beat = run.visualBeat;
  const beatFrac = beat - Math.floor(beat);
  const beatPulse = Math.pow(Math.max(0, 1 - beatFrac * 2.6), 2);
  const barPulse = ((Math.floor(beat) % 4) + 4) % 4 === 0 ? beatPulse : beatPulse * 0.35;
  const phrase = getActiveStitchedPhrase(run);
  const encounterKind = phrase?.phrase.encounterKind ?? 'march';
  const calloutLabels: PixelCalloutLabel[] = [];

  const visibleQtes = run.qtes.filter(
    (q) =>
      !q.resolved &&
      run.visualBeat >= q.telegraphBeat - 0.25 &&
      run.visualBeat <= q.resolveBeat + 0.4,
  );

  // Key vertical anchors (keep clear of top console ~0..18% & bottom control deck ~72..100%)
  const laneCenterX = Math.round(rw * (0.34 + run.armyLaneVisual * 0.32));
  const warbandY = Math.round(rh * 0.61);
  const enemyBaseY = Math.round(rh * 0.38);
  const raiderCount = Math.min(4, 2 + run.rescuedCells);
  const hasGunner = hasBoon(run, 'gunner_stem') || run.rescuedCells >= 2;

  updateJuice(
    run,
    rw,
    rh,
    phrase?.phrase.id ?? '',
    laneCenterX,
    warbandY,
    enemyBaseY - 12,
    raiderCount,
    hasGunner,
  );

  // Micro screen-shake offset in exact integer retro pixels
  const shakeFrac = juice.shakeDur > 0 ? juice.shakeTimer / juice.shakeDur : 0;
  const shakeMag = juice.shakeAmp * shakeFrac;
  const shakeX = shakeMag > 0.2 ? Math.round((juiceRand() * 2 - 1) * shakeMag) : 0;
  const shakeY = shakeMag > 0.2 ? Math.round((juiceRand() * 2 - 1) * shakeMag) : 0;

  // ===========================================================================
  // PASS 1: 100% 3/4 Metal Slug Pixel-Art World + Combat Juice + QTE Telegraphs
  // ===========================================================================
  if (rctx) {
    rctx.save();
    rctx.fillStyle = run.stageIndex === 2 ? '#121512' : '#141210';
    rctx.fillRect(0, 0, rw, rh);
    rctx.translate(shakeX, shakeY);

    const wallW = 8;
    const midX = Math.round(rw / 2);
    const scrollPxTotal = Math.floor(run.scrollDist * 28);

    // 1. 224x224 Seamless Scrolling Vertical Biome Lane (exact 1:1 native pixels!)
    const biomeImg = art.rhythm.biomes[run.stageIndex] ?? art.rhythm.biomes[0];
    if (biomeImg) {
      const th = biomeImg.height;
      const offY = ((scrollPxTotal % th) + th) % th;
      for (let ty = -th; ty < rh + th; ty += th) {
        rctx.drawImage(biomeImg, 0, ty + offY);
      }
      // Subtle contrast darkening so bright sprites & QTE telegraphs pop sharply
      rctx.fillStyle =
        run.stageIndex === 0
          ? 'rgba(14, 9, 6, 0.22)'
          : run.stageIndex === 1
            ? 'rgba(8, 12, 18, 0.24)'
            : 'rgba(10, 18, 10, 0.22)';
      rctx.fillRect(0, 0, rw, rh);
    } else {
      rctx.fillStyle = '#252930';
      const step = 22;
      const off = ((scrollPxTotal % step) + step) % step;
      for (let y = -step + off; y < rh; y += step) {
        rctx.fillRect(0, y, rw, 1);
      }
    }

    // Active lane warm golden beat-pulse track highlight
    const activeTrackX = run.armyLane === 'left' ? wallW : midX + 2;
    const trackW = midX - wallW - 2;
    rctx.fillStyle = `rgba(250, 204, 21, ${0.04 + barPulse * 0.1})`;
    rctx.fillRect(activeTrackX, Math.round(rh * 0.2), trackW, Math.round(rh * 0.56));

    // Scrolling subtle beat-pulse ground markers
    const barSpacing = 36;
    const beatScroll = Math.floor((beat * barSpacing) % barSpacing);
    rctx.fillStyle = beatPulse > 0.45 ? 'rgba(250, 204, 21, 0.26)' : 'rgba(200, 165, 92, 0.1)';
    for (let y = Math.round(rh * 0.24) + beatScroll; y < Math.round(rh * 0.78); y += barSpacing) {
      rctx.fillRect(wallW + 6, y, rw - wallW * 2 - 12, 1);
    }

    // 1b. Scrolling Battlefield Props locked 1:1 to ground speed along road shoulders!
    const propsSheet = art.rhythm.props;
    if (propsSheet) {
      const propSpacing = 84;
      const firstRow = Math.floor(scrollPxTotal / propSpacing) - 1;
      const propStartY = Math.round(rh * 0.22);
      const propEndY = Math.round(rh * 0.86);
      const stagePool =
        run.stageIndex === 0 ? [0, 2, 1, 3] : run.stageIndex === 1 ? [1, 0, 2, 3] : [2, 3, 1, 0];
      for (let r = 0; r < 7; r++) {
        const rowId = firstRow + r;
        const py = propStartY + ((rowId * propSpacing - scrollPxTotal) % (propSpacing * 7));
        const wrappedY =
          py < propStartY - 46
            ? py + propSpacing * 7
            : py > propEndY + 46
              ? py - propSpacing * 7
              : py;
        if (wrappedY < propStartY - 10 || wrappedY > propEndY + 24) continue;
        const hashL = Math.abs((rowId * 37 + run.stageIndex * 13) % stagePool.length);
        const hashR = Math.abs((rowId * 53 + run.stageIndex * 19 + 1) % stagePool.length);
        const frameL = stagePool[hashL] ?? 0;
        const frameR = stagePool[hashR] ?? 2;
        if (rowId % 2 === 0) {
          pxShadow(rctx, 18, wrappedY - 3, 13, 4);
          drawStripFrame(rctx, propsSheet, 4, frameL, 18, wrappedY);
        } else {
          pxShadow(rctx, rw - 18, wrappedY - 3, 13, 4);
          drawStripFrame(rctx, propsSheet, 4, frameR, rw - 18, wrappedY);
        }
      }
    }

    // 2. Fortified Bastion Horizon Wall (224x56 native pixel art right below top HUD!)
    const horizonImg = art.rhythm.horizons[run.stageIndex] ?? art.rhythm.horizons[0];
    const horizonY = Math.round(rh * 0.13);
    if (horizonImg) {
      rctx.drawImage(horizonImg, 0, horizonY);
      // Dark ground contact shadow beneath bastion wall
      rctx.fillStyle = 'rgba(4, 6, 9, 0.65)';
      rctx.fillRect(0, horizonY + horizonImg.height, rw, 3);
      rctx.fillStyle = 'rgba(4, 6, 9, 0.3)';
      rctx.fillRect(0, horizonY + horizonImg.height + 3, rw, 3);
    } else {
      rctx.fillStyle = '#241b16';
      rctx.fillRect(0, horizonY, rw, 44);
    }

    // 3. Top-of-Lane Enemies / Bunkers / Cell / Towering Boss (with hit-flash, recoil & slide-in!)
    const enemyHitFlash = juice.enemyFlashTimer > 0;
    const enemyDy = Math.round(juice.enemyRecoilY + juice.enemySlideOffset);
    const enemyAttackPulse = beatPulse > 0.52;
    const rArt = art.rhythm;

    if (run.stageIndex === 2 || encounterKind === 'boss') {
      const bossY = Math.round(rh * 0.44) + enemyDy;
      const bossFrame =
        run.finaleActive || run.bossHp < run.bossMaxHp * 0.35 || enemyHitFlash
          ? 2
          : enemyAttackPulse
            ? 1
            : 0;
      const bossBob = Math.round(Math.sin(run.stageTime * 3.5) * 1.5);
      // Subtle toxic/fiery aura behind looming boss
      pxCircle(
        rctx,
        rw * 0.5,
        bossY - 46,
        36 + Math.round(beatPulse * 4),
        bossFrame === 2 ? '#facc15' : '#4d7c0f',
        1,
      );
      pxShadow(rctx, rw * 0.5, bossY - 2, 34, 9);
      const drewBoss = drawStripFrame(
        rctx,
        rArt.rivalBoss,
        3,
        bossFrame,
        rw * 0.5,
        bossY + bossBob,
        enemyHitFlash,
      );
      if (!drewBoss) {
        rctx.fillStyle = '#4d5c38';
        rctx.fillRect(rw * 0.5 - 24, bossY - 64, 48, 60);
      }

      // Flanking Rival Troopers guarding the Boss
      const guardY = Math.round(rh * 0.44) + enemyDy;
      pxShadow(rctx, rw * 0.2, guardY - 2, 12, 4);
      pxShadow(rctx, rw * 0.8, guardY - 2, 12, 4);
      drawStripFrame(
        rctx,
        rArt.rivalTrooper,
        2,
        enemyAttackPulse ? 1 : 0,
        rw * 0.2,
        guardY,
        enemyHitFlash,
      );
      drawStripFrame(
        rctx,
        rArt.rivalTrooper,
        2,
        enemyAttackPulse ? 1 : 0,
        rw * 0.8,
        guardY,
        enemyHitFlash,
      );
    } else if (encounterKind === 'cell') {
      const cellFreed = run.qtes.some(
        (q) => q.spec.rescuesCell && q.resolved && q.result !== 'miss',
      );
      const cellY = Math.round(rh * 0.41) + enemyDy;
      const lightY = Math.round(rh * 0.37) + enemyDy;
      const lightFrame = Math.floor(run.stageTime * 2.2) % 2;

      pxShadow(rctx, rw * 0.22, lightY - 2, 14, 4);
      pxShadow(rctx, rw * 0.78, lightY - 2, 14, 4);
      drawStripFrame(rctx, rArt.rivalSearchlight, 2, lightFrame, rw * 0.22, lightY);
      drawStripFrame(rctx, rArt.rivalSearchlight, 2, 1 - lightFrame, rw * 0.78, lightY);

      pxShadow(rctx, rw * 0.5, cellY - 2, 22, 6);
      drawStripFrame(rctx, rArt.orcCell, 2, cellFreed ? 1 : 0, rw * 0.5, cellY, enemyHitFlash);
    } else if (encounterKind === 'bunker' || encounterKind === 'volley') {
      const bY = Math.round(rh * 0.39) + enemyDy;
      pxShadow(rctx, rw * 0.31, bY - 3, 25, 7);
      pxShadow(rctx, rw * 0.69, bY - 3, 25, 7);
      const bFrame = enemyAttackPulse ? 1 : 0;
      const d1 = drawStripFrame(rctx, rArt.rivalBunker, 2, bFrame, rw * 0.31, bY, enemyHitFlash);
      drawStripFrame(rctx, rArt.rivalBunker, 2, bFrame, rw * 0.69, bY, enemyHitFlash);
      if (!d1) {
        rctx.fillStyle = '#525b49';
        rctx.fillRect(Math.round(rw * 0.2), bY - 36, 44, 34);
        rctx.fillRect(Math.round(rw * 0.6), bY - 36, 44, 34);
      }
    } else {
      // Staggered 4-Trooper Rival Firing Line
      const positions = [0.22, 0.41, 0.59, 0.78];
      positions.forEach((px, idx) => {
        const ty = Math.round(rh * (0.35 + (idx % 2) * 0.05)) + enemyDy;
        const tFrame = (Math.floor(beat) + idx) % 2 === 0 && beatPulse > 0.35 ? 1 : 0;
        pxShadow(rctx, rw * px, ty - 2, 12, 4);
        drawStripFrame(rctx, rArt.rivalTrooper, 2, tFrame, rw * px, ty, enemyHitFlash);
      });
    }

    // 4. Space Orc Warband Formation (Heroic 3/4 Metal Slug Sprites!)
    const isChanting = run.chantBackTimer > 0;
    const isFiring = juice.muzzleFlashTimer > 0 || run.drumSwing > 0.72;
    const drumBounce = Math.round(run.drumSwing * 3);
    const marchStep = Math.floor(beat) % 2;

    // Escalating Heat Ring beneath Warband
    if (run.heat >= 25) {
      const overdriveReady = run.heat >= getOverdriveThreshold(run);
      const ringColor = overdriveReady
        ? beatPulse > 0.4
          ? '#fef08a'
          : '#f97316'
        : run.heat >= 60
          ? '#f97316'
          : '#ca8a04';
      pxCircle(rctx, laneCenterX, warbandY - 6, 32 + Math.round(beatPulse * 2), ringColor, 1);
      if (overdriveReady) {
        pxCircle(rctx, laneCenterX, warbandY - 6, 36, '#ef4444', 1);
      }
    }

    // Pixel Guard Shield Arc while GUARD held
    if (run.guardHeld) {
      pxCircle(rctx, laneCenterX, warbandY - 18, 30, '#0284c7', 2);
      pxCircle(rctx, laneCenterX, warbandY - 18, 28, '#7dd3fc', 1);
    }

    // Flanking Orc Raiders + Rescued Cell Orcs (forward & wide so Drummers never obscure them)
    for (let i = 0; i < raiderCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i / 2);
      const rx = Math.max(22, Math.min(rw - 22, laneCenterX + side * (32 + row * 12)));
      const ry = warbandY - 14 + row * 12;
      const rFrame = isChanting ? 2 : isFiring ? 1 : 0;
      const hop = isChanting ? Math.round(beatPulse * 4) : marchStep === i % 2 ? 1 : 0;
      pxShadow(rctx, rx, ry - 2, 12, 4);
      drawStripFrame(rctx, rArt.orcRaider, 3, rFrame, rx, ry - hop);
    }

    // Heavy Rotary Orc Gunner (once unlocked or 2+ cells rescued)
    if (hasGunner) {
      const gx = Math.min(rw - 24, laneCenterX + 38);
      const gy = warbandY + 12;
      pxShadow(rctx, gx, gy - 2, 14, 4);
      drawStripFrame(rctx, rArt.orcGunner, 2, isFiring ? 1 : 0, gx, gy - (isFiring ? 1 : 0));
    }

    // Commander Warboss Spearhead (4-frame: march L, march R, blaster fire, overhead chant!)
    const bossFrame = isChanting ? 3 : isFiring ? 2 : marchStep;
    const bossHop = isChanting ? Math.round(beatPulse * 4) : Math.round(beatPulse * 2);
    pxShadow(rctx, laneCenterX, warbandY - 2, 16, 5);
    const drewWarboss = drawStripFrame(
      rctx,
      rArt.orcBoss,
      4,
      bossFrame,
      laneCenterX,
      warbandY - bossHop,
    );
    if (!drewWarboss) {
      rctx.fillStyle = '#4c8a36';
      rctx.fillRect(laneCenterX - 12, warbandY - 36, 24, 34);
    }

    // Twin Orc War-Drummers visibly smashing war-drums on every beat!
    const drummerFrame =
      run.drumPerfectFlash > 0.16
        ? 3
        : run.drumSwing > 0.35
          ? Math.floor(beat) % 2 === 0
            ? 1
            : 2
          : 0;
    const drummerY = warbandY + 28;
    const drummerPositions = [Math.max(24, laneCenterX - 34), Math.min(rw - 24, laneCenterX + 34)];
    for (const dx of drummerPositions) {
      pxShadow(rctx, dx, drummerY - 2, 15, 4);
      if (run.drumPerfectFlash > 0.08 || run.drumSwing > 0.45) {
        const ringR = 13 + drumBounce + (run.heat >= 70 ? 4 : 0);
        const ringC =
          run.drumPerfectFlash > 0.08 ? '#fef08a' : run.heat >= 70 ? '#ef4444' : '#f97316';
        pxCircle(rctx, dx, drummerY - 12, ringR, ringC, run.drumPerfectFlash > 0.08 ? 2 : 1);
      }
      drawStripFrame(rctx, rArt.orcDrummer, 4, drummerFrame, dx, drummerY - drumBounce);
    }

    // 4b. Rising Glowing Heat Embers, Fast Pixel Tracer Volleys, Impact Sparks & Fireball Booms!
    for (const em of juice.embers) {
      rctx.fillStyle = em.color;
      rctx.fillRect(Math.round(em.x), Math.round(em.y), em.size, em.size);
    }

    for (const tr of juice.tracers) {
      const tx0 = tr.x - tr.vx * 0.022;
      const ty0 = tr.y - tr.vy * 0.022;
      pxLine(rctx, tx0, ty0, tr.x, tr.y, tr.color, 3);
      pxLine(rctx, tx0, ty0, tr.x, tr.y, tr.core, 1);
    }

    for (const sp of juice.sparks) {
      rctx.fillStyle = sp.color;
      rctx.fillRect(Math.round(sp.x), Math.round(sp.y), sp.size, sp.size);
    }

    for (const bm of juice.booms) {
      if (bm.age < 0) continue;
      const frac = Math.min(1, bm.age / Math.max(0.01, bm.life));
      if (bm.smoke) {
        drawVfxFrame(
          rctx,
          art.vfx.smoke,
          2,
          2,
          frac * 4,
          bm.x,
          bm.y - frac * 12,
          bm.size,
          0.72 * (1 - frac),
        );
      } else {
        drawVfxFrame(rctx, art.vfx.explosion, 4, 2, frac * 8, bm.x, bm.y, bm.size, 1 - frac * 0.2);
      }
    }

    // 5. Pixel Spotlight Dim + ALL QTE Telegraphs Inside 224px Retro Buffer!
    const hasPlayfieldSpotlight = visibleQtes.some((q) => q.spec.kind !== 'parry');
    if (hasPlayfieldSpotlight && (run.phase === 'playing' || run.phase === 'sudden_death')) {
      rctx.fillStyle = 'rgba(4, 7, 12, 0.30)';
      rctx.fillRect(0, 0, rw, rh);
    }

    for (const q of visibleQtes) {
      drawPixelQte(rctx, rw, rh, wallW, run, q, calloutLabels);
    }

    // 6. Sim Combat Effects Rendered in Pixel Space (Overdrive, Finale Nuke, Snipe Beam, Chain Arc!)
    for (const fx of run.effects) {
      const frac = Math.min(1, fx.age / Math.max(0.01, fx.duration));
      const ex = Math.round(fx.x * rw);
      const ey = Math.round(fx.y * rh);
      if (fx.kind === 'overdrive_drop') {
        drawVfxFrame(rctx, art.vfx.explosion, 4, 2, frac * 8, ex, ey, 84, 1 - frac * 0.22);
        if (frac < 0.25) {
          rctx.fillStyle = `rgba(254, 240, 138, ${(0.25 - frac) * 1.4})`;
          rctx.fillRect(0, 0, rw, rh);
        }
      } else if (fx.kind === 'finale_nuke') {
        drawVfxFrame(rctx, art.vfx.nuke, 4, 2, frac * 8, ex, ey, 136, 1 - frac * 0.15);
        if (frac < 0.3) {
          rctx.fillStyle = `rgba(255, 251, 235, ${(0.3 - frac) * 1.6})`;
          rctx.fillRect(0, 0, rw, rh);
        }
      } else if (fx.kind === 'drum_boom') {
        pxCircle(rctx, ex, ey, 10 + frac * 28, frac < 0.5 ? '#fef08a' : '#f97316', 2);
      } else if (fx.kind === 'guard_clang') {
        pxCircle(rctx, ex, ey, 12 + frac * 28, '#38bdf8', 2);
        pxCircle(rctx, ex, ey, 8 + frac * 18, '#e0f2fe', 1);
      } else if (fx.kind === 'chant_back') {
        pxCircle(rctx, rw * 0.5, warbandY - 12, 18 + frac * 62, '#4ade80', 2);
      } else if (fx.kind === 'cell_freed') {
        drawVfxFrame(rctx, art.vfx.muzzleHit, 2, 2, 3, ex, ey, 54, 1 - frac);
      } else if (fx.kind === 'snipe_beam' && fx.x2 !== undefined && fx.y2 !== undefined) {
        const tx = Math.round(fx.x2 * rw);
        const ty = Math.round(fx.y2 * rh);
        pxLine(rctx, ex, ey, tx, ty, '#f97316', 4);
        pxLine(rctx, ex, ey, tx, ty, '#fef08a', 2);
        drawVfxFrame(rctx, art.vfx.muzzleHit, 2, 2, 2, tx, ty, 36, 1 - frac);
      } else if (fx.kind === 'chain_arc' && fx.points && fx.points.length >= 2) {
        for (let i = 0; i < fx.points.length - 1; i++) {
          const a = fx.points[i];
          const b = fx.points[i + 1];
          if (!a || !b) continue;
          pxLine(rctx, a.x * rw, a.y * rh, b.x * rw, b.y * rh, '#0284c7', 4);
          pxLine(rctx, a.x * rw, a.y * rh, b.x * rw, b.y * rh, '#e0f2fe', 1);
        }
      } else if (fx.kind === 'lane_blast' && fx.safeLane) {
        const dangerX = fx.safeLane === 'left' ? midX : wallW;
        const dangerW = midX - wallW;
        pxHazardRect(
          rctx,
          dangerX,
          Math.round(rh * 0.2),
          dangerW,
          Math.round(rh * 0.58),
          frac < 0.5 ? 'rgba(239, 68, 68, 0.72)' : 'rgba(249, 115, 22, 0.35)',
          4,
        );
      }
    }

    // Brief red pixel danger frame flash when Warband loses Morale
    if (juice.playerHitFlash > 0) {
      const a = Math.min(0.65, juice.playerHitFlash * 3);
      pxFrameRect(rctx, 0, 0, rw, rh, `rgba(239, 68, 68, ${a.toFixed(2)})`, 4);
    }

    // Calibration metronome pixel ring when calibrating
    if (run.phase === 'calibrating' && calibrationBeat !== null) {
      const cFrac = calibrationBeat - Math.floor(calibrationBeat);
      const pulse = Math.pow(Math.max(0, 1 - cFrac * 2.5), 2);
      const cx = Math.round(rw * 0.5);
      const cy = Math.round(rh * 0.44);
      pxCircle(rctx, cx, cy, 18 + (1 - cFrac) * 26, '#facc15', 2);
      pxCircle(rctx, cx, cy, 12 + pulse * 6, '#fef08a', 2);
    }

    rctx.restore();

    // Blit crisp nearest-neighbor upscaled 224px retro buffer into the portrait playfield
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (retroBuf) {
      ctx.drawImage(retroBuf, 0, 0, rw, rh, pf.x, pf.y, pf.w, pf.h);
    }
    ctx.restore();
  }

  // Hard 2px retro cabinet frame on widescreen desktop
  ctx.strokeStyle = '#39414b';
  ctx.lineWidth = 2;
  ctx.strokeRect(pf.x + 1, pf.y + 1, pf.w - 2, pf.h - 2);

  // ===========================================================================
  // PASS 2: Crisp Retro Bitmap-Styled Labels & Floating Judges ONLY
  // ===========================================================================
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const lbl of calloutLabels) {
    const lx = Math.round(pf.x + lbl.nx * pf.w);
    const ly = Math.round(pf.y + lbl.ny * pf.h);
    ctx.font = '900 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    if (lbl.bg) {
      const tw = Math.ceil(ctx.measureText(lbl.text).width) + 10;
      ctx.fillStyle = '#05070a';
      ctx.fillRect(lx - tw / 2 - 2, ly - 10, tw + 4, 20);
      ctx.fillStyle = lbl.bg;
      ctx.fillRect(lx - tw / 2, ly - 8, tw, 16);
    }
    ctx.fillStyle = '#05070a';
    ctx.fillText(lbl.text, lx + 2, ly + 2);
    ctx.fillStyle = lbl.color;
    ctx.fillText(lbl.text, lx, ly);
  }

  for (const j of run.judges) {
    const frac = Math.min(1, j.age / Math.max(0.01, j.life));
    const jx = Math.round(pf.x + j.x * pf.w);
    const jy = Math.round(pf.y + j.y * pf.h - frac * 30);
    ctx.globalAlpha = frac > 0.72 ? Math.max(0, (1 - frac) / 0.28) : 1;
    ctx.font = '900 16px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#05070a';
    ctx.fillText(j.text, jx + 2, jy + 2);
    ctx.fillText(j.text, jx - 1, jy);
    ctx.fillText(j.text, jx + 1, jy);
    ctx.fillStyle = j.color;
    ctx.fillText(j.text, jx, jy);
  }
  ctx.restore();

  ctx.restore();
}

function drawPixelQte(
  rctx: CanvasRenderingContext2D,
  rw: number,
  rh: number,
  wallW: number,
  run: RhythmRunState,
  q: ActiveQteState,
  labels: PixelCalloutLabel[],
): void {
  const leadBeats = Math.max(1, q.resolveBeat - q.telegraphBeat);
  const progress = Math.max(0, Math.min(1.15, (run.visualBeat - q.telegraphBeat) / leadBeats));
  const beatsLeft = q.resolveBeat - run.visualBeat;
  const urgent = beatsLeft <= 1.05;

  if (q.spec.kind === 'parry') {
    const laneX = Math.round(rw * (0.34 + run.armyLaneVisual * 0.32));
    const targetY = Math.round(rh * 0.56);
    const srcX = Math.round(rw * 0.5);
    const srcY = Math.round(rh * 0.33);
    const t = Math.max(0, Math.min(1, progress));
    const boltX = Math.round(srcX + (laneX - srcX) * t);
    const boltY = Math.round(srcY + (targetY - srcY) * t);

    // Pixelated incoming plasma shell streak + chunky glowing core
    pxLine(rctx, srcX, srcY, boltX, boltY, urgent ? '#38bdf8' : '#ef4444', 3);
    pxLine(rctx, srcX, srcY, boltX, boltY, urgent ? '#e0f2fe' : '#fef08a', 1);
    rctx.fillStyle = '#05070a';
    rctx.fillRect(boltX - 5, boltY - 5, 10, 10);
    rctx.fillStyle = urgent ? '#e0f2fe' : '#fca5a5';
    rctx.fillRect(boltX - 3, boltY - 3, 6, 6);

    // Contracting stepped cyan pixel shield ring around Warboss
    const ringR = 16 + Math.round(Math.max(0, 1 - t) * 26);
    pxCircle(rctx, laneX, targetY, ringR + 1, '#05070a', 1);
    pxCircle(rctx, laneX, targetY, ringR, urgent ? '#7dd3fc' : '#38bdf8', urgent ? 2 : 1);

    labels.push({
      text: urgent ? 'PARRY! [GUARD]' : q.spec.label,
      nx: laneX / rw,
      ny: (targetY - 26) / rh,
      color: urgent ? '#7dd3fc' : '#fecaca',
      bg: '#0c1b2a',
    });
  } else if (q.spec.kind === 'snipe' || q.spec.kind === 'finale_step') {
    const pt = q.spec.points[0] ?? { x: 0.5, y: 0.32 };
    const cx = Math.round(pt.x * rw);
    const cy = Math.round(pt.y * rh);
    const isFinale = q.spec.kind === 'finale_step';
    const targetR = isFinale ? 18 : 14;
    const approachR = targetR + Math.round(Math.max(0, 1 - progress) * 28);
    const ringCol = urgent ? '#fef08a' : isFinale ? '#f97316' : '#facc15';

    // Stepped pixel approach ring + crisp crosshairs
    pxCircle(rctx, cx, cy, approachR + 1, '#05070a', 1);
    pxCircle(rctx, cx, cy, approachR, ringCol, urgent ? 2 : 1);
    pxCircle(rctx, cx, cy, targetR, '#ffffff', 1);
    rctx.fillStyle = ringCol;
    rctx.fillRect(cx - targetR - 5, cy, 6, 1);
    rctx.fillRect(cx + targetR, cy, 6, 1);
    rctx.fillRect(cx, cy - targetR - 5, 1, 6);
    rctx.fillRect(cx, cy + targetR, 1, 6);

    labels.push({
      text: q.spec.label,
      nx: pt.x,
      ny: (cy - targetR - 11) / rh,
      color: urgent ? '#fef08a' : '#ffffff',
      bg: '#1c1208',
    });
  } else if (q.spec.kind === 'chain') {
    for (let i = 0; i < q.spec.points.length - 1; i++) {
      const a = q.spec.points[i];
      const b = q.spec.points[i + 1];
      if (!a || !b) continue;
      pxLine(rctx, a.x * rw, a.y * rh, b.x * rw, b.y * rh, urgent ? '#38bdf8' : '#0369a1', 2);
    }
    q.spec.points.forEach((pt, idx) => {
      const px = Math.round(pt.x * rw);
      const py = Math.round(pt.y * rh);
      const hit = q.chainHits.includes(idx);
      const nodeJudge = q.chainJudges[idx];
      const hitFill =
        nodeJudge === 'miss' ? '#991b1b' : nodeJudge === 'good' ? '#0369a1' : '#15803d';
      const untilNode = getChainNodeBeat(q, idx) - run.visualBeat;
      if (!hit && untilNode > -0.2 && untilNode < 2) {
        const ringR = 12 + Math.round(Math.max(0, untilNode) * 10);
        pxCircle(rctx, px, py, ringR, untilNode < 0.35 ? '#fef08a' : '#38bdf8', 1);
      }
      rctx.fillStyle = '#05070a';
      rctx.fillRect(px - 10, py - 10, 20, 20);
      rctx.fillStyle = hit ? hitFill : urgent ? '#0284c7' : '#0f172a';
      rctx.fillRect(px - 9, py - 9, 18, 18);
      pxFrameRect(rctx, px - 9, py - 9, 18, 18, hit ? '#86efac' : '#7dd3fc', 1);
      labels.push({
        text: pt.label ?? String(idx + 1),
        nx: pt.x,
        ny: pt.y,
        color: '#ffffff',
      });
    });
    const first = q.spec.points[0] ?? { x: 0.5, y: 0.34 };
    labels.push({
      text: `DRAG 1→2→3 ON THE BEATS · ${q.spec.label}`,
      nx: 0.5,
      ny: first.y - 0.08,
      color: '#bae6fd',
      bg: '#082032',
    });
  } else if (q.spec.kind === 'hold_counter') {
    const barW = Math.round(rw * 0.68);
    const bx = Math.round((rw - barW) / 2);
    const by = Math.round(rh * 0.45);
    rctx.fillStyle = '#070a0f';
    rctx.fillRect(bx - 2, by - 10, barW + 4, 20);
    rctx.fillStyle = '#111827';
    rctx.fillRect(bx, by - 8, barW, 16);
    const fillW = Math.round((barW - 4) * Math.max(0, Math.min(1, progress)));
    rctx.fillStyle = q.holding ? '#0284c7' : '#d97706';
    rctx.fillRect(bx + 2, by - 6, fillW, 12);
    rctx.fillStyle = '#070a0f';
    for (let sx = bx + 8; sx < bx + barW - 4; sx += 8) {
      rctx.fillRect(sx, by - 6, 1, 12);
    }
    pxFrameRect(rctx, bx, by - 8, barW, 16, q.holding ? '#7dd3fc' : '#facc15', 1);

    labels.push({
      text: q.holding
        ? urgent
          ? 'RELEASE GUARD NOW!'
          : 'HOLDING GUARD...'
        : 'HOLD GUARD → RELEASE!',
      nx: 0.5,
      ny: (by - 14) / rh,
      color: q.holding ? '#7dd3fc' : '#fef08a',
      bg: '#0d1520',
    });
  } else if (q.spec.kind === 'stealth_silence') {
    const quietStart = q.resolveBeat - q.spec.durationBeats;
    const inQuiet = run.visualBeat >= quietStart - 0.15 && run.visualBeat < q.resolveBeat - 0.35;
    const pt = q.spec.points[0] ?? { x: 0.5, y: 0.34 };
    const cx = Math.round(pt.x * rw);
    const cy = Math.round(pt.y * rh);

    if (inQuiet) {
      const sweepX = Math.round(rw * 0.5 + Math.sin(run.stageTime * 3.8) * rw * 0.24);
      pxHazardRect(
        rctx,
        sweepX - 30,
        Math.round(rh * 0.32),
        60,
        Math.round(rh * 0.36),
        'rgba(254, 240, 138, 0.36)',
        4,
      );
      pxFrameRect(
        rctx,
        sweepX - 30,
        Math.round(rh * 0.32),
        60,
        Math.round(rh * 0.36),
        '#fde047',
        1,
      );
      labels.push({
        text: 'SILENCE! HANDS OFF!',
        nx: 0.5,
        ny: 0.46,
        color: '#fef08a',
        bg: '#1c1908',
      });
    } else {
      const approachR = 14 + Math.round(Math.max(0, beatsLeft) * 18);
      pxCircle(rctx, cx, cy, approachR, '#4ade80', 2);
      pxCircle(rctx, cx, cy, 13, '#bbf7d0', 1);
      labels.push({
        text: urgent ? 'TAP LOCK NOW!' : q.spec.label,
        nx: pt.x,
        ny: (cy - 22) / rh,
        color: '#bbf7d0',
        bg: '#082414',
      });
    }
  } else if (q.spec.kind === 'lane_shuffle') {
    const safe = q.spec.safeLane ?? 'left';
    const midX = Math.round(rw / 2);
    const dangerX = safe === 'left' ? midX + 1 : wallW;
    const safeX = safe === 'left' ? wallW : midX + 1;
    const halfW = midX - wallW - 1;
    const topBand = Math.round(rh * 0.24);
    const bandH = Math.round(rh * 0.5);

    pxHazardRect(
      rctx,
      dangerX,
      topBand,
      halfW,
      bandH,
      urgent ? 'rgba(239, 68, 68, 0.52)' : 'rgba(239, 68, 68, 0.26)',
      6,
    );
    pxFrameRect(rctx, dangerX, topBand, halfW, bandH, '#f87171', urgent ? 2 : 1);
    pxFrameRect(rctx, safeX, topBand, halfW, bandH, '#4ade80', 1);

    labels.push({
      text: safe === 'left' ? '◀◀ SWIPE LEFT' : 'SWIPE RIGHT ▶▶',
      nx: (safeX + halfW * 0.5) / rw,
      ny: 0.45,
      color: '#86efac',
      bg: '#082414',
    });
    labels.push({
      text: 'DANGER!',
      nx: (dangerX + halfW * 0.5) / rw,
      ny: 0.45,
      color: '#fecaca',
      bg: '#2b0909',
    });
  }
}

/**
 * Crisp retro pixel converging Beat Highway (160×22 low-res canvas upscaled with pixelated CSS).
 * Ticks march inward from both sides to the center gold target diamond right on the beat,
 * color-coded by the beat's required job: Gold = STRIKE, Cyan = PARRY, Blue = HOLD, Dim = SILENCE.
 */
export function renderPixelBeatHighway(canvas: HTMLCanvasElement, run: RhythmRunState): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.imageSmoothingEnabled = false;

  ctx.fillStyle = '#0a0e14';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#1d2530';
  ctx.fillRect(0, Math.floor(h / 2) - 1, w, 2);

  const cx = Math.floor(w / 2);
  const cy = Math.floor(h / 2);
  const beat = run.visualBeat;
  const beatFrac = beat - Math.floor(beat);
  const pulse = beatFrac < 0.22;

  ctx.fillStyle = pulse ? '#fef08a' : '#ca8a04';
  ctx.fillRect(cx - 5, cy - 5, 10, 10);
  ctx.fillStyle = '#07090c';
  ctx.fillRect(cx - 3, cy - 3, 6, 6);
  ctx.fillStyle = pulse ? '#ffffff' : '#facc15';
  ctx.fillRect(cx - 2, cy - 2, 4, 4);

  const lookaheadBeats = 2.6;
  const startBeat = Math.floor(beat);
  for (let b = startBeat; b <= startBeat + 3; b++) {
    const delta = b - beat;
    if (delta < -0.15 || delta > lookaheadBeats) continue;
    const dist = Math.round((delta / lookaheadBeats) * (cx - 6));

    const isMarch =
      run.phase === 'lull' ? b % 2 === 0 : getCurrentStage(run).marchBeats.includes(b);
    let tickColor = isMarch ? '#facc15' : '#3f4b59';
    let tickW = isMarch ? 3 : 1;
    let tickH = isMarch ? 12 : 4;

    if (run.phase === 'playing' || run.phase === 'sudden_death') {
      const parry = run.qtes.find(
        (q) => !q.resolved && q.spec.kind === 'parry' && q.resolveBeat === b,
      );
      const hold = run.qtes.find(
        (q) =>
          !q.resolved &&
          q.spec.kind === 'hold_counter' &&
          b >= q.resolveBeat - q.spec.durationBeats &&
          b <= q.resolveBeat,
      );
      const silence = run.qtes.find(
        (q) =>
          !q.resolved &&
          q.spec.kind === 'stealth_silence' &&
          b >= q.resolveBeat - q.spec.durationBeats &&
          b < q.resolveBeat,
      );
      const bigQte = run.qtes.find(
        (q) =>
          !q.resolved &&
          (q.spec.kind === 'snipe' ||
            q.spec.kind === 'chain' ||
            q.spec.kind === 'lane_shuffle' ||
            q.spec.kind === 'finale_step') &&
          q.resolveBeat === b,
      );

      if (parry) {
        tickColor = '#38bdf8';
        tickW = 5;
        tickH = 16;
      } else if (hold) {
        tickColor = '#0ea5e9';
        tickW = 6;
        tickH = 14;
      } else if (silence) {
        tickColor = '#52525b';
        tickW = 2;
        tickH = 6;
      } else if (bigQte) {
        tickColor = '#fb923c';
        tickW = 5;
        tickH = 16;
      }
    }

    const ty = cy - Math.floor(tickH / 2);
    const lx = cx - dist - Math.floor(tickW / 2);
    const rx = cx + dist - Math.floor(tickW / 2);

    ctx.fillStyle = '#05070a';
    ctx.fillRect(lx - 1, ty - 1, tickW + 2, tickH + 2);
    ctx.fillRect(rx - 1, ty - 1, tickW + 2, tickH + 2);
    ctx.fillStyle = tickColor;
    ctx.fillRect(lx, ty, tickW, tickH);
    ctx.fillRect(rx, ty, tickW, tickH);
  }
}
