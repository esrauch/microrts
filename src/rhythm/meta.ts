/**
 * Persistent War-Camp meta progression & weighted-RNG 1-run Commander Draft.
 * Pure TypeScript with guarded localStorage access so Node tests run cleanly.
 */
import { createRng } from '../game/rng';
import { COMMANDER_ARCHETYPES, COMMANDER_TRAITS, WAR_GOD_BOONS } from './content';
import type { BoonSpec, CommanderArchetypeSpec, MetaSaveState, RolledCommander } from './types';

export const META_STORAGE_KEY = 'space_orc_rhythm_meta_v1';

const WARLORD_NAMES = [
  'Gorgutz',
  'Skarfang',
  'Brazgok',
  'Kraktooth',
  'Zog-Iron',
  'Vrak-Skull',
  'Thrag-Boom',
  'Maw-Rippa',
  'Grim-Lug',
  'Klaw-Drak',
] as const;

export function createDefaultMeta(): MetaSaveState {
  return {
    warScrap: 0,
    unlockedCommanders: COMMANDER_ARCHETYPES.filter((c) => c.unlockCost === 0).map((c) => c.id),
    unlockedBoons: WAR_GOD_BOONS.filter((b) => b.unlockCost === 0).map((b) => b.id),
    commanderRerollsLevel: 0,
    startingHeatLevel: 0,
    salvageLevel: 0,
    highestDifficultyTier: 0,
    selectedDifficultyTier: 0,
    calibrationMs: 0,
    visualOffsetMs: 0,
    assistMode: false,
    muted: false,
    bestStars: 0,
    totalRuns: 0,
  };
}

export function loadMetaSave(): MetaSaveState {
  const base = createDefaultMeta();
  if (typeof localStorage === 'undefined') return base;
  try {
    const raw = localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<MetaSaveState>;
    const unlockedCommanders = Array.isArray(parsed.unlockedCommanders)
      ? Array.from(new Set([...base.unlockedCommanders, ...parsed.unlockedCommanders]))
      : base.unlockedCommanders;
    const unlockedBoons = Array.isArray(parsed.unlockedBoons)
      ? Array.from(new Set([...base.unlockedBoons, ...parsed.unlockedBoons]))
      : base.unlockedBoons;
    const highestDifficultyTier = Math.max(0, Math.floor(parsed.highestDifficultyTier ?? 0));
    const selectedDifficultyTier = Math.max(
      0,
      Math.min(highestDifficultyTier, Math.floor(parsed.selectedDifficultyTier ?? 0)),
    );
    return {
      warScrap: Math.max(0, Math.floor(parsed.warScrap ?? 0)),
      unlockedCommanders,
      unlockedBoons,
      commanderRerollsLevel: Math.max(
        0,
        Math.min(2, Math.floor(parsed.commanderRerollsLevel ?? 0)),
      ),
      startingHeatLevel: Math.max(0, Math.min(2, Math.floor(parsed.startingHeatLevel ?? 0))),
      salvageLevel: Math.max(0, Math.min(3, Math.floor(parsed.salvageLevel ?? 0))),
      highestDifficultyTier,
      selectedDifficultyTier,
      calibrationMs: Math.max(-250, Math.min(250, Math.round(parsed.calibrationMs ?? 0))),
      visualOffsetMs: Math.max(-150, Math.min(150, Math.round(parsed.visualOffsetMs ?? 0))),
      assistMode: Boolean(parsed.assistMode),
      muted: Boolean(parsed.muted),
      bestStars: Math.max(0, Math.min(3, Math.floor(parsed.bestStars ?? 0))),
      totalRuns: Math.max(0, Math.floor(parsed.totalRuns ?? 0)),
    };
  } catch {
    return base;
  }
}

export function saveMetaSave(meta: MetaSaveState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota/privacy failures cleanly.
  }
}

export function getSalvageRatio(meta: MetaSaveState): number {
  return 0.25 + Math.min(3, Math.max(0, meta.salvageLevel)) * 0.05;
}

export function getStartingHeat(meta: MetaSaveState): number {
  return Math.min(2, Math.max(0, meta.startingHeatLevel)) * 10;
}

export function getCommanderRerolls(meta: MetaSaveState): number {
  return 1 + Math.min(2, Math.max(0, meta.commanderRerollsLevel));
}

