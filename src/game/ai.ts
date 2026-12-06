/**
 * Rule-abiding Enemy Commander AI: plays under the exact same economy, pads,
 * fixed unit cap, single Banner, and `applyCommand` interface as the player.
 */
import { applyCommand } from './sim';
import type { GameState } from './types';

const THINK_INTERVAL_SEC = 0.7;

export function stepEnemyAI(state: GameState, dt: number): void {
  const prevTick = Math.floor((state.time - dt) / THINK_INTERVAL_SEC);
  const currTick = Math.floor(state.time / THINK_INTERVAL_SEC);
  if (currTick <= prevTick) return;

  const side = 'enemy' as const;
  const openPads = state.pads.filter((p) => p.owner === side && p.buildingId === null);

  // 1. Rebuild Barracks/Ore Depot if lost, then expand to rear Core Extractor, Tower, Factory, and claimed forward pads.
  const hasBarracks = state.buildings.some((b) => b.side === side && b.kind === 'barracks');
  const hasRefinery = state.buildings.some((b) => b.side === side && b.kind === 'refinery');
  const hasExtractor = state.buildings.some((b) => b.side === side && b.kind === 'extractor');
  const hasTower = state.buildings.some((b) => b.side === side && b.kind === 'tower');
  const hasFactory = state.buildings.some((b) => b.side === side && b.kind === 'factory');

  if (!hasBarracks) {
    const prod = openPads.find((p) => p.kind === 'production');
    if (prod) applyCommand(state, side, { type: 'build', padId: prod.id, kind: 'barracks' });
  } else if (!hasRefinery) {
    const orePad = openPads.find((p) => p.resourceKind === 'ore');
    if (orePad) applyCommand(state, side, { type: 'build', padId: orePad.id, kind: 'refinery' });
  } else if (!hasExtractor && state.time > 12) {
    const corePad = openPads.find((p) => p.resourceKind === 'core');
    if (corePad) applyCommand(state, side, { type: 'build', padId: corePad.id, kind: 'extractor' });
  } else if (!hasTower && state.time > 25) {
    const defPad = openPads.find((p) => p.kind === 'defense');
    if (defPad) applyCommand(state, side, { type: 'build', padId: defPad.id, kind: 'tower' });
  } else if (!hasFactory && state.time > 35) {
    const prod = openPads.find((p) => p.kind === 'production');
    if (prod) applyCommand(state, side, { type: 'build', padId: prod.id, kind: 'factory' });
  } else {
    const fwdPad = openPads.find((p) => p.kind === 'neutral');
    if (fwdPad) {
      applyCommand(state, side, { type: 'build', padId: fwdPad.id, kind: 'tower' });
    }
  }

  // 2. Single Banner rally pacing: contest neutral pad early, push player base once a squad forms.
  const combatUnits = state.units.filter((u) => u.side === side && u.kind !== 'worker');
  const playerTarget = state.buildings.find((b) => b.side === 'player');
  const unclaimedNeutral = state.pads.find((p) => p.kind === 'neutral' && p.owner !== side);

  if (combatUnits.length >= 5 && playerTarget) {
    applyCommand(state, side, {
      type: 'moveBanner',
      x: playerTarget.x,
      y: Math.max(1, playerTarget.y - 1.2),
    });
    applyCommand(state, side, { type: 'rallyAll' });
  } else if (combatUnits.length >= 3 && unclaimedNeutral) {
    applyCommand(state, side, {
      type: 'moveBanner',
      x: unclaimedNeutral.x,
      y: unclaimedNeutral.y,
    });
    applyCommand(state, side, { type: 'rallyAll' });
  } else {
    applyCommand(state, side, { type: 'moveBanner', x: 6.5, y: 7.0 });
    applyCommand(state, side, { type: 'rallyAll' });
  }
}
