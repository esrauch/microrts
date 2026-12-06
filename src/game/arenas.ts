/**
 * 32x50 portrait arena generators for the Fleeing HQ Walker:
 * - Standard Salvage Arena (HQ at bottom, guaranteed >= N fuel near HQ + risky outer derelicts)
 * - Last Stand Arena (HQ centered in a 4-front fortress)
 * - Day/Night Siege Arena
 * - Magma Surge Arena (central low basin periodically warns & floods)
 * - Act Boss Arena (exit locked until Boss defeated)
 */
import { MAP_HEIGHT, MAP_WIDTH } from './defs';
import type { GameMap, Terrain } from './map';
import type { ArenaGimmick } from './run';
import type { RectZone, Vec2 } from './types';

export interface DerelictSeed {
  readonly x: number;
  readonly y: number;
  readonly oreTotal: number;
  readonly nearHq: boolean;
}

export interface ArenaLayout {
  readonly map: GameMap;
  readonly hqPos: Vec2;
  readonly derelicts: readonly DerelictSeed[];
  readonly spawnPoints: readonly Vec2[];
  readonly magmaBasin: RectZone | null;
}

function setRect(
  tiles: Terrain[],
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  t: Terrain,
): void {
  const rx0 = Math.max(0, Math.floor(x0));
  const ry0 = Math.max(0, Math.floor(y0));
  const rx1 = Math.min(w - 1, Math.floor(x1));
  const ry1 = Math.min(h - 1, Math.floor(y1));
  for (let y = ry0; y <= ry1; y++) {
    for (let x = rx0; x <= rx1; x++) {
      tiles[y * w + x] = t;
    }
  }
}

/**
 * Generate a 32x50 arena layout for the given gimmick and fuel requirement.
 * Guarantees all derelicts, HQ Walker, and spawn points sit on walkable grass,
 * and near-HQ derelicts always supply >= `fuelRequired` Ore.
 */
