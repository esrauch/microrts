/**
 * Dedicated 22px retro-baked 3D sprites for Space Orc Rhythm Commander:
 * - Orc Warboss, Orc War-Drummer (visible beat-keeper!), Orc Raider, Heavy Gunner, Caged Orc Cell
 * - Rival Cult Trooper, Rival Bunker, Searchlight Tower, Rival God Boss (Plague Sovereign)
 *
 * Clean original Space Orc & Rival God art (IP-agnostic), single-direction vertical lane facing
 * so baking stays sub-second and pixel-crisp at 22 px/tile.
 */
import { matIdentity, matTRS, v3 } from '../math';
import { type SceneNode, box, cylinder, mat, node, sphere } from '../mesh';
import type { SpriteModelSpec } from './types';

const ORC_SKIN = mat(0x4c8a36, { shininess: 22, specular: 0.28 });
const ORC_SKIN_DARK = mat(0x326224, { shininess: 18, specular: 0.22 });
const IRON = mat(0x525a64, { shininess: 44, specular: 0.56 });
const IRON_DARK = mat(0x2b3038, { shininess: 32, specular: 0.4 });
const RUST = mat(0x8e4a28, { shininess: 26, specular: 0.34 });
const WAR_RED = mat(0xb82e24, { shininess: 34, specular: 0.45 });
const BRASS = mat(0xc8983a, { shininess: 54, specular: 0.72 });
const BONE = mat(0xd8ccb2, { shininess: 26, specular: 0.35 });
const DRUM_HIDE = mat(0xc4a472, { shininess: 18, specular: 0.24 });
const EYE_RED = mat(0xff3b30, { emissive: 0.96, castShadow: false });
const FIRE_GLOW = mat(0xff9c2a, { emissive: 0.96, castShadow: false });
const SEARCH_GLOW = mat(0xfff0a0, { emissive: 1.0, castShadow: false });

const RIVAL_ARMOR = mat(0x4a5244, { shininess: 38, specular: 0.48 });
const RIVAL_BRONZE = mat(0x8a6d3b, { shininess: 48, specular: 0.6 });
const RIVAL_BONE = mat(0xc8bfa6, { shininess: 26, specular: 0.34 });
const PLAGUE_GLOW = mat(0x88ff3c, { emissive: 0.96, castShadow: false });
const PLAGUE_CORE = mat(0xffe048, { emissive: 0.98, castShadow: false });

