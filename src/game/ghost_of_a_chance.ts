/**
 * Authentic 96 x 64 SC2 "Ghost of a Chance" 3-section orbital platform complex,
 * modeled directly on `inspiration/wings-of-liberty/16-ghost-of-a-chance-map.jpg`
 * and `inspiration/wings-of-liberty/16-ghost-of-a-chance.wiki`:
 *
 * - Section 1 (Bottom-Left -> Mid-Left Platform, x=4..45, y=32..61):
 *   Nova + 6 Marines + 2 Medics -> Gate Control 1 -> Dominatable Siege Tank &
 *   2 Spectres -> Jorium Stockpile guarded by Hel's Angel (Viking) & 2 Battlecruisers
 *   (including Jackson's Revenge with Yamato Cannon!).
 * - Section 2 (Top-Left Platform, x=4..47, y=3..29):
 *   Solo Nova -> Dominate patrolling Raven to wipe LZ patrol -> Reinforcements drop
 *   (4 Reapers, 2 Siege Tanks, 1 Raven) -> Gate Control 2 + Bunker/Banshee ridge ->
 *   Nuke Silo #1 (+2 Nukes) + 3 Spectres (call Enemy Nukes!) -> Terrazine Tank.
 * - Section 3 (Right-Side Orbital Fortress, x=53..92, y=10..60):
 *   Nova + Air Wing (3 Vikings, 3 Banshees) -> Dominatable Siege Tank + Nuke Silo #2
 *   (+2 Nukes) -> Destructible Containment Debris unleashing a Dominatable Thor ->
 *   5 Spectres (10/10 total!) -> Psi-Indoctrinator Citadel!
 */
import type { GameMap, Terrain } from './map';
import type {
  MissionUnitKind,
  NukeSiloState,
  ReinforcementZoneState,
  SectionTransitionSpec,
  SecurityGateState,
  Vec2,
} from './mission_types';

export const GHOST_MAP_W = 96;
export const GHOST_MAP_H = 64;

export interface GhostUnitSpec {
  readonly side: 'player' | 'enemy';
  readonly kind: MissionUnitKind;
  readonly x: number;
  readonly y: number;
  readonly sectionIndex: number;
  readonly isSquad?: boolean;
  readonly patrol?: readonly Vec2[];
  readonly gateId?: string;
  readonly zoneTag?: string;
  readonly label?: string;
  readonly sieged?: boolean;
  readonly caged?: boolean;
}

