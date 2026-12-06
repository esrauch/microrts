/**
 * Colossal HQ Walker (classic Metal Slug dieselpunk armored hexapod fortress),
 * its 4 mountable 17-direction Weapon Pad turrets, and its inline General Pad deck bays.
 */
import { matIdentity, matTRS, v3 } from '../math';
import { type SceneNode, box, cylinder, mat, node, sphere, teamMat } from '../mesh';
import type { SpriteModelSpec } from './types';

// Cohesive weathered Metal Slug battleship-gray & subtle rust palette
const OLIVE = mat(0x7c8084, { shininess: 24, specular: 0.36, texture: 'rusty_steel' });
const OLIVE_LIGHT = mat(0x94989c, { shininess: 28, specular: 0.42, texture: 'rusty_steel' });
const STEEL = mat(0xa2a6aa, { shininess: 36, specular: 0.5, texture: 'rusty_steel' });
const DECK = mat(0x4a4e52, { shininess: 20, specular: 0.28, texture: 'rusty_steel' });
const DARK = mat(0x2d3034, { shininess: 18, specular: 0.24, texture: 'rusty_steel' });
const GUN = mat(0x3a3e42, { shininess: 44, specular: 0.55, texture: 'rusty_steel' });
const CHROME = mat(0xbac0c6, { shininess: 58, specular: 0.7, texture: 'rusty_steel' });
const HAZARD = mat(0x9e8452, { shininess: 24, specular: 0.32, texture: 'rusty_steel' });
const COPPER = mat(0x6e5e54, { shininess: 28, specular: 0.38, texture: 'rusty_steel' });
const SMOKE = mat(0x989a96, { shininess: 8, specular: 0.1, castShadow: false });
const BRIDGE = mat(0xe6a83a, { emissive: 0.7, shininess: 50, specular: 0.6 });
const RED_LAMP = mat(0xc94238, { emissive: 0.72, shininess: 50, specular: 0.6 });
const ENGINE_GLOW = mat(0xd96e2c, { emissive: 0.68, shininess: 35, specular: 0.45 });
const REPAIR_GLOW = mat(0x52d68a, { emissive: 0.72, shininess: 45, specular: 0.5 });
const STRIKE_GLOW = mat(0xe08438, { emissive: 0.78, shininess: 50, specular: 0.55 });
const TEAM = teamMat({ shininess: 28, specular: 0.38, texture: 'rusty_steel' });
const FLASH = mat(0xffe066, { emissive: 1.0, castShadow: false });
const RAIL_GLOW = mat(0x7be8ff, { emissive: 1.0, castShadow: false });
const FIRE = mat(0xff6b26, { emissive: 0.95, castShadow: false });

