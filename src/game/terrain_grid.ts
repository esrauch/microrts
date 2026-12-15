/**
 * Pure 2D pixel-level destructible terrain bitmap for BREACH BOYZ.
 * Supports jagged craters, material tiers, Burna horizontal jets, and bounded
 * cellular-automata rubble pouring / lava-crust plugging with dirty-rect tracking.
 */
import { createRng } from './rng';
import {
  MAT_AIR,
  MAT_GLASS,
  MAT_LAVA,
  MAT_REINFORCED,
  MAT_RUBBLE,
  MAT_SOFT,
  MAT_STEEL,
  type TerrainGrid,
  type TerrainMat,
  type TerrainShape,
} from './types';

export function createTerrainGrid(width: number, height: number): TerrainGrid {
  const w = Math.max(16, Math.floor(width));
  const h = Math.max(16, Math.floor(height));
  return {
    width: w,
    height: h,
    cells: new Uint8Array(w * h),
    dirty: { x0: 0, y0: 0, x1: w - 1, y1: h - 1 },
    revision: 1,
  };
}

export function markDirty(grid: TerrainGrid, x0: number, y0: number, x1: number, y1: number): void {
  const cx0 = Math.max(0, Math.min(grid.width - 1, Math.floor(x0)));
  const cy0 = Math.max(0, Math.min(grid.height - 1, Math.floor(y0)));
  const cx1 = Math.max(0, Math.min(grid.width - 1, Math.ceil(x1)));
  const cy1 = Math.max(0, Math.min(grid.height - 1, Math.ceil(y1)));
  if (cx0 > cx1 || cy0 > cy1) return;
  if (!grid.dirty) {
    grid.dirty = { x0: cx0, y0: cy0, x1: cx1, y1: cy1 };
  } else {
    grid.dirty.x0 = Math.min(grid.dirty.x0, cx0);
    grid.dirty.y0 = Math.min(grid.dirty.y0, cy0);
    grid.dirty.x1 = Math.max(grid.dirty.x1, cx1);
    grid.dirty.y1 = Math.max(grid.dirty.y1, cy1);
  }
  grid.revision += 1;
}

export function clearDirty(grid: TerrainGrid): void {
  grid.dirty = null;
}

export function getCell(grid: TerrainGrid, x: number, y: number): TerrainMat {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  if (ix < 0 || ix >= grid.width) return MAT_STEEL;
  if (iy < 0) return MAT_AIR;
  if (iy >= grid.height) return MAT_LAVA;
  return grid.cells[iy * grid.width + ix] as TerrainMat;
}

export function setCell(grid: TerrainGrid, x: number, y: number, mat: TerrainMat): void {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  if (ix < 0 || ix >= grid.width || iy < 0 || iy >= grid.height) return;
  grid.cells[iy * grid.width + ix] = mat;
}

export function isSolidMat(mat: TerrainMat): boolean {
  return (
    mat === MAT_SOFT ||
    mat === MAT_REINFORCED ||
    mat === MAT_STEEL ||
    mat === MAT_GLASS ||
    mat === MAT_RUBBLE
  );
}

export function isSolid(grid: TerrainGrid, x: number, y: number): boolean {
  return isSolidMat(getCell(grid, x, y));
}

export function isHazard(grid: TerrainGrid, x: number, y: number): boolean {
  return getCell(grid, x, y) === MAT_LAVA;
}

export function isGlass(grid: TerrainGrid, x: number, y: number): boolean {
  return getCell(grid, x, y) === MAT_GLASS;
}

export function fillRect(
  grid: TerrainGrid,
  x: number,
  y: number,
  w: number,
  h: number,
  mat: TerrainMat,
): void {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(grid.width - 1, Math.floor(x + w - 1));
  const y1 = Math.min(grid.height - 1, Math.floor(y + h - 1));
  if (x0 > x1 || y0 > y1) return;
  for (let py = y0; py <= y1; py++) {
    const row = py * grid.width;
    for (let px = x0; px <= x1; px++) {
      grid.cells[row + px] = mat;
    }
  }
  markDirty(grid, x0, y0, x1, y1);
}

