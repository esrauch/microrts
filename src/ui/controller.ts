/**
 * Main interactive game controller for BREACH BOYZ.
 * - One-thumb Auto 0.25x Bullet-Time aiming with 36px Orc snap-ring
 * - Mid-flight Rokkit War-God Gust steering
 * - Instant mid-air Squig-Bomber tap-detonation
 * - Smooth camera pan & PSP-style ZOOM overview toggle
 * - Desktop hotkeys (1-6, Space, Z, F, R)
 */
import { loadProgress, recordStageResult, saveProgress } from '../game/progress';
import {
  applyTapToy,
  BAZOOKA_GRAVITY,
  computeBazookaVelocity,
  computeRokkitVelocity,
  createStageState,
  detonateSquig,
  dropOrbitalJunk,
  findBestBazookaOrc,
  findNearestOrc,
  fireBazooka,
  launchRokkit,
  previewTrajectory,
  PURPLE_RADIUS,
  ROKKIT_GRAVITY,
  SNAP_RADIUS,
  splashPurplePaint,
  steerRokkitGust,
  stepGame,
} from '../game/sim';
import { getStageById, STAGES } from '../game/stages';
import {
  TOY_META,
  TOY_ORDER,
  type BreachProgress,
  type GameState,
  type ToyId,
} from '../game/types';
import { loadBreachArtBank } from '../render/art_bank';
import { createBreachRenderer, type AimPreview, type CameraState } from '../render/canvas';
import { createBreachAudio } from './audio';
import { createBreachHud } from './hud';

interface PointerDrag {
  pointerId: number;
  kind: 'aim_orc' | 'gust_rokkit' | 'drop_sky' | 'splash_area' | 'pan';
  orcId?: number | undefined;
  startScreenX: number;
  startScreenY: number;
  lastScreenX: number;
  lastScreenY: number;
  worldX: number;
  worldY: number;
  movedPx: number;
}

export interface BreachDebugHandle {
  getState(): GameState;
  getProgress(): BreachProgress;
  startStage(id: number): void;
  setMapVisible(show: boolean): void;
  selectToy(toy: ToyId): void;
  toggleZoom(): void;
  setAimPreview(aim: AimPreview | null): void;
}

declare global {
  interface Window {
    __BREACH__?: BreachDebugHandle;
  }
}

function pickInitialToy(state: GameState): ToyId {
  for (const id of TOY_ORDER) {
    if (state.toys[id] > 0) return id;
  }
  return 'rokkit';
}

