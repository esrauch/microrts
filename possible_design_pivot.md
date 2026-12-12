# microrts: Possible Design Pivot — Rhythm Commander

An exploration (2026-12-12), not a final commitment to replace `GAME.md`. This
captures an alternative phone-native inner loop and theme to prototype and
judge in play before changing the main campaign docs.

**The pitch:** a portrait, one-thumb, rhythm-driven vertical-lane battle starring
a **Space Orc Warband** marching to war drums in the name of its **War God**.
Your warband pushes up a two-track vertical lane on its own; your Commander
leads from the front; **you never steer individual units**. Every input is a
rhythm input: tap **2 Beat Buttons** to drive the mob and build Heat
(*War-Chant / Waaagh!* energy), answer **Playfield Rhythm QTEs** (Snipe, Zigzag
Chain, Hold-Counter, Stealth Silence, Left/Right Lane Shuffle) when the map
pushes back, receive a **War God Boon** at each musical lull (about once a
minute) that lasts for the rest of the run and stacks into a build, and finish
each 3–4 minute run with a **Multi-Beat Big Finale** against a **Rival God
Champion**.

Setting, names, and art are built **IP-agnostic** (clean original sci-fi fantasy
Space Orcs & War-Gods) with a clean data/skin boundary so the final product can
ship either as a **100% original IP** or cleanly reskin into **licensed
Warhammer 40,000** if rights are secured.

---

## Decided after grilling (2026-12-12)

- **Stage charts are a hybrid:** handcrafted, validated 4–8 bar **phrases**
  (a volley pattern, a stealth sweep, a chain setup) per biome, stitched into
  stages by seeded RNG. Variety every run; every phrase tested and readable.
- **Music is phrase-locked:** every chart phrase has a matching music phrase
  (same length, key and tempo) built from stems, so stitching charts stitches
  the music; freed units and boons layer stems on top.
- **Rival gods change the feel, not the meter:** swing, syncopation, half-time
  drops and tempo lurches, always counted 1-2-3-4.
- **Commanders exist for one run only:** every run forces a fresh pick from the
  weighted-RNG draft. No mastery, no carry-over.
- **The War God is framing only:** not shown on screen and has no voice; it's
  the story reason for the campaign and the source of boons. A run's Finale
  spectacle comes from its leading boon family.
- **Feedback channels:** a **warband chant-back** after Perfect bars
  (call-and-response; shown as the mob raising weapons when muted), and
  **auto-recalibration** that tracks your average early/late offset and
  suggests a tweak. No god barks, no haptics.
- **Assist mode:** wider timing windows and slower calls, available anytime;
  runs pay out normally, but stars and scores carry an assist badge.
- **Long-term chase:** stacking **difficulty tiers** unlocked by Stage 3 wins
  (working name *Heresy*, to be renamed for the original skin), each adding one
  rule (faster BPM, faster Morale drain, double-time boss patterns).
- **Tooling:** a **chart validator** ships with Slice 1 (part of
  `npm run check`): every call telegraphed a bar ahead, no overlapping calls,
  thumb travel within limits for the BPM. **Bots** (perfect / average / sloppy
  players) for tuning star thresholds come in Slice 2.
- **Deferred:** a daily seeded run (revisit after Slice 2), and whether
  Infinite Mode curses are rolled or chosen (decide with the mode).

---

## Why consider it

The stealth-hero demos have strong verbs but keep running into the same problems
on a phone:

- **Nothing pushes back moment to moment.** In stealth demos, an idle hero
  stalls forever or relies on slow attrition; without a forcing function, waiting
  beats playing.
- **RTS micro doesn't fit a thumb.** Kiting, focus fire, and precise unit
  steering lose their crispness on touchscreens.
- **Payoffs are abstract.** Capturing an outpost or freeing a cell changes a
  later wave somewhere off-screen.

Rhythm answers all three — and **Space Orcs** make the theme *reinforce* the
mechanic: a beat every half second means there's never dead air; **war-drum
timing replaces unit micro**, which a thumb is great at; and a surging, chanting
Orc horde smashing through barricades makes your accuracy felt immediately.

