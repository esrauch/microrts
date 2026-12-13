import { describe, expect, it } from 'vitest';
import { WAR_GOD_BOONS } from '../src/rhythm/content';
import { buyWarCampUpgrade, createDefaultMeta } from '../src/rhythm/meta';
import {
  cashOutAtLull,
  createRhythmRun,
  getCurrentStage,
  getOverdriveThreshold,
  pickLullBoon,
  pressLaneInput,
  releaseLaneInput,
  rerollCommanderDraft,
  selectCommander,
  stepRhythmRun,
  triggerOverdrive,
} from '../src/rhythm/sim';
import type { LiveNote, RhythmRunState } from '../src/rhythm/types';

function startRun(seed = 101) {
  const meta = createDefaultMeta();
  const run = createRhythmRun(meta, seed);
  selectCommander(run, meta, 0);
  return { meta, run };
}

function grantBoon(run: RhythmRunState, boonId: string, level = 1): void {
  const spec = WAR_GOD_BOONS.find((b) => b.id === boonId);
  if (!spec) throw new Error(`Unknown boon ${boonId}`);
  if (!run.boons.some((b) => b.id === boonId)) run.boons.push(spec);
  run.boonLevels[boonId] = level;
}

function makeNote(
  partial: Partial<LiveNote> & Pick<LiveNote, 'id' | 'beat' | 'lane' | 'kind'>,
): LiveNote {
  return {
    duration: 0,
    state: 'active',
    grade: null,
    holdProgress: 0,
    ...partial,
  };
}

