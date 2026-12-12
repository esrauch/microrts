# microrts: Art Bible & Retro Pixel-Art Direction

Visual north star, two-tier rendering contract, palette & lighting rules, and
production pipeline for **Space Orc Rhythm Commander** (portrait HTML5 Canvas 2D,
`60 fps` on phone and desktop).

---

## 1. Visual North Star: Heavy-Metal Fantasy Oil Painting × 16-Bit Konami Arcade Pixel Art

The visual soul of the game fuses two lineages:
1. **Classic 1970s–1990s painted sci-fi / sword-and-sorcery cover art** — **Frank Frazetta, Julie Bell, Ken Kelly, and Joe Jusko** — giving every Space Orc, Rival Boss, fortress, and splash illustration heroic heavy-metal musculature, dramatic chiaroscuro, gleaming metallic rim light, and monumental album-cover gravitas.
2. ***Teenage Mutant Ninja Turtles: The Cowabunga Collection*** (classic 16-bit Konami arcade pixel art + bold comic-arcade collection key art) — steering the pixel-art translation toward **punchy, saturated arcade readability, bold ink outlines, chunky expressive action poses, comic-book hit-sparks/callouts, and vibrant figure-ground contrast** (never muddy brown-on-brown).

| Reference | What We Pull Into Every Asset |
| :--- | :--- |
| **Frank Frazetta** | Visceral chiaroscuro, heroic heavy musculature, violent kinetic silhouettes, smoky ochre/crimson/umber war atmospheres, warm firelight carving flesh and hammered iron out of deep shadow. |
| **Julie Bell** | Gleaming chrome-and-steel specular reflections, hyper-sculpted anatomical power, rich jewel-toned rim lighting (molten gold, cold steel blue, toxic emerald) against dark weathered armor. |
| **Ken Kelly** | Monumental heavy-metal album-cover scale — towering horned champions, ruined smoking fortresses, jagged skull battlements, apocalyptic fire-lit skies, raw barbarian-meets-sci-fi warlord gravitas. |
| **Joe Jusko** | Classic pulp paperback illustration — dramatic high-contrast edge lighting, tactile oil-paint materiality (rust, cracked leather, tarnished brass, pitted gunmetal), fierce expressive faces, unmistakable figure-ground separation. |
| ***TMNT: The Cowabunga Collection*** | 16-bit Konami arcade pixel craft & vibrant comic-arcade presentation — bold saturated hero colors popping against grittier stages, chunky expressive silhouettes with crisp dark outlines, snappy 2–4 frame action exaggerations, comic-arcade hit bursts, and bold illustrated cabinet menus/overlays. |

### What This Is **NOT**
- **No** clean flat vector / Flash mobile-game shapes or rounded glossy SaaS UI pills.
- **No** sterile grey-on-grey top-down tactical blobs or untextured geometric primitives.
- **No** cute chibi proportions — Space Orcs are brutal, hulking, muscular heavy-metal
  beasts; Rival Champions loom like dark metal album covers.
- **No** mixels or blurry bilinear scaling — every pixel grid snaps cleanly with
  `imageSmoothingEnabled = false`.

---

## 2. Two-Tier Pixel-Art Execution Contract

Both tiers share the **exact same Frazetta / Bell / Kelly / Jusko painterly lineage,
dramatic lighting, and color harmonies**, differentiated cleanly by resolution and role:

### Tier 1: Larger Overlays, Full-Screen Key Art & Portraits *(Painted Masters → High-Bit Arcade Pixel Art)*
Used for **Title / Splash art, Commander Draft character plates, Boss Arrival cards,
War-God Boon frames, War-Camp backdrops, and Victory / Defeat illustrations**:
- **Look**: Full painterly Frazetta / Bell / Kelly / Jusko compositions pushed **toward
  high-bit retro arcade pixel art**, framed with the punchy comic-arcade energy of
  *Teenage Mutant Ninja Turtles: The Cowabunga Collection* (bold painted key art,
  dramatic rim lighting, vivid color separation, and late-80s/90s arcade title-screen
  pixel craft).
