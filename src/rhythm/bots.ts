/**
 * Headless tactical bots for Space Orc Rhythm Commander.
 * Unlike the old QTE-following bots, these bots actually READ the 2-lane battlefield
 * (incoming lane hazards, parriable enemy shots, empty lanes, prison cells, Overdrive Heat)
 * and make real per-beat tactical choices (`SWAP` / `STRIKE` / `GUARD` / `OVERDRIVE`).
 */
import { createRng } from '../game/rng';
import { createDefaultMeta } from './meta';
import {
  createRhythmRun,
  findFrontEnemyInLane,
  getOverdriveThreshold,
  hasBoon,
  hitGuardButton,
  hitStrikeButton,
  hitSwapButton,
  isIncomingLaneHazard,
  isIncomingParryThreat,
  pickLullBoon,
  selectCommander,
  stepRhythmRun,
  triggerOverdrive,
} from './sim';
import type { RhythmPhase, RhythmRunState } from './types';

export type BotProfileName = 'tactical' | 'sloppy' | 'spam_strike' | 'idle';

export interface BotRunSummary {
  readonly phase: RhythmPhase;
  readonly stageReached: number;
  readonly hearts: number;
  readonly kills: number;
  readonly parries: number;
  readonly rescuedCells: number;
  readonly stars: number;
  readonly beatsElapsed: number;
}

export function simulateTacticalBotRun(
  seed: number,
  profile: BotProfileName,
  difficultyTier = 0,
): BotRunSummary {
  const meta = createDefaultMeta();
  meta.selectedDifficultyTier = difficultyTier;
  meta.highestDifficultyTier = difficultyTier;

  const run: RhythmRunState = createRhythmRun(meta, seed);
  selectCommander(run, meta, 0);

  const rng = createRng(seed ^ 0x4b07);
  let lastDecidedBeat = -1;
  let lastHalfTried = -1;
  let totalBeats = 0;

  // Bounded simulation loop: at most 18000 steps (300s @ 60Hz)
  const dt = 1 / 60;
  for (let frame = 0; frame < 18000; frame++) {
    if (run.phase === 'victory' || run.phase === 'defeat') break;

    if (run.phase === 'lull') {
      pickLullBoon(run, 0);
      lastDecidedBeat = -1;
      lastHalfTried = -1;
      continue;
    }

    stepRhythmRun(run, meta, dt);
    if (run.phase !== 'playing') continue;

    if (profile === 'idle') continue;

    const nearestBeat = Math.round(run.stageBeat);
    const beatErrSec = (run.stageBeat - nearestBeat) * (60 / run.bpm);

    // Double-Time Dakka off-beat bonus taps for tactical bot
    if (profile === 'tactical' && hasBoon(run, 'double_time')) {
      const halfKey = Math.floor(run.stageBeat) * 2 + 1;
      const halfDeltaMs =
        Math.abs(run.stageBeat - (Math.floor(run.stageBeat) + 0.5)) * (60 / run.bpm) * 1000;
      if (halfKey > lastHalfTried && halfDeltaMs < 25) {
        lastHalfTried = halfKey;
        hitStrikeButton(run, meta, run.stageBeat);
      }
    }

    // Act once per integer beat near the beat line
    if (nearestBeat > lastDecidedBeat && Math.abs(beatErrSec) < 0.025) {
      lastDecidedBeat = nearestBeat;
      totalBeats += 1;

      const jitterBeats =
        profile === 'sloppy' ? (rng.next() - 0.5) * 0.24 : (rng.next() - 0.5) * 0.04;
      const inputBeat = nearestBeat + jitterBeats;

      if (profile === 'spam_strike') {
        hitStrikeButton(run, meta, inputBeat);
        continue;
      }

      // Overdrive whenever armed and at least 2 hostiles or Boss exist
      if (
        run.heat >= getOverdriveThreshold(run) &&
        run.enemies.some((e) => e.hp > 0 && (e.kind === 'boss' || e.kind === 'bunker'))
      ) {
        triggerOverdrive(run, meta);
      }

      // 1. Urgent unblockable lane hazard on our lane -> SWAP out!
      const urgentHazard =
        isIncomingLaneHazard(run) &&
        run.enemies.some(
          (e) =>
            e.hp > 0 &&
            (e.intent === 'mortar_lock' || e.intent === 'boss_sweep') &&
            e.targetLane === run.armyLane &&
            e.telegraphBeats <= 1,
        );
      if (urgentHazard) {
        hitSwapButton(run, meta, undefined, inputBeat);
        continue;
      }

      // 2. Parriable shot landing on our lane -> GUARD to Parry & Reflect!
      if (isIncomingParryThreat(run)) {
        if (profile === 'tactical' || rng.next() > 0.35) {
          hitGuardButton(run, meta, inputBeat);
          continue;
        }
      }

      // 3. If our lane has no target (and no Boss), SWAP to the lane with enemies!
      const frontTarget = findFrontEnemyInLane(run, run.armyLane, true);
      if (!frontTarget) {
        hitSwapButton(run, meta, undefined, inputBeat);
        continue;
      }

      // 4. Otherwise STRIKE!
      hitStrikeButton(run, meta, inputBeat);
    }
  }

  return {
    phase: run.phase,
    stageReached: run.stageIndex + 1,
    hearts: run.hearts,
    kills: run.kills,
    parries: run.parries,
    rescuedCells: run.rescuedCells,
    stars: run.starsEarned,
    beatsElapsed: totalBeats,
  };
}
