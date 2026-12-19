/**
 * Pure data types for Space Orc Crusade — Territory & Socket-Base Roguelite RTS.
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

/**
 * 0..4: Classic Crusade Acts 1..5 (Branch A)
 * 5..9: New S-Tier SC2 5-Minute Ports (Branch B of Acts 1..5):
 *   5 = Three Shrines of Gork (Temple of Unification, P3)
 *   6 = Da Great Scrap-Train Heist (The Great Train Robbery, P2)
 *   7 = Night of da Void-Squigs (Outbreak, P1)
 *   8 = Cryo-Foundry Raid (Harvest of Screams, P1)
 *   9 = Rak'Waaagh! Pit of Krump (Rak'Shir, P3)
 */
export type CrusadeMissionIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export type CrusadeActIndex = 0 | 1 | 2 | 3 | 4;

export interface CrusadeActChoice {
  readonly actIndex: CrusadeActIndex;
  readonly classicMission: CrusadeMissionIndex;
  readonly sc2Mission: CrusadeMissionIndex;
}

export interface CrusadeMissionCatalogEntry {
  readonly index: CrusadeMissionIndex;
  readonly actIndex: CrusadeActIndex;
  readonly shortTag: string;
  readonly title: string;
  readonly sc2Origin: string;
  readonly summary: string;
  readonly biome: BiomeTheme;
}

export type HeroClassId = 'megaboss' | 'kommando' | 'scrapmek';

export type TrainableUnitKind = 'choppa' | 'shoota' | 'burna' | 'buggy' | 'meganob' | 'battlewagon';

export type WarbandUnitKind = TrainableUnitKind | 'grot_turret' | 'hijacked_walker' | 'war_camp_hq';

export type EnemyUnitKind =
  | 'tin_trooper'
  | 'shield_warden'
  | 'sensor_turret'
  | 'recon_drone'
  | 'siege_walker'
  | 'bunker'
  | 'outpost_hq'
  | 'staging_base'
  | 'fortress_hq'
  | 'reactor_core'
  | 'void_nest'
  | 'void_maw'
  | 'void_brood'
  | 'scrap_train'
  | 'infested_hut'
  | 'coolant_spire';

export type CrusadeUnitKind = HeroClassId | WarbandUnitKind | EnemyUnitKind;

export type ArmorClass = 'light' | 'armored' | 'structure';

export type BannerMode = 'follow' | 'charge' | 'hold';

export type SquadGroupId = 'all' | 'hero' | 'boyz' | 'dakka' | 'rigs';

export type UnitStance = 'attack_move' | 'hold';

export type BasePadKind = 'empty' | 'boyz_hut' | 'mek_shop' | 'waaagh_totem' | 'scrap_turret';

export type MekUpgradeId = 'spiky_armor' | 'moar_dakka' | 'super_fuel';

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
  readonly furyMul?: number;
  readonly padCostMul?: number;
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
  | 'double_warband'
  | 'loot_happy';

export interface WarGodBlessingSpec {
  readonly id: BlessingId;
  readonly name: string;
  readonly desc: string;
  readonly tag: string;
}

export interface WarbandReinforceSpec {
  readonly kind: TrainableUnitKind;
  readonly name: string;
  readonly shortName: string;
  readonly role: string;
  readonly requiredTier: 1 | 2 | 3;
  readonly requiredPad: 'boyz_hut' | 'mek_shop';
  readonly scrapCost: number;
  readonly furyCost: number;
  readonly trainTime: number;
  readonly popCost: number;
  readonly countPerDrop: number;
  readonly armorClass: ArmorClass;
  readonly sightRadius: number;
  readonly maxHp: number;
  readonly speed: number;
  readonly range: number;
  readonly damage: number;
  readonly attackCooldown: number;
  readonly radius: number;
  readonly unlockCost: number;
}

export interface BasePadSpec {
  readonly kind: Exclude<BasePadKind, 'empty'>;
  readonly name: string;
  readonly shortName: string;
  readonly desc: string;
  readonly requiredTier: 1 | 2 | 3;
  readonly scrapCost: number;
  readonly furyCost: number;
  readonly buildTime: number;
  readonly maxHp: number;
  readonly popBonus: number;
  readonly sightRadius: number;
}

export interface HqTierSpec {
  readonly tier: 2 | 3;
  readonly name: string;
  readonly desc: string;
  readonly scrapCost: number;
  readonly furyCost: number;
  readonly duration: number;
}

export interface MekUpgradeSpec {
  readonly id: MekUpgradeId;
  readonly name: string;
  readonly shortName: string;
  readonly desc: string;
  readonly requiredTier: 2 | 3;
  readonly scrapCost: number;
  readonly furyCost: number;
  readonly duration: number;
}

