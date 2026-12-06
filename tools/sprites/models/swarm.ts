/**
 * Swarm enemy units: Runner (fast melee quadrupedal predator) and Spitter
 * (reared bio-artillery unit). Both face North / -Z at dir 0.
 */
import { matIdentity, matTRS, v3 } from '../math';
import { type SceneNode, box, cylinder, mat, node, sphere, teamMat } from '../mesh';
import type { SpriteModelSpec } from './types';

const CHITIN = mat(0x5a3b4f, { shininess: 38, specular: 0.5 });
const DARK_CHITIN = mat(0x36202e, { shininess: 24, specular: 0.35 });
const CLAW = mat(0xcfc2a3, { shininess: 30, specular: 0.4 });
const ACID = mat(0x7dff3b, { emissive: 0.8, shininess: 48, specular: 0.7 });
const ACID_FLASH = mat(0xb8ff7a, { emissive: 1.0, castShadow: false });
const ICHOR = mat(0x88e639, { emissive: 0.65, castShadow: false });
const TEAM = teamMat({ shininess: 36, specular: 0.5 });

function buildBioDeath(frame: number, total: number, radius: number): SceneNode {
  const t = frame / Math.max(1, total - 1);
  const spread = 0.2 + t * 0.55;
  const shrink = Math.max(0.08, 1 - t * 0.85);
  return node(matIdentity(), undefined, [
    node(
      matTRS(v3(0, 0.08, 0), v3(0, 0, 0), v3(1 + t * 0.8, 0.25, 1 + t * 0.8)),
      sphere(radius * 0.6, ICHOR, 6, 8),
    ),
    node(
      matTRS(v3(-spread * 0.5, 0.25 * shrink, -spread * 0.3)),
      sphere(radius * 0.32 * shrink, CHITIN, 6, 8),
    ),
    node(
      matTRS(v3(spread * 0.5, 0.2 * shrink, spread * 0.4)),
      sphere(radius * 0.28 * shrink, TEAM, 6, 8),
    ),
  ]);
}

function buildRunner(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') return buildBioDeath(frame, total, 0.65);

  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const isWalk = anim === 'walk';
  const isAttack = anim === 'attack';

  const stride = isWalk ? Math.sin(phase) * 0.6 : 0;
  const lunge = isAttack && (frame === 1 || frame === 2) ? -0.22 : 0;
  const hop = isWalk ? Math.abs(Math.sin(phase)) * 0.09 : isAttack && frame === 1 ? 0.14 : 0;

  const leg = (x: number, z: number, swing: number): SceneNode =>
    node(matTRS(v3(x, 0.26, z), v3(swing, 0, x > 0 ? -0.35 : 0.35)), undefined, [
      node(matTRS(v3(0, -0.14, 0)), cylinder(0.06, 0.04, 0.34, DARK_CHITIN, 6)),
    ]);

  return node(matTRS(v3(0, hop, lunge)), undefined, [
    // Low predatory body
    node(matTRS(v3(0, 0.3, 0.05), v3(0, 0, 0), v3(0.85, 0.65, 1.3)), sphere(0.32, CHITIN, 8, 10)),
    // Team-colored dorsal carapace plates
    node(matTRS(v3(0, 0.46, 0.02), v3(-0.15, 0, 0)), box(0.34, 0.12, 0.5, TEAM)),
    // Head + snapping mandibles facing -Z
    node(matTRS(v3(0, 0.34, -0.4)), sphere(0.18, DARK_CHITIN, 6, 8)),
    node(
      matTRS(v3(-0.14, 0.28, -0.56), v3(0.2, 0.25 + (isAttack ? 0.3 : 0), 0)),
      cylinder(0.02, 0.06, 0.24, CLAW, 6),
    ),
    node(
      matTRS(v3(0.14, 0.28, -0.56), v3(0.2, -0.25 - (isAttack ? 0.3 : 0), 0)),
      cylinder(0.02, 0.06, 0.24, CLAW, 6),
    ),
    // Scythe forelimbs
    node(
      matTRS(v3(-0.34, 0.38, -0.24), v3(isAttack ? -0.9 : -0.3, 0.2, 0.3)),
      box(0.08, 0.36, 0.1, CLAW),
    ),
    node(
      matTRS(v3(0.34, 0.38, -0.24), v3(isAttack ? -0.9 : -0.3, -0.2, -0.3)),
      box(0.08, 0.36, 0.1, CLAW),
    ),
    // Tail
    node(matTRS(v3(0, 0.26, 0.5), v3(0.8, 0, 0)), cylinder(0.03, 0.1, 0.42, DARK_CHITIN, 6)),
    // Four scuttling legs
    leg(-0.28, -0.18, stride),
    leg(0.28, -0.18, -stride),
    leg(-0.3, 0.22, -stride),
    leg(0.3, 0.22, stride),
  ]);
}

