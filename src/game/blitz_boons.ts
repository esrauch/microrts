/**
 * Unified 5-Channel Geometric Stat System + 25 War-God Boons for CHOPPA BLITZ.
 * - MELEE (⚔): Direct Choppa slash & crit/backstab power.
 * - FIRE (🔥): Always AoE (blazing swipe trail + fiery kill nova); boons grow Fire Dmg & Fire Radius!
 * - LIGHTNING (⚡): Always Chain-Jumps to M–N enemies; boons grow Lightning Dmg & M–N jump count!
 * - PARRY (🛡): Deflected shot damage, split rokkits & ricochet bounces.
 * - HEARTS (♥): Current / Max HP.
 * Every Boon, Rarity & War-Anvil Level compounds geometrically (~3.5x per Biome: 55 -> 350 -> 3,500+!).
 */
import type {
  BlitzComputedStats,
  BoonAspect,
  BoonId,
  BoonRarity,
  BoonSpec,
  DraftOption,
} from './blitz_types';

export const BLITZ_BOONS: readonly BoonSpec[] = [
  // GORK-THUNDER (⚡ LIGHTNING — Always M–N Chain Jumps!)
  {
    id: 'storm_wake',
    name: 'STORM WAKE',
    aspect: 'gork_thunder',
    color: '#38bdf8',
    tagLabel: '⚡ LIGHTNING',
    summary: 'Unlocks/scales ⚡ Chain Lightning on every swipe (+1–2 jumps, massive ⚡ dmg)!',
  },
  {
    id: 'static_deflect',
    name: 'STATIC DEFLECT',
    aspect: 'gork_thunder',
    color: '#38bdf8',
    tagLabel: '⚡ LIGHTNING',
    summary: 'Every Parry unleashes ⚡ Chain Lightning (+2 jumps & huge ⚡ multiplier)!',
  },
  {
    id: 'overcharged_pips',
    name: 'OVERCHARGED PIPS',
    aspect: 'gork_thunder',
    color: '#38bdf8',
    tagLabel: '⚡ LIGHTNING',
    summary: '+1 Max Dash Pip (4 Pips!), +30% Pip recharge & boosts ⚡ Lightning power (+1 jump)!',
  },
  {
    id: 'arc_surge',
    name: 'ARC SURGE',
    aspect: 'gork_thunder',
    color: '#38bdf8',
    tagLabel: '⚡ LIGHTNING',
    summary: 'Every 2nd slash calls extra ⚡ Chain Lightning (+2–3 jumps & huge ⚡ multiplier)!',
  },

  // MORK-KREEP (🛡 PARRY & ⚔ CRIT)
  {
    id: 'triple_split_deflect',
    name: 'TRIPLE-SPLIT DEFLECT',
    aspect: 'mork_kreep',
    color: '#4ade80',
    tagLabel: '🛡 PARRY',
    summary: 'Parried shots split into +2 extra homing rokkits & massively multiply 🛡 Parry dmg!',
  },
  {
    id: 'backstab_butcher',
    name: 'BACKSTAB BUTCHER',
    aspect: 'mork_kreep',
    color: '#4ade80',
    tagLabel: '⚔ CRIT / PARRY',
    summary: 'Boosts Backstab & 3x+ Blitz Crit to 2.6x and multiplies both ⚔ Melee & 🛡 Parry dmg!',
  },
  {
    id: 'chronos_master',
    name: 'CHRONOS MASTER',
    aspect: 'mork_kreep',
    color: '#4ade80',
    tagLabel: '🛡 PARRY',
    summary: '+60% Bullet-Time Focus capacity, +50% Focus recharge & boosts 🛡 Parry dmg!',
  },
  {
    id: 'phantom_edge',
    name: 'PHANTOM EDGE',
    aspect: 'mork_kreep',
    color: '#4ade80',
    tagLabel: '⚔ MELEE',
    summary: '+28% longer Swift-Strike reach, wider cleave arc & big ⚔ Melee damage multiplier!',
  },

  // PYRO-WAAAGH (🔥 FIRE — Always AoE Nova + Blazing Trail!)
  {
    id: 'magma_trail',
    name: 'MAGMA WAKE',
    aspect: 'pyro_waaagh',
    color: '#f97316',
    tagLabel: '🔥 FIRE AoE',
    summary: 'Unlocks/scales 🔥 blazing AoE Fire Trail & Nova (+0.65 radius & huge 🔥 dmg)!',
  },
  {
    id: 'cinder_nova',
    name: 'CINDER NOVA',
    aspect: 'pyro_waaagh',
    color: '#f97316',
    tagLabel: '🔥 FIRE AoE',
    summary: 'Kills erupt huge 🔥 Fire Novas that also clear Mines (+0.8 radius & massive 🔥 dmg)!',
  },
  {
    id: 'fury_furnace',
    name: 'FURY FURNACE',
    aspect: 'pyro_waaagh',
    color: '#f97316',
    tagLabel: '🔥 FIRE AoE',
    summary: '+45% WAAAGH!! Rage buildup, +2s Overdrive & boosts 🔥 Fire AoE dmg + radius!',
  },
  {
    id: 'blazing_warcry',
    name: 'BLAZING WARCRY',
    aspect: 'pyro_waaagh',
    color: '#f97316',
    tagLabel: '🔥 FIRE AoE',
    summary:
      'WAAAGH!! erupts an arena-wide 🔥 Firestorm clearing Mines/bullets (+0.7 radius & 🔥 dmg)!',
  },

  // IRON-CRUSHER (⚔ MELEE & ♥ HEARTS)
  {
    id: 'wall_slam_shockwave',
    name: 'WALL-SLAM CRUNCH',
    aspect: 'iron_crusher',
    color: '#facc15',
    tagLabel: '⚔ MELEE',
    summary: 'Swipes launch foes into walls for 2.2x ⚔ Melee crunch & multiplies ⚔ Melee dmg!',
  },
  {
    id: 'iron_hide',
    name: 'IRON HIDE',
    aspect: 'iron_crusher',
    color: '#facc15',
    tagLabel: '♥ HEARTS / ⚔',
    summary: '+2 Max Hearts immediately, restore +2 Hearts & boosts ⚔ Melee damage!',
  },
  {
    id: 'aftershock_dive',
    name: 'AFTERSHOCK DIVE',
    aspect: 'iron_crusher',
    color: '#facc15',
    tagLabel: '⚔ MELEE',
    summary: 'Landing unleashes a 2.9-tile stun shockwave & multiplies ⚔ Melee damage!',
  },
  {
    id: 'titan_breaker',
    name: 'TITAN BREAKER',
    aspect: 'iron_crusher',
    color: '#facc15',
    tagLabel: '⚔ MELEE',
    summary: 'Huge ⚔ Melee damage multiplier & +35% bonus crunch vs Bosses, Elites & stunned foes!',
  },

  // 6 EMERGENT DUO SYNERGIES (Every Pair of War-God Aspects!)
  {
    id: 'merciful_krump',
    name: '★ MERCIFUL KRUMP',
    aspect: 'duo',
    duoRequires: ['gork_thunder', 'pyro_waaagh'],
    color: '#e879f9',
    tagLabel: 'DUO: ⚡ × 🔥',
    summary: 'Massive ⚡ & 🔥 multiplier (+2 jumps, +0.7 radius); ⚡ detonates DOOM-SPARK marks!',
  },
  {
    id: 'rokkit_pinball',
    name: '★ ROKKIT PINBALL',
    aspect: 'duo',
    duoRequires: ['mork_kreep', 'iron_crusher'],
    color: '#e879f9',
    tagLabel: 'DUO: 🛡 × ⚔',
    summary: 'Parried shots bounce +2 extra times & massively multiply both 🛡 Parry & ⚔ Melee!',
  },
  {
    id: 'god_blade_overdrive',
    name: '★ GOD-BLADE OVERDRIVE',
    aspect: 'duo',
    duoRequires: ['pyro_waaagh', 'mork_kreep'],
    color: '#e879f9',
    tagLabel: 'DUO: 🔥 × 🛡',
    summary: '3x+ Blitz auto-triggers 1.8s WAAAGH!! & massively multiplies 🔥 Fire & ⚔ Melee!',
  },
  {
    id: 'thunder_quake',
    name: '★ THUNDER QUAKE',
    aspect: 'duo',
    duoRequires: ['gork_thunder', 'iron_crusher'],
    color: '#e879f9',
    tagLabel: 'DUO: ⚡ × ⚔',
    summary: 'Wall-Slams & Aftershocks fire ⚡ Chain Lightning (+2 jumps) & multiply ⚡ & ⚔!',
  },
  {
    id: 'tempest_blade',
    name: '★ TEMPEST BLADE',
    aspect: 'duo',
    duoRequires: ['gork_thunder', 'mork_kreep'],
    color: '#e879f9',
    tagLabel: 'DUO: ⚡ × 🛡',
    summary: 'Parries refund +2 Pips, call ⚡ Lightning (+2 jumps) & multiply ⚡ & 🛡!',
  },
  {
    id: 'molten_juggernaut',
    name: '★ MOLTEN JUGGERNAUT',
    aspect: 'duo',
    duoRequires: ['pyro_waaagh', 'iron_crusher'],
    color: '#e879f9',
    tagLabel: 'DUO: 🔥 × ⚔',
    summary: 'Taking a hit erupts a huge 🔥 Revenge Nova (+0.8 radius) & multiplies 🔥 & ⚔!',
  },

  // 3 HIGH-RISK / HIGH-REWARD CURSED BOONS
  {
    id: 'blood_drunk',
    name: '☠ BLOOD-DRUNK',
    aspect: 'cursed',
    color: '#f43f5e',
    tagLabel: 'CURSED BOON',
    summary: '2.1x ALL ⚔ Melee Damage & +1 Max Pip — CURSE: Max Hearts capped at 3!',
  },
  {
    id: 'glass_berserker',
    name: '☠ GLASS BERSERKER',
    aspect: 'cursed',
    color: '#f43f5e',
    tagLabel: 'CURSED BOON',
    summary: '1.65x ALL Damage, +35% Teef & +13 Rage/kill — CURSE: Mines & Bosses deal 2 Hearts!',
  },
  {
    id: 'greed_choppa',
    name: '☠ GREED CHOPPA',
    aspect: 'cursed',
    color: '#f43f5e',
    tagLabel: 'CURSED BOON',
    summary: '+50% Teef & +1.6x ⚔ Melee (+scaling with Teef!) — CURSE: Costs 1 Heart now!',
  },
] as const;

