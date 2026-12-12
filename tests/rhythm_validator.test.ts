import { describe, expect, it } from 'vitest';
import { validateSeededCampaign } from '../src/rhythm/validator';

describe('Rhythm Commander — tactical campaign validator', () => {
  it('validates generated 3-stage campaigns across seeds 1–200 and tiers 0–3 with zero issues', () => {
    for (let tier = 0; tier <= 3; tier++) {
      for (let seed = 1; seed <= 200; seed++) {
        const issues = validateSeededCampaign(seed, tier);
        expect(issues, `seed=${seed} tier=${tier}: ${JSON.stringify(issues)}`).toEqual([]);
      }
    }
  });
});
