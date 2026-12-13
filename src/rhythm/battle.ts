/**
 * Pure Single-Column Battlefield & Tactical Enemy Engine for Space Orc Rhythm Commander.
 * Zero DOM/Canvas/WebAudio imports.
 *
 * - Distance is measured in integer bands along a 1D portrait column (`8` visible ahead).
 * - Contact is band `1` (`enemy.pos - warbandPos === 1`).
 * - Telegraphs are prepared during odd Call bars so the player chooses their chant to
 *   answer what will happen on Beat 3 of the upcoming even Response bar!
 */
import { pickCalloutPattern } from './callout';
import { STARTER_COMMANDS } from './chant';
import type {
  BattleCell,
  BattleEnemy,
  BattleState,
  ClassGearLevels,
  CommandId,
  EnemyKind,
  MiracleKind,
  PlacedEncounter,
  StageConfig,
  UnitClassId,
  WarbandUnit,
} from './types';

export const VISIBLE_BANDS = 8;
export const BASE_MORALE = 100;

export const ZERO_CLASS_GEAR: ClassGearLevels = {
  boyz: 0,
  shield_boyz: 0,
  lootas: 0,
  burnas: 0,
};

export interface BattleModifiers {
  readonly cleaveAttack: number; // Cleaving Attack boon level (hits all in contact)
  readonly spikedShields: number; // Spiked Shields boon level (reflects blocked damage)
  readonly scorchedMarch: number; // Scorched March boon level (March leaves fire)
  readonly warSong: number; // War-Song boon level (Rally heals more + extends Fever)
  readonly longVolley: number; // Long Volley boon level (+1/+2 Volley range)
  readonly counterStrike: number; // Combo boon: Defend -> Attack strikes twice
  readonly momentum: number; // Combo boon: 3 Marches -> next Attack becomes a super Charge
  readonly starterPerk: 'cleave_power' | 'flank_charge' | 'volley_mek';
  readonly heavyMarch: boolean;
  /** R4: Miracle type chosen by leading boon family (quake / storm / blood_rain / thunder). */
  readonly miracleKind?: MiracleKind;
  /** R6: Tier-capped crafted gear ranks per unit class (0..2). */
  readonly classGear?: ClassGearLevels;
}

export const DEFAULT_BATTLE_MODS: BattleModifiers = {
  cleaveAttack: 0,
  spikedShields: 0,
  scorchedMarch: 0,
  warSong: 0,
  longVolley: 0,
  counterStrike: 0,
  momentum: 0,
  starterPerk: 'cleave_power',
  heavyMarch: false,
};

function makeEnemy(
  id: number,
  kind: EnemyKind,
  pos: number,
  hpMul = 1,
  isSummoned = false,
): BattleEnemy {
  const specs: Record<EnemyKind, { name: string; hp: number; range: number; damage: number }> = {
    trooper: { name: 'Rival Trooper', hp: 30, range: 2, damage: 25 },
    gunner: { name: 'Rival Gunner', hp: 28, range: 4, damage: 27 },
    brute: { name: 'Siege Brute', hp: 60, range: 1, damage: 56 },
    shield_bearer: { name: 'Iron Shield-Bearer', hp: 36, range: 1, damage: 24 },
    mortar: { name: 'Siege Mortar', hp: 28, range: 5, damage: 44 },
    barricade: { name: 'Iron Barricade', hp: 36, range: 0, damage: 0 },
    elite: { name: 'War-Caller Elite', hp: 68, range: 3, damage: 30 },
    champion: { name: 'Plague Sovereign', hp: 175, range: 4, damage: 64 },
  };
  const s = specs[kind];
  const maxHp = Math.max(10, Math.round(s.hp * hpMul));
  return {
    id,
    kind,
    name: isSummoned ? 'Plague Thrall' : s.name,
    pos,
    hp: maxHp,
    maxHp,
    range: s.range,
    baseDamage: isSummoned ? 18 : s.damage,
    intent: 'idle',
    intentDamage: 0,
    pendingAttack: null,
    cycle: isSummoned ? 1 : 0,
    bossPatternStep: 0,
    staggerBars: 0,
    hitFlash: 0,
    calloutPattern: null,
    finaleTriggered: false,
    isSummoned,
  };
}

export function makeWarbandUnit(id: number, unitClass: UnitClassId, gearRank = 0): WarbandUnit {
  const specs: Record<UnitClassId, { row: 0 | 1 | 2; range: number; maxHp: number }> = {
    shield_boyz: { row: 0, range: 1, maxHp: 38 + gearRank * 3 },
    burnas: { row: 1, range: 1, maxHp: 26 },
    boyz: { row: 1, range: 2 + (gearRank >= 1 ? 1 : 0), maxHp: 24 },
    lootas: { row: 2, range: 4, maxHp: 20 },
  };
  const s = specs[unitClass];
  return {
    id,
    unitClass,
    row: s.row,
    range: s.range,
    hp: s.maxHp,
    maxHp: s.maxHp,
    alive: true,
    hitFlash: 0,
  };
}

export function spawnUnitsFromSquad(
  squad: readonly UnitClassId[],
  nextIdRef: { nextId: number },
  classGear: ClassGearLevels = ZERO_CLASS_GEAR,
): WarbandUnit[] {
  const units: WarbandUnit[] = [];
  // Spawn 2 individual Orcs per roster slot (6 units in formation for a 3-slot roster).
  for (const cls of squad) {
    const g = classGear[cls] ?? 0;
    units.push(makeWarbandUnit(nextIdRef.nextId++, cls, g));
    units.push(makeWarbandUnit(nextIdRef.nextId++, cls, g));
  }
  units.sort((a, b) => a.row - b.row);
  return units;
}

export function livingUnits(battle: BattleState): WarbandUnit[] {
  return battle.units.filter((u) => u.alive && u.hp > 0);
}

export function hasLivingShields(battle: BattleState): boolean {
  return battle.units.some((u) => u.alive && u.hp > 0 && u.unitClass === 'shield_boyz');
}

export function isWarbandDefeated(battle: BattleState): boolean {
  return battle.morale <= 0 || livingUnits(battle).length === 0;
}