export const BOON_MAP: Record<BoonId, BoonSpec> = Object.fromEntries(
  BLITZ_BOONS.map((b) => [b.id, b]),
) as Record<BoonId, BoonSpec>;

export const ASPECT_META: Record<BoonAspect, { name: string; color: string; short: string }> = {
  gork_thunder: { name: '⚡ GORK-THUNDER', color: '#38bdf8', short: 'Chain Lightning (M–N jumps)' },
  mork_kreep: { name: '🛡 MORK-KREEP', color: '#4ade80', short: 'Parry Splits & Backstab Crits' },
  pyro_waaagh: { name: '🔥 PYRO-WAAAGH', color: '#f97316', short: 'Fire AoE Trail & Radius' },
  iron_crusher: { name: '⚔ IRON-CRUSHER', color: '#facc15', short: 'Heavy Melee & Max Hearts' },
};

export const RARITY_MULT: Record<BoonRarity, number> = {
  common: 1.0,
  rare: 1.32,
  epic: 1.72,
  duo: 1.55,
  cursed: 1.0,
};

/** Per-chamber geometric gold & shop price curve (~1.26x per chamber -> ~12.6x by Boss 3) */
export function getChamberGoldScale(chamberIndex: number): number {
  return Math.pow(1.26, Math.max(0, chamberIndex));
}

