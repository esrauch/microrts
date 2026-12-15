# BREACH BOYZ — Classic *Lemmings* Puzzle Design Specification

> *"Good Vibrations, Bad Structural Integrity."*
>
> Grounded in [LEMMINGS_PUZZLE_DESIGN_AUDIT.md](LEMMINGS_PUZZLE_DESIGN_AUDIT.md) (1,278 early-era *Lemmings* walkthroughs). This document specifies the redesigned core loop, 6-verb explosive Space Orc kit, binary light-combat rules, portrait-native vertical fortress topology, 20-tower campaign, and automated puzzle-quality CI gates for **BREACH BOYZ**.

---

## 1. Core Premise: Breach Quota (Classic Exit + Space Orc Twist)

Classic *Lemmings* works because it is a **deterministic stream-topology puzzle**: a predictable stream of dumb walkers collides with readable terrain, and the player reshapes the machine so `N` of `M` units reach the goal.

**BREACH BOYZ** preserves that exact mathematical backbone with an absurd Space Orc twist:

- **Win Condition — Breach Quota (`N / M`):** Route at least **`N` Boyz** from the Drop-Pod(s) into the glowing **Reactor Core Chamber** to overload and detonate the fortress.
- **Core Shield Rule (Anti-Cheese Invariant):** Reactor Cores are encased in **anti-ordnance void shields**—completely immune to Orbital Junk drops, Squig blasts from outside, or ranged cheese. **The Boyz themselves are the payload**: each Boy who dives into the Core chamber cheers (`"WAAAGH!!"`), overloads a capacitor bar, and disappears into the breach counter (`+1 / N`). Hit `N / N` and the whole Reactor goes supercritical!
- **Lose Condition:** Remaining potential Boyz (`in Drop-Pod + alive on field`) falls below `N - breached`, OR the stage timer hits `0:00`.
- **1–3 Star Mastery:**
  - `★` **Breach Complete:** Hit the required Breach Quota (`N / M`).
  - `★★` **Overkill Quota:** Breach `>= parBreach` Boyz (often `90%–100%` of the pod) OR clear within `parTime`.
  - `★★★` **Master Breacher:** Hit `parBreach` AND collect all optional risky **Loot Crates** on the tower.
- **Strict Determinism Rule:** Zero RNG and zero wall-clock inputs inside `src/game/`. Every fixed-timestep replay of the same input tape produces bit-identical outcomes—enabling automated solvability and timing-tolerance tests.

---

## 2. Portrait-Native Vertical Fortress Topology (`~320×480` to `380×560`)

Early *Holiday Lemmings* proved that the cleanest puzzles fit in **1 to 1.5 screens** so the player sees **Pod → Obstacles → Core** in one glance. On a `375×812` portrait phone, wide horizontal maps waste two-thirds of the viewport on empty sky and hide the Reactor Core off-screen.

Therefore, **BREACH BOYZ** commits to **tall, multi-floor vertical fortress cutaway towers**:

- **Standard Tower Canvas:** `340 × 500` logical pixels (ranging `320×460` for tight early silos up to `380×560` for multi-pod Citadels).
- **100% Single-Glance Readability on Phone:** At `~1.05×–1.15×` crisp pixel scale on `375×812` portrait, **the entire vertical tower—top Drop-Pod, all decks, hazards, enemies, and bottom/summit Reactor Core—fits on screen simultaneously** with zero horizontal panning! (A `ZOOM` button still zooms in `1.8×` on tap if desired, and desktop displays the full tower crisp & centered with room to spare.)
- **Natural Verticality:** Multi-deck Iron Directorate Spires, Scrapyard Silos, Foundry Shafts, and Void-Maw Abysses make **climbing (`ROKKIT`), digging/dropping (`DRILL`), sky-dropping (`JUNK`), and deck-holding (`NOB`)** dramatically more expressive than flat horizontal corridors.

### Terrain Materials (6 Readable Pixel Classes)
| Material | ID | Destructibility & Puzzle Role |
| --- | :---: | --- |
| `AIR` | `0` | Open shaft / interior room showing heavy-metal parallax backdrop. |
| `SOFT` | `1` | Scrap rock, sandstone, foundry brick, cavern shale. Carved by `BURNA`, `DRILL`, and `SQUIG`. |
| `REINFORCED` | `2` | Riveted heavy vault armor. **Immune to `BURNA` and `DRILL`**; shattered ONLY by `SQUIG`. |
| `STEEL` | `3` | Indestructible hazard-striped structural girders framing tower decks & shafts. |
| `GLASS` | `4` | Fragile skylight / containment window. Shattered cleanly by `JUNK`, `BURNA`, `DRILL`, `SQUIG`, or `ROKKIT` collision. |
| `LAVA` | `5` | Molten slag / Void acid sump. Vaporizes Boyz on contact—**permanently bridged into walkable `RUBBLE`** by `JUNK`. |
| `RUBBLE` | `6` | Poured scrap-buggy ramp or quenched slag causeway. Walkable and re-carvable by `BURNA` / `DRILL` / `SQUIG`. |

