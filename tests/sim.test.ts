import { describe, expect, it } from 'vitest';
import {
  createStageState,
  FALL_SPLAT_HEIGHT,
  placeGlyph,
  setPodRate,
  stepGame,
  undoLastGlyph,
} from '../src/game/sim';
import { getCell } from '../src/game/terrain_grid';
import {
  MAT_AIR,
  MAT_LAVA,
  MAT_REINFORCED,
  MAT_RUBBLE,
  MAT_SOFT,
  MAT_STEEL,
  TILE_SIZE,
  TOWER_HEIGHT,
  TOWER_WIDTH,
  type StageSpec,
} from '../src/game/types';

function makeGridTower(overrides?: Partial<StageSpec>): StageSpec {
  const shapes = [
    { kind: 'rect' as const, x: 0, y: 0, w: TILE_SIZE, h: TOWER_HEIGHT, mat: MAT_STEEL },
    {
      kind: 'rect' as const,
      x: 7 * TILE_SIZE,
      y: 0,
      w: TILE_SIZE,
      h: TOWER_HEIGHT,
      mat: MAT_STEEL,
    },
    { kind: 'rect' as const, x: 0, y: 0, w: TOWER_WIDTH, h: TILE_SIZE, mat: MAT_STEEL },
    {
      kind: 'rect' as const,
      x: TILE_SIZE,
      y: 3 * TILE_SIZE,
      w: 6 * TILE_SIZE,
      h: TILE_SIZE,
      mat: MAT_SOFT,
    },
    {
      kind: 'rect' as const,
      x: TILE_SIZE,
      y: 7 * TILE_SIZE,
      w: 6 * TILE_SIZE,
      h: TILE_SIZE,
      mat: MAT_STEEL,
    },
  ];
  return {
    id: 99,
    tier: 1,
    stageInTier: 1,
    tierName: 'Sandbox',
    name: 'Test Tower',
    subtitle: 'Unit test tower',
    theme: 'scrapyard',
    width: TOWER_WIDTH,
    height: TOWER_HEIGHT,
    dropPods: [{ x: TILE_SIZE * 1.5, y: 3 * TILE_SIZE, dir: 1 }],
    totalOrcs: 10,
    breachQuota: 5,
    parBreach: 8,
    parTimeSec: 60,
    timeLimitSec: 120,
    spawnInterval: 0.7,
    toys: { rokkit: 5, nob: 5, junk: 5, burna: 5, drill: 5, squig: 5 },
    wargodTip: 'TEST',
    terrain: shapes,
    enemies: [{ kind: 'reactor_core', x: TILE_SIZE * 6.5, y: 7 * TILE_SIZE, dir: -1 }],
    contraptions: [],
    ...overrides,
  };
}

function advance(state: ReturnType<typeof createStageState>, seconds: number): void {
  const n = Math.ceil(seconds * 60);
  for (let i = 0; i < n; i++) stepGame(state, 1 / 60);
}

