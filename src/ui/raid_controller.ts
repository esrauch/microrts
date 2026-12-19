/**
 * Pure Real-Time Desktop + Mobile Controller for IRON VANGUARD.
 * - Drag FROM any hero -> move that 1 hero (to ground, Control Ring, enemy, or ally heal target!).
 * - Tap/Drag on EMPTY ground -> move the ENTIRE party in formation out of big AoEs!
 * - 8-Button Master Action Bar (`Q/W`, `E/R`, `A/S`, `D/F` or direct tap):
 *   6 instant smart-cast + 2 surgical Tap->Target (`[S]` Meteor Rift & `[F]` Grav-Shove,
 *   with double-tap quick-cast fallback & Esc/right-click cancel!).
 * - Desktop bonus: `1/2/3/4` select hero + Right-Click move/focus; `Space` Rally; `M` Mute.
 */
import { ARENA_H, ARENA_W } from '../game/raid_bosses';
import { SKILL_MAP } from '../game/raid_relics';
import {
  castMasterSkill,
  commandFocusEnemy,
  commandHealerTarget,
  commandMoveAllFormation,
  commandMoveHero,
  commandRallyToTank,
  createRaidRun,
  getSmartSkillTarget,
  proceedToNextBoss,
  selectDraftForge,
  selectDraftRelic,
  startNewRun,
  startPracticeBoss,
  stepRaid,
} from '../game/raid_sim';
import type {
  ForgeUpgradeId,
  HeroId,
  RaidRunState,
  RelicId,
  SkillId,
  Vec2,
} from '../game/raid_types';
import type { PaintedArtBank } from '../render/art_bank';
import {
  computeRaidViewport,
  renderRaidFrame,
  screenToArena,
  type RaidViewport,
} from '../render/raid_canvas';
import { createRaidAudio } from './raid_audio';
import { createRaidHud } from './raid_hud';

export interface RaidAppController {
  destroy(): void;
}

const MUTE_KEY = 'iron_vanguard_muted_v1';

