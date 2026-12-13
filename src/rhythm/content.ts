/**
 * Commanders, Unit Classes, Command-Rewriting War God Boons, Music Sections,
 * and Handcrafted Encounter Phrases for Patapon-Style Rhythm Commander.
 */
import { createRng } from '../game/rng';
import type {
  BoonFamily,
  BoonSpec,
  ClassGearSpec,
  CommanderArchetypeSpec,
  CommanderTraitSpec,
  EncounterPhraseSpec,
  MusicSectionSpec,
  PlacedEncounter,
  SongSectionRef,
  StageConfig,
  UnitClassId,
  UnitClassSpec,
} from './types';

// =============================================================================
// 1. Persistent Army Roster Classes (3 unlocked at start, 4th at War-Camp)
// =============================================================================

export const UNIT_CLASSES: readonly UnitClassSpec[] = [
  {
    id: 'boyz',
    name: 'Spear Boyz',
    role: 'Range-2 Spears',
    desc: 'Throws spears from range 2 on Attack; crouches on Defend.',
    unlockCost: 0,
  },
  {
    id: 'shield_boyz',
    name: 'Shield Boyz',
    role: 'Front Bulwark',
    desc: 'Holds the front line; steps forward on Defend to shield units behind.',
    unlockCost: 0,
  },
  {
    id: 'lootas',
    name: 'Loota Gunners',
    role: 'Range 3–4 Fire',
    desc: 'Fires from range 3–4 on Attack & Volley; takes cover on Defend.',
    unlockCost: 0,
  },
  {
    id: 'burnas',
    name: 'Burna Boyz',
    role: 'Range-1 Pyro',
    desc: 'Closes to range 1 for area flames & leaves burning ground.',
    unlockCost: 110,
  },
];

export function getUnitClassSpec(id: UnitClassId): UnitClassSpec {
  const found = UNIT_CLASSES.find((u) => u.id === id);
  if (found) return found;
  const fallback = UNIT_CLASSES[0];
  if (!fallback) throw new Error('UNIT_CLASSES must not be empty');
  return fallback;
}

/**
 * R6: Craftable Per-Class Gear (War-Scrap), following "Keeping timing king":
 * reach, range bands, and on-hit effects FIRST; small tier-capped stats SECOND!
 */
export const CLASS_GEAR_SPECS: Readonly<Record<UnitClassId, ClassGearSpec>> = {
  boyz: {
    unitClass: 'boyz',
    name: 'Long-Haft War-Spears',
    rank1Desc: '+1 Spear reach (band 2→3) & +1 spear dmg/Orc',
    rank2Desc: '+1 Spear reach & +2 spear dmg/Orc (Tier 1+)',
    rank1Cost: 65,
    rank2Cost: 130,
  },
  shield_boyz: {
    unitClass: 'shield_boyz',
    name: 'Spiked Iron Bucklers',
    rank1Desc: 'Perfect Defend reflects 15% blocked dmg & +3 HP/Orc',
    rank2Desc: 'Perfect Defend reflects 30% blocked dmg & +6 HP/Orc (Tier 1+)',
    rank1Cost: 65,
    rank2Cost: 130,
  },
  lootas: {
    unitClass: 'lootas',
    name: 'Twin-Linked Dakka',
    rank1Desc: '+1 Volley reach (band 4→5) & +1 ranged dmg/Orc',
    rank2Desc: '+1 Volley reach & +2 ranged dmg/Orc (Tier 1+)',
    rank1Cost: 65,
    rank2Cost: 130,
  },
  burnas: {
    unitClass: 'burnas',
    name: 'Pressurized Napalm',
    rank1Desc: 'Fire bands burn +1 bar longer & +2 burna dmg/Orc',
    rank2Desc: 'Fire bands burn +2 bars longer & +3 burna dmg/Orc (Tier 1+)',
    rank1Cost: 65,
    rank2Cost: 130,
  },
};

// =============================================================================
// 2. One-Run Commanders & Traits (Rogue Legacy-style draft)
// =============================================================================

