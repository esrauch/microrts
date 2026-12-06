/**
 * Pointer/touch input controller for the 2D Canvas battlefield:
 * - Drag player rally flags (including during tactical pause).
 * - Tap owned pads or HQ to open the radial build menu.
 * - Tap the map to drop an aimed Orbital Strike.
 */
import type { CombatUnitKind, Command, GameState, Vec2 } from '../game/types';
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
  let draggingFlag: CombatUnitKind | null = null;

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
    // 1. Orbital Strike targeting mode
    if (ui.targetingStrike) {
      cb.dispatch({ type: 'castStrike', x: world.x, y: world.y });
      cb.setUi({ targetingStrike: false, selectedPadId: null, selectedHq: false });
      return;
    }

    // 2. Check player rally flags (generous touch radius)
    let bestFlag: CombatUnitKind | null = null;
    let bestDist = 1.05;
    for (const flag of state.flags) {
      if (flag.side !== 'player') continue;
      const d = Math.hypot(flag.x - world.x, flag.y - world.y);
      if (d < bestDist) {
        bestDist = d;
        bestFlag = flag.kind;
      }
    }
    if (bestFlag) {
      activePointerId = e.pointerId;
      draggingFlag = bestFlag;
      canvas.setPointerCapture(e.pointerId);
      cb.setUi({ draggingFlag: bestFlag, selectedPadId: null, selectedHq: false });
      cb.dispatch({ type: 'moveFlag', kind: bestFlag, x: world.x, y: world.y });
      return;
    }

    // 3. Check player-owned pads
    for (const pad of state.pads) {
      if (pad.owner !== 'player') continue;
      if (Math.hypot(pad.x - world.x, pad.y - world.y) <= 0.95) {
        const nextId = ui.selectedPadId === pad.id ? null : pad.id;
        cb.setUi({ selectedPadId: nextId, selectedHq: false });
        return;
      }
    }

    // 4. Check player HQ
    const hq = state.buildings.find((b) => b.side === 'player' && b.kind === 'hq');
    if (hq && Math.hypot(hq.x - world.x, hq.y - world.y) <= 1.2) {
      cb.setUi({ selectedHq: !ui.selectedHq, selectedPadId: null });
      return;
    }

    // 5. Tap empty ground dismisses selection
    cb.setUi({ selectedPadId: null, selectedHq: false });
  };

  const onMove = (e: PointerEvent): void => {
    const world = toWorld(e);
    cb.setUi({ pointerWorld: world });
    if (draggingFlag && e.pointerId === activePointerId) {
      cb.dispatch({ type: 'moveFlag', kind: draggingFlag, x: world.x, y: world.y });
    }
  };

  const onUp = (e: PointerEvent): void => {
    if (e.pointerId === activePointerId) {
      activePointerId = null;
      draggingFlag = null;
      cb.setUi({ draggingFlag: null });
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