function buildOrcBoss(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const stride = anim === 'walk' ? Math.sin(phase) * 0.22 : 0;
  const bob = anim === 'walk' ? Math.abs(Math.sin(phase)) * 0.06 : 0;
  const swing = anim === 'attack' ? (frame === 1 ? -1.1 : frame === 2 ? 0.45 : -0.3) : 0;
  const chantRaise = anim === 'chant' ? (frame === 1 ? -1.35 : -0.85) : 0;

  return node(matIdentity(), undefined, [
    // Heavy iron boots
    node(matTRS(v3(-0.24, 0.28, stride)), box(0.28, 0.56, 0.32, IRON_DARK)),
    node(matTRS(v3(0.24, 0.28, -stride)), box(0.28, 0.56, 0.32, IRON_DARK)),
    // Massive torso + crimson shoulder armor
    node(matTRS(v3(0, 0.86 + bob, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.76, 0.64, 0.52, IRON)),
      node(matTRS(v3(0, 0.04, -0.24)), box(0.54, 0.4, 0.14, WAR_RED)),
      // Oversized horned pauldrons
      node(matTRS(v3(-0.48, 0.18, 0)), sphere(0.28, WAR_RED, 8, 10)),
      node(matTRS(v3(0.48, 0.18, 0)), sphere(0.28, WAR_RED, 8, 10)),
      node(matTRS(v3(-0.62, 0.34, 0), v3(0, 0, 0.5)), cylinder(0.03, 0.08, 0.28, BONE, 6)),
      node(matTRS(v3(0.62, 0.34, 0), v3(0, 0, -0.5)), cylinder(0.03, 0.08, 0.28, BONE, 6)),
      // Back war-banner spikes (+Z)
      node(matTRS(v3(-0.24, 0.58, 0.26)), cylinder(0.035, 0.045, 0.9, IRON_DARK, 6)),
      node(matTRS(v3(0.24, 0.58, 0.26)), cylinder(0.035, 0.045, 0.9, IRON_DARK, 6)),
      node(matTRS(v3(0, 0.72, 0.28)), box(0.46, 0.34, 0.05, WAR_RED)),
      node(matTRS(v3(0, 0.72, 0.31)), box(0.2, 0.2, 0.04, BONE)),
      // Orc head + iron jaw-plate + fierce red eyes
      node(matTRS(v3(0, 0.44, -0.06)), sphere(0.26, ORC_SKIN, 8, 10)),
      node(matTRS(v3(0, 0.34, -0.22)), box(0.32, 0.15, 0.14, IRON)),
      node(matTRS(v3(-0.1, 0.47, -0.28)), sphere(0.045, EYE_RED, 6, 6)),
      node(matTRS(v3(0.1, 0.47, -0.28)), sphere(0.045, EYE_RED, 6, 6)),
      // Right arm + giant jagged power-cleaver
      node(matTRS(v3(0.56, 0.02, -0.14), v3(swing + chantRaise, 0, 0)), undefined, [
        node(matTRS(v3(0, -0.12, -0.14)), box(0.24, 0.38, 0.24, ORC_SKIN_DARK)),
        node(matTRS(v3(0, 0.05, -0.58)), box(0.12, 0.26, 0.82, IRON)),
        node(matTRS(v3(0, 0.16, -0.66)), box(0.06, 0.09, 0.68, FIRE_GLOW)),
      ]),
      // Left arm + heavy scrap-blaster
      node(matTRS(v3(-0.54, 0.0, -0.16), v3(chantRaise * 0.8, 0, 0)), undefined, [
        node(matTRS(v3(0, -0.1, -0.1)), box(0.24, 0.34, 0.24, ORC_SKIN_DARK)),
        node(
          matTRS(v3(0, 0.0, -0.44), v3(Math.PI / 2, 0, 0)),
          cylinder(0.1, 0.12, 0.56, IRON_DARK, 8),
        ),
        ...(anim === 'attack' && frame === 1
          ? [node(matTRS(v3(0, 0.0, -0.82)), sphere(0.18, FIRE_GLOW, 6, 8))]
          : []),
      ]),
    ]),
  ]);
}

