/**
 * Choreographed 0.5-APM Set-Piece Stages + Endless Streamer for GET TO DA CHOPPAH.
 * Every set-piece is spaced ~11.5 tiles apart (~2.4 seconds at base run speed 4.7 tiles/s),
 * giving clear sightlines and deliberate action-selection + timing!
 */
import type {
  AltarMutationId,
  ChoppahSetPiece,
  ChoppahStageIndex,
  ChoppahStageMeta,
  CounterColor,
  SetPieceKind,
  SetPiecePropVisual,
} from './choppah_types';

export const HIGHWAY_X = 18;
export const SET_PIECE_SPACING = 11.8; // ~2.45s between set-pieces (~0.41 APM!)

export const CHOPPAH_STAGES: readonly ChoppahStageMeta[] = [
  {
    index: 0,
    id: 'volcanic_fortress',
    title: '1. VOLCANIC SCRAP-FORTRESS',
    subtitle: '12 Timed Set-Pieces -> IRON DREAD-WALKER Showdown -> Drop-Choppah',
    biome: 'volcanic_scrap',
    bossKind: 'boss_walker',
    bossName: 'IRON DREAD-WALKER',
    isEndless: false,
    setPieceCount: 12,
  },
  {
    index: 1,
    id: 'foundry_railyard',
    title: '2. GILDED FOUNDRY RAIL-YARD',
    subtitle: '14 Timed Set-Pieces -> ARMORED SIEGE-JUGGERNAUT -> Drop-Choppah',
    biome: 'gilded_foundry',
    bossKind: 'boss_juggernaut',
    bossName: 'ARMORED SIEGE-JUGGERNAUT',
    isEndless: false,
    setPieceCount: 14,
  },
  {
    index: 2,
    id: 'void_citadel',
    title: '3. VOID-MAW CRATER CITADEL',
    subtitle: '16 Timed Set-Pieces -> DA VOID-MAW LEVIATHAN -> Drop-Choppah',
    biome: 'void_crater',
    bossKind: 'boss_void_maw',
    bossName: 'DA VOID-MAW LEVIATHAN',
    isEndless: false,
    setPieceCount: 16,
  },
  {
    index: 3,
    id: 'endless_waaagh',
    title: '∞ ENDLESS WAAAGH! RUNNER',
    subtitle: 'Infinite Timed Set-Pieces & Pacing Mega-Bosses · Chase 0-Hit Perfection!',
    biome: 'volcanic_scrap',
    bossKind: 'boss_walker',
    bossName: 'IRON DREAD-WALKER',
    isEndless: true,
    setPieceCount: 10,
  },
] as const;

export const ALTAR_MUTATION_INFO: Record<
  AltarMutationId,
  { readonly shortName: string; readonly banner: string; readonly color: string }
> = {
  chain_lightning_leap: {
    shortName: 'ZAP-LEAP',
    banner: 'ALTAR SMASHED: CHAIN-LIGHTNING LEAP!! (+2 SKULLS)',
    color: '#38bdf8',
  },
  napalm_detonations: {
    shortName: 'NAPALM',
    banner: 'ALTAR SMASHED: NAPALM BARREL BLASTS!! (+2 SKULLS)',
    color: '#f97316',
  },
  twin_harpoon: {
    shortName: 'TWIN KLAW',
    banner: 'ALTAR SMASHED: TWIN KLAW HARPOON!! (+2 SKULLS)',
    color: '#facc15',
  },
  hyper_parry: {
    shortName: 'HYPER PARRY',
    banner: 'ALTAR SMASHED: HYPER PARRY WINDOW!! (+2 SKULLS)',
    color: '#f472b6',
  },
};

const STAGE_SCRIPTS: readonly (readonly SetPieceKind[])[] = [
  // Stage 1: Teaches each counter cleanly then weaves them into rhythmic combos!
  [
    'barrel_squad',
    'lava_laser',
    'pink_rocket',
    'cyan_bunker',
    'flame_bunker',
    'rampage_altar',
    'pink_rocket',
    'barrel_squad',
    'flame_bunker',
    'cyan_bunker',
    'lava_laser',
    'pink_rocket',
  ],
  // Stage 2: Foundry Rail-Yard — heavier bunkers, lasers & cyan shield blocks!
  [
    'barrel_squad',
    'cyan_bunker',
    'lava_laser',
    'pink_rocket',
    'flame_bunker',
    'cyan_bunker',
    'rampage_altar',
    'lava_laser',
    'pink_rocket',
    'flame_bunker',
    'barrel_squad',
    'cyan_bunker',
    'pink_rocket',
    'flame_bunker',
  ],
  // Stage 3: Void Crater Citadel — full mastery gauntlet!
  [
    'pink_rocket',
    'flame_bunker',
    'cyan_bunker',
    'barrel_squad',
    'lava_laser',
    'pink_rocket',
    'cyan_bunker',
    'rampage_altar',
    'flame_bunker',
    'pink_rocket',
    'lava_laser',
    'cyan_bunker',
    'barrel_squad',
    'flame_bunker',
    'pink_rocket',
    'cyan_bunker',
  ],
];

const ENDLESS_POOL: readonly SetPieceKind[] = [
  'barrel_squad',
  'pink_rocket',
  'lava_laser',
  'flame_bunker',
  'cyan_bunker',
];

const MUTATION_ORDER: readonly AltarMutationId[] = [
  'chain_lightning_leap',
  'napalm_detonations',
  'twin_harpoon',
  'hyper_parry',
];