/** Per-chamber geometric Enemy/Boss HP curve (~1.37x per chamber -> ~3.5x per Biome!) */
export function getChamberHpScale(chamberIndex: number): number {
  return Math.pow(1.37, Math.max(0, chamberIndex));
}

export function getBoonPowerMultiplier(
  boonLevels: Partial<Record<BoonId, number>>,
  boonRarities: Partial<Record<BoonId, BoonRarity>>,
  id: BoonId,
): number {
  const lvl = Math.max(1, boonLevels[id] ?? 1);
  const rar = boonRarities[id] ?? 'common';
  return RARITY_MULT[rar] * Math.pow(1.42, lvl - 1);
}

/**
 * Pure deterministic stat evaluator! Used both in live combat AND to preview exact green
 * stat deltas on Boon Draft, Mek-Shop, Door Choice, and Painboy cards!
 */
export function computeStatsSnapshot(input: {
  hp: number;
  maxHp: number;
  teef: number;
  chamberIndex: number;
  boons: readonly BoonId[];
  boonLevels: Partial<Record<BoonId, number>>;
  boonRarities: Partial<Record<BoonId, BoonRarity>>;
}): BlitzComputedStats {
  let hp = input.hp;
  let maxHp = input.maxHp;

  let melee = 55;
  let critMult = 2.0;

  let fireUnlocked = false;
  let fireDmg = 48;
  let fireRadius = 1.85;

  let lightningUnlocked = false;
  let lightningDmg = 52;
  let lightningMinJumps = 1;
  let lightningMaxJumps = 2;

  let parryDmg = 115;
  let parryBossDmg = 52;
  let parrySplits = 1;
  let parryBounces = 0;

  // Gentle baseline chamber progression (+14% per chamber cleared so early picks never stall)
  const chamberBase = Math.pow(1.14, Math.max(0, input.chamberIndex));
  melee *= chamberBase;
  fireDmg *= chamberBase;
  lightningDmg *= chamberBase;
  parryDmg *= chamberBase;
  parryBossDmg *= chamberBase;

  for (const id of input.boons) {
    const spec = BOON_MAP[id];
    const pwr = getBoonPowerMultiplier(input.boonLevels, input.boonRarities, id);
    const lvl = Math.max(1, input.boonLevels[id] ?? 1);

    // Every owned boon contributes a clean geometric might step to keep all channels surging upward!
    const universalStep = 1 + 0.14 * pwr;
    melee *= universalStep;
    fireDmg *= 1 + 0.12 * pwr;
    lightningDmg *= 1 + 0.12 * pwr;
    parryDmg *= 1 + 0.12 * pwr;
    parryBossDmg *= 1 + 0.12 * pwr;

    if (spec.aspect === 'pyro_waaagh') {
      fireUnlocked = true;
      fireDmg *= 1.48 * Math.pow(pwr, 0.72);
      if (id === 'magma_trail') fireRadius += 0.55 + (lvl - 1) * 0.35;
      else if (id === 'cinder_nova') fireRadius += 0.75 + (lvl - 1) * 0.4;
      else if (id === 'blazing_warcry') fireRadius += 0.65 + (lvl - 1) * 0.35;
      else fireRadius += 0.4 + (lvl - 1) * 0.25;
    } else if (spec.aspect === 'gork_thunder') {
      lightningUnlocked = true;
      lightningDmg *= 1.5 * Math.pow(pwr, 0.72);
      if (id === 'arc_surge') {
        lightningMinJumps += 1 + (lvl - 1);
        lightningMaxJumps += 3 + (lvl - 1);
      } else if (id === 'static_deflect') {
        lightningMinJumps += 1;
        lightningMaxJumps += 2 + (lvl - 1);
      } else {
        lightningMinJumps += 1;
        lightningMaxJumps += 1 + (lvl - 1);
      }
    } else if (spec.aspect === 'mork_kreep') {
      parryDmg *= 1.42 * Math.pow(pwr, 0.7);
      parryBossDmg *= 1.38 * Math.pow(pwr, 0.65);
      if (id === 'triple_split_deflect') {
        parrySplits += 2;
      } else if (id === 'backstab_butcher') {
        critMult = Math.max(critMult, 2.6);
        melee *= 1.25 * Math.pow(pwr, 0.5);
      } else if (id === 'phantom_edge') {
        melee *= 1.35 * Math.pow(pwr, 0.65);
      }
    } else if (spec.aspect === 'iron_crusher') {
      melee *= 1.44 * Math.pow(pwr, 0.72);
    } else if (spec.aspect === 'duo') {
      // Duo synergies massively compound BOTH their aspects (and scale further on War-Anvil Lv.2-3!)
      const duoLvlScale = Math.pow(1.36, lvl - 1);
      if (id === 'merciful_krump') {
        fireUnlocked = true;
        lightningUnlocked = true;
        fireDmg *= 1.75 * duoLvlScale;
        fireRadius += 0.7 + (lvl - 1) * 0.45;
        lightningDmg *= 1.75 * duoLvlScale;
        lightningMinJumps += 2 + (lvl - 1);
        lightningMaxJumps += 3 + (lvl - 1) * 2;
      } else if (id === 'rokkit_pinball') {
        parryBounces += 2 + (lvl - 1);
        parryDmg *= 1.7 * duoLvlScale;
        parryBossDmg *= 1.55 * duoLvlScale;
        melee *= 1.5 * duoLvlScale;
      } else if (id === 'god_blade_overdrive') {
        fireUnlocked = true;
        fireDmg *= 1.65 * duoLvlScale;
        fireRadius += 0.55 + (lvl - 1) * 0.4;
        melee *= 1.65 * duoLvlScale;
      } else if (id === 'thunder_quake') {
        lightningUnlocked = true;
        lightningDmg *= 1.7 * duoLvlScale;
        lightningMinJumps += 2 + (lvl - 1);
        lightningMaxJumps += 3 + (lvl - 1) * 2;
        melee *= 1.55 * duoLvlScale;
      } else if (id === 'tempest_blade') {
        lightningUnlocked = true;
        lightningDmg *= 1.65 * duoLvlScale;
        lightningMinJumps += 2 + (lvl - 1);
        lightningMaxJumps += 2 + (lvl - 1) * 2;
        parryDmg *= 1.65 * duoLvlScale;
        parryBossDmg *= 1.5 * duoLvlScale;
      } else if (id === 'molten_juggernaut') {
        fireUnlocked = true;
        fireDmg *= 1.7 * duoLvlScale;
        fireRadius += 0.8 + (lvl - 1) * 0.45;
        melee *= 1.6 * duoLvlScale;
      }
    } else if (spec.aspect === 'cursed') {
      if (id === 'blood_drunk') {
        melee *= 2.1;
        maxHp = Math.min(maxHp, 3);
        hp = Math.min(hp, 3);
      } else if (id === 'glass_berserker') {
        melee *= 1.65;
        fireDmg *= 1.65;
        lightningDmg *= 1.65;
        parryDmg *= 1.65;
        parryBossDmg *= 1.5;
      } else if (id === 'greed_choppa') {
        const scaleTier = Math.max(1, getChamberGoldScale(input.chamberIndex));
        const greedStacks = Math.min(4, Math.floor(input.teef / (100 * scaleTier)));
        melee *= 1.6 * (1 + greedStacks * 0.15);
      }
    }
  }

  return {
    hp,
    maxHp,
    meleeDmg: Math.round(melee),
    critMult: Number(critMult.toFixed(1)),
    fireUnlocked,
    fireDmg: fireUnlocked ? Math.round(fireDmg) : 0,
    fireRadius: fireUnlocked ? Number(Math.min(6.2, fireRadius).toFixed(1)) : 0,
    lightningUnlocked,
    lightningDmg: lightningUnlocked ? Math.round(lightningDmg) : 0,
    lightningMinJumps: lightningUnlocked ? lightningMinJumps : 0,
    lightningMaxJumps: lightningUnlocked ? lightningMaxJumps : 0,
    parryDmg: Math.round(parryDmg),
    parryBossDmg: Math.round(parryBossDmg),
    parrySplits,
    parryBounces,
  };
}

