# BREACH BOYZ — Game Design

> *"Good Vibrations, Bad Structural Integrity."*

See [BREACH_BOYZ_PUZZLE_DESIGN.md](BREACH_BOYZ_PUZZLE_DESIGN.md) for the core specification, [LEVEL_DESIGN_CRITERIA.md](LEVEL_DESIGN_CRITERIA.md) for the enforceable 8-point level quality rubric & v2 post-mortem, and [LEMMINGS_PUZZLE_DESIGN_AUDIT.md](LEMMINGS_PUZZLE_DESIGN_AUDIT.md) for the *Lemmings* corpus audit (1991 through *Lemmings: The Puzzle Adventure*).

## Quick Summary
- **Premise (Breach Quota, "Glory Is in the Core"):** You are the War-God. Route `N` of `M` foolish Space Orc Boyz from the Drop-Pod(s) into the void-shielded **Reactor Core Chamber**, the only glorious death; splats and lava are shameful. The Core is immune to every glyph effect: the Boyz themselves are the payload.
- **Portrait-Native Vertical Fortress Towers (`336×504`, an `8×12` grid of `42px` blocks):** The entire cutaway fortress fits on a `375×812` portrait phone at 1 CSS pixel per logical pixel. Falls of `<= 3` blocks are safe, `>= 4` blocks splat.
- **6 War-Glyphs (tile orders, never orc taps):** you paint orders on blocks and the first Boy to reach one obeys it: `ROKKIT` (permanent climber + safe-landing glider), `NOB` (Shield-Nob blocker that also tanks lasers; freed by a `DRILL` glyph on his tile), `JUNK` (pours a `45°` ramp or a lava bridge indoors), `BURNA` (horizontal tunnel + roasts Troopers/Turrets/Wardens), `DRILL` (digs down; a glyph below it stops the dig to make a holding pit), and `SQUIG` (fixed `1.5s` heavy blast that breaks `REINFORCED`, Bunkers and Siege Walkers).
- **Binary Light-Combat Obstacles:** Zero HP bars, zero RNG—Troopers, Sensor Turrets, Shield Wardens (reusable as hostile Blockers!), Armored Bunkers/Walkers, and Laser Gates + Power Switches.
- **3-Step Drop-Pod Switch (`HOLD` / `NORM` / `RUSH`)** & **20 Handcrafted Vertical Towers** across 4 Beach-Boys-punned Tiers (`Surfin' Scrapyard`, `Kokomo Foundry`, `Iron Citadel`, `Void-Maw Reef`).
