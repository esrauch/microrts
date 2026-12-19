/**
 * Expanded human combat & support roster (all facing North / -Z at dir 0):
 * Tank (artillery), Shotgun (armoured breacher), Gunship (air raider),
 * Medic (bio healer), Drone (mech/hull repair), Spotter (orbital recon).
 */
import { matIdentity, matTRS, v3 } from '../math';
import { type SceneNode, box, cylinder, mat, node, sphere, teamMat } from '../mesh';
import type { SpriteModelSpec } from './types';

const ARMOR = mat(0x7c8794, { shininess: 32, specular: 0.45 });
const WHITE = mat(0xe6ecf2, { shininess: 28, specular: 0.4 });
const DARK = mat(0x343a42, { shininess: 20, specular: 0.3 });
const GUN = mat(0x282c33, { shininess: 48, specular: 0.6 });
const VISOR = mat(0x64e5ff, { emissive: 0.75, shininess: 60, specular: 0.8 });
const HEAL = mat(0x52ffaa, { emissive: 0.95, castShadow: false });
const SPARK = mat(0x8ae6ff, { emissive: 1.0, castShadow: false });
const FLASH = mat(0xffe066, { emissive: 1.0, castShadow: false });
const FIRE = mat(0xff6b26, { emissive: 0.95, castShadow: false });
const TEAM = teamMat({ shininess: 32, specular: 0.45 });

function unitDeath(frame: number, total: number, scale: number): SceneNode {
  const t = frame / Math.max(1, total - 1);
  const r = scale * (0.28 + t * 0.6) * (1 - t * 0.65);
  return node(matIdentity(), undefined, [
    node(
      matTRS(v3(0, 0.2, 0), v3(0.35 * t, 0.4 * t, 0.25 * t)),
      box(scale * 0.65, 0.35, scale * 0.65, DARK),
    ),
    ...(t < 0.8 ? [node(matTRS(v3(0, 0.48, 0)), sphere(r, FIRE, 6, 8))] : []),
  ]);
}

function buildTank(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') return unitDeath(frame, total, 1.15);
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const rumble = anim === 'walk' ? Math.sin(phase) * 0.03 : 0;
  const firing = anim === 'attack' && (frame === 1 || frame === 2);
  const recoil = firing ? 0.18 : 0;

  return node(matTRS(v3(0, rumble, 0)), undefined, [
    // Heavy side treads
    node(matTRS(v3(-0.46, 0.22, 0)), box(0.26, 0.36, 1.12, DARK)),
    node(matTRS(v3(0.46, 0.22, 0)), box(0.26, 0.36, 1.12, DARK)),
    // Sloped main hull
    node(matTRS(v3(0, 0.38, 0.02)), box(0.76, 0.34, 0.96, ARMOR)),
    node(matTRS(v3(0, 0.44, -0.44)), box(0.56, 0.2, 0.2, TEAM)),
    // Heavy artillery turret
    node(matTRS(v3(0, 0.72, 0.06)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.64, 0.34, 0.68, ARMOR)),
      node(matTRS(v3(0, 0.2, 0.04)), box(0.48, 0.1, 0.48, TEAM)),
      node(
        matTRS(v3(0, 0.02, -0.62 + recoil), v3(Math.PI / 2, 0, 0)),
        cylinder(0.08, 0.1, 0.78, GUN, 10),
      ),
      ...(firing
        ? [
            node(
              matTRS(v3(0, 0.02, -1.1 + recoil), v3(Math.PI / 2, 0, 0)),
              cylinder(0.03, 0.24, 0.44, FLASH, 8),
            ),
          ]
        : []),
    ]),
  ]);
}

