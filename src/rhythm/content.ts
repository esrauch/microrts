/**
 * Lean core-loop content for Space Orc Rhythm Commander:
 * - Clean IP-agnostic Space Orc vocabulary (no trademarked 40k terms in runtime UI)
 * - 3 Commander archetypes + 4 mechanical upside/downside Traits
 * - 3 Boon Families (Brutality, Cunning, Rhythm) × 6 levelling run-only War God Boons
 * - Handcrafted 4-bar Chart Phrases + matching phrase-locked 4-bar Music Phrases (stems)
 * - Seeded constraint-based 3-stage campaign stitcher (100 -> 112 -> 124 BPM, ~60/75/75s)
 */
import { createRng, type Rng } from '../game/rng';
import type {
  BoonFamily,
  BoonSpec,
  ChartPhraseSpec,
  CommanderArchetypeSpec,
  CommanderTraitSpec,
  MusicFeel,
  MusicPhraseSpec,
  PhraseRole,
  QteCallSpec,
  QteKind,
  QteTargetPoint,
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
// 2. Run-Only War God Boons (3 families × 6, each levels 1–3)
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
  // Brutality: STRIKE and Heat
  boon(
    'gunner_stem',
    'Heavy Gunners',
    'brutality',
    'army_stem',
    'Heavy Gunner Orcs join the march (and a brass stem). Strikes hit harder.',
    ['+20% Strike dmg', '+40% Strike dmg', '+60% Strike dmg'],
  ),
  boon(
    'heavy_drummers',
    'Thunder Drums',
    'brutality',
    'heat_finale',
    'Every Warband Chant-Back fires a drum shockwave and stokes Heat.',
    ['40 dmg, +6 Heat', '70 dmg, +9 Heat', '100 dmg, +12 Heat'],
  ),
  boon(
    'reflect_guard',
    'Spiked Bulwark',
    'brutality',
    'beat_kit',
    'Perfect parries and hold-counters blast damage back and steady the line.',
    ['×1.5 dmg, +2 Morale', '×2 dmg, +3 Morale', '×2.5 dmg, +4 Morale'],
  ),
  boon('war_horn', 'War Horn', 'brutality', 'heat_finale', 'Strikes stoke much more Heat.', [
    '+25% Strike Heat',
    '+50% Strike Heat',
    '+75% Strike Heat',
  ]),
  boon('iron_hide', 'Iron Hide', 'brutality', 'beat_kit', 'Missed march beats cost less Morale.', [
    '−50% march Morale loss',
    '−75% march Morale loss',
    'No march Morale loss',
  ]),
  boon(
    'red_haze',
    'Red Haze',
    'brutality',
    'beat_kit',
    'Strikes gain +1% damage per combo.',
    ['cap +15%', 'cap +25%', 'cap +35%'],
    100,
  ),
  // Cunning: playfield calls and Stealth
  boon(
    'piercing_snipe',
    'Piercing Sight',
    'cunning',
    'beat_kit',
    'Perfect Snipes pierce for bonus damage and Heat.',
    ['+30% dmg, +8 Heat', '+50% dmg, +12 Heat', '+70% dmg, +16 Heat'],
  ),
  boon(
    'arc_chain',
    'Scrap-Arc Overload',
    'cunning',
    'beat_kit',
    'Zigzag Chains arc harder and award double Heat.',
    ['+25% dmg', '+40% dmg', '+60% dmg'],
  ),
  boon(
    'sharp_eyes',
    'Sharp Eyes',
    'cunning',
    'beat_kit',
    'Wider Perfect window on every playfield call.',
    ['+15ms Perfect', '+25ms Perfect', '+35ms Perfect'],
  ),
  boon(
    'shadow_step',
    'Shadow Step',
    'cunning',
    'beat_kit',
    'Stealth breaches strike from the dark and rally the cell.',
    ['+50% dmg, +5 Morale', '+100% dmg, +8 Morale', '+150% dmg, +12 Morale'],
  ),
  boon(
    'shuffle_blitz',
    'Ambush Footwork',
    'cunning',
    'heat_finale',
    'Perfect Lane Shuffles fire an instant salvo and heal.',
    ['40 dmg, +4 Morale', '70 dmg, +6 Morale', '100 dmg, +8 Morale'],
    90,
  ),
  boon(
    'scavengers',
    'Scavengers',
    'cunning',
    'army_stem',
    'Every cleared call loots extra War-Scrap.',
    ['+4 Scrap/call', '+7 Scrap/call', '+10 Scrap/call'],
    70,
  ),
  // Rhythm: combo, Chant-Back, Overdrive
  boon(
    'war_chant',
    'War Chant',
    'rhythm',
    'army_stem',
    'Warband Chant-Backs restore extra Morale.',
    ['+3 Morale', '+5 Morale', '+7 Morale'],
  ),
  boon('overcharge', 'Overcharge', 'rhythm', 'heat_finale', 'Overdrive Rok-Drops hit harder.', [
    '+25% Overdrive dmg',
    '+50% Overdrive dmg',
    '+75% Overdrive dmg',
  ]),
  boon(
    'tempo_lock',
    'Tempo Lock',
    'rhythm',
    'beat_kit',
    'Your first misses each stage do not break combo.',
    ['1 miss/stage', '2 misses/stage', '3 misses/stage'],
  ),
  boon('rally', 'Rally Banner', 'rhythm', 'army_stem', 'Clean bars restore more Morale.', [
    '×2 clean-bar regen',
    '×3 clean-bar regen',
    '×4 clean-bar regen',
  ]),
  boon(
    'heat_sink',
    'Heat Sink',
    'rhythm',
    'heat_finale',
    'Overdrive keeps some Heat in the drums.',
    ['keep 20% Heat', 'keep 35% Heat', 'keep 50% Heat'],
    80,
  ),
  boon(
    'second_wind',
    'Second Wind',
    'rhythm',
    'beat_kit',
    'Once per stage, a routing blow leaves the warband standing.',
    ['survive at 15', 'survive at 25', 'survive at 35'],
    120,
  ),
];

