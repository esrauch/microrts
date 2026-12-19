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
  BlessingId,
  CrusadeActChoice,
  CrusadeActIndex,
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
  HqTierSpec,
  MekUpgradeId,
  MekUpgradeSpec,
  ReincarnationQuirkSpec,
  TrainableUnitKind,
  WarbandReinforceSpec,
  WarGodBlessingSpec,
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
// 1. Three Reincarnation Hero Classes
// =============================================================================

export const HERO_CLASSES: readonly HeroClassSpec[] = [
  {
    id: 'megaboss',
    name: 'Mega-Boss',
    title: 'Loud Scrap Juggernaut',
    playstyle: 'Frontline brawler & Warband hype machine',
    portrait: './art/crusade/portrait_megaboss.png',
    maxHp: 350,
    speed: 4.5,
    range: 1.85,
    damage: 34,
    attackCooldown: 0.72,
    permaCloak: false,
    unlockCost: 0,
    abilities: [
      {
        slot: 0,
        key: 'Q',
        name: 'BIG CHOPPA',
        shortDesc: 'Heavy cleave arc + armor crunch around Hero',
        targeting: 'instant',
        cooldown: 5.5,
        range: 3.1,
        radius: 3.1,
        iconKey: 'icon_leap_strike',
      },
      {
        slot: 1,
        key: 'W',
        name: 'WAAAGH! HORN',
        shortDesc: 'Hero + nearby army +45% speed/DPS & shield (6s)',
        targeting: 'instant',
        cooldown: 14,
        range: 12,
        radius: 12,
        iconKey: 'icon_squad_order',
      },
      {
        slot: 2,
        key: 'E',
        name: 'HEADBUTT',
        shortDesc: 'AoE stun (3.5s) + knockback on nearby foes',
        targeting: 'instant',
        cooldown: 10,
        range: 3.2,
        radius: 3.2,
        iconKey: 'icon_mind_blast',
      },
      {
        slot: 3,
        key: 'R',
        name: 'JUMP SLAM',
        shortDesc: 'Rocket-leap to target point & crush landing',
        targeting: 'point',
        cooldown: 9,
        range: 10,
        radius: 2.8,
        iconKey: 'icon_psi_shift',
      },
      {
        slot: 4,
        key: 'F',
        name: 'ROK-DROP',
        shortDesc: 'War-God hurls a flaming meteor at painted zone',
        targeting: 'point',
        cooldown: 28,
        range: 16,
        radius: 4.4,
        iconKey: 'icon_nuke',
      },
    ],
  },
  {
    id: 'kommando',
    name: 'Purple Kommando',
    title: 'Badly-Painted Stealth Boss',
    playstyle: 'Perma-cloak scout, detector sniper & tank looter',
    portrait: './art/crusade/portrait_kommando.png',
    maxHp: 240,
    speed: 5.1,
    range: 7.2,
    damage: 26,
    attackCooldown: 0.78,
    permaCloak: true,
    unlockCost: 0,
    abilities: [
      {
        slot: 0,
        key: 'Q',
        name: 'SNEAKY SNIPE',
        shortDesc: 'Huge long-range shot to delete Turrets & Elites',
        targeting: 'point',
        cooldown: 6,
        range: 11.5,
        radius: 1.5,
        iconKey: 'icon_snipe',
      },
      {
        slot: 1,
        key: 'W',
        name: 'LOOT RIDE',
        shortDesc: 'Hijack 1 enemy Walker/Trooper to fight for you!',
        targeting: 'point',
        cooldown: 16,
        range: 9.5,
        radius: 2.4,
        iconKey: 'icon_domination',
      },
      {
        slot: 2,
        key: 'E',
        name: 'SMOKE-SQUIG',
        shortDesc: 'Blinds detectors/turrets & stuns foes (4.5s)',
        targeting: 'point',
        cooldown: 11,
        range: 9.5,
        radius: 3.6,
        iconKey: 'icon_mind_blast',
      },
      {
        slot: 3,
        key: 'R',
        name: 'PURPLE ROLL',
        shortDesc: 'Instant phase-tumble across cliffs & boss AoEs',
        targeting: 'point',
        cooldown: 7,
        range: 8.5,
        radius: 1.2,
        iconKey: 'icon_psi_shift',
      },
      {
        slot: 4,
        key: 'F',
        name: 'DAKKA BOMB',
        shortDesc: 'Painted orbital heavy artillery barrage',
        targeting: 'point',
        cooldown: 28,
        range: 16,
        radius: 4.5,
        iconKey: 'icon_nuke',
      },
    ],
  },
  {
    id: 'scrapmek',
    name: 'Scrap-Mek',
    title: 'Duct-Tape Tesla Inventor',
    playstyle: 'Chain-lightning, turrets, pad & vehicle field repair',
    portrait: './art/crusade/portrait_scrapmek.png',
    maxHp: 270,
    speed: 4.7,
    range: 6.4,
    damage: 24,
    attackCooldown: 0.74,
    permaCloak: false,
    unlockCost: 150,
    abilities: [
      {
        slot: 0,
        key: 'Q',
        name: 'ZAP-BLASTA',
        shortDesc: 'Chain-lightning arc hitting up to 4 foes',
        targeting: 'point',
        cooldown: 6,
        range: 9.5,
        radius: 3.4,
        iconKey: 'icon_mind_blast',
      },
      {
        slot: 1,
        key: 'W',
        name: 'GROT TURRET',
        shortDesc: 'Slams down an auto-firing Scrap Turret (max 2)',
        targeting: 'point',
        cooldown: 13,
        range: 7,
        radius: 1.2,
        iconKey: 'icon_roach',
      },
      {
        slot: 2,
        key: 'E',
        name: 'DUCT-TAPE FIX',
        shortDesc: 'Heals Hero, army, vehicles & nearby Base Pads',
        targeting: 'instant',
        cooldown: 13,
        range: 10,
        radius: 10,
        iconKey: 'icon_mend',
      },
      {
        slot: 3,
        key: 'R',
        name: 'TELLY-HOP',
        shortDesc: 'Blink to point & leave an exploding Squig-Mine!',
        targeting: 'point',
        cooldown: 8.5,
        range: 9,
        radius: 2.5,
        iconKey: 'icon_banelings',
      },
      {
        slot: 4,
        key: 'F',
        name: 'JUNK-HEAP',
        shortDesc: 'Drops explosive orbital scrap + +55 Scrap bonus!',
        targeting: 'point',
        cooldown: 28,
        range: 16,
        radius: 4.6,
        iconKey: 'icon_nuke',
      },
    ],
  },
];

