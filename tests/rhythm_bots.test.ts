import { describe, expect, it } from 'vitest';
import { simulateBotRun, type BotProfileName } from '../src/rhythm/bots';

const SEEDS = Array.from({ length: 50 }, (_, i) => 100 + i);

function winRate(profile: BotProfileName): number {
  const wins = SEEDS.filter((seed) => simulateBotRun(seed, profile).phase === 'victory').length;
  return wins / SEEDS.length;
}

describe('M1/M3 — Patapon Command Bot Acceptance (50 seeds, Choice Gap Proof)', () => {
  it('idle and masher bots are routed in Stage 1', () => {
    for (const seed of SEEDS.slice(0, 10)) {
      const idle = simulateBotRun(seed, 'idle');
      expect(idle.phase).toBe('defeat');
      expect(idle.stageReached).toBe(1);

      const masher = simulateBotRun(seed, 'masher');
      expect(masher.phase).toBe('defeat');
      expect(masher.stageReached).toBe(1);
    }
  });

  it('one-chant spammer (always Attack) loses at least 80% of runs', () => {
    const rate = winRate('one_chant_spammer');
    expect(rate).toBeLessThanOrEqual(0.2);
  });

  it('proves the CHOICE GAP (>= 60 pts): tactician >= 95% vs random commander <= 20% at identical perfect timing', () => {
    const tacticianRate = winRate('tactician');
    const randomRate = winRate('random_commander');
    expect(tacticianRate).toBeGreaterThanOrEqual(0.95);
    expect(randomRate).toBeLessThanOrEqual(0.2);
    expect(tacticianRate - randomRate).toBeGreaterThanOrEqual(0.6);
  });

  it('a realistic human (40ms spread, 85% tactical, 5% fumble) wins 50–80% of runs', () => {
    const humanRate = winRate('human');
    expect(humanRate).toBeGreaterThanOrEqual(0.5);
    expect(humanRate).toBeLessThanOrEqual(0.8);
  });
});
