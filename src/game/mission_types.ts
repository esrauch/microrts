/**
 * Pure simulation types for multi-mission single-hero RTS scenarios
 * (SC2 "Breakout" & "Ghost of a Chance", plus future campaign missions).
 * Zero Canvas, DOM, or rendering imports.
 */
import type { GameMap } from './map';
import type { Vec2 } from './types';

export type { Vec2 };

export type Side = 'player' | 'enemy';

export type Difficulty = 'standard' | 'hard' | 'brutal';

export type MissionId = 'breakout' | 'ghost_of_a_chance' | 'enemy_within' | 'supreme';

export type MissionTheme = 'volcanic' | 'orbital' | 'protoss_ship' | 'zerus_jungle';

export type HeroKitId = 'tosh' | 'nova' | 'niadra' | 'kerrigan';

export type ArmorClass = 'light' | 'armored' | 'none';

export type SpellSlot = 0 | 1 | 2 | 3;

export type SpellId =
  | 'mind_blast'
  | 'psi_shield'
  | 'consumption'
  | 'nuke'
  | 'snipe'
  | 'domination'
  | 'squad_order'
  | 'parasitic_consume'
  | 'spawn_zerglings'
  | 'spawn_roaches'
  | 'spawn_hydralisks'
  | 'leaping_strike'
  | 'psionic_shift'
  | 'mend'
  | 'spawn_banelings';

export interface SpellSpec {
  readonly slot: SpellSlot;
  readonly id: SpellId;
  readonly name: string;
  readonly shortName: string;
  readonly hotkey: string;
  readonly icon: string;
  readonly iconPath: string;
  readonly energyCost: number;
  readonly cooldown: number;
  readonly range: number;
  readonly radius: number;
  readonly instant: boolean;
  /** Preview tint color when aiming on canvas. */
  readonly aimColor?: string;
  readonly desc: string;
}

export type MissionUnitKind =
  | 'hero'
  | 'marine'
  | 'marauder'
  | 'medic'
  | 'reaper'
  | 'scv'
  | 'hellion'
  | 'diamondback'
  | 'siege_tank'
  | 'thor'
  | 'viking'
  | 'banshee'
  | 'battlecruiser'
  | 'ghost'
  | 'spectre'
  | 'raven'
  | 'turret'
  | 'bunker'
  | 'factory'
  | 'starport'
  | 'prison_hq'
  | 'ally_hq'
  | 'gate_control'
  | 'objective_reactor'
  | 'debris'
  | 'zergling'
  | 'roach'
  | 'hydralisk'
  | 'critter'
  | 'ursadon'
  | 'zealot'
  | 'stalker'
  | 'immortal'
  | 'gateway'
  | 'photon_cannon'
  | 'warp_drive'
  | 'escape_pod'
  | 'primal_egg'
  | 'baneling'
  | 'yagdra'
  | 'kraith'
  | 'slivan'
  | 'zurvan'
  | 'xelnaga_relic';

export type UnitAnimState = 'idle' | 'walk' | 'attack';

