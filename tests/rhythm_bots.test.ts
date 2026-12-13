import { describe, expect, it } from 'vitest';
import { simulateHighwayBotRun } from '../src/rhythm/bots';

describe('Rhythm Commander — note-highway bot acceptance', () => {
  it('an idle player wipes out in Stage 1 (cannot coast through the song)', () => {
    const res = simulateHighwayBotRun(42, 'idle');
    expect(res.phase).toBe('defeat');
    expect(res.stageReached).toBe(1);
    expect(res.hearts).toBe(0);
  });

  it('an ideal player clears all 3 stages with 3★, high combo, and rescued Orc cells', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const res = simulateHighwayBotRun(seed, 'ideal', 0);
      expect(res.phase).toBe('victory');
      expect(res.stars).toBe(3);
      expect(res.maxCombo).toBeGreaterThan(40);
      expect(res.rescuedCells).toBeGreaterThanOrEqual(2);
    }
  });

  it('a decent human-jitter player clears the 3-stage campaign reliably', () => {
    let wins = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const res = simulateHighwayBotRun(seed, 'human', 0);
      if (res.phase === 'victory') wins += 1;
    }
    expect(wins).toBeGreaterThanOrEqual(7);
  });
});
