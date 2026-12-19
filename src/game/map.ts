/**
 * The battlefield tile grid and terrain queries.
 * Pure data (no Canvas or DOM), so the simulation and its tests run headless.
 */
import { WORLD_SCALE } from './defs';

export type Terrain = 'grass' | 'water' | 'rock';

export interface GameMap {
  width: number;
  height: number;
  /** Row-major: tile (x, y) is `tiles[y * width + x]`. */
  tiles: Terrain[];
}

export const terrainAt = (map: GameMap, x: number, y: number): Terrain | undefined => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  return ix >= 0 && iy >= 0 && ix < map.width && iy < map.height
    ? map.tiles[iy * map.width + ix]
    : undefined;
};

/** Whether a ground unit can stand on `(x, y)`. */
export const walkable = (map: GameMap, x: number, y: number): boolean =>
  terrainAt(map, x, y) === 'grass';

/**
 * A small deterministic test map, portrait-shaped like a phone screen: grass,
 * a river across the middle with two fords, and a few rock outcrops kept clear
 * of the river and fords. Same seed, same map.
 */
export function testMap(width = 12, height = 20, seed = 1): GameMap {
  let s = seed >>> 0 || 1;
  const random = (): number => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
  const tiles: Terrain[] = new Array<Terrain>(width * height).fill('grass');
  const set = (x: number, y: number, t: Terrain): void => {
    if (x >= 0 && y >= 0 && x < width && y < height) tiles[y * width + x] = t;
  };
  const riverBand = new Set<number>();

  let ry = Math.floor(height / 2);
  for (let x = 0; x < width; x++) {
    if (random() < 0.3) ry += random() < 0.5 ? -1 : 1;
    ry = Math.max(3, Math.min(height - 4, ry));
    for (let dy = -1; dy <= 2; dy++) {
      const y = ry + dy;
      if (y >= 0 && y < height) riverBand.add(y * width + x);
    }
    const ford =
      Math.abs(x - Math.floor(width / 3)) <= 1 || Math.abs(x - Math.floor((2 * width) / 3)) <= 1;
    if (!ford) {
      set(x, ry, 'water');
      set(x, ry + 1, 'water');
    }
  }
  const mapRef: GameMap = { width, height, tiles };
  for (let i = 0; i < Math.round((width * height) / 80); i++) {
    const cx = Math.floor(random() * width);
    const cy = Math.floor(random() * height);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = cx + dx;
        const ty = cy + dy;
        if (
          random() < 0.7 &&
          !riverBand.has(ty * width + tx) &&
          terrainAt(mapRef, tx, ty) === 'grass'
        ) {
          set(tx, ty, 'rock');
        }
      }
    }
  }
  return mapRef;
}

/** Scale a `12x20` base-grid terrain rect `[x0..x1, y0..y1]` (inclusive) into a `(width, height)` map. */
function fillScaledRect(
  tiles: Terrain[],
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  t: Terrain,
): void {
  const sx = width / 12;
  const sy = height / 20;
  const rx0 = Math.max(0, Math.floor(x0 * sx));
  const ry0 = Math.max(0, Math.floor(y0 * sy));
  const rx1 = Math.min(width - 1, Math.ceil((x1 + 1) * sx) - 1);
  const ry1 = Math.min(height - 1, Math.ceil((y1 + 1) * sy) - 1);
  for (let y = ry0; y <= ry1; y++) {
    for (let x = rx0; x <= rx1; x++) {
      tiles[y * width + x] = t;
    }
  }
}

/**
 * Symmetric S-curve obstacle map used by pathfinding corner-slide stress tests.
 */
export function levelOneMap(scale = WORLD_SCALE.map): { readonly map: GameMap } {
  const width = Math.round(WORLD_SCALE.baseWidth * scale);
  const height = Math.round(WORLD_SCALE.baseHeight * scale);
  const tiles: Terrain[] = new Array<Terrain>(width * height).fill('grass');

  fillScaledRect(tiles, width, height, 4, 6, 11, 7, 'rock');
  fillScaledRect(tiles, width, height, 5, 6, 10, 6, 'water');
  fillScaledRect(tiles, width, height, 0, 12, 7, 13, 'rock');
  fillScaledRect(tiles, width, height, 1, 13, 6, 13, 'water');

  return { map: { width, height, tiles } };
}