export interface MissionUnit {
  readonly id: number;
  side: Side;
  readonly kind: MissionUnitKind;
  readonly isStatic: boolean;
  readonly isAir: boolean;
  readonly isStructure: boolean;
  readonly isBio: boolean;
  readonly isHero: boolean;
  /** True for autonomous AI lane-wave allies (Breakout). */
  isAllyWave: boolean;
  /** True for player-side squad & dominated units obeying Squad Orders (Ghost of a Chance). */
  isSquad: boolean;
  /** True while this unit is currently mind-controlled by Nova's Domination. */
  dominated: boolean;
  /** Multi-section missions: 0, 1, 2 (units in other sections stay dormant until active). */
  sectionIndex: number;
  /** Base/Outpost ID this enemy unit or structure belongs to (`base_1`, `base_2`, or null). */
  readonly outpostId: string | null;
  /** Cell Block ID this enemy guard belongs to (`cell_a`, `cell_b`, or null). */
  readonly cellId: string | null;
  /** Gate ID opened when this `gate_control` is destroyed. */
  readonly gateId: string | null;
  /** Trigger tag (e.g. `sec2_lz` for reinforcement drop, `caged_thor` for debris release). */
  readonly zoneTag: string | null;
  /** Optional custom world label (e.g. `Jorium Stockpile`, `Jackson's Revenge`). */
  readonly label: string | null;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  heading: number;
  anim: UnitAnimState;
  animTime: number;
  attackCd: number;
  /** Remaining Mind Blast stun duration in seconds (disables attacks AND detection!). */
  stunTimer: number;
  /** Detection radius in tiles (`0` for non-detectors). */
  readonly detectRadius: number;
  /** Minimum firing range in tiles (Siege Tanks in Siege Mode cannot shoot inside their deadzone!). */
  readonly minRange: number;
  /** True when a Siege Tank is deployed in immobile Siege Mode. */
  sieged: boolean;
  /** Remaining deploy/undeploy transition time for Siege Tanks. */
  siegeTransition: number;
  /** Optional back-and-forth patrol waypoints for Ravens / patrols. */
  patrol?: readonly Vec2[];
  patrolIndex: number;
  /** Flee timer when a Raven takes damage (forces Mind Blast stun to finish it!). */
  fleeTimer: number;
  /** Manual move destination for Hero. */
  moveGoal: Vec2 | null;
  /** Locked enemy target ID for Hero. */
  targetId: number | null;
  /** Current lane waypoint index for autonomous AI Allied waves. */
  laneIndex: number;
  /** Enemy production building spawn timer (Factory -> Hellions/SCVs, Starport -> Ravens). */
  spawnTimer: number;
  /** Guard leash anchor so garrisoned enemies hold their positions. */
  guardPos: Vec2;
  /** Special ability cooldown (Dominion Ghost EMP, Spectre Nuke, Dominated BC Yamato). */
  specialCd: number;
  /** True while caged behind destructible debris (awakens hostile to everyone when freed!). */
  caged: boolean;
  /** True for Niadra's mobile Zerg micro-swarm units (auto-escort & swarm Niadra's targets!). */
  isSwarm?: boolean;
  /** True for passive stasis critters & uninfested Ursadons (prey for Biomass / Infestation!). */
  passivePrey?: boolean;
  /** Biomass awarded to Niadra when consumed or killed. */
  biomassValue?: number;
  /** Supply cost for mobile-hive swarm cap. */
  supplyCost?: number;
  /** Seconds since last hit before Protoss plasma shields begin regenerating. */
  shieldRegenDelay?: number;
  /** True for Protoss purge squads that hunt & kill passive stasis critters/Ursadons when active! */
  purgePrey?: boolean;
  /** Optional gate ID: when all enemies with this `clearGateId` die, that security gate opens! */
  readonly clearGateId?: string | null;
  /** True while a Primal Boss (e.g. Yagdra) is burrowed invulnerably underground during an egg phase. */
  burrowed?: boolean;
  /** Remaining phase/burrow timer for bosses or hatch countdown for Primal Eggs. */
  phaseTimer?: number;
  /** Current boss phase index (0 = opening, 1 = mid, 2 = enraged). */
  bossPhase?: number;
  /** Alternating telegraph pattern counter for bosses. */
  bossPatternIndex?: number;
  /** True for Primal Boss units that project telegraphed attacks and display the Boss Health Bar. */
  isBoss?: boolean;
}

export interface OutpostState {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  captured: boolean;
  readonly spawnLaneIndex: number;
  readonly rewardLabel: string;
  readonly unlocksNukes: boolean;
}

export interface PrisonCellState {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly rewardUnit: 'diamondback' | 'siege_tank';
  readonly rewardLabel: string;
  freed: boolean;
}

export interface SecurityGateState {
  readonly id: string;
  readonly name: string;
  readonly sectionIndex: number;
  /** Map tiles blocked while the security laser gate is closed. */
  readonly tiles: readonly Vec2[];
  /** If true, gate automatically opens once all enemies tagged with `clearGateId === id` die. */
  readonly unlockOnClear?: boolean;
  open: boolean;
}

export interface NukeSiloState {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly sectionIndex: number;
  readonly charges: number;
  captured: boolean;
}

export interface ReinforcementDropSpec {
  readonly kind: MissionUnitKind;
  readonly dx: number;
  readonly dy: number;
}

export interface ReinforcementZoneState {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly sectionIndex: number;
  /** All enemy units with this `zoneTag` must be cleared to trigger the drop. */
  readonly triggerTag: string;
  readonly units: readonly ReinforcementDropSpec[];
  readonly bannerText: string;
  triggered: boolean;
}

export interface SectionTransitionSpec {
  readonly sectionIndex: number;
  readonly name: string;
  readonly objectiveLabel: string;
  readonly heroSpawn: Vec2;
  readonly startSquad: readonly ReinforcementDropSpec[];
  readonly introBanner: string;
}

export interface SquadOrderState {
  readonly x: number;
  readonly y: number;
  readonly targetId: number | null;
}

export interface MissionTracer {
  readonly id: number;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly color: string;
  readonly width: number;
  ttl: number;
  readonly maxTtl: number;
}

export interface MissionEffect {
  readonly id: number;
  readonly kind:
    | 'mind_blast'
    | 'psi_shield'
    | 'consumption'
    | 'nuke_blast'
    | 'ghost_emp'
    | 'tank_shell'
    | 'snipe_hit'
    | 'domination_cast'
    | 'yamato_hit'
    | 'bio_consume'
    | 'swarm_spawn'
    | 'warp_overload'
    | 'ursadon_leap'
    | 'cocoon_hatch'
    | 'leap_strike'
    | 'psi_shift'
    | 'mend_wave'
    | 'boss_slam'
    | 'baneling_pop'
    | 'relic_pickup';
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  elapsed: number;
  readonly duration: number;
}

