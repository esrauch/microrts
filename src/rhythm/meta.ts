/**
 * Persistent War-Camp meta progression, Patapon-style Roster (3 classes unlocked,
 * 4th unlockable, gear stub) & weighted-RNG 1-run Commander Draft.
 * Pure TypeScript with guarded localStorage access so Node tests run cleanly.
 */
import { createRng } from '../game/rng';
import {
  CLASS_GEAR_SPECS,
  COMMANDER_ARCHETYPES,
  COMMANDER_TRAITS,
  UNIT_CLASSES,
  WAR_GOD_BOONS,
} from './content';
import type {
  BoonSpec,
  ClassGearLevels,
  CommanderArchetypeSpec,
  MetaSaveState,
  RolledCommander,
  UnitClassId,
} from './types';

export const META_STORAGE_KEY = 'space_orc_rhythm_meta_v2';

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

const VALID_CLASSES: readonly UnitClassId[] = ['boyz', 'shield_boyz', 'lootas', 'burnas'];

export function createDefaultMeta(): MetaSaveState {
  return {
    warScrap: 0,
    unlockedCommanders: COMMANDER_ARCHETYPES.filter((c) => c.unlockCost === 0).map((c) => c.id),
    unlockedBoons: WAR_GOD_BOONS.filter((b) => b.unlockCost === 0).map((b) => b.id),
    unlockedClasses: UNIT_CLASSES.filter((u) => u.unlockCost === 0).map((u) => u.id),
    selectedSquad: ['boyz', 'shield_boyz', 'lootas'],
    gearLoadout: { boyz: [], shield_boyz: [], lootas: [], burnas: [] },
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
    const unlockedClasses: UnitClassId[] = Array.isArray(parsed.unlockedClasses)
      ? Array.from(
          new Set([
            ...base.unlockedClasses,
            ...parsed.unlockedClasses.filter((u): u is UnitClassId =>
              VALID_CLASSES.includes(u as UnitClassId),
            ),
          ]),
        )
      : base.unlockedClasses;

    const rawSquad = Array.isArray(parsed.selectedSquad)
      ? parsed.selectedSquad
      : base.selectedSquad;
    const pickValid = (idx: number): UnitClassId => {
      const candidate = rawSquad[idx] as UnitClassId | undefined;
      return candidate && unlockedClasses.includes(candidate)
        ? candidate
        : (base.selectedSquad[idx] ?? 'boyz');
    };
    const selectedSquad: [UnitClassId, UnitClassId, UnitClassId] = [
      pickValid(0),
      pickValid(1),
      pickValid(2),
    ];

    const highestDifficultyTier = Math.max(0, Math.floor(parsed.highestDifficultyTier ?? 0));
    const selectedDifficultyTier = Math.max(
      0,
      Math.min(highestDifficultyTier, Math.floor(parsed.selectedDifficultyTier ?? 0)),
    );
    const rawGear = parsed.gearLoadout as Partial<Record<UnitClassId, unknown>> | undefined;
    const cleanGear = (cls: UnitClassId): string[] => {
      const list = rawGear?.[cls];
      if (!Array.isArray(list)) return [];
      return list.filter((x): x is string => typeof x === 'string').slice(0, 2);
    };
    const gearLoadout: Record<UnitClassId, string[]> = {
      boyz: cleanGear('boyz'),
      shield_boyz: cleanGear('shield_boyz'),
      lootas: cleanGear('lootas'),
      burnas: cleanGear('burnas'),
    };
    return {
      warScrap: Math.max(0, Math.floor(parsed.warScrap ?? 0)),
      unlockedCommanders,
      unlockedBoons,
      unlockedClasses,
      selectedSquad,
      gearLoadout,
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

export function cycleSquadSlot(meta: MetaSaveState, slotIndex: 0 | 1 | 2): void {
  const pool = meta.unlockedClasses.length > 0 ? meta.unlockedClasses : (['boyz'] as UnitClassId[]);
  const cur = meta.selectedSquad[slotIndex];
  const idx = pool.indexOf(cur);
  meta.selectedSquad[slotIndex] = pool[(idx + 1) % pool.length] ?? 'boyz';
  saveMetaSave(meta);
}

/** R6: Permanently unlocks a unit class in the Roster (from freeing cells or winning runs). */
export function unlockRosterClass(meta: MetaSaveState, cls: UnitClassId): boolean {
  if (meta.unlockedClasses.includes(cls)) return false;
  meta.unlockedClasses.push(cls);
  saveMetaSave(meta);
  return true;
}

/** R6: Gear rank is capped per difficulty tier (Tier 0 = max Rank 1; Tier 1+ = max Rank 2). */
export function getMaxGearRankForTier(difficultyTier: number): number {
  return Math.min(2, Math.max(1, Math.floor(difficultyTier) + 1));
}

export function getOwnedClassGearRank(meta: MetaSaveState, cls: UnitClassId): number {
  return Math.min(2, meta.gearLoadout[cls]?.length ?? 0);
}

export function getActiveClassGearRank(
  meta: MetaSaveState,
  cls: UnitClassId,
  difficultyTier: number,
): number {
  return Math.min(getOwnedClassGearRank(meta, cls), getMaxGearRankForTier(difficultyTier));
}

export function getEffectiveGearLevels(
  meta: MetaSaveState,
  difficultyTier: number,
): ClassGearLevels {
  return {
    boyz: getActiveClassGearRank(meta, 'boyz', difficultyTier),
    shield_boyz: getActiveClassGearRank(meta, 'shield_boyz', difficultyTier),
    lootas: getActiveClassGearRank(meta, 'lootas', difficultyTier),
    burnas: getActiveClassGearRank(meta, 'burnas', difficultyTier),
  };
}

export function getSalvageRatio(meta: MetaSaveState): number {
  return 0.25 + Math.min(3, Math.max(0, meta.salvageLevel)) * 0.05;
}

export function getStartingStreak(meta: MetaSaveState): number {
  return Math.min(2, Math.max(0, meta.startingHeatLevel));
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

export type MetaUpgradeId =
  | 'unlock_scrap_mek'
  | 'unlock_class_burnas'
  | 'craft_gear_boyz'
  | 'craft_gear_shield_boyz'
  | 'craft_gear_lootas'
  | 'craft_gear_burnas'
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
  const burnasSpec = UNIT_CLASSES.find((u) => u.id === 'burnas');
  const burnasUnlocked = meta.unlockedClasses.includes('burnas');

  const boonUnlocks: MetaUpgradeInfo[] = WAR_GOD_BOONS.filter((b) => b.unlockCost > 0).map((b) => {
    const unlocked = meta.unlockedBoons.includes(b.id);
    return {
      id: `unlock_${b.id}`,
      name: `Boon: ${b.name} (${b.family})`,
      desc: b.desc,
      cost: b.unlockCost,
      purchased: unlocked,
      levelText: unlocked ? 'UNLOCKED' : `${b.unlockCost} SCRAP`,
    };
  });

  const tierCap = getMaxGearRankForTier(meta.selectedDifficultyTier);
  const gearUpgrades: MetaUpgradeInfo[] = VALID_CLASSES.filter((cls) =>
    meta.unlockedClasses.includes(cls),
  ).map((cls) => {
    const spec = CLASS_GEAR_SPECS[cls];
    const owned = getOwnedClassGearRank(meta, cls);
    const active = Math.min(owned, tierCap);
    const nextRank = owned + 1;
    const maxed = owned >= 2;
    const cost = owned === 0 ? spec.rank1Cost : spec.rank2Cost;
    const desc = owned === 0 ? spec.rank1Desc : spec.rank2Desc;
    const capNote = owned > active ? ` (T${meta.selectedDifficultyTier} CAP LV${active})` : '';
    return {
      id: `craft_gear_${cls}` as MetaUpgradeId,
      name: `Gear (${UNIT_CLASSES.find((u) => u.id === cls)?.name ?? cls}): ${spec.name}`,
      desc,
      cost,
      purchased: maxed,
      levelText: maxed
        ? `MAX LV2${capNote}`
        : `LV ${owned}/2 → LV${nextRank} (${cost} SCRAP)${capNote}`,
    };
  });

  return [
    ...gearUpgrades,
    {
      id: 'unlock_class_burnas',
      name: `Roster Class: ${burnasSpec?.name ?? 'Burna Sprayers'}`,
      desc: burnasSpec?.desc ?? 'March leaves burning ground.',
      cost: burnasSpec?.unlockCost ?? 110,
      purchased: burnasUnlocked,
      levelText: burnasUnlocked ? 'UNLOCKED' : `${burnasSpec?.unlockCost ?? 110} SCRAP`,
    },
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
      desc: '+1 starting Fever chain at Stage 1 (max +2).',
      cost: 80 + meta.startingHeatLevel * 70,
      purchased: meta.startingHeatLevel >= 2,
      levelText: meta.startingHeatLevel >= 2 ? 'MAX (+2)' : `LV ${meta.startingHeatLevel}/2`,
    },
    {
      id: 'upgrade_salvage',
      name: 'Scrap Salvage Crew',
      desc: '+5% War-Scrap kept on rout (25% → 40%).',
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
  } else if (id === 'unlock_class_burnas') {
    if (!meta.unlockedClasses.includes('burnas')) meta.unlockedClasses.push('burnas');
  } else if (id.startsWith('craft_gear_')) {
    const cls = id.slice('craft_gear_'.length) as UnitClassId;
    if (VALID_CLASSES.includes(cls)) {
      const owned = getOwnedClassGearRank(meta, cls);
      if (owned < 2) {
        meta.gearLoadout[cls].push(`${cls}_gear_r${owned + 1}`);
      }
    }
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
  if (wonCampaign) {
    unlockRosterClass(meta, 'burnas');
    if (difficultyTier >= meta.highestDifficultyTier) {
      meta.highestDifficultyTier = Math.min(5, difficultyTier + 1);
    }
  }
  saveMetaSave(meta);
}
