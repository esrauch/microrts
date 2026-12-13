/**
 * Tactical Decision Bots for Patapon-Style Space Orc Rhythm Commander.
 *
 * The key M1 measurement is the CHOICE GAP: `tactician` vs `random_commander` at
 * identical perfect timing — proving that WHAT you drum genuinely decides the battle!
 */
import { createRng, type Rng } from '../game/rng';
import {
  createBattleState,
  enemyDistance,
  findConflictingHeavyTelegraphs,
  getIncomingThreat,
  hasContactBlocker,
  hasLivingShields,
  livingEnemies,
  livingUnits,
} from './battle';
import { COMMAND_SPECS, resetChantForStage } from './chant';
import { createDefaultMeta } from './meta';
import {
  createRhythmRun,
  pickLullBoon,
  pressDrumInput,
  reinforceAtLull,
  selectCommander,
  stepRhythmRun,
} from './sim';
import type { CommandId, DrumPattern, RhythmPhase, RhythmRunState, UnitClassId } from './types';

export type BotProfileName =
  | 'tactician'
  | 'random_commander'
  | 'march_then_attack'
  | 'basic_defend'
  | 'ignore_telegraphs'
  | 'one_chant_spammer'
  | 'masher'
  | 'idle'
  | 'human';

interface BotProfile {
  readonly timingSdMs: number;
  /** Probability of choosing the tactician's optimal command (1.0 = pure tactician). */
  readonly tacticianProb: number;
  /** Probability of fumbling a chant / call-out bar. */
  readonly fumbleProb: number;
}

export const BOT_PROFILES: Readonly<Record<BotProfileName, BotProfile>> = {
  tactician: { timingSdMs: 4, tacticianProb: 1.0, fumbleProb: 0 },
  random_commander: { timingSdMs: 4, tacticianProb: 0, fumbleProb: 0 },
  march_then_attack: { timingSdMs: 4, tacticianProb: 0, fumbleProb: 0 },
  basic_defend: { timingSdMs: 4, tacticianProb: 0, fumbleProb: 0 },
  ignore_telegraphs: { timingSdMs: 4, tacticianProb: 0, fumbleProb: 0 },
  one_chant_spammer: { timingSdMs: 4, tacticianProb: 0, fumbleProb: 0 },
  masher: { timingSdMs: 0, tacticianProb: 0, fumbleProb: 0 },
  idle: { timingSdMs: 0, tacticianProb: 0, fumbleProb: 0 },
  human: { timingSdMs: 40, tacticianProb: 0.85, fumbleProb: 0.05 },
};

export interface BotRunSummary {
  readonly phase: RhythmPhase;
  readonly stageReached: number;
  readonly moraleFrac: number;
  readonly cleanChants: number;
  readonly stalls: number;
  readonly calloutsWon: number;
  readonly calloutsFailed: number;
  readonly rescuedCells: number;
  readonly stars: number;
  readonly suddenDeath: boolean;
  readonly durationSec: number;
  readonly stageBeatsUsed: readonly [number, number, number];
  readonly commandCounts: Readonly<Record<CommandId, number>>;
  readonly totalCommands: number;
  /** R5: Boss signature attack accuracy & heavy telegraph conflict telemetry. */
  readonly bossAttacksTotal: number;
  readonly bossAttacksCorrect: number;
  readonly telegraphConflicts: number;
}

function gaussian(rng: Rng): number {
  const u = Math.max(1e-9, rng.next());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng.next());
}

/**
 * Pure tactical command chooser — reads the live battlefield column and enemy telegraphs
 * to pick the smartest legal chant. Also used by `validator.ts` restricted to the
 * starting 3 chants (`['march', 'attack', 'defend']`) to verify every encounter!
 */
