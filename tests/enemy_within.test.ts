import { describe, expect, it } from 'vitest';
import { MISSION_UNIT_DEFS } from '../src/game/loadout';
import { walkable } from '../src/game/map';
import {
  getActiveSpellSpec,
  getHero,
  getHeroCombatProfile,
  getHostedUrsadon,
  issueMissionCommand,
  stepMission,
} from '../src/game/mission_sim';
import { launchMission, MISSION_CATALOG } from '../src/game/missions';
import type { MissionState } from '../src/game/mission_types';

function stepFor(m: MissionState, seconds: number): void {
  for (let t = 0; t < seconds; t += 0.05) stepMission(m, 0.05);
}

describe('Mission 3: Enemy Within (Authentic SC2 HotS Larva Stealth -> Host Pilot -> Broodmother Growth)', () => {
  it('starts Niadra as a tiny 45-HP non-combat stealth Larva that hides in Steam Vents from patrolling Zealots', () => {
    const ids = MISSION_CATALOG.map((c) => c.id);
    expect(ids).toEqual(['breakout', 'ghost_of_a_chance', 'enemy_within', 'supreme']);

    const m = launchMission('enemy_within', 'standard');
    const hero = getHero(m)!;
    const ew = m.enemyWithin!;

    expect(m.theme).toBe('protoss_ship');
    expect(m.heroKit).toBe('niadra');
    expect(ew.evolutionTier).toBe(0);
    expect(ew.biomass).toBe(0);
    expect(ew.steamVents.length).toBeGreaterThanOrEqual(3);
    expect(m.gates.length).toBe(4);
    expect(m.map.width).toBe(120);
    expect(m.map.height).toBe(84);
    expect(m.hero.unlockedSlots).toEqual([true, false, false, false]);

    // Tiny helpless stealth parasite — cannot fight Protoss!
    const larvaProfile = getHeroCombatProfile(m);
    expect(hero.maxHp).toBe(45);
    expect(larvaProfile.damage).toBe(0);
    expect(larvaProfile.visualScale).toBeLessThan(0.7);

    const patrolZealot = m.units.find(
      (u) => u.side === 'enemy' && u.kind === 'zealot' && (u.patrol?.length ?? 0) > 0,
    )!;
    // Larva cannot attack Protoss directly or nuke them with Q
    expect(issueMissionCommand(m, { type: 'attackTarget', targetId: patrolZealot.id })).toBe(false);
    expect(
      issueMissionCommand(m, {
        type: 'castSpell',
        slot: 0,
        x: patrolZealot.x,
        y: patrolZealot.y,
        targetId: patrolZealot.id,
      }),
    ).toBe(false);

    // Standing inside a Chamber 1 Steam Vent conceals Larva from patrols!
    const vent = ew.steamVents[0]!;
    hero.x = vent.x;
    hero.y = vent.y;
    stepMission(m, 0.05);
    expect(ew.larvaHidden).toBe(true);
    expect(m.hero.detected).toBe(false);

    // Authentic SC2 HotS Zerg/Protoss unit stats
    expect(MISSION_UNIT_DEFS.zergling.hp).toBe(35);
    expect(MISSION_UNIT_DEFS.zergling.damage).toBe(5);
    expect(MISSION_UNIT_DEFS.roach.hp).toBe(145);
    expect(MISSION_UNIT_DEFS.roach.damage).toBe(16);
    expect(MISSION_UNIT_DEFS.hydralisk.hp).toBe(80);
    expect(MISSION_UNIT_DEFS.hydralisk.damage).toBe(12);
    expect(MISSION_UNIT_DEFS.stalker.speed).toBeGreaterThan(MISSION_UNIT_DEFS.roach.speed);
    expect(MISSION_UNIT_DEFS.immortal.bonusArmored).toBe(30);
  });

  it('hijacks & pilots Giant Ursadon (Leap Stun + Consume Host), cocoons in Vent Shaft, and grows Stages 1-3 via wildlife Biomass only', () => {
    const m = launchMission('enemy_within', 'standard');
    const hero = getHero(m)!;
    const ew = m.enemyWithin!;

    // 1. Hijack Giant Ursadon #1 as Larva -> Niadra crawls INSIDE and pilots it directly!
    const ursadon1 = m.units.find((u) => u.zoneTag === 'opening_ursadon')!;
    hero.x = ursadon1.x - 1.8;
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
    expect(ew.hostedUrsadonId).toBe(ursadon1.id);
    expect(getHostedUrsadon(m)?.id).toBe(ursadon1.id);
    expect(getActiveSpellSpec(m, 0).shortName).toBe('LEAP');
    expect(getActiveSpellSpec(m, 1).shortName).toBe('CONSUME');
    expect(m.hero.unlockedSlots[1]).toBe(true);

    // 2. Giant Ursadon Leap Slam (Q) stuns & damages Protoss guards (and Protoss kills grant 0 Biomass!)
    const guard = m.units.find((u) => u.side === 'enemy' && u.clearGateId === 'gate_bio_wing')!;
    ursadon1.x = guard.x;
    ursadon1.y = guard.y + 3.5;
    const bioBefore = ew.biomass;
    expect(issueMissionCommand(m, { type: 'castSpell', slot: 0, x: guard.x, y: guard.y })).toBe(
      true,
    );
    expect(guard.stunTimer).toBeGreaterThan(1.5);
    expect(ew.biomass).toBe(bioBefore); // Protoss never grant passive Biomass!

    // 3. Consume Host (W) bursts Larva out & devours Giant Ursadon for +100 Biomass -> Find Vent!
    expect(issueMissionCommand(m, { type: 'castSpell', slot: 1 })).toBe(true);
    expect(ew.hostedUrsadonId).toBeNull();
    expect(ew.biomass).toBeGreaterThanOrEqual(100);
    expect(ew.evolutionTier).toBe(0); // Must still crawl into Vent Shaft to evolve!
    expect(ew.stage).toBe('find_vent');
    expect(m.hero.unlockedSlots[1]).toBe(false);

    // 4. Crawl into Ventilation Shaft -> 2.2s Cocoon -> Hatches into Broodmother Stage 1!
    hero.x = ew.ventZone.x;
    hero.y = ew.ventZone.y;
    stepMission(m, 0.05);
    expect(ew.cocoonTimer).not.toBeNull();
    stepFor(m, 2.5);
    expect(ew.cocoonTimer).toBeNull();
    expect(ew.evolutionTier).toBe(1);
    expect(ew.stage).toBe('destroy_warp');
    expect(hero.maxHp).toBe(300);
    expect(getHeroCombatProfile(m).range).toBe(5.0);
    expect(getHeroCombatProfile(m).canHitAir).toBe(true);
    expect(getHeroCombatProfile(m).regenAura).toBeGreaterThan(0);
    expect(m.hero.unlockedSlots[1]).toBe(true);
    expect(m.checkpoint?.label).toBe('Broodmother Hatched');

    // Verify Broodmother Regeneration Aura heals an injured nearby Zergling!
    const ling = m.units.find((u) => u.side === 'player' && u.kind === 'zergling')!;
    ling.x = hero.x + 1.0;
    ling.y = hero.y;
    ling.hp = 10;
    stepFor(m, 1.0);
    expect(ling.hp).toBeGreaterThan(14);

    // 5. Infest Bonus Alpha Ursadon #2 + consume wildlife across rooms -> grows to Stage 2 & Apex Stage 3!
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
    expect(alphaUrsadon.side).toBe('player');
    expect(alphaUrsadon.isSwarm).toBe(true);

    const cubs = m.units.filter((u) => u.kind === 'critter' && u.hp > 0);
    for (const cub of cubs) {
      if (ew.evolutionTier >= 3) break;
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
    expect(hero.maxHp).toBe(650);
    expect(getHeroCombatProfile(m).visualScale).toBeGreaterThan(1.3);
    expect(m.hero.unlockedSlots).toEqual([true, true, true, true]);

    // 6. Free supply-gated spawns work even at 0 energy!
    m.hero.energy = 0;
    expect(issueMissionCommand(m, { type: 'castSpell', slot: 1 })).toBe(true);
    expect(issueMissionCommand(m, { type: 'castSpell', slot: 2 })).toBe(true);
    expect(issueMissionCommand(m, { type: 'castSpell', slot: 3 })).toBe(true);
    expect(m.units.filter((u) => u.side === 'player' && u.kind === 'roach').length).toBe(2);
    expect(m.units.filter((u) => u.side === 'player' && u.kind === 'hydralisk').length).toBe(2);
    expect(ew.supplyUsed).toBeGreaterThanOrEqual(12);
  });

  it('regenerates Protoss plasma shields, survives Warp Drive Meltdown in Stasis Zone, opens Bridge, and wins on Escape Pod destruction', () => {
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

    // Protoss Gateway warps in reinforcements once room defenders are thinned & Niadra nears it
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
    expect(m.outcome).toBe('playing');

    for (const u of m.units) {
      if (u.side === 'enemy' && !u.passivePrey && u.x >= ew.bridgeMinX) u.hp = 0;
    }
    stepMission(m, 0.05);
    expect(m.outcome).toBe('victory');
  });
});
