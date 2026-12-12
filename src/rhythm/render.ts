/**
 * 100% Consistent 224px Retro Pixel-Art Renderer for Space Orc Rhythm Commander
 * (2-Lane Beat-Stepped Tactical Action — Frazetta/Bell/Kelly/Jusko × TMNT Cowabunga Collection).
 *
 * Zero shrinking playfield QTE rings, zero text clutter:
 * - Every enemy inhabits a real `(lane, row)` slot with crisp pixel HP pips & armor badges.
 * - Parriable attacks project clear sightlines & incoming plasma bolts down their lane.
 * - Unblockable mortars & Boss sweeps paint chunky red diagonal hazard lanes directly on the floor.
 * - Full Neo Geo combat juice: white hit-flash, micro screen-shake, tracers, brass casings,
 *   rail-beams, flame sweeps, fireball detonations, scrolling road props & rising Heat embers.
 */
import type { PaintedArtBank } from '../render/art_bank';
import { getOverdriveThreshold, hasBoon, laneToX, rowToY } from './sim';
import type { EnemyUnit, RhythmRunState } from './types';

export interface PlayfieldRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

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
// Renderer-Local Combat Juice (Particles, Screen-Shake & Embers)
// =============================================================================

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

interface HeatEmber {
  x: number;
  y: number;
  vx: number;
  vy: number;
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
  lastHits: number;
  lastKills: number;
  lastParries: number;
  lastHearts: number;
  shakeAmp: number;
  shakeTimer: number;
  shakeDur: number;
  muzzleFlashTimer: number;
  sparks: PixelSpark[];
  embers: HeatEmber[];
  emberAccum: number;
  rngState: number;
}

const juice: JuiceState = {
  seed: -1,
  stageIndex: -1,
  lastStageTime: 0,
  lastPerfMs: 0,
  lastHits: 0,
  lastKills: 0,
  lastParries: 0,
  lastHearts: 5,
  shakeAmp: 0,
  shakeTimer: 0,
  shakeDur: 0.14,
  muzzleFlashTimer: 0,
  sparks: [],
  embers: [],
  emberAccum: 0,
  rngState: 0x13579bdf,
};

