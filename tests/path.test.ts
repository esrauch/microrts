import { describe, expect, it } from 'vitest';
import { levelOneMap } from '../src/game/map';
import { findNextWaypoint, hasLineOfSight } from '../src/game/path';

describe('bounded grid pathfinding', () => {
  it('routes around the river through a ford from player base to enemy base', () => {
    const { map, playerHq, enemyHq } = levelOneMap();
    // Straight line from (1.5, 16) to (1.5, 4) crosses water at y=9..10.
    expect(hasLineOfSight(map, { x: 1.5, y: 16 }, { x: 1.5, y: 4 })).toBe(false);

    const wp = findNextWaypoint(map, playerHq, enemyHq);
    expect(wp).not.toBeNull();
  });

  it('returns null when the destination is unwalkable water', () => {
    const { map, playerHq } = levelOneMap();
    expect(findNextWaypoint(map, playerHq, { x: 0.5, y: 9.5 })).toBeNull();
  });
});
