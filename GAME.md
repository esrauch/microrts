# microrts: Space Orc Crusade — Game Design

An **over-the-top, light-hearted Space Orc Hero-Warband Roguelite RTS** for
phone and desktop, built in TypeScript + HTML5 Canvas 2D with gritty *StarCraft
1*–era retro pixel art inspired by Boris Vallejo, Earl Norem, Ken Kelly, Michael
Whelan, Gerald Brom, and Frank Frazetta (see [ART.md](ART.md)).

You are a Space Orc Warboss on a glorious 3-mission **Crusade** for **one
booming, unhinged Cosmic War-God** who narrates your battles like a cosmic
pro-wrestling announcer. When you die in glory, your run ends, the War-God
roasts your performance, banks your **Glory**, and **reincarnates your soul**
into a fresh, quirky Space Orc Hero to dive right back into the fray.

---

## Decided Core Pillars

1. **Halfway Hero-RTS — Hero + Direct Warband Squad**:
   - You directly command **1 Space Orc Hero** (tap ground/enemy to move &
     attack, plus 4 active abilities + 1 War-God Calldown).
   - You also command a **4–12 Orc Warband** (*Choppa Boyz*, *Shoota Boyz*,
     *Burna Boyz*, *Scrap Buggies*) via a **1-tap Warband Banner**: toggle
     `FOLLOW`, `CHARGE`, or `HOLD`, or drop a **Rally Flag** anywhere on the map
     so your Boyz flank, hold chokes, or dogpile while you micro Hero abilities.
   - **No workers, no base building, no grid placement**: killing enemies and
     smashing crates drops auto-collected **Scrap**. Tap **2–3 compact
     Reinforcement buttons** to drop fresh Boyz at your forward War-Camp /
     captured Outpost up to your Warband pop cap.
2. **Roguelite Run-to-Run Reincarnation**:
   - **3-Mission Crusade Run** (~4–6 min per mission, ~12–18 min total):
     1. **Mission 1 — Scrapyard Breakout** (*Outpost Lane Push* vs Iron
        Directorate)
     2. **Mission 2 — Tin-Can Hijack** (*Sabotage, Detectors & Vehicle Looting*
        vs Iron Directorate)
     3. **Mission 3 — Krump da Void-Beast!** (*Giant Wild Space-Monster Boss +
        Directorate Escort*)
   - Clearing Mission 1 or 2 opens the **War-God Intermission**: pick 1 of 3
     ridiculous **War-God Blessings** (building run synergies) or heal/upgrade
     your Warband before the next sector.
   - **Dying ends the run**: the Cosmic War-God roasts how you died, pays out
     your accumulated **Glory**, and opens the **Reincarnation Altar** (permanent
     meta unlocks + a fresh draft of **3 quirky Reincarnated Heroes**).
   - Winning all 3 missions completes the Crusade, pays a massive Glory jackpot,
     and unlocks the next **Crusade Tier** (faster enemies, tougher elites,
     bigger Glory payouts).
3. **One Booming Cosmic War-God (Over-the-Top, Light-Hearted, Silly Tone)**:
   - One loud, theatrical cosmic deity (**DA WAR-GOD / LORD KRUMPUS**) watches
     every fight from the sky like an unhinged pro-wrestling commentator —
     cheering huge explosions, roasting whiffed ultimates, and chucking your
     soul into a fresh Orc body whenever you splat.
   - **Art vs. Tone**: Visuals are played 100% deadpan heavy-metal epic
     (Vallejo/Norem/Kelly/Whelan/Brom → retro pixel art), contrasting with
     absurd Space Orc wargear, duct-taped cannons, purple "invisible" paint, and
     horrified, spotless **Iron Directorate** officers.
4. **3 Reincarnation Hero Classes (Drafted Each Run with Silly Quirks)**:
   - Every reincarnation drafts **3 Hero Candidates** combining one of **3 Hero
     Classes** + a random **Reincarnation Quirk** (1 funny upside + 1 funny
     downside, *Rogue Legacy* style).
   - All 3 classes share the exact same **4-button (`Q/W/E/R`) + 1 Calldown
     (`F`)** ergonomic layout on phone and desktop.
5. **Tight Enemy Roster**:
   - **One polished rival faction — The Iron Directorate** (pompous spotless
     crimson-and-gold Tin-Can troopers, Shield Wardens, Sensor Turrets,
     patrolling Recon Drones, Bunkers, and Siege Walkers/Tanks).
   - **Giant Wild Space-Monsters** for Boss encounters (telegraphed cone spits,
     burrow slams, shockwave sweeps, and brood spawns).
