import { describe, expect, it } from 'vitest';
import {
  createBattleState,
  DEFAULT_BATTLE_MODS,
  prepareEnemyTelegraphs,
  resolveResponseBar,
} from '../src/rhythm/battle';
import {
  createCalloutState,
  finalizeCalloutBar,
  isCalloutAnswerActive,
  recordCalloutHit,
  startCallout,
  startFinaleChain,
} from '../src/rhythm/callout';
import {
  createChantState,
  finalizeCallBar,
  isCommandMastered,
  recordDrumHit,
  STARTER_COMMANDS,
} from '../src/rhythm/chant';
import { buildCampaignStages } from '../src/rhythm/content';
import {
  buyWarCampUpgrade,
  createDefaultMeta,
  cycleSquadSlot,
  getActiveClassGearRank,
  getEffectiveGearLevels,
  getOwnedClassGearRank,
} from '../src/rhythm/meta';
import {
  cashOutAtLull,
  createRhythmRun,
  pickLullBoon,
  pressDrumInput,
  rerollCommanderDraft,
  selectCommander,
  stepRhythmRun,
} from '../src/rhythm/sim';
import type { DrumPattern, StageConfig } from '../src/rhythm/types';

function drumChant(
  chant: ReturnType<typeof createChantState>,
  barIndex: number,
  pat: DrumPattern,
  bpm = 100,
  offsetBeats = 0,
): void {
  for (let i = 0; i < 3; i++) {
    recordDrumHit(chant, pat[i] ?? 'dum', barIndex * 4 + i + offsetBeats, bpm, false);
  }
}