function buildOrcDrummer(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const isBeat = anim === 'beat';
  // Left & right drumstick angles: frame 0 = raised, 1 = left slam, 2 = right slam, 3 = big double smash!
  let leftLift: number;
  let rightLift: number;
  let flashLeft = false;
  let flashRight = false;
  if (isBeat) {
    if (frame === 0) {
      leftLift = -1.15;
      rightLift = -1.15;
    } else if (frame === 1) {
      leftLift = 0.28;
      rightLift = -0.95;
      flashLeft = true;
    } else if (frame === 2) {
      leftLift = -0.95;
      rightLift = 0.28;
      flashRight = true;
    } else {
      leftLift = 0.34;
      rightLift = 0.34;
      flashLeft = true;
      flashRight = true;
    }
  } else {
    leftLift = -0.55 + Math.sin(phase) * 0.25;
    rightLift = -0.55 - Math.sin(phase) * 0.25;
  }

  return node(matIdentity(), undefined, [
    // Sturdy stance legs
    node(matTRS(v3(-0.2, 0.24, 0.06)), box(0.24, 0.48, 0.26, IRON_DARK)),
    node(matTRS(v3(0.2, 0.24, 0.06)), box(0.24, 0.48, 0.26, IRON_DARK)),
    // Body
    node(matTRS(v3(0, 0.72, 0.08)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.64, 0.56, 0.42, ORC_SKIN)),
      node(matTRS(v3(0, 0.06, 0)), box(0.68, 0.22, 0.46, RUST)),
      node(matTRS(v3(0, 0.4, -0.02)), sphere(0.23, ORC_SKIN, 8, 10)),
      node(matTRS(v3(0, 0.48, -0.02)), box(0.32, 0.14, 0.28, WAR_RED)),
      // Twin massive riveted War-Drums strapped right in front (-Z) so player ALWAYS sees them!
      node(matTRS(v3(-0.28, -0.08, -0.44)), cylinder(0.25, 0.25, 0.38, WAR_RED, 10)),
      node(matTRS(v3(-0.28, 0.12, -0.44)), cylinder(0.23, 0.23, 0.05, DRUM_HIDE, 10)),
      node(matTRS(v3(0.28, -0.08, -0.44)), cylinder(0.25, 0.25, 0.38, WAR_RED, 10)),
      node(matTRS(v3(0.28, 0.12, -0.44)), cylinder(0.23, 0.23, 0.05, DRUM_HIDE, 10)),
      // Brass rims around drums
      node(matTRS(v3(-0.28, 0.06, -0.44)), cylinder(0.265, 0.265, 0.06, BRASS, 10)),
      node(matTRS(v3(0.28, 0.06, -0.44)), cylinder(0.265, 0.265, 0.06, BRASS, 10)),
      // Left drumstick arm
      node(matTRS(v3(-0.42, 0.16, -0.1), v3(leftLift, 0, 0)), undefined, [
        node(matTRS(v3(0, 0, -0.2)), box(0.18, 0.18, 0.36, ORC_SKIN_DARK)),
        node(
          matTRS(v3(0.08, 0.02, -0.44), v3(Math.PI / 2, 0, 0)),
          cylinder(0.04, 0.05, 0.46, BONE, 6),
        ),
        node(matTRS(v3(0.1, 0.02, -0.66)), sphere(0.1, BRASS, 6, 6)),
      ]),
      // Right drumstick arm
      node(matTRS(v3(0.42, 0.16, -0.1), v3(rightLift, 0, 0)), undefined, [
        node(matTRS(v3(0, 0, -0.2)), box(0.18, 0.18, 0.36, ORC_SKIN_DARK)),
        node(
          matTRS(v3(-0.08, 0.02, -0.44), v3(Math.PI / 2, 0, 0)),
          cylinder(0.04, 0.05, 0.46, BONE, 6),
        ),
        node(matTRS(v3(-0.1, 0.02, -0.66)), sphere(0.1, BRASS, 6, 6)),
      ]),
      // Bright visual drum-hit impact flash (super readable even with sound muted!)
      ...(flashLeft ? [node(matTRS(v3(-0.28, 0.22, -0.44)), sphere(0.18, FIRE_GLOW, 6, 8))] : []),
      ...(flashRight ? [node(matTRS(v3(0.28, 0.22, -0.44)), sphere(0.18, FIRE_GLOW, 6, 8))] : []),
    ]),
  ]);
}

