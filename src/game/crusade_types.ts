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

export type CrusadePhase = 'briefing' | 'playing' | 'victory' | 'defeat';

/**
 * Linear 10-Mission Single-Player RTS Campaign (M01..M10):
 *   0 = M01 Scrapyard Breakout (WoL · The Outlaws)
 *   1 = M02 Three Shrines of Gork (LotV · Temple of Unification, P3)
 *   2 = M03 Tin-Can Hijack (WoL · Breakout / Ghost of a Chance)
 *   3 = M04 Da Great Scrap-Train Heist (WoL · The Great Train Robbery, P2)
 *   4 = M05 Hold da Scrap-Fort (WoL · Zero Hour)
 *   5 = M06 Night of da Void-Squigs (WoL · Outbreak, P1)
 *   6 = M07 Foundry Blitz (WoL · Base-vs-Base Siege)
 *   7 = M08 Cryo-Foundry Raid (HotS · Harvest of Screams, P1)
 *   8 = M09 Krump da Void-Beast! (HotS · Supreme Apex Boss)
 *   9 = M10 Rak'Waaagh! Pit of Krump (LotV · Rak'Shir Finale, P3)
 */
export type CrusadeMissionIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export type HeroKitId = 'raider' | 'highlord' | 'kommando' | 'mekboss' | 'primal';

export type MissionWinCondition =
  | 'destroy_citadel'
  | 'hold_shrines'
  | 'destroy_reactors'
  | 'derail_trains'
  | 'destroy_staging_bases'
  | 'burn_huts'
  | 'destroy_spires'
  | 'kill_void_maw'
  | 'push_duel';

export interface CrusadeMissionCatalogEntry {
  readonly index: CrusadeMissionIndex;
  readonly missionNum: number;
  readonly shortTag: string;
  readonly title: string;
  readonly sc2Origin: string;
  readonly summary: string;
  readonly biome: BiomeTheme;
  readonly kitId: HeroKitId;
  readonly winCondition: MissionWinCondition;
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
  readonly furyCost: number;
  readonly range: number;
  readonly radius: number;
  readonly iconKey: string;
}

export interface HeroClassSpec {
  readonly id: HeroClassId;
  readonly kitId: HeroKitId;
  readonly name: string;
  readonly commanderName: string;
  readonly sc2KitTag: string;
  readonly title: string;
  readonly playstyle: string;
  readonly portrait: string;
  readonly maxHp: number;
  readonly speed: number;
  readonly range: number;
  readonly damage: number;
  readonly attackCooldown: number;
  readonly permaCloak: boolean;
  readonly abilities: readonly [
    HeroAbilitySpec,
    HeroAbilitySpec,
    HeroAbilitySpec,
    HeroAbilitySpec,
    HeroAbilitySpec,
  ];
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
  readonly armor: number;
  readonly sightRadius: number;
  readonly maxHp: number;
  readonly speed: number;
  readonly range: number;
  readonly damage: number;
  readonly attackCooldown: number;
  readonly radius: number;
  readonly fireWhileMoving?: boolean | undefined;
  readonly lineSplash?: boolean | undefined;
  readonly splashRadius?: number | undefined;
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
  readonly isAir: boolean;
  readonly armorClass: ArmorClass;
  readonly armor: number;
  readonly minRange: number;
  readonly fireWhileMoving: boolean;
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
  /** True once player explicitly moved/attack-moved this unit, so Follow banner won't yank it back. */
  stationed: boolean;
  attackTargetId: number | null;
  patrolA: Vec2 | null;
  patrolB: Vec2 | null;
  patrolForward: boolean;
  bossCycle: number;
  bossAttackTimer: number;
  shieldBashCd: number;
  /** Cached pathfinding waypoint to avoid running full BFS every tick. */
  cachedWaypoint?: Vec2 | null | undefined;
  cachedGoal?: Vec2 | null | undefined;
  repathTimer?: number | undefined;
  /** Short smooth visual leap/dash arc for mobility Hero Powers. */
  dashFrom?: Vec2 | null | undefined;
  dashTo?: Vec2 | null | undefined;
  dashTimer?: number | undefined;
  dashDuration?: number | undefined;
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
  readonly attackerId: number | null;
  readonly attackerKind: CrusadeUnitKind;
  readonly targetUnitId: number | null;
  readonly from: Vec2;
  pos: Vec2;
  targetPos: Vec2;
  readonly speed: number;
  readonly damage: number;
  readonly splash: number;
  readonly falloff?: boolean | undefined;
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
    | 'scorch'
    | 'move_order'
    | 'attack_order'
    | 'flame_line';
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

export interface CrusadeRunState {
  readonly seed: number;
  readonly tier: number;
  phase: CrusadePhase;
  missionIndex: CrusadeMissionIndex;
  /** Selected mission on the Campaign Briefing / Mission Select screen. */
  selectedMission: CrusadeMissionIndex;
  winCondition: MissionWinCondition;
  missionId: string;
  missionTitle: string;
  missionSubtitle: string;
  biome: BiomeTheme;
  hasHq: boolean;

  heroClass: HeroClassSpec;
  spellCooldowns: [number, number, number, number, number];
  /** 0 when Hero is alive; >0 countdown until War-God slams Hero back at War-Camp HQ. */
  heroRezTimer: number;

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
