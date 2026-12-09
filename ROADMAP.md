# microrts: Roadmap

From the playable **"Prison Break"** vertical slice to a polished 10-mission
single-player sneaky-hero RTS campaign (updated 2026-12-09 for the campaign
redesign in `GAME.md`).

---

## Context

Following the audit of 243 classic RTS hero/small-squad missions in
[SOLO_RTS_INSPIRATION_AUDIT.md](SOLO_RTS_INSPIRATION_AUDIT.md), the design
pivoted from an endless HQ Walker climb to a **handcrafted single-player
sneaky-hero RTS campaign** (`GAME.md`, `UPGRADES.md`):

- **One perma-cloaked Spec-Ops Hero** navigating visible enemy detector radii
  (Sensor Towers, patrolling Recon Drones, Laser Tripwires).
- **4-button active kit + 1 Calldown** (`Snipe`, `Hack/Dominate`, `EMP`,
  `Blink`, plus base-charged `Orbital Strike` / `Tactical Nuke`), customizable
  via a **3-slot Loadout** and mid-mission **Armory Boxes**.
- **Autonomous AI Allied Base & Waves** influenced strictly through map play:
  clearing hard counters, capturing forward outposts (advancing waves + saving
  checkpoints), and freeing prisoner tech cells that permanently upgrade waves.

**Platform & Pipeline:** Canvas 2D + DOM HUD + Web Audio (phone-first portrait +
desktop mouse/keyboard), procedural 3D-to-pixel offline sprites (`tools/sprites/`),
world-anchored normal-mapped terrain & stratified cliffs (`src/render/terrain.ts`).

---

## Milestones

Each milestone has a **gate** before moving on.

### M0: Vertical Slice — Mission 2 "Prison Break" (*Breakout*) 🚧 In Progress
Build the flagship mission end-to-end as a proving ground for every core pillar:
- **Hero & Stealth Loop**: Perma-cloak, visible detector rings (Sensor Towers,
  patrolling Recon Drones, Laser Tripwire Gate), "DETECTED!" feedback, allied
  Medic healing.
- **Full 4-Button Kit + Calldown**: `Snipe` (or Blade Dash / Rail Pierce),
  `Hack` (dominate 1 enemy unit at a time with optional 1-tap order), `EMP`
  (stuns & disables detectors/turrets for 4.5s), `Blink` (cross cliffs & lasers),
  and `Calldown` (Orbital Strike → upgrades to 3 Tactical Nukes at Outpost 2).
- **Autonomous Allied Base & Map Influence**: Allied waves march up the main
  lane; capturing Outpost 1 & Outpost 2 advances wave spawns, upgrades wave
  composition, and saves mid-mission checkpoints; freeing Cell Blocks A & B
  permanently adds Assault Walkers and Siege Tanks to every wave.
- **Mid-Mission Armory Box & Pickups**: Swap Weapon/Suit/Gadget on the fly;
  Medkit & Energy supply crates on side flanks.
- **Scrollable Hero-Following Camera**: `36 × 96` handcrafted map rendered from
  a cached SC:R-style terrain buffer at 60 fps, with touch tap-to-move/attack and
  desktop mouse + `Q/W/E/R/F` + `Space` controls.
- **Gate:** "Prison Break" is genuinely fun and beatable end-to-end on both
  phone portrait and desktop, with headless simulation tests proving every
  mechanic and checkpoint restore.

### M1: Campaign Shell, Saves & Difficulty (2 weeks)
- **Campaign Save Store** (`src/game/save.ts`): Persist unlocked missions,
  unlocked loadout gear, best completion times, difficulty medals, and active
  mid-mission checkpoint snapshots in `localStorage` with schema versioning.
- **Title Screen, Mission Select & Loadout Briefing**: Clean mission map UI,
  3 difficulty tiers (Standard / Hard / Brutal), and pre-mission 3-slot gear
  selection.
- **Tactical Pause & Minimap**: Crisp corner minimap showing ally waves,
  outposts, cell blocks, and camera viewport (tap minimap to peek ahead).
- **Headless Playtest Bot** (`tools/sim/autoplay.ts`): Verifies mission
  solvability, wave stalemate timings (waves stall without hero help, win with
  hero intervention), and difficulty tuning.
- **Gate:** Reloading mid-mission restores the exact checkpoint; bot confirms
  waves cannot solo the fortress without hero help.

### M2: Fun Gate & Early Campaign (Missions 1–4) (3 weeks)
- Build **Mission 1 ("Silent Entry")**, **Mission 3 ("Blackout Harbor" —
  *Hampton Roads* sabotage with red barrels & garrisons)**, and **Mission 4
  ("Sublevel Zero" — indoor corridor dungeon with laser puzzles)**.
- **Baseline Game Feel**: Procedural Web Audio SFX (snipe crack, EMP zap, blink
  whoosh, hack chime, nuke siren/boom, detector alarm), white hit flashes,
  screen shake, floating damage/status callouts.
- **External Playtest**: 5–8 testers on phone and desktop checking stealth
  readability, tap ergonomics, and mission pacing (~4–7 min target).
- **Gate:** Testers immediately understand detector radii and ally-wave
  synergy without a text manual and ask for the next mission.

### M3: Full 10-Mission Campaign & Bosses (6 weeks)
- Build **Missions 5–10**: *Iron Hijack* (Domination puzzle), *Dead Drop*
  (Escape), *Gridlock* (Two-lane Breakout), *Ghost Protocol* (Rival Cloaked Boss
  duel), *Power Up* (Dormant ally base activation), and *Apex Citadel*
  (Multi-phase fortress & mech boss).
- Complete all **Weapon / Suit / Gadget** gear pieces and bonus objectives.
- **Gate:** All 10 missions pass automated smoke tests and playtest clear rates
  across Standard and Hard.

### M4: Art Direction — SC:R HD-2D Pass (6 weeks, overlaps M3)
- Follow [ART.md](ART.md): upgrade terrain/unit pipeline to `32px/tile`,
  sculpted autotiled cliffs, indoor facility tileset (grated floors, laser
  emitters, prison cells, armory boxes), dedicated Spec-Ops Hero sprite with
  distinct weapon silhouettes, and baked explosion/EMP/nuke VFX sprites.
- **Gate:** Phone-size screenshot check passes commercial visual readability bar.

### M5: Audio & Music (3 weeks, alongside M4)
- Web Audio mixer with iOS Safari unlock, contracted stealth/combat SFX, and
  adaptive stealth ↔ combat music layers.

### M6: Mobile PWA Polish & Launch QA (3 weeks)
- Safe-area insets, installable PWA manifest & offline cache, accessibility
  settings (colorblind detector rings, reduced shake, text scale), full iOS
  Safari / Android Chrome / desktop QA matrix.

---

## Verification
- **Every change:** `npm run check` (`eslint`, `prettier --check`, `tsc --noEmit`, `vitest run`).
- **Headless simulation:** Every mission mechanic (stealth, detection, EMP,
  Snipe, Hack, Blink, Outpost capture, Wave spawning, Cell rescue, Nuke,
  Checkpoint reload) covered by deterministic Vitest suites in `tests/`.
