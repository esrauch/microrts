/**
 * Pointer/touch input controller for the 2D Canvas:
 * - In `'arena'` phase: tap-to-drop when a bottom-bar ability is armed (drag-from-bar
 *   is handled by pointermove/pointerup on window in `main.ts` + `hud.ts`).
 * - In `'fork'` phase: tap Left/Right road signposts to steer the HQ Walker.
 */
import type { ActNode, RunPhase } from '../game/run';
import type { ArenaCommand, Vec2 } from '../game/types';
import { forkSignpostPositions, type RenderUiState } from './canvas';
import type { Viewport } from './viewport';

export interface InputCallbacks {
  getViewport(): Viewport;
  getPhase(): RunPhase;
  getReachableNodes(): readonly ActNode[];
  getUi(): RenderUiState;
  setUi(patch: Partial<RenderUiState>): void;
  dispatchArena(cmd: ArenaCommand): void;
  pickFork(nodeId: string): void;
}

export function attachCanvasInput(canvas: HTMLCanvasElement, cb: InputCallbacks): () => void {
  const toWorld = (e: PointerEvent): Vec2 => {
    const rect = canvas.getBoundingClientRect();
    return cb.getViewport().screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
  };

  const onDown = (e: PointerEvent): void => {
    const phase = cb.getPhase();
    const world = toWorld(e);
    cb.setUi({ pointerWorld: world });

    if (phase === 'fork') {
      const nodes = cb.getReachableNodes();
      const positions = forkSignpostPositions(nodes.length);
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        const pos = positions[i];
        if (!node || !pos) continue;
        if (Math.hypot(pos.x - world.x, pos.y - world.y) <= 5.5) {
          cb.pickFork(node.id);
          return;
        }
      }
      // Also allow tapping left/right half of upper road on small phones.
      if (nodes.length === 2 && world.y < 30) {
        const chosen = world.x < 16 ? nodes[0] : nodes[1];
        if (chosen) cb.pickFork(chosen.id);
      } else if (nodes.length === 1 && world.y < 30 && nodes[0]) {
        cb.pickFork(nodes[0].id);
      }
      return;
    }

    if (phase === 'arena') {
      const ui = cb.getUi();
      if (ui.armedSlot !== null) {
        cb.dispatchArena({
          type: 'useAbility',
          slotIndex: ui.armedSlot,
          x: world.x,
          y: world.y,
        });
        cb.setUi({ armedSlot: null, draggingAbility: false });
      }
    }
  };

  const onMove = (e: PointerEvent): void => {
    cb.setUi({ pointerWorld: toWorld(e) });
  };

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);

  return () => {
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
  };
}
