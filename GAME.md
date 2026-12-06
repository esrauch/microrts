# microrts: Game Design

A roguelike micro-RTS for the phone, and a homage to StarCraft's three-faction
sci-fi warfare, shrunk to fit one hand. You command a colossal **HQ Walker** on
the run through enemy territory, an escalating pursuit always behind you. It
halts in arenas to salvage the Ore it needs as fuel, then moves on: a journey
of forks in the road, gimmick arenas, shops, and boss fights, in the spirit of
FTL, Slay the Spire, Balatro, and Dungeon Clawler. You don't micromanage
soldiers: you outfit the HQ Walker's pads, drop AI squads, static defenses, and
orbital strikes from the bottom bar, and decide how long to push your luck
before leaving. It's affectionate, not a parody.

## Decided

- **Phone first** (2026-11-20). Played in portrait, on touch.
- **Top-down 2D pixel art** (2026-12-05, replacing the 2.5D three.js view of
  2026-11-20). A crisp top-down Canvas 2D view over a tile map, lightweight and
  readable on a phone screen.
- **Single-player roguelike runs** (2026-12-05). No multiplayer, skirmish or
  map editor.
- **A clear homage, not a parody** (2026-11-21). It takes a StarCraft-style
  sci-fi war seriously: three asymmetric factions, distinct unit roles, varied
  encounters. Nothing is lampooned.
- **A fleeing HQ Walker: arenas linked by escape stretches** (2026-12-06,
  replacing the continuous scrolling march decided earlier the same day, and
  the static one-screen base-building loop of 2026-12-05). Your base _is_ a
  giant HQ Walker on the run from an escalating pursuit, like the fleet in
  Battlestar Galactica. A run alternates **arenas**, one-screen stops where the
  HQ Walker halts to fight and salvage fuel, with **escape stretches** where it
  moves on to the next stop. Arenas come first: stretches are added once they
  have a job of their own (see Still to decide).

### The run (2026-12-06)

- **FTL-style persistence.** The HQ Walker's **hull HP** and its mounted
  **Weapon pads** and **General pads** carry over continuously across the whole
  run. Reaching 0 hull HP ends the run. Hull damage persists between arenas,
  making Repair Pods, Drones, and repair stops meaningful.
- **Physical forks in the road (in-universe overworld).** Instead of an
  abstract menu between arenas, route choices happen on the map: after leaving
  an arena, the HQ Walker approaches a fork with left/right lane signposts
  (combat arena, elite ambush, supply shop, salvage event, repair bay, boss) and
  you tap the lane to steer down. An optional top-bar **Map** button lets you
  peek ahead at the full act's branching road and the Act Boss.
- **About 35 minutes a run:** 3 acts of ~5 arenas and stops each, with an Act
  Boss closing each act. The Act Boss is shown in advance on the route map so
  you can build toward it.
- **Gimmick arenas & Act Bosses.** Normal and elite arenas use the Fuel-to-Leave
  loop, often with a setpiece twist (such as a two-front Last Stand, Magma Surge
  basin, Armored Convoy crossing, or Day/Night Siege). **Act Bosses** block the
  exit instead: you must defeat the Boss to advance to the next act.
- **Builds emerge from what you're offered.** You start with 1 Weapon pad
  (**Autocannon**) and 2 General pads (**Trooper** and **Orbital Strike**) so
  rotation and timing decisions work from Arena 1. New Weapon pads, General pad
  modules, Refits, and Edicts arrive from upgrade stops, shops, and salvage
  events. A lucky run can produce an overpowered build that stomps the game, and
  that's intended.
- **Upgrade layers** (detailed in `UPGRADES.md`):
  - **Weapon pads:** mounted turrets/cannons on the HQ Walker that travel with
    you and fire automatically.
  - **General pads:** modules mounted on the HQ Walker; each puts an active
    ability on the bottom bar (unit/squad drop, static defense, orbital strike,
    repair pod, shield).
  - **Refits:** stackable upgrades to a specific pad module (about 3 slots per
    module).
  - **Edicts:** unique run-wide rules that define build archetypes.
  - **Mandates:** event-only trade-offs pairing a strong bonus with a real cost.
- **Meta-progression: unlocks and difficulty tiers.** Wins and milestones add
  new modules, Refits, and Edicts to the pool and unlock a stacking difficulty
  ladder, like Ascension or Stakes. No permanent power boosts between runs: a
  winning run is earned.

### Arenas, fuel and the pursuit (2026-12-06)

- **Fuel to leave.** The HQ Walker can only leave an arena once it has **N Ore
  of fuel**. The first N Ore salvaged in each arena refuels it; everything
  salvaged after that goes into the **bank** for shops, modules, upgrades, and
  repairs.
- **Salvage objectives.** Each arena has derelicts, depots, or wrecks; units
  holding one for a while salvage its Ore.
- **Push your luck (instant escape once fueled).** Threat escalates the longer
  you stay, with no cap: past red, waves outscale any build. Once you reach N
  Ore of fuel, tapping **Leave** exits the arena immediately — keeping the pace
  snappy while red-threat damage spikes punish staying too long for one more
  derelict.
- **No fuel, no leaving (hard fail).** If you can't salvage N Ore, the HQ
  Walker can't leave, and the escalating waves will end the run. So that this
  punishes greed or a weak build rather than bad luck:
  - Fuel is always reachable: at least N Ore of salvage sits near the HQ
    Walker. The riskier objectives further out are where bank Ore comes from.
  - A fuel bar and a threat meter show early when you're falling behind, so you
    can commit everything to salvage.
  - A competent build should reach N before the threat turns red. Deaths at
    full hull for lack of fuel are a tuning bug, not a skill check.

