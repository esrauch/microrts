import { describe, expect, it } from 'vitest';
import {
  ALL_CHART_PHRASES,
  MUSIC_PHRASES,
  STAGE1_PHRASES,
  STAGE2_PHRASES,
  STAGE3_BOSS_PHRASES,
  STAGE3_FINALE_PHRASES,
  stitchCampaignStages,
} from '../src/rhythm/content';
import type { ChartPhraseSpec, StitchedStage } from '../src/rhythm/types';
import {
  validateChartPhrase,
  validateMusicPhrase,
  validateStitchedStage,
} from '../src/rhythm/validator';

describe('Rhythm Commander — chart validator', () => {
  it('every authored phrase and music phrase is valid', () => {
    for (const phrase of ALL_CHART_PHRASES) {
      expect(validateChartPhrase(phrase), phrase.id).toEqual([]);
    }
    for (const music of Object.values(MUSIC_PHRASES)) {
      expect(music.bars).toBe(4);
      expect(validateMusicPhrase(music), music.id).toEqual([]);
    }
  });

  it('has enough phrases per stage for varied runs', () => {
    expect(STAGE1_PHRASES.length).toBeGreaterThanOrEqual(8);
    expect(STAGE2_PHRASES.length).toBeGreaterThanOrEqual(8);
    expect(STAGE3_BOSS_PHRASES.length).toBeGreaterThanOrEqual(8);
    expect(STAGE3_FINALE_PHRASES.length).toBeGreaterThanOrEqual(2);
  });

  it('stitched campaigns pass the one-thumb contract for seeds 1–500 on every tier', () => {
    for (let tier = 0; tier <= 4; tier++) {
      for (let seed = 1; seed <= 500; seed++) {
        for (const stage of stitchCampaignStages(seed, tier)) {
          const issues = validateStitchedStage(stage, tier);
          if (issues.length > 0) {
            expect(issues, `seed ${seed} tier ${tier} ${stage.title}`).toEqual([]);
          }
        }
      }
    }
  });

  it('stitches ~60/75/75s stages that open on an intro, never repeat, and end on the finale', () => {
    const secs = (s: StitchedStage): number => (s.totalBeats * 60) / s.bpm;
    for (let seed = 1; seed <= 40; seed++) {
      const [s1, s2, s3] = stitchCampaignStages(seed, 0);
      expect(secs(s1)).toBeGreaterThan(55);
      expect(secs(s1)).toBeLessThan(65);
      expect(secs(s2)).toBeGreaterThan(70);
      expect(secs(s2)).toBeLessThan(82);
      expect(secs(s3)).toBeGreaterThan(70);
      expect(secs(s3)).toBeLessThan(82);
      for (const stage of [s1, s2, s3]) {
        const ids = stage.phrases.map((p) => p.phrase.id);
        expect(new Set(ids).size, `seed ${seed}`).toBe(ids.length);
        expect(stage.phrases[0]?.phrase.role).toBe('intro');
      }
      expect(s3.phrases[s3.phrases.length - 1]?.phrase.role).toBe('finale');
    }
  });

  it('catches short telegraphs, overlapping calls, and thumb travel that one thumb cannot make', () => {
    const bad: ChartPhraseSpec = {
      id: 'bad_test',
      stage: 1,
      name: 'Broken',
      role: 'build',
      difficulty: 1,
      bars: 4,
      musicId: 'march_a',
      encounterKind: 'march',
      calls: [
        {
          telegraphOffset: 6,
          beatOffset: 7, // only 1 beat lead
          durationBeats: 1,
          kind: 'snipe',
          label: 'TOO FAST',
          points: [{ x: 0.2, y: 0.3 }],
        },
        {
          telegraphOffset: 4,
          beatOffset: 8, // overlaps the previous call
          durationBeats: 1,
          kind: 'snipe',
          label: 'OVERLAP',
          points: [{ x: 0.85, y: 0.65 }],
        },
      ],
    };
    const messages = validateChartPhrase(bad)
      .map((i) => i.message)
      .join('\n');
    expect(messages).toMatch(/telegraphed only 1 beats/);
    expect(messages).toMatch(/Overlapping calls/);

    const stage = stitchCampaignStages(3, 0)[0];
    const jammed: StitchedStage = {
      ...stage,
      bpm: 400,
      marchBeats: [
        ...stage.marchBeats,
        ...stage.phrases.flatMap((p) => p.phrase.calls.map((c) => p.startBeat + c.beatOffset)),
      ],
    };
    const travel = validateStitchedStage(jammed)
      .map((i) => i.message)
      .join('\n');
    expect(travel).toMatch(/rest window/);
    expect(travel).toMatch(/too fast/);
  });
});
