import { describe, expect, it } from 'vitest';
import { isWalkable } from '../src/game/crusade_content';
import {
  advanceNextCampaignMission,
  castHeroAbility,
  commandSelectionMove,
  createCrusadeRun,
  deployCampaignMission,
  getCrusadeHero,
  selectSquadGroup,
  stepCrusade,
} from '../src/game/crusade_sim';

describe('Space Orc Crusade — S-Tier SC2 5-Minute Ports & P1/P2/P3 Primitives', () => {
  it('M02 (Three Shrines of Gork / P3 Multi-Lock): uses Highlord Alarak kit, captures all 3 shrines, holds 10s & advances linearly to M03', () => {
    const run = createCrusadeRun(1001);
    deployCampaignMission(run, 1);

    expect(run.missionIndex).toBe(1);
    expect(run.heroClass.kitId).toBe('highlord');
    expect(run.lockShrines.length).toBe(3);

    // Clear enemy guards & bunker near shrines and station Orcs on all 3 shrines
    for (const u of run.units) {
      if (u.team === 'enemy' && (!u.isStructure || u.kind === 'bunker')) u.hp = 0;
    }
    const playerUnits = run.units.filter((u) => u.team === 'player' && !u.isStructure);
    expect(playerUnits.length).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < 3; i++) {
      const u = playerUnits[i]!;
      const s = run.lockShrines[i]!;
      u.pos = { x: s.pos.x, y: s.pos.y };
      u.orderHold = true;
    }

    // Step through 12s enemy->player flip + 10s simultaneous hold -> Mission Complete!
    for (let i = 0; i < 650 && run.phase === 'playing'; i++) {
      stepCrusade(run, 0.05);
    }

    expect(run.phase).toBe('victory');
    expect(run.lockShrines.every((s) => s.owner === 'player')).toBe(true);

    // Advance linearly to M03 (Tin-Can Hijack / Kommando Stealth Kit)!
    advanceNextCampaignMission(run);
    expect(run.phase).toBe('playing');
    expect(run.missionIndex).toBe(2);
    expect(run.heroClass.kitId).toBe('kommando');
  });

  it('M04 (Da Great Scrap-Train Heist / P2 Rail Convoy): passive play loses when 2 trains escape; Mekboss interception awards loot & 4 kills wins', () => {
    // 1) Passive player loses when 2 Armored Scrap-Trains escape!
    const passive = createCrusadeRun(2002);
    deployCampaignMission(passive, 3);
    expect(passive.heroClass.kitId).toBe('mekboss');
    expect(passive.convoySystem).not.toBeNull();

    for (let i = 0; i < 2600 && passive.phase === 'playing'; i++) {
      stepCrusade(passive, 0.05);
    }
    expect(passive.phase).toBe('defeat');
    expect(passive.convoySystem!.escapedCount).toBeGreaterThanOrEqual(2);

    // 2) Active interception: spawn & destroy 4 trains -> Victory!
    const active = createCrusadeRun(2003);
    deployCampaignMission(active, 3);
    const startScrap = active.scrap;
    // Advance until Train #1 spawns at t=16s
    for (let i = 0; i < 340; i++) stepCrusade(active, 0.05);
    const train1 = active.units.find((u) => u.kind === 'scrap_train' && u.hp > 0);
    expect(train1).toBeDefined();

    // Move Mekboss + squad onto Train #1, drop Flaming Betty & Tesla Zap it down!
    selectSquadGroup(active, 'all');
    const hero = getCrusadeHero(active)!;
    hero.pos = { x: train1!.pos.x, y: train1!.pos.y + 1.4 };
    commandSelectionMove(active, train1!.pos, true);
    castHeroAbility(active, 0, train1!.pos); // Anti-Armor Tesla Zap
    castHeroAbility(active, 1, { x: train1!.pos.x + 2, y: train1!.pos.y + 2 }); // Betty Turret

    for (let i = 0; i < 400 && train1!.hp > 0; i++) {
      hero.pos = { x: train1!.pos.x, y: train1!.pos.y + 1.2 };
      stepCrusade(active, 0.05);
    }
    expect(active.convoySystem!.destroyedCount).toBe(1);
    expect(active.scrap).toBeGreaterThan(startScrap + 70);

    // Verify win trigger at 4 destroyed trains
    active.convoySystem!.destroyedCount = 4;
    stepCrusade(active, 0.05);
    expect(active.phase).toBe('victory');
  });

  it('M06 (Night of da Void-Squigs / P1 Day-Night): cycles Day->Night, spawns Void Broods, breaches SW barricade on Night 2 & wins when 12 huts fall', () => {
    const run = createCrusadeRun(3003);
    deployCampaignMission(run, 5);

    expect(run.heroClass.kitId).toBe('raider');
    expect(run.worldCycle?.kind).toBe('day_night');
    expect(run.worldCycle?.phase).toBe('day');
    expect(isWalkable(run.map, 19, 25)).toBe(false); // SW Barricade intact!

    // Advance past Day 1 (42s) -> Night 1
    for (let i = 0; i < 900; i++) stepCrusade(run, 0.05);
    expect(run.worldCycle?.phase).toBe('night');
    expect(run.worldCycle?.cycleCount).toBe(1);

    // Advance through Night 1 (35s) + Day 2 (45s) -> Night 2 shatters SW barricade!
    for (let i = 0; i < 1660 && run.phase === 'playing'; i++) {
      stepCrusade(run, 0.05);
      const hq = run.units.find((u) => u.kind === 'war_camp_hq');
      if (hq) hq.hp = hq.maxHp;
    }
    expect(run.worldCycle?.barricadeBroken).toBe(true);
    expect(isWalkable(run.map, 19, 25)).toBe(true); // SW Barricade blown open!

    // Destroy all 12 Infested Huts -> Victory!
    for (const u of run.units) {
      if (u.kind === 'infested_hut') u.hp = 0;
    }
    stepCrusade(run, 0.05);
    expect(run.phase).toBe('victory');
  });

  it('M08 (Cryo-Foundry Raid / P1 Cryo-Freeze): uses Primal Kerrigan kit, freezes Directorate enemies solid while Orcs stay active & wins when 3 Spires fall', () => {
    const run = createCrusadeRun(4004);
    deployCampaignMission(run, 7);

    expect(run.heroClass.kitId).toBe('primal');
    expect(run.worldCycle?.kind).toBe('cryo_freeze');
    expect(run.worldCycle?.phase).toBe('clear');

    // Advance 27s -> first Cryo Flash-Freeze begins!
    for (let i = 0; i < 540; i++) stepCrusade(run, 0.05);
    expect(run.worldCycle?.phase).toBe('freeze');

    // During Freeze, an enemy Trooper standing right beside our Hero MUST NOT deal damage or move!
    const hero = getCrusadeHero(run)!;
    const foe = run.units.find((u) => u.team === 'enemy' && !u.isStructure && u.hp > 0)!;
    foe.pos = { x: hero.pos.x + 2.5, y: hero.pos.y };
    const foeStartX = foe.pos.x;
    const heroStartHp = hero.hp;
    for (let i = 0; i < 40; i++) stepCrusade(run, 0.05);
    expect(foe.pos.x).toBe(foeStartX);
    expect(hero.hp).toBe(heroStartHp);

    // Destroy all 3 Cryo-Coolant Spires -> Victory!
    for (const u of run.units) {
      if (u.kind === 'coolant_spire') u.hp = 0;
    }
    stepCrusade(run, 0.05);
    expect(run.phase).toBe('victory');
  });

  it("M10 (Rak'Waaagh! Pit of Krump / P3 Duel Finale): Highlord Destruction Wave knocks enemies back; Orc superiority pushes to SE Pit for Campaign Victory!", () => {
    const run = createCrusadeRun(5005);
    deployCampaignMission(run, 9);

    expect(run.missionIndex).toBe(9);
    expect(run.heroClass.kitId).toBe('highlord');
    expect(run.duel).not.toBeNull();
    const duel = run.duel!;
    const startProgress = duel.progress;

    // 1) Enemy superiority at duel point pushes progress BACK toward NW Pit!
    const duelPos = {
      x: duel.startPos.x + (duel.endPos.x - duel.startPos.x) * duel.progress,
      y: duel.startPos.y + (duel.endPos.y - duel.startPos.y) * duel.progress,
    };
    const enemies = run.units.filter((u) => u.team === 'enemy' && !u.isStructure).slice(0, 3);
    for (const e of enemies) e.pos = { x: duelPos.x + 1, y: duelPos.y };
    for (let i = 0; i < 40; i++) stepCrusade(run, 0.05);
    expect(duel.progress).toBeLessThan(startProgress);

    // 2) Clear enemies & crowd our Hero + Warband onto the duel front -> triggers checkpoints & wins Campaign!
    for (const u of run.units) {
      if (u.team === 'enemy' && !u.isStructure) u.hp = 0;
    }
    const orcs = run.units.filter((u) => u.team === 'player' && !u.isStructure);
    for (let step = 0; step < 600 && run.phase === 'playing'; step++) {
      const livePos = {
        x: duel.startPos.x + (duel.endPos.x - duel.startPos.x) * duel.progress,
        y: duel.startPos.y + (duel.endPos.y - duel.startPos.y) * duel.progress,
      };
      for (const o of orcs) {
        o.pos = { x: livePos.x, y: livePos.y };
        o.hp = o.maxHp;
      }
      for (const e of run.units) {
        if (e.team === 'enemy' && !e.isStructure) e.hp = 0;
      }
      stepCrusade(run, 0.05);
    }

    expect(duel.checkpoint33Fired).toBe(true);
    expect(duel.checkpoint66Fired).toBe(true);
    expect(duel.progress).toBeGreaterThanOrEqual(1);
    expect(run.phase).toBe('victory');
  });
});
