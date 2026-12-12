/**
 * Lean core-loop content for Space Orc Rhythm Commander:
 * - Clean IP-agnostic Space Orc vocabulary (no trademarked 40k terms in runtime UI)
 * - 3 Commander archetypes + 4 mechanical upside/downside Traits
 * - 2 Boon Families (Brutality & Cunning) with 6 stacking run-only War God Boons
 * - Handcrafted 4–8 bar Chart Phrases + matching phrase-locked Music Phrases
 * - Seeded deterministic 3-stage campaign stitcher (100 -> 112 -> 124 BPM)
 */
import { createRng } from '../game/rng';
import type {
  BoonFamily,
  BoonSpec,
  ChartPhraseSpec,
  CommanderArchetypeSpec,
  CommanderTraitSpec,
  MusicPhraseSpec,
  StitchedPhrase,
  StitchedStage,
} from './types';

// =============================================================================
// 1. Commanders & Traits (Rogue Legacy-style 1-run weighted draft)
// =============================================================================

export const COMMANDER_ARCHETYPES: readonly CommanderArchetypeSpec[] = [
  {
    id: 'ironjaw',
    name: 'Ironjaw',
    title: 'Breach Warboss',
    specialty: '+20% Strike & Siege impact',
    rarity: 'common',
    startingFamily: 'brutality',
    strikeDmgMul: 1.2,
    snipeDmgMul: 1.0,
    chainDmgMul: 1.0,
    heatGainMul: 1.0,
    unlockCost: 0,
  },
  {
    id: 'sneak_boss',
    name: 'Grim-Stalker',
    title: 'Shadow Raider',
    specialty: '+30% Snipe & Stealth Silence crits',
    rarity: 'rare',
    startingFamily: 'cunning',
    strikeDmgMul: 1.0,
    snipeDmgMul: 1.3,
    chainDmgMul: 1.1,
    heatGainMul: 1.05,
    unlockCost: 0,
  },
  {
    id: 'scrap_mek',
    name: 'Voltgrip',
    title: 'Scrap-Tinker',
    specialty: '+35% Zigzag Chain & faster Heat',
    rarity: 'epic',
    startingFamily: 'cunning',
    strikeDmgMul: 0.95,
    snipeDmgMul: 1.05,
    chainDmgMul: 1.35,
    heatGainMul: 1.2,
    unlockCost: 140,
  },
];

export const COMMANDER_TRAITS: readonly CommanderTraitSpec[] = [
  {
    id: 'blood_drunk',
    name: 'Blood-Drunk',
    upside: '+35% Heat gain on Strike',
    downside: '-18% Guard timing window',
    heatGainMul: 1.35,
    guardWindowMul: 0.82,
  },
  {
    id: 'heavy_footed',
    name: 'Iron-Shod',
    upside: '+25 Max Warband Morale',
    downside: '+15% slower lane shift visual',
    moraleMaxBonus: 25,
    shuffleDelayBeats: 0.25,
  },
  {
    id: 'tone_deaf',
    name: 'Tin-Eared',
    upside: '+25% War-Scrap payout',
    downside: 'Quieter click cue (read the drummers!)',
    scrapMul: 1.25,
    softAudioCue: true,
  },
  {
    id: 'loose_bolt',
    name: 'Overclocked',
    upside: '+35% Zigzag Chain burst',
    downside: 'Misses deal +3 extra Morale chip',
    chainBonusDmg: 1.35,
    missMoraleChip: 3,
  },
];

// =============================================================================
// 2. Run-Only War God Boons (2 starter families: Brutality & Cunning)
// =============================================================================

