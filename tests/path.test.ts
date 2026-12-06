import { describe, expect, it } from 'vitest';
import { WORLD_SCALE } from '../src/game/defs';
import { levelOneMap, walkable } from '../src/game/map';
import { findNextWaypoint, hasLineOfSight, stepToward } from '../src/game/path';

const S = WORLD_SCALE.map;

describe('bounded grid pathfinding', () => {
  it('routes along the S-curve from bottom-left player base to top-right enemy base', () => {
    const { map } = levelOneMap();
    const from = { x: 2.5 * S, y: 16.5 * S };
    const to = { x: 9.5 * S, y: 3.5 * S };
    // Direct line from bottom-left base to top-right base crosses the S-curve barriers.
    expect(hasLineOfSight(map, from, to)).toBe(false);

    const wp = findNextWaypoint(map, from, to);
    expect(wp).not.toBeNull();
  });

  it('returns null when the destination is inside a barrier', () => {
    const { map } = levelOneMap();
    expect(
      findNextWaypoint(map, { x: 2.5 * S, y: 16.5 * S }, { x: 2.5 * S, y: 12.5 * S }),
    ).toBeNull();
  });

  it('sees a line that clips a rock corner as blocked', () => {
    const { map } = levelOneMap();
    // From the boundary of the lower barrier's east rock corner, the line clips the rock.
    expect(walkable(map, 8 * S - 0.1, 12 * S + 0.05)).toBe(false);
    expect(hasLineOfSight(map, { x: 8 * S, y: 12 * S + 0.11 }, { x: 5.5 * S, y: 10.5 * S })).toBe(
      false,
    );
  });

  it('gets a walker from anywhere to anywhere reachable without wedging on corners', () => {
    const { map } = levelOneMap();
    const goals = [
      { x: 5.5 * S, y: 10.5 * S },
      { x: 10.5 * S, y: 12.5 * S },
      { x: 2.5 * S, y: 16.5 * S },
      { x: 9.5 * S, y: 3.5 * S },
    ];
    const stuck: string[] = [];
    const starts = [{ x: 8 * S, y: 12 * S + 0.11 }];
    for (let sy = 0.25 * S; sy < map.height; sy += 2 * S) {
      for (let sx = 0; sx <= map.width; sx += S) starts.push({ x: sx, y: sy });
    }
    for (const { x: sx, y: sy } of starts) {
      if (!walkable(map, sx, sy)) continue;
      for (const goal of goals) {
        const mover = { x: sx, y: sy };
        if (findNextWaypoint(map, mover, goal) === null) continue;
        let arrived = false;
        const maxTicks = Math.round(1000 * S);
        for (let tick = 0; tick < maxTicks && !arrived; tick++) {
          const wp = findNextWaypoint(map, mover, goal);
          if (!wp) break;
          stepToward(map, mover, wp, 0.1 * S);
          if (!walkable(map, mover.x, mover.y))
            throw new Error(`walked into terrain at ${mover.x},${mover.y}`);
          arrived = Math.hypot(goal.x - mover.x, goal.y - mover.y) < 0.15 * S;
        }
        if (!arrived)
          stuck.push(
            `(${sx},${sy})->(${goal.x},${goal.y}) at (${mover.x.toFixed(2)},${mover.y.toFixed(2)})`,
          );
      }
    }
    expect(stuck).toEqual([]);
  });
});
