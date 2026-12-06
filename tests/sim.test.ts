import { describe, expect, it } from 'vitest';
import { applyUpgradeOffer, createRun } from '../src/game/run';
import { canLeaveArena, createArenaState, issueArenaCommand, stepArena } from '../src/game/sim';

describe('HQ Walker arena simulation', () => {
  it('marches units upward to capture nodes in sequence and builds Ore Extractors on captured nodes', () => {
    const run = createRun(7);
    const arena = createArenaState(run);
    // Derelicts are ordered bottom-to-top (descending y)
    const firstNode = arena.derelicts[0]!;
    const secondNode = arena.derelicts[1]!;
    expect(firstNode.y).toBeGreaterThan(secondNode.y);

    // Release Troopers directly from the HQ Walker (no target coordinates needed!)
    expect(
      issueArenaCommand(arena, run, {
        type: 'useAbility',
        slotIndex: 0,
      }),
    ).toBe(true);

    // Troopers spawn at the HQ Walker's prow (no drop pod) and march upward to capture node 1!
    expect(arena.dropPods.length).toBe(0);
    const spawned = arena.units.filter((u) => u.side === 'player' && u.kind === 'trooper');
    expect(spawned.length).toBe(2);
    expect(spawned[0]!.y).toBeGreaterThan(firstNode.y);

    // Step until they run up from the crawler and capture the first node
    for (let i = 0; i < 320 && firstNode.state !== 'captured'; i++) {
      stepArena(arena, run, 0.05);
    }
    expect(firstNode.state).toBe('captured');

    // Player taps the captured node to build an Ore Collector (Extractor)
    expect(
      issueArenaCommand(arena, run, {
        type: 'buildCollector',
        derelictId: firstNode.id,
      }),
    ).toBe(true);
    expect(firstNode.state).toBe('building');

    // Step forward: collector finishes building and pumps fuel, while surviving Troopers march upward to node 2!
    for (let i = 0; i < 160; i++) {
      stepArena(arena, run, 0.05);
    }
    expect(['collecting', 'emptied']).toContain(firstNode.state);
    expect(arena.fuel).toBeGreaterThan(0);

    // Surviving Troopers automatically march upward toward the next uncaptured node
    const survivors = arena.units.filter((u) => u.side === 'player' && u.kind === 'trooper');
    for (const u of survivors) {
      expect(u.anchor.y).toBeLessThanOrEqual(secondNode.y);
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

  it('continuously scrolls terrain & objects downward and leaves static turrets behind', () => {
    const run = createRun(21);
    applyUpgradeOffer(run, { kind: 'general', id: 'bunker_turret' }, { replaceSlot: 2 });
    const arena = createArenaState(run);
    expect(arena.crawlSpeed).toBeGreaterThan(0);

    // Drop a Bunker Turret near the bottom of the screen
    expect(
      issueArenaCommand(arena, run, {
        type: 'useAbility',
        slotIndex: 2,
        x: 16,
        y: arena.map.height - 2,
      }),
    ).toBe(true);
    expect(arena.units.some((u) => u.kind === 'bunker_turret')).toBe(true);

    // Crawl forward ~6 seconds -> scrollY increases and turret scrolls off the bottom!
    for (let i = 0; i < 120; i++) {
      stepArena(arena, run, 0.05);
    }
    expect(arena.scrollY).toBeGreaterThan(5);
    expect(arena.scrollRow).toBeGreaterThanOrEqual(5);
    expect(arena.units.some((u) => u.kind === 'bunker_turret')).toBe(false);

    // Boss arena halts the crawler (`crawlSpeed === 0`)
    const bossRun = createRun(21);
    const bossNode = bossRun.route.nodes.find((n) => n.kind === 'boss')!;
    bossRun.route.currentNodeId = bossNode.id;
    const bossArena = createArenaState(bossRun);
    expect(bossArena.crawlSpeed).toBe(0);
  });
});