## What each inspiration contributes

| Source | What we take |
| --- | --- |
| *Patapon* | Commanding an autonomous warband through rhythmic drum buttons; Fever/War-Chant mode from sustained combos; never steering units directly. |
| *Hi-Fi Rush* | A world that moves to the music; generous on-beat rewards over punishing misses; call-and-response QTE set pieces; layered music that builds across a run. |
| *Hades* | A god granting boons through the run, shaping its build, rhythm augments, and musical/visual identity. |
| *Balatro*, *Dungeon Clawler* | Run-only boons that combine into a **build**: individually small, multiplicative together, so a lucky or well-steered run snowballs. |
| *Rogue Legacy* | Picking the next Commander from a short random draft, each with upsides and quirks. |
| Hero + autonomous-waves lane push (*Breakout*) | The battle structure: waves push up a lane, your Commander breaks hard counters they can't, outposts advance the front, freed cells add unit types + instrument stems, and a Nuke/Rok-Drop finishes it. |
| *Metal: Hellsinger*, *BPM*, *Crypt of the NecroDancer* | Attacks and enemy telegraphs locked to the musical grid. |

---

## Theme & Clean IP-Swappability (Original IP ↔ 40k)

All names, dialogue, sprites, and audio cues live behind clean faction/god
data definitions so the game stands completely on its own as an original sci-fi
fantasy setting while staying trivially re-skinnable if licensing is secured
later.

> **Placeholder vocabulary:** names currently used in this doc, such as
> *Waaagh!*, *Dakka*, *Boyz*, *Sluggas*, *Burna*, *Loota*, *Rokkit*, *Mek*,
> *Kommando*, *Gubbinz* and *krumped*, are Warhammer 40,000 Ork terms. They
> belong to the licensed 40k skin only; the original skin needs its own
> vocabulary before it can be called IP-agnostic.

- **v1 Playable Faction:** **Space Orcs** only (scrappy, loud, war-drum fueled
  greenskin horde — ideal fit for rhythmic chanting, chaotic Dakka, and big
  explosive Finales). Additional playable factions can come later once the loop
  proves itself.
- **Commanders (the only pre-run choice):** Each run starts with a **Commander
  draft: pick 1 of 3** randomly offered Space Orc Commanders. The draft uses
  **weighted RNG that improves over time**: meta progression unlocks new
  Commanders and shifts the weights toward rarer, stronger rolls. Each
  Commander has a signature weapon feel, a QTE specialty, and 1–2 traits (see
  *Commander Draft* below). Example archetypes:
  - *Ironjaw Boss* (Balanced — heavy Strike & Siege Breach)
  - *Sneak-Boss* (Kommando archetype — bonus Stealth Silence & Snipe crits)
  - *Scrap-Mek* (Tinker archetype — Chain-Lightning arcs & stronger Guard counters)
  - *Chant-Shaman* (Psyker archetype — faster Heat gain & supercharged Big Finales)
- **Your War God (thematic, not a choice):** The warband wages its campaign in
  the name of a **War God**. The god isn't selected and isn't shown on screen;
  it's the story frame and the **source of boons**. Its gifts come in a few **boon families**, which are
  what builds form around:
  - *Brutality* (heavy war-drums, melee wave surge, Meteor/Stomp Finale)
  - *Cunning* (syncopated synths, stealth crits, Chain-ambush Finale)
  - *Scrap & Thunder* (industrial brass, Dakka volleys, Orbital Rok-Drop Finale)
  - *Speed & Flame* (thrash percussion, faster lane shuffles, Pyro-Blitz Finale)

  The family you've collected the most boons from flavors the music stems and
  sets the Big Finale's spectacle.
