# microrts

A small real-time strategy game for the browser: top-down 2.5D, built with
three.js, TypeScript and Vite.

```sh
npm install
npm run dev     # http://localhost:5177
npm run check   # lint, format, typecheck, tests
```

Pushing to `main` deploys to GitHub Pages (`.github/workflows/deploy.yml`).

## Layout

- `src/game/`: the game's rules and state, plain data with no three.js, so it
  can be tested and run headless.
- `src/render/`: the three.js view of the game (scene, and a fixed camera that
  frames the whole one-screen level).

Design decisions are in `GAME.md`.
- `tests/`: Vitest tests.
