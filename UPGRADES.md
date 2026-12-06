# microrts: Upgrade Space

Upgrade pool and build archetypes for the **HQ Walker** roguelike loop
(updated 2026-12-06). The run itself is described in `GAME.md`. All names are
our own.

The player commands a human empire's mobile **HQ Walker**: hard-bitten and
militaristic, with mounted hull cannons, drop pods, orbital fire, conscript
waves, tanks, repair pods, and salvage crews. The tone is played straight, not
as satire.

## Layers

Builds come from combining layers across your HQ Walker's pads and run-wide
rules, not from any single pick.

| Layer            | What it is                                                                                | Roguelike parallel                       |
| ---------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------- |
| **Weapon pads**  | Auto-firing turrets mounted on the HQ Walker's weapon slots (travel with you).            | FTL ship weapons                         |
| **General pads** | Modules mounted on the HQ Walker; each grants one active ability on the bottom bar.       | FTL systems, Slay the Spire cards        |
| **Refits**       | Stackable upgrades to one mounted Weapon or General pad (about 3 slots per module).       | Card upgrades, Dungeon Clawler materials |
| **Edicts**       | Run-wide rules that reward a playstyle; the build-defining layer. Each is unique.         | Balatro jokers, Slay the Spire relics    |
| **Mandates**     | Event-only trade-offs: a strong bonus paired with a real cost.                            | Slay the Spire curses, Balatro stakes    |

### Hooks

Edicts and Refits key off shared hooks so layers combine cleanly:
unit count per type, unit deaths, kills, abilities cast, charges stored,
objectives salvaged, Ore salvaged/spent, threat level, HQ Walker hull HP,
static defenses left behind, and unit tags (`bio`, `mech`, `light`, `armoured`,
`air`).

Some Refits **convert tags** (for example turning a `bio` squad `mech`), making
a whole set of Edicts and Drone repairs apply to a module they didn't before.

## Example Modules

### Weapon Pads (mounted on the HQ Walker)

| Weapon             | Role                                                            |
| ------------------ | --------------------------------------------------------------- |
| **Autocannon**     | Starter rapid-fire gun; shreds light enemies approaching close. |
| **Siege Mortar**   | Slow, long-range splash shell; clears clumped swarms ahead.     |
| **Rail Lance**     | Piercing beam that melts armoured elites and bosses.            |
| **Flak Battery**   | Wide burst that dominates air raiders and dense swarms.         |

### General Pads (each adds an ability to the bottom bar)

| Category       | Module                | Tags           | Bar Ability (Free Cooldown, 1–2 Charges, Active Cap)                           |
| -------------- | --------------------- | -------------- | ------------------------------------------------------------------------------ |
| Unit Drop      | **Trooper** (starter) | bio, light     | Drop a cheap rifle squad that holds wherever you drop it.                      |
| Unit Drop      | **Shotgun**           | bio, armoured  | Drop a short-range armoured squad that holds tight chokepoints.                |
| Unit Drop      | **Tank**              | mech, armoured | Deploy a slow heavy artillery tank firing long-range splash.                   |
| Unit Drop      | **Gunship**           | mech, air      | Launch a fast air raider that sweeps the arena and ignores terrain.            |
| Unit Drop      | **Medic**             | bio            | Deploy a field medic that heals nearby bio units (not mech).                   |
| Unit Drop      | **Drone**             | mech           | Deploy a repair drone that fixes mech units, static defenses, and HQ hull (hull heal capped per arena). |
| Unit Drop      | **Spotter**           | bio            | Deploy a spotter: strikes cast near them recharge faster & kills boost morale.                          |
| Static Defense | **Bunker Turret**     | mech, armoured | Drop a stationary gun turret (stays planted; left behind when you leave).                               |
| Utility        | **Repair Pod**        | mech           | Repairs HQ Walker hull over time (capped uses/HP per arena so you can't stall to 100%).                 |
| Fleet Asset    | **Orbital Strike** (starter) | —       | Call down a focused high-damage orbital beam on the tapped target.                                      |
| Fleet Asset    | **Barrage**           | —              | Carpet-bomb a wide lane of the arena.                                          |

## Builds

Each build lists its core pieces, then the "broken" version: the payoff when a
lucky run lines everything up.

### Human Wave (swarm)

- _Trooper_ pad, plus **Mass Conscription** (Refit: Trooper cooldown −40% and
  +2 cap, −30% health), **Strength in Numbers** (Edict: +2% damage per other
  Trooper on screen) and **Overflow Bays** (Edict: +4 active cap to all unit
  pads).
- Broken: **Martyr Protocol** (Edict), where every N friendly deaths (e.g., 5)
  adds a free **Orbital Strike** charge (up to its charge cap). Losses fuel
  strikes, strikes clear the arena, and the wave never stops.

### Orbital Supremacy (ability caster)

- _Orbital Strike_, _Barrage_, _Spotter_, plus **Fire Mission Priority**
  (Edict: all bar cooldowns −25%), **Spotters' Bounty** (Edict: kills by
  strikes refund 2s of cooldown), and **Extended Capacitors** (Refit: +1
  stored charge).
