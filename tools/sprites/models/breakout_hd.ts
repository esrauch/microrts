/**
 * Dedicated HD 3D models for all 13 animated/rotating SC2 "Breakout" units & turrets
 * (all facing North / -Z at direction 0, baked via `tools/sprites/bake_hd.ts`).
 */
import { matIdentity, matTRS, v3 } from '../math';
import { type SceneNode, box, cylinder, mat, node, sphere, teamMat } from '../mesh';
import type { SpriteModelSpec } from './types';

const STEEL = mat(0x7c8a98, { shininess: 42, specular: 0.55 });
const STEEL_DARK = mat(0x46525e, { shininess: 32, specular: 0.42 });
const CHARCOAL = mat(0x282f38, { shininess: 24, specular: 0.35 });
const GUN = mat(0x232830, { shininess: 56, specular: 0.65 });
const GOLD = mat(0xd8a642, { shininess: 52, specular: 0.72 });
const WHITE = mat(0xdce5ee, { shininess: 34, specular: 0.45 });
const SCV_YELLOW = mat(0xd49a2a, { shininess: 36, specular: 0.48 });
const VISOR_CYAN = mat(0x5ef5ff, { emissive: 0.92, shininess: 64, specular: 0.9 });
const VISOR_GOLD = mat(0xffdc70, { emissive: 0.88, shininess: 64, specular: 0.85 });
const VISOR_VIOLET = mat(0xdc68ff, { emissive: 0.92, shininess: 64, specular: 0.9 });
const EMERALD = mat(0x42ff96, { emissive: 0.95, castShadow: false });
const AMBER = mat(0xffa638, { emissive: 0.85 });
const FLASH = mat(0xffe680, { emissive: 1.0, castShadow: false });
const ION = mat(0x64dcff, { emissive: 0.96, castShadow: false });
const RED_GLOW = mat(0xff4238, { emissive: 0.95 });
const ZERG_CHITIN = mat(0x523456, { shininess: 46, specular: 0.62 });
const ZERG_FLESH = mat(0x7c4666, { shininess: 28, specular: 0.38 });
const ZERG_BONE = mat(0xcab68c, { shininess: 32, specular: 0.42 });
const ACID_GLOW = mat(0x88ff44, { emissive: 0.92, castShadow: false });
const PROTOSS_GOLD = mat(0xdcb454, { shininess: 62, specular: 0.8 });
const PROTOSS_BRONZE = mat(0x785d32, { shininess: 48, specular: 0.6 });
const ICE_FUR = mat(0xd5e4ef, { shininess: 18, specular: 0.22 });
const PRIMAL_MOSS = mat(0x3a643c, { shininess: 32, specular: 0.4 });
const PRIMAL_CRIMSON = mat(0x8c2824, { shininess: 44, specular: 0.56 });
const PRIMAL_AMBER = mat(0xd47e28, { shininess: 46, specular: 0.58 });
const LAVA_GLOW = mat(0xff6820, { emissive: 0.96, castShadow: false });
const TEAM = teamMat({ shininess: 38, specular: 0.5 });

function buildTosh(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const stride = anim === 'walk' ? Math.sin(phase) * 0.22 : 0;
  const bob = anim === 'walk' ? Math.abs(Math.sin(phase)) * 0.05 : 0;
  const rec = anim === 'attack' && frame === 1 ? 0.14 : 0;
  return node(matIdentity(), undefined, [
    // Legs
    node(matTRS(v3(-0.14, 0.28, stride)), box(0.16, 0.54, 0.18, CHARCOAL)),
    node(matTRS(v3(0.14, 0.28, -stride)), box(0.16, 0.54, 0.18, CHARCOAL)),
    // Flowing dark stealth coat tail (+Z behind)
    node(matTRS(v3(0, 0.44 + bob, 0.2), v3(0.24, 0, 0)), box(0.42, 0.52, 0.08, CHARCOAL)),
    // Sleek obsidian chest + gold Spectre shoulder pauldrons
    node(matTRS(v3(0, 0.78 + bob, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.48, 0.48, 0.3, STEEL_DARK)),
      node(matTRS(v3(-0.3, 0.12, 0)), sphere(0.16, GOLD, 6, 8)),
      node(matTRS(v3(0.3, 0.12, 0)), sphere(0.16, GOLD, 6, 8)),
      // Glowing cyan psionic capacitor spine pack
      node(matTRS(v3(0, 0.04, 0.2)), box(0.22, 0.34, 0.12, CHARCOAL)),
      node(matTRS(v3(0, 0.06, 0.27)), box(0.1, 0.24, 0.04, VISOR_CYAN)),
      // Spectre helmet + glowing cyan visor
      node(matTRS(v3(0, 0.38, -0.02)), sphere(0.19, CHARCOAL, 8, 10)),
      node(matTRS(v3(0, 0.39, -0.17)), box(0.22, 0.08, 0.08, VISOR_CYAN)),
      // Long twin-rail Psi-Sniper Rifle pointing -Z
      node(
        matTRS(v3(0.22, 0.02, -0.44 + rec), v3(Math.PI / 2, 0, 0)),
        cylinder(0.045, 0.055, 0.92, GUN, 8),
      ),
      node(matTRS(v3(0.22, 0.06, -0.5 + rec)), box(0.04, 0.04, 0.62, VISOR_CYAN)),
      ...(anim === 'attack' && frame === 1
        ? [node(matTRS(v3(0.22, 0.02, -0.96)), sphere(0.14, VISOR_CYAN, 6, 8))]
        : []),
    ]),
  ]);
}

function buildMarine(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const stride = anim === 'walk' ? Math.sin(phase) * 0.2 : 0;
  const bob = anim === 'walk' ? Math.abs(Math.sin(phase)) * 0.05 : 0;
  const rec = anim === 'attack' && frame === 1 ? 0.1 : 0;
  return node(matIdentity(), undefined, [
    node(matTRS(v3(-0.16, 0.25, stride)), box(0.2, 0.48, 0.22, STEEL_DARK)),
    node(matTRS(v3(0.16, 0.25, -stride)), box(0.2, 0.48, 0.22, STEEL_DARK)),
    node(matTRS(v3(0, 0.72 + bob, 0)), undefined, [
      // Bulky CMC power armor torso + backpack
      node(matTRS(v3(0, 0, 0)), box(0.56, 0.5, 0.38, STEEL)),
      node(matTRS(v3(0, 0.06, 0.26)), box(0.42, 0.44, 0.2, STEEL_DARK)),
      // Iconic oversized rounded SC Marine shoulder pauldrons (team colored!)
      node(matTRS(v3(-0.36, 0.12, 0)), sphere(0.24, TEAM, 8, 10)),
      node(matTRS(v3(0.36, 0.12, 0)), sphere(0.24, TEAM, 8, 10)),
      // Helmet + gold visor
      node(matTRS(v3(0, 0.34, -0.02)), sphere(0.21, STEEL, 8, 10)),
      node(matTRS(v3(0, 0.35, -0.19)), box(0.2, 0.09, 0.08, VISOR_GOLD)),
      // C-14 Gauss Rifle
      node(matTRS(v3(0.22, -0.02, -0.4 + rec)), box(0.14, 0.18, 0.66, GUN)),
      ...(anim === 'attack' && frame === 1
        ? [node(matTRS(v3(0.22, -0.02, -0.8)), sphere(0.14, FLASH, 6, 8))]
        : []),
    ]),
  ]);
}

function buildMarauder(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const stride = anim === 'walk' ? Math.sin(phase) * 0.18 : 0;
  const bob = anim === 'walk' ? Math.abs(Math.sin(phase)) * 0.04 : 0;
  const rec = anim === 'attack' && frame === 1 ? 0.12 : 0;
  return node(matIdentity(), undefined, [
    node(matTRS(v3(-0.22, 0.28, stride)), box(0.26, 0.54, 0.28, CHARCOAL)),
    node(matTRS(v3(0.22, 0.28, -stride)), box(0.26, 0.54, 0.28, CHARCOAL)),
    node(matTRS(v3(0, 0.8 + bob, 0)), undefined, [
      node(matTRS(v3(0, 0, 0.02)), box(0.76, 0.6, 0.52, STEEL_DARK)),
      // Giant angular team-colored shoulder blocks
      node(matTRS(v3(-0.46, 0.16, 0)), box(0.34, 0.38, 0.52, TEAM)),
      node(matTRS(v3(0.46, 0.16, 0)), box(0.34, 0.38, 0.52, TEAM)),
      // Armored hood & visor
      node(matTRS(v3(0, 0.38, -0.04)), box(0.42, 0.28, 0.38, STEEL)),
      node(matTRS(v3(0, 0.36, -0.24)), box(0.24, 0.1, 0.06, VISOR_CYAN)),
      // Twin Punisher forearm grenade launchers
      node(matTRS(v3(-0.42, -0.08, -0.36 + rec)), box(0.2, 0.22, 0.58, GUN)),
      node(matTRS(v3(0.42, -0.08, -0.36 + rec)), box(0.2, 0.22, 0.58, GUN)),
      node(matTRS(v3(-0.42, -0.08, -0.66 + rec)), box(0.14, 0.14, 0.08, AMBER)),
      node(matTRS(v3(0.42, -0.08, -0.66 + rec)), box(0.14, 0.14, 0.08, AMBER)),
    ]),
  ]);
}

function buildMedic(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const stride = anim === 'walk' ? Math.sin(phase) * 0.19 : 0;
  const bob = anim === 'walk' ? Math.abs(Math.sin(phase)) * 0.04 : 0;
  return node(matIdentity(), undefined, [
    node(matTRS(v3(-0.14, 0.24, stride)), box(0.17, 0.46, 0.18, STEEL_DARK)),
    node(matTRS(v3(0.14, 0.24, -stride)), box(0.17, 0.46, 0.18, STEEL_DARK)),
    node(matTRS(v3(0, 0.7 + bob, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.5, 0.48, 0.34, WHITE)),
      node(matTRS(v3(-0.32, 0.1, 0)), sphere(0.19, TEAM, 6, 8)),
      node(matTRS(v3(0.32, 0.1, 0)), sphere(0.19, TEAM, 6, 8)),
      // Left-arm armored medical buckler with bright emerald cross
      node(matTRS(v3(-0.36, 0.0, -0.26)), box(0.1, 0.48, 0.4, WHITE)),
      node(matTRS(v3(-0.42, 0.0, -0.26)), box(0.04, 0.24, 0.08, EMERALD)),
      node(matTRS(v3(-0.42, 0.0, -0.26)), box(0.04, 0.08, 0.24, EMERALD)),
      // White helm + emerald visor
      node(matTRS(v3(0, 0.34, -0.02)), sphere(0.19, WHITE, 8, 10)),
      node(matTRS(v3(0, 0.34, -0.18)), box(0.18, 0.08, 0.06, EMERALD)),
      ...(anim === 'attack'
        ? [node(matTRS(v3(0.22, 0.04, -0.34)), sphere(0.12, EMERALD, 6, 8))]
        : []),
    ]),
  ]);
}

