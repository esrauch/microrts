/**
 * Persistent Reincarnation Altar Meta & Hero Candidate Draft for Space Orc Crusade.
 * Pure TypeScript with guarded `localStorage` so headless Node tests run cleanly.
 */
import { HERO_CLASSES, REINCARNATION_QUIRKS, WARBAND_SPECS } from './crusade_content';
import type { CrusadeMetaState, HeroClassId, RolledHeroCandidate } from './crusade_types';
import { createRng } from './rng';

export const CRUSADE_META_KEY = 'space_orc_crusade_meta_v1';

const ORC_FIRST_NAMES = [
  'Gorgutz',
  'Skarfang',
  'Brazgok',
  'Krak-Teef',
  'Zog-Iron',
  'Maw-Rippa',
  'Thrag-Boom',
  'Grim-Lug',
  'Snaggle-Wrench',
  'Vrak-Skull',
  'Dakka-Dan',
  'Ruk-Jaw',
] as const;

const ORC_EPITHETS = [
  'da Loud',
  'da Un-Flat',
  'da Twice-Dropped',
  'da Shiny-Hater',
  'da Duct-Taped',
  'da Purple-ish',
  'da Boom-Bringa',
  'da Ankle-Bita',
] as const;

export function createDefaultCrusadeMeta(): CrusadeMetaState {
  return {
    glory: 0,
    unlockedClasses: ['megaboss', 'kommando'],
    unlockedWarband: ['choppa', 'shoota'],
    rerollsLevel: 0,
    popCapLevel: 0,
    startScrapLevel: 0,
    salvageLevel: 0,
    favorLevel: 0,
    highestTier: 0,
    selectedTier: 0,
    muted: false,
    totalRuns: 0,
    totalWins: 0,
    totalDeaths: 0,
  };
}

export function loadCrusadeMeta(): CrusadeMetaState {
  const base = createDefaultCrusadeMeta();
  if (typeof localStorage === 'undefined') return base;
  try {
    const raw = localStorage.getItem(CRUSADE_META_KEY);
    if (!raw) return base;
    const p = JSON.parse(raw) as Partial<CrusadeMetaState>;
    const validClasses: HeroClassId[] = ['megaboss', 'kommando', 'scrapmek'];
    const validWarband: ('choppa' | 'shoota' | 'burna' | 'buggy')[] = [
      'choppa',
      'shoota',
      'burna',
      'buggy',
    ];
    const unlockedClasses = Array.isArray(p.unlockedClasses)
      ? Array.from(
          new Set([
            ...base.unlockedClasses,
            ...p.unlockedClasses.filter((c): c is HeroClassId =>
              validClasses.includes(c as HeroClassId),
            ),
          ]),
        )
      : base.unlockedClasses;
    const unlockedWarband = Array.isArray(p.unlockedWarband)
      ? Array.from(
          new Set([
            ...base.unlockedWarband,
            ...p.unlockedWarband.filter((w): w is 'choppa' | 'shoota' | 'burna' | 'buggy' =>
              validWarband.includes(w as 'choppa' | 'shoota' | 'burna' | 'buggy'),
            ),
          ]),
        )
      : base.unlockedWarband;
    const highestTier = Math.max(0, Math.min(5, Math.floor(p.highestTier ?? 0)));
    const selectedTier = Math.max(0, Math.min(highestTier, Math.floor(p.selectedTier ?? 0)));
    return {
      glory: Math.max(0, Math.floor(p.glory ?? 0)),
      unlockedClasses,
      unlockedWarband,
      rerollsLevel: Math.max(0, Math.min(2, Math.floor(p.rerollsLevel ?? 0))),
      popCapLevel: Math.max(0, Math.min(2, Math.floor(p.popCapLevel ?? 0))),
      startScrapLevel: Math.max(0, Math.min(3, Math.floor(p.startScrapLevel ?? 0))),
      salvageLevel: Math.max(0, Math.min(3, Math.floor(p.salvageLevel ?? 0))),
      favorLevel: Math.max(0, Math.min(2, Math.floor(p.favorLevel ?? 0))),
      highestTier,
      selectedTier,
      muted: Boolean(p.muted),
      totalRuns: Math.max(0, Math.floor(p.totalRuns ?? 0)),
      totalWins: Math.max(0, Math.floor(p.totalWins ?? 0)),
      totalDeaths: Math.max(0, Math.floor(p.totalDeaths ?? 0)),
    };
  } catch {
    return base;
  }
}

export function saveCrusadeMeta(meta: CrusadeMetaState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(CRUSADE_META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota / privacy errors cleanly.
  }
}

export function getAltarRerolls(meta: CrusadeMetaState): number {
  return 1 + Math.min(2, Math.max(0, meta.rerollsLevel));
}

export function getBaseWarbandPopCap(meta: CrusadeMetaState): number {
  return 8 + Math.min(2, Math.max(0, meta.popCapLevel)) * 2;
}

