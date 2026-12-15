/**
 * Pure localStorage persistence for BREACH BOYZ 20-Tower campaign stars & tier unlocks.
 */
import type { BreachProgress, StageResult, TierId } from './types';

export const PROGRESS_STORAGE_KEY = 'breach_boyz_save_v2';

export function createDefaultProgress(): BreachProgress {
  return {
    stages: {},
    muted: false,
    unlockAll: false,
    totalBreaches: 0,
    totalSplats: 0,
  };
}

export function loadProgress(storage?: Pick<Storage, 'getItem'> | null): BreachProgress {
  const store =
    storage !== undefined
      ? storage
      : typeof globalThis !== 'undefined' && 'localStorage' in globalThis
        ? globalThis.localStorage
        : null;
  if (!store) return createDefaultProgress();
  try {
    const raw = store.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return createDefaultProgress();
    const parsed = JSON.parse(raw) as Partial<BreachProgress>;
    return {
      stages: parsed.stages && typeof parsed.stages === 'object' ? parsed.stages : {},
      muted: Boolean(parsed.muted),
      unlockAll: Boolean(parsed.unlockAll),
      totalBreaches: typeof parsed.totalBreaches === 'number' ? parsed.totalBreaches : 0,
      totalSplats: typeof parsed.totalSplats === 'number' ? parsed.totalSplats : 0,
    };
  } catch {
    return createDefaultProgress();
  }
}

export function saveProgress(
  progress: BreachProgress,
  storage?: Pick<Storage, 'setItem'> | null,
): void {
  const store =
    storage !== undefined
      ? storage
      : typeof globalThis !== 'undefined' && 'localStorage' in globalThis
        ? globalThis.localStorage
        : null;
  if (!store) return;
  try {
    store.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota or private-mode errors cleanly.
  }
}

export function recordStageResult(
  progress: BreachProgress,
  result: StageResult,
  orcsLost: number,
): BreachProgress {
  const prev = progress.stages[result.stageId];
  const nextStages = { ...progress.stages };
  if (result.victory) {
    const bestStars = Math.max(prev?.stars ?? 0, result.stars) as 0 | 1 | 2 | 3;
    const bestBreached = Math.max(prev?.bestBreached ?? 0, result.breached);
    const bestTimeSec =
      prev && prev.cleared ? Math.min(prev.bestTimeSec, result.elapsedSec) : result.elapsedSec;
    nextStages[result.stageId] = {
      stars: bestStars,
      bestBreached,
      bestTimeSec,
      cleared: true,
    };
  }
  return {
    ...progress,
    stages: nextStages,
    totalBreaches: progress.totalBreaches + (result.victory ? 1 : 0),
    totalSplats: progress.totalSplats + Math.max(0, orcsLost),
  };
}

/** 4 Tiers x 5 Stages = 20 Towers. */
export function getTierClearedCount(progress: BreachProgress, tier: TierId): number {
  const startId = (tier - 1) * 5 + 1;
  let cleared = 0;
  for (let id = startId; id < startId + 5; id++) {
    if (progress.stages[id]?.cleared) cleared += 1;
  }
  return cleared;
}

/**
 * Tier 1 is always unlocked. Clearing 3+ stages in Tier N unlocks Tier N+1.
 * `unlockAll` lets players jump straight to any of the 20 towers.
 */
export function isTierUnlocked(progress: BreachProgress, tier: TierId): boolean {
  if (progress.unlockAll || tier === 1) return true;
  return getTierClearedCount(progress, (tier - 1) as TierId) >= 3;
}

export function isStageUnlocked(progress: BreachProgress, stageId: number): boolean {
  const tier = Math.max(1, Math.min(4, Math.ceil(stageId / 5))) as TierId;
  return isTierUnlocked(progress, tier);
}

export function getTotalStars(progress: BreachProgress): number {
  let sum = 0;
  for (const rec of Object.values(progress.stages)) {
    sum += rec.stars;
  }
  return sum;
}
