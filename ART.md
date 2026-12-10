# microrts: Art Direction & HD 2.5D Asset Bible

Visual specification, hybrid asset production pipeline, and checklist for
**StarCraft: Remastered / Factorio–grade pre-rendered HD 2.5D visuals** on
HTML5 Canvas 2D (native `dpr` resolution, 60 fps on desktop and mobile).

---

## 1. Visual North Star

- **Baseline to Beat**: 1998 *StarCraft: Brood War* (`32 px/tile` sprite sheets).
- **Target Look**: **Pre-rendered HD 2.5D sprites & richly textured terrain** in
  the lineage of *StarCraft: Remastered*, *Red Alert 2*, and *Factorio*:
  - Crisp `~55–60°` tilted orthographic 2.5D projection across every cliff,
    building, vehicle, and infantryman.
  - Real metallic materiality (oxidized gunmetal, brushed armor plates, rivets,
    scratches, scorched basalt, ambient occlusion) — no flat vector/Flash fills
    and no blurry upscaled low-res buffers.
  - **Gritty Industrial Realism**: Desaturated, soot-weathered industrial decks
    and dark volcanic rock so vivid tactical signals pop effortlessly:
    - Molten orange/gold magma fissures & warm rim bounce-light.
    - High-contrast **Cobalt Blue** (`#2c7be5`, Raynor) vs **Crimson Red**
      (`#cf362d`, Dominion) team armor markings.
    - Unmistakable **Cyan / Gold** (Tosh cloak, Psi Shield, sniper rail) and
      **Electric Violet** (Mind Blast, Consumption, Ghost EMP) psionics.

---

## 2. Global Lighting & Projection Contract

Every generated texture, painted structure, and 3D-baked unit MUST obey one
shared lighting and camera rig so the hybrid assets fuse seamlessly:

| Parameter | Standard |
| :--- | :--- |
| **Camera Projection** | Top-down oblique orthographic, **`60°` elevation** (looking North). |
| **Primary Key Light** | Fixed **upper-left directional sun** (azimuth `315°`, elevation `52°`), warm neutral-cream tint. |
| **Secondary Bounce Light** | Subtle **warm molten-orange underglow** (`#ff6e20`) along chasm rims, south cliff faces, and underside bevels. |
| **Contact Shadows** | Soft directional drop shadows cast to the **lower-right (SE)**; airborne units (`Raven`, `Battlecruiser`) cast offset elevated shadows. |
| **Native Render Scale** | Native `dpr`-aware Canvas 2D (`~40–48 px/tile` desktop, `~23–28 px/tile` phone, `0.65×–1.65×` tactical zoom). |

---

## 3. Hybrid Asset Pipeline

Play to the exact strength of each production method:

### A. AI-Generated Painted HD Textures, Structures & Icons (`public/art/`)
Best for painterly surface grit, weathering, and monumental static silhouettes
where multi-angle rotation isn't required:
- **Seamless Terrain Atlases** (`512×512` tileable PNGs):
  - `terrain_steel_deck.png`: Riveted, oil-stained New Folsom industrial steel plating with recessed seams and subtle surface scratches.
  - `terrain_volcanic_ash.png`: Charred dark basalt dirt, grit, and ash pockets for Raynor's SE staging plateau.
  - `terrain_lava_base.png` & `terrain_lava_fissures.png`: Dual seamless molten magma textures for live opposing-scroll volcanic chasms.
  - `terrain_cliff_wall.png`: 3D vertical industrial girder/bulkhead cliff face with warm orange magma underglow at the base.
  - `terrain_bulkhead_wall.png`: 45° chamfered armored Dominion barrier wall tileset.
- **Painted Static Structures** (`192×192` to `320×320` transparent PNGs, `60°` oblique, baked AO & team-mask ready):
  - `struct_prison_hq.png` (`Main Prison Base`, `4.2` tiles)
  - `struct_ally_hq.png` (`Raynor's Command Center`, `4.0` tiles)
  - `struct_bunker.png` (`Dominion / Raynor Bunker`, `2.2` tiles)
  - `struct_factory.png` (`Dominion Factory` w/ glowing furnace bay & smokestacks, `3.0` tiles)
  - `struct_starport.png` (`Dominion Starport` w/ illuminated landing bay, `3.0` tiles)
  - `struct_turret_base.png` (`Missile Turret` bolted octagonal foundation pedestal, `1.6` tiles)
- **Curated Environmental Props** (`public/art/props/`):
  - Prison containment cell cages / stasis bars (`Cell Block A` & `Cell Block B`), riveted bridge grate overlays, spanning molten-lava conduit pipes, and scorched crater/oil ground decals.
