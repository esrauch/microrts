/**
 * SC2 Heart of the Swarm "Supreme" 128 x 84 Zerus Volcanic-Jungle Boss Gauntlet
 * (inspired by `inspiration/heart-of-the-swarm/12-supreme.wiki` & `12-supreme-map.jpg`):
 *
 * - NW Primal Trail: Kerrigan + starter Primal Pack, Relic #1 on road, Relic #2 on NW leapable cliff!
 * - Arena 1 (SW Molten Pit): YAGDRA — Flame Cones, Molten Lob circles & Burrow + Primal Egg waves.
 * - Mid-Ridge Egg Field: Primal Reinforcements + 8 Primal Eggs + Relic #3 in northern cove.
 * - Arena 2 (Central Bone Gorge): KRAITH — Wide Red Charge Lanes (spawning Primal Zerglings!) + Slams.
 * - East Bridge: Primal Reinforcements + Relic #4 on a leapable lava island south of the bridge.
 * - Arena 3 (NE Venom Basin): SLIVAN — Acid Pools, Caustic Nova & rolling Primal Baneling swarms.
 * - Arena 4 (SE Ancient Shrine): ZURVAN, THE ANCIENT ONE — Tentacle Slams, Lightning Beams, Maw waves,
 *   and at <=25% HP: massive 1/3-arena Sector Sweeps aimed at Kerrigan's sector!
 */
import type { GameMap, Terrain } from './map';
import type {
  MissionUnitKind,
  ReinforcementZoneState,
  SecurityGateState,
  SupremeBossArena,
  Vec2,
} from './mission_types';

export const SUPREME_W = 128;
export const SUPREME_H = 84;

export interface SupremeUnitSpec {
  readonly side: 'player' | 'enemy';
  readonly kind: MissionUnitKind;
  readonly x: number;
  readonly y: number;
  readonly isBoss?: boolean;
  readonly clearGateId?: string;
  readonly zoneTag?: string;
  readonly label?: string;
}