function jRand(): number {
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

function spawnSparks(cx: number, cy: number, count: number, colors: readonly string[]): void {
  for (let i = 0; i < count; i++) {
    const a = jRand() * Math.PI * 2;
    const spd = 28 + jRand() * 82;
    juice.sparks.push({
      x: cx + (jRand() - 0.5) * 10,
      y: cy + (jRand() - 0.5) * 8,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - 26,
      gravity: 175,
      age: 0,
      life: 0.18 + jRand() * 0.2,
      color: colors[Math.floor(jRand() * colors.length)] ?? '#fef08a',
      size: jRand() > 0.5 ? 2 : 1,
    });
  }
  if (juice.sparks.length > 96) juice.sparks.splice(0, juice.sparks.length - 96);
}

function updateJuice(
  run: RhythmRunState,
  rw: number,
  rh: number,
  laneCenterX: number,
  warbandY: number,
): void {
  const nowMs = typeof performance !== 'undefined' ? performance.now() : 0;
  if (juice.seed !== run.seed || juice.stageIndex !== run.stageIndex) {
    juice.seed = run.seed;
    juice.stageIndex = run.stageIndex;
    juice.lastStageTime = run.stageTime;
    juice.lastPerfMs = nowMs;
    juice.lastHits = run.perfects + run.goods;
    juice.lastKills = run.kills;
    juice.lastParries = run.parries;
    juice.lastHearts = run.hearts;
    juice.shakeAmp = 0;
    juice.shakeTimer = 0;
    juice.muzzleFlashTimer = 0;
    juice.sparks = [];
    juice.embers = [];
    juice.emberAccum = 0;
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

  const hits = run.perfects + run.goods;
  if (hits > juice.lastHits) {
    juice.muzzleFlashTimer = 0.1;
    triggerShake(run.drumPerfectFlash > 0.15 ? 1.7 : 1.0, 0.1);
    // Brass casings popping off Warboss
    for (let i = 0; i < 2; i++) {
      juice.sparks.push({
        x: laneCenterX + 8,
        y: warbandY - 18,
        vx: 20 + jRand() * 32,
        vy: -34 - jRand() * 22,
        gravity: 210,
        age: 0,
        life: 0.28,
        color: i === 0 ? '#facc15' : '#d97706',
        size: 2,
      });
    }
  }
  juice.lastHits = hits;

  if (run.parries > juice.lastParries) {
    triggerShake(3.6, 0.18);
    spawnSparks(laneCenterX, warbandY - 22, 16, ['#e0f2fe', '#7dd3fc', '#38bdf8', '#fef08a']);
  }
  juice.lastParries = run.parries;

  if (run.kills > juice.lastKills) {
    triggerShake(3.8, 0.2);
    spawnSparks(laneCenterX, Math.round(rh * 0.38), 14, [
      '#ffffff',
      '#fef08a',
      '#f97316',
      '#ef4444',
    ]);
  }
  juice.lastKills = run.kills;

  if (run.hearts < juice.lastHearts) {
    triggerShake(5.0, 0.24);
    spawnSparks(laneCenterX, warbandY - 14, 18, ['#ef4444', '#fca5a5', '#facc15']);
  }
  juice.lastHearts = run.hearts;

  if (juice.shakeTimer > 0) {
    juice.shakeTimer = Math.max(0, juice.shakeTimer - dt);
    if (juice.shakeTimer <= 0) juice.shakeAmp = 0;
  }
  if (juice.muzzleFlashTimer > 0) juice.muzzleFlashTimer = Math.max(0, juice.muzzleFlashTimer - dt);

  for (let i = juice.sparks.length - 1; i >= 0; i--) {
    const sp = juice.sparks[i];
    if (!sp) continue;
    sp.age += dt;
    sp.vy += sp.gravity * dt;
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    if (sp.age >= sp.life) juice.sparks.splice(i, 1);
  }

  const heatRate = run.heat >= getOverdriveThreshold(run) ? 34 : run.heat >= 55 ? 16 : 5;
  juice.emberAccum += dt * heatRate;
  let guard = 0;
  while (juice.emberAccum >= 1 && guard < 6) {
    juice.emberAccum -= 1;
    guard += 1;
    const hot = run.heat >= 65;
    const palette = hot
      ? ['#fef08a', '#facc15', '#f97316', '#ef4444']
      : ['#f97316', '#fb923c', '#facc15'];
    juice.embers.push({
      x: 10 + jRand() * (rw - 20),
      y: rh * (0.72 + jRand() * 0.1),
      vx: (jRand() - 0.5) * 14,
      vy: -(28 + jRand() * (hot ? 50 : 28)),
      age: 0,
      life: 0.9 + jRand() * 0.8,
      color: palette[Math.floor(jRand() * palette.length)] ?? '#f97316',
      size: hot && jRand() > 0.55 ? 2 : 1,
    });
  }
  if (juice.embers.length > 60) juice.embers.splice(0, juice.embers.length - 60);
  for (let i = juice.embers.length - 1; i >= 0; i--) {
    const em = juice.embers[i];
    if (!em) continue;
    em.age += dt;
    em.x += em.vx * dt;
    em.y += em.vy * dt;
    if (em.age >= em.life || em.y < rh * 0.1) juice.embers.splice(i, 1);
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
      if (err < 0) err += 2 * y + 1;
      else {
        x -= 1;
        err += 2 * (y - x) + 1;
      }
      guard += 1;
    }
  }
}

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
    if (span > 0) ctx.fillRect(icx - span, icy + dy, span * 2, 1);
  }
}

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

