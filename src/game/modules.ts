/**
 * HQ Walker upgrade pool: Weapon Pads, General Pads, Refits, Edicts, and Mandates.
 * Pure data + stat computation (zero Canvas/DOM imports).
 */
import type { Rng } from './rng';

export type UnitTag = 'bio' | 'mech' | 'light' | 'armoured' | 'air';

export type WeaponPadId = 'pd_turret' | 'autocannon' | 'mortar' | 'rail_lance' | 'flak';

export type GeneralPadId =
  | 'trooper'
  | 'shotgun'
  | 'tank'
  | 'gunship'
  | 'medic'
  | 'drone'
  | 'spotter'
  | 'bunker_turret'
  | 'repair_pod'
  | 'harvester_pod'
  | 'orbital_strike'
  | 'barrage';

export type RefitId =
  | 'mass_conscription'
  | 'extended_capacitors'
  | 'ablative_plating'
  | 'cybernetic_augmentation'
  | 'rapid_loader'
  | 'heavy_ordnance';

export type EdictId =
  | 'strength_in_numbers'
  | 'overflow_bays'
  | 'martyr_protocol'
  | 'fire_mission_priority'
  | 'spotters_bounty'
  | 'interlocking_fire'
  | 'salvage_scuttling'
  | 'ace_crews'
  | 'battlefield_promotion'
  | 'salvage_rigs'
  | 'overdrive_servos'
  | 'war_profiteer'
  | 'victory_broadcast'
  | 'commendation_medals';

export type MandateId =
  'penal_battalion' | 'stripped_bulkheads' | 'emergency_requisition' | 'forced_march';

export type GeneralCategory = 'unit' | 'defense' | 'utility' | 'strike';

export interface WeaponPadDef {
  readonly id: WeaponPadId;
  readonly name: string;
  readonly summary: string;
  readonly spriteId: string;
  /** True = artillery, fired by its button (it aims itself); false = an auto-turret firing on its own. */
  readonly manual: boolean;
  /** `mount`: fires only within its mount's arc; `any`: fires in every direction. */
  readonly arc: 'mount' | 'any';
  /** Stored shots for artillery (auto-turrets ignore this). */
  readonly maxCharges: number;
  readonly range: number;
  readonly damage: number;
  readonly cooldown: number;
  readonly splashRadius: number;
  readonly bonusTag?: UnitTag;
  readonly bonusDamage?: number;
  readonly piercing?: boolean;
  readonly tracerColor: string;
  readonly shopCost: number;
}

export interface GeneralPadDef {
  readonly id: GeneralPadId;
  readonly name: string;
  readonly shortName: string;
  readonly category: GeneralCategory;
  readonly summary: string;
  readonly spriteId: string;
  readonly tags: readonly UnitTag[];
  /** Whether firing this bar ability requires targeting a map point (vs instant self-cast). */
  readonly targeted: boolean;
  /** Cooldown in seconds to regenerate 1 charge. */
  readonly cooldown: number;
  /** Base max stored charges (1 or 2). */
  readonly maxCharges: number;
  /** Active cap on the battlefield (`0` for instant strikes/utility). */
  readonly activeCap: number;
  /** Number of units spawned per drop (e.g. 2 Troopers, 1 Tank). */
  readonly squadSize: number;
  /** Preview/effect radius in tiles (for drop pod zone or strike blast). */
  readonly effectRadius: number;
  /** Base damage for strike abilities, or hull heal per cast for `repair_pod`. */
  readonly power: number;
  /** Max hull HP this module can heal between checkpoints (so damage can't be waited out). */
  readonly healCap: number;
  readonly shopCost: number;
}

export interface RefitDef {
  readonly id: RefitId;
  readonly name: string;
  readonly summary: string;
  /** Which pad kinds can accept this Refit. */
  readonly appliesTo: 'weapon' | 'general' | 'unit' | 'bio_unit' | 'any';
  readonly shopCost: number;
}