/** Family set bonuses unlocked by owning 2 and 3 distinct boons of one family. */
export const FAMILY_SYNERGIES: Readonly<Record<BoonFamily, readonly [string, string]>> = {
  brutality: ['2: +10% Strike dmg', '3: downbeat Strikes hit ×2'],
  cunning: ['2: +10% call dmg', '3: failed calls cost −30% Morale'],
  rhythm: ['2: Chant-Back after 3 Perfects', '3: Overdrive ready at 80 Heat'],
};

/** Small free rewards granted by a stage's grade (shown on the lull screen). */
export interface MicroBoonSpec {
  readonly id: 'level_up' | 'iron_ration' | 'war_paint' | 'drum_skins';
  readonly name: string;
  readonly desc: string;
}

export const MICRO_BOONS: Readonly<Record<MicroBoonSpec['id'], MicroBoonSpec>> = {
  level_up: { id: 'level_up', name: 'Blessed Steel', desc: 'An owned boon gains a level.' },
  iron_ration: { id: 'iron_ration', name: 'Iron Rations', desc: '+10 max Morale and heal 10.' },
  war_paint: { id: 'war_paint', name: 'War Paint', desc: '+6 max Morale and heal 6.' },
  drum_skins: { id: 'drum_skins', name: 'Fresh Drum Skins', desc: '+15 Heat.' },
};

// =============================================================================
// 3. Phrase-Locked Music (4-bar phrases, 16 steps per bar, stems)
// =============================================================================

/**
 * Drum hits from a step string: `x` = accent, `o` = ghost, `.` = rest. Bars are
 * separated by `|`; the pattern repeats to fill `bars`.
 */
function hits(pattern: string, bars: number): number[] {
  const barStrs = pattern.split('|').map((b) => b.trim());
  const out: number[] = [];
  for (let bar = 0; bar < bars; bar++) {
    const str = barStrs[bar % barStrs.length] ?? '';
    if (str.length !== 16) throw new Error(`Drum bar "${str}" must have 16 steps`);
    for (const ch of str) out.push(ch === 'x' ? 1 : ch === 'o' ? 0.6 : 0);
  }
  return out;
}

const NOTE_BASE: Readonly<Record<string, number>> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

function noteToMidi(tok: string): number {
  if (tok === '.') return 0;
  const letter = NOTE_BASE[tok[0] ?? ''];
  if (letter === undefined) throw new Error(`Bad note "${tok}"`);
  let i = 1;
  let acc = 0;
  if (tok[i] === '#') {
    acc = 1;
    i++;
  } else if (tok[i] === 'b' && tok.length > 2) {
    acc = -1;
    i++;
  }
  const octave = Number(tok.slice(i));
  if (!Number.isInteger(octave)) throw new Error(`Bad note octave "${tok}"`);
  return 12 * (octave + 1) + letter + acc;
}

/**
 * MIDI notes from space-separated tokens (`d2`, `f#3`, `bb1`, `.` = rest), 16 per bar,
 * bars separated by `|`. The pattern repeats to fill `bars`.
 */
function notes(pattern: string, bars: number): number[] {
  const barStrs = pattern.split('|').map((b) => b.trim().split(/\s+/));
  const out: number[] = [];
  for (let bar = 0; bar < bars; bar++) {
    const toks = barStrs[bar % barStrs.length] ?? [];
    if (toks.length !== 16) throw new Error(`Note bar "${toks.join(' ')}" must have 16 steps`);
    for (const t of toks) out.push(noteToMidi(t));
  }
  return out;
}

const REST_BAR = '. . . . . . . . . . . . . . . .';

interface MusicStems {
  readonly kick: string;
  readonly snare: string;
  readonly hat: string;
  readonly bass: string;
  readonly lead: string;
  readonly chant?: string;
}

function music(id: string, feel: MusicFeel, stems: MusicStems, quiet = false): MusicPhraseSpec {
  const bars = 4;
  return {
    id,
    bars,
    feel,
    kick: hits(stems.kick, bars),
    snare: hits(stems.snare, bars),
    hat: hits(stems.hat, bars),
    bass: notes(stems.bass, bars),
    lead: notes(stems.lead, bars),
    chant: notes(stems.chant ?? REST_BAR, bars),
    ...(quiet ? { quiet: true } : {}),
  };
}

