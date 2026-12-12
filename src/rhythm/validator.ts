/**
 * Automated Chart & Stitched-Stage Validator (enforced inside `npm run check`).
 *
 * Guarantees every authored phrase and stitched stage obeys the one-thumb contract:
 * 1. Every call is telegraphed a full bar before its first required action.
 * 2. Calls never overlap, and every march beat stays clear of every call's rest window.
 * 3. One thumb can physically make every required input: the thumb is modelled as a
 *    single cursor moving between the STRIKE/GUARD buttons and playfield targets.
 * 4. Input density stays within per-tier caps (per bar and per minute).
 * 5. Every music phrase fills its bars with 16 steps per bar on every stem.
 */
import {
  getCallFirstActionBeat,
  getCallRestWindow,
  MUSIC_PHRASES,
  TELEGRAPH_LEAD_BEATS,
} from './content';
import type { ChartPhraseSpec, MusicPhraseSpec, QteCallSpec, StitchedStage } from './types';

export interface ChartValidationIssue {
  readonly scope: string;
  readonly message: string;
}

/** Max thumb travel in normalized playfield units per second. */
export const MAX_THUMB_UNITS_PER_SEC = 1.45;
/** Most gestures any single bar may ask for. */
export const MAX_INPUTS_PER_BAR = 6;

/** Most gestures per minute a stage may ask for at a difficulty tier. */
export function maxInputsPerMinute(tier: number): number {
  return 80 + 10 * Math.max(0, tier);
}

/** Thumb positions of the bottom beat buttons and the swipe zone (normalized playfield). */
export const STRIKE_BUTTON_POS = { x: 0.27, y: 0.93 } as const;
export const GUARD_BUTTON_POS = { x: 0.73, y: 0.93 } as const;
export const SWIPE_POS = { x: 0.5, y: 0.7 } as const;

export interface ThumbInput {
  readonly beat: number;
  readonly x: number;
  readonly y: number;
  /** False for a hold's release or a chain's later nodes (same gesture continues). */
  readonly gesture: boolean;
  readonly label: string;
}

function isPlayfieldCall(call: QteCallSpec): boolean {
  return call.kind !== 'parry' && call.kind !== 'hold_counter';
}

/** Every input a call asks for, at phrase-relative beats. */
function callInputs(call: QteCallSpec, offset: number): ThumbInput[] {
  const at = offset + call.beatOffset;
  const pt = call.points[0] ?? { x: 0.5, y: 0.4 };
  switch (call.kind) {
    case 'parry':
      return [{ beat: at, ...GUARD_BUTTON_POS, gesture: true, label: call.label }];
    case 'hold_counter':
      return [
        { beat: at - call.durationBeats, ...GUARD_BUTTON_POS, gesture: true, label: call.label },
        { beat: at, ...GUARD_BUTTON_POS, gesture: false, label: call.label },
      ];
    case 'lane_shuffle':
      return [{ beat: at, ...SWIPE_POS, gesture: true, label: call.label }];
    case 'chain': {
      const n = Math.max(2, call.points.length);
      return call.points.map((p, i) => ({
        beat: at - call.durationBeats + (i * call.durationBeats) / (n - 1),
        x: p.x,
        y: p.y,
        gesture: i === 0,
        label: call.label,
      }));
    }
    default:
      return [{ beat: at, x: pt.x, y: pt.y, gesture: true, label: call.label }];
  }
}

/** The full sequence of thumb inputs a stage requires, in beat order. */
export function buildThumbPath(stage: StitchedStage): ThumbInput[] {
  const out: ThumbInput[] = stage.marchBeats.map((b) => ({
    beat: b,
    ...STRIKE_BUTTON_POS,
    gesture: true,
    label: 'STRIKE',
  }));
  for (const sp of stage.phrases) {
    for (const call of sp.phrase.calls) out.push(...callInputs(call, sp.startBeat));
  }
  return out.sort((a, b) => a.beat - b.beat);
}

export function validateMusicPhrase(music: MusicPhraseSpec): ChartValidationIssue[] {
  const steps = music.bars * 16;
  const stems = {
    kick: music.kick,
    snare: music.snare,
    hat: music.hat,
    bass: music.bass,
    lead: music.lead,
    chant: music.chant,
  };
  return Object.entries(stems)
    .filter(([, arr]) => arr.length !== steps)
    .map(([name, arr]) => ({
      scope: music.id,
      message: `Stem "${name}" has ${arr.length} steps; ${music.bars} bars of 4/4 need ${steps}.`,
    }));
}

/** Calls must not overlap: the next call's first action comes after the previous resolves. */
function checkCallSpacing(
  prev: QteCallSpec,
  prevAt: number,
  c: QteCallSpec,
  cAt: number,
): string | null {
  const firstAction = cAt - c.beatOffset + getCallFirstActionBeat(c);
  const minGap = isPlayfieldCall(prev) && isPlayfieldCall(c) ? 2 : 1;
  if (firstAction - prevAt < minGap) {
    return `Overlapping calls "${prev.label}" (${prevAt}) and "${c.label}" (${cAt}).`;
  }
  return null;
}

