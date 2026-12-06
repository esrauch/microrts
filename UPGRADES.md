# microrts: Upgrade Space

A first pitch for the run's upgrade pool and the builds it should add up to
(2026-12-05). The run itself is described in `GAME.md`. All names are our own.

The player is a human empire in space: hard-bitten and militaristic, with drop
pods, orbital fire, conscript waves, walkers, propaganda and requisition
paperwork. The tone is played straight, not as satire.

## Layers

Builds come from combining layers, not from any single pick.

| Layer                 | What it is                                                                        | Roguelike parallel                         |
| --------------------- | --------------------------------------------------------------------------------- | ------------------------------------------ |
| **Unit types**        | Entries in the roster. You own many and field 3 per mission.                      | Cards, characters                          |
| **Refits**            | Upgrades to one unit type, about 3 slots per type. Refits can stack.              | Card upgrades, Dungeon Clawler materials   |
| **Edicts**            | Run-wide rules that reward a playstyle; the build-defining layer. Each is unique. | Balatro jokers, Slay the Spire relics      |
| **Fleet assets**      | God powers, each with its own charges or cooldown.                                | Potions, call-ins                          |
| **Deployment orders** | Change how each mission starts: pre-built towers, starting units, extra workers. Offered in shops and events. | FTL augments |
| **Mandates**          | Event-only trade-offs: a strong bonus paired with a real cost.                    | Slay the Spire curses, Balatro stakes      |

### Hooks

Edicts and refits key off shared hooks, which is what lets layers combine:
unit count per type, unit deaths, kills, powers cast, buildings and towers, time
left on the clock, and unit tags (bio, mech, light, armoured, air).

Some refits **convert tags**, for example making a bio unit mech. Like changing
an item's material in Dungeon Clawler, one pick can make a whole set of Edicts
apply to a type they didn't before.

## Example roster

| Role     | Unit                    | Tags            | Hook                                                                                                 |
| -------- | ----------------------- | --------------- | ---------------------------------------------------------------------------------------------------- |
| Basic    | **Trooper** (starter)   | bio, light      | Cheap rifle infantry, the base of every build.                                                       |
| Basic    | **Shotgun**             | bio, armoured   | A short-range shotgun line that holds chokepoints.                                                   |
| Advanced | **Walker**              | mech, armoured  | A slow artillery walker that sets up to fire long-range splash.                                      |
| Advanced | **Gunship**             | mech, air       | A fast raider, the answer to enemy economies.                                                        |
| Advanced | **Dropper**             | bio, armoured   | Arrives by pod at its flag instead of walking from the base.                                         |
| Support  | **Medic**               | bio             | Heals bio units, and does nothing for mech.                                                          |
| Support  | **Drone**               | mech            | Repairs mech units and buildings.                                                                    |
| Support  | **Spotter**             | bio             | Spotting and morale: Fleet assets cast near them recharge faster, and nearby kills boost momentum.   |

## Builds

Each build lists its core pieces, then the "broken" version: the payoff when a
lucky run lines everything up.

### Human Wave (swarm)

- _Trooper_, plus **Mass Conscription** (Refit: Troopers cost half and have
  −30% health), **Strength in Numbers** (Edict: +2% damage per other Trooper on
  the field) and **Bureaucratic Surplus** (Edict: +5 unit cap).
- Broken: **Martyr Protocol** (Edict), where each friendly death charges an
  orbital strike meter. Losses fuel strikes, strikes clear the way, and the wave
  never stops. It's a build about losing units efficiently.

### Orbital Supremacy (powers caster)

- Few units, many Fleet assets: **Orbital Strike**, **Barrage**, **Supply
  Drop**.
- Edicts: **Fire Mission Priority** (all Fleet asset cooldowns −25%), **Spotters'
  Bounty** (kills by Fleet assets refund 2 seconds of cooldown), **Overcharged
  Capacitors** (+1 charge for every Fleet asset).
- The _Spotter_ is the key support. Broken: when cooldown refunds outpace
  cooldowns, Fleet assets fire nonstop.

### Fortress Doctrine (turtle)

- _Drone_, plus **Prefab Emplacements** (Deployment order: each mission starts
  with towers on your defense pads) and **Interlocking Fields of Fire** (Edict:
  +15% tower damage for each tower in range of another).
- It wins defend missions easily but struggles in timed base-against-base
  missions. **Creeping Fortification** (Edict) turns it into a build: Drones can
  build field towers on neutral pads (even forward or contested ones), so the
  fortress advances across the map.

### Armoured Spearhead (elite few)

- _Walker_, plus **Ace Crews** (Edict: +40% to all stats while you have 4 or
  fewer of a type), **Ablative Plating** (Refit) and **Battlefield Promotion**
  (Edict: units gain a rank for each kill during the mission).
- The opposite of Human Wave. Both pull on the same offers in opposite
  directions, which is the "work out what you're building" tension.

### Drop Assault (everything arrives by pod)

- _Dropper_, plus **Orbital Insertion** (Edict: every type you train arrives by
  pod at its flag, provided you already have a friendly unit or claimed pad in
  the drop zone), **Impact Payload** (Edict: pod landings deal splash damage)
  and **Hot Drop** (Edict: +30% attack speed for 5 seconds after landing).
- Broken: once every unit arrives by pod, any forward unit or claimed pad turns
  your flags into a live drop zone, reinforcing straight into the fight instead
  of marching from home.

### Iron Flesh (tag conversion)

- **Cybernetic Augmentation** (Refit: turns a bio unit into mech) on Troopers,
  plus _Drones_ (which repair mech) and mech-tag Edicts.
- The cheap basic unit becomes self-repairing, and a set of bonuses that seemed
  off-plan suddenly applies to it.

### Propaganda Machine (momentum)

- **Victory Broadcast** (Edict: after every 10 kills, all units get +20% damage
  for 8 seconds, stacking), **Commendation Medals** (Edict: each type's kills
  over the whole run add +1% damage to it permanently), and _Spotter_ to amplify
  kill momentum.
- It scales over the run like Balatro's growing jokers: your veteran Trooper
  type in act 3 is a different unit from the one you started with.

## Mandates

- **Penal Battalion:** free Troopers every 30 seconds, but they explode when
  they die. It hurts most builds and is a gift to Human Wave.
- **High Command Oversight:** +50% currency, but you must field your basic type
  in every mission.
- **Emergency Requisition:** a rare Edict now, but the next shop is closed.

## Guardrails

- **Offer weighting:** like Slay the Spire, weight offers slightly toward tags
  and types you field (or recently fielded) rather than every unused unit on
  your bench, so builds come together without punishing situational roster picks,
  while keeping some wildcards so you can pivot.
- **The 3-type limit** is what makes mono-type and elite-few builds viable.
  Because you pick your 3 after the mission is revealed, owning more types buys
  flexibility, which is the counterweight to going deep on one.
- **Boss twists each strain a different archetype:** one jams fleet assets, one
  shields against splash, one swarms from both sides. No build is automatically
  safe, but a truly broken run can still stomp.
- **Edicts are unique per run; refits stack.** That keeps the Edict layer
  distinctive.

## Not pursued

- **An economy-snowball upgrade archetype** (upgrades for interest on banked
  currency, strip mining, or boosting time-left bonus pay) was pitched and cut
  (2026-12-05). Time left on the clock remains a base mission-star performance
  factor in `GAME.md`.
