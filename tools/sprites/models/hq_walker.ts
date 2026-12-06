/**
 * Colossal HQ Walker (~half screen width armored hexapod carrier), its 4
 * mountable 17-direction Weapon Pad turrets, and its inline General Pad deck bays.
 */
import { matIdentity, matTRS, v3 } from '../math';
import { type SceneNode, box, cylinder, mat, node, sphere, teamMat } from '../mesh';
import type { SpriteModelSpec } from './types';

const HULL = mat(0x6e7884, { shininess: 28, specular: 0.45 });
const STEEL = mat(0x8c97a3, { shininess: 38, specular: 0.55 });
const DECK = mat(0x4b5461, { shininess: 24, specular: 0.35 });
const DARK = mat(0x282d35, { shininess: 20, specular: 0.3 });
const GUN = mat(0x22262c, { shininess: 48, specular: 0.6 });
const CORE = mat(0x52e0ff, { emissive: 0.85, shininess: 64, specular: 0.8 });
const BRIDGE = mat(0xffc952, { emissive: 0.72, shininess: 50, specular: 0.7 });
const REPAIR_GLOW = mat(0x56ff9a, { emissive: 0.85, shininess: 50, specular: 0.6 });
const STRIKE_GLOW = mat(0xff9436, { emissive: 0.9, shininess: 55, specular: 0.6 });
const TEAM = teamMat({ shininess: 32, specular: 0.45 });
const FLASH = mat(0xffe066, { emissive: 1.0, castShadow: false });
const RAIL_GLOW = mat(0x7be8ff, { emissive: 1.0, castShadow: false });
const FIRE = mat(0xff6b26, { emissive: 0.95, castShadow: false });

