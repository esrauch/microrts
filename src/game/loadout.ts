/**
 * Authentic SC2 Wings of Liberty "Breakout" unit stat tables & Tosh's 4-spell specifications.
 * Pure data (zero Canvas/DOM imports).
 *
 * Faithful mechanical invariants:
 * - Missile Turrets are AIR-ONLY + pure detector (0 ground attack!).
 * - Marauders, Hellions, Diamondbacks, and Siege Tanks are GROUND-ONLY.
 * - Armor reduction + Light / Armored / Structure bonus damage preserve SC2 counters.
 * - Siege Tanks are immobile (0 speed) in Siege Mode with instant 60-dmg splash + 2.4 minRange deadzone.
 * - Hellions fire a straight line flame (+6 vs Light); Diamondbacks fire while moving (+20 vs Armored).
 * - Dominion Ghosts have NO passive detection (only reveal Tosh via EMP).
 * - Bunkers pop out 3 Marines when destroyed; SCVs repair Base 1 & 2 defenses.
 * - Tosh's Psi Shield has an 18s cooldown (10s duration -> true dive window, no chaining!),
 *   Mind Blast deals 35 dmg + 2.5s stun, Consumption drains half HP for 2x Energy (10s cd),
 *   and Tactical Nukes drop in 4.5s for 750 (+200 vs structures).
 */
import type { ArmorClass, MissionUnitKind, SpellSlot } from './mission_types';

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
    range: 8.6,
    radius: 2.5,
    instant: false,
    desc: '35 AoE dmg + 2.5s stun on units, Tanks, Ravens & Turrets (disables detection!).',
  },
  {
    slot: 1,
    id: 'psi_shield',
    name: 'Psi Shield',
    shortName: 'SHIELD',
    hotkey: 'W',
    icon: '🛡',
    energyCost: 30,
    cooldown: 18.0,
    range: 0,
    radius: 0,
    instant: true,
    desc: 'Instant 300-HP shield for 10s (18s cd). Time your dive into turrets & Tank deadzones!',
  },
  {
    slot: 2,
    id: 'consumption',
    name: 'Consumption',
    shortName: 'SIPHON',
    hotkey: 'E',
    icon: '⚡',
    energyCost: 0,
    cooldown: 10.0,
    range: 7.5,
    radius: 0,
    instant: true,
    desc: 'Drains half of nearest healthy bio ally HP (non-lethal) for 2× Energy (10s cd).',
  },
  {
    slot: 3,
    id: 'nuke',
    name: 'Tactical Nuke',
    shortName: 'NUKE',
    hotkey: 'R',
    icon: '☢',
    energyCost: 0,
    cooldown: 5.0,
    range: 12.0,
    radius: 5.8,
    instant: false,
    desc: '4.5s nuclear strike dealing 750 dmg (+200 vs structures) in a massive radius (4 charges).',
  },
];

export interface MissionUnitDef {
  readonly kind: MissionUnitKind;
  readonly name: string;
  readonly spriteId: string;
  readonly hp: number;
  readonly armor: number;
  readonly armorClass: ArmorClass;
  readonly speed: number;
  readonly range: number;
  readonly minRange?: number;
  readonly damage: number;
  readonly bonusLight?: number;
  readonly bonusArmored?: number;
  readonly bonusStructure?: number;
  readonly splashRadius: number;
  readonly attackCooldown: number;
  readonly radius: number;
  readonly tracerColor: string;
  readonly canHitGround: boolean;
  readonly canHitAir: boolean;
  readonly isStatic?: boolean;
  readonly isAir?: boolean;
  readonly isStructure?: boolean;
  readonly isBio?: boolean;
  readonly isMech?: boolean;
  readonly isHealer?: boolean;
  readonly isRepairer?: boolean;
  readonly detectRadius?: number;
  /** Straight flame line attack (Hellion). */
  readonly lineSplash?: boolean;
  /** Can fire while continuing to move (Diamondback). */
  readonly fireWhileMoving?: boolean;
}

