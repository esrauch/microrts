/**
 * Catchy Multi-Section Heavy-Metal Songs & Transcribed 2-Lane Note Charts for
 * Space Orc Rhythm Commander (Battlefield-as-Note-Highway).
 *
 * Every chart note is directly transcribed to the song's kicks, snares, guitar gallops,
 * crash cymbals, and synth holds — zero monotonous 1-2-3-4 metronomes!
 */
import { createRng } from '../game/rng';
import type {
  BoonFamily,
  BoonSpec,
  ChartNoteSpec,
  ChartQteSpec,
  CommanderArchetypeSpec,
  CommanderTraitSpec,
  MusicSectionSpec,
  NoteKind,
  NoteLane,
  SongSectionRef,
  StageSongConfig,
} from './types';

// =============================================================================
// 1. Commanders & Traits
// =============================================================================

export const COMMANDER_ARCHETYPES: readonly CommanderArchetypeSpec[] = [
  {
    id: 'ironjaw',
    name: 'Ironjaw',
    title: 'Breach Warboss',
    specialty: 'Perfect hits deal +25% Boss crush & a bigger Morale gauge',
    rarity: 'common',
    startingFamily: 'brutality',
    starterPerk: 'cleave_power',
    startingMorale: 120,
    heatGainMul: 1.0,
    unlockCost: 0,
  },
  {
    id: 'sneak_boss',
    name: 'Grim-Stalker',
    title: 'Shadow Raider',
    specialty: 'Alternating L↔R hits fire bonus Flank Crits (+Heat & Boss dmg)',
    rarity: 'rare',
    startingFamily: 'cunning',
    starterPerk: 'flank_switch',
    startingMorale: 100,
    heatGainMul: 1.1,
    unlockCost: 0,
  },
  {
    id: 'scrap_mek',
    name: 'Voltgrip',
    title: 'Scrap-Tinker',
    specialty: 'Hold Bunkers & BOTH Slams surge +40% Heat & shock Boss',
    rarity: 'epic',
    startingFamily: 'rhythm',
    starterPerk: 'hold_overcharge',
    startingMorale: 100,
    heatGainMul: 1.2,
    unlockCost: 120,
  },
];

export const COMMANDER_TRAITS: readonly CommanderTraitSpec[] = [
  {
    id: 'blood_drunk',
    name: 'Blood-Drunk',
    upside: '+35% Heat gain on every hit',
    downside: '-12% Perfect timing window',
    heatGainMul: 1.35,
    windowMul: 0.88,
  },
  {
    id: 'heavy_footed',
    name: 'Iron-Shod',
    upside: '+20 Max Warband Morale',
    downside: '+5 BPM faster track speed',
    bonusMorale: 20,
    bonusBpm: 5,
  },
  {
    id: 'tone_deaf',
    name: 'Tin-Eared',
    upside: '+25% War-Scrap payout',
    downside: 'Quieter hi-hat pulse (trust the riff!)',
    scrapMul: 1.25,
    softAudioCue: true,
  },
  {
    id: 'red_painted',
    name: 'Red-Painted',
    upside: '+20% Heat & +15% Scrap',
    downside: '+7 BPM turbo tempo',
    heatGainMul: 1.2,
    scrapMul: 1.15,
    bonusBpm: 7,
  },
];

// =============================================================================
// 2. 12 Highway-Changing War God Boons (3 families × 4)
// =============================================================================

function boon(
  id: string,
  name: string,
  family: BoonFamily,
  kind: BoonSpec['kind'],
  desc: string,
  levels: readonly [string, string, string],
  unlockCost = 0,
): BoonSpec {
  return { id, name, family, kind, desc, levels, maxLevel: 3, unlockCost };
}