### The commander's loop (2026-12-06)

- **Commander, not pilot — zero unit micro.** Once a unit, squad, or static
  defense is dropped onto the battlefield, it is 100% AI-driven. There are no
  rally flags or unit selection.
- **Where you drop is what they do.** Units dropped on a salvage objective hold
  and salvage it; once a derelict is emptied, the squad automatically falls back
  to guard the HQ Walker (so finished salvage squads reinforce your defense
  instead of idling on empty wrecks). Units dropped near the HQ Walker guard it
  immediately. Drop placement is the main tactical decision in an arena.
- **HQ Walker chassis.** The HQ Walker has a fixed number of slots (for
  example, **2 Weapon pads** and **4 General pads**, mostly empty at run start).
  You mount, replace, or upgrade modules at upgrade stops, shops, and salvage
  forks.
- **Bottom bar = your General pads.** Each mounted General pad gives you one
  ability button on the bottom bar.
- **Targeting:** positional abilities (unit drops, static defenses, orbital
  strikes) are **drag-from-bar** or **tap-icon-then-tap-map**. Self-abilities
  (Repair Pod, Shield) fire immediately on tap.
- **A rotation, with timing as the skill.** Bar abilities recharge on free
  cooldowns and store **1–2 charges**. By default you're running a rotation;
  the skill is in when to fire, and when to let an ability stack to 2 and
  release both. Enemies make timing pay off: Swarm waves clump at chokes,
  bosses and elites telegraph big attacks, and Psionic Elite shields drop on a
  rhythm, so heavy hitters must land in the gap (like FTL's laser-then-missile).
- **Tactical pause.** You can pause anytime to read the battlefield, aim drops,
  or pick a fork in the road.

### Economy (2026-12-06)

- **One resource: Ore.** It's salvaged from objectives in arenas (and earned
  from elites and events). It refuels the HQ Walker first, then goes into the
  bank, which is spent at shops on modules, Refits, and repairs.
- **Free cooldowns, charges and active caps (with per-arena hull heal caps).**
  Unit drops, static defenses, repair pods, and strikes cost nothing to use;
  cooldowns, stored charges, and each module's active cap pace them. Free hull
  healing (from **Repair Pods** or **Drones**) is capped per arena (e.g., 1–2
  uses or a fixed HP cap per arena) so players cannot stall at low threat to
  heal back to 100% hull, preserving FTL-style hull attrition and Repair Bays.
- **No Harvesters and no Overcharge** (2026-12-06, both cut). Ore already
  carries the tension (fuel, bank, or shop), and a second Ore sink mid-fight
  would muddy it. Harvesters made mining a chore rather than a choice.
- **Static defenses are stationary units.** Turrets and bunkers are a kind of
  drop from a General pad that cannot move: ideal for guarding a derelict or
  covering a flank. They're left behind when the HQ Walker leaves.
- **No fog of war by default.** Everything on screen is visible so you can read
  objectives, threats, and attacks that warn you at a glance.
- **Counters come from a few tags and bonus damage.** Units carry tags such as
  bio, mech, light, armoured or air, and some attacks deal bonus damage to some
  tags. Numbers stay small.

### Factions (2026-12-06)

- **One playable faction: the tough, adaptable humans** commanding the HQ
  Walker. The **Swarm** (fast numbers, ambushes, burrows) and the **Psionic
  Elite** (shielded high-tech units, beams, telegraphed hazards) are enemy
  factions with distinct behaviors.
- **Heroes are the HQ Walker and its powers.** No hero unit walking separately
  on the field: the HQ Walker itself is your centerpiece.

## The homage line

A player who knows StarCraft should recognise the inspiration in what the game
does, not see its contents copied:

- **Echo freely:** the genre and its feel. A tough, adaptable human faction; a
  fast-growing swarm; an elite, psionic, high-tech one; mission setpieces like
  holding out against waves, magma surges, day/night sieges, armored convoys,
  and boss encounters.
- **Make our own:** every name, faction, unit, character, story beat, level
  layout, piece of art and sound. No trademarked or recognisable names, and no
  missions or units that are StarCraft's renamed.

The material in `inspiration/` (not in git) is for study, not for copying:
StarCraft II walkthroughs and maps for pacing and setpiece gimmicks, and wiki
pages and guides on Slay the Spire, Balatro, FTL and Dungeon Clawler for how
runs, upgrade pools and builds work.

## Still to decide

- What escape stretches are for, once the arena loop works: route choice and
  ambushes on the road, the pursuit gap (a clean escape lowers the next arena's
  starting threat), or replacing them with a fork screen between arenas.
- Fuel N per arena, salvage rates, and the threat curve: how fast it climbs and
  what "red" means. About 15 arenas in 35 minutes suggests roughly 2 minutes
  each, stretches included.
- What happens to units still on the field when the HQ Walker leaves: carried
  along, lost, or refunded to their active cap.
- What makes each setpiece ours. Magma surges, day/night sieges, and armored
  convoys each echo one specific StarCraft II mission's gimmick; each needs its
  own twist, or one should be replaced.
- Exact HQ Walker chassis slot counts (e.g. 2 Weapon + 4 General vs. 3 Weapon +
  4 General). Mandates such as Stripped Bulkheads already add a slot; still
  open is whether regular upgrades can too.
- Exact Shop inventory, reroll rules, and whether you can salvage/sell mounted
  modules.
- Our three factions' final names and visual themes; each enemy faction's full
  unit roster and Act Bosses.