export interface EdictDef {
  readonly id: EdictId;
  readonly name: string;
  readonly summary: string;
  /** Tags/pad IDs that increase offer weight when mounted. */
  readonly affinityPads?: readonly (WeaponPadId | GeneralPadId)[];
  readonly affinityTags?: readonly UnitTag[];
  readonly shopCost: number;
}

export interface MandateDef {
  readonly id: MandateId;
  readonly name: string;
  readonly bonusText: string;
  readonly costText: string;
}

export interface MountedWeaponPad {
  readonly id: WeaponPadId;
  readonly refits: RefitId[];
}

export interface MountedGeneralPad {
  readonly id: GeneralPadId;
  readonly refits: RefitId[];
}

export const MAX_REFITS_PER_PAD = 3;
export const BASE_WEAPON_SLOTS = 2;
export const BASE_GENERAL_SLOTS = 4;

export const WEAPON_PAD_DEFS: Record<WeaponPadId, WeaponPadDef> = {
  pd_turret: {
    id: 'pd_turret',
    name: 'Light Turret',
    summary: 'Starter auto-turret: light short-range defense meant to be upgraded.',
    spriteId: 'wpn_autocannon',
    manual: false,
    arc: 'mount',
    maxCharges: 0,
    range: 15.0,
    damage: 11,
    cooldown: 0.52,
    splashRadius: 0,
    bonusTag: 'light',
    bonusDamage: 4,
    tracerColor: '#ffe066',
    shopCost: 35,
  },
  mortar: {
    id: 'mortar',
    name: 'Siege Cannon',
    summary: 'Artillery: a long-range splash shell that aims itself at the densest pack.',
    spriteId: 'wpn_mortar',
    manual: true,
    arc: 'mount',
    maxCharges: 2,
    range: 46.0,
    damage: 62,
    cooldown: 1.75,
    splashRadius: 2.8,
    tracerColor: '#ff9a3c',
    shopCost: 70,
  },
  rail_lance: {
    id: 'rail_lance',
    name: 'Rail Lance',
    summary: 'Artillery: a piercing beam that slices through enemies and melts armoured targets.',
    spriteId: 'wpn_rail_lance',
    manual: true,
    arc: 'mount',
    maxCharges: 2,
    range: 48.0,
    damage: 145,
    cooldown: 1.85,
    splashRadius: 1.2,
    bonusTag: 'armoured',
    bonusDamage: 65,
    piercing: true,
    tracerColor: '#66f0ff',
    shopCost: 85,
  },
  autocannon: {
    id: 'autocannon',
    name: 'Auto-Turret',
    summary: 'Auto-turret: continuous rapid fire that shreds light enemies closing in.',
    spriteId: 'wpn_autocannon',
    manual: false,
    arc: 'mount',
    maxCharges: 0,
    range: 16.5,
    damage: 14,
    cooldown: 0.42,
    splashRadius: 0,
    bonusTag: 'light',
    bonusDamage: 6,
    tracerColor: '#ffe066',
    shopCost: 65,
  },
  flak: {
    id: 'flak',
    name: 'Flak Auto-Turret',
    summary: 'Auto-turret: wide shrapnel bursts in every direction; clears air and dense swarms.',
    spriteId: 'wpn_flak',
    manual: false,
    arc: 'any',
    maxCharges: 0,
    range: 16.0,
    damage: 22,
    cooldown: 0.9,
    splashRadius: 2.0,
    bonusTag: 'air',
    bonusDamage: 16,
    tracerColor: '#ffd27d',
    shopCost: 75,
  },
};

