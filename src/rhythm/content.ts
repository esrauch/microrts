/**
 * Tactical content for Space Orc Rhythm Commander:
 * - 3 distinct Commander archetypes (with real gameplay starter perks, not just % tweaks)
 * - 4 mechanical upside/downside Traits
 * - 12 Balatro-style rule-breaking War God Boons across 3 families (Brutality / Cunning / Rhythm)
 * - 4 driving War-Metal grooves (stripped back so player taps ARE the lead guitar/snare/toms!)
 * - Authored 2-lane tactical wave pools per stage, assembled deterministically by seed
 */
import { createRng, type Rng } from '../game/rng';
import type {
  BoonFamily,
  BoonSpec,
  CommanderArchetypeSpec,
  CommanderTraitSpec,
  MusicGrooveSpec,
  StageConfig,
  WaveTemplateSpec,
} from './types';

// =============================================================================
// 1. Commanders & Traits (1-run weighted draft)
// =============================================================================

export const COMMANDER_ARCHETYPES: readonly CommanderArchetypeSpec[] = [
  {
    id: 'ironjaw',
    name: 'Ironjaw',
    title: 'Breach Warboss',
    specialty: 'Perfect Strikes pierce Bunker armor (+1 Heart)',
    rarity: 'common',
    startingFamily: 'brutality',
    starterPerk: 'pierce_perfect',
    startingHearts: 6,
    heatGainMul: 1.0,
    unlockCost: 0,
  },
  {
    id: 'sneak_boss',
    name: 'Grim-Stalker',
    title: 'Shadow Raider',
    specialty: 'Striking right after SWAP deals +1 piercing Flank Crit',
    rarity: 'rare',
    startingFamily: 'cunning',
    starterPerk: 'flank_crit',
    startingHearts: 5,
    heatGainMul: 1.1,
    unlockCost: 0,
  },
  {
    id: 'scrap_mek',
    name: 'Voltgrip',
    title: 'Scrap-Tinker',
    specialty: 'Parries shock BOTH lanes + +20% Heat gain',
    rarity: 'epic',
    startingFamily: 'rhythm',
    starterPerk: 'parry_spark',
    startingHearts: 5,
    heatGainMul: 1.2,
    unlockCost: 120,
  },
];

export const COMMANDER_TRAITS: readonly CommanderTraitSpec[] = [
  {
    id: 'blood_drunk',
    name: 'Blood-Drunk',
    upside: '+35% Heat gain on every hit',
    downside: '-15% Guard timing window',
    heatGainMul: 1.35,
    guardWindowMul: 0.85,
  },
  {
    id: 'heavy_footed',
    name: 'Iron-Shod',
    upside: '+1 Max Warband Heart',
    downside: '+6 BPM faster enemy tempo',
    bonusHearts: 1,
    bonusBpm: 6,
  },
  {
    id: 'tone_deaf',
    name: 'Tin-Eared',
    upside: '+25% War-Scrap payout',
    downside: 'Quieter pulse hats (read the war-drummers!)',
    scrapMul: 1.25,
    softAudioCue: true,
  },
  {
    id: 'red_painted',
    name: 'Red-Painted',
    upside: 'SWAPping lanes stokes +8 bonus Heat',
    downside: '+8 BPM faster track speed',
    swapBonusHeat: 8,
    bonusBpm: 8,
  },
];

