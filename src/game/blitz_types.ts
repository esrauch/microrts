/**
 * Pure simulation types for CHOPPA BLITZ —
 * Portrait Fruit Ninja x Hades x Genji Single-Hero Space Orc Berserker Slasher.
 */

export interface Vec2 {
  x: number;
  y: number;
}

export type BlitzPhase =
  'title' | 'playing' | 'boon_draft' | 'door_choice' | 'shop' | 'painboy' | 'victory' | 'defeat';
export type BlitzBiome = 'volcanic' | 'foundry' | 'void';
export type DeathKind = 'bisect' | 'incinerate' | 'electrocute' | 'pancake' | 'gib';

export type BoonAspect = 'gork_thunder' | 'mork_kreep' | 'pyro_waaagh' | 'iron_crusher';
export type BoonRarity = 'common' | 'rare' | 'epic' | 'duo' | 'cursed';

export type BoonId =
  // Gork-Thunder (Lightning)
  | 'storm_wake'
  | 'static_deflect'
  | 'overcharged_pips'
  | 'arc_surge'
  // Mork-Kreep (Execution / Deflect)
  | 'triple_split_deflect'
  | 'backstab_butcher'
  | 'chronos_master'
  | 'phantom_edge'
  // Pyro-Waaagh (Inferno / Rage)
  | 'magma_trail'
  | 'cinder_nova'
  | 'fury_furnace'
  | 'blazing_warcry'
  // Iron-Crusher (Wall-Slam / Toughness)
  | 'wall_slam_shockwave'
  | 'iron_hide'
  | 'aftershock_dive'
  | 'titan_breaker'
  // 6 Emergent Duo Synergies (Every Pair of Aspects!)
  | 'merciful_krump'
  | 'rokkit_pinball'
  | 'god_blade_overdrive'
  | 'thunder_quake'
  | 'tempest_blade'
  | 'molten_juggernaut'
  // 3 High-Risk Cursed Boons
  | 'blood_drunk'
  | 'glass_berserker'
  | 'greed_choppa';

export interface BoonSpec {
  readonly id: BoonId;
  readonly name: string;
  readonly aspect: BoonAspect | 'duo' | 'cursed';
  readonly duoRequires?: readonly [BoonAspect, BoonAspect];
  readonly color: string;
  readonly tagLabel: string;
  readonly summary: string;
}

export interface BlitzComputedStats {
  readonly hp: number;
  readonly maxHp: number;
  readonly meleeDmg: number;
  readonly critMult: number;
  readonly fireUnlocked: boolean;
  readonly fireDmg: number;
  readonly fireRadius: number;
  readonly lightningUnlocked: boolean;
  readonly lightningDmg: number;
  readonly lightningMinJumps: number;
  readonly lightningMaxJumps: number;
  readonly parryDmg: number;
  readonly parryBossDmg: number;
  readonly parrySplits: number;
  readonly parryBounces: number;
}

export interface DraftOption {
  readonly id: BoonId;
  readonly rarity: BoonRarity;
  readonly isUpgrade: boolean;
  readonly nextLevel: number;
}

export type DoorRewardKind =
  'boon_aspect' | 'mek_shop' | 'painboy' | 'elite_room' | 'grot_pinata' | 'boss_gate';

export interface DoorOption {
  readonly id: string;
  readonly kind: DoorRewardKind;
  readonly aspect?: BoonAspect;
  readonly title: string;
  readonly subtitle: string;
  readonly color: string;
  readonly targetChamberIndex: number;
}

export interface ShopItem {
  readonly id: string;
  readonly kind: 'heal' | 'max_hp' | 'boon' | 'upgrade';
  readonly title: string;
  readonly subtitle: string;
  readonly cost: number;
  readonly color: string;
  readonly boonId?: BoonId;
  readonly rarity?: BoonRarity;
  purchased: boolean;
}

export interface OrcAfterimage {
  readonly x: number;
  readonly y: number;
  readonly facing: number;
  readonly pose: OrcState['dashPose'];
  readonly isWaaagh: boolean;
  age: number;
  duration: number;
}

export interface OrcDashInterp {
  readonly startX: number;
  readonly startY: number;
  readonly endX: number;
  readonly endY: number;
  elapsed: number;
  readonly duration: number;
}

export interface CalloutBannerItem {
  readonly id: number;
  readonly text: string;
  readonly color: string;
  age: number;
  readonly duration: number;
}

export interface DamageIndicator {
  readonly angle: number | null;
  readonly label: string;
  age: number;
  readonly duration: number;
}

