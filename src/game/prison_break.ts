/**
 * Authentic 7-beat SC2 "Breakout" (New Folsom Prison) map layout.
 *
 * Volcanic prison bridge complex (40 x 104 tiles) surrounded by lava chasms
 * (`water` tiles styled as magma):
 * - Beat 0 (y=90..100): Raynor's Base + opening unguarded Marines (Mind Blast).
 * - Beat 1 (y=69..79): First Turret + Tank/Turret pair (unlocks Psi Shield).
 * - Beat 2 (y=56..66): Dominion Base 1 with west flank alley, 2 Turrets,
 *   2 Bunkers, 2 Siege Tanks & Hellion Factory (captures Base 1 -> Marauders + Medics).
 * - Beat 3 (y=45..54): Dominion Ghost EMP ambush (unlocks Consumption) +
 *   east back-alley + Cell Block A (west platform -> Diamondbacks per wave!).
 * - Beat 4 (y=33..43): Dominion Base 2 with west alley, patrolling Raven,
 *   2 Turrets, 2 Siege Tanks & Factory (captures Base 2 -> 4 Tactical Nukes!).
 * - Beat 5 (y=25..34): Cell Block B (west platform: Medic + Thor + 2 Tanks +
 *   sweeping Raven patrol -> Siege Tanks per wave!).
 * - Beat 6 (y=6..25): Main Prison Facilities: fortified bridge entrance,
 *   twin Thors, twin side-galley Starports (rebuilding Ravens until killed!),
 *   Battlecruiser, and Main Prison Base HQ!
 */
import type { GameMap, Terrain } from './map';
import type { MissionUnitKind, OutpostState, PrisonCellState, Vec2 } from './mission_types';

export const PRISON_MAP_W = 40;
export const PRISON_MAP_H = 104;

export interface InitialUnitSpec {
  readonly side: 'player' | 'enemy';
  readonly kind: MissionUnitKind;
  readonly x: number;
  readonly y: number;
  readonly outpostId?: string;
  readonly cellId?: string;
  readonly patrol?: readonly Vec2[];
}

export interface PrisonBreakLayout {
  readonly map: GameMap;
  readonly heroSpawn: Vec2;
  readonly laneWaypoints: readonly Vec2[];
  readonly outposts: readonly OutpostState[];
  readonly cells: readonly PrisonCellState[];
  readonly units: readonly InitialUnitSpec[];
}

function paintRect(
  tiles: Terrain[],
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  t: Terrain,
): void {
  const minX = Math.max(0, Math.floor(x0));
  const maxX = Math.min(w - 1, Math.floor(x1));
  const minY = Math.max(0, Math.floor(y0));
  const maxY = Math.min(h - 1, Math.floor(y1));
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      tiles[y * w + x] = t;
    }
  }
}