- Broken: cooldown refunds outpace cooldowns, firing orbital beams nonstop
  while the HQ Walker strolls through ash.

### Rolling Fortress (HQ hull + static stops)

- Dual heavy **Weapon pads** (_Siege Mortar_ + _Rail Lance_), _Bunker Turret_,
  _Repair Pod_, _Drone_, plus **Interlocking Fire** (Edict: +15% damage per
  friendly turret or Weapon pad in range) and **Salvage Scuttling** (Edict:
  static defenses detonate for heavy splash damage when destroyed or when the HQ
  Walker leaves).
- Turns gimmick arenas into impenetrable castles and turns every abandoned or
  overrun turret into a parting bomb.

### Armoured Spearhead (elite few)

- _Tank_ pad, plus **Ace Crews** (Edict: +40% to all stats while a unit pad has
  2 or fewer active units), **Ablative Plating** (Refit) and **Battlefield
  Promotion** (Edict: units gain a permanent rank for each kill).
- The opposite of Human Wave: a couple of nigh-unkillable Tanks holding the
  far derelicts on their own.

### Salvage Baron (greed engine)

- **Salvage Rigs** (Edict: Ore Extractors mine 50% faster), **Overdrive Servos**
  (Edict: HQ Walker marches 25% faster through every sector) and **War
  Profiteer** (Edict: +1% damage per 10 Ore in the bank).
- Broken: fuel fills in seconds, every extra derelict goes straight to the
  bank, and the bank itself becomes firepower, so you stay for every derelict
  and the waves can't keep up.

### Iron Flesh (tag conversion)

- **Cybernetic Augmentation** (Refit: turns a `bio` unit pad into `mech`) on
  _Troopers_, paired with _Drones_ and mech-tag Edicts.
- Cheap Troopers become self-repairing cyborgs that scale with mech synergies
  and hold the frontline alongside Drones that also patch up your HQ Walker's
  hull.

### Propaganda Machine (momentum)

- **Victory Broadcast** (Edict: every 10 kills grants all units and HQ weapons
  +20% damage for 8 seconds, stacking), **Commendation Medals** (Edict: each
  pad's kills over the whole run add +1% damage permanently), and _Spotter_.
- Scales across the whole run like Balatro's growing jokers: your veteran
  Trooper bay in Act 3 shreds elites on its own.

## Mandates (event-only)

- **Penal Battalion:** free Troopers drop every 20 seconds, but they explode on
  death (hurting nearby allies too). Great for Human Wave, dangerous when
  they're holding a derelict next to your other units.
- **Stripped Bulkheads:** +1 General pad slot on the HQ Walker, but −25% max
  hull HP.
- **Emergency Requisition:** gain a rare Edict now, but the next Shop fork is
  closed.
- **Forced March:** all Ore Extractors pay 50% more Ore, but enemy waves are
  25% larger.

## Guardrails

- **Offer weighting:** weight offers slightly toward tags and pad modules you
  currently have mounted on the HQ Walker, while keeping wildcards so you can
  pivot.
- **Fixed chassis slots** create real build tension: mounting a new General or
  Weapon pad eventually means replacing an older one, keeping the bottom bar
  clean (at most ~4 buttons) on a phone screen.
- **Boss twists each strain a different archetype:** one jams orbital strikes,
  one caps single-hit damage (blunting Tanks & Rail Lances), one surrounds the
  HQ Walker from all 4 sides, one spawns periodic chip-damage hazards (straining
  swarms). Act Bosses block the exit until defeated; fuel-raising twists belong
  to Elite arenas instead.
- **Edicts are unique per run; Refits stack.** That keeps the Edict layer
  distinctive.
- **Charge caps bound free casts.** Effects that grant charges (Martyr
  Protocol, Extended Capacitors) can't push an ability past its charge cap, so
  free-cast builds stay strong without running away.
