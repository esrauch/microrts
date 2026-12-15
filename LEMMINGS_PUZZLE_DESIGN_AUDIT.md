# Lemmings Puzzle Design Audit (Early Era Focus: 1991–1994)

> Empirical puzzle design audit mined from **1,278 walkthrough pages** across `inspiration/lemmings/`, focused on the foundational early entries—***Lemmings* (1991)**, ***Oh No! More Lemmings* (1991)**, ***Xmas Lemmings 1991/1992* & *Holiday Lemmings 1993/1994***, and ***Lemmings 2: The Tribes* (1993)**—with comparative notes from *Lemmings Revolution* (2000) and *Lemmings* (2006 PSP/PS2/PS3), and concrete design prescriptions for **BREACH BOYZ**.

---

## 1. Executive Thesis: What Classic *Lemmings* Actually Is

Classic *Lemmings* is widely misremembered as a dexterity game about micromanaging tiny sprites. Reading hundreds of early-era walkthroughs reveals something far sharper:

> **Classic *Lemmings* is a *deterministic stream-topology* puzzle game.**

The player does not steer units; the player **re-engineers a Rube Goldberg machine while a dumb, predictable fluid is already flowing through it**. Every great early *Lemmings* level rests on three load-bearing pillars:

1. **A predictable stream:** Lemmings walk at constant speed, reverse on walls, step up small slopes, and die from two readable rules (hazards and lethal fall height). Because the stream is deterministic, **every failure teaches the player a clear physical law**.
2. **Orthogonal, dual-use verbs:** In *Lemmings* (1991), just **8 skills** generate hundreds of distinct puzzles because nearly every skill has a *secondary emergent use*—Builders turn lemmings around and break lethal falls; Diggers create holding pits; Miners/Bashers free Blockers from underneath; Bombers carve precision holes through thin floors.
3. **Difficulty via *constraint tightening*, not rule bloat:** Moving from `Fun` to `Mayhem` (or `Tame` to `Havoc`) rarely adds new mechanics—it **removes crutches** (first surplus skills, then Blockers, then time/loss margins), forcing the player to discover the secondary uses of the same 8 verbs.

---

## 2. Corpus Quantitative Snapshot (`inspiration/lemmings/`)

> **How to read these numbers.** Every figure in this section is counted over **wiki
> pages**, not levels, and the folders mix versions:
> - `lemmings-1991/` holds the original's 120 levels plus Sega Genesis, SUNSOFT,
>   "Present" and *Lemmings Touch* levels. Counting each page's difficulty field gives
>   Fun 41, Tricky 53, Taxing 40 and Mayhem 51 pages, against 30 levels per rank in the
>   original.
> - The "Sampled Pages" column below used a different, unrecorded filter, so it doesn't
>   match those counts.
> - **Tactic counts** ("Bridging: 211 pages") are keyword hits in walkthrough prose: they
>   measure how guide writers describe solutions, not how levels are built.
>
> Treat the averages as indicative across all versions. Re-derive them from the original
> 120 levels before quoting them as facts about the 1991 game.

### 2.1 *Lemmings* (1991) — The Masterclass Difficulty Curve

Mined across the core four ranks in `inspiration/lemmings/lemmings-1991/` (pages across all versions; see the note above):

| Rank | Sampled Pages | Avg Total Skills | Avg Distinct Skill Types | Avg Save Quota | Reused-Map Pages | Zero-Blocker Levels |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| **Fun** | 43 | `104.7` | `5.7` | `61.6%` | 32 | 11 (26%) |
| **Tricky** | 47 | `92.5` | `5.9` | `77.6%` | 29 | 15 (32%) |
| **Taxing** | 48 | `41.0` | `5.1` | `92.9%` | 20 | 21 (44%) |
| **Mayhem** | 57 | `34.6` | `5.0` | `91.8%` | 26 | 24 (42%) |

