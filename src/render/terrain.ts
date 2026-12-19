/**
 * StarCraft: Remastered–inspired procedural 2D terrain with world-anchored
 * heightfield normal-mapped lighting, ambient occlusion, and rich materiality:
 * - Warm Badlands ochre dirt, cracked earth, erosion rills, worn crawler ruts,
 *   and muted olive scrub blended via multi-octave fBm (no flat contour blobs).
 * - Sculpted 3D-lit cliff mesas (`rock`) with stratified sedimentary ledges,
 *   diagonal fracture crevices, sunlit upper-left rims, fallen base talus
 *   rubble, and soft ambient-occlusion cast shadows.
 * - Carved multi-step shorelines (`water`) with wet dark rims, depth shading,
 *   and animated world-anchored foam & wave crests.
 * - Deterministic per-tile doodads (shaded scrub bushes, scorched craters,
 *   boulders, weathered steel hull plates) that scroll smoothly with zero pop.
 */
import { type GameMap, terrainAt } from '../game/map';
import type { Viewport } from './viewport';

type Rgb = readonly [number, number, number];

const clampByte = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

const mix = (a: Rgb, b: Rgb, t: number): Rgb => {
  const k = t < 0 ? 0 : t > 1 ? 1 : t;
  return [
    clampByte(a[0] + (b[0] - a[0]) * k),
    clampByte(a[1] + (b[1] - a[1]) * k),
    clampByte(a[2] + (b[2] - a[2]) * k),
  ];
};

const hex = (h: number): Rgb => [(h >> 16) & 255, (h >> 8) & 255, h & 255];

// SC:R Badlands sunlit / cool-shadow palette (muted ground so team units pop)
const GRASS_DARK = hex(0x323f22);
const GRASS_MID = hex(0x4b5c30);
const GRASS_LIT = hex(0x697a42);

const DIRT_DARK = hex(0x453724);
const DIRT_MID = hex(0x6d5a3d);
const DIRT_LIT = hex(0x947e59);
const CRACK_DARK = hex(0x302619);

const CLIFF_CAP_DARK = hex(0x5b5040);
const CLIFF_CAP_MID = hex(0x7c6f5a);
const CLIFF_CAP_LIT = hex(0xb09f82);

const CLIFF_WALL_DARK = hex(0x2a231c);
const CLIFF_WALL_MID = hex(0x5c4f3e);
const CLIFF_WALL_LIT = hex(0x8c7b62);

const WATER_DEEP = hex(0x13324b);
const WATER_MID = hex(0x1e4c6e);
const WATER_SHALLOW = hex(0x2c6b8c);
const SHORE_MUD = hex(0x4a3b28);
const SHORE_WET = hex(0x1f3644);
const SHORE_FOAM = hex(0x8bc6e3);

const SCRUB_DARK = hex(0x253218);
const SCRUB_MID = hex(0x3c5026);
const SCRUB_LIT = hex(0x617a3e);
const METAL_DARK = hex(0x343a44);
const METAL_MID = hex(0x555e6b);
const METAL_LIT = hex(0x7c8796);
const INK = hex(0x161412);
const SHADOW: Rgb = [14, 16, 20];

// Global upper-left sun direction (matches 60° unit sprite baker)
const SUN_X = -0.58;
const SUN_Y = -0.64;
const SUN_Z = 0.5;

/** Deterministic integer hash of a pixel or tile, `0..1`. */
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

/** 2-octave world-anchored fBm, `0..1`. */
function fbm(x: number, y: number, cell: number, salt: number): number {
  return valueNoise(x, y, cell, salt) * 0.65 + valueNoise(x, y, cell * 0.45, salt + 17) * 0.35;
}

/**
 * Shade a base albedo using a heightfield normal `(nx, ny, nz)` against the
 * warm upper-left sun and cool ambient shadow.
 */
