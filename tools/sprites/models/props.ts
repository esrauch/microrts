/**
 * Props and VFX sprites: Ore crystal cluster, Core vent, Rally Flag, and
 * Orbital Strike beam/blast.
 */
import { matIdentity, matTRS, v3 } from '../math';
import { type SceneNode, box, cylinder, mat, node, sphere, teamMat } from '../mesh';
import type { SpriteModelSpec } from './types';

const ORE_BLUE = mat(0x52c8ff, { emissive: 0.35, shininess: 64, specular: 0.85 });
const ORE_DARK = mat(0x286899, { shininess: 48, specular: 0.7 });
const CORE_VENT = mat(0x3a3e44, { shininess: 18, specular: 0.25 });
const CORE_GLOW = mat(0x4effa6, { emissive: 0.85, shininess: 60, specular: 0.8 });
const POLE = mat(0xc2cad4, { shininess: 40, specular: 0.55 });
const TEAM = teamMat({ shininess: 26, specular: 0.35 });
const BEAM = mat(0x8ae6ff, { emissive: 1.0, castShadow: false });
const BLAST = mat(0xffffff, { emissive: 1.0, castShadow: false });

export const ORE_MODEL: SpriteModelSpec = {
  id: 'ore',
  size: 128,
  tiles: 1.15,
  pixelsPerUnit: 64,
  pivotYFrac: 0.66,
  directions: 1,
  hasTeamColor: false,
  animations: [{ name: 'idle', frames: 1, fps: 1, loop: true }],
  build: () =>
    node(matIdentity(), undefined, [
      node(
        matTRS(v3(-0.22, 0.32, 0.08), v3(0.15, 0.3, 0.25)),
        cylinder(0.03, 0.18, 0.72, ORE_BLUE, 6),
      ),
      node(
        matTRS(v3(0.18, 0.42, -0.08), v3(-0.1, 0.8, -0.2)),
        cylinder(0.03, 0.22, 0.9, ORE_BLUE, 6),
      ),
      node(
        matTRS(v3(0.02, 0.25, 0.22), v3(0.25, 0.1, -0.1)),
        cylinder(0.02, 0.16, 0.56, ORE_DARK, 6),
      ),
      node(
        matTRS(v3(-0.34, 0.2, -0.18), v3(-0.2, 0.5, 0.3)),
        cylinder(0.02, 0.14, 0.48, ORE_DARK, 6),
      ),
    ]),
};

export const CORE_MODEL: SpriteModelSpec = {
  id: 'core',
  size: 128,
  tiles: 1.15,
  pixelsPerUnit: 64,
  pivotYFrac: 0.64,
  directions: 1,
  hasTeamColor: false,
  animations: [{ name: 'idle', frames: 4, fps: 6, loop: true }],
  build: (_anim, frame, total) => {
    const pulse = 0.85 + Math.sin((frame / Math.max(1, total)) * Math.PI * 2) * 0.15;
    return node(matIdentity(), undefined, [
      node(matTRS(v3(0, 0.14, 0)), cylinder(0.48, 0.68, 0.28, CORE_VENT, 8)),
      node(
        matTRS(v3(0, 0.28, 0), v3(0, 0, 0), v3(pulse, 1, pulse)),
        cylinder(0.32, 0.36, 0.18, CORE_GLOW, 10),
      ),
      node(
        matTRS(v3(0, 0.52, 0), v3(0, 0, 0), v3(pulse, pulse, pulse)),
        sphere(0.16, CORE_GLOW, 6, 8),
      ),
    ]);
  },
};

export const FLAG_MODEL: SpriteModelSpec = {
  id: 'flag',
  size: 128,
  tiles: 1.05,
  pixelsPerUnit: 62,
  pivotYFrac: 0.76,
  directions: 1,
  hasTeamColor: true,
  animations: [{ name: 'idle', frames: 4, fps: 8, loop: true }],
  build: (_anim, frame, total) => {
    const wave = Math.sin((frame / Math.max(1, total)) * Math.PI * 2) * 0.12;
    return node(matIdentity(), undefined, [
      node(matTRS(v3(0, 0.05, 0)), cylinder(0.28, 0.32, 0.1, TEAM, 12)),
      node(matTRS(v3(0, 0.68, 0)), cylinder(0.035, 0.04, 1.32, POLE, 8)),
      node(matTRS(v3(0.32, 1.12, 0), v3(0, wave, 0)), box(0.62, 0.36, 0.06, TEAM)),
    ]);
  },
};

export const STRIKE_MODEL: SpriteModelSpec = {
  id: 'strike',
  size: 128,
  tiles: 3.57,
  pixelsPerUnit: 48,
  pivotYFrac: 0.68,
  directions: 1,
  hasTeamColor: false,
  animations: [{ name: 'burst', frames: 8, fps: 14, loop: false }],
  build: (_anim, frame, total) => {
    const t = frame / Math.max(1, total - 1);
    const beamRadius = t < 0.5 ? 0.1 + t * 0.55 : Math.max(0.04, (1 - t) * 0.7);
    const blastRadius = 0.25 + t * 1.05;
    const children: SceneNode[] = [];
    if (t < 0.85) {
      children.push(
        node(matTRS(v3(0, 1.1, 0)), cylinder(beamRadius, beamRadius * 1.25, 2.2, BEAM, 12)),
      );
    }
    if (t >= 0.15) {
      const h = Math.max(0.06, 0.35 * (1 - t));
      children.push(
        node(matTRS(v3(0, h / 2, 0)), cylinder(blastRadius, blastRadius, h, BEAM, 16)),
        node(matTRS(v3(0, 0.25, 0)), sphere(blastRadius * 0.45 * (1 - t * 0.6), BLAST, 8, 10)),
      );
    }
    return node(matIdentity(), undefined, children);
  },
};
