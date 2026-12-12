/**
 * Touch, pointer, and desktop keyboard input binding for Space Orc Rhythm Commander.
 * Handles playfield taps (Snipe / Stealth Cell / Finale / Chain start), drags for
 * Zigzag Chain QTEs, and horizontal swipes for Lane Shuffle.
 *
 * Every callback receives the event's `timeStamp` (performance.now() domain) so the
 * controller can judge inputs against the audio clock instead of the frame clock.
 */
import { computePlayfieldRect } from './render';
import type { LaneSide } from './types';

export interface RhythmInputCallbacks {
  /** Returns true when the touch-down consumed a Chain's first node (suppresses swipe). */
  onPlayfieldTap(nx: number, ny: number, timeStamp: number): boolean;
  /** Returns true when the drag point was consumed by a Chain node. */
  onPlayfieldDrag(nx: number, ny: number, timeStamp: number): boolean;
  onStrike(timeStamp: number): void;
  onGuardChange(held: boolean, timeStamp: number): void;
  onOverdrive(): void;
  /** `timeStamp` is when the swipe began (its touch-down). */
  onShiftLane(lane: LaneSide, timeStamp: number): void;
  onCalibrationTap(timeStamp: number): void;
  isCalibrating(): boolean;
}

/** Horizontal travel (fraction of playfield width) that turns a touch into a swipe. */
const SWIPE_MIN_DX = 0.12;

export function attachRhythmInput(canvas: HTMLCanvasElement, cb: RhythmInputCallbacks): () => void {
  let activePointerId: number | null = null;
  let guardKeyDown = false;
  let gesture: { nx: number; ny: number; t: number; chain: boolean; swiped: boolean } | null = null;

  const toNormalized = (clientX: number, clientY: number): { nx: number; ny: number } | null => {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const pf = computePlayfieldRect(rect.width, rect.height);
    if (x < pf.x || x > pf.x + pf.w || y < pf.y || y > pf.y + pf.h) {
      return null;
    }
    return {
      nx: (x - pf.x) / Math.max(1, pf.w),
      ny: (y - pf.y) / Math.max(1, pf.h),
    };
  };

  const onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (cb.isCalibrating()) {
      cb.onCalibrationTap(e.timeStamp);
      return;
    }
    const norm = toNormalized(e.clientX, e.clientY);
    if (!norm) return;
    activePointerId = e.pointerId;
    canvas.setPointerCapture?.(e.pointerId);
    const startedChain = cb.onPlayfieldTap(norm.nx, norm.ny, e.timeStamp);
    gesture = {
      nx: norm.nx,
      ny: norm.ny,
      t: e.timeStamp,
      chain: startedChain,
      swiped: false,
    };
  };

  const onPointerMove = (e: PointerEvent): void => {
    if (activePointerId !== e.pointerId || !gesture) return;
    const norm = toNormalized(e.clientX, e.clientY);
    if (!norm) return;
    if (cb.onPlayfieldDrag(norm.nx, norm.ny, e.timeStamp)) {
      gesture.chain = true;
    }
    const dx = norm.nx - gesture.nx;
    const dy = norm.ny - gesture.ny;
    if (
      !gesture.chain &&
      !gesture.swiped &&
      Math.abs(dx) >= SWIPE_MIN_DX &&
      Math.abs(dx) > Math.abs(dy) * 1.5
    ) {
      gesture.swiped = true;
      cb.onShiftLane(dx < 0 ? 'left' : 'right', gesture.t);
    }
  };

  const onPointerUp = (e: PointerEvent): void => {
    if (activePointerId === e.pointerId) {
      activePointerId = null;
      gesture = null;
    }
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    if (cb.isCalibrating()) {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyJ') {
        e.preventDefault();
        cb.onCalibrationTap(e.timeStamp);
      }
      return;
    }
    if (e.code === 'KeyJ' || e.code === 'KeyZ') {
      e.preventDefault();
      cb.onStrike(e.timeStamp);
    } else if (e.code === 'KeyK' || e.code === 'KeyX') {
      e.preventDefault();
      guardKeyDown = true;
      cb.onGuardChange(true, e.timeStamp);
    } else if (e.code === 'Space') {
      e.preventDefault();
      cb.onOverdrive();
    } else if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
      e.preventDefault();
      cb.onShiftLane('left', e.timeStamp);
    } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
      e.preventDefault();
      cb.onShiftLane('right', e.timeStamp);
    }
  };

  const onKeyUp = (e: KeyboardEvent): void => {
    if ((e.code === 'KeyK' || e.code === 'KeyX') && guardKeyDown) {
      guardKeyDown = false;
      cb.onGuardChange(false, e.timeStamp);
    }
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  return () => {
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
  };
}
