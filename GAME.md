# microrts: Game Design

A **single-player sneaky-hero RTS campaign** for phone and desktop, inspired by
the iconic solo-commando and hero-plus-AI-base missions of *StarCraft II*
(*Breakout*, *Ghost of a Chance*, *In the Enemy's Shadow*), *Command & Conquer 3*
(*Hampton Roads*, *Stuttgart*), *Red Alert 3*, and *Warcraft III* (see
[SOLO_RTS_INSPIRATION_AUDIT.md](SOLO_RTS_INSPIRATION_AUDIT.md)).

You control **one perma-cloaked Spec-Ops Hero** infiltrating fortified enemy
bases, hijacking heavy war machines, disabling detection grids, and painting
devastating support strikes — while your **autonomous Allied Base** marches
waves down the main lanes. You never build workers or manage an economy; instead,
your hero is the scalpel that breaks deadlocks, captures forward outposts, and
rescues tech units that permanently upgrade your ally's army.

---

## Decided

- **Phone first, desktop playable** (2026-11-20, updated 2026-12-08). Played in
  portrait on touch (tap-to-move/attack, 4 thumb ability buttons + 1 calldown
  button), with full mouse + `Q/W/E/R` + `F` support on desktop.
- **Top-down 2D pixel art** (2026-12-05). Crisp Canvas 2D pixel sprites over
  normal-mapped heightfield terrain and stratified cliffs (see [ART.md](ART.md)),
  now with a **hero-following scrolling camera** over larger handcrafted mission
  maps.
- **Handcrafted single-player campaign** (2026-12-08, replacing the endless-climb
  HQ Walker roguelike of 2026-12-06). **8–12 handcrafted missions** (~4–7 minutes
  each), 3 difficulty tiers (Standard / Hard / Brutal), bonus objectives, and
  between-mission gear unlocks. No multiplayer, skirmish, or map editor.
- **One sneaky hero + influenced AI allies** (2026-12-08). You primarily control
  one specialist hero; you never micromanage workers or base construction. Allies
  are autonomous, readable, and shaped by what your hero accomplishes on the map.
- **Mid-mission checkpoint autosaves** (2026-12-08). Every captured outpost or
  cleared facility section saves a checkpoint; dying reloads the last checkpoint
  so daring stealth plays feel snappy rather than punishing.

---

## 1. Stealth & Detection Loop

Stealth is a **spatial puzzle**, not a twitch timer:

- **Permanent Cloak**: By default, your hero is cloaked and cannot be targeted by
  standard enemies. Attacking or using abilities **does not** break cloak unless
  you are inside an enemy detector's radius (or hit by an EMP/sensor pulse).
- **Clear, Visible Detector Radii**: Every enemy detector renders a crisp
  on-ground ring/cone so you can read safe lanes and ambush corners at a glance:
  - **Sensor Towers / Missile Turrets** — static circular detection zones
    guarding chokes and artillery.
  - **Patrolling Recon Drones** — moving detection circles on readable patrol
    routes, creating timing windows to slip past or snipe them.
  - **Laser Tripwires / Security Gates** — narrow beams across facility corridors
    that stun, decloak, and trigger reinforcements if crossed (bypassable with
    **Blink**, **EMP**, or a **Hacked** enemy unit).
- **Counterplay Loop**: Spot the detector → stun it with **EMP**, snipe it from
  an unguarded angle, wait for your AI ally's wave to draw turret fire, or
  **Blink** over a cliff to hit the Power Plant / Starport behind it.

---

## 2. Hero Core Kit & 3-Slot Spec-Ops Loadout

Your hero always has **4 active ability buttons** (plus **1 Calldown button**
when an allied base or mission pickup provides support strikes):

| Slot | Core Verb | Default Ability | Tactical Role |
| :---: | --- | --- | --- |
| **Q / 1** | **Assassinate** | **Snipe** | High-damage precision shot; priority-kills detectors, casters, medics, and snipers. |
| **W / 2** | **Hijack** | **Hack / Dominate** | Temporarily take control of **1 enemy unit** (Siege Tank, Heavy Mech, Recon Drone, Turret) at a time. Gives you temporary combined-arms firepower without permanent army micro. |
| **E / 3** | **Disrupt** | **EMP / Flashbang** | Small AoE blast that stuns enemies and **disables detectors & turrets** for 3s, opening a safe kill window. |
| **R / 4** | **Mobility** | **Blink / Phase Dash** | Short-range teleport across cliffs, chasms, laser gates, and telegraphed boss AoEs. |
| **F / 5** | **Calldown** | **Allied Support** | Paint a target for base-charged strikes (**Tactical Nuke**, **Orbital Strike**, **Drop Pod Squad**, or **Recon Scan**). |

### Between-Mission Unlocks & Mid-Mission Armory Boxes (*Nova Covert Ops* style)
Your hero equips **3 Loadout Slots**, unlocked by completing missions and bonus
objectives, and swappable between missions **or mid-mission at field Armory
Boxes**:

1. **Weapon** (shapes basic attack + Slot 1):
   - *Canister Rifle* (long-range Snipe — default)
   - *Monomolecular Blade* (high-burst melee + Blink-Strike dash)
   - *Breacher Shotgun* (short-range cone cleave + armor shred)
   - *Plasma Railgun* (piercing line shot through corridors & armored targets)
2. **Suit** (shapes survivability + Slot 4):
   - *Shadow Cloak Rig* (perma-cloak + Blink — default)
   - *Turbo Jumpsuit* (cliff-jump + faster move speed, shorter Blink cooldown)
   - *Psi-Barrier Frame* (absorbs heavy burst damage when detected)
3. **Gadget** (shapes Slots 2 & 3):
   - *Neural Visor + EMP* (Hack/Dominate + EMP — default)
   - *Sabotage C4 + Flashbang* (instant high-damage structure/vehicle demolition)
   - *Stim Injector + Holo-Decoy* (self-heal + bait decoy to pull patrols & turret fire)

---

## 3. Autonomous Allies & Map-Driven Influence

No worker queues, no building placement, and no finicky AI co-commander
synchronization. In missions with an allied base, your AI partner is **sturdy,
predictable, and lane-based** (*Breakout* style), and you influence it through
**four concrete map mechanics**:

1. **Clear Hard Counters**: Enemy Siege Tanks, Bunkers, and heavy turrets shred
   allied infantry waves. Your hero flanks ahead, disables or hijacks those
   counters, and lets the wave roll through.
2. **Capture Forward Outposts**: Clearing an enemy forward base causes your AI
   ally to **claim it automatically**, moving its wave spawn point forward,
   saving a checkpoint, and **upgrading wave composition** (e.g., adding Heavy
   Infantry and Medics).
3. **Rescue Tech Cells & Bonus Units**: Optional side rooms hold captured
   allied squads/vehicles (e.g., Rocket Buggies, Siege Tanks, Gunships). Freeing
   them **permanently adds that unit type to every future AI wave** in the
   mission.
4. **Hero-Painted Support Calldowns**: As your allied base holds territory (or
   when you capture a Nuke Silo / Command Post), it charges support powers
   (**Nuke**, **Orbital Strike**, **Drop Pod**, **Recon Scan**) that only your
   hero can paint on the frontline.
5. **Field Symbiosis**: Allied Medics heal your hero when you duck back to the
   wave; friendly waves draw turret/tank aggro so you can strike safely.

---

## 4. Campaign Structure (10 Handcrafted Missions)

A tight 10-mission arc mixing all proven single-hero RTS archetypes so no two
consecutive missions feel the same:

| # | Mission | Archetype | Allied Presence | Key Twist / Unlock |
| :-: | --- | --- | --- | --- |
| **1** | **Silent Entry** | Commando Sabotage | Reinforcements after AA falls | Teaches perma-cloak, sensor tower radii, Snipe, and Blink; unlocks *EMP*. |
| **2** | **Prison Break** | *Breakout* Lane Push | Autonomous AI base + waves | Clear 2 forward outposts; rescue Cell Blocks A & B to add Tanks & Buggies to ally waves; late-mission Nukes. |
| **3** | **Blackout Harbor** | Commando Sabotage (*Hampton Roads*) | Naval strike + drop-pod squad | Destroy radar/power to blind base; red barrels & garrisons; bonus objective to solo with hero only. |
| **4** | **Sublevel Zero** | Installation Dungeon Crawl | None (rescued allies only) | Corridor stealth, laser tripwires, mid-mission Armory Box, unlocks *Hack / Dominate*. |
| **5** | **Iron Hijack** | Domination Puzzle (*Ghost of a Chance*) | Small escorted strike team | Dominate enemy Recon Drones, Siege Tanks, and a Heavy Mech to break fortified high-ground chokes. |
| **6** | **Dead Drop** | Escape / Extraction | Allied perimeter at exit | Race out of a collapsing facility past pursuit patrols using Blink/cliff-jumps; unlocks *Turbo Jumpsuit*. |
| **7** | **Gridlock** | *Breakout* Two-Lane Push | Autonomous AI base (2 lanes) | Flip between East & West lanes to keep both ally waves alive; capture a Nuke Silo to break the central citadel. |
| **8** | **Ghost Protocol** | Stealth Infiltration + Rival Boss | None | Multi-room facility (*In the Enemy's Shadow*), Armory Boxes, rival cloaked assassin boss duel. |
| **9** | **Power Up** | Sabotage → Allied Surge (*Stuttgart*) | Dormant allied base | Solo Phase 1 with no radar to rescue Engineers & power up abandoned ally base + Orbital Strike array. |
| **10** | **Apex Citadel** | Boss Fortress Siege | Full upgraded AI ally waves | Multi-phase fortress & mech-boss with telegraphed attacks, allied wave pushes, and painted Nuke/Orbital finishes. |

---

## 5. Controls, Camera & Readability

- **Scrollable Maps with Smart Follow Camera**: Maps are larger than one phone
  screen (e.g., `40 × 90` tiles for lane-push missions or `60 × 60` for facility
  infiltrations). The camera smoothly tracks the hero, with optional pan-ahead
  drag and a 1-tap snap-back button.
- **Phone Controls (Portrait)**:
  - **Tap ground**: move hero (pathfinds cleanly around walls/cliffs).
  - **Tap enemy / object**: attack or interact (armory box, gate switch, rescue
    cell).
  - **Bottom thumb bar**: 4 ability buttons (`Snipe`, `Hack`, `EMP`, `Blink`) +
    1 `Calldown` button. Targeted abilities support **tap-button → tap-target**
    or **drag-from-button** with live range/AoE preview.
  - **Hacked Unit**: when a unit is dominated, it automatically follows and
    assists your hero, and tapping a small portrait lets you give it a 1-tap
    move/attack order.
- **Desktop Controls**: Right-click move/attack (or left-click), `Q/W/E/R` for
  abilities, `F` for Calldown, `Space` to snap camera to hero, `Tab` to command
  a hacked unit.
- **Visual Clarity**:
  - Detector rings drawn crisp on the ground (red = active, blue/dashed =
    EMP-disabled).
  - Enemy sightlines/telegraphs (boss AoE cones, sniper laser lock-ons, Nuke
    warning dots) are always high-contrast and readable.

---

## 6. Factions & Enemy Roles

Keeping the existing three-faction sci-fi visual identity and baked pixel
sprites:

- **Enemy Infantry & Light Patrols** (*Troopers, Runners, Spitters*): Dangerous
  only if you're detected; great targets for EMP + AoE or Hijacked splash units.
- **Detectors** (*Sensor Towers, Patrolling Recon Drones, Laser Gates*): Primary
  puzzle pieces; always high-priority Snipe/EMP targets.
- **Lane Stoppers** (*Siege Tanks, Bunkers, Heavy Walkers, Barricades*): Shut
  down your AI ally's waves until your hero flanks, hacks, or sabotages them.
- **Specialists & Bosses** (*Enemy Ghosts/Assassins with EMP, Shielded Psionic
  Elites, Fortress Bosses*): Force active Blink dodges, loadout swaps, and
  ability timing.

---

## Open / To Tune in Prototype

- **Exact Energy vs. Cooldown model**: Should hero abilities share a single
  regenerating **Energy pool** (like Tosh/Nova, encouraging resource choices and
  *Consumption*/Medkit pickups) or use **independent cooldowns** (simpler on a
  phone)?
- **Mission 1 Prototype Scope**: Build **Mission 2 ("Prison Break" — the
  *Breakout* slice)** first as our vertical slice, since it exercises every core
  pillar at once (perma-cloak, detectors, 4-button kit, AI ally base & waves,
  outpost capture, prisoner rescue, and Nuke calldown).
