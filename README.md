# BREACH BOYZ

> *"Good Vibrations, Bad Structural Integrity."*

A side-view 2D destructible-terrain explosive arcade siege (*Lemmings 2* × *Worms* × *Space Orcs* × tongue-in-cheek *Beach Boys* surf puns) built with TypeScript, HTML5 Canvas 2D, and procedural retro Web Audio — tuned for one-thumb mobile portrait and desktop play.

## Quick Start

```bash
npm install
npm run dev       # Vite dev server on :5177
npm run check     # ESLint + Prettier + TypeScript + Vitest
npm run build     # Production static bundle in dist/
```

## Architecture
- `src/game/` — 100% headless destructible terrain bitmap, physics, 6 Explosive Toys, 4 Contraptions, 16 handcrafted stages, and star/tier progression (zero Canvas/DOM/Audio imports).
- `src/render/` — Dirty-rect cached pixel terrain renderer, heavy-metal parallax sky backdrops, `0.25×` Auto Bullet-Time trajectory arc overlay, and 100% sprite-based retro VFX.
- `src/ui/` — `375px`-safe HUD, 6-toy hotbar, one-thumb touch/mouse gesture controller, and zero-dependency Web Audio soundboard with 8-bit surf-rock victory riff.
- `tools/bake_breach_art.py` — Deterministic magenta chroma-key, valley frame segmentation, and 4×4 Bayer dither pixel art baker.

See [GAME.md](GAME.md) and [ART.md](ART.md) for full design and visual guidelines.
