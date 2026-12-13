/**
 * Pure data types for Space Orc Crusade — Hero-Warband Roguelite RTS.
 * Zero DOM/Canvas/WebAudio imports so simulation and tests run cleanly in Node.
 */

export interface CrusadePos {
  x: number;
  y: number;
}

export type CrusadeTile = 'ground' | 'road' | 'cliff' | 'wall' | 'chasm';

export interface CrusadeMap {
  readonly width: number;
  readonly height: number;
  readonly tiles: CrusadeTile[];
}

type Vec2 = CrusadePos;
type GameMap = CrusadeMap;

export type CrusadePhase = 'draft' | 'playing' | 'intermission' | 'altar' | 'victory' | 'defeat';

export type HeroClassId = 'megaboss' | 'kommando' | 'scrapmek';

export type WarbandUnitKind =
  'choppa' | 'shoota' | 'burna' | 'buggy' | 'grot_turret' | 'hijacked_walker';

export type EnemyUnitKind =
  | 'tin_trooper'
  | 'shield_warden'
  | 'sensor_turret'
  | 'recon_drone'
  | 'siege_walker'
  | 'bunker'
  | 'outpost_hq'
  | 'fortress_hq'
  | 'reactor_core'
  | 'void_maw'
  | 'void_brood';

export type CrusadeUnitKind = HeroClassId | WarbandUnitKind | EnemyUnitKind;

export type BannerMode = 'follow' | 'charge' | 'hold';

/** 0=Q, 1=W, 2=E, 3=R, 4=F (War-God Calldown). */
export type CrusadeSpellSlot = 0 | 1 | 2 | 3 | 4;

export interface HeroAbilitySpec {
  readonly slot: CrusadeSpellSlot;
  readonly key: 'Q' | 'W' | 'E' | 'R' | 'F';
  readonly name: string;
  readonly shortDesc: string;
  readonly targeting: 'instant' | 'point' | 'enemy';
  readonly cooldown: number;
  readonly range: number;
  readonly radius: number;
  readonly iconKey: string;
}

export interface HeroClassSpec {
  readonly id: HeroClassId;
  readonly name: string;
  readonly title: string;
  readonly playstyle: string;
  readonly portrait: string;
  readonly maxHp: number;
  readonly speed: number;
  readonly range: number;
  readonly damage: number;
  readonly attackCooldown: number;
  readonly permaCloak: boolean;
  readonly unlockCost: number;
  readonly abilities: readonly [
    HeroAbilitySpec,
    HeroAbilitySpec,
    HeroAbilitySpec,
    HeroAbilitySpec,
    HeroAbilitySpec,
  ];
}

export interface ReincarnationQuirkSpec {
  readonly id: string;
  readonly name: string;
  readonly upside: string;
  readonly downside: string;
  readonly speedMul?: number;
  readonly hpMul?: number;
  readonly abilityMul?: number;
  readonly scrapMul?: number;
  readonly calldownCooldownMul?: number;
  readonly critChance?: number;
  readonly startingBoyzDelta?: number;
  readonly aggroBonus?: number;
  readonly outOfCombatRegen?: number;
}

export interface RolledHeroCandidate {
  readonly classId: HeroClassId;
  readonly name: string;
  readonly quirk: ReincarnationQuirkSpec;
  readonly seed: number;
}

export type BlessingId =
  | 'explosive_choppas'
  | 'moar_dakka'
  | 'purple_bucket'
  | 'spiky_plates'
  | 'turbo_grots'
  | 'overcharged_rok'
  | 'chain_zap'
  | 'double_warband';

export interface WarGodBlessingSpec {
  readonly id: BlessingId;
  readonly name: string;
  readonly desc: string;
  readonly tag: string;
}

export interface WarbandReinforceSpec {
  readonly kind: 'choppa' | 'shoota' | 'burna' | 'buggy';
  readonly name: string;
  readonly shortName: string;
  readonly role: string;
  readonly scrapCost: number;
  readonly popCost: number;
  readonly countPerDrop: number;
  readonly maxHp: number;
  readonly speed: number;
  readonly range: number;
  readonly damage: number;
  readonly attackCooldown: number;
  readonly radius: number;
  readonly unlockCost: number;
}

export interface CrusadeUnit {
  readonly id: number;
  team: 'player' | 'enemy';
  readonly kind: CrusadeUnitKind;
  readonly isHero: boolean;
  readonly isStructure: boolean;
  readonly popCost: number;
  pos: Vec2;
  heading: number;
  hp: number;
  maxHp: number;
  shield: number;
  readonly radius: number;
  speed: number;
  range: number;
  damage: number;
  attackCooldown: number;
  readonly maxAttackCooldown: number;
  cloaked: boolean;
  cloakTimer: number;
  detected: boolean;
  stunTimer: number;
  buffTimer: number;
  empDisabledTimer: number;
  readonly detectRadius: number;
  lifeTimer: number | null;
  moveTarget: Vec2 | null;
  attackTargetId: number | null;
  patrolA: Vec2 | null;
  patrolB: Vec2 | null;
  patrolForward: boolean;
  bossCycle: number;
  bossAttackTimer: number;
  hitFlash: number;
  /** Remaining attack swing/muzzle animation timer (drives frame 3 of 4-frame unit sheets). */
  attackAnimTimer: number;
  /** Remaining active-walk timer (true while actually moving, drives frames 1 & 2). */
  walkAnimTimer: number;
  /** Cumulative distance walked (drives smooth walk-cycle frames 1 & 2). */
  walkCycleDist: number;
  readonly label?: string | undefined;
}