function buildScv(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const hover = 0.22 + Math.sin(phase) * 0.04;
  return node(matTRS(v3(0, hover, 0)), undefined, [
    // Heavy yellow industrial exo-frame & thruster base
    node(matTRS(v3(0, 0.12, 0)), cylinder(0.32, 0.38, 0.24, CHARCOAL, 10)),
    node(matTRS(v3(0, 0.5, 0.06)), box(0.64, 0.54, 0.52, SCV_YELLOW)),
    node(matTRS(v3(0, 0.56, 0.34)), box(0.46, 0.42, 0.14, TEAM)),
    // Cockpit dome
    node(matTRS(v3(0, 0.82, -0.04)), sphere(0.24, ION, 8, 10)),
    // Twin articulated welding & clamp arms
    node(matTRS(v3(-0.42, 0.44, -0.3)), box(0.16, 0.18, 0.56, STEEL)),
    node(matTRS(v3(0.42, 0.44, -0.3)), box(0.16, 0.18, 0.56, STEEL)),
    ...(anim === 'attack' ? [node(matTRS(v3(0.42, 0.44, -0.64)), sphere(0.14, FLASH, 6, 8))] : []),
  ]);
}

function buildHellion(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const bounce = anim === 'walk' ? Math.sin(phase) * 0.03 : 0;
  return node(matTRS(v3(0, bounce, 0)), undefined, [
    // 4 knobby black off-road wheels
    node(
      matTRS(v3(-0.48, 0.2, -0.44), v3(0, 0, Math.PI / 2)),
      cylinder(0.2, 0.2, 0.18, CHARCOAL, 10),
    ),
    node(
      matTRS(v3(0.48, 0.2, -0.44), v3(0, 0, Math.PI / 2)),
      cylinder(0.2, 0.2, 0.18, CHARCOAL, 10),
    ),
    node(
      matTRS(v3(-0.52, 0.24, 0.44), v3(0, 0, Math.PI / 2)),
      cylinder(0.24, 0.24, 0.22, CHARCOAL, 10),
    ),
    node(
      matTRS(v3(0.52, 0.24, 0.44), v3(0, 0, Math.PI / 2)),
      cylinder(0.24, 0.24, 0.22, CHARCOAL, 10),
    ),
    // Sleek armored buggy chassis
    node(matTRS(v3(0, 0.34, 0.06)), box(0.76, 0.26, 1.18, STEEL)),
    node(matTRS(v3(0, 0.46, 0.1)), box(0.6, 0.12, 0.88, TEAM)),
    node(matTRS(v3(0, 0.32, -0.58)), box(0.54, 0.2, 0.28, STEEL_DARK)),
    // Roof Infernal Flamethrower turret
    node(matTRS(v3(0, 0.62, 0.04)), cylinder(0.22, 0.26, 0.24, STEEL_DARK, 10)),
    node(matTRS(v3(0, 0.66, -0.48), v3(Math.PI / 2, 0, 0)), cylinder(0.07, 0.09, 0.82, GUN, 8)),
    node(matTRS(v3(0, 0.66, -0.92)), box(0.14, 0.14, 0.12, AMBER)),
  ]);
}

function buildDiamondback(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const hover = 0.24 + Math.sin(phase) * 0.05;
  const rec = anim === 'attack' && frame === 1 ? 0.18 : 0;
  return node(matTRS(v3(0, hover, 0)), undefined, [
    // Glowing blue anti-grav hover pods underneath
    node(matTRS(v3(-0.42, -0.06, 0.1)), cylinder(0.2, 0.26, 0.1, ION, 8)),
    node(matTRS(v3(0.42, -0.06, 0.1)), cylinder(0.2, 0.26, 0.1, ION, 8)),
    // Iconic twin-prong diamond hover chassis
    node(matTRS(v3(0, 0.16, 0.12)), box(1.16, 0.28, 0.96, STEEL)),
    node(matTRS(v3(-0.42, 0.18, -0.52)), box(0.32, 0.24, 0.68, TEAM)),
    node(matTRS(v3(0.42, 0.18, -0.52)), box(0.32, 0.24, 0.68, TEAM)),
    // Top railgun turret
    node(matTRS(v3(0, 0.44, 0.08)), box(0.56, 0.28, 0.64, STEEL_DARK)),
    node(matTRS(v3(0, 0.48, -0.48 + rec)), box(0.18, 0.14, 0.96, GUN)),
    node(matTRS(v3(0, 0.52, -0.54 + rec)), box(0.08, 0.06, 0.82, ION)),
  ]);
}

function buildSiegeTank(anim: string, frame: number, total: number): SceneNode {
  const sieged = anim === 'siege_idle' || anim === 'siege_attack';
  const firing = (anim === 'attack' || anim === 'siege_attack') && frame === 1;
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const rumble = anim === 'walk' ? Math.sin(phase) * 0.025 : 0;
  const rec = firing ? (sieged ? 0.28 : 0.14) : 0;

  return node(matTRS(v3(0, rumble, 0)), undefined, [
    // Extending hydraulic Siege Mode X-brace outrigger stabilizer legs!
    ...(sieged
      ? [
          node(
            matTRS(v3(-0.78, 0.16, -0.74), v3(0, Math.PI / 4, 0)),
            box(0.22, 0.24, 0.72, STEEL_DARK),
          ),
          node(
            matTRS(v3(0.78, 0.16, -0.74), v3(0, -Math.PI / 4, 0)),
            box(0.22, 0.24, 0.72, STEEL_DARK),
          ),
          node(
            matTRS(v3(-0.78, 0.16, 0.74), v3(0, -Math.PI / 4, 0)),
            box(0.22, 0.24, 0.72, STEEL_DARK),
          ),
          node(
            matTRS(v3(0.78, 0.16, 0.74), v3(0, Math.PI / 4, 0)),
            box(0.22, 0.24, 0.72, STEEL_DARK),
          ),
          node(matTRS(v3(-0.98, 0.08, -0.94)), box(0.24, 0.16, 0.24, SCV_YELLOW)),
          node(matTRS(v3(0.98, 0.08, -0.94)), box(0.24, 0.16, 0.24, SCV_YELLOW)),
          node(matTRS(v3(-0.98, 0.08, 0.94)), box(0.24, 0.16, 0.24, SCV_YELLOW)),
          node(matTRS(v3(0.98, 0.08, 0.94)), box(0.24, 0.16, 0.24, SCV_YELLOW)),
        ]
      : []),
    // Heavy dual armored treads
    node(matTRS(v3(-0.62, 0.24, 0)), box(0.36, 0.44, 1.48, CHARCOAL)),
    node(matTRS(v3(0.62, 0.24, 0)), box(0.36, 0.44, 1.48, CHARCOAL)),
    // Sloped main tank hull + team glacis
    node(matTRS(v3(0, 0.42, 0.02)), box(0.98, 0.38, 1.28, STEEL)),
    node(matTRS(v3(0, 0.48, -0.56)), box(0.74, 0.24, 0.24, TEAM)),
    // Turret
    node(matTRS(v3(0, 0.78, 0.06)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(sieged ? 0.96 : 0.76, 0.38, sieged ? 0.92 : 0.78, STEEL_DARK)),
      node(matTRS(v3(0, 0.22, 0.04)), box(0.58, 0.12, 0.56, TEAM)),
      ...(sieged
        ? [
            // Massive extended Crucio Shock Cannon!
            node(
              matTRS(v3(0, 0.04, -0.84 + rec), v3(Math.PI / 2, 0, 0)),
              cylinder(0.11, 0.14, 1.24, GUN, 10),
            ),
            node(matTRS(v3(0, 0.04, -1.46 + rec)), box(0.26, 0.26, 0.18, AMBER)),
            ...(firing ? [node(matTRS(v3(0, 0.04, -1.72)), sphere(0.34, FLASH, 8, 10))] : []),
          ]
        : [
            // Compact twin Tank Mode barrels
            node(
              matTRS(v3(-0.14, 0.02, -0.62 + rec), v3(Math.PI / 2, 0, 0)),
              cylinder(0.06, 0.075, 0.78, GUN, 8),
            ),
            node(
              matTRS(v3(0.14, 0.02, -0.62 + rec), v3(Math.PI / 2, 0, 0)),
              cylinder(0.06, 0.075, 0.78, GUN, 8),
            ),
          ]),
    ]),
  ]);
}

function buildThor(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const stomp = anim === 'walk' ? Math.sin(phase) * 0.24 : 0;
  const bob = anim === 'walk' ? Math.abs(Math.sin(phase)) * 0.08 : 0;
  const rec = anim === 'attack' && frame === 1 ? 0.18 : 0;
  return node(matIdentity(), undefined, [
    // Massive hydraulic mech legs
    node(matTRS(v3(-0.46, 0.44, stomp)), box(0.42, 0.88, 0.52, CHARCOAL)),
    node(matTRS(v3(0.46, 0.44, -stomp)), box(0.42, 0.88, 0.52, CHARCOAL)),
    // Towering blocky armored torso
    node(matTRS(v3(0, 1.18 + bob, 0)), undefined, [
      node(matTRS(v3(0, 0, 0.06)), box(1.36, 0.88, 1.02, STEEL)),
      // Command head & glowing amber cockpit
      node(matTRS(v3(0, 0.42, -0.34)), box(0.56, 0.42, 0.48, STEEL_DARK)),
      node(matTRS(v3(0, 0.42, -0.6)), box(0.36, 0.16, 0.06, AMBER)),
      // Twin massive shoulder Javelin missile racks (team-colored!)
      node(matTRS(v3(-0.62, 0.56, 0.22)), box(0.48, 0.44, 0.68, TEAM)),
      node(matTRS(v3(0.62, 0.56, 0.22)), box(0.48, 0.44, 0.68, TEAM)),
      node(matTRS(v3(-0.62, 0.56, -0.14)), box(0.36, 0.3, 0.06, AMBER)),
      node(matTRS(v3(0.62, 0.56, -0.14)), box(0.36, 0.3, 0.06, AMBER)),
      // Twin oversized forearm Thor's Hammer cannons
      node(matTRS(v3(-0.88, -0.06, -0.38 + rec)), box(0.34, 0.36, 1.08, GUN)),
      node(matTRS(v3(0.88, -0.06, -0.38 + rec)), box(0.34, 0.36, 1.08, GUN)),
      ...(anim === 'attack' && frame === 1
        ? [
            node(matTRS(v3(-0.88, -0.06, -0.98)), sphere(0.24, FLASH, 6, 8)),
            node(matTRS(v3(0.88, -0.06, -0.98)), sphere(0.24, FLASH, 6, 8)),
          ]
        : []),
    ]),
  ]);
}

