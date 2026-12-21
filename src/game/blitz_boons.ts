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
  // ⚡ BOLT (Chain Lightning — jumps M–N enemies on every swipe!)
  {
    id: 'storm_wake',
    name: 'SWIPE BOLT',
    aspect: 'gork_thunder',
    color: '#38bdf8',
    tagLabel: '⚡ BOLT',
    summary: 'Swipes arc Chain Lightning to nearby foes.',
  },
  {
    id: 'static_deflect',
    name: 'PARRY BOLT',
    aspect: 'gork_thunder',
    color: '#38bdf8',
    tagLabel: '⚡ BOLT',
    summary: 'Every Parry fires an extra Chain Lightning.',
  },
  {
    id: 'overcharged_pips',
    name: 'OVERCHARGED PIP',
    aspect: 'gork_thunder',
    color: '#38bdf8',
    tagLabel: '⚡ BOLT',
    summary: '+1 Max Dash Pip (4) & +30% faster recharge.',
  },
  {
    id: 'arc_surge',
    name: 'DOUBLE ARC',
    aspect: 'gork_thunder',
    color: '#38bdf8',
    tagLabel: '⚡ BOLT',
    summary: 'Every 2nd swipe fires a 2nd Lightning chain.',
  },

  // 🛡 PARRY & ⚔ PRECISION
  {
    id: 'triple_split_deflect',
    name: 'TRIPLE PARRY',
    aspect: 'mork_kreep',
    color: '#4ade80',
    tagLabel: '🛡 PARRY',
    summary: 'Parried shots split into 3 homing rokkits.',
  },
  {
    id: 'backstab_butcher',
    name: 'BACKSTAB CRIT',
    aspect: 'mork_kreep',
    color: '#4ade80',
    tagLabel: '⚔ MELEE',
    summary: 'Backstabs & 3x Blitz deal 2.5x Crit damage.',
  },
  {
    id: 'chronos_master',
    name: 'BULLET-TIME',
    aspect: 'mork_kreep',
    color: '#4ade80',
    tagLabel: '🛡 PARRY',
    summary: '+60% Slow-Mo Focus & +50% faster recharge.',
  },
  {
    id: 'phantom_edge',
    name: 'LONG BLADE',
    aspect: 'mork_kreep',
    color: '#4ade80',
    tagLabel: '⚔ MELEE',
    summary: '+28% longer slash reach & wider cleave.',
  },

  // 🔥 FIRE (Always AoE — burning swipe trail + fiery kill blast!)
  {
    id: 'magma_trail',
    name: 'BLAZE TRAIL',
    aspect: 'pyro_waaagh',
    color: '#f97316',
    tagLabel: '🔥 FIRE',
    summary: 'Swipes leave a burning AoE Fire Trail.',
  },
  {
    id: 'cinder_nova',
    name: 'KILL NOVA',
    aspect: 'pyro_waaagh',
    color: '#f97316',
    tagLabel: '🔥 FIRE',
    summary: 'Kills erupt in Fire AoE & destroy Mines.',
  },
  {
    id: 'fury_furnace',
    name: 'SOLAR TRAIL',
    aspect: 'pyro_waaagh',
    color: '#f97316',
    tagLabel: '🔥 FIRE',
    summary: '+50% longer burning Fire Trails & wider AoE.',
  },
  {
    id: 'blazing_warcry',
    name: 'PARRY BLAST',
    aspect: 'pyro_waaagh',
    color: '#f97316',
    tagLabel: '🔥 FIRE',
    summary: 'Every Parry erupts a huge Fire AoE blast.',
  },

  // ⚔ MELEE & ♥ HEARTS
  {
    id: 'wall_slam_shockwave',
    name: 'WALL SLAM',
    aspect: 'iron_crusher',
    color: '#facc15',
    tagLabel: '⚔ MELEE',
    summary: 'Swipes slam foes into walls for 2x damage.',
  },
  {
    id: 'iron_hide',
    name: 'IRON HIDE',
    aspect: 'iron_crusher',
    color: '#facc15',
    tagLabel: '♥ HP · ⚔',
    summary: 'Gain +2 Max Hearts & restore +2 Hearts.',
  },
  {
    id: 'aftershock_dive',
    name: 'LANDING SLAM',
    aspect: 'iron_crusher',
    color: '#facc15',
    tagLabel: '⚔ MELEE',
    summary: 'Landing unleashes a stun shockwave.',
  },
  {
    id: 'titan_breaker',
    name: 'BOSS SLAYER',
    aspect: 'iron_crusher',
    color: '#facc15',
    tagLabel: '⚔ MELEE',
    summary: '+35% bonus Melee vs Bosses & Elites.',
  },

  // ★ 6 DUO SYNERGIES (Pair 2 exact channels!)
  {
    id: 'merciful_krump',
    name: '★ MERCIFUL KRUMP',
    aspect: 'duo',
    duoRequires: ['gork_thunder', 'pyro_waaagh'],
    color: '#e879f9',
    tagLabel: 'DUO · ⚡×🔥',
    summary: 'Lightning detonates Fire marks on foes.',
  },
  {
    id: 'rokkit_pinball',
    name: '★ ROKKIT PINBALL',
    aspect: 'duo',
    duoRequires: ['mork_kreep', 'iron_crusher'],
    color: '#e879f9',
    tagLabel: 'DUO · 🛡×⚔',
    summary: 'Parried shots ricochet +2 extra times.',
  },
  {
    id: 'god_blade_overdrive',
    name: '★ GOD-BLADE',
    aspect: 'duo',
    duoRequires: ['pyro_waaagh', 'mork_kreep'],
    color: '#e879f9',
    tagLabel: 'DUO · 🔥×⚔',
    summary: '3x Blitz erupts a Fire Nova & refills all Pips.',
  },
  {
    id: 'thunder_quake',
    name: '★ THUNDER QUAKE',
    aspect: 'duo',
    duoRequires: ['gork_thunder', 'iron_crusher'],
    color: '#e879f9',
    tagLabel: 'DUO · ⚡×⚔',
    summary: 'Wall-Slams & Landings fire Chain Lightning.',
  },
  {
    id: 'tempest_blade',
    name: '★ TEMPEST BLADE',
    aspect: 'duo',
    duoRequires: ['gork_thunder', 'mork_kreep'],
    color: '#e879f9',
    tagLabel: 'DUO · ⚡×🛡',
    summary: 'Parries refund +2 Pips & fire Chain Lightning.',
  },
  {
    id: 'molten_juggernaut',
    name: '★ MOLTEN REVENGE',
    aspect: 'duo',
    duoRequires: ['pyro_waaagh', 'iron_crusher'],
    color: '#e879f9',
    tagLabel: 'DUO · 🔥×⚔',
    summary: 'Taking a hit erupts a Fire Revenge Nova.',
  },

  // ☠ 3 CURSED BOONS (High Reward + Clear Curse!)
  {
    id: 'blood_drunk',
    name: '☠ BLOOD-DRUNK',
    aspect: 'cursed',
    color: '#f43f5e',
    tagLabel: 'CURSED',
    summary: '+1 Max Pip · CURSE: Max Hearts capped at 3.',
  },
  {
    id: 'glass_berserker',
    name: '☠ GLASS CANNON',
    aspect: 'cursed',
    color: '#f43f5e',
    tagLabel: 'CURSED',
    summary: '+35% Teef & All Dmg · CURSE: Bosses/Mines deal 2 ♥.',
  },
  {
    id: 'greed_choppa',
    name: '☠ GREED CHOPPA',
    aspect: 'cursed',
    color: '#f43f5e',
    tagLabel: 'CURSED',
    summary: '+50% Teef & Melee grows with Teef · CURSE: Lose 1 ♥.',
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
  rare: 1.16,
  epic: 1.32,
  duo: 1.35,
  cursed: 1.0,
};

