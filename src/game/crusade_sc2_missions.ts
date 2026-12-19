/**
 * 5 Handcrafted S-Tier StarCraft II -> Space Orc Crusade 5-Minute Port Missions (Indices 5..9).
 * Directly adapted (~70% scale-down) from:
 *  - 5 (Act 1B): Three Shrines of Gork       <- Temple of Unification (LotV #1, P3 Multi-Lock)
 *  - 6 (Act 2B): Da Great Scrap-Train Heist  <- The Great Train Robbery (WoL #7, P2 Rail Convoy)
 *  - 7 (Act 3B): Night of da Void-Squigs     <- Outbreak (WoL #8, P1 Day/Night Cycle)
 *  - 8 (Act 4B): Cryo-Foundry Raid           <- Harvest of Screams (HotS #11, P1 Cryo-Freeze)
 *  - 9 (Act 5B): Rak'Waaagh! (Pit of Krump)  <- Rak'Shir (LotV #9, P3 Duel Tug-of-War)
 *
 * Pure headless TypeScript — zero DOM/Canvas imports.
 */
import { createMap, fillRect, makeEnemyUnit, makePad, makeScrapNode } from './crusade_content';
import type {
  CrusadeBasePad,
  CrusadeCage,
  CrusadeConvoySystem,
  CrusadeDuelState,
  CrusadeLockShrine,
  CrusadeMissionBlueprint,
  CrusadeOutpost,
  CrusadePos,
  CrusadeScrapDrop,
  CrusadeScrapNode,
  CrusadeUnit,
  WorldCycleState,
} from './crusade_types';

type Vec2 = CrusadePos;

