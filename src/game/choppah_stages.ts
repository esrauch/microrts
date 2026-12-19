/**
 * 3 Handcrafted Continuous Rampage Gauntlets for GET TO DA CHOPPAH:
 * Each stage weaves juicy Trooper + Promethium Barrel chain-kill corridors
 * with 3-4 Conceptual Fortified Bunkers & Recurring Laser-Gate Rhythm Blocks,
 * culminating in a 2-Phase Cuphead-Style Mega-Boss guarding the Drop-Choppah!
 */
import type {
  AltarMutationId,
  ChoppahBunker,
  ChoppahBunkerKind,
  ChoppahEnemy,
  ChoppahEnemyKind,
  ChoppahMap,
  ChoppahProp,
  ChoppahStageIndex,
  ChoppahStageMeta,
  ChoppahTile,
} from './choppah_types';
import type { Vec2 } from './mission_types';

export const CHOPPAH_STAGES: readonly ChoppahStageMeta[] = [
  {
    index: 0,
    id: 'volcanic_fortress',
    title: '1. VOLCANIC SCRAP-FORTRESS',
    subtitle: 'Flame-Shutter Bunkers, Laser-Gates & Pink Orbs -> IRON DREAD-WALKER',
    biome: 'volcanic_scrap',
    bossName: 'IRON DREAD-WALKER',
    accentColor: '#f97316',
  },
  {
    index: 1,
    id: 'foundry_railyard',
    title: '2. GILDED FOUNDRY RAIL-YARD',
    subtitle: 'Cyan Shield Pillboxes, Chasm Vaults & Laser Bars -> SIEGE-JUGGERNAUT',
    biome: 'gilded_foundry',
    bossName: 'ARMORED SIEGE-JUGGERNAUT',
    accentColor: '#facc15',
  },
  {
    index: 2,
    id: 'void_citadel',
    title: '3. VOID-MAW CRATER CITADEL',
    subtitle: 'All 3 Bunker Counters & Non-Stop Bullet Hell -> DA VOID-MAW',
    biome: 'void_crater',
    bossName: 'DA VOID-MAW LEVIATHAN',
    accentColor: '#4ade80',
  },
] as const;

export const ALTAR_MUTATION_INFO: Record<
  AltarMutationId,
  { readonly shortName: string; readonly banner: string; readonly color: string }
> = {
  chain_lightning_leap: {
    shortName: 'ZAP-LEAP',
    banner: 'ALTAR SMASHED: CHAIN-LIGHTNING LEAP!!',
    color: '#38bdf8',
  },
  napalm_detonations: {
    shortName: 'NAPALM',
    banner: 'ALTAR SMASHED: NAPALM CHAIN-DETONATIONS!!',
    color: '#f97316',
  },
  twin_harpoon: {
    shortName: 'TWIN KLAW',
    banner: 'ALTAR SMASHED: TWIN KLAW HARPOON!!',
    color: '#facc15',
  },
  reflect_storm: {
    shortName: 'REFLECT+',
    banner: 'ALTAR SMASHED: HYPER PARRY CHOPPA-NADO!!',
    color: '#f472b6',
  },
  carnage_overdrive: {
    shortName: '+15s FURY',
    banner: 'ALTAR SMASHED: +15s CARNAGE OVERDRIVE!!',
    color: '#4ade80',
  },
};

export interface BuiltChoppahStage {
  readonly meta: ChoppahStageMeta;
  readonly map: ChoppahMap;
  readonly spawnPos: Vec2;
  readonly dropChoppahPos: Vec2;
  readonly enemies: ChoppahEnemy[];
  readonly props: ChoppahProp[];
  readonly bunkers: ChoppahBunker[];
  readonly bossId: number;
}

function createMap(width: number, height: number): ChoppahMap {
  return {
    width,
    height,
    tiles: new Array<ChoppahTile>(width * height).fill('ground'),
  };
}

function fillRect(
  map: ChoppahMap,
  x0: number,
  y0: number,
  w: number,
  h: number,
  tile: ChoppahTile,
): void {
  for (let y = Math.max(0, y0); y < Math.min(map.height, y0 + h); y++) {
    for (let x = Math.max(0, x0); x < Math.min(map.width, x0 + w); x++) {
      map.tiles[y * map.width + x] = tile;
    }
  }
}