export function buildArenaLayout(
  gimmick: ArenaGimmick,
  fuelRequired: number,
  seed: number,
): ArenaLayout {
  const w = MAP_WIDTH; // 32
  const h = MAP_HEIGHT; // 50
  const tiles: Terrain[] = new Array<Terrain>(w * h).fill('grass');

  // Ensure near-HQ fuel is always comfortably >= fuelRequired (e.g. +10 margin).
  const safeBudget = Math.max(40, fuelRequired + 10);
  const nearEach = Math.ceil(safeBudget / 2 / 5) * 5;
  const outerEach = 35;

  if (gimmick === 'last-stand') {
    // Center fortress with rock canyon walls on West/East and North/South choke funnels.
    setRect(tiles, w, h, 0, 14, 4, 35, 'rock');
    setRect(tiles, w, h, 0, 16, 2, 33, 'water');
    setRect(tiles, w, h, 27, 14, 31, 35, 'rock');
    setRect(tiles, w, h, 29, 16, 31, 33, 'water');
    setRect(tiles, w, h, 5, 14, 8, 15, 'rock');
    setRect(tiles, w, h, 23, 14, 26, 15, 'rock');
    setRect(tiles, w, h, 5, 34, 8, 35, 'rock');
    setRect(tiles, w, h, 23, 34, 26, 35, 'rock');

    return {
      map: { width: w, height: h, tiles },
      hqPos: { x: 16, y: 25 },
      derelicts: [
        { x: 10.5, y: 21.5, oreTotal: nearEach, nearHq: true },
        { x: 21.5, y: 28.5, oreTotal: nearEach, nearHq: true },
        { x: 16, y: 8.5, oreTotal: outerEach, nearHq: false },
        { x: 16, y: 41.5, oreTotal: outerEach, nearHq: false },
      ],
      spawnPoints: [
        { x: 8, y: 2.5 },
        { x: 24, y: 2.5 },
        { x: 8, y: 47.5 },
        { x: 24, y: 47.5 },
      ],
      magmaBasin: null,
    };
  }

  if (gimmick === 'magma-surge') {
    // Central low magma basin (y = 17..29, x = 6..25) with high-ground ridges on flanks.
    setRect(tiles, w, h, 0, 18, 2, 28, 'rock');
    setRect(tiles, w, h, 29, 18, 31, 28, 'rock');
    setRect(tiles, w, h, 13, 10, 18, 12, 'rock');

    return {
      map: { width: w, height: h, tiles },
      hqPos: { x: 16, y: 41.5 },
      derelicts: [
        { x: 8.5, y: 34.5, oreTotal: nearEach, nearHq: true },
        { x: 23.5, y: 34.5, oreTotal: nearEach, nearHq: true },
        // Risky basin derelicts (big Ore payout, but magma floods the basin!)
        { x: 11.5, y: 23, oreTotal: outerEach + 15, nearHq: false },
        { x: 20.5, y: 23, oreTotal: outerEach + 15, nearHq: false },
      ],
      spawnPoints: [
        { x: 6, y: 3 },
        { x: 16, y: 2.5 },
        { x: 26, y: 3 },
      ],
      magmaBasin: { x0: 6, y0: 17, x1: 25, y1: 29 },
    };
  }

  if (gimmick === 'boss') {
    // Open boss arena with two flank cover pillars.
    setRect(tiles, w, h, 0, 20, 3, 28, 'rock');
    setRect(tiles, w, h, 28, 20, 31, 28, 'rock');
    setRect(tiles, w, h, 0, 22, 1, 26, 'water');
    setRect(tiles, w, h, 30, 22, 31, 26, 'water');

    return {
      map: { width: w, height: h, tiles },
      hqPos: { x: 16, y: 41.5 },
      derelicts: [
        // Optional bonus salvage wrecks during Boss fight
        { x: 7.5, y: 32, oreTotal: 30, nearHq: true },
        { x: 24.5, y: 32, oreTotal: 30, nearHq: true },
      ],
      spawnPoints: [
        { x: 6, y: 4 },
        { x: 16, y: 4 },
        { x: 26, y: 4 },
      ],
      magmaBasin: null,
    };
  }

  // Standard & Day/Night arenas: varied rock/water chokes with clear lanes.
  const variant = Math.abs(seed) % 2;
  if (variant === 0) {
    // Asymmetric twin chokepoints
    setRect(tiles, w, h, 0, 24, 9, 26, 'rock');
    setRect(tiles, w, h, 1, 25, 7, 25, 'water');
    setRect(tiles, w, h, 22, 14, 31, 16, 'rock');
    setRect(tiles, w, h, 24, 15, 30, 15, 'water');
  } else {
    // Center island rock with dual side valleys
    setRect(tiles, w, h, 12, 18, 19, 22, 'rock');
    setRect(tiles, w, h, 14, 19, 17, 21, 'water');
    setRect(tiles, w, h, 0, 30, 4, 32, 'rock');
    setRect(tiles, w, h, 27, 30, 31, 32, 'rock');
  }

  return {
    map: { width: w, height: h, tiles },
    hqPos: { x: 16, y: 41.5 },
    derelicts: [
      { x: 8.5, y: 35.5, oreTotal: nearEach, nearHq: true },
      { x: 23.5, y: 35.5, oreTotal: nearEach, nearHq: true },
      { x: 9.5, y: 12.5, oreTotal: outerEach, nearHq: false },
      { x: 23.5, y: 24.5, oreTotal: outerEach, nearHq: false },
    ],
    spawnPoints: [
      { x: 6, y: 3 },
      { x: 16, y: 2.5 },
      { x: 26, y: 3 },
    ],
    magmaBasin: null,
  };
}

/**
 * Generate a 32x50 physical Y-fork terrain for the in-universe route choice screen.
 */
export function buildForkMap(): GameMap {
  const w = MAP_WIDTH;
  const h = MAP_HEIGHT;
  const tiles: Terrain[] = new Array<Terrain>(w * h).fill('grass');
  // Canyon walls along edges and a rock wedge splitting the road into Left & Right lanes.
  setRect(tiles, w, h, 0, 0, 3, h - 1, 'rock');
  setRect(tiles, w, h, w - 4, 0, w - 1, h - 1, 'rock');
  setRect(tiles, w, h, 0, 0, 1, h - 1, 'water');
  setRect(tiles, w, h, w - 2, 0, w - 1, h - 1, 'water');
  // Central Y-fork rock island splitting the north lanes (y = 2..20, x = 13..18).
  setRect(tiles, w, h, 13, 2, 18, 20, 'rock');
  setRect(tiles, w, h, 14, 4, 17, 17, 'water');
  return { width: w, height: h, tiles };
}