function buildOrcRaider(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const stride = anim === 'walk' ? Math.sin(phase) * 0.2 : 0;
  const bob = anim === 'walk' ? Math.abs(Math.sin(phase)) * 0.05 : 0;
  const chant = anim === 'chant' ? (frame === 1 ? -1.4 : -0.95) : 0;
  const slash = anim === 'attack' && frame === 1 ? 0.55 : -0.25;

  return node(matIdentity(), undefined, [
    node(matTRS(v3(-0.16, 0.22, stride)), box(0.18, 0.44, 0.2, IRON_DARK)),
    node(matTRS(v3(0.16, 0.22, -stride)), box(0.18, 0.44, 0.2, IRON_DARK)),
    node(matTRS(v3(0, 0.64 + bob, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.5, 0.44, 0.36, RUST)),
      node(matTRS(v3(-0.32, 0.1, 0)), sphere(0.16, WAR_RED, 6, 8)),
      node(matTRS(v3(0.32, 0.1, 0)), sphere(0.16, IRON, 6, 8)),
      node(matTRS(v3(0, 0.32, -0.04)), sphere(0.19, ORC_SKIN, 8, 8)),
      // Cleaver arm
      node(matTRS(v3(0.36, 0.04, -0.1), v3(chant || slash, 0, 0)), undefined, [
        node(matTRS(v3(0, 0, -0.26)), box(0.1, 0.16, 0.52, IRON)),
      ]),
      // Slugga arm
      node(matTRS(v3(-0.34, 0.02, -0.14), v3(chant * 0.85, 0, 0)), undefined, [
        node(matTRS(v3(0, 0, -0.22)), box(0.12, 0.14, 0.34, IRON_DARK)),
      ]),
    ]),
  ]);
}

function buildOrcGunner(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const stride = anim === 'walk' ? Math.sin(phase) * 0.16 : 0;
  const fire = anim === 'attack' && frame === 1;

  return node(matIdentity(), undefined, [
    node(matTRS(v3(-0.2, 0.24, stride)), box(0.24, 0.48, 0.26, IRON_DARK)),
    node(matTRS(v3(0.2, 0.24, -stride)), box(0.24, 0.48, 0.26, IRON_DARK)),
    node(matTRS(v3(0, 0.72, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.62, 0.52, 0.42, IRON)),
      node(matTRS(v3(0, 0.1, 0.26)), box(0.46, 0.42, 0.22, BRASS)), // Ammo pack
      node(matTRS(v3(0, 0.36, -0.02)), sphere(0.2, ORC_SKIN, 8, 8)),
      node(matTRS(v3(0, 0.42, -0.02)), box(0.28, 0.1, 0.24, IRON_DARK)),
      // Oversized twin-barrel scrap cannon
      node(
        matTRS(v3(0.32, 0.02, -0.52), v3(Math.PI / 2, 0, 0)),
        cylinder(0.12, 0.14, 0.88, IRON_DARK, 8),
      ),
      node(matTRS(v3(0.32, 0.08, -0.4)), box(0.24, 0.22, 0.38, WAR_RED)),
      ...(fire ? [node(matTRS(v3(0.32, 0.02, -1.04)), sphere(0.22, FIRE_GLOW, 6, 8))] : []),
    ]),
  ]);
}

function buildOrcCell(anim: string, frame: number): SceneNode {
  const isOpen = anim === 'open';
  const pulse = frame === 1;
  return node(matIdentity(), undefined, [
    // Heavy steel floor slab
    node(matTRS(v3(0, 0.08, 0)), box(1.36, 0.16, 1.24, IRON_DARK)),
    // Caged Orc inside!
    node(matTRS(v3(0, 0.56, 0)), box(0.48, 0.52, 0.38, ORC_SKIN)),
    node(matTRS(v3(0, 0.94, 0)), sphere(0.22, ORC_SKIN, 8, 8)),
    // Cage pillars & top frame
    ...(!isOpen
      ? [
          node(matTRS(v3(-0.58, 0.62, -0.52)), cylinder(0.06, 0.06, 1.08, IRON, 6)),
          node(matTRS(v3(0.58, 0.62, -0.52)), cylinder(0.06, 0.06, 1.08, IRON, 6)),
          node(matTRS(v3(-0.58, 0.62, 0.52)), cylinder(0.06, 0.06, 1.08, IRON, 6)),
          node(matTRS(v3(0.58, 0.62, 0.52)), cylinder(0.06, 0.06, 1.08, IRON, 6)),
          node(matTRS(v3(-0.2, 0.62, -0.52)), cylinder(0.04, 0.04, 1.04, IRON, 6)),
          node(matTRS(v3(0.2, 0.62, -0.52)), cylinder(0.04, 0.04, 1.04, IRON, 6)),
          node(matTRS(v3(0, 1.18, 0)), box(1.32, 0.12, 1.2, IRON_DARK)),
          // Glowing red lock beacon on front
          node(matTRS(v3(0, 0.68, -0.58)), sphere(pulse ? 0.16 : 0.12, EYE_RED, 6, 8)),
        ]
      : [node(matTRS(v3(0, 0.65, 0)), sphere(0.28, PLAGUE_GLOW, 6, 8))]),
  ]);
}