export const WAR_GOD_BOONS: readonly BoonSpec[] = [
  {
    id: 'heavy_drummers',
    name: 'Thunder Drums',
    family: 'brutality',
    desc: 'Every Perfect bar deals bonus shockwave damage & +8 Heat.',
    kind: 'heat_finale',
    unlockCost: 0,
  },
  {
    id: 'gunner_stem',
    name: 'Heavy Gunners',
    family: 'brutality',
    desc: 'Adds Heavy Gunner Orcs + brass stem; +25% basic Strike damage.',
    kind: 'army_stem',
    unlockCost: 0,
  },
  {
    id: 'reflect_guard',
    name: 'Spiked Bulwark',
    family: 'brutality',
    desc: 'Perfect Hold-Counters blast back 2× Boss damage & restore +10 Morale.',
    kind: 'beat_kit',
    unlockCost: 0,
  },
  {
    id: 'piercing_snipe',
    name: 'Piercing Sight',
    family: 'cunning',
    desc: 'Perfect Snipe Taps deal +45% damage & grant +12 Heat.',
    kind: 'beat_kit',
    unlockCost: 0,
  },
  {
    id: 'arc_chain',
    name: 'Scrap-Arc Overload',
    family: 'cunning',
    desc: 'Zigzag Chains hit +40% harder & award double Heat.',
    kind: 'beat_kit',
    unlockCost: 0,
  },
  {
    id: 'shuffle_blitz',
    name: 'Ambush Footwork',
    family: 'cunning',
    desc: 'Perfect Lane Shuffles fire an instant salvo & heal +8 Morale.',
    kind: 'heat_finale',
    unlockCost: 90,
  },
];

// =============================================================================
// 3. Phrase-Locked Music Phrases (16-step per bar, 4/4 meter, procedural synth)
// =============================================================================

export const MUSIC_PHRASES: Readonly<Record<string, MusicPhraseSpec>> = {
  march_straight: {
    id: 'march_straight',
    bars: 4,
    feel: 'straight',
    kickSteps: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0],
    snareSteps: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    bassNotes: [38, 0, 38, 0, 41, 0, 0, 0, 38, 0, 43, 0, 45, 0, 41, 0],
    leadNotes: [0, 0, 0, 0, 50, 0, 0, 0, 0, 0, 53, 0, 55, 0, 0, 0],
  },
  bunker_drive: {
    id: 'bunker_drive',
    bars: 4,
    feel: 'straight',
    kickSteps: [1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1],
    snareSteps: [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0],
    bassNotes: [38, 0, 38, 41, 43, 0, 38, 0, 45, 0, 43, 0, 41, 0, 38, 0],
    leadNotes: [50, 0, 0, 53, 55, 0, 0, 0, 57, 0, 55, 0, 53, 0, 50, 0],
  },
  stealth_bridge: {
    id: 'stealth_bridge',
    bars: 4,
    feel: 'straight',
    kickSteps: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
    snareSteps: [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0],
    bassNotes: [38, 0, 0, 0, 0, 0, 36, 0, 38, 0, 0, 0, 41, 0, 0, 0],
    leadNotes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 57, 0],
    quiet: true,
  },
  escalation_surge: {
    id: 'escalation_surge',
    bars: 4,
    feel: 'straight',
    kickSteps: [1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0],
    snareSteps: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1],
    bassNotes: [40, 0, 40, 43, 45, 0, 40, 0, 47, 0, 45, 0, 43, 40, 43, 0],
    leadNotes: [52, 0, 55, 0, 57, 0, 55, 0, 59, 0, 57, 0, 55, 0, 52, 0],
  },
  boss_plague_swing: {
    id: 'boss_plague_swing',
    bars: 4,
    feel: 'swing',
    kickSteps: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0],
    snareSteps: [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0],
    bassNotes: [36, 0, 36, 39, 41, 0, 39, 0, 36, 0, 43, 0, 42, 0, 39, 0],
    leadNotes: [48, 0, 51, 0, 54, 0, 0, 0, 55, 0, 54, 0, 51, 0, 48, 0],
  },
  boss_finale_climax: {
    id: 'boss_finale_climax',
    bars: 4,
    feel: 'halftime',
    kickSteps: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1, 1, 1, 1, 1],
    snareSteps: [0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1],
    bassNotes: [38, 38, 41, 41, 43, 43, 45, 45, 48, 48, 45, 45, 50, 50, 50, 50],
    leadNotes: [50, 0, 53, 0, 55, 0, 57, 0, 60, 0, 57, 0, 62, 62, 62, 62],
  },
};

