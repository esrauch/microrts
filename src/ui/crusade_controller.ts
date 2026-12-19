/**
 * Interactive Browser Controller for Space Orc Crusade (Canvas + Hybrid Input + Minimap + HUD + Audio).
 */
import {
  buyAltarUpgrade,
  loadCrusadeMeta,
  saveCrusadeMeta,
  type AltarUpgradeId,
} from '../game/crusade_meta';
import {
  buildOnBasePad,
  castHeroAbility,
  commandHeroAttackOrMove,
  commandSelectionMove,
  createCrusadeRun,
  enterCrusadeMission,
  patchUpAtIntermission,
  pickCrusadeBlessing,
  placeWarbandRally,
  queueUnitTraining,
  repairBasePad,
  rerollCrusadeDraft,
  resumeCrusadeFromCheckpoint,
  salvageBasePad,
  selectCrusadeHero,
  selectSquadGroup,
  selectUnitsInBox,
  setSelectedNextMission,
  setSelectedStartMission,
  setSelectionHold,
  startHqTierUpgrade,
  startMekUpgrade,
  stepCrusade,
} from '../game/crusade_sim';
import type {
  CrusadeMetaState,
  CrusadeMissionIndex,
  CrusadeRunState,
  CrusadeSpellSlot,
  SquadGroupId,
} from '../game/crusade_types';
import type { Vec2 } from '../game/mission_types';
import type { PaintedArtBank } from '../render/art_bank';
import {
  createCrusadeCamera,
  getCrusadeMinimapRect,
  minimapScreenToWorld,
  renderCrusadeFrame,
  screenToWorldCrusade,
  updateCrusadeCamera,
  worldToScreenCrusade,
} from '../render/crusade_canvas';
import { createCrusadeAudio } from './crusade_audio';
import { createCrusadeHud, type HudDockMode } from './crusade_hud';

export interface CrusadeAppController {
  destroy(): void;
}