const MUSIC_LIST: readonly MusicPhraseSpec[] = [
  music('march_a', 'straight', {
    kick: 'x...x...x...x...|x...x...x...x.x.',
    snare: '....x.......x...',
    hat: 'x.o.x.o.x.o.x.o.',
    bass: `d2 . d2 . f2 . . . d2 . g2 . a2 . f2 . | d2 . d2 . f2 . . . c3 . a2 . g2 . f2 .
      | bb1 . bb1 . d2 . . . bb1 . c2 . d2 . f2 . | a1 . a1 . c#2 . . . e2 . a1 . c#2 . e2 .`,
    lead: `. . . . d4 . . . . . f4 . g4 . . . | . . . . d4 . . . . . f4 . a4 . g4 .
      | . . . . bb3 . . . . . d4 . f4 . . . | . . . . a3 . . . c#4 . e4 . a4 . . .`,
    chant: `d3 . . . . . . . d3 . . . . . . . | d3 . . . . . . . f3 . . . . . . .
      | bb2 . . . . . . . d3 . . . . . . . | a2 . . . . . . . a2 . . . a2 . a2 .`,
  }),
  music('march_b', 'straight', {
    kick: 'x.x.x...x.x.x...|x.x.x...x.x.x.xx',
    snare: '....x..o....x...',
    hat: 'x.x.x.x.x.x.x.x.',
    bass: `d2 d2 . d2 f2 . d2 . g2 . f2 . d2 . c2 . | d2 d2 . d2 f2 . d2 . a2 . g2 . f2 . d2 .
      | f2 f2 . f2 a2 . f2 . c3 . a2 . g2 . f2 . | g2 g2 . g2 bb2 . g2 . a2 . a2 . c#3 . e3 .`,
    lead: `d4 . . f4 . . g4 . . . . . . . . . | d4 . . f4 . . a4 . . . g4 . f4 . . .
      | f4 . . a4 . . c5 . . . . . . . . . | g4 . . bb4 . . a4 . . . e4 . c#4 . . .`,
    chant: `d3 . . . . . . . . . . . d3 . . . | d3 . . . . . . . . . . . f3 . . .
      | f3 . . . . . . . . . . . a3 . . . | g3 . . . . . . . a3 . . . a3 . . .`,
  }),
  music('bunker_drive', 'straight', {
    kick: 'x.x.x...x.x.x..x',
    snare: '....x..x....x.x.',
    hat: 'xoxoxoxoxoxoxoxo',
    bass: `d2 . d2 f2 g2 . d2 . a2 . g2 . f2 . d2 . | d2 . d2 f2 g2 . d2 . c3 . a2 . g2 . f2 .
      | e2 . e2 g2 a2 . e2 . bb2 . a2 . g2 . e2 . | a1 . a1 c#2 e2 . a1 . g2 . f2 . e2 . c#2 .`,
    lead: `d4 . . f4 g4 . . . a4 . g4 . f4 . d4 . | d4 . . f4 g4 . . . c5 . a4 . g4 . f4 .
      | e4 . . g4 a4 . . . bb4 . a4 . g4 . e4 . | a4 . . . e4 . . . c#4 . e4 . a4 . . .`,
    chant: `d3 . . . . . . . d3 . . . . . . . | d3 . . . . . . . f3 . . . . . . .
      | e3 . . . . . . . e3 . . . . . . . | a2 . . . a2 . . . a2 . . . a2 . . .`,
  }),
  music(
    'stealth_bridge',
    'straight',
    {
      kick: 'x.......x.......',
      snare: '......x.......x.',
      hat: '..o...o...o...o.',
      bass: `d2 . . . . . c2 . d2 . . . f2 . . . | d2 . . . . . c2 . d2 . . . a1 . . .
        | bb1 . . . . . a1 . bb1 . . . d2 . . . | a1 . . . . . . . a1 . . . c#2 . e2 .`,
      lead: `. . . . . . . . . . . . . . a4 . | . . . . . . . . . . . . . . f4 .
        | . . . . . . . . . . . . . . d4 . | . . . . . . . . . . . . a4 . . .`,
    },
    true,
  ),
  music('surge_a', 'straight', {
    kick: 'x..xx.x.x..xx.x.',
    snare: '....x.......x.xx',
    hat: 'xoxoxoxoxoxoxoxo',
    bass: `e2 . e2 g2 a2 . e2 . b2 . a2 . g2 e2 g2 . | e2 . e2 g2 a2 . e2 . d3 . b2 . a2 g2 a2 .
      | c2 . c2 e2 g2 . c2 . a2 . g2 . e2 c2 e2 . | d2 . d2 f#2 a2 . d2 . b2 . a2 . f#2 . a2 .`,
    lead: `e4 . g4 . a4 . g4 . b4 . a4 . g4 . e4 . | e4 . g4 . a4 . g4 . d5 . b4 . a4 . g4 .
      | c4 . e4 . g4 . e4 . a4 . g4 . e4 . c4 . | d4 . f#4 . a4 . f#4 . b4 . a4 . f#4 . d4 .`,
    chant: `e3 . . . . . . . e3 . . . e3 . . . | e3 . . . . . . . g3 . . . g3 . . .
      | c3 . . . . . . . c3 . . . e3 . . . | d3 . . . . . . . d3 . . . f#3 . . .`,
  }),
  music('surge_b', 'straight', {
    kick: 'x.....x.x.......|x.....x.x.....x.',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    bass: `e2 . . . e2 . g2 . . . a2 . . . g2 . | e2 . . . e2 . g2 . . . b2 . . . a2 .
      | c2 . . . c2 . e2 . . . g2 . . . e2 . | b1 . . . b1 . d#2 . . . f#2 . . . b2 .`,
    lead: `. . . . b4 . . . a4 . . . g4 . . . | . . . . b4 . . . d5 . . . b4 . . .
      | . . . . g4 . . . e4 . . . g4 . . . | . . . . f#4 . . . d#4 . . . b4 . . .`,
    chant: `e3 . . . . . . . . . . . e3 . . . | e3 . . . . . . . . . . . g3 . . .
      | c3 . . . . . . . . . . . e3 . . . | b2 . . . . . . . . . . . b2 . . .`,
  }),
  music('boss_swing_a', 'swing', {
    kick: 'x..x..x.x...x.x.',
    snare: '........x.....x.',
    hat: 'x.ox.ox.x.ox.ox.',
    bass: `c2 . c2 d#2 f2 . d#2 . c2 . g2 . f#2 . d#2 . | c2 . c2 d#2 f2 . d#2 . c2 . a#2 . g2 . f2 .
      | g#1 . g#1 c2 d#2 . c2 . g#1 . d#2 . d2 . c2 . | g1 . g1 b1 d2 . b1 . g1 . d2 . f2 . g2 .`,
    lead: `c4 . d#4 . f#4 . . . g4 . f#4 . d#4 . c4 . | c4 . d#4 . f#4 . . . a#4 . g4 . f4 . d#4 .
      | g#3 . c4 . d#4 . . . g4 . d#4 . d4 . c4 . | g3 . b3 . d4 . . . f4 . d4 . b3 . g3 .`,
    chant: `c3 . . . . . . . c3 . . . . . . . | c3 . . . . . . . d#3 . . . . . . .
      | g#2 . . . . . . . g#2 . . . . . . . | g2 . . . g2 . . . g2 . . . b2 . . .`,
  }),
  music('boss_swing_b', 'swing', {
    kick: 'x.xx..x.x.xx..x.',
    snare: '....x.......x..x',
    hat: 'xoxoxoxoxoxoxoxo',
    bass: `c2 c2 . c2 d#2 . f2 . f#2 . f2 . d#2 . c2 . | c2 c2 . c2 d#2 . f2 . g2 . f#2 . f2 . d#2 .
      | a#1 a#1 . a#1 d2 . d#2 . f2 . d#2 . d2 . a#1 . | g1 g1 . g1 b1 . d2 . f2 . d2 . b1 . g1 .`,
    lead: `c5 . . c5 a#4 . g4 . f#4 . g4 . . . . . | c5 . . c5 a#4 . g4 . a#4 . c5 . . . . .
      | a#4 . . a#4 g#4 . f4 . d#4 . f4 . . . . . | g4 . . g4 f4 . d4 . b3 . d4 . g4 . . .`,
    chant: `c3 . . . . . . . . . . . c3 . c3 . | c3 . . . . . . . . . . . d#3 . d#3 .
      | a#2 . . . . . . . . . . . a#2 . a#2 . | g2 . . . g2 . . . g2 . . . g2 . g2 .`,
  }),
  music('boss_drive', 'straight', {
    kick: 'x.x.x.x.x.x.x.x.',
    snare: '....x.......x...|....x.......x.xx',
    hat: 'xoxoxoxoxoxoxoxo',
    bass: `c2 c2 c3 c2 c2 c2 a#2 c2 c2 c2 g2 c2 f#2 c2 d#2 c2 | c2 c2 c3 c2 c2 c2 a#2 c2 c2 c2 g2 c2 f2 c2 d#2 c2
      | g#1 g#1 g#2 g#1 g#1 g#1 f#2 g#1 g#1 g#1 d#2 g#1 d2 g#1 c2 g#1 | g1 g1 g2 g1 g1 g1 f2 g1 g1 g1 d2 g1 b1 g1 d2 g1`,
    lead: `c5 . . . g4 . . . c5 . . . d#5 . . . | c5 . . . g4 . . . f5 . . . d#5 . . .
      | g#4 . . . d#4 . . . g#4 . . . c5 . . . | g4 . . . d4 . . . g4 . . . b4 . d5 .`,
    chant: `c3 . . . c3 . . . c3 . . . c3 . . . | c3 . . . c3 . . . d#3 . . . d#3 . . .
      | g#2 . . . g#2 . . . g#2 . . . c3 . . . | g2 . . . g2 . . . b2 . . . d3 . . .`,
  }),
  music('finale_climax', 'halftime', {
    kick: 'x.x.x.x.x.x.x.x.|x.x.x.x.x.x.xxxx',
    snare: '....x.......x...|....x...x...x.xx|....x.......x...|x.x.x.x.xxxxxxxx',
    hat: 'xoxoxoxoxoxoxoxo',
    bass: `d2 d2 f2 f2 g2 g2 a2 a2 c3 c3 a2 a2 d3 d3 d3 d3 | d2 d2 f2 f2 g2 g2 a2 a2 d3 d3 c3 c3 a2 a2 g2 g2
      | bb1 bb1 d2 d2 f2 f2 bb2 bb2 a2 a2 f2 f2 d2 d2 f2 f2 | a1 a1 c#2 c#2 e2 e2 a2 a2 c#3 c#3 e3 e3 a3 a3 a3 a3`,
    lead: `d4 . f4 . g4 . a4 . c5 . a4 . d5 d5 d5 d5 | d4 . f4 . g4 . a4 . d5 . c5 . a4 . g4 .
      | bb3 . d4 . f4 . bb4 . a4 . f4 . d4 . f4 . | a3 . c#4 . e4 . a4 . c#5 . e5 . a5 a5 a5 a5`,
    chant: `d3 . . . d3 . . . d3 . . . d3 d3 d3 d3 | d3 . . . d3 . . . f3 . . . f3 . . .
      | bb2 . . . bb2 . . . d3 . . . d3 . . . | a2 . . . a2 . . . c#3 . . . e3 e3 e3 e3`,
  }),
  music('lull_camp_a', 'swing', {
    kick: 'x.......x.......',
    snare: '........o.......',
    hat: '..o...o...o...o.',
    bass: `d2 . . . a1 . . . d2 . . . f2 . e2 . | d2 . . . a1 . . . d2 . . . a1 . c2 .
      | bb1 . . . f1 . . . bb1 . . . d2 . c2 . | a1 . . . e1 . . . a1 . . . c#2 . e2 .`,
    lead: `f4 . . . e4 . d4 . . . . . a3 . . . | f4 . . . g4 . a4 . . . . . . . . .
      | f4 . . . e4 . d4 . . . . . bb3 . . . | c#4 . . . e4 . a4 . . . . . . . . .`,
  }),
  music('lull_camp_b', 'swing', {
    kick: 'x.......x.......',
    snare: '........o.......',
    hat: '..o...o...o...o.',
    bass: `c2 . . . g1 . . . c2 . . . d#2 . d2 . | c2 . . . g1 . . . c2 . . . g1 . a#1 .
      | g#1 . . . d#1 . . . g#1 . . . c2 . a#1 . | g1 . . . d1 . . . g1 . . . b1 . d2 .`,
    lead: `d#4 . . . d4 . c4 . . . . . g3 . . . | d#4 . . . f4 . g4 . . . . . . . . .
      | d#4 . . . d4 . c4 . . . . . g#3 . . . | b3 . . . d4 . g4 . . . . . . . . .`,
  }),
];

