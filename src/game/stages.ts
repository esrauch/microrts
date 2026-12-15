/**
 * All 20 handcrafted 8x12 (336x504, 42px block grid) vertical fortress towers for BREACH BOYZ (v2.1).
 * Every stage is authored on an exact 8x12 ASCII block blueprint obeying all 8 criteria in
 * LEVEL_DESIGN_CRITERIA.md:
 * - Countable 42px block heights (<=3 blocks safe, >=4 blocks SPLAT at 147px)
 * - Dense interlocking chambers, chimneys, alcoves & split elevation (zero "3 flat shelves"!)
 * - Monotonic scarcity curve (T1 -> T4), tight glyph slack (0..+2), 60% -> 100% quotas
 * - Balanced 6-glyph coverage (>= 6/20 stages each) & load-bearing contraptions/remixes
 */
import {
  GRID_COLS,
  GRID_ROWS,
  MAT_GLASS,
  MAT_LAVA,
  MAT_REINFORCED,
  MAT_SOFT,
  MAT_STEEL,
  TILE_SIZE,
  TOWER_HEIGHT,
  TOWER_WIDTH,
  type StageSpec,
  type TerrainShape,
  type TierId,
  type TierTheme,
} from './types';

export interface TierInfo {
  id: TierId;
  name: string;
  theme: TierTheme;
  tagline: string;
}

export const TIERS: readonly TierInfo[] = [
  {
    id: 1,
    name: "Surfin' Scrapyard",
    theme: 'scrapyard',
    tagline: 'One War-Glyph at a time: Drill, Junk, Nob, Rokkit & Squig.',
  },
  {
    id: 2,
    name: 'Kokomo Foundry',
    theme: 'foundry',
    tagline: 'Laser-tanking Nobs, hostile Wardens, zero-Nob pits & lethal shafts.',
  },
  {
    id: 3,
    name: 'Iron Citadel',
    theme: 'citadel',
    tagline: 'Mandatory Klona-Vats, sealed Tellyportas, Twin Pods & Walkers.',
  },
  {
    id: 4,
    name: 'Void-Maw Reef',
    theme: 'void_maw',
    tagline: 'Mayhem tower inversions, 100%-glory runs & the Abyss Boss.',
  },
];

/**
 * Compile an 8x12 ASCII block blueprint into exact 42px-aligned TerrainShapes.
 * Legend:
 *   '.' = Air
 *   '#' = MAT_STEEL (indestructible girder block)
 *   'S' = MAT_SOFT (drillable / burnable rock)
 *   'R' = MAT_REINFORCED (Squig-only vault armor)
 *   'G' = MAT_GLASS (shatterable skylight / window)
 *   'L' = MAT_LAVA (molten slag / void acid trough, recessed 6px below floor level)
 */
function grid(rows: readonly string[]): TerrainShape[] {
  if (rows.length !== GRID_ROWS) {
    throw new Error(`Expected ${GRID_ROWS} rows, got ${rows.length}`);
  }
  const shapes: TerrainShape[] = [];
  for (let r = 0; r < GRID_ROWS; r++) {
    const line = rows[r] ?? '';
    if (line.length !== GRID_COLS) {
      throw new Error(`Row ${r} expected ${GRID_COLS} cols, got ${line.length}`);
    }
    for (let c = 0; c < GRID_COLS; c++) {
      const ch = line[c];
      const x = c * TILE_SIZE;
      const y = r * TILE_SIZE;
      if (ch === '#') {
        shapes.push({ kind: 'rect', x, y, w: TILE_SIZE, h: TILE_SIZE, mat: MAT_STEEL });
      } else if (ch === 'S') {
        shapes.push({ kind: 'rect', x, y, w: TILE_SIZE, h: TILE_SIZE, mat: MAT_SOFT });
      } else if (ch === 'R') {
        shapes.push({ kind: 'rect', x, y, w: TILE_SIZE, h: TILE_SIZE, mat: MAT_REINFORCED });
      } else if (ch === 'G') {
        shapes.push({ kind: 'rect', x, y, w: TILE_SIZE, h: TILE_SIZE, mat: MAT_GLASS });
      } else if (ch === 'L') {
        shapes.push({
          kind: 'rect',
          x,
          y: y + 6,
          w: TILE_SIZE,
          h: TILE_SIZE - 6,
          mat: MAT_LAVA,
        });
      }
    }
  }
  return shapes;
}

/** Tile center X and bottom floor Y for placing entities on standing tile `(col, row)`. */
function stand(col: number, row: number): { x: number; y: number } {
  return { x: col * TILE_SIZE + TILE_SIZE * 0.5, y: (row + 1) * TILE_SIZE };
}

/** Ceiling-anchored top position for hanging stalactites anchored under row `ceilingRow`. */
function hang(col: number, ceilingRow: number): { x: number; y: number } {
  return { x: col * TILE_SIZE + TILE_SIZE * 0.5, y: (ceilingRow + 1) * TILE_SIZE };
}