function shadeSurface(dark: Rgb, mid: Rgb, lit: Rgb, nx: number, ny: number, nz: number): Rgb {
  const invLen = 1 / Math.hypot(nx, ny, nz);
  const ndl = (nx * SUN_X + ny * SUN_Y + nz * SUN_Z) * invLen;
  // Map ndl in [-0.4 .. 0.95] smoothly through dark -> mid -> lit
  if (ndl >= 0.48) {
    return mix(mid, lit, (ndl - 0.48) / 0.44);
  }
  return mix(dark, mid, (ndl + 0.15) / 0.63);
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
    px[o] = clampByte((px[o] ?? 0) * (1 - alpha) + c[0] * alpha);
    px[o + 1] = clampByte((px[o + 1] ?? 0) * (1 - alpha) + c[1] * alpha);
    px[o + 2] = clampByte((px[o + 2] ?? 0) * (1 - alpha) + c[2] * alpha);
    px[o + 3] = 255;
  };

  const tileOf = (x: number, y: number): ReturnType<typeof terrainAt> =>
    terrainAt(map, Math.floor(x / tilePx), Math.floor(y / tilePx));

  const isRock = (tx: number, ty: number): boolean => terrainAt(map, tx, ty) === 'rock';

  // --- 1. Base Ground: Normal-mapped SC:R Badlands earth, erosion rills & olive scrub ---
  const roadCenterPx = (map.width * tilePx) / 2;
  const roadHalfPx = tilePx * 7.0;

  const groundHeight = (x: number, wy: number, roadShift: number): number => {
    const macro = fbm(x, wy, tilePx * 2.8, 1);
    const fine = valueNoise(x, wy, 4.5, 9);
    // Subtle twin crawler tread ruts recessed into the climb highway
    const rutL = Math.abs(x - (roadCenterPx + roadShift - tilePx * 4.3));
    const rutR = Math.abs(x - (roadCenterPx + roadShift + tilePx * 4.3));
    let rut = 0;
    if (rutL < 3.5 || rutR < 3.5) {
      rut = -0.22 * (Math.abs((wy >> 1) % 3) === 0 ? 1.3 : 0.7);
    }
    return macro * 0.75 + fine * 0.25 + rut;
  };

  // Precompute 1-row-ahead height buffer so groundHeight runs once per pixel (3x faster).
  const rowW = w + 1;
  let curH = new Float32Array(rowW);
  let nxtH = new Float32Array(rowW);
  const fillH = (buf: Float32Array, wy: number, roadShift: number): void => {
    for (let x = 0; x < rowW; x++) buf[x] = groundHeight(x, wy, roadShift);
  };
  let curShift = (valueNoise(0, yBase - wyOffset, tilePx * 9, 31) - 0.5) * tilePx * 3.0;
  fillH(curH, yBase - wyOffset, curShift);

  for (let ly = 0; ly < h; ly++) {
    const y = yBase + ly;
    const wy = y - wyOffset;
    const roadShift = curShift;
    const nextShift = (valueNoise(0, wy + 1, tilePx * 9, 31) - 0.5) * tilePx * 3.0;
    fillH(nxtH, wy + 1, nextShift);

    for (let x = 0; x < w; x++) {
      // Finite-difference micro-relief normal from cached row buffers
      const hc = curH[x] ?? 0;
      const hx = curH[x + 1] ?? hc;
      const hy = nxtH[x] ?? hc;
      const nx = (hc - hx) * 4.2;
      const ny = (hc - hy) * 4.2;
      const nz = 1.0;

      // Smooth organic blend between Badlands ochre dirt and olive-khaki scrub grass
      const distFromRoad = Math.abs(x - (roadCenterPx + roadShift));
      const edgeNoise = (fbm(x, wy, tilePx * 2.1, 32) - 0.5) * tilePx * 3.8;
      const roadFactor = Math.max(
        0,
        Math.min(1, 1 - (distFromRoad + edgeNoise - roadHalfPx) / (tilePx * 2.4)),
      );
      const dryPocket = Math.max(0, (fbm(x, wy, tilePx * 3.8, 12) - 0.54) * 3.0);
      const dirtWeight = Math.min(1, Math.max(roadFactor, dryPocket));

      const dirtCol = shadeSurface(DIRT_DARK, DIRT_MID, DIRT_LIT, nx, ny, nz);
      const grassCol = shadeSurface(GRASS_DARK, GRASS_MID, GRASS_LIT, nx, ny, nz);
      let col = mix(grassCol, dirtCol, dirtWeight);

      // Subtle dry-earth cracks on sunlit dirt patches
      if (dirtWeight > 0.55) {
        const crackN = valueNoise(x, wy, 9, 27);
        if (Math.abs(crackN - 0.5) < 0.022) {
          col = mix(col, CRACK_DARK, 0.45);
        }
      }

      // Fine mineral grit / micro-speckle
      const grit = hash(x, wy, 3);
      if (grit < 0.08) col = mix(col, DIRT_DARK, 0.22);
      else if (grit > 0.94) col = mix(col, DIRT_LIT, 0.22);

      put(x, y, col);
    }
    const tmp = curH;
    curH = nxtH;
    nxtH = tmp;
    curShift = nextShift;
  }

  // --- 2. World-anchored SC:R ground doodads (bushes, craters, rubble, steel plates) ---
  for (let ty = rowStart; ty < rowStart + rowCount; ty++) {
    const wty = ty - worldRowOffset;
    for (let tx = 0; tx < map.width; tx++) {
      if (terrainAt(map, tx, ty) !== 'grass') continue;
      if (isRock(tx, ty - 1)) continue;

      const r = hash(tx, wty, 41);
      const bx = tx * tilePx + 4 + Math.floor(hash(tx, wty, 42) * (tilePx - 8));
      const by = ty * tilePx + 4 + Math.floor(hash(tx, wty, 43) * (tilePx - 8));

      if (r < 0.09) {
        // Shaded Badlands scrub bush with soft AO shadow
        for (let sx = -2; sx <= 3; sx++) put(bx + sx, by + 2, SHADOW, 0.34);
        for (let sx = -1; sx <= 2; sx++) put(bx + sx, by + 3, SHADOW, 0.2);
        put(bx - 1, by - 1, SCRUB_LIT);
        put(bx, by - 1, SCRUB_LIT);
        put(bx + 1, by - 1, SCRUB_MID);
        put(bx - 2, by, SCRUB_LIT);
        put(bx - 1, by, SCRUB_MID);
        put(bx, by, SCRUB_LIT);
        put(bx + 1, by, SCRUB_MID);
        put(bx + 2, by, SCRUB_DARK);
        put(bx - 2, by + 1, SCRUB_DARK);
        put(bx - 1, by + 1, SCRUB_MID);
        put(bx, by + 1, SCRUB_DARK);
        put(bx + 1, by + 1, SCRUB_DARK);
        put(bx + 2, by + 1, SCRUB_DARK);
      } else if (r < 0.15) {
        // Scorched artillery crater (recessed dark center, warm sunlit lower-right lip)
        put(bx - 1, by - 1, CRACK_DARK, 0.6);
        put(bx, by - 1, CRACK_DARK, 0.7);
        put(bx + 1, by - 1, DIRT_DARK, 0.5);
        put(bx - 1, by, CRACK_DARK, 0.75);
        put(bx, by, INK, 0.55);
        put(bx + 1, by, DIRT_DARK, 0.7);
        put(bx + 2, by, DIRT_LIT, 0.65);
        put(bx, by + 1, DIRT_LIT, 0.7);
        put(bx + 1, by + 1, CLIFF_CAP_LIT, 0.6);
      } else if (r < 0.175 && Math.abs(tx - map.width / 2) < 6) {
        // Weathered riveted steel deck plate half-buried in the climb road
        for (let py = 0; py < 5; py++) {
          for (let px0 = 0; px0 < 6; px0++) {
            const hi = py === 0 || px0 === 0;
            const lo = py === 4 || px0 === 5;
            put(bx + px0 - 3, by + py - 2, lo ? METAL_DARK : hi ? METAL_LIT : METAL_MID, 0.9);
          }
        }
        put(bx - 2, by - 1, INK);
        put(bx + 1, by - 1, INK);
        put(bx - 2, by + 1, INK);
        put(bx + 1, by + 1, INK);
      } else if (r < 0.34) {
        // Small sun-lit rock pebble or dry tuft
        if (hash(tx, wty, 44) < 0.45) {
          put(bx + 1, by + 1, SHADOW, 0.3);
          put(bx, by, CLIFF_CAP_LIT);
          put(bx + 1, by, CLIFF_CAP_MID);
          put(bx, by + 1, CLIFF_WALL_MID);
        } else {
          put(bx, by, GRASS_LIT);
          put(bx, by + 1, GRASS_DARK);
        }
      }
    }
  }

  // --- 3. Water: Carved wet shoreline banks, depth gradient & foam ---
  for (let ly = 0; ly < h; ly++) {
    const y = yBase + ly;
    const wy = y - wyOffset;
    for (let x = 0; x < w; x++) {
      if (tileOf(x, y) !== 'water') continue;
      let shoreDist = 6;
      for (let d = 1; d <= 5 && shoreDist === 6; d++) {
        if (
          tileOf(x + d, y) !== 'water' ||
          tileOf(x - d, y) !== 'water' ||
          tileOf(x, y + d) !== 'water' ||
          tileOf(x, y - d) !== 'water'
        ) {
          shoreDist = d;
        }
      }
      const ripple = fbm(x, wy, tilePx * 0.9, 5);
      if (shoreDist === 1) {
        put(x, y, SHORE_MUD);
      } else if (shoreDist === 2) {
        put(x, y, SHORE_WET);
      } else if (shoreDist === 3) {
        const foam = valueNoise(x, wy, 4.5, 6);
        put(x, y, foam > 0.56 ? SHORE_FOAM : WATER_SHALLOW);
      } else if (shoreDist === 4) {
        put(x, y, mix(WATER_MID, WATER_SHALLOW, ripple));
      } else {
        put(x, y, mix(WATER_DEEP, WATER_MID, ripple));
      }
    }
  }

  // --- 4. Sculpted SC:R Towering Cliff Mesas (`rock`) (~2x Trooper height on south faces) ---
  // Include 2-tile vertical margin so tall 2-tile cliff faces & deep base shadows stay seamless.
  const tyMin = Math.max(0, rowStart - 2);
  const tyMax = Math.min(map.height - 1, rowStart + rowCount + 1);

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

    const jag = Math.floor(fbm(x, wy, 5.5, 61) * 3.2);
    if (!nRock && ly < jag) return false;
    if (!sRock && tilePx - 1 - ly < Math.floor(jag * 0.55)) return false;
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
      const nRock = isRock(tx, ty - 1);
      const sRock = isRock(tx, ty + 1);
      // True if the rock tile directly below us is the south-most cliff face (2-tile tall SC1 wall!)
      const aboveSouthFace = sRock && !isRock(tx, ty + 2);
      const x0 = tx * tilePx;
      const y0 = ty * tilePx;

      // Deep grounded cast shadow from towering cliff onto lower ground (south & east)
      for (let py = 0; py < tilePx + 8; py++) {
        for (let px0 = 0; px0 < tilePx + 6; px0++) {
          const x = x0 + px0;
          const y = y0 + py;
          if (inCliff(x, y) || tileOf(x, y) === 'water') continue;
          if (inCliff(x - 1, y - 1) || inCliff(x - 2, y - 2) || inCliff(x - 2, y - 3)) {
            put(x, y, SHADOW, 0.46);
          } else if (inCliff(x - 3, y - 4) || inCliff(x - 4, y - 5)) {
            put(x, y, SHADOW, 0.28);
          } else if (inCliff(x - 4, y - 6) || inCliff(x - 5, y - 7)) {
            put(x, y, SHADOW, 0.14);
          }
        }
      }

      // Scattered fallen scree/rubble boulders at the foot of south-facing cliffs
      if (!sRock) {
        for (let k = 0; k < 3; k++) {
          const rx = x0 + 2 + Math.floor(hash(tx * 7 + k, wty, 71) * (tilePx - 4));
          const ry = y0 + tilePx + Math.floor(hash(tx * 7 + k, wty, 72) * 4);
          if (tileOf(rx, ry) === 'water') continue;
          put(rx, ry, CLIFF_WALL_LIT);
          put(rx + 1, ry, CLIFF_WALL_MID);
          put(rx, ry + 1, CLIFF_WALL_DARK);
          put(rx + 1, ry + 1, CLIFF_WALL_DARK);
        }
      }

      // Paint normal-mapped cliff plateau & towering ~28-32px stratified vertical cliff wall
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

          if (!nIn || !sIn || !wIn || !eIn) {
            put(x, y, INK);
            continue;
          }

          // Determine if this pixel belongs to the towering south-facing SC1 cliff wall:
          // - On a 2+ tile deep cliff, the wall starts halfway down the row above (`aboveSouthFace`)
          //   and continues all the way through the bottom row (`!sRock`), totaling ~26-28px tall!
          // - On a 1-tile thin ridge (`!nRock && !sRock`), the wall takes the lower ~11px.
          const ridgeJag = Math.floor(fbm(x, wy, 6, 62) * 3.0);
          let wallY = -1;
          let totalWallH = 26;
          if (aboveSouthFace) {
            const wallStartPy = Math.round(tilePx * 0.35) + ridgeJag;
            if (py >= wallStartPy) {
              wallY = py - wallStartPy;
              totalWallH = tilePx - wallStartPy + tilePx;
            }
          } else if (!sRock) {
            if (nRock) {
              // Lower half of the towering 2-tile SC1 cliff face
              const upperStart = Math.round(tilePx * 0.35) + ridgeJag;
              wallY = tilePx - upperStart + py;
              totalWallH = tilePx - upperStart + tilePx;
            } else {
              // Single-tile thin cliff ridge: still tall (~11px) with a narrow sunlit cap
              const wallStartPy = 4 + Math.min(2, ridgeJag);
              if (py >= wallStartPy) {
                wallY = py - wallStartPy;
                totalWallH = tilePx - wallStartPy;
              }
            }
          }

          if (wallY >= 0) {
            const strata = Math.sin(wallY * 0.72 + fbm(x, wy, 8, 63) * 2.6);
            const fissure = Math.abs(valueNoise(x + wallY * 0.55, wy * 0.45, 7, 64) - 0.5);
            if (wallY === 0 || wallY === 1) {
              // Thick sunlit sandstone cliff lip overhanging the sheer drop
              put(x, y, wallY === 0 ? CLIFF_CAP_LIT : CLIFF_CAP_MID);
            } else if (fissure < 0.05) {
              put(x, y, CLIFF_WALL_DARK);
            } else {
              const nx = (valueNoise(x + 1, wy, 5, 65) - valueNoise(x - 1, wy, 5, 65)) * 2.6;
              const ny = 0.62 - strata * 0.42;
              const nz = 0.52;
              let col = shadeSurface(CLIFF_WALL_DARK, CLIFF_WALL_MID, CLIFF_WALL_LIT, nx, ny, nz);
              // Strong ambient occlusion darkening toward the canyon floor
              const ao = Math.min(1, wallY / Math.max(1, totalWallH));
              col = mix(col, CLIFF_WALL_DARK, ao * 0.48);
              put(x, y, col);
            }
            continue;
          }

          // Sunlit plateau cap with upper-left rim bevel & normal-mapped rock facets
          if (!inCliff(x, y - 2) || !inCliff(x - 2, y)) {
            put(x, y, CLIFF_CAP_LIT);
            continue;
          }
          if (!inCliff(x + 2, y)) {
            put(x, y, CLIFF_WALL_MID);
            continue;
          }

          const pc = fbm(x, wy, 6.5, 53);
          const px1 = fbm(x + 1, wy, 6.5, 53);
          const py1 = fbm(x, wy + 1, 6.5, 53);
          let col = shadeSurface(
            CLIFF_CAP_DARK,
            CLIFF_CAP_MID,
            CLIFF_CAP_LIT,
            (pc - px1) * 5.0,
            (pc - py1) * 5.0,
            0.9,
          );
          if (Math.abs(valueNoise(x, wy, 8, 66) - 0.5) < 0.025) {
            col = mix(col, CLIFF_WALL_DARK, 0.5);
          }
          put(x, y, col);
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

/** Animated SC:R palette-cycled water glints & wave crests. */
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
        ctx.fillStyle = f === 2 ? '#c4ecff' : '#7ec2e6';
        ctx.fillRect(Math.round(vp.originX + tx * ts + gx), py, f === 2 ? 3 : 2, 1);
      }
    }
  }
}
