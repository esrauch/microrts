/**
 * Headless note-highway rhythm bots for Space Orc Rhythm Commander.
 */
import { createRng } from '../game/rng';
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

export type BotProfileName = 'ideal' | 'human' | 'idle';

export interface BotRunSummary {
  readonly phase: RhythmPhase;
  readonly stageReached: number;
  readonly hearts: number;
  readonly perfects: number;
  readonly goods: number;
  readonly misses: number;
  readonly maxCombo: number;
  readonly rescuedCells: number;
  readonly stars: number;
}

export function simulateHighwayBotRun(
  seed: number,
  profile: BotProfileName,
  difficultyTier = 0,
): BotRunSummary {
  const meta = createDefaultMeta();
  meta.selectedDifficultyTier = difficultyTier;
  meta.highestDifficultyTier = difficultyTier;

  const run: RhythmRunState = createRhythmRun(meta, seed);
  selectCommander(run, meta, 0);

  const rng = createRng(seed ^ 0x5c07);
  const dt = 1 / 60;

  // Bounded simulation: up to 18000 frames (300s @ 60Hz)
  for (let frame = 0; frame < 18000; frame++) {
    if (run.phase === 'victory' || run.phase === 'defeat') break;

    if (run.phase === 'lull') {
      pickLullBoon(run, 0);
      continue;
    }

    stepRhythmRun(run, meta, dt);
    if (run.phase !== 'playing' || profile === 'idle') continue;

    // Fire Overdrive when armed
    if (run.heat >= getOverdriveThreshold(run)) {
      triggerOverdrive(run);
    }

    // Release active holds cleanly on completion
    for (const n of run.notes) {
      if (n.state === 'holding' && (n.lane === 'left' || n.lane === 'right')) {
        if (run.stageBeat >= n.beat + n.duration - 0.04) {
          releaseLaneInput(run, n.lane, run.stageBeat);
        }
      }
    }

    // Tap approaching notes right on beat!
    for (const n of run.notes) {
      if (n.state !== 'active') continue;
      if (n.kind === 'mine' && !hasBoon(run, 'hazard_smasher')) continue;
      const deltaBeats = run.stageBeat - n.beat;
      if (deltaBeats >= -0.04 && deltaBeats <= 0.04) {
        if (profile === 'human' && rng.next() < 0.06) continue; // ~6% occasional human miss
        const jitterSec =
          profile === 'human' ? (rng.next() - 0.5) * 0.12 : (rng.next() - 0.5) * 0.02;
        const inputBeat = n.beat + jitterSec * (run.bpm / 60);
        pressLaneInput(run, meta, n.lane, inputBeat);
      }
    }
  }

  return {
    phase: run.phase,
    stageReached: run.stageIndex + 1,
    hearts: run.hearts,
    perfects: run.perfects,
    goods: run.goods,
    misses: run.misses,
    maxCombo: run.maxCombo,
    rescuedCells: run.rescuedCells,
    stars: run.starsEarned,
  };
}