export function buildSc2PortMission(
  missionIndex: 5 | 6 | 7 | 8 | 9,
  tier: number,
  idRef: { nextId: number },
): CrusadeMissionBlueprint {
  const next = (): number => idRef.nextId++;

  // =========================================================================
  // MISSION 5 (Act 1B): THREE SHRINES OF GORK — Temple of Unification (P3)
  // Hold all 3 Celestial Scrap-Shrines simultaneously for 10s while NW & SE
  // Directorate Citadels actively contest & recapture undefended shrines!
  // =========================================================================
  if (missionIndex === 5) {
    const map = createMap(54, 44);
    fillRect(map, 0, 0, 54, 2, 'cliff');
    fillRect(map, 0, 42, 54, 2, 'cliff');
    fillRect(map, 0, 0, 2, 44, 'cliff');
    fillRect(map, 52, 0, 2, 44, 'cliff');

    // Glowing energy chasms splitting the 3 radiating lanes (SW -> W / C / E)
    fillRect(map, 16, 13, 5, 11, 'chasm');
    fillRect(map, 33, 13, 5, 11, 'chasm');
    fillRect(map, 20, 29, 8, 4, 'chasm');

    // 3 radiating temple roads from SW War-Camp toward W, C, and E Shrines
    fillRect(map, 8, 12, 4, 26, 'road'); // West lane -> W Shrine -> NW Citadel
    fillRect(map, 10, 21, 35, 3, 'road'); // Central cross-lane linking W, C, E Shrines
    fillRect(map, 10, 35, 34, 3, 'road'); // Southern lane -> SSW Outpost -> SE Citadel
    fillRect(map, 42, 10, 4, 27, 'road'); // Eastern lane -> E Shrine -> NE Bonus

    const campPos: Vec2 = { x: 9, y: 36 };
    const heroSpawn: Vec2 = { x: 12, y: 32 };

    const outposts: CrusadeOutpost[] = [
      {
        id: 1,
        name: 'SOUTH SHRINE OUTPOST',
        pos: { x: 24, y: 36 },
        dropPos: { x: 24, y: 33 },
        radius: 4.5,
        captured: false,
        healPulseTimer: 0,
      },
    ];

    const basePads: CrusadeBasePad[] = [
      makePad(next(), 0, { x: 6, y: 31 }, 'player', 'boyz_hut'),
      makePad(next(), 0, { x: 14, y: 39 }, 'player', 'empty'),
      makePad(next(), 0, { x: 6, y: 39 }, 'player', 'empty'),
      // SSW forward outpost sockets
      makePad(next(), 1, { x: 21, y: 39 }, 'neutral', 'empty'),
      makePad(next(), 1, { x: 27, y: 39 }, 'neutral', 'empty'),
    ];

    const scrapNodes: CrusadeScrapNode[] = [
      makeScrapNode(next(), 'SW LANDING NODE', { x: 14, y: 33 }, 'player', 5),
      makeScrapNode(next(), 'NORTH CAUSEWAY NODE', { x: 27, y: 11 }, 'neutral', 6),
      makeScrapNode(next(), 'NW CITADEL NODE', { x: 14, y: 7 }, 'enemy', 6),
      makeScrapNode(next(), 'SE CITADEL NODE', { x: 45, y: 32 }, 'enemy', 6),
    ];

    const lockShrines: CrusadeLockShrine[] = [
      {
        id: next(),
        name: 'WEST SHRINE OF GORK',
        pos: { x: 10, y: 21 },
        radius: 3.6,
        owner: 'neutral',
        captureProgress: 0,
        incomePerSec: 4,
      },
      {
        id: next(),
        name: 'CENTER SHRINE OF MORK',
        pos: { x: 27, y: 22 },
        radius: 3.6,
        owner: 'neutral',
        captureProgress: 0,
        incomePerSec: 4,
      },
      {
        id: next(),
        name: 'EAST SHRINE OF WAAAGH',
        pos: { x: 43, y: 22 },
        radius: 3.6,
        owner: 'enemy',
        captureProgress: -1,
        incomePerSec: 4,
      },
    ];

    const cages: CrusadeCage[] = [
      {
        id: next(),
        pos: { x: 27, y: 6 },
        hp: 140,
        maxHp: 140,
        freed: false,
        grantKind: 'buggy',
        grantCount: 1,
        label: 'SHRINE CACHE (+1 BUGGY)',
      },
    ];

    const scrapDrops: CrusadeScrapDrop[] = [
      { id: next(), pos: { x: 18, y: 36 }, amount: 30, age: 0 },
      { id: next(), pos: { x: 45, y: 7 }, amount: 90, age: 0 }, // NE Bonus loot!
    ];

    const units: CrusadeUnit[] = [
      // W Shrine light guards
      makeEnemyUnit(next(), 'tin_trooper', { x: 10, y: 19 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 12, y: 21 }, tier),
      // SSW Outpost guard
      makeEnemyUnit(next(), 'outpost_hq', { x: 24, y: 36 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 26, y: 35 }, tier),
      // C Shrine guards
      makeEnemyUnit(next(), 'shield_warden', { x: 27, y: 20 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 25, y: 22 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 29, y: 22 }, tier),
      // E Shrine guards
      makeEnemyUnit(next(), 'bunker', { x: 43, y: 20 }, tier),
      makeEnemyUnit(next(), 'shield_warden', { x: 41, y: 23 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 44, y: 24 }, tier),
      // NW Directorate Citadel
      makeEnemyUnit(next(), 'fortress_hq', { x: 9, y: 7 }, tier),
      makeEnemyUnit(next(), 'bunker', { x: 11, y: 11 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 8, y: 10 }, tier),
      // SE Directorate Citadel
      makeEnemyUnit(next(), 'staging_base', { x: 45, y: 36 }, tier),
      makeEnemyUnit(next(), 'bunker', { x: 41, y: 35 }, tier),
      makeEnemyUnit(next(), 'shield_warden', { x: 43, y: 33 }, tier),
      // NE Bonus Patrol ("Titanic Loot-Barge" escort)
      makeEnemyUnit(next(), 'siege_walker', { x: 43, y: 8 }, tier, { x: 35, y: 8 }),
      makeEnemyUnit(next(), 'recon_drone', { x: 41, y: 9 }, tier, { x: 34, y: 9 }),
    ];

    return {
      index: 5,
      id: 'sc2_temple_shrines',
      title: 'ACT 1B: THREE SHRINES OF GORK',
      subtitle: 'Temple of Unification — Capture & hold all 3 Celestial Shrines at once!',
      biome: 'void_crater',
      hasHq: true,
      aiEnabled: true,
      map,
      campPos,
      heroSpawn,
      objectiveSummary: 'Hold all 3 Celestial Shrines simultaneously for 10s (0/3)',
      enemyWaveOrigin: { x: 10, y: 10 },
      units,
      outposts,
      basePads,
      scrapNodes,
      cages,
      scrapDrops,
      lockShrines,
    };
  }

  // =========================================================================
  // MISSION 6 (Act 2B): DA GREAT SCRAP-TRAIN HEIST — Great Train Robbery (P2)
  // Two W->E rail tracks bracket your central War-Camp! Intercept 4 Armored
  // Scrap-Trains (fail if 2 escape) with fire-on-the-move Buggies & Hero!
  // =========================================================================
  if (missionIndex === 6) {
    const map = createMap(60, 42);
    fillRect(map, 0, 0, 60, 2, 'cliff');
    fillRect(map, 0, 40, 60, 2, 'cliff');
    fillRect(map, 0, 0, 2, 42, 'cliff');
    fillRect(map, 58, 0, 2, 42, 'cliff');

    // Top Track (y=8..10) and Bottom Track (y=32..34) — straight W->E rail highways!
    fillRect(map, 2, 8, 56, 3, 'road');
    fillRect(map, 2, 32, 56, 3, 'road');
    // Central cross-connectors from War-Camp to both tracks
    fillRect(map, 28, 11, 4, 21, 'road');
    fillRect(map, 14, 11, 3, 21, 'road');
    fillRect(map, 43, 11, 3, 21, 'road');

    // Industrial slag dividers flanking the central yard
    fillRect(map, 20, 15, 4, 3, 'wall');
    fillRect(map, 36, 15, 4, 3, 'wall');
    fillRect(map, 20, 24, 4, 3, 'wall');
    fillRect(map, 36, 24, 4, 3, 'wall');

    const campPos: Vec2 = { x: 30, y: 21 };
    const heroSpawn: Vec2 = { x: 30, y: 19 };

    const outposts: CrusadeOutpost[] = [
      {
        id: 1,
        name: 'NORTH RAIL OVERLOOK',
        pos: { x: 30, y: 6 },
        dropPos: { x: 30, y: 8 },
        radius: 4.2,
        captured: false,
        healPulseTimer: 0,
      },
    ];

    const basePads: CrusadeBasePad[] = [
      makePad(next(), 0, { x: 25, y: 21 }, 'player', 'boyz_hut'),
      makePad(next(), 0, { x: 35, y: 21 }, 'player', 'waaagh_totem'),
      makePad(next(), 0, { x: 26, y: 18 }, 'player', 'empty'),
      makePad(next(), 0, { x: 34, y: 24 }, 'player', 'empty'),
      // North Overlook Pad
      makePad(next(), 1, { x: 25, y: 5 }, 'neutral', 'empty'),
      makePad(next(), 1, { x: 35, y: 5 }, 'neutral', 'empty'),
    ];

    const scrapNodes: CrusadeScrapNode[] = [
      makeScrapNode(next(), 'CENTRAL RAIL YARD', { x: 18, y: 21 }, 'player', 5),
      makeScrapNode(next(), 'EAST SWITCHING NODE', { x: 42, y: 21 }, 'neutral', 6),
      makeScrapNode(next(), 'SOUTH SIDING NODE', { x: 30, y: 36 }, 'neutral', 6),
    ];

    // Abandoned Scrap Buggies (just like WoL's Abandoned Diamondbacks!)
    const cages: CrusadeCage[] = [
      {
        id: next(),
        pos: { x: 16, y: 15 },
        hp: 100,
        maxHp: 100,
        freed: false,
        grantKind: 'buggy',
        grantCount: 1,
        label: 'ABANDONED BUGGY #1',
      },
      {
        id: next(),
        pos: { x: 44, y: 26 },
        hp: 110,
        maxHp: 110,
        freed: false,
        grantKind: 'buggy',
        grantCount: 1,
        label: 'ABANDONED BUGGY #2',
      },
      {
        id: next(),
        pos: { x: 16, y: 36 },
        hp: 120,
        maxHp: 120,
        freed: false,
        grantKind: 'burna',
        grantCount: 2,
        label: 'DERAILED CAR (+2 BURNAS)',
      },
    ];

    const scrapDrops: CrusadeScrapDrop[] = [
      { id: next(), pos: { x: 23, y: 28 }, amount: 35, age: 0 },
      { id: next(), pos: { x: 38, y: 13 }, amount: 35, age: 0 },
      { id: next(), pos: { x: 48, y: 36 }, amount: 45, age: 0 },
    ];

    const units: CrusadeUnit[] = [
      // Western railhead depot (trains emerge from x=4)
      makeEnemyUnit(next(), 'outpost_hq', { x: 7, y: 21 }, tier),
      makeEnemyUnit(next(), 'bunker', { x: 10, y: 18 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 12, y: 22 }, tier),
      // Light rail-patrol guards
      makeEnemyUnit(next(), 'tin_trooper', { x: 42, y: 22 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 30, y: 36 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 30, y: 6 }, tier),
      makeEnemyUnit(next(), 'shield_warden', { x: 46, y: 14 }, tier),
    ];

    const convoySystem: CrusadeConvoySystem = {
      tracks: [
        // Track 0: North Rail (W -> E)
        [
          { x: 4, y: 9.5 },
          { x: 20, y: 9.5 },
          { x: 40, y: 9.5 },
          { x: 56, y: 9.5 },
        ],
        // Track 1: South Rail (W -> E)
        [
          { x: 4, y: 33.5 },
          { x: 20, y: 33.5 },
          { x: 40, y: 33.5 },
          { x: 56, y: 33.5 },
        ],
      ],
      schedule: [
        {
          spawnTime: 16,
          trackIndex: 1,
          label: 'SCRAP-TRAIN #1 (SOUTH)',
          hp: 460,
          speed: 1.45,
          scrapReward: 85,
          furyReward: 30,
          express: false,
          escorts: ['tin_trooper', 'tin_trooper'],
        },
        {
          spawnTime: 62,
          trackIndex: 0,
          label: 'SCRAP-TRAIN #2 (NORTH)',
          hp: 620,
          speed: 1.55,
          scrapReward: 95,
          furyReward: 35,
          express: false,
          escorts: ['shield_warden', 'tin_trooper', 'tin_trooper'],
          trackBunkerPos: { x: 32, y: 13 },
        },
        {
          spawnTime: 112,
          trackIndex: 1,
          label: 'EXPRESS TRAIN #3 (FAST!)',
          hp: 680,
          speed: 2.05,
          scrapReward: 110,
          furyReward: 40,
          express: true,
          escorts: ['tin_trooper', 'tin_trooper', 'recon_drone'],
          spawnsKillSquad: true,
        },
        {
          spawnTime: 164,
          trackIndex: 0,
          label: 'DREAD-TRAIN #4 (BOSS!)',
          hp: 860,
          speed: 1.5,
          scrapReward: 130,
          furyReward: 50,
          express: false,
          escorts: ['siege_walker', 'shield_warden', 'tin_trooper'],
        },
        {
          spawnTime: 215,
          trackIndex: 1,
          label: 'BACKUP EXPRESS #5',
          hp: 760,
          speed: 1.9,
          scrapReward: 120,
          furyReward: 45,
          express: true,
          escorts: ['shield_warden', 'tin_trooper', 'tin_trooper'],
        },
      ],
      nextScheduleIdx: 0,
      active: [],
      destroyedCount: 0,
      escapedCount: 0,
      targetDestroyed: 4,
      maxEscaped: 2,
    };

    return {
      index: 6,
      id: 'sc2_scrap_train',
      title: 'ACT 2B: DA GREAT SCRAP-TRAIN HEIST',
      subtitle: 'The Great Train Robbery — Smash 4 Armored Scrap-Trains before 2 escape!',
      biome: 'gilded_foundry',
      hasHq: true,
      aiEnabled: false,
      map,
      campPos,
      heroSpawn,
      objectiveSummary: 'Loot 4 Armored Scrap-Trains (0/4) — Do NOT let 2 escape!',
      enemyWaveOrigin: { x: 7, y: 21 },
      units,
      outposts,
      basePads,
      scrapNodes,
      cages,
      scrapDrops,
      convoySystem,
    };
  }

  // =========================================================================
  // MISSION 7 (Act 3B): NIGHT OF DA VOID-SQUIGS — Outbreak (P1 Day/Night)
  // Central fortress ringed by 12 Infested Void-Huts! 45s Day (raid & burn!)
  // / 35s Night (surviving Huts swarm your chokes; Night 2 breaks SW wall!).
  // =========================================================================
  if (missionIndex === 7) {
    const map = createMap(54, 44);
    fillRect(map, 0, 0, 54, 2, 'cliff');
    fillRect(map, 0, 42, 54, 2, 'cliff');
    fillRect(map, 0, 0, 2, 44, 'cliff');
    fillRect(map, 52, 0, 2, 44, 'cliff');

    // Ring-road encircling the central War-Camp plateau
    fillRect(map, 11, 9, 32, 3, 'road');
    fillRect(map, 11, 32, 32, 3, 'road');
    fillRect(map, 11, 9, 3, 26, 'road');
    fillRect(map, 40, 9, 3, 26, 'road');

    // Central plateau walls with 2 main entrances (NW & NE) + SW Barricade broken Night 2!
    fillRect(map, 19, 15, 16, 2, 'cliff'); // North wall (gap at x=21..23 NW & x=30..32 NE!)
    fillRect(map, 21, 15, 3, 2, 'road'); // NW ramp
    fillRect(map, 30, 15, 3, 2, 'road'); // NE ramp
    fillRect(map, 19, 28, 16, 2, 'cliff'); // South wall
    fillRect(map, 19, 17, 2, 11, 'cliff'); // West wall
    fillRect(map, 33, 17, 2, 11, 'cliff'); // East wall
    // SW Backdoor Barricade (wall tiles broken open on Night 2!)
    fillRect(map, 19, 24, 2, 3, 'wall');

    const campPos: Vec2 = { x: 27, y: 22 };
    const heroSpawn: Vec2 = { x: 27, y: 18 };

    const outposts: CrusadeOutpost[] = [];

    const basePads: CrusadeBasePad[] = [
      makePad(next(), 0, { x: 22, y: 18 }, 'player', 'scrap_turret'), // NW gate guard
      makePad(next(), 0, { x: 31, y: 18 }, 'player', 'boyz_hut'), // NE gate
      makePad(next(), 0, { x: 23, y: 25 }, 'player', 'waaagh_totem'),
      makePad(next(), 0, { x: 31, y: 25 }, 'player', 'empty'), // Open for 2nd Turret or Mek-Shop!
    ];

    const scrapNodes: CrusadeScrapNode[] = [
      makeScrapNode(next(), 'CENTRAL GENERATOR', { x: 27, y: 26 }, 'player', 6),
      makeScrapNode(next(), 'NE COLONY NODE', { x: 46, y: 7 }, 'neutral', 6),
      makeScrapNode(next(), 'SW COLONY NODE', { x: 7, y: 37 }, 'neutral', 6),
    ];

    const cages: CrusadeCage[] = [
      {
        id: next(),
        pos: { x: 27, y: 6 },
        hp: 120,
        maxHp: 120,
        freed: false,
        grantKind: 'burna',
        grantCount: 2,
        label: 'PYRO CACHE (+2 BURNAS)',
      },
    ];

    const scrapDrops: CrusadeScrapDrop[] = [
      { id: next(), pos: { x: 12, y: 16 }, amount: 35, age: 0 },
      { id: next(), pos: { x: 42, y: 28 }, amount: 35, age: 0 },
    ];

    // 12 Infested Void-Huts ringing all 4 colony districts (3 per quadrant!)
    const hutCoords: Vec2[] = [
      // NW District
      { x: 6, y: 6 },
      { x: 13, y: 6 },
      { x: 6, y: 15 },
      // NE District
      { x: 39, y: 6 },
      { x: 47, y: 13 },
      { x: 47, y: 21 },
      // SE District
      { x: 47, y: 31 },
      { x: 46, y: 38 },
      { x: 36, y: 38 },
      // SW District
      { x: 17, y: 38 },
      { x: 7, y: 32 },
      { x: 6, y: 24 },
    ];

    const units: CrusadeUnit[] = hutCoords.map((p) =>
      makeEnemyUnit(next(), 'infested_hut', p, tier),
    );
    // Add 2 roaming Void-Infestor Wardens + light perimeter brood
    units.push(
      makeEnemyUnit(next(), 'void_brood', { x: 9, y: 10 }, tier),
      makeEnemyUnit(next(), 'void_brood', { x: 44, y: 15 }, tier),
      makeEnemyUnit(next(), 'void_brood', { x: 43, y: 35 }, tier),
      makeEnemyUnit(next(), 'void_brood', { x: 11, y: 34 }, tier),
      makeEnemyUnit(next(), 'shield_warden', { x: 44, y: 36 }, tier),
      makeEnemyUnit(next(), 'shield_warden', { x: 9, y: 34 }, tier),
    );

    const worldCycle: WorldCycleState = {
      kind: 'day_night',
      phase: 'day',
      phaseTimer: 42,
      calmDuration: 45,
      activeDuration: 35,
      cycleCount: 0,
      spawnTickTimer: 0,
      barricadeBroken: false,
      barricadeRect: { x: 19, y: 24, w: 2, h: 3 },
    };

    return {
      index: 7,
      id: 'sc2_outbreak_night',
      title: 'ACT 3B: NIGHT OF DA VOID-SQUIGS',
      subtitle: 'Outbreak — Burn 12 Infested Huts by Day; hold your chokes by Night!',
      biome: 'void_crater',
      hasHq: true,
      aiEnabled: false,
      map,
      campPos,
      heroSpawn,
      objectiveSummary: 'DAY 1 — Burn all 12 Infested Void-Huts (0/12)!',
      enemyWaveOrigin: { x: 6, y: 6 },
      units,
      outposts,
      basePads,
      scrapNodes,
      cages,
      scrapDrops,
      worldCycle,
    };
  }

  // =========================================================================
  // MISSION 8 (Act 4B): CRYO-FOUNDRY RAID — Harvest of Screams (P1 Freeze)
  // Every 48s, an 18s Cryo-Coolant Freeze locks ALL Directorate units & Bunkers
  // solid while Red-Hot Space Orcs stay 100% active! Smash all 3 Coolant Spires!
  // =========================================================================
  if (missionIndex === 8) {
    const map = createMap(54, 44);
    fillRect(map, 0, 0, 54, 2, 'cliff');
    fillRect(map, 0, 42, 54, 2, 'cliff');
    fillRect(map, 0, 0, 2, 44, 'cliff');
    fillRect(map, 52, 0, 2, 44, 'cliff');

    // Diagonal cryo-ridge splitting SE/NE Orc half from NW/SW Directorate half (2 ramps: N-C & W-C)
    fillRect(map, 23, 14, 4, 15, 'cliff');
    fillRect(map, 27, 26, 4, 10, 'cliff');
    // Paved foundry highways through the 2 main ramps
    fillRect(map, 10, 9, 34, 3, 'road'); // North highway linking NW Spire <-> NE Outpost
    fillRect(map, 10, 34, 34, 3, 'road'); // South highway linking SW Spire <-> SE War-Camp
    fillRect(map, 40, 10, 4, 26, 'road'); // East lane SE War-Camp <-> NE Spire
    fillRect(map, 10, 10, 4, 26, 'road'); // West lane NW Spire <-> SW Spire

    const campPos: Vec2 = { x: 43, y: 35 };
    const heroSpawn: Vec2 = { x: 40, y: 31 };

    const outposts: CrusadeOutpost[] = [
      {
        id: 1,
        name: 'NE COOLANT SUB-STATION',
        pos: { x: 41, y: 15 },
        dropPos: { x: 41, y: 18 },
        radius: 4.5,
        captured: false,
        healPulseTimer: 0,
      },
    ];

    const basePads: CrusadeBasePad[] = [
      makePad(next(), 0, { x: 38, y: 38 }, 'player', 'boyz_hut'),
      makePad(next(), 0, { x: 47, y: 31 }, 'player', 'waaagh_totem'),
      makePad(next(), 0, { x: 37, y: 33 }, 'player', 'empty'),
      makePad(next(), 0, { x: 47, y: 38 }, 'player', 'empty'),
      // NE forward outpost sockets
      makePad(next(), 1, { x: 37, y: 15 }, 'neutral', 'empty'),
      makePad(next(), 1, { x: 46, y: 15 }, 'neutral', 'empty'),
    ];

    const scrapNodes: CrusadeScrapNode[] = [
      makeScrapNode(next(), 'SE REACTOR NODE', { x: 34, y: 36 }, 'player', 5),
      makeScrapNode(next(), 'NE EXPANSION NODE', { x: 45, y: 12 }, 'neutral', 6),
      makeScrapNode(next(), 'NW FOUNDRY NODE', { x: 16, y: 8 }, 'enemy', 6),
      makeScrapNode(next(), 'SW FOUNDRY NODE', { x: 16, y: 36 }, 'enemy', 6),
    ];

    const cages: CrusadeCage[] = [
      {
        id: next(),
        pos: { x: 27, y: 5 },
        hp: 140,
        maxHp: 140,
        freed: false,
        grantKind: 'meganob',
        grantCount: 1,
        label: 'FROST-VAULT (+1 MEGA-NOB)',
      },
    ];

    const scrapDrops: CrusadeScrapDrop[] = [
      { id: next(), pos: { x: 29, y: 5 }, amount: 45, age: 0 },
      { id: next(), pos: { x: 5, y: 22 }, amount: 65, age: 0 }, // Far-W Bonus Cache!
    ];

    const units: CrusadeUnit[] = [
      // Spire #1 (NE Outpost — lightest, fast first kill!)
      makeEnemyUnit(next(), 'coolant_spire', { x: 42, y: 7 }, tier),
      makeEnemyUnit(next(), 'bunker', { x: 41, y: 12 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 39, y: 10 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 44, y: 10 }, tier),
      // Spire #2 (NW Fortified Base — hard without Freeze!)
      makeEnemyUnit(next(), 'coolant_spire', { x: 8, y: 7 }, tier),
      makeEnemyUnit(next(), 'fortress_hq', { x: 13, y: 10 }, tier),
      makeEnemyUnit(next(), 'bunker', { x: 16, y: 12 }, tier),
      makeEnemyUnit(next(), 'siege_walker', { x: 11, y: 13 }, tier),
      makeEnemyUnit(next(), 'shield_warden', { x: 15, y: 9 }, tier),
      // Spire #3 (SW Fortified Base — hard without Freeze!)
      makeEnemyUnit(next(), 'coolant_spire', { x: 8, y: 36 }, tier),
      makeEnemyUnit(next(), 'staging_base', { x: 13, y: 33 }, tier),
      makeEnemyUnit(next(), 'bunker', { x: 17, y: 34 }, tier),
      makeEnemyUnit(next(), 'siege_walker', { x: 11, y: 31 }, tier),
      makeEnemyUnit(next(), 'shield_warden', { x: 16, y: 36 }, tier),
      makeEnemyUnit(next(), 'tin_trooper', { x: 20, y: 35 }, tier),
    ];

    const worldCycle: WorldCycleState = {
      kind: 'cryo_freeze',
      phase: 'clear',
      phaseTimer: 26, // First Cryo-Freeze hits early so players feel the hook!
      calmDuration: 46,
      activeDuration: 18,
      cycleCount: 0,
      spawnTickTimer: 0,
      barricadeBroken: false,
    };

    return {
      index: 8,
      id: 'sc2_cryo_raid',
      title: 'ACT 4B: CRYO-FOUNDRY RAID',
      subtitle: 'Harvest of Screams — Blitz 3 Coolant Spires while Flash-Freezes lock foes!',
      biome: 'gilded_foundry',
      hasHq: true,
      aiEnabled: true,
      map,
      campPos,
      heroSpawn,
      objectiveSummary: 'Smash all 3 Cryo-Coolant Spires (0/3) during Flash-Freeze windows!',
      enemyWaveOrigin: { x: 13, y: 11 },
      units,
      outposts,
      basePads,
      scrapNodes,
      cages,
      scrapDrops,
      worldCycle,
    };
  }

  // =========================================================================
  // MISSION 9 (Act 5B): RAK'WAAAGH! (PIT OF KRUMP) — Rak'Shir (P3 Duel)
  // Diagonal NW -> SE lava causeway! Stand your Warband near the War-God's
  // Avatar to shove the Gilded Arch-Warden into the SE Pit of Krump!
  // =========================================================================
  const map = createMap(54, 44);
  fillRect(map, 0, 0, 54, 2, 'cliff');
  fillRect(map, 0, 42, 54, 2, 'cliff');
  fillRect(map, 0, 0, 2, 44, 'cliff');
  fillRect(map, 52, 0, 2, 44, 'cliff');

  // Diagonal Path of Rak'Waaagh (NW Pit (11,10) -> SE Pit (43,35))
  for (let step = 0; step <= 32; step++) {
    const rx = Math.round(11 + (step / 32) * 32);
    const ry = Math.round(10 + (step / 32) * 25);
    fillRect(map, rx - 2, ry - 2, 5, 5, 'road');
  }
  // Flanking volcanic chasms framing the duel lane
  fillRect(map, 16, 26, 4, 5, 'chasm');
  fillRect(map, 34, 12, 4, 5, 'chasm');

  const campPos: Vec2 = { x: 7, y: 7 };
  const heroSpawn: Vec2 = { x: 12, y: 11 };

  const outposts: CrusadeOutpost[] = [
    {
      id: 1,
      name: 'NORTH DUEL OVERLOOK',
      pos: { x: 27, y: 12 },
      dropPos: { x: 27, y: 15 },
      radius: 4.5,
      captured: false,
      healPulseTimer: 0,
    },
    {
      id: 2,
      name: 'SOUTH DUEL OVERLOOK',
      pos: { x: 23, y: 31 },
      dropPos: { x: 23, y: 28 },
      radius: 4.5,
      captured: false,
      healPulseTimer: 0,
    },
  ];

  const basePads: CrusadeBasePad[] = [
    makePad(next(), 0, { x: 5, y: 12 }, 'player', 'boyz_hut'),
    makePad(next(), 0, { x: 12, y: 5 }, 'player', 'waaagh_totem'),
    makePad(next(), 0, { x: 16, y: 5 }, 'player', 'empty'),
    // Leapfrog Outpost Pads flanking the central trench!
    makePad(next(), 1, { x: 24, y: 9 }, 'neutral', 'empty'),
    makePad(next(), 1, { x: 30, y: 9 }, 'neutral', 'empty'),
    makePad(next(), 2, { x: 20, y: 34 }, 'neutral', 'empty'),
    makePad(next(), 2, { x: 26, y: 34 }, 'neutral', 'empty'),
  ];

  const scrapNodes: CrusadeScrapNode[] = [
    makeScrapNode(next(), 'NW ALTAR NODE', { x: 6, y: 17 }, 'player', 6),
    makeScrapNode(next(), 'NORTH TRENCH NODE', { x: 29, y: 7 }, 'neutral', 7),
    makeScrapNode(next(), 'SOUTH TRENCH NODE', { x: 16, y: 36 }, 'neutral', 7),
    makeScrapNode(next(), 'SE LOYALIST NODE', { x: 46, y: 23 }, 'enemy', 7),
  ];

  const cages: CrusadeCage[] = [
    {
      id: next(),
      pos: { x: 45, y: 7 },
      hp: 150,
      maxHp: 150,
      freed: false,
      grantKind: 'meganob',
      grantCount: 2,
      label: 'NE CHAMPION CAGE (+2 MEGA-NOBZ)',
    },
    {
      id: next(),
      pos: { x: 8, y: 36 },
      hp: 150,
      maxHp: 150,
      freed: false,
      grantKind: 'battlewagon',
      grantCount: 1,
      label: 'SW WAR-RIG CAGE (+1 WAGON)',
    },
  ];

  const scrapDrops: CrusadeScrapDrop[] = [
    { id: next(), pos: { x: 20, y: 19 }, amount: 40, age: 0 },
    { id: next(), pos: { x: 33, y: 27 }, amount: 45, age: 0 },
  ];

  const units: CrusadeUnit[] = [
    // Mid-trench initial skirmishers supporting the Gilded Arch-Warden
    makeEnemyUnit(next(), 'tin_trooper', { x: 27, y: 22 }, tier),
    makeEnemyUnit(next(), 'tin_trooper', { x: 29, y: 24 }, tier),
    makeEnemyUnit(next(), 'shield_warden', { x: 30, y: 23 }, tier),
    // Outpost guards
    makeEnemyUnit(next(), 'outpost_hq', { x: 27, y: 12 }, tier),
    makeEnemyUnit(next(), 'tin_trooper', { x: 29, y: 13 }, tier),
    makeEnemyUnit(next(), 'outpost_hq', { x: 23, y: 31 }, tier),
    makeEnemyUnit(next(), 'tin_trooper', { x: 21, y: 30 }, tier),
    // Eastern & SE Directorate Loyalist Bases
    makeEnemyUnit(next(), 'staging_base', { x: 44, y: 16 }, tier),
    makeEnemyUnit(next(), 'bunker', { x: 39, y: 19 }, tier),
    makeEnemyUnit(next(), 'siege_walker', { x: 41, y: 21 }, tier),
    makeEnemyUnit(next(), 'fortress_hq', { x: 45, y: 30 }, tier),
    makeEnemyUnit(next(), 'bunker', { x: 39, y: 31 }, tier),
    makeEnemyUnit(next(), 'siege_walker', { x: 41, y: 28 }, tier),
    makeEnemyUnit(next(), 'shield_warden', { x: 42, y: 33 }, tier),
  ];

  const duel: CrusadeDuelState = {
    startPos: { x: 11, y: 10 }, // NW Pit (loss)
    endPos: { x: 43, y: 35 }, // SE Pit (victory)
    progress: 0.42,
    pushRadius: 6.8,
    playerPower: 0,
    enemyPower: 0,
    checkpoint33Fired: false,
    checkpoint66Fired: false,
    waveTimer: 26,
  };

  return {
    index: 9,
    id: 'sc2_rak_waaagh',
    title: "ACT 5B: RAK'WAAAGH! (PIT OF KRUMP)",
    subtitle: "Rak'Shir — Crowd the War-God's Avatar to shove the Rival Boss into the SE Pit!",
    biome: 'volcanic_scrap',
    hasHq: true,
    aiEnabled: true,
    map,
    campPos,
    heroSpawn,
    objectiveSummary: "Stand near Da War-God's Avatar to shove the Rival into the SE Pit!",
    enemyWaveOrigin: { x: 44, y: 28 },
    units,
    outposts,
    basePads,
    scrapNodes,
    cages,
    scrapDrops,
    duel,
  };
}