// =============================================================================
// 2. 12 Rule-Breaking War God Boons (3 families × 4, each levels 1–3)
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
  // BRUTALITY — Aggressive offense, lane slams, and brutal counters
  boon(
    'blood_frenzy',
    'Blood-Drum Frenzy',
    'brutality',
    'beat_kit',
    '4 pure STRIKEs in a row ignite a flame sweep across BOTH lanes.',
    ['2 dmg flame sweep', '3 dmg + pierces armor', '4 dmg + +12 Heat'],
  ),
  boon(
    'battering_ram',
    'Battering Ram',
    'brutality',
    'beat_kit',
    'SWAPping lanes on beat slams the front enemy in the destination lane.',
    ['1 dmg slam', '2 dmg + cracks armor', '3 dmg + stuns 1 beat'],
  ),
  boon(
    'ricochet_bulwark',
    'Ricochet Bulwark',
    'brutality',
    'beat_kit',
    'Parrying with GUARD blasts a piercing bolt down BOTH lanes.',
    ['2 dmg both lanes', '3 dmg both lanes', '4 dmg + +15 Heat'],
  ),
  boon(
    'gunner_stem',
    'Heavy Gunners',
    'brutality',
    'army_stem',
    'Rotary Gunner joins your line (+ brass stem); Perfect STRIKEs splash the other lane.',
    ['1 splash dmg', '1 piercing splash', '2 piercing splash'],
  ),

  // CUNNING — Timing tricks, flanking weaves, and backline piercing
  boon(
    'rail_charge',
    'Rail-Slug Charge',
    'cunning',
    'beat_kit',
    'Skipping 1 beat (or Guarding) charges your next STRIKE to pierce the WHOLE lane.',
    ['+2 lane-pierce dmg', '+3 lane-pierce dmg', '+4 lane-pierce + stun'],
  ),
  boon(
    'double_time',
    'Double-Time Dakka',
    'cunning',
    'beat_kit',
    'Unlocks off-beat (&) double-taps on STRIKE for rapid burst volleys!',
    ['1 dmg off-beat shot', '1 dmg + +5 Heat', '2 dmg off-beat shot'],
  ),
  boon(
    'ambush_flank',
    'Ambush Flank',
    'cunning',
    'beat_kit',
    'Your first STRIKE after a SWAP deals a guaranteed armor-piercing Flank Crit.',
    ['+2 Flank dmg', '+3 Flank dmg', '+4 Flank + +10 Heat'],
  ),
  boon(
    'scrap_magnet',
    'Plunder Crew',
    'cunning',
    'army_stem',
    'Kills drop extra War-Scrap; smashing a Prison Cell fires a free shockwave.',
    ['+4 Scrap/kill, 2 dmg cell', '+7 Scrap/kill, 3 dmg cell', '+10 Scrap/kill, 4 dmg cell'],
    80,
  ),

  // RHYTHM — Groove mastery, Overdrive engines, and perfection streaks
  boon(
    'thunder_chant',
    'Thunder Chant',
    'rhythm',
    'heat_finale',
    'Every 4-Perfect Warband Chant-Back slams BOTH lanes with a drum shockwave.',
    ['2 dmg both lanes', '3 dmg + cracks armor', '4 dmg + +15 Heat'],
  ),
  boon(
    'overclock_heat',
    'Overdrive Furnace',
    'rhythm',
    'heat_finale',
    'Overdrive Rok-Drop arms sooner and hits even harder.',
    ['Arms at 75 Heat (5 dmg)', 'Arms at 65 Heat (6 dmg)', 'Arms at 55 Heat (7 dmg)'],
  ),
  boon(
    'tempo_shield',
    'Iron Groove',
    'rhythm',
    'beat_kit',
    'First off-beat misses each stage auto-save as Good and keep your combo alive.',
    ['2 saves/stage', '4 saves/stage', '6 saves/stage'],
  ),
  boon(
    'war_rally',
    'Blood Rally',
    'rhythm',
    'army_stem',
    'Clearing a Wave without taking damage restores +1 Heart and stokes Heat.',
    ['+1 Heart, +15 Heat', '+1 Heart, +25 Heat', '+1 Heart, +35 Heat'],
    90,
  ),
];

export const FAMILY_SYNERGIES: Readonly<Record<BoonFamily, readonly [string, string]>> = {
  brutality: ['2pc: +1 dmg on every 4th STRIKE', '3pc: All STRIKEs pierce armor!'],
  cunning: ['2pc: SWAP + STRIKE gains +6 Heat', '3pc: All kills splash 1 dmg across!'],
  rhythm: ['2pc: Overdrive costs -15 Heat', '3pc: Chant-Backs heal +1 Heart!'],
};

// =============================================================================
// 3. Player-as-Lead-Instrument Backing Grooves (Bass + Pulse; Player Plays Lead!)
// =============================================================================

function repeatSteps(pattern: readonly number[], bars: number): number[] {
  const out: number[] = [];
  for (let b = 0; b < bars; b++) out.push(...pattern);
  return out;
}