6. **Legacy Archives Preservation**:
   - The 4 original SC2 proof-of-concept missions (*Breakout*, *Ghost of a
     Chance*, *Enemy Within*, *Supreme*) remain playable via `?legacy=1` or the
     **Archives** button during transition.

---

## 1. The 3 Reincarnation Hero Classes

| Class | Playstyle | Q (Core Strike) | W (Signature Trick) | E (Disrupt / Utility) | R (Mobility / Survivability) | F (War-God Calldown) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Mega-Boss** | Loud frontline brawler & Warband buffer | **Big Choppa Cleave** — massive cone smash + armor break | **Waaagh! Banner** — Warband +45% attack/move speed & shield for 6s | **Headbutt Stun** — heavy AoE stun + knocks back nearby foes | **Jump-Pack Slam** — rocket-leap across cliffs/gaps & crush landing zone | **Meteor Rok-Drop** — War-God hurls a flaming asteroid onto painted target |
| **Purple Kommando** | Ridiculously badly-painted "invisible" infiltrator (perma-cloak outside detectors) | **Silenced Dakka Snipe** — long-range priority kill on detectors & elites | **Loot & Hijack** — steal control of 1 enemy Tank/Walker/Turret for your Warband | **Smoke-Squig EMP** — stuns enemies & blinds Sensor Towers/Turrets for 4.5s | **Sneaky Tumble** — instant phase-roll through laser gates, cliffs, and boss AoEs | **Dakka-Bomb Barrage** — painted heavy artillery strike from orbit |
| **Scrap-Mek** | Mad duct-tape inventor & army multiplier | **Kustom Zap-Blasta** — piercing chain-lightning arc through tight groups | **Drop Grot-Turret** — slams down a crazy auto-firing Scrap Turret (max 2) | **Duct-Tape Repair Wave** — heals Hero, Warband & Vehicles + overcharges weapons | **Tellyporta Hop** — erratic blink that leaves a live **Squig-Mine** behind | **Orbital Junk-Heap** — rains explosive scrap + instant Scrap pickup windfall |

---

## 2. Controls & Readability (Phone Portrait First, Desktop Native)

- **Hero Control**:
  - **Phone**: Tap ground to move Hero; tap enemy/crate/cage to focus-attack.
  - **Desktop**: Right-click (or left-click) move/attack; `Q / W / E / R` for
    Hero abilities; `F` for War-God Calldown; `Space` snaps camera to Hero.
- **Warband Banner (`1` / bottom-left thumb cluster)**:
  - **FOLLOW**: Boyz escort Hero and engage enemies in sight.
  - **CHARGE**: Boyz push aggressively along the lane / toward your **Rally
    Flag**!
  - **HOLD**: Boyz dig in around the Rally Flag to hold a choke or protect a
    captured Outpost.
  - **PLACE RALLY**: 1-tap arms the Warband Banner → tap anywhere on the map to
    plant your glowing checkered Rally Flag so the Boyz flank independently!
- **Scrap Reinforcements (compact 3-button strip)**:
  - Auto-collected **Scrap** (⚙) fills continuously as you smash Iron
    Directorate units, turrets, and scrap crates.
  - Tap **Choppa Boyz** (`25⚙`), **Shoota Boyz** (`35⚙`), or **Scrap Buggy /
    Burnas** (`60⚙`) to drop fresh Boyz at your furthest captured Outpost (or
    War-Camp) up to your Warband cap (`8` base, upgradeable to `12`).
- **Map Influence**:
  - **Capture Outposts**: Clearing an Iron Directorate forward base claims it as
    an Orc **Drop-Totem**, shifting your reinforcement spawn point forward and
    dropping a free Scrap cache.
  - **Free Orc Cages**: Smashing guarded containment cages immediately deploys
    free veteran Boyz or a looted Scrap Buggy directly into your Warband!

---

## 3. Consequence Model & Run Tension

Every Crusade mission has clear pushback so passive play fails:
- **Escalating Directorate Threat**: Iron Directorate garrisons send periodic
  counter-patrols and artillery fire toward captured Outposts; stalling lets
  them stack heavy Walkers and Bunkers.
- **No Infinite Free Respawns**: Your Hero is mortal for the duration of a
  Crusade! Managing Hero HP, rotating Warband Boyz to soak fire, and choosing
  when to spend Scrap on reinforcements vs saving for heavy Buggies creates
  constant tactical decisions.
- **Telegraphed Bosses & Counters**: Sensor Turrets project crisp single-layer
  red detection zones (crucial for Purple Kommando); Siege Tanks show deadzones
  & shell impact rings; Space-Monster Bosses telegraph lethal AoE cones, burrow
  rings, and sweeps that demand **Jump-Pack / Tumble / Tellyporta** dodges and
  **Warband Rally** repositioning.
