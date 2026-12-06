import { describe, expect, it } from 'vitest';
import { levelOneMap } from '../src/game/map';
import { findNextWaypoint, hasLineOfSight } from '../src/game/path';

describe('bounded grid pathfinding', () => {
  it('routes around the river through a ford from player base to enemy base', () => {
    const { map } = levelOneMap();
    expect(hasLineOfSight(map, { x: 1.5, y: 16 }, { x: 1.5, y: 4 })).toBe(false);

    const wp = findNextWaypoint(map, { x: 5.5, y: 16.5 }, { x: 6.5, y: 3.5 });
    expect(wp).not.toBeNull();
  });

  it('returns null when the destination is unwalkable water', () => {
    const { map } = levelOneMap();
    expect(findNextWaypoint(map, { x: 5.5, y: 16.5 }, { x: 0.5, y: 9.5 })).toBeNull();
  });
});