function buildSpitter(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') return buildBioDeath(frame, total, 0.8);

  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const isWalk = anim === 'walk';
  const isAttack = anim === 'attack';

  const sway = isWalk ? Math.sin(phase) * 0.16 : 0;
  const rear =
    isAttack && frame === 0 ? -0.22 : isAttack && (frame === 1 || frame === 2) ? 0.28 : 0;
  const spitFlash = isAttack && (frame === 1 || frame === 2);

  const children: SceneNode[] = [
    // Lower coiled base
    node(
      matTRS(v3(0, 0.22, 0.14), v3(0, sway, 0), v3(1.0, 0.55, 1.2)),
      sphere(0.42, DARK_CHITIN, 8, 10),
    ),
    // Glowing dorsal acid sac
    node(matTRS(v3(0, 0.42, 0.28), v3(0, 0, 0), v3(0.95, 0.85, 1.0)), sphere(0.28, ACID, 8, 10)),
    // Reared upright torso
    node(matTRS(v3(0, 0.65, -0.08), v3(rear, sway * 0.6, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), cylinder(0.22, 0.28, 0.62, CHITIN, 10)),
      // Team-colored hood crest
      node(matTRS(v3(0, 0.26, 0.04)), box(0.54, 0.24, 0.2, TEAM)),
      // Head facing -Z
      node(matTRS(v3(0, 0.36, -0.16)), sphere(0.2, DARK_CHITIN, 8, 10)),
      node(matTRS(v3(0, 0.34, -0.32)), sphere(0.1, ACID, 6, 8)),
      ...(spitFlash
        ? [
            node(
              matTRS(v3(0, 0.34, -0.58), v3(Math.PI / 2, 0, 0)),
              cylinder(0.04, 0.18, 0.42, ACID_FLASH, 8),
            ),
          ]
        : []),
    ]),
  ];

  return node(matIdentity(), undefined, children);
}

export const RUNNER_MODEL: SpriteModelSpec = {
  id: 'runner',
  size: 128,
  tiles: 1.12,
  pixelsPerUnit: 56,
  pivotYFrac: 0.64,
  directions: 17,
  hasTeamColor: true,
  animations: [
    { name: 'idle', frames: 1, fps: 1, loop: true },
    { name: 'walk', frames: 8, fps: 16, loop: true },
    { name: 'attack', frames: 4, fps: 14, loop: true },
    { name: 'death', frames: 6, fps: 12, loop: false, singleDirection: true },
  ],
  build: buildRunner,
};

export const SPITTER_MODEL: SpriteModelSpec = {
  id: 'spitter',
  size: 128,
  tiles: 1.2,
  pixelsPerUnit: 50,
  pivotYFrac: 0.66,
  directions: 17,
  hasTeamColor: true,
  animations: [
    { name: 'idle', frames: 1, fps: 1, loop: true },
    { name: 'walk', frames: 8, fps: 12, loop: true },
    { name: 'attack', frames: 4, fps: 12, loop: true },
    { name: 'death', frames: 6, fps: 12, loop: false, singleDirection: true },
  ],
  build: buildSpitter,
};
