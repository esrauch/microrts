/**
 * Interactive Desktop + Mobile Browser Controller for GET TO DA CHOPPAH.
 * - Desktop: WASD/Arrows move, Mouse aims, LMB hold/tap Chain-Choppa,
 *   Q/Space Leap Krump, W/RMB Klaw Harpoon, E Choppa-Nado, R/F War-God Meteor, M Mute.
 * - Mobile: Floating left-thumb virtual joystick + right-thumb arcade ability buttons
 *   with automatic directional aim-assist toward nearest threat/barrel!
 */
import {
  activateGodBerserk,
  castChoppaNado,
  castExMegaWave,
  castKlawHarpoon,
  castLeapKrump,
  castRageAbility,
  castWarGodMeteor,
  createChoppahRun,
  loadChoppahStage,
  MAX_RAGE_ENERGY,
  startChoppahStage,
  stepChoppah,
  triggerPrimaryChoppa,
} from '../game/choppah_sim';
import type { ChoppahInput, ChoppahRunState, ChoppahStageIndex } from '../game/choppah_types';
import type { Vec2 } from '../game/mission_types';
import type { PaintedArtBank } from '../render/art_bank';
import {
  createChoppahCamera,
  renderChoppahFrame,
  resetChoppahAftermath,
  screenToWorldChoppah,
  updateChoppahCamera,
} from '../render/choppah_canvas';
import { createChoppahAudio } from './choppah_audio';
import { createChoppahHud } from './choppah_hud';

export interface ChoppahAppController {
  destroy(): void;
}

const MUTE_STORAGE_KEY = 'choppah_muted_v1';