function buildHqWalker(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') {
    const t = frame / Math.max(1, total - 1);
    const r = (1.05 + t * 1.65) * (1 - t * 0.45);
    return node(matIdentity(), undefined, [
      node(matTRS(v3(0, 0.28, 0), v3(0.12 * t, 0.06 * t, 0.18 * t)), box(4.4, 0.55, 2.6, DARK)),
      node(matTRS(v3(0, 0.9, 0)), sphere(r, FIRE, 8, 10)),
      node(matTRS(v3(-1.3 * t, 1.1, 0.4 * t)), sphere(r * 0.65, FLASH, 6, 8)),
      node(matTRS(v3(1.25 * t, 1.0, -0.35 * t)), sphere(r * 0.58, CORE, 6, 8)),
    ]);
  }

  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const isWalk = anim === 'walk';
  const tripodA = isWalk ? Math.sin(phase) : 0;
  const tripodB = isWalk ? -Math.sin(phase) : 0;
  const bob = isWalk ? Math.abs(Math.sin(phase)) * 0.09 : Math.sin(phase) * 0.025;
  const ventPulse = 0.24 + (isWalk ? 0.08 * Math.abs(Math.sin(phase)) : 0.04 * (frame % 2));

  // Heavy articulated hexapod piston leg (massive outer flanks)
  const leg = (side: -1 | 1, z: number, cycle: number): SceneNode => {
    const strideZ = cycle * 0.24;
    const liftY = Math.max(0, cycle) * 0.2;
    const hipX = side * 2.55;
    return node(matTRS(v3(hipX, 0.62 + liftY * 0.35, z + strideZ * 0.45)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.36, 0.34, 0.4, DARK)),
      node(matTRS(v3(side * 0.28, -0.14, 0), v3(0, 0, side * -0.42)), box(0.4, 0.5, 0.32, HULL)),
      node(
        matTRS(v3(side * 0.48, -0.36 + liftY * 0.4, strideZ * 0.4)),
        box(0.24, 0.42, 0.28, STEEL),
      ),
      node(
        matTRS(v3(side * 0.54, -0.54 + liftY * 0.5, strideZ * 0.55)),
        box(0.44, 0.18, 0.52, DARK),
      ),
      node(
        matTRS(v3(side * 0.54, -0.46 + liftY * 0.5, strideZ * 0.55)),
        box(0.3, 0.08, 0.34, TEAM),
      ),
    ]);
  };

  // High-contrast recessed Weapon Pad octagonal hardpoint on forward shoulders
  const weaponSocket = (x: number, z: number): SceneNode =>
    node(matTRS(v3(x, 0.64, z)), undefined, [
      node(matTRS(v3(0, 0, 0)), cylinder(0.68, 0.74, 0.16, DARK, 8)),
      node(matTRS(v3(0, 0.09, 0)), cylinder(0.58, 0.62, 0.08, BRIDGE, 8)),
      node(matTRS(v3(0, 0.14, 0)), cylinder(0.46, 0.48, 0.06, DECK, 8)),
    ]);

  // Large recessed General Pad bay frame across the lower deck (hosts overlaid UI buttons)
  const generalBayFrame = (x: number, z: number): SceneNode =>
    node(matTRS(v3(x, 0.58, z)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(1.06, 0.14, 0.94, DARK)),
      node(matTRS(v3(0, 0.07, 0)), box(0.92, 0.06, 0.8, STEEL)),
      node(matTRS(v3(0, 0.11, 0)), box(0.8, 0.04, 0.68, DECK)),
    ]);

  return node(matIdentity(), undefined, [
    // Six massive hexapod legs
    leg(-1, -0.98, tripodA),
    leg(1, -0.98, tripodB),
    leg(-1, 0.06, tripodB),
    leg(1, 0.06, tripodA),
    leg(-1, 1.08, tripodA),
    leg(1, 1.08, tripodB),

    // Colossal full-deck dreadnought carrier chassis (~85% portrait screen width)
    node(matTRS(v3(0, 0.66 + bob, 0)), undefined, [
      // Heavy underbelly keel
      node(matTRS(v3(0, -0.14, 0.05)), box(5.0, 0.44, 2.95, DARK)),
      // Primary armored carrier deck
      node(matTRS(v3(0, 0.28, 0.04)), box(4.8, 0.48, 2.75, HULL)),
      // Wide recessed center command deck
      node(matTRS(v3(0, 0.53, 0.22)), box(4.48, 0.08, 1.48, DECK)),

      // Forward reinforced armored prow & team stripe
      node(matTRS(v3(0, 0.34, -1.36)), box(4.0, 0.38, 0.36, STEEL)),
      node(matTRS(v3(0, 0.44, -1.46)), box(3.1, 0.22, 0.18, TEAM)),
      // Left & right armored side sponsons with team hull trim
      node(matTRS(v3(-2.44, 0.34, 0.05)), box(0.28, 0.36, 2.35, TEAM)),
      node(matTRS(v3(2.44, 0.34, 0.05)), box(0.28, 0.36, 2.35, TEAM)),

      // Forward central command bridge & glowing viewport
      node(matTRS(v3(0, 0.72, -0.84)), box(1.26, 0.38, 0.76, STEEL)),
      node(matTRS(v3(0, 0.78, -1.2)), box(0.96, 0.16, 0.12, BRIDGE)),
      node(matTRS(v3(0, 0.95, -0.8)), box(0.7, 0.14, 0.46, TEAM)),
      // Glowing reactor core dome behind bridge
      node(matTRS(v3(0, 0.88, -0.28)), sphere(0.28, CORE, 8, 10)),

      // 2 Forward Shoulder Weapon Pad hardpoints (amber-rimmed octagonal mounts)
      weaponSocket(-1.82, -0.78),
      weaponSocket(1.82, -0.78),

      // 4 Large Inline General Pad deck bays across the mid/lower deck
      generalBayFrame(-1.74, 0.5),
      generalBayFrame(-0.58, 0.5),
      generalBayFrame(0.58, 0.5),
      generalBayFrame(1.74, 0.5),

      // Aft reactor housing & twin glowing exhaust vents
      node(matTRS(v3(0, 0.58, 1.24)), box(3.5, 0.28, 0.42, DARK)),
      node(matTRS(v3(-1.25, 0.72, 1.28)), cylinder(0.18, 0.22, 0.36, STEEL, 8)),
      node(matTRS(v3(1.25, 0.72, 1.28)), cylinder(0.18, 0.22, 0.36, STEEL, 8)),
      node(matTRS(v3(-1.25, 0.88, 1.28)), sphere(ventPulse, CORE, 6, 8)),
      node(matTRS(v3(1.25, 0.88, 1.28)), sphere(ventPulse, CORE, 6, 8)),
    ]),
  ]);
}

