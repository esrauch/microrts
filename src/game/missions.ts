/**
 * Playable mission catalog & metadata for the Level Selector.
 * Pure data + factory wrapper (zero Canvas/DOM imports).
 */
import { createMission } from './mission_sim';
import type { Difficulty, HeroKitId, MissionId, MissionState, MissionTheme } from './mission_types';

export interface MissionCatalogEntry {
  readonly id: MissionId;
  readonly code: string;
  readonly name: string;
  readonly location: string;
  readonly heroName: string;
  readonly heroKit: HeroKitId;
  readonly theme: MissionTheme;
  readonly summary: string;
  readonly mechanics: readonly string[];
}

export const MISSION_CATALOG: readonly MissionCatalogEntry[] = [
  {
    id: 'breakout',
    code: 'M1',
    name: 'Breakout',
    location: 'New Folsom Prison',
    heroName: 'Gabriel Tosh (Spectre)',
    heroKit: 'tosh',
    theme: 'volcanic',
    summary:
      'Break deadlocks for Raynor’s autonomous waves across volcanic prison islands. Capture bases, free Cell Blocks, and nuke the fortress.',
    mechanics: [
      'Mind Blast (Q)',
      'Psi Shield (W)',
      'Consumption (E)',
      'Tactical Nuke (R)',
      'AI Allied Waves',
    ],
  },
  {
    id: 'ghost_of_a_chance',
    code: 'M2',
    name: 'Ghost of a Chance',
    location: 'Orbital Spectre Complex',
    heroName: 'Nova (Ghost)',
    heroKit: 'nova',
    theme: 'orbital',
    summary:
      'Infiltrate Tosh’s 3-section orbital facility. Snipe enemy Spectres before they Nuke you, Dominate Tanks & Battlecruisers, and direct strike squads.',
    mechanics: [
      'Snipe 125 (Q)',
      'Domination (W)',
      'Squad Order / Yamato (E)',
      'Nuke Silos (R)',
      '3-Section Progression',
    ],
  },
  {
    id: 'enemy_within',
    code: 'M3',
    name: 'Enemy Within',
    location: 'Protoss Ark Ship',
    heroName: 'Niadra (Broodmother)',
    heroKit: 'niadra',
    theme: 'protoss_ship',
    summary:
      'Start as a tiny parasite aboard a Protoss ship. Infest Giant Ursadons, harvest Biomass to evolve into a mobile Hive, spawn Zerglings/Roaches/Hydralisks, blow the Warp Drive & crush the Escape Pods!',
    mechanics: [
      'Parasite / Infest (Q)',
      'Zerglings / Roaches / Hydras (W/E/R)',
      'Biomass Evolution',
      'Warp Meltdown Sprint',
      'Timed Escape Pods',
    ],
  },
  {
    id: 'supreme',
    code: 'M4',
    name: 'Supreme',
    location: 'Zerus · Primal Volcanic Jungle',
    heroName: 'Primal Kerrigan',
    heroKit: 'kerrigan',
    theme: 'zerus_jungle',
    summary:
      'Action-RTS telegraphed boss gauntlet! Dodge red flame cones, lane charges, acid pools, and Zurvan’s 1/3-arena sector sweeps as Primal Kerrigan.',
    mechanics: [
      'Leaping Strike (Q)',
      'Psionic Shift Dash (W)',
      'Mend AoE Heal (E)',
      'Spawn Banelings (R)',
      '4 Telegraphed Primal Bosses',
    ],
  },
];

export function getMissionMeta(id: MissionId): MissionCatalogEntry {
  const entry = MISSION_CATALOG.find((m) => m.id === id) ?? MISSION_CATALOG[0];
  if (!entry) throw new Error('Mission catalog is empty');
  return entry;
}

export function launchMission(id: MissionId, difficulty: Difficulty = 'standard'): MissionState {
  return createMission(id, difficulty);
}
