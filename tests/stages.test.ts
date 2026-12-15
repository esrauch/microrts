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
import { createStageState, damageEnemy, isObjectiveEnemy, stepGame } from '../src/game/sim';
import { getStageById, STAGES, TIERS } from '../src/game/stages';
import { isSolid } from '../src/game/terrain_grid';
import { TOY_ORDER } from '../src/game/types';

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
});
