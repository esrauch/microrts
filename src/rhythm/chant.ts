/**
 * Pure Patapon-style Chant Engine for Space Orc Rhythm Commander.
 * Zero DOM/Canvas/WebAudio imports.
 *
 * - 4/4 meter with FREE-ENTRY 3-hit chants:
 *   - Bar 0 is the 4-beat audible count-in.
 *   - Any bar >= 1 is a CALL bar unless `barIndex === chant.responseBarIndex`
 *     (which is reserved for the warband's chant-back or an enemy Call-Out telegraph).
 *   - Clean 3-hit chants (beats 1-2-3, rest on 4) trigger a Response bar on `bar + 1`
 *     and seamlessly return to Call on `bar + 2`.
 *   - Idle bars or fumbles do NOT lock you out for a dead bar: the very next bar is
 *     immediately free-entry Call so you can jump back onto Beat 1 right away!
 *   - Early Beat 1 hits within the Good window before a Call bar start attach cleanly
 *     to that upcoming Call bar.
 */
import type {
  BarKind,
  BeatJudge,
  ChantHitSlot,
  ChantState,
  CommandId,
  CommandSpec,
  DrumId,
  DrumPattern,
} from './types';

export const PERFECT_WINDOW_MS = 78;
export const GOOD_WINDOW_MS = 195;
export const ASSIST_PERFECT_WINDOW_MS = 120;
export const ASSIST_GOOD_WINDOW_MS = 225;
export const BASE_FEVER_CLEAN_STREAK = 5;
export const BASE_FEVER_PERFECT_STREAK = 3;
export const CARD_MASTERY_FADE_USES = 3;

export const COMMAND_LIST: readonly CommandSpec[] = [
  {
    id: 'march',
    name: 'MARCH',
    pattern: ['dum', 'dum', 'dum'],
    shortDesc: 'Advance 1 band (2 in Fever)',
    chantText: 'DUM! DUM! DUM! HUP!',
    starter: true,
  },
  {
    id: 'attack',
    name: 'ATTACK',
    pattern: ['dum', 'dum', 'ka'],
    shortDesc: 'Strike enemies in range',
    chantText: 'DUM! DUM! KA! WAAAGH!',
    starter: true,
  },
  {
    id: 'defend',
    name: 'DEFEND',
    pattern: ['ka', 'ka', 'dum'],
    shortDesc: 'Shields up: block enemy blows',
    chantText: 'KA! KA! DUM! HOLD!',
    starter: true,
  },
  {
    id: 'volley',
    name: 'VOLLEY',
    pattern: ['dum', 'ka', 'dum'],
    shortDesc: 'Ranged fire up to band 4',
    chantText: 'DUM! KA! DUM! DAKKA!',
    starter: false,
  },
  {
    id: 'charge',
    name: 'CHARGE',
    pattern: ['dum', 'ka', 'ka'],
    shortDesc: 'Power up next Attack or Defend',
    chantText: 'DUM! KA! KA! CHARGE!',
    starter: true,
  },
  {
    id: 'retreat',
    name: 'RETREAT',
    pattern: ['ka', 'dum', 'dum'],
    shortDesc: 'Fall back 1 band from swings',
    chantText: 'KA! DUM! DUM! BACK!',
    starter: false,
  },
  {
    id: 'rally',
    name: 'RALLY',
    pattern: ['ka', 'dum', 'ka'],
    shortDesc: 'Restore Morale & stoke Fever',
    chantText: 'KA! DUM! KA! ROAR!',
    starter: false,
  },
  {
    id: 'war_call',
    name: 'WAR MIRACLE',
    pattern: ['ka', 'ka', 'ka'],
    shortDesc: 'Fever Miracle: Quake/Storm/Rain/Thunder',
    chantText: 'KA! KA! KA! MIRACLE!!',
    starter: false,
    requiresFever: true,
  },
];

export const COMMAND_SPECS: Readonly<Record<CommandId, CommandSpec>> = Object.fromEntries(
  COMMAND_LIST.map((c) => [c.id, c]),
) as Record<CommandId, CommandSpec>;

