/**
 * Headless note-highway rhythm bots for Space Orc Rhythm Commander.
 *
 * Each bot decides once per note whether it plays it and with what timing error, then
 * presses at that exact beat (the way the controller forwards event timestamps).
 */
import { createRng, type Rng } from '../game/rng';
import { createDefaultMeta } from './meta';
import {
  createRhythmRun,
  getOverdriveThreshold,
  hasBoon,
  pickLullBoon,
  pressLaneInput,
  releaseLaneInput,
  selectCommander,
  stepRhythmRun,
  triggerOverdrive,
} from './sim';
import type { RhythmPhase, RhythmRunState } from './types';

export type BotProfileName = 'ideal' | 'human' | 'sloppy' | 'idle';

interface BotProfile {
  /** Chance of not playing a note at all (looked away, lost the pattern). */
  readonly skip: number;
  /** Standard deviation of timing error, in ms. */
  readonly timingSdMs: number;
  /** Fires Overdrive whenever it is armed. */
  readonly useOverdrive: boolean;
}

export const BOT_PROFILES: Readonly<Record<BotProfileName, BotProfile>> = {
  ideal: { skip: 0, timingSdMs: 5, useOverdrive: true },
  human: { skip: 0.06, timingSdMs: 40, useOverdrive: true },
  sloppy: { skip: 0.12, timingSdMs: 55, useOverdrive: true },
  idle: { skip: 1, timingSdMs: 0, useOverdrive: false },
};

export interface BotRunSummary {
  readonly phase: RhythmPhase;
  readonly stageReached: number;
  /** Morale left at the end, as a fraction of the gauge. */
  readonly moraleFrac: number;
  readonly perfects: number;
  readonly goods: number;
  readonly misses: number;
  readonly maxCombo: number;
  readonly rescuedCells: number;
  readonly stars: number;
}

function gaussian(rng: Rng): number {
  const u = Math.max(1e-9, rng.next());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng.next());
}

export function simulateHighwayBotRun(
  seed: number,
  profileName: BotProfileName,
  difficultyTier = 0,
): BotRunSummary {
  const profile = BOT_PROFILES[profileName];
  const meta = createDefaultMeta();
  meta.selectedDifficultyTier = difficultyTier;
  meta.highestDifficultyTier = difficultyTier;

  const run: RhythmRunState = createRhythmRun(meta, seed);
  selectCommander(run, meta, 0);

  const rng = createRng(seed ^ 0x5c07);
  /** Planned press beat per note id (null = skipped or already pressed), rolled once. */
  const plan = new Map<number, number | null>();
  const dt = 1 / 60;

  // Bounded simulation: up to 18000 frames (300s @ 60Hz)
  for (let frame = 0; frame < 18000; frame++) {
    if (run.phase === 'victory' || run.phase === 'defeat') break;

    if (run.phase === 'lull') {
      pickLullBoon(run, 0);
      continue;
    }

    stepRhythmRun(run, meta, dt);
    if (run.phase !== 'playing' || profileName === 'idle') continue;

    if (profile.useOverdrive && run.heat >= getOverdriveThreshold(run)) {
      triggerOverdrive(run);
    }

    for (const n of run.notes) {
      // Release holds at their end.
      if (n.state === 'holding' && n.lane !== 'both' && run.stageBeat >= n.beat + n.duration) {
        releaseLaneInput(run, meta, n.lane, n.beat + n.duration);
        continue;
      }
      if (n.state !== 'active') continue;
      if (n.kind === 'mine' && !hasBoon(run, 'hazard_smasher')) continue;

      let at = plan.get(n.id);
      if (at === undefined) {
        at =
          rng.next() < profile.skip
            ? null
            : n.beat + ((gaussian(rng) * profile.timingSdMs) / 1000) * (run.bpm / 60);
        plan.set(n.id, at);
      }
      if (at === null || run.stageBeat < at) continue;
      plan.set(n.id, null);
      pressLaneInput(run, meta, n.lane, at);
      if (run.phase !== 'playing') break;
    }
  }

  return {
    phase: run.phase,
    stageReached: run.stageIndex + 1,
    moraleFrac: run.morale / Math.max(1, run.maxMorale),
    perfects: run.perfects,
    goods: run.goods,
    misses: run.misses,
    maxCombo: run.maxCombo,
    rescuedCells: run.rescuedCells,
    stars: run.starsEarned,
  };
}
