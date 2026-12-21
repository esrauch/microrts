/**
 * 2-Biome Hades-Style Chamber Progression (6 Scripted Combat Chambers + 2 Towering Bosses)
 * built specifically for Portrait 18x24 Swipe-Slash Geometry.
 */
import type { BlitzBoss, BossId, ChamberMeta } from './blitz_types';

export const ARENA_W = 18;
export const ARENA_H = 24;
export const TOTAL_CHAMBERS = 12;

export const BLITZ_CHAMBERS: readonly ChamberMeta[] = [
  // =========================================================================
  // BIOME 1: VOLCANIC SCRAP-CITADEL (Chambers 1-1, 1-2, 1-3, BOSS 1)
  // =========================================================================
  {
    index: 0,
    biome: 'volcanic',
    code: '1-1',
    title: 'SCRAP-YARD WARM-UP',
    isBoss: false,
    props: [{ kind: 'plasma_coil', x: 9.0, y: 10.5 }],
    waves: [
      {
        // Classic Fruit-Ninja diagonal kebab line right in front of the Orc!
        enemies: [
          { archetype: 'trooper', x: 5.5, y: 11.5 },
          { archetype: 'trooper', x: 9.0, y: 9.5 },
          { archetype: 'trooper', x: 12.5, y: 7.5 },
          { archetype: 'gunner', x: 9.0, y: 4.8 },
        ],
      },
      {
        // Wave 2 introduces 1 solo Aegis Repulsor + 1 flank trooper so your first Parry-to-Kill is 100% readable!
        enemies: [
          { archetype: 'repulsor', x: 9.0, y: 5.2 },
          { archetype: 'trooper', x: 4.5, y: 9.2 },
          { archetype: 'trooper', x: 13.5, y: 9.2 },
        ],
      },
    ],
  },
  {
    index: 1,
    biome: 'volcanic',
    code: '1-2',
    title: 'SHIELDS & SPIKED MINES',
    isBoss: false,
    props: [
      { kind: 'pillar', x: 5.2, y: 10.2 },
      { kind: 'pillar', x: 12.8, y: 10.2 },
      { kind: 'plasma_coil', x: 9.0, y: 7.4 },
    ],
    waves: [
      {
        enemies: [
          { archetype: 'shield_warden', x: 9.0, y: 10.2 },
          { archetype: 'trooper', x: 4.5, y: 6.2 },
          { archetype: 'trooper', x: 13.5, y: 6.2 },
          { archetype: 'repulsor', x: 9.0, y: 4.2 },
        ],
        mines: [
          { x: 6.5, y: 13.6, vx: 0.7, vy: 0 },
          { x: 11.5, y: 13.6, vx: -0.7, vy: 0 },
        ],
      },
      {
        enemies: [
          { archetype: 'shield_warden', x: 5.8, y: 8.2 },
          { archetype: 'shield_warden', x: 12.2, y: 8.2 },
          { archetype: 'repulsor', x: 9.0, y: 4.4 },
          { archetype: 'gunner', x: 3.6, y: 14.2 },
          { archetype: 'trooper', x: 14.4, y: 14.2 },
        ],
        mines: [{ x: 9.0, y: 12.8, vx: 0, vy: 0.6 }],
      },
    ],
  },
  {
    index: 2,
    biome: 'volcanic',
    code: '1-3',
    title: 'VOLCANIC CROSSFIRE',
    isBoss: false,
    props: [
      { kind: 'pillar', x: 9.0, y: 12.0 },
      { kind: 'plasma_coil', x: 4.6, y: 8.6 },
      { kind: 'plasma_coil', x: 13.4, y: 8.6 },
    ],
    waves: [
      {
        enemies: [
          { archetype: 'repulsor', x: 3.6, y: 4.8 },
          { archetype: 'gunner', x: 14.4, y: 4.8 },
          { archetype: 'shield_warden', x: 9.0, y: 8.4 },
          { archetype: 'trooper', x: 5.4, y: 10.6 },
          { archetype: 'trooper', x: 12.6, y: 10.6 },
        ],
        mines: [
          { x: 6.2, y: 15.0, vx: 0.9, vy: 0 },
          { x: 11.8, y: 6.4, vx: -0.9, vy: 0 },
        ],
      },
      {
        enemies: [
          { archetype: 'sniper', x: 9.0, y: 3.8 },
          { archetype: 'shield_warden', x: 5.0, y: 9.5 },
          { archetype: 'shield_warden', x: 13.0, y: 9.5 },
          { archetype: 'swarmer', x: 3.5, y: 14.5 },
          { archetype: 'swarmer', x: 14.5, y: 14.5 },
          { archetype: 'trooper', x: 9.0, y: 7.0 },
        ],
        mines: [{ x: 9.0, y: 16.5, vx: 1.0, vy: 0 }],
      },
    ],
  },
  {
    index: 3,
    biome: 'volcanic',
    code: 'BOSS 1',
    title: 'IRON SCRAP-COLOSSUS',
    isBoss: true,
    bossId: 'scrap_colossus',
    props: [
      { kind: 'pillar', x: 5.2, y: 10.4 },
      { kind: 'pillar', x: 12.8, y: 10.4 },
      { kind: 'pillar', x: 9.0, y: 16.4 },
      { kind: 'plasma_coil', x: 4.2, y: 15.6 },
      { kind: 'plasma_coil', x: 13.8, y: 15.6 },
    ],
    waves: [],
  },

  // =========================================================================
  // BIOME 2: GILDED FOUNDRY CORE (Chambers 2-1, 2-2, 2-3, BOSS 2)
  // =========================================================================
  {
    index: 4,
    biome: 'foundry',
    code: '2-1',
    title: 'SWARM BLITZ FOUNDRY',
    isBoss: false,
    props: [
      { kind: 'plasma_coil', x: 5.4, y: 11.6 },
      { kind: 'plasma_coil', x: 12.6, y: 11.6 },
    ],
    waves: [
      {
        enemies: [
          { archetype: 'swarmer', x: 4.5, y: 8.5 },
          { archetype: 'swarmer', x: 7.5, y: 7.5 },
          { archetype: 'swarmer', x: 10.5, y: 7.5 },
          { archetype: 'swarmer', x: 13.5, y: 8.5 },
          { archetype: 'repulsor', x: 9.0, y: 4.0 },
        ],
        mines: [{ x: 9.0, y: 13.2, vx: 1.1, vy: 0 }],
      },
      {
        enemies: [
          { archetype: 'shield_warden', x: 6.0, y: 10.0 },
          { archetype: 'shield_warden', x: 12.0, y: 10.0 },
          { archetype: 'sniper', x: 3.5, y: 4.6 },
          { archetype: 'sniper', x: 14.5, y: 4.6 },
          { archetype: 'swarmer', x: 9.0, y: 6.2 },
          { archetype: 'swarmer', x: 9.0, y: 13.5 },
        ],
        mines: [
          { x: 5.0, y: 15.2, vx: 0, vy: -0.9 },
          { x: 13.0, y: 15.2, vx: 0, vy: -0.9 },
        ],
      },
    ],
  },
  {
    index: 5,
    biome: 'foundry',
    code: '2-2',
    title: 'MINEFIELD KILL-BOX',
    isBoss: false,
    props: [
      { kind: 'pillar', x: 5.6, y: 9.6 },
      { kind: 'pillar', x: 12.4, y: 9.6 },
      { kind: 'plasma_coil', x: 9.0, y: 12.8 },
    ],
    waves: [
      {
        enemies: [
          { archetype: 'gunner', x: 3.8, y: 5.6 },
          { archetype: 'gunner', x: 14.2, y: 5.6 },
          { archetype: 'shield_warden', x: 9.0, y: 8.0 },
          { archetype: 'swarmer', x: 4.5, y: 14.5 },
          { archetype: 'swarmer', x: 13.5, y: 14.5 },
        ],
        mines: [
          { x: 5.5, y: 13.0, vx: 1.2, vy: 0 },
          { x: 12.5, y: 13.0, vx: -1.2, vy: 0 },
          { x: 9.0, y: 6.2, vx: 0, vy: 0.9 },
        ],
      },
      {
        enemies: [
          { archetype: 'repulsor', x: 4.0, y: 4.2 },
          { archetype: 'repulsor', x: 14.0, y: 4.2 },
          { archetype: 'shield_warden', x: 6.2, y: 11.4 },
          { archetype: 'shield_warden', x: 11.8, y: 11.4 },
          { archetype: 'gunner', x: 9.0, y: 5.8 },
          { archetype: 'swarmer', x: 9.0, y: 15.2 },
        ],
        mines: [
          { x: 3.6, y: 10.5, vx: 0, vy: 1.0 },
          { x: 14.4, y: 10.5, vx: 0, vy: 1.0 },
        ],
      },
    ],
  },
  {
    index: 6,
    biome: 'foundry',
    code: '2-3',
    title: 'FOUNDRY CRUCIBLE',
    isBoss: false,
    props: [
      { kind: 'pillar', x: 9.0, y: 10.0 },
      { kind: 'plasma_coil', x: 4.4, y: 9.6 },
      { kind: 'plasma_coil', x: 13.6, y: 9.6 },
      { kind: 'plasma_coil', x: 9.0, y: 15.8 },
    ],
    waves: [
      {
        enemies: [
          { archetype: 'shield_warden', x: 5.0, y: 8.5 },
          { archetype: 'shield_warden', x: 13.0, y: 8.5 },
          { archetype: 'repulsor', x: 9.0, y: 3.8 },
          { archetype: 'gunner', x: 3.6, y: 13.0 },
          { archetype: 'gunner', x: 14.4, y: 13.0 },
          { archetype: 'swarmer', x: 6.6, y: 14.8 },
          { archetype: 'swarmer', x: 11.4, y: 14.8 },
        ],
        mines: [
          { x: 6.0, y: 6.4, vx: 1.1, vy: 0 },
          { x: 12.0, y: 12.6, vx: -1.1, vy: 0 },
        ],
      },
      {
        enemies: [
          { archetype: 'sniper', x: 3.6, y: 4.0 },
          { archetype: 'sniper', x: 14.4, y: 4.0 },
          { archetype: 'gunner', x: 9.0, y: 4.8 },
          { archetype: 'shield_warden', x: 9.0, y: 13.0 },
          { archetype: 'swarmer', x: 4.5, y: 11.0 },
          { archetype: 'swarmer', x: 13.5, y: 11.0 },
          { archetype: 'trooper', x: 6.5, y: 7.4 },
          { archetype: 'trooper', x: 11.5, y: 7.4 },
        ],
        mines: [{ x: 9.0, y: 17.0, vx: 1.3, vy: 0 }],
      },
    ],
  },
  {
    index: 7,
    biome: 'foundry',
    code: 'BOSS 2',
    title: 'MAGMA OVERLORD PYROX',
    isBoss: true,
    bossId: 'magma_pyrox',
    props: [
      { kind: 'pillar', x: 5.2, y: 9.4 },
      { kind: 'pillar', x: 12.8, y: 9.4 },
      { kind: 'plasma_coil', x: 9.0, y: 12.8 },
      { kind: 'plasma_coil', x: 4.2, y: 16.8 },
      { kind: 'plasma_coil', x: 13.8, y: 16.8 },
    ],
    waves: [],
  },

  // =========================================================================
  // BIOME 3: VOID WARP-HULK (Chambers 3-1, 3-2, 3-3, BOSS 3: VOID ARCHON NYX)
  // =========================================================================
  {
    index: 8,
    biome: 'void',
    code: '3-1',
    title: 'VOID BREACH DECK',
    isBoss: false,
    props: [
      { kind: 'pillar', x: 5.4, y: 10.6 },
      { kind: 'pillar', x: 12.6, y: 10.6 },
      { kind: 'plasma_coil', x: 9.0, y: 8.0 },
    ],
    waves: [
      {
        enemies: [
          { archetype: 'repulsor', x: 5.2, y: 4.8 },
          { archetype: 'repulsor', x: 12.8, y: 4.8 },
          { archetype: 'swarmer', x: 4.0, y: 14.0 },
          { archetype: 'swarmer', x: 9.0, y: 13.5 },
          { archetype: 'swarmer', x: 14.0, y: 14.0 },
        ],
        mines: [{ x: 9.0, y: 11.4, vx: 1.0, vy: 0 }],
      },
      {
        enemies: [
          { archetype: 'shield_warden', x: 5.5, y: 8.6 },
          { archetype: 'shield_warden', x: 12.5, y: 8.6 },
          { archetype: 'sniper', x: 3.4, y: 4.0 },
          { archetype: 'sniper', x: 14.6, y: 4.0 },
          { archetype: 'repulsor', x: 9.0, y: 4.6 },
        ],
        mines: [
          { x: 6.2, y: 15.0, vx: 0, vy: -0.8 },
          { x: 11.8, y: 15.0, vx: 0, vy: -0.8 },
        ],
      },
    ],
  },
  {
    index: 9,
    biome: 'void',
    code: '3-2',
    title: 'ARCHON GAUNTLET',
    isBoss: false,
    props: [
      { kind: 'plasma_coil', x: 4.6, y: 11.0 },
      { kind: 'plasma_coil', x: 13.4, y: 11.0 },
      { kind: 'pillar', x: 9.0, y: 13.8 },
    ],
    waves: [
      {
        enemies: [
          { archetype: 'repulsor', x: 9.0, y: 4.4 },
          { archetype: 'shield_warden', x: 4.8, y: 8.8 },
          { archetype: 'shield_warden', x: 13.2, y: 8.8 },
          { archetype: 'gunner', x: 3.6, y: 14.5 },
          { archetype: 'gunner', x: 14.4, y: 14.5 },
        ],
        mines: [
          { x: 6.0, y: 7.4, vx: 1.1, vy: 0 },
          { x: 12.0, y: 15.6, vx: -1.1, vy: 0 },
        ],
      },
      {
        enemies: [
          { archetype: 'repulsor', x: 4.2, y: 4.4 },
          { archetype: 'repulsor', x: 13.8, y: 4.4 },
          { archetype: 'sniper', x: 9.0, y: 3.6 },
          { archetype: 'swarmer', x: 4.5, y: 12.6 },
          { archetype: 'swarmer', x: 9.0, y: 11.2 },
          { archetype: 'swarmer', x: 13.5, y: 12.6 },
        ],
        mines: [{ x: 9.0, y: 16.5, vx: 1.2, vy: 0 }],
      },
    ],
  },
  {
    index: 10,
    biome: 'void',
    code: '3-3',
    title: 'WARP CITADEL SANCTUM',
    isBoss: false,
    props: [
      { kind: 'pillar', x: 5.0, y: 9.0 },
      { kind: 'pillar', x: 13.0, y: 9.0 },
      { kind: 'plasma_coil', x: 9.0, y: 11.8 },
      { kind: 'plasma_coil', x: 4.2, y: 16.0 },
      { kind: 'plasma_coil', x: 13.8, y: 16.0 },
    ],
    waves: [
      {
        enemies: [
          { archetype: 'shield_warden', x: 9.0, y: 8.2 },
          { archetype: 'repulsor', x: 4.4, y: 4.4 },
          { archetype: 'repulsor', x: 13.6, y: 4.4 },
          { archetype: 'sniper', x: 9.0, y: 3.8 },
          { archetype: 'swarmer', x: 5.0, y: 13.6 },
          { archetype: 'swarmer', x: 13.0, y: 13.6 },
        ],
        mines: [
          { x: 6.4, y: 11.8, vx: 0, vy: 0.9 },
          { x: 11.6, y: 11.8, vx: 0, vy: -0.9 },
        ],
      },
      {
        enemies: [
          { archetype: 'shield_warden', x: 5.4, y: 10.2 },
          { archetype: 'shield_warden', x: 12.6, y: 10.2 },
          { archetype: 'repulsor', x: 4.0, y: 4.6 },
          { archetype: 'repulsor', x: 14.0, y: 4.6 },
          { archetype: 'gunner', x: 9.0, y: 5.4 },
          { archetype: 'swarmer', x: 6.5, y: 15.0 },
          { archetype: 'swarmer', x: 11.5, y: 15.0 },
        ],
        mines: [{ x: 9.0, y: 14.8, vx: 1.1, vy: 0 }],
      },
    ],
  },
  {
    index: 11,
    biome: 'void',
    code: 'BOSS 3',
    title: 'VOID ARCHON NYX & SOLARIS',
    isBoss: true,
    bossId: 'void_archon',
    props: [
      { kind: 'pillar', x: 5.0, y: 10.0 },
      { kind: 'pillar', x: 13.0, y: 10.0 },
      { kind: 'plasma_coil', x: 9.0, y: 12.4 },
      { kind: 'plasma_coil', x: 4.2, y: 17.0 },
      { kind: 'plasma_coil', x: 13.8, y: 17.0 },
    ],
    waves: [],
  },
] as const;

