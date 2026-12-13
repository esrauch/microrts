# microrts: Reincarnation Quirks, War-God Blessings & Altar Meta

Progression design for the **Space Orc Crusade** roguelite Hero-Warband RTS
(aligned with [GAME.md](GAME.md) and [ART.md](ART.md)).

Progression lives on **three clean layers**:
1. **Per-Run Reincarnation Draft** — pick 1 of 3 freshly reincarnated Heroes
   (Class + hilarious Upside/Downside Quirk).
2. **In-Run War-God Blessings** — offered between Crusade missions (after
   Mission 1 and Mission 2) to bend how your Hero and Warband fight.
3. **Permanent Reincarnation Altar Meta** — spend banked **Glory** between runs
   to unlock Hero classes, Warband unit types, Altar perks, and capped gear.

---

## 1. Reincarnation Quirks (*Rogue Legacy*–Style Draft Traits)

Every time the Cosmic War-God reincarnates your soul, each of the 3 Hero
candidates rolls a random **Quirk** (1 real tactical upside + 1 funny downside):

| Quirk | Upside | Downside |
| :--- | :--- | :--- |
| **Red-Painted** | `+22%` Hero & Warband move speed ("RED WUNZ GO FASTA!") | `-15%` Hero Max HP (too excited to bolt armor on) |
| **Big-Headed** | `+25%` Ability Power & faster cooldowns | `+20%` larger hitbox / easier to spot by turrets |
| **Too Angry to Die** | `+35%` Hero Max HP & heavy health regen out of combat | `-15%` Scrap dropped from smashed foes (smashes it too hard) |
| **Klepto-Boss** | `+30%` Scrap pickup value & cheaper Reinforcements | Start mission with `2` fewer starting Boyz |
| **Loud-Mouth** | War-God Calldown recharges `30%` faster & bigger blast | Enemy patrols aggro from `+2` tiles further away |
| **Lucky Grot Mascot** | `+20%` critical hit chance (`1.8×` dmg) for Hero & Boyz | Randomly yells taunts that pull nearby Directorate fire |

---

## 2. In-Run War-God Blessings (Between Crusade Missions)

After clearing Mission 1 or Mission 2, the Cosmic War-God booms from the sky and
offers **3 Blessings** (plus a **Patch Up da Boyz** full heal option). Blessings
visibly alter tactics rather than being invisible `+5%` stat ticks:

- **Explosive Choppas**: Choppa Boyz and Hero melee attacks trigger small fiery
  splash bursts on kill.
- **Moar Dakka!**: Shoota Boyz and Scrap Buggies fire rapid 3-round bursts with
  knockback.
- **Purple Paint Bucket**: Your *entire Warband* gains 3s of clumsy cloak
  whenever you issue a **Rally Flag** order.
- **Spiky Scrap-Plates**: Warband units reflect `35%` of melee/close damage back
  at attackers and gain `+25%` HP.
- **Turbo-Grot Mechanics**: Captured Outposts slowly repair nearby Hero and
  Warband units and drop bonus Scrap crates every 20s.
- **Overcharged Rok-Drop**: War-God Calldowns leave a burning crater AND drop
  `3` free furious Choppa Boyz right out of the meteor!
- **Chain-Zap Scrap**: Ability hits arc green War-God lightning to up to 3
  nearby Iron Directorate units, briefly stunning turrets.
- **Double-Size Warband**: `+3` Warband Pop Cap and `20%` cheaper Scrap
  Reinforcements.

---

## 3. Permanent Reincarnation Altar Meta (Glory Currency)

Whether you conquer all 3 Crusade missions (full Glory jackpot + Crusade Tier
unlock) or splat gloriously mid-run (salvaged Glory + War-God roast), Glory
persists in `localStorage` to spend at the **Reincarnation Altar**:

### Class & Warband Unlocks
- **Mega-Boss** (`Unlocked at start`) + **Choppa Boyz** & **Shoota Boyz**
- **Purple Kommando** (`Unlocked at start` — stealth/hijack specialist!)
- **Scrap-Mek** (`150 Glory` or first Crusade win)
- **Burna Boyz** (`120 Glory` — close-range pyro flamers that melt Bunkers &
  Space-Monster broods)
- **Scrap Buggy** (`180 Glory` — fast fire-on-the-move spiked war-rig)

### Bounded Altar Perks (*Tactics Stay King*)
- **Reincarnation Rerolls** (`Lv 0→2`): +1 Hero Draft reroll per run.
- **Warband Pop Cap** (`Lv 0→2`): Raises max Warband size (`8 → 10 → 12`).
- **Starting Scrap Stash** (`Lv 0→3`): Start each Crusade mission with bonus
  Scrap (`+20 / +40 / +60⚙`) for an immediate reinforcement wave.
- **Glory Salvage** (`Lv 0→3`): Keep more Glory on death (`40% → 55% → 70%`).
- **War-God Favor (Tier-Capped Gear)**: Small tactical perks (extra Rally range,
  longer Outpost aura, faster Calldown charge) capped per Crusade Tier so smart
  micro and Warband positioning always decide victory.