export interface CrusadeOutpost {
  readonly id: number;
  readonly name: string;
  readonly pos: Vec2;
  readonly dropPos: Vec2;
  readonly radius: number;
  captured: boolean;
  healPulseTimer: number;
}

export interface CrusadeCage {
  readonly id: number;
  readonly pos: Vec2;
  hp: number;
  readonly maxHp: number;
  freed: boolean;
  readonly grantKind: 'choppa' | 'shoota' | 'burna' | 'buggy';
  readonly grantCount: number;
  readonly label: string;
}

export interface CrusadeScrapDrop {
  readonly id: number;
  pos: Vec2;
  readonly amount: number;
  age: number;
}

export type TelegraphKind =
  'rok_drop' | 'artillery' | 'junk_heap' | 'boss_cone' | 'boss_burrow' | 'boss_sweep' | 'emp_ring';

export interface CrusadeTelegraph {
  readonly id: number;
  readonly kind: TelegraphKind;
  readonly team: 'player' | 'enemy';
  readonly pos: Vec2;
  readonly dir: number;
  readonly radius: number;
  readonly coneHalfAngle: number;
  timer: number;
  readonly maxTimer: number;
  readonly damage: number;
  readonly sourceId: number;
}

export type ProjectileKind = 'dakka' | 'snipe' | 'zap' | 'flame' | 'shell' | 'acid' | 'choppa_wave';

export interface CrusadeProjectile {
  readonly id: number;
  readonly team: 'player' | 'enemy';
  readonly kind: ProjectileKind;
  readonly from: Vec2;
  pos: Vec2;
  readonly targetPos: Vec2;
  readonly speed: number;
  readonly damage: number;
  readonly splash: number;
  readonly color: string;
  age: number;
  readonly maxAge: number;
}

export interface CrusadeVfxEvent {
  readonly id: number;
  readonly kind:
    | 'explosion'
    | 'meteor'
    | 'lightning'
    | 'emp'
    | 'heal'
    | 'waaagh'
    | 'drop_pod'
    | 'float_text'
    | 'scorch';
  readonly pos: Vec2;
  readonly targetPos?: Vec2;
  readonly radius?: number;
  readonly text?: string;
  readonly color?: string;
  age: number;
  readonly duration: number;
}

export type BiomeTheme = 'volcanic_scrap' | 'gilded_foundry' | 'void_crater';

export interface CrusadeMissionBlueprint {
  readonly index: 0 | 1 | 2;
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly biome: BiomeTheme;
  readonly map: GameMap;
  readonly campPos: Vec2;
  readonly heroSpawn: Vec2;
  readonly objectiveSummary: string;
  readonly enemyWaveOrigin: Vec2;
  readonly units: CrusadeUnit[];
  readonly outposts: CrusadeOutpost[];
  readonly cages: CrusadeCage[];
  readonly scrapDrops: CrusadeScrapDrop[];
}

export interface CrusadeMetaState {
  glory: number;
  unlockedClasses: HeroClassId[];
  unlockedWarband: ('choppa' | 'shoota' | 'burna' | 'buggy')[];
  rerollsLevel: number;
  popCapLevel: number;
  startScrapLevel: number;
  salvageLevel: number;
  favorLevel: number;
  highestTier: number;
  selectedTier: number;
  muted: boolean;
  totalRuns: number;
  totalWins: number;
  totalDeaths: number;
}

export interface CrusadeRunState {
  readonly seed: number;
  readonly tier: number;
  phase: CrusadePhase;
  missionIndex: 0 | 1 | 2;
  missionId: string;
  missionTitle: string;
  missionSubtitle: string;
  biome: BiomeTheme;

  candidates: RolledHeroCandidate[];
  rerollsLeft: number;
  heroCandidate: RolledHeroCandidate | null;
  heroClass: HeroClassSpec;
  spellCooldowns: [number, number, number, number, number];

  blessings: BlessingId[];
  intermissionOffer: BlessingId[];

  gloryPot: number;
  bankedGlory: number;
  scrap: number;
  maxWarbandPop: number;

  bannerMode: BannerMode;
  rallyPos: Vec2;
  campPos: Vec2;
  enemyWaveOrigin: Vec2;
  enemyWaveTimer: number;

  map: GameMap;
  units: CrusadeUnit[];
  outposts: CrusadeOutpost[];
  cages: CrusadeCage[];
  scrapDrops: CrusadeScrapDrop[];
  telegraphs: CrusadeTelegraph[];
  projectiles: CrusadeProjectile[];
  vfx: CrusadeVfxEvent[];

  warGodLine: string;
  warGodTimer: number;
  deathRoast: string;
  objectiveText: string;

  missionTime: number;
  totalTime: number;
  kills: number;
  outpostsCaptured: number;
  cagesFreed: number;
  nextId: number;
}
