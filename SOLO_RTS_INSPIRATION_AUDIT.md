# Single-Hero & Small-Squad RTS Mission Audit

An audit of **243 campaign missions** in `inspiration/` across **StarCraft II** (*Wings of Liberty*, *Heart of the Swarm*, *Legacy of the Void*, *Nova Covert Ops*), **Red Alert 3**, **Command & Conquer 3: Tiberium Wars**, and **Warcraft III** (*Reign of Chaos* + *The Frozen Throne*) — cataloging how classic RTS campaigns design missions where you control **one hero (or a tiny squad)**, especially alongside **allies or AI-controlled bases**.

---

## 1. Audit Summary Across the 7 Campaigns

| Campaign | Total Missions | Notable Hero / Few-Unit Missions | Signature Contribution |
| --- | :---: | --- | --- |
| **SC2: Wings of Liberty** | 29 | *Liberation Day*, *Breakout*, *Ghost of a Chance*, *Piercing the Shroud*, *Whispers of Doom*, *Belly of the Beast* | **Gold standard** for "1 Hero + AI Ally Base" (*Breakout*) and Domination/Stealth (*Ghost of a Chance*). |
| **SC2: Heart of the Swarm** | 20 | *Back in the Saddle*, *Enemy Within*, *Supreme*, *Conviction* | **Solo Boss Gauntlet** (*Supreme*) and **1-unit-to-micro-swarm** evolution (*Enemy Within*). |
| **SC2: Legacy of the Void** | 25 | *Evil Awoken*, *The Infinite Cycle*, *Templar's Return* | **2–4 Hero ability synergy** (*Infinite Cycle*, *Templar's Return*) and solo stealth/dungeon (*Evil Awoken*). |
| **SC2: Nova Covert Ops** | 9 | *The Escape*, *Enemy Intelligence*, *In the Enemy's Shadow* | **Mid-mission Loadout Swaps** (Armory boxes), laser/sensor stealth puzzles, and hero-vs-hero duels (*Stone*). |
| **Red Alert 3** | 27 | *The Famous Liberation*, *The Shark and the Lure*, *The Shrike and the Thorn*, *The Last Red Blossom Trembled* | **AI Co-Commander** with high-level stance/target orders across the entire campaign, plus Commando rescue/infiltration openers. |
| **C&C 3: Tiberium Wars** | 40 | *Hampton Roads* (GDI & Nod), *Stuttgart* (GDI) | **Commando Sabotage** — 1 unit using crates, garrisons, and red barrels to unlock reinforcements (or solo the whole map), or reactivate an abandoned base (*Stuttgart*). |
| **Warcraft III (RoC + TFT)** | 93 | *Daughters of the Moon*, *Tomb of Sargeras*, *Wrath of the Betrayer*, *Flight from Lordaeron*, *Shadow Web / Forgotten Ones / Ascent*, *Founding of Durotar* (3 acts) | **Dungeon Crawls**, **City Escape / Troop Gathering**, **Escape/Countdown**, and **RPG-RTS Hub** (*Founding of Durotar* — Rexxar + AI allied city & recruitable factions). |

---

## 2. The 6 Mission Archetypes