function buildRivalTrooper(anim: string, frame: number): SceneNode {
  const fire = anim === 'attack' && frame === 1;
  return node(matIdentity(), undefined, [
    // Facing South (+Z) down the lane toward the Space Orcs!
    node(matTRS(v3(-0.16, 0.24, 0)), box(0.2, 0.48, 0.22, RIVAL_ARMOR)),
    node(matTRS(v3(0.16, 0.24, 0)), box(0.2, 0.48, 0.22, RIVAL_ARMOR)),
    node(matTRS(v3(0, 0.72, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.54, 0.5, 0.38, RIVAL_ARMOR)),
      node(matTRS(v3(-0.34, 0.12, 0)), sphere(0.2, RIVAL_BRONZE, 6, 8)),
      node(matTRS(v3(0.34, 0.12, 0)), sphere(0.2, RIVAL_BRONZE, 6, 8)),
      node(matTRS(v3(0, 0.34, 0.02)), sphere(0.2, RIVAL_BONE, 8, 8)),
      node(matTRS(v3(0, 0.34, 0.2)), box(0.18, 0.07, 0.06, PLAGUE_GLOW)),
      node(
        matTRS(v3(-0.24, 0.02, 0.44), v3(Math.PI / 2, 0, 0)),
        cylinder(0.06, 0.07, 0.64, IRON_DARK, 8),
      ),
      ...(fire ? [node(matTRS(v3(-0.24, 0.02, 0.84)), sphere(0.16, PLAGUE_GLOW, 6, 8))] : []),
    ]),
  ]);
}

function buildRivalBunker(anim: string, frame: number): SceneNode {
  const fire = anim === 'attack' && frame === 1;
  return node(matIdentity(), undefined, [
    node(matTRS(v3(0, 0.36, 0)), cylinder(0.95, 1.12, 0.72, RIVAL_ARMOR, 8)),
    node(matTRS(v3(0, 0.84, 0)), cylinder(0.72, 0.86, 0.32, RIVAL_BRONZE, 8)),
    // South-facing twin gun embrasures (+Z)
    node(
      matTRS(v3(-0.38, 0.52, 0.86), v3(Math.PI / 2, 0, 0)),
      cylinder(0.1, 0.12, 0.56, IRON_DARK, 8),
    ),
    node(
      matTRS(v3(0.38, 0.52, 0.86), v3(Math.PI / 2, 0, 0)),
      cylinder(0.1, 0.12, 0.56, IRON_DARK, 8),
    ),
    // Glowing toxic slit
    node(matTRS(v3(0, 0.62, 0.92)), box(0.56, 0.14, 0.1, fire ? FIRE_GLOW : PLAGUE_GLOW)),
    ...(fire
      ? [
          node(matTRS(v3(-0.38, 0.52, 1.2)), sphere(0.22, FIRE_GLOW, 6, 8)),
          node(matTRS(v3(0.38, 0.52, 1.2)), sphere(0.22, FIRE_GLOW, 6, 8)),
        ]
      : []),
  ]);
}

