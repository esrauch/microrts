# microrts: Game Design

A roguelike micro action RTS for the phone, and a homage to StarCraft II's
three-faction real-time strategy, shrunk to fit a phone. You command the
advance force of an expanding empire: a run is a branching path of short
missions and upgrade stops, in the spirit of Slay the Spire, Balatro, FTL and
Dungeon Clawler. In each mission you play the commander, not the soldiers: you
build the base, steer the army by unit type and call down fleet assets (god
powers), and the army fights on its own. Between missions you grow a roster, and builds emerge
from what the run offers you. It's affectionate, not a parody.

## Decided

- **Phone first** (2026-11-20). Played in portrait, on touch.
- **Every level is one screen** (2026-11-20). The whole battlefield is always
  in view: no scrolling, panning or zooming. Maps are portrait-shaped to match.
- **Single-player roguelike runs** (2026-12-05, replacing the hand-made
  campaign of 2026-11-20). No multiplayer, skirmish or map editor.
- **Top-down 2D** (2026-12-05, replacing the 2.5D three.js view of 2026-11-20).
  A clean, fixed top-down Canvas 2D view over a tile map — lightweight and crisp
  on a phone screen.
- **A clear homage, not a parody** (2026-11-21). It takes the shape of a
  StarCraft II-style game seriously: three asymmetric factions, an economy and
  base building, varied mission types. Nothing is lampooned.

### The run (2026-12-05)

- **A roguelike run in the vein of Slay the Spire, Balatro, FTL and Dungeon
  Clawler.** The theme: you lead the advance force of an expanding empire.
- **A branching map of nodes.** Some nodes are missions of different types,
  with randomness in what each one throws at you. Others are upgrade screens,
  also randomised. You choose your path through the map.
- **One lost mission ends the run,** as failing a blind does in Balatro.
  Every mission matters.
- **About 35 minutes a run:** 3 acts of about 5 nodes each, around 15 nodes in
  all, with a boss mission closing each act.
- **Node types:** missions, upgrade screens, shops, events (short choices with
  a risk or a trade-off) and elite missions (optional, harder, better reward).
  There are no rest nodes: with one loss ending the run, there is no health to
  restore.
- **The map shows only icons** (mission, elite, upgrade, shop, event), as in
  Slay the Spire. You don't know a mission's type or enemy until you arrive.
- **Bosses are enemy commanders with a twist.** Each boss mission bends the
  rules with a power you must play around, a special unit or a terrain gimmick.
  The act's boss is shown in advance, so you can build toward it.
- **The run's currency comes from a 1–3 star mission rating:** scored on time
  left on the clock, HQ health and neutral pads held. Clean wins earn more stars
  and make you richer, which gives the timer meaning beyond pass or fail. You
  spend currency in shops.
- **New unit types arrive as offers** on upgrade screens and in shops, competing
  with upgrades. Taking a new type or deepening one you already have is a core
  build decision.
- **Upgrade screens offer 3 options, and you must take one.** Unlike a
  deckbuilder there's no deck to dilute: offer weighting tracks the types and
  tags you field (or recently fielded) rather than unused units on your bench,
  so taking an extra upgrade rarely hurts and skipping would add little.
- **You always start with only a basic unit type.** Everything else is earned
  during the run.
- **Builds emerge from what you're offered.** There are natural builds, but you
  have to work out what works and steer toward it based on what turns up. A
  lucky run can produce an overpowered build that stomps the game, and that's
  intended.
- **The roster carries over, not the army.** Between missions you keep your
  unit types, their Refits, your Edicts, your Fleet assets and your Deployment
  orders. Every mission starts with a fresh base, shaped by any Deployment
  orders you've picked up (for example starting a mission with pre-built towers
  or units already trained).
- **Upgrade layers** (detailed in `UPGRADES.md`):
  - **Unit types:** new entries joining the roster.
  - **Refits:** stackable upgrades to one unit type (about 3 slots per type).
  - **Edicts:** unique run-wide rules that define build archetypes, such as
    rewarding a swarm or orbital-heavy playstyle.
  - **Fleet assets:** god powers, picked up during the run like relics or
    potions.
  - **Deployment orders:** change how each mission starts; offered in shops and
    events.
  - **Mandates:** event-only trade-offs pairing a strong bonus with a real cost.
- **Meta-progression: unlocks and difficulty tiers.** Wins and milestones add
  new content (unit types, Refits, Edicts, Fleet assets, Deployment orders) to
  the pool and unlock a stacking difficulty ladder, like Ascension or Stakes.
  No permanent power boosts between runs: a winning run is earned.

### The commander's loop (2026-12-05)

- **Commander, not pilot.** No selecting or moving individual units. You touch
  three things: build pads, the bottom bar, and rally flags.
- **Army control is attack-move by unit type.** Each unit type has one rally
  flag on the map. Drag it, and every unit of that type attack-moves there; new
  units of that type join it.
- **At most 3 active unit types per mission.** You can own more, but you pick
  which 3 to field, so there are never more than 3 flags. You pick after the
  mission is revealed, right before it starts: once you can see its type,
  enemy faction and map. Owning more than 3 types is how you adapt to what the
  icon-only run map hides.
- **Bottom bar:** trains units and holds your Fleet assets. Tap a unit type to
  queue one at its building; a badge shows the queue.
- **Building:** tap a pad, and the buildings it allows fan out around it in a
  radial menu with their costs. Tap one to build.
- **Fleet assets** (god powers) each have their own rules: free, cooldown,
  charges, max stacks or cost, whatever suits the power. The Fleet assets you've
  collected in the run are all on the bar from the start of each mission; their
  cooldowns and costs pace them.
