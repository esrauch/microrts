import { describe, expect, it } from 'vitest';
import { WAR_GOD_BOONS } from '../src/rhythm/content';
import { buyWarCampUpgrade, createDefaultMeta } from '../src/rhythm/meta';
import {
  cashOutAtLull,
  createRhythmRun,
  findFrontEnemyInLane,
  getOverdriveThreshold,
  hitGuardButton,
  hitStrikeButton,
  hitSwapButton,
  LATE_PARRY_GRACE_BEATS,
  pickLullBoon,
  rerollCommanderDraft,
  selectCommander,
  stepRhythmRun,
  triggerOverdrive,
} from '../src/rhythm/sim';
import type { EnemyUnit, RhythmRunState } from '../src/rhythm/types';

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

function makeEnemy(
  partial: Partial<EnemyUnit> & Pick<EnemyUnit, 'id' | 'kind' | 'lane'>,
): EnemyUnit {
  return {
    row: 2,
    visualRow: 2,
    hp: 3,
    maxHp: 3,
    armored: false,
    intent: 'march',
    telegraphBeats: 0,
    targetLane: partial.lane,
    cooldownBeats: 4,
    patternStep: 0,
    hitFlash: 0,
    attackFlash: 0,
    ...partial,
  };
}

describe('Rhythm Commander — 2-lane beat-stepped tactical combat sim', () => {
  it('STRIKE damages and kills the front enemy in the Warband lane and awards Scrap & Heat', () => {
    const { meta, run } = startRun();
    run.enemies = [makeEnemy({ id: 10, kind: 'trooper', lane: 'left', hp: 2, maxHp: 2 })];
    run.armyLane = 'left';
    run.stageBeat = 2.0;

    const judge = hitStrikeButton(run, meta, 2.0);
    expect(judge).toBe('perfect');
    expect(run.kills).toBe(1);
    expect(run.scrapPot).toBeGreaterThan(0);
    expect(run.heat).toBeGreaterThan(0);
  });

  it('SWAP shifts lanes on beat and lets you dodge unblockable mortar blasts cleanly', () => {
    const { meta, run } = startRun();
    run.armyLane = 'left';
    run.waveIntroBeats = 0;
    run.lastTickedBeat = 2;
    run.stageBeat = 2.0;
    run.enemies = [
      makeEnemy({
        id: 11,
        kind: 'mortar',
        lane: 'left',
        row: 0,
        hp: 4,
        maxHp: 4,
        intent: 'mortar_lock',
        telegraphBeats: 1,
        targetLane: 'left',
      }),
    ];

    // Swap right on beat 3 right before mortar impact!
    const swapJudge = hitSwapButton(run, meta, 'right', 3.0);
    expect(swapJudge).toBe('perfect');
    expect(run.armyLane).toBe('right');

    // Step past beat 3 + grace window -> mortar explodes on empty left lane, Warband takes 0 damage!
    const heartsBefore = run.hearts;
    stepRhythmRun(run, meta, 0.02, 3.05);
    stepRhythmRun(run, meta, 0.02, 3 + LATE_PARRY_GRACE_BEATS + 0.05);
    expect(run.hearts).toBe(heartsBefore);
  });

  it('GUARD parries incoming enemy blasts both slightly early AND during the late-parry grace window', () => {
    // Case A: slightly late GUARD during late grace window staggers the Boss!
    const { meta, run } = startRun();
    run.armyLane = 'left';
    run.waveIntroBeats = 0;
    run.lastTickedBeat = 3;
    run.stageBeat = 3.0;
    const boss = makeEnemy({
      id: 20,
      kind: 'boss',
      lane: 'left',
      row: 1,
      hp: 18,
      maxHp: 18,
      intent: 'boss_plasma',
      telegraphBeats: 1,
      targetLane: 'left',
    });
    run.enemies = [boss];

    // Cross Beat 4 (boss fires -> enters telegraphBeats = 0 grace window)
    stepRhythmRun(run, meta, 0.016, 4.02);
    expect(boss.telegraphBeats).toBe(0);

    // Player hits GUARD 40ms late (~0.08 beats after Beat 4) -> PARRY REFLECT + BOSS STAGGER!
    const judge = hitGuardButton(run, meta, 4.08);
    expect(judge).toBe('perfect');
    expect(run.parries).toBe(1);
    expect(boss.intent).toBe('staggered');
    expect(boss.hp).toBe(15); // Reflected 3 dmg!

    // Striking the staggered Boss deals 2× damage (2 base -> 4 dmg)!
    hitStrikeButton(run, meta, 5.0);
    expect(boss.hp).toBe(11);
  });

  it('smashing a Prison Cell rescues an Orc, restores/adds a Heart, and keeps the wave clean', () => {
    const { meta, run } = startRun();
    run.armyLane = 'right';
    run.hearts = run.maxHearts - 1;
    const beforeHearts = run.hearts;
    run.enemies = [
      makeEnemy({ id: 30, kind: 'cell', lane: 'right', hp: 2, maxHp: 2, intent: 'captive' }),
      makeEnemy({ id: 31, kind: 'trooper', lane: 'left', hp: 3, maxHp: 3 }),
    ];

    hitStrikeButton(run, meta, 2.0);
    expect(run.rescuedCells).toBe(1);
    expect(run.hearts).toBe(beforeHearts + 1);
  });

  it('rule-breaking boons physically change combat verbs (Ram, Frenzy, Rail Charge, Double-Time, Ricochet)', () => {
    const { meta, run } = startRun();
    run.armyLane = 'left';

    // 1. Battering Ram: SWAPping into a lane slams the front enemy!
    grantBoon(run, 'battering_ram', 2);
    const bunker = makeEnemy({
      id: 40,
      kind: 'bunker',
      lane: 'right',
      hp: 5,
      maxHp: 5,
      armored: true,
    });
    run.enemies = [bunker];
    hitSwapButton(run, meta, 'right', 2.0);
    expect(bunker.hp).toBe(3); // 2 piercing slam dmg
    expect(bunker.armored).toBe(false); // Armor cracked!

    // 2. Rail-Slug Charge: GUARD arms charge -> next STRIKE pierces EVERY enemy in lane!
    grantBoon(run, 'rail_charge', 1);
    const front = makeEnemy({ id: 41, kind: 'trooper', lane: 'right', row: 2, hp: 4, maxHp: 4 });
    const back = makeEnemy({ id: 42, kind: 'mortar', lane: 'right', row: 0, hp: 4, maxHp: 4 });
    run.enemies = [front, back];
    hitGuardButton(run, meta, 3.0);
    expect(run.chargeReady).toBe(true);
    hitStrikeButton(run, meta, 4.0);
    expect(front.hp).toBe(0);
    expect(back.hp).toBe(0);

    // 3. Double-Time Dakka: off-beat (&) strike fires bonus shot!
    grantBoon(run, 'double_time', 1);
    const target = makeEnemy({ id: 43, kind: 'trooper', lane: 'right', hp: 4, maxHp: 4 });
    run.enemies = [target];
    const dtJudge = hitStrikeButton(run, meta, 5.5);
    expect(dtJudge).toBe('perfect');
    expect(target.hp).toBe(3);

    // 4. Blood-Drum Frenzy: 4 consecutive STRIKEs trigger dual-lane Flame Sweep!
    grantBoon(run, 'blood_frenzy', 1);
    run.strikeStreak = 3;
    const leftE = makeEnemy({ id: 44, kind: 'trooper', lane: 'left', hp: 5, maxHp: 5 });
    const rightE = makeEnemy({ id: 45, kind: 'trooper', lane: 'right', hp: 6, maxHp: 6 });
    run.enemies = [leftE, rightE];
    hitStrikeButton(run, meta, 6.0);
    expect(leftE.hp).toBe(3); // Flame sweep hit other lane for 2 dmg!
    expect(rightE.hp).toBe(1); // 2 base + 1 Brutality 2pc + 2 flame sweep = 5 dmg!
  });

  it('Overdrive Rok-Drop blasts both lanes and Overdrive Furnace lowers its Heat threshold', () => {
    const { meta, run } = startRun();
    grantBoon(run, 'overclock_heat', 1);
    expect(getOverdriveThreshold(run)).toBe(75);
    run.heat = 75;
    const e1 = makeEnemy({ id: 50, kind: 'bunker', lane: 'left', hp: 6, maxHp: 6, armored: true });
    const e2 = makeEnemy({ id: 51, kind: 'mortar', lane: 'right', hp: 4, maxHp: 4 });
    run.enemies = [e1, e2];

    const fired = triggerOverdrive(run, meta);
    expect(fired).toBe(true);
    expect(run.heat).toBe(0);
    expect(e1.hp).toBe(1); // 5 dmg at Lv1 Overdrive Furnace
    expect(e2.hp).toBe(0);
  });

  it('supports draft rerolls, War-Camp purchases, and Lull boon pick / Cash Out cleanly', () => {
    const meta = createDefaultMeta();
    meta.warScrap = 300;
    expect(buyWarCampUpgrade(meta, 'unlock_scrap_mek')).toBe(true);
    expect(meta.unlockedCommanders).toContain('scrap_mek');

    const run = createRhythmRun(meta, 777);
    expect(rerollCommanderDraft(run, meta)).toBe(true);
    selectCommander(run, meta, 0);

    // Clear all 3 waves of Stage 1 -> enters Lull!
    for (let w = 0; w < 3; w++) {
      run.enemies = [
        makeEnemy({ id: 100 + w, kind: 'trooper', lane: run.armyLane, hp: 2, maxHp: 2 }),
      ];
      hitStrikeButton(run, meta, 2 + w);
    }
    expect(run.phase).toBe('lull');
    expect(run.lullOffer.length).toBe(3);

    // Cash out banks 100% of scrapPot cleanly
    const beforeScrap = meta.warScrap;
    const pot = run.scrapPot;
    cashOutAtLull(run, meta);
    expect(run.phase).toBe('victory');
    expect(meta.warScrap).toBe(beforeScrap + pot);

    // Pick lull boon enters Stage 2
    const run2 = createRhythmRun(meta, 778);
    selectCommander(run2, meta, 0);
    for (let w = 0; w < 3; w++) {
      run2.enemies = [
        makeEnemy({ id: 200 + w, kind: 'trooper', lane: run2.armyLane, hp: 2, maxHp: 2 }),
      ];
      hitStrikeButton(run2, meta, 2 + w);
    }
    expect(run2.phase).toBe('lull');
    pickLullBoon(run2, 0);
    expect(run2.phase).toBe('playing');
    expect(run2.stageIndex).toBe(1);
    expect(run2.boons.length).toBe(1);
    expect(
      findFrontEnemyInLane(run2, 'left', true) || findFrontEnemyInLane(run2, 'right', true),
    ).not.toBeNull();
  });
});