export function buildPrisonBreakLayout(): PrisonBreakLayout {
  const w = PRISON_MAP_W;
  const h = PRISON_MAP_H;
  // Start with volcanic lava chasm (`water`) everywhere, then carve connected prison bridge platforms!
  const tiles = new Array<Terrain>(w * h).fill('water');

  // --- Platform 0: Raynor's Staging Base (South, y=88..101) ---
  paintRect(tiles, w, h, 9, 88, 31, 101, 'grass');
  // Approach road bridge (y=68..88)
  paintRect(tiles, w, h, 14, 68, 26, 88, 'grass');
  // Rock outcrops framing the first turret & tank choke
  paintRect(tiles, w, h, 14, 74, 15, 76, 'rock');
  paintRect(tiles, w, h, 25, 73, 26, 76, 'rock');

  // --- Platform 1: Dominion Base 1 (y=55..68) + West Flank Alley (x=8..13) ---
  paintRect(tiles, w, h, 13, 55, 29, 68, 'grass');
  // West flank alley sneaking around the left entrance cliff to hit Tank 1 & Bunker safely!
  paintRect(tiles, w, h, 8, 56, 12, 66, 'grass');
  paintRect(tiles, w, h, 12, 59, 14, 65, 'rock'); // wall dividing alley from front entrance

  // --- Mid-Bridge (y=44..55): Ghost EMP Road + East Back-Alley + Cell Block A (West) ---
  paintRect(tiles, w, h, 15, 44, 26, 55, 'grass');
  // East back-alley behind wall (x=28..33, y=44..54)
  paintRect(tiles, w, h, 28, 44, 33, 54, 'grass');
  paintRect(tiles, w, h, 26, 46, 27, 52, 'rock'); // wall separating road & east back-alley
  paintRect(tiles, w, h, 26, 44, 28, 45, 'grass'); // north exit of east back-alley
  paintRect(tiles, w, h, 26, 53, 28, 54, 'grass'); // south entry of east back-alley

  // Cell Block A platform (West, x=3..12, y=44..53) connected by bridge at y=48..50
  paintRect(tiles, w, h, 3, 44, 12, 53, 'grass');
  paintRect(tiles, w, h, 12, 48, 15, 50, 'grass');

  // --- Platform 2: Dominion Base 2 (y=33..44) + West High-Ground Alley ---
  paintRect(tiles, w, h, 14, 33, 29, 44, 'grass');
  paintRect(tiles, w, h, 9, 34, 13, 43, 'grass'); // west alley overlooking Base 2 & Raven
  paintRect(tiles, w, h, 13, 36, 14, 41, 'rock'); // rock spine dividing west alley from road

  // --- Cell Block B platform (West beside Base 2, x=3..12, y=24..33) connected at y=30..32 ---
  paintRect(tiles, w, h, 3, 24, 12, 33, 'grass');
  paintRect(tiles, w, h, 12, 30, 14, 32, 'grass');

  // --- Fortress Entrance Bridge (y=22..33) ---
  paintRect(tiles, w, h, 15, 22, 26, 33, 'grass');

  // --- Platform 3: Main Prison Facilities (y=5..22) + Twin Side Starport Galleys ---
  paintRect(tiles, w, h, 11, 6, 29, 22, 'grass');
  // West & East side Starport galleys (x=4..10 & x=30..36, y=7..16)
  paintRect(tiles, w, h, 4, 7, 10, 16, 'grass');
  paintRect(tiles, w, h, 30, 7, 36, 16, 'grass');
  // Interior fortress walls creating twin side-galley approaches to the Starports
  paintRect(tiles, w, h, 10, 11, 11, 15, 'rock');
  paintRect(tiles, w, h, 29, 11, 30, 15, 'rock');
  // Cliff pillars framing the Twin Thors plaza
  paintRect(tiles, w, h, 13, 18, 15, 20, 'rock');
  paintRect(tiles, w, h, 25, 18, 27, 20, 'rock');

  const map: GameMap = { width: w, height: h, tiles };

  const laneWaypoints: Vec2[] = [
    { x: 20, y: 92 }, // 0: Raynor's Base
    { x: 20, y: 76 }, // 1: Approach bridge
    { x: 20, y: 61 }, // 2: Dominion Base 1 (Outpost 1)
    { x: 20, y: 49 }, // 3: Mid-bridge (Ghost EMP)
    { x: 20, y: 38 }, // 4: Dominion Base 2 (Outpost 2)
    { x: 20, y: 24 }, // 5: Main Prison entrance
    { x: 20, y: 15 }, // 6: Twin Thors plaza
    { x: 20, y: 9 }, // 7: Main Prison Base HQ
  ];

  const outposts: OutpostState[] = [
    {
      id: 'base_1',
      name: 'Dominion Base 1',
      x: 20,
      y: 61,
      radius: 7.0,
      captured: false,
      spawnLaneIndex: 2,
      rewardLabel: '+2 Marauders & +1 Medic per wave + Consumption unlocked!',
      unlocksNukes: false,
    },
    {
      id: 'base_2',
      name: 'Dominion Base 2',
      x: 20,
      y: 38,
      radius: 7.0,
      captured: false,
      spawnLaneIndex: 4,
      rewardLabel: '4 Tactical Nukes unlocked!',
      unlocksNukes: true,
    },
  ];

  const cells: PrisonCellState[] = [
    {
      id: 'cell_a',
      name: 'Cell Block A',
      x: 7.5,
      y: 48.5,
      rewardUnit: 'diamondback',
      rewardLabel: '+1 Diamondback every wave!',
      freed: false,
    },
    {
      id: 'cell_b',
      name: 'Cell Block B',
      x: 7.5,
      y: 28.5,
      rewardUnit: 'siege_tank',
      rewardLabel: '+1 Siege Tank every wave!',
      freed: false,
    },
  ];

  const units: InitialUnitSpec[] = [
    // --- Beat 0: Raynor's Base (South) ---
    { side: 'player', kind: 'ally_hq', x: 20, y: 96 },
    { side: 'player', kind: 'bunker', x: 15, y: 94 },
    { side: 'player', kind: 'bunker', x: 25, y: 94 },

    // Opening unguarded Dominion Marines (demonstrates Perma-Cloak + Mind Blast)
    { side: 'enemy', kind: 'marine', x: 18.5, y: 83.5 },
    { side: 'enemy', kind: 'marine', x: 20.0, y: 82.8 },
    { side: 'enemy', kind: 'marine', x: 21.5, y: 83.5 },

    // --- Beat 1: First Turret + First Tank/Turret pair (unlocks Psi Shield!) ---
    { side: 'enemy', kind: 'marine', x: 18.5, y: 78.0 },
    { side: 'enemy', kind: 'marine', x: 21.5, y: 78.0 },
    { side: 'enemy', kind: 'turret', x: 20.0, y: 76.5 },
    { side: 'enemy', kind: 'siege_tank', x: 18.0, y: 70.5 },
    { side: 'enemy', kind: 'turret', x: 22.5, y: 70.5 },

    // --- Beat 2: Dominion Base 1 (fortified deadlock requiring Tosh!) ---
    { side: 'enemy', kind: 'bunker', x: 16.5, y: 65.5, outpostId: 'base_1' },
    { side: 'enemy', kind: 'bunker', x: 23.5, y: 65.5, outpostId: 'base_1' },
    { side: 'enemy', kind: 'turret', x: 17.5, y: 62.5, outpostId: 'base_1' },
    { side: 'enemy', kind: 'turret', x: 25.0, y: 60.0, outpostId: 'base_1' },
    // Left Siege Tank can be hit from the west flank alley; right Tank sits outside first turret!
    { side: 'enemy', kind: 'siege_tank', x: 16.0, y: 60.5, outpostId: 'base_1' },
    { side: 'enemy', kind: 'siege_tank', x: 23.0, y: 61.5, outpostId: 'base_1' },
    { side: 'enemy', kind: 'hellion', x: 21.0, y: 58.5, outpostId: 'base_1' },
    { side: 'enemy', kind: 'marine', x: 19.0, y: 63.0, outpostId: 'base_1' },
    { side: 'enemy', kind: 'scv', x: 18.0, y: 64.5, outpostId: 'base_1' },
    { side: 'enemy', kind: 'scv', x: 22.0, y: 64.5, outpostId: 'base_1' },
    { side: 'enemy', kind: 'factory', x: 20.0, y: 57.5, outpostId: 'base_1' },

    // --- Beat 3: Dominion Ghost EMP Ambush + Mid-Bridge + Cell Block A ---
    // Ghost sits center-road: hugs wall to dodge EMP, or Mind Blast first!
    { side: 'enemy', kind: 'ghost', x: 20.0, y: 51.0 },
    { side: 'enemy', kind: 'siege_tank', x: 21.5, y: 47.0 },
    { side: 'enemy', kind: 'turret', x: 18.5, y: 46.5 },

    // Cell Block A (West platform: front guards + rear Turret -> Diamondback per wave!)
    { side: 'enemy', kind: 'marine', x: 10.0, y: 49.0, cellId: 'cell_a' },
    { side: 'enemy', kind: 'marine', x: 9.0, y: 50.5, cellId: 'cell_a' },
    { side: 'enemy', kind: 'marauder', x: 8.5, y: 47.5, cellId: 'cell_a' },
    { side: 'enemy', kind: 'turret', x: 5.5, y: 48.5, cellId: 'cell_a' },

    // --- Beat 4: Dominion Base 2 (West alley + patrolling Raven + 2 Tanks + Factory) ---
    { side: 'enemy', kind: 'bunker', x: 17.0, y: 42.5, outpostId: 'base_2' },
    { side: 'enemy', kind: 'bunker', x: 23.5, y: 42.5, outpostId: 'base_2' },
    { side: 'enemy', kind: 'turret', x: 22.5, y: 40.0, outpostId: 'base_2' },
    { side: 'enemy', kind: 'turret', x: 17.0, y: 36.5, outpostId: 'base_2' },
    { side: 'enemy', kind: 'siege_tank', x: 17.5, y: 39.0, outpostId: 'base_2' },
    { side: 'enemy', kind: 'siege_tank', x: 24.5, y: 37.0, outpostId: 'base_2' },
    { side: 'enemy', kind: 'hellion', x: 20.5, y: 37.5, outpostId: 'base_2' },
    { side: 'enemy', kind: 'scv', x: 18.5, y: 41.5, outpostId: 'base_2' },
    { side: 'enemy', kind: 'scv', x: 22.5, y: 41.5, outpostId: 'base_2' },
    { side: 'enemy', kind: 'factory', x: 20.5, y: 35.0, outpostId: 'base_2' },
    {
      side: 'enemy',
      kind: 'raven',
      x: 15.0,
      y: 39.5,
      outpostId: 'base_2',
      patrol: [
        { x: 14.5, y: 39.5 },
        { x: 26.5, y: 39.5 },
      ],
    },

    // --- Beat 5: Cell Block B (Exact Breakout timing puzzle: Medic + Thor + 2 Tanks + Raven!) ---
    { side: 'enemy', kind: 'marine', x: 9.5, y: 30.5, cellId: 'cell_b' },
    { side: 'enemy', kind: 'marine', x: 10.5, y: 29.0, cellId: 'cell_b' },
    { side: 'enemy', kind: 'medic', x: 8.5, y: 29.5, cellId: 'cell_b' },
    { side: 'enemy', kind: 'thor', x: 8.0, y: 27.5, cellId: 'cell_b' },
    { side: 'enemy', kind: 'siege_tank', x: 5.0, y: 28.5, cellId: 'cell_b' },
    { side: 'enemy', kind: 'siege_tank', x: 9.5, y: 26.0, cellId: 'cell_b' },
    {
      side: 'enemy',
      kind: 'raven',
      x: 4.5,
      y: 28.5,
      cellId: 'cell_b',
      patrol: [
        { x: 4.0, y: 26.0 },
        { x: 11.5, y: 31.5 },
      ],
    },

    // --- Beat 6: Main Prison Facilities (Entrance -> Twin Thors -> Side Starports -> HQ) ---
    // Entrance choke (Nuke #1 or rescued Siege Tanks!)
    { side: 'enemy', kind: 'turret', x: 17.5, y: 24.5 },
    { side: 'enemy', kind: 'turret', x: 23.0, y: 24.5 },
    { side: 'enemy', kind: 'bunker', x: 17.5, y: 22.0 },
    { side: 'enemy', kind: 'bunker', x: 23.0, y: 22.0 },

    // Twin Thors & cliff Siege Tanks (Nuke #2!)
    { side: 'enemy', kind: 'thor', x: 18.2, y: 17.5 },
    { side: 'enemy', kind: 'thor', x: 22.0, y: 17.5 },
    { side: 'enemy', kind: 'siege_tank', x: 13.5, y: 16.0 },
    { side: 'enemy', kind: 'siege_tank', x: 26.5, y: 16.0 },

    // Side-galley Starports (actively rebuild patrolling Ravens until Tosh destroys them!)
    { side: 'enemy', kind: 'marine', x: 7.0, y: 14.5 },
    { side: 'enemy', kind: 'starport', x: 7.0, y: 9.5 },
    { side: 'enemy', kind: 'marine', x: 33.0, y: 14.5 },
    { side: 'enemy', kind: 'starport', x: 33.0, y: 9.5 },

    // Inner plaza: Mercenary Battlecruiser, Turrets, patrolling Ravens & Main Prison HQ!
    { side: 'enemy', kind: 'turret', x: 16.5, y: 13.0 },
    { side: 'enemy', kind: 'turret', x: 23.5, y: 13.0 },
    { side: 'enemy', kind: 'battlecruiser', x: 20.0, y: 12.0 },
    { side: 'enemy', kind: 'marine', x: 18.0, y: 10.5 },
    { side: 'enemy', kind: 'marine', x: 22.0, y: 10.5 },
    { side: 'enemy', kind: 'prison_hq', x: 20.0, y: 8.5 },
    {
      side: 'enemy',
      kind: 'raven',
      x: 13.0,
      y: 15.0,
      patrol: [
        { x: 12.0, y: 15.0 },
        { x: 28.0, y: 15.0 },
      ],
    },
    {
      side: 'enemy',
      kind: 'raven',
      x: 27.0,
      y: 10.5,
      patrol: [
        { x: 28.0, y: 10.5 },
        { x: 12.0, y: 10.5 },
      ],
    },
  ];

  return {
    map,
    heroSpawn: { x: 20, y: 89 },
    laneWaypoints,
    outposts,
    cells,
    units,
  };
}
