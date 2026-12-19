/**
 * Pure simulation engine for IRON VANGUARD —
 * Pure Real-Time (Zero-Pause) 4-Hero Sci-Fantasy RPG Party Boss Rush.
 *
 * Strictly zero Canvas/DOM/WebAudio dependencies so it runs deterministically
 * in Vitest and cleanly drives any renderer.
 */
import { ARENA_H, ARENA_W, buildBossEncounter, TOTAL_BOSSES } from './raid_bosses';
import { FORGE_UPGRADES, MASTER_SKILLS, RAID_RELICS, SKILL_MAP } from './raid_relics';
import type {
  ArenaProp,
  ArenaTelegraph,
  BossIndex,
  BossState,
  ControlRing,
  ForgeUpgradeId,
  HeroId,
  HeroState,
  MobArchetype,
  RaidAudioEvent,
  RaidRunState,
  RelicId,
  SkillId,
  TrashMob,
  Vec2,
} from './raid_types';

const MAX_VFX = 90;
const MAX_PARTICLES = 260;
const MAX_DECALS = 48;
const MAX_FRIENDLIES_PER_RING = 5;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function nextRand(run: RaidRunState): number {
  let t = (run.rngState + 0x6d2b79f5) | 0;
  run.rngState = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function hasRelic(run: RaidRunState, id: RelicId): boolean {
  return run.relics.includes(id);
}

export function getHero(run: RaidRunState, id: HeroId): HeroState {
  const h = run.heroes.find((x) => x.id === id);
  if (!h) throw new Error(`Missing hero ${id}`);
  return h;
}

function emitAudio(run: RaidRunState, ev: RaidAudioEvent): void {
  if (run.audioEvents.length < 32) run.audioEvents.push(ev);
}

function pushBanner(run: RaidRunState, text: string, color: string, duration = 3.2): void {
  run.bannerText = text;
  run.bannerColor = color;
  run.bannerTimer = duration;
}

function pushShake(run: RaidRunState, intensity: number): void {
  if (intensity > run.shakeIntensity) run.shakeIntensity = Math.min(16, intensity);
}

function pushVfx(run: RaidRunState, vfx: Omit<RaidRunState['vfx'][number], 'id' | 'age'>): void {
  if (run.vfx.length >= MAX_VFX) run.vfx.shift();
  run.vfx.push({ ...vfx, id: run.nextId++, age: 0 });
}

function pushFloatText(run: RaidRunState, pos: Vec2, text: string, color: string): void {
  pushVfx(run, {
    kind: 'float_text',
    pos: { x: pos.x, y: pos.y - 0.6 },
    color,
    text,
    duration: 0.9,
  });
}

function pushDecal(
  run: RaidRunState,
  kind: 'crater' | 'scorch' | 'rubble',
  x: number,
  y: number,
  radius: number,
): void {
  if (run.decals.length >= MAX_DECALS) run.decals.shift();
  run.decals.push({
    id: run.nextId++,
    kind,
    x,
    y,
    radius,
    seed: Math.floor(nextRand(run) * 9999),
  });
}

function spawnParticles(
  run: RaidRunState,
  pos: Vec2,
  count: number,
  color1: string,
  color2: string,
  spdMin: number,
  spdMax: number,
  sizeMin: number,
  sizeMax: number,
  lifeMin: number,
  lifeMax: number,
  additive = false,
): void {
  for (let i = 0; i < count; i++) {
    if (run.particles.length >= MAX_PARTICLES) run.particles.shift();
    const ang = nextRand(run) * Math.PI * 2;
    const spd = spdMin + nextRand(run) * (spdMax - spdMin);
    run.particles.push({
      id: run.nextId++,
      x: pos.x + (nextRand(run) - 0.5) * 0.4,
      y: pos.y + (nextRand(run) - 0.5) * 0.4,
      z: 0.15 + nextRand(run) * 0.4,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      vz: 2.2 + nextRand(run) * 4.5,
      color: i % 2 === 0 ? color1 : color2,
      size: sizeMin + nextRand(run) * (sizeMax - sizeMin),
      age: 0,
      life: lifeMin + nextRand(run) * (lifeMax - lifeMin),
      additive,
    });
  }
}

function makeInitialHeroes(hpMult: number): HeroState[] {
  const mk = (
    id: HeroId,
    name: string,
    roleLabel: string,
    color: string,
    x: number,
    y: number,
    maxHp: number,
    armor: number,
    moveSpeed: number,
    range: number,
    attackDmg: number,
    attackCd: number,
  ): HeroState => {
    const scaledHp = Math.round(maxHp * hpMult);
    return {
      id,
      name,
      roleLabel,
      color,
      pos: { x, y },
      radius: 0.72,
      moveTarget: null,
      focusEnemyId: null,
      focusAllyId: null,
      hp: scaledHp,
      maxHp: scaledHp,
      shield: 0,
      shieldTimer: 0,
      alive: true,
      armor,
      moveSpeed,
      range,
      attackDmg,
      attackCd,
      attackTimer: 0.3,
      facing: -Math.PI / 2,
      walkCycle: 0,
      lungeTimer: 0,
      holdTimer: 0,
      animTimer: 0,
      hitFlash: 0,
      bulwarkTimer: 0,
      invulnTimer: 0,
      webbedTimer: 0,
      bombTimer: 0,
      bombRadius: 3.1,
      acidTimer: 0,
      rezChannelTimer: 0,
      rezTargetHeroId: null,
      phoenixUsed: false,
      healBeamTargetId: null,
    };
  };

  return [
    mk('tank', 'GRIMGOR', 'TANK', '#f97316', 9.0, 14.2, 560, 0.25, 4.2, 2.0, 26, 0.9),
    mk('healer', 'SISTER ASTRA', 'HEALER', '#4ade80', 9.0, 19.6, 310, 0.08, 4.4, 8.8, 26, 0.85),
    mk('wizard', 'ZOLTAR', 'WIZARD', '#a855f7', 5.4, 18.2, 280, 0.05, 4.3, 9.2, 34, 1.02),
    mk('rogue', 'VEX-9', 'ROGUE', '#38bdf8', 12.6, 16.4, 320, 0.1, 5.6, 2.1, 36, 0.62),
  ];
}

function makeCooldownRecord(): Record<SkillId, number> {
  return {
    war_cry: 0,
    iron_bulwark: 0,
    nova_mend: 0,
    bio_reboot: 0,
    stasis_nova: 0,
    meteor_rift: 0,
    phase_mark: 0,
    grav_shove: 0,
  };
}

function makeMaxCooldownRecord(): Record<SkillId, number> {
  return {
    war_cry: SKILL_MAP.war_cry.baseCd,
    iron_bulwark: SKILL_MAP.iron_bulwark.baseCd,
    nova_mend: SKILL_MAP.nova_mend.baseCd,
    bio_reboot: SKILL_MAP.bio_reboot.baseCd,
    stasis_nova: SKILL_MAP.stasis_nova.baseCd,
    meteor_rift: SKILL_MAP.meteor_rift.baseCd,
    phase_mark: SKILL_MAP.phase_mark.baseCd,
    grav_shove: SKILL_MAP.grav_shove.baseCd,
  };
}

function loadBossIntoRun(run: RaidRunState, bossIndex: BossIndex): void {
  run.bossIndex = bossIndex;
  const built = buildBossEncounter(bossIndex, run.bossHpMult, () => run.nextId++);
  run.biome = built.meta.biome;
  run.hasLavaEdges = built.meta.hasLavaEdges;
  run.boss = built.boss;
  run.rings = built.rings;
  run.props = built.props;
  run.mobs = [];
  run.friendlies = [];
  run.telegraphs = [];
  run.projectiles = [];
  run.pendingComets = [];
  run.particles = [];
  run.decals = [];
  run.vfx = [];
  run.heroes = makeInitialHeroes(run.partyHpMult);
  run.skillCooldowns = makeCooldownRecord();
  run.skillMaxCooldowns = makeMaxCooldownRecord();
  run.elapsed = 0;
  run.warCryBuffTimer = 0;
  const loopPrefix = run.endlessLoop > 0 ? `[LOOP ${run.endlessLoop + 1}] ` : '';
  pushBanner(run, `${loopPrefix}${built.meta.name} — ${built.meta.briefing}`, '#facc15', 5.2);
}

export function createRaidRun(seed = 1981): RaidRunState {
  const placeholder = buildBossEncounter(0, 1, () => 1);
  const run: RaidRunState = {
    seed,
    rngState: seed | 0,
    nextId: 10,
    phase: 'title',
    practiceMode: false,
    bossIndex: 0,
    endlessLoop: 0,
    hasLavaEdges: placeholder.meta.hasLavaEdges,
    biome: placeholder.meta.biome,
    arenaW: ARENA_W,
    arenaH: ARENA_H,
    elapsed: 0,
    totalRunElapsed: 0,
    skillsCastCount: 0,
    warCryBuffTimer: 0,
    heroes: makeInitialHeroes(1),
    skillCooldowns: makeCooldownRecord(),
    skillMaxCooldowns: makeMaxCooldownRecord(),
    boss: placeholder.boss,
    mobs: [],
    friendlies: [],
    rings: placeholder.rings,
    props: placeholder.props,
    telegraphs: [],
    projectiles: [],
    pendingComets: [],
    particles: [],
    decals: [],
    vfx: [],
    audioEvents: [],
    relics: [],
    draftRelicChoices: [],
    draftForgeChoices: ['temper_weapons', 'plasteel_plating', 'cursed_overclock'],
    pickedRelicInDraft: false,
    pickedForgeInDraft: false,
    pickedForgeId: null,
    partyDmgMult: 1,
    partyHpMult: 1,
    partyCdMult: 1,
    bossHpMult: 1,
    bossDmgMult: 1,
    shakeIntensity: 0,
    bannerText: '',
    bannerColor: '#facc15',
    bannerTimer: 0,
    bossesDefeated: 0,
    mobsKilled: 0,
    interruptsLanded: 0,
    pillarsShattered: 0,
    coilsDetonated: 0,
    ringsCaptured: 0,
    deathsCount: 0,
  };
  loadBossIntoRun(run, 0);
  run.phase = 'title';
  return run;
}

export function startNewRun(run: RaidRunState): void {
  run.rngState = (run.seed + Math.floor(run.totalRunElapsed * 100) + 17) | 0;
  run.nextId = 10;
  run.practiceMode = false;
  run.endlessLoop = 0;
  run.relics = [];
  run.partyDmgMult = 1;
  run.partyHpMult = 1;
  run.partyCdMult = 1;
  run.bossHpMult = 1;
  run.bossDmgMult = 1;
  run.totalRunElapsed = 0;
  run.skillsCastCount = 0;
  run.warCryBuffTimer = 0;
  run.bossesDefeated = 0;
  run.mobsKilled = 0;
  run.interruptsLanded = 0;
  run.pillarsShattered = 0;
  run.coilsDetonated = 0;
  run.ringsCaptured = 0;
  run.deathsCount = 0;
  run.pickedRelicInDraft = false;
  run.pickedForgeInDraft = false;
  run.pickedForgeId = null;
  loadBossIntoRun(run, 0);
  run.phase = 'playing';
}

export function startPracticeBoss(run: RaidRunState, bossIndex: BossIndex): void {
  startNewRun(run);
  run.practiceMode = true;
  const starterRelics: readonly RelicId[] = [
    'drop_pod_overdrive',
    'spiked_war_horn',
    'chrono_siphon_lens',
    'twin_comet_rift',
  ];
  if (bossIndex >= 1) {
    run.relics = starterRelics.slice(0, bossIndex);
    run.partyDmgMult = 1 + bossIndex * 0.16;
    run.partyHpMult = 1 + bossIndex * 0.14;
  }
  loadBossIntoRun(run, bossIndex);
  run.phase = 'playing';
}

export function continueEndlessLoop(run: RaidRunState): boolean {
  if (run.phase !== 'victory' || run.practiceMode) return false;
  run.endlessLoop += 1;
  run.bossHpMult *= 1.35;
  run.bossDmgMult *= 1.15;
  openDraftScreen(run);
  return true;
}

// =============================================================================
// Between-Boss Roguelike Draft (12 Transformative Relics + Field Forge)
// =============================================================================

function openDraftScreen(run: RaidRunState): void {
  run.phase = 'draft';
  run.pickedRelicInDraft = false;
  run.pickedForgeInDraft = false;
  run.pickedForgeId = null;

  const available = RAID_RELICS.map((r) => r.id).filter((id) => !run.relics.includes(id));
  const pool = [...available];
  const picks: RelicId[] = [];
  for (let i = 0; i < 3 && pool.length > 0; i++) {
    const idx = Math.floor(nextRand(run) * pool.length);
    const chosen = pool.splice(idx, 1)[0];
    if (chosen) picks.push(chosen);
  }
  run.draftRelicChoices = picks;
  run.draftForgeChoices = FORGE_UPGRADES.map((f) => f.id);
}

export function selectDraftRelic(run: RaidRunState, relicId: RelicId): boolean {
  if (run.phase !== 'draft' || run.pickedRelicInDraft) return false;
  if (!run.draftRelicChoices.includes(relicId)) return false;
  run.relics.push(relicId);
  run.pickedRelicInDraft = true;
  emitAudio(run, 'relic_pick');
  return true;
}

export function selectDraftForge(run: RaidRunState, forgeId: ForgeUpgradeId): boolean {
  if (run.phase !== 'draft' || run.pickedForgeInDraft) return false;
  if (forgeId === 'temper_weapons') {
    run.partyDmgMult *= 1.18;
  } else if (forgeId === 'plasteel_plating') {
    run.partyHpMult *= 1.22;
  } else {
    run.partyCdMult *= 0.8;
    run.bossHpMult *= 1.15;
  }
  run.pickedForgeInDraft = true;
  run.pickedForgeId = forgeId;
  emitAudio(run, 'relic_pick');
  return true;
}

export function proceedToNextBoss(run: RaidRunState): boolean {
  if (run.phase !== 'draft') return false;
  if (!run.pickedRelicInDraft && run.draftRelicChoices[0]) {
    selectDraftRelic(run, run.draftRelicChoices[0]);
  }
  if (!run.pickedForgeInDraft && run.draftForgeChoices[0]) {
    selectDraftForge(run, run.draftForgeChoices[0]);
  }
  const nextIndex: BossIndex =
    run.bossIndex + 1 < TOTAL_BOSSES ? ((run.bossIndex + 1) as BossIndex) : 0;
  loadBossIntoRun(run, nextIndex);
  run.phase = 'playing';
  return true;
}

// =============================================================================
// Pure Real-Time Positioning & Focus Orders (Battleheart + Empty-Ground Move All!)
// =============================================================================

function clampArenaPos(pos: Vec2): Vec2 {
  return {
    x: clamp(pos.x, 1.3, ARENA_W - 1.3),
    y: clamp(pos.y, 1.4, ARENA_H - 1.3),
  };
}

export function commandMoveHero(run: RaidRunState, heroId: HeroId, target: Vec2): void {
  if (run.phase !== 'playing') return;
  const h = getHero(run, heroId);
  if (!h.alive) return;
  h.moveTarget = clampArenaPos(target);
  h.focusEnemyId = null;
  h.holdTimer = 2.5;
  if (h.rezChannelTimer > 0) {
    h.rezChannelTimer = 0;
    h.rezTargetHeroId = null;
  }
}

export function commandFocusEnemy(run: RaidRunState, heroId: HeroId, enemyId: number): void {
  if (run.phase !== 'playing') return;
  const h = getHero(run, heroId);
  if (!h.alive) return;
  h.focusEnemyId = enemyId;
  h.moveTarget = null;
  h.holdTimer = 0;
}

export function commandHealerTarget(run: RaidRunState, allyId: HeroId): void {
  if (run.phase !== 'playing') return;
  const healer = getHero(run, 'healer');
  if (!healer.alive) return;
  healer.focusAllyId = allyId;
}

// =============================================================================
// Damage, Healing, Coils & Knockback Helpers
// =============================================================================

function getOverclockCdRate(run: RaidRunState): number {
  let rate = 1;
  // Overclock Beacon Control Ring
  if (run.rings.some((r) => r.kind === 'overclock' && r.owner === 'player')) {
    rate *= 1.3;
  }
  // Banner of da Swarm relic (+6% per alive friendly up to +36%)
  if (hasRelic(run, 'banner_of_da_swarm')) {
    rate *= 1 + Math.min(0.36, run.friendlies.length * 0.06);
  }
  // Phase Capacitor relic (+35% while any hero stands in ANY Control Ring)
  if (hasRelic(run, 'phase_capacitor')) {
    const heroInRing = run.heroes.some(
      (h) => h.alive && run.rings.some((r) => dist(h.pos, r.pos) <= r.radius + 0.4),
    );
    if (heroInRing) rate *= 1.35;
  }
  return rate;
}

function getEffectivePartyDmgMult(run: RaidRunState): number {
  let mult = run.partyDmgMult;
  if (run.rings.some((r) => r.kind === 'aegis_well' && r.owner === 'player')) {
    mult *= 1.22;
  }
  return mult;
}

function getPartyHasteMult(run: RaidRunState): number {
  let haste = 1;
  if (hasRelic(run, 'banner_of_da_swarm')) {
    haste *= 1 + Math.min(0.36, run.friendlies.length * 0.06);
  }
  if (run.rings.some((r) => r.kind === 'overclock' && r.owner === 'player')) {
    haste *= 1.15;
  }
  if (hasRelic(run, 'chrono_haste_field')) {
    const inPowerRing = run.rings.some(
      (r) =>
        (r.mode === 'hold_power' || r.mode === 'charge_trigger') &&
        run.heroes.some((h) => h.alive && dist(h.pos, r.pos) <= r.radius),
    );
    if (inPowerRing) haste *= 1.25;
  }
  return haste;
}

function getHeroMoveMult(run: RaidRunState, h: HeroState): number {
  let mult = 1;
  if (h.id === 'tank' && run.warCryBuffTimer > 0 && hasRelic(run, 'juggernaut_charge')) {
    mult *= 1.35;
  }
  if (hasRelic(run, 'chrono_haste_field')) {
    const inPowerRing = run.rings.some(
      (r) =>
        (r.mode === 'hold_power' || r.mode === 'charge_trigger') &&
        run.heroes.some((ally) => ally.alive && dist(ally.pos, r.pos) <= r.radius),
    );
    if (inPowerRing) mult *= 1.25;
  }
  return mult;
}

export function isBlockedByPillar(
  origin: Vec2,
  target: Vec2,
  props: readonly ArenaProp[],
): boolean {
  const vx = target.x - origin.x;
  const vy = target.y - origin.y;
  const segLenSq = vx * vx + vy * vy;
  if (segLenSq < 0.01) return false;
  for (const p of props) {
    if (!p.intact || p.kind !== 'pillar') continue;
    const t = clamp(((p.pos.x - origin.x) * vx + (p.pos.y - origin.y) * vy) / segLenSq, 0, 1);
    if (t <= 0.05 || t >= 0.98) continue;
    const cx = origin.x + vx * t;
    const cy = origin.y + vy * t;
    if (Math.hypot(p.pos.x - cx, p.pos.y - cy) <= p.radius + 0.35) {
      return true;
    }
  }
  return false;
}

function healHero(
  run: RaidRunState,
  target: HeroState,
  amount: number,
  canArc = true,
  scaleByPartyMult = true,
): void {
  if (!target.alive) return;
  const scaled = scaleByPartyMult ? Math.round(amount * run.partyDmgMult) : Math.round(amount);
  const missing = Math.max(0, target.maxHp - target.hp);
  const actual = Math.min(missing, scaled);
  const overheal = scaled - actual;
  target.hp += actual;
  if (actual >= 22) {
    pushFloatText(run, target.pos, `+${actual}`, '#4ade80');
  }

  // Overheal Arc-Coil relic: excess healing zaps nearest enemy!
  if (canArc && overheal >= 14 && hasRelic(run, 'overheal_arc_coil')) {
    const victim = findNearestEnemy(run, target.pos, 9.0);
    if (victim) {
      pushVfx(run, {
        kind: 'lightning',
        pos: { ...target.pos },
        targetPos: { ...victim.pos },
        color: '#4ade80',
        duration: 0.25,
      });
      if (victim.isBoss) damageBoss(run, 65, 'healer');
      else if (victim.mob) damageMob(run, victim.mob, 65, 'healer');
    }
  }
}

function applyShield(hero: HeroState, amount: number, duration: number): void {
  if (!hero.alive) return;
  hero.shield = Math.min(hero.maxHp * 0.65, hero.shield + amount);
  hero.shieldTimer = Math.max(hero.shieldTimer, duration);
}

function damageHero(
  run: RaidRunState,
  hero: HeroState,
  rawDamage: number,
  sourceIsBoss: boolean,
  sourceMob?: TrashMob,
): void {
  if (run.phase !== 'playing' || !hero.alive || hero.invulnTimer > 0) return;

  let dr = hero.bulwarkTimer > 0 ? Math.min(0.88, hero.armor + 0.62) : hero.armor;
  // Sanctuary Beam relic: Sister Astra's active heal beam target takes 18% less damage!
  if (hasRelic(run, 'sanctuary_beam')) {
    const healer = getHero(run, 'healer');
    if (healer.alive && healer.healBeamTargetId === hero.id) {
      dr = Math.min(0.9, dr + 0.18);
    }
  }
  const scaledRaw = sourceIsBoss ? rawDamage * run.bossDmgMult : rawDamage;
  let dmg = Math.max(4, Math.round(scaledRaw * (1 - dr)));
  const blocked = Math.max(0, Math.round(scaledRaw) - dmg);

  // Ironclad Thorns relic: reflect 150% of blocked damage back during Bulwark!
  if (hero.bulwarkTimer > 0 && blocked > 0 && hasRelic(run, 'ironclad_thorns')) {
    const reflect = Math.round(blocked * 1.5);
    if (sourceIsBoss) {
      damageBoss(run, reflect, hero.id);
      pushFloatText(run, run.boss.pos, `THORNS -${reflect}!`, '#f97316');
    } else if (sourceMob && sourceMob.hp > 0) {
      damageMob(run, sourceMob, reflect, hero.id);
      pushFloatText(run, sourceMob.pos, `THORNS -${reflect}!`, '#f97316');
    }
  }

  if (hero.shield > 0) {
    const absorbed = Math.min(hero.shield, dmg);
    hero.shield -= absorbed;
    dmg -= absorbed;
  }

  if (dmg > 0) {
    hero.hp = Math.max(0, hero.hp - dmg);
    hero.hitFlash = 0.22;
    if (dmg >= 25) pushFloatText(run, hero.pos, `-${dmg}`, '#ef4444');
  }

  if (hero.hp <= 0) {
    // Phoenix Defib Core relic: auto-revive once per boss in a stunning shockwave + clear debuffs!
    if (hasRelic(run, 'phoenix_defib_core') && !hero.phoenixUsed) {
      hero.phoenixUsed = true;
      hero.hp = Math.round(hero.maxHp * 0.5);
      hero.invulnTimer = 2.0;
      hero.webbedTimer = 0;
      hero.bombTimer = 0;
      hero.acidTimer = 0;
      pushVfx(run, {
        kind: 'ring_burst',
        pos: { ...hero.pos },
        radius: 4.0,
        color: '#facc15',
        duration: 0.45,
      });
      for (const m of run.mobs) {
        if (m.hp > 0 && dist(hero.pos, m.pos) <= 4.0) {
          m.stunTimer = Math.max(m.stunTimer, 1.5);
          damageMob(run, m, 75, hero.id);
        }
      }
      pushFloatText(run, hero.pos, 'PHOENIX DEFIB!!', '#facc15');
      emitAudio(run, 'rez');
      return;
    }

    hero.alive = false;
    hero.moveTarget = null;
    hero.bombTimer = 0;
    hero.webbedTimer = 0;
    hero.rezChannelTimer = 0;
    hero.healBeamTargetId = null;
    run.deathsCount += 1;
    emitAudio(run, 'hero_down');
    pushShake(run, 10);
    pushFloatText(run, hero.pos, `${hero.name} DOWN!!`, '#ef4444');

    if (run.heroes.every((h) => !h.alive)) {
      run.phase = 'defeat';
      pushBanner(run, 'PARTY WIPED!! REGROUP AND STRIKE AGAIN!', '#ef4444', 6);
    }
  }
}

function damageBoss(run: RaidRunState, rawDamage: number, sourceHeroId?: HeroId): void {
  const b = run.boss;
  if (run.phase !== 'playing' || b.hp <= 0) return;

  let mult = 1;
  if (b.exposedTimer > 0) mult *= 1.5;
  if (b.armorShredTimer > 0) mult *= 1.25;
  if (b.staggerTimer > 0) {
    mult *= b.staggerDmgMult;
    if (hasRelic(run, 'titan_slayer_core')) mult *= 1.35;
  }

  const dmg = Math.max(1, Math.round(rawDamage * mult));
  b.hp = Math.max(0, b.hp - dmg);
  b.hitFlash = 0.14;

  if (sourceHeroId) {
    const threatMult = sourceHeroId === 'tank' ? 3.6 : 1.0;
    b.threat[sourceHeroId] = (b.threat[sourceHeroId] ?? 0) + dmg * threatMult;
    // Vampiric Expose relic (dmg is already scaled by partyDmgMult -> don't double-scale!)
    if (b.exposedTimer > 0 && hasRelic(run, 'vampiric_expose')) {
      const attacker = getHero(run, sourceHeroId);
      healHero(run, attacker, Math.round(dmg * 0.18), false, false);
    }
  }

  if (dmg >= 65) {
    pushFloatText(
      run,
      { x: b.pos.x + (nextRand(run) - 0.5) * 1.4, y: b.pos.y - 1.0 },
      `-${dmg}${mult > 1.3 ? '!' : ''}`,
      mult > 1.3 ? '#facc15' : '#f8fafc',
    );
  }

  if (b.hp <= 0) {
    handleBossDefeated(run);
  }
}

function damageMob(
  run: RaidRunState,
  mob: TrashMob,
  rawDamage: number,
  sourceHeroId?: HeroId,
): void {
  if (mob.hp <= 0) return;
  const mult = mob.exposedTimer > 0 ? 1.5 : 1.0;
  const dmg = Math.max(1, Math.round(rawDamage * mult));
  mob.hp = Math.max(0, mob.hp - dmg);
  mob.hitFlash = 0.16;

  if (sourceHeroId && mob.exposedTimer > 0 && hasRelic(run, 'vampiric_expose')) {
    healHero(run, getHero(run, sourceHeroId), Math.round(dmg * 0.18), false, false);
  }

  if (mob.hp <= 0) {
    run.mobsKilled += 1;
    pushVfx(run, {
      kind: 'explosion',
      pos: { ...mob.pos },
      radius: 1.5,
      color: '#f97316',
      duration: 0.35,
    });
    // Volatile Bomber blows up when killed — damages nearby foes if shoved or close to Boss!
    if (mob.archetype === 'volatile_bomber') {
      detonateVolatileBomber(run, mob, mob.shovedByRogueTimer > 0);
    }
  }
}

function detonateVolatileBomber(
  run: RaidRunState,
  mob: TrashMob,
  friendlyFireBoost: boolean,
): void {
  const rad = 3.6;
  pushVfx(run, {
    kind: 'explosion',
    pos: { ...mob.pos },
    radius: rad,
    color: '#f472b6',
    duration: 0.45,
  });
  emitAudio(run, 'coil_boom');
  pushShake(run, 9);

  if (dist(mob.pos, run.boss.pos) <= rad + run.boss.radius) {
    const boomDmg = friendlyFireBoost ? 240 : 120;
    damageBoss(run, boomDmg, 'rogue');
    pushFloatText(run, run.boss.pos, `BOMBER BLAST -${boomDmg}!!`, '#f472b6');
  }
  for (const other of run.mobs) {
    if (other.id === mob.id || other.hp <= 0) continue;
    if (dist(mob.pos, other.pos) <= rad) {
      damageMob(run, other, 140, 'rogue');
    }
  }
  if (!friendlyFireBoost) {
    for (const h of run.heroes) {
      if (h.alive && dist(mob.pos, h.pos) <= rad * 0.85) {
        damageHero(run, h, 85, false);
      }
    }
  }
}

export function detonatePlasmaCoil(run: RaidRunState, prop: ArenaProp): void {
  if (!prop.intact || prop.kind !== 'plasma_coil') return;
  prop.intact = false;
  const hasChainCap = hasRelic(run, 'chain_coil_capacitor');
  prop.respawnTimer = hasChainCap ? 9.0 : 18.0;
  run.coilsDetonated += 1;
  emitAudio(run, 'coil_boom');
  pushShake(run, 12);
  pushVfx(run, {
    kind: 'explosion',
    pos: { ...prop.pos },
    radius: 4.3,
    color: '#38bdf8',
    duration: 0.5,
  });
  pushDecal(run, 'scorch', prop.pos.x, prop.pos.y, 2.3);
  spawnParticles(run, prop.pos, 22, '#38bdf8', '#fef08a', 4, 14, 2, 5, 0.25, 0.65, true);
  pushFloatText(run, prop.pos, 'COIL DETONATED!!', '#38bdf8');

  const hitBossDirect =
    dist(prop.pos, run.boss.pos) <= 4.3 + run.boss.radius ||
    Boolean(run.boss.twin && dist(prop.pos, run.boss.twin.pos) <= 4.3 + run.boss.twin.radius);
  if (hitBossDirect) {
    run.boss.armorShredTimer = Math.max(run.boss.armorShredTimer, 6.0);
    damageBoss(run, 240, 'wizard');
    pushFloatText(run, run.boss.pos, 'ARMOR SHRED -240!', '#38bdf8');
  }
  if (hasChainCap && run.boss.hp > 0) {
    pushVfx(run, {
      kind: 'lightning',
      pos: { ...prop.pos },
      targetPos: { ...run.boss.pos },
      color: '#38bdf8',
      duration: 0.32,
    });
    damageBoss(run, 140, 'wizard');
    pushFloatText(run, run.boss.pos, 'CHAIN COIL -140!', '#38bdf8');
  }
  for (const m of run.mobs) {
    if (m.hp > 0 && dist(prop.pos, m.pos) <= 4.4) {
      damageMob(run, m, 220, 'wizard');
    }
  }
}

function handleBossDefeated(run: RaidRunState): void {
  run.bossesDefeated += 1;
  emitAudio(run, 'boss_down');
  pushShake(run, 16);
  pushVfx(run, {
    kind: 'explosion',
    pos: { ...run.boss.pos },
    radius: 5.5,
    color: '#facc15',
    duration: 0.8,
  });

  if (run.practiceMode) {
    run.phase = 'victory';
    pushBanner(run, `${run.boss.name} DEFEATED!!`, '#4ade80', 8);
  } else if (run.bossIndex < TOTAL_BOSSES - 1) {
    openDraftScreen(run);
  } else if (run.endlessLoop === 0) {
    run.phase = 'victory';
    pushBanner(run, '5-BOSS GAUNTLET CONQUERED!! ENTER ENDLESS LOOP 2?!', '#4ade80', 8);
  } else {
    // Endless loop victory -> immediately draft & cycle to next escalated loop!
    run.endlessLoop += 1;
    run.bossHpMult *= 1.35;
    run.bossDmgMult *= 1.15;
    openDraftScreen(run);
  }
}

function findNearestEnemy(
  run: RaidRunState,
  from: Vec2,
  maxRange: number,
): { pos: Vec2; isBoss: boolean; mob: TrashMob | null } | null {
  let bestDist = maxRange;
  let result: { pos: Vec2; isBoss: boolean; mob: TrashMob | null } | null = null;
  for (const m of run.mobs) {
    if (m.hp <= 0) continue;
    const d = dist(from, m.pos);
    if (d < bestDist) {
      bestDist = d;
      result = { pos: m.pos, isBoss: false, mob: m };
    }
  }
  const bd = dist(from, run.boss.pos) - run.boss.radius * 0.5;
  if (run.boss.hp > 0 && bd < bestDist) {
    bestDist = bd;
    result = { pos: run.boss.pos, isBoss: true, mob: null };
  }
  if (run.boss.hp > 0 && run.boss.twin) {
    const td = dist(from, run.boss.twin.pos) - run.boss.twin.radius * 0.5;
    if (td < bestDist) {
      result = { pos: run.boss.twin.pos, isBoss: true, mob: null };
    }
  }
  return result;
}

// =============================================================================
// Single Unified 8-Button Master Action Bar (6 Instant + 2 Tap->Target!)
// =============================================================================

export function getSmartSkillTarget(run: RaidRunState, skillId: SkillId): Vec2 {
  if (skillId === 'meteor_rift') {
    // Prefer an intact Plasma Coil near Boss or mobs, else densest mob cluster, else Boss!
    for (const p of run.props) {
      if (p.kind !== 'plasma_coil' || !p.intact) continue;
      const nearBoss = dist(p.pos, run.boss.pos) <= 4.5 + run.boss.radius;
      const nearMobs = run.mobs.some((m) => m.hp > 0 && dist(p.pos, m.pos) <= 4.0);
      if (nearBoss || nearMobs) return { ...p.pos };
    }
    if (run.mobs.length >= 2) {
      const m = run.mobs[0];
      if (m) return { ...m.pos };
    }
    return { ...run.boss.pos };
  }

  if (skillId === 'grav_shove') {
    // Double-tap Grav-Shove automatically aims at the mob closest to Sister Astra (emergency peel!)
    const healer = getHero(run, 'healer');
    let closest: TrashMob | null = null;
    let bestD = Infinity;
    for (const m of run.mobs) {
      if (m.hp <= 0) continue;
      const d = dist(healer.pos, m.pos);
      if (d < bestD) {
        bestD = d;
        closest = m;
      }
    }
    if (closest) return { ...closest.pos };
    return { ...run.boss.pos };
  }

  return { ...run.boss.pos };
}

function pushOutOfPillars(
  pos: Vec2,
  radius: number,
  props: readonly ArenaProp[],
  dt = 0,
  moveTarget: Vec2 | null = null,
  moveSpeed = 0,
): void {
  for (const p of props) {
    if (!p.intact || p.kind !== 'pillar') continue;
    const minD = radius + p.radius;
    const d = dist(pos, p.pos);
    if (d < minD && d > 0.001) {
      const nx = (pos.x - p.pos.x) / d;
      const ny = (pos.y - p.pos.y) / d;
      const push = minD - d;
      pos.x += nx * push;
      pos.y += ny * push;
      if (moveTarget && dt > 0 && moveSpeed > 0) {
        const tx1 = -ny;
        const ty1 = nx;
        const toGoalX = moveTarget.x - pos.x;
        const toGoalY = moveTarget.y - pos.y;
        const sign = tx1 * toGoalX + ty1 * toGoalY >= 0 ? 1 : -1;
        pos.x += tx1 * sign * moveSpeed * 0.85 * dt;
        pos.y += ty1 * sign * moveSpeed * 0.85 * dt;
      }
    }
  }
}

export function castMasterSkill(run: RaidRunState, skillId: SkillId, targetPos?: Vec2): boolean {
  if (run.phase !== 'playing') return false;
  if (run.skillCooldowns[skillId] > 0) return false;

  const spec = SKILL_MAP[skillId];
  const hero = getHero(run, spec.heroId);
  if (!hero.alive) return false;
  if (hero.webbedTimer > 0 && skillId !== 'bio_reboot') return false;

  const setCd = (sec: number): void => {
    const scaled = sec * run.partyCdMult;
    run.skillCooldowns[skillId] = scaled;
    run.skillMaxCooldowns[skillId] = scaled;
    run.skillsCastCount += 1;
    // Quantum Reset relic: every 3rd skill cast cuts ALL other active CDs by 2.0s!
    if (hasRelic(run, 'quantum_reset') && run.skillsCastCount % 3 === 0) {
      for (const s of MASTER_SKILLS) {
        if (s.id !== skillId && run.skillCooldowns[s.id] > 0) {
          run.skillCooldowns[s.id] = Math.max(0, run.skillCooldowns[s.id] - 2.0);
        }
      }
      pushFloatText(run, hero.pos, 'QUANTUM RESET (-2s)!!', '#38bdf8');
    }
  };
  const dmgMult = getEffectivePartyDmgMult(run);

  hero.animTimer = 0.45;

  // [Q] TANK: WAR CRY (AoE Taunt)
  if (skillId === 'war_cry') {
    setCd(spec.baseCd);
    emitAudio(run, 'taunt');
    pushShake(run, 7);
    pushVfx(run, {
      kind: 'ring_burst',
      pos: { ...hero.pos },
      radius: spec.radius,
      color: '#f97316',
      duration: 0.4,
    });
    pushFloatText(run, hero.pos, 'WAR CRY!! TAUNTED!', '#f97316');

    if (dist(hero.pos, run.boss.pos) <= spec.radius + run.boss.radius) {
      run.boss.tauntedTimer = 4.5;
      run.boss.tauntHeroId = 'tank';
      run.boss.threat.tank = Math.max(
        run.boss.threat.tank + 250,
        Math.max(run.boss.threat.healer, run.boss.threat.wizard, run.boss.threat.rogue) + 180,
      );
      damageBoss(run, Math.round(38 * run.partyDmgMult), 'tank');
    }
    for (const m of run.mobs) {
      if (m.hp > 0 && dist(hero.pos, m.pos) <= spec.radius) {
        m.tauntedTimer = 4.5;
        damageMob(run, m, Math.round(35 * run.partyDmgMult), 'tank');
      }
    }
    if (hasRelic(run, 'spiked_war_horn')) {
      for (const ally of run.heroes) {
        applyShield(ally, Math.round(ally.maxHp * 0.22), 4.0);
      }
    }
    if (hasRelic(run, 'juggernaut_charge')) {
      run.warCryBuffTimer = 5.0;
    }
    return true;
  }

  // [W] TANK: IRON BULWARK (+75% Armor DR + Knockback Immune)
  if (skillId === 'iron_bulwark') {
    setCd(spec.baseCd);
    hero.bulwarkTimer = 4.2;
    applyShield(hero, Math.round(hero.maxHp * 0.16), 4.2);
    emitAudio(run, 'bulwark');
    pushVfx(run, {
      kind: 'ring_burst',
      pos: { ...hero.pos },
      radius: 2.2,
      color: '#facc15',
      duration: 0.45,
    });
    if (hasRelic(run, 'molten_bulwark')) {
      const novaDmg = Math.round(130 * dmgMult);
      pushVfx(run, {
        kind: 'explosion',
        pos: { ...hero.pos },
        radius: 4.2,
        color: '#f97316',
        duration: 0.45,
      });
      if (dist(hero.pos, run.boss.pos) <= 4.2 + run.boss.radius) {
        damageBoss(run, novaDmg, 'tank');
      }
      for (const m of run.mobs) {
        if (m.hp > 0 && dist(hero.pos, m.pos) <= 4.2 + m.radius) {
          damageMob(run, m, novaDmg, 'tank');
        }
      }
      run.telegraphs.push({
        id: run.nextId++,
        team: 'player',
        kind: 'burn_zone',
        pos: { ...hero.pos },
        radius: 3.6,
        damage: Math.round(28 * dmgMult),
        color: '#f97316',
        age: 0,
        duration: 3.0,
        tickTimer: 0.4,
      });
    }
    pushFloatText(run, hero.pos, 'IRON BULWARK (+75% DR)!', '#facc15');
    return true;
  }

  // [E] HEALER: NOVA MEND (Party AoE Heal + Shield)
  if (skillId === 'nova_mend') {
    setCd(spec.baseCd);
    emitAudio(run, 'aoe_heal');
    pushVfx(run, {
      kind: 'ring_burst',
      pos: { ...hero.pos },
      radius: 12.0,
      color: '#4ade80',
      duration: 0.55,
    });
    for (const ally of run.heroes) {
      if (!ally.alive) continue;
      healHero(run, ally, 145, true);
      applyShield(ally, 65, 3.2);
    }
    for (const f of run.friendlies) {
      f.hp = Math.min(f.maxHp, f.hp + 70);
    }
    pushFloatText(run, hero.pos, 'NOVA MEND!!', '#4ade80');
    return true;
  }

  // [R] HEALER: BIO-REBOOT (Rez fallen ally 36s CD) OR PURGE SURGE (10s CD if all alive or self-webbed!)
  if (skillId === 'bio_reboot') {
    const fallen = hero.webbedTimer > 0 ? undefined : run.heroes.find((h) => !h.alive);
    if (fallen) {
      setCd(36);
      hero.rezChannelTimer = 1.8;
      hero.rezTargetHeroId = fallen.id;
      hero.moveTarget = null;
      hero.healBeamTargetId = null;
      emitAudio(run, 'rez');
      pushFloatText(run, hero.pos, `REBOOTING ${fallen.name}...`, '#4ade80');
      return true;
    }
    // All alive -> PURGE SURGE! Strips Webs, Living Bombs & Acid off everyone!
    setCd(10);
    emitAudio(run, 'purge');
    let purged = 0;
    for (const ally of run.heroes) {
      if (ally.webbedTimer > 0 || ally.bombTimer > 0 || ally.acidTimer > 0) purged += 1;
      ally.webbedTimer = 0;
      ally.bombTimer = 0;
      ally.acidTimer = 0;
      applyShield(ally, 45, 2.5);
      if (hasRelic(run, 'purifying_nova')) {
        healHero(run, ally, 95, true);
      }
    }
    pushVfx(run, {
      kind: 'ring_burst',
      pos: { ...hero.pos },
      radius: 11.0,
      color: '#34d399',
      duration: 0.4,
    });
    pushFloatText(run, hero.pos, purged > 0 ? 'DEBUFFS PURGED!!' : 'PURGE SHIELD!', '#34d399');
    return true;
  }

  // [A] WIZARD: STASIS NOVA (Freeze Adds + INTERRUPT Boss Cast Bar!)
  if (skillId === 'stasis_nova') {
    setCd(spec.baseCd);
    const center = run.boss.hp > 0 ? run.boss.pos : hero.pos;
    emitAudio(run, 'stasis');
    pushVfx(run, {
      kind: 'ring_burst',
      pos: { ...center },
      radius: spec.radius,
      color: '#a855f7',
      duration: 0.5,
    });

    // Freeze nearby trash mobs around BOTH the Boss AND the Wizard!
    const hasSingularity = hasRelic(run, 'singularity_nova');
    for (const m of run.mobs) {
      if (m.hp <= 0) continue;
      if (dist(m.pos, center) <= spec.radius + 1.0 || dist(m.pos, hero.pos) <= 4.5) {
        m.frozenTimer = 3.5;
        if (hasSingularity) {
          // Vacuum adds tightly into a juicy Meteor cluster + EXPOSED!
          m.pos.x += (center.x - m.pos.x) * 0.6;
          m.pos.y += (center.y - m.pos.y) * 0.6;
          m.pos = clampArenaPos(m.pos);
          m.exposedTimer = Math.max(m.exposedTimer, 4.0);
        }
        damageMob(run, m, Math.round(45 * dmgMult), 'wizard');
      }
    }

    // INTERRUPT Boss cast bar if interruptible!
    if (run.boss.cast && run.boss.cast.interruptible) {
      const castName = run.boss.cast.name;
      run.boss.cast = null;
      run.boss.staggerTimer = 4.0;
      run.boss.staggerDmgMult = 1.35;
      run.boss.abilityCd = Math.max(run.boss.abilityCd, 3.0);
      run.interruptsLanded += 1;
      emitAudio(run, 'interrupt');
      pushShake(run, 11);
      pushFloatText(run, run.boss.pos, `INTERRUPTED ${castName}!! (+35% DMG)`, '#38bdf8');
      if (hasRelic(run, 'chrono_siphon_lens')) {
        for (const s of MASTER_SKILLS) {
          run.skillCooldowns[s.id] *= 0.5;
        }
        pushFloatText(run, hero.pos, 'CHRONO SIPHON (-50% CDS)!!', '#38bdf8');
      }
    } else {
      pushFloatText(run, center, 'STASIS FREEZE!!', '#a855f7');
    }
    return true;
  }

  // [S] WIZARD: METEOR RIFT (Tap->Target AoE Nuke + Auto-Detonate Plasma Coils!)
  if (skillId === 'meteor_rift') {
    setCd(spec.baseCd);
    const impact = clampArenaPos(targetPos ?? getSmartSkillTarget(run, 'meteor_rift'));
    triggerMeteorImpact(run, impact, spec.radius, Math.round(150 * run.partyDmgMult));
    if (hasRelic(run, 'twin_comet_rift')) {
      run.pendingComets.push({
        pos: { ...impact },
        radius: spec.radius * 0.85,
        damage: Math.round(92 * run.partyDmgMult),
        delay: 0.6,
      });
      run.telegraphs.push({
        id: run.nextId++,
        team: 'player',
        kind: 'burn_zone',
        pos: { ...impact },
        radius: spec.radius * 0.9,
        damage: Math.round(30 * run.partyDmgMult),
        color: '#f97316',
        age: 0,
        duration: 4.0,
        tickTimer: 0.4,
      });
    }
    return true;
  }

  // [D] ROGUE: PHASE MARK (Blink behind focused target or Boss + EXPOSED +50% dmg taken!)
  if (skillId === 'phase_mark') {
    const focusMob = hero.focusEnemyId
      ? run.mobs.find((m) => m.id === hero.focusEnemyId && m.hp > 0)
      : null;
    if (!focusMob && run.boss.hp <= 0) return false;
    setCd(spec.baseCd);
    const targetPos = focusMob ? focusMob.pos : run.boss.pos;
    const targetRad = focusMob ? focusMob.radius : run.boss.radius;
    const targetFacing = focusMob ? focusMob.facing : run.boss.facing;
    const behindAngle = targetFacing + Math.PI;
    const blinkPos = clampArenaPos({
      x: targetPos.x + Math.cos(behindAngle) * (targetRad + 1.15),
      y: targetPos.y + Math.sin(behindAngle) * (targetRad + 1.15),
    });
    pushOutOfPillars(blinkPos, hero.radius, run.props);
    hero.pos = clampArenaPos(blinkPos);
    hero.moveTarget = null;
    hero.invulnTimer = 0.85;
    hero.facing = Math.atan2(targetPos.y - hero.pos.y, targetPos.x - hero.pos.x);

    emitAudio(run, 'phase_blink');
    pushVfx(run, {
      kind: 'slash',
      pos: { ...targetPos },
      radius: 2.8,
      angle: hero.facing,
      color: '#38bdf8',
      duration: 0.35,
    });
    const hasShadowClone = hasRelic(run, 'shadow_clone_mark');
    const markDmg = Math.round((hasShadowClone ? 170 : 85) * dmgMult);
    if (focusMob) {
      focusMob.exposedTimer = Math.max(focusMob.exposedTimer, 6.5);
      damageMob(run, focusMob, markDmg, 'rogue');
      pushFloatText(run, focusMob.pos, 'EXPOSED (+50% DMG)!!', '#38bdf8');
    } else {
      run.boss.exposedTimer = Math.max(run.boss.exposedTimer, 6.5);
      damageBoss(run, markDmg, 'rogue');
      pushFloatText(run, run.boss.pos, 'EXPOSED (+50% DMG)!!', '#38bdf8');
    }
    if (hasShadowClone) {
      for (const m of run.mobs) {
        if (m.hp > 0 && m.id !== focusMob?.id && dist(targetPos, m.pos) <= 3.4) {
          damageMob(run, m, Math.round(95 * dmgMult), 'rogue');
        }
      }
    }
    return true;
  }

  // [F] ROGUE: GRAV-SHOVE (Tap->Target Directional Knockback Cone + Pinball Coils/Pillars!)
  if (skillId === 'grav_shove') {
    setCd(spec.baseCd);
    const aim = targetPos ?? getSmartSkillTarget(run, 'grav_shove');
    const dirAng = Math.atan2(aim.y - hero.pos.y, aim.x - hero.pos.x);
    hero.facing = dirAng;
    emitAudio(run, 'grav_shove');
    pushShake(run, 8);
    pushVfx(run, {
      kind: 'cone_blast',
      pos: { ...hero.pos },
      radius: spec.radius,
      angle: dirAng,
      color: '#38bdf8',
      duration: 0.35,
    });

    let shovedCount = 0;
    for (const m of run.mobs) {
      if (m.hp <= 0) continue;
      const d = dist(hero.pos, m.pos);
      if (d > spec.radius + m.radius) continue;
      const toMob = Math.atan2(m.pos.y - hero.pos.y, m.pos.x - hero.pos.x);
      if (d < 1.8 || Math.abs(angleDiff(toMob, dirAng)) <= 0.72) {
        const pushAng = d < 0.2 ? dirAng : toMob;
        m.vel.x = Math.cos(pushAng) * 16.5;
        m.vel.y = Math.sin(pushAng) * 16.5;
        m.shovedByRogueTimer = 0.72;
        shovedCount += 1;
        damageMob(run, m, Math.round(58 * run.partyDmgMult), 'rogue');
      }
    }
    // Also detonate a Plasma Coil directly inside the cone!
    for (const p of run.props) {
      if (p.kind !== 'plasma_coil' || !p.intact) continue;
      const d = dist(hero.pos, p.pos);
      const toP = Math.atan2(p.pos.y - hero.pos.y, p.pos.x - hero.pos.x);
      if (d <= spec.radius && Math.abs(angleDiff(toP, dirAng)) <= 0.65) {
        detonatePlasmaCoil(run, p);
      }
    }
    pushFloatText(
      run,
      hero.pos,
      shovedCount > 0 ? `GRAV-SHOVE x${shovedCount}!!` : 'GRAV-SHOVE!',
      '#38bdf8',
    );
    return true;
  }

  return false;
}

function triggerMeteorImpact(run: RaidRunState, pos: Vec2, radius: number, damage: number): void {
  emitAudio(run, 'meteor');
  pushShake(run, 11);
  pushVfx(run, { kind: 'meteor', pos: { ...pos }, radius, color: '#a855f7', duration: 0.55 });
  pushDecal(run, 'crater', pos.x, pos.y, 2.2);
  spawnParticles(run, pos, 24, '#f97316', '#c084fc', 4, 15, 2.5, 5.5, 0.25, 0.7, true);

  if (dist(pos, run.boss.pos) <= radius + run.boss.radius) {
    damageBoss(run, damage, 'wizard');
  }
  if (run.boss.twin && dist(pos, run.boss.twin.pos) <= radius + run.boss.twin.radius) {
    run.boss.twin.hitFlash = 0.16;
    damageBoss(run, damage, 'wizard');
  }
  for (const m of run.mobs) {
    if (m.hp > 0 && dist(pos, m.pos) <= radius + m.radius) {
      damageMob(run, m, damage, 'wizard');
    }
  }
  // Auto-detonate any Volatile Plasma Coil inside the meteor blast!
  for (const p of run.props) {
    if (p.kind === 'plasma_coil' && p.intact && dist(pos, p.pos) <= radius + p.radius + 0.5) {
      detonatePlasmaCoil(run, p);
    }
  }
}

// =============================================================================
// Boss AI & Choreographed Raid Mechanics (Boss 1 & Boss 2)
// =============================================================================

function pickBossTarget(run: RaidRunState): HeroState | null {
  const b = run.boss;
  if (b.tauntedTimer > 0 && b.tauntHeroId) {
    const th = getHero(run, b.tauntHeroId);
    if (th.alive) return th;
  }
  let best: HeroState | null = null;
  let bestThreat = -1;
  for (const h of run.heroes) {
    if (!h.alive) continue;
    const t = b.threat[h.id] ?? 0;
    if (t > bestThreat) {
      bestThreat = t;
      best = h;
    }
  }
  return best;
}

function spawnMob(run: RaidRunState, archetype: MobArchetype, pos: Vec2): void {
  const ringTarget =
    archetype === 'ring_breaker'
      ? (run.rings.find((r) => r.owner === 'player') ?? run.rings[0] ?? null)
      : null;
  run.mobs.push({
    id: run.nextId++,
    archetype,
    pos: clampArenaPos(pos),
    vel: { x: 0, y: 0 },
    radius: archetype === 'ring_breaker' ? 0.72 : 0.58,
    hp: archetype === 'ring_breaker' ? 210 : archetype === 'volatile_bomber' ? 110 : 125,
    maxHp: archetype === 'ring_breaker' ? 210 : archetype === 'volatile_bomber' ? 110 : 125,
    moveSpeed: archetype === 'swarmer' ? 3.5 : archetype === 'volatile_bomber' ? 3.2 : 2.6,
    damage: archetype === 'ring_breaker' ? 22 : 17,
    attackTimer: 0.6,
    facing: Math.PI / 2,
    walkCycle: 0,
    hitFlash: 0,
    frozenTimer: 0,
    stunTimer: 0,
    tauntedTimer: 0,
    exposedTimer: 0,
    shovedByRogueTimer: 0,
    targetRingId: ringTarget ? ringTarget.id : null,
  });
}

function spawnBossAddWave(run: RaidRunState): void {
  if (run.mobs.length >= 9) return;
  if (run.boss.bossId === 'scrap_colossus') {
    spawnMob(run, 'swarmer', { x: 2.4, y: 3.0 });
    spawnMob(run, 'swarmer', { x: 15.6, y: 3.0 });
    spawnMob(run, 'ring_breaker', { x: 9.0, y: 2.4 });
    pushBanner(run, 'TRASH WAVE!! PEEL SWARMERS & STOP DA RING-BREAKER!', '#f97316', 3.0);
  } else if (run.boss.bossId === 'arachna_9') {
    spawnMob(run, 'swarmer', { x: 2.6, y: 3.2 });
    spawnMob(run, 'volatile_bomber', { x: 9.0, y: 2.5 });
    spawnMob(run, 'ring_breaker', { x: 15.4, y: 3.2 });
    pushBanner(run, 'BROOD WAVE!! SHOVE DA VOLATILE BOMBER INTO ARACHNA!', '#f472b6', 3.2);
  } else if (run.boss.bossId === 'magma_pyrox') {
    spawnMob(run, 'volatile_bomber', { x: 3.0, y: 3.0 });
    spawnMob(run, 'volatile_bomber', { x: 15.0, y: 3.0 });
    spawnMob(run, 'ring_breaker', { x: 9.0, y: 2.5 });
    pushBanner(run, 'MAGMA IMP WAVE!! SHOVE ADDS INTO LAVA OR PYROX WITH [F]!', '#f97316', 3.2);
  } else if (run.boss.bossId === 'twin_archons') {
    spawnMob(run, 'swarmer', { x: 2.6, y: 3.2 });
    spawnMob(run, 'ring_breaker', { x: 9.0, y: 2.4 });
    spawnMob(run, 'ring_breaker', { x: 15.4, y: 3.2 });
    pushBanner(run, 'ASTRAL WAVE!! PROTECT YOUR RINGS & CHARGE ION-STRIKE!', '#facc15', 3.2);
  } else {
    spawnMob(run, 'swarmer', { x: 2.4, y: 3.0 });
    spawnMob(run, 'volatile_bomber', { x: 9.0, y: 2.4 });
    spawnMob(run, 'ring_breaker', { x: 15.6, y: 3.0 });
    pushBanner(run, 'VOID SWARM!! SHOVE BOMBERS INTO DA VOID-MAW OR OFF DA EDGE!', '#a855f7', 3.2);
  }
}

function triggerNextBossAbility(run: RaidRunState, target: HeroState): void {
  const b = run.boss;
  b.scriptStep += 1;
  emitAudio(run, 'boss_cast');

  if (b.bossId === 'scrap_colossus') {
    const step = b.scriptStep % 4;
    if (step === 1) {
      // Frontal Flame Cleave Cone toward Tank
      const ang = Math.atan2(target.pos.y - b.pos.y, target.pos.x - b.pos.x);
      b.facing = ang;
      b.cast = {
        id: `cleave_${b.scriptStep}`,
        name: 'FLAME CLEAVE',
        kind: 'cleave',
        interruptible: false,
        elapsed: 0,
        duration: 1.9,
        targetHeroId: target.id,
        targetPos: { ...target.pos },
        angle: ang,
      };
      run.telegraphs.push({
        id: run.nextId++,
        team: 'enemy',
        kind: 'cone',
        pos: { ...b.pos },
        radius: 6.8,
        angle: ang,
        coneHalfAngle: 0.58,
        damage: 115,
        color: '#f97316',
        age: 0,
        duration: 1.9,
      });
    } else if (step === 2) {
      // TANK-BUSTER! Pop [W] IRON BULWARK!
      b.cast = {
        id: `buster_${b.scriptStep}`,
        name: 'CRUSHING OVERHEAD (TANK-BUSTER!)',
        kind: 'tank_buster',
        interruptible: false,
        elapsed: 0,
        duration: 2.1,
        targetHeroId: target.id,
        targetPos: { ...target.pos },
        angle: Math.atan2(target.pos.y - b.pos.y, target.pos.x - b.pos.x),
      };
      pushBanner(run, 'TANK-BUSTER INCOMING!! POP [W] IRON BULWARK!', '#ef4444', 2.4);
    } else if (step === 3) {
      // BULL-CHARGE! Bait into Obsidian Pillar for 4.5s 2x STUN!
      const living = run.heroes.filter((h) => h.alive);
      let furthest = target;
      let maxD = -1;
      for (const h of living) {
        const d = dist(b.pos, h.pos);
        if (d > maxD) {
          maxD = d;
          furthest = h;
        }
      }
      const ang = Math.atan2(furthest.pos.y - b.pos.y, furthest.pos.x - b.pos.x);
      b.facing = ang;
      const endPos = clampArenaPos({
        x: b.pos.x + Math.cos(ang) * 14,
        y: b.pos.y + Math.sin(ang) * 14,
      });
      b.cast = {
        id: `charge_${b.scriptStep}`,
        name: 'JUGGERNAUT BULL-CHARGE!',
        kind: 'bull_charge',
        interruptible: false,
        elapsed: 0,
        duration: 2.15,
        targetHeroId: furthest.id,
        targetPos: endPos,
        angle: ang,
      };
      run.telegraphs.push({
        id: run.nextId++,
        team: 'enemy',
        kind: 'line',
        pos: { ...b.pos },
        endPos,
        width: 2.6,
        radius: 14,
        damage: 0, // Charge contact deals damage directly during movement
        color: '#ef4444',
        age: 0,
        duration: 2.15,
      });
      pushBanner(run, 'BULL-CHARGE!! BAIT HIM INTO A PILLAR TO STUN!', '#facc15', 2.6);
    } else {
      // QUAKE STOMP (Raid-Wide AoE Pulse -> [E] NOVA MEND!)
      b.cast = {
        id: `quake_${b.scriptStep}`,
        name: 'QUAKE STOMP (RAID AOE!)',
        kind: 'quake_stomp',
        interruptible: false,
        elapsed: 0,
        duration: 2.0,
        targetHeroId: null,
        targetPos: { ...b.pos },
        angle: b.facing,
      };
      pushBanner(run, 'QUAKE STOMP!! READY [E] NOVA MEND!', '#f97316', 2.4);
    }
    return;
  }

  // Boss 2: Brood-Matrix Arachna-9
  if (b.bossId === 'arachna_9') {
    const step = b.scriptStep % 4;
    if (step === 1) {
      // LIVING BOMB on a random non-tank hero (or tank if alone)!
      const nonTanks = run.heroes.filter((h) => h.alive && h.id !== 'tank');
      const pool = nonTanks.length > 0 ? nonTanks : run.heroes.filter((h) => h.alive);
      const victim = pool[Math.floor(nextRand(run) * pool.length)];
      if (victim) {
        victim.bombTimer = 3.2;
        victim.bombRadius = 3.2;
        pushBanner(
          run,
          `LIVING BOMB ON ${victim.name}!! DRAG THEM AWAY OR [R] PURGE!`,
          '#f472b6',
          3.2,
        );
      }
      b.abilityCd = 4.2;
    } else if (step === 2) {
      // ACID VOLLEY (3 telegraphed pools!)
      const living = run.heroes.filter((h) => h.alive);
      for (let i = 0; i < Math.min(3, living.length); i++) {
        const h = living[i];
        if (!h) continue;
        run.telegraphs.push({
          id: run.nextId++,
          team: 'enemy',
          kind: 'circle',
          pos: { ...h.pos },
          radius: 2.7,
          damage: 95,
          color: '#a3e635',
          leaveAcid: true,
          age: 0,
          duration: 2.0,
        });
      }
      pushBanner(run, 'ACID VOLLEY!! DRAG HEROES OUT OF THE GREEN CIRCLES!', '#a3e635', 2.6);
      b.abilityCd = 4.8;
    } else if (step === 3) {
      // CYBER-WEB SNARE on random hero -> [R] PURGE!
      const living = run.heroes.filter((h) => h.alive);
      const victim = living[Math.floor(nextRand(run) * living.length)];
      if (victim) {
        victim.webbedTimer = 4.5;
        pushFloatText(run, victim.pos, 'CYBER-WEBBED!!', '#e879f9');
        pushBanner(run, `${victim.name} WEBBED!! HIT [R] PURGE TO FREE THEM!`, '#e879f9', 3.0);
      }
      b.abilityCd = 4.2;
    } else {
      // INTERRUPTIBLE BROOD-MEND CHANNEL! Hit [A] STASIS NOVA!
      b.cast = {
        id: `mend_${b.scriptStep}`,
        name: 'BROOD-MEND (INTERRUPT [A]!)',
        kind: 'brood_mend',
        interruptible: true,
        elapsed: 0,
        duration: 2.7,
        targetHeroId: null,
        targetPos: { ...b.pos },
        angle: b.facing,
      };
      pushBanner(run, 'ARACHNA HEALING!! HIT [A] STASIS NOVA TO INTERRUPT!', '#38bdf8', 2.8);
    }
    return;
  }

  // Boss 3: Magma Overlord Pyrox (Wrath Knockback+Threat Wipe, 3-Band Safety Dance, Tank-Buster, Donut!)
  if (b.bossId === 'magma_pyrox') {
    const step = b.scriptStep % 4;
    if (step === 1) {
      b.cast = {
        id: `wrath_${b.scriptStep}`,
        name: 'WRATH OF PYROX (KNOCKBACK + THREAT WIPE!)',
        kind: 'wrath_knockback',
        interruptible: false,
        elapsed: 0,
        duration: 1.9,
        targetHeroId: target.id,
        targetPos: { ...b.pos },
        angle: b.facing,
      };
      run.telegraphs.push({
        id: run.nextId++,
        team: 'enemy',
        kind: 'circle',
        pos: { ...b.pos },
        radius: 5.5,
        damage: 0, // Resolved in finishBossCast with knockback + threat wipe
        color: '#f97316',
        age: 0,
        duration: 1.9,
      });
      pushBanner(run, 'WRATH OF PYROX!! POP [W] BULWARK OR RE-TAUNT WITH [Q]!', '#f97316', 2.5);
    } else if (step === 2) {
      // Heigan 3-Band Safety Dance: 2 of 3 vertical 6-tile bands erupt, leaving 1 safe lane!
      const safeLane = Math.floor(b.scriptStep / 4) % 3;
      for (let lane = 0; lane < 3; lane++) {
        if (lane === safeLane) continue;
        run.telegraphs.push({
          id: run.nextId++,
          team: 'enemy',
          kind: 'band',
          pos: { x: lane * 6 + 3, y: ARENA_H * 0.5 },
          radius: 3,
          bandXMin: lane * 6,
          bandXMax: (lane + 1) * 6,
          damage: 135,
          color: '#f97316',
          age: 0,
          duration: 2.35,
        });
      }
      const laneName = safeLane === 0 ? 'LEFT' : safeLane === 1 ? 'CENTER' : 'RIGHT';
      pushBanner(run, `MAGMA SAFETY DANCE!! DRAG HEROES TO SAFE ${laneName} LANE!`, '#facc15', 2.8);
      b.abilityCd = 4.6;
    } else if (step === 3) {
      b.cast = {
        id: `sulfuras_${b.scriptStep}`,
        name: 'SULFURAS SLAM (TANK-BUSTER!)',
        kind: 'tank_buster',
        interruptible: false,
        elapsed: 0,
        duration: 2.1,
        targetHeroId: target.id,
        targetPos: { ...target.pos },
        angle: Math.atan2(target.pos.y - b.pos.y, target.pos.x - b.pos.x),
      };
      pushBanner(run, 'SULFURAS TANK-BUSTER!! POP [W] IRON BULWARK!', '#ef4444', 2.4);
    } else {
      // Molten Donut Ring (Safe INSIDE innerRadius 3.5 around Pyrox!)
      run.telegraphs.push({
        id: run.nextId++,
        team: 'enemy',
        kind: 'donut',
        pos: { ...b.pos },
        innerRadius: 3.5,
        radius: 13.5,
        damage: 130,
        color: '#f97316',
        age: 0,
        duration: 2.3,
      });
      pushBanner(run, 'MOLTEN DONUT RING!! STEP INSIDE PYROX EYE TO DODGE!', '#facc15', 2.6);
      b.abilityCd = 4.8;
    }
    return;
  }

  // Boss 4: Twin Archons: Solar & Void!
  if (b.bossId === 'twin_archons') {
    const step = b.scriptStep % 4;
    if (step === 1) {
      b.cast = {
        id: `radheal_${b.scriptStep}`,
        name: 'RADIANT HEAL (INTERRUPT [A]!)',
        kind: 'radiant_heal',
        interruptible: true,
        elapsed: 0,
        duration: 2.6,
        targetHeroId: null,
        targetPos: { ...b.pos },
        angle: b.facing,
      };
      pushBanner(run, 'SOLAR ARCHON HEALING!! INTERRUPT WITH [A] STASIS NOVA!', '#38bdf8', 2.8);
    } else if (step === 2) {
      // Stack Meteor (Gold inward-arrow circle on 1 hero -> drag 2+ heroes together to split!)
      const living = run.heroes.filter((h) => h.alive);
      const victim = living[Math.floor(nextRand(run) * living.length)] ?? target;
      run.telegraphs.push({
        id: run.nextId++,
        team: 'enemy',
        kind: 'stack_circle',
        pos: { ...victim.pos },
        radius: 3.3,
        targetHeroId: victim.id,
        minStack: 2,
        damage: 250,
        color: '#facc15',
        age: 0,
        duration: 2.55,
      });
      pushBanner(
        run,
        `SOLAR STACK METEOR ON ${victim.name}!! GROUP 2+ HEROES INSIDE TO SPLIT!`,
        '#facc15',
        2.9,
      );
      b.abilityCd = 4.8;
    } else if (step === 3) {
      // Void Donut Ring centered on Void Archon!
      const voidPos = b.twin ? b.twin.pos : b.pos;
      if (b.twin) b.twin.casting = true;
      run.telegraphs.push({
        id: run.nextId++,
        team: 'enemy',
        kind: 'donut',
        pos: { ...voidPos },
        innerRadius: 3.3,
        radius: 12.0,
        damage: 135,
        color: '#a855f7',
        age: 0,
        duration: 2.3,
      });
      pushBanner(run, 'VOID DONUT RING!! STEP INSIDE VOID ARCHON RING TO DODGE!', '#c084fc', 2.7);
      b.abilityCd = 4.6;
    } else {
      // Solar Cone Cleave + Void Targeted Circles
      const ang = Math.atan2(target.pos.y - b.pos.y, target.pos.x - b.pos.x);
      run.telegraphs.push({
        id: run.nextId++,
        team: 'enemy',
        kind: 'cone',
        pos: { ...b.pos },
        radius: 7.2,
        angle: ang,
        coneHalfAngle: 0.56,
        damage: 115,
        color: '#facc15',
        age: 0,
        duration: 2.0,
      });
      const living = run.heroes.filter((h) => h.alive);
      for (let i = 0; i < Math.min(2, living.length); i++) {
        const h = living[living.length - 1 - i];
        if (!h) continue;
        run.telegraphs.push({
          id: run.nextId++,
          team: 'enemy',
          kind: 'circle',
          pos: { ...h.pos },
          radius: 2.6,
          damage: 105,
          color: '#a855f7',
          age: 0,
          duration: 2.0,
        });
      }
      pushBanner(run, 'TWIN BARRAGE!! DODGE SOLAR CONE & VOID BLASTS!', '#facc15', 2.5);
      b.abilityCd = 4.6;
    }
    return;
  }

  // Boss 5: Da Void-Maw Leviathan (3-Phase Raid Finale!)
  const pIdx = b.phaseIndex;
  const step = b.scriptStep % 4;
  const cdScale = pIdx >= 2 ? 0.78 : 1.0;

  if (pIdx >= 1 && step === 1) {
    // PHASE 2 & 3 SIGNATURE: PILLAR LoS COSMIC DEATH-BEAM!
    b.cast = {
      id: `deathbeam_${b.scriptStep}`,
      name: 'COSMIC DEATH-BEAM (HIDE BEHIND PILLARS!)',
      kind: 'pillar_death_beam',
      interruptible: false,
      elapsed: 0,
      duration: 2.6,
      targetHeroId: null,
      targetPos: { ...b.pos },
      angle: Math.PI / 2,
    };
    run.telegraphs.push({
      id: run.nextId++,
      team: 'enemy',
      kind: 'los_beam',
      pos: { ...b.pos },
      radius: 24,
      damage: 195,
      color: '#c084fc',
      age: 0,
      duration: 2.6,
    });
    pushBanner(run, 'COSMIC DEATH-BEAM!! HIDE HEROES BEHIND OBSIDIAN PILLARS!!', '#c084fc', 3.0);
    return;
  }

  if (step === 2) {
    if (pIdx >= 1) {
      // Interruptible Void-Siphon Heal!
      b.cast = {
        id: `voidmend_${b.scriptStep}`,
        name: 'VOID SIPHON (INTERRUPT [A]!)',
        kind: 'brood_mend',
        interruptible: true,
        elapsed: 0,
        duration: 2.5,
        targetHeroId: null,
        targetPos: { ...b.pos },
        angle: b.facing,
      };
      pushBanner(run, 'VOID-MAW SIPHONING!! HIT [A] STASIS NOVA TO INTERRUPT!', '#38bdf8', 2.8);
    } else {
      // Phase 1 Living Bomb!
      const nonTanks = run.heroes.filter((h) => h.alive && h.id !== 'tank');
      const pool = nonTanks.length > 0 ? nonTanks : run.heroes.filter((h) => h.alive);
      const victim = pool[Math.floor(nextRand(run) * pool.length)];
      if (victim) {
        victim.bombTimer = 3.1;
        victim.bombRadius = 3.2;
        pushBanner(run, `VOID BOMB ON ${victim.name}!! DRAG AWAY OR [R] PURGE!`, '#f472b6', 3.0);
      }
      b.abilityCd = 4.2 * cdScale;
    }
  } else if (step === 3) {
    if (pIdx >= 2) {
      // Phase 3 Cosmic Enrage: Stack Meteor + Donut!
      const living = run.heroes.filter((h) => h.alive);
      const victim = living[Math.floor(nextRand(run) * living.length)] ?? target;
      run.telegraphs.push({
        id: run.nextId++,
        team: 'enemy',
        kind: 'stack_circle',
        pos: { ...victim.pos },
        radius: 3.3,
        targetHeroId: victim.id,
        minStack: 2,
        damage: 260,
        color: '#facc15',
        age: 0,
        duration: 2.4,
      });
      pushBanner(run, `VOID STACK METEOR ON ${victim.name}!! GROUP 2+ HEROES!`, '#facc15', 2.6);
      b.abilityCd = 4.2 * cdScale;
    } else {
      // Tank-Buster!
      b.cast = {
        id: `mawbuster_${b.scriptStep}`,
        name: 'ABYSSAL CHOMP (TANK-BUSTER!)',
        kind: 'tank_buster',
        interruptible: false,
        elapsed: 0,
        duration: 2.0,
        targetHeroId: target.id,
        targetPos: { ...target.pos },
        angle: Math.atan2(target.pos.y - b.pos.y, target.pos.x - b.pos.x),
      };
      pushBanner(run, 'ABYSSAL TANK-BUSTER!! POP [W] IRON BULWARK!', '#ef4444', 2.4);
    }
  } else {
    // Frontal Void Breath Cone (Phase 1) OR Void Donut (Phase 2/3)
    if (pIdx === 0) {
      const ang = Math.atan2(target.pos.y - b.pos.y, target.pos.x - b.pos.x);
      run.telegraphs.push({
        id: run.nextId++,
        team: 'enemy',
        kind: 'cone',
        pos: { ...b.pos },
        radius: 7.5,
        angle: ang,
        coneHalfAngle: 0.6,
        damage: 125,
        color: '#a855f7',
        age: 0,
        duration: 1.95,
      });
      pushBanner(run, 'VOID BREATH CONE!! KEEP GRIMGOR FACING AWAY!', '#c084fc', 2.4);
    } else {
      run.telegraphs.push({
        id: run.nextId++,
        team: 'enemy',
        kind: 'donut',
        pos: { ...b.pos },
        innerRadius: 3.8,
        radius: 14.5,
        damage: 145,
        color: '#a855f7',
        age: 0,
        duration: 2.25,
      });
      pushBanner(run, 'SINGULARITY DONUT!! STEP INSIDE VOID-MAW RING!', '#c084fc', 2.5);
    }
    b.abilityCd = 4.5 * cdScale;
  }
}

function finishBossCast(run: RaidRunState): void {
  const b = run.boss;
  const cast = b.cast;
  b.cast = null;
  if (!cast) return;

  if (cast.kind === 'tank_buster') {
    const victim =
      (cast.targetHeroId ? getHero(run, cast.targetHeroId) : null) ?? pickBossTarget(run);
    if (victim && victim.alive) {
      emitAudio(run, 'boss_slam');
      pushShake(run, 13);
      pushVfx(run, {
        kind: 'explosion',
        pos: { ...victim.pos },
        radius: 2.4,
        color: '#ef4444',
        duration: 0.4,
      });
      damageHero(run, victim, 265, true);
    }
    b.abilityCd = 4.6;
  } else if (cast.kind === 'cleave') {
    emitAudio(run, 'boss_slam');
    pushShake(run, 8);
    // Also detonate any Plasma Coil caught inside the fire cone!
    for (const p of run.props) {
      if (p.kind !== 'plasma_coil' || !p.intact) continue;
      const d = dist(b.pos, p.pos);
      const ang = Math.atan2(p.pos.y - b.pos.y, p.pos.x - b.pos.x);
      if (d <= 6.8 && Math.abs(angleDiff(ang, cast.angle)) <= 0.62) {
        detonatePlasmaCoil(run, p);
      }
    }
    b.abilityCd = 4.2;
  } else if (cast.kind === 'bull_charge') {
    b.charging = true;
    b.chargeDir = { x: Math.cos(cast.angle), y: Math.sin(cast.angle) };
    b.chargeTimer = 1.05;
    emitAudio(run, 'boss_slam');
    b.abilityCd = 5.2;
  } else if (cast.kind === 'quake_stomp') {
    emitAudio(run, 'boss_slam');
    pushShake(run, 14);
    pushVfx(run, {
      kind: 'ring_burst',
      pos: { ...b.pos },
      radius: 16,
      color: '#f97316',
      duration: 0.6,
    });
    for (const h of run.heroes) {
      if (h.alive) damageHero(run, h, 98, true);
    }
    for (const f of run.friendlies) {
      f.hp -= 65;
      f.hitFlash = 0.18;
    }
    b.abilityCd = 5.0;
  } else if (cast.kind === 'brood_mend' || cast.kind === 'radiant_heal') {
    const healAmt = Math.round(b.maxHp * 0.11);
    b.hp = Math.min(b.maxHp, b.hp + healAmt);
    pushFloatText(run, b.pos, `HEALED +${healAmt}!`, '#a3e635');
    b.abilityCd = 4.8;
  } else if (cast.kind === 'wrath_knockback') {
    emitAudio(run, 'boss_slam');
    pushShake(run, 13);
    pushVfx(run, {
      kind: 'ring_burst',
      pos: { ...b.pos },
      radius: 5.5,
      color: '#f97316',
      duration: 0.45,
    });
    // Wipe threat so Tank must snap aggro back with [Q] War Cry!
    b.threat = { tank: 15, healer: 45, wizard: 45, rogue: 45 };
    b.tauntedTimer = 0;
    for (const h of run.heroes) {
      if (!h.alive || dist(b.pos, h.pos) > 5.5) continue;
      damageHero(run, h, 95, true);
      if (h.bulwarkTimer <= 0) {
        const ang = Math.atan2(h.pos.y - b.pos.y, h.pos.x - b.pos.x);
        h.pos = clampArenaPos({
          x: h.pos.x + Math.cos(ang) * 3.6,
          y: h.pos.y + Math.sin(ang) * 3.6,
        });
        pushOutOfPillars(h.pos, h.radius, run.props);
        h.moveTarget = null;
      } else {
        pushFloatText(run, h.pos, 'BULWARK RESIST!', '#facc15');
      }
    }
    b.abilityCd = 4.4;
  } else if (cast.kind === 'pillar_death_beam') {
    emitAudio(run, 'coil_boom');
    pushShake(run, 15);
    // Damage & LoS check handled by accompanying los_beam telegraph!
    b.abilityCd = b.phaseIndex >= 2 ? 3.8 : 4.6;
  }
}

// =============================================================================
// Socket-RTS Control Rings (Capture-and-Defend Friendly Streams, Turrets, Overclock)
// =============================================================================

function stepControlRings(run: RaidRunState, dt: number): void {
  const dropPod = hasRelic(run, 'drop_pod_overdrive');
  const twinBarrel = hasRelic(run, 'twin_barrel_socket');
  const overcharge = hasRelic(run, 'turret_overcharge');
  const artillery = hasRelic(run, 'scrap_artillery');
  const dmgMult = getEffectivePartyDmgMult(run);

  for (const ring of run.rings) {
    const heroInside = run.heroes.some((h) => h.alive && dist(h.pos, ring.pos) <= ring.radius);
    const breakerInside = run.mobs.some(
      (m) =>
        m.hp > 0 && m.archetype === 'ring_breaker' && dist(m.pos, ring.pos) <= ring.radius + 0.5,
    );
    ring.contested = heroInside && breakerInside;

    if (ring.mode === 'charge_trigger') {
      // CHARGE-AND-TRIGGER RING (e.g., Ion-Strike Orbital Cannon!)
      if (ring.actionTimer > 0) {
        ring.actionTimer = Math.max(0, ring.actionTimer - dt * (overcharge ? 1.35 : 1));
        ring.owner = 'neutral';
        ring.progress = 0;
        continue;
      }
      if (heroInside && !breakerInside) {
        const chargeRate = (overcharge ? 1.35 : 1) / 3.0;
        ring.progress = clamp(ring.progress + chargeRate * dt, 0, 1);
        if (ring.progress >= 1 && run.boss.hp > 0) {
          ring.progress = 0;
          ring.actionTimer = 10.0;
          run.ringsCaptured += 1;
          const strikeDmg = Math.round((overcharge ? 442 : 340) * dmgMult);
          emitAudio(run, 'coil_boom');
          pushShake(run, 14);
          pushVfx(run, {
            kind: 'lightning',
            pos: { ...ring.pos },
            targetPos: { ...run.boss.pos },
            color: '#38bdf8',
            duration: 0.45,
          });
          pushVfx(run, {
            kind: 'explosion',
            pos: { ...run.boss.pos },
            radius: 4.0,
            color: '#38bdf8',
            duration: 0.55,
          });
          pushDecal(run, 'crater', run.boss.pos.x, run.boss.pos.y, 2.2);
          spawnParticles(
            run,
            run.boss.pos,
            26,
            '#38bdf8',
            '#fef08a',
            4,
            14,
            2.5,
            5,
            0.25,
            0.7,
            true,
          );
          run.boss.armorShredTimer = Math.max(run.boss.armorShredTimer, 5.0);
          damageBoss(run, strikeDmg, 'wizard');
          pushFloatText(run, run.boss.pos, `ION-STRIKE -${strikeDmg}!!`, '#38bdf8');
          for (const h of run.heroes) {
            if (h.alive && dist(h.pos, ring.pos) <= ring.radius) {
              h.holdTimer = Math.max(h.holdTimer, 2.5);
            }
          }
        }
      } else {
        ring.progress = Math.max(0, ring.progress - 0.15 * dt);
      }
      continue;
    }

    if (ring.mode === 'hold_power') {
      // HOLD-TO-POWER RING (e.g., Aegis Power Well: +22% Party DMG & Party Regen while held!)
      if (heroInside && !breakerInside) {
        ring.progress = clamp(ring.progress + 1.25 * dt, 0, 1);
        if (ring.progress >= 0.95) {
          if (ring.owner !== 'player') {
            ring.owner = 'player';
            run.ringsCaptured += 1;
            emitAudio(run, 'ring_captured');
            pushFloatText(run, ring.pos, `${ring.label} ACTIVE!!`, '#38bdf8');
          }
          ring.actionTimer -= dt;
          if (ring.actionTimer <= 0) {
            ring.actionTimer = 1.0;
            for (const ally of run.heroes) {
              if (ally.alive) healHero(run, ally, 18, false, false);
            }
          }
        }
      } else {
        ring.progress = Math.max(0, ring.progress - 1.2 * dt);
        if (ring.progress < 0.2) ring.owner = 'neutral';
      }
      continue;
    }

    if (ring.mode === 'capture_defend') {
      if (heroInside && !breakerInside) {
        const capRate = ring.kind === 'war_gate' && dropPod ? 1 / 1.75 : 1 / 3.5;
        const prev = ring.owner;
        ring.progress = clamp(ring.progress + capRate * dt, 0, 1);
        if (ring.progress >= 1 && prev !== 'player') {
          ring.owner = 'player';
          ring.actionTimer = 0.4; // Immediate payoff on capture!
          ring.secondaryTimer = 2.0;
          run.ringsCaptured += 1;
          // Give heroes who finished capping a 2.5s hold grace period before melee returns to boss
          for (const h of run.heroes) {
            if (h.alive && dist(h.pos, ring.pos) <= ring.radius) {
              h.holdTimer = Math.max(h.holdTimer, 2.5);
            }
          }
          emitAudio(run, 'ring_captured');
          pushVfx(run, {
            kind: 'ring_burst',
            pos: { ...ring.pos },
            radius: ring.radius * 1.4,
            color: '#4ade80',
            duration: 0.5,
          });
          pushFloatText(run, ring.pos, `${ring.label} ONLINE!!`, '#4ade80');
        }
      } else if (breakerInside && !heroInside) {
        const prev = ring.owner;
        ring.progress = clamp(ring.progress - (1 / 3.0) * dt, 0, 1);
        if (ring.progress <= 0 && prev === 'player') {
          ring.owner = 'neutral';
          emitAudio(run, 'ring_lost');
          pushFloatText(run, ring.pos, `${ring.label} LOST!!`, '#ef4444');
        }
      }
    }

    if (ring.owner !== 'player') continue;

    // Active Socket-RTS Payoffs!
    if (ring.kind === 'war_gate') {
      ring.actionTimer -= dt;
      if (ring.actionTimer <= 0) {
        ring.actionTimer = 5.0;
        if (run.friendlies.length < MAX_FRIENDLIES_PER_RING * 2) {
          for (let i = 0; i < 2; i++) {
            const ang = (i === 0 ? -0.5 : 0.5) + nextRand(run) * 0.4;
            run.friendlies.push({
              id: run.nextId++,
              kind: dropPod ? 'armored_bruiser' : 'scrap_boy',
              pos: {
                x: ring.pos.x + Math.cos(ang) * 1.1,
                y: ring.pos.y + Math.sin(ang) * 1.1,
              },
              radius: dropPod ? 0.62 : 0.52,
              hp: dropPod ? 155 : 95,
              maxHp: dropPod ? 155 : 95,
              moveSpeed: 3.9,
              damage: dropPod ? 24 : 15,
              attackTimer: 0.4,
              facing: 0,
              walkCycle: 0,
              hitFlash: 0,
              life: 24,
              explodesOnDeath: dropPod,
            });
          }
          pushFloatText(run, ring.pos, dropPod ? '+2 BRUISERS!' : '+2 SCRAP BOYZ!', '#4ade80');
        }
      }
      // Scrap Artillery relic: captured War-Gate lobs an explosive Scrap Mortar every 6s!
      if (artillery && run.boss.hp > 0) {
        ring.secondaryTimer = (ring.secondaryTimer ?? 5.5) - dt;
        if (ring.secondaryTimer <= 0) {
          ring.secondaryTimer = 6.0;
          const mortarDmg = Math.round(120 * dmgMult);
          pushVfx(run, {
            kind: 'explosion',
            pos: { ...run.boss.pos },
            radius: 3.0,
            color: '#facc15',
            duration: 0.45,
          });
          pushDecal(run, 'crater', run.boss.pos.x, run.boss.pos.y, 1.5);
          damageBoss(run, mortarDmg, 'tank');
          pushFloatText(run, run.boss.pos, `MORTAR -${mortarDmg}!`, '#facc15');
        }
      }
    } else if (ring.kind === 'rail_turret') {
      ring.actionTimer -= dt * (overcharge ? 1.35 : 1);
      if (ring.actionTimer <= 0) {
        ring.actionTimer = 1.35;
        const target = findNearestEnemy(run, ring.pos, 22);
        if (target) {
          const shots = twinBarrel ? 2 : 1;
          const baseBoltDmg = overcharge ? 55 : 42;
          for (let s = 0; s < shots; s++) {
            const ang =
              Math.atan2(target.pos.y - ring.pos.y, target.pos.x - ring.pos.x) +
              (s === 1 ? 0.08 : 0);
            run.projectiles.push({
              id: run.nextId++,
              team: 'player',
              pos: { ...ring.pos },
              vel: { x: Math.cos(ang) * 18, y: Math.sin(ang) * 18 },
              targetId: target.isBoss ? run.boss.id : (target.mob?.id ?? null),
              damage: Math.round(baseBoltDmg * dmgMult),
              splashRadius: 0,
              color: '#facc15',
              shredArmor: twinBarrel,
              pierce: twinBarrel,
              hitIds: twinBarrel ? [] : undefined,
              age: 0,
              life: 1.6,
            });
          }
        }
      }
    }
  }
}

// =============================================================================
// Main Fixed-Timestep Pure Real-Time Simulation Loop
// =============================================================================

export function stepRaid(run: RaidRunState, dt: number): void {
  if (run.phase !== 'playing') return;
  const rawDt = clamp(dt, 0, 0.08);
  run.elapsed += rawDt;
  run.totalRunElapsed += rawDt;

  run.shakeIntensity = Math.max(0, run.shakeIntensity - 32 * rawDt);
  if (run.bannerTimer > 0) run.bannerTimer = Math.max(0, run.bannerTimer - rawDt);
  if (run.warCryBuffTimer > 0) run.warCryBuffTimer = Math.max(0, run.warCryBuffTimer - rawDt);

  // 1. Tick Master Action Bar Cooldowns (modified by Overclock Ring / Relics!)
  const cdRate = getOverclockCdRate(run);
  for (const s of MASTER_SKILLS) {
    if (run.skillCooldowns[s.id] > 0) {
      run.skillCooldowns[s.id] = Math.max(0, run.skillCooldowns[s.id] - rawDt * cdRate);
    }
  }

  // 2. Tick Arena Props (Plasma Coil respawn)
  for (const p of run.props) {
    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - rawDt);
    if (!p.intact && p.kind === 'plasma_coil' && p.respawnTimer > 0) {
      p.respawnTimer = Math.max(0, p.respawnTimer - rawDt);
      if (p.respawnTimer === 0) {
        p.intact = true;
        pushFloatText(run, p.pos, 'COIL ARMED!', '#38bdf8');
      }
    }
  }

  // 3. Step Socket-RTS Control Rings
  stepControlRings(run, rawDt);

  // 4. Step 4-Hero Party (Movement, Pillar Slide, Auto-Attack / Auto-Heal Beam, Statuses!)
  const haste = getPartyHasteMult(run);
  for (const h of run.heroes) {
    if (h.hitFlash > 0) h.hitFlash = Math.max(0, h.hitFlash - rawDt);
    if (h.animTimer > 0) h.animTimer = Math.max(0, h.animTimer - rawDt);
    if (h.lungeTimer > 0) h.lungeTimer = Math.max(0, h.lungeTimer - rawDt);
    if (!h.alive) continue;

    if (h.bulwarkTimer > 0) h.bulwarkTimer = Math.max(0, h.bulwarkTimer - rawDt);
    if (h.invulnTimer > 0) h.invulnTimer = Math.max(0, h.invulnTimer - rawDt);
    if (h.webbedTimer > 0) h.webbedTimer = Math.max(0, h.webbedTimer - rawDt);
    if (h.acidTimer > 0) h.acidTimer = Math.max(0, h.acidTimer - rawDt);
    if (h.shieldTimer > 0) {
      h.shieldTimer = Math.max(0, h.shieldTimer - rawDt);
      if (h.shieldTimer === 0) h.shield = 0;
    }

    // Living Bomb ticking on hero!
    if (h.bombTimer > 0) {
      h.bombTimer = Math.max(0, h.bombTimer - rawDt);
      if (h.bombTimer === 0) {
        emitAudio(run, 'coil_boom');
        pushShake(run, 10);
        pushVfx(run, {
          kind: 'explosion',
          pos: { ...h.pos },
          radius: h.bombRadius,
          color: '#f472b6',
          duration: 0.45,
        });
        for (const ally of run.heroes) {
          if (ally.alive && dist(h.pos, ally.pos) <= h.bombRadius) {
            damageHero(run, ally, ally.id === h.id ? 65 : 155, false);
          }
        }
      }
    }

    // Webbed heroes cannot act, move, or channel Rez until freed!
    if (h.webbedTimer > 0) {
      h.healBeamTargetId = null;
      continue;
    }

    // Healer Rez Channel
    if (h.rezChannelTimer > 0 && h.rezTargetHeroId) {
      h.healBeamTargetId = null;
      h.rezChannelTimer = Math.max(0, h.rezChannelTimer - rawDt);
      if (h.rezChannelTimer === 0) {
        const target = getHero(run, h.rezTargetHeroId);
        h.rezTargetHeroId = null;
        if (!target.alive) {
          target.alive = true;
          const revFrac = hasRelic(run, 'purifying_nova') ? 1.0 : 0.65;
          target.hp = Math.round(target.maxHp * revFrac);
          target.invulnTimer = 2.5;
          emitAudio(run, 'aoe_heal');
          pushVfx(run, {
            kind: 'ring_burst',
            pos: { ...target.pos },
            radius: 3.0,
            color: '#4ade80',
            duration: 0.5,
          });
          pushFloatText(run, target.pos, `${target.name} REBOOTED!!`, '#4ade80');
        }
      }
      continue;
    }

    // Movement toward drag destination
    let moving = false;
    if (h.moveTarget) {
      const d = dist(h.pos, h.moveTarget);
      if (d <= 0.18) {
        h.pos.x = h.moveTarget.x;
        h.pos.y = h.moveTarget.y;
        h.moveTarget = null;
        // Start the full 2.5s post-drag hold-out grace period upon arrival
        h.holdTimer = 2.5;
      } else {
        const effMove = h.moveSpeed * getHeroMoveMult(run, h);
        const step = Math.min(d, effMove * rawDt);
        h.facing = Math.atan2(h.moveTarget.y - h.pos.y, h.moveTarget.x - h.pos.x);
        h.pos.x += Math.cos(h.facing) * step;
        h.pos.y += Math.sin(h.facing) * step;
        h.walkCycle += step;
        h.holdTimer = 2.5;
        moving = true;
      }
    }

    // Hold inside uncaptured Control Ring or active Charge/Hold Ring until done; otherwise tick 2.5s grace!
    const capturingRing = run.rings.some(
      (r) =>
        dist(h.pos, r.pos) <= r.radius &&
        ((r.mode === 'capture_defend' && r.owner !== 'player') ||
          (r.mode === 'charge_trigger' && r.actionTimer <= 0) ||
          r.mode === 'hold_power'),
    );
    if (!moving && !capturingRing && h.holdTimer > 0) {
      h.holdTimer = Math.max(0, h.holdTimer - rawDt);
    }

    // Explicit focus-enemy chase (any combat hero, unlimited range!) OR passive melee auto-chase (< 6.5 tiles after hold grace!)
    if (!moving && h.id !== 'healer') {
      const focusMob = h.focusEnemyId
        ? run.mobs.find((m) => m.id === h.focusEnemyId && m.hp > 0)
        : null;
      const focusBoss = h.focusEnemyId === run.boss.id && run.boss.hp > 0;
      const hasExplicitFocus = Boolean(focusMob || focusBoss);
      const targetPos = focusMob
        ? focusMob.pos
        : focusBoss || h.id === 'tank' || h.id === 'rogue'
          ? run.boss.hp > 0
            ? run.boss.pos
            : null
          : null;
      const targetRad = focusMob ? focusMob.radius : run.boss.radius;
      const canPassiveChase = !capturingRing && h.holdTimer <= 0;
      if (targetPos && (hasExplicitFocus || canPassiveChase)) {
        const d = dist(h.pos, targetPos);
        const maxChaseDist = hasExplicitFocus ? 40 : 6.5;
        if (d > h.range + targetRad - 0.25 && d < maxChaseDist) {
          const ang = Math.atan2(targetPos.y - h.pos.y, targetPos.x - h.pos.x);
          h.facing = ang;
          const chaseStep = h.moveSpeed * (hasExplicitFocus ? 1.0 : 0.9) * rawDt;
          h.pos.x += Math.cos(ang) * chaseStep;
          h.pos.y += Math.sin(ang) * chaseStep;
          h.walkCycle += chaseStep;
        }
      }
    }

    // Push out of intact pillars with smooth tangential slide-around when moving!
    pushOutOfPillars(h.pos, h.radius, run.props, rawDt, h.moveTarget, h.moveSpeed);
    h.pos = clampArenaPos(h.pos);

    // Autocast / Auto-Attack / Auto-Heal!
    h.attackTimer = Math.max(0, h.attackTimer - rawDt * haste);

    if (h.id === 'healer') {
      // Cyber-Cleric: prioritize focusAllyId ONLY while they need healing (< 96% HP), else lowest-% ally!
      let healTarget: HeroState | null = null;
      if (h.focusAllyId) {
        const fa = getHero(run, h.focusAllyId);
        if (!fa.alive) {
          h.focusAllyId = null;
        } else if (fa.hp < fa.maxHp * 0.96 && dist(h.pos, fa.pos) <= h.range) {
          healTarget = fa;
        }
      }
      if (!healTarget) {
        let lowestFrac = 1.01;
        for (const ally of run.heroes) {
          if (!ally.alive || dist(h.pos, ally.pos) > h.range) continue;
          const frac = ally.hp / ally.maxHp;
          if (frac < lowestFrac) {
            lowestFrac = frac;
            healTarget = ally;
          }
        }
      }
      h.healBeamTargetId = !moving && healTarget ? healTarget.id : null;
      if (healTarget && !moving && h.attackTimer <= 0) {
        h.attackTimer = hasRelic(run, 'sanctuary_beam') ? h.attackCd * 0.75 : h.attackCd;
        h.animTimer = Math.max(h.animTimer, 0.28);
        h.facing = Math.atan2(healTarget.pos.y - h.pos.y, healTarget.pos.x - h.pos.x);
        const ocBoost = run.rings.some((r) => r.kind === 'overclock' && r.owner === 'player')
          ? 1.2
          : 1;
        healHero(run, healTarget, Math.round(h.attackDmg * ocBoost), true);
        spawnParticles(
          run,
          healTarget.pos,
          4,
          '#4ade80',
          '#dcfce7',
          1,
          3.2,
          2,
          3.5,
          0.25,
          0.55,
          true,
        );
      }
    } else if (!moving && h.attackTimer <= 0) {
      // Combat heroes auto-attack focused target or nearest target in range
      const focusMob = h.focusEnemyId
        ? run.mobs.find((m) => m.id === h.focusEnemyId && m.hp > 0)
        : null;
      let targetPos: Vec2 | null = null;
      let targetMob: TrashMob | null = null;
      let targetIsBoss = false;

      if (focusMob && dist(h.pos, focusMob.pos) <= h.range + focusMob.radius) {
        targetPos = focusMob.pos;
        targetMob = focusMob;
      } else {
        const nearest = findNearestEnemy(run, h.pos, h.range + 0.6);
        if (nearest) {
          targetPos = nearest.pos;
          targetMob = nearest.mob;
          targetIsBoss = nearest.isBoss;
        }
      }

      if (targetPos) {
        h.attackTimer = h.attackCd;
        h.lungeTimer = 0.16;
        h.animTimer = Math.max(h.animTimer, 0.24);
        h.facing = Math.atan2(targetPos.y - h.pos.y, targetPos.x - h.pos.x);
        const juggMult =
          h.id === 'tank' && run.warCryBuffTimer > 0 && hasRelic(run, 'juggernaut_charge')
            ? 1.4
            : 1;
        const dmg = Math.round(h.attackDmg * getEffectivePartyDmgMult(run) * juggMult);
        if (h.id === 'wizard') {
          run.projectiles.push({
            id: run.nextId++,
            team: 'player',
            pos: { ...h.pos },
            vel: { x: Math.cos(h.facing) * 14.5, y: Math.sin(h.facing) * 14.5 },
            targetId: targetIsBoss ? run.boss.id : (targetMob?.id ?? null),
            damage: dmg,
            splashRadius: 1.5,
            color: '#a855f7',
            sourceHeroId: 'wizard',
            age: 0,
            life: 1.2,
          });
        } else {
          pushVfx(run, {
            kind: 'slash',
            pos: {
              x: h.pos.x + Math.cos(h.facing) * 1.15,
              y: h.pos.y + Math.sin(h.facing) * 1.15,
            },
            radius: h.id === 'tank' ? 1.85 : 1.5,
            angle: h.facing,
            color: h.color,
            duration: 0.18,
          });
          spawnParticles(run, targetPos, 5, h.color, '#fef08a', 2.5, 7.5, 2, 3.5, 0.14, 0.34, true);
          if (targetIsBoss) damageBoss(run, dmg, h.id);
          else if (targetMob) damageMob(run, targetMob, dmg, h.id);
        }
      }
    }
  }
  if (run.phase !== 'playing') return;

  // Gentle Hero-Hero separation so heroes never stack pixel-for-pixel (easier individual thumb grabs!)
  for (let i = 0; i < run.heroes.length; i++) {
    const a = run.heroes[i];
    if (!a || !a.alive) continue;
    for (let j = i + 1; j < run.heroes.length; j++) {
      const b = run.heroes[j];
      if (!b || !b.alive) continue;
      const minSep = a.radius + b.radius + 0.04;
      const dx = a.pos.x - b.pos.x;
      const dy = a.pos.y - b.pos.y;
      const d = Math.hypot(dx, dy);
      if (d < minSep) {
        const push = Math.min((minSep - d) * 0.5, 4.2 * rawDt);
        const ang = d > 0.001 ? Math.atan2(dy, dx) : (i * 2.1 + j) % (Math.PI * 2);
        const nx = Math.cos(ang);
        const ny = Math.sin(ang);
        a.pos.x += nx * push;
        a.pos.y += ny * push;
        b.pos.x -= nx * push;
        b.pos.y -= ny * push;
        pushOutOfPillars(a.pos, a.radius, run.props, rawDt, null, a.moveSpeed);
        pushOutOfPillars(b.pos, b.radius, run.props, rawDt, null, b.moveSpeed);
        a.pos = clampArenaPos(a.pos);
        b.pos = clampArenaPos(b.pos);
      }
    }
  }

  // 5. Step Boss (Movement, Auto-Melee, Phase Transitions, Twin Archon Companion, Cast Bar, Bull-Charge!)
  const boss: BossState = run.boss;
  if (boss.hp > 0 && run.phase === 'playing') {
    if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - rawDt);
    if (boss.armorShredTimer > 0) boss.armorShredTimer = Math.max(0, boss.armorShredTimer - rawDt);
    if (boss.exposedTimer > 0) boss.exposedTimer = Math.max(0, boss.exposedTimer - rawDt);
    if (boss.tauntedTimer > 0) boss.tauntedTimer = Math.max(0, boss.tauntedTimer - rawDt);

    // Boss 5: Da Void-Maw Leviathan 3-Phase Raid Transitions (65% -> Phase 2, 30% -> Phase 3!)
    if (boss.bossId === 'void_maw') {
      const hpFrac = boss.hp / Math.max(1, boss.maxHp);
      if (boss.phaseIndex === 0 && hpFrac <= 0.65) {
        boss.phaseIndex = 1;
        boss.abilityCd = Math.min(boss.abilityCd, 1.2);
        pushShake(run, 14);
        pushBanner(
          run,
          'PHASE 2!! VOID-MAW CHARGING COSMIC DEATH-BEAM — HIDE BEHIND PILLARS!!',
          '#c084fc',
          4.2,
        );
      } else if (boss.phaseIndex === 1 && hpFrac <= 0.3) {
        boss.phaseIndex = 2;
        boss.abilityCd = Math.min(boss.abilityCd, 1.0);
        pushShake(run, 16);
        pushBanner(
          run,
          'PHASE 3 COSMIC ENRAGE!! OVERLAPPING DONUTS & STACK METEORS!!',
          '#ef4444',
          4.5,
        );
      }
    }

    // Boss 4: Linked Twin Companion (Void Archon!) patrols & attacks alongside Solar Archon
    if (boss.twin) {
      const tw = boss.twin;
      if (tw.hitFlash > 0) tw.hitFlash = Math.max(0, tw.hitFlash - rawDt);
      if (boss.staggerTimer <= 0) {
        const twinTarget =
          run.heroes.find((h) => h.alive && h.id === 'rogue') ??
          run.heroes.find((h) => h.alive && h.id === 'wizard') ??
          pickBossTarget(run);
        if (twinTarget) {
          const td = dist(tw.pos, twinTarget.pos);
          tw.facing = Math.atan2(twinTarget.pos.y - tw.pos.y, twinTarget.pos.x - tw.pos.x);
          if (td > tw.radius + twinTarget.radius + 1.2) {
            const tStep = 1.9 * rawDt;
            tw.pos.x += Math.cos(tw.facing) * tStep;
            tw.pos.y += Math.sin(tw.facing) * tStep;
            tw.walkCycle += tStep;
            tw.pos = clampArenaPos(tw.pos);
          } else {
            tw.attackTimer -= rawDt;
            if (tw.attackTimer <= 0) {
              tw.attackTimer = 1.85;
              tw.casting = false;
              damageHero(run, twinTarget, 38, true);
            }
          }
        }
      }
    }

    if (boss.staggerTimer > 0) {
      boss.staggerTimer = Math.max(0, boss.staggerTimer - rawDt);
      if (boss.staggerTimer === 0) boss.staggerDmgMult = 1;
    } else if (boss.charging) {
      boss.chargeTimer = Math.max(0, boss.chargeTimer - rawDt);
      const nextX = boss.pos.x + boss.chargeDir.x * 13.5 * rawDt;
      const nextY = boss.pos.y + boss.chargeDir.y * 13.5 * rawDt;
      const hitWall =
        nextX <= 1.35 || nextX >= ARENA_W - 1.35 || nextY <= 1.45 || nextY >= ARENA_H - 1.35;
      boss.pos = clampArenaPos({ x: nextX, y: nextY });

      // Check collision with intact Obsidian Pillar -> CRASH!! 4.5s STUN (2x DMG)!
      let crashed = false;
      for (const p of run.props) {
        if (!p.intact || p.kind !== 'pillar') continue;
        if (dist(boss.pos, p.pos) <= boss.radius + p.radius + 0.15) {
          p.intact = false;
          boss.charging = false;
          boss.staggerTimer = 4.5;
          boss.staggerDmgMult = 2.0;
          run.pillarsShattered += 1;
          emitAudio(run, 'pillar_crash');
          pushShake(run, 15);
          pushVfx(run, {
            kind: 'explosion',
            pos: { ...p.pos },
            radius: 3.5,
            color: '#facc15',
            duration: 0.55,
          });
          pushDecal(run, 'rubble', p.pos.x, p.pos.y, 2.0);
          spawnParticles(run, p.pos, 26, '#94a3b8', '#facc15', 3.5, 13, 2.5, 5.5, 0.3, 0.75);
          damageBoss(run, 160, 'tank');
          pushFloatText(run, boss.pos, 'PILLAR CRASH!! STUNNED 2x DMG!!', '#facc15');
          pushBanner(run, 'PILLAR SHATTERED!! BURN DA BOSS AT 2x DAMAGE!!', '#facc15', 3.5);
          crashed = true;
          break;
        }
      }
      if (!crashed) {
        for (const h of run.heroes) {
          if (h.alive && dist(boss.pos, h.pos) <= boss.radius + h.radius) {
            damageHero(run, h, 145, true);
            h.invulnTimer = Math.max(h.invulnTimer, 0.55);
          }
        }
        if (boss.chargeTimer <= 0 || hitWall) {
          boss.charging = false;
          if (hitWall) pushShake(run, 6);
        }
      }
    } else if (boss.cast) {
      boss.cast.elapsed += rawDt;
      if (boss.cast.elapsed >= boss.cast.duration) {
        finishBossCast(run);
      }
    } else {
      // Standard Boss engagement + ability scheduler
      const target = pickBossTarget(run);
      if (target) {
        const d = dist(boss.pos, target.pos);
        boss.facing = Math.atan2(target.pos.y - boss.pos.y, target.pos.x - boss.pos.x);
        if (d > boss.radius + target.radius + 0.35) {
          const bStep = 2.1 * rawDt;
          boss.pos.x += Math.cos(boss.facing) * bStep;
          boss.pos.y += Math.sin(boss.facing) * bStep;
          boss.walkCycle += bStep;
          boss.pos = clampArenaPos(boss.pos);
        } else {
          boss.attackTimer -= rawDt;
          if (boss.attackTimer <= 0) {
            boss.attackTimer = 1.45;
            damageHero(run, target, boss.bossId === 'arachna_9' ? 48 : 54, true);
          }
        }
        boss.abilityCd -= rawDt;
        if (boss.abilityCd <= 0) {
          triggerNextBossAbility(run, target);
        }
      }

      // Add Wave Spawner
      boss.addWaveTimer -= rawDt;
      if (boss.addWaveTimer <= 0) {
        boss.addWaveTimer = 11.5;
        spawnBossAddWave(run);
      }
    }
  }
  if (run.phase !== 'playing') return;

  // 6. Step Trash Mobs (Swarmers, Ring-Breakers, Volatile Bombers + Grav-Shove Pinball Physics!)
  for (let i = run.mobs.length - 1; i >= 0; i--) {
    const m = run.mobs[i];
    if (!m || m.hp <= 0) {
      run.mobs.splice(i, 1);
      continue;
    }
    if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - rawDt);
    if (m.frozenTimer > 0) m.frozenTimer = Math.max(0, m.frozenTimer - rawDt);
    if (m.stunTimer > 0) m.stunTimer = Math.max(0, m.stunTimer - rawDt);
    if (m.tauntedTimer > 0) m.tauntedTimer = Math.max(0, m.tauntedTimer - rawDt);
    if (m.exposedTimer > 0) m.exposedTimer = Math.max(0, m.exposedTimer - rawDt);

    // Knockback Physics (Freedom Force Pinball!)
    if (Math.hypot(m.vel.x, m.vel.y) > 0.35) {
      m.pos.x += m.vel.x * rawDt;
      m.pos.y += m.vel.y * rawDt;
      const damp = Math.exp(-5.2 * rawDt);
      m.vel.x *= damp;
      m.vel.y *= damp;

      if (m.shovedByRogueTimer > 0) {
        // Shoved Volatile Bomber hits Boss -> HUGE Friendly-Fire Blast!
        if (
          m.archetype === 'volatile_bomber' &&
          dist(m.pos, run.boss.pos) <= m.radius + run.boss.radius + 0.35
        ) {
          m.hp = 0;
          detonateVolatileBomber(run, m, true);
          run.mobsKilled += 1;
          run.mobs.splice(i, 1);
          continue;
        }
        // Shoved Mob slams into a Plasma Coil -> DETONATES COIL!
        let hitHardObstacle = false;
        for (const p of run.props) {
          if (!p.intact) continue;
          if (dist(m.pos, p.pos) <= m.radius + p.radius + 0.25) {
            if (p.kind === 'plasma_coil') {
              detonatePlasmaCoil(run, p);
              hitHardObstacle = true;
            } else {
              hitHardObstacle = true;
            }
          }
        }
        const hitEdge =
          m.pos.x <= 1.65 ||
          m.pos.x >= ARENA_W - 1.65 ||
          m.pos.y <= 1.75 ||
          m.pos.y >= ARENA_H - 1.65;
        if (hitEdge && run.hasLavaEdges) {
          // Perimeter Lava / Void Trench Knockback Instant-Kill (Boss 3 & Boss 5)!
          m.hp = 0;
          run.mobsKilled += 1;
          emitAudio(run, 'coil_boom');
          pushVfx(run, {
            kind: 'explosion',
            pos: { ...m.pos },
            radius: 2.2,
            color: run.biome === 'void_crater' ? '#a855f7' : '#f97316',
            duration: 0.45,
          });
          spawnParticles(run, m.pos, 16, '#f97316', '#facc15', 3, 11, 2, 4.5, 0.2, 0.55, true);
          pushFloatText(
            run,
            m.pos,
            run.biome === 'void_crater' ? 'VOID DROP KILL!!' : 'LAVA KNOCKBACK KILL!!',
            '#facc15',
          );
          run.mobs.splice(i, 1);
          continue;
        }
        if (hitEdge) {
          hitHardObstacle = true;
        }
        if (hitHardObstacle && hasRelic(run, 'pinball_reactor')) {
          m.stunTimer = 2.0;
          m.vel.x = 0;
          m.vel.y = 0;
          m.shovedByRogueTimer = 0;
          pushVfx(run, {
            kind: 'explosion',
            pos: { ...m.pos },
            radius: 2.8,
            color: '#a855f7',
            duration: 0.4,
          });
          pushFloatText(run, m.pos, 'PINBALL SLAM -180!!', '#a855f7');
          damageMob(run, m, 180, 'rogue');
          if (dist(m.pos, run.boss.pos) <= 2.8 + run.boss.radius) damageBoss(run, 120, 'rogue');
        }
      }
      m.pos = clampArenaPos(m.pos);
    }
    if (m.shovedByRogueTimer > 0) m.shovedByRogueTimer = Math.max(0, m.shovedByRogueTimer - rawDt);

    if (m.hp <= 0) {
      run.mobs.splice(i, 1);
      continue;
    }
    if (m.frozenTimer > 0 || m.stunTimer > 0) continue;

    // Mob Target Selection
    let goalPos: Vec2 | null = null;
    let attackHero: HeroState | null = null;
    let attackFriendly = run.friendlies.find((f) => dist(m.pos, f.pos) <= 2.1) ?? null;

    if (m.tauntedTimer > 0) {
      const tank = getHero(run, 'tank');
      if (tank.alive) {
        attackHero = tank;
        goalPos = tank.pos;
        attackFriendly = null;
      }
    } else if (m.archetype === 'ring_breaker') {
      const playerRing: ControlRing | null = run.rings.find((r) => r.owner === 'player') ?? null;
      const contestingHero =
        run.heroes.find((h) => h.alive && dist(m.pos, h.pos) <= m.radius + h.radius + 1.8) ?? null;
      if (contestingHero) {
        attackHero = contestingHero;
        goalPos = contestingHero.pos;
      } else if (playerRing) {
        goalPos = playerRing.pos;
        if (dist(m.pos, playerRing.pos) <= playerRing.radius * 0.7) {
          // Hold inside player ring to drain it!
          goalPos = null;
        }
      } else {
        // No player-owned ring to drain -> march on nearest living hero!
        const nearestHero =
          run.heroes
            .filter((h) => h.alive)
            .sort((a, b) => dist(m.pos, a.pos) - dist(m.pos, b.pos))[0] ?? null;
        if (nearestHero) {
          attackHero = nearestHero;
          goalPos = nearestHero.pos;
        }
      }
    } else {
      // Swarmers & Volatile Bombers prioritize Sister Astra unless Tank intercepts!
      const healer = getHero(run, 'healer');
      const tank = getHero(run, 'tank');
      const prefer =
        tank.alive && dist(m.pos, tank.pos) <= 2.4
          ? tank
          : healer.alive
            ? healer
            : (run.heroes.find((h) => h.alive) ?? null);
      if (prefer) {
        attackHero = prefer;
        goalPos = prefer.pos;
      }
    }

    if (attackFriendly) {
      m.attackTimer -= rawDt;
      if (m.attackTimer <= 0) {
        m.attackTimer = 1.05;
        attackFriendly.hp -= m.damage;
        attackFriendly.hitFlash = 0.16;
      }
    } else if (attackHero && dist(m.pos, attackHero.pos) <= m.radius + attackHero.radius + 0.35) {
      if (m.archetype === 'volatile_bomber') {
        m.hp = 0;
        detonateVolatileBomber(run, m, false);
        run.mobs.splice(i, 1);
        continue;
      }
      m.attackTimer -= rawDt;
      if (m.attackTimer <= 0) {
        m.attackTimer = 1.1;
        damageHero(run, attackHero, m.damage, false, m);
      }
    } else if (goalPos) {
      const ang = Math.atan2(goalPos.y - m.pos.y, goalPos.x - m.pos.x);
      m.facing = ang;
      m.pos.x += Math.cos(ang) * m.moveSpeed * rawDt;
      m.pos.y += Math.sin(ang) * m.moveSpeed * rawDt;
      pushOutOfPillars(m.pos, m.radius, run.props, rawDt, goalPos, m.moveSpeed);
      m.pos = clampArenaPos(m.pos);
    }
  }
  if (run.phase !== 'playing') return;

  // 7. Step Friendly Socket-RTS Ring Troops (Scrap Boyz / Armored Bruisers!)
  for (let i = run.friendlies.length - 1; i >= 0; i--) {
    const f = run.friendlies[i];
    if (!f) continue;
    f.life -= rawDt;
    if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - rawDt);
    if (f.hp <= 0 || f.life <= 0) {
      if (f.explodesOnDeath && f.hp <= 0) {
        pushVfx(run, {
          kind: 'explosion',
          pos: { ...f.pos },
          radius: 2.8,
          color: '#facc15',
          duration: 0.4,
        });
        if (dist(f.pos, run.boss.pos) <= 2.8 + run.boss.radius) damageBoss(run, 110);
        for (const m of run.mobs) {
          if (m.hp > 0 && dist(f.pos, m.pos) <= 2.9) damageMob(run, m, 110);
        }
      }
      run.friendlies.splice(i, 1);
      continue;
    }

    const nearest = findNearestEnemy(run, f.pos, 26);
    if (nearest) {
      const targetRad = nearest.isBoss ? run.boss.radius : (nearest.mob?.radius ?? 0.6);
      const d = dist(f.pos, nearest.pos);
      f.facing = Math.atan2(nearest.pos.y - f.pos.y, nearest.pos.x - f.pos.x);
      if (d > f.radius + targetRad + 0.35) {
        f.pos.x += Math.cos(f.facing) * f.moveSpeed * rawDt;
        f.pos.y += Math.sin(f.facing) * f.moveSpeed * rawDt;
        pushOutOfPillars(f.pos, f.radius, run.props, rawDt, nearest.pos, f.moveSpeed);
        f.pos = clampArenaPos(f.pos);
      } else {
        f.attackTimer -= rawDt;
        if (f.attackTimer <= 0) {
          f.attackTimer = 0.85;
          const dmg = Math.round(f.damage * run.partyDmgMult);
          if (nearest.isBoss) damageBoss(run, dmg);
          else if (nearest.mob) damageMob(run, nearest.mob, dmg);
        }
      }
    }
  }
  if (run.phase !== 'playing') return;

  // 8. Step Telegraphs & Persistent Pools (Acid / Burn Zones)
  for (let i = run.telegraphs.length - 1; i >= 0; i--) {
    const t: ArenaTelegraph | undefined = run.telegraphs[i];
    if (!t) continue;
    t.age += rawDt;

    // Stack Meteor circle tracks its target hero live!
    if (t.kind === 'stack_circle' && t.targetHeroId) {
      const th = getHero(run, t.targetHeroId);
      if (th.alive) {
        t.pos.x = th.pos.x;
        t.pos.y = th.pos.y;
      }
    }

    if (t.kind === 'acid_pool' || t.kind === 'burn_zone') {
      t.tickTimer = (t.tickTimer ?? 0.45) - rawDt;
      if (t.tickTimer <= 0) {
        t.tickTimer = 0.5;
        if (t.kind === 'acid_pool') {
          for (const h of run.heroes) {
            if (h.alive && dist(h.pos, t.pos) <= t.radius) {
              h.acidTimer = 0.6;
              damageHero(run, h, t.damage, false);
            }
          }
        } else {
          if (dist(run.boss.pos, t.pos) <= t.radius + run.boss.radius)
            damageBoss(run, t.damage, 'wizard');
          for (const m of run.mobs) {
            if (m.hp > 0 && dist(m.pos, t.pos) <= t.radius) damageMob(run, m, t.damage, 'wizard');
          }
        }
      }
      if (t.age >= t.duration) run.telegraphs.splice(i, 1);
      continue;
    }

    if (t.age >= t.duration) {
      if (t.team === 'enemy' && t.damage > 0) {
        if (t.kind === 'circle') {
          pushVfx(run, {
            kind: 'explosion',
            pos: { ...t.pos },
            radius: t.radius,
            color: t.color,
            duration: 0.35,
          });
          for (const h of run.heroes) {
            if (h.alive && dist(h.pos, t.pos) <= t.radius) damageHero(run, h, t.damage, true);
          }
          for (const f of run.friendlies) {
            if (dist(f.pos, t.pos) <= t.radius) {
              f.hp -= Math.round(t.damage * 0.65);
              f.hitFlash = 0.16;
            }
          }
          if (t.leaveAcid) {
            run.telegraphs.push({
              id: run.nextId++,
              team: 'enemy',
              kind: 'acid_pool',
              pos: { ...t.pos },
              radius: t.radius * 0.9,
              damage: 14,
              color: '#84cc16',
              age: 0,
              duration: 7.5,
              tickTimer: 0.5,
            });
          }
        } else if (t.kind === 'cone' && t.angle !== undefined && t.coneHalfAngle !== undefined) {
          for (const h of run.heroes) {
            if (!h.alive) continue;
            const d = dist(t.pos, h.pos);
            const ang = Math.atan2(h.pos.y - t.pos.y, h.pos.x - t.pos.x);
            if (d <= t.radius && Math.abs(angleDiff(ang, t.angle)) <= t.coneHalfAngle) {
              damageHero(run, h, t.damage, true);
            }
          }
          for (const f of run.friendlies) {
            const d = dist(t.pos, f.pos);
            const ang = Math.atan2(f.pos.y - t.pos.y, f.pos.x - t.pos.x);
            if (d <= t.radius && Math.abs(angleDiff(ang, t.angle)) <= t.coneHalfAngle) {
              f.hp -= Math.round(t.damage * 0.65);
              f.hitFlash = 0.16;
            }
          }
        } else if (t.kind === 'donut' && t.innerRadius !== undefined) {
          pushShake(run, 10);
          pushVfx(run, {
            kind: 'ring_burst',
            pos: { ...t.pos },
            radius: t.radius,
            color: t.color,
            duration: 0.45,
          });
          for (const h of run.heroes) {
            if (!h.alive) continue;
            const d = dist(t.pos, h.pos);
            if (d >= t.innerRadius && d <= t.radius) {
              damageHero(run, h, t.damage, true);
            }
          }
          for (const f of run.friendlies) {
            const d = dist(t.pos, f.pos);
            if (d >= t.innerRadius && d <= t.radius) f.hp -= Math.round(t.damage * 0.55);
          }
        } else if (t.kind === 'band' && t.bandXMin !== undefined && t.bandXMax !== undefined) {
          pushShake(run, 9);
          for (const h of run.heroes) {
            if (h.alive && h.pos.x >= t.bandXMin && h.pos.x <= t.bandXMax) {
              damageHero(run, h, t.damage, true);
            }
          }
          for (const f of run.friendlies) {
            if (f.pos.x >= t.bandXMin && f.pos.x <= t.bandXMax) {
              f.hp -= Math.round(t.damage * 0.6);
            }
          }
        } else if (t.kind === 'stack_circle') {
          const soaked = run.heroes.filter((h) => h.alive && dist(t.pos, h.pos) <= t.radius);
          const count = Math.max(1, soaked.length);
          const perHeroDmg = Math.round(t.damage / count);
          pushShake(run, count >= (t.minStack ?? 2) ? 6 : 13);
          pushVfx(run, {
            kind: 'explosion',
            pos: { ...t.pos },
            radius: t.radius,
            color: '#facc15',
            duration: 0.45,
          });
          for (const h of soaked) {
            damageHero(run, h, perHeroDmg, true);
          }
          if (count >= (t.minStack ?? 2)) {
            pushFloatText(run, t.pos, `SPLIT x${count} (-${perHeroDmg})!`, '#4ade80');
          } else {
            pushFloatText(run, t.pos, `UNSTACKED -${perHeroDmg}!!`, '#ef4444');
          }
        } else if (t.kind === 'los_beam') {
          pushVfx(run, {
            kind: 'ring_burst',
            pos: { ...t.pos },
            radius: 18,
            color: '#c084fc',
            duration: 0.5,
          });
          for (const h of run.heroes) {
            if (!h.alive) continue;
            if (isBlockedByPillar(t.pos, h.pos, run.props)) {
              pushFloatText(run, h.pos, 'PILLAR BLOCKED!', '#4ade80');
            } else {
              damageHero(run, h, t.damage, true);
            }
          }
        }
      }
      run.telegraphs.splice(i, 1);
    }
  }
  if (run.phase !== 'playing') return;

  // 9. Step Pending Twin-Comet Impacts
  for (let i = run.pendingComets.length - 1; i >= 0; i--) {
    const c = run.pendingComets[i];
    if (!c) continue;
    c.delay -= rawDt;
    if (c.delay <= 0) {
      triggerMeteorImpact(run, c.pos, c.radius, c.damage);
      run.pendingComets.splice(i, 1);
    }
  }
  if (run.phase !== 'playing') return;

  // 10. Step Projectiles (Wizard Void-Bolts & Rail-Turret Plasma Bolts!)
  for (let i = run.projectiles.length - 1; i >= 0; i--) {
    if (run.phase !== 'playing') return;
    const pr = run.projectiles[i];
    if (!pr) continue;
    pr.age += rawDt;
    if (pr.age >= pr.life) {
      run.projectiles.splice(i, 1);
      continue;
    }
    pr.pos.x += pr.vel.x * rawDt;
    pr.pos.y += pr.vel.y * rawDt;

    let hit = false;
    let directHitMobId: number | null = null;
    if (pr.team === 'player') {
      const hitSet = pr.hitIds;
      const bossHitBefore = Boolean(hitSet?.includes(run.boss.id));
      const hitMainBoss =
        !bossHitBefore && run.boss.hp > 0 && dist(pr.pos, run.boss.pos) <= run.boss.radius + 0.4;
      const hitTwinBoss =
        !bossHitBefore &&
        run.boss.hp > 0 &&
        Boolean(run.boss.twin && dist(pr.pos, run.boss.twin.pos) <= run.boss.twin.radius + 0.4);
      if (hitMainBoss || hitTwinBoss) {
        if (pr.shredArmor) run.boss.armorShredTimer = Math.max(run.boss.armorShredTimer, 4.0);
        if (hitTwinBoss && run.boss.twin) run.boss.twin.hitFlash = 0.14;
        hitSet?.push(run.boss.id);
        damageBoss(run, pr.damage, pr.sourceHeroId);
        hit = true;
      }
      if (!hit || pr.pierce) {
        for (const m of run.mobs) {
          if (m.hp <= 0 || hitSet?.includes(m.id)) continue;
          if (dist(pr.pos, m.pos) <= m.radius + 0.45) {
            hitSet?.push(m.id);
            damageMob(run, m, pr.damage, pr.sourceHeroId);
            directHitMobId = m.id;
            hit = true;
            if (!pr.pierce) break;
          }
        }
      }
      if (hit && pr.splashRadius > 0) {
        for (const m of run.mobs) {
          if (m.hp > 0 && m.id !== directHitMobId && dist(pr.pos, m.pos) <= pr.splashRadius) {
            damageMob(run, m, Math.round(pr.damage * 0.45), pr.sourceHeroId);
          }
        }
      }
    }
    if (hit && !pr.pierce) run.projectiles.splice(i, 1);
  }

  // 11. Step 2.5D Physics Particles & Age VFX
  for (let i = run.particles.length - 1; i >= 0; i--) {
    const pt = run.particles[i];
    if (!pt) continue;
    pt.age += rawDt;
    if (pt.age >= pt.life) {
      run.particles.splice(i, 1);
      continue;
    }
    pt.x += pt.vx * rawDt;
    pt.y += pt.vy * rawDt;
    pt.z += pt.vz * rawDt;
    pt.vz -= 16 * rawDt;
    if (pt.z < 0) {
      pt.z = 0;
      pt.vz = Math.abs(pt.vz) * 0.38;
      pt.vx *= 0.65;
      pt.vy *= 0.65;
    }
  }

  for (let i = run.vfx.length - 1; i >= 0; i--) {
    const v = run.vfx[i];
    if (!v) continue;
    v.age += rawDt;
    if (v.age >= v.duration) run.vfx.splice(i, 1);
  }
}
