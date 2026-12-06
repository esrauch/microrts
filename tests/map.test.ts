import { describe, expect, it } from 'vitest';
import { allowedBuildingsForPad } from '../src/game/defs';
import { lastStandMap, levelOneMap, terrainAt, testMap, walkable } from '../src/game/map';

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

describe('Level 1 layout', () => {
  it('places all pads and resource nodes on walkable grass and restricts forward pads', () => {
    const layout = levelOneMap();
    for (const pad of layout.pads) {
      expect(walkable(layout.map, pad.x, pad.y)).toBe(true);
      if (pad.kind === 'neutral') {
        const allowed = allowedBuildingsForPad(pad);
        expect(allowed).not.toContain('barracks');
        expect(allowed).not.toContain('factory');
        expect(allowed).toContain('tower');
      }
    }
    for (const node of layout.nodes) {
      expect(walkable(layout.map, node.x, node.y)).toBe(true);
    }
  });

  it('Last Stand map places all center-base & forward pads on walkable grass', () => {
    const layout = lastStandMap();
    expect(layout.pads.filter((p) => p.kind === 'defense').length).toBe(4);
    for (const pad of layout.pads) {
      expect(walkable(layout.map, pad.x, pad.y)).toBe(true);
    }
    for (const node of layout.nodes) {
      expect(walkable(layout.map, node.x, node.y)).toBe(true);
    }
  });
});
