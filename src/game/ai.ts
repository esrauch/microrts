/**
 * Rule-abiding Enemy Commander AI: plays under the exact same economy, pads,
 * fixed unit cap, single Banner, and `applyCommand` interface as the player.
 */
import { WORLD_SCALE } from './defs';
import { applyCommand } from './sim';
import type { GameState } from './types';

const THINK_INTERVAL_SEC = 0.7;

export function stepEnemyAI(state: GameState, dt: number): void {
  const prevTick = Math.floor((state.time - dt) / THINK_INTERVAL_SEC);
  const currTick = Math.floor(state.time / THINK_INTERVAL_SEC);
  if (currTick <= prevTick) return;

  const side = 'enemy' as const;
  const playerTarget = state.buildings.find((b) => b.side === 'player');

  // In Last Stand defense mode, wave units keep pushing the nearest surviving player building.
  if (state.missionId === 'last-stand') {
    if (playerTarget) {
      applyCommand(state, side, { type: 'moveBanner', x: playerTarget.x, y: playerTarget.y });
      applyCommand(state, side, { type: 'rallyAll' });
    }
    return;
  }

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

  // 2. Day/Night Siege pacing:
  //    - During NIGHT, the Swarm surges aggressively down the S-curve onto player buildings!
  //    - During DAY, surviving Swarm units pull back to guard their own base / natural expansion.
  if (state.dayNight?.phase === 'night' && playerTarget) {
    applyCommand(state, side, {
      type: 'moveBanner',
      x: playerTarget.x,
      y: Math.max(1, playerTarget.y - 1.0 * WORLD_SCALE.entity),
    });
    applyCommand(state, side, { type: 'rallyAll' });
  } else {
    const enemyHome = state.buildings.find((b) => b.side === side);
    applyCommand(state, side, {
      type: 'moveBanner',
      x: enemyHome ? Math.max(2, enemyHome.x - 1.5 * WORLD_SCALE.entity) : 5.2 * WORLD_SCALE.map,
      y: enemyHome ? enemyHome.y + 1.0 * WORLD_SCALE.entity : 4.5 * WORLD_SCALE.map,
    });
    applyCommand(state, side, { type: 'rallyAll' });
  }
}
