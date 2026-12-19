# microrts: Space Orc Crusade — Game Design

An **over-the-top, light-hearted Space Orc Territory & Socket-Base Roguelite
RTS** for phone and desktop, built in TypeScript + HTML5 Canvas 2D with gritty
*StarCraft 1*–era retro pixel art inspired by Boris Vallejo, Earl Norem, Ken
Kelly, Michael Whelan, Gerald Brom, and Frank Frazetta (see [ART.md](ART.md)).

You are a Space Orc Warboss leading a glorious **5-Act Branching Crusade** (10
playable missions: **5 Classic Space Orc Missions + 5 S-Tier 5-Minute StarCraft
II Port Missions**) for **one booming, unhinged Cosmic War-God** who narrates
every battle like a cosmic pro-wrestling announcer. Capture **Scrap Nodes**,
build **Base Pads**, fuel your **Waaagh! Fury** through nonstop brawling to
tech from `T1 → T3`, and command both your Hero and multi-squad Orc army
against a real **Iron Directorate AI Commander** and the **Void-Maw
Leviathan**. When your Crusade falls, the War-God roasts your splat, banks your
**Glory**, and **reincarnates your soul** into a fresh, quirky Space Orc Hero.

---

## Decided Core Pillars

1. **Territory & Socket-Base RTS (*Dawn of War* / *Halo Wars* style)**:
   - Capture contested **Scrap Nodes** and forward **Outposts** across the map.
   - Build compact Space Orc structures directly on **fixed Base Pads** at your
     War-Camp HQ and captured Outposts — zero finicky grid placement on phones,
     full macro decision-making (*expand vs. fortify vs. produce vs. tech up*).
   - Upgrade your **War-Camp HQ (`T1 → T2 → T3`)** to unlock heavy vehicles,
     Mek-Shop weapon/armor research, and elite T3 shock-troops.
2. **Combat-Driven 2-Resource Economy (`Scrap ⚙` + `Waaagh! Fury 🔥`)**:
   - **Scrap ⚙** ticks passively from captured **Scrap Nodes** plus loot drops
     from smashed Directorate crates, units, and buildings. Pays for Base Pads
     and unit training.
   - **Waaagh! Fury 🔥** is earned **exclusively through active combat**, enemy
     kills, and contested captures (no passive power generators!). Fuels **HQ
     Tier upgrades (`T2 / T3`)**, **Mek-Shop tech research**, **T3 heavy
     units**, and **War-God Calldowns**. Turtling starves your tech — Da
     War-God demands a proper brawl.
3. **Hybrid Hero + Squad-Group Command**:
   - Directly command **1 Reincarnated Space Orc Hero** (4 active abilities +
     1 War-God Calldown) alongside a full **trained Orc army** (`12–30+` pop).
   - **1-Tap Squad Group Pills** (`ALL / HERO / BOYZ / DAKKA / RIGS`) plus
     `A-MOVE / HOLD / RALLY` work effortlessly with one thumb on phone, while
     desktop also supports **drag-box / click selection** and hotkeys
     (`1–5`, `A`, `H`, `Q/W/E/R/F`, `Space`).
4. **Classic Mini-RTS Battlefield Systems**:
   - **Fog of War**: Unexplored pitch-black → explored dim shroud (remembers
     terrain & spotted structures) → live vision circles around your Hero,
     squads, Outposts, and Banner Totems. Makes **Purple Kommando** scouting
     and **Recon Drones** genuinely decisive.
   - **Armor & Damage Counters**: `Light` vs. `Armored` vs. `Structure` damage
     multipliers reward mixed army comps rather than one-unit spam.
   - **Short Build Queues (`3–6s`)**: Training units queues cleanly on
     production pads with live countdown pips and auto-marches finished troops
     to your **Rally Flag**.
   - **Interactive Tap/Click Minimap**: Tap/click to snap camera across the map
     or issue cross-map squad move/attack orders.