export function getHeroClassSpec(id: HeroClassId): HeroClassSpec {
  const found = HERO_CLASSES.find((h) => h.id === id) ?? HERO_CLASSES[0];
  if (!found) throw new Error('HERO_CLASSES must not be empty');
  return found;
}

// =============================================================================
// 2. Reincarnation Quirks & War-God Blessings
// =============================================================================

export const REINCARNATION_QUIRKS: readonly ReincarnationQuirkSpec[] = [
  {
    id: 'red_painted',
    name: 'Red-Painted',
    upside: '+22% Hero & army move speed ("RED WUNZ GO FASTA!")',
    downside: '-15% Hero Max HP (forgot to bolt chestplate on)',
    speedMul: 1.22,
    hpMul: 0.85,
  },
  {
    id: 'big_headed',
    name: 'Big-Headed',
    upside: '+25% Ability Damage & faster cooldowns',
    downside: 'Directorate patrols spot you from +2 tiles away',
    abilityMul: 1.25,
    aggroBonus: 2,
  },
  {
    id: 'too_angry',
    name: 'Too Angry to Die',
    upside: '+30% Hero Max HP & strong out-of-combat regen',
    downside: '-15% Scrap looted (smashes everything too flat)',
    hpMul: 1.3,
    outOfCombatRegen: 9,
    scrapMul: 0.85,
  },
  {
    id: 'klepto_boss',
    name: 'Klepto-Boss',
    upside: '+35% Scrap from kills, crates & Scrap Nodes',
    downside: 'Starts each mission with 1 fewer Choppa Boy',
    scrapMul: 1.35,
    startingBoyzDelta: -1,
  },
  {
    id: 'loud_mouth',
    name: 'Loud-Mouth',
    upside: '+30% Waaagh! Fury gain & faster Calldown recharge',
    downside: 'Constantly yells — enemies aggro from +2.5 tiles',
    furyMul: 1.3,
    calldownCooldownMul: 0.72,
    aggroBonus: 2.5,
  },
  {
    id: 'lucky_grot',
    name: 'Lucky Grot Mascot',
    upside: '+20% critical hit chance (1.8× dmg) for Hero & army',
    downside: 'Base Pads cost +10% Scrap (grots keep nicking bolts)',
    critChance: 0.2,
    padCostMul: 1.1,
  },
];

