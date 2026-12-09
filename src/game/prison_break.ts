/**
 * Handcrafted Mission 2: "Prison Break" (Breakout vertical slice).
 *
 * A 36x96 tile canyon prison complex running South (Allied Staging Base) to
 * North (Dominion Main Prison HQ):
 * - Autonomous Allied Base sends waves north along the main lane.
 * - Outpost 1 (y=60): capturing advances allied wave spawn, upgrades waves with
 *   Breachers + Medics, and saves Checkpoint 1.
 * - Cell Block A (west flank, y=50): freeing permanently adds Assault Walkers
 *   to every future allied wave.
 * - Field Armory Box (east flank, y=51): swap Weapon / Suit / Gadget mid-mission.
 * - Outpost 2 (y=38): guarded by Tanks, Recon Drone, and an east-flank Laser
 *   Tripwire Gate; capturing advances allied wave spawn, saves Checkpoint 2,
 *   and unlocks 3 Tactical Nukes on the Calldown slot!
 * - Cell Block B (east flank, y=28): freeing permanently adds Siege Tanks to
 *   every future allied wave.
 * - Main Prison Fortress (y=12): Sensor Towers, patrolling Recon Drones, Tanks,
 *   War Factories, and the Main Prison HQ!
 */
import type { GameMap, Terrain } from './map';
import type {
  ArmoryBoxState,
  LaserGate,
  MissionUnitKind,
  OutpostState,
  PrisonCellState,
  Vec2,
} from './mission_types';

export const PRISON_MAP_W = 36;
export const PRISON_MAP_H = 96;

export interface InitialUnitSpec {
  readonly side: 'player' | 'enemy';
  readonly kind: MissionUnitKind;
  readonly x: number;
  readonly y: number;
  readonly outpostId?: string;
  readonly cellId?: string;
  readonly patrol?: readonly Vec2[];
}

export interface InitialPickupSpec {
  readonly kind: 'medkit' | 'energy';
  readonly x: number;
  readonly y: number;
  readonly amount: number;
}

export interface PrisonBreakLayout {
  readonly map: GameMap;
  readonly heroSpawn: Vec2;
  readonly laneWaypoints: readonly Vec2[];
  readonly outposts: readonly OutpostState[];
  readonly cells: readonly PrisonCellState[];
  readonly laserGates: readonly LaserGate[];
  readonly armoryBoxes: readonly ArmoryBoxState[];
  readonly units: readonly InitialUnitSpec[];
  readonly pickups: readonly InitialPickupSpec[];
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
  const tiles = new Array<Terrain>(w * h).fill('grass');

  // Outer canyon rim cliffs (rock) framing the prison valley
  paintRect(tiles, w, h, 0, 0, 2, h - 1, 'rock');
  paintRect(tiles, w, h, w - 3, 0, w - 1, h - 1, 'rock');
  paintRect(tiles, w, h, 0, 0, w - 1, 2, 'rock');
  paintRect(tiles, w, h, 0, h - 2, w - 1, h - 1, 'rock');

  // Approach canyon walls (y=68..81) with a western blinkable ambush ledge (x=5..9)
  paintRect(tiles, w, h, 10, 70, 12, 79, 'rock');
  paintRect(tiles, w, h, 24, 71, 32, 78, 'rock');
  paintRect(tiles, w, h, 27, 73, 32, 76, 'water');

  // Outpost 1 canyon framing (y=55..65) with west stealth alley around to Cell Block A
  paintRect(tiles, w, h, 26, 56, 32, 63, 'rock');
  paintRect(tiles, w, h, 9, 57, 11, 63, 'rock');

  // Cell Block A alcove (west flank, y=45..54) separated from road by a blinkable ridge
  paintRect(tiles, w, h, 11, 46, 13, 52, 'rock');

  // Outpost 2 fortifications (y=34..44): west cliff wall + east Laser Gate flank corridor!
  paintRect(tiles, w, h, 3, 35, 9, 43, 'rock');
  paintRect(tiles, w, h, 24, 36, 26, 43, 'rock'); // divides main road from east laser alley

  // Cell Block B alcove (east flank, y=24..33) with a water moat & blink ridge
  paintRect(tiles, w, h, 22, 25, 24, 31, 'rock');
  paintRect(tiles, w, h, 3, 25, 8, 30, 'water');

  // Main Prison Fortress approach choke (y=17..22) with twin blinkable flank ledges
  paintRect(tiles, w, h, 10, 18, 13, 21, 'rock');
  paintRect(tiles, w, h, 22, 18, 25, 21, 'rock');

  const map: GameMap = { width: w, height: h, tiles };

