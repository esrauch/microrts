/**
 * Pointer/touch input controller for the 2D Canvas battlefield:
 * - Tap a player-owned pad to open its radial build/sell menu.
 * - Tap or drag anywhere else on the battlefield to move the single Banner
 *   cursor (including during tactical pause).
 */
import { WORLD_SCALE } from '../game/defs';
import type { Command, GameState, Vec2 } from '../game/types';
import type { RenderUiState } from './canvas';
import type { Viewport } from './viewport';

export interface InputCallbacks {
  getViewport(): Viewport;
  getState(): GameState;
  getUi(): RenderUiState;
  setUi(patch: Partial<RenderUiState>): void;
  dispatch(cmd: Command): void;
}

export function attachCanvasInput(canvas: HTMLCanvasElement, cb: InputCallbacks): () => void {
  let activePointerId: number | null = null;
  let draggingBanner = false;

  const toWorld = (e: PointerEvent): Vec2 => {
    const rect = canvas.getBoundingClientRect();
    return cb.getViewport().screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
  };

  const onDown = (e: PointerEvent): void => {
    const state = cb.getState();
    if (state.outcome !== 'playing') return;
    const world = toWorld(e);
    cb.setUi({ pointerWorld: world });

    const ui = cb.getUi();

    // 1. Tap a player-owned pad to open its radial menu (unless grabbing the Banner directly on top).
    const vp = cb.getViewport();
    const bannerHit = Math.max(0.75 * WORLD_SCALE.entity, 22 / vp.tileSize);
    const padHit = Math.max(0.9 * WORLD_SCALE.entity, 24 / vp.tileSize);
    const banner = state.sides.player.banner;
    const onBanner = Math.hypot(banner.x - world.x, banner.y - world.y) <= bannerHit;
    if (!onBanner) {
      for (const pad of state.pads) {
        if (pad.owner !== 'player') continue;
        if (Math.hypot(pad.x - world.x, pad.y - world.y) <= padHit) {
          const nextId = ui.selectedPadId === pad.id ? null : pad.id;
          cb.setUi({ selectedPadId: nextId });
          return;
        }
      }
    }

    // 2. Tap or drag anywhere else on the map -> move the single Banner cursor!
    activePointerId = e.pointerId;
    draggingBanner = true;
    canvas.setPointerCapture(e.pointerId);
    cb.setUi({ draggingBanner: true, selectedPadId: null });
    cb.dispatch({ type: 'moveBanner', x: world.x, y: world.y });
  };

  const onMove = (e: PointerEvent): void => {
    const world = toWorld(e);
    cb.setUi({ pointerWorld: world });
    if (draggingBanner && e.pointerId === activePointerId) {
      cb.dispatch({ type: 'moveBanner', x: world.x, y: world.y });
    }
  };

  const onUp = (e: PointerEvent): void => {
    if (e.pointerId === activePointerId) {
      activePointerId = null;
      draggingBanner = false;
      cb.setUi({ draggingBanner: false });
    }
  };

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);

  return () => {
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onUp);
  };
}
