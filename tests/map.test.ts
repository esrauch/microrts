import { describe, expect, it } from 'vitest';
import { terrainAt, testMap, walkable } from '../src/game/map';

describe('the test map', () => {
  it('is the same for the same seed', () => {
    expect(testMap(32, 24, 7).tiles).toEqual(testMap(32, 24, 7).tiles);
  });

  it('has a river with fords, so the two corners are connected on foot', () => {
    const map = testMap();
    expect(map.tiles.filter((t) => t === 'water').length).toBeGreaterThan(0);
    // Flood-fill the walkable tiles from one corner's open ground to the other's.
    const start = map.tiles.findIndex((t) => t === 'grass');
    const seen = new Set([start]);
    const queue = [start];
    for (let q = 0; q < queue.length && q < map.tiles.length; q++) {
      const i = queue[q]!;
      const x = i % map.width;
      const y = Math.floor(i / map.width);
      for (const [nx, ny] of [
        [x + 1, y],
        [x - 1, y],
        [x, y + 1],
        [x, y - 1],
      ] as const) {
        const j = ny * map.width + nx;
        if (walkable(map, nx, ny) && !seen.has(j)) {
          seen.add(j);
          queue.push(j);
        }
      }
    }
    const grass = map.tiles.filter((t) => t === 'grass').length;
    expect(seen.size / grass).toBeGreaterThan(0.95);
  });

  it('reads off the map as nothing', () => {
    expect(terrainAt(testMap(), -1, 0)).toBeUndefined();
  });
});