export function mountIronVanguard(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  hudRoot: HTMLElement,
  getArt: () => PaintedArtBank,
): RaidAppController {
  let muted = false;
  try {
    muted = localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    muted = false;
  }

  const audio = createRaidAudio(muted);
  const run: RaidRunState = createRaidRun(1981);
  let vp: RaidViewport = computeRaidViewport(window.innerWidth, window.innerHeight);

  let selectedHeroId: HeroId | null = 'tank';
  let dragHeroId: HeroId | null = null;
  let dragWorld: Vec2 | null = null;
  let dragStartScreen: Vec2 | null = null;
  let activePointerId: number | null = null;
  let armedSkillId: SkillId | null = null;
  let pointerWorld: Vec2 | null = null;
  let rafId = 0;
  let destroyed = false;

  const isInsideArena = (w: Vec2): boolean =>
    w.x >= -0.4 && w.x <= ARENA_W + 0.4 && w.y >= -0.4 && w.y <= ARENA_H + 0.4;

  const pickHeroAt = (w: Vec2): HeroId | null => {
    let best: HeroId | null = null;
    // Pixel-scaled hitbox (~28px on mobile!) so thumb dragging never misses
    let bestD = Math.max(1.45, 28 / Math.max(10, vp.tilePx));
    for (const h of run.heroes) {
      if (!h.alive) continue;
      const d = Math.hypot(h.pos.x - w.x, h.pos.y - w.y);
      if (d < bestD) {
        bestD = d;
        best = h.id;
      }
    }
    return best;
  };

  const pickEnemyIdAt = (w: Vec2): number | null => {
    const pad = Math.max(0.85, 22 / Math.max(10, vp.tilePx));
    for (const m of run.mobs) {
      if (m.hp > 0 && Math.hypot(m.pos.x - w.x, m.pos.y - w.y) <= m.radius + pad) {
        return m.id;
      }
    }
    if (
      run.boss.hp > 0 &&
      Math.hypot(run.boss.pos.x - w.x, run.boss.pos.y - w.y) <= run.boss.radius + pad
    ) {
      return run.boss.id;
    }
    return null;
  };

  const handlePressSkill = (skillId: SkillId): void => {
    if (run.phase !== 'playing') return;
    audio.unlock();
    const spec = SKILL_MAP[skillId];
    if (run.skillCooldowns[skillId] > 0) return;
    const owner = run.heroes.find((h) => h.id === spec.heroId);
    if (!owner || !owner.alive) return;
    if (owner.webbedTimer > 0 && skillId !== 'bio_reboot') return;

    if (spec.targeted === 'instant') {
      armedSkillId = null;
      castMasterSkill(run, skillId);
      return;
    }

    // Tap->Target skill ([S] Meteor Rift or [F] Grav-Shove):
    // Pressing it a SECOND time quick-casts at the smart target!
    if (armedSkillId === skillId) {
      const smart = getSmartSkillTarget(run, skillId);
      armedSkillId = null;
      castMasterSkill(run, skillId, smart);
    } else {
      armedSkillId = skillId;
      pointerWorld = getSmartSkillTarget(run, skillId);
    }
  };

  const hud = createRaidHud(hudRoot, {
    getRun: () => run,
    getArmedSkill: () => armedSkillId,
    getSelectedHero: () => selectedHeroId,
    isMuted: () => muted,
    onStartNewRun(): void {
      audio.unlock();
      armedSkillId = null;
      dragHeroId = null;
      startNewRun(run);
    },
    onStartPractice(bossIndex: 0 | 1): void {
      audio.unlock();
      armedSkillId = null;
      dragHeroId = null;
      startPracticeBoss(run, bossIndex);
    },
    onBackToTitle(): void {
      armedSkillId = null;
      dragHeroId = null;
      run.phase = 'title';
    },
    onToggleMute(): void {
      muted = !muted;
      audio.setMuted(muted);
      try {
        localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
      } catch {
        // ignore
      }
    },
    onSelectHeroFrame(heroId: HeroId): void {
      audio.unlock();
      if (selectedHeroId === 'healer' && heroId !== 'healer') {
        commandHealerTarget(run, heroId);
      }
      selectedHeroId = heroId;
    },
    onPressSkill: handlePressSkill,
    onPressRally(): void {
      audio.unlock();
      armedSkillId = null;
      commandRallyToTank(run);
    },
    onPickRelic(relicId: RelicId): void {
      audio.unlock();
      selectDraftRelic(run, relicId);
    },
    onPickForge(forgeId: ForgeUpgradeId): void {
      audio.unlock();
      selectDraftForge(run, forgeId);
    },
    onProceedNextBoss(): void {
      audio.unlock();
      armedSkillId = null;
      proceedToNextBoss(run);
    },
  });

  const getArenaPosFromEvent = (e: PointerEvent): Vec2 => {
    const rect = canvas.getBoundingClientRect();
    return screenToArena(vp, e.clientX - rect.left, e.clientY - rect.top);
  };

  const onPointerDown = (e: PointerEvent): void => {
    if (run.phase !== 'playing') return;
    audio.unlock();
    const w = getArenaPosFromEvent(e);
    pointerWorld = w;

    // Right-click cancels armed targeting OR moves selected hero!
    if (e.button === 2) {
      e.preventDefault();
      if (armedSkillId) {
        armedSkillId = null;
        return;
      }
      if (selectedHeroId) {
        const enemyId = pickEnemyIdAt(w);
        if (enemyId !== null) commandFocusEnemy(run, selectedHeroId, enemyId);
        else commandMoveHero(run, selectedHeroId, w);
      }
      return;
    }

    // 1. If a Tap->Target skill ([S] Meteor Rift or [F] Grav-Shove) is armed -> FIRE IT THERE!
    if (armedSkillId) {
      if (!isInsideArena(w)) {
        armedSkillId = null;
        return;
      }
      const sk = armedSkillId;
      armedSkillId = null;
      castMasterSkill(run, sk, w);
      return;
    }

    // Ignore stray taps on the dark lava margin outside the arena (especially on mobile portrait!)
    if (!isInsideArena(w)) return;

    // 2. Battleheart Drag-From-Hero OR Empty-Ground Move-All Formation!
    const hitHero = pickHeroAt(w);
    if (hitHero) {
      selectedHeroId = hitHero;
      dragHeroId = hitHero;
      dragWorld = w;
      dragStartScreen = { x: e.clientX, y: e.clientY };
      activePointerId = e.pointerId;
    } else {
      // Empty ground tap/click -> Move ALL heroes in crisp formation out of big AoEs!
      commandMoveAllFormation(run, w);
    }
  };

  const onPointerMove = (e: PointerEvent): void => {
    const w = getArenaPosFromEvent(e);
    pointerWorld = w;
    if (dragHeroId && e.pointerId === activePointerId) {
      dragWorld = w;
    }
  };

  const onPointerUp = (e: PointerEvent): void => {
    if (!dragHeroId || e.pointerId !== activePointerId) return;
    const w = getArenaPosFromEvent(e);
    const heroId = dragHeroId;
    const movedPx = dragStartScreen
      ? Math.hypot(e.clientX - dragStartScreen.x, e.clientY - dragStartScreen.y)
      : 0;
    dragHeroId = null;
    dragWorld = null;
    dragStartScreen = null;
    activePointerId = null;

    // Pure tap (< 9px drag) only selects the hero — NEVER cancels Rez or clears focus!
    if (movedPx < 9) return;

    if (heroId === 'healer') {
      const targetAlly = pickHeroAt(w);
      if (targetAlly && targetAlly !== 'healer') {
        commandHealerTarget(run, targetAlly);
        return;
      }
    }
    const enemyId = pickEnemyIdAt(w);
    if (enemyId !== null && heroId !== 'healer') {
      commandFocusEnemy(run, heroId, enemyId);
    } else {
      commandMoveHero(run, heroId, w);
    }
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === 'm') {
      muted = !muted;
      audio.setMuted(muted);
      return;
    }
    if (run.phase !== 'playing') return;

    if (k === 'escape') {
      armedSkillId = null;
    } else if (k === ' ') {
      e.preventDefault();
      armedSkillId = null;
      commandRallyToTank(run);
    } else if (k === '1') {
      selectedHeroId = 'tank';
    } else if (k === '2') {
      selectedHeroId = 'healer';
    } else if (k === '3') {
      selectedHeroId = 'wizard';
    } else if (k === '4') {
      selectedHeroId = 'rogue';
    } else if (k === 'q') {
      handlePressSkill('war_cry');
    } else if (k === 'w') {
      handlePressSkill('iron_bulwark');
    } else if (k === 'e') {
      handlePressSkill('nova_mend');
    } else if (k === 'r') {
      handlePressSkill('bio_reboot');
    } else if (k === 'a') {
      handlePressSkill('stasis_nova');
    } else if (k === 's') {
      handlePressSkill('meteor_rift');
    } else if (k === 'd') {
      handlePressSkill('phase_mark');
    } else if (k === 'f') {
      handlePressSkill('grav_shove');
    }
  };

  const onContextMenu = (e: MouseEvent): void => e.preventDefault();

  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('keydown', onKeyDown);

  // QA inspection hook
  (window as unknown as Record<string, unknown>)['__RAID__'] = {
    getRun: () => run,
    startRun: () => {
      armedSkillId = null;
      startNewRun(run);
    },
    startPractice: (idx: 0 | 1) => {
      armedSkillId = null;
      startPracticeBoss(run, idx);
    },
    cast: (skillId: SkillId, target?: Vec2) => castMasterSkill(run, skillId, target),
    arm: (skillId: SkillId | null) => {
      armedSkillId = skillId;
      if (skillId) pointerWorld = getSmartSkillTarget(run, skillId);
    },
    moveHero: (id: HeroId, x: number, y: number) => commandMoveHero(run, id, { x, y }),
    moveAll: (x: number, y: number) => commandMoveAllFormation(run, { x, y }),
    step: (dt: number, steps = 1) => {
      for (let i = 0; i < steps; i++) stepRaid(run, dt);
    },
  };

  let lastTs = performance.now();
  const loop = (ts: number): void => {
    if (destroyed) return;
    const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;

    stepRaid(run, dt);
    if (run.audioEvents.length > 0) audio.drain(run.audioEvents);

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (canvas.width !== Math.round(vw * dpr) || canvas.height !== Math.round(vh * dpr)) {
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
      canvas.style.width = `${vw}px`;
      canvas.style.height = `${vh}px`;
    }

    vp = computeRaidViewport(vw, vh);
    renderRaidFrame(
      ctx,
      vp,
      run,
      {
        selectedHeroId,
        dragHeroId,
        dragWorld,
        armedSkillId,
        pointerWorld,
      },
      getArt(),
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
      window.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKeyDown);
      hud.destroy();
    },
  };
}
