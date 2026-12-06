# microrts: Art Direction & Asset Creation Spec

Visual target and offline baking pipeline for **StarCraft: Remastered–grade 2D assets** on a lightweight Canvas 2D mobile web engine.

## Visual Bar: StarCraft: Remastered Readability

The goal is not low-res 8-bit blocks or blurry procedural noise — it is the crisp, hand-crafted, high-contrast **HD-2D pre-rendered look of StarCraft: Remastered**:
- **Hard tactical grid underneath, organic painted world on top.** Pathfinding and blocking stay on the `32 × 50` tile grid, while pre-baked autotiles, blended transitions, and ground decals hide the grid lines completely.
- **Consistent global lighting.** One fixed **upper-left sun** (`~60°` elevation) across every cliff, ground doodad, unit, and the colossal HQ Walker. Highlights are warm sun-baked ochre/cream; shadows and ravines shift slightly cooler and darker.
- **Materiality over flat fills.** Dirt looks packed and eroded with tiny pebbles and tread ruts; cliffs look like heavy stratified sedimentary rock with fractures and talus rubble at the base; metal looks oxidized, riveted, and scratched.
- **Figure–ground separation.** Terrain stays muted and low-to-mid saturation (olive-khaki, dusty ochre, slate rock, deep slate-blue water) so bright team-colored units, cyan shields, muzzle flashes, and red telegraphs read instantaneously on a phone screen.

---

## Resolution & Scaling

To match SC:R crispness on modern high-DPI phones (`1080p`–`1440p` portrait):
- **Upgrade art resolution from `16px/tile` to `32px/tile`** (or `48px/tile` for high-DPI devices): at `32px/tile`, a `32 × 50` battlefield is `1024 × 1600` art pixels — mapping **1:1 to phone device pixels** with zero upscaling blur and 4× the surface detail of `16px/tile`.
- **Units & HQ Walker** bake at matching `ENTITY_PX = TILE_PX * WORLD_SCALE.entity` so sprites and terrain share the exact same crisp texel density.

---

## Terrain & Cliff Asset Pipeline (`tools/terrain/`)

Replace runtime per-pixel 2D noise (`src/render/terrain.ts`) with an **offline terrain & cliff baker** (`npm run bake:terrain` → `public/terrain/<biome>/`) that renders sculpted 3D/heightfield geometry with directional lighting, ambient occlusion, and material grain into fast runtime PNG atlases:

### 1. Ground Material Tiles (Seamless Multi-Variant Atlases)
For each altitude-band biome (e.g. **Badlands**, **Ash Basin**, **Overgrown Ruins**):
- **4–8 seamless variants per base surface** (packed dirt, sparse scrub grass, cracked bedrock, industrial concrete/asphalt) to eliminate tiling repetition.
- **Multi-scale detail baked into each tile**: macro soil moisture patches, medium erosion rills & vehicle ruts, fine pebble/grit noise, and subtle micro-cracks.
- **Alpha-masked transition tiles (16-bitmask)** between ground types (grass ↔ dirt, dirt ↔ road/concrete) with eroded, organic edges rather than uniform noise dithering.

### 2. Sculpted Autotiled Cliffs (SC:R Badlands Standard)
Cliffs must read as heavy, sheer 3D rock walls — never flat colored rectangles:
- **Full autotile set** (outer corners, inner corners, N/S/E/W edges, narrow ridges, plateau caps) baked from **3D faceted/displaced sedimentary rock meshes** using the same 60° camera and upper-left sun as unit sprites.
- **Three distinct visual bands on every cliff**:
  1. **Sunlit plateau rim**: warm dusty ochre/slate top with a crisp upper-left bevel highlight, surface fissures, and sparse dust drifts.
  2. **Stratified vertical cliff face** (south-facing walls): layered horizontal sedimentary strata, diagonal fracture crevices, protruding rock ledges, and darker recessed cavities.
  3. **Base talus & contact AO**: scattered fallen scree/rubble right at the foot of the cliff plus a deep, soft-edged **ambient occlusion shadow** cast onto the lower ground to anchor the wall's weight.
- **Elevation value shift**: upper cliff plateaus are noticeably warmer and brighter than lower ravines and road floors.

### 3. Water & Hazard Shorelines
- **Multi-step eroded banks**: dry dirt lip → darkened wet mud/rock rim → shallow turquoise shelf → mid/deep slate water.
- **Animated shore foam & caustics**: 4–8 baked foam/ripple frames cycled cleanly along shorelines and across water tiles (world-anchored so scrolling never snaps).

### 4. Ground Doodad & Decal Atlas
Pre-baked transparent decals stamped deterministically in world coordinates (`(tx, wty)`) across walkable ground to break up repetition and sell scale:
- **Natural**: multi-tone scrub bushes with soft contact AO, dry grass clumps, small boulder clusters, cracked earth fissures, scorched blast craters.
- **Industrial / War-torn**: weathered riveted steel deck plates, shattered concrete slabs, rusted pipes, half-buried wreckage ribs, spent artillery casings along the crawler's road.

---

## Unit, HQ Walker & Effects Asset Pipeline (`tools/sprites/`)

All unit and structure sprites continue to bake offline via `npm run bake:sprites`:
- **Consistent 60° oblique camera & upper-left sun** matching the cliff baker.
- **Crisp HD-2D shading**: higher-resolution bakes (`32px/tile` baseline) with subtle bevel shading, baked contact AO under legs/treads/hulls, specular metallic highlights on gun barrels and visors, and clean dark silhouette rims.
- **Team colors via reserved palette ramps** (or crisp mask-blended metallic team plates) so team color never washes out armor shading.
- **Animation targets**:
  - **HQ Walker**: 8-frame articulated hexapod gait with hydraulic piston motion, glowing reactor vents, and animated inline Weapon turrets & General deck bays (opening drop hatches, uplink dish pulses).
  - **Units**: 8-frame walk, 4-frame attack with directional muzzle flash, 6–8-frame death/wreckage.
  - **VFX**: baked multi-frame muzzle blasts, artillery shell impacts, scorched craters, missile trails, psionic shield shimmer, and salvage/capture sparks.

---

## Verification & Quality Bar

Before an asset pass is considered complete:
1. **Contact sheet & tile-seam check**: inspect baked terrain tilesets, cliff autotile assemblies, and unit contact sheets at `1:1` and `2:1` zoom to verify zero tile seams, consistent upper-left lighting, and clean silhouettes.
2. **Phone-screen readability test** (`375×812` CSS / `1080×2400` device px): confirm units, enemy threats, barricades/nests, and the HQ Walker's inline pads pop effortlessly over the terrain at a glance.
3. **Scrolling smoothness**: confirm all world-anchored tiles, cliff shadows, doodads, and water animations scroll continuously at locked 60 fps with zero texture popping or frame hitches.