- **Treatment**:
  - Rich dramatic chiaroscuro, sweeping smoky clouds, glowing molten rims, gleaming
    metallic highlights, and monumental low-angle heroic framing.
  - Quantized to a deliberate curated retro palette (`48–96` colors) with crisp pixel
    clusters, tasteful dithering, and nearest-neighbor upscaling (`image-rendering: pixelated`)
    so full-screen overlays feel **100% native to the same arcade cabinet** as gameplay —
    never like raw photoreal JPEGs pasted over pixel sprites.
  - Framed inside hard-edged, riveted iron arcade borders (zero rounded corners,
    zero CSS drop-shadow blur).

### Tier 2: Gameplay Sprites, Biomes, Horizons & Props *(Same Masters → Down-Res 16-Bit Arcade Pixel Art)*
Used for **live in-lane combat** inside the fixed `224 px`-wide vertical arcade
framebuffer (`src/rhythm/render.ts`):
- **Look**: Frazetta / Bell / Kelly / Jusko heroic silhouettes, sculpted musculature,
  and metallic rim pops **down-ressed into chunky, vibrant 16-bit arcade pixel art
  in the direction of *TMNT: The Cowabunga Collection***:
  - **Camera angle**: Heroic **`~35–40°` three-quarter perspective** (Warband seen
    from rear 3/4 charging upward; Enemies, Bunkers, Cells, and Bosses seen from
    front 3/4 looming downward).
  - **Outlines & Alpha**: Hard binary alpha (zero semi-transparent halo pixels) +
    uniform `1 px` dark ink outline (`#0e0f14`) around every unit and prop so
    silhouettes read in `<0.15 s` on a phone.
  - **Color & Contrast**: Bold, punchy Konami-arcade saturation on characters (vivid
    greenskin muscle, crimson war-banners, glowing molten weapons, bright plasma)
    over richer, darker painted environments — keeping Frazetta/Bell/Jusko light-and-shadow
    sculpting while guaranteeing instant arcade readability.
  - **Palettes**: Adaptive indexed retro palettes (`40–52` colors per sprite/biome
    sheet) preserving deep warm shadows, rich rust/ochre/olive/crimson tones, and vivid
    highlight pops.
  - **Native 1:1 Pixel Discipline**: Fixed `224 px` retro canvas width so every biome
    (`224×224`), bastion horizon (`224×56`), prop (`46×46`), unit (`46–68 px`), and
    Boss (`108×108`) blits at exact `1:1` native pixels.

---

## 3. Lighting, Palette & Readability Rules

Classic heavy-metal fantasy lighting doubles as **gameplay readability**:

| Layer | Color & Lighting Role |
| :--- | :--- |
| **Environments (Biomes & Horizons)** | Moody, smoky Frazetta/Kelly oil-paint ground tones — scorched earth, rusted iron grates, blood-ochre trench mud, molten forge embers, blighted bronze altars — kept slightly darker (`~20–35%` value) so bright characters and telegraphs explode off the floor. |
| **Primary Key Light** | Dramatic **upper-left warm firelight / overcast rim** carving heavy shadows across muscle, horned helmets, and armored plates. |
| **Specular & Rim Pop (Bell / Jusko)** | Sharp high-contrast rim highlights on weapons, pauldrons, chrome barrels, and tusks — molten orange/gold on the Orc Warband; sickly emerald/brass on Plague rivals; cold steel/cyan on armored bastions. |
| **Tactical Rhythm Signals** | Pure high-saturation arcade pixel accents strictly reserved for gameplay cues: **Gold / Amber** (`#facc15` / `#f97316`) for `STRIKE` & Heat/Overdrive, **Electric Cyan** (`#38bdf8` / `#7dd3fc`) for `GUARD` Parry & Hold-Counter, **Crimson** (`#ef4444`) for lethal lanes & damage, **Bright Green** (`#4ade80`) for Stealth Lock & Cell rescues. |

