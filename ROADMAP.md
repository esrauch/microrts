# microrts: Roadmap

From the playable prototype to a commercial-iOS-quality web game (updated 2026-12-06: M0 done; next is M1). The design itself is in `GAME.md`; the upgrade pool is in `UPGRADES.md`.

## Context

The design has shifted from fuel arenas on a route map to an **endless climb**: the HQ Walker crawls upward and stops only while blocked, Ore burns as fuel, weapons aim themselves while you choose when to fire, you give squads one command at a time, and checkpoints every ~90 seconds pay out, rank up survivors, and offer picks and a shop.

**Where it stands (M0 done, `24923ff` and `9398484`):** the prototype now plays the endless climb end to end.
- **The climb:** one continuous run scored by altitude, with checkpoints every ~950 m (Ore payout, squad rank-ups, a free pick of 3, a shop showing fuel as seconds of burn) and a death screen with a best-altitude record.
- **Ore as fuel:** earned per tile climbed and from capture spots that mine automatically once claimed, burned every second; at 0 Ore the hull burns.
- **Blocking:** enemies, barricades and Swarm nests in front of the hull stop the crawl.
- **Weapons aim themselves** (no manual targeting): auto-turrets, button-fired artillery with charges, and aimed missiles, with mount arcs.
- **Escorting squads** that replace losses over time and defend the hull; tap a portrait, then the battlefield, to move one.
- **Tooling:** 55 tests, including a headless climb with `passive` and `fire-on-ready` policies (`tests/sim.test.ts`), the seed of M1's balance bot.

**Known gaps carried forward:**
- **Balance is rough.** Bots die at about 2–2.5 minutes, from hull damage while Ore sits at 100–250, so Ore isn't yet the pressure GAME.md wants (M2).
- **Squads rank up in place** at a checkpoint rather than boarding the Walker (animation in M4).
- **Setpieces** (Last Stand, Day/Night, Magma, bosses) were removed with the route layer; they return in M3 if GAME.md keeps them.

What's missing is everything that brings it to commercial iOS game quality: saves, title and pause menus, audio, onboarding, settings, tactile game feel, meta-progression, balance tooling, content depth (4 regular enemy types), and finished art direction.

**Choices this plan is built on:**
- **Platform:** web tech only (Canvas 2D + DOM HUD + Web Audio, installable PWA), targeting phone-first portrait quality on iOS Safari and Android Chrome (plus desktop browser).
- **Art:** procedural only. The 3D-to-pixel bake is the whole art pipeline, so it has to reach commercial-grade readability and polish on phone screens.
- **Team:** solo, full-time, with AI coding assistance. Contract audio only.
- **Timeline:** gated so a design that isn't fun gets caught before heavy content and polish work begins.

## Milestones

Each milestone has a **gate**. Don't move to the next phase until the gate passes.

### M0: The endless climb ✅ Done (`24923ff`, `9398484`)
Converted the prototype to the loop in `GAME.md`: the route layer is gone (taking the StarCraft-named bosses with it), and the climb, checkpoints, Ore-as-fuel, blocking, auto-aiming weapons, escorting squads and the death screen are in, as summarised under Where it stands.

**Changes from the plan, found while building it:**
- **Firing arcs are ±100°, not ±70°.** With ±70° the starting Autocannon couldn't reach enemies attacking the hull's sides and scored no kills.
- **Escorts also defend the hull.** Otherwise they ignored enemies on the far side of it.
- **No manual targeting.** Tapping an enemy was dropped during M0 (GAME.md, 2026-12-06), so squad commands are moves only.
- **Starting tuning** moved off the plan's values (0.7 Ore per tile against 1.2 Ore/s burn, 15-Ore capture spots at least 18 tiles apart, a slower threat ramp, gentler early waves). M2 retunes all of it.

**Gate status:** met in code: a climb plays cleanly from start to death on a phone, through checkpoints, with no route or fork code left. "Several checkpoints" isn't shown yet: bots reach one. That moves into M2's targets.