function buildHqWalker(anim: string, frame: number, total: number): SceneNode {
  if (anim === 'death') {
    const t = frame / Math.max(1, total - 1);
    const r = (1.1 + t * 1.7) * (1 - t * 0.45);
    return node(matIdentity(), undefined, [
      node(matTRS(v3(0, 0.28, 0), v3(0.14 * t, 0.06 * t, 0.2 * t)), box(4.4, 0.58, 2.7, DARK)),
      node(matTRS(v3(0, 0.95, 0)), sphere(r, FIRE, 8, 10)),
      node(matTRS(v3(-1.35 * t, 1.15, 0.4 * t)), sphere(r * 0.68, FLASH, 6, 8)),
      node(matTRS(v3(1.25 * t, 1.05, -0.35 * t)), sphere(r * 0.6, SMOKE, 6, 8)),
    ]);
  }

  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const isWalk = anim === 'walk';
  const tripodA = isWalk ? Math.sin(phase) : 0;
  const tripodB = isWalk ? -Math.sin(phase) : 0;
  // Chunky Metal Slug stomping lurch & slight chassis rock
  const bob = isWalk ? Math.abs(Math.sin(phase)) * 0.13 : Math.sin(phase) * 0.03;
  const rockZ = isWalk ? Math.sin(phase) * 0.03 : 0;
  const smokeR = isWalk ? 0.14 + 0.11 * Math.abs(Math.sin(phase)) : 0.09 + 0.04 * (frame % 2);
  const smokeLift = isWalk ? 0.18 + 0.24 * Math.abs(Math.cos(phase)) : 0.16;

  // Heavy Metal Slug articulated hydraulic stomper leg with knee drum, chrome piston & splayed clawed foot
  const leg = (side: -1 | 1, z: number, cycle: number): SceneNode => {
    const strideZ = cycle * 0.28;
    const liftY = Math.max(0, cycle) * 0.24;
    const hipX = side * 2.48;
    return node(matTRS(v3(hipX, 0.64 + liftY * 0.3, z + strideZ * 0.4)), undefined, [
      // Bolted hip drum housing
      node(matTRS(v3(0, 0, 0), v3(0, 0, Math.PI / 2)), cylinder(0.24, 0.24, 0.36, DARK, 8)),
      node(
        matTRS(v3(side * 0.16, 0, 0), v3(0, 0, Math.PI / 2)),
        cylinder(0.16, 0.16, 0.1, COPPER, 8),
      ),
      // Chunky armored upper femur + exposed chrome hydraulic piston
      node(matTRS(v3(side * 0.3, -0.1, 0), v3(0, 0, side * -0.45)), box(0.46, 0.34, 0.36, OLIVE)),
      node(
        matTRS(v3(side * 0.28, 0.1, -0.12), v3(0, 0, side * -0.45)),
        cylinder(0.055, 0.055, 0.48, CHROME, 6),
      ),
      // Heavy cylindrical knee joint with hazard collar
      node(
        matTRS(v3(side * 0.52, -0.22 + liftY * 0.25, strideZ * 0.25), v3(Math.PI / 2, 0, 0)),
        cylinder(0.2, 0.2, 0.38, STEEL, 8),
      ),
      node(
        matTRS(v3(side * 0.52, -0.22 + liftY * 0.25, strideZ * 0.25), v3(Math.PI / 2, 0, 0)),
        cylinder(0.12, 0.12, 0.42, COPPER, 8),
      ),
      // Thick lower shin strut + rear shock piston
      node(
        matTRS(v3(side * 0.56, -0.42 + liftY * 0.4, strideZ * 0.42)),
        box(0.26, 0.38, 0.3, OLIVE_LIGHT),
      ),
      node(
        matTRS(v3(side * 0.44, -0.4 + liftY * 0.4, strideZ * 0.42)),
        cylinder(0.05, 0.05, 0.36, CHROME, 6),
      ),
      // Wide splayed armored stomper foot with hazard toe-bumper
      node(
        matTRS(v3(side * 0.6, -0.58 + liftY * 0.5, strideZ * 0.56)),
        box(0.52, 0.18, 0.58, DARK),
      ),
      node(
        matTRS(v3(side * 0.6, -0.49 + liftY * 0.5, strideZ * 0.56)),
        box(0.38, 0.1, 0.42, STEEL),
      ),
      node(
        matTRS(v3(side * 0.6, -0.56 + liftY * 0.5, strideZ * 0.56 - 0.28)),
        box(0.42, 0.12, 0.1, COPPER),
      ),
    ]);
  };

  // Heavy bolted circular gun sponson hardpoint on shoulders (hosts overlaid Weapon Pad turrets & buttons)
  const weaponSocket = (x: number, z: number): SceneNode => {
    const bolts: SceneNode[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      bolts.push(
        node(
          matTRS(v3(Math.cos(a) * 0.63, 0.11, Math.sin(a) * 0.63)),
          cylinder(0.05, 0.05, 0.06, STEEL, 6),
        ),
      );
    }
    return node(matTRS(v3(x, 0.64, z)), undefined, [
      node(matTRS(v3(0, 0, 0)), cylinder(0.72, 0.78, 0.18, DARK, 10)),
      node(matTRS(v3(0, 0.1, 0)), cylinder(0.6, 0.64, 0.08, HAZARD, 10)),
      node(matTRS(v3(0, 0.15, 0)), cylinder(0.48, 0.5, 0.06, DECK, 10)),
      ...bolts,
    ]);
  };

  // Recessed riveted hangar bay frame across lower deck (hosts overlaid General Pad bays & buttons)
  const generalBayFrame = (x: number, z: number): SceneNode =>
    node(matTRS(v3(x, 0.58, z)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(1.06, 0.14, 0.94, DARK)),
      node(matTRS(v3(0, 0.07, 0)), box(0.94, 0.06, 0.82, OLIVE_LIGHT)),
      node(matTRS(v3(0, 0.11, 0)), box(0.8, 0.04, 0.68, DECK)),
      // Riveted steel corner bumpers
      node(matTRS(v3(-0.44, 0.1, -0.38)), box(0.14, 0.06, 0.12, STEEL)),
      node(matTRS(v3(0.44, 0.1, -0.38)), box(0.14, 0.06, 0.12, STEEL)),
      node(matTRS(v3(-0.44, 0.1, 0.38)), box(0.14, 0.06, 0.12, STEEL)),
      node(matTRS(v3(0.44, 0.1, 0.38)), box(0.14, 0.06, 0.12, STEEL)),
    ]);

  // Alternating hazard stripe blocks along the front dozer ram bumper
  const bumperStripes: SceneNode[] = [];
  for (let i = -4; i <= 4; i++) {
    bumperStripes.push(
      node(
        matTRS(v3(i * 0.42, 0.24, -1.56)),
        box(0.28, 0.22, 0.16, Math.abs(i) % 2 === 0 ? HAZARD : DARK),
      ),
    );
  }

  // Steel rivets along the forward armored glacis & deck rim
  const rivets: SceneNode[] = [];
  for (let i = -5; i <= 5; i++) {
    rivets.push(
      node(matTRS(v3(i * 0.42, 0.56, -1.24)), cylinder(0.045, 0.045, 0.05, STEEL, 6)),
      node(matTRS(v3(i * 0.42, 0.56, 1.06)), cylinder(0.045, 0.045, 0.05, STEEL, 6)),
    );
  }

  // Rear engine radiator louvers
  const louvers: SceneNode[] = [];
  for (let i = -2; i <= 2; i++) {
    louvers.push(node(matTRS(v3(i * 0.24, 0.73, 1.24)), box(0.14, 0.08, 0.3, DARK)));
  }

  return node(matIdentity(), undefined, [
    // Six massive Metal Slug hydraulic stomper legs
    leg(-1, -0.96, tripodA),
    leg(1, -0.96, tripodB),
    leg(-1, 0.06, tripodB),
    leg(1, 0.06, tripodA),
    leg(-1, 1.08, tripodA),
    leg(1, 1.08, tripodB),

    // Colossal riveted dieselpunk fortress chassis (~85% portrait screen width)
    node(matTRS(v3(0, 0.66 + bob, 0), v3(0, 0, rockZ)), undefined, [
      // Heavy cast-iron underbelly keel
      node(matTRS(v3(0, -0.14, 0.04)), box(4.92, 0.44, 2.9, DARK)),
      // Primary layered cast-steel olive hull
      node(matTRS(v3(0, 0.26, 0.04)), box(4.78, 0.46, 2.74, OLIVE)),
      // Raised beveled upper armor cowling plates
      node(matTRS(v3(0, 0.48, -0.68)), box(4.56, 0.14, 1.16, OLIVE_LIGHT)),
      // Recessed oil-grated lower command deck
      node(matTRS(v3(0, 0.52, 0.46)), box(4.52, 0.08, 1.24, DECK)),

      // Forward heavy bull-bar dozer bumper with weathered steel plates & twin headlights
      node(matTRS(v3(0, 0.28, -1.42)), box(4.1, 0.38, 0.34, STEEL)),
      node(matTRS(v3(0, 0.48, -1.36)), box(3.4, 0.14, 0.24, OLIVE_LIGHT)),
      ...bumperStripes,
      // Twin glowing amber headlights on front corners
      node(matTRS(v3(-1.95, 0.36, -1.52)), box(0.26, 0.18, 0.16, DARK)),
      node(matTRS(v3(-1.95, 0.36, -1.6)), box(0.18, 0.12, 0.06, FLASH)),
      node(matTRS(v3(1.95, 0.36, -1.52)), box(0.26, 0.18, 0.16, DARK)),
      node(matTRS(v3(1.95, 0.36, -1.6)), box(0.18, 0.12, 0.06, FLASH)),

      // Side armored fenders + strapped cylindrical weathered fuel drums
      node(matTRS(v3(-2.42, 0.34, 0.04)), box(0.28, 0.38, 2.38, OLIVE_LIGHT)),
      node(matTRS(v3(2.42, 0.34, 0.04)), box(0.28, 0.38, 2.38, OLIVE_LIGHT)),
      node(
        matTRS(v3(-2.32, 0.62, 0.12), v3(Math.PI / 2, 0, 0)),
        cylinder(0.18, 0.18, 0.92, COPPER, 8),
      ),
      node(
        matTRS(v3(2.32, 0.62, 0.12), v3(Math.PI / 2, 0, 0)),
        cylinder(0.18, 0.18, 0.92, COPPER, 8),
      ),

      // Chunky rounded Metal Slug cast-steel command cupola (Iron Nokana style bridge)
      node(matTRS(v3(0, 0.72, -0.78)), cylinder(0.72, 0.84, 0.42, OLIVE_LIGHT, 10)),
      node(matTRS(v3(0, 0.76, -1.16)), box(0.92, 0.2, 0.24, DARK)),
      node(matTRS(v3(0, 0.76, -1.26)), box(0.76, 0.12, 0.08, BRIDGE)),
      // Armored brow hood & commander's round hatch with red beacon + antenna
      node(matTRS(v3(0, 0.95, -0.78)), cylinder(0.46, 0.56, 0.16, STEEL, 10)),
      node(matTRS(v3(-0.18, 1.06, -0.76)), cylinder(0.24, 0.26, 0.1, TEAM, 8)),
      node(matTRS(v3(0.32, 1.08, -0.72)), sphere(0.1, RED_LAMP, 6, 8)),
      node(matTRS(v3(0.44, 1.18, -0.92)), cylinder(0.025, 0.035, 0.46, CHROME, 6)),

      // Rivet rows
      ...rivets,

      // 2 Forward Shoulder Weapon Pad hardpoints (bolted hazard-collared gun sponsons)
      weaponSocket(-1.82, -0.78),
      weaponSocket(1.82, -0.78),

      // 4 Large Inline General Pad deck bays across the mid/lower deck
      generalBayFrame(-1.74, 0.5),
      generalBayFrame(-0.58, 0.5),
      generalBayFrame(0.58, 0.5),
      generalBayFrame(1.74, 0.5),

      // Aft diesel engine block, warm radiator glow & twin copper-wrapped smokestacks with puffs
      node(matTRS(v3(0, 0.58, 1.24)), box(3.6, 0.3, 0.46, DARK)),
      node(matTRS(v3(0, 0.68, 1.24)), box(1.26, 0.1, 0.28, ENGINE_GLOW)),
      ...louvers,
      node(matTRS(v3(-1.35, 0.82, 1.26), v3(0.16, 0, 0)), cylinder(0.17, 0.22, 0.48, COPPER, 8)),
      node(matTRS(v3(1.35, 0.82, 1.26), v3(0.16, 0, 0)), cylinder(0.17, 0.22, 0.48, COPPER, 8)),
      node(matTRS(v3(-1.35, 1.06, 1.3), v3(0.16, 0, 0)), cylinder(0.19, 0.16, 0.12, DARK, 8)),
      node(matTRS(v3(1.35, 1.06, 1.3), v3(0.16, 0, 0)), cylinder(0.19, 0.16, 0.12, DARK, 8)),
      // Animated diesel exhaust puffs
      node(matTRS(v3(-1.35, 1.12 + smokeLift, 1.38)), sphere(smokeR, SMOKE, 6, 8)),
      node(matTRS(v3(1.35, 1.12 + smokeLift, 1.38)), sphere(smokeR, SMOKE, 6, 8)),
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
    // Chunky Metal Slug twin Vulcan gun pod with side ammo box & perforated cooling jackets
    return node(matTRS(v3(0, 0.48, 0)), undefined, [
      node(matTRS(v3(0, 0, 0.06)), box(0.68, 0.38, 0.66, OLIVE_LIGHT)),
      node(matTRS(v3(0, 0.23, 0.06)), box(0.48, 0.12, 0.46, TEAM)),
      // Side ammo hopper with hazard stripe
      node(matTRS(v3(0.4, -0.02, 0.1)), box(0.18, 0.28, 0.36, DARK)),
      node(matTRS(v3(0.42, 0.08, 0.1)), box(0.16, 0.08, 0.32, HAZARD)),
      // Twin heavy barrels with copper cooling collars
      node(
        matTRS(v3(-0.17, 0.03, -0.46 + recoil), v3(Math.PI / 2, 0, 0)),
        cylinder(0.075, 0.085, 0.64, GUN, 8),
      ),
      node(
        matTRS(v3(0.17, 0.03, -0.46 + recoil), v3(Math.PI / 2, 0, 0)),
        cylinder(0.075, 0.085, 0.64, GUN, 8),
      ),
      node(
        matTRS(v3(-0.17, 0.03, -0.34 + recoil), v3(Math.PI / 2, 0, 0)),
        cylinder(0.095, 0.095, 0.18, COPPER, 8),
      ),
      node(
        matTRS(v3(0.17, 0.03, -0.34 + recoil), v3(Math.PI / 2, 0, 0)),
        cylinder(0.095, 0.095, 0.18, COPPER, 8),
      ),
      ...(firing
        ? [
            node(
              matTRS(v3(-0.17, 0.03, -0.9 + recoil), v3(Math.PI / 2, 0, 0)),
              cylinder(0.04, 0.2, 0.4, FLASH, 8),
            ),
            node(
              matTRS(v3(0.17, 0.03, -0.9 + recoil), v3(Math.PI / 2, 0, 0)),
              cylinder(0.04, 0.2, 0.4, FLASH, 8),
            ),
          ]
        : []),
    ]);
  }

  if (kind === 'mortar') {
    // Classic Metal Slug stubby fat cast-steel Siege Howitzer with flared muzzle brake
    return node(matTRS(v3(0, 0.48, 0)), undefined, [
      node(matTRS(v3(0, 0, 0.08)), cylinder(0.44, 0.5, 0.42, OLIVE, 10)),
      node(matTRS(v3(0, 0.26, 0.1)), cylinder(0.32, 0.36, 0.14, TEAM, 8)),
      node(matTRS(v3(0, 0.08, -0.24)), box(0.56, 0.26, 0.22, STEEL)),
      // Fat howitzer barrel + flared muzzle collar
      node(
        matTRS(v3(0, 0.22, -0.36 + recoil), v3(Math.PI / 2 - 0.3, 0, 0)),
        cylinder(0.22, 0.26, 0.72, GUN, 10),
      ),
      node(
        matTRS(v3(0, 0.34, -0.68 + recoil), v3(Math.PI / 2 - 0.3, 0, 0)),
        cylinder(0.28, 0.24, 0.14, HAZARD, 10),
      ),
      ...(firing ? [node(matTRS(v3(0, 0.42, -0.84 + recoil)), sphere(0.34, FLASH, 6, 8))] : []),
    ]);
  }

  if (kind === 'rail_lance') {
    // Heavy industrial Tesla/Rail Cannon with copper accelerator coils & glowing plasma core
    return node(matTRS(v3(0, 0.48, 0)), undefined, [
      node(matTRS(v3(0, 0, 0.08)), box(0.68, 0.4, 0.78, DARK)),
      node(matTRS(v3(0, 0.24, 0.1)), box(0.5, 0.14, 0.5, TEAM)),
      // Heavy steel rails + glowing core
      node(matTRS(v3(-0.16, 0.04, -0.64 + recoil)), box(0.12, 0.16, 1.04, STEEL)),
      node(matTRS(v3(0.16, 0.04, -0.64 + recoil)), box(0.12, 0.16, 1.04, STEEL)),
      node(matTRS(v3(0, 0.04, -0.58 + recoil)), box(0.12, 0.1, 0.88, RAIL_GLOW)),
      // Copper accelerator rings
      node(
        matTRS(v3(0, 0.04, -0.4 + recoil), v3(Math.PI / 2, 0, 0)),
        cylinder(0.22, 0.22, 0.1, COPPER, 8),
      ),
      node(
        matTRS(v3(0, 0.04, -0.78 + recoil), v3(Math.PI / 2, 0, 0)),
        cylinder(0.2, 0.2, 0.1, COPPER, 8),
      ),
      ...(firing
        ? [
            node(
              matTRS(v3(0, 0.04, -1.28 + recoil), v3(Math.PI / 2, 0, 0)),
              cylinder(0.05, 0.22, 0.62, RAIL_GLOW, 8),
            ),
          ]
        : []),
    ]);
  }

  // Flak Battery (chunky quad AA pod with armored gun shield & hazard trim)
  return node(matTRS(v3(0, 0.48, 0)), undefined, [
    node(matTRS(v3(0, 0, 0.06)), cylinder(0.4, 0.48, 0.42, OLIVE, 8)),
    node(matTRS(v3(0, 0.25, 0.06)), cylinder(0.3, 0.3, 0.12, TEAM, 8)),
    node(matTRS(v3(0, 0.08, -0.22)), box(0.58, 0.28, 0.1, HAZARD)),
    node(
      matTRS(v3(-0.2, 0.13, -0.42 + recoil), v3(Math.PI / 2 - 0.18, 0, 0)),
      cylinder(0.055, 0.065, 0.56, GUN, 6),
    ),
    node(
      matTRS(v3(0.2, 0.13, -0.42 + recoil), v3(Math.PI / 2 - 0.18, 0, 0)),
      cylinder(0.055, 0.065, 0.56, GUN, 6),
    ),
    node(
      matTRS(v3(-0.2, -0.04, -0.44 + recoil), v3(Math.PI / 2 - 0.18, 0, 0)),
      cylinder(0.055, 0.065, 0.56, GUN, 6),
    ),
    node(
      matTRS(v3(0.2, -0.04, -0.44 + recoil), v3(Math.PI / 2 - 0.18, 0, 0)),
      cylinder(0.055, 0.065, 0.56, GUN, 6),
    ),
    ...(firing ? [node(matTRS(v3(0, 0.08, -0.8 + recoil)), sphere(0.28, FLASH, 6, 8))] : []),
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
      node(matTRS(v3(-0.34, 0.11, -0.32)), box(0.1, 0.06, 0.1, HAZARD)),
      node(matTRS(v3(0.34, 0.11, -0.32)), box(0.1, 0.06, 0.1, HAZARD)),
      node(matTRS(v3(-0.34, 0.11, 0.32)), box(0.1, 0.06, 0.1, HAZARD)),
      node(matTRS(v3(0.34, 0.11, 0.32)), box(0.1, 0.06, 0.1, HAZARD)),
    ]);
  }

  if (kind === 'unit') {
    const open = firing ? 0.18 : 0;
    return node(matTRS(v3(0, 0.22, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.96, 0.26, 0.92, OLIVE)),
      // Heavy riveted blast doors with team paint
      node(matTRS(v3(-0.22 - open, 0.16, 0)), box(0.36, 0.1, 0.68, TEAM)),
      node(matTRS(v3(0.22 + open, 0.16, 0)), box(0.36, 0.1, 0.68, TEAM)),
      node(matTRS(v3(0, 0.12, 0)), box(0.34, 0.08, 0.5, firing ? FLASH : ENGINE_GLOW)),
    ]);
  }

  if (kind === 'defense') {
    return node(matTRS(v3(0, 0.22, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.96, 0.26, 0.92, DARK)),
      node(matTRS(v3(0, 0.18, 0)), cylinder(0.36, 0.4, 0.22, OLIVE_LIGHT, 8)),
      node(matTRS(v3(0, 0.31, 0)), cylinder(0.22, 0.24, 0.12, TEAM, 8)),
      ...(firing ? [node(matTRS(v3(0, 0.45, 0)), sphere(0.22, FLASH, 6, 8))] : []),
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

  // Strike missile silo & targeting beacon
  return node(matTRS(v3(0, 0.22, 0)), undefined, [
    node(matTRS(v3(0, 0, 0)), box(0.96, 0.24, 0.92, DARK)),
    node(matTRS(v3(0, 0.2, 0.04)), cylinder(0.38, 0.22, 0.22, COPPER, 10)),
    node(
      matTRS(v3(0, 0.34, 0.02)),
      sphere(firing ? 0.24 : 0.15, firing ? FLASH : STRIKE_GLOW, 6, 8),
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
  hasTeamColor: true,
  animations: BAY_ANIMS,
  build: (anim, frame) => buildDeckBay('strike', anim, frame),
};