/** Per-chamber geometric gold & shop price curve (~1.30x per chamber -> ~18x by Boss 3) */
export function getChamberGoldScale(chamberIndex: number): number {
  return Math.pow(1.3, Math.max(0, chamberIndex));
}

/** Per-chamber geometric Enemy/Boss HP curve (~1.43x per chamber -> ~4.2x per Biome!) */
export function getChamberHpScale(chamberIndex: number): number {
  return Math.pow(1.43, Math.max(0, chamberIndex));
}

export function getBoonPowerMultiplier(
  boonLevels: Partial<Record<BoonId, number>>,
  boonRarities: Partial<Record<BoonId, BoonRarity>>,
  id: BoonId,
): number {
  const lvl = Math.max(1, boonLevels[id] ?? 1);
  const rar = boonRarities[id] ?? 'common';
  return RARITY_MULT[rar] * (1 + (lvl - 1) * 0.25);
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

  // Clean per-chamber baseline (+13% per chamber) while each Boon ONLY grows its own channel!
  const chamberBase = Math.pow(1.13, Math.max(0, input.chamberIndex));
  melee *= chamberBase;
  fireDmg *= chamberBase;
  lightningDmg *= chamberBase;
  parryDmg *= chamberBase;
  parryBossDmg *= chamberBase;

  for (const id of input.boons) {
    const spec = BOON_MAP[id];
    const lvl = Math.max(1, input.boonLevels[id] ?? 1);

    // One boon = one clear channel multiplier (and Lv.2-3 upgrades cleanly add +28% per level!)
    const rarMult = RARITY_MULT[input.boonRarities[id] ?? 'common'];
    const lvlScale = Math.pow(1.28, lvl - 1);
    const channelStep = (1.34 + 0.16 * (rarMult - 1)) * lvlScale;
    const meleeStep = (1.28 + 0.14 * (rarMult - 1)) * Math.pow(1.24, lvl - 1);

    if (spec.aspect === 'pyro_waaagh') {
      fireUnlocked = true;
      fireDmg *= channelStep;
      if (id === 'magma_trail') fireRadius += 0.5 + (lvl - 1) * 0.3;
      else if (id === 'cinder_nova') fireRadius += 0.65 + (lvl - 1) * 0.35;
      else if (id === 'blazing_warcry') fireRadius += 0.55 + (lvl - 1) * 0.3;
      else fireRadius += 0.35 + (lvl - 1) * 0.25;
    } else if (spec.aspect === 'gork_thunder') {
      lightningUnlocked = true;
      lightningDmg *= channelStep;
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
    } else if (spec.aspect === 'iron_crusher') {
      melee *= meleeStep;
    } else if (spec.aspect === 'mork_kreep') {
      if (id === 'backstab_butcher') {
        critMult = Math.max(critMult, 2.5);
        melee *= meleeStep;
      } else if (id === 'phantom_edge') {
        melee *= meleeStep;
      } else {
        parryDmg *= channelStep;
        parryBossDmg *= channelStep * 0.96;
        if (id === 'triple_split_deflect') {
          parrySplits += 2;
        }
      }
    } else if (spec.aspect === 'duo') {
      // Duo synergies clearly multiply their exact 2 paired channels!
      const duoStep = 1.44 * (1 + (lvl - 1) * 0.2);
      if (id === 'merciful_krump') {
        fireUnlocked = true;
        lightningUnlocked = true;
        fireDmg *= duoStep;
        fireRadius += 0.6 + (lvl - 1) * 0.4;
        lightningDmg *= duoStep;
        lightningMinJumps += 2 + (lvl - 1);
        lightningMaxJumps += 3 + (lvl - 1) * 2;
      } else if (id === 'rokkit_pinball') {
        parryBounces += 2 + (lvl - 1);
        parryDmg *= duoStep;
        parryBossDmg *= duoStep * 0.95;
        melee *= duoStep * 0.92;
      } else if (id === 'god_blade_overdrive') {
        fireUnlocked = true;
        fireDmg *= duoStep;
        fireRadius += 0.5 + (lvl - 1) * 0.35;
        melee *= duoStep * 0.92;
      } else if (id === 'thunder_quake') {
        lightningUnlocked = true;
        lightningDmg *= duoStep;
        lightningMinJumps += 2 + (lvl - 1);
        lightningMaxJumps += 3 + (lvl - 1) * 2;
        melee *= duoStep * 0.92;
      } else if (id === 'tempest_blade') {
        lightningUnlocked = true;
        lightningDmg *= duoStep;
        lightningMinJumps += 2 + (lvl - 1);
        lightningMaxJumps += 2 + (lvl - 1) * 2;
        parryDmg *= duoStep;
        parryBossDmg *= duoStep * 0.95;
      } else if (id === 'molten_juggernaut') {
        fireUnlocked = true;
        fireDmg *= duoStep;
        fireRadius += 0.65 + (lvl - 1) * 0.4;
        melee *= duoStep * 0.92;
      }
    } else if (spec.aspect === 'cursed') {
      if (id === 'blood_drunk') {
        melee *= 1.55;
        maxHp = Math.min(maxHp, 3);
        hp = Math.min(hp, 3);
      } else if (id === 'glass_berserker') {
        melee *= 1.38;
        fireDmg *= 1.38;
        lightningDmg *= 1.38;
        parryDmg *= 1.38;
        parryBossDmg *= 1.3;
      } else if (id === 'greed_choppa') {
        const scaleTier = Math.max(1, getChamberGoldScale(input.chamberIndex));
        const greedStacks = Math.min(4, Math.floor(input.teef / (120 * scaleTier)));
        melee *= 1.28 * (1 + greedStacks * 0.08);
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