### M1: Foundations (2 weeks)
- **Run saves.** At each checkpoint, save `RunState` **and the climb state** (`ArenaState`: map rows, units, capture spots, scroll and altitude; all plain JSON-serializable data) to `localStorage`, with a schema version and migrations (new `src/game/save.ts`). Since M0 the climb is one long-lived state, so `RunState` alone can't restore the field. Resume on the checkpoint screen; on a corrupt save, offer to abandon the run instead of crashing. Saving between checkpoints isn't needed, since they're ~90 seconds apart.
- **Title screen and pause menu.** A minimal title screen (Continue / New Climb / Settings) and an in-run pause menu (Resume / Settings / Abandon Run).
- **Settings store:** volumes, screen shake, text size, colour-blind palette.
- **Balance bot** (new `tools/sim/autoplay.ts`, growing out of the headless climb in `tests/sim.test.ts`). Plays headless climbs through the sim with policies `passive`, `fire-on-ready`, and `fire-on-ready + squad commands`. Reports altitude reached, time stalled, time at 0 Ore, hull at each checkpoint, and cause of death. Runs with `npm run sim -- --runs 200 --seed …`.
- **Performance budget.** Measure sim and render time at peak unit counts while scrolling, including spawning ahead and cleaning up behind. Target locked 60 fps on iOS Safari and a 3-year-old mid-range Android phone; replace per-unit BFS in `src/game/path.ts` with a flow field if over budget.
- **Gate:** saves survive a reload mid-climb; the bot produces a deterministic report; 60 fps holds at peak unit count.

