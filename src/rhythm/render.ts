/**
 * Portrait One-Column Pixel Battlefield Renderer for Patapon-Style Rhythm Commander.
 * (Frank Frazetta / Julie Bell / Ken Kelly / Joe Jusko × TMNT Cowabunga Collection)
 *
 * - 224px integer pixel buffer (`imageSmoothingEnabled = false`) snapped to whole device pixels.
 * - Warband anchored in the lower third; persistent enemies, barricades, and guarded cells
 *   sit at exact column bands (`1..8` ahead) with clear wind-up glows & range bands.
 * - Screen shake moves scenery, warband, and FX ONLY — the bar clock and enemy telegraphs
 *   NEVER shake!
 */
import type { PaintedArtBank } from '../render/art_bank';
import {
  enemyDistance,
  getIncomingThreat,
  livingEnemies,
  livingUnits,
  VISIBLE_BANDS,
} from './battle';
import type { BattleCell, BattleEnemy, RhythmRunState } from './types';

export interface PlayfieldRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export function computePlayfieldRect(
  cssW: number,
  cssH: number,
  dprOverride?: number,
): PlayfieldRect {
  const maxW = Math.min(cssW, Math.max(360, Math.round(cssH * 0.56)));
  const dpr = Math.max(
    1,
    dprOverride ?? (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1),
  );
  const deviceScale = Math.floor((maxW * dpr) / 224);
  const snappedW = deviceScale >= 1 ? (deviceScale * 224) / dpr : maxW;
  const w = snappedW >= maxW * 0.82 ? snappedW : maxW;
  const x = Math.round((cssW - w) / 2);
  return { x, y: 0, w, h: cssH };
}

const WARBAND_Y_NORM = 0.65;
const BAND_TOP_NORM = 0.23;

function bandToY(bandDist: number, rh: number): number {
  const clamped = Math.max(-0.5, Math.min(VISIBLE_BANDS + 0.5, bandDist));
  const t = clamped / VISIBLE_BANDS;
  return Math.round((WARBAND_Y_NORM - t * (WARBAND_Y_NORM - BAND_TOP_NORM)) * rh);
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
// Renderer-Local FX State (Shake, Embers, Sparks, Sky Lightning)
// =============================================================================

interface PixelSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  color: string;
  size: number;
}

const fxState = {
  seed: -1,
  stageIndex: -1,
  lastStageTime: 0,
  lastEffectId: 0,
  shakeAmp: 0,
  shakeTimer: 0,
  shakeDur: 0.14,
  skyLightningTimer: 0,
  lastSkyBar: -1,
  sparks: [] as PixelSpark[],
  embers: [] as PixelSpark[],
  emberAccum: 0,
  rngState: 0x13579bdf,
};

function jRand(): number {
  let x = fxState.rngState | 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  fxState.rngState = x;
  return ((x >>> 0) % 10000) / 10000;
}

function triggerShake(amp: number, dur: number): void {
  if (amp >= fxState.shakeAmp || fxState.shakeTimer <= 0.02) {
    fxState.shakeAmp = Math.min(5.5, amp);
    fxState.shakeTimer = dur;
    fxState.shakeDur = dur;
  }
}

function spawnSparks(cx: number, cy: number, color: string, count: number): void {
  for (let i = 0; i < count; i++) {
    const a = -Math.PI * (0.08 + jRand() * 0.84);
    const spd = 34 + jRand() * 88;
    fxState.sparks.push({
      x: cx + (jRand() - 0.5) * 14,
      y: cy + (jRand() - 0.5) * 8,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - 16,
      age: 0,
      life: 0.22 + jRand() * 0.2,
      color: i % 3 === 0 ? '#ffffff' : color,
      size: jRand() > 0.5 ? 2 : 1,
    });
  }
  if (fxState.sparks.length > 96) fxState.sparks.splice(0, fxState.sparks.length - 96);
}

function updateFx(run: RhythmRunState, rw: number, rh: number): void {
  if (
    fxState.seed !== run.seed ||
    fxState.stageIndex !== run.stageIndex ||
    run.stageTime < fxState.lastStageTime - 0.5
  ) {
    fxState.seed = run.seed;
    fxState.stageIndex = run.stageIndex;
    fxState.lastStageTime = run.stageTime;
    fxState.lastEffectId = run.effects.reduce((m, e) => Math.max(m, e.id), 0);
    fxState.shakeAmp = 0;
    fxState.shakeTimer = 0;
    fxState.skyLightningTimer = 0;
    fxState.lastSkyBar = -1;
    fxState.sparks = [];
    fxState.embers = [];
    fxState.emberAccum = 0;
    fxState.rngState = run.seed ^ ((run.stageIndex + 1) * 0x9e3779b9) || 0x13579bdf;
    return;
  }

  const dt = Math.max(0.001, Math.min(0.05, run.stageTime - fxState.lastStageTime || 1 / 60));
  fxState.lastStageTime = run.stageTime;

  const curBar = Math.floor(run.visualBeat / 4);
  if (curBar !== fxState.lastSkyBar) {
    fxState.lastSkyBar = curBar;
    if ((run.stageIndex === 2 && curBar % 2 === 0) || (run.stageIndex === 0 && curBar % 4 === 2)) {
      fxState.skyLightningTimer = 0.22;
    }
  }
  if (fxState.skyLightningTimer > 0) {
    fxState.skyLightningTimer = Math.max(0, fxState.skyLightningTimer - dt);
  }

  let maxId = fxState.lastEffectId;
  for (const fx of run.effects) {
    if (fx.id <= fxState.lastEffectId) continue;
    if (fx.id > maxId) maxId = fx.id;
    const ex = Math.round(fx.x * rw);
    const ey = bandToY(fx.band, rh);
    if (fx.kind === 'war_call_nuke') {
      triggerShake(5.0, 0.26);
      spawnSparks(ex, ey, '#facc15', 18);
    } else if (fx.kind === 'enemy_hit') {
      triggerShake(4.2, 0.2);
      spawnSparks(ex, ey, '#ef4444', 12);
    } else if (fx.kind === 'parry_beam' || fx.kind === 'shield_block') {
      triggerShake(2.4, 0.14);
      spawnSparks(ex, ey, '#38bdf8', 10);
    } else {
      triggerShake(1.8, 0.1);
      spawnSparks(ex, ey, '#f97316', 9);
    }
  }
  fxState.lastEffectId = maxId;

  if (fxState.shakeTimer > 0) {
    fxState.shakeTimer = Math.max(0, fxState.shakeTimer - dt);
    if (fxState.shakeTimer <= 0) fxState.shakeAmp = 0;
  }

  for (let i = fxState.sparks.length - 1; i >= 0; i--) {
    const sp = fxState.sparks[i];
    if (!sp) continue;
    sp.age += dt;
    sp.vy += 200 * dt;
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    if (sp.age >= sp.life) fxState.sparks.splice(i, 1);
  }

  const rate = run.chant.fever ? 42 : 10;
  fxState.emberAccum += dt * rate;
  let guard = 0;
  while (fxState.emberAccum >= 1 && guard < 6) {
    fxState.emberAccum -= 1;
    guard += 1;
    fxState.embers.push({
      x: 8 + jRand() * (rw - 16),
      y: rh * (0.76 + jRand() * 0.12),
      vx: (jRand() - 0.5) * 16,
      vy: -(28 + jRand() * (run.chant.fever ? 55 : 28)),
      age: 0,
      life: 1.0 + jRand() * 0.8,
      color: run.chant.fever ? (jRand() > 0.5 ? '#fef08a' : '#f97316') : '#fb923c',
      size: run.chant.fever && jRand() > 0.5 ? 2 : 1,
    });
  }
  if (fxState.embers.length > 72) fxState.embers.splice(0, fxState.embers.length - 72);
  for (let i = fxState.embers.length - 1; i >= 0; i--) {
    const em = fxState.embers[i];
    if (!em) continue;
    em.age += dt;
    em.x += em.vx * dt;
    em.y += em.vy * dt;
    if (em.age >= em.life || em.y < rh * 0.08) fxState.embers.splice(i, 1);
  }
}

