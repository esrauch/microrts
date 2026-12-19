/**
 * Zero-Steering Desktop + Mobile Browser Controller for GET TO DA CHOPPAH.
 * - Zero steering! No virtual joystick, no mouse aim, no WASD lane wandering.
 * - 4 deliberate color-coded counter buttons:
 *   - Q / 1 / A / ArrowLeft  -> PINK: CHOPPA / PARRY
 *   - W / 2 / Space / ArrowUp -> ORANGE: LEAP KRUMP
 *   - E / 3 / D / ArrowRight -> CYAN: KLAW HARPOON
 *   - R / 4 / F / Shift      -> EMERALD: EX WAVE / 5/5 GOD-BERSERK
 *   - M                      -> Toggle SFX Mute
 */
import {
  createChoppahRun,
  loadChoppahStage,
  MAX_RAGE_ENERGY,
  pressCounterButton,
  startChoppahStage,
  stepChoppah,
} from '../game/choppah_sim';
import type { ChoppahRunState, ChoppahStageIndex, CounterButton } from '../game/choppah_types';
import type { PaintedArtBank } from '../render/art_bank';
import {
  createChoppahCamera,
  renderChoppahFrame,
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

  let rafId = 0;
  let destroyed = false;

  const launchStage = (stageIndex?: ChoppahStageIndex): void => {
    audio.unlock();
    startChoppahStage(run, stageIndex);
    cam = createChoppahCamera(run);
  };

  const triggerButton = (btn: CounterButton): boolean => {
    audio.unlock();
    return pressCounterButton(run, btn);
  };

  const hud = createChoppahHud(hudRoot, {
    getRun: () => run,
    isMuted: () => muted,
    onSelectStage(idx: ChoppahStageIndex): void {
      loadChoppahStage(run, idx, 'title');
      cam = createChoppahCamera(run);
    },
    onStartStage(idx?: ChoppahStageIndex): void {
      launchStage(idx);
    },
    onNextStage(): void {
      const next = Math.min(3, run.stageIndex + 1) as ChoppahStageIndex;
      launchStage(next);
    },
    onBackToTitle(): void {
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
    onPressButton(btn: CounterButton): void {
      triggerButton(btn);
    },
  });

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === 'm') {
      muted = !muted;
      audio.setMuted(muted);
      return;
    }
    if (run.phase !== 'playing') return;

    if (k === 'q' || k === '1' || k === 'a' || k === 'arrowleft') {
      e.preventDefault();
      triggerButton('choppa');
    } else if (k === 'w' || k === '2' || k === ' ' || k === 'arrowup') {
      e.preventDefault();
      triggerButton('leap');
    } else if (k === 'e' || k === '3' || k === 'd' || k === 'arrowright') {
      e.preventDefault();
      triggerButton('harpoon');
    } else if (k === 'r' || k === '4' || k === 'f' || k === 'shift') {
      e.preventDefault();
      triggerButton('rage');
    }
  };

  const onContextMenu = (e: MouseEvent): void => e.preventDefault();

  window.addEventListener('keydown', onKeyDown);
  canvas.addEventListener('contextmenu', onContextMenu);

  // QA inspection hook
  (window as unknown as Record<string, unknown>)['__CHOPPAH__'] = {
    getRun: () => run,
    startStage: (idx: ChoppahStageIndex) => launchStage(idx),
    press: (btn: CounterButton) => triggerButton(btn),
    fillRage: () => {
      run.berserker.rageEnergy = MAX_RAGE_ENERGY;
    },
    step: (dt: number, steps = 1) => {
      for (let i = 0; i < steps; i++) stepChoppah(run, dt);
    },
  };

  let lastTs = performance.now();
  const loop = (ts: number): void => {
    if (destroyed) return;
    const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;

    stepChoppah(run, dt);

    if (run.audioEvents.length > 0) {
      audio.drain(run.audioEvents, run.streak);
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

    updateChoppahCamera(cam, run, vw, vh, dt);
    renderChoppahFrame(ctx, cam, run, getArt(), dpr);

    hud.sync();
    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);

  return {
    destroy(): void {
      destroyed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      canvas.removeEventListener('contextmenu', onContextMenu);
      hud.destroy();
    },
  };
}
