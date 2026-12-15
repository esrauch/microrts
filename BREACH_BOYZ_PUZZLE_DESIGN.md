# BREACH BOYZ — Classic *Lemmings* Puzzle Design Specification

> *"Good Vibrations, Bad Structural Integrity."*
>
> Grounded in [LEMMINGS_PUZZLE_DESIGN_AUDIT.md](LEMMINGS_PUZZLE_DESIGN_AUDIT.md) (1,278 *Lemmings* walkthroughs, including *Lemmings: The Puzzle Adventure* & *Lemmings Touch*) and enforced by **[LEVEL_DESIGN_CRITERIA.md](LEVEL_DESIGN_CRITERIA.md)**. This document specifies the core loop, the **6 War-Glyph tile orders** (the player paints orders onto the tower, never onto individual Boyz), binary light-combat rules, continuous-physics portrait tower topology, 20-tower campaign, and automated puzzle-quality CI gates for **BREACH BOYZ**.

---

## 1. Core Premise: Breach Quota (Classic Exit + Space Orc Twist)

Classic *Lemmings* works because it is a **deterministic stream-topology puzzle**: a predictable stream of dumb walkers collides with readable terrain, and the player reshapes the machine so `N` of `M` units reach the goal.

**BREACH BOYZ** preserves that exact mathematical backbone with an absurd Space Orc twist:

- **Glory Is in the Core (the tone):** You are the **War-God**. Your Boyz are foolish chargers who *want* a glorious death, and the only death worth singing about is diving into the enemy's Reactor Core. Splatting off a ledge or fizzling in lava is a *shameful* death (played for laughs: a sad trombone, a tiny "oops"), so the quota is the count of Boyz who reach a **glorious** end. Late-tier 100% quotas read as "every Boy gets his glory", not "keep everyone alive".
- **Win Condition — Breach Quota (`N / M`):** Route at least **`N` Boyz** from the Drop-Pod(s) into the glowing **Reactor Core Chamber** to overload and detonate the fortress.
- **Core Shield Rule (Anti-Cheese Invariant):** Reactor Cores are encased in **anti-ordnance void shields**—completely immune to Squig blasts, buried scrap, Burna fire, falling stalactites, or any other glyph effect. **The Boyz themselves are the payload**: each Boy who dives into the Core chamber cheers (`"WAAAGH!!"`), overloads a capacitor bar, and disappears into the breach counter (`+1 / N`). Hit `N / N` and the whole Reactor goes supercritical!
- **Lose Condition:** Remaining potential Boyz (`in Drop-Pod + alive on field`) falls below `N - breached`, OR the stage timer hits `0:00`.
- **1–3 Star Mastery:**
  - `★` **Breach Complete:** Hit the required Breach Quota (`N / M`).
  - `★★` **Overkill Quota:** Breach `>= parBreach` Boyz (often `90%–100%` of the pod) OR clear within `parTime`.
  - `★★★` **Master Breacher:** Hit `parBreach` AND collect all optional risky **Loot Crates** on the tower.
- **Strict Determinism Rule:** Zero RNG and zero wall-clock inputs inside `src/game/`. Every fixed-timestep replay of the same input tape produces bit-identical outcomes—enabling automated solvability and timing-tolerance tests.

---

## 2. Portrait-Native Vertical Fortress Topology (`336×504`, an `8×12` Block Grid)

Early *Holiday Lemmings* proved that the cleanest puzzles fit in **1 to 1.5 screens** so the player sees **Pod → Obstacles → Core** in one glance. On a `375×812` portrait phone, wide horizontal maps waste two-thirds of the viewport on empty sky and hide the Reactor Core off-screen.

Therefore, **BREACH BOYZ** commits to **tall, multi-floor vertical fortress cutaway towers**:

