/**
 * Single-source-of-truth pixel/grid scale constants shared by the sprite baker,
 * renderer, and pathfinding tests. Pure data (zero Canvas/DOM imports).
 */
export const WORLD_SCALE = {
  baseWidth: 16,
  baseHeight: 25,
  map: 2,
  entity: 1.4,
  speed: 1.0,
} as const;

export const MAP_WIDTH = Math.round(WORLD_SCALE.baseWidth * WORLD_SCALE.map);
export const MAP_HEIGHT = Math.round(WORLD_SCALE.baseHeight * WORLD_SCALE.map);
export const MAP_SX = MAP_WIDTH / 12;
export const MAP_SY = MAP_HEIGHT / 20;
