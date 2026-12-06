/**
 * microrts · Fleeing HQ Walker roguelike entry point.
 * Draws the 32x50 pixel-art world into an offscreen art buffer, scales it
 * integer-exact onto the viewport, renders crisp labels on top, and drives
 * the full RunState <-> ArenaState <-> Fork-in-the-Road loop.
 */
import buildInfo from 'virtual:build-info';
import { buildForkMap } from './game/arenas';
import { MAP_HEIGHT, MAP_WIDTH } from './game/defs';
import {
  completeArena,
  createRun,
  pickForkNode,
  reachableNextNodes,
  type RunState,
} from './game/run';
import { createArenaState, issueArenaCommand, stepArena } from './game/sim';
import type { ArenaCommand, ArenaState, Vec2 } from './game/types';
import { TILE_PX } from './render/art';
import {
  renderArena,
  renderArenaOverlay,
  renderFork,
  renderForkOverlay,
  type RenderUiState,
} from './render/canvas';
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

const forkMap = buildForkMap();
let run: RunState = createRun(Date.now() & 0xffff);
let arena: ArenaState | null = createArenaState(run);
let sprites: SpriteBank | null = null;
let forkAnimTime = 0;

let ui: RenderUiState = {
  armedSlot: null,
  draggingAbility: false,
  pointerWorld: null,
};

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

const syncArenaForPhase = (): void => {
  if (run.phase === 'arena') {
    if (!arena) {
      arena = createArenaState(run);
    }
  } else {
    arena = null;
    ui = { armedSlot: null, draggingAbility: false, pointerWorld: null };
  }
};

const dispatchArena = (cmd: ArenaCommand): void => {
  if (run.phase !== 'arena' || !arena) return;
  issueArenaCommand(arena, run, cmd);
};

const pickFork = (nodeId: string): void => {
  if (pickForkNode(run, nodeId)) {
    syncArenaForPhase();
  }
};

const restartRun = (): void => {
  run = createRun((Date.now() ^ 0x5a5a) & 0xffff);
  arena = createArenaState(run);
  ui = { armedSlot: null, draggingAbility: false, pointerWorld: null };
};

const screenToWorld = (clientX: number, clientY: number): Vec2 => {
  const rect = canvas.getBoundingClientRect();
  return layout.css.screenToWorld(clientX - rect.left, clientY - rect.top);
};

const hud = createHud(hudRoot, {
  getRun: () => run,
  getArena: () => arena,
  getUi: () => ui,
  setUi,
  screenToWorld,
  dispatchArena,
  onRunStateChanged: syncArenaForPhase,
  restartRun,
});

attachCanvasInput(canvas, {
  getViewport: () => layout.css,
  getPhase: () => run.phase,
  getArena: () => arena,
  getReachableNodes: () => reachableNextNodes(run),
  getUi: () => ui,
  setUi,
  dispatchArena,
  pickFork,
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    dispatchArena({ type: 'togglePause' });
  } else if (e.code === 'Escape') {
    setUi({ armedSlot: null, draggingAbility: false });
  } else if (e.code === 'KeyM') {
    hud.toggleMap();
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

  if (run.phase === 'arena' && arena) {
    acc += dt;
    let steps = 0;
    while (acc >= FIXED_DT && steps < 5 && arena.outcome === 'playing') {
      stepArena(arena, run, FIXED_DT);
      acc -= FIXED_DT;
      steps++;
    }
    if (arena.outcome !== 'playing') {
      completeArena(run, {
        outcome: arena.outcome,
        hullHp: arena.hq.hp,
        bankOreGained: arena.bankOreEarned,
        totalOreSalvaged: arena.totalOreSalvaged,
        kills: arena.kills,
        killsByPadDelta: arena.killsByPad,
      });
      syncArenaForPhase();
    }
  } else {
    acc = 0;
    forkAnimTime += dt;
  }

  // Draw pixel-art world buffer
  if (sprites) {
    if (run.phase === 'arena' && arena) {
      renderArena(worldCtx, layout.art, sprites, arena, run, ui);
    } else {
      renderFork(
        worldCtx,
        layout.art,
        sprites,
        forkMap,
        reachableNextNodes(run),
        run,
        forkAnimTime,
      );
    }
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
  if (run.phase === 'arena' && arena) {
    renderArenaOverlay(ctx, layout.css, arena);
  } else if (run.phase === 'fork') {
    renderForkOverlay(ctx, layout.css, reachableNextNodes(run));
  }

  hud.sync();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
