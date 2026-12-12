/**
 * 100% Consistent Retro Pixel-Art Renderer for Space Orc Rhythm Commander.
 *
 * Strict pixel discipline:
 * - Every Space Orc & Rival sprite is drawn at exact `tileSize: 22` (1:1 native art pixels,
 *   zero resampling / zero mixels, razor-sharp 1px dark silhouette outlines).
 * - Terrain textures blit at 1:1 native pixels with integer scroll offsets.
 * - ALL battlefield QTE telegraphs, parry bolts, reticles, lightning chains, searchlight cones,
 *   danger hazard stripes, and shockwaves are rasterized INSIDE the low-res retro pixel buffer
 *   using integer Bresenham lines, midpoint pixel circles, and Bayer/checkerboard dithers.
 * - Also exports `renderPixelBeatHighway()` for the crisp retro converging beat bar above the pads.
 */
import type { PaintedArtBank } from '../render/art_bank';
import { drawSprite } from '../render/sprites';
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

/** Crisp pixel-stepped horizontal ellipse shadow under units. */
function pxShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): void {
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  ctx.fillStyle = 'rgba(4, 6, 9, 0.55)';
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
  // Integer retro scale: ~190-220 low-res pixels wide (2x on 375px phone, 2x-3x on desktop!)
  const pixelScale = Math.max(2, Math.round(pf.w / 205));
  const rw = Math.max(176, Math.ceil(pf.w / pixelScale));
  const rh = Math.max(280, Math.ceil(pf.h / pixelScale));
  const rctx = ensureRetroBuffer(rw, rh);

  const beat = run.visualBeat;
  const beatFrac = beat - Math.floor(beat);
  const beatPulse = Math.pow(Math.max(0, 1 - beatFrac * 2.6), 2);
  // Bar lines (beat 1) pulse the whole field; other beats pulse it gently.
  const barPulse = ((Math.floor(beat) % 4) + 4) % 4 === 0 ? beatPulse : beatPulse * 0.35;
  const phrase = getActiveStitchedPhrase(run);
  const calloutLabels: PixelCalloutLabel[] = [];

  const visibleQtes = run.qtes.filter(
    (q) =>
      !q.resolved &&
      run.visualBeat >= q.telegraphBeat - 0.25 &&
      run.visualBeat <= q.resolveBeat + 0.4,
  );

  // ===========================================================================
  // PASS 1: 100% Retro Pixel-Art World + Pixel VFX + Pixel QTE Telegraphs
  // ===========================================================================
  if (rctx) {
    // 1. 1:1 Native Retro Terrain Scrolling Upward
    rctx.fillStyle = run.stageIndex === 2 ? '#161419' : '#181a18';
    rctx.fillRect(0, 0, rw, rh);

    const tile = 22;
    const terrainImg =
      run.stageIndex === 0
        ? art.terrainAsh
        : run.stageIndex === 1
          ? art.terrainSteel
          : art.terrainAsh;
    const scrollPx = Math.floor((run.scrollDist * tile) % tile);
    if (terrainImg) {
      // Blit 1:1 native pixels (zero sub-pixel downsampling!)
      const tw = Math.max(32, terrainImg.width);
      const th = Math.max(32, terrainImg.height);
      const offY = Math.floor((run.scrollDist * tile) % th);
      for (let ty = -th; ty < rh + th; ty += th) {
        for (let tx = 0; tx < rw; tx += tw) {
          rctx.drawImage(terrainImg, tx, ty + offY);
        }
      }
      // Subtle biome palette wash per stage
      rctx.fillStyle =
        run.stageIndex === 0
          ? 'rgba(30, 16, 10, 0.36)'
          : run.stageIndex === 1
            ? 'rgba(12, 20, 32, 0.38)'
            : 'rgba(20, 32, 14, 0.44)';
      rctx.fillRect(0, 0, rw, rh);
    } else {
      rctx.fillStyle = '#252930';
      for (let y = -tile + scrollPx; y < rh; y += tile) {
        rctx.fillRect(0, y, rw, 1);
      }
    }

    // 2. Riveted Pixel-Art Iron Track Flanks & Center Rail
    const wallW = 10;
    const midX = Math.round(rw / 2);

    // Flank walls with 1px light bevel & rivets scrolling with track
    rctx.fillStyle = '#12151a';
    rctx.fillRect(0, 0, wallW, rh);
    rctx.fillRect(rw - wallW, 0, wallW, rh);
    rctx.fillStyle = '#272e38';
    rctx.fillRect(1, 0, wallW - 3, rh);
    rctx.fillRect(rw - wallW + 2, 0, wallW - 3, rh);
    rctx.fillStyle = '#5a6573';
    rctx.fillRect(wallW - 2, 0, 1, rh);
    rctx.fillRect(rw - wallW + 1, 0, 1, rh);
    rctx.fillStyle = '#07090c';
    rctx.fillRect(wallW - 1, 0, 1, rh);
    rctx.fillRect(rw - wallW, 0, 1, rh);

    // Scrolling iron rivets along flank walls
    for (let y = -tile + scrollPx; y < rh; y += 16) {
      rctx.fillStyle = '#6c7888';
      rctx.fillRect(4, y, 2, 2);
      rctx.fillRect(rw - 6, y, 2, 2);
      rctx.fillStyle = '#0d1015';
      rctx.fillRect(4, y + 2, 2, 1);
      rctx.fillRect(rw - 6, y + 2, 2, 1);
    }

    // Center dashed industrial iron divider
    for (let y = -tile + scrollPx; y < rh; y += tile) {
      rctx.fillStyle = '#0b0e12';
      rctx.fillRect(midX - 2, y, 4, 12);
      rctx.fillStyle = '#736544';
      rctx.fillRect(midX - 1, y + 1, 2, 10);
    }

    // Active track subtle warm highlight
    const activeTrackX = run.armyLane === 'left' ? wallW : midX + 2;
    const trackW = midX - wallW - 2;
    rctx.fillStyle = `rgba(250, 204, 21, ${0.03 + barPulse * 0.09})`;
    rctx.fillRect(activeTrackX, 0, trackW, rh);

    // Scrolling pixel beat-pulse ground markers
    const barSpacing = 36;
    const beatScroll = Math.floor((beat * barSpacing) % barSpacing);
    rctx.fillStyle = beatPulse > 0.45 ? 'rgba(250, 204, 21, 0.34)' : 'rgba(180, 145, 78, 0.14)';
    for (let y = beatScroll; y < rh; y += barSpacing) {
      rctx.fillRect(wallW + 2, y, rw - wallW * 2 - 4, 1);
    }

    // 2b. Top Fortified Enemy Parapet & Bastion Horizon (keeps top band rich with retro pixel grit!)
    const wallTop = Math.round(rh * 0.12);
    const wallH = Math.max(22, Math.round(rh * 0.075));
    rctx.fillStyle =
      run.stageIndex === 2 ? '#231926' : run.stageIndex === 1 ? '#1a222d' : '#241b16';
    rctx.fillRect(wallW, wallTop, rw - wallW * 2, wallH);
    rctx.fillStyle = '#07090c';
    rctx.fillRect(wallW, wallTop + wallH, rw - wallW * 2, 2);
    rctx.fillStyle = '#475569';
    rctx.fillRect(wallW, wallTop + wallH - 2, rw - wallW * 2, 2);
    for (let cx = wallW + 6; cx < rw - wallW - 10; cx += 18) {
      rctx.fillStyle = '#334155';
      rctx.fillRect(cx, wallTop + 3, 12, wallH - 7);
      rctx.fillStyle = '#07090c';
      rctx.fillRect(cx + 2, wallTop + 6, 8, 4);
      rctx.fillStyle = run.stageIndex === 2 ? '#88ff3c' : beatPulse > 0.5 ? '#facc15' : '#f97316';
      rctx.fillRect(cx + 3, wallTop + 7, 6, 2);
    }

    // 3. Top-of-lane Enemies / Boss (STRICT 1:1 `tileSize: 22` — zero mixels!)
    const bank = art.hdSprites;
    const encounterKind = phrase?.phrase.encounterKind ?? 'march';
    const enemyY = Math.round(rh * 0.28);

    if (bank) {
      if (run.stageIndex === 2 || encounterKind === 'boss') {
        const bossAnim =
          run.finaleActive || run.bossHp < run.bossMaxHp * 0.35
            ? 'vulnerable'
            : beatPulse > 0.55
              ? 'attack'
              : 'idle';
        pxShadow(rctx, rw * 0.5, rh * 0.35, 28, 8);
        drawSprite(rctx, bank, {
          id: 'rival_boss',
          anim: bossAnim,
          elapsedSeconds: run.stageTime,
          x: Math.round(rw * 0.5),
          y: Math.round(rh * 0.35),
          tileSize: 22,
        });
        pxShadow(rctx, rw * 0.25, rh * 0.41, 10, 4);
        pxShadow(rctx, rw * 0.75, rh * 0.41, 10, 4);
        drawSprite(rctx, bank, {
          id: 'rival_trooper',
          anim: beatPulse > 0.6 ? 'attack' : 'idle',
          elapsedSeconds: run.stageTime,
          x: Math.round(rw * 0.25),
          y: Math.round(rh * 0.41),
          tileSize: 22,
        });
        drawSprite(rctx, bank, {
          id: 'rival_trooper',
          anim: beatPulse > 0.6 ? 'attack' : 'idle',
          elapsedSeconds: run.stageTime + 0.3,
          x: Math.round(rw * 0.75),
          y: Math.round(rh * 0.41),
          tileSize: 22,
        });
      } else if (encounterKind === 'cell') {
        const cellFreed = run.qtes.some(
          (q) => q.spec.rescuesCell && q.resolved && q.result !== 'miss',
        );
        pxShadow(rctx, rw * 0.5, rh * 0.34, 18, 6);
        drawSprite(rctx, bank, {
          id: 'orc_cell',
          anim: cellFreed ? 'open' : 'locked',
          elapsedSeconds: run.stageTime,
          x: Math.round(rw * 0.5),
          y: Math.round(rh * 0.34),
          tileSize: 22,
        });
        pxShadow(rctx, rw * 0.24, rh * 0.3, 12, 4);
        pxShadow(rctx, rw * 0.76, rh * 0.3, 12, 4);
        drawSprite(rctx, bank, {
          id: 'rival_searchlight',
          anim: 'sweep',
          elapsedSeconds: run.stageTime,
          x: Math.round(rw * 0.24),
          y: Math.round(rh * 0.3),
          tileSize: 22,
        });
        drawSprite(rctx, bank, {
          id: 'rival_searchlight',
          anim: 'sweep',
          elapsedSeconds: run.stageTime + 0.5,
          x: Math.round(rw * 0.76),
          y: Math.round(rh * 0.3),
          tileSize: 22,
        });
      } else if (encounterKind === 'bunker' || encounterKind === 'volley') {
        pxShadow(rctx, rw * 0.31, enemyY + 2, 20, 7);
        pxShadow(rctx, rw * 0.69, enemyY + 2, 20, 7);
        drawSprite(rctx, bank, {
          id: 'rival_bunker',
          anim: beatPulse > 0.55 ? 'attack' : 'idle',
          elapsedSeconds: run.stageTime,
          x: Math.round(rw * 0.31),
          y: enemyY,
          tileSize: 22,
        });
        drawSprite(rctx, bank, {
          id: 'rival_bunker',
          anim: beatPulse > 0.55 ? 'attack' : 'idle',
          elapsedSeconds: run.stageTime + 0.25,
          x: Math.round(rw * 0.69),
          y: enemyY,
          tileSize: 22,
        });
      } else {
        const positions = [0.26, 0.42, 0.58, 0.74];
        positions.forEach((px, idx) => {
          const ty = Math.round(rh * (0.31 + (idx % 2) * 0.05));
          pxShadow(rctx, rw * px, ty + 1, 10, 4);
          drawSprite(rctx, bank, {
            id: 'rival_trooper',
            anim: (Math.floor(beat) + idx) % 2 === 0 ? 'attack' : 'idle',
            elapsedSeconds: run.stageTime + idx * 0.2,
            x: Math.round(rw * px),
            y: ty,
            tileSize: 22,
          });
        });
      }

      // 4. Space Orc Warband Formation (STRICT 1:1 `tileSize: 22`, positioned cleanly clear of deck!)
      const laneCenterX = Math.round(rw * (0.31 + run.armyLaneVisual * 0.38));
      const warbandY = Math.round(rh * 0.61);
      const isChanting = run.chantBackTimer > 0;
      const drumBounce = Math.round(run.drumSwing * 3);

      // Pixel Heat ring beneath warband
      if (run.heat >= 30) {
        const ringColor =
          run.heat >= getOverdriveThreshold(run)
            ? beatPulse > 0.4
              ? '#fde047'
              : '#f97316'
            : '#d97706';
        pxCircle(rctx, laneCenterX, warbandY + 4, 28, ringColor, 1);
      }

      // Pixel Guard shield arc while GUARD held
      if (run.guardHeld) {
        pxCircle(rctx, laneCenterX, warbandY - 4, 26, '#38bdf8', 2);
      }

      // Flanking Orc Raiders + Rescued Cell Orcs
      const raiderCount = Math.min(4, 2 + run.rescuedCells);
      for (let i = 0; i < raiderCount; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const row = Math.floor(i / 2);
        const rx = laneCenterX + side * (24 + row * 12);
        const ry = warbandY - 8 + row * 13;
        pxShadow(rctx, rx, ry + 1, 9, 3);
        drawSprite(rctx, bank, {
          id: 'orc_raider',
          anim: isChanting ? 'chant' : run.drumSwing > 0.75 ? 'attack' : 'walk',
          elapsedSeconds: run.stageTime + i * 0.17,
          x: rx,
          y: ry - (isChanting ? Math.round(beatPulse * 3) : 0),
          tileSize: 22,
        });
      }

      if (hasBoon(run, 'gunner_stem') || run.rescuedCells >= 2) {
        pxShadow(rctx, laneCenterX + 30, warbandY + 12, 11, 4);
        drawSprite(rctx, bank, {
          id: 'orc_gunner',
          anim: run.drumSwing > 0.65 ? 'attack' : 'walk',
          elapsedSeconds: run.stageTime,
          x: laneCenterX + 30,
          y: warbandY + 12,
          tileSize: 22,
        });
      }

      // Commander Warboss spearhead
      pxShadow(rctx, laneCenterX, warbandY - 3, 15, 5);
      drawSprite(rctx, bank, {
        id: 'orc_boss',
        anim: isChanting ? 'chant' : run.drumSwing > 0.78 ? 'attack' : 'walk',
        elapsedSeconds: run.stageTime,
        x: laneCenterX,
        y: warbandY - 5 - Math.round(beatPulse * 2),
        tileSize: 22,
      });

      // Twin Orc War-Drummers visibly smashing war-drums on every beat (exact 1:1 `tileSize: 22`!)
      const drummerFrameTime =
        run.drumPerfectFlash > 0.25
          ? 3 / 12
          : run.drumSwing > 0.35
            ? (Math.floor(beat) % 2 === 0 ? 1 : 2) / 12
            : 0;
      const drummerPositions = [laneCenterX - 24, laneCenterX + 24];
      for (const dx of drummerPositions) {
        pxShadow(rctx, dx, warbandY + 20, 12, 4);
        if (run.drumPerfectFlash > 0.1 || run.drumSwing > 0.5) {
          pxCircle(
            rctx,
            dx,
            warbandY + 14,
            10 + drumBounce,
            run.drumPerfectFlash > 0.1 ? '#facc15' : '#f97316',
            1,
          );
        }
        drawSprite(rctx, bank, {
          id: 'orc_drummer',
          anim: 'beat',
          elapsedSeconds: drummerFrameTime,
          x: dx,
          y: warbandY + 20 - drumBounce,
          tileSize: 22,
        });
      }
    } else {
      // Instant crisp retro pixel placeholders while the 14 Rhythm PNGs stream in (~150ms)
      const laneCenterX = Math.round(rw * (0.31 + run.armyLaneVisual * 0.38));
      const warbandY = Math.round(rh * 0.61);
      rctx.fillStyle = '#525b49';
      rctx.fillRect(Math.round(rw * 0.24), enemyY - 14, 24, 20);
      rctx.fillRect(Math.round(rw * 0.62), enemyY - 14, 24, 20);
      rctx.fillStyle = '#4c8a36';
      rctx.fillRect(laneCenterX - 10, warbandY - 14, 20, 18);
      rctx.fillStyle = '#b82e24';
      rctx.fillRect(laneCenterX - 28, warbandY + 8, 14, 14);
      rctx.fillRect(laneCenterX + 14, warbandY + 8, 14, 14);
    }

    // 5. Pixel Spotlight Dim + ALL QTE Telegraphs Inside Retro Buffer!
    const hasPlayfieldSpotlight = visibleQtes.some((q) => q.spec.kind !== 'parry');
    if (hasPlayfieldSpotlight && (run.phase === 'playing' || run.phase === 'sudden_death')) {
      rctx.fillStyle = 'rgba(4, 7, 12, 0.28)';
      rctx.fillRect(0, 0, rw, rh);
    }

    for (const q of visibleQtes) {
      drawPixelQte(rctx, rw, rh, wallW, run, q, calloutLabels);
    }

    // 6. ALL Combat Effects Rendered in Pixel Space (zero smooth HD vectors!)
    for (const fx of run.effects) {
      const frac = Math.min(1, fx.age / Math.max(0.01, fx.duration));
      const ex = Math.round(fx.x * rw);
      const ey = Math.round(fx.y * rh);
      if (fx.kind === 'overdrive_drop') {
        drawVfxFrame(rctx, art.vfx.explosion, 4, 2, frac * 8, ex, ey, 72, 1 - frac * 0.25);
      } else if (fx.kind === 'finale_nuke') {
        drawVfxFrame(rctx, art.vfx.nuke, 4, 2, frac * 8, ex, ey, 118, 1 - frac * 0.18);
      } else if (fx.kind === 'drum_boom') {
        pxCircle(rctx, ex, ey, 8 + frac * 22, frac < 0.5 ? '#fde047' : '#f97316', 1);
      } else if (fx.kind === 'guard_clang') {
        pxCircle(rctx, ex, ey, 10 + frac * 24, '#38bdf8', 2);
      } else if (fx.kind === 'chant_back') {
        pxCircle(rctx, rw * 0.5, rh * 0.61, 16 + frac * 54, '#4ade80', 2);
      } else if (fx.kind === 'cell_freed') {
        drawVfxFrame(rctx, art.vfx.muzzleHit, 2, 2, 3, ex, ey, 48, 1 - frac);
      } else if (fx.kind === 'snipe_beam' && fx.x2 !== undefined && fx.y2 !== undefined) {
        const tx = Math.round(fx.x2 * rw);
        const ty = Math.round(fx.y2 * rh);
        pxLine(rctx, ex, ey, tx, ty, '#f97316', 3);
        pxLine(rctx, ex, ey, tx, ty, '#fef08a', 1);
        drawVfxFrame(rctx, art.vfx.muzzleHit, 2, 2, 2, tx, ty, 28, 1 - frac);
      } else if (fx.kind === 'chain_arc' && fx.points && fx.points.length >= 2) {
        for (let i = 0; i < fx.points.length - 1; i++) {
          const a = fx.points[i];
          const b = fx.points[i + 1];
          if (!a || !b) continue;
          pxLine(rctx, a.x * rw, a.y * rh, b.x * rw, b.y * rh, '#0284c7', 3);
          pxLine(rctx, a.x * rw, a.y * rh, b.x * rw, b.y * rh, '#bae6fd', 1);
        }
      } else if (fx.kind === 'lane_blast' && fx.safeLane) {
        const dangerX = fx.safeLane === 'left' ? midX : wallW;
        const dangerW = midX - wallW;
        pxHazardRect(
          rctx,
          dangerX,
          0,
          dangerW,
          rh,
          frac < 0.5 ? 'rgba(239, 68, 68, 0.72)' : 'rgba(249, 115, 22, 0.35)',
          4,
        );
      }
    }

    // Calibration metronome pixel ring when calibrating
    if (run.phase === 'calibrating' && calibrationBeat !== null) {
      const cFrac = calibrationBeat - Math.floor(calibrationBeat);
      const pulse = Math.pow(Math.max(0, 1 - cFrac * 2.5), 2);
      const cx = Math.round(rw * 0.5);
      const cy = Math.round(rh * 0.42);
      pxCircle(rctx, cx, cy, 18 + (1 - cFrac) * 26, '#facc15', 2);
      pxCircle(rctx, cx, cy, 12 + pulse * 6, '#fef08a', 2);
    }

    // Blit crisp integer-upscaled pixel buffer into the portrait playfield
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
    const laneX = Math.round(rw * (0.31 + run.armyLaneVisual * 0.38));
    const targetY = Math.round(rh * 0.59);
    const srcX = Math.round(rw * 0.5);
    const srcY = Math.round(rh * 0.32);
    const t = Math.max(0, Math.min(1, progress));
    const boltX = Math.round(srcX + (laneX - srcX) * t);
    const boltY = Math.round(srcY + (targetY - srcY) * t);

    // Pixelated incoming projectile streak + square plasma bolt
    pxLine(rctx, srcX, srcY, boltX, boltY, urgent ? '#38bdf8' : '#ef4444', 2);
    rctx.fillStyle = '#05070a';
    rctx.fillRect(boltX - 4, boltY - 4, 8, 8);
    rctx.fillStyle = urgent ? '#e0f2fe' : '#fca5a5';
    rctx.fillRect(boltX - 3, boltY - 3, 6, 6);

    // Contracting stepped cyan pixel shield ring around Warboss
    const ringR = 14 + Math.round(Math.max(0, 1 - t) * 24);
    pxCircle(rctx, laneX, targetY, ringR + 1, '#05070a', 1);
    pxCircle(rctx, laneX, targetY, ringR, urgent ? '#7dd3fc' : '#38bdf8', urgent ? 2 : 1);

    labels.push({
      text: urgent ? 'PARRY! [GUARD]' : q.spec.label,
      nx: laneX / rw,
      ny: (targetY - 22) / rh,
      color: urgent ? '#7dd3fc' : '#fecaca',
      bg: '#0c1b2a',
    });
  } else if (q.spec.kind === 'snipe' || q.spec.kind === 'finale_step') {
    const pt = q.spec.points[0] ?? { x: 0.5, y: 0.32 };
    const cx = Math.round(pt.x * rw);
    const cy = Math.round(pt.y * rh);
    const isFinale = q.spec.kind === 'finale_step';
    const targetR = isFinale ? 16 : 13;
    const approachR = targetR + Math.round(Math.max(0, 1 - progress) * 28);
    const ringCol = urgent ? '#fef08a' : isFinale ? '#f97316' : '#facc15';

    // Stepped pixel approach ring + pixel crosshairs
    pxCircle(rctx, cx, cy, approachR + 1, '#05070a', 1);
    pxCircle(rctx, cx, cy, approachR, ringCol, urgent ? 2 : 1);
    pxCircle(rctx, cx, cy, targetR, '#ffffff', 1);
    rctx.fillStyle = ringCol;
    rctx.fillRect(cx - targetR - 4, cy, 5, 1);
    rctx.fillRect(cx + targetR, cy, 5, 1);
    rctx.fillRect(cx, cy - targetR - 4, 1, 5);
    rctx.fillRect(cx, cy + targetR, 1, 5);

    labels.push({
      text: q.spec.label,
      nx: pt.x,
      ny: (cy - targetR - 10) / rh,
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
      // Each node has its own beat: a shrinking ring lands on it exactly then.
      const untilNode = getChainNodeBeat(q, idx) - run.visualBeat;
      if (!hit && untilNode > -0.2 && untilNode < 2) {
        const ringR = 11 + Math.round(Math.max(0, untilNode) * 10);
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
    // Segmented pixel notches across the gauge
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
      // Dithered pixel searchlight sweep band across the lane!
      const sweepX = Math.round(rw * 0.5 + Math.sin(run.stageTime * 3.8) * rw * 0.24);
      pxHazardRect(
        rctx,
        sweepX - 28,
        Math.round(rh * 0.32),
        56,
        Math.round(rh * 0.36),
        'rgba(254, 240, 138, 0.36)',
        4,
      );
      pxFrameRect(
        rctx,
        sweepX - 28,
        Math.round(rh * 0.32),
        56,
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

    // Pixel hazard diagonal stripes on lethal track!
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

  // Dark riveted pixel track background
  ctx.fillStyle = '#0a0e14';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#1d2530';
  ctx.fillRect(0, Math.floor(h / 2) - 1, w, 2);

  const cx = Math.floor(w / 2);
  const cy = Math.floor(h / 2);
  const beat = run.visualBeat;
  const beatFrac = beat - Math.floor(beat);
  const pulse = beatFrac < 0.22;

  // Center target pixel diamond
  ctx.fillStyle = pulse ? '#fef08a' : '#ca8a04';
  ctx.fillRect(cx - 5, cy - 5, 10, 10);
  ctx.fillStyle = '#07090c';
  ctx.fillRect(cx - 3, cy - 3, 6, 6);
  ctx.fillStyle = pulse ? '#ffffff' : '#facc15';
  ctx.fillRect(cx - 2, cy - 2, 4, 4);

  // Draw upcoming 3 beats marching symmetrically from left & right edges into center!
  const lookaheadBeats = 2.6;
  const startBeat = Math.floor(beat);
  for (let b = startBeat; b <= startBeat + 3; b++) {
    const delta = b - beat;
    if (delta < -0.15 || delta > lookaheadBeats) continue;
    const dist = Math.round((delta / lookaheadBeats) * (cx - 6));

    // Classify this beat so players read Attack vs Parry vs Hold vs Silence at a glance!
    // Only march beats (1 & 3, outside call rests) ask for STRIKE; other beats are dim pips.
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
        tickColor = '#38bdf8'; // Cyan = TAP GUARD (PARRY!)
        tickW = 5;
        tickH = 16;
      } else if (hold) {
        tickColor = '#0ea5e9'; // Blue = HOLD GUARD!
        tickW = 6;
        tickH = 14;
      } else if (silence) {
        tickColor = '#52525b'; // Dim = HANDS OFF!
        tickW = 2;
        tickH = 6;
      } else if (bigQte) {
        tickColor = '#fb923c'; // Orange = Playfield QTE!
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
