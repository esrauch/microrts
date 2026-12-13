import { describe, expect, it } from 'vitest';
import { getArmorMultiplier } from '../src/game/crusade_content';
import { FOG_EXPLORED, FOG_VISIBLE, getFogAt, isWorldVisible } from '../src/game/crusade_fog';
import {
  buyAltarUpgrade,
  createDefaultCrusadeMeta,
  getActiveFavorLevel,
  getBaseWarbandPopCap,
} from '../src/game/crusade_meta';
import {
  buildOnBasePad,
  castHeroAbility,
  commandHeroMove,
  commandSelectionMove,
  createCrusadeRun,
  enterCrusadeMission,
  getActiveDropPoint,
  getCrusadeHero,
  getEffectivePopCap,
  getWarbandPop,
  getWarCampHq,
  pickCrusadeBlessing,
  placeWarbandRally,
  queueUnitTraining,
  repairBasePad,
  rerollCrusadeDraft,
  resumeCrusadeFromCheckpoint,
  salvageBasePad,
  selectCrusadeHero,
  selectSquadGroup,
  selectUnitsInBox,
  setSelectionHold,
  startHqTierUpgrade,
  startMekUpgrade,
  stepCrusade,
} from '../src/game/crusade_sim';
import type { CrusadeSaveCheckpoint } from '../src/game/crusade_types';