- **Rival God Champions (Enemy Side):** The Stage 3 Boss at the end of every
  run is an avatar or champion of a rival god (armored Crusade Titan, Plague
  Sovereign, Void Sorcerer, Hive Matriarch) projecting beat-synced telegraphed
  attacks down the vertical lane. Each rival god changes the music's **feel**
  rather than its meter (a plague god's lurching half-time and swing, a void
  god's off-beat syncopation), always in 4/4.
- **Visual identity & Art Bible ([ART.md](ART.md)):** Classic heavy-metal sci-fi
  fantasy oil painting (**Frank Frazetta, Julie Bell, Ken Kelly, Joe Jusko**)
  steered directionally toward ***Teenage Mutant Ninja Turtles: The Cowabunga
  Collection*** retro arcade pixel art across two tiers:
  - **Larger overlays, portraits & full-screen key art:** rich painted
    Frazetta / Bell / Kelly / Jusko compositions pushed toward bold, high-bit
    comic-arcade pixel art (dramatic chiaroscuro, gleaming metallic rim light,
    saturated arcade contrast, indexed palette & pixel dithering).
  - **Gameplay sprites, biomes & props:** the same masters' heroic anatomy,
    heavy-metal lighting, and monumental silhouettes down-ressed into chunky,
    expressive, saturated 16-bit arcade pixel art (`224 px`-wide 3/4 view with
    `1 px` dark outlines).
  - **Orc drummers** march with the warband and visibly keep the beat: each Beat
    Button hit lands as a drum strike on screen, Perfects get a bigger swing,
    and the drummers' tempo and fervor show Heat at a glance, which also helps
    sound-off play.

---

## Screen Framing & Core Loop

### Portrait-only vertical two-track lane
- **100% optimized for portrait phone play** (one thumb, zero camera panning).
- The battlefield is a **vertical corridor split into Left and Right tracks**
  scrolling smoothly **upward** as your Orc warband advances.
- **You never steer individual units.** Your Commander marches with the front,
  stepping on the beat and locking into scripted positions at set pieces.
  **Positioning is the game's job; timing, QTE execution, and Left/Right lane
  shuffling are yours.**

### Two-layer input vocabulary (2 Beat Buttons + 6 Playfield QTEs)

Splitting inputs into a fixed bottom beat pad and reactive playfield QTEs keeps
thumb muscle memory clean and prevents gesture collisions:

#### Layer 1: On-Screen Beat Buttons (bottom thumb bar — continuous flow)
- **2 fixed ergonomic buttons** covering **3 distinct beat jobs** (each with its own drum/clang voice and visual cue on the beat grid):
  1. **Attack — Tap `STRIKE` (normal gold/green beats):** Your default offensive beat. Drives Commander & warband DPS, fills Heat, and earns War-Scrap. Pressing `STRIKE` on an incoming enemy attack beat **trades hits** and costs Morale.
  2. **Defend — Tap `GUARD` (telegraphed enemy attack beats, 2-beat cyan/red glint):** Parries and deflects a Rival Trooper shot, Bunker snap-fire, or Boss swipe right on the beat — restoring Morale, surging Heat, and reflecting counter damage (2× with *Spiked Bulwark*). Tapping `GUARD` on a normal non-attack beat braces for modest Morale (`0` DPS / `0` Scrap).
  3. **Hold — Hold & Release `GUARD` (2-beat sustained barrage bar):** Absorbs a heavy multi-beat enemy volley or Boss nova while held and fires a heavy counter-blast when released on Beat 4. Holding `GUARD` outside an active barrage does **not** bypass normal beat misses (no hold-stalling).

#### Layer 2: Playfield Rhythm QTEs (triggered by stage interactions)
Whenever the warband hits a hard counter, boss attack, cage, or hazard, the
relevant part of the battlefield spotlights and pops a crisp on-field QTE
telegraphed a bar ahead:

| Playfield QTE | Input | Tactical Effect |
| --- | --- | --- |
| **Snipe Tap** | Tap the contracting ring on a priority target on Beat 4 | High-damage armor-piercing shot on a Siege Tank, Sensor Tower, or Boss weakspot. |
| **Zigzag Chain Swipe** | Draw a zigzag through 3–4 marked enemies during Beats 3→4 (snaps on Beat 4) | Bouncing scrap-lightning / slash chain that wipes bunched squads, eggs, or gunners. |
| **Hold-and-Release Counter** | Hold `GUARD` (or target) and release on the called beat | Deflects a telegraphed artillery/boss volley, stunning the attacker and surging Heat. |
| **Stealth Silence** | *Hands off* during searchlight sweep beats, then tap on Beat 4 | Kommando slip-past: stay quiet during the sweep, then breach the Cell Block lock on the downbeat (gives the track a quiet tension bridge!). |
| **Left / Right Lane Shuffle** | Tap Left or Right track on the beat | Shuffles the entire Orc warband onto the safe half of the lane to dodge a massive red telegraphed salvo, artillery barrage, or Boss lane-beam sweeping the other half! |
| **Multi-Beat Big Finale** | 4–8 beat call-and-response climax sequence (*LOCK → ARM → PAINT → DETONATE!*) | Entire rescued warband fires in sync as your War God's Finale (Orbital Rok / God-Stomp / Mega-Nuke, set by your leading boon family) drops on the final crash cymbal. |

Judgement on every input: **Perfect / Good / Miss**. Perfects build your combo
multiplier and Heat.

### How stages are built: phrases and phrase-locked music

- A stage is a sequence of **phrases**: handcrafted 4–8 bar chunks (march,
  volley, cell sweep, chain setup, boss pattern), each authored and validated
  per biome. Seeded RNG picks and orders them, so every run differs while every
  phrase stays fair and readable.
- Each phrase carries its **matching music phrase** (same length, key and
  tempo, built from stems). Stitching charts stitches the soundtrack; freed
  units and boons add stem layers on top.
- A **chart validator** checks every phrase and stitched stage: calls
  telegraphed a bar ahead, no overlapping calls, and thumb travel achievable at
  the phrase's BPM.

---

## Heat / Fever Bar & The Big Finale (Hybrid Model)

We commit to the **Hybrid Heat Model** so every run delivers an unforgettable
climax while keeping moment-to-moment accuracy genuinely meaningful:

1. **Guaranteed Finale Escalation (Song / Stage Progress):** Advancing through
   Stages 1 → 2 → 3 always builds the music and army toward the **Stage 3 Rival
   God Champion** and the **Multi-Beat Big Finale QTE**. No player finishes a
   3-minute run with a flat ending.
2. **Performance-Driven Heat / War-Chant Meter:**
   - `Perfect` beats, dodged lane shuffles, and won QTEs fill **Heat** rapidly;
     misses cool it and drop your combo.
   - **Real-time battlefield feel:** At low Heat the Orc mob lumbers; at high
     Heat they surge, swing faster, chant louder, and glow on the beat.
   - **Mid-run Overdrive Nukes:** Filling Heat early in Stage 1 or 2 lets you
     drop a **bonus mid-run Overdrive / Rok-Drop** on a stubborn Outpost now — or
     carry high Heat into Stage 3 to upgrade the Big Finale's tier (Standard
     Finale → **Overdrive God-Finale**) for massive damage and a 3★ clear.