- **Four kinds of Fleet asset:** strikes (area damage), call-ins (drop units
  anywhere), buffs and shields over an area, and economy or utility powers
  (mining bursts, faster builds, repairs).
- **Casting:** a targeted Fleet asset is tap its icon, then tap the map. Some
  are untargeted and fire on tap.
- **Tactical pause.** You can pause and still drag flags, queue builds and aim
  powers. The pressure comes from the enemy's pace, not from tapping speed.
- **3–5 minute missions.**
- **Every flag starts just in front of the base.** New units gather there and
  defend until you send their type out.

### Economy and base (2026-12-05)

- **Mini base building on fixed pads.** Buildings go only on build pads set
  into the map; there is no free placement. There are no tech or supply
  buildings.
- **The HQ is not on a pad.** It trains workers, has a modest weapon of its own
  so an early raid isn't instantly fatal, and its upgrades raise the unit cap.
- **A tight base.** About 3 general production pads, dedicated defense pads for
  towers, resource pads for extractors, and 1–2 neutral pads to claim. Most
  builds trade one building for another, so the base plays almost like a
  puzzle.
- **Each fielded unit type has its own production building.** Any of them can
  go on any production pad, and building one is what lets you train that type.
  Three production pads for up to three types makes every pad count.
- **Buildings can be sold** to free their pad and refund part of the cost, so
  the adaptable humans can change course mid-mission.
- **The pad layout is the map designer's main tool** for shaping a mission:
  where the defense pads guard, how far the resource pads are from home, and
  what the neutral pads are worth.
- **Neutral pads to claim.** Some pads, often by rich nodes, start neutral.
  Clear them and either side can build there. This gives the army a reason to
  move out.
- **Two resources.** A common one for everything and a rarer one for advanced
  and support buildings and units, mined from separate nodes.
- **Fast economy.** Missions start from just the HQ, but mining and building run
  far faster than in a full RTS: the build-up takes about a minute, so 3–5
  minute missions still have an opening, a middle and a climax.
- **Workers mine fixed nodes on their own and never flee.** Raids kill them, so
  towers on the defense pads and well-placed flags are how you protect the
  economy.
- **The rare resource needs an extractor** built on its resource pad before
  workers can collect it. The common resource is mined straight from its nodes.
- **Army size is capped by the HQ.** The cap starts small (about 10) and each
  HQ upgrade raises it, up to about 25. Raising the cap competes with
  buildings and units for resources.
- **About 20–30 units per side** at most, so every unit stays readable on the
  one-screen map.
- **No fog of war.** The whole map is always visible.
- **The layout follows the mission type.** Base against base puts your base at
  the bottom, where your thumbs and the bar are, and the enemy at the top.
  Defend missions put your base in the middle, so waves can come from both
  sides.
- **Counters come from a few tags and bonus damage.** Units carry tags such as
  bio, mech, light, armoured or air, and some attacks deal bonus damage to some
  tags. Numbers stay small.

### Factions and roster (2026-12-05)

- **One playable faction: the tough, adaptable humans.** The swarm and the
  psionic elite are enemies with their own behaviour, not playable.
- **Enemies play by the same rules, in their own style.** They build on their
  own pads, mine, and have their own powers under the same economy rules. The
  swarm leans on raids and numbers; the psionic elite on a few strong units and
  powers.
- **At least 5 combat unit types in the pool** (plus workers), each with one of
  three jobs:
  - **Basic** holds the line: cheap and sturdy. Every run starts with one.
  - **Advanced** is the power: expensive, with high impact, such as heavy
    armour, artillery or air.
  - **Support** is a force multiplier: it fights little itself but heals, buffs
    or controls the battle.
- **Heroes are the Fleet assets.** No hero unit on the field: the commander you
  play is the source of the powers.
- **Mission types vary,** as in StarCraft II: base against base, where the
  enemy builds under the same rules, as well as waves, escorts and raids. The
  run map randomises which ones you meet.
- **For now every mission is a timed base-building mission** (2026-12-05). A
  fixed mission timer is the norm, and losing the HQ is always a defeat.
- **What the timer means depends on the mission.** Every mission is pass/fail
  under one of two conditions: reach the goal (such as destroying the enemy HQ)
  before time runs out, or survive until the timer ends. On a win, a 1–3 star
  performance rating scales the run currency payout.

## The homage line

A player who knows StarCraft II should recognise the inspiration in what the
game does, not see its contents copied:

- **Echo freely:** the genre and its feel. A tough, adaptable human faction; a
  fast-growing swarm; an elite, psionic, high-tech one. Gathering, unit caps
  and base building; mission archetypes like holding out against waves, racing
  to collect, escorting, raiding a base; difficulty that adds enemy upgrades
  and numbers.
- **Make our own:** every name, faction, unit, hero, character, story beat,
  level layout, piece of art and sound. No trademarked or recognisable names
  (no factions, races, characters, places or units from StarCraft), and no
  missions or units that are StarCraft's renamed.

The material in `inspiration/` (not in git) is for study, not for copying:
StarCraft II walkthroughs and maps for how missions are paced and structured,
and wiki pages and guides on Slay the Spire, Balatro, FTL and Dungeon Clawler
for how runs, upgrade pools and builds work.

## Still to decide

- What the shop sells and what it costs; whether you can remove things.
- Rarities and rerolls for upgrade offers.
- The upgrade pool beyond the first pitch in `UPGRADES.md`: numbers, rarities,
  and which pieces ship first.
- Our three factions: names and look; the 5+ unit types and their counters;
  each enemy faction's units and powers.
- Workers: how many per node, and how fast the economy runs in numbers.
- How much story a run carries, if any.