function buildShotgun(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') return unitDeath(frame, total, 0.85);
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const swing = anim === 'walk' ? Math.sin(phase) * 0.45 : 0;
  const bob = anim === 'walk' ? Math.abs(Math.sin(phase)) * 0.06 : 0;
  const firing = anim === 'attack' && frame === 1;

  return node(matIdentity(), undefined, [
    node(matTRS(v3(-0.2, 0.24, swing * 0.2)), box(0.22, 0.46, 0.24, DARK)),
    node(matTRS(v3(0.2, 0.24, -swing * 0.2)), box(0.22, 0.46, 0.24, DARK)),
    node(matTRS(v3(0, 0.72 + bob, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.68, 0.56, 0.46, ARMOR)),
      node(matTRS(v3(-0.42, 0.12, -0.1)), box(0.22, 0.56, 0.54, TEAM)), // Heavy breach shield
      node(matTRS(v3(0.42, 0.16, 0)), sphere(0.24, TEAM, 6, 8)),
      node(matTRS(v3(0, 0.44, 0)), sphere(0.23, DARK, 8, 10)),
      node(matTRS(v3(0, 0.44, -0.19)), box(0.24, 0.1, 0.12, VISOR)),
      // Wide-bore shotgun
      node(
        matTRS(v3(0.24, -0.02, -0.36), v3(Math.PI / 2, 0, 0)),
        cylinder(0.08, 0.1, 0.52, GUN, 8),
      ),
      ...(firing
        ? [
            node(
              matTRS(v3(0.24, -0.02, -0.72), v3(Math.PI / 2, 0, 0)),
              cylinder(0.04, 0.34, 0.42, FLASH, 8),
            ),
          ]
        : []),
    ]),
  ]);
}

function buildGunship(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') return unitDeath(frame, total, 1.0);
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const hover = 0.82 + Math.sin(phase) * 0.08;
  const firing = anim === 'attack' && (frame === 1 || frame === 2);

  return node(matTRS(v3(0, hover, 0)), undefined, [
    // Sleek fuselage pointing -Z
    node(matTRS(v3(0, 0, 0.05)), box(0.46, 0.32, 1.12, ARMOR)),
    node(matTRS(v3(0, 0.06, -0.44)), box(0.36, 0.2, 0.36, VISOR)),
    // Swept wings with team stripes & twin VTOL thrusters
    node(matTRS(v3(0, 0.04, 0.12)), box(1.38, 0.1, 0.46, TEAM)),
    node(matTRS(v3(-0.62, -0.02, 0.12)), cylinder(0.18, 0.2, 0.24, DARK, 8)),
    node(matTRS(v3(0.62, -0.02, 0.12)), cylinder(0.18, 0.2, 0.24, DARK, 8)),
    // Twin nose cannons
    node(
      matTRS(v3(-0.22, -0.12, -0.52), v3(Math.PI / 2, 0, 0)),
      cylinder(0.04, 0.05, 0.38, GUN, 6),
    ),
    node(matTRS(v3(0.22, -0.12, -0.52), v3(Math.PI / 2, 0, 0)), cylinder(0.04, 0.05, 0.38, GUN, 6)),
    ...(firing
      ? [
          node(
            matTRS(v3(-0.22, -0.12, -0.8), v3(Math.PI / 2, 0, 0)),
            cylinder(0.02, 0.12, 0.26, FLASH, 6),
          ),
          node(
            matTRS(v3(0.22, -0.12, -0.8), v3(Math.PI / 2, 0, 0)),
            cylinder(0.02, 0.12, 0.26, FLASH, 6),
          ),
        ]
      : []),
  ]);
}

function buildMedic(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') return unitDeath(frame, total, 0.75);
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const swing = anim === 'walk' ? Math.sin(phase) * 0.45 : 0;
  const healing = anim === 'attack' && (frame === 1 || frame === 2);

  return node(matIdentity(), undefined, [
    node(matTRS(v3(-0.16, 0.22, swing * 0.18)), cylinder(0.11, 0.12, 0.42, WHITE, 8)),
    node(matTRS(v3(0.16, 0.22, -swing * 0.18)), cylinder(0.11, 0.12, 0.42, WHITE, 8)),
    node(matTRS(v3(0, 0.68, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.5, 0.48, 0.34, WHITE)),
      node(matTRS(v3(-0.34, 0.14, 0)), sphere(0.18, TEAM, 6, 8)),
      node(matTRS(v3(0.34, 0.14, 0)), sphere(0.18, TEAM, 6, 8)),
      node(matTRS(v3(0, 0.4, 0)), sphere(0.2, WHITE, 8, 10)),
      node(matTRS(v3(0, 0.42, -0.16)), box(0.2, 0.09, 0.1, HEAL)),
      ...(healing ? [node(matTRS(v3(0, 0.08, -0.48)), sphere(0.2, HEAL, 6, 8))] : []),
    ]),
  ]);
}

