/**
 * Bounded grid pathfinding on walkable tiles, with line-of-sight smoothing so
 * units move cleanly across open ground and route around river/rock obstacles.
 */
import { type GameMap, walkable } from './map';
import type { Vec2 } from './types';

/**
 * Whether the straight line between two points stays on walkable tiles. It
 * walks every tile the line crosses (a grid DDA), so a line that clips the
 * corner of a rock or water tile is blocked. A line through the exact corner
 * between tiles needs both tiles beside the corner to be clear, the same rule
 * the BFS uses for diagonal steps.
 */
export function hasLineOfSight(map: GameMap, from: Vec2, to: Vec2): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  let tx = Math.floor(from.x);
  let ty = Math.floor(from.y);
  const stepX = dx > 0 ? 1 : -1;
  const stepY = dy > 0 ? 1 : -1;
  // Line parameter `t` (0 at `from`, 1 at `to`) where it next crosses a vertical / horizontal grid line.
  const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  let tMaxX = dx > 0 ? (tx + 1 - from.x) / dx : dx < 0 ? (from.x - tx) / -dx : Infinity;
  let tMaxY = dy > 0 ? (ty + 1 - from.y) / dy : dy < 0 ? (from.y - ty) / -dy : Infinity;

  // Each step enters a new tile, and the line crosses at most this many.
  const maxSteps = Math.abs(Math.floor(to.x) - tx) + Math.abs(Math.floor(to.y) - ty) + 2;
  for (let i = 0; i <= maxSteps; i++) {
    if (!walkable(map, tx, ty)) return false;
    if (Math.min(tMaxX, tMaxY) >= 1) return true;
    if (Math.abs(tMaxX - tMaxY) < 1e-9) {
      if (!walkable(map, tx + stepX, ty) || !walkable(map, tx, ty + stepY)) return false;
      tx += stepX;
      ty += stepY;
      tMaxX += tDeltaX;
      tMaxY += tDeltaY;
    } else if (tMaxX < tMaxY) {
      tx += stepX;
      tMaxX += tDeltaX;
    } else {
      ty += stepY;
      tMaxY += tDeltaY;
    }
  }
  throw new Error(`hasLineOfSight exceeded its tile bound (${maxSteps})`);
}

const DIRS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
];

/**
 * Find the next world-space waypoint from `from` toward `to` using a bounded BFS.
 * Returns `to` directly if clear line-of-sight exists, or `null` if unreachable.
 */
export function findNextWaypoint(map: GameMap, from: Vec2, to: Vec2): Vec2 | null {
  if (hasLineOfSight(map, from, to)) return to;

  const sx = Math.max(0, Math.min(map.width - 1, Math.floor(from.x)));
  const sy = Math.max(0, Math.min(map.height - 1, Math.floor(from.y)));
  const gx = Math.max(0, Math.min(map.width - 1, Math.floor(to.x)));
  const gy = Math.max(0, Math.min(map.height - 1, Math.floor(to.y)));

  const startIdx = sy * map.width + sx;
  const goalIdx = gy * map.width + gx;
  if (startIdx === goalIdx) return to;
  if (!walkable(map, gx, gy)) return null;

  const total = map.width * map.height;
  const parent = new Int32Array(total);
  parent.fill(-1);
  parent[startIdx] = startIdx;

  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  queue[tail++] = startIdx;

  let expanded = 0;
  let found = false;

  for (let iter = 0; iter < total; iter++) {
    if (head >= tail) break;
    if (++expanded > total) {
      throw new Error(`BFS pathfinding exceeded tile bound (${total})`);
    }
    const cur = queue[head++] ?? 0;
    if (cur === goalIdx) {
      found = true;
      break;
    }
    const cx = cur % map.width;
    const cy = Math.floor(cur / map.width);

    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!walkable(map, nx, ny)) continue;
      // Prevent corner-cutting diagonally through rocks/water.
      if (dx !== 0 && dy !== 0 && (!walkable(map, cx + dx, cy) || !walkable(map, cx, cy + dy))) {
        continue;
      }
      const nIdx = ny * map.width + nx;
      if ((parent[nIdx] ?? -1) !== -1) continue;
      parent[nIdx] = cur;
      queue[tail++] = nIdx;
    }
  }

  if (!found) return null;

  // Walk back from goal to the first step after start (bounded by `total`).
  let step = goalIdx;
  for (let hop = 0; hop < total; hop++) {
    const p = parent[step] ?? -1;
    if (p === startIdx || p === -1) break;
    step = p;
  }
  return {
    x: (step % map.width) + 0.5,
    y: Math.floor(step / map.width) + 0.5,
  };
}

/**
 * Move `mover` up to `distance` toward `target`, never onto unwalkable ground.
 * If the straight step is blocked it slides along the wall (trying the x and
 * y parts of the step on their own), so a unit pressed against a rock corner
 * keeps moving instead of wedging. Returns whether it moved.
 */
export function stepToward(
  map: GameMap,
  mover: { x: number; y: number },
  target: Vec2,
  distance: number,
): boolean {
  const dx = target.x - mover.x;
  const dy = target.y - mover.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) return false;
  const step = Math.min(len, distance);
  const nx = mover.x + (dx / len) * step;
  const ny = mover.y + (dy / len) * step;
  // Full step, then each axis alone with the whole step length, so sliding keeps its speed.
  const sx = mover.x + Math.sign(dx) * Math.min(Math.abs(dx), step);
  const sy = mover.y + Math.sign(dy) * Math.min(Math.abs(dy), step);
  const tries =
    Math.abs(dx) >= Math.abs(dy)
      ? [
          [nx, ny],
          [sx, mover.y],
          [mover.x, sy],
        ]
      : [
          [nx, ny],
          [mover.x, sy],
          [sx, mover.y],
        ];
  for (const [x, y] of tries) {
    if (x !== undefined && y !== undefined && walkable(map, x, y)) {
      mover.x = x;
      mover.y = y;
      return true;
    }
  }
  return false;
}
