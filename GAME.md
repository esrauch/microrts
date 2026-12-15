# BREACH BOYZ — Game Design

> *"Good Vibrations, Bad Structural Integrity."*

**BREACH BOYZ** is a side-view 2D destructible-terrain explosive arcade siege game (*Lemmings 2: The Tribes* × *Worms* × *Space Orcs* × tongue-in-cheek *Beach Boys* surf puns) built natively for **one-thumb mobile portrait** and desktop.

## 1. Core Premise & Role
You are the **Cosmic War-God**, looming over Iron Directorate fortresses and obsidian Void-Maw caverns. Your devout Space Orc Boyz pour out of slammed iron Drop-Pods with **zero self-preservation** — marching straight toward glory, chopping anything in reach, bouncing off walls, and cheerfully swan-diving into molten lava if you let them.

Instead of assigning boring utility jobs, you wield **6 Explosive War-God Toys** with **Auto `0.25×` Bullet-Time** whenever you hold & drag to aim.

## 2. The 6 Explosive Toys
| Toy | Inspiration | How It Works |
| --- | --- | --- |
| **Swipe-to-Rokkit** | *L2 Jet Pack + Fan + SuperLem* | Touch/drag near an Orc (`36px` snap) in `0.25×` Bullet-Time to ignite a checkered rocket-pack along your swipe arc. Hold thumb near a flying Rokkit-Boy to **gust-steer** mid-flight! Shatters `GLASS` and blows small impact craters. |
| **Shockwave Bazooka** | *L2 Bazooka + Mortar* | Aim & fire a distant rocket shell from any Orc. Blasts a `r=24` heavy crater (`SOFT` + `REINFORCED`), damages enemies/bunkers, **AND rocket-jumps nearby Boyz (`42px`)** with radial upward shockwave velocity! |
| **Red Squig-Bomber** | *L2 Runner + Exploder* | Turns an Orc crimson (`2×` sprint + ledge-leap) clutching a shrieking Bomb-Squig. Detonates in a huge `r=30` heavy breach on wall/enemy contact **or instant mid-air tap**! |
| **Overcharged Burna-Jet** | *L2 Flame Thrower* | `1.5s` roaring forward flame cone while marching — carves `SOFT` + `GLASS` horizontal tunnels and roasts Directorate Troopers & Shield Wardens. |
| **Orbital Junk-Pour** | *L2 Sand/Glue Pourer + Stomper* | Slams a flaming hot-rod scrap-buggy straight down from orbit, shattering `GLASS`, squishing enemies (`120` dmg), and pouring cellular rubble (`RUBBLE`) into a walkable ramp or solidified lava-bridge! |
| **Purple Paint Splash** | *Space Orc Stealth Gag* | Splashes an area (`r=38px`) with purple war-paint for `5s`. Directorate Laser Gates, Sensor Turrets, and Troopers completely fail to see purple Boyz! |

## 3. Destructible Terrain Materials
- `AIR (0)` — Open space revealing heavy-metal parallax sky backdrops.
- `SOFT (1)` — Scrap rock, dirt, sandstone, cavern shale. Carved by all explosions and Burna-Jet.
- `REINFORCED (2)` — Riveted fortress plating. Requires heavy blast (`power=2`: Bazooka or Squig-Bomber).
- `STEEL (3)` — Indestructible hazard-striped structural girders framing puzzle topology.
- `GLASS (4)` — Skylights & containment domes. Shattered cleanly by Rokkit impact, Junk-Drop, Burna, or blasts.
- `LAVA (5)` — Molten slag / acid trench. Vaporizes Boyz on contact — plug it permanently with `Orbital Junk-Pour`!
- `RUBBLE (6)` — Cellular poured scrap crust; walkable and re-destructible.

## 4. 4 Signature Map Contraptions
1. **Mad-Doc Klona-Vat** (*Lemmings 2006* Cloning Machine) — Duplicates any passing Orc, **preserving active Rokkit, Squig, Burna, and Purple states**.
2. **Momentum Tellyporta** (*Lemmings 2006* Teleporter) — Warps Orcs from Portal A to Portal B preserving full `(vx, vy)` velocity.
3. **Waaagh! Jump-Pads & One-Way Checkered Gates** — Catapults Boyz cleanly across chasms and locks traversal direction.
4. **Risky Loot Crates** (*Lemmings 2006* Pickups) — Refill bonus toy charges mid-stage and count toward **3-Star Mastery**.

## 5. Campaign Structure (4 Tiers × 4 Stages = 16 Stages)
1. **Tier 1 — Surfin' Scrapyard (`S1–S4`)**: *Wouldn't It Be Breached?*, *I Get Burna-Round*, *Catch a Shockwave*, *Scrapyard U.S.A.*
2. **Tier 2 — Kokomo Foundry (`S5–S8`)**: *Purple Vibrations*, *Klone Around*, *Don't Worry, Shield-Boy*, *Little Deuce Foundry*
3. **Tier 3 — Iron Citadel (`S9–S12`)**: *Fun, Fun, Tellyporta*, *Sloop John Boom*, *God Only Blows*, *Barbara-Blam Spire*
4. **Tier 4 — Void-Maw Reef (`S13–S16`)**: *Help Me, Acid*, *In My Brood-Room*, *California Krumpin'*, *Pet Sounds: KRUMP DA VOID-MAW!* (destructible side-view Boss cavern).

## 6. Victory, Stars & One-Thumb Ergonomics
- **Win**: Destroy all Stage **Reactor Cores** (or the **Void-Maw Leviathan** on Stage 16).
- **1–3 Stars**: `★` Stage Clear · `★★` Survivor Quota (`>= parSurvivors`) · `★★★` All Stage Loot Crates collected!
- **Mobile Controls**: Single-row 6-toy bottom hotbar, `375px`-safe top bar with `ZOOM` macro overview toggle, `1×/2×` speed, Pause, instant `↺` Restart, SFX mute, and Stage Select.