export const STARTER_COMMANDS: readonly CommandId[] = ['march', 'attack', 'defend'];
/** R4: Commands known at run start (Charge is a starter power-up alongside the core 3). */
export const INITIAL_KNOWN_COMMANDS: readonly CommandId[] = ['march', 'attack', 'defend', 'charge'];

export function getBarKind(barIndex: number, responseBarIndex: number | null = null): BarKind {
  if (barIndex <= 0) return 'count_in';
  return responseBarIndex !== null && barIndex === responseBarIndex ? 'response' : 'call';
}

export function getResponseSyllables(
  command: CommandId,
): readonly [string, string, string, string] {
  const parts = COMMAND_SPECS[command].chantText.split(' ');
  return [parts[0] ?? 'DUM!', parts[1] ?? 'DUM!', parts[2] ?? 'DUM!', parts[3] ?? 'HUP!'];
}

export function getTimingWindows(
  assistMode: boolean,
  perfectMul = 1,
  bpm = 120,
): { readonly perfectMs: number; readonly goodMs: number } {
  const msPerBeat = (60 / Math.max(60, bpm)) * 1000;
  const maxSafeGood = msPerBeat * 0.43;
  const basePerf = assistMode ? ASSIST_PERFECT_WINDOW_MS : PERFECT_WINDOW_MS;
  const goodMs = Math.min(maxSafeGood, assistMode ? ASSIST_GOOD_WINDOW_MS : GOOD_WINDOW_MS);
  return {
    perfectMs: Math.max(35, Math.min(goodMs, basePerf * perfectMul)),
    goodMs,
  };
}

export function createChantState(initialCleanStreak = 0): ChantState {
  return {
    barIndex: 0,
    barKind: 'count_in',
    responseBarIndex: null,
    barBeat: 0,
    slots: [null, null, null],
    slotsBarIndex: 1,
    brokenThisBar: false,
    stallReason: null,
    lastRecognized: null,
    commandHistory: [],
    cleanStreak: initialCleanStreak,
    perfectStreak: 0,
    fever: false,
    feverBars: 0,
    warCallCooldownCycles: 0,
    warCallRequiresFullStreak: false,
    masteryCounts: {},
    offsetSamplesMs: [],
    suggestedOffsetDeltaMs: null,
    lastDrumHit: null,
  };
}

export function resetChantForStage(chant: ChantState, initialCleanStreak = 0): void {
  chant.barIndex = 0;
  chant.barKind = 'count_in';
  chant.responseBarIndex = null;
  chant.barBeat = 0;
  chant.slots = [null, null, null];
  chant.slotsBarIndex = 1;
  chant.brokenThisBar = false;
  chant.stallReason = null;
  chant.lastRecognized = null;
  chant.commandHistory = [];
  chant.cleanStreak = initialCleanStreak;
  chant.perfectStreak = 0;
  chant.fever = false;
  chant.feverBars = 0;
  chant.warCallCooldownCycles = 0;
  chant.warCallRequiresFullStreak = false;
  chant.lastDrumHit = null;
}

export function syncChantClock(chant: ChantState, beat: number): void {
  const safeBeat = Math.max(0, beat);
  const barIndex = Math.floor(safeBeat / 4);
  chant.barIndex = barIndex;
  chant.barKind = getBarKind(barIndex, chant.responseBarIndex);
  chant.barBeat = safeBeat - barIndex * 4;
}

export function matchPattern(pattern: DrumPattern): CommandSpec | null {
  for (const spec of COMMAND_LIST) {
    if (
      spec.pattern[0] === pattern[0] &&
      spec.pattern[1] === pattern[1] &&
      spec.pattern[2] === pattern[2]
    ) {
      return spec;
    }
  }
  return null;
}

export function recordOffsetSample(chant: ChantState, signedErrorMs: number, goodMs: number): void {
  // Capture up to ±230ms (not only in-window hits) so systematic device latency is detected!
  if (Math.abs(signedErrorMs) > Math.max(230, goodMs)) return;
  chant.offsetSamplesMs.push(signedErrorMs);
  if (chant.offsetSamplesMs.length > 24) chant.offsetSamplesMs.shift();
  if (chant.offsetSamplesMs.length >= 10) {
    const avg = chant.offsetSamplesMs.reduce((s, v) => s + v, 0) / chant.offsetSamplesMs.length;
    chant.suggestedOffsetDeltaMs = Math.abs(avg) >= 25 ? Math.round(avg / 5) * 5 : null;
  }
}

