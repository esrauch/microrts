/**
 * Trooper: bulky power-armored rifle infantry (faces North / -Z at dir 0).
 */
import { matIdentity, matTRS, v3 } from '../math';
import { type SceneNode, box, cylinder, mat, node, sphere, teamMat } from '../mesh';
import type { SpriteModelSpec } from './types';

const ARMOR = mat(0x7c8794, { shininess: 32, specular: 0.45 });
const DARK_ARMOR = mat(0x3a404a, { shininess: 20, specular: 0.3 });
const GUN_METAL = mat(0x2d3138, { shininess: 40, specular: 0.55 });
const VISOR = mat(0x64e5ff, { emissive: 0.75, shininess: 60, specular: 0.8 });
const TEAM = teamMat({ shininess: 30, specular: 0.45 });
const MUZZLE = mat(0xffe066, { emissive: 1.0, castShadow: false });
const MUZZLE_CORE = mat(0xffffff, { emissive: 1.0, castShadow: false });
const DEBRIS_FIRE = mat(0xff6b2b, { emissive: 0.9, castShadow: false });

function buildDeath(frame: number, total: number): SceneNode {
  const t = frame / Math.max(1, total - 1);
  const fallAngle = Math.min(Math.PI * 0.48, t * Math.PI * 0.6);
  const yDrop = Math.max(0.14, 0.75 * (1 - t * 0.85));
  const children: SceneNode[] = [
    node(
      matTRS(v3(0, yDrop, t * 0.25), v3(fallAngle, 0.3 * t, 0.2 * t)),
      box(0.55, 0.65, 0.4, ARMOR),
      [
        node(matTRS(v3(0, 0.45, 0)), sphere(0.22, DARK_ARMOR, 6, 8)),
        node(matTRS(v3(-0.35, 0.15, 0)), sphere(0.18, TEAM, 6, 8)),
        node(matTRS(v3(0.35, 0.15, 0)), sphere(0.18, TEAM, 6, 8)),
      ],
    ),
  ];
  if (t < 0.65) {
    const burst = 0.25 + t * 0.55;
    children.push(node(matTRS(v3(0, 0.45, 0)), sphere(burst * (1 - t), DEBRIS_FIRE, 6, 8)));
  }
  return node(matIdentity(), undefined, children);
}

function buildTrooper(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') return buildDeath(frame, total);

  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const isWalk = anim === 'walk';
  const isAttack = anim === 'attack';

  const legSwing = isWalk ? Math.sin(phase) * 0.55 : isAttack ? 0.2 : 0;
  const bob = isWalk ? Math.abs(Math.sin(phase)) * 0.08 : 0;
  const torsoTwist = isWalk ? Math.sin(phase) * 0.12 : isAttack ? -0.22 : 0;
  const recoil = isAttack && (frame === 1 || frame === 2) ? 0.12 : 0;
  const muzzleFlash = isAttack && (frame === 1 || frame === 2);

  // Legs
  const leftLeg = node(matTRS(v3(-0.18, 0.44, 0), v3(legSwing, 0, 0)), undefined, [
    node(matTRS(v3(0, -0.22, 0)), cylinder(0.13, 0.15, 0.44, ARMOR, 8)),
    node(matTRS(v3(0, -0.4, -0.04)), box(0.22, 0.14, 0.3, DARK_ARMOR)),
  ]);
  const rightLeg = node(matTRS(v3(0.18, 0.44, 0), v3(-legSwing, 0, 0)), undefined, [
    node(matTRS(v3(0, -0.22, 0)), cylinder(0.13, 0.15, 0.44, ARMOR, 8)),
    node(matTRS(v3(0, -0.4, -0.04)), box(0.22, 0.14, 0.3, DARK_ARMOR)),
  ]);

  // Rifle assembly pointing North (-Z)
  const rifleChildren: SceneNode[] = [
    node(
      matTRS(v3(0, 0, -0.35), v3(Math.PI / 2, 0, 0)),
      cylinder(0.045, 0.055, 0.65, GUN_METAL, 8),
    ),
    node(matTRS(v3(0, -0.05, -0.1)), box(0.12, 0.15, 0.42, GUN_METAL)),
  ];
  if (muzzleFlash) {
    const s = frame === 1 ? 1.0 : 0.75;
    rifleChildren.push(
      node(
        matTRS(v3(0, 0, -0.78), v3(Math.PI / 2, 0, 0), v3(s, s, s)),
        cylinder(0.02, 0.16, 0.38, MUZZLE, 8),
      ),
      node(matTRS(v3(0, 0, -0.72)), sphere(0.1 * s, MUZZLE_CORE, 6, 8)),
    );
  }

  // Upper body
  const torso = node(
    matTRS(v3(0, 0.72 + bob, 0), v3(isAttack ? 0.1 : 0.05, torsoTwist, 0)),
    undefined,
    [
      // Armored chest + team chest stripe
      node(matTRS(v3(0, 0, 0)), box(0.56, 0.54, 0.38, ARMOR)),
      node(matTRS(v3(0, 0.04, -0.18)), box(0.32, 0.24, 0.08, TEAM)),
      // Backpack thruster
      node(matTRS(v3(0, 0.08, 0.25)), box(0.42, 0.44, 0.22, DARK_ARMOR)),
      node(matTRS(v3(-0.14, 0.28, 0.26)), cylinder(0.07, 0.08, 0.14, GUN_METAL, 8)),
      node(matTRS(v3(0.14, 0.28, 0.26)), cylinder(0.07, 0.08, 0.14, GUN_METAL, 8)),
      // Broad iconic shoulder pauldrons (team colored!)
      node(matTRS(v3(-0.38, 0.16, 0)), sphere(0.22, TEAM, 8, 10)),
      node(matTRS(v3(0.38, 0.16, 0)), sphere(0.22, TEAM, 8, 10)),
      // Helmet + glowing visor facing -Z
      node(matTRS(v3(0, 0.44, -0.02)), sphere(0.22, ARMOR, 8, 10)),
      node(matTRS(v3(0, 0.45, -0.18)), box(0.24, 0.1, 0.12, VISOR)),
      // Arms & Rifle
      node(matTRS(v3(0.24, -0.04, -0.22 + recoil)), undefined, rifleChildren),
      node(
        matTRS(v3(-0.32, -0.04, -0.12 + recoil * 0.5), v3(0.4, 0.35, 0)),
        box(0.15, 0.15, 0.36, DARK_ARMOR),
      ),
      node(
        matTRS(v3(0.32, -0.04, -0.1 + recoil * 0.5), v3(0.3, -0.2, 0)),
        box(0.15, 0.15, 0.32, DARK_ARMOR),
      ),
    ],
  );

  return node(matIdentity(), undefined, [leftLeg, rightLeg, torso]);
}

export const TROOPER_MODEL: SpriteModelSpec = {
  id: 'trooper',
  size: 128,
  tiles: 1.12,
  pixelsPerUnit: 50,
  pivotYFrac: 0.66,
  directions: 17,
  hasTeamColor: true,
  animations: [
    { name: 'idle', frames: 1, fps: 1, loop: true },
    { name: 'walk', frames: 8, fps: 14, loop: true },
    { name: 'attack', frames: 4, fps: 14, loop: true },
    { name: 'death', frames: 6, fps: 12, loop: false, singleDirection: true },
  ],
  build: buildTrooper,
};
