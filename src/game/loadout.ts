/**
 * 3-Slot Spec-Ops Hero Loadout catalog & mission unit stat tables.
 * Pure data (zero Canvas/DOM imports).
 */
import type {
  AbilitySlot,
  GadgetGearId,
  HeroLoadout,
  MissionUnitKind,
  SuitGearId,
  WeaponGearId,
} from './mission_types';

export interface AbilitySpec {
  readonly id: string;
  readonly name: string;
  readonly shortName: string;
  readonly hotkey: string;
  readonly energyCost: number;
  readonly cooldown: number;
  readonly range: number;
  readonly radius: number;
  readonly targeting: 'enemy' | 'point' | 'self';
  readonly desc: string;
}

export interface WeaponGearDef {
  readonly id: WeaponGearId;
  readonly name: string;
  readonly summary: string;
  readonly attackDamage: number;
  readonly attackRange: number;
  readonly attackCooldown: number;
  readonly tracerColor: string;
  readonly ability: AbilitySpec;
}

export interface SuitGearDef {
  readonly id: SuitGearId;
  readonly name: string;
  readonly summary: string;
  readonly maxHp: number;
  readonly moveSpeed: number;
  readonly energyRegen: number;
  readonly blinkShield: number;
  readonly ability: AbilitySpec;
}

export interface GadgetGearDef {
  readonly id: GadgetGearId;
  readonly name: string;
  readonly summary: string;
  readonly ability2: AbilitySpec;
  readonly ability3: AbilitySpec;
}

export const DEFAULT_LOADOUT: HeroLoadout = {
  weapon: 'canister_rifle',
  suit: 'shadow_cloak',
  gadget: 'neural_emp',
};

export const WEAPON_GEAR_DEFS: Record<WeaponGearId, WeaponGearDef> = {
  canister_rifle: {
    id: 'canister_rifle',
    name: 'Canister Rifle',
    summary: 'Long-range precision rifle. Q: Snipe deals 160 instant damage.',
    attackDamage: 24,
    attackRange: 6.4,
    attackCooldown: 0.72,
    tracerColor: '#8cf5ff',
    ability: {
      id: 'snipe',
      name: 'Snipe',
      shortName: 'SNIPE',
      hotkey: 'Q',
      energyCost: 35,
      cooldown: 4.5,
      range: 11.5,
      radius: 0,
      targeting: 'enemy',
      desc: 'Precision 160-dmg shot; deletes Recon Drones, Medics & Tanks.',
    },
  },
  mono_blade: {
    id: 'mono_blade',
    name: 'Monomolecular Blade',
    summary: 'High-DPS melee blade. Q: Blade Dash cleaves through enemies for 125 dmg.',
    attackDamage: 46,
    attackRange: 2.1,
    attackCooldown: 0.55,
    tracerColor: '#66f0ff',
    ability: {
      id: 'blade_dash',
      name: 'Blade Dash',
      shortName: 'SLASH',
      hotkey: 'Q',
      energyCost: 30,
      cooldown: 4.0,
      range: 7.5,
      radius: 2.2,
      targeting: 'point',
      desc: 'Dash to target point, slashing all enemies along the path for 125 dmg.',
    },
  },
  plasma_rail: {
    id: 'plasma_rail',
    name: 'Plasma Railgun',
    summary: 'Heavy armor-piercing rifle. Q: Rail Pierce slices a 155-dmg beam through a line.',
    attackDamage: 34,
    attackRange: 7.0,
    attackCooldown: 1.05,
    tracerColor: '#66e0ff',
    ability: {
      id: 'rail_pierce',
      name: 'Rail Pierce',
      shortName: 'RAIL',
      hotkey: 'Q',
      energyCost: 40,
      cooldown: 5.5,
      range: 12.0,
      radius: 1.2,
      targeting: 'point',
      desc: 'Fires a piercing plasma beam dealing 155 damage to every enemy in line.',
    },
  },
};

