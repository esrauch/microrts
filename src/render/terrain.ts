/**
 * Pixel-art terrain, painted procedurally at `tilePx` art pixels per tile:
 * speckled grass, water with a shoreline, and shaded boulders. The still parts
 * are painted once per map into an offscreen canvas; the water's glints are
 * drawn each frame, stepping like the palette cycling of old RTS water.
 */
import { type GameMap, terrainAt } from '../game/map';
import type { Viewport } from './viewport';

type Rgb = readonly [number, number, number];

const hex = (h: number): Rgb => [(h >> 16) & 255, (h >> 8) & 255, h & 255];

const GRASS = [hex(0x3b5a2e), hex(0x45663a), hex(0x4b6e3d), hex(0x557a44), hex(0x648b4c)] as const;
const DIRT = hex(0x5b5238);
const WATER = hex(0x2a6699);
const WATER_DEEP = hex(0x235a88);
const SHORE_DARK = hex(0x1b3f5f);
const SHORE_FOAM = hex(0x4a8bbd);
const ROCK = [hex(0x4e4a44), hex(0x6a655c), hex(0x857f73), hex(0xa29b8c)] as const;
const INK = hex(0x141820);
const SHADOW: Rgb = [0, 0, 0];

/** A deterministic integer hash of a pixel, `0..1`. */
function hash(x: number, y: number, salt = 0): number {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Smooth value noise over a grid of `cell` pixels, `0..1`. */
function valueNoise(x: number, y: number, cell: number, salt: number): number {
  const gx = Math.floor(x / cell);
  const gy = Math.floor(y / cell);
  const fx = x / cell - gx;
  const fy = y / cell - gy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const top = hash(gx, gy, salt) * (1 - sx) + hash(gx + 1, gy, salt) * sx;
  const bottom = hash(gx, gy + 1, salt) * (1 - sx) + hash(gx + 1, gy + 1, salt) * sx;
  return top * (1 - sy) + bottom * sy;
}

/** Paint the still terrain into RGBA pixels, `map.width * tilePx` by `map.height * tilePx`. */
export function paintTerrain(map: GameMap, tilePx: number): Uint8ClampedArray<ArrayBuffer> {
  const w = map.width * tilePx;
  const h = map.height * tilePx;
  const px = new Uint8ClampedArray(new ArrayBuffer(w * h * 4));
  const put = (x: number, y: number, c: Rgb, alpha = 1): void => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const o = (y * w + x) * 4;
    px[o] = Math.round((px[o] ?? 0) * (1 - alpha) + c[0] * alpha);
    px[o + 1] = Math.round((px[o + 1] ?? 0) * (1 - alpha) + c[1] * alpha);
    px[o + 2] = Math.round((px[o + 2] ?? 0) * (1 - alpha) + c[2] * alpha);
    px[o + 3] = 255;
  };
  const tileOf = (x: number, y: number): ReturnType<typeof terrainAt> =>
    terrainAt(map, Math.floor(x / tilePx), Math.floor(y / tilePx));

  // Grass everywhere first (rocks sit on grass): broad light and dark patches, fine speckle, a few dirt flecks.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const broad = valueNoise(x, y, tilePx * 2.5, 1);
      const speckle = hash(x, y, 2);
      let shade = broad < 0.38 ? 1 : broad > 0.62 ? 3 : 2;
      if (speckle < 0.1) shade -= 1;
      else if (speckle > 0.93) shade += 1;
      const c = GRASS[Math.max(0, Math.min(GRASS.length - 1, shade))] ?? GRASS[2];
      put(x, y, hash(x, y, 3) < 0.006 ? DIRT : c);
    }
  }
  // Tufts: a dark pixel under a light one, like a blade of grass catching the light.
  for (let i = 0; i < (w * h) / 40; i++) {
    const x = Math.floor(hash(i, 0, 4) * w);
    const y = Math.floor(hash(i, 1, 4) * h);
    if (tileOf(x, y) !== 'grass' || tileOf(x, y + 1) !== 'grass') continue;
    put(x, y, GRASS[4]);
    put(x, y + 1, GRASS[0]);
  }

  // Water, darker toward the middle of the river, with a dark bank and a line of foam.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (tileOf(x, y) !== 'water') continue;
      put(x, y, valueNoise(x, y, tilePx, 5) < 0.45 ? WATER_DEEP : WATER);
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (tileOf(x, y) !== 'water') continue;
      let nearest = 99;
      for (let d = 1; d <= 2 && nearest === 99; d++) {
        for (const [dx, dy] of [
          [d, 0],
          [-d, 0],
          [0, d],
          [0, -d],
        ] as const) {
          const t = tileOf(x + dx, y + dy);
          if (t !== undefined && t !== 'water') nearest = d;
        }
      }
      if (nearest === 1) put(x, y, SHORE_DARK);
      else if (nearest === 2 && valueNoise(x, y, 3, 6) > 0.55) put(x, y, SHORE_FOAM);
    }
  }

  // Boulders: a lumpy shape per rock tile, lit from the upper left, with an outline and a shadow.
  for (let ty = 0; ty < map.height; ty++) {
    for (let tx = 0; tx < map.width; tx++) {
      if (terrainAt(map, tx, ty) !== 'rock') continue;
      const cx = tx * tilePx + tilePx / 2 - 0.5;
      const cy = ty * tilePx + tilePx / 2;
      const radius = tilePx * 0.42;
      const inside = (x: number, y: number): boolean => {
        const dx = x - cx;
        const dy = (y - cy) * 1.15;
        const a = Math.atan2(dy, dx);
        const wobble =
          1 + 0.12 * Math.sin(a * 3 + tx * 1.7 + ty) + 0.08 * Math.sin(a * 5 + ty * 2.3);
        return Math.hypot(dx, dy) <= radius * wobble;
      };
      const x0 = tx * tilePx - 2;
      const y0 = ty * tilePx - 2;
      const size = tilePx + 4;
      for (let y = y0; y < y0 + size; y++) {
        for (let x = x0; x < x0 + size; x++) {
          if (!inside(x, y) && inside(x - 2, y - 2) && tileOf(x, y) !== 'water')
            put(x, y, SHADOW, 0.35);
        }
      }
      for (let y = y0; y < y0 + size; y++) {
        for (let x = x0; x < x0 + size; x++) {
          if (inside(x, y)) {
            // Light falls from the upper left: shade by position across the boulder, with a little grit.
            const lit = (cx - x) * 0.55 + (cy - y) * 0.8 + (hash(x, y, 7) - 0.5) * 3;
            const step =
              lit > radius * 0.55 ? 3 : lit > -radius * 0.1 ? 2 : lit > -radius * 0.6 ? 1 : 0;
            put(x, y, ROCK[step] ?? ROCK[1]);
          } else if (inside(x + 1, y) || inside(x - 1, y) || inside(x, y + 1) || inside(x, y - 1)) {
            put(x, y, INK);
          }
        }
      }
    }
  }
  return px;
}

/** Glints on the water: short bright dashes that drift and step four times a second. */
export function drawWaterGlints(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  map: GameMap,
  time: number,
): void {
  const ts = vp.tileSize;
  const step = Math.floor(time * 4);
  ctx.fillStyle = '#9fd8f2';
  for (let ty = 0; ty < map.height; ty++) {
    for (let tx = 0; tx < map.width; tx++) {
      if (terrainAt(map, tx, ty) !== 'water') continue;
      for (let k = 0; k < 2; k++) {
        const phase = Math.floor(hash(tx, ty, 10 + k) * 8);
        if ((step + phase) % 8 >= 5) continue;
        const gx = 3 + Math.floor(hash(tx, ty, 20 + k) * (ts - 8)) + (((step + phase) % 8) >> 1);
        const gy = 3 + Math.floor(hash(tx, ty, 30 + k) * (ts - 6));
        ctx.fillRect(
          Math.round(vp.originX + tx * ts + gx),
          Math.round(vp.originY + ty * ts + gy),
          2,
          1,
        );
      }
    }
  }
}