/** Crisp pixel HP pips right beneath each enemy's boots (plus steel shield icon if armored!). */
function drawEnemyHpPips(
  rctx: CanvasRenderingContext2D,
  e: EnemyUnit,
  cx: number,
  y: number,
): void {
  if (e.kind === 'boss') {
    const barW = 84;
    const bx = Math.round(cx - barW / 2);
    rctx.fillStyle = '#05070a';
    rctx.fillRect(bx - 1, y - 1, barW + 2, 7);
    rctx.fillStyle = '#1f2937';
    rctx.fillRect(bx, y, barW, 5);
    const fill = Math.round((barW * e.hp) / Math.max(1, e.maxHp));
    rctx.fillStyle = e.intent === 'staggered' ? '#facc15' : '#dc2626';
    rctx.fillRect(bx, y, fill, 5);
    rctx.fillStyle = '#05070a';
    for (let px = bx + 6; px < bx + barW; px += 6) {
      rctx.fillRect(px, y, 1, 5);
    }
    return;
  }

  const pipW = 5;
  const gap = 1;
  const totalW = e.maxHp * (pipW + gap) - gap;
  let sx = Math.round(cx - totalW / 2);

  if (e.armored) {
    // Tiny steel shield icon to the left of HP pips -> tells player "ARMORED! Parry or Pierce!"
    rctx.fillStyle = '#05070a';
    rctx.fillRect(sx - 9, y - 1, 7, 7);
    rctx.fillStyle = '#94a3b8';
    rctx.fillRect(sx - 8, y, 5, 4);
    rctx.fillStyle = '#e2e8f0';
    rctx.fillRect(sx - 7, y + 1, 3, 2);
    rctx.fillStyle = '#64748b';
    rctx.fillRect(sx - 7, y + 4, 3, 1);
  }

  const fillCol =
    e.kind === 'cell'
      ? '#4ade80'
      : e.intent === 'staggered'
        ? '#facc15'
        : e.armored
          ? '#fb923c'
          : '#ef4444';

  for (let i = 0; i < e.maxHp; i++) {
    rctx.fillStyle = '#05070a';
    rctx.fillRect(sx - 1, y - 1, pipW + 2, 6);
    rctx.fillStyle = i < e.hp ? fillCol : '#1e293b';
    rctx.fillRect(sx, y, pipW, 4);
    sx += pipW + gap;
  }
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

  ctx.fillStyle = '#07090c';
  ctx.fillRect(0, 0, cssW, cssH);

  const pf = computePlayfieldRect(cssW, cssH);
  const rw = 224;
  const rh = Math.max(300, Math.round((rw * pf.h) / Math.max(1, pf.w)));
  const rctx = ensureRetroBuffer(rw, rh);

  const beat = run.visualBeat;
  const beatFrac = beat - Math.floor(beat);
  const beatPulse = Math.pow(Math.max(0, 1 - beatFrac * 2.6), 2);
  const barPulse = ((Math.floor(beat) % 4) + 4) % 4 === 0 ? beatPulse : beatPulse * 0.35;
  const calloutLabels: PixelCalloutLabel[] = [];

  const laneCenterX = Math.round(rw * (0.32 + run.armyLaneVisual * 0.36));
  const warbandY = Math.round(rh * 0.64);

  updateJuice(run, rw, rh, laneCenterX, warbandY);

  const shakeFrac = juice.shakeDur > 0 ? juice.shakeTimer / juice.shakeDur : 0;
  const shakeMag = juice.shakeAmp * shakeFrac;
  const shakeX = shakeMag > 0.2 ? Math.round((jRand() * 2 - 1) * shakeMag) : 0;
  const shakeY = shakeMag > 0.2 ? Math.round((jRand() * 2 - 1) * shakeMag) : 0;

  if (rctx) {
    rctx.save();
    rctx.fillStyle = '#141210';
    rctx.fillRect(0, 0, rw, rh);
    rctx.translate(shakeX, shakeY);

    const wallW = 10;
    const midX = Math.round(rw / 2);
    const scrollPxTotal = Math.floor(run.scrollDist * 28);

    // 1. 224x224 Seamless Scrolling Vertical Biome Lane (1:1 native pixels!)
    const biomeImg = art.rhythm.biomes[run.stageIndex] ?? art.rhythm.biomes[0];
    if (biomeImg) {
      const th = biomeImg.height;
      const offY = ((scrollPxTotal % th) + th) % th;
      for (let ty = -th; ty < rh + th; ty += th) {
        rctx.drawImage(biomeImg, 0, ty + offY);
      }
      rctx.fillStyle =
        run.stageIndex === 0
          ? 'rgba(14, 9, 6, 0.22)'
          : run.stageIndex === 1
            ? 'rgba(8, 12, 18, 0.24)'
            : 'rgba(10, 18, 10, 0.22)';
      rctx.fillRect(0, 0, rw, rh);
    }

    // Active lane warm golden pulse highlight so you ALWAYS feel which lane you occupy!
    const activeTrackX = run.armyLane === 'left' ? wallW : midX + 2;
    const trackW = midX - wallW - 2;
    rctx.fillStyle = `rgba(250, 204, 21, ${0.05 + barPulse * 0.1})`;
    rctx.fillRect(activeTrackX, Math.round(rh * 0.16), trackW, Math.round(rh * 0.62));

    // Scrolling subtle beat-pulse ground markers
    const barSpacing = 36;
    const beatScroll = Math.floor((beat * barSpacing) % barSpacing);
    rctx.fillStyle = beatPulse > 0.45 ? 'rgba(250, 204, 21, 0.25)' : 'rgba(200, 165, 92, 0.09)';
    for (let y = Math.round(rh * 0.2) + beatScroll; y < Math.round(rh * 0.8); y += barSpacing) {
      rctx.fillRect(wallW + 4, y, rw - wallW * 2 - 8, 1);
    }

    // 1b. Scrolling Battlefield Props locked 1:1 to ground speed along road shoulders!
    const propsSheet = art.rhythm.props;
    if (propsSheet) {
      const propSpacing = 84;
      const firstRow = Math.floor(scrollPxTotal / propSpacing) - 1;
      const propStartY = Math.round(rh * 0.2);
      const propEndY = Math.round(rh * 0.84);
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
        if (rowId % 2 === 0) {
          pxShadow(rctx, 17, wrappedY - 3, 13, 4);
          drawStripFrame(rctx, propsSheet, 4, stagePool[hashL] ?? 0, 17, wrappedY);
        } else {
          pxShadow(rctx, rw - 17, wrappedY - 3, 13, 4);
          drawStripFrame(rctx, propsSheet, 4, stagePool[hashR] ?? 2, rw - 17, wrappedY);
        }
      }
    }

    // 2. Fortified Bastion Horizon Wall (224x56 native pixel art right below slim 2-row top HUD!)
    const horizonImg = art.rhythm.horizons[run.stageIndex] ?? art.rhythm.horizons[0];
    const horizonY = Math.round(rh * 0.09);
    if (horizonImg) {
      rctx.drawImage(horizonImg, 0, horizonY);
      rctx.fillStyle = 'rgba(4, 6, 9, 0.62)';
      rctx.fillRect(0, horizonY + horizonImg.height, rw, 3);
    }

    // 3. IN-WORLD LANE HAZARDS (Painted directly on the floor underneath enemies & Warband!)
    for (const e of run.enemies) {
      if (e.hp <= 0) continue;
      if (e.intent === 'mortar_lock' || e.intent === 'boss_sweep') {
        const urgent = e.telegraphBeats <= 1;
        const lx = e.targetLane === 'left' ? wallW : midX + 1;
        const lw = midX - wallW - 1;
        const topY = Math.round(rh * 0.21);
        const bandH = Math.round(rh * 0.54);
        pxHazardRect(
          rctx,
          lx,
          topY,
          lw,
          bandH,
          urgent ? 'rgba(239, 68, 68, 0.52)' : 'rgba(239, 68, 68, 0.24)',
          6,
        );
        pxFrameRect(rctx, lx, topY, lw, bandH, urgent ? '#fef08a' : '#ef4444', urgent ? 2 : 1);
        calloutLabels.push({
          text: urgent ? 'SWAP NOW!' : `BLAST IN ${e.telegraphBeats}`,
          nx: laneToX(e.targetLane),
          ny: 0.51,
          color: urgent ? '#fef08a' : '#fecaca',
          bg: '#3b0909',
        });
      }
    }

    // 4. LIVE 2-LANE ENEMIES (Sorted back-to-front by visualRow!)
    const rArt = art.rhythm;
    const sortedEnemies = [...run.enemies]
      .filter((e) => e.hp > 0)
      .sort((a, b) => a.visualRow - b.visualRow);

    for (const e of sortedEnemies) {
      const ex = Math.round((e.kind === 'boss' ? 0.5 : laneToX(e.lane)) * rw);
      const ey = Math.round((e.kind === 'boss' ? 0.44 : rowToY(e.visualRow)) * rh);
      const flash = e.hitFlash > 0;
      const isFiring =
        e.attackFlash > 0 ||
        (e.telegraphBeats === 0 &&
          e.intent !== 'march' &&
          e.intent !== 'captive' &&
          e.intent !== 'staggered');

      // Parriable attack sightline down targetLane -> unmistakable without any QTE ring!
      if (e.intent === 'aim_shot' || e.intent === 'bunker_blast' || e.intent === 'boss_plasma') {
        const tx = Math.round(laneToX(e.targetLane) * rw);
        const urgent = e.telegraphBeats <= 1;
        const lineCol = urgent
          ? e.targetLane === run.armyLane
            ? '#7dd3fc'
            : '#facc15'
          : '#ef4444';
        // Dotted sightline from enemy down to Warband line
        for (let py = ey; py < warbandY - 12; py += 6) {
          rctx.fillStyle = lineCol;
          rctx.fillRect(tx - 1, py, 2, urgent ? 4 : 2);
        }
        // Incoming glowing plasma bolt sliding down the sightline during urgent beat!
        if (urgent) {
          const boltT = e.telegraphBeats === 0 ? 0.94 : Math.min(0.88, beatFrac);
          const by = Math.round(ey + (warbandY - 22 - ey) * boltT);
          rctx.fillStyle = '#05070a';
          rctx.fillRect(tx - 5, by - 5, 10, 10);
          rctx.fillStyle = e.targetLane === run.armyLane ? '#7dd3fc' : '#fde047';
          rctx.fillRect(tx - 3, by - 3, 6, 6);
          if (e.targetLane === run.armyLane) {
            calloutLabels.push({
              text: e.telegraphBeats === 0 ? 'PARRY!' : 'GUARD!',
              nx: laneToX(e.targetLane),
              ny: Math.max(0.24, (ey - 22) / rh),
              color: '#7dd3fc',
              bg: '#082032',
            });
          }
        }
      }

      if (e.kind === 'boss') {
        const bFrame = e.intent === 'staggered' ? 2 : isFiring ? 1 : 0;
        const bob = Math.round(Math.sin(run.stageTime * 3.5) * 1.5);
        pxCircle(
          rctx,
          ex,
          ey - 46,
          36 + Math.round(beatPulse * 4),
          e.intent === 'staggered' ? '#facc15' : '#4d7c0f',
          1,
        );
        pxShadow(rctx, ex, ey - 2, 34, 9);
        drawStripFrame(rctx, rArt.rivalBoss, 3, bFrame, ex, ey + bob, flash);
        if (e.intent === 'staggered') {
          calloutLabels.push({
            text: 'STAGGERED! 2× DMG!',
            nx: 0.5,
            ny: 0.24,
            color: '#fef08a',
            bg: '#2b1b04',
          });
        }
      } else if (e.kind === 'bunker') {
        const bFrame = isFiring || (e.intent === 'bunker_blast' && e.telegraphBeats <= 1) ? 1 : 0;
        pxShadow(rctx, ex, ey - 2, 24, 7);
        drawStripFrame(rctx, rArt.rivalBunker, 2, bFrame, ex, ey, flash);
        if (e.intent === 'staggered') {
          pxCircle(rctx, ex, ey - 26, 18, '#facc15', 1);
        }
      } else if (e.kind === 'mortar') {
        const mFrame = e.targetLane === 'left' ? 0 : 1;
        pxShadow(rctx, ex, ey - 2, 15, 5);
        drawStripFrame(rctx, rArt.rivalSearchlight, 2, mFrame, ex, ey, flash);
        if (e.intent === 'mortar_lock') {
          pxCircle(rctx, ex, ey - 38, 8 + Math.round(beatPulse * 3), '#ef4444', 1);
        }
      } else if (e.kind === 'cell') {
        pxShadow(rctx, ex, ey - 2, 20, 6);
        drawStripFrame(rctx, rArt.orcCell, 2, 0, ex, ey, flash);
        calloutLabels.push({
          text: 'FREE +1♥',
          nx: laneToX(e.lane),
          ny: (ey - 54) / rh,
          color: '#86efac',
          bg: '#082414',
        });
      } else {
        const tFrame = isFiring || e.intent === 'aim_shot' ? 1 : 0;
        pxShadow(rctx, ex, ey - 2, 12, 4);
        drawStripFrame(rctx, rArt.rivalTrooper, 2, tFrame, ex, ey, flash);
      }

      drawEnemyHpPips(rctx, e, ex, ey + 2);
    }

    // 5. SPACE ORC WARBAND FORMATION (Hearts = Visible Squad Size!)
    const isChanting = run.chantBackTimer > 0;
    const isFiring = juice.muzzleFlashTimer > 0 || run.drumSwing > 0.72;
    const drumBounce = Math.round(run.drumSwing * 3);
    const marchStep = Math.floor(beat) % 2;

    // Heat / Charge / Flank Ground Auras
    if (run.heat >= 25) {
      const ready = run.heat >= getOverdriveThreshold(run);
      pxCircle(
        rctx,
        laneCenterX,
        warbandY - 6,
        32 + Math.round(beatPulse * 2),
        ready ? (beatPulse > 0.4 ? '#fef08a' : '#f97316') : '#ca8a04',
        1,
      );
    }
    if (run.chargeReady) {
      pxCircle(rctx, laneCenterX, warbandY - 22, 22 + Math.round(beatPulse * 3), '#fef08a', 2);
    }
    if (
      run.flankReady &&
      (run.commanderSpec.starterPerk === 'flank_crit' || hasBoon(run, 'ambush_flank'))
    ) {
      pxCircle(rctx, laneCenterX, warbandY - 22, 20, '#38bdf8', 1);
    }

    // Active Guard Buckler Arc
    if (run.guardActiveBeat >= Math.floor(run.stageBeat)) {
      pxCircle(rctx, laneCenterX, warbandY - 18, 29, '#0284c7', 2);
      pxCircle(rctx, laneCenterX, warbandY - 18, 27, '#7dd3fc', 1);
    }

    // Flanking Orc Raiders (scales visibly with remaining Hearts + Rescued Cells!)
    const raiderCount = Math.max(0, Math.min(4, run.hearts - 2 + run.rescuedCells));
    for (let i = 0; i < raiderCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i / 2);
      const rx = Math.max(20, Math.min(rw - 20, laneCenterX + side * (31 + row * 11)));
      const ry = warbandY - 14 + row * 12;
      const rFrame = isChanting ? 2 : isFiring ? 1 : 0;
      const hop = isChanting ? Math.round(beatPulse * 4) : marchStep === i % 2 ? 1 : 0;
      pxShadow(rctx, rx, ry - 2, 12, 4);
      drawStripFrame(rctx, rArt.orcRaider, 3, rFrame, rx, ry - hop);
    }

    // Heavy Rotary Orc Gunner (unlocked by Heavy Gunners boon or rescued cells)
    if (hasBoon(run, 'gunner_stem') || run.rescuedCells >= 1) {
      const gx = Math.min(rw - 22, laneCenterX + 36);
      const gy = warbandY + 10;
      pxShadow(rctx, gx, gy - 2, 14, 4);
      drawStripFrame(rctx, rArt.orcGunner, 2, isFiring ? 1 : 0, gx, gy - (isFiring ? 1 : 0));
    }

    // Warboss Spearhead
    const bossFrame = isChanting ? 3 : isFiring ? 2 : marchStep;
    const bossHop = isChanting ? Math.round(beatPulse * 4) : Math.round(beatPulse * 2);
    pxShadow(rctx, laneCenterX, warbandY - 2, 16, 5);
    drawStripFrame(
      rctx,
      rArt.orcBoss,
      4,
      bossFrame,
      laneCenterX,
      warbandY - bossHop,
      run.playerHitFlash > 0.14,
    );

    // Twin Orc War-Drummers pounding the live beat!
    const drummerFrame =
      run.drumPerfectFlash > 0.16
        ? 3
        : run.drumSwing > 0.35
          ? Math.floor(beat) % 2 === 0
            ? 1
            : 2
          : 0;
    const drummerY = warbandY + 26;
    const drummerPositions = [Math.max(22, laneCenterX - 33), Math.min(rw - 22, laneCenterX + 33)];
    for (const dx of drummerPositions) {
      pxShadow(rctx, dx, drummerY - 2, 15, 4);
      if (run.drumPerfectFlash > 0.08 || run.drumSwing > 0.45) {
        pxCircle(
          rctx,
          dx,
          drummerY - 12,
          13 + drumBounce,
          run.drumPerfectFlash > 0.08 ? '#fef08a' : '#f97316',
          run.drumPerfectFlash > 0.08 ? 2 : 1,
        );
      }
      drawStripFrame(rctx, rArt.orcDrummer, 4, drummerFrame, dx, drummerY - drumBounce);
    }

    // 6. Combat Effects, Tracers, Rail-Beams, Flame Sweeps, Explosions & Embers!
    for (const em of juice.embers) {
      rctx.fillStyle = em.color;
      rctx.fillRect(Math.round(em.x), Math.round(em.y), em.size, em.size);
    }
    for (const sp of juice.sparks) {
      rctx.fillStyle = sp.color;
      rctx.fillRect(Math.round(sp.x), Math.round(sp.y), sp.size, sp.size);
    }

    for (const fx of run.effects) {
      const frac = Math.min(1, fx.age / Math.max(0.01, fx.duration));
      const ex = Math.round(fx.x * rw);
      const ey = Math.round(fx.y * rh);
      if (fx.kind === 'strike_volley' && fx.x2 !== undefined && fx.y2 !== undefined) {
        const tx = Math.round(fx.x2 * rw);
        const ty = Math.round(fx.y2 * rh);
        const curX = Math.round(ex + (tx - ex) * Math.min(1, frac * 1.4));
        const curY = Math.round(ey + (ty - ey) * Math.min(1, frac * 1.4));
        pxLine(rctx, ex, ey, curX, curY, '#f97316', 3);
        pxLine(rctx, ex, ey, curX, curY, '#fef9c3', 1);
        if (frac > 0.45) {
          drawVfxFrame(rctx, art.vfx.muzzleHit, 2, 2, 2, tx, ty, 24, 1 - frac);
        }
      } else if (fx.kind === 'rail_beam' && fx.x2 !== undefined && fx.y2 !== undefined) {
        const tx = Math.round(fx.x2 * rw);
        const ty = Math.round(fx.y2 * rh);
        pxLine(rctx, ex, ey, tx, ty, '#f97316', 6);
        pxLine(rctx, ex, ey, tx, ty, '#fef08a', 2);
      } else if (fx.kind === 'flame_sweep') {
        const fy = Math.round(rh * (0.5 - frac * 0.2));
        pxLine(rctx, wallW + 4, fy, rw - wallW - 4, fy, '#ef4444', 8);
        pxLine(rctx, wallW + 4, fy, rw - wallW - 4, fy, '#fef08a', 3);
      } else if (fx.kind === 'ram_slam') {
        pxCircle(rctx, ex, ey, 10 + frac * 24, '#fb923c', 2);
      } else if (fx.kind === 'parry_reflect' && fx.x2 !== undefined && fx.y2 !== undefined) {
        const tx = Math.round(fx.x2 * rw);
        const ty = Math.round(fx.y2 * rh);
        pxLine(rctx, ex, ey, tx, ty, '#0284c7', 5);
        pxLine(rctx, ex, ey, tx, ty, '#e0f2fe', 2);
        drawVfxFrame(rctx, art.vfx.muzzleHit, 2, 2, 1, tx, ty, 34, 1 - frac);
      } else if (fx.kind === 'guard_clang') {
        pxCircle(rctx, ex, ey, 12 + frac * 22, '#38bdf8', 2);
      } else if (fx.kind === 'enemy_shot' && fx.x2 !== undefined && fx.y2 !== undefined) {
        const tx = Math.round(fx.x2 * rw);
        const ty = Math.round(fx.y2 * rh);
        pxLine(rctx, ex, ey, tx, ty, '#ef4444', 3);
        pxLine(rctx, ex, ey, tx, ty, '#fef08a', 1);
      } else if (fx.kind === 'mortar_blast' || fx.kind === 'boss_beam') {
        const lx = fx.lane === 'left' ? wallW : midX + 1;
        const lw = midX - wallW - 1;
        pxHazardRect(
          rctx,
          lx,
          Math.round(rh * 0.2),
          lw,
          Math.round(rh * 0.56),
          frac < 0.5 ? 'rgba(239, 68, 68, 0.78)' : 'rgba(249, 115, 22, 0.35)',
          4,
        );
        drawVfxFrame(rctx, art.vfx.explosion, 4, 2, frac * 8, ex, ey, 62, 1 - frac * 0.2);
      } else if (fx.kind === 'enemy_boom') {
        drawVfxFrame(rctx, art.vfx.explosion, 4, 2, frac * 8, ex, ey, 54, 1 - frac * 0.2);
        drawVfxFrame(
          rctx,
          art.vfx.smoke,
          2,
          2,
          frac * 4,
          ex,
          ey - frac * 14,
          38,
          0.65 * (1 - frac),
        );
      } else if (fx.kind === 'cell_freed') {
        drawVfxFrame(rctx, art.vfx.muzzleHit, 2, 2, 3, ex, ey, 56, 1 - frac);
      } else if (fx.kind === 'overdrive_drop') {
        drawVfxFrame(rctx, art.vfx.explosion, 4, 2, frac * 8, ex, ey, 96, 1 - frac * 0.2);
        if (frac < 0.25) {
          rctx.fillStyle = `rgba(254, 240, 138, ${(0.25 - frac) * 1.4})`;
          rctx.fillRect(0, 0, rw, rh);
        }
      } else if (fx.kind === 'finale_nuke') {
        drawVfxFrame(rctx, art.vfx.nuke, 4, 2, frac * 8, ex, ey, 140, 1 - frac * 0.14);
        if (frac < 0.3) {
          rctx.fillStyle = `rgba(255, 251, 235, ${(0.3 - frac) * 1.6})`;
          rctx.fillRect(0, 0, rw, rh);
        }
      } else if (fx.kind === 'chant_back') {
        pxCircle(rctx, rw * 0.5, warbandY - 12, 18 + frac * 62, '#4ade80', 2);
      }
    }

    if (run.playerHitFlash > 0) {
      const a = Math.min(0.68, run.playerHitFlash * 2.8);
      pxFrameRect(rctx, 0, 0, rw, rh, `rgba(239, 68, 68, ${a.toFixed(2)})`, 4);
    }

    if (run.phase === 'calibrating' && calibrationBeat !== null) {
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
    }

    rctx.restore();

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (retroBuf) {
      ctx.drawImage(retroBuf, 0, 0, rw, rh, pf.x, pf.y, pf.w, pf.h);
    }
    ctx.restore();
  }

  ctx.strokeStyle = '#39414b';
  ctx.lineWidth = 2;
  ctx.strokeRect(pf.x + 1, pf.y + 1, pf.w - 2, pf.h - 2);

  // Crisp retro callouts & floating hit judges
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const lbl of calloutLabels) {
    const lx = Math.round(pf.x + lbl.nx * pf.w);
    const ly = Math.round(pf.y + lbl.ny * pf.h);
    ctx.font = '900 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    if (lbl.bg) {
      const tw = Math.ceil(ctx.measureText(lbl.text).width) + 10;
      ctx.fillStyle = '#05070a';
      ctx.fillRect(lx - tw / 2 - 2, ly - 9, tw + 4, 18);
      ctx.fillStyle = lbl.bg;
      ctx.fillRect(lx - tw / 2, ly - 7, tw, 14);
    }
    ctx.fillStyle = '#05070a';
    ctx.fillText(lbl.text, lx + 2, ly + 2);
    ctx.fillStyle = lbl.color;
    ctx.fillText(lbl.text, lx, ly);
  }
  for (const j of run.judges) {
    const frac = Math.min(1, j.age / Math.max(0.01, j.life));
    const jx = Math.round(pf.x + j.x * pf.w);
    const jy = Math.round(pf.y + j.y * pf.h - frac * 28);
    ctx.globalAlpha = frac > 0.7 ? Math.max(0, (1 - frac) / 0.3) : 1;
    ctx.font = '900 15px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#05070a';
    ctx.fillText(j.text, jx + 2, jy + 2);
    ctx.fillText(j.text, jx - 1, jy);
    ctx.fillStyle = j.color;
    ctx.fillText(j.text, jx, jy);
  }
  ctx.restore();
  ctx.restore();
}

