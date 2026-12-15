# BREACH BOYZ — Art Direction

## 1. Visual Pillar: Deadpan Heavy-Metal Fantasy → Gritty Late-90s Pixel Siege
The core comedic contrast of **BREACH BOYZ** is deadpan 1970s–90s sword-and-sorcery / sci-fi album cover illustration (**Frank Frazetta, Boris Vallejo, Earl Norem, Ken Kelly, Michael Whelan, Gerald Brom**) translated down into crisp, high-contrast late-90s **StarCraft 1 / Metal Slug** retro pixel art — colliding with utterly absurd Space Orc surf-metal siege antics.

## 2. Asset Pipeline (`tools/bake_breach_art.py`)
All game artwork is painted first with full painterly lighting and volume, then deterministically baked to pixel art via `tools/bake_breach_art.py`:
- **Chroma-Key & Cleanup**: Pure `#ff00ff` magenta flood-fill removal + edge despill.
- **Valley Frame Segmentation**: Horizontal 4-frame strips segmented cleanly at minimum alpha valleys and scaled with a shared body factor + bottom-center baseline alignment so animations never jitter.
- **4×4 Ordered Bayer Dithering**: Crisp retro color quantization (`12–14` levels per channel) + `1px` Brom-iron outline (`#0e0f16`) on every gameplay character and prop.
- **Zero Vector Attacks**: Every slash, pulse shot, rocket, flame stream, explosion, and shockwave ring uses baked pixel sprite sheets (`vfx_projectiles.png`, `vfx_rings.png`, `public/art/retro/vfx/*`).

## 3. Asset Inventory (`public/art/breach/`)
- **Side-View Character Sheets** (`sprites/`): `side_orc_boy` (`4f×24`), `side_orc_rokkit` (`4f×28`), `side_orc_squig` (`4f×26`), `side_orc_burna` (`4f×28`), `side_dir_trooper` (`4f×26`), `side_dir_warden` (`4f×30`), `side_dir_walker` (`4f×44`), `side_void_maw` (`4f×72`).
- **Props & Contraptions** (`props/`): `drop_pod`, `reactor_core`, `klona_vat`, `tellyporta`, `laser_turret`, `loot_crate`, `junk_heap`.
- **Toybox Icons** (`icons/`): 6 painted `32×32` icons (`icon_rokkit`, `icon_bazooka`, `icon_squig`, `icon_burna`, `icon_junkpour`, `icon_purple`).
- **Parallax Backdrops** (`bg/`): 4 Bayer-dithered `256×144` heavy-metal horizons (`bg_scrapyard`, `bg_foundry`, `bg_citadel`, `bg_void_maw`).
- **Destructible Terrain Textures** (reused): `biome_volcanic_ground.png`, `biome_foundry_deck.png`, `biome_void_crater.png`, `terrain_lava.png`, rendered onto an offscreen pixel bitmap canvas with dirty-rect updates for locked 60fps.
