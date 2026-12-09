/**
 * Phone-first touch + desktop mouse input for the sneaky-hero campaign.
 * - Tap ground: move hero (or fire armed ability / order hacked unit).
 * - Tap enemy: attack target (or fire armed targeted ability on it).
 * - Tap Armory Box: open loadout swap drawer when nearby (or walk to it).
 * - Tap/drag corner minimap: peek anywhere along the map.
 * - Drag battlefield (> 18px): pan camera ahead to scout.
 */
import { findNearestEnemy, isNearArmoryBox } from '../game/mission_sim';
import type { MissionCommand, MissionState, Vec2 } from '../game/mission_types';
import { getMinimapRect, type MissionUiState } from './mission_canvas';
import type { Viewport } from './viewport';

export interface MissionInputCallbacks {
  getViewport(): Viewport;
  getMission(): MissionState;
  getUi(): MissionUiState;
  setUi(patch: Partial<MissionUiState>): void;
  dispatch(cmd: MissionCommand): void;
  panCamera(dxWorld: number, dyWorld: number): void;
  setCamera(x: number, y: number): void;
}

export function attachMissionInput(
  canvas: HTMLCanvasElement,
  cb: MissionInputCallbacks,
): () => void {
  let downId: number | null = null;
  let startX = 0;
  let startY = 0;
  let lastX = 0;
  let lastY = 0;
  let dragging = false;
  let draggingMinimap = false;

  const toLocal = (e: PointerEvent): Vec2 => {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const hitMinimap = (local: Vec2): Vec2 | null => {
    const vp = cb.getViewport();
    const mm = getMinimapRect(vp.screenWidth);
    if (local.x < mm.x || local.x > mm.x + mm.w || local.y < mm.y || local.y > mm.y + mm.h) {
      return null;
    }
    const m = cb.getMission();
    return {
      x: ((local.x - mm.x) / mm.w) * m.map.width,
      y: ((local.y - mm.y) / mm.h) * m.map.height,
    };
  };

  const onDown = (e: PointerEvent): void => {
    const local = toLocal(e);
    const vp = cb.getViewport();
    const world = vp.screenToWorld(local.x, local.y);
    cb.setUi({ pointerWorld: world });

    const mmWorld = hitMinimap(local);
    if (mmWorld) {
      draggingMinimap = true;
      downId = e.pointerId;
      cb.setCamera(mmWorld.x, mmWorld.y);
      cb.setUi({ cameraFree: true });
      return;
    }

    // Desktop right-click: always move/attack hero directly (cancel armed ability)
    if (e.button === 2) {
      cb.setUi({ armed: null, cameraFree: false });
      const m = cb.getMission();
      const enemy = findNearestEnemy(m, world.x, world.y, 1.4);
      if (enemy) cb.dispatch({ type: 'attackTarget', targetId: enemy.id });
      else cb.dispatch({ type: 'moveHero', x: world.x, y: world.y });
      return;
    }

    downId = e.pointerId;
    startX = local.x;
    startY = local.y;
    lastX = local.x;
    lastY = local.y;
    dragging = false;
  };

  const onMove = (e: PointerEvent): void => {
    const local = toLocal(e);
    const vp = cb.getViewport();
    cb.setUi({ pointerWorld: vp.screenToWorld(local.x, local.y) });

    if (e.pointerId !== downId) return;
    if (draggingMinimap) {
      const mmWorld = hitMinimap(local);
      if (mmWorld) cb.setCamera(mmWorld.x, mmWorld.y);
      return;
    }

    const ui = cb.getUi();
    if (ui.armed !== null) return;

    const totalDist = Math.hypot(local.x - startX, local.y - startY);
    if (totalDist > 18) dragging = true;
    if (dragging) {
      const dx = (lastX - local.x) / vp.tileSize;
      const dy = (lastY - local.y) / vp.tileSize;
      cb.panCamera(dx, dy);
      cb.setUi({ cameraFree: true });
    }
    lastX = local.x;
    lastY = local.y;
  };

  const onUp = (e: PointerEvent): void => {
    if (e.pointerId !== downId) return;
    const wasMinimap = draggingMinimap;
    const wasDrag = dragging;
    downId = null;
    dragging = false;
    draggingMinimap = false;
    if (wasMinimap || wasDrag) return;

    const m = cb.getMission();
    if (m.outcome !== 'playing') return;
    const local = toLocal(e);
    const world = cb.getViewport().screenToWorld(local.x, local.y);
    const ui = cb.getUi();

    // 1. Fire armed ability / calldown / hacked unit order
    if (ui.armed !== null) {
      if (ui.armed === 'calldown') {
        cb.dispatch({ type: 'calldown', x: world.x, y: world.y });
      } else if (ui.armed === 'orderHacked') {
        const enemy = findNearestEnemy(m, world.x, world.y, 1.8);
        cb.dispatch({
          type: 'orderHacked',
          x: world.x,
          y: world.y,
          ...(enemy ? { targetId: enemy.id } : {}),
        });
      } else {
        const enemy = findNearestEnemy(m, world.x, world.y, 2.2);
        cb.dispatch({
          type: 'useAbility',
          slot: ui.armed,
          x: world.x,
          y: world.y,
          ...(enemy ? { targetId: enemy.id } : {}),
        });
      }
      cb.setUi({ armed: null });
      return;
    }

    // 2. Tapping an Armory Box opens loadout swap if nearby, else walks to it
    for (const box of m.armoryBoxes) {
      if (Math.hypot(box.x - world.x, box.y - world.y) <= 2.1) {
        if (isNearArmoryBox(m)) {
          cb.setUi({ armoryOpen: true });
        } else {
          cb.dispatch({ type: 'moveHero', x: box.x, y: box.y + 1.2 });
          cb.setUi({ cameraFree: false });
        }
        return;
      }
    }

    // 3. Tap enemy to attack, or tap ground to move hero
    const enemy = findNearestEnemy(m, world.x, world.y, 1.5);
    cb.setUi({ cameraFree: false });
    if (enemy) {
      cb.dispatch({ type: 'attackTarget', targetId: enemy.id });
    } else {
      cb.dispatch({ type: 'moveHero', x: world.x, y: world.y });
    }
  };

  const onContext = (e: MouseEvent): void => {
    e.preventDefault();
  };

  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  canvas.addEventListener('contextmenu', onContext);

  return () => {
    canvas.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    canvas.removeEventListener('contextmenu', onContext);
  };
}
