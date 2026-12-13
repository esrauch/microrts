# microrts: Space Orc Art Bible (Heavy-Metal Fantasy → Gritty SC1 Pixel Art)

Visual direction, palette contract, and unified retro pixel-painting pipeline
for **Space Orc Hero-Warband RTS** on HTML5 Canvas 2D (60 fps on phone portrait
and desktop).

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
- Rocket-strapped tiny gremlins, flaming exhaust-pipe cannons, and glowing
  War-God skull totems towering over spotless, horrified crimson-and-gold
  **Iron Directorate** tin-cans.

---

## 2. Unified Retro Pixel-Painting Pipeline (Two-Tier Contract)

Every screen in the game — Title Splash, War-God Reincarnation Altar, Hero
Portraits, Ability Icons, Terrain, Structures, and Mobile Units — shares **one
cohesive retro pixel-art look** (classic late-90s DOS/VGA / SC1-era craft,
zero smooth vector/Flash fills, zero blurry bilinear upscaling):

| Asset Tier | Target Pixel Resolution | Production Method | Display Rule |
| :--- | :--- | :--- | :--- |
| **Title / Altar / Victory Splashes** | `320×180` or `256×144` px | Painted in full Vallejo/Norem/Kelly/Whelan/Brom style, then down-res baked with crisp edge preservation & subtle ordered (Bayer) dithering into a rich retro palette. | Integer/nearest-neighbor (`image-rendering: pixelated`). |
| **War-God & Hero Portraits** | `64×64` or `80×80` px | Dramatic heavy-metal bust paintings baked to crisp retro pixel art with warm/cool rim lighting and dark ink outlines. | Nearest-neighbor inside gothic-iron HUD frames. |
| **Ability & Unit Icons** | `32×32` px | High-contrast painted pixel emblems on dark slate bevels (no Unicode emojis in battle controls). | `image-rendering: pixelated` at `1×` or `2×`. |
| **Gameplay Terrain & Cliffs** | `32 px/tile` retro buffer | Seamless painted alien-volcanic/scrapyard textures + Brom gothic iron cliff walls + Whelan glowing chasm/alien-mire bands, baked to retro pixel resolution. | Rendered to a zoomed retro offscreen buffer and blitted crisp (`imageSmoothingEnabled = false`). |
| **Gameplay Structures** | `64×64` to `128×128` px | `60°` oblique painted 2.5D sprites (Orc War-Camp Totem, Scrap-Drop Pad, Directorate Bunkers/Turrets/Fortress, Monster Nests) baked with pixel-crisp edges & ambient occlusion. | Ground-layered underneath mobile units; flame/smoke damage states below 55% HP. |
| **Gameplay Units & Bosses** | `24×24` (Boyz) to `72×72` px (Void-Beast Boss) | Crisp SC1-era retro pixel sprites (32-dir or multi-frame animated sheets) with high-contrast green muscle, bright checkered scrap accents, crimson-gold Directorate armor, and bold contact shadows. | Smooth heading transitions + hit-flash white frames + knockback/recoil. |

---

## 3. Global Lighting, Projection & Palette Contract

Every sprite, tile, and portrait obeys one shared lighting rig:

| Parameter | Standard |
| :--- | :--- |
| **Camera Projection** | Top-down oblique orthographic, **`60°` elevation** (looking North), zoomed retro pixel buffer (~`32 px/tile` logical retro crunch). |
| **Primary Key Light** | **Upper-left warm heroic key** (azimuth `315°`, elevation `52°`, golden-amber highlight `#fde68a` / `#fb923c`). |
| **Secondary Rim Light** | **Cool alien-moon / psychic rim** (Michael Whelan cyan-violet `#38bdf8` / `#a855f7` or Brom cold slate `#64748b`) + **molten/acid ground underglow** along chasms. |
| **Value Hierarchy** | Desaturated dark crags, soot-stained basalt, and oxidized Brom iron (`#15181e`–`#3a3f4a`) so vivid faction silhouettes pop immediately at phone scale. |
| **Space Orc Palette** | Vivid Vallejo war-green skin (`#4d8b31` → `#84cc16` specular), rusted iron & ochre scrap (`#b45309`, `#d97706`), black-and-white checkered trim, blazing War-God gold/orange (`#f59e0b`, `#ef4444`), and hilarious **Kommando Purple** (`#9333ea`). |
| **Iron Directorate Palette** | Spotless polished alabaster/steel (`#cbd5e1`), pompous Imperial Crimson (`#dc2626`), and burnished gold trim (`#eab308`) with harsh blue-white visor/sensor glints. |
| **Wild Space-Monster Palette** | Michael Whelan alien chitin — deep obsidian-indigo carapace (`#1e1b4b`), glowing acid-emerald / magenta bioluminescent sacs (`#22c55e`, `#ec4899`), and bone-ivory horns. |

---

## 4. Heroic Unit Proportions & Readability at Phone Scale

Classic SC1-era heroic exaggeration (oversized weapons, pauldrons, banners, and
horns) ensures instant silhouette recognition on a `375×812` portrait screen:

- **Heroes** (`1.2–1.35` tiles, golden War-God ground ring + distinct silhouette):
  - **Mega-Boss**: Towering horned scrap-plate juggernaut, giant notched Choppa, roaring exhaust stacks, tattered war-banner on back.
  - **Purple Kommando**: Hunched muscular infiltrator smeared in bright purple war-paint, oversized suppressed dakka-rifle, glowing red goggles, shimmering translucent purple-glass cloak when outside detectors.
  - **Scrap-Mek**: Wild welding-mask engineer carrying a crackling copper Tesla-blasta and backpack grot-crane.
- **Space Orc Warband** (`0.85–1.5` tiles):
  - **Choppa Boyz**: Hulking green melee brawlers with cleavers & iron jawplates.
  - **Shoota Boyz**: Wide-stanced gunners lugging smoking drum-fed scrap cannons.
  - **Burna Boyz**: Soot-stained pyro-orcs with oversized pressurized flame tanks.
  - **Scrap Buggy**: Spiked red-painted jalopy with roof dakka-turret and billowing flame exhaust.
- **Iron Directorate** (`0.85–2.2` tiles):
  - **Tin-Can Troopers**, **Shield Wardens**, **Sensor Turrets** (crisp single-layer red detector union wash), **Patrolling Recon Drones**, **Siege Walkers / Tanks** (distinct deployed artillery silhouette), and **Fortress Bunkers**.
- **Wild Space-Monster Bosses** (`2.6–3.4` tiles):
  - **Void-Maw Leviathan / Crater-Wyrm**: Massive Frazetta/Whelan alien apex predator with unmistakable bright ground telegraph zones (acid cones, burrow tremor rings, tail-sweep arcs).

---

## 5. Gritty Pixel Combat VFX & Gothic-Scrap HUD Chrome

- **VFX (`src/render/vfx.ts`)**: Multi-frame pixelated jagged fireballs, bright
  muzzle sparks, flying scrap bolts, lingering scorch craters, purple smoke-squig
  clouds, crackling green War-God lightning, and dramatic **Meteor Reincarnation
  Drop** flames. Zero smooth translucent vector circles on explosions.
- **HUD Chrome (`src/ui/`)**: Riveted **Gerald Brom dark-iron & hazard-scrap
  plates** with hammered bronze/gold borders, crisp pixel ability icons,
  Warband Banner toggle (`FOLLOW / CHARGE / HOLD / RALLY`), compact Scrap
  Reinforcement buttons, and a booming **War-God Announcer Banner** at top-center
  for live commentary & glory calls.