function buildWeaponTurret(
  kind: 'autocannon' | 'mortar' | 'rail_lance' | 'flak',
  anim: string,
  frame: number,
): SceneNode {
  const firing = anim === 'attack' && frame === 1;
  const recoil = firing ? 0.16 : 0;

  if (kind === 'autocannon') {
    return node(matTRS(v3(0, 0.48, 0)), undefined, [
      node(matTRS(v3(0, 0, 0.04)), box(0.62, 0.36, 0.64, STEEL)),
      node(matTRS(v3(0, 0.22, 0.04)), box(0.44, 0.11, 0.44, TEAM)),
      node(
        matTRS(v3(-0.16, 0.03, -0.46 + recoil), v3(Math.PI / 2, 0, 0)),
        cylinder(0.065, 0.075, 0.62, GUN, 8),
      ),
      node(
        matTRS(v3(0.16, 0.03, -0.46 + recoil), v3(Math.PI / 2, 0, 0)),
        cylinder(0.065, 0.075, 0.62, GUN, 8),
      ),
      ...(firing
        ? [
            node(
              matTRS(v3(-0.16, 0.03, -0.88 + recoil), v3(Math.PI / 2, 0, 0)),
              cylinder(0.03, 0.18, 0.38, FLASH, 8),
            ),
            node(
              matTRS(v3(0.16, 0.03, -0.88 + recoil), v3(Math.PI / 2, 0, 0)),
              cylinder(0.03, 0.18, 0.38, FLASH, 8),
            ),
          ]
        : []),
    ]);
  }

  if (kind === 'mortar') {
    return node(matTRS(v3(0, 0.48, 0)), undefined, [
      node(matTRS(v3(0, 0, 0.08)), box(0.74, 0.42, 0.74, HULL)),
      node(matTRS(v3(0, 0.26, 0.12)), box(0.56, 0.12, 0.52, TEAM)),
      node(
        matTRS(v3(0, 0.22, -0.34 + recoil), v3(Math.PI / 2 - 0.35, 0, 0)),
        cylinder(0.2, 0.24, 0.72, GUN, 10),
      ),
      ...(firing ? [node(matTRS(v3(0, 0.4, -0.78 + recoil)), sphere(0.3, FLASH, 6, 8))] : []),
    ]);
  }

  if (kind === 'rail_lance') {
    return node(matTRS(v3(0, 0.48, 0)), undefined, [
      node(matTRS(v3(0, 0, 0.08)), box(0.62, 0.36, 0.76, DARK)),
      node(matTRS(v3(0, 0.22, 0.1)), box(0.44, 0.12, 0.48, TEAM)),
      node(matTRS(v3(-0.14, 0.03, -0.62 + recoil)), box(0.1, 0.14, 1.0, STEEL)),
      node(matTRS(v3(0.14, 0.03, -0.62 + recoil)), box(0.1, 0.14, 1.0, STEEL)),
      node(matTRS(v3(0, 0.03, -0.56 + recoil)), box(0.1, 0.08, 0.82, RAIL_GLOW)),
      ...(firing
        ? [
            node(
              matTRS(v3(0, 0.03, -1.24 + recoil), v3(Math.PI / 2, 0, 0)),
              cylinder(0.04, 0.18, 0.56, RAIL_GLOW, 8),
            ),
          ]
        : []),
    ]);
  }

  // Flak Battery (quad AA barrels)
  return node(matTRS(v3(0, 0.48, 0)), undefined, [
    node(matTRS(v3(0, 0, 0.06)), cylinder(0.38, 0.45, 0.4, HULL, 8)),
    node(matTRS(v3(0, 0.24, 0.06)), cylinder(0.28, 0.28, 0.12, TEAM, 8)),
    node(
      matTRS(v3(-0.19, 0.12, -0.4 + recoil), v3(Math.PI / 2 - 0.18, 0, 0)),
      cylinder(0.05, 0.06, 0.54, GUN, 6),
    ),
    node(
      matTRS(v3(0.19, 0.12, -0.4 + recoil), v3(Math.PI / 2 - 0.18, 0, 0)),
      cylinder(0.05, 0.06, 0.54, GUN, 6),
    ),
    node(
      matTRS(v3(-0.19, -0.04, -0.42 + recoil), v3(Math.PI / 2 - 0.18, 0, 0)),
      cylinder(0.05, 0.06, 0.54, GUN, 6),
    ),
    node(
      matTRS(v3(0.19, -0.04, -0.42 + recoil), v3(Math.PI / 2 - 0.18, 0, 0)),
      cylinder(0.05, 0.06, 0.54, GUN, 6),
    ),
    ...(firing ? [node(matTRS(v3(0, 0.08, -0.78 + recoil)), sphere(0.26, FLASH, 6, 8))] : []),
  ]);
}