describe('Space Orc Crusade — Territory & Socket-Base Roguelite RTS', () => {
  it('drafts 3 quirky Hero candidates, initializes War-Camp HQ + Fog of War + Scrap Nodes', () => {
    const meta = createDefaultCrusadeMeta();
    const run = createCrusadeRun(meta, 4242);
    expect(run.phase).toBe('draft');
    expect(run.candidates.length).toBe(3);
    expect(rerollCrusadeDraft(run, meta)).toBe(true);
    expect(run.rerollsLeft).toBe(0);

    selectCrusadeHero(run, meta, 0);
    expect(run.phase).toBe('playing');
    expect(run.missionIndex).toBe(0);
    expect(run.hasHq).toBe(true);
    expect(getWarCampHq(run)).toBeDefined();
    expect(getCrusadeHero(run)).toBeDefined();
    expect(getWarbandPop(run)).toBeGreaterThanOrEqual(4);
    expect(run.basePads.length).toBeGreaterThanOrEqual(5);
    expect(run.scrapNodes.length).toBeGreaterThanOrEqual(4);

    // Fog of War: Hero tile is visible, far northern Citadel is unexplored!
    const hero = getCrusadeHero(run)!;
    expect(isWorldVisible(run, hero.pos)).toBe(true);
    expect(getFogAt(run, 21, 7)).toBe(0);
  });

  it('captures Scrap Nodes for passive Scrap, earns Waaagh! Fury in combat, builds Pads, techs T1->T3 & trains Mega-Nobz/Battle-Wagons', () => {
    const meta = createDefaultCrusadeMeta();
    meta.unlockedWarband = ['choppa', 'shoota', 'burna', 'buggy', 'meganob', 'battlewagon'];
    const run = createCrusadeRun(meta, 1001);
    selectCrusadeHero(run, meta, 0);

    // Capture an unguarded neutral Scrap Node
    const neutralNode = run.scrapNodes.find((n) => n.name === 'EAST SLAG NODE')!;
    const hero = getCrusadeHero(run)!;
    hero.pos.x = neutralNode.pos.x;
    hero.pos.y = neutralNode.pos.y;
    hero.orderHold = true;
    const scrapBefore = run.scrap;
    for (let i = 0; i < 80; i++) stepCrusade(run, meta, 0.05);
    expect(neutralNode.owner).toBe('player');
    expect(run.scrap).toBeGreaterThan(scrapBefore);
    expect(run.fury).toBeGreaterThan(0);

    // Build Waaagh! Totem on an empty War-Camp Base Pad -> raises Pop Cap by +6!
    const popBefore = getEffectivePopCap(run, meta);
    const emptyPad = run.basePads.find((p) => p.team === 'player' && p.kind === 'empty')!;
    run.scrap = 400;
    run.fury = 150;
    expect(buildOnBasePad(run, meta, emptyPad.id, 'waaagh_totem')).toBe(true);
    for (let i = 0; i < 90; i++) stepCrusade(run, meta, 0.05);
    expect(emptyPad.buildProgress).toBe(1);
    expect(getEffectivePopCap(run, meta)).toBe(popBefore + 6);

    // Repair & Salvage Pad
    emptyPad.hp = 100;
    expect(repairBasePad(run, emptyPad.id)).toBe(true);
    expect(emptyPad.hp).toBe(emptyPad.maxHp);

    // HQ Upgrade T1 -> T2 -> build Mek-Shop -> Research Spiky Armor -> HQ Upgrade T2 -> T3!
    expect(startHqTierUpgrade(run)).toBe(true);
    for (let i = 0; i < 170; i++) stepCrusade(run, meta, 0.05);
    expect(run.hqTier).toBe(2);

    const openPad2 = run.basePads.find((p) => p.team === 'player' && p.kind === 'empty')!;
    run.scrap = 600;
    run.fury = 150;
    expect(buildOnBasePad(run, meta, openPad2.id, 'mek_shop')).toBe(true);
    for (let i = 0; i < 120; i++) stepCrusade(run, meta, 0.05);
    expect(openPad2.buildProgress).toBe(1);

    // Start Mek Upgrade & HQ T3
    run.fury = 150;
    expect(startMekUpgrade(run, 'spiky_armor')).toBe(true);
    expect(startHqTierUpgrade(run)).toBe(true);
    for (let i = 0; i < 210; i++) stepCrusade(run, meta, 0.05);
    expect(run.mekUpgrades).toContain('spiky_armor');
    expect(run.hqTier).toBe(3);

    // Queue T3 Mega-Nob (at Boyz Hut) and T3 Kustom Battle-Wagon (at Mek-Shop)!
    run.scrap = 400;
    run.fury = 150;
    expect(queueUnitTraining(run, meta, 'meganob')).toBe(true);
    expect(queueUnitTraining(run, meta, 'battlewagon')).toBe(true);
    expect(run.trainQueue.length).toBe(2);
    for (let i = 0; i < 150; i++) stepCrusade(run, meta, 0.05);
    expect(run.units.some((u) => u.kind === 'meganob')).toBe(true);
    expect(run.units.some((u) => u.kind === 'battlewagon')).toBe(true);

    // Salvage returns 50% scrap and empties pad
    const scrapBeforeSalvage = run.scrap;
    expect(salvageBasePad(run, meta, emptyPad.id)).toBe(true);
    expect(emptyPad.kind).toBe('empty');
    expect(run.scrap).toBeGreaterThan(scrapBeforeSalvage);
  });

  it('supports Hybrid Squad Selection (pills + drag-box), Armor Counters, and Fog explored shroud', () => {
    const meta = createDefaultCrusadeMeta();
    const run = createCrusadeRun(meta, 2026);
    selectCrusadeHero(run, meta, 0);

    // Armor Counter Matrix verification
    expect(getArmorMultiplier('burna', 'structure')).toBeGreaterThan(1.3);
    expect(getArmorMultiplier('meganob', 'armored')).toBeGreaterThan(1.3);
    expect(getArmorMultiplier('battlewagon', 'structure')).toBeGreaterThan(1.4);
    expect(getArmorMultiplier('choppa', 'light')).toBeGreaterThan(
      getArmorMultiplier('choppa', 'armored'),
    );

    // Squad group pills & Hold / Attack-Move
    selectSquadGroup(run, 'dakka');
    expect(run.activeGroup).toBe('dakka');
    expect(run.selectedUnitIds.length).toBe(2); // 2 Shootas
    setSelectionHold(run);
    const shoota = run.units.find((u) => u.kind === 'shoota')!;
    expect(shoota.orderHold).toBe(true);

    // Drag-box select Hero + nearby units
    const hero = getCrusadeHero(run)!;
    const count = selectUnitsInBox(
      run,
      { x: hero.pos.x - 4, y: hero.pos.y - 4 },
      { x: hero.pos.x + 4, y: hero.pos.y + 4 },
    );
    expect(count).toBeGreaterThanOrEqual(3);

    const startY = hero.pos.y;
    commandSelectionMove(run, { x: hero.pos.x, y: hero.pos.y - 5 }, true);
    placeWarbandRally(run, { x: hero.pos.x - 5, y: hero.pos.y - 4 });
    for (let i = 0; i < 40; i++) stepCrusade(run, meta, 0.05);
    expect(hero.pos.y).toBeLessThan(startY - 1);

    // Stepping away turns previously visible tiles into explored shroud (1)
    commandHeroMove(run, { x: 21, y: 40 });
    for (let i = 0; i < 60; i++) stepCrusade(run, meta, 0.05);
    const exploredCount = run.fog.filter((v) => v === FOG_EXPLORED || v === FOG_VISIBLE).length;
    expect(exploredCount).toBeGreaterThan(120);
  });

  it('reincarnates Hero at War-Camp HQ on death (15s timer), while HQ destruction or M2 Hero death ends Crusade', () => {
    const meta = createDefaultCrusadeMeta();
    const run = createCrusadeRun(meta, 3333);
    selectCrusadeHero(run, meta, 0);
    run.scrap = 80;
    run.fury = 60;

    // Kill Hero while War-Camp HQ stands -> triggers 15s rez timer instead of Defeat!
    const hero = getCrusadeHero(run)!;
    hero.hp = 0;
    stepCrusade(run, meta, 0.05);
    expect(run.phase).toBe('playing');
    expect(run.heroRezTimer).toBeGreaterThan(10);
    expect(run.scrap).toBe(40);
    expect(run.fury).toBe(30);

    // Advance 16s -> Hero respawns at War-Camp HQ!
    for (let i = 0; i < 330; i++) stepCrusade(run, meta, 0.05);
    expect(run.heroRezTimer).toBe(0);
    expect(getCrusadeHero(run)).toBeDefined();

    // Destroying War-Camp HQ ends the Crusade cleanly & salvages Glory!
    run.gloryPot = 120;
    const gloryBefore = meta.glory;
    const hq = getWarCampHq(run)!;
    hq.hp = 0;
    stepCrusade(run, meta, 0.05);
    expect(run.phase).toBe('defeat');
    expect(run.deathRoast.length).toBeGreaterThan(10);
    expect(meta.glory).toBeGreaterThan(gloryBefore);

    // Mission 2 (no HQ): Hero death ends Crusade immediately!
    const runM2 = createCrusadeRun(meta, 4444);
    selectCrusadeHero(runM2, meta, 0);
    enterCrusadeMission(runM2, meta, 1);
    expect(runM2.hasHq).toBe(false);
    getCrusadeHero(runM2)!.hp = 0;
    stepCrusade(runM2, meta, 0.05);
    expect(runM2.phase).toBe('defeat');
  });

  it('progresses across all 5 Crusade missions (M1->M5), resumes from checkpoint, casts all 3 Hero kits & upgrades Altar', () => {
    const meta = createDefaultCrusadeMeta();
    meta.unlockedClasses = ['megaboss', 'kommando', 'scrapmek'];

    // Verify all 3 Hero classes & War-God Calldowns
    for (const clsIdx of [0, 1, 2]) {
      const r = createCrusadeRun(meta, 700 + clsIdx);
      selectCrusadeHero(r, meta, clsIdx);
      const h = getCrusadeHero(r)!;
      if (r.heroClass.id === 'kommando') expect(h.cloaked).toBe(true);
      expect(castHeroAbility(r, meta, 0, { x: h.pos.x, y: h.pos.y - 3 })).toBe(true);
      expect(castHeroAbility(r, meta, 4, { x: h.pos.x, y: h.pos.y - 5 })).toBe(true);
      for (let i = 0; i < 45; i++) stepCrusade(r, meta, 0.05);
      expect(r.telegraphs.length).toBe(0);
    }

    // Full 5-mission Campaign sweep (M1 -> M2 -> M3 -> M4 -> M5 Victory!)
    const run = createCrusadeRun(meta, 8888);
    selectCrusadeHero(run, meta, 0);

    // Outpost 1 capture opens Outpost Base Pads & shifts drop-point north
    const op0 = run.outposts[0]!;
    const dropBefore = getActiveDropPoint(run).y;
    for (const u of run.units) {
      if (u.team === 'enemy' && Math.hypot(u.pos.x - op0.pos.x, u.pos.y - op0.pos.y) < 7) u.hp = 0;
    }
    const h0 = getCrusadeHero(run)!;
    h0.pos.x = op0.pos.x;
    h0.pos.y = op0.pos.y;
    stepCrusade(run, meta, 0.05);
    expect(op0.captured).toBe(true);
    expect(getActiveDropPoint(run).y).toBeLessThan(dropBefore);
    expect(run.basePads.some((p) => p.ownerSiteId === op0.id && p.team === 'player')).toBe(true);

    // Clear M1 Citadel -> Intermission -> M2
    for (const u of run.units) if (u.kind === 'fortress_hq') u.hp = 0;
    stepCrusade(run, meta, 0.05);
    expect(run.phase).toBe('intermission');
    pickCrusadeBlessing(run, meta, 0);
    expect(run.missionIndex).toBe(1);

    // Clear M2 Reactors -> Intermission -> M3 (Hold da Scrap-Fort!)
    for (const u of run.units) if (u.kind === 'reactor_core') u.hp = 0;
    stepCrusade(run, meta, 0.05);
    expect(run.phase).toBe('intermission');
    pickCrusadeBlessing(run, meta, 0);
    expect(run.missionIndex).toBe(2);

    // Verify Checkpoint Resume restores Mission 3 cleanly!
    const snap: CrusadeSaveCheckpoint = {
      seed: run.seed,
      tier: run.tier,
      missionIndex: 2,
      heroCandidate: run.heroCandidate!,
      blessings: [...run.blessings],
      gloryPot: run.gloryPot,
      totalTime: run.totalTime,
      kills: run.kills,
      outpostsCaptured: run.outpostsCaptured,
      cagesFreed: run.cagesFreed,
    };
    const resumed = resumeCrusadeFromCheckpoint(meta, snap);
    expect(resumed.missionIndex).toBe(2);
    expect(resumed.blessings.length).toBe(2);
    expect(resumed.phase).toBe('playing');

    // Clear M3 Staging Bases -> Intermission -> M4 (Foundry Blitz!)
    for (const u of resumed.units) if (u.kind === 'staging_base') u.hp = 0;
    stepCrusade(resumed, meta, 0.05);
    expect(resumed.phase).toBe('intermission');
    pickCrusadeBlessing(resumed, meta, 0);
    expect(resumed.missionIndex).toBe(3);

    // Clear M4 Grand Foundry Citadel -> Intermission -> M5 (Void-Maw Boss!)
    for (const u of resumed.units) if (u.kind === 'fortress_hq') u.hp = 0;
    stepCrusade(resumed, meta, 0.05);
    expect(resumed.phase).toBe('intermission');
    pickCrusadeBlessing(resumed, meta, 0);
    expect(resumed.missionIndex).toBe(4);

    // Trigger Void-Maw Boss telegraph & slay Void-Maw -> Full 5-Mission Victory!
    const boss = resumed.units.find((u) => u.kind === 'void_maw')!;
    const h5 = getCrusadeHero(resumed)!;
    h5.pos.x = boss.pos.x;
    h5.pos.y = boss.pos.y + 5;
    boss.bossAttackTimer = 0.05;
    stepCrusade(resumed, meta, 0.1);
    expect(resumed.telegraphs.some((t) => t.team === 'enemy')).toBe(true);

    boss.hp = 0;
    stepCrusade(resumed, meta, 0.05);
    expect(resumed.phase).toBe('victory');
    expect(meta.highestTier).toBe(1);
    expect(meta.unlockedClasses).toContain('scrapmek');

    // Altar unlocks including Mega-Nobz & Battle-Wagon + Tier-capped Favor
    meta.glory = 1200;
    expect(buyAltarUpgrade(meta, 'unlock_meganob')).toBe(true);
    expect(buyAltarUpgrade(meta, 'unlock_battlewagon')).toBe(true);
    expect(buyAltarUpgrade(meta, 'upgrade_popcap')).toBe(true);
    expect(getBaseWarbandPopCap(meta)).toBe(12);
    expect(buyAltarUpgrade(meta, 'upgrade_favor')).toBe(true);
    expect(buyAltarUpgrade(meta, 'upgrade_favor')).toBe(true);
    expect(getActiveFavorLevel(meta, 0)).toBe(1);
    expect(getActiveFavorLevel(meta, 1)).toBe(2);
  });
});