export const GENERAL_PAD_DEFS: Record<GeneralPadId, GeneralPadDef> = {
  trooper: {
    id: 'trooper',
    name: 'Trooper Bay',
    shortName: 'Troopers',
    category: 'unit',
    summary:
      'A rifle squad of up to 6 Troopers escorting the HQ Walker; losses are replaced over time.',
    spriteId: 'trooper',
    tags: ['bio', 'light'],
    targeted: false,
    cooldown: 9.0,
    maxCharges: 2,
    activeCap: 6,
    squadSize: 2,
    effectRadius: 1.6,
    power: 0,
    healCap: 0,
    shopCost: 50,
  },
  shotgun: {
    id: 'shotgun',
    name: 'Breacher Bay',
    shortName: 'Shotgun',
    category: 'unit',
    summary: 'Up to 4 armoured Shotgun breachers escorting the HQ Walker; deadly up close.',
    spriteId: 'shotgun',
    tags: ['bio', 'armoured'],
    targeted: false,
    cooldown: 11.5,
    maxCharges: 2,
    activeCap: 4,
    squadSize: 2,
    effectRadius: 1.6,
    power: 0,
    healCap: 0,
    shopCost: 65,
  },
  tank: {
    id: 'tank',
    name: 'Heavy Tank Bay',
    shortName: 'Tank',
    category: 'unit',
    summary: 'Up to 2 heavy Tanks escorting the HQ Walker with long-range splash.',
    spriteId: 'tank',
    tags: ['mech', 'armoured'],
    targeted: false,
    cooldown: 16.0,
    maxCharges: 1,
    activeCap: 2,
    squadSize: 1,
    effectRadius: 1.8,
    power: 0,
    healCap: 0,
    shopCost: 85,
  },
  gunship: {
    id: 'gunship',
    name: 'Gunship Hangar',
    shortName: 'Gunship',
    category: 'unit',
    summary: 'Up to 3 fast air raiders that ignore terrain; ideal for one-command flanking.',
    spriteId: 'gunship',
    tags: ['mech', 'air'],
    targeted: true,
    cooldown: 14.0,
    maxCharges: 2,
    activeCap: 3,
    squadSize: 1,
    effectRadius: 1.7,
    power: 0,
    healCap: 0,
    shopCost: 80,
  },
  medic: {
    id: 'medic',
    name: 'Field Medics',
    shortName: 'Medic',
    category: 'unit',
    summary: 'Up to 2 Medics escorting the HQ Walker, healing nearby bio units.',
    spriteId: 'medic',
    tags: ['bio', 'light'],
    targeted: false,
    cooldown: 12.0,
    maxCharges: 1,
    activeCap: 2,
    squadSize: 1,
    effectRadius: 1.5,
    power: 0,
    healCap: 0,
    shopCost: 65,
  },
  drone: {
    id: 'drone',
    name: 'Repair Drone',
    shortName: 'Drone',
    category: 'unit',
    summary:
      'Up to 2 Drones repairing mech units, turrets, and the hull (hull repair capped between checkpoints).',
    spriteId: 'drone',
    tags: ['mech', 'air'],
    targeted: true,
    cooldown: 13.0,
    maxCharges: 1,
    activeCap: 2,
    squadSize: 1,
    effectRadius: 1.5,
    power: 0,
    healCap: 70,
    shopCost: 70,
  },
  spotter: {
    id: 'spotter',
    name: 'Recon Spotter',
    shortName: 'Spotter',
    category: 'unit',
    summary:
      'Up to 2 Spotters escorting the HQ Walker: missiles recharge 35% faster while one lives.',
    spriteId: 'spotter',
    tags: ['bio', 'light'],
    targeted: false,
    cooldown: 12.0,
    maxCharges: 1,
    activeCap: 2,
    squadSize: 1,
    effectRadius: 1.5,
    power: 0,
    healCap: 0,
    shopCost: 65,
  },
  bunker_turret: {
    id: 'bunker_turret',
    name: 'Bunker Turret',
    shortName: 'Turret',
    category: 'defense',
    summary: 'Drop a stationary gun turret; it stays planted and is left behind as you climb.',
    spriteId: 'tower',
    tags: ['mech', 'armoured'],
    targeted: true,
    cooldown: 12.5,
    maxCharges: 2,
    activeCap: 4,
    squadSize: 1,
    effectRadius: 1.4,
    power: 0,
    healCap: 0,
    shopCost: 65,
  },
  repair_pod: {
    id: 'repair_pod',
    name: 'Repair Pod',
    shortName: 'Repair',
    category: 'utility',
    summary: 'Restores 55 HQ hull HP on tap (up to 110 HP between checkpoints).',
    spriteId: 'repair_pod',
    tags: ['mech'],
    targeted: false,
    cooldown: 18.0,
    maxCharges: 1,
    activeCap: 0,
    squadSize: 0,
    effectRadius: 2.0,
    power: 55,
    healCap: 110,
    shopCost: 70,
  },
  harvester_pod: {
    id: 'harvester_pod',
    name: 'Harvester Pod',
    shortName: 'Harvest',
    category: 'utility',
    summary:
      'Tap to launch a fast, fragile Harvester to the nearest Ore vein. Push squads ahead to clear vein guards.',
    spriteId: 'worker',
    tags: ['mech', 'light'],
    targeted: false,
    cooldown: 11.0,
    maxCharges: 2,
    activeCap: 2,
    squadSize: 1,
    effectRadius: 1.5,
    power: 10,
    healCap: 0,
    shopCost: 50,
  },
  orbital_strike: {
    id: 'orbital_strike',
    name: 'Orbital Strike',
    shortName: 'Strike',
    category: 'strike',
    summary: 'Focused orbital beam dealing heavy splash damage on target.',
    spriteId: 'strike',
    tags: [],
    targeted: true,
    cooldown: 18.0,
    maxCharges: 2,
    activeCap: 0,
    squadSize: 0,
    effectRadius: 3.0,
    power: 115,
    healCap: 0,
    shopCost: 65,
  },
  barrage: {
    id: 'barrage',
    name: 'Carpet Barrage',
    shortName: 'Barrage',
    category: 'strike',
    summary: 'Staggered artillery barrage blasting a wide lane.',
    spriteId: 'barrage',
    tags: [],
    targeted: true,
    cooldown: 22.0,
    maxCharges: 1,
    activeCap: 0,
    squadSize: 0,
    effectRadius: 4.4,
    power: 85,
    healCap: 0,
    shopCost: 80,
  },
};