export interface PendingStrike {
  readonly id: number;
  readonly kind: 'nuke' | 'ghost_emp';
  readonly attackerSide: Side;
  /** Optional caster unit ID — if killed before impact, an enemy Spectre's Nuke is cancelled! */
  readonly casterUnitId?: number;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly damage: number;
  readonly bonusStructure: number;
  elapsed: number;
  readonly delay: number;
}

export interface MissionDeath {
  readonly id: number;
  readonly spriteId: string;
  readonly side: Side;
  readonly x: number;
  readonly y: number;
  elapsed: number;
  readonly duration: number;
}

export interface SpellUnlocks {
  mindBlast: boolean;
  psiShield: boolean;
  consumption: boolean;
  nuke: boolean;
}

export interface HeroRuntimeState {
  energy: number;
  maxEnergy: number;
  /** Remaining Psi Shield duration (up to 10s, absorbs up to 300 dmg). */
  psiShieldTimer: number;
  /** Cooldowns in seconds for slots 0..3 (Q, W, E, R). */
  cooldowns: [number, number, number, number];
  /** Legacy Breakout unlock flags (kept synced with `unlockedSlots`). */
  unlocked: SpellUnlocks;
  /** Generalized per-slot unlock flags for any 4-spell hero kit. */
  unlockedSlots: [boolean, boolean, boolean, boolean];
  /** True while inside an active detector radius or revealed by a Ghost EMP. */
  detected: boolean;
  /** Remaining decloak seconds from a Dominion Ghost EMP hit. */
  empRevealTimer: number;
  /** Remaining nuke charges. */
  nukeCharges: number;
  maxNukeCharges: number;
  /** Lowest HP Hero reached (for "Cool Hand Tosh" / survival tracking). */
  lowestHp: number;
  /** Currently mind-controlled unit ID for Nova's Domination (null if none). */
  dominatedUnitId: number | null;
  /** Kills scored by Dominated units ("Dominate Tricks" tracking). */
  dominatedKills: number;
}

export type MissionOutcome = 'playing' | 'victory' | 'defeat';

export interface BannerNotice {
  readonly text: string;
  readonly tone: 'info' | 'good' | 'warn';
  remaining: number;
}

export interface MissionSnapshot {
  readonly label: string;
  readonly json: string;
}

export interface EnemyWithinState {
  /** 0 = Larval Parasite, 1 = Broodmother (Zerglings), 2 = Mature (Roaches), 3 = Apex (Hydralisks). */
  evolutionTier: 0 | 1 | 2 | 3;
  biomass: number;
  supplyUsed: number;
  maxSupply: number;
  stage: 'hunt_biomass' | 'find_vent' | 'destroy_warp' | 'escape_meltdown' | 'destroy_pods';
  /** ID of the Giant Ursadon currently hijacked & directly piloted by Larva Niadra (null if outside). */
  hostedUrsadonId: number | null;
  /** True while Larva Niadra (Tier 0) is concealed inside a Chamber 1 Steam Vent. */
  larvaHidden: boolean;
  /** Countdown (s) while Larva Niadra cocoons inside the Ventilation Shaft before hatching into Stage 1. */
  cocoonTimer: number | null;
  /** True once the Chamber 5 Protoss purge alarm for the Bonus Alpha Ursadon has fired. */
  bonusPurgeAlerted: boolean;
  readonly steamVents: readonly {
    readonly x: number;
    readonly y: number;
    readonly radius: number;
  }[];
  readonly ventZone: { readonly x: number; readonly y: number; readonly radius: number };
  readonly stasisSafeZone: { readonly x: number; readonly y: number; readonly radius: number };
  readonly warpBlastRect: {
    readonly x0: number;
    readonly y0: number;
    readonly x1: number;
    readonly y1: number;
  };
  meltdownTimer: number | null;
  podLaunchTimer: number | null;
  minPodTimerAtClear: number;
  bonusUrsadonInfested: boolean;
  ursadonKills: number;
  /** Initial number of Bridge Escape Pods to destroy (4 in half-scale SC2). */
  readonly escapePodsTotal: number;
  /** X-coordinate threshold for the Bridge compartment (victory requires all Bridge Protoss dead too!). */
  readonly bridgeMinX: number;
  protossKilled: number;
  readonly protossTotal: number;
}

export type HazardShape = 'circle' | 'line' | 'cone' | 'sector';

