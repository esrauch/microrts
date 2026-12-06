import { describe, expect, it } from 'vitest';
import { WORKER_RESPAWN_SEC } from '../src/game/defs';
import {
  applyCommand,
  createMission,
  getUnitCap,
  getUnitCount,
  stepMission,
} from '../src/game/sim';

describe('Level 1 headless simulation', () => {
  it('starts with Barracks + Ore Depot, auto-spawns GLA workers, and rebuilds killed workers', () => {
    const state = createMission();
    expect(state.buildings.some((b) => b.side === 'player' && b.kind === 'barracks')).toBe(true);
    expect(state.buildings.some((b) => b.side === 'player' && b.kind === 'refinery')).toBe(true);

    // 2 GLA workers start alive and do NOT consume combat unit cap.
    const workers = state.units.filter((u) => u.side === 'player' && u.kind === 'worker');
    expect(workers.length).toBe(2);
    expect(getUnitCount(state, 'player')).toBe(0);
    expect(getUnitCap(state)).toBe(12);

    // Barracks automatically pumps Troopers without any manual train command, while Ore still grows.
    for (let i = 0; i < 120; i++) stepMission(state, 0.05, false); // 6s
    expect(state.units.some((u) => u.side === 'player' && u.kind === 'trooper')).toBe(true);
    expect(state.sides.player.ore).toBeGreaterThan(50);

    // Kill one worker and verify the Ore Depot automatically rebuilds it.
    workers[0]!.hp = 0;
    stepMission(state, 0.05, false);
    expect(state.units.filter((u) => u.side === 'player' && u.kind === 'worker').length).toBe(1);

    const steps = Math.ceil((WORKER_RESPAWN_SEC + 0.5) / 0.05);
    for (let i = 0; i < steps; i++) stepMission(state, 0.05, false);
    expect(state.units.filter((u) => u.side === 'player' && u.kind === 'worker').length).toBe(2);
  });

  it('enforces pad rules: forward neutral pads allow Resource/Tower only, never Barracks/Factory', () => {
    const state = createMission();
    state.sides.player.ore = 500;
    state.sides.player.cores = 200;

    const fwdPad = state.pads.find((p) => p.kind === 'neutral')!;
    fwdPad.owner = 'player';

    expect(
      applyCommand(state, 'player', { type: 'build', padId: fwdPad.id, kind: 'barracks' }),
    ).toBe(false);
    expect(
      applyCommand(state, 'player', { type: 'build', padId: fwdPad.id, kind: 'factory' }),
    ).toBe(false);
    expect(applyCommand(state, 'player', { type: 'build', padId: fwdPad.id, kind: 'tower' })).toBe(
      true,
    );
  });

  it('rallies only existing units (new units hold at base until rallied) and fires Orbital Strike at Banner', () => {
    const state = createMission();
    // Let one Trooper spawn first, then pause.
    for (let i = 0; i < 110; i++) stepMission(state, 0.05, false);
    const firstTrooper = state.units.find((u) => u.side === 'player' && u.kind === 'trooper')!;
    expect(firstTrooper.rally).toBeNull();

    applyCommand(state, 'player', { type: 'togglePause' });
    expect(state.paused).toBe(true);

    // Move Banner and rally Troopers to Banner while paused.
    expect(applyCommand(state, 'player', { type: 'moveBanner', x: 7.5, y: 11.5 })).toBe(true);
    expect(applyCommand(state, 'player', { type: 'rallyUnit', kind: 'trooper' })).toBe(true);
    expect(firstTrooper.rally).toEqual({ x: 7.5, y: 11.5 });

    // Unpause and let a second Trooper spawn: it must NOT inherit the old rally point.
    applyCommand(state, 'player', { type: 'togglePause' });
    for (let i = 0; i < 110; i++) stepMission(state, 0.05, false);
    const secondTrooper = state.units.find(
      (u) => u.side === 'player' && u.kind === 'trooper' && u.id !== firstTrooper.id,
    )!;
    expect(secondTrooper.rally).toBeNull();

    // Rally All sends both Troopers to the new Banner position.
    applyCommand(state, 'player', { type: 'moveBanner', x: 3.5, y: 8.5 });
    expect(applyCommand(state, 'player', { type: 'rallyAll' })).toBe(true);
    expect(firstTrooper.rally).toEqual({ x: 3.5, y: 8.5 });
    expect(secondTrooper.rally).toEqual({ x: 3.5, y: 8.5 });

    // Place Banner on enemy Barracks and fire Orbital Strike directly at Banner.
    const enemyBarracks = state.buildings.find((b) => b.side === 'enemy' && b.kind === 'barracks')!;
    const hpBefore = enemyBarracks.hp;
    applyCommand(state, 'player', { type: 'moveBanner', x: enemyBarracks.x, y: enemyBarracks.y });
    expect(applyCommand(state, 'player', { type: 'castStrike' })).toBe(true);
    for (let i = 0; i < 20; i++) stepMission(state, 0.05, false);
    expect(enemyBarracks.hp).toBeLessThan(hpBefore);
  });

  it('enemy AI plays by the same rules and trains an army', () => {
    const state = createMission();
    for (let i = 0; i < 300; i++) stepMission(state, 0.05, true); // 15s simulated
    expect(state.units.some((u) => u.side === 'enemy' && u.kind === 'runner')).toBe(true);
  });

  it('cycles Day -> Night Siege with warning, spawns night Swarm wave, and supports Hold-to-Retreat', () => {
    const state = createMission();
    expect(state.dayNight.phase).toBe('day');
    expect(state.dayNight.warning).toBe(false);

    // Advance 22 seconds -> dusk warning before Night 1 (25s day).
    for (let i = 0; i < 440; i++) stepMission(state, 0.05, false);
    expect(state.dayNight.phase).toBe('day');
    expect(state.dayNight.warning).toBe(true);

    // Advance past 25s -> Night 1 triggers and spawns Swarm night wave.
    const enemiesBefore = state.units.filter(
      (u) => u.side === 'enemy' && u.kind !== 'worker',
    ).length;
    for (let i = 0; i < 80; i++) stepMission(state, 0.05, false);
    expect(state.dayNight.phase).toBe('night');
    const enemiesAfter = state.units.filter(
      (u) => u.side === 'enemy' && u.kind !== 'worker',
    ).length;
    expect(enemiesAfter).toBeGreaterThan(enemiesBefore);

    // Hold-to-Retreat marks player units as retreating.
    const trooper = state.units.find((u) => u.side === 'player' && u.kind === 'trooper');
    expect(trooper).toBeDefined();
    applyCommand(state, 'player', { type: 'moveBanner', x: 2.5, y: 16.5 });
    applyCommand(state, 'player', { type: 'rallyAll', retreat: true });
    expect(trooper!.retreating).toBe(true);
  });

  it('wins when all enemy buildings are destroyed and loses on timeout or losing all buildings', () => {
    const winState = createMission();
    for (const b of winState.buildings) {
      if (b.side === 'enemy') b.hp = 0;
    }
    stepMission(winState, 0.05, false);
    expect(winState.outcome).toBe('victory');
    expect(winState.rating!.stars).toBeGreaterThanOrEqual(2);

    const loseState = createMission();
    loseState.time = loseState.timeLimit - 0.01;
    stepMission(loseState, 0.05, false);
    expect(loseState.outcome).toBe('defeat');
  });
});