function buildBattlecruiser(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const hover = 1.25 + Math.sin(phase) * 0.07;
  return node(matTRS(v3(0, hover, 0)), undefined, [
    // Central Armored Spine & Elevated Command Bridge
    node(matTRS(v3(0, 0, 0.05)), box(0.76, 0.42, 2.1, STEEL)),
    node(matTRS(v3(0, 0.3, -0.1)), box(0.56, 0.32, 0.96, STEEL_DARK)),
    node(matTRS(v3(0, 0.38, -0.42)), box(0.36, 0.14, 0.28, ION)),
    // Iconic Front Minotaur Hammerhead Prow!
    node(matTRS(v3(0, 0.04, -0.94)), box(1.88, 0.4, 0.72, STEEL)),
    node(matTRS(v3(-0.62, 0.12, -0.96)), box(0.54, 0.26, 0.58, TEAM)),
    node(matTRS(v3(0.62, 0.12, -0.96)), box(0.54, 0.26, 0.58, TEAM)),
    // Glowing Yamato Plasma Core in nose
    node(matTRS(v3(0, 0.06, -1.32)), sphere(0.2, ION, 8, 10)),
    // Twin Rear Engine Nacelles + Flickering Cyan Ion Thrusters!
    node(matTRS(v3(-0.78, 0, 0.72)), box(0.52, 0.36, 1.02, STEEL_DARK)),
    node(matTRS(v3(0.78, 0, 0.72)), box(0.52, 0.36, 1.02, STEEL_DARK)),
    node(matTRS(v3(-0.78, 0.18, 0.72)), box(0.38, 0.12, 0.68, TEAM)),
    node(matTRS(v3(0.78, 0.18, 0.72)), box(0.38, 0.12, 0.68, TEAM)),
    node(matTRS(v3(-0.78, 0, 1.36), v3(Math.PI / 2, 0, 0)), cylinder(0.18, 0.04, 0.44, ION, 8)),
    node(matTRS(v3(0.78, 0, 1.36), v3(Math.PI / 2, 0, 0)), cylinder(0.18, 0.04, 0.44, ION, 8)),
    ...(anim === 'attack' ? [node(matTRS(v3(0, -0.1, -1.24)), sphere(0.18, ION, 6, 8))] : []),
  ]);
}

function buildGhost(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const stride = anim === 'walk' ? Math.sin(phase) * 0.2 : 0;
  const bob = anim === 'walk' ? Math.abs(Math.sin(phase)) * 0.04 : 0;
  return node(matIdentity(), undefined, [
    node(matTRS(v3(-0.13, 0.26, stride)), box(0.15, 0.5, 0.16, CHARCOAL)),
    node(matTRS(v3(0.13, 0.26, -stride)), box(0.15, 0.5, 0.16, CHARCOAL)),
    node(matTRS(v3(0, 0.74 + bob, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.44, 0.46, 0.28, CHARCOAL)),
      node(matTRS(v3(-0.26, 0.1, 0)), box(0.14, 0.18, 0.24, TEAM)),
      node(matTRS(v3(0.26, 0.1, 0)), box(0.14, 0.18, 0.24, TEAM)),
      node(matTRS(v3(0, 0.36, -0.02)), sphere(0.18, STEEL_DARK, 8, 10)),
      node(matTRS(v3(0, 0.36, -0.17)), box(0.2, 0.08, 0.07, VISOR_VIOLET)),
      node(matTRS(v3(0.2, 0.02, -0.44), v3(Math.PI / 2, 0, 0)), cylinder(0.04, 0.05, 0.86, GUN, 8)),
    ]),
  ]);
}

function buildRaven(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const hover = 1.05 + Math.sin(phase) * 0.07;
  const spin = phase;
  return node(matTRS(v3(0, hover, 0)), undefined, [
    // Sleek central drone fuselage & swept sensor wings
    node(matTRS(v3(0, 0, 0)), box(0.52, 0.28, 1.08, STEEL)),
    node(matTRS(v3(0, 0.02, 0.06)), box(1.56, 0.14, 0.52, STEEL_DARK)),
    node(matTRS(v3(-0.56, 0.06, 0.08)), box(0.36, 0.18, 0.56, TEAM)),
    node(matTRS(v3(0.56, 0.06, 0.08)), box(0.36, 0.18, 0.56, TEAM)),
    node(matTRS(v3(0, 0, -0.54)), sphere(0.16, RED_GLOW, 6, 8)),
    // Spinning top radar dish
    node(matTRS(v3(0, 0.32, 0.04), v3(0, spin, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), cylinder(0.26, 0.18, 0.12, STEEL, 10)),
      node(matTRS(v3(0, 0.1, -0.14)), box(0.36, 0.14, 0.06, RED_GLOW)),
    ]),
  ]);
}

function buildTurret(_anim: string, frame: number, total: number): SceneNode {
  const spin = (frame / Math.max(1, total)) * Math.PI * 2;
  return node(matIdentity(), undefined, [
    // Heavy bolted octagonal pedestal base (stays stationary)
    node(matTRS(v3(0, 0.16, 0)), cylinder(0.68, 0.78, 0.32, STEEL_DARK, 8)),
    node(matTRS(v3(0, 0.42, 0)), cylinder(0.46, 0.56, 0.26, STEEL, 8)),
    // Rotating upper twin-pod missile & radar head
    node(matTRS(v3(0, 0.76, 0), v3(0, spin, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.52, 0.36, 0.56, STEEL)),
      node(matTRS(v3(-0.46, 0.04, 0)), box(0.34, 0.34, 0.72, TEAM)),
      node(matTRS(v3(0.46, 0.04, 0)), box(0.34, 0.34, 0.72, TEAM)),
      node(matTRS(v3(-0.46, 0.04, -0.38)), box(0.24, 0.22, 0.08, AMBER)),
      node(matTRS(v3(0.46, 0.04, -0.38)), box(0.24, 0.22, 0.08, AMBER)),
      // Top radar dish + glowing red sensor core
      node(matTRS(v3(0, 0.32, 0.06)), box(0.48, 0.24, 0.1, STEEL)),
      node(matTRS(v3(0, 0.32, -0.02)), sphere(0.11, RED_GLOW, 6, 8)),
    ]),
  ]);
}

function buildNova(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const stride = anim === 'walk' ? Math.sin(phase) * 0.22 : 0;
  const bob = anim === 'walk' ? Math.abs(Math.sin(phase)) * 0.05 : 0;
  const rec = anim === 'attack' && frame === 1 ? 0.14 : 0;
  return node(matIdentity(), undefined, [
    // Legs
    node(matTRS(v3(-0.13, 0.28, stride)), box(0.14, 0.52, 0.16, STEEL_DARK)),
    node(matTRS(v3(0.13, 0.28, -stride)), box(0.14, 0.52, 0.16, STEEL_DARK)),
    // Sleek silver-graphite Terran Hostile Environment Suit
    node(matTRS(v3(0, 0.76 + bob, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.42, 0.46, 0.26, STEEL)),
      node(matTRS(v3(-0.25, 0.12, 0)), sphere(0.13, WHITE, 6, 8)),
      node(matTRS(v3(0.25, 0.12, 0)), sphere(0.13, WHITE, 6, 8)),
      // Glowing cyan Ghost cloak emitter spine
      node(matTRS(v3(0, 0.04, 0.17)), box(0.16, 0.3, 0.08, CHARCOAL)),
      node(matTRS(v3(0, 0.06, 0.22)), box(0.08, 0.22, 0.04, VISOR_CYAN)),
      // Head + iconic golden ponytail + cyan Ghost optics
      node(matTRS(v3(0, 0.36, -0.02)), sphere(0.17, WHITE, 8, 10)),
      node(matTRS(v3(0, 0.37, -0.15)), box(0.2, 0.07, 0.07, VISOR_CYAN)),
      node(matTRS(v3(0, 0.36, 0.18), v3(0.35, 0, 0)), box(0.12, 0.34, 0.1, VISOR_GOLD)),
      // Long C-20A Canister Sniper Rifle pointing -Z
      node(
        matTRS(v3(0.2, 0.03, -0.48 + rec), v3(Math.PI / 2, 0, 0)),
        cylinder(0.04, 0.05, 0.98, GUN, 8),
      ),
      node(matTRS(v3(0.2, 0.08, -0.52 + rec)), box(0.04, 0.04, 0.58, VISOR_CYAN)),
      ...(anim === 'attack' && frame === 1
        ? [node(matTRS(v3(0.2, 0.03, -1.0)), sphere(0.15, FLASH, 6, 8))]
        : []),
    ]),
  ]);
}

function buildSpectre(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const stride = anim === 'walk' ? Math.sin(phase) * 0.22 : 0;
  const bob = anim === 'walk' ? Math.abs(Math.sin(phase)) * 0.05 : 0;
  const rec = anim === 'attack' && frame === 1 ? 0.14 : 0;
  return node(matIdentity(), undefined, [
    node(matTRS(v3(-0.14, 0.28, stride)), box(0.16, 0.54, 0.18, CHARCOAL)),
    node(matTRS(v3(0.14, 0.28, -stride)), box(0.16, 0.54, 0.18, CHARCOAL)),
    node(matTRS(v3(0, 0.44 + bob, 0.2), v3(0.24, 0, 0)), box(0.42, 0.52, 0.08, CHARCOAL)),
    node(matTRS(v3(0, 0.78 + bob, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.46, 0.48, 0.3, STEEL_DARK)),
      node(matTRS(v3(-0.29, 0.12, 0)), sphere(0.15, TEAM, 6, 8)),
      node(matTRS(v3(0.29, 0.12, 0)), sphere(0.15, TEAM, 6, 8)),
      node(matTRS(v3(0, 0.04, 0.2)), box(0.2, 0.32, 0.12, CHARCOAL)),
      node(matTRS(v3(0, 0.06, 0.27)), box(0.1, 0.22, 0.04, VISOR_VIOLET)),
      node(matTRS(v3(0, 0.38, -0.02)), sphere(0.19, CHARCOAL, 8, 10)),
      node(matTRS(v3(0, 0.39, -0.17)), box(0.22, 0.08, 0.08, VISOR_VIOLET)),
      node(
        matTRS(v3(0.22, 0.02, -0.44 + rec), v3(Math.PI / 2, 0, 0)),
        cylinder(0.045, 0.055, 0.9, GUN, 8),
      ),
      node(matTRS(v3(0.22, 0.06, -0.5 + rec)), box(0.04, 0.04, 0.56, VISOR_VIOLET)),
    ]),
  ]);
}