function buildSearchlight(anim: string, frame: number, total: number): SceneNode {
  const yaw = anim === 'sweep' ? Math.sin((frame / Math.max(1, total)) * Math.PI * 2) * 0.7 : 0;
  return node(matIdentity(), undefined, [
    node(matTRS(v3(0, 0.14, 0)), box(0.74, 0.28, 0.74, IRON_DARK)),
    node(matTRS(v3(0, 0.74, 0)), cylinder(0.18, 0.3, 1.05, IRON, 8)),
    node(matTRS(v3(0, 1.32, 0), v3(0, yaw, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.46, 0.36, 0.48, RIVAL_BRONZE)),
      node(matTRS(v3(0, 0, 0.28)), sphere(0.22, SEARCH_GLOW, 8, 8)),
    ]),
  ]);
}

function buildRivalBoss(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const hover = Math.sin(phase) * 0.08;
  const firing = anim === 'attack' && frame === 1;
  const vuln = anim === 'vulnerable';

  return node(matIdentity(), undefined, [
    // Massive stomping bronze-clad legs
    node(matTRS(v3(-0.48, 0.44, 0)), box(0.46, 0.88, 0.52, RIVAL_ARMOR)),
    node(matTRS(v3(0.48, 0.44, 0)), box(0.46, 0.88, 0.52, RIVAL_ARMOR)),
    // Towering Rival God Avatar torso facing South (+Z)
    node(matTRS(v3(0, 1.36 + hover, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(1.36, 1.05, 0.84, RIVAL_ARMOR)),
      node(matTRS(v3(0, 0.08, 0.34)), box(0.84, 0.74, 0.28, RIVAL_BRONZE)),
      // Glowing chest Weakspot Core (flashes gold when vulnerable!)
      node(
        matTRS(v3(0, 0.06, 0.5)),
        sphere(vuln ? 0.34 : 0.24, vuln ? PLAGUE_CORE : PLAGUE_GLOW, 8, 10),
      ),
      // Colossal horned bronze pauldrons
      node(matTRS(v3(-0.88, 0.26, 0)), sphere(0.46, RIVAL_BRONZE, 8, 10)),
      node(matTRS(v3(0.88, 0.26, 0)), sphere(0.46, RIVAL_BRONZE, 8, 10)),
      // Crowned skeletal horned head + glowing toxic eyes
      node(matTRS(v3(0, 0.78, 0.08)), sphere(0.38, RIVAL_BONE, 8, 10)),
      node(
        matTRS(v3(-0.42, 1.06, 0.02), v3(0, 0, 0.55)),
        cylinder(0.05, 0.14, 0.65, RIVAL_BRONZE, 6),
      ),
      node(
        matTRS(v3(0.42, 1.06, 0.02), v3(0, 0, -0.55)),
        cylinder(0.05, 0.14, 0.65, RIVAL_BRONZE, 6),
      ),
      node(matTRS(v3(-0.14, 0.8, 0.42)), sphere(0.07, PLAGUE_GLOW, 6, 6)),
      node(matTRS(v3(0.14, 0.8, 0.42)), sphere(0.07, PLAGUE_GLOW, 6, 6)),
      // Twin massive siege censer-cannons pointing South (+Z)
      node(
        matTRS(v3(-0.92, -0.1, 0.66), v3(Math.PI / 2, 0, 0)),
        cylinder(0.18, 0.24, 1.12, IRON_DARK, 8),
      ),
      node(
        matTRS(v3(0.92, -0.1, 0.66), v3(Math.PI / 2, 0, 0)),
        cylinder(0.18, 0.24, 1.12, IRON_DARK, 8),
      ),
      ...(firing
        ? [
            node(matTRS(v3(-0.92, -0.1, 1.28)), sphere(0.32, PLAGUE_GLOW, 8, 8)),
            node(matTRS(v3(0.92, -0.1, 1.28)), sphere(0.32, PLAGUE_GLOW, 8, 8)),
          ]
        : []),
    ]),
  ]);
}

