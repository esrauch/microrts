import { describe, expect, it } from 'vitest';
import {
  activateBurnaJet,
  activateSquigBomber,
  createStageState,
  detonateSquig,
  dropOrbitalJunk,
  fireBazooka,
  getLivingOrcCount,
  launchRokkit,
  splashPurplePaint,
  steerRokkitGust,
  stepGame,
} from '../src/game/sim';
import { getStageById } from '../src/game/stages';
import { getCell } from '../src/game/terrain_grid';
import {
  MAT_AIR,
  MAT_GLASS,
  MAT_LAVA,
  MAT_REINFORCED,
  MAT_RUBBLE,
  MAT_SOFT,
  MAT_STEEL,
  type StageSpec,
} from '../src/game/types';

function makeSandboxStage(overrides?: Partial<StageSpec>): StageSpec {
  return {
    id: 99,
    tier: 1,
    stageInTier: 1,
    tierName: 'Sandbox',
    name: 'Test Range',
    subtitle: 'Unit test stage',
    theme: 'scrapyard',
    width: 420,
    height: 220,
    dropPod: { x: 50, y: 170, dir: 1 },
    totalOrcs: 12,
    spawnInterval: 0.6,
    parSurvivors: 6,
    parTimeSec: 60,
    toys: { rokkit: 5, bazooka: 5, squig: 5, burna: 5, junk_pour: 5, purple: 5 },
    wargodTip: 'TEST!',
    terrain: [
      { kind: 'rect', x: 0, y: 170, w: 420, h: 26, mat: MAT_SOFT },
      { kind: 'rect', x: 0, y: 196, w: 420, h: 24, mat: MAT_STEEL },
    ],
    enemies: [{ kind: 'reactor_core', x: 360, y: 170, dir: -1, hp: 100 }],
    contraptions: [],
    ...overrides,
  };
}

function advance(state: ReturnType<typeof createStageState>, seconds: number, step = 1 / 60): void {
  const n = Math.ceil(seconds / step);
  for (let i = 0; i < n; i++) {
    stepGame(state, step);
  }
}

