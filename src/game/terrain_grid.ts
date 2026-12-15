/**
 * Pure deterministic 2D pixel-level destructible terrain bitmap for BREACH BOYZ.
 * Supports jagged craters, Burna horizontal breaching, Stompa-Drill vertical shafts,
 * and bounded cellular-automata Orbital Junk-Pour rubble ramps & flush lava bridges.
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

export function canCarveMat(mat: TerrainMat, power: 1 | 2): boolean {
  if (mat === MAT_AIR || mat === MAT_STEEL || mat === MAT_LAVA) return false;
  if (mat === MAT_REINFORCED) return power >= 2;
  return true; // SOFT, GLASS, RUBBLE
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
      const hash = Math.sin(px * 12.9898 + py * 78.233 + seed * 0.17) * 43758.5453;
      const jitter = (hash - Math.floor(hash) - 0.5) * 2.2;
      if (dist <= r + jitter) {
        const mat = grid.cells[row + px] as TerrainMat;
        if (canCarveMat(mat, power)) {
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
 * Horizontal Burna-Basher tunnel carving (power=1: SOFT, GLASS, RUBBLE).
 * Strictly carves above feet baseline so Burna never digs under his own boots.
 */
export function carveHorizontalJet(
  grid: TerrainGrid,
  x: number,
  y: number,
  dir: 1 | -1,
  length: number,
  halfH: number,
): { removed: number; hitHard: boolean } {
  const ax = Math.floor(x);
  const bx = Math.floor(x + dir * length);
  const x0 = Math.max(0, Math.min(ax, bx));
  const x1 = Math.min(grid.width - 1, Math.max(ax, bx));
  const y0 = Math.max(0, Math.floor(y - halfH));
  const y1 = Math.min(grid.height - 1, Math.ceil(y + halfH));
  let removed = 0;
  let hitHard = false;

  for (let py = y0; py <= y1; py++) {
    const row = py * grid.width;
    for (let px = x0; px <= x1; px++) {
      const mat = grid.cells[row + px] as TerrainMat;
      if (mat === MAT_STEEL || mat === MAT_REINFORCED) {
        hitHard = true;
      } else if (canCarveMat(mat, 1)) {
        grid.cells[row + px] = MAT_AIR;
        removed += 1;
      }
    }
  }
  if (removed > 0) {
    markDirty(grid, x0 - 1, y0 - 1, x1 + 1, y1 + 1);
  }
  return { removed, hitHard };
}

/**
 * Vertical Stompa-Drill shaft carving (power=1: SOFT, GLASS, RUBBLE).
 * Returns removed pixels and whether an unbreakable STEEL/REINFORCED layer was struck.
 */
export function carveVerticalDrill(
  grid: TerrainGrid,
  cx: number,
  yTop: number,
  halfW: number,
  depth: number,
): { removed: number; hitHard: boolean } {
  const x0 = Math.max(0, Math.floor(cx - halfW));
  const x1 = Math.min(grid.width - 1, Math.ceil(cx + halfW));
  const y0 = Math.max(0, Math.floor(yTop));
  const y1 = Math.min(grid.height - 1, Math.ceil(yTop + depth));
  let removed = 0;
  let hitHard = false;

  for (let py = y0; py <= y1; py++) {
    const row = py * grid.width;
    for (let px = x0; px <= x1; px++) {
      const mat = grid.cells[row + px] as TerrainMat;
      if (mat === MAT_STEEL || mat === MAT_REINFORCED) {
        hitHard = true;
      } else if (canCarveMat(mat, 1)) {
        grid.cells[row + px] = MAT_AIR;
        removed += 1;
      }
    }
  }
  if (removed > 0) {
    markDirty(grid, x0 - 1, y0 - 1, x1 + 1, y1 + 1);
  }
  return { removed, hitHard };
}

