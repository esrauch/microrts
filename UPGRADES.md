# microrts: Tech Upgrades, Quirks, Blessings & Altar Meta

Progression design for the **Space Orc Crusade** Territory & Socket-Base
Roguelite RTS (aligned with [GAME.md](GAME.md) and [ART.md](ART.md)).

Progression spans **four distinct layers** — tactical in-mission RTS tech plus
three roguelite Crusade layers:
1. **In-Mission Mek-Shop Tech Upgrades** — researched per mission with
   **Scrap ⚙ + Waaagh! Fury 🔥** once you build a `T2` Mek-Shop.
2. **Per-Run Reincarnation Draft** — pick 1 of 3 freshly reincarnated Heroes
   (Class + hilarious Upside/Downside Quirk).
3. **In-Run War-God Blessings** — offered at all **4 Intermissions** across the
   5-Mission Crusade to bend how your base, economy, and squads play.
4. **Permanent Reincarnation Altar Meta** — spend banked **Glory** between runs
   to unlock Hero classes, T2/T3 army units, Altar perks, and tier-capped favor.

---

## 1. In-Mission Mek-Shop Tech Upgrades (`T2 / T3`)

Researched directly from the **Base** dock (or by tapping your **Mek-Shop**
pad) during any mission. Upgrades immediately power up every matching unit in
your army for the rest of that mission:

| Upgrade | Cost & Time | Tier | Effect |
| :--- | :--- | :-: | :--- |
| **Spiky Scrap-Armor** | `70⚙ + 25🔥` · `6s` | `T2` | `+25%` Max HP on all infantry & Mega-Nobz; attackers take `15%` melee thorn damage. |
| **Moar Dakka Barrels** | `80⚙ + 30🔥` · `6s` | `T2` | `+22%` fire rate and `+1.2` range on Shootas, Burnas, Buggies, Battle-Wagons & Grot-Turrets. |
| **Red-Hot Super-Fuel** | `90⚙ + 40🔥` · `7s` | `T3` | `+20%` move speed across all units & vehicles, and `+25%` faster Waaagh! Fury gain in combat. |

---

## 2. Reincarnation Quirks (*Rogue Legacy*–Style Draft Traits)

Every time the Cosmic War-God reincarnates your soul, each of the 3 Hero
candidates rolls a random **Quirk** (1 real tactical upside + 1 funny downside):

| Quirk | Upside | Downside |
| :--- | :--- | :--- |
| **Red-Painted** | `+22%` Hero & squad move speed ("RED WUNZ GO FASTA!") | `-15%` Hero Max HP (too excited to bolt chestplate on) |
| **Big-Headed** | `+25%` Ability Power & faster cooldowns | Enemy detectors & patrols spot you from `+2` tiles further |
| **Too Angry to Die** | `+30%` Hero Max HP & strong out-of-combat regen | `-15%` Scrap looted from smashed foes (smashes it too flat) |
| **Klepto-Boss** | `+35%` Scrap from kills, crates & Scrap Nodes | Start each mission with `1` fewer starting Choppa Boy |
| **Loud-Mouth** | `+30%` Waaagh! Fury gain & faster Calldown recharge | Constantly yells — Directorate AI dispatches patrols earlier |
| **Lucky Grot Mascot** | `+20%` critical hit chance (`1.8×` dmg) for Hero & army | Base Pads cost `+10%` Scrap (grots keep nicking bolts) |

---

## 3. In-Run War-God Blessings (Between Missions 1–4)

After clearing Missions 1, 2, 3, or 4, the Cosmic War-God booms from the sky and
offers **3 Blessings** (plus a **Patch Up & Stockpile** starting Scrap/army
boost) before auto-saving your Crusade. Blessings visibly alter RTS tactics:

- **Explosive Choppas**: Choppa Boyz, Mega-Nobz, and Hero melee kills trigger
  fiery splash bursts.
- **Moar Dakka!**: Shoota Boyz and Scrap Buggies gain rapid burst fire and
  extended range.
- **Purple Paint Bucket**: Your *entire selected squad* gains `3.5s` of clumsy
  cloak whenever you plant a **Rally Flag**.
- **Spiky Scrap-Plates**: Infantry & vehicles reflect `30%` of melee/close
  damage back at attackers and start with `+25%` HP.
- **Turbo-Grot Mechanics**: Captured Outposts and Scrap Nodes passively repair
  nearby Orc units & pads and drop bonus Scrap crates every `18s`.
- **Overcharged Rok-Drop**: War-God Calldowns leave a burning crater AND drop
  `3` free furious Choppa Boyz straight out of the impact!
- **Chain-Zap Scrap**: Hero ability hits arc green War-God lightning to up to 3
  nearby enemies, briefly EMP-stunning Sensor Turrets and Walkers.
- **Double-Size Waaagh!**: Every **Waaagh! Banner Totem** grants `+8` Pop Cap
  (instead of `+6`) and unit train queues run `25%` faster.
- **Loot-Happy Grots**: Capturing a Scrap Node or destroying an enemy building
  immediately awards a `+20🔥` Waaagh! Fury burst!

---

## 4. Permanent Reincarnation Altar Meta (Glory Currency)

Whether you conquer all **5 Crusade missions** (full Glory jackpot + next
Crusade Tier unlock) or lose your HQ / splat on Mission 2 (salvaged Glory +
War-God roast), Glory persists in `localStorage` at the **Reincarnation Altar**:

### Class & Unit Tech Unlocks
- **Mega-Boss** (`Unlocked at start`) + **Choppa Boyz**, **Shoota Boyz**, and
  all 4 Base Pads (`Boyz Hut`, `Mek-Shop`, `Waaagh! Totem`, `Scrap-Turret`)
- **Purple Kommando** (`Unlocked at start` — stealth/scouting/hijack hero!)
- **Burna Boyz** (`100 Glory` — `T2` pyro swarm & bunker melters)
- **Scrap-Mek** (`150 Glory` or first Crusade win — builder/repair/Tesla hero)
- **Scrap Buggy** (`160 Glory` — `T2` fast fire-on-the-move raider)
- **Mega-Nobz** (`220 Glory` — `T3` elite armored anti-walker shock-troops)
- **Kustom Battle-Wagon** (`280 Glory` — `T3` spiked Orc lobba siege tank)

### Bounded Altar Perks (*Tactics Stay King*)
- **Reincarnation Rerolls** (`Lv 0→2`): `+1` Hero Draft reroll per run.
- **Base Pop Cap Bonus** (`Lv 0→2`): Raises starting War-Camp Pop Cap
  (`10 → 12 → 14`) before adding Waaagh! Totems.
- **Starting Scrap Stash** (`Lv 0→3`): Begin each mission with bonus Scrap
  (`+25 / +50 / +75⚙`) for a faster opening Base Pad or early scout squad.
- **Glory Salvage** (`Lv 0→3`): Keep more Glory on failed Crusades
  (`40% → 55% → 70%`).
- **War-God Favor (Tier-Capped Gear)**: Small tactical perks (faster Hero
  War-Camp rez, wider Outpost vision, faster Calldown cooldown) capped per
  Crusade Tier so real RTS scouting, macro, counters, and micro always decide
  victory.
