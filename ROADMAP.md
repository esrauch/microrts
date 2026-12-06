# microrts: Roadmap

From the playable prototype to a commercial indie release (drafted 2026-12-06). The design itself is in `GAME.md`.

## Context

microrts already has a playable version of the design in `GAME.md` (commit `519f885`):
- **Run layer:** a branching act route, shops, repair bays, Mandate events, and 3 Act Bosses (`src/game/run.ts`).
- **Upgrade pool:** Weapon/General pads, Refits, Edicts and Mandates (`src/game/modules.ts`).
- **Arenas:** a salvage arena plus Last Stand, Day/Night Siege, Magma Surge and boss arenas (`src/game/arenas.ts`), run by a headless sim with fuel, threat, charges and telegraphed hazards (`src/game/sim.ts`).
- **Presentation:** DOM HUD and modals (`src/ui/hud.ts`), and pixel art baked from procedural 3D models (`tools/sprites/`).
- **Tooling:** 43 tests and GitHub Pages deploys.

What's missing is everything that makes it a product: saves, audio, onboarding, settings, game feel, meta-progression, balance tooling, content depth (4 regular enemy types), finished art direction, and packaging for sale.

**Choices this plan is built on:**
- **Platform:** web/itch.io only.
- **Business model:** premium, with a free demo. No ads and no in-app purchases.
- **Art:** procedural only. No outside art spend: the 3D-to-pixel bake is the whole art pipeline, so it has to reach store-page quality.
- **Team:** solo, full-time, with Claude. Contract audio only.
- **Timeline:** about 9–11 months, gated so a design that isn't fun gets caught before content and polish money is spent.

## Milestones

Each milestone has a **gate**. Don't start the next phase's spending until the gate passes.

### M0: Foundations (2 weeks)
- **Run saves.** Save `RunState` (plain data) to `localStorage` between arenas only, with a schema version and migrations (new `src/game/save.ts`). Resume on load; on a corrupt save, offer to abandon the run instead of crashing. Saving mid-arena isn't needed, since arenas last about 2 minutes.
- **Settings store:** volumes, screen shake, text size, colour-blind palette.
- **Balance bot** (new `tools/sim/autoplay.ts`). Plays headless runs through `createRun`, `createArenaState`, `issueArenaCommand` and `stepArena`, with policies `passive`, `fire-on-ready`, and `greedy`/`safe` salvage. Reports win rate, hull per act, time per arena, and deaths-with-no-fuel. Runs with `npm run sim -- --runs 200 --seed …`.
- **Performance budget.** Measure `stepArena` and render time at peak unit count. Target 60 fps on a mid-range Android phone (about 3 years old) in Chrome; profile the per-unit BFS in `src/game/path.ts` if it's over budget.
- **Gate:** saves survive a reload mid-run; the bot produces a report.

### M1: Fun gate (3 weeks)
- **Tune** fuel N, the threat curve, salvage rates and charge cooldowns (`src/game/defs.ts`, `run.ts`) with the bot. Targets:
  - `passive` loses Act 1.
  - `fire-on-ready` clears Act 1 about 50% of the time.
  - A good human clears it about 80%+ of the time.
  - Zero deaths-with-no-fuel at full hull (the GAME.md rule).
- **Make timing matter in Act 1:** Swarm waves that clump at chokes, plus telegraphed elite attacks.
- **Settle the open design questions in code:** what happens to units left behind when the Walker leaves (recommendation: refund to the active cap), and the shop reroll rules.
- **Escape stretches:** keep the fork screen between arenas for now. Prototype one stretch option only if playtests ask for something between arenas.
- **Playtest:** 5–8 external testers on the web build, using a short survey: did you want another run, what confused you.
- **Gate:** testers start a second run without being asked, and the bot targets hold. If this fails, iterate here; don't move on.

### M2: Content (8 weeks)
- **Enemies.** Grow the two factions from 4 regular types to about 7–8 each (Swarm: fast, burrow and ambush units; Psionic Elite: shielded units, beams and telegraphed hazards), each with a timing hook.
- **Acts and bosses.** 3 acts, each with its own biome and enemy mix. Every Act Boss gets 2–3 phases with telegraphed attacks.
- **Gimmick arenas.** Give each setpiece a twist of its own, settling GAME.md's open homage question.
- **Pool size.** Fill out the upgrade pool to about 15 General pads, 6 Weapon pads, 25 Refits, 25 Edicts, 8 Mandates and about 20 events (`modules.ts`, `run.ts`).
- **Meta-progression** (new `src/game/meta.ts`, persisted):
  - Unlocks earned from wins and milestones, adding modules, Edicts and events to the pool.
  - A 10-tier difficulty ladder.
  - Run history and stats.
- **Homage and IP audit:**
  - Rename "Archon Dreadnought" and "Overlord Apex" in `run.ts`; Archon and Overlord are StarCraft unit names.
  - Grep for other franchise names, such as the "GLA" comments.
  - Check every setpiece against "no missions or units that are StarCraft's renamed".
- **Gate:** the bot can complete all 3 acts at tier 0, and every module appears in at least one winning bot build.

### M3: Art direction, procedural (8 weeks; can overlap the end of M2)
All work is in the bake pipeline (`tools/sprites/`) and the renderer (`src/render/`).
- **Shared palette** of 48–64 colours across all sprites and terrain (`rampColor` in `rasterizer.ts`).
  - **Team colours by palette swap:** reserved team-ramp entries swapped at load. This replaces the mask-and-brightness tinting in `getTeamSheet` (`src/render/sprites.ts`).
  - A colour-blind-friendly alternative palette.
