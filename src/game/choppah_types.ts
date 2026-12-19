/**
 * Core pure-simulation types for GET TO DA CHOPPAH —
 * Immortal Space Orc Berserker ARPG (Heavy Metal 1981 × Cuphead Counters × Retro Pixel Carnage).
 */
import type { Vec2 } from './mission_types';

export type ChoppahStageIndex = 0 | 1 | 2;
export type ChoppahBiome = 'volcanic_scrap' | 'gilded_foundry' | 'void_crater';
export type ChoppahTile = 'ground' | 'road' | 'wall' | 'chasm';
export type ChoppahPhase = 'title' | 'playing' | 'stage_clear' | 'clock_out';

export type FrenzyRank = 'C' | 'B' | 'A' | 'S' | 'SS' | 'WAAAGH';

export type DeathKind = 'bisected' | 'cratered' | 'vaporized' | 'shredded' | 'electrocuted';

export type AltarMutationId =
  | 'chain_lightning_leap'
  | 'napalm_detonations'
  | 'twin_harpoon'
  | 'reflect_storm'
  | 'carnage_overdrive';

export type BerserkerAction =
  | 'idle'
  | 'run'
  | 'swing0'
  | 'swing1'
  | 'swing2'
  | 'leap_up'
  | 'leap_slam'
  | 'harpoon'
  | 'spin'
  | 'meteor_up'
  | 'meteor_slam';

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
  | 'spin_reflect'
  | 'parry_slap'
  | 'shield_rip'
  | 'perfect_vault'
  | 'bunker_breach'
  | 'ex_wave'
  | 'god_berserk'
  | 'meteor_launch'
  | 'meteor_boom'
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
  | 'stage_clear'
  | 'clock_out'
  | 'enemy_shot'
  | 'q_reset';

export interface MutableVec2 {
  x: number;
  y: number;
}

export interface ChoppahMap {
  readonly width: number;
  readonly height: number;
  readonly tiles: ChoppahTile[];
}

export interface BerserkerState {
  pos: MutableVec2;
  vx: number;
  vy: number;
  z: number;
  facing: number;
  radius: number;
  speed: number;
  action: BerserkerAction;
  actionTimer: number;
  actionDuration: number;
  comboStep: 0 | 1 | 2;
  comboStepResetTimer: number;
  swingCooldown: number;
  walkCycleDist: number;
  // Ability cooldowns & active states
  leapCd: number;
  leapMaxCd: number;
  leapResetFlash: number;
  leapFrom: Vec2 | null;
  leapTo: Vec2 | null;
  leapTimer: number;
  leapDuration: number;
  leapVaultedHazard: boolean; // true if we leaped right over a molten-orange laser/ring/shutter!
  harpoonCd: number;
  harpoonMaxCd: number;
  harpoonZipTo: Vec2 | null;
  harpoonZipTimer: number;
  harpoonZipDuration: number;
  spinCd: number;
  spinMaxCd: number;
  spinTimer: number;
  spinMaxDuration: number;
  spinTickTimer: number;
  // Cuphead-Style 5-Rage-Skull System (0..500, 100 per Skull!)
  rageEnergy: number;
  godBerserkTimer: number; // > 0 during 8s towering WAAAGH!! GOD-BERSERK MODE!
  godBerserkDuration: number;
  meteorTimer: number; // > 0 while airborne comet
  meteorTarget: Vec2 | null;
  // Immortal feedback (never dies — heavy hits knock back & crack armor + drain Rage/Frenzy)
  armorCrackTimer: number;
  invulnTimer: number;
  mutations: AltarMutationId[];
}

export interface ChoppahEnemy {
  readonly id: number;
  readonly kind: ChoppahEnemyKind;
  readonly isBoss: boolean;
  readonly name: string;
  pos: MutableVec2;
  vx: number;
  vy: number;
  heading: number;
  radius: number;
  speed: number;
  hp: number;
  maxHp: number;
  damage: number;
  range: number;
  attackCooldown: number;
  maxAttackCooldown: number;
  hitFlash: number;
  attackAnimTimer: number;
  walkCycleDist: number;
  volatileTimer: number; // > 0 means primed to chain-detonate!
  burnTimer: number;
  burnTickTimer: number;
  stunTimer: number;
  // Cuphead-Style Color Counter States!
  cyanShieldHp: number; // > 0 on Shock Wardens & Boss Phase 2 (rip with Klaw Harpoon!)
  cyanShieldMaxHp: number;
  vulnerableTimer: number; // > 0 after Shield Rip -> 2x damage!
  bossPhase: 1 | 2;
  bossCycle: number;
  bossTimer: number;
  scoreValue: number;
  awakened: boolean;
}

export type ChoppahPropKind = 'barrel' | 'barricade' | 'altar';

export interface ChoppahProp {
  readonly id: number;
  readonly kind: ChoppahPropKind;
  pos: Vec2;
  radius: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  destroyed: boolean;
  fuseTimer: number;
  mutation?: AltarMutationId;
  label?: string;
}

/**
 * Conceptual Fortified Bunkers & Recurring Rhythm Gatehouses:
 * - 'flame_shutter': Cycles Charge -> Molten-Orange Flame Ring -> Open; lobs Pink Parry Orbs. Leap inside for 2x Breach Crit!
 * - 'cyan_pillbox': Projects frontal Electric-Cyan Blast-Shield; rip with Klaw Harpoon or Leap behind!
 * - 'laser_gate': Twin pylons launching recurring Molten-Orange Laser Sweep Bars down the lane!
 */
export type ChoppahBunkerKind = 'flame_shutter' | 'cyan_pillbox' | 'laser_gate';