export interface OrcState {
  pos: Vec2;
  radius: number;
  facing: number;
  hp: number; // Hearts (base 5)
  maxHp: number;
  invulnTimer: number;
  hitFlash: number;
  // Genji 3-Pip Swift Strike economy + rhythmic swipe cadence cooldown
  dashPips: number; // Float 0..maxDashPips
  maxDashPips: number;
  swipeCd: number; // Seconds until next swipe allowed (ticks in real time)
  maxSwipeCd: number;
  // Katana Zero Bullet-Time Focus Gauge + Clutch Parry Grace
  focus: number; // Seconds remaining (0..maxFocus)
  maxFocus: number;
  parryGraceTimer: number;
  // Genji Dragonblade -> WAAAGH!! Overdrive
  rage: number; // 0..100
  waaaghTimer: number;
  // Visual animation timers + smooth dash interpolation & afterimage trail
  dashAnimTimer: number;
  dashPose: 'slash_a' | 'slash_b' | 'dive' | 'spin' | 'roar';
  dashInterp: OrcDashInterp | null;
  dashTrail: OrcAfterimage[];
  // Fruit-Ninja Blitz momentum
  blitzTier: number; // 0..5
  blitzTimer: number;
  comboCount: number;
  bestCombo: number;
}

export type EnemyArchetype =
  'trooper' | 'gunner' | 'shield_warden' | 'swarmer' | 'sniper' | 'repulsor' | 'grot';

export interface BlitzEnemy {
  readonly id: number;
  readonly archetype: EnemyArchetype;
  readonly isElite: boolean;
  pos: Vec2;
  vel: Vec2;
  radius: number;
  hp: number;
  maxHp: number;
  facing: number;
  moveSpeed: number;
  attackCd: number;
  attackTimer: number;
  windupTimer: number;
  shieldFront: boolean;
  repulsorBubble: boolean;
  doomMarked: boolean;
  hitFlash: number;
  stunTimer: number;
  walkCycle: number;
}

export interface BlitzMine {
  readonly id: number;
  pos: Vec2;
  vel: Vec2;
  radius: number;
  pulsePhase: number;
}

export interface BlitzProp {
  readonly id: number;
  readonly kind: 'pillar' | 'plasma_coil';
  readonly pos: Vec2;
  readonly radius: number;
  intact: boolean;
  respawnTimer: number;
  hitFlash: number;
}

export interface BlitzProjectile {
  readonly id: number;
  team: 'enemy' | 'player';
  pos: Vec2;
  vel: Vec2;
  radius: number;
  damage: number;
  deflectable: boolean;
  color: string;
  bouncesLeft: number;
  homing: boolean;
  sourceId: number | null;
  age: number;
  life: number;
}

export type BossId = 'scrap_colossus' | 'magma_pyrox' | 'void_archon';
export type BossCastKind =
  | 'gatling_fan'
  | 'overhead_slam'
  | 'bull_charge'
  | 'magma_dance'
  | 'fireball_volley'
  | 'molten_donut'
  | 'void_orb_barrage'
  | 'solar_cross'
  | 'warp_blink_donut';

export interface BlitzBoss {
  readonly id: number;
  readonly bossId: BossId;
  readonly name: string;
  readonly subtitle: string;
  pos: Vec2;
  radius: number;
  hp: number;
  maxHp: number;
  facing: number;
  walkCycle: number;
  hitFlash: number;
  staggerTimer: number;
  phase2Triggered: boolean;
  invulnTimer: number;
  abilityCd: number;
  scriptStep: number;
  doomMarked: boolean;
  cast: {
    readonly kind: BossCastKind;
    readonly name: string;
    elapsed: number;
    duration: number;
    targetPos: Vec2;
    angle: number;
  } | null;
  charging: boolean;
  chargeDir: Vec2;
  chargeTimer: number;
}

export interface BlitzTelegraph {
  readonly id: number;
  readonly team: 'enemy' | 'player';
  readonly kind: 'circle' | 'line' | 'band' | 'donut' | 'fire_trail' | 'lightning_trail';
  readonly pos: Vec2;
  readonly endPos?: Vec2;
  readonly radius: number;
  readonly innerRadius?: number;
  readonly bandXMin?: number;
  readonly bandXMax?: number;
  readonly bandYMin?: number;
  readonly bandYMax?: number;
  readonly width?: number;
  readonly damage: number;
  readonly color: string;
  age: number;
  duration: number;
  tickTimer?: number;
}

export interface SlashRibbon {
  readonly id: number;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly color: string;
  readonly coreColor: string;
  readonly width: number;
  readonly isWaaagh: boolean;
  age: number;
  duration: number;
}

export interface DeathCorpse {
  readonly id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  readonly angle: number;
  readonly kind: DeathKind;
  age: number;
  duration: number;
}

export interface FloorSplatter {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly color: string;
  readonly kind: 'blood' | 'scorch' | 'crater';
  readonly seed: number;
}