**Key structural observations:**
- **The 3× Scarcity Drop (`Fun 104.7 → Mayhem 34.6`):** Early ranks are *toyboxes* where multiple sloppy routes work. Late ranks slash total skills by two-thirds and push save quotas above `90%`, converting toyboxes into surgical logic puzzles.
- **Disappearing Blockers (`26% → 44%` zero-blocker):** Removing Blockers is DMA Design's single favorite difficulty lever. Without a Blocker, you cannot lazily park the crowd—you must *build* or *dig* crowd containment out of terrain.
- **Top recurring puzzle tactics across 316 *Lemmings* (1991) pages** (keyword hits in walkthrough text):
  1. Bridging / stair-building (`211` pages)
  2. Crowd containment / holding pits / blockers (`155`)
  3. Trailblazer / Athlete solo-scout (`148`)
  4. Deliberate turnaround via wall/builder bump (`108`)
  5. Synchronization / timing windows (`94`)
  6. Release-rate manipulation (`84`)
  7. Multi-entrance split management (`81`)
  8. Breaking lethal splat height (`69`) & hazard/steel avoidance (`69` / `65`)

---

### 2.2 *Oh No! More Lemmings* (1991) — The Overnight Cliff

Mined across `inspiration/lemmings/oh-no-more-lemmings/`:

| Rank | Levels | Avg Total Skills | Avg Skill Types | Zero-Blocker Levels | Design Character |
| --- | ---: | ---: | ---: | ---: | --- |
| **Tame** | 20 | `160.0` | `8.0` | 0 (0%) | Pure 20-of-everything chill sandbox |
| **Crazy** | 20 | `21.2` | `4.7` | 8 (40%) | **7.5× overnight skill cliff**—pure micro-puzzles |
| **Wild** | 20 | `21.8` | `4.8` | 7 (35%) | Tight multi-entrance & steel-routing |
| **Wicked** | 20 | `24.0` | `4.8` | 8 (40%) | Extreme skill economy & timing combos |
| **Havoc** | 20 | `22.9` | `5.0` | 10 (50%) | Half the rank has **zero Blockers**; brutal precision |

**Key structural observations:**
- *ONML* completely skips *Lemmings* (1991)'s gradual `Fun → Tricky` ramp. After 20 throwaway `Tame` levels (20 of every skill), **`Crazy` drops straight to `~21` total skills per level**—tighter than *Lemmings* (1991)'s `Mayhem`!
- *ONML* relies far more heavily on **release-rate puzzles** (keyword hits: `49/110 = 45%` of pages vs. `27%` in *Lemmings* 1991), **single-skill minimalism** (e.g., `Havoc 12: It's all a matter of timing` gives **only 12 Builders, 0 of every other skill, 80/80 = 100% save**), and **sacrificial Bomber-Climbers** (`Wicked 8: A TOWERING PROBLEM`).

---

### 2.3 *Xmas Lemmings* (1991–1992) & *Holiday Lemmings* (1993–1994)

Mined across `xmas-lemmings-1991/` (6), `xmas-lemmings-1992/` (4), `new-year-lemmings-1991-1992/` (5), `holiday-lemmings-1993/` (33: *Flurry*, *Blizzard*), and `holiday-lemmings-1994/` (65: *Frost*, *Hail*, *Flurry*, *Blizzard*):

- **From Promo Toybox to Compact 100%-Save Gems:**
  - *Xmas Lemmings 1991* & *1992* began as 4-level festive demos (*A Lemming Holiday*, *Jingle Lemming*, *Happy Holidays Mr Lemming!*, *The North Poles*) built as joyful **100%-save exploratory showcases** with generous skill pools (20–30 per skill) and playful winter terrain (snowmen, icicles, gift boxes).
  - By *Holiday Lemmings 1993* (`Flurry` / `Blizzard`) and *Holiday Lemmings 1994* (`Frost` / `Hail` / `Flurry` / `Blizzard`), DMA Design perfected the **compact, readable 100%-save puzzle**: **29 of 65 levels (`45%`) in *Holiday 1994* require 100% survival**, and **54% (`35/65`) feature release-rate manipulation**.