export function mountSpaceOrcCrusade(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  hudRoot: HTMLElement,
  getArt: () => PaintedArtBank,
  onOpenArchives: () => void,
): CrusadeAppController {
  const meta: CrusadeMetaState = loadCrusadeMeta();
  const audio = createCrusadeAudio(meta.muted);
  let run: CrusadeRunState = createCrusadeRun(meta);
  let cam = createCrusadeCamera(run);

  let armedSpell: CrusadeSpellSlot | null = null;
  let armingRally = false;
  let armingAttackMove = false;
  let dockMode: HudDockMode = 'combat';
  let selectedPadId: number | null = null;
  let cameraFree = false;
  let pointerWorld: Vec2 | null = null;

  let dragging = false;
  let dragMoved = false;
  let dragIsMouseBox = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let lastDragX = 0;
  let lastDragY = 0;
  let dragBoxScreen: { x0: number; y0: number; x1: number; y1: number } | null = null;

  let prevPhaseBeforeAltar: CrusadeRunState['phase'] = 'draft';
  let rafId = 0;
  let destroyed = false;

  const resetUiModes = (): void => {
    armedSpell = null;
    armingRally = false;
    armingAttackMove = false;
    selectedPadId = null;
    dragBoxScreen = null;
  };

  const hud = createCrusadeHud(hudRoot, {
    getRun: () => run,
    getMeta: () => meta,
    getArmedSpell: () => armedSpell,
    isArmingRally: () => armingRally,
    isArmingAttackMove: () => armingAttackMove,
    getDockMode: () => dockMode,
    getSelectedPadId: () => selectedPadId,
    getPadScreenPos(padId: number): Vec2 | null {
      const pad = run.basePads.find((p) => p.id === padId);
      if (!pad) return null;
      return worldToScreenCrusade(cam, pad.pos);
    },
    onSelectHero(idx): void {
      audio.unlock();
      selectCrusadeHero(run, meta, idx);
      cam = createCrusadeCamera(run);
      resetUiModes();
      cameraFree = false;
    },
    onSelectStartMission(missionIndex: CrusadeMissionIndex): void {
      setSelectedStartMission(run, missionIndex);
    },
    onSelectNextMission(missionIndex: CrusadeMissionIndex): void {
      setSelectedNextMission(run, missionIndex);
    },
    onResumeCheckpoint(snap): void {
      audio.unlock();
      run = resumeCrusadeFromCheckpoint(meta, snap);
      cam = createCrusadeCamera(run);
      resetUiModes();
      cameraFree = false;
    },
    onRerollDraft(): void {
      audio.unlock();
      rerollCrusadeDraft(run, meta);
    },
    onOpenAltar(): void {
      audio.unlock();
      if (run.phase !== 'altar') prevPhaseBeforeAltar = run.phase;
      run.phase = 'altar';
    },
    onCloseAltar(): void {
      if (prevPhaseBeforeAltar === 'victory' || prevPhaseBeforeAltar === 'defeat') {
        run = createCrusadeRun(meta);
        cam = createCrusadeCamera(run);
      } else {
        run.phase = 'draft';
      }
    },
    onBuyAltarUpgrade(id: AltarUpgradeId): void {
      audio.unlock();
      buyAltarUpgrade(meta, id);
    },
    onSelectTier(t: number): void {
      meta.selectedTier = Math.max(0, Math.min(meta.highestTier, t));
      saveCrusadeMeta(meta);
      run = createCrusadeRun(meta);
      cam = createCrusadeCamera(run);
    },
    onPickBlessing(idx: number): void {
      audio.unlock();
      pickCrusadeBlessing(run, meta, idx);
      cam = createCrusadeCamera(run);
      resetUiModes();
    },
    onPatchUp(): void {
      audio.unlock();
      patchUpAtIntermission(run, meta);
      cam = createCrusadeCamera(run);
      resetUiModes();
    },
    onStartNewCrusade(): void {
      audio.unlock();
      run = createCrusadeRun(meta);
      cam = createCrusadeCamera(run);
      resetUiModes();
      cameraFree = false;
    },
    onPressSpell(slot: CrusadeSpellSlot): void {
      audio.unlock();
      if (run.phase !== 'playing') return;
      const spec = run.heroClass.abilities[slot];
      armingRally = false;
      armingAttackMove = false;
      selectedPadId = null;
      if (spec.targeting === 'instant') {
        castHeroAbility(run, meta, slot);
        armedSpell = null;
      } else {
        armedSpell = armedSpell === slot ? null : slot;
      }
    },
    onSelectSquadGroup(group: SquadGroupId): void {
      audio.unlock();
      armingRally = false;
      selectSquadGroup(run, group);
    },
    onToggleAttackMoveArm(): void {
      audio.unlock();
      armedSpell = null;
      armingRally = false;
      selectedPadId = null;
      armingAttackMove = !armingAttackMove;
    },
    onHoldSelected(): void {
      audio.unlock();
      armingAttackMove = false;
      setSelectionHold(run);
    },
    onToggleRallyArm(): void {
      audio.unlock();
      armedSpell = null;
      armingAttackMove = false;
      selectedPadId = null;
      armingRally = !armingRally;
    },
    onToggleDockMode(): void {
      audio.unlock();
      dockMode = dockMode === 'combat' ? 'base' : 'combat';
    },
    onTrainUnit(kind): void {
      audio.unlock();
      queueUnitTraining(run, meta, kind);
    },
    onUpgradeHqTier(): void {
      audio.unlock();
      startHqTierUpgrade(run);
    },
    onStartMekUpgrade(id): void {
      audio.unlock();
      startMekUpgrade(run, id);
    },
    onBuildPad(padId, kind): void {
      audio.unlock();
      if (buildOnBasePad(run, meta, padId, kind)) {
        selectedPadId = null;
      }
    },
    onRepairPad(padId): void {
      audio.unlock();
      repairBasePad(run, padId);
    },
    onSalvagePad(padId): void {
      audio.unlock();
      if (salvageBasePad(run, meta, padId)) {
        selectedPadId = null;
      }
    },
    onClosePadPopover(): void {
      selectedPadId = null;
    },
    onToggleMute(): void {
      meta.muted = !meta.muted;
      audio.setMuted(meta.muted);
      saveCrusadeMeta(meta);
    },
    onSnapCamera(): void {
      cameraFree = false;
    },
    onOpenArchives,
  });

  const onPointerDown = (e: PointerEvent): void => {
    audio.unlock();
    if (run.phase !== 'playing') return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    // 1. Check Interactive Minimap hit!
    const mmRect = getCrusadeMinimapRect(cam.viewW, run.map);
    const mmWorld = minimapScreenToWorld(mmRect, sx, sy, run.map);
    if (mmWorld) {
      if (e.button === 2 || armingAttackMove) {
        e.preventDefault();
        commandSelectionMove(run, mmWorld, true);
        armingAttackMove = false;
      } else if (armingRally) {
        placeWarbandRally(run, mmWorld);
        armingRally = false;
      } else {
        cameraFree = true;
        cam.x = mmWorld.x;
        cam.y = mmWorld.y;
      }
      return;
    }

    const world = screenToWorldCrusade(cam, sx, sy);
    pointerWorld = world;

    if (e.button === 2) {
      e.preventDefault();
      armedSpell = null;
      armingRally = false;
      armingAttackMove = false;
      selectedPadId = null;
      commandHeroAttackOrMove(run, world);
      return;
    }

    if (armingRally) {
      placeWarbandRally(run, world);
      armingRally = false;
      return;
    }

    if (armingAttackMove) {
      commandSelectionMove(run, world, true);
      armingAttackMove = false;
      return;
    }

    if (armedSpell !== null) {
      castHeroAbility(run, meta, armedSpell, world);
      armedSpell = null;
      return;
    }

    dragging = true;
    dragMoved = false;
    dragIsMouseBox = e.pointerType === 'mouse' && e.button === 0;
    dragStartX = sx;
    dragStartY = sy;
    lastDragX = sx;
    lastDragY = sy;
    dragBoxScreen = null;
  };

  const onPointerMove = (e: PointerEvent): void => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    pointerWorld = screenToWorldCrusade(cam, sx, sy);

    if (!dragging) return;
    const dxTotal = sx - dragStartX;
    const dyTotal = sy - dragStartY;
    if (Math.hypot(dxTotal, dyTotal) > 10) {
      dragMoved = true;
      if (dragIsMouseBox) {
        dragBoxScreen = { x0: dragStartX, y0: dragStartY, x1: sx, y1: sy };
      } else {
        // Touch drag pans camera smoothly!
        cameraFree = true;
        cam.x -= (sx - lastDragX) / cam.tilePxOnScreen;
        cam.y -= (sy - lastDragY) / cam.tilePxOnScreen;
      }
    }
    lastDragX = sx;
    lastDragY = sy;
  };

  const onPointerUp = (e: PointerEvent): void => {
    if (!dragging) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const world = screenToWorldCrusade(cam, sx, sy);
    dragging = false;

    if (dragMoved) {
      if (dragIsMouseBox && dragBoxScreen) {
        const w0 = screenToWorldCrusade(cam, dragBoxScreen.x0, dragBoxScreen.y0);
        const w1 = screenToWorldCrusade(cam, dragBoxScreen.x1, dragBoxScreen.y1);
        selectUnitsInBox(run, w0, w1);
      }
      dragBoxScreen = null;
      return;
    }

    dragBoxScreen = null;

    // 1. Did the player tap a player-owned Base Pad? Open On-Map Base Pad Popover!
    const tappedPad = run.basePads.find(
      (p) => p.team === 'player' && Math.hypot(p.pos.x - world.x, p.pos.y - world.y) <= 1.65,
    );
    if (tappedPad) {
      selectedPadId = selectedPadId === tappedPad.id ? null : tappedPad.id;
      return;
    }
    selectedPadId = null;

    // 2. Otherwise issue Hybrid Squad Move / Focus-Attack order!
    commandHeroAttackOrMove(run, world);
  };

  const onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (run.phase !== 'playing') return;
    audio.unlock();
    const k = e.key.toLowerCase();
    const spellKeys: Record<string, CrusadeSpellSlot> = { q: 0, w: 1, e: 2, r: 3, f: 4 };
    const slot = spellKeys[k];
    if (slot !== undefined) {
      const spec = run.heroClass.abilities[slot];
      armingRally = false;
      armingAttackMove = false;
      selectedPadId = null;
      if (spec.targeting === 'instant') {
        castHeroAbility(run, meta, slot);
        armedSpell = null;
      } else {
        armedSpell = armedSpell === slot ? null : slot;
      }
      return;
    }
    if (k === '1') selectSquadGroup(run, 'all');
    else if (k === '2') selectSquadGroup(run, 'hero');
    else if (k === '3') selectSquadGroup(run, 'boyz');
    else if (k === '4') selectSquadGroup(run, 'dakka');
    else if (k === '5') selectSquadGroup(run, 'rigs');
    else if (k === 'a') {
      armedSpell = null;
      armingRally = false;
      armingAttackMove = !armingAttackMove;
    } else if (k === 'h') {
      setSelectionHold(run);
    } else if (k === 'b') {
      dockMode = dockMode === 'combat' ? 'base' : 'combat';
    } else if (k === 'm') {
      meta.muted = !meta.muted;
      audio.setMuted(meta.muted);
      saveCrusadeMeta(meta);
    } else if (k === ' ') {
      e.preventDefault();
      cameraFree = false;
    } else if (k === 'escape') {
      resetUiModes();
    }
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('keydown', onKeyDown);

  (window as unknown as Record<string, unknown>)['__CRUSADE__'] = {
    getRun: () => run,
    startMission: (missionIndex: CrusadeMissionIndex) => {
      if (!run.heroCandidate) {
        selectCrusadeHero(run, meta, 0, missionIndex);
      } else {
        enterCrusadeMission(run, meta, missionIndex);
      }
      cam = createCrusadeCamera(run);
      resetUiModes();
      cameraFree = false;
    },
    step: (dt: number, steps = 1) => {
      for (let i = 0; i < steps; i++) stepCrusade(run, meta, dt);
    },
  };

  let lastTs = performance.now();
  const loop = (ts: number): void => {
    if (destroyed) return;
    const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;

    stepCrusade(run, meta, dt);
    if (run.audioEvents.length > 0) {
      audio.drain(run.audioEvents);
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

    updateCrusadeCamera(cam, run, vw, vh, cameraFree, dt);
    renderCrusadeFrame(
      ctx,
      cam,
      run,
      getArt(),
      {
        armedSpell,
        armingRally,
        armingAttackMove,
        selectedPadId,
        pointerWorld,
        dragBoxScreen,
        cameraFree,
      },
      dpr,
    );
    hud.sync();
    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);

  return {
    destroy(): void {
      destroyed = true;
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKeyDown);
      hud.destroy();
    },
  };
}