---

## 3. The Pure 1-Tap Deterministic 6-Verb Explosive Orc Kit

Every ability is **pure 1-tap** (zero drag-aiming, zero aim-fumble, zero pixel-hunting), directly mapping classic *Lemmings*' orthogonal puzzle roles into Space Orc explosives & light combat—while fitting cleanly onto a single 6-button mobile bottom hotbar.

| # | Ability | Classic *Lemmings* Lineage | Input | Primary Function | Emergent Dual-Use & Combat Twist |
| :---: | --- | --- | --- | --- | --- |
| **1** | **`ROKKIT`** *(Rokkit-Trailblazer)* | **Climber + Floater** *(Athlete)* | 1-tap Orc | Permanent upgrade: Orc auto-blasts vertically up sheer walls with fiery exhaust, and auto-fires retro-thrusters to land safely from any drop height. | Sends 1 invincible Trailblazer ahead to flip Power Switches, shatter Glass skylights, flank behind Shield Wardens, or trigger Klona-Vats while the herd waits safely! |
| **2** | **`NOB`** *(Shield-Nob Blocker)* | **Blocker** | 1-tap Orc | Plants a massive riveted scrap-shield permanently in place, bouncing passing Boyz back in the opposite direction. | **Blocks incoming Trooper & Sensor Turret laser fire indefinitely!** Freed non-lethally by `DRILL`ing underneath his boots (classic *Mayhem 20* trick), or cleared explosively with `SQUIG`. |
| **3** | **`JUNK`** *(Orbital Junk-Pour)* | **Builder + *L2* Filler / Glue Pourer** | 1-tap World (open sky/shaft) | Slams a flaming hot-rod scrap-buggy straight down from the top of the tower. Plugs `LAVA` into a flush walkable `RUBBLE` bridge, or pours a climbable `45°` scrap ramp on solid decks. | **Squishes any binary enemy underneath** (even armored Bunkers & Shield Wardens through open shafts/glass skylights!), AND can be dropped as a stopper mound to wall off a hazard! |
| **4** | **`BURNA`** *(Burna-Basher)* | **Basher** + Light Combat | 1-tap Orc | Roars horizontally forward carving a `22px`-tall tunnel strictly *above* his boots through `SOFT`/`GLASS`/`RUBBLE` until hitting open air, `STEEL`, or `REINFORCED`. | **Instantly roasts Troopers, Sensor Turrets, and Shield Wardens** directly ahead—ignoring the Shield Warden's frontal riot-shield! |
| **5** | **`DRILL`** *(Stompa-Drill)* | **Digger** *(+ L2 Stomper)* | 1-tap Orc | Jackhammers straight downward through `SOFT`/`GLASS`/`RUBBLE` floors until breaking into open air or hitting `STEEL`/`REINFORCED`. | **Digs classic zero-Nob holding pits** to trap the herd safely, drops Boyz onto lower floors (squishing Troopers/Wardens on touchdown!), and **frees `NOB` Blockers from underneath**! |
| **6** | **`SQUIG`** *(Red Squig-Bomber)* | **Bomber** + Heavy Combat | 1-tap Orc *(tap again to blow early)* | Orc turns crimson, hoists a shrieking Bomb-Squig, and detonates after a clear `1.5s` (or instant second tap!) in a `r=34` heavy crater that shatters **`REINFORCED`** armor. | **The ONLY infantry tool that destroys Armored Bunkers & Siege Walkers**—and clears a `NOB` Blocker when you don't have a `DRILL`! |

### Physics Invariants (Guaranteeing Zero Frustration)
- **Step-up (`10px`)**: Boyz smoothly climb `45°` poured rubble ramps, crater rims, and minor deck curbs.
- **Lethal fall height (`110px`)**: Standard Boyz splat cleanly if dropped > 1.5 tower floors without a `ROKKIT` perk, Jump-Pad, or intermediate `JUNK` catch-ramp.
- **Cancellation & Interruption (Classic Depth!):** Assigning `NOB`, `BURNA`, `DRILL`, or `SQUIG` to an already-working Orc cleanly cancels his prior action (e.g., stop a `DRILL` at exact holding-pit depth by tapping `BURNA` to carve sideways out of the pit!).
- **Generous `44px` Touch Snap + Pause-While-Assigning:** Tapping near an Orc cleanly highlights & assigns him, and you can assign abilities while **Paused** (`||`) or on **`HOLD`**—eliminating mobile fat-finger stress completely!

