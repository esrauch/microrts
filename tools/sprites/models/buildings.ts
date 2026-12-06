/**
 * Static buildings (1 direction, 192x192) and the 17-direction Tower Turret
 * overlay (128x128).
 */
import { matIdentity, matTRS, v3 } from '../math';
import { type SceneNode, box, cylinder, mat, node, sphere, teamMat } from '../mesh';
import type { SpriteModelSpec } from './types';

const CONCRETE = mat(0x6e757d, { shininess: 18, specular: 0.25 });
const STEEL = mat(0x88939e, { shininess: 36, specular: 0.45 });
const DARK = mat(0x363b42, { shininess: 22, specular: 0.3 });
const SCAFFOLD = mat(0xb89444, { shininess: 20, specular: 0.3 });
const GLOW_CYAN = mat(0x52e0ff, { emissive: 0.85, shininess: 60, specular: 0.8 });
const GLOW_AMBER = mat(0xffb84d, { emissive: 0.85, shininess: 50, specular: 0.7 });
const TEAM = teamMat({ shininess: 30, specular: 0.45 });
const FIRE = mat(0xff6b26, { emissive: 0.95, castShadow: false });
const FLASH = mat(0xffe066, { emissive: 1.0, castShadow: false });

function buildExplosion(frame: number, total: number, scale: number): SceneNode {
  const t = frame / Math.max(1, total - 1);
  const r = scale * (0.35 + t * 0.7) * (1 - t * 0.55);
  return node(matIdentity(), undefined, [
    node(matTRS(v3(0, 0.12, 0)), box(scale * 1.1, 0.2, scale * 1.1, DARK)),
    node(matTRS(v3(0, 0.55, 0)), sphere(r, FIRE, 8, 10)),
    node(matTRS(v3(0.25 * scale * t, 0.8, -0.2 * scale * t)), sphere(r * 0.65, FLASH, 6, 8)),
  ]);
}

function buildScaffold(stage: number, footprint: number): SceneNode {
  const h = 0.25 + stage * 0.32;
  const f = footprint * 0.45;
  return node(matIdentity(), undefined, [
    node(matTRS(v3(0, 0.08, 0)), box(footprint, 0.16, footprint, DARK)),
    node(matTRS(v3(-f, h / 2, -f)), box(0.12, h, 0.12, SCAFFOLD)),
    node(matTRS(v3(f, h / 2, -f)), box(0.12, h, 0.12, SCAFFOLD)),
    node(matTRS(v3(-f, h / 2, f)), box(0.12, h, 0.12, SCAFFOLD)),
    node(matTRS(v3(f, h / 2, f)), box(0.12, h, 0.12, SCAFFOLD)),
    ...(stage >= 1
      ? [
          node(
            matTRS(v3(0, h * 0.45, 0)),
            box(footprint * 0.78, h * 0.7, footprint * 0.78, CONCRETE),
          ),
        ]
      : []),
    ...(stage >= 2
      ? [node(matTRS(v3(0, h * 0.88, 0)), box(footprint * 0.65, 0.14, footprint * 0.65, TEAM))]
      : []),
  ]);
}

function buildHQ(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') return buildExplosion(frame, total, 1.35);
  if (anim === 'build') return buildScaffold(frame, 1.9);

  const spin = (frame / Math.max(1, total)) * Math.PI * 2;
  const active = anim === 'active';

  return node(matIdentity(), undefined, [
    // Heavy octagonal base platform
    node(matTRS(v3(0, 0.18, 0)), cylinder(1.15, 1.25, 0.36, DARK, 8)),
    // Main command bunker
    node(matTRS(v3(0, 0.56, 0)), box(1.5, 0.56, 1.4, CONCRETE)),
    // Corner buttresses with team armor
    node(matTRS(v3(-0.72, 0.5, -0.66)), box(0.38, 0.62, 0.38, TEAM)),
    node(matTRS(v3(0.72, 0.5, -0.66)), box(0.38, 0.62, 0.38, TEAM)),
    node(matTRS(v3(-0.72, 0.5, 0.66)), box(0.38, 0.62, 0.38, TEAM)),
    node(matTRS(v3(0.72, 0.5, 0.66)), box(0.38, 0.62, 0.38, TEAM)),
    // Upper command deck + central core dome
    node(matTRS(v3(0, 0.94, 0)), cylinder(0.55, 0.68, 0.3, STEEL, 8)),
    node(matTRS(v3(0, 1.12, 0)), sphere(0.34, active ? GLOW_CYAN : GLOW_AMBER, 8, 10)),
    // Rotating radar dish
    node(matTRS(v3(0.45, 1.15, -0.35), v3(0, spin, 0)), undefined, [
      node(matTRS(v3(0, 0.1, 0)), cylinder(0.05, 0.06, 0.24, DARK, 6)),
      node(matTRS(v3(0, 0.24, -0.06), v3(0.5, 0, 0)), box(0.36, 0.22, 0.06, STEEL)),
    ]),
  ]);
}