function buildReaper(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const stride = anim === 'walk' ? Math.sin(phase) * 0.26 : 0;
  const bob = anim === 'walk' ? 0.08 + Math.abs(Math.sin(phase)) * 0.08 : 0;
  return node(matIdentity(), undefined, [
    node(matTRS(v3(-0.13, 0.26, stride)), box(0.15, 0.5, 0.16, CHARCOAL)),
    node(matTRS(v3(0.13, 0.26, -stride)), box(0.15, 0.5, 0.16, CHARCOAL)),
    node(matTRS(v3(0, 0.74 + bob, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.42, 0.42, 0.28, TEAM)),
      node(matTRS(v3(0, 0.32, -0.02)), sphere(0.17, CHARCOAL, 8, 10)),
      node(matTRS(v3(0, 0.33, -0.15)), box(0.18, 0.08, 0.08, AMBER)),
      // Twin Jump-Jet pack + thruster glow
      node(matTRS(v3(-0.14, 0.06, 0.22)), cylinder(0.09, 0.1, 0.38, STEEL_DARK, 8)),
      node(matTRS(v3(0.14, 0.06, 0.22)), cylinder(0.09, 0.1, 0.38, STEEL_DARK, 8)),
      node(matTRS(v3(-0.14, -0.18, 0.24)), sphere(0.09, AMBER, 6, 8)),
      node(matTRS(v3(0.14, -0.18, 0.24)), sphere(0.09, AMBER, 6, 8)),
      // Dual P-45 Gauss Pistols
      node(matTRS(v3(-0.28, 0.0, -0.26)), box(0.1, 0.1, 0.36, GUN)),
      node(matTRS(v3(0.28, 0.0, -0.26)), box(0.1, 0.1, 0.36, GUN)),
      ...(anim === 'attack' && frame === 1
        ? [
            node(matTRS(v3(-0.28, 0.0, -0.48)), sphere(0.09, FLASH, 6, 8)),
            node(matTRS(v3(0.28, 0.0, -0.48)), sphere(0.09, FLASH, 6, 8)),
          ]
        : []),
    ]),
  ]);
}

function buildViking(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const hover = 1.12 + Math.sin(phase) * 0.06;
  return node(matTRS(v3(0, hover, 0)), undefined, [
    // Sleek central fighter fuselage + armored cockpit
    node(matTRS(v3(0, 0, -0.1)), box(0.42, 0.26, 1.48, STEEL)),
    node(matTRS(v3(0, 0.15, -0.34)), box(0.28, 0.14, 0.44, VISOR_CYAN)),
    // Swept variable-geometry wings + team stripes
    node(matTRS(v3(-0.62, -0.02, 0.08), v3(0, 0.32, 0)), box(0.95, 0.1, 0.48, STEEL_DARK)),
    node(matTRS(v3(0.62, -0.02, 0.08), v3(0, -0.32, 0)), box(0.95, 0.1, 0.48, STEEL_DARK)),
    node(matTRS(v3(-0.56, 0.04, 0.06), v3(0, 0.32, 0)), box(0.55, 0.1, 0.3, TEAM)),
    node(matTRS(v3(0.56, 0.04, 0.06), v3(0, -0.32, 0)), box(0.55, 0.1, 0.3, TEAM)),
    // Dual rear ion afterburners
    node(matTRS(v3(-0.18, 0, 0.72)), sphere(0.14, ION, 6, 8)),
    node(matTRS(v3(0.18, 0, 0.72)), sphere(0.14, ION, 6, 8)),
    // Wing-mounted Lanzer torpedo pods
    node(matTRS(v3(-0.46, -0.08, -0.25)), box(0.16, 0.14, 0.5, GUN)),
    node(matTRS(v3(0.46, -0.08, -0.25)), box(0.16, 0.14, 0.5, GUN)),
    ...(anim === 'attack' && frame === 1
      ? [
          node(matTRS(v3(-0.46, -0.08, -0.58)), sphere(0.14, ION, 6, 8)),
          node(matTRS(v3(0.46, -0.08, -0.58)), sphere(0.14, ION, 6, 8)),
        ]
      : []),
  ]);
}

function buildBanshee(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const hover = 1.08 + Math.sin(phase) * 0.06;
  return node(matTRS(v3(0, hover, 0)), undefined, [
    // Sleek stealth gunship hull + tinted canopy
    node(matTRS(v3(0, 0, -0.1)), box(0.48, 0.28, 1.38, STEEL_DARK)),
    node(matTRS(v3(0, 0.15, -0.45)), box(0.32, 0.14, 0.42, AMBER)),
    node(matTRS(v3(0, 0.08, 0.1)), box(0.52, 0.18, 0.65, TEAM)),
    // Twin shrouded ducted-fan turbo-rotors
    node(matTRS(v3(-0.68, 0.02, 0.08)), cylinder(0.34, 0.34, 0.14, STEEL, 10)),
    node(matTRS(v3(0.68, 0.02, 0.08)), cylinder(0.34, 0.34, 0.14, STEEL, 10)),
    node(matTRS(v3(-0.68, 0.02, 0.08)), cylinder(0.22, 0.22, 0.16, ION, 8)),
    node(matTRS(v3(0.68, 0.02, 0.08)), cylinder(0.22, 0.22, 0.16, ION, 8)),
    // Under-wing Backlash rocket pods
    node(matTRS(v3(-0.34, -0.12, -0.22)), box(0.18, 0.14, 0.48, GUN)),
    node(matTRS(v3(0.34, -0.12, -0.22)), box(0.18, 0.14, 0.48, GUN)),
    ...(anim === 'attack' && frame === 1
      ? [
          node(matTRS(v3(-0.34, -0.12, -0.52)), sphere(0.13, AMBER, 6, 8)),
          node(matTRS(v3(0.34, -0.12, -0.52)), sphere(0.13, AMBER, 6, 8)),
        ]
      : []),
  ]);
}

function buildGateControl(_anim: string, frame: number, total: number): SceneNode {
  const pulse = (frame / Math.max(1, total)) * Math.PI * 2;
  const glowY = 0.96 + Math.sin(pulse) * 0.05;
  return node(matIdentity(), undefined, [
    node(matTRS(v3(0, 0.2, 0)), box(1.05, 0.4, 1.05, STEEL_DARK)),
    node(matTRS(v3(0, 0.56, 0)), box(0.76, 0.42, 0.76, STEEL)),
    node(matTRS(v3(0, 0.56, -0.4)), box(0.44, 0.22, 0.08, TEAM)),
    node(matTRS(v3(0, glowY, 0)), cylinder(0.2, 0.24, 0.46, AMBER, 8)),
    node(matTRS(v3(0, glowY + 0.26, 0)), sphere(0.16, RED_GLOW, 8, 10)),
  ]);
}

function buildObjectiveReactor(_anim: string, frame: number, total: number): SceneNode {
  const spin = (frame / Math.max(1, total)) * Math.PI * 2;
  return node(matIdentity(), undefined, [
    // Heavy octagonal industrial reactor plinth
    node(matTRS(v3(0, 0.22, 0)), cylinder(1.55, 1.72, 0.44, STEEL_DARK, 8)),
    node(matTRS(v3(0, 0.58, 0)), cylinder(1.18, 1.32, 0.36, STEEL, 8)),
    // 4 armored containment buttresses
    node(matTRS(v3(-1.1, 0.92, -0.9)), box(0.42, 1.25, 0.42, TEAM)),
    node(matTRS(v3(1.1, 0.92, -0.9)), box(0.42, 1.25, 0.42, TEAM)),
    node(matTRS(v3(-1.1, 0.92, 0.9)), box(0.42, 1.25, 0.42, TEAM)),
    node(matTRS(v3(1.1, 0.92, 0.9)), box(0.42, 1.25, 0.42, TEAM)),
    // Glowing emerald-cyan Jorium/Terrazine/Psi reactor core + rotating energy collar
    node(matTRS(v3(0, 1.08, 0)), cylinder(0.62, 0.62, 1.12, EMERALD, 12)),
    node(matTRS(v3(0, 1.15, 0), v3(0, spin, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), cylinder(0.92, 0.92, 0.2, CHARCOAL, 8)),
      node(matTRS(v3(-0.92, 0, 0)), box(0.24, 0.34, 0.24, VISOR_CYAN)),
      node(matTRS(v3(0.92, 0, 0)), box(0.24, 0.34, 0.24, VISOR_CYAN)),
    ]),
    node(matTRS(v3(0, 1.72, 0)), sphere(0.36, VISOR_CYAN, 8, 10)),
  ]);
}

function buildDebris(_anim: string, _frame: number, _total: number): SceneNode {
  return node(matIdentity(), undefined, [
    node(matTRS(v3(-0.35, 0.38, 0.1), v3(0.2, 0.4, -0.15)), box(0.85, 0.72, 0.78, CHARCOAL)),
    node(matTRS(v3(0.38, 0.32, -0.14), v3(-0.15, -0.35, 0.2)), box(0.76, 0.62, 0.72, STEEL_DARK)),
    node(matTRS(v3(0.04, 0.64, 0.08), v3(0.1, 0.25, 0.3)), box(0.62, 0.5, 0.56, STEEL)),
    node(matTRS(v3(-0.12, 0.42, -0.45), v3(0.4, 0.1, 0.5)), box(0.95, 0.12, 0.16, AMBER)),
  ]);
}

function buildNiadraLarva(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const wriggle = anim === 'walk' ? Math.sin(phase) * 0.12 : Math.sin(phase) * 0.04;
  return node(matIdentity(), undefined, [
    node(matTRS(v3(wriggle, 0.24, -0.24)), sphere(0.24, ZERG_CHITIN, 8, 10)),
    node(matTRS(v3(-wriggle * 0.7, 0.22, 0.08)), sphere(0.26, ZERG_FLESH, 8, 10)),
    node(matTRS(v3(wriggle * 0.6, 0.18, 0.38)), sphere(0.2, ZERG_CHITIN, 8, 10)),
    node(matTRS(v3(0, 0.34, -0.05)), sphere(0.14, ACID_GLOW, 6, 8)),
    node(matTRS(v3(-0.14, 0.2, -0.46), v3(0, 0.3, 0)), box(0.07, 0.08, 0.24, ZERG_BONE)),
    node(matTRS(v3(0.14, 0.2, -0.46), v3(0, -0.3, 0)), box(0.07, 0.08, 0.24, ZERG_BONE)),
  ]);
}

function buildNiadraQueen(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const stride = anim === 'walk' ? Math.sin(phase) * 0.22 : 0;
  const slash = anim === 'attack' && frame === 1 ? -0.45 : 0;
  return node(matIdentity(), undefined, [
    // 4 chitinous Broodmother walker legs
    node(matTRS(v3(-0.42, 0.28, -0.25 + stride)), box(0.16, 0.56, 0.18, ZERG_CHITIN)),
    node(matTRS(v3(0.42, 0.28, -0.25 - stride)), box(0.16, 0.56, 0.18, ZERG_CHITIN)),
    node(matTRS(v3(-0.46, 0.26, 0.32 - stride)), box(0.16, 0.52, 0.18, ZERG_CHITIN)),
    node(matTRS(v3(0.46, 0.26, 0.32 + stride)), box(0.16, 0.52, 0.18, ZERG_CHITIN)),
    // Bulbous purple-green Broodmother abdomen + glowing acid brood-sacs
    node(matTRS(v3(0, 0.68, 0.28)), sphere(0.46, ZERG_CHITIN, 10, 12)),
    node(matTRS(v3(-0.26, 0.82, 0.28)), sphere(0.18, ACID_GLOW, 8, 8)),
    node(matTRS(v3(0.26, 0.82, 0.28)), sphere(0.18, ACID_GLOW, 8, 8)),
    // Armored upper torso + horned Queen crest
    node(matTRS(v3(0, 1.02, -0.18)), box(0.56, 0.54, 0.42, ZERG_FLESH)),
    node(matTRS(v3(0, 1.44, -0.24)), sphere(0.24, ZERG_CHITIN, 8, 10)),
    node(matTRS(v3(-0.24, 1.62, -0.12), v3(0.25, 0, -0.45)), box(0.12, 0.44, 0.14, ZERG_BONE)),
    node(matTRS(v3(0.24, 1.62, -0.12), v3(0.25, 0, 0.45)), box(0.12, 0.44, 0.14, ZERG_BONE)),
    node(matTRS(v3(0, 1.44, -0.44)), box(0.22, 0.08, 0.08, ACID_GLOW)),
    // Twin bone scythe talons
    node(matTRS(v3(-0.46, 0.96, -0.48), v3(slash, 0.2, 0)), box(0.12, 0.14, 0.72, ZERG_BONE)),
    node(matTRS(v3(0.46, 0.96, -0.48), v3(slash, -0.2, 0)), box(0.12, 0.14, 0.72, ZERG_BONE)),
  ]);
}

