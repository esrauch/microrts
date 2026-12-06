/**
 * microrts · the HQ Walker's endless climb: entry point.
 * Draws the 32x50 pixel-art world into an offscreen art buffer, scales it
 * integer-exact onto the viewport, renders crisp labels on top, and drives
 * the climb: one long-lived climb state, paused at each checkpoint for picks
 * and the shop, until the hull is gone.
 */
import buildInfo from 'virtual:build-info';
import { MAP_HEIGHT, MAP_WIDTH } from './game/defs';
import { createRun, endRun, leaveCheckpoint, reachCheckpoint, type RunState } from './game/run';
import { applyLoadout, createArenaState, issueArenaCommand, stepArena } from './game/sim';
import type { ArenaCommand, ArenaState, Vec2 } from './game/types';
import { TILE_PX } from './render/art';
import { renderArena, renderArenaOverlay, type RenderUiState } from './render/canvas';
import { attachCanvasInput } from './render/input';
import { loadSprites, type SpriteBank } from './render/sprites';
import { makePixelLayout, type PixelLayout } from './render/viewport';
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

const world = document.createElement('canvas');
const rawWorldCtx = world.getContext('2d');
if (!rawWorldCtx) throw new Error('2D canvas context unavailable');
const worldCtx: CanvasRenderingContext2D = rawWorldCtx;

buildStamp.textContent = `microrts · ${buildInfo.commit}${buildInfo.dirty ? '+' : ''}`;

const IDLE_UI: RenderUiState = {
  armedSlot: null,
  draggingAbility: false,
  pointerWorld: null,
  selectedSquad: null,
};

let run: RunState = createRun(Date.now() & 0xffff);
let arena: ArenaState = createArenaState(run);
let sprites: SpriteBank | null = null;
let ui: RenderUiState = IDLE_UI;

let dpr = 1;
let layout: PixelLayout = makePixelLayout(MAP_WIDTH, MAP_HEIGHT, 1, 1, 1, TILE_PX);

const resize = (): void => {
  dpr = window.devicePixelRatio || 1;
  const w = Math.max(1, canvas.clientWidth);
  const h = Math.max(1, canvas.clientHeight);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  layout = makePixelLayout(MAP_WIDTH, MAP_HEIGHT, w, h, dpr, TILE_PX);
  world.width = layout.art.screenWidth;
  world.height = layout.art.screenHeight;
  worldCtx.imageSmoothingEnabled = false;
};
window.addEventListener('resize', resize);
resize();

const setUi = (patch: Partial<RenderUiState>): void => {
  ui = { ...ui, ...patch };
};

const dispatchArena = (cmd: ArenaCommand): void => {
  if (run.phase !== 'climbing') return;
  issueArenaCommand(arena, run, cmd);
};

const continueClimb = (): void => {
  if (!leaveCheckpoint(run)) return;
  applyLoadout(arena, run);
  ui = IDLE_UI;
};

const restartRun = (): void => {
  run = createRun((Date.now() ^ 0x5a5a) & 0xffff);
  arena = createArenaState(run);
  ui = IDLE_UI;
};

const screenToWorld = (clientX: number, clientY: number): Vec2 => {
  const rect = canvas.getBoundingClientRect();
  return layout.css.screenToWorld(clientX - rect.left, clientY - rect.top);
};

const hud = createHud(hudRoot, {
  getRun: () => run,
  getArena: () => (run.phase === 'climbing' ? arena : null),
  getViewport: () => layout.css,
  getUi: () => ui,
  setUi,
  screenToWorld,
  dispatchArena,
  continueClimb,
  restartRun,
});

attachCanvasInput(canvas, {
  getViewport: () => layout.css,
  getPhase: () => run.phase,
  getArena: () => arena,
  getUi: () => ui,
  setUi,
  dispatchArena,
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    dispatchArena({ type: 'togglePause' });
  } else if (e.code === 'Escape') {
    setUi({ armedSlot: null, draggingAbility: false, selectedSquad: null });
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

  if (run.phase === 'climbing') {
    acc += dt;
    let steps = 0;
    while (acc >= FIXED_DT && steps < 5 && arena.outcome === 'playing') {
      stepArena(arena, run, FIXED_DT);
      acc -= FIXED_DT;
      steps++;
    }
    const report = { hullHp: arena.hq.hp, altitude: arena.scrollY };
    if (arena.outcome === 'checkpoint') {
      reachCheckpoint(run, report);
      ui = IDLE_UI;
    } else if (arena.outcome === 'destroyed') {
      endRun(run, report);
      ui = IDLE_UI;
    }
  } else {
    acc = 0;
  }

  // Draw pixel-art world buffer (the climb stays on screen behind the checkpoint and death screens)
  if (sprites) {
    renderArena(worldCtx, layout.art, sprites, arena, run, ui);
  }

  // Blit integer-scaled buffer onto screen canvas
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

  // Crisp text overlay at native DPR
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (run.phase === 'climbing') {
    renderArenaOverlay(ctx, layout.css, arena, ui);
  }

  hud.sync();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
