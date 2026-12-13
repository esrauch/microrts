/**
 * Tactical Decision Bots for Patapon-Style Space Orc Rhythm Commander.
 *
 * The key M1 measurement is the CHOICE GAP: `tactician` vs `random_commander` at
 * identical perfect timing — proving that WHAT you drum genuinely decides the battle!
 */
import { createRng, type Rng } from '../game/rng';
import { enemyDistance, hasContactBlocker, livingEnemies } from './battle';
import { COMMAND_SPECS, getBarKind } from './chant';
import { createDefaultMeta } from './meta';
import {
  createRhythmRun,
  pickLullBoon,
  pressDrumInput,
  selectCommander,
  stepRhythmRun,
} from './sim';
import type { CommandId, DrumPattern, RhythmPhase, RhythmRunState } from './types';

export type BotProfileName =
  'tactician' | 'random_commander' | 'one_chant_spammer' | 'masher' | 'idle' | 'human';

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
): CommandId {
  const b = run.battle;
  const known = allowedOverride ?? b.knownCommands;
  const has = (c: CommandId): boolean => known.includes(c);
  const alive = livingEnemies(b);

  // Incoming telegraphed damage landing on this upcoming response bar!
  let incomingSwing = 0;
  let incomingTotal = 0;
  for (const e of alive) {
    const d = enemyDistance(b, e);
    if (e.intent === 'swing' && d <= 1) {
      incomingSwing += e.intentDamage;
      incomingTotal += e.intentDamage;
    } else if (e.intent === 'shoot' && d <= e.range) {
      incomingTotal += e.intentDamage;
    }
  }

  // 1. Full Fever + crowded/strong foes -> unleash War God's Call!
  if (
    !allowedOverride &&
    run.chant.fever &&
    alive.some((e) => enemyDistance(b, e) <= 6) &&
    (alive.length >= 2 || alive.some((e) => e.hp >= 40))
  ) {
    return 'war_call';
  }

  // 2. Huge Brute/Champion swing, twin crossfire volley, or lethal blow -> DEFEND!
  if (
    has('defend') &&
    (incomingSwing >= 30 || incomingTotal >= 34 || incomingTotal >= b.morale * 0.45)
  ) {
    return 'defend';
  }

  // 3. Low Morale with safe window -> Rally if known!
  if (has('rally') && b.morale <= b.maxMorale * 0.55 && incomingTotal === 0) {
    return 'rally';
  }

  // 4. Adjacent caged Orc cell -> Attack it to learn its chant & heal!
  const adjCell = b.cells.find(
    (c) => !c.freed && c.pos - b.warbandPos <= 1 && c.pos - b.warbandPos >= 0,
  );
  if (adjCell && has('attack')) {
    return 'attack';
  }

  // 5. Contact blocker or enemy at band 1 -> Attack (or Charge if safe)!
  if (hasContactBlocker(b)) {
    if (
      has('charge') &&
      incomingTotal === 0 &&
      !alive.some((e) => e.kind === 'barricade' && enemyDistance(b, e) <= 1)
    ) {
      return 'charge';
    }
    return 'attack';
  }

  // 6. Enemy within Volley range (2..4) -> Volley if known (especially against Gunners)!
  const rangedFoe = alive.find((e) => {
    const d = enemyDistance(b, e);
    return d >= 2 && d <= 4;
  });
  if (rangedFoe && has('volley')) {
    return 'volley';
  }

  // 7. Enemy at band 2–3 with Charge known & safe -> Charge straight in!
  const chargeFoe = alive.find((e) => {
    const d = enemyDistance(b, e);
    return d >= 2 && d <= 3;
  });
  if (chargeFoe && has('charge') && incomingTotal === 0) {
    return 'charge';
  }

  // 8. Enemy within Loota Attack range (band 2..3) -> Attack if squad has Lootas & no blockers!
  const hasLootas = b.squad.includes('lootas');
  if (hasLootas && alive.some((e) => enemyDistance(b, e) <= 3 && enemyDistance(b, e) >= 1)) {
    return 'attack';
  }

  // 9. Otherwise advance toward enemies / stage exit!
  return has('march') ? 'march' : 'attack';
}

