import { describe, expect, it } from 'vitest';
import { buildArenaLayout, buildForkMap } from '../src/game/arenas';
import { terrainAt, testMap, walkable } from '../src/game/map';
import type { ArenaGimmick } from '../src/game/run';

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

describe('HQ Walker arena layouts', () => {
  const gimmicks: ArenaGimmick[] = ['standard', 'last-stand', 'day-night', 'magma-surge', 'boss'];

  it.each(gimmicks)('places HQ, derelicts, and spawns on walkable grass for %s', (gimmick) => {
    const fuelReq = 70;
    const layout = buildArenaLayout(gimmick, fuelReq, 3);
    expect(walkable(layout.map, layout.hqPos.x, layout.hqPos.y)).toBe(true);
    for (const d of layout.derelicts) {
      expect(walkable(layout.map, d.x, d.y)).toBe(true);
    }
    for (const sp of layout.spawnPoints) {
      expect(walkable(layout.map, sp.x, sp.y)).toBe(true);
    }
    if (gimmick !== 'boss') {
      const nearOre = layout.derelicts
        .filter((d) => d.nearHq)
        .reduce((acc, d) => acc + d.oreTotal, 0);
      expect(nearOre).toBeGreaterThanOrEqual(fuelReq);
    }
  });

  it('builds a walkable Y-fork map for route choices', () => {
    const fork = buildForkMap();
    expect(walkable(fork, 16, 36)).toBe(true);
    expect(walkable(fork, 8.5, 16)).toBe(true);
    expect(walkable(fork, 23.5, 16)).toBe(true);
  });
});
