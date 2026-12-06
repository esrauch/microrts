# microrts: Game Design

A roguelike micro-RTS for the phone, and a homage to StarCraft's three-faction
sci-fi warfare, shrunk to fit one hand. You command a colossal **HQ Walker**
marching northward through enemy territory: a continuous journey punctuated by
physical forks in the road, gimmick halts, shops, and boss fights — in the
spirit of FTL, Slay the Spire, Balatro, and Dungeon Clawler. You don't
micromanage soldiers: you outfit the HQ Walker's pads, deploy AI squads,
harvesters, static defenses, and orbital strikes from the bottom bar, and decide
when to spend Ore to **Overcharge** your systems. It's affectionate, not a
parody.

## Decided

- **Phone first** (2026-11-20). Played in portrait, on touch.
- **Top-down 2D pixel art** (2026-12-05, replacing the 2.5D three.js view of
  2026-11-20). A crisp, fixed top-down Canvas 2D view over a tile map —
  lightweight and readable on a phone screen.
- **Single-player roguelike runs** (2026-12-05). No multiplayer, skirmish or
  map editor.
- **A clear homage, not a parody** (2026-11-21). It takes a StarCraft-style
  sci-fi war seriously: three asymmetric factions, distinct unit roles, varied
  encounters. Nothing is lampooned.
- **Mobile HQ Walker on a scrolling battlefield** (2026-12-06, replacing the
  static one-screen base-building loop of 2026-12-05). Your base *is* a giant
  **HQ Walker** slowly marching upward. Normally it sits near the bottom of the
  screen while terrain, enemies, resource veins, and defense anchor points
  scroll down toward you. At special gimmick stops and boss fights, the HQ
  Walker halts and the camera can shift (for example, centering the HQ Walker
  in the middle of the screen for a multi-front defense).

### The run (2026-12-06)

- **FTL-style persistence.** The HQ Walker's **hull HP** and its mounted
  **Weapon pads** and **General pads** carry over continuously across the whole
  run. Reaching 0 hull HP ends the run. Hull damage persists between stretches,
  making Repair Pods, Drones, and repair stops meaningful.
- **Physical forks in the road (in-universe overworld).** Instead of an
  abstract menu between levels, route choices happen directly on the map: the
  HQ Walker approaches a fork with left/right lane signposts (combat stretch,
  elite ambush, supply shop, salvage event, repair bay, boss) and you tap the
  lane to steer down. An optional top-bar **Map** button lets you peek ahead at
  the full act's branching road and the Act Boss.
- **About 35 minutes a run:** 3 acts of ~5 stretches/stops each, with an Act
  Boss closing each act. The Act Boss is shown in advance on the route map so
  you can build toward it.
- **Special events & gimmick halts.** At major encounters (such as a two-front
  Last Stand, Magma Surge basin, Armored Convoy crossing, Day/Night Siege, or
  Act Boss), the HQ Walker pauses at a setpiece arena until the objective is
  cleared or the timer is survived, then resumes its march.
- **Builds emerge from what you're offered.** You start with a basic Weapon pad
  and a Trooper Bay; new Weapon pads, General pad modules, Refits, and Edicts
  arrive from upgrade stops, shops, and salvage events. A lucky run can produce
  an overpowered build that stomps the game, and that's intended.
- **Upgrade layers** (detailed in `UPGRADES.md`):
  - **Weapon pads:** mounted turrets/cannons on the HQ Walker that travel with
    you and fire automatically.
  - **General pads:** modules mounted on the HQ Walker; each puts an active
    ability on the bottom bar (unit/squad drop, static defense, harvester,
    orbital strike, repair pod, shield).
  - **Refits:** stackable upgrades to a specific pad module (about 3 slots per
    module).
  - **Edicts:** unique run-wide rules that define build archetypes.
  - **Mandates:** event-only trade-offs pairing a strong bonus with a real cost.
- **Meta-progression: unlocks and difficulty tiers.** Wins and milestones add
  new modules, Refits, and Edicts to the pool and unlock a stacking difficulty
  ladder, like Ascension or Stakes. No permanent power boosts between runs: a
  winning run is earned.

### The commander's loop (2026-12-06)

- **Commander, not pilot — zero unit micro.** Once a unit, squad, static
  defense, or harvester is dropped onto the battlefield, it is 100% AI-driven.
  There are no rally flags or unit selection.
- **HQ Walker chassis.** The HQ Walker has a fixed number of slots (for
  example, **2 Weapon pads** and **4 General pads**, mostly empty at run start).
  You mount, replace, or upgrade modules at upgrade stops, shops, and salvage
  forks.
- **Bottom bar = your General pads.** Each mounted General pad gives you one
  ability button on the bottom bar.
- **Targeting:** positional abilities (unit drops, static defenses, harvesters,
  orbital strikes) are **drag-from-bar** or **tap-icon-then-tap-map**.
  Self-abilities (Repair Pod, Shield) fire immediately on tap.
- **AI behavior by mode:**
  - **While marching:** mobile units push northward ahead of the HQ Walker,
    clearing enemies and obstacles (even pushing off the top of the screen).
    Static defenses and Resource Harvesters stay planted where dropped and are
    left behind as the HQ Walker scrolls past.
  - **During paused events (e.g. all-sides defense):** mobile units patrol and
    defend around the HQ Walker; where you drop a squad determines which front
    it holds.
- **Tactical pause.** You can pause anytime to read the battlefield, aim drops,
  trigger Overcharges, or pick a fork in the road.

### Economy, cooldowns, and Overcharge (2026-12-06)

- **One unified resource: Ore.** Ore is harvested by dropping **Resource
  Harvesters** onto passing Ore veins (and earned from clearing stops and
  elites). Ore is primarily saved for **Shops, new modules, upgrades, and
  repairs** between fights.
- **Free cooldown + active cap.** Unit drops, static defenses, harvesters,
  repair pods, and strikes on the bottom bar all operate on **free cooldowns
  and active caps** — you don't pay Ore just to use your baseline kit.
- **Static defenses are stationary units.** Turrets and bunkers are simply a
  kind of drop from a General pad (placed on the ground or at ground anchor
  points) that cannot move and get left behind as you march — ideal for holding
  a halted setpiece, guarding a dropped Harvester, or covering a flank.
- **Overcharge (the FTL scrap tension).** You can spend **Ore** to activate a
  bar ability *outside* its free cooldown or cap — for example, dropping an
  emergency extra squad, double-firing an Orbital Strike, or feeding Ore into a
  **Repair Pod** to repair the HQ Walker rapidly instead of slowly. Every crisis
  asks: *hoard Ore for the Shop ahead, or burn it now to survive?*
- **No fog of war by default.** Everything on screen is visible so you can read
  incoming terrain, Ore veins, anchor points, and threats at a glance.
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

- Exact HQ Walker chassis slot counts (e.g. 2 Weapon + 4 General vs. 3 Weapon +
  4 General) and whether chassis upgrades can add slots mid-run.
- Overcharge pricing curves (flat Ore cost vs. escalating cost per use in a
  stretch) and how Overcharge is triggered on touch (e.g. tap while on cooldown
  shows Ore cost, or a dedicated Overcharge toggle).
- Exact Shop inventory, reroll rules, and whether you can salvage/sell mounted
  modules.
- Exact Ore vein pacing along scrolling stretches and how long a Harvester
  mines before scrolling off-screen.
- Our three factions' final names and visual themes; each enemy faction's full
  unit roster and Act Bosses.