export interface CrusadeUnit {
  readonly id: number;
  team: 'player' | 'enemy';
  readonly kind: CrusadeUnitKind;
  readonly isHero: boolean;
  readonly isStructure: boolean;
  readonly armorClass: ArmorClass;
  readonly sightRadius: number;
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
  maxAttackCooldown: number;
  cloaked: boolean;
  cloakTimer: number;
  detected: boolean;
  stunTimer: number;
  buffTimer: number;
  empDisabledTimer: number;
  readonly detectRadius: number;
  lifeTimer: number | null;
  moveTarget: Vec2 | null;
  attackMoveTarget: Vec2 | null;
  orderHold: boolean;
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

export interface CrusadeBasePad {
  readonly id: number;
  /** 0 = War-Camp HQ site, >0 = Outpost ID. */
  readonly ownerSiteId: number;
  readonly pos: Vec2;
  kind: BasePadKind;
  team: 'player' | 'enemy' | 'neutral';
  hp: number;
  maxHp: number;
  /** 0..1 progress; 1 = operational. */
  buildProgress: number;
  buildTime: number;
  attackCooldown: number;
}

export interface CrusadeScrapNode {
  readonly id: number;
  readonly name: string;
  readonly pos: Vec2;
  readonly radius: number;
  readonly incomePerSec: number;
  owner: 'neutral' | 'player' | 'enemy';
  /** -1 = fully Directorate, 0 = neutral, +1 = fully Space Orc. */
  captureProgress: number;
  captureTeam: 'player' | 'enemy' | null;
}

export interface TrainQueueItem {
  readonly id: number;
  readonly kind: TrainableUnitKind;
  readonly padId: number;
  remaining: number;
  readonly duration: number;
}

export interface ActiveMekResearch {
  readonly id: MekUpgradeId;
  remaining: number;
  readonly duration: number;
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
  readonly grantKind: TrainableUnitKind;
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

export type ProjectileKind =
  'dakka' | 'snipe' | 'zap' | 'flame' | 'shell' | 'lobba' | 'acid' | 'choppa_wave';

export interface CrusadeProjectile {
  readonly id: number;
  readonly team: 'player' | 'enemy';
  readonly kind: ProjectileKind;
  readonly attackerKind: CrusadeUnitKind;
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
  readonly targetPos?: Vec2 | undefined;
  readonly radius?: number | undefined;
  readonly dir?: number | undefined;
  readonly team?: 'player' | 'enemy' | undefined;
  readonly text?: string | undefined;
  readonly color?: string | undefined;
  age: number;
  readonly duration: number;
}

export type CrusadeAudioEvent =
  | 'choppa'
  | 'dakka'
  | 'burna'
  | 'shell'
  | 'zap'
  | 'snipe'
  | 'explosion'
  | 'build_done'
  | 'train_done'
  | 'tier_up'
  | 'capture'
  | 'waaagh'
  | 'rez'
  | 'error';

export type BiomeTheme = 'volcanic_scrap' | 'gilded_foundry' | 'void_crater';

export interface DirectorateAiState {
  readonly enabled: boolean;
  scrap: number;
  techTier: 1 | 2 | 3;
  produceTimer: number;
  attackWaveTimer: number;
  recaptureTimer: number;
  defenseAlertTimer: number;
  defenseAlertPos: Vec2 | null;
  nestSpawnTimer: number;
}

export interface RememberedEnemyStructure {
  readonly id: number;
  readonly kind: EnemyUnitKind;
  readonly pos: Vec2;
  readonly radius: number;
}

// ---------------------------------------------------------------------------
// Reusable SC2-Port Mission Primitives (P1 World Cycle, P2 Convoy, P3 Lock/Duel)
// ---------------------------------------------------------------------------

export type WorldCycleKind = 'day_night' | 'cryo_freeze' | 'countdown_hold';

export interface WorldCycleState {
  readonly kind: WorldCycleKind;
  phase: 'day' | 'night' | 'clear' | 'freeze' | 'hold';
  phaseTimer: number;
  readonly calmDuration: number;
  readonly activeDuration: number;
  cycleCount: number;
  spawnTickTimer: number;
  barricadeBroken: boolean;
  readonly barricadeRect?: { x: number; y: number; w: number; h: number } | undefined;
}

export interface ConvoyWaveBlueprint {
  readonly spawnTime: number;
  readonly trackIndex: number;
  readonly label: string;
  readonly hp: number;
  readonly speed: number;
  readonly scrapReward: number;
  readonly furyReward: number;
  readonly express: boolean;
  readonly escorts: readonly EnemyUnitKind[];
  readonly trackBunkerPos?: Vec2 | undefined;
  readonly spawnsKillSquad?: boolean | undefined;
}

export interface CrusadeConvoy {
  readonly id: number;
  readonly unitId: number;
  readonly label: string;
  readonly trackIndex: number;
  readonly express: boolean;
  readonly waypoints: readonly Vec2[];
  waypointIdx: number;
  readonly speed: number;
  readonly scrapReward: number;
  readonly furyReward: number;
  escaped: boolean;
  destroyed: boolean;
}

export interface CrusadeConvoySystem {
  readonly tracks: readonly (readonly Vec2[])[];
  readonly schedule: readonly ConvoyWaveBlueprint[];
  nextScheduleIdx: number;
  active: CrusadeConvoy[];
  destroyedCount: number;
  escapedCount: number;
  readonly targetDestroyed: number;
  readonly maxEscaped: number;
}

export interface CrusadeLockShrine {
  readonly id: number;
  readonly name: string;
  readonly pos: Vec2;
  readonly radius: number;
  owner: 'neutral' | 'player' | 'enemy';
  /** -1 = Directorate, 0 = neutral, +1 = Space Orcs */
  captureProgress: number;
  readonly incomePerSec: number;
}

export interface CrusadeDuelState {
  readonly startPos: Vec2; // NW Pit of Sacrifice (progress <= 0 -> DEFEAT)
  readonly endPos: Vec2; // SE Pit of Sacrifice (progress >= 1 -> VICTORY)
  progress: number;
  readonly pushRadius: number;
  playerPower: number;
  enemyPower: number;
  checkpoint33Fired: boolean;
  checkpoint66Fired: boolean;
  waveTimer: number;
}

export interface CrusadeMissionBlueprint {
  readonly index: CrusadeMissionIndex;
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly biome: BiomeTheme;
  readonly hasHq: boolean;
  readonly aiEnabled: boolean;
  readonly map: GameMap;
  readonly campPos: Vec2;
  readonly heroSpawn: Vec2;
  readonly objectiveSummary: string;
  readonly enemyWaveOrigin: Vec2;
  readonly units: CrusadeUnit[];
  readonly outposts: CrusadeOutpost[];
  readonly basePads: CrusadeBasePad[];
  readonly scrapNodes: CrusadeScrapNode[];
  readonly cages: CrusadeCage[];
  readonly scrapDrops: CrusadeScrapDrop[];
  readonly worldCycle?: WorldCycleState | undefined;
  readonly convoySystem?: CrusadeConvoySystem | undefined;
  readonly lockShrines?: CrusadeLockShrine[] | undefined;
  readonly duel?: CrusadeDuelState | undefined;
}

export interface CrusadeMetaState {
  glory: number;
  unlockedClasses: HeroClassId[];
  unlockedWarband: TrainableUnitKind[];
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

export interface CrusadeSaveCheckpoint {
  readonly seed: number;
  readonly tier: number;
  readonly actIndex?: CrusadeActIndex | undefined;
  readonly missionIndex: CrusadeMissionIndex;
  readonly heroCandidate: RolledHeroCandidate;
  readonly blessings: BlessingId[];
  readonly gloryPot: number;
  readonly totalTime: number;
  readonly kills: number;
  readonly outpostsCaptured: number;
  readonly cagesFreed: number;
}

export interface CrusadeRunState {
  readonly seed: number;
  readonly tier: number;
  phase: CrusadePhase;
  actIndex: CrusadeActIndex;
  missionIndex: CrusadeMissionIndex;
  /** Selected opening mission on the Draft screen (defaults to 0 = Breakout; can pick 5..9!). */
  selectedStartMission: CrusadeMissionIndex;
  /** Selected next mission during Intermission (Branch A vs. Branch B for next Act). */
  selectedNextMission: CrusadeMissionIndex;
  missionId: string;
  missionTitle: string;
  missionSubtitle: string;
  biome: BiomeTheme;
  hasHq: boolean;