export const WAR_GOD_BOONS: readonly BoonSpec[] = [
  // BRUTALITY
  boon(
    'hazard_smasher',
    'Hazard Smasher',
    'brutality',
    'beat_kit',
    'Rewrites Red Mines: tap them on Perfect to SMASH them for massive Heat & Boss damage!',
    ['+15 Heat, 3 Boss dmg', '+22 Heat, 5 Boss dmg', '+30 Heat, 7 Boss dmg'],
  ),
  boon(
    'gunner_stem',
    'Heavy Gunners',
    'brutality',
    'army_stem',
    'Rotary Gunner joins (+ harmony stem); every 4th Perfect fires a heavy barrage into the Boss.',
    ['3 bonus Boss dmg', '5 bonus Boss dmg', '7 bonus Boss dmg'],
  ),
  boon(
    'double_up',
    'Twin-Drum Slam',
    'brutality',
    'beat_kit',
    'BOTH-lane crash slams trigger a massive shockwave and stagger the Boss.',
    ['+4 Boss dmg, +10 Heat', '+7 Boss dmg, +16 Heat', '+10 Boss dmg, +24 Heat'],
  ),
  boon(
    'chainsaw_hold',
    'Chainsaw Breach',
    'brutality',
    'beat_kit',
    'Holding Armored Bunkers deals 2×+ Boss damage and surges huge Heat on release.',
    ['+15 Heat, 2× Hold dmg', '+25 Heat, 14 Hold dmg', '+35 Heat, 18 Hold dmg'],
  ),

  // CUNNING
  boon(
    'flank_lightning',
    'Flank Lightning',
    'cunning',
    'beat_kit',
    'Alternating Left ↔ Right hits arcs chain-lightning into the Boss and builds bonus Heat.',
    ['+1 Boss dmg, +3 Heat', '+2 Boss dmg, +5 Heat', '+3 Boss dmg, +8 Heat'],
  ),
  boon(
    'parry_surge',
    'Plasma Reflector',
    'cunning',
    'beat_kit',
    'Hitting cyan Plasma Orbs reflects supercharged beams that stagger the Boss.',
    ['×2 Parry dmg', '×3 Parry dmg + +10 Heat', '×4 Parry + Perfect Parries heal 8 Morale'],
  ),
  boon(
    'sharp_eyes',
    'Razor Groove',
    'cunning',
    'beat_kit',
    'Expands your Perfect timing window across every note type.',
    ['+18ms Perfect', '+30ms Perfect', '+45ms Perfect'],
  ),
  boon(
    'scrap_magnet',
    'Plunder Crew',
    'cunning',
    'army_stem',
    'Every Perfect loots extra Scrap, and smashed Prison Cells pay out a bounty.',
    ['+2 Scrap/Perfect, +10/cell', '+4 Scrap/Perfect, +20/cell', '+6 Scrap/Perfect, +30/cell'],
    80,
  ),

  // RHYTHM
  boon(
    'overclock_heat',
    'Overdrive Furnace',
    'rhythm',
    'heat_finale',
    'Overdrive Rok-Drop arms sooner, so its Fever comes around more often.',
    ['Arms at 75 Heat', 'Arms at 62 Heat', 'Arms at 50 Heat'],
  ),
  boon(
    'iron_groove',
    'Iron Groove',
    'rhythm',
    'beat_kit',
    'Auto-shields your first misses each stage (protects Morale AND keeps your combo alive!).',
    ['2 shields/stage', '4 shields/stage', '6 shields/stage'],
  ),
  boon(
    'vamp_chant',
    'Blood Chant-Back',
    'rhythm',
    'army_stem',
    'Every Warband Chant-Back heals Morale and fires a green shockwave!',
    ['Heals 12 Morale', 'Heals 12 Morale + 4 Boss dmg', 'Heals 12 Morale + 8 Boss dmg'],
    90,
  ),
  boon(
    'fever_surge',
    'Waaagh! Fever',
    'rhythm',
    'heat_finale',
    'Overdrive Fever lasts longer (Fever doubles hit damage, Heat and Morale refill).',
    ['12 beats Fever', '16 beats Fever', '20 beats Fever'],
  ),
];

