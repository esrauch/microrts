# microrts: Space Orc Crusade Roadmap

From the **Space Orc Crusade Vertical Slice** to a complete, replayable
3-Mission Roguelite Hero-Warband RTS with unified **Vallejo / Norem / Ken Kelly
/ Michael Whelan / Gerald Brom / Frazetta → SC1-era retro pixel art**
(see [GAME.md](GAME.md), [ART.md](ART.md), [UPGRADES.md](UPGRADES.md)).

---

## Milestones

### M0: Docs & Space Orc Crusade Vertical Slice (Current)
- Rewrite `ART.md`, `GAME.md`, `UPGRADES.md`, `ROADMAP.md`, and `README.md` to
  lock in the Space Orc Hero-Warband Roguelite RTS direction and heavy-metal
  retro pixel-art bible.
- Build pure headless simulation (`src/game/crusade_*.ts`):
  - **Reincarnation Draft** (3 Hero Classes × 6 Quirks) + persistent
    **Reincarnation Altar** (`localStorage` Glory, unlocks, bounded perks).
  - **Hero-Direct + Warband Banner** (`FOLLOW / CHARGE / HOLD` + placeable
    Rally Flag) & **Scrap-powered 1-tap Reinforcements** (no workers/buildings).
  - **3-Mission Crusade Loop**:
    1. *Scrapyard Breakout* (Outpost push vs Iron Directorate)
    2. *Tin-Can Hijack* (Detectors, sabotage & vehicle looting)
    3. *Krump da Void-Beast!* (Giant Space-Monster Boss + telegraphed AoEs)
  - **Cosmic War-God Announcer**: Live over-the-top commentary, intermission
    Blessings, and death roasts.
- Generate & bake first wave of **Vallejo/Norem/Kelly/Whelan/Brom → retro pixel
  art** portraits, War-God splash, icons, and battlefield sprites.
- Wire retro-pixel Canvas 2D renderer + Brom-iron portrait/desktop HUD while
  keeping the 4 legacy SC2 proof-of-concept missions accessible under
  `?legacy=1` / **Archives**.
- **Gate:** Full 3-Mission Crusade playable start-to-finish on `375×812` phone
  and `1280×800` desktop; headless Vitest suite covers all 3 Hero classes,
  Warband Banner orders, Scrap reinforcements, Boss telegraphs, and
  Reincarnation persistence; `npm run check && npm run build` passes.

### M1: Heavy-Metal Retro Pixel Art Pass (Full Unit, Boss & Biome Bake)
- Bake dedicated SC1-era pixel sprite sheets for all 3 Space Orc Heroes, all 4
  Warband unit classes, Iron Directorate Troopers/Wardens/Walkers/Bunkers, and
  the Void-Maw Leviathan Boss.
- Bake 3 distinct Whelan/Kelly/Brom planetary tilesets (Volcanic Scrapyard,
  Gilded Iron Foundry, Bioluminescent Crater Nest).
- Add pixelated jagged explosions, meteor drop craters, War-God lightning, and
  purple Kommando cloak shimmer.
- **Gate:** Visual QA pass at `375×812` and `1280×800` confirms instant
  silhouette legibility and unmistakable heavy-metal retro cohesion.

### M2: Crusade Variety, Balance & Replayability
- Expand encounter & map variants per Crusade stage so repeated reincarnations
  stay fresh (seeded side objectives, lootable Directorate tanks, bonus Scrap
  convoys, extra Space-Monster mini-bosses).
- Add headless bot playtesting across all 3 Hero classes and Crusade Tiers 0–3
  to prove tactical decisions (Banner splits, Reinforcements, Boss dodges)
  drive clear rate.
- **Gate:** All 3 Hero classes viable with distinct tactical profiles; passive
  play loses reliably while smart Hero + Warband coordination clears reliably.

### M3: Audio, Juice & Mobile PWA Polish
- Procedural Web Audio retro soundboard (choppa crunch, dakka chatter, War-God
  horn/thunder stings, meteor impact boom, squig-bomb squeal) with iOS Safari
  unlock and mute toggle.
- Safe-area phone polish, touch drag-to-aim previews, colorblind-safe telegraph
  outlines, and offline PWA support.

---

## Verification Contract
- **Every change:** `npm run check` (`eslint`, `prettier --check`, `tsc --noEmit`, `vitest run`).
- **Pure simulation:** Keep `src/game/` strictly free of Canvas/DOM/WebAudio.
- **Bounded loops:** No unbounded `while (true)` loops; cap all one-off CLI runs with `timeout`.
