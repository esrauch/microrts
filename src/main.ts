/**
 * microrts · Space Orc Crusade (Default) & Legacy SC2 Proof-of-Concept Archives (`?legacy=1`).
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
import { EMPTY_ART_BANK, loadPaintedArtBank, type PaintedArtBank } from './render/art_bank';
import { renderMissionFrame, type MissionUiState } from './render/mission_canvas';
import { attachMissionInput } from './render/mission_input';
import { VfxEngine } from './render/vfx';
import { viewportAt, type Viewport } from './render/viewport';
import { mountSpaceOrcCrusade } from './ui/crusade_controller';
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

let art: PaintedArtBank = EMPTY_ART_BANK;
void loadPaintedArtBank().then((loaded) => {
  art = loaded;
});

const params = new URLSearchParams(window.location.search);
const isLegacyMode = params.get('legacy') === '1' || params.has('mission');

if (!isLegacyMode) {
  document.title = 'microrts · Space Orc Crusade';
  mountSpaceOrcCrusade(
    canvas,
    ctx,
    hudRoot,
    () => art,
    () => {
      const url = new URL(window.location.href);
      url.searchParams.set('legacy', '1');
      window.location.href = url.toString();
    },
  );
} else {
  mountLegacyArchives();
}

function parseInitialMissionId(): MissionId {
  const param = new URLSearchParams(window.location.search).get('mission');
  if (param === 'ghost_of_a_chance') return 'ghost_of_a_chance';
  if (param === 'enemy_within') return 'enemy_within';
  if (param === 'supreme') return 'supreme';
  return 'breakout';
}

function mountLegacyArchives(): void {
  const IDLE_UI: MissionUiState = {
    armed: null,
    pointerWorld: null,
    cameraFree: false,
  };

  let mission: MissionState = launchMission(parseInitialMissionId(), 'standard');
  document.title = `microrts (Archives) · ${mission.title}`;
  let ui: MissionUiState = IDLE_UI;
  const vfx = new VfxEngine();

  let dpr = 1;
  let cssW = 1;
  let cssH = 1;
  let zoom = 1.0;

  function makeHdCameraViewport(): Viewport {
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
    document.title = `microrts (Archives) · ${mission.title}`;
    const url = new URL(window.location.href);
    url.searchParams.set('legacy', '1');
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

  const hud: MissionHudController = createMissionHud(hudRoot, {
    getMission: () => mission,
    getUi: () => ui,
    setUi,
    dispatch,
    selectMission,
    snapCamera,
  });

  // Back-to-Crusade button in bottom-left corner of Legacy Archives mode
  const backBtn = document.createElement('button');
  backBtn.textContent = '← SPACE ORC CRUSADE';
  backBtn.style.cssText =
    'position:fixed;left:8px;bottom:84px;z-index:35;cursor:pointer;padding:4px 8px;font:900 10px ui-monospace,monospace;background:#ca8a04;color:#05070a;border:2px solid #05070a;box-shadow:0 2px 0 #05070a;';
  backBtn.addEventListener('click', () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('legacy');
    url.searchParams.delete('mission');
    window.location.href = url.toString();
  });
  document.body.appendChild(backBtn);

  attachMissionInput(canvas, {
    getViewport: () => viewport,
    getMission: () => mission,
    getUi: () => ui,
    setUi,
    dispatch,
    panCamera,
    setCamera,
  });

  const triggerHotkeySlot = (slot: SpellSlot): void => {
    if (!mission.hero.unlockedSlots[slot]) return;
    const spec = getActiveSpellSpec(mission, slot);
    if (spec.instant) {
      dispatch({ type: 'castSpell', slot });
      setUi({ armed: null });
    } else {
      setUi({ armed: ui.armed === slot ? null : slot });
    }
  };

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
      setUi({ armed: null });
    } else if (e.code === 'Space') {
      e.preventDefault();
      snapCamera();
    } else if (e.code === 'KeyP') {
      dispatch({ type: 'togglePause' });
    } else if (e.code === 'KeyM') {
      hud.openMissionSelector();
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
}