export const REFIT_DEFS: Record<RefitId, RefitDef> = {
  mass_conscription: {
    id: 'mass_conscription',
    name: 'Mass Conscription',
    summary: 'Replacements arrive 35% faster and +2 squad size, but −25% unit HP.',
    appliesTo: 'unit',
    shopCost: 45,
  },
  extended_capacitors: {
    id: 'extended_capacitors',
    name: 'Extended Capacitors',
    summary: '+1 max stored charge on this General pad.',
    appliesTo: 'general',
    shopCost: 50,
  },
  ablative_plating: {
    id: 'ablative_plating',
    name: 'Ablative Plating',
    summary: '+35% unit/turret HP on this pad.',
    appliesTo: 'unit',
    shopCost: 45,
  },
  cybernetic_augmentation: {
    id: 'cybernetic_augmentation',
    name: 'Cybernetic Augs',
    summary: 'Converts bio pad to mech (+15% HP, repairable by Drones).',
    appliesTo: 'bio_unit',
    shopCost: 55,
  },
  rapid_loader: {
    id: 'rapid_loader',
    name: 'Rapid Loader',
    summary: '20% faster fire rate or bar cooldown.',
    appliesTo: 'any',
    shopCost: 45,
  },
  heavy_ordnance: {
    id: 'heavy_ordnance',
    name: 'Heavy Ordnance',
    summary: '+25% damage (and +15% blast radius for splash/strikes).',
    appliesTo: 'any',
    shopCost: 50,
  },
};

