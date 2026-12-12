# microrts

A **single-player sneaky-hero RTS campaign** for phone and desktop, in top-down
2D pixel art, built with TypeScript, HTML5 Canvas, and Vite.

You control one perma-cloaked Spec-Ops Hero infiltrating fortified bases,
disabling detection grids, hijacking enemy war machines, and painting allied
support strikes — while your autonomous AI Allied Base pushes waves down the
lanes.

```sh
npm install
npm run dev     # http://localhost:5177
npm run check   # lint, format, typecheck, tests
```

Pushing to `main` deploys to GitHub Pages (`.github/workflows/deploy.yml`).

## Layout

- `src/game/`: pure headless simulation and campaign data (zero Canvas or DOM):
  mission types (`mission_types.ts`), 3-slot Spec-Ops loadouts (`loadout.ts`),
  handcrafted mission builders (`prison_break.ts`), stealth/ability/AI-wave sim
  (`mission_sim.ts`), tile grid (`map.ts`), and bounded pathfinding (`path.ts`).
- `src/render/`: the Canvas 2D pixel-art renderer (`mission_canvas.ts`),
  normal-mapped terrain & stratified cliffs (`terrain.ts`), sprite bank
  (`sprites.ts`), hero-following viewport (`viewport.ts`), and touch/mouse input
  (`mission_input.ts`).
- `src/ui/`: the phone-first DOM HUD (`mission_hud.ts`) — objective bar,
  cloak/detection indicator, 4 thumb ability buttons + calldown button, Armory
  Box loadout switcher, and checkpoint/debrief modals.
- `tools/sprites/`: offline 3D-to-pixel sprite baker (`npm run bake:sprites` →
  `public/sprites/`).
- `tests/`: Vitest unit and headless mission tests.

## Docs

- `GAME.md`: core sneaky-hero campaign design and decisions.
- `UPGRADES.md`: 3-slot Spec-Ops loadout catalog, calldowns, and ally wave upgrades.
- `SOLO_RTS_INSPIRATION_AUDIT.md`: audit of 243 single-hero & small-squad missions across SC2, RA3, C&C3, and WC3.
- `ART.md`: Art Bible & two-tier retro pixel-art direction (Frank Frazetta, Julie Bell, Ken Kelly, Joe Jusko × *TMNT: The Cowabunga Collection* arcade pixel art).
- `ROADMAP.md`: milestones from the "Prison Break" vertical slice to a 10-mission release.
- `AGENTS.md`: contributor and agent guidelines.
