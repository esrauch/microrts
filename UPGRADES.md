# microrts: Spec-Ops Loadouts, Calldowns & Ally Upgrades

Gear progression and tactical customization for the **sneaky-hero single-player
RTS campaign** (updated 2026-12-09 to match `GAME.md`).

Instead of random roguelike shops, your hero builds a **3-slot Spec-Ops Loadout**
unlocked across the 10-mission campaign (and swappable mid-mission at field
**Armory Boxes**, *Nova Covert Ops* style), paired with **map-driven Allied Wave
Upgrades** earned by capturing outposts and freeing tech cells (*Breakout*
style).

---

## 1. The 3-Slot Hero Loadout

Every mission gives your hero a **4-button active kit** (`Q / W / E / R`) shaped
by your 3 equipped gear slots, plus a **Calldown button (`F`)** powered by your
allied base or captured silos.

### Slot A: Weapon (Basic Attack + Ability 1 `Q`)

| Weapon | Unlock | Basic Attack | Ability 1 (`Q`) | Role |
| --- | --- | --- | --- | --- |
| **Canister Rifle** | Starter | Long-range accurate rifle | **Snipe** — 160 single-target dmg at long range | Priority-kill Recon Drones, Medics, and Snipers from outside detection. |
| **Monomolecular Blade** | Mission 4 | High-DPS melee strikes | **Blade Dash** — dash through enemies for 110 AoE cleave | Fast room clears, dodging, and rushing past patrol gaps. |
| **Breacher Shotgun** | Mission 3 | Short-range cone blast | **Shredder Shell** — 95 cone dmg + armor shred | Melts clustered infantry & bunkers once detectors are disabled. |
| **Plasma Railgun** | Mission 7 | Heavy slow-fire beam | **Rail Pierce** — 150 piercing line beam through all units | Slices through corridor chokepoints and Siege Tank lines. |

### Slot B: Suit (Passive + Mobility Ability 4 `R`)

| Suit | Unlock | Passive | Ability 4 (`R`) | Role |
| --- | --- | --- | --- | --- |
| **Shadow Cloak Rig** | Starter | Permanent cloak while outside detector radii | **Blink** — instant teleport across cliffs, chasms, and laser gates | Classic stealth infiltration & flank repositioning. |
| **Turbo Jumpsuit** | Mission 6 | Cloak + **+25% move speed** | **Phase Jump** — longer Blink range, shorter cooldown | High-tempo escapes, multi-lane *Gridlock* rotations, speedruns. |
| **Psi-Barrier Frame** | Mission 5 | Cloak + **+60 max HP** & faster energy regen | **Aegis Blink** — Blink that grants a 120-HP shield for 5s | Aggressive dives into active Sensor Towers and boss fights. |

### Slot C: Gadget (Utility Abilities 2 `W` & 3 `E`)

| Gadget | Unlock | Ability 2 (`W`) | Ability 3 (`E`) | Role |
| --- | --- | --- | --- | --- |
| **Neural Visor + EMP** | Starter | **Hack / Dominate** — hijack 1 enemy unit at a time | **EMP Blast** — 4.5s stun + disables all detectors & turrets in AoE | Core stealth-tactics kit: shut off detection or turn enemy Tanks against their own base. |
| **Sabotage C4 + Flashbang** | Mission 2 Bonus | **Plant C4** — 320 heavy demolition charge on structures/mechs | **Flashbang** — wide 4s blind/stun on infantry & detectors | Structure demolition, Power Plant blackouts, fortress busting. |
| **Stim Pack + Holo-Decoy** | Mission 4 Bonus | **Holo-Decoy** — project a fake hero that draws turret/tank aggro | **Stim Injector** — instant +90 HP heal & +35% attack speed for 6s | Solo dungeon sustain and luring patrols out of chokepoints. |

---

## 2. Allied Support Calldowns (Ability 5 `F`)

Calldowns are charged by your **autonomous Allied Base** or unlocked mid-mission
by capturing specific map structures (like a Nuke Silo or Command Post):

- **Orbital Strike** (Allied Base default): Focused high-damage beam (`180` dmg,
  `3.0`-tile radius, recharges every `40s`) for breaking Siege Tanks and Bunkers.
- **Tactical Nuke** (Unlocked at Outpost 2 / captured Silos): Hero paints a
  target → 2.4s laser dot & blast-ring warning → `450` massive AoE damage in a
  `5.5`-tile radius.
- **Drop Pod Squad** (Sabotage missions): Calls down 4 allied Troopers + 1 Medic
  directly on the painted spot to hold an objective or distract a fortress.
- **Recon Scan** (Low-visibility / boss missions): Reveals hidden enemies,
  burrowed ambushes, and cloaked rival assassins in a wide radius.

---

## 3. Map-Driven Allied Wave Upgrades (*Breakout* Layer)

In missions with an autonomous Allied Base, your hero permanently strengthens
every future allied wave through **map control**:

1. **Outpost Captures**: Clearing an enemy forward base moves your ally's spawn
   point forward, triggers a **mid-mission checkpoint autosave**, and upgrades
   the base wave (e.g., `+2 Armoured Breachers + 1 Medic`).
2. **Prisoner / Tech Rescues**: Optional flanked side cells hold captured
   allied crews. Freeing them immediately deploys a rescue squad **and**
   permanently adds that unit type to every future wave:
   - *Cell Block A* → `+1 Assault Walker` per wave
   - *Cell Block B* → `+1 Siege Tank` per wave
   - *Hangar Bay* → `+1 Gunship` per wave
3. **Infrastructure Sabotage**: Destroying enemy support structures weakens the
   enemy base for the rest of the mission (e.g., killing a **Power Plant**
   disables nearby Sensor Towers; killing a **Starport/Factory** halts enemy
   Recon Drone or Tank production).

---

## 4. Field Armory Boxes & Pickups

- **Armory Boxes**: Placed at safe mid-mission junctions; tapping or stepping
  beside one lets you swap your Weapon, Suit, or Gadget mid-mission to adapt to
  upcoming rooms or bosses.
- **Supply Crates**: Medkits (`+85 HP`), Energy Cells (`+60 Energy`), and Bonus
  Intel caches tucked off the main lane to reward flank exploration.