export const ORC_RHYTHM_HD_MODELS: readonly SpriteModelSpec[] = [
  {
    id: 'orc_boss',
    size: 96,
    tiles: 2.3,
    pixelsPerUnit: 34,
    pivotYFrac: 0.78,
    directions: 1,
    hasTeamColor: false,
    animations: [
      { name: 'idle', frames: 2, fps: 4, loop: true },
      { name: 'walk', frames: 4, fps: 8, loop: true },
      { name: 'attack', frames: 3, fps: 10, loop: false },
      { name: 'chant', frames: 2, fps: 6, loop: true },
    ],
    build: buildOrcBoss,
  },
  {
    id: 'orc_drummer',
    size: 88,
    tiles: 2.1,
    pixelsPerUnit: 34,
    pivotYFrac: 0.76,
    directions: 1,
    hasTeamColor: false,
    animations: [
      { name: 'idle', frames: 2, fps: 4, loop: true },
      { name: 'beat', frames: 4, fps: 12, loop: true },
    ],
    build: buildOrcDrummer,
  },
  {
    id: 'orc_raider',
    size: 64,
    tiles: 1.5,
    pixelsPerUnit: 34,
    pivotYFrac: 0.78,
    directions: 1,
    hasTeamColor: false,
    animations: [
      { name: 'walk', frames: 4, fps: 8, loop: true },
      { name: 'attack', frames: 2, fps: 10, loop: false },
      { name: 'chant', frames: 2, fps: 6, loop: true },
    ],
    build: buildOrcRaider,
  },
  {
    id: 'orc_gunner',
    size: 76,
    tiles: 1.8,
    pixelsPerUnit: 34,
    pivotYFrac: 0.78,
    directions: 1,
    hasTeamColor: false,
    animations: [
      { name: 'walk', frames: 4, fps: 8, loop: true },
      { name: 'attack', frames: 2, fps: 10, loop: false },
    ],
    build: buildOrcGunner,
  },
  {
    id: 'orc_cell',
    size: 92,
    tiles: 2.2,
    pixelsPerUnit: 34,
    pivotYFrac: 0.76,
    directions: 1,
    hasTeamColor: false,
    animations: [
      { name: 'locked', frames: 2, fps: 4, loop: true },
      { name: 'open', frames: 2, fps: 6, loop: true },
    ],
    build: buildOrcCell,
  },
  {
    id: 'rival_trooper',
    size: 64,
    tiles: 1.5,
    pixelsPerUnit: 34,
    pivotYFrac: 0.78,
    directions: 1,
    hasTeamColor: false,
    animations: [
      { name: 'idle', frames: 2, fps: 4, loop: true },
      { name: 'attack', frames: 2, fps: 8, loop: false },
    ],
    build: buildRivalTrooper,
  },
  {
    id: 'rival_bunker',
    size: 104,
    tiles: 2.5,
    pixelsPerUnit: 34,
    pivotYFrac: 0.74,
    directions: 1,
    hasTeamColor: false,
    animations: [
      { name: 'idle', frames: 2, fps: 4, loop: true },
      { name: 'attack', frames: 2, fps: 8, loop: false },
    ],
    build: buildRivalBunker,
  },
  {
    id: 'rival_searchlight',
    size: 80,
    tiles: 1.9,
    pixelsPerUnit: 34,
    pivotYFrac: 0.78,
    directions: 1,
    hasTeamColor: false,
    animations: [{ name: 'sweep', frames: 4, fps: 6, loop: true }],
    build: buildSearchlight,
  },
  {
    id: 'rival_boss',
    size: 168,
    tiles: 4.0,
    pixelsPerUnit: 32,
    pivotYFrac: 0.76,
    directions: 1,
    hasTeamColor: false,
    animations: [
      { name: 'idle', frames: 2, fps: 4, loop: true },
      { name: 'attack', frames: 3, fps: 9, loop: false },
      { name: 'vulnerable', frames: 2, fps: 6, loop: true },
    ],
    build: buildRivalBoss,
  },
];
