/**
 * Content catalog, Armor/Damage counter matrix & 5-Mission Crusade Builders
 * for Space Orc Crusade (Territory & Socket-Base Roguelite RTS).
 * Pure headless TypeScript (zero Canvas/DOM imports).
 */
import { buildSc2PortMission } from './crusade_sc2_missions';
import type {
  ArmorClass,
  BasePadKind,
  BasePadSpec,
  CrusadeBasePad,
  CrusadeCage,
  CrusadeMap,
  CrusadeMissionBlueprint,
  CrusadeMissionCatalogEntry,
  CrusadeMissionIndex,
  CrusadeOutpost,
  CrusadePos,
  CrusadeScrapDrop,
  CrusadeScrapNode,
  CrusadeTile,
  CrusadeUnit,
  CrusadeUnitKind,
  EnemyUnitKind,
  HeroClassId,
  HeroClassSpec,
  HeroKitId,
  HqTierSpec,
  MekUpgradeId,
  MekUpgradeSpec,
  TrainableUnitKind,
  WarbandReinforceSpec,
} from './crusade_types';
import { createRng } from './rng';

type Vec2 = CrusadePos;

export function createMap(width: number, height: number): CrusadeMap {
  return {
    width,
    height,
    tiles: new Array<CrusadeTile>(width * height).fill('ground'),
  };
}

export function setTile(map: CrusadeMap, x: number, y: number, tile: CrusadeTile): void {
  if (x >= 0 && y >= 0 && x < map.width && y < map.height) {
    map.tiles[y * map.width + x] = tile;
  }
}

export function fillRect(
  map: CrusadeMap,
  x: number,
  y: number,
  w: number,
  h: number,
  tile: CrusadeTile,
): void {
  for (let ty = y; ty < y + h; ty++) {
    for (let tx = x; tx < x + w; tx++) {
      setTile(map, tx, ty, tile);
    }
  }
}

export function isWalkable(map: CrusadeMap, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return false;
  const t = map.tiles[ty * map.width + tx];
  return t === 'ground' || t === 'road';
}

// =============================================================================
// 1. Five Mission-Fitted SC2-Authentic Space Orc Commander Kits
// =============================================================================

export const HERO_KITS: Record<HeroKitId, HeroClassSpec> = {
  raider: {
    id: 'megaboss',
    kitId: 'raider',
    name: 'Mega-Boss',
    commanderName: 'Warboss Gorgutz',
    sc2KitTag: 'WoL Raider / Field Commander Kit',
    title: 'Frontline Warboss & Drop-Pod Raider',
    playstyle: 'Frontline cleave, Waaagh! Stim, Drop-Pod Boyz & Orbital Rok-Drop',
    portrait: './art/crusade/portrait_megaboss.png',
    maxHp: 350,
    speed: 4.5,
    range: 1.85,
    damage: 34,
    attackCooldown: 0.72,
    permaCloak: false,
    abilities: [
      {
        slot: 0,
        key: 'Q',
        name: 'CHOPPA CLEAVE',
        shortDesc: 'Heavy 3.1-tile melee cleave & armor crunch around Hero',
        targeting: 'instant',
        cooldown: 5.0,
        furyCost: 0,
        range: 3.1,
        radius: 3.1,
        iconKey: 'icon_leap_strike',
      },
      {
        slot: 1,
        key: 'W',
        name: 'WAAAGH! STIM',
        shortDesc: 'Hero + nearby Orcs gain +45% speed/DPS & shield (6s)',
        targeting: 'instant',
        cooldown: 15,
        furyCost: 0,
        range: 12,
        radius: 12,
        iconKey: 'icon_squad_order',
      },
      {
        slot: 2,
        key: 'E',
        name: 'DROP-POD BOYZ',
        shortDesc: 'Calls down 2 Choppa Boyz onto target zone',
        targeting: 'point',
        cooldown: 20,
        furyCost: 20,
        range: 12,
        radius: 2.2,
        iconKey: 'icon_roach',
      },
      {
        slot: 3,
        key: 'R',
        name: 'JUMP SLAM',
        shortDesc: 'Rocket-leap over walls/chokes & stun landing (2.2s)',
        targeting: 'point',
        cooldown: 10,
        furyCost: 0,
        range: 10,
        radius: 2.8,
        iconKey: 'icon_psi_shift',
      },
      {
        slot: 4,
        key: 'F',
        name: 'ROK-DROP',
        shortDesc: 'Orbital meteor siege strike on painted target',
        targeting: 'point',
        cooldown: 42,
        furyCost: 40,
        range: 16,
        radius: 4.5,
        iconKey: 'icon_nuke',
      },
    ],
  },
  highlord: {
    id: 'megaboss',
    kitId: 'highlord',
    name: 'Highlord Boss',
    commanderName: 'Highlord Gorgutz',
    sc2KitTag: 'LotV Alarak + Spear of Adun Kit',
    title: 'Duelist Champion & Orbital Overlord',
    playstyle: 'Deadly Charge, Destruction Wave knockback, Shield Overcharge & Warp-In',
    portrait: './art/crusade/portrait_megaboss.png',
    maxHp: 370,
    speed: 4.6,
    range: 1.9,
    damage: 36,
    attackCooldown: 0.7,
    permaCloak: false,
    abilities: [
      {
        slot: 0,
        key: 'Q',
        name: 'DEADLY CHARGE',
        shortDesc: 'Rocket-lunge onto target foe/zone for 125 burst dmg',
        targeting: 'point',
        cooldown: 6.5,
        furyCost: 0,
        range: 8.5,
        radius: 2.2,
        iconKey: 'icon_leap_strike',
      },
      {
        slot: 1,
        key: 'W',
        name: 'KRUMP WAVE',
        shortDesc: 'Destruction Wave: knocks foes back 3 tiles + 2s stun',
        targeting: 'instant',
        cooldown: 9,
        furyCost: 0,
        range: 4.4,
        radius: 4.4,
        iconKey: 'icon_mind_blast',
      },
      {
        slot: 2,
        key: 'E',
        name: 'OVERCHARGE',
        shortDesc: 'Spear of Adun Shield Overcharge: +110 shield to nearby Orcs',
        targeting: 'instant',
        cooldown: 16,
        furyCost: 0,
        range: 12,
        radius: 12,
        iconKey: 'icon_psi_shield',
      },
      {
        slot: 3,
        key: 'R',
        name: 'WARP-IN BOYZ',
        shortDesc: 'Drops 2 reinforcements directly into the clash',
        targeting: 'point',
        cooldown: 20,
        furyCost: 20,
        range: 13,
        radius: 2.2,
        iconKey: 'icon_squad_order',
      },
      {
        slot: 4,
        key: 'F',
        name: 'SOLAR LANCE',
        shortDesc: 'Precision orbital barrage scorching target lane',
        targeting: 'point',
        cooldown: 42,
        furyCost: 40,
        range: 16,
        radius: 4.8,
        iconKey: 'icon_nuke',
      },
    ],
  },
  kommando: {
    id: 'kommando',
    kitId: 'kommando',
    name: 'Purple Kommando',
    commanderName: 'Snagga da Sneaky',
    sc2KitTag: 'WoL Tosh / Nova Stealth Kit',
    title: 'Perma-Cloak Spec-Ops Boss',
    playstyle: 'Perma-cloak, Snipe, Domination Hijack, EMP Mind-Blast & 4.5s Nuke',
    portrait: './art/crusade/portrait_kommando.png',
    maxHp: 245,
    speed: 5.1,
    range: 7.2,
    damage: 26,
    attackCooldown: 0.78,
    permaCloak: true,
    abilities: [
      {
        slot: 0,
        key: 'Q',
        name: 'SNEAKY SNIPE',
        shortDesc: '135 armor-ignoring rail-shot (195 vs Sensor Turrets)',
        targeting: 'point',
        cooldown: 4.5,
        furyCost: 0,
        range: 11.5,
        radius: 1.5,
        iconKey: 'icon_snipe',
      },
      {
        slot: 1,
        key: 'W',
        name: 'LOOT RIDE',
        shortDesc: 'Domination: hijack 1 enemy Walker/Warden/Trooper permanently',
        targeting: 'point',
        cooldown: 16,
        furyCost: 0,
        range: 9.5,
        radius: 2.4,
        iconKey: 'icon_domination',
      },
      {
        slot: 2,
        key: 'E',
        name: 'MIND-EMP',
        shortDesc: 'Mind Blast: 45 AoE dmg, 3.5s stun & blinds Detectors (5s)',
        targeting: 'point',
        cooldown: 10,
        furyCost: 0,
        range: 9.5,
        radius: 3.6,
        iconKey: 'icon_mind_blast',
      },
      {
        slot: 3,
        key: 'R',
        name: 'SHADOW ROLL',
        shortDesc: 'Phase-tumble across hazards with 2.5s stealth burst',
        targeting: 'point',
        cooldown: 7.5,
        furyCost: 0,
        range: 8.5,
        radius: 1.2,
        iconKey: 'icon_psi_shift',
      },
      {
        slot: 4,
        key: 'F',
        name: 'ROK-NUKE',
        shortDesc: 'Tactical Nuke: 4.5s laser paint, 520 dmg (+200 struct) blast',
        targeting: 'point',
        cooldown: 45,
        furyCost: 0,
        range: 14,
        radius: 5.6,
        iconKey: 'icon_nuke',
      },
    ],
  },
  mekboss: {
    id: 'scrapmek',
    kitId: 'mekboss',
    name: 'Scrap-Mek',
    commanderName: 'Mekboss Zog-Wrench',
    sc2KitTag: 'WoL Swann / LotV Karax Kit',
    title: 'Heavy Ordnance & Mech Commander',
    playstyle: 'Anti-armor Tesla Zap, Flaming Betty Turrets, Repair Beam & Mines',
    portrait: './art/crusade/portrait_scrapmek.png',
    maxHp: 280,
    speed: 4.7,
    range: 6.4,
    damage: 25,
    attackCooldown: 0.74,
    permaCloak: false,
    abilities: [
      {
        slot: 0,
        key: 'Q',
        name: 'TESLA ZAP',
        shortDesc: 'Chain-lightning (4 foes, bonus vs Armored trains & walkers)',
        targeting: 'point',
        cooldown: 5.5,
        furyCost: 0,
        range: 9.5,
        radius: 3.6,
        iconKey: 'icon_mind_blast',
      },
      {
        slot: 1,
        key: 'W',
        name: 'BETTY TURRET',
        shortDesc: 'Drops an auto-firing Grot-Turret on target ground (max 2)',
        targeting: 'point',
        cooldown: 13,
        furyCost: 0,
        range: 7.5,
        radius: 1.2,
        iconKey: 'icon_roach',
      },
      {
        slot: 2,
        key: 'E',
        name: 'REPAIR BEAM',
        shortDesc: 'Heals Hero, nearby rigs/army & Base Pads (+95 HP)',
        targeting: 'instant',
        cooldown: 12,
        furyCost: 0,
        range: 10.5,
        radius: 10.5,
        iconKey: 'icon_mend',
      },
      {
        slot: 3,
        key: 'R',
        name: 'TELLY-MINE',
        shortDesc: 'Blink to target & detonate an anti-armor Squig-Mine behind you',
        targeting: 'point',
        cooldown: 8.5,
        furyCost: 0,
        range: 9.5,
        radius: 2.8,
        iconKey: 'icon_banelings',
      },
      {
        slot: 4,
        key: 'F',
        name: 'JUNK-STRIKE',
        shortDesc: 'Orbital bombardment + +50 Scrap windfall',
        targeting: 'point',
        cooldown: 42,
        furyCost: 35,
        range: 16,
        radius: 4.6,
        iconKey: 'icon_nuke',
      },
    ],
  },
  primal: {
    id: 'megaboss',
    kitId: 'primal',
    name: 'Primal Warboss',
    commanderName: 'Primal Gorgutz',
    sc2KitTag: 'HotS Primal Kerrigan Kit',
    title: 'Apex Boss-Hunter & Swarm Breaker',
    playstyle: 'Leaping Strike, Kinetic Blast, Army Mend, Psionic Shift & Apocalypse',
    portrait: './art/crusade/portrait_megaboss.png',
    maxHp: 380,
    speed: 4.8,
    range: 1.9,
    damage: 38,
    attackCooldown: 0.68,
    permaCloak: false,
    abilities: [
      {
        slot: 0,
        key: 'Q',
        name: 'LEAP KRUMP',
        shortDesc: 'Leaping Strike: lunge 8.5 tiles onto target for 115 burst dmg',
        targeting: 'point',
        cooldown: 6.0,
        furyCost: 0,
        range: 8.5,
        radius: 2.0,
        iconKey: 'icon_leap_strike',
      },
      {
        slot: 1,
        key: 'W',
        name: 'KINETIC BLAST',
        shortDesc: 'Long-range 145-dmg concussive spike (melts Spires & Bosses)',
        targeting: 'point',
        cooldown: 8.0,
        furyCost: 0,
        range: 9.8,
        radius: 2.0,
        iconKey: 'icon_snipe',
      },
      {
        slot: 2,
        key: 'E',
        name: 'WAAAGH! MEND',
        shortDesc: 'Mend: instant +115 Hero heal & +85 AoE army heal',
        targeting: 'instant',
        cooldown: 14,
        furyCost: 0,
        range: 10.5,
        radius: 10.5,
        iconKey: 'icon_mend',
      },
      {
        slot: 3,
        key: 'R',
        name: 'PSI-CHARGE',
        shortDesc: 'Psionic Shift: fast dash through foes (55 AoE trail dmg)',
        targeting: 'point',
        cooldown: 7.5,
        furyCost: 0,
        range: 9.0,
        radius: 2.4,
        iconKey: 'icon_psi_shift',
      },
      {
        slot: 4,
        key: 'F',
        name: 'APOKALYPSE',
        shortDesc: 'Apocalypse Storm: massive 320-dmg + 2.5s stun war-storm',
        targeting: 'point',
        cooldown: 45,
        furyCost: 40,
        range: 14,
        radius: 5.5,
        iconKey: 'icon_nuke',
      },
    ],
  },
};

