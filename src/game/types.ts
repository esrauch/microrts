/**
 * Core pure data model for BREACH BOYZ ("Good Vibrations, Bad Structural Integrity").
 * Strictly free of Canvas, DOM, and Web Audio types.
 */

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

export type ToyId = 'rokkit' | 'bazooka' | 'squig' | 'burna' | 'junk_pour' | 'purple';

export const TOY_ORDER: readonly ToyId[] = [
  'rokkit',
  'bazooka',
  'squig',
  'burna',
  'junk_pour',
  'purple',
];

export interface ToyMeta {
  id: ToyId;
  label: string;
  shortLabel: string;
  hotkey: string;
  mode: 'aim_orc' | 'tap_orc' | 'drop_sky' | 'splash_area';
  desc: string;
}

export const TOY_META: Record<ToyId, ToyMeta> = {
  rokkit: {
    id: 'rokkit',
    label: 'Swipe-to-Rokkit',
    shortLabel: 'ROKKIT',
    hotkey: '1',
    mode: 'aim_orc',
    desc: 'Drag near an Orc to launch in 0.25x Bullet-Time. Hold near flying Orc to gust-steer!',
  },
  bazooka: {
    id: 'bazooka',
    label: 'Shockwave Bazooka',
    shortLabel: 'BAZOOKA',
    hotkey: '2',
    mode: 'aim_orc',
    desc: 'Drag anywhere to aim & fire a heavy crater rocket from your nearest Boy!',
  },
  squig: {
    id: 'squig',
    label: 'Red Squig-Bomber',
    shortLabel: 'SQUIG',
    hotkey: '3',
    mode: 'tap_orc',
    desc: '2x crimson sprint & leap! Blows a massive breach on impact or instant mid-air tap!',
  },
  burna: {
    id: 'burna',
    label: 'Overcharged Burna-Jet',
    shortLabel: 'BURNA',
    hotkey: '4',
    mode: 'tap_orc',
    desc: '1.5s roaring flame jet carving soft walls & roasting Troopers and Shield Wardens.',
  },
  junk_pour: {
    id: 'junk_pour',
    label: 'Orbital Junk-Pour',
    shortLabel: 'JUNK',
    hotkey: '5',
    mode: 'drop_sky',
    desc: 'Slam a flaming hot-rod buggy from orbit to squish foes & pour a rubble ramp / lava-plug!',
  },
  purple: {
    id: 'purple',
    label: 'Purple Paint Splash',
    shortLabel: 'PURPLE',
    hotkey: '6',
    mode: 'splash_area',
    desc: 'Coats Boyz in sneaky purple paint (5s) — Laser Gates, Turrets & Troopers ignore them!',
  },
};

export type OrcState =
  'charging' | 'rokkit' | 'squig_sprint' | 'burna' | 'falling' | 'chopping' | 'knockback';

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

export interface OrcEntity {
  id: number;
  x: number;
  y: number; // feet baseline position
  vx: number;
  vy: number;
  dir: 1 | -1;
  hp: number;
  maxHp: number;
  state: OrcState;
  fallStartY: number;
  safeLanding: boolean;
  rokkitFuel: number;
  rokkitMaxFuel: number;
  squigFuse: number;
  burnaTimer: number;
  purpleTimer: number;
  attackTimer: number;
  attackCooldown: number;
  animTime: number;
  alive: boolean;
  /** Cooldown per contraption id so an Orc doesn't infinitely re-trigger a Klona-Vat or Tellyporta. */
  contraptionCd: Record<number, number>;
}

export type EnemyKind =
  | 'trooper'
  | 'warden'
  | 'laser_turret'
  | 'bunker'
  | 'siege_walker'
  | 'reactor_core'
  | 'power_switch'
  | 'void_nest'
  | 'void_brood'
  | 'void_maw';

export interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number; // feet/base baseline
  width: number;
  height: number;
  dir: 1 | -1;
  hp: number;
  maxHp: number;
  alive: boolean;
  fireCooldown: number;
  attackAnim: number;
  hitFlash: number;
  animTime: number;
  /** Optional link ID (for power_switch disabling matching laser_gate). */
  linkId?: string | undefined;
  /** Patrol min/max X for mobile troopers/wardens/walkers/brood. */
  patrolMinX?: number | undefined;
  patrolMaxX?: number | undefined;
  /** Boss telegraph state for Stage 16 Void-Maw. */
  bossPhase?: number | undefined;
  bossTelegraph?: number | undefined;
  bossAction?: 'idle' | 'acid_spit' | 'spawn_brood' | 'slam' | undefined;
}

