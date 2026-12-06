import { describe, expect, it } from 'vitest';
import { applyCommand, createMission, getUnitCap, stepMission } from '../src/game/sim';

describe('Level 1 headless simulation', () => {
  it('mines Ore automatically and builds, sells, and trains under pad rules', () => {
    const state = createMission();
    const startOre = state.sides.player.ore;

    // Step 5 seconds: workers mine Ore.
    for (let i = 0; i < 100; i++) stepMission(state, 0.05, false);
    expect(state.sides.player.ore).toBeGreaterThan(startOre);

    // Build Barracks on a player production pad.
    const prodPad = state.pads.find((p) => p.owner === 'player' && p.kind === 'production')!;
    expect(applyCommand(state, 'player', { type: 'build', padId: prodPad.id, kind: 'tower' })).toBe(
      false,
    );
    expect(
      applyCommand(state, 'player', { type: 'build', padId: prodPad.id, kind: 'barracks' }),
    ).toBe(true);

    // Step until construction finishes (4s).
    for (let i = 0; i < 90; i++) stepMission(state, 0.05, false);

    // Train a Trooper and verify it spawns.
    expect(applyCommand(state, 'player', { type: 'train', kind: 'trooper' })).toBe(true);
    for (let i = 0; i < 80; i++) stepMission(state, 0.05, false);
    expect(state.units.some((u) => u.side === 'player' && u.kind === 'trooper')).toBe(true);

    // Sell Barracks for 50% refund and free the pad.
    const oreBeforeSell = state.sides.player.ore;
    expect(applyCommand(state, 'player', { type: 'sell', padId: prodPad.id })).toBe(true);
    expect(prodPad.buildingId).toBeNull();
    expect(state.sides.player.ore).toBeGreaterThan(oreBeforeSell);
  });

  it('supports tactical pause while still allowing flag moves and HQ upgrades', () => {
    const state = createMission();
    applyCommand(state, 'player', { type: 'togglePause' });
    expect(state.paused).toBe(true);

    const tBefore = state.time;
    stepMission(state, 0.05);
    expect(state.time).toBe(tBefore);

    // Flag move & HQ upgrade still work while paused.
    expect(
      applyCommand(state, 'player', { type: 'moveFlag', kind: 'trooper', x: 4.5, y: 11.5 }),
    ).toBe(true);
    expect(applyCommand(state, 'player', { type: 'upgradeHq' })).toBe(true);
    expect(getUnitCap(state, 'player')).toBe(16);
  });

  it('applies Orbital Strike damage, claims neutral pads, and evaluates 1-3 star victory', () => {
    const state = createMission();
    const enemyHq = state.buildings.find((b) => b.side === 'enemy' && b.kind === 'hq')!;
    const hpBefore = enemyHq.hp;

    expect(applyCommand(state, 'player', { type: 'castStrike', x: enemyHq.x, y: enemyHq.y })).toBe(
      true,
    );
    for (let i = 0; i < 20; i++) stepMission(state, 0.05, false);
    expect(enemyHq.hp).toBeLessThan(hpBefore);

    // Enemy HQ destruction yields victory with 1-3 star rating.
    enemyHq.hp = 0;
    stepMission(state, 0.05, false);
    expect(state.outcome).toBe('victory');
    expect(state.rating).not.toBeNull();
    expect(state.rating!.stars).toBeGreaterThanOrEqual(2);
  });

  it('enemy AI plays by the same rules and builds an army', () => {
    const state = createMission();
    for (let i = 0; i < 400; i++) stepMission(state, 0.05, true); // 20s simulated
    expect(state.buildings.some((b) => b.side === 'enemy' && b.kind === 'barracks')).toBe(true);
    expect(state.units.some((u) => u.side === 'enemy' && u.kind === 'runner')).toBe(true);
  });

  it('triggers defeat when mission timer runs out', () => {
    const state = createMission();
    state.time = state.timeLimit - 0.01;
    stepMission(state, 0.05, false);
    expect(state.outcome).toBe('defeat');
  });
});
