import { describe, expect, it } from 'vitest';
import {
  createDefaultProgress,
  getTotalStars,
  isStageUnlocked,
  isTierUnlocked,
  loadProgress,
  recordStageResult,
  saveProgress,
} from '../src/game/progress';
import {
  activateBurnaJet,
  activateSquigBomber,
  createStageState,
  damageEnemy,
  dropOrbitalJunk,
  fireBazooka,
  isObjectiveEnemy,
  launchRokkit,
  splashPurplePaint,
  stepGame,
} from '../src/game/sim';
import { getStageById, STAGES, TIERS } from '../src/game/stages';
import { isSolid } from '../src/game/terrain_grid';
import { TOY_ORDER } from '../src/game/types';

function simStep(state: ReturnType<typeof createStageState>, sec: number): void {
  const n = Math.ceil(sec * 60);
  for (let i = 0; i < n; i++) stepGame(state, 1 / 60);
}

describe('BREACH BOYZ 16 handcrafted stages & progress', () => {
  it('defines 4 Tiers x 4 Stages (16 unique IDs) with valid ground seating and objectives', () => {
    expect(TIERS).toHaveLength(4);
    expect(STAGES).toHaveLength(16);

    const seenIds = new Set<number>();
    for (const spec of STAGES) {
      expect(seenIds.has(spec.id)).toBe(false);
      seenIds.add(spec.id);
      expect(spec.name.length).toBeGreaterThan(3);
      expect(spec.totalOrcs).toBeGreaterThanOrEqual(16);

      const totalToys = TOY_ORDER.reduce((sum, id) => sum + spec.toys[id], 0);
      expect(totalToys).toBeGreaterThanOrEqual(10);

      const state = createStageState(spec);
      // Drop-Pod sits on solid terrain
      expect(isSolid(state.terrain, spec.dropPod.x, spec.dropPod.y + 1)).toBe(true);

      // Every stage has at least one objective Reactor Core or Void-Maw Boss
      const objectives = state.enemies.filter(isObjectiveEnemy);
      expect(objectives.length).toBeGreaterThanOrEqual(1);

      // Every non-floating contraption is inside world bounds
      for (const c of state.contraptions) {
        expect(c.x).toBeGreaterThanOrEqual(0);
        expect(c.x).toBeLessThanOrEqual(spec.width);
        expect(c.y).toBeGreaterThanOrEqual(0);
        expect(c.y).toBeLessThanOrEqual(spec.height);
      }
    }

    // Stage 16 is the Void-Maw Leviathan Boss cavern
    const bossStage = getStageById(16);
    expect(bossStage.name).toContain('VOID-MAW');
    expect(bossStage.enemies.some((e) => e.kind === 'void_maw')).toBe(true);
  });

  it('awards 1-3 Stars on objective destruction and unlocks tiers cleanly', () => {
    const state = createStageState(getStageById(1));
    for (let i = 0; i < 30; i++) stepGame(state, 1 / 60);

    // Collect crate & smash reactor core
    state.cratesCollected = state.cratesTotal;
    for (const e of state.enemies) {
      if (isObjectiveEnemy(e)) damageEnemy(state, e, 999, 'explosion');
    }
    stepGame(state, 1 / 60);

    expect(state.phase).toBe('victory');
    expect(state.result?.stars).toBe(3);

    // Progress persistence & Tier 2 unlock after clearing 2 Tier 1 stages
    let prog = createDefaultProgress();
    expect(isTierUnlocked(prog, 1)).toBe(true);
    expect(isTierUnlocked(prog, 2)).toBe(false);

    if (state.result) {
      prog = recordStageResult(prog, state.result, state.orcsLost);
      prog = recordStageResult(prog, { ...state.result, stageId: 2, stars: 2 }, 3);
    }
    expect(getTotalStars(prog)).toBe(5);
    expect(isTierUnlocked(prog, 2)).toBe(true);
    expect(isStageUnlocked(prog, 5)).toBe(true);
    expect(isStageUnlocked(prog, 9)).toBe(false);

    // Storage round-trip
    const mem = new Map<string, string>();
    const fakeStorage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
    };
    saveProgress(prog, fakeStorage);
    const loaded = loadProgress(fakeStorage);
    expect(getTotalStars(loaded)).toBe(5);
    expect(loaded.totalBreaches).toBe(2);
  });

  it('Rokkit cleanly leaps Stage 1 lava trench and lands ALIVE on the right bank', () => {
    const state = createStageState(getStageById(1));
    simStep(state, 0.5);
    const orc = state.orcs[0];
    expect(orc).toBeDefined();
    if (!orc) return;

    orc.x = 196;
    orc.y = 210;
    expect(launchRokkit(state, orc.id, orc.x + 88, orc.y - 78)).toBe(true);
    simStep(state, 1.8);

    // Must cross the lava trench (x > 280) and survive the landing intact!
    expect(orc.alive).toBe(true);
    expect(orc.x).toBeGreaterThan(280);
    expect(orc.state === 'charging' || orc.state === 'chopping').toBe(true);
  });

  it('Stage 1 (Wouldnt It Be Breached?) is genuinely beatable end-to-end using only real toys', () => {
    const state = createStageState(getStageById(1));
    // 1. Plug the lava trench with a single Orbital Junk-Pour!
    expect(dropOrbitalJunk(state, 248)).toBe(true);
    simStep(state, 1.2);

    // 2. Let Boyz march across the quenched rubble bridge, then blast walls with Bazooka & Burna!
    let breachedWall1 = false;
    let breachedWall2 = false;
    for (let t = 0; t < 45 && state.phase === 'playing'; t += 0.5) {
      simStep(state, 0.5);
      const lead = state.orcs.filter((o) => o.alive).sort((a, b) => b.x - a.x)[0];
      if (!lead) continue;
      if (!breachedWall1 && lead.x > 295) {
        breachedWall1 = true;
        activateBurnaJet(state, lead.id);
        fireBazooka(state, lead.id, 366, 188);
      }
      if (!breachedWall2 && lead.x > 400) {
        breachedWall2 = true;
        fireBazooka(state, lead.id, 463, 185);
        activateBurnaJet(state, lead.id);
      }
    }

    expect(state.phase).toBe('victory');
    expect(state.result?.stars).toBeGreaterThanOrEqual(2);
  });

  it('Stage 2 (I Get Burna-Round) is genuinely beatable end-to-end with Burna + Squig', () => {
    const state = createStageState(getStageById(2));
    let wall1 = false;
    let wall2 = false;
    let wall3 = false;

    for (let t = 0; t < 50 && state.phase === 'playing'; t += 0.5) {
      simStep(state, 0.5);
      const lead = state.orcs.filter((o) => o.alive && o.dir === 1).sort((a, b) => b.x - a.x)[0];
      if (!lead) continue;
      if (!wall1 && lead.x > 145) {
        wall1 = true;
        activateBurnaJet(state, lead.id);
      } else if (!wall2 && lead.x > 278) {
        wall2 = true;
        activateBurnaJet(state, lead.id);
      } else if (!wall3 && lead.x > 400) {
        wall3 = true;
        activateSquigBomber(state, lead.id);
      }
    }

    expect(state.phase).toBe('victory');
  });

  it('Stage 5 (Purple Vibrations) is genuinely beatable end-to-end with Purple Paint + Burna', () => {
    const state = createStageState(getStageById(5));
    let painted = false;
    let burned = false;

    for (let t = 0; t < 50 && state.phase === 'playing'; t += 0.5) {
      simStep(state, 0.5);
      const lead = state.orcs.filter((o) => o.alive).sort((a, b) => b.x - a.x)[0];
      if (!lead) continue;
      if (!painted && lead.x > 185) {
        painted = true;
        splashPurplePaint(state, lead.x, lead.y - 10);
      }
      if (!burned && lead.x > 385) {
        burned = true;
        activateBurnaJet(state, lead.id);
      }
    }

    expect(state.phase).toBe('victory');
  });
});