export const HERO_CLASSES: readonly HeroClassSpec[] = Object.values(HERO_KITS);

export function getHeroKitSpec(kitId: HeroKitId): HeroClassSpec {
  return HERO_KITS[kitId];
}

export function getHeroClassSpec(id: HeroClassId): HeroClassSpec {
  const found = HERO_CLASSES.find((h) => h.id === id) ?? HERO_KITS.raider;
  return found;
}

// =============================================================================
// 3. Socket-Base Pads, HQ Tech Tiers, Mek-Shop Upgrades & T1-T3 Unit Roster
// =============================================================================

export const BASE_PAD_SPECS: readonly BasePadSpec[] = [
  {
    kind: 'boyz_hut',
    name: 'Boyz Hut',
    shortName: 'HUT',
    desc: 'Trains Choppas, Shootas & (T3) Mega-Nobz. Extra huts run parallel queues.',
    requiredTier: 1,
    scrapCost: 65,
    furyCost: 0,
    buildTime: 4.5,
    maxHp: 320,
    popBonus: 0,
    sightRadius: 7.0,
  },
  {
    kind: 'mek_shop',
    name: 'Mek-Shop',
    shortName: 'MEK',
    desc: 'T2: Trains Burnas, Buggies, (T3) Battle-Wagons + 3 Mek Tech Upgrades.',
    requiredTier: 2,
    scrapCost: 95,
    furyCost: 20,
    buildTime: 5.5,
    maxHp: 380,
    popBonus: 0,
    sightRadius: 7.0,
  },
  {
    kind: 'waaagh_totem',
    name: 'Waaagh! Totem',
    shortName: 'TOTEM',
    desc: '+6 Pop Cap & +15% speed/DPS aura +25% Fury nearby.',
    requiredTier: 1,
    scrapCost: 55,
    furyCost: 0,
    buildTime: 3.5,
    maxHp: 260,
    popBonus: 6,
    sightRadius: 7.5,
  },
  {
    kind: 'scrap_turret',
    name: 'Scrap-Turret',
    shortName: 'TURRET',
    desc: 'Fortified Grot defense bunker (long range + cloaked unit detection).',
    requiredTier: 1,
    scrapCost: 70,
    furyCost: 0,
    buildTime: 4.0,
    maxHp: 340,
    popBonus: 0,
    sightRadius: 8.5,
  },
];

export function getBasePadSpec(kind: Exclude<BasePadKind, 'empty'>): BasePadSpec {
  const found = BASE_PAD_SPECS.find((p) => p.kind === kind) ?? BASE_PAD_SPECS[0];
  if (!found) throw new Error('BASE_PAD_SPECS must not be empty');
  return found;
}

export const HQ_TIER_SPECS: readonly HqTierSpec[] = [
  {
    tier: 2,
    name: 'T2: MEK-YARD',
    desc: 'Unlocks Mek-Shop, Burnas, Scrap Buggies & Mek Tech Upgrades',
    scrapCost: 110,
    furyCost: 45,
    duration: 8.0,
  },
  {
    tier: 3,
    name: 'T3: FULL WAAAGH!',
    desc: 'Unlocks Mega-Nobz, Kustom Battle-Wagons & Supercharged Calldowns',
    scrapCost: 175,
    furyCost: 90,
    duration: 10.0,
  },
];

export function getHqTierSpec(tier: 2 | 3): HqTierSpec {
  const found = HQ_TIER_SPECS.find((t) => t.tier === tier) ?? HQ_TIER_SPECS[0];
  if (!found) throw new Error('HQ_TIER_SPECS must not be empty');
  return found;
}

export const MEK_UPGRADE_SPECS: readonly MekUpgradeSpec[] = [
  {
    id: 'spiky_armor',
    name: 'Spiky Scrap-Armor',
    shortName: 'ARMOR',
    desc: '+25% Max HP on infantry & Mega-Nobz + 15% melee thorns.',
    requiredTier: 2,
    scrapCost: 70,
    furyCost: 25,
    duration: 6.0,
  },
  {
    id: 'moar_dakka',
    name: 'Moar Dakka Barrels',
    shortName: 'DAKKA',
    desc: '+22% fire rate & +1.2 range on ranged units, vehicles & turrets.',
    requiredTier: 2,
    scrapCost: 80,
    furyCost: 30,
    duration: 6.0,
  },
  {
    id: 'super_fuel',
    name: 'Red-Hot Super-Fuel',
    shortName: 'FUEL',
    desc: '+20% move speed across army & +25% Waaagh! Fury gain in combat.',
    requiredTier: 3,
    scrapCost: 90,
    furyCost: 40,
    duration: 7.0,
  },
];

