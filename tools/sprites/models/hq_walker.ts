/**
 * Colossal HQ Walker (mobile base platform) and its 4 mountable 17-direction
 * Weapon Pad turrets (Autocannon, Siege Mortar, Rail Lance, Flak Battery).
 */
import { matIdentity, matTRS, v3 } from '../math';
import { type SceneNode, box, cylinder, mat, node, sphere, teamMat } from '../mesh';
import type { SpriteModelSpec } from './types';

const HULL = mat(0x6e7884, { shininess: 28, specular: 0.45 });
const STEEL = mat(0x8c97a3, { shininess: 38, specular: 0.55 });
const DARK = mat(0x2f343c, { shininess: 20, specular: 0.3 });
const GUN = mat(0x262a30, { shininess: 48, specular: 0.6 });
const CORE = mat(0x52e0ff, { emissive: 0.85, shininess: 64, specular: 0.8 });
const BRIDGE = mat(0xffc952, { emissive: 0.65, shininess: 50, specular: 0.7 });
const TEAM = teamMat({ shininess: 32, specular: 0.45 });
const FLASH = mat(0xffe066, { emissive: 1.0, castShadow: false });
const RAIL_GLOW = mat(0x7be8ff, { emissive: 1.0, castShadow: false });
const FIRE = mat(0xff6b26, { emissive: 0.95, castShadow: false });

function buildHqWalker(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') {
    const t = frame / Math.max(1, total - 1);
    const r = (0.65 + t * 1.15) * (1 - t * 0.5);
    return node(matIdentity(), undefined, [
      node(matTRS(v3(0, 0.25, 0), v3(0.2 * t, 0.1 * t, 0.3 * t)), box(2.1, 0.5, 2.0, DARK)),
      node(matTRS(v3(0, 0.85, 0)), sphere(r, FIRE, 8, 10)),
      node(matTRS(v3(-0.5 * t, 1.1, 0.4 * t)), sphere(r * 0.65, FLASH, 6, 8)),
      node(matTRS(v3(0.55 * t, 0.95, -0.35 * t)), sphere(r * 0.55, CORE, 6, 8)),
    ]);
  }

  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const isWalk = anim === 'walk';
  const stepA = isWalk ? Math.sin(phase) * 0.34 : 0;
  const stepB = isWalk ? -Math.sin(phase) * 0.34 : 0;
  const bob = isWalk ? Math.abs(Math.sin(phase)) * 0.08 : frame % 2 === 1 ? 0.02 : 0;

  const leg = (x: number, z: number, swing: number): SceneNode =>
    node(matTRS(v3(x, 0.62, z), v3(swing, 0, 0)), undefined, [
      node(
        matTRS(v3(x > 0 ? 0.16 : -0.16, -0.18, 0), v3(0, 0, x > 0 ? -0.32 : 0.32)),
        box(0.28, 0.55, 0.34, DARK),
      ),
      node(matTRS(v3(x > 0 ? 0.3 : -0.3, -0.48, 0)), box(0.38, 0.26, 0.48, HULL)),
    ]);

  return node(matIdentity(), undefined, [
    // Four heavy walker legs
    leg(-0.98, -0.78, stepA),
    leg(0.98, -0.78, stepB),
    leg(-0.98, 0.78, stepB),
    leg(0.98, 0.78, stepA),
    // Main armored fortress hull
    node(matTRS(v3(0, 0.78 + bob, 0)), undefined, [
      // Lower chassis slab
      node(matTRS(v3(0, -0.1, 0)), box(2.0, 0.42, 2.05, DARK)),
      // Main superstructure
      node(matTRS(v3(0, 0.28, 0.06)), box(1.78, 0.48, 1.72, HULL)),
      // Team-colored front prow & side trim
      node(matTRS(v3(0, 0.32, -0.86)), box(1.36, 0.32, 0.26, TEAM)),
      node(matTRS(v3(-0.94, 0.34, 0.1)), box(0.22, 0.34, 1.25, TEAM)),
      node(matTRS(v3(0.94, 0.34, 0.1)), box(0.22, 0.34, 1.25, TEAM)),
      // Left & right Weapon Pad mount decks
      node(matTRS(v3(-0.62, 0.58, -0.15)), cylinder(0.34, 0.38, 0.14, STEEL, 8)),
      node(matTRS(v3(0.62, 0.58, -0.15)), cylinder(0.34, 0.38, 0.14, STEEL, 8)),
      // Central command bridge & glowing reactor core
      node(matTRS(v3(0, 0.68, 0.38)), box(0.86, 0.34, 0.72, STEEL)),
      node(matTRS(v3(0, 0.72, 0.02)), box(0.64, 0.16, 0.14, BRIDGE)),
      node(matTRS(v3(0, 0.9, 0.42)), sphere(0.26, CORE, 8, 10)),
      // Rear exhaust stacks
      node(matTRS(v3(-0.55, 0.64, 0.84)), cylinder(0.12, 0.14, 0.38, DARK, 8)),
      node(matTRS(v3(0.55, 0.64, 0.84)), cylinder(0.12, 0.14, 0.38, DARK, 8)),
    ]),
  ]);
}

