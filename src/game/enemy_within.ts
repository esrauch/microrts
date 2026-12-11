/**
 * Authentic 96 x 64 SC2 Heart of the Swarm "Enemy Within" Protoss Starship layout,
 * modeled directly on `inspiration/heart-of-the-swarm/06-enemy-within-map.jpg`
 * and `inspiration/heart-of-the-swarm/06-enemy-within.wiki`:
 *
 * - SW Stasis Zoo Bay (x=5..28, y=42..60): Niadra starts as a Larval Parasite,
 *   consumes Ursadon Cubs (+Biomass) & infests Giant Ursadon #1 to crush the opening
 *   Protoss patrol and evolve into a Broodmother (100 Biomass -> Spawn Zerglings!).
 * - NW Engine Wing (x=14..42, y=10..42): Critter pens & Protoss Zealot/Stalker/Cannon
 *   rooms -> reach 220 Biomass (Tier 2 -> Spawn Roaches!).
 * - NE Stasis Arboretum (x=45..73, y=6..30): Bonus Objective Giant Ursadon #2 + critters
 *   + Protoss guards -> reach 340 Biomass (Tier 3 -> Spawn Hydralisks!).
 * - South-Center Warp Drive Core (x=48..72, y=34..54): Destroy the Protoss Warp Drive ->
 *   triggers 18s Reactor Meltdown! Sprint Niadra east into the Stasis Airlock Safe Zone!
 * - SE Starship Bridge (x=78..93, y=28..59): Opens after meltdown -> smash all 3 timed
 *   Protoss Escape Pods before they launch!
 */
import type { GameMap, Terrain } from './map';
import type { MissionUnitKind, SecurityGateState, Vec2 } from './mission_types';

export const ENEMY_WITHIN_W = 96;
export const ENEMY_WITHIN_H = 64;

export interface EnemyWithinUnitSpec {
  readonly side: 'player' | 'enemy';
  readonly kind: MissionUnitKind;
  readonly x: number;
  readonly y: number;
  readonly passivePrey?: boolean;
  readonly biomassValue?: number;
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
  // Amber starship exterior space (`water`) surrounding the X-shaped Protoss Ark Ship!
  const tiles = new Array<Terrain>(w * h).fill('water');

  // --- 1. SW Stasis Zoo Bay (Niadra Larva start + Giant Ursadon #1, x=6..28, y=42..59) ---
  paintRect(tiles, w, h, 6, 44, 28, 59, 'grass');
  paintRect(tiles, w, h, 14, 49, 15, 54, 'rock'); // Stasis bay pillar
  paintRect(tiles, w, h, 22, 54, 24, 56, 'rock');

  // --- 2. NW Biolab & Thruster Wing (x=14..42, y=10..44) ---
  paintRect(tiles, w, h, 17, 34, 28, 45, 'grass'); // Corridor SW -> NW
  paintRect(tiles, w, h, 14, 11, 41, 35, 'grass'); // Main NW Biolab chambers
  paintRect(tiles, w, h, 24, 19, 27, 24, 'rock'); // Central chamber bulkhead divider
  paintRect(tiles, w, h, 34, 11, 35, 19, 'rock');

  // --- 3. Central Ship Junction & Hull Cross (x=36..56, y=22..40) ---
  paintRect(tiles, w, h, 36, 22, 56, 40, 'grass');
  paintRect(tiles, w, h, 44, 29, 47, 32, 'water'); // Iconic hollow central atrium skylight!

  // --- 4. NE Stasis Arboretum (Giant Ursadon #2 Bonus Wing, x=46..73, y=6..26) ---
  paintRect(tiles, w, h, 48, 6, 73, 25, 'grass');
  paintRect(tiles, w, h, 57, 13, 59, 16, 'rock'); // Arboretum pillar

  // --- 5. South-Center Warp Drive Engine Core (x=48..72, y=35..54) ---
  paintRect(tiles, w, h, 49, 35, 72, 54, 'grass');
  paintRect(tiles, w, h, 55, 42, 56, 46, 'rock'); // Engine baffle pillars