export function getMekUpgradeSpec(id: MekUpgradeId): MekUpgradeSpec {
  const found = MEK_UPGRADE_SPECS.find((u) => u.id === id) ?? MEK_UPGRADE_SPECS[0];
  if (!found) throw new Error('MEK_UPGRADE_SPECS must not be empty');
  return found;
}

export const WARBAND_SPECS: readonly WarbandReinforceSpec[] = [
  {
    kind: 'choppa',
    name: 'Choppa Boyz',
    shortName: 'CHOPPA',
    role: 'T1 Melee Brawlers (bonus vs Light)',
    requiredTier: 1,
    requiredPad: 'boyz_hut',
    scrapCost: 30,
    furyCost: 0,
    trainTime: 3.0,
    popCost: 1,
    countPerDrop: 1,
    armorClass: 'light',
    armor: 0,
    sightRadius: 6.8,
    maxHp: 105,
    speed: 4.5,
    range: 1.55,
    damage: 17,
    attackCooldown: 0.78,
    radius: 0.48,
  },
  {
    kind: 'shoota',
    name: 'Shoota Boyz',
    shortName: 'SHOOTA',
    role: 'T1 Dakka Gunners (bonus vs Light/Drones)',
    requiredTier: 1,
    requiredPad: 'boyz_hut',
    scrapCost: 40,
    furyCost: 0,
    trainTime: 3.5,
    popCost: 1,
    countPerDrop: 1,
    armorClass: 'light',
    armor: 0,
    sightRadius: 7.5,
    maxHp: 82,
    speed: 4.1,
    range: 6.6,
    damage: 14,
    attackCooldown: 0.72,
    radius: 0.46,
  },
  {
    kind: 'burna',
    name: 'Burna Boyz',
    shortName: 'BURNA',
    role: 'T2 Piercing Line-Flamers (melts Light swarms & Bunkers)',
    requiredTier: 2,
    requiredPad: 'mek_shop',
    scrapCost: 55,
    furyCost: 0,
    trainTime: 4.0,
    popCost: 2,
    countPerDrop: 1,
    armorClass: 'light',
    armor: 1,
    sightRadius: 7.0,
    maxHp: 122,
    speed: 4.3,
    range: 4.4,
    damage: 16,
    attackCooldown: 0.92,
    radius: 0.48,
    lineSplash: true,
    splashRadius: 0.65,
  },
  {
    kind: 'buggy',
    name: 'Scrap Buggy',
    shortName: 'BUGGY',
    role: 'T2 Fire-on-Move Raider (kites melee & hunts Armored/Light)',
    requiredTier: 2,
    requiredPad: 'mek_shop',
    scrapCost: 75,
    furyCost: 15,
    trainTime: 4.5,
    popCost: 2,
    countPerDrop: 1,
    armorClass: 'armored',
    armor: 1,
    sightRadius: 8.8,
    maxHp: 215,
    speed: 6.0,
    range: 6.5,
    damage: 20,
    attackCooldown: 0.68,
    radius: 0.72,
    fireWhileMoving: true,
  },
  {
    kind: 'meganob',
    name: 'Mega-Nobz',
    shortName: 'MEGANOB',
    role: 'T3 Armored Shock-Troops (crushes Walkers & Wardens)',
    requiredTier: 3,
    requiredPad: 'boyz_hut',
    scrapCost: 95,
    furyCost: 30,
    trainTime: 5.5,
    popCost: 3,
    countPerDrop: 1,
    armorClass: 'armored',
    armor: 2,
    sightRadius: 7.2,
    maxHp: 310,
    speed: 3.9,
    range: 1.8,
    damage: 38,
    attackCooldown: 0.92,
    radius: 0.62,
  },
  {
    kind: 'battlewagon',
    name: 'Kustom Battle-Wagon',
    shortName: 'WAGON',
    role: 'T3 Spiked Siege Rig (radial splash demolishes Bunkers & Armor)',
    requiredTier: 3,
    requiredPad: 'mek_shop',
    scrapCost: 140,
    furyCost: 50,
    trainTime: 6.5,
    popCost: 4,
    countPerDrop: 1,
    armorClass: 'armored',
    armor: 3,
    sightRadius: 9.2,
    maxHp: 460,
    speed: 3.8,
    range: 8.2,
    damage: 48,
    attackCooldown: 1.45,
    radius: 0.96,
    splashRadius: 2.4,
  },
];

export function getWarbandSpec(kind: TrainableUnitKind): WarbandReinforceSpec {
  const found = WARBAND_SPECS.find((w) => w.kind === kind) ?? WARBAND_SPECS[0];
  if (!found) throw new Error('WARBAND_SPECS must not be empty');
  return found;
}

/**
 * SC2-style Weapon Bonus + Flat Armor Calculation:
 * `max(1, round(baseDmg * mult) + flatBonus - target.armor)`.
 * Creates real SC2 counter contrast (rapid-fire Shootas plink against Armor-2/3 Walkers,
 * while Mega-Nobz, Battle-Wagons, and Buggies crack heavy armor & structures cleanly).
 */
export function computeCrusadeDamage(
  baseDamage: number,
  attackerKind: CrusadeUnitKind | undefined,
  target: { readonly armorClass: ArmorClass; readonly armor: number },
  opts?: { readonly ignoreArmor?: boolean },
): number {
  let dmg = baseDamage;
  if (attackerKind) {
    dmg = Math.round(dmg * getArmorMultiplier(attackerKind, target.armorClass));
    if (
      attackerKind === 'burna' &&
      (target.armorClass === 'light' || target.armorClass === 'structure')
    ) {
      dmg += 8;
    } else if (attackerKind === 'buggy' && target.armorClass === 'armored') {
      dmg += 12;
    } else if (attackerKind === 'meganob' && target.armorClass === 'armored') {
      dmg += 14;
    } else if (attackerKind === 'battlewagon' && target.armorClass === 'structure') {
      dmg += 18;
    } else if (
      (attackerKind === 'siege_walker' || attackerKind === 'hijacked_walker') &&
      target.armorClass === 'armored'
    ) {
      dmg += 10;
    }
  }
  const reduction = opts?.ignoreArmor ? 0 : Math.max(0, target.armor);
  return Math.max(1, dmg - reduction);
}

/**
 * Armor/Damage Counter Matrix (`Light` / `Armored` / `Structure`).
 * Rewards mixed army comps rather than single-unit spam.
 */
export function getArmorMultiplier(attacker: CrusadeUnitKind, targetArmor: ArmorClass): number {
  switch (attacker) {
    case 'choppa':
      return targetArmor === 'light' ? 1.25 : targetArmor === 'armored' ? 0.78 : 1.0;
    case 'shoota':
      return targetArmor === 'light' ? 1.25 : targetArmor === 'structure' ? 0.8 : 0.95;
    case 'burna':
      return targetArmor === 'light' ? 1.4 : targetArmor === 'structure' ? 1.45 : 0.85;
    case 'buggy':
      return targetArmor === 'light' ? 1.25 : targetArmor === 'armored' ? 0.95 : 0.9;
    case 'meganob':
      return targetArmor === 'armored' ? 1.45 : targetArmor === 'structure' ? 1.25 : 1.0;
    case 'battlewagon':
      return targetArmor === 'structure' ? 1.55 : targetArmor === 'armored' ? 1.3 : 1.0;
    case 'siege_walker':
    case 'hijacked_walker':
      return targetArmor === 'armored' ? 1.3 : targetArmor === 'structure' ? 1.35 : 0.95;
    case 'tin_trooper':
      return targetArmor === 'light' ? 1.15 : targetArmor === 'armored' ? 0.85 : 0.9;
    case 'void_brood':
      return targetArmor === 'light' ? 1.2 : 0.85;
    default:
      return 1.0;
  }
}

// =============================================================================
// 4. Cosmic War-God Commentary (Booming, Over-the-Top, Silly)
// =============================================================================