function buildZergling(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const bound = anim === 'walk' ? Math.sin(phase) * 0.2 : 0;
  return node(matIdentity(), undefined, [
    node(matTRS(v3(0, 0.34 + Math.abs(bound) * 0.25, 0)), box(0.42, 0.28, 0.68, ZERG_CHITIN)),
    node(matTRS(v3(0, 0.44, -0.34)), sphere(0.2, ZERG_FLESH, 8, 8)),
    node(matTRS(v3(0, 0.46, -0.5)), box(0.16, 0.06, 0.06, AMBER)),
    // Raptor scythe wings
    node(matTRS(v3(-0.34, 0.56, 0.08), v3(-0.3, 0.3, -0.5)), box(0.1, 0.42, 0.16, ZERG_BONE)),
    node(matTRS(v3(0.34, 0.56, 0.08), v3(-0.3, -0.3, 0.5)), box(0.1, 0.42, 0.16, ZERG_BONE)),
    // Swift claws
    node(matTRS(v3(-0.22, 0.18, -0.24 + bound)), box(0.12, 0.32, 0.14, ZERG_FLESH)),
    node(matTRS(v3(0.22, 0.18, -0.24 - bound)), box(0.12, 0.32, 0.14, ZERG_FLESH)),
    node(matTRS(v3(-0.22, 0.18, 0.26 - bound)), box(0.12, 0.32, 0.14, ZERG_FLESH)),
    node(matTRS(v3(0.22, 0.18, 0.26 + bound)), box(0.12, 0.32, 0.14, ZERG_FLESH)),
  ]);
}

function buildRoach(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const stride = anim === 'walk' ? Math.sin(phase) * 0.14 : 0;
  return node(matIdentity(), undefined, [
    // Heavy low-slung armored carapace shell
    node(matTRS(v3(0, 0.46, 0.05)), box(0.84, 0.42, 1.02, ZERG_CHITIN)),
    node(matTRS(v3(0, 0.7, 0.08)), box(0.68, 0.2, 0.78, ZERG_BONE)),
    // Glowing green acid glands
    node(matTRS(v3(-0.34, 0.62, -0.1)), sphere(0.16, ACID_GLOW, 6, 8)),
    node(matTRS(v3(0.34, 0.62, -0.1)), sphere(0.16, ACID_GLOW, 6, 8)),
    // Mandibles & armored snout
    node(matTRS(v3(0, 0.42, -0.58)), sphere(0.22, ZERG_FLESH, 8, 8)),
    node(matTRS(v3(0, 0.42, -0.76)), sphere(0.1, ACID_GLOW, 6, 6)),
    // Thick armored legs
    node(matTRS(v3(-0.46, 0.22, -0.26 + stride)), box(0.18, 0.4, 0.22, ZERG_FLESH)),
    node(matTRS(v3(0.46, 0.22, -0.26 - stride)), box(0.18, 0.4, 0.22, ZERG_FLESH)),
    node(matTRS(v3(-0.46, 0.22, 0.32 - stride)), box(0.18, 0.4, 0.22, ZERG_FLESH)),
    node(matTRS(v3(0.46, 0.22, 0.32 + stride)), box(0.18, 0.4, 0.22, ZERG_FLESH)),
  ]);
}

function buildHydralisk(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const slither = anim === 'walk' ? Math.sin(phase) * 0.14 : 0;
  return node(matIdentity(), undefined, [
    // Serpentine coiled tail base
    node(matTRS(v3(slither, 0.22, 0.28)), sphere(0.36, ZERG_CHITIN, 8, 10)),
    node(matTRS(v3(-slither * 0.5, 0.46, 0.04)), cylinder(0.24, 0.3, 0.52, ZERG_FLESH, 8)),
    // Flared cobra hood & bone spikes
    node(matTRS(v3(0, 0.94, -0.1)), box(0.76, 0.54, 0.24, ZERG_CHITIN)),
    node(matTRS(v3(-0.38, 1.0, -0.14)), box(0.16, 0.44, 0.16, ZERG_BONE)),
    node(matTRS(v3(0.38, 1.0, -0.14)), box(0.16, 0.44, 0.16, ZERG_BONE)),
    node(matTRS(v3(0, 1.08, -0.28)), sphere(0.22, ZERG_FLESH, 8, 10)),
    node(matTRS(v3(0, 1.1, -0.46)), box(0.2, 0.08, 0.06, ACID_GLOW)),
    // Scythe forelimbs
    node(matTRS(v3(-0.34, 0.68, -0.38)), box(0.12, 0.14, 0.54, ZERG_BONE)),
    node(matTRS(v3(0.34, 0.68, -0.38)), box(0.12, 0.14, 0.54, ZERG_BONE)),
  ]);
}

function buildCritter(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const waddle = anim === 'walk' ? Math.sin(phase) * 0.12 : 0;
  return node(matIdentity(), undefined, [
    node(matTRS(v3(0, 0.34, 0)), sphere(0.36, ICE_FUR, 8, 10)),
    node(matTRS(v3(0, 0.42, -0.32)), sphere(0.22, ICE_FUR, 8, 8)),
    node(matTRS(v3(-0.2, 0.16, -0.18 + waddle)), box(0.14, 0.3, 0.14, STEEL)),
    node(matTRS(v3(0.2, 0.16, -0.18 - waddle)), box(0.14, 0.3, 0.14, STEEL)),
    node(matTRS(v3(-0.2, 0.16, 0.2 - waddle)), box(0.14, 0.3, 0.14, STEEL)),
    node(matTRS(v3(0.2, 0.16, 0.2 + waddle)), box(0.14, 0.3, 0.14, STEEL)),
  ]);
}

function buildUrsadon(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const stride = anim === 'walk' ? Math.sin(phase) * 0.24 : 0;
  const swipe = anim === 'attack' && frame === 1 ? -0.35 : 0;
  return node(matIdentity(), undefined, [
    // Massive muscular yeti-bear torso
    node(matTRS(v3(0, 0.88, 0.12)), sphere(0.68, ICE_FUR, 10, 12)),
    node(matTRS(v3(0, 1.18, -0.26)), box(1.1, 0.72, 0.72, ICE_FUR)),
    // Team-tinted infestation spines (glows Zerg violet-green once infested!)
    node(matTRS(v3(0, 1.56, -0.05)), box(0.56, 0.28, 0.62, TEAM)),
    // Horned head
    node(matTRS(v3(0, 1.38, -0.68)), sphere(0.34, ICE_FUR, 8, 10)),
    node(matTRS(v3(-0.28, 1.62, -0.62), v3(0, 0, -0.45)), box(0.14, 0.42, 0.14, ZERG_BONE)),
    node(matTRS(v3(0.28, 1.62, -0.62), v3(0, 0, 0.45)), box(0.14, 0.42, 0.14, ZERG_BONE)),
    node(matTRS(v3(0, 1.4, -0.96)), box(0.24, 0.09, 0.08, AMBER)),
    // Hulking forearms & legs
    node(matTRS(v3(-0.68, 0.78, -0.38 + swipe)), box(0.32, 0.86, 0.34, ICE_FUR)),
    node(matTRS(v3(0.68, 0.78, -0.38 + swipe)), box(0.32, 0.86, 0.34, ICE_FUR)),
    node(matTRS(v3(-0.42, 0.34, 0.36 + stride)), box(0.32, 0.68, 0.34, STEEL)),
    node(matTRS(v3(0.42, 0.34, 0.36 - stride)), box(0.32, 0.68, 0.34, STEEL)),
  ]);
}

function buildZealot(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const stride = anim === 'walk' ? Math.sin(phase) * 0.22 : 0;
  const slash = anim === 'attack' && frame === 1 ? -0.32 : 0;
  return node(matIdentity(), undefined, [
    node(matTRS(v3(-0.16, 0.3, stride)), box(0.18, 0.56, 0.2, PROTOSS_BRONZE)),
    node(matTRS(v3(0.16, 0.3, -stride)), box(0.18, 0.56, 0.2, PROTOSS_BRONZE)),
    // Broad golden Khalai chest & shoulder crest
    node(matTRS(v3(0, 0.82, 0)), box(0.56, 0.54, 0.34, PROTOSS_GOLD)),
    node(matTRS(v3(-0.34, 0.96, 0)), sphere(0.18, PROTOSS_GOLD, 6, 8)),
    node(matTRS(v3(0.34, 0.96, 0)), sphere(0.18, PROTOSS_GOLD, 6, 8)),
    node(matTRS(v3(0, 1.22, -0.02)), sphere(0.2, PROTOSS_GOLD, 8, 10)),
    node(matTRS(v3(0, 1.24, -0.18)), box(0.22, 0.08, 0.08, VISOR_CYAN)),
    // Twin blazing cyan Psi-Blades!
    node(matTRS(v3(-0.38, 0.72, -0.44 + slash)), box(0.08, 0.1, 0.68, VISOR_CYAN)),
    node(matTRS(v3(0.38, 0.72, -0.44 + slash)), box(0.08, 0.1, 0.68, VISOR_CYAN)),
  ]);
}

function buildStalker(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const stride = anim === 'walk' ? Math.sin(phase) * 0.2 : 0;
  return node(matIdentity(), undefined, [
    // 4 sleek dark-bronze Protoss spider legs
    node(matTRS(v3(-0.48, 0.34, -0.32 + stride)), box(0.14, 0.68, 0.16, PROTOSS_BRONZE)),
    node(matTRS(v3(0.48, 0.34, -0.32 - stride)), box(0.14, 0.68, 0.16, PROTOSS_BRONZE)),
    node(matTRS(v3(-0.48, 0.34, 0.36 - stride)), box(0.14, 0.68, 0.16, PROTOSS_BRONZE)),
    node(matTRS(v3(0.48, 0.34, 0.36 + stride)), box(0.14, 0.68, 0.16, PROTOSS_BRONZE)),
    // Sleek dark-gold carapace + central glowing cyan Void core
    node(matTRS(v3(0, 0.76, 0.06)), box(0.68, 0.34, 0.88, CHARCOAL)),
    node(matTRS(v3(0, 0.88, -0.1)), box(0.54, 0.24, 0.62, PROTOSS_GOLD)),
    node(matTRS(v3(0, 0.94, -0.44)), sphere(0.18, VISOR_CYAN, 8, 8)),
    ...(anim === 'attack' && frame === 1
      ? [node(matTRS(v3(0, 0.94, -0.72)), sphere(0.16, ION, 6, 8))]
      : []),
  ]);
}