export function makeChoppahEnemy(
  id: number,
  kind: ChoppahEnemyKind,
  pos: Vec2,
  stageScale: number,
): ChoppahEnemy {
  const s = 1 + stageScale * 0.16;
  if (kind === 'trooper') {
    return {
      id,
      kind,
      isBoss: false,
      name: 'IRON TROOPER',
      pos: { x: pos.x, y: pos.y },
      vx: 0,
      vy: 0,
      heading: Math.PI / 2,
      radius: 0.48,
      speed: 2.9,
      hp: Math.round(42 * s),
      maxHp: Math.round(42 * s),
      damage: 10,
      range: 6.8,
      attackCooldown: 0.45,
      maxAttackCooldown: 1.35,
      hitFlash: 0,
      attackAnimTimer: 0,
      walkCycleDist: 0,
      volatileTimer: 0,
      burnTimer: 0,
      burnTickTimer: 0,
      stunTimer: 0,
      cyanShieldHp: 0,
      cyanShieldMaxHp: 0,
      vulnerableTimer: 0,
      bossPhase: 1,
      bossCycle: 0,
      bossTimer: 0,
      scoreValue: 100,
      awakened: false,
    };
  }
  if (kind === 'warden') {
    // Shock Wardens deploy a frontal ELECTRIC CYAN Riot-Barrier — Harpoon-Rip or Leap behind!
    const shield = Math.round(75 * s);
    return {
      id,
      kind,
      isBoss: false,
      name: 'SHOCK WARDEN',
      pos: { x: pos.x, y: pos.y },
      vx: 0,
      vy: 0,
      heading: Math.PI / 2,
      radius: 0.62,
      speed: 3.0,
      hp: Math.round(105 * s),
      maxHp: Math.round(105 * s),
      damage: 18,
      range: 1.55,
      attackCooldown: 0.35,
      maxAttackCooldown: 1.35,
      hitFlash: 0,
      attackAnimTimer: 0,
      walkCycleDist: 0,
      volatileTimer: 0,
      burnTimer: 0,
      burnTickTimer: 0,
      stunTimer: 0,
      cyanShieldHp: shield,
      cyanShieldMaxHp: shield,
      vulnerableTimer: 0,
      bossPhase: 1,
      bossCycle: 0,
      bossTimer: 0,
      scoreValue: 260,
      awakened: false,
    };
  }
  if (kind === 'walker') {
    return {
      id,
      kind,
      isBoss: false,
      name: 'SIEGE WALKER',
      pos: { x: pos.x, y: pos.y },
      vx: 0,
      vy: 0,
      heading: Math.PI / 2,
      radius: 0.92,
      speed: 1.85,
      hp: Math.round(210 * s),
      maxHp: Math.round(210 * s),
      damage: 26,
      range: 9.2,
      attackCooldown: 0.85,
      maxAttackCooldown: 2.35,
      hitFlash: 0,
      attackAnimTimer: 0,
      walkCycleDist: 0,
      volatileTimer: 0,
      burnTimer: 0,
      burnTickTimer: 0,
      stunTimer: 0,
      cyanShieldHp: 0,
      cyanShieldMaxHp: 0,
      vulnerableTimer: 0,
      bossPhase: 1,
      bossCycle: 0,
      bossTimer: 0,
      scoreValue: 500,
      awakened: false,
    };
  }
  // Colossal 2-Phase Cuphead Stage Bosses!
  const bossName =
    kind === 'boss_walker'
      ? 'IRON DREAD-WALKER'
      : kind === 'boss_juggernaut'
        ? 'ARMORED SIEGE-JUGGERNAUT'
        : 'DA VOID-MAW LEVIATHAN';
  const baseHp = kind === 'boss_walker' ? 1250 : kind === 'boss_juggernaut' ? 1550 : 1900;
  return {
    id,
    kind,
    isBoss: true,
    name: bossName,
    pos: { x: pos.x, y: pos.y },
    vx: 0,
    vy: 0,
    heading: Math.PI / 2,
    radius: kind === 'boss_void_maw' ? 1.85 : 1.45,
    speed: kind === 'boss_void_maw' ? 0.9 : 2.1,
    hp: baseHp,
    maxHp: baseHp,
    damage: 34,
    range: 11.5,
    attackCooldown: 1.2,
    maxAttackCooldown: 2.2,
    hitFlash: 0,
    attackAnimTimer: 0,
    walkCycleDist: 0,
    volatileTimer: 0,
    burnTimer: 0,
    burnTickTimer: 0,
    stunTimer: 0,
    cyanShieldHp: 0,
    cyanShieldMaxHp: 220,
    vulnerableTimer: 0,
    bossPhase: 1,
    bossCycle: 0,
    bossTimer: 2.0,
    scoreValue: 3000,
    awakened: false,
  };
}

