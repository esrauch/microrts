/**
 * Pure simulation types for GET TO DA CHOPPAH —
 * Zero-Steering, 0.5-APM Heavy Metal (1981) × Cuphead Timed Auto-Runner.
 */
import type { Vec2 } from './mission_types';

export type ChoppahStageIndex = 0 | 1 | 2 | 3; // 0..2 = 3 Handcrafted Forts, 3 = Endless Runner!
export type ChoppahBiome = 'volcanic_scrap' | 'gilded_foundry' | 'void_crater';
export type ChoppahPhase = 'title' | 'playing' | 'stage_clear';

export type FrenzyRank = 'C' | 'B' | 'A' | 'S' | 'SS' | 'WAAAGH';

export type DeathKind = 'bisected' | 'cratered' | 'vaporized' | 'shredded' | 'electrocuted';

export type CounterButton = 'choppa' | 'leap' | 'harpoon' | 'rage';

export type SetPieceKind =
  | 'barrel_squad' // PINK/CRIMSON -> CHOPPA / PARRY
  | 'pink_rocket' // NEON PINK -> CHOPPA / PARRY
  | 'lava_laser' // MOLTEN ORANGE -> LEAP KRUMP
  | 'flame_bunker' // MOLTEN ORANGE -> LEAP KRUMP (into bunker!)
  | 'cyan_bunker' // ELECTRIC CYAN -> KLAW HARPOON
  | 'rampage_altar'; // BONUS EMERALD -> CHOPPA or LEAP

export type CounterColor = 'pink' | 'orange' | 'cyan' | 'emerald';

export type AltarMutationId =
  'chain_lightning_leap' | 'napalm_detonations' | 'twin_harpoon' | 'hyper_parry';

export type BerserkerAction =
  | 'run'
  | 'swing0'
  | 'swing1'
  | 'swing2'
  | 'leap_up'
  | 'leap_slam'
  | 'harpoon'
  | 'spin'
  | 'whiff'
  | 'stumble'
  | 'god_roar';

export type ChoppahEnemyKind =
  'trooper' | 'warden' | 'walker' | 'boss_walker' | 'boss_juggernaut' | 'boss_void_maw';

export type ChoppahAudioEvent =
  | 'choppa_1'
  | 'choppa_2'
  | 'choppa_3'
  | 'leap_launch'
  | 'leap_slam'
  | 'harpoon_fire'
  | 'harpoon_yank'
  | 'spin_start'
  | 'parry_slap'
  | 'shield_rip'
  | 'perfect_vault'
  | 'bunker_breach'
  | 'ex_wave'
  | 'god_berserk'
  | 'whiff'
  | 'volatile_boom'
  | 'barrel_boom'
  | 'death_bisect'
  | 'death_vaporize'
  | 'death_electrocute'
  | 'death_crater'
  | 'death_shred'
  | 'altar_smash'
  | 'rank_up'
  | 'armor_crack'
  | 'boss_roar'
  | 'boss_telegraph'
  | 'stage_clear';

export interface MutableVec2 {
  x: number;
  y: number;
}

export interface BerserkerState {
  pos: MutableVec2; // x stays locked at HIGHWAY_X (18); y marches north (decreasing)!
  z: number;
  runSpeed: number; // current auto-charge speed (tiles/sec)
  action: BerserkerAction;
  actionTimer: number;
  actionDuration: number;
  comboStep: 0 | 1 | 2;
  walkCycleDist: number;
  // Anti-spam commitment & leap arc
  whiffTimer: number; // > 0 after mistimed/empty press -> locks out counters!
  stumbleTimer: number; // > 0 briefly slows forward run after taking a hit
  leapTimer: number;
  leapDuration: number;
  leapStartY: number;
  leapEndY: number;
  // Cuphead-Style 5-Rage-Skull Meter (0..500, 100 per Skull!)
  rageEnergy: number;
  godBerserkTimer: number; // > 0 during 7s towering WAAAGH!! GOD-BERSERK MODE!
  godBerserkDuration: number;
  armorCrackTimer: number;
  mutations: AltarMutationId[];
}

export interface SetPiecePropVisual {
  readonly kind: 'trooper' | 'warden' | 'walker' | 'barrel' | 'bunker' | 'altar' | 'pylon';
  readonly ox: number; // offset from HIGHWAY_X
  readonly oy: number; // offset from set-piece center y
  alive: boolean;
}

export interface ChoppahSetPiece {
  readonly id: number;
  readonly kind: SetPieceKind;
  readonly color: CounterColor;
  readonly requiredButton: 'choppa' | 'leap' | 'harpoon';
  readonly label: string;
  readonly y: number; // north-south highway coordinate (negative as you advance!)
  readonly length: number; // depth of chasm / bunker / squad footprint
  resolved: boolean;
  hitPlayer: boolean;
  // For pink_rocket / laser_bar moving projectiles tied to this set-piece:
  launched: boolean;
  threatY: number; // live y of incoming Pink Mega-Orb or Molten Laser Bar
  threatSpeed: number;
  reflected: boolean;
  reflectedHit: boolean;
  // Visual props inside this set-piece
  visuals: SetPiecePropVisual[];
  mutation?: AltarMutationId;
}