describe('M1 — Chant Engine (4/4 call/response, timing, Fever, mastery)', () => {
  it('judges Perfect/Good/Miss, recognizes known chants, rejects unknown/unlearned chants, and scales potency', () => {
    const chant = createChantState();
    // Bar 1 (call bar, beats 4, 5, 6): DUM DUM KA -> ATTACK (all Perfect!)
    drumChant(chant, 1, ['dum', 'dum', 'ka'], 120, 0);
    const r1 = finalizeCallBar(chant, 1, { knownCommands: STARTER_COMMANDS });
    expect(r1.ok).toBe(true);
    expect(r1.command).toBe('attack');
    expect(r1.allPerfect).toBe(true);
    expect(r1.potency).toBeCloseTo(1.0, 2);

    // Bar 3: Good timing (+105ms at 120 BPM = +0.21 beats) -> potency ~0.7
    drumChant(chant, 3, ['dum', 'dum', 'dum'], 120, 0.21);
    const r2 = finalizeCallBar(chant, 3, { knownCommands: STARTER_COMMANDS });
    expect(r2.ok).toBe(true);
    expect(r2.command).toBe('march');
    expect(r2.allPerfect).toBe(false);
    expect(r2.potency).toBeCloseTo(0.7, 2);

    // Bar 5: Unlearned chant (DUM KA DUM = VOLLEY) stalls and drops streak
    drumChant(chant, 5, ['dum', 'ka', 'dum'], 120, 0);
    const r3 = finalizeCallBar(chant, 5, { knownCommands: STARTER_COMMANDS });
    expect(r3.ok).toBe(false);
    expect(chant.cleanStreak).toBe(0);
  });

  it('enforces break rules: Beat 4 rest hit, off-beat miss, double-hit, and drumming in a Response bar', () => {
    const chant = createChantState();
    // Drumming on Beat 4 (beat 7 of bar 1) breaks the chain
    drumChant(chant, 1, ['dum', 'dum', 'dum'], 120, 0);
    const restHit = recordDrumHit(chant, 'ka', 7.0, 120, false);
    expect(restHit.brokeChain).toBe(true);
    expect(finalizeCallBar(chant, 1, { knownCommands: STARTER_COMMANDS }).ok).toBe(false);

    // Drumming during an ACTIVE Response bar (bar 2 after a clean bar 1) drops Fever
    chant.responseBarIndex = 2;
    chant.fever = true;
    chant.cleanStreak = 5;
    const respHit = recordDrumHit(chant, 'dum', 9.0, 120, false);
    expect(respHit.brokeChain).toBe(true);
    expect(chant.fever).toBe(false);

    // Off-beat miss (+200ms = 0.4 beats at 120 BPM) breaks bar 3
    chant.responseBarIndex = null;
    const offHit = recordDrumHit(chant, 'dum', 12.4, 120, false);
    expect(offHit.brokeChain).toBe(true);
    expect(finalizeCallBar(chant, 3, { knownCommands: STARTER_COMMANDS }).ok).toBe(false);
  });

  it('supports Free-Entry after an idle or stalled bar without dead-bar lockout', () => {
    const meta = createDefaultMeta();
    const run = createRhythmRun(meta, 42);
    selectCommander(run, meta, 0);

    // Step through Count-In (bar 0) and stay completely idle through Bar 1
    const recognizedBeats: number[] = [];
    const cb = {
      onChantRecognized: (_cmd: unknown, _pot: number, _fev: boolean, startBeat: number) => {
        recognizedBeats.push(startBeat);
      },
    };
    for (let i = 0; i < 320; i++) {
      stepRhythmRun(run, meta, 1 / 60, undefined, cb);
      if (run.chant.barIndex === 2) break;
    }

    // Free-entry: Bar 2 MUST immediately be an open Call bar (not a dead Response lockout!)
    expect(run.chant.barIndex).toBe(2);
    expect(run.chant.barKind).toBe('call');
    expect(run.chant.responseBarIndex).toBeNull();

    // Drum MARCH (DUM DUM DUM) right on Bar 2 (beats 8, 9, 10) -> succeeds and makes Bar 3 Response!
    pressDrumInput(run, 'dum', 8.0);
    pressDrumInput(run, 'dum', 9.0);
    pressDrumInput(run, 'dum', 10.0);
    for (let i = 0; i < 200; i++) {
      stepRhythmRun(run, meta, 1 / 60, undefined, cb);
      if (run.chant.barIndex === 3) break;
    }

    expect(run.chant.barIndex).toBe(3);
    expect(run.chant.barKind).toBe('response');
    expect(run.chant.responseBarIndex).toBe(3);
    expect(run.battle.activeOrder).toBe('march');
    // Grid-locked audio callback receives exact Response bar startBeat (3 * 4 = 12)!
    expect(recognizedBeats).toEqual([12]);
  });

  it('triggers Fever after 3 all-Perfect chants (or 5 clean chants) and tracks command card mastery fade', () => {
    const chant = createChantState();
    for (let k = 0; k < 3; k++) {
      const bar = 1 + k * 2;
      drumChant(chant, bar, ['dum', 'dum', 'ka'], 100, 0);
      const res = finalizeCallBar(chant, bar, { knownCommands: STARTER_COMMANDS });
      expect(res.ok).toBe(true);
    }
    expect(chant.fever).toBe(true);
    expect(isCommandMastered(chant, 'attack')).toBe(true);

    // In Fever, potency multiplies by 1.5× and War God's Call (KA KA KA) unlocks!
    drumChant(chant, 7, ['ka', 'ka', 'ka'], 100, 0);
    const warCall = finalizeCallBar(chant, 7, { knownCommands: STARTER_COMMANDS });
    expect(warCall.ok).toBe(true);
    expect(warCall.command).toBe('war_call');
    expect(warCall.potency).toBeCloseTo(1.5, 2);

    // Fumbling an attack chant resets its mastery so the command card returns!
    recordDrumHit(chant, 'dum', 36.0, 100, false);
    recordDrumHit(chant, 'dum', 37.0, 100, false);
    // Missing 3rd hit
    const stall = finalizeCallBar(chant, 9, { knownCommands: STARTER_COMMANDS });
    expect(stall.ok).toBe(false);
    expect(chant.fever).toBe(false);
    expect(isCommandMastered(chant, 'attack')).toBe(false);
  });
});

