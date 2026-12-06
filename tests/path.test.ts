import { describe, expect, it } from 'vitest';
import { levelOneMap } from '../src/game/map';
import { findNextWaypoint, hasLineOfSight } from '../src/game/path';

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
});
