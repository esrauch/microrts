import { describe, expect, it } from 'vitest';
import { simulateHighwayBotRun, type BotProfileName } from '../src/rhythm/bots';

const SEEDS = Array.from({ length: 50 }, (_, i) => 100 + i);

function wins(profile: BotProfileName): number {
  return SEEDS.filter((seed) => simulateHighwayBotRun(seed, profile).phase === 'victory').length;
}

describe('Rhythm Commander — note-highway bot acceptance (50 seeds)', () => {
  it('an idle player is routed in Stage 1 (cannot coast through the song)', () => {
    for (const seed of SEEDS.slice(0, 10)) {
      const res = simulateHighwayBotRun(seed, 'idle');
      expect(res.phase).toBe('defeat');
      expect(res.stageReached).toBe(1);
    }
  });

  it('an ideal player clears all 3 stages with 3★, high combo, and rescued Orc cells', () => {
    for (const seed of SEEDS.slice(0, 10)) {
      const res = simulateHighwayBotRun(seed, 'ideal', 0);
      expect(res.phase).toBe('victory');
      expect(res.stars).toBe(3);
      expect(res.maxCombo).toBeGreaterThan(40);
      expect(res.rescuedCells).toBeGreaterThanOrEqual(2);
    }
  });

  it('a decent human (6% misses, 40ms spread) almost always finishes the campaign', () => {
    expect(wins('human') / SEEDS.length).toBeGreaterThanOrEqual(0.9);
  });

  it('a sloppy player (12% misses, 55ms spread) is genuinely at risk', () => {
    const rate = wins('sloppy') / SEEDS.length;
    expect(rate).toBeGreaterThanOrEqual(0.3);
    expect(rate).toBeLessThanOrEqual(0.75);
  });
});
