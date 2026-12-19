# microrts: Space Orc Art Bible (Heavy-Metal Fantasy → Gritty SC1 Pixel Art)

Visual direction, palette contract, and unified retro pixel-painting pipeline
for **Space Orc Crusade** (Territory & Socket-Base Roguelite RTS) on HTML5
Canvas 2D (60 fps on phone portrait and desktop).

---

## 1. Visual North Star

We fuse **1970s–1990s Heavy-Metal Fantasy & Sci-Fi Paperback Cover Painting**
with **gritty *StarCraft: Brood War*–era (`32 px/tile`) retro pixel art**:

### Core Painterly Lineage (Played 100% Deadpan-Epic)
- **Frank Frazetta** *(era touchstone)*: Muscular silhouettes, kinetic weight,
  dramatic warm-vs-cool chiaroscuro, craggy rocky silhouettes, visceral energy.
- **Boris Vallejo**: Sculpted heroic anatomy, gleaming oiled-muscle highlights,
  crisp metallic specular sheen, high-contrast rim lighting against rich darks.
- **Earl Norem**: Pulp sci-fi/fantasy illustration punch — bold dynamic posing,
  vivid dramatic skies, heroic figure-ground separation, comic-magazine grit.
- **Ken Kelly**: Monumental heavy-metal album-cover atmosphere — brooding
  volcanic/craggy citadels, flaming skies, towering silhouettes, fierce battle
  tableaux.
- **Michael Whelan**: Otherworldly sci-fi vistas — alien twin moons, rich
  jewel-toned nebulae, glowing bioluminescent alien flora/ichor, atmospheric
  depth on distant horizons.
- **Gerald Brom**: Gothic dark-iron materiality — distressed wrought metal,
  spiked bone-and-rivet totems, weathered parchment/rust textures, ominous
  cathedral-industrial silhouettes and cold slate shadows.

### Tone Contrast Rule: Deadpan Epic Art × Ridiculous Space Orcs
The **painting technique, anatomy, drama, and lighting are played 100%
straight** like a legendary heavy-metal LP sleeve — while the **subjects are
gloriously absurd Space Orcs**:
- Rippling Vallejo-lit green war-muscles strapped into mismatched checkered
  scrap-plate held together with hazard tape and rusted chains.
- A *Purple-Painted Kommando* crouching heroically in dramatic Brom chiaroscuro
  with sloppy purple paint streaks smeared over his armor (because everyone
  knows purple is invisible).
- Rocket-strapped tiny gremlins, flaming exhaust-pipe cannons, riveted junkyard
  **Boyz Huts** and **Kustom Battle-Wagons**, and glowing War-God skull totems
  towering over spotless, horrified crimson-and-gold **Iron Directorate**
  tin-cans.

---

## 2. Unified Retro Pixel-Painting Pipeline (Two-Tier Contract)

Every screen in the game — Title Splash, War-God Reincarnation Altar, Hero
Portraits, Ability Icons, Biome Tilesets, Base Pad Structures, Scrap Nodes,
Mobile Units, and Bosses — shares **one cohesive retro pixel-art look**
(classic late-90s DOS/VGA / SC1-era craft, zero smooth vector/Flash fills, zero
blurry bilinear upscaling):

| Asset Tier | Target Pixel Resolution | Production Method | Display Rule |
| :--- | :--- | :--- | :--- |
| **Title / Altar / Victory Splashes** | `320×180` or `256×144` px | Painted in full Vallejo/Norem/Kelly/Whelan/Brom style, down-res baked with crisp edge preservation & `4×4` Bayer dithering. | Integer/nearest-neighbor (`image-rendering: pixelated`). |
| **War-God & Hero Portraits** | `64×64` or `80×80` px | Dramatic heavy-metal bust paintings baked to crisp retro pixel art with warm/cool rim lighting and dark ink outlines. | Nearest-neighbor inside gothic-iron HUD frames. |
| **Ability & Build Icons** | `32×32` px | High-contrast painted pixel emblems on dark slate bevels (no Unicode emojis in battle controls). | `image-rendering: pixelated` at `1×` or `2×`. |
| **3 Planetary Biome Tilesets** | `32 px/tile` retro buffer | Seamless painted textures for **Volcanic Scrapyard** (ash/basalt/lava), **Gilded Iron Foundry** (riveted steel deck/hazard grating/molten slag), and **Bioluminescent Void Crater** (obsidian basalt/Whelan emerald-violet fungal ichor/crater chasms). | Rendered to zoomed retro offscreen buffer, blitted crisp (`imageSmoothingEnabled = false`). |
| **Base Pads, Nodes & Structures** | `48×48` to `128×128` px | `60°` oblique painted 2.5D sprites with `1px` Brom-iron outlines & ambient occlusion: **War-Camp HQ**, **Outpost**, **Empty Base Socket**, **Boyz Hut**, **Mek-Shop**, **Waaagh! Banner Totem**, **Scrap-Turret**, **Scrap Node** (neutral/Orc/Directorate flags), and **Iron Directorate Bunker / Sensor Tower / Reactor Core / Citadel**. | Ground-layered underneath mobile units; flame/smoke damage states below 55% HP; scaffolding build state while constructing. |
| **Animated Unit & Boss Sheets** | `28×28` (Trooper) to `84×84` px (Void-Maw Boss) | Horizontal `4-frame` (`Idle / Walk 1 / Walk 2 / Attack`) or `2-frame` strips baked via [bake_crusade_sprites.py](tools/bake_crusade_sprites.py) with shared scale, bottom-center foot alignment, `4×4` Bayer dithering, and `1px` dark outlines. | Crisp nearest-neighbor draw with horizontal mirror for left/right heading, hit-flash brightness, and cloak translucency. |

