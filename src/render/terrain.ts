/**
 * SC1 Badlands / Red Alert-style procedural pixel-art terrain at `tilePx`
 * art pixels per tile:
 * - Warm olive-khaki scrub grass blended with ochre badlands dirt & worn
 *   crawler tread tracks along the climb road.
 * - Auto-tiled faceted cliff mesas (`rock`) with sunlit bevel rims, striated
 *   south-facing cliff walls, and grounded cast shadows.
 * - Stepped eroded mud/stone shorelines (`water`) with depth bands and
 *   animated palette-cycled foam & wave crests.
 * - Deterministic world-anchored ground doodads (scrub bushes, craters,
 *   pebbles, weathered hull plates) so incremental scrolling never pops.
 */
import { type GameMap, terrainAt } from '../game/map';
import type { Viewport } from './viewport';

type Rgb = readonly [number, number, number];

const hex = (h: number): Rgb => [(h >> 16) & 255, (h >> 8) & 255, h & 255];

// SC1 Badlands / Red Alert muted military-ground palette (high contrast for team units)
const GRASS = [
  hex(0x364424), // deep shadow olive
  hex(0x43542c), // dark olive
  hex(0x506234), // mid olive-khaki
  hex(0x5e713c), // sunlit olive
  hex(0x708249), // dry highlight blade
] as const;

const DIRT = [
  hex(0x4a3d29), // deep rut shadow
  hex(0x5c4d35), // worn mud/earth
  hex(0x6e5d41), // badlands ochre dirt
  hex(0x7f6d4d), // sunlit dust
  hex(0x93805c), // dry gravel highlight
] as const;

const CLIFF_TOP = [
  hex(0x625a4c), // shaded mesa
  hex(0x736a5a), // mid mesa plateau
  hex(0x847a68), // sunlit mesa
  hex(0x9a8f7a), // upper-left bevel rim
] as const;

const CLIFF_FACE = [
  hex(0x28231d), // deep fissure
  hex(0x3a342b), // dark cliff wall
  hex(0x4d4539), // mid cliff facet
  hex(0x5d5446), // lit cliff ledge
] as const;

const WATER_DEEP = hex(0x163954);
const WATER_MID = hex(0x1f4f72);
const WATER_SHALLOW = hex(0x2b688c);
const SHORE_BANK = hex(0x463928);
const SHORE_WET = hex(0x1e3847);
const SHORE_FOAM = hex(0x6ea8c9);

const SCRUB_DARK = hex(0x2b381d);
const SCRUB_MID = hex(0x3e5229);
const SCRUB_LIT = hex(0x5c733a);
const METAL_DARK = hex(0x383e47);
const METAL_MID = hex(0x525a66);
const METAL_LIT = hex(0x717b88);
const INK = hex(0x15181e);
const SHADOW: Rgb = [0, 0, 0];

/** A deterministic integer hash of a pixel or tile, `0..1`. */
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

/**
 * Paint terrain rows `[rowStart .. rowStart + rowCount)` into RGBA pixels,
 * `map.width * tilePx` by `rowCount * tilePx`, hashing in world coordinates
 * (`wy = y - worldRowOffset * tilePx`) so scrolling never shifts textures.
 */