export function formatNum(n: number): string {
  if (n >= 10000) return `${(n / 1000).toFixed(1)}K`;
  if (n >= 1000) return n.toLocaleString();
  return String(Math.round(n));
}

export function getOwnedAspects(owned: readonly BoonId[]): Set<BoonAspect> {
  const aspects = new Set<BoonAspect>();
  for (const id of owned) {
    const spec = BOON_MAP[id];
    if (spec.aspect !== 'duo' && spec.aspect !== 'cursed') aspects.add(spec.aspect);
  }
  return aspects;
}

export function rollRarity(nextRand: () => number, guaranteeRareOrEpic = false): BoonRarity {
  const r = nextRand();
  if (guaranteeRareOrEpic) {
    return r < 0.55 ? 'epic' : 'rare';
  }
  if (r < 0.14) return 'epic';
  if (r < 0.44) return 'rare';
  return 'common';
}

export function rollDraftOptions(
  owned: readonly BoonId[],
  boonLevels: Partial<Record<BoonId, number>>,
  nextRand: () => number,
  opts?: { preferAspect?: BoonAspect | null; isElite?: boolean },
): DraftOption[] {
  const aspects = getOwnedAspects(owned);
  const preferAspect = opts?.preferAspect ?? null;
  const isElite = Boolean(opts?.isElite);

  const eligibleDuos: BoonId[] = [];
  const preferredCore: BoonId[] = [];
  const otherCore: BoonId[] = [];
  const cursedPool: BoonId[] = [];
  const upgradableOwned: BoonId[] = [];

  for (const b of BLITZ_BOONS) {
    if (owned.includes(b.id)) {
      if (b.aspect !== 'cursed' && (boonLevels[b.id] ?? 1) < 3) {
        upgradableOwned.push(b.id);
      }
      continue;
    }
    if (b.aspect === 'duo' && b.duoRequires) {
      if (aspects.has(b.duoRequires[0]) && aspects.has(b.duoRequires[1])) {
        eligibleDuos.push(b.id);
      }
    } else if (b.aspect === 'cursed') {
      cursedPool.push(b.id);
    } else if (b.aspect !== 'duo') {
      if (preferAspect && b.aspect === preferAspect) preferredCore.push(b.id);
      else otherCore.push(b.id);
    }
  }

  const picks: DraftOption[] = [];
  const used = new Set<BoonId>();

  const takeOne = (arr: BoonId[], rarityOverride?: BoonRarity, isUpgrade = false): boolean => {
    const avail = arr.filter((id) => !used.has(id));
    if (avail.length === 0) return false;
    const id = avail[Math.floor(nextRand() * avail.length)];
    if (!id) return false;
    used.add(id);
    const spec = BOON_MAP[id];
    const rarity: BoonRarity =
      rarityOverride ??
      (spec.aspect === 'duo'
        ? 'duo'
        : spec.aspect === 'cursed'
          ? 'cursed'
          : rollRarity(nextRand, isElite));
    picks.push({
      id,
      rarity,
      isUpgrade,
      nextLevel: isUpgrade ? (boonLevels[id] ?? 1) + 1 : 1,
    });
    return true;
  };

  if (eligibleDuos.length > 0) {
    takeOne(eligibleDuos, 'duo');
  }
  if (preferAspect && preferredCore.length > 0) {
    takeOne(preferredCore);
    if (picks.length < 2 && preferredCore.length > 1) takeOne(preferredCore);
  }
  if (picks.length < 3 && cursedPool.length > 0 && (isElite || nextRand() < 0.22)) {
    takeOne(cursedPool, 'cursed');
  }

  const fallbackCore = [...preferredCore, ...otherCore, ...eligibleDuos];
  while (picks.length < 3 && fallbackCore.some((id) => !used.has(id))) {
    takeOne(fallbackCore);
  }
  while (picks.length < 3 && upgradableOwned.some((id) => !used.has(id))) {
    takeOne(upgradableOwned, undefined, true);
  }

  return picks;
}

export function rollBoonChoices(owned: readonly BoonId[], nextRand: () => number): BoonId[] {
  return rollDraftOptions(owned, {}, nextRand).map((d) => d.id);
}
