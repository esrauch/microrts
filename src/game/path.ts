/**
 * Bounded grid pathfinding on walkable tiles, with line-of-sight smoothing so
 * units move cleanly across open ground and route around river/rock obstacles.
 */
import { type GameMap, walkable } from './map';
import type { Vec2 } from './types';

/** Fast grid raymarch to check if a straight line between two points stays on walkable tiles. */
export function hasLineOfSight(map: GameMap, from: Vec2, to: Vec2): boolean {
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  const steps = Math.max(1, Math.ceil(dist * 4));
  const maxSteps = (map.width + map.height) * 8;
  if (steps > maxSteps) {
    throw new Error(`hasLineOfSight exceeded step bound (${steps} > ${maxSteps})`);
  }
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!walkable(map, from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t)) {
      return false;
    }
  }
  return true;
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