5. **Expanded 5-Mission Roguelite Reincarnation Crusade (Campaign-Only)**:
   - Five handcrafted RTS missions with distinct twists across **3 planetary
     biomes**, separated by **War-God Intermission Blessings** and auto-saved
     between missions in `localStorage`.
   - **War-Camp Rez + HQ Loss Rule**: If your Hero falls while your **War-Camp
     HQ** still stands, Da War-God mocks you and drops a fresh body at HQ after
     a `15s` timer (draining Scrap and resetting your Fury streak) while your
     army holds the line. Losing your **War-Camp HQ** — or losing your Hero on
     **Mission 2's forward stealth raid (no HQ)** — ends the Crusade, pays out
     **Glory**, and opens the **Reincarnation Altar** + fresh **3-Hero Draft**.
6. **Real Tactical Iron Directorate AI Commander**:
   - In base missions (`M1`, `M3`, `M4`), the Iron Directorate runs an active
     AI commander that collects its own Scrap from owned nodes, trains balanced
     counter-squads, attempts to **recapture undefended Outposts/Scrap Nodes**,
     pulls defenders back when raided, and escalates `T1 → T3` over time.
   - **Mission 2** runs tight stealth patrol/detector/alarm grids; **Mission 5**
     pairs the telegraphed **Void-Maw Leviathan** boss AI with **Void Brood
     Nests** and a desperate Directorate containment escort.
7. **Legacy Archives Preservation**:
   - The 4 original SC2 proof-of-concept missions (*Breakout*, *Ghost of a
     Chance*, *Enemy Within*, *Supreme*) remain accessible via `?legacy=1` or
     the **Archives** button.

---

## 1. The 5-Act Branching Reincarnation Crusade (10 Missions)

Each of the 5 Crusade Acts offers a **Branch A (Classic)** or **Branch B (SC2
S-Tier 5-Minute Port)** deployment — selectable at the **Drop Zone** picker
before starting a run, and at every **War-God Intermission** between Acts:

### Branch A — Classic Space Orc Crusade (`M1–M5`)

| Act | Mission | Archetype & RTS Twist | Biome | HQ / Win Condition |
| :-: | :--- | :--- | :--- | :--- |
| **1A** | **Scrapyard Breakout** | *Expansion & Economy* — Capture Scrap Nodes & 2 Outposts, build your first Base Pads, out-produce an active T1–T2 Directorate garrison, and smash their Citadel. | Volcanic Scrapyard | War-Camp HQ active; destroy Directorate Citadel. |
| **2A** | **Tin-Can Hijack** | *Stealth, Sabotage & Vehicle Looting* — Forward infiltration drop (**no HQ — Hero survival critical!**). Navigate Fog of War & Sensor Turrets, free caged Boyz, hijack Siege Walkers, and blow 3 Gilded Reactor Cores. | Gilded Iron Foundry | No HQ (Hero death ends run); destroy all 3 Reactor Cores. |
| **3A** | **Hold da Scrap-Fort** | *Defense & Counter-Push* — Fortify choke pads with Scrap-Turrets and Waaagh! Totems, survive escalating Directorate siege waves from 2 flanks, then counter-push to destroy their Forward Artillery Staging Bases. | Volcanic Scrapyard | War-Camp HQ active; hold out & destroy both Staging Bases. |
| **4A** | **Foundry Blitz** | *Full `T1 → T3` Base-vs-Base Siege* — Active Iron Directorate AI commander contesting mid-map Scrap Nodes and escalating to Siege Walkers. Tech to `T3` **Mega-Nobz** & **Kustom Battle-Wagons** to crack the Grand Foundry Citadel. | Gilded Iron Foundry | War-Camp HQ active; destroy Grand Foundry Citadel. |
| **5A** | **Krump da Void-Beast!** | *Territory Survival & Apex Boss* — Establish a forward War-Camp under Fog of War, hold Scrap Nodes to fuel reinforcements against Void Brood Nests and a Directorate escort, and slay the telegraphed **Void-Maw Leviathan**. | Bioluminescent Void Crater | War-Camp HQ active; kill the Void-Maw Leviathan. |