- **One Tower Size, One Block Size:** every tower is **`336 × 504` logical pixels**, an **`8 × 12` grid of `42px` blocks** (close to *Lemmings: The Puzzle Adventure*'s `8×14` portrait grid). Physics stays **continuous destructible-pixel**, but all architecture (decks, walls, shafts, chambers) and all orders snap to whole blocks, so every drop and span is countable by eye. A `42px` block is also a comfortable thumb target.
- **Crisp, Integer Display:** the tower is drawn at **1 CSS pixel per logical pixel** (`336` CSS px wide inside a `375` px phone), which is a whole number of device pixels on `2×` and `3×` screens: no blurred or uneven pixel art. Height `504` plus the top bar and hotbar fits a `375×812` screen, so **the whole tower (Drop-Pod, chambers, hazards, enemies, Core) is visible at once** with no panning. Desktop centres it at an integer scale (`2×` or `3×`).
- **Natural Verticality & Real Drop Risk:** Multi-room Iron Directorate Spires, Scrapyard Silos, Foundry Shafts, and Void-Maw Abysses deliberately mix safe (`<= 3` blocks, `<= 126px`) and lethal (`>= 4` blocks, `>= 168px`) drops so **climbing & gliding (`ROKKIT`), digging (`DRILL`), interior ramping (`JUNK`), and deck-holding (`NOB`)** all carry real puzzle weight. The splat threshold is **`147px` (3.5 blocks)**, halfway between the two, so block-aligned geometry is never ambiguous. *(The code currently uses `FALL_SPLAT_HEIGHT = 130`; see ROADMAP.)*

### Terrain Materials (6 Readable Pixel Classes)
| Material | ID | Destructibility & Puzzle Role |
| --- | :---: | --- |
| `AIR` | `0` | Open shaft / interior room showing heavy-metal parallax backdrop. |
| `SOFT` | `1` | Scrap rock, sandstone, foundry brick, cavern shale. Carved by `BURNA`, `DRILL`, and `SQUIG`. |
| `REINFORCED` | `2` | Riveted heavy vault armor. **Immune to `BURNA` and `DRILL`**; shattered ONLY by `SQUIG`. |
| `STEEL` | `3` | Indestructible hazard-striped structural girders framing tower decks & shafts. |
| `GLASS` | `4` | Fragile skylight / containment window. Shattered cleanly by `BURNA`, `DRILL`, `SQUIG`, or a `ROKKIT` Boy flying into it. |
| `LAVA` | `5` | Molten slag / Void acid sump. Vaporizes Boyz on contact—**permanently bridged into walkable `RUBBLE`** by `JUNK`. |
| `RUBBLE` | `6` | Poured scrap-buggy ramp or quenched slag causeway. Walkable and re-carvable by `BURNA` / `DRILL` / `SQUIG`. |

---

## 3. War-Glyphs: Tile Orders, Not Orc Jobs

**You never touch a Boy.** As the War-God you paint **War-Glyphs** (orders) onto tiles of the tower. The first Boy who reaches a glyph obeys it. This is *Lemmings: The Puzzle Adventure*'s tile-instruction model, and it is the core control decision:

- **It matches the premise:** foolish chargers can't be steered, only *baited*. You shape the world they run through.
- **It removes the worst phone input:** hitting a moving `25px` sprite inside a crowd. A glyph target is a fixed `42px` block.
- **It makes plans readable and testable:** a whole solution is visible on the tower before you open the pod, and a recorded solution is a list of tiles, not orc ids.

### 3.1 Placement Rules
- **Where:** on any empty `AIR` block a Boy can occupy: a **standing tile** (directly above solid ground) or, for `ROKKIT` only, an open **shaft tile** a falling Boy passes through.
- **When:** at any time, including on `HOLD` and while paused. Planning the first glyphs before releasing the pod is the normal opening move.
- **Direction:** `BURNA` and `JUNK` glyphs carry an arrow (`◀` / `▶`). They default to "the triggering Boy's facing"; **tap a placed glyph to cycle** `facing → ◀ → ▶`.
- **Undo:** an **unfired** glyph can be removed with the `UNDO` button (refunds the charge). Fired glyphs are spent.
- **Charges:** each stage grants a fixed number of each glyph (Criterion 4 caps the slack).

### 3.2 Trigger Rules (Deterministic)
- A glyph fires on the **first Boy whose body centre enters its tile** on a sim step; ties go to the lowest Boy id. It is then spent, except `NOB` (below).
- **Skip rule:** a glyph never fires on a Boy who already has that ability (a second `ROKKIT` glyph waits for the next Boy).
- **Cancellation by placement:** a Boy busy with an order who enters another glyph's tile switches to the new order. This is how you stop a dig at a set depth: a `DRILL` glyph with a `NOB` glyph one block below makes a **holding pit** whose occupant becomes a Nob.
- **Glyphs on a Nob's tile** apply to the Nob himself. A `DRILL` glyph on a Nob's tile makes him dig down out of position, freeing the crowd (the classic *Mayhem 20* trick).
- Only `ROKKIT` fires on a falling Boy (a floater save mid-fall). All other glyphs need the Boy standing in the tile.

### 3.3 The Six Glyphs
| # | Glyph | Classic *Lemmings* Lineage | Effect on the Boy Who Triggers It | Dual Use & Combat Twist |
| :---: | --- | --- | --- | --- |
| **1** | **`ROKKIT`** *(Trailblazer)* | **Climber + Floater** | Permanent upgrade: climbs sheer walls on rocket exhaust and retro-thrusts to land safely from any height. | Place it in a shaft to save a falling Boy; send one Trailblazer ahead to flip Power Switches, flank Shield Wardens, or trigger Klona-Vats while the crowd waits. |
| **2** | **`NOB`** *(Shield-Nob)* | **Blocker** | Plants a riveted scrap-shield and stays in that tile, bouncing passing Boyz back. Stays until freed. | **Soaks Trooper and Sensor Turret fire indefinitely.** Freed by a `DRILL` glyph on his tile (he digs out) or cleared by a `SQUIG`. Also the pit-stopper in the cancellation rule. |
| **3** | **`JUNK`** *(Scrap-Ramp)* | **Builder + *L2* Filler + *Puzzle Adventure* Stairs** | Dumps scrap from his hands: a **`45°` ramp rising 3 blocks** in the glyph's direction, or, if the next block ahead is `LAVA` or open gap, a **flush bridge up to 3 blocks long**. Works **indoors under ceilings** (no sky-drop). | Interior stairs to a higher deck; plugs lava; the ramp's far end is a wall that **turns Boyz around**; scrap poured onto a Trooper or Warden standing in those blocks **buries** him. |
| **4** | **`BURNA`** *(Burna-Basher)* | **Basher** + Light Combat | Torches forward in the glyph's direction, carving a 1-block-tall tunnel through `SOFT` / `GLASS` / `RUBBLE` until `STEEL`, `REINFORCED`, or 4 blocks. | **Roasts Troopers, Sensor Turrets and Shield Wardens** in the tunnel, ignoring the Warden's frontal shield. |
| **5** | **`DRILL`** *(Stompa-Drill)* | **Digger** *(+ L2 Stomper)* | Digs straight down through `SOFT` / `GLASS` / `RUBBLE` until he breaks into open air, hits `STEEL` / `REINFORCED`, or enters another glyph's tile. | Drops Boyz onto lower decks (**squashing** a Trooper or Warden he lands on); with a stopper glyph below, makes holding pits; on a Nob's tile, frees the Nob. |
| **6** | **`SQUIG`** *(Squig-Bomber)* | **Bomber** + Heavy Combat | Hoists a shrieking Bomb-Squig and **detonates after a fixed `1.5s`** (no second tap: timing-free) in a crater of radius `1.5` blocks that shatters **`REINFORCED`**. The Boy dies (shamefully, unless the blast opens the Core). | **The only glyph that breaks Armored Bunkers, Siege Walkers and stalactite anchors** at range, and the fallback for clearing a Nob. |

### 3.4 Physics Invariants (Guaranteeing Zero Frustration)
- **Continuous Physics on a Countable Grid:** motion, craters and rubble stay continuous; architecture and glyphs snap to the `42px` block grid so fall heights, tunnel lengths and ramp heights are legible by eye.
- **Step-up (`10px`):** Boyz climb `45°` ramps, crater rims and small curbs.
- **Lethal fall:** `<= 3` blocks safe, `>= 4` blocks SPLAT (threshold `147px`) unless `ROKKIT`, a Jump-Pad, or a catch-ramp intervenes.
- **Touch:** a tap selects one block (highlighted before it commits); glyphs can be placed while paused or on `HOLD`; `UNDO` refunds an unfired glyph.

## 4. Binary Light-Combat Rules (Zero HP Bars, 100% Puzzle Clarity)

Every Iron Directorate enemy is a **deterministic, zero-HP binary puzzle obstacle**—instantly legible like a classic *Lemmings* trap, yet deeply thematic and interactive with our 6 War-Glyphs:

| Enemy | Visual Telegraph | Effect on Standard Boyz | Clean Puzzle Counters | Emergent Lemmings Twist |
| --- | --- | --- | --- | --- |
| **Directorate Trooper** | Patrols short deck, bright cyan laser sightline forward | Instantly zaps any unprotected Boy entering his forward firing cone | **Shield-Nob** tanks shots forever; **Burna** roasts; **Squig** blasts; **Junk** buries him under a ramp; **Flank from behind/above** (Boyz auto-krump an unguarded back!) | Only shoots *forward*: drop on him with `DRILL` or climb behind him with `ROKKIT`. |
| **Sensor Turret** | Stationary tripod + glowing red laser line sweeping corridor | Instantly zaps unprotected Boyz in line-of-sight | **Shield-Nob** blocks beam so others pass/work behind him; **Burna** / **Squig** / **Junk** destroys; **Power Switch** disables linked turrets | Classic *Lemmings* timing/shield puzzle: park a `NOB` at the corridor mouth to create a safe lane! |
| **Shield Warden** | Heavy crimson tower-shield facing one direction | **Non-lethal bounce!** Shoves frontal Boyz backward like an enemy Blocker | **Burna** roasts through shield; **Squig** blasts; **Junk** buries him; **`DRILL` drop** squashes him; **Flank from behind** | **Hostile Blocker Reuse:** You can intentionally use a living Shield Warden to bounce your own Boyz safely back toward a ramp or pit—saving a `NOB` charge! |
| **Armored Bunker / Siege Walker** | Riveted pillbox or heavy mech with amber warning sweep | Instantly shreds standard Boyz AND **immune to `BURNA`** | **Squig-Bomber** or a **Ceiling Stalactite drop** | Forces real resource commitment (a `SQUIG` glyph, or routing a Trailblazer to a stalactite anchor) instead of Burna-spam. |
| **Laser Gate + Power Switch** | Vertical pulsing red barrier linked by colored wire to Switch | Vaporizes any Boy touching beam | Route a **Rokkit-Trailblazer** (or a Boy dropped by `DRILL`) onto the **Power Switch** | Classic *Lemmings Revolution* switch topology with zero ambiguity. |

---

## 5. Crowd Flow & Contraptions

### 5.1 3-Step Drop-Pod Switch (`HOLD` / `NORM` / `RUSH`)
Directly adapts classic *Lemmings*' Release-Rate dial (`27%–54%` of classic puzzles!) into a single thumb-friendly top-bar toggle:
- **`HOLD` (Default at Stage Start):** Hatch stays sealed while you read the entire tower and plan your first move. Also lets you release **1 single Trailblazer** (`NORM` → `HOLD`) while keeping the rest of the pod safely parked!
- **`NORM` (`1.25s` interval):** Standard steady marching cadence.
- **`RUSH` (`0.28s` interval / RR 99):** Opens the floodgates once your highway is built—packs the herd tightly behind a `NOB`, beats tight stage clocks, and delivers a glorious stampede into the Reactor Core!

### 5.2 4 Tower Contraptions (Variety Lives in the Map, Not a 50-Skill Bar)
1. **Mad-Doc Klona-Vat** (*Lemmings PS3*): Duplicates any passing Boy, **preserving the order he's carrying** (`ROKKIT` upgrade, a lit `SQUIG`, an active `BURNA` or `DRILL`), 1 clone per Boy, 3s cooldown. One glyph placed just before the vat effectively buys two.
2. **Momentum Tellyporta** (*Lemmings PS3*): Paired color-coded portals (`A ↔ A`, `B ↔ B`) warping Boyz across sealed `STEEL` floors while preserving facing & fall/climb momentum.
3. **Waaagh! Jump-Pad & One-Way Checkered Hatch**: Catapults Boyz cleanly across fixed gaps or up 1 deck; One-Way Hatches allow passage in one direction only.
4. **Hanging Stalactites & Risky Loot Crates**: Blasting a stalactite's ceiling anchor (a `SQUIG` nearby, or a `DRILL` glyph that digs up into it from the deck above) drops a giant fang that crushes Bunkers, Walkers, or the Void-Maw Boss below; Loot Crates sit on optional off-route perches for **3-Star Mastery** and bonus ability charges.

---

## 6. Campaign Architecture: 4 Tiers × 5 Towers (20 Stages)

Modeled directly on *Lemmings* (1991)'s `Fun 1–7` onboarding ladder → constraint tightening → *Holiday Lemmings* compact 1-screen gems → *Mayhem* reused-tower inversions!

### Tier 1 — Surfin' Scrapyard (`S1–S5`): Single-Glyph Onboarding Ladder
*Every stage isolates **1–2 glyphs** with forgiving quotas (`60–75%`) so every player learns the exact physical laws with zero text walls. Budgets below are targets: once a tower is built, trim each to its recorded minimal solution `+ <= 2` (Criterion 4).*

| Stage | Beach-Boys-Punned Title | Glyph Budget (target) | Core Lesson & "Aha!" Moment |
| :---: | --- | --- | --- |
| **S1** | *Just Drill!* | `DRILL` ×4 (min 3) | Drop-Pod at top deck, Core 3 soft floors below. Paint a `DRILL` glyph on each floor's standing tile and watch the first Boy punch through, deck by deck. *(Homage to Fun 1: Just dig!)* |
| **S2** | *Wouldn't It Be Bridged?* | `JUNK` ×2, `BURNA` ×2 (min 1 + 1) | Two-deck silo with a lava sump and a soft bulkhead. A `JUNK` glyph at the sump's edge makes the first Boy pour a flush bridge; a `BURNA` glyph at the bulkhead opens the Core. |
| **S3** | *Tailor-Made for Nobs* | `NOB` ×2, `DRILL` ×3 | Twin ledges over lava. A `NOB` glyph turns the crowd away from the pit; `DRILL` drops them to the safe lower deck; a `DRILL` glyph on the Nob's own tile frees him for the quota. *(Homage to Fun 3)* |
| **S4** | *Surfin' Rokkit U.S.A.* | `ROKKIT` ×2, `BURNA` ×2 | Tall shaft with a lethal 4-block drop and a Power Switch behind a wall. A `ROKKIT` glyph upgrades one Trailblazer to climb, survive the drop and flip the switch; `BURNA` opens the route. |
| **S5** | *Catch a Squig-Wave* | `SQUIG` ×3, `JUNK` ×2, `BURNA` ×1 | Reinforced vault door and an Armored Bunker. `SQUIG` cracks the armour and the Bunker; a `JUNK` ramp climbs the final 3-block step. |

### Tier 2 — Kokomo Foundry (`S6–S10`): Dual-Use Inversions & Binary Combat
*Each stage uses **2–4 glyph types** drawn from all six, against Directorate Troopers, Sensor Turrets and Shield Wardens: Shield-Nob laser-tanking, zero-Nob holding pits, and hostile-Warden bouncing.*

| Stage | Title | Key Puzzle Archetype |
| :---: | --- | --- |
| **S6** | *Nob Vibrations* | **Shield-Nob Laser-Tank:** Corridor locked down by a Sensor Turret—plant a `NOB` at the mouth to soak shots while a `ROKKIT` Trailblazer climbs behind to roast the turret with `BURNA`! |
| **S7** | *Don't Worry, Shield-Boy* | **Hostile Blocker Reuse:** Two Shield Wardens patrol opposite decks. Use Warden #1's shield as a *free* turnaround to bounce your Boyz into a `DRILL` shaft, then bury Warden #2 under a `JUNK` ramp poured onto his deck! |
| **S8** | *I Get Drill-Around* | **Zero-Nob Containment:** Zero `NOB` charges! Stop a `DRILL` at pit depth with a `BURNA` glyph one block below it (the cancellation rule) to make a holding pit, while one `ROKKIT` Trailblazer clears the lower foundry traps. |
| **S9** | *2 Minutes Before Krump-Night* | **Tight Clock + `RUSH` Sync** *(Homage to Holiday '94 Frost 13)*: `90%` breach quota, tight timer, minimal `JUNK` + `BURNA`—build a catch-ramp to save a falling deck, then flip Pod to `RUSH`! |
| **S10** | *Little Deuce Foundry* | **Tier 2 Exam:** 4-story iron cathedral with Troopers, Wardens, Reinforced vault floor, and an optional Loot Crate perched above a skylight. |

### Tier 3 — Iron Citadel (`S11–S15`): Contraptions & Multi-Pod Synchronization
*Introduces Klona-Vats, Momentum Tellyportas, Laser Gates, Siege Walkers, and Twin Drop-Pods.*

| Stage | Title | Key Puzzle Archetype |
| :---: | --- | --- |
| **S11** | *Klone Around* | **Klona-Vat Amplification:** One `SQUIG` glyph for two Reinforced vaults. Place it just *before* the Klona-Vat so the clone carries a second lit Squig, one for each vault. |
| **S12** | *Fun, Fun, Tellyporta* | **Vertical Portal Loop:** Indestructible `STEEL` floors separate 3 Citadel levels. Route Boyz through paired Tellyportas `A`/`B` to drop behind a Siege Walker and smash a Power Switch! |
| **S13** | *Sloop John Boom* | **Twin Drop-Pod Sync:** Left and right Drop-Pods open simultaneously toward opposing hazards! Use `HOLD`/`NORM` rhythm + 1 `JUNK` bridge to merge both streams safely into the central shaft. |
| **S14** | *God Only Blows* | **Zero-Burna / Zero-Drill Precision** *(Homage to Mayhem 26: Steel Mines of Kessel)*: Only `NOB`, `JUNK`, `SQUIG`, and `ROKKIT`! Blast exact breaches with `SQUIG` while keeping enough Boyz alive for the `85%` Breach Quota. |
| **S15** | *Barbara-Blam Spire* | **5-Floor Citadel Gauntlet:** Twin Laser Gates, Siege Walker, Klona-Vat, Tellyporta bypass, and 2 off-route Loot Crates. |

### Tier 4 — Void-Maw Reef (`S16–S20`): Mayhem Remixes & Abyss Boss
*Classic *Lemmings* (1991) "Reused Tower, Inverted Solution" mastery: exact budgets, `95–100%` quotas (S17, S18 and S20 at **`100%`**), ending in the vertical Void-Maw Abyss Boss.*

| Stage | Title | Key Puzzle Archetype |
| :---: | --- | --- |
| **S16** | *Wouldn't It Be Mayhem?* | **Reused S2 Tower (Inverted!):** Same Scrapyard silo—now **zero `BURNA`, zero `NOB`, `95%` quota!** Must use `DRILL` holding pit + `ROKKIT` Trailblazer + `SQUIG` breach! |
| **S17** | *Help Me, Acid* | **Obsidian Cavern:** Stacked acid sumps & hanging stalactites; chain `JUNK` causeways and drop stalactites onto armored Bunkers below. **`100%` quota.** |
| **S18** | *No Added Colours or Boyz* | **Reused S3 Tower (`100%` Quota!)** *(Homage to Mayhem 20)*: `100%` Breach Quota with `1 NOB`—you **cannot** sacrifice your Shield-Nob; you MUST loop back and `DRILL` underneath him to free him! |
| **S19** | *California Krumpin'* | **Citadel × Void Reef Collision:** Twin Drop-Pods, Klona-Vat, Tellyporta, Wardens, Siege Walker, and 3 hanging stalactites over a boiling acid trench. **`95%` quota.** |
| **S20** | *Pet Sounds: KRUMP DA VOID-MAW!* | **Vertical Boss Abyss:** Colossal Void-Maw Leviathan guards the bottom chasm! Drop 3 ceiling stalactites (`SQUIG` / `DRILL`) to stun its acid-spit maw open, bridge the acid sump with `JUNK`, and flood **all `12` Boyz (`12 / 12`, `100%`, on `RUSH`)** straight down its gullet to blow it apart from the inside! |

---

## 7. Automated Puzzle-Quality CI Gates (Vitest Enforcement)

Per [LEMMINGS_PUZZLE_DESIGN_AUDIT.md §7.3–7.8](LEMMINGS_PUZZLE_DESIGN_AUDIT.md) and **[LEVEL_DESIGN_CRITERIA.md](LEVEL_DESIGN_CRITERIA.md)**, every single stage change in `stages.ts` must pass seven automated Vitest invariants:

1. **Strict Determinism:** Replaying any input tape twice yields byte-identical final `GameState` snapshots.
2. **No Idle Wins / No Stalls:** An idle player (`NORM`, zero inputs) **always loses** every stage via wipeout or timeout—never wins or hangs.
3. **Zero Core Cheese & Monotonic Tier Scarcity/Depth Curve:**
   - Core shield makes direct glyph damage (blasts, burying, fire) to Reactor Cores strictly `0`.
   - Enforces [LEVEL_DESIGN_CRITERIA.md §3](LEVEL_DESIGN_CRITERIA.md) hard Tier bounds on **Breach Quota** (`60–75%` → `80–85%` → `85–95%` → `90–100%` with `>= 3` strict `100%` stages), **Glyph Slack** (`<= +2` → `<= +2` → `<= +1` → `0/+1`, zero decoy bloat), and **Minimal Non-Pod Actions** (`T1: 1–3`, `T2: 4–6`, `T3: 5–8`, `T4: 6–10`).
4. **Balanced 6-Glyph Campaign Coverage:** Every one of the 6 glyphs is required in **`>= 6 / 20`** recorded solutions (preventing `1/20` orphan glyphs).
5. **Mandatory Premise / Remix Cross-Failure:** Replaying `S2`'s solution on `S16` (or `S3`'s on `S18`) fails (`defeat`), and ablation checks verify contraptions (`Klona-Vat`, `Tellyporta`, `Stalactites`, `Power Switches`) are strictly load-bearing.
6. **Zero Random-Spam Wins & No Short-Tap Bypass:** Random glyph spam across 5 deterministic seeds achieves **`0 / 5` wins** on every post-tutorial stage (`S6–S20`; Tier 1 is deliberately forgiving), and a bounded short-action probe verifies no hidden 1–2 glyph shortcut exists on `S5–S20`.
7. **±3-Frame (`±50ms`) Placement Tolerance:** Every stage has a recorded **glyph tape**: a list of `{ step, glyph, col, row, dir? }` placements (tiles, never Boy ids). It must still win, with every placement accepted, when every placement time is shifted by `-3`, `-1`, `+1` and `+3` frames. Because glyphs fire when a Boy *reaches* the tile, a fair stage passes easily; one that fails needs a placement timed to the frame, which is the pixel-perfect anti-pattern.

---

## 8. Tooling: Recording Solutions

The gates need a recorded glyph tape for every stage. Hand-designed puzzles are recorded, not searched for:
- **Dev tape recorder:** in dev builds, a `REC` toggle logs every glyph placement (`step, glyph, col, row, dir`) and pod switch while you play, and exports the tape as a test fixture on victory.
- **Search as a supplement:** the biased-random solver still runs as the *anti*-cheese probe (random spam, short bypasses), not as the source of the intended solution.
- **Reproducible metrics:** the stage-metrics script (quota, glyph slack, minimal actions, glyph coverage) lives in the repo and runs in CI, so post-mortems like LEVEL_DESIGN_CRITERIA §1 can be regenerated after stages change.

## 9. Teaching Each Glyph

- **One new glyph per early stage**, introduced alone (Tier 1 isolates 1–2), with the stage title naming it (*Just Drill!*, *Tailor-Made for Nobs*), exactly as *Lemmings* `Fun 1–7` did.
- **A ghost hint on first use:** the first time a glyph is available, its intended tile pulses faintly. No text walls; the War-God's one-line tip in the top bar names the goal, not the answer.
- **Failure teaches the law:** a splat shows the fall height in blocks (`4 ▼`), and a glyph that didn't fire shows why (`NO BOY REACHED IT`, `ALREADY ROKKIT`).

## 10. Naming & IP (Open Decision Before Shipping)

Fine for a prototype, but a real risk for a commercial release:
- **"BREACH BOYZ" and every stage title** parody the Beach Boys (*Kokomo*, *Pet Sounds*, *Sloop John B*, *Wouldn't It Be Nice*, *Barbara Ann*). Song-title parody invites trademark and marketing trouble at scale.
- **Warhammer 40,000 Ork vocabulary** is the core naming: *Boyz*, *Nob*, *Squig*, *Rokkit*, *Krump*, *Waaagh*, *Tellyporta*. An earlier design doc limited these to a licensed skin.
- **[ART.md](ART.md) directs the art at named, living artists.** Describe the qualities instead.

Pick original names and an art description before any public release.