function buildBarracks(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') return buildExplosion(frame, total, 1.0);
  if (anim === 'build') return buildScaffold(frame, 1.45);
  const active = anim === 'active' && frame % 2 === 0;

  return node(matIdentity(), undefined, [
    node(matTRS(v3(0, 0.12, 0)), box(1.5, 0.24, 1.35, DARK)),
    node(matTRS(v3(0, 0.48, -0.08)), box(1.32, 0.56, 1.05, CONCRETE)),
    // Team roof stripes
    node(matTRS(v3(-0.36, 0.8, -0.08)), box(0.36, 0.12, 0.92, TEAM)),
    node(matTRS(v3(0.36, 0.8, -0.08)), box(0.36, 0.12, 0.92, TEAM)),
    // Front bay door & status beacon
    node(matTRS(v3(0, 0.38, 0.48)), box(0.66, 0.42, 0.16, active ? GLOW_AMBER : DARK)),
    node(matTRS(v3(0.5, 0.9, 0.32)), cylinder(0.06, 0.08, 0.22, active ? GLOW_CYAN : STEEL, 8)),
  ]);
}

function buildFactory(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') return buildExplosion(frame, total, 1.1);
  if (anim === 'build') return buildScaffold(frame, 1.55);
  const pulse = anim === 'active' && frame % 2 === 0;

  return node(matIdentity(), undefined, [
    node(matTRS(v3(0, 0.12, 0)), box(1.6, 0.24, 1.45, DARK)),
    node(matTRS(v3(-0.15, 0.52, 0)), box(1.15, 0.64, 1.2, STEEL)),
    // Smokestacks on the right
    node(matTRS(v3(0.58, 0.72, -0.35)), cylinder(0.11, 0.15, 0.95, DARK, 8)),
    node(matTRS(v3(0.58, 0.62, 0.18)), cylinder(0.11, 0.15, 0.78, DARK, 8)),
    // Team-colored gantry roof
    node(matTRS(v3(-0.15, 0.88, 0)), box(0.95, 0.14, 0.88, TEAM)),
    // Forge bay glow
    node(matTRS(v3(-0.15, 0.36, 0.62)), box(0.75, 0.4, 0.12, pulse ? GLOW_AMBER : DARK)),
  ]);
}

function buildTowerBase(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') return buildExplosion(frame, total, 0.85);
  if (anim === 'build') return buildScaffold(frame, 1.1);

  return node(matIdentity(), undefined, [
    node(matTRS(v3(0, 0.16, 0)), cylinder(0.62, 0.74, 0.32, DARK, 8)),
    node(matTRS(v3(0, 0.44, 0)), cylinder(0.42, 0.54, 0.36, CONCRETE, 8)),
    node(matTRS(v3(0, 0.66, 0)), cylinder(0.46, 0.46, 0.12, TEAM, 8)),
  ]);
}

function buildTowerTurret(anim: string, frame: number): SceneNode {
  const firing = anim === 'attack' && frame === 1;
  const recoil = firing ? 0.14 : 0;
  return node(matTRS(v3(0, 0.82, 0)), undefined, [
    node(matTRS(v3(0, 0, 0.04)), box(0.54, 0.34, 0.56, STEEL)),
    node(matTRS(v3(0, 0.2, 0.04)), box(0.38, 0.1, 0.42, TEAM)),
    // Twin barrels pointing North (-Z)
    node(
      matTRS(v3(-0.14, 0.02, -0.44 + recoil), v3(Math.PI / 2, 0, 0)),
      cylinder(0.055, 0.065, 0.56, DARK, 8),
    ),
    node(
      matTRS(v3(0.14, 0.02, -0.44 + recoil), v3(Math.PI / 2, 0, 0)),
      cylinder(0.055, 0.065, 0.56, DARK, 8),
    ),
    ...(firing
      ? [
          node(
            matTRS(v3(-0.14, 0.02, -0.82 + recoil), v3(Math.PI / 2, 0, 0)),
            cylinder(0.02, 0.16, 0.36, FLASH, 8),
          ),
          node(
            matTRS(v3(0.14, 0.02, -0.82 + recoil), v3(Math.PI / 2, 0, 0)),
            cylinder(0.02, 0.16, 0.36, FLASH, 8),
          ),
        ]
      : []),
  ]);
}