  const laneWaypoints: Vec2[] = [
    { x: 18, y: 86 }, // 0: Allied Staging Base
    { x: 18, y: 74 }, // 1: Approach road
    { x: 18, y: 60 }, // 2: Forward Outpost 1
    { x: 18, y: 49 }, // 3: Mid-canyon junction
    { x: 18, y: 38 }, // 4: Forward Outpost 2
    { x: 18, y: 24 }, // 5: Fortress gate
    { x: 18, y: 11 }, // 6: Main Prison HQ
  ];

  const outposts: OutpostState[] = [
    {
      id: 'outpost_1',
      name: 'Outpost Alpha',
      x: 18,
      y: 60,
      radius: 6.5,
      captured: false,
      spawnLaneIndex: 2,
      waveBonusLabel: '+2 Breachers & +1 Medic per wave',
      unlocksNukes: false,
    },
    {
      id: 'outpost_2',
      name: 'Outpost Bravo',
      x: 18,
      y: 38,
      radius: 6.5,
      captured: false,
      spawnLaneIndex: 4,
      waveBonusLabel: 'Tactical Nukes (x3) unlocked!',
      unlocksNukes: true,
    },
  ];

  const cells: PrisonCellState[] = [
    {
      id: 'cell_a',
      name: 'Cell Block A',
      x: 7,
      y: 49,
      rewardUnit: 'walker',
      rewardLabel: '+1 Assault Walker every wave',
      freed: false,
    },
    {
      id: 'cell_b',
      name: 'Cell Block B',
      x: 29,
      y: 28,
      rewardUnit: 'tank',
      rewardLabel: '+1 Siege Tank every wave',
      freed: false,
    },
  ];

  const laserGates: LaserGate[] = [
    {
      id: 'laser_east',
      x1: 26.5,
      y1: 39.5,
      x2: 32.5,
      y2: 39.5,
      disabledTimer: 0,
      alarmCd: 0,
    },
  ];

  const armoryBoxes: ArmoryBoxState[] = [
    {
      id: 'armory_mid',
      x: 26,
      y: 51,
      radius: 2.8,
    },
  ];