export const WAR_GOD_BLESSINGS: readonly WarGodBlessingSpec[] = [
  {
    id: 'explosive_choppas',
    name: 'Explosive Choppas',
    desc: 'Hero, Choppa & Mega-Nob melee kills erupt in fiery splash bursts.',
    tag: 'KABOOM',
  },
  {
    id: 'moar_dakka',
    name: 'Moar Dakka!',
    desc: 'Shootas & Scrap Buggies gain +30% fire rate & +1.8 range.',
    tag: 'DAKKA',
  },
  {
    id: 'purple_bucket',
    name: 'Purple Paint Bucket',
    desc: 'Planting a Rally Flag cloaks your selected squad for 3.5s!',
    tag: 'SNEAKY',
  },
  {
    id: 'spiky_plates',
    name: 'Spiky Scrap-Plates',
    desc: 'Army units gain +25% Max HP & reflect 30% melee damage.',
    tag: 'TOUGH',
  },
  {
    id: 'turbo_grots',
    name: 'Turbo-Grot Mechanics',
    desc: 'Captured Outposts & Nodes heal nearby Orcs & drop +12 Scrap every 18s.',
    tag: 'SCRAP',
  },
  {
    id: 'overcharged_rok',
    name: 'Overcharged Rok-Drop',
    desc: 'Your War-God Calldown drops 3 free Choppa Boyz out of the crater!',
    tag: 'WAAAGH',
  },
  {
    id: 'chain_zap',
    name: 'Chain-Zap Scrap',
    desc: 'Hero abilities arc +28 War-God lightning to 3 nearby foes, stunning turrets.',
    tag: 'ZAPPY',
  },
  {
    id: 'double_warband',
    name: 'Double-Size Waaagh!',
    desc: 'Waaagh! Totems grant +8 Pop Cap (up from +6) & +25% faster training.',
    tag: 'HORDE',
  },
  {
    id: 'loot_happy',
    name: 'Loot-Happy Grots',
    desc: 'Capturing a Scrap Node or smashing an enemy building awards +20🔥 Fury!',
    tag: 'FURY',
  },
];

export function getBlessingSpec(id: BlessingId): WarGodBlessingSpec {
  const found = WAR_GOD_BLESSINGS.find((b) => b.id === id) ?? WAR_GOD_BLESSINGS[0];
  if (!found) throw new Error('WAR_GOD_BLESSINGS must not be empty');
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
    desc: '+6 Pop Cap (+8 w/ Blessing) & +15% speed/DPS aura +25% Fury nearby.',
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
    sightRadius: 6.8,
    maxHp: 105,
    speed: 4.5,
    range: 1.55,
    damage: 17,
    attackCooldown: 0.78,
    radius: 0.48,
    unlockCost: 0,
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
    sightRadius: 7.5,
    maxHp: 82,
    speed: 4.1,
    range: 6.6,
    damage: 14,
    attackCooldown: 0.72,
    radius: 0.46,
    unlockCost: 0,
  },
  {
    kind: 'burna',
    name: 'Burna Boyz',
    shortName: 'BURNA',
    role: 'T2 Pyro Flamers (melts Light swarms & Bunkers)',
    requiredTier: 2,
    requiredPad: 'mek_shop',
    scrapCost: 55,
    furyCost: 0,
    trainTime: 4.0,
    popCost: 2,
    countPerDrop: 1,
    armorClass: 'light',
    sightRadius: 7.0,
    maxHp: 118,
    speed: 4.3,
    range: 3.6,
    damage: 24,
    attackCooldown: 0.84,
    radius: 0.48,
    unlockCost: 100,
  },
  {
    kind: 'buggy',
    name: 'Scrap Buggy',
    shortName: 'BUGGY',
    role: 'T2 Fast Spiked Raider (flanks nodes & kites melee)',
    requiredTier: 2,
    requiredPad: 'mek_shop',
    scrapCost: 75,
    furyCost: 15,
    trainTime: 4.5,
    popCost: 2,
    countPerDrop: 1,
    armorClass: 'armored',
    sightRadius: 8.8,
    maxHp: 215,
    speed: 6.0,
    range: 6.5,
    damage: 22,
    attackCooldown: 0.68,
    radius: 0.72,
    unlockCost: 160,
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
    sightRadius: 7.2,
    maxHp: 310,
    speed: 3.9,
    range: 1.8,
    damage: 42,
    attackCooldown: 0.92,
    radius: 0.62,
    unlockCost: 220,
  },
  {
    kind: 'battlewagon',
    name: 'Kustom Battle-Wagon',
    shortName: 'WAGON',
    role: 'T3 Spiked Siege Rig (demolishes Bunkers & Armor)',
    requiredTier: 3,
    requiredPad: 'mek_shop',
    scrapCost: 140,
    furyCost: 50,
    trainTime: 6.5,
    popCost: 4,
    countPerDrop: 1,
    armorClass: 'armored',
    sightRadius: 9.2,
    maxHp: 460,
    speed: 3.8,
    range: 8.2,
    damage: 54,
    attackCooldown: 1.45,
    radius: 0.96,
    unlockCost: 280,
  },
];