- **Model pass for readability at 25px:** clear silhouettes, oversized weapons and heads, team-colour patches. Add more animation frames (walk 8, attack 4, death 6–8) and **baked effects sprites**: muzzle flashes, explosions, shield shimmer, strike beams, salvage sparks.
- **Terrain** (`src/render/terrain.ts`):
  - A tileset per biome, with shorelines and cliffs that join up automatically.
  - Height and cliff shading.
  - Palette-cycled water, lava and the magma surge.
  - Small decorative props.
- **Pixel UI skin:** bevelled metal panels, icons baked from the module models, and an open-licence pixel font, applied to the DOM HUD (`index.html` CSS, `hud.ts`).
- **Game feel:**
  - Screen shake and hit flashes.
  - A brief freeze on big hits.
  - Strike and boss-death flourishes.
  - Clear "fuel full / Leave" and "threat red" moments.
  - All gated by the settings from M0.
- **Store art:** itch cover, banner, screenshots and short gameplay clips (GIF or video), rendered in-engine from scripted states (new `tools/capture/`).
- **Gate:** a side-by-side screenshot test. A stranger can tell units, factions and threats apart at phone size, and the itch cover reads as a finished game.

### M4: Audio (4 weeks, alongside M3; contracted)
- **Web Audio mixer** (new `src/audio/`): music, SFX and UI buses, volume settings, audio unlocked on the first tap on mobile, ducking during pause.
- **Contracted assets:** about 60 sound effects (weapons, drops, salvage, threat stages, UI) and 4–5 music tracks (menu, one per act, boss, shop) with a separate intensity layer driven by threat level.
- **Gate:** every gameplay event has a sound; none clip or fatigue over a 35-minute run.

### M5: Onboarding and UX (3 weeks)
- **First-run tutorial arena**, with guided steps: drop on a derelict, fill fuel, Leave.
- **Codex** describing every module, Edict and enemy, with keyword tooltips in the offer and shop modals.
- **Accessibility:** text size, colour-blind palette, reduced shake and flashes, and tactical pause made prominent.
- **Lifecycle:** pause when the tab is hidden, a message asking players to rotate to portrait, and a desktop layout (centred portrait, mouse and keyboard shortcuts for the bottom bar).
- **Gate:** a first-time tester finishes Arena 1 without help.

### M6: Packaging and release (4 weeks)
- **Builds.** Demo and full builds from one codebase, via Vite modes (`import.meta.env.VITE_EDITION`):
  - The demo is Act 1 with a capped meta-progression.
  - The demo build doesn't contain the full game's content at all, rather than just locking it.
  - `npm run build:demo` and `npm run build:full`.
- **Installable web app:** an app manifest, icons, an offline service worker, and save storage that survives updates.
- **itch.io:**
  - Free browser demo.
  - Paid full game. Confirm early whether itch supports paid browser play or whether the full game ships as a paid downloadable zip of the web build. Its page sits behind the purchase, so the full build should not stay on public GitHub Pages; keep Pages for the demo only.
  - Publish via `butler` from CI.
- **QA matrix:** iOS Safari, Android Chrome, and desktop Chrome, Firefox and Safari; low-end phone performance; save migration across versions.
- **Legal:** licence audit (font, audio contracts), privacy note (no tracking; optional local-only error log), and credits.
- **Gate:** a release candidate passes the QA matrix and the bot's regression report.

### Continuous: marketing (from M1)
- A devlog cadence with GIFs from `tools/capture/`, a mailing list, and itch "follow".
- Release the demo at the end of M3 or M4 to build an audience.
- Launch with a discount; plan 1–2 post-launch patches (balance from player feedback plus the bot) and a content update.

## Timeline (solo, full-time)

| Milestone | Weeks |
|---|---|
| M0 Foundations | 2 |
| M1 Fun gate | 3 |
| M2 Content | 8 |
| M3 Art (overlaps M2) | 8 |
| M4 Audio (parallel with M3) | 4 |
| M5 Onboarding | 3 |
| M6 Packaging | 4 |

About 40 weeks including buffer, with the demo around week 22–26 and launch around week 40–44.

## Code that's reused, not rewritten
- **Headless sim** (`stepArena`, `issueArenaCommand`, `createArenaState` in `src/game/sim.ts`) and **run logic** (`createRun`, `completeArena`, `pickForkNode`, `buyShopItem` in `src/game/run.ts`): the bot and saves build on these directly.
- **Seeded randomness** (`src/game/rng.ts`): deterministic runs make bot reports and bug reproduction possible.
- **Sprite pipeline** (`tools/sprites/bake.ts`, `rasterizer.ts`, `ENTITY_PX` in `src/render/art.ts`): M3 extends it rather than replacing it.
- **Pixel layout and helpers** (`makePixelLayout` in `src/render/viewport.ts`, `src/render/pixel.ts`): all world rendering stays on whole-number scaling.

## Verification
- **Every change:** `npm run check` (lint, format, typecheck, tests), as AGENTS.md requires.
- **Balance:** a bot report (`npm run sim`) committed with each tuning change, with the M1 targets as regression thresholds in CI.
- **Saves:** tests that round-trip `RunState` through save and load, and load older-version fixtures.
- **Builds:** CI builds both editions; a test asserts the demo bundle contains no Act 2–3 content.
- **Look and feel:** the built-in browser at phone size (375×812) for each visual milestone, with screenshots in the PR.
- **People:** external playtests at the M1, M3 and M5 gates.