function buildDeckBay(
  kind: 'empty' | 'unit' | 'defense' | 'repair' | 'strike',
  anim: string,
  frame: number,
): SceneNode {
  const firing = anim === 'fire' && frame >= 1;

  if (kind === 'empty') {
    return node(matTRS(v3(0, 0.16, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.92, 0.16, 0.88, DARK)),
      node(matTRS(v3(0, 0.09, 0)), box(0.72, 0.06, 0.68, DECK)),
      node(matTRS(v3(-0.34, 0.11, -0.32)), box(0.1, 0.06, 0.1, STEEL)),
      node(matTRS(v3(0.34, 0.11, -0.32)), box(0.1, 0.06, 0.1, STEEL)),
      node(matTRS(v3(-0.34, 0.11, 0.32)), box(0.1, 0.06, 0.1, STEEL)),
      node(matTRS(v3(0.34, 0.11, 0.32)), box(0.1, 0.06, 0.1, STEEL)),
    ]);
  }

  if (kind === 'unit') {
    const open = firing ? 0.18 : 0;
    return node(matTRS(v3(0, 0.22, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.96, 0.26, 0.92, HULL)),
      // Split drop-pod launch hatch doors
      node(matTRS(v3(-0.22 - open, 0.16, 0)), box(0.36, 0.1, 0.68, TEAM)),
      node(matTRS(v3(0.22 + open, 0.16, 0)), box(0.36, 0.1, 0.68, TEAM)),
      // Inner launch bay core
      node(matTRS(v3(0, 0.12, 0)), box(0.34, 0.08, 0.5, firing ? FLASH : CORE)),
    ]);
  }

  if (kind === 'defense') {
    return node(matTRS(v3(0, 0.22, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.96, 0.26, 0.92, DARK)),
      node(matTRS(v3(0, 0.18, 0)), cylinder(0.34, 0.38, 0.2, STEEL, 8)),
      node(matTRS(v3(0, 0.3, 0)), cylinder(0.2, 0.24, 0.12, TEAM, 8)),
      ...(firing ? [node(matTRS(v3(0, 0.44, 0)), sphere(0.2, FLASH, 6, 8))] : []),
    ]);
  }

  if (kind === 'repair') {
    return node(matTRS(v3(0, 0.22, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.96, 0.24, 0.92, STEEL)),
      node(matTRS(v3(0, 0.16, 0)), box(0.68, 0.1, 0.22, REPAIR_GLOW)),
      node(matTRS(v3(0, 0.16, 0)), box(0.22, 0.1, 0.68, REPAIR_GLOW)),
      ...(firing ? [node(matTRS(v3(0, 0.38, 0)), sphere(0.26, REPAIR_GLOW, 6, 8))] : []),
    ]);
  }

  // Strike uplink dish & laser array
  return node(matTRS(v3(0, 0.22, 0)), undefined, [
    node(matTRS(v3(0, 0, 0)), box(0.96, 0.24, 0.92, DARK)),
    node(matTRS(v3(0, 0.2, 0.06)), cylinder(0.38, 0.16, 0.22, STEEL, 10)),
    node(
      matTRS(v3(0, 0.34, 0.02)),
      sphere(firing ? 0.22 : 0.14, firing ? FLASH : STRIKE_GLOW, 6, 8),
    ),
  ]);
}

const TURRET_ANIMS = [
  { name: 'idle', frames: 1, fps: 1, loop: true },
  { name: 'attack', frames: 3, fps: 12, loop: true },
] as const;

const BAY_ANIMS = [
  { name: 'idle', frames: 1, fps: 1, loop: true },
  { name: 'fire', frames: 3, fps: 10, loop: false },
] as const;