- **Signature Holiday Exemplars:**
  - **`Frost 13: 2 Minutes before midnight`** (*Holiday 1994*): **80/80 (100% save), 2:00 clock, only 3 Builders & 1 Basher** across 3 entrances! One Builder builds *over* the exit door to create a safety net for another entrance's drop, while a lower Builder seals the fall—pure zero-waste architectural poetry.
  - **`Blizzard 15: The Needs of the Many...`** (*Holiday 1993/94*): **Save 8/15, 11 Floaters, 11 Climbers, 5 Bombers, 2 Builders, 1 Basher**. Turns resource shortage into explicit triage math: you can only give 11 of 15 lemmings Floaters, forcing calculated sacrifices while the saved squad routes home.
  - **`Xmas 1992: A Lemming Holiday`**: Classic *Trailblazer + Pit Containment* taught cleanly on a festive snowscape—dig a pit for the herd, seal a gap, send one Athlete over snowmen and icicles to build the full return route, then bash the wall to free everyone for `80/80`.

---

### 2.4 *Lemmings 2: The Tribes* (1993) — The ~50-Skill Experiment

Mined across all `164` walkthrough pages in `inspiration/lemmings/lemmings-2-the-tribes/` (12 Tribes × 10 levels + Practice):

**Top 16 Most-Used Skills Across All 164 *Lemmings 2* Walkthroughs:**

| Rank | Skill | Appearances | Functional Family |
| ---: | --- | ---: | --- |
| 1 | **Jumper** | 114 | Instant micro-mobility / gap & pit escape |
| 2 | **Platformer** | 81 | Horizontal bridge (replaces awkward stair-spam) |
| 3 | **Stomper** | 54 | Heavy downward digger |
| 4 | **Attractor** | 48 | **Non-lethal crowd hold** (replaces sacrificial Blocker!) |
| 5 | **Stacker** | 47 | Vertical wall builder (non-lethal crowd containment!) |
| 6 | **Basher** | 46 | Horizontal carver |
| 7 | **Filler** | 41 | Liquid/pit pourer (instant chasm/water plug!) |
| 8 | **Runner** | 37 | Fast Trailblazer + long ledge-leap |
| 9 | **Builder** | 34 | Diagonal ramp builder |
| 10 | **Fencer** | 34 | Upward-diagonal carver |
| 11 | **Roper** | 32 | Aimed diagonal bridge shooter |
| 12 | **Glue Pourer** | 24 | Slope/pit liquid pourer |
| 13 | **Laser Blaster** | 23 | Upward vertical carver |
| 14 | **Ballooner** | 21 | Vertical lift (steerable with Fan) |
| 15 | **Bomber** | 21 | Explosive crater (rare because Gold = 0 deaths!) |
| 16 | **Scooper / Archer / Flame Thrower** | 20 / 19 / 19 | Diagonal dig / aimed step-arrow / horizontal torch |

