/**
 * All 16 handcrafted Beach-Boys-punned stages across 4 Tiers for BREACH BOYZ.
 * Every stage guarantees valid floor seating, destructible puzzle topology,
 * clear objective Reactor Core(s) (or Stage 16 Void-Maw Boss), and optional Loot Crates.
 */
import {
  MAT_GLASS,
  MAT_LAVA,
  MAT_REINFORCED,
  MAT_SOFT,
  MAT_STEEL,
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
    tagline: 'Molten tubes, rusty cliffs & big booms.',
  },
  {
    id: 2,
    name: 'Kokomo Foundry',
    theme: 'foundry',
    tagline: 'Laser gates, Klona-Vats & Shield Wardens.',
  },
  {
    id: 3,
    name: 'Iron Citadel',
    theme: 'citadel',
    tagline: 'Momentum Tellyportas & Siege Walkers.',
  },
  {
    id: 4,
    name: 'Void-Maw Reef',
    theme: 'void_maw',
    tagline: 'Acid caverns, stalactites & the Leviathan.',
  },
];

function rect(x: number, y: number, w: number, h: number, mat: TerrainShape['mat']): TerrainShape {
  return { kind: 'rect', x, y, w, h, mat };
}

function slope(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickness: number,
  mat: TerrainShape['mat'],
): TerrainShape {
  return { kind: 'slope', x0, y0, x1, y1, thickness, mat };
}

