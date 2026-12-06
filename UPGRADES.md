# microrts: Upgrade Space

Upgrade pool and build archetypes for the **HQ Walker**'s endless climb
(updated 2026-12-06 for the action redesign). The climb itself is described in
`GAME.md`. All names are our own.

The player commands a human empire's mobile **HQ Walker**: hard-bitten and
militaristic, with mounted hull cannons, artillery, missile racks, conscript
squads, tanks and repair crews. The tone is played straight, not as satire.

## Layers

Builds come from combining layers across your HQ Walker's mounts and run-wide
rules, not from any single pick. Upgrades come from the free pick of 3 and the
shop at each checkpoint.

| Layer           | What it is                                                                                  | Roguelike parallel                       |
| --------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------- |
| **Weapon pads** | Self-aiming weapons on the HQ Walker's mounts: auto-turrets, artillery and missile pads.    | FTL ship weapons                         |
| **Unit pads**   | Each fields one unit or small squad that pushes up the screen; you can give it one command. | Slay the Spire cards, roguelike allies   |
| **Refits**      | Stackable upgrades to one mounted pad (about 3 per pad).                                    | Card upgrades, Dungeon Clawler materials |
| **Edicts**      | Run-wide rules that reward a playstyle; the build-defining layer. Each is unique.           | Balatro jokers, Slay the Spire relics    |
| **Mandates**    | Trade-offs: a strong bonus paired with a real cost (where they're offered is still open).   | Slay the Spire curses, Balatro stakes    |

### Hooks

Edicts and Refits key off shared hooks so layers combine cleanly: unit count
per pad, unit deaths, kills, priority targets killed, weapons fired, charges
stored, squad rank, altitude and checkpoints passed, Ore gained, spent and
burned, time stalled, HQ Walker hull HP, static defenses left behind, and unit
tags (`bio`, `mech`, `light`, `armoured`, `air`).

Some Refits **convert tags** (for example turning a `bio` squad `mech`), making
a whole set of Edicts and Drone repairs apply to a pad they didn't before.

## Example Pads

### Weapon pads (mounted on the HQ Walker)

Weapons aim themselves. Auto-turrets fire continuously and need no button;
artillery and missile pads each take one of the **4 fire buttons**. Some
weapons fire only within the arc of the mount they're on; others fire in any
direction (shown when installing). The arcs below are a first proposal.

| Weapon                       | Type        | Arc       | Role                                                                     |
| ---------------------------- | ----------- | --------- | ------------------------------------------------------------------------ |
| **Autocannon** (starter)     | Auto-turret | Mount arc | Continuous short-range fire; shreds light enemies closing in.            |
| **Flak Battery**             | Auto-turret | Any       | Wide continuous bursts; dominates air raiders and dense swarms.          |
| **Siege Mortar**             | Artillery   | Mount arc | Slow, long-range splash shell; hold it for the clump at a choke.         |
| **Rail Lance**               | Artillery   | Mount arc | Piercing beam on the priority target; melts armoured elites and shields. |
| **Strike Missile** (starter) | Missile     | Any       | Aimed at a spot like the Orbital Strike: a focused high-damage hit.      |
| **Barrage Rack**             | Missile     | Any       | Carpet-bombs a wide lane ahead; clears a blocked road.                   |

### Unit pads (each fields one squad)

Squads push up the screen on simple AI and fight what's in front of them. Tap a
squad's portrait, then the screen, to give it one command. Squads that survive
to a checkpoint board, gain a rank, and carry over.

| Unit pad              | Tags           | Squad                                                                                       |
| --------------------- | -------------- | ------------------------------------------------------------------------------------------- |
| **Trooper** (starter) | bio, light     | A cheap rifle squad; the default answer to a blocked road.                                  |
| **Shotgun**           | bio, armoured  | A short-range armoured squad that holds a flank against ambushes.                           |
| **Tank**              | mech, armoured | A slow heavy tank firing long-range splash; a single unit, not a squad.                     |
| **Gunship**           | mech, air      | A fast air raider that ignores terrain; ideal for one-command flanking.                     |
| **Medic**             | bio            | Heals nearby bio units (not mech).                                                          |
| **Drone**             | mech           | Repairs mech units, static defenses and the HQ hull (hull heal capped between checkpoints). |
| **Spotter**           | bio            | Weapons and missiles hitting near the Spotter recharge faster.                              |

### Support pads (take a fire button)

| Pad               | Tags           | Use                                                                                |
| ----------------- | -------------- | ---------------------------------------------------------------------------------- |
| **Bunker Turret** | mech, armoured | Drop a stationary turret; it stays where dropped and is left behind as you climb.  |
| **Repair Pod**    | mech           | Repairs hull over time (capped between checkpoints, so you can't wait out damage). |

## Builds

Each build lists its core pieces, then the "broken" version: the payoff when a
lucky run lines everything up.

### Human Wave (swarm)

- _Trooper_ pad, plus **Mass Conscription** (Refit: Trooper cooldown −40% and
  +2 squad size, −30% health), **Strength in Numbers** (Edict: +2% damage per
  other Trooper on screen) and **Overflow Bays** (Edict: +2 squad size on all
  unit pads).
- Broken: **Martyr Protocol** (Edict), where every 5 friendly deaths add a free
  missile charge (up to its charge cap). Losses fuel missiles, missiles clear
  the road, and the wave never stalls.

### Artillery Doctrine (timing)

- _Siege Mortar_, _Rail Lance_, _Strike Missile_ and _Spotter_, plus **Fire
  Mission Priority** (Edict: fire-button cooldowns −25%), **Spotters' Bounty**
  (Edict: killing a priority target refunds 2s of cooldown on every fire
  button) and **Extended Capacitors** (Refit: +1 stored charge).
- Broken: refunds outpace cooldowns, and every wall ahead is shelled flat
  before the HQ Walker reaches it.

### Rolling Fortress (turrets)

- _Autocannon_ and _Flak Battery_ on every mount, _Bunker Turret_, _Repair
  Pod_ and _Drone_, plus **Interlocking Fire** (Edict: +15% damage per friendly
  turret in range) and **Salvage Scuttling** (Edict: static defenses detonate
  for heavy splash when destroyed or left behind).
- Broken: a walking fortress that never stalls, leaving a trail of exploding
  bunkers behind it.

### Armoured Spearhead (elite few)

- _Tank_ pad, plus **Ace Crews** (Edict: +40% to all stats while a unit pad has
  2 or fewer active units), **Ablative Plating** (Refit) and **Battlefield
  Promotion** (Edict: units gain a rank for each 10 kills, on top of checkpoint
  ranks).
- The opposite of Human Wave: a couple of high-rank Tanks you keep alive with
  well-timed commands, clearing the road on their own.

### Overdrive (momentum economy)

- **Overdrive Servos** (Edict: the HQ Walker crawls 25% faster), **Lean Burn**
  (Edict: Ore burns 30% slower) and **War Profiteer** (Edict: +1% damage per 10
  Ore banked).
- Broken: you almost never stall, the bank keeps swelling, and the bank itself
  becomes firepower, so the climb speeds up instead of grinding down.

### Iron Flesh (tag conversion)

- **Cybernetic Augmentation** (Refit: turns a `bio` unit pad into `mech`) on
  _Troopers_, paired with _Drones_ and mech-tag Edicts.
- Cheap Troopers become self-repairing cyborgs that scale with mech synergies,
  alongside Drones that also patch up the HQ Walker's hull.

### Propaganda Machine (momentum)

- **Victory Broadcast** (Edict: every 10 kills grants all units and HQ weapons
  +20% damage for 8 seconds, stacking), **Commendation Medals** (Edict: each
  pad's kills over the whole run add +1% damage permanently), and _Spotter_.
- Scales across the whole climb like Balatro's growing jokers: past 2,000 m,
  your veteran Trooper squad shreds elites on its own.

## Mandates

Where Mandates are offered is still open (see `GAME.md`); these are the first
pitch.

- **Penal Battalion:** a free Trooper squad deploys every 20 seconds, but its
  units explode on death (hurting nearby allies too). Great for Human Wave,
  dangerous around your other squads.
- **Stripped Bulkheads:** +1 weapon mount on the HQ Walker, but −25% max hull HP.
- **Emergency Requisition:** gain a rare Edict now, but the next checkpoint's
  shop is closed.
- **Forced March:** the HQ Walker crawls 20% faster and earns 30% more Ore from
  advancing, but ambushes are 25% larger.

## Guardrails

- **Offer weighting:** weight offers slightly toward tags and pads you
  currently have mounted, while keeping wildcards so you can pivot.
- **Every build can clear a blocked road.** The starting kit and offer weighting
  guarantee at least one answer to a wall of enemies ahead, so a stall is a
  build weakness you can see coming, not a dead end.
- **Fixed mounts per chassis** create real build tension: mounting a new pad
  eventually means replacing an older one, and the 4 fire buttons keep the bar
  readable on a phone.
- **Difficulty tiers each strain a different archetype:** one jams missiles,
  one caps single-hit damage (blunting Tanks and Rail Lances), one doubles flank
  ambushes, one adds attacks from behind, one makes Ore burn faster.
- **Edicts are unique per run; Refits stack.** That keeps the Edict layer
  distinctive.
- **Charge caps bound free casts.** Effects that grant charges (Martyr Protocol,
  Extended Capacitors) can't push a fire button past its charge cap, so
  free-cast builds stay strong without running away.