describe('M1 — Battle Column (contact, Defend vs Brute, Volley vs Gunner, Cell teaching)', () => {
  function makeTestStage(
    enemies: StageConfig['encounters'][0]['phrase']['enemies'],
    cell?: StageConfig['encounters'][0]['phrase']['cell'],
  ): StageConfig {
    return {
      stage: 1,
      title: 'TEST',
      bpm: 100,
      songBeats: 100,
      hasChampion: false,
      bossLabel: 'TEST',
      sections: [],
      stageGoalPos: 12,
      encounters: [
        {
          startPos: 0,
          endPos: 8,
          phrase: {
            id: 'test',
            label: 'TEST',
            sectionId: 's1_intro',
            lengthBands: 8,
            enemies,
            ...(cell ? { cell } : {}),
          },
        },
      ],
    };
  }

  it('blocks March at contact with a Barricade until destroyed by Attack', () => {
    const stage = makeTestStage([{ kind: 'barricade', offset: 1 }]);
    const b = createBattleState(stage, ['boyz', 'boyz', 'boyz'], STARTER_COMMANDS, 100, 100, {
      nextId: 1,
    });
    const r1 = resolveResponseBar(b, 2, 'march', 1, true, false, ['march'], DEFAULT_BATTLE_MODS);
    expect(r1.warbandMoved).toBe(0);
    expect(b.warbandPos).toBe(0);

    // Destroy barricade with Attacks, then March advances!
    resolveResponseBar(b, 4, 'attack', 1, true, false, ['attack'], DEFAULT_BATTLE_MODS);
    resolveResponseBar(b, 6, 'attack', 1, true, false, ['attack'], DEFAULT_BATTLE_MODS);
    expect(b.enemies[0]?.hp).toBe(0);
    const r4 = resolveResponseBar(b, 8, 'march', 1, true, false, ['march'], DEFAULT_BATTLE_MODS);
    expect(r4.warbandMoved).toBe(2);
    expect(b.warbandPos).toBe(2);
  });

  it('R3: losing Shield Boyz visibly raises incoming damage to the remaining units and Flag-Bearer', () => {
    const stage = makeTestStage([{ kind: 'trooper', offset: 1 }]);
    const withShields = createBattleState(
      stage,
      ['shield_boyz', 'boyz', 'lootas'],
      STARTER_COMMANDS,
      100,
      100,
      { nextId: 1 },
    );
    const noShields = createBattleState(
      stage,
      ['shield_boyz', 'boyz', 'lootas'],
      STARTER_COMMANDS,
      100,
      100,
      { nextId: 1 },
    );
    // Kill front Shield Boyz in the second formation
    for (const u of noShields.units) {
      if (u.unitClass === 'shield_boyz') {
        u.hp = 0;
        u.alive = false;
      }
    }
    prepareEnemyTelegraphs(withShields, 1, false, 1);
    prepareEnemyTelegraphs(noShields, 1, false, 1);
    const evShields = resolveResponseBar(
      withShields,
      2,
      null,
      0,
      false,
      false,
      [],
      DEFAULT_BATTLE_MODS,
    );
    const evNoShields = resolveResponseBar(
      noShields,
      2,
      null,
      0,
      false,
      false,
      [],
      DEFAULT_BATTLE_MODS,
    );
    expect(evNoShields.damageTaken).toBeGreaterThan(evShields.damageTaken * 1.4);
    expect(noShields.morale).toBeLessThan(withShields.morale);
  });

  it('Defend cancels a telegraphed Brute swing; stalling takes full Brute damage', () => {
    const stage = makeTestStage([{ kind: 'brute', offset: 1 }]);
    const b = createBattleState(
      stage,
      ['boyz', 'shield_boyz', 'boyz'],
      STARTER_COMMANDS,
      100,
      100,
      { nextId: 1 },
    );
    // Cycle 1: Brute winds up
    prepareEnemyTelegraphs(b, 1, false, 1);
    expect(b.enemies[0]?.intent).toBe('windup');
    resolveResponseBar(b, 2, 'attack', 1, true, false, ['attack'], DEFAULT_BATTLE_MODS);

    // Cycle 2: Brute swings hard -> Perfect Defend cancels 100% of the damage!
    prepareEnemyTelegraphs(b, 3, false, 1);
    expect(b.enemies[0]?.intent).toBe('swing');
    const defRes = resolveResponseBar(
      b,
      4,
      'defend',
      1,
      true,
      false,
      ['defend'],
      DEFAULT_BATTLE_MODS,
    );
    expect(defRes.damageTaken).toBe(0);
    expect(defRes.damageBlocked).toBeGreaterThanOrEqual(30);
    expect(defRes.staggeredAttackers).toBe(1);
    expect(b.enemies[0]?.staggerBars).toBeGreaterThanOrEqual(1);
    expect(b.morale).toBe(100);

    // Next wind-up -> swing on a fresh Brute while STALLED hurts Flag HP hard!
    const b2 = createBattleState(
      stage,
      ['shield_boyz', 'boyz', 'boyz'],
      STARTER_COMMANDS,
      100,
      100,
      {
        nextId: 20,
      },
    );
    prepareEnemyTelegraphs(b2, 1, false, 1);
    resolveResponseBar(b2, 2, null, 0, false, false, [], DEFAULT_BATTLE_MODS);
    prepareEnemyTelegraphs(b2, 3, false, 1);
    const stallRes = resolveResponseBar(b2, 4, null, 0, false, false, [], DEFAULT_BATTLE_MODS);
    expect(stallRes.damageTaken).toBeGreaterThanOrEqual(30);
    expect(b2.morale).toBeLessThan(75);
  });

  it('Volley hits a backline Gunner at band 4 that melee Attack cannot reach', () => {
    const stage = makeTestStage([{ kind: 'gunner', offset: 4 }]);
    const b = createBattleState(
      stage,
      ['shield_boyz', 'shield_boyz', 'shield_boyz'],
      ['march', 'attack', 'defend', 'volley'],
      100,
      100,
      { nextId: 1 },
    );
    const meleeRes = resolveResponseBar(
      b,
      2,
      'attack',
      1,
      true,
      false,
      ['attack'],
      DEFAULT_BATTLE_MODS,
    );
    expect(meleeRes.damageDealt).toBe(0);

    const volleyRes = resolveResponseBar(
      b,
      4,
      'volley',
      1,
      true,
      false,
      ['volley'],
      DEFAULT_BATTLE_MODS,
    );
    expect(volleyRes.damageDealt).toBeGreaterThan(10);
    expect(b.enemies[0]?.hp).toBeLessThan(b.enemies[0]?.maxHp ?? 0);
  });

  it('smashing a guarded Cell frees its Orc unit and teaches its chant', () => {
    const stage = makeTestStage([], {
      offset: 1,
      teachesCommand: 'volley',
      grantsUnit: 'lootas',
      label: 'LOOTA CELL',
    });
    const b = createBattleState(stage, ['boyz', 'boyz', 'shield_boyz'], STARTER_COMMANDS, 80, 100, {
      nextId: 1,
    });
    expect(b.knownCommands.includes('volley')).toBe(false);
    const res = resolveResponseBar(b, 2, 'attack', 1, true, false, ['attack'], DEFAULT_BATTLE_MODS);
    expect(res.freedCell?.teachesCommand).toBe('volley');
    expect(b.knownCommands.includes('volley')).toBe(true);
    expect(b.squad.includes('lootas')).toBe(true);
    expect(b.morale).toBeGreaterThan(80);
  });

  it('R5: Shield-Bearer blocks frontal Attack but breaks to Volley or Charged Assault; Mortar Blast is Retreat-only', () => {
    const sbStage = makeTestStage([{ kind: 'shield_bearer', offset: 1 }]);
    const b1 = createBattleState(
      sbStage,
      ['boyz', 'shield_boyz', 'lootas'],
      ['march', 'attack', 'defend', 'charge', 'volley'],
      100,
      100,
      { nextId: 1 },
    );
    const frontal = resolveResponseBar(
      b1,
      2,
      'attack',
      1,
      true,
      false,
      ['attack'],
      DEFAULT_BATTLE_MODS,
    );

    const b2 = createBattleState(
      sbStage,
      ['boyz', 'shield_boyz', 'lootas'],
      ['march', 'attack', 'defend', 'charge', 'volley'],
      100,
      100,
      { nextId: 1 },
    );
    const volley = resolveResponseBar(
      b2,
      2,
      'volley',
      1,
      true,
      false,
      ['volley'],
      DEFAULT_BATTLE_MODS,
    );
    expect(volley.damageDealt).toBeGreaterThan(frontal.damageDealt);

    // Charged Assault shatters the Shield-Bearer!
    const b3 = createBattleState(
      sbStage,
      ['boyz', 'shield_boyz', 'lootas'],
      ['march', 'attack', 'defend', 'charge', 'volley'],
      100,
      100,
      { nextId: 1 },
    );
    resolveResponseBar(b3, 2, 'charge', 1, true, false, ['charge'], DEFAULT_BATTLE_MODS);
    const charged = resolveResponseBar(
      b3,
      4,
      'attack',
      1,
      true,
      false,
      ['charge', 'attack'],
      DEFAULT_BATTLE_MODS,
    );
    expect(charged.shieldShattered).toBe(true);
    expect(charged.damageDealt).toBeGreaterThan(frontal.damageDealt * 2);

    // Mortar 2-bar telegraphed blast: Retreat dodges 100%, while Defend still takes bleed damage!
    const mStage = makeTestStage([{ kind: 'mortar', offset: 4 }]);
    const bm = createBattleState(
      mStage,
      ['boyz', 'shield_boyz', 'lootas'],
      ['march', 'attack', 'defend', 'retreat'],
      100,
      100,
      { nextId: 1 },
    );
    bm.warbandPos = 1;
    const m = bm.enemies[0];
    if (m) m.cycle = 1;
    prepareEnemyTelegraphs(bm, 1, false, 1);
    expect(m?.intent).toBe('windup');
    expect(m?.pendingAttack).toBe('mortar_blast');
    resolveResponseBar(bm, 2, 'defend', 1, true, false, ['defend'], DEFAULT_BATTLE_MODS);
    prepareEnemyTelegraphs(bm, 3, false, 1);
    expect(m?.intent).toBe('mortar_blast');
    const retreated = resolveResponseBar(
      bm,
      4,
      'retreat',
      1,
      true,
      false,
      ['retreat'],
      DEFAULT_BATTLE_MODS,
    );
    expect(retreated.dodgedBlast).toBeGreaterThan(0);
    expect(retreated.damageTaken).toBe(0);
  });
});

