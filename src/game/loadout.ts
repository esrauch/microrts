/**
 * Exact SC2 "Breakout" unit stat tables & Tosh's 4-spell specifications.
 * Pure data (zero Canvas/DOM imports).
 *
 * Key mechanical invariants copied from Breakout:
 * - Hero rifle range (5.8) < Missile Turret detection radius (8.2): you CANNOT
 *   lazily outrange turrets; you must dive with Psi Shield, stun with Mind Blast,
 *   or time attacks with Raynor's wave drawing fire.
 * - Siege Tanks have a 3.2-tile MINIMUM range deadzone: diving right next to a
 *   Tank with Psi Shield renders it unable to shoot you!
 * - Passive energy regen is intentionally slow (2.2/s): Consumption on Raynor's
 *   healthy Marauders/Marines is your primary energy battery!
 */
import type { MissionUnitKind, SpellSlot } from './mission_types';

export interface SpellSpec {
  readonly slot: SpellSlot;
  readonly id: 'mind_blast' | 'psi_shield' | 'consumption' | 'nuke';
  readonly name: string;
  readonly shortName: string;
  readonly hotkey: string;
  readonly icon: string;
  readonly energyCost: number;
  readonly cooldown: number;
  readonly range: number;
  readonly radius: number;
  readonly instant: boolean;
  readonly desc: string;
}

export const BREAKOUT_SPELLS: readonly [SpellSpec, SpellSpec, SpellSpec, SpellSpec] = [
  {
    slot: 0,
    id: 'mind_blast',
    name: 'Mind Blast',
    shortName: 'BLAST',
    hotkey: 'Q',
    icon: '✦',
    energyCost: 50,
    cooldown: 3.0,
    range: 8.8,
    radius: 2.5,
    instant: false,
    desc: '65 AoE dmg + 2.5s stun on units, Tanks, Ravens & Turrets (stops detection!).',
  },
  {
    slot: 1,
    id: 'psi_shield',
    name: 'Psi Shield',
    shortName: 'SHIELD',
    hotkey: 'W',
    icon: '🛡',
    energyCost: 30,
    cooldown: 6.0,
    range: 0,
    radius: 0,
    instant: true,
    desc: 'Instant 300-HP shield for 10s. Dive into turrets & inside Tank deadzones!',
  },
  {
    slot: 2,
    id: 'consumption',
    name: 'Consumption',
    shortName: 'SIPHON',
    hotkey: 'E',
    icon: '⚡',
    energyCost: 0,
    cooldown: 4.0,
    range: 7.5,
    radius: 0,
    instant: true,
    desc: 'Drains HP from nearest healthy ally bio unit (non-lethal) for +90 Energy.',
  },
  {
    slot: 3,
    id: 'nuke',
    name: 'Tactical Nuke',
    shortName: 'NUKE',
    hotkey: 'R',
    icon: '☢',
    energyCost: 0,
    cooldown: 2.0,
    range: 13.5,
    radius: 5.8,
    instant: false,
    desc: 'Fast 2.0s nuclear strike dealing 600 massive AoE damage (4 charges).',
  },
];

export interface MissionUnitDef {
  readonly kind: MissionUnitKind;
  readonly name: string;
  readonly spriteId: string;
  readonly hp: number;
  readonly speed: number;
  readonly range: number;
  readonly minRange?: number;
  readonly damage: number;
  readonly splashRadius: number;
  readonly attackCooldown: number;
  readonly radius: number;
  readonly tracerColor: string;
  readonly isStatic?: boolean;
  readonly isAir?: boolean;
  readonly isStructure?: boolean;
  readonly isBio?: boolean;
  readonly isHealer?: boolean;
  readonly detectRadius?: number;
  /** True for Siege Tanks firing telegraphed dodgeable artillery shells. */
  readonly telegraphedArtillery?: boolean;
}