// =============================================================================
// 4. Handcrafted Validated 4-Bar Chart Phrases (all telegraphed >= 1 full bar ahead!)
// =============================================================================

export const STAGE1_PHRASES: readonly ChartPhraseSpec[] = [
  {
    id: 's1_march_snipe',
    stage: 1,
    name: 'Outer Barricade',
    bars: 4,
    musicId: 'march_straight',
    encounterKind: 'bunker',
    calls: [
      {
        telegraphOffset: 1,
        beatOffset: 3,
        durationBeats: 1,
        kind: 'parry',
        label: 'PARRY SHOT!',
        points: [{ x: 0.5, y: 0.58 }],
        damage: 45,
        moralePenalty: 11,
      },
      {
        telegraphOffset: 3,
        beatOffset: 7,
        durationBeats: 1,
        kind: 'snipe',
        label: 'SNIPE TANK!',
        points: [{ x: 0.66, y: 0.3, label: 'TANK' }],
        damage: 90,
        moralePenalty: 12,
      },
      {
        telegraphOffset: 9,
        beatOffset: 11,
        durationBeats: 1,
        kind: 'parry',
        label: 'PARRY SALVO!',
        points: [{ x: 0.5, y: 0.58 }],
        damage: 45,
        moralePenalty: 11,
      },
      {
        telegraphOffset: 11,
        beatOffset: 15,
        durationBeats: 1,
        kind: 'lane_shuffle',
        label: 'SHIFT LEFT!',
        safeLane: 'left',
        points: [{ x: 0.28, y: 0.44 }],
        damage: 45,
        moralePenalty: 14,
      },
    ],
  },
  {
    id: 's1_chain_cell',
    stage: 1,
    name: 'Scrap Cage Sweep',
    bars: 4,
    musicId: 'bunker_drive',
    encounterKind: 'cell',
    calls: [
      {
        telegraphOffset: 1,
        beatOffset: 3,
        durationBeats: 1,
        kind: 'parry',
        label: 'PARRY SHOT!',
        points: [{ x: 0.5, y: 0.58 }],
        damage: 45,
        moralePenalty: 11,
      },
      {
        telegraphOffset: 3,
        beatOffset: 7,
        durationBeats: 2,
        kind: 'chain',
        label: 'ZIGZAG CHAIN!',
        points: [
          { x: 0.28, y: 0.34, label: '1' },
          { x: 0.68, y: 0.38, label: '2' },
          { x: 0.34, y: 0.25, label: '3' },
        ],
        rescuesCell: true,
        damage: 110,
        moralePenalty: 10,
      },
      {
        telegraphOffset: 11,
        beatOffset: 15,
        durationBeats: 2,
        kind: 'hold_counter',
        label: 'HOLD GUARD!',
        points: [{ x: 0.5, y: 0.3 }],
        damage: 85,
        moralePenalty: 14,
      },
    ],
  },
  {
    id: 's1_shuffle_snipe',
    stage: 1,
    name: 'Mortar Crossing',
    bars: 4,
    musicId: 'march_straight',
    encounterKind: 'volley',
    calls: [
      {
        telegraphOffset: 1,
        beatOffset: 3,
        durationBeats: 1,
        kind: 'parry',
        label: 'PARRY SHOT!',
        points: [{ x: 0.5, y: 0.58 }],
        damage: 45,
        moralePenalty: 11,
      },
      {
        telegraphOffset: 3,
        beatOffset: 7,
        durationBeats: 1,
        kind: 'lane_shuffle',
        label: 'SHIFT RIGHT!',
        safeLane: 'right',
        points: [{ x: 0.72, y: 0.44 }],
        damage: 45,
        moralePenalty: 14,
      },
      {
        telegraphOffset: 9,
        beatOffset: 11,
        durationBeats: 1,
        kind: 'parry',
        label: 'PARRY CANNON!',
        points: [{ x: 0.5, y: 0.58 }],
        damage: 50,
        moralePenalty: 12,
      },
      {
        telegraphOffset: 11,
        beatOffset: 15,
        durationBeats: 1,
        kind: 'snipe',
        label: 'SNIPE BUNKER!',
        points: [{ x: 0.34, y: 0.28, label: 'BUNKER' }],
        damage: 95,
        moralePenalty: 12,
      },
    ],
  },
];

