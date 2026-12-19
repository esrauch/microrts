/**
 * Master Action Bar 8-Skill Specs, 12 Transformative Roguelike Relics,
 * and 3 Field Forge Upgrades for IRON VANGUARD.
 */
import type {
  ForgeUpgradeId,
  ForgeUpgradeSpec,
  RelicId,
  RelicSpec,
  SkillId,
  SkillSpec,
} from './raid_types';

export const MASTER_SKILLS: readonly SkillSpec[] = [
  {
    id: 'war_cry',
    heroId: 'tank',
    hotkey: 'Q',
    name: 'WAR CRY',
    shortName: 'TAUNT',
    color: '#f97316',
    baseCd: 9,
    targeted: 'instant',
    radius: 9.5,
    description: 'Pulls Boss & nearby trash mobs onto Grimgor for 4.5s.',
  },
  {
    id: 'iron_bulwark',
    heroId: 'tank',
    hotkey: 'W',
    name: 'BULWARK',
    shortName: '+ARMOR',
    color: '#f97316',
    baseCd: 12,
    targeted: 'instant',
    radius: 2.0,
    description: '+75% Damage Reduction & Knockback Immunity for 4.2s.',
  },
  {
    id: 'nova_mend',
    heroId: 'healer',
    hotkey: 'E',
    name: 'NOVA MEND',
    shortName: 'AOE HEAL',
    color: '#4ade80',
    baseCd: 14,
    targeted: 'instant',
    radius: 24,
    description: 'Burst heals & shields ALL 4 heroes + nearby War-Gate allies.',
  },
  {
    id: 'bio_reboot',
    heroId: 'healer',
    hotkey: 'R',
    name: 'REBOOT',
    shortName: 'REZ/PURGE',
    color: '#4ade80',
    baseCd: 36,
    targeted: 'instant',
    radius: 24,
    description: 'Revives a fallen hero (36s CD) — OR purges Webs/Bombs if all live (10s CD).',
  },
  {
    id: 'stasis_nova',
    heroId: 'wizard',
    hotkey: 'A',
    name: 'STASIS',
    shortName: 'FREEZE/INT',
    color: '#a855f7',
    baseCd: 13,
    targeted: 'instant',
    radius: 5.5,
    description: 'Freezes nearby adds (3.5s) & INTERRUPTS Boss cast bars (+35% dmg taken!).',
  },
  {
    id: 'meteor_rift',
    heroId: 'wizard',
    hotkey: 'S',
    name: 'METEOR',
    shortName: 'TAP→AOE',
    color: '#a855f7',
    baseCd: 11,
    targeted: 'ground_aoe',
    radius: 3.4,
    description: 'Tap then click ground (or double-tap) to drop a meteor & detonate Plasma Coils!',
  },
  {
    id: 'phase_mark',
    heroId: 'rogue',
    hotkey: 'D',
    name: 'EXPOSE',
    shortName: 'BLINK+50%',
    color: '#38bdf8',
    baseCd: 10,
    targeted: 'instant',
    radius: 2.2,
    description: 'Blinks behind Boss/target & marks EXPOSED (+50% dmg from ALL heroes & minions!).',
  },
  {
    id: 'grav_shove',
    heroId: 'rogue',
    hotkey: 'F',
    name: 'SHOVE',
    shortName: 'TAP→PUSH',
    color: '#38bdf8',
    baseCd: 9,
    targeted: 'cone',
    radius: 6.2,
    description: 'Tap then aim (or double-tap to peel Healer) to blast mobs into Coils & Pillars!',
  },
] as const;

export const SKILL_MAP: Record<SkillId, SkillSpec> = Object.fromEntries(
  MASTER_SKILLS.map((s) => [s.id, s]),
) as Record<SkillId, SkillSpec>;