### Branch B — S-Tier 5-Minute StarCraft II Ports (`M6–M10`)

Powered by three reusable RTS primitives in `src/game/crusade_sim.ts`:
**`P1` World Cycle** (`day_night` & `cryo_freeze`), **`P2` Scheduled Rail
Convoys**, and **`P3` Multi-Lock & Tug-of-War Zones**.

| Act | Mission | SC2 Inspiration & Primitive | Biome | HQ / Win Condition |
| :-: | :--- | :--- | :--- | :--- |
| **1B** | **Three Shrines of Gork** | *Temple of Unification* (`P3` Multi-Lock) — Capture and hold all 3 Celestial Shrines simultaneously for `10s` while fending off Directorate recapture squads. | Gilded Iron Foundry | War-Camp HQ active; lock & hold all 3 Shrines (`10s`). |
| **2B** | **Da Great Scrap-Train Heist** | *The Great Train Robbery* (`P2` Rail Convoys) — Ambush 4 Armored Scrap-Trains racing W→E across North/South iron tracks with escorts and a mid-match Kill-Squad; don't let 2 escape! | Volcanic Scrapyard | War-Camp HQ active; derail 4 Scrap-Trains (<2 escaped). |
| **3B** | **Night of da Void-Squigs** | *Outbreak* (`P1` Day/Night Cycle) — Burn 12 Infested Scrap-Huts during `40s` Day windows while defending barricaded chokes against `30s` Night swarms (Night 2 breaches the SW barricade!). | Bioluminescent Void Crater | War-Camp HQ active; destroy all 12 Infested Huts. |
| **4B** | **Cryo-Foundry Raid** | *Harvest of Screams* (`P1` Cryo-Freeze Windows) — Smash 3 Coolant Spires while exploiting `22s` Arctic Flash-Freezes that lock Directorate turrets, defenders, and AI production solid! | Gilded Iron Foundry | War-Camp HQ active; smash all 3 Coolant Spires. |
| **5B** | **Rak'Waaagh! (Pit of Krump)** | *Rak'Shir* (`P3` Diagonal Duel Tug-of-War) — Escort the War-God's Avatar across a diagonal psionic duel trench, winning clash power against the Gilded Arch-Warden & checkpoint counter-waves! | Bioluminescent Void Crater | War-Camp HQ active; push duel to `100%` (SE Pit). |

Clearing Acts 1–4 triggers a **War-God Intermission** (pick 1 of 3
game-bending **War-God Blessings**, choose Branch A or B for the next Act, and
auto-save Crusade progress to `localStorage`). Clearing Act 5A or 5B wins the
Crusade, pays a massive Glory jackpot, and unlocks the next **Crusade Tier**
(smarter/faster AI escalation, deadlier elites, bigger Glory payouts).

---

## 2. Base Pads, Tech Tree (`T1 → T3`) & Economy

### Resources
- **Scrap ⚙**: Ticks every second from captured **Scrap Nodes** (`+5⚙/s` base,
  boosted by contested mid-map Mega-Nodes) plus instant pickups from killed
  enemies, smashed crates, and razed structures.
- **Waaagh! Fury 🔥**: Earned *only* from dealing/taking combat damage, killing
  units, destroying structures, and capturing contested nodes (`0 → 100+`
  banked Fury). Slowly decays out of combat so aggression stays rewarded.

### Fixed Base Pad Structures (4 Types)
Tap any empty pad at your War-Camp HQ or a captured Outpost to construct:

| Base Pad | Cost | Tech | Role |
| :--- | :--- | :-: | :--- |
| **Boyz Hut** | `65⚙` | `T1` | Trains **Choppa Boyz**, **Shoota Boyz**, and (`T3`) **Mega-Nobz**. Extra huts parallelize build queues. |
| **Mek-Shop** | `95⚙ + 20🔥` | `T2` | Trains **Burna Boyz**, **Scrap Buggies**, and (`T3`) **Kustom Battle-Wagons**. Unlocks 3 in-mission **Mek Upgrades**. |
| **Waaagh! Banner Totem** | `55⚙` | `T1` | Adds **`+6` Pop Cap** and projects a local **Waaagh! Aura** (`+15%` attack/move speed & `+25%` Fury gain nearby). |
| **Scrap-Turret** | `70⚙` | `T1` | Fortified Grot-manned defense bunker (`Armored` structure, long range, detects nearby cloaked foes, repairable). |