---

## Continuous 3-Stage Roguelike Run (~3–4 Minutes) & Meta Progression

Each run is one **continuous escalating musical medley** across 3 stages (zero
loading screens, seamless BPM ramp), ending in a Star Rating + Meta Currency
payout:

| Stage | Length & Tempo | Battlefield & Set Pieces | Transition |
| --- | --- | --- | --- |
| **1. Breach** | ~60s · ~100 BPM | Warband rolls out; learn the lane; 1 Snipe/Chain counter + 1 Left/Right Lane Shuffle dodge + optional Cell rescue. | **Lull #1 — War God Boon:** Music drops into a looping groove while your War God grants a run-only boon; take a breath, then the track slams straight into Stage 2 on the next downbeat! |
| **2. Escalation** | ~75s · ~112 BPM | Heavier enemy counters, dual-track telegraphed volleys (Lane Shuffle!), Stealth Silence cell rescue (adds a new Orc unit + instrument stem!). | **Lull #2 — War God Boon:** A second boon, stacking with the first into a build, as the bassline builds toward the Boss. |
| **3. Rival God Boss & Finale** | ~75s · ~124 BPM | **Rival God Champion** fights from the top of the vertical lane with beat-synced Lane Beams, Volleys, and Weakspot QTEs — culminating in the **Multi-Beat Big Finale**! | **Run Victory & Cash Out:** Bank **100% of your accumulated War-Scrap**, earn your Star Rating (`1★–3★`), visit the War-Camp, and draft your next Commander! |

