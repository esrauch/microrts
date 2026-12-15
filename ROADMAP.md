# BREACH BOYZ — Roadmap

## Completed (v1.0 Core Replacement)
- [x] Full teardown of legacy top-down RTS & SC2 modes (preserved in git history at `ae69cfc`).
- [x] Side-view retro pixel art pipeline (`tools/bake_breach_art.py`) with 8 animated character sheets, 7 contraption props, 6 `32×32` toy icons, and 4 heavy-metal parallax sky backdrops.
- [x] Pure headless destructible-pixel terrain grid (`src/game/terrain_grid.ts`) with dirty-rect tracking, material strength tiers, Burna tunneling, and cellular rubble pouring / lava plugging.
- [x] Complete headless siege simulation (`src/game/sim.ts`): Drop-Pod spawner, foolish chargers, all 6 Explosive Toys (with Rokkit gust-steer & Bazooka shockwave rocket-jumping), all 4 Contraptions (Klona-Vat, Momentum Tellyporta, Jump-Pads, Loot Crates), active Directorate enemies, and Stage 16 Void-Maw Boss.
- [x] 16 handcrafted Beach-Boys-punned stages across 4 Tiers (*Surfin' Scrapyard*, *Kokomo Foundry*, *Iron Citadel*, *Void-Maw Reef*).
- [x] One-thumb mobile Auto `0.25×` Bullet-Time aiming, `36px` snap halo, `ZOOM` macro overview, `375px`-safe HUD, and procedural retro Web Audio with 8-bit surf-rock victory sting.

## Future Ideas (v1.1+)
- [ ] Endless "Wipeout Reef" procedural daily breach challenge.
- [ ] Custom stage editor & shareable URL codes.
- [ ] Additional contraptions (magnet cranes, rolling scrap boulders, gravity flip-plates).
