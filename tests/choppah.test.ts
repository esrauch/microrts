import { describe, expect, it } from 'vitest';
import {
  castChoppaNado,
  castKlawHarpoon,
  castLeapKrump,
  castWarGodMeteor,
  createChoppahRun,
  startChoppahStage,
  stepChoppah,
  triggerPrimaryChoppa,
} from '../src/game/choppah_sim';
import { makeChoppahEnemy } from '../src/game/choppah_stages';
import type { ChoppahInput } from '../src/game/choppah_types';

const IDLE_INPUT: ChoppahInput = {
  moveX: 0,
  moveY: 0,
  aimAngle: -Math.PI / 2,
  aimWorld: { x: 18, y: 80 },
  holdingPrimary: false,
};

describe('GET TO DA CHOPPAH — Immortal Space Orc Berserker ARPG', () => {
  it('initializes all 3 continuous rampage gauntlets with 3-archetype roster, barrels, barricades, altars & Drop-Choppah', () => {
    for (const stageIdx of [0, 1, 2] as const) {
      const run = createChoppahRun(1981, stageIdx);
      expect(run.phase).toBe('title');
      startChoppahStage(run, stageIdx);
      expect(run.phase).toBe('playing');
      expect(run.clockRemaining).toBe(180);
      expect(run.enemies.length).toBeGreaterThanOrEqual(35);
      expect(run.props.some((p) => p.kind === 'barrel')).toBe(true);
      expect(run.props.some((p) => p.kind === 'barricade')).toBe(true);
      expect(run.props.some((p) => p.kind === 'altar')).toBe(true);
      const boss = run.enemies.find((e) => e.id === run.bossId);
      expect(boss?.isBoss).toBe(true);
    }
  });

  it('chains 3-hit Chain-Choppa cleaves, marks foes VOLATILE, knocks them back, and spawns BISECTED death anims & particles', () => {
    const run = createChoppahRun(2001, 0);
    startChoppahStage(run, 0);
    const b = run.berserker;
    b.pos = { x: 18, y: 92 };
    run.enemies = [
      makeChoppahEnemy(run.nextId++, 'trooper', { x: 18, y: 89.8 }, 0),
      makeChoppahEnemy(run.nextId++, 'warden', { x: 18.6, y: 89.5 }, 0),
    ];
    const [trooper, warden] = run.enemies;

    // Hit 1 marks volatile & knocks back
    expect(triggerPrimaryChoppa(run, -Math.PI / 2)).toBe(true);
    expect(warden!.volatileTimer).toBeGreaterThan(3);
    expect(warden!.vy).toBeLessThan(-2);
    expect(run.particles.length).toBeGreaterThan(0);

    // Step past swing cooldown & deliver Hit 2 -> kills Trooper with BISECTED death animation!
    for (let i = 0; i < 10; i++) stepChoppah(run, 0.04, IDLE_INPUT);
    expect(triggerPrimaryChoppa(run, -Math.PI / 2)).toBe(true);
    expect(trooper!.hp).toBeLessThanOrEqual(0);
    expect(run.deathCounts.bisected).toBeGreaterThanOrEqual(1);
    expect(run.deathAnims.some((d) => d.deathKind === 'bisected')).toBe(true);
  });

  it('instantly resets LEAP KRUMP cooldown on kill, vaults across lava chasms, and triggers CRATERED + VAPORIZED chain blasts', () => {
    const run = createChoppahRun(2002, 1); // Stage 2 has center slag chasm at y=56..58!
    startChoppahStage(run, 1);
    const b = run.berserker;
    b.pos = { x: 18, y: 60.5 };
    run.enemies = [
      makeChoppahEnemy(run.nextId++, 'trooper', { x: 18, y: 53.5 }, 0),
      makeChoppahEnemy(run.nextId++, 'trooper', { x: 19.6, y: 53.5 }, 0),
    ];
    run.enemies[1]!.hp = 20;

    // Vault across the lava chasm (y=56..58) onto the troopers at y=53.5!
    expect(castLeapKrump(run, { x: 18, y: 53.5 })).toBe(true);
    expect(b.leapCd).toBeGreaterThan(0);
    for (let i = 0; i < 20; i++) stepChoppah(run, 0.03, IDLE_INPUT);

    expect(b.pos.y).toBeLessThan(55); // Crossed chasm cleanly!
    expect(b.leapCd).toBe(0); // Instant Kill-Reset triggered!
    expect(run.deathCounts.cratered + run.deathCounts.vaporized).toBeGreaterThanOrEqual(2);
    expect(run.comboCount).toBeGreaterThanOrEqual(2);
  });

  it('Klaw Harpoon yanks light packs inward AND zips Berserker into heavy Walkers/Barrels with SHREDDED deaths', () => {
    const run = createChoppahRun(2003, 0);
    startChoppahStage(run, 0);
    run.props = [];
    const b = run.berserker;
    b.pos = { x: 18, y: 92 };
    const t1 = makeChoppahEnemy(run.nextId++, 'trooper', { x: 18, y: 84 }, 0);
    const t2 = makeChoppahEnemy(run.nextId++, 'trooper', { x: 19.8, y: 84 }, 0);
    run.enemies = [t1, t2];

    expect(castKlawHarpoon(run, -Math.PI / 2)).toBe(true);
    // Both troopers yanked right in front of Berserker!
    expect(t1.pos.y).toBeGreaterThan(88);
    expect(t2.pos.y).toBeGreaterThan(88);
    expect(t1.stunTimer).toBeGreaterThan(0.5);

    // Now fire Klaw Harpoon at a heavy Siege Walker -> ZIPS Berserker into Walker!
    b.harpoonCd = 0;
    const walker = makeChoppahEnemy(run.nextId++, 'walker', { x: 18, y: 83 }, 0);
    run.enemies = [walker];
    expect(castKlawHarpoon(run, -Math.PI / 2)).toBe(true);
    for (let i = 0; i < 12; i++) stepChoppah(run, 0.03, IDLE_INPUT);
    expect(b.pos.y).toBeLessThan(86);
    expect(walker.hp).toBeLessThan(walker.maxHp);
  });

  it('Choppa-Nado reflects enemy plasma into ELECTROCUTED kills and extends spin duration on kill', () => {
    const run = createChoppahRun(2004, 0);
    startChoppahStage(run, 0);
    run.props = [];
    const b = run.berserker;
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
      reflected: false,
      age: 0,
      maxAge: 2,
    });

    expect(castChoppaNado(run)).toBe(true);
    for (let i = 0; i < 20; i++) stepChoppah(run, 0.03, IDLE_INPUT);

    expect(run.deathCounts.electrocuted).toBeGreaterThanOrEqual(1);
    expect(b.spinTimer).toBeGreaterThan(1.6); // Extended by kill!
  });

  it('supports zero-pause War-God Altars, War-God Meteor, Immortal non-death knockback, Boss clear -> Drop-Choppah extraction & Clock-Out', () => {
    const run = createChoppahRun(2005, 0);
    startChoppahStage(run, 0);
    const b = run.berserker;

    // 1. Smash a War-God Altar mid-run -> instant mutation with zero pause!
    const altar = run.props.find((p) => p.kind === 'altar')!;
    b.pos = { x: altar.pos.x, y: altar.pos.y + 1.6 };
    for (let i = 0; i < 4; i++) {
      b.swingCooldown = 0;
      triggerPrimaryChoppa(run, -Math.PI / 2);
    }
    expect(altar.destroyed).toBe(true);
    expect(b.mutations.length).toBeGreaterThanOrEqual(1);
    expect(run.altarsSmashed).toBe(1);

    // 2. Immortal God-Mode: eating an enemy projectile knocks back & drains Frenzy, NEVER ends run!
    run.hitStopTimer = 0;
    run.frenzyScore = 400;
    b.invulnTimer = 0;
    run.projectiles.push({
      id: run.nextId++,
      team: 'enemy',
      kind: 'shell',
      from: { x: b.pos.x, y: b.pos.y - 2 },
      pos: { x: b.pos.x, y: b.pos.y - 0.2 },
      vx: 0,
      vy: 10,
      radius: 0.4,
      damage: 999,
      splash: 0,
      reflected: false,
      age: 0,
      maxAge: 1,
    });
    stepChoppah(run, 0.04, IDLE_INPUT);
    expect(run.phase).toBe('playing');
    expect(run.timesHit).toBe(1);
    expect(run.frenzyScore).toBeLessThan(400);

    // 3. War-God Meteor crushes Boss -> Drop-Choppah unlocks -> boarding clears stage!
    const boss = run.enemies.find((e) => e.id === run.bossId)!;
    boss.hp = 150;
    b.pos = { x: boss.pos.x, y: boss.pos.y + 4 };
    b.ultCharge = 100;
    expect(castWarGodMeteor(run, boss.pos)).toBe(true);
    for (let i = 0; i < 30; i++) stepChoppah(run, 0.03, IDLE_INPUT);
    expect(run.bossDefeated).toBe(true);

    b.pos = { ...run.dropChoppahPos };
    stepChoppah(run, 0.04, IDLE_INPUT);
    expect(run.phase).toBe('stage_clear');

    // 4. Clock-Out when 3:00 expires
    const timed = createChoppahRun(2006, 0);
    startChoppahStage(timed, 0);
    timed.clockRemaining = 0.02;
    stepChoppah(timed, 0.05, IDLE_INPUT);
    expect(timed.phase).toBe('clock_out');
  });
});
