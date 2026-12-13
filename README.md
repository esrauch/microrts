# microrts — Space Orc Crusade

An **over-the-top, light-hearted Space Orc Hero-Warband Roguelite RTS** for
phone and desktop, rendered in gritty *StarCraft 1*–era retro pixel art inspired
by Boris Vallejo, Earl Norem, Ken Kelly, Michael Whelan, Gerald Brom, and Frank
Frazetta.

Lead **1 Reincarnated Space Orc Hero** (*Mega-Boss*, *Purple Kommando*, or
*Scrap-Mek*) and a **4–12 Orc Warband** controlled via a 1-tap **Warband
Banner** (`FOLLOW / CHARGE / HOLD` + Rally Flag) and **Scrap-powered 1-tap
Reinforcements** across a **3-Mission Crusade** for one booming, unhinged Cosmic
War-God. Die in glory to get roasted, bank your Glory, unlock upgrades at the
Reincarnation Altar, and reincarnate into a fresh quirky Warboss.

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
- `src/render/`: retro-pixel Canvas 2D renderer, terrain, unit sprites, VFX,
  viewport, and touch/mouse input.
- `src/ui/`: phone-first Brom-iron HUD — Hero ability bar, Warband Banner,
  Scrap Reinforcements, Cosmic War-God announcer, Reincarnation Draft, and
  God-Altar modals.
- `tools/sprites/`: offline 3D-to-pixel sprite baker (`npm run bake:sprites`).
- `tests/`: Vitest unit and headless simulation suites.

## Docs

- [ART.md](ART.md): Heavy-Metal Fantasy (Vallejo/Norem/Kelly/Whelan/Brom/Frazetta) → SC1-era retro pixel-art bible.
- [GAME.md](GAME.md): Space Orc Crusade design — Hero + Warband Banner, Scrap Reinforcements, 3 Hero classes, and Roguelite Reincarnation loop.
- [UPGRADES.md](UPGRADES.md): Reincarnation Quirks, War-God Blessings, and permanent Altar Meta.
- [ROADMAP.md](ROADMAP.md): Milestones from the Vertical Slice to full Crusade release.
- [SOLO_RTS_INSPIRATION_AUDIT.md](SOLO_RTS_INSPIRATION_AUDIT.md): Audit of 243 classic RTS hero/small-squad missions.
- [AGENTS.md](AGENTS.md): Contributor and agent guidelines.
