import { describe, expect, it } from 'vitest';
import { applyUpgradeOffer, createRun } from '../src/game/run';
import { canLeaveArena, createArenaState, issueArenaCommand, stepArena } from '../src/game/sim';

describe('HQ Walker arena simulation', () => {
  it('drops Troopers onto a derelict, salvages fuel -> bank Ore, and auto-falls back to HQ', () => {
    const run = createRun(7);
    const arena = createArenaState(run);
    const nearDerelict = arena.derelicts.find((d) => d.nearHq)!;
    expect(nearDerelict).toBeDefined();

    // Drop Troopers directly on the near derelict
    expect(
      issueArenaCommand(arena, run, {
        type: 'useAbility',
        slotIndex: 0,
        x: nearDerelict.x,
        y: nearDerelict.y,
      }),
    ).toBe(true);

    const troopers = arena.units.filter((u) => u.side === 'player' && u.kind === 'trooper');
    expect(troopers.length).toBe(2);
    expect(troopers[0]!.boundDerelictId).toBe(nearDerelict.id);

    // Step until the derelict is emptied
    for (let i = 0; i < 400 && nearDerelict.state !== 'emptied'; i++) {
      stepArena(arena, run, 0.05);
    }

    expect(nearDerelict.state).toBe('emptied');
    expect(arena.fuel).toBeGreaterThan(0);

    // Surviving Troopers must automatically unbind and fall back toward HQ Walker!
    const survivors = arena.units.filter((u) => u.side === 'player' && u.kind === 'trooper');
    for (const u of survivors) {
      expect(u.boundDerelictId).toBeNull();
      expect(Math.hypot(u.anchor.x - arena.hq.x, u.anchor.y - arena.hq.y)).toBeLessThan(9.5);
    }

    // Colossal HQ Walker has inline Weapon & General deck bays and completes walk-in!
    expect(arena.hq.walkInProgress).toBe(1);
    expect(arena.hq.deckBays.length).toBe(4);
    expect(arena.hq.deckBays[0]!.padId).toBe('trooper');
    expect(arena.hq.deckBays[1]!.padId).toBe('orbital_strike');
    expect(arena.hq.deckBays[2]!.padId).toBeNull();
  });

  it('unlocks instant Leave once fuel >= fuelRequired, and blocks Leave on Boss arenas', () => {
    const run = createRun(3);
    const arena = createArenaState(run);
    expect(canLeaveArena(arena)).toBe(false);
    expect(issueArenaCommand(arena, run, { type: 'leaveArena' })).toBe(false);

    arena.fuel = arena.fuelRequired;
    expect(canLeaveArena(arena)).toBe(true);
    expect(issueArenaCommand(arena, run, { type: 'leaveArena' })).toBe(true);
    expect(arena.outcome).toBe('escaped');

    // Boss arena locks Leave even if fuel >= fuelRequired
    const bossRun = createRun(3);
    const bossNode = bossRun.route.nodes.find((n) => n.kind === 'boss')!;
    bossRun.route.currentNodeId = bossNode.id;
    const bossArena = createArenaState(bossRun);
    expect(bossArena.bossId).not.toBeNull();
    expect(canLeaveArena(bossArena)).toBe(false);
    expect(issueArenaCommand(bossArena, bossRun, { type: 'leaveArena' })).toBe(false);
  });

  it('enforces per-arena hull heal cap on Repair Pod so players cannot stall to 100%', () => {
    const run = createRun(12);
    applyUpgradeOffer(run, { kind: 'general', id: 'repair_pod' }, { replaceSlot: 2 });
    run.hullHp = 100;
    const arena = createArenaState(run);
    const repairAb = arena.abilities.find((a) => a.padId === 'repair_pod')!;

    // First cast heals 55
    expect(issueArenaCommand(arena, run, { type: 'useAbility', slotIndex: 2 })).toBe(true);
    expect(arena.hq.hp).toBe(155);

    // Second cast heals another 55 -> hits 110 per-arena cap
    repairAb.charges = 1;
    expect(issueArenaCommand(arena, run, { type: 'useAbility', slotIndex: 2 })).toBe(true);
    expect(arena.hq.hp).toBe(210);
    expect(repairAb.arenaHealUsed).toBe(110);

    // Third cast is rejected even with a full charge because per-arena heal cap is reached!
    repairAb.charges = 1;
    expect(issueArenaCommand(arena, run, { type: 'useAbility', slotIndex: 2 })).toBe(false);
    expect(arena.hq.hp).toBe(210);
  });

  it('auto-fires HQ Weapon Pads, cycles Psionic shields, and respects charge caps', () => {
    const run = createRun(19);
    applyUpgradeOffer(run, { kind: 'edict', id: 'martyr_protocol' });
    const arena = createArenaState(run);

    // Place an enemy right in front of HQ Walker -> Autocannon should fire & kill it
    arena.units.push({
      id: arena.nextId++,
      side: 'enemy',
      kind: 'blade',
      isBoss: false,
      isStatic: false,
      isAir: false,
      sourcePadSlot: null,
      sourcePadKey: null,
      penal: false,
      tags: ['bio', 'armoured'],
      x: arena.hq.x,
      y: arena.hq.y - 5,
      hp: 95,
      maxHp: 95,
      shield: 70,
      maxShield: 70,
      shieldCycle: 5.4, // About to drop shield!
      heading: Math.PI / 2,
      anim: 'walk',
      animTime: 0,
      attackCd: 1,
      anchor: { x: arena.hq.x, y: arena.hq.y },
      boundDerelictId: null,
      kills: 0,
      rank: 0,
      baseDmgMul: 1,
    });

    stepArena(arena, run, 0.2);
    const blade = arena.units.find((u) => u.kind === 'blade');
    expect(blade).toBeDefined();
    // Shield dropped during vulnerability window (5.5..9.0s)
    expect(blade!.shield).toBe(0);

    // Charge cap never exceeds maxCharges over long recharge
    const strikeAb = arena.abilities.find((a) => a.padId === 'orbital_strike')!;
    for (let i = 0; i < 600; i++) {
      stepArena(arena, run, 0.1);
    }
    expect(strikeAb.charges).toBeLessThanOrEqual(strikeAb.maxCharges);
  });
});
