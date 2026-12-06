# microrts: Game Design

A roguelike action-RTS for the phone, and a homage to StarCraft's three-faction
sci-fi warfare, shrunk to fit one hand. You command a colossal **HQ Walker** on
an endless climb through enemy territory. Its mounted weapons aim themselves
and you choose when to fire; its unit pads release squads that push ahead, and
you can send one to flank or to grab a capture spot. Ore is both your
fuel and your money: it burns every second, comes in mostly by moving forward,
and every stall costs you. The climb never ends, it only gets harder; how far
you get depends on the build you assemble at checkpoints along the way, in the
spirit of FTL, Slay the Spire, Balatro, and Dungeon Clawler. It's affectionate,
not a parody.

## Decided

- **Phone first** (2026-11-20). Played in portrait, on touch.
- **Top-down 2D pixel art** (2026-12-05, replacing the 2.5D three.js view of
  2026-11-20). A crisp top-down Canvas 2D view over a tile map, lightweight and
  readable on a phone screen.
- **Single-player roguelike runs** (2026-12-05). No multiplayer, skirmish or
  map editor.
- **A clear homage, not a parody** (2026-11-21). It takes a StarCraft-style
  sci-fi war seriously: three asymmetric factions, distinct unit roles, varied
  encounters. Nothing is lampooned.
- **An endless climb** (2026-12-06, replacing acts, Act Bosses, the route map
  and the fuel-to-leave arenas decided earlier the same day). Your base _is_ a
  colossal **HQ Walker** crawling upward through enemy territory, with no end:
  difficulty ramps until the hull gives out, and altitude is your score.
- **Action, with a light hand on the units** (2026-12-06, replacing "commander,
  not pilot — zero unit micro"). You fire the HQ Walker's weapons yourself and
  can give one squad a command at a time; everything else runs on its own.

### The climb (2026-12-06)

- **Always advancing, except when blocked.** The HQ Walker crawls continuously
  upward, and stops while its path is blocked. Clearing the road ahead is the
  pressure, because every second stalled burns Ore (see Economy).
- **Threats come mostly from ahead.** Main waves arrive from the top of the
  screen, ambushes hit the flanks, and occasionally something comes from
  behind, so weapon coverage and where you send a squad both matter.
- **Checkpoints every ~90 seconds.** The climb is broken up by checkpoints,
  where:
  - you get a guaranteed **Ore payout**, so a slow run is poorer but never
    starved;
  - surviving squads **board the HQ Walker and rank up**, and come back out at
    their new rank; losses are replaced by cooldown;
  - you take a **free pick of 3** (a weapon, unit pad, Refit or Edict);
  - a small **shop** sells more for Ore. Every Ore spent is fuel you won't have
    during the next stall, so the shop shows what's left as seconds of burn
    ("after this: 22s of fuel").
- **Hull is your life.** The HQ Walker's hull HP carries through the whole climb;
  reaching 0 ends the run. Free hull healing is capped between checkpoints, so
  repairs stay a build choice rather than something you can wait out.
- **Run length.** Difficulty ramps so an average run ends around 5 minutes and
  a strong build around **10–15 minutes**; a broken build lasting 25+ minutes
  should be rare.

### Weapons (2026-12-06)

- **Mounted weapons aim themselves; you decide when they fire.**
  - **Auto-turrets** fire continuously at short range, with no button.
  - **Artillery** reaches further, with longer cooldowns, and fires when you
    press its button.
  - **Missile pads** work like the Orbital Strike: you aim them at a spot.
- **No manual targeting** (2026-12-06). You can't tap an enemy to target it:
  auto-turrets shoot the nearest enemy in their arc, artillery picks its own
  target (splash weapons the densest pack, the Rail Lance the toughest or
  shielded enemy), and squad commands are moves. Your choices are which
  weapons you mount and when you fire them.
- **A rotation, with timing as the skill.** Fire buttons recharge on cooldowns
  and store **1–2 charges**; letting one stack to 2 and releasing both is part
  of the skill. Enemies make timing pay off: Swarm waves clump at chokes,
  elites telegraph big attacks, and Psionic Elite shields drop on a rhythm, so
  heavy hitters must land in the gap (like FTL's laser-then-missile).
- **Up to 4 fire buttons.** Continuous turrets need no button, so builds trade
  manual weapons rather than stacking them.
- **Mounts.** Some weapons have firing arcs set by where they're mounted (front,
  sides, rear); others fire in any direction. The arc is shown when you install
  a weapon.

### Units (2026-12-06)

- **Unit pads release squads that push ahead.** Each pad fields one unit or
  small squad, on simple AI: march up the screen and fight whatever is in front.
- **One command at a time.** Tap a squad's portrait, then tap the screen to
  give it a single command: move there and hold for a while, fighting whatever
  comes in range. The squad then goes back to its own AI. A commanded squad's
  value is position: going around a wall, guarding a flank, or claiming a
  capture spot the others walk past.
- **Squad portraits sit above the fire buttons.**
- **Veterans.** Squads that survive to a checkpoint board the HQ Walker, gain a
  rank, and carry over; keeping a squad alive is worth a command.
- **Static defenses are stationary units.** Turrets and bunkers dropped from a
  pad stay where they're dropped and are left behind as the HQ Walker moves on.

### Economy: Ore is fuel and money (2026-12-06)

- **One resource: Ore, burned as fuel.** Ore drains continuously as the HQ
  Walker's fuel, and comes in **automatically** as you advance, with no tap to
  collect it. You mostly only earn more by moving forward, so every stall is
  counting down.
- **Running dry burns the hull.** At 0 Ore the HQ Walker burns hull instead, so
  a stall is survivable but costly, and hull stays the only way to lose.
- **Everything else is free.** Weapons and unit pads run on cooldowns, charges
  and active caps; Ore is only fuel and shop money.
- **Cut** (2026-12-06): Harvesters, Overcharge, and tap-to-build Ore Extractors
  on captured spots. Collection is automatic, and Ore's only tension is fuel now
  versus power at the next shop.
- **No fog of war by default.** Everything on screen is visible so you can read
  threats, ambushes and telegraphed attacks at a glance.
- **Counters come from a few tags and bonus damage.** Units carry tags such as
  bio, mech, light, armoured or air, and some attacks deal bonus damage to some
  tags. Numbers stay small.

### Upgrades and meta-progression (2026-12-06)

- **Builds emerge from what you're offered.** You start with a small kit (for
  example an Autocannon turret, a Trooper pad and a Missile pad); everything
  else comes from checkpoint picks and shops. A lucky run can produce an
  overpowered build that stomps the climb, and that's intended.
