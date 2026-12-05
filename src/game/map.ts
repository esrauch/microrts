/**
 * The battlefield: a grid of tiles. Pure data (no three.js), so the simulation
 * and its tests never need a renderer.
 */

export type Terrain = 'grass' | 'water' | 'rock';

export interface GameMap {
  width: number;
  height: number;
  /** Row-major: tile (x, y) is `tiles[y * width + x]`. */
  tiles: Terrain[];
}

export const terrainAt = (map: GameMap, x: number, y: number): Terrain | undefined =>
  x >= 0 && y >= 0 && x < map.width && y < map.height ? map.tiles[y * map.width + x] : undefined;

/** Whether a ground unit can stand on (x, y). */
export const walkable = (map: GameMap, x: number, y: number): boolean =>
  terrainAt(map, x, y) === 'grass';

/**
 * A small deterministic test map, portrait-shaped like a phone screen (every
 * level fits one screen): grass, a river across the middle with two fords, and
 * a few rock outcrops. Same seed, same map.
 */
export function testMap(width = 12, height = 20, seed = 1): GameMap {
  let s = seed >>> 0 || 1;
  const random = (): number => {
    // xorshift32
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
  const tiles: Terrain[] = new Array<Terrain>(width * height).fill('grass');
  const set = (x: number, y: number, t: Terrain): void => {
    if (x >= 0 && y >= 0 && x < width && y < height) tiles[y * width + x] = t;
  };
  // A river, gently winding, with fords a third and two thirds of the way across.
  let ry = Math.floor(height / 2);
  for (let x = 0; x < width; x++) {
    if (random() < 0.3) ry += random() < 0.5 ? -1 : 1;
    ry = Math.max(3, Math.min(height - 4, ry));
    const ford =
      Math.abs(x - Math.floor(width / 3)) <= 1 || Math.abs(x - Math.floor((2 * width) / 3)) <= 1;
    if (!ford) {
      set(x, ry, 'water');
      set(x, ry + 1, 'water');
    }
  }
  // Rock outcrops, away from the river.
  for (let i = 0; i < Math.round((width * height) / 80); i++) {
    const cx = Math.floor(random() * width);
    const cy = Math.floor(random() * height);
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++)
        if (random() < 0.7 && terrainAt({ width, height, tiles }, cx + dx, cy + dy) === 'grass')
          set(cx + dx, cy + dy, 'rock');
  }
  return { width, height, tiles };
}