export const SUIT_GEAR_DEFS: Record<SuitGearId, SuitGearDef> = {
  shadow_cloak: {
    id: 'shadow_cloak',
    name: 'Shadow Cloak Rig',
    summary: 'Perma-cloak outside detector radii. R: Blink across cliffs & laser gates.',
    maxHp: 220,
    moveSpeed: 4.6,
    energyRegen: 8.5,
    blinkShield: 0,
    ability: {
      id: 'blink',
      name: 'Phase Blink',
      shortName: 'BLINK',
      hotkey: 'R',
      energyCost: 20,
      cooldown: 5.5,
      range: 8.5,
      radius: 0,
      targeting: 'point',
      desc: 'Instant teleport across cliffs, chasms, and laser gates.',
    },
  },
  turbo_jump: {
    id: 'turbo_jump',
    name: 'Turbo Jumpsuit',
    summary: '+25% speed & longer, faster Blink for rapid flank rotations.',
    maxHp: 200,
    moveSpeed: 5.75,
    energyRegen: 9.0,
    blinkShield: 0,
    ability: {
      id: 'blink',
      name: 'Phase Jump',
      shortName: 'JUMP',
      hotkey: 'R',
      energyCost: 18,
      cooldown: 3.8,
      range: 10.5,
      radius: 0,
      targeting: 'point',
      desc: 'Extended low-cooldown teleport across cliffs and laser gates.',
    },
  },
  psi_barrier: {
    id: 'psi_barrier',
    name: 'Psi-Barrier Frame',
    summary: '+60 HP & faster regen. R: Aegis Blink grants a 120-HP shield for 5s.',
    maxHp: 280,
    moveSpeed: 4.4,
    energyRegen: 10.5,
    blinkShield: 120,
    ability: {
      id: 'blink',
      name: 'Aegis Blink',
      shortName: 'AEGIS',
      hotkey: 'R',
      energyCost: 25,
      cooldown: 6.0,
      range: 7.5,
      radius: 0,
      targeting: 'point',
      desc: 'Teleport and gain a 120-HP Psi Shield for 5s to survive detection.',
    },
  },
};

export const GADGET_GEAR_DEFS: Record<GadgetGearId, GadgetGearDef> = {
  neural_emp: {
    id: 'neural_emp',
    name: 'Neural Visor + EMP',
    summary: 'W: Hack 1 enemy unit to fight for you. E: EMP disables detectors & stuns 4.5s.',
    ability2: {
      id: 'hack',
      name: 'Hack / Dominate',
      shortName: 'HACK',
      hotkey: 'W',
      energyCost: 45,
      cooldown: 8.0,
      range: 9.5,
      radius: 0,
      targeting: 'enemy',
      desc: 'Hijack 1 enemy unit (Tank, Walker, Drone, or Trooper) to fight for you.',
    },
    ability3: {
      id: 'emp',
      name: 'EMP Blast',
      shortName: 'EMP',
      hotkey: 'E',
      energyCost: 30,
      cooldown: 7.5,
      range: 10.5,
      radius: 3.8,
      targeting: 'point',
      desc: 'Stuns enemies and disables Sensor Towers, Drones & Laser Gates for 4.5s.',
    },
  },
  c4_flash: {
    id: 'c4_flash',
    name: 'Sabotage C4 + Flashbang',
    summary: 'W: Plant 340-dmg C4 on structures/tanks. E: Wide Flashbang stuns & blinds.',
    ability2: {
      id: 'c4',
      name: 'Sabotage C4',
      shortName: 'C4',
      hotkey: 'W',
      energyCost: 40,
      cooldown: 7.0,
      range: 5.0,
      radius: 2.4,
      targeting: 'point',
      desc: 'Plants a timed 1.5s C4 charge dealing 340 AoE demolition damage.',
    },
    ability3: {
      id: 'emp',
      name: 'Flashbang',
      shortName: 'FLASH',
      hotkey: 'E',
      energyCost: 25,
      cooldown: 6.0,
      range: 10.5,
      radius: 4.5,
      targeting: 'point',
      desc: 'Wide flash-EMP disabling detectors, turrets, and infantry for 4.5s.',
    },
  },
};

export function getAbilitySpec(loadout: HeroLoadout, slot: AbilitySlot): AbilitySpec {
  if (slot === 0) return WEAPON_GEAR_DEFS[loadout.weapon].ability;
  if (slot === 1) return GADGET_GEAR_DEFS[loadout.gadget].ability2;
  if (slot === 2) return GADGET_GEAR_DEFS[loadout.gadget].ability3;
  return SUIT_GEAR_DEFS[loadout.suit].ability;
}

export interface MissionUnitDef {
  readonly kind: MissionUnitKind;
  readonly name: string;
  readonly spriteId: string;
  readonly hp: number;
  readonly speed: number;
  readonly range: number;
  readonly damage: number;
  readonly splashRadius: number;
  readonly attackCooldown: number;
  readonly radius: number;
  readonly tracerColor: string;
  readonly isStatic?: boolean;
  readonly isAir?: boolean;
  readonly isStructure?: boolean;
  readonly isHealer?: boolean;
  readonly detectRadius?: number;
  readonly hackable?: boolean;
}