export const WARGOD_LINES = {
  missionStart: [
    'LADIES AN’ GROTS! WELCOME TO DA SCRAPYARD SMACKDOWN!! CAPTURE DEM NODES AN’ KRUMP ‘EM ALL!',
    'I JUST DROPPED YER SOUL IN A FRESH BODY — BUILD SOME HUTS AN’ MAKE ME PROUD!',
    'NO TURTLIN’ ON MY WATCH! FIGHT TO FILL YER WAAAGH! FURY AN’ CRANK DA TECH!!',
    'DA IRON DIRECTORATE JUST POLISHED THEIR SHINY BOOTS! GO GET ‘EM REAL MUDDY!!',
  ],
  outpostCaptured: [
    'OUTPOST LOOTED!! NEW BASE PADS OPENED — SLAP DOWN A MEK-SHOP AN’ CRANK OUT DA BOYZ!',
    'LOOK AT THAT CHECKERED BANNER!! DA TIN-CANS ARE CRYIN’ IN THEIR HELMETS!',
    'FORWARD DROP-TOTEM ONLINE! NOW DAT’S PROPER SPACE ORC REAL ESTATE!',
  ],
  nodeCaptured: [
    'SCRAP NODE CLAIMED!! LET DAT SALVAGE FLOW RIGHT INTO DA BOYZ HUTS!',
    'SHINY SCRAP PILE SECURED!! DON’T LEAVE IT UNGUARDED — DEM TIN-CANS LOVE STEALIN’ IT BACK!',
  ],
  tierUp: [
    'WAR-CAMP UPGRADED!! TIME FER BIGGER GUNZ, LOUDER RIGS, AN’ PROPER EXPLOSIONS!!',
    'FULL WAAAGH! TECH ONLINE!! UNLEASH DA MEGA-NOBZ AN’ BATTLE-WAGONS!!',
  ],
  cageFreed: [
    'PRISON BREAK!! LOOK AT DEM FRESH BOYZ SPRINTIN’ STRAIGHT FER DA FIGHT!',
    'CAGE SMASHED!! FREE MUSCLE FOR DA HORDE!',
  ],
  calldown: [
    'INCOMIN’ SPECIAL DELIVERY FROM YER FAVORITE COSMIC WAR-GOD!! WATCH YER HEADS!!',
    'OHHH YEAH!! CATCH THIS FLAMING SPACE-ROK, TIN-CANS!!',
    'FROM THE TOP ROPE OF ORBIT!! KABOOOOOOM!!',
  ],
  hijack: [
    'HA!! HE JUST WELDED CHECKERS ON THEIR WALKER AND STOLE IT!! LEGEND!!',
    'NOT YOUR TANK ANYMORE, SHINY-BOY!!',
  ],
  heroRezStart: [
    'HAHA! YA GOT SQUISHED! GOOD THING YER WAR-CAMP STILL STANDS — COOKIN’ UP A FRESH BODY IN 15 SECONDS!!',
    'OOF! FLAT AS A SQUIG-CAKE! HOLD DA FORT, BOYZ — RE-DROPPIN’ DA BOSS AT HQ SOON!!',
  ],
  heroRezDone: [
    'BACK FROM DA WARP!! FRESH BOOTS, SAME BIG MOUTH — GET BACK IN DA BRAWL!!',
    'SOUL RE-INSERTED!! NOW GO SMASH WHOEVER DID THAT!!',
  ],
  bossIntro: [
    'BEHOLD DA VOID-MAW LEVIATHAN!! HOLD YER SCRAP NODES, DODGE DA GLOWY CIRCLES, AN’ KRUMP IT!!',
  ],
  victory: [
    'CRUSADE CHAMPION!! GREATEST SHOW IN DA GALAXY!! DROP BACK IN FER EVEN BIGGER EXPLOSIONS!!',
  ],
  deathRoasts: [
    'OHHH! BASE SMASHED FLAT AS A PANCAKE! GET BACK IN A FRESH BODY AN’ DO IT AGAIN!',
    'DA WAR-CAMP WENT KABOOM!! MY SHOW NEEDS RATINGS — SOUL RE-DROPPED TO DA FRONT LINE!',
    'TIN-CANS GOT LUCKY! SEVEN OUTTA TEN FOR STYLE, ZERO FOR BASE DEFENSE!',
    'GLORIOUS SPLAT!! SHAKE IT OFF AN’ COME BACK EVEN LOUDER!',
  ],
} as const;

export function pickWarGodLine(category: keyof typeof WARGOD_LINES, seed: number): string {
  const arr = WARGOD_LINES[category];
  return arr[Math.abs(seed) % arr.length] ?? arr[0];
}

// =============================================================================
// 5. Enemy Factory & 5 Handcrafted RTS Crusade Mission Blueprints
// =============================================================================

export function makeEnemyUnit(
  id: number,
  kind: EnemyUnitKind,
  pos: Vec2,
  tier: number,
  patrolB: Vec2 | null = null,
): CrusadeUnit {
  const hpScale = 1 + Math.max(0, tier) * 0.22;
  const dmgScale = 1 + Math.max(0, tier) * 0.14;
  const specs: Record<
    EnemyUnitKind,
    {
      hp: number;
      speed: number;
      range: number;
      dmg: number;
      cd: number;
      radius: number;
      detect: number;
      sight: number;
      armor: ArmorClass;
      flatArmor: number;
      structure: boolean;
      isAir?: boolean;
      minRange?: number;
      fireWhileMoving?: boolean;
      label?: string;
    }
  > = {
    tin_trooper: {
      hp: 62,
      speed: 3.4,
      range: 5.6,
      dmg: 9,
      cd: 0.9,
      radius: 0.44,
      detect: 0,
      sight: 7,
      armor: 'light',
      flatArmor: 0,
      structure: false,
    },
    shield_warden: {
      hp: 165,
      speed: 2.9,
      range: 2.0,
      dmg: 16,
      cd: 1.0,
      radius: 0.56,
      detect: 0,
      sight: 6.5,
      armor: 'armored',
      flatArmor: 2,
      structure: false,
    },
    sensor_turret: {
      hp: 150,
      speed: 0,
      range: 6.5,
      dmg: 13,
      cd: 0.88,
      radius: 0.72,
      detect: 7.4,
      sight: 8,
      armor: 'structure',
      flatArmor: 1,
      structure: true,
      label: 'SENSOR TOWER',
    },
    recon_drone: {
      hp: 68,
      speed: 3.8,
      range: 4.5,
      dmg: 7,
      cd: 1.0,
      radius: 0.42,
      detect: 6.8,
      sight: 8.5,
      armor: 'light',
      flatArmor: 0,
      structure: false,
      isAir: true,
    },
    siege_walker: {
      hp: 255,
      speed: 2.7,
      range: 8.2,
      dmg: 27,
      cd: 1.55,
      radius: 0.88,
      detect: 0,
      sight: 8.5,
      armor: 'armored',
      flatArmor: 2,
      structure: false,
      minRange: 2.4,
      label: 'SIEGE WALKER',
    },
    bunker: {
      hp: 340,
      speed: 0,
      range: 7.0,
      dmg: 18,
      cd: 0.85,
      radius: 1.15,
      detect: 0,
      sight: 8,
      armor: 'structure',
      flatArmor: 2,
      structure: true,
      label: 'DIRECTORATE BUNKER',
    },
    outpost_hq: {
      hp: 400,
      speed: 0,
      range: 6.5,
      dmg: 15,
      cd: 1.1,
      radius: 1.35,
      detect: 0,
      sight: 8.5,
      armor: 'structure',
      flatArmor: 2,
      structure: true,
      label: 'DIRECTORATE OUTPOST',
    },
    staging_base: {
      hp: 560,
      speed: 0,
      range: 7.8,
      dmg: 21,
      cd: 1.05,
      radius: 1.55,
      detect: 6.5,
      sight: 9,
      armor: 'structure',
      flatArmor: 2,
      structure: true,
      label: 'ARTILLERY STAGING BASE',
    },
    fortress_hq: {
      hp: 840,
      speed: 0,
      range: 7.8,
      dmg: 24,
      cd: 1.0,
      radius: 1.85,
      detect: 7.5,
      sight: 10,
      armor: 'structure',
      flatArmor: 3,
      structure: true,
      label: 'DIRECTORATE CITADEL',
    },
    reactor_core: {
      hp: 470,
      speed: 0,
      range: 5.5,
      dmg: 15,
      cd: 1.2,
      radius: 1.45,
      detect: 0,
      sight: 7,
      armor: 'structure',
      flatArmor: 2,
      structure: true,
      label: 'GILDED REACTOR CORE',
    },
    void_nest: {
      hp: 420,
      speed: 0,
      range: 5.0,
      dmg: 14,
      cd: 1.25,
      radius: 1.35,
      detect: 0,
      sight: 7.5,
      armor: 'structure',
      flatArmor: 1,
      structure: true,
      label: 'VOID BROOD NEST',
    },
    void_maw: {
      hp: 1380,
      speed: 2.35,
      range: 3.3,
      dmg: 34,
      cd: 1.3,
      radius: 1.75,
      detect: 8.5,
      sight: 10,
      armor: 'armored',
      flatArmor: 3,
      structure: false,
      label: 'VOID-MAW LEVIATHAN',
    },
    void_brood: {
      hp: 58,
      speed: 4.5,
      range: 1.5,
      dmg: 11,
      cd: 0.8,
      radius: 0.42,
      detect: 0,
      sight: 6.5,
      armor: 'light',
      flatArmor: 0,
      structure: false,
    },
    scrap_train: {
      hp: 620,
      speed: 1.6,
      range: 6.2,
      dmg: 14,
      cd: 1.05,
      radius: 1.25,
      detect: 0,
      sight: 8,
      armor: 'armored',
      flatArmor: 2,
      structure: false,
      fireWhileMoving: true,
      label: 'ARMORED SCRAP-TRAIN',
    },
    infested_hut: {
      hp: 165,
      speed: 0,
      range: 0,
      dmg: 0,
      cd: 99,
      radius: 1.05,
      detect: 0,
      sight: 6,
      armor: 'structure',
      flatArmor: 1,
      structure: true,
      label: 'INFESTED VOID-HUT',
    },
    coolant_spire: {
      hp: 460,
      speed: 0,
      range: 6.2,
      dmg: 16,
      cd: 1.15,
      radius: 1.4,
      detect: 0,
      sight: 8,
      armor: 'structure',
      flatArmor: 2,
      structure: true,
      label: 'CRYO-COOLANT SPIRE',
    },
  };
  const s = specs[kind];
  const maxHp = Math.round(s.hp * hpScale);
  return {
    id,
    team: 'enemy',
    kind,
    isHero: false,
    isStructure: s.structure,
    isAir: s.isAir ?? false,
    armorClass: s.armor,
    armor: s.flatArmor,
    minRange: s.minRange ?? 0,
    fireWhileMoving: s.fireWhileMoving ?? false,
    sightRadius: s.sight,
    popCost: 0,
    pos: { x: pos.x, y: pos.y },
    heading: Math.PI / 2,
    hp: maxHp,
    maxHp,
    shield: 0,
    radius: s.radius,
    speed: s.speed,
    range: s.range,
    damage: Math.round(s.dmg * dmgScale),
    attackCooldown: 0.2,
    maxAttackCooldown: s.cd,
    cloaked: false,
    cloakTimer: 0,
    detected: false,
    stunTimer: 0,
    buffTimer: 0,
    empDisabledTimer: 0,
    detectRadius: s.detect,
    lifeTimer: null,
    moveTarget: null,
    attackMoveTarget: null,
    orderHold: false,
    stationed: false,
    attackTargetId: null,
    patrolA: patrolB ? { x: pos.x, y: pos.y } : null,
    patrolB: patrolB ? { x: patrolB.x, y: patrolB.y } : null,
    patrolForward: true,
    bossCycle: 0,
    bossAttackTimer: 3.5,
    shieldBashCd: 0,
    hitFlash: 0,
    attackAnimTimer: 0,
    walkAnimTimer: 0,
    walkCycleDist: 0,
    label: s.label,
  };
}

