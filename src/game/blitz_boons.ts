/**
 * 16 Core War-God Boons + 6 Emergent Duo Synergies + 3 High-Risk Cursed Boons for CHOPPA BLITZ.
 * Supports Rarity Tiers (Common / Rare / Epic / Duo / Cursed) and Lv.1 -> Lv.3 War-Anvil Upgrades!
 */
import type { BoonAspect, BoonId, BoonRarity, BoonSpec, DraftOption } from './blitz_types';

export const BLITZ_BOONS: readonly BoonSpec[] = [
  // GORK-THUNDER (Lightning -> X-Ray Skeleton Deaths!)
  {
    id: 'storm_wake',
    name: 'STORM WAKE',
    aspect: 'gork_thunder',
    color: '#38bdf8',
    tagLabel: 'GORK-THUNDER',
    summary: 'Every Swift Strike leaves a crackling lightning wake zapping nearby foes!',
  },
  {
    id: 'static_deflect',
    name: 'STATIC DEFLECT',
    aspect: 'gork_thunder',
    color: '#38bdf8',
    tagLabel: 'GORK-THUNDER',
    summary: 'Deflecting a bullet unleashes chain lightning into 2 nearby enemies!',
  },
  {
    id: 'overcharged_pips',
    name: 'OVERCHARGED PIPS',
    aspect: 'gork_thunder',
    color: '#38bdf8',
    tagLabel: 'GORK-THUNDER',
    summary: '+1 Max Dash Pip (4 Pips!) & +30% faster Dash Pip recharge speed!',
  },
  {
    id: 'arc_surge',
    name: 'ARC SURGE',
    aspect: 'gork_thunder',
    color: '#38bdf8',
    tagLabel: 'GORK-THUNDER',
    summary: 'Every 3rd Swift Strike calls down 2 thunderbolts onto random enemies!',
  },

  // MORK-KREEP (Execution & Deflect -> Bisect / Gib Crits!)
  {
    id: 'triple_split_deflect',
    name: 'TRIPLE-SPLIT DEFLECT',
    aspect: 'mork_kreep',
    color: '#4ade80',
    tagLabel: 'MORK-KREEP',
    summary: 'Every deflected bullet splits into 3 homing rokkits that hunt enemies & Bosses!',
  },
  {
    id: 'backstab_butcher',
    name: 'BACKSTAB BUTCHER',
    aspect: 'mork_kreep',
    color: '#4ade80',
    tagLabel: 'MORK-KREEP',
    summary: 'Flanking Shield-Wardens & 3x+ BLITZ multi-slices deal 2.5x MEGA-CRIT damage!',
  },
  {
    id: 'chronos_master',
    name: 'CHRONOS MASTER',
    aspect: 'mork_kreep',
    color: '#4ade80',
    tagLabel: 'MORK-KREEP',
    summary: '+60% Bullet-Time Focus capacity & +50% faster Focus recharge between slices!',
  },
  {
    id: 'phantom_edge',
    name: 'PHANTOM EDGE',
    aspect: 'mork_kreep',
    color: '#4ade80',
    tagLabel: 'MORK-KREEP',
    summary: '+28% longer Swift-Strike reach & wider Choppa cleave arc for easier multi-slices!',
  },

  // PYRO-WAAAGH (Inferno & Rage -> Flaming Skeleton Deaths!)
  {
    id: 'magma_trail',
    name: 'MAGMA WAKE',
    aspect: 'pyro_waaagh',
    color: '#f97316',
    tagLabel: 'PYRO-WAAAGH',
    summary: 'Your swipe path ignites into a 2.5s blazing fire line incinerating enemies!',
  },
  {
    id: 'cinder_nova',
    name: 'CINDER NOVA',
    aspect: 'pyro_waaagh',
    color: '#f97316',
    tagLabel: 'PYRO-WAAAGH',
    summary: 'Every kill explodes in a fiery nova that ALSO safely clears nearby Mines!',
  },
  {
    id: 'fury_furnace',
    name: 'FURY FURNACE',
    aspect: 'pyro_waaagh',
    color: '#f97316',
    tagLabel: 'PYRO-WAAAGH',
    summary: '+45% faster WAAAGH!! Rage buildup & +2.0s longer Dragonblade Overdrive!',
  },
  {
    id: 'blazing_warcry',
    name: 'BLAZING WARCRY',
    aspect: 'pyro_waaagh',
    color: '#f97316',
    tagLabel: 'PYRO-WAAAGH',
    summary: 'Activating WAAAGH!! erupts an arena-wide firestorm clearing all Mines & bullets!',
  },

  // IRON-CRUSHER (Wall-Slam & Impact -> Crater-Pancake Deaths!)
  {
    id: 'wall_slam_shockwave',
    name: 'WALL-SLAM CRUNCH',
    aspect: 'iron_crusher',
    color: '#facc15',
    tagLabel: 'IRON-CRUSHER',
    summary: 'Swiping through foes launches them into walls & pillars for massive crunch dmg!',
  },
  {
    id: 'iron_hide',
    name: 'IRON HIDE',
    aspect: 'iron_crusher',
    color: '#facc15',
    tagLabel: 'IRON-CRUSHER',
    summary: 'Gain +2 Max Hearts immediately and restore 2 Hearts right now!',
  },
  {
    id: 'aftershock_dive',
    name: 'AFTERSHOCK DIVE',
    aspect: 'iron_crusher',
    color: '#facc15',
    tagLabel: 'IRON-CRUSHER',
    summary: 'Landing after any Swift Strike erupts in a 2.9-tile stun shockwave!',
  },
  {
    id: 'titan_breaker',
    name: 'TITAN BREAKER',
    aspect: 'iron_crusher',
    color: '#facc15',
    tagLabel: 'IRON-CRUSHER',
    summary: '+35% bonus Choppa damage against Bosses, Elites & stunned foes!',
  },

  // 6 EMERGENT DUO SYNERGIES (Every Pair of War-God Aspects!)
  {
    id: 'merciful_krump',
    name: '★ MERCIFUL KRUMP',
    aspect: 'duo',
    duoRequires: ['gork_thunder', 'pyro_waaagh'],
    color: '#e879f9',
    tagLabel: 'DUO: THUNDER × PYRO',
    summary: 'Slices mark foes with DOOM-SPARK; any Deflect or Lightning detonates ALL marks!',
  },
  {
    id: 'rokkit_pinball',
    name: '★ ROKKIT PINBALL',
    aspect: 'duo',
    duoRequires: ['mork_kreep', 'iron_crusher'],
    color: '#e879f9',
    tagLabel: 'DUO: KREEP × CRUSHER',
    summary: 'Deflected bullets ricochet between enemies 2 extra times & crush shields!',
  },
  {
    id: 'god_blade_overdrive',
    name: '★ GOD-BLADE OVERDRIVE',
    aspect: 'duo',
    duoRequires: ['pyro_waaagh', 'mork_kreep'],
    color: '#e879f9',
    tagLabel: 'DUO: PYRO × KREEP',
    summary: 'Every 3x+ BLITZ multi-slice automatically triggers 1.8s of WAAAGH!! Dragonblade!',
  },
  {
    id: 'thunder_quake',
    name: '★ THUNDER QUAKE',
    aspect: 'duo',
    duoRequires: ['gork_thunder', 'iron_crusher'],
    color: '#e879f9',
    tagLabel: 'DUO: THUNDER × CRUSHER',
    summary: 'Wall-Slams & Aftershocks unleash chain lightning bolts across the arena!',
  },
  {
    id: 'tempest_blade',
    name: '★ TEMPEST BLADE',
    aspect: 'duo',
    duoRequires: ['gork_thunder', 'mork_kreep'],
    color: '#e879f9',
    tagLabel: 'DUO: THUNDER × KREEP',
    summary: 'Every Deflect refunds +2 Dash Pips & strikes the shooter with instant lightning!',
  },
  {
    id: 'molten_juggernaut',
    name: '★ MOLTEN JUGGERNAUT',
    aspect: 'duo',
    duoRequires: ['pyro_waaagh', 'iron_crusher'],
    color: '#e879f9',
    tagLabel: 'DUO: PYRO × CRUSHER',
    summary: 'Taking a hit erupts a massive revenge firestorm (160 dmg) & grants +40% Rage!',
  },

  // 3 HIGH-RISK / HIGH-REWARD CURSED BOONS
  {
    id: 'blood_drunk',
    name: '☠ BLOOD-DRUNK',
    aspect: 'cursed',
    color: '#f43f5e',
    tagLabel: 'CURSED BOON',
    summary: '+50% ALL Slash Damage & +1 Max Pip — CURSE: Max Hearts capped at 3!',
  },
  {
    id: 'glass_berserker',
    name: '☠ GLASS BERSERKER',
    aspect: 'cursed',
    color: '#f43f5e',
    tagLabel: 'CURSED BOON',
    summary: '+35% Teef & +13 bonus Rage per kill — CURSE: Mines & Bosses deal 2 Hearts!',
  },
  {
    id: 'greed_choppa',
    name: '☠ GREED CHOPPA',
    aspect: 'cursed',
    color: '#f43f5e',
    tagLabel: 'CURSED BOON',
    summary:
      '+50% Teef & +15% Slash Damage per 100 Teef held (max +60%) — CURSE: Costs 1 Heart now!',
  },
] as const;

