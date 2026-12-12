import { describe, expect, it } from 'vitest';
import { simulateTacticalBotRun } from '../src/rhythm/bots';

describe('Rhythm Commander — tactical bot acceptance', () => {
  it('an idle player gets wiped out by real enemy fire in Stage 1 (cannot coast)', () => {
    const res = simulateTacticalBotRun(42, 'idle');
    expect(res.phase).toBe('defeat');
    expect(res.stageReached).toBe(1);
    expect(res.hearts).toBe(0);
  });

  it('brainlessly spamming STRIKE without swapping or parrying wipes out cleanly', () => {
    const res = simulateTacticalBotRun(42, 'spam_strike');
    expect(res.phase).toBe('defeat');
    expect(res.hearts).toBe(0);
  });

  it('a skilled tactical player (reading lanes, parrying shots, dodging mortars) clears all 3 stages', () => {
    let wins = 0;
    let totalParries = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const res = simulateTacticalBotRun(seed, 'tactical', 0);
      if (res.phase === 'victory') wins += 1;
      totalParries += res.parries;
    }
    expect(wins).toBe(12);
    expect(totalParries).toBeGreaterThan(10);
  });
});
