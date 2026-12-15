/**
 * Reproducible stage-metrics & LEVEL_DESIGN_CRITERIA.md auditor for BREACH BOYZ (v2.1).
 * Run with: timeout --kill-after=5s 30s npx tsx scripts/stage_metrics.ts
 */
import { STAGES } from '../src/game/stages';
import { TOY_ORDER, type ToyId } from '../src/game/types';
import { replayGlyphTape } from '../tests/fixtures/stage_replay';
import { STAGE_SOLUTIONS } from '../tests/fixtures/stage_solutions';

const TIER_BOUNDS = {
  1: { minTypes: 1, maxTypes: 3, maxSlack: 2, minActs: 1, maxActs: 3, minQ: 60, maxQ: 75 },
  2: { minTypes: 2, maxTypes: 4, maxSlack: 2, minActs: 4, maxActs: 6, minQ: 80, maxQ: 85 },
  3: { minTypes: 3, maxTypes: 5, maxSlack: 1, minActs: 5, maxActs: 8, minQ: 85, maxQ: 95 },
  4: { minTypes: 2, maxTypes: 6, maxSlack: 1, minActs: 6, maxActs: 10, minQ: 90, maxQ: 100 },
} as const;

const coverage: Record<ToyId, number> = {
  rokkit: 0,
  nob: 0,
  junk: 0,
  burna: 0,
  drill: 0,
  squig: 0,
};

const issues: string[] = [];
let full100Count = 0;

console.log('Stage | T | Quota      | Types | Budget | Used | Slack | Shapes | ±3f  | Glyphs Used');
console.log('-'.repeat(94));

for (const s of STAGES) {
  const tape = STAGE_SOLUTIONS[s.id] ?? [];
  const glyphActs = tape.filter((a): a is Exclude<typeof a, { toy: 'pod_rate' }> => !('toy' in a));
  const usedCounts: Record<ToyId, number> = {
    rokkit: 0,
    nob: 0,
    junk: 0,
    burna: 0,
    drill: 0,
    squig: 0,
  };
  for (const a of glyphActs) usedCounts[a.glyph] += 1;
  for (const id of TOY_ORDER) {
    if (usedCounts[id] > 0) coverage[id] += 1;
  }

  const budget = TOY_ORDER.reduce((sum, id) => sum + s.toys[id], 0);
  const activeTypes = TOY_ORDER.filter((id) => s.toys[id] > 0).length;
  const used = glyphActs.length;
  const slack = budget - used;
  const quotaPct = Math.round((100 * s.breachQuota) / s.totalOrcs);
  if (s.breachQuota === s.totalOrcs) full100Count += 1;

  const shiftsOk = [-3, -1, 0, 1, 3].every((sh) => {
    const r = replayGlyphTape(s, tape, sh, 'hold');
    return r.state.phase === 'victory' && r.allApplied;
  });

  const b = TIER_BOUNDS[s.tier];
  const maxTypesAllowed = s.tier === 1 && s.id < 5 ? 2 : b.maxTypes;
  if (quotaPct < b.minQ || quotaPct > b.maxQ) {
    issues.push(`S${s.id}: quota ${quotaPct}% outside T${s.tier} [${b.minQ}..${b.maxQ}%]`);
  }
  if (activeTypes < b.minTypes || activeTypes > maxTypesAllowed) {
    issues.push(
      `S${s.id}: activeTypes=${activeTypes} outside T${s.tier} [${b.minTypes}..${maxTypesAllowed}]`,
    );
  }
  if (slack < 0 || slack > b.maxSlack) {
    issues.push(
      `S${s.id}: slack=${slack} (budget ${budget} vs used ${used}) exceeds T${s.tier} max +${b.maxSlack}`,
    );
  }
  if (used < b.minActs || used > b.maxActs) {
    issues.push(`S${s.id}: used=${used} outside T${s.tier} [${b.minActs}..${b.maxActs}]`);
  }
  // Decoy toolbar bloat check: every non-zero glyph type should be used in the recorded solution!
  for (const id of TOY_ORDER) {
    if (s.toys[id] > 0 && usedCounts[id] === 0) {
      issues.push(`S${s.id}: decoy unused glyph '${id}' (budget=${s.toys[id]}, used=0)`);
    }
  }
  if (!shiftsOk) issues.push(`S${s.id}: failed ±3f tolerance`);

  const usedStr = TOY_ORDER.filter((id) => usedCounts[id] > 0)
    .map((id) => `${id}×${usedCounts[id]}`)
    .join(',');
  console.log(
    `S${String(s.id).padStart(2, '0')}   | ${s.tier} | ${String(s.breachQuota).padStart(2)}/${String(s.totalOrcs).padEnd(2)} (${String(quotaPct).padStart(3)}%) |   ${activeTypes}   |   ${String(budget).padStart(2)}   |  ${String(used).padStart(2)}  |  +${String(slack).padEnd(2)}  |   ${String(s.terrain.length).padStart(2)}   | ${shiftsOk ? 'PASS' : 'FAIL'} | ${usedStr}`,
  );
}

console.log('\n6-Glyph Campaign Coverage (target >= 6/20 each):');
for (const id of TOY_ORDER) {
  console.log(`  ${id.padEnd(7)}: ${coverage[id]}/20 ${coverage[id] >= 6 ? 'PASS' : 'FAIL'}`);
  if (coverage[id] < 6) issues.push(`Coverage: ${id} only used in ${coverage[id]}/20 stages (< 6)`);
}
console.log(`100%-Glory stages: ${full100Count} (target >= 3)`);
if (full100Count < 3) issues.push(`100%-Glory stages=${full100Count} (< 3)`);

if (issues.length > 0) {
  console.log(`\nCRITERIA GAPS (${issues.length}):`);
  for (const msg of issues) console.log(`  - ${msg}`);
  process.exitCode = 1;
} else {
  console.log('\nALL LEVEL_DESIGN_CRITERIA METRICS PASS 100%!');
}