### M2: Fun gate (3 weeks)
- **Tune** the Ore burn rate, Ore from advancing, the checkpoint payout floor, difficulty ramp and cooldowns (`CLIMB` and `THREAT_TUNING` in `src/game/defs.ts`) with the bot. Starting point from M0: bots die at about 2–2.5 minutes from hull damage while Ore piles up, so the hull needs to last longer and Ore needs to bite. Targets, from GAME.md's run length:
  - `passive` dies within about 2 minutes.
  - `fire-on-ready` dies around 3–4 minutes, so timing and squad commands are worth something.
  - An average human run ends around 5 minutes; a strong build reaches 10–15.
  - A typical run passes several checkpoints (M0's remaining gate item).
  - Stalls and running dry actually cost runs: some deaths should come from an empty tank, not only from hull damage in combat.
  - No build-independent stall deaths: every starting kit can clear a blocked road (the UPGRADES.md guardrail).
- **Make timing matter early:** Swarm waves that clump at chokes, telegraphed elite attacks and Psionic shield windows in the first minutes of a climb.
- **Measure tap load:** taps per minute during ambushes. If one thumb can't keep up with fire buttons and squad commands, switch squad selection to sticky (the fallback in GAME.md).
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
Detailed visual target and baking spec in `ART.md` (StarCraft: Remastered–grade HD-2D cliffs, terrain materiality, and consistent upper-left lighting). All work is in the offline bake pipelines (`tools/sprites/`, new `tools/terrain/`) and the renderer (`src/render/`).
- **Resolution upgrade (`32px/tile`) & shared palette:** move from `16px/tile` to crisp `32px/tile` HD-2D pre-renders with a unified muted military-ground palette and high-contrast unit accents.
  - **Team colours by palette swap:** reserved team-ramp entries swapped at load, replacing the mask-and-brightness tinting in `getTeamSheet` (`src/render/sprites.ts`).
  - A colour-blind-friendly alternative palette.
- **Model pass for readability at phone size:** clear silhouettes, baked contact AO, metallic specular highlights, distinct elite models, and finished barricade and nest models (M0's are placeholders). Expand animation frames (walk 8, attack 4, death 6–8) and **baked effects sprites**: muzzle flashes, explosions, shield shimmer, missile trails, artillery shells.
- **SC:R-grade terrain & cliffs** (new `tools/terrain/` baker + `src/render/terrain.ts`, keeping world-anchored incremental scrolling):
  - Pre-baked seamless ground material atlases (4–8 variants per surface) with alpha-masked organic transitions per altitude band.
  - Sculpted 3D-to-2D autotiled cliff mesas with stratified sedimentary faces, fractures, base talus rubble, and deep ambient-occlusion cast shadows.
  - Stepped eroded shorelines with multi-frame animated foam and caustics.
  - Baked ground doodad & decal atlas (bushes, craters, boulders, weathered steel deck plates, wreckage ribs).
- **Pixel UI skin:** bevelled metal panels, icons and squad portraits baked from the models, and an open-licence pixel font applied to the DOM HUD (`index.html` CSS, `hud.ts`).
- **Commercial-iOS game feel:**
  - Screen shake, hit flashes, and brief hitstop on heavy impacts.
  - Smooth spring/easing animations on modals, cards, charge pips and checkpoint arrivals, including surviving squads boarding the HQ Walker at a checkpoint.
  - Missile and artillery impact flourishes.
  - Unmistakable "Ore low", "hull burning", "blocked" and "checkpoint" moments.
  - All intensity effects gated by the M1 accessibility settings.
- **Gate:** a side-by-side phone-size screenshot test where a stranger can tell units, factions and threats apart at a glance, and the screen reads like a finished commercial mobile game.

### M5: Audio (4 weeks, alongside M4; contracted)
- **Web Audio mixer** (new `src/audio/`): music, SFX and UI buses, volume settings, reliable iOS Safari audio unlock on first tap, ducking during pause.
- **Contracted assets:** about 60 sound effects (weapons, missiles, squads, checkpoint, Ore low, hull burning, UI) and 4–5 music tracks (title, one per early altitude band, checkpoint/shop) with an intensity layer driven by threat and stalling.
- **Gate:** every gameplay event has crisp, non-fatiguing sound; zero clipping or iOS Safari audio dropouts over a 15-minute climb.

### M6: Onboarding, UX & Mobile Polish (4 weeks)
- **First-climb tutorial**, with guided steps: fire artillery, give a squad a command, reach the first checkpoint and make a pick.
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
| M0 The endless climb | ✅ done |
| M1 Foundations | 2 |
| M2 Fun gate | 3 |
| M3 Content | 8 |
| M4 Art (overlaps M3) | 8 |
| M5 Audio (parallel with M4) | 4 |
| M6 Onboarding, UX & Mobile Polish | 4 |

About 25–29 weeks remaining, including buffer (overlapping M3/M4 and M4/M5).

## Code that's reused, not rewritten
- **Headless climb sim** (`createArenaState`, `stepArena`, `issueArenaCommand`, `applyLoadout`, `spawnEnemyUnit` in `src/game/sim.ts`): the bot and saves build on it directly. Renaming "arena" to "climb" is a mechanical cleanup for whenever it's convenient.
- **Run logic** (`createRun`, `reachCheckpoint`, `leaveCheckpoint`, `endRun`, `claimRewardOffer`, `buyShopItem` in `src/game/run.ts`; `rollUpgradeOffers` and the pad stats in `modules.ts`): saves serialise this `RunState`.
- **Seeded randomness** (`src/game/rng.ts`): deterministic climbs make bot reports and bug reproduction possible.
- **Sprite pipeline** (`tools/sprites/bake.ts`, `rasterizer.ts`, `ENTITY_PX` in `src/render/art.ts`): M4 extends it rather than replacing it.
- **Pixel layout and terrain** (`makePixelLayout` in `src/render/viewport.ts`, `src/render/pixel.ts`, the incremental terrain repaint in `src/render/terrain.ts`): all world rendering stays on whole-number scaling.

## Verification
- **Every change:** `npm run check` (lint, format, typecheck, tests), as `AGENTS.md` requires.
- **Balance:** a bot report (`npm run sim`) committed with each tuning change, with the M2 targets as regression thresholds in CI.
- **Saves:** tests that round-trip `RunState` and the climb state through save and load at a checkpoint (the resumed climb steps identically to the original), and load older-version fixtures.
- **Look and feel:** phone-size viewport checks (375×812) and real iOS Safari / Android Chrome testing at each visual milestone.
- **People:** external playtests at the M2, M4 and M6 gates.
