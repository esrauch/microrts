# microrts: Possible Design Pivot — Rhythm Commander

An exploration (started 2026-12-12, reworked 2026-12-13), not a final commitment
to replace `GAME.md`. This captures an alternative phone-native inner loop and
theme to prototype and judge in play before changing the main campaign docs.

**The pitch:** a portrait, rhythm-driven war march starring a **Space Orc
Warband** fighting in the name of its **War God**. You command the warband the
way *Patapon* does: **you drum short war-chants on two drums, and the chant is
the order.** Drum `DUM DUM KA` and the warband attacks on the next bar, chanting
it back; drum `KA KA DUM` and they raise shields. **Every bar you choose what to
say**, against enemies that hold ground, wind up attacks, and outrange you. Free
caged Orcs to learn new chants mid-run, stack War God boons that rewrite what
your chants do, and finish each 3–4 minute run against a **Rival God Champion**.

Setting, names, and art are built **IP-agnostic** (clean original sci-fi fantasy
Space Orcs & War-Gods) with a clean data/skin boundary so the final product can
ship either as a **100% original IP** or cleanly reskin into **licensed
Warhammer 40,000** if rights are secured.

---

## Decided after grilling (2026-12-13): Patapon, not Guitar Hero

The note-highway prototype (Muse Dash / Taiko style) played but had no choices:
the chart dictated every input, so skill was only fidelity and builds could only
be invisible stats. This rework moves the decision to **what you drum**:

- **Meter: 4/4, three hits and a rest.** A command is three drum hits on beats
  1-2-3; beat 4 is the warband's "HUP!" breath and the pickup into its reply.
  The music keeps its heavy 4/4 march.
- **Two drums: L and R.** A low war-drum (`DUM`, left) and a high drum (`KA`,
  right). Three hits on two drums give 8 patterns, enough for ~6 commands plus
  "wrong" patterns that do nothing.
- **Call and response on alternating bars.** You drum a bar; the warband
  performs the command and chants it back the next bar while you rest. One
  decision every two bars. Drumming over the chant breaks the chain (as in
  *Patapon*).
- **March is a command.** Runs start with **March, Attack and Defend**; nothing
  moves unless you tell it to.
- **New commands are learned in-run from freed cells.** Rescuing a caged Orc
  unit teaches its war-chant (Charge, Volley, Rally...). Optional cells become
  build choices.
- **A broken chant stalls, it doesn't hurt.** Off-beat, wrong, or interrupting
  drumming means the warband doesn't act that bar and **Fever** drops. Morale
  (the army's health) is only lost to enemy attacks you failed to answer.
- **Teaching: a command card that fades with mastery.** Each known chant shows
  its pattern; an entry fades after a few clean uses and returns if you fumble
  it.
- **Enemy call-outs are the only dictated inputs.** A big enemy winds up by
  drumming a pattern; you answer it note-for-note in place of a command bar
  (*Hi-Fi Rush*-style parry duels). This is where the old highway judge lives on.
- **Portrait, one column.** The warband marches up a single column; distance
  and range are the spatial state. L/R are drums only, never lanes.
- **Boons change what commands do**, with a few rare combo boons (command
  sequences) as build capstones.
- **Meta is a Patapon army roster: unit classes + gear.** A one-run Commander
  leads a squad picked from your persistent roster. Gear has modest stats, kept
  in check (see *Keeping timing king*).
- **Code:** rebuild the sim around commands; keep the audio clock, timing
  judge, calibration, bots, meta save and art. Highway code survives only as
  the engine for enemy call-outs.

### Still in force from the first grilling (2026-12-12)

- **Music is phrase-locked:** chart phrases carry matching music phrases built
  from stems; freed units and boons layer stems on top.
- **Rival gods change the feel, not the meter:** swing, syncopation, half-time
  drops and tempo lurches, always counted 1-2-3-4.
- **Commanders exist for one run only:** a fresh weighted-RNG draft every run.
- **The War God is framing only:** never shown and never speaks; it's the story
  reason for the campaign and the source of boons.
- **Feedback channels:** the warband's chant-back is the core reward (shown as
  the mob raising weapons when muted), plus **auto-recalibration** that tracks
  your average early/late offset. No god barks, no haptics.