- **Upgrade layers** (detailed in `UPGRADES.md`):
  - **Weapon pads:** auto-turrets, artillery and missile pads on the HQ
    Walker's mounts.
  - **Unit pads:** each fields one squad.
  - **Refits:** stackable upgrades to a specific pad (about 3 per pad).
  - **Edicts:** unique run-wide rules that define build archetypes.
  - **Mandates:** trade-offs pairing a strong bonus with a real cost.
- **Meta-progression.**
  - **Altitude unlocks:** reaching altitude milestones adds weapons, unit pads,
    Refits and Edicts to the pool for future runs.
  - **Crawler chassis:** unlockable HQ Walkers with different mount layouts and
    starting kits, like characters in a roguelike.
  - **Difficulty tiers:** reaching an altitude target unlocks a harder tier with
    new modifiers, like Ascension or Stakes.
  - No permanent power boosts between runs: a long climb is earned.

### Factions (2026-12-06)

- **One playable faction: the tough, adaptable humans** commanding the HQ
  Walker. The **Swarm** (fast numbers, ambushes, burrows) and the **Psionic
  Elite** (shielded high-tech units, beams, telegraphed hazards) are enemy
  factions with distinct behaviors.
- **Heroes are the HQ Walker and its powers.** No hero unit walking separately
  on the field: the HQ Walker itself is your centerpiece.

## The homage line

A player who knows StarCraft should recognise the inspiration in what the game
does, not see its contents copied:

- **Echo freely:** the genre and its feel. A tough, adaptable human faction; a
  fast-growing swarm; an elite, psionic, high-tech one; setpieces like holding
  out against waves, magma surges, day/night sieges, armored convoys, and boss
  encounters.
- **Make our own:** every name, faction, unit, character, story beat, level
  layout, piece of art and sound. No trademarked or recognisable names, and no
  missions or units that are StarCraft's renamed.

The material in `inspiration/` (not in git) is for study, not for copying:
StarCraft II walkthroughs and maps for pacing and setpiece gimmicks, and wiki
pages and guides on Slay the Spire, Balatro, FTL and Dungeon Clawler for how
runs, upgrade pools and builds work.

## Still to decide

- What counts as **blocked**: enemies in front of the HQ Walker, destructible
  walls and obstacles, or both.
- Whether there's still a **pursuer** behind, or the Ore burn replaces it.
- **Squad caps** per pad and squad sizes.
- How the timing hooks (Swarm clumping, telegraphs, Psionic shields) map onto
  each weapon type, and which of them appear in the first minutes of a climb.
- **Tap load.** One command per portrait tap, while also firing up to 4 weapons,
  may overload one thumb during an ambush. If
  playtests show it, sticky squad selection is the fallback.
- **Setpieces in an endless climb.** Whether occasional halts (a Last Stand, a
  boss-like elite, a magma surge) survive as events between checkpoints, and
  what makes each one ours: magma surges, day/night sieges and armored convoys
  each echo one specific StarCraft II mission's gimmick.
- **Positioning.** The game has moved from a StarCraft-style micro-RTS toward
  an action roguelite crawler; decide which the store page and the homage line
  should lead with.
- Where **Mandates** come from now that there are no events (checkpoint offers,
  rare pickups on the climb, or cut).
- Exact chassis mount layouts and slot counts, per crawler chassis.
- Exact shop inventory, reroll rules, and whether you can sell mounted pads.
- Our three factions' final names and visual themes; each enemy faction's full
  unit roster.
