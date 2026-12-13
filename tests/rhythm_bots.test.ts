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

  it('proves the CHOICE GAP (>= 60 pts) with isolated call-out answers and satisfies R1 pacing/mix targets', () => {
    const tacRuns = SEEDS.map((seed) => simulateBotRun(seed, 'tactician'));
    const rndRuns = SEEDS.map((seed) => simulateBotRun(seed, 'random_commander'));

    const tacticianRate = tacRuns.filter((r) => r.phase === 'victory').length / SEEDS.length;
    const randomRate = rndRuns.filter((r) => r.phase === 'victory').length / SEEDS.length;
    expect(tacticianRate).toBeGreaterThanOrEqual(0.95);
    expect(randomRate).toBeLessThanOrEqual(0.2);
    expect(tacticianRate - randomRate).toBeGreaterThanOrEqual(0.6);

    // R1 acceptance: >= 90% finish Stage 3 before song ends (no Sudden Death), 3-4 min, 2-3★
    const noSdRate =
      tacRuns.filter((r) => r.phase === 'victory' && !r.suddenDeath).length / SEEDS.length;
    const avgDur = tacRuns.reduce((s, r) => s + r.durationSec, 0) / SEEDS.length;
    const avgStars = tacRuns.reduce((s, r) => s + r.stars, 0) / SEEDS.length;
    expect(noSdRate).toBeGreaterThanOrEqual(0.9);
    expect(avgDur).toBeGreaterThanOrEqual(160);
    expect(avgDur).toBeLessThanOrEqual(245);
    expect(avgStars).toBeGreaterThanOrEqual(2.0);

    // R1 acceptance: no single command > 45%, War God's Call <= 10%
    const totalCmds = tacRuns.reduce((s, r) => s + r.totalCommands, 0);
    const counts: Record<string, number> = {};
    for (const r of tacRuns) {
      for (const [k, v] of Object.entries(r.commandCounts)) {
        counts[k] = (counts[k] ?? 0) + v;
      }
    }
    for (const share of Object.values(counts).map((v) => v / Math.max(1, totalCmds))) {
      expect(share).toBeLessThanOrEqual(0.45);
    }
    expect((counts['war_call'] ?? 0) / Math.max(1, totalCmds)).toBeLessThanOrEqual(0.1);
  });

  it('a realistic human (40ms spread, 85% tactical, 5% fumble) wins 50–80% of runs', () => {
    const humanRate = winRate('human');
    expect(humanRate).toBeGreaterThanOrEqual(0.5);
    expect(humanRate).toBeLessThanOrEqual(0.8);
  });

  it('R3: squad composition changes the tactician command mix (all-Lootas Volleys & Retreats more than all-Shields)', () => {
    let lootaVolleyRetreat = 0;
    let lootaTotal = 0;
    let shieldVolleyRetreat = 0;
    let shieldTotal = 0;
    for (const seed of SEEDS.slice(0, 15)) {
      const l = simulateBotRun(seed, 'tactician', {
        squadOverride: ['lootas', 'lootas', 'lootas'],
      });
      lootaVolleyRetreat += l.commandCounts.volley + l.commandCounts.retreat;
      lootaTotal += l.totalCommands;

      const s = simulateBotRun(seed, 'tactician', {
        squadOverride: ['shield_boyz', 'shield_boyz', 'shield_boyz'],
      });
      shieldVolleyRetreat += s.commandCounts.volley + s.commandCounts.retreat;
      shieldTotal += s.totalCommands;
    }
    const lootaShare = lootaVolleyRetreat / Math.max(1, lootaTotal);
    const shieldShare = shieldVolleyRetreat / Math.max(1, shieldTotal);
    expect(lootaShare).toBeGreaterThan(shieldShare + 0.12);
  });

  it('R4: tactician uses Charge >= 10%, Defend >= 10%, Miracle <= 10%, and wins without Miracle', () => {
    const tacRuns = SEEDS.slice(0, 30).map((seed) => simulateBotRun(seed, 'tactician'));
    const totalCmds = tacRuns.reduce((s, r) => s + r.totalCommands, 0);
    const chargeCount = tacRuns.reduce((s, r) => s + r.commandCounts.charge, 0);
    const defendCount = tacRuns.reduce((s, r) => s + r.commandCounts.defend, 0);
    const miracleCount = tacRuns.reduce((s, r) => s + r.commandCounts.war_call, 0);

    expect(chargeCount / Math.max(1, totalCmds)).toBeGreaterThanOrEqual(0.1);
    expect(defendCount / Math.max(1, totalCmds)).toBeGreaterThanOrEqual(0.1);
    expect(miracleCount / Math.max(1, totalCmds)).toBeLessThanOrEqual(0.1);

    const noMiracleWins = SEEDS.slice(0, 30).filter(
      (seed) => simulateBotRun(seed, 'tactician', { disableMiracle: true }).phase === 'victory',
    ).length;
    expect(noMiracleWins / 30).toBeGreaterThanOrEqual(0.9);
  });

  it('R5: tactician answers Champion boss attacks >= 95% accurately with 0 telegraph conflicts; ignore_telegraphs loses >= 80%', () => {
    const tacRuns = SEEDS.map((seed) => simulateBotRun(seed, 'tactician'));
    const bossTot = tacRuns.reduce((s, r) => s + r.bossAttacksTotal, 0);
    const bossOk = tacRuns.reduce((s, r) => s + r.bossAttacksCorrect, 0);
    const conflicts = tacRuns.reduce((s, r) => s + r.telegraphConflicts, 0);
    expect(bossTot).toBeGreaterThan(0);
    expect(bossOk / bossTot).toBeGreaterThanOrEqual(0.95);
    expect(conflicts).toBe(0);

    // Direct Stage 3 Champion fight: ignore_telegraphs loses >= 80% of seeds!
    const ignBossLosses = SEEDS.filter(
      (seed) =>
        simulateBotRun(seed, 'ignore_telegraphs', { startStageIndex: 2 }).phase === 'defeat',
    ).length;
    expect(ignBossLosses / SEEDS.length).toBeGreaterThanOrEqual(0.8);
  });

  it('R6: squad choice shifts fixed-skill win rate >= 20 pts; Tier-0 capped gear raises human win rate <= 15 pts', () => {
    const balancedWins =
      SEEDS.filter(
        (seed) =>
          simulateBotRun(seed, 'human', { squadOverride: ['shield_boyz', 'boyz', 'lootas'] })
            .phase === 'victory',
      ).length / SEEDS.length;
    const spearOnlyWins =
      SEEDS.filter(
        (seed) =>
          simulateBotRun(seed, 'human', { squadOverride: ['boyz', 'boyz', 'boyz'] }).phase ===
          'victory',
      ).length / SEEDS.length;
    // Squads genuinely matter (>= 20 percentage points difference on same seeds)
    expect(balancedWins - spearOnlyWins).toBeGreaterThanOrEqual(0.2);

    // Timing stays king: Tier-0 capped gear adds at most 15 percentage points to human bot!
    const noGearWins =
      SEEDS.filter(
        (seed) => simulateBotRun(seed, 'human', { gearRankOverride: 0 }).phase === 'victory',
      ).length / SEEDS.length;
    const cappedGearWins =
      SEEDS.filter(
        (seed) => simulateBotRun(seed, 'human', { gearRankOverride: 1 }).phase === 'victory',
      ).length / SEEDS.length;
    const overCapGearWins =
      SEEDS.filter(
        (seed) => simulateBotRun(seed, 'human', { gearRankOverride: 2 }).phase === 'victory',
      ).length / SEEDS.length;

    expect(cappedGearWins - noGearWins).toBeLessThanOrEqual(0.15);
    expect(overCapGearWins).toBe(cappedGearWins);
  });
});
