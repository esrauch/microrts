# microrts

A roguelike action-RTS for the browser: an HQ Walker's endless climb through
enemy territory, in top-down 2D pixel art, built with TypeScript, HTML5 Canvas
and Vite.

```sh
npm install
npm run dev     # http://localhost:5177
npm run check   # lint, format, typecheck, tests
```

Pushing to `main` deploys to GitHub Pages (`.github/workflows/deploy.yml`).

## Layout

- `src/game/`: the game's rules and state, plain data with no Canvas or DOM, so
  it can be tested and run headless: the climb sim (`sim.ts`), the run and its
  checkpoints (`run.ts`), and the upgrade pool (`modules.ts`).
- `src/render/`: the Canvas 2D view of the game in retro pixel art: the world
  is drawn at 16 art pixels per tile and scaled up by a whole number (renderer,
  scrolling terrain, screen layout and pointer/touch input).
- `src/ui/`: the DOM HUD: top bar, fire buttons, squad portraits, and the
  checkpoint and death screens.
- `tools/sprites/`: the offline sprite baker, which renders the procedural 3D
  models into pixel-art spritesheets in `public/sprites/`
  (`npm run bake:sprites`; `-- --cartoon` for the earlier smooth style).
- `tests/`: Vitest tests.

## Docs

- `GAME.md`: game design decisions and open questions.
- `UPGRADES.md`: upgrade layers, roster pitch and build archetypes.
- `ART.md`: SC:R-style art direction, terrain/cliff baking spec, and visual quality bar.
- `ROADMAP.md`: milestones from the prototype to a commercial release.
- `AGENTS.md`: contributor and agent guidelines.
