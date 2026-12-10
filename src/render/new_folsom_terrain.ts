/**
 * Native-HD New Folsom Prison terrain & live animated volcanic magma renderer.
 *
 * Renders two coordinated layers:
 * 1. Real-time scrolling multi-layer molten lava (256x256 seamless baked magma
 *    tiles scrolling in opposing directions + additive glowing fissures).
 * 2. Cached 32 px/tile HD static platform architecture:
 *    - 3D-extruded vertical steel cliff drop-walls into the lava with orange
 *      underglow bounce lighting and structural girder ribs.
 *    - Riveted gunmetal industrial steel-deck plating with panel seams, bevels,
 *      diagonal yellow/black hazard edging along chasms, and cyan prison conduits.
 *    - Sculpted dark volcanic basalt rock barriers with cast shadows & warning beacons.
 *    - Charred volcanic ash & gravel landing plateau for Raynor's SE staging base.
 */
import type { MissionState } from '../game/mission_types';
import type { Viewport } from './viewport';

const BAKE_TILE_PX = 32;
const LAVA_TILE = 256;

interface StaticLayerCache {
  readonly key: string;
  readonly canvas: HTMLCanvasElement;
}

let staticCache: StaticLayerCache | null = null;
let lavaBaseTile: HTMLCanvasElement | null = null;
let lavaFissureTile: HTMLCanvasElement | null = null;