function buildExtractor(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') return buildExplosion(frame, total, 0.95);
  if (anim === 'build') return buildScaffold(frame, 1.3);
  const pump = anim === 'active' ? Math.sin((frame / Math.max(1, total)) * Math.PI * 2) * 0.16 : 0;

  return node(matIdentity(), undefined, [
    node(matTRS(v3(0, 0.14, 0)), cylinder(0.68, 0.78, 0.28, DARK, 8)),
    // Glowing cyan Core chamber
    node(matTRS(v3(0, 0.5, 0)), cylinder(0.34, 0.38, 0.58, GLOW_CYAN, 10)),
    // Three structural struts
    node(matTRS(v3(0, 0.58, -0.52)), box(0.18, 0.85, 0.18, STEEL)),
    node(matTRS(v3(-0.46, 0.58, 0.32)), box(0.18, 0.85, 0.18, STEEL)),
    node(matTRS(v3(0.46, 0.58, 0.32)), box(0.18, 0.85, 0.18, STEEL)),
    // Pumping team-colored cap
    node(matTRS(v3(0, 0.92 + pump, 0)), cylinder(0.46, 0.52, 0.22, TEAM, 8)),
  ]);
}

const BUILDING_ANIMS = [
  { name: 'build', frames: 3, fps: 1, loop: false },
  { name: 'idle', frames: 2, fps: 4, loop: true },
  { name: 'active', frames: 4, fps: 8, loop: true },
  { name: 'death', frames: 5, fps: 12, loop: false },
] as const;

export const HQ_MODEL: SpriteModelSpec = {
  id: 'hq',
  size: 192,
  tiles: 1.95,
  pixelsPerUnit: 56,
  pivotYFrac: 0.62,
  directions: 1,
  hasTeamColor: true,
  animations: BUILDING_ANIMS,
  build: buildHQ,
};

export const BARRACKS_MODEL: SpriteModelSpec = {
  id: 'barracks',
  size: 192,
  tiles: 1.45,
  pixelsPerUnit: 64,
  pivotYFrac: 0.62,
  directions: 1,
  hasTeamColor: true,
  animations: BUILDING_ANIMS,
  build: buildBarracks,
};

export const FACTORY_MODEL: SpriteModelSpec = {
  id: 'factory',
  size: 192,
  tiles: 1.45,
  pixelsPerUnit: 62,
  pivotYFrac: 0.62,
  directions: 1,
  hasTeamColor: true,
  animations: BUILDING_ANIMS,
  build: buildFactory,
};

export const TOWER_MODEL: SpriteModelSpec = {
  id: 'tower',
  size: 192,
  tiles: 1.45,
  pixelsPerUnit: 72,
  pivotYFrac: 0.64,
  directions: 1,
  hasTeamColor: true,
  animations: BUILDING_ANIMS,
  build: buildTowerBase,
};

export const TOWER_TURRET_MODEL: SpriteModelSpec = {
  id: 'tower_turret',
  size: 128,
  tiles: 1.05,
  pixelsPerUnit: 56,
  pivotYFrac: 0.66,
  directions: 17,
  hasTeamColor: true,
  animations: [
    { name: 'idle', frames: 1, fps: 1, loop: true },
    { name: 'attack', frames: 3, fps: 12, loop: true },
  ],
  build: (anim, frame) => buildTowerTurret(anim, frame),
};

export const EXTRACTOR_MODEL: SpriteModelSpec = {
  id: 'extractor',
  size: 192,
  tiles: 1.45,
  pixelsPerUnit: 68,
  pivotYFrac: 0.64,
  directions: 1,
  hasTeamColor: true,
  animations: BUILDING_ANIMS,
  build: buildExtractor,
};
