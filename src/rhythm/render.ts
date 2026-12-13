/**
 * "What People Imagine Classic Pixel Games Were" 224px Visual Feast Renderer
 * for Space Orc Rhythm Commander (Frazetta/Bell/Kelly/Jusko × TMNT Cowabunga Collection).
 *
 * Layered strictly inside the 224px integer pixel buffer (`imageSmoothingEnabled = false`):
 * 1. Animated Apocalyptic Parallax Sky (burning clouds, furnace plumes, forked plague lightning).
 * 2. Fortified Bastion Horizon with live flickering pixel torchlight halos & looming Stage 3 Boss.
 * 3. Scrolling 224x224 Biome Road + Shoulder Props + Persistent Scrolling Scorch Craters.
 * 4. Dynamic Additive Pixel Hit-Light Pools illuminating the trench on every strike/parry/slam.
 * 5. Sweeping Jagged Pixel Cleave Arcs, Spinning Metallic Armor Debris, Sparks & Heat Embers.
 * 6. Combo/Fever Escalation (crackling lightning between Twin Drummers + side-wall fire plumes!).
 * 7. Chunky TMNT / Metal Slug Arcade Pop-In Combo Counter & Two-Tone Hit Callouts.
 */
import type { PaintedArtBank } from '../render/art_bank';
import {
  APPROACH_BEATS,
  getActiveQte,
  getCurrentStage,
  getOverdriveThreshold,
  hasBoon,
  isInStealthSilence,
  laneToX,
} from './sim';
import type { LiveNote, LiveQte, RhythmRunState } from './types';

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
  // Snap playfield width to an exact integer device-pixel multiple of the 224px pixel buffer
  // whenever doing so fills >= 82% of the target column (true on all 2x/3x phones & desktops).
  const deviceScale = Math.floor((maxW * dpr) / 224);
  const snappedW = deviceScale >= 1 ? (deviceScale * 224) / dpr : maxW;
  const w = snappedW >= maxW * 0.82 ? snappedW : maxW;
  const x = Math.round((cssW - w) / 2);
  return { x, y: 0, w, h: cssH };
}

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
// Renderer-Local Visual Feast State (Sparks, Debris, Cleave Arcs, Light Pools, Scorches)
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
  isDebris?: boolean;
}

interface CleaveArc {
  x: number;
  y: number;
  dir: -1 | 1;
  age: number;
  life: number;
  outer: string;
  inner: string;
}

interface LightPool {
  x: number;
  y: number;
  maxR: number;
  age: number;
  life: number;
  color: string;
}

