# microrts — Space Orc Crusade

An **over-the-top, light-hearted Space Orc Territory & Socket-Base Roguelite
RTS** for phone and desktop, rendered in gritty *StarCraft 1*–era retro pixel
art inspired by Boris Vallejo, Earl Norem, Ken Kelly, Michael Whelan, Gerald
Brom, and Frank Frazetta.

Lead **1 Reincarnated Space Orc Hero** (*Mega-Boss*, *Purple Kommando*, or
*Scrap-Mek*) and a multi-squad Orc army across a **5-Mission Crusade** for one
booming, unhinged Cosmic War-God. Capture **Scrap Nodes**, build **Base Pads**
(`Boyz Hut`, `Mek-Shop`, `Waaagh! Banner Totem`, `Scrap-Turret`), earn
**Waaagh! Fury** strictly through brawling to tech your War-Camp HQ from
`T1 → T3` (*Choppas & Shootas → Burnas & Scrap Buggies → Mega-Nobz & Kustom
Battle-Wagons*), scout through **Fog of War**, and smash an active **Iron
Directorate AI Commander** and the **Void-Maw Leviathan**. Lose your HQ (or
fall on a no-HQ stealth drop) to get roasted, bank your **Glory**, unlock
upgrades at the **Reincarnation Altar**, and drop right back in with a fresh
quirky Warboss.

```sh
npm install
npm run dev     # http://localhost:5177
npm run check   # lint, format, typecheck, tests
```

Pushing to `main` deploys to GitHub Pages (`.github/workflows/deploy.yml`).
The 4 original SC2 proof-of-concept missions remain available via `?legacy=1`
(or the **Archives** button).

## Layout

- `src/game/`: pure headless simulation & campaign data (zero Canvas or DOM) —
  Space Orc Crusade (`crusade_*.ts`), legacy SC2 missions (`mission_*.ts`,
  `prison_break.ts`, `ghost_of_a_chance.ts`, `enemy_within.ts`, `supreme.ts`),
  tile grid (`map.ts`), and bounded pathfinding (`path.ts`).
- `src/render/`: retro-pixel Canvas 2D renderer, biome terrain, Fog of War,
  animated unit/structure sprites, VFX, interactive minimap, viewport, and
  hybrid touch/mouse input.
- `src/ui/`: phone-first Brom-iron HUD — Squad Group Pills, Hero Abilities,
  on-map Base Pad popover, phone `COMBAT/BASE` toggle (side-by-side on
  desktop), Cosmic War-God announcer, Reincarnation Draft, God-Altar modals,
  and procedural retro Web Audio SFX.
- `tools/`: offline sprite-sheet and biome pixel bakers (`bake_crusade_sprites.py`,
  `bake_crusade_art.py`, `tools/sprites/`).
- `tests/`: Vitest unit and headless simulation suites.

## Docs

- [ART.md](ART.md): Heavy-Metal Fantasy (Vallejo/Norem/Kelly/Whelan/Brom/Frazetta) → SC1-era retro pixel-art bible.
- [GAME.md](GAME.md): Space Orc Crusade design — Territory & Socket-Base RTS, `Scrap + Waaagh! Fury` economy, `T1→T3` tech tree, Hybrid Squad controls, Fog of War, and 5-Mission Crusade.
- [UPGRADES.md](UPGRADES.md): In-mission Mek-Shop tech upgrades, Reincarnation Quirks, War-God Blessings, and permanent Altar Meta.
- [ROADMAP.md](ROADMAP.md): Milestones from the Vertical Slice to the complete 5-Mission RTS release.
- [SOLO_RTS_INSPIRATION_AUDIT.md](SOLO_RTS_INSPIRATION_AUDIT.md): Audit of 243 classic RTS hero/small-squad missions.
- [AGENTS.md](AGENTS.md): Contributor and agent guidelines.