export interface SupremeLayout {
  readonly map: GameMap;
  readonly heroSpawn: Vec2;
  readonly gates: readonly SecurityGateState[];
  readonly arenas: readonly SupremeBossArena[];
  readonly reinforcementZones: readonly ReinforcementZoneState[];
  readonly units: readonly SupremeUnitSpec[];
  readonly relicsTotal: number;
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

export function buildSupremeLayout(): SupremeLayout {
  const w = SUPREME_W;
  const h = SUPREME_H;
  const tiles = new Array<Terrain>(w * h).fill('water');

  // --- NW Primal Jungle Trail (Start + Relic #1 + Leapable Relic #2 Ledge) ---
  paintRect(tiles, w, h, 8, 8, 25, 32, 'grass');
  paintRect(tiles, w, h, 29, 8, 36, 15, 'grass'); // NW leapable Relic #2 cliff ledge (4-tile chasm!)
  paintRect(tiles, w, h, 14, 31, 24, 43, 'grass'); // Corridor south to Arena 1

  // --- Arena 1: SW Molten Pit (Yagdra) ---
  paintRect(tiles, w, h, 10, 42, 38, 72, 'grass');
  paintRect(tiles, w, h, 14, 54, 16, 56, 'rock');

  // --- Mid-Ridge: Egg Field + Relic #3 Cove ---
  paintRect(tiles, w, h, 38, 52, 42, 62, 'grass'); // Choke Arena 1 -> Mid-Ridge
  paintRect(tiles, w, h, 42, 46, 68, 70, 'grass');
  paintRect(tiles, w, h, 52, 39, 60, 47, 'grass'); // Relic #3 northern cove
  paintRect(tiles, w, h, 58, 34, 66, 47, 'grass'); // Corridor north to Arena 2

  // --- Arena 2: Central Bone Gorge (Kraith) ---
  paintRect(tiles, w, h, 46, 10, 78, 35, 'grass');

  // --- East Bridge + Leapable Relic #4 Lava Island ---
  paintRect(tiles, w, h, 78, 17, 97, 27, 'grass');
  paintRect(tiles, w, h, 83, 32, 91, 39, 'grass'); // Leapable Relic #4 island (5-tile chasm!)

  // --- Arena 3: NE Venom Basin (Slivan) ---
  paintRect(tiles, w, h, 96, 8, 122, 36, 'grass');

  // --- South Causeway -> Arena 4: SE Ancient Shrine (Zurvan Semicircular Platform) ---
  paintRect(tiles, w, h, 104, 36, 114, 47, 'grass');
  paintRect(tiles, w, h, 84, 46, 120, 76, 'grass');
  // Carve rounded southern corners for iconic semicircular Zurvan platform feel!
  paintRect(tiles, w, h, 84, 72, 87, 76, 'water');
  paintRect(tiles, w, h, 117, 72, 120, 76, 'water');

  const gates: SecurityGateState[] = [
    {
      id: 'gate_yagdra',
      name: 'Molten Ridge Barrier',
      sectionIndex: 0,
      unlockOnClear: true,
      tiles: [
        { x: 39, y: 52 },
        { x: 39, y: 53 },
        { x: 39, y: 54 },
        { x: 39, y: 55 },
        { x: 39, y: 56 },
        { x: 39, y: 57 },
        { x: 39, y: 58 },
        { x: 39, y: 59 },
        { x: 39, y: 60 },
        { x: 39, y: 61 },
        { x: 39, y: 62 },
      ],
      open: false,
    },
    {
      id: 'gate_kraith',
      name: 'Bone Gorge Barrier',
      sectionIndex: 0,
      unlockOnClear: true,
      tiles: [
        { x: 79, y: 17 },
        { x: 79, y: 18 },
        { x: 79, y: 19 },
        { x: 79, y: 20 },
        { x: 79, y: 21 },
        { x: 79, y: 22 },
        { x: 79, y: 23 },
        { x: 79, y: 24 },
        { x: 79, y: 25 },
        { x: 79, y: 26 },
        { x: 79, y: 27 },
      ],
      open: false,
    },
    {
      id: 'gate_slivan',
      name: 'Ancient Shrine Seal',
      sectionIndex: 0,
      unlockOnClear: true,
      tiles: [
        { x: 104, y: 37 },
        { x: 105, y: 37 },
        { x: 106, y: 37 },
        { x: 107, y: 37 },
        { x: 108, y: 37 },
        { x: 109, y: 37 },
        { x: 110, y: 37 },
        { x: 111, y: 37 },
        { x: 112, y: 37 },
        { x: 113, y: 37 },
        { x: 114, y: 37 },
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

  const arenas: SupremeBossArena[] = [
    {
      id: 'arena_yagdra',
      bossKind: 'yagdra',
      bossName: 'Yagdra · Flame Wurm',
      x: 24.0,
      y: 57.0,
      triggerRadius: 15.0,
      triggered: false,
      defeated: false,
    },
    {
      id: 'arena_kraith',
      bossKind: 'kraith',
      bossName: 'Kraith · Primal Charger',
      x: 62.0,
      y: 22.0,
      triggerRadius: 16.0,
      triggered: false,
      defeated: false,
    },
    {
      id: 'arena_slivan',
      bossKind: 'slivan',
      bossName: 'Slivan · Eternal Mother',
      x: 109.0,
      y: 22.0,
      triggerRadius: 16.0,
      triggered: false,
      defeated: false,
    },
    {
      id: 'arena_zurvan',
      bossKind: 'zurvan',
      bossName: 'Zurvan · The Ancient One',
      x: 102.0,
      y: 59.0,
      triggerRadius: 19.0,
      triggered: false,
      defeated: false,
    },
  ];

  // Friendly Primal Pack reinforcements joining Kerrigan after each Pack Leader falls!
  const reinforcementZones: ReinforcementZoneState[] = [
    {
      id: 'pack_mid',
      name: 'Primal Pack I',
      x: 44.0,
      y: 57.0,
      sectionIndex: 0,
      triggerTag: 'yagdra_boss',
      units: [
        { kind: 'roach', dx: 0, dy: -1.6 },
        { kind: 'roach', dx: 0, dy: 1.6 },
        { kind: 'hydralisk', dx: -1.8, dy: -1.2 },
        { kind: 'hydralisk', dx: -1.8, dy: 1.2 },
      ],
      bannerText: '✦ Primal Zerg Pack joined Kerrigan! Dash through the Primal Eggs ahead (W)!',
      triggered: false,
    },
    {
      id: 'pack_bridge',
      name: 'Primal Pack II',
      x: 84.0,
      y: 22.0,
      sectionIndex: 0,
      triggerTag: 'kraith_boss',
      units: [
        { kind: 'roach', dx: 0, dy: -1.8 },
        { kind: 'roach', dx: 0, dy: 0 },
        { kind: 'roach', dx: 0, dy: 1.8 },
        { kind: 'hydralisk', dx: -2.0, dy: -1.4 },
        { kind: 'hydralisk', dx: -2.0, dy: 1.4 },
      ],
      bannerText:
        '✦ Heavy Primal Pack joined! Leap south (Q) for Relic #4, or push east to Slivan!',
      triggered: false,
    },
    {
      id: 'pack_shrine',
      name: 'Primal Pack III',
      x: 109.0,
      y: 43.0,
      sectionIndex: 0,
      triggerTag: 'slivan_boss',
      units: [
        { kind: 'roach', dx: -1.8, dy: 0 },
        { kind: 'roach', dx: 0, dy: 0 },
        { kind: 'roach', dx: 1.8, dy: 0 },
        { kind: 'hydralisk', dx: -1.5, dy: -1.6 },
        { kind: 'hydralisk', dx: 0, dy: -1.6 },
        { kind: 'hydralisk', dx: 1.5, dy: -1.6 },
      ],
      bannerText: '✦ Final Primal Pack rallied! Zurvan awaits on the Ancient Shrine to the south!',
      triggered: false,
    },
  ];

  const units: SupremeUnitSpec[] = [
    // --- Starter Friendly Primal Pack alongside Kerrigan ---
    { side: 'player', kind: 'roach', x: 11.5, y: 16.5 },
    { side: 'player', kind: 'roach', x: 15.5, y: 16.5 },
    { side: 'player', kind: 'zergling', x: 12.0, y: 18.0 },
    { side: 'player', kind: 'zergling', x: 13.5, y: 18.2 },
    { side: 'player', kind: 'zergling', x: 15.0, y: 18.0 },
    { side: 'player', kind: 'zergling', x: 16.5, y: 17.8 },

    // --- 4 Bonus Xel'Naga Relics ---
    { side: 'enemy', kind: 'xelnaga_relic', x: 18.0, y: 23.5, label: "Xel'Naga Relic #1" },
    { side: 'enemy', kind: 'xelnaga_relic', x: 32.5, y: 11.5, label: "Xel'Naga Relic #2 (Leap!)" },
    { side: 'enemy', kind: 'xelnaga_relic', x: 56.0, y: 42.5, label: "Xel'Naga Relic #3" },
    { side: 'enemy', kind: 'xelnaga_relic', x: 87.0, y: 35.5, label: "Xel'Naga Relic #4 (Leap!)" },

    // --- NW Trail Wild Primal Zerglings ---
    { side: 'enemy', kind: 'zergling', x: 18.5, y: 29.0 },
    { side: 'enemy', kind: 'zergling', x: 20.5, y: 29.5 },
    { side: 'enemy', kind: 'zergling', x: 17.5, y: 36.5 },
    { side: 'enemy', kind: 'zergling', x: 20.0, y: 37.5 },
    { side: 'enemy', kind: 'roach', x: 19.0, y: 38.5 },
    // Guards atop Relic #2 leap ledge
    { side: 'enemy', kind: 'zergling', x: 31.0, y: 12.5 },
    { side: 'enemy', kind: 'zergling', x: 33.5, y: 12.5 },

    // --- BOSS 1: YAGDRA (SW Molten Pit) ---
    {
      side: 'enemy',
      kind: 'yagdra',
      x: 24.5,
      y: 59.0,
      isBoss: true,
      clearGateId: 'gate_yagdra',
      zoneTag: 'yagdra_boss',
      label: 'Yagdra · Flame Wurm',
    },

    // --- Mid-Ridge Primal Egg Field + Guardians ---
    { side: 'enemy', kind: 'primal_egg', x: 49.0, y: 55.0 },
    { side: 'enemy', kind: 'primal_egg', x: 51.0, y: 57.5 },
    { side: 'enemy', kind: 'primal_egg', x: 53.0, y: 55.0 },
    { side: 'enemy', kind: 'primal_egg', x: 55.0, y: 58.0 },
    { side: 'enemy', kind: 'primal_egg', x: 52.0, y: 61.5 },
    { side: 'enemy', kind: 'primal_egg', x: 56.5, y: 61.0 },
    { side: 'enemy', kind: 'primal_egg', x: 59.0, y: 56.0 },
    { side: 'enemy', kind: 'primal_egg', x: 60.5, y: 60.0 },
    { side: 'enemy', kind: 'roach', x: 61.5, y: 51.0 },
    { side: 'enemy', kind: 'hydralisk', x: 63.0, y: 49.5 },
    { side: 'enemy', kind: 'zergling', x: 55.5, y: 44.5 },
    { side: 'enemy', kind: 'zergling', x: 57.5, y: 44.5 },

    // --- BOSS 2: KRAITH (Central Bone Gorge) ---
    {
      side: 'enemy',
      kind: 'kraith',
      x: 62.0,
      y: 20.0,
      isBoss: true,
      clearGateId: 'gate_kraith',
      zoneTag: 'kraith_boss',
      label: 'Kraith · Primal Charger',
    },

    // --- East Bridge Skirmishers ---
    { side: 'enemy', kind: 'zergling', x: 89.0, y: 21.0 },
    { side: 'enemy', kind: 'zergling', x: 91.0, y: 23.0 },
    { side: 'enemy', kind: 'roach', x: 92.5, y: 22.0 },

    // --- BOSS 3: SLIVAN (NE Venom Basin) ---
    {
      side: 'enemy',
      kind: 'slivan',
      x: 110.0,
      y: 21.0,
      isBoss: true,
      clearGateId: 'gate_slivan',
      zoneTag: 'slivan_boss',
      label: 'Slivan · Eternal Mother',
    },

    // --- BOSS 4: ZURVAN, THE ANCIENT ONE (SE Ancient Shrine Platform) ---
    {
      side: 'enemy',
      kind: 'zurvan',
      x: 102.0,
      y: 50.5,
      isBoss: true,
      zoneTag: 'zurvan_boss',
      label: 'Zurvan · The Ancient One',
    },
  ];

  const relicsTotal = units.filter((u) => u.kind === 'xelnaga_relic').length;

  return {
    map,
    heroSpawn: { x: 13.5, y: 13.5 },
    gates,
    arenas,
    reinforcementZones,
    units,
    relicsTotal,
  };
}
