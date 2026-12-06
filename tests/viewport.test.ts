import { describe, expect, it } from 'vitest';
import { MAP_HEIGHT, MAP_WIDTH } from '../src/game/defs';
import { PIXEL_MARGIN, makePixelLayout, makeViewport } from '../src/render/viewport';

describe('2D one-screen viewport', () => {
  it.each([
    [390, 844],
    [1280, 800],
    [600, 600],
    [0, 0],
  ])('fits the whole 12x20 map inside a %ix%i screen', (w, h) => {
    const vp = makeViewport(12, 20, w, h);
    expect(vp.tileSize).toBeGreaterThan(0);

    const tl = vp.worldToScreen(0, 0);
    const br = vp.worldToScreen(12, 20);
    if (w > 200 && h > 200) {
      expect(tl.x).toBeGreaterThanOrEqual(0);
      expect(tl.y).toBeGreaterThanOrEqual(0);
      expect(br.x).toBeLessThanOrEqual(w + 0.01);
      expect(br.y).toBeLessThanOrEqual(h + 0.01);
    }

    // Round-trip accuracy
    const back = vp.screenToWorld(br.x, br.y);
    expect(back.x).toBeCloseTo(12, 5);
    expect(back.y).toBeCloseTo(20, 5);
  });
});

describe('pixel layout', () => {
  it.each([
    [390, 844, 3],
    [390, 844, 2],
    [1280, 800, 1],
    [600, 600, 1.5],
  ])('scales 16px tiles by a whole number and fits a %ix%i screen at %fx', (w, h, dpr) => {
    const layout = makePixelLayout(12, 20, w, h, dpr, 16);
    expect(Number.isInteger(layout.scale)).toBe(true);
    expect(layout.scale).toBeGreaterThanOrEqual(1);
    expect(layout.art.tileSize).toBe(16);
    expect(layout.art.screenWidth).toBe(12 * 16 + PIXEL_MARGIN * 2);

    // The map lands on whole device pixels, inside the screen.
    const mapX = layout.deviceX + PIXEL_MARGIN * layout.scale;
    const mapY = layout.deviceY + PIXEL_MARGIN * layout.scale;
    expect(Number.isInteger(mapX) && Number.isInteger(mapY)).toBe(true);
    expect(mapX).toBeGreaterThanOrEqual(0);
    expect(mapX + 12 * 16 * layout.scale).toBeLessThanOrEqual(w * dpr);
    expect(mapY + 20 * 16 * layout.scale).toBeLessThanOrEqual(h * dpr);

    // The CSS viewport (input and HUD) agrees with where the art lands.
    const corner = layout.css.worldToScreen(12, 20);
    expect(corner.x * dpr).toBeCloseTo(mapX + 12 * 16 * layout.scale, 6);
    expect(corner.y * dpr).toBeCloseTo(mapY + 20 * 16 * layout.scale, 6);
    const back = layout.css.screenToWorld(corner.x, corner.y);
    expect(back.x).toBeCloseTo(12, 6);
    expect(back.y).toBeCloseTo(20, 6);
  });

  it.each([
    [412, 780, 2.625], // Android Chrome 1080p phone
    [390, 720, 3], // iPhone Safari 3x
    [360, 680, 3], // Galaxy 1080p 3x
  ])(
    'fills at least 85%% of a %ix%i@%fx phone browser viewport with the active map',
    (w, h, dpr) => {
      const layout = makePixelLayout(MAP_WIDTH, MAP_HEIGHT, w, h, dpr, 16);
      const cssW = (MAP_WIDTH * 16 * layout.scale) / dpr;
      const cssH = (MAP_HEIGHT * 16 * layout.scale) / dpr;
      expect(layout.scale).toBe(2);
      expect(cssW / w).toBeGreaterThanOrEqual(0.85);
      expect(cssH / (h - 140)).toBeGreaterThanOrEqual(0.85);
    },
  );
});
