import { describe, expect, it } from 'vitest';
import { CHECKPOINT_PAYOUT } from '../src/game/defs';
import {
  computeGeneralStats,
  computeWeaponStats,
  resolveGeneralTags,
  rollUpgradeOffers,
} from '../src/game/modules';
import { createRng } from '../src/game/rng';
import {
  applyUpgradeOffer,
  buyShopItem,
  claimRewardOffer,
  crawlSpeedMultiplier,
  createRun,
  endRun,
  getModContext,
  leaveCheckpoint,
  reachCheckpoint,
} from '../src/game/run';

describe('RunState and checkpoints', () => {
  it('starts climbing with dual starter Light Turrets, Trooper squad, Orbital Strike and Harvester Pod', () => {
    const run = createRun(1);
    expect(run.phase).toBe('climbing');
    expect(run.weaponPads[0]?.id).toBe('pd_turret');
    expect(run.weaponPads[1]?.id).toBe('pd_turret');
    expect(run.generalPads[0]?.id).toBe('trooper');
    expect(run.generalPads[1]?.id).toBe('orbital_strike');
    expect(run.generalPads[2]?.id).toBe('harvester_pod');
    expect(run.checkpointsReached).toBe(0);
  });

  it('pays out, offers a pick of 3 and stocks the shop at a checkpoint', () => {
    const run = createRun(3);
    const ore = run.bankOre;
    reachCheckpoint(run, { hullHp: 250.6, altitude: 95 });
    expect(run.phase).toBe('checkpoint');
    expect(run.checkpointsReached).toBe(1);
    expect(run.altitude).toBe(95);
    expect(run.hullHp).toBe(251);
    expect(run.bankOre).toBe(ore + CHECKPOINT_PAYOUT);
    expect(run.pendingOffers).toHaveLength(3);
    expect(run.pendingShop.some((s) => s.kind === 'hull_repair')).toBe(true);

    // Reaching a checkpoint again while already paused does nothing.
    reachCheckpoint(run, { hullHp: 10, altitude: 200 });
    expect(run.checkpointsReached).toBe(1);
  });

  it('takes one free pick, sells from the shop, then resumes the climb', () => {
    const run = createRun(4);
    reachCheckpoint(run, { hullHp: 200, altitude: 95 });
    run.pendingOffers = [{ kind: 'edict', id: 'overdrive_servos' }];
    expect(claimRewardOffer(run, 0)).toBe(true);
    expect(run.edicts).toContain('overdrive_servos');
    // The pick is one-time.
    expect(claimRewardOffer(run, 0)).toBe(false);

    run.bankOre = 100;
    run.pendingShop = [{ id: 'r', kind: 'hull_repair', healAmount: 120, cost: 40, sold: false }];
    expect(buyShopItem(run, 0)).toBe(true);
    expect(run.hullHp).toBe(320);
    expect(run.bankOre).toBe(60);
    expect(buyShopItem(run, 0)).toBe(false);

    expect(leaveCheckpoint(run)).toBe(true);
    expect(run.phase).toBe('climbing');
    expect(run.pendingShop).toHaveLength(0);
    // No shopping or picking mid-climb.
    run.pendingShop = [{ id: 'r', kind: 'hull_repair', healAmount: 120, cost: 1, sold: false }];
    expect(buyShopItem(run, 0)).toBe(false);
    expect(leaveCheckpoint(run)).toBe(false);
  });

  it('ends the run when the hull is gone, keeping the highest altitude', () => {
    const run = createRun(5);
    reachCheckpoint(run, { hullHp: 300, altitude: 95 });
    leaveCheckpoint(run);
    endRun(run, { hullHp: 12, altitude: 140 });
    expect(run.phase).toBe('gameover');
    expect(run.hullHp).toBe(0);
    expect(run.altitude).toBe(140);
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

    // Weapon pad scaling with Rapid Loader + War Profiteer (starter Light Turret: 0.58s, 9 damage)
    applyUpgradeOffer(
      run,
      { kind: 'refit', id: 'rapid_loader' },
      { refitTargetKind: 'weapon', refitTargetSlot: 0 },
    );
    const wStats = computeWeaponStats(run.weaponPads[0]!, getModContext(run));
    expect(wStats.cooldown).toBeLessThan(0.58);
    expect(wStats.damage).toBeGreaterThan(9);
  });

  it('speeds up the crawl with Overdrive Servos and never rolls duplicate offers', () => {
    const run = createRun(99);
    const baseSpeed = crawlSpeedMultiplier(run);
    applyUpgradeOffer(run, { kind: 'edict', id: 'overdrive_servos' });
    expect(crawlSpeedMultiplier(run)).toBeGreaterThan(baseSpeed);

    const offers = rollUpgradeOffers(run, createRng(123), 3);
    expect(offers.length).toBe(3);
    expect(new Set(offers.map((o) => `${o.kind}:${o.id}`)).size).toBe(3);
  });

  it('never duplicates checkpoint free picks inside the checkpoint shop and applies artillery Refits/Edicts', () => {
    const run = createRun(77);
    reachCheckpoint(run, { hullHp: 350, altitude: 95 });
    const pickKeys = new Set(run.pendingOffers.map((o) => `${o.kind}:${o.id}`));
    for (const item of run.pendingShop) {
      if (item.offer) {
        expect(pickKeys.has(`${item.offer.kind}:${item.offer.id}`)).toBe(false);
      }
    }

    // Extended Capacitors + Fire Mission Priority apply to manual artillery Weapon Pads
    applyUpgradeOffer(run, { kind: 'weapon', id: 'mortar' }, { replaceSlot: 1 });
    expect(
      applyUpgradeOffer(
        run,
        { kind: 'refit', id: 'extended_capacitors' },
        { refitTargetKind: 'weapon', refitTargetSlot: 1 },
      ),
    ).toBe(true);
    applyUpgradeOffer(run, { kind: 'edict', id: 'fire_mission_priority' });
    const mortarStats = computeWeaponStats(run.weaponPads[1]!, getModContext(run));
    expect(mortarStats.maxCharges).toBe(3);
    expect(mortarStats.cooldown).toBeLessThan(1.75);
  });

  it('computes effective DPS for every weapon and makes Rail Lance a clear upgrade', () => {
    const run = createRun(55);
    const ctx = getModContext(run);
    const pd = computeWeaponStats({ id: 'pd_turret', refits: [] }, ctx);
    const auto = computeWeaponStats({ id: 'autocannon', refits: [] }, ctx);
    const flak = computeWeaponStats({ id: 'flak', refits: [] }, ctx);
    const mortar = computeWeaponStats({ id: 'mortar', refits: [] }, ctx);
    const rail = computeWeaponStats({ id: 'rail_lance', refits: [] }, ctx);

    for (const s of [pd, auto, flak, mortar, rail]) {
      expect(s.effectiveDps).toBeCloseTo(s.damage / s.cooldown, 1);
      expect(s.bonusDps).toBeGreaterThanOrEqual(s.effectiveDps);
    }
    expect(auto.effectiveDps).toBeGreaterThan(pd.effectiveDps);
    expect(flak.effectiveDps).toBeGreaterThan(pd.effectiveDps);
    expect(mortar.effectiveDps).toBeGreaterThan(pd.effectiveDps);
    expect(rail.effectiveDps).toBeGreaterThan(mortar.effectiveDps);
    expect(rail.bonusDps).toBeGreaterThan(rail.effectiveDps);
  });
});
