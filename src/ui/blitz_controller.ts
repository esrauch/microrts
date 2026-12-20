/**
 * Touch + Mouse Orc-Anchored Swipe Controller & RAF Loop for CHOPPA BLITZ.
 * - Quick flick (<120ms): instant full-speed Swift Strike!
 * - Hold-drag (>120ms): Katana-Zero Bullet-Time aim with live Choppa cut laser!
 * - Short tap (<18px) / right-click / pointercancel / Esc: clean cancel (0 pip spent).
 * - Space: WAAAGH!! Overdrive | M: Mute | R: Instant Retry.
 */
import {
  activateWaaagh,
  buyShopItem,
  chooseDoor,
  choosePainboy,
  createBlitzRun,
  executeSwipeCut,
  leaveShop,
  previewSwipeCut,
  selectBoon,
  startBlitzRun,
  stepBlitz,
  triggerParryGraceIfNear,
} from '../game/blitz_sim';
import type { BlitzRunState, BoonId, SwipePreview, Vec2 } from '../game/blitz_types';
import type { PaintedArtBank } from '../render/art_bank';
import {
  computeBlitzViewport,
  renderBlitzFrame,
  type BlitzRenderUi,
  type BlitzViewport,
} from '../render/blitz_canvas';
import { createBlitzAudio } from './blitz_audio';
import { createBlitzHud } from './blitz_hud';

const SWIPE_GAIN = 1.45;
const MIN_COMMIT_PX = 18;
const HOLD_SLOWMO_MS = 120;

interface QaBlitzHandle {
  getRun(): BlitzRunState;
  start(chamberIndex?: number): void;
  swipe(dx: number, dy: number): boolean;
  setAim(dx: number, dy: number, slowMo?: boolean): void;
  clearAim(): void;
  waaagh(): boolean;
  pickBoon(boonId: BoonId): boolean;
  chooseDoor(doorId: string): boolean;
  buyShopItem(itemId: string): boolean;
  leaveShop(): boolean;
  choosePainboy(choice: 'heal' | 'max_hp'): boolean;
  step(dt: number, slowMo?: boolean): void;
}

declare global {
  interface Window {
    __BLITZ__?: QaBlitzHandle;
  }
}

