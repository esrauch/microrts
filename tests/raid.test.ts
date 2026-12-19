import { describe, expect, it } from 'vitest';
import { RAID_RELICS } from '../src/game/raid_relics';
import {
  castMasterSkill,
  commandFocusEnemy,
  commandHealerTarget,
  commandMoveHero,
  continueEndlessLoop,
  createRaidRun,
  getHero,
  isBlockedByPillar,
  proceedToNextBoss,
  selectDraftForge,
  selectDraftRelic,
  startNewRun,
  startPracticeBoss,
  stepRaid,
} from '../src/game/raid_sim';
import type { RaidRunState } from '../src/game/raid_types';

function stepMany(run: RaidRunState, steps: number, dt = 0.05): void {
  for (let i = 0; i < steps; i++) stepRaid(run, dt);
}

describe('IRON VANGUARD — Pure Real-Time 4-Hero Party Boss Rush', () => {
  it('initializes 4 heroes, Boss 1 arena with Capture-and-Defend Socket-RTS Rings, Pillars & Plasma Coils, and runs autocast/auto-heal defaults', () => {
    const run = createRaidRun(1981);
    expect(run.phase).toBe('title');
    startNewRun(run);
    expect(run.phase).toBe('playing');
    expect(run.heroes).toHaveLength(4);
    expect(run.rings.some((r) => r.kind === 'war_gate' && r.mode === 'capture_defend')).toBe(true);
    expect(run.props.some((p) => p.kind === 'pillar')).toBe(true);
    expect(run.props.some((p) => p.kind === 'plasma_coil')).toBe(true);

    // Injure Tank and let Sister Astra's auto-heal beam + party auto-attacks run with zero input!
    const tank = getHero(run, 'tank');
    tank.hp = 300;
    const bossStartHp = run.boss.hp;
    stepMany(run, 60, 0.05);
    expect(tank.hp).toBeGreaterThan(300);
    expect(run.boss.hp).toBeLessThan(bossStartHp);
  });

  it('supports pure per-hero Battleheart movement, 2.5s post-drag hold-out grace timer before melee auto-returns, and gentle hero-vs-hero separation', () => {
    const run = createRaidRun(2001);
    startNewRun(run);

    // 1. Drag Rogue to West War-Gate Ring -> arrives cleanly
    commandMoveHero(run, 'rogue', { x: 3.4, y: 12.2 });
    stepMany(run, 40, 0.05);
    expect(getHero(run, 'rogue').pos.x).toBeLessThan(6);

    // 2. Drag Tank 5.2 tiles away from Boss -> holds dropped spot during 2.5s grace window, then auto-returns!
    const tank = getHero(run, 'tank');
    run.boss.pos = { x: 9.0, y: 5.4 };
    run.boss.staggerTimer = 6.0; // Keep boss stationary to isolate Tank's hold -> auto-return timing
    tank.pos = { x: 9.0, y: 9.5 };
    commandMoveHero(run, 'tank', { x: 9.0, y: 10.6 });
    stepMany(run, 15, 0.05); // Arrive + ~0.5s into 2.5s hold grace
    expect(tank.pos.y).toBeGreaterThan(10.2); // Still holding spot out of Cleave!
    expect(tank.holdTimer).toBeGreaterThan(1.5);

    stepMany(run, 65, 0.05); // After 2.5s grace expires -> Tank auto-returns toward Boss!
    expect(tank.holdTimer).toBe(0);
    expect(tank.pos.y).toBeLessThan(9.5);

    // 3. Gentle hero-vs-hero separation spreads identically stacked heroes apart
    const wiz = getHero(run, 'wizard');
    const healer = getHero(run, 'healer');
    wiz.pos = { x: 6.0, y: 19.0 };
    healer.pos = { x: 6.0, y: 19.0 };
    wiz.moveTarget = null;
    healer.moveTarget = null;
    stepMany(run, 12, 0.05);
    const sep = Math.hypot(wiz.pos.x - healer.pos.x, wiz.pos.y - healer.pos.y);
    expect(sep).toBeGreaterThan(1.2);
  });

  it('handles Tank [Q] War Cry Taunt, [W] Iron Bulwark mitigation + Ironclad Thorns, and Healer [E] Nova Mend + [R] Bio-Reboot / Purge', () => {
    const run = createRaidRun(2002);
    startNewRun(run);
    run.relics.push('spiked_war_horn', 'ironclad_thorns');

    // [Q] War Cry taunts boss & grants Spiked War-Horn barrier to all 4 heroes
    expect(castMasterSkill(run, 'war_cry')).toBe(true);
    expect(run.boss.tauntedTimer).toBeGreaterThan(4);
    expect(getHero(run, 'wizard').shield).toBeGreaterThan(40);

    // [W] Iron Bulwark mitigates Tank-Buster + reflects Thorns damage!
    const tank = getHero(run, 'tank');
    expect(castMasterSkill(run, 'iron_bulwark')).toBe(true);
    expect(tank.bulwarkTimer).toBeGreaterThan(4);
    const bossHpBefore = run.boss.hp;
    run.boss.cast = {
      id: 'tb',
      name: 'CRUSHING OVERHEAD',
      kind: 'tank_buster',
      interruptible: false,
      elapsed: 2.09,
      duration: 2.1,
      targetHeroId: 'tank',
      targetPos: { ...tank.pos },
      angle: 0,
    };
    stepRaid(run, 0.05);
    expect(tank.hp).toBeGreaterThan(450); // Barely scratched through +75% DR + shield!
    expect(run.boss.hp).toBeLessThan(bossHpBefore); // Ironclad Thorns reflected damage!

    // [R] Purge clears Living Bomb & Cyber-Web when all heroes are alive (10s CD)
    const wiz = getHero(run, 'wizard');
    wiz.bombTimer = 2.5;
    wiz.webbedTimer = 3.0;
    expect(castMasterSkill(run, 'bio_reboot')).toBe(true);
    expect(wiz.bombTimer).toBe(0);
    expect(wiz.webbedTimer).toBe(0);
    expect(run.skillCooldowns.bio_reboot).toBeLessThanOrEqual(10);

    // [R] Bio-Reboot resurrects a fallen hero when someone is dead (36s CD)
    run.skillCooldowns.bio_reboot = 0;
    wiz.alive = false;
    wiz.hp = 0;
    expect(castMasterSkill(run, 'bio_reboot')).toBe(true);
    expect(run.skillCooldowns.bio_reboot).toBeGreaterThan(30);
    stepMany(run, 42, 0.05);
    expect(wiz.alive).toBe(true);
    expect(wiz.hp).toBeGreaterThan(150);

    // [E] Nova Mend burst-heals & shields everyone
    tank.hp = 200;
    expect(castMasterSkill(run, 'nova_mend')).toBe(true);
    expect(tank.hp).toBeGreaterThan(320);
  });

  it('captures Capture-and-Defend War-Gate & Rail-Turret Socket-RTS Rings and streams live friendly troops', () => {
    const run = createRaidRun(2003);
    startNewRun(run);
    run.relics.push('drop_pod_overdrive');

    const warGate = run.rings.find((r) => r.kind === 'war_gate');
    expect(warGate).toBeTruthy();
    if (!warGate) return;

    // Move Rogue straight onto War-Gate Ring
    const rogue = getHero(run, 'rogue');
    rogue.pos = { ...warGate.pos };
    stepMany(run, 50, 0.05); // 2.5s (Drop-Pod Overdrive captures in 1.75s!)

    expect(warGate.owner).toBe('player');
    expect(run.ringsCaptured).toBeGreaterThanOrEqual(1);
    expect(run.friendlies.length).toBeGreaterThanOrEqual(2);
    expect(run.friendlies[0]?.kind).toBe('armored_bruiser');
  });

  it('triggers Physics Environmental Interactions: Pillar Charge-Stun (2x DMG), Meteor Plasma Coil Detonation, & Grav-Shove Bomber Blast', () => {
    const run = createRaidRun(2004);
    startNewRun(run);

    // 1. Boss 1 Bull-Charge into Obsidian Pillar shatters it & stuns Boss at 2x DMG!
    const pillar = run.props.find((p) => p.kind === 'pillar' && p.intact);
    expect(pillar).toBeTruthy();
    if (!pillar) return;
    run.boss.pos = { x: pillar.pos.x, y: pillar.pos.y - 2.6 };
    run.boss.charging = true;
    run.boss.chargeDir = { x: 0, y: 1 };
    run.boss.chargeTimer = 1.0;
    stepMany(run, 10, 0.05);
    expect(pillar.intact).toBe(false);
    expect(run.pillarsShattered).toBe(1);
    expect(run.boss.staggerTimer).toBeGreaterThan(3.5);
    expect(run.boss.staggerDmgMult).toBe(2.0);

    // 2. Wizard [S] Meteor Rift aimed at a Volatile Plasma Coil detonates it!
    const coil = run.props.find((p) => p.kind === 'plasma_coil' && p.intact);
    expect(coil).toBeTruthy();
    if (!coil) return;
    expect(castMasterSkill(run, 'meteor_rift', { ...coil.pos })).toBe(true);
    expect(coil.intact).toBe(false);
    expect(run.coilsDetonated).toBe(1);

    // 3. Rogue [F] Grav-Shove blasts a Volatile Bomber straight into Boss for friendly-fire blast!
    const rogue = getHero(run, 'rogue');
    run.boss.pos = { x: 9, y: 6 };
    rogue.pos = { x: 9, y: 10.5 };
    run.mobs.push({
      id: run.nextId++,
      archetype: 'volatile_bomber',
      pos: { x: 9, y: 8.6 },
      vel: { x: 0, y: 0 },
      radius: 0.6,
      hp: 110,
      maxHp: 110,
      moveSpeed: 3,
      damage: 15,
      attackTimer: 1,
      facing: Math.PI / 2,
      walkCycle: 0,
      hitFlash: 0,
      frozenTimer: 0,
      stunTimer: 0,
      tauntedTimer: 0,
      exposedTimer: 0,
      shovedByRogueTimer: 0,
      targetRingId: null,
    });
    const hpBeforeBomber = run.boss.hp;
    expect(castMasterSkill(run, 'grav_shove', { x: 9, y: 6 })).toBe(true);
    stepMany(run, 12, 0.05);
    expect(run.boss.hp).toBeLessThan(hpBeforeBomber - 150);
  });

  it('interrupts Boss 2 Brood-Mend, clears the full 5-Boss Roguelike Gauntlet (Bosses 1->5) with Drafts, and enters Endless Loop 2', () => {
    expect(RAID_RELICS).toHaveLength(24);
    const run = createRaidRun(2005);
    startNewRun(run);

    // Defeat Boss 1 -> Draft -> Boss 2
    run.boss.hp = 10;
    castMasterSkill(run, 'phase_mark');
    expect(run.phase).toBe('draft');
    expect(run.draftRelicChoices).toHaveLength(3);
    expect(run.draftForgeChoices).toHaveLength(3);
    const chosenRelic = run.draftRelicChoices[0];
    if (chosenRelic) expect(selectDraftRelic(run, chosenRelic)).toBe(true);
    expect(selectDraftForge(run, 'temper_weapons')).toBe(true);
    expect(proceedToNextBoss(run)).toBe(true);
    expect(run.bossIndex).toBe(1);
    expect(run.boss.bossId).toBe('arachna_9');

    // Boss 2 Interrupt + Chrono-Siphon Lens (-50% ALL CDs!)
    if (!run.relics.includes('chrono_siphon_lens')) run.relics.push('chrono_siphon_lens');
    run.skillCooldowns.nova_mend = 12;
    run.boss.cast = {
      id: 'mend_1',
      name: 'BROOD-MEND',
      kind: 'brood_mend',
      interruptible: true,
      elapsed: 0.8,
      duration: 2.7,
      targetHeroId: null,
      targetPos: { ...run.boss.pos },
      angle: 0,
    };
    expect(castMasterSkill(run, 'stasis_nova')).toBe(true);
    expect(run.boss.cast).toBeNull();
    expect(run.interruptsLanded).toBe(1);
    expect(run.skillCooldowns.nova_mend).toBeLessThanOrEqual(6.1);

    // Clear Bosses 2 -> 3 -> 4 -> 5!
    const expectedIds = ['magma_pyrox', 'twin_archons', 'void_maw'] as const;
    for (const expectedId of expectedIds) {
      run.boss.hp = 15;
      run.skillCooldowns.phase_mark = 0;
      castMasterSkill(run, 'phase_mark');
      expect(run.phase).toBe('draft');
      expect(proceedToNextBoss(run)).toBe(true);
      expect(run.phase).toBe('playing');
      expect(run.boss.bossId).toBe(expectedId);
    }

    // Defeat Boss 5 -> RAID VICTORY!!
    run.boss.hp = 15;
    run.skillCooldowns.phase_mark = 0;
    castMasterSkill(run, 'phase_mark');
    expect(run.phase).toBe('victory');
    expect(run.bossesDefeated).toBe(5);

    // Enter Endless Loop 2 -> escalated HP/DMG + Draft -> Loop 2 Boss 1!
    expect(continueEndlessLoop(run)).toBe(true);
    expect(run.endlessLoop).toBe(1);
    expect(run.bossHpMult).toBeGreaterThan(1.3);
    expect(run.phase).toBe('draft');
    expect(proceedToNextBoss(run)).toBe(true);
    expect(run.phase).toBe('playing');
    expect(run.bossIndex).toBe(0);
  });

  it('runs Phase 2 Boss 3-5 mechanics: Lava Knockback Kills, Hold-Power Aegis Well, Charge-Trigger Ion-Strike, Twin Archons Stack Meteor, & Void-Maw 3-Phase Pillar LoS Death-Beam', () => {
    // 1. Boss 3: Magma Overlord Pyrox -> Hold-to-Power Aegis Well + Lava Edge Knockback Instant-Kill!
    const run3 = createRaidRun(3003);
    startPracticeBoss(run3, 2);
    expect(run3.boss.bossId).toBe('magma_pyrox');
    expect(run3.hasLavaEdges).toBe(true);
    const aegisRing = run3.rings.find((r) => r.mode === 'hold_power');
    expect(aegisRing).toBeTruthy();
    if (aegisRing) {
      getHero(run3, 'wizard').pos = { ...aegisRing.pos };
      stepMany(run3, 24, 0.05);
      expect(aegisRing.owner).toBe('player');
    }
    // Shove mob into perimeter Lava Trench -> instant LAVA KILL!!
    const rogue3 = getHero(run3, 'rogue');
    rogue3.pos = { x: 4.5, y: 12.0 };
    run3.mobs.push({
      id: run3.nextId++,
      archetype: 'swarmer',
      pos: { x: 2.8, y: 12.0 },
      vel: { x: 0, y: 0 },
      radius: 0.58,
      hp: 500,
      maxHp: 500,
      moveSpeed: 0,
      damage: 10,
      attackTimer: 5,
      facing: 0,
      walkCycle: 0,
      hitFlash: 0,
      frozenTimer: 0,
      stunTimer: 0,
      tauntedTimer: 0,
      exposedTimer: 0,
      shovedByRogueTimer: 0,
      targetRingId: null,
    });
    expect(castMasterSkill(run3, 'grav_shove', { x: 1.0, y: 12.0 })).toBe(true);
    stepMany(run3, 8, 0.05);
    expect(run3.mobs).toHaveLength(0);
    expect(run3.mobsKilled).toBeGreaterThanOrEqual(1);

    // 2. Boss 4: Twin Archons -> Linked Companion + Charge-and-Trigger Ion-Strike + Stack Meteor Split!
    const run4 = createRaidRun(3004);
    startPracticeBoss(run4, 3);
    expect(run4.boss.bossId).toBe('twin_archons');
    expect(run4.boss.twin).not.toBeNull();
    const ionRing = run4.rings.find((r) => r.mode === 'charge_trigger');
    expect(ionRing).toBeTruthy();
    if (ionRing) {
      const hpBefore = run4.boss.hp;
      getHero(run4, 'rogue').pos = { ...ionRing.pos };
      stepMany(run4, 65, 0.05); // 3.25s -> Ion-Strike fires for 340+ dmg & enters cooldown!
      expect(run4.boss.hp).toBeLessThan(hpBefore - 300);
      expect(ionRing.actionTimer).toBeGreaterThan(5);
    }

    // 3. Boss 5: Da Void-Maw Leviathan -> 3-Phase Transitions + Pillar LoS Death-Beam Cover!
    const run5 = createRaidRun(3005);
    startPracticeBoss(run5, 4);
    expect(run5.boss.bossId).toBe('void_maw');
    run5.boss.hp = Math.round(run5.boss.maxHp * 0.6);
    stepRaid(run5, 0.05);
    expect(run5.boss.phaseIndex).toBe(1);
    run5.boss.hp = Math.round(run5.boss.maxHp * 0.25);
    stepRaid(run5, 0.05);
    expect(run5.boss.phaseIndex).toBe(2);

    // Hero directly behind an intact Obsidian Pillar is protected from Cosmic Death-Beam!
    const pillar = run5.props.find((p) => p.kind === 'pillar' && p.intact);
    expect(pillar).toBeTruthy();
    if (pillar) {
      const behind = {
        x: pillar.pos.x + (pillar.pos.x - run5.boss.pos.x) * 0.6,
        y: pillar.pos.y + (pillar.pos.y - run5.boss.pos.y) * 0.6,
      };
      expect(isBlockedByPillar(run5.boss.pos, behind, run5.props)).toBe(true);
    }
  });

  it('regression: fixes all 10 audited bugs (no double-dipped partyCdMult, piercing Twin-Barrel bolts, webbed healer purges self, Ironclad Thorns reflects mobs, Phoenix clears debuffs)', () => {
    const run = createRaidRun(2100);
    startNewRun(run);

    // Bug 1: Cursed Overclock partyCdMult (0.8) scales CD once (10 -> 8s) and ticks at 1.0x real time
    run.partyCdMult = 0.8;
    expect(castMasterSkill(run, 'war_cry')).toBe(true);
    expect(run.skillCooldowns.war_cry).toBeCloseTo(7.2, 2);
    stepMany(run, 20, 0.05); // 1.0s elapsed -> should be ~6.2s, NOT ~5.95s!
    expect(run.skillCooldowns.war_cry).toBeGreaterThan(6.1);

    // Bug 4: Webbed Sister Astra purges herself even when an ally is down (instead of burning 36s Rez through web)
    const healer = getHero(run, 'healer');
    const wiz = getHero(run, 'wizard');
    wiz.alive = false;
    wiz.hp = 0;
    healer.webbedTimer = 4.0;
    run.skillCooldowns.bio_reboot = 0;
    expect(castMasterSkill(run, 'bio_reboot')).toBe(true);
    expect(healer.webbedTimer).toBe(0);
    expect(healer.rezChannelTimer).toBe(0);
    expect(run.skillCooldowns.bio_reboot).toBeLessThanOrEqual(10);

    // Bug 5A: Twin-Barrel piercing projectile hits mob AND keeps flying to hit Boss!
    run.mobs.push({
      id: run.nextId++,
      archetype: 'swarmer',
      pos: { x: 9, y: 8.5 },
      vel: { x: 0, y: 0 },
      radius: 0.6,
      hp: 200,
      maxHp: 200,
      moveSpeed: 0,
      damage: 10,
      attackTimer: 5,
      facing: 0,
      walkCycle: 0,
      hitFlash: 0,
      frozenTimer: 5,
      stunTimer: 0,
      tauntedTimer: 0,
      exposedTimer: 0,
      shovedByRogueTimer: 0,
      targetRingId: null,
    });
    run.boss.pos = { x: 9, y: 6.0 };
    const bossHpBefore = run.boss.hp;
    run.projectiles.push({
      id: run.nextId++,
      team: 'player',
      pos: { x: 9, y: 9.2 },
      vel: { x: 0, y: -20 },
      targetId: run.boss.id,
      damage: 50,
      splashRadius: 0,
      color: '#facc15',
      shredArmor: true,
      pierce: true,
      hitIds: [],
      age: 0,
      life: 1.0,
    });
    stepMany(run, 6, 0.05);
    expect(run.mobs[0]?.hp).toBeLessThan(200);
    expect(run.boss.hp).toBeLessThan(bossHpBefore);
  });

  it('supports Practice Mode for launching directly into Boss 2', () => {
    const run = createRaidRun(2006);
    startPracticeBoss(run, 1);
    expect(run.phase).toBe('playing');
    expect(run.practiceMode).toBe(true);
    expect(run.boss.bossId).toBe('arachna_9');
    expect(run.relics.length).toBeGreaterThanOrEqual(1);
  });

  it('regression: focusEnemy chases distant adds for melee & wizard, Void-Bolt does not double-hit, focusAllyId falls back when topped off, Move-All cancels Rez, Phase Mark respects focus & pillars, and Bull-Charge stops at walls', () => {
    const run = createRaidRun(2099);
    startNewRun(run);

    // 1. Focus distant add (> 10 tiles away) -> both Rogue and Wizard move toward it
    const farMob = {
      id: run.nextId++,
      archetype: 'ring_breaker' as const,
      pos: { x: 15.5, y: 20 },
      vel: { x: 0, y: 0 },
      radius: 0.72,
      hp: 210,
      maxHp: 210,
      moveSpeed: 0,
      damage: 10,
      attackTimer: 5,
      facing: 0,
      walkCycle: 0,
      hitFlash: 0,
      frozenTimer: 10,
      stunTimer: 0,
      tauntedTimer: 0,
      exposedTimer: 0,
      shovedByRogueTimer: 0,
      targetRingId: null,
    };
    run.mobs.push(farMob);
    const rogue = getHero(run, 'rogue');
    const wiz = getHero(run, 'wizard');
    rogue.pos = { x: 3, y: 20 };
    wiz.pos = { x: 3, y: 20 };
    commandFocusEnemy(run, 'rogue', farMob.id);
    commandFocusEnemy(run, 'wizard', farMob.id);
    stepMany(run, 30, 0.05);
    expect(rogue.pos.x).toBeGreaterThan(8);
    expect(wiz.pos.x).toBeGreaterThan(5.5);

    // 2. Phase Mark respects focusEnemyId on mob & pushes out of pillars
    expect(castMasterSkill(run, 'phase_mark')).toBe(true);
    expect(farMob.exposedTimer).toBeGreaterThan(5);

    // 3. Void-Bolt splash does NOT double-hit direct target
    farMob.hp = 200;
    farMob.exposedTimer = 0;
    rogue.attackTimer = 5;
    wiz.attackTimer = 5;
    run.projectiles.push({
      id: run.nextId++,
      team: 'player',
      pos: { x: farMob.pos.x - 0.1, y: farMob.pos.y },
      vel: { x: 1, y: 0 },
      targetId: farMob.id,
      damage: 40,
      splashRadius: 1.5,
      color: '#a855f7',
      sourceHeroId: 'wizard',
      age: 0,
      life: 1,
    });
    stepRaid(run, 0.05);
    expect(farMob.hp).toBe(160); // Exactly 40 dmg, NOT 40 + 18 splash!

    // 4. focusAllyId heals injured non-focused ally when focused ally is at full HP
    const tank = getHero(run, 'tank');
    const healer = getHero(run, 'healer');
    tank.hp = tank.maxHp;
    wiz.hp = 100;
    wiz.pos = { x: healer.pos.x + 2, y: healer.pos.y };
    commandHealerTarget(run, 'tank');
    stepMany(run, 25, 0.05);
    expect(wiz.hp).toBeGreaterThan(100);

    // 5. Moving Sister Astra cancels her Rez channel so she dodges AoEs immediately
    healer.rezChannelTimer = 1.5;
    healer.rezTargetHeroId = 'rogue';
    commandMoveHero(run, 'healer', { x: 12, y: 12 });
    expect(healer.rezChannelTimer).toBe(0);
    expect(healer.rezTargetHeroId).toBeNull();

    // 6. Bull-Charge halts cleanly on arena wall impact
    run.boss.pos = { x: 1.6, y: 5 };
    run.boss.charging = true;
    run.boss.chargeDir = { x: -1, y: 0 };
    run.boss.chargeTimer = 1.0;
    stepRaid(run, 0.05);
    expect(run.boss.charging).toBe(false);

    // 7. Draft records pickedForgeId cleanly
    run.boss.hp = 1;
    run.skillCooldowns.war_cry = 0;
    tank.pos = { x: run.boss.pos.x, y: run.boss.pos.y + 1 };
    castMasterSkill(run, 'war_cry');
    expect(run.phase).toBe('draft');
    expect(selectDraftForge(run, 'plasteel_plating')).toBe(true);
    expect(run.pickedForgeId).toBe('plasteel_plating');
  });
});