---

## 4. Binary Light-Combat Rules (Zero HP Bars, 100% Puzzle Clarity)

Every Iron Directorate enemy is a **deterministic, zero-HP binary puzzle obstacle**—instantly legible like a classic *Lemmings* trap, yet deeply thematic and interactive with our 6 Orc verbs:

| Enemy | Visual Telegraph | Effect on Standard Boyz | Clean Puzzle Counters | Emergent Lemmings Twist |
| --- | --- | --- | --- | --- |
| **Directorate Trooper** | Patrols short deck, bright cyan laser sightline forward | Instantly zaps any unprotected Boy entering his forward firing cone | **Shield-Nob** tanks shots forever; **Burna** roasts; **Squig** blasts; **Junk** squishes; **Flank from behind/above** (Boyz auto-krump an unguarded back!) | Only shoots *forward*—dropping behind him via `DRILL` or climbing behind via `ROKKIT` turns him into instant scrap! |
| **Sensor Turret** | Stationary tripod + glowing red laser line sweeping corridor | Instantly zaps unprotected Boyz in line-of-sight | **Shield-Nob** blocks beam so others pass/work behind him; **Burna** / **Squig** / **Junk** destroys; **Power Switch** disables linked turrets | Classic *Lemmings* timing/shield puzzle: park a `NOB` at the corridor mouth to create a safe lane! |
| **Shield Warden** | Heavy crimson tower-shield facing one direction | **Non-lethal bounce!** Shoves frontal Boyz backward like an enemy Blocker | **Burna** roasts through shield; **Squig** blasts; **Junk** squishes from above; **Flank from behind** | **Hostile Blocker Reuse:** You can intentionally use a living Shield Warden to bounce your own Boyz safely back toward a ramp or pit—saving a `NOB` charge! |
| **Armored Bunker / Siege Walker** | Riveted pillbox or heavy mech with amber warning sweep | Instantly shreds standard Boyz AND **immune to `BURNA`** | **Squig-Bomber**, **Orbital Junk squish** (via open shaft/glass), or **Ceiling Stalactite drop** | Forces real resource commitment (`SQUIG` vs. skylight routing) instead of Burna-spam. |
| **Laser Gate + Power Switch** | Vertical pulsing red barrier linked by colored wire to Switch | Vaporizes any Boy touching beam | Route a **Rokkit-Trailblazer** (or `DRILL` drop) to touch/smash the **Power Switch** | Classic *Lemmings Revolution* switch topology with zero ambiguity. |

---

## 5. Crowd Flow & Contraptions

### 5.1 3-Step Drop-Pod Switch (`HOLD` / `NORM` / `RUSH`)
Directly adapts classic *Lemmings*' Release-Rate dial (`27%–54%` of classic puzzles!) into a single thumb-friendly top-bar toggle:
- **`HOLD` (Default at Stage Start):** Hatch stays sealed while you read the entire tower and plan your first move. Also lets you release **1 single Trailblazer** (`NORM` → `HOLD`) while keeping the rest of the pod safely parked!
- **`NORM` (`1.25s` interval):** Standard steady marching cadence.
- **`RUSH` (`0.28s` interval / RR 99):** Opens the floodgates once your highway is built—packs the herd tightly behind a `NOB`, beats tight stage clocks, and delivers a glorious stampede into the Reactor Core!

### 5.2 4 Tower Contraptions (Variety Lives in the Map, Not a 50-Skill Bar)
1. **Mad-Doc Klona-Vat** (*Lemmings PS3*): Duplicates any passing Boy, **preserving `ROKKIT`, `BURNA`, `DRILL`, or `SQUIG` state** (1 clone per Orc, 3s cooldown).
2. **Momentum Tellyporta** (*Lemmings PS3*): Paired color-coded portals (`A ↔ A`, `B ↔ B`) warping Boyz across sealed `STEEL` floors while preserving facing & fall/climb momentum.
3. **Waaagh! Jump-Pad & One-Way Checkered Hatch**: Catapults Boyz cleanly across fixed gaps or up 1 deck; One-Way Hatches allow passage in one direction only.
4. **Hanging Stalactites & Risky Loot Crates**: Blasting a stalactite's ceiling anchor (`SQUIG` / `DRILL` / `JUNK`) drops a giant fang that crushes Bunkers, Walkers, or the Void-Maw Boss below; Loot Crates sit on optional off-route perches for **3-Star Mastery** and bonus ability charges.