export function getWarbandSpec(kind: TrainableUnitKind): WarbandReinforceSpec {
  const found = WARBAND_SPECS.find((w) => w.kind === kind) ?? WARBAND_SPECS[0];
  if (!found) throw new Error('WARBAND_SPECS must not be empty');
  return found;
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
    'CRUSADE CHAMPION!! GREATEST SHOW IN DA GALAXY!! NEXT TIER UNLOCKED — EVEN BIGGER EXPLOSIONS!!',
  ],
  deathRoasts: [
    'OHHH! BASE SMASHED FLAT AS A PANCAKE! BANKIN’ YER GLORY — GET BACK IN A FRESH BODY!',
    'DA WAR-CAMP WENT KABOOM!! MY SHOW NEEDS RATINGS — SOUL RE-DEPLOYED TO DA ALTAR!',
    'TIN-CANS GOT LUCKY! SEVEN OUTTA TEN FOR STYLE, ZERO FOR BASE DEFENSE!',
    'GLORIOUS SPLAT!! TAKE YER GLORY TO DA ALTAR AN’ COME BACK EVEN LOUDER!',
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
      structure: boolean;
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
      structure: false,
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
      structure: false,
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
      structure: false,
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
    armorClass: s.armor,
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
    attackTargetId: null,
    patrolA: patrolB ? { x: pos.x, y: pos.y } : null,
    patrolB: patrolB ? { x: patrolB.x, y: patrolB.y } : null,
    patrolForward: true,
    bossCycle: 0,
    bossAttackTimer: 3.5,
    hitFlash: 0,
    attackAnimTimer: 0,
    walkAnimTimer: 0,
    walkCycleDist: 0,
    label: s.label,
  };
}

export const CRUSADE_ACTS: readonly CrusadeActChoice[] = [
  { actIndex: 0, classicMission: 0, sc2Mission: 5 },
  { actIndex: 1, classicMission: 1, sc2Mission: 6 },
  { actIndex: 2, classicMission: 2, sc2Mission: 7 },
  { actIndex: 3, classicMission: 3, sc2Mission: 8 },
  { actIndex: 4, classicMission: 4, sc2Mission: 9 },
];

