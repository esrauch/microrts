import { describe, expect, it } from 'vitest';
import { isWalkable } from '../src/game/crusade_content';
import { createDefaultCrusadeMeta } from '../src/game/crusade_meta';
import {
  castHeroAbility,
  commandSelectionMove,
  createCrusadeRun,
  getCrusadeHero,
  pickCrusadeBlessing,
  selectCrusadeHero,
  selectSquadGroup,
  setSelectedNextMission,
  setSelectedStartMission,
  stepCrusade,
} from '../src/game/crusade_sim';

describe('Space Orc Crusade — S-Tier SC2 5-Minute Ports & P1/P2/P3 Primitives', () => {
  it('Mission 5 (Three Shrines of Gork / P3 Multi-Lock): captures all 3 shrines, holds 10s & wins into Act 2 branch picker', () => {
    const meta = createDefaultCrusadeMeta();
    const run = createCrusadeRun(meta, 1001);
    setSelectedStartMission(run, 5);
    selectCrusadeHero(run, meta, 0);

    expect(run.missionIndex).toBe(5);
    expect(run.actIndex).toBe(0);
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

    // Step through 12s enemy->player flip + 10s simultaneous hold -> Act 1 Intermission!
    for (let i = 0; i < 650 && run.phase === 'playing'; i++) {
      stepCrusade(run, meta, 0.05);
    }

    expect(run.phase).toBe('intermission');
    expect(run.lockShrines.every((s) => s.owner === 'player')).toBe(true);

    // Choose Branch B for Act 2 (Mission 6: Da Great Scrap-Train Heist) & pick blessing!
    setSelectedNextMission(run, 6);
    expect(pickCrusadeBlessing(run, meta, 0)).toBe(true);
    expect(run.missionIndex).toBe(6);
    expect(run.actIndex).toBe(1);
  });

  it('Mission 6 (Da Great Scrap-Train Heist / P2 Rail Convoy): passive play loses when 2 trains escape; intercepting awards loot & 4 kills wins', () => {
    // 1) Passive player loses when 2 Armored Scrap-Trains escape!
    const meta = createDefaultCrusadeMeta();
    const passive = createCrusadeRun(meta, 2002);
    selectCrusadeHero(passive, meta, 0, 6);
    expect(passive.convoySystem).not.toBeNull();

    for (let i = 0; i < 2600 && passive.phase === 'playing'; i++) {
      stepCrusade(passive, meta, 0.05);
    }
    expect(passive.phase).toBe('defeat');
    expect(passive.convoySystem!.escapedCount).toBeGreaterThanOrEqual(2);

    // 2) Active interception: spawn & destroy 4 trains -> Intermission victory!
    const active = createCrusadeRun(meta, 2003);
    selectCrusadeHero(active, meta, 0, 6);
    const startScrap = active.scrap;
    // Advance until Train #1 spawns at t=16s
    for (let i = 0; i < 340; i++) stepCrusade(active, meta, 0.05);
    const train1 = active.units.find((u) => u.kind === 'scrap_train' && u.hp > 0);
    expect(train1).toBeDefined();

    // Move Hero + squad onto Train #1 and focus it down!
    selectSquadGroup(active, 'all');
    const hero = getCrusadeHero(active)!;
    hero.pos = { x: train1!.pos.x, y: train1!.pos.y + 1.4 };
    commandSelectionMove(active, train1!.pos, true);
    castHeroAbility(active, meta, 0, train1!.pos);
    castHeroAbility(active, meta, 1);

    for (let i = 0; i < 400 && train1!.hp > 0; i++) {
      hero.pos = { x: train1!.pos.x, y: train1!.pos.y + 1.2 };
      stepCrusade(active, meta, 0.05);
    }
    expect(active.convoySystem!.destroyedCount).toBe(1);
    expect(active.scrap).toBeGreaterThan(startScrap + 70);

    // Verify win trigger at 4 destroyed trains
    active.convoySystem!.destroyedCount = 4;
    stepCrusade(active, meta, 0.05);
    expect(active.phase).toBe('intermission');
  });

  it('Mission 7 (Night of da Void-Squigs / P1 Day-Night): cycles Day->Night, spawns Void Broods, breaches SW barricade on Night 2 & wins when 12 huts fall', () => {
    const meta = createDefaultCrusadeMeta();
    const run = createCrusadeRun(meta, 3003);
    selectCrusadeHero(run, meta, 0, 7);

    expect(run.worldCycle?.kind).toBe('day_night');
    expect(run.worldCycle?.phase).toBe('day');
    expect(isWalkable(run.map, 19, 25)).toBe(false); // SW Barricade intact!

    // Advance past Day 1 (42s) -> Night 1
    for (let i = 0; i < 900; i++) stepCrusade(run, meta, 0.05);
    expect(run.worldCycle?.phase).toBe('night');
    expect(run.worldCycle?.cycleCount).toBe(1);

    // Advance through Night 1 (35s) + Day 2 (45s) -> Night 2 shatters SW barricade!
    for (let i = 0; i < 1660 && run.phase === 'playing'; i++) {
      stepCrusade(run, meta, 0.05);
      // Keep HQ healthy during long idle cycle verification
      const hq = run.units.find((u) => u.kind === 'war_camp_hq');
      if (hq) hq.hp = hq.maxHp;
    }
    expect(run.worldCycle?.barricadeBroken).toBe(true);
    expect(isWalkable(run.map, 19, 25)).toBe(true); // SW Barricade blown open!

    // Destroy all 12 Infested Huts -> Intermission victory!
    for (const u of run.units) {
      if (u.kind === 'infested_hut') u.hp = 0;
    }
    stepCrusade(run, meta, 0.05);
    expect(run.phase).toBe('intermission');
  });

  it('Mission 8 (Cryo-Foundry Raid / P1 Cryo-Freeze): freezes Directorate enemies solid while Orcs stay active & wins when 3 Spires fall', () => {
    const meta = createDefaultCrusadeMeta();
    const run = createCrusadeRun(meta, 4004);
    selectCrusadeHero(run, meta, 0, 8);

    expect(run.worldCycle?.kind).toBe('cryo_freeze');
    expect(run.worldCycle?.phase).toBe('clear');

    // Advance 27s -> first Cryo Flash-Freeze begins!
    for (let i = 0; i < 540; i++) stepCrusade(run, meta, 0.05);
    expect(run.worldCycle?.phase).toBe('freeze');

    // During Freeze, an enemy Trooper standing right beside our Hero MUST NOT deal damage or move!
    const hero = getCrusadeHero(run)!;
    const foe = run.units.find((u) => u.team === 'enemy' && !u.isStructure && u.hp > 0)!;
    foe.pos = { x: hero.pos.x + 2.5, y: hero.pos.y };
    const foeStartX = foe.pos.x;
    const heroStartHp = hero.hp;
    for (let i = 0; i < 40; i++) stepCrusade(run, meta, 0.05);
    expect(foe.pos.x).toBe(foeStartX);
    expect(hero.hp).toBe(heroStartHp);

    // Destroy all 3 Cryo-Coolant Spires -> Intermission victory!
    for (const u of run.units) {
      if (u.kind === 'coolant_spire') u.hp = 0;
    }
    stepCrusade(run, meta, 0.05);
    expect(run.phase).toBe('intermission');
  });

  it("Mission 9 (Rak'Waaagh! Pit of Krump / P3 Duel Finale): enemy superiority pushes back; Orc superiority pushes to SE Pit for full Crusade Victory!", () => {
    const meta = createDefaultCrusadeMeta();
    const run = createCrusadeRun(meta, 5005);
    selectCrusadeHero(run, meta, 0, 9);

    expect(run.actIndex).toBe(4);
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
    for (let i = 0; i < 40; i++) stepCrusade(run, meta, 0.05);
    expect(duel.progress).toBeLessThan(startProgress);

    // 2) Clear enemies & crowd our Hero + Warband onto the duel front -> triggers checkpoints & wins full Crusade!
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
      // Keep newly spawned checkpoint enemies cleared so we test the push & checkpoints cleanly
      for (const e of run.units) {
        if (e.team === 'enemy' && !e.isStructure) e.hp = 0;
      }
      stepCrusade(run, meta, 0.05);
    }

    expect(duel.checkpoint33Fired).toBe(true);
    expect(duel.checkpoint66Fired).toBe(true);
    expect(duel.progress).toBeGreaterThanOrEqual(1);
    expect(run.phase).toBe('victory'); // Act 5B Finale completes the Crusade!
  });
});