export function getStartingScrap(meta: CrusadeMetaState): number {
  return 30 + Math.min(3, Math.max(0, meta.startScrapLevel)) * 20;
}

export function getGlorySalvageRatio(meta: CrusadeMetaState): number {
  return 0.4 + Math.min(3, Math.max(0, meta.salvageLevel)) * 0.1;
}

export function getActiveFavorLevel(meta: CrusadeMetaState, tier: number): number {
  const tierCap = Math.min(2, Math.max(1, Math.floor(tier) + 1));
  return Math.min(meta.favorLevel, tierCap);
}

export function rollHeroCandidates(meta: CrusadeMetaState, seed: number): RolledHeroCandidate[] {
  const rng = createRng(seed);
  const pool = meta.unlockedClasses.length > 0 ? meta.unlockedClasses : (['megaboss'] as const);
  const usedNames = new Set<string>();
  const usedQuirks = new Set<string>();
  const out: RolledHeroCandidate[] = [];

  for (let i = 0; i < 3; i++) {
    // Guarantee variety across unlocked classes on slots 0, 1, 2
    const classId: HeroClassId =
      i < pool.length
        ? (pool[(i + rng.int(pool.length)) % pool.length] ?? 'megaboss')
        : (pool[rng.int(pool.length)] ?? 'megaboss');

    // Distinct classes for the first N slots when possible
    let pickedClass = classId;
    const chosenClasses = new Set(out.map((c) => c.classId));
    if (chosenClasses.has(pickedClass) && chosenClasses.size < pool.length) {
      const missing = pool.find((c) => !chosenClasses.has(c));
      if (missing) pickedClass = missing;
    }

    const fallbackQuirk = REINCARNATION_QUIRKS[0];
    if (!fallbackQuirk) throw new Error('REINCARNATION_QUIRKS must not be empty');
    let quirk = REINCARNATION_QUIRKS[rng.int(REINCARNATION_QUIRKS.length)] ?? fallbackQuirk;
    for (let attempt = 0; attempt < 10; attempt++) {
      const q = REINCARNATION_QUIRKS[rng.int(REINCARNATION_QUIRKS.length)] ?? fallbackQuirk;
      if (!usedQuirks.has(q.id)) {
        quirk = q;
        usedQuirks.add(q.id);
        break;
      }
    }

    let fullName = 'Gorgutz da Loud';
    for (let attempt = 0; attempt < 12; attempt++) {
      const fn = ORC_FIRST_NAMES[rng.int(ORC_FIRST_NAMES.length)] ?? 'Gorgutz';
      const ep = ORC_EPITHETS[rng.int(ORC_EPITHETS.length)] ?? 'da Loud';
      const candidate = `${fn} ${ep}`;
      if (!usedNames.has(candidate)) {
        fullName = candidate;
        usedNames.add(candidate);
        break;
      }
    }

    out.push({
      classId: pickedClass,
      name: fullName,
      quirk,
      seed: 1 + rng.int(999_998),
    });
  }

  return out;
}

export type AltarUpgradeId =
  | 'unlock_scrapmek'
  | 'unlock_burna'
  | 'unlock_buggy'
  | 'upgrade_rerolls'
  | 'upgrade_popcap'
  | 'upgrade_start_scrap'
  | 'upgrade_salvage'
  | 'upgrade_favor';

export interface AltarUpgradeInfo {
  readonly id: AltarUpgradeId;
  readonly name: string;
  readonly desc: string;
  readonly cost: number;
  readonly purchased: boolean;
  readonly levelText: string;
}

