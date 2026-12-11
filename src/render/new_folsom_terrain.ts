/**
 * Native-HD New Folsom Prison terrain & live animated volcanic magma renderer (Phase 1).
 *
 * Combines AI-painted seamless HD textures (`terrain_steel_deck.png`, `terrain_volcanic_ash.png`,
 * `terrain_lava.png`) with 45° chamfered industrial cliffs, 3D south-facing girder drop-walls,
 * molten orange bounce-light, spanning industrial lava conduit pipes, riveted bridge grates,
 * glowing cyan Cell Block containment cages, and warm floodlight pools!
 */
import type { MissionState } from '../game/mission_types';
import type { PaintedArtBank } from './art_bank';
import type { Viewport } from './viewport';

/** Exact 1:1 parity with our 22 px/tile retro framebuffer and rebaked pixel sprites! */
const BAKE_TILE_PX = 22;
const LAVA_FALLBACK_TILE = 256;

interface StaticLayerCache {
  readonly key: string;
  readonly canvas: HTMLCanvasElement;
}

let staticCache: StaticLayerCache | null = null;
let fallbackLavaTile: HTMLCanvasElement | null = null;

function hash2(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function ensureFallbackLava(): HTMLCanvasElement {
  if (fallbackLavaTile) return fallbackLavaTile;
  const c = document.createElement('canvas');
  c.width = LAVA_FALLBACK_TILE;
  c.height = LAVA_FALLBACK_TILE;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#24100d';
    ctx.fillRect(0, 0, LAVA_FALLBACK_TILE, LAVA_FALLBACK_TILE);
    ctx.strokeStyle = '#ff6a1f';
    ctx.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(0, i * 32 + 12);
      ctx.bezierCurveTo(85, i * 32 + 28, 170, i * 32 - 4, 256, i * 32 + 12);
      ctx.stroke();
    }
  }
  fallbackLavaTile = c;
  return c;
}

/** Paint spanning industrial lava pipes connecting prison islands across volcanic chasms. */
function drawSpanningLavaPipes(ctx: CanvasRenderingContext2D, s: number): void {
  const pipes: readonly (readonly [number, number, number, number])[] = [
    [71, 47, 74, 49], // Beside Bridge 1
    [60, 31, 63, 35], // South of Base 1
    [51, 14, 55, 16], // Between Cell Block A and Base 1 NW alley
    [48, 32, 54, 35], // Mid-Road to Base 2 chasm
    [25, 45, 33, 47], // Parallel to Cell Block B bridge
    [23, 32, 31, 36], // Flanking Grand Fortress Bridge
    [10, 26, 15, 29], // SW Fortress pipe over magma
  ];
  for (const [x1, y1, x2, y2] of pipes) {
    const px1 = x1 * s;
    const py1 = y1 * s;
    const px2 = x2 * s;
    const py2 = y2 * s;
    // Pipe cast shadow into lava
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.lineWidth = s * 0.62;
    ctx.beginPath();
    ctx.moveTo(px1 + 5, py1 + 8);
    ctx.lineTo(px2 + 5, py2 + 8);
    ctx.stroke();

    // Dark iron outer casing
    ctx.strokeStyle = '#252c34';
    ctx.lineWidth = s * 0.56;
    ctx.beginPath();
    ctx.moveTo(px1, py1);
    ctx.lineTo(px2, py2);
    ctx.stroke();

    // Brushed steel pipe highlight
    ctx.strokeStyle = '#53606e';
    ctx.lineWidth = s * 0.28;
    ctx.beginPath();
    ctx.moveTo(px1, py1 - 2);
    ctx.lineTo(px2, py2 - 2);
    ctx.stroke();

    // Pipe collar joints along span
    const steps = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) * 0.7));
    const ang = Math.atan2(py2 - py1, px2 - px1);
    ctx.fillStyle = '#3b4652';
    for (let i = 1; i < steps; i++) {
      const f = i / steps;
      const jx = px1 + (px2 - px1) * f;
      const jy = py1 + (py2 - py1) * f;
      ctx.save();
      ctx.translate(jx, jy);
      ctx.rotate(ang);
      ctx.fillRect(-3, -s * 0.34, 6, s * 0.68);
      ctx.fillStyle = 'rgba(255, 130, 45, 0.45)';
      ctx.fillRect(-1, s * 0.2, 2, s * 0.14);
      ctx.restore();
    }
    ctx.restore();
  }
}

