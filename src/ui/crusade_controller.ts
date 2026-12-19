/**
 * Interactive Browser Controller for Space Orc Crusade (Canvas + Hybrid Input + Minimap + HUD + Audio).
 */
import { loadAudioMuted, saveAudioMuted } from '../game/crusade_meta';
import {
  advanceNextCampaignMission,
  buildOnBasePad,
  castHeroAbility,
  commandHeroAttackOrMove,
  commandSelectionMove,
  createCrusadeRun,
  deployCampaignMission,
  enterCrusadeMission,
  placeWarbandRally,
  queueUnitTraining,
  repairBasePad,
  retryCampaignMission,
  returnToMissionSelect,
  salvageBasePad,
  selectCampaignMission,
  selectSingleUnit,
  selectSquadGroup,
  selectUnitsInBox,
  setSelectionHold,
  startHqTierUpgrade,
  startMekUpgrade,
  stepCrusade,
} from '../game/crusade_sim';
import type {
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
  let muted = loadAudioMuted();
  const audio = createCrusadeAudio(muted);
  const run: CrusadeRunState = createCrusadeRun();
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
  let dragIsMiddlePan = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let lastDragX = 0;
  let lastDragY = 0;
  let dragBoxScreen: { x0: number; y0: number; x1: number; y1: number } | null = null;
  const heldArrows = new Set<string>();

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
    isMuted: () => muted,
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
    onSelectMission(missionIndex: CrusadeMissionIndex): void {
      selectCampaignMission(run, missionIndex);
    },
    onDeployMission(missionIndex?: CrusadeMissionIndex): void {
      audio.unlock();
      deployCampaignMission(run, missionIndex);
      cam = createCrusadeCamera(run);
      resetUiModes();
      cameraFree = false;
    },
    onRetryMission(): void {
      audio.unlock();
      retryCampaignMission(run);
      cam = createCrusadeCamera(run);
      resetUiModes();
      cameraFree = false;
    },
    onNextMission(): void {
      audio.unlock();
      advanceNextCampaignMission(run);
      cam = createCrusadeCamera(run);
      resetUiModes();
      cameraFree = false;
    },
    onMissionSelect(): void {
      audio.unlock();
      returnToMissionSelect(run);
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
        castHeroAbility(run, slot);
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
      queueUnitTraining(run, kind);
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
      if (buildOnBasePad(run, padId, kind)) {
        selectedPadId = null;
      }
    },
    onRepairPad(padId): void {
      audio.unlock();
      repairBasePad(run, padId);
    },
    onSalvagePad(padId): void {
      audio.unlock();
      if (salvageBasePad(run, padId)) {
        selectedPadId = null;
      }
    },
    onClosePadPopover(): void {
      selectedPadId = null;
    },
    onToggleMute(): void {
      muted = !muted;
      audio.setMuted(muted);
      saveAudioMuted(muted);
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

    if (e.button === 1) {
      e.preventDefault();
      dragging = true;
      dragMoved = false;
      dragIsMouseBox = false;
      dragIsMiddlePan = true;
      dragStartX = sx;
      dragStartY = sy;
      lastDragX = sx;
      lastDragY = sy;
      dragBoxScreen = null;
      return;
    }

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
      castHeroAbility(run, armedSpell, world);
      armedSpell = null;
      return;
    }

    dragging = true;
    dragMoved = false;
    dragIsMouseBox = e.pointerType === 'mouse' && e.button === 0;
    dragIsMiddlePan = false;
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
    if (dragIsMiddlePan || Math.hypot(dxTotal, dyTotal) > 10) {
      dragMoved = true;
      if (dragIsMouseBox) {
        dragBoxScreen = { x0: dragStartX, y0: dragStartY, x1: sx, y1: sy };
      } else {
        // Touch drag & middle-mouse drag pan camera smoothly!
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
    const wasMiddlePan = dragIsMiddlePan;
    dragging = false;
    dragIsMiddlePan = false;

    if (wasMiddlePan) {
      dragBoxScreen = null;
      return;
    }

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

    // 1. Desktop left-click on a friendly non-structure unit selects it (Shift toggles/adds)!
    if (e.pointerType === 'mouse' && e.button === 0) {
      const clickedFriendly = run.units
        .filter(
          (u) =>
            u.team === 'player' &&
            !u.isStructure &&
            u.hp > 0 &&
            Math.hypot(u.pos.x - world.x, u.pos.y - world.y) <= Math.max(0.95, u.radius + 0.45),
        )
        .sort(
          (a, b) =>
            Math.hypot(a.pos.x - world.x, a.pos.y - world.y) -
            Math.hypot(b.pos.x - world.x, b.pos.y - world.y),
        )[0];
      if (clickedFriendly) {
        selectedPadId = null;
        selectSingleUnit(run, clickedFriendly.id, e.shiftKey);
        return;
      }
    }

    // 2. Did the player tap a player-owned Base Pad (with no enemy fighting right on top of it)?
    const enemyNearTap = run.units.some(
      (u) =>
        u.team === 'enemy' && u.hp > 0 && Math.hypot(u.pos.x - world.x, u.pos.y - world.y) <= 2.2,
    );
    const tappedPad = !enemyNearTap
      ? run.basePads.find(
          (p) => p.team === 'player' && Math.hypot(p.pos.x - world.x, p.pos.y - world.y) <= 1.65,
        )
      : undefined;
    if (tappedPad) {
      selectedPadId = selectedPadId === tappedPad.id ? null : tappedPad.id;
      return;
    }
    selectedPadId = null;

    // 3. Otherwise issue Context Move (empty ground) / Focus-Attack (enemy) / Smash Cage!
    commandHeroAttackOrMove(run, world);
  };

  const onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (run.phase !== 'playing') return;
    audio.unlock();
    const k = e.key.toLowerCase();
    if (k === 'arrowup' || k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright') {
      e.preventDefault();
      heldArrows.add(k);
      return;
    }
    const spellKeys: Record<string, CrusadeSpellSlot> = { q: 0, w: 1, e: 2, r: 3, f: 4 };
    const slot = spellKeys[k];
    if (slot !== undefined) {
      const spec = run.heroClass.abilities[slot];
      armingRally = false;
      armingAttackMove = false;
      selectedPadId = null;
      if (spec.targeting === 'instant') {
        castHeroAbility(run, slot);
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
      muted = !muted;
      audio.setMuted(muted);
      saveAudioMuted(muted);
    } else if (k === ' ') {
      e.preventDefault();
      cameraFree = false;
    } else if (k === 'escape') {
      resetUiModes();
    }
  };

  const onKeyUp = (e: KeyboardEvent): void => {
    heldArrows.delete(e.key.toLowerCase());
  };

  const onWindowBlur = (): void => {
    heldArrows.clear();
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onWindowBlur);

  (window as unknown as Record<string, unknown>)['__CRUSADE__'] = {
    getRun: () => run,
    startMission: (missionIndex: CrusadeMissionIndex) => {
      enterCrusadeMission(run, missionIndex);
      cam = createCrusadeCamera(run);
      resetUiModes();
      cameraFree = false;
    },
    step: (dt: number, steps = 1) => {
      for (let i = 0; i < steps; i++) stepCrusade(run, dt);
    },
  };

  let lastTs = performance.now();
  const loop = (ts: number): void => {
    if (destroyed) return;
    const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;

    stepCrusade(run, dt);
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

    if (run.phase === 'playing' && heldArrows.size > 0) {
      const panSpeed = 19 * dt;
      let dx = 0;
      let dy = 0;
      if (heldArrows.has('arrowleft')) dx -= 1;
      if (heldArrows.has('arrowright')) dx += 1;
      if (heldArrows.has('arrowup')) dy -= 1;
      if (heldArrows.has('arrowdown')) dy += 1;
      if (dx !== 0 || dy !== 0) {
        const len = Math.hypot(dx, dy);
        cameraFree = true;
        cam.x += (dx / len) * panSpeed;
        cam.y += (dy / len) * panSpeed;
      }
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
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      hud.destroy();
    },
  };
}