export function createBattleState(
  stage: StageConfig,
  squad: readonly UnitClassId[],
  knownCommands: readonly CommandId[],
  morale: number,
  maxMorale: number,
  nextIdRef: { nextId: number },
  carryUnits?: readonly WarbandUnit[],
  classGear: ClassGearLevels = ZERO_CLASS_GEAR,
): BattleState {
  const enemies: BattleEnemy[] = [];
  const cells: BattleCell[] = [];

  for (const enc of stage.encounters) {
    for (const e of enc.phrase.enemies) {
      enemies.push(makeEnemy(nextIdRef.nextId++, e.kind, enc.startPos + e.offset, e.hpMul ?? 1));
    }
    if (enc.phrase.cell) {
      cells.push({
        id: nextIdRef.nextId++,
        pos: enc.startPos + enc.phrase.cell.offset,
        hp: 20,
        maxHp: 20,
        teachesCommand: enc.phrase.cell.teachesCommand,
        grantsUnit: enc.phrase.cell.grantsUnit,
        label: enc.phrase.cell.label,
        freed: false,
      });
    }
  }

  const units =
    carryUnits && carryUnits.length > 0
      ? carryUnits.map((u) => ({ ...u, hitFlash: 0 }))
      : spawnUnitsFromSquad(squad, nextIdRef, classGear);
  units.sort((a, b) => a.row - b.row);

  return {
    warbandPos: 0,
    warbandVisualPos: 0,
    stageGoalPos: stage.stageGoalPos,
    morale: Math.min(maxMorale, morale),
    maxMorale,
    units,
    fallenUnits: units.filter((u) => !u.alive || u.hp <= 0).length,
    chargedReady: false,
    activeMiracle: null,
    squad: [...squad],
    knownCommands: Array.from(new Set([...STARTER_COMMANDS, ...knownCommands])),
    enemies,
    cells,
    fireBands: [],
    activeOrder: null,
    activeOrderPotency: 0,
    stalledThisBar: false,
    defendingThisBar: false,
    exposedThisBar: false,
    resolvedResponseBar: -1,
    preparedCallBar: -1,
    suddenDeath: false,
    cleanChants: 0,
    perfectChants: 0,
    stalls: 0,
    calloutsWon: 0,
    calloutsFailed: 0,
    enemiesDefeated: 0,
  };
}

export function livingEnemies(battle: BattleState): BattleEnemy[] {
  return battle.enemies.filter((e) => e.hp > 0);
}

export function enemyDistance(battle: BattleState, e: BattleEnemy): number {
  return e.pos - battle.warbandPos;
}

export function hasContactBlocker(battle: BattleState): boolean {
  for (const e of battle.enemies) {
    if (e.hp > 0 && e.pos - battle.warbandPos <= 1 && e.pos - battle.warbandPos >= 0) {
      return true;
    }
  }
  return false;
}

export function isStageCleared(battle: BattleState): boolean {
  return livingEnemies(battle).length === 0 && battle.warbandPos >= battle.stageGoalPos - 2;
}

export function getSquadStats(
  battle: BattleState,
  mods: BattleModifiers,
): {
  readonly meleeDmg: number;
  readonly spearDmg: number;
  readonly rangedDmg: number;
  readonly burnaDmg: number;
  readonly rangedMaxBand: number;
  readonly defendBlockFrac: number;
  readonly hasBurnas: boolean;
  readonly shieldCount: number;
  readonly spearCount: number;
  readonly lootaCount: number;
  readonly burnaCount: number;
} {
  let boyz = 0;
  let shields = 0;
  let lootas = 0;
  let burnas = 0;
  for (const u of livingUnits(battle)) {
    if (u.unitClass === 'boyz') boyz += 1;
    else if (u.unitClass === 'shield_boyz') shields += 1;
    else if (u.unitClass === 'lootas') lootas += 1;
    else if (u.unitClass === 'burnas') burnas += 1;
  }
  const gear = mods.classGear ?? ZERO_CLASS_GEAR;
  const perkMelee = mods.starterPerk === 'cleave_power' ? 5 : 0;
  const perkRanged = mods.starterPerk === 'volley_mek' ? 5 : 0;
  const burnaGearDmg = gear.burnas >= 2 ? 3 : gear.burnas * 2;
  return {
    meleeDmg: 4 + shields * 4 + burnas * 5 + perkMelee,
    spearDmg: boyz > 0 ? boyz * (5 + gear.boyz) : 0,
    rangedDmg: lootas > 0 ? 2 + lootas * (5 + gear.lootas) + perkRanged : 0,
    burnaDmg: burnas > 0 ? burnas * (6 + burnaGearDmg) : 0,
    rangedMaxBand: lootas > 0 ? 4 : boyz > 0 ? 2 + (gear.boyz >= 1 ? 1 : 0) : 1,
    // Shields stepping forward block 88-100%; crouching without shields only blocks 65%!
    defendBlockFrac: shields > 0 ? Math.min(1, 0.86 + shields * 0.08) : 0.65,
    hasBurnas: burnas > 0,
    shieldCount: shields,
    spearCount: boyz,
    lootaCount: lootas,
    burnaCount: burnas,
  };
}

export interface PreparedCalloutRequest {
  readonly enemy: BattleEnemy;
  readonly pattern: readonly ['dum' | 'ka', 'dum' | 'ka', 'dum' | 'ka'];
  readonly damage: number;
  readonly isFinale: boolean;
}

/**
 * Sets enemy intents at the start of each odd Call bar so every enemy telegraph is
 * clearly visible a FULL call bar ahead of Beat 3 of the Response bar!
 */
