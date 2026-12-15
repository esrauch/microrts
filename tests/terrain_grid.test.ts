import { describe, expect, it } from 'vitest';
import {
  buildIndoorJunk,
  carveCircle,
  carveHorizontalJet,
  carveVerticalDrill,
  clearDirty,
  createTerrainGrid,
  fillRect,
  getCell,
  hasLineOfSight,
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

    expect(carveCircle(grid, 20, 30, 8, 1)).toBeGreaterThan(100);
    expect(carveCircle(grid, 95, 30, 8, 1)).toBeGreaterThan(100);
    expect(carveCircle(grid, 45, 30, 8, 1)).toBe(0);
    expect(carveCircle(grid, 70, 30, 8, 1)).toBe(0);
    expect(grid.dirty).not.toBeNull();

    expect(carveCircle(grid, 45, 30, 8, 2)).toBeGreaterThan(100);
    expect(carveCircle(grid, 70, 30, 8, 2)).toBe(0);
    expect(getCell(grid, 45, 30)).toBe(MAT_AIR);
    expect(getCell(grid, 70, 30)).toBe(MAT_STEEL);
  });

  it('carves horizontal Burna-Basher tunnels and stops on STEEL/REINFORCED', () => {
    const grid = createTerrainGrid(100, 60);
    fillRect(grid, 30, 10, 24, 40, MAT_SOFT);
    fillRect(grid, 54, 10, 10, 40, MAT_STEEL);
    const res = carveHorizontalJet(grid, 28, 30, 1, 30, 8);
    expect(res.removed).toBeGreaterThan(200);
    expect(res.hitHard).toBe(true);
    expect(getCell(grid, 40, 30)).toBe(MAT_AIR);
    expect(getCell(grid, 58, 30)).toBe(MAT_STEEL);
  });

  it('carves vertical Stompa-Drill shafts and detects STEEL stop layers', () => {
    const grid = createTerrainGrid(80, 80);
    fillRect(grid, 10, 20, 60, 20, MAT_SOFT);
    fillRect(grid, 10, 40, 60, 10, MAT_STEEL);
    const res = carveVerticalDrill(grid, 40, 20, 8, 24);
    expect(res.removed).toBeGreaterThan(200);
    expect(res.hitHard).toBe(true);
    expect(getCell(grid, 40, 30)).toBe(MAT_AIR);
    expect(getCell(grid, 40, 44)).toBe(MAT_STEEL);
  });

  it('shatters GLASS and checks line-of-sight through AIR/GLASS vs solid walls', () => {
    const grid = createTerrainGrid(100, 40);
    fillRect(grid, 40, 5, 10, 30, MAT_GLASS);
    expect(hasLineOfSight(grid, 10, 20, 80, 20)).toBe(true);
    fillRect(grid, 60, 5, 10, 30, MAT_SOFT);
    expect(hasLineOfSight(grid, 10, 20, 80, 20)).toBe(false);
    expect(shatterGlassCircle(grid, 45, 20, 14)).toBeGreaterThan(80);
    expect(getCell(grid, 45, 20)).toBe(MAT_AIR);
  });

  it('pours deterministic cellular rubble ramps and quenches LAVA trenches into flush RUBBLE bridges', () => {
    const grid = createTerrainGrid(140, 80);
    fillRect(grid, 0, 50, 40, 30, MAT_SOFT);
    fillRect(grid, 40, 58, 60, 22, MAT_LAVA);
    fillRect(grid, 100, 50, 40, 30, MAT_SOFT);

    expect(isHazard(grid, 70, 60)).toBe(true);
    const res = pourRubblePile(grid, 70, 58, 880, 42);
    expect(res.placed).toBeGreaterThan(400);
    expect(res.lavaPlugged).toBeGreaterThan(40);
    expect(isSolid(grid, 70, 56)).toBe(true);
  });

  it('builds indoor JUNK flush bridges over lava/gaps and walkable 45° ramps under ceilings', () => {
    // 1) Bridge mode over indoor lava under a steel ceiling (8x4 tiles of 42px)
    const bridgeGrid = createTerrainGrid(42 * 6, 42 * 4);
    fillRect(bridgeGrid, 0, 0, 42 * 6, 42, MAT_STEEL); // indoor ceiling (row 0)
    fillRect(bridgeGrid, 0, 42 * 3, 42 * 2, 42, MAT_SOFT); // cols 0..1 floor (row 3)
    fillRect(bridgeGrid, 42 * 2, 42 * 3, 42 * 2, 42, MAT_LAVA); // cols 2..3 lava (row 3)
    fillRect(bridgeGrid, 42 * 4, 42 * 3, 42 * 2, 42, MAT_SOFT); // cols 4..5 floor (row 3)

    const bRes = buildIndoorJunk(bridgeGrid, 1, 2, 42, 1);
    expect(bRes.kind).toBe('bridge');
    expect(bRes.placed).toBeGreaterThan(200);
    expect(bRes.lavaPlugged).toBeGreaterThan(20);
    expect(getCell(bridgeGrid, 42 * 2 + 20, 42 * 3 + 4)).toBe(MAT_RUBBLE);
    // Steel ceiling untouched
    expect(getCell(bridgeGrid, 42 * 2 + 20, 20)).toBe(MAT_STEEL);

    // 2) Ramp mode on solid floor rising up to a wall under a ceiling
    const rampGrid = createTerrainGrid(42 * 6, 42 * 4);
    fillRect(rampGrid, 0, 0, 42 * 6, 20, MAT_STEEL); // indoor ceiling
    fillRect(rampGrid, 0, 42 * 3, 42 * 6, 42, MAT_STEEL); // row 3 floor
    const rRes = buildIndoorJunk(rampGrid, 1, 2, 42, 1);
    expect(rRes.kind).toBe('ramp');
    expect(rRes.placed).toBeGreaterThan(200);
    expect(getCell(rampGrid, 42 * 2 + 20, 42 * 3 - 20)).toBe(MAT_RUBBLE);
  });
});
