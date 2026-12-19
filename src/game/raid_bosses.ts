/**
 * Choreographed 5-Boss Gauntlet Encounters (Bosses 1-5) & Portrait Arena Layouts (18x24)
 * for IRON VANGUARD.
 */
import type {
  ArenaProp,
  BossId,
  BossIndex,
  BossState,
  ControlRing,
  RaidBiome,
  TwinBossCompanion,
  Vec2,
} from './raid_types';

export const ARENA_W = 18;
export const ARENA_H = 24;
export const TOTAL_BOSSES = 5;

export interface BossEncounterMeta {
  readonly index: BossIndex;
  readonly bossId: BossId;
  readonly name: string;
  readonly subtitle: string;
  readonly biome: RaidBiome;
  readonly hasLavaEdges: boolean;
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
    hasLavaEdges: false,
    baseHp: 2150,
    radius: 1.85,
    spawnPos: { x: 9.0, y: 5.4 },
    briefing:
      'Pop [W] BULWARK on Tank-Busters! Bait Bull-Charge into Pillars for 2x STUN! Hold WEST WAR-GATE for friendly Boyz!',
  },
  {
    index: 1,
    bossId: 'arachna_9',
    name: 'BROOD-MATRIX ARACHNA-9',
    subtitle: 'Gilded Foundry Web-Vault · Living Bombs, Interruptible Heals & Volatile Bombers',
    biome: 'gilded_foundry',
    hasLavaEdges: false,
    baseHp: 2650,
    radius: 1.9,
    spawnPos: { x: 9.0, y: 5.2 },
    briefing:
      'Drag LIVING BOMB hero away! Hit [A] STASIS on cyan Heal Cast! Shove Bombers into Arachna with [F]!',
  },
  {
    index: 2,
    bossId: 'magma_pyrox',
    name: 'MAGMA OVERLORD PYROX',
    subtitle: 'Molten Core Platform · 3-Band Safety Dance, Wrath Threat-Drop & Lava Trenches',
    biome: 'volcanic_scrap',
    hasLavaEdges: true,
    baseHp: 3150,
    radius: 1.9,
    spawnPos: { x: 9.0, y: 5.4 },
    briefing:
      'Dodge 3-Band Magma Eruptions! Snap aggro back with [Q] after Wrath! Shove adds into perimeter LAVA with [F]!',
  },
  {
    index: 3,
    bossId: 'twin_archons',
    name: 'TWIN ARCHONS: SOLAR & VOID',
    subtitle: 'Astral Sanctum · Linked Bosses, Stack Meteors, Donut Void-Rings & Ion-Strike Ring',
    biome: 'gilded_foundry',
    hasLavaEdges: false,
    baseHp: 3700,
    radius: 1.55,
    spawnPos: { x: 5.6, y: 5.4 },
    briefing:
      'Interrupt SOLAR HEAL with [A]! Stack 2+ heroes in Gold Meteors! Step INSIDE Violet Donuts! Charge CENTER ION-STRIKE!',
  },
  {
    index: 4,
    bossId: 'void_maw',
    name: 'DA VOID-MAW LEVIATHAN',
    subtitle: 'Void Crater Finale · 3-Phase Raid Boss, Pillar LoS Death-Beam & Cosmic Enrage',
    biome: 'void_crater',
    hasLavaEdges: true,
    baseHp: 4500,
    radius: 2.05,
    spawnPos: { x: 9.0, y: 5.2 },
    briefing:
      '3-PHASE FINALE!! Hide BEHIND PILLARS on Phase 2 Death-Beam! Charge NE ION-STRIKE & flood War-Gate Boyz!',
  },
] as const;