### Run Victory, Stakes & Cash-Out

- **3 stages per run (~3–4 minutes total):** Every run is a complete, finite
  3-stage arc (`Breach → Escalation → Rival God Boss & Finale`) culminating in
  **Run Victory**, where you cash out **100%** of your
  accumulated War-Scrap.
- **Steeply escalating payouts across the 3 stages:** War-Scrap scales
  geometrically across Stage 1 → Stage 2 → Stage 3 Victory, so pushing all the
  way through the Stage 3 Boss Finale is where the big payout lives.
  - Between Stages 1→2 and 2→3 (at the lulls), you can optionally **Cash
    Out** what you've earned so far or **Continue** into the next stage; wiping
    mid-run still grants a smaller **salvage portion** (~25–35%, slightly
    upgradeable in the War-Camp).
- **Pass, fail, and sudden-death outro:**
  - Slay the Stage 3 Rival God Champion before the main track ends to earn
    **2★–3★** (scaled by finish time + timing grade).
  - If the track ends while the Boss still stands, the music shifts into a
    tense looping **Sudden-Death Outro** (capping max reward at **`1★`**) until
    either the Boss falls (Run Victory) or your Warband wipes.
  - **Warband Morale is what wipes.** Missed beats, dropped combos and
    unblocked volleys or lane beams drain it; Perfects and Guard counters
    restore a little. With no input at all, the mob stalls, volleys land
    unanswered, and the run wipes: it can't be cleared passively.
- **Consequence model:** Commits cleanly to **Rhythmic Tempo + Heat Momentum**
  (sloppy beats visibly stall the mob, cool Heat, and cost Stars), punctuated by
  **Playfield QTEs & Lane Shuffles** for immediate spatial risk.

### Future Alt Mode (TBD): Separate Infinite Mode

Deferred out of the core 3-stage run as a **separate future alt mode** once
the 3-stage loop is proven:
- Chains endless 3-stage Loops (`Loop 2, 3, 4…`) with **geometric/exponential
  War-Scrap multipliers** (`2.5× → 6× → 15×…`), **Cash Out vs. Keep Climbing**
  after each Boss, **Hard Fail** on Warband wipe or Boss timeout (keeping only
  the smaller salvage cut), **rising BPM (capped ~145 BPM)**, harder
  double-time/Lane-Shuffle patterns, and a **Rival God Curse** each Loop
  (whether curses are rolled or chosen for a bigger multiplier is decided
  with the mode).

### Commander Draft (*Rogue Legacy*-style, weighted RNG)

Between runs, your previous Commander retires (on Run Victory / Cash Out)
or gets krumped (on a wipe), and you pick **1 of 3 randomly offered Commanders**
for the next run. **A Commander exists for one run only**: there's no mastery
and no carry-over, and every run forces a fresh pick. The offer is **weighted RNG that improves over time**: meta
progression adds Commanders to the pool and raises the odds of rarer rolls and
better traits. Each Commander rolls a **class + 1–2 Traits** (always pairing a
real upside with a meaningful downside or rhythm twist):

| Example Trait | Upside | Downside / Tradeoff |
| --- | --- | --- |
| **Blood-Drunk** | `+40%` Heat gain on `STRIKE` | `-20%` `GUARD` Perfect window |
| **Heavy-Footed** | `+30%` Warband HP | Lane Shuffle takes 1 extra beat to finish |
| **Tone-Deaf** | `+25%` War-Scrap payout | Softer audio beat cues (must rely on visual pulse) |
| **Loose-Bolt** | Zigzag Chains bounce `+2` extra times | Missed beats deal chip damage to Warband Morale |
| **Red-Painted** | Faster march & `+15%` attack tempo | `+8 BPM` track speed from Stage 1 |
| **Bad-Gubbinz** | Mid-run Overdrive Nukes hit `+35%` harder | Heat cools faster when you drop a combo |

