/**
 * Content catalog & 3-Mission Crusade Builders for Space Orc Crusade.
 * Pure headless TypeScript (zero Canvas/DOM imports).
 */
import type {
  BlessingId,
  CrusadeCage,
  CrusadeMap,
  CrusadeMissionBlueprint,
  CrusadeOutpost,
  CrusadePos,
  CrusadeScrapDrop,
  CrusadeTile,
  CrusadeUnit,
  EnemyUnitKind,
  HeroClassId,
  HeroClassSpec,
  ReincarnationQuirkSpec,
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
    maxHp: 340,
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
        shortDesc: 'Hero + Warband +45% speed/DPS & shield (6s)',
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
    playstyle: 'Perma-cloak infiltrator, detector sniper & tank looter',
    portrait: './art/crusade/portrait_kommando.png',
    maxHp: 235,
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
    playstyle: 'Chain-lightning, auto-turrets & Warband field repair',
    portrait: './art/crusade/portrait_scrapmek.png',
    maxHp: 265,
    speed: 4.7,
    range: 6.4,
    damage: 24,
    attackCooldown: 0.74,
    permaCloak: false,
    unlockCost: 140,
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
        shortDesc: 'Heals Hero & Warband (+85 HP) + +25% DPS',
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
        shortDesc: 'Drops explosive orbital scrap + +45 Scrap bonus!',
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
// 2. Reincarnation Quirks (Rogue Legacy-style Upside + Silly Downside)
// =============================================================================

export const REINCARNATION_QUIRKS: readonly ReincarnationQuirkSpec[] = [
  {
    id: 'red_painted',
    name: 'Red-Painted',
    upside: '+22% Hero & Warband move speed ("RED WUNZ GO FASTA!")',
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
    upside: '+35% Scrap payout from kills & crates',
    downside: 'Starts each mission with 1 fewer Choppa Boy',
    scrapMul: 1.35,
    startingBoyzDelta: -1,
  },
  {
    id: 'loud_mouth',
    name: 'Loud-Mouth',
    upside: 'War-God Calldown recharges 30% faster',
    downside: 'Constantly yells — enemies aggro from +2.5 tiles',
    calldownCooldownMul: 0.7,
    aggroBonus: 2.5,
  },
  {
    id: 'lucky_grot',
    name: 'Lucky Grot Mascot',
    upside: '+22% critical hit chance (1.8× dmg) for Hero & Boyz',
    downside: '-10% Hero Max HP (the grot steals snacks)',
    critChance: 0.22,
    hpMul: 0.9,
  },
];

// =============================================================================
// 3. In-Run War-God Blessings (Offered Between Crusade Missions)
// =============================================================================

export const WAR_GOD_BLESSINGS: readonly WarGodBlessingSpec[] = [
  {
    id: 'explosive_choppas',
    name: 'Explosive Choppas',
    desc: 'Hero & Choppa kills erupt in fiery 35-dmg shrapnel bursts.',
    tag: 'KABOOM',
  },
  {
    id: 'moar_dakka',
    name: 'Moar Dakka!',
    desc: 'Shoota Boyz & Scrap Buggies gain +35% fire rate & +2 range.',
    tag: 'DAKKA',
  },
  {
    id: 'purple_bucket',
    name: 'Purple Paint Bucket',
    desc: 'Planting a Rally Flag cloaks your entire Warband for 4s!',
    tag: 'SNEAKY',
  },
  {
    id: 'spiky_plates',
    name: 'Spiky Scrap-Plates',
    desc: 'Warband Boyz gain +35% Max HP & reflect 30% melee damage.',
    tag: 'TOUGH',
  },
  {
    id: 'turbo_grots',
    name: 'Turbo-Grot Mechanics',
    desc: 'Captured Outposts heal nearby Orcs & drop +12 Scrap every 15s.',
    tag: 'SCRAP',
  },
  {
    id: 'overcharged_rok',
    name: 'Overcharged Rok-Drop',
    desc: 'Your War-God Calldown drops 2 free Choppa Boyz out of the crater!',
    tag: 'WAAAGH',
  },
  {
    id: 'chain_zap',
    name: 'Chain-Zap Scrap',
    desc: 'Hero abilities arc +28 War-God lightning to 2 nearby enemies.',
    tag: 'ZAPPY',
  },
  {
    id: 'double_warband',
    name: 'Double-Size Warband',
    desc: '+3 Max Warband Pop Cap and 20% cheaper Scrap Reinforcements.',
    tag: 'HORDE',
  },
];

export function getBlessingSpec(id: BlessingId): WarGodBlessingSpec {
  const found = WAR_GOD_BLESSINGS.find((b) => b.id === id) ?? WAR_GOD_BLESSINGS[0];
  if (!found) throw new Error('WAR_GOD_BLESSINGS must not be empty');
  return found;
}

// =============================================================================
// 4. Warband Reinforceable Unit Catalog (1-Tap Scrap Reinforcements)
// =============================================================================

export const WARBAND_SPECS: readonly WarbandReinforceSpec[] = [
  {
    kind: 'choppa',
    name: 'Choppa Boyz',
    shortName: 'CHOPPA',
    role: 'Frontline Slashers (×2)',
    scrapCost: 25,
    popCost: 2,
    countPerDrop: 2,
    maxHp: 95,
    speed: 4.4,
    range: 1.5,
    damage: 16,
    attackCooldown: 0.78,
    radius: 0.48,
    unlockCost: 0,
  },
  {
    kind: 'shoota',
    name: 'Shoota Boyz',
    shortName: 'SHOOTA',
    role: 'Loud Dakka Gunners (×2)',
    scrapCost: 35,
    popCost: 2,
    countPerDrop: 2,
    maxHp: 72,
    speed: 4.1,
    range: 6.4,
    damage: 13,
    attackCooldown: 0.72,
    radius: 0.46,
    unlockCost: 0,
  },
  {
    kind: 'burna',
    name: 'Burna Boyz',
    shortName: 'BURNA',
    role: 'Close-Range Flame Splash',
    scrapCost: 45,
    popCost: 2,
    countPerDrop: 2,
    maxHp: 90,
    speed: 4.3,
    range: 3.4,
    damage: 20,
    attackCooldown: 0.85,
    radius: 0.48,
    unlockCost: 110,
  },
  {
    kind: 'buggy',
    name: 'Scrap Buggy',
    shortName: 'BUGGY',
    role: 'Fast Armored Dakka Jalopy',
    scrapCost: 60,
    popCost: 2,
    countPerDrop: 1,
    maxHp: 210,
    speed: 5.5,
    range: 6.8,
    damage: 25,
    attackCooldown: 0.65,
    radius: 0.72,
    unlockCost: 160,
  },
];

export function getWarbandSpec(
  kind: 'choppa' | 'shoota' | 'burna' | 'buggy',
): WarbandReinforceSpec {
  const found = WARBAND_SPECS.find((w) => w.kind === kind) ?? WARBAND_SPECS[0];
  if (!found) throw new Error('WARBAND_SPECS must not be empty');
  return found;
}

// =============================================================================
// 5. Cosmic War-God Pro-Wrestling Announcer Lines
// =============================================================================

export const WARGOD_LINES = {
  missionStart: [
    'LADIES AN’ GROTS! WELCOME TO DA SCRAPYARD SMACKDOWN!! KRUMP ’EM ALL!',
    'LOOK AT DOZE SHINY TIN-CANS! GO DENT THEIR FANCY HATS FOR ME!!',
    'I JUST DROPPED YER SOUL IN A FRESH BODY — DON’T WASTE IT IN FIVE SECONDS!',
  ],
  outpostCaptured: [
    'OHHH!! OUTPOST STOLEN! DA TIN-CANS ARE CRYIN’ ON DA RADIO!!',
    'DAT’S OUR DROP-TOTEM NOW! RAIN MORE BOYZ FROM DA SKY!!',
    'TEN OUTTA TEN PROPERTY DAMAGE! KEEP MARCHIN’, CHAMP!',
  ],
  cageFreed: [
    'JAILBREAK!! FRESH BOYZ OFF DA TOP ROPE!!',
    'DEY TRIED TA CAGE SPACE ORCS?! ROOKIE MISTAKE!!',
  ],
  calldown: [
    'FROM DA COSMIC TOP ROPE — INCOMING ROK-DROP!!',
    'OHH DA HUMANITY — ER, TIN-CANITY!! WATCH OUT BELOW!!',
  ],
  bossStart: [
    'MAIN EVENT TIME!! IT’S DA VOID-MAW LEVIATHAN!! DODGE DA GLOWY BITS!!',
    'BIGGEST BUG IN DA GALAXY! SHOW IT WHO RUNS DIS RING!!',
  ],
  victory: [
    'NEW UNDISPUTED CRUSADE CHAMPION!! I’M CRYIN’ TEARS OF PURE PROMETHIUM!!',
    'FLAWLESS KRUMPIN’! TAKE DIS MOUNTAIN O’ GLORY AN’ GO AGAIN!!',
  ],
  deathRoast: [
    'OHHH! FLAT AS A PANCAKE! DAT ONE DIDN’T COUNT — GET BACK IN A FRESH BODY!',
    'YA STOOD IN DA BIG GLOWY CIRCLE, DIDN’T YA?! REINCARNATIN’ YA ANYWAY!',
    'TIN-CANS GOT LUCKY! MY SHOW NEEDS RATINGS — SOUL RE-DEPLOYED!',
    'GLORIOUS SPLAT! SEVEN OUTTA TEN FOR STYLE, ZERO FOR SURVIVAL!',
  ],
} as const;

export function pickWarGodLine(category: keyof typeof WARGOD_LINES, seed: number): string {
  const arr = WARGOD_LINES[category];
  return arr[Math.abs(seed) % arr.length] ?? arr[0];
}

// =============================================================================
// 6. Enemy Factory & 3 Crusade Mission Blueprints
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
      structure: boolean;
      label?: string;
    }
  > = {
    tin_trooper: {
      hp: 58,
      speed: 3.3,
      range: 5.5,
      dmg: 9,
      cd: 0.9,
      radius: 0.44,
      detect: 0,
      structure: false,
    },
    shield_warden: {
      hp: 130,
      speed: 2.7,
      range: 2.0,
      dmg: 14,
      cd: 1.0,
      radius: 0.56,
      detect: 0,
      structure: false,
    },
    sensor_turret: {
      hp: 120,
      speed: 0,
      range: 6.5,
      dmg: 12,
      cd: 0.95,
      radius: 0.72,
      detect: 7.5,
      structure: true,
      label: 'SENSOR TURRET',
    },
    recon_drone: {
      hp: 70,
      speed: 3.6,
      range: 4.5,
      dmg: 6,
      cd: 1.1,
      radius: 0.5,
      detect: 7.0,
      structure: false,
      label: 'RECON DRONE',
    },
    siege_walker: {
      hp: 220,
      speed: 2.1,
      range: 8.5,
      dmg: 26,
      cd: 1.9,
      radius: 0.85,
      detect: 0,
      structure: false,
      label: 'SIEGE WALKER',
    },
    bunker: {
      hp: 260,
      speed: 0,
      range: 6.8,
      dmg: 18,
      cd: 0.85,
      radius: 1.15,
      detect: 0,
      structure: true,
      label: 'TIN-CAN BUNKER',
    },
    outpost_hq: {
      hp: 340,
      speed: 0,
      range: 6.0,
      dmg: 14,
      cd: 1.1,
      radius: 1.35,
      detect: 0,
      structure: true,
      label: 'DIRECTORATE OUTPOST',
    },
    fortress_hq: {
      hp: 760,
      speed: 0,
      range: 7.5,
      dmg: 22,
      cd: 1.0,
      radius: 1.85,
      detect: 7.5,
      structure: true,
      label: 'DIRECTORATE CITADEL',
    },
    reactor_core: {
      hp: 460,
      speed: 0,
      range: 5.5,
      dmg: 15,
      cd: 1.2,
      radius: 1.45,
      detect: 0,
      structure: true,
      label: 'GILDED REACTOR CORE',
    },
    void_maw: {
      hp: 1150,
      speed: 2.3,
      range: 3.2,
      dmg: 32,
      cd: 1.35,
      radius: 1.75,
      detect: 8.5,
      structure: false,
      label: 'VOID-MAW LEVIATHAN',
    },
    void_brood: {
      hp: 55,
      speed: 4.5,
      range: 1.5,
      dmg: 11,
      cd: 0.8,
      radius: 0.42,
      detect: 0,
      structure: false,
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
    attackCooldown: 0.35,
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

export function buildCrusadeMission(
  missionIndex: 0 | 1 | 2,
  tier: number,
  seed: number,
  nextIdRef: { nextId: number },
): CrusadeMissionBlueprint {
  const rng = createRng(seed ^ ((missionIndex + 1) * 9973));
  const units: CrusadeUnit[] = [];
  const outposts: CrusadeOutpost[] = [];
  const cages: CrusadeCage[] = [];
  const scrapDrops: CrusadeScrapDrop[] = [];
  const addE = (kind: EnemyUnitKind, x: number, y: number, patrolB: Vec2 | null = null): void => {
    units.push(makeEnemyUnit(nextIdRef.nextId++, kind, { x, y }, tier, patrolB));
  };
  const addScrap = (x: number, y: number, amount: number): void => {
    scrapDrops.push({ id: nextIdRef.nextId++, pos: { x, y }, amount, age: 0 });
  };

  if (missionIndex === 0) {
    // =========================================================================
    // MISSION 1: SCRAPYARD BREAKOUT (Volcanic Outpost Lane Push)
    // =========================================================================
    const map = createMap(42, 56);
    // Border basalt cliffs + volcanic magma chasms on flanks
    fillRect(map, 0, 0, 42, 2, 'cliff');
    fillRect(map, 0, 54, 42, 2, 'cliff');
    fillRect(map, 0, 0, 2, 56, 'cliff');
    fillRect(map, 40, 0, 2, 56, 'cliff');
    // Chasm pockets creating central bridge + flank lanes
    fillRect(map, 2, 34, 11, 4, 'chasm');
    fillRect(map, 29, 34, 11, 4, 'chasm');
    fillRect(map, 17, 20, 8, 4, 'chasm');
    // Road strips connecting War-Camp -> Outpost 1 -> Outpost 2 -> Citadel
    fillRect(map, 18, 4, 6, 48, 'road');
    fillRect(map, 6, 18, 30, 3, 'road');
    fillRect(map, 6, 38, 30, 3, 'road');
    // Decorative rock cover
    setTile(map, 14, 42, 'wall');
    setTile(map, 27, 42, 'wall');
    setTile(map, 12, 14, 'wall');
    setTile(map, 29, 14, 'wall');

    const campPos: Vec2 = { x: 21, y: 49 };
    const heroSpawn: Vec2 = { x: 21, y: 45 };

    // Outpost 1 (Mid-South)
    outposts.push({
      id: nextIdRef.nextId++,
      name: 'SCRAP GATE OUTPOST',
      pos: { x: 21, y: 31 },
      dropPos: { x: 21, y: 33 },
      radius: 4.5,
      captured: false,
      healPulseTimer: 0,
    });
    addE('outpost_hq', 21, 31);
    addE('tin_trooper', 18, 33);
    addE('tin_trooper', 24, 33);
    addE('shield_warden', 21, 34.5);
    addE('sensor_turret', 15, 31);

    // Side Cage 1 (West flank — Burna Boyz or Shootas)
    cages.push({
      id: nextIdRef.nextId++,
      pos: { x: 8, y: 26 },
      hp: 85,
      maxHp: 85,
      freed: false,
      grantKind: rng.next() > 0.45 ? 'burna' : 'shoota',
      grantCount: 2,
      label: 'CAGED BOYZ',
    });
    addE('tin_trooper', 9.5, 27.5);
    addScrap(8, 29, 25);

    // Outpost 2 (Mid-North)
    outposts.push({
      id: nextIdRef.nextId++,
      name: 'IRON FORGE CHECKPOINT',
      pos: { x: 29, y: 18 },
      dropPos: { x: 29, y: 21 },
      radius: 4.5,
      captured: false,
      healPulseTimer: 0,
    });
    addE('outpost_hq', 29, 18);
    addE('bunker', 26, 20);
    addE('tin_trooper', 31, 20);
    addE('siege_walker', 29, 15.5);

    // Side Cage 2 (West North — Free Scrap Buggy!)
    cages.push({
      id: nextIdRef.nextId++,
      pos: { x: 8, y: 15 },
      hp: 95,
      maxHp: 95,
      freed: false,
      grantKind: 'buggy',
      grantCount: 1,
      label: 'LOOTED BUGGY CAGE',
    });
    addE('shield_warden', 10, 16);
    addE('sensor_turret', 7, 17);

    // North Citadel Fortress HQ (Primary Objective)
    addE('fortress_hq', 21, 7.5);
    addE('bunker', 16, 10);
    addE('bunker', 26, 10);
    addE('siege_walker', 21, 11.5);
    addE('recon_drone', 15, 13, { x: 27, y: 13 });
    addE('tin_trooper', 19, 9);
    addE('tin_trooper', 23, 9);

    // Free early Scrap crates
    addScrap(16, 41, 20);
    addScrap(26, 41, 20);
    addScrap(12, 22, 30);

    return {
      index: 0,
      id: 'scrapyard_breakout',
      title: 'MISSION 1 · SCRAPYARD BREAKOUT',
      subtitle: 'Smash the Iron Directorate Citadel in the North!',
      biome: 'volcanic_scrap',
      map,
      campPos,
      heroSpawn,
      objectiveSummary:
        'Destroy the Directorate Citadel HQ (Capture Outposts to push drops forward)',
      enemyWaveOrigin: { x: 21, y: 10 },
      units,
      outposts,
      cages,
      scrapDrops,
    };
  }

  if (missionIndex === 1) {
    // =========================================================================
    // MISSION 2: TIN-CAN HIJACK (Gilded Foundry Sabotage & Dual Reactors)
    // =========================================================================
    const map = createMap(44, 52);
    fillRect(map, 0, 0, 44, 2, 'cliff');
    fillRect(map, 0, 50, 44, 2, 'cliff');
    fillRect(map, 0, 0, 2, 52, 'cliff');
    fillRect(map, 42, 0, 2, 52, 'cliff');
    // Foundry wall corridors creating left/center/right infiltration lanes
    fillRect(map, 14, 16, 3, 18, 'wall');
    fillRect(map, 27, 16, 3, 18, 'wall');
    fillRect(map, 18, 24, 8, 2, 'chasm');
    fillRect(map, 6, 6, 32, 3, 'road');
    fillRect(map, 6, 37, 32, 3, 'road');
    fillRect(map, 20, 10, 4, 36, 'road');

    const campPos: Vec2 = { x: 22, y: 45 };
    const heroSpawn: Vec2 = { x: 22, y: 42 };

    // Central Forward Outpost
    outposts.push({
      id: nextIdRef.nextId++,
      name: 'FOUNDRY PLAZA TOTEM',
      pos: { x: 22, y: 31 },
      dropPos: { x: 22, y: 34 },
      radius: 4.5,
      captured: false,
      healPulseTimer: 0,
    });
    addE('outpost_hq', 22, 31);
    addE('shield_warden', 20, 33);
    addE('tin_trooper', 24, 33);
    addE('recon_drone', 10, 31, { x: 34, y: 31 });

    // West Reactor Core
    addE('reactor_core', 9, 10);
    addE('sensor_turret', 10, 15);
    addE('siege_walker', 8.5, 13);
    addE('tin_trooper', 7, 12);
    addE('tin_trooper', 11, 12);

    // East Reactor Core
    addE('reactor_core', 35, 10);
    addE('sensor_turret', 34, 15);
    addE('siege_walker', 35.5, 13);
    addE('bunker', 35, 18);
    addE('recon_drone', 33, 22, { x: 38, y: 12 });

    // Center Cage (Free Scrap Buggy!)
    cages.push({
      id: nextIdRef.nextId++,
      pos: { x: 22, y: 16 },
      hp: 90,
      maxHp: 90,
      freed: false,
      grantKind: 'buggy',
      grantCount: 1,
      label: 'ARMORY BUGGY CAGE',
    });
    addE('tin_trooper', 22, 18);

    addScrap(10, 36, 25);
    addScrap(34, 36, 25);
    addScrap(22, 20, 35);

    return {
      index: 1,
      id: 'tin_can_hijack',
      title: 'MISSION 2 · TIN-CAN HIJACK',
      subtitle: 'Sabotage BOTH Gilded Reactor Cores!',
      biome: 'gilded_foundry',
      map,
      campPos,
      heroSpawn,
      objectiveSummary:
        'Destroy both Gilded Reactor Cores (Flank detectors or hijack Siege Walkers)',
      enemyWaveOrigin: { x: 22, y: 8 },
      units,
      outposts,
      cages,
      scrapDrops,
    };
  }

  // ===========================================================================
  // MISSION 3: KRUMP DA VOID-BEAST! (Giant Wild Space-Monster Boss Arena)
  // ===========================================================================
  const map = createMap(42, 48);
  fillRect(map, 0, 0, 42, 2, 'cliff');
  fillRect(map, 0, 46, 42, 2, 'cliff');
  fillRect(map, 0, 0, 2, 48, 'cliff');
  fillRect(map, 40, 0, 2, 48, 'cliff');
  // Crater rim walls framing the giant boss arena in the north
  fillRect(map, 2, 26, 12, 3, 'cliff');
  fillRect(map, 28, 26, 12, 3, 'cliff');
  fillRect(map, 17, 10, 8, 32, 'road');
  // Natural arena pillars for dodging
  setTile(map, 12, 15, 'wall');
  setTile(map, 29, 15, 'wall');

  const campPos: Vec2 = { x: 21, y: 41 };
  const heroSpawn: Vec2 = { x: 21, y: 38 };

  // Crater Rim Outpost
  outposts.push({
    id: nextIdRef.nextId++,
    name: 'CRATER RIM SHRINE',
    pos: { x: 21, y: 29 },
    dropPos: { x: 21, y: 32 },
    radius: 4.5,
    captured: false,
    healPulseTimer: 0,
  });
  addE('outpost_hq', 21, 29);
  addE('tin_trooper', 18, 31);
  addE('tin_trooper', 24, 31);
  addE('shield_warden', 21, 32);

  // Side Cage with heavy Buggy + Burnas before the boss
  cages.push({
    id: nextIdRef.nextId++,
    pos: { x: 9, y: 34 },
    hp: 80,
    maxHp: 80,
    freed: false,
    grantKind: 'buggy',
    grantCount: 1,
    label: 'BOSS-KRUMPA BUGGY',
  });
  addE('tin_trooper', 10, 35.5);

  // THE VOID-MAW LEVIATHAN (Giant Wild Space-Monster Boss!)
  addE('void_maw', 21, 13);
  addE('void_brood', 16, 17);
  addE('void_brood', 26, 17);
  addE('void_brood', 21, 18);

  addScrap(14, 36, 30);
  addScrap(28, 36, 30);
  addScrap(10, 20, 35);
  addScrap(32, 20, 35);

  return {
    index: 2,
    id: 'void_beast_arena',
    title: 'MISSION 3 · KRUMP DA VOID-BEAST!',
    subtitle: 'Slay the Void-Maw Leviathan for Eternal War-God Glory!',
    biome: 'void_crater',
    map,
    campPos,
    heroSpawn,
    objectiveSummary: 'Slay the Void-Maw Leviathan! (Dodge telegraphed cones, burrows & sweeps)',
    enemyWaveOrigin: { x: 21, y: 12 },
    units,
    outposts,
    cages,
    scrapDrops,
  };
}
