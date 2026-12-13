/**
 * Pure Enemy Call-Out & Big Finale Duel Engine for Space Orc Rhythm Commander.
 * Zero DOM/Canvas/WebAudio imports.
 *
 * Elites, Searchlights, and the Stage 3 Champion drum a 3-hit pattern (or a Silence
 * searchlight sweep) on a Response bar; in the very next Call bar, the player echoes
 * it note-for-note in place of a command bar (Hi-Fi Rush-style parry duels!).
 */
import { getTimingWindows, recordOffsetSample } from './chant';
import type {
  ActiveCallout,
  BeatJudge,
  CalloutKind,
  CalloutState,
  ChantState,
  DrumId,
  DrumPattern,
} from './types';

export const CALLOUT_PATTERNS: readonly DrumPattern[] = [
  ['dum', 'ka', 'dum'],
  ['ka', 'dum', 'ka'],
  ['dum', 'dum', 'ka'],
  ['ka', 'ka', 'dum'],
  ['dum', 'ka', 'ka'],
  ['ka', 'dum', 'dum'],
];

export const FINALE_PATTERNS: readonly DrumPattern[] = [
  ['dum', 'ka', 'dum'],
  ['ka', 'dum', 'ka'],
  ['dum', 'ka', 'ka'],
];

export function createCalloutState(): CalloutState {
  return {
    active: null,
    finaleQueue: [],
    finaleSourceEnemyId: null,
    finaleStep: 0,
    finaleTotalSteps: 0,
  };
}

export function resetCalloutState(state: CalloutState): void {
  state.active = null;
  state.finaleQueue = [];
  state.finaleSourceEnemyId = null;
  state.finaleStep = 0;
  state.finaleTotalSteps = 0;
}

export function pickCalloutPattern(seed: number): DrumPattern {
  const idx = Math.abs(seed) % CALLOUT_PATTERNS.length;
  return CALLOUT_PATTERNS[idx] ?? ['dum', 'ka', 'dum'];
}

export function startCallout(
  state: CalloutState,
  id: number,
  opts: {
    readonly sourceEnemyId: number;
    readonly kind: CalloutKind;
    readonly label: string;
    readonly pattern: DrumPattern | null;
    readonly telegraphBar: number;
    readonly damage: number;
    readonly stepIndex?: number;
    readonly totalSteps?: number;
  },
): ActiveCallout {
  // Answer happens in the very next odd Call bar after telegraphBar!
  const answerBar = opts.telegraphBar % 2 === 0 ? opts.telegraphBar + 1 : opts.telegraphBar + 2;
  const active: ActiveCallout = {
    id,
    sourceEnemyId: opts.sourceEnemyId,
    kind: opts.kind,
    label: opts.label,
    pattern: opts.pattern,
    telegraphBar: opts.telegraphBar,
    answerBar,
    damage: opts.damage,
    stepIndex: opts.stepIndex ?? 1,
    totalSteps: opts.totalSteps ?? 1,
    slots: [null, null, null],
    broken: false,
    resolved: false,
    succeeded: null,
  };
  state.active = active;
  return active;
}

export function startFinaleChain(
  state: CalloutState,
  firstId: number,
  sourceEnemyId: number,
  telegraphBar: number,
  damage = 30,
): ActiveCallout {
  state.finaleQueue = [...FINALE_PATTERNS];
  state.finaleSourceEnemyId = sourceEnemyId;
  state.finaleStep = 1;
  state.finaleTotalSteps = FINALE_PATTERNS.length;
  const firstPattern = state.finaleQueue[0] ?? ['dum', 'ka', 'dum'];
  return startCallout(state, firstId, {
    sourceEnemyId,
    kind: 'finale',
    label: `FINALE DUEL 1/${state.finaleTotalSteps}!`,
    pattern: firstPattern,
    telegraphBar,
    damage,
    stepIndex: 1,
    totalSteps: state.finaleTotalSteps,
  });
}

/** True when a drum hit at `beat` belongs to the active call-out's answer bar. */
export function isCalloutAnswerActive(state: CalloutState, beat: number): boolean {
  const c = state.active;
  if (!c || c.resolved) return false;
  const targetBar = Math.floor(Math.max(0, Math.round(beat)) / 4);
  return targetBar === c.answerBar;
}

