import { describe, expect, it } from 'vitest';
import { buyWarCampUpgrade, createDefaultMeta, getSalvageRatio } from '../src/rhythm/meta';
import {
  applySuggestedCalibration,
  cashOutAtLull,
  createRhythmRun,
  dragPlayfieldChain,
  getCurrentStage,
  hitStrikeButton,
  judgeOffsetMs,
  pickLullBoon,
  rerollCommanderDraft,
  selectCommander,
  setGuardButton,
  shiftWarbandLane,
  stepRhythmRun,
  tapPlayfield,
  triggerOverdrive,
} from '../src/rhythm/sim';
import type { MetaSaveState, RhythmRunState } from '../src/rhythm/types';

function playActiveStagePerfectly(run: RhythmRunState, meta: MetaSaveState): void {
  const stage = getCurrentStage(run);
  const startStageIndex = run.stageIndex;
  const maxSteps = 5000;
  for (let i = 0; i < maxSteps; i++) {
    if (run.phase !== 'playing' && run.phase !== 'sudden_death') {
      break;
    }
    if (run.stageIndex !== startStageIndex) break;

    stepRhythmRun(run, meta, 0.05);
    if (run.phase !== 'playing' && run.phase !== 'sudden_death') break;

    // Trigger Overdrive whenever Heat hits 100%
    if (run.heat >= 100) {
      triggerOverdrive(run);
    }

    // Handle active QTEs cleanly on cue
    for (const q of run.qtes) {
      if (q.resolved) continue;
      if (q.spec.kind === 'parry') {
        if (Math.abs(run.stageBeat - q.resolveBeat) <= 0.15) {
          setGuardButton(run, meta, true, 0);
          setGuardButton(run, meta, false, 0);
        }
      } else if (q.spec.kind === 'hold_counter') {
        if (
          !q.holding &&
          run.stageBeat >= q.resolveBeat - q.spec.durationBeats &&
          run.stageBeat < q.resolveBeat - 0.1
        ) {
          setGuardButton(run, meta, true, 0);
        } else if (q.holding && Math.abs(run.stageBeat - q.resolveBeat) <= 0.15) {
          setGuardButton(run, meta, false, 0);
        }
      } else if (q.spec.kind === 'chain') {
        if (run.stageBeat >= q.resolveBeat - 0.8 && run.stageBeat <= q.resolveBeat + 0.1) {
          for (const pt of q.spec.points) {
            dragPlayfieldChain(run, meta, pt.x, pt.y, 0);
          }
        }
      } else if (q.spec.kind === 'lane_shuffle') {
        if (Math.abs(run.stageBeat - q.resolveBeat) <= 0.15 && q.spec.safeLane) {
          shiftWarbandLane(run, meta, q.spec.safeLane, 0);
        }
      } else if (
        q.spec.kind === 'snipe' ||
        q.spec.kind === 'stealth_silence' ||
        q.spec.kind === 'finale_step'
      ) {
        if (Math.abs(run.stageBeat - q.resolveBeat) <= 0.15) {
          const pt = q.spec.points[0] ?? { x: 0.5, y: 0.3 };
          tapPlayfield(run, meta, pt.x, pt.y, 0);
        }
      }
    }

    // Hit basic STRIKE on every integer beat outside stealth silence
    const beatFloor = Math.floor(run.stageBeat);
    if (
      beatFloor > run.lastJudgedBeat &&
      Math.abs(run.stageBeat - beatFloor) <= 0.12 &&
      !run.guardHeld
    ) {
      const inStealthQuiet = run.qtes.some(
        (q) =>
          !q.resolved &&
          q.spec.kind === 'stealth_silence' &&
          run.stageBeat >= q.resolveBeat - q.spec.durationBeats - 0.2 &&
          run.stageBeat <= q.resolveBeat - 0.35,
      );
      const isParryBeat = run.qtes.some(
        (q) =>
          !q.resolved && q.spec.kind === 'parry' && Math.abs(q.resolveBeat - beatFloor) <= 0.25,
      );
      if (!inStealthQuiet && !isParryBeat) {
        hitStrikeButton(run, meta, 0);
      }
    }

    if (run.stageBeat > stage.totalBeats + 20) break;
  }
}

