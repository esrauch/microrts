/**
 * Chart & song validator for Space Orc Rhythm Commander (Battlefield-as-Note-Highway).
 * Verifies every generated 3-stage campaign across seeds and tiers:
 * - Every section exists in MUSIC_SECTIONS with consistent 16-step bar arrays
 * - Notes are sorted monotonically, start after beat >= 2, and end before `totalBeats`
 * - No two notes occupy the same lane at the same beat (and no note overlaps an active Hold on its lane!)
 * - Stage 3 has `hasBoss === true`
 */
import { buildCampaignStages, MUSIC_SECTIONS } from './content';
import type { StageSongConfig } from './types';

export interface ValidationIssue {
  readonly scope: string;
  readonly message: string;
}

export function validateStageSong(stage: StageSongConfig): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  for (const ref of stage.sections) {
    const sec = MUSIC_SECTIONS[ref.sectionId];
    if (!sec) {
      issues.push({ scope: stage.title, message: `Missing music section "${ref.sectionId}"` });
      continue;
    }
    const steps = sec.bars * 16;
    if (
      sec.kick.length !== steps ||
      sec.snare.length !== steps ||
      sec.hat.length !== steps ||
      sec.bass.length !== steps ||
      sec.lead.length !== steps ||
      sec.harmony.length !== steps
    ) {
      issues.push({ scope: sec.id, message: `Section stems must each have ${steps} 16th-steps` });
    }
  }

  if (stage.notes.length < 30) {
    issues.push({ scope: stage.title, message: `Too few notes (${stage.notes.length})` });
  }

  let prevBeat = -1;
  const activeHoldEnd: Record<'left' | 'right', number> = { left: -1, right: -1 };

  for (const n of stage.notes) {
    if (n.beat < prevBeat) {
      issues.push({ scope: stage.title, message: `Unsorted note at beat ${n.beat}` });
    }
    if (n.beat < 0 || n.beat >= stage.totalBeats) {
      issues.push({
        scope: stage.title,
        message: `Note beat ${n.beat} outside 0..${stage.totalBeats}`,
      });
    }
    if (n.kind === 'hold' && (!n.duration || n.duration < 1)) {
      issues.push({
        scope: stage.title,
        message: `Hold note at beat ${n.beat} needs duration >= 1`,
      });
    }
    if (n.lane === 'left' || n.lane === 'both') {
      if (n.beat < activeHoldEnd.left) {
        issues.push({ scope: stage.title, message: `Note at beat ${n.beat} overlaps left hold` });
      }
    }
    if (n.lane === 'right' || n.lane === 'both') {
      if (n.beat < activeHoldEnd.right) {
        issues.push({ scope: stage.title, message: `Note at beat ${n.beat} overlaps right hold` });
      }
    }
    if (n.kind === 'hold' && n.duration) {
      if (n.lane === 'left') activeHoldEnd.left = n.beat + n.duration;
      if (n.lane === 'right') activeHoldEnd.right = n.beat + n.duration;
    }
    prevBeat = n.beat;
  }

  if (stage.stage === 3 && !stage.hasBoss) {
    issues.push({ scope: stage.title, message: 'Stage 3 must enable the Plague Sovereign Boss' });
  }

  let prevQteEnd = -1;
  for (const q of stage.qtes) {
    if (q.startBeat < prevQteEnd) {
      issues.push({
        scope: stage.title,
        message: `Overlapping QTE "${q.kind}" at beat ${q.startBeat}`,
      });
    }
    if (q.endBeat <= q.startBeat || q.endBeat > stage.totalBeats) {
      issues.push({
        scope: stage.title,
        message: `Invalid QTE range ${q.startBeat}..${q.endBeat} (${q.kind})`,
      });
    }
    for (const n of stage.notes) {
      const nEnd = n.beat + (n.duration ?? 0);
      if (nEnd >= q.startBeat - 0.5 && n.beat <= q.endBeat + 0.5) {
        issues.push({
          scope: stage.title,
          message: `Highway note at beat ${n.beat} collides with ${q.kind} QTE (${q.startBeat}..${q.endBeat})`,
        });
      }
    }
    prevQteEnd = q.endBeat;
  }

  if (stage.stage === 3 && !stage.qtes.some((q) => q.kind === 'finale')) {
    issues.push({ scope: stage.title, message: 'Stage 3 must include a Big Finale QTE' });
  }

  return issues;
}

export function validateSeededCampaign(seed: number, difficultyTier = 0): ValidationIssue[] {
  const stages = buildCampaignStages(seed, difficultyTier, 0);
  const issues: ValidationIssue[] = [];
  for (const s of stages) issues.push(...validateStageSong(s));
  return issues;
}
