import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { WORLD_SCALE } from '../src/game/defs';
import { ENTITY_PX, TILE_PX } from '../src/render/art';
import { type SpriteManifest, angleToDirection, sampleAnimFrame } from '../src/render/sprites';
import { TROOPER_MODEL } from '../tools/sprites/models/trooper';
import { encodePng } from '../tools/sprites/png';
import { renderPixelFrame } from '../tools/sprites/rasterizer';

describe('StarCraft 1 direction mapping', () => {
  it('maps cardinal angles to exact SC1 32-direction indices and mirror flags', () => {
    // North (-π/2) -> dir 0, no flip
    expect(angleToDirection(-Math.PI / 2)).toEqual({ dir32: 0, row: 0, flipX: false });
    // East (0) -> dir 8, no flip
    expect(angleToDirection(0)).toEqual({ dir32: 8, row: 8, flipX: false });
    // South (+π/2) -> dir 16, no flip
    expect(angleToDirection(Math.PI / 2)).toEqual({ dir32: 16, row: 16, flipX: false });
    // West (π or -π) -> dir 24, mirrors row 8 (East)
    expect(angleToDirection(Math.PI)).toEqual({ dir32: 24, row: 8, flipX: true });
    expect(angleToDirection(-Math.PI)).toEqual({ dir32: 24, row: 8, flipX: true });
  });

  it('maintains mirror symmetry across all 32 compass directions', () => {
    for (let d = 1; d <= 15; d++) {
      const eastAngle = -Math.PI / 2 + (d / 32) * Math.PI * 2;
      const westAngle = -Math.PI / 2 + ((32 - d) / 32) * Math.PI * 2;
      const e = angleToDirection(eastAngle);
      const w = angleToDirection(westAngle);
      expect(e).toEqual({ dir32: d, row: d, flipX: false });
      expect(w).toEqual({ dir32: 32 - d, row: d, flipX: true });
    }
  });
});

describe('discrete sprite animation sampling', () => {
  it('loops cyclic animations and clamps one-shot animations', () => {
    const walk = { col: 1, rowOffset: 0, frames: 8, fps: 10, loop: true, directional: true };
    expect(sampleAnimFrame(walk, 0)).toBe(0);
    expect(sampleAnimFrame(walk, 0.35)).toBe(3);
    expect(sampleAnimFrame(walk, 0.95)).toBe(1); // wraps around 8

    const death = { col: 0, rowOffset: 17, frames: 6, fps: 12, loop: false, directional: false };
    expect(sampleAnimFrame(death, 0)).toBe(0);
    expect(sampleAnimFrame(death, 10)).toBe(5); // clamped to last frame
  });
});

describe('PNG encoder and baked manifest', () => {
  it('encodes deterministic PNGs with valid IHDR dimensions', () => {
    const px = new Uint8ClampedArray(4 * 3 * 4).fill(128);
    const png1 = encodePng(4, 3, px);
    const png2 = encodePng(4, 3, px);
    expect(png1).toEqual(png2);
    // PNG signature
    expect(Array.from(png1.subarray(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    // IHDR width & height at bytes 16..23
    const view = new DataView(png1.buffer, png1.byteOffset, png1.byteLength);
    expect(view.getUint32(16, false)).toBe(4);
    expect(view.getUint32(20, false)).toBe(3);
  });

  it('manifest references existing PNGs with valid SC1 metadata', () => {
    const dir = join(process.cwd(), 'public', 'sprites');
    const manifestPath = join(dir, 'manifest.json');
    expect(existsSync(manifestPath)).toBe(true);
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as SpriteManifest;
    expect(manifest.cameraElevationDeg).toBe(60);
    expect(manifest.totalDirections).toBe(32);
    expect(manifest.storedDirections).toBe(17);
    expect(manifest.style).toBe('pixel');
    // Baked for the current scale: if this fails, run `npm run bake:sprites`.
    expect(manifest.tilePx).toBe(TILE_PX);
    expect(manifest.entityScale).toBe(WORLD_SCALE.entity);

    const ids = Object.keys(manifest.sprites);
    for (const required of [
      'hq_walker',
      'wpn_autocannon',
      'wpn_mortar',
      'wpn_rail_lance',
      'wpn_flak',
      'pad_empty',
      'pad_unit_bay',
      'pad_defense_bay',
      'pad_repair_bay',
      'pad_strike_bay',
      'trooper',
      'shotgun',
      'tank',
      'gunship',
      'medic',
      'drone',
      'spotter',
      'tower',
      'runner',
      'spitter',
      'blade',
      'prism',
      'barricade',
      'nest',
      'brood_tyrant',
      'derelict',
      'drop_pod',
      'repair_pod',
      'strike',
      'barrage',
    ]) {
      expect(ids).toContain(required);
    }

    for (const sprite of Object.values(manifest.sprites)) {
      expect(existsSync(join(dir, sprite.sheet))).toBe(true);
      if (sprite.mask) {
        expect(existsSync(join(dir, sprite.mask))).toBe(true);
      }
      expect(sprite.frameHeight).toBe(sprite.frameWidth);
      // Pixel sheets are baked at the size they're drawn, so the game never rescales them.
      expect(sprite.tiles * manifest.tilePx * manifest.entityScale).toBeCloseTo(
        sprite.frameWidth,
        6,
      );
    }
  });
});

describe('pixel-art bake', () => {
  it('draws hard pixels: every pixel is empty, a translucent shadow, or fully opaque', () => {
    const scene = TROOPER_MODEL.build('walk', 0, 8);
    // The size the baker uses, so this checks the trooper as the game draws it.
    const size = Math.round(TROOPER_MODEL.tiles * ENTITY_PX);
    for (const direction of [0, 5, 8, 16]) {
      const frame = renderPixelFrame(scene, {
        size,
        pixelsPerUnit: (TROOPER_MODEL.pixelsPerUnit * size) / TROOPER_MODEL.size,
        pivotYFrac: TROOPER_MODEL.pivotYFrac,
        direction,
      });
      const alphas = new Set<number>();
      let opaque = 0;
      for (let i = 3; i < frame.rgba.length; i += 4) {
        const a = frame.rgba[i]!;
        alphas.add(a);
        if (a === 255) opaque++;
      }
      expect([...alphas].every((a) => a === 0 || a === 255 || a === 82)).toBe(true);
      // A trooper is a figure, not a speck: enough pixels to read at its drawn size.
      expect(opaque).toBeGreaterThan(40);
    }
  });
});
