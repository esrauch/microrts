/**
 * Worker: compact industrial hover/tracked harvester with front mining arm
 * (faces North / -Z at dir 0).
 */
import { matIdentity, matTRS, v3 } from '../math';
import { type SceneNode, box, cylinder, mat, node, sphere, teamMat } from '../mesh';
import type { SpriteModelSpec } from './types';

const CHASSIS = mat(0xd4a438, { shininess: 26, specular: 0.4 });
const DARK = mat(0x3a3f47, { shininess: 20, specular: 0.3 });
const STEEL = mat(0x88929e, { shininess: 40, specular: 0.55 });
const CAB = mat(0x5ad4ff, { emissive: 0.6, shininess: 60, specular: 0.8 });
const TEAM = teamMat({ shininess: 28, specular: 0.4 });
const SPARK = mat(0x9ef0ff, { emissive: 1.0, castShadow: false });
const BLAST = mat(0xff7833, { emissive: 0.9, castShadow: false });

function buildWorker(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') {
    const t = frame / Math.max(1, total - 1);
    return node(matIdentity(), undefined, [
      node(matTRS(v3(0, 0.25, 0), v3(0.3 * t, 0.5 * t, 0.4 * t)), box(0.6, 0.35, 0.65, CHASSIS)),
      ...(t < 0.7
        ? [node(matTRS(v3(0, 0.45, 0)), sphere((0.28 + t * 0.5) * (1 - t), BLAST, 6, 8))]
        : []),
    ]);
  }

  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const hover = anim === 'walk' ? Math.sin(phase) * 0.05 : 0;
  const isMine = anim === 'mine';
  const armExtend = isMine ? Math.sin(phase) * 0.12 : 0;
  const sparking = isMine && (frame === 1 || frame === 3);

  const children: SceneNode[] = [
    // Side treads
    node(matTRS(v3(-0.34, 0.16, 0)), box(0.18, 0.26, 0.72, DARK)),
    node(matTRS(v3(0.34, 0.16, 0)), box(0.18, 0.26, 0.72, DARK)),
    // Main industrial body
    node(matTRS(v3(0, 0.36 + hover, 0.04)), box(0.58, 0.34, 0.66, CHASSIS)),
    // Team-colored cargo hood
    node(matTRS(v3(0, 0.56 + hover, 0.14)), box(0.46, 0.16, 0.38, TEAM)),
    // Front cab glass facing -Z
    node(matTRS(v3(0, 0.48 + hover, -0.24)), box(0.38, 0.18, 0.2, CAB)),
    // Articulated mining arm + drill pointing -Z
    node(
      matTRS(v3(0.24, 0.32 + hover, -0.44 - armExtend), v3(Math.PI / 2, 0, 0)),
      cylinder(0.04, 0.11, 0.34, STEEL, 8),
    ),
    node(matTRS(v3(-0.24, 0.32 + hover, -0.4 - armExtend * 0.5)), box(0.12, 0.12, 0.32, DARK)),
  ];

  if (sparking) {
    children.push(node(matTRS(v3(0.24, 0.32 + hover, -0.68)), sphere(0.14, SPARK, 6, 8)));
  }

  return node(matIdentity(), undefined, children);
}

export const WORKER_MODEL: SpriteModelSpec = {
  id: 'worker',
  size: 128,
  tiles: 1.12,
  pixelsPerUnit: 52,
  pivotYFrac: 0.66,
  directions: 17,
  hasTeamColor: true,
  animations: [
    { name: 'idle', frames: 1, fps: 1, loop: true },
    { name: 'walk', frames: 8, fps: 14, loop: true },
    { name: 'mine', frames: 4, fps: 12, loop: true },
    { name: 'death', frames: 6, fps: 12, loop: false, singleDirection: true },
  ],
  build: buildWorker,
};