export function dropFever(chant: ChantState, reason: string): void {
  chant.brokenThisBar = true;
  chant.stallReason = reason;
  chant.fever = false;
  chant.cleanStreak = 0;
  chant.perfectStreak = 0;
}

export interface DrumHitResult {
  readonly judge: BeatJudge;
  readonly signedErrorMs: number;
  readonly targetBar: number;
  readonly slotIndex: number;
  readonly brokeChain: boolean;
  readonly reason: string | null;
}

/**
 * Judges one drum strike against the 4/4 call/response cycle.
 * Early hits within `goodMs` of Beat 1 of an upcoming Call bar attach cleanly to that bar!
 */
export function recordDrumHit(
  chant: ChantState,
  drum: DrumId,
  beat: number,
  bpm: number,
  assistMode: boolean,
  defendPerfectMul = 1,
): DrumHitResult {
  const msPerBeat = (60 / Math.max(60, bpm)) * 1000;
  const targetBeat = Math.max(0, Math.round(beat));
  const signedErrorMs = (beat - targetBeat) * msPerBeat;
  const absMs = Math.abs(signedErrorMs);
  const targetBar = Math.floor(targetBeat / 4);
  const slotIndex = targetBeat % 4;
  const targetKind = getBarKind(targetBar, chant.responseBarIndex);

  const { perfectMs: basePerfMs, goodMs } = getTimingWindows(assistMode, 1, bpm);

  // Count-in bar (bar 0): players can tap freely to find the groove without breaking anything.
  if (targetKind === 'count_in') {
    const judge: BeatJudge = absMs <= basePerfMs ? 'perfect' : absMs <= goodMs ? 'good' : 'miss';
    chant.lastDrumHit = { drum, judge, signedErrorMs, age: 0 };
    return { judge, signedErrorMs, targetBar, slotIndex, brokeChain: false, reason: null };
  }

  // Drumming during a Response bar breaks the chain!
  if (targetKind === 'response') {
    dropFever(chant, 'DRUMMED OVER CHANT!');
    chant.lastDrumHit = { drum, judge: 'miss', signedErrorMs, age: 0 };
    return {
      judge: 'miss',
      signedErrorMs,
      targetBar,
      slotIndex,
      brokeChain: true,
      reason: 'DRUMMED OVER CHANT!',
    };
  }

  // Call bar: clear slots if this hit targets a fresh call bar (including early Beat 1 hits).
  if (chant.slotsBarIndex !== targetBar) {
    chant.slots = [null, null, null];
    chant.slotsBarIndex = targetBar;
    chant.brokenThisBar = false;
    chant.stallReason = null;
  }

  // If this call bar is already broken, tell the player clearly instead of faking valid hits.
  if (chant.brokenThisBar) {
    chant.lastDrumHit = { drum, judge: 'miss', signedErrorMs, age: 0 };
    return {
      judge: 'miss',
      signedErrorMs,
      targetBar,
      slotIndex,
      brokeChain: true,
      reason: 'WAIT NEXT BEAT 1',
    };
  }

  // Beat 4 (slotIndex === 3) is the mandatory HUP! rest.
  if (slotIndex === 3) {
    const reason =
      chant.slots[0] || chant.slots[1] || chant.slots[2] ? 'REST ON BEAT 4!' : 'START ON BEAT 1!';
    dropFever(chant, reason);
    chant.lastDrumHit = { drum, judge: 'miss', signedErrorMs, age: 0 };
    return {
      judge: 'miss',
      signedErrorMs,
      targetBar,
      slotIndex,
      brokeChain: true,
      reason,
    };
  }

  // Always feed offset sampler even on near-misses so systematic device skew is detected!
  recordOffsetSample(chant, signedErrorMs, goodMs);

  // Off-beat or duplicate hit on the same beat slot breaks the chant.
  if (absMs > goodMs) {
    const msRounded = Math.round(absMs);
    const reason = signedErrorMs < 0 ? `EARLY (-${msRounded}ms)` : `LATE (+${msRounded}ms)`;
    dropFever(chant, reason);
    chant.lastDrumHit = { drum, judge: 'miss', signedErrorMs, age: 0 };
    return {
      judge: 'miss',
      signedErrorMs,
      targetBar,
      slotIndex,
      brokeChain: true,
      reason,
    };
  }

  if (chant.slots[slotIndex] !== null) {
    dropFever(chant, 'DOUBLE HIT!');
    chant.lastDrumHit = { drum, judge: 'miss', signedErrorMs, age: 0 };
    return {
      judge: 'miss',
      signedErrorMs,
      targetBar,
      slotIndex,
      brokeChain: true,
      reason: 'DOUBLE HIT!',
    };
  }

  // Apply Blood-Drunk narrower Defend Perfect window when drumming KA-KA-DUM.
  const looksLikeDefend =
    (slotIndex === 0 && drum === 'ka') ||
    (slotIndex === 1 && chant.slots[0]?.drum === 'ka' && drum === 'ka') ||
    (slotIndex === 2 &&
      chant.slots[0]?.drum === 'ka' &&
      chant.slots[1]?.drum === 'ka' &&
      drum === 'dum');
  const perfMs = looksLikeDefend
    ? getTimingWindows(assistMode, defendPerfectMul, bpm).perfectMs
    : basePerfMs;

  const judge: 'perfect' | 'good' = absMs <= perfMs ? 'perfect' : 'good';
  chant.slots[slotIndex] = { drum, judge, signedErrorMs, beat };
  chant.lastDrumHit = { drum, judge, signedErrorMs, age: 0 };

  return { judge, signedErrorMs, targetBar, slotIndex, brokeChain: false, reason: null };
}