### War-Camp HQ Tech Tiers
Upgraded with 1 tap from the Base dock (or by tapping your War-Camp HQ):
- **Tier 1 (`T1` — Scrapyard Brawl)**: Starting tier. Unlocks Boyz Hut,
  Waaagh! Totem, Scrap-Turret, Choppa Boyz, Shoota Boyz.
- **Tier 2 (`T2` — Mek-Yard, `110⚙ + 45🔥`, `8s`)**: Unlocks Mek-Shop, Burna
  Boyz, Scrap Buggies, and all 3 Mek-Shop tech upgrades.
- **Tier 3 (`T3` — FULL WAAAGH!, `175⚙ + 90🔥`, `10s`)**: Unlocks **Mega-Nobz**
  (at Boyz Hut), **Kustom Battle-Wagons** (at Mek-Shop), and supercharges your
  **War-God Calldown** blast radius and damage.

---

## 3. Unit Roster & Armor-Class Counters

Every unit and structure carries one of 3 armor classes — **`Light`**,
**`Armored`**, or **`Structure`** — creating crisp rock-paper-scissors army
composition:

### Space Orc Army

| Unit | Tier | Pad | Cost & Time | Pop | Armor | Specialty & Counter Role |
| :--- | :-: | :--- | :--- | :-: | :--- | :--- |
| **Choppa Boyz** | `T1` | Boyz Hut | `30⚙` · `3.0s` | `1` | `Light` | Fast melee brawlers; **bonus vs. Light**, swarm Troopers & tie up Walkers. |
| **Shoota Boyz** | `T1` | Boyz Hut | `40⚙` · `3.5s` | `1` | `Light` | Sustained ranged dakka; **bonus vs. Light & Recon Drones**, steady fire line. |
| **Burna Boyz** | `T2` | Mek-Shop | `55⚙` · `4.0s` | `2` | `Light` | Short-range splash flamers; **shreds Light swarms, Void Brood & Bunkers (Structure)**. |
| **Scrap Buggy** | `T2` | Mek-Shop | `75⚙ + 15🔥` · `4.5s` | `2` | `Armored` | Fast fire-on-the-move raider; **flanks nodes, kites melee, hunts Troopers/Drones**. |
| **Mega-Nobz** *(New)* | `T3` | Boyz Hut | `95⚙ + 30🔥` · `5.5s` | `3` | `Armored` | Towering scrap-armored shock-troops with power-klaws; **crushes Armored Walkers & Wardens**. |
| **Kustom Battle-Wagon** *(New)* | `T3` | Mek-Shop | `140⚙ + 50🔥` · `6.5s` | `4` | `Armored` | Heavy spiked Orc siege rig with Lobba artillery + twin dakka; **demolishes Structures & Armored lines**. |
| **Grot-Turret** *(Scrap-Mek / Pad)* | `T1` | Pad / Skill | `70⚙` (pad) | `0` | `Structure` | Automated point-defense cannon covering bases, chokes, and Scrap Nodes. |

### Enemy Factions
- **Iron Directorate**:
  - **Tin-Can Troopers** (`Light`, ranged rifles — versatile backbone)
  - **Shield Wardens** (`Armored`, tower shields + shock-baton stun — frontline wall)
  - **Recon Drones** (`Light`, hovering flying detectors — reveal Fog & Purple Kommando)
  - **Siege Walkers** (`Armored`, dual artillery shoulder cannons — heavy anti-group / anti-structure; hijackable by Purple Kommando!)
  - **Structures** (`Structure`): Directorate Outposts, Bunkers, Sensor Turrets (single-layer red detector union), Gilded Reactor Cores, Artillery Staging Bases, and Citadels.