export function paintTerrainRows(
  map: GameMap,
  tilePx: number,
  rowStart: number,
  rowCount: number,
  worldRowOffset = 0,
): Uint8ClampedArray<ArrayBuffer> {
  const w = map.width * tilePx;
  const h = rowCount * tilePx;
  const yBase = rowStart * tilePx;
  const wyOffset = worldRowOffset * tilePx;
  const px = new Uint8ClampedArray(new ArrayBuffer(w * h * 4));

  const put = (x: number, y: number, c: Rgb, alpha = 1): void => {
    const ly = y - yBase;
    if (x < 0 || ly < 0 || x >= w || ly >= h) return;
    const o = (ly * w + x) * 4;
    if (alpha >= 1) {
      px[o] = c[0];
      px[o + 1] = c[1];
      px[o + 2] = c[2];
      px[o + 3] = 255;
      return;
    }
    px[o] = Math.round((px[o] ?? 0) * (1 - alpha) + c[0] * alpha);
    px[o + 1] = Math.round((px[o + 1] ?? 0) * (1 - alpha) + c[1] * alpha);
    px[o + 2] = Math.round((px[o + 2] ?? 0) * (1 - alpha) + c[2] * alpha);
    px[o + 3] = 255;
  };

  const tileOf = (x: number, y: number): ReturnType<typeof terrainAt> =>
    terrainAt(map, Math.floor(x / tilePx), Math.floor(y / tilePx));

  const isRock = (tx: number, ty: number): boolean => terrainAt(map, tx, ty) === 'rock';

  // --- 1. Base ground: SC1 Badlands olive scrub + ochre dirt patches + central crawler road ---
  const roadCenterPx = (map.width * tilePx) / 2;
  const roadHalfPx = tilePx * 7.2;

  for (let ly = 0; ly < h; ly++) {
    const y = yBase + ly;
    const wy = y - wyOffset;
    // Gentle organic meander for the central dirt climb highway
    const roadShift = (valueNoise(0, wy, tilePx * 9, 31) - 0.5) * tilePx * 3.2;

    for (let x = 0; x < w; x++) {
      const broad = valueNoise(x, wy, tilePx * 3.2, 1);
      const med = valueNoise(x, wy, tilePx * 1.1, 2);
      const grain = hash(x, wy, 3);
      // Crisp 2x2 checkerboard pixel dither at dirt/grass transitions (classic RA/SC1 look)
      const bayer = ((x ^ wy) & 1) * 0.04;

      const distFromRoad = Math.abs(x - (roadCenterPx + roadShift));
      const roadEdgeNoise = (valueNoise(x, wy, tilePx * 1.6, 32) - 0.5) * tilePx * 2.2;
      const inRoad = distFromRoad + roadEdgeNoise < roadHalfPx;

      // Dirt patches appear along the central road and in dry badlands pockets
      const dirtSignal = (inRoad ? 0.68 : 0.25) + broad * 0.42 + (med - 0.5) * 0.25 + bayer;
      const useDirt = dirtSignal > 0.72;

      if (useDirt) {
        let shade = broad < 0.36 ? 1 : broad > 0.66 ? 3 : 2;
        // Faint twin crawler tread ruts running up the highway
        const rutDistL = Math.abs(x - (roadCenterPx + roadShift - tilePx * 4.4));
        const rutDistR = Math.abs(x - (roadCenterPx + roadShift + tilePx * 4.4));
        if (inRoad && (rutDistL < 4 || rutDistR < 4)) {
          if (Math.abs((wy >> 1) % 3) === 0) shade -= 1;
        }
        if (grain < 0.1) shade -= 1;
        else if (grain > 0.92) shade += 1;
        put(x, y, DIRT[Math.max(0, Math.min(DIRT.length - 1, shade))] ?? DIRT[2]);
      } else {
        let shade = broad < 0.36 ? 1 : broad > 0.64 ? 3 : 2;
        if (med < 0.28) shade -= 1;
        if (grain < 0.11) shade -= 1;
        else if (grain > 0.93) shade += 1;
        put(x, y, GRASS[Math.max(0, Math.min(GRASS.length - 1, shade))] ?? GRASS[2]);
      }
    }
  }

  // --- 2. World-anchored SC1/RA ground doodads on walkable grass/dirt ---
  for (let ty = rowStart; ty < rowStart + rowCount; ty++) {
    const wty = ty - worldRowOffset;
    for (let tx = 0; tx < map.width; tx++) {
      if (terrainAt(map, tx, ty) !== 'grass') continue;
      // Keep doodads off immediate cliff-shadow strips directly south of rocks
      if (isRock(tx, ty - 1)) continue;

      const r = hash(tx, wty, 41);
      const bx = tx * tilePx + 3 + Math.floor(hash(tx, wty, 42) * (tilePx - 6));
      const by = ty * tilePx + 3 + Math.floor(hash(tx, wty, 43) * (tilePx - 6));

      if (r < 0.085) {
        // SC1/RA scrub bush cluster (6x4 lit from top-left + grounded drop shadow)
        for (let sx = -1; sx <= 3; sx++) put(bx + sx, by + 2, SHADOW, 0.36);
        put(bx, by - 1, SCRUB_LIT);
        put(bx + 1, by - 1, SCRUB_LIT);
        put(bx - 1, by, SCRUB_LIT);
        put(bx, by, SCRUB_MID);
        put(bx + 1, by, SCRUB_LIT);
        put(bx + 2, by, SCRUB_MID);
        put(bx - 2, by + 1, SCRUB_MID);
        put(bx - 1, by + 1, SCRUB_DARK);
        put(bx, by + 1, SCRUB_MID);
        put(bx + 1, by + 1, SCRUB_DARK);
        put(bx + 2, by + 1, SCRUB_DARK);
        put(bx + 3, by + 1, SCRUB_DARK);
      } else if (r < 0.145) {
        // Small shell crater (dark center, sunlit lower-right lip)
        put(bx, by, DIRT[0]);
        put(bx + 1, by, DIRT[0]);
        put(bx, by + 1, DIRT[1]);
        put(bx + 1, by + 1, DIRT[3]);
        put(bx - 1, by, DIRT[1]);
        put(bx + 2, by + 1, DIRT[4]);
      } else if (r < 0.17 && Math.abs(tx - map.width / 2) < 6) {
        // Occasional weathered imperial deck plate embedded in the climb road
        for (let py = 0; py < 4; py++) {
          for (let px0 = 0; px0 < 5; px0++) {
            const edge = py === 0 || px0 === 0;
            const dark = py === 3 || px0 === 4;
            put(bx + px0 - 2, by + py - 1, dark ? METAL_DARK : edge ? METAL_LIT : METAL_MID);
          }
        }
        put(bx - 1, by, INK);
        put(bx + 1, by + 1, INK);
      } else if (r < 0.32) {
        // Crisp 2px grass tuft or pebble
        const isPebble = hash(tx, wty, 44) < 0.35;
        if (isPebble) {
          put(bx, by, CLIFF_TOP[2]);
          put(bx + 1, by + 1, CLIFF_FACE[1]);
        } else {
          put(bx, by, GRASS[4]);
          put(bx, by + 1, GRASS[0]);
        }
      }
    }
  }

  // --- 3. Water: depth bands + stepped RA/SC1 eroded shoreline bank + foam ---
  for (let ly = 0; ly < h; ly++) {
    const y = yBase + ly;
    const wy = y - wyOffset;
    for (let x = 0; x < w; x++) {
      if (tileOf(x, y) !== 'water') continue;
      const n = valueNoise(x, wy, tilePx * 1.2, 5);
      // Distance in pixels to nearest non-water tile (up to 4px)
      let shoreDist = 5;
      for (let d = 1; d <= 4 && shoreDist === 5; d++) {
        if (
          tileOf(x + d, y) !== 'water' ||
          tileOf(x - d, y) !== 'water' ||
          tileOf(x, y + d) !== 'water' ||
          tileOf(x, y - d) !== 'water'
        ) {
          shoreDist = d;
        }
      }
      if (shoreDist === 1) {
        put(x, y, SHORE_BANK);
      } else if (shoreDist === 2) {
        put(x, y, SHORE_WET);
      } else if (shoreDist === 3) {
        const foam = valueNoise(x, wy, 4, 6) > 0.52;
        put(x, y, foam ? SHORE_FOAM : WATER_SHALLOW);
      } else if (shoreDist === 4) {
        put(x, y, n < 0.45 ? WATER_MID : WATER_SHALLOW);
      } else {
        put(x, y, n < 0.46 ? WATER_DEEP : WATER_MID);
      }
    }
  }

  // --- 4. Auto-tiled SC1/RA Organic Faceted Cliff Mesas (`rock`) ---
  const tyMin = Math.max(0, rowStart - 1);
  const tyMax = Math.min(map.height - 1, rowStart + rowCount);
  const faceH = Math.max(6, Math.round(tilePx * 0.42)); // 7px stepped south-facing cliff wall

  // Organic rock perimeter mask: insets exposed edges by 0..3px using world-anchored noise
  // so mesas read as natural carved Badlands rock instead of flat boxes.
  const inCliff = (x: number, y: number): boolean => {
    const tx = Math.floor(x / tilePx);
    const ty = Math.floor(y / tilePx);
    if (!isRock(tx, ty)) return false;
    const lx = x - tx * tilePx;
    const ly = y - ty * tilePx;
    const wy = y - wyOffset;
    const nRock = isRock(tx, ty - 1);
    const sRock = isRock(tx, ty + 1);
    const wRock = isRock(tx - 1, ty);
    const eRock = isRock(tx + 1, ty);

    const jag = Math.floor(valueNoise(x, wy, 5, 61) * 3.2);
    if (!nRock && ly < jag) return false;
    if (!sRock && tilePx - 1 - ly < Math.floor(jag * 0.7)) return false;
    if (!wRock && lx < jag) return false;
    if (!eRock && tilePx - 1 - lx < jag) return false;
    if (!nRock && !wRock && lx + ly < 4 + jag) return false;
    if (!nRock && !eRock && tilePx - 1 - lx + ly < 4 + jag) return false;
    if (!sRock && !wRock && lx + (tilePx - 1 - ly) < 3 + jag) return false;
    if (!sRock && !eRock && tilePx - 1 - lx + (tilePx - 1 - ly) < 3 + jag) return false;
    return true;
  };

  for (let ty = tyMin; ty <= tyMax; ty++) {
    const wty = ty - worldRowOffset;
    for (let tx = 0; tx < map.width; tx++) {
      if (!isRock(tx, ty)) continue;
      const sRock = isRock(tx, ty + 1);
      const x0 = tx * tilePx;
      const y0 = ty * tilePx;

      // Grounded cast shadow offset +2,+2 from cliff silhouette onto non-water ground
      for (let py = 0; py < tilePx + 3; py++) {
        for (let px0 = 0; px0 < tilePx + 3; px0++) {
          const x = x0 + px0;
          const y = y0 + py;
          if (!inCliff(x, y) && inCliff(x - 2, y - 2) && tileOf(x, y) !== 'water') {
            put(x, y, SHADOW, 0.36);
          }
        }
      }

      // Paint faceted cliff mesa + stepped south rock wall + crisp perimeter outline
      for (let py = 0; py < tilePx; py++) {
        const y = y0 + py;
        const wy = y - wyOffset;
        for (let px0 = 0; px0 < tilePx; px0++) {
          const x = x0 + px0;
          if (!inCliff(x, y)) continue;

          const nIn = inCliff(x, y - 1);
          const sIn = inCliff(x, y + 1);
          const wIn = inCliff(x - 1, y);
          const eIn = inCliff(x + 1, y);

          // Crisp 1px perimeter outline
          if (!nIn || !sIn || !wIn || !eIn) {
            put(x, y, INK);
            continue;
          }

          // South-facing stepped vertical cliff wall when exposed on the south edge
          const jagS = Math.floor(valueNoise(x, wy, 6, 62) * 2);
          if (!sRock && py >= tilePx - faceH - jagS) {
            const wallY = py - (tilePx - faceH - jagS);
            const crack = hash((x + wallY) >> 1, wty, 51);
            const striation = valueNoise(x, wy * 0.45, 4, 52);
            if (wallY === 0) {
              put(x, y, CLIFF_FACE[3]);
            } else if (crack < 0.18) {
              put(x, y, CLIFF_FACE[0]);
            } else {
              const shade = wallY >= faceH - 2 ? 1 : striation > 0.54 ? 2 : 1;
              put(x, y, CLIFF_FACE[shade] ?? CLIFF_FACE[1]);
            }
            continue;
          }

          // Upper-left sunlit bevel highlight on exposed north/west rims
          if (!inCliff(x, y - 2) || !inCliff(x - 2, y)) {
            put(x, y, CLIFF_TOP[3]);
            continue;
          }
          // East shaded bevel
          if (!inCliff(x + 2, y)) {
            put(x, y, CLIFF_FACE[2]);
            continue;
          }

          // Mesa plateau top surface with faceted rock cracks & grit
          const facet = valueNoise(x, wy, tilePx * 0.85, 53);
          const grit = hash(x, wy, 54);
          let shade = facet > 0.62 ? 2 : facet < 0.34 ? 0 : 1;
          if (grit < 0.08) shade = Math.max(0, shade - 1);
          else if (grit > 0.93) shade = Math.min(3, shade + 1);
          put(x, y, CLIFF_TOP[shade] ?? CLIFF_TOP[1]);
        }
      }
    }
  }

  return px;
}