export const STAGE2_PHRASES: readonly ChartPhraseSpec[] = [
  {
    id: 's2_stealth_cell',
    stage: 2,
    name: 'Searchlight Alley',
    bars: 4,
    musicId: 'stealth_bridge',
    encounterKind: 'cell',
    calls: [
      {
        telegraphOffset: 3,
        beatOffset: 11,
        durationBeats: 3,
        kind: 'stealth_silence',
        label: 'HANDS OFF → BREACH!',
        points: [{ x: 0.5, y: 0.3, label: 'LOCK' }],
        rescuesCell: true,
        damage: 115,
        moralePenalty: 14,
      },
    ],
  },
  {
    id: 's2_dual_shuffle',
    stage: 2,
    name: 'Siege Crossfire',
    bars: 4,
    musicId: 'escalation_surge',
    encounterKind: 'volley',
    calls: [
      {
        telegraphOffset: 1,
        beatOffset: 3,
        durationBeats: 1,
        kind: 'parry',
        label: 'PARRY SHOT!',
        points: [{ x: 0.5, y: 0.58 }],
        damage: 55,
        moralePenalty: 13,
      },
      {
        telegraphOffset: 3,
        beatOffset: 7,
        durationBeats: 1,
        kind: 'lane_shuffle',
        label: 'SHIFT LEFT!',
        safeLane: 'left',
        points: [{ x: 0.28, y: 0.44 }],
        damage: 55,
        moralePenalty: 16,
      },
      {
        telegraphOffset: 9,
        beatOffset: 11,
        durationBeats: 1,
        kind: 'parry',
        label: 'PARRY CANNON!',
        points: [{ x: 0.5, y: 0.58 }],
        damage: 55,
        moralePenalty: 13,
      },
      {
        telegraphOffset: 11,
        beatOffset: 15,
        durationBeats: 1,
        kind: 'lane_shuffle',
        label: 'SHIFT RIGHT!',
        safeLane: 'right',
        points: [{ x: 0.72, y: 0.44 }],
        damage: 55,
        moralePenalty: 16,
      },
    ],
  },
  {
    id: 's2_chain_counter',
    stage: 2,
    name: 'Citadel Approach',
    bars: 4,
    musicId: 'escalation_surge',
    encounterKind: 'bunker',
    calls: [
      {
        telegraphOffset: 1,
        beatOffset: 3,
        durationBeats: 1,
        kind: 'parry',
        label: 'PARRY BURST!',
        points: [{ x: 0.5, y: 0.58 }],
        damage: 55,
        moralePenalty: 13,
      },
      {
        telegraphOffset: 3,
        beatOffset: 7,
        durationBeats: 2,
        kind: 'chain',
        label: 'ZIGZAG CHAIN!',
        points: [
          { x: 0.7, y: 0.34, label: '1' },
          { x: 0.3, y: 0.36, label: '2' },
          { x: 0.62, y: 0.24, label: '3' },
        ],
        damage: 120,
        moralePenalty: 14,
      },
      {
        telegraphOffset: 11,
        beatOffset: 15,
        durationBeats: 2,
        kind: 'hold_counter',
        label: 'COUNTER VOLLEY!',
        points: [{ x: 0.5, y: 0.28 }],
        damage: 105,
        moralePenalty: 16,
      },
    ],
  },
];