export function mountBreachBoyz(canvas: HTMLCanvasElement, hudRoot: HTMLElement): () => void {
  let progress = loadProgress();
  const audio = createBreachAudio(progress.muted);
  let state = createStageState(getStageById(1));

  let selectedToy: ToyId = pickInitialToy(state);
  let speed2x = false;
  let paused = false;
  let showMap = true; // Opens on crisp Stage Select splash!
  let recordedResult = false;
  let drag: PointerDrag | null = null;
  let aimPreview: AimPreview | null = null;
  let forcedAimPreview: AimPreview | null = null;

  const cam: CameraState = {
    x: state.stage.dropPod.x + 120,
    y: state.stage.height * 0.52,
    zoomOverview: false,
    scale: 2,
    viewW: window.innerWidth,
    viewH: window.innerHeight,
  };

  const art = loadBreachArtBank(() => {
    renderer.invalidateTerrain();
  });
  const renderer = createBreachRenderer(canvas, art);

  const resetStage = (stageId: number, hideMap = true): void => {
    state = createStageState(getStageById(stageId));
    selectedToy = pickInitialToy(state);
    paused = false;
    recordedResult = false;
    drag = null;
    aimPreview = null;
    forcedAimPreview = null;
    if (hideMap) showMap = false;
    const lead = window.innerWidth < 560 ? 78 : 135;
    cam.x = Math.min(state.terrain.width * 0.5, state.stage.dropPod.x + lead);
    cam.y = state.stage.height * 0.54;
    renderer.invalidateTerrain();
    syncHud();
  };

  const syncHud = (): void => {
    const meta = TOY_META[selectedToy];
    hud.sync(state, progress, {
      selectedToy,
      zoomOverview: cam.zoomOverview,
      speed2x,
      paused,
      muted: audio.isMuted(),
      showMap,
      activeToyTip: `${meta.label} (${meta.hotkey}): ${meta.desc}`,
    });
  };

  const hud = createBreachHud(hudRoot, {
    onSelectToy(toy): void {
      audio.unlock();
      selectedToy = toy;
      syncHud();
    },
    onToggleZoom(): void {
      audio.unlock();
      cam.zoomOverview = !cam.zoomOverview;
      syncHud();
    },
    onToggleSpeed(): void {
      audio.unlock();
      speed2x = !speed2x;
      syncHud();
    },
    onTogglePause(): void {
      audio.unlock();
      paused = !paused;
      syncHud();
    },
    onRestart(): void {
      audio.unlock();
      resetStage(state.stage.id, true);
    },
    onToggleMute(): void {
      const next = !audio.isMuted();
      audio.setMuted(next);
      progress = { ...progress, muted: next };
      saveProgress(progress);
      syncHud();
    },
    onOpenMap(): void {
      audio.unlock();
      showMap = !showMap;
      drag = null;
      aimPreview = null;
      syncHud();
    },
    onStartStage(stageId): void {
      audio.unlock();
      resetStage(stageId, true);
    },
    onToggleUnlockAll(): void {
      progress = { ...progress, unlockAll: !progress.unlockAll };
      saveProgress(progress);
      syncHud();
    },
    onNextStage(): void {
      audio.unlock();
      const nextId = Math.min(STAGES.length, state.stage.id + 1);
      resetStage(nextId, true);
    },
  });

  const handleResize = (): void => {
    renderer.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
    renderer.clampCamera(state, cam);
  };
  handleResize();
  window.addEventListener('resize', handleResize);

  const buildAimPreview = (d: PointerDrag): AimPreview | null => {
    if (d.kind === 'drop_sky') {
      return {
        toy: 'junk_pour',
        active: true,
        bulletTime: true,
        startX: d.worldX,
        startY: 0,
        targetX: d.worldX,
        targetY: d.worldY,
        points: [],
      };
    }
    if (d.kind === 'splash_area') {
      return {
        toy: 'purple',
        active: true,
        bulletTime: true,
        startX: d.worldX,
        startY: d.worldY,
        targetX: d.worldX,
        targetY: d.worldY,
        points: [],
        radius: PURPLE_RADIUS,
      };
    }
    if (d.kind === 'aim_orc' && d.orcId !== undefined) {
      const orc = state.orcs.find((o) => o.id === d.orcId && o.alive);
      if (!orc) return null;
      const startX = orc.x;
      const startY = orc.y - 11;
      if (selectedToy === 'rokkit') {
        const { vx, vy } = computeRokkitVelocity(orc.x, orc.y, d.worldX, d.worldY);
        return {
          toy: 'rokkit',
          active: true,
          bulletTime: true,
          orcId: orc.id,
          startX,
          startY,
          targetX: d.worldX,
          targetY: d.worldY,
          points: previewTrajectory(startX, startY, vx, vy, ROKKIT_GRAVITY, 18, 0.055),
        };
      }
      if (selectedToy === 'bazooka') {
        const { vx, vy } = computeBazookaVelocity(orc.x, orc.y, d.worldX, d.worldY);
        return {
          toy: 'bazooka',
          active: true,
          bulletTime: true,
          orcId: orc.id,
          startX,
          startY,
          targetX: d.worldX,
          targetY: d.worldY,
          points: previewTrajectory(startX, startY, vx, vy, BAZOOKA_GRAVITY, 18, 0.055),
        };
      }
    }
    return null;
  };

  const onPointerDown = (e: PointerEvent): void => {
    if (showMap || state.phase !== 'playing') return;
    audio.unlock();
    canvas.setPointerCapture(e.pointerId);

    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const { wx, wy } = renderer.screenToWorld(sx, sy, state, cam);

    // 1. Instant mid-air Squig-Bomber tap-detonation works regardless of armed toy!
    const liveSquig = findNearestOrc(state, wx, wy, SNAP_RADIUS, (o) => o.state === 'squig_sprint');
    if (liveSquig && selectedToy === 'squig') {
      detonateSquig(state, liveSquig.id);
      syncHud();
      return;
    }

    // 2. Holding thumb near a flying Rokkit-Boy engages live War-God Gust steering!
    const flyingRokkit = findNearestOrc(
      state,
      wx,
      wy,
      SNAP_RADIUS + 14,
      (o) => o.state === 'rokkit',
    );
    if (flyingRokkit) {
      drag = {
        pointerId: e.pointerId,
        kind: 'gust_rokkit',
        orcId: flyingRokkit.id,
        startScreenX: sx,
        startScreenY: sy,
        lastScreenX: sx,
        lastScreenY: sy,
        worldX: wx,
        worldY: wy,
        movedPx: 0,
      };
      return;
    }

    const meta = TOY_META[selectedToy];

    // 3. Aimed Orc Toys:
    // - ROKKIT: generous 56px snap around any Orc -> drag to aim ballistic jet-arc in 0.25x Bullet-Time!
    // - BAZOOKA: touch/drag ANYWHERE on the battlefield -> auto-picks nearest Orc and aims at your finger!
    if (meta.mode === 'aim_orc' && state.toys[selectedToy] > 0) {
      const targetOrc =
        selectedToy === 'bazooka'
          ? findBestBazookaOrc(state, wx, wy)
          : findNearestOrc(state, wx, wy, SNAP_RADIUS);
      if (targetOrc) {
        drag = {
          pointerId: e.pointerId,
          kind: 'aim_orc',
          orcId: targetOrc.id,
          startScreenX: sx,
          startScreenY: sy,
          lastScreenX: sx,
          lastScreenY: sy,
          worldX: wx,
          worldY: wy,
          movedPx: 0,
        };
        aimPreview = buildAimPreview(drag);
        return;
      }
    }

    // 4. Orbital Junk-Pour -> drag to preview drop column in 0.25x Bullet-Time, release to drop!
    if (meta.mode === 'drop_sky' && state.toys.junk_pour > 0) {
      drag = {
        pointerId: e.pointerId,
        kind: 'drop_sky',
        startScreenX: sx,
        startScreenY: sy,
        lastScreenX: sx,
        lastScreenY: sy,
        worldX: wx,
        worldY: wy,
        movedPx: 0,
      };
      aimPreview = buildAimPreview(drag);
      return;
    }

    // 5. Purple Paint Splash -> drag to preview splash circle in 0.25x Bullet-Time, release to splash!
    if (meta.mode === 'splash_area' && state.toys.purple > 0) {
      drag = {
        pointerId: e.pointerId,
        kind: 'splash_area',
        startScreenX: sx,
        startScreenY: sy,
        lastScreenX: sx,
        lastScreenY: sy,
        worldX: wx,
        worldY: wy,
        movedPx: 0,
      };
      aimPreview = buildAimPreview(drag);
      return;
    }

    // 6. Tap-Orc Toys (Squig / Burna) -> trigger immediately if Orc snapped, else pan camera!
    if (meta.mode === 'tap_orc' && state.toys[selectedToy] > 0) {
      const applied = applyTapToy(state, selectedToy, wx, wy);
      if (applied) {
        syncHud();
        return;
      }
    }

    // Fallback: smooth one-thumb camera pan!
    drag = {
      pointerId: e.pointerId,
      kind: 'pan',
      startScreenX: sx,
      startScreenY: sy,
      lastScreenX: sx,
      lastScreenY: sy,
      worldX: wx,
      worldY: wy,
      movedPx: 0,
    };
  };

  const onPointerMove = (e: PointerEvent): void => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const dx = sx - drag.lastScreenX;
    const dy = sy - drag.lastScreenY;
    drag.movedPx += Math.hypot(dx, dy);
    drag.lastScreenX = sx;
    drag.lastScreenY = sy;

    if (drag.kind === 'pan') {
      if (!cam.zoomOverview) {
        cam.x -= dx / Math.max(0.5, cam.scale);
        cam.y -= dy / Math.max(0.5, cam.scale);
        renderer.clampCamera(state, cam);
      }
      return;
    }

    const { wx, wy } = renderer.screenToWorld(sx, sy, state, cam);
    drag.worldX = wx;
    drag.worldY = wy;
    if (drag.kind !== 'gust_rokkit') {
      aimPreview = buildAimPreview(drag);
    }
  };

  const onPointerUp = (e: PointerEvent): void => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const cur = drag;
    drag = null;
    aimPreview = null;

    if (cur.kind === 'aim_orc' && cur.orcId !== undefined) {
      if (selectedToy === 'rokkit') {
        launchRokkit(state, cur.orcId, cur.worldX, cur.worldY);
      } else if (selectedToy === 'bazooka') {
        fireBazooka(state, cur.orcId, cur.worldX, cur.worldY);
      }
      syncHud();
    } else if (cur.kind === 'drop_sky') {
      dropOrbitalJunk(state, cur.worldX);
      syncHud();
    } else if (cur.kind === 'splash_area') {
      splashPurplePaint(state, cur.worldX, cur.worldY);
      syncHud();
    }
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key >= '1' && e.key <= '6') {
      const idx = Number(e.key) - 1;
      const toy = TOY_ORDER[idx];
      if (toy) {
        selectedToy = toy;
        syncHud();
      }
    } else if (e.key === ' ') {
      e.preventDefault();
      if (!showMap) {
        paused = !paused;
        syncHud();
      }
    } else if (e.key === 'z' || e.key === 'Z') {
      cam.zoomOverview = !cam.zoomOverview;
      syncHud();
    } else if (e.key === 'f' || e.key === 'F') {
      speed2x = !speed2x;
      syncHud();
    } else if (e.key === 'r' || e.key === 'R') {
      if (!showMap) resetStage(state.stage.id, true);
    }
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('keydown', onKeyDown);

  // Debug / QA handle
  window.__BREACH__ = {
    getState: () => state,
    getProgress: () => progress,
    startStage: (id: number) => resetStage(id, true),
    setMapVisible: (show: boolean) => {
      showMap = show;
      syncHud();
    },
    selectToy: (toy: ToyId) => {
      selectedToy = toy;
      syncHud();
    },
    toggleZoom: () => {
      cam.zoomOverview = !cam.zoomOverview;
      syncHud();
    },
    setAimPreview: (aim: AimPreview | null) => {
      forcedAimPreview = aim;
    },
  };

  let rafId = 0;
  let lastTs = performance.now();
  let hudAccum = 0;

  const tick = (now: number): void => {
    const rawDt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;

    if (!showMap && !paused) {
      const bulletTime = Boolean(aimPreview?.bulletTime || forcedAimPreview?.bulletTime);
      const timeScale = bulletTime ? 0.25 : speed2x ? 2.0 : 1.0;
      const simDt = rawDt * timeScale;

      // Apply live War-God Gust steering while holding thumb near flying Rokkit-Boy
      if (drag && drag.kind === 'gust_rokkit' && drag.orcId !== undefined) {
        steerRokkitGust(state, drag.orcId, drag.worldX, drag.worldY, simDt);
      }

      // Fixed-max substeps when running at 2x speed
      const steps = timeScale > 1.2 ? 2 : 1;
      for (let i = 0; i < steps; i++) {
        stepGame(state, simDt / steps);
      }
      audio.drain(state.audioQueue);

      if (state.result && !recordedResult) {
        recordedResult = true;
        progress = recordStageResult(progress, state.result, state.orcsLost);
        saveProgress(progress);
        syncHud();
      }
    }

    // Keep aim trajectory refreshed live as Orc moves in 0.25x Bullet-Time
    if (drag && drag.kind === 'aim_orc') {
      aimPreview = buildAimPreview(drag);
    }

    renderer.render(state, cam, forcedAimPreview ?? aimPreview);

    hudAccum += rawDt;
    if (hudAccum >= 0.12) {
      hudAccum = 0;
      syncHud();
    }

    rafId = requestAnimationFrame(tick);
  };

  syncHud();
  rafId = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(rafId);
    window.removeEventListener('resize', handleResize);
    window.removeEventListener('keydown', onKeyDown);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    hud.destroy();
    delete window.__BREACH__;
  };
}