export type BossAttackKind = 'pink_orb' | 'orange_wave' | 'cyan_lock';

export interface PacingBossState {
  readonly id: number;
  readonly kind: 'boss_walker' | 'boss_juggernaut' | 'boss_void_maw';
  readonly name: string;
  pos: MutableVec2;
  hp: number;
  maxHp: number; // measured in clean Counter Bars (5–7 bars!)
  hitFlash: number;
  cycleIndex: number;
  // Slow ~2.4s choreographed attack cadence
  phase: 'pacing' | 'windup' | 'active' | 'staggered';
  timer: number;
  attackKind: BossAttackKind;
  attackThreatY: number; // live y of boss pink orb or molten shockwave bar!
  attackCountered: boolean;
  attackReflected: boolean;
  godSmashCd: number;
}

export interface ChoppahDeathAnim {
  readonly id: number;
  pos: MutableVec2;
  vel: MutableVec2;
  heading: number;
  readonly enemyKind: ChoppahEnemyKind;
  readonly deathKind: DeathKind;
  age: number;
  readonly duration: number;
  stampedDecal: boolean;
}

export type ChoppahParticleKind =
  'spark' | 'blood' | 'ember' | 'lightning' | 'armor_shard' | 'smoke' | 'flame_trail';

export interface ChoppahParticle {
  readonly id: number;
  readonly kind: ChoppahParticleKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  color: string;
  size: number;
  age: number;
  life: number;
  additive?: boolean;
}

export interface ChoppahVfx {
  readonly id: number;
  readonly kind:
    | 'slash_arc'
    | 'volatile_skull'
    | 'comet_nova'
    | 'explosion'
    | 'lightning_bolt'
    | 'harpoon_chain'
    | 'shockwave'
    | 'parry_flash'
    | 'shield_shatter'
    | 'ex_wave'
    | 'float_text'
    | 'rank_banner';
  pos: Vec2;
  targetPos?: Vec2;
  angle?: number;
  radius?: number;
  variant?: number;
  color?: string;
  text?: string | undefined;
  age: number;
  duration: number;
}

export interface ChoppahAfterimage {
  readonly id: number;
  x: number;
  y: number;
  z: number;
  action: BerserkerAction;
  color: string;
  age: number;
  life: number;
}

export type AftermathDecalKind =
  'crater' | 'scorch' | 'bisected_remains' | 'carbon_outline' | 'splatter_crimson' | 'bunker_ruin';

export interface ChoppahAftermathDecal {
  readonly id: number;
  readonly kind: AftermathDecalKind;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly seed: number;
}

export interface ChoppahStageMeta {
  readonly index: ChoppahStageIndex;
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly biome: ChoppahBiome;
  readonly bossKind: 'boss_walker' | 'boss_juggernaut' | 'boss_void_maw';
  readonly bossName: string;
  readonly isEndless: boolean;
  readonly setPieceCount: number;
}

export interface ChoppahRunState {
  seed: number;
  rngState: number;
  nextId: number;
  phase: ChoppahPhase;
  stageIndex: ChoppahStageIndex;
  isEndless: boolean;
  stageId: string;
  stageTitle: string;
  stageSubtitle: string;
  biome: ChoppahBiome;
  berserker: BerserkerState;
  setPieces: ChoppahSetPiece[];
  nextSpawnY: number;
  endlessChunksCleared: number;
  bossesSlain: number;
  boss: PacingBossState | null;
  bossDefeated: boolean;
  bossTriggerY: number;
  dropChoppahY: number | null; // Swoops in ahead of you once Stage Boss dies!
  // Active Strike-Zone Cue (for crisp UI & canvas feedback!)
  activePromptColor: CounterColor | null;
  activePromptButton: 'choppa' | 'leap' | 'harpoon' | null;
  activePromptInSweetSpot: boolean;
  // Core Score & Mastery Stats
  elapsed: number;
  distanceMeters: number;
  streak: number;
  bestStreak: number;
  frenzyScore: number;
  frenzyRank: FrenzyRank;
  score: number;
  totalKills: number;
  hitsTaken: number; // PRIMARY MASTERY STAT (0 HITS = UNTOUCHABLE WAAAGH!!)
  perfectCounters: number;
  whiffCount: number;
  parryCount: number;
  perfectVaultCount: number;
  shieldRipCount: number;
  bunkersBreached: number;
  deathCounts: Record<DeathKind, number>;
  // Spectacle & Screen Juice
  deathAnims: ChoppahDeathAnim[];
  particles: ChoppahParticle[];
  vfx: ChoppahVfx[];
  afterimages: ChoppahAfterimage[];
  decals: ChoppahAftermathDecal[];
  audioEvents: ChoppahAudioEvent[];
  hitStopTimer: number;
  shakeIntensity: number;
  shakeDirX: number;
  shakeDirY: number;
  rankFlashTimer: number;
  parryFlashTimer: number;
  warGodLine: string;
  warGodTimer: number;
  finalRank: FrenzyRank;
}
