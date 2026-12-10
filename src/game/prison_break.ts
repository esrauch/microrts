/**
 * Authentic 96 x 64 SC2 "Breakout" (New Folsom Prison) S-curve island complex,
 * modeled directly on `inspiration/wings-of-liberty/15-breakout-map.jpg`:
 *
 * - SE Volcanic Plateau (x=74..93, y=45..61): Raynor's Staging Base + Tosh spawn.
 * - Bridge 1 & Approach (x=64..76, y=31..47): Opening Marines -> First Turret
 *   (harmless once Marines die!) -> Approach Siege Tank + Turret (unlocks Psi Shield).
 * - NE Steel Platform (x=55..84, y=8..31): Dominion Base 1 with a real NW flank
 *   alley (outside Turret detection!) separated by a spine wall -> unlocks Consumption
 *   & Marauders + Medics.
 * - Mid-Road Spine (x=44..57, y=22..35): Dominion Ghost EMP ambush (hugging the south
 *   wall bypasses the EMP!).
 * - Top-Center Octagonal Island (x=33..51, y=4..17): Cell Block A — front guards sit
 *   outside the rear Turret's 8.4 detection radius -> Diamondbacks per wave!
 * - South-Center Island (x=33..55, y=35..57): Dominion Base 2 with its iconic central
 *   lava cutout dividing Raynor's east main road from Tosh's west Raven-ambush alley
 *   -> unlocks 4x Tactical Nukes!
 * - SW Octagonal Island (x=5..25, y=41..59): Cell Block B — wide 20-tile platform
 *   where the patrolling Raven creates genuine timing windows to pick off the Enemy
 *   Medic, Thor, and Tanks -> Siege Tanks per wave!
 * - NW Fortress Bridge & Main Prison Compound (x=4..35, y=4..35): Bridgehead Bunkers
 *   & Turrets -> Twin Thors courtyard -> SW & NE Side-Galley Starports -> Battlecruiser
 *   & Main Prison Base HQ!
 */
import type { GameMap, Terrain } from './map';
import type { MissionUnitKind, OutpostState, PrisonCellState, Vec2 } from './mission_types';

export const PRISON_MAP_W = 96;
export const PRISON_MAP_H = 64;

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
  /** Reaching within radius of this point unlocks Psi Shield (First Tank & Turret). */
  readonly psiShieldTrigger: { readonly x: number; readonly y: number; readonly radius: number };
  /** Reaching within radius of this point (or capturing Base 1) unlocks Consumption. */
  readonly consumptionTrigger: { readonly x: number; readonly y: number; readonly radius: number };
  /** Bounding box of the Main Prison Fortress (used by Starports to cap Fortress Ravens). */
  readonly fortressRect: {
    readonly x0: number;
    readonly y0: number;
    readonly x1: number;
    readonly y1: number;
  };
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

/** Paint a diagonal bridge band of given half-width between (ax, ay) and (bx, by). */
function paintBridge(
  tiles: Terrain[],
  w: number,
  h: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  halfWidth: number,
): void {
  const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 2));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = ax + (bx - ax) * t;
    const cy = ay + (by - ay) * t;
    paintRect(tiles, w, h, cx - halfWidth, cy - halfWidth, cx + halfWidth, cy + halfWidth, 'grass');
  }
}

