import { describe, expect, it } from 'vitest';
import {
  carveCircle,
  carveHorizontalJet,
  clearDirty,
  createTerrainGrid,
  fillRect,
  getCell,
  isHazard,
  isSolid,
  pourRubblePile,
  shatterGlassCircle,
} from '../src/game/terrain_grid';
import {
  MAT_AIR,
  MAT_GLASS,
  MAT_LAVA,
  MAT_REINFORCED,
  MAT_RUBBLE,
  MAT_SOFT,
  MAT_STEEL,
} from '../src/game/types';

describe('terrain_grid destructible bitmap', () => {
  it('enforces material carving tiers: power=1 carves SOFT/GLASS/RUBBLE, power=2 adds REINFORCED, STEEL is indestructible', () => {
    const grid = createTerrainGrid(120, 80);
    fillRect(grid, 10, 20, 20, 20, MAT_SOFT);
    fillRect(grid, 35, 20, 20, 20, MAT_REINFORCED);
    fillRect(grid, 60, 20, 20, 20, MAT_STEEL);
    fillRect(grid, 85, 20, 20, 20, MAT_GLASS);
    clearDirty(grid);

    // Power 1 blast hits SOFT & GLASS, leaves REINFORCED & STEEL intact
    const removedSoft = carveCircle(grid, 20, 30, 8, 1);
    const removedReinfWeak = carveCircle(grid, 45, 30, 8, 1);
    const removedSteelWeak = carveCircle(grid, 70, 30, 8, 1);
    const removedGlass = carveCircle(grid, 95, 30, 8, 1);

    expect(removedSoft).toBeGreaterThan(100);
    expect(removedGlass).toBeGreaterThan(100);
    expect(removedReinfWeak).toBe(0);
    expect(removedSteelWeak).toBe(0);
    expect(getCell(grid, 20, 30)).toBe(MAT_AIR);
    expect(getCell(grid, 45, 30)).toBe(MAT_REINFORCED);
    expect(getCell(grid, 70, 30)).toBe(MAT_STEEL);
    expect(grid.dirty).not.toBeNull();

    // Power 2 blast shatters REINFORCED, still cannot touch STEEL
    const removedReinfStrong = carveCircle(grid, 45, 30, 8, 2);
    const removedSteelStrong = carveCircle(grid, 70, 30, 8, 2);
    expect(removedReinfStrong).toBeGreaterThan(100);
    expect(removedSteelStrong).toBe(0);
    expect(getCell(grid, 45, 30)).toBe(MAT_AIR);
    expect(getCell(grid, 70, 30)).toBe(MAT_STEEL);
  });

  it('carves horizontal Burna-Jet tunnels through SOFT and GLASS without damaging STEEL', () => {
    const grid = createTerrainGrid(100, 60);
    fillRect(grid, 30, 10, 24, 40, MAT_SOFT);
    fillRect(grid, 54, 10, 10, 40, MAT_STEEL);
    const removed = carveHorizontalJet(grid, 28, 30, 1, 30, 8);
    expect(removed).toBeGreaterThan(200);
    expect(getCell(grid, 40, 30)).toBe(MAT_AIR);
    expect(getCell(grid, 58, 30)).toBe(MAT_STEEL);
  });

  it('shatters GLASS cleanly without touching adjacent SOFT', () => {
    const grid = createTerrainGrid(80, 60);
    fillRect(grid, 20, 20, 20, 10, MAT_GLASS);
    fillRect(grid, 20, 30, 20, 10, MAT_SOFT);
    const removed = shatterGlassCircle(grid, 30, 25, 14);
    expect(removed).toBeGreaterThan(80);
    expect(getCell(grid, 30, 25)).toBe(MAT_AIR);
    expect(getCell(grid, 30, 34)).toBe(MAT_SOFT);
  });

  it('pours cellular rubble piles into walkable ramps and solidifies LAVA trenches into walkable RUBBLE crust', () => {
    const grid = createTerrainGrid(120, 80);
    fillRect(grid, 0, 50, 40, 30, MAT_SOFT);
    fillRect(grid, 40, 56, 40, 24, MAT_LAVA);
    fillRect(grid, 80, 50, 40, 30, MAT_SOFT);

    expect(isHazard(grid, 60, 58)).toBe(true);
    const res = pourRubblePile(grid, 60, 54, 420, 42);
    expect(res.placed).toBeGreaterThan(200);
    expect(res.lavaPlugged).toBeGreaterThan(15);

    // Check cooled walkable rubble crust formed over the lava surface
    let rubbleCount = 0;
    for (let x = 44; x <= 76; x++) {
      for (let y = 42; y <= 60; y++) {
        if (getCell(grid, x, y) === MAT_RUBBLE) rubbleCount += 1;
      }
    }
    expect(rubbleCount).toBeGreaterThan(200);
    expect(isSolid(grid, 60, 55)).toBe(true);
  });
});
