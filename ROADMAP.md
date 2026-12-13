# microrts: Space Orc Crusade Roadmap

From the **Hero-Warband Vertical Slice** (complete) to a **complete but small
5-Mission Territory & Socket-Base Roguelite RTS** with unified **Vallejo /
Norem / Ken Kelly / Michael Whelan / Gerald Brom / Frazetta → SC1-era retro
pixel art** (see [GAME.md](GAME.md), [ART.md](ART.md), [UPGRADES.md](UPGRADES.md)).

---

## Completed Milestones

### M0: Docs & Space Orc Crusade Vertical Slice (Done)
- Locked in the Space Orc Crusade theme, heavy-metal retro pixel art bible,
  Reincarnation Draft (3 Hero Classes × 6 Quirks), War-God Announcer, and
  persistent Reincarnation Altar (`localStorage`).
- Shipped playable 3-mission vertical slice (`src/game/crusade_*.ts`,
  `src/render/crusade_canvas.ts`, `src/ui/crusade_*.ts`) while preserving the 4
  legacy SC2 missions under `?legacy=1` / **Archives**.

### M1a: Core 14 Animated Unit Sprite Sheets (Done)
- Built [tools/bake_crusade_sprites.py](tools/bake_crusade_sprites.py) and
  baked all 14 SC1-era animated sprite sheets (3 Heroes, 5 Orc Warband units,
  4 Iron Directorate units, Void Brood, and Void-Maw Leviathan Boss) with
  walk/attack animation state wiring and live visual QA.

---

## Expansion Milestones (Complete Small RTS)

### M1b: T3 Capstone Units, Base Pad Structures & 3 Biome Tilesets
- Generate & bake animated 4-frame sprite sheets for the 2 new `T3` units:
  **Mega-Nobz** (`38px`) and **Kustom Battle-Wagon** (`56px`).
- Generate & bake pixel sprites for all **4 Orc Base Pads** (`Boyz Hut`,
  `Mek-Shop`, `Waaagh! Banner Totem`, `Scrap-Turret`), **Empty Base Socket**,
  **Scrap Nodes**, and **Iron Directorate structures** (`Bunker`, `Sensor
  Tower`, `Reactor Core`, `Directorate Citadel`, `Void Brood Nest`).
- Bake 3 distinct Whelan/Kelly/Brom planetary tilesets: **Volcanic Scrapyard**,
  **Gilded Iron Foundry**, and **Bioluminescent Void Crater**.
- **Gate:** Contact-sheet audit confirms zero chroma fringes, crisp silhouette
  hierarchy (`T1 → T3`), and unified lighting across all 3 biomes.

### M2: Territory & Socket-Base RTS Engine (`src/game/`)
- **Economy & Tech**: Add capturable **Scrap Nodes** (`Scrap ⚙` passive income)
  + combat-only **Waaagh! Fury 🔥**, **Fixed Base Pads** (build/repair/sell
  with construction progress), **War-Camp HQ Tiering (`T1 → T2 → T3`)**, **3
  Mek-Shop Upgrades**, and **3–6s Unit Build Queues** auto-marching to the
  Rally Flag.
- **Classic Mini-RTS Battlefield**:
  - **Fog of War** grid (`unexplored / explored / visible`) updated by unit,
    Hero, Outpost, and Totem vision radii + Detector integration.
  - **Armor/Damage Counter Matrix** (`Light / Armored / Structure`) across all
    Orc, Directorate, and Void units.
  - **War-Camp Hero Rez (`15s` timer + Scrap/Fury penalty)** when HQ stands;
    HQ destruction (or Hero death on M2 with no HQ) ends the Crusade.
- **Real Tactical Iron Directorate AI Commander**: Economy harvesting from
  Directorate nodes, squad production, recapturing undefended player Scrap
  Nodes/Outposts, base defense recall when raided, and timed `T1 → T3`
  escalation.
- **Between-Mission Auto-Save**: Persist active Crusade state in `localStorage`
  between missions so 5-mission runs resume cleanly across reloads.
- **Gate:** Pure headless Vitest suite covers Economy (`Scrap` + `Fury`), Base
  Pads, `T1→T3` tech + Mek Upgrades, Fog of War, Armor Counters, Hero Rez vs.
  HQ Loss, Tactical AI node-recapture, and Save/Resume.

### M3: 5-Mission Crusade Maps & Hybrid Squad/Base HUD
- Author all **5 handcrafted RTS Crusade missions** (`M1: Scrapyard Breakout`,
  `M2: Tin-Can Hijack`, `M3: Hold da Scrap-Fort`, `M4: Foundry Blitz`,
  `M5: Krump da Void-Beast!`) with balanced Scrap Node layouts, Base Pad
  sockets, chokes, and escalation pacing.
- Upgrade renderer & input (`src/render/crusade_canvas.ts`) for **Fog of War
  shroud**, **Hybrid Squad Selection** (desktop drag-box/click + 1-tap `ALL /
  HERO / BOYZ / DAKKA / RIGS` pills + `A-MOVE / HOLD / RALLY`), **Interactive
  Minimap** (tap to pan, right-click/rally to order), and **On-Map Base Pad
  Popover**.
- Upgrade responsive HUD (`src/ui/crusade_hud.ts`) with **`Scrap ⚙` + `Fury 🔥`
  top bar**, phone **`COMBAT / BASE` dock toggle** (`375×812`), and desktop
  **side-by-side Combat + Train/Tech console** (`1280×800`).
- **Gate:** Full 5-mission visual QA at `375×812` and `1280×800` with zero HUD
  clipping, clean Fog of War readability, and responsive touch/mouse orders.

### M4: Procedural Retro Web Audio, Headless Bot Balance & Final Polish
- Build zero-dependency **Procedural Web Audio Retro Soundboard** (`src/audio/`
  or `src/ui/audio.ts`): choppa clangs, dakka chatter, flame roars, Battle-Wagon
  lobba thumps, Tesla zaps, build/tech chimes, War-God horn stings, with iOS
  Safari unlock and top-bar mute toggle.
- Run **headless bot balance tests** across all 5 missions and all 3 Hero
  classes: passive/no-macro play must lose reliably against the Directorate AI,
  while active node-capture + counter-composition + Hero micro clears reliably.
- **Gate:** `npm run check && npm run build` green; live gameplay verified on
  phone portrait and desktop; deployed cleanly to GitHub Pages.

---

## Verification Contract
- **Every change:** `npm run check` (`eslint`, `prettier --check`, `tsc --noEmit`, `vitest run`).
- **Pure simulation:** Keep `src/game/` strictly free of Canvas/DOM/WebAudio.
- **Bounded loops:** No unbounded `while (true)` loops; cap all one-off CLI runs with `timeout`.
