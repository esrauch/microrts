/**
 * Interactive Browser Controller for Space Orc Crusade (Canvas + Input + HUD + Loop).
 */
import {
  buyAltarUpgrade,
  loadCrusadeMeta,
  saveCrusadeMeta,
  type AltarUpgradeId,
} from '../game/crusade_meta';
import {
  castHeroAbility,
  commandHeroAttackOrMove,
  createCrusadeRun,
  patchUpAtIntermission,
  pickCrusadeBlessing,
  placeWarbandRally,
  reinforceWarband,
  rerollCrusadeDraft,
  selectCrusadeHero,
  setWarbandBannerMode,
  stepCrusade,
} from '../game/crusade_sim';
import type {
  BannerMode,
  CrusadeMetaState,
  CrusadeRunState,
  CrusadeSpellSlot,
} from '../game/crusade_types';
import type { Vec2 } from '../game/mission_types';
import type { PaintedArtBank } from '../render/art_bank';
import {
  createCrusadeCamera,
  renderCrusadeFrame,
  screenToWorldCrusade,
  updateCrusadeCamera,
} from '../render/crusade_canvas';
import { createCrusadeHud } from './crusade_hud';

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
  let run: CrusadeRunState = createCrusadeRun(meta);
  let cam = createCrusadeCamera(run);
  let armedSpell: CrusadeSpellSlot | null = null;
  let armingRally = false;
  let cameraFree = false;
  let pointerWorld: Vec2 | null = null;
  let dragging = false;
  let dragMoved = false;
  let lastDragX = 0;
  let lastDragY = 0;
  let prevPhaseBeforeAltar: CrusadeRunState['phase'] = 'draft';
  let rafId = 0;
  let destroyed = false;

  const hud = createCrusadeHud(hudRoot, {
    getRun: () => run,
    getMeta: () => meta,
    getArmedSpell: () => armedSpell,
    isArmingRally: () => armingRally,
    onSelectHero(idx): void {
      selectCrusadeHero(run, meta, idx);
      cam = createCrusadeCamera(run);
      armedSpell = null;
      armingRally = false;
      cameraFree = false;
    },
    onRerollDraft(): void {
      rerollCrusadeDraft(run, meta);
    },
    onOpenAltar(): void {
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
      buyAltarUpgrade(meta, id);
    },
    onSelectTier(t: number): void {
      meta.selectedTier = Math.max(0, Math.min(meta.highestTier, t));
      saveCrusadeMeta(meta);
      run = createCrusadeRun(meta);
      cam = createCrusadeCamera(run);
    },
    onPickBlessing(idx: number): void {
      pickCrusadeBlessing(run, meta, idx);
      cam = createCrusadeCamera(run);
      armedSpell = null;
      armingRally = false;
    },
    onPatchUp(): void {
      patchUpAtIntermission(run, meta);
      cam = createCrusadeCamera(run);
      armedSpell = null;
      armingRally = false;
    },
    onStartNewCrusade(): void {
      run = createCrusadeRun(meta);
      cam = createCrusadeCamera(run);
      armedSpell = null;
      armingRally = false;
      cameraFree = false;
    },
    onPressSpell(slot: CrusadeSpellSlot): void {
      if (run.phase !== 'playing') return;
      const spec = run.heroClass.abilities[slot];
      armingRally = false;
      if (spec.targeting === 'instant') {
        castHeroAbility(run, meta, slot);
        armedSpell = null;
      } else {
        armedSpell = armedSpell === slot ? null : slot;
      }
    },
    onSetBannerMode(mode: BannerMode): void {
      armingRally = false;
      setWarbandBannerMode(run, mode);
    },
    onToggleRallyArm(): void {
      armedSpell = null;
      armingRally = !armingRally;
    },
    onReinforce(kind): void {
      reinforceWarband(run, meta, kind);
    },
    onSnapCamera(): void {
      cameraFree = false;
    },
    onOpenArchives,
  });

  const onPointerDown = (e: PointerEvent): void => {
    if (run.phase !== 'playing') return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const world = screenToWorldCrusade(cam, sx, sy);
    pointerWorld = world;

    if (e.button === 2) {
      e.preventDefault();
      armedSpell = null;
      armingRally = false;
      commandHeroAttackOrMove(run, world);
      return;
    }

    dragging = true;
    dragMoved = false;
    lastDragX = sx;
    lastDragY = sy;
  };

  const onPointerMove = (e: PointerEvent): void => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    pointerWorld = screenToWorldCrusade(cam, sx, sy);

    if (dragging && run.phase === 'playing') {
      const dx = sx - lastDragX;
      const dy = sy - lastDragY;
      if (Math.hypot(dx, dy) > 8) {
        dragMoved = true;
        cameraFree = true;
        cam.x -= dx / cam.tilePxOnScreen;
        cam.y -= dy / cam.tilePxOnScreen;
        lastDragX = sx;
        lastDragY = sy;
      }
    }
  };

  const onPointerUp = (e: PointerEvent): void => {
    if (!dragging) return;
    dragging = false;
    if (dragMoved || run.phase !== 'playing') return;

    const rect = canvas.getBoundingClientRect();
    const world = screenToWorldCrusade(cam, e.clientX - rect.left, e.clientY - rect.top);

    if (armingRally) {
      placeWarbandRally(run, world);
      armingRally = false;
      return;
    }
    if (armedSpell !== null) {
      castHeroAbility(run, meta, armedSpell, world);
      armedSpell = null;
      return;
    }
    commandHeroAttackOrMove(run, world);
  };

  const onContextMenu = (e: MouseEvent): void => e.preventDefault();

  const onKeyDown = (e: KeyboardEvent): void => {
    if (run.phase !== 'playing') return;
    const k = e.key.toLowerCase();
    if (k === 'q') {
      const spec = run.heroClass.abilities[0];
      if (spec.targeting === 'instant') castHeroAbility(run, meta, 0);
      else armedSpell = armedSpell === 0 ? null : 0;
    } else if (k === 'w') {
      const spec = run.heroClass.abilities[1];
      if (spec.targeting === 'instant') castHeroAbility(run, meta, 1);
      else armedSpell = armedSpell === 1 ? null : 1;
    } else if (k === 'e') {
      const spec = run.heroClass.abilities[2];
      if (spec.targeting === 'instant') castHeroAbility(run, meta, 2);
      else armedSpell = armedSpell === 2 ? null : 2;
    } else if (k === 'r') {
      const spec = run.heroClass.abilities[3];
      if (spec.targeting === 'instant') castHeroAbility(run, meta, 3);
      else armedSpell = armedSpell === 3 ? null : 3;
    } else if (k === 'f') {
      armedSpell = armedSpell === 4 ? null : 4;
    } else if (k === '1') {
      setWarbandBannerMode(run, 'follow');
    } else if (k === '2') {
      setWarbandBannerMode(run, 'charge');
    } else if (k === '3') {
      setWarbandBannerMode(run, 'hold');
    } else if (k === '4') {
      armingRally = !armingRally;
      armedSpell = null;
    } else if (k === ' ') {
      e.preventDefault();
      cameraFree = false;
    } else if (k === 'escape') {
      armedSpell = null;
      armingRally = false;
    }
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('keydown', onKeyDown);

  let lastTs = performance.now();
  const loop = (now: number): void => {
    if (destroyed) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;

    const vw = window.innerWidth || 375;
    const vh = window.innerHeight || 812;
    stepCrusade(run, meta, dt);
    updateCrusadeCamera(cam, run, vw, vh, cameraFree, dt);
    renderCrusadeFrame(
      ctx,
      run,
      cam,
      { armedSpell, armingRally, pointerWorld, cameraFree },
      getArt(),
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