export function getCommanderArchetype(id: string): CommanderArchetypeSpec {
  const found = COMMANDER_ARCHETYPES.find((c) => c.id === id);
  if (found) return found;
  const fallback = COMMANDER_ARCHETYPES[0];
  if (!fallback) throw new Error('COMMANDER_ARCHETYPES must not be empty');
  return fallback;
}

export function getUnlockedBoons(meta: MetaSaveState): BoonSpec[] {
  return WAR_GOD_BOONS.filter((b) => meta.unlockedBoons.includes(b.id));
}

function rarityWeight(rarity: CommanderArchetypeSpec['rarity']): number {
  if (rarity === 'epic') return 20;
  if (rarity === 'rare') return 35;
  return 55;
}

/**
 * Rogue Legacy-style weighted-RNG draft: rolls 3 Commanders for a single run,
 * each paired with a mechanical upside/downside Trait.
 */
export function rollCommanderChoices(meta: MetaSaveState, seed: number): RolledCommander[] {
  const rng = createRng(seed);
  const pool = COMMANDER_ARCHETYPES.filter((c) => meta.unlockedCommanders.includes(c.id));
  const fallbackArch = getCommanderArchetype('ironjaw');
  const safePool = pool.length > 0 ? pool : [fallbackArch];
  const traits = [...COMMANDER_TRAITS];
  const fallbackTrait = traits[0];
  if (!fallbackTrait) throw new Error('COMMANDER_TRAITS must not be empty');
  const usedNames = new Set<string>();
  const usedPairs = new Set<string>();
  const choices: RolledCommander[] = [];

  const totalWeight = safePool.reduce((sum, c) => sum + rarityWeight(c.rarity), 0);

  for (let slot = 0; slot < 3; slot++) {
    let picked: CommanderArchetypeSpec = safePool[slot % safePool.length] ?? fallbackArch;
    // Weighted pick (with gentle preference for distinct archetypes if >= 3 unlocked)
    for (let attempt = 0; attempt < 8; attempt++) {
      let roll = rng.next() * totalWeight;
      let candidate = safePool[0] ?? fallbackArch;
      for (const arch of safePool) {
        roll -= rarityWeight(arch.rarity);
        if (roll <= 0) {
          candidate = arch;
          break;
        }
      }
      // Prefer archetypes not yet offered while any remain.
      const offered = new Set(choices.map((c) => c.archetypeId));
      if (offered.has(candidate.id) && offered.size < safePool.length && attempt < 7) {
        continue;
      }
      picked = candidate;
      break;
    }

    let trait = traits[rng.int(traits.length)] ?? fallbackTrait;
    for (let attempt = 0; attempt < 8; attempt++) {
      const candTrait = traits[rng.int(traits.length)] ?? fallbackTrait;
      const pairKey = `${picked.id}:${candTrait.id}`;
      if (!usedPairs.has(pairKey)) {
        trait = candTrait;
        usedPairs.add(pairKey);
        break;
      }
    }

    let warlordName = WARLORD_NAMES[rng.int(WARLORD_NAMES.length)] ?? 'Gorgutz';
    for (let attempt = 0; attempt < 10; attempt++) {
      const candidateName = WARLORD_NAMES[rng.int(WARLORD_NAMES.length)] ?? 'Gorgutz';
      if (!usedNames.has(candidateName)) {
        warlordName = candidateName;
        usedNames.add(candidateName);
        break;
      }
    }

    choices.push({
      archetypeId: picked.id,
      name: `${warlordName} · ${picked.name}`,
      title: picked.title,
      trait,
      seed: 1 + rng.int(999_998),
    });
  }

  return choices;
}

/** War-Camp purchases; `unlock_<boonId>` adds a locked boon to the lull pool. */
export type MetaUpgradeId =
  | 'unlock_scrap_mek'
  | 'upgrade_rerolls'
  | 'upgrade_starting_heat'
  | 'upgrade_salvage'
  | `unlock_${string}`;

export interface MetaUpgradeInfo {
  readonly id: MetaUpgradeId;
  readonly name: string;
  readonly desc: string;
  readonly cost: number;
  readonly purchased: boolean;
  readonly levelText: string;
}

