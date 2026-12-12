/**
 * Touch, pointer, and desktop keyboard input binding for Space Orc Rhythm Commander.
 * Handles playfield taps (Snipe / Stealth Cell / Lane Shuffle / Finale) and
 * smooth multi-point drag swipes for Zigzag Chain QTEs.
 */
import { computePlayfieldRect } from './render';
import type { LaneSide } from './types';

export interface RhythmInputCallbacks {
  onPlayfieldTap(nx: number, ny: number): void;
  onPlayfieldDrag(nx: number, ny: number): void;
  onStrike(): void;
  onGuardChange(held: boolean): void;
  onOverdrive(): void;
  onShiftLane(lane: LaneSide): void;
  onCalibrationTap(): void;
  isCalibrating(): boolean;
}

export function attachRhythmInput(canvas: HTMLCanvasElement, cb: RhythmInputCallbacks): () => void {
  let activePointerId: number | null = null;
  let guardKeyDown = false;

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
      cb.onCalibrationTap();
      return;
    }
    const norm = toNormalized(e.clientX, e.clientY);
    if (!norm) return;
    activePointerId = e.pointerId;
    canvas.setPointerCapture?.(e.pointerId);
    cb.onPlayfieldTap(norm.nx, norm.ny);
  };

  const onPointerMove = (e: PointerEvent): void => {
    if (activePointerId !== e.pointerId) return;
    const norm = toNormalized(e.clientX, e.clientY);
    if (!norm) return;
    cb.onPlayfieldDrag(norm.nx, norm.ny);
  };

  const onPointerUp = (e: PointerEvent): void => {
    if (activePointerId === e.pointerId) {
      activePointerId = null;
    }
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    if (cb.isCalibrating()) {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyJ') {
        e.preventDefault();
        cb.onCalibrationTap();
      }
      return;
    }
    if (e.code === 'KeyJ' || e.code === 'KeyZ') {
      e.preventDefault();
      cb.onStrike();
    } else if (e.code === 'KeyK' || e.code === 'KeyX') {
      e.preventDefault();
      guardKeyDown = true;
      cb.onGuardChange(true);
    } else if (e.code === 'Space') {
      e.preventDefault();
      cb.onOverdrive();
    } else if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
      e.preventDefault();
      cb.onShiftLane('left');
    } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
      e.preventDefault();
      cb.onShiftLane('right');
    }
  };

  const onKeyUp = (e: KeyboardEvent): void => {
    if ((e.code === 'KeyK' || e.code === 'KeyX') && guardKeyDown) {
      guardKeyDown = false;
      cb.onGuardChange(false);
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
