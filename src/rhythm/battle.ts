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
  CommandId,
  EnemyKind,
  PlacedEncounter,
  StageConfig,
  UnitClassId,
} from './types';

export const VISIBLE_BANDS = 8;
export const BASE_MORALE = 100;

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

function makeEnemy(id: number, kind: EnemyKind, pos: number, hpMul = 1): BattleEnemy {
  const specs: Record<EnemyKind, { name: string; hp: number; range: number; damage: number }> = {
    trooper: { name: 'Rival Trooper', hp: 32, range: 2, damage: 24 },
    gunner: { name: 'Rival Gunner', hp: 30, range: 4, damage: 26 },
    brute: { name: 'Siege Brute', hp: 62, range: 1, damage: 55 },
    barricade: { name: 'Iron Barricade', hp: 36, range: 0, damage: 0 },
    elite: { name: 'War-Caller Elite', hp: 74, range: 3, damage: 28 },
    champion: { name: 'Plague Sovereign', hp: 185, range: 3, damage: 58 },
  };
  const s = specs[kind];
  const maxHp = Math.max(10, Math.round(s.hp * hpMul));
  return {
    id,
    kind,
    name: s.name,
    pos,
    hp: maxHp,
    maxHp,
    range: s.range,
    baseDamage: s.damage,
    intent: 'idle',
    intentDamage: 0,
    cycle: 0,
    staggerBars: 0,
    hitFlash: 0,
    calloutPattern: null,
    finaleTriggered: false,
  };
}