// =============================================================================
// Strict Integer Pixel-Art Primitives
// =============================================================================

function pxDot(ctx: CanvasRenderingContext2D, x: number, y: number, s = 1): void {
  ctx.fillRect(Math.round(x), Math.round(y), s, s);
}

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
  while (guard < 500) {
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

function pxLightning(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  outer: string,
  core: string,
  segments = 5,
  jitter = 6,
): void {
  let px = x0;
  let py = y0;
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const nx = i === segments ? x1 : x0 + (x1 - x0) * t + (jRand() - 0.5) * jitter * 2;
    const ny = i === segments ? y1 : y0 + (y1 - y0) * t + (jRand() - 0.5) * jitter * 2;
    pxLine(ctx, px, py, nx, ny, outer, 3);
    pxLine(ctx, px, py, nx, ny, core, 1);
    px = nx;
    py = ny;
  }
}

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
    while (x >= y && guard < 250) {
      pxDot(ctx, icx + x, icy + y);
      pxDot(ctx, icx + y, icy + x);
      pxDot(ctx, icx - y, icy + x);
      pxDot(ctx, icx - x, icy + y);
      pxDot(ctx, icx - x, icy - y);
      pxDot(ctx, icx - y, icy - x);
      pxDot(ctx, icx + y, icy - x);
      pxDot(ctx, icx + x, icy - y);
      y += 1;
      if (err < 0) err += 2 * y + 1;
      else {
        x -= 1;
        err += 2 * (y - x) + 1;
      }
      guard += 1;
    }
  }
}

function pxFilledDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
): void {
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const irx = Math.max(1, Math.round(rx));
  const iry = Math.max(1, Math.round(ry));
  ctx.fillStyle = color;
  for (let dy = -iry; dy <= iry; dy++) {
    const span = Math.round(irx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (iry * iry + 0.01))));
    if (span > 0) ctx.fillRect(icx - span, icy + dy, span * 2, 1);
  }
}

function pxShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): void {
  pxFilledDisc(ctx, cx, cy, rx, ry, 'rgba(4, 6, 9, 0.58)');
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

function drawApocalypticSky(
  rctx: CanvasRenderingContext2D,
  rw: number,
  skyH: number,
  run: RhythmRunState,
): void {
  const bands =
    run.stageIndex === 0
      ? ['#14080a', '#260d0e', '#451512', '#7c2414', '#b43b12', '#ea580c']
      : run.stageIndex === 1
        ? ['#090d16', '#111827', '#1e293b', '#431407', '#9a3412', '#ea580c']
        : ['#07120a', '#0c1f10', '#163016', '#284a18', '#4d7c0f', '#65a30d'];
  const bandH = Math.max(4, Math.ceil(skyH / bands.length));
  for (let i = 0; i < bands.length; i++) {
    rctx.fillStyle = bands[i] ?? '#14080a';
    rctx.fillRect(-8, i * bandH - 8, rw + 16, bandH + 9);
  }
  const drift = Math.floor(run.stageTime * 8) % rw;
  rctx.fillStyle = run.stageIndex === 2 ? 'rgba(163, 230, 53, 0.22)' : 'rgba(254, 215, 170, 0.22)';
  for (let i = 0; i < 6; i++) {
    const cx = ((((i * 44 - drift) % (rw + 48)) + (rw + 48)) % (rw + 48)) - 24;
    const cy = Math.max(8, skyH - 24) + (i % 3) * 5;
    rctx.fillRect(cx, cy, 32, 4);
    rctx.fillRect(cx + 6, cy - 3, 18, 3);
  }
  rctx.fillStyle = run.stageIndex === 2 ? '#0b190d' : run.stageIndex === 1 ? '#111622' : '#1c0c0b';
  for (const [sx, sw, sh] of [
    [6, 26, 16],
    [36, 34, 22],
    [74, 22, 12],
    [108, 40, 24],
    [152, 30, 18],
    [186, 36, 22],
    [214, 24, 14],
  ] as const) {
    const peakY = Math.max(6, skyH - sh);
    for (let row = 0; row < sh; row += 2) {
      const w = Math.max(2, Math.round((sw * (row + 2)) / sh));
      rctx.fillRect(Math.round(sx - w / 2), peakY + row, w, 2);
    }
  }
  if (fxState.skyLightningTimer > 0) {
    const lx = 36 + ((fxState.lastSkyBar * 67) % (rw - 72));
    pxLightning(
      rctx,
      lx,
      Math.max(4, skyH - 32),
      lx + (fxState.lastSkyBar % 2 === 0 ? 1 : -1) * 18,
      skyH,
      run.stageIndex === 2 ? '#84cc16' : '#f97316',
      '#fefce8',
      4,
      6,
    );
  }
}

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
      ctx.globalAlpha = 0.72;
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

function drawMiniHpBar(
  rctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  w: number,
  hp: number,
  maxHp: number,
  color: string,
): void {
  const frac = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
  const x = Math.round(cx - w / 2);
  rctx.fillStyle = '#05070a';
  rctx.fillRect(x - 1, y - 1, w + 2, 5);
  rctx.fillStyle = '#1e293b';
  rctx.fillRect(x, y, w, 3);
  rctx.fillStyle = color;
  rctx.fillRect(x, y, Math.max(1, Math.round(w * frac)), 3);
}

// =============================================================================
// Main Portrait One-Column Render Pass
// =============================================================================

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

  ctx.fillStyle = '#07090c';
  ctx.fillRect(0, 0, cssW, cssH);

  const pf = computePlayfieldRect(cssW, cssH, dpr);
  const rw = 224;
  const rh = Math.max(320, Math.round((rw * pf.h) / Math.max(1, pf.w)));
  const rctx = ensureRetroBuffer(rw, rh);

  const beat = run.visualBeat;
  const beatFrac = beat - Math.floor(beat);
  const beatPulse = Math.pow(Math.max(0, 1 - beatFrac * 2.8), 2);
  const fever = run.chant.fever;

  updateFx(run, rw, rh);

  const shakeFrac = fxState.shakeDur > 0 ? fxState.shakeTimer / fxState.shakeDur : 0;
  const shakeMag = fxState.shakeAmp * shakeFrac;
  const shakeX = shakeMag > 0.2 ? Math.round((jRand() * 2 - 1) * shakeMag) : 0;
  const shakeY = shakeMag > 0.2 ? Math.round((jRand() * 2 - 1) * shakeMag) : 0;

  // Track visible enemy screen positions for Pass-2 unshaken telegraph badges!
  const telegraphBadges: {
    readonly cx: number;
    readonly y: number;
    readonly text: string;
    readonly color: string;
  }[] = [];
  const rangeLabels: { readonly y: number; readonly text: string; readonly color: string }[] = [];

  if (rctx) {
    rctx.save();
    rctx.fillStyle = '#120f0d';
    rctx.fillRect(0, 0, rw, rh);

    // Screen shake moves scenery, warband, and FX ONLY; range bands & telegraphs stay steady!
    rctx.translate(shakeX, shakeY);
    const steady = (draw: () => void): void => {
      rctx.translate(-shakeX, -shakeY);
      draw();
      rctx.translate(shakeX, shakeY);
    };

    const pixelsPerBand = Math.round(((WARBAND_Y_NORM - BAND_TOP_NORM) * rh) / VISIBLE_BANDS);
    const scrollPx = Math.floor(run.battle.warbandVisualPos * pixelsPerBand);

    // 1. Scrolling Vertical Biome Column (8px horizontal edge bleed for shake!)
    const biomeImg = art.rhythm.biomes[run.stageIndex] ?? art.rhythm.biomes[0];
    if (biomeImg) {
      const th = biomeImg.height;
      const bw = biomeImg.width;
      const offY = ((scrollPx % th) + th) % th;
      for (let ty = -th; ty < rh + th; ty += th) {
        rctx.drawImage(biomeImg, 0, ty + offY);
        rctx.drawImage(biomeImg, 0, 0, 8, th, -8, ty + offY, 8, th);
        rctx.drawImage(biomeImg, Math.max(0, bw - 8), 0, 8, th, rw, ty + offY, 8, th);
      }
      rctx.fillStyle = fever ? 'rgba(52, 18, 4, 0.2)' : 'rgba(10, 10, 12, 0.24)';
      rctx.fillRect(-8, -8, rw + 16, rh + 16);
    }

    // 1b. Scrolling Shoulder Props
    const propsSheet = art.rhythm.props;
    if (propsSheet) {
      const propSpacing = 76;
      const firstRow = Math.floor(scrollPx / propSpacing) - 1;
      for (let r = 0; r < 7; r++) {
        const rowId = firstRow + r;
        const py = 96 + ((rowId * propSpacing - scrollPx) % (propSpacing * 7));
        const wy = py < 50 ? py + propSpacing * 7 : py > rh ? py - propSpacing * 7 : py;
        if (wy < 92 || wy > rh - 44) continue;
        const idx = Math.abs((rowId * 37 + run.stageIndex * 13) % 4);
        const px = rowId % 2 === 0 ? 18 : rw - 18;
        pxShadow(rctx, px, wy - 3, 12, 4);
        drawStripFrame(rctx, propsSheet, 4, idx, px, wy);
      }
    }

    // 1c. Apocalyptic Sky + Fortified Bastion Horizon
    const horizonY = Math.round(rh * 0.11);
    drawApocalypticSky(rctx, rw, horizonY + 8, run);
    const horizonImg = art.rhythm.horizons[run.stageIndex] ?? art.rhythm.horizons[0];
    if (horizonImg) {
      const hw = horizonImg.width;
      const hh = horizonImg.height;
      rctx.drawImage(horizonImg, 0, horizonY);
      rctx.drawImage(horizonImg, 0, 0, 8, hh, -8, horizonY, 8, hh);
      rctx.drawImage(horizonImg, Math.max(0, hw - 8), 0, 8, hh, rw, horizonY, 8, hh);
      const flicker = Math.sin(run.stageTime * 19) * 2 + Math.cos(run.stageTime * 31);
      const torchCol =
        run.stageIndex === 2 ? 'rgba(132, 204, 22, 0.24)' : 'rgba(251, 146, 60, 0.24)';
      for (const tx of [22, 78, 146, 202]) {
        pxFilledDisc(rctx, tx, horizonY + 26, 13 + flicker, 11 + flicker * 0.6, torchCol);
      }
    }

    // 2. Unshaken Single-Column Band Ruler & Class Range Rings (bands 1..8)
    const aliveUnits = livingUnits(run.battle);
    const hasSpears = aliveUnits.some((u) => u.unitClass === 'boyz');
    const hasLootas = aliveUnits.some((u) => u.unitClass === 'lootas');
    const hasVolley = run.battle.knownCommands.includes('volley');
    steady(() => {
      for (let band = 1; band <= VISIBLE_BANDS; band++) {
        const by = bandToY(band, rh);
        const isMelee = band === 1;
        const isSpear = band === 2 && hasSpears;
        const isLoota = band === 3 && hasLootas;
        const isVolley = band === 4 && hasVolley;
        rctx.fillStyle = isMelee
          ? 'rgba(250, 204, 21, 0.38)'
          : isVolley
            ? 'rgba(56, 189, 248, 0.3)'
            : isLoota
              ? 'rgba(74, 222, 128, 0.25)'
              : isSpear
                ? 'rgba(251, 146, 60, 0.24)'
                : 'rgba(255, 255, 255, 0.07)';
        rctx.fillRect(20, by, rw - 40, isMelee ? 2 : 1);
        if (isMelee) {
          rangeLabels.push({ y: pf.y + (by / rh) * pf.h, text: 'MELEE', color: '#fde047' });
        } else if (isSpear) {
          rangeLabels.push({ y: pf.y + (by / rh) * pf.h, text: 'SPEAR', color: '#fdba74' });
        } else if (isLoota) {
          rangeLabels.push({ y: pf.y + (by / rh) * pf.h, text: 'LOOTA', color: '#86efac' });
        } else if (isVolley) {
          rangeLabels.push({ y: pf.y + (by / rh) * pf.h, text: 'VOLLEY', color: '#7dd3fc' });
        }
      }
    });

    // 2b. Scorched March / Burna Fire Bands
    for (const fb of run.battle.fireBands) {
      const dist = fb.pos - run.battle.warbandVisualPos;
      if (dist < -0.5 || dist > VISIBLE_BANDS) continue;
      const fy = bandToY(dist, rh);
      pxFilledDisc(rctx, rw * 0.5, fy, 42, 8, 'rgba(249, 115, 22, 0.35)');
      pxFilledDisc(rctx, rw * 0.5, fy, 26, 4, 'rgba(254, 240, 138, 0.3)');
    }

    // 3. Guarded Prison Cells along the Column
    const rArt = art.rhythm;
    const drawCell = (cell: BattleCell): void => {
      if (cell.freed) return;
      const dist = cell.pos - run.battle.warbandVisualPos;
      if (dist < -0.5 || dist > VISIBLE_BANDS + 0.5) return;
      const cy = bandToY(dist, rh);
      const cx = Math.round(rw * 0.72);
      pxFilledDisc(rctx, cx, cy - 10, 22, 14, 'rgba(74, 222, 128, 0.24)');
      pxCircle(rctx, cx, cy - 12, 20, '#4ade80', 1);
      pxShadow(rctx, cx, cy + 2, 18, 5);
      drawStripFrame(rctx, rArt.orcCell, 2, 0, cx, cy + 4);
      drawMiniHpBar(rctx, cx, cy - 48, 28, cell.hp, cell.maxHp, '#4ade80');
      telegraphBadges.push({
        cx: pf.x + (cx / rw) * pf.w,
        y: pf.y + ((cy - 54) / rh) * pf.h,
        text: cell.teachesCommand.toUpperCase(),
        color: '#4ade80',
      });
    };
    for (const c of run.battle.cells) drawCell(c);

    // 4. Persistent Enemies along the Column (sorted far -> near for 3/4 depth)
    const alive = livingEnemies(run.battle).sort((a, b) => b.pos - a.pos);
    const bandSlotCounts = new Map<number, number>();
    const drawEnemy = (e: BattleEnemy): void => {
      const dist = e.pos - run.battle.warbandVisualPos;
      if (dist < -0.2 || dist > VISIBLE_BANDS + 0.5) return;
      const countAtBand = bandSlotCounts.get(e.pos) ?? 0;
      bandSlotCounts.set(e.pos, countAtBand + 1);
      const xOff = countAtBand === 0 ? 0 : countAtBand % 2 === 1 ? -34 : 34;
      const cx = Math.round(rw * 0.5 + xOff);
      const cy = bandToY(dist, rh);
      const stepFrame = Math.floor(beat * 1.5) % 2;

      // R2/R5: Strict ONE-COLOUR-ONE-MEANING unshaken telegraph rings:
      // RED (#ef4444) = lands NEXT bar (●) | AMBER (#f59e0b) = winding up (●●) | BLUE (#38bdf8) = Call-Out
      const bandD = enemyDistance(run.battle, e);
      const isHeavyUnit = e.kind === 'brute' || e.kind === 'champion' || e.kind === 'mortar';
      const isHeavyWindup = isHeavyUnit && e.intent === 'windup';
      const isHeavyStrike =
        e.intent === 'swing' ||
        e.intent === 'mortar_blast' ||
        e.intent === 'boss_sweep' ||
        e.intent === 'boss_slam';
      const rearY = isHeavyWindup
        ? -6 - Math.round(beatPulse * 4)
        : isHeavyStrike
          ? -3 + Math.round(beatPulse * 5)
          : 0;

      steady(() => {
        if (e.intent === 'callout' || e.intent === 'silence_callout') {
          pxFilledDisc(
            rctx,
            cx,
            cy - 6,
            26 + Math.round(beatPulse * 4),
            16,
            'rgba(56, 189, 248, 0.34)',
          );
          pxCircle(rctx, cx, cy - 6, 22 + Math.round(beatPulse * 3), '#38bdf8', 2);
        } else if (isHeavyStrike) {
          // Big unmistakable RED danger zone for heavy attacks landing NEXT bar!
          pxFilledDisc(
            rctx,
            cx,
            cy - 8,
            30 + Math.round(beatPulse * 6),
            19,
            'rgba(239, 68, 68, 0.42)',
          );
          pxCircle(rctx, cx, cy - 8, 26 + Math.round(beatPulse * 5), '#ef4444', 2);
          // Retreat-only mortar_blast / boss_slam paints a pulsing RED target reticle right over the Warband!
          if (e.intent === 'mortar_blast' || e.intent === 'boss_slam') {
            const wy = Math.round(WARBAND_Y_NORM * rh);
            pxCircle(rctx, rw * 0.5, wy - 6, 44 + Math.round(beatPulse * 6), '#ef4444', 2);
            pxFilledDisc(rctx, rw * 0.5, wy - 6, 40, 14, 'rgba(239, 68, 68, 0.22)');
          }
        } else if (e.intent === 'boss_summon') {
          // Purple/Amber summoning sigil around the Champion
          pxFilledDisc(rctx, cx, cy - 8, 28, 18, 'rgba(245, 158, 11, 0.34)');
          pxCircle(rctx, cx, cy - 8, 24 + Math.round(beatPulse * 4), '#f59e0b', 2);
        } else if (e.intent === 'shoot' && bandD <= e.range) {
          // Compact RED ring for normal shots landing NEXT bar (keeps heavy swings visually distinct!)
          pxFilledDisc(rctx, cx, cy - 6, 15, 9, 'rgba(239, 68, 68, 0.26)');
          pxCircle(rctx, cx, cy - 6, 13, '#ef4444', 1);
        } else if (e.intent === 'windup') {
          // Big AMBER wind-up ring (lands the bar AFTER — 2 pips ●●!)
          pxFilledDisc(
            rctx,
            cx,
            cy - 8,
            26 + Math.round(beatPulse * 4),
            16,
            'rgba(245, 158, 11, 0.34)',
          );
          pxCircle(rctx, cx, cy - 8, 22 + Math.round(beatPulse * 3), '#f59e0b', 2);
        } else if (e.intent === 'staggered') {
          pxCircle(rctx, cx, cy - 10, 18, '#facc15', 1);
        }
      });

      pxShadow(rctx, cx, cy + 2, e.kind === 'champion' ? 28 : 15, 5);

      if (e.kind === 'champion') {
        const bFrame =
          e.staggerBars > 0 ? 2 : isHeavyWindup || isHeavyStrike ? 1 : beatPulse > 0.5 ? 1 : 0;
        drawStripFrame(
          rctx,
          rArt.rivalBoss,
          3,
          bFrame,
          cx,
          cy + 8 + rearY,
          e.hitFlash > 0 || isHeavyStrike,
        );
        drawMiniHpBar(rctx, cx, cy - 64 + rearY, 68, e.hp, e.maxHp, '#84cc16');
      } else if (e.kind === 'elite') {
        drawStripFrame(
          rctx,
          rArt.rivalBoss,
          3,
          e.staggerBars > 0 ? 2 : 1,
          cx,
          cy + 6,
          e.hitFlash > 0,
        );
        drawMiniHpBar(rctx, cx, cy - 58, 44, e.hp, e.maxHp, '#38bdf8');
      } else if (e.kind === 'brute') {
        drawStripFrame(
          rctx,
          rArt.rivalBunker,
          2,
          isHeavyStrike || isHeavyWindup ? 1 : 0,
          cx,
          cy + 6 + rearY,
          e.hitFlash > 0 || isHeavyStrike,
        );
        drawMiniHpBar(rctx, cx, cy - 54 + rearY, 36, e.hp, e.maxHp, '#f59e0b');
      } else if (e.kind === 'mortar') {
        // Siege Mortar artillery piece with upward barrel silhouette
        drawStripFrame(
          rctx,
          rArt.rivalBunker,
          2,
          isHeavyStrike || isHeavyWindup ? 1 : 0,
          cx,
          cy + 5 + rearY,
          e.hitFlash > 0 || isHeavyStrike,
        );
        // Artillery barrel + amber fuse glint
        rctx.fillStyle = '#475569';
        rctx.fillRect(cx - 5, cy - 38 + rearY, 10, 14);
        rctx.fillStyle = isHeavyStrike ? '#ef4444' : isHeavyWindup ? '#f59e0b' : '#cbd5e1';
        rctx.fillRect(cx - 4, cy - 40 + rearY, 8, 4);
        drawMiniHpBar(rctx, cx, cy - 52 + rearY, 30, e.hp, e.maxHp, '#f97316');
      } else if (e.kind === 'shield_bearer') {
        // Heavy Iron Shield-Bearer with unmistakable metallic tower shield in front!
        drawStripFrame(rctx, rArt.rivalTrooper, 2, stepFrame, cx, cy + 4, e.hitFlash > 0);
        if (e.staggerBars <= 0) {
          rctx.fillStyle = '#64748b';
          rctx.fillRect(cx - 12, cy - 22, 24, 18);
          rctx.fillStyle = '#e2e8f0';
          rctx.fillRect(cx - 11, cy - 21, 22, 3);
          rctx.fillStyle = '#334155';
          rctx.fillRect(cx - 9, cy - 16, 18, 9);
        }
        drawMiniHpBar(rctx, cx, cy - 48, 28, e.hp, e.maxHp, '#94a3b8');
      } else if (e.kind === 'barricade') {
        drawStripFrame(rctx, rArt.props, 4, 2, cx, cy + 4, e.hitFlash > 0);
        drawStripFrame(rctx, rArt.props, 4, 2, cx - 18, cy + 4, e.hitFlash > 0);
        drawStripFrame(rctx, rArt.props, 4, 2, cx + 18, cy + 4, e.hitFlash > 0);
        drawMiniHpBar(rctx, cx, cy - 42, 42, e.hp, e.maxHp, '#a8a29e');
      } else {
        drawStripFrame(rctx, rArt.rivalTrooper, 2, stepFrame, cx, cy + 4, e.hitFlash > 0);
        if (e.kind === 'gunner') {
          rctx.fillStyle = '#38bdf8';
          rctx.fillRect(cx - 4, cy - 34, 8, 2);
        } else if (e.isSummoned) {
          rctx.fillStyle = '#a3e635';
          rctx.fillRect(cx - 5, cy - 34, 10, 2);
        }
        drawMiniHpBar(
          rctx,
          cx,
          cy - 46,
          24,
          e.hp,
          e.maxHp,
          e.kind === 'gunner' ? '#38bdf8' : e.isSummoned ? '#a3e635' : '#ef4444',
        );
      }

      // Queue crisp unshaken intent label with countdown pips (●● amber -> ● red) & named boss moves!
      let badge = '';
      let col = '#facc15';
      if (e.intent === 'boss_sweep') {
        badge = `● SWEEP ${e.intentDamage} · DEFEND!`;
        col = '#ef4444';
      } else if (e.intent === 'boss_slam') {
        badge = `● SLAM ${e.intentDamage} · RETREAT!`;
        col = '#ef4444';
      } else if (e.intent === 'mortar_blast') {
        badge = `● BLAST ${e.intentDamage} · RETREAT!`;
        col = '#ef4444';
      } else if (e.intent === 'boss_summon') {
        badge = '● SUMMON · VOLLEY!';
        col = '#f59e0b';
      } else if (e.intent === 'swing') {
        badge = `● SWING ${e.intentDamage}`;
        col = '#ef4444';
      } else if (e.intent === 'windup') {
        badge =
          e.pendingAttack === 'boss_sweep'
            ? '●● SWEEP WIND-UP'
            : e.pendingAttack === 'boss_slam'
              ? '●● SLAM WIND-UP'
              : e.pendingAttack === 'mortar_blast'
                ? '●● MORTAR AIM'
                : '●● WIND-UP';
        col = '#f59e0b';
      } else if (e.intent === 'shoot' && bandD <= e.range) {
        badge = `● FIRE ${e.intentDamage}`;
        col = '#ef4444';
      } else if (e.intent === 'callout' || e.intent === 'silence_callout') {
        badge = '● CALL-OUT';
        col = '#38bdf8';
      } else if (e.intent === 'staggered') {
        badge = 'STUNNED!';
        col = '#fef08a';
      } else if (e.kind === 'shield_bearer') {
        badge = 'SHIELDED';
        col = '#cbd5e1';
      }
      if (badge) {
        const yOff =
          e.kind === 'champion' ? 74 : e.kind === 'elite' ? 66 : e.kind === 'brute' ? 62 : 54;
        telegraphBadges.push({
          cx: pf.x + (cx / rw) * pf.w,
          y: pf.y + ((cy - yOff + rearY) / rh) * pf.h,
          text: badge,
          color: col,
        });
      }
    };
    for (const e of alive) drawEnemy(e);

    // 4b. Searchlight Sweep Visual during Silence Call-Out!
    const co = run.callout.active;
    if (co && !co.resolved && co.kind === 'silence') {
      const towerX = Math.round(rw * 0.5);
      const towerY = horizonY + 52;
      drawStripFrame(rctx, rArt.rivalSearchlight, 2, co.broken ? 1 : 0, towerX, towerY);
      const sweepX = Math.round(rw * (0.2 + 0.6 * (0.5 + 0.5 * Math.sin(run.stageTime * 3.5))));
      rctx.save();
      rctx.fillStyle = co.broken ? 'rgba(239, 68, 68, 0.34)' : 'rgba(250, 204, 21, 0.22)';
      rctx.beginPath();
      rctx.moveTo(towerX, towerY - 12);
      rctx.lineTo(sweepX - 38, Math.round(WARBAND_Y_NORM * rh) + 20);
      rctx.lineTo(sweepX + 38, Math.round(WARBAND_Y_NORM * rh) + 20);
      rctx.closePath();
      rctx.fill();
      rctx.restore();
    }

    // 5. SPACE ORC WARBAND IN LOWER THIRD (Commander + Squad + Twin War-Drummers!)
    const warbandY = Math.round(WARBAND_Y_NORM * rh);
    const isResponding = run.chant.barKind === 'response' && !run.battle.stalledThisBar;
    const isAttacking =
      isResponding &&
      (run.battle.activeOrder === 'attack' ||
        run.battle.activeOrder === 'charge' ||
        run.battle.activeOrder === 'volley' ||
        run.battle.activeOrder === 'war_call');
    const isDefending = isResponding && run.battle.activeOrder === 'defend';
    const beatInBar = Math.floor(beat) % 4;
    const hop = isResponding ? Math.round(beatPulse * 6) : Math.round(beatPulse * 3.5);

    // Shield wall glow when Defending!
    if (isDefending) {
      pxFilledDisc(rctx, rw * 0.5, warbandY - 18, 68, 12, 'rgba(56, 189, 248, 0.3)');
      pxLine(rctx, 42, warbandY - 26, rw - 42, warbandY - 26, '#0284c7', 5);
      pxLine(rctx, 46, warbandY - 27, rw - 46, warbandY - 27, '#e0f2fe', 2);
    }

    // R4: Charged Ready Golden Aura around the Warband!
    if (run.battle.chargedReady) {
      pxFilledDisc(
        rctx,
        rw * 0.5,
        warbandY - 4,
        64 + Math.round(beatPulse * 6),
        24,
        'rgba(250, 204, 21, 0.24)',
      );
      pxCircle(rctx, rw * 0.5, warbandY - 4, 54 + Math.round(beatPulse * 5), '#facc15', 2);
    }

    // R4: Fever visibly changes HOW units attack (Spear Boyz twin spear streaks, Loota burst tracers!)
    if (fever && isAttacking && beatPulse > 0.25) {
      for (const u of aliveUnits) {
        if (u.unitClass === 'boyz') {
          pxLine(rctx, rw * 0.5 - 24, warbandY - 16, rw * 0.5 - 12, bandToY(2, rh), '#fef08a', 2);
          pxLine(rctx, rw * 0.5 + 24, warbandY - 16, rw * 0.5 + 12, bandToY(2, rh), '#facc15', 2);
        } else if (u.unitClass === 'lootas') {
          pxLine(rctx, rw * 0.5 - 28, warbandY + 4, rw * 0.5 - 8, bandToY(4, rh), '#4ade80', 2);
          pxLine(rctx, rw * 0.5 + 28, warbandY + 4, rw * 0.5 + 8, bandToY(4, rh), '#bbf7d0', 2);
        }
      }
    }

    // R3: Individual Units in True Patapon Formation!
    // Row 0 = Shield Boyz front (step forward on Defend), Row 1 = Spear/Burnas middle,
    // Row 2 = Lootas back, Row 3 = Warboss Flag-Bearer & Twin War-Drummers at the rear!
    const rows: [typeof aliveUnits, typeof aliveUnits, typeof aliveUnits] = [[], [], []];
    for (const u of aliveUnits) {
      rows[u.row].push(u);
    }
    const rowYOff: readonly [number, number, number] = [
      isDefending ? -28 : -18,
      isDefending ? -6 : -4,
      isDefending ? 10 : 10,
    ];
    // V-formation stagger so Shield front, Spear/Burna flanks, and Loota backline never overlap HP bars!
    const rowPairSpread: readonly [number, number, number] = [38, 80, 118];

    for (let r = 0; r < 3; r++) {
      const list = rows[r];
      if (!list || list.length === 0) continue;
      const spread =
        list.length <= 2 ? (rowPairSpread[r] ?? 44) : Math.min(34, Math.floor(136 / list.length));
      const startX = rw * 0.5 - ((list.length - 1) * spread) / 2;
      for (let i = 0; i < list.length; i++) {
        const u = list[i];
        if (!u) continue;
        const sx = Math.round(startX + i * spread);
        const crouch = isDefending && u.row > 0 ? 3 : 0;
        const sy = warbandY + (rowYOff[r] ?? 0) + crouch;
        pxShadow(rctx, sx, sy - 2, 11, 3);
        if (u.unitClass === 'lootas') {
          drawStripFrame(
            rctx,
            rArt.orcGunner,
            2,
            isAttacking ? 1 : 0,
            sx,
            sy - hop,
            u.hitFlash > 0,
          );
        } else {
          drawStripFrame(
            rctx,
            rArt.orcRaider,
            3,
            isResponding ? 2 : isAttacking ? 1 : 0,
            sx,
            sy - hop,
            u.hitFlash > 0,
          );
          if (u.unitClass === 'shield_boyz') {
            rctx.fillStyle = isDefending ? '#7dd3fc' : '#38bdf8';
            rctx.fillRect(sx - 8, sy - 16 - hop, 16, 4);
          } else if (u.unitClass === 'burnas') {
            rctx.fillStyle = '#f97316';
            rctx.fillRect(sx - 5, sy - 22 - hop, 10, 3);
          } else {
            // Spear tip glint for Spear Boyz!
            rctx.fillStyle = '#fef08a';
            rctx.fillRect(sx + 4, sy - 28 - hop, 2, 8);
          }
        }
        // Individual unit HP bar!
        const hpCol =
          u.unitClass === 'shield_boyz'
            ? '#38bdf8'
            : u.unitClass === 'lootas'
              ? '#4ade80'
              : u.unitClass === 'burnas'
                ? '#f97316'
                : '#facc15';
        drawMiniHpBar(rctx, sx, sy - 34 - hop, 18, u.hp, u.maxHp, hpCol);
      }
    }

    // Warboss Flag-Bearer centered at the rear with War-Banner!
    const flagY = warbandY + 22;
    if (fever) {
      pxFilledDisc(rctx, rw * 0.5, flagY - 14, 26, 15, 'rgba(249, 115, 22, 0.28)');
    }
    // War-Banner pole & pennant behind the Warboss
    rctx.fillStyle = '#d6d3d1';
    rctx.fillRect(Math.round(rw * 0.5) + 12, flagY - 46 - hop, 2, 34);
    rctx.fillStyle = fever ? '#f97316' : '#dc2626';
    rctx.fillRect(Math.round(rw * 0.5) + 14, flagY - 45 - hop, 12, 10);
    rctx.fillStyle = '#fef08a';
    rctx.fillRect(Math.round(rw * 0.5) + 16, flagY - 42 - hop, 6, 4);

    pxShadow(rctx, rw * 0.5, flagY + 2, 17, 5);
    const bossFrame = isResponding ? 3 : isAttacking ? 2 : Math.floor(beat) % 2;
    drawStripFrame(
      rctx,
      rArt.orcBoss,
      4,
      bossFrame,
      rw * 0.5,
      flagY + 4 - hop,
      run.playerHitFlash > 0.12,
    );
    drawMiniHpBar(
      rctx,
      rw * 0.5,
      flagY - 42 - hop,
      32,
      run.battle.morale,
      run.battle.maxMorale,
      '#4ade80',
    );

    // Twin War-Drummers (Left = DUM, Right = KA!)
    const drummerY = warbandY + 44;
    const leftDrumX = 48;
    const rightDrumX = rw - 48;
    if (fever && beatPulse > 0.2) {
      pxLightning(
        rctx,
        leftDrumX + 12,
        drummerY - 14,
        rightDrumX - 12,
        drummerY - 14,
        '#f97316',
        '#fefce8',
        6,
        5,
      );
    }
    for (const [dx, flash, isRight] of [
      [leftDrumX, run.leftDrumFlash, false],
      [rightDrumX, run.rightDrumFlash, true],
    ] as const) {
      const lit = flash > 0.15;
      // Drummers visibly keep time on EVERY beat (alternating raise/tap on 1-2-3-4)!
      const grooveActive = beatInBar % 2 === (isRight ? 1 : 0);
      const frame = lit ? 3 : isResponding ? (grooveActive ? 2 : 1) : grooveActive ? 1 : 0;
      const drumBob = lit ? 4 : Math.round(beatPulse * 2.5);
      pxShadow(rctx, dx, drummerY - 2, 14, 4);
      if (lit) {
        pxCircle(
          rctx,
          dx,
          drummerY - 12,
          16 + Math.round((1 - flash) * 8),
          isRight ? '#7dd3fc' : '#fef08a',
          2,
        );
      } else if (run.phase === 'playing' && run.chant.barKind === 'call' && beatInBar < 3) {
        // Spatial converging anticipation ring: shrinks cleanly onto the drum head as beatFrac -> 1!
        const approachR = 14 + Math.round((1 - beatFrac) * 16);
        pxCircle(
          rctx,
          dx,
          drummerY - 12,
          approachR,
          beatFrac > 0.75 ? 'rgba(254, 240, 138, 0.7)' : 'rgba(250, 204, 21, 0.28)',
          1,
        );
      }
      drawStripFrame(rctx, rArt.orcDrummer, 4, frame, dx, drummerY - drumBob);
    }

    // 6. Effects, Sparks, Embers & Fever Flames
    for (const em of fxState.embers) {
      rctx.fillStyle = em.color;
      rctx.fillRect(Math.round(em.x), Math.round(em.y), em.size, em.size);
    }
    for (const sp of fxState.sparks) {
      rctx.fillStyle = sp.color;
      rctx.fillRect(Math.round(sp.x), Math.round(sp.y), sp.size, sp.size);
    }
    if (fever) {
      for (let fy = 96; fy < rh - 36; fy += 18) {
        const fh = 5 + Math.round((Math.sin(run.stageTime * 22 + fy) + 1) * 0.5 * 5);
        rctx.fillStyle = '#f97316';
        rctx.fillRect(0, fy, fh, 10);
        rctx.fillRect(rw - fh, fy, fh, 10);
        rctx.fillStyle = '#fef08a';
        rctx.fillRect(0, fy + 2, Math.max(2, fh - 3), 6);
        rctx.fillRect(rw - Math.max(2, fh - 3), fy + 2, Math.max(2, fh - 3), 6);
      }
    }

    for (const fx of run.effects) {
      const frac = Math.min(1, fx.age / Math.max(0.01, fx.duration));
      const ex = Math.round(fx.x * rw);
      const ey = bandToY(fx.band, rh);
      if (fx.kind === 'hit_burst' || fx.kind === 'charge_slash' || fx.kind === 'enemy_hit') {
        drawVfxFrame(rctx, art.vfx.explosion, 4, 2, frac * 8, ex, ey, 56, 1 - frac * 0.15);
      } else if (fx.kind === 'parry_beam' || fx.kind === 'volley_salvo') {
        const ty = bandToY(fx.targetBand ?? 4, rh);
        pxLine(rctx, ex, ey, ex, ty, fx.kind === 'parry_beam' ? '#0284c7' : '#f97316', 5);
        pxLine(rctx, ex, ey, ex, ty, '#fefce8', 2);
        drawVfxFrame(rctx, art.vfx.muzzleHit, 2, 2, 1, ex, ty, 44, 1 - frac);
      } else if (fx.kind === 'shield_block') {
        pxCircle(rctx, ex, ey - 10, 22 + frac * 34, '#38bdf8', 2);
      } else if (fx.kind === 'cell_freed' || fx.kind === 'rally_wave') {
        pxCircle(rctx, ex, ey - 8, 20 + frac * 54, '#4ade80', 2);
      } else if (fx.kind === 'war_call_nuke') {
        drawVfxFrame(rctx, art.vfx.nuke, 4, 2, frac * 8, ex, ey, 140, 1 - frac * 0.12);
        if (frac < 0.28) {
          rctx.fillStyle = `rgba(255, 251, 235, ${(0.28 - frac) * 1.5})`;
          rctx.fillRect(-8, -8, rw + 16, rh + 16);
        }
      }
    }

    // R4: Active War God Miracle Weather Overlay (Quake / Storm / Blood-Rain / Thunder!)
    const miracle = run.battle.activeMiracle;
    if (miracle) {
      if (miracle.kind === 'storm') {
        for (let i = 0; i < 14; i++) {
          const sx = ((i * 37 + Math.floor(run.stageTime * 90)) % (rw + 24)) - 12;
          const sy = 50 + ((i * 53 + Math.floor(run.stageTime * 120)) % (rh - 90));
          pxLine(rctx, sx, sy, sx + 14, sy - 10, 'rgba(125, 211, 252, 0.55)', 1);
        }
      } else if (miracle.kind === 'blood_rain') {
        rctx.fillStyle = 'rgba(248, 113, 113, 0.55)';
        for (let i = 0; i < 18; i++) {
          const rx = (i * 29 + Math.floor(run.stageTime * 22)) % rw;
          const ry = 40 + ((i * 47 + Math.floor(run.stageTime * 160)) % (rh - 70));
          rctx.fillRect(rx, ry, 2, 8);
        }
      } else if (miracle.kind === 'thunder' && beatPulse > 0.35) {
        pxLightning(rctx, rw * 0.35, 36, rw * 0.45, bandToY(2, rh), '#38bdf8', '#fefce8', 5, 8);
        pxLightning(rctx, rw * 0.65, 36, rw * 0.55, bandToY(3, rh), '#facc15', '#fefce8', 5, 8);
      } else if (miracle.kind === 'quake') {
        rctx.fillStyle = 'rgba(214, 211, 209, 0.45)';
        for (let i = 0; i < 12; i++) {
          const qx = (i * 41 + Math.floor(run.stageTime * 50)) % rw;
          const qy = 90 + ((i * 59) % (rh - 140));
          rctx.fillRect(qx, qy, 4, 4);
        }
      }
    }

    // R2.7: Screen-edge red warning flash during Brute / Champion heavy swing!
    const threat = getIncomingThreat(run.battle);
    if (run.phase === 'playing' && threat.hasHeavySwing) {
      const warnAlpha = (0.18 + beatPulse * 0.28).toFixed(2);
      steady(() => {
        pxFrameRect(rctx, 0, 0, rw, rh, `rgba(239, 68, 68, ${warnAlpha})`, 5);
      });
    }

    if (run.playerHitFlash > 0) {
      const a = Math.min(0.68, run.playerHitFlash * 2.4);
      steady(() => {
        pxFrameRect(rctx, 0, 0, rw, rh, `rgba(239, 68, 68, ${a.toFixed(2)})`, 4);
      });
    }

    // Calibration ring (unshaken!)
    if (run.phase === 'calibrating' && calibrationBeat !== null) {
      steady(() => {
        const cFrac = calibrationBeat - Math.floor(calibrationBeat);
        const pulse = Math.pow(Math.max(0, 1 - cFrac * 2.5), 2);
        pxCircle(
          rctx,
          Math.round(rw * 0.5),
          Math.round(rh * 0.44),
          18 + (1 - cFrac) * 26,
          '#facc15',
          2,
        );
        pxCircle(rctx, Math.round(rw * 0.5), Math.round(rh * 0.44), 12 + pulse * 6, '#fef08a', 2);
      });
    }

    rctx.restore();

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (retroBuf) {
      ctx.drawImage(retroBuf, 0, 0, rw, rh, pf.x, pf.y, pf.w, pf.h);
    }
    ctx.restore();
  }

  // ===========================================================================
  // PATAPON-STYLE PERIPHERAL FULL-SCREEN BEAT PULSE BORDER (never shakes!)
  // ===========================================================================
  const frameBeatIdx = Math.floor(beat) % 4;
  const sharpPulse = Math.pow(Math.max(0, 1 - beatFrac * 2.5), 2);
  const anticipate = beatFrac > 0.74 ? (beatFrac - 0.74) / 0.26 : 0;
  const coFrame = run.callout.active;
  const inCalloutAns = Boolean(
    coFrame && !coFrame.resolved && run.chant.barIndex === coFrame.answerBar,
  );
  const isSilenceFrame = Boolean(inCalloutAns && coFrame?.kind === 'silence');
  const isRestBeat = run.chant.barKind === 'call' && !inCalloutAns && frameBeatIdx === 3;
  const drumFlash = Math.max(run.leftDrumFlash, run.rightDrumFlash);

  let borderCol = '#39414b';
  let borderGlow = 'rgba(250, 204, 21, 0)';
  let borderWidth = 2;

  if (run.phase === 'playing') {
    if (drumFlash > 0.25) {
      const isDumFlash = run.leftDrumFlash >= run.rightDrumFlash;
      borderCol = isDumFlash ? '#f87171' : '#38bdf8';
      borderGlow = isDumFlash
        ? `rgba(248, 113, 113, ${(drumFlash * 0.45).toFixed(2)})`
        : `rgba(56, 189, 248, ${(drumFlash * 0.45).toFixed(2)})`;
      borderWidth = 4 + Math.round(drumFlash * 4);
    } else if (isSilenceFrame) {
      borderCol = sharpPulse > 0.35 ? '#f87171' : '#7f1d1d';
      borderGlow = `rgba(239, 68, 68, ${(0.14 + sharpPulse * 0.32).toFixed(2)})`;
      borderWidth = 3 + Math.round(sharpPulse * 4);
    } else if (inCalloutAns) {
      borderCol = sharpPulse > 0.35 ? '#e0f2fe' : '#38bdf8';
      borderGlow = `rgba(56, 189, 248, ${(0.12 + sharpPulse * 0.34).toFixed(2)})`;
      borderWidth = 3 + Math.round(sharpPulse * 4);
    } else if (run.chant.barKind === 'count_in') {
      borderCol = sharpPulse > 0.3 ? '#fefce8' : '#94a3b8';
      borderGlow = `rgba(254, 249, 195, ${(sharpPulse * 0.35).toFixed(2)})`;
      borderWidth = 3 + Math.round(sharpPulse * 4);
    } else if (run.chant.barKind === 'response') {
      borderCol = fever
        ? sharpPulse > 0.3
          ? '#fef08a'
          : '#f97316'
        : sharpPulse > 0.3
          ? '#86efac'
          : '#16a34a';
      borderGlow = fever
        ? `rgba(249, 115, 22, ${(0.18 + sharpPulse * 0.38).toFixed(2)})`
        : `rgba(34, 197, 94, ${(0.1 + sharpPulse * 0.3).toFixed(2)})`;
      borderWidth = (fever ? 4 : 3) + Math.round(sharpPulse * 4);
    } else if (isRestBeat) {
      // Beat 4 (HUP! rest): noticeably calmer, muted amber frame so you FEEL the 3+1 breath!
      borderCol = anticipate > 0.35 ? '#fde047' : '#785a16';
      borderGlow = `rgba(250, 204, 21, ${(anticipate * 0.24).toFixed(2)})`;
      borderWidth = 2 + Math.round(anticipate * 2);
    } else {
      // Active Call beats 1-2-3: unmistakable crisp Patapon white-gold beat pulse!
      const isDownbeat = frameBeatIdx === 0;
      borderCol = sharpPulse > 0.32 ? '#fefce8' : '#eab308';
      borderGlow = `rgba(250, 204, 21, ${(0.1 + sharpPulse * (isDownbeat ? 0.42 : 0.3)).toFixed(2)})`;
      borderWidth = 3 + Math.round(sharpPulse * (isDownbeat ? 5 : 3.5));
    }
  }

  ctx.save();
  if (run.phase === 'playing') {
    ctx.strokeStyle = borderGlow;
    ctx.lineWidth = borderWidth + 6;
    ctx.strokeRect(
      pf.x + (borderWidth + 6) / 2,
      pf.y + (borderWidth + 6) / 2,
      pf.w - (borderWidth + 6),
      pf.h - (borderWidth + 6),
    );
  }
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = borderWidth;
  ctx.strokeRect(
    pf.x + borderWidth / 2,
    pf.y + borderWidth / 2,
    pf.w - borderWidth,
    pf.h - borderWidth,
  );
  ctx.restore();

  // ===========================================================================
  // PASS 2: Unshaken Crisp Arcade Telegraph Labels, Count-In & Floating Callouts
  // ===========================================================================
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Bold Count-In Numbers on Bar 0 ("1", "2", "3", "GO!") synced to the audible stick count-in!
  if (run.phase === 'playing' && run.chant.barKind === 'count_in') {
    const countLabel = frameBeatIdx < 3 ? String(frameBeatIdx + 1) : 'GO!';
    const scale = 1 + sharpPulse * 0.32;
    ctx.save();
    ctx.translate(pf.x + pf.w * 0.5, pf.y + pf.h * 0.44);
    ctx.scale(scale, scale);
    ctx.font = '900 44px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#05070a';
    ctx.fillText(countLabel, 3, 3);
    ctx.fillText(countLabel, -2, 0);
    ctx.fillStyle = frameBeatIdx === 3 ? '#4ade80' : '#fef08a';
    ctx.fillText(countLabel, 0, 0);
    ctx.restore();
  }

  // Faint class range labels along left edge of column (R2.8)
  ctx.textAlign = 'left';
  ctx.font = '900 8px ui-monospace, SFMono-Regular, Menlo, monospace';
  for (const rl of rangeLabels) {
    ctx.fillStyle = '#05070a';
    ctx.fillText(rl.text, pf.x + 11, rl.y - 4);
    ctx.fillStyle = rl.color;
    ctx.fillText(rl.text, pf.x + 10, rl.y - 5);
  }
  ctx.textAlign = 'center';

  // R2.6: Unshaken INCOMING damage total directly above the Warband!
  const incomingThreat = getIncomingThreat(run.battle);
  if (run.phase === 'playing' && incomingThreat.totalDamage > 0) {
    const isLethal = incomingThreat.totalDamage >= run.battle.morale;
    const isHeavy = incomingThreat.hasHeavySwing || incomingThreat.totalDamage >= 30;
    const incText = incomingThreat.needsRetreat
      ? `● BLAST ${incomingThreat.totalDamage}! RETREAT!`
      : incomingThreat.needsDefend
        ? `● SWEEP ${incomingThreat.totalDamage}! DEFEND!`
        : isLethal
          ? `● LETHAL ${incomingThreat.totalDamage}! DEFEND!`
          : isHeavy
            ? `● INCOMING ${incomingThreat.totalDamage} · SHIELD!`
            : `● INCOMING ${incomingThreat.totalDamage}`;
    const incBg = isLethal
      ? 'rgba(153, 27, 27, 0.92)'
      : isHeavy
        ? 'rgba(127, 29, 29, 0.88)'
        : 'rgba(15, 23, 42, 0.82)';
    const incBorder = isLethal ? '#fecaca' : isHeavy ? '#ef4444' : '#f59e0b';
    const incFg = isLethal ? '#fef2f2' : isHeavy ? '#fca5a5' : '#fde68a';
    const incY = pf.y + (WARBAND_Y_NORM - 0.085) * pf.h;
    ctx.font = '900 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    const tw = Math.ceil(ctx.measureText(incText).width) + 14;
    const bx = Math.round(pf.x + pf.w * 0.5 - tw / 2);
    const by = Math.round(incY - 9);
    ctx.fillStyle = incBg;
    ctx.fillRect(bx, by, tw, 18);
    ctx.strokeStyle = incBorder;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx + 0.5, by + 0.5, tw - 1, 17);
    ctx.fillStyle = incFg;
    ctx.fillText(incText, pf.x + pf.w * 0.5, incY);
  }

  ctx.font = '900 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  for (const b of telegraphBadges) {
    ctx.fillStyle = '#05070a';
    ctx.fillText(b.text, b.cx + 1, b.y + 1);
    ctx.fillText(b.text, b.cx - 1, b.y);
    ctx.fillStyle = b.color;
    ctx.fillText(b.text, b.cx, b.y);
  }

  for (const j of run.judges) {
    const frac = Math.min(1, j.age / Math.max(0.01, j.life));
    const pop = frac < 0.16 ? 1 + (1 - frac / 0.16) * 0.28 : 1;
    const jx = Math.round(pf.x + j.x * pf.w);
    const jy = Math.round(pf.y + j.y * pf.h - frac * 28);
    ctx.save();
    ctx.translate(jx, jy);
    ctx.scale(pop, pop);
    ctx.globalAlpha = frac > 0.7 ? Math.max(0, (1 - frac) / 0.3) : 1;
    ctx.font = '900 16px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#05070a';
    ctx.fillText(j.text, 2, 2);
    ctx.fillText(j.text, -2, 0);
    ctx.fillText(j.text, 2, 0);
    ctx.fillStyle = j.color;
    ctx.fillText(j.text, 0, 0);
    ctx.restore();
  }

  ctx.restore();
  ctx.restore();
}
