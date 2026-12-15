/**
 * Pure deterministic data model for BREACH BOYZ (v2.1 War-Glyphs + 8x12 Countable Block Grid).
 * Strictly zero Canvas, DOM, Web Audio, or wall-clock / Math.random dependencies.
 */

export const GRID_COLS = 8 as const;
export const GRID_ROWS = 12 as const;
export const TILE_SIZE = 42 as const;
export const TOWER_WIDTH = 336 as const; // 8 * 42
export const TOWER_HEIGHT = 504 as const; // 12 * 42

export const MAT_AIR = 0 as const;
export const MAT_SOFT = 1 as const;
export const MAT_REINFORCED = 2 as const;
export const MAT_STEEL = 3 as const;
export const MAT_GLASS = 4 as const;
export const MAT_LAVA = 5 as const;
export const MAT_RUBBLE = 6 as const;

export type TerrainMat =
  | typeof MAT_AIR
  | typeof MAT_SOFT
  | typeof MAT_REINFORCED
  | typeof MAT_STEEL
  | typeof MAT_GLASS
  | typeof MAT_LAVA
  | typeof MAT_RUBBLE;

export type ToyId = 'rokkit' | 'nob' | 'junk' | 'burna' | 'drill' | 'squig';

export const TOY_ORDER: readonly ToyId[] = ['rokkit', 'nob', 'junk', 'burna', 'drill', 'squig'];

export type PodRate = 'hold' | 'norm' | 'rush';

/** Direction override for directional War-Glyphs (BURNA, JUNK): 0 = triggering Boy's facing. */
export type GlyphDir = 0 | -1 | 1;

export interface WarGlyph {
  id: number;
  glyph: ToyId;
  col: number;
  row: number;
  dir: GlyphDir;
  placedAt: number;
}

export interface GhostHint {
  glyph: ToyId;
  col: number;
  row: number;
  dir?: GlyphDir | undefined;
}

export interface ToyMeta {
  id: ToyId;
  label: string;
  shortLabel: string;
  hotkey: string;
  directional: boolean;
  desc: string;
}

export const TOY_META: Record<ToyId, ToyMeta> = {
  rokkit: {
    id: 'rokkit',
    label: 'Rokkit-Trailblazer',
    shortLabel: 'ROKKIT',
    hotkey: '1',
    directional: false,
    desc: 'Tile order: permanent climber + safe-landing retro-thrusters! Can be placed mid-shaft.',
  },
  nob: {
    id: 'nob',
    label: 'Shield-Nob Blocker',
    shortLabel: 'NOB',
    hotkey: '2',
    directional: false,
    desc: 'Tile order: plants shield, bounces Boyz & blocks lasers forever! Free with DRILL on his tile.',
  },
  junk: {
    id: 'junk',
    label: 'Scrap-Ramp / Bridge',
    shortLabel: 'JUNK',
    hotkey: '3',
    directional: true,
    desc: 'Tile order: pours a 45° ramp (up 3 blocks indoors) or a flush lava/gap bridge! Tap again to flip.',
  },
  burna: {
    id: 'burna',
    label: 'Burna-Basher',
    shortLabel: 'BURNA',
    hotkey: '4',
    directional: true,
    desc: 'Tile order: torches horizontal tunnel (up to 4 blocks) & roasts Troopers, Turrets & Wardens!',
  },
  drill: {
    id: 'drill',
    label: 'Stompa-Drill',
    shortLabel: 'DRILL',
    hotkey: '5',
    directional: false,
    desc: 'Tile order: digs straight down! Stop at pit depth with a glyph below, or place on a Nob to free him.',
  },
  squig: {
    id: 'squig',
    label: 'Red Squig-Bomber',
    shortLabel: 'SQUIG',
    hotkey: '6',
    directional: false,
    desc: 'Tile order: fixed 1.5s heavy blast (1.5-block radius) breaking Reinforced walls, Bunkers & Walkers!',
  },
};

export type OrcState =
  'charging' | 'climbing' | 'gliding' | 'nob' | 'burna' | 'drilling' | 'squig' | 'falling';

export type TierId = 1 | 2 | 3 | 4;
export type TierTheme = 'scrapyard' | 'foundry' | 'citadel' | 'void_maw';

export interface DirtyRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface TerrainGrid {
  width: number;
  height: number;
  cells: Uint8Array;
  dirty: DirtyRect | null;
  revision: number;
}

export interface DropPodSpec {
  x: number;
  y: number;
  dir: 1 | -1;
}

export interface OrcEntity {
  id: number;
  x: number;
  y: number; // feet baseline position
  vx: number;
  vy: number;
  dir: 1 | -1;
  state: OrcState;
  hasRokkit: boolean;
  fallStartY: number;
  safeLanding: boolean;
  squigFuse: number;
  burnaTimer: number;
  burnaDist: number;
  burnaCarvedAny: boolean;
  drillDepth: number;
  shieldFlash: number;
  animTime: number;
  alive: boolean;
  breached: boolean;
  contraptionCd: Record<number, number>;
  /** Last glyph id triggered by this Boy (prevents re-triggering same tile frame-0). */
  lastGlyphId: number;
}

export type EnemyKind =
  | 'trooper'
  | 'warden'
  | 'laser_turret'
  | 'bunker'
  | 'siege_walker'
  | 'reactor_core'
  | 'power_switch'
  | 'void_maw';

export interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number; // base/feet center
  width: number;
  height: number;
  dir: 1 | -1;
  alive: boolean;
  fireCooldown: number;
  attackAnim: number;
  animTime: number;
  /** Vision / laser sightline reach in px (for binary zap enemies). */
  sightRange: number;
  /** Optional link ID (power_switch disables matching laser_gate / laser_turret). */
  linkId?: string | undefined;
  /** Patrol range for mobile troopers / wardens / walkers. */
  patrolMinX?: number | undefined;
  patrolMaxX?: number | undefined;
  /** Void-Maw Boss fields (Stage 20). */
  bossArmorHits?: number | undefined;
  bossVulnerable?: boolean | undefined;
  bossStunTimer?: number | undefined;
}