export function createBattleState(
  stage: StageConfig,
  squad: readonly UnitClassId[],
  knownCommands: readonly CommandId[],
  morale: number,
  maxMorale: number,
  nextIdRef: { nextId: number },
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

  return {
    warbandPos: 0,
    warbandVisualPos: 0,
    stageGoalPos: stage.stageGoalPos,
    morale: Math.min(maxMorale, morale),
    maxMorale,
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
  readonly rangedDmg: number;
  readonly rangedMaxBand: number;
  readonly defendBlockFrac: number;
  readonly hasBurnas: boolean;
} {
  let boyz = 0;
  let shields = 0;
  let lootas = 0;
  let burnas = 0;
  for (const u of battle.squad) {
    if (u === 'boyz') boyz += 1;
    else if (u === 'shield_boyz') shields += 1;
    else if (u === 'lootas') lootas += 1;
    else if (u === 'burnas') burnas += 1;
  }
  const perkMelee = mods.starterPerk === 'cleave_power' ? 6 : 0;
  const perkRanged = mods.starterPerk === 'volley_mek' ? 5 : 0;
  return {
    meleeDmg: 16 + boyz * 5 + shields * 2 + burnas * 4 + perkMelee,
    rangedDmg: lootas > 0 ? 9 + lootas * 5 + perkRanged : 0,
    rangedMaxBand: lootas > 0 ? 3 : 1,
    defendBlockFrac: Math.min(1, 0.85 + shields * 0.12),
    hasBurnas: burnas > 0,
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
  const sorted = livingEnemies(battle).sort((a, b) => a.pos - b.pos);

  for (const e of sorted) {
    const dist = e.pos - battle.warbandPos;
    e.calloutPattern = null;

    // Enemies far ahead stay idle until within engagement visibility (band <= 7),
    // except troopers/brutes within 8 bands march forward so idle players get routed!
    if (dist > VISIBLE_BANDS) {
      if (
        e.kind === 'trooper' ||
        e.kind === 'brute' ||
        e.kind === 'elite' ||
        e.kind === 'champion'
      ) {
        e.intent = 'advance';
        e.intentDamage = 0;
      } else {
        e.intent = 'idle';
        e.intentDamage = 0;
      }
      continue;
    }

    if (e.staggerBars > 0) {
      e.intent = 'staggered';
      e.intentDamage = 0;
      continue;
    }

    if (e.kind === 'barricade') {
      e.intent = 'idle';
      e.intentDamage = 0;
      continue;
    }

    if (e.kind === 'trooper') {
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

    if (e.kind === 'gunner') {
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

    if (e.kind === 'brute') {
      if (dist > 1) {
        e.intent = 'advance';
        e.intentDamage = 0;
      } else if (e.intent === 'windup') {
        // Was winding up last cycle -> SWINGS HARD this bar!
        e.intent = 'swing';
        e.intentDamage = e.baseDamage;
      } else {
        e.intent = 'windup';
        e.intentDamage = 0;
      }
      continue;
    }

    if (e.kind === 'elite') {
      if (dist > e.range) {
        e.intent = 'advance';
        e.intentDamage = 0;
      } else if (allowCallout && !calloutReq && e.cycle % 3 === 1) {
        const pat = pickCalloutPattern(seed + e.id * 17 + callBarIndex);
        e.intent = 'callout';
        e.intentDamage = 46;
        e.calloutPattern = pat;
        calloutReq = { enemy: e, pattern: pat, damage: 46, isFinale: false };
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
      if (dist > e.range) {
        e.intent = 'advance';
        e.intentDamage = 0;
      } else if (allowCallout && !calloutReq && !e.finaleTriggered && e.hp <= e.maxHp * 0.38) {
        e.finaleTriggered = true;
        const pat = pickCalloutPattern(seed + callBarIndex);
        e.intent = 'callout';
        e.intentDamage = 52;
        e.calloutPattern = pat;
        calloutReq = { enemy: e, pattern: pat, damage: 52, isFinale: true };
      } else if (allowCallout && !calloutReq && e.cycle % 3 === 2) {
        const pat = pickCalloutPattern(seed + e.id * 31 + callBarIndex);
        e.intent = 'callout';
        e.intentDamage = 48;
        e.calloutPattern = pat;
        calloutReq = { enemy: e, pattern: pat, damage: 48, isFinale: false };
      } else if (e.intent === 'windup') {
        e.intent = 'swing';
        e.intentDamage = e.baseDamage;
      } else if (e.cycle % 2 === 0) {
        e.intent = 'windup';
        e.intentDamage = 0;
      } else {
        e.intent = 'shoot';
        e.intentDamage = 30;
      }
    }
  }

  return calloutReq;
}

export interface IncomingThreat {
  readonly totalDamage: number;
  readonly swingDamage: number;
  readonly hasHeavySwing: boolean;
  readonly hasWindup: boolean;
}

/** R2: Single source of truth for total telegraphed damage landing next bar. */
export function getIncomingThreat(battle: BattleState): IncomingThreat {
  let totalDamage = 0;
  let swingDamage = 0;
  let hasHeavySwing = false;
  let hasWindup = false;
  const suddenMul = battle.suddenDeath ? 1.3 : 1;
  for (const e of livingEnemies(battle)) {
    const dist = e.pos - battle.warbandPos;
    if (e.intent === 'windup' && dist <= Math.max(1, e.range)) {
      hasWindup = true;
    } else if (e.intent === 'swing' && dist <= 1 && e.intentDamage > 0) {
      const dmg = Math.round(e.intentDamage * suddenMul);
      totalDamage += dmg;
      swingDamage += dmg;
      hasHeavySwing = true;
    } else if (e.intent === 'shoot' && dist <= e.range && e.intentDamage > 0) {
      totalDamage += Math.round(e.intentDamage * suddenMul);
    }
  }
  return { totalDamage, swingDamage, hasHeavySwing, hasWindup };
}

export interface ResolveBarEvents {
  readonly warbandMoved: number;
  readonly damageDealt: number;
  readonly damageTaken: number;
  readonly damageBlocked: number;
  readonly damageReflected: number;
  readonly blockedSwing: number;
  readonly dodgedSwing: number;
  readonly moraleHealed: number;
  readonly killedEnemyIds: number[];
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
  battle.exposedThisBar = command === 'charge';

  let warbandMoved = 0;
  let damageDealt = 0;
  let damageTaken = 0;
  let damageBlocked = 0;
  let damageReflected = 0;
  let blockedSwing = 0;
  let dodgedSwing = 0;
  let moraleHealed = 0;
  const killedEnemyIds: number[] = [];
  let freedCell: BattleCell | null = null;
  let comboTriggered: string | null = null;

  const squad = getSquadStats(battle, mods);

  const hitEnemy = (e: BattleEnemy, raw: number): void => {
    if (e.hp <= 0 || raw <= 0) return;
    const staggerMul = e.staggerBars > 0 ? 1.5 : 1;
    const dmg = Math.max(1, Math.round(raw * staggerMul));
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
          const heal = 10;
          battle.morale = Math.min(battle.maxMorale, battle.morale + heal);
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

  // 1. Execute Warband Command
  if (command === 'march') {
    // R1: March is brisk traversal between encounters (2 bands normal, 3 in Fever, 1 Heavy-Footed).
    const steps = mods.heavyMarch ? 1 : fever ? 3 : 2;
    for (let s = 0; s < steps; s++) {
      if (hasContactBlocker(battle)) break;
      if (battle.warbandPos < battle.stageGoalPos) {
        if (mods.scorchedMarch > 0 || squad.hasBurnas) {
          battle.fireBands.push({ pos: battle.warbandPos, barsLeft: 2 });
        }
        battle.warbandPos += 1;
        warbandMoved += 1;
      }
    }
  } else if (command === 'retreat') {
    if (battle.warbandPos > 0) {
      battle.warbandPos -= 1;
      warbandMoved -= 1;
    }
  } else if (command === 'attack' || command === 'charge') {
    const isCharge = command === 'charge' || isMomentumCharge;
    if (isMomentumCharge) comboTriggered = 'MOMENTUM CHARGE!!';
    if (isCounterStrike) comboTriggered = 'COUNTER-STRIKE ×2!!';

    // R1 (Patapon rule): Attack closes melee classes to contact (up to 2 bands) while ranged
    // classes stop at their effective range — you never March just to step into melee!
    const aheadEnemies = livingEnemies(battle)
      .filter((e) => e.pos >= battle.warbandPos)
      .sort((a, b) => a.pos - b.pos);
    const aheadCells = battle.cells
      .filter((c) => !c.freed && c.pos >= battle.warbandPos)
      .sort((a, b) => a.pos - b.pos);
    const nearestEnemyDist = aheadEnemies[0] ? aheadEnemies[0].pos - battle.warbandPos : Infinity;
    const nearestCellDist = aheadCells[0] ? aheadCells[0].pos - battle.warbandPos : Infinity;
    const nearestTargetDist = Math.min(nearestEnemyDist, nearestCellDist);

    const isPureRanged = battle.squad.length > 0 && battle.squad.every((c) => c === 'lootas');
    const desiredRange = isPureRanged ? squad.rangedMaxBand : 1;
    const maxCloseSteps = isCharge ? 2 : nearestTargetDist <= 5 ? 2 : 0;
    const stepsNeeded =
      nearestTargetDist > desiredRange && Number.isFinite(nearestTargetDist)
        ? Math.min(maxCloseSteps, nearestTargetDist - desiredRange)
        : isCharge
          ? 2
          : 0;

    for (let s = 0; s < stepsNeeded; s++) {
      if (hasContactBlocker(battle)) break;
      if (battle.warbandPos < battle.stageGoalPos) {
        if (mods.scorchedMarch > 0 || squad.hasBurnas) {
          battle.fireBands.push({ pos: battle.warbandPos, barsLeft: 2 });
        }
        battle.warbandPos += 1;
        warbandMoved += 1;
      }
    }

    const strikes = isCounterStrike ? 2 : 1;
    const chargeMul = isCharge ? (mods.starterPerk === 'flank_charge' ? 1.65 : 1.45) : 1;

    for (let st = 0; st < strikes; st++) {
      const inContact = livingEnemies(battle)
        .filter((e) => e.pos - battle.warbandPos <= 1 && e.pos - battle.warbandPos >= 0)
        .sort((a, b) => a.pos - b.pos);

      if (inContact.length > 0 && !isPureRanged) {
        const meleeDmg = squad.meleeDmg * potency * chargeMul;
        if (mods.cleaveAttack > 0) {
          for (const e of inContact) hitEnemy(e, meleeDmg);
        } else {
          const front = inContact[0];
          if (front) hitEnemy(front, meleeDmg);
        }
      } else if (squad.rangedDmg > 0) {
        // Ranged Lootas stop at range and fire!
        const rangedTarget = livingEnemies(battle)
          .filter(
            (e) =>
              e.pos - battle.warbandPos >= 1 && e.pos - battle.warbandPos <= squad.rangedMaxBand,
          )
          .sort((a, b) => a.pos - b.pos)[0];
        if (rangedTarget) {
          hitEnemy(rangedTarget, squad.rangedDmg * potency * (isPureRanged ? 1.35 : 1));
        }
      }
      // Also smash adjacent caged Orc cells!
      tryDamageCells(Math.round(squad.meleeDmg * potency), isPureRanged ? squad.rangedMaxBand : 1);
    }
  } else if (command === 'volley') {
    const maxBand = 4 + mods.longVolley;
    const baseVolley =
      (16 + (mods.starterPerk === 'volley_mek' ? 6 : 0) + squad.rangedDmg * 0.6) * potency;
    const targets = livingEnemies(battle)
      .filter((e) => e.pos - battle.warbandPos >= 1 && e.pos - battle.warbandPos <= maxBand)
      .sort((a, b) => a.pos - b.pos);
    // Volley pierces up to 2 targets across range bands 1..4!
    for (const t of targets.slice(0, 2)) {
      hitEnemy(t, baseVolley);
    }
    tryDamageCells(Math.round(baseVolley * 0.7), maxBand);
  } else if (command === 'rally') {
    const heal = Math.round((10 + mods.warSong * 5) * potency);
    battle.morale = Math.min(battle.maxMorale, battle.morale + heal);
    moraleHealed += heal;
  } else if (command === 'war_call') {
    const nukeDmg = Math.round(36 * potency);
    for (const e of livingEnemies(battle)) {
      const dist = e.pos - battle.warbandPos;
      if (dist >= 0 && dist <= 6) {
        hitEnemy(e, nukeDmg);
        if (e.hp > 0 && (e.kind === 'elite' || e.kind === 'champion' || e.kind === 'brute')) {
          e.staggerBars = Math.max(e.staggerBars, 1);
        }
      }
    }
    tryDamageCells(nukeDmg, 4);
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

  // 2. Resolve Living Enemy Telegraphed Actions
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
    } else if (!skipEnemyAttacks && (e.intent === 'shoot' || e.intent === 'swing')) {
      // Swings require contact (Retreat cleanly dodges a Brute/Champion swing!)
      const inRange = e.intent === 'swing' ? dist <= 1 : dist <= e.range;
      if (e.intent === 'swing' && !inRange && command === 'retreat' && e.intentDamage > 0) {
        dodgedSwing += Math.round(e.intentDamage * (battle.suddenDeath ? 1.3 : 1));
      } else if (inRange && e.intentDamage > 0) {
        const exposedMul = battle.exposedThisBar ? 1.35 : 1;
        const suddenMul = battle.suddenDeath ? 1.3 : 1;
        const incoming = Math.round(e.intentDamage * exposedMul * suddenMul);
        if (command === 'defend') {
          const blockFrac = allPerfect ? 1.0 : squad.defendBlockFrac * Math.min(1, potency + 0.15);
          const blocked = Math.round(incoming * Math.min(1, blockFrac));
          const net = Math.max(0, incoming - blocked);
          damageBlocked += blocked;
          if (e.intent === 'swing') blockedSwing += blocked;
          damageTaken += net;
          if (mods.spikedShields > 0 && blocked > 0) {
            const refDmg = Math.round(blocked * (0.6 + mods.spikedShields * 0.4));
            hitEnemy(e, refDmg);
            damageReflected += refDmg;
          }
        } else {
          damageTaken += incoming;
        }
      }
    }
    e.cycle += 1;
  }

  if (damageTaken > 0) {
    battle.morale = Math.max(0, battle.morale - damageTaken);
  }

  return {
    warbandMoved,
    damageDealt,
    damageTaken,
    damageBlocked,
    damageReflected,
    blockedSwing,
    dodgedSwing,
    moraleHealed,
    killedEnemyIds,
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