This guarantees that **no two 3-minute runs start the same**, makes you play
your boons around your Commander's quirks, and gives you memorable reasons to
pick a risky Commander when chasing a big Stage 3 payout (or, later, a deep
Infinite Mode run).

### War God Boons: run-only builds (*Balatro* / *Dungeon Clawler* style)

About once a minute, at each musical **lull**, your War God grants a **boon
that lasts only for the current run**. Boons are individually modest but built
to **combine**: families stack, and pairs of boons trigger off each other, so
a run can snowball into a recognisable build (a Chain build, a Guard-reflect
build, a stealth-crit build). Boons come in three kinds:
- **Army Stems (audible + visual):** Add new Orc unit classes to every wave
  (*Boyz / Sluggas*, *Burna-Sprayers*, *Loota-Snipers*, *Rokkit-Buggies*,
  *Scrap-Walkers*), each layering a new percussion/brass/synth stem into the
  live track!
- **Beat Kit Boons:** *Piercing Snipe* (hits 2 targets), *Arc Chain* (+2
  bounces + stun), *Reflect Guard* (Perfect Hold-Counter blasts back 2× damage),
  *Shuffle Blitz* (Perfect Left/Right Lane Shuffle grants 1 bar of turbo attack
  speed).
- **Heat / Finale Boons:** *Chant Surge* (full Heat heals the mob every bar),
  *Chain Overcharge* (Zigzag Chains give 2× Heat), *God-Wrath Fallout* (Finale
  leaves burning wreckage).

### Between-run War-Camp Meta Economy (Persistent Banked War-Scrap)
Banked **War-Scrap** persists across runs (no forced tax/wipe) and is spent in
a **War-Camp Upgrade Tree** designed so **skill stays king** while every run
permanently expands your sandbox:

1. **Pool Unlocks (Main Spend — Horizontal Variety):**
   - **New Commanders** (new weapon feel, QTE specialty, and sprite) added to
     the draft pool, and **better draft odds** (rarer Commanders and traits).
   - **New War God Boons** (permanently adds deeper synergy boons to the pool
     the lulls draw from).
   - **New Warband Unit Stems** (adds new Orc unit classes & live musical stems
     to the run pool).
   - **New Biomes / Tracks / Rival God Bosses** (higher BPMs, fresh lane hazards
     & boss telegraphs).
2. **Modest War-Camp QoL Upgrades (Capped — No Runaway Stat Bloat):**
   - **Commander Rerolls** (reroll the 3 offered Commanders once or twice per
     run).
   - **Starting Heat** (begin Stage 1 with a small War-Chant head start).
   - **Wipe Salvage %** (nudge the share of War-Scrap kept on a wipe from
     `25%` up to `~40%`).
   - **Boon Reroll / Banish** (reroll 1 lull boon, or banish one from the pool, per run).
3. **Difficulty Tiers (the long-term chase):** Each Stage 3 win unlocks the
   next stacking tier (working name *Heresy*), adding one rule per tier: faster
   BPM, faster Morale drain, tighter windows, double-time boss patterns. It's
   the ladder once the tree is complete.

---

## Risks & Technical Notes

- **Input and audio delay in mobile browsers (top technical risk):**
  - Schedule all beat events on Web Audio's clock (`AudioContext.currentTime`),
    never `requestAnimationFrame` deltas.
  - Include a quick **Calibration Tap Screen** to measure and store touch/audio
    latency offset.
  - Keep initial `Perfect` windows generous (~±65–75ms) so touch play feels
    heroic rather than punishing.
- **Auto-recalibration:** track each player's average early/late offset during
  play and suggest a calibration tweak, to catch latency drift between devices
  and headphones.