---

## 6. Campaign Architecture: 4 Tiers × 5 Towers (20 Stages)

Modeled directly on *Lemmings* (1991)'s `Fun 1–7` onboarding ladder → constraint tightening → *Holiday Lemmings* compact 1-screen gems → *Mayhem* reused-tower inversions!

### Tier 1 — Surfin' Scrapyard (`S1–S5`): Single-Verb Onboarding Ladder
*Every stage isolates **1–2 verbs** with generous quotas (`~60%`) so every player learns the exact physical laws with zero text walls.*

| Stage | Beach-Boys-Punned Title | Active Verbs Only | Core Lesson & "Aha!" Moment |
| :---: | --- | --- | --- |
| **S1** | *Just Drill!* | `DRILL` (6) | Drop-Pod at top deck, Core directly 3 soft floors below. Tap `DRILL` to punch straight down through floors into the Core! *(Homage to Fun 1: Just dig!)* |
| **S2** | *Wouldn't It Be Bridged?* | `JUNK` (4), `BURNA` (3) | Two-deck silo with a molten lava sump and a soft scrap bulkhead. Drop 1 `JUNK` hot-rod to quench a flush lava bridge, then `BURNA` through the wall to the Core! |
| **S3** | *Tailor-Made for Nobs* | `NOB` (4), `DRILL` (4) | Twin ledges over lava—drop a `NOB` to turn Boyz away from the pit, `DRILL` down to the safe lower deck, then `DRILL` *underneath* your `NOB` (or leave him) to hit quota! *(Homage to Fun 3)* |
| **S4** | *Surfin' Rokkit U.S.A.* | `ROKKIT` (3), `BURNA` (3) | Tall shaft with a lethal drop & a Power Switch behind a wall. Upgrade 1 `ROKKIT` Trailblazer to climb up, survive the drop, flip the Switch, and `BURNA` open the route for the herd! |
| **S5** | *Catch a Squig-Wave* | `SQUIG` (4), `JUNK` (3), `BURNA` (2) | Reinforced vault door + Armored Bunker guarding the Scrapyard Core. Use `SQUIG` to crack `REINFORCED` armor & Bunker; `JUNK` builds a 45° ramp up the final step! |

### Tier 2 — Kokomo Foundry (`S6–S10`): Dual-Use Inversions & Binary Combat
*Combines the full 6-verb kit with Directorate Troopers, Sensor Turrets, and Shield Wardens—teaching Shield-Nob laser-tanking, zero-Nob holding pits, and hostile-Warden bouncing.*

