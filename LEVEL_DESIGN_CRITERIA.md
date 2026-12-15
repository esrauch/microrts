# BREACH BOYZ — Level Design Criteria & Quality Rubric

> Authoritative puzzle-design bar for all stages in `src/game/stages.ts`, synthesized from [LEMMINGS_PUZZLE_DESIGN_AUDIT.md](LEMMINGS_PUZZLE_DESIGN_AUDIT.md) (classic *Lemmings* 1991, *ONML*, *Holiday Lemmings*, *Lemmings Touch*, and *Lemmings: The Puzzle Adventure*) and an empirical post-mortem of our first 20-stage vertical-tower draft.

---

## 1. Empirical Post-Mortem: Why the v2 Draft Missed the Mark

Measuring all 20 stages in our initial vertical-tower implementation (`src/game/stages.ts`, uncommitted at the time; commit the draft or the metrics script so these numbers can be regenerated) against classic *Lemmings* and *Lemmings: The Puzzle Adventure* exposed concrete, measurable failures:

### Measured v2 Draft Metrics
| Metric | Classic *Lemmings* / *Holiday* Baseline | *Lemmings: The Puzzle Adventure* (Mobile) | v2 Draft (`stages.ts`) | Diagnosis |
| --- | --- | --- | --- | --- |
| **Geometry density** | Multi-room chambers, vertical shafts, dead-ends, turnarounds, lethal drops | Dense **`8×14` portrait grid** (`112` countable cells): interlocked rooms, upward stairs, traps, portals | **`6–12` rects/stage** (avg `8.7`): mostly **2–3 flat full-width shelves** (`y≈120/240/360`) | Conveyor-belt shelf stack, not an architectural puzzle |
| **Scarcity curve** | Skills drop **3×** (`Fun 104 → Mayhem 34`; *ONML* `160 → 21`; page-based figures, see the audit §2) | **Energy saving** levels cap the instructions you may place (e.g. 18). *(Separately, Energy is also a game-wide free-to-play stamina meter; we borrow only the per-level cap.)* | Toy budgets go **UP** (`T1 avg 9.4 → T2 16.4 → T3 17.4 → T4 15.4`; `S20` gives **24 toys**) | Inverted scarcity — late levels are bloated toyboxes |
| **Survival / Breach quota** | Climbs **`61% → 92%+`**; *Holiday '94* has **45% 100%-save** stages | Passing doesn't require saving everyone; **"perfecting" a level (saving all)** is an optional mastery goal with rewards, plus explicit mode constraints | Flat **`63%–72%`** across Tiers 2–4; final boss `S20` is **`50%` (`10/20`)** | Casualties don't hurt enough to force containment |
| **Solution depth** | Multi-step chains: contain → scout → reshape → free → rush | Multi-step grid routing: block → stairs up → umbrella/dig → unblock | **`2–5` actions** (median **`3`**); `S07`, `S08`, `S16` win in **`2` taps** | Too shallow; almost no multi-step puzzle chains |
| **Verb distribution** | All 8 skills carry load; secondary uses carry late tiers | `Stairs` (upward!), `Block`, `Umbrella`, `Dig`, `Destroy` all work indoors | Required across 20 solutions: `DRILL` `14`, `JUNK` `12`, `BURNA` `8`, `SQUIG` `7`, `NOB` **`3`**, `ROKKIT` **`1`** (`S04` only) | `ROKKIT` & `NOB` are severely underused |
| **Spec vs. Reality** | Premise = required solution | Mode = binding constraint | `S08` ("Zero-Nob pit + Rokkit") wins with **2 Drills**; `S11` ("clone 1 Squig") gives **2 Squigs**; `S16` ("Mayhem S2 remix") is **2 taps** just like S2; `S20` wins with `3 JUNK + 2 DRILL` ignoring `NOB/ROKKIT/BURNA/SQUIG/Klona` | Intended puzzle archetypes aren't enforced |

### The 3 Structural Root Causes
1. **Sky-drop `JUNK` fights vertical multi-floor towers.** *(Resolved in the design: `JUNK` is now a War-Glyph the first Boy obeys, pouring a ramp or bridge from his hands indoors.)* Because `JUNK` falls from `y = 0`, any interior ceiling blocks it. That forced artificial `MAT_GLASS` skylights into `S05`, `S09`, `S17`, and `S20`, and left the game with **no interior upward stair/bridge builder** — the #1 verb in both classic *Lemmings* (`211` pages) and *Lemmings: The Puzzle Adventure* (`Stairs`).
2. **Uniform `~100px` deck spacing erased lethal fall height.** *(Resolved in the design: `42px` blocks, `<= 3` safe, `>= 4` lethal, threshold `147px`.)* Because every floor gap (`100–124px`) stayed below `FALL_SPLAT_HEIGHT (130px)`, lethal drops almost never participated in any puzzle, stripping `ROKKIT` retro-gliding and fall-breaking of purpose (`1/20` usage).
3. **Generous toy budgets + loose quotas created 2-tap bypasses.** Handing out `15–24` toys across all 6 verbs when a level only needed `2–4` taps destroyed constraint tightening and allowed players to skip intended contraptions and containment puzzles.