export interface FinalizeCallOptions {
  readonly knownCommands: readonly CommandId[];
  readonly feverThreshold?: number;
  readonly attackDoubleFever?: boolean;
  readonly keepFeverOnAlternate?: boolean;
}

export interface FinalizeCallResult {
  readonly ok: boolean;
  readonly command: CommandId | null;
  readonly potency: number;
  readonly allPerfect: boolean;
  readonly enteredFever: boolean;
  readonly reason: string | null;
}

/**
 * Evaluates the completed Call bar when entering the Response bar.
 * Consumes `slots` for `callBarIndex` (leaving any already-buffered next-bar Beat 1 alone).
 */
export function finalizeCallBar(
  chant: ChantState,
  callBarIndex: number,
  opts: FinalizeCallOptions,
): FinalizeCallResult {
  const hasBarSlots = chant.slotsBarIndex === callBarIndex;
  const slots: [ChantHitSlot | null, ChantHitSlot | null, ChantHitSlot | null] = hasBarSlots
    ? chant.slots
    : [null, null, null];
  const broken = hasBarSlots ? chant.brokenThisBar : false;
  const priorReason = hasBarSlots ? chant.stallReason : null;

  const fail = (reason: string): FinalizeCallResult => {
    // Fumbling resets mastery of a close matching command so the command card resurfaces it!
    const entered = slots.filter((s): s is ChantHitSlot => s !== null).map((s) => s.drum);
    if (entered.length >= 2) {
      for (const cmdId of opts.knownCommands) {
        const pat = COMMAND_SPECS[cmdId].pattern;
        let matches = 0;
        for (let i = 0; i < Math.min(3, entered.length); i++) {
          if (pat[i] === entered[i]) matches += 1;
        }
        if (matches >= 2) {
          chant.masteryCounts[cmdId] = 0;
        }
      }
    }
    const preserveNextBar = !hasBarSlots && chant.slotsBarIndex > callBarIndex;
    const savedBroken = chant.brokenThisBar;
    dropFever(chant, reason);
    chant.lastRecognized = null;
    if (hasBarSlots) {
      chant.slots = [null, null, null];
      // Free-entry: next bar is immediately open for a fresh Call!
      chant.slotsBarIndex = callBarIndex + 1;
      chant.brokenThisBar = false;
    } else if (preserveNextBar) {
      // Do not poison an early Beat-1 tap already buffered for the next free-entry Call bar!
      chant.brokenThisBar = savedBroken;
    }
    return {
      ok: false,
      command: null,
      potency: 0,
      allPerfect: false,
      enteredFever: false,
      reason,
    };
  };

  if (broken) {
    return fail(priorReason ?? 'BROKEN CHANT!');
  }

  const [s0, s1, s2] = slots;
  if (!s0 || !s1 || !s2) {
    return fail(!s0 && !s1 && !s2 ? 'NO ORDER GIVEN' : 'INCOMPLETE CHANT');
  }

  const pattern: DrumPattern = [s0.drum, s1.drum, s2.drum];
  const matched = matchPattern(pattern);
  if (!matched) {
    return fail('UNKNOWN CHANT');
  }

  if (matched.requiresFever) {
    if (!chant.fever) {
      return fail('NEEDS FULL FEVER!');
    }
    if (chant.warCallCooldownCycles > 0) {
      return fail('WAR-CALL COOLING!');
    }
  } else if (!opts.knownCommands.includes(matched.id)) {
    return fail(`${matched.name} NOT LEARNED`);
  }

  const hitScore = (s: ChantHitSlot): number => (s.judge === 'perfect' ? 1.0 : 0.7);
  const avg = (hitScore(s0) + hitScore(s1) + hitScore(s2)) / 3;
  const allPerfect = s0.judge === 'perfect' && s1.judge === 'perfect' && s2.judge === 'perfect';
  const wasFever = chant.fever;

  // Potency scales with timing quality and Fever (1.5×).
  const potency = avg * (wasFever ? 1.5 : 1.0);

  const streakGain = matched.id === 'attack' && opts.attackDoubleFever ? 2 : 1;
  chant.cleanStreak += streakGain;
  chant.perfectStreak = allPerfect ? chant.perfectStreak + 1 : 0;

  const threshold = Math.max(2, opts.feverThreshold ?? BASE_FEVER_CLEAN_STREAK);
  let enteredFever = false;
  const allowPerfectShortcut = !chant.warCallRequiresFullStreak;
  if (
    !chant.fever &&
    (chant.cleanStreak >= threshold ||
      (allowPerfectShortcut && chant.perfectStreak >= BASE_FEVER_PERFECT_STREAK))
  ) {
    chant.fever = true;
    enteredFever = true;
    chant.warCallRequiresFullStreak = false;
  }
  if (!matched.requiresFever && chant.warCallCooldownCycles > 0) {
    chant.warCallCooldownCycles -= 1;
  }
  if (chant.fever) {
    chant.feverBars += 1;
  }

  // Track mastery for the fading command card.
  chant.masteryCounts[matched.id] = (chant.masteryCounts[matched.id] ?? 0) + 1;
  chant.commandHistory.push(matched.id);
  if (chant.commandHistory.length > 4) chant.commandHistory.shift();

  // Drum Circle combo boon: alternating 3 distinct commands prevents Fever decay / grants bonus streak.
  if (opts.keepFeverOnAlternate && chant.commandHistory.length >= 3) {
    const last3 = chant.commandHistory.slice(-3);
    if (new Set(last3).size === 3 && !chant.fever) {
      chant.cleanStreak += 1;
      if (chant.cleanStreak >= threshold) {
        chant.fever = true;
        enteredFever = true;
      }
    }
  }

  chant.stallReason = null;
  chant.responseBarIndex = callBarIndex + 1;
  chant.lastRecognized = {
    command: matched.id,
    potency,
    allPerfect,
    barIndex: callBarIndex,
  };

  if (hasBarSlots) {
    chant.slots = [null, null, null];
    chant.slotsBarIndex = callBarIndex + 2;
    chant.brokenThisBar = false;
  }

  return {
    ok: true,
    command: matched.id,
    potency,
    allPerfect,
    enteredFever,
    reason: null,
  };
}

/** True when a command card entry should fade out (3+ clean uses). */
export function isCommandMastered(chant: ChantState, id: CommandId): boolean {
  return (chant.masteryCounts[id] ?? 0) >= CARD_MASTERY_FADE_USES;
}