- **Painted Ability Icons** (`96×96` PNGs replacing Unicode emojis in the HUD):
  - `icon_mind_blast.png`, `icon_psi_shield.png`, `icon_consumption.png`, `icon_nuke.png`.

### B. Upgraded Textured HD 3D-Baked Unit Sprites (`tools/sprites/` → `public/sprites/hd/`)
Best for **100% consistent 16/32-direction rotation & crisp frame-accurate walk/attack/deploy animations**:
- Upgrade the offline 3D rasterizer (`tools/sprites/rasterizer.ts`) from untextured `16 px` boxes to **HD anti-aliased textured 3D renders (`64–128 px/frame`)** with:
  - Procedural tri-planar brushed-metal & panel-seam surface textures + weathering grime.
  - Screen-space/vertex ambient occlusion (dark crevices around joints, turret rings, and treads).
  - Crisp upper-left specular highlights + optional orange lava rim-bounce + `.mask.png` team-color channel.
  - Smooth heading interpolation at runtime so units pivot naturally between compass directions.

---

## 4. Heroic Unit Proportions & Cloak Spec

Classic SC1/SC2 heroic proportions so infantry stay readable while vehicles and
buildings tower convincingly:

| Category | Units | Visual Footprint (Tiles) | Baked Frame Size | Key Visual Signature |
| :--- | :--- | :--- | :--- | :--- |
| **Hero** | `Tosh (Spectre)` | `1.15` | `72×72` (32-dir) | Charcoal stealth suit, gold pauldrons, cyan visor & twin-rail psi-rifle. **Cloak**: Predator-style translucent glass refraction shimmer + subtle cyan rim + clean ground tactical selection ring + overhead cyan diamond. |
| **Infantry** | `Marine`, `Medic`, `SCV`, `Ghost` | `0.85–0.95` | `64×64` (32-dir) | Bulky CMC pauldrons (`Marine`), white armor + emerald cross buckler (`Medic`), yellow exo-rig + welding arc (`SCV`), hooded sniper silhouette (`Ghost`). |
| **Heavy Infantry** | `Marauder` | `1.15` | `72×72` (32-dir) | Wide exosuit with twin Punisher forearm grenade launchers. |
| **Light Vehicles / Air** | `Hellion`, `Diamondback`, `Raven`, `Turret Head` | `1.4–1.7` | `88×88` (32-dir) | 4-wheel buggy + roof flamer (`Hellion`), hovering twin-prong rail-tank (`Diamondback`), twin-wing drone + spinning radar (`Raven`), spinning missile pod head (`Turret`). |
| **Heavy Armor** | `Siege Tank` (Tank + Siege modes), `Thor` | `1.9–2.4` | `112×112` (32-dir) | Distinct **Tank Mode** vs **Siege Mode** (extended X-brace stabilizer legs + long Crucio Shock Cannon + recoil); towering bipedal `Thor` with shoulder missile racks & twin hammer arms. |
| **Capital Ship** | `Battlecruiser` | `3.0` | `144×144` (32-dir) | Minotaur-class hammerhead prow, glowing bridge core, twin blue ion exhaust plumes, elevated offset shadow. |
| **Structures** | `Bunker`, `Factory`, `Starport`, `HQs` | `2.2–4.2` | `192–320 px` painted | Layered underneath mobile ground units so repairing SCVs are never hidden behind buildings. |

---

## 5. Terrain Architecture & Curated Props (New Folsom `96 × 64`)

Keep the combat floor clean and instantly legible while elevating environmental storytelling:
- **Seamless Blended Surface**: Tile `terrain_steel_deck.png` over prison islands and `terrain_volcanic_ash.png` over Raynor's SE landing plateau with multi-frequency grime/scorch variation to hide tile repetition.
- **45° Chamfered Cliff Edges**: Bevel island corners and bridge approaches into industrial octagons matching `15-breakout-map.jpg`, bordered by yellow-black hazard trim and 3D south-facing steel drop walls catching orange magma bounce-light.
- **Curated Non-Cluttering Props**:
  - Spanning industrial lava pipes connecting islands across chasms (purely visual under/beside bridges).
  - Riveted steel grate overlays across Bridge 1, Cell Block bridges, and the Grand Fortress Bridge.
  - Glowing cyan containment cages & floor markings at **Cell Block A** and **Cell Block B**.
  - Subtle pools of warm industrial floodlight at Dominion Base 1, Base 2, and the Main Prison Plaza.

---

## 6. Gritty Combat VFX, Wreckage & Dynamic Lighting

