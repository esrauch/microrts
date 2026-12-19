/**
 * Pure simulation types for IRON VANGUARD —
 * Pure Real-Time (Zero-Pause) 4-Hero Sci-Fantasy RPG Party Boss Rush.
 */

export interface Vec2 {
  x: number;
  y: number;
}

export type RaidPhase = 'title' | 'playing' | 'draft' | 'victory' | 'defeat';
export type RaidBiome = 'volcanic_scrap' | 'gilded_foundry' | 'void_crater';

export type HeroId = 'tank' | 'healer' | 'wizard' | 'rogue';

export type SkillId =
  | 'war_cry' // [Q] Tank: AoE Taunt
  | 'iron_bulwark' // [W] Tank: +75% Armor DR + Knockback Immune
  | 'nova_mend' // [E] Healer: Burst Party AoE Heal + Shield
  | 'bio_reboot' // [R] Healer: Rez dead ally (36s CD) OR Purge debuffs (10s CD)
  | 'stasis_nova' // [A] Wizard: Freeze Adds + Interrupt Boss Cast Bar
  | 'meteor_rift' // [S] Wizard: Tap->Target AoE Nuke + Detonate Plasma Coils
  | 'phase_mark' // [D] Rogue: Blink behind target + EXPOSED (+50% dmg taken)
  | 'grav_shove'; // [F] Rogue: Tap->Target Cone Knockback (Peel + Pinball Coils/Pillars!)

export interface SkillSpec {
  readonly id: SkillId;
  readonly heroId: HeroId;
  readonly hotkey: string;
  readonly name: string;
  readonly shortName: string;
  readonly color: string;
  readonly baseCd: number;
  readonly targeted: 'instant' | 'ground_aoe' | 'cone';
  readonly radius: number;
  readonly description: string;
}

export type RelicTag = 'vanguard' | 'aegis' | 'swarm' | 'overclock' | 'void_burn';

export type RelicId =
  | 'spiked_war_horn'
  | 'ironclad_thorns'
  | 'overheal_arc_coil'
  | 'phoenix_defib_core'
  | 'drop_pod_overdrive'
  | 'banner_of_da_swarm'
  | 'twin_barrel_socket'
  | 'chrono_siphon_lens'
  | 'phase_capacitor'
  | 'pinball_reactor'
  | 'vampiric_expose'
  | 'twin_comet_rift'
  | 'juggernaut_charge'
  | 'molten_bulwark'
  | 'sanctuary_beam'
  | 'purifying_nova'
  | 'scrap_artillery'
  | 'turret_overcharge'
  | 'quantum_reset'
  | 'chrono_haste_field'
  | 'singularity_nova'
  | 'shadow_clone_mark'
  | 'chain_coil_capacitor'
  | 'titan_slayer_core';

export interface RelicSpec {
  readonly id: RelicId;
  readonly name: string;
  readonly tag: RelicTag;
  readonly color: string;
  readonly summary: string;
}

export type ForgeUpgradeId = 'temper_weapons' | 'plasteel_plating' | 'cursed_overclock';

export interface ForgeUpgradeSpec {
  readonly id: ForgeUpgradeId;
  readonly name: string;
  readonly color: string;
  readonly summary: string;
}

export interface HeroState {
  readonly id: HeroId;
  readonly name: string;
  readonly roleLabel: string;
  readonly color: string;
  pos: Vec2;
  radius: number;
  moveTarget: Vec2 | null;
  focusEnemyId: number | null;
  focusAllyId: HeroId | null; // Cleric priority heal target
  hp: number;
  maxHp: number;
  shield: number;
  shieldTimer: number;
  alive: boolean;
  armor: number; // baseline damage reduction (0..0.75)
  moveSpeed: number;
  range: number;
  attackDmg: number; // or heal power for healer
  attackCd: number;
  attackTimer: number;
  facing: number;
  walkCycle: number;
  lungeTimer: number;
  holdTimer: number; // Post-drag hold-out grace timer (2.5s) before melee passively returns to boss
  animTimer: number;
  hitFlash: number;
  // Active status effects / raid mechanics
  bulwarkTimer: number; // Tank +75% DR + knockback immunity
  invulnTimer: number; // Brief blink/rez invuln
  webbedTimer: number; // Boss 2 Cyber-Web disable
  bombTimer: number; // Boss 2 Living Bomb countdown (> 0 = ticking!)
  bombRadius: number;
  acidTimer: number; // Minor acid DoT while standing in puddles
  rezChannelTimer: number; // Healer casting Bio-Reboot
  rezTargetHeroId: HeroId | null;
  phoenixUsed: boolean; // Per-boss flag for Phoenix Defib Core relic
  healBeamTargetId: HeroId | null; // Visual emerald beam target
}

