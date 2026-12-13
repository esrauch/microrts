/**
 * Two-Drum Input for Patapon-Style Space Orc Rhythm Commander:
 * - Left half of canvas / [F / J / A / ←] -> low war-drum (`dum`)
 * - Right half of canvas / [D / K / L / →] -> high war-drum (`ka`)
 * Zero flick, swipe, hold, or chord paths — every tap carries its exact event timestamp.
 */
import { computePlayfieldRect } from './render';
import type { DrumId } from './types';

export interface RhythmInputCallbacks {
  onDrum(drum: DrumId, timeStamp: number): void;
  onCalibrationTap(timeStamp: number): void;
  isCalibrating(): boolean;
}

const DUM_KEYS = new Set(['KeyF', 'KeyJ', 'KeyA', 'KeyZ', 'ArrowLeft']);
const KA_KEYS = new Set(['KeyD', 'KeyK', 'KeyL', 'KeyX', 'ArrowRight']);

export function attachRhythmInput(canvas: HTMLCanvasElement, cb: RhythmInputCallbacks): () => void {
  const toDrum = (clientX: number, clientY: number): DrumId | null => {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const pf = computePlayfieldRect(rect.width, rect.height);
    if (x < pf.x || x > pf.x + pf.w || y < pf.y || y > pf.y + pf.h) return null;
    return x - pf.x < pf.w * 0.5 ? 'dum' : 'ka';
  };

  const onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (cb.isCalibrating()) {
      cb.onCalibrationTap(e.timeStamp);
      return;
    }
    const drum = toDrum(e.clientX, e.clientY);
    if (drum) cb.onDrum(drum, e.timeStamp);
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    if (cb.isCalibrating()) {
      if (e.code === 'Space' || e.code === 'Enter' || DUM_KEYS.has(e.code) || KA_KEYS.has(e.code)) {
        e.preventDefault();
        cb.onCalibrationTap(e.timeStamp);
      }
      return;
    }
    if (DUM_KEYS.has(e.code)) {
      e.preventDefault();
      cb.onDrum('dum', e.timeStamp);
    } else if (KA_KEYS.has(e.code)) {
      e.preventDefault();
      cb.onDrum('ka', e.timeStamp);
    }
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('keydown', onKeyDown);

  return () => {
    canvas.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('keydown', onKeyDown);
  };
}