export const COMMANDER_ARCHETYPES: readonly CommanderArchetypeSpec[] = [
  {
    id: 'ironjaw',
    name: 'Ironjaw',
    title: 'Breach Warboss',
    specialty: 'Heavy Attack (+6 melee dmg) & sturdy Morale',
    rarity: 'common',
    startingFamily: 'brutality',
    starterPerk: 'cleave_power',
    startingMorale: 110,
    unlockCost: 0,
  },
  {
    id: 'sneak_boss',
    name: 'Grim-Stalker',
    title: 'Shadow Raider',
    specialty: 'Charge strikes 1.65× harder & shreds flanked foes',
    rarity: 'rare',
    startingFamily: 'cunning',
    starterPerk: 'flank_charge',
    startingMorale: 100,
    unlockCost: 0,
  },
  {
    id: 'scrap_mek',
    name: 'Voltgrip',
    title: 'Scrap-Tinker',
    specialty: 'Volley & Loota fire deal +6 ranged damage',
    rarity: 'epic',
    startingFamily: 'rhythm',
    starterPerk: 'volley_mek',
    startingMorale: 100,
    unlockCost: 120,
  },
];

export const COMMANDER_TRAITS: readonly CommanderTraitSpec[] = [
  {
    id: 'blood_drunk',
    name: 'Blood-Drunk',
    upside: 'Attack builds Fever twice as fast',
    downside: "Defend's Perfect window is narrower",
    attackDoubleFever: true,
    defendWindowMul: 0.72,
  },
  {
    id: 'heavy_footed',
    name: 'Heavy-Footed',
    upside: '+30% Max Warband Morale',
    downside: 'March covers 1 band even in Fever',
    moraleMul: 1.3,
    heavyMarch: true,
  },
  {
    id: 'tone_deaf',
    name: 'Tone-Deaf',
    upside: '+25% War-Scrap payout',
    downside: 'Softer audio beat cues (read the drummers)',
    scrapMul: 1.25,
    softAudioCue: true,
  },
  {
    id: 'red_painted',
    name: 'Red-Painted',
    upside: 'Fever starts 1 chant sooner',
    downside: '+8 BPM faster track from Stage 1',
    fastFever: true,
    bonusBpm: 8,
  },
];

// =============================================================================
// 3. War God Boons (Common Effect Rewrites + Rare Combo Capstones)
// =============================================================================

function boon(
  id: string,
  name: string,
  family: BoonFamily,
  kind: 'effect' | 'combo',
  desc: string,
  levels: readonly [string, string, string],
  unlockCost = 0,
): BoonSpec {
  return {
    id,
    name,
    family,
    kind,
    rarity: kind === 'combo' ? 'rare' : 'common',
    desc,
    levels,
    maxLevel: kind === 'combo' ? 1 : 3,
    unlockCost,
  };
}

export const WAR_GOD_BOONS: readonly BoonSpec[] = [
  // Common Effect Boons (rewrite what commands do!)
  boon(
    'cleave_attack',
    'Cleaving Attack',
    'brutality',
    'effect',
    'Attack cleaves every enemy in contact instead of only the front target.',
    ['Hits all in contact', '+20% cleave dmg', '+40% cleave dmg'],
  ),
  boon(
    'spiked_shields',
    'Spiked Shields',
    'brutality',
    'effect',
    'Defend reflects blocked enemy blows straight back into the attacker.',
    ['Reflects 100% blocked dmg', 'Reflects 140% blocked dmg', 'Reflects 180% blocked dmg'],
  ),
  boon(
    'scorched_march',
    'Scorched March',
    'cunning',
    'effect',
    'March leaves blazing fire on the column that scorches enemies for 2 bars.',
    ['10 burn dmg/bar', '13 burn dmg/bar', '16 burn dmg/bar'],
  ),
  boon(
    'long_volley',
    'Long Volley',
    'cunning',
    'effect',
    'Volley reaches further down the column to snipe backline Gunners & Elites.',
    ['Volley range +1 band', 'Volley range +2 bands', 'Volley range +3 bands'],
  ),
  boon(
    'war_song',
    'War-Song',
    'rhythm',
    'effect',
    'Rally restores extra Morale and stokes the Fever chain faster.',
    ['+6 Rally Morale', '+12 Rally Morale', '+18 Rally Morale'],
  ),

  // Rare Combo Capstones (reward tactical command sequences!)
  boon(
    'counter_strike',
    'Counter-Strike',
    'brutality',
    'combo',
    'COMBO: Defend then Attack in consecutive calls strikes TWICE!',
    ['Defend → Attack strikes 2×', 'Defend → Attack strikes 2×', 'Defend → Attack strikes 2×'],
  ),
  boon(
    'momentum',
    'Momentum',
    'cunning',
    'combo',
    'COMBO: Three Marches in a row turn your next Attack into a crushing Charge!',
    ['3× March → Super Charge', '3× March → Super Charge', '3× March → Super Charge'],
  ),
  boon(
    'drum_circle',
    'Drum Circle',
    'rhythm',
    'combo',
    'COMBO: Alternating 3 different commands builds bonus Fever streak.',
    [
      '3 distinct chants -> +1 Fever',
      '3 distinct chants -> +1 Fever',
      '3 distinct chants -> +1 Fever',
    ],
    80,
  ),
];

