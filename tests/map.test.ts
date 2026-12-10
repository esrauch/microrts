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

import { MISSION_UNIT_DEFS } from '../src/game/loadout';

describe('Prison Break (96x64 SC2 Breakout) handcrafted layout', () => {
  it('connects hero spawn, every lane waypoint, both outposts, both cell blocks, and HQ in one walkable component', () => {
    const layout = buildPrisonBreakLayout();
    const { map } = layout;
    expect(walkable(map, layout.heroSpawn.x, layout.heroSpawn.y)).toBe(true);

    // Flood-fill all walkable tiles reachable from heroSpawn
    const startIdx = Math.floor(layout.heroSpawn.y) * map.width + Math.floor(layout.heroSpawn.x);
    const seen = new Set<number>([startIdx]);
    const queue: number[] = [startIdx];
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
        if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height) continue;
        const j = ny * map.width + nx;
        if (walkable(map, nx, ny) && !seen.has(j)) {
          seen.add(j);
          queue.push(j);
        }
      }
    }

    const assertReachable = (x: number, y: number): void => {
      expect(walkable(map, x, y)).toBe(true);
      expect(seen.has(Math.floor(y) * map.width + Math.floor(x))).toBe(true);
    };

    for (const wp of layout.laneWaypoints) assertReachable(wp.x, wp.y);
    for (const op of layout.outposts) assertReachable(op.x, op.y);
    for (const cell of layout.cells) assertReachable(cell.x, cell.y);
    const hq = layout.units.find((u) => u.kind === 'prison_hq')!;
    assertReachable(hq.x, hq.y);
  });

  it('preserves authentic Breakout stealth & flanking geometry (Base 1 alley, Cell A/B windows, Ghost wall-hug)', () => {
    const layout = buildPrisonBreakLayout();
    const heroRange = MISSION_UNIT_DEFS.hero.range;
    const turretDetect = MISSION_UNIT_DEFS.turret.detectRadius ?? 8.4;
    const ravenDetect = MISSION_UNIT_DEFS.raven.detectRadius ?? 8.4;

    // 1. Base 1 NW flank alley: walkable spot (59.5, 20.5) hits left Siege Tank while OUTSIDE Base 1 Turrets!
    expect(walkable(layout.map, 59.5, 20.5)).toBe(true);
    const b1LeftTank = layout.units.find(
      (u) => u.outpostId === 'base_1' && u.kind === 'siege_tank' && u.x < 70,
    )!;
    const b1Turrets = layout.units.filter((u) => u.outpostId === 'base_1' && u.kind === 'turret');
    expect(Math.hypot(b1LeftTank.x - 59.5, b1LeftTank.y - 20.5)).toBeLessThanOrEqual(heroRange);
    for (const t of b1Turrets) {
      expect(Math.hypot(t.x - 59.5, t.y - 20.5)).toBeGreaterThan(turretDetect);
    }

    // 2. Cell Block A: front guards sit outside the rear Turret's 8.4 detection radius!
    const cellATurret = layout.units.find((u) => u.cellId === 'cell_a' && u.kind === 'turret')!;
    const cellAGuards = layout.units.filter((u) => u.cellId === 'cell_a' && u.kind !== 'turret');
    expect(cellAGuards.length).toBeGreaterThanOrEqual(3);
    for (const g of cellAGuards) {
      expect(Math.hypot(g.x - cellATurret.x, g.y - cellATurret.y)).toBeGreaterThan(turretDetect);
    }

    // 3. Cell Block B: when Raven is far-west (7.5, 50), bridge spot (23, 50) is undetected & in rifle range of Enemy Medic!
    expect(walkable(layout.map, 23.0, 50.0)).toBe(true);
    const cellBRaven = layout.units.find((u) => u.cellId === 'cell_b' && u.kind === 'raven')!;
    const cellBMedic = layout.units.find((u) => u.cellId === 'cell_b' && u.kind === 'medic')!;
    expect(Math.hypot(cellBRaven.x - 23.0, cellBRaven.y - 50.0)).toBeGreaterThan(ravenDetect);
    expect(Math.hypot(cellBMedic.x - 23.0, cellBMedic.y - 50.0)).toBeLessThanOrEqual(heroRange);

    // 4. Dominion Ghost EMP ambush: hugging the south wall (51.5, 32.5) stays > 5.6 tiles away from Ghost!
    expect(walkable(layout.map, 51.5, 32.5)).toBe(true);
    const ghost = layout.units.find((u) => u.kind === 'ghost')!;
    expect(Math.hypot(ghost.x - 51.5, ghost.y - 32.5)).toBeGreaterThan(5.6);
  });
});
