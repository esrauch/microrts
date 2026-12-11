/**
 * Half-scale SC2 Heart of the Swarm "Enemy Within" 120 x 84 Protoss Ark Ship
 * (8 gated chambers across all 4 arms of `inspiration/heart-of-the-swarm/06-enemy-within-map.jpg`):
 *
 * - Chamber 1 (SW Stasis Zoo Bay): Niadra Larva + 4 Cubs + Giant Ursadon #1 -> clear exit
 *   guards to unseal Bulkhead 1 (`gate_bio_wing`).
 * - Chamber 2 (Lower NW Biolab): Protoss purge patrol + Zealots/Stalkers/Cannon + 3 Cubs.
 * - Chamber 3 (Upper NW Thruster Deck): Gateway #1 + Immortal #1 + 3 Cubs -> clear Gateway
 *   sector to unseal Bulkhead 2 (`gate_central`).
 * - Chamber 4 (Central Ship Atrium): Hollow starlight skylight + Immortal #2 + dual Cannons.
 * - Chamber 5 (NE Stasis Arboretum): Protoss Purge Squad racing to kill Bonus Alpha Ursadon #2
 *   & 4 Cubs, backed by Gateway #2!
 * - Chamber 6 (South Engine Antechamber): Immortal #3 + dual Cannons -> clear to unseal
 *   Engine Core Blast Door (`gate_warp_core`).
 * - Chamber 7 (SE Warp Drive Engine Core): Gateway #3 + Immortal #4 + Protoss Warp Drive ->
 *   destroying it triggers a 26s Reactor Meltdown! Sprint 2 rooms NE to the Stasis Safe Zone!
 * - Chamber 8 (Far-East Starship Bridge): Unseals after meltdown -> destroy all 4 timed
 *   Escape Pods + Gateway #4 + Immortal #5 & remaining Bridge Protoss to win!
 */
import type { GameMap, Terrain } from './map';
import type { MissionUnitKind, SecurityGateState, Vec2 } from './mission_types';

export const ENEMY_WITHIN_W = 120;
export const ENEMY_WITHIN_H = 84;

export interface EnemyWithinUnitSpec {
  readonly side: 'player' | 'enemy';
  readonly kind: MissionUnitKind;
  readonly x: number;
  readonly y: number;
  readonly passivePrey?: boolean;
  readonly biomassValue?: number;
  readonly purgePrey?: boolean;
  readonly clearGateId?: string;
  readonly zoneTag?: string;
  readonly label?: string;
}