export const EDICT_DEFS: Record<EdictId, EdictDef> = {
  strength_in_numbers: {
    id: 'strength_in_numbers',
    name: 'Strength in Numbers',
    summary: '+5% damage per other friendly Trooper on screen.',
    affinityPads: ['trooper'],
    affinityTags: ['bio', 'light'],
    shopCost: 75,
  },
  overflow_bays: {
    id: 'overflow_bays',
    name: 'Overflow Bays',
    summary: '+4 squad size on every unit pad (and +4 turret cap).',
    affinityPads: ['trooper', 'shotgun', 'bunker_turret'],
    shopCost: 80,
  },
  martyr_protocol: {
    id: 'martyr_protocol',
    name: 'Martyr Protocol',
    summary: 'Every 5 friendly deaths grants +1 Orbital Strike charge (up to cap).',
    affinityPads: ['trooper', 'orbital_strike'],
    shopCost: 90,
  },
  fire_mission_priority: {
    id: 'fire_mission_priority',
    name: 'Fire Mission Priority',
    summary: 'All bar ability cooldowns −25%.',
    affinityPads: ['orbital_strike', 'barrage', 'spotter'],
    shopCost: 85,
  },
  spotters_bounty: {
    id: 'spotters_bounty',
    name: "Spotters' Bounty",
    summary: 'Each enemy killed by a strike refunds 2s of that strike cooldown.',
    affinityPads: ['orbital_strike', 'barrage', 'spotter'],
    shopCost: 80,
  },
  interlocking_fire: {
    id: 'interlocking_fire',
    name: 'Interlocking Fire',
    summary: '+15% damage per friendly turret or Weapon pad mounted.',
    affinityPads: ['bunker_turret', 'mortar', 'rail_lance', 'flak'],
    shopCost: 80,
  },
  salvage_scuttling: {
    id: 'salvage_scuttling',
    name: 'Salvage Scuttling',
    summary: 'Bunker Turrets detonate for heavy splash when destroyed or left behind.',
    affinityPads: ['bunker_turret'],
    shopCost: 75,
  },
  ace_crews: {
    id: 'ace_crews',
    name: 'Ace Crews',
    summary: '+40% HP & damage while a unit pad has 2 or fewer active units.',
    affinityPads: ['tank', 'gunship'],
    affinityTags: ['armoured', 'mech'],
    shopCost: 85,
  },
  battlefield_promotion: {
    id: 'battlefield_promotion',
    name: 'Battlefield Promotion',
    summary: 'Units gain +10% damage & +10% max HP per kill (up to 5 ranks).',
    affinityPads: ['tank', 'shotgun', 'gunship'],
    shopCost: 80,
  },
  salvage_rigs: {
    id: 'salvage_rigs',
    name: 'Salvage Rigs',
    summary: 'Ore Extractors mine 50% faster.',
    shopCost: 70,
  },
  overdrive_servos: {
    id: 'overdrive_servos',
    name: 'Overdrive Servos',
    summary: 'HQ Walker marches 25% faster through every sector.',
    shopCost: 75,
  },
  war_profiteer: {
    id: 'war_profiteer',
    name: 'War Profiteer',
    summary: '+1% damage to all units & HQ weapons per 10 banked Ore.',
    shopCost: 85,
  },
  victory_broadcast: {
    id: 'victory_broadcast',
    name: 'Victory Broadcast',
    summary: 'Every 10 kills grants +20% damage for 8s (stacking).',
    affinityPads: ['spotter', 'trooper'],
    shopCost: 80,
  },
  commendation_medals: {
    id: 'commendation_medals',
    name: 'Commendation Medals',
    summary: 'Each pad gains +1% permanent damage per kill across the whole run.',
    shopCost: 85,
  },
};

export const MANDATE_DEFS: Record<MandateId, MandateDef> = {
  penal_battalion: {
    id: 'penal_battalion',
    name: 'Penal Battalion',
    bonusText: 'Free Troopers drop every 20s.',
    costText: 'Penal Troopers explode on death (damaging nearby allies too).',
  },
  stripped_bulkheads: {
    id: 'stripped_bulkheads',
    name: 'Stripped Bulkheads',
    bonusText: '+1 General pad slot on the HQ Walker.',
    costText: '−25% max hull HP.',
  },
  emergency_requisition: {
    id: 'emergency_requisition',
    name: 'Emergency Requisition',
    bonusText: 'Gain a free Edict immediately.',
    costText: 'Next Shop stop is closed.',
  },
  forced_march: {
    id: 'forced_march',
    name: 'Forced March',
    bonusText: 'All Ore Extractors pay +50% Ore.',
    costText: 'Enemy waves are 25% larger.',
  },
};

