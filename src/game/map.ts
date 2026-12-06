/**
 * The battlefield: a grid of tiles plus structured Level 1 pad/node layouts.
 * Pure data (no Canvas or DOM), so the simulation and its tests run headless.
 */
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

/**
 * Level 1: symmetric 12x20 portrait S-curve battlefield (no HQ).
 * - Player base in the bottom-left corner, enemy base in the top-right corner.
 * - Low-ground neutral resource pad right outside each base (bottom-right & top-left).
 * - Two rock/water ridges force an S-shaped path: East past the player's natural,
 *   North up the right flank, West across the center, North up the left flank past
 *   the enemy's natural, and East into the enemy base.
 */
export function levelOneMap(): LevelLayout {
  const width = 12;
  const height = 20;
  const tiles: Terrain[] = new Array<Terrain>(width * height).fill('grass');
  const set = (x: number, y: number, t: Terrain): void => {
    if (x >= 0 && y >= 0 && x < width && y < height) tiles[y * width + x] = t;
  };

  // Upper S-curve barrier (x = 4..11, y = 6..7): rock edges with a water chasm core.
  for (let x = 4; x < width; x++) {
    set(x, 6, x >= 5 && x <= 10 ? 'water' : 'rock');
    set(x, 7, 'rock');
  }
  // Lower S-curve barrier (x = 0..7, y = 12..13): 180° rotational mirror.
  for (let x = 0; x <= 7; x++) {
    set(x, 12, 'rock');
    set(x, 13, x >= 1 && x <= 6 ? 'water' : 'rock');
  }

  const pads: PadSeed[] = [
    // Player base (bottom-left corner)
    {
      kind: 'production',
      owner: 'player',
      x: 1.8,
      y: 15.5,
      resourceKind: null,
      initialBuilding: 'barracks',
    }, // 0: starting Barracks
    { kind: 'production', owner: 'player', x: 4.2, y: 15.5, resourceKind: null }, // 1: open prod pad
    {
      kind: 'resource',
      owner: 'player',
      x: 4.5,
      y: 17.6,
      resourceKind: 'ore',
      initialBuilding: 'refinery',
    }, // 2: starting Ore Depot
    { kind: 'resource', owner: 'player', x: 1.8, y: 18.2, resourceKind: 'core' }, // 3: unbuilt Core pad behind base
    { kind: 'defense', owner: 'player', x: 6.8, y: 15.4, resourceKind: null }, // 4: base exit defense
    { kind: 'defense', owner: 'player', x: 9.2, y: 13.4, resourceKind: null }, // 5: east bend defense

    // Enemy base (top-right corner, 180° rotational mirror)
    {
      kind: 'production',
      owner: 'enemy',
      x: 10.2,
      y: 4.5,
      resourceKind: null,
      initialBuilding: 'barracks',
    }, // 6: starting Barracks
    { kind: 'production', owner: 'enemy', x: 7.8, y: 4.5, resourceKind: null }, // 7: open prod pad
    {
      kind: 'resource',
      owner: 'enemy',
      x: 7.5,
      y: 2.4,
      resourceKind: 'ore',
      initialBuilding: 'refinery',
    }, // 8: starting Ore Depot
    { kind: 'resource', owner: 'enemy', x: 10.2, y: 1.8, resourceKind: 'core' }, // 9: unbuilt Core pad behind base
    { kind: 'defense', owner: 'enemy', x: 5.2, y: 4.6, resourceKind: null }, // 10: base exit defense
    { kind: 'defense', owner: 'enemy', x: 2.8, y: 6.6, resourceKind: null }, // 11: west bend defense

    // Low-ground neutral resource pads right outside each base (Resource or Tower only)
    { kind: 'neutral', owner: 'neutral', x: 9.6, y: 16.8, resourceKind: 'ore' }, // 12: player natural (bottom-right)
    { kind: 'neutral', owner: 'neutral', x: 2.4, y: 3.2, resourceKind: 'ore' }, // 13: enemy natural (top-left)
  ];

  const nodes: NodeSeed[] = [
    // Player Ore (next to Ore Depot) + Core (on rear Core pad)
    { kind: 'ore', x: 4.5, y: 19.0, padIndex: 2 },
    { kind: 'core', x: 1.8, y: 18.2, padIndex: 3 },
    // Enemy Ore (next to Ore Depot) + Core (on rear Core pad)
    { kind: 'ore', x: 7.5, y: 1.0, padIndex: 8 },
    { kind: 'core', x: 10.2, y: 1.8, padIndex: 9 },
    // Low-ground neutral resource nodes
    { kind: 'ore', x: 10.5, y: 18.2, padIndex: 12 },
    { kind: 'ore', x: 1.5, y: 1.8, padIndex: 13 },
  ];

  return {
    map: { width, height, tiles },
    pads,
    nodes,
  };
}