export function mountChoppaBlitz(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  hudRoot: HTMLDivElement,
  getArt: () => PaintedArtBank,
): void {
  const run = createBlitzRun(1981);
  let muted = false;
  const audio = createBlitzAudio(muted);

  let dpr = 1;
  let cssW = 1;
  let cssH = 1;
  let vp: BlitzViewport = computeBlitzViewport(375, 812);

  // Active pointer drag state
  let activePointerId: number | null = null;
  let dragAnchorScreen: Vec2 | null = null;
  let dragCurrentScreen: Vec2 | null = null;
  let dragStartMs = 0;

  // Optional synthetic QA aim override for deterministic visual QA captures
  let qaAimVec: Vec2 | null = null;
  let qaAimSlowMo = false;

  const cancelDrag = (): void => {
    activePointerId = null;
    dragAnchorScreen = null;
    dragCurrentScreen = null;
    dragStartMs = 0;
  };

  const resize = (): void => {
    dpr = Math.min(2.5, window.devicePixelRatio || 1);
    cssW = Math.max(1, canvas.clientWidth);
    cssH = Math.max(1, canvas.clientHeight);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    vp = computeBlitzViewport(cssW, cssH);
  };
  window.addEventListener('resize', resize);
  window.visualViewport?.addEventListener('resize', resize);
  resize();

  const hud = createBlitzHud(hudRoot, {
    startRun(startChamber = 0): void {
      audio.unlock();
      cancelDrag();
      qaAimVec = null;
      qaAimSlowMo = false;
      startBlitzRun(run, startChamber);
    },
    pickBoon(boonId: BoonId): void {
      audio.unlock();
      cancelDrag();
      selectBoon(run, boonId);
    },
    chooseDoor(doorId: string): void {
      audio.unlock();
      cancelDrag();
      chooseDoor(run, doorId);
    },
    buyShopItem(itemId: string): void {
      audio.unlock();
      buyShopItem(run, itemId);
    },
    leaveShop(): void {
      audio.unlock();
      cancelDrag();
      leaveShop(run);
    },
    choosePainboy(choice: 'heal' | 'max_hp'): void {
      audio.unlock();
      cancelDrag();
      choosePainboy(run, choice);
    },
    triggerWaaagh(): void {
      audio.unlock();
      activateWaaagh(run);
    },
    toggleMute(): boolean {
      muted = !muted;
      audio.setMuted(muted);
      return muted;
    },
    returnToTitle(): void {
      cancelDrag();
      run.phase = 'title';
    },
  });

  const getDragDeltaArena = (): { dx: number; dy: number; pxLen: number } | null => {
    if (!dragAnchorScreen || !dragCurrentScreen) return null;
    const pxDx = dragCurrentScreen.x - dragAnchorScreen.x;
    const pxDy = dragCurrentScreen.y - dragAnchorScreen.y;
    const pxLen = Math.hypot(pxDx, pxDy);
    return {
      dx: (pxDx / vp.tile) * SWIPE_GAIN,
      dy: (pxDy / vp.tile) * SWIPE_GAIN,
      pxLen,
    };
  };

  // Prevent context menu on right-click cancel
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    cancelDrag();
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (run.phase !== 'playing') return;
    if (e.button === 2) {
      cancelDrag();
      return;
    }
    if (activePointerId !== null) return;
    audio.unlock();
    activePointerId = e.pointerId;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without capture
    }
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    dragAnchorScreen = { x: sx, y: sy };
    dragCurrentScreen = { x: sx, y: sy };
    dragStartMs = performance.now();
    // Clutch Parry Assist: free 0.28s slow-mo grace when grabbing aim near an incoming bullet!
    triggerParryGraceIfNear(run);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (activePointerId === null || e.pointerId !== activePointerId) return;
    const rect = canvas.getBoundingClientRect();
    dragCurrentScreen = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  });

  const finishPointer = (e: PointerEvent, commit: boolean): void => {
    if (activePointerId === null || e.pointerId !== activePointerId) return;
    const delta = getDragDeltaArena();
    cancelDrag();
    if (commit && run.phase === 'playing' && delta && delta.pxLen >= MIN_COMMIT_PX) {
      executeSwipeCut(run, delta.dx, delta.dy);
    }
  };

  canvas.addEventListener('pointerup', (e) => finishPointer(e, true));
  canvas.addEventListener('pointercancel', (e) => finishPointer(e, false));
  canvas.addEventListener('lostpointercapture', () => cancelDrag());
  window.addEventListener('blur', cancelDrag);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelDrag();
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      if (run.phase === 'playing') {
        e.preventDefault();
        audio.unlock();
        activateWaaagh(run);
      }
    } else if (e.code === 'Escape') {
      cancelDrag();
    } else if (e.code === 'KeyM') {
      muted = !muted;
      audio.setMuted(muted);
      hud.setMuted(muted);
    } else if (e.code === 'KeyR') {
      if (run.phase === 'defeat' || run.phase === 'victory') {
        audio.unlock();
        cancelDrag();
        startBlitzRun(run, 0);
      }
    }
  });

  // Expose QA handle for deterministic headless verification
  window.__BLITZ__ = {
    getRun: () => run,
    start: (chamberIndex = 0) => {
      cancelDrag();
      qaAimVec = null;
      qaAimSlowMo = false;
      startBlitzRun(run, chamberIndex);
    },
    swipe: (dx: number, dy: number) => executeSwipeCut(run, dx, dy),
    setAim: (dx: number, dy: number, slowMo = true) => {
      qaAimVec = { x: dx, y: dy };
      qaAimSlowMo = slowMo;
    },
    clearAim: () => {
      qaAimVec = null;
      qaAimSlowMo = false;
    },
    waaagh: () => activateWaaagh(run),
    pickBoon: (boonId: BoonId) => selectBoon(run, boonId),
    chooseDoor: (doorId: string) => chooseDoor(run, doorId),
    buyShopItem: (itemId: string) => buyShopItem(run, itemId),
    leaveShop: () => leaveShop(run),
    choosePainboy: (choice: 'heal' | 'max_hp') => choosePainboy(run, choice),
    step: (dt: number, slowMo = false) => stepBlitz(run, dt, slowMo),
  };

  let lastMs = performance.now();

  function frame(nowMs: number): void {
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
    lastMs = nowMs;

    if (canvas.clientWidth !== cssW || canvas.clientHeight !== cssH) {
      resize();
    }

    // Determine whether player is actively holding for Katana-Zero Bullet-Time!
    let aimingSlowMo = false;
    let swipePreview: SwipePreview | null = null;

    if (run.phase === 'playing') {
      if (qaAimVec) {
        aimingSlowMo = qaAimSlowMo;
        swipePreview = previewSwipeCut(run, qaAimVec.x, qaAimVec.y);
      } else if (activePointerId !== null) {
        const heldMs = nowMs - dragStartMs;
        const delta = getDragDeltaArena();
        if (delta) {
          if (
            run.orc.parryGraceTimer > 0 ||
            (heldMs >= HOLD_SLOWMO_MS && (delta.pxLen >= 10 || heldMs >= 165))
          ) {
            aimingSlowMo = true;
          }
          if (delta.pxLen >= 14) {
            swipePreview = previewSwipeCut(run, delta.dx, delta.dy);
          }
        }
      }
      stepBlitz(run, dt, aimingSlowMo);
      // Re-sample preview after stepping so markers sit dead-on moving entities
      if (qaAimVec) {
        swipePreview = previewSwipeCut(run, qaAimVec.x, qaAimVec.y);
      } else if (activePointerId !== null) {
        const delta = getDragDeltaArena();
        if (delta && delta.pxLen >= 14) {
          swipePreview = previewSwipeCut(run, delta.dx, delta.dy);
        }
      }
    } else if (activePointerId !== null) {
      cancelDrag();
    }

    audio.drain(run.audioEvents);

    const ui: BlitzRenderUi = {
      swipePreview,
      dragAnchorScreen,
      dragCurrentScreen,
      aimingSlowMo,
    };

    renderBlitzFrame(ctx, vp, run, ui, getArt(), dpr);
    hud.sync(run);

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}