/** Paint the full still terrain into RGBA pixels, `map.width * tilePx` by `map.height * tilePx`. */
export function paintTerrain(
  map: GameMap,
  tilePx: number,
  worldRowOffset = 0,
): Uint8ClampedArray<ArrayBuffer> {
  return paintTerrainRows(map, tilePx, 0, map.height, worldRowOffset);
}

/** Animated SC1/RA palette-cycled water glints & wave crests. */
export function drawWaterGlints(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  map: GameMap,
  time: number,
  worldRowOffset = 0,
  subPx = 0,
): void {
  const ts = vp.tileSize;
  const step = Math.floor(time * 4);
  for (let ty = 0; ty < map.height; ty++) {
    const wty = ty - worldRowOffset;
    for (let tx = 0; tx < map.width; tx++) {
      if (terrainAt(map, tx, ty) !== 'water') continue;
      for (let k = 0; k < 2; k++) {
        const phase = Math.floor(hash(tx, wty, 10 + k) * 8);
        const f = (step + phase) % 8;
        if (f >= 5) continue;
        const gx = 3 + Math.floor(hash(tx, wty, 20 + k) * (ts - 8)) + (f >> 1);
        const gy = 3 + Math.floor(hash(tx, wty, 30 + k) * (ts - 6));
        const py = Math.round(vp.originY + ty * ts + gy + subPx);
        if (py < vp.originY || py >= vp.originY + map.height * ts) continue;
        ctx.fillStyle = f === 2 ? '#b8e8ff' : '#7ec2e6';
        ctx.fillRect(Math.round(vp.originX + tx * ts + gx), py, f === 2 ? 3 : 2, 1);
      }
    }
  }
}
