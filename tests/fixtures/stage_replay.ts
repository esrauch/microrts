/**
 * Deterministic replay of recorded stage solutions.
 *
 * A solution is a list of toy uses, each tied to the fixed 60 Hz sim step it happens on.
 * The sim has no wall-clock or `Math.random` inputs, so replaying the same actions on the
 * same step always produces the same run.
 */
import {
  activateBurnaJet,
  activateSquigBomber,
  applyTapToy,
  createStageState,
  detonateSquig,
  fireBazooka,
  launchRokkit,
  stepGame,
} from '../../src/game/sim';
import type { GameState, StageSpec, ToyId } from '../../src/game/types';

export const REPLAY_DT = 1 / 60;

export interface SolutionAction {
  /** Sim step (at 60 Hz) the action is applied after. */
  readonly step: number;
  readonly toy: ToyId | 'detonate';
  /** Orc the toy is used on (Rokkit, Bazooka, Squig, Burna, detonate). */
  readonly orcId?: number;
  /** Aim or drop point in world pixels. */
  readonly x: number;
  readonly y: number;
}

/** Apply one recorded action; returns false if the sim rejected it (no charges, no such orc). */
export function applySolutionAction(state: GameState, a: SolutionAction): boolean {
  const orcId = a.orcId ?? -1;
  switch (a.toy) {
    case 'rokkit':
      return launchRokkit(state, orcId, a.x, a.y);
    case 'bazooka':
      return fireBazooka(state, orcId, a.x, a.y);
    case 'squig':
      return activateSquigBomber(state, orcId);
    case 'burna':
      return activateBurnaJet(state, orcId);
    case 'detonate':
      return detonateSquig(state, orcId);
    case 'junk_pour':
    case 'purple':
      return applyTapToy(state, a.toy, a.x, a.y);
  }
}

export interface ReplayResult {
  readonly state: GameState;
  /** Every recorded action was accepted by the sim. */
  readonly allApplied: boolean;
}

/** Replay a solution until the stage ends (bounded by the stage's time limit). */
export function replaySolution(
  spec: StageSpec,
  actions: readonly SolutionAction[],
  maxSteps = 60 * 600,
): ReplayResult {
  const state = createStageState(spec);
  const sorted = [...actions].sort((a, b) => a.step - b.step);
  let next = 0;
  let allApplied = true;
  for (let step = 0; step < maxSteps && state.phase === 'playing'; step++) {
    stepGame(state, REPLAY_DT);
    while (next < sorted.length && (sorted[next]?.step ?? Infinity) <= step) {
      const a = sorted[next];
      next += 1;
      if (a && !applySolutionAction(state, a)) allApplied = false;
    }
  }
  return { state, allApplied };
}
