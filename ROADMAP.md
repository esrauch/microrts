# microrts: Roadmap

From the playable prototype to a commercial-iOS-quality web game (updated 2026-12-06 for the endless-climb action redesign). The design itself is in `GAME.md`; the upgrade pool is in `UPGRADES.md`.

## Context

The design has shifted from fuel arenas on a route map to an **endless climb**: the HQ Walker crawls upward and stops only while blocked, Ore burns as fuel, weapons aim themselves while you choose when to fire, you give squads one command at a time, and checkpoints every ~90 seconds pay out, rank up survivors, and offer picks and a shop.

The prototype is partway there:
- **Already built for the new design:** the colossal half-screen HQ Walker with inline pads (`01f586e`), the always-advancing crawl (`525c2ae`), manual-fire weapon pads plus auto-turrets (`0d5e308`), and smooth scrolling terrain (`7cffc5d`).
- **Still from the old design:** the branching route map, forks and Act Bosses (`generateActRoute`, `ACT_BOSSES`, `pickForkNode` in `src/game/run.ts`; `renderFork` in `src/render/canvas.ts`), and tap-to-build Ore Extractors on capture spots.
- **Reusable as-is:** the upgrade pool (`src/game/modules.ts`), shops and offers (`buyShopItem`, `claimRewardOffer` in `run.ts`), the headless sim (`src/game/sim.ts`), seeded randomness (`src/game/rng.ts`), the sprite pipeline, and 43+ tests.

What's missing beyond the conversion is everything that brings it to commercial iOS game quality: saves, title and pause menus, audio, onboarding, settings, tactile game feel, meta-progression, balance tooling, content depth (4 regular enemy types), and finished art direction.

**Choices this plan is built on:**
- **Platform:** web tech only (Canvas 2D + DOM HUD + Web Audio, installable PWA), targeting phone-first portrait quality on iOS Safari and Android Chrome (plus desktop browser).
- **Art:** procedural only. The 3D-to-pixel bake is the whole art pipeline, so it has to reach commercial-grade readability and polish on phone screens.
- **Team:** solo, full-time, with AI coding assistance. Contract audio only.
- **Timeline:** gated so a design that isn't fun gets caught before heavy content and polish work begins.

## Milestones

Each milestone has a **gate**. Don't move to the next phase until the gate passes.