export const MUSIC_PHRASES: Readonly<Record<string, MusicPhraseSpec>> = Object.fromEntries(
  MUSIC_LIST.map((m) => [m.id, m]),
);

/** Lull music, one per lull (after stage 1, after stage 2). */
export const LULL_MUSIC_IDS: readonly string[] = ['lull_camp_a', 'lull_camp_b'];

// =============================================================================
// 4. Handcrafted 4-Bar Chart Phrases (every call telegraphed a full bar ahead)
// =============================================================================

interface StageTuning {
  readonly parryDmg: number;
  readonly fieldDmg: number;
  readonly parryPen: number;
  readonly fieldPen: number;
}

const STAGE_TUNING: Readonly<Record<1 | 2 | 3, StageTuning>> = {
  1: { parryDmg: 45, fieldDmg: 95, parryPen: 12, fieldPen: 15 },
  2: { parryDmg: 55, fieldDmg: 115, parryPen: 16, fieldPen: 20 },
  3: { parryDmg: 70, fieldDmg: 135, parryPen: 20, fieldPen: 25 },
};

/** Beats of warning between a call's telegraph and its first required action. */
export const TELEGRAPH_LEAD_BEATS = 4;

/** Beat (phrase-relative) of the first thing the player must do for a call. */
export function getCallFirstActionBeat(call: QteCallSpec): number {
  if (call.kind === 'chain' || call.kind === 'hold_counter' || call.kind === 'stealth_silence') {
    return call.beatOffset - call.durationBeats;
  }
  return call.beatOffset;
}