export function makeSetPiece(
  id: number,
  kind: SetPieceKind,
  y: number,
  indexSeed: number,
): ChoppahSetPiece {
  let color: CounterColor;
  let requiredButton: 'choppa' | 'leap' | 'harpoon';
  let label: string;
  let length: number;
  let visuals: SetPiecePropVisual[];
  let mutation: AltarMutationId | undefined;

  if (kind === 'barrel_squad') {
    color = 'pink';
    requiredButton = 'choppa';
    label = 'CHOPPA CLEAVE!';
    length = 2.4;
    visuals = [
      { kind: 'barrel', ox: -1.4, oy: 0.2, alive: true },
      { kind: 'barrel', ox: 1.4, oy: 0.2, alive: true },
      { kind: 'trooper', ox: -2.2, oy: -0.6, alive: true },
      { kind: 'trooper', ox: -0.7, oy: -0.8, alive: true },
      { kind: 'trooper', ox: 0.7, oy: -0.8, alive: true },
      { kind: 'trooper', ox: 2.2, oy: -0.6, alive: true },
      { kind: 'trooper', ox: 0, oy: 0.7, alive: true },
    ];
  } else if (kind === 'pink_rocket') {
    color = 'pink';
    requiredButton = 'choppa';
    label = 'PARRY PINK!';
    length = 2.8;
    visuals = [
      { kind: 'walker', ox: 0, oy: -1.6, alive: true },
      { kind: 'trooper', ox: -2.3, oy: -1.0, alive: true },
      { kind: 'trooper', ox: 2.3, oy: -1.0, alive: true },
    ];
  } else if (kind === 'lava_laser') {
    color = 'orange';
    requiredButton = 'leap';
    label = 'LEAP ORANGE!';
    length = 3.8;
    visuals = [
      { kind: 'pylon', ox: -4.6, oy: 0, alive: true },
      { kind: 'pylon', ox: 4.6, oy: 0, alive: true },
      { kind: 'trooper', ox: -1.5, oy: -2.5, alive: true },
      { kind: 'trooper', ox: 0, oy: -2.7, alive: true },
      { kind: 'trooper', ox: 1.5, oy: -2.5, alive: true },
    ];
  } else if (kind === 'flame_bunker') {
    color = 'orange';
    requiredButton = 'leap';
    label = 'LEAP INTO BUNKER!';
    length = 4.2;
    visuals = [
      { kind: 'bunker', ox: 0, oy: 0, alive: true },
      { kind: 'trooper', ox: -2.6, oy: -0.8, alive: true },
      { kind: 'trooper', ox: 2.6, oy: -0.8, alive: true },
      { kind: 'barrel', ox: -2.4, oy: 0.9, alive: true },
      { kind: 'barrel', ox: 2.4, oy: 0.9, alive: true },
    ];
  } else if (kind === 'cyan_bunker') {
    color = 'cyan';
    requiredButton = 'harpoon';
    label = 'HARPOON CYAN!';
    length = 3.4;
    visuals = [
      { kind: 'bunker', ox: 0, oy: -0.4, alive: true },
      { kind: 'warden', ox: -2.0, oy: 1.0, alive: true },
      { kind: 'warden', ox: 2.0, oy: 1.0, alive: true },
      { kind: 'trooper', ox: 0, oy: -1.8, alive: true },
    ];
  } else {
    color = 'emerald';
    requiredButton = 'choppa';
    label = 'SMASH ALTAR!';
    length = 2.4;
    mutation =
      MUTATION_ORDER[Math.abs(indexSeed) % MUTATION_ORDER.length] ?? 'chain_lightning_leap';
    visuals = [{ kind: 'altar', ox: 0, oy: 0, alive: true }];
  }

  return {
    id,
    kind,
    color,
    requiredButton,
    label,
    y,
    length,
    resolved: false,
    hitPlayer: false,
    launched: false,
    threatY: y,
    threatSpeed: kind === 'pink_rocket' ? 4.4 : kind === 'lava_laser' ? 1.8 : 0,
    reflected: false,
    reflectedHit: false,
    visuals,
    ...(mutation !== undefined ? { mutation } : {}),
  };
}

export function buildStageSetPieces(
  stageIndex: ChoppahStageIndex,
  nextId: () => number,
  startY = -13.5,
): { setPieces: ChoppahSetPiece[]; endY: number } {
  const script =
    stageIndex < 3
      ? (STAGE_SCRIPTS[stageIndex] ?? STAGE_SCRIPTS[0] ?? [])
      : buildEndlessBatchKinds(0, 10);
  const setPieces: ChoppahSetPiece[] = [];
  let cursorY = startY;
  for (let i = 0; i < script.length; i++) {
    const kind = script[i] ?? 'barrel_squad';
    setPieces.push(makeSetPiece(nextId(), kind, cursorY, stageIndex * 17 + i));
    cursorY -= SET_PIECE_SPACING;
  }
  return { setPieces, endY: cursorY };
}

export function buildEndlessBatchKinds(batchNum: number, count: number): SetPieceKind[] {
  const out: SetPieceKind[] = [];
  for (let i = 0; i < count; i++) {
    if (i === Math.floor(count / 2)) {
      out.push('rampage_altar');
      continue;
    }
    const idx = (batchNum * 7 + i * 3 + (i % 2)) % ENDLESS_POOL.length;
    out.push(ENDLESS_POOL[idx] ?? 'barrel_squad');
  }
  return out;
}