export function buildPrisonBreakLayout(): PrisonBreakLayout {
  const w = PRISON_MAP_W;
  const h = PRISON_MAP_H;
  // Volcanic lava ocean (`water`) everywhere, then carve the connected prison islands & bridges!
  const tiles = new Array<Terrain>(w * h).fill('water');

  // --- 1. SE Volcanic Plateau: Raynor's Staging Base (x=74..93, y=45..61) ---
  paintRect(tiles, w, h, 74, 45, 93, 61, 'grass');
  // Decorative cliff rocks framing Raynor's ridge
  paintRect(tiles, w, h, 89, 45, 93, 47, 'rock');
  paintRect(tiles, w, h, 74, 58, 77, 61, 'rock');

  // --- 2. Bridge 1 & Approach Platform (SE -> NE, x=64..76, y=30..47) ---
  paintBridge(tiles, w, h, 76, 46, 70, 41, 2.6);
  paintRect(tiles, w, h, 64, 30, 76, 44, 'grass');
  paintRect(tiles, w, h, 64, 35, 65, 37, 'rock'); // choke pillars
  paintRect(tiles, w, h, 75, 35, 76, 37, 'rock');

  // --- 3. NE Steel Platform: Dominion Base 1 + NW Flank Alley (x=55..84, y=8..31) ---
  paintRect(tiles, w, h, 63, 8, 84, 31, 'grass'); // Main Base 1 deck
  paintRect(tiles, w, h, 55, 8, 60, 31, 'grass'); // NW Flank Alley & Exit Road
  paintRect(tiles, w, h, 60, 9, 64, 12, 'grass'); // North wraparound exit behind Base 1
  paintRect(tiles, w, h, 60, 27, 64, 30, 'grass'); // South flank entry into NW alley
  paintRect(tiles, w, h, 61, 13, 62, 26, 'rock'); // Steel spine wall dividing alley & Base 1!

  // --- 4. Mid-Road Spine & Center Junction (Ghost EMP road + south wall-hug bypass!) ---
  paintRect(tiles, w, h, 44, 22, 56, 34, 'grass');
  // Rock divider along the northern middle edge so hugging south (y=32..33) clearly routes around EMP!
  paintRect(tiles, w, h, 49, 28, 53, 29, 'rock');

  // --- 5. Top-Center Octagonal Island: Cell Block A (x=33..51, y=4..17) ---
  paintRect(tiles, w, h, 34, 4, 50, 17, 'grass');
  paintRect(tiles, w, h, 33, 6, 51, 15, 'grass');
  // Narrow bridge connecting Center Junction to Cell Block A
  paintRect(tiles, w, h, 45, 17, 48, 22, 'grass');

  // --- 6. South-Center Island: Dominion Base 2 w/ Iconic Central Lava Cutout! ---
  paintRect(tiles, w, h, 33, 35, 55, 57, 'grass');
  // Bridge from Center Junction down into Base 2
  paintRect(tiles, w, h, 45, 33, 50, 36, 'grass');
  // Iconic central lava cutout + rock spine dividing East main road from West flank alley!
  paintRect(tiles, w, h, 41, 42, 44, 46, 'water');
  paintRect(tiles, w, h, 40, 41, 44, 41, 'rock');
  paintRect(tiles, w, h, 40, 42, 40, 46, 'rock');

  // --- 7. Bottom-Left Octagonal Island: Cell Block B (x=5..25, y=41..59) ---
  paintRect(tiles, w, h, 7, 41, 23, 59, 'grass');
  paintRect(tiles, w, h, 5, 44, 25, 56, 'grass');
  // Narrow SW bridge connecting Base 2 to Cell Block B
  paintRect(tiles, w, h, 25, 48, 33, 51, 'grass');

  // --- 8. Grand Fortress Bridge (Base 2 NW corner -> Main Prison Compound) ---
  paintBridge(tiles, w, h, 35, 36, 26, 26, 3.0);

  // --- 9. NW Main Prison Facilities (x=4..29, y=4..26) + Twin Side-Galley Starports ---
  paintRect(tiles, w, h, 11, 5, 28, 26, 'grass'); // Lower courtyard & upper plaza
  paintRect(tiles, w, h, 5, 4, 21, 14, 'grass'); // Inner Prison Plaza (top-left HQ)
  // SW Side-Galley Starport bay (x=4..10, y=13..24)
  paintRect(tiles, w, h, 4, 13, 10, 24, 'grass');
  paintRect(tiles, w, h, 10, 16, 11, 21, 'rock'); // Wall separating SW galley from courtyard
  // NE Side-Galley Starport bay (x=21..29, y=4..11)
  paintRect(tiles, w, h, 21, 4, 29, 11, 'grass');
  paintRect(tiles, w, h, 20, 7, 21, 10, 'rock'); // Wall separating NE galley from plaza
  // Courtyard cover pillars framing the Twin Thors
  paintRect(tiles, w, h, 14, 22, 15, 23, 'rock');
  paintRect(tiles, w, h, 23, 21, 24, 22, 'rock');

  const map: GameMap = { width: w, height: h, tiles };

  // Raynor's autonomous lane following the authentic S-curve around the prison complex!
  const laneWaypoints: Vec2[] = [
    { x: 81, y: 52 }, // 0: Raynor's Staging Base (SE)
    { x: 70, y: 38 }, // 1: Bridge 1 / First Turret & Tank
    { x: 72, y: 19 }, // 2: Dominion Base 1 (NE Platform)
    { x: 58, y: 11 }, // 3: NW wraparound exit of Base 1
    { x: 50, y: 26 }, // 4: Mid-Road / Ghost EMP Junction
    { x: 48, y: 47 }, // 5: Dominion Base 2 (South-Center)
    { x: 37, y: 38 }, // 6: Base 2 NW exit to Fortress Bridge
    { x: 29, y: 29 }, // 7: Grand Fortress Bridgehead
    { x: 19, y: 19 }, // 8: Twin Thors Courtyard
    { x: 12, y: 9 }, // 9: Main Prison Base HQ (NW)
  ];

  const outposts: OutpostState[] = [
    {
      id: 'base_1',
      name: 'Dominion Base 1',
      x: 73,
      y: 18,
      radius: 7.5,
      captured: false,
      spawnLaneIndex: 2,
      rewardLabel: '+2 Marauders & +1 Medic per wave + Consumption unlocked!',
      unlocksNukes: false,
    },
    {
      id: 'base_2',
      name: 'Dominion Base 2',
      x: 47,
      y: 47,
      radius: 7.5,
      captured: false,
      spawnLaneIndex: 5,
      rewardLabel: '4 Tactical Nukes unlocked!',
      unlocksNukes: true,
    },
  ];

  const cells: PrisonCellState[] = [
    {
      id: 'cell_a',
      name: 'Cell Block A',
      x: 41.0,
      y: 9.5,
      rewardUnit: 'diamondback',
      rewardLabel: '+1 Diamondback every wave!',
      freed: false,
    },
    {
      id: 'cell_b',
      name: 'Cell Block B',
      x: 14.0,
      y: 50.0,
      rewardUnit: 'siege_tank',
      rewardLabel: '+1 Siege Tank every wave!',
      freed: false,
    },
  ];

  const units: InitialUnitSpec[] = [
    // --- Beat 0: Raynor's Staging Base (SE Plateau) ---
    { side: 'player', kind: 'ally_hq', x: 86, y: 54 },
    { side: 'player', kind: 'bunker', x: 79, y: 49 },
    { side: 'player', kind: 'bunker', x: 83, y: 56 },

    // Opening unguarded Dominion Marines across Bridge 1 (teaches Perma-Cloak + Mind Blast)
    { side: 'enemy', kind: 'marine', x: 70.5, y: 42.5 },
    { side: 'enemy', kind: 'marine', x: 72.5, y: 41.5 },
    { side: 'enemy', kind: 'marine', x: 71.5, y: 43.8 },

    // --- Beat 1: First Turret + First Tank/Turret pair (unlocks Psi Shield!) ---
    // Kill the 2 Marines and you can literally walk right past the harmless Missile Turret!
    { side: 'enemy', kind: 'marine', x: 68.0, y: 39.2 },
    { side: 'enemy', kind: 'marine', x: 71.2, y: 39.2 },
    { side: 'enemy', kind: 'turret', x: 69.5, y: 37.2 },
    // Approach Siege Tank + Turret choke (dive inside Tank's 2.4 deadzone with Psi Shield!)
    { side: 'enemy', kind: 'siege_tank', x: 68.5, y: 32.0 },
    { side: 'enemy', kind: 'turret', x: 72.8, y: 32.0 },

    // --- Beat 2: Dominion Base 1 (NE Platform + NW Flank Alley!) ---
    // Left Tank (64.5, 20.5) & Left Bunker (65.0, 24.5) are reachable from NW alley (x=59.5)
    // while staying > 10 tiles outside the Base 1 Turret at (69.8, 22.0)!
    { side: 'enemy', kind: 'bunker', x: 65.0, y: 24.5, outpostId: 'base_1' },
    { side: 'enemy', kind: 'bunker', x: 75.5, y: 24.5, outpostId: 'base_1' },
    { side: 'enemy', kind: 'turret', x: 69.8, y: 22.0, outpostId: 'base_1' },
    { side: 'enemy', kind: 'turret', x: 78.5, y: 14.5, outpostId: 'base_1' },
    { side: 'enemy', kind: 'siege_tank', x: 64.5, y: 20.5, outpostId: 'base_1' },
    { side: 'enemy', kind: 'siege_tank', x: 76.5, y: 19.5, outpostId: 'base_1' },
    { side: 'enemy', kind: 'hellion', x: 72.5, y: 17.0, outpostId: 'base_1' },
    { side: 'enemy', kind: 'marine', x: 71.0, y: 23.0, outpostId: 'base_1' },
    { side: 'enemy', kind: 'scv', x: 68.5, y: 23.0, outpostId: 'base_1' },
    { side: 'enemy', kind: 'scv', x: 74.0, y: 22.5, outpostId: 'base_1' },
    { side: 'enemy', kind: 'factory', x: 75.0, y: 12.5, outpostId: 'base_1' },

    // --- Beat 3: Mid-Road Ghost EMP Ambush (south wall-hug avoids EMP!) ---
    { side: 'enemy', kind: 'ghost', x: 51.5, y: 24.0 },
    { side: 'enemy', kind: 'siege_tank', x: 46.5, y: 28.5 },
    { side: 'enemy', kind: 'turret', x: 45.0, y: 25.0 },

    // --- Sidequest A: Cell Block A (Top-Center Octagonal Island -> Diamondbacks!) ---
    // Rear Turret at (36.5, 7.5) leaves all 3 front guards (> 9.1 tiles away) safely snipeable while cloaked!
    { side: 'enemy', kind: 'marine', x: 45.5, y: 14.5, cellId: 'cell_a' },
    { side: 'enemy', kind: 'marine', x: 47.0, y: 12.5, cellId: 'cell_a' },
    { side: 'enemy', kind: 'marauder', x: 44.5, y: 12.0, cellId: 'cell_a' },
    { side: 'enemy', kind: 'turret', x: 36.5, y: 7.5, cellId: 'cell_a' },

    // --- Beat 4: Dominion Base 2 (South-Center Island w/ Lava Cutout + West Raven Alley!) ---
    { side: 'enemy', kind: 'bunker', x: 46.0, y: 39.5, outpostId: 'base_2' },
    { side: 'enemy', kind: 'bunker', x: 52.0, y: 40.5, outpostId: 'base_2' },
    { side: 'enemy', kind: 'turret', x: 51.0, y: 44.5, outpostId: 'base_2' },
    { side: 'enemy', kind: 'turret', x: 46.5, y: 52.0, outpostId: 'base_2' },
    { side: 'enemy', kind: 'siege_tank', x: 49.5, y: 47.0, outpostId: 'base_2' },
    { side: 'enemy', kind: 'siege_tank', x: 43.0, y: 50.5, outpostId: 'base_2' },
    { side: 'enemy', kind: 'hellion', x: 48.5, y: 49.5, outpostId: 'base_2' },
    { side: 'enemy', kind: 'scv', x: 48.0, y: 42.0, outpostId: 'base_2' },
    { side: 'enemy', kind: 'scv', x: 50.5, y: 43.0, outpostId: 'base_2' },
    { side: 'enemy', kind: 'factory', x: 49.5, y: 54.0, outpostId: 'base_2' },
    {
      side: 'enemy',
      kind: 'raven',
      x: 37.5,
      y: 41.0,
      outpostId: 'base_2',
      patrol: [
        { x: 36.5, y: 41.0 },
        { x: 51.0, y: 41.0 },
      ],
    },

    // --- Sidequest B: Cell Block B (Bottom-Left Octagonal Island -> Siege Tanks!) ---
    // Wide 20-tile platform: when the Raven sweeps far-west (x=7.5), Tosh at the east bridge
    // (x=23) is 15.5 tiles away (> 8.4 detectRadius) and can hit the Medic, Marines & Thor undetected!
    { side: 'enemy', kind: 'marine', x: 19.5, y: 49.0, cellId: 'cell_b' },
    { side: 'enemy', kind: 'marine', x: 20.5, y: 51.5, cellId: 'cell_b' },
    { side: 'enemy', kind: 'medic', x: 18.5, y: 50.5, cellId: 'cell_b' },
    { side: 'enemy', kind: 'thor', x: 17.5, y: 48.0, cellId: 'cell_b' },
    { side: 'enemy', kind: 'siege_tank', x: 18.0, y: 53.5, cellId: 'cell_b' },
    { side: 'enemy', kind: 'siege_tank', x: 10.0, y: 50.0, cellId: 'cell_b' },
    {
      side: 'enemy',
      kind: 'raven',
      x: 7.5,
      y: 50.0,
      cellId: 'cell_b',
      patrol: [
        { x: 7.5, y: 50.0 },
        { x: 22.0, y: 50.0 },
      ],
    },

    // --- Beat 6: Grand Fortress Bridge & Main Prison Compound (NW) ---
    // Bridgehead choke (Nuke #1 or rescued Siege Tanks!)
    { side: 'enemy', kind: 'turret', x: 28.5, y: 29.5 },
    { side: 'enemy', kind: 'turret', x: 32.5, y: 28.0 },
    { side: 'enemy', kind: 'bunker', x: 27.5, y: 26.5 },
    { side: 'enemy', kind: 'bunker', x: 31.5, y: 25.0 },

    // Lower Courtyard: Twin Thors & cliff Siege Tanks (Nuke #2!)
    { side: 'enemy', kind: 'thor', x: 17.0, y: 20.5 },
    { side: 'enemy', kind: 'thor', x: 21.5, y: 19.0 },
    { side: 'enemy', kind: 'siege_tank', x: 12.5, y: 22.0 },
    { side: 'enemy', kind: 'siege_tank', x: 25.0, y: 17.5 },

    // SW & NE Side-Galley Starports (rebuild Fortress Ravens until Tosh destroys them!)
    { side: 'enemy', kind: 'marine', x: 7.0, y: 21.0 },
    { side: 'enemy', kind: 'marine', x: 7.0, y: 14.5 },
    { side: 'enemy', kind: 'starport', x: 6.5, y: 17.5 },
    { side: 'enemy', kind: 'marine', x: 24.0, y: 10.0 },
    { side: 'enemy', kind: 'marine', x: 22.5, y: 5.5 },
    { side: 'enemy', kind: 'starport', x: 25.5, y: 7.0 },

    // Inner Prison Plaza: Mercenary Battlecruiser, Turrets, patrolling Ravens & Main Prison HQ!
    { side: 'enemy', kind: 'turret', x: 16.5, y: 14.5 },
    { side: 'enemy', kind: 'turret', x: 16.5, y: 7.5 },
    { side: 'enemy', kind: 'battlecruiser', x: 14.5, y: 11.5 },
    { side: 'enemy', kind: 'marine', x: 13.0, y: 10.0 },
    { side: 'enemy', kind: 'marine', x: 11.5, y: 12.0 },
    { side: 'enemy', kind: 'prison_hq', x: 11.0, y: 8.5 },
    {
      side: 'enemy',
      kind: 'raven',
      x: 12.0,
      y: 18.5,
      patrol: [
        { x: 12.0, y: 18.5 },
        { x: 25.0, y: 18.5 },
      ],
    },
    {
      side: 'enemy',
      kind: 'raven',
      x: 19.5,
      y: 11.5,
      patrol: [
        { x: 7.5, y: 11.5 },
        { x: 20.0, y: 11.5 },
      ],
    },
  ];

  return {
    map,
    heroSpawn: { x: 77, y: 48 },
    laneWaypoints,
    outposts,
    cells,
    units,
    psiShieldTrigger: { x: 69.5, y: 35.0, radius: 6.0 },
    consumptionTrigger: { x: 51.5, y: 26.5, radius: 9.0 },
    fortressRect: { x0: 4, y0: 4, x1: 30, y1: 26 },
  };
}
