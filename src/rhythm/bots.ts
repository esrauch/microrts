/**
 * Headless bot players for Rhythm Commander (zero DOM imports).
 *
 * Bots read the same chart the player sees (march beats + telegraphed calls) and send
 * inputs through the public sim API with the exact beat they "pressed" at, the same way
 * the controller forwards event timestamps. Tests use them as balance and ergonomics
 * acceptance checks.
 */
import { createRng, type Rng } from '../game/rng';
import { createDefaultMeta } from './meta';
import {
  createRhythmRun,
  dragPlayfieldChain,
  getChainNodeBeat,
  getCurrentStage,
  getOverdriveThreshold,
  hitStrikeButton,
  pickLullBoon,
  selectCommander,
  setGuardButton,
  shiftWarbandLane,
  stepRhythmRun,
  tapPlayfield,
  triggerOverdrive,
} from './sim';
import type { MetaSaveState, RhythmPhase, RhythmRunState } from './types';

export type BotKind = 'idle' | 'marchOnly' | 'ideal' | 'human';

export interface BotOptions {
  readonly tier?: number;
  readonly commanderIndex?: number;
  readonly meta?: MetaSaveState;
  /** Human bot: timing error standard deviation in ms. */
  readonly timingSdMs?: number;
  /** Human bot: chance of attempting each telegraphed call. */
  readonly callAccuracy?: number;
  /** Human bot: chance of forgetting a march beat. */
  readonly marchLapse?: number;
  /** Called at each lull; if the run is still in the lull afterwards, the bot picks card 0. */
  readonly onLull?: (run: RhythmRunState, meta: MetaSaveState) => void;
}

export interface BotRunReport {
  readonly kind: BotKind;
  readonly seed: number;
  readonly outcome: RhythmPhase;
  /** 1-based stage the run ended in. */
  readonly stageReached: number;
  /** Seconds of play (stages only; lulls and menus excluded). */
  readonly runSeconds: number;
  readonly inputs: number;
  readonly inputsPerMin: number;
  /** Most inputs the bot made inside any single 4-beat bar. */
  readonly peakInputsPerBar: number;
  /** Morale sampled once per second of play. */
  readonly moraleCurve: readonly number[];
  readonly stars: number;
  readonly suddenDeath: boolean;
  readonly perfects: number;
  readonly goods: number;
  readonly misses: number;
  readonly boons: readonly string[];
  /** Boss HP fraction left when the Big Finale began (null if it never began). */
  readonly bossHpAtFinale: number | null;
}

type IntentAction =
  | { readonly kind: 'strike' }
  | { readonly kind: 'guard'; readonly held: boolean }
  | { readonly kind: 'tap'; readonly x: number; readonly y: number }
  | { readonly kind: 'drag'; readonly x: number; readonly y: number }
  | { readonly kind: 'swipe'; readonly lane: 'left' | 'right' };

interface Intent {
  readonly key: string;
  readonly beat: number;
  readonly zone: 'buttons' | 'field';
  readonly action: IntentAction;
  /** Counts as a new gesture (a hold's release and a chain's later nodes don't). */
  readonly gesture: boolean;
  /** Key shared by all intents of one call, so a human bot skips the call as a whole. */
  readonly group: string;
}

const STEP_SEC = 1 / 240;
const MAX_STEPS = 240 * 60 * 12;
const THUMB_TRAVEL_MS = 120;

