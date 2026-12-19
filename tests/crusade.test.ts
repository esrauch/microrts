import { describe, expect, it } from 'vitest';
import { getArmorMultiplier } from '../src/game/crusade_content';
import { FOG_EXPLORED, FOG_VISIBLE, getFogAt, isWorldVisible } from '../src/game/crusade_fog';
import {
  advanceNextCampaignMission,
  buildOnBasePad,
  castHeroAbility,
  commandHeroMove,
  commandSelectionMove,
  createCrusadeRun,
  deployCampaignMission,
  enterCrusadeMission,
  getActiveDropPoint,
  getCrusadeHero,
  getEffectivePopCap,
  getWarbandPop,
  getWarCampHq,
  placeWarbandRally,
  queueUnitTraining,
  repairBasePad,
  retryCampaignMission,
  returnToMissionSelect,
  salvageBasePad,
  selectCampaignMission,
  selectSquadGroup,
  selectUnitsInBox,
  setSelectionHold,
  startHqTierUpgrade,
  startMekUpgrade,
  stepCrusade,
} from '../src/game/crusade_sim';

describe('Space Orc Crusade — Linear Single-Player RTS Campaign & SC2 Hero Kits', () => {
  it('starts in Campaign Briefing with mission-fitted SC2 Hero Kits, War-Camp HQ + Fog of War + Scrap Nodes', () => {
    const run = createCrusadeRun(4242);
    expect(run.phase).toBe('briefing');
    expect(run.heroClass.kitId).toBe('raider');

    // Selecting different campaign missions previews their exact SC2-authentic Commander kit!
    selectCampaignMission(run, 1);
    expect(run.heroClass.kitId).toBe('highlord');
    selectCampaignMission(run, 2);
    expect(run.heroClass.kitId).toBe('kommando');
    selectCampaignMission(run, 3);
    expect(run.heroClass.kitId).toBe('mekboss');
    selectCampaignMission(run, 7);
    expect(run.heroClass.kitId).toBe('primal');

    // Deploy M01: Scrapyard Breakout
    deployCampaignMission(run, 0);
    expect(run.phase).toBe('playing');
    expect(run.missionIndex).toBe(0);
    expect(run.heroClass.kitId).toBe('raider');
    expect(run.hasHq).toBe(true);
    expect(getWarCampHq(run)).toBeDefined();
    expect(getCrusadeHero(run)).toBeDefined();
    expect(getWarbandPop(run)).toBeGreaterThanOrEqual(5);
    expect(run.basePads.length).toBeGreaterThanOrEqual(5);
    expect(run.scrapNodes.length).toBeGreaterThanOrEqual(4);

    // Fog of War: Hero tile is visible, far northern Citadel is unexplored!
    const hero = getCrusadeHero(run)!;
    expect(isWorldVisible(run, hero.pos)).toBe(true);
    expect(getFogAt(run, 21, 7)).toBe(0);
  });

  it('captures Scrap Nodes for passive Scrap, earns Waaagh! Fury in combat, builds Pads, techs T1->T3 & trains Mega-Nobz/Battle-Wagons', () => {
    const run = createCrusadeRun(1001);
    deployCampaignMission(run, 0);

    // Capture an unguarded neutral Scrap Node
    const neutralNode = run.scrapNodes.find((n) => n.name === 'EAST SLAG NODE')!;
    const hero = getCrusadeHero(run)!;
    hero.pos.x = neutralNode.pos.x;
    hero.pos.y = neutralNode.pos.y;
    hero.orderHold = true;
    const scrapBefore = run.scrap;
    for (let i = 0; i < 80; i++) stepCrusade(run, 0.05);
    expect(neutralNode.owner).toBe('player');
    expect(run.scrap).toBeGreaterThan(scrapBefore);
    expect(run.fury).toBeGreaterThan(0);

    // Build Waaagh! Totem on an empty War-Camp Base Pad -> raises Pop Cap by +6!
    const popBefore = getEffectivePopCap(run);
    const emptyPad = run.basePads.find((p) => p.team === 'player' && p.kind === 'empty')!;
    run.scrap = 400;
    run.fury = 150;
    expect(buildOnBasePad(run, emptyPad.id, 'waaagh_totem')).toBe(true);
    for (let i = 0; i < 90; i++) stepCrusade(run, 0.05);
    expect(emptyPad.buildProgress).toBe(1);
    expect(getEffectivePopCap(run)).toBe(popBefore + 6);

    // Repair & Salvage Pad
    emptyPad.hp = 100;
    expect(repairBasePad(run, emptyPad.id)).toBe(true);
    expect(emptyPad.hp).toBe(emptyPad.maxHp);

    // HQ Upgrade T1 -> T2 -> build Mek-Shop -> Research Spiky Armor -> HQ Upgrade T2 -> T3!
    expect(startHqTierUpgrade(run)).toBe(true);
    for (let i = 0; i < 170; i++) stepCrusade(run, 0.05);
    expect(run.hqTier).toBe(2);

    const openPad2 = run.basePads.find((p) => p.team === 'player' && p.kind === 'empty')!;
    run.scrap = 600;
    run.fury = 150;
    expect(buildOnBasePad(run, openPad2.id, 'mek_shop')).toBe(true);
    for (let i = 0; i < 120; i++) stepCrusade(run, 0.05);
    expect(openPad2.buildProgress).toBe(1);

    // Start Mek Upgrade & HQ T3
    run.fury = 150;
    expect(startMekUpgrade(run, 'spiky_armor')).toBe(true);
    expect(startHqTierUpgrade(run)).toBe(true);
    for (let i = 0; i < 210; i++) stepCrusade(run, 0.05);
    expect(run.mekUpgrades).toContain('spiky_armor');
    expect(run.hqTier).toBe(3);

    // Queue T3 Mega-Nob (at Boyz Hut) and T3 Kustom Battle-Wagon (at Mek-Shop) directly!
    run.scrap = 400;
    run.fury = 150;
    expect(queueUnitTraining(run, 'meganob')).toBe(true);
    expect(queueUnitTraining(run, 'battlewagon')).toBe(true);
    expect(run.trainQueue.length).toBe(2);
    for (let i = 0; i < 150; i++) stepCrusade(run, 0.05);
    expect(run.units.some((u) => u.kind === 'meganob')).toBe(true);
    expect(run.units.some((u) => u.kind === 'battlewagon')).toBe(true);

    // Salvage returns 50% scrap and empties pad
    const scrapBeforeSalvage = run.scrap;
    expect(salvageBasePad(run, emptyPad.id)).toBe(true);
    expect(emptyPad.kind).toBe('empty');
    expect(run.scrap).toBeGreaterThan(scrapBeforeSalvage);
  });

  it('supports Hybrid Squad Selection (pills + drag-box), Armor Counters, and Fog explored shroud', () => {
    const run = createCrusadeRun(2026);
    deployCampaignMission(run, 0);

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
    for (let i = 0; i < 40; i++) stepCrusade(run, 0.05);
    expect(hero.pos.y).toBeLessThan(startY - 1);

    // Stepping away turns previously visible tiles into explored shroud (1)
    commandHeroMove(run, { x: 21, y: 40 });
    for (let i = 0; i < 60; i++) stepCrusade(run, 0.05);
    const exploredCount = run.fog.filter((v) => v === FOG_EXPLORED || v === FOG_VISIBLE).length;
    expect(exploredCount).toBeGreaterThan(120);
  });

  it('reincarnates Hero at War-Camp HQ on death (15s timer), fails on HQ destruction or M03 Hero death, and supports Retry Mission', () => {
    const run = createCrusadeRun(3333);
    deployCampaignMission(run, 0);
    run.scrap = 80;
    run.fury = 60;

    // Kill Hero while War-Camp HQ stands -> triggers 15s rez timer instead of Defeat!
    const hero = getCrusadeHero(run)!;
    hero.hp = 0;
    stepCrusade(run, 0.05);
    expect(run.phase).toBe('playing');
    expect(run.heroRezTimer).toBeGreaterThan(10);
    expect(run.scrap).toBe(40);
    expect(run.fury).toBe(30);

    // Advance 16s -> Hero respawns at War-Camp HQ!
    for (let i = 0; i < 330; i++) stepCrusade(run, 0.05);
    expect(run.heroRezTimer).toBe(0);
    expect(getCrusadeHero(run)).toBeDefined();

    // Destroying War-Camp HQ ends the mission cleanly & Retry restarts the same mission!
    const hq = getWarCampHq(run)!;
    hq.hp = 0;
    stepCrusade(run, 0.05);
    expect(run.phase).toBe('defeat');
    expect(run.deathRoast.length).toBeGreaterThan(10);

    retryCampaignMission(run);
    expect(run.phase).toBe('playing');
    expect(run.missionIndex).toBe(0);
    expect(getWarCampHq(run)).toBeDefined();

    // Mission 3 (index 2, Tin-Can Hijack — no HQ): Hero death fails mission immediately!
    enterCrusadeMission(run, 2);
    expect(run.hasHq).toBe(false);
    expect(run.heroClass.kitId).toBe('kommando');
    getCrusadeHero(run)!.hp = 0;
    stepCrusade(run, 0.05);
    expect(run.phase).toBe('defeat');
  });

  it('exercises all 5 SC2-authentic Hero Kits (Fury gating, Kerrigan, Alarak, Nova/Tosh 4.5s Nuke, Swann/Karax, Raider) and linear M01->M10 progression', () => {
    // 1. Verify all 5 SC2 Hero Kits & Fury-gated Ultimates!
    const kitMissions = [0, 1, 2, 3, 7] as const; // raider, highlord, kommando, mekboss, primal
    for (const mIdx of kitMissions) {
      const r = createCrusadeRun(700 + mIdx);
      deployCampaignMission(r, mIdx);
      const h = getCrusadeHero(r)!;
      if (r.heroClass.kitId === 'kommando') expect(h.cloaked).toBe(true);

      // Fury-gated F calldown refuses cast at 0 Fury (except Kommando free Tactical Nuke)
      const fCost = r.heroClass.abilities[4].furyCost;
      if (fCost > 0) {
        r.fury = 0;
        expect(castHeroAbility(r, 4, { x: h.pos.x, y: h.pos.y - 5 })).toBe(false);
        r.fury = fCost;
      }
      expect(castHeroAbility(r, 0, { x: h.pos.x, y: h.pos.y - 3 })).toBe(true);
      expect(castHeroAbility(r, 4, { x: h.pos.x, y: h.pos.y - 5 })).toBe(true);
      expect(r.telegraphs.length).toBe(1);
      // Step 5s so even 4.5s Tactical Rok-Nuke detonates cleanly!
      for (let i = 0; i < 100; i++) stepCrusade(r, 0.05);
      expect(r.telegraphs.length).toBe(0);
    }

    // 2. Verify Linear Campaign Progression (M01 -> M02 -> M03 -> M05 -> M07 -> M09 -> Briefing)
    const run = createCrusadeRun(8888);
    deployCampaignMission(run, 0);

    // Outpost 1 capture opens Outpost Base Pads & shifts drop-point north
    const op0 = run.outposts[0]!;
    const dropBefore = getActiveDropPoint(run).y;
    for (const u of run.units) {
      if (u.team === 'enemy' && Math.hypot(u.pos.x - op0.pos.x, u.pos.y - op0.pos.y) < 7) u.hp = 0;
    }
    const h0 = getCrusadeHero(run)!;
    h0.pos.x = op0.pos.x;
    h0.pos.y = op0.pos.y;
    stepCrusade(run, 0.05);
    expect(op0.captured).toBe(true);
    expect(getActiveDropPoint(run).y).toBeLessThan(dropBefore);
    expect(run.basePads.some((p) => p.ownerSiteId === op0.id && p.team === 'player')).toBe(true);

    // Clear M01 Citadel -> Victory -> Advance to M02 (Three Shrines of Gork / Highlord Kit)
    for (const u of run.units) if (u.kind === 'fortress_hq') u.hp = 0;
    stepCrusade(run, 0.05);
    expect(run.phase).toBe('victory');
    advanceNextCampaignMission(run);
    expect(run.phase).toBe('playing');
    expect(run.missionIndex).toBe(1);
    expect(run.heroClass.kitId).toBe('highlord');

    // Clear M03 Reactors -> Victory
    enterCrusadeMission(run, 2);
    for (const u of run.units) if (u.kind === 'reactor_core') u.hp = 0;
    stepCrusade(run, 0.05);
    expect(run.phase).toBe('victory');

    // Clear M05 Staging Bases -> Victory
    enterCrusadeMission(run, 4);
    for (const u of run.units) if (u.kind === 'staging_base') u.hp = 0;
    stepCrusade(run, 0.05);
    expect(run.phase).toBe('victory');

    // Clear M07 Grand Foundry Citadel -> Victory
    enterCrusadeMission(run, 6);
    for (const u of run.units) if (u.kind === 'fortress_hq') u.hp = 0;
    stepCrusade(run, 0.05);
    expect(run.phase).toBe('victory');

    // M09 Void-Maw Boss (Primal Kerrigan Kit): Boss telegraph & kill -> Victory -> Return to Mission Select
    enterCrusadeMission(run, 8);
    expect(run.heroClass.kitId).toBe('primal');
    const boss = run.units.find((u) => u.kind === 'void_maw')!;
    const h9 = getCrusadeHero(run)!;
    h9.pos.x = boss.pos.x;
    h9.pos.y = boss.pos.y + 5;
    boss.bossAttackTimer = 0.05;
    stepCrusade(run, 0.1);
    expect(run.telegraphs.some((t) => t.team === 'enemy')).toBe(true);

    boss.hp = 0;
    stepCrusade(run, 0.05);
    expect(run.phase).toBe('victory');

    returnToMissionSelect(run);
    expect(run.phase).toBe('briefing');
  });
});