export function prepareEnemyTelegraphs(
  battle: BattleState,
  callBarIndex: number,
  allowCallout: boolean,
  seed: number,
): PreparedCalloutRequest | null {
  if (battle.preparedCallBar === callBarIndex) return null;
  battle.preparedCallBar = callBarIndex;

  let calloutReq: PreparedCalloutRequest | null = null;
  // R5 Item 20: Track heavy answer requirements scheduled for THIS bar so incompatible heavy
  // telegraphs NEVER land on the same bar (e.g., Defend-only Sweep vs Retreat-only Slam/Mortar,
  // or any heavy strike colliding with a Call-Out).
  let hasDefendOnlyHeavy = false;
  let hasRetreatOnlyHeavy = false;
  let hasDefendOrRetreatHeavy = false;
  let hasCalloutHeavy = false;

  // Sort Champion & Elites first so boss signature patterns get scheduling priority over adds.
  const prio = (k: EnemyKind): number =>
    k === 'champion' ? 0 : k === 'elite' ? 1 : k === 'mortar' ? 2 : k === 'brute' ? 3 : 4;
  const sorted = livingEnemies(battle).sort((a, b) => prio(a.kind) - prio(b.kind) || a.pos - b.pos);

  for (const e of sorted) {
    const dist = e.pos - battle.warbandPos;
    e.calloutPattern = null;

    // Enemies far ahead stay idle until within engagement visibility (band <= 7),
    // except troopers/brutes/shield-bearers/elites/champions within 8 bands advance so idle players get routed!
    if (dist > VISIBLE_BANDS) {
      if (
        e.kind === 'trooper' ||
        e.kind === 'brute' ||
        e.kind === 'shield_bearer' ||
        e.kind === 'elite' ||
        e.kind === 'champion'
      ) {
        e.intent = 'advance';
        e.intentDamage = 0;
        e.pendingAttack = null;
      } else {
        e.intent = 'idle';
        e.intentDamage = 0;
        e.pendingAttack = null;
      }
      continue;
    }

    if (e.staggerBars > 0) {
      e.intent = 'staggered';
      e.intentDamage = 0;
      e.pendingAttack = null;
      continue;
    }

    if (e.kind === 'barricade') {
      e.intent = 'idle';
      e.intentDamage = 0;
      e.pendingAttack = null;
      continue;
    }

    if (e.kind === 'trooper') {
      e.pendingAttack = null;
      if (dist > e.range) {
        e.intent = e.cycle % 2 === 0 ? 'advance' : 'idle';
        e.intentDamage = 0;
      } else if (e.cycle % 2 === 0) {
        e.intent = 'shoot';
        e.intentDamage = e.baseDamage;
      } else {
        e.intent = 'idle';
        e.intentDamage = 0;
      }
      continue;
    }

    if (e.kind === 'shield_bearer') {
      // R5: Advances to band 1, blocks frontal Attacks (needs Volley or Charged Assault), bashes every other bar.
      e.pendingAttack = null;
      if (dist > 1) {
        e.intent = 'advance';
        e.intentDamage = 0;
      } else if (e.cycle % 2 === 0) {
        e.intent = 'shoot';
        e.intentDamage = e.baseDamage;
      } else {
        e.intent = 'idle';
        e.intentDamage = 0;
      }
      continue;
    }

    if (e.kind === 'gunner') {
      e.pendingAttack = null;
      // Holds position (never retreats indefinitely) and fires every other bar in range 4!
      if (dist <= e.range && e.cycle % 2 === 0) {
        e.intent = 'shoot';
        e.intentDamage = e.baseDamage;
      } else {
        e.intent = 'idle';
        e.intentDamage = 0;
      }
      continue;
    }

    if (e.kind === 'mortar') {
      // R5: 2-bar telegraphed blast (windup -> mortar_blast) that ONLY Retreat avoids!
      if (dist > e.range) {
        e.intent = 'idle';
        e.intentDamage = 0;
        e.pendingAttack = null;
      } else if (e.intent === 'windup' && e.pendingAttack === 'mortar_blast') {
        if (hasDefendOnlyHeavy || hasCalloutHeavy) {
          // Deconflict: hold in wind-up 1 bar so Blast doesn't collide with Sweep or Call-Out!
          e.intent = 'windup';
          e.pendingAttack = 'mortar_blast';
          e.intentDamage = 0;
        } else {
          e.intent = 'mortar_blast';
          e.intentDamage = e.baseDamage;
          e.pendingAttack = null;
          hasRetreatOnlyHeavy = true;
        }
      } else if (e.cycle % 4 === 1) {
        e.intent = 'windup';
        e.pendingAttack = 'mortar_blast';
        e.intentDamage = 0;
      } else {
        e.intent = 'idle';
        e.intentDamage = 0;
        e.pendingAttack = null;
      }
      continue;
    }

    if (e.kind === 'brute') {
      if (dist > 1) {
        e.intent = 'advance';
        e.intentDamage = 0;
        e.pendingAttack = null;
      } else if (e.intent === 'windup' && e.pendingAttack === 'swing') {
        if (hasCalloutHeavy) {
          // Hold in wind-up so heavy swing doesn't collide with a Call-Out!
          e.intent = 'windup';
          e.pendingAttack = 'swing';
          e.intentDamage = 0;
        } else {
          // Brute swing is answered by either Defend OR Retreat, so it's compatible with both!
          e.intent = 'swing';
          e.intentDamage = e.baseDamage;
          e.pendingAttack = null;
          hasDefendOrRetreatHeavy = true;
        }
      } else {
        e.intent = 'windup';
        e.pendingAttack = 'swing';
        e.intentDamage = 0;
      }
      continue;
    }

    if (e.kind === 'elite') {
      e.pendingAttack = null;
      if (dist > e.range) {
        e.intent = 'advance';
        e.intentDamage = 0;
      } else if (
        allowCallout &&
        !calloutReq &&
        !hasDefendOnlyHeavy &&
        !hasRetreatOnlyHeavy &&
        !hasDefendOrRetreatHeavy &&
        e.cycle % 3 === 1
      ) {
        const pat = pickCalloutPattern(seed + e.id * 17 + callBarIndex);
        e.intent = 'callout';
        e.intentDamage = 46;
        e.calloutPattern = pat;
        calloutReq = { enemy: e, pattern: pat, damage: 46, isFinale: false };
        hasCalloutHeavy = true;
      } else if (e.cycle % 2 === 0) {
        e.intent = 'shoot';
        e.intentDamage = e.baseDamage;
      } else {
        e.intent = 'idle';
        e.intentDamage = 0;
      }
      continue;
    }

    if (e.kind === 'champion') {
      // R5: Plague Sovereign cycles 4 named signature attacks with unmistakable wind-ups:
      // 0: PLAGUE SWEEP (windup -> boss_sweep -> Defend!)
      // 1: WAR CALL-OUT (callout -> Echo!)
      // 2: CRUSHING SLAM (windup -> boss_slam -> Retreat!)
      // 3: SUMMON ADDS (boss_summon -> spawns 2 Thralls -> Volley!)
      // Plus at <= 38% HP: 3-call Finale Call-Out chain!
      if (dist > e.range) {
        e.intent = 'advance';
        e.intentDamage = 0;
        e.pendingAttack = null;
        continue;
      }

      // Finish an in-progress wind-up first!
      if (e.intent === 'windup' && e.pendingAttack === 'boss_sweep') {
        e.intent = 'boss_sweep';
        e.intentDamage = e.baseDamage;
        e.pendingAttack = null;
        e.bossPatternStep = (e.bossPatternStep + 1) % 4;
        hasDefendOnlyHeavy = true;
        continue;
      }
      if (e.intent === 'windup' && e.pendingAttack === 'boss_slam') {
        e.intent = 'boss_slam';
        e.intentDamage = e.baseDamage + 4;
        e.pendingAttack = null;
        e.bossPatternStep = (e.bossPatternStep + 1) % 4;
        hasRetreatOnlyHeavy = true;
        continue;
      }

      // Trigger 3-call Finale once at <= 38% HP!
      if (allowCallout && !calloutReq && !e.finaleTriggered && e.hp <= e.maxHp * 0.38) {
        e.finaleTriggered = true;
        const pat = pickCalloutPattern(seed + callBarIndex);
        e.intent = 'callout';
        e.intentDamage = 52;
        e.calloutPattern = pat;
        e.pendingAttack = null;
        calloutReq = { enemy: e, pattern: pat, damage: 52, isFinale: true };
        hasCalloutHeavy = true;
        continue;
      }

      const step = e.bossPatternStep % 4;
      if (step === 0) {
        e.intent = 'windup';
        e.pendingAttack = 'boss_sweep';
        e.intentDamage = 0;
      } else if (step === 1) {
        if (allowCallout && !calloutReq) {
          const pat = pickCalloutPattern(seed + e.id * 31 + callBarIndex);
          e.intent = 'callout';
          e.intentDamage = 52;
          e.calloutPattern = pat;
          e.pendingAttack = null;
          calloutReq = { enemy: e, pattern: pat, damage: 52, isFinale: false };
          hasCalloutHeavy = true;
          e.bossPatternStep = 2;
        } else {
          // Callout unavailable this bar -> move straight to Slam wind-up!
          e.intent = 'windup';
          e.pendingAttack = 'boss_slam';
          e.intentDamage = 0;
        }
      } else if (step === 2) {
        e.intent = 'windup';
        e.pendingAttack = 'boss_slam';
        e.intentDamage = 0;
      } else {
        e.intent = 'boss_summon';
        e.intentDamage = 0;
        e.pendingAttack = null;
        e.bossPatternStep = 0;
      }
    }
  }

  return calloutReq;
}