export const MISSION_UNIT_DEFS: Record<MissionUnitKind, MissionUnitDef> = {
  hero: {
    kind: 'hero',
    name: 'Tosh (Spectre)',
    spriteId: 'spotter',
    hp: 300,
    armor: 2,
    armorClass: 'none',
    speed: 3.4, // ~1.25x Marine speed (SC2 Spectre 2.75 vs Marine 2.25)
    // Strictly shorter than Turret/Raven detectRadius (8.4) so you can't lazily outrange detectors!
    range: 5.4,
    damage: 35,
    splashRadius: 0,
    attackCooldown: 0.95, // ~36.8 DPS (faithful to SC2 Tosh 35 DPS)
    radius: 0.48,
    tracerColor: '#8cf5ff',
    canHitGround: true,
    canHitAir: true,
    isBio: true,
  },
  marine: {
    kind: 'marine',
    name: 'Marine',
    spriteId: 'trooper',
    hp: 55, // Combat Shield WoL campaign Marine
    armor: 0,
    armorClass: 'light',
    speed: 2.7,
    range: 5.0,
    damage: 6,
    splashRadius: 0,
    attackCooldown: 0.72, // ~8.3 DPS
    radius: 0.42,
    tracerColor: '#ffe066',
    canHitGround: true,
    canHitAir: true,
    isBio: true,
  },
  marauder: {
    kind: 'marauder',
    name: 'Marauder',
    spriteId: 'shotgun',
    hp: 125,
    armor: 1,
    armorClass: 'armored',
    speed: 2.7,
    range: 5.8,
    damage: 10,
    bonusArmored: 10, // 20 vs Armored!
    splashRadius: 0,
    attackCooldown: 1.25,
    radius: 0.52,
    tracerColor: '#ffaa55',
    canHitGround: true,
    canHitAir: false,
    isBio: true,
  },
  medic: {
    kind: 'medic',
    name: 'Medic',
    spriteId: 'medic',
    hp: 60,
    armor: 1,
    armorClass: 'light',
    speed: 2.7,
    range: 2.8,
    damage: 12, // ~12.6 HP/s heal (faithful to SC2 WoL Medic!)
    splashRadius: 0,
    attackCooldown: 0.95,
    radius: 0.44,
    tracerColor: '#56ff9a',
    canHitGround: false,
    canHitAir: false,
    isBio: true,
    isHealer: true,
  },
  scv: {
    kind: 'scv',
    name: 'SCV',
    spriteId: 'worker',
    hp: 45,
    armor: 0,
    armorClass: 'light',
    speed: 2.8,
    range: 1.8,
    damage: 6, // repair HP per tick (~7.1 HP/s, authentic SC2 repair rate)
    splashRadius: 0,
    attackCooldown: 0.85,
    radius: 0.44,
    tracerColor: '#ffd24c',
    canHitGround: false,
    canHitAir: false,
    isBio: true,
    isMech: true,
    isRepairer: true,
  },
  hellion: {
    kind: 'hellion',
    name: 'Hellion',
    spriteId: 'worker',
    hp: 90,
    armor: 0,
    armorClass: 'light',
    speed: 4.5, // Fastest ground unit!
    range: 5.0,
    damage: 8,
    bonusLight: 6, // 14 vs Light (melts Marines/Medics in a straight line!)
    splashRadius: 0.85, // half-width of line flame
    attackCooldown: 2.5, // Authentic SC2 WoL 2.5s cooldown
    radius: 0.52,
    tracerColor: '#ff6b26',
    canHitGround: true,
    canHitAir: false,
    isMech: true,
    lineSplash: true,
  },
  diamondback: {
    kind: 'diamondback',
    name: 'Diamondback',
    spriteId: 'walker',
    hp: 175,
    armor: 1,
    armorClass: 'armored',
    speed: 3.5,
    range: 6.2,
    damage: 20,
    bonusArmored: 20, // 40 vs Armored (shreds Tanks, Bunkers & Thors while moving!)
    splashRadius: 0,
    attackCooldown: 1.7,
    radius: 0.66,
    tracerColor: '#66e0ff',
    canHitGround: true,
    canHitAir: false,
    isMech: true,
    fireWhileMoving: true,
  },
  siege_tank: {
    kind: 'siege_tank',
    name: 'Siege Tank',
    spriteId: 'tank',
    hp: 160,
    armor: 1,
    armorClass: 'armored',
    speed: 2.2, // 0 while sieged!
    range: 11.5, // Siege Mode range (Tank Mode = 6.8)
    minRange: 2.4, // Siege Mode deadzone (dive right next to it with Psi Shield!)
    damage: 60, // WoL campaign Siege Mode flat 60 dmg (instant hitscan + splash falloff!)
    splashRadius: 1.5,
    attackCooldown: 2.8,
    radius: 0.76,
    tracerColor: '#ff7033',
    canHitGround: true,
    canHitAir: false,
    isMech: true,
  },
  thor: {
    kind: 'thor',
    name: 'Thor',
    spriteId: 'brood_tyrant',
    hp: 400,
    armor: 1,
    armorClass: 'armored',
    speed: 2.0,
    range: 7.0,
    damage: 60, // 30x2 Thor's Hammer single-target ground attack!
    splashRadius: 0,
    attackCooldown: 1.28,
    radius: 1.0,
    tracerColor: '#ff8a3d',
    canHitGround: true,
    canHitAir: true,
    isMech: true,
  },
  battlecruiser: {
    kind: 'battlecruiser',
    name: 'Battlecruiser',
    spriteId: 'gunship',
    hp: 550,
    armor: 3, // High 3 armor shrugs off Marines (6 - 3 = 3 dmg)!
    armorClass: 'armored',
    speed: 2.0,
    range: 6.2,
    damage: 10, // Rapid ATS laser battery (41.7 DPS!)
    splashRadius: 0,
    attackCooldown: 0.24,
    radius: 1.05,
    tracerColor: '#66f0ff',
    canHitGround: true,
    canHitAir: true,
    isAir: true,
    isMech: true,
  },
  ghost: {
    kind: 'ghost',
    name: 'Dominion Ghost',
    spriteId: 'prism',
    hp: 100,
    armor: 0,
    armorClass: 'light',
    speed: 2.8,
    range: 6.0,
    damage: 10,
    bonusLight: 10, // 20 vs Light
    splashRadius: 0,
    attackCooldown: 1.4,
    radius: 0.5,
    tracerColor: '#c48bff',
    canHitGround: true,
    canHitAir: true,
    isBio: true,
    // Faithful SC2: Ghosts are NOT passive detectors — only EMP reveals Tosh!
  },
  raven: {
    kind: 'raven',
    name: 'Raven',
    spriteId: 'drone',
    hp: 140,
    armor: 1,
    armorClass: 'light',
    speed: 2.8,
    range: 0,
    damage: 0,
    splashRadius: 0,
    attackCooldown: 1.0,
    radius: 0.5,
    tracerColor: '#ff594f',
    canHitGround: false,
    canHitAir: false,
    isAir: true,
    isMech: true,
    detectRadius: 8.4,
  },
  turret: {
    kind: 'turret',
    name: 'Missile Turret',
    spriteId: 'tower',
    hp: 250,
    armor: 0,
    armorClass: 'armored',
    speed: 0,
    range: 7.0,
    damage: 24, // 12x2 anti-air only!
    splashRadius: 0,
    attackCooldown: 0.86,
    radius: 0.78,
    tracerColor: '#ff594f',
    canHitGround: false, // Faithful SC2: Missile Turrets CANNOT shoot ground units!
    canHitAir: true,
    isStatic: true,
    isStructure: true,
    isMech: true,
    detectRadius: 8.4, // Strictly larger than Hero's 5.4 rifle range!
  },
  bunker: {
    kind: 'bunker',
    name: 'Bunker',
    spriteId: 'barricade',
    hp: 400,
    armor: 1,
    armorClass: 'armored',
    speed: 0,
    range: 6.0, // Marine 5 + 1 Bunker bonus
    damage: 24, // 4 garrisoned Marines firing bursts (pops out 3 Marines when destroyed!)
    splashRadius: 0,
    attackCooldown: 0.72,
    radius: 0.9,
    tracerColor: '#ff9642',
    canHitGround: true,
    canHitAir: true,
    isStatic: true,
    isStructure: true,
    isMech: true,
  },
  factory: {
    kind: 'factory',
    name: 'Factory',
    spriteId: 'factory',
    hp: 1000,
    armor: 1,
    armorClass: 'armored',
    speed: 0,
    range: 0,
    damage: 0,
    splashRadius: 0,
    attackCooldown: 1.0,
    radius: 1.2,
    tracerColor: '#ff594f',
    canHitGround: false,
    canHitAir: false,
    isStatic: true,
    isStructure: true,
    isMech: true,
  },
  starport: {
    kind: 'starport',
    name: 'Starport',
    spriteId: 'barracks',
    hp: 850,
    armor: 1,
    armorClass: 'armored',
    speed: 0,
    range: 0,
    damage: 0,
    splashRadius: 0,
    attackCooldown: 1.0,
    radius: 1.2,
    tracerColor: '#ff594f',
    canHitGround: false,
    canHitAir: false,
    isStatic: true,
    isStructure: true,
    isMech: true,
  },
  prison_hq: {
    kind: 'prison_hq',
    name: 'Main Prison Base',
    spriteId: 'hq',
    hp: 1500,
    armor: 1,
    armorClass: 'armored',
    speed: 0,
    range: 0, // Faithful SC2 Command Center: 0 weapon attack, protected by its garrison!
    damage: 0,
    splashRadius: 0,
    attackCooldown: 1.0,
    radius: 1.65,
    tracerColor: '#ff4b4b',
    canHitGround: false,
    canHitAir: false,
    isStatic: true,
    isStructure: true,
    isMech: true,
  },
  ally_hq: {
    kind: 'ally_hq',
    name: "Raynor's Base",
    spriteId: 'hq',
    hp: 1500,
    armor: 1,
    armorClass: 'armored',
    speed: 0,
    range: 0, // Faithful SC2 Command Center: guarded by Bunkers + waves!
    damage: 0,
    splashRadius: 0,
    attackCooldown: 1.0,
    radius: 1.65,
    tracerColor: '#66e0ff',
    canHitGround: false,
    canHitAir: false,
    isStatic: true,
    isStructure: true,
    isMech: true,
  },
};
