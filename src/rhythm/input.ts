/**
 * Clean 3-verb keyboard & swipe input binding for Space Orc Rhythm Commander:
 * - [A / D / ← / → / H] or horizontal canvas swipe -> SWAP LANE
 * - [J / Z] -> STRIKE
 * - [K / X] -> GUARD / PARRY
 * - [Space] -> OVERDRIVE ROK-DROP
 *
 * Every callback passes `event.timeStamp` so inputs are judged against the Web Audio clock.
 */
import { computePlayfieldRect } from './render';
import type { LaneSide } from './types';

export interface RhythmInputCallbacks {
  onStrike(timeStamp: number): void;
  onGuard(timeStamp: number): void;
  onSwap(explicitLane: LaneSide | undefined, timeStamp: number): void;
  onOverdrive(): void;
  onCalibrationTap(timeStamp: number): void;
  isCalibrating(): boolean;
}

const SWIPE_MIN_DX = 0.1;

export function attachRhythmInput(canvas: HTMLCanvasElement, cb: RhythmInputCallbacks): () => void {
  let activePointerId: number | null = null;
  let gesture: { nx: number; ny: number; t: number; swiped: boolean } | null = null;

  const toNormalized = (clientX: number, clientY: number): { nx: number; ny: number } | null => {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const pf = computePlayfieldRect(rect.width, rect.height);
    if (x < pf.x || x > pf.x + pf.w || y < pf.y || y > pf.y + pf.h) return null;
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
    gesture = { nx: norm.nx, ny: norm.ny, t: e.timeStamp, swiped: false };
  };

  const onPointerMove = (e: PointerEvent): void => {
    if (activePointerId !== e.pointerId || !gesture || gesture.swiped) return;
    const norm = toNormalized(e.clientX, e.clientY);
    if (!norm) return;
    const dx = norm.nx - gesture.nx;
    const dy = norm.ny - gesture.ny;
    if (Math.abs(dx) >= SWIPE_MIN_DX && Math.abs(dx) > Math.abs(dy) * 1.3) {
      gesture.swiped = true;
      cb.onSwap(dx < 0 ? 'left' : 'right', gesture.t);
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
      cb.onGuard(e.timeStamp);
    } else if (e.code === 'KeyH' || e.code === 'ShiftLeft') {
      e.preventDefault();
      cb.onSwap(undefined, e.timeStamp);
    } else if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
      e.preventDefault();
      cb.onSwap('left', e.timeStamp);
    } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
      e.preventDefault();
      cb.onSwap('right', e.timeStamp);
    } else if (e.code === 'Space') {
      e.preventDefault();
      cb.onOverdrive();
    }
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('keydown', onKeyDown);

  return () => {
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('keydown', onKeyDown);
  };
}
