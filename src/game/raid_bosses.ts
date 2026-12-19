/**
 * Choreographed Vertical-Slice Boss Encounters (Boss 1 & Boss 2) & Arena Layouts
 * for IRON VANGUARD.
 */
import type { ArenaProp, BossId, BossState, ControlRing, RaidBiome, Vec2 } from './raid_types';

export const ARENA_W = 28;
export const ARENA_H = 18;

export interface BossEncounterMeta {
  readonly index: 0 | 1;
  readonly bossId: BossId;
  readonly name: string;
  readonly subtitle: string;
  readonly biome: RaidBiome;
  readonly baseHp: number;
  readonly radius: number;
  readonly spawnPos: Vec2;
  readonly briefing: string;
}

export const RAID_BOSSES: readonly BossEncounterMeta[] = [
  {
    index: 0,
    bossId: 'scrap_colossus',
    name: 'IRON SCRAP-COLOSSUS',
    subtitle: 'Volcanic Scrap-Citadel · Tank-Busters, Pillar Charge-Stuns & War-Gate Rings',
    biome: 'volcanic_scrap',
    baseHp: 2150,
    radius: 1.85,
    spawnPos: { x: 14, y: 5.5 },
    briefing:
      'Pop [W] BULWARK on Tank-Busters! Bait Bull-Charge into Pillars for 2x STUN! Hold WEST WAR-GATE for friendly Boyz!',
  },
  {
    index: 1,
    bossId: 'arachna_9',
    name: 'BROOD-MATRIX ARACHNA-9',
    subtitle: 'Gilded Foundry Web-Vault · Living Bombs, Interruptible Heals & Volatile Bombers',
    biome: 'gilded_foundry',
    baseHp: 2650,
    radius: 1.9,
    spawnPos: { x: 14, y: 5.2 },
    briefing:
      'Drag LIVING BOMB hero away! Hit [A] STASIS on cyan Heal Cast! Shove Bombers into Arachna with [F]!',
  },
] as const;

export function buildBossEncounter(
  bossIndex: 0 | 1,
  bossHpMult: number,
  nextId: () => number,
): {
  meta: BossEncounterMeta;
  boss: BossState;
  rings: ControlRing[];
  props: ArenaProp[];
} {
  const meta = RAID_BOSSES[bossIndex] ?? RAID_BOSSES[0];
  if (!meta) throw new Error(`Invalid bossIndex ${bossIndex}`);
  const maxHp = Math.round(meta.baseHp * bossHpMult);

  const boss: BossState = {
    id: nextId(),
    bossId: meta.bossId,
    name: meta.name,
    subtitle: meta.subtitle,
    pos: { ...meta.spawnPos },
    vel: { x: 0, y: 0 },
    radius: meta.radius,
    hp: maxHp,
    maxHp,
    armorShredTimer: 0,
    exposedTimer: 0,
    staggerTimer: 0,
    staggerDmgMult: 1,
    tauntedTimer: 0,
    tauntHeroId: null,
    facing: Math.PI / 2,
    walkCycle: 0,
    hitFlash: 0,
    attackTimer: 1.1,
    phaseIndex: 0,
    abilityCd: 3.4,
    scriptStep: 0,
    addWaveTimer: 6.5,
    cast: null,
    charging: false,
    chargeDir: { x: 0, y: 1 },
    chargeTimer: 0,
    threat: { tank: 120, healer: 10, wizard: 10, rogue: 10 },
  };

  if (bossIndex === 0) {
    // Boss 1: Iron Scrap-Colossus Arena
    const rings: ControlRing[] = [
      {
        id: nextId(),
        mode: 'capture_defend',
        kind: 'war_gate',
        label: 'WAR-GATE (BOYZ)',
        pos: { x: 4.5, y: 9.0 },
        radius: 2.25,
        owner: 'neutral',
        contested: false,
        progress: 0,
        actionTimer: 1.5,
      },
      {
        id: nextId(),
        mode: 'capture_defend',
        kind: 'rail_turret',
        label: 'RAIL-TURRET',
        pos: { x: 23.5, y: 9.0 },
        radius: 2.25,
        owner: 'neutral',
        contested: false,
        progress: 0,
        actionTimer: 1.0,
      },
    ];
    const props: ArenaProp[] = [
      {
        id: nextId(),
        kind: 'pillar',
        pos: { x: 9.2, y: 7.4 },
        radius: 1.05,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
      {
        id: nextId(),
        kind: 'pillar',
        pos: { x: 18.8, y: 7.4 },
        radius: 1.05,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
      {
        id: nextId(),
        kind: 'pillar',
        pos: { x: 14.0, y: 11.4 },
        radius: 1.05,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
      {
        id: nextId(),
        kind: 'plasma_coil',
        pos: { x: 8.8, y: 12.6 },
        radius: 0.85,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
      {
        id: nextId(),
        kind: 'plasma_coil',
        pos: { x: 19.2, y: 12.6 },
        radius: 0.85,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
    ];
    return { meta, boss, rings, props };
  }

  // Boss 2: Brood-Matrix Arachna-9 Arena
  const rings: ControlRing[] = [
    {
      id: nextId(),
      mode: 'capture_defend',
      kind: 'war_gate',
      label: 'WAR-GATE (BOYZ)',
      pos: { x: 4.4, y: 7.2 },
      radius: 2.25,
      owner: 'neutral',
      contested: false,
      progress: 0,
      actionTimer: 1.5,
    },
    {
      id: nextId(),
      mode: 'capture_defend',
      kind: 'overclock',
      label: 'OVERCLOCK (-30% CD)',
      pos: { x: 23.6, y: 7.2 },
      radius: 2.25,
      owner: 'neutral',
      contested: false,
      progress: 0,
      actionTimer: 0,
    },
    {
      id: nextId(),
      mode: 'capture_defend',
      kind: 'rail_turret',
      label: 'RAIL-TURRET',
      pos: { x: 23.2, y: 13.4 },
      radius: 2.25,
      owner: 'neutral',
      contested: false,
      progress: 0,
      actionTimer: 1.0,
    },
  ];
  const props: ArenaProp[] = [
    {
      id: nextId(),
      kind: 'pillar',
      pos: { x: 9.5, y: 9.2 },
      radius: 1.05,
      intact: true,
      respawnTimer: 0,
      hitFlash: 0,
    },
    {
      id: nextId(),
      kind: 'pillar',
      pos: { x: 18.5, y: 9.2 },
      radius: 1.05,
      intact: true,
      respawnTimer: 0,
      hitFlash: 0,
    },
    {
      id: nextId(),
      kind: 'plasma_coil',
      pos: { x: 14.0, y: 10.6 },
      radius: 0.85,
      intact: true,
      respawnTimer: 0,
      hitFlash: 0,
    },
    {
      id: nextId(),
      kind: 'plasma_coil',
      pos: { x: 7.5, y: 13.6 },
      radius: 0.85,
      intact: true,
      respawnTimer: 0,
      hitFlash: 0,
    },
    {
      id: nextId(),
      kind: 'plasma_coil',
      pos: { x: 20.5, y: 5.0 },
      radius: 0.85,
      intact: true,
      respawnTimer: 0,
      hitFlash: 0,
    },
  ];
  return { meta, boss, rings, props };
}