export interface EnemyWithinLayout {
  readonly map: GameMap;
  readonly heroSpawn: Vec2;
  readonly gates: readonly SecurityGateState[];
  readonly stasisSafeZone: { readonly x: number; readonly y: number; readonly radius: number };
  readonly warpBlastRect: {
    readonly x0: number;
    readonly y0: number;
    readonly x1: number;
    readonly y1: number;
  };
  readonly escapePodsTotal: number;
  readonly bridgeMinX: number;
  readonly units: readonly EnemyWithinUnitSpec[];
  readonly protossTotal: number;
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

export function buildEnemyWithinLayout(): EnemyWithinLayout {
  const w = ENEMY_WITHIN_W;
  const h = ENEMY_WITHIN_H;
  const tiles = new Array<Terrain>(w * h).fill('water');

  // --- Chamber 1: SW Stasis Zoo Bay (x=6..34, y=58..79) ---
  paintRect(tiles, w, h, 6, 58, 34, 79, 'grass');
  paintRect(tiles, w, h, 14, 66, 16, 71, 'rock');
  paintRect(tiles, w, h, 26, 71, 28, 74, 'rock');

  // --- Chamber 2: Lower NW Biolab (x=10..38, y=35..57) ---
  paintRect(tiles, w, h, 18, 55, 28, 59, 'grass'); // Choke 1 -> 2
  paintRect(tiles, w, h, 10, 35, 38, 56, 'grass');
  paintRect(tiles, w, h, 22, 43, 25, 47, 'rock');

  // --- Chamber 3: Upper NW Thruster Deck (x=12..46, y=10..34) ---
  paintRect(tiles, w, h, 17, 32, 27, 36, 'grass'); // Choke 2 -> 3
  paintRect(tiles, w, h, 12, 10, 45, 33, 'grass');
  paintRect(tiles, w, h, 23, 18, 25, 22, 'rock');
  paintRect(tiles, w, h, 36, 12, 37, 17, 'rock');

  // --- Chamber 4: Central Ship Atrium (x=46..72, y=18..46) ---
  paintRect(tiles, w, h, 44, 20, 48, 28, 'grass'); // Choke 3 -> 4
  paintRect(tiles, w, h, 47, 18, 72, 46, 'grass');
  paintRect(tiles, w, h, 56, 29, 61, 34, 'water'); // Iconic hollow central skylight!

  // --- Chamber 5: NE Stasis Arboretum (Bonus Alpha Ursadon Wing, x=64..95, y=6..25) ---
  paintRect(tiles, w, h, 64, 6, 95, 25, 'grass');
  paintRect(tiles, w, h, 74, 14, 76, 17, 'rock');

  // --- Chamber 6: South Engine Antechamber (x=46..73, y=46..65) ---
  paintRect(tiles, w, h, 53, 45, 65, 48, 'grass'); // Choke 4 -> 6
  paintRect(tiles, w, h, 46, 47, 73, 65, 'grass');
  paintRect(tiles, w, h, 55, 55, 57, 58, 'rock');

  // --- Chamber 7: SE Warp Drive Engine Core (x=74..96, y=50..78) ---
  paintRect(tiles, w, h, 72, 51, 76, 59, 'grass'); // Choke 6 -> 7
  paintRect(tiles, w, h, 75, 50, 96, 78, 'grass');
  paintRect(tiles, w, h, 80, 58, 82, 62, 'rock');

  // --- East Stasis Quadrant Airlock Safe Zone (x=72..95, y=30..42) ---
  paintRect(tiles, w, h, 72, 31, 95, 41, 'grass');

  // --- Chamber 8: Far-East Starship Bridge & 4 Escape Pod Bays (x=96..115, y=16..56) ---
  paintRect(tiles, w, h, 96, 16, 115, 56, 'grass');
  paintRect(tiles, w, h, 102, 29, 103, 31, 'rock');
  paintRect(tiles, w, h, 102, 42, 103, 44, 'rock');

  const gates: SecurityGateState[] = [
    {
      id: 'gate_bio_wing',
      name: 'Biolab Bulkhead',
      sectionIndex: 0,
      unlockOnClear: true,
      tiles: [
        { x: 18, y: 57 },
        { x: 19, y: 57 },
        { x: 20, y: 57 },
        { x: 21, y: 57 },
        { x: 22, y: 57 },
        { x: 23, y: 57 },
        { x: 24, y: 57 },
        { x: 25, y: 57 },
        { x: 26, y: 57 },
        { x: 27, y: 57 },
        { x: 28, y: 57 },
      ],
      open: false,
    },
    {
      id: 'gate_central',
      name: 'Central Atrium Bulkhead',
      sectionIndex: 0,
      unlockOnClear: true,
      tiles: [
        { x: 46, y: 20 },
        { x: 46, y: 21 },
        { x: 46, y: 22 },
        { x: 46, y: 23 },
        { x: 46, y: 24 },
        { x: 46, y: 25 },
        { x: 46, y: 26 },
        { x: 46, y: 27 },
        { x: 46, y: 28 },
      ],
      open: false,
    },
    {
      id: 'gate_warp_core',
      name: 'Engine Core Bulkhead',
      sectionIndex: 0,
      unlockOnClear: true,
      tiles: [
        { x: 74, y: 51 },
        { x: 74, y: 52 },
        { x: 74, y: 53 },
        { x: 74, y: 54 },
        { x: 74, y: 55 },
        { x: 74, y: 56 },
        { x: 74, y: 57 },
        { x: 74, y: 58 },
        { x: 74, y: 59 },
      ],
      open: false,
    },
    {
      id: 'gate_bridge',
      name: 'Bridge Blast Door',
      sectionIndex: 0,
      tiles: [
        { x: 96, y: 31 },
        { x: 96, y: 32 },
        { x: 96, y: 33 },
        { x: 96, y: 34 },
        { x: 96, y: 35 },
        { x: 96, y: 36 },
        { x: 96, y: 37 },
        { x: 96, y: 38 },
        { x: 96, y: 39 },
        { x: 96, y: 40 },
        { x: 96, y: 41 },
      ],
      open: false,
    },
  ];
  for (const g of gates) {
    for (const gt of g.tiles) {
      paintRect(tiles, w, h, gt.x, gt.y, gt.x, gt.y, 'rock');
    }
  }

  const map: GameMap = { width: w, height: h, tiles };

  const units: EnemyWithinUnitSpec[] = [
    // =========================================================================
    // CHAMBER 1: SW Stasis Zoo Bay (4 Cubs + Giant Ursadon #1 + 3 Opening Guards)
    // =========================================================================
    { side: 'enemy', kind: 'critter', x: 9.5, y: 65.0, passivePrey: true, biomassValue: 30 },
    { side: 'enemy', kind: 'critter', x: 11.5, y: 61.5, passivePrey: true, biomassValue: 30 },
    { side: 'enemy', kind: 'critter', x: 19.0, y: 75.0, passivePrey: true, biomassValue: 30 },
    { side: 'enemy', kind: 'critter', x: 30.0, y: 68.5, passivePrey: true, biomassValue: 30 },
    {
      side: 'enemy',
      kind: 'ursadon',
      x: 20.5,
      y: 67.5,
      passivePrey: true,
      biomassValue: 45,
      label: 'Giant Ursadon',
    },
    {
      side: 'enemy',
      kind: 'zealot',
      x: 21.0,
      y: 61.0,
      biomassValue: 10,
      clearGateId: 'gate_bio_wing',
    },
    {
      side: 'enemy',
      kind: 'zealot',
      x: 25.0,
      y: 61.5,
      biomassValue: 10,
      clearGateId: 'gate_bio_wing',
    },
    {
      side: 'enemy',
      kind: 'stalker',
      x: 23.0,
      y: 59.5,
      biomassValue: 12,
      clearGateId: 'gate_bio_wing',
    },

    // =========================================================================
    // CHAMBER 2: Lower NW Biolab (3 Cubs + Protoss Purge Squad + Cannon)
    // =========================================================================
    { side: 'enemy', kind: 'critter', x: 14.0, y: 47.0, passivePrey: true, biomassValue: 25 },
    { side: 'enemy', kind: 'critter', x: 15.0, y: 40.0, passivePrey: true, biomassValue: 25 },
    { side: 'enemy', kind: 'critter', x: 33.5, y: 49.0, passivePrey: true, biomassValue: 25 },
    { side: 'enemy', kind: 'zealot', x: 18.5, y: 50.0, biomassValue: 10, purgePrey: true },
    { side: 'enemy', kind: 'zealot', x: 28.0, y: 50.0, biomassValue: 10, purgePrey: true },
    { side: 'enemy', kind: 'zealot', x: 20.0, y: 41.0, biomassValue: 10 },
    { side: 'enemy', kind: 'zealot', x: 28.0, y: 40.0, biomassValue: 10 },
    { side: 'enemy', kind: 'stalker', x: 16.5, y: 43.0, biomassValue: 12 },
    { side: 'enemy', kind: 'stalker', x: 31.0, y: 42.5, biomassValue: 12 },
    { side: 'enemy', kind: 'photon_cannon', x: 24.0, y: 38.0, biomassValue: 16 },

    // =========================================================================
    // CHAMBER 3: Upper NW Thruster Deck (Gateway #1 + Immortal #1 -> Unseals Central!)
    // =========================================================================
    { side: 'enemy', kind: 'critter', x: 16.0, y: 24.0, passivePrey: true, biomassValue: 25 },
    { side: 'enemy', kind: 'critter', x: 18.0, y: 14.0, passivePrey: true, biomassValue: 25 },
    { side: 'enemy', kind: 'critter', x: 32.0, y: 13.0, passivePrey: true, biomassValue: 25 },
    { side: 'enemy', kind: 'zealot', x: 22.0, y: 27.0, biomassValue: 10 },
    {
      side: 'enemy',
      kind: 'zealot',
      x: 34.0,
      y: 26.0,
      biomassValue: 10,
      clearGateId: 'gate_central',
    },
    {
      side: 'enemy',
      kind: 'zealot',
      x: 40.0,
      y: 24.0,
      biomassValue: 10,
      clearGateId: 'gate_central',
    },
    { side: 'enemy', kind: 'stalker', x: 29.0, y: 25.0, biomassValue: 12 },
    {
      side: 'enemy',
      kind: 'stalker',
      x: 39.0,
      y: 21.0,
      biomassValue: 12,
      clearGateId: 'gate_central',
    },
    {
      side: 'enemy',
      kind: 'immortal',
      x: 36.0,
      y: 24.5,
      biomassValue: 20,
      clearGateId: 'gate_central',
    },
    { side: 'enemy', kind: 'photon_cannon', x: 41.5, y: 26.5, biomassValue: 16 },
    {
      side: 'enemy',
      kind: 'gateway',
      x: 28.0,
      y: 16.5,
      biomassValue: 25,
      clearGateId: 'gate_central',
      label: 'Warp Gateway',
    },

    // =========================================================================
    // CHAMBER 4: Central Ship Atrium (Skylight Cross + Immortal #2)
    // =========================================================================
    { side: 'enemy', kind: 'zealot', x: 52.0, y: 25.0, biomassValue: 10 },
    { side: 'enemy', kind: 'zealot', x: 52.0, y: 37.0, biomassValue: 10 },
    { side: 'enemy', kind: 'zealot', x: 64.0, y: 26.0, biomassValue: 10 },
    { side: 'enemy', kind: 'zealot', x: 64.0, y: 38.0, biomassValue: 10 },
    { side: 'enemy', kind: 'stalker', x: 54.0, y: 22.0, biomassValue: 12 },
    { side: 'enemy', kind: 'stalker', x: 66.0, y: 32.0, biomassValue: 12 },
    { side: 'enemy', kind: 'stalker', x: 58.0, y: 41.0, biomassValue: 12 },
    { side: 'enemy', kind: 'immortal', x: 63.0, y: 34.0, biomassValue: 20 },
    { side: 'enemy', kind: 'photon_cannon', x: 53.5, y: 31.5, biomassValue: 16 },
    { side: 'enemy', kind: 'photon_cannon', x: 68.5, y: 35.5, biomassValue: 16 },

    // =========================================================================
    // CHAMBER 5: NE Stasis Arboretum (Bonus Alpha Ursadon + Purge Patrol + Gateway #2!)
    // =========================================================================
    { side: 'enemy', kind: 'critter', x: 69.0, y: 12.0, passivePrey: true, biomassValue: 25 },
    { side: 'enemy', kind: 'critter', x: 80.0, y: 9.0, passivePrey: true, biomassValue: 25 },
    { side: 'enemy', kind: 'critter', x: 91.0, y: 12.0, passivePrey: true, biomassValue: 25 },
    { side: 'enemy', kind: 'critter', x: 90.0, y: 21.0, passivePrey: true, biomassValue: 25 },
    {
      side: 'enemy',
      kind: 'ursadon',
      x: 86.0,
      y: 15.0,
      passivePrey: true,
      biomassValue: 50,
      zoneTag: 'bonus_ursadon',
      label: 'Alpha Ursadon (Bonus)',
    },
    { side: 'enemy', kind: 'zealot', x: 78.0, y: 18.0, biomassValue: 10, purgePrey: true },
    { side: 'enemy', kind: 'zealot', x: 81.5, y: 19.5, biomassValue: 10, purgePrey: true },
    { side: 'enemy', kind: 'stalker', x: 83.0, y: 21.0, biomassValue: 12, purgePrey: true },
    { side: 'enemy', kind: 'zealot', x: 70.0, y: 18.0, biomassValue: 10 },
    { side: 'enemy', kind: 'stalker', x: 72.0, y: 11.0, biomassValue: 12 },
    { side: 'enemy', kind: 'stalker', x: 88.0, y: 19.0, biomassValue: 12 },
    { side: 'enemy', kind: 'photon_cannon', x: 68.0, y: 15.5, biomassValue: 16 },
    { side: 'enemy', kind: 'gateway', x: 79.5, y: 11.5, biomassValue: 25, label: 'Warp Gateway' },

    // =========================================================================
    // CHAMBER 6: South Engine Antechamber (Immortal #3 -> Unseals Warp Core!)
    // =========================================================================
    { side: 'enemy', kind: 'critter', x: 50.0, y: 61.0, passivePrey: true, biomassValue: 25 },
    { side: 'enemy', kind: 'critter', x: 66.0, y: 62.0, passivePrey: true, biomassValue: 25 },
    { side: 'enemy', kind: 'zealot', x: 52.0, y: 51.0, biomassValue: 10 },
    {
      side: 'enemy',
      kind: 'zealot',
      x: 62.0,
      y: 52.0,
      biomassValue: 10,
      clearGateId: 'gate_warp_core',
    },
    {
      side: 'enemy',
      kind: 'zealot',
      x: 68.0,
      y: 53.5,
      biomassValue: 10,
      clearGateId: 'gate_warp_core',
    },
    {
      side: 'enemy',
      kind: 'zealot',
      x: 68.0,
      y: 58.0,
      biomassValue: 10,
      clearGateId: 'gate_warp_core',
    },
    { side: 'enemy', kind: 'stalker', x: 59.0, y: 59.0, biomassValue: 12 },
    {
      side: 'enemy',
      kind: 'stalker',
      x: 66.0,
      y: 51.0,
      biomassValue: 12,
      clearGateId: 'gate_warp_core',
    },
    {
      side: 'enemy',
      kind: 'stalker',
      x: 69.5,
      y: 55.5,
      biomassValue: 12,
      clearGateId: 'gate_warp_core',
    },
    {
      side: 'enemy',
      kind: 'immortal',
      x: 65.5,
      y: 56.0,
      biomassValue: 20,
      clearGateId: 'gate_warp_core',
    },
    { side: 'enemy', kind: 'photon_cannon', x: 60.5, y: 51.0, biomassValue: 16 },
    { side: 'enemy', kind: 'photon_cannon', x: 62.5, y: 61.0, biomassValue: 16 },

    // =========================================================================
    // CHAMBER 7: SE Warp Drive Engine Core (Gateway #3 + Immortal #4 + Warp Drive!)
    // =========================================================================
    { side: 'enemy', kind: 'zealot', x: 78.0, y: 55.0, biomassValue: 10 },
    { side: 'enemy', kind: 'zealot', x: 78.5, y: 65.0, biomassValue: 10 },
    { side: 'enemy', kind: 'zealot', x: 84.0, y: 63.0, biomassValue: 10 },
    { side: 'enemy', kind: 'zealot', x: 89.0, y: 72.0, biomassValue: 10 },
    { side: 'enemy', kind: 'stalker', x: 81.0, y: 71.0, biomassValue: 12 },
    { side: 'enemy', kind: 'stalker', x: 91.0, y: 64.0, biomassValue: 12 },
    { side: 'enemy', kind: 'stalker', x: 86.0, y: 54.0, biomassValue: 12 },
    { side: 'enemy', kind: 'immortal', x: 82.5, y: 67.0, biomassValue: 20 },
    { side: 'enemy', kind: 'photon_cannon', x: 80.5, y: 53.0, biomassValue: 16 },
    { side: 'enemy', kind: 'photon_cannon', x: 80.5, y: 74.0, biomassValue: 16 },
    { side: 'enemy', kind: 'gateway', x: 90.5, y: 56.0, biomassValue: 25, label: 'Warp Gateway' },
    {
      side: 'enemy',
      kind: 'warp_drive',
      x: 88.0,
      y: 68.0,
      biomassValue: 40,
      label: 'Protoss Warp Drive',
    },

    // =========================================================================
    // CHAMBER 8: Far-East Starship Bridge (4 Escape Pods + Gateway #4 + Immortal #5!)
    // =========================================================================
    { side: 'enemy', kind: 'zealot', x: 99.5, y: 26.0, biomassValue: 10 },
    { side: 'enemy', kind: 'zealot', x: 99.5, y: 34.0, biomassValue: 10 },
    { side: 'enemy', kind: 'zealot', x: 99.5, y: 40.0, biomassValue: 10 },
    { side: 'enemy', kind: 'zealot', x: 100.5, y: 49.0, biomassValue: 10 },
    { side: 'enemy', kind: 'zealot', x: 106.0, y: 36.0, biomassValue: 10 },
    { side: 'enemy', kind: 'stalker', x: 104.0, y: 22.0, biomassValue: 12 },
    { side: 'enemy', kind: 'stalker', x: 105.0, y: 32.0, biomassValue: 12 },
    { side: 'enemy', kind: 'stalker', x: 105.0, y: 45.0, biomassValue: 12 },
    { side: 'enemy', kind: 'stalker', x: 105.0, y: 52.0, biomassValue: 12 },
    { side: 'enemy', kind: 'immortal', x: 105.5, y: 38.0, biomassValue: 20 },
    { side: 'enemy', kind: 'photon_cannon', x: 100.5, y: 22.0, biomassValue: 16 },
    { side: 'enemy', kind: 'photon_cannon', x: 100.5, y: 52.0, biomassValue: 16 },
    { side: 'enemy', kind: 'gateway', x: 104.5, y: 26.5, biomassValue: 25, label: 'Warp Gateway' },
    { side: 'enemy', kind: 'escape_pod', x: 111.5, y: 21.0, label: 'Escape Pod Alpha' },
    { side: 'enemy', kind: 'escape_pod', x: 112.0, y: 31.0, label: 'Escape Pod Beta' },
    { side: 'enemy', kind: 'escape_pod', x: 112.0, y: 42.0, label: 'Escape Pod Gamma' },
    { side: 'enemy', kind: 'escape_pod', x: 111.5, y: 51.5, label: 'Escape Pod Delta' },
  ];

  const protossTotal = units.filter((u) => !u.passivePrey).length;
  const escapePodsTotal = units.filter((u) => u.kind === 'escape_pod').length;

  return {
    map,
    heroSpawn: { x: 11.5, y: 73.5 },
    gates,
    stasisSafeZone: { x: 86.0, y: 36.0, radius: 5.0 },
    warpBlastRect: { x0: 48, y0: 50, x1: 96, y1: 78 },
    escapePodsTotal,
    bridgeMinX: 96,
    units,
    protossTotal,
  };
}