export const MISSION_UNIT_DEFS: Record<MissionUnitKind, MissionUnitDef> = {
  hero: {
    kind: 'hero',
    name: 'Spectre',
    spriteId: 'spotter',
    hp: 220,
    speed: 4.6,
    range: 6.4,
    damage: 24,
    splashRadius: 0,
    attackCooldown: 0.72,
    radius: 0.48,
    tracerColor: '#8cf5ff',
  },
  trooper: {
    kind: 'trooper',
    name: 'Trooper',
    spriteId: 'trooper',
    hp: 68,
    speed: 3.1,
    range: 5.2,
    damage: 10,
    splashRadius: 0,
    attackCooldown: 0.65,
    radius: 0.46,
    tracerColor: '#ffe066',
    hackable: true,
  },
  shotgun: {
    kind: 'shotgun',
    name: 'Breacher',
    spriteId: 'shotgun',
    hp: 135,
    speed: 2.9,
    range: 4.2,
    damage: 18,
    splashRadius: 0,
    attackCooldown: 0.85,
    radius: 0.52,
    tracerColor: '#ffaa55',
    hackable: true,
  },
  medic: {
    kind: 'medic',
    name: 'Medic',
    spriteId: 'medic',
    hp: 85,
    speed: 3.1,
    range: 4.2,
    damage: 18, // heal per tick
    splashRadius: 0,
    attackCooldown: 0.85,
    radius: 0.45,
    tracerColor: '#56ff9a',
    isHealer: true,
  },
  walker: {
    kind: 'walker',
    name: 'Assault Walker',
    spriteId: 'walker',
    hp: 210,
    speed: 3.4,
    range: 6.2,
    damage: 22,
    splashRadius: 0,
    attackCooldown: 0.75,
    radius: 0.68,
    tracerColor: '#ff9d42',
    hackable: true,
  },
  tank: {
    kind: 'tank',
    name: 'Siege Tank',
    spriteId: 'tank',
    hp: 290,
    speed: 2.3,
    range: 8.6,
    damage: 44,
    splashRadius: 1.7,
    attackCooldown: 1.75,
    radius: 0.78,
    tracerColor: '#ff7033',
    hackable: true,
  },
  recon_drone: {
    kind: 'recon_drone',
    name: 'Recon Drone',
    spriteId: 'drone',
    hp: 95,
    speed: 3.0,
    range: 0,
    damage: 0,
    splashRadius: 0,
    attackCooldown: 1.0,
    radius: 0.48,
    tracerColor: '#ff5f57',
    isAir: true,
    detectRadius: 6.2,
    hackable: true,
  },
  sensor_tower: {
    kind: 'sensor_tower',
    name: 'Sensor Turret',
    spriteId: 'tower',
    hp: 210,
    speed: 0,
    range: 7.4,
    damage: 18,
    splashRadius: 0,
    attackCooldown: 0.65,
    radius: 0.82,
    tracerColor: '#ff5f57',
    isStatic: true,
    isStructure: true,
    detectRadius: 7.4,
  },
  bunker: {
    kind: 'bunker',
    name: 'Bunker',
    spriteId: 'barricade',
    hp: 280,
    speed: 0,
    range: 6.2,
    damage: 16,
    splashRadius: 0,
    attackCooldown: 0.55,
    radius: 0.9,
    tracerColor: '#ff8a4d',
    isStatic: true,
    isStructure: true,
  },
  barracks: {
    kind: 'barracks',
    name: 'Barracks',
    spriteId: 'barracks',
    hp: 420,
    speed: 0,
    range: 0,
    damage: 0,
    splashRadius: 0,
    attackCooldown: 1.0,
    radius: 1.15,
    tracerColor: '#ff5f57',
    isStatic: true,
    isStructure: true,
  },
  factory: {
    kind: 'factory',
    name: 'War Factory',
    spriteId: 'factory',
    hp: 520,
    speed: 0,
    range: 0,
    damage: 0,
    splashRadius: 0,
    attackCooldown: 1.0,
    radius: 1.2,
    tracerColor: '#ff5f57',
    isStatic: true,
    isStructure: true,
  },
  prison_hq: {
    kind: 'prison_hq',
    name: 'Main Prison HQ',
    spriteId: 'hq',
    hp: 1100,
    speed: 0,
    range: 7.5,
    damage: 24,
    splashRadius: 0,
    attackCooldown: 0.75,
    radius: 1.65,
    tracerColor: '#ff4b4b',
    isStatic: true,
    isStructure: true,
  },
  ally_hq: {
    kind: 'ally_hq',
    name: 'Allied Base',
    spriteId: 'hq',
    hp: 2500,
    speed: 0,
    range: 8.0,
    damage: 22,
    splashRadius: 0,
    attackCooldown: 0.7,
    radius: 1.65,
    tracerColor: '#66e0ff',
    isStatic: true,
    isStructure: true,
  },
  cell_gate: {
    kind: 'cell_gate',
    name: 'Cell Gate',
    spriteId: 'barricade',
    hp: 180,
    speed: 0,
    range: 0,
    damage: 0,
    splashRadius: 0,
    attackCooldown: 1.0,
    radius: 0.9,
    tracerColor: '#ffd24d',
    isStatic: true,
    isStructure: true,
  },
};
