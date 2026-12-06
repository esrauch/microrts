/** Shared model definition types for the offline StarCraft 1 spritesheet baker. */
import type { SceneNode } from '../mesh';

export interface AnimDef {
  readonly name: string;
  readonly frames: number;
  readonly fps: number;
  readonly loop: boolean;
  /** If true, renders only 1 direction (row 0) regardless of the model's direction count (e.g. death). */
  readonly singleDirection?: boolean;
}

export interface SpriteModelSpec {
  readonly id: string;
  /** Output frame width & height in pixels (e.g. 128 for units, 192 for buildings). */
  readonly size: number;
  /**
   * How wide the frame is drawn in the game, in map tiles. The pixel bake sizes
   * its frames from this so they are drawn 1:1 (for `strike`, it is the strike
   * radius × 1.7).
   */
  readonly tiles: number;
  /** World units to output pixels scale, for a frame of `size` pixels. */
  readonly pixelsPerUnit: number;
  /** Vertical pivot fraction from top of frame (e.g. 0.64). */
  readonly pivotYFrac: number;
  /** `17` for 32-direction units/turrets (0..16 + runtime mirror), or `1` for buildings/props. */
  readonly directions: 17 | 1;
  /** Whether this asset has team-colored surfaces (produces a `.mask.png`). */
  readonly hasTeamColor: boolean;
  readonly animations: readonly AnimDef[];
  /** Build the posed 3D scene graph for a given animation and frame index (`0..frames-1`). */
  readonly build: (anim: string, frame: number, totalFrames: number) => SceneNode;
}