/** Paint riveted bridge grate overlays on major bridges across chasms. */
function drawBridgeGrates(ctx: CanvasRenderingContext2D, s: number): void {
  const grates: readonly (readonly [number, number, number, number])[] = [
    [45.3, 17.5, 2.4, 4.5], // Cell Block A bridge
    [25.5, 48.4, 7.2, 2.2], // Cell Block B bridge
    [45.5, 33.2, 4.0, 2.4], // Mid-Road to Base 2 bridge
  ];
  for (const [x, y, w, h] of grates) {
    const px = x * s;
    const py = y * s;
    const pw = w * s;
    const ph = h * s;
    ctx.save();
    ctx.fillStyle = 'rgba(14, 18, 22, 0.42)';
    ctx.fillRect(px, py, pw, ph);
    // Steel cross-ribs with faint molten lava peeking underneath
    const horizontal = pw > ph;
    ctx.fillStyle = 'rgba(255, 105, 30, 0.16)';
    ctx.fillRect(px + 3, py + 3, pw - 6, ph - 6);
    ctx.strokeStyle = 'rgba(92, 108, 122, 0.65)';
    ctx.lineWidth = 2;
    if (horizontal) {
      for (let gx = px + 6; gx < px + pw - 4; gx += 8) {
        ctx.beginPath();
        ctx.moveTo(gx, py + 2);
        ctx.lineTo(gx, py + ph - 2);
        ctx.stroke();
      }
    } else {
      for (let gy = py + 6; gy < py + ph - 4; gy += 8) {
        ctx.beginPath();
        ctx.moveTo(px + 2, gy);
        ctx.lineTo(px + pw - 2, gy);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = 'rgba(215, 152, 42, 0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, pw, ph);
    ctx.restore();
  }
}

function buildStaticPlatformCanvas(mission: MissionState, art: PaintedArtBank): HTMLCanvasElement {
  const { width, height, tiles } = mission.map;
  const s = BAKE_TILE_PX;
  const canvas = document.createElement('canvas');
  canvas.width = width * s;
  canvas.height = height * s;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.imageSmoothingEnabled = false;

  const at = (tx: number, ty: number): string => {
    if (tx < 0 || ty < 0 || tx >= width || ty >= height) return 'water';
    return tiles[ty * width + tx] ?? 'water';
  };

  const isOrbital = mission.theme === 'orbital';
  const isProtoss = mission.theme === 'protoss_ship';
  const isZerus = mission.theme === 'zerus_jungle';
  const isSpace = isOrbital || isProtoss;
  const gateTileSet = new Set<string>();
  for (const g of mission.gates) {
    for (const gt of g.tiles) {
      gateTileSet.add(`${Math.floor(gt.x)},${Math.floor(gt.y)}`);
    }
  }

  // --- Pass 0: Spanning industrial lava conduit pipes (volcanic prison theme only) ---
  if (!isSpace && !isZerus) {
    drawSpanningLavaPipes(ctx, s);
  }

  // --- Pass 1: Perimeter bounce-light halo ---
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
      const glow = ctx.createRadialGradient(cx, cy, s * 0.12, cx, cy, s * 0.95);
      if (isProtoss) {
        glow.addColorStop(0, 'rgba(92, 220, 255, 0.25)');
        glow.addColorStop(1, 'rgba(30, 82, 120, 0)');
      } else if (isOrbital) {
        glow.addColorStop(0, 'rgba(62, 130, 175, 0.22)');
        glow.addColorStop(1, 'rgba(20, 45, 72, 0)');
      } else {
        glow.addColorStop(0, 'rgba(255, 118, 34, 0.3)');
        glow.addColorStop(1, 'rgba(255, 80, 20, 0)');
      }
      ctx.fillStyle = glow;
      ctx.fillRect(tx * s - s * 0.45, ty * s - s * 0.45, s * 1.9, s * 1.9);
    }
  }

  // --- Pass 2: 3D-extruded girder cliff drop-walls on South edges bordering chasm ---
  const dropH = Math.round(s * 0.78);
  for (let ty = 0; ty < height; ty++) {
    for (let tx = 0; tx < width; tx++) {
      if (at(tx, ty) === 'water' || at(tx, ty + 1) !== 'water') continue;
      const px = tx * s;
      const py = (ty + 1) * s;
      const isBeach = !isSpace && (isZerus || (tx >= 74 && ty >= 45));

      const grad = ctx.createLinearGradient(px, py, px, py + dropH);
      if (isBeach) {
        grad.addColorStop(0, '#3e302a');
        grad.addColorStop(0.65, '#251a17');
        grad.addColorStop(1, '#6e2812');
      } else if (isProtoss) {
        grad.addColorStop(0, '#6e5730');
        grad.addColorStop(0.55, '#3b2e1b');
        grad.addColorStop(1, '#1a1612');
      } else if (isOrbital) {
        grad.addColorStop(0, '#3a2c31');
        grad.addColorStop(0.55, '#1d1c24');
        grad.addColorStop(1, '#090d16');
      } else {
        grad.addColorStop(0, '#2e3843');
        grad.addColorStop(0.55, '#192028');
        grad.addColorStop(1, '#6e2a10');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(px, py, s, dropH);

      if (!isBeach) {
        ctx.fillStyle = 'rgba(8, 12, 16, 0.6)';
        ctx.fillRect(px + 2, py, 4, dropH);
        ctx.fillRect(px + s - 6, py, 4, dropH);
        ctx.fillStyle = isProtoss
          ? 'rgba(240, 200, 110, 0.32)'
          : isOrbital
            ? 'rgba(185, 110, 105, 0.24)'
            : 'rgba(145, 170, 195, 0.22)';
        ctx.fillRect(px + 6, py, 1, dropH - 3);
        ctx.fillStyle = isProtoss
          ? 'rgba(92, 232, 255, 0.36)'
          : isOrbital
            ? 'rgba(100, 195, 255, 0.22)'
            : 'rgba(255, 125, 42, 0.38)';
        ctx.fillRect(px, py + dropH - 3, s, 3);
      } else {
        ctx.fillStyle = 'rgba(18, 10, 8, 0.5)';
        ctx.fillRect(px + Math.round(hash2(tx, ty) * 18), py + 2, 7, dropH - 4);
      }
    }
  }

  // --- Pass 3: Textured HD Steel Deck & Volcanic Ash with 45° Chamfered Corners! ---
  const steelPattern = art.terrainSteel ? ctx.createPattern(art.terrainSteel, 'repeat') : null;
  const ashPattern = art.terrainAsh ? ctx.createPattern(art.terrainAsh, 'repeat') : null;

  // Rebaked retro 132x132 textures are already exact 1:1 (6 x 22 px/tile) -> zero rescaling!
  const texScale = 1.0;
  const applyPattern = (pat: CanvasPattern | null, fallbackColor: string): void => {
    if (pat) {
      pat.setTransform(new DOMMatrix().scale(texScale, texScale));
      ctx.fillStyle = pat;
    } else {
      ctx.fillStyle = fallbackColor;
    }
  };

  for (let ty = 0; ty < height; ty++) {
    for (let tx = 0; tx < width; tx++) {
      const t = at(tx, ty);
      if (t === 'water') continue;
      const px = tx * s;
      const py = ty * s;
      const isBeach = !isSpace && (isZerus || (tx >= 74 && ty >= 45));
      const wN = at(tx, ty - 1) === 'water';
      const wS = at(tx, ty + 1) === 'water';
      const wW = at(tx - 1, ty) === 'water';
      const wE = at(tx + 1, ty) === 'water';

      // 45° chamfered corner clipping when two adjacent sides border lava (matches 15-breakout-map.jpg!)
      const ch = Math.round(s * 0.38);
      const cutNW = wN && wW;
      const cutNE = wN && wE;
      const cutSW = wS && wW;
      const cutSE = wS && wE;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(px + (cutNW ? ch : 0), py);
      ctx.lineTo(px + s - (cutNE ? ch : 0), py);
      if (cutNE) ctx.lineTo(px + s, py + ch);
      ctx.lineTo(px + s, py + s - (cutSE ? ch : 0));
      if (cutSE) ctx.lineTo(px + s - ch, py + s);
      ctx.lineTo(px + (cutSW ? ch : 0), py + s);
      if (cutSW) ctx.lineTo(px, py + s - ch);
      ctx.lineTo(px, py + (cutNW ? ch : 0));
      ctx.closePath();

      if (isBeach) {
        applyPattern(ashPattern, '#3e332e');
      } else {
        applyPattern(steelPattern, '#36404a');
      }
      ctx.fill();

      // Golden-bronze Khalai starship deck tint & subtle cyan conduit seams for Enemy Within
      if (isProtoss) {
        ctx.fillStyle = 'rgba(135, 106, 54, 0.24)';
        ctx.fill();
        if (((tx + ty) & 3) === 0) {
          ctx.fillStyle = 'rgba(82, 224, 255, 0.08)';
          ctx.fill();
        }
      } else if (isZerus) {
        // Lush Zerus primal volcanic-jungle moss & warm earth organic mottling!
        const jn = hash2(tx * 2 + 13, ty * 2 + 7);
        ctx.fillStyle =
          jn > 0.55
            ? 'rgba(42, 92, 46, 0.34)'
            : jn > 0.25
              ? 'rgba(68, 56, 36, 0.22)'
              : 'rgba(128, 72, 28, 0.18)';
        ctx.fill();
      }

      // Subtle grime/soot variation across macro tiles to break any repetition
      const n = hash2(tx, ty);
      if (n > 0.72) {
        ctx.fillStyle = 'rgba(10, 12, 15, 0.14)';
        ctx.fill();
      } else if (n < 0.2) {
        ctx.fillStyle = 'rgba(145, 165, 185, 0.06)';
        ctx.fill();
      }

      // Chasm steel guardrail rim + hazard trim
      if (!isBeach && (wN || wS || wW || wE)) {
        ctx.clip();
        const rim = 4;
        ctx.fillStyle = isProtoss ? '#b89448' : isOrbital ? '#6b494a' : '#586776';
        if (wN) ctx.fillRect(px, py, s, rim);
        if (wS) ctx.fillRect(px, py + s - rim, s, rim);
        if (wW) ctx.fillRect(px, py, rim, s);
        if (wE) ctx.fillRect(px + s - rim, py, rim, s);

        ctx.fillStyle = isProtoss
          ? 'rgba(86, 238, 255, 0.72)'
          : isOrbital
            ? 'rgba(235, 92, 68, 0.65)'
            : 'rgba(222, 154, 40, 0.65)';
        for (let k = 2; k < s - 2; k += 8) {
          if (wN) ctx.fillRect(px + k, py + 1, 4, 2);
          if (wS) ctx.fillRect(px + k, py + s - 3, 4, 2);
          if (wW) ctx.fillRect(px + 1, py + k, 2, 4);
          if (wE) ctx.fillRect(px + s - 3, py + k, 2, 4);
        }
      } else if (isBeach && (wN || wS || wW || wE)) {
        ctx.strokeStyle = 'rgba(255, 118, 42, 0.28)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // --- Pass 4: Curated Props — Bridge Grates, Prison Cages, Nuke Silo Pads & Stasis Safe Zone ---
  if (!isSpace) {
    drawBridgeGrates(ctx, s);
  }

  if (mission.enemyWithin) {
    const sz = mission.enemyWithin.stasisSafeZone;
    const cx = sz.x * s;
    const cy = sz.y * s;
    const r = sz.radius * s;
    ctx.save();
    const sg = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
    sg.addColorStop(0, 'rgba(72, 232, 255, 0.28)');
    sg.addColorStop(0.75, 'rgba(32, 128, 175, 0.16)');
    sg.addColorStop(1, 'rgba(20, 60, 90, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (const silo of mission.silos) {
    const cx = silo.x * s;
    const cy = silo.y * s;
    const padR = 2.1 * s;
    ctx.save();
    ctx.fillStyle = '#202832';
    ctx.beginPath();
    ctx.arc(cx, cy, padR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 190, 56, 0.72)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, padR - 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#12171e';
    ctx.beginPath();
    ctx.arc(cx, cy, padR * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 110, 64, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - padR * 0.56, cy);
    ctx.lineTo(cx + padR * 0.56, cy);
    ctx.stroke();
    ctx.restore();
  }

  for (const cell of mission.cells) {
    const cx = cell.x * s;
    const cy = cell.y * s;
    const padR = 2.7 * s;
    ctx.save();
    // Recessed prison containment bay floor
    const bayGrad = ctx.createRadialGradient(cx, cy, padR * 0.15, cx, cy, padR);
    bayGrad.addColorStop(0, 'rgba(30, 88, 120, 0.52)');
    bayGrad.addColorStop(0.75, 'rgba(16, 42, 62, 0.45)');
    bayGrad.addColorStop(1, 'rgba(16, 42, 62, 0)');
    ctx.fillStyle = bayGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, padR, 0, Math.PI * 2);
    ctx.fill();

    // Glowing cyan energy prison cell cage bars + corner stasis pylons
    ctx.strokeStyle = 'rgba(85, 225, 255, 0.36)';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - 1.9 * s, cy - 1.5 * s, 3.8 * s, 3.0 * s);
    for (let gx = -1.4; gx <= 1.41; gx += 0.7) {
      ctx.beginPath();
      ctx.moveTo(cx + gx * s, cy - 1.5 * s);
      ctx.lineTo(cx + gx * s, cy + 1.5 * s);
      ctx.stroke();
    }
    for (const [pxOff, pyOff] of [
      [-1.9, -1.5],
      [1.9, -1.5],
      [-1.9, 1.5],
      [1.9, 1.5],
    ] as const) {
      ctx.fillStyle = '#2b3642';
      ctx.fillRect(cx + pxOff * s - 5, cy + pyOff * s - 5, 10, 10);
      ctx.fillStyle = '#68f5ff';
      ctx.fillRect(cx + pxOff * s - 2, cy + pyOff * s - 2, 4, 4);
    }
    ctx.restore();
  }

  // Subtle warm industrial floodlight pools at Dominion Bases & Main Prison Plaza
  for (const spot of [
    ...mission.outposts.map((o) => ({ x: o.x, y: o.y, r: 5.5 })),
    { x: 14, y: 11, r: 7.0 },
  ]) {
    const gx = spot.x * s;
    const gy = spot.y * s;
    const gr = spot.r * s;
    const fl = ctx.createRadialGradient(gx, gy, gr * 0.1, gx, gy, gr);
    fl.addColorStop(0, 'rgba(255, 195, 120, 0.12)');
    fl.addColorStop(1, 'rgba(255, 160, 80, 0)');
    ctx.fillStyle = fl;
    ctx.beginPath();
    ctx.arc(gx, gy, gr, 0, Math.PI * 2);
    ctx.fill();
  }

  // --- Pass 5: 3D-Beveled Armored Bulkhead Walls & Basalt Crags (`rock`, skipping dynamic gate tiles!) ---
  for (let ty = 0; ty < height; ty++) {
    for (let tx = 0; tx < width; tx++) {
      if (at(tx, ty) !== 'rock') continue;
      if (gateTileSet.has(`${tx},${ty}`)) continue;
      const px = tx * s;
      const py = ty * s;
      const isBeach = !isSpace && (isZerus || (tx >= 74 && ty >= 45));

      // Cast directional SE shadow onto steel deck
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.fillRect(px + 6, py + 8, s, s);

      if (isBeach) {
        ctx.fillStyle = '#251d1b';
        ctx.fillRect(px + 1, py + 1, s - 2, s - 2);
        const crag = ctx.createLinearGradient(px, py, px + s, py + s);
        crag.addColorStop(0, '#625049');
        crag.addColorStop(0.55, '#3b2f2c');
        crag.addColorStop(1, '#1d1614');
        ctx.fillStyle = crag;
        ctx.fillRect(px + 3, py + 2, s - 6, s - 7);
      } else {
        // Armored Dominion steel bulkhead barrier
        ctx.fillStyle = '#181f27';
        ctx.fillRect(px, py, s, s);
        const capGrad = ctx.createLinearGradient(px, py, px + s, py + s);
        capGrad.addColorStop(0, '#667688');
        capGrad.addColorStop(0.48, '#3f4c5a');
        capGrad.addColorStop(1, '#202832');
        ctx.fillStyle = capGrad;
        ctx.fillRect(px + 2, py + 2, s - 4, s - 6);
        ctx.fillStyle = 'rgba(210, 232, 250, 0.32)';
        ctx.fillRect(px + 3, py + 2, s - 6, 2);
        ctx.strokeStyle = 'rgba(12, 16, 22, 0.6)';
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

function ensureStaticPlatformCanvas(mission: MissionState, art: PaintedArtBank): HTMLCanvasElement {
  const key = `hd2:${mission.id}:${mission.map.width}x${mission.map.height}:art${art.version}`;
  if (staticCache?.key === key) return staticCache.canvas;
  const canvas = buildStaticPlatformCanvas(mission, art);
  staticCache = { key, canvas };
  return canvas;
}

/** Draw deep orbital or amber Protoss starship space backdrop. */
function drawOrbitalBackdrop(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  t: number,
  warmAmber = false,
): void {
  const bg = ctx.createLinearGradient(0, 0, vp.screenWidth, vp.screenHeight);
  if (warmAmber) {
    bg.addColorStop(0, '#140c08');
    bg.addColorStop(0.55, '#26170d');
    bg.addColorStop(1, '#0e0a0e');
  } else {
    bg.addColorStop(0, '#050810');
    bg.addColorStop(0.55, '#09111f');
    bg.addColorStop(1, '#0d0c18');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, vp.screenWidth, vp.screenHeight);

  const neb1 = ctx.createRadialGradient(
    vp.screenWidth * 0.25 + Math.sin(t * 0.08) * 30,
    vp.screenHeight * 0.3,
    20,
    vp.screenWidth * 0.25,
    vp.screenHeight * 0.3,
    Math.max(vp.screenWidth, vp.screenHeight) * 0.55,
  );
  neb1.addColorStop(0, warmAmber ? 'rgba(150, 88, 34, 0.26)' : 'rgba(32, 82, 118, 0.22)');
  neb1.addColorStop(1, 'rgba(10, 20, 35, 0)');
  ctx.fillStyle = neb1;
  ctx.fillRect(0, 0, vp.screenWidth, vp.screenHeight);

  const neb2 = ctx.createRadialGradient(
    vp.screenWidth * 0.78,
    vp.screenHeight * 0.72,
    20,
    vp.screenWidth * 0.78,
    vp.screenHeight * 0.72,
    Math.max(vp.screenWidth, vp.screenHeight) * 0.45,
  );
  neb2.addColorStop(0, warmAmber ? 'rgba(42, 108, 138, 0.16)' : 'rgba(92, 42, 74, 0.16)');
  neb2.addColorStop(1, 'rgba(10, 12, 22, 0)');
  ctx.fillStyle = neb2;
  ctx.fillRect(0, 0, vp.screenWidth, vp.screenHeight);

  const cell = 110;
  const ox = (((vp.originX * 0.25) % cell) + cell) % cell;
  const oy = (((vp.originY * 0.25) % cell) + cell) % cell;
  const baseCol = Math.floor((-vp.originX * 0.25) / cell);
  const baseRow = Math.floor((-vp.originY * 0.25) / cell);
  for (let r = -1; r <= Math.ceil(vp.screenHeight / cell) + 1; r++) {
    for (let c = -1; c <= Math.ceil(vp.screenWidth / cell) + 1; c++) {
      const n1 = hash2(baseCol + c, baseRow + r);
      const n2 = hash2(baseCol + c + 97, baseRow + r + 53);
      const sx = ox + c * cell + n1 * (cell - 8);
      const sy = oy + r * cell + n2 * (cell - 8);
      const twinkle = 0.45 + 0.45 * Math.sin(t * 2.0 + n1 * 18);
      ctx.fillStyle =
        n2 > 0.75 ? `rgba(145, 220, 255, ${twinkle})` : `rgba(215, 230, 248, ${twinkle * 0.8})`;
      const sz = n1 > 0.82 ? 2.2 : 1.3;
      ctx.fillRect(sx, sy, sz, sz);
    }
  }
}

/**
 * Draw live scrolling lava (Volcanic), orbital starfield (Orbital), or amber nebula (Protoss Ship)
 * + textured HD steel/Khalai platforms & props.
 */
export function drawNewFolsomTerrain(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  mission: MissionState,
  art: PaintedArtBank,
): void {
  const t = mission.time;
  if (mission.theme === 'orbital' || mission.theme === 'protoss_ship') {
    drawOrbitalBackdrop(ctx, vp, t, mission.theme === 'protoss_ship');
  } else {
    const lavaImg = art.terrainLava ?? ensureFallbackLava();
    const tileWorldSpan = 10.5;
    const tileScreenSize = tileWorldSpan * vp.tileSize;

    const drawLavaLayer = (
      scrollX: number,
      scrollY: number,
      alpha: number,
      additive: boolean,
      scaleMul = 1,
    ): void => {
      const sz = tileScreenSize * scaleMul;
      const ox = (((vp.originX + scrollX * vp.tileSize) % sz) + sz) % sz;
      const oy = (((vp.originY + scrollY * vp.tileSize) % sz) + sz) % sz;
      ctx.save();
      ctx.globalAlpha = alpha;
      if (additive) ctx.globalCompositeOperation = 'lighter';
      for (let y = oy - sz; y < vp.screenHeight + sz; y += sz) {
        for (let x = ox - sz; x < vp.screenWidth + sz; x += sz) {
          ctx.drawImage(lavaImg, x, y, sz + 1, sz + 1);
        }
      }
      ctx.restore();
    };

    // Base painted molten magma drifting slowly + opposing subtle additive heat pulse!
    drawLavaLayer(t * 0.16, t * 0.1, 1.0, false, 1.0);
    const pulse = 0.22 + 0.12 * Math.sin(t * 1.8);
    drawLavaLayer(-t * 0.24, t * 0.18, pulse, true, 1.35);
  }

  // Blit visible slice of the cached textured HD static platform canvas
  const platform = ensureStaticPlatformCanvas(mission, art);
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