---

## 3. Global Lighting, Projection & Palette Contract

Every sprite, tile, and structure obeys one shared lighting rig:

| Parameter | Standard |
| :--- | :--- |
| **Camera Projection** | Top-down oblique orthographic, **`60°` elevation** (looking North), zoomed retro pixel buffer (~`32 px/tile` logical retro crunch). |
| **Primary Key Light** | **Upper-left warm heroic key** (azimuth `315°`, elevation `52°`, golden-amber highlight `#fde68a` / `#fb923c`). |
| **Secondary Rim Light** | **Cool alien-moon / psychic rim** (Michael Whelan cyan-violet `#38bdf8` / `#a855f7` or Brom cold slate `#64748b`) + **molten/acid ground underglow** along chasms. |
| **Value Hierarchy** | Desaturated dark crags, soot-stained basalt, and oxidized Brom iron (`#15181e`–`#3a3f4a`) so vivid faction silhouettes pop immediately at phone scale. |
| **Fog of War Aesthetic** | Unexplored tiles: crisp stepped dark ink (`#090b10` dithered edge). Explored shroud: `55%` cool Brom-slate tint preserving terrain & last-seen structures. Live vision: full warmth & rim contrast. |
| **Space Orc Palette** | Vivid Vallejo war-green skin (`#4d8b31` → `#84cc16` specular), rusted iron & ochre scrap (`#b45309`, `#d97706`), black-and-white checkered trim, blazing War-God gold/orange (`#f59e0b`, `#ef4444`), and hilarious **Kommando Purple** (`#9333ea`). |
| **Iron Directorate Palette** | Spotless polished alabaster/steel (`#cbd5e1`), pompous Imperial Crimson (`#dc2626`), and burnished gold trim (`#eab308`) with harsh blue-white visor/sensor glints. |
| **Wild Space-Monster Palette** | Michael Whelan alien chitin — deep obsidian-indigo carapace (`#1e1b4b`), glowing acid-emerald / magenta bioluminescent sacs (`#22c55e`, `#ec4899`), and bone-ivory horns. |

---

## 4. Full Animated Unit & Structure Roster

### Animated Unit Sheets (16 Total: 14 Baked + 2 New T3 Capstones)
- **Space Orc Heroes (3 × 4-frame)**:
  - **Mega-Boss** (`46px`, horned scrap-plate juggernaut, giant notched Choppa)
  - **Purple Kommando** (`38px`, bright purple war-paint preserved, red goggles, suppressed sniper)
  - **Scrap-Mek** (`38px`, welding visor, smoking backpack crane, crackling copper Tesla-blasta)
- **Space Orc Army (7)**:
  - **Choppa Boyz** (`30px`, 4f), **Shoota Boyz** (`30px`, 4f), **Burna Boyz** (`30px`, 4f), **Scrap Buggy** (`44px`, 4f), **Grot-Turret** (`32px`, 2f)
  - **Mega-Nobz** *(New T3, `38px`, 4f)*: Bulkier iron-clad elite Orc shock-troopers with hydraulic scrap power-klaws and skull shoulder-plates.
  - **Kustom Battle-Wagon** *(New T3, `56px`, 4f)*: Massive tracked & spiked crimson-rusted Orc war-rig with a heavy Lobba siege cannon, jagged ram-prow, and roaring exhaust stacks.
- **Iron Directorate (4)**:
  - **Tin-Can Troopers** (`28px`, 4f), **Shield Wardens** (`34px`, 4f), **Siege Walkers** (`52px`, 4f), **Recon Drones** (`28px`, 2f)
- **Wild Space-Monsters (2)**:
  - **Void Brood** (`30px`, 4f), **Void-Maw Leviathan Boss** (`84px`, 4f)

### Baked Battlefield Structures
- **Space Orc Base**: War-Camp HQ, Captured Outpost, Empty Socket Pad (riveted steel octagon with checkered corners), **Boyz Hut**, **Mek-Shop**, **Waaagh! Banner Totem**, **Scrap-Turret Emplacement**.
- **Territory & Enemy**: **Scrap Node** (glowing salvage heap + capture ring), **Directorate Outpost**, **Fortress Bunker**, **Sensor Tower** (crisp single-layer red detector union wash), **Gilded Reactor Core**, **Directorate Citadel**, **Void Brood Nest**.

---

## 5. Gritty Pixel Combat VFX & Gothic-Scrap HUD Chrome

- **VFX (`src/render/vfx.ts`)**: Multi-frame pixelated jagged fireballs, bright
  muzzle sparks, flying scrap bolts, lingering scorch craters, purple smoke-squig
  clouds, crackling green War-God lightning, Battle-Wagon lobba arcs, and
  **Meteor Reincarnation Drop** flames. Zero smooth vector explosions.
- **HUD Chrome (`src/ui/`)**: Riveted **Gerald Brom dark-iron & hazard-scrap
  plates** with hammered bronze/gold borders, crisp pixel icons, top bar
  displaying **Scrap ⚙** & **Waaagh! Fury 🔥**, 1-tap **Squad Group Pills**
  (`ALL / HERO / BOYZ / DAKKA / RIGS`), on-map **Base Pad Popover**, interactive
  **Fog-of-War Minimap**, phone `COMBAT / BASE` dock toggle (side-by-side on
  desktop), and the booming **War-God Announcer Banner**.