describe('BREACH BOYZ v2.1 War-Glyph & 8x12 continuous physics engine', () => {
  it('enforces void-shielded Reactor Core (immune to Squig/Junk cheese) and wins via Breach Quota', () => {
    const state = createStageState(
      makeGridTower({
        dropPods: [{ x: TILE_SIZE * 1.5, y: 7 * TILE_SIZE, dir: 1 }],
        breachQuota: 3,
      }),
      'hold',
    );
    // Placing a SQUIG glyph right next to the Core blows up nearby rock, NOT the void-shielded Core!
    expect(placeGlyph(state, 'squig', 5, 6)).toBe(true);
    setPodRate(state, 'norm');
    advance(state, 4.0);
    const core = state.enemies.find((e) => e.kind === 'reactor_core');
    expect(core?.alive).toBe(true);
    expect(state.phase).toBe('playing');

    // Routing 3 Boyz physically into the Core Chamber wins!
    setPodRate(state, 'rush');
    advance(state, 8.0);
    expect(state.orcsBreached).toBeGreaterThanOrEqual(3);
    expect(state.phase).toBe('victory');
  });

  it('supports glyph direction cycling and UNDO refunding unfired glyphs', () => {
    const state = createStageState(makeGridTower(), 'hold');
    const before = state.toys.junk;
    expect(placeGlyph(state, 'junk', 2, 2)).toBe(true);
    expect(state.toys.junk).toBe(before - 1);
    expect(state.glyphs[0]?.dir).toBe(0);

    // Tapping same tile with directional glyph cycles 0 -> -1 -> 1 -> 0 without spending extra charge!
    expect(placeGlyph(state, 'junk', 2, 2)).toBe(true);
    expect(state.glyphs[0]?.dir).toBe(-1);
    expect(state.toys.junk).toBe(before - 1);

    expect(placeGlyph(state, 'junk', 2, 2)).toBe(true);
    expect(state.glyphs[0]?.dir).toBe(1);

    // UNDO removes unfired glyph & refunds charge
    expect(undoLastGlyph(state)).toBe(true);
    expect(state.glyphs).toHaveLength(0);
    expect(state.toys.junk).toBe(before);
  });

  it('enforces exact 42px block splat scale (<=3 safe, >=4 SPLAT) and Rokkit mid-shaft floater save', () => {
    expect(FALL_SPLAT_HEIGHT).toBe(147); // 3.5 blocks
    const spec = makeGridTower({
      // Floor at row 2, open drop at col 4 down 4 blocks to row 6 (168px > 147px = SPLAT!)
      terrain: [
        { kind: 'rect', x: 0, y: 0, w: TILE_SIZE, h: TOWER_HEIGHT, mat: MAT_STEEL },
        { kind: 'rect', x: 7 * TILE_SIZE, y: 0, w: TILE_SIZE, h: TOWER_HEIGHT, mat: MAT_STEEL },
        {
          kind: 'rect',
          x: TILE_SIZE,
          y: 2 * TILE_SIZE,
          w: 3 * TILE_SIZE,
          h: TILE_SIZE,
          mat: MAT_STEEL,
        },
        {
          kind: 'rect',
          x: TILE_SIZE,
          y: 6 * TILE_SIZE,
          w: 6 * TILE_SIZE,
          h: TILE_SIZE,
          mat: MAT_STEEL,
        },
      ],
      dropPods: [{ x: TILE_SIZE * 1.5, y: 2 * TILE_SIZE, dir: 1 }],
      totalOrcs: 4,
      breachQuota: 2,
      enemies: [{ kind: 'reactor_core', x: TILE_SIZE * 6.5, y: 6 * TILE_SIZE, dir: -1 }],
    });

    // Without ROKKIT: 4-block drop kills Boyz!
    const sNoRokkit = createStageState(spec, 'norm');
    advance(sNoRokkit, 8.0);
    expect(sNoRokkit.orcsLost).toBeGreaterThanOrEqual(2);

    // With ROKKIT placed mid-shaft in open AIR tile (4, 3): Boyz glide safely & breach!
    const sWithRokkit = createStageState(spec, 'hold');
    expect(placeGlyph(sWithRokkit, 'rokkit', 4, 3)).toBe(true);
    expect(placeGlyph(sWithRokkit, 'rokkit', 4, 4)).toBe(true);
    setPodRate(sWithRokkit, 'norm');
    advance(sWithRokkit, 10.0);
    expect(sWithRokkit.orcsBreached).toBeGreaterThanOrEqual(2);
    expect(sWithRokkit.phase).toBe('victory');
  });

  it('Shield-Nob glyph tanks Sensor Turret fire and is freed alive by placing DRILL on his tile', () => {
    const state = createStageState(
      makeGridTower({
        totalOrcs: 4,
        breachQuota: 2,
        enemies: [
          { kind: 'laser_turret', x: TILE_SIZE * 5.5, y: 3 * TILE_SIZE, dir: -1, sightRange: 90 },
          { kind: 'reactor_core', x: TILE_SIZE * 6.5, y: 7 * TILE_SIZE, dir: -1 },
        ],
      }),
      'hold',
    );
    expect(placeGlyph(state, 'nob', 3, 2)).toBe(true);
    setPodRate(state, 'norm');
    advance(state, 3.0);

    const nob = state.orcs.find((o) => o.alive && o.state === 'nob');
    expect(nob).toBeDefined();
    if (!nob) return;

    // Disable turret, then place DRILL glyph directly on the Nob's tile (Mayhem 20 trick!)
    const turret = state.enemies.find((e) => e.kind === 'laser_turret');
    if (turret) turret.alive = false;
    expect(placeGlyph(state, 'drill', 3, 2)).toBe(true);
    advance(state, 1.5);
    expect(nob.alive).toBe(true);
    expect(nob.state).not.toBe('nob');
  });

  it('indoor JUNK builds lava bridges & upward 45° ramps under ceilings; BURNA roasts Wardens; SQUIG breaks Reinforced', () => {
    const state = createStageState(
      makeGridTower({
        terrain: [
          { kind: 'rect', x: 0, y: 0, w: TILE_SIZE, h: TOWER_HEIGHT, mat: MAT_STEEL },
          { kind: 'rect', x: 7 * TILE_SIZE, y: 0, w: TILE_SIZE, h: TOWER_HEIGHT, mat: MAT_STEEL },
          {
            kind: 'rect',
            x: TILE_SIZE,
            y: 2 * TILE_SIZE,
            w: 6 * TILE_SIZE,
            h: TILE_SIZE,
            mat: MAT_STEEL,
          }, // roof!
          {
            kind: 'rect',
            x: TILE_SIZE,
            y: 5 * TILE_SIZE,
            w: TILE_SIZE,
            h: TILE_SIZE,
            mat: MAT_STEEL,
          },
          {
            kind: 'rect',
            x: 2 * TILE_SIZE,
            y: 5 * TILE_SIZE + 6,
            w: 2 * TILE_SIZE,
            h: TILE_SIZE - 6,
            mat: MAT_LAVA,
          },
          {
            kind: 'rect',
            x: 4 * TILE_SIZE,
            y: 5 * TILE_SIZE,
            w: 3 * TILE_SIZE,
            h: TILE_SIZE,
            mat: MAT_STEEL,
          },
          {
            kind: 'rect',
            x: 5 * TILE_SIZE,
            y: 4 * TILE_SIZE,
            w: TILE_SIZE,
            h: TILE_SIZE,
            mat: MAT_REINFORCED,
          },
        ],
        dropPods: [{ x: TILE_SIZE * 1.5, y: 5 * TILE_SIZE, dir: 1 }],
        enemies: [
          { kind: 'warden', x: TILE_SIZE * 4.5, y: 5 * TILE_SIZE, dir: -1 },
          { kind: 'reactor_core', x: TILE_SIZE * 6.5, y: 5 * TILE_SIZE, dir: -1 },
        ],
      }),
      'hold',
    );

    // Indoor JUNK works right under a solid STEEL roof (no sky-drop!)
    expect(placeGlyph(state, 'junk', 1, 4, 1)).toBe(true);
    setPodRate(state, 'norm');
    advance(state, 2.0);
    expect(getCell(state.terrain, TILE_SIZE * 2.5, 5 * TILE_SIZE + 8)).toBe(MAT_RUBBLE);

    // BURNA roasts Shield Warden through his frontal shield; SQUIG shatters REINFORCED bulkhead on fixed 1.5s fuse!
    expect(placeGlyph(state, 'burna', 3, 4, 1)).toBe(true);
    expect(placeGlyph(state, 'squig', 4, 4)).toBe(true);
    advance(state, 4.5);
    expect(state.enemies.find((e) => e.kind === 'warden')?.alive).toBe(false);
    expect(getCell(state.terrain, TILE_SIZE * 5.5, 4 * TILE_SIZE + 20)).toBe(MAT_AIR);
  });

  it('Drop-Pod 3-step switch (HOLD / NORM / RUSH) & strict determinism produce bit-identical runs', () => {
    const spec = makeGridTower();
    const run = () => {
      const s = createStageState(spec, 'hold');
      advance(s, 1.0);
      expect(s.orcsSpawned).toBe(0);
      setPodRate(s, 'rush');
      advance(s, 1.5);
      return { spawned: s.orcsSpawned, xs: s.orcs.map((o) => Math.round(o.x * 100)) };
    };
    const r1 = run();
    const r2 = run();
    expect(r1.spawned).toBeGreaterThanOrEqual(4);
    expect(r1).toEqual(r2);
  });
});