export const STAGES: readonly StageSpec[] = [
  // =========================================================================
  // TIER 1 — SURFIN' SCRAPYARD (S1–S4)
  // =========================================================================
  {
    id: 1,
    tier: 1,
    stageInTier: 1,
    tierName: "Surfin' Scrapyard",
    name: "Wouldn't It Be Breached?",
    subtitle: 'Lava trench + cliff bunker',
    theme: 'scrapyard',
    width: 600,
    height: 280,
    dropPod: { x: 64, y: 210, dir: 1 },
    totalOrcs: 20,
    spawnInterval: 1.35,
    parSurvivors: 12,
    parTimeSec: 55,
    toys: { rokkit: 6, bazooka: 3, squig: 2, burna: 2, junk_pour: 4, purple: 0 },
    wargodTip: 'DRAG ON A BOY TO ROKKIT OVER DA LAVA — OR DROP A HOT-ROD JUNK-POUR TO PLUG IT!!',
    terrain: [
      // Left starting shelf
      rect(0, 210, 215, 70, MAT_SOFT),
      rect(0, 248, 215, 32, MAT_STEEL),
      // Molten lava trench (66px wide, high molten surface so 1 Orbital Junk-Pour bridges it cleanly!)
      rect(215, 224, 66, 56, MAT_LAVA),
      // Mid approach bank + destructible scrap wall
      rect(281, 206, 134, 74, MAT_SOFT),
      rect(281, 250, 319, 30, MAT_STEEL),
      rect(355, 152, 24, 54, MAT_SOFT),
      // Upper catwalk holding a risky Loot Crate (kept clear of lava drop lane!)
      rect(282, 124, 72, 12, MAT_STEEL),
      // Right Reactor bunker terrace (smooth 6px step-up!)
      rect(415, 200, 185, 52, MAT_SOFT),
      rect(455, 136, 118, 12, MAT_GLASS),
      rect(455, 148, 16, 52, MAT_SOFT),
      rect(558, 136, 16, 64, MAT_STEEL),
    ],
    enemies: [
      { kind: 'trooper', x: 396, y: 206, dir: -1, patrolMinX: 386, patrolMaxX: 410 },
      { kind: 'trooper', x: 488, y: 200, dir: -1, patrolMinX: 476, patrolMaxX: 506 },
      { kind: 'reactor_core', x: 528, y: 200, dir: -1, hp: 100 },
    ],
    contraptions: [{ kind: 'loot_crate', x: 318, y: 124, rewardToy: 'rokkit', rewardCount: 2 }],
  },

  {
    id: 2,
    tier: 1,
    stageInTier: 2,
    tierName: "Surfin' Scrapyard",
    name: 'I Get Burna-Round',
    subtitle: 'Stacked walls & Squig breach',
    theme: 'scrapyard',
    width: 620,
    height: 280,
    dropPod: { x: 56, y: 215, dir: 1 },
    totalOrcs: 22,
    spawnInterval: 1.3,
    parSurvivors: 13,
    parTimeSec: 60,
    toys: { rokkit: 3, bazooka: 2, squig: 4, burna: 5, junk_pour: 2, purple: 0 },
    wargodTip:
      'TAP BURNA TO TORCH THRU SOFT SCRAP WALLS — TAP SQUIG TO BREACH DA REINFORCED BULKHEAD!!',
    terrain: [
      rect(0, 215, 620, 35, MAT_SOFT),
      rect(0, 250, 620, 30, MAT_STEEL),
      // Wall 1 (thick soft scrap)
      rect(180, 120, 34, 95, MAT_SOFT),
      rect(180, 108, 34, 12, MAT_STEEL),
      // Wall 2 (soft scrap + trooper gallery)
      rect(310, 120, 34, 95, MAT_SOFT),
      rect(214, 152, 96, 12, MAT_SOFT),
      // Wall 3 (Reinforced bulkhead protecting Reactor!)
      rect(445, 118, 28, 97, MAT_REINFORCED),
      rect(445, 106, 155, 12, MAT_STEEL),
      // Upper crate ledge
      rect(352, 134, 72, 12, MAT_SOFT),
    ],
    enemies: [
      { kind: 'trooper', x: 262, y: 215, dir: -1, patrolMinX: 230, patrolMaxX: 295 },
      { kind: 'trooper', x: 265, y: 152, dir: -1, patrolMinX: 225, patrolMaxX: 296 },
      { kind: 'trooper', x: 395, y: 215, dir: -1, patrolMinX: 358, patrolMaxX: 432 },
      { kind: 'reactor_core', x: 538, y: 215, dir: -1, hp: 110 },
    ],
    contraptions: [{ kind: 'loot_crate', x: 388, y: 134, rewardToy: 'squig', rewardCount: 2 }],
  },

  {
    id: 3,
    tier: 1,
    stageInTier: 3,
    tierName: "Surfin' Scrapyard",
    name: 'Catch a Shockwave',
    subtitle: 'High pillbox & rocket-jumping',
    theme: 'scrapyard',
    width: 620,
    height: 280,
    dropPod: { x: 60, y: 225, dir: 1 },
    totalOrcs: 22,
    spawnInterval: 1.3,
    parSurvivors: 13,
    parTimeSec: 65,
    toys: { rokkit: 3, bazooka: 7, squig: 2, burna: 2, junk_pour: 3, purple: 0 },
    wargodTip:
      'FIRE BAZOOKA AT DA CLIFF BUNKER — OR BLAST NEXT TO YOUR BOYZ TO ROCKET-JUMP UP LEDGES!!',
    terrain: [
      rect(0, 225, 270, 55, MAT_SOFT),
      rect(0, 254, 620, 26, MAT_STEEL),
      // Stepped volcanic cliffs
      rect(270, 180, 120, 74, MAT_SOFT),
      rect(390, 136, 230, 118, MAT_SOFT),
      // Reinforced pillbox shield wall
      rect(384, 96, 18, 40, MAT_REINFORCED),
      // Lower rubble tunnel option
      rect(220, 178, 50, 10, MAT_SOFT),
      // Skylight over core
      rect(470, 78, 120, 10, MAT_GLASS),
    ],
    enemies: [
      { kind: 'bunker', x: 332, y: 180, dir: -1, hp: 95 },
      { kind: 'trooper', x: 438, y: 136, dir: -1, patrolMinX: 414, patrolMaxX: 472 },
      { kind: 'laser_turret', x: 492, y: 136, dir: -1 },
      { kind: 'reactor_core', x: 552, y: 136, dir: -1, hp: 115 },
    ],
    contraptions: [
      { kind: 'jump_pad', x: 245, y: 225, vx: 82, vy: -185 },
      { kind: 'loot_crate', x: 335, y: 116, rewardToy: 'bazooka', rewardCount: 2 },
    ],
  },

  {
    id: 4,
    tier: 1,
    stageInTier: 4,
    tierName: "Surfin' Scrapyard",
    name: 'Scrapyard U.S.A.',
    subtitle: 'Full Tier 1 fortress exam',
    theme: 'scrapyard',
    width: 680,
    height: 280,
    dropPod: { x: 56, y: 196, dir: 1 },
    totalOrcs: 25,
    spawnInterval: 1.25,
    parSurvivors: 14,
    parTimeSec: 75,
    toys: { rokkit: 5, bazooka: 5, squig: 3, burna: 3, junk_pour: 4, purple: 0 },
    wargodTip: 'ALL FIVE SCRAPYARD TOYS LIVE!! PLUG DA LAVA, BREACH DA BUNKERS & KRUMP DA CORE!!',
    terrain: [
      rect(0, 196, 175, 84, MAT_SOFT),
      rect(0, 254, 175, 26, MAT_STEEL),
      // Lava chasm 1 (bridgeable with 1 Orbital Junk-Pour or Rokkit leap!)
      rect(175, 210, 68, 70, MAT_LAVA),
      // Mid scrap fort
      rect(243, 192, 177, 62, MAT_SOFT),
      rect(250, 254, 430, 26, MAT_STEEL),
      rect(318, 128, 26, 60, MAT_SOFT),
      rect(318, 118, 102, 10, MAT_GLASS),
      // Upper catwalk
      rect(225, 102, 85, 10, MAT_STEEL),
      // Reinforced inner wall
      rect(438, 114, 26, 74, MAT_REINFORCED),
      // Core bastion
      rect(420, 188, 260, 66, MAT_SOFT),
      rect(520, 102, 140, 12, MAT_STEEL),
      slope(464, 188, 520, 152, 16, MAT_SOFT),
    ],
    enemies: [
      { kind: 'trooper', x: 286, y: 188, dir: -1, patrolMinX: 262, patrolMaxX: 310 },
      { kind: 'bunker', x: 382, y: 188, dir: -1, hp: 105 },
      { kind: 'trooper', x: 515, y: 188, dir: -1, patrolMinX: 480, patrolMaxX: 545 },
      { kind: 'laser_turret', x: 562, y: 188, dir: -1 },
      { kind: 'reactor_core', x: 618, y: 188, dir: -1, hp: 130 },
    ],
    contraptions: [
      { kind: 'loot_crate', x: 266, y: 102, rewardToy: 'bazooka', rewardCount: 2 },
      { kind: 'loot_crate', x: 550, y: 102, rewardToy: 'squig', rewardCount: 1 },
    ],
  },

  // =========================================================================
  // TIER 2 — KOKOMO FOUNDRY (S5–S8)
  // =========================================================================
  {
    id: 5,
    tier: 2,
    stageInTier: 1,
    tierName: 'Kokomo Foundry',
    name: 'Purple Vibrations',
    subtitle: 'Laser Gates & sneaky war-paint',
    theme: 'foundry',
    width: 640,
    height: 280,
    dropPod: { x: 58, y: 215, dir: 1 },
    totalOrcs: 24,
    spawnInterval: 1.3,
    parSurvivors: 14,
    parTimeSec: 65,
    toys: { rokkit: 4, bazooka: 3, squig: 2, burna: 2, junk_pour: 2, purple: 6 },
    wargodTip:
      'SPLASH PURPLE PAINT ON BOYZ SO LASER GATES & TURRETS CAN’T SEE ’EM — SMASH DA POWER SWITCH!!',
    terrain: [
      rect(0, 215, 640, 35, MAT_REINFORCED),
      rect(0, 250, 640, 30, MAT_STEEL),
      // Steel roof corridor forcing passage through Laser Gate
      rect(185, 130, 390, 16, MAT_STEEL),
      // Soft partition before Reactor
      rect(425, 146, 26, 69, MAT_SOFT),
      // Upper catwalk with bonus loot
      rect(260, 86, 120, 12, MAT_STEEL),
    ],
    enemies: [
      { kind: 'laser_turret', x: 295, y: 215, dir: -1 },
      { kind: 'power_switch', x: 356, y: 215, dir: -1, linkId: 'G1' },
      { kind: 'trooper', x: 400, y: 215, dir: -1, patrolMinX: 374, patrolMaxX: 418 },
      { kind: 'laser_turret', x: 495, y: 215, dir: -1 },
      { kind: 'reactor_core', x: 568, y: 215, dir: -1, hp: 120 },
    ],
    contraptions: [
      { kind: 'laser_gate', x: 230, y: 215, height: 69, linkId: 'G1' },
      { kind: 'loot_crate', x: 320, y: 86, rewardToy: 'purple', rewardCount: 2 },
    ],
  },

  {
    id: 6,
    tier: 2,
    stageInTier: 2,
    tierName: 'Kokomo Foundry',
    name: 'Klone Around',
    subtitle: 'Mad-Doc Klona-Vat mayhem',
    theme: 'foundry',
    width: 640,
    height: 280,
    dropPod: { x: 54, y: 216, dir: 1 },
    totalOrcs: 20,
    spawnInterval: 1.4,
    parSurvivors: 14,
    parTimeSec: 65,
    toys: { rokkit: 4, bazooka: 3, squig: 3, burna: 3, junk_pour: 2, purple: 2 },
    wargodTip:
      'PRIME A SQUIG-BOMBER OR BURNA RIGHT BEFORE DA KLONA-VAT TO DOUBLE DA EXPLOSIVE BOYZ!!',
    terrain: [
      rect(0, 216, 640, 34, MAT_SOFT),
      rect(0, 250, 640, 30, MAT_STEEL),
      // Double Reinforced bulkhead wall
      rect(318, 120, 28, 96, MAT_REINFORCED),
      rect(374, 120, 28, 96, MAT_REINFORCED),
      rect(318, 108, 290, 12, MAT_STEEL),
      // Upper glass shaft
      rect(445, 108, 66, 12, MAT_GLASS),
    ],
    enemies: [
      { kind: 'trooper', x: 358, y: 216, dir: -1, patrolMinX: 350, patrolMaxX: 368 },
      { kind: 'bunker', x: 472, y: 216, dir: -1, hp: 110 },
      { kind: 'reactor_core', x: 566, y: 216, dir: -1, hp: 130 },
    ],
    contraptions: [
      { kind: 'klona_vat', x: 224, y: 216 },
      { kind: 'loot_crate', x: 478, y: 92, rewardToy: 'squig', rewardCount: 2 },
    ],
  },

  {
    id: 7,
    tier: 2,
    stageInTier: 3,
    tierName: 'Kokomo Foundry',
    name: "Don't Worry, Shield-Boy",
    subtitle: 'Flank or roast Shield Wardens',
    theme: 'foundry',
    width: 640,
    height: 280,
    dropPod: { x: 54, y: 212, dir: 1 },
    totalOrcs: 24,
    spawnInterval: 1.3,
    parSurvivors: 13,
    parTimeSec: 70,
    toys: { rokkit: 5, bazooka: 3, squig: 2, burna: 5, junk_pour: 4, purple: 2 },
    wargodTip:
      'SHIELD WARDENS BOUNCE FRONTAL CHOPPAS! ROAST ’EM WITH BURNA, FLANK BY ROKKIT, OR SQUISH FROM ORBIT!!',
    terrain: [
      rect(0, 212, 640, 38, MAT_SOFT),
      rect(0, 250, 640, 30, MAT_STEEL),
      // Foundry skylight gallery above Wardens
      rect(180, 126, 260, 12, MAT_GLASS),
      rect(164, 126, 16, 40, MAT_STEEL),
      rect(440, 126, 16, 40, MAT_STEEL),
      // Core chamber wall
      rect(470, 140, 24, 72, MAT_SOFT),
    ],
    enemies: [
      { kind: 'warden', x: 248, y: 212, dir: -1, patrolMinX: 215, patrolMaxX: 282 },
      { kind: 'warden', x: 365, y: 212, dir: -1, patrolMinX: 330, patrolMaxX: 400 },
      { kind: 'trooper', x: 432, y: 212, dir: -1, patrolMinX: 412, patrolMaxX: 454 },
      { kind: 'reactor_core', x: 562, y: 212, dir: -1, hp: 130 },
    ],
    contraptions: [{ kind: 'loot_crate', x: 308, y: 126, rewardToy: 'junk_pour', rewardCount: 2 }],
  },

  {
    id: 8,
    tier: 2,
    stageInTier: 4,
    tierName: 'Kokomo Foundry',
    name: 'Little Deuce Foundry',
    subtitle: 'Twin Cores in iron cathedral',
    theme: 'foundry',
    width: 700,
    height: 290,
    dropPod: { x: 58, y: 224, dir: 1 },
    totalOrcs: 28,
    spawnInterval: 1.25,
    parSurvivors: 15,
    parTimeSec: 85,
    toys: { rokkit: 6, bazooka: 5, squig: 4, burna: 4, junk_pour: 3, purple: 5 },
    wargodTip: 'TWO REACTOR CORES!! USE PURPLE PAINT + KLONA-VAT TO SPLIT YOUR HORDE HIGH & LOW!!',
    terrain: [
      rect(0, 224, 700, 36, MAT_SOFT),
      rect(0, 260, 700, 30, MAT_STEEL),
      // Upper foundry deck (Core 1)
      rect(240, 134, 420, 16, MAT_STEEL),
      rect(410, 76, 22, 58, MAT_SOFT),
      // Lower corridor bulkhead (Core 2)
      rect(440, 150, 26, 74, MAT_REINFORCED),
      // Ramp up from mid deck
      slope(160, 224, 244, 146, 14, MAT_SOFT),
    ],
    enemies: [
      { kind: 'warden', x: 332, y: 224, dir: -1, patrolMinX: 300, patrolMaxX: 365 },
      { kind: 'power_switch', x: 392, y: 224, dir: -1, linkId: 'F8' },
      { kind: 'laser_turret', x: 356, y: 134, dir: -1 },
      { kind: 'trooper', x: 505, y: 134, dir: -1, patrolMinX: 465, patrolMaxX: 545 },
      { kind: 'reactor_core', x: 604, y: 134, dir: -1, hp: 115 },
      { kind: 'reactor_core', x: 604, y: 224, dir: -1, hp: 115 },
    ],
    contraptions: [
      { kind: 'klona_vat', x: 132, y: 224 },
      { kind: 'laser_gate', x: 284, y: 224, height: 74, linkId: 'F8' },
      { kind: 'loot_crate', x: 486, y: 224, rewardToy: 'bazooka', rewardCount: 2 },
    ],
  },

  // =========================================================================
  // TIER 3 — IRON CITADEL (S9–S12)
  // =========================================================================
  {
    id: 9,
    tier: 3,
    stageInTier: 1,
    tierName: 'Iron Citadel',
    name: 'Fun, Fun, Tellyporta',
    subtitle: 'Momentum portals & glass dome',
    theme: 'citadel',
    width: 660,
    height: 280,
    dropPod: { x: 56, y: 215, dir: 1 },
    totalOrcs: 24,
    spawnInterval: 1.3,
    parSurvivors: 14,
    parTimeSec: 65,
    toys: { rokkit: 7, bazooka: 4, squig: 3, burna: 2, junk_pour: 2, purple: 2 },
    wargodTip: 'ROKKIT STRAIGHT INTO TELLYPORTA A TO BLAST OUT PORTAL B THRU DA GLASS VAULT!!',
    terrain: [
      rect(0, 215, 290, 65, MAT_SOFT),
      rect(0, 250, 660, 30, MAT_STEEL),
      // Massive indestructible Citadel divider wall
      rect(290, 80, 26, 170, MAT_STEEL),
      // Portal B exit perch + glass dome over Reactor vault
      rect(316, 130, 86, 14, MAT_STEEL),
      rect(402, 130, 210, 14, MAT_GLASS),
      rect(316, 215, 344, 35, MAT_SOFT),
      rect(445, 144, 20, 71, MAT_SOFT),
    ],
    enemies: [
      { kind: 'trooper', x: 376, y: 215, dir: -1, patrolMinX: 335, patrolMaxX: 416 },
      { kind: 'laser_turret', x: 505, y: 215, dir: -1 },
      { kind: 'reactor_core', x: 582, y: 215, dir: -1, hp: 130 },
    ],
    contraptions: [
      // Portal A hangs in the air: walking Boyz pass under it, only a Rokkit reaches it.
      { kind: 'tellyporta', x: 250, y: 160, linkId: 'A' },
      { kind: 'tellyporta', x: 356, y: 130, linkId: 'A', vx: 135, vy: -30 },
      { kind: 'loot_crate', x: 528, y: 130, rewardToy: 'rokkit', rewardCount: 2 },
    ],
  },

  {
    id: 10,
    tier: 3,
    stageInTier: 2,
    tierName: 'Iron Citadel',
    name: 'Sloop John Boom',
    subtitle: 'Siege Walkers & Jump-Pad chasms',
    theme: 'citadel',
    width: 680,
    height: 290,
    dropPod: { x: 54, y: 210, dir: 1 },
    totalOrcs: 26,
    spawnInterval: 1.25,
    parSurvivors: 14,
    parTimeSec: 75,
    toys: { rokkit: 5, bazooka: 7, squig: 4, burna: 2, junk_pour: 4, purple: 2 },
    wargodTip:
      'RIDE DA JUMP-PADS & LOB BAZOOKA SHELLS AT DA SIEGE WALKER BEFORE IT TURNS BOYZ TO MIST!!',
    terrain: [
      rect(0, 210, 165, 80, MAT_SOFT),
      rect(0, 258, 165, 32, MAT_STEEL),
      // Chasm 1 lava
      rect(165, 250, 95, 40, MAT_LAVA),
      // Mid citadel pier
      rect(260, 178, 130, 80, MAT_REINFORCED),
      rect(260, 258, 130, 32, MAT_STEEL),
      // Chasm 2 lava
      rect(390, 250, 72, 40, MAT_LAVA),
      // Siege Walker bastion
      rect(462, 168, 218, 90, MAT_SOFT),
      rect(462, 258, 218, 32, MAT_STEEL),
    ],
    enemies: [
      { kind: 'trooper', x: 325, y: 178, dir: -1, patrolMinX: 282, patrolMaxX: 368 },
      { kind: 'siege_walker', x: 534, y: 168, dir: -1, patrolMinX: 488, patrolMaxX: 565 },
      { kind: 'reactor_core', x: 622, y: 168, dir: -1, hp: 135 },
    ],
    contraptions: [
      { kind: 'jump_pad', x: 142, y: 210, vx: 118, vy: -205 },
      { kind: 'jump_pad', x: 368, y: 178, vx: 112, vy: -190 },
      { kind: 'loot_crate', x: 315, y: 108, rewardToy: 'bazooka', rewardCount: 2 },
    ],
  },

  {
    id: 11,
    tier: 3,
    stageInTier: 3,
    tierName: 'Iron Citadel',
    name: 'God Only Blows',
    subtitle: 'Purple Klone-rush vs twin gates',
    theme: 'citadel',
    width: 680,
    height: 290,
    dropPod: { x: 52, y: 222, dir: 1 },
    totalOrcs: 26,
    spawnInterval: 1.25,
    parSurvivors: 14,
    parTimeSec: 80,
    toys: { rokkit: 4, bazooka: 4, squig: 4, burna: 4, junk_pour: 2, purple: 7 },
    wargodTip:
      'PAINT BOYZ PURPLE RIGHT BEFORE DA KLONA-VAT — DOUBLE SNEAKY INFILTRATORS THRU BOTH LASER GATES!!',
    terrain: [
      rect(0, 222, 680, 38, MAT_SOFT),
      rect(0, 260, 680, 30, MAT_STEEL),
      rect(210, 144, 440, 14, MAT_STEEL),
      rect(376, 158, 22, 64, MAT_SOFT),
      rect(522, 158, 22, 64, MAT_REINFORCED),
      // Upper loot ridge
      rect(340, 96, 110, 12, MAT_STEEL),
    ],
    enemies: [
      { kind: 'bunker', x: 312, y: 222, dir: -1, hp: 105 },
      { kind: 'power_switch', x: 356, y: 222, dir: -1, linkId: 'C11A' },
      { kind: 'warden', x: 454, y: 222, dir: -1, patrolMinX: 416, patrolMaxX: 486 },
      { kind: 'power_switch', x: 500, y: 222, dir: -1, linkId: 'C11B' },
      { kind: 'laser_turret', x: 576, y: 222, dir: -1 },
      { kind: 'reactor_core', x: 626, y: 222, dir: -1, hp: 140 },
    ],
    contraptions: [
      { kind: 'klona_vat', x: 146, y: 222 },
      { kind: 'laser_gate', x: 246, y: 222, height: 64, linkId: 'C11A' },
      { kind: 'laser_gate', x: 420, y: 222, height: 64, linkId: 'C11B' },
      { kind: 'loot_crate', x: 396, y: 96, rewardToy: 'purple', rewardCount: 2 },
    ],
  },

  {
    id: 12,
    tier: 3,
    stageInTier: 4,
    tierName: 'Iron Citadel',
    name: 'Barbara-Blam Spire',
    subtitle: '3-tier Citadel & twin top Cores',
    theme: 'citadel',
    width: 720,
    height: 300,
    dropPod: { x: 56, y: 244, dir: 1 },
    totalOrcs: 30,
    spawnInterval: 1.2,
    parSurvivors: 16,
    parTimeSec: 95,
    toys: { rokkit: 7, bazooka: 6, squig: 4, burna: 4, junk_pour: 4, purple: 4 },
    wargodTip:
      'CLIMB DA 3-TIER CITADEL BY JUMP-PAD, TELLYPORTA & ROKKIT — SMASH BOTH SPIRE CORES!!',
    terrain: [
      // Ground floor
      rect(0, 244, 720, 28, MAT_SOFT),
      rect(0, 272, 720, 28, MAT_STEEL),
      // Floor 2
      rect(210, 174, 480, 14, MAT_STEEL),
      rect(340, 174, 64, 14, MAT_GLASS),
      // Floor 3 (Twin Core Summit)
      rect(270, 102, 420, 14, MAT_STEEL),
      rect(476, 48, 22, 54, MAT_REINFORCED),
      // Inner ground barrier
      rect(316, 188, 26, 56, MAT_SOFT),
    ],
    enemies: [
      { kind: 'warden', x: 264, y: 244, dir: -1, patrolMinX: 224, patrolMaxX: 298 },
      { kind: 'trooper', x: 446, y: 244, dir: -1, patrolMinX: 380, patrolMaxX: 520 },
      { kind: 'siege_walker', x: 430, y: 174, dir: -1, patrolMinX: 380, patrolMaxX: 510 },
      { kind: 'laser_turret', x: 572, y: 174, dir: -1 },
      { kind: 'reactor_core', x: 384, y: 102, dir: -1, hp: 125 },
      { kind: 'reactor_core', x: 618, y: 102, dir: -1, hp: 125 },
    ],
    contraptions: [
      { kind: 'jump_pad', x: 176, y: 244, vx: 78, vy: -205 },
      { kind: 'tellyporta', x: 632, y: 244, linkId: 'SPIRE' },
      { kind: 'tellyporta', x: 298, y: 102, linkId: 'SPIRE', vx: 80, vy: -20 },
      { kind: 'loot_crate', x: 530, y: 174, rewardToy: 'squig', rewardCount: 2 },
    ],
  },

  // =========================================================================
  // TIER 4 — VOID-MAW REEF (S13–S16)
  // =========================================================================
  {
    id: 13,
    tier: 4,
    stageInTier: 1,
    tierName: 'Void-Maw Reef',
    name: 'Help Me, Acid',
    subtitle: 'Obsidian islands over acid pools',
    theme: 'void_maw',
    width: 660,
    height: 290,
    dropPod: { x: 56, y: 196, dir: 1 },
    totalOrcs: 26,
    spawnInterval: 1.25,
    parSurvivors: 14,
    parTimeSec: 75,
    toys: { rokkit: 6, bazooka: 4, squig: 3, burna: 3, junk_pour: 6, purple: 2 },
    wargodTip:
      'WIDE ACID POOLS!! DROP ORBITAL JUNK-POURS TO BRIDGE DA REEF & ROKKIT OVER VOID BROOD!!',
    terrain: [
      rect(0, 196, 155, 94, MAT_SOFT),
      rect(0, 260, 155, 30, MAT_STEEL),
      rect(155, 210, 72, 80, MAT_LAVA),
      // Island 1
      rect(227, 194, 138, 66, MAT_SOFT),
      rect(227, 260, 138, 30, MAT_STEEL),
      rect(365, 210, 72, 80, MAT_LAVA),
      // Island 2 (Reactor Reef)
      rect(437, 190, 223, 70, MAT_SOFT),
      rect(437, 260, 223, 30, MAT_STEEL),
      rect(510, 122, 24, 68, MAT_SOFT),
    ],
    enemies: [
      { kind: 'void_brood', x: 306, y: 192, dir: -1 },
      { kind: 'void_nest', x: 486, y: 186, dir: -1, hp: 95 },
      { kind: 'reactor_core', x: 598, y: 186, dir: -1, hp: 135 },
    ],
    contraptions: [{ kind: 'loot_crate', x: 306, y: 112, rewardToy: 'junk_pour', rewardCount: 2 }],
  },

  {
    id: 14,
    tier: 4,
    stageInTier: 2,
    tierName: 'Void-Maw Reef',
    name: 'In My Brood-Room',
    subtitle: 'Void Nests & flanking shafts',
    theme: 'void_maw',
    width: 680,
    height: 290,
    dropPod: { x: 54, y: 222, dir: 1 },
    totalOrcs: 28,
    spawnInterval: 1.25,
    parSurvivors: 15,
    parTimeSec: 80,
    toys: { rokkit: 5, bazooka: 5, squig: 4, burna: 6, junk_pour: 3, purple: 3 },
    wargodTip: 'TORCH CAVERN TUNNELS WITH BURNA-JET & HIT DA TELLYPORTA TO FLANK DA VOID NESTS!!',
    terrain: [
      rect(0, 222, 680, 38, MAT_SOFT),
      rect(0, 260, 680, 30, MAT_STEEL),
      // Thick destructible cavern ridge
      rect(185, 128, 66, 94, MAT_SOFT),
      // Upper brood shelf
      rect(251, 148, 250, 18, MAT_SOFT),
      // Reinforced core crypt
      rect(516, 134, 24, 88, MAT_REINFORCED),
      rect(516, 120, 148, 14, MAT_GLASS),
    ],
    enemies: [
      { kind: 'void_nest', x: 315, y: 222, dir: -1, hp: 100 },
      { kind: 'void_nest', x: 425, y: 148, dir: -1, hp: 100 },
      { kind: 'void_brood', x: 380, y: 222, dir: -1 },
      { kind: 'void_brood', x: 465, y: 222, dir: -1 },
      { kind: 'reactor_core', x: 604, y: 222, dir: -1, hp: 145 },
    ],
    contraptions: [
      { kind: 'tellyporta', x: 126, y: 222, linkId: 'V14' },
      { kind: 'tellyporta', x: 284, y: 148, linkId: 'V14', vx: 90, vy: -20 },
      { kind: 'loot_crate', x: 582, y: 120, rewardToy: 'burna', rewardCount: 2 },
    ],
  },

  {
    id: 15,
    tier: 4,
    stageInTier: 3,
    tierName: 'Void-Maw Reef',
    name: "California Krumpin'",
    subtitle: 'Directorate vs Void under stalactites',
    theme: 'void_maw',
    width: 700,
    height: 300,
    dropPod: { x: 54, y: 230, dir: 1 },
    totalOrcs: 30,
    spawnInterval: 1.2,
    parSurvivors: 16,
    parTimeSec: 85,
    toys: { rokkit: 6, bazooka: 7, squig: 4, burna: 4, junk_pour: 4, purple: 4 },
    wargodTip:
      'BLAST DA HANGING CEILING STALACTITES WITH BAZOOKA OR ROKKIT TO CRUSH WALKERS & BUNKERS BELOW!!',
    terrain: [
      rect(0, 230, 700, 40, MAT_SOFT),
      rect(0, 270, 700, 30, MAT_STEEL),
      // Cavern roof holding stalactites
      rect(160, 0, 500, 34, MAT_SOFT),
      // Mid lava fissure
      rect(240, 248, 60, 52, MAT_LAVA),
      // Containment bunker divider
      rect(448, 154, 24, 76, MAT_REINFORCED),
    ],
    enemies: [
      { kind: 'bunker', x: 356, y: 230, dir: -1, hp: 115 },
      { kind: 'void_brood', x: 416, y: 230, dir: -1 },
      { kind: 'siege_walker', x: 526, y: 230, dir: -1, patrolMinX: 492, patrolMaxX: 558 },
      { kind: 'reactor_core', x: 632, y: 230, dir: -1, hp: 150 },
    ],
    contraptions: [
      { kind: 'stalactite', x: 356, y: 34, width: 24, height: 30 },
      { kind: 'stalactite', x: 526, y: 34, width: 24, height: 30 },
      { kind: 'klona_vat', x: 158, y: 230 },
      { kind: 'loot_crate', x: 416, y: 128, rewardToy: 'bazooka', rewardCount: 2 },
    ],
  },

  {
    id: 16,
    tier: 4,
    stageInTier: 4,
    tierName: 'Void-Maw Reef',
    name: 'Pet Sounds: KRUMP DA VOID-MAW!',
    subtitle: 'Side-view Leviathan Boss Cavern',
    theme: 'void_maw',
    width: 680,
    height: 300,
    dropPod: { x: 56, y: 232, dir: 1 },
    totalOrcs: 34,
    spawnInterval: 1.15,
    parSurvivors: 16,
    parTimeSec: 105,
    toys: { rokkit: 8, bazooka: 8, squig: 6, burna: 5, junk_pour: 5, purple: 4 },
    wargodTip:
      'FINAL BOSS!! DROP ALL 3 CEILING STALACTITES ON DA VOID-MAW & KLONE SQUIG-BOMBERS TO FINISH IT!!',
    terrain: [
      // Boss cavern floor
      rect(0, 232, 230, 38, MAT_SOFT),
      rect(230, 250, 56, 50, MAT_LAVA),
      rect(286, 232, 394, 38, MAT_SOFT),
      rect(0, 270, 230, 30, MAT_STEEL),
      rect(286, 270, 394, 30, MAT_STEEL),
      // Cavern roof holding 3 massive stalactites above the Void-Maw!
      rect(180, 0, 500, 34, MAT_SOFT),
      // Elevated rokkit/bazooka staging ledge
      rect(168, 146, 86, 12, MAT_STEEL),
    ],
    enemies: [
      { kind: 'void_brood', x: 392, y: 232, dir: -1 },
      { kind: 'void_maw', x: 572, y: 232, dir: -1, hp: 560 },
    ],
    contraptions: [
      { kind: 'klona_vat', x: 138, y: 232 },
      { kind: 'jump_pad', x: 204, y: 232, vx: 112, vy: -195 },
      { kind: 'stalactite', x: 540, y: 34, width: 24, height: 32 },
      { kind: 'stalactite', x: 574, y: 34, width: 24, height: 32 },
      { kind: 'stalactite', x: 608, y: 34, width: 24, height: 32 },
      { kind: 'loot_crate', x: 210, y: 146, rewardToy: 'bazooka', rewardCount: 3 },
      { kind: 'loot_crate', x: 356, y: 232, rewardToy: 'squig', rewardCount: 2 },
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