export const CRUSADE_MISSION_CATALOG: readonly CrusadeMissionCatalogEntry[] = [
  {
    index: 0,
    missionNum: 1,
    shortTag: 'M01',
    title: 'Scrapyard Breakout',
    sc2Origin: 'WoL · The Outlaws',
    summary: 'Capture Scrap Nodes, build your first Pads & crush the Citadel.',
    biome: 'volcanic_scrap',
    kitId: 'raider',
    winCondition: 'destroy_citadel',
  },
  {
    index: 1,
    missionNum: 2,
    shortTag: 'M02',
    title: 'Three Shrines of Gork',
    sc2Origin: 'LotV · Temple of Unification',
    summary: 'Capture & hold all 3 Celestial Shrines simultaneously for 10s!',
    biome: 'void_crater',
    kitId: 'highlord',
    winCondition: 'hold_shrines',
  },
  {
    index: 2,
    missionNum: 3,
    shortTag: 'M03',
    title: 'Tin-Can Hijack',
    sc2Origin: 'WoL · Breakout / Ghost',
    summary: 'No-HQ stealth sabotage: Snipe detectors, hijack Walkers & nuke 3 Reactors.',
    biome: 'gilded_foundry',
    kitId: 'kommando',
    winCondition: 'destroy_reactors',
  },
  {
    index: 3,
    missionNum: 4,
    shortTag: 'M04',
    title: 'Da Great Scrap-Train Heist',
    sc2Origin: 'WoL · Great Train Robbery',
    summary: 'Intercept 4 Armored Scrap-Trains across 2 tracks (max 1 escape)!',
    biome: 'gilded_foundry',
    kitId: 'mekboss',
    winCondition: 'derail_trains',
  },
  {
    index: 4,
    missionNum: 5,
    shortTag: 'M05',
    title: 'Hold da Scrap-Fort',
    sc2Origin: 'WoL · Zero Hour',
    summary: 'Fortify 2 chokes vs. siege waves, then counter-push 2 Staging Bases.',
    biome: 'volcanic_scrap',
    kitId: 'raider',
    winCondition: 'destroy_staging_bases',
  },
  {
    index: 5,
    missionNum: 6,
    shortTag: 'M06',
    title: 'Night of da Void-Squigs',
    sc2Origin: 'WoL · Outbreak',
    summary: '45s Day / 35s Night! Burn 12 Infested Huts by Day; hold chokes by Night!',
    biome: 'void_crater',
    kitId: 'raider',
    winCondition: 'burn_huts',
  },
  {
    index: 6,
    missionNum: 7,
    shortTag: 'M07',
    title: 'Foundry Blitz',
    sc2Origin: 'LotV · The Host',
    summary: 'Full T1→T3 base-vs-base war against an escalating AI Commander.',
    biome: 'gilded_foundry',
    kitId: 'mekboss',
    winCondition: 'destroy_citadel',
  },
  {
    index: 7,
    missionNum: 8,
    shortTag: 'M08',
    title: 'Cryo-Foundry Raid',
    sc2Origin: 'HotS · Harvest of Screams',
    summary: 'Periodic 18s Flash-Freezes lock all foes solid — blitz 3 Coolant Spires!',
    biome: 'gilded_foundry',
    kitId: 'primal',
    winCondition: 'destroy_spires',
  },
  {
    index: 8,
    missionNum: 9,
    shortTag: 'M09',
    title: 'Krump da Void-Beast!',
    sc2Origin: 'HotS · Supreme',
    summary: 'Hold Crater Nodes, burn Brood Nests & slay the Void-Maw Leviathan.',
    biome: 'void_crater',
    kitId: 'primal',
    winCondition: 'kill_void_maw',
  },
  {
    index: 9,
    missionNum: 10,
    shortTag: 'M10',
    title: "Rak'Waaagh! Pit of Krump",
    sc2Origin: "LotV · Rak'Shir",
    summary: "Crowd Da War-God's Avatar to shove the Rival Boss into the SE Pit!",
    biome: 'volcanic_scrap',
    kitId: 'highlord',
    winCondition: 'push_duel',
  },
];

export function getMissionCatalogEntry(index: CrusadeMissionIndex): CrusadeMissionCatalogEntry {
  const found =
    CRUSADE_MISSION_CATALOG.find((m) => m.index === index) ?? CRUSADE_MISSION_CATALOG[0];
  if (!found) throw new Error('CRUSADE_MISSION_CATALOG must not be empty');
  return found;
}

export function makePad(
  id: number,
  ownerSiteId: number,
  pos: Vec2,
  team: 'player' | 'enemy' | 'neutral',
  kind: BasePadKind = 'empty',
): CrusadeBasePad {
  const spec = kind === 'empty' ? null : getBasePadSpec(kind);
  return {
    id,
    ownerSiteId,
    pos: { x: pos.x, y: pos.y },
    kind,
    team,
    hp: spec ? spec.maxHp : 0,
    maxHp: spec ? spec.maxHp : 0,
    buildProgress: spec ? 1 : 0,
    buildTime: spec ? spec.buildTime : 4,
    attackCooldown: 0,
  };
}

export function makeScrapNode(
  id: number,
  name: string,
  pos: Vec2,
  owner: 'neutral' | 'player' | 'enemy',
  incomePerSec = 5,
): CrusadeScrapNode {
  return {
    id,
    name,
    pos: { x: pos.x, y: pos.y },
    radius: 3.2,
    incomePerSec,
    owner,
    captureProgress: owner === 'player' ? 1 : owner === 'enemy' ? -1 : 0,
    captureTeam: null,
  };
}