interface CallOpts {
  readonly label?: string;
  readonly dmg?: number;
  readonly pen?: number;
  readonly dur?: number;
  readonly rescue?: boolean;
  readonly lane?: 'left' | 'right';
}

const DEFAULT_DURATION: Readonly<Record<QteKind, number>> = {
  parry: 1,
  snipe: 1,
  chain: 2,
  hold_counter: 2,
  stealth_silence: 3,
  lane_shuffle: 1,
  finale_step: 1,
};

const BUTTON_POINT: QteTargetPoint = { x: 0.5, y: 0.58 };

function makeCall(
  stage: 1 | 2 | 3,
  kind: QteKind,
  beat: number,
  label: string,
  points: readonly QteTargetPoint[],
  opts: CallOpts = {},
): QteCallSpec {
  const tune = STAGE_TUNING[stage];
  const isButton = kind === 'parry' || kind === 'hold_counter';
  const durationBeats = opts.dur ?? DEFAULT_DURATION[kind];
  const draft: QteCallSpec = {
    beatOffset: beat,
    telegraphOffset: 0,
    durationBeats,
    kind,
    label: opts.label ?? label,
    points,
    damage: opts.dmg ?? (kind === 'parry' ? tune.parryDmg : tune.fieldDmg),
    moralePenalty:
      opts.pen ?? (kind === 'parry' ? tune.parryPen : tune.fieldPen + (isButton ? 2 : 0)),
    ...(opts.rescue ? { rescuesCell: true } : {}),
    ...(opts.lane ? { safeLane: opts.lane } : {}),
  };
  return { ...draft, telegraphOffset: getCallFirstActionBeat(draft) - TELEGRAPH_LEAD_BEATS };
}

/** Terse per-stage call constructors so phrases read like a chart. */
function calls(stage: 1 | 2 | 3) {
  return {
    parry: (beat: number, label = 'PARRY!', o: CallOpts = {}) =>
      makeCall(stage, 'parry', beat, label, [BUTTON_POINT], o),
    hold: (beat: number, label = 'HOLD GUARD!', o: CallOpts = {}) =>
      makeCall(stage, 'hold_counter', beat, label, [{ x: 0.5, y: 0.3 }], o),
    snipe: (beat: number, x: number, y: number, label = 'SNIPE!', o: CallOpts = {}) =>
      makeCall(
        stage,
        'snipe',
        beat,
        label,
        [{ x, y, label: label.replace(/^SNIPE /, '').replace('!', '') }],
        o,
      ),
    chain: (
      beat: number,
      pts: readonly [number, number][],
      label = 'ZIGZAG CHAIN!',
      o: CallOpts = {},
    ) =>
      makeCall(
        stage,
        'chain',
        beat,
        label,
        pts.map(([x, y], i) => ({ x, y, label: String(i + 1) })),
        o,
      ),
    stealth: (beat: number, label = 'HANDS OFF → BREACH!', o: CallOpts = {}) =>
      makeCall(stage, 'stealth_silence', beat, label, [{ x: 0.5, y: 0.3, label: 'LOCK' }], o),
    shuffle: (beat: number, lane: 'left' | 'right', label?: string, o: CallOpts = {}) =>
      makeCall(
        stage,
        'lane_shuffle',
        beat,
        label ?? `SWIPE ${lane.toUpperCase()}!`,
        [{ x: lane === 'left' ? 0.28 : 0.72, y: 0.44 }],
        { ...o, lane },
      ),
    finale: (beat: number, x: number, y: number, label: string, dmg: number) =>
      makeCall(
        stage,
        'finale_step',
        beat,
        label,
        [{ x, y, label: label.split('·').pop()?.replace(/!/g, '').trim() ?? '' }],
        { dmg, pen: 10 },
      ),
  };
}

function phrase(
  stage: 1 | 2 | 3,
  id: string,
  name: string,
  role: PhraseRole,
  difficulty: 1 | 2 | 3,
  musicId: string,
  encounterKind: ChartPhraseSpec['encounterKind'],
  phraseCalls: readonly QteCallSpec[],
): ChartPhraseSpec {
  return { id, stage, name, role, difficulty, bars: 4, musicId, encounterKind, calls: phraseCalls };
}

const c1 = calls(1);
const c2 = calls(2);
const c3 = calls(3);