/**
 * Clean, calm Quarter-Note Beat Pulse Bar right above the 3 action pads.
 * No color-coded Simon-Says homework — just the steady heartbeat of the song
 * (plus subtle cyan off-beat `&` ticks when Double-Time Dakka is active!).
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

  // Center target diamond
  ctx.fillStyle = pulse ? '#fef08a' : '#ca8a04';
  ctx.fillRect(cx - 5, cy - 5, 10, 10);
  ctx.fillStyle = '#07090c';
  ctx.fillRect(cx - 3, cy - 3, 6, 6);
  ctx.fillStyle = pulse ? '#ffffff' : '#facc15';
  ctx.fillRect(cx - 2, cy - 2, 4, 4);

  const lookahead = 2.6;
  const startBeat = Math.floor(beat);
  const showDoubleTime = hasBoon(run, 'double_time');

  for (let b = startBeat; b <= startBeat + 3; b++) {
    const delta = b - beat;
    if (delta >= -0.12 && delta <= lookahead) {
      const dist = Math.round((delta / lookahead) * (cx - 6));
      const downbeat = ((b % 4) + 4) % 4 === 0;
      const tickW = downbeat ? 4 : 3;
      const tickH = downbeat ? 14 : 10;
      const ty = cy - Math.floor(tickH / 2);
      const lx = cx - dist - Math.floor(tickW / 2);
      const rx = cx + dist - Math.floor(tickW / 2);
      ctx.fillStyle = '#05070a';
      ctx.fillRect(lx - 1, ty - 1, tickW + 2, tickH + 2);
      ctx.fillRect(rx - 1, ty - 1, tickW + 2, tickH + 2);
      ctx.fillStyle = downbeat ? '#f97316' : '#facc15';
      ctx.fillRect(lx, ty, tickW, tickH);
      ctx.fillRect(rx, ty, tickW, tickH);
    }

    if (showDoubleTime) {
      const halfDelta = b + 0.5 - beat;
      if (halfDelta >= -0.1 && halfDelta <= lookahead) {
        const dist = Math.round((halfDelta / lookahead) * (cx - 6));
        const ty = cy - 3;
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(cx - dist - 1, ty, 2, 6);
        ctx.fillRect(cx + dist - 1, ty, 2, 6);
      }
    }
  }
}