function buildWeaponTurret(
  kind: 'autocannon' | 'mortar' | 'rail_lance' | 'flak',
  anim: string,
  frame: number,
): SceneNode {
  const firing = anim === 'attack' && frame === 1;
  const recoil = firing ? 0.14 : 0;

  if (kind === 'autocannon') {
    return node(matTRS(v3(0, 0.45, 0)), undefined, [
      node(matTRS(v3(0, 0, 0.04)), box(0.5, 0.3, 0.52, STEEL)),
      node(matTRS(v3(0, 0.18, 0.04)), box(0.34, 0.09, 0.36, TEAM)),
      node(
        matTRS(v3(-0.13, 0.02, -0.4 + recoil), v3(Math.PI / 2, 0, 0)),
        cylinder(0.05, 0.06, 0.52, GUN, 8),
      ),
      node(
        matTRS(v3(0.13, 0.02, -0.4 + recoil), v3(Math.PI / 2, 0, 0)),
        cylinder(0.05, 0.06, 0.52, GUN, 8),
      ),
      ...(firing
        ? [
            node(
              matTRS(v3(-0.13, 0.02, -0.76 + recoil), v3(Math.PI / 2, 0, 0)),
              cylinder(0.02, 0.15, 0.34, FLASH, 8),
            ),
            node(
              matTRS(v3(0.13, 0.02, -0.76 + recoil), v3(Math.PI / 2, 0, 0)),
              cylinder(0.02, 0.15, 0.34, FLASH, 8),
            ),
          ]
        : []),
    ]);
  }

  if (kind === 'mortar') {
    return node(matTRS(v3(0, 0.45, 0)), undefined, [
      node(matTRS(v3(0, 0, 0.08)), box(0.62, 0.36, 0.62, HULL)),
      node(matTRS(v3(0, 0.22, 0.12)), box(0.46, 0.1, 0.44, TEAM)),
      node(
        matTRS(v3(0, 0.18, -0.3 + recoil), v3(Math.PI / 2 - 0.35, 0, 0)),
        cylinder(0.16, 0.19, 0.62, GUN, 10),
      ),
      ...(firing ? [node(matTRS(v3(0, 0.34, -0.68 + recoil)), sphere(0.24, FLASH, 6, 8))] : []),
    ]);
  }

  if (kind === 'rail_lance') {
    return node(matTRS(v3(0, 0.45, 0)), undefined, [
      node(matTRS(v3(0, 0, 0.08)), box(0.52, 0.3, 0.66, DARK)),
      node(matTRS(v3(0, 0.18, 0.1)), box(0.36, 0.1, 0.42, TEAM)),
      // Twin long parallel rails + glowing cyan accelerator core
      node(matTRS(v3(-0.11, 0.02, -0.54 + recoil)), box(0.08, 0.12, 0.88, STEEL)),
      node(matTRS(v3(0.11, 0.02, -0.54 + recoil)), box(0.08, 0.12, 0.88, STEEL)),
      node(matTRS(v3(0, 0.02, -0.48 + recoil)), box(0.08, 0.06, 0.72, RAIL_GLOW)),
      ...(firing
        ? [
            node(
              matTRS(v3(0, 0.02, -1.08 + recoil), v3(Math.PI / 2, 0, 0)),
              cylinder(0.03, 0.14, 0.48, RAIL_GLOW, 8),
            ),
          ]
        : []),
    ]);
  }

  // Flak Battery (quad AA barrels)
  return node(matTRS(v3(0, 0.45, 0)), undefined, [
    node(matTRS(v3(0, 0, 0.06)), cylinder(0.32, 0.38, 0.34, HULL, 8)),
    node(matTRS(v3(0, 0.2, 0.06)), cylinder(0.24, 0.24, 0.1, TEAM, 8)),
    node(
      matTRS(v3(-0.16, 0.1, -0.34 + recoil), v3(Math.PI / 2 - 0.18, 0, 0)),
      cylinder(0.04, 0.05, 0.46, GUN, 6),
    ),
    node(
      matTRS(v3(0.16, 0.1, -0.34 + recoil), v3(Math.PI / 2 - 0.18, 0, 0)),
      cylinder(0.04, 0.05, 0.46, GUN, 6),
    ),
    node(
      matTRS(v3(-0.16, -0.04, -0.36 + recoil), v3(Math.PI / 2 - 0.18, 0, 0)),
      cylinder(0.04, 0.05, 0.46, GUN, 6),
    ),
    node(
      matTRS(v3(0.16, -0.04, -0.36 + recoil), v3(Math.PI / 2 - 0.18, 0, 0)),
      cylinder(0.04, 0.05, 0.46, GUN, 6),
    ),
    ...(firing ? [node(matTRS(v3(0, 0.06, -0.68 + recoil)), sphere(0.22, FLASH, 6, 8))] : []),
  ]);
}

