/**
 * Ultra-responsive Multi-Touch Canvas & Keyboard Input for Battlefield-as-Note-Highway:
 * - Touch LEFT half of playfield (or [A / F / J / ←]) -> LEFT lane press & hold
 * - Touch RIGHT half of playfield (or [D / K / L / →]) -> RIGHT lane press & hold
 * - Press LEFT + RIGHT together (or [S / W / ↑]) -> BOTH crash slam
 * - [Space] -> OVERDRIVE ROK-DROP
 */
import { computePlayfieldRect } from './render';
import type { LaneSide, NoteLane } from './types';

export interface RhythmInputCallbacks {
  onLaneDown(lane: NoteLane, timeStamp: number): void;
  onLaneUp(lane: LaneSide, timeStamp: number): void;
  onOverdrive(): void;
  onCalibrationTap(timeStamp: number): void;
  isCalibrating(): boolean;
}

const LEFT_KEYS = new Set(['KeyA', 'KeyF', 'KeyJ', 'KeyZ', 'ArrowLeft']);
const RIGHT_KEYS = new Set(['KeyD', 'KeyK', 'KeyL', 'KeyX', 'ArrowRight']);
const BOTH_KEYS = new Set(['KeyS', 'KeyW', 'ArrowUp']);

export function attachRhythmInput(canvas: HTMLCanvasElement, cb: RhythmInputCallbacks): () => void {
  const pointerLanes = new Map<number, LaneSide>();
  const heldLeftKeys = new Set<string>();
  const heldRightKeys = new Set<string>();

  const hasActivePointerOn = (lane: LaneSide): boolean => {
    for (const l of pointerLanes.values()) {
      if (l === lane) return true;
    }
    return false;
  };

  const hasActiveHoldOn = (lane: LaneSide): boolean =>
    hasActivePointerOn(lane) || (lane === 'left' ? heldLeftKeys.size > 0 : heldRightKeys.size > 0);

  const toLane = (clientX: number, clientY: number): LaneSide | null => {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const pf = computePlayfieldRect(rect.width, rect.height);
    if (x < pf.x || x > pf.x + pf.w || y < pf.y || y > pf.y + pf.h) return null;
    const nx = (x - pf.x) / Math.max(1, pf.w);
    return nx < 0.5 ? 'left' : 'right';
  };

  const onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (cb.isCalibrating()) {
      cb.onCalibrationTap(e.timeStamp);
      return;
    }
    const lane = toLane(e.clientX, e.clientY);
    if (!lane) return;
    pointerLanes.set(e.pointerId, lane);
    canvas.setPointerCapture?.(e.pointerId);
    cb.onLaneDown(lane, e.timeStamp);
  };

  const onPointerUp = (e: PointerEvent): void => {
    const lane = pointerLanes.get(e.pointerId);
    if (!lane) return;
    pointerLanes.delete(e.pointerId);
    if (!hasActiveHoldOn(lane)) {
      cb.onLaneUp(lane, e.timeStamp);
    }
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    if (cb.isCalibrating()) {
      if (
        e.code === 'Space' ||
        e.code === 'Enter' ||
        LEFT_KEYS.has(e.code) ||
        RIGHT_KEYS.has(e.code)
      ) {
        e.preventDefault();
        cb.onCalibrationTap(e.timeStamp);
      }
      return;
    }
    if (LEFT_KEYS.has(e.code)) {
      e.preventDefault();
      heldLeftKeys.add(e.code);
      cb.onLaneDown('left', e.timeStamp);
    } else if (RIGHT_KEYS.has(e.code)) {
      e.preventDefault();
      heldRightKeys.add(e.code);
      cb.onLaneDown('right', e.timeStamp);
    } else if (BOTH_KEYS.has(e.code)) {
      e.preventDefault();
      cb.onLaneDown('both', e.timeStamp);
    } else if (e.code === 'Space') {
      e.preventDefault();
      cb.onOverdrive();
    }
  };

  const onKeyUp = (e: KeyboardEvent): void => {
    if (LEFT_KEYS.has(e.code)) {
      heldLeftKeys.delete(e.code);
      if (!hasActiveHoldOn('left')) cb.onLaneUp('left', e.timeStamp);
    } else if (RIGHT_KEYS.has(e.code)) {
      heldRightKeys.delete(e.code);
      if (!hasActiveHoldOn('right')) cb.onLaneUp('right', e.timeStamp);
    }
  };

  const onBlur = (): void => {
    const hadLeft = hasActiveHoldOn('left');
    const hadRight = hasActiveHoldOn('right');
    heldLeftKeys.clear();
    heldRightKeys.clear();
    pointerLanes.clear();
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (hadLeft) cb.onLaneUp('left', now);
    if (hadRight) cb.onLaneUp('right', now);
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  return () => {
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
  };
}