export interface GhostOfAChanceLayout {
  readonly map: GameMap;
  readonly sections: readonly SectionTransitionSpec[];
  readonly gates: readonly SecurityGateState[];
  readonly silos: readonly NukeSiloState[];
  readonly reinforcementZones: readonly ReinforcementZoneState[];
  readonly units: readonly GhostUnitSpec[];
  readonly spectresTotal: number;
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

export function buildGhostOfAChanceLayout(): GhostOfAChanceLayout {
  const w = GHOST_MAP_W;
  const h = GHOST_MAP_H;
  // Deep orbital void (`water`) everywhere, carving the 3 distinct floating platform complexes!
  const tiles = new Array<Terrain>(w * h).fill('water');

  // =========================================================================
  // SECTION 1: Bottom-Left -> Mid-Left Platform (Jorium Stockpile, x=4..45, y=32..61)
  // =========================================================================
  // Marines landing deck (SW) & Nova infiltration spur (SE), divided by rock ridge until ramp
  paintRect(tiles, w, h, 5, 51, 25, 61, 'grass');
  paintRect(tiles, w, h, 22, 48, 34, 58, 'grass');
  paintRect(tiles, w, h, 16, 54, 17, 60, 'rock'); // Initial divider between Nova & Marines
  // Mid-Section 1 Bridge & Tank Plateau
  paintRect(tiles, w, h, 24, 38, 44, 48, 'grass');
  paintRect(tiles, w, h, 31, 46, 33, 47, 'rock'); // Cover bunker wall
  // Upper-Left Jorium Stockpile Octagonal Pad + Connecting Causeway
  paintRect(tiles, w, h, 7, 32, 22, 45, 'grass');
  paintRect(tiles, w, h, 21, 37, 25, 41, 'grass'); // Bridge from Tank Plateau to Jorium Pad
  paintRect(tiles, w, h, 19, 43, 21, 45, 'rock');

  // =========================================================================
  // SECTION 2: Top-Left Platform (Terrazine Tank, x=4..47, y=3..29)
  // =========================================================================
  // West Landing Zone & Raven Patrol Deck
  paintRect(tiles, w, h, 5, 17, 22, 28, 'grass');
  paintRect(tiles, w, h, 14, 24, 15, 27, 'rock'); // Cover pillar on LZ
  // Center Ridge, Gate 2 Choke & Bunker Approach
  paintRect(tiles, w, h, 15, 7, 25, 18, 'grass');
  paintRect(tiles, w, h, 24, 11, 35, 20, 'grass');
  // North Nuke Silo #1 Deck
  paintRect(tiles, w, h, 25, 3, 35, 11, 'grass');
  paintRect(tiles, w, h, 25, 11, 26, 11, 'rock');
  // East Terrazine Tank Reactor Plaza
  paintRect(tiles, w, h, 34, 7, 46, 22, 'grass');
  paintRect(tiles, w, h, 34, 18, 35, 20, 'rock');

  // =========================================================================
  // SECTION 3: Right-Side Orbital Fortress (Psi-Indoctrinator, x=53..92, y=10..60)
  // =========================================================================
  // SW Air-Wing Staging Pad
  paintRect(tiles, w, h, 54, 48, 67, 59, 'grass');
  // Central Siege Tank & Raven Spine
  paintRect(tiles, w, h, 59, 34, 81, 48, 'grass');
  paintRect(tiles, w, h, 62, 46, 63, 47, 'rock');
  // North Nuke Silo #2 Spur
  paintRect(tiles, w, h, 63, 21, 74, 34, 'grass');
  // SE Corridor & Caged Thor Containment Pen
  paintRect(tiles, w, h, 77, 43, 91, 58, 'grass');
  paintRect(tiles, w, h, 81, 47, 89, 48, 'rock'); // North wall of Thor pen
  paintRect(tiles, w, h, 81, 53, 82, 57, 'rock'); // West wall of Thor pen (entrance at y=49..52 blocked by debris!)
  // Grand NE Ramp & Psi-Indoctrinator Citadel Plaza
  paintBridge(tiles, w, h, 75, 35, 81, 28, 2.5);
  paintRect(tiles, w, h, 76, 11, 92, 30, 'grass');
  paintRect(tiles, w, h, 79, 25, 80, 26, 'rock');
  paintRect(tiles, w, h, 88, 25, 89, 26, 'rock');

  // Security Gates (laser-locked tiles that open to 'grass' when their Gate Control dies!)
  const gates: SecurityGateState[] = [
    {
      id: 'gate_1',
      name: 'Sector 1 Security Gate',
      sectionIndex: 0,
      tiles: [
        { x: 25, y: 47 },
        { x: 26, y: 47 },
        { x: 27, y: 47 },
        { x: 28, y: 47 },
        { x: 29, y: 47 },
        { x: 30, y: 47 },
      ],
      open: false,
    },
    {
      id: 'gate_2',
      name: 'Terrazine Vault Gate',
      sectionIndex: 1,
      tiles: [
        { x: 25, y: 12 },
        { x: 25, y: 13 },
        { x: 25, y: 14 },
        { x: 25, y: 15 },
        { x: 25, y: 16 },
        { x: 25, y: 17 },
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

  const sections: SectionTransitionSpec[] = [
    {
      sectionIndex: 0,
      name: 'Section 1 · Jorium Stockpile',
      objectiveLabel: 'DESTROY JORIUM STOCKPILE',
      heroSpawn: { x: 21, y: 57 },
      startSquad: [
        { kind: 'marine', dx: -12, dy: -2 },
        { kind: 'marine', dx: -10.5, dy: -2 },
        { kind: 'marine', dx: -12, dy: -0.5 },
        { kind: 'marine', dx: -10.5, dy: -0.5 },
        { kind: 'marine', dx: -9, dy: -1.5 },
        { kind: 'marine', dx: -9, dy: 0 },
        { kind: 'medic', dx: -11.5, dy: 1.0 },
        { kind: 'medic', dx: -9.8, dy: 1.0 },
      ],
      introBanner:
        'Section 1: Snipe (Q) infantry, Dominate (W) Siege Tanks/Battlecruisers, Order Squad (E)!',
    },
    {
      sectionIndex: 1,
      name: 'Section 2 · Terrazine Tank',
      objectiveLabel: 'DESTROY TERRAZINE TANK',
      heroSpawn: { x: 8.5, y: 24.5 },
      startSquad: [],
      introBanner:
        'Section 2: Dominate (W) the patrolling Raven to blind the patrol & clear the Landing Zone!',
    },
    {
      sectionIndex: 2,
      name: 'Section 3 · Psi-Indoctrinator',
      objectiveLabel: 'DESTROY PSI-INDOCTRINATOR',
      heroSpawn: { x: 58.5, y: 54.0 },
      startSquad: [
        { kind: 'viking', dx: 2.5, dy: -2.0 },
        { kind: 'viking', dx: 4.0, dy: -1.0 },
        { kind: 'viking', dx: 2.5, dy: 0.5 },
        { kind: 'banshee', dx: 0.5, dy: -2.2 },
        { kind: 'banshee', dx: 1.0, dy: 1.5 },
        { kind: 'banshee', dx: 3.5, dy: 2.0 },
      ],
      introBanner:
        'Section 3: Air Wing deployed! Snipe enemy Spectres before they Nuke your fleet, smash the Psi-Indoctrinator!',
    },
  ];

  const silos: NukeSiloState[] = [
    {
      id: 'silo_1',
      name: 'Terrazine Nuke Silo',
      x: 30.0,
      y: 6.5,
      sectionIndex: 1,
      charges: 2,
      captured: false,
    },
    {
      id: 'silo_2',
      name: 'Orbital Nuke Silo',
      x: 68.5,
      y: 25.0,
      sectionIndex: 2,
      charges: 2,
      captured: false,
    },
  ];

  const reinforcementZones: ReinforcementZoneState[] = [
    {
      id: 'sec2_lz',
      name: 'Section 2 Drop Zone',
      x: 11.0,
      y: 23.0,
      sectionIndex: 1,
      triggerTag: 'sec2_lz',
      units: [
        { kind: 'reaper', dx: -2.0, dy: -1.2 },
        { kind: 'reaper', dx: -0.5, dy: -1.5 },
        { kind: 'reaper', dx: -2.0, dy: 0.8 },
        { kind: 'reaper', dx: -0.5, dy: 1.0 },
        { kind: 'siege_tank', dx: 1.5, dy: -1.0 },
        { kind: 'siege_tank', dx: 1.5, dy: 1.2 },
        { kind: 'raven', dx: 0.0, dy: 0.0 },
      ],
      bannerText:
        '✦ Landing Zone secured! Reapers, 2 Siege Tanks & Raven dropped in (Order with E)!',
      triggered: false,
    },
  ];

  const units: GhostUnitSpec[] = [
    // =========================================================================
    // SECTION 1 UNITS (2 Spectres)
    // =========================================================================
    // Entry choke & Turret overlooking the ridge
    { side: 'enemy', kind: 'marine', x: 11.0, y: 52.5, sectionIndex: 0 },
    { side: 'enemy', kind: 'marine', x: 13.0, y: 52.5, sectionIndex: 0 },
    { side: 'enemy', kind: 'turret', x: 19.5, y: 52.0, sectionIndex: 0 },
    { side: 'enemy', kind: 'marine', x: 25.5, y: 53.5, sectionIndex: 0 },
    { side: 'enemy', kind: 'marine', x: 27.5, y: 52.5, sectionIndex: 0 },
    {
      side: 'enemy',
      kind: 'gate_control',
      x: 31.0,
      y: 50.0,
      sectionIndex: 0,
      gateId: 'gate_1',
      label: 'Gate Control 1',
    },

    // Tank Plateau (Dominate the Siege Tank! 2 Spectres here!)
    { side: 'enemy', kind: 'siege_tank', x: 31.5, y: 42.5, sectionIndex: 0, sieged: true },
    { side: 'enemy', kind: 'marine', x: 34.5, y: 44.0, sectionIndex: 0 },
    { side: 'enemy', kind: 'marine', x: 36.0, y: 42.5, sectionIndex: 0 },
    { side: 'enemy', kind: 'marauder', x: 35.0, y: 40.5, sectionIndex: 0 },
    {
      side: 'enemy',
      kind: 'raven',
      x: 39.5,
      y: 41.0,
      sectionIndex: 0,
      patrol: [
        { x: 27.5, y: 41.0 },
        { x: 41.0, y: 41.0 },
      ],
    },
    { side: 'enemy', kind: 'spectre', x: 40.0, y: 44.5, sectionIndex: 0 },
    { side: 'enemy', kind: 'spectre', x: 41.5, y: 42.0, sectionIndex: 0 },

    // Jorium Stockpile Pad: Hel's Angel (Viking), 2 Battlecruisers (Jackson's Revenge!), Turrets
    { side: 'enemy', kind: 'turret', x: 19.5, y: 35.5, sectionIndex: 0 },
    { side: 'enemy', kind: 'turret', x: 19.5, y: 42.0, sectionIndex: 0 },
    { side: 'enemy', kind: 'viking', x: 20.5, y: 38.8, sectionIndex: 0, label: "Hel's Angel" },
    {
      side: 'enemy',
      kind: 'battlecruiser',
      x: 15.5,
      y: 35.0,
      sectionIndex: 0,
      label: "Jackson's Revenge",
    },
    { side: 'enemy', kind: 'battlecruiser', x: 11.5, y: 41.5, sectionIndex: 0 },
    { side: 'enemy', kind: 'marine', x: 14.5, y: 39.5, sectionIndex: 0 },
    {
      side: 'enemy',
      kind: 'objective_reactor',
      x: 12.5,
      y: 37.5,
      sectionIndex: 0,
      label: 'Jorium Stockpile',
    },

    // =========================================================================
    // SECTION 2 UNITS (3 Spectres)
    // =========================================================================
    // LZ Patrol (Dominate Raven -> clear Marines -> drops Reapers, Siege Tanks & Raven!)
    {
      side: 'enemy',
      kind: 'raven',
      x: 17.5,
      y: 22.0,
      sectionIndex: 1,
      zoneTag: 'sec2_lz',
      patrol: [
        { x: 12.5, y: 21.5 },
        { x: 19.5, y: 21.5 },
      ],
    },
    { side: 'enemy', kind: 'marine', x: 16.5, y: 23.0, sectionIndex: 1, zoneTag: 'sec2_lz' },
    { side: 'enemy', kind: 'marine', x: 18.0, y: 24.0, sectionIndex: 1, zoneTag: 'sec2_lz' },
    { side: 'enemy', kind: 'marine', x: 17.0, y: 20.5, sectionIndex: 1, zoneTag: 'sec2_lz' },
    { side: 'enemy', kind: 'marauder', x: 19.0, y: 22.5, sectionIndex: 1, zoneTag: 'sec2_lz' },

    // Ridge, Bunker, Banshee & Gate Control 2
    { side: 'enemy', kind: 'turret', x: 20.5, y: 15.5, sectionIndex: 1 },
    { side: 'enemy', kind: 'bunker', x: 19.0, y: 13.0, sectionIndex: 1 },
    { side: 'enemy', kind: 'siege_tank', x: 22.0, y: 10.5, sectionIndex: 1, sieged: true },
    { side: 'enemy', kind: 'banshee', x: 18.0, y: 9.5, sectionIndex: 1 },
    { side: 'enemy', kind: 'spectre', x: 23.0, y: 16.5, sectionIndex: 1 },
    {
      side: 'enemy',
      kind: 'gate_control',
      x: 22.5,
      y: 8.5,
      sectionIndex: 1,
      gateId: 'gate_2',
      label: 'Gate Control 2',
    },

    // Nuke Silo #1 Guard Post
    { side: 'enemy', kind: 'turret', x: 28.5, y: 8.5, sectionIndex: 1 },
    { side: 'enemy', kind: 'marine', x: 31.5, y: 8.0, sectionIndex: 1 },
    { side: 'enemy', kind: 'spectre', x: 30.5, y: 10.5, sectionIndex: 1 },

    // Terrazine Tank Plaza (East)
    { side: 'enemy', kind: 'turret', x: 36.5, y: 11.0, sectionIndex: 1 },
    { side: 'enemy', kind: 'turret', x: 37.5, y: 18.5, sectionIndex: 1 },
    { side: 'enemy', kind: 'bunker', x: 37.0, y: 14.5, sectionIndex: 1 },
    { side: 'enemy', kind: 'siege_tank', x: 42.5, y: 18.0, sectionIndex: 1, sieged: true },
    { side: 'enemy', kind: 'marine', x: 40.0, y: 12.0, sectionIndex: 1 },
    { side: 'enemy', kind: 'spectre', x: 39.0, y: 16.5, sectionIndex: 1 },
    {
      side: 'enemy',
      kind: 'objective_reactor',
      x: 42.0,
      y: 13.5,
      sectionIndex: 1,
      label: 'Terrazine Tank',
    },

    // =========================================================================
    // SECTION 3 UNITS (5 Spectres -> 10/10 total!)
    // =========================================================================
    // Central Siege Tank Plateau (Dominate first Tank to duel enemy Tank & clear!)
    { side: 'enemy', kind: 'marine', x: 63.0, y: 45.0, sectionIndex: 2 },
    { side: 'enemy', kind: 'siege_tank', x: 65.5, y: 42.5, sectionIndex: 2, sieged: true },
    { side: 'enemy', kind: 'siege_tank', x: 74.5, y: 41.5, sectionIndex: 2, sieged: true },
    { side: 'enemy', kind: 'turret', x: 71.5, y: 38.0, sectionIndex: 2 },
    { side: 'enemy', kind: 'spectre', x: 70.5, y: 44.5, sectionIndex: 2 },
    { side: 'enemy', kind: 'spectre', x: 78.5, y: 38.5, sectionIndex: 2 },
    {
      side: 'enemy',
      kind: 'raven',
      x: 75.0,
      y: 36.0,
      sectionIndex: 2,
      patrol: [
        { x: 64.0, y: 36.5 },
        { x: 80.0, y: 36.5 },
      ],
    },

    // Northern Nuke Silo #2 Spur
    { side: 'enemy', kind: 'turret', x: 67.0, y: 29.5, sectionIndex: 2 },
    { side: 'enemy', kind: 'marine', x: 69.5, y: 28.0, sectionIndex: 2 },
    { side: 'enemy', kind: 'spectre', x: 66.5, y: 26.5, sectionIndex: 2 },

    // SE Corridor: War Pigs + Destructible Containment Debris + Caged Thor!
    { side: 'enemy', kind: 'marine', x: 79.5, y: 46.0, sectionIndex: 2 },
    { side: 'enemy', kind: 'marauder', x: 79.5, y: 50.0, sectionIndex: 2 },
    { side: 'enemy', kind: 'marauder', x: 79.5, y: 52.0, sectionIndex: 2 },
    {
      side: 'enemy',
      kind: 'debris',
      x: 82.0,
      y: 50.5,
      sectionIndex: 2,
      zoneTag: 'caged_thor',
      label: 'Containment Debris',
    },
    {
      side: 'enemy',
      kind: 'thor',
      x: 87.5,
      y: 53.0,
      sectionIndex: 2,
      zoneTag: 'caged_thor',
      caged: true,
      label: 'Caged Thor',
    },

    // NE Psi-Indoctrinator Citadel Finale (2 final Spectres -> 10/10!)
    { side: 'enemy', kind: 'turret', x: 80.5, y: 24.5, sectionIndex: 2 },
    { side: 'enemy', kind: 'turret', x: 88.5, y: 23.0, sectionIndex: 2 },
    { side: 'enemy', kind: 'bunker', x: 82.0, y: 21.5, sectionIndex: 2 },
    { side: 'enemy', kind: 'siege_tank', x: 88.0, y: 17.0, sectionIndex: 2, sieged: true },
    { side: 'enemy', kind: 'battlecruiser', x: 85.0, y: 14.5, sectionIndex: 2 },
    { side: 'enemy', kind: 'spectre', x: 81.5, y: 17.5, sectionIndex: 2 },
    { side: 'enemy', kind: 'spectre', x: 87.0, y: 21.0, sectionIndex: 2 },
    {
      side: 'enemy',
      kind: 'objective_reactor',
      x: 85.0,
      y: 18.0,
      sectionIndex: 2,
      label: 'Psi-Indoctrinator',
    },
  ];

  const spectresTotal = units.filter((u) => u.kind === 'spectre').length;

  return {
    map,
    sections,
    gates,
    silos,
    reinforcementZones,
    units,
    spectresTotal,
  };
}
