# Design Pivot: *WAAAGH!MINGS* — Lemmings × Space Orcs Explosive Arcade Siege

An **over-the-top, explosive side-view 2D destructible-terrain puzzle-action
game** (*Lemmings 2* × *Worms* × *Space Orcs*) built natively for **one-thumb
mobile portrait & desktop**, rendered in our unified **Boris Vallejo / Earl
Norem / Ken Kelly / Michael Whelan / Gerald Brom / Frank Frazetta → gritty
late-90s *SC1 / Metal Slug* retro pixel art**.

> **Why this pivot?**
> Traditional RTS micro (tap-to-move, drag-boxes, multi-panel production docks)
> fights a `375×812` phone screen. **Space Orcs** canonically have zero
> self-preservation and only know how to charge blindly forward yelling
> `WAAAGH!!`. Turning that into a **side-view destructible *Lemmings* siege**
> with **explosive arcade toys instead of boring construction "jobs"** makes
> one-thumb mobile play feel effortless, physical, hilarious, and deeply
> replayable.

---

## 1. Core Premise & Identity

- **You ARE the Booming Cosmic War-God** watching from orbit as your Drop-Pod
  cracks open and pours out **20–35 utterly brainless, muscular Space Orcs**
  who charge relentlessly forward—straight into lava pits, Directorate laser
  gates, gun bunkers, and cliff drops—trying desperately to bring **GLORY** to
  your name.
- **No Diligent "Jobs"**: Space Orcs do *not* stop to neatly hammer 12 bridge
  planks or politely direct traffic. Every player intervention is **reckless
  Space Orc wargear, explosives, or orbital mayhem** that keeps the horde
  charging, flying, bouncing, and blowing real craters through destructible
  pixel fortresses.
- **Tone Contrast (Unchanged from [ART.md](ART.md))**: Deadpan heavy-metal
  paperback painting craft (volcanic crags, cathedral-industrial steel
  fortresses, bioluminescent alien depths) baked to crunchy retro pixel art,
  colliding with absurd slapstick Space Orc chaos and horrified, spotless
  **Iron Directorate** officers.

---

## 2. Core Loop: Handcrafted Puzzle-Siege Campaign

Classic *Lemmings* curated stage design (zero run-to-run RNG), upgraded with
active Iron Directorate combat and destructible pixel siege physics:

- **Starting Resources**: Each stage gives an **exact, handcrafted Toybox
  loadout** (e.g., `4× Rokkit`, `3× Bazooka`, `2× Squig-Bomber`, `2× Junk-Pour`,
  `1× Purple Paint`) plus a fixed Drop-Pod reserve of `20–35` charging Choppa
  Boyz.
- **Active Combat on Contact**: Charging Orcs automatically melee-chop any
  Iron Directorate Trooper, Turret, Bunker, or Reactor Core they collide with.
  Directorate defenses shoot back, creating explosive combat-puzzle setups
  (*cloak past the laser gate, Rokkit onto the bunker roof, drop Orbital Junk
  on the Shield Warden!*).
- **Win Condition — Breach & Smash the Core**:
  - You win the instant the stage's **Directorate Reactor Core(s)** (or
    **Void-Maw Boss** in the finale) explode!
  - Even if only 1 charred Orc finishes the Core, victory counts—keeping Orcs
    gloriously expendable with zero frustrating "oops 1 unit died so auto-fail"
    resets.
- **Fail Condition**: Your Drop-Pod runs empty and all Orcs are splatted before
  the Core explodes → War-God roasts your splat with instant **1-Tap Quick
  Restart (`↺`)**.
- **1–3 Star Mastery Rating**:
  - ★ **Clear**: Smash the Stage Core / Boss.
  - ★★ **Glory Quota**: Clear with at least `X%` surviving Boyz *or* under par
    time.
  - ★★★ **War-God Legend**: Clear with surviving Boyz quota **AND** grab the
    stage's risky **Collectible Loot Crates** (which also refill bonus toys
    mid-stage!).

---

## 3. The Tight 6-Toy Explosive Core (Zero "Jobs")

Directly inspired by the most kinetic mechanics in ***Lemmings 2: The Tribes***
(Jet Pack, Fan, SuperLem, Bazooka/Mortar shockwave knockback, Exploder, Runner,
Flame Thrower, Sand/Glue Pourer) and ***Lemmings* (2006 remake)** (Collectible
Pickups, Cloning Machines, Momentum Teleporters, Zoom-Out macro view):

