/**
 * Psionic Elite enemies (`blade` melee warrior, `prism` ranged stalker) and
 * the Swarm Act 1 Boss (`brood_tyrant`). All face North / -Z at dir 0.
 */
import { matIdentity, matTRS, v3 } from '../math';
import { type SceneNode, box, cylinder, mat, node, sphere, teamMat } from '../mesh';
import type { SpriteModelSpec } from './types';

const GOLD = mat(0xd4af4a, { shininess: 48, specular: 0.65 });
const DARK_GOLD = mat(0x6e5926, { shininess: 28, specular: 0.4 });
const PSI_CYAN = mat(0x52f2ff, { emissive: 0.95, castShadow: false });
const CHITIN = mat(0x5a3b4f, { shininess: 38, specular: 0.5 });
const DARK_CHITIN = mat(0x36202e, { shininess: 24, specular: 0.35 });
const HORN = mat(0xd9cca8, { shininess: 34, specular: 0.45 });
const ACID = mat(0x7dff3b, { emissive: 0.85, castShadow: false });
const TEAM = teamMat({ shininess: 36, specular: 0.5 });

function psiDeath(frame: number, total: number, scale: number): SceneNode {
  const t = frame / Math.max(1, total - 1);
  return node(matIdentity(), undefined, [
    node(matTRS(v3(0, 0.45 + t * 0.4, 0)), sphere(scale * 0.45 * (1 - t * 0.8), PSI_CYAN, 8, 10)),
  ]);
}

function buildBlade(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') return psiDeath(frame, total, 1.0);
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const stride = anim === 'walk' ? Math.sin(phase) * 0.55 : 0;
  const slash = anim === 'attack' && (frame === 1 || frame === 2) ? -0.6 : 0;

  return node(matIdentity(), undefined, [
    node(matTRS(v3(-0.18, 0.24, stride * 0.2)), cylinder(0.1, 0.12, 0.46, DARK_GOLD, 8)),
    node(matTRS(v3(0.18, 0.24, -stride * 0.2)), cylinder(0.1, 0.12, 0.46, DARK_GOLD, 8)),
    node(matTRS(v3(0, 0.72, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.54, 0.52, 0.36, GOLD)),
      node(matTRS(v3(-0.36, 0.16, 0)), box(0.22, 0.26, 0.36, TEAM)),
      node(matTRS(v3(0.36, 0.16, 0)), box(0.22, 0.26, 0.36, TEAM)),
      node(matTRS(v3(0, 0.44, 0)), sphere(0.2, GOLD, 8, 10)),
      // Twin cyan psi-blades pointing -Z
      node(
        matTRS(v3(-0.38, -0.02, -0.44 + slash * 0.25), v3(0, 0.15, 0)),
        box(0.08, 0.1, 0.68, PSI_CYAN),
      ),
      node(
        matTRS(v3(0.38, -0.02, -0.44 + slash * 0.25), v3(0, -0.15, 0)),
        box(0.08, 0.1, 0.68, PSI_CYAN),
      ),
    ]),
  ]);
}

function buildPrism(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') return psiDeath(frame, total, 1.25);
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const hover = 0.66 + Math.sin(phase) * 0.08;
  const firing = anim === 'attack' && (frame === 1 || frame === 2);

  return node(matTRS(v3(0, hover, 0)), undefined, [
    // Floating crystalline core + golden ring armor
    node(matTRS(v3(0, 0, 0)), cylinder(0.04, 0.34, 0.72, GOLD, 6)),
    node(matTRS(v3(0, 0.16, 0)), cylinder(0.38, 0.38, 0.14, TEAM, 6)),
    node(matTRS(v3(0, 0.08, -0.26)), sphere(0.18, PSI_CYAN, 6, 8)),
    ...(firing
      ? [
          node(
            matTRS(v3(0, 0.08, -0.68), v3(Math.PI / 2, 0, 0)),
            cylinder(0.03, 0.16, 0.56, PSI_CYAN, 8),
          ),
        ]
      : []),
  ]);
}

