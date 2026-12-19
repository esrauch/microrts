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

### M1a–M4: Complete 5-Mission Territory & Socket-Base RTS (Done)
- Baked all 16 animated unit sprite sheets (including `T3` **Mega-Nobz** &
  **Kustom Battle-Wagon**), 4 Orc Base Pads, Directorate structures, and 3
  planetary biome tilesets (`Volcanic Scrapyard`, `Gilded Iron Foundry`,
  `Bioluminescent Void Crater`), plus retro pixel VFX & top-down vehicle
  rotation.
- Shipped the full **Territory & Socket-Base RTS Engine** (`Scrap ⚙` + combat
  `Fury 🔥`, Base Pads, `T1 → T3` HQ tech, 3 Mek Upgrades, Fog of War, Armor
  Counters, War-Camp Rez, real Tactical Directorate AI, and between-mission
  checkpoint auto-save), hybrid phone/desktop HUD, and Procedural Web Audio
  Retro Soundboard.

### M5: 5-Act Branching Crusade & S-Tier 5-Minute SC2 Ports (Done)
- Implemented 3 reusable RTS scenario primitives in `src/game/crusade_sim.ts` &
  `src/game/crusade_ai.ts`:
  - **`P1` World Cycle**: Day/Night cycle with timed barricade breach (`Night
    of da Void-Squigs` / *Outbreak*) and Arctic Flash-Freeze windows that lock
    Directorate units, turrets, and AI production (`Cryo-Foundry Raid` /
    *Harvest of Screams*).
  - **`P2` Scheduled Rail Convoys**: Multi-track armored scrap-trains with
    escorts, trackside bunker drops, Kill-Squad escalation, and loot pinatas
    (`Da Great Scrap-Train Heist` / *The Great Train Robbery*).
  - **`P3` Multi-Lock & Diagonal Tug-of-War**: Simultaneous Celestial Shrine
    locks with AI recapture pressure (`Three Shrines of Gork` / *Temple of
    Unification*) and a live diagonal psionic duel push with checkpoint waves
    (`Rak'Waaagh!` / *Rak'Shir*).
- Added the **10-Mission Drop Zone Picker** on Draft and **Branch A / Branch B**
  selection on War-God Intermissions (`src/ui/crusade_hud.ts`), full retro
  rendering overlays (`src/render/crusade_canvas.ts`), and headless Vitest
  verification (`tests/crusade_sc2_ports.test.ts`).

---

## Future Expansion Candidates (From Ranked 83-Mission SC2 Matrix)
- **Next S-Tier Wave (`#6–#16`)**: *Waking the Ancient* (feed-to-push), *In
  Utter Darkness* (endless survival), *The Devil's Playground* (periodic lava
  tide), *Belly of the Beast* (dungeon dive), *The Reckoning* (3-lane siege),
  and *Forbidden Weapon* (sweeping purifier beam).
- **Custom Sprite Polish**: Dedicated multi-car Scrap-Train & Coolant Spire
  pixel sheets via `tools/bake_crusade_sprites.py`.

---

## Verification Contract
- **Every change:** `npm run check` (`eslint`, `prettier --check`, `tsc --noEmit`, `vitest run`).
- **Pure simulation:** Keep `src/game/` strictly free of Canvas/DOM/WebAudio.
- **Bounded loops:** No unbounded `while (true)` loops; cap all one-off CLI runs with `timeout`.