export const MUSIC_GROOVES: Readonly<Record<string, MusicGrooveSpec>> = {
  // Stage 1: Heavy 4/4 War-March in D minor (driving bass + sub-kick; player STRIKE plays D-Phrygian power riff!)
  stage1_breach: {
    id: 'stage1_breach',
    bars: 4,
    feel: 'straight',
    kick: repeatSteps([1, 0, 0, 0, 0.7, 0, 0, 0, 0.95, 0, 0, 0, 0.75, 0, 0.4, 0], 4),
    backbeat: repeatSteps([0, 0, 0, 0, 0.25, 0, 0, 0, 0, 0, 0, 0, 0.3, 0, 0, 0], 4),
    hat: repeatSteps([0.5, 0, 0.25, 0, 0.4, 0, 0.25, 0, 0.5, 0, 0.25, 0, 0.4, 0, 0.3, 0], 4),
    bass: [
      // Bar 1: D2
      38, 0, 38, 0, 38, 0, 0, 0, 41, 0, 38, 0, 40, 0, 0, 0,
      // Bar 2: D2 -> C2
      38, 0, 38, 0, 38, 0, 0, 0, 36, 0, 36, 0, 41, 0, 40, 0,
      // Bar 3: Bb1 -> C2
      34, 0, 34, 0, 34, 0, 0, 0, 36, 0, 36, 0, 38, 0, 0, 0,
      // Bar 4: A1 -> turnaround
      33, 0, 33, 0, 36, 0, 38, 0, 40, 0, 38, 0, 36, 0, 33, 0,
    ],
    // 16 beats (4 bars × 4 beats) — played live by the player's STRIKEs!
    leadRiff: [50, 50, 53, 52, 50, 50, 48, 53, 46, 46, 48, 50, 45, 48, 50, 52],
    brassStem: [
      62, 0, 0, 0, 0, 0, 0, 0, 65, 0, 0, 0, 64, 0, 0, 0, 62, 0, 0, 0, 0, 0, 0, 0, 60, 0, 0, 0, 65,
      0, 0, 0, 58, 0, 0, 0, 0, 0, 0, 0, 60, 0, 0, 0, 62, 0, 0, 0, 57, 0, 0, 0, 60, 0, 0, 0, 62, 0,
      0, 0, 64, 0, 0, 0,
    ],
  },

  // Stage 2: Industrial Iron Foundry in E minor (syncopated chugging bass)
  stage2_foundry: {
    id: 'stage2_foundry',
    bars: 4,
    feel: 'straight',
    kick: repeatSteps([1, 0, 0.35, 0, 0.75, 0, 0, 0, 1, 0, 0.4, 0, 0.8, 0, 0.45, 0], 4),
    backbeat: repeatSteps([0, 0, 0, 0, 0.28, 0, 0, 0, 0, 0, 0, 0, 0.32, 0, 0, 0], 4),
    hat: repeatSteps(
      [0.55, 0, 0.3, 0.15, 0.45, 0, 0.3, 0, 0.55, 0, 0.3, 0.15, 0.45, 0, 0.35, 0],
      4,
    ),
    bass: [
      40, 0, 40, 0, 40, 0, 43, 0, 40, 0, 40, 0, 45, 0, 43, 0, 40, 0, 40, 0, 40, 0, 43, 0, 38, 0, 38,
      0, 43, 0, 40, 0, 36, 0, 36, 0, 36, 0, 40, 0, 38, 0, 38, 0, 43, 0, 40, 0, 35, 0, 35, 0, 38, 0,
      40, 0, 43, 0, 42, 0, 40, 0, 38, 0,
    ],
    leadRiff: [52, 52, 55, 57, 52, 55, 50, 52, 48, 52, 50, 55, 47, 50, 55, 54],
    brassStem: [
      64, 0, 0, 0, 0, 0, 0, 0, 67, 0, 0, 0, 69, 0, 0, 0, 64, 0, 0, 0, 0, 0, 0, 0, 62, 0, 0, 0, 64,
      0, 0, 0, 60, 0, 0, 0, 0, 0, 0, 0, 62, 0, 0, 0, 67, 0, 0, 0, 59, 0, 0, 0, 62, 0, 0, 0, 67, 0,
      0, 0, 66, 0, 0, 0,
    ],
  },

  // Stage 3: Plague Sovereign Altar in C# Phrygian (lurching heavy-metal boss groove)
  stage3_sovereign: {
    id: 'stage3_sovereign',
    bars: 4,
    feel: 'swing',
    kick: repeatSteps([1, 0, 0, 0.4, 0.8, 0, 0, 0, 1, 0, 0.45, 0, 0.85, 0, 0.4, 0], 4),
    backbeat: repeatSteps([0, 0, 0, 0, 0.3, 0, 0, 0, 0, 0, 0, 0, 0.35, 0, 0, 0], 4),
    hat: repeatSteps([0.6, 0, 0.3, 0, 0.45, 0, 0.3, 0.2, 0.6, 0, 0.3, 0, 0.45, 0, 0.4, 0.2], 4),
    bass: [
      37, 0, 37, 0, 38, 0, 37, 0, 40, 0, 37, 0, 42, 0, 40, 0, 37, 0, 37, 0, 38, 0, 37, 0, 35, 0, 35,
      0, 40, 0, 38, 0, 33, 0, 33, 0, 37, 0, 38, 0, 35, 0, 35, 0, 40, 0, 42, 0, 37, 0, 38, 0, 40, 0,
      44, 0, 42, 0, 40, 0, 38, 0, 37, 0,
    ],
    leadRiff: [49, 50, 52, 54, 49, 50, 47, 52, 45, 49, 47, 54, 49, 52, 56, 54],
    brassStem: [
      61, 0, 0, 0, 62, 0, 0, 0, 64, 0, 0, 0, 66, 0, 0, 0, 61, 0, 0, 0, 0, 0, 0, 0, 59, 0, 0, 0, 64,
      0, 0, 0, 57, 0, 0, 0, 61, 0, 0, 0, 59, 0, 0, 0, 66, 0, 0, 0, 61, 0, 0, 0, 64, 0, 0, 0, 68, 0,
      0, 0, 66, 0, 0, 0,
    ],
  },

  // Lull: Warm war-camp drum vamp while choosing your Boon
  lull_camp: {
    id: 'lull_camp',
    bars: 2,
    feel: 'straight',
    kick: repeatSteps([0.7, 0, 0, 0, 0, 0, 0, 0, 0.55, 0, 0, 0, 0, 0, 0, 0], 2),
    backbeat: repeatSteps([0, 0, 0, 0, 0.25, 0, 0, 0, 0, 0, 0, 0, 0.25, 0, 0, 0], 2),
    hat: repeatSteps([0.25, 0, 0.12, 0, 0.2, 0, 0.12, 0, 0.25, 0, 0.12, 0, 0.2, 0, 0.12, 0], 2),
    bass: repeatSteps([38, 0, 0, 0, 0, 0, 41, 0, 38, 0, 0, 0, 36, 0, 0, 0], 2),
    leadRiff: [50, 53, 50, 48, 50, 53, 55, 53],
    brassStem: repeatSteps([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 2),
  },
};

// =============================================================================
// 4. Authored 2-Lane Tactical Wave Templates (Zero Impossible Overlaps!)
// =============================================================================

const STAGE1_WAVES: readonly (readonly WaveTemplateSpec[])[] = [
  // Wave 1 (Intro: learn STRIKE, SWAP & PARRY against staggered Troopers!)
  [
    {
      id: 's1_w1_picket',
      stage: 1,
      waveIndex: 0,
      name: 'OUTER TRENCH PICKET',
      spawns: [
        { kind: 'trooper', lane: 'left', row: 2, hp: 2, initialCooldown: 2 },
        { kind: 'trooper', lane: 'right', row: 1, hp: 2, initialCooldown: 4 },
        { kind: 'trooper', lane: 'left', row: 0, hp: 2, initialCooldown: 6 },
      ],
    },
    {
      id: 's1_w1_ambush',
      stage: 1,
      waveIndex: 0,
      name: 'TRENCH CROSSFIRE',
      spawns: [
        { kind: 'trooper', lane: 'right', row: 2, hp: 2, initialCooldown: 2 },
        { kind: 'trooper', lane: 'left', row: 1, hp: 2, initialCooldown: 4 },
        { kind: 'trooper', lane: 'right', row: 0, hp: 2, initialCooldown: 6 },
      ],
    },
  ],
  // Wave 2 (Prison Cell Pull + Mortar Threat!)
  [
    {
      id: 's1_w2_cell_raid',
      stage: 1,
      waveIndex: 1,
      name: 'CELL BLOCK BREACH',
      spawns: [
        { kind: 'cell', lane: 'right', row: 1, hp: 3, initialCooldown: 99 },
        { kind: 'trooper', lane: 'left', row: 2, hp: 2, initialCooldown: 2 },
        { kind: 'mortar', lane: 'left', row: 0, hp: 3, initialCooldown: 4 },
      ],
    },
    {
      id: 's1_w2_cell_left',
      stage: 1,
      waveIndex: 1,
      name: 'CAPTIVE WARBAND CAGE',
      spawns: [
        { kind: 'cell', lane: 'left', row: 1, hp: 3, initialCooldown: 99 },
        { kind: 'trooper', lane: 'right', row: 2, hp: 2, initialCooldown: 2 },
        { kind: 'mortar', lane: 'right', row: 0, hp: 3, initialCooldown: 4 },
      ],
    },
  ],
  // Wave 3 (Armored Twin-Cannon Bunkers — Parry to crack armor or flank!)
  [
    {
      id: 's1_w3_bunkers',
      stage: 1,
      waveIndex: 2,
      name: 'TRENCH GATE BUNKERS',
      spawns: [
        { kind: 'bunker', lane: 'left', row: 1, hp: 7, armored: true, initialCooldown: 1 },
        { kind: 'trooper', lane: 'right', row: 2, hp: 3, initialCooldown: 1 },
        { kind: 'bunker', lane: 'right', row: 1, hp: 7, armored: true, initialCooldown: 2 },
      ],
    },
  ],
];

const STAGE2_WAVES: readonly (readonly WaveTemplateSpec[])[] = [
  // Wave 1 (Foundry Mortar + Troopers)
  [
    {
      id: 's2_w1_foundry',
      stage: 2,
      waveIndex: 0,
      name: 'FOUNDRY KILL-ZONE',
      spawns: [
        { kind: 'trooper', lane: 'left', row: 2, hp: 3, initialCooldown: 2 },
        { kind: 'trooper', lane: 'right', row: 2, hp: 3, initialCooldown: 4 },
        { kind: 'mortar', lane: 'left', row: 0, hp: 3, initialCooldown: 3 },
      ],
    },
    {
      id: 's2_w1_anvil',
      stage: 2,
      waveIndex: 0,
      name: 'SLAG BATTERY',
      spawns: [
        { kind: 'bunker', lane: 'left', row: 1, hp: 5, armored: true, initialCooldown: 3 },
        { kind: 'trooper', lane: 'right', row: 2, hp: 3, initialCooldown: 2 },
        { kind: 'mortar', lane: 'right', row: 0, hp: 3, initialCooldown: 5 },
      ],
    },
  ],
  // Wave 2 (Fortified Cell Rescue under Bunker fire)
  [
    {
      id: 's2_w2_cell_fort',
      stage: 2,
      waveIndex: 1,
      name: 'IRON CAGE EXTRACTION',
      spawns: [
        { kind: 'cell', lane: 'right', row: 1, hp: 3, initialCooldown: 99 },
        { kind: 'bunker', lane: 'left', row: 1, hp: 5, armored: true, initialCooldown: 2 },
        { kind: 'mortar', lane: 'right', row: 0, hp: 3, initialCooldown: 4 },
        { kind: 'trooper', lane: 'left', row: 2, hp: 2, initialCooldown: 5 },
      ],
    },
  ],
  // Wave 3 (Dual Bunker + Mortar Siege)
  [
    {
      id: 's2_w3_citadel',
      stage: 2,
      waveIndex: 2,
      name: 'CITADEL ARTILLERY LINE',
      spawns: [
        { kind: 'bunker', lane: 'left', row: 1, hp: 8, armored: true, initialCooldown: 1 },
        { kind: 'bunker', lane: 'right', row: 1, hp: 8, armored: true, initialCooldown: 2 },
        { kind: 'mortar', lane: 'left', row: 0, hp: 4, initialCooldown: 2 },
      ],
    },
  ],
];

const STAGE3_WAVES: readonly (readonly WaveTemplateSpec[])[] = [
  // Wave 1 (Sovereign Vanguard)
  [
    {
      id: 's3_w1_vanguard',
      stage: 3,
      waveIndex: 0,
      name: 'PLAGUE VANGUARD',
      spawns: [
        { kind: 'trooper', lane: 'left', row: 2, hp: 3, initialCooldown: 2 },
        { kind: 'trooper', lane: 'right', row: 2, hp: 3, initialCooldown: 4 },
        { kind: 'bunker', lane: 'left', row: 1, hp: 6, armored: true, initialCooldown: 5 },
        { kind: 'mortar', lane: 'right', row: 0, hp: 4, initialCooldown: 3 },
      ],
    },
  ],
  // Wave 2 (Altar Guard + Final Cell)
  [
    {
      id: 's3_w2_altar_cell',
      stage: 3,
      waveIndex: 1,
      name: 'ALTAR PRISON BREAK',
      spawns: [
        { kind: 'cell', lane: 'left', row: 1, hp: 3, initialCooldown: 99 },
        { kind: 'bunker', lane: 'right', row: 1, hp: 6, armored: true, initialCooldown: 2 },
        { kind: 'mortar', lane: 'left', row: 0, hp: 4, initialCooldown: 4 },
      ],
    },
  ],
  // Wave 3 (PLAGUE SOVEREIGN BOSS!)
  [
    {
      id: 's3_w3_boss',
      stage: 3,
      waveIndex: 2,
      name: 'PLAGUE SOVEREIGN',
      isBossWave: true,
      spawns: [
        { kind: 'boss', lane: 'left', row: 1, hp: 28, armored: false, initialCooldown: 1 },
        { kind: 'trooper', lane: 'right', row: 2, hp: 3, initialCooldown: 1 },
      ],
    },
  ],
];

function pickOne<T>(rng: Rng, list: readonly T[]): T {
  const item = list[rng.int(list.length)] ?? list[0];
  if (!item) throw new Error('Wave pool cannot be empty');
  return item;
}

export function buildCampaignStages(
  seed: number,
  difficultyTier: number,
  bonusBpm = 0,
): readonly [StageConfig, StageConfig, StageConfig] {
  const rng = createRng(seed);
  const tierBpm = Math.min(20, Math.max(0, difficultyTier) * 5) + bonusBpm;

  const s1: StageConfig = {
    stage: 1,
    title: 'STAGE 1 · SCORCHED TRENCH',
    bpm: 104 + tierBpm,
    grooveId: 'stage1_breach',
    waves: [
      pickOne(rng, STAGE1_WAVES[0] ?? []),
      pickOne(rng, STAGE1_WAVES[1] ?? []),
      pickOne(rng, STAGE1_WAVES[2] ?? []),
    ],
  };

  const s2: StageConfig = {
    stage: 2,
    title: 'STAGE 2 · IRON FOUNDRY',
    bpm: 114 + tierBpm,
    grooveId: 'stage2_foundry',
    waves: [
      pickOne(rng, STAGE2_WAVES[0] ?? []),
      pickOne(rng, STAGE2_WAVES[1] ?? []),
      pickOne(rng, STAGE2_WAVES[2] ?? []),
    ],
  };

  const s3: StageConfig = {
    stage: 3,
    title: 'STAGE 3 · SOVEREIGN ALTAR',
    bpm: 124 + tierBpm,
    grooveId: 'stage3_sovereign',
    waves: [
      pickOne(rng, STAGE3_WAVES[0] ?? []),
      pickOne(rng, STAGE3_WAVES[1] ?? []),
      pickOne(rng, STAGE3_WAVES[2] ?? []),
    ],
  };

  return [s1, s2, s3];
}