export const STAGE3_BOSS_PHRASES: readonly ChartPhraseSpec[] = [
  {
    id: 's3_boss_beam_snipe',
    stage: 3,
    name: 'Sovereign Beam',
    bars: 4,
    musicId: 'boss_plague_swing',
    encounterKind: 'boss',
    calls: [
      {
        telegraphOffset: 1,
        beatOffset: 3,
        durationBeats: 1,
        kind: 'parry',
        label: 'PARRY SWIPE!',
        points: [{ x: 0.5, y: 0.58 }],
        damage: 70,
        moralePenalty: 15,
      },
      {
        telegraphOffset: 3,
        beatOffset: 7,
        durationBeats: 1,
        kind: 'lane_shuffle',
        label: 'DODGE BEAM → LEFT!',
        safeLane: 'left',
        points: [{ x: 0.28, y: 0.44 }],
        damage: 70,
        moralePenalty: 18,
      },
      {
        telegraphOffset: 9,
        beatOffset: 11,
        durationBeats: 1,
        kind: 'parry',
        label: 'PARRY CLAW!',
        points: [{ x: 0.5, y: 0.58 }],
        damage: 70,
        moralePenalty: 15,
      },
      {
        telegraphOffset: 11,
        beatOffset: 15,
        durationBeats: 1,
        kind: 'snipe',
        label: 'SNIPE WEAKSPOT!',
        points: [{ x: 0.5, y: 0.24, label: 'CORE' }],
        damage: 135,
        moralePenalty: 14,
      },
    ],
  },
  {
    id: 's3_boss_adds_guard',
    stage: 3,
    name: 'Blight Swarm',
    bars: 4,
    musicId: 'boss_plague_swing',
    encounterKind: 'boss',
    calls: [
      {
        telegraphOffset: 1,
        beatOffset: 3,
        durationBeats: 1,
        kind: 'parry',
        label: 'PARRY SPORE!',
        points: [{ x: 0.5, y: 0.58 }],
        damage: 70,
        moralePenalty: 15,
      },
      {
        telegraphOffset: 3,
        beatOffset: 7,
        durationBeats: 2,
        kind: 'chain',
        label: 'SWEEP ADDS!',
        points: [
          { x: 0.26, y: 0.35, label: '1' },
          { x: 0.52, y: 0.39, label: '2' },
          { x: 0.74, y: 0.32, label: '3' },
        ],
        damage: 135,
        moralePenalty: 16,
      },
      {
        telegraphOffset: 11,
        beatOffset: 15,
        durationBeats: 2,
        kind: 'hold_counter',
        label: 'BLOCK NOVA!',
        points: [{ x: 0.5, y: 0.24 }],
        damage: 125,
        moralePenalty: 18,
      },
    ],
  },
];

/** Guaranteed Stage 3 Multi-Beat Big Finale phrase (4-step climax call-and-response!). */
export const STAGE3_FINALE_PHRASE: ChartPhraseSpec = {
  id: 's3_big_finale',
  stage: 3,
  name: 'BIG FINALE',
  bars: 4,
  musicId: 'boss_finale_climax',
  encounterKind: 'boss',
  calls: [
    {
      telegraphOffset: 3,
      beatOffset: 7,
      durationBeats: 1,
      kind: 'finale_step',
      label: '1 · LOCK!',
      points: [{ x: 0.34, y: 0.3, label: 'LOCK' }],
      damage: 110,
      moralePenalty: 10,
    },
    {
      telegraphOffset: 6,
      beatOffset: 10,
      durationBeats: 1,
      kind: 'finale_step',
      label: '2 · ARM!',
      points: [{ x: 0.66, y: 0.3, label: 'ARM' }],
      damage: 110,
      moralePenalty: 10,
    },
    {
      telegraphOffset: 9,
      beatOffset: 13,
      durationBeats: 1,
      kind: 'finale_step',
      label: '3 · PAINT!',
      points: [{ x: 0.5, y: 0.24, label: 'PAINT' }],
      damage: 140,
      moralePenalty: 10,
    },
    {
      telegraphOffset: 11,
      beatOffset: 15,
      durationBeats: 1,
      kind: 'finale_step',
      label: '4 · DETONATE!!',
      points: [{ x: 0.5, y: 0.24, label: 'BOOM!' }],
      damage: 260,
      moralePenalty: 10,
    },
  ],
};