export type ContraptionKind =
  'klona_vat' | 'tellyporta' | 'jump_pad' | 'one_way' | 'laser_gate' | 'loot_crate' | 'stalactite';

export interface Contraption {
  id: number;
  kind: ContraptionKind;
  x: number;
  y: number;
  width: number;
  height: number;
  active: boolean;
  linkId?: string | undefined;
  vx?: number | undefined;
  vy?: number | undefined;
  dir?: 1 | -1 | undefined;
  rewardToy?: ToyId | undefined;
  rewardCount?: number | undefined;
  pulseTimer: number;
  falling?: boolean | undefined;
  fallVy?: number | undefined;
}

export type VfxKind =
  | 'explosion_small'
  | 'explosion_big'
  | 'nuke_ring'
  | 'shockwave_ring'
  | 'slash'
  | 'flame_puff'
  | 'muzzle_spark'
  | 'laser_beam'
  | 'portal_flash'
  | 'klona_pop'
  | 'blood_splat'
  | 'floating_text';

export interface VfxEvent {
  id: number;
  kind: VfxKind;
  x: number;
  y: number;
  x2?: number | undefined;
  y2?: number | undefined;
  vx?: number | undefined;
  vy?: number | undefined;
  dir?: 1 | -1 | undefined;
  radius?: number | undefined;
  age: number;
  duration: number;
  text?: string | undefined;
  color?: string | undefined;
}

export type AudioEvent =
  | 'choppa'
  | 'dakka'
  | 'burna'
  | 'drill_buzz'
  | 'shield_clang'
  | 'rokkit_whoosh'
  | 'squig_squeal'
  | 'junk_slam'
  | 'klona_pop'
  | 'portal_warp'
  | 'jump_pad'
  | 'loot_pickup'
  | 'core_breach'
  | 'explosion_small'
  | 'explosion_big'
  | 'splat'
  | 'waaagh'
  | 'victory_surf'
  | 'defeat_wipeout'
  | 'error';

export type TerrainShape =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; mat: TerrainMat }
  | { kind: 'circle'; cx: number; cy: number; r: number; mat: TerrainMat }
  | {
      kind: 'slope';
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      thickness: number;
      mat: TerrainMat;
    };

export interface StageEnemySpawn {
  kind: EnemyKind;
  x: number;
  y: number;
  dir?: 1 | -1 | undefined;
  sightRange?: number | undefined;
  linkId?: string | undefined;
  patrolMinX?: number | undefined;
  patrolMaxX?: number | undefined;
}

export interface StageContraptionSpawn {
  kind: ContraptionKind;
  x: number;
  y: number;
  width?: number | undefined;
  height?: number | undefined;
  linkId?: string | undefined;
  vx?: number | undefined;
  vy?: number | undefined;
  dir?: 1 | -1 | undefined;
  rewardToy?: ToyId | undefined;
  rewardCount?: number | undefined;
}

export interface StageSpec {
  id: number; // 1..20
  tier: TierId;
  stageInTier: 1 | 2 | 3 | 4 | 5;
  tierName: string;
  name: string;
  subtitle: string;
  theme: TierTheme;
  width: number;
  height: number;
  dropPods: readonly DropPodSpec[];
  totalOrcs: number;
  breachQuota: number; // N of M Boyz required in Core Chamber to detonate!
  parBreach: number; // 2-Star / 3-Star overkill breach count
  parTimeSec: number;
  timeLimitSec: number;
  spawnInterval: number;
  toys: Record<ToyId, number>;
  wargodTip: string;
  ghostHint?: GhostHint | undefined;
  /** Optional stage ID this Mayhem stage remixes (used by CI remix cross-failure gate). */
  remixOf?: number | undefined;
  terrain: TerrainShape[];
  enemies: StageEnemySpawn[];
  contraptions: StageContraptionSpawn[];
}

export type GamePhase = 'playing' | 'victory' | 'defeat';

export interface StageResult {
  stageId: number;
  victory: boolean;
  stars: 0 | 1 | 2 | 3;
  breached: number;
  breachQuota: number;
  parBreach: number;
  cratesCollected: number;
  cratesTotal: number;
  elapsedSec: number;
  parTimeSec: number;
  kills: number;
  wargodLine: string;
}

export interface GameState {
  stage: StageSpec;
  terrain: TerrainGrid;
  phase: GamePhase;
  podRate: PodRate;
  time: number;
  simStep: number;
  spawnTimer: number;
  nextPodIndex: number;
  orcsRemainingInPod: number;
  orcsSpawned: number;
  orcsBreached: number;
  orcsLost: number;
  orcsCloned: number;
  enemiesKilled: number;
  cratesCollected: number;
  cratesTotal: number;
  toys: Record<ToyId, number>;
  glyphs: WarGlyph[];
  orcs: OrcEntity[];
  enemies: EnemyEntity[];
  contraptions: Contraption[];
  vfx: VfxEvent[];
  audioQueue: AudioEvent[];
  nextEntityId: number;
  bannerText: string;
  bannerTimer: number;
  screenShake: number;
  result: StageResult | null;
}

export interface StageBestRecord {
  stars: 0 | 1 | 2 | 3;
  bestBreached: number;
  bestTimeSec: number;
  cleared: boolean;
}

export interface BreachProgress {
  stages: Record<number, StageBestRecord>;
  muted: boolean;
  unlockAll: boolean;
  totalBreaches: number;
  totalSplats: number;
}