function hash2(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/** Smooth periodic 2D value noise on [0..period) for seamless tiling magma. */
function periodicNoise(x: number, y: number, period: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % period) + period) % period;
  const y0 = ((yi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const a = hash2(x0, y0);
  const b = hash2(x1, y0);
  const c = hash2(x0, y1);
  const d = hash2(x1, y1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbmPeriodic(x: number, y: number, period: number): number {
  let sum = 0;
  let amp = 0.55;
  let freq = 1;
  for (let o = 0; o < 3; o++) {
    sum += amp * periodicNoise(x * freq, y * freq, period * freq);
    amp *= 0.5;
    freq *= 2;
  }
  return sum;
}

function ensureLavaTiles(): { base: HTMLCanvasElement; fissure: HTMLCanvasElement } {
  if (lavaBaseTile && lavaFissureTile) {
    return { base: lavaBaseTile, fissure: lavaFissureTile };
  }

  const base = document.createElement('canvas');
  base.width = LAVA_TILE;
  base.height = LAVA_TILE;
  const bctx = base.getContext('2d');

  const fissure = document.createElement('canvas');
  fissure.width = LAVA_TILE;
  fissure.height = LAVA_TILE;
  const fctx = fissure.getContext('2d');

  if (bctx && fctx) {
    const bImg = bctx.createImageData(LAVA_TILE, LAVA_TILE);
    const fImg = fctx.createImageData(LAVA_TILE, LAVA_TILE);
    const period = 8;

    for (let y = 0; y < LAVA_TILE; y++) {
      const ny = (y / LAVA_TILE) * period;
      for (let x = 0; x < LAVA_TILE; x++) {
        const nx = (x / LAVA_TILE) * period;
        const warpX = fbmPeriodic(nx + 2.3, ny + 1.1, period) * 1.4;
        const warpY = fbmPeriodic(nx + 5.7, ny + 3.9, period) * 1.4;
        const n = fbmPeriodic(nx + warpX, ny + warpY, period);
        // Ridged magma veins
        const ridge = 1 - Math.abs(n * 2 - 1);
        const heat = Math.pow(Math.max(0, Math.min(1, ridge)), 2.2);
        const o = (y * LAVA_TILE + x) * 4;

        // Base cooled basalt crust + deep glowing ember under-layer
        if (heat > 0.62) {
          const t = (heat - 0.62) / 0.38;
          bImg.data[o] = Math.round(185 + t * 70);
          bImg.data[o + 1] = Math.round(52 + t * 145);
          bImg.data[o + 2] = Math.round(10 + t * 30);
        } else if (heat > 0.34) {
          const t = (heat - 0.34) / 0.28;
          bImg.data[o] = Math.round(48 + t * 137);
          bImg.data[o + 1] = Math.round(18 + t * 34);
          bImg.data[o + 2] = Math.round(15 - t * 5);
        } else {
          const t = heat / 0.34;
          bImg.data[o] = Math.round(22 + t * 26);
          bImg.data[o + 1] = Math.round(14 + t * 8);
          bImg.data[o + 2] = Math.round(16 + t * 4);
        }
        bImg.data[o + 3] = 255;

        // Additive drifting bright yellow-orange lava veins
        const n2 = fbmPeriodic(nx * 1.0 + 4.1, ny * 1.0 + 2.7, period);
        const vein = Math.pow(Math.max(0, 1 - Math.abs(n2 * 2 - 1) * 1.75), 3.0);
        fImg.data[o] = 255;
        fImg.data[o + 1] = Math.round(120 + vein * 130);
        fImg.data[o + 2] = Math.round(20 + vein * 75);
        fImg.data[o + 3] = Math.round(vein * 195);
      }
    }
    bctx.putImageData(bImg, 0, 0);
    fctx.putImageData(fImg, 0, 0);
  }

  lavaBaseTile = base;
  lavaFissureTile = fissure;
  return { base, fissure };
}

function buildStaticPlatformCanvas(mission: MissionState): HTMLCanvasElement {
  const { width, height, tiles } = mission.map;
  const s = BAKE_TILE_PX;
  const canvas = document.createElement('canvas');
  canvas.width = width * s;
  canvas.height = height * s;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const at = (tx: number, ty: number): string => {
    if (tx < 0 || ty < 0 || tx >= width || ty >= height) return 'water';
    return tiles[ty * width + tx] ?? 'water';
  };

  // --- Pass 0: Soft molten magma bounce-light rim around every steel island edge ---
  for (let ty = 0; ty < height; ty++) {
    for (let tx = 0; tx < width; tx++) {
      if (at(tx, ty) !== 'water') continue;
      const nearLand =
        at(tx - 1, ty) !== 'water' ||
        at(tx + 1, ty) !== 'water' ||
        at(tx, ty - 1) !== 'water' ||
        at(tx, ty + 1) !== 'water';
      if (!nearLand) continue;
      const cx = (tx + 0.5) * s;
      const cy = (ty + 0.5) * s;
      const glow = ctx.createRadialGradient(cx, cy, s * 0.15, cx, cy, s * 0.9);
      glow.addColorStop(0, 'rgba(255, 115, 32, 0.24)');
      glow.addColorStop(1, 'rgba(255, 80, 20, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(tx * s - s * 0.4, ty * s - s * 0.4, s * 1.8, s * 1.8);
    }
  }

  // --- Pass 1: 3D-extruded cliff drop walls on South edges bordering lava ---
  const dropH = Math.round(s * 0.72);
  for (let ty = 0; ty < height; ty++) {
    for (let tx = 0; tx < width; tx++) {
      const t = at(tx, ty);
      if (t === 'water') continue;
      if (at(tx, ty + 1) !== 'water') continue;

      const px = tx * s;
      const py = (ty + 1) * s;
      const isBeach = tx >= 74 && ty >= 45;

      // Vertical cliff/girder wall dropping into the lava
      const grad = ctx.createLinearGradient(px, py, px, py + dropH);
      if (isBeach) {
        grad.addColorStop(0, '#3a2d28');
        grad.addColorStop(0.6, '#261b18');
        grad.addColorStop(1, '#582210');
      } else {
        grad.addColorStop(0, '#2a333d');
        grad.addColorStop(0.55, '#1a2027');
        grad.addColorStop(1, '#5c2410'); // warm lava bounce glow at bottom!
      }
      ctx.fillStyle = grad;
      ctx.fillRect(px, py, s, dropH);

      // Industrial vertical support girders / rock striations
      if (!isBeach) {
        ctx.fillStyle = 'rgba(10, 14, 18, 0.55)';
        ctx.fillRect(px + 2, py, 3, dropH);
        ctx.fillRect(px + s - 5, py, 3, dropH);
        ctx.fillStyle = 'rgba(130, 155, 175, 0.2)';
        ctx.fillRect(px + 5, py, 1, dropH - 3);
        ctx.fillStyle = 'rgba(255, 120, 40, 0.32)';
        ctx.fillRect(px, py + dropH - 3, s, 3);
      } else {
        ctx.fillStyle = 'rgba(18, 10, 8, 0.45)';
        ctx.fillRect(px + Math.round(hash2(tx, ty) * 18), py + 2, 6, dropH - 4);
      }
    }
  }

  // --- Pass 2: Main walkable steel deck & Raynor's SE volcanic ash plateau ---
  for (let ty = 0; ty < height; ty++) {
    for (let tx = 0; tx < width; tx++) {
      const t = at(tx, ty);
      if (t === 'water') continue;
      const px = tx * s;
      const py = ty * s;
      const isBeach = tx >= 74 && ty >= 45;
      const n = hash2(tx, ty);

      if (isBeach) {
        // Rich charred volcanic basalt soil with subtle elevation tint
        const shade = Math.round((n - 0.5) * 16);
        ctx.fillStyle = `rgb(${64 + shade}, ${52 + shade}, ${46 + shade})`;
        ctx.fillRect(px, py, s, s);
        // Scattered basalt gravel & ash pockets
        for (let k = 0; k < 4; k++) {
          const gx = px + hash2(tx * 7 + k, ty * 13) * (s - 4);
          const gy = py + hash2(tx * 11, ty * 17 + k) * (s - 4);
          ctx.fillStyle = k % 2 === 0 ? 'rgba(28, 20, 18, 0.35)' : 'rgba(108, 92, 82, 0.22)';
          ctx.fillRect(Math.round(gx), Math.round(gy), 3 + (k % 2), 2 + (k % 2));
        }
      } else {
        // New Folsom dark industrial riveted steel deck plating
        const panelTone = ((tx + ty) & 1) === 0 ? 54 : 58;
        const delta = Math.round((n - 0.5) * 8);
        ctx.fillStyle = `rgb(${panelTone - 5 + delta}, ${panelTone + 2 + delta}, ${panelTone + 10 + delta})`;
        ctx.fillRect(px, py, s, s);

        // Inner beveled steel plate highlight & shadow seams
        ctx.fillStyle = 'rgba(160, 185, 205, 0.08)';
        ctx.fillRect(px + 1, py + 1, s - 2, 1);
        ctx.fillRect(px + 1, py + 1, 1, s - 2);
        ctx.fillStyle = 'rgba(8, 12, 16, 0.42)';
        ctx.fillRect(px, py + s - 1, s, 1);
        ctx.fillRect(px + s - 1, py, 1, s);

        // Corner rivets on alternating 2x2 plates
        if ((tx & 1) === 0 && (ty & 1) === 0) {
          ctx.fillStyle = 'rgba(175, 198, 215, 0.18)';
          ctx.fillRect(px + 3, py + 3, 2, 2);
          ctx.fillRect(px + s - 5, py + 3, 2, 2);
          ctx.fillRect(px + 3, py + s - 5, 2, 2);
          ctx.fillRect(px + s - 5, py + s - 5, 2, 2);
        }

        // Subtle grated floor vents on selected tiles
        if (n > 0.88 && t === 'grass') {
          ctx.fillStyle = 'rgba(14, 18, 22, 0.48)';
          ctx.fillRect(px + 6, py + 8, s - 12, s - 16);
          ctx.fillStyle = 'rgba(255, 110, 35, 0.18)';
          for (let gy = py + 10; gy < py + s - 9; gy += 4) {
            ctx.fillRect(px + 8, gy, s - 16, 2);
          }
        }
      }

      // Chasm safety trim & lava rim bevel along water borders
      const wN = at(tx, ty - 1) === 'water';
      const wS = at(tx, ty + 1) === 'water';
      const wW = at(tx - 1, ty) === 'water';
      const wE = at(tx + 1, ty) === 'water';

      if (!isBeach && (wN || wS || wW || wE)) {
        const rim = 4;
        ctx.fillStyle = '#4e5b68';
        if (wN) ctx.fillRect(px, py, s, rim);
        if (wS) ctx.fillRect(px, py + s - rim, s, rim);
        if (wW) ctx.fillRect(px, py, rim, s);
        if (wE) ctx.fillRect(px + s - rim, py, rim, s);

        // Subtle amber/dark hazard stripe ticks on steel rims
        ctx.fillStyle = 'rgba(218, 152, 42, 0.55)';
        for (let k = 2; k < s - 2; k += 8) {
          if (wN) ctx.fillRect(px + k, py + 1, 4, 2);
          if (wS) ctx.fillRect(px + k, py + s - 3, 4, 2);
          if (wW) ctx.fillRect(px + 1, py + k, 2, 4);
          if (wE) ctx.fillRect(px + s - 3, py + k, 2, 4);
        }
      } else if (isBeach && (wN || wS || wW || wE)) {
        // Scorched rocky edge on Raynor's volcanic ridge
        ctx.fillStyle = 'rgba(255, 115, 42, 0.25)';
        if (wN) ctx.fillRect(px, py, s, 3);
        if (wS) ctx.fillRect(px, py + s - 3, s, 3);
        if (wW) ctx.fillRect(px, py, 3, s);
        if (wE) ctx.fillRect(px + s - 3, py, 3, s);
      }
    }
  }

  // --- Pass 3: Glowing Prison Containment Pads (Cell Blocks A & B) & Base Markings ---
  for (const cell of mission.cells) {
    const cx = cell.x * s;
    const cy = cell.y * s;
    const padR = 2.6 * s;
    ctx.save();
    ctx.fillStyle = 'rgba(20, 48, 66, 0.52)';
    ctx.beginPath();
    ctx.arc(cx, cy, padR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(85, 215, 255, 0.45)';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Containment grid bars
    ctx.strokeStyle = 'rgba(85, 215, 255, 0.18)';
    ctx.lineWidth = 2;
    for (let off = -1.6; off <= 1.6; off += 0.8) {
      ctx.beginPath();
      ctx.moveTo(cx + off * s, cy - padR * 0.7);
      ctx.lineTo(cx + off * s, cy + padR * 0.7);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Subtle recessed tactical deck markings at Raynor's Base and Dominion Outposts
  for (const op of mission.outposts) {
    const ox = op.x * s;
    const oy = op.y * s;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 165, 80, 0.22)';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 8]);
    ctx.strokeRect(ox - 2.2 * s, oy - 2.2 * s, 4.4 * s, 4.4 * s);
    ctx.restore();
  }

  // --- Pass 4: 3D-Beveled Armored Bulkhead Walls & Volcanic Rock Outcrops (`rock`) ---
  for (let ty = 0; ty < height; ty++) {
    for (let tx = 0; tx < width; tx++) {
      if (at(tx, ty) !== 'rock') continue;
      const px = tx * s;
      const py = ty * s;
      const isBeach = tx >= 74 && ty >= 45;

      // Cast drop shadow onto neighboring SE ground
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.fillRect(px + 6, py + 7, s, s);

      if (isBeach) {
        // Jagged volcanic basalt crag
        ctx.fillStyle = '#2b2220';
        ctx.fillRect(px + 1, py + 1, s - 2, s - 2);
        ctx.fillStyle = '#473935';
        ctx.fillRect(px + 3, py + 2, s - 7, s - 8);
        ctx.fillStyle = '#63504a';
        ctx.fillRect(px + 5, py + 4, s - 14, 6);
      } else {
        // Armored Dominion steel bulkhead wall!
        ctx.fillStyle = '#1b222b';
        ctx.fillRect(px, py, s, s);
        // Raised chamfered top cap
        const capGrad = ctx.createLinearGradient(px, py, px, py + s);
        capGrad.addColorStop(0, '#5a6878');
        capGrad.addColorStop(0.5, '#3b4653');
        capGrad.addColorStop(1, '#222a33');
        ctx.fillStyle = capGrad;
        ctx.fillRect(px + 2, py + 2, s - 4, s - 6);
        // Top specular edge
        ctx.fillStyle = 'rgba(200, 225, 245, 0.28)';
        ctx.fillRect(px + 3, py + 2, s - 6, 2);
        // Recessed industrial X-brace & tiny glowing crimson security node
        ctx.strokeStyle = 'rgba(15, 20, 26, 0.55)';
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 6, py + 6, s - 12, s - 14);
        if (((tx + ty) & 3) === 0) {
          ctx.fillStyle = '#ff4b3e';
          ctx.fillRect(px + s / 2 - 2, py + s / 2 - 3, 4, 3);
        }
      }
    }
  }

  return canvas;
}

function ensureStaticPlatformCanvas(mission: MissionState): HTMLCanvasElement {
  const key = `hd:${mission.id}:${mission.map.width}x${mission.map.height}`;
  if (staticCache?.key === key) return staticCache.canvas;
  const canvas = buildStaticPlatformCanvas(mission);
  staticCache = { key, canvas };
  return canvas;
}

/**
 * Draw animated scrolling volcanic magma + HD New Folsom steel architecture onto the
 * native-HD canvas context (already scaled by `dpr`, using `layout.css` viewport coords).
 */
export function drawNewFolsomTerrain(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  mission: MissionState,
): void {
  const { base, fissure } = ensureLavaTiles();
  const t = mission.time;

  // 1. Live scrolling molten magma sea filling the visible viewport
  const tileWorldSpan = LAVA_TILE / BAKE_TILE_PX; // 8 world tiles per lava repeat
  const tileScreenSize = tileWorldSpan * vp.tileSize;

  const drawScrollingLayer = (
    img: HTMLCanvasElement,
    scrollX: number,
    scrollY: number,
    alpha: number,
    additive: boolean,
  ): void => {
    const ox =
      (((vp.originX + scrollX * vp.tileSize) % tileScreenSize) + tileScreenSize) % tileScreenSize;
    const oy =
      (((vp.originY + scrollY * vp.tileSize) % tileScreenSize) + tileScreenSize) % tileScreenSize;
    ctx.save();
    ctx.globalAlpha = alpha;
    if (additive) ctx.globalCompositeOperation = 'lighter';
    for (let y = oy - tileScreenSize; y < vp.screenHeight + tileScreenSize; y += tileScreenSize) {
      for (let x = ox - tileScreenSize; x < vp.screenWidth + tileScreenSize; x += tileScreenSize) {
        ctx.drawImage(img, x, y, tileScreenSize + 1, tileScreenSize + 1);
      }
    }
    ctx.restore();
  };

  drawScrollingLayer(base, t * 0.22, t * 0.14, 1.0, false);
  const pulse = 0.55 + 0.25 * Math.sin(t * 1.9);
  drawScrollingLayer(fissure, -t * 0.34, t * 0.26, pulse, true);

  // 2. Blit only the visible slice of the cached HD static steel platform canvas!
  const platform = ensureStaticPlatformCanvas(mission);
  const tl = vp.screenToWorld(0, 0);
  const br = vp.screenToWorld(vp.screenWidth, vp.screenHeight);
  const sx0 = Math.max(0, Math.floor(tl.x * BAKE_TILE_PX) - 4);
  const sy0 = Math.max(0, Math.floor(tl.y * BAKE_TILE_PX) - 4);
  const sx1 = Math.min(platform.width, Math.ceil(br.x * BAKE_TILE_PX) + 4);
  const sy1 = Math.min(platform.height, Math.ceil(br.y * BAKE_TILE_PX) + 4);
  const sw = sx1 - sx0;
  const sh = sy1 - sy0;
  if (sw > 0 && sh > 0) {
    const dx = vp.originX + (sx0 / BAKE_TILE_PX) * vp.tileSize;
    const dy = vp.originY + (sy0 / BAKE_TILE_PX) * vp.tileSize;
    const dw = (sw / BAKE_TILE_PX) * vp.tileSize;
    const dh = (sh / BAKE_TILE_PX) * vp.tileSize;
    ctx.drawImage(platform, sx0, sy0, sw, sh, dx, dy, dw, dh);
  }
}
