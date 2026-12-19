/**
 * Pure bounded Fog-of-War grid for Space Orc Crusade.
 * Cell values: 0 = unexplored, 1 = explored shroud, 2 = currently visible.
 */
import type { CrusadeMap, CrusadePos, CrusadeRunState, EnemyUnitKind } from './crusade_types';

export const FOG_UNEXPLORED = 0;
export const FOG_EXPLORED = 1;
export const FOG_VISIBLE = 2;

export function createFogGrid(map: CrusadeMap): Uint8Array {
  return new Uint8Array(map.width * map.height);
}

function stampCircle(
  fog: Uint8Array,
  mw: number,
  mh: number,
  cx: number,
  cy: number,
  radius: number,
): void {
  const r2 = radius * radius;
  const x0 = Math.max(0, Math.floor(cx - radius));
  const x1 = Math.min(mw - 1, Math.ceil(cx + radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const y1 = Math.min(mh - 1, Math.ceil(cy + radius));
  for (let ty = y0; ty <= y1; ty++) {
    const dy = ty + 0.5 - cy;
    const row = ty * mw;
    for (let tx = x0; tx <= x1; tx++) {
      const dx = tx + 0.5 - cx;
      if (dx * dx + dy * dy <= r2) {
        fog[row + tx] = FOG_VISIBLE;
      }
    }
  }
}

export function updateFogGrid(run: CrusadeRunState, visionBonus = 0): void {
  const mw = run.map.width;
  const mh = run.map.height;
  const fog = run.fog;
  if (fog.length !== mw * mh) return;

  // Demote previous live visibility -> explored shroud
  for (let i = 0; i < fog.length; i++) {
    if (fog[i] === FOG_VISIBLE) fog[i] = FOG_EXPLORED;
  }

  // Stamp vision for all living player units & War-Camp HQ
  for (const u of run.units) {
    if (u.team !== 'player' || u.hp <= 0) continue;
    stampCircle(fog, mw, mh, u.pos.x, u.pos.y, u.sightRadius + (u.isStructure ? visionBonus : 0));
  }

  // Stamp vision for captured Outposts
  for (const o of run.outposts) {
    if (!o.captured) continue;
    stampCircle(fog, mw, mh, o.pos.x, o.pos.y, 9.5 + visionBonus);
  }

  // Stamp vision for player-owned Scrap Nodes
  for (const n of run.scrapNodes) {
    if (n.owner !== 'player') continue;
    stampCircle(fog, mw, mh, n.pos.x, n.pos.y, 6.5);
  }

  // Stamp vision for operational player Base Pads
  for (const p of run.basePads) {
    if (p.team !== 'player' || p.kind === 'empty' || p.hp <= 0) continue;
    const r = p.kind === 'scrap_turret' ? 8.5 : 7.0;
    stampCircle(fog, mw, mh, p.pos.x, p.pos.y, r);
  }

  // Update remembered enemy structures when spotted in live vision (and prune destroyed ones once re-seen!)
  const aliveEnemyStructs = new Map<number, (typeof run.units)[number]>();
  for (const u of run.units) {
    if (u.team === 'enemy' && u.isStructure && u.hp > 0) {
      aliveEnemyStructs.set(u.id, u);
    }
  }

  // Remove remembered structures whose tile is currently visible and no longer alive
  run.rememberedEnemyStructures = run.rememberedEnemyStructures.filter((rec) => {
    const alive = aliveEnemyStructs.get(rec.id);
    if (alive) return true;
    return !isWorldVisible(run, rec.pos);
  });

  const knownIds = new Set(run.rememberedEnemyStructures.map((r) => r.id));
  for (const u of aliveEnemyStructs.values()) {
    if (!knownIds.has(u.id) && isWorldVisible(run, u.pos)) {
      run.rememberedEnemyStructures.push({
        id: u.id,
        kind: u.kind as EnemyUnitKind,
        pos: { x: u.pos.x, y: u.pos.y },
        radius: u.radius,
      });
      knownIds.add(u.id);
    }
  }
}

export function getFogAt(run: CrusadeRunState, tx: number, ty: number): number {
  if (tx < 0 || ty < 0 || tx >= run.map.width || ty >= run.map.height) return FOG_UNEXPLORED;
  return run.fog[ty * run.map.width + tx] ?? FOG_UNEXPLORED;
}

export function isWorldVisible(run: CrusadeRunState, pos: CrusadePos): boolean {
  return getFogAt(run, Math.floor(pos.x), Math.floor(pos.y)) === FOG_VISIBLE;
}

export function isWorldExplored(run: CrusadeRunState, pos: CrusadePos): boolean {
  return getFogAt(run, Math.floor(pos.x), Math.floor(pos.y)) >= FOG_EXPLORED;
}
