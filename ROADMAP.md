# microrts: Roadmap

From the playable prototype to a commercial-iOS-quality web game (updated 2026-12-06). The design itself is in `GAME.md`.

## Context

microrts already has a playable version of the design in `GAME.md` (commit `519f885`):
- **Run layer:** a branching act route, shops, repair bays, Mandate events, and 3 Act Bosses (`src/game/run.ts`).
- **Upgrade pool:** Weapon/General pads, Refits, Edicts and Mandates (`src/game/modules.ts`).
- **Arenas:** a salvage arena plus Last Stand, Day/Night Siege, Magma Surge and boss arenas (`src/game/arenas.ts`), run by a headless sim with fuel, threat, charges and telegraphed hazards (`src/game/sim.ts`).
- **Presentation:** DOM HUD and modals (`src/ui/hud.ts`), and pixel art baked from procedural 3D models (`tools/sprites/`).
- **Tooling:** 43 tests and GitHub Pages deploys.

What's missing is everything that brings it to commercial iOS game quality: saves, title & pause menus, audio, onboarding, settings, tactile game feel, meta-progression, balance tooling, content depth (4 regular enemy types), and finished art direction.

**Choices this plan is built on:**
- **Platform:** web tech only (Canvas 2D + DOM HUD + Web Audio, installable PWA), targeting phone-first portrait quality on iOS Safari and Android Chrome (plus desktop browser).
- **Art:** procedural only. The 3D-to-pixel bake is the whole art pipeline, so it has to reach commercial-grade readability and polish on phone screens.
- **Team:** solo, full-time, with AI coding assistance. Contract audio only.
- **Timeline:** gated so a design that isn't fun gets caught before heavy content and polish work begins.

## Milestones

Each milestone has a **gate**. Don't move to the next phase until the gate passes.

### M0: Core Game Loop & Colossal HQ Walker (2 weeks)
- **Colossal animated HQ Walker (~half screen width).** Scale and redesign the HQ Walker (`tools/sprites/models/hq_walker.ts`, `src/render/canvas.ts`, `src/game/sim.ts`) so it spans roughly **half the portrait screen width** (~14–16 tiles wide on the 32-tile battlefield), with heavy articulated walking/idle animations and clear deck silhouette.
- **Inline Weapon & General pads on the hull.** Mount both **Weapon pads** (rotating auto-firing turrets) and **General pads** (visible deck bays: drop-pod hatches, tank bay, gunship deck, repair emitter, orbital uplink, plus empty socket plates for unmounted slots) directly inline on the HQ Walker's chassis, visually synced with the bottom ability bar and cooldown/charge state.
- **Tighten the core arena loop.** Smooth HQ Walker arrival/halt/departure transitions, crisp drag-from-bar & tap-to-drop placement onto derelicts, clear visual salvage-to-fuel-to-bank-Ore feedback, instant Leave, and the physical Y-fork transition between stops.
- **Gate:** on a phone screen, the HQ Walker reads immediately as a massive half-screen mobile fortress with all mounted Weapon and General pads visible inline on its hull, and a full Act 1 loop plays cleanly end-to-end.

### M1: Foundations (2 weeks)
- **Run saves.** Save `RunState` (plain JSON-serializable data) to `localStorage` on phase transitions between arenas and stops, with a schema version and migrations (new `src/game/save.ts`). Resume on load; on a corrupt save, offer to abandon the run instead of crashing. Saving mid-arena isn't needed, since arenas last about 2 minutes.
- **Title screen & pause menu.** Minimal title screen (Continue / New Run / Settings) and in-arena pause menu (Resume / Settings / Abandon Run) so runs and settings have a real home.
- **Settings store:** volumes, screen shake, text size, colour-blind palette.
- **Balance bot** (new `tools/sim/autoplay.ts`). Plays headless runs through `createRun`, `createArenaState`, `issueArenaCommand` and `stepArena`, with policies `passive`, `fire-on-ready`, and `greedy`/`safe` salvage. Reports win rate, hull per act, time per arena, and deaths-with-no-fuel. Runs with `npm run sim -- --runs 200 --seed …`.
- **Performance budget.** Measure `stepArena` and render time at peak red-threat unit counts. Target locked 60 fps on iOS Safari and a 3-year-old mid-range Android phone; replace per-unit BFS toward the HQ Walker in `src/game/path.ts` with a per-arena flow field if over budget.
- **Gate:** saves survive a reload mid-run; the bot produces a deterministic report; 60 fps holds at peak unit count.