- **Sound-off phone play:** Every beat, QTE telegraph, and lane hazard must be
  100% readable visually (pulsing beat rings, 4-pip rhythm bar, lane danger
  flashes, unit bounce on beat). The warband's **chant-back** after a Perfect
  bar shows as the mob raising weapons when muted. No haptics.
- **Assist mode:** wider Perfect windows (about ±110ms) and slower calls,
  available anytime; runs pay out normally, but stars and scores carry an
  assist badge.
- **Zero-asset procedural audio for prototyping:** A Web Audio API multi-stem
  synth engine (war-drums, bass, grit-lead + unlockable unit stems) gives
  sample-accurate tempo lock and seamless `100 → 112 → 124 BPM` transitions with
  zero audio files required.
- **Readability on a busy portrait screen:** During any Playfield QTE, subtly
  dim non-essential background noise so the target ring, zigzag path, or safe
  Left/Right lane reads in <0.2 seconds.

---

## Vertical Slice Prototype Scope

One playable **3-stage continuous Space Orc run (~3 minutes)** built as its own
mode alongside our existing missions so we can judge the feel directly on phone:

- portrait vertical two-track lane with an autonomous Space Orc warband + Warboss
  marching upward on the beat;
- procedural Web Audio multi-stem war-drum synth (`100 → 112 → 124 BPM`) + visual
  beat pulse + calibration offset;
- **2 Beat Buttons (`STRIKE`, `GUARD / HOLD`)** + all **6 Playfield QTEs**
  (`Snipe Tap`, `Zigzag Chain`, `Hold-Release Counter`, `Stealth Silence`,
  `Left/Right Lane Shuffle`, and `Multi-Beat Big Finale`);
- Hybrid Heat meter (live army War-Chant buff + mid-run Overdrive + guaranteed
  Stage 3 Boss Big Finale);
- **2 lulls** between Stages 1→2 and 2→3, each granting a run-only War God
  boon, dropping seamlessly back in on the next downbeat;
- **Pre-run Commander Draft:** pick 1 of 3 weighted-random Commanders
  (class + upside/downside Trait);
- Rival God Champion Boss at Stage 3 + Sudden-Death Outro soft-fail +
  **Run Victory & Cash Out** screen (Star Rating + full War-Scrap payout);
- Persistent localStorage **War-Camp Tree** to spend banked War-Scrap on new
  boons, Commanders and better draft odds, Commander Rerolls, and Salvage %!
  *(Separate Infinite Mode deferred to TBD post-prototype.)*
- **Chart validator** in `npm run check` from Slice 1; perfect / average /
  sloppy **bots** for tuning star thresholds in Slice 2.

**The question the prototype must answer:** Does tapping the beat buttons,
shuffling your Orc mob left/right out of artillery beams, and chaining QTEs into
a Big Finale feel like *commanding an unstoppable Space Orc warband*, or only
like playing a rhythm minigame?

## Future Ideas (deferred)

- **Daily seeded run:** the same Commander, boons and track for everyone, with
  a local personal best and streak (no backend). Revisit after Slice 2.
- **Infinite Mode** (see above), including how its curses are offered.
- **Rename the difficulty tiers** for the original skin (*Heresy* is a
  placeholder with 40k associations).

## Remaining Open Questions (for after the first playable test)

- Should `STRIKE` be tapped on **every beat** (1-2-3-4) or **half-time / beats
  1 & 3** during normal bars so QTEs on Beat 4 stand out even more?
- Should **Left/Right Lane Shuffle** be triggered by tapping the **left/right
  half of the battlefield directly**, or by a quick horizontal flick?
- At each lull, does the War God grant **one random boon**, or offer a **pick of
  2–3 random boons**? Builds like *Balatro*'s and *Dungeon Clawler*'s come from
  steering random offers, so a small pick likely makes builds feel earned
  rather than lucky.
- How many **boon families** does the prototype need to show build variety
  (e.g. 2 — *Brutality* vs. *Cunning*)?
- Visual identity: confirm the **orc drummers** direction (cut off in the
  original note).
- **Freed cells and Army Stem boons overlap:** both add a unit class and a
  music stem. Should cells add units and boons upgrade them, or should only one
  of them add units?