export const STAGES: readonly StageSpec[] = [
  // =========================================================================
  // TIER 1 — SURFIN' SCRAPYARD (S1–S5): SINGLE-GLYPH ONBOARDING LADDER
  // Bounds: 1-2 types (3 max S5), slack <= +2, min 1-3 actions, quota 60-75%
  // =========================================================================
  {
    id: 1,
    tier: 1,
    stageInTier: 1,
    tierName: "Surfin' Scrapyard",
    name: 'Just Drill!',
    subtitle: 'Learn Stompa-Drill (staggered shafts)',
    theme: 'scrapyard',
    width: TOWER_WIDTH,
    height: TOWER_HEIGHT,
    dropPods: [{ ...stand(1, 1), dir: 1 }],
    totalOrcs: 12,
    breachQuota: 9, // 75%
    parBreach: 12,
    parTimeSec: 45,
    timeLimitSec: 120,
    spawnInterval: 1.2,
    toys: { rokkit: 0, nob: 0, junk: 0, burna: 0, drill: 4, squig: 0 },
    wargodTip: 'PAINT DRILL GLYPHS ON DA SOFT FLOORS TO PUNCH STAGGERED SHAFTS DOWN INTO DA CORE!!',
    ghostHint: { glyph: 'drill', col: 2, row: 1 },
    terrain: grid([
      '########',
      '#......#',
      '##SS####',
      '#......#',
      '#......#',
      '###SS###',
      '#......#',
      '#......#',
      '####SS##',
      '#......#',
      '#......#',
      '########',
    ]),
    enemies: [{ kind: 'reactor_core', ...stand(6, 10), dir: -1 }],
    contraptions: [{ kind: 'loot_crate', ...stand(1, 4), rewardToy: 'drill', rewardCount: 1 }],
  },

  {
    id: 2,
    tier: 1,
    stageInTier: 2,
    tierName: "Surfin' Scrapyard",
    name: "Wouldn't It Be Bridged?",
    subtitle: 'Learn indoor Scrap-Bridge & Burna-Basher',
    theme: 'scrapyard',
    width: TOWER_WIDTH,
    height: TOWER_HEIGHT,
    dropPods: [{ ...stand(1, 5), dir: 1 }],
    totalOrcs: 10,
    breachQuota: 7, // 70%
    parBreach: 10,
    parTimeSec: 45,
    timeLimitSec: 120,
    spawnInterval: 1.25,
    toys: { rokkit: 0, nob: 0, junk: 2, burna: 2, drill: 0, squig: 0 },
    wargodTip: 'PAINT JUNK AT DA LAVA EDGE TO POUR A BRIDGE INDOORS, THEN BURNA THRU DA BULKHEAD!!',
    ghostHint: { glyph: 'junk', col: 2, row: 5, dir: 1 },
    terrain: grid([
      '########',
      '#......#',
      '#.#....#',
      '#.#.##.#',
      '########',
      '#....S.#',
      '#SSLL###',
      '#S..#..#',
      '#S..#..#',
      '#S.....#',
      '#S.....#',
      '########',
    ]),
    enemies: [{ kind: 'reactor_core', ...stand(6, 5), dir: -1 }],
    contraptions: [],
  },

  {
    id: 3,
    tier: 1,
    stageInTier: 3,
    tierName: "Surfin' Scrapyard",
    name: 'Tailor-Made for Nobs',
    subtitle: 'Learn Shield-Nob Blocker & vertical drops',
    theme: 'scrapyard',
    width: TOWER_WIDTH,
    height: TOWER_HEIGHT,
    dropPods: [{ ...stand(4, 2), dir: 1 }],
    totalOrcs: 12,
    breachQuota: 9, // 75%
    parBreach: 11,
    parTimeSec: 50,
    timeLimitSec: 130,
    spawnInterval: 1.25,
    toys: { rokkit: 0, nob: 2, junk: 0, burna: 0, drill: 3, squig: 0 },
    wargodTip:
      'PAINT NOB RIGHT OF DA POD TO TURN BOYZ FROM LAVA, THEN DRILL DOWN LEFT TO DA CORE!!',
    ghostHint: { glyph: 'nob', col: 5, row: 2 },
    terrain: grid([
      '########',
      '#......#',
      '#......#',
      '#SS##SL#',
      '#.....##',
      '#......#',
      '##SS####',
      '#......#',
      '#......#',
      '########',
      '#......#',
      '########',
    ]),
    enemies: [{ kind: 'reactor_core', ...stand(6, 8), dir: -1 }],
    contraptions: [{ kind: 'loot_crate', ...stand(1, 5), rewardToy: 'drill', rewardCount: 1 }],
  },

  {
    id: 4,
    tier: 1,
    stageInTier: 4,
    tierName: "Surfin' Scrapyard",
    name: "Surfin' Rokkit U.S.A.",
    subtitle: 'Learn Rokkit climb, 4-block safe glide & Switch',
    theme: 'scrapyard',
    width: TOWER_WIDTH,
    height: TOWER_HEIGHT,
    dropPods: [{ ...stand(1, 6), dir: 1 }],
    totalOrcs: 12,
    breachQuota: 9, // 75%
    parBreach: 12,
    parTimeSec: 55,
    timeLimitSec: 130,
    spawnInterval: 1.25,
    toys: { rokkit: 2, nob: 0, junk: 0, burna: 2, drill: 0, squig: 0 },
    wargodTip: 'PAINT ROKKIT SO 1 BOY CLIMBS UP & GLIDES DOWN DA 4-BLOCK DROP TO FLIP DA SWITCH!!',
    ghostHint: { glyph: 'rokkit', col: 2, row: 6 },
    terrain: grid([
      '########',
      '#......#',
      '#......#',
      '#..###.#',
      '#..#...#',
      '#..#...#',
      '#..S...#',
      '######.#',
      '#....#.#',
      '#....#.#',
      '#....#.#',
      '########',
    ]),
    enemies: [
      { kind: 'power_switch', ...stand(6, 10), dir: -1, linkId: 'S4' },
      { kind: 'reactor_core', ...stand(5, 6), dir: -1 },
    ],
    contraptions: [
      { kind: 'laser_gate', ...stand(4, 6), height: TILE_SIZE, linkId: 'S4' },
      { kind: 'loot_crate', ...stand(4, 2), rewardToy: 'burna', rewardCount: 1 },
    ],
  },

  {
    id: 5,
    tier: 1,
    stageInTier: 5,
    tierName: "Surfin' Scrapyard",
    name: 'Catch a Squig-Wave',
    subtitle: 'Learn Squig vs Reinforced & indoor Junk-Ramp',
    theme: 'scrapyard',
    width: TOWER_WIDTH,
    height: TOWER_HEIGHT,
    dropPods: [{ ...stand(1, 2), dir: 1 }],
    totalOrcs: 12,
    breachQuota: 8, // 67%
    parBreach: 10,
    parTimeSec: 60,
    timeLimitSec: 135,
    spawnInterval: 1.25,
    toys: { rokkit: 0, nob: 0, junk: 2, burna: 0, drill: 0, squig: 3 },
    wargodTip:
      'SQUIG BLASTS REINFORCED ARMOR & BUNKERS — THEN POUR AN INDOOR JUNK RAMP UP TO DA CORE!!',
    ghostHint: { glyph: 'squig', col: 2, row: 2 },
    terrain: grid([
      '########',
      '#......#',
      '#..R...#',
      '######.#',
      '#......#',
      '###....#',
      '########',
      '#......#',
      '#......#',
      '#......#',
      '#......#',
      '########',
    ]),
    enemies: [
      { kind: 'bunker', ...stand(5, 2), dir: 1, sightRange: 84 },
      { kind: 'reactor_core', ...stand(1, 4), dir: 1 },
    ],
    contraptions: [],
  },

  // =========================================================================
  // TIER 2 — KOKOMO FOUNDRY (S6–S10): DUAL-USE INVERSIONS & BINARY COMBAT
  // Bounds: 2-4 types, slack <= +2, min 4-6 actions, quota 80-85%
  // =========================================================================
  {
    id: 6,
    tier: 2,
    stageInTier: 1,
    tierName: 'Kokomo Foundry',
    name: 'Nob Vibrations',
    subtitle: 'Shield-Nob laser-tank + Rokkit chimney flank',
    theme: 'foundry',
    width: TOWER_WIDTH,
    height: TOWER_HEIGHT,
    dropPods: [{ ...stand(2, 8), dir: 1 }],
    totalOrcs: 12,
    breachQuota: 10, // 83%
    parBreach: 12,
    parTimeSec: 65,
    timeLimitSec: 145,
    spawnInterval: 1.25,
    toys: { rokkit: 1, nob: 1, junk: 0, burna: 0, drill: 3, squig: 0 },
    wargodTip:
      'NOB SOAKS DA TURRET LASER & BOUNCES A ROKKIT UP DA JUMP-PAD TO DROP BEHIND & FREE DA NOB!!',
    terrain: grid([
      '########',
      '#......#',
      '#......#',
      '##..SS##',
      '##.....#',
      '##.....#',
      '#####S##',
      '##.#...#',
      '#......#',
      '###S####',
      '#......#',
      '########',
    ]),
    enemies: [
      { kind: 'laser_turret', ...stand(5, 8), dir: -1, sightRange: 80 },
      { kind: 'reactor_core', ...stand(6, 10), dir: -1 },
    ],
    contraptions: [
      { kind: 'jump_pad', ...stand(1, 8), vx: 58, vy: -340 },
      { kind: 'loot_crate', ...stand(4, 2), rewardToy: 'drill', rewardCount: 1 },
    ],
  },

  {
    id: 7,
    tier: 2,
    stageInTier: 2,
    tierName: 'Kokomo Foundry',
    name: "Don't Worry, Shield-Boy",
    subtitle: 'Reuse hostile Warden + bury Warden #2 with Junk',
    theme: 'foundry',
    width: TOWER_WIDTH,
    height: TOWER_HEIGHT,
    dropPods: [{ ...stand(3, 2), dir: 1 }],
    totalOrcs: 12,
    breachQuota: 10, // 83%
    parBreach: 12,
    parTimeSec: 65,
    timeLimitSec: 145,
    spawnInterval: 1.25,
    toys: { rokkit: 0, nob: 0, junk: 1, burna: 1, drill: 3, squig: 0 },
    wargodTip:
      'LET WARDEN #1 BOUNCE YOU LEFT TO DRILL! BURY WARDEN #2 UNDER A JUNK RAMP & BURNA TO DA CORE!!',
    terrain: grid([
      '########',
      '#......#',
      '#......#',
      '#S######',
      '#......#',
      '#......#',
      '#####S##',
      '#......#',
      '#....S.#',
      '#..##S##',
      '#LL##..#',
      '########',
    ]),
    enemies: [
      { kind: 'warden', ...stand(5, 2), dir: -1 },
      { kind: 'warden', ...stand(3, 5), dir: -1 },
      { kind: 'reactor_core', ...stand(6, 8), dir: -1 },
    ],
    contraptions: [],
  },

  {
    id: 8,
    tier: 2,
    stageInTier: 3,
    tierName: 'Kokomo Foundry',
    name: 'I Get Drill-Around',
    subtitle: 'Zero-Nob holding pit (cancellation) + 4-block glide',
    theme: 'foundry',
    width: TOWER_WIDTH,
    height: TOWER_HEIGHT,
    dropPods: [{ ...stand(1, 2), dir: 1 }],
    totalOrcs: 12,
    breachQuota: 10, // 83%
    parBreach: 12,
    parTimeSec: 70,
    timeLimitSec: 150,
    spawnInterval: 1.35,
    toys: { rokkit: 1, nob: 0, junk: 0, burna: 2, drill: 3, squig: 0 },
    wargodTip:
      'ZERO NOBS!! STOP DRILL WITH A BURNA GLYPH 1 BLOCK BELOW TO DIG A HOLDING PIT WHILE ROKKIT FLIPS DA SWITCH!!',
    terrain: grid([
      '########',
      '#......#',
      '#......#',
      '#SSS.#.#',
      '#SSS.#.#',
      '###..#.#',
      '#...##.#',
      '#...##.#',
      '##S###.#',
      '#....#.#',
      '#......#',
      '########',
    ]),
    enemies: [
      { kind: 'trooper', ...stand(4, 10), dir: 1, sightRange: 84 },
      { kind: 'power_switch', ...stand(6, 10), dir: -1, linkId: 'S8' },
      { kind: 'reactor_core', ...stand(1, 10), dir: 1 },
    ],
    contraptions: [{ kind: 'laser_gate', ...stand(2, 10), height: TILE_SIZE, linkId: 'S8' }],
  },

  {
    id: 9,
    tier: 2,
    stageInTier: 4,
    tierName: 'Kokomo Foundry',
    name: '2 Minutes Before Krump-Night',
    subtitle: '4-block catch-ramp fall-break + RUSH sprint',
    theme: 'foundry',
    width: TOWER_WIDTH,
    height: TOWER_HEIGHT,
    dropPods: [{ ...stand(1, 1), dir: 1 }],
    totalOrcs: 13,
    breachQuota: 11, // 85%
    parBreach: 13,
    parTimeSec: 48,
    timeLimitSec: 80,
    spawnInterval: 1.3,
    toys: { rokkit: 1, nob: 0, junk: 3, burna: 1, drill: 1, squig: 0 },
    wargodTip:
      '4-BLOCK LETHAL DROP!! SEND 1 ROKKIT TO POUR A CATCH-RAMP, BRIDGE LAVA, BURNA WALL & HIT RUSH!!',
    terrain: grid([
      '########',
      '#......#',
      '#####..#',
      '#......#',
      '#......#',
      '#......#',
      '#S######',
      '#......#',
      '#....S.#',
      '##LL#S##',
      '########',
      '########',
    ]),
    enemies: [{ kind: 'reactor_core', ...stand(6, 8), dir: -1 }],
    contraptions: [],
  },

  {
    id: 10,
    tier: 2,
    stageInTier: 5,
    tierName: 'Kokomo Foundry',
    name: 'Little Deuce Foundry',
    subtitle: '4-story Foundry exam (combat + armor + bridge)',
    theme: 'foundry',
    width: TOWER_WIDTH,
    height: TOWER_HEIGHT,
    dropPods: [{ ...stand(1, 1), dir: 1 }],
    totalOrcs: 12,
    breachQuota: 10, // 83%
    parBreach: 11,
    parTimeSec: 70,
    timeLimitSec: 155,
    spawnInterval: 1.25,
    toys: { rokkit: 0, nob: 0, junk: 1, burna: 2, drill: 1, squig: 1 },
    wargodTip:
      '4-STORY FOUNDRY!! BRIDGE LAVA, ROAST WARDEN, BLAST REINFORCED DOOR & DRILL INTO DA CORE VAULT!!',
    terrain: grid([
      '########',
      '#......#',
      '##LL##.#',
      '#......#',
      '#......#',
      '#.######',
      '#......#',
      '#..R...#',
      '#####S##',
      '#......#',
      '#......#',
      '########',
    ]),
    enemies: [
      { kind: 'warden', ...stand(3, 4), dir: 1 },
      { kind: 'trooper', ...stand(4, 10), dir: -1, sightRange: 84 },
      { kind: 'reactor_core', ...stand(6, 10), dir: -1 },
    ],
    contraptions: [{ kind: 'loot_crate', ...stand(6, 4), rewardToy: 'burna', rewardCount: 1 }],
  },

  // =========================================================================
  // TIER 3 — IRON CITADEL (S11–S15): CONTRAPTIONS & TWIN PODS
  // Bounds: 3-5 types, slack <= +1, min 5-8 actions, quota 85-95%
  // =========================================================================
  {
    id: 11,
    tier: 3,
    stageInTier: 1,
    tierName: 'Iron Citadel',
    name: 'Klone Around',
    subtitle: '1 Squig + Klona-Vat cracks DOUBLE Reinforced vaults!',
    theme: 'citadel',
    width: TOWER_WIDTH,
    height: TOWER_HEIGHT,
    dropPods: [{ ...stand(1, 2), dir: 1 }],
    totalOrcs: 14,
    breachQuota: 12, // 86%
    parBreach: 14,
    parTimeSec: 65,
    timeLimitSec: 150,
    spawnInterval: 1.35,
    toys: { rokkit: 0, nob: 0, junk: 1, burna: 2, drill: 1, squig: 1 },
    wargodTip:
      'ONLY 1 SQUIG FOR DOUBLE REINFORCED VAULTS!! PAINT SQUIG BEFORE DA KLONA-VAT TO DOUBLE IT!!',
    terrain: grid([
      '########',
      '#......#',
      '#...RR.#',
      '######.#',
      '#......#',
      '#......#',
      '#S######',
      '#......#',
      '#...S..#',
      '##LL####',
      '########',
      '########',
    ]),
    enemies: [
      { kind: 'warden', ...stand(3, 5), dir: 1 },
      { kind: 'power_switch', ...stand(1, 5), dir: 1, linkId: 'S11' },
      { kind: 'reactor_core', ...stand(6, 8), dir: -1 },
    ],
    contraptions: [
      { kind: 'klona_vat', ...stand(3, 2) },
      { kind: 'laser_gate', ...stand(5, 8), height: TILE_SIZE, linkId: 'S11' },
    ],
  },

  {
    id: 12,
    tier: 3,
    stageInTier: 2,
    tierName: 'Iron Citadel',
    name: 'Fun, Fun, Tellyporta',
    subtitle: 'Sealed Steel decks + Siege Walker flank + Switch',
    theme: 'citadel',
    width: TOWER_WIDTH,
    height: TOWER_HEIGHT,
    dropPods: [{ ...stand(1, 2), dir: 1 }],
    totalOrcs: 14,
    breachQuota: 12, // 86%
    parBreach: 13,
    parTimeSec: 65,
    timeLimitSec: 150,
    spawnInterval: 1.3,
    toys: { rokkit: 0, nob: 0, junk: 2, burna: 2, drill: 0, squig: 1 },
    wargodTip:
      'SEALED STEEL FLOORS!! BURNA TO TELLYPORTA A, SQUIG DA WALKER, RAMP TO PORTAL B & BRIDGE TO DA CORE!!',
    terrain: grid([
      '########',
      '#......#',
      '#..S...#',
      '########',
      '#......#',
      '#....###',
      '#......#',
      '########',
      '#......#',
      '#......#',
      '#..S...#',
      '####LL##',
    ]),
    enemies: [
      { kind: 'siege_walker', ...stand(4, 6), dir: 1, sightRange: 100 },
      { kind: 'power_switch', ...stand(5, 4), dir: -1, linkId: 'S12' },
      { kind: 'reactor_core', ...stand(1, 10), dir: 1 },
    ],
    contraptions: [
      { kind: 'tellyporta', ...stand(6, 2), linkId: 'A' },
      { kind: 'tellyporta', ...stand(1, 6), linkId: 'A', dir: 1 },
      { kind: 'tellyporta', ...stand(6, 4), linkId: 'B' },
      { kind: 'tellyporta', ...stand(6, 10), linkId: 'B', dir: -1 },
      { kind: 'laser_gate', ...stand(2, 10), height: TILE_SIZE, linkId: 'S12' },
    ],
  },

  {
    id: 13,
    tier: 3,
    stageInTier: 3,
    tierName: 'Iron Citadel',
    name: 'Sloop John Boom',
    subtitle: 'Twin Drop-Pods converging over central lava & shaft',
    theme: 'citadel',
    width: TOWER_WIDTH,
    height: TOWER_HEIGHT,
    dropPods: [
      { ...stand(1, 2), dir: 1 },
      { ...stand(6, 2), dir: -1 },
    ],
    totalOrcs: 16,
    breachQuota: 14, // 88%
    parBreach: 16,
    parTimeSec: 65,
    timeLimitSec: 150,
    spawnInterval: 1.3,
    toys: { rokkit: 0, nob: 1, junk: 1, burna: 1, drill: 3, squig: 0 },
    wargodTip:
      'TWIN DROP-PODS!! CONTAIN POD B WITH A NOB, BRIDGE CENTRAL LAVA, MERGE & FREE DA NOB!!',
    terrain: grid([
      '########',
      '#......#',
      '#......#',
      '#SSLLSS#',
      '#..##..#',
      '#......#',
      '###SS###',
      '#......#',
      '#..S...#',
      '#####..#',
      '#......#',
      '########',
    ]),
    enemies: [
      { kind: 'warden', ...stand(3, 5), dir: 1 },
      { kind: 'reactor_core', ...stand(1, 10), dir: 1 },
    ],
    contraptions: [{ kind: 'loot_crate', ...stand(6, 10), rewardToy: 'junk', rewardCount: 1 }],
  },

  {
    id: 14,
    tier: 3,
    stageInTier: 4,
    tierName: 'Iron Citadel',
    name: 'God Only Blows',
    subtitle: 'Zero Burna, Zero Drill! (Mayhem 26 precision)',
    theme: 'citadel',
    width: TOWER_WIDTH,
    height: TOWER_HEIGHT,
    dropPods: [{ ...stand(1, 2), dir: 1 }],
    totalOrcs: 14,
    breachQuota: 12, // 86%
    parBreach: 12,
    parTimeSec: 65,
    timeLimitSec: 150,
    spawnInterval: 1.35,
    toys: { rokkit: 1, nob: 0, junk: 2, burna: 0, drill: 0, squig: 2 },
    wargodTip:
      'ZERO BURNA, ZERO DRILL!! ROKKIT CLIMBS TO FLIP DA SWITCH, 2 SQUIGS CRACK ARMOR & 2 JUNKS BRIDGE & RAMP TO DA CORE!!',
    terrain: grid([
      '########',
      '#......#',
      '#...#..#',
      '##RR####',
      '#......#',
      '#......#',
      '#####R##',
      '#......#',
      '##.....#',
      '###LL###',
      '########',
      '########',
    ]),
    enemies: [
      { kind: 'power_switch', ...stand(6, 2), dir: -1, linkId: 'S14' },
      { kind: 'bunker', ...stand(5, 5), dir: 1, sightRange: 58 },
      { kind: 'reactor_core', ...stand(1, 7), dir: 1 },
    ],
    contraptions: [{ kind: 'laser_gate', ...stand(2, 8), height: TILE_SIZE, linkId: 'S14' }],
  },

  {
    id: 15,
    tier: 3,
    stageInTier: 5,
    tierName: 'Iron Citadel',
    name: 'Barbara-Blam Spire',
    subtitle: '4-Chamber Citadel Gauntlet (Klona + Portal + Walker)',
    theme: 'citadel',
    width: TOWER_WIDTH,
    height: TOWER_HEIGHT,
    dropPods: [{ ...stand(1, 1), dir: 1 }],
    totalOrcs: 16,
    breachQuota: 14, // 88%
    parBreach: 15,
    parTimeSec: 80,
    timeLimitSec: 165,
    spawnInterval: 1.3,
    toys: { rokkit: 0, nob: 0, junk: 1, burna: 2, drill: 1, squig: 1 },
    wargodTip:
      'CITADEL GAUNTLET!! BURNA, KLONE, FLANK DA WALKER, HIT DA SWITCH, BRIDGE LAVA & DRILL TO DA CORE!!',
    terrain: grid([
      '########',
      '#....S.#',
      '######.#',
      '#......#',
      '#......#',
      '#.######',
      '#......#',
      '#..S...#',
      '####SS##',
      '#......#',
      '#......#',
      '##LL####',
    ]),
    enemies: [
      { kind: 'siege_walker', ...stand(3, 4), dir: -1, sightRange: 100 },
      { kind: 'power_switch', ...stand(2, 4), dir: 1, linkId: 'S15' },
      { kind: 'trooper', ...stand(5, 7), dir: -1, sightRange: 84 },
      { kind: 'reactor_core', ...stand(1, 10), dir: 1 },
    ],
    contraptions: [
      { kind: 'klona_vat', ...stand(3, 1) },
      { kind: 'laser_gate', ...stand(3, 10), height: TILE_SIZE, linkId: 'S15' },
      { kind: 'loot_crate', ...stand(6, 4), rewardToy: 'squig', rewardCount: 1 },
      { kind: 'loot_crate', ...stand(6, 10), rewardToy: 'burna', rewardCount: 1 },
    ],
  },

  // =========================================================================
  // TIER 4 — VOID-MAW REEF (S16–S20): MAYHEM REMIXES & 100% SURVIVOR BOSS
  // Bounds: 2-6 pruned types, slack 0..+1, min 6-10 actions, quota 90-100% (>=3 at 100%!)
  // =========================================================================
  {
    id: 16,
    tier: 4,
    stageInTier: 1,
    tierName: 'Void-Maw Reef',
    name: "Wouldn't It Be Mayhem?",
    subtitle: 'Reused S2 Silo — Zero Burna, Zero Nob, 92% Quota!',
    theme: 'void_maw',
    width: TOWER_WIDTH,
    height: TOWER_HEIGHT,
    dropPods: [{ ...stand(1, 5), dir: 1 }],
    totalOrcs: 12,
    breachQuota: 11, // 92%
    parBreach: 11,
    parTimeSec: 65,
    timeLimitSec: 150,
    spawnInterval: 1.35,
    toys: { rokkit: 1, nob: 0, junk: 3, burna: 0, drill: 1, squig: 1 },
    remixOf: 2,
    wargodTip:
      'MAYHEM S2 REMIX!! ZERO BURNA, ZERO NOB! DRILL CELLAR, BRIDGE ACID TO SWITCH, CLIMB BACK UP & BLAST DA REINFORCED BULKHEAD!!',
    terrain: grid([
      '########',
      '#......#',
      '#.#....#',
      '#.#.##.#',
      '########',
      '#....R.#',
      '#SSLL###',
      '#S..#..#',
      '#S..#..#',
      '#S.....#',
      '#S.....#',
      '####L###',
    ]),
    enemies: [
      { kind: 'power_switch', ...stand(6, 10), dir: -1, linkId: 'S16' },
      { kind: 'reactor_core', ...stand(6, 5), dir: -1 },
    ],
    contraptions: [{ kind: 'laser_gate', ...stand(4, 5), height: TILE_SIZE, linkId: 'S16' }],
  },

  {
    id: 17,
    tier: 4,
    stageInTier: 2,
    tierName: 'Void-Maw Reef',
    name: 'Help Me, Acid',
    subtitle: '100% Glory! Drop stalactites onto Armored Bunkers!',
    theme: 'void_maw',
    width: TOWER_WIDTH,
    height: TOWER_HEIGHT,
    dropPods: [{ ...stand(2, 1), dir: 1 }],
    totalOrcs: 12,
    breachQuota: 12, // 100%!
    parBreach: 12,
    parTimeSec: 75,
    timeLimitSec: 160,
    spawnInterval: 1.3,
    toys: { rokkit: 2, nob: 1, junk: 1, burna: 0, drill: 4, squig: 0 },
    wargodTip:
      '100% GLORY (12/12)!! HOLD WITH NOB, SEND 2 ROKKITS TO DROP BOTH STALACTITES ON DA BUNKERS, BRIDGE ACID & FREE DA NOB!!',
    terrain: grid([
      '########',
      '#......#',
      '#SSSSS##',
      '#...#..#',
      '#...#..#',
      '#.###.##',
      '#......#',
      '#......#',
      '##LL####',
      '########',
      '#......#',
      '########',
    ]),
    enemies: [
      { kind: 'bunker', ...stand(1, 7), dir: 1, sightRange: 84 },
      { kind: 'bunker', ...stand(5, 7), dir: -1, sightRange: 84 },
      { kind: 'reactor_core', ...stand(6, 7), dir: -1 },
    ],
    contraptions: [
      { kind: 'stalactite', ...hang(1, 2), width: 24, height: 28 },
      { kind: 'stalactite', ...hang(5, 2), width: 24, height: 28 },
      { kind: 'loot_crate', ...stand(6, 1), rewardToy: 'junk', rewardCount: 1 },
    ],
  },

  {
    id: 18,
    tier: 4,
    stageInTier: 3,
    tierName: 'Void-Maw Reef',
    name: 'No Added Colours or Boyz',
    subtitle: 'Reused S3 Silo — 100% Glory! Must Free Your Nob!',
    theme: 'void_maw',
    width: TOWER_WIDTH,
    height: TOWER_HEIGHT,
    dropPods: [{ ...stand(4, 2), dir: 1 }],
    totalOrcs: 12,
    breachQuota: 12, // 100%!
    parBreach: 12,
    parTimeSec: 70,
    timeLimitSec: 155,
    spawnInterval: 1.25,
    toys: { rokkit: 0, nob: 1, junk: 2, burna: 0, drill: 3, squig: 0 },
    remixOf: 3,
    wargodTip:
      '100% GLORY (12/12)!! NOB ON SOFT ROCK, BRIDGE ACID, RAMP TO DA CORE, THEN DRILL ON DA NOB TO FREE HIM!!',
    terrain: grid([
      '########',
      '#......#',
      '#......#',
      '#SS##SL#',
      '#.....##',
      '#......#',
      '##SS####',
      '#......#',
      '#.....##',
      '###LL###',
      '########',
      '########',
    ]),
    enemies: [
      { kind: 'power_switch', ...stand(1, 5), dir: 1, linkId: 'S18' },
      { kind: 'reactor_core', ...stand(6, 7), dir: -1 },
    ],
    contraptions: [{ kind: 'laser_gate', ...stand(5, 8), height: TILE_SIZE, linkId: 'S18' }],
  },

  {
    id: 19,
    tier: 4,
    stageInTier: 4,
    tierName: 'Void-Maw Reef',
    name: "California Krumpin'",
    subtitle: 'Twin Pods, Klona-Vat, Portal, Stalactite & Walker',
    theme: 'void_maw',
    width: TOWER_WIDTH,
    height: TOWER_HEIGHT,
    dropPods: [
      { ...stand(1, 1), dir: 1 },
      { ...stand(6, 1), dir: -1 },
    ],
    totalOrcs: 14,
    breachQuota: 13, // 93%
    parBreach: 14,
    parTimeSec: 80,
    timeLimitSec: 170,
    spawnInterval: 1.35,
    toys: { rokkit: 0, nob: 1, junk: 1, burna: 1, drill: 2, squig: 1 },
    wargodTip:
      'TWIN POD MAYHEM!! DROP STALACTITE ON DA WALKER, ROAST DA WARDEN, BRIDGE ACID & SQUIG DA FINAL VAULT!!',
    terrain: grid([
      '########',
      '#......#',
      '#SSS#SS#',
      '#......#',
      '#......#',
      '######.#',
      '#......#',
      '#......#',
      '#.######',
      '#......#',
      '#....R.#',
      '##L#####',
    ]),
    enemies: [
      { kind: 'siege_walker', ...stand(3, 4), dir: -1, sightRange: 100 },
      { kind: 'warden', ...stand(3, 7), dir: 1 },
      { kind: 'reactor_core', ...stand(6, 10), dir: -1 },
    ],
    contraptions: [
      { kind: 'stalactite', ...hang(3, 2), width: 24, height: 28 },
      { kind: 'klona_vat', ...stand(2, 1) },
      { kind: 'loot_crate', ...stand(5, 4), rewardToy: 'junk', rewardCount: 1 },
    ],
  },

  {
    id: 20,
    tier: 4,
    stageInTier: 5,
    tierName: 'Void-Maw Reef',
    name: 'Pet Sounds: KRUMP DA VOID-MAW!',
    subtitle: '100% Glory Abyss Boss — Crack carapace & RUSH its gullet!',
    theme: 'void_maw',
    width: TOWER_WIDTH,
    height: TOWER_HEIGHT,
    dropPods: [{ ...stand(1, 1), dir: 1 }],
    totalOrcs: 12,
    breachQuota: 12, // 100%!
    parBreach: 12,
    parTimeSec: 85,
    timeLimitSec: 180,
    spawnInterval: 1.3,
    toys: { rokkit: 2, nob: 1, junk: 2, burna: 1, drill: 4, squig: 0 },
    wargodTip:
      'FINAL BOSS (12/12 GLORY)!! HOLD WITH NOB, SEND 2 ROKKITS TO DROP BOTH STALACTITES ON DA MAW, BRIDGE ACID & FREE DA NOB!!',
    terrain: grid([
      '########',
      '#...S..#',
      '#SS#SSS#',
      '#......#',
      '#...#..#',
      '#S###..#',
      '#......#',
      '#......#',
      '###LL###',
      '########',
      '########',
      '########',
    ]),
    enemies: [{ kind: 'void_maw', ...stand(6, 7), dir: -1, sightRange: 126 }],
    contraptions: [
      { kind: 'stalactite', ...hang(5, 2), width: 24, height: 28 },
      { kind: 'stalactite', ...hang(6, 2), width: 24, height: 28 },
      { kind: 'loot_crate', ...stand(2, 4), rewardToy: 'junk', rewardCount: 1 },
    ],
  },
];

export function getStageById(id: number): StageSpec {
  const found = STAGES.find((s) => s.id === id);
  if (found) return found;
  const first = STAGES[0];
  if (!first) throw new Error('STAGES array is empty');
  return first;
}