describe('Rhythm Commander — Battlefield-as-Note-Highway engine', () => {
  it('judges Left/Right Trooper notes, Plasma Parries, and Prison Cell rescues accurately', () => {
    const { meta, run } = startRun();
    run.hearts = run.maxHearts - 1;
    const beforeHearts = run.hearts;
    run.notes = [
      makeNote({ id: 1, beat: 4.0, lane: 'left', kind: 'trooper' }),
      makeNote({ id: 2, beat: 5.0, lane: 'right', kind: 'plasma' }),
      makeNote({ id: 3, beat: 6.0, lane: 'left', kind: 'cell' }),
    ];

    expect(pressLaneInput(run, meta, 'left', 4.0)).toBe('perfect');
    expect(run.combo).toBe(1);

    expect(pressLaneInput(run, meta, 'right', 5.0)).toBe('perfect');
    expect(run.bossStaggerTimer).toBeGreaterThan(0);

    expect(pressLaneInput(run, meta, 'left', 6.0)).toBe('perfect');
    expect(run.rescuedCells).toBe(1);
    expect(run.hearts).toBe(beforeHearts + 1);
  });

  it('supports BOTH crash slams via either the dedicated BOTH pad OR two-thumb L+R chord', () => {
    const { meta, run } = startRun();
    run.notes = [
      makeNote({ id: 10, beat: 4.0, lane: 'both', kind: 'both' }),
      makeNote({ id: 11, beat: 8.0, lane: 'both', kind: 'both' }),
    ];

    // 1. Dedicated center BOTH pad
    expect(pressLaneInput(run, meta, 'both', 4.0)).toBe('perfect');
    expect(run.notes[0]?.state).toBe('hit');

    // 2. Two-thumb LEFT + RIGHT chord within CHORD_WINDOW_MS
    pressLaneInput(run, meta, 'left', 7.98);
    expect(pressLaneInput(run, meta, 'right', 8.02)).toBe('perfect');
    expect(run.notes[1]?.state).toBe('hit');
  });

  it('tracks Hold Bunker notes from press through completion and awards bonus Heat', () => {
    const { meta, run } = startRun();
    grantBoon(run, 'chainsaw_hold', 1);
    run.notes = [makeNote({ id: 20, beat: 4.0, lane: 'left', kind: 'hold', duration: 2 })];

    expect(pressLaneInput(run, meta, 'left', 4.0)).toBe('perfect');
    expect(run.notes[0]?.state).toBe('holding');

    stepRhythmRun(run, meta, 0.016, 5.0);
    expect(run.notes[0]?.holdProgress).toBeCloseTo(0.5, 1);

    const heatBefore = run.heat;
    releaseLaneInput(run, 'left', 6.0);
    expect(run.notes[0]?.state).toBe('hit');
    expect(run.heat).toBeGreaterThan(heatBefore);
  });

  it('dodges Red Mines when untouched, hurts on tap, and lets Hazard Smasher SMASH them on Perfect', () => {
    const { meta, run } = startRun();
    run.notes = [
      makeNote({ id: 30, beat: 4.0, lane: 'right', kind: 'mine' }),
      makeNote({ id: 31, beat: 6.0, lane: 'left', kind: 'mine' }),
      makeNote({ id: 32, beat: 8.0, lane: 'right', kind: 'mine' }),
    ];

    // 1. Let Mine 30 pass untouched -> DODGED!
    const hearts0 = run.hearts;
    stepRhythmRun(run, meta, 0.016, 4.4);
    expect(run.notes[0]?.state).toBe('dodged');
    expect(run.hearts).toBe(hearts0);

    // 2. Tap Mine 31 without Hazard Smasher -> BOOM (-1 Heart!)
    expect(pressLaneInput(run, meta, 'left', 6.0)).toBe('miss');
    expect(run.hearts).toBe(hearts0 - 1);

    // 3. Draft Hazard Smasher -> Perfect tap on Mine 32 SMASHES it!
    grantBoon(run, 'hazard_smasher', 1);
    const heatBefore = run.heat;
    expect(pressLaneInput(run, meta, 'right', 8.0)).toBe('perfect');
    expect(run.notes[2]?.state).toBe('hit');
    expect(run.heat).toBeGreaterThan(heatBefore + 10);
  });

  it('Overdrive Rok-Drop blasts all approaching notes on screen and Fever upgrades Good to Perfect', () => {
    const { meta, run } = startRun();
    grantBoon(run, 'overclock_heat', 1);
    grantBoon(run, 'fever_surge', 1);
    expect(getOverdriveThreshold(run)).toBe(60); // 75 from Overdrive Furnace - 15 from Rhythm 2pc synergy!

    run.stageBeat = 4.0;
    run.heat = 75;
    run.notes = [
      makeNote({ id: 40, beat: 5.0, lane: 'left', kind: 'trooper' }),
      makeNote({ id: 41, beat: 6.0, lane: 'right', kind: 'mine' }),
      makeNote({ id: 42, beat: 9.0, lane: 'left', kind: 'trooper' }),
    ];

    expect(triggerOverdrive(run)).toBe(true);
    expect(run.notes[0]?.state).toBe('hit');
    expect(run.notes[1]?.state).toBe('dodged');
    expect(run.feverBeatsLeft).toBeGreaterThan(0);

    // During Fever, a late Good (~115ms) upgrades to Perfect!
    const lateBeats = 0.115 * (run.bpm / 60);
    expect(pressLaneInput(run, meta, 'left', 9.0 + lateBeats)).toBe('perfect');
  });

  it('completes Stage 1 into Lull, supports Boon pick, Cash Out, rerolls, and War-Camp upgrades', () => {
    const meta = createDefaultMeta();
    meta.warScrap = 300;
    expect(buyWarCampUpgrade(meta, 'unlock_scrap_mek')).toBe(true);

    const run = createRhythmRun(meta, 777);
    expect(rerollCommanderDraft(run, meta)).toBe(true);
    selectCommander(run, meta, 0);

    // Mark all notes hit and advance to end of Stage 1 song -> enters Lull!
    for (const n of run.notes) n.state = 'hit';
    stepRhythmRun(run, meta, 0.016, getCurrentStage(run).totalBeats + 0.1);
    expect(run.phase).toBe('lull');
    expect(run.lullOffer.length).toBe(3);

    // Cash Out banks 100% of scrapPot cleanly
    const before = meta.warScrap;
    const pot = run.scrapPot;
    cashOutAtLull(run, meta);
    expect(run.phase).toBe('victory');
    expect(meta.warScrap).toBe(before + pot);

    // Pick Boon advances into Stage 2!
    const run2 = createRhythmRun(meta, 778);
    selectCommander(run2, meta, 0);
    for (const n of run2.notes) n.state = 'hit';
    stepRhythmRun(run2, meta, 0.016, getCurrentStage(run2).totalBeats + 0.1);
    pickLullBoon(run2, 0);
    expect(run2.phase).toBe('playing');
    expect(run2.stageIndex).toBe(1);
    expect(run2.boons.length).toBe(1);
  });
});
