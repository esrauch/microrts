import { describe, expect, it } from 'vitest';
import {
  createPrisonBreakMission,
  getHackedUnit,
  getHero,
  isHeroDetected,
  isNearArmoryBox,
  issueMissionCommand,
  stepMission,
} from '../src/game/mission_sim';
import type { MissionState } from '../src/game/mission_types';

function stepFor(m: MissionState, seconds: number): void {
  for (let t = 0; t < seconds; t += 0.05) stepMission(m, 0.05);
}

describe('Mission 2: Prison Break (Breakout vertical slice)', () => {
  it('starts hero perma-cloaked, invisible outside detector radii, and detected inside Sensor Towers until EMP disables them', () => {
    const m = createPrisonBreakMission('standard');
    const hero = getHero(m)!;
    expect(hero).toBeTruthy();
    expect(isHeroDetected(m)).toBe(false);

    // Move hero right next to the first enemy Sensor Tower (x=18, y=73.5, detectRadius=7.4)
    const tower = m.units.find((u) => u.side === 'enemy' && u.kind === 'sensor_tower')!;
    hero.x = tower.x;
    hero.y = tower.y + 3.0;
    stepMission(m, 0.05);
    expect(m.hero.detected).toBe(true);

    // Cast EMP (slot 2) on the Sensor Tower -> disables detection immediately!
    expect(issueMissionCommand(m, { type: 'useAbility', slot: 2, x: tower.x, y: tower.y })).toBe(
      true,
    );
    expect(tower.empTimer).toBeGreaterThan(4.0);
    stepMission(m, 0.05);
    expect(m.hero.detected).toBe(false);
  });

  it('supports Snipe, Hack/Dominate (max 1 unit), Blink across cliffs, and Laser Gate EMP bypass', () => {
    const m = createPrisonBreakMission('standard');
    const hero = getHero(m)!;

    // 1. Snipe (slot 0) priority-kills a Recon Drone
    const drone = m.units.find((u) => u.side === 'enemy' && u.kind === 'recon_drone')!;
    hero.x = drone.x;
    hero.y = drone.y + 6;
    expect(
      issueMissionCommand(m, {
        type: 'useAbility',
        slot: 0,
        x: drone.x,
        y: drone.y,
        targetId: drone.id,
      }),
    ).toBe(true);
    expect(drone.hp).toBe(0);

    // 2. Hack / Dominate (slot 1) hijacks a Tank, and hacking a second replaces the first
    m.hero.energy = 120;
    m.hero.cooldowns[1] = 0;
    const tanks = m.units.filter((u) => u.side === 'enemy' && u.kind === 'tank');
    const tank1 = tanks[0]!;
    const tank2 = tanks[1]!;
    hero.x = tank1.x;
    hero.y = tank1.y + 5;
    expect(
      issueMissionCommand(m, {
        type: 'useAbility',
        slot: 1,
        x: tank1.x,
        y: tank1.y,
        targetId: tank1.id,
      }),
    ).toBe(true);
    expect(tank1.side).toBe('player');
    expect(getHackedUnit(m)?.id).toBe(tank1.id);

    m.hero.energy = 120;
    m.hero.cooldowns[1] = 0;
    hero.x = tank2.x;
    hero.y = tank2.y + 5;
    expect(
      issueMissionCommand(m, {
        type: 'useAbility',
        slot: 1,
        x: tank2.x,
        y: tank2.y,
        targetId: tank2.id,
      }),
    ).toBe(true);
    expect(tank1.hp).toBe(0);
    expect(getHackedUnit(m)?.id).toBe(tank2.id);

    // 3. Blink (slot 3) teleports hero across a cliff ridge cleanly
    m.hero.energy = 120;
    hero.x = 8;
    hero.y = 75;
    expect(issueMissionCommand(m, { type: 'useAbility', slot: 3, x: 15, y: 75 })).toBe(true);
    expect(hero.x).toBeGreaterThan(13);

    // 4. EMP disables the east-flank Laser Gate
    m.hero.energy = 120;
    m.hero.cooldowns[2] = 0;
    const gate = m.laserGates[0]!;
    hero.x = 29;
    hero.y = 43;
    expect(issueMissionCommand(m, { type: 'useAbility', slot: 2, x: 29, y: 39.5 })).toBe(true);
    expect(gate.disabledTimer).toBeGreaterThan(5.0);
  });

  it('captures Outposts to advance Allied waves, save checkpoints, unlock Nukes, and frees Cell Blocks to add wave units', () => {
    const m = createPrisonBreakMission('standard');
    const op1 = m.outposts[0]!;
    const op2 = m.outposts[1]!;
    expect(op1.captured).toBe(false);
    expect(m.calldown.kind).toBe('orbital');

    // Clear all enemies defending Outpost 1 -> captures Outpost 1 & saves checkpoint!
    for (const u of m.units) {
      if (u.side === 'enemy' && u.outpostId === op1.id) u.hp = 0;
    }
    stepMission(m, 0.05);
    expect(op1.captured).toBe(true);
    expect(m.checkpoint?.label).toContain('Outpost Alpha');
    // Upgraded wave now includes Breachers (shotgun)!
    expect(m.units.some((u) => u.side === 'player' && u.kind === 'shotgun')).toBe(true);

    // Free Cell Block A -> immediately spawns Assault Walkers & marks cell freed
    const cellA = m.cells.find((c) => c.id === 'cell_a')!;
    const gateA = m.units.find((u) => u.kind === 'cell_gate' && u.cellId === 'cell_a')!;
    gateA.hp = 0;
    stepMission(m, 0.05);
    expect(cellA.freed).toBe(true);
    expect(m.units.some((u) => u.side === 'player' && u.kind === 'walker')).toBe(true);

    // Capture Outpost 2 -> unlocks 3 Tactical Nukes!
    for (const u of m.units) {
      if (u.side === 'enemy' && u.outpostId === op2.id) u.hp = 0;
    }
    stepMission(m, 0.05);
    expect(op2.captured).toBe(true);
    expect(m.calldown.kind).toBe('nuke');
    expect(m.calldown.charges).toBe(3);

    // Paint a Tactical Nuke from a safe undetected flank spot on the Main Prison HQ and verify heavy blast damage!
    const hero = getHero(m)!;
    const hq = m.units.find((u) => u.kind === 'prison_hq')!;
    hero.x = 6;
    hero.y = 19;
    const hqHp0 = hq.hp;
    expect(issueMissionCommand(m, { type: 'calldown', x: hq.x, y: hq.y })).toBe(true);
    expect(m.calldown.charges).toBe(2);
    stepFor(m, 2.6);
    expect(hq.hp).toBeLessThan(hqHp0 - 400);
  });

  it('swaps 3-slot Spec-Ops gear at an Armory Box and reloads mid-mission checkpoints cleanly on Hero death', () => {
    const m = createPrisonBreakMission('standard');
    const hero = getHero(m)!;
    const box = m.armoryBoxes[0]!;

    // Too far -> rejected
    expect(isNearArmoryBox(m)).toBe(false);
    expect(
      issueMissionCommand(m, {
        type: 'swapLoadout',
        loadout: { weapon: 'mono_blade', suit: 'psi_barrier', gadget: 'c4_flash' },
      }),
    ).toBe(false);

    // Move next to Armory Box -> swap succeeds & updates Hero maxHp!
    hero.x = box.x;
    hero.y = box.y + 1.0;
    expect(isNearArmoryBox(m)).toBe(true);
    expect(
      issueMissionCommand(m, {
        type: 'swapLoadout',
        loadout: { weapon: 'mono_blade', suit: 'psi_barrier', gadget: 'c4_flash' },
      }),
    ).toBe(true);
    expect(hero.maxHp).toBe(280);

    // Capture Outpost 1 to save a checkpoint, then kill hero -> defeat -> reload checkpoint!
    for (const u of m.units) {
      if (u.side === 'enemy' && u.outpostId === 'outpost_1') u.hp = 0;
    }
    stepMission(m, 0.05);
    expect(m.outposts[0]!.captured).toBe(true);

    hero.hp = 0;
    stepMission(m, 0.05);
    expect(m.outcome).toBe('defeat');
    expect(issueMissionCommand(m, { type: 'reloadCheckpoint' })).toBe(true);
    expect(m.outcome).toBe('playing');
    expect(m.outposts[0]!.captured).toBe(true);
    expect(getHero(m)!.hp).toBeGreaterThan(0);

    // Destroying the Main Prison HQ wins the mission
    const hq = m.units.find((u) => u.kind === 'prison_hq')!;
    hq.hp = 0;
    stepMission(m, 0.05);
    expect(m.outcome).toBe('victory');
  });

  it('deadlocks allied waves at Outpost Alpha on Standard when the hero stays idle for 12 minutes', () => {
    const m = createPrisonBreakMission('standard');
    // Step 12 full minutes (720s) with zero hero input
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
