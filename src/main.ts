/**
 * microrts · Sneaky-Hero Single-Player RTS Campaign (Mission 2: "Prison Break").
 * Renders the handcrafted 36x96 pixel-art canyon with a smooth hero-following
 * camera, crisp detector radii, autonomous Allied waves, and phone + desktop
 * controls.
 */
import buildInfo from 'virtual:build-info';
import {
  createPrisonBreakMission,
  getHackedUnit,
  getHero,
  issueMissionCommand,
  stepMission,
} from './game/mission_sim';
import type { Difficulty, MissionCommand, MissionState } from './game/mission_types';
import { TILE_PX } from './render/art';
import {
  renderMissionOverlay,
  renderMissionWorld,
  type MissionUiState,
} from './render/mission_canvas';
import { attachMissionInput } from './render/mission_input';
import { loadSprites, type SpriteBank } from './render/sprites';
import { makeCameraLayout, type PixelLayout } from './render/viewport';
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

const world = document.createElement('canvas');
const rawWorldCtx = world.getContext('2d');
if (!rawWorldCtx) throw new Error('2D canvas context unavailable');
const worldCtx: CanvasRenderingContext2D = rawWorldCtx;

buildStamp.textContent = `microrts · ${buildInfo.commit}${buildInfo.dirty ? '+' : ''}`;

const IDLE_UI: MissionUiState = {
  armed: null,
  pointerWorld: null,
  armoryOpen: false,
  cameraFree: false,
};

let mission: MissionState = createPrisonBreakMission('standard');
let sprites: SpriteBank | null = null;
let ui: MissionUiState = IDLE_UI;

let dpr = 1;
let cssW = 1;
let cssH = 1;
let layout: PixelLayout = makeCameraLayout(
  mission.map.width,
  mission.map.height,
  1,
  1,
  1,
  TILE_PX,
  mission.camera.x,
  mission.camera.y,
);

const syncLayout = (): void => {
  layout = makeCameraLayout(
    mission.map.width,
    mission.map.height,
    cssW,
    cssH,
    dpr,
    TILE_PX,
    mission.camera.x,
    mission.camera.y,
  );
  if (world.width !== layout.art.screenWidth || world.height !== layout.art.screenHeight) {
    world.width = layout.art.screenWidth;
    world.height = layout.art.screenHeight;
    worldCtx.imageSmoothingEnabled = false;
  }
};

const resize = (): void => {
  dpr = window.devicePixelRatio || 1;
  cssW = Math.max(1, canvas.clientWidth);
  cssH = Math.max(1, canvas.clientHeight);
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  syncLayout();
};
window.addEventListener('resize', resize);
resize();

const setUi = (patch: Partial<MissionUiState>): void => {
  ui = { ...ui, ...patch };
};

const dispatch = (cmd: MissionCommand): void => {
  issueMissionCommand(mission, cmd);
};

const snapCamera = (): void => {
  const hero = getHero(mission);
  if (hero) {
    mission.camera = { x: hero.x, y: hero.y - 3 };
  }
  setUi({ cameraFree: false });
};

const restartMission = (difficulty: Difficulty): void => {
  mission = createPrisonBreakMission(difficulty, mission.loadout);
  ui = IDLE_UI;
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
  getViewport: () => layout.css,
  getMission: () => mission,
  getUi: () => ui,
  setUi,
  dispatch,
  panCamera,
  setCamera,
});

// Desktop hotkeys: Q/W/E/R abilities, F calldown, Tab hacked unit, Space snap camera, P pause, Esc cancel
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    setUi({ armed: null, armoryOpen: false });
  } else if (e.code === 'Space') {
    e.preventDefault();
    snapCamera();
  } else if (e.code === 'KeyP') {
    dispatch({ type: 'togglePause' });
  } else if (e.code === 'KeyQ') {
    setUi({ armed: ui.armed === 0 ? null : 0 });
  } else if (e.code === 'KeyW') {
    setUi({ armed: ui.armed === 1 ? null : 1 });
  } else if (e.code === 'KeyE') {
    setUi({ armed: ui.armed === 2 ? null : 2 });
  } else if (e.code === 'KeyR') {
    setUi({ armed: ui.armed === 3 ? null : 3 });
  } else if (e.code === 'KeyF') {
    setUi({ armed: ui.armed === 'calldown' ? null : 'calldown' });
  } else if (e.code === 'Tab') {
    e.preventDefault();
    if (getHackedUnit(mission)) {
      setUi({ armed: ui.armed === 'orderHacked' ? null : 'orderHacked' });
    }
  }
});

void loadSprites('./sprites').then((bank) => {
  sprites = bank;
});

const FIXED_DT = 0.05; // 20 Hz deterministic simulation
let acc = 0;
let lastMs = performance.now();

function frame(nowMs: number): void {
  const dt = Math.min(0.1, Math.max(0, (nowMs - lastMs) / 1000));
  lastMs = nowMs;

  if (mission.outcome === 'playing' && !mission.paused && !ui.armoryOpen) {
    acc += dt;
    let steps = 0;
    while (acc >= FIXED_DT && steps < 5 && mission.outcome === 'playing') {
      stepMission(mission, FIXED_DT);
      acc -= FIXED_DT;
      steps++;
    }
  } else {
    acc = 0;
  }

  // Smooth hero-following camera (slightly biased north so you see ahead)
  if (!ui.cameraFree) {
    const hero = getHero(mission);
    if (hero) {
      const targetX = hero.x;
      const targetY = hero.y - 3.5;
      const lerp = 1 - Math.exp(-dt * 7.5);
      mission.camera = {
        x: mission.camera.x + (targetX - mission.camera.x) * lerp,
        y: mission.camera.y + (targetY - mission.camera.y) * lerp,
      };
    }
  }
  syncLayout();

  if (sprites) {
    renderMissionWorld(worldCtx, layout.art, sprites, mission, ui);
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0c1016';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    world,
    0,
    0,
    world.width,
    world.height,
    layout.deviceX,
    layout.deviceY,
    world.width * layout.scale,
    world.height * layout.scale,
  );
  renderMissionOverlay(ctx, layout.css, mission, dpr);
  hud.sync();

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