---

## 2. Core Engine & Architecture Decision

- **Keep Continuous Physics (`src/game/sim.ts` & `terrain_grid.ts`):** Do **not** replace the continuous destructible-pixel simulation with a discrete turn/tile-state engine. Continuous physics is what gives *BREACH BOYZ* its Space Orc punch — circular Squig craters, cellular rubble pouring, laser sightlines, fixed-depth Stompa-Drills, and live `HOLD / NORM / RUSH` stream flow.
- **Adopt *Lemmings: The Puzzle Adventure*'s Spatial Legibility on Top of Continuous Physics:**
  - Author every tower on the **`8 × 12` grid of `42px` blocks** (`336 × 504`, drawn at 1 CSS pixel per logical pixel) so walls, shafts, room heights and drop distances are **countable in whole blocks**.
  - Lethal fall height is an **exact block count**: `<= 3` blocks (`126px`) safe, `>= 4` blocks (`168px`) **SPLAT** unless `ROKKIT`, a catch-ramp or a jump-pad intervenes; the threshold is `147px`. Draw subtle block seams so drop danger is legible before releasing `HOLD`.
  - **Glyphs, not jobs:** every player action is a War-Glyph placed on a block (see the design doc §3). There are no taps on individual Boyz, and `JUNK` builds ramps and bridges indoors from a glyph, resolving the sky-drop conflict.

---

## 3. The 8 Mandatory Level Criteria

Every stage merged into `src/game/stages.ts` must satisfy **all 8 criteria**.

### Criterion 1 — Countable Block Geometry & Visible Vertical Risk
- All decks, walls, shafts, and hazards align to the `42px` **block module** (no arbitrary `128px` vs. `132px` surprise splats).
- Safe drops (`<= 3` blocks) and lethal drops (`>= 4` blocks) are unmistakable at a glance; lethal drops appear deliberately from **Tier 1 Stage 4** onward so `ROKKIT` retro-gliding and fall-breaking are real puzzle tools.

### Criterion 2 — Dense Multi-Room Architecture (Ban the "3 Flat Shelves" Template)
- No post-tutorial stage (`S5–S20`) may be a stack of 2–3 full-width horizontal shelves.
- Every stage `S5–S20` must feature **interlocking chambers, vertical chimneys, alcoves, split-elevation decks, dead-ends, or forced turnaround loops** (`>= 12` meaningful architectural blocks/shapes, not filler).
- At least **40% of stages (`>= 8 / 20`)** must require **upward routing** (climbing a vertical shaft, ramping up to a higher deck, or rebounding off a wall/blocker to gain elevation) or **fall-breaking** (`>= 4`-block drop survival).

### Criterion 3 — Real Containment & Stream Separation
- At least **40% of post-tutorial stages (`>= 7 / 16` in `S5–S20`)** must genuinely require **crowd containment + Trailblazer separation**: holding or looping the main stream safely (via `NOB`, a `DRILL` holding pit stopped by a second glyph, a hostile Shield Warden, or `HOLD` timing) while a scout changes the map ahead, then releasing or freeing the herd.
- No stage should rely on `HOLD` alone as a substitute for spatial containment on containment-themed stages: the map itself must create stream-topology pressure once Boyz enter play.

### Criterion 4 — Monotonic Scarcity, Quota & Depth Curve (Hard Tier Bounds)
Constraints must **tighten monotonically** from Tier 1 to Tier 4 (no inverted budget inflation):

| Tier | Stages | Active Glyph Types | Glyph Slack Above Minimal Solution | Minimal Non-Pod Actions | Breach / Survival Quota | Character |
| --- | :---: | :---: | :---: | :---: | :---: | --- |
| **Tier 1** *(Onboarding)* | `S1–S5` | `1–2` *(3 max on S5)* | `<= +2` charges | `1–3` | **`60%–75%`** | Isolate 1 glyph per stage (`Fun 1–5` style); forgiving experimentation |
| **Tier 2** *(Foundry)* | `S6–S10` | `2–4` | `<= +2` total charges | `4–6` | **`80%–85%`** | Binary combat, dual-use glyphs, zero-Nob pit, lethal drops |
| **Tier 3** *(Citadel)* | `S11–S15` | `3–5` | `<= +1` total charge | `5–8` | **`85%–95%`** | Contraption-mandatory puzzles (`Klona-Vat`, `Tellyporta`, `Twin Pods`) |
| **Tier 4** *(Mayhem / Survivor)* | `S16–S20` | `2–6` *(strictly pruned)* | **`0` to `+1`** *(exact budgets!)* | `6–10` | **`90%–100%`** *(at least **3** strict `100%` stages!)* | True Mayhem inversions, 100%-survival blocker-freeing, multi-phase Abyss Boss |

