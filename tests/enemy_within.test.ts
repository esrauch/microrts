import { describe, expect, it } from 'vitest';
import { MISSION_UNIT_DEFS } from '../src/game/loadout';
import { walkable } from '../src/game/map';
import {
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

describe('Mission 3: Enemy Within (Zerg Mobile-Hive & Evolution)', () => {
  it('registers Enemy Within in MISSION_CATALOG and starts Niadra as a Larval Parasite', () => {
    const ids = MISSION_CATALOG.map((c) => c.id);
    expect(ids).toEqual(['breakout', 'ghost_of_a_chance', 'enemy_within']);

    const m = launchMission('enemy_within', 'standard');
    expect(m.theme).toBe('protoss_ship');
    expect(m.heroKit).toBe('niadra');
    expect(m.enemyWithin?.evolutionTier).toBe(0);
    expect(m.enemyWithin?.biomass).toBe(0);
    expect(m.enemyWithin?.protossTotal).toBeGreaterThanOrEqual(70);
    expect(m.enemyWithin?.escapePodsTotal).toBe(4);
    expect(m.gates.length).toBe(4);
    expect(m.map.width).toBe(120);
    expect(m.map.height).toBe(84);
    expect(m.hero.unlockedSlots).toEqual([true, false, false, false]);
    expect(getHero(m)?.maxHp).toBe(100);
    // Authentic SC2 melee Larva stats (not Tosh's 5.4-range rifle!) & Zerg/Protoss SC2 baselines
    const larvaProfile = getHeroCombatProfile(m);
    expect(larvaProfile.range).toBeLessThan(1.5);
    expect(larvaProfile.damage).toBe(10);
    expect(MISSION_UNIT_DEFS.zergling.hp).toBe(35);
    expect(MISSION_UNIT_DEFS.zergling.damage).toBe(5);
    expect(MISSION_UNIT_DEFS.roach.hp).toBe(145);
    expect(MISSION_UNIT_DEFS.roach.damage).toBe(16);
    expect(MISSION_UNIT_DEFS.hydralisk.hp).toBe(80);
    expect(MISSION_UNIT_DEFS.hydralisk.damage).toBe(12);
    expect(MISSION_UNIT_DEFS.hydralisk.bonusStructure).toBeUndefined();
    expect(MISSION_UNIT_DEFS.stalker.speed).toBeGreaterThan(MISSION_UNIT_DEFS.roach.speed);
    expect(MISSION_UNIT_DEFS.immortal.bonusArmored).toBe(30);
  });

  it('infests Giant Ursadons, consumes Cubs to evolve Tiers 1-3, and spawns Zerglings, Roaches & Hydralisks', () => {
    const m = launchMission('enemy_within', 'standard');
    const hero = getHero(m)!;
    const ew = m.enemyWithin!;

    // 1. Infest Giant Ursadon #1 with Parasitic Invasion (Q)
    const ursadon1 = m.units.find((u) => u.kind === 'ursadon' && !u.zoneTag)!;
    hero.x = ursadon1.x - 2.0;
    hero.y = ursadon1.y;
    expect(
      issueMissionCommand(m, {
        type: 'castSpell',
        slot: 0,
        x: ursadon1.x,
        y: ursadon1.y,
        targetId: ursadon1.id,
      }),
    ).toBe(true);
    expect(ursadon1.side).toBe('player');
    expect(ursadon1.isSwarm).toBe(true);
    expect(ursadon1.passivePrey).toBe(false);
    expect(ew.biomass).toBe(45);

    // 2. Consume 2 Ursadon Cubs (+30 Biomass each -> 105 Biomass) -> Evolves into Broodmother Tier 1!
    const cubs = m.units.filter((u) => u.kind === 'critter');
    for (let i = 0; i < 2; i++) {
      const cub = cubs[i]!;
      m.hero.cooldowns[0] = 0;
      hero.x = cub.x - 1.5;
      hero.y = cub.y;
      expect(
        issueMissionCommand(m, {
          type: 'castSpell',
          slot: 0,
          x: cub.x,
          y: cub.y,
          targetId: cub.id,
        }),
      ).toBe(true);
    }
    expect(ew.biomass).toBeGreaterThanOrEqual(100);
    expect(ew.evolutionTier).toBe(1);
    expect(hero.maxHp).toBe(420);
    expect(getHeroCombatProfile(m).range).toBe(1.6);
    expect(getHeroCombatProfile(m).damage).toBe(24);
    expect(getHeroCombatProfile(m).speed).toBe(2.9);
    expect(m.hero.unlockedSlots[1]).toBe(true);
    expect(m.units.filter((u) => u.side === 'player' && u.kind === 'zergling').length).toBe(4);
    expect(m.checkpoint?.label).toBe('Broodmother Evolved');

    // 3. Consume remaining cubs + infest Alpha Ursadon Bonus -> reaches Tier 2 (Roaches) & Tier 3 (Hydralisks)!
    const alphaUrsadon = m.units.find((u) => u.zoneTag === 'bonus_ursadon')!;
    m.hero.cooldowns[0] = 0;
    hero.x = alphaUrsadon.x - 2.0;
    hero.y = alphaUrsadon.y;
    expect(
      issueMissionCommand(m, {
        type: 'castSpell',
        slot: 0,
        x: alphaUrsadon.x,
        y: alphaUrsadon.y,
        targetId: alphaUrsadon.id,
      }),
    ).toBe(true);
    expect(ew.bonusUrsadonInfested).toBe(true);

    for (let i = 2; i < cubs.length; i++) {
      const cub = cubs[i]!;
      if (cub.hp <= 0) continue;
      m.hero.cooldowns[0] = 0;
      hero.x = cub.x - 1.5;
      hero.y = cub.y;
      issueMissionCommand(m, {
        type: 'castSpell',
        slot: 0,
        x: cub.x,
        y: cub.y,
        targetId: cub.id,
      });
    }
    expect(ew.biomass).toBeGreaterThanOrEqual(340);
    expect(ew.evolutionTier).toBe(3);
    expect(m.hero.unlockedSlots).toEqual([true, true, true, true]);

    // 4. Spawn Zerglings (W), Roaches (E), and Hydralisks (R) directly from Niadra!
    m.hero.energy = 200;
    expect(issueMissionCommand(m, { type: 'castSpell', slot: 1 })).toBe(true);
    expect(issueMissionCommand(m, { type: 'castSpell', slot: 2 })).toBe(true);
    expect(issueMissionCommand(m, { type: 'castSpell', slot: 3 })).toBe(true);
    expect(m.units.filter((u) => u.side === 'player' && u.kind === 'roach').length).toBe(2);
    expect(m.units.filter((u) => u.side === 'player' && u.kind === 'hydralisk').length).toBe(2);
    expect(ew.supplyUsed).toBeGreaterThanOrEqual(12);
  });

  it('regenerates Protoss plasma shields out of combat, survives Warp Drive Meltdown in Stasis Zone, opens Bridge, and wins on Escape Pod destruction', () => {
    const m = launchMission('enemy_within', 'standard');
    const hero = getHero(m)!;
    const ew = m.enemyWithin!;

    // 1. Protoss plasma shield regeneration + room bulkhead unsealing + Gateway warp-ins
    const stalker = m.units.find((u) => u.side === 'enemy' && u.kind === 'stalker')!;
    expect(stalker.maxShield).toBeGreaterThan(0);
    stalker.shield = 20;
    stalker.shieldRegenDelay = 5.0;
    stepFor(m, 6.2);
    expect(stalker.shield).toBeGreaterThan(25);

    const bioGate = m.gates.find((g) => g.id === 'gate_bio_wing')!;
    const bioTile = bioGate.tiles[0]!;
    expect(bioGate.open).toBe(false);
    expect(walkable(m.map, bioTile.x + 0.5, bioTile.y + 0.5)).toBe(false);
    for (const u of m.units) {
      if (u.clearGateId === 'gate_bio_wing') u.hp = 0;
    }
    stepMission(m, 0.05);
    expect(bioGate.open).toBe(true);
    expect(walkable(m.map, bioTile.x + 0.5, bioTile.y + 0.5)).toBe(true);

    // Protoss Gateway warps in reinforcements once its room defenders are thinned & Niadra nears it
    const gw = m.units.find((u) => u.kind === 'gateway')!;
    for (const u of m.units) {
      if (
        u.side === 'enemy' &&
        !u.isStructure &&
        !u.passivePrey &&
        Math.hypot(u.x - gw.x, u.y - gw.y) <= 14
      ) {
        u.hp = 0;
      }
    }
    stepMission(m, 0.05);
    const beforeCount = m.units.length;
    hero.x = gw.x - 8;
    hero.y = gw.y;
    gw.spawnTimer = 0.05;
    stepMission(m, 0.1);
    expect(m.units.length).toBeGreaterThan(beforeCount);

    // 2. Bridge Blast Door is sealed until Warp Drive meltdown
    const bridgeGate = m.gates.find((g) => g.id === 'gate_bridge')!;
    const gateTile = bridgeGate.tiles[0]!;
    expect(bridgeGate.open).toBe(false);
    expect(walkable(m.map, gateTile.x + 0.5, gateTile.y + 0.5)).toBe(false);

    // 3. Destroy Warp Drive -> triggers 26s 2-room Meltdown countdown!
    const warpDrive = m.units.find((u) => u.kind === 'warp_drive')!;
    warpDrive.hp = 0;
    stepMission(m, 0.05);
    expect(ew.stage).toBe('escape_meltdown');
    expect(ew.meltdownTimer).toBeGreaterThan(24);

    // 4. Sprint Niadra into Stasis Safe Zone -> survives overload, Bridge opens, 85s Escape Pod timer starts!
    hero.x = ew.stasisSafeZone.x;
    hero.y = ew.stasisSafeZone.y;
    stepMission(m, 0.05);
    expect(bridgeGate.open).toBe(true);
    expect(walkable(m.map, gateTile.x + 0.5, gateTile.y + 0.5)).toBe(true);
    expect(ew.stage).toBe('destroy_pods');
    expect(ew.podLaunchTimer).toBeGreaterThan(80);
    expect(hero.hp).toBeGreaterThan(0);

    // 5. Destroying all 4 Escape Pods freezes launch timer; victory triggers once Bridge Protoss are purged too!
    for (const u of m.units) {
      if (u.kind === 'escape_pod') u.hp = 0;
    }
    stepMission(m, 0.05);
    expect(ew.podLaunchTimer).toBeNull();
    expect(ew.minPodTimerAtClear).toBeGreaterThan(20);
    expect(m.outcome).toBe('playing'); // Bridge Protoss still alive!

    for (const u of m.units) {
      if (u.side === 'enemy' && !u.passivePrey && u.x >= ew.bridgeMinX) u.hp = 0;
    }
    stepMission(m, 0.05);
    expect(m.outcome).toBe('victory');
  });
});