export function buildCrusadeMission(
  missionIndex: CrusadeMissionIndex,
  tier: number,
  seed: number,
  idRef: { nextId: number },
): CrusadeMissionBlueprint {
  if (
    missionIndex === 1 ||
    missionIndex === 3 ||
    missionIndex === 5 ||
    missionIndex === 7 ||
    missionIndex === 9
  ) {
    return buildSc2PortMission(missionIndex, tier, idRef);
  }
  const rng = createRng(seed + missionIndex * 7919);
  const next = (): number => idRef.nextId++;

  // =========================================================================
  // MISSION 1 (0): SCRAPYARD BREAKOUT — Expansion & Economy (Volcanic Scrap)
  // =========================================================================
  if (missionIndex === 0) {
    const map = createMap(42, 54);
    fillRect(map, 0, 0, 42, 2, 'cliff');
    fillRect(map, 0, 52, 42, 2, 'cliff');
    fillRect(map, 0, 0, 2, 54, 'cliff');
    fillRect(map, 40, 0, 2, 54, 'cliff');
    // Main vertical highway + flanking loops
    fillRect(map, 19, 6, 4, 43, 'road');
    fillRect(map, 7, 16, 28, 3, 'road');
    fillRect(map, 7, 33, 28, 3, 'road');
    // Volcanic lava fissures framing the chokes
    fillRect(map, 2, 38, 13, 3, 'chasm');
    fillRect(map, 27, 38, 13, 3, 'chasm');
    fillRect(map, 2, 22, 11, 3, 'chasm');
    fillRect(map, 29, 22, 11, 3, 'chasm');

    const campPos: Vec2 = { x: 21, y: 47 };
    const heroSpawn: Vec2 = { x: 21, y: 43 };

    const outposts: CrusadeOutpost[] = [
      {
        id: 1,
        name: 'SCRAP JUNCTION',
        pos: { x: 21, y: 31 },
        dropPos: { x: 21, y: 34 },
        radius: 4.5,
        captured: false,
        healPulseTimer: 0,
      },
      {
        id: 2,
        name: 'IRON OVERLOOK',
        pos: { x: 21, y: 17 },
        dropPos: { x: 21, y: 20 },
        radius: 4.8,
        captured: false,
        healPulseTimer: 0,
      },
    ];

    const basePads: CrusadeBasePad[] = [
      // War-Camp HQ pads (starts with 1 Boyz Hut + 2 open pads)
      makePad(next(), 0, { x: 15, y: 47 }, 'player', 'boyz_hut'),
      makePad(next(), 0, { x: 27, y: 47 }, 'player', 'empty'),
      makePad(next(), 0, { x: 21, y: 50 }, 'player', 'empty'),
      // Outpost 1 pads (unlock on capture)
      makePad(next(), 1, { x: 16, y: 31 }, 'neutral', 'empty'),
      makePad(next(), 1, { x: 26, y: 31 }, 'neutral', 'empty'),
      // Outpost 2 pads
      makePad(next(), 2, { x: 16, y: 17 }, 'neutral', 'empty'),
      makePad(next(), 2, { x: 26, y: 17 }, 'neutral', 'empty'),
    ];

    const scrapNodes: CrusadeScrapNode[] = [
      makeScrapNode(next(), 'CAMP SCRAP HEAP', { x: 12, y: 45 }, 'player', 5),
      makeScrapNode(next(), 'WEST SLAG NODE', { x: 8, y: 34 }, 'neutral', 6),
      makeScrapNode(next(), 'EAST SLAG NODE', { x: 34, y: 34 }, 'neutral', 6),
      makeScrapNode(next(), 'CITADEL FOUNDRY NODE', { x: 33, y: 17 }, 'enemy', 6),
    ];

    const cages: CrusadeCage[] = [
      {
        id: next(),
        pos: { x: 9, y: 28 },
        hp: 150,
        maxHp: 150,
        freed: false,
        grantKind: 'choppa',
        grantCount: 2,
        label: 'BOYZ CAGE (+2 CHOPPAS)',
      },
      {
        id: next(),
        pos: { x: 33, y: 14 },
        hp: 190,
        maxHp: 190,
        freed: false,
        grantKind: 'buggy',
        grantCount: 1,
        label: 'LOOT GARAGE (+1 BUGGY)',
      },
    ];

    const scrapDrops: CrusadeScrapDrop[] = [
      { id: next(), pos: { x: 16, y: 41 }, amount: 25, age: 0 },
      { id: next(), pos: { x: 27, y: 36 }, amount: 30, age: 0 },
      { id: next(), pos: { x: 13, y: 26 }, amount: 35, age: 0 },
      { id: next(), pos: { x: 29, y: 20 }, amount: 40, age: 0 },
    ];

    const units: CrusadeUnit[] = [
      // Outpost 1 garrison
      makeEnemyUnit(next(), 'bunker', { x: 21, y: 32 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 18, y: 33 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 24, y: 33 }, tier),
      makeEnemyUnit(next(), 'sensor_turret', { x: 15, y: 34 }, tier),
      // Mid patrol
      makeEnemyUnit(next(), 'recon_drone', { x: 12, y: 27 }, tier, { x: 30, y: 27 }),
      makeEnemyUnit(next(), 'tin_trooper', { x: 10, y: 30 }, tier),
      makeEnemyUnit(next(), 'shield_warden', { x: 21, y: 25 }, tier),
      // Outpost 2 garrison
      makeEnemyUnit(next(), 'outpost_hq', { x: 21, y: 17 }, tier),
      makeEnemyUnit(next(), 'bunker', { x: 17, y: 19 }, tier),
      makeEnemyUnit(next(), 'shield_warden', { x: 24, y: 19 }, tier),
      makeEnemyUnit(next(), 'sensor_turret', { x: 27, y: 18 }, tier),
      makeEnemyUnit(next(), 'siege_walker', { x: 21, y: 14 }, tier),
      // Directorate Citadel HQ
      makeEnemyUnit(next(), 'fortress_hq', { x: 21, y: 7 }, tier),
      makeEnemyUnit(next(), 'bunker', { x: 16, y: 9 }, tier),
      makeEnemyUnit(next(), 'bunker', { x: 26, y: 9 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 18, y: 11 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 24, y: 11 }, tier),
    ];

    return {
      index: 0,
      id: 'crusade_m1_scrapyard',
      title: 'M01: SCRAPYARD BREAKOUT',
      subtitle: 'Capture Scrap Nodes, build Base Pads & smash the Citadel!',
      biome: 'volcanic_scrap',
      hasHq: true,
      aiEnabled: true,
      map,
      campPos,
      heroSpawn,
      objectiveSummary: 'Capture Scrap Nodes & Outposts, then destroy the Directorate Citadel HQ',
      enemyWaveOrigin: { x: 21, y: 10 },
      units,
      outposts,
      basePads,
      scrapNodes,
      cages,
      scrapDrops,
    };
  }

  // =========================================================================
  // MISSION 2 (1): TIN-CAN HIJACK — Stealth, Sabotage & Vehicle Looting (NO HQ!)
  // =========================================================================
  if (missionIndex === 2) {
    const map = createMap(44, 52);
    fillRect(map, 0, 0, 44, 2, 'wall');
    fillRect(map, 0, 50, 44, 2, 'wall');
    fillRect(map, 0, 0, 2, 52, 'wall');
    fillRect(map, 42, 0, 2, 52, 'wall');
    // Foundry corridors (west, center, east flanking routes)
    fillRect(map, 14, 10, 2, 28, 'wall');
    fillRect(map, 28, 10, 2, 28, 'wall');
    fillRect(map, 14, 22, 2, 5, 'road');
    fillRect(map, 28, 22, 2, 5, 'road');
    fillRect(map, 14, 34, 2, 4, 'road');
    fillRect(map, 28, 34, 2, 4, 'road');
    fillRect(map, 20, 6, 4, 42, 'road');
    fillRect(map, 6, 8, 3, 38, 'road');
    fillRect(map, 35, 8, 3, 38, 'road');

    const campPos: Vec2 = { x: 22, y: 46 };
    const heroSpawn: Vec2 = { x: 22, y: 43 };

    const outposts: CrusadeOutpost[] = [
      {
        id: 1,
        name: 'MOTOR POOL BAY',
        pos: { x: 22, y: 26 },
        dropPos: { x: 22, y: 29 },
        radius: 4.5,
        captured: false,
        healPulseTimer: 0,
      },
    ];

    const basePads: CrusadeBasePad[] = [
      makePad(next(), 1, { x: 18, y: 26 }, 'neutral', 'empty'),
      makePad(next(), 1, { x: 26, y: 26 }, 'neutral', 'empty'),
    ];

    const scrapNodes: CrusadeScrapNode[] = [
      makeScrapNode(next(), 'WEST RELAY CACHE', { x: 8, y: 31 }, 'neutral', 5),
      makeScrapNode(next(), 'EAST RELAY CACHE', { x: 36, y: 31 }, 'neutral', 5),
    ];

    const cages: CrusadeCage[] = [
      {
        id: next(),
        pos: { x: 8, y: 36 },
        hp: 150,
        maxHp: 150,
        freed: false,
        grantKind: 'shoota',
        grantCount: 2,
        label: 'DETENTION PEN (+2 SHOOTAS)',
      },
      {
        id: next(),
        pos: { x: 36, y: 25 },
        hp: 180,
        maxHp: 180,
        freed: false,
        grantKind: 'burna',
        grantCount: 2,
        label: 'PYRO CELL (+2 BURNAS)',
      },
      {
        id: next(),
        pos: { x: 22, y: 33 },
        hp: 190,
        maxHp: 190,
        freed: false,
        grantKind: 'buggy',
        grantCount: 1,
        label: 'IMPOUND BAY (+1 BUGGY)',
      },
    ];

    const scrapDrops: CrusadeScrapDrop[] = [
      { id: next(), pos: { x: 9, y: 40 }, amount: 30, age: 0 },
      { id: next(), pos: { x: 35, y: 40 }, amount: 30, age: 0 },
      { id: next(), pos: { x: 22, y: 18 }, amount: 45, age: 0 },
    ];

    const units: CrusadeUnit[] = [
      makeEnemyUnit(next(), 'sensor_turret', { x: 22, y: 36 }, tier),
      makeEnemyUnit(next(), 'recon_drone', { x: 18, y: 32 }, tier, { x: 26, y: 32 }),
      makeEnemyUnit(next(), 'tin_trooper', { x: 20, y: 35 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 24, y: 35 }, tier),
      makeEnemyUnit(next(), 'siege_walker', { x: 22, y: 27 }, tier),
      makeEnemyUnit(next(), 'shield_warden', { x: 19, y: 26 }, tier),
      makeEnemyUnit(next(), 'sensor_turret', { x: 25, y: 25 }, tier),
      // West Reactor Core
      makeEnemyUnit(next(), 'reactor_core', { x: 8, y: 12 }, tier),
      makeEnemyUnit(next(), 'sensor_turret', { x: 9, y: 18 }, tier),
      makeEnemyUnit(next(), 'siege_walker', { x: 8, y: 16 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 6, y: 14 }, tier),
      // Center Reactor Core
      makeEnemyUnit(next(), 'reactor_core', { x: 22, y: 8 }, tier),
      makeEnemyUnit(next(), 'bunker', { x: 22, y: 13 }, tier),
      makeEnemyUnit(next(), 'recon_drone', { x: 18, y: 15 }, tier, { x: 26, y: 15 }),
      makeEnemyUnit(next(), 'shield_warden', { x: 20, y: 11 }, tier),
      // East Reactor Core
      makeEnemyUnit(next(), 'reactor_core', { x: 36, y: 12 }, tier),
      makeEnemyUnit(next(), 'sensor_turret', { x: 35, y: 18 }, tier),
      makeEnemyUnit(next(), 'siege_walker', { x: 36, y: 16 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 38, y: 14 }, tier),
    ];

    return {
      index: 2,
      id: 'crusade_m2_hijack',
      title: 'M03: TIN-CAN HIJACK',
      subtitle: 'Forward raid (NO HQ!) — dodge detectors, loot Walkers & blow 3 Reactors!',
      biome: 'gilded_foundry',
      hasHq: false,
      aiEnabled: false,
      map,
      campPos,
      heroSpawn,
      objectiveSummary: 'No HQ (keep Hero alive!) — Destroy all 3 Gilded Reactor Cores',
      enemyWaveOrigin: { x: 22, y: 10 },
      units,
      outposts,
      basePads,
      scrapNodes,
      cages,
      scrapDrops,
    };
  }

  // =========================================================================
  // MISSION 3 (2): HOLD DA SCRAP-FORT — Defense & Counter-Push (Volcanic Scrap)
  // =========================================================================
  if (missionIndex === 4) {
    const map = createMap(46, 48);
    fillRect(map, 0, 0, 46, 2, 'cliff');
    fillRect(map, 0, 46, 46, 2, 'cliff');
    fillRect(map, 0, 0, 2, 48, 'cliff');
    fillRect(map, 44, 0, 2, 48, 'cliff');

    // Dual western & eastern assault lanes funneling toward the south-central Scrap-Fort!
    fillRect(map, 17, 15, 12, 12, 'chasm'); // Central magma pit splits map into 2 flanks
    fillRect(map, 8, 6, 4, 36, 'road');
    fillRect(map, 34, 6, 4, 36, 'road');
    fillRect(map, 8, 36, 30, 4, 'road');
    fillRect(map, 8, 10, 30, 3, 'road');

    const campPos: Vec2 = { x: 23, y: 40 };
    const heroSpawn: Vec2 = { x: 23, y: 36 };

    const outposts: CrusadeOutpost[] = [
      {
        id: 1,
        name: 'WEST CHOKE BASTION',
        pos: { x: 10, y: 26 },
        dropPos: { x: 10, y: 29 },
        radius: 4.5,
        captured: false,
        healPulseTimer: 0,
      },
      {
        id: 2,
        name: 'EAST CHOKE BASTION',
        pos: { x: 36, y: 26 },
        dropPos: { x: 36, y: 29 },
        radius: 4.5,
        captured: false,
        healPulseTimer: 0,
      },
    ];

    const basePads: CrusadeBasePad[] = [
      // Scrap-Fort defensive pads (starts with Boyz Hut + 1 Turret + 2 open pads)
      makePad(next(), 0, { x: 17, y: 41 }, 'player', 'boyz_hut'),
      makePad(next(), 0, { x: 29, y: 41 }, 'player', 'empty'),
      makePad(next(), 0, { x: 15, y: 35 }, 'player', 'scrap_turret'),
      makePad(next(), 0, { x: 31, y: 35 }, 'player', 'empty'),
      // Forward choke pads
      makePad(next(), 1, { x: 10, y: 24 }, 'neutral', 'empty'),
      makePad(next(), 2, { x: 36, y: 24 }, 'neutral', 'empty'),
    ];

    const scrapNodes: CrusadeScrapNode[] = [
      makeScrapNode(next(), 'FORT SOUTH SALVAGE', { x: 23, y: 44 }, 'player', 5),
      makeScrapNode(next(), 'WEST PASS NODE', { x: 9, y: 28 }, 'player', 6),
      makeScrapNode(next(), 'EAST PASS NODE', { x: 37, y: 28 }, 'neutral', 6),
      makeScrapNode(next(), 'NORTH BRIDGE MEGA-NODE', { x: 23, y: 11 }, 'enemy', 8),
    ];

    const cages: CrusadeCage[] = [
      {
        id: next(),
        pos: { x: 6, y: 19 },
        hp: 170,
        maxHp: 170,
        freed: false,
        grantKind: 'burna',
        grantCount: 2,
        label: 'PYRO CRATE (+2 BURNAS)',
      },
      {
        id: next(),
        pos: { x: 40, y: 19 },
        hp: 190,
        maxHp: 190,
        freed: false,
        grantKind: 'buggy',
        grantCount: 1,
        label: 'WAR-RIG GARAGE (+1 BUGGY)',
      },
    ];

    const scrapDrops: CrusadeScrapDrop[] = [
      { id: next(), pos: { x: 12, y: 34 }, amount: 30, age: 0 },
      { id: next(), pos: { x: 34, y: 34 }, amount: 30, age: 0 },
    ];

    const units: CrusadeUnit[] = [
      // West Staging Base & guards
      makeEnemyUnit(next(), 'staging_base', { x: 10, y: 8 }, tier),
      makeEnemyUnit(next(), 'bunker', { x: 10, y: 14 }, tier),
      makeEnemyUnit(next(), 'shield_warden', { x: 9, y: 18 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 11, y: 18 }, tier),
      makeEnemyUnit(next(), 'siege_walker', { x: 12, y: 11 }, tier),
      // East Staging Base & guards
      makeEnemyUnit(next(), 'staging_base', { x: 36, y: 8 }, tier),
      makeEnemyUnit(next(), 'bunker', { x: 36, y: 14 }, tier),
      makeEnemyUnit(next(), 'shield_warden', { x: 35, y: 18 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 37, y: 18 }, tier),
      makeEnemyUnit(next(), 'siege_walker', { x: 34, y: 11 }, tier),
      // Bridge scouts
      makeEnemyUnit(next(), 'recon_drone', { x: 16, y: 11 }, tier, { x: 30, y: 11 }),
      makeEnemyUnit(next(), 'sensor_turret', { x: 23, y: 9 }, tier),
    ];

    return {
      index: 4,
      id: 'crusade_m3_scrapfort',
      title: 'M05: HOLD DA SCRAP-FORT',
      subtitle: 'Fortify both flanks, break the siege & crush both Staging Bases!',
      biome: 'volcanic_scrap',
      hasHq: true,
      aiEnabled: true,
      map,
      campPos,
      heroSpawn,
      objectiveSummary:
        'Defend your War-Camp & destroy both northern Directorate Artillery Staging Bases',
      enemyWaveOrigin: { x: 23, y: 10 },
      units,
      outposts,
      basePads,
      scrapNodes,
      cages,
      scrapDrops,
    };
  }

  // =========================================================================
  // MISSION 4 (3): FOUNDRY BLITZ — Full T1->T3 Base-vs-Base Siege (Foundry)
  // =========================================================================
  if (missionIndex === 6) {
    const map = createMap(48, 58);
    fillRect(map, 0, 0, 48, 2, 'wall');
    fillRect(map, 0, 56, 48, 2, 'wall');
    fillRect(map, 0, 0, 2, 58, 'wall');
    fillRect(map, 46, 0, 2, 58, 'wall');

    // Symmetrical 3-lane industrial foundry arena with central Mega-Node plaza
    fillRect(map, 22, 6, 4, 46, 'road');
    fillRect(map, 8, 12, 3, 34, 'road');
    fillRect(map, 37, 12, 3, 34, 'road');
    fillRect(map, 8, 28, 32, 3, 'road');
    fillRect(map, 14, 19, 5, 4, 'chasm');
    fillRect(map, 29, 19, 5, 4, 'chasm');
    fillRect(map, 14, 36, 5, 4, 'chasm');
    fillRect(map, 29, 36, 5, 4, 'chasm');

    const campPos: Vec2 = { x: 24, y: 50 };
    const heroSpawn: Vec2 = { x: 24, y: 45 };

    const outposts: CrusadeOutpost[] = [
      {
        id: 1,
        name: 'WEST SMELTER PAD',
        pos: { x: 10, y: 29 },
        dropPos: { x: 10, y: 32 },
        radius: 4.6,
        captured: false,
        healPulseTimer: 0,
      },
      {
        id: 2,
        name: 'EAST SMELTER PAD',
        pos: { x: 38, y: 29 },
        dropPos: { x: 38, y: 32 },
        radius: 4.6,
        captured: false,
        healPulseTimer: 0,
      },
    ];

    const basePads: CrusadeBasePad[] = [
      // War-Camp HQ: 4 pads (starts with Boyz Hut + Waaagh Totem + 2 open for Mek-Shop/Turret!)
      makePad(next(), 0, { x: 18, y: 50 }, 'player', 'boyz_hut'),
      makePad(next(), 0, { x: 30, y: 50 }, 'player', 'waaagh_totem'),
      makePad(next(), 0, { x: 19, y: 53 }, 'player', 'empty'),
      makePad(next(), 0, { x: 29, y: 53 }, 'player', 'empty'),
      // Mid-map Outposts
      makePad(next(), 1, { x: 6, y: 29 }, 'neutral', 'empty'),
      makePad(next(), 1, { x: 13, y: 29 }, 'neutral', 'empty'),
      makePad(next(), 2, { x: 35, y: 29 }, 'neutral', 'empty'),
      makePad(next(), 2, { x: 42, y: 29 }, 'neutral', 'empty'),
    ];

    const scrapNodes: CrusadeScrapNode[] = [
      makeScrapNode(next(), 'SOUTH FOUNDRY NODE', { x: 14, y: 47 }, 'player', 5),
      makeScrapNode(next(), 'WEST CONVEYOR NODE', { x: 9, y: 38 }, 'neutral', 6),
      makeScrapNode(next(), 'CENTRAL MEGA-FOUNDRY', { x: 24, y: 29 }, 'neutral', 9),
      makeScrapNode(next(), 'EAST CONVEYOR NODE', { x: 39, y: 38 }, 'neutral', 6),
      makeScrapNode(next(), 'GRAND FOUNDRY NODE', { x: 34, y: 11 }, 'enemy', 7),
    ];

    const cages: CrusadeCage[] = [
      {
        id: next(),
        pos: { x: 9, y: 20 },
        hp: 200,
        maxHp: 200,
        freed: false,
        grantKind: 'meganob',
        grantCount: 1,
        label: 'HEAVY VAULT (+1 MEGA-NOB)',
      },
    ];

    const scrapDrops: CrusadeScrapDrop[] = [
      { id: next(), pos: { x: 24, y: 41 }, amount: 35, age: 0 },
      { id: next(), pos: { x: 24, y: 23 }, amount: 45, age: 0 },
    ];

    const units: CrusadeUnit[] = [
      // Mid-map guards
      makeEnemyUnit(next(), 'outpost_hq', { x: 10, y: 29 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 12, y: 31 }, tier),
      makeEnemyUnit(next(), 'outpost_hq', { x: 38, y: 29 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 36, y: 31 }, tier),
      makeEnemyUnit(next(), 'shield_warden', { x: 22, y: 28 }, tier),
      makeEnemyUnit(next(), 'shield_warden', { x: 26, y: 28 }, tier),
      makeEnemyUnit(next(), 'recon_drone', { x: 14, y: 25 }, tier, { x: 34, y: 25 }),
      // Northern Fortress Line
      makeEnemyUnit(next(), 'bunker', { x: 18, y: 15 }, tier),
      makeEnemyUnit(next(), 'bunker', { x: 30, y: 15 }, tier),
      makeEnemyUnit(next(), 'sensor_turret', { x: 24, y: 17 }, tier),
      makeEnemyUnit(next(), 'siege_walker', { x: 20, y: 12 }, tier),
      makeEnemyUnit(next(), 'siege_walker', { x: 28, y: 12 }, tier),
      makeEnemyUnit(next(), 'fortress_hq', { x: 24, y: 7 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 22, y: 10 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 26, y: 10 }, tier),
    ];

    return {
      index: 6,
      id: 'crusade_m4_foundry',
      title: 'M07: FOUNDRY BLITZ',
      subtitle: 'Full T1→T3 base-vs-base war — tech to Mega-Nobz & Battle-Wagons!',
      biome: 'gilded_foundry',
      hasHq: true,
      aiEnabled: true,
      map,
      campPos,
      heroSpawn,
      objectiveSummary:
        'Contest the Central Mega-Foundry, tech to T3 & smash the Grand Foundry Citadel',
      enemyWaveOrigin: { x: 24, y: 10 },
      units,
      outposts,
      basePads,
      scrapNodes,
      cages,
      scrapDrops,
    };
  }

  // =========================================================================
  // MISSION 5 (4): KRUMP DA VOID-BEAST! — Territory Survival & Boss (Void Crater)
  // =========================================================================
  const map = createMap(46, 52);
  fillRect(map, 0, 0, 46, 2, 'cliff');
  fillRect(map, 0, 50, 46, 2, 'cliff');
  fillRect(map, 0, 0, 2, 52, 'cliff');
  fillRect(map, 44, 0, 2, 52, 'cliff');
  // Caldera road leading north into Void-Maw's bioluminescent crater
  fillRect(map, 21, 14, 4, 34, 'road');
  fillRect(map, 9, 26, 28, 3, 'road');
  fillRect(map, 2, 31, 9, 4, 'chasm');
  fillRect(map, 35, 31, 9, 4, 'chasm');
  // Natural crater pillars for boss dodge cover
  fillRect(map, 13, 15, 2, 2, 'cliff');
  fillRect(map, 31, 15, 2, 2, 'cliff');

  const campPos: Vec2 = { x: 23, y: 45 };
  const heroSpawn: Vec2 = { x: 23, y: 40 };

  const outposts: CrusadeOutpost[] = [
    {
      id: 1,
      name: 'CRATER RIM DROP-TOTEM',
      pos: { x: 23, y: 30 },
      dropPos: { x: 23, y: 33 },
      radius: 4.8,
      captured: false,
      healPulseTimer: 0,
    },
  ];

  const basePads: CrusadeBasePad[] = [
    makePad(next(), 0, { x: 17, y: 45 }, 'player', 'boyz_hut'),
    makePad(next(), 0, { x: 29, y: 45 }, 'player', 'waaagh_totem'),
    makePad(next(), 0, { x: 23, y: 48 }, 'player', 'empty'),
    makePad(next(), 1, { x: 18, y: 30 }, 'neutral', 'empty'),
    makePad(next(), 1, { x: 28, y: 30 }, 'neutral', 'empty'),
  ];

  const scrapNodes: CrusadeScrapNode[] = [
    makeScrapNode(next(), 'CALDERA DROP NODE', { x: 13, y: 43 }, 'player', 6),
    makeScrapNode(next(), 'WEST ICHOR NODE', { x: 10, y: 27 }, 'neutral', 7),
    makeScrapNode(next(), 'EAST ICHOR NODE', { x: 36, y: 27 }, 'neutral', 7),
  ];

  const cages: CrusadeCage[] = [
    {
      id: next(),
      pos: { x: 13, y: 34 },
      hp: 150,
      maxHp: 150,
      freed: false,
      grantKind: 'burna',
      grantCount: 2,
      label: 'CRASHED POD (+2 BURNAS)',
    },
    {
      id: next(),
      pos: { x: 33, y: 34 },
      hp: 160,
      maxHp: 160,
      freed: false,
      grantKind: 'buggy',
      grantCount: 1,
      label: 'SALVAGE POD (+1 BUGGY)',
    },
  ];

  const scrapDrops: CrusadeScrapDrop[] = [
    { id: next(), pos: { x: 23, y: 36 }, amount: 40, age: 0 },
    { id: next(), pos: { x: 15, y: 24 }, amount: 35, age: 0 },
    { id: next(), pos: { x: 31, y: 24 }, amount: 35, age: 0 },
  ];

  const bossX = 23 + (rng.next() - 0.5) * 2;
  const units: CrusadeUnit[] = [
    // Directorate containment escort guarding Crater Rim
    makeEnemyUnit(next(), 'bunker', { x: 23, y: 31 }, tier),
    makeEnemyUnit(next(), 'tin_trooper', { x: 20, y: 32 }, tier),
    makeEnemyUnit(next(), 'tin_trooper', { x: 26, y: 32 }, tier),
    makeEnemyUnit(next(), 'sensor_turret', { x: 23, y: 27 }, tier),
    makeEnemyUnit(next(), 'siege_walker', { x: 16, y: 27 }, tier),
    // Two Void Brood Nests flanking the caldera
    makeEnemyUnit(next(), 'void_nest', { x: 10, y: 21 }, tier),
    makeEnemyUnit(next(), 'void_nest', { x: 36, y: 21 }, tier),
    makeEnemyUnit(next(), 'void_brood', { x: 12, y: 23 }, tier),
    makeEnemyUnit(next(), 'void_brood', { x: 34, y: 23 }, tier),
    makeEnemyUnit(next(), 'void_brood', { x: 19, y: 17 }, tier),
    makeEnemyUnit(next(), 'void_brood', { x: 27, y: 17 }, tier),
    // APEX BOSS: THE VOID-MAW LEVIATHAN!
    makeEnemyUnit(next(), 'void_maw', { x: bossX, y: 11 }, tier),
  ];

  return {
    index: 8,
    id: 'crusade_m5_voidmaw',
    title: 'M09: KRUMP DA VOID-BEAST!',
    subtitle: 'Hold Crater Scrap Nodes, burn the Brood Nests & slay the Void-Maw!',
    biome: 'void_crater',
    hasHq: true,
    aiEnabled: false,
    map,
    campPos,
    heroSpawn,
    objectiveSummary: 'Hold Scrap Nodes, crush the Void Nests & slay the Void-Maw Leviathan!',
    enemyWaveOrigin: { x: 23, y: 12 },
    units,
    outposts,
    basePads,
    scrapNodes,
    cages,
    scrapDrops,
  };
}