export const CRUSADE_MISSION_CATALOG: readonly CrusadeMissionCatalogEntry[] = [
  {
    index: 0,
    actIndex: 0,
    shortTag: '1A · CLASSIC',
    title: 'Scrapyard Breakout',
    sc2Origin: 'WoL · The Outlaws',
    summary: 'Capture Scrap Nodes, build your first Pads & crush the Citadel.',
    biome: 'volcanic_scrap',
  },
  {
    index: 5,
    actIndex: 0,
    shortTag: '1B · SC2 PORT',
    title: 'Three Shrines of Gork',
    sc2Origin: 'LotV · Temple of Unification',
    summary: 'Capture & hold all 3 Celestial Shrines simultaneously for 10s!',
    biome: 'void_crater',
  },
  {
    index: 1,
    actIndex: 1,
    shortTag: '2A · CLASSIC',
    title: 'Tin-Can Hijack',
    sc2Origin: 'WoL · Ghost of a Chance',
    summary: 'No-HQ stealth sabotage: loot Walkers & blow 3 Reactor Cores.',
    biome: 'gilded_foundry',
  },
  {
    index: 6,
    actIndex: 1,
    shortTag: '2B · SC2 PORT',
    title: 'Da Great Scrap-Train Heist',
    sc2Origin: 'WoL · Great Train Robbery',
    summary: 'Intercept 4 Armored Scrap-Trains across 2 tracks (max 1 escape)!',
    biome: 'gilded_foundry',
  },
  {
    index: 2,
    actIndex: 2,
    shortTag: '3A · CLASSIC',
    title: 'Hold da Scrap-Fort',
    sc2Origin: 'WoL · Zero Hour',
    summary: 'Fortify 2 chokes vs. siege waves, then counter-push 2 Staging Bases.',
    biome: 'volcanic_scrap',
  },
  {
    index: 7,
    actIndex: 2,
    shortTag: '3B · SC2 PORT',
    title: 'Night of da Void-Squigs',
    sc2Origin: 'WoL · Outbreak',
    summary: '45s Day / 35s Night! Burn 12 Infested Huts by Day; hold chokes by Night!',
    biome: 'void_crater',
  },
  {
    index: 3,
    actIndex: 3,
    shortTag: '4A · CLASSIC',
    title: 'Foundry Blitz',
    sc2Origin: 'LotV · The Host',
    summary: 'Full T1→T3 base-vs-base war against an escalating AI Commander.',
    biome: 'gilded_foundry',
  },
  {
    index: 8,
    actIndex: 3,
    shortTag: '4B · SC2 PORT',
    title: 'Cryo-Foundry Raid',
    sc2Origin: 'HotS · Harvest of Screams',
    summary: 'Periodic 18s Flash-Freezes lock all foes solid — blitz 3 Coolant Spires!',
    biome: 'gilded_foundry',
  },
  {
    index: 4,
    actIndex: 4,
    shortTag: '5A · FINALE',
    title: 'Krump da Void-Beast!',
    sc2Origin: 'HotS · Supreme',
    summary: 'Hold Crater Nodes, burn Brood Nests & slay the Void-Maw Leviathan.',
    biome: 'void_crater',
  },
  {
    index: 9,
    actIndex: 4,
    shortTag: '5B · SC2 FINALE',
    title: "Rak'Waaagh! Pit of Krump",
    sc2Origin: "LotV · Rak'Shir",
    summary: "Crowd Da War-God's Avatar to shove the Rival Boss into the SE Pit!",
    biome: 'volcanic_scrap',
  },
];

export function getMissionCatalogEntry(index: CrusadeMissionIndex): CrusadeMissionCatalogEntry {
  const found =
    CRUSADE_MISSION_CATALOG.find((m) => m.index === index) ?? CRUSADE_MISSION_CATALOG[0];
  if (!found) throw new Error('CRUSADE_MISSION_CATALOG must not be empty');
  return found;
}

export function getMissionActIndex(index: CrusadeMissionIndex): CrusadeActIndex {
  return getMissionCatalogEntry(index).actIndex;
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
  if (missionIndex >= 5) {
    return buildSc2PortMission(missionIndex as 5 | 6 | 7 | 8 | 9, tier, idRef);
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
      title: 'M1: SCRAPYARD BREAKOUT',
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
  if (missionIndex === 1) {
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
      index: 1,
      id: 'crusade_m2_hijack',
      title: 'M2: TIN-CAN HIJACK',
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
  if (missionIndex === 2) {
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
      index: 2,
      id: 'crusade_m3_scrapfort',
      title: 'M3: HOLD DA SCRAP-FORT',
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
  if (missionIndex === 3) {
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
      index: 3,
      id: 'crusade_m4_foundry',
      title: 'M4: FOUNDRY BLITZ',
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
    index: 4,
    id: 'crusade_m5_voidmaw',
    title: 'M5: KRUMP DA VOID-BEAST!',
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