| # | Explosive Toy | Lemmings Lineage | Touch / Mouse Interaction & Effect |
| :-: | :--- | :--- | :--- |
| **1** | **Swipe-to-Rokkit** | *L2 Jet Pack + Fan + SuperLem* | **Swipe from any charging Orc** to ignite a sputtering **Rokkit-Pack** along your aim arc! Drag your thumb near him mid-flight to **War-God Gust-Steer** him over lava, through skylights, or straight onto a bunker roof before fuel sputters out. |
| **2** | **Shockwave Bazooka / Lobba** | *L2 Bazooka + Mortar* | **Drag-aim from a charger** to fire a flat **Rokkit-Launcha** or high-arc **Lobba Mortar** across the fortress. Blows a real pixel crater out of distant walls/bunkers **AND its blast shockwave physically rocket-jumps nearby Boyz** up ledges or bounces them back from lava! |
| **3** | **Red Squig-Bomber** | *L2 Runner + Exploder* | **Tap a charger** to strap on a shrieking Bomb-Squig: he turns red-hot (`2×` sprint speed + long ledge-leaps!) and detonates on impact with any wall, bunker, or Walker—**or tap him mid-air for instant detonation** to crack a ceiling right above the stream. |
| **4** | **Overcharged Burna-Jet** | *L2 Flame Thrower* | **Tap a charger** to unleash a violent `1.5s` roaring horizontal gout of pixel fire—incinerating Directorate troopers and **carving a clean horizontal breach tunnel** straight through walls & timber bulkheads while marching forward. |
| **5** | **Orbital Junk-Pour** | *L2 Sand/Glue Pourer + Stomper* | **Tap/drag anywhere in the sky** to slam a wrecked buggy/scrap-heap straight down from orbit! Crushes guards/turrets underneath and **pours into a jagged, walkable rubble ramp or lava-plug** in `0.8s`. |
| **6** | **Purple Paint Splash** | *Space Orc Stealth Twist* | **Tap any spot** to dump a huge sloppy purple paint splash onto passing chargers—Directorate laser gates, Sensor Turrets, and gunners hilariously **lose sight of them for `5s`** while they sprint straight through killboxes to smash power switches. |

---

## 4. Signature Map Contraptions & Destructible Pixel Terrain

### Pixel-Level Destructible Terrain Layers (`2D Bitmap Collision`)
Each stage runs on a crisp retro pixel collision & render bitmap (classic
*Lemmings / Worms* architecture, 100% pure simulation in `src/game/`):
- **Soft Rock / Scrap-Earth**: Carved cleanly by Burna-Jets, Bazookas,
  Squig-Bombers, and Rokkit faceplants.
- **Reinforced Foundry Plate**: Resists Burna-Jets; requires **Bazooka/Lobba**,
  **Squig-Bomber**, or **Orbital Junk-Slam** to shatter.
- **Indestructible Steel Girders**: Permanent structural skeleton with hazard
  stripes so puzzles cannot be accidentally bypassed.
- **Molten Lava / Acid Pits**: Lethal to falling Orcs until plugged by **Orbital
  Junk-Pour** rubble or vaulted with **Swipe-to-Rokkit** / **Jump-Pads**.
- **Breakable Glass Skylights & Weak Ceilings**: Shatter dramatically when a
  Rokkit-Boy or Orbital Junk-Heap slams through them.

### 4 Interactive Level Contraptions
1. **Mad-Doc Klona-Vats** (*Lemmings 2006 Cloning Machine*): Any Orc who runs
   past gets duplicated—**inheriting his active Rokkit-Pack, Squig-Bomb, or
   Purple Paint for free**!
2. **Momentum Tellyportas** (*Lemmings 2006 Teleporters*): Paired Ork-tech
   portals that **preserve full velocity & trajectory**—blast a Rokkit-Boy into
   Portal A at 80 mph and he fires straight out of Portal B through a bunker!
3. **Waaagh! Jump-Pads & One-Way Checkered Gates**: Spring-loaded scrap
   catapults and directional iron turnstiles that channel the charging stream.
4. **Risky Collectible Loot Crates** (*Lemmings 2006 Pickups*): Glowing crates
   tucked on dangerous upper ledges or behind turrets—any Orc touching one
   instantly refills `+1–2` charges on your explosive hotbar and counts toward
   the stage's **3-Star** mastery!

---

## 5. Active Enemy Defenses & Boss Encounters

- **Iron Directorate** (reusing our crisp crimson-alabaster-gold aesthetic in
  side-view):
  - **Tin-Can Troopers**: Shoot down approaching streams; easily chopped if
    flanked or roasted by Burna-Jets.
  - **Shield Wardens**: Front-armored tower shields bounce charging Choppas
    backward—must be blown up from behind (Rokkit flank), melted with Burnas,
    or squished by Orbital Junk-Pour.
  - **Laser Gates & Sensor Turrets**: Vaporize non-purple Orcs until bypassed
    with **Purple Paint Splash**, destroyed by **Bazooka**, or shut off by
    smashing a glowing **Power Switch**.
  - **Fortress Bunkers & Siege Walkers**: Heavy multi-shot pillboxes that
    demand roof breaches, Squig-Bombers, or Lobba Mortars.
- **Wild Space-Monsters (Tier 4)**:
  - **Void Brood Nests & Skitterers**: Swarm out of destructible alien hives.
  - **Void-Maw Leviathan (Stage 16 Finale)**: Massive side-view destructible
    cavern boss! Blowing open ceiling stalactites, rocket-launching Squig-Bombs
    into its roaring mouth, and plugging acid pools while dodging telegraphed
    venom blasts.

---