export function buildBlitzBoss(bossId: BossId, nextId: () => number): BlitzBoss {
  if (bossId === 'scrap_colossus') {
    return {
      id: nextId(),
      bossId,
      name: 'IRON SCRAP-COLOSSUS',
      subtitle: 'Deflect Gatling Fans · Bait Bull-Charge into Pillars for 2x Stagger!',
      pos: { x: 9.0, y: 5.6 },
      radius: 1.9,
      hp: 4200,
      maxHp: 4200,
      facing: Math.PI / 2,
      walkCycle: 0,
      hitFlash: 0,
      staggerTimer: 0,
      phase2Triggered: false,
      invulnTimer: 0,
      abilityCd: 1.15,
      scriptStep: 0,
      doomMarked: false,
      cast: null,
      charging: false,
      chargeDir: { x: 0, y: 1 },
      chargeTimer: 0,
    };
  }

  if (bossId === 'void_archon') {
    return {
      id: nextId(),
      bossId,
      name: 'VOID ARCHON NYX',
      subtitle: 'Parry Void Orbs · Dodge Solar Cross-Beams · Zip Into Warp Donuts!',
      pos: { x: 9.0, y: 5.8 },
      radius: 2.0,
      hp: 85000,
      maxHp: 85000,
      facing: Math.PI / 2,
      walkCycle: 0,
      hitFlash: 0,
      staggerTimer: 0,
      phase2Triggered: false,
      invulnTimer: 0,
      abilityCd: 0.95,
      scriptStep: 0,
      doomMarked: false,
      cast: null,
      charging: false,
      chargeDir: { x: 0, y: 1 },
      chargeTimer: 0,
    };
  }

  return {
    id: nextId(),
    bossId: 'magma_pyrox',
    name: 'MAGMA OVERLORD PYROX',
    subtitle: '3-Band Safety Dance · Deflect Fireball Volleys · Zip Inside Molten Donuts!',
    pos: { x: 9.0, y: 5.4 },
    radius: 1.95,
    hp: 20000,
    maxHp: 20000,
    facing: Math.PI / 2,
    walkCycle: 0,
    hitFlash: 0,
    staggerTimer: 0,
    phase2Triggered: false,
    invulnTimer: 0,
    abilityCd: 1.05,
    scriptStep: 0,
    doomMarked: false,
    cast: null,
    charging: false,
    chargeDir: { x: 0, y: 1 },
    chargeTimer: 0,
  };
}