function buildPhotonCannon(_anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const hover = 0.98 + Math.sin(phase) * 0.08;
  return node(matIdentity(), undefined, [
    node(matTRS(v3(0, 0.2, 0)), cylinder(0.76, 0.88, 0.4, PROTOSS_BRONZE, 8)),
    node(matTRS(v3(-0.46, 0.56, 0)), box(0.24, 0.68, 0.28, PROTOSS_GOLD)),
    node(matTRS(v3(0.46, 0.56, 0)), box(0.24, 0.68, 0.28, PROTOSS_GOLD)),
    node(matTRS(v3(0, 0.56, -0.46)), box(0.28, 0.68, 0.24, PROTOSS_GOLD)),
    node(matTRS(v3(0, 0.56, 0.46)), box(0.28, 0.68, 0.24, PROTOSS_GOLD)),
    node(matTRS(v3(0, hover, 0)), sphere(0.36, VISOR_CYAN, 10, 12)),
  ]);
}

function buildWarpDrive(_anim: string, frame: number, total: number): SceneNode {
  const spin = (frame / Math.max(1, total)) * Math.PI * 2;
  return node(matIdentity(), undefined, [
    node(matTRS(v3(0, 0.24, 0)), cylinder(1.62, 1.78, 0.48, PROTOSS_BRONZE, 8)),
    node(matTRS(v3(-1.15, 0.96, -1.0)), box(0.44, 1.4, 0.44, PROTOSS_GOLD)),
    node(matTRS(v3(1.15, 0.96, -1.0)), box(0.44, 1.4, 0.44, PROTOSS_GOLD)),
    node(matTRS(v3(-1.15, 0.96, 1.0)), box(0.44, 1.4, 0.44, PROTOSS_GOLD)),
    node(matTRS(v3(1.15, 0.96, 1.0)), box(0.44, 1.4, 0.44, PROTOSS_GOLD)),
    node(matTRS(v3(0, 1.15, 0)), cylinder(0.68, 0.68, 1.35, ION, 12)),
    node(matTRS(v3(0, 1.2, 0), v3(0, spin, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), cylinder(1.12, 1.12, 0.2, PROTOSS_GOLD, 8)),
      node(matTRS(v3(-1.12, 0, 0)), sphere(0.22, VISOR_CYAN, 6, 8)),
      node(matTRS(v3(1.12, 0, 0)), sphere(0.22, VISOR_CYAN, 6, 8)),
    ]),
    node(matTRS(v3(0, 1.9, 0)), sphere(0.42, VISOR_CYAN, 10, 12)),
  ]);
}

function buildImmortal(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const stride = anim === 'walk' ? Math.sin(phase) * 0.2 : 0;
  const rec = anim === 'attack' && frame === 1 ? 0.16 : 0;
  return node(matIdentity(), undefined, [
    // 4 heavy gilded Protoss strider legs
    node(matTRS(v3(-0.56, 0.36, -0.34 + stride)), box(0.22, 0.72, 0.24, PROTOSS_BRONZE)),
    node(matTRS(v3(0.56, 0.36, -0.34 - stride)), box(0.22, 0.72, 0.24, PROTOSS_BRONZE)),
    node(matTRS(v3(-0.56, 0.36, 0.38 - stride)), box(0.22, 0.72, 0.24, PROTOSS_BRONZE)),
    node(matTRS(v3(0.56, 0.36, 0.38 + stride)), box(0.22, 0.72, 0.24, PROTOSS_BRONZE)),
    // Heavy golden armored chassis + glowing cyan Hardened Shield emitter dome
    node(matTRS(v3(0, 0.84, 0.04)), box(1.06, 0.44, 0.96, PROTOSS_GOLD)),
    node(matTRS(v3(0, 1.12, 0.02)), sphere(0.32, VISOR_CYAN, 8, 10)),
    // Twin shoulder-mounted Phase Disruptor heavy cannons pointing -Z
    node(
      matTRS(v3(-0.54, 0.96, -0.42 + rec), v3(Math.PI / 2, 0, 0)),
      cylinder(0.11, 0.14, 0.98, PROTOSS_GOLD, 8),
    ),
    node(
      matTRS(v3(0.54, 0.96, -0.42 + rec), v3(Math.PI / 2, 0, 0)),
      cylinder(0.11, 0.14, 0.98, PROTOSS_GOLD, 8),
    ),
    ...(anim === 'attack' && frame === 1
      ? [
          node(matTRS(v3(-0.54, 0.96, -0.96)), sphere(0.2, ION, 6, 8)),
          node(matTRS(v3(0.54, 0.96, -0.96)), sphere(0.2, ION, 6, 8)),
        ]
      : []),
  ]);
}

function buildGateway(_anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const pulse = 0.62 + Math.sin(phase) * 0.08;
  return node(matIdentity(), undefined, [
    // Sculpted Khalai stepped base + twin arched warp pylons
    node(matTRS(v3(0, 0.2, 0)), cylinder(1.38, 1.54, 0.4, PROTOSS_BRONZE, 8)),
    node(matTRS(v3(-0.88, 0.95, 0)), box(0.42, 1.45, 0.72, PROTOSS_GOLD)),
    node(matTRS(v3(0.88, 0.95, 0)), box(0.42, 1.45, 0.72, PROTOSS_GOLD)),
    node(matTRS(v3(0, 1.66, 0)), box(2.05, 0.34, 0.62, PROTOSS_GOLD)),
    // Glowing swirling blue Protoss Warp Portal core
    node(matTRS(v3(0, 0.96, 0)), box(1.22, 1.12, 0.18, ION)),
    node(matTRS(v3(0, 0.96, -0.04)), sphere(pulse * 0.55, VISOR_CYAN, 8, 10)),
  ]);
}

function buildEscapePod(_anim: string, frame: number, total: number): SceneNode {
  const pulse = (frame / Math.max(1, total)) * Math.PI * 2;
  const glow = 0.22 + Math.sin(pulse) * 0.04;
  return node(matIdentity(), undefined, [
    node(matTRS(v3(0, 0.2, 0)), cylinder(1.05, 1.18, 0.36, PROTOSS_BRONZE, 8)),
    node(matTRS(v3(0, 0.66, 0)), box(1.15, 0.64, 1.55, PROTOSS_GOLD)),
    node(matTRS(v3(0, 0.96, -0.35)), box(0.68, 0.24, 0.56, VISOR_CYAN)),
    node(matTRS(v3(-0.42, 0.58, 0.85)), sphere(glow, ION, 6, 8)),
    node(matTRS(v3(0.42, 0.58, 0.85)), sphere(glow, ION, 6, 8)),
  ]);
}

function buildKerrigan(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const stride = anim === 'walk' ? Math.sin(phase) * 0.22 : 0;
  const bob = anim === 'walk' ? Math.abs(Math.sin(phase)) * 0.06 : 0;
  const wingFlap = Math.sin(phase) * 0.14;
  return node(matIdentity(), undefined, [
    // Agile chitinous legs
    node(matTRS(v3(-0.15, 0.3, stride)), box(0.14, 0.58, 0.16, ZERG_CHITIN)),
    node(matTRS(v3(0.15, 0.3, -stride)), box(0.14, 0.58, 0.16, ZERG_CHITIN)),
    // Primal Queen torso + glowing violet psionic core
    node(matTRS(v3(0, 0.82 + bob, 0)), undefined, [
      node(matTRS(v3(0, 0, 0)), box(0.42, 0.52, 0.28, ZERG_CHITIN)),
      node(matTRS(v3(0, 0.05, -0.14)), sphere(0.14, VISOR_VIOLET, 6, 8)),
      // Head + glowing violet eyes + primal hair-spines sweeping back
      node(matTRS(v3(0, 0.4, -0.02)), sphere(0.18, ZERG_FLESH, 8, 10)),
      node(matTRS(v3(0, 0.41, -0.16)), box(0.18, 0.07, 0.06, VISOR_VIOLET)),
      node(matTRS(v3(0, 0.42, 0.24), v3(-0.4, 0, 0)), box(0.28, 0.14, 0.42, PRIMAL_AMBER)),
      // Iconic curved Primal Bone-Blade Wings!
      node(
        matTRS(v3(-0.42, 0.22, 0.2), v3(0.2, 0.2, 0.65 + wingFlap)),
        box(0.1, 0.95, 0.14, ZERG_BONE),
      ),
      node(
        matTRS(v3(0.42, 0.22, 0.2), v3(0.2, -0.2, -0.65 - wingFlap)),
        box(0.1, 0.95, 0.14, ZERG_BONE),
      ),
      node(
        matTRS(v3(-0.52, 0.48, 0.3), v3(0.3, 0.15, 0.95 + wingFlap)),
        box(0.08, 0.72, 0.1, VISOR_VIOLET),
      ),
      node(
        matTRS(v3(0.52, 0.48, 0.3), v3(0.3, -0.15, -0.95 - wingFlap)),
        box(0.08, 0.72, 0.1, VISOR_VIOLET),
      ),
      // Psionic energy flare on attack
      ...(anim === 'attack' && frame === 1
        ? [node(matTRS(v3(0, 0.12, -0.68)), sphere(0.22, VISOR_VIOLET, 8, 10))]
        : []),
    ]),
  ]);
}

function buildPrimalEgg(_anim: string, frame: number, total: number): SceneNode {
  const pulse = 1 + Math.sin((frame / Math.max(1, total)) * Math.PI * 2) * 0.08;
  return node(matIdentity(), undefined, [
    node(matTRS(v3(0, 0.12, 0)), cylinder(0.46, 0.54, 0.22, PRIMAL_MOSS, 8)),
    node(
      matTRS(v3(0, 0.48, 0), v3(0, 0, 0), v3(pulse, 1.25 * pulse, pulse)),
      sphere(0.38, PRIMAL_AMBER, 8, 10),
    ),
    node(matTRS(v3(0, 0.68, -0.12)), sphere(0.14, LAVA_GLOW, 6, 8)),
  ]);
}

function buildBaneling(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const roll = anim === 'walk' ? phase : 0;
  return node(matIdentity(), undefined, [
    node(matTRS(v3(0, 0.38, 0.12), v3(roll, 0, 0)), sphere(0.38, ACID_GLOW, 8, 10)),
    node(matTRS(v3(0, 0.32, -0.26)), box(0.34, 0.24, 0.28, ZERG_CHITIN)),
    node(matTRS(v3(-0.22, 0.18, -0.2)), box(0.12, 0.24, 0.16, ZERG_BONE)),
    node(matTRS(v3(0.22, 0.18, -0.2)), box(0.12, 0.24, 0.16, ZERG_BONE)),
  ]);
}