export function simulateBotRun(
  seed: number,
  profileName: BotProfileName,
  options?: {
    readonly difficultyTier?: number;
    readonly maxStageIndex?: 0 | 1 | 2;
    readonly restrictedCommands?: readonly CommandId[];
  },
): BotRunSummary {
  const profile = BOT_PROFILES[profileName];
  const meta = createDefaultMeta();
  const tier = options?.difficultyTier ?? 0;
  const maxStage = options?.maxStageIndex ?? 2;
  meta.selectedDifficultyTier = tier;
  meta.highestDifficultyTier = tier;

  const run: RhythmRunState = createRhythmRun(meta, seed);
  selectCommander(run, meta, 0);

  const rng = createRng(seed ^ 0x5c07);
  const dt = 1 / 60;
  let plannedBar = -1;
  let barHits: { beat: number; drum: 'dum' | 'ka' }[] = [];
  let mashNextBeat = 4.0;

  // Bounded simulation: up to 36000 frames (600s @ 60Hz)
  for (let frame = 0; frame < 36000; frame++) {
    if (run.phase === 'victory' || run.phase === 'defeat') break;

    if (run.phase === 'lull') {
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
          stars: 3,
        };
      }
      pickLullBoon(run, meta, 0);
      plannedBar = -1;
      barHits = [];
      mashNextBeat = 4.0;
      continue;
    }

    stepRhythmRun(run, meta, dt);
    if (run.phase !== 'playing' || profileName === 'idle') continue;

    // Masher bot hits on every single beat (including response bars & rest beats!)
    if (profileName === 'masher') {
      if (run.stageBeat >= mashNextBeat) {
        pressDrumInput(run, Math.floor(mashNextBeat) % 2 === 0 ? 'dum' : 'ka', mashNextBeat);
        mashNextBeat += 1;
      }
      continue;
    }

    const curBar = run.chant.barIndex;
    if (getBarKind(curBar) === 'call' && plannedBar !== curBar) {
      plannedBar = curBar;
      barHits = [];

      const activeCo = run.callout.active;
      const answeringCallout = Boolean(
        activeCo && !activeCo.resolved && activeCo.answerBar === curBar,
      );
      const fumble = rng.next() < profile.fumbleProb;

      if (answeringCallout && activeCo) {
        if (activeCo.kind === 'silence') {
          if (fumble) {
            barHits.push({ beat: curBar * 4 + 1, drum: 'dum' });
          }
        } else if (activeCo.pattern) {
          const pat: DrumPattern =
            fumble || profileName === 'one_chant_spammer'
              ? COMMAND_SPECS.attack.pattern
              : profileName === 'random_commander'
                ? rng.next() < 0.25
                  ? activeCo.pattern
                  : COMMAND_SPECS.march.pattern
                : activeCo.pattern;
          for (let i = 0; i < 3; i++) {
            const errBeats = ((gaussian(rng) * profile.timingSdMs) / 1000) * (run.bpm / 60);
            barHits.push({ beat: curBar * 4 + i + errBeats, drum: pat[i] ?? 'dum' });
          }
        }
      } else {
        // Choose a command for this Call bar!
        const known = options?.restrictedCommands ?? run.battle.knownCommands;
        let cmd: CommandId;
        const bestCmd = chooseTacticalCommand(run, options?.restrictedCommands);
        if (profileName === 'one_chant_spammer') {
          cmd = 'attack';
        } else if (profileName === 'random_commander') {
          cmd = known[rng.int(known.length)] ?? 'attack';
        } else if (rng.next() < profile.tacticianProb) {
          cmd = bestCmd;
        } else {
          const alts = known.filter((c) => c !== bestCmd);
          cmd = alts[rng.int(alts.length)] ?? bestCmd;
        }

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
  };
}