export const MISSION_UNIT_DEFS: Record<MissionUnitKind, MissionUnitDef> = {
  hero: {
    kind: 'hero',
    name: 'Tosh (Spectre)',
    spriteId: 'spotter',
    hp: 240,
    speed: 4.8,
    // Intentionally shorter than Turret detectRadius (8.2) so you MUST use Psi Shield,
    // Mind Blast, flank alleys, or Raynor's wave diversion!
    range: 5.8,
    damage: 34,
    splashRadius: 0,
    attackCooldown: 0.56,
    radius: 0.48,
    tracerColor: '#8cf5ff',
    isBio: true,
  },
  marine: {
    kind: 'marine',
    name: 'Marine',
    spriteId: 'trooper',
    hp: 65,
    speed: 3.2,
    range: 5.2,
    damage: 10,
    splashRadius: 0,
    attackCooldown: 0.62,
    radius: 0.44,
    tracerColor: '#ffe066',
    isBio: true,
  },
  marauder: {
    kind: 'marauder',
    name: 'Marauder',
    spriteId: 'shotgun',
    hp: 155,
    speed: 3.0,
    range: 5.4,
    damage: 20,
    splashRadius: 0,
    attackCooldown: 0.95,
    radius: 0.54,
    tracerColor: '#ffaa55',
    isBio: true,
  },
  medic: {
    kind: 'medic',
    name: 'Medic',
    spriteId: 'medic',
    hp: 85,
    speed: 3.1,
    range: 4.5,
    damage: 22, // heal per tick
    splashRadius: 0,
    attackCooldown: 0.75,
    radius: 0.45,
    tracerColor: '#56ff9a',
    isBio: true,
    isHealer: true,
  },
  hellion: {
    kind: 'hellion',
    name: 'Hellion',
    spriteId: 'worker',
    hp: 110,
    speed: 4.3,
    range: 4.6,
    damage: 18,
    splashRadius: 1.4,
    attackCooldown: 1.15,
    radius: 0.54,
    tracerColor: '#ff6b26',
  },
  diamondback: {
    kind: 'diamondback',
    name: 'Diamondback',
    spriteId: 'walker',
    hp: 225,
    speed: 3.7,
    range: 6.4,
    damage: 26,
    splashRadius: 0,
    attackCooldown: 0.78,
    radius: 0.68,
    tracerColor: '#66e0ff',
  },
  siege_tank: {
    kind: 'siege_tank',
    name: 'Siege Tank',
    spriteId: 'tank',
    hp: 220,
    speed: 2.2,
    range: 10.5,
    minRange: 3.2, // Classic SC2 deadzone: dive right next to it with Psi Shield!
    damage: 58,
    splashRadius: 2.1,
    attackCooldown: 1.85,
    radius: 0.78,
    tracerColor: '#ff7033',
    telegraphedArtillery: true,
  },
  thor: {
    kind: 'thor',
    name: 'Thor',
    spriteId: 'brood_tyrant',
    hp: 460,
    speed: 2.0,
    range: 7.4,
    damage: 42,
    splashRadius: 1.3,
    attackCooldown: 1.25,
    radius: 1.0,
    tracerColor: '#ff8a3d',
  },
  battlecruiser: {
    kind: 'battlecruiser',
    name: 'Battlecruiser',
    spriteId: 'gunship',
    hp: 520,
    speed: 2.4,
    range: 7.8,
    damage: 26,
    splashRadius: 0,
    attackCooldown: 0.45,
    radius: 1.05,
    tracerColor: '#66f0ff',
    isAir: true,
  },
  ghost: {
    kind: 'ghost',
    name: 'Dominion Ghost',
    spriteId: 'prism',
    hp: 130,
    speed: 3.4,
    range: 6.8,
    damage: 18,
    splashRadius: 0,
    attackCooldown: 0.85,
    radius: 0.5,
    tracerColor: '#c48bff',
    isBio: true,
    detectRadius: 4.5, // Spots Tosh up close & fires a telegraphed EMP!
  },
  raven: {
    kind: 'raven',
    name: 'Raven',
    spriteId: 'drone',
    hp: 120,
    speed: 3.3,
    range: 0,
    damage: 0,
    splashRadius: 0,
    attackCooldown: 1.0,
    radius: 0.5,
    tracerColor: '#ff594f',
    isAir: true,
    detectRadius: 7.2,
  },
  turret: {
    kind: 'turret',
    name: 'Missile Turret',
    spriteId: 'tower',
    hp: 175,
    speed: 0,
    range: 7.6,
    damage: 20,
    splashRadius: 0,
    attackCooldown: 0.62,
    radius: 0.78,
    tracerColor: '#ff594f',
    isStatic: true,
    isStructure: true,
    detectRadius: 8.2, // Strictly larger than Hero's 5.8 rifle range!
  },
  bunker: {
    kind: 'bunker',
    name: 'Bunker',
    spriteId: 'barricade',
    hp: 300,
    speed: 0,
    range: 6.8,
    damage: 24,
    splashRadius: 0,
    attackCooldown: 0.5,
    radius: 0.9,
    tracerColor: '#ff9642',
    isStatic: true,
    isStructure: true,
  },
  factory: {
    kind: 'factory',
    name: 'Factory',
    spriteId: 'factory',
    hp: 380,
    speed: 0,
    range: 0,
    damage: 0,
    splashRadius: 0,
    attackCooldown: 1.0,
    radius: 1.2,
    tracerColor: '#ff594f',
    isStatic: true,
    isStructure: true,
  },
  starport: {
    kind: 'starport',
    name: 'Starport',
    spriteId: 'barracks',
    hp: 360,
    speed: 0,
    range: 0,
    damage: 0,
    splashRadius: 0,
    attackCooldown: 1.0,
    radius: 1.2,
    tracerColor: '#ff594f',
    isStatic: true,
    isStructure: true,
  },
  prison_hq: {
    kind: 'prison_hq',
    name: 'Main Prison Base',
    spriteId: 'hq',
    hp: 950,
    speed: 0,
    range: 7.8,
    damage: 26,
    splashRadius: 0,
    attackCooldown: 0.7,
    radius: 1.65,
    tracerColor: '#ff4b4b',
    isStatic: true,
    isStructure: true,
  },
  ally_hq: {
    kind: 'ally_hq',
    name: "Raynor's Base",
    spriteId: 'hq',
    hp: 2500,
    speed: 0,
    range: 8.0,
    damage: 24,
    splashRadius: 0,
    attackCooldown: 0.65,
    radius: 1.65,
    tracerColor: '#66e0ff',
    isStatic: true,
    isStructure: true,
  },
};