function makeProp(
  id: number,
  kind: 'barrel' | 'barricade' | 'altar',
  pos: Vec2,
  mutation?: AltarMutationId,
): ChoppahProp {
  if (kind === 'barrel') {
    return {
      id,
      kind,
      pos: { x: pos.x, y: pos.y },
      radius: 0.56,
      hp: 20,
      maxHp: 20,
      hitFlash: 0,
      destroyed: false,
      fuseTimer: 0,
    };
  }
  if (kind === 'barricade') {
    return {
      id,
      kind,
      pos: { x: pos.x, y: pos.y },
      radius: 0.9,
      hp: 85,
      maxHp: 85,
      hitFlash: 0,
      destroyed: false,
      fuseTimer: 0,
    };
  }
  const mut = mutation ?? 'chain_lightning_leap';
  return {
    id,
    kind: 'altar',
    pos: { x: pos.x, y: pos.y },
    radius: 0.95,
    hp: 65,
    maxHp: 65,
    hitFlash: 0,
    destroyed: false,
    fuseTimer: 0,
    mutation: mut,
    label: ALTAR_MUTATION_INFO[mut].shortName,
  };
}

export function makeBunker(
  id: number,
  kind: ChoppahBunkerKind,
  pos: Vec2,
  stageScale: number,
): ChoppahBunker {
  const s = 1 + stageScale * 0.18;
  const name =
    kind === 'flame_shutter'
      ? 'FLAME-SHUTTER KILLBOX'
      : kind === 'cyan_pillbox'
        ? 'CYAN SHIELD PILLBOX'
        : 'LASER-SWEEP GATEHOUSE';
  const hp = Math.round((kind === 'laser_gate' ? 240 : 280) * s);
  const cyanShield = kind === 'cyan_pillbox' ? Math.round(140 * s) : 0;
  return {
    id,
    kind,
    name,
    pos: { x: pos.x, y: pos.y },
    radius: 1.55,
    hp,
    maxHp: hp,
    destroyed: false,
    hitFlash: 0,
    cycleTimer: 0.9,
    cyclePhase: 'open',
    fireTimer: 1.1,
    fireCount: 0,
    flameRadius: 4.3,
    cyanShieldHp: cyanShield,
    cyanShieldMaxHp: cyanShield,
    vulnerableTimer: 0,
    gateWidth: 9.5,
    gateSweepDist: 13.5,
  };
}

function addSquadPack(
  enemies: ChoppahEnemy[],
  nextId: () => number,
  cx: number,
  cy: number,
  stageScale: number,
  troopers: number,
  wardens: number,
  walkers: number,
): void {
  for (let i = 0; i < troopers; i++) {
    const ang = (i / Math.max(1, troopers)) * Math.PI * 2 + 0.3;
    const rad = troopers > 1 ? 1.55 + (i % 2) * 0.7 : 0;
    enemies.push(
      makeChoppahEnemy(
        nextId(),
        'trooper',
        { x: cx + Math.cos(ang) * rad, y: cy + Math.sin(ang) * rad },
        stageScale,
      ),
    );
  }
  for (let i = 0; i < wardens; i++) {
    const ox = wardens === 1 ? 0 : (i - (wardens - 1) * 0.5) * 2.2;
    enemies.push(makeChoppahEnemy(nextId(), 'warden', { x: cx + ox, y: cy + 1.4 }, stageScale));
  }
  for (let i = 0; i < walkers; i++) {
    const ox = walkers === 1 ? 0 : (i - (walkers - 1) * 0.5) * 3.4;
    enemies.push(makeChoppahEnemy(nextId(), 'walker', { x: cx + ox, y: cy - 1.8 }, stageScale));
  }
}

function addBarricadeRow(
  props: ChoppahProp[],
  nextId: () => number,
  xStart: number,
  xEnd: number,
  y: number,
): void {
  for (let x = xStart; x <= xEnd; x += 2.2) {
    props.push(makeProp(nextId(), 'barricade', { x, y }));
  }
}