- **Assist mode:** wider timing windows and slower tempos, available anytime;
  runs pay out normally, but stars and scores carry an assist badge.
- **Long-term chase:** stacking **difficulty tiers** unlocked by Stage 3 wins
  (working name *Heresy*, to be renamed), each adding one rule.
- **Tooling:** a validator in `npm run check` and perfect / average / sloppy
  **bots** for tuning.
- **Deferred:** a daily seeded run, and Infinite Mode curses.

---

## Why consider it

The stealth-hero demos have strong verbs but keep running into the same problems
on a phone:

- **Nothing pushes back moment to moment.** An idle hero stalls forever or relies
  on slow attrition; without a forcing function, waiting beats playing.
- **RTS micro doesn't fit a thumb.** Kiting, focus fire, and precise unit
  steering lose their crispness on touchscreens.
- **Payoffs are abstract.** Capturing an outpost or freeing a cell changes a
  later wave somewhere off-screen.

A drummed command language answers all three: the bar clock never stops, a
three-hit chant replaces unit micro with something a thumb is great at, and the
warband visibly does what you said one bar later.

**What the note-highway attempt taught us** (kept for the record): when the
chart dictates every input, the game is a fidelity test with a skin. The
warband, boss and boons were decoration because nothing you chose changed the
fight, and progression could only blunt timing. Choice has to live in *what you
drum*, against a battlefield whose state your orders change.

## What each inspiration contributes

| Source | What we take |
| --- | --- |
| *Patapon* | The core: drummed chants as commands, call and response, an army that acts on your word, Fever from an unbroken chain, a persistent army of unit classes and gear. |
| *Hi-Fi Rush* | A world that moves to the music; enemy wind-ups as rhythmic call-and-response duels; generous on-beat rewards. |
| *Crypt of the NecroDancer* | Enemies with readable beat-locked patterns; the beat forces a decision, the decision is tactical. |
| *Hades* | A god granting run-only boons that shape the build and the music. |
| *Balatro*, *Dungeon Clawler* | Boons that change how your fixed inputs pay off, combining into a build. |
| *Rogue Legacy* | Picking the next Commander from a short random draft, each with upsides and quirks. |

---

## Theme & Clean IP-Swappability (Original IP ↔ 40k)

All names, dialogue, sprites, and audio cues live behind clean faction/god
data definitions so the game stands on its own as an original setting while
staying re-skinnable if licensing is secured later.

> **Placeholder vocabulary:** names currently used in this doc, such as
> *Waaagh!*, *Dakka*, *Boyz*, *Sluggas*, *Burna*, *Loota*, *Rokkit*, *Mek*,
> *Kommando*, *Gubbinz* and *krumped*, are Warhammer 40,000 Ork terms. They
> belong to the licensed 40k skin only; the original skin needs its own
> vocabulary before it can be called IP-agnostic.

- **v1 Playable Faction:** **Space Orcs** only: a scrappy, loud, war-drum
  fuelled horde, ideal for chanting armies and explosive finales.
- **Commanders (pre-run draft):** pick 1 of 3 weighted-random Commanders each
  run. A Commander leads your squad and bends the command language (see
  *Commander Draft*). Example archetypes: *Ironjaw Boss* (heavy Attack),
  *Sneak-Boss* (Charge and flanking), *Scrap-Mek* (Volley and machines),
  *Chant-Shaman* (Fever and the War God's call).
- **Your War God (thematic, not a choice):** the story frame and source of
  boons, in a few **boon families** builds form around: *Brutality*,
  *Cunning*, *Scrap & Thunder*, *Speed & Flame*. Your leading family flavours
  the music stems and the finale spectacle.
- **Rival God Champions (enemy side):** each run's Stage 3 boss is a rival
  god's champion that drums its own call-outs at you. Each rival god changes
  the music's **feel**, never its meter.
- **Visual identity & Art Bible ([ART.md](ART.md)):** classic heavy-metal sci-fi
  fantasy painting pushed toward bold arcade pixel art, in two tiers (painted
  key art and portraits; chunky 16-bit gameplay sprites). The **orc drummers**
  march at the front and play your hits: your `DUM` and `KA` are their drums,
  the whole mob chants your command back, and Fever shows as the drummers'
  fervour, which also helps sound-off play.

---

## The Core Loop: Drum, Chant Back, Act

### The bar cycle

```
 Bar A (you call)        Bar B (warband answers)
 1    2    3    4        1    2    3    4
 DUM  DUM  KA   ·        "DUM! DUM! KA! HUP!"  ← warband attacks while chanting
 ^ your three hits        ^ you rest (drumming here breaks the chain)
```

- **Your bar:** three hits on beats 1-2-3, each judged **Perfect / Good / Miss**
  against the audio clock. Beat 4 is a rest.
- **The warband's bar:** if the three hits form a known command and none
  missed, the warband performs it over the whole bar, chanting it back. The
  chant is the reward and the timing reference for your next call.
- **Potency:** a chant's strength scales with its timing (three Perfects hit
  hardest). Each clean chant extends the **Fever chain**.