### M2: Fun gate (3 weeks)
- **Tune** fuel N, the threat curve, salvage rates and charge cooldowns (`src/game/defs.ts`, `run.ts`) with the bot. Targets:
  - `passive` loses Act 1.
  - `fire-on-ready` clears Act 1 about 50% of the time.
  - A good human clears it about 80%+ of the time.
  - Zero deaths-with-no-fuel at full hull (the `GAME.md` rule).
- **Make timing matter in Act 1:** Swarm waves that clump at chokes, plus telegraphed elite attacks and Psionic shield windows.
- **Baseline playtest feel:** lightweight placeholder Web Audio synth (shots, drops, fuel full, leave) + white hit-flashes so testers feel combat rhythm before full audio/VFX work.
- **Settle the open design questions in code:** whether surviving squads left on the field when the HQ Walker leaves grant a carry-over bonus (e.g., partial charge head-start in the next arena), and the shop reroll rules.
- **Escape stretches:** keep the physical fork screen between arenas for now. Prototype an active stretch mechanic only if playtests ask for something between arenas.
- **Playtest:** 5–8 external testers on the web build (phone + desktop), using a short survey: did you want another run, what confused you.
- **Gate:** testers start a second run without being asked, and the bot targets hold. If this fails, iterate here; don't move on.

### M3: Content (8 weeks)
- **Enemies.** Grow the two factions from 4 regular types to about 7–8 each (Swarm: fast, burrow and ambush units; Psionic Elite: shielded units, beams and telegraphed hazards), each with a timing hook.
- **Acts and bosses.** 3 acts, each with its own biome, enemy mix, and **distinct Act Boss model** (currently Acts 2–3 reuse `brood_tyrant`). Every Act Boss gets 2–3 phases with telegraphed attacks.
- **Gimmick arenas.** Give each setpiece a twist of its own, settling `GAME.md`'s open homage question.
- **Pool size.** Fill out the upgrade pool to about 15 General pads, 6 Weapon pads, 25 Refits, 25 Edicts, 8 Mandates and about 20 events (`modules.ts`, `run.ts`).
- **Meta-progression** (new `src/game/meta.ts`, persisted):
  - Unlocks earned from wins and milestones, adding modules, Edicts and events to the pool.
  - A 10-tier difficulty ladder.
  - Run history and stats.
- **Homage and IP audit:**
  - Rename `"Archon Dreadnought"` and `"Overlord Apex"` in `src/game/run.ts`; Archon and Overlord are StarCraft unit names.
  - Grep the repo for any leftover franchise terms or names.
  - Check every setpiece against "no missions or units that are StarCraft's renamed".
- **Gate:** the bot completes all 3 acts at tier 0, and a 1,000-run sweep (or forced-loadout sweep) confirms every module appears in at least one winning build.

### M4: Art direction, procedural (8 weeks; can overlap the end of M3)
All work is in the bake pipeline (`tools/sprites/`) and the renderer (`src/render/`).
- **Shared palette** of 48–64 colours across all sprites and terrain (`rampColor` in `rasterizer.ts`).
  - **Team colours by palette swap:** reserved team-ramp entries swapped at load, replacing the mask-and-brightness tinting in `getTeamSheet` (`src/render/sprites.ts`).
  - A colour-blind-friendly alternative palette.
- **Model pass for readability at phone size:** clear silhouettes, oversized weapons and heads, team-colour patches, and distinct Act 2–3 Boss meshes. Expand animation frames (walk 8, attack 4, death 6–8) and **baked effects sprites**: muzzle flashes, explosions, shield shimmer, strike beams, salvage sparks.
- **Terrain** (`src/render/terrain.ts`):
  - A tileset per act biome, with auto-tiled shorelines and cliffs.
  - Height and cliff shading.
  - Palette-cycled water, lava and magma surge.
  - Small decorative props.
