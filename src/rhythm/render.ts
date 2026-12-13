/**
 * 100% Consistent 224px Retro Pixel-Art Battlefield-as-Note-Highway Renderer
 * (Muse Dash × Taiko × Guitar Hero in Frazetta/Bell/Kelly/Jusko × TMNT Cowabunga pixel art).
 *
 * ZERO separate Beat Bar — the 2 vertical lanes of the battlefield ARE the Note Highway:
 * - Scrolling musical bar-lines locked 1:1 to `APPROACH_BEATS` travel speed.
 * - Glowing Left & Right receptor strike-plates right across the front of the Warband.
 * - 6 unmistakable scrolling battlefield note types (Trooper, Cyan Plasma Orb, Armored Hold Bunker
 *   with glowing energy tail, Twin-Lane BOTH Crash Bar, Green Prison Cell, Red Spiked Mortar Mine).
 * - Looming Top Bastion / Plague Sovereign Boss reacting with white Neo Geo hit-flashes & stagger.
 */
import type { PaintedArtBank } from '../render/art_bank';
import { APPROACH_BEATS, getCurrentStage, getOverdriveThreshold, hasBoon, laneToX } from './sim';
import type { LiveNote, RhythmRunState } from './types';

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

/** Normalized vertical coordinates for the 2-lane highway. */
const SPAWN_Y = 0.21;
const STRIKE_LINE_Y = 0.65;

function noteBeatToY(noteBeat: number, visualBeat: number): number {
  const beatsUntilHit = noteBeat - visualBeat;
  return STRIKE_LINE_Y - (beatsUntilHit / APPROACH_BEATS) * (STRIKE_LINE_Y - SPAWN_Y);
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
  lastMorale: number;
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
  lastMorale: 100,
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
    juice.shakeAmp = Math.min(6, amp);
    juice.shakeTimer = dur;
    juice.shakeDur = dur;
  }
}

function spawnSparks(cx: number, cy: number, count: number, colors: readonly string[]): void {
  for (let i = 0; i < count; i++) {
    const a = jRand() * Math.PI * 2;
    const spd = 30 + jRand() * 88;
    juice.sparks.push({
      x: cx + (jRand() - 0.5) * 10,
      y: cy + (jRand() - 0.5) * 8,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - 28,
      gravity: 185,
      age: 0,
      life: 0.16 + jRand() * 0.2,
      color: colors[Math.floor(jRand() * colors.length)] ?? '#fef08a',
      size: jRand() > 0.5 ? 2 : 1,
    });
  }
  if (juice.sparks.length > 96) juice.sparks.splice(0, juice.sparks.length - 96);
}