export const ALL_WEAPON_PAD_IDS = Object.keys(WEAPON_PAD_DEFS) as WeaponPadId[];
export const ALL_GENERAL_PAD_IDS = Object.keys(GENERAL_PAD_DEFS) as GeneralPadId[];
export const ALL_REFIT_IDS = Object.keys(REFIT_DEFS) as RefitId[];
export const ALL_EDICT_IDS = Object.keys(EDICT_DEFS) as EdictId[];
export const ALL_MANDATE_IDS = Object.keys(MANDATE_DEFS) as MandateId[];

export interface ModContext {
  readonly edicts: readonly EdictId[];
  readonly bankOre: number;
  readonly killsByPad: Readonly<Record<string, number>>;
  readonly weaponPadCount: number;
}

export interface ComputedWeaponStats {
  readonly damage: number;
  readonly bonusDamage: number;
  readonly cooldown: number;
  readonly range: number;
  readonly splashRadius: number;
  readonly maxCharges: number;
  /** Sustained single-target effective DPS (`damage / cooldown`). */
  readonly effectiveDps: number;
  /** Sustained DPS against `bonusTag` targets (`(damage + bonusDamage) / cooldown`). */
  readonly bonusDps: number;
}

export interface ComputedGeneralStats {
  readonly cooldown: number;
  readonly maxCharges: number;
  readonly activeCap: number;
  readonly squadSize: number;
  readonly hpMul: number;
  readonly dmgMul: number;
  readonly effectRadius: number;
  readonly power: number;
  readonly tags: readonly UnitTag[];
}

export function canApplyRefitToWeapon(refit: RefitId, pad: MountedWeaponPad): boolean {
  if (pad.refits.length >= MAX_REFITS_PER_PAD) return false;
  const def = REFIT_DEFS[refit];
  if (refit === 'extended_capacitors') {
    return WEAPON_PAD_DEFS[pad.id].manual;
  }
  return def.appliesTo === 'weapon' || def.appliesTo === 'any';
}

export function canApplyRefitToGeneral(refit: RefitId, pad: MountedGeneralPad): boolean {
  if (pad.refits.length >= MAX_REFITS_PER_PAD) return false;
  const def = REFIT_DEFS[refit];
  const padDef = GENERAL_PAD_DEFS[pad.id];
  if (def.appliesTo === 'any' || def.appliesTo === 'general') return true;
  if (def.appliesTo === 'unit') {
    return padDef.category === 'unit' || padDef.category === 'defense';
  }
  if (def.appliesTo === 'bio_unit') {
    const tags = resolveGeneralTags(pad);
    return padDef.category === 'unit' && tags.includes('bio');
  }
  return false;
}

export function resolveGeneralTags(pad: MountedGeneralPad): UnitTag[] {
  const base = [...GENERAL_PAD_DEFS[pad.id].tags];
  if (pad.refits.includes('cybernetic_augmentation')) {
    const idx = base.indexOf('bio');
    if (idx !== -1) base.splice(idx, 1);
    if (!base.includes('mech')) base.push('mech');
  }
  return base;
}