- **Zero Decoy Toolbar Bloat:** Never hand out charges of a glyph that plays no role in either the intended solution or an intentional alternate route. If a Mayhem puzzle uses `DRILL` + `NOB` + `ROKKIT`, set `BURNA = 0, JUNK = 0, SQUIG = 0`.

### Criterion 5 — Balanced 6-Glyph Campaign Coverage
- Across the 20-stage campaign, **every single one of the 6 glyphs** (`ROKKIT`, `NOB`, `JUNK`/Ramp, `BURNA`, `DRILL`, `SQUIG`) must be **strictly required** in at least **6 of 20 stages** (`>= 30%` each).
- No orphan glyphs (like `ROKKIT` at `1/20` or `NOB` at `3/20` in the v2 draft).

### Criterion 6 — Mandatory Premise & Ablation Enforcement
Every stage's headline gimmick must be **mathematically load-bearing**, never decorative:
- **Contraption stages (`Klona-Vat`, `Tellyporta`, `Stalactite`, `Power Switch`):** Removing or disabling that contraption must make the stage **unsolvable** (e.g., `S11` gives `1` Squig for `2` Reinforced walls so cloning the primed Squig is strictly required).
- **Reused-Tower Mayhem Remixes (`S16` from `S2`, `S18` from `S3`, etc.):**
  1. The remix shares the core architectural silhouette of the earlier stage.
  2. Replaying the original stage's winning solution on the remix **must fail**.
  3. The remix demands a genuinely inverted strategy (e.g., 100% survival forcing Blocker-freeing, or zero-Burna/zero-Nob forcing Trailblazer + Pit + Squig).

### Criterion 7 — Readable Binary Combat & No Blind Traps
- Every enemy sightline, laser gate wire, stalactite anchor, and loot crate is visible on-screen on frame 1 (zero off-screen instant deaths).
- Every ranged enemy (`Trooper`, `Sensor Turret`, `Bunker`, `Siege Walker`) has a **fair, intentional counter** built into the chamber geometry (flank drop, Shield-Nob tank + scout route, overhead squish, switch shutdown, or rear approach) — never an unapproachable flat corridor.

### Criterion 8 — Automated CI Quality & Anti-Frustration Gates (Vitest)
All stages must pass **seven automated Vitest gates** on every change:
1. **Strict Determinism:** Replaying any input tape twice yields identical final state snapshots (zero `Math.random` / wall-clock in `src/game/`).
2. **20/20 Idle-Loss:** Playing idle (`NORM`, zero actions) loses every stage via wipeout or timeout — never wins or stalls.
3. **Zero Core Cheese:** Reactor Cores / armored Void-Maw take `0` direct damage from glyph effects; only routed Boyz advance Breach Quota.
4. **0/5 Random-Spam Wins:** Random deterministic glyph spam wins `0 / 5` seeds on every post-tutorial stage (`S6–S20`).
5. **`±3-Frame` (`±50ms`) Placement Tolerance:** Every stage has a recorded **glyph tape** (`{ step, glyph, col, row, dir? }`, tiles only, never Boy ids) that wins with every placement accepted across all shifts in `[-3, -1, 0, +1, +3]` frames.
6. **Tier Bound & Budget Enforcement:** Automated test verifies each stage's `breachQuota / totalOrcs`, glyph slack over the recorded solution, minimal non-pod action count, and `>= 6 / 20` campaign coverage for all 6 glyphs.
7. **Remix Cross-Failure & Short-Bypass Guard:** Replaying original solutions on Mayhem remixes fails (`defeat`), and a bounded randomized/greedy short-action probe verifies no hidden 1–2 tap bypass exists on `S5–S20`.

---

## 4. Per-Stage Design Review Checklist

Before adding or revising any stage in `src/game/stages.ts`, verify every box:
- [ ] **One-sentence "Aha!":** Can you state the puzzle's core insight in one line without saying "just drill/blast straight through"?
- [ ] **Block-countable layout:** Are drop heights (`<=3` safe vs. `>=4` splat), shafts, and chambers aligned to the tower's block grid?
- [ ] **Not 3 flat shelves:** Does the tower have real vertical/horizontal architecture (chambers, chimneys, alcoves, or split elevation)?
- [ ] **Tight toolbar:** Are unused glyphs set to `0`, and is glyph slack within the Tier cap (`0` to `+2`)?
- [ ] **Honest quota:** Does the Breach Quota match the Tier target (`60–75%` → `80–85%` → `85–95%` → `90–100%`)?
- [ ] **Load-bearing gimmick:** If you delete the headline enemy/contraption, does the puzzle collapse? If you leave it in, is it actually required?
- [ ] **Glyph-tape `±3f` proof:** Does the recorded glyph tape win across `-3, -1, 0, +1, +3` frames?
- [ ] **Anti-cheese:** Does idle lose, random spam win `0/5` (from `S6`), and no 1–2 glyph shortcut exist?
