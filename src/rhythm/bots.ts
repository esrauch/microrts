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
  getActiveQte,
  getOverdriveThreshold,
  hasBoon,
  pickLullBoon,
  pressLaneInput,
  pressParryInput,
  releaseLaneInput,
  selectCommander,
  stepRhythmRun,
  swipeChainPoint,
  triggerOverdrive,
} from './sim';
import type { RhythmPhase, RhythmRunState } from './types';

export type BotProfileName = 'ideal' | 'human' | 'sloppy' | 'idle';

interface BotProfile {
  /** Chance of not playing a note at all (looked away, lost the pattern). */
  readonly skip: number;
  /** Standard deviation of timing error, in ms. */
  readonly timingSdMs: number;
  /** Chance of pressing Strike instead of Parry on a cyan Plasma Orb. */
  readonly wrongParryVerb: number;
  /** Mash hits per second during Drumroll / Boss Mash Clash QTEs. */
  readonly mashHz: number;
  /** Fires Overdrive whenever it is armed. */
  readonly useOverdrive: boolean;
}

export const BOT_PROFILES: Readonly<Record<BotProfileName, BotProfile>> = {
  ideal: { skip: 0, timingSdMs: 5, wrongParryVerb: 0, mashHz: 8.5, useOverdrive: true },
  human: { skip: 0.06, timingSdMs: 40, wrongParryVerb: 0.04, mashHz: 6.2, useOverdrive: true },
  sloppy: { skip: 0.12, timingSdMs: 55, wrongParryVerb: 0.12, mashHz: 4.4, useOverdrive: true },
  idle: { skip: 1, timingSdMs: 0, wrongParryVerb: 0, mashHz: 0, useOverdrive: false },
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
  const plan = new Map<number, { at: number | null; wrongVerb: boolean }>();
  const qtePlan = new Map<number, number>();
  const finaleStepPlan = new Map<string, number | null>();
  let mashAccum = 0;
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

    // Play active Playfield Rhythm QTEs honestly!
    const qte = getActiveQte(run);
    if (qte) {
      if (qte.kind === 'mash') {
        mashAccum += dt * profile.mashHz;
        while (mashAccum >= 1 && qte.state === 'active') {
          mashAccum -= 1;
          pressLaneInput(run, meta, qte.hits % 2 === 0 ? 'left' : 'right', run.stageBeat);
        }
      } else if (qte.kind === 'chain') {
        let nextSwipeBeat = qtePlan.get(qte.id);
        if (nextSwipeBeat === undefined) {
          nextSwipeBeat = qte.startBeat + 0.55;
          qtePlan.set(qte.id, nextSwipeBeat);
        }
        if (run.stageBeat >= nextSwipeBeat) {
          const nextNode = qte.nodes.find((nd) => !nd.hit);
          if (nextNode) {
            const failSkip = rng.next() < profile.skip * 0.6;
            if (!failSkip) swipeChainPoint(run, nextNode.x, nextNode.y);
            qtePlan.set(qte.id, run.stageBeat + 0.65);
          }
        }
      } else if (qte.kind === 'stealth') {
        let ambushBeat = qtePlan.get(qte.id);
        if (ambushBeat === undefined) {
          const earlySlip = rng.next() < profile.skip * 0.5;
          ambushBeat = earlySlip
            ? qte.startBeat + 1.2
            : qte.endBeat + ((gaussian(rng) * profile.timingSdMs) / 1000) * (run.bpm / 60);
          qtePlan.set(qte.id, ambushBeat);
        }
        if (ambushBeat >= 0 && run.stageBeat >= ambushBeat) {
          qtePlan.set(qte.id, -1);
          pressLaneInput(run, meta, 'both', ambushBeat);
        }
      } else if (qte.kind === 'finale') {
        for (let si = 0; si < qte.steps.length; si++) {
          const step = qte.steps[si];
          if (!step || step.state !== 'active') continue;
          const key = `${qte.id}:${si}`;
          let at = finaleStepPlan.get(key);
          if (at === undefined) {
            at =
              rng.next() < profile.skip
                ? null
                : step.beat + ((gaussian(rng) * profile.timingSdMs) / 1000) * (run.bpm / 60);
            finaleStepPlan.set(key, at);
          }
          if (at === null || run.stageBeat < at) continue;
          finaleStepPlan.set(key, null);
          if (step.verb === 'parry') pressParryInput(run, meta, 'both', at);
          else pressLaneInput(run, meta, step.verb, at);
        }
      }
      if (run.phase !== 'playing') continue;
    }

    for (const n of run.notes) {
      // Release holds at their end.
      if (n.state === 'holding' && n.lane !== 'both' && run.stageBeat >= n.beat + n.duration) {
        releaseLaneInput(run, meta, n.lane, n.beat + n.duration);
        continue;
      }
      if (n.state !== 'active') continue;
      if (n.kind === 'mine' && !hasBoon(run, 'hazard_smasher')) continue;

      let entry = plan.get(n.id);
      if (entry === undefined) {
        const at =
          rng.next() < profile.skip
            ? null
            : n.beat + ((gaussian(rng) * profile.timingSdMs) / 1000) * (run.bpm / 60);
        const wrongVerb = n.kind === 'plasma' && rng.next() < profile.wrongParryVerb;
        entry = { at, wrongVerb };
        plan.set(n.id, entry);
      }
      if (entry.at === null || run.stageBeat < entry.at) continue;
      const atBeat = entry.at;
      entry.at = null;
      if (n.kind === 'plasma' && !entry.wrongVerb) {
        pressParryInput(run, meta, n.lane, atBeat);
      } else {
        pressLaneInput(run, meta, n.lane, atBeat);
      }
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