  // --- 6. Stasis Airlock Safe Zone & Corridor to Bridge (x=71..81, y=39..49) ---
  paintRect(tiles, w, h, 71, 39, 81, 49, 'grass');

  // --- 7. SE Starship Bridge & 3 Escape Pod Bays (x=80..93, y=29..59) ---
  paintRect(tiles, w, h, 80, 29, 93, 59, 'grass');
  paintRect(tiles, w, h, 84, 38, 85, 40, 'rock'); // Bridge console pillars
  paintRect(tiles, w, h, 84, 48, 85, 50, 'rock');

  // Bridge Blast Door stays sealed until Warp Drive melts down!
  const gates: SecurityGateState[] = [
    {
      id: 'gate_bridge',
      name: 'Bridge Blast Door',
      sectionIndex: 0,
      tiles: [
        { x: 80, y: 40 },
        { x: 80, y: 41 },
        { x: 80, y: 42 },
        { x: 80, y: 43 },
        { x: 80, y: 44 },
        { x: 80, y: 45 },
        { x: 80, y: 46 },
        { x: 80, y: 47 },
        { x: 80, y: 48 },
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
    // 1. SW STASIS ZOO BAY (120+ Biomass in Cubs + Giant Ursadon #1!)
    // =========================================================================
    { side: 'enemy', kind: 'critter', x: 9.5, y: 50.0, passivePrey: true, biomassValue: 30 },
    { side: 'enemy', kind: 'critter', x: 11.5, y: 47.0, passivePrey: true, biomassValue: 30 },
    { side: 'enemy', kind: 'critter', x: 18.0, y: 56.5, passivePrey: true, biomassValue: 30 },
    { side: 'enemy', kind: 'critter', x: 25.0, y: 50.5, passivePrey: true, biomassValue: 30 },
    {
      side: 'enemy',
      kind: 'ursadon',
      x: 18.5,
      y: 49.5,
      passivePrey: true,
      biomassValue: 45,
      label: 'Giant Ursadon',
    },
    // Opening Protoss guard patrol blocking exit north
    { side: 'enemy', kind: 'zealot', x: 21.5, y: 42.0, biomassValue: 12 },
    { side: 'enemy', kind: 'zealot', x: 24.5, y: 42.5, biomassValue: 12 },
    { side: 'enemy', kind: 'stalker', x: 23.0, y: 39.0, biomassValue: 15 },

    // =========================================================================
    // 2. NW BIOLAB & THRUSTER WING (Reach Tier 2: 220 Biomass -> Roaches!)
    // =========================================================================
    { side: 'enemy', kind: 'critter', x: 18.0, y: 29.0, passivePrey: true, biomassValue: 30 },
    { side: 'enemy', kind: 'critter', x: 20.0, y: 16.0, passivePrey: true, biomassValue: 30 },
    { side: 'enemy', kind: 'critter', x: 31.0, y: 15.0, passivePrey: true, biomassValue: 30 },
    { side: 'enemy', kind: 'critter', x: 38.0, y: 20.0, passivePrey: true, biomassValue: 30 },
    { side: 'enemy', kind: 'zealot', x: 21.0, y: 26.0, biomassValue: 12 },
    { side: 'enemy', kind: 'stalker', x: 19.0, y: 22.0, biomassValue: 15 },
    { side: 'enemy', kind: 'zealot', x: 30.0, y: 27.5, biomassValue: 12 },
    { side: 'enemy', kind: 'stalker', x: 32.0, y: 23.0, biomassValue: 15 },
    { side: 'enemy', kind: 'photon_cannon', x: 35.5, y: 28.0, biomassValue: 18 },

    // =========================================================================
    // 3. CENTRAL JUNCTION & NE STASIS ARBORETUM (Bonus Giant Ursadon #2 -> Tier 3 Hydralisks!)
    // =========================================================================
    { side: 'enemy', kind: 'zealot', x: 42.0, y: 26.0, biomassValue: 12 },
    { side: 'enemy', kind: 'stalker', x: 50.0, y: 26.5, biomassValue: 15 },
    { side: 'enemy', kind: 'critter', x: 52.0, y: 18.0, passivePrey: true, biomassValue: 30 },
    { side: 'enemy', kind: 'critter', x: 55.0, y: 10.0, passivePrey: true, biomassValue: 30 },
    { side: 'enemy', kind: 'critter', x: 68.0, y: 11.0, passivePrey: true, biomassValue: 30 },
    { side: 'enemy', kind: 'critter', x: 69.5, y: 20.5, passivePrey: true, biomassValue: 30 },
    {
      side: 'enemy',
      kind: 'ursadon',
      x: 63.5,
      y: 14.5,
      passivePrey: true,
      biomassValue: 50,
      zoneTag: 'bonus_ursadon',
      label: 'Alpha Ursadon (Bonus)',
    },
    { side: 'enemy', kind: 'zealot', x: 61.5, y: 20.0, biomassValue: 12 },
    { side: 'enemy', kind: 'zealot', x: 65.5, y: 19.5, biomassValue: 12 },
    { side: 'enemy', kind: 'stalker', x: 67.0, y: 15.0, biomassValue: 15 },
    { side: 'enemy', kind: 'photon_cannon', x: 52.5, y: 13.0, biomassValue: 18 },

    // =========================================================================
    // 4. SOUTH-CENTER WARP DRIVE ENGINE CORE
    // =========================================================================
    { side: 'enemy', kind: 'zealot', x: 53.0, y: 39.0, biomassValue: 12 },
    { side: 'enemy', kind: 'zealot', x: 53.0, y: 49.0, biomassValue: 12 },
    { side: 'enemy', kind: 'stalker', x: 59.0, y: 39.5, biomassValue: 15 },
    { side: 'enemy', kind: 'stalker', x: 59.0, y: 49.0, biomassValue: 15 },
    { side: 'enemy', kind: 'photon_cannon', x: 61.0, y: 37.5, biomassValue: 18 },
    { side: 'enemy', kind: 'photon_cannon', x: 61.0, y: 51.0, biomassValue: 18 },
    {
      side: 'enemy',
      kind: 'warp_drive',
      x: 64.5,
      y: 44.5,
      biomassValue: 40,
      label: 'Protoss Warp Drive',
    },

    // =========================================================================
    // 5. SE STARSHIP BRIDGE & 3 TIMED ESCAPE PODS!
    // =========================================================================
    { side: 'enemy', kind: 'zealot', x: 83.5, y: 35.0, biomassValue: 12 },
    { side: 'enemy', kind: 'zealot', x: 83.5, y: 44.0, biomassValue: 12 },
    { side: 'enemy', kind: 'zealot', x: 83.5, y: 53.0, biomassValue: 12 },
    { side: 'enemy', kind: 'stalker', x: 86.5, y: 38.0, biomassValue: 15 },
    { side: 'enemy', kind: 'stalker', x: 86.5, y: 50.0, biomassValue: 15 },
    { side: 'enemy', kind: 'photon_cannon', x: 86.5, y: 44.0, biomassValue: 18 },
    { side: 'enemy', kind: 'escape_pod', x: 90.0, y: 33.5, label: 'Escape Pod Alpha' },
    { side: 'enemy', kind: 'escape_pod', x: 90.5, y: 44.0, label: 'Escape Pod Beta' },
    { side: 'enemy', kind: 'escape_pod', x: 90.0, y: 54.5, label: 'Escape Pod Gamma' },
  ];

  const protossTotal = units.filter((u) => !u.passivePrey).length;

  return {
    map,
    heroSpawn: { x: 11.0, y: 54.5 },
    gates,
    stasisSafeZone: { x: 75.5, y: 44.0, radius: 4.2 },
    warpBlastRect: { x0: 49, y0: 35, x1: 71, y1: 54 },
    units,
    protossTotal,
  };
}
