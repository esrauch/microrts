/**
 * The pixel-art scale, shared by the game and the sprite baker
 * (`tools/sprites/bake.ts`) so sprites are always baked at the size they're drawn.
 */
import { WORLD_SCALE } from '../game/defs';

/** Art pixels per map tile: the terrain and the world buffer are drawn at this size. */
export const TILE_PX = 16;

/**
 * Art pixels per map tile for sprites (units, buildings, nodes and effects),
 * which are drawn `WORLD_SCALE.entity` times larger than the terrain grid.
 * The baker sizes frames from this, so the game draws every sprite at exactly
 * 1:1 and its pixels stay crisp squares.
 */
export const ENTITY_PX = TILE_PX * WORLD_SCALE.entity;
