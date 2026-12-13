import { describe, expect, it } from 'vitest';
import { validateSeededCampaign } from '../src/rhythm/validator';

describe('Rhythm Commander — song & note-highway validator', () => {
  it('validates all 3 multi-section songs and charts across seeds 1–200 and tiers 0–3', () => {
    for (let tier = 0; tier <= 3; tier++) {
      for (let seed = 1; seed <= 200; seed++) {
        const issues = validateSeededCampaign(seed, tier);
        expect(issues, `seed=${seed} tier=${tier}: ${JSON.stringify(issues)}`).toEqual([]);
      }
    }
  });
});
