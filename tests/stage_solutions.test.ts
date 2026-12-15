import { describe, expect, it } from 'vitest';
import { createStageState, getTimeLimitSec, stepGame } from '../src/game/sim';
import { STAGES } from '../src/game/stages';
import { REPLAY_DT, replaySolution } from './fixtures/stage_replay';
import { STAGE_SOLUTIONS } from './fixtures/stage_solutions';

describe('BREACH BOYZ stage solvability and forcing rules', () => {
  it('has a recorded solution for every stage', () => {
    for (const spec of STAGES) {
      expect(STAGE_SOLUTIONS[spec.id], `stage ${spec.id}`).toBeDefined();
    }
  });

  for (const spec of STAGES) {
    it(`stage ${spec.id} (${spec.name}) is beatable by its recorded solution`, () => {
      const { state, allApplied } = replaySolution(spec, STAGE_SOLUTIONS[spec.id] ?? []);
      expect(allApplied, 'every recorded toy use is accepted').toBe(true);
      expect(state.phase).toBe('victory');
    });
  }

  it('an idle player loses every stage, by wipe-out or time-out, never wins or stalls', () => {
    for (const spec of STAGES) {
      const state = createStageState(spec);
      const maxSteps = Math.ceil((getTimeLimitSec(spec) + 5) / REPLAY_DT);
      for (let i = 0; i < maxSteps && state.phase === 'playing'; i++) stepGame(state, REPLAY_DT);
      expect(state.phase, `stage ${spec.id}`).toBe('defeat');
      expect(state.time).toBeLessThanOrEqual(getTimeLimitSec(spec) + 1);
    }
  });
});