- **Pixel UI skin:** bevelled metal panels, icons baked from the module models, and an open-licence pixel font applied to the DOM HUD (`index.html` CSS, `hud.ts`).
- **Commercial-iOS game feel:**
  - Screen shake, hit flashes, and brief hitstop on heavy impacts.
  - Smooth spring/easing animations on modals, cards, charge pips, and drop-pod impacts.
  - Strike and boss-death flourishes.
  - Unmistakable "fuel full / Leave" and "threat red" visual moments.
  - All intensity effects gated by the M1 accessibility settings.
- **Gate:** a side-by-side phone-size screenshot test where a stranger can tell units, factions, and threats apart at a glance and the screen reads like a finished commercial mobile game.

### M5: Audio (4 weeks, alongside M4; contracted)
- **Web Audio mixer** (new `src/audio/`): music, SFX and UI buses, volume settings, reliable iOS Safari audio unlock on first tap, ducking during pause.
- **Contracted assets:** about 60 sound effects (weapons, drops, salvage, threat stages, UI) and 4–5 music tracks (title, one per act, boss, shop) with a separate intensity layer driven by threat level.
- **Gate:** every gameplay event has crisp, non-fatiguing sound; zero clipping or iOS Safari audio dropouts over a 35-minute run.

### M6: Onboarding, UX & Mobile Polish (4 weeks)
- **First-run tutorial arena**, with guided steps: drop on a derelict, fill fuel, Leave.
- **Codex** describing every module, Edict, Mandate, and enemy, with inline keyword tooltips in offer and shop modals.
- **Accessibility:** text size scaling, colour-blind palette, reduced shake/flashes, and prominent tactical pause.
- **iOS / Mobile web polish:**
  - Safe-area insets (`env(safe-area-inset-*)`) for notched iPhones and gesture bars.
  - Installable PWA: web app manifest, Apple touch icons, offline service worker, and save storage that survives updates.
  - Lifecycle: auto-pause when the tab/app is backgrounded, portrait rotation prompt, and zero unintended scroll/zoom/rubber-banding on iOS Safari.
  - Desktop support: centred portrait frame with mouse and keyboard shortcuts (`1–4` for bar slots, `Space` pause, `M` map).
- **QA matrix:** iOS Safari (primary target), Android Chrome, and desktop Chrome, Firefox, and Safari; 3-year-old phone frame-time check; save migration across schema versions; font & audio licence audit and credits screen.
- **Gate:** a first-time tester finishes Arena 1 without help, and the build passes the full mobile/desktop QA matrix and bot regression suite.

## Timeline (solo, full-time)

| Milestone | Weeks |
|---|---|
| M0 Core Game Loop & HQ Walker | 2 |
| M1 Foundations | 2 |
| M2 Fun gate | 3 |
| M3 Content | 8 |
| M4 Art (overlaps M3) | 8 |
| M5 Audio (parallel with M4) | 4 |
| M6 Onboarding, UX & Mobile Polish | 4 |

About 27–31 weeks including buffer (overlapping M3/M4 and M4/M5).

## Code that's reused, not rewritten
- **Headless sim** (`stepArena`, `issueArenaCommand`, `createArenaState` in `src/game/sim.ts`) and **run logic** (`createRun`, `completeArena`, `pickForkNode`, `buyShopItem` in `src/game/run.ts`): the bot and saves build on these directly.
- **Seeded randomness** (`src/game/rng.ts`): deterministic runs make bot reports and bug reproduction possible.
- **Sprite pipeline** (`tools/sprites/bake.ts`, `rasterizer.ts`, `ENTITY_PX` in `src/render/art.ts`): M0 & M4 extend it rather than replacing it.
- **Pixel layout and helpers** (`makePixelLayout` in `src/render/viewport.ts`, `src/render/pixel.ts`): all world rendering stays on whole-number scaling.

## Verification
- **Every change:** `npm run check` (lint, format, typecheck, tests), as `AGENTS.md` requires.
- **Balance:** a bot report (`npm run sim`) committed with each tuning change, with the M2 targets as regression thresholds in CI.
- **Saves:** tests that round-trip `RunState` through save and load, and load older-version fixtures.
- **Look and feel:** phone-size viewport checks (375×812) and real iOS Safari / Android Chrome testing at each visual milestone.
- **People:** external playtests at the M2, M4 and M6 gates.
