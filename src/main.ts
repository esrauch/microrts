/**
 * microrts · Multi-Mission Single-Hero Tactical RTS entry point (Native-HD Renderer).
 * Supports Mission 1 ("Breakout") & Mission 2 ("Ghost of a Chance") via the Level Selector.
 */
import buildInfo from 'virtual:build-info';
import { getActiveSpellSpec, getHero, issueMissionCommand, stepMission } from './game/mission_sim';
import { launchMission } from './game/missions';
import type {
  Difficulty,
  MissionCommand,
  MissionId,
  MissionState,
  SpellSlot,
} from './game/mission_types';
import {
  EMPTY_ART_BANK,
  loadPaintedArtBank,
  loadRhythmArtBank,
  type PaintedArtBank,
} from './render/art_bank';
import { renderMissionFrame, type MissionUiState } from './render/mission_canvas';
import { attachMissionInput } from './render/mission_input';
import { VfxEngine } from './render/vfx';
import { viewportAt, type Viewport } from './render/viewport';
import { mountRhythmCommander, type RhythmModeController } from './rhythm/controller';
import { createMissionHud, type MissionHudController } from './ui/mission_hud';

const rawCanvas = document.querySelector<HTMLCanvasElement>('#game');
const rawHudRoot = document.querySelector<HTMLDivElement>('#hud-root');
const buildStamp = document.querySelector<HTMLDivElement>('#build-stamp');
if (!rawCanvas || !rawHudRoot || !buildStamp) {
  throw new Error('index.html is missing #game, #hud-root, or #build-stamp');
}
const canvas: HTMLCanvasElement = rawCanvas;
const hudRoot: HTMLDivElement = rawHudRoot;
const rawCtx = canvas.getContext('2d');
if (!rawCtx) throw new Error('2D canvas context unavailable');
const ctx: CanvasRenderingContext2D = rawCtx;

buildStamp.textContent = `microrts · ${buildInfo.commit}${buildInfo.dirty ? '+' : ''}`;

function parseInitialMissionId(): MissionId {
  const param = new URLSearchParams(window.location.search).get('mission');
  if (param === 'ghost_of_a_chance') return 'ghost_of_a_chance';
  if (param === 'enemy_within') return 'enemy_within';
  return 'breakout';
}

const IDLE_UI: MissionUiState = {
  armed: null,
  pointerWorld: null,
  cameraFree: false,
};

let mission: MissionState = launchMission(parseInitialMissionId(), 'standard');
document.title = `microrts · ${mission.title}`;
let ui: MissionUiState = IDLE_UI;
let art: PaintedArtBank = EMPTY_ART_BANK;
const vfx = new VfxEngine();

const initialModeParam = new URLSearchParams(window.location.search).get('mode');
if (initialModeParam === 'rhythm') {
  // Fast-load the 14 Rhythm PNGs first (~150ms), then hydrate full RTS bank in background
  void loadRhythmArtBank().then((fast) => {
    if (art.version < fast.version) art = fast;
  });
}
void loadPaintedArtBank().then((loaded) => {
  art = { ...loaded, version: 2 };
});

let dpr = 1;
let cssW = 1;
let cssH = 1;
let zoom = 1.0;

function makeHdCameraViewport(): Viewport {
  // Zoomed-in classic SC1 / Red Alert tactical framing (~20.5 tiles desktop, ~12 tiles mobile)
  const baseTilesW = cssW < cssH ? 12.0 : 20.5;
  const tileSize = Math.max(18, (cssW / baseTilesW) * zoom);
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
window.visualViewport?.addEventListener('resize', resize);
resize();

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

const selectMission = (id: MissionId, difficulty: Difficulty): void => {
  mission = launchMission(id, difficulty);
  document.title = `microrts · ${mission.title}`;
  const url = new URL(window.location.href);
  url.searchParams.set('mission', id);
  window.history.replaceState(null, '', url.toString());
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

let hud: MissionHudController | null = null;
let rhythmMode: RhythmModeController | null = null;

function mountClassicHud(): void {
  hud = createMissionHud(hudRoot, {
    getMission: () => mission,
    getUi: () => ui,
    setUi,
    dispatch,
    selectMission,
    snapCamera,
    launchRhythmMode: () => enterRhythmMode(),
  });
}

function enterRhythmMode(): void {
  if (rhythmMode) return;
  hud = null;
  document.title = 'microrts · Space Orc Rhythm Commander';
  const url = new URL(window.location.href);
  url.searchParams.set('mode', 'rhythm');
  window.history.replaceState(null, '', url.toString());
  rhythmMode = mountRhythmCommander(canvas, hudRoot, () => exitRhythmMode());
}

function exitRhythmMode(): void {
  if (!rhythmMode) return;
  rhythmMode.destroy();
  rhythmMode = null;
  const url = new URL(window.location.href);
  url.searchParams.delete('mode');
  window.history.replaceState(null, '', url.toString());
  document.title = `microrts · ${mission.title}`;
  mountClassicHud();
  hud?.openMissionSelector();
}

const initialMode = new URLSearchParams(window.location.search).get('mode');
if (initialMode === 'rhythm') {
  enterRhythmMode();
} else {
  mountClassicHud();
}

attachMissionInput(canvas, {
  getViewport: () => viewport,
  getMission: () => mission,
  getUi: () => ui,
  setUi: (patch) => {
    if (rhythmMode) return;
    setUi(patch);
  },
  dispatch: (cmd) => {
    if (rhythmMode) return;
    dispatch(cmd);
  },
  panCamera: (dx, dy) => {
    if (rhythmMode) return;
    panCamera(dx, dy);
  },
  setCamera: (x, y) => {
    if (rhythmMode) return;
    setCamera(x, y);
  },
});

const triggerHotkeySlot = (slot: SpellSlot): void => {
  if (rhythmMode) return;
  if (!mission.hero.unlockedSlots[slot]) return;
  const spec = getActiveSpellSpec(mission, slot);
  if (spec.instant) {
    dispatch({ type: 'castSpell', slot });
    setUi({ armed: null });
  } else {
    setUi({ armed: ui.armed === slot ? null : slot });
  }
};

// Generalized hotkeys: Q/W/E/R for active hero's 4 spells, Space snap, P pause, M Mission Selector
window.addEventListener('keydown', (e) => {
  if (rhythmMode) return;
  if (e.code === 'Escape') {
    setUi({ armed: null });
  } else if (e.code === 'Space') {
    e.preventDefault();
    snapCamera();
  } else if (e.code === 'KeyP') {
    dispatch({ type: 'togglePause' });
  } else if (e.code === 'KeyM') {
    hud?.openMissionSelector();
  } else if (e.code === 'KeyQ') {
    triggerHotkeySlot(0);
  } else if (e.code === 'KeyW') {
    triggerHotkeySlot(1);
  } else if (e.code === 'KeyE') {
    triggerHotkeySlot(2);
  } else if (e.code === 'KeyR') {
    triggerHotkeySlot(3);
  }
});

const FIXED_DT = 0.05;
let acc = 0;
let lastMs = performance.now();

function frame(nowMs: number): void {
  const dt = Math.min(0.1, Math.max(0, (nowMs - lastMs) / 1000));
  lastMs = nowMs;

  if (canvas.clientWidth !== cssW || canvas.clientHeight !== cssH) {
    resize();
  }

  if (rhythmMode) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    rhythmMode.updateAndRender(ctx, cssW, cssH, dpr, dt, art);
    requestAnimationFrame(frame);
    return;
  }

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
  hud?.sync();

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
