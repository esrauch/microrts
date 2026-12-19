/**
 * Persistent Reincarnation Altar Meta, Hero Candidate Draft & Between-Mission Auto-Save.
 * Pure TypeScript with guarded `localStorage` so headless Node tests run cleanly.
 */
import { HERO_CLASSES, REINCARNATION_QUIRKS, WARBAND_SPECS } from './crusade_content';
import type {
  BlessingId,
  CrusadeMetaState,
  CrusadeMissionIndex,
  CrusadeRunState,
  CrusadeSaveCheckpoint,
  HeroClassId,
  RolledHeroCandidate,
  TrainableUnitKind,
} from './crusade_types';
import { createRng } from './rng';

export const CRUSADE_META_KEY = 'space_orc_crusade_meta_v1';
export const CRUSADE_RUN_SAVE_KEY = 'space_orc_crusade_run_v1';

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

const VALID_CLASSES: readonly HeroClassId[] = ['megaboss', 'kommando', 'scrapmek'];
const VALID_WARBAND: readonly TrainableUnitKind[] = [
  'choppa',
  'shoota',
  'burna',
  'buggy',
  'meganob',
  'battlewagon',
];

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
    const unlockedClasses = Array.isArray(p.unlockedClasses)
      ? Array.from(
          new Set([
            ...base.unlockedClasses,
            ...p.unlockedClasses.filter((c): c is HeroClassId =>
              VALID_CLASSES.includes(c as HeroClassId),
            ),
          ]),
        )
      : base.unlockedClasses;
    const unlockedWarband = Array.isArray(p.unlockedWarband)
      ? Array.from(
          new Set([
            ...base.unlockedWarband,
            ...p.unlockedWarband.filter((w): w is TrainableUnitKind =>
              VALID_WARBAND.includes(w as TrainableUnitKind),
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

export function saveCrusadeCheckpoint(
  run: CrusadeRunState,
  nextMissionIndex?: CrusadeMissionIndex,
): void {
  if (typeof localStorage === 'undefined') return;
  if (!run.heroCandidate) return;
  const idx = nextMissionIndex ?? run.missionIndex;
  const snap: CrusadeSaveCheckpoint = {
    seed: run.seed,
    tier: run.tier,
    actIndex: run.actIndex,
    missionIndex: idx,
    heroCandidate: run.heroCandidate,
    blessings: [...run.blessings],
    gloryPot: run.gloryPot,
    totalTime: run.totalTime,
    kills: run.kills,
    outpostsCaptured: run.outpostsCaptured,
    cagesFreed: run.cagesFreed,
  };
  try {
    localStorage.setItem(CRUSADE_RUN_SAVE_KEY, JSON.stringify(snap));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export function loadCrusadeCheckpoint(): CrusadeSaveCheckpoint | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CRUSADE_RUN_SAVE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<CrusadeSaveCheckpoint>;
    if (
      typeof p.seed !== 'number' ||
      typeof p.missionIndex !== 'number' ||
      p.missionIndex < 0 ||
      p.missionIndex > 9 ||
      !p.heroCandidate ||
      !VALID_CLASSES.includes(p.heroCandidate.classId)
    ) {
      return null;
    }
    return {
      seed: p.seed,
      tier: Math.max(0, Math.min(5, Math.floor(p.tier ?? 0))),
      missionIndex: Math.floor(p.missionIndex) as CrusadeMissionIndex,
      heroCandidate: p.heroCandidate,
      blessings: Array.isArray(p.blessings) ? (p.blessings as BlessingId[]) : [],
      gloryPot: Math.max(0, Math.floor(p.gloryPot ?? 0)),
      totalTime: Math.max(0, Number(p.totalTime ?? 0)),
      kills: Math.max(0, Math.floor(p.kills ?? 0)),
      outpostsCaptured: Math.max(0, Math.floor(p.outpostsCaptured ?? 0)),
      cagesFreed: Math.max(0, Math.floor(p.cagesFreed ?? 0)),
    };
  } catch {
    return null;
  }
}

export function clearCrusadeCheckpoint(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(CRUSADE_RUN_SAVE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export function getAltarRerolls(meta: CrusadeMetaState): number {
  return 1 + Math.min(2, Math.max(0, meta.rerollsLevel));
}

export function getBaseWarbandPopCap(meta: CrusadeMetaState): number {
  return 10 + Math.min(2, Math.max(0, meta.popCapLevel)) * 2;
}

export function getStartingScrap(meta: CrusadeMetaState): number {
  return 75 + Math.min(3, Math.max(0, meta.startScrapLevel)) * 25;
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
    const classId: HeroClassId =
      i < pool.length
        ? (pool[(i + rng.int(pool.length)) % pool.length] ?? 'megaboss')
        : (pool[rng.int(pool.length)] ?? 'megaboss');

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
  | 'unlock_meganob'
  | 'unlock_battlewagon'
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
  const meganob = WARBAND_SPECS.find((w) => w.kind === 'meganob') ?? WARBAND_SPECS[0];
  const wagon = WARBAND_SPECS.find((w) => w.kind === 'battlewagon') ?? WARBAND_SPECS[0];
  if (!mek || !burna || !buggy || !meganob || !wagon) {
    throw new Error('Missing Crusade catalog entries');
  }
  const mekUnlocked = meta.unlockedClasses.includes('scrapmek');
  const burnaUnlocked = meta.unlockedWarband.includes('burna');
  const buggyUnlocked = meta.unlockedWarband.includes('buggy');
  const nobUnlocked = meta.unlockedWarband.includes('meganob');
  const wagonUnlocked = meta.unlockedWarband.includes('battlewagon');

  const rerollCosts = [80, 140];
  const popCosts = [90, 170];
  const scrapCosts = [70, 120, 190];
  const salvageCosts = [75, 130, 200];
  const favorCosts = [120, 220];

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
      name: `T2 Unit: ${burna.name}`,
      desc: burna.role,
      cost: burna.unlockCost,
      purchased: burnaUnlocked,
      levelText: burnaUnlocked ? 'UNLOCKED' : `${burna.unlockCost} GLORY`,
    },
    {
      id: 'unlock_buggy',
      name: `T2 Ride: ${buggy.name}`,
      desc: buggy.role,
      cost: buggy.unlockCost,
      purchased: buggyUnlocked,
      levelText: buggyUnlocked ? 'UNLOCKED' : `${buggy.unlockCost} GLORY`,
    },
    {
      id: 'unlock_meganob',
      name: `T3 Elite: ${meganob.name}`,
      desc: meganob.role,
      cost: meganob.unlockCost,
      purchased: nobUnlocked,
      levelText: nobUnlocked ? 'UNLOCKED' : `${meganob.unlockCost} GLORY`,
    },
    {
      id: 'unlock_battlewagon',
      name: `T3 Siege Rig: ${wagon.name}`,
      desc: wagon.role,
      cost: wagon.unlockCost,
      purchased: wagonUnlocked,
      levelText: wagonUnlocked ? 'UNLOCKED' : `${wagon.unlockCost} GLORY`,
    },
    {
      id: 'upgrade_rerolls',
      name: 'Reincarnation Rerolls',
      desc: '+1 Hero Draft reroll per Crusade (max Lv 2)',
      cost: rerollCosts[meta.rerollsLevel] ?? 999,
      purchased: meta.rerollsLevel >= 2,
      levelText: `LV ${meta.rerollsLevel}/2`,
    },
    {
      id: 'upgrade_popcap',
      name: 'War-Camp Base Pop Cap',
      desc: '+2 starting Pop Cap before Waaagh! Totems (10 → 12 → 14)',
      cost: popCosts[meta.popCapLevel] ?? 999,
      purchased: meta.popCapLevel >= 2,
      levelText: `LV ${meta.popCapLevel}/2`,
    },
    {
      id: 'upgrade_start_scrap',
      name: 'Starting Scrap Stash',
      desc: '+25 starting Scrap each mission for faster opening pads',
      cost: scrapCosts[meta.startScrapLevel] ?? 999,
      purchased: meta.startScrapLevel >= 3,
      levelText: `LV ${meta.startScrapLevel}/3`,
    },
    {
      id: 'upgrade_salvage',
      name: 'Glory Salvage',
      desc: 'Keep +10% more Glory on failed Crusades (40% → 70%)',
      cost: salvageCosts[meta.salvageLevel] ?? 999,
      purchased: meta.salvageLevel >= 3,
      levelText: `LV ${meta.salvageLevel}/3`,
    },
    {
      id: 'upgrade_favor',
      name: 'War-God Favor (Tier-Capped)',
      desc: 'Faster Hero HQ rez, wider Outpost vision & Calldown haste (capped by Tier)',
      cost: favorCosts[meta.favorLevel] ?? 999,
      purchased: meta.favorLevel >= 2,
      levelText: `LV ${meta.favorLevel}/2`,
    },
  ];
}

export function buyAltarUpgrade(meta: CrusadeMetaState, id: AltarUpgradeId): boolean {
  const info = listAltarUpgrades(meta).find((u) => u.id === id);
  if (!info || info.purchased || meta.glory < info.cost) return false;
  meta.glory -= info.cost;

  switch (id) {
    case 'unlock_scrapmek':
      if (!meta.unlockedClasses.includes('scrapmek')) meta.unlockedClasses.push('scrapmek');
      break;
    case 'unlock_burna':
      if (!meta.unlockedWarband.includes('burna')) meta.unlockedWarband.push('burna');
      break;
    case 'unlock_buggy':
      if (!meta.unlockedWarband.includes('buggy')) meta.unlockedWarband.push('buggy');
      break;
    case 'unlock_meganob':
      if (!meta.unlockedWarband.includes('meganob')) meta.unlockedWarband.push('meganob');
      break;
    case 'unlock_battlewagon':
      if (!meta.unlockedWarband.includes('battlewagon')) meta.unlockedWarband.push('battlewagon');
      break;
    case 'upgrade_rerolls':
      meta.rerollsLevel = Math.min(2, meta.rerollsLevel + 1);
      break;
    case 'upgrade_popcap':
      meta.popCapLevel = Math.min(2, meta.popCapLevel + 1);
      break;
    case 'upgrade_start_scrap':
      meta.startScrapLevel = Math.min(3, meta.startScrapLevel + 1);
      break;
    case 'upgrade_salvage':
      meta.salvageLevel = Math.min(3, meta.salvageLevel + 1);
      break;
    case 'upgrade_favor':
      meta.favorLevel = Math.min(2, meta.favorLevel + 1);
      break;
  }

  saveCrusadeMeta(meta);
  return true;
}
