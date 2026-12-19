# Agent Guidelines (`microrts`)

- Cap one-off CLI commands with `timeout` (e.g. `timeout --kill-after=5s 30s npx tsx ...`).
- No unbounded `while (true)` loops (ESLint enforces it): bound every search or
  simulation loop and fail loudly when the bound is hit.
- Keep game logic in `src/game/` free of rendering/Canvas and the DOM, so it stays testable.
- `npm run check` must pass before committing.
- Automatically `git commit` after any large amount of changes is made (once `npm run check` passes).