export type ContraptionKind =
  'klona_vat' | 'tellyporta' | 'jump_pad' | 'one_way' | 'laser_gate' | 'loot_crate' | 'stalactite';

export interface Contraption {
  id: number;
  kind: ContraptionKind;
  x: number;
  y: number; // base/bottom center (or top center for stalactite/laser_gate)
  width: number;
  height: number;
  active: boolean;
  /** For tellyporta pair or laser_gate <-> power_switch link. */
  linkId?: string | undefined;
  /** For tellyporta exit or jump_pad launch impulse. */
  vx?: number | undefined;
  vy?: number | undefined;
  /** For one_way gate allowed direction. */
  dir?: 1 | -1 | undefined;
  /** For loot_crate reward toy & count. */
  rewardToy?: ToyId | undefined;
  rewardCount?: number | undefined;
  /** Visual pulse timer. */
  pulseTimer: number;
  /** For stalactite falling state on Stage 15/16. */
  falling?: boolean | undefined;
  fallVy?: number | undefined;
}

export type ProjectileKind = 'bazooka' | 'dir_laser' | 'walker_shell' | 'void_acid';

export interface Projectile {
  id: number;
  kind: ProjectileKind;
  fromPlayer: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  damage: number;
  blastRadius: number;
  carvePower: 0 | 1 | 2;
  life: number;
  alive: boolean;
}

export interface FallingJunk {
  id: number;
  x: number;
  y: number;
  vy: number;
  grains: number;
  alive: boolean;
}

export type VfxKind =
  | 'explosion_small'
  | 'explosion_big'
  | 'nuke_ring'
  | 'shockwave_ring'
  | 'slash'
  | 'flame_puff'
  | 'muzzle_spark'
  | 'purple_splash'
  | 'portal_flash'
  | 'klona_pop'
  | 'blood_splat'
  | 'floating_text';

export interface VfxEvent {
  id: number;
  kind: VfxKind;
  x: number;
  y: number;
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
  | 'rokkit_whoosh'
  | 'bazooka_fire'
  | 'squig_squeal'
  | 'junk_slam'
  | 'purple_splat'
  | 'klona_pop'
  | 'portal_warp'
  | 'jump_pad'
  | 'loot_pickup'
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
  hp?: number | undefined;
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
  id: number; // 1..16
  tier: TierId;
  stageInTier: 1 | 2 | 3 | 4;
  tierName: string;
  name: string;
  subtitle: string;
  theme: TierTheme;
  width: number;
  height: number;
  dropPod: { x: number; y: number; dir: 1 | -1 };
  totalOrcs: number;
  spawnInterval: number;
  parSurvivors: number;
  parTimeSec: number;
  /** Seconds before the War-God loses patience and the stage is lost (default: see `getTimeLimitSec`). */
  timeLimitSec?: number;
  toys: Record<ToyId, number>;
  wargodTip: string;
  terrain: TerrainShape[];
  enemies: StageEnemySpawn[];
  contraptions: StageContraptionSpawn[];
}

export type GamePhase = 'playing' | 'victory' | 'defeat';

export interface StageResult {
  stageId: number;
  victory: boolean;
  stars: 0 | 1 | 2 | 3;
  survivors: number;
  parSurvivors: number;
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
  time: number;
  spawnTimer: number;
  orcsRemainingInPod: number;
  orcsSpawned: number;
  orcsLost: number;
  orcsCloned: number;
  enemiesKilled: number;
  cratesCollected: number;
  cratesTotal: number;
  toys: Record<ToyId, number>;
  orcs: OrcEntity[];
  enemies: EnemyEntity[];
  contraptions: Contraption[];
  projectiles: Projectile[];
  fallingJunk: FallingJunk[];
  vfx: VfxEvent[];
  audioQueue: AudioEvent[];
  nextEntityId: number;
  rngState: number;
  bannerText: string;
  bannerTimer: number;
  screenShake: number;
  result: StageResult | null;
}

export interface StageBestRecord {
  stars: 0 | 1 | 2 | 3;
  bestSurvivors: number;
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