export const STAGE1_PHRASES: readonly ChartPhraseSpec[] = [
  phrase(1, 's1_drum_call', 'Drum Call', 'intro', 1, 'march_a', 'march', [
    c1.parry(7, 'PARRY SHOT!'),
    c1.snipe(13, 0.62, 0.32, 'SNIPE GUNNER!'),
  ]),
  phrase(1, 's1_outer_barricade', 'Outer Barricade', 'intro', 1, 'march_b', 'bunker', [
    c1.parry(6, 'PARRY SHOT!'),
    c1.shuffle(11, 'right', 'SWIPE RIGHT!'),
  ]),
  phrase(1, 's1_march_snipe', 'Barricade Snipers', 'build', 1, 'march_b', 'bunker', [
    c1.parry(3, 'PARRY SHOT!'),
    c1.snipe(7, 0.66, 0.3, 'SNIPE TANK!'),
    c1.parry(11, 'PARRY SALVO!'),
    c1.shuffle(15, 'left'),
  ]),
  phrase(1, 's1_chain_cell', 'Scrap Cage Sweep', 'build', 2, 'bunker_drive', 'cell', [
    c1.parry(2, 'PARRY SHOT!'),
    c1.chain(
      7,
      [
        [0.28, 0.34],
        [0.68, 0.38],
        [0.34, 0.25],
      ],
      'ZIGZAG CHAIN!',
      { rescue: true, dmg: 110 },
    ),
    c1.hold(15, 'HOLD GUARD!'),
  ]),
  phrase(1, 's1_shuffle_snipe', 'Mortar Crossing', 'build', 2, 'march_b', 'volley', [
    c1.parry(3, 'PARRY SHOT!'),
    c1.shuffle(7, 'right'),
    c1.parry(11, 'PARRY CANNON!'),
    c1.snipe(15, 0.34, 0.28, 'SNIPE BUNKER!'),
  ]),
  phrase(1, 's1_war_chant', 'War Chant', 'breather', 1, 'march_a', 'march', [
    c1.parry(11, 'PARRY SHOT!'),
  ]),
  phrase(1, 's1_twin_towers', 'Twin Towers', 'peak', 2, 'bunker_drive', 'bunker', [
    c1.snipe(5, 0.3, 0.3, 'SNIPE TOWER!'),
    c1.snipe(9, 0.7, 0.3, 'SNIPE TOWER!'),
    c1.parry(13, 'PARRY SALVO!'),
  ]),
  phrase(1, 's1_counter_line', 'Counter Line', 'peak', 3, 'bunker_drive', 'volley', [
    c1.parry(2, 'PARRY SHOT!'),
    c1.hold(7, 'HOLD GUARD!'),
    c1.chain(
      13,
      [
        [0.7, 0.36],
        [0.3, 0.34],
        [0.6, 0.24],
      ],
      'ZIGZAG CHAIN!',
    ),
  ]),
];

export const STAGE2_PHRASES: readonly ChartPhraseSpec[] = [
  phrase(2, 's2_siege_drums', 'Siege Drums', 'intro', 1, 'surge_a', 'march', [
    c2.parry(7, 'PARRY BURST!'),
    c2.shuffle(12, 'left'),
  ]),
  phrase(2, 's2_searchlight_alley', 'Searchlight Alley', 'build', 2, 'stealth_bridge', 'cell', [
    c2.stealth(11, 'HANDS OFF → BREACH!', { rescue: true }),
  ]),
  phrase(2, 's2_siege_crossfire', 'Siege Crossfire', 'peak', 3, 'surge_a', 'volley', [
    c2.parry(3, 'PARRY SHOT!'),
    c2.shuffle(7, 'left'),
    c2.parry(11, 'PARRY CANNON!'),
    c2.shuffle(15, 'right'),
  ]),
  phrase(2, 's2_citadel_approach', 'Citadel Approach', 'build', 2, 'surge_b', 'bunker', [
    c2.parry(3, 'PARRY BURST!'),
    c2.chain(
      7,
      [
        [0.7, 0.34],
        [0.3, 0.36],
        [0.62, 0.24],
      ],
      'ZIGZAG CHAIN!',
      { dmg: 120 },
    ),
    c2.hold(15, 'COUNTER VOLLEY!'),
  ]),
  phrase(2, 's2_drum_line', 'Drum Line', 'breather', 1, 'surge_b', 'march', [
    c2.snipe(10, 0.5, 0.28, 'SNIPE BANNER!'),
  ]),
  phrase(2, 's2_sniper_nest', 'Sniper Nest', 'build', 2, 'bunker_drive', 'bunker', [
    c2.snipe(4, 0.3, 0.28, 'SNIPE NEST!'),
    c2.parry(9, 'PARRY SHOT!'),
    c2.snipe(14, 0.7, 0.3, 'SNIPE NEST!'),
  ]),
  phrase(2, 's2_cell_block', 'Cell Block', 'peak', 3, 'stealth_bridge', 'cell', [
    c2.stealth(7, 'HANDS OFF → BREACH!', { rescue: true }),
    c2.chain(
      14,
      [
        [0.26, 0.36],
        [0.52, 0.28],
        [0.76, 0.36],
      ],
      'SWEEP GUARDS!',
    ),
  ]),
  phrase(2, 's2_gauntlet', 'Gauntlet', 'peak', 3, 'surge_a', 'volley', [
    c2.shuffle(3, 'right'),
    c2.snipe(7, 0.36, 0.3, 'SNIPE GUNNER!'),
    c2.shuffle(11, 'left'),
    c2.parry(15, 'PARRY CANNON!'),
  ]),
  phrase(2, 's2_hold_the_line', 'Hold the Line', 'build', 2, 'surge_b', 'volley', [
    c2.hold(6, 'HOLD GUARD!'),
    c2.parry(10, 'PARRY SHOT!'),
    c2.hold(15, 'COUNTER VOLLEY!'),
  ]),
  phrase(2, 's2_recon', 'Recon', 'breather', 1, 'stealth_bridge', 'cell', [
    c2.stealth(12, 'HANDS OFF → BREACH!'),
  ]),
];