function buildBroodTyrant(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') {
    const t = frame / Math.max(1, total - 1);
    return node(matIdentity(), undefined, [
      node(matTRS(v3(0, 0.2, 0), v3(0, 0, 0), v3(1 + t, 0.3, 1 + t)), sphere(1.0, ACID, 8, 10)),
      node(matTRS(v3(0, 0.4 * (1 - t), 0)), box(1.2, 0.5, 1.4, CHITIN)),
    ]);
  }

  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const stride = anim === 'walk' ? Math.sin(phase) * 0.4 : 0;
  const slam =
    anim === 'attack' && frame === 1 ? 0.32 : anim === 'attack' && frame === 2 ? -0.22 : 0;

  const leg = (x: number, z: number, swing: number): SceneNode =>
    node(matTRS(v3(x, 0.5, z), v3(swing, 0, x > 0 ? -0.35 : 0.35)), undefined, [
      node(matTRS(v3(0, -0.26, 0)), cylinder(0.14, 0.1, 0.62, DARK_CHITIN, 8)),
    ]);

  return node(matTRS(v3(0, slam, 0)), undefined, [
    // Massive segmented carapace
    node(matTRS(v3(0, 0.62, 0.12), v3(0, 0, 0), v3(1.1, 0.78, 1.35)), sphere(0.74, CHITIN, 10, 12)),
    // Team-colored armored dorsal ridge plates
    node(matTRS(v3(0, 1.05, 0.05)), box(0.88, 0.26, 1.1, TEAM)),
    node(matTRS(v3(0, 0.85, 0.72)), sphere(0.42, ACID, 8, 10)),
    // Armored skull + massive twin ramming tusks facing -Z
    node(matTRS(v3(0, 0.68, -0.82)), sphere(0.42, DARK_CHITIN, 8, 10)),
    node(
      matTRS(v3(-0.48, 0.56, -1.16), v3(Math.PI / 2 - 0.15, 0.25, 0)),
      cylinder(0.05, 0.16, 0.82, HORN, 8),
    ),
    node(
      matTRS(v3(0.48, 0.56, -1.16), v3(Math.PI / 2 - 0.15, -0.25, 0)),
      cylinder(0.05, 0.16, 0.82, HORN, 8),
    ),
    leg(-0.78, -0.42, stride),
    leg(0.78, -0.42, -stride),
    leg(-0.82, 0.45, -stride),
    leg(0.82, 0.45, stride),
  ]);
}

const ENEMY_ANIMS = [
  { name: 'idle', frames: 1, fps: 1, loop: true },
  { name: 'walk', frames: 8, fps: 14, loop: true },
  { name: 'attack', frames: 4, fps: 12, loop: true },
  { name: 'death', frames: 6, fps: 12, loop: false, singleDirection: true },
] as const;

export const BLADE_MODEL: SpriteModelSpec = {
  id: 'blade',
  size: 128,
  tiles: 1.15,
  pixelsPerUnit: 50,
  pivotYFrac: 0.66,
  directions: 17,
  hasTeamColor: true,
  animations: ENEMY_ANIMS,
  build: buildBlade,
};

export const PRISM_MODEL: SpriteModelSpec = {
  id: 'prism',
  size: 128,
  tiles: 1.3,
  pixelsPerUnit: 48,
  pivotYFrac: 0.68,
  directions: 17,
  hasTeamColor: true,
  animations: ENEMY_ANIMS,
  build: buildPrism,
};

export const BROOD_TYRANT_MODEL: SpriteModelSpec = {
  id: 'brood_tyrant',
  size: 192,
  tiles: 2.8,
  pixelsPerUnit: 44,
  pivotYFrac: 0.64,
  directions: 17,
  hasTeamColor: true,
  animations: ENEMY_ANIMS,
  build: buildBroodTyrant,
};