/**
 * Generalized ground-telegraphed boss attack (circle slam/lob, charge lane, flame cone,
 * or 1/3-arena sector sweep). Draws a crisp red telegraph with wind-up fill bar, then resolves!
 */
export interface TelegraphedHazard {
  readonly id: number;
  readonly bossId: number;
  readonly attackerSide: Side;
  readonly shape: HazardShape;
  readonly x: number;
  readonly y: number;
  /** Endpoint for 'line' hazards (Kraith Charge, Zurvan Lightning Beam). */
  readonly x2?: number;
  readonly y2?: number;
  /** Radius for 'circle', 'cone', and 'sector' hazards. */
  readonly radius: number;
  /** Half-width for 'line' hazards. */
  readonly halfWidth?: number;
  /** Center angle (radians) for 'cone' / 'sector' hazards. */
  readonly angle?: number;
  /** Half-angle spread (radians) for 'cone' / 'sector' hazards. */
  readonly halfArc?: number;
  elapsed: number;
  readonly delay: number;
  readonly damage: number;
  readonly stun?: number;
  /** If true, boss physically charges along the line from (x, y) to (x2, y2) on resolution (Kraith!). */
  readonly bossCharge?: boolean;
  /** Optional Primal Zerglings dropped when Kraith completes a Charge! */
  readonly spawnOnResolve?: number;
  readonly label?: string;
}

export interface SupremeBossArena {
  readonly id: string;
  readonly bossKind: 'yagdra' | 'kraith' | 'slivan' | 'zurvan';
  readonly bossName: string;
  readonly x: number;
  readonly y: number;
  readonly triggerRadius: number;
  triggered: boolean;
  defeated: boolean;
}

export interface SupremeState {
  bossesKilled: number;
  readonly bossesTotal: number;
  activeBossId: number | null;
  relicsCollected: number;
  readonly relicsTotal: number;
  kerriganKills: number;
  readonly arenas: SupremeBossArena[];
}

export interface MissionState {
  readonly id: MissionId;
  readonly title: string;
  readonly heroName: string;
  readonly heroKit: HeroKitId;
  readonly theme: MissionTheme;
  readonly difficulty: Difficulty;
  readonly map: GameMap;
  readonly spells: readonly [SpellSpec, SpellSpec, SpellSpec, SpellSpec];
  readonly hasWaves: boolean;
  readonly laneWaypoints: readonly Vec2[];
  readonly psiShieldTrigger: { readonly x: number; readonly y: number; readonly radius: number };
  readonly consumptionTrigger: { readonly x: number; readonly y: number; readonly radius: number };
  readonly fortressRect: {
    readonly x0: number;
    readonly y0: number;
    readonly x1: number;
    readonly y1: number;
  };
  readonly sections: readonly SectionTransitionSpec[];
  sectionIndex: number;
  gates: SecurityGateState[];
  silos: NukeSiloState[];
  reinforcementZones: ReinforcementZoneState[];
  squadOrder: SquadOrderState | null;
  spectresKilled: number;
  readonly spectresTotal: number;
  enemyWithin: EnemyWithinState | null;
  supreme: SupremeState | null;
  hazards: TelegraphedHazard[];
  hero: HeroRuntimeState;
  units: MissionUnit[];
  outposts: OutpostState[];
  cells: PrisonCellState[];
  tracers: MissionTracer[];
  effects: MissionEffect[];
  pendingStrikes: PendingStrike[];
  deaths: MissionDeath[];
  waveTimer: number;
  readonly waveInterval: number;
  waveCount: number;
  camera: Vec2;
  time: number;
  kills: number;
  nukeKills: number;
  paused: boolean;
  outcome: MissionOutcome;
  nextId: number;
  banner: BannerNotice | null;
  checkpoint: MissionSnapshot | null;
}

export type MissionCommand =
  | { readonly type: 'moveHero'; readonly x: number; readonly y: number }
  | { readonly type: 'attackTarget'; readonly targetId: number }
  | {
      readonly type: 'castSpell';
      readonly slot: SpellSlot;
      readonly x?: number;
      readonly y?: number;
      readonly targetId?: number;
    }
  | { readonly type: 'castMindBlast'; readonly x: number; readonly y: number }
  | { readonly type: 'castPsiShield' }
  | { readonly type: 'castConsumption'; readonly targetId?: number }
  | { readonly type: 'castNuke'; readonly x: number; readonly y: number }
  | {
      readonly type: 'castSnipe';
      readonly x: number;
      readonly y: number;
      readonly targetId?: number;
    }
  | {
      readonly type: 'castDomination';
      readonly x: number;
      readonly y: number;
      readonly targetId?: number;
    }
  | {
      readonly type: 'orderSquad';
      readonly x: number;
      readonly y: number;
      readonly targetId?: number;
    }
  | { readonly type: 'togglePause' }
  | { readonly type: 'reloadCheckpoint' };