describe('Space Orc Rhythm Commander — Core Loop Simulation', () => {
  it('rolls 3 Commanders, supports rerolling, and applies Trait stats on draft pick', () => {
    const meta = createDefaultMeta();
    const run = createRhythmRun(meta, 42);
    expect(run.phase).toBe('commander_draft');
    expect(run.commanderChoices).toHaveLength(3);
    expect(run.rerollsLeft).toBe(1);

    const firstSeed = run.commanderChoices[0]?.seed;
    expect(rerollCommanderDraft(run, meta)).toBe(true);
    expect(run.rerollsLeft).toBe(0);
    expect(run.commanderChoices[0]?.seed).not.toBe(firstSeed);

    expect(selectCommander(run, meta, 0)).toBe(true);
    expect(run.phase).toBe('playing');
    expect(run.commander).not.toBeNull();
    expect(run.maxMorale).toBe(100 + (run.commander?.trait.moraleMaxBonus ?? 0));
  });

  it('wipes idle player via Warband Morale drain and banks salvage War-Scrap (proves no passive clear!)', () => {
    const meta = createDefaultMeta();
    const run = createRhythmRun(meta, 77);
    selectCommander(run, meta, 0);

    // Step forward with zero player input until Stage 1 wipes the idle warband
    for (let i = 0; i < 1200 && run.phase === 'playing'; i++) {
      stepRhythmRun(run, meta, 0.05);
    }

    expect(run.phase).toBe('defeat');
    expect(run.morale).toBe(0);
    expect(run.misses).toBeGreaterThan(8);
    expect(run.bankedPayout).toBeGreaterThan(0);
    expect(meta.warScrap).toBe(run.bankedPayout);
    expect(getSalvageRatio(meta)).toBeCloseTo(0.25, 2);
  });

  it('clears full 3-stage campaign (Stage 1 -> Lull #1 -> Stage 2 -> Lull #2 -> Stage 3 Boss + Finale -> Victory & Meta Unlocks)', () => {
    const meta = createDefaultMeta();
    const run = createRhythmRun(meta, 12345);
    selectCommander(run, meta, 0);

    // Stage 1 -> Lull #1
    playActiveStagePerfectly(run, meta);
    expect(run.phase).toBe('lull');
    expect(run.lullOffer.length).toBeGreaterThanOrEqual(2);
    expect(pickLullBoon(run, 0)).toBe(true);
    expect(run.stageIndex).toBe(1);
    expect(run.boons).toHaveLength(1);

    // Stage 2 (includes Stealth Silence Orc Cell rescue!) -> Lull #2
    playActiveStagePerfectly(run, meta);
    expect(run.phase).toBe('lull');
    expect(run.rescuedCells).toBeGreaterThanOrEqual(1);
    expect(pickLullBoon(run, 0)).toBe(true);
    expect(run.stageIndex).toBe(2);
    expect(run.boons).toHaveLength(2);

    // Stage 3 Rival God Boss + Big Finale -> Campaign Victory!
    playActiveStagePerfectly(run, meta);
    expect(run.phase).toBe('victory');
    expect(run.starsEarned).toBeGreaterThanOrEqual(2);
    expect(run.bankedPayout).toBeGreaterThan(200);
    expect(meta.warScrap).toBe(run.bankedPayout);
    expect(meta.highestDifficultyTier).toBe(1);

    // Spend banked War-Scrap in War-Camp to unlock Voltgrip Commander & Ambush Footwork Boon
    expect(buyWarCampUpgrade(meta, 'unlock_scrap_mek')).toBe(true);
    expect(meta.unlockedCommanders).toContain('scrap_mek');
    expect(buyWarCampUpgrade(meta, 'unlock_shuffle_blitz')).toBe(true);
    expect(meta.unlockedBoons).toContain('shuffle_blitz');
  });

  it('supports Early Cash-Out at Lull #1 banking 100% of current pot safely', () => {
    const meta = createDefaultMeta();
    const run = createRhythmRun(meta, 555);
    selectCommander(run, meta, 0);
    playActiveStagePerfectly(run, meta);

    expect(run.phase).toBe('lull');
    const potBefore = run.scrapPot;
    expect(potBefore).toBeGreaterThan(50);
    expect(cashOutAtLull(run, meta)).toBe(true);
    expect(run.phase).toBe('victory');
    expect(run.starsEarned).toBe(1);
    expect(meta.warScrap).toBe(run.bankedPayout);
    // Early cash-out does NOT unlock next Difficulty Tier (requires Stage 3 Boss win)
    expect(meta.highestDifficultyTier).toBe(0);
  });

  it('supports Assist Mode wider Perfect window & Auto-Recalibration offset detection', () => {
    const meta = createDefaultMeta();
    const run = createRhythmRun(meta, 909);
    selectCommander(run, meta, 0);

    // 95ms error is GOOD in standard mode, PERFECT in Assist mode
    expect(judgeOffsetMs(run, 95, false)).toBe('good');
    run.assistMode = true;
    expect(judgeOffsetMs(run, 95, false)).toBe('perfect');

    // Feed 14 consistently late (+45ms) strike samples -> triggers auto-recalibration suggestion
    for (let b = 0; b < 14; b++) {
      run.stageBeat = b + 0.05;
      hitStrikeButton(run, meta, 45);
    }
    expect(run.suggestedOffsetDeltaMs).toBe(45);
    const updated = applySuggestedCalibration(run, meta);
    expect(updated).toBe(45);
    expect(meta.calibrationMs).toBe(45);
    expect(run.suggestedOffsetDeltaMs).toBeNull();
  });

  it('rewards GUARD parry on incoming enemy shots, penalizes STRIKE trade-ins, and blocks GUARD hold-stalling', () => {
    // 1. Tapping GUARD on a parry beat deflects cleanly
    const meta1 = createDefaultMeta();
    const run1 = createRhythmRun(meta1, 101);
    selectCommander(run1, meta1, 0);
    const firstParry1 = run1.qtes.find((q) => q.spec.kind === 'parry');
    expect(firstParry1).toBeDefined();
    if (!firstParry1) return;

    run1.stageBeat = firstParry1.resolveBeat;
    const bossBefore = run1.bossHp;
    run1.morale = 80;
    const parryJudge = setGuardButton(run1, meta1, true, 0);
    setGuardButton(run1, meta1, false, 0);
    expect(parryJudge).toBe('perfect');
    expect(firstParry1.resolved).toBe(true);
    expect(firstParry1.result).toBe('perfect');
    expect(run1.bossHp).toBeLessThan(bossBefore);
    expect(run1.morale).toBeGreaterThan(80);

    // 2. Tapping STRIKE on a parry beat trades hits and costs Morale
    const meta2 = createDefaultMeta();
    const run2 = createRhythmRun(meta2, 101);
    selectCommander(run2, meta2, 0);
    const firstParry2 = run2.qtes.find((q) => q.spec.kind === 'parry');
    expect(firstParry2).toBeDefined();
    if (!firstParry2) return;

    run2.stageBeat = firstParry2.resolveBeat;
    const moraleBefore = run2.morale;
    const strikeJudge = hitStrikeButton(run2, meta2, 0);
    expect(strikeJudge).toBe('miss');
    expect(firstParry2.resolved).toBe(true);
    expect(firstParry2.result).toBe('miss');
    expect(run2.morale).toBeLessThan(moraleBefore);

    // 3. Holding GUARD indefinitely outside a hold_counter still drains Morale and wipes!
    const meta3 = createDefaultMeta();
    const run3 = createRhythmRun(meta3, 101);
    selectCommander(run3, meta3, 0);
    setGuardButton(run3, meta3, true, 0);
    for (let i = 0; i < 1200 && run3.phase === 'playing'; i++) {
      stepRhythmRun(run3, meta3, 0.05);
    }
    expect(run3.phase).toBe('defeat');
    expect(run3.morale).toBe(0);
  });
});
