import { describe, expect, it } from 'vitest';
import {
  castChoppaNado,
  castKlawHarpoon,
  castLeapKrump,
  castRageAbility,
  castWarGodMeteor,
  createChoppahRun,
  getRageSkulls,
  MAX_RAGE_ENERGY,
  startChoppahStage,
  stepChoppah,
  triggerPrimaryChoppa,
} from '../src/game/choppah_sim';
import { makeBunker, makeChoppahEnemy } from '../src/game/choppah_stages';
import type { ChoppahInput } from '../src/game/choppah_types';

const IDLE_INPUT: ChoppahInput = {
  moveX: 0,
  moveY: 0,
  aimAngle: -Math.PI / 2,
  aimWorld: { x: 18, y: 80 },
  holdingPrimary: false,
};

describe('GET TO DA CHOPPAH — Cuphead Counters, Bunkers & 5-Skull Rage ARPG', () => {
  it('initializes all 3 gauntlets with 3-archetype roster, conceptual bunkers, barrels, altars & Drop-Choppah', () => {
    for (const stageIdx of [0, 1, 2] as const) {
      const run = createChoppahRun(1981, stageIdx);
      expect(run.phase).toBe('title');
      startChoppahStage(run, stageIdx);
      expect(run.phase).toBe('playing');
      expect(run.clockRemaining).toBe(180);
      expect(run.enemies.length).toBeGreaterThanOrEqual(30);
      expect(run.bunkers.length).toBeGreaterThanOrEqual(3);
      expect(run.props.some((p) => p.kind === 'barrel')).toBe(true);
      expect(run.props.some((p) => p.kind === 'altar')).toBe(true);
      const boss = run.enemies.find((e) => e.id === run.bossId);
      expect(boss?.isBoss).toBe(true);
    }
  });

  it('chains 3-hit Chain-Choppa cleaves, marks foes VOLATILE, knocks them back, and spawns BISECTED death anims', () => {
    const run = createChoppahRun(2001, 0);
    startChoppahStage(run, 0);
    const b = run.berserker;
    b.pos = { x: 18, y: 92 };
    run.enemies = [
      makeChoppahEnemy(run.nextId++, 'trooper', { x: 18, y: 89.8 }, 0),
      makeChoppahEnemy(run.nextId++, 'warden', { x: 18.6, y: 89.5 }, 0),
    ];
    const [trooper, warden] = run.enemies;

    expect(triggerPrimaryChoppa(run, -Math.PI / 2)).toBe(true);
    expect(warden!.volatileTimer).toBeGreaterThan(3);
    expect(warden!.vy).toBeLessThan(-2);
    expect(run.particles.length).toBeGreaterThan(0);

    for (let i = 0; i < 10; i++) stepChoppah(run, 0.04, IDLE_INPUT);
    expect(triggerPrimaryChoppa(run, -Math.PI / 2)).toBe(true);
    expect(trooper!.hp).toBeLessThanOrEqual(0);
    expect(run.deathCounts.bisected).toBeGreaterThanOrEqual(1);
    expect(run.deathAnims.some((d) => d.deathKind === 'bisected')).toBe(true);
  });

  it('COUNTER #1 (NEON PINK PARRY): slapping a Pink Mega-Orb reflects it as a 190-dmg counter-nuke, grants +1 Rage Skull & resets Leap!', () => {
    const run = createChoppahRun(2010, 0);
    startChoppahStage(run, 0);
    run.props = [];
    run.bunkers = [];
    const b = run.berserker;
    b.pos = { x: 18, y: 90 };
    b.rageEnergy = 0;
    b.leapCd = 3.5;

    const walker = makeChoppahEnemy(run.nextId++, 'walker', { x: 18, y: 82 }, 0);
    run.enemies = [walker];
    run.projectiles.push({
      id: run.nextId++,
      team: 'enemy',
      kind: 'pink_orb',
      from: { x: 18, y: 82 },
      pos: { x: 18, y: 88.2 },
      vx: 0,
      vy: 9,
      radius: 0.6,
      damage: 22,
      splash: 0,
      parryable: true,
      reflected: false,
      age: 0,
      maxAge: 2.5,
    });

    expect(triggerPrimaryChoppa(run, -Math.PI / 2)).toBe(true);
    expect(run.parryCount).toBe(1);
    expect(getRageSkulls(b)).toBeGreaterThanOrEqual(1); // +1 full Rage Skull!
    expect(b.leapCd).toBe(0); // Instant Leap Reset on Parry!

    // Step past parry freeze -> reflected Pink Counter-Nuke slams straight back into Walker!
    for (let i = 0; i < 20; i++) stepChoppah(run, 0.03, IDLE_INPUT);
    expect(walker.hp).toBeLessThan(walker.maxHp - 150);
  });

  it('COUNTER #2 (MOLTEN ORANGE VAULT & BUNKER BREACH): Leap Krump vaults laser bars for Perfect Vault + 2x Bunker Breach!', () => {
    const run = createChoppahRun(2011, 0);
    startChoppahStage(run, 0);
    run.props = [];
    run.enemies = [];
    const b = run.berserker;
    b.pos = { x: 18, y: 78 };
    b.rageEnergy = 0;

    const bunker = makeBunker(run.nextId++, 'flame_shutter', { x: 18, y: 71 }, 0);
    bunker.hp = 160;
    run.bunkers = [bunker];
    run.hazards.push({
      id: run.nextId++,
      kind: 'laser_bar',
      pos: { x: 18, y: 74.5 },
      halfWidth: 5.0,
      vy: 0,
      angle: 0,
      angVel: 0,
      length: 0,
      radius: 0,
      maxRadius: 0,
      expandSpeed: 0,
      chargeTimer: 0,
      age: 0,
      maxAge: 3.0,
      vaultAwarded: false,
    });

    // Time Q Leap Krump over the active Molten-Orange laser bar right into the Bunker!
    expect(castLeapKrump(run, { x: 18, y: 71 })).toBe(true);
    for (let i = 0; i < 20; i++) stepChoppah(run, 0.03, IDLE_INPUT);

    expect(run.timesHit).toBe(0); // Airborne cleanly cleared the laser bar!
    expect(run.perfectVaultCount).toBeGreaterThanOrEqual(1);
    expect(bunker.destroyed).toBe(true); // 2x Breach Crit obliterated the Bunker!
    expect(run.bunkersBreached).toBe(1);
    expect(b.rageEnergy).toBeGreaterThanOrEqual(200); // Perfect Vault + Bunker Breach Rage!
    expect(b.leapCd).toBe(0); // Instant Leap Reset!
  });

  it('COUNTER #3 (ELECTRIC CYAN SHIELD-RIP): Klaw Harpoon shatters Cyan Pillbox & Warden shields for +1 Skull & 2x Vulnerability!', () => {
    const run = createChoppahRun(2012, 0);
    startChoppahStage(run, 0);
    run.props = [];
    run.enemies = [];
    const b = run.berserker;
    b.pos = { x: 18, y: 60 };
    b.rageEnergy = 0;

    const pillbox = makeBunker(run.nextId++, 'cyan_pillbox', { x: 18, y: 54 }, 0);
    run.bunkers = [pillbox];
    expect(pillbox.cyanShieldHp).toBeGreaterThan(100);

    expect(castKlawHarpoon(run, -Math.PI / 2)).toBe(true);
    expect(pillbox.cyanShieldHp).toBe(0); // Instant Shield Rip!
    expect(pillbox.vulnerableTimer).toBeGreaterThan(2);
    expect(run.shieldRipCount).toBe(1);
    expect(getRageSkulls(b)).toBeGreaterThanOrEqual(1);
  });

  it('5-RAGE-SKULL METER: 1 Skull fires piercing EX Mega-Choppa Wave; 5/5 Skulls unleashes GOD-BERSERK blowing through lasers!', () => {
    const run = createChoppahRun(2013, 0);
    startChoppahStage(run, 0);
    run.props = [];
    run.bunkers = [];
    const b = run.berserker;
    b.pos = { x: 18, y: 90 };

    // 1. Spend 1 Skull -> EX Mega-Choppa Wave pierces & bisects shielded Warden + Trooper!
    b.rageEnergy = 150;
    const warden = makeChoppahEnemy(run.nextId++, 'warden', { x: 18, y: 85 }, 0);
    const trooper = makeChoppahEnemy(run.nextId++, 'trooper', { x: 18, y: 83 }, 0);
    run.enemies = [warden, trooper];
    expect(castRageAbility(run, -Math.PI / 2, { x: 18, y: 80 })).toBe(true);
    expect(b.rageEnergy).toBe(50);
    for (let i = 0; i < 18; i++) stepChoppah(run, 0.03, IDLE_INPUT);
    expect(trooper.hp).toBeLessThanOrEqual(0);
    expect(warden.cyanShieldHp).toBe(0);

    // 2. Bank 5/5 Skulls -> WAAAGH!! GOD-BERSERK MODE blows straight through an active Molten-Orange Laser Bar!
    b.rageEnergy = MAX_RAGE_ENERGY;
    expect(castRageAbility(run, -Math.PI / 2, { x: 18, y: 80 })).toBe(true);
    expect(b.godBerserkTimer).toBeGreaterThan(7);
    run.hitStopTimer = 0;

    run.hazards.push({
      id: run.nextId++,
      kind: 'laser_bar',
      pos: { x: 18, y: b.pos.y },
      halfWidth: 5,
      vy: 0,
      angle: 0,
      angVel: 0,
      length: 0,
      radius: 0,
      maxRadius: 0,
      expandSpeed: 0,
      chargeTimer: 0,
      age: 0,
      maxAge: 3,
      vaultAwarded: false,
    });
    stepChoppah(run, 0.04, IDLE_INPUT);
    expect(run.timesHit).toBe(0); // Invulnerable!
    expect(run.hazards.length).toBe(0); // Blew straight through the laser bar on contact!
  });

  it('supports Choppa-Nado plasma reflect, 2-Phase Cuphead Boss shield transition, Meteor finish, Drop-Choppah clear & Clock-Out', () => {
    const run = createChoppahRun(2014, 0);
    startChoppahStage(run, 0);
    run.props = [];
    run.bunkers = [];
    const b = run.berserker;

    // 1. Choppa-Nado reflects plasma into ELECTROCUTED kill
    b.pos = { x: 18, y: 90 };
    const shooter = makeChoppahEnemy(run.nextId++, 'trooper', { x: 18, y: 85.5 }, 0);
    shooter.hp = 30;
    run.enemies = [shooter];
    run.projectiles.push({
      id: run.nextId++,
      team: 'enemy',
      kind: 'plasma',
      from: { x: 18, y: 85.5 },
      pos: { x: 18, y: 88.2 },
      vx: 0,
      vy: 12,
      radius: 0.3,
      damage: 25,
      splash: 0,
      parryable: false,
      reflected: false,
      age: 0,
      maxAge: 2,
    });
    expect(castChoppaNado(run)).toBe(true);
    for (let i = 0; i < 20; i++) stepChoppah(run, 0.03, IDLE_INPUT);
    expect(run.deathCounts.electrocuted).toBeGreaterThanOrEqual(1);

    // 2. Boss Phase 2 transition raises Cyan Shield at <= 55% HP, then Meteor finishes Boss & Choppah clears stage!
    const run2 = createChoppahRun(2015, 0);
    startChoppahStage(run2, 0);
    const boss = run2.enemies.find((e) => e.id === run2.bossId)!;
    boss.hp = Math.round(boss.maxHp * 0.56);
    run2.berserker.pos = { x: boss.pos.x, y: boss.pos.y + 2.2 };
    triggerPrimaryChoppa(run2, -Math.PI / 2);
    expect(boss.bossPhase).toBe(2);
    expect(boss.cyanShieldHp).toBeGreaterThan(0);

    boss.hp = 140;
    run2.berserker.rageEnergy = MAX_RAGE_ENERGY;
    expect(castWarGodMeteor(run2, boss.pos)).toBe(true);
    for (let i = 0; i < 30; i++) stepChoppah(run2, 0.03, IDLE_INPUT);
    expect(run2.bossDefeated).toBe(true);

    run2.berserker.pos = { ...run2.dropChoppahPos };
    stepChoppah(run2, 0.04, IDLE_INPUT);
    expect(run2.phase).toBe('stage_clear');

    // 3. Clock-Out when 3:00 expires
    const timed = createChoppahRun(2016, 0);
    startChoppahStage(timed, 0);
    timed.clockRemaining = 0.02;
    stepChoppah(timed, 0.05, IDLE_INPUT);
    expect(timed.phase).toBe('clock_out');
  });
});
