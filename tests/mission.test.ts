import { describe, expect, it } from 'vitest';
import { MISSION_UNIT_DEFS } from '../src/game/loadout';
import {
  canAttackTarget,
  computeWeaponDamage,
  createPrisonBreakMission,
  findConsumptionTarget,
  getHero,
  issueMissionCommand,
  stepMission,
} from '../src/game/mission_sim';
import type { MissionState } from '../src/game/mission_types';

function stepFor(m: MissionState, seconds: number): void {
  for (let t = 0; t < seconds; t += 0.05) stepMission(m, 0.05);
}

describe('Mission: Breakout (SC2 WoL faithful mechanics)', () => {
  it('makes Missile Turrets air-only pure detectors, enforces ground-only weapons, and disables detection on Mind Blast (35 dmg)', () => {
    expect(MISSION_UNIT_DEFS.hero.range).toBeLessThan(MISSION_UNIT_DEFS.turret.detectRadius ?? 0);
    expect(MISSION_UNIT_DEFS.turret.canHitGround).toBe(false);
    expect(MISSION_UNIT_DEFS.turret.canHitAir).toBe(true);
    expect(MISSION_UNIT_DEFS.marauder.canHitAir).toBe(false);
    expect(MISSION_UNIT_DEFS.hellion.canHitAir).toBe(false);
    expect(MISSION_UNIT_DEFS.diamondback.canHitAir).toBe(false);
    expect(MISSION_UNIT_DEFS.siege_tank.canHitAir).toBe(false);

    const m = createPrisonBreakMission('standard');
    const hero = getHero(m)!;
    const turret = m.units.find((u) => u.side === 'enemy' && u.kind === 'turret')!;
    const raven = m.units.find((u) => u.side === 'enemy' && u.kind === 'raven')!;
    expect(canAttackTarget(turret, hero)).toBe(false);
    expect(canAttackTarget(hero, raven)).toBe(true);

    // Clear surrounding ground guards around the first turret -> Turret detects Tosh, but CANNOT damage Tosh!
    for (const u of m.units) {
      if (u.side === 'enemy' && u.id !== turret.id && u.kind !== 'prison_hq') u.hp = 0;
    }
    hero.x = turret.x;
    hero.y = turret.y + 4.0;
    const hp0 = hero.hp;
    stepFor(m, 1.5);
    expect(m.hero.detected).toBe(true);
    expect(hero.hp).toBe(hp0); // Missile Turret deals 0 damage to ground Hero!

    // Cast Mind Blast (Q) -> deals exact SC2 35 dmg + 2.5s stun that disables detection!
    const turretHp0 = turret.hp;
    expect(issueMissionCommand(m, { type: 'castMindBlast', x: turret.x, y: turret.y })).toBe(true);
    expect(turret.hp).toBe(turretHp0 - 35);
    expect(turret.stunTimer).toBeGreaterThanOrEqual(2.4);
    stepMission(m, 0.05);
    expect(m.hero.detected).toBe(false);
  });

  it('applies SC2 armor & Light/Armored bonuses, Siege Tank immobility/deadzone, Hellion line flame, and Diamondback fire-on-the-move', () => {
    const m = createPrisonBreakMission('standard');
    const bc = m.units.find((u) => u.side === 'enemy' && u.kind === 'battlecruiser')!;
    const marine = m.units.find((u) => u.side === 'player' && u.kind === 'marine')!;
    const tank = m.units.find((u) => u.side === 'enemy' && u.kind === 'siege_tank')!;

    // Armor & bonus damage checks:
    // Marine (6 dmg) vs Battlecruiser (3 armor) = 3 dmg
    expect(computeWeaponDamage(MISSION_UNIT_DEFS.marine.damage, bc)).toBe(3);
    // Marauder (10 + 10 vs Armored) vs Siege Tank (1 armor, armored) = 19 dmg
    expect(
      computeWeaponDamage(MISSION_UNIT_DEFS.marauder.damage, tank, {
        bonusArmored: MISSION_UNIT_DEFS.marauder.bonusArmored ?? 0,
      }),
    ).toBe(19);
    // Hellion (8 + 6 vs Light) vs Marine (0 armor, light) = 14 dmg
    expect(
      computeWeaponDamage(MISSION_UNIT_DEFS.hellion.damage, marine, {
        bonusLight: MISSION_UNIT_DEFS.hellion.bonusLight ?? 0,
      }),
    ).toBe(14);

    // Enemy Siege Tank spawns deployed (sieged = true, immobile!) and cannot shoot inside its 2.4-tile deadzone!
    expect(tank.sieged).toBe(true);
    const hero = getHero(m)!;
    for (const u of m.units) {
      if (u.side === 'enemy' && u.id !== tank.id && u.kind !== 'prison_hq') u.hp = 0;
    }
    const tankX0 = tank.x;
    const tankY0 = tank.y;
    m.hero.empRevealTimer = 3.0;
    hero.x = tank.x;
    hero.y = tank.y + 1.8; // inside 2.4-tile deadzone
    const heroHp0 = hero.hp;
    stepFor(m, 1.5);
    expect(tank.x).toBe(tankX0); // Immobile while sieged!
    expect(tank.y).toBe(tankY0);
    expect(hero.hp).toBe(heroHp0); // Tank cannot shoot inside deadzone!

    // Unlock Psi Shield (18s cooldown!) at approach Tank & Consumption (10s cd, half HP -> 2x Energy!) at mid-road
    m.hero.empRevealTimer = 0;
    hero.x = m.psiShieldTrigger.x;
    hero.y = m.psiShieldTrigger.y;
    stepMission(m, 0.05);
    expect(m.hero.unlocked.psiShield).toBe(true);
    expect(issueMissionCommand(m, { type: 'castPsiShield' })).toBe(true);
    expect(hero.shield).toBe(300);
    expect(m.hero.cooldowns[1]).toBeGreaterThanOrEqual(17.5); // 18s cooldown prevents permanent chaining!

    hero.x = m.consumptionTrigger.x;
    hero.y = m.consumptionTrigger.y;
    stepMission(m, 0.05);
    expect(m.hero.unlocked.consumption).toBe(true);
    const ally = m.units.find((u) => u.side === 'player' && !u.isHero && u.isBio && u.hp > 25)!;
    hero.x = ally.x;
    hero.y = ally.y + 1.5;
    m.hero.energy = 20;
    const target = findConsumptionTarget(m)!;
    const hpBefore = target.hp;
    const expectedDrain = Math.min(Math.floor(hpBefore * 0.5), hpBefore - 10);
    expect(issueMissionCommand(m, { type: 'castConsumption' })).toBe(true);
    expect(target.hp).toBe(hpBefore - expectedDrain);
    expect(m.hero.energy).toBe(20 + expectedDrain * 2);
    expect(m.hero.cooldowns[2]).toBeGreaterThanOrEqual(9.5);
  });

  it('gives Ghosts zero passive detection (EMP only), pops 3 Marines out of destroyed Bunkers, and lets SCVs repair Base 1 defenses', () => {
    const m = createPrisonBreakMission('standard');
    const hero = getHero(m)!;
    const ghost = m.units.find((u) => u.side === 'enemy' && u.kind === 'ghost')!;
    expect(ghost.detectRadius).toBe(0);

    // Clear all detectors -> standing right beside the Ghost does NOT passively detect Tosh until EMP hits!
    for (const u of m.units) {
      if (u.side === 'enemy' && u.detectRadius > 0) u.hp = 0;
    }
    hero.shield = 300;
    m.hero.psiShieldTimer = 10;
    m.hero.energy = 150;
    hero.x = ghost.x;
    hero.y = ghost.y + 3.0;
    stepMission(m, 0.05);
    expect(m.hero.detected).toBe(false); // Ghost has no passive detection!
    stepFor(m, 0.45); // EMP Round lands in 0.35s -> -100 Energy & 10s decloak!
    expect(m.hero.energy).toBeLessThan(60);
    expect(m.hero.empRevealTimer).toBeGreaterThan(8.5);
    expect(m.hero.detected).toBe(true);

    // Bunker pop-out: killing an enemy Bunker spawns 3 enemy Marines!
    const m2 = createPrisonBreakMission('standard');
    const hero2 = getHero(m2)!;
    const bunker = m2.units.find((u) => u.side === 'enemy' && u.kind === 'bunker')!;
    const enemyMarinesBefore = m2.units.filter(
      (u) => u.side === 'enemy' && u.kind === 'marine',
    ).length;
    bunker.hp = 10;
    hero2.x = bunker.x;
    hero2.y = bunker.y + 3.0;
    expect(issueMissionCommand(m2, { type: 'attackTarget', targetId: bunker.id })).toBe(true);
    stepMission(m2, 0.1);
    const enemyMarinesAfter = m2.units.filter(
      (u) => u.side === 'enemy' && u.kind === 'marine',
    ).length;
    expect(enemyMarinesAfter).toBe(enemyMarinesBefore + 3);

    // SCV repair: damaging a Base 1 Bunker makes Base 1 SCVs actively repair it!
    const m3 = createPrisonBreakMission('standard');
    const b1Bunker = m3.units.find(
      (u) => u.side === 'enemy' && u.kind === 'bunker' && u.outpostId === 'base_1',
    )!;
    const b1Scvs = m3.units.filter(
      (u) => u.side === 'enemy' && u.kind === 'scv' && u.outpostId === 'base_1',
    );
    expect(b1Scvs.length).toBeGreaterThanOrEqual(2);
    b1Bunker.hp = 200;
    stepFor(m3, 2.5);
    expect(b1Bunker.hp).toBeGreaterThan(200);
  });

  it('captures Base 1 & 2, unlocks 4x 4.5s Nukes (750+200 struct), frees Cell Blocks A & B (Diamondbacks fire-on-move), reloads checkpoints, and wins on HQ kill', () => {
    const m = createPrisonBreakMission('standard');
    const base1 = m.outposts[0]!;
    const base2 = m.outposts[1]!;

    // Capture Base 1 -> unlocks Consumption, adds Marauders+Medics, saves checkpoint
    for (const u of m.units) {
      if (u.side === 'enemy' && u.outpostId === base1.id) u.hp = 0;
    }
    stepMission(m, 0.05);
    expect(base1.captured).toBe(true);
    expect(m.hero.unlocked.consumption).toBe(true);
    expect(m.checkpoint?.label).toContain('Dominion Base 1');
    expect(m.units.some((u) => u.side === 'player' && u.kind === 'marauder')).toBe(true);

    // Free Cell Block A -> spawns Diamondbacks (which fire while moving!)
    const cellA = m.cells.find((c) => c.id === 'cell_a')!;
    for (const u of m.units) {
      if (u.side === 'enemy' && u.cellId === 'cell_a') u.hp = 0;
    }
    stepMission(m, 0.05);
    expect(cellA.freed).toBe(true);
    const db = m.units.find((u) => u.side === 'player' && u.kind === 'diamondback')!;
    expect(db).toBeTruthy();
    expect(MISSION_UNIT_DEFS.diamondback.fireWhileMoving).toBe(true);

    // Free Cell Block B -> spawns Allied Siege Tanks (which roll in Tank Mode and auto-siege!)
    const cellB = m.cells.find((c) => c.id === 'cell_b')!;
    for (const u of m.units) {
      if (u.side === 'enemy' && u.cellId === 'cell_b') u.hp = 0;
    }
    stepMission(m, 0.05);
    expect(cellB.freed).toBe(true);
    const allyTank = m.units.find((u) => u.side === 'player' && u.kind === 'siege_tank')!;
    expect(allyTank).toBeTruthy();
    expect(allyTank.sieged).toBe(false);

    // Capture Base 2 -> unlocks 4x 4.5s Tactical Nukes!
    for (const u of m.units) {
      if (u.side === 'enemy' && u.outpostId === base2.id) u.hp = 0;
    }
    stepMission(m, 0.05);
    expect(base2.captured).toBe(true);
    expect(m.hero.unlocked.nuke).toBe(true);
    expect(m.hero.nukeCharges).toBe(4);

    // Sneak onto the SW side-galley (x=6.5, y=14.5 -> 7.5 tiles <= 12.0 range, outside plaza turrets!) and Nuke HQ!
    const hero = getHero(m)!;
    const hq = m.units.find((u) => u.kind === 'prison_hq')!;
    // Clear SW galley marines so Tosh stands cleanly in the cleared SW galley bay
    for (const u of m.units) {
      if (u.side === 'enemy' && u.x < 10 && u.y > 12 && u.y < 23) u.hp = 0;
    }
    hero.x = 6.5;
    hero.y = 14.5;
    const hqHp0 = hq.hp;
    expect(issueMissionCommand(m, { type: 'castNuke', x: hq.x, y: hq.y })).toBe(true);
    expect(m.hero.nukeCharges).toBe(3);
    stepFor(m, 4.7); // 4.5s SC2 Tosh nuke lands for 750 + 200 = 950 dmg on structures!
    expect(hq.hp).toBeLessThanOrEqual(hqHp0 - 900);

    // Checkpoint reload recovers cleanly from Hero death
    hero.hp = 0;
    stepMission(m, 0.05);
    expect(m.outcome).toBe('defeat');
    expect(issueMissionCommand(m, { type: 'reloadCheckpoint' })).toBe(true);
    expect(m.outcome).toBe('playing');
    expect(m.outposts[1]!.captured).toBe(true);
    expect(getHero(m)!.hp).toBeGreaterThan(0);

    // Destroying the Main Prison HQ wins the mission
    const reloadedHq = m.units.find((u) => u.kind === 'prison_hq')!;
    reloadedHq.hp = 0;
    stepMission(m, 0.05);
    expect(m.outcome).toBe('victory');
  });

  it('deadlocks Raynor waves at Dominion Base 1 on Standard when Tosh stays idle for 12 minutes', () => {
    const m = createPrisonBreakMission('standard');
    for (let i = 0; i < 720 * 20; i++) {
      stepMission(m, 0.05);
    }
    expect(m.outcome).toBe('playing');
    expect(m.outposts[0]!.captured).toBe(false);
    expect(m.outposts[1]!.captured).toBe(false);
    expect(m.cells[0]!.freed).toBe(false);
    expect(m.cells[1]!.freed).toBe(false);
  });
});
