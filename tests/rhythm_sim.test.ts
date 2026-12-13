import { describe, expect, it } from 'vitest';
import { WAR_GOD_BOONS } from '../src/rhythm/content';
import { buyWarCampUpgrade, createDefaultMeta } from '../src/rhythm/meta';
import {
  CELL_HEAL,
  cashOutAtLull,
  createRhythmRun,
  getActiveQte,
  getCurrentStage,
  getOverdriveThreshold,
  MINE_MORALE,
  MISS_MORALE,
  pickLullBoon,
  pressLaneInput,
  pressParryInput,
  releaseLaneInput,
  releaseLaneWhilePaused,
  rerollCommanderDraft,
  selectCommander,
  stepRhythmRun,
  swipeChainPoint,
  TRADE_MORALE,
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
    run.morale = run.maxMorale - 30;
    run.notes = [
      makeNote({ id: 1, beat: 4.0, lane: 'left', kind: 'trooper' }),
      makeNote({ id: 2, beat: 5.0, lane: 'right', kind: 'plasma' }),
      makeNote({ id: 3, beat: 6.0, lane: 'left', kind: 'cell' }),
    ];

    const beforeHit = run.morale;
    expect(pressLaneInput(run, meta, 'left', 4.0)).toBe('perfect');
    expect(run.combo).toBe(1);
    expect(run.morale).toBeGreaterThan(beforeHit); // every hit refills a little

    expect(pressParryInput(run, meta, 'right', 5.0)).toBe('perfect');
    expect(run.bossStaggerTimer).toBeGreaterThan(0);

    const beforeCell = run.morale;
    expect(pressLaneInput(run, meta, 'left', 6.0)).toBe('perfect');
    expect(run.rescuedCells).toBe(1);
    expect(run.morale).toBeGreaterThanOrEqual(beforeCell + CELL_HEAL);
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
    releaseLaneInput(run, meta, 'left', 6.0);
    expect(run.notes[0]?.state).toBe('hit');
    expect(run.heat).toBeGreaterThan(heatBefore);
  });

  it('a hold released well before its end is dropped: a miss that costs Morale', () => {
    const { meta, run } = startRun();
    run.notes = [makeNote({ id: 21, beat: 4.0, lane: 'left', kind: 'hold', duration: 2 })];
    pressLaneInput(run, meta, 'left', 4.0);
    stepRhythmRun(run, meta, 0.016, 5.5); // 75% held
    const before = run.morale;
    releaseLaneInput(run, meta, 'left', 5.5);
    expect(run.notes[0]?.state).toBe('missed');
    expect(run.misses).toBe(1);
    expect(run.combo).toBe(0);
    expect(run.morale).toBeLessThan(before);
  });

  it('misses drain the Morale gauge and routing ends the run', () => {
    const { meta, run } = startRun();
    run.notes = [makeNote({ id: 25, beat: 4.0, lane: 'left', kind: 'trooper' })];
    const before = run.morale;
    stepRhythmRun(run, meta, 0.016, 4.6);
    expect(run.morale).toBe(before - MISS_MORALE);

    run.morale = 5;
    run.notes = [makeNote({ id: 26, beat: 6.0, lane: 'right', kind: 'trooper' })];
    stepRhythmRun(run, meta, 0.016, 6.6);
    expect(run.phase).toBe('defeat');
  });

  it('dodges Red Mines when untouched, hurts on tap, and lets Hazard Smasher SMASH them on Perfect', () => {
    const { meta, run } = startRun();
    run.notes = [
      makeNote({ id: 30, beat: 4.0, lane: 'right', kind: 'mine' }),
      makeNote({ id: 31, beat: 6.0, lane: 'left', kind: 'mine' }),
      makeNote({ id: 32, beat: 8.0, lane: 'right', kind: 'mine' }),
    ];

    // 1. Let Mine 30 pass untouched -> DODGED!
    const morale0 = run.morale;
    stepRhythmRun(run, meta, 0.016, 4.4);
    expect(run.notes[0]?.state).toBe('dodged');
    expect(run.morale).toBe(morale0);

    // 2. Tap Mine 31 without Hazard Smasher -> BOOM
    expect(pressLaneInput(run, meta, 'left', 6.0)).toBe('miss');
    expect(run.morale).toBe(morale0 - MINE_MORALE);

    // 3. Draft Hazard Smasher -> Perfect tap on Mine 32 SMASHES it!
    grantBoon(run, 'hazard_smasher', 1);
    const heatBefore = run.heat;
    expect(pressLaneInput(run, meta, 'right', 8.0)).toBe('perfect');
    expect(run.notes[2]?.state).toBe('hit');
    expect(run.heat).toBeGreaterThan(heatBefore + 10);
  });

  it('Overdrive starts a Fever that doubles damage but plays no notes and keeps grades honest', () => {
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
    expect(run.notes[0]?.state).toBe('active');
    expect(run.notes[1]?.state).toBe('active');
    expect(run.feverBeatsLeft).toBe(12); // 8 base + 4 from Waaagh! Fever

    // A late Good stays Good, but Fever doubles its boss damage.
    const lateBeats = 0.115 * (run.bpm / 60);
    const bossBefore = run.bossHp;
    run.bossStaggerTimer = 0;
    expect(pressLaneInput(run, meta, 'left', 5.0 + lateBeats)).toBe('good');
    expect(bossBefore - run.bossHp).toBe(4); // 2 for a Good, doubled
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

  it('Iron Groove shields protect accuracy (no miss recorded) and Boss Breach pays out +Scrap & 2× plunder', () => {
    const { meta, run } = startRun(202);
    run.shieldSavesLeft = 1;
    run.notes = [makeNote({ id: 50, beat: 4.0, lane: 'left', kind: 'trooper' })];
    const moraleBefore = run.morale;
    stepRhythmRun(run, meta, 0.016, 4.6);
    expect(run.shieldSavesLeft).toBe(0);
    expect(run.misses).toBe(0);
    expect(run.morale).toBe(moraleBefore);
    expect(run.notes[0]?.state).toBe('dodged');

    // Depleting bossHp triggers Breach jackpot + 2× scrap on subsequent hits
    run.bossHp = 2;
    run.morale = run.maxMorale - 20;
    const scrapBefore = run.scrapPot;
    run.notes = [
      makeNote({ id: 51, beat: 6.0, lane: 'left', kind: 'trooper' }),
      makeNote({ id: 52, beat: 7.0, lane: 'right', kind: 'trooper' }),
    ];
    expect(pressLaneInput(run, meta, 'left', 6.0)).toBe('perfect');
    expect(run.bossHp).toBe(0);
    expect(run.scrapPot).toBeGreaterThanOrEqual(scrapBefore + 30);
    expect(run.morale).toBeGreaterThan(run.maxMorale - 20);
    const scrapAfterBreach = run.scrapPot;
    expect(pressLaneInput(run, meta, 'right', 7.0)).toBe('perfect');
    expect(run.scrapPot - scrapAfterBreach).toBeGreaterThanOrEqual(4); // 2× base 2 scrap on Perfect!
  });

  it('mechanically separates Attack vs Parry (striking Plasma trades hits) and resolves all 4 QTE types', () => {
    const { meta, run } = startRun(303);
    run.notes = [makeNote({ id: 70, beat: 4.0, lane: 'left', kind: 'plasma' })];
    const morale0 = run.morale;
    // Striking a cyan Plasma Orb instead of Parrying trades hits for -TRADE_MORALE!
    expect(pressLaneInput(run, meta, 'left', 4.0)).toBe('miss');
    expect(run.morale).toBe(morale0 - TRADE_MORALE);
    expect(run.bossStaggerTimer).toBe(0);

    // 1. Zigzag Chain QTE (Stage 1 beat 24..28)
    stepRhythmRun(run, meta, 0.016, 24.1);
    const chain = getActiveQte(run);
    expect(chain?.kind).toBe('chain');
    if (chain) {
      for (const nd of chain.nodes) {
        expect(swipeChainPoint(run, nd.x, nd.y)).toBe(true);
      }
      expect(chain.state).toBe('succeeded');
    }

    // 2. Drumroll Mash Clash QTE (Stage 1 beat 52..56)
    stepRhythmRun(run, meta, 0.016, 52.1);
    const mash = getActiveQte(run);
    expect(mash?.kind).toBe('mash');
    if (mash) {
      for (let i = 0; i < mash.targetHits; i++) {
        pressLaneInput(run, meta, i % 2 === 0 ? 'left' : 'right', 52.2 + i * 0.1);
      }
      expect(mash.state).toBe('succeeded');
    }

    // 3. Stealth Silence QTE (Stage 2 beat 20..24): hands-off during sweep, Beat 4 Ambush!
    for (const n of run.notes) n.state = 'hit';
    stepRhythmRun(run, meta, 0.016, getCurrentStage(run).totalBeats + 0.1);
    pickLullBoon(run, 0); // Enter Stage 2
    for (const n of run.notes) n.state = 'hit';
    stepRhythmRun(run, meta, 0.016, 20.2);
    const stealth = getActiveQte(run);
    expect(stealth?.kind).toBe('stealth');
    const cellsBefore = run.rescuedCells;
    stepRhythmRun(run, meta, 0.016, 23.95);
    expect(pressLaneInput(run, meta, 'both', 24.0)).toBe('perfect');
    expect(stealth?.state).toBe('succeeded');
    expect(run.rescuedCells).toBe(cellsBefore + 1);

    // 4. Multi-Beat Big Finale QTE (Stage 3 beat 52..64): LOCK -> ARM -> PAINT -> DETONATE!
    for (const q of run.qtes) q.state = 'succeeded';
    stepRhythmRun(run, meta, 0.016, getCurrentStage(run).totalBeats + 0.1);
    pickLullBoon(run, 0); // Enter Stage 3
    for (const n of run.notes) n.state = 'hit';
    for (const q of run.qtes) if (q.kind !== 'finale') q.state = 'succeeded';
    stepRhythmRun(run, meta, 0.016, 52.2);
    const finale = getActiveQte(run);
    expect(finale?.kind).toBe('finale');
    if (finale) {
      for (const s of finale.steps) {
        stepRhythmRun(run, meta, 0.016, s.beat);
        if (s.verb === 'parry') expect(pressParryInput(run, meta, 'both', s.beat)).toBe('perfect');
        else expect(pressLaneInput(run, meta, s.verb, s.beat)).toBe('perfect');
      }
      expect(finale.state).toBe('succeeded');
      expect(run.bossHp).toBe(0);
    }
  });

  it('a lane released while paused is not left stuck held (no auto-holds, no one-thumb chords)', () => {
    const { meta, run } = startRun();
    run.notes = [
      makeNote({ id: 50, beat: 4.0, lane: 'right', kind: 'hold', duration: 4 }),
      makeNote({ id: 51, beat: 6.0, lane: 'both', kind: 'both' }),
    ];
    expect(pressLaneInput(run, meta, 'right', 4.0)).toBe('perfect');
    const moraleBefore = run.morale;

    // The thumb lifts while audio is stalled (tab hidden, interruption).
    releaseLaneWhilePaused(run, 'right');
    expect(run.rightHeld).toBe(false);
    expect(run.notes[0]?.state).toBe('dodged'); // ended unjudged: neither hit nor miss
    expect(run.misses).toBe(0);
    expect(run.morale).toBe(moraleBefore);

    // A lone LEFT press must not count as a LEFT+RIGHT chord on the BOTH note.
    expect(pressLaneInput(run, meta, 'left', 6.0)).toBeNull();
    expect(run.notes[1]?.state).toBe('active');
  });
});