  candidates: RolledHeroCandidate[];
  rerollsLeft: number;
  heroCandidate: RolledHeroCandidate | null;
  heroClass: HeroClassSpec;
  spellCooldowns: [number, number, number, number, number];
  /** 0 when Hero is alive; >0 countdown until War-God slams a fresh Hero at War-Camp HQ. */
  heroRezTimer: number;

  blessings: BlessingId[];
  intermissionOffer: BlessingId[];

  gloryPot: number;
  bankedGlory: number;
  scrap: number;
  scrapFrac: number;
  fury: number;
  maxFury: number;
  combatIdleTimer: number;
  maxWarbandPop: number;

  hqTier: 1 | 2 | 3;
  hqUpgradeTimer: number;
  hqUpgradeDuration: number;
  mekUpgrades: MekUpgradeId[];
  activeMekResearch: ActiveMekResearch | null;
  trainQueue: TrainQueueItem[];

  activeGroup: SquadGroupId;
  selectedUnitIds: number[];
  bannerMode: BannerMode;
  rallyPos: Vec2;
  campPos: Vec2;
  enemyWaveOrigin: Vec2;
  enemyWaveTimer: number;

  map: GameMap;
  fog: Uint8Array;
  rememberedEnemyStructures: RememberedEnemyStructure[];
  ai: DirectorateAiState;
  units: CrusadeUnit[];
  outposts: CrusadeOutpost[];
  basePads: CrusadeBasePad[];
  scrapNodes: CrusadeScrapNode[];
  cages: CrusadeCage[];
  scrapDrops: CrusadeScrapDrop[];
  worldCycle: WorldCycleState | null;
  convoySystem: CrusadeConvoySystem | null;
  lockShrines: CrusadeLockShrine[];
  lockHoldTimer: number;
  duel: CrusadeDuelState | null;
  telegraphs: CrusadeTelegraph[];
  projectiles: CrusadeProjectile[];
  vfx: CrusadeVfxEvent[];
  audioEvents: CrusadeAudioEvent[];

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