export function buildChoppahStage(
  stageIndex: ChoppahStageIndex,
  nextId: () => number,
): BuiltChoppahStage {
  const meta = CHOPPAH_STAGES[stageIndex] ?? CHOPPAH_STAGES[0];
  if (!meta) throw new Error(`Invalid stageIndex ${stageIndex}`);
  const W = 36;
  const H = 104;
  const map = createMap(W, H);

  fillRect(map, 0, 0, W, 3, 'wall');
  fillRect(map, 0, H - 3, W, 3, 'wall');
  fillRect(map, 0, 0, 3, H, 'wall');
  fillRect(map, W - 3, 0, 3, H, 'wall');

  // Main central carnage highway + Boss Extraction Plaza
  fillRect(map, 14, 7, 8, 91, 'road');
  fillRect(map, 6, 5, 24, 15, 'road');

  const spawnPos: Vec2 = { x: 18, y: 96 };
  const dropChoppahPos: Vec2 = { x: 18, y: 8.5 };
  const enemies: ChoppahEnemy[] = [];
  const props: ChoppahProp[] = [];
  const bunkers: ChoppahBunker[] = [];

  if (stageIndex === 0) {
    // =========================================================================
    // STAGE 1: VOLCANIC SCRAP-FORTRESS
    // Teaches all 3 Cuphead Counters cleanly: Flame-Shutter -> Cyan Pillbox -> Laser Gatehouse!
    // =========================================================================
    fillRect(map, 3, 76, 8, 4, 'chasm');
    fillRect(map, 25, 76, 8, 4, 'chasm');
    fillRect(map, 3, 52, 7, 5, 'wall');
    fillRect(map, 26, 52, 7, 5, 'wall');
    fillRect(map, 11, 35, 3, 5, 'chasm');
    fillRect(map, 22, 35, 3, 5, 'chasm');

    // Zone 1 (y=86): Instant warm-up chain pack + red barrel domino!
    addSquadPack(enemies, nextId, 18, 86, 0, 6, 1, 0);
    props.push(
      makeProp(nextId(), 'barrel', { x: 18, y: 86 }),
      makeProp(nextId(), 'barrel', { x: 15.2, y: 84.5 }),
      makeProp(nextId(), 'barrel', { x: 20.8, y: 84.5 }),
    );

    // Zone 2 (y=71): CONCEPTUAL BUNKER #1 — Flame-Shutter Killbox!
    // Cycles molten-orange flame ring & lobs Pink Parryable Orbs -> Time Q Leap straight inside!
    bunkers.push(makeBunker(nextId(), 'flame_shutter', { x: 18, y: 71 }, 0));
    addSquadPack(enemies, nextId, 14, 71, 0, 4, 0, 0);
    addSquadPack(enemies, nextId, 22, 71, 0, 4, 0, 0);
    props.push(makeProp(nextId(), 'altar', { x: 29, y: 67 }, 'chain_lightning_leap'));
    addSquadPack(enemies, nextId, 28, 69, 0, 3, 1, 0);

    // Zone 3 (y=55): CONCEPTUAL BUNKER #2 — Cyan Shield Pillbox + Barrel Courtyard!
    // Rip the Cyan Blast-Shield with RMB Harpoon to blow open the pillbox!
    bunkers.push(makeBunker(nextId(), 'cyan_pillbox', { x: 18, y: 54 }, 0));
    addSquadPack(enemies, nextId, 13, 58, 0, 5, 1, 0);
    addSquadPack(enemies, nextId, 23, 58, 0, 5, 1, 0);
    props.push(
      makeProp(nextId(), 'barrel', { x: 14, y: 56 }),
      makeProp(nextId(), 'barrel', { x: 22, y: 56 }),
    );

    // Zone 4 (y=41): West Altar Alcove (NAPALM) + Barricades + Walker Squad
    addBarricadeRow(props, nextId, 14, 22, 45);
    props.push(makeProp(nextId(), 'altar', { x: 7, y: 42 }, 'napalm_detonations'));
    addSquadPack(enemies, nextId, 8, 43, 0, 4, 1, 0);
    addSquadPack(enemies, nextId, 18, 40, 0, 7, 1, 1);
    props.push(
      makeProp(nextId(), 'barrel', { x: 18, y: 41 }),
      makeProp(nextId(), 'barrel', { x: 15.5, y: 38.5 }),
      makeProp(nextId(), 'barrel', { x: 20.5, y: 38.5 }),
    );

    // Zone 5 (y=26): CONCEPTUAL BUNKER #3 — Laser-Sweep Gatehouse!
    // Launches recurring Molten-Orange Laser Sweep Bars down the highway -> Leap over & smash!
    bunkers.push(makeBunker(nextId(), 'laser_gate', { x: 18, y: 26 }, 0));
    addSquadPack(enemies, nextId, 13, 27, 0, 5, 1, 0);
    addSquadPack(enemies, nextId, 23, 27, 0, 5, 1, 0);
    props.push(
      makeProp(nextId(), 'barrel', { x: 15, y: 24.5 }),
      makeProp(nextId(), 'barrel', { x: 21, y: 24.5 }),
    );

    // Boss Plaza (y=14): 2-Phase IRON DREAD-WALKER!
    const boss = makeChoppahEnemy(nextId(), 'boss_walker', { x: 18, y: 14 }, 0);
    enemies.push(boss);
    addSquadPack(enemies, nextId, 11, 15, 0, 4, 0, 0);
    addSquadPack(enemies, nextId, 25, 15, 0, 4, 0, 0);
    props.push(
      makeProp(nextId(), 'barrel', { x: 11, y: 12 }),
      makeProp(nextId(), 'barrel', { x: 25, y: 12 }),
      makeProp(nextId(), 'barrel', { x: 18, y: 18 }),
    );

    return { meta, map, spawnPos, dropChoppahPos, enemies, props, bunkers, bossId: boss.id };
  }

  if (stageIndex === 1) {
    // =========================================================================
    // STAGE 2: GILDED FOUNDRY RAIL-YARD (Twin Laser-Gates + Chasm Vault Pillbox!)
    // =========================================================================
    fillRect(map, 3, 74, 10, 4, 'chasm');
    fillRect(map, 23, 74, 10, 4, 'chasm');
    fillRect(map, 12, 56, 12, 3, 'chasm');
    fillRect(map, 3, 36, 9, 4, 'wall');
    fillRect(map, 24, 36, 9, 4, 'wall');

    addSquadPack(enemies, nextId, 18, 86, 1, 7, 1, 0);
    props.push(
      makeProp(nextId(), 'barrel', { x: 18, y: 88 }),
      makeProp(nextId(), 'barrel', { x: 16, y: 85 }),
      makeProp(nextId(), 'barrel', { x: 20, y: 85 }),
      makeProp(nextId(), 'barrel', { x: 18, y: 82 }),
    );

    bunkers.push(makeBunker(nextId(), 'laser_gate', { x: 18, y: 69 }, 1));
    addSquadPack(enemies, nextId, 18, 66, 1, 6, 2, 0);
    props.push(makeProp(nextId(), 'altar', { x: 7, y: 66 }, 'twin_harpoon'));

    // Across the Slag Chasm: Flame-Shutter Killbox + Cyan Pillbox pair!
    bunkers.push(makeBunker(nextId(), 'flame_shutter', { x: 18, y: 50 }, 1));
    addSquadPack(enemies, nextId, 14, 51, 1, 4, 1, 1);
    addSquadPack(enemies, nextId, 22, 51, 1, 4, 1, 0);
    props.push(
      makeProp(nextId(), 'barrel', { x: 15, y: 52 }),
      makeProp(nextId(), 'barrel', { x: 21, y: 52 }),
      makeProp(nextId(), 'altar', { x: 29, y: 50 }, 'reflect_storm'),
    );

    bunkers.push(makeBunker(nextId(), 'cyan_pillbox', { x: 14, y: 37 }, 1));
    bunkers.push(makeBunker(nextId(), 'cyan_pillbox', { x: 22, y: 37 }, 1));
    addSquadPack(enemies, nextId, 18, 38, 1, 7, 2, 0);
    props.push(
      makeProp(nextId(), 'barrel', { x: 18, y: 37 }),
      makeProp(nextId(), 'altar', { x: 28, y: 31 }, 'carnage_overdrive'),
    );

    addBarricadeRow(props, nextId, 14, 22, 27);
    bunkers.push(makeBunker(nextId(), 'laser_gate', { x: 18, y: 23 }, 1));
    addSquadPack(enemies, nextId, 18, 24, 1, 8, 1, 1);

    const boss = makeChoppahEnemy(nextId(), 'boss_juggernaut', { x: 18, y: 14 }, 1);
    enemies.push(boss);
    addSquadPack(enemies, nextId, 10, 15, 1, 5, 1, 0);
    addSquadPack(enemies, nextId, 26, 15, 1, 5, 1, 0);
    props.push(
      makeProp(nextId(), 'barrel', { x: 12, y: 13 }),
      makeProp(nextId(), 'barrel', { x: 24, y: 13 }),
      makeProp(nextId(), 'barrel', { x: 18, y: 18 }),
    );

    return { meta, map, spawnPos, dropChoppahPos, enemies, props, bunkers, bossId: boss.id };
  }

  // ===========================================================================
  // STAGE 3: VOID-MAW CRATER CITADEL (All 3 Bunker Types + Maximum Carnage!)
  // ===========================================================================
  fillRect(map, 3, 76, 9, 5, 'chasm');
  fillRect(map, 24, 76, 9, 5, 'chasm');
  fillRect(map, 13, 58, 10, 3, 'chasm');
  fillRect(map, 3, 40, 8, 5, 'chasm');
  fillRect(map, 25, 40, 8, 5, 'chasm');

  addSquadPack(enemies, nextId, 18, 86, 2, 9, 2, 0);
  props.push(
    makeProp(nextId(), 'barrel', { x: 16, y: 87 }),
    makeProp(nextId(), 'barrel', { x: 20, y: 87 }),
    makeProp(nextId(), 'barrel', { x: 18, y: 84 }),
  );

  bunkers.push(makeBunker(nextId(), 'flame_shutter', { x: 18, y: 69 }, 2));
  addSquadPack(enemies, nextId, 18, 67, 2, 8, 2, 1);
  props.push(
    makeProp(nextId(), 'altar', { x: 29, y: 67 }, 'chain_lightning_leap'),
    makeProp(nextId(), 'barrel', { x: 15, y: 69 }),
    makeProp(nextId(), 'barrel', { x: 21, y: 69 }),
  );

  bunkers.push(makeBunker(nextId(), 'cyan_pillbox', { x: 14, y: 51 }, 2));
  bunkers.push(makeBunker(nextId(), 'flame_shutter', { x: 22, y: 51 }, 2));
  addSquadPack(enemies, nextId, 18, 50, 2, 8, 2, 1);
  props.push(
    makeProp(nextId(), 'altar', { x: 7, y: 50 }, 'napalm_detonations'),
    makeProp(nextId(), 'barrel', { x: 18, y: 51 }),
  );

  bunkers.push(makeBunker(nextId(), 'laser_gate', { x: 18, y: 36 }, 2));
  addSquadPack(enemies, nextId, 18, 35, 2, 9, 2, 1);
  props.push(
    makeProp(nextId(), 'altar', { x: 29, y: 34 }, 'carnage_overdrive'),
    makeProp(nextId(), 'barrel', { x: 16, y: 36 }),
    makeProp(nextId(), 'barrel', { x: 20, y: 36 }),
  );

  bunkers.push(makeBunker(nextId(), 'cyan_pillbox', { x: 18, y: 24 }, 2));
  addSquadPack(enemies, nextId, 18, 23, 2, 9, 2, 2);
  props.push(
    makeProp(nextId(), 'barrel', { x: 15, y: 24 }),
    makeProp(nextId(), 'barrel', { x: 21, y: 24 }),
  );

  const boss = makeChoppahEnemy(nextId(), 'boss_void_maw', { x: 18, y: 13.5 }, 2);
  enemies.push(boss);
  addSquadPack(enemies, nextId, 10, 15, 2, 5, 1, 0);
  addSquadPack(enemies, nextId, 26, 15, 2, 5, 1, 0);
  props.push(
    makeProp(nextId(), 'barrel', { x: 11, y: 12 }),
    makeProp(nextId(), 'barrel', { x: 25, y: 12 }),
    makeProp(nextId(), 'barrel', { x: 18, y: 18 }),
  );

  return { meta, map, spawnPos, dropChoppahPos, enemies, props, bunkers, bossId: boss.id };
}
