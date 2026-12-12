import { describe, expect, it } from 'vitest';
import { ALL_CHART_PHRASES, MUSIC_PHRASES, stitchCampaignStages } from '../src/rhythm/content';
import { validateChartPhrase, validateStitchedStage } from '../src/rhythm/validator';

describe('Space Orc Rhythm Commander — Automated Chart Validator', () => {
  it('validates every authored chart phrase obeys telegraph lead, non-overlap, thumb speed & 4/4 meter', () => {
    for (const phrase of ALL_CHART_PHRASES) {
      const bpm = phrase.stage === 1 ? 100 : phrase.stage === 2 ? 112 : 124;
      const issues = validateChartPhrase(phrase, bpm);
      expect(issues, `Phrase ${phrase.id} issues: ${JSON.stringify(issues)}`).toEqual([]);
      expect(MUSIC_PHRASES[phrase.musicId]).toBeDefined();
    }
  });

  it('validates 10 seeded stitched 3-stage campaigns across Difficulty Tiers 0–3', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const tier = seed % 4;
      const stages = stitchCampaignStages(seed * 977, tier);
      expect(stages).toHaveLength(3);
      expect(stages[0].bpm).toBeLessThan(stages[1].bpm);
      expect(stages[1].bpm).toBeLessThan(stages[2].bpm);
      for (const stage of stages) {
        const issues = validateStitchedStage(stage);
        expect(
          issues,
          `Seed ${seed} Tier ${tier} ${stage.title} issues: ${JSON.stringify(issues)}`,
        ).toEqual([]);
      }
    }
  });

  it('catches bad charts with short telegraph lead or overlapping QTE calls', () => {
    const badIssues = validateChartPhrase(
      {
        id: 'bad_test',
        stage: 1,
        name: 'Broken',
        bars: 4,
        musicId: 'march_straight',
        encounterKind: 'march',
        calls: [
          {
            telegraphOffset: 6,
            beatOffset: 7, // only 1 beat lead!
            durationBeats: 1,
            kind: 'snipe',
            label: 'TOO FAST',
            points: [{ x: 0.2, y: 0.3 }],
          },
          {
            telegraphOffset: 4,
            beatOffset: 8, // overlaps within 1 beat + huge thumb jump!
            durationBeats: 2,
            kind: 'snipe',
            label: 'OVERLAP',
            points: [{ x: 0.85, y: 0.65 }],
          },
        ],
      },
      120,
    );
    expect(badIssues.length).toBeGreaterThanOrEqual(2);
  });
});