---

## 4. Gameplay Asset Specification (`public/art/rhythm/`)

All live Rhythm Commander gameplay sheets are baked via
[tools/bake_rhythm_art.py](file:///home/esr/Code/microrts/tools/bake_rhythm_art.py)
from high-res painted source sheets into `public/art/rhythm/` and fast-loaded by
`loadRhythmArtBank()` in [src/render/art_bank.ts](file:///home/esr/Code/microrts/src/render/art_bank.ts).

### A. Space Orc Warband (Rear 3/4, Marching Upward)
| Asset | Sheet Size | Frames | Poses / Visual Notes |
| :--- | :--- | :--- | :--- |
| `orc_boss.png` | `232×58` | 4 @ `58 px` | March L, March R, Blaster muzzle flare, Overhead War-Chant. Hulking Frazetta-proportioned iron-armored Warboss with horned helm, crimson skull banner, glowing molten cleaver, and heavy bolted blaster. |
| `orc_drummer.png` | `216×54` | 4 @ `54 px` | Clubs raised, Left drum spark, Right drum spark, Double-handed shockwave smash. Muscular bare-chested war-drummer with twin tribal hide drums. |
| `orc_raider.png` | `138×46` | 3 @ `46 px` | March, Pistol blast, Overhead chant. Savage red-bandana flanker with jagged cleaver & scrap pistol. |
| `orc_gunner.png` | `104×52` | 2 @ `52 px` | Braced march, Roaring rotary cannon + ejecting brass casings. |

### B. Enemies, Objectives & Towering Bosses (Front 3/4, Looming Downward)
| Asset | Sheet Size | Frames | Poses / Visual Notes |
| :--- | :--- | :--- | :--- |
| `rival_boss.png` | `324×108` | 3 @ `108 px` | Idle, Twin plasma blast, Staggered cracked golden chest weakspot. Monumental Ken Kelly heavy-metal armored colossus — horned skull helm, spiked bronze pauldrons, twin forearm cannons. |
| `rival_bunker.png` | `136×68` | 2 @ `68 px` | Dark armored slit idle, Twin cannon roaring amber blast. |
| `rival_trooper.png` | `92×46` | 2 @ `46 px` | Aiming downward, Firing green plasma burst. |
| `orc_cell.png` | `124×62` | 2 @ `62 px` | Locked heavy iron cage with captive Orc, Smashed-open bursting cage. |
| `rival_searchlight.png` | `108×54` | 2 @ `54 px` | Lamp swept left, Lamp swept right. |

### C. Vertical Scrolling Biomes, Bastion Horizons & Props (`224 px` Native Width)
| Asset | Size | Role |
| :--- | :--- | :--- |
| `biome_s1_trench.png` | `224×224` | Stage 1 (*Breach*): Scorched mud-and-iron dual trench track, craters, grates, rust rivets. |
| `biome_s2_foundry.png` | `224×224` | Stage 2 (*Escalation*): Iron Citadel Foundry deck with molten orange slag channels & heavy plating. |
| `biome_s3_altar.png` | `224×224` | Stage 3 (*Rival God Champion*): Blighted stone & brass war-altar causeway with glowing runes. |
| `horizon_s1.png` – `horizon_s3.png` | `224×56` | Matching fortified top parapet walls (torches, gun-slits, jagged spikes, smoky skies) anchoring the upper horizon below the HUD. |
| `props.png` | `184×46` | 4 scrolling road-shoulder props (`46 px` each): barbed-wire barricade, burnt tank wreck, crimson Orc skull war-banner, smoldering crater. |

### D. Tier 1 Large Overlays & Concept Plates *(Planned / Ongoing)*
| Surface | Target Resolution (Pre-Upscale) | Direction |
| :--- | :--- | :--- |
| **Title / Mode Splash Banner** | `~224×140`–`320×200` | Full Frazetta/Kelly painted key art (Warboss & Drummers charging beneath a looming horned Rival Champion under fire-lit storm clouds), palette-quantized & dithered toward high-bit pixel art. |
| **Commander Draft Portraits** | `~64×64`–`96×96` | Dramatic Jusko/Bell oil-painted bust portraits with fierce rim lighting, down-ressed into crisp indexed pixel art (upgrading from sprite crops as archetypes expand). |
| **Boss Arrival & Victory/Defeat Plates** | `~224×128` | Monumental painted splash cards in heavy-metal pulp style, pixel-quantized with hard arcade borders. |

---

## 5. Prompting & Baking Recipe (Reproducible Pipeline)

When generating new art with `image-generator`, follow both steps so every sheet
lands cleanly in the unified aesthetic:

1. **Prompt Style Anchor**:
   - **Tier 1 (Overlays / Splash / Large Portraits)**: *"Painted in the classic oil-on-canvas heavy-metal sci-fi fantasy style of Frank Frazetta, Julie Bell, Ken Kelly, and Joe Jusko — dramatic chiaroscuro, sculpted musculature, gleaming metallic rim highlights, smoky fire-lit atmosphere — translated toward bold, punchy high-bit retro arcade pixel art in the lineage of Teenage Mutant Ninja Turtles: The Cowabunga Collection with vibrant comic-arcade contrast and clean pixel clusters (no modern glossy 3D render, no flat vector shapes)."*
   - **Tier 2 (Gameplay Sprites & Biomes)**: *"Heroic 35–40° three-quarter 16-bit arcade pixel art combining the heavy-metal sci-fi fantasy anatomy and dramatic lighting of Frank Frazetta, Julie Bell, Ken Kelly, and Joe Jusko with the chunky, saturated, expressive sprite craft of Teenage Mutant Ninja Turtles: The Cowabunga Collection: bold silhouette, sculpted muscle and hammered weathered armor, punchy metallic rim highlights, crisp 1px dark outline, isolated on solid `#FF00FF` magenta background (for sprites) or seamless top-to-bottom tile (for biomes)."*
2. **Post-Process Bake (`tools/bake_rhythm_art.py`)**:
   - Chroma-key `#FF00FF` + aggressive edge magenta despill (zero pink halos).
   - 2D connected-component or valley-cut frame extraction (handles overhanging weapons/flames cleanly) + bottom-foot alignment (zero jitter).
   - Hard binary alpha threshold + uniform `1 px` `#0e0f14` silhouette outline.
   - Median-cut adaptive palette quantization (`40–52` colors for gameplay sprites, `48–96` with subtle dithering for Tier 1 overlays & biomes).

---

## 6. Combat Juice & Pixel VFX Contract

All live combat feedback executes **inside** the `224 px` retro pixel buffer so VFX
share the exact same pixel grid as the art:
- **Raster Flipbooks (`public/art/retro/vfx/`)**: Fiery multi-frame explosions, tactical
  nuke mushroom blasts, billowing smoke plumes, and armor-spark muzzle impacts.
- **Tactile Hit Feedback**: Synchronized tracer volleys + ejected brass shell casings on
  `STRIKE`, solid pale-gold Neo Geo silhouette hit-flash + knockback recoil on damaged
  enemies, hit-weighted integer screen-shake, smooth enemy slide-ins with fireball/smoke
  detonations between phrases, and rising glowing pixel embers scaling with Heat.
- **Pixel QTE Telegraphs**: Integer Bresenham lines, midpoint pixel circles, and
  checkerboard hazard stripes — zero anti-aliased smooth HTML5 vector strokes.

---

## 7. Legacy Reference: Classic RTS Proof Missions (`public/art/retro/` & `public/sprites/hd/`)

The 4 prototype single-player stealth/boss RTS missions (*Breakout*, *Ghost of a
Chance*, *Enemy Within*, *Supreme*) remain accessible from the `OPS` menu and continue
using their dedicated retro-baked terrain/structure sheets (`public/art/retro/`) and
32-direction unit sprites (`public/sprites/hd/`), loaded on demand via
`loadPaintedArtBank()`.
