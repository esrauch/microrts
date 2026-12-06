/**
 * The battlefield: a grid of tiles plus structured Level 1 pad/node layouts.
 * Pure data (no Canvas or DOM), so the simulation and its tests run headless.
 */
import type { PadKind, PadOwner, Vec2 } from './types';

export type Terrain = 'grass' | 'water' | 'rock';

export interface GameMap {
  width: number;
  height: number;
  /** Row-major: tile (x, y) is `tiles[y * width + x]`. */
  tiles: Terrain[];
}

export interface PadSeed {
  readonly kind: PadKind;
  readonly owner: PadOwner;
  readonly x: number;
  readonly y: number;
}

export interface NodeSeed {
  readonly kind: 'ore' | 'core';
  readonly x: number;
  readonly y: number;
  /** Index into `pads` if this node sits on a resource pad. */
  readonly padIndex: number | null;
}

export interface LevelLayout {
  readonly map: GameMap;
  readonly playerHq: Vec2;
  readonly enemyHq: Vec2;
  readonly pads: readonly PadSeed[];
  readonly nodes: readonly NodeSeed[];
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
 * A small deterministic test map, portrait-shaped like a phone screen (every
 * level fits one screen): grass, a river across the middle with two fords, and
 * a few rock outcrops kept clear of the river and fords. Same seed, same map.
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
  const riverBand = new Set<number>();

  // A river, gently winding, with fords a third and two thirds of the way across.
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
  // Rock outcrops, kept clear of the river and fords.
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

/**
 * Level 1: a clean, symmetric 12x20 portrait base-against-base battlefield.
 * Player base sits at the bottom (near thumbs & bottom bar), enemy at the top,
 * separated by a river with two wide fords and two contested neutral pads.
 */
export function levelOneMap(): LevelLayout {
  const width = 12;
  const height = 20;
  const tiles: Terrain[] = new Array<Terrain>(width * height).fill('grass');
  const set = (x: number, y: number, t: Terrain): void => {
    if (x >= 0 && y >= 0 && x < width && y < height) tiles[y * width + x] = t;
  };

  // River across rows 9 and 10, with two 2-tile wide fords at x=3..4 and x=7..8.
  for (let x = 0; x < width; x++) {
    const isFord = (x >= 3 && x <= 4) || (x >= 7 && x <= 8);
    if (!isFord) {
      set(x, 9, 'water');
      set(x, 10, 'water');
    }
  }

  // Symmetric rock cover on the center-flanks (leaving wide lanes around all pads).
  for (const [rx, ry] of [
    [0, 12],
    [0, 13],
    [11, 6],
    [11, 7],
    [5, 8],
    [6, 11],
  ] as const) {
    set(rx, ry, 'rock');
  }

  const pads: PadSeed[] = [
    // Player pads (bottom)
    { kind: 'production', owner: 'player', x: 2.5, y: 15.5 },
    { kind: 'production', owner: 'player', x: 5.5, y: 15.0 },
    { kind: 'defense', owner: 'player', x: 3.5, y: 13.0 },
    { kind: 'defense', owner: 'player', x: 8.5, y: 13.0 },
    { kind: 'resource', owner: 'player', x: 10.5, y: 15.5 }, // index 4

    // Enemy pads (top, mirrored)
    { kind: 'production', owner: 'enemy', x: 9.5, y: 4.5 },
    { kind: 'production', owner: 'enemy', x: 6.5, y: 5.0 },
    { kind: 'defense', owner: 'enemy', x: 8.5, y: 7.0 },
    { kind: 'defense', owner: 'enemy', x: 3.5, y: 7.0 },
    { kind: 'resource', owner: 'enemy', x: 1.5, y: 4.5 }, // index 9

    // Two contested neutral pads flanking the river crossings
    { kind: 'neutral', owner: 'neutral', x: 1.5, y: 8.0 },
    { kind: 'neutral', owner: 'neutral', x: 10.5, y: 12.0 },
  ];

  const nodes: NodeSeed[] = [
    // Player Ore + Core
    { kind: 'ore', x: 2.5, y: 18.0, padIndex: null },
    { kind: 'ore', x: 8.5, y: 18.0, padIndex: null },
    { kind: 'core', x: 10.5, y: 15.5, padIndex: 4 },
    // Enemy Ore + Core
    { kind: 'ore', x: 9.5, y: 2.0, padIndex: null },
    { kind: 'ore', x: 3.5, y: 2.0, padIndex: null },
    { kind: 'core', x: 1.5, y: 4.5, padIndex: 9 },
  ];

  return {
    map: { width, height, tiles },
    playerHq: { x: 5.5, y: 17.5 },
    enemyHq: { x: 6.5, y: 2.5 },
    pads,
    nodes,
  };
}
