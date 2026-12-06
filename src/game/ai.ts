/**
 * Rule-abiding Enemy Commander AI: plays under the exact same economy, pads,
 * unit cap, and `applyCommand` interface as the player.
 */
import { applyCommand, getUnitCap, getUnitCount, hasCompletedBuilding } from './sim';
import type { GameState } from './types';

const THINK_INTERVAL_SEC = 0.7;

export function stepEnemyAI(state: GameState, dt: number): void {
  // Deterministic periodic think check without storing mutable module state.
  const prevTick = Math.floor((state.time - dt) / THINK_INTERVAL_SEC);
  const currTick = Math.floor(state.time / THINK_INTERVAL_SEC);
  if (currTick <= prevTick) return;

  const side = 'enemy' as const;
  const enemyPads = state.pads.filter((p) => p.owner === side && p.buildingId === null);

  // 1. Build Barracks first, then Extractor, then Tower, then Factory.
  const hasBarracks = state.buildings.some((b) => b.side === side && b.kind === 'barracks');
  const hasExtractor = state.buildings.some((b) => b.side === side && b.kind === 'extractor');
  const hasTower = state.buildings.some((b) => b.side === side && b.kind === 'tower');
  const hasFactory = state.buildings.some((b) => b.side === side && b.kind === 'factory');

  if (!hasBarracks) {
    const prodPad = enemyPads.find((p) => p.kind === 'production');
    if (prodPad) applyCommand(state, side, { type: 'build', padId: prodPad.id, kind: 'barracks' });
  } else if (!hasExtractor) {
    const resPad = enemyPads.find((p) => p.kind === 'resource');
    if (resPad) applyCommand(state, side, { type: 'build', padId: resPad.id, kind: 'extractor' });
  } else if (!hasTower && state.time > 25) {
    const defPad = enemyPads.find((p) => p.kind === 'defense');
    if (defPad) applyCommand(state, side, { type: 'build', padId: defPad.id, kind: 'tower' });
  } else if (!hasFactory && state.time > 35) {
    const prodPad = enemyPads.find((p) => p.kind === 'production');
    if (prodPad) applyCommand(state, side, { type: 'build', padId: prodPad.id, kind: 'factory' });
  }

  // 2. Train up to 3 workers, then combat units (Runners + Spitters).
  const workers = state.units.filter((u) => u.side === side && u.kind === 'worker').length;
  if (workers < 3 && state.time > 10) {
    applyCommand(state, side, { type: 'train', kind: 'worker' });
  }

  const used = getUnitCount(state, side);
  const cap = getUnitCap(state, side);
  if (used >= cap - 1) {
    applyCommand(state, side, { type: 'upgradeHq' });
  }

  if (hasCompletedBuilding(state, side, 'factory')) {
    applyCommand(state, side, { type: 'train', kind: 'spitter' });
  }
  if (hasCompletedBuilding(state, side, 'barracks')) {
    applyCommand(state, side, { type: 'train', kind: 'runner' });
  }

  // 3. Rally flag pacing: defend early, contest neutral pad mid, push player HQ with a squad.
  const combatUnits = state.units.filter((u) => u.side === side && u.kind !== 'worker');
  const playerHq = state.buildings.find((b) => b.side === 'player' && b.kind === 'hq');
  const unclaimedNeutral = state.pads.find((p) => p.kind === 'neutral' && p.owner !== side);

  if (combatUnits.length >= 5 && playerHq) {
    applyCommand(state, side, {
      type: 'moveFlag',
      kind: 'runner',
      x: playerHq.x,
      y: playerHq.y - 1.5,
    });
    applyCommand(state, side, {
      type: 'moveFlag',
      kind: 'spitter',
      x: playerHq.x,
      y: playerHq.y - 3.0,
    });
  } else if (combatUnits.length >= 3 && unclaimedNeutral) {
    applyCommand(state, side, {
      type: 'moveFlag',
      kind: 'runner',
      x: unclaimedNeutral.x,
      y: unclaimedNeutral.y,
    });
    applyCommand(state, side, {
      type: 'moveFlag',
      kind: 'spitter',
      x: unclaimedNeutral.x,
      y: unclaimedNeutral.y - 1.2,
    });
  } else {
    applyCommand(state, side, { type: 'moveFlag', kind: 'runner', x: 7.5, y: 6.5 });
    applyCommand(state, side, { type: 'moveFlag', kind: 'spitter', x: 5.0, y: 6.0 });
  }
}
