import { describe, expect, it } from 'vitest';
import {
  computeCrusadeDamage,
  getArmorMultiplier,
  makeEnemyUnit,
} from '../src/game/crusade_content';
import { FOG_EXPLORED, FOG_VISIBLE, getFogAt, isWorldVisible } from '../src/game/crusade_fog';
import {
  advanceNextCampaignMission,
  buildOnBasePad,
  castHeroAbility,
  commandHeroAttackOrMove,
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
  selectSingleUnit,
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

  it('enforces Pure Move vs Attack-Move, stationed squads, single-unit selection, and structure collision push-out', () => {
    const run = createCrusadeRun(5501);
    deployCampaignMission(run, 0);
    // Keep only player units + distant fortress_hq so mission stays active during isolated checks
    run.units = run.units.filter((u) => u.team === 'player' || u.kind === 'fortress_hq');

    const hero = getCrusadeHero(run)!;
    const shoota = run.units.find((u) => u.kind === 'shoota')!;
    const hq = getWarCampHq(run)!;

    // 1. Desktop single-unit selection + shift-additive selection
    expect(selectSingleUnit(run, shoota.id)).toBe(true);
    expect(run.selectedUnitIds).toEqual([shoota.id]);
    expect(selectSingleUnit(run, hero.id, true)).toBe(true);
    expect(run.selectedUnitIds).toEqual([shoota.id, hero.id]);

    // 2. Context empty-ground click issues PURE MOVE (not Attack-Move!) and lets Hero retreat past an enemy
    const savedPlayers = run.units.filter(
      (u) => u.team === 'player' && !u.isHero && !u.isStructure,
    );
    run.units = run.units.filter((u) => u.isHero || u.isStructure || u.kind === 'fortress_hq');
    selectSingleUnit(run, hero.id);
    hero.pos = { x: 16, y: 42 };
    const enemy = makeEnemyUnit(
      run.nextId++,
      'tin_trooper',
      { x: hero.pos.x, y: hero.pos.y - 2 },
      1,
    );
    run.units.push(enemy);
    const enemyHpBefore = enemy.hp;
    const retreatDest = { x: hero.pos.x + 10, y: hero.pos.y };
    commandHeroAttackOrMove(run, retreatDest);
    expect(hero.moveTarget).not.toBeNull();
    expect(hero.attackMoveTarget).toBeNull();
    expect(run.vfx.some((v) => v.kind === 'move_order')).toBe(true);
    for (let i = 0; i < 20; i++) stepCrusade(run, 0.05);
    expect(hero.pos.x).toBeGreaterThan(19.5);
    expect(enemy.hp).toBe(enemyHpBefore); // Pure move did NOT stop to attack!
    run.units.push(...savedPlayers);

    // 3. Stationed squad stays guarding its ordered spot even when Hero walks far away
    run.units = run.units.filter((u) => u.team === 'player' || u.kind === 'fortress_hq');
    selectSingleUnit(run, shoota.id);
    const guardPos = { x: 14, y: 36 };
    commandSelectionMove(run, guardPos, false);
    for (let i = 0; i < 60; i++) stepCrusade(run, 0.05);
    expect(shoota.stationed).toBe(true);
    const stationedPos = { ...shoota.pos };
    hero.pos.x = 30;
    hero.pos.y = 30;
    for (let i = 0; i < 40; i++) stepCrusade(run, 0.05);
    expect(Math.hypot(shoota.pos.x - stationedPos.x, shoota.pos.y - stationedPos.y)).toBeLessThan(
      1.0,
    );

    // 4. Solid Structure Collision Push-Out pushes overlapping mobile unit outside HQ footprint
    hero.pos.x = hq.pos.x + 0.1;
    hero.pos.y = hq.pos.y + 0.1;
    hero.moveTarget = null;
    for (let i = 0; i < 5; i++) stepCrusade(run, 0.05);
    expect(Math.hypot(hero.pos.x - hq.pos.x, hero.pos.y - hq.pos.y)).toBeGreaterThanOrEqual(
      hero.radius + hq.radius * 0.85,
    );
  });

  it('implements SC2 flat armor, ranged Fury tracking, Buggy fire-on-move, Burna line-flame, Siege deadzone, Bunker pop-out, and air flight', () => {
    const run = createCrusadeRun(5502);
    deployCampaignMission(run, 0);
    run.units = run.units.filter((u) => u.team === 'player' || u.kind === 'fortress_hq');
    run.fury = 0;

    // 1. Flat armor subtraction + specialist bonus + ignoreArmor spell bypass
    const trooper = makeEnemyUnit(run.nextId++, 'tin_trooper', { x: 20, y: 20 }, 1);
    const walker = makeEnemyUnit(run.nextId++, 'siege_walker', { x: 26, y: 20 }, 1);
    expect(computeCrusadeDamage(15, 'shoota', walker)).toBeLessThan(
      computeCrusadeDamage(15, 'shoota', trooper),
    );
    expect(computeCrusadeDamage(120, 'kommando', walker, { ignoreArmor: true })).toBeGreaterThan(
      computeCrusadeDamage(120, 'kommando', walker, { ignoreArmor: false }),
    );

    // 2. Ranged Shoota generates Waaagh! Fury & tracks a moving enemy cleanly
    const shoota = run.units.find((u) => u.kind === 'shoota')!;
    shoota.pos = { x: 16, y: 20 };
    shoota.orderHold = true;
    const runner = makeEnemyUnit(run.nextId++, 'tin_trooper', { x: 20.5, y: 20 }, 1);
    runner.patrolA = { x: 20.5, y: 16 };
    runner.patrolB = { x: 20.5, y: 24 };
    run.units.push(runner);
    const runnerStartHp = runner.hp;
    for (let i = 0; i < 30; i++) stepCrusade(run, 0.05);
    expect(runner.hp).toBeLessThan(runnerStartHp);
    expect(run.fury).toBeGreaterThan(0);

    // 3. Burna Boy piercing line-flame hits MULTIPLE aligned enemies in a single burst!
    run.units = run.units.filter((u) => u.team === 'player' || u.kind === 'fortress_hq');
    const burna = {
      ...shoota,
      id: run.nextId++,
      kind: 'burna' as const,
      pos: { x: 16, y: 25 },
      range: 4.0,
      damage: 20,
      lineSplash: true,
      splashRadius: 0.9,
      attackCooldown: 0,
      orderHold: true,
    };
    const e1 = makeEnemyUnit(run.nextId++, 'tin_trooper', { x: 18, y: 25 }, 1);
    const e2 = makeEnemyUnit(run.nextId++, 'tin_trooper', { x: 19.6, y: 25 }, 1);
    run.units.push(burna, e1, e2);
    const e1Hp = e1.hp;
    const e2Hp = e2.hp;
    stepCrusade(run, 0.05);
    expect(e1.hp).toBeLessThan(e1Hp);
    expect(e2.hp).toBeLessThan(e2Hp);
    expect(run.vfx.some((v) => v.kind === 'flame_line')).toBe(true);

    // 4. War-Buggy fires while moving (never stops during moveTarget!)
    run.units = run.units.filter(
      (u) => (u.team === 'player' && u.isStructure) || u.kind === 'fortress_hq',
    );
    const buggy = {
      ...shoota,
      id: run.nextId++,
      kind: 'buggy' as const,
      pos: { x: 15, y: 43 },
      speed: 5.5,
      range: 5.8,
      damage: 22,
      fireWhileMoving: true,
      attackCooldown: 0,
      orderHold: false,
      cachedGoal: null,
      cachedWaypoint: null,
      moveTarget: { x: 25, y: 43 },
    };
    const targetDummy = makeEnemyUnit(run.nextId++, 'tin_trooper', { x: 19, y: 39.5 }, 1);
    run.units.push(buggy, targetDummy);
    const dummyHp = targetDummy.hp;
    for (let i = 0; i < 20; i++) stepCrusade(run, 0.05);
    expect(buggy.pos.x).toBeGreaterThan(19.5); // Kept moving smoothly at full speed!
    expect(targetDummy.hp).toBeLessThan(dummyHp); // Fired on the move!

    // 5. Siege Walker respects 2.4-tile minimum-range deadzone!
    run.units = run.units.filter(
      (u) => (u.team === 'player' && u.isStructure) || u.kind === 'fortress_hq',
    );
    const choppaClose = {
      ...shoota,
      id: run.nextId++,
      kind: 'choppa' as const,
      pos: { x: 20, y: 25 },
      hp: 200,
      maxHp: 200,
      damage: 1,
      range: 1.0,
      orderHold: true,
      attackCooldown: 99,
    };
    const siege = makeEnemyUnit(run.nextId++, 'siege_walker', { x: 21.1, y: 25 }, 1);
    siege.attackCooldown = 0;
    run.units.push(choppaClose, siege);
    for (let i = 0; i < 20; i++) stepCrusade(run, 0.05);
    expect(choppaClose.hp).toBe(200); // Siege Walker cannot fire inside 2.4-tile deadzone!

    // 6. Bunker pops out 2 Tin-Can Troopers when destroyed by damage!
    const bunker = makeEnemyUnit(run.nextId++, 'bunker', { x: 24, y: 25 }, 1);
    bunker.hp = 5;
    const killer = {
      ...shoota,
      id: run.nextId++,
      pos: { x: 22, y: 25 },
      damage: 50,
      attackCooldown: 0,
      attackTargetId: bunker.id,
      orderHold: true,
    };
    run.units.push(bunker, killer);
    for (let i = 0; i < 15; i++) stepCrusade(run, 0.05);
    expect(
      run.units.filter((u) => u.kind === 'tin_trooper' && u.hp > 0).length,
    ).toBeGreaterThanOrEqual(2);

    // 7. Recon Drone (isAir: true) flies cleanly over chasm tiles!
    const mw = run.map.width;
    for (let x = 15; x <= 25; x++) {
      run.map.tiles[15 * mw + x] = 'chasm';
    }
    const drone = makeEnemyUnit(run.nextId++, 'recon_drone', { x: 18, y: 14 }, 1, { x: 18, y: 17 });
    expect(drone.isAir).toBe(true);
    run.units.push(drone);
    for (let i = 0; i < 30; i++) stepCrusade(run, 0.05);
    expect(drone.pos.y).toBeGreaterThan(15.5); // Crossed chasm line!
  });
});
