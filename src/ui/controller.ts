/**
 * Pure 1-Tap War-Glyph Tile Controller for BREACH BOYZ (v2.1).
 * - Paint War-Glyphs onto 42px tiles of the 8x12 portrait tower (never tap moving Boyz!).
 * - Tap placed BURNA/JUNK glyph again to cycle direction (facing -> ◀ -> ▶).
 * - UNDO refunds the last unfired glyph; starts on HOLD so players plan calmly.
 * - Dev REC toggle records glyph tapes ({ step, glyph, col, row, dir? } + pod_rate) for test fixtures.
 */
import { loadProgress, recordStageResult, saveProgress } from '../game/progress';
import {
  createStageState,
  placeGlyph,
  setPodRate,
  stepGame,
  undoLastGlyph,
  worldToTile,
} from '../game/sim';
import { getStageById, STAGES } from '../game/stages';
import {
  TOY_META,
  TOY_ORDER,
  type BreachProgress,
  type GameState,
  type GlyphDir,
  type PodRate,
  type ToyId,
} from '../game/types';
import { loadBreachArtBank } from '../render/art_bank';
import { createBreachRenderer, type CameraState, type HoverHint } from '../render/canvas';
import { createBreachAudio } from './audio';
import { createBreachHud } from './hud';

export type RecordedTapeEntry =
  | {
      readonly step: number;
      readonly glyph: ToyId;
      readonly col: number;
      readonly row: number;
      readonly dir?: GlyphDir | undefined;
    }
  | {
      readonly step: number;
      readonly toy: 'pod_rate';
      readonly rate: PodRate;
    };

export interface BreachDebugHandle {
  getState(): GameState;
  getProgress(): BreachProgress;
  startStage(id: number): void;
  setMapVisible(show: boolean): void;
  selectToy(toy: ToyId): void;
  setPodRate(rate: PodRate): void;
  placeGlyph(glyph: ToyId, col: number, row: number, dir?: GlyphDir): boolean;
  undo(): boolean;
  toggleZoom(): void;
  getRecordedTape(): readonly RecordedTapeEntry[];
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
  return 'drill';
}

