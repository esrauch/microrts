# microrts: Upgrade Space

Upgrade pool and build archetypes for the **HQ Walker** roguelike loop
(updated 2026-12-06). The run itself is described in `GAME.md`. All names are
our own.

The player commands a human empire's mobile **HQ Walker**: hard-bitten and
militaristic, with mounted hull cannons, drop pods, orbital fire, conscript
waves, tanks, repair pods, and Overcharge requisition. The tone is played
straight, not as satire.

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
unit count per type, unit deaths, kills, abilities cast, **Overcharges**
triggered, Ore harvested/spent, HQ Walker hull HP, static defenses left behind,
and unit tags (`bio`, `mech`, `light`, `armoured`, `air`).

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

| Category        | Module                   | Tags           | Bar Ability (Free Cooldown + Cap; Spend Ore to Overcharge)                     |
| --------------- | ------------------------ | -------------- | ------------------------------------------------------------------------------ |
| Unit Drop       | **Trooper** (starter)    | bio, light     | Drop a cheap rifle squad that pushes north (or patrols during halts).          |
| Unit Drop       | **Shotgun**              | bio, armoured  | Drop a short-range armoured squad that holds tight chokepoints.                |
| Unit Drop       | **Tank**                 | mech, armoured | Deploy a slow heavy artillery tank firing long-range splash.                   |
| Unit Drop       | **Gunship**              | mech, air      | Launch a fast air raider that sweeps ahead and ignores terrain.                |
| Unit Drop       | **Medic**                | bio            | Deploy a field medic that heals nearby bio units (not mech).                   |
| Unit Drop       | **Drone**                | mech           | Deploy a repair drone that fixes mech units, static defenses, and HQ hull.     |
| Unit Drop       | **Spotter**              | bio            | Deploy a spotter: strikes cast near them recharge faster & kills boost morale. |
| Static Defense  | **Bunker Turret**        | mech, armoured | Drop a stationary gun turret (stays planted; left behind as you march).        |
| Economy         | **Harvester**            | mech           | Drop a mining rig on an Ore vein; mines until depleted or left behind.         |
| Utility         | **Repair Pod**           | mech           | Slowly repairs HQ Walker hull over time; Overcharge with Ore for fast repair.  |
| Fleet Asset     | **Orbital Strike**       | —              | Call down a focused high-damage orbital beam on the tapped target.             |
| Fleet Asset     | **Barrage**              | —              | Carpet-bomb a wide lane ahead of the HQ Walker.                                |

## Builds

Each build lists its core pieces, then the "broken" version: the payoff when a
lucky run lines everything up.

### Human Wave (swarm)

- _Trooper_ pad, plus **Mass Conscription** (Refit: Trooper cooldown −40% and
  +2 cap, −30% health), **Strength in Numbers** (Edict: +2% damage per other
  Trooper on screen) and **Overflow Bays** (Edict: +4 active cap to all unit
  pads).
- Broken: **Martyr Protocol** (Edict), where each friendly death charges an
  free **Orbital Strike**. Losses fuel strikes, strikes clear the road ahead,
  and the wave never stops.

### Orbital Supremacy (ability caster)

- _Orbital Strike_, _Barrage_, _Spotter_, plus **Fire Mission Priority**
  (Edict: all bar cooldowns −25%), **Spotters' Bounty** (Edict: kills by
  strikes refund 2s of cooldown), and **Overcharged Capacitors** (Refit: +1
  stored charge).
- Broken: cooldown refunds outpace cooldowns, firing orbital beams nonstop
  while the HQ Walker strolls through ash.

### Rolling Fortress (HQ hull + static stops)

- Dual heavy **Weapon pads** (_Siege Mortar_ + _Rail Lance_), _Bunker Turret_,
  _Repair Pod_, _Drone_, plus **Interlocking Fire** (Edict: +15% damage per
  friendly turret or Weapon pad in range) and **Salvage Scuttling** (Edict:
  static defenses left behind as you scroll off-screen detonate and refund Ore).
- Turns halted gimmick stops into impenetrable castles and makes leaving
  turrets behind profitable instead of wasteful.

### Armoured Spearhead (elite few)

- _Tank_ pad, plus **Ace Crews** (Edict: +40% to all stats while a unit pad has
  2 or fewer active units), **Ablative Plating** (Refit) and **Battlefield
  Promotion** (Edict: units gain a permanent rank for each kill).
- The opposite of Human Wave: a couple of nigh-unkillable Tanks flattening the
  road ahead of the HQ Walker.

### Overcharge Baron (Ore engine)

- _Harvester_ pad + **Deep Bore** (Refit: Harvesters mine 50% faster before
  scrolling off) + **Emergency Funding** (Edict: Overcharging any ability costs
  35% less Ore) + **Combat Requisition** (Edict: Overcharging a pad grants it
  +40% damage/fire rate for 8 seconds).
- Turns Ore from a shop-only savings account into live combat fuel — spamming
  Overcharged Tanks, Strikes, and rapid Repair Pods on demand.

### Iron Flesh (tag conversion)

- **Cybernetic Augmentation** (Refit: turns a `bio` unit pad into `mech`) on
  _Troopers_, paired with _Drones_ and mech-tag Edicts.
- Cheap Troopers become self-repairing cyborgs that scale with mech synergies
  and repair your HQ Walker's frontline.

### Propaganda Machine (momentum)

- **Victory Broadcast** (Edict: every 10 kills grants all units and HQ weapons
  +20% damage for 8 seconds, stacking), **Commendation Medals** (Edict: each
  pad's kills over the whole run add +1% damage permanently), and _Spotter_.
- Scales across the whole run like Balatro's growing jokers: your veteran
  Trooper bay in Act 3 shreds elites on its own.

## Mandates (event-only)

- **Penal Battalion:** free Troopers drop every 20 seconds, but they explode on
  death (hurting nearby allies too). Great for Human Wave, dangerous for
  tight escorts.
- **Stripped Bulkheads:** +1 General pad slot on the HQ Walker, but −25% max
  hull HP.
- **Emergency Requisition:** gain a rare Edict now, but the next Shop fork is
  closed.

## Guardrails

- **Offer weighting:** weight offers slightly toward tags and pad modules you
  currently have mounted on the HQ Walker, while keeping wildcards so you can
  pivot.
- **Fixed chassis slots** create real build tension: mounting a new General or
  Weapon pad eventually means replacing an older one, keeping the bottom bar
  clean (at most ~4 buttons) on a phone screen.
- **Boss twists each strain a different archetype:** one jams orbital strikes,
  one caps single-hit damage (blunting Tanks & Rail Lances), one surrounds the
  halted HQ Walker from all 4 sides, one taxes Overcharge.
- **Edicts are unique per run; Refits stack.** That keeps the Edict layer
  distinctive.