export const BOON_MAP: Record<BoonId, BoonSpec> = Object.fromEntries(
  BLITZ_BOONS.map((b) => [b.id, b]),
) as Record<BoonId, BoonSpec>;

export const ASPECT_META: Record<BoonAspect, { name: string; color: string; short: string }> = {
  gork_thunder: { name: 'GORK-THUNDER', color: '#38bdf8', short: 'Lightning & Pips' },
  mork_kreep: { name: 'MORK-KREEP', color: '#4ade80', short: 'Deflects & Crits' },
  pyro_waaagh: { name: 'PYRO-WAAAGH', color: '#f97316', short: 'Inferno & Rage' },
  iron_crusher: { name: 'IRON-CRUSHER', color: '#facc15', short: 'Slams & Armor' },
};

export const RARITY_MULT: Record<BoonRarity, number> = {
  common: 1.0,
  rare: 1.25,
  epic: 1.55,
  duo: 1.0,
  cursed: 1.0,
};

export function getBoonPowerMultiplier(
  boonLevels: Partial<Record<BoonId, number>>,
  boonRarities: Partial<Record<BoonId, BoonRarity>>,
  id: BoonId,
): number {
  const lvl = Math.max(1, boonLevels[id] ?? 1);
  const rar = boonRarities[id] ?? 'common';
  return RARITY_MULT[rar] * (1 + (lvl - 1) * 0.28);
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

  // 1. Prioritize surfacing 1 unlocked Duo Synergy!
  if (eligibleDuos.length > 0) {
    takeOne(eligibleDuos, 'duo');
  }

  // 2. If player walked through a specific War-God Aspect Door, surface up to 2 from that Aspect!
  if (preferAspect && preferredCore.length > 0) {
    takeOne(preferredCore);
    if (picks.length < 2 && preferredCore.length > 1) takeOne(preferredCore);
  }

  // 3. Occasional Cursed Boon slot on Elite rooms or 20% roll (never forced!)
  if (picks.length < 3 && cursedPool.length > 0 && (isElite || nextRand() < 0.22)) {
    takeOne(cursedPool, 'cursed');
  }

  // 4. Fill remaining slots from remaining core, duos, or upgrades if pool exhausted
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