function updateJuice(run: RhythmRunState, rw: number, rh: number): void {
  const nowMs = typeof performance !== 'undefined' ? performance.now() : 0;
  if (juice.seed !== run.seed || juice.stageIndex !== run.stageIndex) {
    juice.seed = run.seed;
    juice.stageIndex = run.stageIndex;
    juice.lastStageTime = run.stageTime;
    juice.lastPerfMs = nowMs;
    juice.lastHits = run.perfects + run.goods;
    juice.lastMorale = run.morale;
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
    juice.muzzleFlashTimer = 0.09;
    triggerShake(run.drumPerfectFlash > 0.15 ? 2.0 : 1.1, 0.1);
    const sx = Math.round(laneToX(run.armyLane) * rw);
    const sy = Math.round(STRIKE_LINE_Y * rh);
    spawnSparks(sx, sy, 8, ['#ffffff', '#fef08a', '#f97316']);
  }
  juice.lastHits = hits;

  // Only real losses shake (the gauge also refills a little on every hit).
  if (run.morale < juice.lastMorale - 1) {
    triggerShake(4.8, 0.22);
    spawnSparks(Math.round(rw * 0.5), Math.round(STRIKE_LINE_Y * rh), 16, [
      '#ef4444',
      '#fca5a5',
      '#facc15',
    ]);
  }
  juice.lastMorale = run.morale;

  // Continuous sparks while holding a Bunker/Beam note!
  for (const n of run.notes) {
    if (n.state === 'holding') {
      spawnSparks(Math.round(laneToX(n.lane) * rw), Math.round(STRIKE_LINE_Y * rh), 2, [
        '#fef08a',
        '#f97316',
        '#38bdf8',
      ]);
    }
  }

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

  const hot = run.feverBeatsLeft > 0 || run.heat >= getOverdriveThreshold(run);
  const heatRate = hot ? 34 : run.heat >= 55 ? 16 : 5;
  juice.emberAccum += dt * heatRate;
  let guard = 0;
  while (juice.emberAccum >= 1 && guard < 6) {
    juice.emberAccum -= 1;
    guard += 1;
    const palette = hot
      ? ['#fef08a', '#facc15', '#f97316', '#ef4444']
      : ['#f97316', '#fb923c', '#facc15'];
    juice.embers.push({
      x: 10 + jRand() * (rw - 20),
      y: rh * (0.76 + jRand() * 0.08),
      vx: (jRand() - 0.5) * 14,
      vy: -(28 + jRand() * (hot ? 54 : 30)),
      age: 0,
      life: 0.9 + jRand() * 0.8,
      color: palette[Math.floor(jRand() * palette.length)] ?? '#f97316',
      size: hot && jRand() > 0.5 ? 2 : 1,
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

function drawHighwayNote(
  rctx: CanvasRenderingContext2D,
  n: LiveNote,
  rw: number,
  rh: number,
  run: RhythmRunState,
  art: PaintedArtBank,
  beatPulse: number,
): void {
  const headYNorm = n.state === 'holding' ? STRIKE_LINE_Y : noteBeatToY(n.beat, run.visualBeat);
  if (headYNorm < SPAWN_Y - 0.08 || headYNorm > STRIKE_LINE_Y + 0.12) return;

  const hy = Math.round(headYNorm * rh);
  const lx = Math.round(laneToX('left') * rw);
  const rx = Math.round(laneToX('right') * rw);
  const cx = n.lane === 'both' ? Math.round(rw * 0.5) : Math.round(laneToX(n.lane) * rw);
  const rArt = art.rhythm;

  if (n.kind === 'both') {
    // Blazing Twin-Lane Golden Crash Bar connecting Left & Right!
    rctx.fillStyle = '#05070a';
    rctx.fillRect(lx - 14, hy - 8, rx - lx + 28, 16);
    rctx.fillStyle = '#f97316';
    rctx.fillRect(lx - 12, hy - 6, rx - lx + 24, 12);
    rctx.fillStyle = '#fef08a';
    rctx.fillRect(lx - 10, hy - 3, rx - lx + 20, 6);
    // Twin charging Troopers perched on both ends!
    drawStripFrame(rctx, rArt.rivalTrooper, 2, 1, lx, hy + 4);
    drawStripFrame(rctx, rArt.rivalTrooper, 2, 1, rx, hy + 4);
    return;
  }

  if (n.kind === 'hold') {
    const tailEndYNorm = Math.max(SPAWN_Y - 0.02, noteBeatToY(n.beat + n.duration, run.visualBeat));
    const ty = Math.round(tailEndYNorm * rh);
    const tailH = Math.max(8, hy - ty);
    const active = n.state === 'holding';
    // Glowing vertical pixel energy tail stretching up to release beat!
    rctx.fillStyle = '#05070a';
    rctx.fillRect(cx - 11, ty, 22, tailH);
    rctx.fillStyle = active ? '#0284c7' : '#d97706';
    rctx.fillRect(cx - 9, ty + 1, 18, tailH - 2);
    rctx.fillStyle = active ? '#e0f2fe' : '#fef08a';
    rctx.fillRect(cx - 4, ty + 2, 8, Math.max(2, tailH - 4));
    // Release cap diamond at top of tail
    rctx.fillStyle = '#05070a';
    rctx.fillRect(cx - 12, ty - 4, 24, 8);
    rctx.fillStyle = active ? '#7dd3fc' : '#facc15';
    rctx.fillRect(cx - 10, ty - 2, 20, 4);
    // Armored Bunker head right on the note beat!
    pxShadow(rctx, cx, hy + 2, 24, 6);
    drawStripFrame(
      rctx,
      rArt.rivalBunker,
      2,
      active ? 1 : 0,
      cx,
      hy + 6,
      active && beatPulse > 0.45,
    );
    return;
  }

  if (n.kind === 'plasma') {
    // Glowing cyan-emerald Parry Plasma Orb with comet tail!
    pxLine(rctx, cx, hy - 18, cx, hy, '#0284c7', 6);
    pxLine(rctx, cx, hy - 14, cx, hy, '#7dd3fc', 2);
    pxCircle(rctx, cx, hy, 11 + Math.round(beatPulse * 2), '#05070a', 2);
    pxCircle(rctx, cx, hy, 9, '#38bdf8', 3);
    rctx.fillStyle = '#e0f2fe';
    rctx.fillRect(cx - 5, hy - 5, 10, 10);
    rctx.fillStyle = '#ffffff';
    rctx.fillRect(cx - 3, hy - 3, 6, 6);
    return;
  }

  if (n.kind === 'mine') {
    // Pulsing Red Spiked Mortar Mine (DO NOT TAP — unless Hazard Smasher!)
    const smashable = hasBoon(run, 'hazard_smasher');
    const col = smashable ? '#f97316' : '#dc2626';
    const rim = smashable ? '#fef08a' : '#fca5a5';
    pxShadow(rctx, cx, hy + 4, 13, 4);
    rctx.fillStyle = '#05070a';
    rctx.fillRect(cx - 12, hy - 12, 24, 24);
    rctx.fillStyle = col;
    rctx.fillRect(cx - 10, hy - 10, 20, 20);
    // Bold pixel X warning cross
    pxLine(rctx, cx - 7, hy - 7, cx + 7, hy + 7, '#05070a', 3);
    pxLine(rctx, cx + 7, hy - 7, cx - 7, hy + 7, '#05070a', 3);
    pxLine(rctx, cx - 6, hy - 6, cx + 6, hy + 6, rim, 1);
    pxLine(rctx, cx + 6, hy - 6, cx - 6, hy + 6, rim, 1);
    return;
  }

  if (n.kind === 'cell') {
    // Glowing green bonus Prison Cell (+1 Heart!)
    pxCircle(rctx, cx, hy - 14, 24, '#4ade80', 1);
    pxShadow(rctx, cx, hy + 2, 20, 6);
    drawStripFrame(rctx, rArt.orcCell, 2, 0, cx, hy + 6);
    return;
  }

  // Default: Rival Trooper charging down the highway with bold gold target ring at its feet!
  pxCircle(rctx, cx, hy, 14, '#05070a', 2);
  pxCircle(rctx, cx, hy, 12, '#facc15', 2);
  pxShadow(rctx, cx, hy + 1, 12, 4);
  drawStripFrame(rctx, rArt.rivalTrooper, 2, Math.floor(run.visualBeat * 2) % 2, cx, hy + 4);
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
  const beatPulse = Math.pow(Math.max(0, 1 - beatFrac * 2.8), 2);
  const stage = getCurrentStage(run);

  updateJuice(run, rw, rh);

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
    const strikeY = Math.round(STRIKE_LINE_Y * rh);
    const spawnY = Math.round(SPAWN_Y * rh);
    const leftX = Math.round(laneToX('left') * rw);
    const rightX = Math.round(laneToX('right') * rw);
    const pixelsPerBeat = (strikeY - spawnY) / APPROACH_BEATS;

    // 1. 224x224 Seamless Scrolling Vertical Biome Road (locked 1:1 to musical scroll speed!)
    const biomeImg = art.rhythm.biomes[run.stageIndex] ?? art.rhythm.biomes[0];
    const scrollPxTotal = Math.floor(run.scrollDist * pixelsPerBeat);
    if (biomeImg) {
      const th = biomeImg.height;
      const offY = ((scrollPxTotal % th) + th) % th;
      for (let ty = -th; ty < rh + th; ty += th) {
        rctx.drawImage(biomeImg, 0, ty + offY);
      }
      rctx.fillStyle =
        run.feverBeatsLeft > 0
          ? 'rgba(42, 18, 4, 0.25)'
          : run.stageIndex === 0
            ? 'rgba(14, 9, 6, 0.24)'
            : run.stageIndex === 1
              ? 'rgba(8, 12, 18, 0.26)'
              : 'rgba(10, 18, 10, 0.24)';
      rctx.fillRect(0, 0, rw, rh);
    }

    // 1b. Scrolling Battlefield Props along road shoulders locked to exact note scroll speed!
    const propsSheet = art.rhythm.props;
    if (propsSheet) {
      const propSpacing = 84;
      const firstRow = Math.floor(scrollPxTotal / propSpacing) - 1;
      const stagePool =
        run.stageIndex === 0 ? [0, 2, 1, 3] : run.stageIndex === 1 ? [1, 0, 2, 3] : [2, 3, 1, 0];
      for (let r = 0; r < 7; r++) {
        const rowId = firstRow + r;
        const py = spawnY + ((rowId * propSpacing - scrollPxTotal) % (propSpacing * 7));
        const wy = py < spawnY - 46 ? py + propSpacing * 7 : py > rh ? py - propSpacing * 7 : py;
        if (wy < spawnY || wy > rh - 40) continue;
        const idx = Math.abs((rowId * 37 + run.stageIndex * 13) % stagePool.length);
        if (rowId % 2 === 0) {
          pxShadow(rctx, 16, wy - 3, 12, 4);
          drawStripFrame(rctx, propsSheet, 4, stagePool[idx] ?? 0, 16, wy);
        } else {
          pxShadow(rctx, rw - 16, wy - 3, 12, 4);
          drawStripFrame(
            rctx,
            propsSheet,
            4,
            stagePool[(idx + 1) % stagePool.length] ?? 2,
            rw - 16,
            wy,
          );
        }
      }
    }

    // 1c. Musical Measure & Beat Grid Lines scrolling at EXACT Note Highway speed!
    const firstBeatLine = Math.floor(run.visualBeat);
    for (let b = firstBeatLine; b <= firstBeatLine + Math.ceil(APPROACH_BEATS) + 1; b++) {
      const ly = Math.round(noteBeatToY(b, run.visualBeat) * rh);
      if (ly < spawnY || ly > strikeY + 10) continue;
      const isBar = ((b % 4) + 4) % 4 === 0;
      rctx.fillStyle = isBar ? 'rgba(250, 204, 21, 0.36)' : 'rgba(255, 255, 255, 0.12)';
      rctx.fillRect(wallW + 6, ly, rw - wallW * 2 - 12, isBar ? 2 : 1);
    }

    // 2. Top Fortified Bastion Horizon + Stage Boss / Outpost!
    const horizonImg = art.rhythm.horizons[run.stageIndex] ?? art.rhythm.horizons[0];
    const horizonY = Math.round(rh * 0.08);
    if (horizonImg) {
      rctx.drawImage(horizonImg, 0, horizonY);
      rctx.fillStyle = 'rgba(4, 6, 9, 0.6)';
      rctx.fillRect(0, horizonY + horizonImg.height, rw, 3);
    }

    const rArt = art.rhythm;
    if (stage.hasBoss) {
      const bossY = Math.round(rh * 0.34);
      const bFrame = run.bossStaggerTimer > 0 ? 2 : beatPulse > 0.55 ? 1 : 0;
      const bob = Math.round(Math.sin(run.stageTime * 4) * 1.5);
      pxShadow(rctx, rw * 0.5, bossY - 2, 34, 8);
      drawStripFrame(rctx, rArt.rivalBoss, 3, bFrame, rw * 0.5, bossY + bob, run.bossHitFlash > 0);
    }

    // 3. GLOWING IRON STRIKE LINE & LEFT / RIGHT TARGET RECEPTORS!
    rctx.fillStyle = '#05070a';
    rctx.fillRect(wallW + 2, strikeY - 4, rw - wallW * 2 - 4, 8);
    rctx.fillStyle = run.feverBeatsLeft > 0 ? '#f97316' : beatPulse > 0.45 ? '#fef08a' : '#ca8a04';
    rctx.fillRect(wallW + 4, strikeY - 2, rw - wallW * 2 - 8, 4);

    // Left & Right Target Receptor Plates (flash blazing bright on tap/hold!)
    for (const [rx, flash, held] of [
      [leftX, run.leftFlash, run.leftHeld],
      [rightX, run.rightFlash, run.rightHeld],
    ] as const) {
      const lit = flash > 0.1 || held;
      const rRad = lit ? 17 : 15;
      pxCircle(rctx, rx, strikeY, rRad + 2, '#05070a', 2);
      pxCircle(rctx, rx, strikeY, rRad, lit ? '#ffffff' : '#facc15', lit ? 3 : 2);
      if (lit) {
        rctx.fillStyle = 'rgba(254, 240, 138, 0.38)';
        rctx.fillRect(rx - 14, strikeY - 8, 28, 16);
      }
    }

    // 4. SCROLLING BATTLEFIELD NOTES (Sorted top-to-bottom so frontmost notes layer cleanly!)
    const visibleNotes = run.notes
      .filter(
        (n) =>
          (n.state === 'active' || n.state === 'holding') &&
          n.beat <= run.visualBeat + APPROACH_BEATS + 0.4 &&
          n.beat + n.duration >= run.visualBeat - 0.5,
      )
      .sort((a, b) => a.beat - b.beat);

    for (const n of visibleNotes) {
      drawHighwayNote(rctx, n, rw, rh, run, art, beatPulse);
    }

    // 5. SPACE ORC WARBAND ANCHORED RIGHT BEHIND THE STRIKE LINE!
    const warbossX = Math.round(rw * (0.31 + run.armyLaneVisual * 0.38));
    const warbossY = strikeY + 34;
    const isChanting = run.chantBackTimer > 0;
    const isFiring = juice.muzzleFlashTimer > 0 || run.drumSwing > 0.65;
    const drumBounce = Math.round(run.drumSwing * 3);
    const marchStep = Math.floor(beat) % 2;

    // Flanking Orc Raiders (scales visibly with Morale + Rescued Cells)
    const raiderCount = Math.max(
      0,
      Math.min(2, Math.floor((run.morale / Math.max(1, run.maxMorale)) * 3) - 1 + run.rescuedCells),
    );
    for (let i = 0; i < raiderCount; i++) {
      const side = i === 0 ? -1 : 1;
      const rx = Math.max(24, Math.min(rw - 24, Math.round(rw * 0.5) + side * 48));
      const ry = strikeY + 26;
      pxShadow(rctx, rx, ry - 2, 11, 4);
      drawStripFrame(rctx, rArt.orcRaider, 3, isChanting ? 2 : isFiring ? 1 : 0, rx, ry);
    }

    // Heavy Rotary Gunner on right flank if unlocked
    if (hasBoon(run, 'gunner_stem') || run.rescuedCells >= 1) {
      const gx = rw - 26;
      const gy = strikeY + 46;
      pxShadow(rctx, gx, gy - 2, 13, 4);
      drawStripFrame(rctx, rArt.orcGunner, 2, isFiring ? 1 : 0, gx, gy);
    }

    // Commander Warboss leaping Left ↔ Right behind the Strike Line!
    const bossFrame = isChanting ? 3 : isFiring ? 2 : marchStep;
    const bossHop = isChanting ? Math.round(beatPulse * 4) : Math.round(beatPulse * 2);
    pxShadow(rctx, warbossX, warbossY - 2, 16, 5);
    drawStripFrame(
      rctx,
      rArt.orcBoss,
      4,
      bossFrame,
      warbossX,
      warbossY - bossHop,
      run.playerHitFlash > 0.14,
    );

    // Twin Orc War-Drummers permanently anchoring Left & Right lanes!
    const drummerY = strikeY + 52;
    const leftDrumFrame = run.leftFlash > 0.2 ? (run.drumPerfectFlash > 0.1 ? 3 : 1) : 0;
    const rightDrumFrame = run.rightFlash > 0.2 ? (run.drumPerfectFlash > 0.1 ? 3 : 2) : 0;
    for (const [dx, dFrame, lit] of [
      [leftX - 24, leftDrumFrame, run.leftFlash > 0.15],
      [rightX + 24, rightDrumFrame, run.rightFlash > 0.15],
    ] as const) {
      const cx = Math.max(22, Math.min(rw - 22, dx));
      pxShadow(rctx, cx, drummerY - 2, 14, 4);
      if (lit) {
        pxCircle(rctx, cx, drummerY - 12, 14 + drumBounce, '#fef08a', 2);
      }
      drawStripFrame(rctx, rArt.orcDrummer, 4, dFrame, cx, drummerY - (lit ? drumBounce : 0));
    }

    // 6. Combat Explosions, Parry Beams, Shockwaves, Sparks & Embers!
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
      if (fx.kind === 'hit_burst') {
        drawVfxFrame(rctx, art.vfx.explosion, 4, 2, frac * 8, ex, ey, 44, 1 - frac * 0.2);
      } else if (fx.kind === 'parry_beam' && fx.x2 !== undefined && fx.y2 !== undefined) {
        const tx = Math.round(fx.x2 * rw);
        const ty = Math.round(fx.y2 * rh);
        pxLine(rctx, ex, ey, tx, ty, '#0284c7', 5);
        pxLine(rctx, ex, ey, tx, ty, '#e0f2fe', 2);
        drawVfxFrame(rctx, art.vfx.muzzleHit, 2, 2, 1, tx, ty, 34, 1 - frac);
      } else if (fx.kind === 'boss_tracer' && fx.x2 !== undefined && fx.y2 !== undefined) {
        const tx = Math.round(fx.x2 * rw);
        const ty = Math.round(fx.y2 * rh);
        pxLine(rctx, ex, ey, tx, ty, '#f97316', 3);
        pxLine(rctx, ex, ey, tx, ty, '#fef9c3', 1);
      } else if (fx.kind === 'both_shockwave') {
        pxLine(rctx, wallW + 4, strikeY, rw - wallW - 4, strikeY, '#f97316', 8);
        pxLine(rctx, wallW + 4, strikeY, rw - wallW - 4, strikeY, '#fef08a', 3);
        pxCircle(rctx, rw * 0.5, strikeY, 18 + frac * 64, '#fef08a', 2);
      } else if (fx.kind === 'mine_boom') {
        drawVfxFrame(rctx, art.vfx.explosion, 4, 2, frac * 8, ex, ey, 64, 1 - frac * 0.15);
      } else if (fx.kind === 'cell_freed') {
        drawVfxFrame(rctx, art.vfx.muzzleHit, 2, 2, 3, ex, ey, 56, 1 - frac);
      } else if (fx.kind === 'overdrive_drop') {
        drawVfxFrame(rctx, art.vfx.explosion, 4, 2, frac * 8, ex, ey, 96, 1 - frac * 0.2);
        if (frac < 0.25) {
          rctx.fillStyle = `rgba(254, 240, 138, ${(0.25 - frac) * 1.4})`;
          rctx.fillRect(0, 0, rw, rh);
        }
      } else if (fx.kind === 'finale_nuke') {
        drawVfxFrame(rctx, art.vfx.nuke, 4, 2, frac * 8, ex, ey, 144, 1 - frac * 0.12);
        if (frac < 0.3) {
          rctx.fillStyle = `rgba(255, 251, 235, ${(0.3 - frac) * 1.6})`;
          rctx.fillRect(0, 0, rw, rh);
        }
      } else if (fx.kind === 'chant_back') {
        pxCircle(rctx, rw * 0.5, strikeY, 18 + frac * 68, '#4ade80', 2);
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

  // Floating arcade hit judges
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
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
