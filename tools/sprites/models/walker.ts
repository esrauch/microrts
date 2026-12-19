/**
 * Walker: heavy bipedal artillery mech (faces North / -Z at dir 0).
 */
import { matIdentity, matTRS, v3 } from '../math';
import { type SceneNode, box, cylinder, mat, node, sphere, teamMat } from '../mesh';
import type { SpriteModelSpec } from './types';

const HULL = mat(0x6d7782, { shininess: 28, specular: 0.45 });
const DARK = mat(0x343a42, { shininess: 20, specular: 0.35 });
const GUN = mat(0x282c33, { shininess: 48, specular: 0.6 });
const COCKPIT = mat(0xffaa33, { emissive: 0.65, shininess: 60, specular: 0.8 });
const TEAM = teamMat({ shininess: 32, specular: 0.45 });
const FLASH = mat(0xffd24d, { emissive: 1.0, castShadow: false });
const BLAST = mat(0xff5e1a, { emissive: 0.95, castShadow: false });

function buildDeath(frame: number, total: number): SceneNode {
  const t = frame / Math.max(1, total - 1);
  const children: SceneNode[] = [
    node(
      matTRS(v3(0, Math.max(0.25, 0.9 * (1 - t * 0.75)), 0), v3(0.4 * t, 0.25 * t, 0.55 * t)),
      box(0.85, 0.55, 0.8, HULL),
      [node(matTRS(v3(0, 0.26, 0)), box(0.7, 0.14, 0.55, TEAM))],
    ),
  ];
  if (t < 0.8) {
    const r = (0.35 + t * 0.85) * (1 - t * 0.7);
    children.push(
      node(matTRS(v3(0, 0.65, 0)), sphere(r, BLAST, 8, 10)),
      node(matTRS(v3(0.22 * t, 0.8, -0.15 * t)), sphere(r * 0.6, FLASH, 6, 8)),
    );
  }
  return node(matIdentity(), undefined, children);
}

function buildWalker(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') return buildDeath(frame, total);

  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const isWalk = anim === 'walk';
  const isAttack = anim === 'attack';

  const swing = isWalk ? Math.sin(phase) * 0.42 : 0;
  const stomp = isWalk ? Math.abs(Math.sin(phase)) * 0.08 : 0;
  const recoil = isAttack && (frame === 1 || frame === 2) ? 0.18 : 0;
  const firing = isAttack && (frame === 1 || frame === 2);

  const makeLeg = (side: number, angle: number): SceneNode =>
    node(matTRS(v3(side * 0.38, 0.65, 0), v3(angle, 0, 0)), undefined, [
      // Upper thigh
      node(matTRS(v3(0, -0.18, 0.06), v3(-0.25, 0, 0)), box(0.22, 0.4, 0.26, DARK)),
      // Lower shin
      node(matTRS(v3(0, -0.46, -0.02), v3(0.15, 0, 0)), box(0.2, 0.42, 0.22, HULL)),
      // Heavy foot pad
      node(matTRS(v3(0, -0.62, -0.06)), box(0.32, 0.12, 0.44, DARK)),
    ]);

  const makePod = (side: number): SceneNode => {
    const podChildren: SceneNode[] = [
      node(matTRS(v3(0, 0, 0.05)), box(0.28, 0.28, 0.52, HULL)),
      node(matTRS(v3(0, 0.14, 0.04)), box(0.24, 0.08, 0.36, TEAM)),
      node(
        matTRS(v3(0, 0, -0.4 + recoil), v3(Math.PI / 2, 0, 0)),
        cylinder(0.075, 0.09, 0.56, GUN, 10),
      ),
    ];
    if (firing) {
      const s = frame === 1 ? 1.0 : 0.7;
      podChildren.push(
        node(
          matTRS(v3(0, 0, -0.82 + recoil), v3(Math.PI / 2, 0, 0), v3(s, s, s)),
          cylinder(0.03, 0.22, 0.46, FLASH, 8),
        ),
      );
    }
    return node(matTRS(v3(side * 0.56, 0.14, -0.02)), undefined, podChildren);
  };

  // Pelvis + heavy armored hull
  const hull = node(matTRS(v3(0, 0.88 + stomp, 0), v3(isAttack ? -0.08 : 0, 0, 0)), undefined, [
    node(matTRS(v3(0, -0.14, 0)), cylinder(0.28, 0.32, 0.24, DARK, 10)),
    node(matTRS(v3(0, 0.12, 0)), box(0.84, 0.48, 0.84, HULL)),
    // Top team-colored armor deck
    node(matTRS(v3(0, 0.38, 0.02)), box(0.68, 0.12, 0.64, TEAM)),
    // Cockpit dome & glowing slit facing -Z
    node(matTRS(v3(0, 0.12, -0.44)), box(0.48, 0.2, 0.12, COCKPIT)),
    // Rear reactor vents
    node(matTRS(v3(0, 0.14, 0.44)), box(0.56, 0.32, 0.18, DARK)),
    makePod(-1),
    makePod(1),
  ]);

  return node(matIdentity(), undefined, [makeLeg(-1, swing), makeLeg(1, -swing), hull]);
}

export const WALKER_MODEL: SpriteModelSpec = {
  id: 'walker',
  size: 128,
  tiles: 1.48,
  pixelsPerUnit: 42,
  pivotYFrac: 0.66,
  directions: 17,
  hasTeamColor: true,
  animations: [
    { name: 'idle', frames: 1, fps: 1, loop: true },
    { name: 'walk', frames: 8, fps: 12, loop: true },
    { name: 'attack', frames: 4, fps: 10, loop: true },
    { name: 'death', frames: 6, fps: 12, loop: false, singleDirection: true },
  ],
  build: buildWalker,
};
