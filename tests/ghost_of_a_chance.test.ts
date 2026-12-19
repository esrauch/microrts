import { describe, expect, it } from 'vitest';
import { walkable } from '../src/game/map';
import {
  getDominatedUnit,
  getHero,
  getHeroCombatProfile,
  issueMissionCommand,
  stepMission,
} from '../src/game/mission_sim';
import { launchMission, MISSION_CATALOG } from '../src/game/missions';
import type { MissionState } from '../src/game/mission_types';

function stepFor(m: MissionState, seconds: number): void {
  for (let t = 0; t < seconds; t += 0.05) stepMission(m, 0.05);
}

describe('Mission 2: Ghost of a Chance & Multi-Mission Catalog', () => {
  it('registers both Breakout and Ghost of a Chance in MISSION_CATALOG with distinct themes and hero kits', () => {
    const ids = MISSION_CATALOG.map((c) => c.id);
    expect(ids).toContain('breakout');
    expect(ids).toContain('ghost_of_a_chance');

    const m1 = launchMission('breakout', 'standard');
    const m2 = launchMission('ghost_of_a_chance', 'standard');
    expect(m1.theme).toBe('volcanic');
    expect(m1.heroKit).toBe('tosh');
    expect(m1.hasWaves).toBe(true);
    expect(m2.theme).toBe('orbital');
    expect(m2.heroKit).toBe('nova');
    expect(m2.hasWaves).toBe(false);
    expect(m2.sections.length).toBe(3);
    expect(m2.spectresTotal).toBe(10);
    expect(getHero(m2)?.maxHp).toBe(250);
    expect(getHeroCombatProfile(m2).damage).toBe(30);
    expect(getHeroCombatProfile(m2).attackCooldown).toBe(1.4);
  });

  it('one-shots enemy Spectres with Nova Snipe (125 dmg) and cancels channeled Enemy Spectre Nukes', () => {
    const m = launchMission('ghost_of_a_chance', 'standard');
    const hero = getHero(m)!;
    const spectre = m.units.find(
      (u) => u.side === 'enemy' && u.kind === 'spectre' && u.sectionIndex === 0,
    )!;
    const marine = m.units.find(
      (u) => u.side === 'player' && u.kind === 'marine' && u.sectionIndex === 0,
    )!;

    // Move a healthy non-cloaked player Marine into the Spectre's sight -> triggers Enemy Tactical Nuke!
    spectre.specialCd = 0;
    marine.hp = 200;
    marine.maxHp = 200;
    marine.x = spectre.x - 4.0;
    marine.y = spectre.y;
    stepMission(m, 0.05);
    const enemyNuke = m.pendingStrikes.find((s) => s.kind === 'nuke' && s.attackerSide === 'enemy');
    expect(enemyNuke).toBeTruthy();

    // Nova Snipes (Q) the Spectre -> instant 125 dmg kill & cancels the channeled Enemy Nuke!
    hero.x = spectre.x - 6.0;
    hero.y = spectre.y;
    expect(
      issueMissionCommand(m, {
        type: 'castSpell',
        slot: 0,
        x: spectre.x,
        y: spectre.y,
        targetId: spectre.id,
      }),
    ).toBe(true);
    expect(spectre.hp).toBe(0);
    expect(m.spectresKilled).toBe(1);

    stepMission(m, 0.05);
    expect(m.pendingStrikes.some((s) => s.attackerSide === 'enemy')).toBe(false);
  });

  it('dominates one unit at a time, releases the prior unit, and fires Yamato Cannon via Squad Order on Jackson’s Revenge', () => {
    const m = launchMission('ghost_of_a_chance', 'standard');
    const hero = getHero(m)!;
    const tank = m.units.find(
      (u) => u.side === 'enemy' && u.kind === 'siege_tank' && u.sectionIndex === 0,
    )!;
    const bc = m.units.find(
      (u) => u.side === 'enemy' && u.label === "Jackson's Revenge" && u.sectionIndex === 0,
    )!;
    const turret = m.units.find(
      (u) =>
        u.side === 'enemy' &&
        u.kind === 'turret' &&
        u.sectionIndex === 0 &&
        Math.hypot(u.x - bc.x, u.y - bc.y) < 10,
    )!;

    // Dominate Siege Tank
    hero.x = tank.x - 5.0;
    hero.y = tank.y;
    expect(
      issueMissionCommand(m, { type: 'castDomination', x: tank.x, y: tank.y, targetId: tank.id }),
    ).toBe(true);
    expect(tank.side).toBe('player');
    expect(tank.dominated).toBe(true);
    expect(getDominatedUnit(m)?.id).toBe(tank.id);

    // Wait cooldown & Dominate Jackson's Revenge -> releases Siege Tank back to enemy!
    m.hero.cooldowns[1] = 0;
    m.hero.energy = 150;
    hero.x = bc.x + 5.0;
    hero.y = bc.y;
    expect(
      issueMissionCommand(m, { type: 'castDomination', x: bc.x, y: bc.y, targetId: bc.id }),
    ).toBe(true);
    expect(tank.side).toBe('enemy');
    expect(tank.dominated).toBe(false);
    expect(bc.side).toBe('player');
    expect(bc.dominated).toBe(true);

    // Issue Squad Order (E) on nearby Turret -> fires 240-dmg Yamato Cannon!
    const turretHp0 = turret.hp;
    expect(
      issueMissionCommand(m, {
        type: 'castSpell',
        slot: 2,
        x: turret.x,
        y: turret.y,
        targetId: turret.id,
      }),
    ).toBe(true);
    expect(turret.hp).toBe(Math.max(0, turretHp0 - 240));
    expect(bc.specialCd).toBeGreaterThan(10);
  });

  it('opens security gates, drops Section 2 reinforcements, carries over Nuke Silo charges, frees Caged Thor, and completes all 3 sections', () => {
    const m = launchMission('ghost_of_a_chance', 'standard');

    // 1. Security Gate 1 is blocked until Gate Control 1 is destroyed
    const gate1 = m.gates.find((g) => g.id === 'gate_1')!;
    const gateTile = gate1.tiles[0]!;
    expect(gate1.open).toBe(false);
    expect(walkable(m.map, gateTile.x + 0.5, gateTile.y + 0.5)).toBe(false);

    const gc1 = m.units.find((u) => u.gateId === 'gate_1')!;
    const hero = getHero(m)!;
    hero.x = gc1.x - 3.0;
    hero.y = gc1.y;
    gc1.hp = 10;
    expect(issueMissionCommand(m, { type: 'attackTarget', targetId: gc1.id })).toBe(true);
    stepMission(m, 0.1);
    expect(gate1.open).toBe(true);
    expect(walkable(m.map, gateTile.x + 0.5, gateTile.y + 0.5)).toBe(true);

    // 2. Destroying Jorium Stockpile transitions cleanly to Section 2 (solo Nova!)
    const jorium = m.units.find((u) => u.label === 'Jorium Stockpile')!;
    jorium.hp = 0;
    stepMission(m, 0.05);
    expect(m.sectionIndex).toBe(1);
    expect(m.checkpoint?.label).toContain('Section 2');
    expect(getHero(m)!.sectionIndex).toBe(1);

    // 3. Dominating Section 2 LZ Raven + clearing LZ Marines triggers Reaper/Tank/Raven drop!
    const lzRaven = m.units.find(
      (u) => u.side === 'enemy' && u.kind === 'raven' && u.zoneTag === 'sec2_lz',
    )!;
    const heroSec2 = getHero(m)!;
    heroSec2.x = lzRaven.x - 4.0;
    heroSec2.y = lzRaven.y;
    expect(
      issueMissionCommand(m, {
        type: 'castDomination',
        x: lzRaven.x,
        y: lzRaven.y,
        targetId: lzRaven.id,
      }),
    ).toBe(true);
    for (const u of m.units) {
      if (u.side === 'enemy' && u.zoneTag === 'sec2_lz') u.hp = 0;
    }
    stepMission(m, 0.05);
    expect(m.reinforcementZones[0]!.triggered).toBe(true);
    expect(m.units.some((u) => u.side === 'player' && u.kind === 'reaper')).toBe(true);
    expect(m.units.some((u) => u.side === 'player' && u.kind === 'siege_tank')).toBe(true);

    // 4. Capturing Nuke Silo #1 grants +2 Nukes, which carry over into Section 3!
    const silo1 = m.silos.find((s) => s.id === 'silo_1')!;
    for (const u of m.units) {
      if (
        u.side === 'enemy' &&
        u.sectionIndex === 1 &&
        Math.hypot(u.x - silo1.x, u.y - silo1.y) <= 6
      ) {
        u.hp = 0;
      }
    }
    heroSec2.x = silo1.x;
    heroSec2.y = silo1.y;
    stepMission(m, 0.05);
    expect(silo1.captured).toBe(true);
    expect(m.hero.unlockedSlots[3]).toBe(true);
    expect(m.hero.nukeCharges).toBe(2);

    // Advance to Section 3 -> keeps the 2 unused Nukes and deploys Vikings & Banshees!
    const terrazine = m.units.find((u) => u.label === 'Terrazine Tank')!;
    terrazine.hp = 0;
    stepMission(m, 0.05);
    expect(m.sectionIndex).toBe(2);
    expect(m.hero.nukeCharges).toBe(2);
    expect(m.units.some((u) => u.side === 'player' && u.kind === 'viking')).toBe(true);
    expect(m.units.some((u) => u.side === 'player' && u.kind === 'banshee')).toBe(true);

    // 5. Destroying Containment Debris awakens the Caged Thor
    const debris = m.units.find((u) => u.kind === 'debris')!;
    const cagedThor = m.units.find((u) => u.label === 'Caged Thor')!;
    expect(cagedThor.caged).toBe(true);
    const heroSec3 = getHero(m)!;
    heroSec3.x = debris.x - 3.0;
    heroSec3.y = debris.y;
    debris.hp = 10;
    expect(issueMissionCommand(m, { type: 'attackTarget', targetId: debris.id })).toBe(true);
    stepMission(m, 0.1);
    expect(cagedThor.caged).toBe(false);

    // 6. Calling Tactical Nuke (R) from the NW stealth pocket (outside Turret 8.4 detection!) destroys Psi-Indoctrinator!
    const psi = m.units.find((u) => u.label === 'Psi-Indoctrinator')!;
    heroSec3.x = 76.5;
    heroSec3.y = 14.0;
    const psiHp0 = psi.hp;
    expect(issueMissionCommand(m, { type: 'castSpell', slot: 3, x: psi.x, y: psi.y })).toBe(true);
    expect(m.hero.nukeCharges).toBe(1);
    stepFor(m, 4.7);
    expect(m.hero.detected).toBe(false);
    expect(psi.hp).toBeLessThanOrEqual(Math.max(0, psiHp0 - 900));
    if (psi.hp > 0) {
      psi.hp = 0;
      stepMission(m, 0.05);
    }
    expect(m.outcome).toBe('victory');
  });
});