### Archetype A: Solo Hero + Autonomous Allied Base (*"The Breakout Formula"*)
- **Flagship examples**: *Breakout* (WoL), *Founding of Durotar* siege finale (WC3), *RA3* Co-Commander missions.
- **Core loop**: You control **only one hero**. An AI-controlled allied base builds an army and sends periodic attack waves down lanes. On their own, the AI waves get ground down by hard-counter enemy fortifications (Siege Tanks, Bunkers, Turrets, heavy artillery). Your hero darts ahead, flanks, disables counters, and clears bottlenecks so your ally's wave breaks through.
- **Why it feels like an RTS**: You still feel the scale of a real war (armies clashing, bases advancing, tech escalating), while 100% of your attention stays on tactical hero play instead of worker/macro chores.
- *(Note on LotV's **Rak'Shir**: that mission is a full base-building mission built around Dark Archon Mind Control, with the inverse dynamic — your full army supports an uncontrolled NPC hero duel between Alarak and Ma'lash.)*

### Archetype B: Commando Sabotage & Infiltration (*"One Unit vs. a Fortress"*)
- **Flagship examples**: *Ghost of a Chance* (WoL), *In the Enemy's Shadow* (NCO), *Hampton Roads* (GDI & Nod, C&C3), *Stuttgart* Phase 1 (C&C3), *Daughters of the Moon* (WC3).
- **Core loop**: A fragile specialist hero penetrates a heavily fortified base that would annihilate them in a straight fight. You read **detection zones** (patrolling Ravens/Sensor Drones, Missile Turrets, laser tripwires), exploit **garrisonable civilian buildings, explosive red barrels, and Veterancy/Healing crates** (*Hampton Roads*), cut **infrastructure** (Power Plants to shut down defenses, Operations Center to halt Flame Tank production, Starports to stop detector production), or **unlock a non-base reinforcement drop** once key defenses fall.
- **Key twists verified in C&C3**:
  - *Hampton Roads (GDI)* has no base at all and includes a **Bonus Objective to complete the entire mission using only the Commando**; destroying the Air Tower otherwise brings in Battleships + Sniper/APC/Missile Squad reinforcements.
  - *Hampton Roads (Nod)* smuggles 1 Commando in via container to sink the *GDS Pathe* carrier (unlocking Venom/Fanatic reinforcements) and lets a rescued Saboteur capture the GDI Command Post for a free **Orca Strike** support power.
  - *Stuttgart (GDI)* uses a solo Heroic Commando (Lt. Fullerton) with no radar in Phase 1 to rescue Engineers and stranded squads and capture Power Plants to **reactivate an abandoned GDI forward base, Command Post, Armory, and Sonic Emitters** (transitioning into base-building in Phase 2, or skipping the base by capturing Scrin Tripod husks with Engineers).

### Archetype C: Installation / Dungeon Crawl (*"No Economy, Finite Attrition"*)
- **Flagship examples**: *Piercing the Shroud* (WoL), *Whispers of Doom* (WoL), *Belly of the Beast* (WoL), *The Infinite Cycle* (LotV), *Templar's Return* (LotV), *Tomb of Sargeras*, *The Flight from Lordaeron*, & *The Forgotten Ones* (WC3).
- **Core loop**: Linear or branching corridor/city map with **no base and no economy**. Health and energy are precious resources replenished only by **medkits, healing fountains, supply crates, or rescued/loyal troops**. Combines tactical pack-pulls (e.g. *Whispers of Doom* luring enemies into Zeratul + Stalkers and blinking across chasms), environmental switches or armory raids (e.g. *The Flight from Lordaeron* gathering scattered loyal undead and raiding an armory for 2 Meat Wagons to break the city gate towers and defeat Bloodfeast), optional sidequests, and a final boss or extraction sprint (like *Whispers of Doom*'s closing blink-escape past destructible rocks to the Void Seeker).

### Archetype D: Solo Evolution / Boss Gauntlet (*"Action-RPG Micro"*)
- **Flagship examples**: *Supreme* (HotS), *Enemy Within* (HotS).
- **Core loop**:
  - *Supreme*: Pure 1-hero boss rush (Kerrigan vs. 4 distinct Primal Pack Leaders + Zurvan), each with telegraphed attacks (charge lines, leap slams, acid pools, add waves) requiring movement and cooldown timing.
  - *Enemy Within*: You start as **one tiny parasite (Niadra)**, eat neutral critters to grow biomass, evolve into a broodmother, and spawn a **personal temporary micro-swarm** directly from your hero — turning 1 unit into a self-contained mobile hive.

### Archetype E: Escape / Extraction (*"High-Tempo Survival"*)
- **Flagship examples**: *The Escape* (NCO), *Wrath of the Betrayer* (WC3), *The Flight from Lordaeron* (WC3 — city breakout), and the closing sprint of *Whispers of Doom* (WoL).
- **Core loop**: You are trapped behind enemy lines or racing out of a collapsing/hostile zone. You use **mobility skills** (Blink, Cliff-Jump, Speed Boost) or **rescued pockets of allies** to break through blockades, bypass fights you can't win, snatch optional objectives along the route, and reach an extraction point or allied perimeter.

### Archetype F: Open-Zone Hero Hub + Ally Faction Building (*"Founding of Durotar"*)
- **Flagship examples**: *To Tame a Land*, *Old Hatreds*, *A Blaze of Glory* (WC3 Bonus Orc Campaign).
- **Core loop**: You roam a persistent map with 1–3 heroes out of an **allied city you don't manage** (Orgrimmar). Completing side quests earns gear/levels and **recruits allied sub-factions** (Tauren, Trolls, Ogres) who then reinforce the AI-controlled allied army in the climactic siege.

---

## 3. Common Mechanics in Single-Hero / Few-Unit Missions

Across all 243 missions, the best single-hero missions stay engaging without base-building by leaning on **7 recurring mechanical pillars**:

1. **Compact 3–4 Ability Active Kit** (always covering distinct tactical verbs):
   - *Burst / Priority Kill* (Snipe, Mind Blast, C4, Storm Bolt)
   - *Survival / Reset* (Psi Shield, Stim/Heal, Cloak, Blink)
   - *Crowd Control / Disrupt* (Flashbang, Stun, EMP, Force Wall)
   - *High-Impact Ultimate / Calldown* (Nuke, Orbital Strike, Summon)
2. **Asymmetric Stealth & Detection Puzzles**:
   - Permanent cloak or shadow-meld + **clear enemy detector radii** (patrolling Ravens, Sensor Drones, Turrets, Laser Gates). Turning off or sniping the detector flips an impossible fight into a clean sweep.
3. **Temporary Unit Hijacking ("Domination")**:
   - *Ghost of a Chance* & *In the Enemy's Shadow* let 1 hero **mind-control 1 enemy heavy unit** (Siege Tank, Thor, Raven, Battlecruiser, Ultralisk) at a time. This gives the player temporary RTS combined-arms toys *without* adding permanent army micromanagement!
4. **Infrastructure Sabotage (Force Multipliers)**:
   - Blowing a **Power Plant** disables 4 turrets (*C&C3*, *RA3*); killing a **Starport** stops enemy detector production (*Breakout*); breaking a **pen/cage** unleashes a neutral monster into enemy lines (*Ghost of a Chance*, *Piercing the Shroud*).
5. **Mid-Mission Loadout / Gear Swaps**:
   - *Nova Covert Ops* places **Armory Boxes** mid-mission so a single hero can swap between Stealth Sniper, Blink-Blade Assassin, and Shotgun/Flashbang Brawler to fit the next room.
6. **Rescue & Attrition Economy**:
   - Instead of harvesting minerals, you explore side rooms for **captured allies, supply caches, healing stations, and bonus objectives** that directly strengthen your push.
7. **Telegraphed Boss & Miniboss Encounters**:
   - Dodging red ground indicators, interrupting channeled abilities (*Stone* in NCO, *Zurvan* in HotS), and exploiting enemy vulnerability windows.

---

## 4. How to Influence AI Allies You Don't Directly Control

Since you specifically flagged *"you will primarily control one unit, with allies (possibly operating a base that you influence but don't control)"*, here are the **6 proven patterns** from the audit — and what works vs. what fails:

| Pattern | Source | How the Player Influences the AI Ally | Strengths & Risks |
| --- | --- | --- | --- |
| **1. Forward Outpost Capture** | *Breakout* (WoL) | Clear an enemy forward base → AI ally automatically claims it, moves its spawn point forward, and **upgrades wave tech** (adds Marauders/Medics). | **Best feeling of territorial progress.** Zero UI needed; the map visually shifts from enemy to ally. |
| **2. Rescue / Side-Quest Wave Upgrades** | *Breakout* (WoL), *Founding of Durotar* (WC3) | Freeing Cell Block A/B or completing a faction quest permanently adds **new unit types** (Diamondbacks, Siege Tanks, Tauren) to every future AI wave. | **Huge motivation to explore flanks** while your AI ally holds the main lane. |
| **3. Symbiotic Hero ↔ Ally Interactions** | *Breakout* (WoL) | Allied Medics heal your hero; Tosh's *Consumption* siphons ally HP for hero energy. | Makes your AI ally feel like a **living partner**, not background scenery. |
| **4. High-Level Co-Commander Pings** | *Red Alert 3* | 3–4 simple map pings for the AI ally: **Attack Here / Hold Here / Follow Me / Co-op Strike**. | Gives tactical agency on 1 tap. **Pitfall from RA3**: never require the AI to execute finicky synchronized timings — keep AI jobs simple and readable. |
| **5. Strategic Investment / Tech Directives** | *Founding of Durotar* / Hybrid | Hero brings back salvaged Intel/Ore or captures a Supply Depot → player chooses what the AI base builds next (e.g. *Anti-Air*, *Siege Tanks*, *Medics*, or *Fortify*). | Turns the hero into a **field commander** steering the AI base's macro strategy without building a single worker. |
| **6. Calldown / Support Requests** | *Liberation Day* (WoL), *Breakout* (Nukes), *C&C3* | AI base periodically charges **support powers** (Nuke, Drop Pod, Artillery Barrage, Recon Scan) that **only the hero can paint/target** on the frontline. | Gives the hero huge payoff moments tied directly to keeping the AI base alive and upgraded. |

> [!IMPORTANT]
> **The #1 Lesson from Red Alert 3 vs. SC2 *Breakout***:
> Players *love* *Breakout*'s AI ally because Raynor's waves are **predictable, readable, and self-sufficient** on a clear lane — you always know where they will be and what hard counter is stopping them. Players get frustrated with *RA3*'s AI co-commander whenever a mission requires the AI to solve complex multi-step objectives on its own. **Make the AI ally predictable and sturdy, and make the player's hero the scalpel that breaks deadlocks and steers macro choices.**

---

## 5. Design Implications for Our Game

Combining the strongest pieces of this audit points toward a super crisp, distinctive single-player RTS campaign concept:

- **Core Fantasy**: You are an elite **Field Commander / Spec-Ops Hero** (1 primary unit, 3–4 crisp active abilities + optional loadout swaps between/during missions) fighting alongside an **autonomous Allied Base / Army** that you **shape and direct** rather than micromanage.
- **Mission Variety Built In**: Because the core controls (move 1 hero + cast abilities + issue simple ally pings/directives) never change, you can seamlessly mix all 6 campaign mission types across a campaign:
  1. **Lane Push / Breakout** (clear counters, capture forward outposts, rescue tech units to upgrade AI waves)
  2. **Sabotage Opener → Allied Assault** (stealth/infiltrate to knock out enemy power/AA, then your AI ally drops in!)
  3. **Installation Dungeon Crawl** (zero allied base; finite attrition, switches, rescued allies, miniboss)
  4. **Defense / Tug-of-War** (steer your AI ally's build directive between Anti-Air / Siege / Armor while your hero plugs leaks and assassinates enemy artillery)
  5. **Escape / Extraction** (mobility & stealth under a rising chase timer back to the allied perimeter)
  6. **Boss Fortress Siege** (multi-phase boss with telegraphed attacks + allied support calldowns)
- **Phone & Desktop Friendly**: Controlling 1 hero + 3–4 ability buttons + 1–2 simple ally-command pings works naturally on **both** touchscreens and mouse/keyboard!
