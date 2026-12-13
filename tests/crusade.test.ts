import { describe, expect, it } from 'vitest';
import {
  buyAltarUpgrade,
  createDefaultCrusadeMeta,
  getActiveFavorLevel,
  getBaseWarbandPopCap,
} from '../src/game/crusade_meta';
import {
  castHeroAbility,
  commandHeroMove,
  createCrusadeRun,
  enterCrusadeMission,
  getActiveDropPoint,
  getCrusadeHero,
  getWarbandPop,
  pickCrusadeBlessing,
  placeWarbandRally,
  reinforceWarband,
  rerollCrusadeDraft,
  selectCrusadeHero,
  setWarbandBannerMode,
  stepCrusade,
} from '../src/game/crusade_sim';

describe('Space Orc Crusade — Hero-Warband Roguelite RTS', () => {
  it('drafts 3 quirky Hero candidates, supports rerolls, and starts Mission 1 with Hero + Warband', () => {
    const meta = createDefaultCrusadeMeta();
    const run = createCrusadeRun(meta, 4242);
    expect(run.phase).toBe('draft');
    expect(run.candidates.length).toBe(3);
    expect(rerollCrusadeDraft(run, meta)).toBe(true);
    expect(run.rerollsLeft).toBe(0);

    selectCrusadeHero(run, meta, 0);
    expect(run.phase).toBe('playing');
    expect(run.missionIndex).toBe(0);
    expect(getCrusadeHero(run)).toBeDefined();
    expect(getWarbandPop(run)).toBeGreaterThanOrEqual(4);
    expect(run.warGodLine.length).toBeGreaterThan(5);
  });

  it('commands Hero directly, moves Warband independently via Rally Flag, and drops Scrap Reinforcements', () => {
    const meta = createDefaultCrusadeMeta();
    const run = createCrusadeRun(meta, 1001);
    selectCrusadeHero(run, meta, 0);
    const hero = getCrusadeHero(run)!;
    const startY = hero.pos.y;

    // Hero direct move
    commandHeroMove(run, { x: hero.pos.x, y: hero.pos.y - 4 });
    // Warband Banner: plant Rally Flag to the west and switch to CHARGE
    placeWarbandRally(run, { x: hero.pos.x - 6, y: hero.pos.y - 3 });
    expect(run.bannerMode).toBe('charge');

    for (let i = 0; i < 40; i++) stepCrusade(run, meta, 0.05);
    expect(hero.pos.y).toBeLessThan(startY - 1);

    // Scrap-powered 1-tap reinforcement drops fresh Choppa Boyz up to pop cap!
    run.scrap = 100;
    const popBefore = getWarbandPop(run);
    expect(reinforceWarband(run, meta, 'choppa')).toBe(true);
    expect(getWarbandPop(run)).toBeGreaterThan(popBefore);
    expect(run.scrap).toBeLessThan(100);

    // Switching banner to HOLD anchors rally at Hero
    setWarbandBannerMode(run, 'hold');
    expect(run.bannerMode).toBe('hold');
  });

  it('captures an Outpost to shift reinforcement Drop-Point forward and fires all 3 Hero classes & War-God Calldown', () => {
    const meta = createDefaultCrusadeMeta();
    meta.unlockedClasses = ['megaboss', 'kommando', 'scrapmek'];

    // Test Mega-Boss, Purple Kommando (perma-cloak + hijack), and Scrap-Mek (turret + repair)
    for (const clsIdx of [0, 1, 2]) {
      const run = createCrusadeRun(meta, 700 + clsIdx);
      selectCrusadeHero(run, meta, clsIdx);
      const hero = getCrusadeHero(run)!;
      if (run.heroClass.id === 'kommando') {
        expect(hero.cloaked).toBe(true);
      }
      // Cast Q (slot 0) and F War-God Calldown (slot 4)
      expect(castHeroAbility(run, meta, 0, { x: hero.pos.x, y: hero.pos.y - 3 })).toBe(true);
      expect(castHeroAbility(run, meta, 4, { x: hero.pos.x, y: hero.pos.y - 5 })).toBe(true);
      expect(run.telegraphs.length).toBeGreaterThanOrEqual(1);
      // Advance 2s so Calldown meteor detonates!
      for (let i = 0; i < 45; i++) stepCrusade(run, meta, 0.05);
      expect(run.telegraphs.length).toBe(0);
    }

    // Outpost capture shifts active drop-point north!
    const run = createCrusadeRun(meta, 777);
    selectCrusadeHero(run, meta, 0);
    const outpost0 = run.outposts[0]!;
    const dropBefore = getActiveDropPoint(run).y;
    // Clear guards around Outpost 0 and move Hero inside radius
    for (const u of run.units) {
      if (
        u.team === 'enemy' &&
        Math.hypot(u.pos.x - outpost0.pos.x, u.pos.y - outpost0.pos.y) < 7
      ) {
        u.hp = 0;
      }
    }
    const hero = getCrusadeHero(run)!;
    hero.pos.x = outpost0.pos.x;
    hero.pos.y = outpost0.pos.y;
    stepCrusade(run, meta, 0.05);
    expect(outpost0.captured).toBe(true);
    expect(getActiveDropPoint(run).y).toBeLessThan(dropBefore);
  });

  it('progresses through all 3 Crusade Missions, Void-Maw Boss telegraphs, Intermission Blessings, Victory & Death Reincarnation', () => {
    const meta = createDefaultCrusadeMeta();
    const run = createCrusadeRun(meta, 8888);
    selectCrusadeHero(run, meta, 0);

    // Clear Mission 1 Citadel -> enters War-God Intermission!
    for (const u of run.units) {
      if (u.kind === 'fortress_hq') u.hp = 0;
    }
    stepCrusade(run, meta, 0.05);
    expect(run.phase).toBe('intermission');
    expect(run.intermissionOffer.length).toBe(3);

    // Pick a War-God Blessing -> enters Mission 2 (Tin-Can Hijack)
    pickCrusadeBlessing(run, meta, 0);
    expect(run.phase).toBe('playing');
    expect(run.missionIndex).toBe(1);
    expect(run.blessings.length).toBe(1);

    // Clear Mission 2 Reactors -> enters Intermission -> Mission 3 (Void-Maw Boss!)
    for (const u of run.units) {
      if (u.kind === 'reactor_core') u.hp = 0;
    }
    stepCrusade(run, meta, 0.05);
    expect(run.phase).toBe('intermission');
    pickCrusadeBlessing(run, meta, 0);
    expect(run.missionIndex).toBe(2);

    // Approach Void-Maw Boss and verify it generates telegraphed AoE attacks!
    const boss = run.units.find((u) => u.kind === 'void_maw')!;
    const hero = getCrusadeHero(run)!;
    hero.pos.x = boss.pos.x;
    hero.pos.y = boss.pos.y + 5;
    boss.bossAttackTimer = 0.05;
    stepCrusade(run, meta, 0.1);
    expect(run.telegraphs.some((t) => t.team === 'enemy')).toBe(true);

    // Slay Void-Maw -> Crusade Victory banks Glory, unlocks Scrap-Mek & Tier 1!
    boss.hp = 0;
    stepCrusade(run, meta, 0.05);
    expect(run.phase).toBe('victory');
    expect(meta.glory).toBeGreaterThan(0);
    expect(meta.highestTier).toBe(1);
    expect(meta.unlockedClasses).toContain('scrapmek');

    // Death triggers War-God Roast + salvaged Glory + Altar unlocks work!
    const run2 = createCrusadeRun(meta, 9999);
    selectCrusadeHero(run2, meta, 0);
    enterCrusadeMission(run2, meta, 0);
    run2.gloryPot = 100;
    const h2 = getCrusadeHero(run2)!;
    h2.hp = 0;
    const gloryBeforeDeath = meta.glory;
    stepCrusade(run2, meta, 0.05);
    expect(run2.phase).toBe('defeat');
    expect(run2.deathRoast.length).toBeGreaterThan(10);
    expect(meta.glory).toBeGreaterThan(gloryBeforeDeath);

    // Reincarnation Altar unlocks & tier-capped War-God Favor
    meta.glory = 600;
    expect(buyAltarUpgrade(meta, 'unlock_burna')).toBe(true);
    expect(buyAltarUpgrade(meta, 'upgrade_popcap')).toBe(true);
    expect(getBaseWarbandPopCap(meta)).toBe(10);
    expect(buyAltarUpgrade(meta, 'upgrade_favor')).toBe(true);
    expect(buyAltarUpgrade(meta, 'upgrade_favor')).toBe(true);
    expect(getActiveFavorLevel(meta, 0)).toBe(1); // Capped at 1 on Tier 0!
    expect(getActiveFavorLevel(meta, 1)).toBe(2); // Unlocked to 2 on Tier 1!
  });
});
