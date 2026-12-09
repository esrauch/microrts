import { describe, expect, it } from 'vitest';
import { terrainAt, testMap, walkable } from '../src/game/map';
import { buildPrisonBreakLayout } from '../src/game/prison_break';

describe('the test map', () => {
  it('is the same for the same seed', () => {
    expect(testMap(32, 24, 7).tiles).toEqual(testMap(32, 24, 7).tiles);
  });

  it.each([1, 2, 7, 42])('seed %i keeps fords connected on foot', (seed) => {
    const map = testMap(12, 20, seed);
    expect(map.tiles.filter((t) => t === 'water').length).toBeGreaterThan(0);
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

describe('Prison Break handcrafted layout', () => {
  it('places the hero spawn, lane waypoints, outposts, cells, armory, and pickups on walkable ground', () => {
    const layout = buildPrisonBreakLayout();
    expect(walkable(layout.map, layout.heroSpawn.x, layout.heroSpawn.y)).toBe(true);
    for (const wp of layout.laneWaypoints) {
      expect(walkable(layout.map, wp.x, wp.y)).toBe(true);
    }
    for (const op of layout.outposts) {
      expect(walkable(layout.map, op.x, op.y)).toBe(true);
    }
    for (const cell of layout.cells) {
      expect(walkable(layout.map, cell.x, cell.y)).toBe(true);
    }
    for (const box of layout.armoryBoxes) {
      expect(walkable(layout.map, box.x, box.y)).toBe(true);
    }
    for (const crate of layout.pickups) {
      expect(walkable(layout.map, crate.x, crate.y)).toBe(true);
    }
  });
});