/**
 * R5 Item 20 helper: verifies no two heavy telegraphs with conflicting answers land on the same bar.
 * Returns a human-readable conflict description, or `null` if clean.
 */
export function findConflictingHeavyTelegraphs(battle: BattleState): string | null {
  let defendOnly = false;
  let retreatOnly = false;
  let defendOrRetreat = false;
  let callout = false;

  for (const e of livingEnemies(battle)) {
    const dist = e.pos - battle.warbandPos;
    if (dist > VISIBLE_BANDS) continue;
    if (e.intent === 'boss_sweep') defendOnly = true;
    else if (e.intent === 'boss_slam' || e.intent === 'mortar_blast') retreatOnly = true;
    else if (e.intent === 'swing' && dist <= 1) defendOrRetreat = true;
    else if (e.intent === 'callout' || e.intent === 'silence_callout') callout = true;
  }

  if (defendOnly && retreatOnly) {
    return 'Conflicting heavy telegraphs: Defend-only Sweep and Retreat-only Slam/Mortar on same bar';
  }
  if (callout && (defendOnly || retreatOnly || defendOrRetreat)) {
    return 'Conflicting heavy telegraphs: Call-Out colliding with heavy strike on same bar';
  }
  return null;
}

export interface IncomingThreat {
  readonly totalDamage: number;
  readonly swingDamage: number;
  readonly sweepDamage: number;
  readonly slamDamage: number;
  readonly blastDamage: number;
  readonly hasHeavySwing: boolean;
  readonly hasWindup: boolean;
  /** True when a Defend-specific heavy (boss_sweep) lands next bar. */
  readonly needsDefend: boolean;
  /** True when a Retreat-only heavy (mortar_blast or boss_slam) lands next bar. */
  readonly needsRetreat: boolean;
  /** True when summoned Champion adds are alive on the field (Volley target). */
  readonly hasSummonedAdds: boolean;
}

/** R2/R5: Single source of truth for total telegraphed damage & required answer next bar. */
export function getIncomingThreat(battle: BattleState): IncomingThreat {
  let totalDamage = 0;
  let swingDamage = 0;
  let sweepDamage = 0;
  let slamDamage = 0;
  let blastDamage = 0;
  let hasHeavySwing = false;
  let hasWindup = false;
  let needsDefend = false;
  let needsRetreat = false;
  let hasSummonedAdds = false;
  const suddenMul = battle.suddenDeath ? 1.3 : 1;
  for (const e of livingEnemies(battle)) {
    const dist = e.pos - battle.warbandPos;
    if (e.isSummoned && dist <= VISIBLE_BANDS) {
      hasSummonedAdds = true;
    }
    if (e.intent === 'windup' && dist <= Math.max(1, e.range)) {
      hasWindup = true;
    } else if (e.intent === 'swing' && dist <= 1 && e.intentDamage > 0) {
      const dmg = Math.round(e.intentDamage * suddenMul);
      totalDamage += dmg;
      swingDamage += dmg;
      hasHeavySwing = true;
    } else if (e.intent === 'boss_sweep' && dist <= 4 && e.intentDamage > 0) {
      const dmg = Math.round(e.intentDamage * suddenMul);
      totalDamage += dmg;
      sweepDamage += dmg;
      hasHeavySwing = true;
      needsDefend = true;
    } else if (e.intent === 'boss_slam' && dist <= 4 && e.intentDamage > 0) {
      const dmg = Math.round(e.intentDamage * suddenMul);
      totalDamage += dmg;
      slamDamage += dmg;
      hasHeavySwing = true;
      needsRetreat = true;
    } else if (e.intent === 'mortar_blast' && dist <= e.range && e.intentDamage > 0) {
      const dmg = Math.round(e.intentDamage * suddenMul);
      totalDamage += dmg;
      blastDamage += dmg;
      hasHeavySwing = true;
      needsRetreat = true;
    } else if (e.intent === 'shoot' && dist <= e.range && e.intentDamage > 0) {
      totalDamage += Math.round(e.intentDamage * suddenMul);
    }
  }
  return {
    totalDamage,
    swingDamage,
    sweepDamage,
    slamDamage,
    blastDamage,
    hasHeavySwing,
    hasWindup,
    needsDefend,
    needsRetreat,
    hasSummonedAdds,
  };
}

export interface ResolveBarEvents {
  readonly warbandMoved: number;
  readonly damageDealt: number;
  readonly damageTaken: number;
  readonly damageBlocked: number;
  readonly damageReflected: number;
  readonly blockedSwing: number;
  readonly dodgedSwing: number;
  readonly dodgedBlast: number;
  readonly shieldShattered: boolean;
  readonly bossSummonedCount: number;
  readonly staggeredAttackers: number;
  readonly miracleTriggered: MiracleKind | null;
  readonly chargedAction: 'assault' | 'parry' | null;
  readonly moraleHealed: number;
  readonly killedEnemyIds: number[];
  readonly fallenUnitClasses: UnitClassId[];
  readonly freedCell: BattleCell | null;
  readonly comboTriggered: string | null;
}

/**
 * Resolves both the warband's recognized command (or stall) AND all telegraphed enemy
 * actions together on Beat 3 of the Response bar.
 */
