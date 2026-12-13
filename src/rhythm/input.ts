/**
 * Ultra-responsive Multi-Touch Canvas & Keyboard Input for Battlefield-as-Note-Highway:
 * - Touch LEFT / RIGHT half of playfield (or [A / F / J / ←] / [D / K / L / →]) -> STRIKE / HOLD
 * - Flick UP on playfield (or [W / ↑ / S] or center PARRY/SLAM pad) -> PARRY cyan Plasma / SLAM
 * - Drag across glowing nodes during Zigzag Chain QTE -> SCRAP-LIGHTNING CHAIN!
 * - [Space] -> OVERDRIVE ROK-DROP
 */
import { computePlayfieldRect } from './render';
import type { LaneSide, NoteLane } from './types';

export interface RhythmInputCallbacks {
  onLaneDown(lane: NoteLane, timeStamp: number): void;
  onLaneUp(lane: LaneSide, timeStamp: number): void;
  onParry(lane: NoteLane, timeStamp: number): void;
  onChainSwipe(nx: number, ny: number): void;
  isPlasmaAwaiting(lane: LaneSide, timeStamp: number): boolean;
  isChainActive(): boolean;
  onOverdrive(): void;
  onCalibrationTap(timeStamp: number): void;
  isCalibrating(): boolean;
}

const LEFT_KEYS = new Set(['KeyA', 'KeyF', 'KeyJ', 'KeyZ', 'ArrowLeft']);
const RIGHT_KEYS = new Set(['KeyD', 'KeyK', 'KeyL', 'KeyX', 'ArrowRight']);
const PARRY_KEYS = new Set(['KeyW', 'ArrowUp', 'KeyS']);
const SWIPE_UP_PX = 22;

interface PointerState {
  readonly lane: LaneSide;
  readonly startY: number;
  readonly downTime: number;
  readonly deferredPlasma: boolean;
  parried: boolean;
  chainMode: boolean;
}

export function attachRhythmInput(canvas: HTMLCanvasElement, cb: RhythmInputCallbacks): () => void {
  const pointers = new Map<number, PointerState>();
  const heldLeftKeys = new Set<string>();
  const heldRightKeys = new Set<string>();

  const hasActivePointerOn = (lane: LaneSide): boolean => {
    for (const p of pointers.values()) {
      if (p.lane === lane && !p.deferredPlasma && !p.chainMode) return true;
    }
    return false;
  };

  const hasActiveHoldOn = (lane: LaneSide): boolean =>
    hasActivePointerOn(lane) || (lane === 'left' ? heldLeftKeys.size > 0 : heldRightKeys.size > 0);

  const toNorm = (
    clientX: number,
    clientY: number,
  ): { nx: number; ny: number; lane: LaneSide } | null => {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const pf = computePlayfieldRect(rect.width, rect.height);
    if (x < pf.x || x > pf.x + pf.w || y < pf.y || y > pf.y + pf.h) return null;
    const nx = (x - pf.x) / Math.max(1, pf.w);
    const ny = (y - pf.y) / Math.max(1, pf.h);
    return { nx, ny, lane: nx < 0.5 ? 'left' : 'right' };
  };

  const onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (cb.isCalibrating()) {
      cb.onCalibrationTap(e.timeStamp);
      return;
    }
    const pos = toNorm(e.clientX, e.clientY);
    if (!pos) return;
    canvas.setPointerCapture?.(e.pointerId);

    if (cb.isChainActive()) {
      pointers.set(e.pointerId, {
        lane: pos.lane,
        startY: e.clientY,
        downTime: e.timeStamp,
        deferredPlasma: false,
        parried: false,
        chainMode: true,
      });
      cb.onChainSwipe(pos.nx, pos.ny);
      return;
    }

    const deferredPlasma = cb.isPlasmaAwaiting(pos.lane, e.timeStamp);
    pointers.set(e.pointerId, {
      lane: pos.lane,
      startY: e.clientY,
      downTime: e.timeStamp,
      deferredPlasma,
      parried: false,
      chainMode: false,
    });
    if (!deferredPlasma) {
      cb.onLaneDown(pos.lane, e.timeStamp);
    }
  };

  const onPointerMove = (e: PointerEvent): void => {
    const st = pointers.get(e.pointerId);
    if (!st) return;
    if (st.chainMode || cb.isChainActive()) {
      const pos = toNorm(e.clientX, e.clientY);
      if (pos) cb.onChainSwipe(pos.nx, pos.ny);
      return;
    }
    if (!st.parried && st.startY - e.clientY >= SWIPE_UP_PX) {
      st.parried = true;
      // Judge the flick when the thumb landed (the intended hit), not when the swipe
      // finished travelling: the travel time would otherwise make every Parry late.
      cb.onParry(st.lane, st.downTime);
    }
  };

  const onPointerUp = (e: PointerEvent): void => {
    const st = pointers.get(e.pointerId);
    if (!st) return;
    pointers.delete(e.pointerId);
    if (st.chainMode) return;
    if (st.deferredPlasma && !st.parried) {
      // Tapped directly on a cyan Plasma Orb without flicking UP -> wrong-verb Strike Trade!
      cb.onLaneDown(st.lane, st.downTime);
      return;
    }
    if (!st.deferredPlasma && !hasActiveHoldOn(st.lane)) {
      cb.onLaneUp(st.lane, e.timeStamp);
    }
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    if (cb.isCalibrating()) {
      if (
        e.code === 'Space' ||
        e.code === 'Enter' ||
        LEFT_KEYS.has(e.code) ||
        RIGHT_KEYS.has(e.code) ||
        PARRY_KEYS.has(e.code)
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
    } else if (PARRY_KEYS.has(e.code)) {
      e.preventDefault();
      cb.onParry('both', e.timeStamp);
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
    pointers.clear();
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (hadLeft) cb.onLaneUp('left', now);
    if (hadRight) cb.onLaneUp('right', now);
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  return () => {
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
  };
}
