/**
 * The 32x50 portrait opening screen of a climb: the HQ Walker near the bottom,
 * a couple of rock/water chokes ahead, capture spots, and the spawn points
 * waves arrive from. New rows are generated as the climb scrolls (`sim.ts`).
 */
import { MAP_HEIGHT, MAP_WIDTH } from './defs';
import type { GameMap, Terrain } from './map';
import type { Vec2 } from './types';

export interface ArenaLayout {
  readonly map: GameMap;
  readonly hqPos: Vec2;
  /** Capture spot positions on the opening screen. */
  readonly spots: readonly Vec2[];
  readonly spawnPoints: readonly Vec2[];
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
 * The opening screen for a climb. Guarantees the HQ Walker, capture spots and
 * spawn points sit on walkable grass.
 */
export function buildClimbLayout(seed: number): ArenaLayout {
  const w = MAP_WIDTH; // 32
  const h = MAP_HEIGHT; // 50
  const tiles: Terrain[] = new Array<Terrain>(w * h).fill('grass');

  if (Math.abs(seed) % 2 === 0) {
    // Asymmetric twin chokepoints on the flanks.
    setRect(tiles, w, h, 0, 23, 9, 25, 'rock');
    setRect(tiles, w, h, 1, 24, 7, 24, 'water');
    setRect(tiles, w, h, 22, 13, 31, 15, 'rock');
    setRect(tiles, w, h, 24, 14, 30, 14, 'water');
  } else {
    // A rock island ahead with side valleys.
    setRect(tiles, w, h, 12, 17, 19, 21, 'rock');
    setRect(tiles, w, h, 14, 18, 17, 20, 'water');
    setRect(tiles, w, h, 0, 28, 4, 30, 'rock');
    setRect(tiles, w, h, 27, 28, 31, 30, 'rock');
  }

  return {
    map: { width: w, height: h, tiles },
    hqPos: { x: 16, y: 42.2 },
    spots: [
      { x: 9.0, y: 33.5 },
      { x: 23.0, y: 28.0 },
      { x: 10.5, y: 10.5 },
    ],
    spawnPoints: [
      { x: 6, y: 3 },
      { x: 16, y: 2.5 },
      { x: 26, y: 3 },
    ],
  };
}