const TURRET_ANIMS = [
  { name: 'idle', frames: 1, fps: 1, loop: true },
  { name: 'attack', frames: 3, fps: 12, loop: true },
] as const;

export const HQ_WALKER_MODEL: SpriteModelSpec = {
  id: 'hq_walker',
  size: 192,
  tiles: 3.4,
  pixelsPerUnit: 52,
  pivotYFrac: 0.62,
  directions: 1,
  hasTeamColor: true,
  animations: [
    { name: 'idle', frames: 2, fps: 3, loop: true },
    { name: 'walk', frames: 6, fps: 8, loop: true },
    { name: 'death', frames: 6, fps: 10, loop: false },
  ],
  build: buildHqWalker,
};

export const WPN_AUTOCANNON_MODEL: SpriteModelSpec = {
  id: 'wpn_autocannon',
  size: 128,
  tiles: 1.15,
  pixelsPerUnit: 56,
  pivotYFrac: 0.64,
  directions: 17,
  hasTeamColor: true,
  animations: TURRET_ANIMS,
  build: (anim, frame) => buildWeaponTurret('autocannon', anim, frame),
};

export const WPN_MORTAR_MODEL: SpriteModelSpec = {
  id: 'wpn_mortar',
  size: 128,
  tiles: 1.2,
  pixelsPerUnit: 52,
  pivotYFrac: 0.64,
  directions: 17,
  hasTeamColor: true,
  animations: TURRET_ANIMS,
  build: (anim, frame) => buildWeaponTurret('mortar', anim, frame),
};

export const WPN_RAIL_LANCE_MODEL: SpriteModelSpec = {
  id: 'wpn_rail_lance',
  size: 128,
  tiles: 1.25,
  pixelsPerUnit: 48,
  pivotYFrac: 0.64,
  directions: 17,
  hasTeamColor: true,
  animations: TURRET_ANIMS,
  build: (anim, frame) => buildWeaponTurret('rail_lance', anim, frame),
};

export const WPN_FLAK_MODEL: SpriteModelSpec = {
  id: 'wpn_flak',
  size: 128,
  tiles: 1.15,
  pixelsPerUnit: 56,
  pivotYFrac: 0.64,
  directions: 17,
  hasTeamColor: true,
  animations: TURRET_ANIMS,
  build: (anim, frame) => buildWeaponTurret('flak', anim, frame),
};