export type BossIndex = 0 | 1 | 2 | 3 | 4;
export type BossId = 'scrap_colossus' | 'arachna_9' | 'magma_pyrox' | 'twin_archons' | 'void_maw';

export interface BossCastState {
  readonly id: string;
  readonly name: string;
  readonly kind:
    | 'tank_buster'
    | 'cleave'
    | 'bull_charge'
    | 'quake_stomp'
    | 'brood_mend'
    | 'acid_volley'
    | 'wrath_knockback'
    | 'magma_dance'
    | 'radiant_heal'
    | 'stack_meteor'
    | 'void_donut'
    | 'void_breath'
    | 'pillar_death_beam';
  readonly interruptible: boolean;
  elapsed: number;
  duration: number;
  targetHeroId: HeroId | null;
  targetPos: Vec2;
  angle: number;
}

export interface TwinBossCompanion {
  readonly name: string;
  pos: Vec2;
  radius: number;
  facing: number;
  walkCycle: number;
  hitFlash: number;
  attackTimer: number;
  casting: boolean;
}

export interface BossState {
  readonly id: number;
  readonly bossId: BossId;
  readonly name: string;
  readonly subtitle: string;
  pos: Vec2;
  vel: Vec2;
  radius: number;
  hp: number;
  maxHp: number;
  armorShredTimer: number; // -25% armor -> takes +25% bonus dmg!
  exposedTimer: number; // Rogue Phase Mark -> +50% dmg taken!
  staggerTimer: number; // Pillar Crash (4.5s, 2x dmg!) or Interrupt (4s, 1.35x dmg!)
  staggerDmgMult: number;
  tauntedTimer: number;
  tauntHeroId: HeroId | null;
  facing: number;
  walkCycle: number;
  hitFlash: number;
  attackTimer: number;
  phaseIndex: number; // 0, 1, 2
  // Boss Script Scheduler
  abilityCd: number;
  scriptStep: number;
  addWaveTimer: number;
  cast: BossCastState | null;
  // Linked companion boss (Boss 4: Twin Archons — Void Archon!)
  twin: TwinBossCompanion | null;
  // Active charge motion (Boss 1 Bull-Charge)
  charging: boolean;
  chargeDir: Vec2;
  chargeTimer: number;
  // Threat table per HeroId
  threat: Record<HeroId, number>;
}

export type MobArchetype = 'swarmer' | 'ring_breaker' | 'volatile_bomber';

export interface TrashMob {
  readonly id: number;
  readonly archetype: MobArchetype;
  pos: Vec2;
  vel: Vec2;
  radius: number;
  hp: number;
  maxHp: number;
  moveSpeed: number;
  damage: number;
  attackTimer: number;
  facing: number;
  walkCycle: number;
  hitFlash: number;
  frozenTimer: number; // Stasis Nova freeze
  stunTimer: number; // Pinball Reactor stun
  tauntedTimer: number;
  exposedTimer: number;
  shovedByRogueTimer: number; // Enables friendly-fire detonation / Pinball collision!
  targetRingId: number | null;
}

export interface FriendlyUnit {
  readonly id: number;
  readonly kind: 'scrap_boy' | 'armored_bruiser';
  pos: Vec2;
  radius: number;
  hp: number;
  maxHp: number;
  moveSpeed: number;
  damage: number;
  attackTimer: number;
  facing: number;
  walkCycle: number;
  hitFlash: number;
  life: number;
  explodesOnDeath: boolean;
}

export type ControlRingMode = 'capture_defend' | 'charge_trigger' | 'hold_power';
export type ControlRingKind =
  'war_gate' | 'rail_turret' | 'overclock' | 'ion_strike' | 'aegis_well';

export interface ControlRing {
  readonly id: number;
  readonly mode: ControlRingMode;
  readonly kind: ControlRingKind;
  readonly label: string;
  readonly pos: Vec2;
  readonly radius: number;
  owner: 'neutral' | 'player';
  contested: boolean;
  progress: number; // 0..1
  actionTimer: number; // spawn wave timer / turret shot timer / charge_trigger cooldown
  secondaryTimer?: number;
}

export type ArenaPropKind = 'pillar' | 'plasma_coil';

export interface ArenaProp {
  readonly id: number;
  readonly kind: ArenaPropKind;
  readonly pos: Vec2;
  readonly radius: number;
  intact: boolean;
  respawnTimer: number; // Plasma Coils respawn after 18s; Pillars stay shattered rubble
  hitFlash: number;
}

export type TelegraphKind =
  | 'circle'
  | 'cone'
  | 'line'
  | 'acid_pool'
  | 'burn_zone'
  | 'donut'
  | 'band'
  | 'stack_circle'
  | 'los_beam';

