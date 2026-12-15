/**
 * All 7 Automated Puzzle-Quality CI Gates from LEVEL_DESIGN_CRITERIA.md & BREACH_BOYZ_PUZZLE_DESIGN.md:
 * 1. Strict Determinism (bit-identical replay snapshots)
 * 2. 20/20 Idle-Loss (never wins or stalls)
 * 3. Zero Core Cheese + Monotonic Tier Scarcity/Quota/Depth Bounds + Zero Decoy Bloat
 * 4. Balanced 6-Glyph Campaign Coverage (>= 6/20 stages per glyph) & >= 3 strict 100%-glory stages
 * 5. Mandatory Premise / Remix Cross-Failure (S2->S16, S3->S18) & Contraption Ablation (S11, S12, S20)
 * 6. Zero Random-Spam Wins (0/5 seeds on S6-S20) & Bounded Short-Bypass Guard (1-2 glyphs on S5-S20)
 * 7. ±3-Frame ([-3, -1, 0, +1, +3]) Pure War-Glyph Tape Placement Tolerance on ALL 20 Towers
 */
import { describe, expect, it } from 'vitest';
import { createRng } from '../src/game/rng';
import { canPlaceGlyph, createStageState, placeGlyph, stepGame } from '../src/game/sim';
import { getStageById, STAGES } from '../src/game/stages';
import {
  GRID_COLS,
  GRID_ROWS,
  TOY_ORDER,
  type GlyphDir,
  type StageSpec,
  type ToyId,
} from '../src/game/types';
import { REPLAY_DT, replayGlyphTape } from './fixtures/stage_replay';
import { STAGE_SOLUTIONS } from './fixtures/stage_solutions';

const TIER_BOUNDS = {
  1: { minTypes: 1, maxTypes: 3, maxSlack: 2, minActs: 1, maxActs: 3, minQ: 60, maxQ: 75 },
  2: { minTypes: 2, maxTypes: 4, maxSlack: 2, minActs: 4, maxActs: 6, minQ: 80, maxQ: 85 },
  3: { minTypes: 3, maxTypes: 5, maxSlack: 1, minActs: 5, maxActs: 8, minQ: 85, maxQ: 95 },
  4: { minTypes: 2, maxTypes: 6, maxSlack: 1, minActs: 6, maxActs: 10, minQ: 90, maxQ: 100 },
} as const;

function runRandomSpam(spec: StageSpec, seed: number, maxGlyphs = 99): boolean {
  const rng = createRng(seed);
  const state = createStageState(spec, 'norm');
  const maxSteps = Math.ceil((spec.timeLimitSec + 1) / REPLAY_DT);
  let placed = 0;

  for (let step = 0; step < maxSteps && state.phase === 'playing'; step++) {
    stepGame(state, REPLAY_DT);
    if (placed < maxGlyphs && step % 35 === 10) {
      const avail = TOY_ORDER.filter((t) => state.toys[t] > 0);
      if (avail.length > 0) {
        const glyph = avail[Math.floor(rng.next() * avail.length)] as ToyId;
        for (let tries = 0; tries < 8; tries++) {
          const col = 1 + Math.floor(rng.next() * (GRID_COLS - 2));
          const row = 1 + Math.floor(rng.next() * (GRID_ROWS - 2));
          if (canPlaceGlyph(state, glyph, col, row).ok) {
            const dir: GlyphDir = rng.next() < 0.34 ? 0 : rng.next() < 0.5 ? -1 : 1;
            if (placeGlyph(state, glyph, col, row, dir)) {
              placed += 1;
              break;
            }
          }
        }
      }
    }
  }
  return state.phase === 'victory';
}