### M0: The endless climb (3 weeks)
Convert the prototype to the loop in `GAME.md`.
- **Remove the route layer.** Delete the act route, forks, Act Bosses and the fork screen (`generateActRoute`, `ACT_BOSSES`, `pickForkNode`, `renderFork`, `renderForkOverlay`); the climb is one continuous run scored by altitude.
- **Checkpoints every ~90 seconds:** a guaranteed Ore payout, surviving squads board and gain a rank, a free pick of 3 (reusing `rollUpgradeOffers` and `claimRewardOffer`), and a small shop (reusing `buyShopItem`) that shows remaining fuel as seconds of burn.
- **Ore as fuel.** Ore drains continuously and comes in automatically as the Walker advances; at 0 Ore the hull burns instead. Remove tap-to-build Ore Extractors.
- **Blocked means stopped.** The Walker halts while its path is blocked (settling GAME.md's open question of what counts as blocked: enemies in front, obstacles, or both).
- **Weapons:** auto-turrets fire continuously; artillery fires on its button; missile pads are aimed at a spot like the Orbital Strike. Up to 4 fire buttons with 1–2 charges, mount arcs shown when installing, and **tap an enemy** to make it every weapon's priority target.
- **Squads:** one squad per unit pad on simple push-up AI; **tap a portrait, then the screen** for one command.
- **Threats:** waves from ahead, flank ambushes, occasional rear attacks, with difficulty rising by altitude.
- **Run end:** a death screen with altitude, kills and best-altitude record.
- **Gate:** a climb plays cleanly from start to death on a phone, through several checkpoints, with no leftover route or fork code.

### M1: Foundations (2 weeks)
- **Run saves.** Save `RunState` (plain JSON-serializable data) to `localStorage` at each checkpoint, with a schema version and migrations (new `src/game/save.ts`). Resume from the last checkpoint on load; on a corrupt save, offer to abandon the run instead of crashing. Saving between checkpoints isn't needed, since they're ~90 seconds apart.
- **Title screen and pause menu.** A minimal title screen (Continue / New Climb / Settings) and an in-run pause menu (Resume / Settings / Abandon Run).
- **Settings store:** volumes, screen shake, text size, colour-blind palette.
- **Balance bot** (new `tools/sim/autoplay.ts`). Plays headless climbs through the sim with policies `passive`, `fire-on-ready`, and `fire-on-ready + priority taps`. Reports altitude reached, time stalled, time at 0 Ore, hull at each checkpoint, and cause of death. Runs with `npm run sim -- --runs 200 --seed …`.
- **Performance budget.** Measure sim and render time at peak unit counts while scrolling, including spawning ahead and cleaning up behind. Target locked 60 fps on iOS Safari and a 3-year-old mid-range Android phone; replace per-unit BFS in `src/game/path.ts` with a flow field if over budget.
- **Gate:** saves survive a reload mid-climb; the bot produces a deterministic report; 60 fps holds at peak unit count.

### M2: Fun gate (3 weeks)
- **Tune** the Ore burn rate, Ore from advancing, the checkpoint payout floor, difficulty ramp and cooldowns (`src/game/defs.ts`) with the bot. Targets, from GAME.md's run length:
  - `passive` dies within about 2 minutes.
  - `fire-on-ready` dies around 3–4 minutes, so timing and priority taps are worth something.
  - An average human run ends around 5 minutes; a strong build reaches 10–15.
  - No build-independent stall deaths: every starting kit can clear a blocked road (the UPGRADES.md guardrail).
- **Make timing matter early:** Swarm waves that clump at chokes, telegraphed elite attacks and Psionic shield windows in the first minutes of a climb.
- **Measure tap load:** taps per minute during ambushes. If one thumb can't keep up with fire buttons, priority taps and squad commands, switch squad selection to sticky (the fallback in GAME.md).
- **Settle the open design questions in code:** whether there's a pursuer behind or the Ore burn is enough, and squad caps per pad.
- **Baseline playtest feel:** placeholder Web Audio synth (shots, missiles, checkpoint, Ore low, hull burning) and white hit flashes, so testers feel the combat rhythm before full audio and effects work.
- **Playtest:** 5–8 external testers on the web build (phone and desktop), with a short survey: did you want another climb, what confused you.
- **Gate:** testers start a second climb without being asked, and the bot targets hold. If this fails, iterate here; don't move on.

### M3: Content (8 weeks)
- **Enemies.** Grow the two factions from 4 regular types to about 7–8 each (Swarm: fast, burrow and ambush units; Psionic Elite: shielded units, beams and telegraphed hazards), each with a timing hook, plus elites for later altitudes.
- **Altitude bands.** Replace acts with bands every ~1,000 m, each with its own biome, enemy mix and ambush patterns.
- **Setpiece events.** If GAME.md keeps occasional halts between checkpoints (a Last Stand, a boss-like elite, a magma surge), give each a twist of its own, settling the open homage question.
- **Pool size.** About 8 weapon pads (turret, artillery and missile mix), 10 unit pads, 4 support pads, 25 Refits, 25 Edicts and 8 Mandates (`modules.ts`).
- **Meta-progression** (new `src/game/meta.ts`, persisted):
  - Altitude unlocks that add pads, Refits and Edicts to the pool.
  - 3–4 crawler chassis with different mount layouts and starting kits.
  - A 10-tier difficulty ladder, each tier straining a different archetype.
  - Run history, best altitude and stats.
- **Homage and IP audit:**
  - Confirm the StarCraft-named bosses ("Archon Dreadnought", "Overlord Apex" in `src/game/run.ts`) are gone with the route layer, and grep for any other franchise names.
  - Check every setpiece against "no missions or units that are StarCraft's renamed".
  - Decide the store positioning (StarCraft-style action-RTS vs action roguelite crawler), per GAME.md.
- **Gate:** the bot reaches the target altitudes at tier 0, and a 1,000-run sweep (or forced-loadout sweep) confirms every pad appears in at least one strong build.

### M4: Art direction, procedural (8 weeks; can overlap the end of M3)
All work is in the bake pipeline (`tools/sprites/`) and the renderer (`src/render/`).
- **Shared palette** of 48–64 colours across all sprites and terrain (`rampColor` in `rasterizer.ts`).
  - **Team colours by palette swap:** reserved team-ramp entries swapped at load, replacing the mask-and-brightness tinting in `getTeamSheet` (`src/render/sprites.ts`).
  - A colour-blind-friendly alternative palette.
- **Model pass for readability at phone size:** clear silhouettes, oversized weapons and heads, team-colour patches, and distinct elite models. Expand animation frames (walk 8, attack 4, death 6–8) and **baked effects sprites**: muzzle flashes, explosions, shield shimmer, missile trails, artillery shells.
- **Terrain** (`src/render/terrain.ts`, building on the world-anchored incremental repaint):
  - A tileset per altitude band, with auto-tiled shorelines and cliffs.
  - Height and cliff shading.
  - Palette-cycled water and lava.
  - Small decorative props, and obstacles that clearly read as "this blocks the road".
- **Pixel UI skin:** bevelled metal panels, icons and squad portraits baked from the models, and an open-licence pixel font applied to the DOM HUD (`index.html` CSS, `hud.ts`).
- **Commercial-iOS game feel:**
  - Screen shake, hit flashes, and brief hitstop on heavy impacts.
  - Smooth spring/easing animations on modals, cards, charge pips and checkpoint arrivals.
  - Missile and artillery impact flourishes.
  - Unmistakable "Ore low", "hull burning", "blocked" and "checkpoint" moments.
  - All intensity effects gated by the M1 accessibility settings.
- **Gate:** a side-by-side phone-size screenshot test where a stranger can tell units, factions and threats apart at a glance, and the screen reads like a finished commercial mobile game.

### M5: Audio (4 weeks, alongside M4; contracted)
- **Web Audio mixer** (new `src/audio/`): music, SFX and UI buses, volume settings, reliable iOS Safari audio unlock on first tap, ducking during pause.
- **Contracted assets:** about 60 sound effects (weapons, missiles, squads, checkpoint, Ore low, hull burning, UI) and 4–5 music tracks (title, one per early altitude band, checkpoint/shop) with an intensity layer driven by threat and stalling.
- **Gate:** every gameplay event has crisp, non-fatiguing sound; zero clipping or iOS Safari audio dropouts over a 15-minute climb.

### M6: Onboarding, UX & Mobile Polish (4 weeks)
- **First-climb tutorial**, with guided steps: fire artillery, tap a priority target, give a squad a command, reach the first checkpoint and make a pick.
- **Codex** describing every pad, Refit, Edict, Mandate and enemy, with inline keyword tooltips in the pick and shop modals.
- **Accessibility:** text size scaling, colour-blind palette, reduced shake and flashes, and prominent tactical pause.
- **iOS / mobile web polish:**
  - Safe-area insets (`env(safe-area-inset-*)`) for notched iPhones and gesture bars.
  - Installable PWA: web app manifest, Apple touch icons, offline service worker, and save storage that survives updates.
  - Lifecycle: auto-pause when the tab or app is backgrounded, a portrait rotation prompt, and no unintended scroll, zoom or rubber-banding on iOS Safari.
  - Desktop support: centred portrait frame with mouse and keyboard shortcuts (`1–4` for fire buttons, `Q`/`W`/`E` to pick a squad, `Space` pause).
- **QA matrix:** iOS Safari (primary target), Android Chrome, and desktop Chrome, Firefox and Safari; 3-year-old phone frame-time check; save migration across schema versions; font and audio licence audit and a credits screen.
- **Gate:** a first-time tester reaches the first checkpoint without help, and the build passes the full mobile/desktop QA matrix and bot regression suite.

## Timeline (solo, full-time)

| Milestone | Weeks |
|---|---|
| M0 The endless climb | 3 |
| M1 Foundations | 2 |
| M2 Fun gate | 3 |
| M3 Content | 8 |
| M4 Art (overlaps M3) | 8 |
| M5 Audio (parallel with M4) | 4 |
| M6 Onboarding, UX & Mobile Polish | 4 |

About 28–32 weeks including buffer (overlapping M3/M4 and M4/M5).

## Code that's reused, not rewritten
- **Headless sim** (`stepArena`, `issueArenaCommand`, `createArenaState` in `src/game/sim.ts`): the climb, the bot and saves build on it directly (renaming "arena" to "climb" can come with M0).
- **Run logic** (`createRun`, `rollUpgradeOffers`, `claimRewardOffer`, `buyShopItem` in `src/game/run.ts` and `modules.ts`): becomes the checkpoint picks and shop once the route layer is removed.
- **Seeded randomness** (`src/game/rng.ts`): deterministic climbs make bot reports and bug reproduction possible.
- **Sprite pipeline** (`tools/sprites/bake.ts`, `rasterizer.ts`, `ENTITY_PX` in `src/render/art.ts`): M4 extends it rather than replacing it.
- **Pixel layout and terrain** (`makePixelLayout` in `src/render/viewport.ts`, `src/render/pixel.ts`, the incremental terrain repaint in `src/render/terrain.ts`): all world rendering stays on whole-number scaling.

## Verification
- **Every change:** `npm run check` (lint, format, typecheck, tests), as `AGENTS.md` requires.
- **Balance:** a bot report (`npm run sim`) committed with each tuning change, with the M2 targets as regression thresholds in CI.
- **Saves:** tests that round-trip `RunState` through save and load at a checkpoint, and load older-version fixtures.
- **Look and feel:** phone-size viewport checks (375×812) and real iOS Safari / Android Chrome testing at each visual milestone.
- **People:** external playtests at the M2, M4 and M6 gates.