export interface BlitzParticle {
  readonly id: number;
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

export interface BlitzVfx {
  readonly id: number;
  readonly kind: 'ring_burst' | 'explosion' | 'lightning' | 'slash_arc' | 'float_text';
  readonly pos: Vec2;
  readonly targetPos?: Vec2;
  readonly radius?: number;
  readonly angle?: number;
  readonly color: string;
  readonly text?: string;
  readonly big?: boolean;
  age: number;
  duration: number;
}

export type BlitzAudioEvent =
  | 'slash'
  | 'slash_crit'
  | 'kill_1'
  | 'kill_2'
  | 'kill_3'
  | 'deflect'
  | 'shield_clang'
  | 'mine_boom'
  | 'coil_boom'
  | 'wall_slam'
  | 'waaagh'
  | 'boon_pick'
  | 'hurt'
  | 'boss_slam'
  | 'pillar_crash'
  | 'chamber_clear'
  | 'victory';

export interface SwipePreviewTarget {
  readonly id: number;
  readonly pos: Vec2;
  readonly kind: 'enemy' | 'boss' | 'bullet' | 'mine' | 'coil';
  readonly willKill?: boolean;
  readonly blockedByShield?: boolean;
  readonly blockedByBubble?: boolean;
  readonly backstab?: boolean;
  readonly deflectDir?: Vec2;
}

export interface SwipePreview {
  readonly start: Vec2;
  readonly end: Vec2;
  readonly valid: boolean;
  readonly hasPip: boolean;
  readonly onCooldown: boolean;
  readonly targets: readonly SwipePreviewTarget[];
  readonly killCount: number;
  readonly deflectCount: number;
  readonly hitsMine: boolean;
  readonly hitsBarrier: boolean;
  readonly willRefundPip: boolean;
}

export interface ChamberWave {
  readonly enemies: readonly { archetype: EnemyArchetype; x: number; y: number }[];
  readonly mines?: readonly { x: number; y: number; vx?: number; vy?: number }[];
}

export interface ChamberMeta {
  readonly index: number; // 0..7 (0-2 Biome 1, 3 Boss 1, 4-6 Biome 2, 7 Boss 2)
  readonly biome: BlitzBiome;
  readonly code: string; // e.g., "1-1", "1-2", "1-3", "BOSS 1", "2-1"...
  readonly title: string;
  readonly isBoss: boolean;
  readonly bossId?: BossId;
  readonly props: readonly { kind: 'pillar' | 'plasma_coil'; x: number; y: number }[];
  readonly waves: readonly ChamberWave[];
}

export interface BlitzRunState {
  seed: number;
  rngState: number;
  nextId: number;
  phase: BlitzPhase;
  chamberIndex: number; // 0..7
  biome: BlitzBiome;
  chamberCode: string;
  chamberTitle: string;
  waveIndex: number;
  totalWaves: number;
  chamberClearDelay: number;
  elapsed: number;
  totalRunElapsed: number;
  // Hitstop, Bullet-time & Rhythmic Combat Director
  hitstopTimer: number;
  timeScale: number; // 1.0 normal, ~0.22 during hold-drag Focus
  shakeIntensity: number;
  rangedDirectorCd: number;
  damageIndicator: DamageIndicator | null;
  calloutRail: CalloutBannerItem[];
  // Hero & Entities
  orc: OrcState;
  enemies: BlitzEnemy[];
  boss: BlitzBoss | null;
  mines: BlitzMine[];
  props: BlitzProp[];
  projectiles: BlitzProjectile[];
  telegraphs: BlitzTelegraph[];
  // Juice layers
  ribbons: SlashRibbon[];
  corpses: DeathCorpse[];
  splatters: FloorSplatter[];
  particles: BlitzParticle[];
  vfx: BlitzVfx[];
  audioEvents: BlitzAudioEvent[];
  // Hades War-God Boons, Rarity/Levels, Teef Economy & 2-Door Loop
  boons: BoonId[];
  boonLevels: Partial<Record<BoonId, number>>;
  boonRarities: Partial<Record<BoonId, BoonRarity>>;
  draftChoices: BoonId[];
  draftOptions: DraftOption[];
  doorOptions: DoorOption[];
  shopItems: ShopItem[];
  pendingReward: DoorRewardKind;
  pendingAspect: BoonAspect | null;
  pinataTimer: number;
  slashCount: number;
  teef: number;
  // Callouts & Run Stats
  bannerText: string;
  bannerColor: string;
  bannerTimer: number;
  score: number;
  totalKills: number;
  totalDeflects: number;
  totalBackstabs: number;
  totalMultiSlices: number;
  bossesDefeated: number;
}