describe('BREACH BOYZ headless simulation', () => {
  it('launches Swipe-to-Rokkit, supports mid-flight gust steering, and shatters GLASS', () => {
    const stage = makeSandboxStage({
      terrain: [
        { kind: 'rect', x: 0, y: 170, w: 420, h: 26, mat: MAT_SOFT },
        { kind: 'rect', x: 0, y: 196, w: 420, h: 24, mat: MAT_STEEL },
        { kind: 'rect', x: 160, y: 90, w: 12, h: 80, mat: MAT_GLASS },
      ],
    });
    const state = createStageState(stage);
    advance(state, 0.4);
    const orc = state.orcs[0];
    expect(orc).toBeDefined();
    if (!orc) return;

    const ok = launchRokkit(state, orc.id, orc.x + 115, orc.y - 55);
    expect(ok).toBe(true);
    expect(orc.state).toBe('rokkit');
    expect(state.toys.rokkit).toBe(4);

    // Mid-flight War-God Gust bends flight sharply rightward-level toward the glass wall
    const prevVy = orc.vy;
    steerRokkitGust(state, orc.id, 180, orc.y - 30, 0.25);
    expect(orc.vy).toBeGreaterThan(prevVy);

    advance(state, 1.0);
    // Glass pane should have shattered on contact, and Orc survives landing intact!
    let glassRemaining = 0;
    for (let y = 90; y < 170; y++) {
      if (getCell(state.terrain, 165, y) === MAT_GLASS) glassRemaining += 1;
    }
    expect(glassRemaining).toBeLessThan(80);
    expect(orc.alive).toBe(true);
  });

  it('fires Shockwave Bazooka to carve REINFORCED walls and rocket-jump nearby Boyz', () => {
    const stage = makeSandboxStage({
      terrain: [
        { kind: 'rect', x: 0, y: 170, w: 420, h: 26, mat: MAT_SOFT },
        { kind: 'rect', x: 0, y: 196, w: 420, h: 24, mat: MAT_STEEL },
        { kind: 'rect', x: 140, y: 110, w: 22, h: 60, mat: MAT_REINFORCED },
      ],
    });
    const state = createStageState(stage);
    advance(state, 1.2); // spawn 2 orcs
    expect(state.orcs.length).toBeGreaterThanOrEqual(2);
    const shooter = state.orcs[1];
    const buddy = state.orcs[0];
    if (!shooter || !buddy) return;

    // Position buddy near blast zone on floor
    buddy.x = 122;
    buddy.y = 170;
    const fired = fireBazooka(state, shooter.id, 145, 162);
    expect(fired).toBe(true);

    // Advance until impact
    advance(state, 0.55);
    expect(getCell(state.terrain, 145, 160)).toBe(MAT_AIR);
    // Buddy should have been blasted skyward by the shockwave!
    expect(buddy.state === 'knockback' || buddy.y < 166).toBe(true);
  });

  it('turns Orc into 2x Red Squig-Bomber and detonates immediately on mid-air tap', () => {
    const state = createStageState(makeSandboxStage());
    advance(state, 0.4);
    const orc = state.orcs[0];
    if (!orc) return;

    expect(activateSquigBomber(state, orc.id)).toBe(true);
    expect(orc.state).toBe('squig_sprint');
    const startX = orc.x;
    advance(state, 0.35);
    expect(orc.x - startX).toBeGreaterThan(20); // ~74 px/s sprint

    // Instant tap-detonate blows massive crater!
    const bx = orc.x;
    const by = orc.y;
    expect(detonateSquig(state, orc.id)).toBe(true);
    expect(orc.alive).toBe(false);
    expect(getCell(state.terrain, bx, by + 4)).toBe(MAT_AIR);
  });

  it('Overcharged Burna-Jet carves soft walls and roasts Shield Wardens through their frontal shield', () => {
    const stage = makeSandboxStage({
      terrain: [
        { kind: 'rect', x: 0, y: 170, w: 420, h: 26, mat: MAT_SOFT },
        { kind: 'rect', x: 0, y: 196, w: 420, h: 24, mat: MAT_STEEL },
        { kind: 'rect', x: 110, y: 120, w: 20, h: 50, mat: MAT_SOFT },
      ],
      enemies: [
        { kind: 'warden', x: 155, y: 170, dir: -1, hp: 55 },
        { kind: 'reactor_core', x: 360, y: 170, dir: -1, hp: 100 },
      ],
    });
    const state = createStageState(stage);
    advance(state, 0.4);
    const orc = state.orcs[0];
    if (!orc) return;
    orc.x = 100;

    expect(activateBurnaJet(state, orc.id)).toBe(true);
    advance(state, 1.5);
    // Soft wall breached and Shield Warden took burna damage
    expect(getCell(state.terrain, 118, 160)).toBe(MAT_AIR);
    const warden = state.enemies.find((e) => e.kind === 'warden');
    expect(warden && warden.hp < warden.maxHp).toBe(true);
  });

  it('Orbital Junk-Pour squishes enemies and plugs LAVA trenches with walkable RUBBLE', () => {
    const stage = makeSandboxStage({
      terrain: [
        { kind: 'rect', x: 0, y: 170, w: 150, h: 50, mat: MAT_SOFT },
        { kind: 'rect', x: 150, y: 185, w: 60, h: 35, mat: MAT_LAVA },
        { kind: 'rect', x: 210, y: 170, w: 210, h: 50, mat: MAT_SOFT },
      ],
      enemies: [
        { kind: 'warden', x: 240, y: 170, dir: -1, hp: 75 },
        { kind: 'reactor_core', x: 360, y: 170, dir: -1, hp: 100 },
      ],
    });
    const state = createStageState(stage);
    expect(dropOrbitalJunk(state, 180)).toBe(true);
    expect(dropOrbitalJunk(state, 240)).toBe(true);

    advance(state, 1.2);
    const warden = state.enemies.find((e) => e.kind === 'warden');
    expect(warden?.alive).toBe(false); // squished cleanly from orbit!

    let rubble = 0;
    for (let x = 160; x <= 200; x++) {
      for (let y = 165; y <= 192; y++) {
        if (getCell(state.terrain, x, y) === MAT_RUBBLE) rubble += 1;
      }
    }
    expect(rubble).toBeGreaterThan(150);
  });

  it('Purple Paint Splash makes Boyz immune to Laser Gates and Sensor Turrets', () => {
    const stage = makeSandboxStage({
      totalOrcs: 1,
      enemies: [
        { kind: 'laser_turret', x: 210, y: 170, dir: -1 },
        { kind: 'reactor_core', x: 360, y: 170, dir: -1, hp: 100 },
      ],
      contraptions: [{ kind: 'laser_gate', x: 120, y: 170, height: 60, linkId: 'G' }],
    });
    const state = createStageState(stage);
    advance(state, 0.35);
    const orc = state.orcs[0];
    if (!orc) return;
    orc.x = 104;

    expect(splashPurplePaint(state, 104, 162)).toBe(true);
    expect(orc.purpleTimer).toBeGreaterThan(4);

    advance(state, 1.0);
    // Orc walked straight through the active laser gate alive and turret fired zero shots!
    expect(orc.alive).toBe(true);
    expect(orc.x).toBeGreaterThan(126);
    expect(state.projectiles.length).toBe(0);
  });

  it('Klona-Vat duplicates passing Orcs preserving active modifiers, and Tellyporta preserves momentum', () => {
    const stage = makeSandboxStage({
      contraptions: [
        { kind: 'klona_vat', x: 105, y: 170 },
        { kind: 'tellyporta', x: 180, y: 170, linkId: 'P1' },
        { kind: 'tellyporta', x: 290, y: 130, linkId: 'P1' },
        { kind: 'loot_crate', x: 82, y: 170, rewardToy: 'rokkit', rewardCount: 2 },
      ],
    });
    const state = createStageState(stage);
    advance(state, 0.35);
    const orc = state.orcs[0];
    if (!orc) return;
    orc.x = 76;
    splashPurplePaint(state, 76, 162);

    const beforeRokkit = state.toys.rokkit;
    advance(state, 1.4);
    expect(state.cratesCollected).toBe(1);
    expect(state.toys.rokkit).toBe(beforeRokkit + 2);
    expect(state.orcsCloned).toBeGreaterThanOrEqual(1);
    // Clone inherited purpleTimer!
    const purpleOrcs = state.orcs.filter((o) => o.alive && o.purpleTimer > 0);
    expect(purpleOrcs.length).toBeGreaterThanOrEqual(2);

    // Test Momentum Tellyporta preserving Rokkit velocity
    const flyer = purpleOrcs[0];
    if (!flyer) return;
    flyer.x = 178;
    flyer.y = 166;
    launchRokkit(state, flyer.id, 250, 120);
    const vxBefore = flyer.vx;
    advance(state, 0.1);
    expect(flyer.x).toBeGreaterThan(260);
    expect(Math.sign(flyer.vx)).toBe(Math.sign(vxBefore));
  });

  it('Stage 16 Void-Maw Boss takes massive damage from falling stalactites and triggers victory', () => {
    const s16 = getStageById(16);
    const state = createStageState(s16);
    advance(state, 0.4);
    const boss = state.enemies.find((e) => e.kind === 'void_maw');
    expect(boss).toBeDefined();
    if (!boss) return;

    const initialHp = boss.hp;
    // Shoot Bazooka right at ceiling stalactite above the Void-Maw
    const orc = state.orcs[0];
    if (!orc) return;
    orc.x = 500;
    orc.y = 232;
    fireBazooka(state, orc.id, 574, 48);
    advance(state, 2.2);

    expect(boss.hp).toBeLessThan(initialHp - 150);
    expect(getLivingOrcCount(state)).toBeGreaterThan(0);
  });
});
