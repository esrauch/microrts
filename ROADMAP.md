# microrts: Space Orc Crusade Roadmap

From the **Hero-Warband Vertical Slice** (complete) to a **complete but small
5-Mission Territory & Socket-Base Roguelite RTS** with unified **Vallejo /
Norem / Ken Kelly / Michael Whelan / Gerald Brom / Frazetta → SC1-era retro
pixel art** (see [GAME.md](GAME.md), [ART.md](ART.md), [UPGRADES.md](UPGRADES.md)).

---

## Completed Milestones

### M0: Docs & Space Orc Crusade Vertical Slice (Done)
- Locked in the Space Orc Crusade theme, heavy-metal retro pixel art bible,
  Reincarnation Draft (3 Hero Classes × 6 Quirks), and War-God Announcer.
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

### M5: Linear 10-Mission Single-Player RTS & SC2-Authentic Hero Kits (Done)
- Implemented 3 reusable RTS scenario primitives in `src/game/crusade_sim.ts` &
  `src/game/crusade_ai.ts`:
  - **`P1` World Cycle**: Day/Night cycle with timed barricade breach (`M06
    Night of da Void-Squigs` / *Outbreak*) and Arctic Flash-Freeze windows
    (`M08 Cryo-Foundry Raid` / *Harvest of Screams*).
  - **`P2` Scheduled Rail Convoys**: Multi-track armored scrap-trains with
    escorts, trackside bunker drop, Kill-Squad escalation, and loot pinatas
    (`M04 Da Great Scrap-Train Heist` / *The Great Train Robbery*).
  - **`P3` Multi-Lock & Diagonal Tug-of-War**: Simultaneous Celestial Shrine
    locks with AI recapture pressure (`M02 Three Shrines of Gork` / *Temple of
    Unification*) and a live diagonal psionic duel push with checkpoint waves
    (`M10 Rak'Waaagh!` / *Rak'Shir*).
- Stripped all roguelite meta currency, rerolls, random quirks, and random
  intermission blessings to deliver a clean **Linear 10-Mission Single-Player
  Campaign (`M01 → M10`)** with **5 Mission-Fitted SC2-Authentic Commander Kits**
  (*WoL Raider*, *LotV Alarak + Orbital*, *WoL Tosh/Nova*, *WoL Swann/Karax*,
  *HotS Kerrigan*), Fury-gated calldowns, Next Mission / Retry Mission flow, and
  cleared mission tracking (`localStorage`).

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