export const FAMILY_SYNERGIES: Readonly<Record<BoonFamily, readonly [string, string]>> = {
  brutality: ['2pc: +15% Attack & Charge dmg', '3pc: Defend reflects +25% bonus shock'],
  cunning: ['2pc: +20% War-Scrap loot', '3pc: Volley hits 3 targets'],
  rhythm: ['2pc: Fever starts 1 chant sooner', '3pc: Call-out parries heal +8 Morale'],
};

// =============================================================================
// 4. Phrase-Locked 4/4 Heavy-Metal Music Sections (Preserved from Prototype)
// =============================================================================

function rep(pat: readonly number[], bars: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < bars; i++) out.push(...pat);
  return out;
}

export const MUSIC_SECTIONS: Readonly<Record<string, MusicSectionSpec>> = {
  s1_intro: {
    id: 's1_intro',
    bars: 4,
    feel: 'straight',
    kick: rep([1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0.5, 0], 4),
    snare: rep([0, 0, 0, 0, 0.85, 0, 0, 0, 0, 0, 0, 0, 0.9, 0, 0, 0], 4),
    hat: rep([0.45, 0, 0.25, 0, 0.4, 0, 0.25, 0, 0.45, 0, 0.25, 0, 0.4, 0, 0.35, 0], 4),
    bass: [
      38, 0, 0, 0, 38, 0, 0, 0, 41, 0, 0, 0, 40, 0, 0, 0, 38, 0, 0, 0, 38, 0, 0, 0, 36, 0, 0, 0, 41,
      0, 40, 0, 34, 0, 0, 0, 34, 0, 0, 0, 36, 0, 0, 0, 38, 0, 0, 0, 33, 0, 36, 0, 38, 0, 40, 0, 41,
      0, 40, 0, 38, 0, 36, 0,
    ],
    lead: [
      50, 0, 0, 0, 0, 0, 0, 0, 53, 0, 0, 0, 52, 0, 0, 0, 50, 0, 0, 0, 0, 0, 0, 0, 48, 0, 0, 0, 53,
      0, 52, 0, 46, 0, 0, 0, 0, 0, 0, 0, 48, 0, 0, 0, 50, 0, 0, 0, 45, 0, 0, 0, 48, 0, 0, 0, 50, 0,
      52, 0, 53, 0, 0, 0,
    ],
    harmony: rep([62, 0, 0, 0, 0, 0, 0, 0, 65, 0, 0, 0, 0, 0, 0, 0], 4),
  },

  s1_verse: {
    id: 's1_verse',
    bars: 4,
    feel: 'straight',
    kick: rep([1, 0, 0.45, 0, 0, 0, 0.5, 0, 1, 0, 0.45, 0, 0, 0, 0.6, 0], 4),
    snare: rep([0, 0, 0, 0, 0.95, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0.35], 4),
    hat: rep([0.5, 0, 0.3, 0, 0.45, 0, 0.3, 0, 0.5, 0, 0.3, 0, 0.45, 0, 0.35, 0], 4),
    bass: [
      38, 0, 38, 0, 38, 0, 41, 0, 38, 0, 38, 0, 40, 0, 41, 0, 38, 0, 38, 0, 36, 0, 36, 0, 41, 0, 40,
      0, 38, 0, 36, 0, 34, 0, 34, 0, 34, 0, 38, 0, 36, 0, 36, 0, 40, 0, 38, 0, 33, 0, 36, 0, 38, 0,
      41, 0, 40, 0, 38, 0, 36, 0, 33, 0,
    ],
    lead: [
      62, 0, 0, 0, 65, 0, 64, 0, 62, 0, 60, 0, 62, 0, 0, 0, 62, 0, 65, 0, 67, 0, 65, 0, 64, 0, 62,
      0, 60, 0, 0, 0, 58, 0, 0, 0, 62, 0, 60, 0, 60, 0, 64, 0, 62, 0, 0, 0, 57, 0, 60, 0, 62, 0, 64,
      0, 65, 0, 64, 0, 62, 0, 60, 0,
    ],
    harmony: [
      57, 0, 0, 0, 60, 0, 59, 0, 57, 0, 55, 0, 57, 0, 0, 0, 57, 0, 60, 0, 62, 0, 60, 0, 59, 0, 57,
      0, 55, 0, 0, 0, 53, 0, 0, 0, 57, 0, 55, 0, 55, 0, 59, 0, 57, 0, 0, 0, 52, 0, 55, 0, 57, 0, 59,
      0, 60, 0, 59, 0, 57, 0, 55, 0,
    ],
  },

  s1_chorus: {
    id: 's1_chorus',
    bars: 4,
    feel: 'straight',
    kick: rep([1, 0, 0.6, 0, 0.5, 0, 0.6, 0, 1, 0, 0.6, 0, 0.5, 0, 0.75, 0], 4),
    snare: rep([0, 0, 0, 0, 1, 0, 0, 0.35, 0, 0, 0, 0, 1, 0, 0.45, 0], 4),
    hat: rep(
      [0.55, 0.2, 0.35, 0.2, 0.5, 0.2, 0.35, 0.2, 0.55, 0.2, 0.35, 0.2, 0.5, 0.2, 0.45, 0.25],
      4,
    ),
    bass: [
      38, 0, 38, 0, 50, 0, 38, 0, 41, 0, 41, 0, 48, 0, 40, 0, 34, 0, 34, 0, 46, 0, 34, 0, 36, 0, 36,
      0, 48, 0, 40, 0, 38, 0, 38, 0, 50, 0, 38, 0, 43, 0, 43, 0, 41, 0, 40, 0, 33, 0, 36, 0, 38, 0,
      40, 0, 41, 0, 43, 0, 45, 0, 43, 0,
    ],
    lead: [
      69, 0, 67, 0, 65, 0, 62, 0, 65, 0, 67, 0, 69, 0, 0, 0, 70, 0, 69, 0, 67, 0, 65, 0, 67, 0, 64,
      0, 60, 0, 0, 0, 69, 0, 67, 0, 65, 0, 69, 0, 72, 0, 70, 0, 69, 0, 67, 0, 65, 0, 64, 0, 62, 0,
      64, 0, 65, 0, 67, 0, 69, 0, 0, 0,
    ],
    harmony: [
      62, 0, 60, 0, 57, 0, 57, 0, 60, 0, 62, 0, 62, 0, 0, 0, 65, 0, 62, 0, 60, 0, 58, 0, 60, 0, 57,
      0, 55, 0, 0, 0, 62, 0, 60, 0, 57, 0, 62, 0, 67, 0, 65, 0, 62, 0, 60, 0, 57, 0, 57, 0, 57, 0,
      59, 0, 60, 0, 62, 0, 64, 0, 0, 0,
    ],
  },

  s2_industrial: {
    id: 's2_industrial',
    bars: 4,
    feel: 'straight',
    kick: rep([1, 0, 0.55, 0, 0, 0, 0.65, 0, 1, 0, 0.55, 0, 0.4, 0, 0.7, 0], 4),
    snare: rep([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0.4, 1, 0, 0, 0.45], 4),
    hat: rep(
      [0.55, 0.2, 0.35, 0.2, 0.5, 0.2, 0.35, 0.2, 0.55, 0.2, 0.35, 0.2, 0.5, 0.2, 0.4, 0.2],
      4,
    ),
    bass: [
      40, 0, 40, 0, 40, 0, 43, 0, 40, 0, 40, 0, 45, 0, 43, 0, 40, 0, 40, 0, 38, 0, 38, 0, 43, 0, 42,
      0, 40, 0, 38, 0, 36, 0, 36, 0, 36, 0, 40, 0, 38, 0, 38, 0, 43, 0, 40, 0, 35, 0, 38, 0, 40, 0,
      43, 0, 45, 0, 43, 0, 42, 0, 38, 0,
    ],
    lead: [
      64, 0, 64, 0, 67, 0, 64, 0, 69, 0, 67, 0, 64, 0, 62, 0, 64, 0, 67, 0, 71, 0, 69, 0, 67, 0, 64,
      0, 62, 0, 0, 0, 60, 0, 64, 0, 67, 0, 64, 0, 62, 0, 67, 0, 66, 0, 62, 0, 59, 0, 62, 0, 64, 0,
      67, 0, 69, 0, 67, 0, 66, 0, 0, 0,
    ],
    harmony: [
      59, 0, 59, 0, 62, 0, 59, 0, 64, 0, 62, 0, 59, 0, 57, 0, 59, 0, 62, 0, 64, 0, 62, 0, 62, 0, 59,
      0, 57, 0, 0, 0, 55, 0, 59, 0, 62, 0, 59, 0, 57, 0, 62, 0, 59, 0, 57, 0, 54, 0, 57, 0, 59, 0,
      62, 0, 64, 0, 62, 0, 59, 0, 0, 0,
    ],
  },

  s2_shred: {
    id: 's2_shred',
    bars: 4,
    feel: 'straight',
    kick: rep([1, 0, 0.7, 0, 0.5, 0, 0.7, 0, 1, 0, 0.7, 0, 0.5, 0, 0.85, 0], 4),
    snare: rep([0, 0, 0, 0, 1, 0, 0.4, 0, 0, 0, 0, 0, 1, 0, 0.5, 0.45], 4),
    hat: rep(
      [0.6, 0.25, 0.4, 0.25, 0.55, 0.25, 0.4, 0.25, 0.6, 0.25, 0.4, 0.25, 0.55, 0.25, 0.45, 0.3],
      4,
    ),
    bass: [
      40, 0, 52, 0, 40, 0, 43, 0, 45, 0, 43, 0, 40, 0, 38, 0, 36, 0, 48, 0, 36, 0, 40, 0, 38, 0, 50,
      0, 43, 0, 40, 0, 40, 0, 52, 0, 43, 0, 45, 0, 47, 0, 45, 0, 43, 0, 40, 0, 35, 0, 38, 0, 40, 0,
      42, 0, 43, 0, 45, 0, 47, 0, 45, 0,
    ],
    lead: [
      71, 0, 69, 0, 67, 0, 64, 0, 67, 0, 69, 0, 71, 0, 72, 0, 72, 0, 71, 0, 69, 0, 67, 0, 69, 0, 67,
      0, 66, 0, 64, 0, 71, 0, 72, 0, 74, 0, 72, 0, 71, 0, 69, 0, 67, 0, 64, 0, 66, 0, 67, 0, 69, 0,
      71, 0, 74, 0, 72, 0, 71, 0, 0, 0,
    ],
    harmony: [
      64, 0, 62, 0, 60, 0, 59, 0, 62, 0, 64, 0, 64, 0, 67, 0, 67, 0, 64, 0, 62, 0, 60, 0, 62, 0, 60,
      0, 59, 0, 59, 0, 64, 0, 67, 0, 69, 0, 67, 0, 64, 0, 62, 0, 60, 0, 59, 0, 59, 0, 60, 0, 62, 0,
      64, 0, 67, 0, 66, 0, 64, 0, 0, 0,
    ],
  },

  s3_boss_march: {
    id: 's3_boss_march',
    bars: 4,
    feel: 'straight',
    kick: rep([1, 0, 0.7, 0, 0.55, 0, 0.7, 0, 1, 0, 0.7, 0, 0.6, 0, 0.85, 0], 4),
    snare: rep([0, 0, 0, 0, 1, 0, 0, 0.4, 0, 0, 0, 0, 1, 0, 0.5, 0.45], 4),
    hat: rep(
      [0.6, 0.25, 0.4, 0.25, 0.55, 0.25, 0.4, 0.25, 0.6, 0.25, 0.4, 0.25, 0.55, 0.25, 0.5, 0.3],
      4,
    ),
    bass: [
      37, 0, 37, 0, 38, 0, 37, 0, 40, 0, 37, 0, 42, 0, 40, 0, 37, 0, 37, 0, 38, 0, 37, 0, 35, 0, 35,
      0, 40, 0, 38, 0, 33, 0, 33, 0, 37, 0, 38, 0, 35, 0, 35, 0, 40, 0, 42, 0, 37, 0, 38, 0, 40, 0,
      42, 0, 44, 0, 42, 0, 40, 0, 38, 0,
    ],
    lead: [
      61, 0, 62, 0, 64, 0, 61, 0, 66, 0, 64, 0, 62, 0, 61, 0, 61, 0, 62, 0, 64, 0, 68, 0, 66, 0, 64,
      0, 62, 0, 0, 0, 57, 0, 61, 0, 62, 0, 61, 0, 59, 0, 64, 0, 66, 0, 64, 0, 61, 0, 64, 0, 66, 0,
      68, 0, 71, 0, 69, 0, 68, 0, 66, 0,
    ],
    harmony: [
      56, 0, 57, 0, 59, 0, 56, 0, 61, 0, 59, 0, 57, 0, 56, 0, 56, 0, 57, 0, 59, 0, 61, 0, 61, 0, 59,
      0, 57, 0, 0, 0, 52, 0, 56, 0, 57, 0, 56, 0, 54, 0, 59, 0, 61, 0, 59, 0, 56, 0, 59, 0, 61, 0,
      63, 0, 64, 0, 62, 0, 61, 0, 59, 0,
    ],
  },

  s3_boss_climax: {
    id: 's3_boss_climax',
    bars: 4,
    feel: 'straight',
    kick: rep([1, 0, 0.8, 0, 0.65, 0, 0.8, 0, 1, 0, 0.8, 0, 0.7, 0, 0.9, 0.5], 4),
    snare: rep([0, 0, 0, 0, 1, 0, 0.5, 0, 0, 0, 0, 0.45, 1, 0, 0.6, 0.6], 4),
    hat: rep(
      [0.65, 0.3, 0.45, 0.3, 0.6, 0.3, 0.45, 0.3, 0.65, 0.3, 0.45, 0.3, 0.6, 0.3, 0.55, 0.35],
      4,
    ),
    bass: [
      37, 0, 49, 0, 38, 0, 50, 0, 40, 0, 52, 0, 42, 0, 40, 0, 37, 0, 49, 0, 40, 0, 42, 0, 44, 0, 42,
      0, 40, 0, 38, 0, 33, 0, 45, 0, 35, 0, 47, 0, 37, 0, 49, 0, 40, 0, 42, 0, 44, 0, 44, 0, 44, 0,
      44, 0, 49, 0, 49, 0, 49, 0, 49, 0,
    ],
    lead: [
      73, 0, 71, 0, 69, 0, 68, 0, 69, 0, 71, 0, 73, 0, 74, 0, 73, 0, 71, 0, 68, 0, 66, 0, 68, 0, 69,
      0, 71, 0, 68, 0, 69, 0, 71, 0, 73, 0, 71, 0, 73, 0, 74, 0, 76, 0, 74, 0, 73, 0, 71, 0, 73, 0,
      74, 0, 76, 0, 76, 0, 76, 0, 76, 0,
    ],
    harmony: [
      68, 0, 66, 0, 64, 0, 61, 0, 64, 0, 66, 0, 68, 0, 69, 0, 68, 0, 66, 0, 61, 0, 61, 0, 63, 0, 64,
      0, 66, 0, 61, 0, 64, 0, 66, 0, 68, 0, 66, 0, 68, 0, 69, 0, 71, 0, 69, 0, 68, 0, 66, 0, 68, 0,
      69, 0, 73, 0, 73, 0, 73, 0, 73, 0,
    ],
  },

  lull_camp: {
    id: 'lull_camp',
    bars: 2,
    feel: 'straight',
    kick: rep([0.7, 0, 0, 0, 0, 0, 0, 0, 0.55, 0, 0, 0, 0, 0, 0, 0], 2),
    snare: rep([0, 0, 0, 0, 0.35, 0, 0, 0, 0, 0, 0, 0, 0.35, 0, 0, 0], 2),
    hat: rep([0.25, 0, 0.12, 0, 0.2, 0, 0.12, 0, 0.25, 0, 0.12, 0, 0.2, 0, 0.12, 0], 2),
    bass: rep([38, 0, 0, 0, 0, 0, 41, 0, 38, 0, 0, 0, 36, 0, 0, 0], 2),
    lead: rep([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 2),
    harmony: rep([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 2),
  },
};

// =============================================================================
// 5. Handcrafted Encounter Phrases (Stitched per Stage by Seeded RNG)
// =============================================================================

export const ENCOUNTER_PHRASES: Readonly<Record<string, EncounterPhraseSpec>> = {
  trench_outpost: {
    id: 'trench_outpost',
    label: 'TRENCH OUTPOST',
    sectionId: 's1_intro',
    lengthBands: 3,
    enemies: [
      { kind: 'barricade', offset: 2 },
      { kind: 'trooper', offset: 3 },
    ],
  },
  barricade_pair: {
    id: 'barricade_pair',
    label: 'BARRICADE LINE',
    sectionId: 's1_verse',
    lengthBands: 4,
    enemies: [
      { kind: 'barricade', offset: 2 },
      { kind: 'trooper', offset: 3 },
      { kind: 'trooper', offset: 4 },
    ],
  },
  shield_phalanx: {
    id: 'shield_phalanx',
    label: 'IRON SHIELD WALL',
    sectionId: 's1_verse',
    lengthBands: 4,
    enemies: [
      { kind: 'shield_bearer', offset: 2 },
      { kind: 'trooper', offset: 3 },
      { kind: 'gunner', offset: 4 },
    ],
  },
  guarded_volley_cell: {
    id: 'guarded_volley_cell',
    label: 'LOOTA CELL BLOCK',
    sectionId: 's1_verse',
    lengthBands: 3,
    enemies: [{ kind: 'trooper', offset: 2 }],
    cell: {
      offset: 3,
      teachesCommand: 'volley',
      grantsUnit: 'lootas',
      label: 'LOOTA CELL (TEACHES VOLLEY)',
    },
  },
  gunner_nest: {
    id: 'gunner_nest',
    label: 'GUNNER NEST',
    sectionId: 's1_chorus',
    lengthBands: 4,
    enemies: [
      { kind: 'barricade', offset: 1 },
      { kind: 'gunner', offset: 3 },
      { kind: 'gunner', offset: 4 },
    ],
  },
  brute_gate: {
    id: 'brute_gate',
    label: 'SIEGE BRUTE GATE',
    sectionId: 's1_chorus',
    lengthBands: 3,
    enemies: [
      { kind: 'brute', offset: 2 },
      { kind: 'trooper', offset: 2 },
      { kind: 'gunner', offset: 3 },
    ],
  },
  foundry_vanguard: {
    id: 'foundry_vanguard',
    label: 'FOUNDRY VANGUARD',
    sectionId: 's2_industrial',
    lengthBands: 3,
    enemies: [
      { kind: 'shield_bearer', offset: 2 },
      { kind: 'gunner', offset: 3 },
    ],
  },
  charge_cell_raid: {
    id: 'charge_cell_raid',
    label: 'RAIDER CELL RAID',
    sectionId: 's2_industrial',
    lengthBands: 3,
    enemies: [{ kind: 'barricade', offset: 2 }],
    cell: {
      offset: 3,
      teachesCommand: 'charge',
      grantsUnit: 'boyz',
      label: 'RAIDER CELL (TEACHES CHARGE)',
    },
    hasSilenceCall: true,
  },
  retreat_cell_raid: {
    id: 'retreat_cell_raid',
    label: 'SHIELD CELL RAID',
    sectionId: 's2_industrial',
    lengthBands: 3,
    enemies: [{ kind: 'trooper', offset: 2 }],
    cell: {
      offset: 3,
      teachesCommand: 'retreat',
      grantsUnit: 'shield_boyz',
      label: 'SHIELD CELL (TEACHES RETREAT)',
    },
    hasSilenceCall: true,
  },
  mortar_battery: {
    id: 'mortar_battery',
    label: 'SIEGE MORTAR BATTERY',
    sectionId: 's2_industrial',
    lengthBands: 4,
    enemies: [
      { kind: 'shield_bearer', offset: 2 },
      { kind: 'mortar', offset: 4 },
    ],
  },
  elite_forge: {
    id: 'elite_forge',
    label: 'WAR-CALLER & MORTAR!',
    sectionId: 's2_shred',
    lengthBands: 4,
    enemies: [
      { kind: 'brute', offset: 2 },
      { kind: 'elite', offset: 3 },
      { kind: 'mortar', offset: 4 },
    ],
  },
  altar_guard: {
    id: 'altar_guard',
    label: 'ALTAR VANGUARD',
    sectionId: 's3_boss_march',
    lengthBands: 3,
    enemies: [
      { kind: 'shield_bearer', offset: 1 },
      { kind: 'elite', offset: 2 },
      { kind: 'mortar', offset: 3 },
    ],
  },
  rally_cell_altar: {
    id: 'rally_cell_altar',
    label: 'SHAMAN CELL',
    sectionId: 's3_boss_march',
    lengthBands: 3,
    enemies: [
      { kind: 'trooper', offset: 2 },
      { kind: 'gunner', offset: 3 },
    ],
    cell: {
      offset: 3,
      teachesCommand: 'rally',
      grantsUnit: 'shield_boyz',
      label: 'SHAMAN CELL (TEACHES RALLY)',
    },
    hasSilenceCall: true,
  },
  champion_throne: {
    id: 'champion_throne',
    label: 'PLAGUE SOVEREIGN!',
    sectionId: 's3_boss_climax',
    lengthBands: 4,
    enemies: [
      { kind: 'champion', offset: 2 },
      { kind: 'gunner', offset: 4 },
    ],
  },
};

function buildStageFromPhrases(
  stage: 1 | 2 | 3,
  title: string,
  bpm: number,
  songBeats: number,
  hasChampion: boolean,
  bossLabel: string,
  phraseIds: readonly string[],
): StageConfig {
  const encounters: PlacedEncounter[] = [];
  const sections: SongSectionRef[] = [];
  let posCursor = 1;
  let beatCursor = 0;

  for (const pid of phraseIds) {
    const phrase = ENCOUNTER_PHRASES[pid];
    if (!phrase) throw new Error(`Unknown encounter phrase ${pid}`);
    const startPos = posCursor;
    const endPos = posCursor + phrase.lengthBands;
    encounters.push({ phrase, startPos, endPos });
    posCursor = endPos;

    const sec = MUSIC_SECTIONS[phrase.sectionId];
    const beats = (sec?.bars ?? 4) * 4;
    sections.push({
      sectionId: phrase.sectionId,
      startBeat: beatCursor,
      endBeat: beatCursor + beats,
      label: phrase.label,
    });
    beatCursor += beats;
  }

  return {
    stage,
    title,
    bpm,
    songBeats: Math.max(songBeats, beatCursor),
    hasChampion,
    bossLabel,
    sections,
    encounters,
    stageGoalPos: posCursor,
  };
}

export function buildCampaignStages(
  seed: number,
  difficultyTier: number,
  bonusBpm = 0,
): readonly [StageConfig, StageConfig, StageConfig] {
  const rng = createRng(seed);
  const tierBpm = Math.min(20, Math.max(0, difficultyTier) * 5) + bonusBpm;

  const s1Mid = rng.next() > 0.5 ? 'shield_phalanx' : 'gunner_nest';
  const s1 = buildStageFromPhrases(
    1,
    'STAGE 1 · BREACH',
    100 + tierBpm,
    216,
    false,
    'TRENCH GATE BASTION',
    ['trench_outpost', 'guarded_volley_cell', s1Mid, 'brute_gate'],
  );

  // R5: Always include `retreat_cell_raid` BEFORE `elite_forge` (Mortar) so Retreat is guaranteed available!
  const s2 = buildStageFromPhrases(
    2,
    'STAGE 2 · ESCALATION',
    112 + tierBpm,
    224,
    false,
    'IRON CITADEL FORGE',
    ['foundry_vanguard', 'retreat_cell_raid', 'elite_forge'],
  );

  const s3 = buildStageFromPhrases(
    3,
    'STAGE 3 · RIVAL GOD CHAMPION',
    124 + tierBpm,
    256,
    true,
    'PLAGUE SOVEREIGN',
    ['altar_guard', 'rally_cell_altar', 'champion_throne'],
  );

  return [s1, s2, s3];
}