export function mountGetToDaChoppah(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  hudRoot: HTMLElement,
  getArt: () => PaintedArtBank,
): ChoppahAppController {
  let muted = false;
  try {
    muted = localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    muted = false;
  }
  const audio = createChoppahAudio(muted);
  const run: ChoppahRunState = createChoppahRun(1981, 0);
  let cam = createChoppahCamera(run);

  const keys = new Set<string>();
  let mouseScreenX = window.innerWidth * 0.5;
  let mouseScreenY = window.innerHeight * 0.35;
  let usingTouchStick = false;
  let holdingMousePrimary = false;
  let holdingHudPrimary = false;

  // Floating Left-Thumb Mobile Virtual Stick state
  let stickPointerId: number | null = null;
  let stickOriginX = 0;
  let stickOriginY = 0;
  let stickMoveX = 0;
  let stickMoveY = 0;

  let rafId = 0;
  let destroyed = false;

  const computeAutoAimTarget = (): { angle: number; world: Vec2 } => {
    const b = run.berserker;
    if (!usingTouchStick) {
      const world = screenToWorldChoppah(cam, mouseScreenX, mouseScreenY);
      const ang = Math.atan2(world.y - b.pos.y, world.x - b.pos.x);
      return { angle: ang, world };
    }
    // Mobile smart directional aim-assist: lock onto closest enemy or barrel within 11 tiles!
    let bestTarget: Vec2 | null = null;
    let bestScore = Infinity;
    const stickAngle =
      Math.hypot(stickMoveX, stickMoveY) > 0.15 ? Math.atan2(stickMoveY, stickMoveX) : b.facing;

    for (const e of run.enemies) {
      if (e.hp <= 0) continue;
      const d = Math.hypot(e.pos.x - b.pos.x, e.pos.y - b.pos.y);
      if (d > 11.5) continue;
      const sc = d;
      if (sc < bestScore) {
        bestScore = sc;
        bestTarget = e.pos;
      }
    }
    if (!bestTarget) {
      for (const p of run.props) {
        if (p.destroyed) continue;
        const d = Math.hypot(p.pos.x - b.pos.x, p.pos.y - b.pos.y);
        if (d < 8.5 && d < bestScore) {
          bestScore = d;
          bestTarget = p.pos;
        }
      }
    }
    if (bestTarget) {
      return {
        angle: Math.atan2(bestTarget.y - b.pos.y, bestTarget.x - b.pos.x),
        world: { ...bestTarget },
      };
    }
    return {
      angle: stickAngle,
      world: { x: b.pos.x + Math.cos(stickAngle) * 7.5, y: b.pos.y + Math.sin(stickAngle) * 7.5 },
    };
  };

  const launchStage = (stageIndex?: ChoppahStageIndex): void => {
    audio.unlock();
    resetChoppahAftermath();
    startChoppahStage(run, stageIndex);
    cam = createChoppahCamera(run);
    keys.clear();
    holdingMousePrimary = false;
    holdingHudPrimary = false;
  };

  const hud = createChoppahHud(hudRoot, {
    getRun: () => run,
    isMuted: () => muted,
    onSelectStage(idx: ChoppahStageIndex): void {
      resetChoppahAftermath();
      loadChoppahStage(run, idx, 'title');
      cam = createChoppahCamera(run);
    },
    onStartStage(idx?: ChoppahStageIndex): void {
      launchStage(idx);
    },
    onNextStage(): void {
      const next = Math.min(2, run.stageIndex + 1) as ChoppahStageIndex;
      launchStage(next);
    },
    onBackToTitle(): void {
      resetChoppahAftermath();
      loadChoppahStage(run, run.stageIndex, 'title');
      cam = createChoppahCamera(run);
    },
    onToggleMute(): void {
      muted = !muted;
      audio.setMuted(muted);
      try {
        localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
      } catch {
        // ignore storage failures
      }
    },
    onPressLeap(): void {
      audio.unlock();
      const aim = computeAutoAimTarget();
      castLeapKrump(run, aim.world);
    },
    onPressHarpoon(): void {
      audio.unlock();
      const aim = computeAutoAimTarget();
      castKlawHarpoon(run, aim.angle);
    },
    onPressSpin(): void {
      audio.unlock();
      castChoppaNado(run);
    },
    onPressRage(): void {
      audio.unlock();
      const aim = computeAutoAimTarget();
      castRageAbility(run, aim.angle, aim.world);
    },
    onHoldPrimary(holding: boolean): void {
      audio.unlock();
      holdingHudPrimary = holding;
      if (holding) {
        const aim = computeAutoAimTarget();
        triggerPrimaryChoppa(run, aim.angle);
      }
    },
  });

  const onPointerDown = (e: PointerEvent): void => {
    if (run.phase !== 'playing') return;
    audio.unlock();
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (e.pointerType === 'touch') {
      usingTouchStick = true;
      if (stickPointerId === null && sx < rect.width * 0.62) {
        stickPointerId = e.pointerId;
        stickOriginX = sx;
        stickOriginY = sy;
        stickMoveX = 0;
        stickMoveY = 0;
      }
      return;
    }

    usingTouchStick = false;
    mouseScreenX = sx;
    mouseScreenY = sy;
    const aim = computeAutoAimTarget();

    if (e.button === 2) {
      e.preventDefault();
      castKlawHarpoon(run, aim.angle);
      return;
    }
    if (e.button === 0) {
      holdingMousePrimary = true;
      triggerPrimaryChoppa(run, aim.angle);
    }
  };

  const onPointerMove = (e: PointerEvent): void => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (e.pointerType === 'touch') {
      if (e.pointerId === stickPointerId) {
        const dx = sx - stickOriginX;
        const dy = sy - stickOriginY;
        const maxR = 46;
        const d = Math.hypot(dx, dy);
        if (d > 4) {
          const mag = Math.min(1, d / maxR);
          stickMoveX = (dx / d) * mag;
          stickMoveY = (dy / d) * mag;
        } else {
          stickMoveX = 0;
          stickMoveY = 0;
        }
      }
      return;
    }

    usingTouchStick = false;
    mouseScreenX = sx;
    mouseScreenY = sy;
  };

  const onPointerUp = (e: PointerEvent): void => {
    if (e.pointerId === stickPointerId) {
      stickPointerId = null;
      stickMoveX = 0;
      stickMoveY = 0;
    }
    if (e.button === 0) {
      holdingMousePrimary = false;
    }
  };

  const onContextMenu = (e: MouseEvent): void => e.preventDefault();

  const onKeyDown = (e: KeyboardEvent): void => {
    if (run.phase !== 'playing') return;
    audio.unlock();
    const k = e.key.toLowerCase();
    keys.add(k);

    const aim = computeAutoAimTarget();
    if (k === 'q' || k === ' ') {
      e.preventDefault();
      castLeapKrump(run, aim.world);
    } else if (k === 'shift') {
      castKlawHarpoon(run, aim.angle);
    } else if (k === 'e') {
      castChoppaNado(run);
    } else if (k === 'r') {
      castRageAbility(run, aim.angle, aim.world);
    } else if (k === 'f') {
      castExMegaWave(run, aim.angle);
    } else if (k === '1') {
      castLeapKrump(run, aim.world);
    } else if (k === '2') {
      castKlawHarpoon(run, aim.angle);
    } else if (k === '3') {
      castChoppaNado(run);
    } else if (k === '4') {
      castRageAbility(run, aim.angle, aim.world);
    } else if (k === 'm') {
      muted = !muted;
      audio.setMuted(muted);
    }
  };

  const onKeyUp = (e: KeyboardEvent): void => {
    keys.delete(e.key.toLowerCase());
  };

  const onBlur = (): void => {
    keys.clear();
    holdingMousePrimary = false;
    holdingHudPrimary = false;
    stickPointerId = null;
    stickMoveX = 0;
    stickMoveY = 0;
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  // QA inspection hook
  (window as unknown as Record<string, unknown>)['__CHOPPAH__'] = {
    getRun: () => run,
    startStage: (idx: ChoppahStageIndex) => launchStage(idx),
    castLeap: () => castLeapKrump(run, { x: run.berserker.pos.x, y: run.berserker.pos.y - 7 }),
    castSpin: () => castChoppaNado(run),
    castExWave: () => {
      run.berserker.rageEnergy = Math.max(run.berserker.rageEnergy, 100);
      return castExMegaWave(run, -Math.PI / 2);
    },
    castGodBerserk: () => {
      run.berserker.rageEnergy = MAX_RAGE_ENERGY;
      return activateGodBerserk(run);
    },
    castMeteor: () => {
      run.berserker.rageEnergy = MAX_RAGE_ENERGY;
      return castWarGodMeteor(run, { x: run.berserker.pos.x, y: run.berserker.pos.y - 6 });
    },
    step: (dt: number, steps = 1) => {
      const aim = computeAutoAimTarget();
      const inp: ChoppahInput = {
        moveX: 0,
        moveY: 0,
        aimAngle: aim.angle,
        aimWorld: aim.world,
        holdingPrimary: false,
      };
      for (let i = 0; i < steps; i++) stepChoppah(run, dt, inp);
    },
  };

  let lastTs = performance.now();
  const loop = (ts: number): void => {
    if (destroyed) return;
    const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;

    let moveX = stickMoveX;
    let moveY = stickMoveY;
    if (keys.has('a') || keys.has('arrowleft')) moveX -= 1;
    if (keys.has('d') || keys.has('arrowright')) moveX += 1;
    if (keys.has('w') || keys.has('arrowup')) moveY -= 1;
    if (keys.has('s') || keys.has('arrowdown')) moveY += 1;

    const aim = computeAutoAimTarget();
    stepChoppah(run, dt, {
      moveX,
      moveY,
      aimAngle: aim.angle,
      aimWorld: aim.world,
      holdingPrimary: holdingMousePrimary || holdingHudPrimary,
    });

    if (run.audioEvents.length > 0) {
      audio.drain(run.audioEvents, run.comboCount);
    }

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (canvas.width !== Math.round(vw * dpr) || canvas.height !== Math.round(vh * dpr)) {
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
      canvas.style.width = `${vw}px`;
      canvas.style.height = `${vh}px`;
    }

    updateChoppahCamera(cam, run, vw, vh, aim.angle, dt);
    renderChoppahFrame(ctx, cam, run, getArt(), dpr);

    // Draw subtle floating virtual stick indicator on mobile while dragging
    if (stickPointerId !== null && run.phase === 'playing') {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(stickOriginX, stickOriginY, 44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(74, 222, 128, 0.75)';
      ctx.beginPath();
      ctx.arc(stickOriginX + stickMoveX * 42, stickOriginY + stickMoveY * 42, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    hud.sync();
    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);

  return {
    destroy(): void {
      destroyed = true;
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      hud.destroy();
    },
  };
}