- **What breaks the chain:** a Miss, an unknown pattern, or drumming during the
  warband's bar. The warband **stalls** for that bar (holds position, doesn't
  act) and Fever drops. Stalling in front of an enemy wind-up is how you get
  hurt.

Decisions come every two bars (~2 seconds at 120 BPM). Each one asks: what
does the battlefield need *next bar*?

### The command language (proposed, to playtest)

Two drums × three hits = 8 patterns. Starting chants are the easiest to play;
learned chants use the rest.

| Chant | Pattern | Command | Effect |
| --- | --- | --- | --- |
| Start | `DUM DUM DUM` | **March** | Advance up the column. The only way to close distance or reach a cell. |
| Start | `DUM DUM KA` | **Attack** | Strike enemies in range (melee units need contact, ranged units need range). |
| Start | `KA KA DUM` | **Defend** | Shields up: blocks or parries an enemy attack landing that bar. |
| Learned | `DUM KA KA` | **Charge** | Rush forward and strike in one bar; leaves you exposed. |
| Learned | `KA DUM DUM` | **Retreat** | Fall back out of a wind-up's reach. |
| Learned | `DUM KA DUM` | **Volley** | Ranged fire that reaches enemies beyond melee range. |
| Learned | `KA DUM KA` | **Rally** | Restore a little Morale; extends Fever. |
| Special | `KA KA KA` | **War God's Call** | Only at full Fever: calls the War God's strike (the old Overdrive). |

The exact patterns are a tuning question: they need to be distinct under
pressure, and the starting three should be the easiest to play.

### The battlefield

- **One portrait column.** The warband marches upward; the camera keeps it in
  the lower third so enemies and their range are visible ahead.
- **Enemies persist** with HP, a range, and a beat-locked behaviour you can read:
  a gunner fires every other bar, a brute winds up for a bar then swings, a
  barricade blocks the march until destroyed, an artillery piece outranges your
  melee.
- **Telegraphs land during your call bar** and resolve during the warband's
  bar, so what you drum *now* answers what they're doing *next*. Defend into a
  swing, Retreat out of a slam, March to close on archers, Volley a gun nest
  you can't reach.
- **Cells** are caged Orc units on or beside the column. Reaching and breaking
  one (March to it, then Attack) frees the unit, which joins the warband for
  the rest of the run and **teaches its chant**. Cells are optional and often
  guarded, so which one you go for is a build choice.

### Enemy call-outs (the in-between QTEs)

Champions, bosses and elite enemies don't just wind up; they **call**. In their
bar they drum a three-hit pattern (heard and shown). In your next bar you
**answer it note-for-note** in place of a command:

- **A clean answer** parries the attack and staggers the caller (a big damage
  window).
- **A Miss** means the attack lands (Morale loss) and the chain breaks.
- **Silence calls:** a searchlight sweep is a "call" of rests; the right answer
  is to not drum at all (the old Stealth Silence, kept as a call-out).
- **Calls are telegraphed** a bar ahead and are the only time the game
  dictates your inputs, so they stand out as set-piece spikes.

The Big Finale is a chain of call-outs against the Rival God Champion, ending
in the War God's Call if your Fever holds.

### Fever (formerly Heat)

- Clean chants in a row build the **Fever chain**; at a threshold (about five,
  fewer if all Perfect) the warband enters **Fever**: faster, stronger, louder,
  and the music adds stems.
- Any broken chant drops Fever to zero.
- Full Fever unlocks **War God's Call**, the mid-run nuke; holding Fever into
  the Finale upgrades it.

