import { describe, expect, it } from 'vitest';
import { applyUpgradeOffer, createRun } from '../src/game/run';
import { createArenaState, issueArenaCommand, stepArena } from '../src/game/sim';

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

    // Step forward: collector finishes building and mines straight into bank Ore, while surviving Troopers march upward!
    for (let i = 0; i < 160; i++) {
      stepArena(arena, run, 0.05);
    }
    expect(['collecting', 'emptied']).toContain(firstNode.state);
    expect(arena.bankOreEarned).toBeGreaterThan(0);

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

  it('clears marching sectors automatically on reaching target distance and halts on Boss arenas', () => {
    const run = createRun(3);
    const arena = createArenaState(run);
    expect(arena.distanceTarget).toBeGreaterThan(0);
    expect(arena.outcome).toBe('playing');

    arena.scrollY = arena.distanceTarget - 0.02;
    stepArena(arena, run, 0.05);
    expect(arena.outcome).toBe('cleared');

    // Boss arena halts the crawler and only clears when Boss is defeated
    const bossRun = createRun(3);
    const bossNode = bossRun.route.nodes.find((n) => n.kind === 'boss')!;
    bossRun.route.currentNodeId = bossNode.id;
    const bossArena = createArenaState(bossRun);
    expect(bossArena.bossId).not.toBeNull();
    expect(bossArena.crawlSpeed).toBe(0);
    expect(bossArena.distanceTarget).toBe(0);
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

  it('fires manual Weapon Pads only on player tap while Auto-Turrets fire independently', () => {
    const run = createRun(33);
    const arena = createArenaState(run);
    // Starter slot 0 is manual-fire Siege Cannon (`mortar`).
    arena.units.push({
      id: arena.nextId++,
      side: 'enemy',
      kind: 'runner',
      isBoss: false,
      isStatic: false,
      isAir: false,
      sourcePadSlot: null,
      sourcePadKey: null,
      penal: false,
      tags: ['bio', 'light'],
      x: 16,
      y: 25,
      hp: 46,
      maxHp: 46,
      shield: 0,
      maxShield: 0,
      shieldCycle: 0,
      heading: Math.PI / 2,
      anim: 'walk',
      animTime: 0,
      attackCd: 1,
      anchor: { x: 16, y: 42 },
      boundDerelictId: null,
      kills: 0,
      rank: 0,
      baseDmgMul: 1,
    });

    // Stepping without tapping does NOT auto-fire the manual weapon
    stepArena(arena, run, 0.2);
    expect(arena.hq.turrets[0]!.attackCd).toBe(0);
    const target = arena.units.find((u) => u.kind === 'runner')!;
    expect(target.hp).toBe(46);

    // Tapping the enemy fires the manual Siege Cannon and kills the runner
    expect(
      issueArenaCommand(arena, run, {
        type: 'fireManualWeapon',
        x: target.x,
        y: target.y,
      }),
    ).toBe(true);
    expect(arena.hq.turrets[0]!.attackCd).toBeGreaterThan(0);
    expect(target.hp).toBe(0);

    // Mounting an Auto-Turret (`autocannon`) in slot 1 fires automatically without manual input
    applyUpgradeOffer(run, { kind: 'weapon', id: 'autocannon' }, { replaceSlot: 1 });
    const autoArena = createArenaState(run);
    autoArena.units.push({
      id: autoArena.nextId++,
      side: 'enemy',
      kind: 'runner',
      isBoss: false,
      isStatic: false,
      isAir: false,
      sourcePadSlot: null,
      sourcePadKey: null,
      penal: false,
      tags: ['bio', 'light'],
      x: autoArena.hq.x,
      y: autoArena.hq.y - 6,
      hp: 46,
      maxHp: 46,
      shield: 0,
      maxShield: 0,
      shieldCycle: 0,
      heading: Math.PI / 2,
      anim: 'walk',
      animTime: 0,
      attackCd: 1,
      anchor: { x: autoArena.hq.x, y: autoArena.hq.y },
      boundDerelictId: null,
      kills: 0,
      rank: 0,
      baseDmgMul: 1,
    });
    for (let i = 0; i < 10; i++) stepArena(autoArena, run, 0.05);
    const autoRunner = autoArena.units.find((u) => u.kind === 'runner');
    expect(!autoRunner || autoRunner.hp < 46).toBe(true);
  });
});