  const units: InitialUnitSpec[] = [
    // --- Allied Staging Base (South) ---
    { side: 'player', kind: 'ally_hq', x: 18, y: 90 },
    { side: 'player', kind: 'barracks', x: 13.5, y: 89.5 },
    { side: 'player', kind: 'barracks', x: 22.5, y: 89.5 },

    // --- Opening Approach Encounter (y=69..75) ---
    { side: 'enemy', kind: 'trooper', x: 16.5, y: 74.5 },
    { side: 'enemy', kind: 'trooper', x: 19.5, y: 74.5 },
    { side: 'enemy', kind: 'sensor_tower', x: 18, y: 72 },
    { side: 'enemy', kind: 'tank', x: 16, y: 69.5 },

    // --- Forward Outpost 1 (y=56..64) — fortified deadlock requiring hero intervention ---
    { side: 'enemy', kind: 'bunker', x: 15, y: 63.5, outpostId: 'outpost_1' },
    { side: 'enemy', kind: 'bunker', x: 21, y: 63.5, outpostId: 'outpost_1' },
    { side: 'enemy', kind: 'sensor_tower', x: 14.5, y: 60.5, outpostId: 'outpost_1' },
    { side: 'enemy', kind: 'sensor_tower', x: 21.5, y: 60.5, outpostId: 'outpost_1' },
    { side: 'enemy', kind: 'tank', x: 15.8, y: 59.2, outpostId: 'outpost_1' },
    { side: 'enemy', kind: 'tank', x: 20.2, y: 59.2, outpostId: 'outpost_1' },
    { side: 'enemy', kind: 'barracks', x: 18, y: 56.5, outpostId: 'outpost_1' },
    { side: 'enemy', kind: 'trooper', x: 16.5, y: 58, outpostId: 'outpost_1' },
    { side: 'enemy', kind: 'trooper', x: 19.5, y: 58, outpostId: 'outpost_1' },

    // --- Side Objective: Cell Block A (West flank, y=47..53) ---
    { side: 'enemy', kind: 'cell_gate', x: 7, y: 49.5, cellId: 'cell_a' },
    { side: 'enemy', kind: 'sensor_tower', x: 6.5, y: 52.5, cellId: 'cell_a' },
    { side: 'enemy', kind: 'trooper', x: 8.5, y: 51.5, cellId: 'cell_a' },
    { side: 'enemy', kind: 'shotgun', x: 5.5, y: 50.5, cellId: 'cell_a' },
    {
      side: 'enemy',
      kind: 'recon_drone',
      x: 7,
      y: 47,
      cellId: 'cell_a',
      patrol: [
        { x: 5, y: 47 },
        { x: 10, y: 53 },
      ],
    },

    // --- Mid-Road Patrol (y=46..51) ---
    { side: 'enemy', kind: 'trooper', x: 17, y: 48.5 },
    { side: 'enemy', kind: 'trooper', x: 19.5, y: 48.5 },
    {
      side: 'enemy',
      kind: 'recon_drone',
      x: 15,
      y: 46,
      patrol: [
        { x: 15, y: 46 },
        { x: 23, y: 46 },
      ],
    },

    // --- Forward Outpost 2 (y=34..43) ---
    { side: 'enemy', kind: 'bunker', x: 14.5, y: 42.5, outpostId: 'outpost_2' },
    { side: 'enemy', kind: 'sensor_tower', x: 21, y: 42, outpostId: 'outpost_2' },
    { side: 'enemy', kind: 'tank', x: 15.5, y: 39.5, outpostId: 'outpost_2' },
    { side: 'enemy', kind: 'tank', x: 20.5, y: 39.5, outpostId: 'outpost_2' },
    { side: 'enemy', kind: 'sensor_tower', x: 15, y: 36.5, outpostId: 'outpost_2' },
    { side: 'enemy', kind: 'factory', x: 18, y: 35.5, outpostId: 'outpost_2' },
    { side: 'enemy', kind: 'walker', x: 18, y: 38.5, outpostId: 'outpost_2' },
    {
      side: 'enemy',
      kind: 'recon_drone',
      x: 14,
      y: 38,
      outpostId: 'outpost_2',
      patrol: [
        { x: 12.5, y: 37 },
        { x: 22.5, y: 40 },
      ],
    },

    // --- Side Objective: Cell Block B (East flank, y=25..32) ---
    { side: 'enemy', kind: 'cell_gate', x: 29, y: 28, cellId: 'cell_b' },
    { side: 'enemy', kind: 'tank', x: 28, y: 30.5, cellId: 'cell_b' },
    { side: 'enemy', kind: 'walker', x: 31, y: 29.5, cellId: 'cell_b' },
    { side: 'enemy', kind: 'shotgun', x: 27, y: 27, cellId: 'cell_b' },
    {
      side: 'enemy',
      kind: 'recon_drone',
      x: 26,
      y: 26,
      cellId: 'cell_b',
      patrol: [
        { x: 26, y: 26 },
        { x: 31.5, y: 31.5 },
      ],
    },

    // --- Main Prison Fortress (North, y=6..23) ---
    { side: 'enemy', kind: 'bunker', x: 15.5, y: 22 },
    { side: 'enemy', kind: 'bunker', x: 20.5, y: 22 },
    { side: 'enemy', kind: 'sensor_tower', x: 18, y: 20.5 },
    { side: 'enemy', kind: 'tank', x: 14, y: 16.5 },
    { side: 'enemy', kind: 'tank', x: 22, y: 16.5 },
    { side: 'enemy', kind: 'sensor_tower', x: 11.5, y: 13.5 },
    { side: 'enemy', kind: 'sensor_tower', x: 24.5, y: 13.5 },
    { side: 'enemy', kind: 'walker', x: 15.5, y: 13 },
    { side: 'enemy', kind: 'walker', x: 20.5, y: 13 },
    { side: 'enemy', kind: 'factory', x: 11, y: 9.5 },
    { side: 'enemy', kind: 'factory', x: 25, y: 9.5 },
    { side: 'enemy', kind: 'prison_hq', x: 18, y: 9.5 },
    {
      side: 'enemy',
      kind: 'recon_drone',
      x: 12,
      y: 16,
      patrol: [
        { x: 8, y: 15 },
        { x: 28, y: 15 },
      ],
    },
    {
      side: 'enemy',
      kind: 'recon_drone',
      x: 24,
      y: 11,
      patrol: [
        { x: 27, y: 11.5 },
        { x: 9, y: 11.5 },
      ],
    },
  ];

  const pickups: InitialPickupSpec[] = [
    { kind: 'medkit', x: 6.5, y: 74, amount: 90 },
    { kind: 'energy', x: 28.5, y: 66, amount: 65 },
    { kind: 'medkit', x: 28.5, y: 48, amount: 90 },
    { kind: 'energy', x: 7, y: 45, amount: 65 },
    { kind: 'medkit', x: 29.5, y: 36, amount: 100 },
    { kind: 'energy', x: 6.5, y: 21, amount: 75 },
    { kind: 'medkit', x: 29.5, y: 19, amount: 100 },
  ];

  return {
    map,
    heroSpawn: { x: 15.5, y: 86 },
    laneWaypoints,
    outposts,
    cells,
    laserGates,
    armoryBoxes,
    units,
    pickups,
  };
}