/**
 * Bounded deterministic cellular-automata Orbital Junk-Pour:
 * - On LAVA: quenches a flush ~74px wide walkable RUBBLE causeway aligned to adjacent banks.
 * - On SOLID: pours a walkable 45° scrap ramp tall enough to climb a ledge or wall off a hazard.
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
    let bridgeTopY = hitY - 10;
    for (let dx = -46; dx <= 46; dx += 4) {
      const sx = hitX + dx;
      if (sx < 1 || sx >= grid.width - 1) continue;
      for (let sy = Math.max(1, hitY - 30); sy <= hitY; sy++) {
        const m = getCell(grid, sx, sy);
        if (m === MAT_SOFT || m === MAT_REINFORCED || m === MAT_STEEL) {
          if (sy < bridgeTopY + 4) bridgeTopY = Math.min(bridgeTopY, sy);
          break;
        }
      }
    }
    bridgeTopY = Math.max(hitY - 20, Math.min(hitY - 5, bridgeTopY));

    const bx0 = Math.max(1, hitX - 36);
    const bx1 = Math.min(grid.width - 2, hitX + 36);
    const by1 = Math.min(grid.height - 2, hitY + 12);
    for (let px = bx0; px <= bx1; px++) {
      const norm = Math.abs(px - hitX) / 36;
      const arch = Math.round((1 - norm * norm) * 3);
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
    minY = Math.min(minY, Math.max(1, bridgeTopY - 3));
    maxY = Math.max(maxY, by1);
  }

  const MAX_STEPS = 260;
  for (let i = 0; i < count; i++) {
    let gx = Math.floor(cx + (rng.next() + rng.next() - 1) * 24);
    let gy = Math.floor(cy - 8 - rng.next() * 14);
    gx = Math.max(1, Math.min(grid.width - 2, gx));
    gy = Math.max(1, Math.min(grid.height - 2, gy));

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

export interface JunkBuildResult {
  placed: number;
  lavaPlugged: number;
  kind: 'bridge' | 'ramp';
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * Indoor War-Glyph JUNK Scrap-Ramp / Flush Lava-or-Gap Bridge!
 * Works inside multi-floor chambers under ceilings (no sky-drop required).
 * - If the block ahead has LAVA or open gap below floorY: pours a flush walkable RUBBLE bridge up to 3 blocks (126px).
 * - Otherwise: pours a walkable 45° RUBBLE staircase rising up to 3 blocks (126px) in `dir`,
 *   auto-docking flush onto any step/ledge it meets, and forming a solid turnaround back-wall!
 */
