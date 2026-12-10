/**
 * microrts · Authentic SC2 "Breakout" Mechanical Prototype entry point (Native-HD Renderer).
 */
import buildInfo from 'virtual:build-info';
import {
  createPrisonBreakMission,
  getHero,
  issueMissionCommand,
  stepMission,
} from './game/mission_sim';
import type { Difficulty, MissionCommand, MissionState } from './game/mission_types';
import { EMPTY_ART_BANK, loadPaintedArtBank, type PaintedArtBank } from './render/art_bank';
import { renderMissionFrame, type MissionUiState } from './render/mission_canvas';
import { attachMissionInput } from './render/mission_input';
import { VfxEngine } from './render/vfx';
import { viewportAt, type Viewport } from './render/viewport';
import { createMissionHud } from './ui/mission_hud';

const rawCanvas = document.querySelector<HTMLCanvasElement>('#game');
const hudRoot = document.querySelector<HTMLDivElement>('#hud-root');
const buildStamp = document.querySelector<HTMLDivElement>('#build-stamp');
if (!rawCanvas || !hudRoot || !buildStamp) {
  throw new Error('index.html is missing #game, #hud-root, or #build-stamp');
}
const canvas: HTMLCanvasElement = rawCanvas;
const rawCtx = canvas.getContext('2d');
if (!rawCtx) throw new Error('2D canvas context unavailable');
const ctx: CanvasRenderingContext2D = rawCtx;

buildStamp.textContent = `microrts · ${buildInfo.commit}${buildInfo.dirty ? '+' : ''}`;

const IDLE_UI: MissionUiState = {
  armed: null,
  pointerWorld: null,
  cameraFree: false,
};

let mission: MissionState = createPrisonBreakMission('standard');
let ui: MissionUiState = IDLE_UI;
let art: PaintedArtBank = EMPTY_ART_BANK;
const vfx = new VfxEngine();

void loadPaintedArtBank().then((loaded) => {
  art = loaded;
});

let dpr = 1;
let cssW = 1;
let cssH = 1;
let zoom = 1.0;

function makeHdCameraViewport(): Viewport {
  // Show ~30 tiles across on desktop (~42 px/tile), ~17 tiles across on portrait phone (~23 px/tile)
  const baseTilesW = cssW < cssH ? 17.5 : 30.5;
  const tileSize = Math.max(16, (cssW / baseTilesW) * zoom);
  const viewTilesW = cssW / tileSize;
  const viewTilesH = cssH / tileSize;

  const clampedX =
    viewTilesW >= mission.map.width
      ? mission.map.width / 2
      : Math.max(viewTilesW / 2, Math.min(mission.map.width - viewTilesW / 2, mission.camera.x));
  const clampedY =
    viewTilesH >= mission.map.height
      ? mission.map.height / 2
      : Math.max(viewTilesH / 2, Math.min(mission.map.height - viewTilesH / 2, mission.camera.y));

  return viewportAt(
    mission.map.width,
    mission.map.height,
    cssW,
    cssH,
    tileSize,
    cssW / 2 - clampedX * tileSize,
    cssH / 2 - clampedY * tileSize,
  );
}

let viewport: Viewport = makeHdCameraViewport();

const syncLayout = (): void => {
  viewport = makeHdCameraViewport();
};

const resize = (): void => {
  dpr = Math.min(2.5, window.devicePixelRatio || 1);
  cssW = Math.max(1, canvas.clientWidth);
  cssH = Math.max(1, canvas.clientHeight);
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  syncLayout();
};
window.addEventListener('resize', resize);
resize();

// Smooth mouse-wheel tactical zoom on desktop
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
    zoom = Math.max(0.65, Math.min(1.65, zoom * factor));
    syncLayout();
  },
  { passive: false },
);

const setUi = (patch: Partial<MissionUiState>): void => {
  ui = { ...ui, ...patch };
};

const dispatch = (cmd: MissionCommand): void => {
  issueMissionCommand(mission, cmd);
};

const snapCamera = (): void => {
  const hero = getHero(mission);
  if (hero) {
    mission.camera = { x: hero.x - 1.5, y: hero.y - 1.5 };
  }
  setUi({ cameraFree: false });
};

const restartMission = (difficulty: Difficulty): void => {
  mission = createPrisonBreakMission(difficulty);
  ui = IDLE_UI;
  vfx.reset();
  syncLayout();
};

const panCamera = (dx: number, dy: number): void => {
  mission.camera = {
    x: Math.max(0, Math.min(mission.map.width, mission.camera.x + dx)),
    y: Math.max(0, Math.min(mission.map.height, mission.camera.y + dy)),
  };
};

const setCamera = (x: number, y: number): void => {
  mission.camera = {
    x: Math.max(0, Math.min(mission.map.width, x)),
    y: Math.max(0, Math.min(mission.map.height, y)),
  };
};

const hud = createMissionHud(hudRoot, {
  getMission: () => mission,
  getUi: () => ui,
  setUi,
  dispatch,
  restartMission,
  snapCamera,
});

attachMissionInput(canvas, {
  getViewport: () => viewport,
  getMission: () => mission,
  getUi: () => ui,
  setUi,
  dispatch,
  panCamera,
  setCamera,
});

// Desktop hotkeys: Q Mind Blast, W instant Psi Shield, E instant Consumption, R Nuke, Space snap, P pause
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    setUi({ armed: null });
  } else if (e.code === 'Space') {
    e.preventDefault();
    snapCamera();
  } else if (e.code === 'KeyP') {
    dispatch({ type: 'togglePause' });
  } else if (e.code === 'KeyQ' && mission.hero.unlocked.mindBlast) {
    setUi({ armed: ui.armed === 0 ? null : 0 });
  } else if (e.code === 'KeyW') {
    dispatch({ type: 'castPsiShield' });
    setUi({ armed: null });
  } else if (e.code === 'KeyE') {
    dispatch({ type: 'castConsumption' });
    setUi({ armed: null });
  } else if (e.code === 'KeyR' && mission.hero.unlocked.nuke) {
    setUi({ armed: ui.armed === 3 ? null : 3 });
  }
});

const FIXED_DT = 0.05;
let acc = 0;
let lastMs = performance.now();

function frame(nowMs: number): void {
  const dt = Math.min(0.1, Math.max(0, (nowMs - lastMs) / 1000));
  lastMs = nowMs;

  if (mission.outcome === 'playing' && !mission.paused) {
    acc += dt;
    let steps = 0;
    while (acc >= FIXED_DT && steps < 5 && mission.outcome === 'playing') {
      stepMission(mission, FIXED_DT);
      acc -= FIXED_DT;
      steps++;
    }
    vfx.update(mission, dt);
  } else {
    acc = 0;
  }

  if (!ui.cameraFree) {
    const hero = getHero(mission);
    if (hero) {
      const targetX = hero.x - 1.5;
      const targetY = hero.y - 1.5;
      const lerp = 1 - Math.exp(-dt * 7.5);
      mission.camera = {
        x: mission.camera.x + (targetX - mission.camera.x) * lerp,
        y: mission.camera.y + (targetY - mission.camera.y) * lerp,
      };
    }
  }
  syncLayout();

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  renderMissionFrame(ctx, viewport, mission, ui, vfx, art, dpr);
  hud.sync();

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
