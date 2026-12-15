/**
 * Deterministic 60 Hz War-Glyph tape replay harness for BREACH BOYZ (v2.1).
 * Tapes specify ONLY tile coordinates ({ step, glyph, col, row, dir? }) and pod_rate switches —
 * NEVER Boy IDs! Supports ±N-frame timestamp shifts to enforce human timing tolerance.
 */
import {
  createStageState,
  getTimeLimitSec,
  placeGlyph,
  setPodRate,
  stepGame,
} from '../../src/game/sim';
import type { GameState, GlyphDir, PodRate, StageSpec, ToyId } from '../../src/game/types';

export const REPLAY_DT = 1 / 60;

export type GlyphTapeAction =
  | {
      readonly step: number;
      readonly glyph: ToyId;
      readonly col: number;
      readonly row: number;
      readonly dir?: GlyphDir | undefined;
    }
  | {
      readonly step: number;
      readonly toy: 'pod_rate';
      readonly rate: PodRate;
    };

export function applyTapeAction(state: GameState, a: GlyphTapeAction): boolean {
  if ('toy' in a) {
    setPodRate(state, a.rate);
    return true;
  }
  return placeGlyph(state, a.glyph, a.col, a.row, a.dir);
}

export interface ReplayResult {
  readonly state: GameState;
  readonly allApplied: boolean;
  readonly failedSteps: readonly number[];
}

export function replayGlyphTape(
  spec: StageSpec,
  tape: readonly GlyphTapeAction[],
  frameShift = 0,
  initialPodRate: PodRate = 'hold',
): ReplayResult {
  const state = createStageState(spec, initialPodRate);
  const shifted = tape
    .map((a) => ({
      ...a,
      // Step-0 pre-placements stay at step 0 (painted while on HOLD before opening the pod!)
      step: a.step === 0 ? 0 : Math.max(1, a.step + frameShift),
    }))
    .sort((a, b) => a.step - b.step);

  const maxSteps = Math.ceil((getTimeLimitSec(spec) + 2) / REPLAY_DT);
  let next = 0;
  let allApplied = true;
  const failedSteps: number[] = [];

  // Execute step-0 pre-placed glyphs (painted on HOLD before simulation starts)
  while (next < shifted.length && (shifted[next]?.step ?? Infinity) <= 0) {
    const a = shifted[next];
    next += 1;
    if (a && !applyTapeAction(state, a)) {
      allApplied = false;
      failedSteps.push(a.step);
    }
  }

  for (let step = 1; step <= maxSteps && state.phase === 'playing'; step++) {
    stepGame(state, REPLAY_DT);
    while (next < shifted.length && (shifted[next]?.step ?? Infinity) <= step) {
      const a = shifted[next];
      next += 1;
      if (a && !applyTapeAction(state, a)) {
        allApplied = false;
        failedSteps.push(a.step);
      }
    }
  }

  return { state, allApplied, failedSteps };
}