export function chooseTacticalCommand(
  run: RhythmRunState,
  allowedOverride?: readonly CommandId[],
  disableMiracle = false,
): CommandId {
  const b = run.battle;
  const known = allowedOverride ?? b.knownCommands;
  const has = (c: CommandId): boolean => known.includes(c);
  const alive = livingEnemies(b);
  const aliveUnits = livingUnits(b);
  const shieldsAlive = hasLivingShields(b);
  const rangedHeavy =
    aliveUnits.length > 0 &&
    aliveUnits.filter((u) => u.unitClass === 'lootas').length >= Math.ceil(aliveUnits.length * 0.6);

  // Incoming telegraphed damage & R5 signature pattern requirements landing on this bar!
  const threat = getIncomingThreat(b);
  const incomingSwing = threat.swingDamage + threat.sweepDamage;
  const incomingTotal = threat.totalDamage;
  const hasWindupThreat = threat.hasWindup;

  // 0a. R5: Retreat-only heavy telegraphs (Mortar Blast & Champion Slam!)
  if (threat.needsRetreat && has('retreat')) {
    return 'retreat';
  }

  // 0b. R5: Defend-only heavy telegraph (Champion Sweep!)
  if (threat.needsDefend && has('defend')) {
    return 'defend';
  }

  // 1. Full Fever + ready War Miracle (utility: Quake/Storm/Blood-Rain/Thunder)
  if (
    !allowedOverride &&
    !disableMiracle &&
    run.chant.fever &&
    run.chant.warCallCooldownCycles === 0 &&
    !b.activeMiracle &&
    !threat.hasHeavySwing &&
    alive.some((e) => enemyDistance(b, e) <= 6) &&
    (alive.length >= 2 || alive.some((e) => e.hp >= 40) || b.morale < b.maxMorale * 0.7)
  ) {
    return 'war_call';
  }

  // 2. R3: Ranged-heavy / shieldless squad Retreats from melee swings & contact!
  if (
    has('retreat') &&
    !shieldsAlive &&
    b.warbandPos > 0 &&
    (incomingSwing >= 30 ||
      (rangedHeavy && alive.some((e) => enemyDistance(b, e) <= 1 && e.kind !== 'barricade')))
  ) {
    return 'retreat';
  }

  // 2b. R4: Defend pays off big (Perfect Defend staggers attackers for 1.5x next Attack;
  // Charged Parry staggers for 2 bars + counter-shock!). Defend swings & heavy fire!
  const defendThreshold = allowedOverride ? 36 : 27;
  if (
    has('defend') &&
    (incomingSwing >= 30 ||
      threat.needsRetreat ||
      (b.chargedReady && incomingTotal >= 24) ||
      incomingTotal >= defendThreshold ||
      incomingTotal >= b.morale)
  ) {
    return 'defend';
  }

  // 2c. R5: Champion summoned Plague Thralls -> Volley them immediately!
  if (threat.hasSummonedAdds && has('volley')) {
    return 'volley';
  }

  // 3. Low Flag HP with safe window -> Rally if known!
  if (has('rally') && b.morale <= b.maxMorale * 0.55 && incomingTotal === 0) {
    return 'rally';
  }

  // 4. Ranged-heavy squads prioritize Volley at range 1..4 to stay out of contact!
  const closeOrMid = alive.filter((e) => {
    const d = enemyDistance(b, e);
    return d >= 1 && d <= 4;
  });
  if (rangedHeavy && has('volley') && closeOrMid.length > 0) {
    return 'volley';
  }

  // 4b. R5: Iron Shield-Bearer in range -> break with Charged Assault OR arc over with Volley!
  const activeShieldBearer = closeOrMid.find(
    (e) => e.kind === 'shield_bearer' && e.staggerBars <= 0,
  );
  if (activeShieldBearer) {
    if (b.chargedReady && has('attack')) return 'attack';
    if (has('volley') && incomingTotal < 25) return 'volley';
    if (has('charge') && !b.chargedReady && incomingTotal === 0) return 'charge';
  }

  // 5. R4: Charge (`DUM KA KA`) powers up the VERY NEXT Attack (2x Charged Assault) or Defend (Charged Parry)!
  // Use it on real payoffs: heavy/armored foes, wind-up threats, or packs of 3+.
  if (
    has('charge') &&
    !b.chargedReady &&
    incomingTotal === 0 &&
    closeOrMid.length > 0 &&
    (hasWindupThreat ||
      closeOrMid.some(
        (e) =>
          e.hp >= 50 ||
          e.kind === 'barricade' ||
          e.kind === 'brute' ||
          e.kind === 'shield_bearer' ||
          e.kind === 'elite' ||
          e.kind === 'champion',
      ) ||
      closeOrMid.length >= 3)
  ) {
    return 'charge';
  }

  // 6. If already Charged -> unleash Charged Assault (Attack) or Charged Volley!
  if (b.chargedReady) {
    if (rangedHeavy && has('volley') && closeOrMid.length > 0) return 'volley';
    if (closeOrMid.length > 0) return 'attack';
  }

  // 7. Nearby caged Orc cell (within Attack's 2-band close + strike!) -> Attack it!
  const nearCell = b.cells.find(
    (c) => !c.freed && c.pos - b.warbandPos <= 3 && c.pos - b.warbandPos >= 0,
  );
  if (nearCell && has('attack')) {
    return 'attack';
  }

  // 8. Contact blocker or enemy at band 1 -> Attack!
  if (hasContactBlocker(b)) {
    return 'attack';
  }

  // 9. R1/R3 Patapon rule: Attack closes up to 2 bands & strikes foes at band 1..3!
  const closeFoes = alive.filter((e) => {
    const d = enemyDistance(b, e);
    return d >= 1 && d <= 3;
  });
  const backlineGunners = alive.filter((e) => {
    const d = enemyDistance(b, e);
    return d >= 3 && d <= 4 && (e.kind === 'gunner' || e.kind === 'elite');
  });

  const hasRangedSquad = aliveUnits.filter((u) => u.unitClass === 'lootas').length >= 2;
  if (
    has('volley') &&
    hasRangedSquad &&
    (backlineGunners.length >= 1 || (!shieldsAlive && closeFoes.length >= 2))
  ) {
    return 'volley';
  }

  if (closeFoes.length > 0) {
    return 'attack';
  }

  if (has('volley') && hasRangedSquad && alive.some((e) => enemyDistance(b, e) === 4)) {
    return 'volley';
  }

  return has('march') ? 'march' : 'attack';
}