export interface CalloutHitResult {
  readonly judge: BeatJudge;
  readonly signedErrorMs: number;
  readonly slotIndex: number;
  readonly wrongDrum: boolean;
  readonly brokeSilence: boolean;
}

export function recordCalloutHit(
  state: CalloutState,
  chant: ChantState,
  drum: DrumId,
  beat: number,
  bpm: number,
  assistMode: boolean,
): CalloutHitResult {
  const c = state.active;
  if (!c || c.resolved) {
    return { judge: 'miss', signedErrorMs: 0, slotIndex: 0, wrongDrum: false, brokeSilence: false };
  }

  const msPerBeat = (60 / Math.max(60, bpm)) * 1000;
  const targetBeat = Math.max(0, Math.round(beat));
  const signedErrorMs = (beat - targetBeat) * msPerBeat;
  const absMs = Math.abs(signedErrorMs);
  const slotIndex = targetBeat % 4;
  const { perfectMs, goodMs } = getTimingWindows(assistMode, 1, bpm);

  // Silence call: ANY drum hit breaks stealth silence immediately!
  if (c.kind === 'silence' || !c.pattern) {
    c.broken = true;
    chant.lastDrumHit = { drum, judge: 'miss', signedErrorMs, age: 0 };
    return { judge: 'miss', signedErrorMs, slotIndex, wrongDrum: false, brokeSilence: true };
  }

  if (slotIndex === 3 || absMs > goodMs || c.slots[slotIndex] !== null) {
    c.broken = true;
    recordOffsetSample(chant, signedErrorMs, goodMs);
    chant.lastDrumHit = { drum, judge: 'miss', signedErrorMs, age: 0 };
    return { judge: 'miss', signedErrorMs, slotIndex, wrongDrum: false, brokeSilence: false };
  }

  const expected = c.pattern[slotIndex];
  if (drum !== expected) {
    c.broken = true;
    chant.lastDrumHit = { drum, judge: 'miss', signedErrorMs, age: 0 };
    return { judge: 'miss', signedErrorMs, slotIndex, wrongDrum: true, brokeSilence: false };
  }

  const judge: 'perfect' | 'good' = absMs <= perfectMs ? 'perfect' : 'good';
  c.slots[slotIndex] = { drum, judge, signedErrorMs, beat };
  recordOffsetSample(chant, signedErrorMs, goodMs);
  chant.lastDrumHit = { drum, judge, signedErrorMs, age: 0 };
  return { judge, signedErrorMs, slotIndex, wrongDrum: false, brokeSilence: false };
}

export interface CalloutResolution {
  readonly callout: ActiveCallout;
  readonly succeeded: boolean;
  readonly allPerfect: boolean;
  readonly finaleCompleted: boolean;
  readonly nextFinalePattern: DrumPattern | null;
}

export function finalizeCalloutBar(state: CalloutState): CalloutResolution | null {
  const c = state.active;
  if (!c || c.resolved) return null;
  c.resolved = true;

  let succeeded: boolean;
  let allPerfect: boolean;

  if (c.kind === 'silence') {
    succeeded = !c.broken;
    allPerfect = succeeded;
  } else {
    const [s0, s1, s2] = c.slots;
    succeeded = !c.broken && Boolean(s0 && s1 && s2);
    allPerfect =
      succeeded && s0?.judge === 'perfect' && s1?.judge === 'perfect' && s2?.judge === 'perfect';
  }

  c.succeeded = succeeded;

  let finaleCompleted = false;
  let nextFinalePattern: DrumPattern | null = null;
  if (c.kind === 'finale') {
    if (c.stepIndex >= c.totalSteps) {
      finaleCompleted = succeeded;
    } else {
      state.finaleStep = c.stepIndex + 1;
      nextFinalePattern = state.finaleQueue[state.finaleStep - 1] ?? ['dum', 'ka', 'dum'];
    }
  }

  return {
    callout: c,
    succeeded,
    allPerfect,
    finaleCompleted,
    nextFinalePattern,
  };
}