describe('M1 — Enemy Call-Outs, Silence Calls, and 3-Call Big Finale', () => {
  it('resolves pattern call-outs, Silence calls (0 hits passes, any hit fails), and the 3-call Finale', () => {
    const chant = createChantState();
    const co = createCalloutState();

    // 1. Silence call: telegraph bar 2 -> answer bar 3 (beats 12..15)
    startCallout(co, 1, {
      sourceEnemyId: -1,
      kind: 'silence',
      label: 'SEARCHLIGHT!',
      pattern: null,
      telegraphBar: 2,
      damage: 20,
    });
    expect(isCalloutAnswerActive(co, 12.0)).toBe(true);
    const silentPass = finalizeCalloutBar(co);
    expect(silentPass?.succeeded).toBe(true);

    // Silence call with a tap -> FAILS!
    startCallout(co, 2, {
      sourceEnemyId: -1,
      kind: 'silence',
      label: 'SEARCHLIGHT!',
      pattern: null,
      telegraphBar: 4,
      damage: 20,
    });
    const badHit = recordCalloutHit(co, chant, 'dum', 20.0, 100, false);
    expect(badHit.brokeSilence).toBe(true);
    expect(finalizeCalloutBar(co)?.succeeded).toBe(false);

    // 2. 3-call Big Finale chain!
    let cur = startFinaleChain(co, 10, 99, 6, 30);
    for (let step = 1; step <= 3; step++) {
      expect(cur.stepIndex).toBe(step);
      expect(cur.pattern).not.toBeNull();
      const pat = cur.pattern ?? ['dum', 'ka', 'dum'];
      for (let i = 0; i < 3; i++) {
        const hit = recordCalloutHit(co, chant, pat[i] ?? 'dum', cur.answerBar * 4 + i, 124, false);
        expect(hit.judge).toBe('perfect');
      }
      const fin = finalizeCalloutBar(co);
      expect(fin?.succeeded).toBe(true);
      if (step < 3 && fin?.nextFinalePattern) {
        cur = startCallout(co, 10 + step, {
          sourceEnemyId: 99,
          kind: 'finale',
          label: `FINALE ${step + 1}/3`,
          pattern: fin.nextFinalePattern,
          telegraphBar: cur.answerBar + 1,
          damage: 30,
          stepIndex: step + 1,
          totalSteps: 3,
        });
      } else {
        expect(fin?.finaleCompleted).toBe(true);
      }
    }
  });

  it('supports draft rerolls, squad picking, War-Camp class unlocks, lulls, and Cash Out', () => {
    const meta = createDefaultMeta();
    meta.warScrap = 300;
    expect(buyWarCampUpgrade(meta, 'unlock_class_burnas')).toBe(true);
    expect(meta.unlockedClasses).toContain('burnas');
    cycleSquadSlot(meta, 0);

    const run = createRhythmRun(meta, 4242);
    expect(rerollCommanderDraft(run, meta)).toBe(true);
    selectCommander(run, meta, 0);
    expect(run.phase).toBe('playing');

    // Clear all Stage 1 enemies & advance to goal -> enters Lull with boons!
    for (const e of run.battle.enemies) e.hp = 0;
    run.battle.warbandPos = run.battle.stageGoalPos;
    stepRhythmRun(run, meta, 0.016, 4.0);
    expect(run.phase).toBe('lull');
    expect(run.lullOffer.length).toBe(3);

    const beforeScrap = meta.warScrap;
    const pot = run.scrapPot;
    cashOutAtLull(run, meta);
    expect(run.phase).toBe('victory');
    expect(meta.warScrap).toBe(beforeScrap + pot);

    // Picking a boon enters Stage 2!
    const run2 = createRhythmRun(meta, 4243);
    selectCommander(run2, meta, 0);
    for (const e of run2.battle.enemies) e.hp = 0;
    run2.battle.warbandPos = run2.battle.stageGoalPos;
    stepRhythmRun(run2, meta, 0.016, 4.0);
    expect(run2.phase).toBe('lull');
    pickLullBoon(run2, meta, 0);
    expect(run2.phase).toBe('playing');
    expect(run2.stageIndex).toBe(1);
    expect(run2.boons.length).toBe(1);

    // Quick sanity check on drum input forwarding
    const stages = buildCampaignStages(1, 0);
    expect(stages.length).toBe(3);
    expect(pressDrumInput(run2, 'dum', 4.0)).toBe('perfect');
  });

  it('R6: War-Camp crafts per-class gear capped per difficulty tier, and fallen units return on next run', () => {
    const meta = createDefaultMeta();
    meta.warScrap = 400;
    // Craft Rank 1 and Rank 2 Long-Haft War-Spears for Spear Boyz!
    expect(buyWarCampUpgrade(meta, 'craft_gear_boyz')).toBe(true);
    expect(getOwnedClassGearRank(meta, 'boyz')).toBe(1);
    expect(buyWarCampUpgrade(meta, 'craft_gear_boyz')).toBe(true);
    expect(getOwnedClassGearRank(meta, 'boyz')).toBe(2);

    // Tier-0 difficulty strictly caps active gear at Rank 1; Tier-1 allows Rank 2!
    expect(getActiveClassGearRank(meta, 'boyz', 0)).toBe(1);
    expect(getActiveClassGearRank(meta, 'boyz', 1)).toBe(2);
    expect(getEffectiveGearLevels(meta, 0).boyz).toBe(1);
    expect(getEffectiveGearLevels(meta, 1).boyz).toBe(2);

    // Fallen units inside a run do NOT permanently vanish from the Roster on the next run!
    const runA = createRhythmRun(meta, 9001);
    selectCommander(runA, meta, 0);
    expect(runA.battle.units.length).toBe(6);
    if (runA.battle.units[0]) {
      runA.battle.units[0].hp = 0;
      runA.battle.units[0].alive = false;
    }
    const runB = createRhythmRun(meta, 9002);
    selectCommander(runB, meta, 0);
    expect(runB.battle.units.length).toBe(6);
    expect(runB.battle.units.every((u) => u.alive && u.hp === u.maxHp)).toBe(true);
  });
});