export interface ArenaTelegraph {
  readonly id: number;
  readonly team: 'enemy' | 'player';
  readonly kind: TelegraphKind;
  readonly pos: Vec2;
  readonly radius: number;
  readonly innerRadius?: number;
  readonly bandXMin?: number;
  readonly bandXMax?: number;
  readonly targetHeroId?: HeroId;
  readonly minStack?: number;
  readonly angle?: number;
  readonly coneHalfAngle?: number;
  readonly endPos?: Vec2;
  readonly width?: number;
  readonly damage: number;
  readonly color: string;
  readonly leaveAcid?: boolean;
  age: number;
  duration: number;
  tickTimer?: number; // For persistent acid_pool / burn_zone
}

export interface RaidProjectile {
  readonly id: number;
  readonly team: 'player' | 'enemy';
  readonly pos: Vec2;
  readonly vel: Vec2;
  readonly targetId: number | null; // enemy id if homing/tracking
  readonly damage: number;
  readonly splashRadius: number;
  readonly color: string;
  readonly shredArmor?: boolean;
  readonly pierce?: boolean;
  readonly hitIds?: number[] | undefined;
  readonly sourceHeroId?: HeroId;
  age: number;
  life: number;
}

export interface RaidParticle {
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

export interface RaidDecal {
  readonly id: number;
  readonly kind: 'crater' | 'scorch' | 'rubble';
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly seed: number;
}

export interface RaidVfx {
  readonly id: number;
  readonly kind:
    'ring_burst' | 'explosion' | 'slash' | 'lightning' | 'meteor' | 'cone_blast' | 'float_text';
  readonly pos: Vec2;
  readonly targetPos?: Vec2;
  readonly radius?: number;
  readonly angle?: number;
  readonly color: string;
  readonly text?: string | undefined;
  age: number;
  duration: number;
}

export type RaidAudioEvent =
  | 'taunt'
  | 'bulwark'
  | 'aoe_heal'
  | 'rez'
  | 'purge'
  | 'stasis'
  | 'interrupt'
  | 'meteor'
  | 'phase_blink'
  | 'grav_shove'
  | 'pillar_crash'
  | 'coil_boom'
  | 'ring_captured'
  | 'ring_lost'
  | 'boss_cast'
  | 'boss_slam'
  | 'hero_down'
  | 'boss_down'
  | 'relic_pick';

export interface PendingComet {
  readonly pos: Vec2;
  readonly radius: number;
  readonly damage: number;
  delay: number;
}

export interface RaidRunState {
  seed: number;
  rngState: number;
  nextId: number;
  phase: RaidPhase;
  practiceMode: boolean;
  bossIndex: BossIndex; // 5-Boss Gauntlet: 0..4
  endlessLoop: number; // 0 = Main 5-Boss Run, 1+ = Endless Escalation Loop!
  hasLavaEdges: boolean; // Boss 3 & 5: Grav-Shove mobs into perimeter Lava/Void Trench = INSTANT KILL!
  biome: RaidBiome;
  arenaW: number;
  arenaH: number;
  elapsed: number;
  totalRunElapsed: number;
  skillsCastCount: number; // Quantum Reset relic counter
  warCryBuffTimer: number; // Juggernaut Charge relic buff timer on Tank
  // 4-Hero Party & Unified 8-Button Master Action Bar
  heroes: HeroState[];
  skillCooldowns: Record<SkillId, number>;
  skillMaxCooldowns: Record<SkillId, number>;
  // Boss, Adds, Friendly Ring Troops, Rings, Props, Telegraphs
  boss: BossState;
  mobs: TrashMob[];
  friendlies: FriendlyUnit[];
  rings: ControlRing[];
  props: ArenaProp[];
  telegraphs: ArenaTelegraph[];
  projectiles: RaidProjectile[];
  pendingComets: PendingComet[];
  particles: RaidParticle[];
  decals: RaidDecal[];
  vfx: RaidVfx[];
  audioEvents: RaidAudioEvent[];
  // Roguelike Build State
  relics: RelicId[];
  draftRelicChoices: RelicId[];
  draftForgeChoices: ForgeUpgradeId[];
  pickedRelicInDraft: boolean;
  pickedForgeInDraft: boolean;
  pickedForgeId: ForgeUpgradeId | null;
  partyDmgMult: number;
  partyHpMult: number;
  partyCdMult: number;
  bossHpMult: number;
  bossDmgMult: number;
  // Juice & Encounter Callouts
  shakeIntensity: number;
  bannerText: string;
  bannerColor: string;
  bannerTimer: number;
  // Run Stats
  bossesDefeated: number;
  mobsKilled: number;
  interruptsLanded: number;
  pillarsShattered: number;
  coilsDetonated: number;
  ringsCaptured: number;
  deathsCount: number;
}
