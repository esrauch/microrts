import { describe, expect, it } from 'vitest';
import { getChamberGoldScale, getChamberHpScale, rollBoonChoices } from '../src/game/blitz_boons';
import { ARENA_H, ARENA_W, BLITZ_CHAMBERS, TOTAL_CHAMBERS } from '../src/game/blitz_chambers';
import {
  activateWaaagh,
  buyShopItem,
  computeOrcStats,
  createBlitzRun,
  executeSwipeCut,
  leaveShop,
  previewStatsWithBoon,
  previewSwipeCut,
  selectBoon,
  startBlitzRun,
  stepBlitz,
  triggerParryGraceIfNear,
} from '../src/game/blitz_sim';

describe('CHOPPA BLITZ simulation', () => {
  it('initializes portrait 18x24 arena with 12 chambers across 3 biomes', () => {
    expect(ARENA_W).toBe(18);
    expect(ARENA_H).toBe(24);
    expect(BLITZ_CHAMBERS.length).toBe(TOTAL_CHAMBERS);
    expect(TOTAL_CHAMBERS).toBe(12);
    expect(BLITZ_CHAMBERS[3]?.isBoss).toBe(true);
    expect(BLITZ_CHAMBERS[7]?.isBoss).toBe(true);
    expect(BLITZ_CHAMBERS[11]?.isBoss).toBe(true);

    const run = createBlitzRun(42);
    expect(run.phase).toBe('title');
    startBlitzRun(run, 0);
    expect(run.phase).toBe('playing');
    expect(run.orc.dashPips).toBe(3);
    expect(run.enemies.length).toBeGreaterThanOrEqual(3);
  });

  it('executes Orc-anchored Swift Strike, multi-slices 3 troopers for BLITZ + Pip Reset', () => {
    const run = createBlitzRun(7);
    startBlitzRun(run, 0);
    // Align Orc on the exact diagonal line with the 3 troopers in Chamber 1-1!
    run.orc.pos = { x: 3.5, y: 12.6 };
    run.enemies = run.enemies.filter((e) => e.archetype === 'trooper');
    // Place 3 troopers neatly along a single cut vector (+9, -4.5)
    run.enemies[0]!.pos = { x: 6.0, y: 11.35 };
    run.enemies[1]!.pos = { x: 8.5, y: 10.1 };
    run.enemies[2]!.pos = { x: 11.0, y: 8.85 };

    const prev = previewSwipeCut(run, 9.5, -4.75);
    expect(prev.valid).toBe(true);
    expect(prev.killCount).toBe(3);
    expect(prev.willRefundPip).toBe(true);

    const pipsBefore = run.orc.dashPips;
    const ok = executeSwipeCut(run, 9.5, -4.75);
    expect(ok).toBe(true);
    // Spent 1 pip, refunded +1 pip immediately for kills!
    expect(run.orc.dashPips).toBe(pipsBefore);
    expect(run.totalKills).toBe(3);
    expect(run.totalMultiSlices).toBe(1);
    expect(run.orc.blitzTier).toBeGreaterThanOrEqual(1);
    expect(run.corpses.length).toBe(3);
    expect(run.ribbons.length).toBe(1);
    expect(run.orc.rage).toBeGreaterThan(0);
  });

  it('physically stops frontal Shield-Warden swipes in front of the shield, crits from behind, shatters on deflect, and pierces during WAAAGH!!', () => {
    const run = createBlitzRun(11);
    startBlitzRun(run, 1);
    const warden = run.enemies.find((e) => e.archetype === 'shield_warden');
    expect(warden).toBeDefined();
    if (!warden) return;

    // Warden facing South (+PI/2). Orc starts South of Warden and slashes North straight into shield!
    warden.pos = { x: 9.0, y: 10.0 };
    warden.facing = Math.PI / 2;
    warden.hp = 140;
    warden.maxHp = 140;
    run.orc.pos = { x: 9.0, y: 14.0 };
    run.mines = [];
    run.props = [];

    const frontPreview = previewSwipeCut(run, 0, -7.0);
    expect(frontPreview.hitsBarrier).toBe(true);
    expect(frontPreview.targets.some((t) => t.id === warden.id && t.blockedByShield)).toBe(true);
    // Preview end stops IN FRONT of the Warden (y > warden.pos.y) — never phasing through!
    expect(frontPreview.end.y).toBeGreaterThan(warden.pos.y + 1.0);

    executeSwipeCut(run, 0, -7.0);
    // Frontal slash recoils in front of the shield — 0 damage & Orc stays South of the Warden!
    expect(warden.hp).toBe(140);
    expect(run.orc.pos.y).toBeGreaterThan(warden.pos.y + 1.0);
    expect(run.audioEvents).toContain('shield_clang');
    // Immediate spam swipe is prevented by the rhythmic swipe cadence cooldown!
    expect(run.orc.swipeCd).toBeGreaterThan(0.2);
    expect(executeSwipeCut(run, 0, -7.0)).toBe(false);

    // Wait out the 0.28s swipe recovery cooldown, then move Orc behind Warden (North) and slash South -> BACKSTAB CRIT!
    for (let i = 0; i < 7; i++) stepBlitz(run, 0.05, false);
    expect(run.orc.swipeCd).toBe(0);
    // Shield-Warden turns slowly (~0.48 rad/s) so even after 0.35s it barely rotates!
    expect(Math.abs(warden.facing - Math.PI / 2)).toBeLessThan(0.25);
    run.orc.pos = { x: 9.0, y: 6.0 };
    run.orc.dashPips = 3;
    const backPreview = previewSwipeCut(run, 0, 7.0);
    expect(backPreview.hitsBarrier).toBe(false);
    expect(backPreview.targets.some((t) => t.id === warden.id && t.backstab)).toBe(true);

    executeSwipeCut(run, 0, 7.0);
    expect(warden.hp).toBeLessThan(140);

    // Deflected shot shatters the Shield-Warden's front barrier!
    warden.hp = 200;
    warden.shieldFront = true;
    run.projectiles.push({
      id: 888,
      team: 'player',
      pos: { x: 9.0, y: 11.4 },
      vel: { x: 0, y: -20 },
      radius: 0.45,
      damage: 100,
      deflectable: false,
      color: '#38bdf8',
      bouncesLeft: 0,
      homing: false,
      sourceId: null,
      age: 0,
      life: 2,
    });
    for (let i = 0; i < 7; i++) stepBlitz(run, 0.05, false);
    expect(warden.shieldFront).toBe(false);
    expect(warden.hp).toBeLessThan(200);

    // WAAAGH!! Overdrive pierces frontal shields!
    warden.hp = 140;
    warden.shieldFront = true;
    warden.facing = Math.PI / 2;
    run.orc.pos = { x: 9.0, y: 14.0 };
    run.orc.rage = 100;
    run.orc.swipeCd = 0;
    expect(activateWaaagh(run)).toBe(true);
    expect(run.orc.waaaghTimer).toBeGreaterThan(0);
    executeSwipeCut(run, 0, -7.0);
    expect(warden.hp).toBeLessThan(140);
  });

  it('repels melee swipes from Aegis Repulsor 360° dome and executes it by parrying its Plasma Orb back', () => {
    const run = createBlitzRun(55);
    startBlitzRun(run, 1);
    const rep = run.enemies.find((e) => e.archetype === 'repulsor');
    expect(rep).toBeDefined();
    if (!rep) return;

    run.enemies = [rep];
    run.mines = [];
    run.props = [];
    rep.pos = { x: 9.0, y: 6.0 };
    rep.attackTimer = 0.05;
    rep.windupTimer = 0;

    // Try slashing directly into the Repulsor from South -> RECOILS off 360° dome!
    run.orc.pos = { x: 9.0, y: 11.0 };
    const frontPrev = previewSwipeCut(run, 0, -8.0);
    expect(frontPrev.hitsBarrier).toBe(true);
    expect(frontPrev.targets.some((t) => t.id === rep.id && t.blockedByBubble)).toBe(true);
    executeSwipeCut(run, 0, -8.0);
    expect(rep.hp).toBe(rep.maxHp);
    expect(run.orc.pos.y).toBeGreaterThan(rep.pos.y + 1.0);

    // Even from behind (North), 360° Repulsor Dome STILL repels melee!
    run.orc.pos = { x: 9.0, y: 2.0 };
    run.orc.dashPips = 3;
    run.orc.swipeCd = 0;
    executeSwipeCut(run, 0, 7.0);
    expect(rep.hp).toBe(rep.maxHp);

    // Move Orc back South and step until the Repulsor winds up & fires its Plasma Orb!
    run.orc.pos = { x: 9.0, y: 15.0 };
    run.orc.dashPips = 3;
    for (let i = 0; i < 45; i++) {
      stepBlitz(run, 0.05, false);
      if (run.projectiles.some((p) => p.team === 'enemy' && p.sourceId === rep.id)) break;
    }
    const orb = run.projectiles.find((p) => p.team === 'enemy' && p.sourceId === rep.id);
    expect(orb).toBeDefined();
    if (!orb) return;

    // Position Orc beside the orb and swipe horizontally across it to PARRY it back into the Repulsor!
    run.orc.pos = { x: orb.pos.x - 3.0, y: orb.pos.y };
    const parryPrev = previewSwipeCut(run, 6.0, 0);
    expect(parryPrev.deflectCount).toBe(1);
    expect(parryPrev.willRefundPip).toBe(true);

    executeSwipeCut(run, 6.0, 0);
    expect(run.totalDeflects).toBe(1);

    // Step simulation so the reflected orb slams into the Repulsor and 1-shots it!
    for (let i = 0; i < 30; i++) {
      stepBlitz(run, 0.05, false);
      if (rep.hp <= 0) break;
    }
    expect(rep.hp).toBe(0);
    expect(rep.repulsorBubble).toBe(false);
  });

  it('deflects enemy projectiles back & splits into 3 homing rokkits with Triple-Split Deflect', () => {
    const run = createBlitzRun(19);
    startBlitzRun(run, 0);
    run.orc.pos = { x: 9.0, y: 16.0 };
    run.boons.push('triple_split_deflect');
    run.projectiles.push({
      id: 999,
      team: 'enemy',
      pos: { x: 9.0, y: 12.0 },
      vel: { x: 0, y: 8 },
      radius: 0.35,
      damage: 1,
      deflectable: true,
      color: '#f97316',
      bouncesLeft: 0,
      homing: false,
      sourceId: null,
      age: 0,
      life: 4,
    });

    const prev = previewSwipeCut(run, 0, -7.0);
    expect(prev.deflectCount).toBe(1);
    expect(prev.willRefundPip).toBe(true);

    executeSwipeCut(run, 0, -7.0);
    expect(run.totalDeflects).toBe(1);
    const playerProjs = run.projectiles.filter((p) => p.team === 'player');
    // Original deflected projectile + 2 split homing rokkits = 3!
    expect(playerProjs.length).toBe(3);
  });

  it('detonates Spiked Red Plasma Mines if sliced carelessly, dropping Blitz combo & losing 1 Heart', () => {
    const run = createBlitzRun(23);
    startBlitzRun(run, 1);
    run.orc.invulnTimer = 0;
    run.orc.blitzTier = 3;
    run.orc.blitzTimer = 4;
    run.orc.pos = { x: 9.0, y: 16.0 };
    run.props = [];
    run.mines = [
      {
        id: 777,
        pos: { x: 9.0, y: 12.5 },
        vel: { x: 0, y: 0 },
        radius: 0.72,
        pulsePhase: 0,
      },
    ];

    const prev = previewSwipeCut(run, 0, -7.0);
    expect(prev.hitsMine).toBe(true);

    const hpBefore = run.orc.hp;
    executeSwipeCut(run, 0, -7.0);
    expect(run.orc.hp).toBe(hpBefore - 1);
    expect(run.orc.blitzTier).toBe(0);
    expect(run.mines.length).toBe(0);
    expect(run.audioEvents).toContain('mine_boom');
  });

  it('drains Katana-Zero Focus in Bullet-Time slow-mo and recharges rapidly on release', () => {
    const run = createBlitzRun(31);
    startBlitzRun(run, 0);
    const startFocus = run.orc.focus;

    for (let i = 0; i < 12; i++) {
      stepBlitz(run, 0.05, true);
    }
    expect(run.timeScale).toBeLessThan(0.5);
    expect(run.orc.focus).toBeLessThan(startFocus - 0.3);

    const drained = run.orc.focus;
    for (let i = 0; i < 12; i++) {
      stepBlitz(run, 0.05, false);
    }
    expect(run.timeScale).toBe(1);
    expect(run.orc.focus).toBeGreaterThan(drained + 0.25);
  });

  it('unlocks Emergent Duo Synergies only when owning both required War-God Aspects', () => {
    const rng = () => 0.01;
    // With only Thunder, no Duos should surface
    const onlyThunder = rollBoonChoices(['storm_wake'], rng);
    expect(onlyThunder.includes('merciful_krump')).toBe(false);

    // With Thunder + Pyro, Merciful Krump Duo surfaces immediately!
    const thunderPyro = rollBoonChoices(['storm_wake', 'magma_trail'], rng);
    expect(thunderPyro[0]).toBe('merciful_krump');

    // With Kreep + Crusher, Rokkit Pinball Duo surfaces!
    const kreepCrusher = rollBoonChoices(['triple_split_deflect', 'wall_slam_shockwave'], rng);
    expect(kreepCrusher[0]).toBe('rokkit_pinball');

    // With Pyro + Kreep, God-Blade Overdrive Duo surfaces!
    const pyroKreep = rollBoonChoices(['cinder_nova', 'backstab_butcher'], rng);
    expect(pyroKreep[0]).toBe('god_blade_overdrive');
  });

  it('transitions Chamber Clear -> War-God Boon Draft -> Next Chamber and supports Boss 1 & Boss 2 Victory', () => {
    const run = createBlitzRun(99);
    startBlitzRun(run, 0);

    // Clear all waves of Chamber 1-1
    run.waveIndex = run.totalWaves - 1;
    run.enemies = [];
    for (let i = 0; i < 20; i++) stepBlitz(run, 0.05, false);

    expect(run.phase).toBe('boon_draft');
    expect(run.draftChoices.length).toBe(3);

    const pick = run.draftChoices[0]!;
    expect(selectBoon(run, pick)).toBe(true);
    expect(run.boons).toContain(pick);
    // Linear campaign: immediately enters the next chamber (1-2) with no level-picking screen!
    expect(run.phase).toBe('playing');
    expect(run.chamberIndex).toBe(1);

    // Verify Boss 1 (Scrap-Colossus) spawns cleanly & clears cleanly
    startBlitzRun(run, 3);
    expect(run.boss?.bossId).toBe('scrap_colossus');
    if (run.boss) {
      run.boss.hp = 40;
      run.orc.pos = { x: run.boss.pos.x, y: run.boss.pos.y + 4 };
      executeSwipeCut(run, 0, -8);
    }
    expect(run.boss).toBeNull();
    expect(run.bossesDefeated).toBe(1);

    // Verify Boss 2 (Magma Overlord Pyrox) survives a full-HP 5-fireball deflected volley (no 1-volley cheese!),
    // AND when weakened to 160 HP, lethal deflected volley finishes him cleanly with zero null crash!
    startBlitzRun(run, 7);
    expect(run.boss?.bossId).toBe('magma_pyrox');
    run.boons.push('rokkit_pinball', 'aftershock_dive');
    if (run.boss) {
      const fullHp = run.boss.hp;
      for (let k = 0; k < 5; k++) {
        run.projectiles.push({
          id: 9000 + k,
          team: 'enemy',
          pos: { x: run.boss.pos.x + (k - 2) * 0.4, y: run.boss.pos.y + 3.5 },
          vel: { x: 0, y: 6.5 },
          radius: 0.45,
          damage: 1,
          deflectable: true,
          color: '#f97316',
          bouncesLeft: 0,
          homing: false,
          sourceId: run.boss.id,
          age: 0,
          life: 3.4,
        });
      }
      run.orc.pos = { x: run.boss.pos.x, y: run.boss.pos.y + 7.5 };
      executeSwipeCut(run, 0, -9);
      for (let i = 0; i < 20; i++) stepBlitz(run, 0.05, false);
      // Boss took solid damage from the deflected volley + slash, but is STILL very much alive!
      expect(run.boss).not.toBeNull();
      expect(run.boss!.hp).toBeLessThan(fullHp);
      expect(run.boss!.hp).toBeGreaterThan(fullHp * 0.25);

      // Boss 2 Phase-2 Magma Dance NEVER paints all 3 lanes red simultaneously, and pauses next cast!
      run.boss!.hp = Math.floor(run.boss!.maxHp * 0.4);
      run.boss!.scriptStep = 1; // next step (% 3 === 2) is Magma Safety Dance
      run.boss!.abilityCd = 0.01;
      run.boss!.cast = null;
      run.telegraphs = [];
      stepBlitz(run, 0.05, false);
      const bands = run.telegraphs.filter((t) => t.team === 'enemy' && t.kind === 'band');
      expect(bands.length).toBe(2); // Strictly 2 red lanes -> 1 full lane ALWAYS stays safe!
      const cdWhileBandActive = run.boss!.abilityCd;
      stepBlitz(run, 0.05, false);
      expect(run.boss!.abilityCd).toBe(cdWhileBandActive); // Never stacks next telegraph on top!

      // Now finish Boss 2 at low HP with a deflected fireball to verify zero null crash!
      run.boss!.hp = 35;
      run.orc.swipeCd = 0;
      run.projectiles.push({
        id: 9100,
        team: 'player',
        pos: { x: run.boss!.pos.x, y: run.boss!.pos.y + 2.2 },
        vel: { x: 0, y: -20 },
        radius: 0.45,
        damage: 150,
        deflectable: false,
        color: '#38bdf8',
        bouncesLeft: 0,
        homing: true,
        sourceId: run.boss!.id,
        age: 0,
        life: 2.0,
      });
    }
    for (let i = 0; i < 35; i++) stepBlitz(run, 0.05, false);
    expect(run.boss).toBeNull();
    expect(run.phase).toBe('boon_draft');

    // Verify Boss 3 (Void Archon Nyx in Biome 3) defeat triggers final Victory!
    startBlitzRun(run, 11);
    expect(run.biome).toBe('void');
    expect(run.boss?.bossId).toBe('void_archon');
    if (run.boss) {
      run.boss.hp = 40;
      run.orc.pos = { x: run.boss.pos.x, y: run.boss.pos.y + 4 };
      executeSwipeCut(run, 0, -8);
    }
    for (let i = 0; i < 30; i++) stepBlitz(run, 0.05, false);
    expect(run.boss).toBeNull();
    expect(run.phase).toBe('victory');
  });

  it('Linear Campaign: runs 5.5s Grot Pinata after 1-3 Boon -> pre-Boss Mek-Shop -> Boss 1, and triggers Auto-WAAAGH!!', () => {
    const run = createBlitzRun(123);
    startBlitzRun(run, 2); // Chamber 1-3 (right before Boss 1)
    run.orc.hp = 3;
    run.boons = ['storm_wake'];
    run.boonLevels = { storm_wake: 1 };

    // 1. Clear Chamber 1-3 -> Boon Draft -> automatically launches 5.5s Grot Pinata!
    run.waveIndex = run.totalWaves - 1;
    run.enemies = [];
    for (let i = 0; i < 20; i++) stepBlitz(run, 0.05, false);
    expect(run.phase).toBe('boon_draft');
    const picked = run.draftChoices[0]!;
    expect(selectBoon(run, picked)).toBe(true);
    expect(run.phase).toBe('playing');
    expect(run.pendingReward).toBe('grot_pinata');
    expect(run.pinataTimer).toBeCloseTo(5.5, 1);
    expect(run.props.length).toBe(0);
    expect(run.enemies.length).toBeGreaterThanOrEqual(6);
    expect(run.enemies.every((e) => e.archetype === 'grot')).toBe(true);

    // Slice a fleeing Grot during Pinata -> earns scaled Teef!
    const teefBefore = run.teef;
    const grot = run.enemies[0]!;
    run.orc.pos = { x: grot.pos.x, y: grot.pos.y + 2.5 };
    executeSwipeCut(run, 0, -5);
    expect(run.teef).toBeGreaterThanOrEqual(teefBefore + 10);

    // Run out the 5.5s Pinata timer -> automatically opens pre-Boss Mek-Shop!
    for (let i = 0; i < 180; i++) {
      stepBlitz(run, 0.05, false);
      if (run.phase === 'shop') break;
    }
    expect(run.phase).toBe('shop');
    expect(run.shopItems.length).toBeGreaterThanOrEqual(3);

    // Tuned prices: Heal (~125) + Upgrade (~195) <= 350 Teef (easily affordable after Pinata, NEVER full buyout!)
    const healItem = run.shopItems.find((x) => x.id === 'shop_heal')!;
    const upItem = run.shopItems.find((x) => x.id === 'shop_upgrade')!;
    expect(healItem.cost).toBeLessThanOrEqual(150);
    expect(upItem.cost).toBeLessThanOrEqual(220);
    const upgradedBoonId = upItem.boonId!;
    const lvBefore = run.boonLevels[upgradedBoonId] ?? 1;
    run.teef = healItem.cost + upItem.cost + 10;

    expect(buyShopItem(run, 'shop_heal')).toBe(true);
    expect(run.orc.hp).toBe(5);
    expect(buyShopItem(run, 'shop_upgrade')).toBe(true);
    expect(run.boonLevels[upgradedBoonId]).toBe(lvBefore + 1);
    expect(buyShopItem(run, 'shop_maxhp')).toBe(false);

    // Leaving Mek-Shop launches straight into Boss 1 (Scrap-Colossus)!
    expect(leaveShop(run)).toBe(true);
    expect(run.phase).toBe('playing');
    expect(run.chamberIndex).toBe(3);
    expect(run.boss?.bossId).toBe('scrap_colossus');

    // 2. Auto-WAAAGH!! Frenzy: hitting 100% Rage on kill auto-erupts WAAAGH!! & clears nearby Mines!
    startBlitzRun(run, 0);
    run.orc.rage = 96;
    run.orc.waaaghTimer = 0;
    run.orc.swipeCd = 0;
    run.orc.dashPips = 3;
    run.boons.push('blazing_warcry');
    const targetFoe = run.enemies[0]!;
    targetFoe.hp = 40;
    run.orc.pos = { x: targetFoe.pos.x, y: targetFoe.pos.y + 2.5 };
    run.mines.push({
      id: 9999,
      pos: { x: run.orc.pos.x + 2, y: run.orc.pos.y },
      vel: { x: 0, y: 0 },
      radius: 0.72,
      pulsePhase: 0,
    });
    executeSwipeCut(run, 0, -5);
    expect(run.orc.waaaghTimer).toBeGreaterThan(0);
    expect(run.orc.rage).toBe(0);
    expect(run.mines.length).toBe(0);
  });

  it('Phase 1: populates dash ghosts & callout rail, staggers ranged Attack Director, tracks damage direction, and grants free Parry Grace', () => {
    const run = createBlitzRun(77);
    startBlitzRun(run, 0);

    // 1. Dash interpolation, 4 afterimages, & dedicated Callout Rail
    run.orc.pos = { x: 3.5, y: 12.6 };
    run.enemies = run.enemies.filter((e) => e.archetype === 'trooper');
    run.enemies[0]!.pos = { x: 6.0, y: 11.35 };
    run.enemies[1]!.pos = { x: 8.5, y: 10.1 };
    run.enemies[2]!.pos = { x: 11.0, y: 8.85 };
    executeSwipeCut(run, 9.5, -4.75);
    expect(run.orc.dashInterp).not.toBeNull();
    expect(run.orc.dashTrail.length).toBe(4);
    expect(run.calloutRail.some((c) => c.text.includes('KRUMP BLITZ'))).toBe(true);
    expect(run.calloutRail.length).toBeLessThanOrEqual(2);

    // 2. Token-Based Ranged Attack Director (at most 2 ranged windups simultaneously!)
    startBlitzRun(run, 1);
    run.rangedDirectorCd = 0;
    run.enemies = [
      {
        ...run.enemies[0]!,
        id: 501,
        archetype: 'gunner',
        attackTimer: 0,
        windupTimer: 0,
        shieldFront: false,
        repulsorBubble: false,
      },
      {
        ...run.enemies[0]!,
        id: 502,
        archetype: 'gunner',
        attackTimer: 0,
        windupTimer: 0,
        shieldFront: false,
        repulsorBubble: false,
      },
      {
        ...run.enemies[0]!,
        id: 503,
        archetype: 'sniper',
        attackTimer: 0,
        windupTimer: 0,
        shieldFront: false,
        repulsorBubble: false,
      },
      {
        ...run.enemies[0]!,
        id: 504,
        archetype: 'repulsor',
        attackTimer: 0,
        windupTimer: 0,
        shieldFront: false,
        repulsorBubble: true,
      },
    ];
    stepBlitz(run, 0.05, false);
    const windups = run.enemies.filter((e) => e.windupTimer > 0).length;
    expect(windups).toBe(1); // Director staggered the remaining 3 shooters!

    // 3. Clutch Parry Bullet-Time Grace (free slow-mo without draining Focus!)
    run.orc.focus = run.orc.maxFocus;
    run.projectiles.push({
      id: 601,
      team: 'enemy',
      pos: { x: run.orc.pos.x + 2.0, y: run.orc.pos.y },
      vel: { x: -7, y: 0 },
      radius: 0.45,
      damage: 1,
      deflectable: true,
      color: '#e879f9',
      bouncesLeft: 0,
      homing: false,
      sourceId: null,
      age: 0,
      life: 3,
    });
    expect(triggerParryGraceIfNear(run)).toBe(true);
    const focusBefore = run.orc.focus;
    stepBlitz(run, 0.05, true);
    expect(run.timeScale).toBeLessThan(0.5);
    expect(run.orc.focus).toBe(focusBefore);

    // 4. Directional Damage Indicator + Hitstop on Hurt
    run.orc.invulnTimer = 0;
    run.projectiles[run.projectiles.length - 1]!.pos = { x: run.orc.pos.x + 0.4, y: run.orc.pos.y };
    stepBlitz(run, 0.05, false);
    expect(run.damageIndicator).not.toBeNull();
    expect(run.damageIndicator?.label).toBe('SHOT!');
    expect(run.hitstopTimer).toBeGreaterThanOrEqual(0.1);
  });

  it('Geometric 5-stat progression: compounds ~3.5x/biome, unlocks & grows Fire AoE radius and Lightning M-N jumps, compounds Teef/Shop prices, and previews exact stat deltas', () => {
    const run = createBlitzRun(303);
    startBlitzRun(run, 0);

    // Fresh Chamber 1-1: Melee & Parry active, Fire & Lightning start LOCKED!
    const base = computeOrcStats(run);
    expect(base.meleeDmg).toBe(55);
    expect(base.parryDmg).toBeGreaterThan(80);
    expect(base.fireUnlocked).toBe(false);
    expect(base.fireDmg).toBe(0);
    expect(base.lightningUnlocked).toBe(false);
    expect(base.lightningDmg).toBe(0);

    // 1st Fire boon preview matches live stats after applying, unlocks Fire AoE + Trail!
    const firePrev = previewStatsWithBoon(run, 'magma_trail', 'rare', false);
    expect(firePrev.fireUnlocked).toBe(true);
    expect(firePrev.fireDmg).toBeGreaterThan(base.meleeDmg);
    expect(firePrev.fireRadius).toBeGreaterThanOrEqual(2.2);

    run.phase = 'boon_draft';
    run.draftChoices = ['magma_trail'];
    run.draftOptions = [{ id: 'magma_trail', rarity: 'rare', isUpgrade: false, nextLevel: 1 }];
    expect(selectBoon(run, 'magma_trail')).toBe(true);
    expect(run.chamberIndex).toBe(1);
    run.chamberIndex = 0; // Compare pure boon delta at identical chamber index
    const afterFire1 = computeOrcStats(run);
    expect(afterFire1.fireDmg).toBe(firePrev.fireDmg);
    expect(afterFire1.fireRadius).toBe(firePrev.fireRadius);
    // Clean single-channel isolation: a Fire boon does NOT secretly mutate Melee or Parry!
    expect(afterFire1.meleeDmg).toBe(base.meleeDmg);
    expect(afterFire1.parryDmg).toBe(base.parryDmg);

    // 2nd Fire boon compounds Fire damage AND widens Fire AoE Radius!
    run.phase = 'boon_draft';
    run.draftChoices = ['cinder_nova'];
    run.draftOptions = [{ id: 'cinder_nova', rarity: 'epic', isUpgrade: false, nextLevel: 1 }];
    expect(selectBoon(run, 'cinder_nova')).toBe(true);
    const afterFire2 = computeOrcStats(run);
    expect(afterFire2.fireDmg).toBeGreaterThan(afterFire1.fireDmg * 1.3);
    expect(afterFire2.fireRadius).toBeGreaterThan(afterFire1.fireRadius + 0.5);

    // Executing a swipe with Fire unlocked spawns blazing Fire Trail scaled to fireRadius!
    run.phase = 'playing';
    run.enemies = [];
    run.props = [];
    run.mines = [];
    run.orc.pos = { x: 4, y: 14 };
    run.orc.dashPips = 3;
    run.orc.swipeCd = 0;
    run.telegraphs = [];
    executeSwipeCut(run, 8, 0);
    const trail = run.telegraphs.find((t) => t.kind === 'fire_trail');
    expect(trail).toBeDefined();
    expect(trail!.radius).toBeCloseTo(Math.max(1.2, afterFire2.fireRadius * 0.65), 2);
    expect(trail!.damage).toBe(Math.round(afterFire2.fireDmg * 0.32));

    // 1st Lightning boon unlocks M-N Chain Lightning; 2nd grows both Lightning Dmg AND M-N jumps!
    run.phase = 'boon_draft';
    run.draftChoices = ['storm_wake'];
    run.draftOptions = [{ id: 'storm_wake', rarity: 'common', isUpgrade: false, nextLevel: 1 }];
    expect(selectBoon(run, 'storm_wake')).toBe(true);
    const afterBolt1 = computeOrcStats(run);
    expect(afterBolt1.lightningUnlocked).toBe(true);
    expect(afterBolt1.lightningMinJumps).toBe(2);
    expect(afterBolt1.lightningMaxJumps).toBe(3);

    run.phase = 'boon_draft';
    run.draftChoices = ['arc_surge'];
    run.draftOptions = [{ id: 'arc_surge', rarity: 'epic', isUpgrade: false, nextLevel: 1 }];
    expect(selectBoon(run, 'arc_surge')).toBe(true);
    const afterBolt2 = computeOrcStats(run);
    expect(afterBolt2.lightningDmg).toBeGreaterThan(afterBolt1.lightningDmg * 1.3);
    expect(afterBolt2.lightningMinJumps).toBeGreaterThan(afterBolt1.lightningMinJumps);
    expect(afterBolt2.lightningMaxJumps).toBeGreaterThan(afterBolt1.lightningMaxJumps);

    // Late-game Biome 3 Boss kit scales geometrically (~500–2,000+ per channel), NEVER exploding to millions,
    // and even a maxed 15-boon multi-Duo God Build cannot 1-shot Boss 3!
    startBlitzRun(run, 11);
    const boss3Stats = computeOrcStats(run);
    expect(boss3Stats.meleeDmg).toBeGreaterThan(400);
    expect(boss3Stats.meleeDmg).toBeLessThan(3500);
    expect(boss3Stats.fireUnlocked).toBe(true);
    expect(boss3Stats.lightningUnlocked).toBe(true);
    expect(boss3Stats.fireDmg).toBeGreaterThan(600);
    expect(boss3Stats.lightningDmg).toBeGreaterThan(600);

    // Push 6 more endgame Duos/Cursed boons (15 total!) and slash Boss 3 -> STILL survives (> 50% HP)!
    run.boons.push(
      'god_blade_overdrive',
      'thunder_quake',
      'molten_juggernaut',
      'rokkit_pinball',
      'glass_berserker',
      'aftershock_dive',
    );
    const godStats = computeOrcStats(run);
    expect(godStats.meleeDmg).toBeLessThan(12000);
    if (run.boss) {
      const startBossHp = run.boss.hp;
      run.orc.pos = { x: run.boss.pos.x, y: run.boss.pos.y + 4 };
      executeSwipeCut(run, 0, -8);
      for (let i = 0; i < 15; i++) stepBlitz(run, 0.05, false);
      expect(run.boss).not.toBeNull();
      expect(run.boss!.hp).toBeGreaterThanOrEqual(Math.floor(startBossHp * 0.5));
    }

    // Shielded & Dome enemies stay relevant even with Fire + Lightning!
    startBlitzRun(run, 1);
    run.boons = ['storm_wake', 'arc_surge', 'magma_trail', 'cinder_nova'];
    run.boonRarities = {
      storm_wake: 'epic',
      arc_surge: 'epic',
      magma_trail: 'epic',
      cinder_nova: 'epic',
    };
    const rep = run.enemies.find((e) => e.archetype === 'repulsor')!;
    const warden = run.enemies.find((e) => e.archetype === 'shield_warden')!;
    const repStartHp = rep.hp;
    const wardenStartHp = warden.hp;
    // Place Orc far from both and swipe empty air -> ZERO whiff-cast Chain Lightning!
    run.orc.pos = { x: 2, y: 21 };
    run.mines = [];
    run.props = [];
    executeSwipeCut(run, 5, 0);
    expect(rep.hp).toBe(repStartHp);
    expect(warden.hp).toBe(wardenStartHp);

    // Kill a trooper right next to both Repulsor and Shield-Warden -> Fire Nova + Lightning trigger:
    // Repulsor Dome takes 0 damage (immune until parried!), Shield-Warden resists 80%!
    const fodder = run.enemies.find((e) => e.archetype === 'trooper' || e.archetype === 'gunner')!;
    fodder.hp = 10;
    fodder.pos = { x: 9.0, y: 10.0 };
    rep.pos = { x: 11.4, y: 10.0 };
    warden.pos = { x: 6.4, y: 10.0 };
    warden.facing = 0;
    run.orc.pos = { x: 9.0, y: 13.5 };
    run.orc.swipeCd = 0;
    run.orc.dashPips = 3;
    executeSwipeCut(run, 0, -6.5);
    expect(rep.hp).toBe(repStartHp); // 360° Aegis Dome is 100% immune to Fire & Lightning!
    expect(warden.hp).toBeLessThan(wardenStartHp);
    expect(warden.hp).toBeGreaterThan(wardenStartHp * 0.65); // Front Shield resists 90% elemental dmg!

    // Per-chamber geometric Gold & HP curves scale cleanly across 12 chambers!
    expect(getChamberGoldScale(0)).toBe(1);
    expect(getChamberGoldScale(4)).toBeGreaterThan(2.8);
    expect(getChamberGoldScale(11)).toBeGreaterThan(15);
    expect(getChamberHpScale(4)).toBeGreaterThan(3.8);
    expect(getChamberHpScale(8)).toBeGreaterThan(14);
  });

  it('bounces Orc cleanly backward when pushing into a Pillar or Front Shield while hugging it', () => {
    const run = createBlitzRun(77);
    startBlitzRun(run, 1);
    run.enemies = [];
    run.mines = [];
    run.props = [
      {
        id: 501,
        kind: 'pillar',
        pos: { x: 9.0, y: 10.0 },
        radius: 1.0,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
    ];

    // 1. Hugging directly South of Pillar (y = 11.75) and pushing North INTO the pillar -> bounces South!
    run.orc.pos = { x: 9.0, y: 11.75 };
    const pillarPrev = previewSwipeCut(run, 0, -5.0);
    expect(pillarPrev.valid).toBe(true);
    expect(pillarPrev.hitsPillar).toBe(true);
    expect(pillarPrev.end.y).toBeGreaterThan(12.8);

    expect(executeSwipeCut(run, 0, -5.0)).toBe(true);
    expect(run.orc.pos.y).toBeGreaterThan(12.8);

    // Swiping AWAY (South) from a pillar while hugging it NEVER snags — dashes full distance!
    run.orc.pos = { x: 9.0, y: 11.75 };
    run.orc.swipeCd = 0;
    run.orc.dashPips = 3;
    const awayPrev = previewSwipeCut(run, 0, 5.0);
    expect(awayPrev.valid).toBe(true);
    expect(awayPrev.hitsPillar).toBe(false);
    expect(awayPrev.end.y).toBeGreaterThan(16.0);

    // 2. Hugging directly in front of a Shield-Warden and pushing into its shield -> bounces backward!
    startBlitzRun(run, 1);
    const warden = run.enemies.find((e) => e.archetype === 'shield_warden')!;
    run.enemies = [warden];
    run.props = [];
    run.mines = [];
    warden.pos = { x: 9.0, y: 10.0 };
    warden.facing = Math.PI / 2; // Facing South
    warden.shieldFront = true;
    run.orc.pos = { x: 9.0, y: 11.65 }; // Right up against its shield!
    const shieldPrev = previewSwipeCut(run, 0, -6.0);
    expect(shieldPrev.valid).toBe(true);
    expect(shieldPrev.hitsBarrier).toBe(true);
    expect(shieldPrev.end.y).toBeGreaterThan(12.8); // Pushed cleanly backward South!

    expect(executeSwipeCut(run, 0, -6.0)).toBe(true);
    expect(run.orc.pos.y).toBeGreaterThan(12.8);
    expect(run.audioEvents).toContain('shield_clang');
  });
});