export function computeWeaponStats(pad: MountedWeaponPad, ctx: ModContext): ComputedWeaponStats {
  const def = WEAPON_PAD_DEFS[pad.id];
  let dmgMul = 1;
  let cdMul = 1;
  let splashMul = 1;
  let maxCharges = def.maxCharges;

  for (const r of pad.refits) {
    if (r === 'rapid_loader') cdMul *= 0.8;
    if (r === 'extended_capacitors' && def.manual) maxCharges += 1;
    if (r === 'heavy_ordnance') {
      dmgMul *= 1.25;
      splashMul *= 1.15;
    }
  }
  if (def.manual && ctx.edicts.includes('fire_mission_priority')) {
    cdMul *= 0.75;
  }
  if (ctx.edicts.includes('war_profiteer')) {
    dmgMul *= 1 + Math.floor(ctx.bankOre / 10) * 0.01;
  }
  if (ctx.edicts.includes('interlocking_fire')) {
    dmgMul *= 1 + ctx.weaponPadCount * 0.15;
  }
  if (ctx.edicts.includes('commendation_medals')) {
    const kills = ctx.killsByPad[`w:${pad.id}`] ?? 0;
    dmgMul *= 1 + kills * 0.01;
  }

  const damage = Math.round(def.damage * dmgMul);
  const bonusDamage = def.bonusDamage ? Math.round(def.bonusDamage * dmgMul) : 0;
  const cooldown = Math.max(0.18, def.cooldown * cdMul);
  const effectiveDps = Number((damage / cooldown).toFixed(1));
  const bonusDps =
    def.bonusTag && bonusDamage > 0
      ? Number(((damage + bonusDamage) / cooldown).toFixed(1))
      : effectiveDps;

  return {
    damage,
    bonusDamage,
    cooldown,
    range: def.range,
    splashRadius: def.splashRadius * splashMul,
    maxCharges: def.manual ? Math.min(4, maxCharges) : 0,
    effectiveDps,
    bonusDps,
  };
}

export function computeGeneralStats(pad: MountedGeneralPad, ctx: ModContext): ComputedGeneralStats {
  const def = GENERAL_PAD_DEFS[pad.id];
  let cdMul = 1;
  let maxCharges = def.maxCharges;
  let activeCap = def.activeCap;
  let hpMul = 1;
  let dmgMul = 1;
  let radiusMul = 1;

  for (const r of pad.refits) {
    if (r === 'mass_conscription') {
      cdMul *= 0.65;
      activeCap += 2;
      hpMul *= 0.75;
    } else if (r === 'extended_capacitors') {
      maxCharges += 1;
    } else if (r === 'ablative_plating') {
      hpMul *= 1.35;
    } else if (r === 'cybernetic_augmentation') {
      hpMul *= 1.15;
    } else if (r === 'rapid_loader') {
      cdMul *= 0.8;
    } else if (r === 'heavy_ordnance') {
      dmgMul *= 1.25;
      radiusMul *= 1.15;
    }
  }

  if (ctx.edicts.includes('fire_mission_priority')) {
    cdMul *= 0.75;
  }
  if (
    ctx.edicts.includes('overflow_bays') &&
    (def.category === 'unit' || def.category === 'defense')
  ) {
    activeCap += 4;
  }
  if (ctx.edicts.includes('war_profiteer')) {
    dmgMul *= 1 + Math.floor(ctx.bankOre / 10) * 0.01;
  }
  if (ctx.edicts.includes('commendation_medals')) {
    const kills = ctx.killsByPad[`g:${pad.id}`] ?? 0;
    dmgMul *= 1 + kills * 0.01;
  }

  return {
    cooldown: Math.max(1.5, def.cooldown * cdMul),
    maxCharges: Math.min(4, maxCharges),
    activeCap,
    squadSize: def.squadSize,
    hpMul,
    dmgMul,
    effectRadius: def.effectRadius * radiusMul,
    power: Math.round(def.power * (def.category === 'strike' ? dmgMul : 1)),
    tags: resolveGeneralTags(pad),
  };
}

export type UpgradeOffer =
  | { readonly kind: 'weapon'; readonly id: WeaponPadId }
  | { readonly kind: 'general'; readonly id: GeneralPadId }
  | { readonly kind: 'refit'; readonly id: RefitId }
  | { readonly kind: 'edict'; readonly id: EdictId };

export interface OfferRollState {
  readonly weaponPads: readonly (MountedWeaponPad | null)[];
  readonly generalPads: readonly (MountedGeneralPad | null)[];
  readonly edicts: readonly EdictId[];
}

/**
 * Roll `count` distinct upgrade offers weighted slightly toward currently mounted
 * pads and tags while keeping wildcards so the player can pivot.
 */