export const HQ_WALKER_MODEL: SpriteModelSpec = {
  id: 'hq_walker',
  size: 256,
  tiles: 20.0,
  pixelsPerUnit: 37,
  pivotYFrac: 0.58,
  directions: 1,
  hasTeamColor: true,
  animations: [
    { name: 'idle', frames: 2, fps: 3, loop: true },
    { name: 'walk', frames: 6, fps: 8, loop: true },
    { name: 'death', frames: 4, fps: 9, loop: false },
  ],
  build: buildHqWalker,
};

export const WPN_AUTOCANNON_MODEL: SpriteModelSpec = {
  id: 'wpn_autocannon',
  size: 128,
  tiles: 3.1,
  pixelsPerUnit: 50,
  pivotYFrac: 0.64,
  directions: 17,
  hasTeamColor: true,
  animations: TURRET_ANIMS,
  build: (anim, frame) => buildWeaponTurret('autocannon', anim, frame),
};

export const WPN_MORTAR_MODEL: SpriteModelSpec = {
  id: 'wpn_mortar',
  size: 128,
  tiles: 3.2,
  pixelsPerUnit: 48,
  pivotYFrac: 0.64,
  directions: 17,
  hasTeamColor: true,
  animations: TURRET_ANIMS,
  build: (anim, frame) => buildWeaponTurret('mortar', anim, frame),
};

export const WPN_RAIL_LANCE_MODEL: SpriteModelSpec = {
  id: 'wpn_rail_lance',
  size: 128,
  tiles: 3.3,
  pixelsPerUnit: 44,
  pivotYFrac: 0.64,
  directions: 17,
  hasTeamColor: true,
  animations: TURRET_ANIMS,
  build: (anim, frame) => buildWeaponTurret('rail_lance', anim, frame),
};

export const WPN_FLAK_MODEL: SpriteModelSpec = {
  id: 'wpn_flak',
  size: 128,
  tiles: 3.1,
  pixelsPerUnit: 50,
  pivotYFrac: 0.64,
  directions: 17,
  hasTeamColor: true,
  animations: TURRET_ANIMS,
  build: (anim, frame) => buildWeaponTurret('flak', anim, frame),
};

export const PAD_EMPTY_MODEL: SpriteModelSpec = {
  id: 'pad_empty',
  size: 96,
  tiles: 2.6,
  pixelsPerUnit: 56,
  pivotYFrac: 0.58,
  directions: 1,
  hasTeamColor: false,
  animations: [{ name: 'idle', frames: 1, fps: 1, loop: true }],
  build: (anim, frame) => buildDeckBay('empty', anim, frame),
};

export const PAD_UNIT_BAY_MODEL: SpriteModelSpec = {
  id: 'pad_unit_bay',
  size: 96,
  tiles: 2.8,
  pixelsPerUnit: 56,
  pivotYFrac: 0.58,
  directions: 1,
  hasTeamColor: true,
  animations: BAY_ANIMS,
  build: (anim, frame) => buildDeckBay('unit', anim, frame),
};

export const PAD_DEFENSE_BAY_MODEL: SpriteModelSpec = {
  id: 'pad_defense_bay',
  size: 96,
  tiles: 2.8,
  pixelsPerUnit: 56,
  pivotYFrac: 0.58,
  directions: 1,
  hasTeamColor: true,
  animations: BAY_ANIMS,
  build: (anim, frame) => buildDeckBay('defense', anim, frame),
};

export const PAD_REPAIR_BAY_MODEL: SpriteModelSpec = {
  id: 'pad_repair_bay',
  size: 96,
  tiles: 2.8,
  pixelsPerUnit: 56,
  pivotYFrac: 0.58,
  directions: 1,
  hasTeamColor: false,
  animations: BAY_ANIMS,
  build: (anim, frame) => buildDeckBay('repair', anim, frame),
};

export const PAD_STRIKE_BAY_MODEL: SpriteModelSpec = {
  id: 'pad_strike_bay',
  size: 96,
  tiles: 2.8,
  pixelsPerUnit: 56,
  pivotYFrac: 0.58,
  directions: 1,
  hasTeamColor: false,
  animations: BAY_ANIMS,
  build: (anim, frame) => buildDeckBay('strike', anim, frame),
};
