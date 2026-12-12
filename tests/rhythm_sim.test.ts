import { describe, expect, it } from 'vitest';
import { runBot } from '../src/rhythm/bots';
import { WAR_GOD_BOONS } from '../src/rhythm/content';
import { buyWarCampUpgrade, createDefaultMeta, getSalvageRatio } from '../src/rhythm/meta';
import {
  applySuggestedCalibration,
  boonLevel,
  cashOutAtLull,
  createRhythmRun,
  dragPlayfieldChain,
  getChainNodeBeat,
  getCurrentStage,
  getOverdriveThreshold,
  grantBoon,
  hitStrikeButton,
  isMarchResting,
  judgeOffsetMs,
  pickLullBoon,
  rerollCommanderDraft,
  selectCommander,
  setAssistMode,
  setGuardButton,
  shiftWarbandLane,
  stepRhythmRun,
  tapPlayfield,
} from '../src/rhythm/sim';
import type { ActiveQteState, MetaSaveState, QteKind, RhythmRunState } from '../src/rhythm/types';

function startRun(seed: number): { meta: MetaSaveState; run: RhythmRunState } {
  const meta = createDefaultMeta();
  const run = createRhythmRun(meta, seed);
  selectCommander(run, meta, 0);
  return { meta, run };
}

function firstQte(run: RhythmRunState, kind: QteKind): ActiveQteState {
  const q = run.qtes.find((x) => x.spec.kind === kind);
  if (!q) throw new Error(`No ${kind} call in stage`);
  return q;
}

/** Stage beat that is `ms` milliseconds after `beat` at the run's BPM. */
function beatPlusMs(run: RhythmRunState, beat: number, ms: number): number {
  return beat + (ms / 1000) * (run.bpm / 60);
}

function boon(id: string) {
  const b = WAR_GOD_BOONS.find((x) => x.id === id);
  if (!b) throw new Error(`No boon ${id}`);
  return b;
}

/** Find a seed whose stage 1 contains a call of `kind`. */
function startRunWith(kind: QteKind): { meta: MetaSaveState; run: RhythmRunState } {
  for (let seed = 1; seed < 200; seed++) {
    const r = startRun(seed);
    if (r.run.qtes.some((q) => q.spec.kind === kind)) return r;
  }
  throw new Error(`No seed with a stage-1 ${kind}`);
}

describe('Rhythm Commander — core loop', () => {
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
    expect(run.maxMorale).toBe(100 + (run.commander?.trait.moraleMaxBonus ?? 0));
  });

  it('wipes an idle player via Warband Morale and banks salvage War-Scrap', () => {
    const { meta, run } = startRun(77);
    for (let i = 0; i < 1200 && run.phase === 'playing'; i++) {
      stepRhythmRun(run, meta, 0.05);
    }
    expect(run.phase).toBe('defeat');
    expect(run.morale).toBe(0);
    expect(run.moraleLog.marchMisses).toBeGreaterThan(3);
    expect(Object.keys(run.moraleLog.callFails).length).toBeGreaterThan(0);
    expect(run.bankedPayout).toBeGreaterThan(0);
    expect(meta.warScrap).toBe(run.bankedPayout);
    expect(getSalvageRatio(meta)).toBeCloseTo(0.25, 2);
  });

  it('clears the full campaign with lull boons and stage micro-boons, and unlocks the next tier', () => {
    const meta = createDefaultMeta();
    const lulls: { offer: number; micro: number }[] = [];
    const report = runBot('ideal', 12345, {
      meta,
      onLull: (run) => lulls.push({ offer: run.lullOffer.length, micro: run.microBoons.length }),
    });
    expect(report.outcome).toBe('victory');
    expect(report.stars).toBe(3);
    expect(lulls).toEqual([
      { offer: 3, micro: 1 },
      { offer: 3, micro: 2 },
    ]);
    expect(report.boons.length).toBeGreaterThanOrEqual(1);
    expect(meta.highestDifficultyTier).toBe(1);
    expect(meta.warScrap).toBeGreaterThan(200);

    expect(buyWarCampUpgrade(meta, 'unlock_shuffle_blitz')).toBe(true);
    expect(meta.unlockedBoons).toContain('shuffle_blitz');
  });

  it('supports Early Cash-Out at Lull #1 banking the whole pot', () => {
    const meta = createDefaultMeta();
    let pot = 0;
    let banked = 0;
    let scrapMul = 1;
    const report = runBot('ideal', 555, {
      meta,
      onLull: (run, m) => {
        pot = run.scrapPot;
        scrapMul = run.commander?.trait.scrapMul ?? 1;
        expect(cashOutAtLull(run, m)).toBe(true);
        banked = run.bankedPayout;
      },
    });
    expect(report.outcome).toBe('victory');
    expect(report.stars).toBe(1);
    expect(pot).toBeGreaterThan(50);
    expect(banked).toBe(Math.round(pot * scrapMul));
    expect(meta.warScrap).toBe(banked);
    expect(meta.highestDifficultyTier).toBe(0);
  });
});