| Stage | Title | Key Puzzle Archetype |
| :---: | --- | --- |
| **S6** | *Nob Vibrations* | **Shield-Nob Laser-Tank:** Corridor locked down by a Sensor Turret—plant a `NOB` at the mouth to soak shots while a `ROKKIT` Trailblazer climbs behind to roast the turret with `BURNA`! |
| **S7** | *Don't Worry, Shield-Boy* | **Hostile Blocker Reuse:** Two Shield Wardens patrol opposite decks. Use Warden #1's shield as a *free* turnaround to bounce your Boyz into a `DRILL` shaft, then squish Warden #2 with `JUNK` through a glass skylight! |
| **S8** | *I Get Drill-Around* | **Zero-Nob Containment:** Zero `NOB` charges! Dig a shallow `DRILL` holding pit (cancelling it early with `BURNA`!) to hold the herd while 1 `ROKKIT` Trailblazer clears the lower foundry traps. |
| **S9** | *2 Minutes Before Krump-Night* | **Tight Clock + `RUSH` Sync** *(Homage to Holiday '94 Frost 13)*: `90%` breach quota, tight timer, minimal `JUNK` + `BURNA`—build a catch-ramp to save a falling deck, then flip Pod to `RUSH`! |
| **S10** | *Little Deuce Foundry* | **Tier 2 Exam:** 4-story iron cathedral with Troopers, Wardens, Reinforced vault floor, and an optional Loot Crate perched above a skylight. |

### Tier 3 — Iron Citadel (`S11–S15`): Contraptions & Multi-Pod Synchronization
*Introduces Klona-Vats, Momentum Tellyportas, Laser Gates, Siege Walkers, and Twin Drop-Pods.*

| Stage | Title | Key Puzzle Archetype |
| :---: | --- | --- |
| **S11** | *Klone Around* | **Klona-Vat Amplification:** Only `1 SQUIG` & `1 ROKKIT` in your budget—prime a Boy right *before* the Mad-Doc Klona-Vat so two cloned Rokkits/Squigs crack double Reinforced vaults! |
| **S12** | *Fun, Fun, Tellyporta* | **Vertical Portal Loop:** Indestructible `STEEL` floors separate 3 Citadel levels. Route Boyz through paired Tellyportas `A`/`B` to drop behind a Siege Walker and smash a Power Switch! |
| **S13** | *Sloop John Boom* | **Twin Drop-Pod Sync:** Left and right Drop-Pods open simultaneously toward opposing hazards! Use `HOLD`/`NORM` rhythm + 1 `JUNK` bridge to merge both streams safely into the central shaft. |
| **S14** | *God Only Blows* | **Zero-Burna / Zero-Drill Precision** *(Homage to Mayhem 26: Steel Mines of Kessel)*: Only `NOB`, `JUNK`, `SQUIG`, and `ROKKIT`! Blast exact breaches with `SQUIG` while keeping enough Boyz alive for the `85%` Breach Quota. |
| **S15** | *Barbara-Blam Spire* | **5-Floor Citadel Gauntlet:** Twin Laser Gates, Siege Walker, Klona-Vat, Tellyporta bypass, and 2 off-route Loot Crates. |

### Tier 4 — Void-Maw Reef (`S16–S20`): Mayhem Remixes & Abyss Boss
*Classic *Lemmings* (1991) "Reused Tower, Inverted Solution" mastery (stripped skill budgets + `95%–100%` quotas!) culminating in the vertical Void-Maw Abyss Boss.*

| Stage | Title | Key Puzzle Archetype |
| :---: | --- | --- |
| **S16** | *Wouldn't It Be Mayhem?* | **Reused S2 Tower (Inverted!):** Same Scrapyard silo—now **zero `BURNA`, zero `NOB`, `95%` quota!** Must use `DRILL` holding pit + `ROKKIT` Trailblazer + `SQUIG` breach! |
| **S17** | *Help Me, Acid* | **Obsidian Cavern:** Stacked acid sumps & hanging stalactites; chain `JUNK` causeways and drop stalactites onto armored Bunkers below. |
| **S18** | *No Added Colours or Boyz* | **Reused S3 Tower (`100%` Quota!)** *(Homage to Mayhem 20)*: `100%` Breach Quota with `1 NOB`—you **cannot** sacrifice your Shield-Nob; you MUST loop back and `DRILL` underneath him to free him! |
| **S19** | *California Krumpin'* | **Citadel × Void Reef Collision:** Twin Drop-Pods, Klona-Vat, Tellyporta, Wardens, Siege Walker, and 3 hanging stalactites over a boiling acid trench. |
| **S20** | *Pet Sounds: KRUMP DA VOID-MAW!* | **Vertical Boss Abyss:** Colossal Void-Maw Leviathan guards the bottom chasm! Drop 3 ceiling stalactites (`SQUIG` / `DRILL`) to stun its acid-spit maw open, bridge the acid sump with `JUNK`, and flood **`12` Boyz (`RUSH`!) straight down its gullet** to blow it apart from the inside! |

---

## 7. Automated Puzzle-Quality CI Gates (Vitest Enforcement)

Per [LEMMINGS_PUZZLE_DESIGN_AUDIT.md §7.3–7.6](LEMMINGS_PUZZLE_DESIGN_AUDIT.md), every single stage change in `stages.ts` must pass five automated Vitest invariants:

1. **Strict Determinism:** Replaying any input tape twice yields byte-identical final `GameState` snapshots.
2. **No Idle Wins / No Stalls:** An idle player (after releasing `HOLD` to `NORM`) **always loses** every stage via wipeout or timeout—never wins or hangs.
3. **No 1-Tap Cheese & Smooth Scarcity Curve:**
   - Core shield makes direct toy damage to Reactor Cores strictly `0`.
   - `S1` requires `>= 1` action (pure tutorial); `S2–S5` require `>= 2` actions; `S6–S20` require `>= 3` actions (measured via recorded minimal solutions in `tests/fixtures/stage_solutions.ts`).
4. **Zero Random-Spam Wins:** Random toy spam across 5 deterministic seeds achieves **`0 / 5` wins** on every non-tutorial stage (`S2–S20`).
5. **±3-Frame (`±50ms`) Human Timing Tolerance:** Every stage has a recorded solution that **still wins when every action timestamp is shifted by `-3`, `-1`, `+1`, and `+3` frames**—automatically banning pixel-perfect timing hell!