function buildYagdra(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const sway = Math.sin(phase) * 0.16;
  return node(matIdentity(), undefined, [
    // Massive coiled molten Primal Wurm body + blazing dorsal magma crest!
    node(matTRS(v3(0, 0.34, 0.55)), sphere(0.74, PRIMAL_CRIMSON, 10, 12)),
    node(matTRS(v3(sway, 0.62, 0.08)), sphere(0.84, PRIMAL_CRIMSON, 10, 12)),
    node(matTRS(v3(-sway * 0.7, 1.02, -0.42)), sphere(0.68, PRIMAL_AMBER, 10, 12)),
    // Blazing molten dorsal ridge plates
    node(matTRS(v3(0, 1.15, 0.45)), box(0.3, 0.48, 0.42, LAVA_GLOW)),
    node(matTRS(v3(sway, 1.44, 0.02)), box(0.34, 0.56, 0.48, LAVA_GLOW)),
    // Wide armored flame-maw + glowing molten eyes
    node(matTRS(v3(0, 1.05, -0.96)), box(0.76, 0.52, 0.54, PRIMAL_CRIMSON)),
    node(matTRS(v3(-0.34, 1.24, -1.16)), sphere(0.16, LAVA_GLOW, 6, 8)),
    node(matTRS(v3(0.34, 1.24, -1.16)), sphere(0.16, LAVA_GLOW, 6, 8)),
    node(matTRS(v3(-0.48, 0.92, -1.24), v3(0.3, 0.25, 0)), box(0.16, 0.18, 0.58, ZERG_BONE)),
    node(matTRS(v3(0.48, 0.92, -1.24), v3(0.3, -0.25, 0)), box(0.16, 0.18, 0.58, ZERG_BONE)),
    ...(anim === 'attack' && frame === 1
      ? [node(matTRS(v3(0, 0.98, -1.5)), sphere(0.34, LAVA_GLOW, 8, 10))]
      : []),
  ]);
}

function buildKraith(anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const stride = anim === 'walk' ? Math.sin(phase) * 0.24 : 0;
  return node(matIdentity(), undefined, [
    // Colossal horned Primal Charger Ultralisk-brute!
    node(matTRS(v3(-0.78, 0.48, -0.45 + stride)), box(0.34, 0.96, 0.36, PRIMAL_CRIMSON)),
    node(matTRS(v3(0.78, 0.48, -0.45 - stride)), box(0.34, 0.96, 0.36, PRIMAL_CRIMSON)),
    node(matTRS(v3(-0.78, 0.48, 0.58 - stride)), box(0.34, 0.96, 0.36, PRIMAL_CRIMSON)),
    node(matTRS(v3(0.78, 0.48, 0.58 + stride)), box(0.34, 0.96, 0.36, PRIMAL_CRIMSON)),
    // Massive armored crimson carapace hump + bone spikes
    node(matTRS(v3(0, 1.15, 0.08)), box(1.58, 0.92, 1.72, PRIMAL_CRIMSON)),
    node(matTRS(v3(0, 1.68, 0.05)), box(1.06, 0.38, 1.24, ZERG_BONE)),
    node(matTRS(v3(0, 1.18, -0.96)), box(0.92, 0.66, 0.58, CHARCOAL)),
    node(matTRS(v3(-0.28, 1.32, -1.24)), sphere(0.14, RED_GLOW, 6, 8)),
    node(matTRS(v3(0.28, 1.32, -1.24)), sphere(0.14, RED_GLOW, 6, 8)),
    // Twin colossal forward-swept Kaiser Charge Tusks!
    node(matTRS(v3(-0.74, 0.92, -1.28), v3(0.15, 0.22, 0)), box(0.22, 0.24, 1.15, ZERG_BONE)),
    node(matTRS(v3(0.74, 0.92, -1.28), v3(0.15, -0.22, 0)), box(0.22, 0.24, 1.15, ZERG_BONE)),
  ]);
}

function buildSlivan(_anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const pulse = 1 + Math.sin(phase) * 0.07;
  return node(matIdentity(), undefined, [
    // Bloated Eternal Mother acid abdomen + chitinous spider legs
    node(matTRS(v3(-0.88, 0.4, -0.35)), box(0.24, 0.82, 0.24, ZERG_CHITIN)),
    node(matTRS(v3(0.88, 0.4, -0.35)), box(0.24, 0.82, 0.24, ZERG_CHITIN)),
    node(matTRS(v3(-0.92, 0.4, 0.48)), box(0.24, 0.82, 0.24, ZERG_CHITIN)),
    node(matTRS(v3(0.92, 0.4, 0.48)), box(0.24, 0.82, 0.24, ZERG_CHITIN)),
    node(
      matTRS(v3(0, 0.96, 0.45), v3(0, 0, 0), v3(pulse, pulse, pulse)),
      sphere(0.92, ACID_GLOW, 10, 12),
    ),
    node(matTRS(v3(0, 1.12, -0.45)), box(1.12, 0.74, 0.86, PRIMAL_MOSS)),
    node(matTRS(v3(0, 1.56, -0.52)), sphere(0.46, ZERG_CHITIN, 8, 10)),
    node(matTRS(v3(-0.26, 1.62, -0.88)), sphere(0.14, ACID_GLOW, 6, 8)),
    node(matTRS(v3(0.26, 1.62, -0.88)), sphere(0.14, ACID_GLOW, 6, 8)),
  ]);
}

function buildZurvan(_anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const sway = Math.sin(phase) * 0.14;
  return node(matIdentity(), undefined, [
    // Colossal Ancient One torso rising from the shrine + sweeping colossal claws!
    node(matTRS(v3(0, 0.48, 0)), cylinder(1.75, 1.98, 0.92, PRIMAL_MOSS, 10)),
    node(matTRS(v3(0, 1.38, -0.15)), box(2.1, 1.25, 1.65, PRIMAL_MOSS)),
    node(matTRS(v3(0, 2.08, -0.35)), sphere(0.96, ZERG_BONE, 10, 12)),
    // Glowing Ancient Gold eyes & psionic crown crest
    node(matTRS(v3(-0.46, 2.22, -1.16)), sphere(0.22, VISOR_GOLD, 8, 10)),
    node(matTRS(v3(0.46, 2.22, -1.16)), sphere(0.22, VISOR_GOLD, 8, 10)),
    node(matTRS(v3(0, 2.86, -0.15)), box(1.4, 0.34, 0.52, VISOR_GOLD)),
    // Colossal sweeping left/right Ancient Claws!
    node(
      matTRS(v3(-1.62, 1.1 + sway, -0.85), v3(0.25, 0.35, 0.4)),
      box(0.42, 0.46, 1.85, ZERG_BONE),
    ),
    node(
      matTRS(v3(1.62, 1.1 - sway, -0.85), v3(0.25, -0.35, -0.4)),
      box(0.42, 0.46, 1.85, ZERG_BONE),
    ),
    node(matTRS(v3(0, 1.48, -1.15)), sphere(0.44, LAVA_GLOW, 8, 10)),
  ]);
}

function buildXelNagaRelic(_anim: string, frame: number, total: number): SceneNode {
  const phase = (frame / Math.max(1, total)) * Math.PI * 2;
  const hover = 0.82 + Math.sin(phase) * 0.12;
  return node(matIdentity(), undefined, [
    node(matTRS(v3(0, 0.18, 0)), cylinder(0.54, 0.66, 0.36, PROTOSS_BRONZE, 6)),
    node(matTRS(v3(0, hover, 0), v3(0, phase, 0)), box(0.42, 0.88, 0.42, VISOR_CYAN)),
    node(matTRS(v3(0, hover + 0.56, 0)), sphere(0.2, VISOR_GOLD, 8, 10)),
  ]);
}

const INF_ANIMS = [
  { name: 'idle', frames: 1, fps: 1, loop: true },
  { name: 'walk', frames: 4, fps: 8, loop: true },
  { name: 'attack', frames: 2, fps: 8, loop: true },
] as const;

const VEH_ANIMS = [
  { name: 'idle', frames: 1, fps: 1, loop: true },
  { name: 'walk', frames: 2, fps: 6, loop: true },
  { name: 'attack', frames: 2, fps: 8, loop: true },
] as const;