export function listAltarUpgrades(meta: CrusadeMetaState): AltarUpgradeInfo[] {
  const mek = HERO_CLASSES.find((h) => h.id === 'scrapmek') ?? HERO_CLASSES[0];
  const burna = WARBAND_SPECS.find((w) => w.kind === 'burna') ?? WARBAND_SPECS[0];
  const buggy = WARBAND_SPECS.find((w) => w.kind === 'buggy') ?? WARBAND_SPECS[0];
  if (!mek || !burna || !buggy) throw new Error('Missing Crusade catalog entries');
  const mekUnlocked = meta.unlockedClasses.includes('scrapmek');
  const burnaUnlocked = meta.unlockedWarband.includes('burna');
  const buggyUnlocked = meta.unlockedWarband.includes('buggy');

  return [
    {
      id: 'unlock_scrapmek',
      name: `Hero Class: ${mek.name}`,
      desc: `${mek.title} — ${mek.playstyle}`,
      cost: mek.unlockCost,
      purchased: mekUnlocked,
      levelText: mekUnlocked ? 'UNLOCKED' : `${mek.unlockCost} GLORY`,
    },
    {
      id: 'unlock_burna',
      name: `Warband Unit: ${burna.name}`,
      desc: burna.role,
      cost: burna.unlockCost,
      purchased: burnaUnlocked,
      levelText: burnaUnlocked ? 'UNLOCKED' : `${burna.unlockCost} GLORY`,
    },
    {
      id: 'unlock_buggy',
      name: `Warband Ride: ${buggy.name}`,
      desc: buggy.role,
      cost: buggy.unlockCost,
      purchased: buggyUnlocked,
      levelText: buggyUnlocked ? 'UNLOCKED' : `${buggy.unlockCost} GLORY`,
    },
    {
      id: 'upgrade_popcap',
      name: 'Bigger Warband Cap',
      desc: '+2 Max Warband Pop Cap (8 → 10 → 12 Boyz).',
      cost: 90 + meta.popCapLevel * 85,
      purchased: meta.popCapLevel >= 2,
      levelText:
        meta.popCapLevel >= 2
          ? 'MAX (12 POP)'
          : `LV ${meta.popCapLevel}/2 (${getBaseWarbandPopCap(meta)})`,
    },
    {
      id: 'upgrade_start_scrap',
      name: 'Starting Scrap Stash',
      desc: '+20 starting Scrap per mission for instant Boyz drops.',
      cost: 70 + meta.startScrapLevel * 60,
      purchased: meta.startScrapLevel >= 3,
      levelText:
        meta.startScrapLevel >= 3
          ? 'MAX (+60⚙)'
          : `LV ${meta.startScrapLevel}/3 (${getStartingScrap(meta)}⚙)`,
    },
    {
      id: 'upgrade_rerolls',
      name: 'Soul Rerolls',
      desc: '+1 Reincarnation Draft reroll per Crusade (max 3).',
      cost: 65 + meta.rerollsLevel * 65,
      purchased: meta.rerollsLevel >= 2,
      levelText: meta.rerollsLevel >= 2 ? 'MAX (3/run)' : `LV ${meta.rerollsLevel}/2`,
    },
    {
      id: 'upgrade_salvage',
      name: 'Glory Salvage',
      desc: '+10% Glory kept on splat (40% → 70%).',
      cost: 60 + meta.salvageLevel * 55,
      purchased: meta.salvageLevel >= 3,
      levelText:
        meta.salvageLevel >= 3
          ? 'MAX (70%)'
          : `LV ${meta.salvageLevel}/3 (${Math.round(getGlorySalvageRatio(meta) * 100)}%)`,
    },
    {
      id: 'upgrade_favor',
      name: 'War-God Favor (Tier-Capped)',
      desc: '+12% Calldown recharge & +1.5 Rally aura (Capped LV1 on T0, LV2 on T1+).',
      cost: 100 + meta.favorLevel * 110,
      purchased: meta.favorLevel >= 2,
      levelText: meta.favorLevel >= 2 ? 'MAX LV2' : `LV ${meta.favorLevel}/2`,
    },
  ];
}

export function buyAltarUpgrade(meta: CrusadeMetaState, id: AltarUpgradeId): boolean {
  const item = listAltarUpgrades(meta).find((u) => u.id === id);
  if (!item || item.purchased || meta.glory < item.cost) return false;
  meta.glory -= item.cost;
  if (id === 'unlock_scrapmek') {
    if (!meta.unlockedClasses.includes('scrapmek')) meta.unlockedClasses.push('scrapmek');
  } else if (id === 'unlock_burna') {
    if (!meta.unlockedWarband.includes('burna')) meta.unlockedWarband.push('burna');
  } else if (id === 'unlock_buggy') {
    if (!meta.unlockedWarband.includes('buggy')) meta.unlockedWarband.push('buggy');
  } else if (id === 'upgrade_rerolls') {
    meta.rerollsLevel = Math.min(2, meta.rerollsLevel + 1);
  } else if (id === 'upgrade_popcap') {
    meta.popCapLevel = Math.min(2, meta.popCapLevel + 1);
  } else if (id === 'upgrade_start_scrap') {
    meta.startScrapLevel = Math.min(3, meta.startScrapLevel + 1);
  } else if (id === 'upgrade_salvage') {
    meta.salvageLevel = Math.min(3, meta.salvageLevel + 1);
  } else if (id === 'upgrade_favor') {
    meta.favorLevel = Math.min(2, meta.favorLevel + 1);
  }
  saveCrusadeMeta(meta);
  return true;
}

export function bankCrusadeResult(
  meta: CrusadeMetaState,
  gloryPot: number,
  wonCrusade: boolean,
  tier: number,
): number {
  const ratio = wonCrusade ? 1.0 : getGlorySalvageRatio(meta);
  const banked = Math.max(wonCrusade ? 60 : 15, Math.round(gloryPot * ratio));
  meta.glory += banked;
  meta.totalRuns += 1;
  if (wonCrusade) {
    meta.totalWins += 1;
    if (!meta.unlockedClasses.includes('scrapmek')) {
      meta.unlockedClasses.push('scrapmek');
    }
    if (tier >= meta.highestTier) {
      meta.highestTier = Math.min(5, tier + 1);
    }
  } else {
    meta.totalDeaths += 1;
  }
  saveCrusadeMeta(meta);
  return banked;
}