export const STAGE3_BOSS_PHRASES: readonly ChartPhraseSpec[] = [
  phrase(3, 's3_sovereign_rises', 'Sovereign Rises', 'intro', 1, 'boss_swing_a', 'boss', [
    c3.parry(7, 'PARRY SWIPE!'),
    c3.snipe(13, 0.5, 0.24, 'SNIPE CORE!'),
  ]),
  phrase(3, 's3_sovereign_beam', 'Sovereign Beam', 'build', 2, 'boss_swing_a', 'boss', [
    c3.parry(3, 'PARRY SWIPE!'),
    c3.shuffle(7, 'left', 'DODGE BEAM → LEFT!'),
    c3.parry(11, 'PARRY CLAW!'),
    c3.snipe(15, 0.5, 0.24, 'SNIPE CORE!'),
  ]),
  phrase(3, 's3_blight_swarm', 'Blight Swarm', 'build', 2, 'boss_swing_b', 'boss', [
    c3.parry(3, 'PARRY SPORE!'),
    c3.chain(
      7,
      [
        [0.26, 0.35],
        [0.52, 0.39],
        [0.74, 0.32],
      ],
      'SWEEP ADDS!',
    ),
    c3.hold(15, 'BLOCK NOVA!'),
  ]),
  phrase(3, 's3_spore_rain', 'Spore Rain', 'peak', 3, 'boss_drive', 'boss', [
    c3.shuffle(3, 'right', 'DODGE SPORES → RIGHT!'),
    c3.shuffle(7, 'left', 'DODGE SPORES → LEFT!'),
    c3.parry(11, 'PARRY CLAW!'),
    c3.chain(
      15,
      [
        [0.7, 0.34],
        [0.5, 0.26],
        [0.3, 0.34],
      ],
      'SWEEP ADDS!',
    ),
  ]),
  phrase(3, 's3_claw_flurry', 'Claw Flurry', 'peak', 3, 'boss_drive', 'boss', [
    c3.parry(2, 'PARRY CLAW!'),
    c3.parry(5, 'PARRY CLAW!'),
    c3.parry(8, 'PARRY CLAW!'),
    c3.hold(14, 'BLOCK NOVA!'),
  ]),
  phrase(3, 's3_taunt', 'Sovereign Taunt', 'breather', 1, 'boss_swing_a', 'boss', [
    c3.snipe(10, 0.5, 0.24, 'SNIPE CORE!'),
  ]),
  phrase(3, 's3_eyes_of_rot', 'Eyes of Rot', 'build', 2, 'boss_swing_b', 'boss', [
    c3.snipe(4, 0.3, 0.26, 'SNIPE EYE!'),
    c3.snipe(9, 0.7, 0.26, 'SNIPE EYE!'),
    c3.parry(14, 'PARRY SPORE!'),
  ]),
  phrase(3, 's3_nova_cycle', 'Nova Cycle', 'peak', 3, 'boss_drive', 'boss', [
    c3.hold(6, 'BLOCK NOVA!'),
    c3.chain(
      12,
      [
        [0.3, 0.36],
        [0.7, 0.36],
        [0.5, 0.24],
      ],
      'SWEEP ADDS!',
    ),
  ]),
  phrase(3, 's3_flank_cells', 'Flank Cells', 'build', 2, 'stealth_bridge', 'cell', [
    c3.stealth(9, 'HANDS OFF → BREACH!', { rescue: true }),
    c3.parry(14, 'PARRY SPORE!'),
  ]),
  phrase(3, 's3_last_stand', 'Last Stand', 'peak', 3, 'boss_swing_b', 'boss', [
    c3.shuffle(3, 'left', 'DODGE BEAM → LEFT!'),
    c3.snipe(7, 0.66, 0.28, 'SNIPE CORE!'),
    c3.shuffle(11, 'right', 'DODGE BEAM → RIGHT!'),
    c3.parry(15, 'PARRY CLAW!'),
  ]),
];

/** Stage 3 always ends on one of these Multi-Beat Big Finale phrases. */
export const STAGE3_FINALE_PHRASES: readonly ChartPhraseSpec[] = [
  phrase(3, 's3_big_finale', 'BIG FINALE', 'finale', 3, 'finale_climax', 'boss', [
    c3.finale(7, 0.34, 0.3, '1 · LOCK!', 440),
    c3.finale(10, 0.66, 0.3, '2 · ARM!', 440),
    c3.finale(13, 0.5, 0.24, '3 · PAINT!', 560),
    c3.finale(15, 0.5, 0.24, '4 · DETONATE!!', 1040),
  ]),
  phrase(3, 's3_big_finale_rush', 'BIG FINALE', 'finale', 3, 'finale_climax', 'boss', [
    c3.finale(6, 0.66, 0.32, '1 · LOCK!', 440),
    c3.finale(9, 0.34, 0.32, '2 · ARM!', 440),
    c3.finale(12, 0.5, 0.26, '3 · PAINT!', 560),
    c3.finale(15, 0.5, 0.26, '4 · DETONATE!!', 1040),
  ]),
];

export const ALL_CHART_PHRASES: readonly ChartPhraseSpec[] = [
  ...STAGE1_PHRASES,
  ...STAGE2_PHRASES,
  ...STAGE3_BOSS_PHRASES,
  ...STAGE3_FINALE_PHRASES,
];

// =============================================================================
// 5. Stitching: chart phrases -> stages, and the required march beats
// =============================================================================

/** The first bar of every stage is a count-in: no march beats are required. */
export const COUNT_IN_BEATS = 4;

