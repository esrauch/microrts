import { describe, expect, it } from 'vitest';
import { levelOneMap } from '../src/game/map';
import { findNextWaypoint, hasLineOfSight, stepToward } from '../src/game/path';
import { walkable } from '../src/game/map';

describe('bounded grid pathfinding', () => {
  it('routes along the S-curve from bottom-left player base to top-right enemy base', () => {
    const { map } = levelOneMap();
    // Direct line from bottom-left base to top-right base crosses the S-curve barriers.
    expect(hasLineOfSight(map, { x: 2.5, y: 16.5 }, { x: 9.5, y: 3.5 })).toBe(false);

    const wp = findNextWaypoint(map, { x: 2.5, y: 16.5 }, { x: 9.5, y: 3.5 });
    expect(wp).not.toBeNull();
  });

  it('returns null when the destination is inside a barrier', () => {
    const { map } = levelOneMap();
    expect(findNextWaypoint(map, { x: 2.5, y: 16.5 }, { x: 2.5, y: 12.5 })).toBeNull();
  });

  it('sees a line that clips a rock corner as blocked', () => {
    const { map } = levelOneMap();
    // From the boundary of a rock tile, the line to (5.5, 10.5) clips the rock's corner between
    // quarter-tile samples; a unit stepping along it walks into the rock.
    expect(walkable(map, 7.9, 12.05)).toBe(false);
    expect(hasLineOfSight(map, { x: 8.0, y: 12.11 }, { x: 5.5, y: 10.5 })).toBe(false);
  });

  it('gets a walker from anywhere to anywhere reachable without wedging on corners', () => {
    const { map } = levelOneMap();
    const goals = [
      { x: 5.5, y: 10.5 },
      { x: 10.5, y: 12.5 },
      { x: 2.5, y: 16.5 },
      { x: 9.5, y: 3.5 },
    ];
    const stuck: string[] = [];
    // Starts on whole-number x, so every walker begins exactly on a tile edge, plus the known wedge spot.
    const starts = [{ x: 8.0, y: 12.11 }];
    for (let sy = 0.25; sy < map.height; sy += 1.5) {
      for (let sx = 0; sx <= map.width; sx += 1) starts.push({ x: sx, y: sy });
    }
    for (const { x: sx, y: sy } of starts) {
      {
        if (!walkable(map, sx, sy)) continue;
        for (const goal of goals) {
          const mover = { x: sx, y: sy };
          if (findNextWaypoint(map, mover, goal) === null) continue;
          let arrived = false;
          for (let tick = 0; tick < 1000 && !arrived; tick++) {
            const wp = findNextWaypoint(map, mover, goal);
            if (!wp) break;
            stepToward(map, mover, wp, 0.1);
            if (!walkable(map, mover.x, mover.y))
              throw new Error(`walked into terrain at ${mover.x},${mover.y}`);
            arrived = Math.hypot(goal.x - mover.x, goal.y - mover.y) < 0.1;
          }
          if (!arrived)
            stuck.push(
              `(${sx},${sy})->(${goal.x},${goal.y}) at (${mover.x.toFixed(2)},${mover.y.toFixed(2)})`,
            );
        }
      }
    }
    expect(stuck).toEqual([]);
  });
});
