# microrts: Art Direction & Asset Creation Spec

Visual target and offline baking pipeline for **StarCraft: Remastered–grade 2D
assets** on a lightweight Canvas 2D mobile & desktop web engine (updated
2026-12-09 for the sneaky-hero single-player RTS campaign in `GAME.md`).

## Visual Bar: StarCraft: Remastered Readability

The goal is not low-res 8-bit blocks or blurry procedural noise — it is the
crisp, hand-crafted, high-contrast **HD-2D pre-rendered look of StarCraft:
Remastered**:
- **Hard tactical grid underneath, organic painted world on top.** Pathfinding,
  cliffs, and laser gates stay on the integer tile grid, while normal-mapped
  terrain, blended transitions, and ground decals hide grid lines completely.
- **Consistent global lighting.** One fixed **upper-left sun** (`~60°`
  elevation) across every cliff, facility wall, unit, turret, and structure.
  Highlights are warm sun-baked ochre/cream; shadows shift cooler and darker.
- **Materiality over flat fills.** Dirt looks packed and eroded; cliffs look
  like heavy stratified sedimentary rock with fractures and talus rubble at the
  base; metal bunkers, prison walls, and armor plates look oxidized, riveted,
  and scratched.
- **Instant tactical readability on a phone screen.** Terrain stays muted and
  low-to-mid saturation so bright team-colored armies, the hero's **cyan stealth
  shimmer**, **red enemy detector rings**, **cyan EMP-disabled rings**, laser
  tripwires, and Nuke targeting dots read instantaneously at a glance.

---

## Resolution & Scaling

- **Current Prototype (`16px/tile`)**: World rendered into an offscreen
  pixel-art buffer scaled up by whole-number integer factors onto the device
  canvas, with a hero-following camera over handcrafted maps (`36 × 96` tiles
  for lane-push missions, `60 × 60` for facility infiltrations).
- **M4 HD-2D Upgrade (`32px/tile`)**: Upgrade ground atlases, cliffs, and unit
  bakes to `32px/tile` so sprites map `1:1` to high-DPI phone pixels with 4× the
  surface detail.

---

## Terrain, Cliffs & Facility Pipeline (`src/render/terrain.ts`, future `tools/terrain/`)

Handcrafted campaign maps paint once into a cached offscreen terrain canvas
(zero per-frame terrain repaint cost; scrolled via hardware-accelerated
`drawImage` blit at the camera offset):

### 1. Outdoor Biomes (Badlands / Prison Canyon / Harbor)
- Normal-mapped heightfield ground with packed dirt, sparse scrub grass, cracked
  bedrock, vehicle tread ruts, and industrial road decks.
- **Stratified 3D-shaded cliff mesas** with sunlit plateau rims, layered
  sedimentary south faces, base talus rubble, and soft ambient-occlusion shadows
  — matching SC1 Marine-to-cliff proportions (`~1.75×` infantry height).
- **High-ground ambush ledges**: Visually distinct elevated plateaus that the
  hero can **Blink** onto to snipe turrets or tanks below.

### 2. Indoor / Installation Tilesets (M2–M4)
- Riveted steel floor grating, yellow-black hazard trim, security bulkhead
  walls, glowing **Laser Tripwire emitters**, **Prison Cell cages**, and
  high-contrast **Field Armory Boxes**.

### 3. Water & Hazard Shorelines
- Multi-step eroded banks: dry dirt lip → wet mud/rock rim → shallow turquoise
  shelf → deep slate water, with subtle animated ripples.

---

## Hero, Units & Tactical Overlay Visuals (`tools/sprites/`)

All unit and structure sprites bake offline via `npm run bake:sprites`:
- **Consistent 60° oblique camera & upper-left sun** matching the cliff baker.
- **Spec-Ops Hero**: Crisp dark-armored silhouette; when cloaked, drawn with
  translucent cyan stealth tint + subtle shimmer ring; when detected, high-contrast
  solid rendering + pulsing red `"!"` eye alert overhead.
- **Detectors & Stealth Readability**:
  - **Sensor Towers** & **Patrolling Recon Drones**: Crisp dashed/solid red
    detection rings on the ground; turn dashed **cyan** with static sparks while
    disabled by **EMP**.
  - **Hacked / Dominated Unit**: Surrounded by a pulsing cyan neural-link ring
    and crisp tether arc so you never confuse it with an enemy.
  - **Allied Waves vs. Enemy Garrison**: High-contrast blue (`player`) vs. crimson
    (`enemy`) team color masks; captured Outposts visibly flip from enemy red to
    allied blue with a rallying banner.
- **Telegraphs & Calldowns**:
  - **Snipe / Rail Pierce**: Crisp high-velocity laser/tracer line.
  - **EMP Blast**: Expanding cyan electric shockwave ring.
  - **Tactical Nuke**: Pulsing red laser target dot + shrinking countdown blast
    ring (`2.4s`) followed by a bright thermal flash and scorched crater ring.

---

## Verification & Quality Bar

Before an asset pass is considered complete:
1. **Contact sheet & tile-seam check**: inspect baked unit sheets and cached map
   renders at `1:1` and `2:1` zoom for clean silhouettes and zero seams.
2. **Phone-screen readability test** (`375×812` CSS): confirm the hero, detector
   radii, laser gates, hacked unit, allied wave, and enemy tanks pop effortlessly
   over the terrain at a glance.
3. **60 fps camera pan check**: confirm blitting the cached map canvas + entities
   + detector rings runs smoothly at locked 60 fps on mobile and desktop.