Upgrade from smooth glowing circles to visceral **SC1 Remastered / Factorio** combat feedback:
- **Multi-Frame Jagged Explosions**: Pre-rendered or layered noise-perturbed fireball bursts (white-hot core → jagged orange tongues → dark billowing smoke plumes) + ballistic flying metallic shrapnel.
- **Fading Wreckage & Scorch Scars**: Destroyed vehicles/structures leave brief burning chassis husks and cooling ember craters; destroyed infantry leave subtle fading scorch/crumple marks.
- **Dynamic Ground Flash Lighting**: Muzzle bursts, Siege Tank impacts, Hellion flame cones, Mind Blast pulses, and Tactical Nukes cast brief additive illumination pools onto the surrounding steel deck.
- **Signature Weapons & Spells**:
  - **Siege Tank**: Heavy barrel recoil, muzzle smoke ring, crisp smoke-trailed blast + ground shockwave dust + crater.
  - **Hellion**: Roaring directional volumetric fire cone + lingering ground burn marks.
  - **SCV Repair**: Short flickering amber/cyan welding arc + localized sparks (visually unmistakable from weapon fire).
  - **Tosh Psionics**: High-contrast cyan rifle rail + electric violet Mind Blast lightning + rotating hexagonal Psi Shield energy dome + streaming violet Consumption orbs + orbital red Nuke laser culminating in a blinding flash, screen shake, and towering mushroom fireball.
- **Smooth Unit Animation**: Interpolated visual heading rotation (eliminates instant snapping), recoil kickback, hover bob, and damaged-structure fire/smoke below 55% HP.

---

## 7. Compact Terran Industrial Console HUD

Replace generic rounded dark-blue pills with a cohesive **Terran Military Console** aesthetic while preserving the 375 px phone-safe footprint:
- **Chrome**: Chamfered dark gunmetal plates (`clip-path` angled corners), brushed-steel inset borders, recessed amber/cyan LED telemetry indicators, and subtle inner shadow bevels.
- **Spell Bar (`Q / W / E / R`)**: Custom painted HD icons (`public/art/icons/`) replacing emojis, crisp radial or vertical-fill cooldown sweeps, vivid armed highlight (`TAP MAP`), and `siphon-ready` violet rim glow.
- **Zero DOM Thrashing**: All HUD updates mutate existing `Text` nodes in-place (`nodeValue`) and skip unchanged class/disabled writes so clicks never drop at 60 fps.
- **Tactical Overlays**: Non-stacking single-layer red detector union wash + crisp dashed perimeters + soft radar sweep wedges; subtle amber Siege Tank deadzone ring when Tosh is nearby; crisp SC2 segmented health & shield bars; `3:2` landscape minimap framed in chamfered gunmetal showing steel islands over lava.

---

## 8. Phased Implementation Checklist

| Phase | Scope | Key Deliverables |
| :--- | :--- | :--- |
| **Phase 1: Terrain, Structures & Props** | AI-generated seamless textures & painted 2.5D buildings (`public/art/`), 45° chamfered cliffs, props, and `new_folsom_terrain.ts` integration. | Seamless steel/basalt/lava/cliff PNGs; painted `HQ`, `Bunker`, `Factory`, `Starport`, `Turret` base; Cell Block cages & lava pipes. |
| **Phase 2: Terran Console HUD & Icons** | Chamfered gunmetal HUD restyle + 4 painted HD ability icons + radial cooldown sweeps (`index.html`, `src/ui/mission_hud.ts`). | `icon_mind_blast.png`, `icon_psi_shield.png`, `icon_consumption.png`, `icon_nuke.png`; Terran console CSS verified at `375×812` & `1280×800`. |
| **Phase 3: HD Textured 3D-Baked Unit Roster** | Upgrade `tools/sprites/` to textured, AO-shaded `64–144 px` 32-direction unit bakes for all 13 mobile/turret Breakout units (incl. Siege Tank Tank+Siege modes). | `npm run bake:sprites:hd` pipeline + dedicated 3D meshes for `Tosh`, `Marine`, `Marauder`, `Medic`, `SCV`, `Hellion`, `Diamondback`, `Siege Tank`, `Thor`, `Battlecruiser`, `Ghost`, `Raven`, `Turret Head`. |
| **Phase 4: Gritty VFX, Wreckage & Dynamic Lighting** | Multi-frame jagged explosions, shrapnel, fading wreckage/corpses, dynamic ground flash lighting, smooth heading interpolation, Predator refraction cloak (`src/render/vfx.ts`, `src/render/mission_canvas.ts`). | Full 60 fps verification on desktop & mobile + visual QA pass across all 7 Breakout beats. |