export const ALL_CHART_PHRASES: readonly ChartPhraseSpec[] = [
  ...STAGE1_PHRASES,
  ...STAGE2_PHRASES,
  ...STAGE3_BOSS_PHRASES,
  STAGE3_FINALE_PHRASE,
];

function buildStitchedStage(
  stage: 1 | 2 | 3,
  title: string,
  bpm: number,
  chosen: readonly ChartPhraseSpec[],
): StitchedStage {
  const phrases: StitchedPhrase[] = [];
  let cursor = 0;
  for (const phrase of chosen) {
    const music = MUSIC_PHRASES[phrase.musicId];
    if (!music) throw new Error(`Missing music phrase "${phrase.musicId}"`);
    const beats = phrase.bars * 4;
    phrases.push({
      phrase,
      music,
      startBeat: cursor,
      endBeat: cursor + beats,
    });
    cursor += beats;
  }
  return {
    stage,
    title,
    bpm,
    startBeat: 0,
    totalBeats: cursor,
    phrases,
  };
}

function reqAt<T>(arr: readonly T[], idx: number): T {
  const item = arr[idx];
  if (item === undefined) {
    throw new Error(`Missing chart phrase at index ${idx}`);
  }
  return item;
}

/** Stitch a complete 3-stage campaign track deterministically from a seed & difficulty tier. */
export function stitchCampaignStages(
  seed: number,
  difficultyTier = 0,
): readonly [StitchedStage, StitchedStage, StitchedStage] {
  const rng = createRng(seed);
  const bpmBoost = Math.min(20, difficultyTier * 5);

  // Stage 1: 4 phrases (16 bars = 64 beats @ ~100 BPM ≈ 38s, crisp arcade pace!)
  const s1Pool = [...STAGE1_PHRASES];
  const s1: ChartPhraseSpec[] = [
    reqAt(s1Pool, 0),
    reqAt(s1Pool, 1),
    reqAt(s1Pool, 2),
    reqAt(s1Pool, rng.int(s1Pool.length)),
  ];

  // Stage 2: 5 phrases (20 bars = 80 beats @ ~112 BPM ≈ 43s) including guaranteed Stealth Silence cell!
  const s2: ChartPhraseSpec[] = [
    reqAt(STAGE2_PHRASES, 1),
    reqAt(STAGE2_PHRASES, 0), // Stealth Silence cell bridge!
    reqAt(STAGE2_PHRASES, 2),
    reqAt(STAGE2_PHRASES, 1 + rng.int(2)),
    reqAt(STAGE2_PHRASES, 2),
  ];

  // Stage 3: 4 boss phrases + guaranteed Big Finale climax (20 bars = 80 beats @ ~124 BPM ≈ 39s)
  const s3: ChartPhraseSpec[] = [
    reqAt(STAGE3_BOSS_PHRASES, 0),
    reqAt(STAGE3_BOSS_PHRASES, 1),
    reqAt(STAGE3_BOSS_PHRASES, rng.int(2)),
    reqAt(STAGE3_BOSS_PHRASES, 1),
    STAGE3_FINALE_PHRASE,
  ];

  return [
    buildStitchedStage(1, 'Stage 1 · Breach', 100 + bpmBoost, s1),
    buildStitchedStage(2, 'Stage 2 · Escalation', 112 + bpmBoost, s2),
    buildStitchedStage(3, 'Stage 3 · Rival God Boss', 124 + bpmBoost, s3),
  ];
}

export function getLeadingBoonFamily(boons: readonly BoonSpec[], fallback: BoonFamily): BoonFamily {
  let brut = 0;
  let cunn = 0;
  for (const b of boons) {
    if (b.family === 'brutality') brut++;
    else cunn++;
  }
  if (brut === cunn) return fallback;
  return brut > cunn ? 'brutality' : 'cunning';
}
