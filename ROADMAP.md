# BREACH BOYZ — Roadmap

## Completed (v2.0 Engine & Portrait-Tower Core)
- [x] Side-view retro pixel art pipeline (`tools/bake_breach_art.py`) including `side_orc_nob`, `side_orc_drill`, and 6-verb `32×32` hotbar icons.
- [x] Pure deterministic continuous-physics engine (`src/game/sim.ts`, `src/game/terrain_grid.ts`) with Breach Quota, void-shielded Reactor Cores, 1-tap 6-verb kit (`ROKKIT`, `NOB`, `JUNK`, `BURNA`, fixed-depth `DRILL`, `SQUIG`), binary light-combat enemies, `HOLD / NORM / RUSH` drop-pod control, and instant mobile touch dispatch.
- [x] *Lemmings* corpus audit ([LEMMINGS_PUZZLE_DESIGN_AUDIT.md](LEMMINGS_PUZZLE_DESIGN_AUDIT.md), including *Lemmings: The Puzzle Adventure* & *Lemmings Touch*) and enforceable 8-point level rubric ([LEVEL_DESIGN_CRITERIA.md](LEVEL_DESIGN_CRITERIA.md)).

## Completed (v2.1 — Level & Interior-Routing Redesign)
- [x] Replace per-orc taps with **War-Glyph tile orders** (design doc §3): placement on `42px` blocks, first-Boy trigger, skip and cancellation rules, direction arrows, `UNDO`.
- [x] Make `JUNK` an orc-poured indoor ramp/bridge (retiring the sky-drop) and `SQUIG` a fixed `1.5s` fuse (no second tap).
- [x] Move every tower to the `336×504` / `8×12` / `42px` grid, drawn at 1 CSS pixel per logical pixel, and set `FALL_SPLAT_HEIGHT` to `147` (`<= 3` blocks safe, `>= 4` splat) with visible block seams.
- [x] Rebuild all 20 stages in `src/game/stages.ts` to satisfy all 8 criteria in [LEVEL_DESIGN_CRITERIA.md](LEVEL_DESIGN_CRITERIA.md) (dense multi-room architecture, monotonic scarcity & `60% → 100%` survival quotas, `>= 6/20` coverage per verb, load-bearing contraptions & true Mayhem inversions).
- [x] Add a dev **`REC` glyph-tape recorder** that exports winning playthroughs as test fixtures, and commit the stage-metrics script.
- [x] Enforce all 7 Vitest CI gates (determinism, `20/20` idle-loss, `0/5` random-spam from `S6`, glyph-tape `±3f` tolerance, tier scarcity/depth bounds, remix cross-failure, and short-bypass checks).

## Next Milestone (Pre-Release & Polish)
- [ ] Decide original names and art wording before any public release (Beach Boys parodies, 40k vocabulary, named artists; design doc §10).

## Future Ideas (v2.2+)
- [ ] Endless "Wipeout Reef" procedural daily breach challenge.
- [ ] Custom stage editor & shareable URL codes.
- [ ] Additional contraptions (magnet cranes, rolling scrap boulders, gravity flip-plates).