export function buildBossEncounter(
  bossIndex: BossIndex,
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

  const twin: TwinBossCompanion | null =
    bossIndex === 3
      ? {
          name: 'VOID ARCHON',
          pos: { x: 12.4, y: 5.4 },
          radius: 1.55,
          facing: Math.PI / 2,
          walkCycle: 0,
          hitFlash: 0,
          attackTimer: 1.3,
          casting: false,
        }
      : null;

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
    twin,
    charging: false,
    chargeDir: { x: 0, y: 1 },
    chargeTimer: 0,
    threat: { tank: 120, healer: 10, wizard: 10, rogue: 10 },
  };

  if (bossIndex === 0) {
    // Boss 1: Iron Scrap-Colossus Portrait Arena (18x24)
    const rings: ControlRing[] = [
      {
        id: nextId(),
        mode: 'capture_defend',
        kind: 'war_gate',
        label: 'WAR-GATE (BOYZ)',
        pos: { x: 3.4, y: 12.2 },
        radius: 2.05,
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
        pos: { x: 14.6, y: 12.2 },
        radius: 2.05,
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
        pos: { x: 5.2, y: 8.2 },
        radius: 1.0,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
      {
        id: nextId(),
        kind: 'pillar',
        pos: { x: 12.8, y: 8.2 },
        radius: 1.0,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
      {
        id: nextId(),
        kind: 'pillar',
        pos: { x: 9.0, y: 16.2 },
        radius: 1.0,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
      {
        id: nextId(),
        kind: 'plasma_coil',
        pos: { x: 4.6, y: 16.6 },
        radius: 0.85,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
      {
        id: nextId(),
        kind: 'plasma_coil',
        pos: { x: 13.4, y: 16.6 },
        radius: 0.85,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
    ];
    return { meta, boss, rings, props };
  }

  if (bossIndex === 1) {
    // Boss 2: Brood-Matrix Arachna-9 Portrait Arena (18x24)
    const rings: ControlRing[] = [
      {
        id: nextId(),
        mode: 'capture_defend',
        kind: 'war_gate',
        label: 'WAR-GATE (BOYZ)',
        pos: { x: 3.4, y: 9.8 },
        radius: 2.05,
        owner: 'neutral',
        contested: false,
        progress: 0,
        actionTimer: 1.5,
      },
      {
        id: nextId(),
        mode: 'capture_defend',
        kind: 'overclock',
        label: 'OVERCLOCK (-30%)',
        pos: { x: 14.6, y: 9.8 },
        radius: 2.05,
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
        pos: { x: 14.4, y: 18.2 },
        radius: 2.05,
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
        pos: { x: 5.6, y: 14.2 },
        radius: 1.0,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
      {
        id: nextId(),
        kind: 'pillar',
        pos: { x: 12.4, y: 14.2 },
        radius: 1.0,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
      {
        id: nextId(),
        kind: 'plasma_coil',
        pos: { x: 9.0, y: 11.4 },
        radius: 0.85,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
      {
        id: nextId(),
        kind: 'plasma_coil',
        pos: { x: 4.0, y: 17.8 },
        radius: 0.85,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
      {
        id: nextId(),
        kind: 'plasma_coil',
        pos: { x: 13.8, y: 6.2 },
        radius: 0.85,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
    ];
    return { meta, boss, rings, props };
  }

  if (bossIndex === 2) {
    // Boss 3: Magma Overlord Pyrox (Lava Trench Edges + Hold-to-Power Aegis Well + War-Gate!)
    const rings: ControlRing[] = [
      {
        id: nextId(),
        mode: 'capture_defend',
        kind: 'war_gate',
        label: 'WAR-GATE (BOYZ)',
        pos: { x: 3.5, y: 12.2 },
        radius: 2.0,
        owner: 'neutral',
        contested: false,
        progress: 0,
        actionTimer: 1.5,
      },
      {
        id: nextId(),
        mode: 'hold_power',
        kind: 'aegis_well',
        label: 'AEGIS WELL (+DMG)',
        pos: { x: 14.5, y: 12.2 },
        radius: 2.0,
        owner: 'neutral',
        contested: false,
        progress: 0,
        actionTimer: 0,
      },
    ];
    const props: ArenaProp[] = [
      {
        id: nextId(),
        kind: 'pillar',
        pos: { x: 5.4, y: 8.6 },
        radius: 1.0,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
      {
        id: nextId(),
        kind: 'pillar',
        pos: { x: 12.6, y: 8.6 },
        radius: 1.0,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
      {
        id: nextId(),
        kind: 'plasma_coil',
        pos: { x: 9.0, y: 11.4 },
        radius: 0.85,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
      {
        id: nextId(),
        kind: 'plasma_coil',
        pos: { x: 4.4, y: 17.6 },
        radius: 0.85,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
      {
        id: nextId(),
        kind: 'plasma_coil',
        pos: { x: 13.6, y: 17.6 },
        radius: 0.85,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
    ];
    return { meta, boss, rings, props };
  }

  if (bossIndex === 3) {
    // Boss 4: Twin Archons: Solar & Void (Charge-and-Trigger Ion-Strike + War-Gate + Overclock!)
    const rings: ControlRing[] = [
      {
        id: nextId(),
        mode: 'capture_defend',
        kind: 'war_gate',
        label: 'WAR-GATE (BOYZ)',
        pos: { x: 3.4, y: 12.6 },
        radius: 2.0,
        owner: 'neutral',
        contested: false,
        progress: 0,
        actionTimer: 1.5,
      },
      {
        id: nextId(),
        mode: 'charge_trigger',
        kind: 'ion_strike',
        label: 'ION-STRIKE (340!)',
        pos: { x: 9.0, y: 12.6 },
        radius: 2.0,
        owner: 'neutral',
        contested: false,
        progress: 0,
        actionTimer: 0,
      },
      {
        id: nextId(),
        mode: 'capture_defend',
        kind: 'overclock',
        label: 'OVERCLOCK (-30%)',
        pos: { x: 14.6, y: 12.6 },
        radius: 2.0,
        owner: 'neutral',
        contested: false,
        progress: 0,
        actionTimer: 0,
      },
    ];
    const props: ArenaProp[] = [
      {
        id: nextId(),
        kind: 'pillar',
        pos: { x: 5.6, y: 9.2 },
        radius: 1.0,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
      {
        id: nextId(),
        kind: 'pillar',
        pos: { x: 12.4, y: 9.2 },
        radius: 1.0,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
      {
        id: nextId(),
        kind: 'plasma_coil',
        pos: { x: 4.6, y: 17.6 },
        radius: 0.85,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
      {
        id: nextId(),
        kind: 'plasma_coil',
        pos: { x: 13.4, y: 17.6 },
        radius: 0.85,
        intact: true,
        respawnTimer: 0,
        hitFlash: 0,
      },
    ];
    return { meta, boss, rings, props };
  }

  // Boss 5: Da Void-Maw Leviathan (3-Phase Finale — ALL 3 Ring Modes + Pillar LoS Cover + Void Trench Edges!)
  const rings: ControlRing[] = [
    {
      id: nextId(),
      mode: 'capture_defend',
      kind: 'war_gate',
      label: 'WAR-GATE (BOYZ)',
      pos: { x: 3.4, y: 10.6 },
      radius: 2.0,
      owner: 'neutral',
      contested: false,
      progress: 0,
      actionTimer: 1.5,
    },
    {
      id: nextId(),
      mode: 'charge_trigger',
      kind: 'ion_strike',
      label: 'ION-STRIKE (340!)',
      pos: { x: 14.6, y: 10.6 },
      radius: 2.0,
      owner: 'neutral',
      contested: false,
      progress: 0,
      actionTimer: 0,
    },
    {
      id: nextId(),
      mode: 'hold_power',
      kind: 'aegis_well',
      label: 'AEGIS WELL (+DMG)',
      pos: { x: 14.4, y: 18.0 },
      radius: 2.0,
      owner: 'neutral',
      contested: false,
      progress: 0,
      actionTimer: 0,
    },
  ];
  const props: ArenaProp[] = [
    {
      id: nextId(),
      kind: 'pillar',
      pos: { x: 5.2, y: 8.8 },
      radius: 1.0,
      intact: true,
      respawnTimer: 0,
      hitFlash: 0,
    },
    {
      id: nextId(),
      kind: 'pillar',
      pos: { x: 12.8, y: 8.8 },
      radius: 1.0,
      intact: true,
      respawnTimer: 0,
      hitFlash: 0,
    },
    {
      id: nextId(),
      kind: 'pillar',
      pos: { x: 9.0, y: 14.0 },
      radius: 1.0,
      intact: true,
      respawnTimer: 0,
      hitFlash: 0,
    },
    {
      id: nextId(),
      kind: 'plasma_coil',
      pos: { x: 4.0, y: 17.6 },
      radius: 0.85,
      intact: true,
      respawnTimer: 0,
      hitFlash: 0,
    },
    {
      id: nextId(),
      kind: 'plasma_coil',
      pos: { x: 9.0, y: 9.8 },
      radius: 0.85,
      intact: true,
      respawnTimer: 0,
      hitFlash: 0,
    },
  ];
  return { meta, boss, rings, props };
}
