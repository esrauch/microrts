import { describe, expect, it } from 'vitest';
import {
  computeGeneralStats,
  computeWeaponStats,
  resolveGeneralTags,
  rollUpgradeOffers,
} from '../src/game/modules';
import { createRng } from '../src/game/rng';
import {
  applyRepairBay,
  applyUpgradeOffer,
  buyShopItem,
  chooseEventOption,
  claimRewardOffer,
  completeArena,
  createRun,
  currentNode,
  effectiveFuelRequired,
  generateActRoute,
  getModContext,
  pickForkNode,
  reachableNextNodes,
} from '../src/game/run';

describe('RunState & Act Route DAG', () => {
  it('initializes with FTL-style starter chassis (Autocannon + Trooper + Orbital Strike)', () => {
    const run = createRun(42);
    expect(run.phase).toBe('arena');
    expect(run.weaponPads[0]?.id).toBe('autocannon');
    expect(run.weaponPads[1]).toBeNull();
    expect(run.generalPads[0]?.id).toBe('trooper');
    expect(run.generalPads[1]?.id).toBe('orbital_strike');
    expect(run.generalPads[2]).toBeNull();
    expect(run.generalPads[3]).toBeNull();
  });

  it('generates a connected 5-row Act DAG terminating in the Act Boss', () => {
    const route = generateActRoute(1, 7);
    expect(route.rows).toBe(5);
    const boss = route.nodes.find((n) => n.kind === 'boss');
    expect(boss).toBeDefined();
    expect(boss?.row).toBe(4);
    expect(boss?.nextIds).toEqual([]);

    // Every non-boss node points to valid nodes in the next row.
    for (const n of route.nodes) {
      if (n.kind === 'boss') continue;
      expect(n.nextIds.length).toBeGreaterThanOrEqual(1);
      for (const nextId of n.nextIds) {
        const next = route.nodes.find((m) => m.id === nextId);
        expect(next).toBeDefined();
        expect(next?.row).toBe(n.row + 1);
      }
    }
  });

  it('transitions arena -> reward -> fork -> next stop and persists hull & Ore', () => {
    const run = createRun(11);
    completeArena(run, {
      outcome: 'escaped',
      hullHp: 310,
      bankOreGained: 45,
      totalOreSalvaged: 105,
      kills: 14,
      killsByPadDelta: { 'g:trooper': 10, 'w:autocannon': 4 },
    });
    expect(run.phase).toBe('reward');
    expect(run.hullHp).toBe(310);
    expect(run.bankOre).toBe(35 + 45);
    expect(run.pendingOffers.length).toBe(3);

    expect(claimRewardOffer(run, 0)).toBe(true);
    expect(run.phase).toBe('fork');

    const next = reachableNextNodes(run);
    expect(next.length).toBe(2);
    expect(pickForkNode(run, next[0]!.id)).toBe(true);
    expect(currentNode(run).id).toBe(next[0]!.id);
  });

  it('supports Refit stacking, tag conversion (Cybernetic Augmentation), and Edict multipliers', () => {
    const run = createRun(5);
    // Apply Cybernetic Augmentation to Trooper pad -> bio becomes mech!
    expect(
      applyUpgradeOffer(
        run,
        { kind: 'refit', id: 'cybernetic_augmentation' },
        { refitTargetKind: 'general', refitTargetSlot: 0 },
      ),
    ).toBe(true);
    const trooperPad = run.generalPads[0]!;
    expect(resolveGeneralTags(trooperPad)).toContain('mech');
    expect(resolveGeneralTags(trooperPad)).not.toContain('bio');

    // Stack Extended Capacitors + Overflow Bays + War Profiteer
    applyUpgradeOffer(
      run,
      { kind: 'refit', id: 'extended_capacitors' },
      { refitTargetKind: 'general', refitTargetSlot: 0 },
    );
    applyUpgradeOffer(run, { kind: 'edict', id: 'overflow_bays' });
    applyUpgradeOffer(run, { kind: 'edict', id: 'war_profiteer' });
    run.bankOre = 100;

    const gStats = computeGeneralStats(trooperPad, getModContext(run));
    expect(gStats.maxCharges).toBe(3);
    expect(gStats.activeCap).toBe(10); // 6 base + 4 Overflow Bays
    expect(gStats.dmgMul).toBeCloseTo(1.1, 4);

    // Weapon pad scaling with Rapid Loader + War Profiteer
    applyUpgradeOffer(
      run,
      { kind: 'refit', id: 'rapid_loader' },
      { refitTargetKind: 'weapon', refitTargetSlot: 0 },
    );
    const wStats = computeWeaponStats(run.weaponPads[0]!, getModContext(run));
    expect(wStats.cooldown).toBeLessThan(0.45);
    expect(wStats.damage).toBeGreaterThan(14);
  });

  it('applies Mandates, Fuel Recycler, Shop purchases, and Repair Bay', () => {
    const run = createRun(99);
    const baseFuel = effectiveFuelRequired(run, currentNode(run));
    applyUpgradeOffer(run, { kind: 'edict', id: 'fuel_recycler' });
    expect(effectiveFuelRequired(run, currentNode(run))).toBeLessThan(baseFuel);

    // Test Repair Bay free patch
    run.hullHp = 200;
    run.phase = 'repair';
    expect(applyRepairBay(run, 'free_patch')).toBe(true);
    expect(run.hullHp).toBeGreaterThan(200);
    expect(run.phase).toBe('fork');

    // Test Shop hull repair purchase
    run.hullHp = 250;
    run.bankOre = 100;
    run.phase = 'shop';
    run.pendingShop = [{ id: 'r', kind: 'hull_repair', healAmount: 120, cost: 40, sold: false }];
    expect(buyShopItem(run, 0)).toBe(true);
    expect(run.hullHp).toBe(370);
    expect(run.bankOre).toBe(60);

    // Test Mandate event (Stripped Bulkheads adds a General pad slot & cuts maxHullHp)
    const prevSlots = run.generalPads.length;
    const prevMaxHp = run.maxHullHp;
    run.phase = 'event';
    run.pendingEvent = {
      title: 'Test',
      body: 'Test',
      choices: [{ label: 'Mandate', detail: '', kind: 'mandate', mandateId: 'stripped_bulkheads' }],
    };
    expect(chooseEventOption(run, 0)).toBe(true);
    expect(run.generalPads.length).toBe(prevSlots + 1);
    expect(run.maxHullHp).toBeLessThan(prevMaxHp);

    // Offers never roll duplicate Edicts
    const offers = rollUpgradeOffers(run, createRng(123), 3);
    expect(offers.length).toBe(3);
  });
});