/**
 * Two-Front Last Stand: center-base survival defense map (12x20 portrait).
 * - Player base sits in the center with North and South chokepoints guarded by
 *   4 dedicated defense pads.
 * - Rock/water canyon walls on the east and west flanks funnel Swarm waves into
 *   the North and South approaches.
 * - Two risky forward neutral resource pads sit outside the chokepoints.
 */
export function lastStandMap(): LevelLayout {
  const width = 12;
  const height = 20;
  const tiles: Terrain[] = new Array<Terrain>(width * height).fill('grass');
  const set = (x: number, y: number, t: Terrain): void => {
    if (x >= 0 && y >= 0 && x < width && y < height) tiles[y * width + x] = t;
  };

  // West and East flank canyon walls framing the center fortress (y = 6..13).
  for (let y = 6; y <= 13; y++) {
    set(0, y, y >= 7 && y <= 12 ? 'water' : 'rock');
    set(1, y, 'rock');
    set(10, y, 'rock');
    set(11, y, y >= 7 && y <= 12 ? 'water' : 'rock');
  }
  // Funnel cheeks narrowing the North (y=5) and South (y=14) entrances to a 6-tile choke.
  for (const [rx, ry] of [
    [2, 6],
    [9, 6],
    [2, 13],
    [9, 13],
  ] as const) {
    set(rx, ry, 'rock');
  }

  const pads: PadSeed[] = [
    // Center player base
    {
      kind: 'production',
      owner: 'player',
      x: 3.8,
      y: 9.8,
      resourceKind: null,
      initialBuilding: 'barracks',
    }, // 0: starting Barracks
    { kind: 'production', owner: 'player', x: 8.2, y: 9.8, resourceKind: null }, // 1: open prod pad
    {
      kind: 'resource',
      owner: 'player',
      x: 6.0,
      y: 10.6,
      resourceKind: 'ore',
      initialBuilding: 'refinery',
    }, // 2: starting Ore Depot
    { kind: 'resource', owner: 'player', x: 6.0, y: 8.2, resourceKind: 'core' }, // 3: unbuilt Core pad

    // 4 defense pads guarding the North & South chokepoints
    { kind: 'defense', owner: 'player', x: 4.0, y: 6.4, resourceKind: null }, // 4: NW defense
    { kind: 'defense', owner: 'player', x: 8.0, y: 6.4, resourceKind: null }, // 5: NE defense
    { kind: 'defense', owner: 'player', x: 4.0, y: 13.6, resourceKind: null }, // 6: SW defense
    { kind: 'defense', owner: 'player', x: 8.0, y: 13.6, resourceKind: null }, // 7: SE defense

    // 2 risky forward neutral resource pads outside the chokepoints
    { kind: 'neutral', owner: 'neutral', x: 2.4, y: 3.2, resourceKind: 'ore' }, // 8: North Ore
    { kind: 'neutral', owner: 'neutral', x: 9.6, y: 16.8, resourceKind: 'core' }, // 9: South Core
  ];

  const nodes: NodeSeed[] = [
    // Center base Ore & Core
    { kind: 'ore', x: 6.0, y: 12.1, padIndex: 2 },
    { kind: 'core', x: 6.0, y: 8.2, padIndex: 3 },
    // Forward neutral nodes
    { kind: 'ore', x: 1.5, y: 2.0, padIndex: 8 },
    { kind: 'core', x: 9.6, y: 16.8, padIndex: 9 },
  ];

  return {
    map: { width, height, tiles },
    pads,
    nodes,
  };
}