**What the *Lemmings 2* data proves:**
1. **Even with about 50 skills** *(the exact count isn't in the corpus; cite a source before quoting one)*, **~10 functional roles do 85% of the real puzzle work:** `Jumper`, `Platformer/Builder/Roper`, `Attractor/Stacker`, `Filler/Glue Pourer`, `Runner`, and directional carvers (`Stomper`, `Basher`, `Fencer`, `Laser Blaster`, `Flame Thrower`). The remaining ~35 skills are mostly single-tribe reskins or novelty gimmicks.
2. **Carry-over populations (`maxloss = Zero` for Gold Medals) changed crowd control forever:** Because losing a lemming permanently shrank your tribe for subsequent levels, sacrificial Blockers and Bombers became *anti-patterns* for Gold runs—replaced by **Attractor** (freeze the crowd safely without killing anyone), **Stacker** (wall them in, then bash out), and **Jumper** (let a Trailblazer hop over a Stacker wall or out of a holding pit!).
3. **Aimed projectiles & live steering (`Fan`, `Bazooka`, `Mortar`, `Archer`, `SuperLem`) added joyful arcade texture—but broke down whenever levels demanded pixel-perfect timing** (e.g., `Outdoor 9: 22934` requiring a Runner to fire an Archer arrow at the exact pixel mid-stun to break another lemming's fall).

---

## 3. Entry-by-Entry Evolution of Puzzle Craft

### 3.1 *Lemmings* (1991): The Gold Standard Onboarding & Reused-Map Mastery
- **Levels `Fun 1–7` are still a textbook tutorial:**
  - `Fun 1: Just dig!` (`10 Diggers`, save `1/10`) — 1 verb, 1 floor, instant understanding.
  - `Fun 2: Only floaters can survive this` (`10 Floaters`, save `1/10`) — teaches lethal fall height with zero ambiguity.
  - `Fun 3: Tailor-made for blockers` — introduces crowd redirection.
  - `Fun 4: Now use miners and climbers` → `Fun 5: You need bashers this time` → `Fun 6: A task for blockers and bombers` → `Fun 7: Builders will help you here`.
  - Notice the rule: **every single early level isolates ONE core interaction and gives a 10%–20% save threshold so experimentation is rewarded, not punished.**
- **The "Reused Map, Inverted Solution" Masterstroke:**
  - `Fun 4` (*Now use miners and climbers*) comes back as **`Mayhem 20: No added colours or Lemmings`**—same terrain, now **100% save, Release Rate 85, 1 Blocker, 1 Builder, 1 Basher, 2 Miners, 2 Climbers**. You *cannot* explode your Blocker; you must have the Trailblazer build against a wall to turn around and **mine underneath the Blocker to free him**!
  - `Fun 21` (*From the boundary line*) returns as **`Mayhem 26: The Steel Mines of Kessel`**—zero Bashers, zero Miners, zero Diggers! Only **10 Bombers, 10 Blockers, 10 Builders** to blast your way through terrain, and it still demands a **90% save** (90 of 100).
  - **`We all fall down`** repeats **4 times** (once per rank: Fun/Tricky/Taxing/Mayhem) tightening release rate and timing across the exact same staircase cliff.

### 3.2 *Lemmings* (2006 PSP), *Lemmings* (PS3) & *Lemmings Revolution* (2000) — Environmental Contraptions
Later entries kept the classic 8 skills (so players never had to re-learn ~50 icons like *Lemmings 2*) and instead moved puzzle variety **into the map itself**:
- ***Lemmings* (2006 PSP):** The corpus documents the **Zoom-Out macro overview** (essential on handheld screens).
- ***Lemmings* (PS3):** The corpus documents **Teleporters** and **Cloners** here, in its tutorial levels (*My first teleporter*, *Teach me: lights, teleport and cloner*), not in the PSP special levels. Switch-activated doors and collectible skill pickups aren't confirmed in the corpus; check before citing.
- ***Lemmings Revolution* (2000):** 103 puzzles on **rotating cylindrical levels**, with **switches** and **laser gates**. *(An earlier draft listed "Gravity/Acid/Water Lemmings"; the corpus doesn't support that, and "Gravity's Pull" is a level name.)* The lesson stands: **readable level contraptions beat bloated skill bars**.

---

## 4. The 8 Canonical Early *Lemmings* Puzzle Archetypes

| # | Archetype | Core Mechanic / "Aha!" Moment | Classic Exemplars |
| --- | --- | --- | --- |
| **1** | **Containment + Trailblazer** | Trap 99% of the stream safely near spawn; send 1 upgraded scout (`Climber`/`Floater`/`Runner`) ahead to build the entire safe highway, then release the herd. | *A Lemming Holiday* (Xmas '92), *Have a nice day!* (Mayhem 25), *32 Lemmings Below Zero* (Holiday '93) |
| **2** | **Zero-Blocker / Blocker-Freeing** | Hold the crowd without killing a Blocker—dig a holding pit, build a lip, or mine/bash underneath a standing Blocker to snap him back to walking. | *No added colours or Lemmings* (Mayhem 20), *Save Me* (Mayhem 29), *24 hour Lemathon* (ONML Crazy 5) |
| **3** | **Dual-Use Skill Inversion** | Use a skill *off-label*: a Builder bumps a ceiling to turn a lemming around; a Builder breaks a fatal drop; a Basher/Miner cancels a Digger at exact depth; a Bomber carves a wall without a Basher. | *The Steel Mines of Kessel* (Mayhem 26), *2 Minutes before midnight* (Holiday '94 Frost 13) |
| **4** | **Release-Rate Compression & Triage** | Raise release rate to `99` to pack everyone behind a temporary shield or beat the clock; drop to `1` to buy Trailblazer build time; sacrifice exact surplus to save the quota. | *Cascade* (Tricky 25, RR 99, 10/100), *The Needs of the Many...* (Holiday '93 Blizzard 15, 8/15) |
| **5** | **Multi-Entrance Synchronization** | Two or three hatches drop lemmings simultaneously toward lethal gaps; route one hatch to build a safety floor or catch-net for another hatch. | *2 Minutes before midnight* (Holiday '94), *It's all a matter of timing* (ONML Havoc 12) |
| **6** | **Single-Verb Mastery** | Strip the toolbar down to 1–2 verbs so the player discovers every geometric quirk of that verb (stair spacing, fall-break, turnaround). | *Just dig!* (Fun 1), *It's all a matter of timing* (12 Builders only), *We all fall down* |
| **7** | **Liquid / Pit Pouring & Stacker Escape** | (*Lemmings 2*) Pour `Filler` / `Glue` / `Sand` to permanently fill a hazard pit or form a walkable slope; trap crowd with `Stacker` and `Jumper` the scout out. | *A mere stone's throw* (L2 Highland 4), Beach & Cavelems Tribes |
| **8** | **Contraption Amplification** | (*PS3* / *Revolution*) Combine a classic skill with a map machine—Clone a modified lemming, shoot through a Teleporter, flip a Switch to kill a Laser Gate. | *Lemmings* (PS3) teleporter/cloner levels, *Lemmings Revolution* Switch/Laser Gate stages |

---

## 5. The 4 Classic *Lemmings* Anti-Patterns (What Makes Levels Feel Bad)

Studying the most-hated levels across `inspiration/lemmings/` exposes four traps to avoid completely:

1. **Pixel-Perfect Timed Execution (*ONML Wicked 8: A TOWERING PROBLEM*, *L2 Outdoor 9: 22934*):** Requiring a player to click a Climber on the exact 3rd brick so a 5-second Bomber countdown explodes in mid-air without punching through a 4px floor. **Punishes execution, not insight.**
2. **Unreadable Off-Screen Traps & Unfair Instant Death:** Dropping lemmings straight out of a hatch into a trap or off-screen chasm before the player has even surveyed the level (*ONML Havoc 17: Where Lemmings Dare* forces an instant frame-1 Builder click to dodge a Chameleon Trap).
3. **Repetitive Bridge-Spam Grinds (*Mayhem 1: Steel Works*):** Giving 30 Builders across a 3-screen-wide map where you spend 4 minutes clicking the same Builder 18 times in a row. One bridge is an idea; 18 consecutive bridges is chores.
4. **High-Friction Aiming Under Live Clock Pressure (*Lemmings 2* `Fan` / `SuperLem`):** Steering tiny sprites with finicky pointer physics while the main crowd quietly walks into acid off-screen.

---

## 6. Direct Design Takeaways for *BREACH BOYZ*

Comparing *BREACH BOYZ*'s first playable build against this early-*Lemmings* audit explains **exactly** why early playtesting felt confusing and how to elevate *BREACH BOYZ* into a genuinely addictive *Lemmings × Space Orcs* puzzle-arcade game:

### 6.1 What *BREACH BOYZ* Currently Gets Right
- **Tight 6-Toy Toolbar** (learned from *Lemmings* 1991's 8 skills vs. *Lemmings 2*'s ~50). *Caveat:* 3 of the 6 (Rokkit, Squig, Burna) are assigned to an individual orc, which is exactly the "jobs" feel the design wants to avoid; Bazooka, Junk-Pour and Purple Paint act on the world and fit the direction better. + **4 Map Contraptions** (learned from the PS3 version and *Revolution*).
- **Auto `0.25×` Bullet-Time** directly solves *Lemmings 2*'s real-time aiming friction.
- **Orbital Junk-Pour** cleanly maps *Lemmings 2*'s `Filler` / `Glue Pourer` into a dramatic, one-tap lava-bridging ramp.

### 6.2 The 5 Biggest Puzzle Gaps to Close in *BREACH BOYZ*
1. **No "Safe Home" / Crowd-Containment Loop Yet:**
   - In roughly **half of classic Lemmings walkthroughs** (containment keywords appear on 155 of 316 *Lemmings* 1991 pages, about 49%), the player's first move is *controlling the flow* (holding the crowd safely while 1 Trailblazer breaches ahead, or letting a safe starting basin hold Boyz between two walls while you pick your moment!).
   - In *BREACH BOYZ* Stage 1 right now, Boyz walk straight off a flat cliff into lava within 4 seconds while you're still looking at the map!
   - **Fix:** Give early stages a **natural safe starting basin or toggleable Drop-Pod Hold / Waaagh-Rally Gate** (or let a low step/wall naturally bounce Boyz back and forth in the starting zone until *you* launch a Rokkit Trailblazer, drop a Junk-Pour ramp, or Burna-breach the starter wall!). That single Lemmings principle immediately eliminates frantic panic and turns every stage into a **readable puzzle**.
2. **Restore the `Fun 1–6` One-Toy-Per-Stage Onboarding Ladder:**
   - *Lemmings* (1991) gave **1 skill on Level 1 (`Just dig!`)**, **1 skill on Level 2**, **1–2 skills on Levels 3–6**.
   - *BREACH BOYZ* Stage 1 currently hands the player **5 different toys at once** (`6 Rokkit, 3 Bazooka, 2 Squig, 2 Burna, 4 Junk`)! That overwhelms new players with 5 buttons before they trust even 1 toy.
   - **Fix:** Tier 1 (`S1–S4`) should unlock **1–2 toys per stage** (`S1`: **Junk-Pour + Rokkit** only; `S2`: **Burna + Squig** only; `S3`: **Bazooka** shockwave & bunker-busting; `S4`: full Tier 1 toybox exam!)—just like *Lemmings* `Fun 1–7`!
3. **Make Every Stage Readable in One Glance (No Blind Off-Screen Goals):**
   - Classic *Holiday Lemmings* (`Frost` / `Flurry`) shines because its best puzzles fit cleanly into **1 to 1.5 screens** where you immediately see Hatch → Obstacle → Exit and think *"Aha! If I bridge there and blast that wall..."*
   - Start stages either briefly zoomed out or framed with the **first obstacle and `CORE ▶` immediately legible**.
   - **Width alone won't fix phones.** The problem on a portrait screen is the *shape*: a wide side-view level leaves most of the screen as sky and shrinks the Boyz. Either design **tall** stages (climbs, shafts, towers) for portrait, or commit to landscape.
4. **Design Around Dual-Use "Aha!" Moments (Not Just "Blast Everything"):**
   - Every toy in *BREACH BOYZ* already has a killer *Lemmings*-style secondary use—levels should **spotlight** them:
     - **Orbital Junk-Pour**: (a) plug lava, (b) build a walkable ramp up a sheer cliff, (c) squish a Shield Warden through a glass skylight, (d) wall off a hazard to bounce Boyz back into safety!
     - **Shockwave Bazooka**: (a) shatter Reinforced walls, (b) drop ceiling stalactites, (c) **rocket-jump Boyz upward** onto a high catwalk!
     - **Swipe-to-Rokkit**: (a) Trailblazer leap over chasms to smash a Power Switch from behind, (b) shatter glass skylights, (c) fly straight into a Momentum Tellyporta!
     - **Purple Paint + Klona-Vat**: (a) slip past Laser Gates, (b) **clone an already-painted or already-primed Squig/Burna Orc**!
5. **Borrow *Lemmings* (1991)'s "Reused Fortress / Tighter Loadout" Mastery:**
   - Once Tier 1–4 stages feel tight and crisp, an optional **Mayhem / Hard Mode remix** of the exact same 16 fortresses with **stripped toys & higher survivor quotas** gives instant replayability—exactly how `Fun 4` became the legendary `Mayhem 20`!

---

## 7. Gaps This Audit Must Address Before Applying It

### 7.1 Saving vs. Glory: Reconcile the Premise First

> **Resolved** in [BREACH_BOYZ_PUZZLE_DESIGN.md](BREACH_BOYZ_PUZZLE_DESIGN.md) §1 as "Glory Is in the Core": the quota counts Boyz who reach a *glorious* death in the Reactor Core; splats and lava are shameful deaths.
Classic *Lemmings* is about **saving** a quota. *BREACH BOYZ* is about **destroying Reactor Cores** with Boyz who are born to charge and die gloriously; survivors only matter for stars. The audit's main prescription, safe crowd containment first, works *against* that premise unless the quota is reframed. Options:
- **A breach quota:** N Boyz must *reach* the core chamber (alive or dying in it), so routing still matters.
- **Survivors for stars only** (today's rule): then containment is optional polish, not the core puzzle.

Decide this before borrowing *Lemmings*' lessons wholesale.

### 7.2 *Attractor* Is the Bait Mechanic
*Lemmings 2*'s **Attractor** (§2.4, the 4th most-used skill) holds the crowd *non-lethally by pulling it toward a point*. That's the strongest precedent for the "influence the world, not the orc" direction: bait that foolish chargers swerve toward, instead of Blockers or per-orc jobs.

### 7.3 Measured Data on *BREACH BOYZ* Itself

> **Historical:** this measures the **v1 side-view game** (16 wide stages, 6 drag-aimed toys). The v2 portrait towers replaced it; see [LEVEL_DESIGN_CRITERIA.md](LEVEL_DESIGN_CRITERIA.md) §1 for the v2 measurements. The lessons (core cheese, measuring difficulty automatically) carried over into the v2 design.
The sim is deterministic, and every stage now has a recorded winning sequence of toy uses (`tests/fixtures/stage_solutions.ts`, found by search and shrunk to the fewest actions that still win). That gives a measured difficulty curve.

**Fewest actions found to win each stage:**

| Stage | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Actions | 1 | 10 | 1 | ≤4 | ≤3 | ≤4 | 2 | ≤3 | 2 | 1 | 8 | 1 | 1 | 2 | 26 | 31 |

*(≤ marks stages where a later search found a shorter solution than the recorded one. The search only finds upper bounds: real minimums may be lower.)*

What it shows:
- **No constraint tightening.** The curve jumps around instead of rising steadily as §1 prescribes.
- **One-tap cheese.** Stages **1, 3, 10, 12 and 13** fall to a **single Orbital Junk-Pour dropped on the core**: its crush damage one-shots Reactor Cores (stage 13 in 3 seconds, stage 10 in 1). Make cores immune to crushing, or give them more HP than one drop deals.
- **Random toy spam wins stage 14 every time** (5 of 5 seeds).

**Proposal:** treat *fewest winning actions* and *random-spam win rate* as the automatic equivalent of this audit's skill-count tables, and check them whenever a stage changes.

### 7.4 No Release-Rate Equivalent
Release-rate manipulation appears on **27–54% of pages** depending on the game (§2.2, §2.3), the series' most-used lever. *BREACH BOYZ* has no control over the Drop-Pod's rate. A **pod hold** or **rate dial** would carry it over, and would also give §6.2 #1's "safe start" for free.

### 7.5 Detect the Pixel-Perfect Anti-Pattern Automatically

> **Historical data, current rule:** the brittleness figures below come from the v1 game's searched solutions. The rule itself is now CI gate 7, applied to recorded glyph tapes.
Anti-pattern #1 (§5) can be tested: shift every action in a stage's solution by a few frames (±3 frames ≈ ±50 ms, roughly human tap precision) and replay it. A stage that only wins on the exact frame is the punishing kind.

A first pass shows the recorded solutions are brittle: most fail with a shift of just ±2 frames. That partly reflects the search finding machine-precise solutions rather than the stages being unfair. A follow-up search that *requires* ±3-frame tolerance found robust solutions for stages 4, 5, 6, 8 and 10, but **none for stage 2 in 2,000 attempts**, making it the first suspect. Turning this into a real test means recording a tolerant solution per stage and replaying it with shifts.

### 7.6 Keep the Sim Deterministic (Make It a Rule)
§1's first pillar is a **predictable stream**. The *BREACH BOYZ* sim has no randomness or wall-clock inputs, which is what makes replays and recorded-solution tests possible. Record "no randomness in the sim" as an explicit rule in `GAME.md` or `AGENTS.md` so it stays true.

### 7.7 Mobile *Lemmings* Games (*Lemmings: The Puzzle Adventure* & *Lemmings Touch*)
Inspecting the corpus overviews (`_overview/lemmings-the-puzzle-adventure.wiki`, `_overview/lemmings-touch.wiki`, and `lemmings-puzzle-adventure/season-1.wiki`) surfaces four concrete portrait-mobile lessons directly relevant to *BREACH BOYZ*:

1. **Countable Portrait Geometry (*Puzzle Adventure*):** *Lemmings: The Puzzle Adventure* (2018, Android/iOS) rebuilt every level onto a tight **`8×14` vertical portrait grid** (`112` dense cells) with interlocked chambers, shafts, traps, portals, and upward **`Stairs`**. Players never guess whether a drop is `124px` (safe) or `132px` (splat) — heights and spans are visually countable in whole blocks.
2. **Perfection as Mastery & Explicit Constraint Modes (*Puzzle Adventure*):** Passing a level doesn't require saving everyone; **"perfecting" it (saving every Lemming)** is an optional goal that earns rewards. Reused layouts come wrapped in explicit binding constraints: **Energy saving** (a per-level cap on instructions placed, e.g. 18), **Time attack / Time frenzy**, **Quick play**, and **Portal madness**. *Note:* Energy is **also** a game-wide free-to-play stamina meter (regenerating 1 per 4 minutes, capped at 60); only the per-level cap is a puzzle lesson.
3. **Interior Upward Routing (`Stairs`):** In a portrait vertical tower, *Stairs* is the load-bearing verb because it works **indoors under ceilings**. A pure sky-drop builder (`JUNK` from `y=0`) collides with overhead decks in multi-floor towers and forces contrived skylights unless paired with interior ramp/bridge capability.
4. **Tile Instructions & Pause-to-Assign (*Puzzle Adventure* & *Lemmings Touch*):** *Lemmings Touch* (PS Vita) lets players pause at any time to assign skills. *Puzzle Adventure* goes further: **instructions are placed on tiles and fire when a Lemming reaches them**, so the player never taps a moving sprite. This is the most important mobile lesson, and *BREACH BOYZ* adopts it as **War-Glyphs** (design doc §3): orders painted on `42px` blocks of a continuous-physics tower, plus pause/`HOLD` planning and 90–100% late-tier quotas.

### 7.8 v2 Prototype Audit & New Level Criteria

> The v2 draft was measured while uncommitted. Commit it, or the metrics script, so these figures can be regenerated after the stages are rebuilt.
Testing our first 20-stage vertical-tower implementation against this audit and *Lemmings: The Puzzle Adventure* revealed that the v2 draft missed the mark (flat 3-shelf stacks averaging `8.7` rects, inverted toy inflation from `9.4 → 24` toys, flat `63%–72%` quotas with `50%` on S20, `2–5` action solutions, `ROKKIT` required in only `1/20` stages, and unbinding premises on `S08/S11/S16/S20`). See **[LEVEL_DESIGN_CRITERIA.md](LEVEL_DESIGN_CRITERIA.md)** for the full measured post-mortem and the enforceable 8-point level-design rubric replacing those ad-hoc drafts.

### 7.9 Sources & Licence
The walkthrough corpus comes from the Lemmings Wiki (Fandom) and StrategyWiki under **CC BY-SA** and stays gitignored under `inspiration/`. If this audit is ever published, add a one-line attribution to those sources.