export const FAMILY_SYNERGIES: Readonly<Record<BoonFamily, readonly [string, string]>> = {
  brutality: ['2pc: +25% Boss damage on Perfects', '3pc: BOTH slams auto-clear nearby mines!'],
  cunning: ['2pc: +20% War-Scrap loot', '3pc: Flank switches always count as Perfect!'],
  rhythm: ['2pc: Overdrive costs -15 Heat', '3pc: Chant-Back triggers every 8 hits!'],
};

// =============================================================================
// 3. Catchy Multi-Section Heavy-Metal Soundtracks (Full Melodies, Zero Monotony!)
// =============================================================================

function rep(pat: readonly number[], bars: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < bars; i++) out.push(...pat);
  return out;
}

export const MUSIC_SECTIONS: Readonly<Record<string, MusicSectionSpec>> = {
  // ---------------- STAGE 1: SCORCHED TRENCH (D Minor, 108 BPM) ----------------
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
    // Catchy Metal Slug / TMNT arcade guitar riff!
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
    // Soaring heroic chorus hook!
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

  // ---------------- STAGE 2: IRON FOUNDRY (E Minor, 118 BPM) ----------------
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

  // ---------------- STAGE 3: PLAGUE SOVEREIGN BOSS (C# Phrygian, 128 BPM) ----------------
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
    // Menacing heavy-metal boss theme in C# Phrygian!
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
// 4. Handcrafted Catchy 4-Bar Chart Patterns (Transcribed to the Melodies!)
// =============================================================================

type PatternEntry = readonly [
  beatOffset: number,
  lane: NoteLane,
  kind: NoteKind,
  duration?: number,
];

function emitPattern(
  out: ChartNoteSpec[],
  startBeat: number,
  pattern: readonly PatternEntry[],
  mirror: boolean,
): void {
  for (const [off, lane, kind, dur] of pattern) {
    const mapped: NoteLane = !mirror || lane === 'both' ? lane : lane === 'left' ? 'right' : 'left';
    out.push({
      beat: startBeat + off,
      lane: mapped,
      kind,
      ...(dur ? { duration: dur } : {}),
    });
  }
}

// Intro (4 bars = 16 beats): warm count-in on beat 4 -> catchy stomping march + first gallop!
const PAT_S1_INTRO: readonly PatternEntry[] = [
  [4, 'left', 'trooper'],
  [6, 'right', 'trooper'],
  [8, 'left', 'trooper'],
  [9, 'right', 'trooper'],
  [10, 'left', 'trooper'],
  [11, 'right', 'plasma'],
  [12, 'left', 'trooper'],
  [13, 'left', 'trooper'],
  [14, 'right', 'trooper'],
  [15, 'both', 'both'],
];

// Stage 1 Verse: groovy alternating gallops (`1, 2, 2.5, 3`) + Plasma Parry!
const PAT_S1_VERSE: readonly PatternEntry[] = [
  [0, 'left', 'trooper'],
  [1, 'right', 'trooper'],
  [1.5, 'left', 'trooper'],
  [2, 'right', 'trooper'],
  [3, 'left', 'plasma'],
  [4, 'right', 'trooper'],
  [4.5, 'left', 'trooper'],
  [5, 'right', 'trooper'],
  [6, 'left', 'trooper'],
  [7, 'right', 'plasma'],
  [8, 'left', 'hold', 2],
  [11, 'right', 'trooper'],
  [12, 'left', 'trooper'],
  [12.5, 'right', 'trooper'],
  [13, 'left', 'trooper'],
  [14, 'right', 'trooper'],
  [15, 'both', 'both'],
];

// Cell Breach + Red Mine Weave (exciting contrast: smash green Cell, dodge red Mine!)
const PAT_CELL_BREACH: readonly PatternEntry[] = [
  [0, 'left', 'trooper'],
  [1, 'right', 'mine'], // DO NOT TAP right!
  [2, 'left', 'trooper'],
  [3, 'right', 'cell'], // Smash green Prison Cell!
  [4, 'left', 'plasma'],
  [5, 'right', 'trooper'],
  [5.5, 'left', 'trooper'],
  [6, 'right', 'trooper'],
  [7, 'left', 'mine'],
  [8, 'right', 'hold', 2],
  [11, 'left', 'plasma'],
  [12, 'right', 'trooper'],
  [13, 'left', 'trooper'],
  [14, 'right', 'trooper'],
  [15, 'both', 'both'],
];

// Stage 1 Chorus Drop: exhilarating arcade melody syncopation + Bunker Hold + Big Crash!
const PAT_S1_CHORUS: readonly PatternEntry[] = [
  [0, 'both', 'both'],
  [1, 'left', 'trooper'],
  [1.5, 'right', 'trooper'],
  [2, 'left', 'trooper'],
  [3, 'right', 'plasma'],
  [4, 'left', 'trooper'],
  [4.5, 'right', 'trooper'],
  [5, 'left', 'trooper'],
  [6, 'right', 'mine'],
  [7, 'left', 'plasma'],
  [8, 'right', 'trooper'],
  [8.5, 'left', 'trooper'],
  [9, 'right', 'trooper'],
  [10, 'left', 'hold', 2],
  [13, 'right', 'trooper'],
  [13.5, 'left', 'trooper'],
  [14, 'right', 'trooper'],
  [15, 'both', 'both'],
];

// Stage 2 Industrial Riff: faster syncopated gallops, plasma parries & mine weaves!
const PAT_S2_INDUSTRIAL: readonly PatternEntry[] = [
  [0, 'left', 'trooper'],
  [0.5, 'left', 'trooper'],
  [1, 'right', 'trooper'],
  [2, 'left', 'plasma'],
  [3, 'right', 'trooper'],
  [3.5, 'left', 'trooper'],
  [4, 'right', 'trooper'],
  [5, 'left', 'mine'],
  [6, 'right', 'plasma'],
  [7, 'left', 'trooper'],
  [8, 'right', 'hold', 2],
  [10.5, 'left', 'trooper'],
  [11, 'left', 'trooper'],
  [12, 'right', 'trooper'],
  [12.5, 'left', 'trooper'],
  [13, 'right', 'trooper'],
  [14, 'left', 'plasma'],
  [15, 'both', 'both'],
];

// Stage 2 Shred Chorus: high-energy double gallops + twin holds + big crash!
const PAT_S2_SHRED: readonly PatternEntry[] = [
  [0, 'both', 'both'],
  [1, 'left', 'trooper'],
  [1.5, 'right', 'trooper'],
  [2, 'left', 'trooper'],
  [2.5, 'right', 'trooper'],
  [3, 'left', 'plasma'],
  [4, 'right', 'hold', 2],
  [6.5, 'left', 'trooper'],
  [7, 'right', 'mine'],
  [8, 'left', 'trooper'],
  [8.5, 'right', 'trooper'],
  [9, 'left', 'trooper'],
  [10, 'right', 'plasma'],
  [11, 'left', 'cell'],
  [12, 'right', 'trooper'],
  [12.5, 'left', 'trooper'],
  [13, 'right', 'trooper'],
  [13.5, 'left', 'trooper'],
  [14, 'right', 'plasma'],
  [15, 'both', 'both'],
];

// Stage 3 Boss Assault: heavy-metal Plague Sovereign volley + Plasma Parries + Sweeps!
const PAT_S3_BOSS: readonly PatternEntry[] = [
  [0, 'both', 'both'],
  [1, 'left', 'plasma'],
  [2, 'right', 'plasma'],
  [2.5, 'left', 'trooper'],
  [3, 'right', 'trooper'],
  [4, 'left', 'hold', 2],
  [6.5, 'right', 'trooper'],
  [7, 'left', 'mine'],
  [8, 'right', 'plasma'],
  [8.5, 'left', 'trooper'],
  [9, 'right', 'trooper'],
  [10, 'left', 'plasma'],
  [11, 'right', 'mine'],
  [12, 'left', 'trooper'],
  [12.5, 'right', 'trooper'],
  [13, 'left', 'trooper'],
  [13.5, 'right', 'trooper'],
  [14, 'left', 'plasma'],
  [15, 'both', 'both'],
];

// Stage 3 Climax Finale: thrilling drum-roll shred into the FINAL NUKE SLAM!
const PAT_S3_FINALE: readonly PatternEntry[] = [
  [0, 'both', 'both'],
  [1, 'left', 'plasma'],
  [1.5, 'right', 'trooper'],
  [2, 'left', 'trooper'],
  [2.5, 'right', 'plasma'],
  [3, 'left', 'trooper'],
  [4, 'right', 'hold', 2],
  [6.5, 'left', 'plasma'],
  [7, 'right', 'plasma'],
  [8, 'left', 'trooper'],
  [8.5, 'right', 'trooper'],
  [9, 'left', 'trooper'],
  [9.5, 'right', 'trooper'],
  [10, 'both', 'both'],
  [11, 'left', 'plasma'],
  [12, 'left', 'trooper'],
  [12.5, 'right', 'trooper'],
  [13, 'left', 'trooper'],
  [13.5, 'right', 'trooper'],
  [14, 'both', 'both'],
  [15, 'both', 'both'],
];

function buildStageSong(
  stage: 1 | 2 | 3,
  title: string,
  bpm: number,
  hasBoss: boolean,
  bossLabel: string,
  sectionPlan: readonly {
    sectionId: string;
    label: string;
    pattern: readonly PatternEntry[];
    allowMirror?: boolean;
  }[],
  rawQtes: readonly ChartQteSpec[],
  seed: number,
): StageSongConfig {
  const rng = createRng(seed);
  const sections: SongSectionRef[] = [];
  const rawNotes: ChartNoteSpec[] = [];
  let cursor = 0;

  for (const s of sectionPlan) {
    const spec = MUSIC_SECTIONS[s.sectionId];
    const beats = (spec?.bars ?? 4) * 4;
    sections.push({
      sectionId: s.sectionId,
      startBeat: cursor,
      endBeat: cursor + beats,
      label: s.label,
    });
    const mirror = Boolean(s.allowMirror) && rng.next() > 0.5;
    emitPattern(rawNotes, cursor, s.pattern, mirror);
    cursor += beats;
  }

  const qtes: ChartQteSpec[] = rawQtes.map((q) => ({
    ...q,
    mirrored: q.kind === 'chain' ? rng.next() > 0.5 : Boolean(q.mirrored),
  }));

  // Carve clean breathing gaps around every QTE set-piece so highway notes never collide!
  const notes = rawNotes
    .filter((n) => {
      const nStart = n.beat;
      const nEnd = n.beat + (n.duration ?? 0);
      for (const q of qtes) {
        if (nEnd >= q.startBeat - 0.75 && nStart <= q.endBeat + 0.75) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => a.beat - b.beat);

  return {
    stage,
    title,
    bpm,
    totalBeats: cursor + 2, // 2-beat crash tail after final note
    hasBoss,
    bossLabel,
    sections,
    notes,
    qtes,
  };
}

export function buildCampaignStages(
  seed: number,
  difficultyTier: number,
  bonusBpm = 0,
): readonly [StageSongConfig, StageSongConfig, StageSongConfig] {
  const tierBpm = Math.min(20, Math.max(0, difficultyTier) * 5) + bonusBpm;

  const s1 = buildStageSong(
    1,
    'STAGE 1 · SCORCHED TRENCH',
    108 + tierBpm,
    false,
    'TRENCH GATE BASTION',
    [
      { sectionId: 's1_intro', label: 'WAR-DRUMS ROLL OUT', pattern: PAT_S1_INTRO },
      { sectionId: 's1_verse', label: 'TRENCH GALLOP', pattern: PAT_S1_VERSE, allowMirror: true },
      {
        sectionId: 's1_verse',
        label: 'CELL BLOCK BREACH',
        pattern: PAT_CELL_BREACH,
        allowMirror: true,
      },
      {
        sectionId: 's1_chorus',
        label: 'BASTION ASSAULT!',
        pattern: PAT_S1_CHORUS,
        allowMirror: true,
      },
    ],
    [
      {
        kind: 'chain',
        startBeat: 24,
        endBeat: 28,
        label: 'ZIGZAG CHAIN SWIPE!',
        chainNodes: 3,
      },
      {
        kind: 'mash',
        startBeat: 52,
        endBeat: 56,
        label: 'IRON RAM CLASH! MASH!',
        targetHits: 8,
      },
    ],
    seed ^ 0x101,
  );

  const s2 = buildStageSong(
    2,
    'STAGE 2 · IRON FOUNDRY',
    118 + tierBpm,
    false,
    'IRON CITADEL FORGE',
    [
      {
        sectionId: 's2_industrial',
        label: 'FOUNDRY MARCH',
        pattern: PAT_S2_INDUSTRIAL,
        allowMirror: true,
      },
      {
        sectionId: 's2_industrial',
        label: 'SLAG CAGE RAID',
        pattern: PAT_CELL_BREACH,
        allowMirror: true,
      },
      { sectionId: 's2_shred', label: 'MOLTEN SHRED!', pattern: PAT_S2_SHRED, allowMirror: true },
      {
        sectionId: 's2_shred',
        label: 'FORGE BREAKTHROUGH!',
        pattern: PAT_S1_CHORUS,
        allowMirror: true,
      },
    ],
    [
      {
        kind: 'stealth',
        startBeat: 20,
        endBeat: 24,
        label: 'SEARCHLIGHT SWEEP! HOLD FIRE!',
      },
      {
        kind: 'chain',
        startBeat: 40,
        endBeat: 44,
        label: 'FOUNDRY CHAIN SWIPE!',
        chainNodes: 4,
      },
      {
        kind: 'mash',
        startBeat: 56,
        endBeat: 60,
        label: 'DREADNOUGHT CLASH! MASH!',
        targetHits: 10,
      },
    ],
    seed ^ 0x202,
  );

  const s3 = buildStageSong(
    3,
    'STAGE 3 · PLAGUE SOVEREIGN',
    128 + tierBpm,
    true,
    'PLAGUE SOVEREIGN',
    [
      {
        sectionId: 's3_boss_march',
        label: 'BOSS: PLAGUE SOVEREIGN!',
        pattern: PAT_S3_BOSS,
        allowMirror: true,
      },
      {
        sectionId: 's3_boss_march',
        label: 'ALTAR CELL RESCUE',
        pattern: PAT_CELL_BREACH,
        allowMirror: true,
      },
      {
        sectionId: 's3_boss_climax',
        label: 'SOVEREIGN OVERDRIVE!',
        pattern: PAT_S3_BOSS,
        allowMirror: true,
      },
      { sectionId: 's3_boss_climax', label: 'WAR GOD FINALE!!', pattern: PAT_S3_FINALE },
    ],
    [
      {
        kind: 'stealth',
        startBeat: 20,
        endBeat: 24,
        label: 'ALTAR SEARCHLIGHT! STAY SILENT!',
      },
      {
        kind: 'mash',
        startBeat: 40,
        endBeat: 44,
        label: 'SOVEREIGN CLAW CLASH! MASH!',
        targetHits: 11,
      },
      {
        kind: 'finale',
        startBeat: 52,
        endBeat: 64,
        label: 'BIG FINALE: LOCK → ARM → PAINT → DETONATE!',
      },
    ],
    seed ^ 0x303,
  );

  return [s1, s2, s3];
}
