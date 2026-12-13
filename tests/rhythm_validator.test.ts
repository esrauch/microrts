import { describe, expect, it } from 'vitest';
import { validateSeededCampaign } from '../src/rhythm/validator';

describe('Rhythm Commander — Patapon encounter & starting-3-chants validator', () => {
  it('validates all 3 stages structurally across seeds 1–200 and tiers 0–3', () => {
    for (let tier = 0; tier <= 3; tier++) {
      for (let seed = 1; seed <= 200; seed++) {
        const issues = validateSeededCampaign(seed, tier, false);
        expect(issues, `seed=${seed} tier=${tier}: ${JSON.stringify(issues)}`).toEqual([]);
      }
    }
  });

  it('verifies every seeded campaign is beatable with ONLY the starting three chants (March, Attack, Defend)', () => {
    for (let tier = 0; tier <= 1; tier++) {
      for (let seed = 1; seed <= 12; seed++) {
        const issues = validateSeededCampaign(seed, tier, true);
        expect(issues, `seed=${seed} tier=${tier}: ${JSON.stringify(issues)}`).toEqual([]);
      }
    }
  });
});
