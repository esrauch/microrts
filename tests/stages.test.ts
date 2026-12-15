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
import { createStageState } from '../src/game/sim';
import { getStageById, STAGES, TIERS } from '../src/game/stages';
import { isSolid } from '../src/game/terrain_grid';
import { TOY_ORDER, TOWER_HEIGHT, TOWER_WIDTH } from '../src/game/types';

describe('BREACH BOYZ 20 vertical fortress towers & progress', () => {
  it('defines 4 Tiers x 5 Towers (20 unique IDs) on the 336x504 (8x12) block grid with valid Drop-Pod seating & Breach Quotas', () => {
    expect(TIERS).toHaveLength(4);
    expect(STAGES).toHaveLength(20);

    const seen = new Set<number>();
    for (const spec of STAGES) {
      expect(seen.has(spec.id)).toBe(false);
      seen.add(spec.id);
      expect(spec.width).toBe(TOWER_WIDTH);
      expect(spec.height).toBe(TOWER_HEIGHT);
      expect(spec.breachQuota).toBeGreaterThanOrEqual(6);
      expect(spec.breachQuota).toBeLessThanOrEqual(spec.totalOrcs);
      expect(spec.dropPods.length).toBeGreaterThanOrEqual(1);

      const totalToys = TOY_ORDER.reduce((sum, id) => sum + spec.toys[id], 0);
      expect(totalToys).toBeGreaterThanOrEqual(4);

      const state = createStageState(spec, 'norm');
      for (const pod of spec.dropPods) {
        expect(isSolid(state.terrain, pod.x, pod.y + 1), `stage ${spec.id} pod ground`).toBe(true);
      }

      const hasGoal = state.enemies.some((e) => e.kind === 'reactor_core' || e.kind === 'void_maw');
      expect(hasGoal, `stage ${spec.id} objective`).toBe(true);
    }

    // Stage 20 is the Vertical Void-Maw Abyss Boss
    const boss = getStageById(20);
    expect(boss.name).toContain('VOID-MAW');
    expect(boss.enemies.some((e) => e.kind === 'void_maw')).toBe(true);
  });

  it('tracks stars across 4 Tiers x 5 Stages and unlocks next tier after 3 clears', () => {
    let prog = createDefaultProgress();
    expect(isTierUnlocked(prog, 1)).toBe(true);
    expect(isTierUnlocked(prog, 2)).toBe(false);

    for (const id of [1, 2, 3]) {
      prog = recordStageResult(
        prog,
        {
          stageId: id,
          victory: true,
          stars: 3,
          breached: 12,
          breachQuota: 10,
          parBreach: 12,
          cratesCollected: 1,
          cratesTotal: 1,
          elapsedSec: 32,
          parTimeSec: 50,
          kills: 1,
          wargodLine: 'WAAAGH!',
        },
        1,
      );
    }
    expect(getTotalStars(prog)).toBe(9);
    expect(isTierUnlocked(prog, 2)).toBe(true);
    expect(isStageUnlocked(prog, 6)).toBe(true);
    expect(isStageUnlocked(prog, 11)).toBe(false);

    const mem = new Map<string, string>();
    const fakeStorage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
    };
    saveProgress(prog, fakeStorage);
    const loaded = loadProgress(fakeStorage);
    expect(getTotalStars(loaded)).toBe(9);
    expect(loaded.totalBreaches).toBe(3);
  });
});