export function simulateBotRun(
  seed: number,
  profileName: BotProfileName,
  options?: {
    readonly difficultyTier?: number;
    readonly startStageIndex?: 0 | 1 | 2;
    readonly maxStageIndex?: 0 | 1 | 2;
    readonly restrictedCommands?: readonly CommandId[];
    readonly squadOverride?: readonly [UnitClassId, UnitClassId, UnitClassId];
    readonly disableMiracle?: boolean;
    /** R6: Equip crafted gear up to this rank on all classes (still capped by difficultyTier!). */
    readonly gearRankOverride?: number;
  },
): BotRunSummary {
  const profile = BOT_PROFILES[profileName];
  const meta = createDefaultMeta();
  const tier = options?.difficultyTier ?? 0;
  const startStage = options?.startStageIndex ?? 0;
  const maxStage = options?.maxStageIndex ?? 2;
  meta.selectedDifficultyTier = tier;
  meta.highestDifficultyTier = tier;
  if (options?.squadOverride) {
    meta.selectedSquad = [...options.squadOverride];
  }
  if (options?.gearRankOverride && options.gearRankOverride > 0) {
    const r = Math.min(2, Math.floor(options.gearRankOverride));
    const items = Array.from({ length: r }, (_, i) => `gear_r${i + 1}`);
    meta.gearLoadout = {
      boyz: [...items],
      shield_boyz: [...items],
      lootas: [...items],
      burnas: [...items],
    };
  }

  const run: RhythmRunState = createRhythmRun(meta, seed);
  selectCommander(run, meta, 0);

  if (startStage > 0) {
    const stageCfg = run.stages[startStage];
    const startKnown: CommandId[] =
      startStage >= 2
        ? ['march', 'attack', 'defend', 'charge', 'volley', 'retreat']
        : ['march', 'attack', 'defend', 'charge', 'volley'];
    run.stageIndex = startStage;
    run.stageBeat = 0;
    run.visualBeat = 0;
    run.stageTime = 0;
    run.bpm = stageCfg.bpm;
    resetChantForStage(run.chant);
    const idRef = { nextId: run.nextId };
    run.battle = createBattleState(
      stageCfg,
      meta.selectedSquad,
      startKnown,
      run.battle.maxMorale,
      run.battle.maxMorale,
      idRef,
    );
    run.nextId = idRef.nextId;
  }

  const rng = createRng(seed ^ 0x5c07);
  const dt = 1 / 60;
  let plannedBar = -1;
  let checkedConflictBar = -1;
  let barHits: { beat: number; drum: 'dum' | 'ka' }[] = [];
  let mashNextBeat = 4.0;
  let totalDurationSec = 0;
  const stageBeatsUsed: [number, number, number] = [0, 0, 0];
  let anySuddenDeath = false;
  let bossAttacksTotal = 0;
  let bossAttacksCorrect = 0;
  let telegraphConflicts = 0;
  const commandCounts: Record<CommandId, number> = {
    march: 0,
    attack: 0,
    defend: 0,
    volley: 0,
    charge: 0,
    retreat: 0,
    rally: 0,
    war_call: 0,
  };
  let totalCommands = 0;

  // Bounded simulation: up to 36000 frames (600s @ 60Hz)
  for (let frame = 0; frame < 36000; frame++) {
    if (run.phase === 'victory' || run.phase === 'defeat') break;

    if (run.phase === 'lull') {
      stageBeatsUsed[run.stageIndex] = Math.max(stageBeatsUsed[run.stageIndex], run.stageBeat);
      if (run.battle.suddenDeath) anySuddenDeath = true;
      if (run.stageIndex >= maxStage) {
        return {
          phase: 'victory',
          stageReached: run.stageIndex + 1,
          moraleFrac: run.battle.morale / Math.max(1, run.battle.maxMorale),
          cleanChants: run.battle.cleanChants,
          stalls: run.battle.stalls,
          calloutsWon: run.battle.calloutsWon,
          calloutsFailed: run.battle.calloutsFailed,
          rescuedCells: run.rescuedCells,
          stars: anySuddenDeath ? 1 : 3,
          suddenDeath: anySuddenDeath,
          durationSec: totalDurationSec,
          stageBeatsUsed,
          commandCounts,
          totalCommands,
          bossAttacksTotal,
          bossAttacksCorrect,
          telegraphConflicts,
        };
      }
      if (run.battle.fallenUnits >= 2 || run.battle.morale < run.battle.maxMorale * 0.55) {
        reinforceAtLull(run, meta);
      } else {
        pickLullBoon(run, meta, 0);
      }
      plannedBar = -1;
      checkedConflictBar = -1;
      barHits = [];
      mashNextBeat = 4.0;
      continue;
    }

    stepRhythmRun(run, meta, dt);
    totalDurationSec += dt;
    stageBeatsUsed[run.stageIndex] = Math.max(stageBeatsUsed[run.stageIndex], run.stageBeat);
    if (run.battle.suddenDeath) anySuddenDeath = true;
    if (run.phase !== 'playing' || profileName === 'idle') continue;

    // R5 Item 20: check every prepared Call bar for conflicting heavy telegraphs!
    if (run.battle.preparedCallBar !== checkedConflictBar && run.battle.preparedCallBar >= 0) {
      checkedConflictBar = run.battle.preparedCallBar;
      if (findConflictingHeavyTelegraphs(run.battle) !== null) {
        telegraphConflicts += 1;
      }
    }

    // Masher bot hits on every single beat (including response bars & rest beats!)
    if (profileName === 'masher') {
      if (run.stageBeat >= mashNextBeat) {
        pressDrumInput(run, Math.floor(mashNextBeat) % 2 === 0 ? 'dum' : 'ka', mashNextBeat);
        mashNextBeat += 1;
      }
      continue;
    }

    const curBar = run.chant.barIndex;
    if (run.chant.barKind === 'call' && plannedBar !== curBar) {
      plannedBar = curBar;
      barHits = [];

      const activeCo = run.callout.active;
      const answeringCallout = Boolean(
        activeCo && !activeCo.resolved && activeCo.answerBar === curBar,
      );
      const fumble = rng.next() < profile.fumbleProb;

      if (answeringCallout && activeCo) {
        const isBossCallout = run.battle.enemies.some(
          (e) => e.id === activeCo.sourceEnemyId && e.kind === 'champion',
        );
        if (activeCo.kind === 'silence') {
          if (fumble) {
            barHits.push({ beat: curBar * 4 + 1, drum: 'dum' });
          }
        } else if (activeCo.pattern) {
          // R1.4: random_commander, march_then_attack, and basic_defend answer call-outs
          // correctly so the Choice Gap isolates command selection ONLY!
          // R5: ignore_telegraphs ignores boss telegraphs & call-outs too (keeps attacking).
          const ignoresCo =
            fumble || profileName === 'one_chant_spammer' || profileName === 'ignore_telegraphs';
          if (isBossCallout) {
            bossAttacksTotal += 1;
            if (!ignoresCo) bossAttacksCorrect += 1;
          }
          const pat: DrumPattern = ignoresCo ? COMMAND_SPECS.attack.pattern : activeCo.pattern;
          for (let i = 0; i < 3; i++) {
            const errBeats = ((gaussian(rng) * profile.timingSdMs) / 1000) * (run.bpm / 60);
            barHits.push({ beat: curBar * 4 + i + errBeats, drum: pat[i] ?? 'dum' });
          }
        }
      } else {
        // Choose a command for this Call bar!
        const known = options?.restrictedCommands ?? run.battle.knownCommands;
        let cmd: CommandId;
        const bestCmd = chooseTacticalCommand(
          run,
          options?.restrictedCommands,
          Boolean(options?.disableMiracle),
        );
        if (profileName === 'one_chant_spammer') {
          cmd = 'attack';
        } else if (profileName === 'ignore_telegraphs') {
          // R5: Plays cleanly on beat with Attack/Charge/March/Volley, NEVER Defends or Retreats!
          const alive = livingEnemies(run.battle);
          const closeFoes = alive.filter((e) => {
            const d = enemyDistance(run.battle, e);
            return d >= 1 && d <= 3;
          });
          if (run.battle.chargedReady && closeFoes.length > 0) cmd = 'attack';
          else if (closeFoes.length > 0) cmd = 'attack';
          else if (alive.some((e) => enemyDistance(run.battle, e) <= 4) && known.includes('volley'))
            cmd = 'volley';
          else cmd = 'march';
        } else if (profileName === 'random_commander') {
          cmd = known[rng.int(known.length)] ?? 'attack';
        } else if (profileName === 'march_then_attack') {
          cmd = hasContactBlocker(run.battle) ? 'attack' : 'march';
        } else if (profileName === 'basic_defend') {
          const incoming = livingEnemies(run.battle).some(
            (e) =>
              (e.intent === 'swing' && enemyDistance(run.battle, e) <= 1) ||
              e.intent === 'boss_sweep' ||
              (e.intent === 'shoot' && enemyDistance(run.battle, e) <= e.range),
          );
          cmd = incoming ? 'defend' : hasContactBlocker(run.battle) ? 'attack' : 'march';
        } else if (rng.next() < profile.tacticianProb) {
          cmd = bestCmd;
        } else {
          const alts = known.filter((c) => c !== bestCmd);
          cmd = alts[rng.int(alts.length)] ?? bestCmd;
        }

        // R5: Track boss signature attack answers (Sweep -> Defend, Slam -> Retreat, Summon adds -> Volley)
        const champ = livingEnemies(run.battle).find((e) => e.kind === 'champion');
        if (champ && enemyDistance(run.battle, champ) <= 4) {
          if (champ.intent === 'boss_sweep') {
            bossAttacksTotal += 1;
            if (cmd === 'defend') bossAttacksCorrect += 1;
          } else if (champ.intent === 'boss_slam') {
            bossAttacksTotal += 1;
            if (cmd === 'retreat') bossAttacksCorrect += 1;
          } else if (getIncomingThreat(run.battle).hasSummonedAdds) {
            bossAttacksTotal += 1;
            if (cmd === 'volley') bossAttacksCorrect += 1;
          }
        }

        commandCounts[cmd] += 1;
        totalCommands += 1;

        const pat = COMMAND_SPECS[cmd].pattern;
        const hitCount = fumble ? 2 : 3;
        for (let i = 0; i < hitCount; i++) {
          const errBeats = ((gaussian(rng) * profile.timingSdMs) / 1000) * (run.bpm / 60);
          barHits.push({ beat: curBar * 4 + i + errBeats, drum: pat[i] ?? 'dum' });
        }
      }
      barHits.sort((a, b) => a.beat - b.beat);
    }

    // Fire scheduled drum hits as stageBeat reaches them
    while (barHits.length > 0 && run.stageBeat >= (barHits[0]?.beat ?? Infinity)) {
      const next = barHits.shift();
      if (next) pressDrumInput(run, next.drum, next.beat);
    }
  }

  return {
    phase: run.phase,
    stageReached: run.stageIndex + 1,
    moraleFrac: run.battle.morale / Math.max(1, run.battle.maxMorale),
    cleanChants: run.battle.cleanChants,
    stalls: run.battle.stalls,
    calloutsWon: run.battle.calloutsWon,
    calloutsFailed: run.battle.calloutsFailed,
    rescuedCells: run.rescuedCells,
    stars: run.starsEarned,
    suddenDeath: anySuddenDeath || run.battle.suddenDeath,
    durationSec: totalDurationSec,
    stageBeatsUsed,
    commandCounts,
    totalCommands,
    bossAttacksTotal,
    bossAttacksCorrect,
    telegraphConflicts,
  };
}
