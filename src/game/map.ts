/**
 * The battlefield: a grid of tiles plus structured Level 1 pad/node layouts.
 * Pure data (no Canvas or DOM), so the simulation and its tests run headless.
 */
import { WORLD_SCALE } from './defs';
import type { BuildingKind, PadKind, PadOwner } from './types';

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
  readonly resourceKind: 'ore' | 'core' | null;
  /** Pre-built starting building on this pad, if any. */
  readonly initialBuilding?: BuildingKind;
}

export interface NodeSeed {
  readonly kind: 'ore' | 'core';
  readonly x: number;
  readonly y: number;
  /** Index into `pads` if this node is tied to a resource/neutral pad. */
  readonly padIndex: number | null;
}

export interface LevelLayout {
  readonly map: GameMap;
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
 * Level 1: symmetric portrait S-curve battlefield (no HQ), parameterized by
 * `scale` (`WORLD_SCALE.map`, default `2` -> `22x40` tiles).
 * - Player base in the bottom-left corner, enemy base in the top-right corner.
 * - Low-ground neutral resource pad right outside each base (bottom-right & top-left).
 * - Two rock/water ridges force an S-shaped path through the middle.
 */
export function levelOneMap(scale = WORLD_SCALE.map): LevelLayout {
  const width = Math.round(WORLD_SCALE.baseWidth * scale);
  const height = Math.round(WORLD_SCALE.baseHeight * scale);
  const sx = width / 12;
  const sy = height / 20;
  const tiles: Terrain[] = new Array<Terrain>(width * height).fill('grass');

  // Upper S-curve barrier (design x = 4..11, y = 6..7): rock rim with water chasm core.
  fillScaledRect(tiles, width, height, 4, 6, 11, 7, 'rock');
  fillScaledRect(tiles, width, height, 5, 6, 10, 6, 'water');

  // Lower S-curve barrier (design x = 0..7, y = 12..13): 180° rotational mirror.
  fillScaledRect(tiles, width, height, 0, 12, 7, 13, 'rock');
  fillScaledRect(tiles, width, height, 1, 13, 6, 13, 'water');

  const sp = (x: number, y: number): { x: number; y: number } => ({ x: x * sx, y: y * sy });

  const pads: PadSeed[] = [
    // Player base (bottom-left corner)
    {
      kind: 'production',
      owner: 'player',
      ...sp(1.8, 15.5),
      resourceKind: null,
      initialBuilding: 'barracks',
    }, // 0: starting Barracks
    { kind: 'production', owner: 'player', ...sp(4.2, 15.5), resourceKind: null }, // 1: open prod pad
    {
      kind: 'resource',
      owner: 'player',
      ...sp(4.5, 17.6),
      resourceKind: 'ore',
      initialBuilding: 'refinery',
    }, // 2: starting Ore Depot
    { kind: 'resource', owner: 'player', ...sp(1.8, 18.2), resourceKind: 'core' }, // 3: unbuilt Core pad behind base
    { kind: 'defense', owner: 'player', ...sp(6.8, 15.4), resourceKind: null }, // 4: base exit defense
    { kind: 'defense', owner: 'player', ...sp(9.2, 13.4), resourceKind: null }, // 5: east bend defense

    // Enemy base (top-right corner, 180° rotational mirror)
    {
      kind: 'production',
      owner: 'enemy',
      ...sp(10.2, 4.5),
      resourceKind: null,
      initialBuilding: 'barracks',
    }, // 6: starting Barracks
    { kind: 'production', owner: 'enemy', ...sp(7.8, 4.5), resourceKind: null }, // 7: open prod pad
    {
      kind: 'resource',
      owner: 'enemy',
      ...sp(7.5, 2.4),
      resourceKind: 'ore',
      initialBuilding: 'refinery',
    }, // 8: starting Ore Depot
    { kind: 'resource', owner: 'enemy', ...sp(10.2, 1.8), resourceKind: 'core' }, // 9: unbuilt Core pad behind base
    { kind: 'defense', owner: 'enemy', ...sp(5.2, 4.6), resourceKind: null }, // 10: base exit defense
    { kind: 'defense', owner: 'enemy', ...sp(2.8, 6.6), resourceKind: null }, // 11: west bend defense

    // Low-ground neutral resource pads right outside each base (Resource or Tower only)
    { kind: 'neutral', owner: 'neutral', ...sp(9.6, 16.8), resourceKind: 'ore' }, // 12: player natural (bottom-right)
    { kind: 'neutral', owner: 'neutral', ...sp(2.4, 3.2), resourceKind: 'ore' }, // 13: enemy natural (top-left)
  ];

  const nodes: NodeSeed[] = [
    { kind: 'ore', ...sp(4.5, 19.0), padIndex: 2 },
    { kind: 'core', ...sp(1.8, 18.2), padIndex: 3 },
    { kind: 'ore', ...sp(7.5, 1.0), padIndex: 8 },
    { kind: 'core', ...sp(10.2, 1.8), padIndex: 9 },
    { kind: 'ore', ...sp(10.5, 18.2), padIndex: 12 },
    { kind: 'ore', ...sp(1.5, 1.8), padIndex: 13 },
  ];

  return {
    map: { width, height, tiles },
    pads,
    nodes,
  };
}

/**
 * Two-Front Last Stand: center-base survival defense map, parameterized by
 * `scale` (`WORLD_SCALE.map`, default `2` -> `22x40` tiles).
 */
export function lastStandMap(scale = WORLD_SCALE.map): LevelLayout {
  const width = Math.round(WORLD_SCALE.baseWidth * scale);
  const height = Math.round(WORLD_SCALE.baseHeight * scale);
  const sx = width / 12;
  const sy = height / 20;
  const tiles: Terrain[] = new Array<Terrain>(width * height).fill('grass');

  // West and East flank canyon walls framing the center fortress (design y = 6..13).
  fillScaledRect(tiles, width, height, 0, 6, 1, 13, 'rock');
  fillScaledRect(tiles, width, height, 0, 7, 0, 12, 'water');
  fillScaledRect(tiles, width, height, 10, 6, 11, 13, 'rock');
  fillScaledRect(tiles, width, height, 11, 7, 11, 12, 'water');

  // Funnel cheeks narrowing the North (y=6) and South (y=13) entrances.
  fillScaledRect(tiles, width, height, 2, 6, 2, 6, 'rock');
  fillScaledRect(tiles, width, height, 9, 6, 9, 6, 'rock');
  fillScaledRect(tiles, width, height, 2, 13, 2, 13, 'rock');
  fillScaledRect(tiles, width, height, 9, 13, 9, 13, 'rock');

  const sp = (x: number, y: number): { x: number; y: number } => ({ x: x * sx, y: y * sy });

  const pads: PadSeed[] = [
    // Center player base
    {
      kind: 'production',
      owner: 'player',
      ...sp(3.8, 9.8),
      resourceKind: null,
      initialBuilding: 'barracks',
    }, // 0: starting Barracks
    { kind: 'production', owner: 'player', ...sp(8.2, 9.8), resourceKind: null }, // 1: open prod pad
    {
      kind: 'resource',
      owner: 'player',
      ...sp(6.0, 10.6),
      resourceKind: 'ore',
      initialBuilding: 'refinery',
    }, // 2: starting Ore Depot
    { kind: 'resource', owner: 'player', ...sp(6.0, 8.2), resourceKind: 'core' }, // 3: unbuilt Core pad

    // 4 defense pads guarding the North & South chokepoints
    { kind: 'defense', owner: 'player', ...sp(4.0, 6.4), resourceKind: null }, // 4: NW defense
    { kind: 'defense', owner: 'player', ...sp(8.0, 6.4), resourceKind: null }, // 5: NE defense
    { kind: 'defense', owner: 'player', ...sp(4.0, 13.6), resourceKind: null }, // 6: SW defense
    { kind: 'defense', owner: 'player', ...sp(8.0, 13.6), resourceKind: null }, // 7: SE defense

    // 2 risky forward neutral resource pads outside the chokepoints
    { kind: 'neutral', owner: 'neutral', ...sp(2.4, 3.2), resourceKind: 'ore' }, // 8: North Ore
    { kind: 'neutral', owner: 'neutral', ...sp(9.6, 16.8), resourceKind: 'core' }, // 9: South Core
  ];

  const nodes: NodeSeed[] = [
    { kind: 'ore', ...sp(6.0, 12.1), padIndex: 2 },
    { kind: 'core', ...sp(6.0, 8.2), padIndex: 3 },
    { kind: 'ore', ...sp(1.5, 2.0), padIndex: 8 },
    { kind: 'core', ...sp(9.6, 16.8), padIndex: 9 },
  ];

  return {
    map: { width, height, tiles },
    pads,
    nodes,
  };
}