describe('Rhythm Commander — input contract', () => {
  it('requires STRIKE only on march beats 1 & 3, with rests around every call', () => {
    const { run } = startRun(9);
    const stage = getCurrentStage(run);
    expect(stage.marchBeats.length).toBeGreaterThan(10);
    for (const b of stage.marchBeats) expect(b % 2).toBe(0);
    // No march beat sits on a parry beat or inside any other call's active window.
    for (const q of run.qtes) {
      const start = q.spec.kind === 'parry' ? q.resolveBeat : q.resolveBeat - q.spec.durationBeats;
      for (const b of stage.marchBeats) {
        expect(b >= start && b <= q.resolveBeat).toBe(false);
      }
    }
  });

  it('judges inputs at their own timestamp, not the (stale) frame beat', () => {
    const { meta, run } = startRun(9);
    const target = getCurrentStage(run).marchBeats[0] ?? 4;
    run.stageBeat = target + 0.3; // the frame is ~180ms late...
    const judge = hitStrikeButton(run, meta, beatPlusMs(run, target, 20)); // ...the tap was 20ms late
    expect(judge).toBe('perfect');
  });

  it('charges a march miss when the window passes, and STRIKE off the march costs combo, not Morale', () => {
    const { meta, run } = startRun(9);
    const marchBeats = getCurrentStage(run).marchBeats;
    const first = marchBeats[0] ?? 4;
    run.stageBeat = first - 0.1;
    hitStrikeButton(run, meta, first);
    expect(run.combo).toBe(1);

    // A stray STRIKE far from any march beat.
    const moraleBefore = run.morale;
    hitStrikeButton(run, meta, first + 1);
    expect(run.combo).toBe(0);
    expect(run.morale).toBe(moraleBefore);

    // Let the next march beat pass untouched.
    const second = marchBeats[1] ?? 6;
    for (let i = 0; i < 200 && run.stageBeat < second + 0.6; i++) stepRhythmRun(run, meta, 0.02);
    expect(run.moraleLog.marchMisses).toBeGreaterThanOrEqual(1);
    expect(run.morale).toBeLessThan(moraleBefore);
  });

  it('dims STRIKE (march rest) while a playfield call owns the thumb', () => {
    const { run } = startRunWith('snipe');
    const snipe = firstQte(run, 'snipe');
    run.stageBeat = snipe.resolveBeat - 0.5;
    expect(isMarchResting(run)).toBe(true);
  });

  it('a stray playfield tap does nothing (no lane shift)', () => {
    const { meta, run } = startRun(9);
    run.stageBeat = 4.5;
    expect(run.armyLane).toBe('left');
    expect(tapPlayfield(run, meta, 0.9, 0.5, 4.5)).toBeNull();
    expect(run.armyLane).toBe('left');
  });

  it('Lane Shuffle needs a timed swipe: standing in the safe lane earns nothing', () => {
    const { meta, run } = startRunWith('lane_shuffle');
    const q = firstQte(run, 'lane_shuffle');
    run.armyLane = q.spec.safeLane ?? 'left';
    for (let i = 0; i < 4000 && !q.resolved && run.phase === 'playing'; i++) {
      stepRhythmRun(run, meta, 0.02);
    }
    expect(q.result).toBe('miss');

    const fresh = startRunWith('lane_shuffle');
    const q2 = firstQte(fresh.run, 'lane_shuffle');
    fresh.run.stageBeat = q2.resolveBeat;
    expect(
      shiftWarbandLane(fresh.run, fresh.meta, q2.spec.safeLane ?? 'left', q2.resolveBeat),
    ).toBe('perfect');
    const q3 = fresh.run.qtes.find((q) => q.spec.kind === 'lane_shuffle' && !q.resolved);
    if (q3) {
      fresh.run.stageBeat = q3.resolveBeat;
      const wrong = q3.spec.safeLane === 'left' ? 'right' : 'left';
      expect(shiftWarbandLane(fresh.run, fresh.meta, wrong, q3.resolveBeat)).toBe('miss');
    }
  });

  it('grades a Zigzag Chain on its worst node', () => {
    const { meta, run } = startRunWith('chain');
    const q = firstQte(run, 'chain');
    const pts = q.spec.points;
    run.stageBeat = getChainNodeBeat(q, 0);
    tapPlayfield(run, meta, pts[0]?.x ?? 0, pts[0]?.y ?? 0, getChainNodeBeat(q, 0));
    dragPlayfieldChain(run, meta, pts[1]?.x ?? 0, pts[1]?.y ?? 0, getChainNodeBeat(q, 1));
    expect(q.resolved).toBe(false);
    const lateBeat = beatPlusMs(run, getChainNodeBeat(q, 2), 150);
    run.stageBeat = lateBeat;
    dragPlayfieldChain(run, meta, pts[2]?.x ?? 0, pts[2]?.y ?? 0, lateBeat);
    expect(q.chainJudges).toEqual(['perfect', 'perfect', 'good']);
    expect(q.result).toBe('good');
  });

  it('rewards GUARD parries, punishes STRIKE trade-ins, and holding GUARD forever still wipes', () => {
    const a = startRunWith('parry');
    const parry = firstQte(a.run, 'parry');
    a.run.stageBeat = parry.resolveBeat;
    const bossBefore = a.run.bossHp;
    expect(setGuardButton(a.run, a.meta, true, parry.resolveBeat)).toBe('perfect');
    setGuardButton(a.run, a.meta, false, parry.resolveBeat + 0.2);
    expect(parry.result).toBe('perfect');
    expect(a.run.bossHp).toBeLessThan(bossBefore);

    const b = startRunWith('parry');
    const parry2 = firstQte(b.run, 'parry');
    b.run.stageBeat = parry2.resolveBeat;
    const moraleBefore = b.run.morale;
    expect(hitStrikeButton(b.run, b.meta, parry2.resolveBeat)).toBe('miss');
    expect(parry2.result).toBe('miss');
    expect(b.run.morale).toBeLessThan(moraleBefore);

    const c = startRun(101);
    setGuardButton(c.run, c.meta, true, 0);
    for (let i = 0; i < 1200 && c.run.phase === 'playing'; i++) stepRhythmRun(c.run, c.meta, 0.05);
    expect(c.run.phase).toBe('defeat');
  });
});