function buildDrone(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') return unitDeath(frame, total, 0.7);
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const hover = 0.56 + Math.sin(phase) * 0.08;
  const repairing = anim === 'attack' && (frame === 1 || frame === 3);

  return node(matTRS(v3(0, hover, 0)), undefined, [
    node(matTRS(v3(0, 0, 0)), sphere(0.32, ARMOR, 8, 10)),
    node(matTRS(v3(0, 0.14, 0)), cylinder(0.28, 0.32, 0.12, TEAM, 10)),
    node(matTRS(v3(0, 0, -0.28)), sphere(0.12, VISOR, 6, 8)),
    node(
      matTRS(v3(0.22, -0.14, -0.26), v3(Math.PI / 2, 0, 0)),
      cylinder(0.04, 0.06, 0.28, DARK, 6),
    ),
    ...(repairing ? [node(matTRS(v3(0.22, -0.14, -0.48)), sphere(0.14, SPARK, 6, 8))] : []),
  ]);
}

function buildSpotter(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') return unitDeath(frame, total, 0.75);
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const swing = anim === 'walk' ? Math.sin(phase) * 0.48 : 0;
  const spotting = anim === 'attack' && frame === 1;

  return node(matIdentity(), undefined, [
    node(matTRS(v3(-0.16, 0.22, swing * 0.18)), cylinder(0.1, 0.12, 0.42, DARK, 8)),
    node(matTRS(v3(0.16, 0.22, -swing * 0.18)), cylinder(0.1, 0.12, 0.42, DARK, 8)),
    node(matTRS(v3(0, 0.68, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.46, 0.48, 0.32, ARMOR)),
      node(matTRS(v3(-0.3, 0.14, 0)), sphere(0.16, TEAM, 6, 8)),
      node(matTRS(v3(0.3, 0.14, 0)), sphere(0.16, TEAM, 6, 8)),
      // Shoulder radar dish
      node(matTRS(v3(-0.22, 0.34, 0.22), v3(0.4, 0, 0)), cylinder(0.2, 0.04, 0.14, TEAM, 8)),
      node(matTRS(v3(0, 0.4, 0)), sphere(0.2, DARK, 8, 10)),
      node(matTRS(v3(0, 0.42, -0.16)), box(0.2, 0.09, 0.1, VISOR)),
      ...(spotting
        ? [
            node(
              matTRS(v3(0.2, 0.04, -0.52), v3(Math.PI / 2, 0, 0)),
              cylinder(0.02, 0.06, 0.5, SPARK, 6),
            ),
          ]
        : []),
    ]),
  ]);
}

const UNIT_ANIMS = [
  { name: 'idle', frames: 1, fps: 1, loop: true },
  { name: 'walk', frames: 8, fps: 14, loop: true },
  { name: 'attack', frames: 4, fps: 12, loop: true },
  { name: 'death', frames: 6, fps: 12, loop: false, singleDirection: true },
] as const;

export const TANK_MODEL: SpriteModelSpec = {
  id: 'tank',
  size: 128,
  tiles: 1.48,
  pixelsPerUnit: 44,
  pivotYFrac: 0.66,
  directions: 17,
  hasTeamColor: true,
  animations: UNIT_ANIMS,
  build: buildTank,
};

export const SHOTGUN_MODEL: SpriteModelSpec = {
  id: 'shotgun',
  size: 128,
  tiles: 1.18,
  pixelsPerUnit: 50,
  pivotYFrac: 0.66,
  directions: 17,
  hasTeamColor: true,
  animations: UNIT_ANIMS,
  build: buildShotgun,
};

export const GUNSHIP_MODEL: SpriteModelSpec = {
  id: 'gunship',
  size: 128,
  tiles: 1.45,
  pixelsPerUnit: 46,
  pivotYFrac: 0.68,
  directions: 17,
  hasTeamColor: true,
  animations: UNIT_ANIMS,
  build: buildGunship,
};

export const MEDIC_MODEL: SpriteModelSpec = {
  id: 'medic',
  size: 128,
  tiles: 1.08,
  pixelsPerUnit: 52,
  pivotYFrac: 0.66,
  directions: 17,
  hasTeamColor: true,
  animations: UNIT_ANIMS,
  build: buildMedic,
};

export const DRONE_MODEL: SpriteModelSpec = {
  id: 'drone',
  size: 128,
  tiles: 0.96,
  pixelsPerUnit: 56,
  pivotYFrac: 0.68,
  directions: 17,
  hasTeamColor: true,
  animations: UNIT_ANIMS,
  build: buildDrone,
};

export const SPOTTER_MODEL: SpriteModelSpec = {
  id: 'spotter',
  size: 128,
  tiles: 1.08,
  pixelsPerUnit: 52,
  pivotYFrac: 0.66,
  directions: 17,
  hasTeamColor: true,
  animations: UNIT_ANIMS,
  build: buildSpotter,
};