/**
 * Beats (phrase-relative, inclusive) where the thumb is busy with a call, so no
 * march STRIKE is required. Playfield calls get one beat of thumb travel on each side.
 */
export function getCallRestWindow(call: QteCallSpec): { start: number; end: number } {
  if (call.kind === 'parry') {
    return { start: call.beatOffset, end: call.beatOffset };
  }
  if (call.kind === 'hold_counter') {
    return { start: call.beatOffset - call.durationBeats, end: call.beatOffset };
  }
  return { start: call.beatOffset - call.durationBeats - 1, end: call.beatOffset + 1 };
}

/** Required march beats (beats 1 & 3 of each bar) minus every call's rest window. */
export function computeMarchBeats(
  phrases: readonly StitchedPhrase[],
  totalBeats: number,
): number[] {
  const rests: { start: number; end: number }[] = [];
  for (const sp of phrases) {
    for (const call of sp.phrase.calls) {
      const w = getCallRestWindow(call);
      rests.push({ start: sp.startBeat + w.start, end: sp.startBeat + w.end });
    }
  }
  const beats: number[] = [];
  for (let b = COUNT_IN_BEATS; b < totalBeats; b += 2) {
    if (!rests.some((r) => b >= r.start && b <= r.end)) {
      beats.push(b);
    }
  }
  return beats;
}

function buildStitchedStage(
  stage: 1 | 2 | 3,
  title: string,
  bpm: number,
  chosen: readonly ChartPhraseSpec[],
): StitchedStage {
  const phrases: StitchedPhrase[] = [];
  let cursor = 0;
  for (const p of chosen) {
    const m = MUSIC_PHRASES[p.musicId];
    if (!m) throw new Error(`Missing music phrase "${p.musicId}"`);
    const beats = p.bars * 4;
    phrases.push({ phrase: p, music: m, startBeat: cursor, endBeat: cursor + beats });
    cursor += beats;
  }
  return {
    stage,
    title,
    bpm,
    startBeat: 0,
    totalBeats: cursor,
    phrases,
    marchBeats: computeMarchBeats(phrases, cursor),
  };
}

function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    const a = out[i];
    const b = out[j];
    if (a !== undefined && b !== undefined) {
      out[i] = b;
      out[j] = a;
    }
  }
  return out;
}

/** Phrases per stage: ~60s at 100 BPM, ~77s at 112 BPM, ~77s at 124 BPM (incl. finale). */
export const STAGE_PHRASE_COUNTS = [6, 9, 9] as const;

/**
 * Constraint-based walk over a stage's pool: open on an intro, place a breather every
 * 3–4 phrases, never repeat a phrase, and order the rest by rising difficulty.
 */
export function pickStagePhrases(
  pool: readonly ChartPhraseSpec[],
  count: number,
  rng: Rng,
): ChartPhraseSpec[] {
  const intros = shuffled(
    pool.filter((p) => p.role === 'intro'),
    rng,
  );
  const breathers = shuffled(
    pool.filter((p) => p.role === 'breather'),
    rng,
  );
  const others = shuffled(
    pool.filter((p) => p.role === 'build' || p.role === 'peak'),
    rng,
  );
  const intro = intros[0];
  if (!intro) throw new Error('Stage pool needs an intro phrase');

  const breatherSlots = new Set<number>();
  for (
    let slot = 3 + rng.int(2);
    slot < count - 1 && breatherSlots.size < breathers.length;
    slot += 3 + rng.int(2)
  ) {
    breatherSlots.add(slot);
  }
  const fillerCount = count - 1 - breatherSlots.size;
  const spares = [...intros.slice(1), ...breathers.slice(breatherSlots.size)];
  const filler = [...others, ...spares].slice(0, fillerCount);
  if (filler.length < fillerCount) throw new Error('Stage pool too small for phrase count');
  // Rising difficulty, random among equals (the shuffle above breaks ties).
  filler.sort((a, b) => a.difficulty - b.difficulty);

  const out: ChartPhraseSpec[] = [intro];
  let b = 0;
  let f = 0;
  for (let slot = 1; slot < count; slot++) {
    const next = breatherSlots.has(slot) ? breathers[b++] : filler[f++];
    if (!next) throw new Error('Stitcher ran out of phrases');
    out.push(next);
  }
  return out;
}

/** Stitch a complete 3-stage campaign track deterministically from a seed & difficulty tier. */
export function stitchCampaignStages(
  seed: number,
  difficultyTier = 0,
): readonly [StitchedStage, StitchedStage, StitchedStage] {
  const rng = createRng(seed);
  const bpmBoost = Math.min(20, difficultyTier * 5);
  const s1 = pickStagePhrases(STAGE1_PHRASES, STAGE_PHRASE_COUNTS[0], rng);
  const s2 = pickStagePhrases(STAGE2_PHRASES, STAGE_PHRASE_COUNTS[1], rng);
  const s3 = [
    ...pickStagePhrases(STAGE3_BOSS_PHRASES, STAGE_PHRASE_COUNTS[2], rng),
    rng.pick(STAGE3_FINALE_PHRASES),
  ];
  return [
    buildStitchedStage(1, 'Stage 1 · Breach', 100 + bpmBoost, s1),
    buildStitchedStage(2, 'Stage 2 · Escalation', 112 + bpmBoost, s2),
    buildStitchedStage(3, 'Stage 3 · Rival God Boss', 124 + bpmBoost, s3),
  ];
}

export function getLeadingBoonFamily(boons: readonly BoonSpec[], fallback: BoonFamily): BoonFamily {
  const counts: Record<BoonFamily, number> = { brutality: 0, cunning: 0, rhythm: 0 };
  for (const b of boons) counts[b.family] += 1;
  let best = fallback;
  for (const fam of ['brutality', 'cunning', 'rhythm'] as const) {
    if (counts[fam] > counts[best]) best = fam;
  }
  return best;
}