export function offerKey(offer: UpgradeOffer): string {
  return `${offer.kind}:${offer.id}`;
}

export function rollUpgradeOffers(
  state: OfferRollState,
  rng: Rng,
  count = 3,
  excludeKeys?: ReadonlySet<string>,
): UpgradeOffer[] {
  const mountedWeapons = new Set<WeaponPadId>();
  for (const w of state.weaponPads) {
    if (w) mountedWeapons.add(w.id);
  }
  const mountedGenerals = new Set<GeneralPadId>();
  const mountedTags = new Set<UnitTag>();
  for (const g of state.generalPads) {
    if (g) {
      mountedGenerals.add(g.id);
      for (const t of resolveGeneralTags(g)) mountedTags.add(t);
    }
  }
  const ownedEdicts = new Set(state.edicts);

  interface WeightedOffer {
    offer: UpgradeOffer;
    weight: number;
    key: string;
  }

  const pool: WeightedOffer[] = [];

  for (const id of ALL_WEAPON_PAD_IDS) {
    if (id === 'pd_turret' || mountedWeapons.has(id)) continue;
    const hasEmptyOrStarterWeapon = state.weaponPads.some(
      (w) => w === null || w.id === 'pd_turret',
    );
    pool.push({
      offer: { kind: 'weapon', id },
      weight: hasEmptyOrStarterWeapon ? 2.2 : 1.1,
      key: `weapon:${id}`,
    });
  }

  for (const id of ALL_GENERAL_PAD_IDS) {
    if (id === 'harvester_pod' || mountedGenerals.has(id)) continue;
    const hasEmptyGeneral = state.generalPads.some((g) => g === null);
    pool.push({
      offer: { kind: 'general', id },
      weight: hasEmptyGeneral ? 2.4 : 1.2,
      key: `general:${id}`,
    });
  }

  for (const id of ALL_REFIT_IDS) {
    const fitsWeapon = state.weaponPads.some((w) => w !== null && canApplyRefitToWeapon(id, w));
    const fitsGeneral = state.generalPads.some((g) => g !== null && canApplyRefitToGeneral(id, g));
    if (!fitsWeapon && !fitsGeneral) continue;
    pool.push({
      offer: { kind: 'refit', id },
      weight: 2.0,
      key: `refit:${id}`,
    });
  }

  for (const id of ALL_EDICT_IDS) {
    if (ownedEdicts.has(id)) continue;
    const def = EDICT_DEFS[id];
    let weight = 1.4;
    if (def.affinityPads) {
      for (const p of def.affinityPads) {
        if (mountedWeapons.has(p as WeaponPadId) || mountedGenerals.has(p as GeneralPadId)) {
          weight += 0.9;
        }
      }
    }
    if (def.affinityTags) {
      for (const t of def.affinityTags) {
        if (mountedTags.has(t)) weight += 0.5;
      }
    }
    pool.push({
      offer: { kind: 'edict', id },
      weight,
      key: `edict:${id}`,
    });
  }

  const picked: UpgradeOffer[] = [];
  const usedKeys = new Set<string>(excludeKeys);
  const maxDraws = Math.min(count, pool.filter((p) => !usedKeys.has(p.key)).length);

  for (let i = 0; i < maxDraws; i++) {
    let totalWeight = 0;
    for (const item of pool) {
      if (!usedKeys.has(item.key)) totalWeight += item.weight;
    }
    if (totalWeight <= 0) break;

    let roll = rng.next() * totalWeight;
    let chosen: WeightedOffer | null = null;
    for (const item of pool) {
      if (usedKeys.has(item.key)) continue;
      roll -= item.weight;
      if (roll <= 0) {
        chosen = item;
        break;
      }
    }
    if (!chosen) {
      chosen = pool.find((p) => !usedKeys.has(p.key)) ?? null;
    }
    if (!chosen) break;
    usedKeys.add(chosen.key);
    picked.push(chosen.offer);
  }

  return picked;
}
