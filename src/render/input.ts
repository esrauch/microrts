/**
 * Pointer/touch input on the battlefield canvas. Weapons aim themselves, so
 * tapping an enemy does nothing special. A tap does the first that applies:
 * 1. an armed missile or support ability fires at the tap (drag-from-bar is
 *    handled by window listeners in `hud.ts`);
 * 2. a selected squad (its portrait was tapped) gets one command: move there;
 * 3. tapping an inline deck bay on the HQ Walker arms or fires its ability.
 */
import { GENERAL_PAD_DEFS } from '../game/modules';
import type { RunPhase } from '../game/run';
import type { ArenaCommand, ArenaState, Vec2 } from '../game/types';
import type { RenderUiState } from './canvas';
import type { Viewport } from './viewport';

export interface InputCallbacks {
  getViewport(): Viewport;
  getPhase(): RunPhase;
  getArena(): ArenaState | null;
  getUi(): RenderUiState;
  setUi(patch: Partial<RenderUiState>): void;
  dispatchArena(cmd: ArenaCommand): void;
}

export function attachCanvasInput(canvas: HTMLCanvasElement, cb: InputCallbacks): () => void {
  const toWorld = (e: PointerEvent): Vec2 => {
    const rect = canvas.getBoundingClientRect();
    return cb.getViewport().screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
  };

  const onDown = (e: PointerEvent): void => {
    const world = toWorld(e);
    cb.setUi({ pointerWorld: world });
    const arena = cb.getArena();
    if (cb.getPhase() !== 'climbing' || !arena) return;
    const ui = cb.getUi();

    // 1. An armed missile or support ability fires where you tapped.
    if (ui.armedSlot !== null) {
      cb.dispatchArena({ type: 'useAbility', slotIndex: ui.armedSlot, x: world.x, y: world.y });
      cb.setUi({ armedSlot: null, draggingAbility: false });
      return;
    }

    // 2. A selected squad gets one command: move there.
    if (ui.selectedSquad !== null) {
      cb.dispatchArena({ type: 'orderSquad', slotIndex: ui.selectedSquad, x: world.x, y: world.y });
      cb.setUi({ selectedSquad: null });
      return;
    }

    // 3. Tapping an inline deck bay on the HQ Walker arms or fires its ability.
    const walkOffsetY = (1 - arena.hq.walkInProgress) * 6.5;
    for (const bay of arena.hq.deckBays) {
      if (!bay.padId || !arena.abilities.some((a) => a.slotIndex === bay.slotIndex)) continue;
      const bx = arena.hq.x + bay.offsetX;
      const by = arena.hq.y + walkOffsetY + bay.offsetY;
      if (Math.hypot(bx - world.x, by - world.y) <= 1.35) {
        if (GENERAL_PAD_DEFS[bay.padId].targeted) {
          cb.setUi({ armedSlot: bay.slotIndex, draggingAbility: false });
        } else {
          cb.dispatchArena({ type: 'useAbility', slotIndex: bay.slotIndex });
        }
        return;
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