export function listWarCampUpgrades(meta: MetaSaveState): MetaUpgradeInfo[] {
  const mekArch = getCommanderArchetype('scrap_mek');
  const mekUnlocked = meta.unlockedCommanders.includes('scrap_mek');
  const boonUnlocks: MetaUpgradeInfo[] = WAR_GOD_BOONS.filter((b) => b.unlockCost > 0).map((b) => {
    const unlocked = meta.unlockedBoons.includes(b.id);
    return {
      id: `unlock_${b.id}`,
      name: `Boon: ${b.name} (${b.family})`,
      desc: `${b.desc} ${b.levels.join(' / ')}`,
      cost: b.unlockCost,
      purchased: unlocked,
      levelText: unlocked ? 'UNLOCKED' : `${b.unlockCost} SCRAP`,
    };
  });

  return [
    {
      id: 'unlock_scrap_mek',
      name: `Commander: ${mekArch.name}`,
      desc: `${mekArch.title} — ${mekArch.specialty}`,
      cost: mekArch.unlockCost,
      purchased: mekUnlocked,
      levelText: mekUnlocked ? 'UNLOCKED' : `${mekArch.unlockCost} SCRAP`,
    },
    ...boonUnlocks,
    {
      id: 'upgrade_rerolls',
      name: 'Draft Rerolls',
      desc: '+1 Commander Draft reroll per run (max +2).',
      cost: 70 + meta.commanderRerollsLevel * 60,
      purchased: meta.commanderRerollsLevel >= 2,
      levelText:
        meta.commanderRerollsLevel >= 2 ? 'MAX (3/run)' : `LV ${meta.commanderRerollsLevel}/2`,
    },
    {
      id: 'upgrade_starting_heat',
      name: 'Warm War-Drums',
      desc: '+10% starting Heat at Stage 1 (max +20%).',
      cost: 80 + meta.startingHeatLevel * 70,
      purchased: meta.startingHeatLevel >= 2,
      levelText: meta.startingHeatLevel >= 2 ? 'MAX (+20%)' : `LV ${meta.startingHeatLevel}/2`,
    },
    {
      id: 'upgrade_salvage',
      name: 'Scrap Salvage Crew',
      desc: '+5% War-Scrap kept on wipe (25% → 40%).',
      cost: 60 + meta.salvageLevel * 55,
      purchased: meta.salvageLevel >= 3,
      levelText:
        meta.salvageLevel >= 3
          ? 'MAX (40%)'
          : `LV ${meta.salvageLevel}/3 (${Math.round(getSalvageRatio(meta) * 100)}%)`,
    },
  ];
}

export function buyWarCampUpgrade(meta: MetaSaveState, id: MetaUpgradeId): boolean {
  const item = listWarCampUpgrades(meta).find((u) => u.id === id);
  if (!item || item.purchased || meta.warScrap < item.cost) {
    return false;
  }
  meta.warScrap -= item.cost;
  if (id === 'unlock_scrap_mek') {
    if (!meta.unlockedCommanders.includes('scrap_mek')) meta.unlockedCommanders.push('scrap_mek');
  } else if (id === 'upgrade_rerolls') {
    meta.commanderRerollsLevel = Math.min(2, meta.commanderRerollsLevel + 1);
  } else if (id === 'upgrade_starting_heat') {
    meta.startingHeatLevel = Math.min(2, meta.startingHeatLevel + 1);
  } else if (id === 'upgrade_salvage') {
    meta.salvageLevel = Math.min(3, meta.salvageLevel + 1);
  } else {
    const boonId = id.slice('unlock_'.length);
    if (!meta.unlockedBoons.includes(boonId)) meta.unlockedBoons.push(boonId);
  }
  saveMetaSave(meta);
  return true;
}

export function bankRunReward(
  meta: MetaSaveState,
  payout: number,
  wonCampaign: boolean,
  stars: 0 | 1 | 2 | 3,
  difficultyTier: number,
): void {
  meta.warScrap += Math.max(0, Math.floor(payout));
  meta.totalRuns += 1;
  if (stars > meta.bestStars) {
    meta.bestStars = stars;
  }
  if (wonCampaign && difficultyTier >= meta.highestDifficultyTier) {
    meta.highestDifficultyTier = Math.min(5, difficultyTier + 1);
  }
  saveMetaSave(meta);
}