export function fillCircle(
  grid: TerrainGrid,
  cx: number,
  cy: number,
  r: number,
  mat: TerrainMat,
): void {
  const x0 = Math.max(0, Math.floor(cx - r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const x1 = Math.min(grid.width - 1, Math.ceil(cx + r));
  const y1 = Math.min(grid.height - 1, Math.ceil(cy + r));
  const r2 = r * r;
  for (let py = y0; py <= y1; py++) {
    const dy = py - cy;
    const row = py * grid.width;
    for (let px = x0; px <= x1; px++) {
      const dx = px - cx;
      if (dx * dx + dy * dy <= r2) {
        grid.cells[row + px] = mat;
      }
    }
  }
  markDirty(grid, x0, y0, x1, y1);
}

export function fillSlope(
  grid: TerrainGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickness: number,
  mat: TerrainMat,
): void {
  const steps = Math.max(1, Math.min(2048, Math.ceil(Math.hypot(x1 - x0, y1 - y0))));
  const halfT = Math.max(1, thickness * 0.5);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = x0 + (x1 - x0) * t;
    const cy = y0 + (y1 - y0) * t;
    fillCircle(grid, cx, cy, halfT, mat);
  }
}

export function stampTerrainShapes(grid: TerrainGrid, shapes: readonly TerrainShape[]): void {
  for (const s of shapes) {
    if (s.kind === 'rect') {
      fillRect(grid, s.x, s.y, s.w, s.h, s.mat);
    } else if (s.kind === 'circle') {
      fillCircle(grid, s.cx, s.cy, s.r, s.mat);
    } else {
      fillSlope(grid, s.x0, s.y0, s.x1, s.y1, s.thickness, s.mat);
    }
  }
}

function canCarve(mat: TerrainMat, power: 1 | 2): boolean {
  if (mat === MAT_AIR || mat === MAT_STEEL || mat === MAT_LAVA) return false;
  if (mat === MAT_REINFORCED) return power >= 2;
  return true; // SOFT, GLASS, RUBBLE
}

/**
 * Carves a slightly jagged retro pixel crater centered at (cx, cy).
 * Returns count of terrain pixels removed.
 */
export function carveCircle(
  grid: TerrainGrid,
  cx: number,
  cy: number,
  radius: number,
  power: 1 | 2,
  seed = 1337,
): number {
  const r = Math.max(2, radius);
  const x0 = Math.max(0, Math.floor(cx - r - 2));
  const y0 = Math.max(0, Math.floor(cy - r - 2));
  const x1 = Math.min(grid.width - 1, Math.ceil(cx + r + 2));
  const y1 = Math.min(grid.height - 1, Math.ceil(cy + r + 2));
  let removed = 0;

  for (let py = y0; py <= y1; py++) {
    const dy = py - cy;
    const row = py * grid.width;
    for (let px = x0; px <= x1; px++) {
      const dx = px - cx;
      const dist = Math.hypot(dx, dy);
      // Deterministic jagged rim noise (+/- 1.4px) so craters look craggy & organic
      const hash = Math.sin(px * 12.9898 + py * 78.233 + seed * 0.17) * 43758.5453;
      const jitter = (hash - Math.floor(hash) - 0.5) * 2.4;
      if (dist <= r + jitter) {
        const mat = grid.cells[row + px] as TerrainMat;
        if (canCarve(mat, power)) {
          grid.cells[row + px] = MAT_AIR;
          removed += 1;
        }
      }
    }
  }
  if (removed > 0) {
    markDirty(grid, x0 - 1, y0 - 1, x1 + 1, y1 + 1);
  }
  return removed;
}

/**
 * Shatters all connected GLASS pixels within a radius (Rokkit / Junk-Drop / Burna impact).
 */
export function shatterGlassCircle(
  grid: TerrainGrid,
  cx: number,
  cy: number,
  radius: number,
): number {
  const r = Math.max(2, radius);
  const x0 = Math.max(0, Math.floor(cx - r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const x1 = Math.min(grid.width - 1, Math.ceil(cx + r));
  const y1 = Math.min(grid.height - 1, Math.ceil(cy + r));
  const r2 = r * r;
  let removed = 0;
  for (let py = y0; py <= y1; py++) {
    const dy = py - cy;
    const row = py * grid.width;
    for (let px = x0; px <= x1; px++) {
      const dx = px - cx;
      if (dx * dx + dy * dy <= r2 && grid.cells[row + px] === MAT_GLASS) {
        grid.cells[row + px] = MAT_AIR;
        removed += 1;
      }
    }
  }
  if (removed > 0) {
    markDirty(grid, x0 - 1, y0 - 1, x1 + 1, y1 + 1);
  }
  return removed;
}

/**
 * Horizontal roaring Burna-Jet tunnel carving (power=1: carves SOFT, GLASS, RUBBLE).
 */
export function carveHorizontalJet(
  grid: TerrainGrid,
  x: number,
  y: number,
  dir: 1 | -1,
  length: number,
  halfH: number,
): number {
  const ax = Math.floor(x);
  const bx = Math.floor(x + dir * length);
  const x0 = Math.max(0, Math.min(ax, bx));
  const x1 = Math.min(grid.width - 1, Math.max(ax, bx));
  const y0 = Math.max(0, Math.floor(y - halfH));
  const y1 = Math.min(grid.height - 1, Math.ceil(y + halfH));
  let removed = 0;

  for (let py = y0; py <= y1; py++) {
    const row = py * grid.width;
    for (let px = x0; px <= x1; px++) {
      const mat = grid.cells[row + px] as TerrainMat;
      if (canCarve(mat, 1)) {
        grid.cells[row + px] = MAT_AIR;
        removed += 1;
      }
    }
  }
  if (removed > 0) {
    markDirty(grid, x0 - 1, y0 - 1, x1 + 1, y1 + 1);
  }
  return removed;
}

/**
 * Bounded cellular-automata Orbital Junk-Pour:
 * Drops `grains` scrap-rubble pixels centered around `(cx, cy)` that tumble at ~45 deg
 * into walkable ramps and solidify LAVA pixels on contact into walkable RUBBLE crust!
 */
export function pourRubblePile(
  grid: TerrainGrid,
  cx: number,
  cy: number,
  grains: number,
  seed = 777,
): { placed: number; lavaPlugged: number } {
  const rng = createRng(seed);
  const count = Math.max(1, Math.min(2600, Math.floor(grains)));
  let placed = 0;
  let lavaPlugged = 0;
  let minX = grid.width;
  let minY = grid.height;
  let maxX = 0;
  let maxY = 0;

  // If the hot-rod slams directly into a lava trench, quench a wide walkable slag causeway across it!
  const hitY = Math.max(2, Math.min(grid.height - 2, Math.floor(cy)));
  const hitX = Math.max(2, Math.min(grid.width - 2, Math.floor(cx)));
  let nearLava = false;
  for (let dx = -16; dx <= 16 && !nearLava; dx += 4) {
    for (let dy = -4; dy <= 10 && !nearLava; dy += 2) {
      if (getCell(grid, hitX + dx, hitY + dy) === MAT_LAVA) {
        nearLava = true;
      }
    }
  }
  if (nearLava) {
    // Scan adjacent solid bank lip heights so the quenched slag causeway sits FLUSH with both banks!
    let bridgeTopY = hitY - 12;
    for (let dx = -48; dx <= 48; dx += 4) {
      const sx = hitX + dx;
      if (sx < 1 || sx >= grid.width - 1) continue;
      for (let sy = Math.max(1, hitY - 34); sy <= hitY; sy++) {
        const m = getCell(grid, sx, sy);
        if (m === MAT_SOFT || m === MAT_REINFORCED || m === MAT_STEEL) {
          if (sy < bridgeTopY + 4) bridgeTopY = Math.min(bridgeTopY, sy);
          break;
        }
      }
    }
    bridgeTopY = Math.max(hitY - 22, Math.min(hitY - 6, bridgeTopY));

    // Quench a sturdy 76px-wide flat-crowned walkable scrap-buggy causeway right across the lava!
    const bx0 = Math.max(1, hitX - 38);
    const bx1 = Math.min(grid.width - 2, hitX + 38);
    const by1 = Math.min(grid.height - 2, hitY + 14);
    for (let px = bx0; px <= bx1; px++) {
      const norm = Math.abs(px - hitX) / 38;
      const arch = Math.round((1 - norm * norm) * 4);
      const topY = Math.max(1, bridgeTopY - arch);
      for (let py = topY; py <= by1; py++) {
        const cur = getCell(grid, px, py);
        if (cur === MAT_LAVA) {
          setCell(grid, px, py, MAT_RUBBLE);
          lavaPlugged += 1;
          placed += 1;
        } else if (cur === MAT_AIR) {
          setCell(grid, px, py, MAT_RUBBLE);
          placed += 1;
        }
      }
    }
    minX = Math.min(minX, bx0);
    maxX = Math.max(maxX, bx1);
    minY = Math.min(minY, Math.max(1, bridgeTopY - 4));
    maxY = Math.max(maxY, by1);
  }

  const MAX_STEPS = 260;

  for (let i = 0; i < count; i++) {
    // Wide ~48px scrap-pile spread so ramps are broad & comfortably walkable!
    let gx = Math.floor(cx + (rng.next() + rng.next() - 1) * 26);
    let gy = Math.floor(cy - 10 - rng.next() * 14);
    gx = Math.max(1, Math.min(grid.width - 2, gx));
    gy = Math.max(1, Math.min(grid.height - 2, gy));

    // If spawn cell is already solid, nudge upward (bounded) so pile grows cleanly on top
    for (let lift = 0; lift < 42 && isSolid(grid, gx, gy); lift++) {
      gy = Math.max(1, gy - 1);
    }
    if (isSolid(grid, gx, gy)) continue;

    let settled = false;
    for (let step = 0; step < MAX_STEPS; step++) {
      const below = getCell(grid, gx, gy + 1);
      if (below === MAT_LAVA) {
        setCell(grid, gx, gy + 1, MAT_RUBBLE);
        lavaPlugged += 1;
        minX = Math.min(minX, gx);
        maxX = Math.max(maxX, gx);
        minY = Math.min(minY, gy + 1);
        maxY = Math.max(maxY, gy + 1);
        const side = rng.next() < 0.5 ? -1 : 1;
        if (getCell(grid, gx + side, gy + 1) === MAT_LAVA) {
          setCell(grid, gx + side, gy + 1, MAT_RUBBLE);
          lavaPlugged += 1;
          minX = Math.min(minX, gx + side);
          maxX = Math.max(maxX, gx + side);
        }
        settled = true;
        break;
      }

      if (below === MAT_AIR) {
        gy += 1;
        if (gy >= grid.height - 1) break;
        continue;
      }

      // Slide diagonally down-left or down-right to form a natural walkable ramp
      const preferLeft = rng.next() < 0.5;
      const d1 = preferLeft ? -1 : 1;
      const d2 = -d1;
      const c1 = getCell(grid, gx + d1, gy + 1);
      const c2 = getCell(grid, gx + d2, gy + 1);
      if (c1 === MAT_AIR || c1 === MAT_LAVA) {
        gx += d1;
        if (c1 === MAT_LAVA) {
          setCell(grid, gx, gy + 1, MAT_RUBBLE);
          lavaPlugged += 1;
          minX = Math.min(minX, gx);
          maxX = Math.max(maxX, gx);
          minY = Math.min(minY, gy + 1);
          maxY = Math.max(maxY, gy + 1);
          settled = true;
          break;
        }
        gy += 1;
        continue;
      }
      if (c2 === MAT_AIR || c2 === MAT_LAVA) {
        gx += d2;
        if (c2 === MAT_LAVA) {
          setCell(grid, gx, gy + 1, MAT_RUBBLE);
          lavaPlugged += 1;
          minX = Math.min(minX, gx);
          maxX = Math.max(maxX, gx);
          minY = Math.min(minY, gy + 1);
          maxY = Math.max(maxY, gy + 1);
          settled = true;
          break;
        }
        gy += 1;
        continue;
      }
      settled = true;
      break;
    }

    if (settled && (getCell(grid, gx, gy) === MAT_AIR || getCell(grid, gx, gy) === MAT_LAVA)) {
      if (getCell(grid, gx, gy) === MAT_LAVA) lavaPlugged += 1;
      setCell(grid, gx, gy, MAT_RUBBLE);
      placed += 1;
      minX = Math.min(minX, gx);
      maxX = Math.max(maxX, gx);
      minY = Math.min(minY, gy);
      maxY = Math.max(maxY, gy);
    }
  }

  if (placed > 0 || lavaPlugged > 0) {
    markDirty(grid, minX - 2, minY - 2, maxX + 2, maxY + 2);
  }
  return { placed, lavaPlugged };
}

/**
 * Finds the first solid ground pixel Y at column `x` searching downward from `startY`.
 * Returns `null` if open air/lava all the way down.
 */
export function findGroundY(
  grid: TerrainGrid,
  x: number,
  startY: number,
  maxSearch = 280,
): number | null {
  const ix = Math.max(0, Math.min(grid.width - 1, Math.floor(x)));
  const y0 = Math.max(0, Math.floor(startY));
  const y1 = Math.min(grid.height - 1, y0 + maxSearch);
  for (let py = y0; py <= y1; py++) {
    const mat = grid.cells[py * grid.width + ix] as TerrainMat;
    if (isSolidMat(mat)) return py;
    if (mat === MAT_LAVA) return null;
  }
  return null;
}
