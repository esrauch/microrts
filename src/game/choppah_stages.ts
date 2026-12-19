/**
 * 3 Handcrafted Continuous Rampage Gauntlets for GET TO DA CHOPPAH:
 * 1. VOLCANIC SCRAP-FORTRESS (Boss: IRON DREAD-WALKER)
 * 2. GILDED FOUNDRY RAIL-YARD (Boss: ARMORED SIEGE-JUGGERNAUT)
 * 3. VOID-MAW CRATER CITADEL (Boss: DA VOID-MAW LEVIATHAN)
 *
 * Each gauntlet is a vertical 36x104 destructible corridor packed with our tight
 * 3-archetype enemy roster (Iron Trooper, Shock Warden, Siege Walker), explosive
 * Promethium Fuel Barrel domino clusters, destructible Steel Barricades, and
 * zero-pause smashable War-God Altars leading straight to the Drop-Choppah!
 */
import type {
  AltarMutationId,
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
    subtitle: 'Smash through lava bastions & fuel depots -> IRON DREAD-WALKER',
    biome: 'volcanic_scrap',
    bossName: 'IRON DREAD-WALKER',
    accentColor: '#f97316',
  },
  {
    index: 1,
    id: 'foundry_railyard',
    title: '2. GILDED FOUNDRY RAIL-YARD',
    subtitle: 'Vault slag chasms & chain-detonate barrel alleys -> SIEGE-JUGGERNAUT',
    biome: 'gilded_foundry',
    bossName: 'ARMORED SIEGE-JUGGERNAUT',
    accentColor: '#facc15',
  },
  {
    index: 2,
    id: 'void_citadel',
    title: '3. VOID-MAW CRATER CITADEL',
    subtitle: 'Carve through plasma citadels & walker batteries -> DA VOID-MAW',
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
    banner: 'ALTAR SMASHED: HYPER REFLECT CHOPPA-NADO!!',
    color: '#c084fc',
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
      range: 6.4,
      attackCooldown: 0.4,
      maxAttackCooldown: 1.25,
      hitFlash: 0,
      attackAnimTimer: 0,
      walkCycleDist: 0,
      volatileTimer: 0,
      burnTimer: 0,
      burnTickTimer: 0,
      stunTimer: 0,
      bossCycle: 0,
      bossTimer: 0,
      scoreValue: 100,
      awakened: false,
    };
  }
  if (kind === 'warden') {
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
      speed: 3.1,
      hp: Math.round(108 * s),
      maxHp: Math.round(108 * s),
      damage: 18,
      range: 1.55,
      attackCooldown: 0.3,
      maxAttackCooldown: 1.35,
      hitFlash: 0,
      attackAnimTimer: 0,
      walkCycleDist: 0,
      volatileTimer: 0,
      burnTimer: 0,
      burnTickTimer: 0,
      stunTimer: 0,
      bossCycle: 0,
      bossTimer: 0,
      scoreValue: 240,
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
      hp: Math.round(215 * s),
      maxHp: Math.round(215 * s),
      damage: 26,
      range: 8.6,
      attackCooldown: 0.8,
      maxAttackCooldown: 2.35,
      hitFlash: 0,
      attackAnimTimer: 0,
      walkCycleDist: 0,
      volatileTimer: 0,
      burnTimer: 0,
      burnTickTimer: 0,
      stunTimer: 0,
      bossCycle: 0,
      bossTimer: 0,
      scoreValue: 480,
      awakened: false,
    };
  }
  // Colossal Stage Bosses!
  const bossName =
    kind === 'boss_walker'
      ? 'IRON DREAD-WALKER'
      : kind === 'boss_juggernaut'
        ? 'ARMORED SIEGE-JUGGERNAUT'
        : 'DA VOID-MAW LEVIATHAN';
  const baseHp = kind === 'boss_walker' ? 1150 : kind === 'boss_juggernaut' ? 1450 : 1800;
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
    range: 10.5,
    attackCooldown: 1.1,
    maxAttackCooldown: 2.1,
    hitFlash: 0,
    attackAnimTimer: 0,
    walkCycleDist: 0,
    volatileTimer: 0,
    burnTimer: 0,
    burnTickTimer: 0,
    stunTimer: 0,
    bossCycle: 0,
    bossTimer: 2.4,
    scoreValue: 2500,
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
    const ox = wardens === 1 ? 0 : (i - (wardens - 1) * 0.5) * 2.1;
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

  // Outer perimeter walls
  fillRect(map, 0, 0, W, 3, 'wall');
  fillRect(map, 0, H - 3, W, 3, 'wall');
  fillRect(map, 0, 0, 3, H, 'wall');
  fillRect(map, W - 3, 0, 3, H, 'wall');

  // Main central carnage highway from south drop-in (y=96) straight to north Choppah Pad (y=9)!
  fillRect(map, 14, 7, 8, 91, 'road');
  // Boss Extraction Plaza at North
  fillRect(map, 6, 5, 24, 15, 'road');

  const spawnPos: Vec2 = { x: 18, y: 96 };
  const dropChoppahPos: Vec2 = { x: 18, y: 8.5 };
  const enemies: ChoppahEnemy[] = [];
  const props: ChoppahProp[] = [];

  if (stageIndex === 0) {
    // =========================================================================
    // STAGE 1: VOLCANIC SCRAP-FORTRESS (Lava trenches + Barrel kill-pockets!)
    // =========================================================================
    fillRect(map, 3, 76, 8, 4, 'chasm');
    fillRect(map, 25, 76, 8, 4, 'chasm');
    fillRect(map, 3, 52, 7, 5, 'wall');
    fillRect(map, 26, 52, 7, 5, 'wall');
    fillRect(map, 11, 35, 3, 5, 'chasm');
    fillRect(map, 22, 35, 3, 5, 'chasm');

    // Zone 1 (y=86): Instant warm-up chain pack + red barrel right in front!
    addSquadPack(enemies, nextId, 18, 86, 0, 6, 1, 0);
    props.push(
      makeProp(nextId(), 'barrel', { x: 18, y: 86 }),
      makeProp(nextId(), 'barrel', { x: 15.2, y: 84.5 }),
      makeProp(nextId(), 'barrel', { x: 20.8, y: 84.5 }),
    );

    // Zone 2 (y=72): Destructible Steel Barricade Gate + Trooper firing line
    addBarricadeRow(props, nextId, 14, 22, 75);
    props.push(
      makeProp(nextId(), 'barrel', { x: 13.2, y: 74 }),
      makeProp(nextId(), 'barrel', { x: 22.8, y: 74 }),
    );
    addSquadPack(enemies, nextId, 18, 70, 0, 7, 2, 0);
    // East Altar Alcove (y=68): CHAIN-LIGHTNING LEAP!
    props.push(makeProp(nextId(), 'altar', { x: 29, y: 67 }, 'chain_lightning_leap'));
    addSquadPack(enemies, nextId, 28, 69, 0, 4, 1, 0);

    // Zone 3 (y=58): Slag Courtyard — Twin Barrel Dominoes + First Siege Walker!
    addSquadPack(enemies, nextId, 13, 58, 0, 5, 1, 0);
    addSquadPack(enemies, nextId, 23, 58, 0, 5, 1, 0);
    addSquadPack(enemies, nextId, 18, 53, 0, 4, 1, 1);
    props.push(
      makeProp(nextId(), 'barrel', { x: 14, y: 57 }),
      makeProp(nextId(), 'barrel', { x: 18, y: 56 }),
      makeProp(nextId(), 'barrel', { x: 22, y: 57 }),
    );

    // Zone 4 (y=42): West Altar Alcove (NAPALM DETONATIONS) + Barricade Gauntlet
    addBarricadeRow(props, nextId, 14, 22, 46);
    props.push(makeProp(nextId(), 'altar', { x: 7, y: 42 }, 'napalm_detonations'));
    addSquadPack(enemies, nextId, 8, 43, 0, 4, 1, 0);
    addSquadPack(enemies, nextId, 18, 40, 0, 8, 2, 1);
    props.push(
      makeProp(nextId(), 'barrel', { x: 18, y: 41 }),
      makeProp(nextId(), 'barrel', { x: 16, y: 38.5 }),
      makeProp(nextId(), 'barrel', { x: 20, y: 38.5 }),
    );

    // Zone 5 (y=27): Final Gate Breach before Boss Plaza
    addBarricadeRow(props, nextId, 14, 22, 30);
    addSquadPack(enemies, nextId, 18, 25, 0, 8, 2, 1);
    props.push(
      makeProp(nextId(), 'barrel', { x: 15, y: 26 }),
      makeProp(nextId(), 'barrel', { x: 21, y: 26 }),
      makeProp(nextId(), 'barrel', { x: 18, y: 23 }),
    );

    // Boss Plaza (y=13): IRON DREAD-WALKER + flanking barrels & troopers!
    const boss = makeChoppahEnemy(nextId(), 'boss_walker', { x: 18, y: 14 }, 0);
    enemies.push(boss);
    addSquadPack(enemies, nextId, 11, 15, 0, 4, 1, 0);
    addSquadPack(enemies, nextId, 25, 15, 0, 4, 1, 0);
    props.push(
      makeProp(nextId(), 'barrel', { x: 11, y: 12 }),
      makeProp(nextId(), 'barrel', { x: 25, y: 12 }),
      makeProp(nextId(), 'barrel', { x: 18, y: 18 }),
    );

    return { meta, map, spawnPos, dropChoppahPos, enemies, props, bossId: boss.id };
  }

  if (stageIndex === 1) {
    // =========================================================================
    // STAGE 2: GILDED FOUNDRY RAIL-YARD (Leap-vault chasms & dense barrel alleys!)
    // =========================================================================
    fillRect(map, 3, 74, 10, 4, 'chasm');
    fillRect(map, 23, 74, 10, 4, 'chasm');
    fillRect(map, 12, 56, 12, 3, 'chasm'); // Center chasm — Leap-Krump right over it!
    fillRect(map, 3, 36, 9, 4, 'wall');
    fillRect(map, 24, 36, 9, 4, 'wall');

    // Zone 1 (y=86): Dense barrel domino chain!
    addSquadPack(enemies, nextId, 18, 86, 1, 7, 1, 0);
    props.push(
      makeProp(nextId(), 'barrel', { x: 18, y: 88 }),
      makeProp(nextId(), 'barrel', { x: 16, y: 85 }),
      makeProp(nextId(), 'barrel', { x: 20, y: 85 }),
      makeProp(nextId(), 'barrel', { x: 18, y: 82 }),
    );

    // Zone 2 (y=70): Barricade wall + Twin Harpoon Altar
    addBarricadeRow(props, nextId, 14, 22, 72);
    addSquadPack(enemies, nextId, 18, 67, 1, 7, 2, 1);
    props.push(makeProp(nextId(), 'altar', { x: 7, y: 66 }, 'twin_harpoon'));
    addSquadPack(enemies, nextId, 8, 67, 1, 4, 1, 0);

    // Zone 3 (y=52): Center Slag Chasm — Vault across straight onto Walker battery!
    addSquadPack(enemies, nextId, 18, 51, 1, 6, 2, 2);
    props.push(
      makeProp(nextId(), 'barrel', { x: 15, y: 52 }),
      makeProp(nextId(), 'barrel', { x: 21, y: 52 }),
      makeProp(nextId(), 'altar', { x: 29, y: 50 }, 'reflect_storm'),
    );

    // Zone 4 (y=38): Dual Shield-Warden Kill Hall + Overdrive Clock Altar
    addBarricadeRow(props, nextId, 13, 23, 42);
    addSquadPack(enemies, nextId, 18, 37, 1, 8, 3, 1);
    props.push(
      makeProp(nextId(), 'barrel', { x: 16, y: 38 }),
      makeProp(nextId(), 'barrel', { x: 20, y: 38 }),
      makeProp(nextId(), 'altar', { x: 28, y: 31 }, 'carnage_overdrive'),
    );

    // Zone 5 (y=25): Final Heavy Barricade Line
    addBarricadeRow(props, nextId, 14, 22, 27);
    addSquadPack(enemies, nextId, 18, 24, 1, 9, 2, 2);
    props.push(
      makeProp(nextId(), 'barrel', { x: 14, y: 24 }),
      makeProp(nextId(), 'barrel', { x: 18, y: 24 }),
      makeProp(nextId(), 'barrel', { x: 22, y: 24 }),
    );

    // Boss Plaza: ARMORED SIEGE-JUGGERNAUT!
    const boss = makeChoppahEnemy(nextId(), 'boss_juggernaut', { x: 18, y: 14 }, 1);
    enemies.push(boss);
    addSquadPack(enemies, nextId, 10, 15, 1, 5, 1, 0);
    addSquadPack(enemies, nextId, 26, 15, 1, 5, 1, 0);
    props.push(
      makeProp(nextId(), 'barrel', { x: 12, y: 13 }),
      makeProp(nextId(), 'barrel', { x: 24, y: 13 }),
      makeProp(nextId(), 'barrel', { x: 18, y: 18 }),
    );

    return { meta, map, spawnPos, dropChoppahPos, enemies, props, bossId: boss.id };
  }

  // ===========================================================================
  // STAGE 3: VOID-MAW CRATER CITADEL (Maximum Carnage Finale!)
  // ===========================================================================
  fillRect(map, 3, 76, 9, 5, 'chasm');
  fillRect(map, 24, 76, 9, 5, 'chasm');
  fillRect(map, 13, 58, 10, 3, 'chasm');
  fillRect(map, 3, 40, 8, 5, 'chasm');
  fillRect(map, 25, 40, 8, 5, 'chasm');

  // Zone 1 (y=86): Explosive opening blitz
  addSquadPack(enemies, nextId, 18, 86, 2, 9, 2, 0);
  props.push(
    makeProp(nextId(), 'barrel', { x: 16, y: 87 }),
    makeProp(nextId(), 'barrel', { x: 20, y: 87 }),
    makeProp(nextId(), 'barrel', { x: 18, y: 84 }),
  );

  // Zone 2 (y=70): Heavy Citadel Gate + Chain-Lightning Leap Altar
  addBarricadeRow(props, nextId, 13, 23, 73);
  addSquadPack(enemies, nextId, 18, 68, 2, 8, 2, 2);
  props.push(
    makeProp(nextId(), 'altar', { x: 29, y: 67 }, 'chain_lightning_leap'),
    makeProp(nextId(), 'barrel', { x: 15, y: 69 }),
    makeProp(nextId(), 'barrel', { x: 21, y: 69 }),
  );

  // Zone 3 (y=52): Chasm Vault into Double Walker Slaughter Hall + Napalm Altar
  addSquadPack(enemies, nextId, 18, 51, 2, 9, 3, 2);
  props.push(
    makeProp(nextId(), 'altar', { x: 7, y: 50 }, 'napalm_detonations'),
    makeProp(nextId(), 'barrel', { x: 14, y: 52 }),
    makeProp(nextId(), 'barrel', { x: 18, y: 50 }),
    makeProp(nextId(), 'barrel', { x: 22, y: 52 }),
  );

  // Zone 4 (y=36): Twin Barricade Gauntlet + Carnage Overdrive Altar
  addBarricadeRow(props, nextId, 14, 22, 40);
  addSquadPack(enemies, nextId, 18, 35, 2, 10, 3, 2);
  props.push(
    makeProp(nextId(), 'altar', { x: 29, y: 34 }, 'carnage_overdrive'),
    makeProp(nextId(), 'barrel', { x: 16, y: 36 }),
    makeProp(nextId(), 'barrel', { x: 20, y: 36 }),
  );

  // Zone 5 (y=24): Inner Sanctum Defense Line
  addBarricadeRow(props, nextId, 13, 23, 27);
  addSquadPack(enemies, nextId, 18, 23, 2, 10, 3, 2);
  props.push(
    makeProp(nextId(), 'barrel', { x: 15, y: 24 }),
    makeProp(nextId(), 'barrel', { x: 18, y: 22 }),
    makeProp(nextId(), 'barrel', { x: 21, y: 24 }),
  );

  // Boss Plaza: DA VOID-MAW LEVIATHAN!
  const boss = makeChoppahEnemy(nextId(), 'boss_void_maw', { x: 18, y: 13.5 }, 2);
  enemies.push(boss);
  addSquadPack(enemies, nextId, 10, 15, 2, 5, 2, 0);
  addSquadPack(enemies, nextId, 26, 15, 2, 5, 2, 0);
  props.push(
    makeProp(nextId(), 'barrel', { x: 11, y: 12 }),
    makeProp(nextId(), 'barrel', { x: 25, y: 12 }),
    makeProp(nextId(), 'barrel', { x: 18, y: 18 }),
  );

  return { meta, map, spawnPos, dropChoppahPos, enemies, props, bossId: boss.id };
}