- **Wild Space-Monsters**:
  - **Void Brood** (`Light`, fast swarm skitterers from Void Nests)
  - **Void-Maw Leviathan** (`Armored` Boss, telegraphed Acid Cone Spit, Burrow Tremor Slam, and 120° Tail Sweep)

---

## 4. The 3 Reincarnation Hero Classes

Every reincarnation drafts **3 Hero Candidates** combining one of **3 Hero
Classes** + a random **Reincarnation Quirk** (1 funny upside + 1 funny downside,
*Rogue Legacy* style; see [UPGRADES.md](UPGRADES.md)).

| Class | Playstyle | Q (Core Strike) | W (Signature Trick) | E (Disrupt / Utility) | R (Mobility / Dodge) | F (War-God Calldown) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Mega-Boss** | Loud frontline brawler & army buffer | **Big Choppa Cleave** — wide armor-breaking smash | **Waaagh! Horn** — nearby army `+45%` speed & shields (`6s`) | **Headbutt Stun** — heavy AoE stun + knockback | **Jump-Pack Slam** — rocket-leap over cliffs/chokes & crush landing | **Meteor Rok-Drop** — flaming asteroid onto painted target |
| **Purple Kommando** | Perma-cloak scout, sniper & vehicle looter | **Silenced Dakka Snipe** — long-range priority kill on detectors & elites | **Loot & Hijack** — steal 1 enemy Siege Walker/Turret into your army | **Smoke-Squig EMP** — stuns foes & blinds Sensor Turrets (`4.5s`) | **Sneaky Tumble** — phase-roll through fire, cliffs, and boss AoEs | **Dakka-Bomb Barrage** — heavy orbital saturation strike |
| **Scrap-Mek** | Mad duct-tape inventor & base multiplier | **Kustom Zap-Blasta** — piercing chain-lightning arc | **Drop Grot-Turret** — deploys a temporary field Scrap Turret (max 2) | **Duct-Tape Repair Wave** — heals Hero, army, vehicles & nearby Base Pads | **Tellyporta Hop** — blink teleport leaving a live **Squig-Mine** | **Orbital Junk-Heap** — explosive scrap rain + instant Scrap windfall |

---

## 5. Controls, HUD & Phone/Desktop Ergonomics

- **Squad Selection & Orders**:
  - **1-Tap Group Pills** (always visible): `ALL`, `HERO`, `BOYZ` (Choppas/Mega-Nobz),
    `DAKKA` (Shootas/Burnas), `RIGS` (Buggies/Battle-Wagons/Hijacked Walkers).
  - **Desktop Extra**: Left-drag box selection, click individual units, `1–5`
    group hotkeys, `A` Attack-Move, `H` Hold Position, `Space` center on Hero,
    right-click move/focus-attack.
  - **Phone**: Tap ground to move/attack-move selected group; tap enemy/node to
    focus or capture; toggle `A-MOVE / HOLD / RALLY` next to group pills.
- **Base Pads & Production HUD**:
  - **On-Map Pad Popover**: Tap/click any empty or built Base Pad directly on
    the battlefield to open a crisp contextual build/repair/sell popover right
    above the pad.
  - **Phone (`375×812`)**: A 1-tap **`COMBAT` / `BASE`** toggle on the bottom
    dock cleanly flips between **Pinned Hero Abilities (`Q/W/E/R/F`)** and
    **HQ Tier + Unit Production Queue + Mek Upgrades**, keeping maximum
    battlefield sightlines.
  - **Desktop (`≥900px`)**: Both **Combat Abilities** and **Base/Train Queue**
    render side-by-side along the bottom console.
- **Interactive Minimap**: Shows explored Fog of War, Scrap Node ownership,
  structures, Hero, and unit blips. Tap/click to jump camera; right-click (or
  Rally-tap) to order squads across the map.
- **Procedural Retro Audio**: Synthesized Web Audio retro SFX (choppa clangs,
  dakka bursts, flame roars, artillery blasts, build chimes, War-God horn
  stings) with 1-tap mute toggle in the top bar.