export function buildIndoorJunk(
  grid: TerrainGrid,
  col: number,
  row: number,
  tileSize: number,
  dir: 1 | -1,
): JunkBuildResult {
  const floorY = (row + 1) * tileSize;
  const maxSpan = tileSize * 3; // 3 blocks = 126px

  // Probe the block immediately ahead at floor level and just below floorY to distinguish bridge vs. ramp
  const aheadX = dir === 1 ? (col + 1) * tileSize + 8 : col * tileSize - 8;
  const aheadMidX =
    dir === 1 ? (col + 1) * tileSize + tileSize * 0.5 : col * tileSize - tileSize * 0.5;
  const aheadFarX = dir === 1 ? (col + 1) * tileSize + tileSize - 6 : col * tileSize - tileSize + 6;
  let aheadIsGapOrLava = false;
  if (aheadX >= 2 && aheadX <= grid.width - 3) {
    const belowEdge = getCell(grid, aheadX, floorY + 6);
    const belowMid = getCell(grid, aheadMidX, floorY + 6);
    const belowFar = getCell(grid, aheadFarX, floorY + 12);
    const atAhead = getCell(grid, aheadX, floorY - 6);
    const wallImmediatelyAhead = isSolidMat(atAhead) && atAhead !== MAT_GLASS;
    if (
      !wallImmediatelyAhead &&
      (belowEdge === MAT_LAVA ||
        belowMid === MAT_LAVA ||
        belowFar === MAT_LAVA ||
        belowMid === MAT_AIR ||
        belowFar === MAT_AIR)
    ) {
      aheadIsGapOrLava = true;
    }
  }

  let placed = 0;
  let lavaPlugged = 0;
  let minX = grid.width;
  let maxX = 0;
  let minY = grid.height;
  let maxY = 0;

  if (aheadIsGapOrLava) {
    // Flush walkable bridge extending forward from the near edge of the gap up to 3 blocks (126px)
    const startX = dir === 1 ? (col + 1) * tileSize - 4 : col * tileSize + 4;
    const bridgeThickness = 14;
    let sawGap = false;
    let landOverlap = 0;

    for (let step = 0; step <= maxSpan + 8; step++) {
      const px = startX + dir * step;
      if (px < 1 || px >= grid.width - 1) break;
      // Stop if we run into a solid wall above the bridge deck
      const wallCell = getCell(grid, px, floorY - 10);
      if (step > 8 && isSolidMat(wallCell) && wallCell !== MAT_GLASS) break;

      const under = getCell(grid, px, floorY + 4);
      if (under === MAT_AIR || under === MAT_LAVA) {
        sawGap = true;
        landOverlap = 0;
      } else if (sawGap && isSolidMat(under)) {
        landOverlap += 1;
        if (landOverlap >= 10) break;
      }

      const maxDepth = under === MAT_LAVA ? 36 : bridgeThickness;
      for (let dy = 0; dy < maxDepth; dy++) {
        const py = floorY + dy;
        if (py < 0 || py >= grid.height) break;
        const cur = getCell(grid, px, py);
        if (cur === MAT_LAVA) {
          setCell(grid, px, py, MAT_RUBBLE);
          lavaPlugged += 1;
          placed += 1;
          minX = Math.min(minX, px);
          maxX = Math.max(maxX, px);
          minY = Math.min(minY, py);
          maxY = Math.max(maxY, py);
        } else if (cur === MAT_AIR && dy < bridgeThickness) {
          setCell(grid, px, py, MAT_RUBBLE);
          placed += 1;
          minX = Math.min(minX, px);
          maxX = Math.max(maxX, px);
          minY = Math.min(minY, py);
          maxY = Math.max(maxY, py);
        }
      }
    }

    if (placed > 0 || lavaPlugged > 0) {
      markDirty(grid, minX - 2, minY - 2, maxX + 2, maxY + 2);
    }
    return { placed, lavaPlugged, kind: 'bridge', minX, maxX, minY, maxY };
  }

  // Indoor 45° Scrap-Ramp rising up to 3 blocks (126px) in `dir`!
  const startX = dir === 1 ? col * tileSize + 2 : (col + 1) * tileSize - 2;
  for (let dx = 0; dx <= maxSpan; dx++) {
    const px = startX + dir * dx;
    if (px < 1 || px >= grid.width - 1) break;
    const topY = floorY - dx;
    if (topY <= 14) break;

    // Stop cleanly if overhead ceiling would trap Boyz (need >= 16px headroom above ramp!)
    if (dx >= 12 && (isSolid(grid, px, topY - 14) || isSolid(grid, px, topY - 8))) {
      break;
    }

    // Check if we just docked flush with the top edge of a solid ledge ahead!
    const aheadSolid = isSolid(grid, px + dir * 2, topY + 2);
    const aheadOpenTop =
      !isSolid(grid, px + dir * 2, topY - 8) && !isSolid(grid, px + dir * 2, topY - 16);

    for (let py = topY; py < floorY; py++) {
      if (py < 0 || py >= grid.height) continue;
      const cur = getCell(grid, px, py);
      if (cur === MAT_AIR || cur === MAT_LAVA || cur === MAT_GLASS) {
        setCell(grid, px, py, MAT_RUBBLE);
        if (cur === MAT_LAVA) lavaPlugged += 1;
        placed += 1;
        minX = Math.min(minX, px);
        maxX = Math.max(maxX, px);
        minY = Math.min(minY, py);
        maxY = Math.max(maxY, py);
      }
    }

    // If we reached a solid wall's top lip cleanly (after rising at least 36px), dock flush and finish!
    if (dx >= tileSize - 6 && aheadSolid && aheadOpenTop) {
      break;
    }
  }

  if (placed > 0 || lavaPlugged > 0) {
    markDirty(grid, minX - 2, minY - 2, maxX + 2, maxY + 2);
  }
  return { placed, lavaPlugged, kind: 'ramp', minX, maxX, minY, maxY };
}

export function hasLineOfSight(
  grid: TerrainGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): boolean {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.min(200, Math.ceil(dist / 3)));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = x0 + (x1 - x0) * t;
    const py = y0 + (y1 - y0) * t;
    const m = getCell(grid, px, py);
    if (isSolidMat(m) && m !== MAT_GLASS) return false;
  }
  return true;
}
