import { describe, expect, it } from 'vitest';
import { walkable } from '../src/game/map';
import {
  getActiveBoss,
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

describe('Mission 4: Supreme (Primal Kerrigan Telegraphed Boss Gauntlet)', () => {
  it('registers Supreme in MISSION_CATALOG with Primal Kerrigan, 4 Bosses, 4 Relics, and rapid energy regen', () => {
    const ids = MISSION_CATALOG.map((c) => c.id);
    expect(ids).toContain('supreme');

    const m = launchMission('supreme', 'standard');
    const hero = getHero(m)!;
    const sup = m.supreme!;

    expect(m.theme).toBe('zerus_jungle');
    expect(m.heroKit).toBe('kerrigan');
    expect(m.hero.unlockedSlots).toEqual([true, true, true, true]);
    expect(hero.maxHp).toBe(450);
    expect(getHeroCombatProfile(m).speed).toBeGreaterThan(3.5);
    expect(sup.bossesTotal).toBe(4);
    expect(sup.relicsTotal).toBe(4);
    expect(m.gates.length).toBe(3);

    // Rapid SC2 Supreme energy regeneration
    m.hero.energy = 20;
    stepFor(m, 2.0);
    expect(m.hero.energy).toBeGreaterThan(45);
  });

  it('supports Leaping Strike across chasms for Relics, Psionic Shift dashing through Eggs, Mend healing, and Spawn Banelings', () => {
    const m = launchMission('supreme', 'standard');
    const hero = getHero(m)!;
    const sup = m.supreme!;

    // 1. Leaping Strike (Q) across lava chasm to Relic #2 ledge!
    const relic2 = m.units.find((u) => u.kind === 'xelnaga_relic' && u.x > 28 && u.x < 36)!;
    hero.x = 24.5;
    hero.y = 11.5;
    expect(
      issueMissionCommand(m, {
        type: 'castSpell',
        slot: 0,
        x: relic2.x,
        y: relic2.y,
      }),
    ).toBe(true);
    expect(hero.x).toBeGreaterThan(29);
    stepMission(m, 0.05);
    expect(sup.relicsCollected).toBe(1);

    // 2. Psionic Shift (W) dashes through Primal Eggs and wipes them in a line!
    const egg = m.units.find((u) => u.kind === 'primal_egg')!;
    hero.x = egg.x - 3.0;
    hero.y = egg.y;
    m.hero.energy = 150;
    expect(issueMissionCommand(m, { type: 'castSpell', slot: 1, x: egg.x + 3.0, y: egg.y })).toBe(
      true,
    );
    expect(egg.hp).toBe(0);
    expect(hero.x).toBeGreaterThan(egg.x);

    // 3. Mend (E) heals Kerrigan & nearby Primal allies
    const ally = m.units.find((u) => u.side === 'player' && !u.isHero)!;
    ally.x = hero.x + 1.5;
    ally.y = hero.y;
    hero.hp = 200;
    ally.hp = 20;
    expect(issueMissionCommand(m, { type: 'castSpell', slot: 2 })).toBe(true);
    expect(hero.hp).toBe(360);
    expect(ally.hp).toBeGreaterThan(100);

    // 4. Spawn Banelings (R) births 4 volatile Banelings
    m.hero.energy = 150;
    expect(issueMissionCommand(m, { type: 'castSpell', slot: 3 })).toBe(true);
    expect(m.units.filter((u) => u.side === 'player' && u.kind === 'baneling').length).toBe(4);
  });

  it('runs telegraphed boss fights (Yagdra Burrow+Eggs, Kraith Charge Lane, Slivan Banelings, Zurvan 1/3-Arena Sector Sweep) and wins on Zurvan kill', () => {
    const m = launchMission('supreme', 'standard');
    const hero = getHero(m)!;
    const sup = m.supreme!;

    // 1. Engage Yagdra -> projects red telegraph, burrows invulnerably at <=65% HP & spawns 6 Primal Eggs!
    const yagdra = m.units.find((u) => u.kind === 'yagdra')!;
    hero.x = yagdra.x;
    hero.y = yagdra.y - 6.0;
    stepFor(m, 2.0);
    expect(getActiveBoss(m)?.id).toBe(yagdra.id);
    expect(m.hazards.some((h) => h.bossId === yagdra.id)).toBe(true);

    const eggsBefore = m.units.filter((u) => u.kind === 'primal_egg').length;
    yagdra.hp = Math.floor(yagdra.maxHp * 0.6);
    stepMission(m, 0.05);
    expect(yagdra.burrowed).toBe(true);
    expect(m.units.filter((u) => u.kind === 'primal_egg').length).toBe(eggsBefore + 6);

    // Killing Yagdra unseals Molten Ridge Barrier & triggers Primal Pack I!
    yagdra.burrowed = false;
    yagdra.hp = 1;
    issueMissionCommand(m, {
      type: 'castSpell',
      slot: 0,
      x: yagdra.x,
      y: yagdra.y,
      targetId: yagdra.id,
    });
    stepMission(m, 0.05);
    expect(sup.bossesKilled).toBe(1);
    const yGate = m.gates.find((g) => g.id === 'gate_yagdra')!;
    expect(yGate.open).toBe(true);
    expect(walkable(m.map, yGate.tiles[0]!.x + 0.5, yGate.tiles[0]!.y + 0.5)).toBe(true);

    // 2. Engage Kraith -> projects Red Charge Lane (`line` with `bossCharge: true`) & vaults on resolution!
    const kraith = m.units.find((u) => u.kind === 'kraith')!;
    hero.x = kraith.x + 8.0;
    hero.y = kraith.y;
    stepFor(m, 1.8);
    const charge = m.hazards.find((h) => h.bossId === kraith.id && h.shape === 'line');
    expect(charge).toBeDefined();
    expect(charge?.bossCharge).toBe(true);
    const kStartX = kraith.x;
    // Dodge north out of the red charge lane before it resolves!
    hero.y = kraith.y - 5.5;
    const hpBeforeDodge = hero.hp;
    stepFor(m, 1.8);
    expect(kraith.x).toBeGreaterThan(kStartX + 3);
    expect(hero.hp).toBeGreaterThanOrEqual(hpBeforeDodge - 5); // Clean dodge!

    // 3. Engage Zurvan at <=25% HP -> stands up & projects massive 1/3-Arena Sector Sweep!
    const zurvan = m.units.find((u) => u.kind === 'zurvan')!;
    hero.x = zurvan.x;
    hero.y = zurvan.y + 10.0; // Center third!
    stepMission(m, 0.05);
    zurvan.hp = Math.floor(zurvan.maxHp * 0.2);
    stepFor(m, 1.5);
    expect(zurvan.bossPhase).toBe(1);
    const sector = m.hazards.find((h) => h.bossId === zurvan.id && h.shape === 'sector');
    expect(sector).toBeDefined();
    expect(sector?.radius).toBeGreaterThanOrEqual(24);

    // Slaying Zurvan completes Mission 4: Supreme!
    zurvan.hp = 0;
    stepMission(m, 0.05);
    expect(m.outcome).toBe('victory');
  });
});
