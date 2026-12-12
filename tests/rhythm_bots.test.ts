import { describe, expect, it } from 'vitest';
import { runBot, type BotRunReport } from '../src/rhythm/bots';
import { MAX_INPUTS_PER_BAR } from '../src/rhythm/validator';

const SEEDS = Array.from({ length: 50 }, (_, i) => 1000 + i * 37);

function runAll(kind: Parameters<typeof runBot>[0]): BotRunReport[] {
  return SEEDS.map((seed) => runBot(kind, seed));
}

describe('Rhythm Commander — bot acceptance (50 seeds, base tier)', () => {
  it('an idle player wipes in stage 1 within 25 seconds', () => {
    for (const r of runAll('idle')) {
      expect(r.outcome, `seed ${r.seed}`).toBe('defeat');
      expect(r.stageReached).toBe(1);
      expect(r.runSeconds).toBeLessThanOrEqual(25);
    }
  });

  it('a player who only marches (ignores every call) wipes before the end of stage 2', () => {
    for (const r of runAll('marchOnly')) {
      expect(r.outcome, `seed ${r.seed}`).toBe('defeat');
      expect(r.stageReached).toBeLessThanOrEqual(2);
    }
  });

  it('a decent human player clears stage 1 reliably and wins clean 40–70% of runs', () => {
    const runs = runAll('human');
    const clearedS1 = runs.filter((r) => r.stageReached > 1 || r.outcome === 'victory').length;
    const cleanWins = runs.filter((r) => r.outcome === 'victory' && !r.suddenDeath).length;
    expect(clearedS1 / runs.length).toBeGreaterThanOrEqual(0.9);
    expect(cleanWins / runs.length).toBeGreaterThanOrEqual(0.4);
    expect(cleanWins / runs.length).toBeLessThanOrEqual(0.7);
    for (const r of runs) {
      expect(r.inputsPerMin, `seed ${r.seed}`).toBeGreaterThanOrEqual(30);
      expect(r.inputsPerMin, `seed ${r.seed}`).toBeLessThanOrEqual(80);
      expect(r.peakInputsPerBar).toBeLessThanOrEqual(MAX_INPUTS_PER_BAR);
    }
  });

  it('an ideal player wins 3★ in a 3½–4 minute run, and the finale still matters', () => {
    const runs = runAll('ideal');
    const bossAliveAtFinale = runs.filter((r) => (r.bossHpAtFinale ?? 0) > 0).length;
    expect(bossAliveAtFinale / runs.length).toBeGreaterThanOrEqual(0.8);
    for (const r of runs) {
      expect(r.outcome, `seed ${r.seed}`).toBe('victory');
      expect(r.stars).toBe(3);
      expect(r.suddenDeath).toBe(false);
      expect(r.runSeconds).toBeGreaterThanOrEqual(205);
      expect(r.runSeconds).toBeLessThanOrEqual(240);
      expect(r.peakInputsPerBar).toBeLessThanOrEqual(MAX_INPUTS_PER_BAR);
    }
  });
});