export interface ChoppahBunker {
  readonly id: number;
  readonly kind: ChoppahBunkerKind;
  readonly name: string;
  pos: Vec2;
  radius: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  hitFlash: number;
  cycleTimer: number;
  cyclePhase: 'open' | 'charge' | 'active';
  fireTimer: number;
  fireCount: number;
  flameRadius: number;
  cyanShieldHp: number;
  cyanShieldMaxHp: number;
  vulnerableTimer: number;
  gateWidth: number; // for laser_gate sweep width
  gateSweepDist: number; // how far south the recurring molten bar travels
}

/**
 * Big Choreographed Molten-Orange Rhythmic Hazards (Time Q Leap Krump right over them!):
 * - 'laser_bar': Horizontal molten-orange wall scrolling south from a Laser-Gatehouse
 * - 'sweeping_beam': Rotating molten-orange boss laser sweep
 * - 'shock_ring': Expanding molten-orange boss/walker shockwave ring
 */
export interface ChoppahHazard {
  readonly id: number;
  readonly kind: 'laser_bar' | 'sweeping_beam' | 'shock_ring';
  pos: MutableVec2;
  // laser_bar props
  halfWidth: number;
  vy: number;
  // sweeping_beam props
  angle: number;
  angVel: number;
  length: number;
  // shock_ring props
  radius: number;
  maxRadius: number;
  expandSpeed: number;
  // timing
  chargeTimer: number; // > 0 = dotted telegraph warning before live ignition!
  age: number;
  maxAge: number;
  vaultAwarded: boolean;
}

export interface ChoppahProjectile {
  readonly id: number;
  team: 'enemy' | 'player';
  kind: 'plasma' | 'shell' | 'acid' | 'pink_orb' | 'ex_wave';
  from: Vec2;
  pos: MutableVec2;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  splash: number;
  parryable: boolean; // NEON PINK Cuphead parryable attack!
  reflected: boolean;
  piercing?: boolean; // EX Mega-Choppa Wave pierces everything!
  hitIds?: number[];
  age: number;
  maxAge: number;
}

export interface ChoppahTelegraph {
  readonly id: number;
  readonly kind: 'boss_stomp' | 'boss_cone' | 'meteor_zone';
  readonly team: 'enemy' | 'player';
  pos: Vec2;
  dir: number;
  radius: number;
  coneHalfAngle: number;
  timer: number;
  maxTimer: number;
  damage: number;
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
  | 'spark'
  | 'blood'
  | 'ember'
  | 'lightning'
  | 'bone'
  | 'armor_shard'
  | 'smoke'
  | 'flame_trail'
  | 'shock_ring';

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
  color2?: string;
  size: number;
  age: number;
  life: number;
  additive?: boolean;
}

export interface ChoppahVfx {
  readonly id: number;
  readonly kind:
    | 'slash_arc'
    | 'spin_ring'
    | 'volatile_skull'
    | 'comet_nova'
    | 'explosion'
    | 'lightning_bolt'
    | 'harpoon_chain'
    | 'shockwave'
    | 'parry_flash'
    | 'shield_shatter'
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
  facing: number;
  action: BerserkerAction;
  color: string;
  age: number;
  life: number;
}

export type AftermathDecalKind =
  | 'crater'
  | 'scorch'
  | 'bisected_remains'
  | 'carbon_outline'
  | 'splatter_crimson'
  | 'splatter_oil'
  | 'rubble'
  | 'bunker_ruin';

export interface ChoppahAftermathDecal {
  readonly id: number;
  readonly kind: AftermathDecalKind;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly angle: number;
  readonly seed: number;
}

export interface ChoppahInput {
  moveX: number;
  moveY: number;
  aimAngle: number;
  aimWorld: Vec2;
  holdingPrimary: boolean;
}

export interface ChoppahStageMeta {
  readonly index: ChoppahStageIndex;
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly biome: ChoppahBiome;
  readonly bossName: string;
  readonly accentColor: string;
}

export interface ChoppahRunState {
  seed: number;
  rngState: number;
  nextId: number;
  phase: ChoppahPhase;
  stageIndex: ChoppahStageIndex;
  stageId: string;
  stageTitle: string;
  stageSubtitle: string;
  biome: ChoppahBiome;
  map: ChoppahMap;
  berserker: BerserkerState;
  enemies: ChoppahEnemy[];
  props: ChoppahProp[];
  bunkers: ChoppahBunker[];
  hazards: ChoppahHazard[];
  projectiles: ChoppahProjectile[];
  telegraphs: ChoppahTelegraph[];
  deathAnims: ChoppahDeathAnim[];
  particles: ChoppahParticle[];
  vfx: ChoppahVfx[];
  afterimages: ChoppahAfterimage[];
  pendingDecals: ChoppahAftermathDecal[];
  audioEvents: ChoppahAudioEvent[];
  // Extraction Choppah & Boss
  dropChoppahPos: Vec2;
  bossId: number | null;
  bossDefeated: boolean;
  // Unkillable Carnage Clock & Chain-Kill Frenzy
  clockRemaining: number;
  clockMax: number;
  elapsed: number;
  comboCount: number;
  bestCombo: number;
  comboTimer: number;
  comboMaxTimer: number;
  frenzyScore: number;
  frenzyRank: FrenzyRank;
  score: number;
  totalKills: number;
  deathCounts: Record<DeathKind, number>;
  parryCount: number;
  perfectVaultCount: number;
  shieldRipCount: number;
  bunkersBreached: number;
  altarsSmashed: number;
  timesHit: number;
  // Screen Juice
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
