/**
 * Road blockers for the climb: a Barricade wall segment and a Swarm Nest
 * building. Both are static (one direction) and block the HQ Walker's advance
 * until destroyed.
 */
import { matIdentity, matTRS, v3 } from '../math';
import { type SceneNode, box, cylinder, mat, node, sphere, teamMat } from '../mesh';
import type { SpriteModelSpec } from './types';

const SLAB = mat(0x6f6a60, { shininess: 18, specular: 0.25 });
const SLAB_DARK = mat(0x45413b, { shininess: 14, specular: 0.2 });
const SPIKE = mat(0xb7b0a0, { shininess: 34, specular: 0.45 });
const CHITIN = mat(0x5a3b4f, { shininess: 38, specular: 0.5 });
const DARK_CHITIN = mat(0x36202e, { shininess: 24, specular: 0.35 });
const ACID = mat(0x7dff3b, { emissive: 0.85, shininess: 48, specular: 0.7 });
const DUST = mat(0x8a8072, { castShadow: false });
const TEAM = teamMat({ shininess: 30, specular: 0.4 });

const STATIC_ANIMS = [
  { name: 'idle', frames: 4, fps: 5, loop: true },
  { name: 'death', frames: 6, fps: 10, loop: false },
] as const;

/** Rubble that sinks and spreads as a blocker is destroyed. */
function rubbleDeath(
  frame: number,
  total: number,
  top: SceneNode['mesh'],
  radius: number,
): SceneNode {
  const t = frame / Math.max(1, total - 1);
  const sink = Math.max(0.1, 1 - t * 0.9);
  const spread = 0.3 + t * 0.7;
  return node(matIdentity(), undefined, [
    node(matTRS(v3(0, 0.05, 0), v3(0, 0, 0), v3(1 + t, 0.2, 1 + t)), sphere(radius, DUST, 5, 8)),
    node(matTRS(v3(-spread * 0.5, 0.2 * sink, 0)), box(0.4 * sink, 0.3 * sink, 0.35, SLAB_DARK)),
    node(matTRS(v3(spread * 0.5, 0.15 * sink, 0.2)), box(0.35 * sink, 0.25 * sink, 0.3, SLAB)),
    ...(top
      ? [node(matTRS(v3(0, 0.25 * sink, -0.1), v3(0, 0, 0), v3(sink, sink, sink)), top)]
      : []),
  ]);
}

function buildBarricade(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') return rubbleDeath(frame, total, undefined, 0.6);
  // A low wall of stacked slabs with spikes and an enemy-coloured band.
  return node(matIdentity(), undefined, [
    node(matTRS(v3(0, 0.22, 0)), box(1.5, 0.44, 0.6, SLAB)),
    node(matTRS(v3(-0.38, 0.55, 0.02)), box(0.7, 0.26, 0.5, SLAB_DARK)),
    node(matTRS(v3(0.4, 0.52, -0.02)), box(0.62, 0.2, 0.52, SLAB)),
    node(matTRS(v3(0, 0.36, 0.31)), box(1.4, 0.1, 0.04, TEAM)),
    ...[-0.6, -0.2, 0.2, 0.6].map((x) =>
      node(matTRS(v3(x, 0.62, 0.18), v3(-0.5, 0, 0)), cylinder(0.0, 0.07, 0.4, SPIKE, 5)),
    ),
  ]);
}

function buildNest(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') return rubbleDeath(frame, total, sphere(0.3, ACID, 6, 8), 0.75);
  // A chitin mound around a pulsing acid core.
  const pulse = 0.85 + Math.sin((frame / Math.max(1, total)) * Math.PI * 2) * 0.15;
  return node(matIdentity(), undefined, [
    node(matTRS(v3(0, 0.25, 0), v3(0, 0, 0), v3(1.2, 0.7, 1.1)), sphere(0.6, CHITIN, 7, 10)),
    node(matTRS(v3(-0.45, 0.3, 0.2), v3(0, 0, 0.4)), cylinder(0.05, 0.22, 0.7, DARK_CHITIN, 6)),
    node(matTRS(v3(0.45, 0.28, 0.15), v3(0, 0, -0.4)), cylinder(0.05, 0.2, 0.65, DARK_CHITIN, 6)),
    node(matTRS(v3(0, 0.5, 0.42)), cylinder(0.24, 0.3, 0.08, TEAM, 8)),
    node(matTRS(v3(0, 0.62, 0.15), v3(0, 0, 0), v3(pulse, pulse, pulse)), sphere(0.26, ACID, 6, 8)),
  ]);
}

export const BARRICADE_MODEL: SpriteModelSpec = {
  id: 'barricade',
  size: 128,
  tiles: 1.9,
  pixelsPerUnit: 52,
  pivotYFrac: 0.62,
  directions: 1,
  hasTeamColor: true,
  animations: STATIC_ANIMS,
  build: buildBarricade,
};

export const NEST_MODEL: SpriteModelSpec = {
  id: 'nest',
  size: 128,
  tiles: 2.0,
  pixelsPerUnit: 52,
  pivotYFrac: 0.64,
  directions: 1,
  hasTeamColor: true,
  animations: STATIC_ANIMS,
  build: buildNest,
};