export function validateChartPhrase(phrase: ChartPhraseSpec): ChartValidationIssue[] {
  const issues: ChartValidationIssue[] = [];
  const add = (message: string): void => {
    issues.push({ scope: phrase.id, message });
  };
  const totalBeats = phrase.bars * 4;
  const music = MUSIC_PHRASES[phrase.musicId];
  if (!music) {
    add(`Missing paired music phrase "${phrase.musicId}".`);
  } else {
    if (music.bars !== phrase.bars) {
      add(`Chart has ${phrase.bars} bars but music "${music.id}" has ${music.bars} bars.`);
    }
    issues.push(...validateMusicPhrase(music));
  }

  const sorted = [...phrase.calls].sort((a, b) => a.beatOffset - b.beatOffset);
  for (let i = 0; i < sorted.length; i++) {
    const c = sorted[i];
    if (!c) continue;
    if (c.beatOffset < 0 || c.beatOffset >= totalBeats) {
      add(`Call "${c.label}" resolve beat ${c.beatOffset} outside 0..${totalBeats - 1}.`);
    }
    const lead = getCallFirstActionBeat(c) - c.telegraphOffset;
    if (lead < TELEGRAPH_LEAD_BEATS) {
      add(`Call "${c.label}" telegraphed only ${lead} beats ahead (min ${TELEGRAPH_LEAD_BEATS}).`);
    }
    if (c.points.length === 0) add(`Call "${c.label}" has no target point(s).`);
    if (c.kind === 'chain' && c.points.length < 3) {
      add(`Chain call "${c.label}" must define >= 3 zigzag points.`);
    }
    if (c.kind === 'lane_shuffle' && !c.safeLane) {
      add(`Lane Shuffle "${c.label}" must specify safeLane.`);
    }
    const prev = i > 0 ? sorted[i - 1] : undefined;
    if (prev) {
      const msg = checkCallSpacing(prev, prev.beatOffset, c, c.beatOffset);
      if (msg) add(msg);
    }
  }
  return issues;
}

/** Validate a fully stitched stage against the one-thumb contract at a difficulty tier. */
export function validateStitchedStage(stage: StitchedStage, tier = 0): ChartValidationIssue[] {
  const issues: ChartValidationIssue[] = [];
  const add = (message: string): void => {
    issues.push({ scope: stage.title, message });
  };
  const secPerBeat = 60 / Math.max(60, stage.bpm);

  let prevCall: { at: number; call: QteCallSpec } | null = null;
  for (const sp of stage.phrases) {
    issues.push(...validateChartPhrase(sp.phrase));
    const sorted = [...sp.phrase.calls].sort((a, b) => a.beatOffset - b.beatOffset);
    for (const c of sorted) {
      const at = sp.startBeat + c.beatOffset;
      if (sp.startBeat + c.telegraphOffset < 0) {
        add(`"${c.label}" in ${sp.phrase.id} is telegraphed before the stage starts.`);
      }
      if (prevCall && prevCall.at < sp.startBeat) {
        const msg = checkCallSpacing(prevCall.call, prevCall.at, c, at);
        if (msg) add(`Cross-phrase: ${msg}`);
      }
      const rest = getCallRestWindow(c);
      const clash = stage.marchBeats.find(
        (b) => b >= sp.startBeat + rest.start && b <= sp.startBeat + rest.end,
      );
      if (clash !== undefined) {
        add(`March beat ${clash} falls inside the rest window of "${c.label}" (${at}).`);
      }
      prevCall = { at, call: c };
    }
  }

  const path = buildThumbPath(stage);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    if (!a || !b) continue;
    const travel = Math.hypot(b.x - a.x, b.y - a.y);
    if (travel < 0.01) continue;
    const gapSec = (b.beat - a.beat) * secPerBeat;
    if (gapSec <= 0 || travel / gapSec > MAX_THUMB_UNITS_PER_SEC) {
      add(
        `Thumb travel ${travel.toFixed(2)} in ${gapSec.toFixed(2)}s from "${a.label}" (${a.beat}) to "${b.label}" (${b.beat}) is too fast at ${stage.bpm} BPM.`,
      );
    }
  }

  const gestures = path.filter((p) => p.gesture);
  const perBar = new Map<number, number>();
  for (const g of gestures) {
    const bar = Math.floor(g.beat / 4);
    perBar.set(bar, (perBar.get(bar) ?? 0) + 1);
  }
  for (const [bar, n] of perBar) {
    if (n > MAX_INPUTS_PER_BAR)
      add(`Bar ${bar + 1} asks for ${n} inputs (max ${MAX_INPUTS_PER_BAR}).`);
  }
  const perMin = gestures.length / ((stage.totalBeats * secPerBeat) / 60);
  if (perMin > maxInputsPerMinute(tier)) {
    add(
      `${perMin.toFixed(0)} inputs/min exceeds the tier ${tier} cap of ${maxInputsPerMinute(tier)}.`,
    );
  }
  return issues;
}