interface ScorchCrater {
  x: number;
  /** Beat at which this scorch mark was burned into the road (scrolls cleanly with visualBeat!). */
  beat: number;
  radius: number;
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

interface FeastState {
  seed: number;
  stageIndex: number;
  lastStageTime: number;
  lastPerfMs: number;
  lastEffectId: number;
  lastMorale: number;
  lastCombo: number;
  comboPop: number;
  shakeAmp: number;
  shakeTimer: number;
  shakeDur: number;
  muzzleFlashTimer: number;
  skyLightningTimer: number;
  lastSkyBar: number;
  sparks: PixelSpark[];
  cleaves: CleaveArc[];
  lights: LightPool[];
  scorches: ScorchCrater[];
  embers: HeatEmber[];
  emberAccum: number;
  rngState: number;
}

const feast: FeastState = {
  seed: -1,
  stageIndex: -1,
  lastStageTime: 0,
  lastPerfMs: 0,
  lastEffectId: 0,
  lastMorale: 100,
  lastCombo: 0,
  comboPop: 0,
  shakeAmp: 0,
  shakeTimer: 0,
  shakeDur: 0.14,
  muzzleFlashTimer: 0,
  skyLightningTimer: 0,
  lastSkyBar: -1,
  sparks: [],
  cleaves: [],
  lights: [],
  scorches: [],
  embers: [],
  emberAccum: 0,
  rngState: 0x13579bdf,
};

function jRand(): number {
  let x = feast.rngState | 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  feast.rngState = x;
  return ((x >>> 0) % 10000) / 10000;
}

function triggerShake(amp: number, dur: number): void {
  if (amp >= feast.shakeAmp || feast.shakeTimer <= 0.02) {
    feast.shakeAmp = Math.min(6.5, amp);
    feast.shakeTimer = dur;
    feast.shakeDur = dur;
  }
}

function spawnHitSpectacle(
  cx: number,
  cy: number,
  dir: -1 | 1,
  isCyan: boolean,
  isBig: boolean,
  visualBeat: number,
): void {
  feast.cleaves.push({
    x: cx,
    y: cy,
    dir,
    age: 0,
    life: isBig ? 0.22 : 0.16,
    outer: isCyan ? '#0284c7' : '#f97316',
    inner: isCyan ? '#e0f2fe' : '#fef9c3',
  });
  if (feast.cleaves.length > 10) feast.cleaves.shift();

  feast.lights.push({
    x: cx,
    y: cy,
    maxR: isBig ? 42 : 28,
    age: 0,
    life: isBig ? 0.24 : 0.16,
    color: isCyan ? 'rgba(56, 189, 248, 0.36)' : 'rgba(254, 240, 138, 0.34)',
  });
  if (feast.lights.length > 10) feast.lights.shift();

  feast.scorches.push({
    x: cx + (jRand() - 0.5) * 6,
    beat: visualBeat,
    radius: isBig ? 12 : 8,
  });
  if (feast.scorches.length > 16) feast.scorches.shift();

  // Bright sparks + spinning dark iron armor debris!
  const sparkCols = isCyan
    ? ['#ffffff', '#e0f2fe', '#38bdf8', '#fef08a']
    : ['#ffffff', '#fef08a', '#f97316', '#ef4444'];
  const count = isBig ? 14 : 9;
  for (let i = 0; i < count; i++) {
    const a = -Math.PI * (0.1 + jRand() * 0.8);
    const spd = 38 + jRand() * 96;
    const debris = i < (isBig ? 5 : 3);
    feast.sparks.push({
      x: cx + (jRand() - 0.5) * 10,
      y: cy + (jRand() - 0.5) * 8,
      vx: Math.cos(a) * spd + dir * 18,
      vy: Math.sin(a) * spd - 22,
      gravity: debris ? 260 : 175,
      age: 0,
      life: debris ? 0.34 + jRand() * 0.2 : 0.16 + jRand() * 0.18,
      color: debris
        ? i % 2 === 0
          ? '#57534e'
          : '#a8a29e'
        : (sparkCols[Math.floor(jRand() * sparkCols.length)] ?? '#fef08a'),
      size: debris ? 3 : jRand() > 0.5 ? 2 : 1,
      isDebris: debris,
    });
  }
  if (feast.sparks.length > 120) feast.sparks.splice(0, feast.sparks.length - 120);
}

function updateFeast(run: RhythmRunState, rw: number, rh: number): void {
  const nowMs = typeof performance !== 'undefined' ? performance.now() : 0;
  if (
    feast.seed !== run.seed ||
    feast.stageIndex !== run.stageIndex ||
    run.stageTime < feast.lastStageTime - 0.5
  ) {
    feast.seed = run.seed;
    feast.stageIndex = run.stageIndex;
    feast.lastStageTime = run.stageTime;
    feast.lastPerfMs = nowMs;
    feast.lastEffectId = run.effects.reduce((m, e) => Math.max(m, e.id), 0);
    feast.lastMorale = run.morale;
    feast.lastCombo = run.combo;
    feast.comboPop = 0;
    feast.shakeAmp = 0;
    feast.shakeTimer = 0;
    feast.muzzleFlashTimer = 0;
    feast.skyLightningTimer = 0;
    feast.lastSkyBar = -1;
    feast.sparks = [];
    feast.cleaves = [];
    feast.lights = [];
    feast.scorches = [];
    feast.embers = [];
    feast.emberAccum = 0;
    feast.rngState = run.seed ^ ((run.stageIndex + 1) * 0x9e3779b9) || 0x13579bdf;
    return;
  }

  let dt = run.stageTime - feast.lastStageTime;
  if (dt <= 0 || dt > 0.1) {
    const perfDt = feast.lastPerfMs > 0 ? (nowMs - feast.lastPerfMs) / 1000 : 1 / 60;
    dt = Math.max(0.001, Math.min(0.05, perfDt));
  }
  feast.lastStageTime = run.stageTime;
  feast.lastPerfMs = nowMs;

  // Periodic dramatic storm lightning on downbeats (especially Stage 3 Plague Altar!)
  const curBar = Math.floor(run.visualBeat / 4);
  if (curBar !== feast.lastSkyBar) {
    feast.lastSkyBar = curBar;
    if ((run.stageIndex === 2 && curBar % 2 === 0) || (run.stageIndex === 0 && curBar % 4 === 2)) {
      feast.skyLightningTimer = 0.22;
    }
  }
  if (feast.skyLightningTimer > 0)
    feast.skyLightningTimer = Math.max(0, feast.skyLightningTimer - dt);

  // Spawn hit spectacles directly from newly emitted sim effects (exact lane, never misfired!)
  let maxSeenId = feast.lastEffectId;
  for (const fx of run.effects) {
    if (fx.id <= feast.lastEffectId) continue;
    if (fx.id > maxSeenId) maxSeenId = fx.id;
    const ex = Math.round(fx.x * rw);
    const ey = Math.round(fx.y * rh);
    const dir: -1 | 1 = fx.x < 0.5 ? -1 : 1;
    if (fx.kind === 'hit_burst') {
      feast.muzzleFlashTimer = 0.1;
      const isBig = fx.duration >= 0.32;
      triggerShake(isBig ? 2.8 : run.drumPerfectFlash > 0.15 ? 2.0 : 1.1, isBig ? 0.14 : 0.1);
      spawnHitSpectacle(ex, ey, dir, false, isBig, run.visualBeat);
    } else if (fx.kind === 'parry_beam') {
      feast.muzzleFlashTimer = 0.1;
      triggerShake(2.4, 0.12);
      spawnHitSpectacle(ex, ey, dir, true, false, run.visualBeat);
    } else if (fx.kind === 'both_shockwave') {
      feast.muzzleFlashTimer = 0.12;
      triggerShake(3.8, 0.18);
      spawnHitSpectacle(
        Math.round(rw * 0.5),
        Math.round(STRIKE_LINE_Y * rh),
        1,
        false,
        true,
        run.visualBeat,
      );
    } else if (fx.kind === 'cell_freed') {
      feast.muzzleFlashTimer = 0.1;
      triggerShake(2.2, 0.12);
      feast.lights.push({
        x: ex,
        y: ey,
        maxR: 40,
        age: 0,
        life: 0.26,
        color: 'rgba(74, 222, 128, 0.36)',
      });
      if (feast.lights.length > 10) feast.lights.shift();
    } else if (fx.kind === 'overdrive_drop' || fx.kind === 'finale_nuke') {
      triggerShake(4.6, 0.22);
      feast.lights.push({
        x: ex,
        y: ey,
        maxR: 60,
        age: 0,
        life: 0.3,
        color: 'rgba(250, 204, 21, 0.42)',
      });
      if (feast.lights.length > 10) feast.lights.shift();
    } else if (fx.kind === 'clash_burst') {
      feast.muzzleFlashTimer = 0.09;
      triggerShake(2.2, 0.09);
      spawnHitSpectacle(ex, ey, dir, false, false, run.visualBeat);
    } else if (fx.kind === 'stealth_ambush') {
      feast.muzzleFlashTimer = 0.14;
      triggerShake(3.6, 0.18);
      spawnHitSpectacle(ex, ey, 1, false, true, run.visualBeat);
    }
  }
  feast.lastEffectId = maxSeenId;

  if (run.combo > feast.lastCombo) {
    feast.comboPop = 1.0;
  }
  feast.lastCombo = run.combo;
  feast.comboPop = Math.max(0, feast.comboPop - dt * 5.5);

  if (run.morale < feast.lastMorale - 1) {
    triggerShake(5.4, 0.24);
    feast.lights.push({
      x: Math.round(rw * 0.5),
      y: Math.round(STRIKE_LINE_Y * rh),
      maxR: 54,
      age: 0,
      life: 0.24,
      color: 'rgba(239, 68, 68, 0.42)',
    });
  }
  feast.lastMorale = run.morale;

  // Continuous chainsaw sparks while holding an Armored Bunker!
  for (const n of run.notes) {
    if (n.state === 'holding') {
      const hx = Math.round(laneToX(n.lane) * rw);
      const hy = Math.round(STRIKE_LINE_Y * rh);
      for (let i = 0; i < 2; i++) {
        feast.sparks.push({
          x: hx + (jRand() - 0.5) * 14,
          y: hy,
          vx: (jRand() - 0.5) * 90,
          vy: -30 - jRand() * 65,
          gravity: 190,
          age: 0,
          life: 0.18,
          color: i === 0 ? '#fef08a' : '#38bdf8',
          size: 2,
        });
      }
    }
  }

  if (feast.shakeTimer > 0) {
    feast.shakeTimer = Math.max(0, feast.shakeTimer - dt);
    if (feast.shakeTimer <= 0) feast.shakeAmp = 0;
  }
  if (feast.muzzleFlashTimer > 0) feast.muzzleFlashTimer = Math.max(0, feast.muzzleFlashTimer - dt);

  for (let i = feast.sparks.length - 1; i >= 0; i--) {
    const sp = feast.sparks[i];
    if (!sp) continue;
    sp.age += dt;
    sp.vy += sp.gravity * dt;
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    if (sp.age >= sp.life) feast.sparks.splice(i, 1);
  }
  for (let i = feast.cleaves.length - 1; i >= 0; i--) {
    const cl = feast.cleaves[i];
    if (!cl) continue;
    cl.age += dt;
    if (cl.age >= cl.life) feast.cleaves.splice(i, 1);
  }
  for (let i = feast.lights.length - 1; i >= 0; i--) {
    const lt = feast.lights[i];
    if (!lt) continue;
    lt.age += dt;
    if (lt.age >= lt.life) feast.lights.splice(i, 1);
  }

  // Rising atmospheric fire embers (intensifies massively with Combo & Fever!)
  const blazing =
    run.feverBeatsLeft > 0 || run.combo >= 20 || run.heat >= getOverdriveThreshold(run);
  const heatRate = blazing ? 46 : run.heat >= 45 || run.combo >= 10 ? 22 : 9;
  feast.emberAccum += dt * heatRate;
  let guard = 0;
  while (feast.emberAccum >= 1 && guard < 8) {
    feast.emberAccum -= 1;
    guard += 1;
    const palette =
      run.stageIndex === 2 && !blazing
        ? ['#a3e635', '#bef264', '#facc15']
        : blazing
          ? ['#ffffff', '#fef08a', '#facc15', '#f97316', '#ef4444']
          : ['#f97316', '#fb923c', '#facc15'];
    feast.embers.push({
      x: 6 + jRand() * (rw - 12),
      y: rh * (0.74 + jRand() * 0.14),
      vx: (jRand() - 0.5) * 18,
      vy: -(32 + jRand() * (blazing ? 62 : 34)),
      age: 0,
      life: 0.9 + jRand() * 0.9,
      color: palette[Math.floor(jRand() * palette.length)] ?? '#f97316',
      size: blazing && jRand() > 0.48 ? 2 : 1,
    });
  }
  if (feast.embers.length > 84) feast.embers.splice(0, feast.embers.length - 84);
  for (let i = feast.embers.length - 1; i >= 0; i--) {
    const em = feast.embers[i];
    if (!em) continue;
    em.age += dt;
    em.x += em.vx * dt;
    em.y += em.vy * dt;
    if (em.age >= em.life || em.y < rh * 0.06) feast.embers.splice(i, 1);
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

/** Jagged crackling arcade lightning bolt between two pixel points! */
function pxLightning(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  outer: string,
  core: string,
  segments = 5,
  jitter = 7,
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

/** Stepped filled pixel disc for dynamic retro lighting pools & scorches. */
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

/** Sweeping curved pixel cleave crescent (TMNT / Metal Slug weapon slash!). */
function drawCleaveArc(ctx: CanvasRenderingContext2D, cl: CleaveArc): void {
  const frac = Math.min(1, cl.age / Math.max(0.01, cl.life));
  const r = 18 + frac * 16;
  const startA = cl.dir < 0 ? -Math.PI * 0.92 : -Math.PI * 0.65;
  const endA = cl.dir < 0 ? -Math.PI * 0.35 : -Math.PI * 0.08;
  const steps = 14;
  for (let i = 0; i < steps; i++) {
    const a0 = startA + ((endA - startA) * i) / steps;
    const a1 = startA + ((endA - startA) * (i + 1)) / steps;
    const x0 = cl.x + Math.cos(a0) * r;
    const y0 = cl.y + Math.sin(a0) * (r * 0.65);
    const x1 = cl.x + Math.cos(a1) * r;
    const y1 = cl.y + Math.sin(a1) * (r * 0.65);
    pxLine(ctx, x0, y0, x1, y1, cl.outer, frac < 0.5 ? 4 : 2);
    pxLine(ctx, x0, y0 - 1, x1, y1 - 1, cl.inner, 2);
  }
}

/** Animated Frazetta / Ken Kelly apocalyptic sky strip & crackling lightning behind bastion! */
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

  // Drifting pixelated storm clouds (slow parallax!)
  const drift = Math.floor(run.stageTime * 9) % rw;
  rctx.fillStyle = run.stageIndex === 2 ? 'rgba(163, 230, 53, 0.24)' : 'rgba(254, 215, 170, 0.24)';
  for (let i = 0; i < 6; i++) {
    const cx = ((((i * 44 - drift) % (rw + 48)) + (rw + 48)) % (rw + 48)) - 24;
    const cy = Math.max(8, skyH - 26) + (i % 3) * 5;
    rctx.fillRect(cx, cy, 32, 4);
    rctx.fillRect(cx + 6, cy - 3, 18, 3);
  }

  // Jagged distant volcanic citadel & mountain spires silhouetted against the glowing sky!
  const spireCol = run.stageIndex === 2 ? '#0b190d' : run.stageIndex === 1 ? '#111622' : '#1c0c0b';
  rctx.fillStyle = spireCol;
  const spires = [
    [6, 26, 16],
    [34, 34, 22],
    [70, 22, 12],
    [102, 40, 25],
    [146, 30, 18],
    [182, 36, 23],
    [212, 24, 14],
  ] as const;
  for (const [sx, sw, sh] of spires) {
    const peakY = Math.max(6, skyH - sh);
    for (let row = 0; row < sh; row += 2) {
      const w = Math.max(2, Math.round((sw * (row + 2)) / sh));
      rctx.fillRect(Math.round(sx - w / 2), peakY + row, w, 2);
    }
  }

  // Forked storm lightning across the apocalyptic sky!
  if (feast.skyLightningTimer > 0) {
    const lx = 36 + ((feast.lastSkyBar * 67) % (rw - 72));
    pxLightning(
      rctx,
      lx,
      Math.max(4, skyH - 36),
      lx + (feast.lastSkyBar % 2 === 0 ? 1 : -1) * 18,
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
    // Blazing Twin-Lane Golden Crash Bar with glowing aura!
    pxFilledDisc(rctx, Math.round(rw * 0.5), hy, 64, 10, 'rgba(250, 204, 21, 0.22)');
    rctx.fillStyle = '#05070a';
    rctx.fillRect(lx - 14, hy - 8, rx - lx + 28, 16);
    rctx.fillStyle = '#f97316';
    rctx.fillRect(lx - 12, hy - 6, rx - lx + 24, 12);
    rctx.fillStyle = '#fef08a';
    rctx.fillRect(lx - 10, hy - 3, rx - lx + 20, 6);
    drawStripFrame(rctx, rArt.rivalTrooper, 2, 1, lx, hy + 4);
    drawStripFrame(rctx, rArt.rivalTrooper, 2, 1, rx, hy + 4);
    return;
  }

  if (n.kind === 'hold') {
    const tailEndYNorm = Math.max(SPAWN_Y - 0.02, noteBeatToY(n.beat + n.duration, run.visualBeat));
    const ty = Math.round(tailEndYNorm * rh);
    const tailH = Math.max(8, hy - ty);
    const active = n.state === 'holding';
    rctx.fillStyle = '#05070a';
    rctx.fillRect(cx - 11, ty, 22, tailH);
    rctx.fillStyle = active ? '#0284c7' : '#d97706';
    rctx.fillRect(cx - 9, ty + 1, 18, tailH - 2);
    rctx.fillStyle = active ? '#e0f2fe' : '#fef08a';
    rctx.fillRect(cx - 4, ty + 2, 8, Math.max(2, tailH - 4));
    rctx.fillStyle = '#05070a';
    rctx.fillRect(cx - 12, ty - 4, 24, 8);
    rctx.fillStyle = active ? '#7dd3fc' : '#facc15';
    rctx.fillRect(cx - 10, ty - 2, 20, 4);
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
    pxFilledDisc(rctx, cx, hy, 18, 12, 'rgba(56, 189, 248, 0.28)');
    pxLine(rctx, cx, hy - 22, cx, hy, '#0284c7', 6);
    pxLine(rctx, cx, hy - 18, cx, hy, '#7dd3fc', 2);
    pxCircle(rctx, cx, hy, 12 + Math.round(beatPulse * 2), '#05070a', 2);
    pxCircle(rctx, cx, hy, 10, '#38bdf8', 3);
    rctx.fillStyle = '#e0f2fe';
    rctx.fillRect(cx - 5, hy - 5, 10, 10);
    rctx.fillStyle = '#ffffff';
    rctx.fillRect(cx - 3, hy - 3, 6, 6);
    // Bold upward FLICK-UP / PARRY chevron directly above the orb!
    const ay = hy - 18 - Math.round(beatPulse * 3);
    pxLine(rctx, cx - 6, ay + 5, cx, ay - 1, '#05070a', 4);
    pxLine(rctx, cx + 6, ay + 5, cx, ay - 1, '#05070a', 4);
    pxLine(rctx, cx - 5, ay + 4, cx, ay, '#e0f2fe', 2);
    pxLine(rctx, cx + 5, ay + 4, cx, ay, '#e0f2fe', 2);
    return;
  }

  if (n.kind === 'mine') {
    const smashable = hasBoon(run, 'hazard_smasher');
    const col = smashable ? '#f97316' : '#dc2626';
    const rim = smashable ? '#fef08a' : '#fca5a5';
    pxFilledDisc(
      rctx,
      cx,
      hy,
      18,
      12,
      smashable ? 'rgba(249, 115, 22, 0.25)' : 'rgba(239, 68, 68, 0.26)',
    );
    pxShadow(rctx, cx, hy + 4, 13, 4);
    rctx.fillStyle = '#05070a';
    rctx.fillRect(cx - 12, hy - 12, 24, 24);
    rctx.fillStyle = col;
    rctx.fillRect(cx - 10, hy - 10, 20, 20);
    pxLine(rctx, cx - 7, hy - 7, cx + 7, hy + 7, '#05070a', 3);
    pxLine(rctx, cx + 7, hy - 7, cx - 7, hy + 7, '#05070a', 3);
    pxLine(rctx, cx - 6, hy - 6, cx + 6, hy + 6, rim, 1);
    pxLine(rctx, cx + 6, hy - 6, cx - 6, hy + 6, rim, 1);
    return;
  }

  if (n.kind === 'cell') {
    pxFilledDisc(rctx, cx, hy - 10, 26, 18, 'rgba(74, 222, 128, 0.22)');
    pxCircle(rctx, cx, hy - 14, 24, '#4ade80', 1);
    pxShadow(rctx, cx, hy + 2, 20, 6);
    drawStripFrame(rctx, rArt.orcCell, 2, 0, cx, hy + 6);
    return;
  }

  // Rival Trooper charging down the highway with bright gold ground target ring!
  pxCircle(rctx, cx, hy, 14, '#05070a', 2);
  pxCircle(rctx, cx, hy, 12, '#facc15', 2);
  pxShadow(rctx, cx, hy + 1, 12, 4);
  drawStripFrame(rctx, rArt.rivalTrooper, 2, Math.floor(run.visualBeat * 2) % 2, cx, hy + 4);
}

function drawVisibleQtes(
  rctx: CanvasRenderingContext2D,
  rw: number,
  rh: number,
  run: RhythmRunState,
  art: PaintedArtBank,
  beatPulse: number,
  horizonY: number,
): void {
  const rArt = art.rhythm;
  const strikeY = Math.round(STRIKE_LINE_Y * rh);

  for (const q of run.qtes) {
    if (q.state === 'succeeded' || q.state === 'failed') continue;
    if (run.visualBeat < q.startBeat - 2.6 || run.visualBeat > q.endBeat + 0.6) continue;
    const isLive = q.state === 'active';

    if (q.kind === 'mash') {
      const approach = Math.max(0, Math.min(1, (run.visualBeat - (q.startBeat - 2.4)) / 2.4));
      const ramY = isLive
        ? strikeY - 4 - Math.round((q.hits / Math.max(1, q.targetHits)) * 14)
        : Math.round(rh * (0.28 + approach * (STRIKE_LINE_Y - 0.28)));
      const cx = Math.round(rw * 0.5);
      const frac = Math.min(1, q.hits / Math.max(1, q.targetHits));
      pxFilledDisc(rctx, cx, ramY - 12, 46, 20, 'rgba(249, 115, 22, 0.28)');
      pxShadow(rctx, cx, ramY + 4, 38, 8);
      // Heavy Iron Dreadnought / Ram body
      drawStripFrame(rctx, rArt.rivalBunker, 2, isLive ? 1 : 0, cx - 20, ramY + 6, beatPulse > 0.5);
      drawStripFrame(rctx, rArt.rivalBunker, 2, isLive ? 1 : 0, cx + 20, ramY + 6, beatPulse > 0.5);
      rctx.fillStyle = '#05070a';
      rctx.fillRect(cx - 46, ramY - 42, 92, 10);
      rctx.fillStyle = '#1e293b';
      rctx.fillRect(cx - 44, ramY - 40, 88, 6);
      rctx.fillStyle = frac >= 0.75 ? '#fef08a' : '#f97316';
      rctx.fillRect(cx - 44, ramY - 40, Math.round(88 * frac), 6);
      continue;
    }

    if (q.kind === 'chain') {
      // Draw crackling cyan-gold zigzag guide paths connecting nodes!
      for (let i = 0; i < q.nodes.length - 1; i++) {
        const a = q.nodes[i];
        const b = q.nodes[i + 1];
        if (!a || !b) continue;
        const ax = Math.round(a.x * rw);
        const ay = Math.round(a.y * rh);
        const bx = Math.round(b.x * rw);
        const by = Math.round(b.y * rh);
        if (a.hit && b.hit) {
          pxLightning(rctx, ax, ay, bx, by, '#0284c7', '#e0f2fe', 5, 5);
        } else {
          pxLine(rctx, ax, ay, bx, by, '#05070a', 4);
          pxLine(rctx, ax, ay, bx, by, '#38bdf8', 2);
        }
      }
      const nextIdx = q.nodes.findIndex((n) => !n.hit);
      const timeFrac = Math.max(
        0,
        Math.min(1, (q.endBeat - run.visualBeat) / Math.max(0.5, q.endBeat - q.startBeat)),
      );
      for (let i = 0; i < q.nodes.length; i++) {
        const node = q.nodes[i];
        if (!node) continue;
        const nx = Math.round(node.x * rw);
        const ny = Math.round(node.y * rh);
        if (node.hit) {
          pxFilledDisc(rctx, nx, ny, 16, 12, 'rgba(56, 189, 248, 0.35)');
          pxCircle(rctx, nx, ny, 12, '#e0f2fe', 2);
        } else {
          const isNext = i === nextIdx;
          if (isNext && isLive) {
            pxCircle(rctx, nx, ny, 14 + Math.round(timeFrac * 18), '#fef08a', 2);
          }
          pxFilledDisc(
            rctx,
            nx,
            ny,
            15,
            11,
            isNext ? 'rgba(250, 204, 21, 0.34)' : 'rgba(56, 189, 248, 0.22)',
          );
          pxCircle(rctx, nx, ny, 13, '#05070a', 2);
          pxCircle(rctx, nx, ny, 11, isNext ? '#fef08a' : '#38bdf8', 2);
          drawStripFrame(
            rctx,
            rArt.rivalTrooper,
            2,
            Math.floor(run.visualBeat * 2) % 2,
            nx,
            ny + 8,
          );
        }
      }
      continue;
    }

    if (q.kind === 'stealth') {
      const sweepT = Math.max(
        0,
        Math.min(1, (run.visualBeat - q.startBeat) / Math.max(1, q.endBeat - q.startBeat - 0.5)),
      );
      const towerX = Math.round(rw * 0.5);
      const towerY = horizonY + 52;
      drawStripFrame(rctx, rArt.rivalSearchlight, 2, q.spotted ? 1 : 0, towerX, towerY);

      const silence = isInStealthSilence(run);
      if (isLive && (silence || q.spotted)) {
        const coneX = Math.round(rw * (0.2 + 0.6 * (0.5 + 0.5 * Math.sin(sweepT * Math.PI * 2))));
        rctx.save();
        rctx.fillStyle = q.spotted ? 'rgba(239, 68, 68, 0.32)' : 'rgba(250, 204, 21, 0.22)';
        rctx.beginPath();
        rctx.moveTo(towerX, towerY - 14);
        rctx.lineTo(coneX - 38, strikeY + 24);
        rctx.lineTo(coneX + 38, strikeY + 24);
        rctx.closePath();
        rctx.fill();
        rctx.restore();
      }
      // Glowing green Prison Cell Lock waiting at Strike Line for Beat 4 Ambush!
      const cellX = Math.round(rw * 0.5);
      const distBeats = Math.max(0, q.endBeat - run.visualBeat);
      pxFilledDisc(rctx, cellX, strikeY - 12, 26, 16, 'rgba(74, 222, 128, 0.25)');
      if (isLive && !q.spotted) {
        pxCircle(rctx, cellX, strikeY - 10, 16 + Math.round(distBeats * 14), '#4ade80', 2);
      }
      drawStripFrame(rctx, rArt.orcCell, 2, 0, cellX, strikeY + 6);
      continue;
    }

    if (q.kind === 'finale') {
      const cx = Math.round(rw * 0.5);
      const cy = Math.round(rh * 0.44);
      const doneSteps = q.steps.filter((s) => s.state === 'hit').length;
      const activeStep = q.steps.find((s) => s.state === 'active');
      const rCol = activeStep?.verb === 'parry' ? '#38bdf8' : '#facc15';
      pxFilledDisc(
        rctx,
        cx,
        cy,
        24 + doneSteps * 10,
        18 + doneSteps * 6,
        activeStep?.verb === 'parry' ? 'rgba(56, 189, 248, 0.22)' : 'rgba(249, 115, 22, 0.24)',
      );
      pxCircle(rctx, cx, cy, 24 + doneSteps * 6, '#05070a', 2);
      pxCircle(rctx, cx, cy, 22 + doneSteps * 6, rCol, 2);
      pxLine(rctx, cx - 34, cy, cx + 34, cy, rCol, 1);
      pxLine(rctx, cx, cy - 34, cx, cy + 34, rCol, 1);
      if (activeStep) {
        const until = Math.max(0, activeStep.beat - run.visualBeat);
        if (until <= 3.0) {
          const ringR = Math.round(14 + (until / 3.0) * 38);
          pxCircle(rctx, cx, cy, ringR + 2, '#05070a', 2);
          pxCircle(rctx, cx, cy, ringR, '#fefce8', 2);
        }
      }
    }
  }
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

  const pf = computePlayfieldRect(cssW, cssH, dpr);
  const rw = 224;
  const rh = Math.max(300, Math.round((rw * pf.h) / Math.max(1, pf.w)));
  const rctx = ensureRetroBuffer(rw, rh);

  const beat = run.visualBeat;
  const beatFrac = beat - Math.floor(beat);
  const beatPulse = Math.pow(Math.max(0, 1 - beatFrac * 2.8), 2);
  const stage = getCurrentStage(run);
  const blazing = run.feverBeatsLeft > 0 || run.combo >= 20;

  updateFeast(run, rw, rh);

  const shakeFrac = feast.shakeDur > 0 ? feast.shakeTimer / feast.shakeDur : 0;
  const shakeMag = feast.shakeAmp * shakeFrac;
  const shakeX = shakeMag > 0.2 ? Math.round((jRand() * 2 - 1) * shakeMag) : 0;
  const shakeY = shakeMag > 0.2 ? Math.round((jRand() * 2 - 1) * shakeMag) : 0;

  if (rctx) {
    rctx.save();
    rctx.fillStyle = '#120f0d';
    rctx.fillRect(0, 0, rw, rh);
    // Screen shake moves the scenery, warband and effects only. Everything the player
    // times against (beat grid, strike line, notes) is drawn unshaken: see `steady()`.
    rctx.translate(shakeX, shakeY);
    const steady = (draw: () => void): void => {
      rctx.translate(-shakeX, -shakeY);
      draw();
      rctx.translate(shakeX, shakeY);
    };

    const wallW = 10;
    const strikeY = Math.round(STRIKE_LINE_Y * rh);
    const spawnY = Math.round(SPAWN_Y * rh);
    const leftX = Math.round(laneToX('left') * rw);
    const rightX = Math.round(laneToX('right') * rw);
    const pixelsPerBeat = (strikeY - spawnY) / APPROACH_BEATS;

    // 1. 224x224 Seamless Scrolling Vertical Biome Road (8px horizontal edge bleed for shake)
    const biomeImg = art.rhythm.biomes[run.stageIndex] ?? art.rhythm.biomes[0];
    const scrollPxTotal = Math.floor(run.scrollDist * pixelsPerBeat);
    if (biomeImg) {
      const th = biomeImg.height;
      const bw = biomeImg.width;
      const offY = ((scrollPxTotal % th) + th) % th;
      for (let ty = -th; ty < rh + th; ty += th) {
        rctx.drawImage(biomeImg, 0, ty + offY);
        rctx.drawImage(biomeImg, 0, 0, 8, th, -8, ty + offY, 8, th);
        rctx.drawImage(biomeImg, Math.max(0, bw - 8), 0, 8, th, rw, ty + offY, 8, th);
      }
      rctx.fillStyle =
        run.feverBeatsLeft > 0
          ? 'rgba(48, 16, 4, 0.22)'
          : run.stageIndex === 0
            ? 'rgba(14, 9, 6, 0.24)'
            : run.stageIndex === 1
              ? 'rgba(8, 12, 18, 0.26)'
              : 'rgba(10, 18, 10, 0.24)';
      rctx.fillRect(-8, -8, rw + 16, rh + 16);
    }

    // 1a. Persistent Scrolling Battle Scorch Craters left behind by every kill!
    for (const sc of feast.scorches) {
      const sy = Math.round(noteBeatToY(sc.beat, run.visualBeat) * rh);
      if (sy < spawnY || sy > rh - 10) continue;
      pxFilledDisc(rctx, sc.x, sy, sc.radius, Math.round(sc.radius * 0.55), 'rgba(7, 8, 10, 0.62)');
      pxFilledDisc(
        rctx,
        sc.x,
        sy,
        Math.max(2, sc.radius - 4),
        Math.max(1, Math.round(sc.radius * 0.3)),
        'rgba(180, 68, 14, 0.35)',
      );
    }

    // 1b. Dynamic Additive Pixel Hit-Light Pools illuminating the road!
    for (const lt of feast.lights) {
      const frac = Math.min(1, lt.age / Math.max(0.01, lt.life));
      const r = lt.maxR * (0.45 + frac * 0.65);
      rctx.save();
      rctx.globalAlpha = Math.max(0, 1 - frac);
      pxFilledDisc(rctx, lt.x, lt.y, r, Math.round(r * 0.6), lt.color);
      rctx.restore();
    }

    // 1c. Scrolling Shoulder Props locked 1:1 to highway speed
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

    // 1d. Musical Measure & Beat Grid Lines scrolling at EXACT Note Highway speed!
    steady(() => {
      const firstBeatLine = Math.floor(run.visualBeat);
      for (let b = firstBeatLine; b <= firstBeatLine + Math.ceil(APPROACH_BEATS) + 1; b++) {
        const ly = Math.round(noteBeatToY(b, run.visualBeat) * rh);
        if (ly < spawnY || ly > strikeY + 10) continue;
        const isBar = ((b % 4) + 4) % 4 === 0;
        rctx.fillStyle = isBar
          ? blazing
            ? 'rgba(254, 240, 138, 0.5)'
            : 'rgba(250, 204, 21, 0.38)'
          : 'rgba(255, 255, 255, 0.12)';
        rctx.fillRect(wallW + 6, ly, rw - wallW * 2 - 12, isBar ? 2 : 1);
      }
    });

    // 1e. Subtle Trench Edge Chiaroscuro Vignette (gives Frazetta spotlight focus to center lanes!)
    rctx.fillStyle = 'rgba(4, 6, 10, 0.36)';
    rctx.fillRect(0, spawnY, 9, rh - spawnY);
    rctx.fillRect(rw - 9, spawnY, 9, rh - spawnY);
    rctx.fillStyle = 'rgba(4, 6, 10, 0.18)';
    rctx.fillRect(9, spawnY, 6, rh - spawnY);
    rctx.fillRect(rw - 15, spawnY, 6, rh - spawnY);

    // 2. Animated Apocalyptic Sky + Fortified Bastion Horizon + Flickering Torchlight Halos!
    const horizonY = Math.round(rh * 0.125);
    drawApocalypticSky(rctx, rw, horizonY + 8, run);
    const horizonImg = art.rhythm.horizons[run.stageIndex] ?? art.rhythm.horizons[0];
    const gateClipY = horizonImg ? horizonY + horizonImg.height : spawnY;
    if (horizonImg) {
      const hw = horizonImg.width;
      const hh = horizonImg.height;
      rctx.drawImage(horizonImg, 0, horizonY);
      rctx.drawImage(horizonImg, 0, 0, 8, hh, -8, horizonY, 8, hh);
      rctx.drawImage(horizonImg, Math.max(0, hw - 8), 0, 8, hh, rw, horizonY, 8, hh);
      rctx.fillStyle = 'rgba(4, 6, 9, 0.65)';
      rctx.fillRect(-8, horizonY + hh, rw + 16, 3);
      // Flickering dynamic pixel torchlight halos along bastion wall!
      const flicker = Math.sin(run.stageTime * 19) * 2 + Math.cos(run.stageTime * 31);
      const torchCol =
        run.stageIndex === 2
          ? 'rgba(132, 204, 22, 0.24)'
          : run.stageIndex === 1
            ? 'rgba(249, 115, 22, 0.26)'
            : 'rgba(251, 146, 60, 0.24)';
      for (const tx of [22, 78, 146, 202]) {
        pxFilledDisc(rctx, tx, horizonY + 26, 13 + flicker, 11 + flicker * 0.6, torchCol);
      }
      // Crisp pixel-art Bastion / Boss HP bar mounted directly beneath the fortress battlements!
      const barW = 128;
      const barX = Math.round((rw - barW) / 2);
      const barY = horizonY + hh - 6;
      const hpFrac = Math.max(0, Math.min(1, run.bossHp / Math.max(1, run.bossMaxHp)));
      rctx.fillStyle = '#05070a';
      rctx.fillRect(barX - 2, barY - 1, barW + 4, 8);
      rctx.fillStyle = '#1e293b';
      rctx.fillRect(barX, barY + 1, barW, 4);
      if (run.bossHp <= 0) {
        rctx.fillStyle = beatPulse > 0.35 ? '#fef08a' : '#facc15';
        rctx.fillRect(barX, barY + 1, barW, 4);
      } else {
        const fillW = Math.max(2, Math.round(barW * hpFrac));
        rctx.fillStyle = run.bossHitFlash > 0 ? '#fef9c3' : stage.hasBoss ? '#84cc16' : '#dc2626';
        rctx.fillRect(barX, barY + 1, fillW, 4);
        rctx.fillStyle = run.bossHitFlash > 0 ? '#ffffff' : stage.hasBoss ? '#bef264' : '#f87171';
        rctx.fillRect(barX, barY + 1, fillW, 1);
      }
    }

    // Towering Plague Sovereign Boss looming above the highway in Stage 3!
    const rArt = art.rhythm;
    if (stage.hasBoss) {
      const bossY = Math.round(rh * 0.34);
      const bFrame = run.bossStaggerTimer > 0 ? 2 : beatPulse > 0.55 ? 1 : 0;
      const bob = Math.round(Math.sin(run.stageTime * 4) * 1.5);
      pxFilledDisc(
        rctx,
        rw * 0.5,
        bossY - 40,
        44 + Math.round(beatPulse * 6),
        28,
        run.bossStaggerTimer > 0 ? 'rgba(250, 204, 21, 0.28)' : 'rgba(132, 204, 22, 0.18)',
      );
      pxShadow(rctx, rw * 0.5, bossY - 2, 34, 8);
      drawStripFrame(rctx, rArt.rivalBoss, 3, bFrame, rw * 0.5, bossY + bob, run.bossHitFlash > 0);
    }

    // 3–4: the strike line, receptors and notes are timing references: never shaken.
    rctx.translate(-shakeX, -shakeY);

    // 3. GLOWING IRON STRIKE LINE & LEFT / RIGHT TARGET RECEPTOR PLATES!
    rctx.fillStyle = '#05070a';
    rctx.fillRect(wallW + 2, strikeY - 4, rw - wallW * 2 - 4, 8);
    rctx.fillStyle = blazing ? '#f97316' : beatPulse > 0.45 ? '#fef08a' : '#ca8a04';
    rctx.fillRect(wallW + 4, strikeY - 2, rw - wallW * 2 - 8, 4);
    if (blazing) {
      rctx.fillStyle = '#fefce8';
      rctx.fillRect(wallW + 6, strikeY - 1, rw - wallW * 2 - 12, 2);
    }

    for (const [rx, flash, held] of [
      [leftX, run.leftFlash, run.leftHeld],
      [rightX, run.rightFlash, run.rightHeld],
    ] as const) {
      const lit = flash > 0.1 || held;
      const rRad = lit ? 18 : 15;
      if (lit) {
        pxFilledDisc(rctx, rx, strikeY, 24, 15, 'rgba(254, 240, 138, 0.32)');
      }
      pxCircle(rctx, rx, strikeY, rRad + 2, '#05070a', 2);
      pxCircle(rctx, rx, strikeY, rRad, lit ? '#ffffff' : '#facc15', lit ? 3 : 2);
    }

    // Cyan Parry Deflector Shield Arc right across the Strike Line on Parry flick/press!
    if (run.parryFlash > 0.12) {
      const pAlpha = Math.min(0.85, run.parryFlash);
      rctx.save();
      rctx.globalAlpha = pAlpha;
      pxLine(rctx, leftX - 18, strikeY - 12, rightX + 18, strikeY - 12, '#0284c7', 5);
      pxLine(rctx, leftX - 14, strikeY - 13, rightX + 14, strikeY - 13, '#e0f2fe', 2);
      rctx.restore();
    }

    // 4. SCROLLING BATTLEFIELD NOTES (clipped cleanly to bastion gate lip so enemies emerge from the fortress!)
    const visibleNotes = run.notes
      .filter(
        (n) =>
          (n.state === 'active' || n.state === 'holding') &&
          n.beat <= run.visualBeat + APPROACH_BEATS + 0.4 &&
          n.beat + n.duration >= run.visualBeat - 0.5,
      )
      .sort((a, b) => a.beat - b.beat);

    const clipTop = Math.max(0, gateClipY + shakeY);
    rctx.save();
    rctx.beginPath();
    rctx.rect(0, clipTop, rw, rh - clipTop);
    rctx.clip();
    for (const n of visibleNotes) {
      drawHighwayNote(rctx, n, rw, rh, run, art, beatPulse);
    }
    rctx.restore();

    // 4b. Playfield Rhythm QTEs (unshaken timing rings & prompts!)
    drawVisibleQtes(rctx, rw, rh, run, art, beatPulse, horizonY);

    rctx.translate(shakeX, shakeY);

    // 5. SPACE ORC WARBAND ANCHORED RIGHT BEHIND THE STRIKE LINE!
    const warbossX = Math.round(rw * (0.31 + run.armyLaneVisual * 0.38));
    const warbossY = strikeY + 34;
    const isChanting = run.chantBackTimer > 0;
    const isFiring = feast.muzzleFlashTimer > 0 || run.drumSwing > 0.65;
    const drumBounce = Math.round(run.drumSwing * 3);
    const marchStep = Math.floor(beat) % 2;

    // High-Combo / Fever Electric Lightning Arc crackling between Twin War-Drummers!
    const drummerY = strikeY + 52;
    const leftDrumX = Math.max(22, leftX - 24);
    const rightDrumX = Math.min(rw - 22, rightX + 24);
    if (blazing && beatPulse > 0.2) {
      pxLightning(
        rctx,
        leftDrumX + 12,
        drummerY - 16,
        rightDrumX - 12,
        drummerY - 16,
        run.feverBeatsLeft > 0 ? '#f97316' : '#0284c7',
        '#fefce8',
        6,
        6,
      );
    }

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

    if (hasBoon(run, 'gunner_stem') || run.rescuedCells >= 1) {
      const gx = rw - 26;
      const gy = strikeY + 46;
      pxShadow(rctx, gx, gy - 2, 13, 4);
      drawStripFrame(rctx, rArt.orcGunner, 2, isFiring ? 1 : 0, gx, gy);
    }

    const bossFrame = isChanting ? 3 : isFiring ? 2 : marchStep;
    const bossHop = isChanting ? Math.round(beatPulse * 4) : Math.round(beatPulse * 2);
    if (blazing) {
      pxFilledDisc(rctx, warbossX, warbossY - 16, 22, 14, 'rgba(249, 115, 22, 0.25)');
    }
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

    const leftDrumFrame = run.leftFlash > 0.2 ? (run.drumPerfectFlash > 0.1 ? 3 : 1) : 0;
    const rightDrumFrame = run.rightFlash > 0.2 ? (run.drumPerfectFlash > 0.1 ? 3 : 2) : 0;
    for (const [cx, dFrame, lit] of [
      [leftDrumX, leftDrumFrame, run.leftFlash > 0.15],
      [rightDrumX, rightDrumFrame, run.rightFlash > 0.15],
    ] as const) {
      pxShadow(rctx, cx, drummerY - 2, 14, 4);
      if (lit) {
        pxCircle(rctx, cx, drummerY - 12, 14 + drumBounce, '#fef08a', 2);
      }
      drawStripFrame(rctx, rArt.orcDrummer, 4, dFrame, cx, drummerY - (lit ? drumBounce : 0));
    }

    // 6. Sweeping Pixel Cleave Arcs, Spinning Debris, Sparks, Explosions & Fever Flames!
    for (const cl of feast.cleaves) drawCleaveArc(rctx, cl);

    for (const em of feast.embers) {
      rctx.fillStyle = em.color;
      rctx.fillRect(Math.round(em.x), Math.round(em.y), em.size, em.size);
    }
    for (const sp of feast.sparks) {
      if (sp.isDebris) {
        rctx.fillStyle = '#05070a';
        rctx.fillRect(Math.round(sp.x) - 1, Math.round(sp.y) - 1, sp.size + 2, sp.size + 2);
      }
      rctx.fillStyle = sp.color;
      rctx.fillRect(Math.round(sp.x), Math.round(sp.y), sp.size, sp.size);
    }

    // Side-wall roaring Fever fire trim when blazing (20x+ combo or WAAAGH! FEVER!)
    if (blazing) {
      for (let fy = spawnY + 10; fy < rh - 30; fy += 18) {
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
      const ey = Math.round(fx.y * rh);
      if (fx.kind === 'hit_burst') {
        drawVfxFrame(rctx, art.vfx.explosion, 4, 2, frac * 8, ex, ey, 48, 1 - frac * 0.18);
        drawVfxFrame(
          rctx,
          art.vfx.smoke,
          2,
          2,
          frac * 4,
          ex,
          ey - frac * 12,
          34,
          0.55 * (1 - frac),
        );
      } else if (fx.kind === 'parry_beam' && fx.x2 !== undefined && fx.y2 !== undefined) {
        const tx = Math.round(fx.x2 * rw);
        const ty = Math.round(fx.y2 * rh);
        pxLine(rctx, ex, ey, tx, ty, '#0284c7', 6);
        pxLine(rctx, ex, ey, tx, ty, '#e0f2fe', 2);
        drawVfxFrame(rctx, art.vfx.muzzleHit, 2, 2, 1, tx, ty, 38, 1 - frac);
      } else if (fx.kind === 'boss_tracer' && fx.x2 !== undefined && fx.y2 !== undefined) {
        const tx = Math.round(fx.x2 * rw);
        const ty = Math.round(fx.y2 * rh);
        pxLine(rctx, ex, ey, tx, ty, '#f97316', 3);
        pxLine(rctx, ex, ey, tx, ty, '#fef9c3', 1);
      } else if (fx.kind === 'both_shockwave') {
        pxLine(rctx, wallW + 4, strikeY, rw - wallW - 4, strikeY, '#f97316', 10);
        pxLine(rctx, wallW + 4, strikeY, rw - wallW - 4, strikeY, '#fef08a', 4);
        pxCircle(rctx, rw * 0.5, strikeY, 18 + frac * 72, '#fef08a', 2);
      } else if (fx.kind === 'mine_boom') {
        drawVfxFrame(rctx, art.vfx.explosion, 4, 2, frac * 8, ex, ey, 68, 1 - frac * 0.15);
      } else if (fx.kind === 'cell_freed') {
        drawVfxFrame(rctx, art.vfx.muzzleHit, 2, 2, 3, ex, ey, 60, 1 - frac);
      } else if (fx.kind === 'overdrive_drop') {
        drawVfxFrame(rctx, art.vfx.explosion, 4, 2, frac * 8, ex, ey, 108, 1 - frac * 0.18);
        if (frac < 0.25) {
          rctx.fillStyle = `rgba(254, 240, 138, ${(0.25 - frac) * 1.5})`;
          rctx.fillRect(0, 0, rw, rh);
        }
      } else if (fx.kind === 'finale_nuke') {
        drawVfxFrame(rctx, art.vfx.nuke, 4, 2, frac * 8, ex, ey, 148, 1 - frac * 0.12);
        if (frac < 0.3) {
          rctx.fillStyle = `rgba(255, 251, 235, ${(0.3 - frac) * 1.6})`;
          rctx.fillRect(0, 0, rw, rh);
        }
      } else if (fx.kind === 'chant_back') {
        pxCircle(rctx, rw * 0.5, strikeY, 18 + frac * 72, '#4ade80', 2);
      } else if (fx.kind === 'chain_arc' && fx.x2 !== undefined && fx.y2 !== undefined) {
        const tx = Math.round(fx.x2 * rw);
        const ty = Math.round(fx.y2 * rh);
        pxLightning(rctx, ex, ey, tx, ty, '#0284c7', '#fefce8', 6, 6);
      } else if (fx.kind === 'clash_burst') {
        drawVfxFrame(rctx, art.vfx.muzzleHit, 2, 2, 2, ex, ey, 44, 1 - frac);
      } else if (fx.kind === 'stealth_ambush') {
        pxCircle(rctx, rw * 0.5, strikeY, 20 + frac * 78, '#4ade80', 3);
        drawVfxFrame(rctx, art.vfx.explosion, 4, 2, frac * 8, ex, ey, 84, 1 - frac * 0.18);
      }
    }

    if (run.playerHitFlash > 0) {
      const a = Math.min(0.68, run.playerHitFlash * 2.8);
      steady(() => {
        pxFrameRect(rctx, 0, 0, rw, rh, `rgba(239, 68, 68, ${a.toFixed(2)})`, 4);
      });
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

  ctx.strokeStyle = blazing ? '#f97316' : '#39414b';
  ctx.lineWidth = 2;
  ctx.strokeRect(pf.x + 1, pf.y + 1, pf.w - 2, pf.h - 2);

  // ===========================================================================
  // PASS 2: Chunky TMNT / Metal Slug Arcade Pop-In Combo & Hit Callouts!
  // ===========================================================================
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Bold Arcade Pop-In Combo Counter OR Active QTE Prompt floating on the battlefield!
  const liveQte: LiveQte | null = run.phase === 'playing' ? getActiveQte(run) : null;
  if (liveQte) {
    const cx = Math.round(pf.x + pf.w * 0.5);
    const cy = Math.round(pf.y + pf.h * 0.34);
    let qTitle = liveQte.label;
    let qSub = '';
    let qCol = '#fef08a';
    if (liveQte.kind === 'mash') {
      qTitle = `MASH L↔R! ${liveQte.hits}/${liveQte.targetHits}`;
      qSub = 'SHATTER THE RAM!';
      qCol = '#f97316';
    } else if (liveQte.kind === 'chain') {
      const done = liveQte.nodes.filter((n) => n.hit).length;
      qTitle = `ZIGZAG CHAIN! ${done}/${liveQte.nodes.length}`;
      qSub = 'SWIPE NODES OR TAP L↔R!';
      qCol = '#38bdf8';
    } else if (liveQte.kind === 'stealth') {
      const silent = isInStealthSilence(run);
      qTitle = liveQte.spotted
        ? 'SPOTTED!!'
        : silent
          ? 'HANDS OFF · STAY HIDDEN!'
          : 'BEAT 4: SLAM CELL NOW!!';
      qSub = silent ? 'WAIT FOR THE SEARCHLIGHT TO PASS' : 'TAP ANY PAD FOR AMBUSH!';
      qCol = liveQte.spotted ? '#ef4444' : silent ? '#facc15' : '#4ade80';
    } else if (liveQte.kind === 'finale') {
      const step = liveQte.steps.find((s) => s.state === 'active');
      if (step) {
        qTitle = step.label;
        qSub =
          step.verb === 'parry'
            ? 'FLICK UP OR TAP ⬆ PARRY!'
            : step.verb === 'both'
              ? 'SLAM CENTER / BOTH!'
              : `TAP ${step.verb.toUpperCase()} ON THE RING!`;
        qCol = step.verb === 'parry' ? '#38bdf8' : '#fef08a';
      }
    }
    ctx.save();
    ctx.font = '900 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#05070a';
    ctx.fillText(qTitle, cx + 2, cy + 2);
    ctx.fillText(qTitle, cx - 2, cy);
    ctx.fillText(qTitle, cx + 2, cy);
    ctx.fillStyle = qCol;
    ctx.fillText(qTitle, cx, cy);
    if (qSub) {
      ctx.font = '900 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = '#05070a';
      ctx.fillText(qSub, cx + 2, cy + 20);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(qSub, cx, cy + 18);
    }
    ctx.restore();
  } else if (run.phase === 'playing' && run.combo >= 3) {
    const scale = 1 + feast.comboPop * 0.28;
    const cx = Math.round(pf.x + pf.w * 0.5);
    const cy = Math.round(pf.y + pf.h * 0.28);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.font = '900 26px ui-monospace, SFMono-Regular, Menlo, monospace';
    const label = `${run.combo}×`;
    ctx.fillStyle = '#05070a';
    ctx.fillText(label, 3, 3);
    ctx.fillText(label, -2, 0);
    ctx.fillText(label, 2, 0);
    ctx.fillText(label, 0, -2);
    ctx.fillStyle = run.feverBeatsLeft > 0 ? '#f97316' : run.combo >= 20 ? '#fef08a' : '#facc15';
    ctx.fillText(label, 0, 0);
    if (run.combo >= 10 || run.feverBeatsLeft > 0) {
      ctx.font = '900 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      const sub =
        run.feverBeatsLeft > 0 ? 'WAAAGH! FEVER!!' : run.combo >= 20 ? 'UNSTOPPABLE!!' : 'COMBO!!';
      ctx.fillStyle = '#05070a';
      ctx.fillText(sub, 2, 18);
      ctx.fillStyle = '#fef9c3';
      ctx.fillText(sub, 0, 16);
    }
    ctx.restore();
  }

  for (const j of run.judges) {
    const frac = Math.min(1, j.age / Math.max(0.01, j.life));
    const pop = frac < 0.16 ? 1 + (1 - frac / 0.16) * 0.3 : 1;
    const jx = Math.round(pf.x + j.x * pf.w);
    const jy = Math.round(pf.y + j.y * pf.h - frac * 30);
    ctx.save();
    ctx.translate(jx, jy);
    ctx.scale(pop, pop);
    ctx.globalAlpha = frac > 0.7 ? Math.max(0, (1 - frac) / 0.3) : 1;
    ctx.font = '900 16px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#05070a';
    ctx.fillText(j.text, 2, 2);
    ctx.fillText(j.text, -1, 0);
    ctx.fillText(j.text, 1, 0);
    ctx.fillText(j.text, 0, -1);
    ctx.fillStyle = j.color;
    ctx.fillText(j.text, 0, 0);
    ctx.restore();
  }
  ctx.restore();
  ctx.restore();
}
