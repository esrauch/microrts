# microrts

A small real-time strategy game for the browser: top-down 2D, built with
TypeScript, HTML5 Canvas and Vite.

```sh
npm install
npm run dev     # http://localhost:5177
npm run check   # lint, format, typecheck, tests
```

Pushing to `main` deploys to GitHub Pages (`.github/workflows/deploy.yml`).

## Layout

- `src/game/`: the game's rules and state, plain data with no Canvas or DOM, so
  it can be tested and run headless.
- `src/render/`: the Canvas 2D view of the game in retro pixel art: the world
  is drawn at 16 art pixels per tile and scaled up by a whole number (renderer,
  terrain, fixed one-screen layout and pointer/touch input).
- `tools/sprites/`: the offline sprite baker, which renders the procedural 3D
  models into pixel-art spritesheets in `public/sprites/`
  (`npm run bake:sprites`; `-- --cartoon` for the earlier smooth style).
- `tests/`: Vitest tests.

## Docs

- `GAME.md`: game design decisions and open questions.
- `UPGRADES.md`: upgrade layers, roster pitch and build archetypes.
- `ROADMAP.md`: milestones from the prototype to a commercial release.
- `AGENTS.md`: contributor and agent guidelines.