export function resolveResponseBar(
  battle: BattleState,
  responseBarIndex: number,
  command: CommandId | null,
  potency: number,
  allPerfect: boolean,
  fever: boolean,
  commandHistory: readonly CommandId[],
  mods: BattleModifiers,
  skipEnemyAttacks = false,
): ResolveBarEvents {
  battle.resolvedResponseBar = responseBarIndex;
  battle.activeOrder = command;
  battle.activeOrderPotency = potency;
  battle.stalledThisBar = command === null;
  battle.defendingThisBar = command === 'defend';
  battle.exposedThisBar = false;

  let warbandMoved = 0;
  let damageDealt = 0;
  let damageTaken = 0;
  let damageBlocked = 0;
  let damageReflected = 0;
  let blockedSwing = 0;
  let dodgedSwing = 0;
  let dodgedBlast = 0;
  let shieldShattered = false;
  let bossSummonedCount = 0;
  let staggeredAttackers = 0;
  let miracleTriggered: MiracleKind | null = null;
  let chargedAction: 'assault' | 'parry' | null = null;
  let moraleHealed = 0;
  const killedEnemyIds: number[] = [];
  const fallenUnitClasses: UnitClassId[] = [];
  let freedCell: BattleCell | null = null;
  let comboTriggered: string | null = null;

  const squad = getSquadStats(battle, mods);
  const gear = mods.classGear ?? ZERO_CLASS_GEAR;
  const fireDuration = 2 + gear.burnas;

  /** Routes incoming enemy damage to front-most living units, then Flag-Bearer! */
  const applyDamageToFormation = (rawIncoming: number, isHeavyArea: boolean): number => {
    if (rawIncoming <= 0) return 0;
    const shieldsUp = hasLivingShields(battle);
    // Losing your shields exposes the fragile middle/backline to +45% damage!
    const effective = Math.max(1, Math.round(rawIncoming * (shieldsUp ? 1.0 : 1.45)));
    let remaining = effective;
    const aliveU = livingUnits(battle).sort((a, b) => a.row - b.row);

    // Front row absorbs frontal hits first; heavy swings spill across rows.
    for (const u of aliveU) {
      if (remaining <= 0) break;
      const share = isHeavyArea ? Math.min(remaining, Math.ceil(effective * 0.65)) : remaining;
      const dealt = Math.min(u.hp, share);
      u.hp = Math.max(0, u.hp - dealt);
      u.hitFlash = 0.28;
      remaining -= dealt;
      if (u.hp === 0) {
        u.alive = false;
        battle.fallenUnits += 1;
        fallenUnitClasses.push(u.unitClass);
      }
    }

    // Flag-Bearer at the rear takes 90% shock behind shields, or 100% directly once shields fall!
    const flagHit = Math.max(remaining, Math.round(effective * (shieldsUp ? 0.9 : 1.0)));
    battle.morale = Math.max(0, battle.morale - flagHit);
    return effective;
  };

  const hitEnemy = (
    e: BattleEnemy,
    raw: number,
    opts?: {
      readonly source?: 'frontal' | 'volley' | 'fire' | 'reflect';
      readonly charged?: boolean;
    },
  ): void => {
    if (e.hp <= 0 || raw <= 0) return;
    let effectiveRaw = raw;
    // R5: Iron Shield-Bearer blocks 75% of normal frontal Attack — answered by Volley or Charged Assault!
    if (e.kind === 'shield_bearer' && e.staggerBars <= 0) {
      if (opts?.charged) {
        e.staggerBars = Math.max(e.staggerBars, 1);
        shieldShattered = true;
      } else if (opts?.source === 'frontal') {
        effectiveRaw = Math.max(2, Math.round(raw * 0.35));
      }
    }
    const staggerMul = e.staggerBars > 0 ? 1.5 : 1;
    const dmg = Math.max(1, Math.round(effectiveRaw * staggerMul));
    e.hp = Math.max(0, e.hp - dmg);
    e.hitFlash = 0.22;
    damageDealt += dmg;
    if (e.hp === 0) {
      killedEnemyIds.push(e.id);
      battle.enemiesDefeated += 1;
    }
  };

  const tryDamageCells = (dmg: number, maxRange: number): void => {
    for (const c of battle.cells) {
      if (c.freed) continue;
      const dist = c.pos - battle.warbandPos;
      if (dist >= 0 && dist <= maxRange) {
        c.hp = Math.max(0, c.hp - dmg);
        if (c.hp === 0) {
          c.freed = true;
          freedCell = c;
          if (!battle.knownCommands.includes(c.teachesCommand)) {
            battle.knownCommands.push(c.teachesCommand);
          }
          battle.squad.push(c.grantsUnit);
          const nextUnitId = battle.units.reduce((mx, u) => Math.max(mx, u.id), 1000) + 1;
          battle.units.push(makeWarbandUnit(nextUnitId, c.grantsUnit, gear[c.grantsUnit] ?? 0));
          battle.units.sort((a, b) => a.row - b.row);
          const heal = 12;
          battle.morale = Math.min(battle.maxMorale, battle.morale + heal);
          for (const u of livingUnits(battle)) {
            u.hp = Math.min(u.maxHp, u.hp + 10);
          }
          moraleHealed += heal;
        }
      }
    }
  };

  // Combo capstone detection
  const prevCommand =
    commandHistory.length >= 2 ? commandHistory[commandHistory.length - 2] : undefined;
  const prevThree = commandHistory.length >= 4 ? commandHistory.slice(-4, -1) : [];
  const isCounterStrike =
    mods.counterStrike > 0 && command === 'attack' && prevCommand === 'defend';
  const isMomentumCharge =
    mods.momentum > 0 &&
    command === 'attack' &&
    prevThree.length === 3 &&
    prevThree.every((c) => c === 'march');

  // Tick active Miracle weather duration (storm extends ranged reach +2 and disrupts enemy fire!)
  const stormBonusRange = battle.activeMiracle?.kind === 'storm' ? 2 : 0;
  if (battle.activeMiracle) {
    battle.activeMiracle.barsLeft -= 1;
    if (battle.activeMiracle.barsLeft <= 0) battle.activeMiracle = null;
  }

  // 1. Execute Warband Command
  if (command === 'march') {
    battle.chargedReady = false;
    // R1: March is brisk traversal between encounters (2 bands normal, 3 in Fever, 1 Heavy-Footed).
    const steps = mods.heavyMarch ? 1 : fever ? 3 : 2;
    for (let s = 0; s < steps; s++) {
      if (hasContactBlocker(battle)) break;
      if (battle.warbandPos < battle.stageGoalPos) {
        if (mods.scorchedMarch > 0 || squad.hasBurnas) {
          battle.fireBands.push({ pos: battle.warbandPos, barsLeft: fireDuration });
        }
        battle.warbandPos += 1;
        warbandMoved += 1;
      }
    }
  } else if (command === 'retreat') {
    battle.chargedReady = false;
    if (battle.warbandPos > 0) {
      battle.warbandPos -= 1;
      warbandMoved -= 1;
    }
  } else if (command === 'charge') {
    // R4 (Patapon rule): Charge does NOT attack on its own — it powers up the VERY NEXT Attack or Defend!
    battle.chargedReady = true;
    comboTriggered = 'CHARGED! NEXT ORDER ×2!';
  } else if (command === 'attack') {
    const isChargedAssault = battle.chargedReady || isMomentumCharge;
    battle.chargedReady = false;
    if (isChargedAssault) chargedAction = 'assault';
    if (isMomentumCharge) comboTriggered = 'MOMENTUM CHARGE!!';
    else if (isCounterStrike) comboTriggered = 'COUNTER-STRIKE ×2!!';
    else if (isChargedAssault) comboTriggered = 'CHARGED ASSAULT!!';

    const aheadEnemies = livingEnemies(battle)
      .filter((e) => e.pos >= battle.warbandPos)
      .sort((a, b) => a.pos - b.pos);
    const aheadCells = battle.cells
      .filter((c) => !c.freed && c.pos >= battle.warbandPos)
      .sort((a, b) => a.pos - b.pos);
    const nearestEnemyDist = aheadEnemies[0] ? aheadEnemies[0].pos - battle.warbandPos : Infinity;
    const nearestCellDist = aheadCells[0] ? aheadCells[0].pos - battle.warbandPos : Infinity;
    const nearestTargetDist = Math.min(nearestEnemyDist, nearestCellDist);

    const hasFrontline = squad.shieldCount > 0 || squad.burnaCount > 0;
    const hasSpears = squad.spearCount > 0;
    const desiredRange = hasFrontline
      ? 1
      : hasSpears
        ? 2 + stormBonusRange
        : squad.rangedMaxBand + stormBonusRange;
    const maxCloseSteps = isChargedAssault ? 3 : nearestTargetDist <= 5 ? 2 : 0;
    const stepsNeeded =
      nearestTargetDist > desiredRange && Number.isFinite(nearestTargetDist)
        ? Math.min(maxCloseSteps, nearestTargetDist - desiredRange)
        : 0;

    for (let s = 0; s < stepsNeeded; s++) {
      if (hasContactBlocker(battle)) break;
      if (battle.warbandPos < battle.stageGoalPos) {
        if (mods.scorchedMarch > 0 || squad.hasBurnas) {
          battle.fireBands.push({ pos: battle.warbandPos, barsLeft: fireDuration });
        }
        battle.warbandPos += 1;
        warbandMoved += 1;
      }
    }

    const strikes = isCounterStrike ? 2 : 1;
    const chargeMul = isChargedAssault ? (mods.starterPerk === 'flank_charge' ? 2.25 : 2.0) : 1;

    for (let st = 0; st < strikes; st++) {
      // Class 1: Shield Boyz, Burnas & Warboss strike at contact (band 0..1)
      const inContact = livingEnemies(battle)
        .filter((e) => e.pos - battle.warbandPos <= 1 && e.pos - battle.warbandPos >= 0)
        .sort((a, b) => a.pos - b.pos);
      if (inContact.length > 0 && squad.meleeDmg > 0) {
        const meleeDmg = squad.meleeDmg * potency * chargeMul;
        const hitOpts = { source: 'frontal' as const, charged: isChargedAssault };
        if (mods.cleaveAttack > 0 || squad.burnaCount > 0 || isChargedAssault) {
          for (const e of inContact) hitEnemy(e, meleeDmg, hitOpts);
        } else {
          const front = inContact[0];
          if (front) hitEnemy(front, meleeDmg, hitOpts);
        }
        // Fever Burnas engulf 2 bands ahead in flames!
        if (squad.burnaCount > 0) {
          battle.fireBands.push({ pos: battle.warbandPos + 1, barsLeft: fireDuration });
          if (fever) battle.fireBands.push({ pos: battle.warbandPos + 2, barsLeft: fireDuration });
        }
        // Fever Shield Boyz bash-stagger front contact foe on Charged Assault!
        if (
          fever &&
          isChargedAssault &&
          squad.shieldCount > 0 &&
          inContact[0] &&
          inContact[0].hp > 0
        ) {
          inContact[0].staggerBars = Math.max(inContact[0].staggerBars, 1);
        }
      }

      // Class 2: Spear Boyz throw from range 1..2 (+1 with Long-Haft gear, +storm) — IN FEVER THEY THROW TWICE!
      if (squad.spearDmg > 0) {
        const spearReach = 2 + (gear.boyz >= 1 ? 1 : 0) + stormBonusRange;
        const spearTargets = livingEnemies(battle)
          .filter((e) => e.pos - battle.warbandPos >= 0 && e.pos - battle.warbandPos <= spearReach)
          .sort((a, b) => a.pos - b.pos);
        const throws = fever ? 2 : 1;
        const perThrowDmg = (fever ? squad.spearDmg * 0.65 : squad.spearDmg) * potency * chargeMul;
        for (let t = 0; t < throws; t++) {
          const target = spearTargets[Math.min(t, spearTargets.length - 1)];
          if (target && target.hp > 0) {
            hitEnemy(target, perThrowDmg, { source: 'frontal', charged: isChargedAssault });
          }
        }
      }

      // Class 3: Loota Gunners fire from range 1..4 (+storm) — IN FEVER THEY FIRE BURSTS!
      if (squad.rangedDmg > 0) {
        const lootaReach = 4 + stormBonusRange;
        const rangedTargets = livingEnemies(battle)
          .filter((e) => e.pos - battle.warbandPos >= 1 && e.pos - battle.warbandPos <= lootaReach)
          .sort((a, b) => a.pos - b.pos);
        const bursts = fever ? 2 : 1;
        const perBurstDmg =
          (fever ? squad.rangedDmg * 0.65 : squad.rangedDmg) * potency * chargeMul;
        for (let bIdx = 0; bIdx < bursts; bIdx++) {
          const target = rangedTargets[bIdx] ?? rangedTargets[0];
          if (target && target.hp > 0) {
            hitEnemy(target, perBurstDmg, { source: 'frontal', charged: isChargedAssault });
          }
        }
      }

      const cellReach = (squad.lootaCount > 0 ? 3 : squad.spearCount > 0 ? 2 : 1) + stormBonusRange;
      tryDamageCells(
        Math.round(
          (squad.meleeDmg + squad.spearDmg * 0.6 + squad.rangedDmg * 0.5) * potency * chargeMul,
        ),
        cellReach,
      );
    }
  } else if (command === 'volley') {
    const isChargedVolley = battle.chargedReady;
    battle.chargedReady = false;
    if (isChargedVolley) {
      chargedAction = 'assault';
      comboTriggered = 'CHARGED VOLLEY!!';
    }
    const maxBand = 4 + mods.longVolley + (gear.lootas >= 1 ? 1 : 0) + stormBonusRange;
    const baseVolley =
      (12 +
        (mods.starterPerk === 'volley_mek' ? 6 : 0) +
        squad.rangedDmg * 0.8 +
        squad.spearDmg * 0.35) *
      potency *
      (isChargedVolley ? 1.85 : 1);
    const targets = livingEnemies(battle)
      .filter((e) => e.pos - battle.warbandPos >= 1 && e.pos - battle.warbandPos <= maxBand)
      .sort((a, b) => a.pos - b.pos);
    // In Fever, Loota Volley sprays 3 targets instead of 2!
    // Volley arcs OVER shields & prioritizes summoned Champion adds + Shield-bearers!
    const maxTargets = fever ? 3 : 2;
    const volleyTargets = [...targets].sort(
      (a, b) =>
        (b.isSummoned ? 1 : 0) - (a.isSummoned ? 1 : 0) ||
        (b.kind === 'shield_bearer' ? 1 : 0) - (a.kind === 'shield_bearer' ? 1 : 0) ||
        a.pos - b.pos,
    );
    for (const t of volleyTargets.slice(0, maxTargets)) {
      hitEnemy(t, baseVolley, { source: 'volley', charged: isChargedVolley });
    }
    tryDamageCells(Math.round(baseVolley * 0.7), maxBand);
  } else if (command === 'rally') {
    battle.chargedReady = false;
    const heal = Math.round((12 + mods.warSong * 5) * potency);
    battle.morale = Math.min(battle.maxMorale, battle.morale + heal);
    for (const u of livingUnits(battle)) {
      u.hp = Math.min(u.maxHp, u.hp + Math.round(heal * 0.9));
    }
    moraleHealed += heal;
  } else if (command === 'war_call') {
    battle.chargedReady = false;
    // R4 (Patapon Miracle): utility battlefield effect chosen by leading boon family — NOT a damage nuke!
    const kind: MiracleKind = mods.miracleKind ?? 'quake';
    miracleTriggered = kind;
    if (kind === 'quake') {
      // Quake: topples all visible Barricades immediately & staggers grounded Brutes!
      battle.activeMiracle = { kind: 'quake', barsLeft: 2 };
      for (const e of livingEnemies(battle)) {
        const dist = e.pos - battle.warbandPos;
        if (dist < 0 || dist > VISIBLE_BANDS) continue;
        if (e.kind === 'barricade') {
          hitEnemy(e, e.hp);
        } else if (e.kind === 'brute' || e.kind === 'trooper') {
          e.staggerBars = Math.max(e.staggerBars, 2);
        }
      }
      comboTriggered = 'MIRACLE: QUAKE!!';
    } else if (kind === 'storm') {
      // Storm: extends ranged reach +2 bands & disrupts enemy ranged fire for 4 bars!
      battle.activeMiracle = { kind: 'storm', barsLeft: 4 };
      comboTriggered = 'MIRACLE: STORM!!';
    } else if (kind === 'blood_rain') {
      // Blood-Rain: heals all living units + Flag-Bearer and revives 1 fallen Orc!
      battle.activeMiracle = { kind: 'blood_rain', barsLeft: 3 };
      const flagHeal = 22;
      battle.morale = Math.min(battle.maxMorale, battle.morale + flagHeal);
      moraleHealed += flagHeal;
      for (const u of livingUnits(battle)) {
        u.hp = Math.min(u.maxHp, u.hp + 18);
      }
      const fallen = battle.units.find((u) => !u.alive || u.hp <= 0);
      if (fallen) {
        fallen.alive = true;
        fallen.hp = Math.round(fallen.maxHp * 0.75);
        battle.fallenUnits = Math.max(0, battle.fallenUnits - 1);
      }
      comboTriggered = 'MIRACLE: BLOOD-RAIN!!';
    } else {
      // Thunder: staggers EVERY visible enemy for 2 bars!
      battle.activeMiracle = { kind: 'thunder', barsLeft: 2 };
      for (const e of livingEnemies(battle)) {
        const dist = e.pos - battle.warbandPos;
        if (dist >= 0 && dist <= VISIBLE_BANDS) {
          e.staggerBars = Math.max(e.staggerBars, 2);
        }
      }
      comboTriggered = 'MIRACLE: THUNDER!!';
    }
  }

  // Burn enemies standing on Scorched March / Burna fire bands!
  for (let i = battle.fireBands.length - 1; i >= 0; i--) {
    const fb = battle.fireBands[i];
    if (!fb) continue;
    for (const e of livingEnemies(battle)) {
      if (e.pos === fb.pos || e.pos === fb.pos + 1) {
        hitEnemy(e, 7 + mods.scorchedMarch * 3);
      }
    }
    fb.barsLeft -= 1;
    if (fb.barsLeft <= 0) battle.fireBands.splice(i, 1);
  }

  // Consume charged state if Defending -> CHARGED PARRY!
  const isChargedParry = command === 'defend' && battle.chargedReady;
  if (command === 'defend') {
    battle.chargedReady = false;
    if (isChargedParry) {
      chargedAction = 'parry';
      comboTriggered = 'CHARGED PARRY!!';
    }
  }

  // 2. Resolve Living Enemy Telegraphed Actions
  const stormRangedPenalty = battle.activeMiracle?.kind === 'storm' ? 0.7 : 1;
  const newlySummoned: BattleEnemy[] = [];
  for (const e of livingEnemies(battle)) {
    if (e.staggerBars > 0) {
      e.staggerBars -= 1;
      e.cycle += 1;
      continue;
    }

    const dist = e.pos - battle.warbandPos;
    if (e.intent === 'advance') {
      if (dist > 1) {
        e.pos -= 1;
      }
    } else if (!skipEnemyAttacks && e.intent === 'boss_summon') {
      // R5 Champion Summon: spawns up to 2 Plague Thralls around the Sovereign (answered by Volley!).
      const existingAdds = livingEnemies(battle).filter((x) => x.kind !== 'champion').length;
      const slots = Math.max(0, 3 - existingAdds);
      const count = Math.min(2, slots);
      let nextEid = battle.enemies.reduce((mx, x) => Math.max(mx, x.id), 5000) + 1;
      for (let s = 0; s < count; s++) {
        const spawnPos = Math.min(
          battle.stageGoalPos,
          Math.max(battle.warbandPos + 1, e.pos + (s === 0 ? -1 : 1)),
        );
        newlySummoned.push(makeEnemy(nextEid++, 'trooper', spawnPos, 0.7, true));
        bossSummonedCount += 1;
      }
    } else if (!skipEnemyAttacks && (e.intent === 'mortar_blast' || e.intent === 'boss_slam')) {
      // R5 Retreat-only heavy attacks: Retreat dodges 100%; Defend only partially mitigates overhead/quake blast!
      const incoming = Math.round(e.intentDamage * (battle.suddenDeath ? 1.3 : 1));
      if (incoming > 0) {
        if (command === 'retreat') {
          dodgedBlast += incoming;
          dodgedSwing += incoming;
        } else if (command === 'defend') {
          const baseBlock = e.intent === 'mortar_blast' ? 0.55 : 0.45;
          const blocked = Math.round(incoming * (isChargedParry ? baseBlock + 0.15 : baseBlock));
          const net = Math.max(1, incoming - blocked);
          damageBlocked += blocked;
          damageTaken += applyDamageToFormation(net, true);
        } else {
          damageTaken += applyDamageToFormation(incoming, true);
        }
      }
    } else if (!skipEnemyAttacks && e.intent === 'boss_sweep') {
      // R5 Champion Sweep: wide cleave (bands 0..4) — Retreat does NOT dodge; Defend blocks cleanly & staggers!
      const incoming = Math.round(e.intentDamage * (battle.suddenDeath ? 1.3 : 1));
      if (dist <= 4 && incoming > 0) {
        if (command === 'defend') {
          const perfectBlock = isChargedParry || squad.shieldCount > 0 ? 1.0 : 0.9;
          const blockFrac =
            isChargedParry || allPerfect
              ? perfectBlock
              : squad.defendBlockFrac * Math.min(1, potency + 0.15);
          const blocked = Math.round(incoming * Math.min(1, blockFrac));
          const net = Math.max(0, incoming - blocked);
          damageBlocked += blocked;
          blockedSwing += blocked;
          if (net > 0) {
            damageTaken += applyDamageToFormation(net, true);
          }
          if (isChargedParry) {
            e.staggerBars = Math.max(e.staggerBars, 2);
            staggeredAttackers += 1;
            hitEnemy(e, Math.round(blocked * 0.45), { source: 'reflect' });
          } else if (allPerfect) {
            e.staggerBars = Math.max(e.staggerBars, 1);
            staggeredAttackers += 1;
          }
          const shieldGearReflect =
            allPerfect && squad.shieldCount > 0 && gear.shield_boyz > 0
              ? 0.15 * gear.shield_boyz
              : 0;
          if ((mods.spikedShields > 0 || shieldGearReflect > 0) && blocked > 0) {
            const refFrac =
              (mods.spikedShields > 0 ? 0.6 + mods.spikedShields * 0.4 : 0) + shieldGearReflect;
            const refDmg = Math.round(blocked * refFrac);
            hitEnemy(e, refDmg, { source: 'reflect' });
            damageReflected += refDmg;
          }
        } else {
          damageTaken += applyDamageToFormation(incoming, true);
        }
      }
    } else if (!skipEnemyAttacks && (e.intent === 'shoot' || e.intent === 'swing')) {
      // Swings require contact (Retreat cleanly dodges a Brute swing!)
      const inRange = e.intent === 'swing' ? dist <= 1 : dist <= e.range;
      if (e.intent === 'swing' && !inRange && command === 'retreat' && e.intentDamage > 0) {
        dodgedSwing += Math.round(e.intentDamage * (battle.suddenDeath ? 1.3 : 1));
      } else if (inRange && e.intentDamage > 0) {
        const exposedMul = battle.exposedThisBar ? 1.35 : 1;
        const suddenMul = battle.suddenDeath ? 1.3 : 1;
        const weatherMul = e.intent === 'shoot' ? stormRangedPenalty : 1;
        const incoming = Math.round(e.intentDamage * exposedMul * suddenMul * weatherMul);
        if (command === 'defend') {
          const perfectBlock = isChargedParry || squad.shieldCount > 0 ? 1.0 : 0.85;
          const blockFrac =
            isChargedParry || allPerfect
              ? perfectBlock
              : squad.defendBlockFrac * Math.min(1, potency + 0.15);
          const blocked = Math.round(incoming * Math.min(1, blockFrac));
          const net = Math.max(0, incoming - blocked);
          damageBlocked += blocked;
          if (e.intent === 'swing') blockedSwing += blocked;
          if (net > 0) {
            damageTaken += applyDamageToFormation(net, e.intent === 'swing');
          }
          // R4: Perfect Defend staggers the attacker (1.5× bonus dmg next Attack!); Charged Parry staggers for 2 bars + counter-shock!
          if (isChargedParry) {
            e.staggerBars = Math.max(e.staggerBars, 2);
            staggeredAttackers += 1;
            hitEnemy(e, Math.round(blocked * 0.45), { source: 'reflect' });
          } else if (allPerfect) {
            e.staggerBars = Math.max(e.staggerBars, 1);
            staggeredAttackers += 1;
          }
          const shieldGearReflect =
            allPerfect && squad.shieldCount > 0 && gear.shield_boyz > 0
              ? 0.15 * gear.shield_boyz
              : 0;
          if ((mods.spikedShields > 0 || shieldGearReflect > 0) && blocked > 0) {
            const refFrac =
              (mods.spikedShields > 0 ? 0.6 + mods.spikedShields * 0.4 : 0) + shieldGearReflect;
            const refDmg = Math.round(blocked * refFrac);
            hitEnemy(e, refDmg, { source: 'reflect' });
            damageReflected += refDmg;
          }
        } else {
          damageTaken += applyDamageToFormation(incoming, e.intent === 'swing');
        }
      }
    }
    e.cycle += 1;
  }
  if (newlySummoned.length > 0) {
    battle.enemies.push(...newlySummoned);
  }

  return {
    warbandMoved,
    damageDealt,
    damageTaken,
    damageBlocked,
    damageReflected,
    blockedSwing,
    dodgedSwing,
    dodgedBlast,
    shieldShattered,
    bossSummonedCount,
    staggeredAttackers,
    miracleTriggered,
    chargedAction,
    moraleHealed,
    killedEnemyIds,
    fallenUnitClasses,
    freedCell,
    comboTriggered,
  };
}

export function findEncounterAtPos(
  stage: StageConfig,
  pos: number,
): { readonly index: number; readonly encounter: PlacedEncounter } | null {
  for (let i = 0; i < stage.encounters.length; i++) {
    const enc = stage.encounters[i];
    if (enc && pos >= enc.startPos - 2 && pos <= enc.endPos) {
      return { index: i, encounter: enc };
    }
  }
  return null;
}