export const RAID_RELICS: readonly RelicSpec[] = [
  {
    id: 'spiked_war_horn',
    name: 'SPIKED WAR-HORN',
    tag: 'vanguard',
    color: '#f97316',
    summary: '[Q] War Cry also grants ALL 4 heroes a 22% Max-HP Barrier for 4s.',
  },
  {
    id: 'ironclad_thorns',
    name: 'IRONCLAD THORNS',
    tag: 'vanguard',
    color: '#f97316',
    summary: 'While [W] Bulwark is active, Grimgor reflects 150% of blocked damage back!',
  },
  {
    id: 'overheal_arc_coil',
    name: 'OVERHEAL ARC-COIL',
    tag: 'aegis',
    color: '#4ade80',
    summary: 'Excess healing from Sister Astra arcs as 65-dmg chain lightning to nearby enemies.',
  },
  {
    id: 'phoenix_defib_core',
    name: 'PHOENIX DEFIB CORE',
    tag: 'aegis',
    color: '#4ade80',
    summary: 'First time each hero hits 0 HP per boss, they auto-revive at 50% HP in a shockwave!',
  },
  {
    id: 'drop_pod_overdrive',
    name: 'DROP-POD OVERDRIVE',
    tag: 'swarm',
    color: '#facc15',
    summary: 'War-Gate Rings capture 2x faster & spawn Armored Bruisers that explode on death!',
  },
  {
    id: 'banner_of_da_swarm',
    name: 'BANNER OF DA SWARM',
    tag: 'swarm',
    color: '#facc15',
    summary:
      'Each alive friendly Ring unit grants your party +6% Attack & Cooldown Haste (max 36%).',
  },
  {
    id: 'twin_barrel_socket',
    name: 'TWIN-BARREL SOCKET',
    tag: 'swarm',
    color: '#facc15',
    summary: 'Rail-Turret Rings fire twin piercing bolts & shred Boss Armor (-20% DR).',
  },
  {
    id: 'chrono_siphon_lens',
    name: 'CHRONO-SIPHON LENS',
    tag: 'overclock',
    color: '#38bdf8',
    summary:
      'Interrupting a Boss cast with [A] Stasis Nova cuts ALL 8 Master Bar cooldowns by 50%!',
  },
  {
    id: 'phase_capacitor',
    name: 'PHASE CAPACITOR',
    tag: 'overclock',
    color: '#38bdf8',
    summary: 'While any hero stands in a Control Ring, ALL Master Bar cooldowns tick 35% faster.',
  },
  {
    id: 'pinball_reactor',
    name: 'PINBALL REACTOR',
    tag: 'void_burn',
    color: '#a855f7',
    summary:
      'Mobs shoved by [F] Grav-Shove into Pillars, Coils, or Walls explode for 180 dmg & stun!',
  },
  {
    id: 'vampiric_expose',
    name: 'VAMPIRIC EXPOSE',
    tag: 'void_burn',
    color: '#a855f7',
    summary: 'Attacks against [D] EXPOSED targets heal the attacker for 18% of damage dealt.',
  },
  {
    id: 'twin_comet_rift',
    name: 'TWIN-COMET RIFT',
    tag: 'void_burn',
    color: '#a855f7',
    summary: '[S] Meteor Rift drops a 2nd comet 0.6s later (60% dmg) & leaves a 4s burning rift!',
  },
] as const;

export const RELIC_MAP: Record<RelicId, RelicSpec> = Object.fromEntries(
  RAID_RELICS.map((r) => [r.id, r]),
) as Record<RelicId, RelicSpec>;

export const FORGE_UPGRADES: readonly ForgeUpgradeSpec[] = [
  {
    id: 'temper_weapons',
    name: 'TEMPER WEAPONS',
    color: '#facc15',
    summary: '+18% Party Attack Damage & Healing Power for the rest of the run.',
  },
  {
    id: 'plasteel_plating',
    name: 'PLASTEEL PLATING',
    color: '#4ade80',
    summary: '+22% Max HP for all 4 heroes.',
  },
  {
    id: 'cursed_overclock',
    name: 'CURSED OVERCLOCK',
    color: '#f472b6',
    summary: '-20% ALL Master Bar Cooldowns, but Bosses start with +15% HP (high-risk!).',
  },
] as const;

export const FORGE_MAP: Record<ForgeUpgradeId, ForgeUpgradeSpec> = Object.fromEntries(
  FORGE_UPGRADES.map((f) => [f.id, f]),
) as Record<ForgeUpgradeId, ForgeUpgradeSpec>;