export function mountBreachBoyz(canvas: HTMLCanvasElement, hudRoot: HTMLElement): () => void {
  const isDev = Boolean(import.meta.env.DEV);
  let progress = loadProgress();
  const audio = createBreachAudio(progress.muted);
  let state = createStageState(getStageById(1), 'hold');

  let selectedToy: ToyId = pickInitialToy(state);
  let speed2x = false;
  let paused = false;
  let showMap = true;
  let recordedResult = false;
  let recActive = isDev;
  let recordedTape: RecordedTapeEntry[] = [];
  let hover: HoverHint | null = null;
  let panState: { pointerId: number; lastX: number; lastY: number; moved: number } | null = null;

  const cam: CameraState = {
    x: state.terrain.width * 0.5,
    y: state.terrain.height * 0.5,
    zoomClose: false,
    scale: 1,
    viewW: window.innerWidth,
    viewH: window.innerHeight,
  };

  const art = loadBreachArtBank(() => {
    renderer.invalidateTerrain();
  });
  const renderer = createBreachRenderer(canvas, art);

  const resetStage = (stageId: number, hideMap = true): void => {
    state = createStageState(getStageById(stageId), 'hold');
    selectedToy = pickInitialToy(state);
    paused = false;
    recordedResult = false;
    recordedTape = [];
    hover = null;
    panState = null;
    if (hideMap) showMap = false;
    cam.zoomClose = false;
    cam.x = state.terrain.width * 0.5;
    cam.y = state.terrain.height * 0.5;
    renderer.invalidateTerrain();
    syncHud();
  };

  const syncHud = (): void => {
    const meta = TOY_META[selectedToy];
    hud.sync(state, progress, {
      selectedToy,
      zoomClose: cam.zoomClose,
      speed2x,
      paused,
      muted: audio.isMuted(),
      showMap,
      canUndo: state.phase === 'playing' && state.glyphs.length > 0,
      recActive,
      hasRecordedTape: isDev && recordedTape.length > 0,
      isDev,
      activeToyTip: `${meta.label} (${meta.hotkey}): ${meta.desc}`,
    });
  };

  const recordGlyphPlacement = (glyph: ToyId, col: number, row: number): void => {
    if (!recActive) return;
    const placed = state.glyphs.find((g) => g.col === col && g.row === row && g.glyph === glyph);
    const dir = placed && placed.dir !== 0 ? placed.dir : undefined;
    // If cycling direction on an already-recorded unfired entry at same col/row, update it cleanly!
    const existingIdx = recordedTape.findIndex(
      (e) => 'glyph' in e && e.col === col && e.row === row && e.glyph === glyph,
    );
    const entry: RecordedTapeEntry =
      dir !== undefined
        ? { step: state.simStep, glyph, col, row, dir }
        : { step: state.simStep, glyph, col, row };
    if (existingIdx >= 0 && placed) {
      recordedTape[existingIdx] = entry;
    } else {
      recordedTape.push(entry);
    }
  };

  const hud = createBreachHud(hudRoot, {
    onSelectToy(toy): void {
      audio.unlock();
      selectedToy = toy;
      syncHud();
    },
    onSetPodRate(rate): void {
      audio.unlock();
      if (state.podRate !== rate) {
        setPodRate(state, rate);
        if (recActive) {
          recordedTape.push({ step: state.simStep, toy: 'pod_rate', rate });
        }
      }
      syncHud();
    },
    onUndo(): void {
      audio.unlock();
      const last = state.glyphs[state.glyphs.length - 1];
      if (undoLastGlyph(state)) {
        if (recActive && last) {
          for (let i = recordedTape.length - 1; i >= 0; i--) {
            const e = recordedTape[i];
            if (
              e &&
              'glyph' in e &&
              e.col === last.col &&
              e.row === last.row &&
              e.glyph === last.glyph
            ) {
              recordedTape.splice(i, 1);
              break;
            }
          }
        }
        audio.drain(state.audioQueue);
        syncHud();
      }
    },
    onToggleRec(): void {
      recActive = !recActive;
      syncHud();
    },
    onCopyTape(): void {
      const text = JSON.stringify(recordedTape);
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(text);
      }
      console.info(`[BREACH BOYZ] S${state.stage.id} glyph tape:`, text);
    },
    onToggleZoom(): void {
      audio.unlock();
      cam.zoomClose = !cam.zoomClose;
      if (!cam.zoomClose) {
        cam.x = state.terrain.width * 0.5;
        cam.y = state.terrain.height * 0.5;
      }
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
      hover = null;
      panState = null;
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

  const fireTileTapAt = (clientX: number, clientY: number): void => {
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const { wx, wy } = renderer.screenToWorld(sx, sy, state, cam);
    if (wx < 0 || wx >= state.terrain.width || wy < 0 || wy >= state.terrain.height) return;
    const { col, row } = worldToTile(wx, wy);
    const ok = placeGlyph(state, selectedToy, col, row);
    audio.drain(state.audioQueue);
    if (ok) {
      recordGlyphPlacement(selectedToy, col, row);
      syncHud();
    }
  };

  const onPointerDown = (e: PointerEvent): void => {
    if (showMap || state.phase !== 'playing') return;
    e.preventDefault();
    audio.unlock();

    // In full-tower 1:1 view, paint War-Glyph INSTANTLY on pointerdown!
    if (!cam.zoomClose) {
      fireTileTapAt(e.clientX, e.clientY);
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    panState = { pointerId: e.pointerId, lastX: sx, lastY: sy, moved: 0 };
  };

  const onPointerMove = (e: PointerEvent): void => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (panState && e.pointerId === panState.pointerId) {
      const dx = sx - panState.lastX;
      const dy = sy - panState.lastY;
      panState.moved += Math.hypot(dx, dy);
      panState.lastX = sx;
      panState.lastY = sy;
      if (cam.zoomClose && panState.moved > 6) {
        cam.x -= dx / Math.max(0.5, cam.scale);
        cam.y -= dy / Math.max(0.5, cam.scale);
        renderer.clampCamera(state, cam);
      }
    }

    if (showMap || state.phase !== 'playing') {
      hover = null;
      return;
    }

    const { wx, wy } = renderer.screenToWorld(sx, sy, state, cam);
    if (wx >= 0 && wx < state.terrain.width && wy >= 0 && wy < state.terrain.height) {
      const { col, row } = worldToTile(wx, wy);
      hover = { toy: selectedToy, col, row };
    } else {
      hover = null;
    }
  };

  const onPointerUp = (e: PointerEvent): void => {
    if (!panState || e.pointerId !== panState.pointerId) return;
    const moved = panState.moved;
    panState = null;

    if (moved < 12 && !showMap && state.phase === 'playing') {
      fireTileTapAt(e.clientX, e.clientY);
    }
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    const k = e.key.toLowerCase();
    if (k >= '1' && k <= '6') {
      const id = TOY_ORDER[Number(k) - 1];
      if (id) {
        selectedToy = id;
        syncHud();
      }
    } else if (k === 'h') {
      setPodRate(state, 'hold');
      if (recActive) recordedTape.push({ step: state.simStep, toy: 'pod_rate', rate: 'hold' });
      syncHud();
    } else if (k === 'n') {
      setPodRate(state, 'norm');
      if (recActive) recordedTape.push({ step: state.simStep, toy: 'pod_rate', rate: 'norm' });
      syncHud();
    } else if (k === 'g') {
      setPodRate(state, 'rush');
      if (recActive) recordedTape.push({ step: state.simStep, toy: 'pod_rate', rate: 'rush' });
      syncHud();
    } else if (k === 'u' || k === 'backspace' || ((e.metaKey || e.ctrlKey) && k === 'z')) {
      if (undoLastGlyph(state)) {
        audio.drain(state.audioQueue);
        syncHud();
      }
    } else if (k === ' ') {
      e.preventDefault();
      paused = !paused;
      syncHud();
    } else if (k === 'z') {
      cam.zoomClose = !cam.zoomClose;
      if (!cam.zoomClose) {
        cam.x = state.terrain.width * 0.5;
        cam.y = state.terrain.height * 0.5;
      }
      syncHud();
    } else if (k === 'f') {
      speed2x = !speed2x;
      syncHud();
    } else if (k === 'r') {
      resetStage(state.stage.id, true);
    } else if (k === 'escape') {
      showMap = !showMap;
      syncHud();
    }
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('keydown', onKeyDown);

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
    setPodRate: (rate: PodRate) => {
      setPodRate(state, rate);
      syncHud();
    },
    placeGlyph: (glyph: ToyId, col: number, row: number, dir?: GlyphDir) => {
      const ok = placeGlyph(state, glyph, col, row, dir);
      if (ok) {
        recordGlyphPlacement(glyph, col, row);
        syncHud();
      }
      return ok;
    },
    undo: () => {
      const ok = undoLastGlyph(state);
      if (ok) syncHud();
      return ok;
    },
    toggleZoom: () => {
      cam.zoomClose = !cam.zoomClose;
      syncHud();
    },
    getRecordedTape: () => recordedTape,
  };

  let rafId = 0;
  let lastTs = performance.now();
  let hudAccum = 0;
  const FIXED_DT = 1 / 60;
  let simAccum = 0;

  const tick = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;

    if (!showMap && !paused) {
      const mult = speed2x ? 2 : 1;
      simAccum = Math.min(0.12, simAccum + dt * mult);
      let guard = 0;
      while (simAccum >= FIXED_DT && guard < 8) {
        stepGame(state, FIXED_DT);
        simAccum -= FIXED_DT;
        guard += 1;
      }
      audio.drain(state.audioQueue);

      if (state.result && !recordedResult) {
        recordedResult = true;
        progress = recordStageResult(progress, state.result, state.orcsLost);
        saveProgress(progress);
        if (isDev && recActive && state.result.victory && recordedTape.length > 0) {
          console.info(
            `[BREACH BOYZ REC] S${state.stage.id} victory tape:`,
            JSON.stringify(recordedTape),
          );
        }
        syncHud();
      }
    }

    renderer.render(state, cam, hover);

    hudAccum += dt;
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
    canvas.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('keydown', onKeyDown);
    hud.destroy();
  };
}
