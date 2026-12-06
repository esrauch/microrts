/**
 * Pointer/touch input controller for the 2D Canvas:
 * - In `'arena'` phase: tap-to-drop when a bottom-bar ability is armed (drag-from-bar
 *   is handled by pointermove/pointerup on window in `main.ts` + `hud.ts`).
 * - In `'fork'` phase: tap Left/Right road signposts to steer the HQ Walker.
 */
import { GENERAL_PAD_DEFS } from '../game/modules';
import type { ActNode, RunPhase } from '../game/run';
import type { ArenaCommand, ArenaState, Vec2 } from '../game/types';
import { forkSignpostPositions, type RenderUiState } from './canvas';
import type { Viewport } from './viewport';

export interface InputCallbacks {
  getViewport(): Viewport;
  getPhase(): RunPhase;
  getArena(): ArenaState | null;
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
      const arena = cb.getArena();

      // Tapping a captured node builds a Resource Collector (Extractor) directly on it!
      if (ui.armedSlot === null && arena) {
        for (const d of arena.derelicts) {
          if (d.state !== 'captured') continue;
          if (Math.hypot(d.x - world.x, d.y - world.y) <= 2.6) {
            cb.dispatchArena({ type: 'buildCollector', derelictId: d.id });
            return;
          }
        }
      }

      // Tapping an inline General Pad bay directly on the HQ Walker's deck arms or casts it!
      if (ui.armedSlot === null && arena) {
        const walkOffsetY = (1 - arena.hq.walkInProgress) * 6.5;
        for (const bay of arena.hq.deckBays) {
          if (!bay.padId) continue;
          const bx = arena.hq.x + bay.offsetX;
          const by = arena.hq.y + walkOffsetY + bay.offsetY;
          if (Math.hypot(bx - world.x, by - world.y) <= 1.35) {
            const def = GENERAL_PAD_DEFS[bay.padId];
            if (!def.targeted) {
              cb.dispatchArena({ type: 'useAbility', slotIndex: bay.slotIndex });
            } else {
              cb.setUi({ armedSlot: bay.slotIndex, draggingAbility: false });
            }
            return;
          }
        }
      }

      if (ui.armedSlot !== null) {
        cb.dispatchArena({
          type: 'useAbility',
          slotIndex: ui.armedSlot,
          x: world.x,
          y: world.y,
        });
        cb.setUi({ armedSlot: null, draggingAbility: false });
      } else {
        // Direct battlefield tap fires the HQ Walker's ready manual-fire Weapon Pad!
        cb.dispatchArena({
          type: 'fireManualWeapon',
          x: world.x,
          y: world.y,
        });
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
