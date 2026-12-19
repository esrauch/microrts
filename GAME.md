# microrts: Space Orc Crusade — Game Design

An **over-the-top, light-hearted Space Orc Territory & Socket-Base
Single-Player RTS** for phone and desktop, built in TypeScript + HTML5 Canvas 2D
with gritty *StarCraft 1*–era retro pixel art inspired by Boris Vallejo, Earl
Norem, Ken Kelly, Michael Whelan, Gerald Brom, and Frank Frazetta (see
[ART.md](ART.md)).

Lead a **Linear 10-Mission Single-Player Space Orc RTS Campaign** (`M01 → M10`)
with **mission-fitted StarCraft II–authentic Hero Power Kits** and zero
roguelite RNG (no rerolls, no random quirks, no random blessings, no meta
currency). Capture **Scrap Nodes**, build **Base Pads**, fuel your **Waaagh!
Fury** through nonstop brawling to tech from `T1 → T3`, and command your
mission Commander and multi-squad Orc army against a real **Iron Directorate AI
Commander** and the **Void-Maw Leviathan**.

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
5. **Linear 10-Mission Single-Player RTS Campaign (`M01 → M10`)**:
   - Ten handcrafted RTS missions alternating classic base/boss scenarios and
     S-Tier 5-minute StarCraft II ports across **3 planetary biomes**, all
     accessible from the **Campaign Mission Select** screen with cleared (`✓`)
     tracking in `localStorage`.
   - **Mission Complete → Next Mission** and **Mission Failed → Retry Mission**
     — zero roguelite run resets, zero rerolls, zero random stat modifiers.
   - **War-Camp Rez + HQ Loss Rule**: If your Commander falls while your
     **War-Camp HQ** still stands, Da War-God drops them back at HQ after a
     `15s` timer (draining Scrap and halving Fury) while your army holds the
     line. Losing your **War-Camp HQ** — or losing Snagga on **M03's no-HQ
     stealth raid** — fails the mission for an instant **Retry Mission**.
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

## 1. The Linear 10-Mission Campaign (`M01 → M10`)

Powered by the socket-base RTS core plus three reusable scenario primitives in
`src/game/crusade_sim.ts`: **`P1` World Cycle** (`day_night` & `cryo_freeze`),
**`P2` Scheduled Rail Convoys**, and **`P3` Multi-Lock & Diagonal Tug-of-War**.

| # | Mission | SC2 Blueprint | Assigned Commander Kit | Win Condition |
| :-: | :--- | :--- | :--- | :--- |
| **M01** | **Scrapyard Breakout** | *WoL · The Outlaws* | **Warboss Gorgutz** (*WoL Raider*) | Destroy Directorate Citadel |
| **M02** | **Three Shrines of Gork** | *LotV · Temple of Unification* (`P3`) | **Highlord Gorgutz** (*LotV Alarak + Orbital*) | Lock & hold all 3 Shrines (`10s`) |
| **M03** | **Tin-Can Hijack** | *WoL · Breakout / Ghost* | **Snagga da Sneaky** (*WoL Tosh / Nova*) | No HQ; destroy 3 Reactor Cores |
| **M04** | **Da Great Scrap-Train Heist** | *WoL · The Great Train Robbery* (`P2`) | **Mekboss Zog-Wrench** (*WoL Swann / Karax*) | Derail 4 Scrap-Trains (<2 escaped) |
| **M05** | **Hold da Scrap-Fort** | *WoL · Zero Hour* | **Warboss Gorgutz** (*WoL Raider*) | Hold & crush 2 Staging Bases |
| **M06** | **Night of da Void-Squigs** | *WoL · Outbreak* (`P1`) | **Warboss Gorgutz** (*WoL Raider*) | Burn 12 Infested Huts (Day/Night) |
| **M07** | **Foundry Blitz** | *LotV · The Host* | **Mekboss Zog-Wrench** (*WoL Swann / Karax*) | Full `T1→T3` siege; crush Citadel |
| **M08** | **Cryo-Foundry Raid** | *HotS · Harvest of Screams* (`P1`) | **Primal Gorgutz** (*HotS Kerrigan*) | Smash 3 Coolant Spires (Cryo windows) |
| **M09** | **Krump da Void-Beast!** | *HotS · Supreme* | **Primal Gorgutz** (*HotS Kerrigan*) | Slay the Void-Maw Leviathan |
| **M10** | **Rak'Waaagh! Pit of Krump** | *LotV · Rak'Shir* (`P3`) | **Highlord Gorgutz** (*LotV Alarak + Orbital*) | Push diagonal duel to `100%` SE Pit |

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

## 4. Five Mission-Fitted SC2-Authentic Commander Kits

Each mission assigns the Space Orc Commander whose powers match the original
StarCraft II mission archetype (zero random quirks or stat rolls; heavy
drop-pods and orbital calldowns spend earned **Waaagh! Fury 🔥**):

| Commander & SC2 Kit | Missions | Q | W | E | R | F (Ultimate) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Warboss Gorgutz** (*WoL Raider*) | `M01`, `M05`, `M06` | **Choppa Cleave** (AoE smash) | **Waaagh! Stim** (`+45%` speed/DPS + shield) | **Drop-Pod Boyz** (`20🔥` · 2 Choppas) | **Jump Slam** (leap + `2.2s` stun) | **Rok-Drop** (`40🔥` · orbital siege blast) |
| **Highlord Gorgutz** (*LotV Alarak + Orbital*) | `M02`, `M10` | **Deadly Charge** (`125` burst lunge) | **Krump Wave** (3-tile knockback + stun) | **Overcharge** (`+110` AoE shields) | **Warp-In Boyz** (`20🔥` · Choppa + Shoota) | **Solar Lance** (`40🔥` · orbital sweep) |
| **Snagga da Sneaky** (*WoL Tosh / Nova*, perma-cloak) | `M03` | **Sneaky Snipe** (`135` / `195` vs sensors) | **Loot Ride** (Domination hijack) | **Mind-EMP** (blinds detectors `5s` + stun) | **Shadow Roll** (phase dash + stealth) | **Rok-Nuke** (`4.5s` paint, `520` + `200` struct) |
| **Mekboss Zog-Wrench** (*WoL Swann / Karax*) | `M04`, `M07` | **Tesla Zap** (4-target, bonus vs Armored) | **Betty Turret** (field Grot-Turret, max 2) | **Repair Beam** (`+95` army/pad heal) | **Telly-Mine** (blink + anti-armor mine) | **Junk-Strike** (`35🔥` · blast + `+50⚙`) |
| **Primal Gorgutz** (*HotS Kerrigan*) | `M08`, `M09` | **Leap Krump** (`115` burst lunge) | **Kinetic Blast** (`145` long-range nuke) | **Waaagh! Mend** (`+115` Hero / `+85` army heal) | **Psi-Charge** (dash + `55` AoE trail) | **Apokalypse** (`40🔥` · `320` dmg + `2.5s` stun) |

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