function gaussian(rng: Rng): number {
  const u = Math.max(1e-9, rng.next());
  const v = rng.next();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Every input the chart asks for within the next `horizon` beats. */
function collectIntents(run: RhythmRunState, kind: BotKind, horizon: number): Intent[] {
  const out: Intent[] = [];
  const now = run.stageBeat;
  const stage = getCurrentStage(run);
  for (let i = run.marchCursor; i < stage.marchBeats.length; i++) {
    const b = stage.marchBeats[i] ?? 0;
    if (b > now + horizon) break;
    const key = `m${run.stageIndex}:${b}`;
    out.push({
      key,
      beat: b,
      zone: 'buttons',
      action: { kind: 'strike' },
      gesture: true,
      group: key,
    });
  }
  if (kind === 'marchOnly') return out;

  for (const q of run.qtes) {
    if (q.resolved || q.telegraphBeat > now || q.resolveBeat > now + horizon + 4) continue;
    const g = `q${run.stageIndex}:${q.id}`;
    const pt = q.spec.points[0] ?? { x: 0.5, y: 0.4 };
    switch (q.spec.kind) {
      case 'parry':
        out.push({
          key: `${g}:d`,
          beat: q.resolveBeat,
          zone: 'buttons',
          action: { kind: 'guard', held: true },
          gesture: true,
          group: g,
        });
        out.push({
          key: `${g}:u`,
          beat: q.resolveBeat + 0.25,
          zone: 'buttons',
          action: { kind: 'guard', held: false },
          gesture: false,
          group: g,
        });
        break;
      case 'hold_counter':
        out.push({
          key: `${g}:d`,
          beat: q.resolveBeat - q.spec.durationBeats,
          zone: 'buttons',
          action: { kind: 'guard', held: true },
          gesture: true,
          group: g,
        });
        out.push({
          key: `${g}:u`,
          beat: q.resolveBeat,
          zone: 'buttons',
          action: { kind: 'guard', held: false },
          gesture: false,
          group: g,
        });
        break;
      case 'snipe':
      case 'finale_step':
      case 'stealth_silence':
        out.push({
          key: g,
          beat: q.resolveBeat,
          zone: 'field',
          action: { kind: 'tap', x: pt.x, y: pt.y },
          gesture: true,
          group: g,
        });
        break;
      case 'chain':
        q.spec.points.forEach((p, idx) => {
          out.push({
            key: `${g}:${idx}`,
            beat: getChainNodeBeat(q, idx),
            zone: 'field',
            action: idx === 0 ? { kind: 'tap', x: p.x, y: p.y } : { kind: 'drag', x: p.x, y: p.y },
            gesture: idx === 0,
            group: g,
          });
        });
        break;
      case 'lane_shuffle':
        out.push({
          key: g,
          beat: q.resolveBeat,
          zone: 'field',
          action: { kind: 'swipe', lane: q.spec.safeLane ?? 'left' },
          gesture: true,
          group: g,
        });
        break;
    }
  }
  return out;
}

/** Play one full run with a bot policy and report how it went. */
export function runBot(kind: BotKind, seed: number, opts: BotOptions = {}): BotRunReport {
  const meta: MetaSaveState = opts.meta ?? createDefaultMeta();
  meta.selectedDifficultyTier = opts.tier ?? 0;
  meta.highestDifficultyTier = Math.max(meta.highestDifficultyTier, meta.selectedDifficultyTier);
  const run = createRhythmRun(meta, seed);
  selectCommander(run, meta, opts.commanderIndex ?? 0);
  return driveRun(run, meta, kind, opts);
}

/**
 * Drive an already-started run with a bot policy until it ends, or until `stopWhen`
 * returns true (then the report describes the run so far).
 */
export function driveRun(
  run: RhythmRunState,
  meta: MetaSaveState,
  kind: BotKind,
  opts: BotOptions = {},
  stopWhen?: (run: RhythmRunState) => boolean,
): BotRunReport {
  const seed = run.seed;

  const rng = createRng(seed * 7919 + 17);
  const sdMs = kind === 'human' ? (opts.timingSdMs ?? 40) : 0;
  const callAccuracy = kind === 'human' ? (opts.callAccuracy ?? 0.85) : 1;
  const marchLapse = kind === 'human' ? (opts.marchLapse ?? 0.03) : 0;

  /** Planned beat offset per intent (null = the bot fumbles it), rolled once. */
  const plan = new Map<string, number | null>();
  const groupAttempt = new Map<string, boolean>();
  const done = new Set<string>();
  let lastInputMs = -Infinity;
  let lastZone: Intent['zone'] = 'buttons';

  let inputs = 0;
  let playSec = 0;
  let nextSample = 0;
  const moraleCurve: number[] = [];
  const barCounts = new Map<string, number>();
  let bossHpAtFinale: number | null = null;

  const fire = (intent: Intent, atBeat: number): void => {
    const a = intent.action;
    if (a.kind === 'strike') hitStrikeButton(run, meta, atBeat);
    else if (a.kind === 'guard') setGuardButton(run, meta, a.held, atBeat);
    else if (a.kind === 'tap') tapPlayfield(run, meta, a.x, a.y, atBeat);
    else if (a.kind === 'drag') dragPlayfieldChain(run, meta, a.x, a.y, atBeat);
    else shiftWarbandLane(run, meta, a.lane, atBeat);
    if (intent.gesture) {
      inputs += 1;
      const barKey = `${run.stageIndex}:${Math.floor(atBeat / 4)}`;
      barCounts.set(barKey, (barCounts.get(barKey) ?? 0) + 1);
    }
  };

  let stopped = false;
  for (let step = 0; step < MAX_STEPS; step++) {
    if (run.phase === 'victory' || run.phase === 'defeat') break;
    if (stopWhen?.(run)) {
      stopped = true;
      break;
    }
    if (run.phase === 'lull') {
      opts.onLull?.(run, meta);
      if (run.phase === 'lull') pickLullBoon(run, 0);
      continue;
    }
    stepRhythmRun(run, meta, STEP_SEC);
    if (run.phase !== 'playing' && run.phase !== 'sudden_death') continue;
    playSec += STEP_SEC;
    if (bossHpAtFinale === null && run.finaleActive) {
      bossHpAtFinale = run.bossHp / Math.max(1, run.bossMaxHp);
    }
    if (playSec >= nextSample) {
      moraleCurve.push(Math.round(run.morale));
      nextSample += 1;
    }
    if (kind === 'idle') continue;

    if ((kind === 'ideal' || kind === 'human') && run.heat >= getOverdriveThreshold(run)) {
      triggerOverdrive(run);
    }

    const msPerBeat = 60000 / Math.max(60, run.bpm);
    const intents = collectIntents(run, kind, 1.5).sort((a, b) => a.beat - b.beat);
    for (const intent of intents) {
      if (done.has(intent.key)) continue;
      if (!plan.has(intent.key)) {
        let attempt = groupAttempt.get(intent.group);
        if (attempt === undefined) {
          attempt =
            intent.action.kind === 'strike' ? rng.next() >= marchLapse : rng.next() < callAccuracy;
          groupAttempt.set(intent.group, attempt);
        }
        plan.set(intent.key, attempt ? (gaussian(rng) * sdMs) / msPerBeat : null);
      }
      const offsetBeats = plan.get(intent.key);
      if (offsetBeats === null || offsetBeats === undefined) {
        done.add(intent.key);
        continue;
      }
      let atBeat = intent.beat + offsetBeats;
      // One thumb: switching between the button zone and the playfield takes time.
      const atMs = atBeat * msPerBeat;
      if (intent.zone !== lastZone && atMs - lastInputMs < THUMB_TRAVEL_MS && kind === 'human') {
        atBeat = (lastInputMs + THUMB_TRAVEL_MS) / msPerBeat;
      }
      if (run.stageBeat < atBeat) break;
      done.add(intent.key);
      lastInputMs = atBeat * msPerBeat;
      lastZone = intent.zone;
      fire(intent, atBeat);
      if (run.phase !== 'playing' && run.phase !== 'sudden_death') break;
    }
  }
  if (!stopped && run.phase !== 'victory' && run.phase !== 'defeat') {
    throw new Error(`Bot ${kind} seed ${seed} did not finish within ${MAX_STEPS} steps`);
  }

  return {
    kind,
    seed,
    outcome: run.phase,
    stageReached: run.stageIndex + 1,
    runSeconds: playSec,
    inputs,
    inputsPerMin: playSec > 0 ? inputs / (playSec / 60) : 0,
    peakInputsPerBar: Math.max(0, ...barCounts.values()),
    moraleCurve,
    stars: run.starsEarned,
    suddenDeath: run.suddenDeath,
    perfects: run.perfects,
    goods: run.goods,
    misses: run.misses,
    boons: run.boons.map((b) => b.id),
    bossHpAtFinale,
  };
}