describe('BREACH BOYZ v2.1 — All 7 Puzzle-Quality CI Gates', () => {
  it('Gate 1: Strict Determinism — replaying S1 and S20 twice yields identical snapshots', () => {
    for (const id of [1, 20]) {
      const spec = getStageById(id);
      const tape = STAGE_SOLUTIONS[id] ?? [];
      const r1 = replayGlyphTape(spec, tape, 0, 'hold');
      const r2 = replayGlyphTape(spec, tape, 0, 'hold');
      expect(r1.state.phase).toBe('victory');
      expect(r2.state.phase).toBe('victory');
      expect(r1.state.orcsBreached).toBe(r2.state.orcsBreached);
      expect(r1.state.orcsLost).toBe(r2.state.orcsLost);
      expect(r1.state.simStep).toBe(r2.state.simStep);
      expect(r1.state.result).toEqual(r2.state.result);
    }
  });

  it('Gate 2: 20/20 Idle-Loss — idle player (NORM, zero glyphs) loses every single stage', () => {
    for (const spec of STAGES) {
      const r = replayGlyphTape(spec, [{ step: 1, toy: 'pod_rate', rate: 'norm' }], 0, 'hold');
      expect(r.state.phase, `stage ${spec.id} idle must defeat`).toBe('defeat');
    }
  });

  it('Gate 3 & 4: Tier Scarcity/Quota/Depth Bounds, Zero Decoy Bloat, >= 6/20 6-Glyph Coverage & >= 3 100%-Glory Stages', () => {
    const coverage: Record<ToyId, number> = {
      rokkit: 0,
      nob: 0,
      junk: 0,
      burna: 0,
      drill: 0,
      squig: 0,
    };
    let full100 = 0;

    for (const spec of STAGES) {
      const tape = STAGE_SOLUTIONS[spec.id];
      expect(tape, `stage ${spec.id} has recorded glyph tape`).toBeDefined();
      if (!tape) continue;

      const glyphActs = tape.filter((a) => 'glyph' in a);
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

      const budget = TOY_ORDER.reduce((sum, id) => sum + spec.toys[id], 0);
      const activeTypes = TOY_ORDER.filter((id) => spec.toys[id] > 0).length;
      const used = glyphActs.length;
      const slack = budget - used;
      const quotaPct = Math.round((100 * spec.breachQuota) / spec.totalOrcs);
      if (spec.breachQuota === spec.totalOrcs) full100 += 1;

      const b = TIER_BOUNDS[spec.tier];
      const maxTypes = spec.tier === 1 && spec.id < 5 ? 2 : b.maxTypes;
      expect(quotaPct, `S${spec.id} quota %`).toBeGreaterThanOrEqual(b.minQ);
      expect(quotaPct, `S${spec.id} quota %`).toBeLessThanOrEqual(b.maxQ);
      expect(activeTypes, `S${spec.id} active glyph types`).toBeGreaterThanOrEqual(b.minTypes);
      expect(activeTypes, `S${spec.id} active glyph types`).toBeLessThanOrEqual(maxTypes);
      expect(used, `S${spec.id} minimal non-pod glyphs`).toBeGreaterThanOrEqual(b.minActs);
      expect(used, `S${spec.id} minimal non-pod glyphs`).toBeLessThanOrEqual(b.maxActs);
      expect(slack, `S${spec.id} glyph slack`).toBeGreaterThanOrEqual(0);
      expect(slack, `S${spec.id} glyph slack`).toBeLessThanOrEqual(b.maxSlack);

      // Dense multi-room architecture on S5-S20 (>= 12 shapes)
      if (spec.id >= 5) {
        expect(
          spec.terrain.length,
          `S${spec.id} architectural block density`,
        ).toBeGreaterThanOrEqual(12);
      }

      // Zero decoy toolbar bloat
      for (const id of TOY_ORDER) {
        if (spec.toys[id] > 0) {
          expect(usedCounts[id], `S${spec.id} unused decoy glyph ${id}`).toBeGreaterThan(0);
        }
      }
    }

    for (const id of TOY_ORDER) {
      expect(coverage[id], `campaign coverage for ${id}`).toBeGreaterThanOrEqual(6);
    }
    expect(full100, 'at least 3 strict 100%-glory stages').toBeGreaterThanOrEqual(3);
  });

  it('Gate 5: Remix Cross-Failure (S2->S16, S3->S18) & Mandatory Contraption Ablation (S11, S12, S20)', () => {
    // Replaying S2's winning tape on its Mayhem remix S16 MUST fail!
    const s2OnS16 = replayGlyphTape(getStageById(16), STAGE_SOLUTIONS[2] ?? [], 0, 'hold');
    expect(s2OnS16.state.phase).toBe('defeat');

    // Replaying S3's winning tape on its 100% Mayhem remix S18 MUST fail!
    const s3OnS18 = replayGlyphTape(getStageById(18), STAGE_SOLUTIONS[3] ?? [], 0, 'hold');
    expect(s3OnS18.state.phase).toBe('defeat');

    // Contraption ablation: removing headline contraption breaks the winning solution!
    const s11NoKlona: StageSpec = {
      ...getStageById(11),
      contraptions: getStageById(11).contraptions.filter((c) => c.kind !== 'klona_vat'),
    };
    expect(replayGlyphTape(s11NoKlona, STAGE_SOLUTIONS[11] ?? [], 0, 'hold').state.phase).toBe(
      'defeat',
    );

    const s12NoPortals: StageSpec = {
      ...getStageById(12),
      contraptions: getStageById(12).contraptions.filter((c) => c.kind !== 'tellyporta'),
    };
    expect(replayGlyphTape(s12NoPortals, STAGE_SOLUTIONS[12] ?? [], 0, 'hold').state.phase).toBe(
      'defeat',
    );

    const s20NoStalactites: StageSpec = {
      ...getStageById(20),
      contraptions: getStageById(20).contraptions.filter((c) => c.kind !== 'stalactite'),
    };
    expect(
      replayGlyphTape(s20NoStalactites, STAGE_SOLUTIONS[20] ?? [], 0, 'hold').state.phase,
    ).toBe('defeat');
  });

  it('Gate 6: 0/5 Random-Spam Wins on S6-S20 & No 1-2 Glyph Bypass on S5-S20', () => {
    const seeds = [101, 202, 303, 404, 505];
    for (const spec of STAGES) {
      if (spec.id >= 6) {
        let wins = 0;
        for (const seed of seeds) {
          if (runRandomSpam(spec, seed + spec.id * 17)) wins += 1;
        }
        expect(wins, `S${spec.id} random spam must win 0/5`).toBe(0);
      }
      if (spec.id >= 5) {
        let shortWins = 0;
        for (const seed of [77, 88, 99]) {
          if (runRandomSpam(spec, seed + spec.id * 31, 2)) shortWins += 1;
        }
        expect(shortWins, `S${spec.id} 2-glyph short bypass must win 0/3`).toBe(0);
      }
    }
  });

  it('Gate 7: All 20 Towers pass ±3-Frame ([-3, -1, 0, +1, +3]) Pure War-Glyph Placement Tolerance', () => {
    const shifts = [-3, -1, 0, 1, 3];
    for (const spec of STAGES) {
      const tape = STAGE_SOLUTIONS[spec.id] ?? [];
      for (const sh of shifts) {
        const res = replayGlyphTape(spec, tape, sh, 'hold');
        expect(res.allApplied, `S${spec.id} shift ${sh} all placements applied`).toBe(true);
        expect(res.state.phase, `S${spec.id} shift ${sh} victory`).toBe('victory');
      }
    }
  });
});
