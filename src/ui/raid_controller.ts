/**
 * Pure Real-Time Battleheart Desktop + Mobile Controller for IRON VANGUARD.
 * - Drag FROM any hero -> move/focus that 1 hero (ground, Control Ring snap, enemy lock, or ally heal target!).
 * - One-Shot Tap-Then-Tap Fallback: short-tap a hero or top Party Card (or 1/2/3/4) to select 1 hero,
 *   then tap destination to issue that order and immediately clear selection (stray empty taps do nothing!).
 * - 8-Button Master Action Bar (`Q/W`, `E/R`, `A/S`, `D/F` or direct tap):
 *   6 instant smart-cast + 2 surgical Tap->Target (`[S]` Meteor Rift & `[F]` Grav-Shove,
 *   with double-tap quick-cast fallback & Esc/right-click cancel!).
 */
import { ARENA_H, ARENA_W } from '../game/raid_bosses';
import { SKILL_MAP } from '../game/raid_relics';
import {
  castMasterSkill,
  commandFocusEnemy,
  commandHealerTarget,
  commandMoveHero,
  continueEndlessLoop,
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
  BossIndex,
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
  type RaidDragSnap,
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

  let selectedHeroId: HeroId | null = null;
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

  const pickHeroAt = (w: Vec2, excludeId?: HeroId): HeroId | null => {
    let best: HeroId | null = null;
    // Generous pixel-scaled hitbox (~36px on mobile!) so thumb dragging never misses
    let bestD = Math.max(1.65, 36 / Math.max(10, vp.tilePx));
    for (const h of run.heroes) {
      if (!h.alive || h.id === excludeId) continue;
      const d = Math.hypot(h.pos.x - w.x, h.pos.y - w.y);
      if (d < bestD) {
        bestD = d;
        best = h.id;
      }
    }
    return best;
  };

  const pickEnemyIdAt = (w: Vec2): number | null => {
    const pad = Math.max(0.95, 24 / Math.max(10, vp.tilePx));
    let bestId: number | null = null;
    let bestDist = Infinity;
    for (const m of run.mobs) {
      if (m.hp <= 0) continue;
      const d = Math.hypot(m.pos.x - w.x, m.pos.y - w.y);
      if (d <= m.radius + pad && d < bestDist) {
        bestDist = d;
        bestId = m.id;
      }
    }
    if (bestId !== null) return bestId;
    if (
      run.boss.hp > 0 &&
      (Math.hypot(run.boss.pos.x - w.x, run.boss.pos.y - w.y) <= run.boss.radius + pad ||
        (run.boss.twin &&
          Math.hypot(run.boss.twin.pos.x - w.x, run.boss.twin.pos.y - w.y) <=
            run.boss.twin.radius + pad))
    ) {
      return run.boss.id;
    }
    return null;
  };

  const pickRingAt = (w: Vec2): number | null => {
    for (const r of run.rings) {
      if (Math.hypot(r.pos.x - w.x, r.pos.y - w.y) <= r.radius + 0.45) {
        return r.id;
      }
    }
    return null;
  };

  const resolveDragSnap = (heroId: HeroId | null, w: Vec2 | null): RaidDragSnap | null => {
    if (!heroId || !w || !isInsideArena(w)) return null;
    if (heroId === 'healer') {
      const allyId = pickHeroAt(w, 'healer');
      if (allyId) {
        const ally = run.heroes.find((h) => h.id === allyId);
        if (ally && ally.alive) {
          return { kind: 'ally', pos: { ...ally.pos }, radius: 1.05, label: 'HEAL LOCK' };
        }
      }
    } else {
      const enemyId = pickEnemyIdAt(w);
      if (enemyId !== null) {
        if (enemyId === run.boss.id && run.boss.hp > 0) {
          return {
            kind: 'enemy',
            pos: { ...run.boss.pos },
            radius: run.boss.radius + 0.45,
            label: 'FOCUS',
          };
        }
        const mob = run.mobs.find((m) => m.id === enemyId && m.hp > 0);
        if (mob) {
          return {
            kind: 'enemy',
            pos: { ...mob.pos },
            radius: mob.radius + 0.4,
            label: 'FOCUS',
          };
        }
      }
    }
    const ringId = pickRingAt(w);
    if (ringId !== null) {
      const ring = run.rings.find((r) => r.id === ringId);
      if (ring) {
        return { kind: 'ring', pos: { ...ring.pos }, radius: ring.radius, label: ring.label };
      }
    }
    return null;
  };

  const issueHeroOrder = (heroId: HeroId, w: Vec2): void => {
    if (heroId === 'healer') {
      const targetAlly = pickHeroAt(w, 'healer');
      if (targetAlly) {
        commandHealerTarget(run, targetAlly);
        return;
      }
    } else {
      const enemyId = pickEnemyIdAt(w);
      if (enemyId !== null) {
        commandFocusEnemy(run, heroId, enemyId);
        return;
      }
    }
    // Gentle rim-snap into Control Ring if dropped right on its outer border
    const ringId = pickRingAt(w);
    if (ringId !== null) {
      const ring = run.rings.find((r) => r.id === ringId);
      if (ring) {
        const d = Math.hypot(w.x - ring.pos.x, w.y - ring.pos.y);
        if (d > ring.radius * 0.8) {
          const ang = Math.atan2(w.y - ring.pos.y, w.x - ring.pos.x);
          commandMoveHero(run, heroId, {
            x: ring.pos.x + Math.cos(ang) * ring.radius * 0.65,
            y: ring.pos.y + Math.sin(ang) * ring.radius * 0.65,
          });
          return;
        }
      }
    }
    commandMoveHero(run, heroId, w);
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
      selectedHeroId = null;
      dragHeroId = null;
      startNewRun(run);
    },
    onStartPractice(bossIndex: BossIndex): void {
      audio.unlock();
      armedSkillId = null;
      selectedHeroId = null;
      dragHeroId = null;
      startPracticeBoss(run, bossIndex);
    },
    onContinueEndless(): void {
      audio.unlock();
      armedSkillId = null;
      selectedHeroId = null;
      dragHeroId = null;
      continueEndlessLoop(run);
    },
    onBackToTitle(): void {
      armedSkillId = null;
      selectedHeroId = null;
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
      armedSkillId = null;
      const target = run.heroes.find((h) => h.id === heroId);
      if (!target || !target.alive) return;
      if (selectedHeroId === 'healer' && heroId !== 'healer') {
        commandHealerTarget(run, heroId);
        selectedHeroId = null;
        return;
      }
      // Toggle selection for one-shot tap-then-tap move!
      selectedHeroId = selectedHeroId === heroId ? null : heroId;
    },
    onPressSkill: handlePressSkill,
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
      selectedHeroId = null;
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

    // Right-click cancels armed targeting OR issues one-shot order for selected hero / cancels selection!
    if (e.button === 2) {
      e.preventDefault();
      if (armedSkillId) {
        armedSkillId = null;
        return;
      }
      if (selectedHeroId) {
        if (isInsideArena(w)) {
          issueHeroOrder(selectedHeroId, w);
        }
        selectedHeroId = null;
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

    // Ignore stray taps on the dark lava margin outside the arena (and clear any pending one-shot selection)
    if (!isInsideArena(w)) {
      selectedHeroId = null;
      return;
    }

    // 2. Pure Battleheart Drag-From-Hero OR One-Shot Tap-Then-Tap Fallback!
    const hitHero = pickHeroAt(w);
    if (hitHero) {
      dragHeroId = hitHero;
      dragWorld = w;
      dragStartScreen = { x: e.clientX, y: e.clientY };
      activePointerId = e.pointerId;
    } else if (selectedHeroId) {
      // One-shot tap-then-tap: issue order for that 1 selected hero, then immediately deselect!
      issueHeroOrder(selectedHeroId, w);
      selectedHeroId = null;
    }
    // Otherwise (empty ground tap with no hero selected): DO NOTHING! Zero accidental Move-All!
  };

  const onPointerMove = (e: PointerEvent): void => {
    const w = getArenaPosFromEvent(e);
    pointerWorld = w;
    if (dragHeroId && e.pointerId === activePointerId) {
      dragWorld = w;
    }
  };

  const onPointerCancel = (e: PointerEvent): void => {
    if (!dragHeroId || e.pointerId !== activePointerId) return;
    dragHeroId = null;
    dragWorld = null;
    dragStartScreen = null;
    activePointerId = null;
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

    // Pure tap (< 9px drag) toggles one-shot selection (or locks Healer beam onto tapped ally!)
    if (movedPx < 9) {
      if (selectedHeroId === 'healer' && heroId !== 'healer') {
        commandHealerTarget(run, heroId);
        selectedHeroId = null;
      } else {
        selectedHeroId = selectedHeroId === heroId ? null : heroId;
      }
      return;
    }

    // Releasing drag outside the arena cancels cleanly instead of sending hero to the wall!
    if (!isInsideArena(w)) {
      selectedHeroId = null;
      return;
    }

    // Pure Battleheart Drag release -> issue order for dragged hero & clear selection!
    issueHeroOrder(heroId, w);
    selectedHeroId = null;
  };

  const toggleAliveHeroSelect = (id: HeroId): void => {
    const h = run.heroes.find((x) => x.id === id);
    if (!h || !h.alive) return;
    selectedHeroId = selectedHeroId === id ? null : id;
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
      selectedHeroId = null;
    } else if (k === '1') {
      toggleAliveHeroSelect('tank');
    } else if (k === '2') {
      toggleAliveHeroSelect('healer');
    } else if (k === '3') {
      toggleAliveHeroSelect('wizard');
    } else if (k === '4') {
      toggleAliveHeroSelect('rogue');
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
  window.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('keydown', onKeyDown);

  // QA inspection hook
  (window as unknown as Record<string, unknown>)['__RAID__'] = {
    getRun: () => run,
    startRun: () => {
      armedSkillId = null;
      startNewRun(run);
    },
    startPractice: (idx: BossIndex) => {
      armedSkillId = null;
      startPracticeBoss(run, idx);
    },
    cast: (skillId: SkillId, target?: Vec2) => castMasterSkill(run, skillId, target),
    arm: (skillId: SkillId | null) => {
      armedSkillId = skillId;
      if (skillId) pointerWorld = getSmartSkillTarget(run, skillId);
    },
    moveHero: (id: HeroId, x: number, y: number) => commandMoveHero(run, id, { x, y }),
    selectHero: (id: HeroId | null) => {
      selectedHeroId = id;
    },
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
    if (selectedHeroId) {
      const sel = run.heroes.find((h) => h.id === selectedHeroId);
      if (!sel || !sel.alive) selectedHeroId = null;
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

    vp = computeRaidViewport(vw, vh);
    const activeOrderHero = dragHeroId ?? selectedHeroId;
    const activeOrderTarget = dragHeroId ? dragWorld : pointerWorld;
    const dragSnap =
      !armedSkillId && activeOrderHero ? resolveDragSnap(activeOrderHero, activeOrderTarget) : null;

    renderRaidFrame(
      ctx,
      vp,
      run,
      {
        selectedHeroId,
        dragHeroId,
        dragWorld,
        dragSnap,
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
      window.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKeyDown);
      hud.destroy();
    },
  };
}