## 6. One-Thumb Mobile Ergonomics (Auto Bullet-Time Aim)

Designed from day one so **`375×812` portrait phone** feels *better* than
desktop mouse:

- **Auto Bullet-Time (`0.25×` Slow-Mo) While Aiming**:
  - The instant your thumb touches and drags to aim a **Swipe-to-Rokkit**,
    **Bazooka/Lobba arc**, or **Orbital Junk-Pour**, simulation time smoothly
    slows to `0.25×` with a crisp dotted pixel trajectory preview—then snaps
    back to `1×` (or `2×`) on release!
  - Zero stressful manual pausing required, zero whiffed taps on fast-moving
    Orcs.
- **Generous `36px` Thumb Snap-Ring**:
  - When holding an Orc-targeted toy (`Rokkit`, `Bazooka`, `Squig-Bomber`,
    `Burna-Jet`), the nearest/lead charging Orc inside a generous `36px` halo
    highlights in bright War-God gold so you always know exactly who gets
    strapped before lifting your thumb.
- **Compact Top Bar** (`375px` overflow-proof):
  - `T1·S2` | `ORCS 18/25` | `CORE HP` | `ZOOM` (macro overview toggle, *PSP
    Lemmings* `Triangle`) | `1×/2×` | `||` Pause | `↺` Instant Restart | `SFX`.
- **Single-Row Bottom Hotbar**:
  - Just the **4–6 active Explosive Toys** for the current stage as big,
    chunky Brom-iron pixel buttons with bold charge counters (`×4`). No tabs,
    no submenus, no popovers.
- **Camera Panning**:
  - Smooth 1-finger drag on empty space (when no aim gesture is active) pans
    horizontally/vertically across wide fortresses; tapping `ZOOM` toggles
    between zoomed crunchy pixel view and full-fortress overview.

---

## 7. Campaign Structure: 4 Tiers × 4 Stages (16 Stages)

| Tier | Theme & Palette | Featured Mechanics & Escalation |
| :--- | :--- | :--- |
| **Tier 1: Scrapyard Breach** *(Stages 1–4)* | Ken Kelly volcanic crags, molten lava fissures, rusted scrap walls | Teaches the 6 toys cleanly: Rokkit leaps, Burna-Jet walls, Orbital Junk lava-plugs, Shockwave Bazooka rocket-jumps, and first Directorate Bunkers. |
| **Tier 2: Gilded Foundry** *(Stages 5–8)* | Gerald Brom riveted iron decks, laser gates, steel girders, conveyor shafts | Introduces **Purple Paint Splash**, **Mad-Doc Klona-Vats**, Reinforced Foundry Plate, Shield Wardens, and risky Loot Crates. |
| **Tier 3: Iron Citadel** *(Stages 9–12)* | Cathedral-industrial crimson-and-gold multi-story fortresses | Introduces **Momentum Tellyportas**, multi-core fortresses, Siege Walkers, high-arc Lobba Mortars, and chain-reaction breaches. |
| **Tier 4: Void-Maw Depths** *(Stages 13–16)* | Michael Whelan obsidian-indigo bioluminescent caverns & acid pools | Void Brood hives, vertical chasm vaults, crumbling acid ceilings, culminating in **Stage 16: Krump da Void-Maw!** (side-view destructible Boss siege). |

---

## 8. Prototype & Preservation Roadmap

1. **Preserve Existing Modes During Evaluation**:
   - Current **5-Mission Space Orc Territory RTS** stays 100% playable under
     `?rts=1` (and **SC2 Legacy Archives** under `?legacy=1`).
   - New side-view engine lives cleanly in `src/game/waaaghmings_*.ts` and
     `src/render/waaaghmings_*.ts` (zero interference with existing tests).
2. **Phase 1 — 4-Stage Playable Vertical Slice (`Tier 1: Scrapyard Breach`)**:
   - Pure headless 2D destructible pixel-terrain bitmap engine (`Uint8Array`
     material mask + fast circular crater carving + physics rubble pouring!).
   - Foolish-charger Orc physics (walking, slope-climbing, falling, leaping,
     shockwave knockback, melee chopping).
   - All **6 Explosive Toys** + **Auto Bullet-Time (`0.25×`) Aim** + **Macro
     Zoom Toggle** + **4 handcrafted Scrapyard/Foundry showcase stages**
     (including Klona-Vat, Momentum Tellyporta, Laser Gate + Purple Paint, and
     Directorate Bunker/Core).
   - Side-view retro pixel sprite bake (charging Orcs, Rokkit-Boy, Squig-Bomber,
     Burna-Boy, Directorate Trooper/Warden/Turret/Reactor) + reuse of our
     baked pixel explosion/projectile/shockwave VFX sheets and procedural Web
     Audio soundboard.
3. **Phase 2 — Full 16-Stage Campaign & Stage 16 Void-Maw Boss**:
   - Author Tiers 2–4 (12 additional stages), Star progression persistence in
     `localStorage`, War-God commentary & splat roasts, and automated headless
     solution-replay tests proving every single stage is cleanly winnable!
