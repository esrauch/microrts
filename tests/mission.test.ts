import { describe, expect, it } from 'vitest';
import { MISSION_UNIT_DEFS } from '../src/game/loadout';
import {
  createPrisonBreakMission,
  findConsumptionTarget,
  getHero,
  isHeroDetected,
  issueMissionCommand,
  stepMission,
} from '../src/game/mission_sim';
import type { MissionState } from '../src/game/mission_types';

function stepFor(m: MissionState, seconds: number): void {
  for (let t = 0; t < seconds; t += 0.05) stepMission(m, 0.05);
}

describe('Mission: Breakout (exact SC2 mechanical clone)', () => {
  it('enforces hero range < turret detection radius, perma-cloak, and Mind Blast stun disabling detection', () => {
    expect(MISSION_UNIT_DEFS.hero.range).toBeLessThan(MISSION_UNIT_DEFS.turret.detectRadius ?? 0);

    const m = createPrisonBreakMission('standard');
    const hero = getHero(m)!;
    expect(hero).toBeTruthy();
    expect(m.hero.unlocked.mindBlast).toBe(true);
    expect(m.hero.unlocked.psiShield).toBe(false);
    expect(m.hero.unlocked.consumption).toBe(false);
    expect(m.hero.unlocked.nuke).toBe(false);
    expect(isHeroDetected(m)).toBe(false);

    // Move Tosh inside the first Sensor Turret's 8.2-tile detection radius
    const turret = m.units.find((u) => u.side === 'enemy' && u.kind === 'turret')!;
    hero.x = turret.x;
    hero.y = turret.y + 4.0;
    stepMission(m, 0.05);
    expect(m.hero.detected).toBe(true);

    // Cast Mind Blast (Q) on the Turret -> deals 65 dmg + 2.5s stun, which disables detection!
    const hpBefore = turret.hp;
    expect(issueMissionCommand(m, { type: 'castMindBlast', x: turret.x, y: turret.y })).toBe(true);
    expect(turret.hp).toBe(hpBefore - 65);
    expect(turret.stunTimer).toBeGreaterThanOrEqual(2.4);
    stepMission(m, 0.05);
    expect(m.hero.detected).toBe(false);
  });

  it('unlocks Psi Shield at the approach tank, enforces Siege Tank 3.2-tile deadzone, and supports Consumption siphon', () => {
    const m = createPrisonBreakMission('standard');
    const hero = getHero(m)!;

    // Advancing north past y <= 75.5 unlocks Psi Shield (W)
    hero.x = 20;
    hero.y = 75.0;
    stepMission(m, 0.05);
    expect(m.hero.unlocked.psiShield).toBe(true);

    // Cast Psi Shield (W) -> grants instant 300-HP shield for 10s
    expect(issueMissionCommand(m, { type: 'castPsiShield' })).toBe(true);
    expect(hero.shield).toBe(300);
    expect(m.hero.psiShieldTimer).toBeGreaterThan(9.5);

    // Verify Siege Tank deadzone: remove other enemies near the approach tank, stand 2.0 tiles from it while detected -> tank CANNOT shoot Tosh!
    const tank = m.units.find((u) => u.side === 'enemy' && u.kind === 'siege_tank')!;
    expect(tank.minRange).toBeGreaterThanOrEqual(3.0);
    for (const u of m.units) {
      if (u.side === 'enemy' && u.id !== tank.id && u.kind !== 'prison_hq') u.hp = 0;
    }
    m.hero.empRevealTimer = 3.0;
    hero.x = tank.x;
    hero.y = tank.y + 2.0;
    stepFor(m, 1.0);
    const shellsTargetingHero = m.pendingStrikes.filter(
      (s) => s.kind === 'tank_shell' && Math.hypot(s.x - hero.x, s.y - hero.y) < 1.5,
    );
    expect(shellsTargetingHero.length).toBe(0);

    // Move to y <= 55 -> unlocks Consumption (E)
    m.hero.empRevealTimer = 0;
    hero.x = 20;
    hero.y = 54.0;
    stepMission(m, 0.05);
    expect(m.hero.unlocked.consumption).toBe(true);

    // Stand next to an allied bio unit, drain Energy low, then 1-tap Consumption -> non-lethal HP siphon for Energy!
    const ally = m.units.find((u) => u.side === 'player' && !u.isHero && u.isBio && u.hp > 25)!;
    hero.x = ally.x;
    hero.y = ally.y + 1.5;
    m.hero.energy = 20;
    const target = findConsumptionTarget(m)!;
    expect(target).toBeTruthy();
    const targetHpBefore = target.hp;
    expect(issueMissionCommand(m, { type: 'castConsumption' })).toBe(true);
    expect(target.hp).toBeLessThan(targetHpBefore);
    expect(target.hp).toBeGreaterThanOrEqual(15); // non-lethal!
    expect(m.hero.energy).toBeGreaterThan(20);
  });

  it('triggers Dominion Ghost EMP ambush and makes Ravens flee unless Mind-Blast stunned (and Starports rebuild them)', () => {
    // 1. Dominion Ghost EMP ambush: telegraphed 0.75s purple EMP drains Energy & decloaks Tosh for 5s!
    const m1 = createPrisonBreakMission('standard');
    const hero1 = getHero(m1)!;
    const ghost = m1.units.find((u) => u.side === 'enemy' && u.kind === 'ghost')!;
    expect(ghost).toBeTruthy();
    hero1.shield = 300; // survive surrounding fire during EMP test
    m1.hero.psiShieldTimer = 10;
    m1.hero.energy = 120;
    hero1.x = ghost.x;
    hero1.y = ghost.y + 4.0;
    stepFor(m1, 1.0);
    expect(m1.hero.energy).toBeLessThan(10);
    expect(m1.hero.empRevealTimer).toBeGreaterThan(3.0);
    expect(m1.hero.detected).toBe(true);

    // 2. Shooting a patrolling Raven makes it flee unless stunned by Mind Blast; Starports rebuild lost fortress Ravens
    const m2 = createPrisonBreakMission('standard');
    const hero2 = getHero(m2)!;
    const raven = m2.units.find((u) => u.side === 'enemy' && u.kind === 'raven')!;
    expect(raven).toBeTruthy();
    hero2.shield = 300;
    m2.hero.psiShieldTimer = 10;
    m2.hero.energy = 150;
    hero2.x = raven.x;
    hero2.y = raven.y + 4.0;
    expect(issueMissionCommand(m2, { type: 'attackTarget', targetId: raven.id })).toBe(true);
    stepFor(m2, 0.35);
    expect(raven.fleeTimer).toBeGreaterThan(0);

    // Mind Blast stuns the Raven so it stops fleeing
    expect(issueMissionCommand(m2, { type: 'castMindBlast', x: raven.x, y: raven.y })).toBe(true);
    expect(raven.stunTimer).toBeGreaterThan(2.0);

    // Kill all fortress Ravens (y < 28) -> Starports rebuild a Raven once spawnTimer hits 0
    for (const u of m2.units) {
      if (u.side === 'enemy' && u.kind === 'raven' && u.y < 28) u.hp = 0;
    }
    stepMission(m2, 0.05);
    expect(
      m2.units.filter((u) => u.side === 'enemy' && u.kind === 'raven' && u.y < 28).length,
    ).toBe(0);
    const starport = m2.units.find((u) => u.side === 'enemy' && u.kind === 'starport')!;
    starport.spawnTimer = 0.05;
    stepMission(m2, 0.1);
    expect(
      m2.units.filter((u) => u.side === 'enemy' && u.kind === 'raven' && u.y < 28).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it('captures Base 1 & 2, unlocks 4x fast Nukes, frees Cell Blocks A & B, reloads checkpoints, and wins on Main Prison HQ kill', () => {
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

    // Free Cell Block A -> spawns Diamondbacks
    const cellA = m.cells.find((c) => c.id === 'cell_a')!;
    for (const u of m.units) {
      if (u.side === 'enemy' && u.cellId === 'cell_a') u.hp = 0;
    }
    stepMission(m, 0.05);
    expect(cellA.freed).toBe(true);
    expect(m.units.some((u) => u.side === 'player' && u.kind === 'diamondback')).toBe(true);

    // Free Cell Block B -> spawns Siege Tanks
    const cellB = m.cells.find((c) => c.id === 'cell_b')!;
    for (const u of m.units) {
      if (u.side === 'enemy' && u.cellId === 'cell_b') u.hp = 0;
    }
    stepMission(m, 0.05);
    expect(cellB.freed).toBe(true);
    expect(m.units.some((u) => u.side === 'player' && u.kind === 'siege_tank')).toBe(true);

    // Capture Base 2 -> unlocks 4x fast 2.0s Tactical Nukes!
    for (const u of m.units) {
      if (u.side === 'enemy' && u.outpostId === base2.id) u.hp = 0;
    }
    stepMission(m, 0.05);
    expect(base2.captured).toBe(true);
    expect(m.hero.unlocked.nuke).toBe(true);
    expect(m.hero.nukeCharges).toBe(4);

    // Sneak onto the west side-galley (cloaked, outside plaza turrets, 13.0 <= 13.5 nuke range) and Nuke Main Prison HQ!
    const hero = getHero(m)!;
    const hq = m.units.find((u) => u.kind === 'prison_hq')!;
    hero.x = 7.0;
    hero.y = 8.5;
    const hqHp0 = hq.hp;
    expect(issueMissionCommand(m, { type: 'castNuke', x: hq.x, y: hq.y })).toBe(true);
    expect(m.hero.nukeCharges).toBe(3);
    stepFor(m, 2.2);
    expect(hq.hp).toBeLessThanOrEqual(hqHp0 - 550);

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
