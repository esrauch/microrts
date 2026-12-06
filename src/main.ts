/**
 * microrts: a top-down micro-RTS in retro pixel art. The world is drawn into a
 * small buffer at `TILE_PX` art pixels per tile, then scaled up onto the screen
 * canvas by a whole number of device pixels, with text drawn crisply on top.
 */
import buildInfo from 'virtual:build-info';
import { applyCommand, createMission, stepMission } from './game/sim';
import type { Command, MissionId } from './game/types';
import { type RenderUiState, renderGame, renderOverlay } from './render/canvas';
import { attachCanvasInput } from './render/input';
import { type SpriteBank, loadSprites } from './render/sprites';
import { type PixelLayout, makePixelLayout } from './render/viewport';
import { createHud } from './ui/hud';

const canvas = document.querySelector<HTMLCanvasElement>('#game');
const hudRoot = document.querySelector<HTMLDivElement>('#hud-root');
const buildStamp = document.querySelector<HTMLDivElement>('#build-stamp');
if (!canvas || !hudRoot || !buildStamp) {
  throw new Error('index.html is missing #game, #hud-root, or #build-stamp');
}
const rawCtx = canvas.getContext('2d');
if (!rawCtx) throw new Error('2D canvas context unavailable');
const ctx: CanvasRenderingContext2D = rawCtx;

/** Art pixels per map tile; the sprites in `public/sprites` are baked for this (`tools/sprites/bake.ts`). */
const TILE_PX = 16;
const world = document.createElement('canvas');
const rawWorldCtx = world.getContext('2d');
if (!rawWorldCtx) throw new Error('2D canvas context unavailable');
const worldCtx: CanvasRenderingContext2D = rawWorldCtx;

buildStamp.textContent = `microrts · ${buildInfo.commit}${buildInfo.dirty ? '+' : ''}`;

let currentMission: MissionId = 'last-stand';
let state = createMission(currentMission);
let sprites: SpriteBank | null = null;
let ui: RenderUiState = {
  selectedPadId: null,
  draggingBanner: false,
  pointerWorld: null,
};

let dpr = 1;
let layout: PixelLayout = makePixelLayout(state.map.width, state.map.height, 1, 1, 1, TILE_PX);

const resize = (): void => {
  dpr = window.devicePixelRatio || 1;
  const w = Math.max(1, canvas.clientWidth);
  const h = Math.max(1, canvas.clientHeight);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  layout = makePixelLayout(state.map.width, state.map.height, w, h, dpr, TILE_PX);
  world.width = layout.art.screenWidth;
  world.height = layout.art.screenHeight;
  worldCtx.imageSmoothingEnabled = false;
};
window.addEventListener('resize', resize);
resize();

const dispatch = (cmd: Command): void => {
  applyCommand(state, 'player', cmd);
};

const setUi = (patch: Partial<RenderUiState>): void => {
  ui = { ...ui, ...patch };
};

const restart = (): void => {
  state = createMission(currentMission);
  ui = {
    selectedPadId: null,
    draggingBanner: false,
    pointerWorld: null,
  };
};

const switchMission = (): void => {
  currentMission = currentMission === 'day-night' ? 'last-stand' : 'day-night';
  restart();
};

const hud = createHud(hudRoot, {
  dispatch,
  getUi: () => ui,
  setUi,
  restart,
  switchMission,
});

attachCanvasInput(canvas, {
  getViewport: () => layout.css,
  getState: () => state,
  getUi: () => ui,
  setUi,
  dispatch,
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    dispatch({ type: 'togglePause' });
  } else if (e.code === 'Escape') {
    setUi({ selectedPadId: null });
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

  acc += dt;
  let steps = 0;
  while (acc >= FIXED_DT && steps < 5) {
    stepMission(state, FIXED_DT);
    acc -= FIXED_DT;
    steps++;
  }

  renderGame(worldCtx, layout.art, sprites, state, ui);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#141a14';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.drawImage(
    world,
    layout.deviceX,
    layout.deviceY,
    world.width * layout.scale,
    world.height * layout.scale,
  );
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  renderOverlay(ctx, layout.css, state, ui);
  hud.sync(state, layout.css, ui);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