### Failure and Morale

- **Warband Morale** is the army's health. It drops only when enemy attacks
  land (unanswered swings, shots you didn't Defend, failed call-outs) and
  refills a little from Rally, freed cells and some boons.
- At zero Morale the warband is **routed** and the run ends. An idle player
  never marches, so enemies walk in and rout them: the run can't be cleared
  passively.
- Rhythm mistakes cost **tempo**: a stalled bar in a fight is a free hit for
  the enemy. Mistakes hurt through the fight, not through a penalty number.

---

## Builds: Boons, Commanders and the Roster

### War God Boons (run-only)

At each musical **lull** (about once a minute) the War God offers boons that
last for the rest of the run. Most **rewrite what a chant does**; a few rare
ones reward **command sequences**:

- **Effect boons (common):** *Cleaving Attack* (Attack hits every enemy in
  contact), *Spiked Shields* (a Perfect Defend reflects the blow), *Scorched
  March* (March leaves fire that burns enemies you pass), *War-Song* (Rally
  also extends Fever), *Long Volley* (Volley range +1 band).
- **Combo boons (rare capstones):** *Counter-Strike* (Defend then Attack in
  consecutive calls strikes twice), *Momentum* (three Marches in a row turn the
  next Attack into a Charge), *Drum Circle* (alternating three different
  commands keeps Fever from decaying).

Builds form because the same three hits mean something different in each run,
and because cells decide which chants you have to build around.

### Commander Draft (*Rogue Legacy*-style, weighted RNG)

Each run you pick **1 of 3 randomly offered Commanders**, who exist for that run
only. A Commander leads your roster squad and bends the language: a signature
twist on one chant plus a trait with an upside and a downside.

| Example Trait | Upside | Downside |
| --- | --- | --- |
| **Blood-Drunk** | Attack builds Fever twice as fast | Defend's Perfect window is narrower |
| **Heavy-Footed** | +30% Morale | March covers less ground |
| **Tone-Deaf** | +25% War-Scrap | Softer audio beat cues (read the drummers) |
| **Red-Painted** | Fever comes sooner | +8 BPM from Stage 1 |

### The Army Roster (persistent, *Patapon*-style)

- **Unit classes** are unlocked by winning runs and freeing new kinds of cells:
  shield Boyz, spear Boyz, Loota gunners, Burna sprayers, Rokkit crews. Each
  class changes what chants produce (gunners make Attack hit at range; shields
  make Defend cover the whole squad).
- **Before a run**, the Commander takes a small **squad** (e.g. 3 slots) from
  your roster. Freed cells add temporary units on top during the run.
- **Gear** (weapons, armour, totems) is crafted from War-Scrap and materials
  and equipped per class. Gear carries modest stats.

### Keeping timing king

The roster brings back stat progression, the tension this rework set out to
solve. Guardrails:

1. **Gear changes "what" before "how much":** reach, range bands, elemental
   effects, shield arcs and chant side-effects first; raw damage and HP only in
   small, capped steps.
2. **Stat caps per difficulty tier:** gear power is capped by the tier you're
   playing, so higher tiers always ask for better drumming.
3. **Timing scales everything:** potency multiplies through chant quality, so a
   Perfect chant with basic gear beats a sloppy chant with great gear.
4. **Assist stays separate:** wider windows live only in Assist mode, never in
   gear.

---

## The Run: 3 Stages (~3–4 Minutes)

Each run is one continuous escalating medley across 3 stages with a seamless
BPM ramp, ending in a star rating and a War-Scrap payout:

| Stage | Length & Tempo | Battlefield | Transition |
| --- | --- | --- | --- |
| **1. Breach** | ~60s · ~100 BPM | Learn March / Attack / Defend against simple troops and a barricade; one guarded cell teaches the first new chant. | **Lull #1:** the music drops into a groove; pick a boon, or cash out. |
| **2. Escalation** | ~75s · ~112 BPM | Ranged enemies and brutes with wind-ups, a choice of two cells, the first elite call-out. | **Lull #2:** a second boon as the bassline builds. |
| **3. Rival God Champion** | ~75s · ~124 BPM | The Champion drums call-outs between waves of troops, ending in the Big Finale call-out chain. | **Run Victory:** bank War-Scrap, earn stars, return to the War-Camp. |

### Stakes and cash-out

- **Payouts escalate** steeply across stages; at each lull you can **Cash Out**
  or continue. A rout salvages ~25–35% (upgradeable).
- **Winning:** defeat the Champion. If the song ends first, a looping
  **Sudden-Death Outro** caps the reward at 1★ until the Champion falls or the
  warband routs.
- **Stars** come from Morale left, Fever time and chant quality.

### How stages are built

- Stages are sequences of handcrafted, validated **encounter phrases** (a
  barricade line, a gunner nest, a brute and two troops, a guarded cell)
  stitched by seeded RNG, each with a matching **phrase-locked music** section.
- A **validator** checks that every telegraph lands a full call bar ahead, that
  call-outs never overlap, that each encounter is answerable with the starting
  three chants, and that cells are reachable.

### Future Alt Mode (TBD): Separate Infinite Mode

Deferred until the 3-stage loop is proven: endless loops with escalating
War-Scrap multipliers, Cash Out vs. Keep Climbing after each Champion, rising
BPM (capped ~145), harder call-outs, and a Rival God Curse each loop.

### Between-run War-Camp

Banked War-Scrap persists across runs and is spent at the **War-Camp**:

1. **Roster:** craft and upgrade gear, unlock unit classes for the cell pool
   and your squad.
2. **Pool unlocks:** new Commanders and better draft odds, new boons, new
   stages and Rival God Champions.
3. **Small quality-of-life perks:** Commander rerolls, wipe salvage %, a boon
   reroll or banish.
4. **Difficulty tiers:** each Stage 3 win unlocks the next stacking tier (faster
   BPM, more call-outs, tighter windows), which also raises the gear cap.

---

## Risks & Technical Notes

- **Input and audio delay on mobile (top technical risk):** judge every hit on
  its event timestamp against the audio clock (already built), with a
  calibration screen and auto-recalibration. Keep Perfect windows generous
  (~±70ms).
- **Memorisation load:** a chant language is a real barrier on mobile. Unlock
  chants slowly, keep the fading command card, and make the starting three the
  easiest to play.
- **Two decisions per ~2 seconds** may be too fast at 124 BPM for new players.
  Tempo, lull placement and the command card are the levers; playtest early.
- **Gear stat creep** (see *Keeping timing king*).
- **Sound-off play:** every telegraph, call-out and chant must read visually:
  the drummers' strikes, the mob's chant-back, enemy wind-up glows, a 4-pip bar
  clock.
- **Procedural audio:** the existing Web Audio stem synth stays; your hits
  become the war-drum voices, so your input is part of the music.

---

## Vertical Slice Prototype Scope

Rebuild the rhythm sim around commands, reusing the audio clock, timing judge,
calibration, bots, meta save and art:

- portrait single-column battlefield with persistent enemies (troop, gunner,
  brute with a wind-up, barricade) and one guarded cell;
- two drums, the alternating call/response bar cycle, the chant-back, Fever,
  and Morale;
- March / Attack / Defend from the start, plus one learnable chant (Charge or
  Volley) from the cell;
- one elite call-out and a 3-call Big Finale;
- 2–3 effect boons and 1 combo boon at a lull;
- bots that **choose** commands from battlefield state (a perfect tactician, an
  average player, a button-masher), so we can measure whether choices matter.

**The question the prototype must answer:** does choosing what to drum each
bar, and watching the warband do it, feel like *commanding* a Space Orc
warband? Or only like remembering patterns?

---

## Prototype Rebuild Plan (2026-12-13)

The current `src/rhythm/` code (~7,100 lines) is a two-lane note highway. The
rebuild replaces its game rules and keeps its plumbing. It runs in three
milestones; **the first answers "do choices matter?" with bots before any UI
work**.

### What we keep, change and delete

| Keep as is | Rework | Delete |
| --- | --- | --- |
| `audio.ts` clock and calibration: `beatAtPerfTime`, `ensureAnchored`, `recalibrate`, `isClockStalled`, the stem scheduler | `types.ts`, `sim.ts` (run layer only), `content.ts`, `validator.ts`, `bots.ts`, `input.ts`, `render.ts`, `hud.ts`, `audio.ts` SFX | Note highway: `LiveNote`, `pressLaneInput`, holds, mines, the BOTH chord |
| Timing windows and `recordOffsetSample` / auto-recalibration (moved into the chant engine) | Boons (rewritten as chant effects) | Parry flick, `swipeChainPoint`, lane logic (`armyLane`, `laneToX`) |
| `meta.ts`: save/load, Commander draft (`rollCommanderChoices`), War-Camp, `bankRunReward` | Heat → Fever; Overdrive → War God's Call | Old QTEs: mash, chain, stealth, finale steps |
| `controller.ts` pause, stall and visibility handling; calibration screen | Stage building: encounter phrases, not note patterns | Highway rendering, receptors, note sprites |
| Art bank, sprite sheets, pixel primitives in `render.ts`; HUD modals (draft, lull, calibration, War-Camp, summary) | Bots: they choose commands, not just timing | |

New pure modules (no DOM, as with today's sim):

- **`chant.ts`:** the bar cycle, hit judging, pattern recognition, Fever chain
  and potency.
- **`battle.ts`:** the column, warband, enemies, cells, and command resolution.
- **`callout.ts`:** enemy call-outs, silence calls and the Finale chain.
- `sim.ts` shrinks to the run layer: stages, lulls, draft, stakes and payouts.

### Prototype defaults (decided now, revisited after the first playtest)

These settle the doc's open questions enough to build; each is a single
constant or table entry.

- **Bar parity:** bar 0 is a count-in; odd bars are **call bars** (you drum),
  even bars are **response bars** (the warband acts). Hits on beats 1-2-3 of a
  call bar are judged with the existing windows; any hit on beat 4 or during a
  response bar breaks the chain.
- **Recognition:** at the end of a call bar (beat 4 plus the Good window), the
  three judged hits form a pattern. A known chant with no Miss becomes the
  order; anything else is a **stall**.
- **Potency:** the average of the three hits (Perfect 1.0, Good 0.7), times 1.5
  in Fever.
- **Fever:** 5 clean chants in a row (3 if all Perfect) starts Fever; any stall
  ends it. Full Fever unlocks War God's Call (`KA KA KA`).
- **Column:** distance in **bands** from the warband's front, with 8 visible.
  Contact is band 1. March moves the warband 1 band (2 in Fever) unless an
  enemy or barricade is in contact.
- **Resolution order in a response bar:** enemy telegraphs are shown during
  the call bar. On the response bar's beat 3 (the chant's "KA!"), warband and
  enemy actions resolve together. Defend cancels damage landing that bar.
- **Enemies (prototype set):**
  - *Trooper:* advances 1 band every 2 bars, shoots in range 2.
  - *Gunner:* holds at range 4 and fires every other bar.
  - *Brute:* advances; in contact, winds up for one bar, then swings hard.
  - *Barricade:* blocks March, never attacks.
  - *Elite:* adds call-outs.
- **Morale:** 100; only enemy hits cost it. No individual unit deaths in the
  prototype.
- **Squad:** the Commander plus 3 slots from 3 starting classes: Boyz (melee),
  Shield Boyz (Defend covers more), Lootas (Attack reaches range 3). Gear is
  data-model only; it's not in the prototype.
- **Cells:** one guarded cell in Stage 1 teaches **Volley** (`DUM KA DUM`),
  and Stage 2 offers a choice of **Charge** or **Retreat**.

### M1 — Headless core: do choices matter? (no UI)

1. **Types and `chant.ts`:** bar cycle, judging with event-time beats (as
   today), recognition, potency, Fever and offset samples. Unit tests cover
   each break rule, Perfect/Good/Miss per hit, unknown patterns, drumming in a
   response bar, and the Fever thresholds.
2. **`battle.ts`:** column state, enemy scripts, the 8 commands, Morale and
   cells. Unit tests cover:
   - March blocked by contact;
   - Defend cancelling a brute swing;
   - a Volley reaching a gunner that Attack can't;
   - a cell teaching its chant.
3. **`callout.ts`:** an elite calls a pattern and you answer it in the next
   call bar. Tests cover a silence call (correct answer: no hits) and the
   3-call Finale.
4. **Content:** one stage of 6–8 handcrafted **encounter phrases** (e.g.
   "barricade + 2 troopers", "gunner nest", "brute charge", "guarded cell"),
   each paired with an existing 4/4 music section.
5. **Bots (`bots.ts`), the key measurement:**
   - *tactician:* reads the board and picks the best command;
   - *random commander:* perfect timing, random known chant;
   - *one-chant spammer:* always Attack;
   - *masher:* hits on every beat;
   - *idle;*
   - *human:* 40ms timing spread, picks the tactician's choice 85% of the time,
     fumbles 5% of chants.
6. **Acceptance (50 seeds, `tests/rhythm_bots.test.ts`):**
   - *idle* and *masher* are routed in Stage 1;
   - the *one-chant spammer* loses at least 80%, so no command dominates;
   - the *tactician* wins at least 95%;
   - the *random commander* wins at most 20% **with perfect timing**;
   - the **choice gap** (tactician minus random commander, same timing) is at
     least 60 points;
   - the *human* wins 50–80%.

**If the choice gap fails, stop and redesign the enemies before any UI.** That
gap is the whole point of the pivot.

### M2 — Playable on a phone

7. **Input:** two pads, `DUM` (left) and `KA` (right), plus keys (`J`/`F`,
   `K`/`D`). Each hit carries its event timestamp (as today). Remove the flick,
   swipe and chord paths.
8. **Audio:** your hits play the drum voices (low and high war-drum) on the
   clock. The response bar plays the warband's **chant-back** of the
   recognised chant. A stall plays a broken drum fill. The music sections stay
   phrase-locked to the bar cycle.
9. **Render (one portrait column):**
   - the warband in the lower third, with drummers striking on your hits;
   - enemies at their bands, wind-up glows during call bars, a range overlay;
   - cells, and Fever effects.
   - Reuse the sprite sheets and pixel primitives; the screen shake rule stays:
     the bar clock and telegraphs never shake.
10. **HUD:**
    - a **4-pip bar clock**, coloured by call or response bar;
    - the **command card** (fades per chant after 3 clean uses, returns after
      a fumble);
    - Fever and Morale gauges;
    - a **call-out panel** showing the elite's pattern as `DUM`/`KA` icons;
    - the stall indicator ("THE WARBAND HESITATES").
11. **Verify:** browser playtest at 375×812, and calibration still works. On a
    real phone, check that two decisions every ~2s at 100 BPM are readable.

### M3 — The run

12. **Three stages** with tempos, enemy mixes and cells from *The Run* table;
    lulls with the reworked boons (3 effect boons, 1 combo boon); the Champion
    and the Finale call-out chain; Sudden-Death Outro; cash-out and stars
    (Morale left, Fever time, chant quality).
13. **Commander draft (reused)** plus a pre-run **squad pick** from the
    roster (3 classes unlocked). The War-Camp unlocks a 4th class; gear stays a
    stub.
14. **Validator** in `npm run check`:
    - every telegraph shows a full call bar ahead;
    - call-outs never overlap;
    - each encounter is beatable with the starting three chants (checked by
      running the tactician restricted to those three);
    - cells are reachable.
15. **Re-run all bot acceptance targets** across the 3-stage run and tune.

### Done means

- `npm run check` passes, including the M1 bot acceptance tests and the
  validator.
- A full run is playable in the browser at phone size, with screenshots of a
  call bar, a response bar, a call-out and a lull.
- The design doc's open questions are answered from the playtest, or
  re-asked.

## Future Ideas (deferred)

- **Daily seeded run:** the same Commander, squad, boons and stages for
  everyone, with a local personal best (no backend).
- **Infinite Mode**, including how its curses are offered.
- **Rename the difficulty tiers** for the original skin.

## Remaining Open Questions (for after the first playable test)

- **Pattern assignments:** which three-hit patterns read best under pressure,
  and should learned chants ever change a starting pattern?
- **Potency model:** does a chant's strength come from its worst hit, its
  average, or only from Perfect count?
- **Unit losses:** can individual units die in-run (*Patapon*), or is Morale
  the only health?
- **Squad size and gear caps:** how many roster slots per run, and what is the
  per-tier gear cap?
- **One or two thumbs:** three hits per bar on two pads is one-thumb friendly;
  do call-outs at 124 BPM still fit one thumb?
- **Call-out frequency:** how often can elites call before the game feels like
  the old highway again?
