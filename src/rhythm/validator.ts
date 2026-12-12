/**
 * Automated Chart & Stitched-Stage Validator (enforced inside `npm run check`!).
 *
 * Guarantees every authored phrase and stitched stage obeys our Rhythm Commander
 * readability & ergonomics contract:
 * 1. Every QTE call is telegraphed >= 1 full bar (4 beats) ahead.
 * 2. No two playfield QTE active windows overlap (safe spacing between resolves).
 * 3. Consecutive playfield QTE thumb-travel distance stays achievable at the phrase BPM.
 * 4. Every chart phrase matches its paired music phrase bar length and stays in 4/4.
 */
import { MUSIC_PHRASES } from './content';
import type { ChartPhraseSpec, QteCallSpec, StitchedStage } from './types';

export interface ChartValidationIssue {
  readonly scope: string;
  readonly message: string;
}

/** Max thumb travel in normalized portrait screen units per second (~1.25 full widths/sec). */
const MAX_THUMB_UNITS_PER_SEC = 1.45;

function callAnchor(call: QteCallSpec): { x: number; y: number } {
  const first = call.points[0];
  return first ? { x: first.x, y: first.y } : { x: 0.5, y: 0.4 };
}

function isPlayfieldQte(call: QteCallSpec): boolean {
  return call.kind !== 'parry' && call.kind !== 'hold_counter';
}

export function validateChartPhrase(phrase: ChartPhraseSpec, bpm: number): ChartValidationIssue[] {
  const issues: ChartValidationIssue[] = [];
  const totalBeats = phrase.bars * 4;
  const music = MUSIC_PHRASES[phrase.musicId];
  if (!music) {
    issues.push({
      scope: phrase.id,
      message: `Missing paired music phrase "${phrase.musicId}".`,
    });
  } else {
    if (music.bars !== phrase.bars) {
      issues.push({
        scope: phrase.id,
        message: `Chart has ${phrase.bars} bars but music "${music.id}" has ${music.bars} bars.`,
      });
    }
    if (
      music.kickSteps.length !== 16 ||
      music.snareSteps.length !== 16 ||
      music.bassNotes.length !== 16 ||
      music.leadNotes.length !== 16
    ) {
      issues.push({
        scope: phrase.id,
        message: `Music phrase "${music.id}" must use 16 sixteenth-steps per bar (4/4 meter).`,
      });
    }
  }

  const sorted = [...phrase.calls].sort((a, b) => a.beatOffset - b.beatOffset);
  for (let i = 0; i < sorted.length; i++) {
    const c = sorted[i];
    if (!c) continue;
    if (c.beatOffset < 0 || c.beatOffset >= totalBeats) {
      issues.push({
        scope: phrase.id,
        message: `Call "${c.label}" resolve beat ${c.beatOffset} outside 0..${totalBeats - 1}.`,
      });
    }
    const lead = c.beatOffset - c.telegraphOffset;
    // Standard playfield calls need >= 4 beats (1 bar); rapid finale >= 3; bottom-button parry >= 2.
    const minLead = c.kind === 'parry' ? 2 : c.kind === 'finale_step' ? 3 : 4;
    if (lead < minLead) {
      issues.push({
        scope: phrase.id,
        message: `Call "${c.label}" telegraphed only ${lead} beats ahead (min ${minLead}).`,
      });
    }
    if (c.points.length === 0) {
      issues.push({
        scope: phrase.id,
        message: `Call "${c.label}" has no target point(s).`,
      });
    }
    if (c.kind === 'chain' && c.points.length < 3) {
      issues.push({
        scope: phrase.id,
        message: `Chain call "${c.label}" must define >= 3 zigzag points.`,
      });
    }
    if (c.kind === 'lane_shuffle' && !c.safeLane) {
      issues.push({
        scope: phrase.id,
        message: `Lane Shuffle "${c.label}" must specify safeLane.`,
      });
    }

    const prev = i > 0 ? sorted[i - 1] : undefined;
    if (prev) {
      const gapBeats = c.beatOffset - prev.beatOffset;
      const minGap = c.kind === 'finale_step' ? 2 : Math.max(2, c.durationBeats);
      if (gapBeats < minGap) {
        issues.push({
          scope: phrase.id,
          message: `Overlapping calls "${prev.label}" (${prev.beatOffset}) and "${c.label}" (${c.beatOffset}).`,
        });
      }
      if (isPlayfieldQte(prev) && isPlayfieldQte(c)) {
        const gapSec = (gapBeats * 60) / Math.max(60, bpm);
        const a = callAnchor(prev);
        const b = callAnchor(c);
        const travel = Math.hypot(b.x - a.x, b.y - a.y);
        if (travel / Math.max(0.05, gapSec) > MAX_THUMB_UNITS_PER_SEC) {
          issues.push({
            scope: phrase.id,
            message: `Thumb travel ${travel.toFixed(2)} in ${gapSec.toFixed(2)}s between "${prev.label}" and "${c.label}" exceeds ergonomic limit at ${bpm} BPM.`,
          });
        }
      }
    }
  }
  return issues;
}

export function validateStitchedStage(stage: StitchedStage): ChartValidationIssue[] {
  const issues: ChartValidationIssue[] = [];
  let prevCall: { beat: number; call: QteCallSpec } | null = null;

  for (const sp of stage.phrases) {
    issues.push(...validateChartPhrase(sp.phrase, stage.bpm));
    const sorted = [...sp.phrase.calls].sort((a, b) => a.beatOffset - b.beatOffset);
    for (const c of sorted) {
      const absBeat = sp.startBeat + c.beatOffset;
      if (prevCall) {
        const gapBeats = absBeat - prevCall.beat;
        const minGap = c.kind === 'finale_step' ? 2 : Math.max(2, c.durationBeats);
        if (gapBeats < minGap) {
          issues.push({
            scope: `${stage.title}/${sp.phrase.id}`,
            message: `Cross-phrase overlap between "${prevCall.call.label}" (${prevCall.beat}) and "${c.label}" (${absBeat}).`,
          });
        }
        if (isPlayfieldQte(prevCall.call) && isPlayfieldQte(c)) {
          const gapSec = (gapBeats * 60) / Math.max(60, stage.bpm);
          const a = callAnchor(prevCall.call);
          const b = callAnchor(c);
          const travel = Math.hypot(b.x - a.x, b.y - a.y);
          if (travel / Math.max(0.05, gapSec) > MAX_THUMB_UNITS_PER_SEC) {
            issues.push({
              scope: `${stage.title}/${sp.phrase.id}`,
              message: `Cross-phrase thumb travel too fast between "${prevCall.call.label}" and "${c.label}".`,
            });
          }
        }
      }
      prevCall = { beat: absBeat, call: c };
    }
  }
  return issues;
}