describe('Rhythm Commander — timing, boons and finale', () => {
  it('widens windows in Assist Mode and suggests recalibration after 16 consistent samples', () => {
    const { meta, run } = startRun(909);
    expect(judgeOffsetMs(run, 95)).toBe('good');
    run.assistMode = true;
    expect(judgeOffsetMs(run, 95)).toBe('perfect');

    const marchBeats = getCurrentStage(run).marchBeats;
    for (let i = 0; i < 15; i++) {
      const b = marchBeats[i] ?? 0;
      run.stageBeat = b;
      hitStrikeButton(run, meta, beatPlusMs(run, b, 45));
    }
    expect(run.suggestedOffsetDeltaMs).toBeNull();
    const b16 = marchBeats[15] ?? 0;
    run.stageBeat = b16;
    hitStrikeButton(run, meta, beatPlusMs(run, b16, 45));
    expect(run.suggestedOffsetDeltaMs).toBe(45);
    expect(applySuggestedCalibration(run, meta)).toBe(45);
    expect(run.suggestedOffsetDeltaMs).toBeNull();
  });

  it('levels boons on repeat picks and unlocks family set bonuses', () => {
    const { run } = startRun(3);
    grantBoon(run, boon('war_chant'));
    grantBoon(run, boon('war_chant'));
    expect(boonLevel(run, 'war_chant')).toBe(2);
    expect(run.boons).toHaveLength(1);
    grantBoon(run, boon('war_chant'));
    grantBoon(run, boon('war_chant'));
    expect(boonLevel(run, 'war_chant')).toBe(3);

    expect(getOverdriveThreshold(run)).toBe(100);
    grantBoon(run, boon('overcharge'));
    grantBoon(run, boon('rally'));
    expect(getOverdriveThreshold(run)).toBe(80);
  });

  it('applies boon damage: Heavy Gunners scale STRIKE damage per level', () => {
    const hitOnce = (levels: number): number => {
      const { meta, run } = startRun(5);
      for (let i = 0; i < levels; i++) grantBoon(run, boon('gunner_stem'));
      run.heat = 0;
      const b = getCurrentStage(run).marchBeats[0] ?? 4;
      run.stageBeat = b;
      const before = run.bossHp;
      hitStrikeButton(run, meta, b);
      return before - run.bossHp;
    };
    expect(hitOnce(1)).toBeGreaterThan(hitOnce(0));
    expect(hitOnce(3)).toBeGreaterThan(hitOnce(1));
  });

  it('requires the boss dead for victory: finale hits alone fall into sudden death', () => {
    const { meta, run } = startRun(21);
    run.phase = 'lull';
    run.stageIndex = 1;
    expect(pickLullBoon(run, 0)).toBe(true);
    expect(run.stageIndex).toBe(2);

    const stage = getCurrentStage(run);
    run.qtes = [];
    run.marchCursor = stage.marchBeats.length;
    run.finaleGradeHits = 4;
    run.bossHp = run.bossMaxHp;
    run.stageBeat = stage.totalBeats - 0.01;
    run.lastBeatTicked = Math.floor(run.stageBeat);
    stepRhythmRun(run, meta, 0.05);
    expect(run.phase).toBe('sudden_death');

    run.bossHp = 0;
    stepRhythmRun(run, meta, 0.01);
    expect(run.phase).toBe('victory');
    expect(run.starsEarned).toBe(1);
  });

  it('locks the Finale tier from Heat when the finale begins', () => {
    const { meta, run } = startRun(22);
    run.phase = 'lull';
    run.stageIndex = 1;
    pickLullBoon(run, 0);
    const stage = getCurrentStage(run);
    run.qtes = [];
    run.marchCursor = stage.marchBeats.length;
    run.heat = 90;
    run.stageBeat = stage.totalBeats - 16.02;
    run.lastBeatTicked = Math.floor(run.stageBeat);
    stepRhythmRun(run, meta, 0.05);
    expect(run.finaleActive).toBe(true);
    expect(run.finaleTier).toBe(3);
  });

  it('stays locked to the audio clock during latency lead-in and in lulls (never detaches via dt)', () => {
    const meta = createDefaultMeta();
    meta.calibrationMs = 60;
    meta.visualOffsetMs = 30;
    const run = createRhythmRun(meta, 505);
    selectCommander(run, meta, 0);

    // During initial 100ms audio latency/calibration lead-in, audioStageBeat stays 0:
    // stageBeat must stay pinned at 0 instead of racing ahead via dt.
    for (let i = 0; i < 6; i++) {
      stepRhythmRun(run, meta, 0.016, 0);
    }
    expect(run.stageBeat).toBe(0);

    // Once audio advances, stageBeat tracks audioStageBeat 1:1.
    stepRhythmRun(run, meta, 0.016, 1.25);
    expect(run.stageBeat).toBeCloseTo(1.25, 5);
    expect(run.visualBeat).toBeLessThan(run.stageBeat);

    // Lull also tracks audioStageBeat and applies visualOffsetMs.
    run.phase = 'lull';
    run.lullLoopBeat = 0;
    stepRhythmRun(run, meta, 0.016, 2.5);
    expect(run.lullLoopBeat).toBeCloseTo(2.5, 5);
    expect(run.visualBeat).toBeLessThan(2.5);
  });

  it('keeps only properly telegraphed QTEs when rewinding into Sudden-Death Outro', () => {
    const meta = createDefaultMeta();
    const run = createRhythmRun(meta, 707);
    selectCommander(run, meta, 0);
    // Jump into Stage 3 near end with Boss still alive
    run.phase = 'lull';
    run.stageIndex = 1;
    pickLullBoon(run, 0);
    expect(run.stageIndex).toBe(2);

    const stage = getCurrentStage(run);
    run.qtes = [];
    run.marchCursor = stage.marchBeats.length;
    run.stageBeat = stage.totalBeats + 0.05;
    stepRhythmRun(run, meta, 0.05);

    expect(run.phase).toBe('sudden_death');
    expect(run.qtes.length).toBeGreaterThan(0);
    for (const q of run.qtes) {
      expect(q.telegraphBeat).toBeGreaterThanOrEqual(run.stageBeat);
    }
  });

  it('trips stealth_silence when pressing GUARD and seamlessly engages early-held GUARD for hold_counter', () => {
    const meta = createDefaultMeta();
    const run = createRhythmRun(meta, 808);
    selectCommander(run, meta, 0);

    // 1. Pressing GUARD during a stealth_silence quiet window trips the searchlight
    const stealthQte = {
      id: 9901,
      spec: {
        telegraphOffset: 0,
        beatOffset: 10,
        durationBeats: 3,
        kind: 'stealth_silence' as const,
        label: 'HANDS OFF',
        points: [{ x: 0.5, y: 0.3 }],
      },
      telegraphBeat: 4,
      resolveBeat: 10,
      chainHits: [],
      chainJudges: [],
      holding: false,
      stealthIntact: true,
      resolved: false,
      result: null,
    };
    run.qtes = [stealthQte];
    run.stageBeat = 8.0;
    expect(setGuardButton(run, meta, true, 8.0)).toBe('miss');
    expect(stealthQte.stealthIntact).toBe(false);
    setGuardButton(run, meta, false, 8.1);

    // 2. Holding GUARD ~0.8 beats early before a hold_counter window engages when the window opens
    const holdQte = {
      id: 9902,
      spec: {
        telegraphOffset: 14,
        beatOffset: 20,
        durationBeats: 2,
        kind: 'hold_counter' as const,
        label: 'COUNTER',
        points: [{ x: 0.5, y: 0.3 }],
        damage: 100,
      },
      telegraphBeat: 14,
      resolveBeat: 20,
      chainHits: [],
      chainJudges: [],
      holding: false,
      stealthIntact: true,
      resolved: false,
      result: null,
    };
    run.qtes = [holdQte];
    run.marchCursor = getCurrentStage(run).marchBeats.length;
    run.stageBeat = 17.2; // 0.8 beats before holdStart (18), outside initial 0.6s press window
    setGuardButton(run, meta, true, 17.2);
    expect(run.guardHeld).toBe(true);
    expect(holdQte.holding).toBe(false);

    // Advance into hold window while still holding GUARD -> engages seamlessly
    stepRhythmRun(run, meta, 0.05, 17.8);
    expect(holdQte.holding).toBe(true);

    // Release on beat 20 -> perfect counter!
    run.stageBeat = 20.0;
    expect(setGuardButton(run, meta, false, 20.0)).toBe('perfect');
    expect(holdQte.resolved).toBe(true);
    expect(holdQte.result).toBe('perfect');
  });

  it('badges results once Assist was used mid-run, even if turned off again', () => {
    const meta = createDefaultMeta();
    const run = createRhythmRun(meta, 31);
    setAssistMode(run, true); // toggling in the draft alone does not badge...
    setAssistMode(run, false);
    selectCommander(run, meta, 0);
    expect(run.assistUsed).toBe(false);
    setAssistMode(run, true); // ...but using it during play does, for good.
    setAssistMode(run, false);
    expect(run.assistMode).toBe(false);
    expect(run.assistUsed).toBe(true);
  });
});