export const BREAKOUT_HD_MODELS: readonly SpriteModelSpec[] = [
  {
    id: 'hero',
    size: 72,
    tiles: 1.55,
    pixelsPerUnit: 36,
    pivotYFrac: 0.68,
    directions: 17,
    hasTeamColor: false,
    animations: INF_ANIMS,
    build: buildTosh,
  },
  {
    id: 'marine',
    size: 64,
    tiles: 1.25,
    pixelsPerUnit: 32,
    pivotYFrac: 0.68,
    directions: 17,
    hasTeamColor: true,
    animations: INF_ANIMS,
    build: buildMarine,
  },
  {
    id: 'marauder',
    size: 72,
    tiles: 1.45,
    pixelsPerUnit: 30,
    pivotYFrac: 0.68,
    directions: 17,
    hasTeamColor: true,
    animations: INF_ANIMS,
    build: buildMarauder,
  },
  {
    id: 'medic',
    size: 64,
    tiles: 1.2,
    pixelsPerUnit: 32,
    pivotYFrac: 0.68,
    directions: 17,
    hasTeamColor: true,
    animations: INF_ANIMS,
    build: buildMedic,
  },
  {
    id: 'scv',
    size: 64,
    tiles: 1.25,
    pixelsPerUnit: 30,
    pivotYFrac: 0.68,
    directions: 17,
    hasTeamColor: true,
    animations: VEH_ANIMS,
    build: buildScv,
  },
  {
    id: 'hellion',
    size: 84,
    tiles: 1.75,
    pixelsPerUnit: 34,
    pivotYFrac: 0.62,
    directions: 17,
    hasTeamColor: true,
    animations: VEH_ANIMS,
    build: buildHellion,
  },
  {
    id: 'diamondback',
    size: 88,
    tiles: 1.9,
    pixelsPerUnit: 34,
    pivotYFrac: 0.64,
    directions: 17,
    hasTeamColor: true,
    animations: VEH_ANIMS,
    build: buildDiamondback,
  },
  {
    id: 'siege_tank',
    size: 108,
    tiles: 2.5,
    pixelsPerUnit: 30,
    pivotYFrac: 0.6,
    directions: 17,
    hasTeamColor: true,
    animations: [
      { name: 'idle', frames: 1, fps: 1, loop: true },
      { name: 'walk', frames: 2, fps: 6, loop: true },
      { name: 'attack', frames: 2, fps: 8, loop: true },
      { name: 'siege_idle', frames: 1, fps: 1, loop: true },
      { name: 'siege_attack', frames: 2, fps: 8, loop: true },
    ],
    build: buildSiegeTank,
  },
  {
    id: 'thor',
    size: 112,
    tiles: 2.65,
    pixelsPerUnit: 29,
    pivotYFrac: 0.68,
    directions: 17,
    hasTeamColor: true,
    animations: INF_ANIMS,
    build: buildThor,
  },
  {
    id: 'battlecruiser',
    size: 136,
    tiles: 3.4,
    pixelsPerUnit: 34,
    pivotYFrac: 0.64,
    directions: 17,
    hasTeamColor: true,
    animations: [
      { name: 'idle', frames: 2, fps: 6, loop: true },
      { name: 'walk', frames: 2, fps: 6, loop: true },
      { name: 'attack', frames: 2, fps: 10, loop: true },
    ],
    build: buildBattlecruiser,
  },
  {
    id: 'ghost',
    size: 64,
    tiles: 1.25,
    pixelsPerUnit: 32,
    pivotYFrac: 0.68,
    directions: 17,
    hasTeamColor: true,
    animations: INF_ANIMS,
    build: buildGhost,
  },
  {
    id: 'raven',
    size: 84,
    tiles: 1.8,
    pixelsPerUnit: 32,
    pivotYFrac: 0.66,
    directions: 17,
    hasTeamColor: true,
    animations: [
      { name: 'idle', frames: 4, fps: 6, loop: true },
      { name: 'walk', frames: 4, fps: 6, loop: true },
    ],
    build: buildRaven,
  },
  {
    id: 'turret',
    size: 80,
    tiles: 1.75,
    pixelsPerUnit: 32,
    pivotYFrac: 0.64,
    directions: 1,
    hasTeamColor: true,
    animations: [
      { name: 'idle', frames: 8, fps: 4, loop: true },
      { name: 'attack', frames: 8, fps: 8, loop: true },
    ],
    build: buildTurret,
  },
  {
    id: 'nova',
    size: 72,
    tiles: 1.55,
    pixelsPerUnit: 36,
    pivotYFrac: 0.68,
    directions: 17,
    hasTeamColor: false,
    animations: INF_ANIMS,
    build: buildNova,
  },
  {
    id: 'spectre',
    size: 68,
    tiles: 1.4,
    pixelsPerUnit: 34,
    pivotYFrac: 0.68,
    directions: 17,
    hasTeamColor: true,
    animations: INF_ANIMS,
    build: buildSpectre,
  },
  {
    id: 'reaper',
    size: 64,
    tiles: 1.25,
    pixelsPerUnit: 32,
    pivotYFrac: 0.68,
    directions: 17,
    hasTeamColor: true,
    animations: INF_ANIMS,
    build: buildReaper,
  },
  {
    id: 'viking',
    size: 96,
    tiles: 2.1,
    pixelsPerUnit: 32,
    pivotYFrac: 0.64,
    directions: 17,
    hasTeamColor: true,
    animations: [
      { name: 'idle', frames: 2, fps: 6, loop: true },
      { name: 'walk', frames: 2, fps: 6, loop: true },
      { name: 'attack', frames: 2, fps: 10, loop: true },
    ],
    build: buildViking,
  },
  {
    id: 'banshee',
    size: 96,
    tiles: 2.1,
    pixelsPerUnit: 32,
    pivotYFrac: 0.64,
    directions: 17,
    hasTeamColor: true,
    animations: [
      { name: 'idle', frames: 2, fps: 6, loop: true },
      { name: 'walk', frames: 2, fps: 6, loop: true },
      { name: 'attack', frames: 2, fps: 10, loop: true },
    ],
    build: buildBanshee,
  },
  {
    id: 'gate_control',
    size: 84,
    tiles: 1.8,
    pixelsPerUnit: 32,
    pivotYFrac: 0.64,
    directions: 1,
    hasTeamColor: true,
    animations: [{ name: 'idle', frames: 4, fps: 4, loop: true }],
    build: buildGateControl,
  },
  {
    id: 'objective_reactor',
    size: 136,
    tiles: 3.4,
    pixelsPerUnit: 30,
    pivotYFrac: 0.64,
    directions: 1,
    hasTeamColor: true,
    animations: [{ name: 'idle', frames: 6, fps: 5, loop: true }],
    build: buildObjectiveReactor,
  },
  {
    id: 'debris',
    size: 88,
    tiles: 2.0,
    pixelsPerUnit: 32,
    pivotYFrac: 0.64,
    directions: 1,
    hasTeamColor: false,
    animations: [{ name: 'idle', frames: 1, fps: 1, loop: true }],
    build: buildDebris,
  },
  {
    id: 'niadra_larva',
    size: 56,
    tiles: 1.05,
    pixelsPerUnit: 36,
    pivotYFrac: 0.66,
    directions: 17,
    hasTeamColor: false,
    animations: INF_ANIMS,
    build: buildNiadraLarva,
  },
  {
    id: 'niadra_queen',
    size: 108,
    tiles: 2.3,
    pixelsPerUnit: 32,
    pivotYFrac: 0.68,
    directions: 17,
    hasTeamColor: false,
    animations: INF_ANIMS,
    build: buildNiadraQueen,
  },
  {
    id: 'zergling',
    size: 56,
    tiles: 1.05,
    pixelsPerUnit: 34,
    pivotYFrac: 0.66,
    directions: 17,
    hasTeamColor: false,
    animations: INF_ANIMS,
    build: buildZergling,
  },
  {
    id: 'roach',
    size: 76,
    tiles: 1.55,
    pixelsPerUnit: 32,
    pivotYFrac: 0.66,
    directions: 17,
    hasTeamColor: false,
    animations: INF_ANIMS,
    build: buildRoach,
  },
  {
    id: 'hydralisk',
    size: 76,
    tiles: 1.55,
    pixelsPerUnit: 32,
    pivotYFrac: 0.68,
    directions: 17,
    hasTeamColor: false,
    animations: INF_ANIMS,
    build: buildHydralisk,
  },
  {
    id: 'critter',
    size: 56,
    tiles: 1.05,
    pixelsPerUnit: 34,
    pivotYFrac: 0.66,
    directions: 17,
    hasTeamColor: false,
    animations: [
      { name: 'idle', frames: 1, fps: 1, loop: true },
      { name: 'walk', frames: 2, fps: 6, loop: true },
    ],
    build: buildCritter,
  },
  {
    id: 'ursadon',
    size: 112,
    tiles: 2.55,
    pixelsPerUnit: 30,
    pivotYFrac: 0.68,
    directions: 17,
    hasTeamColor: true,
    animations: INF_ANIMS,
    build: buildUrsadon,
  },
  {
    id: 'zealot',
    size: 68,
    tiles: 1.35,
    pixelsPerUnit: 32,
    pivotYFrac: 0.68,
    directions: 17,
    hasTeamColor: false,
    animations: INF_ANIMS,
    build: buildZealot,
  },
  {
    id: 'stalker',
    size: 84,
    tiles: 1.75,
    pixelsPerUnit: 32,
    pivotYFrac: 0.66,
    directions: 17,
    hasTeamColor: false,
    animations: INF_ANIMS,
    build: buildStalker,
  },
  {
    id: 'immortal',
    size: 104,
    tiles: 2.35,
    pixelsPerUnit: 30,
    pivotYFrac: 0.66,
    directions: 17,
    hasTeamColor: false,
    animations: INF_ANIMS,
    build: buildImmortal,
  },
  {
    id: 'gateway',
    size: 120,
    tiles: 2.85,
    pixelsPerUnit: 30,
    pivotYFrac: 0.64,
    directions: 1,
    hasTeamColor: false,
    animations: [{ name: 'idle', frames: 4, fps: 4, loop: true }],
    build: buildGateway,
  },
  {
    id: 'photon_cannon',
    size: 84,
    tiles: 1.8,
    pixelsPerUnit: 32,
    pivotYFrac: 0.64,
    directions: 1,
    hasTeamColor: false,
    animations: [{ name: 'idle', frames: 4, fps: 5, loop: true }],
    build: buildPhotonCannon,
  },
  {
    id: 'warp_drive',
    size: 136,
    tiles: 3.4,
    pixelsPerUnit: 30,
    pivotYFrac: 0.64,
    directions: 1,
    hasTeamColor: false,
    animations: [{ name: 'idle', frames: 6, fps: 5, loop: true }],
    build: buildWarpDrive,
  },
  {
    id: 'escape_pod',
    size: 108,
    tiles: 2.4,
    pixelsPerUnit: 30,
    pivotYFrac: 0.64,
    directions: 1,
    hasTeamColor: false,
    animations: [{ name: 'idle', frames: 4, fps: 4, loop: true }],
    build: buildEscapePod,
  },
  // --- Mission 4: Supreme (Primal Kerrigan, 4 Primal Bosses, Eggs, Banelings, Relics) ---
  {
    id: 'kerrigan',
    size: 84,
    tiles: 1.75,
    pixelsPerUnit: 34,
    pivotYFrac: 0.68,
    directions: 17,
    hasTeamColor: false,
    animations: INF_ANIMS,
    build: buildKerrigan,
  },
  {
    id: 'primal_egg',
    size: 56,
    tiles: 1.15,
    pixelsPerUnit: 30,
    pivotYFrac: 0.68,
    directions: 1,
    hasTeamColor: false,
    animations: [{ name: 'idle', frames: 4, fps: 4, loop: true }],
    build: buildPrimalEgg,
  },
  {
    id: 'baneling',
    size: 52,
    tiles: 1.0,
    pixelsPerUnit: 32,
    pivotYFrac: 0.68,
    directions: 17,
    hasTeamColor: true,
    animations: INF_ANIMS,
    build: buildBaneling,
  },
  {
    id: 'yagdra',
    size: 132,
    tiles: 3.15,
    pixelsPerUnit: 28,
    pivotYFrac: 0.66,
    directions: 17,
    hasTeamColor: false,
    animations: INF_ANIMS,
    build: buildYagdra,
  },
  {
    id: 'kraith',
    size: 140,
    tiles: 3.4,
    pixelsPerUnit: 28,
    pivotYFrac: 0.66,
    directions: 17,
    hasTeamColor: false,
    animations: INF_ANIMS,
    build: buildKraith,
  },
  {
    id: 'slivan',
    size: 136,
    tiles: 3.3,
    pixelsPerUnit: 28,
    pivotYFrac: 0.66,
    directions: 17,
    hasTeamColor: false,
    animations: INF_ANIMS,
    build: buildSlivan,
  },
  {
    id: 'zurvan',
    size: 164,
    tiles: 4.35,
    pixelsPerUnit: 26,
    pivotYFrac: 0.64,
    directions: 1,
    hasTeamColor: false,
    animations: [{ name: 'idle', frames: 6, fps: 5, loop: true }],
    build: buildZurvan,
  },
  {
    id: 'xelnaga_relic',
    size: 68,
    tiles: 1.45,
    pixelsPerUnit: 32,
    pivotYFrac: 0.68,
    directions: 1,
    hasTeamColor: false,
    animations: [{ name: 'idle', frames: 4, fps: 4, loop: true }],
    build: buildXelNagaRelic,
  },
];
