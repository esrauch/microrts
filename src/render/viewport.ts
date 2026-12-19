/**
 * Pure 2D one-screen viewport transform: fits the entire map inside the screen
 * (respecting HUD top/bottom insets) with square tiles and exact
 * `worldToScreen` / `screenToWorld` conversions. `makePixelLayout` is the
 * retro variant the game uses: a low-resolution world scaled up by a whole number.
 */
import type { Vec2 } from '../game/types';

export interface ViewportInsets {
  readonly top: number;
  readonly bottom: number;
  readonly padding: number;
}

export interface Viewport {
  readonly mapWidth: number;
  readonly mapHeight: number;
  readonly screenWidth: number;
  readonly screenHeight: number;
  /** Pixels per 1x1 world tile. */
  readonly tileSize: number;
  /** Screen X of world `(0, 0)`. */
  readonly originX: number;
  /** Screen Y of world `(0, 0)`. */
  readonly originY: number;
  worldToScreen(x: number, y: number): Vec2;
  screenToWorld(px: number, py: number): Vec2;
}

const DEFAULT_INSETS: ViewportInsets = { top: 48, bottom: 84, padding: 4 };

export function makeViewport(
  mapWidth: number,
  mapHeight: number,
  screenWidth: number,
  screenHeight: number,
  insets: ViewportInsets = DEFAULT_INSETS,
): Viewport {
  const safeW = Math.max(1, screenWidth);
  const safeH = Math.max(1, screenHeight);
  const availW = Math.max(1, safeW - insets.padding * 2);
  const availH = Math.max(1, safeH - insets.top - insets.bottom - insets.padding * 2);
  const tileSize = Math.min(availW / Math.max(1, mapWidth), availH / Math.max(1, mapHeight));
  const originX = (safeW - mapWidth * tileSize) / 2;
  const originY = insets.top + insets.padding + (availH - mapHeight * tileSize) / 2;
  return viewportAt(mapWidth, mapHeight, safeW, safeH, tileSize, originX, originY);
}

/** A viewport with a given tile size and map origin. */
export function viewportAt(
  mapWidth: number,
  mapHeight: number,
  screenWidth: number,
  screenHeight: number,
  tileSize: number,
  originX: number,
  originY: number,
): Viewport {
  return {
    mapWidth,
    mapHeight,
    screenWidth,
    screenHeight,
    tileSize,
    originX,
    originY,
    worldToScreen: (x, y) => ({
      x: originX + x * tileSize,
      y: originY + y * tileSize,
    }),
    screenToWorld: (px, py) => ({
      x: (px - originX) / tileSize,
      y: (py - originY) / tileSize,
    }),
  };
}

/**
 * The retro pixel-art layout: the world is drawn into a small buffer at
 * `tilePx` art pixels per tile (`art`), then blown up onto the screen by a
 * whole number of device pixels per art pixel (`scale`), so every art pixel
 * stays a crisp square. `css` is the same layout in CSS pixels, for input and
 * the HUD.
 */
export interface PixelLayout {
  /** The world buffer: art pixels, map origin at (`margin`, `margin`). */
  readonly art: Viewport;
  /** The world as it lands on screen, in CSS pixels. */
  readonly css: Viewport;
  /** Device pixels per art pixel (a whole number, at least 1). */
  readonly scale: number;
  /** Where the buffer's top-left corner lands on the canvas, in device pixels. */
  readonly deviceX: number;
  readonly deviceY: number;
}

/** Art pixels drawn around the map, so sprites at the edge aren't clipped. */
export const PIXEL_MARGIN = 8;

export function makePixelLayout(
  mapWidth: number,
  mapHeight: number,
  screenWidth: number,
  screenHeight: number,
  devicePixelRatio: number,
  tilePx: number,
  insets: ViewportInsets = DEFAULT_INSETS,
): PixelLayout {
  const dpr = Math.max(0.5, devicePixelRatio);
  const safeW = Math.max(1, screenWidth);
  const safeH = Math.max(1, screenHeight);
  const mapW = mapWidth * tilePx;
  const mapH = mapHeight * tilePx;
  const availW = Math.max(1, safeW - insets.padding * 2) * dpr;
  const availH = Math.max(1, safeH - insets.top - insets.bottom - insets.padding * 2) * dpr;
  // Fit the map itself; the margin may spill into the padding and HUD insets.
  const scale = Math.max(1, Math.floor(Math.min(availW / mapW, availH / mapH)));
  const mapDeviceX = Math.round((safeW * dpr - mapW * scale) / 2);
  const mapDeviceY = Math.round((insets.top + insets.padding) * dpr + (availH - mapH * scale) / 2);
  const bufW = mapW + PIXEL_MARGIN * 2;
  const bufH = mapH + PIXEL_MARGIN * 2;
  return {
    art: viewportAt(mapWidth, mapHeight, bufW, bufH, tilePx, PIXEL_MARGIN, PIXEL_MARGIN),
    css: viewportAt(
      mapWidth,
      mapHeight,
      safeW,
      safeH,
      (tilePx * scale) / dpr,
      mapDeviceX / dpr,
      mapDeviceY / dpr,
    ),
    scale,
    deviceX: mapDeviceX - PIXEL_MARGIN * scale,
    deviceY: mapDeviceY - PIXEL_MARGIN * scale,
  };
}

/**
 * Scrollable pixel-art camera layout for large handcrafted campaign maps:
 * picks a crisp integer device-pixel scale so sprites stay readable on phone
 * and desktop, and centers a clamped world window on `(camX, camY)`.
 */
export function makeCameraLayout(
  mapWidth: number,
  mapHeight: number,
  screenWidth: number,
  screenHeight: number,
  devicePixelRatio: number,
  tilePx: number,
  camX: number,
  camY: number,
): PixelLayout {
  const dpr = Math.max(0.5, devicePixelRatio);
  const safeW = Math.max(1, screenWidth);
  const safeH = Math.max(1, screenHeight);
  const devW = Math.max(1, Math.round(safeW * dpr));
  const devH = Math.max(1, Math.round(safeH * dpr));

  // Target ~21 tiles across on portrait phone (~340 art px), wider on desktop.
  const targetArtW = safeW < safeH ? 340 : 540;
  const scale = Math.max(1, Math.floor(devW / targetArtW));
  const bufW = Math.max(1, Math.ceil(devW / scale));
  const bufH = Math.max(1, Math.ceil(devH / scale));

  const viewTilesW = bufW / tilePx;
  const viewTilesH = bufH / tilePx;

  const clampedCamX =
    viewTilesW >= mapWidth
      ? mapWidth / 2
      : Math.max(viewTilesW / 2, Math.min(mapWidth - viewTilesW / 2, camX));
  const clampedCamY =
    viewTilesH >= mapHeight
      ? mapHeight / 2
      : Math.max(viewTilesH / 2, Math.min(mapHeight - viewTilesH / 2, camY));

  const originArtX = Math.round(bufW / 2 - clampedCamX * tilePx);
  const originArtY = Math.round(bufH / 2 - clampedCamY * tilePx);

  const art = viewportAt(mapWidth, mapHeight, bufW, bufH, tilePx, originArtX, originArtY);
  const css = viewportAt(
    mapWidth,
    mapHeight,
    safeW,
    safeH,
    (tilePx * scale) / dpr,
    (originArtX * scale) / dpr,
    (originArtY * scale) / dpr,
  );
  return { art, css, scale, deviceX: 0, deviceY: 0 };
}
