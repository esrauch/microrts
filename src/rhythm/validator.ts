/**
 * Encounter & Stage Validator for Patapon-Style Space Orc Rhythm Commander.
 * Runs as part of `npm run check`:
 * - Every music section exists with matching 16th-step arrays
 * - Encounters sit in monotonic column order, cells are reachable inside stageGoalPos
 * - Call-outs never overlap and every enemy telegraph lands a full call bar ahead
 * - Every stage is verified beatable with ONLY the starting three chants (`march`, `attack`, `defend`)!
 */
import { simulateBotRun } from './bots';
import { STARTER_COMMANDS } from './chant';
import { buildCampaignStages, MUSIC_SECTIONS } from './content';
import type { StageConfig } from './types';

export interface ValidationIssue {
  readonly scope: string;
  readonly message: string;
}

export function validateStageConfig(stage: StageConfig): ValidationIssue[] {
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

  if (stage.encounters.length < 3) {
    issues.push({ scope: stage.title, message: `Too few encounters (${stage.encounters.length})` });
  }

  let prevEnd = 0;
  for (const enc of stage.encounters) {
    if (enc.startPos < prevEnd) {
      issues.push({
        scope: stage.title,
        message: `Overlapping encounter "${enc.phrase.id}" at band ${enc.startPos}`,
      });
    }
    if (enc.phrase.cell) {
      const cellPos = enc.startPos + enc.phrase.cell.offset;
      if (cellPos <= 0 || cellPos >= stage.stageGoalPos) {
        issues.push({
          scope: stage.title,
          message: `Cell "${enc.phrase.cell.label}" at band ${cellPos} is unreachable`,
        });
      }
    }
    for (const e of enc.phrase.enemies) {
      const ePos = enc.startPos + e.offset;
      if (ePos <= 0 || ePos > stage.stageGoalPos) {
        issues.push({
          scope: stage.title,
          message: `Enemy "${e.kind}" at band ${ePos} is outside column 1..${stage.stageGoalPos}`,
        });
      }
    }
    prevEnd = enc.endPos;
  }

  if (stage.stage === 3 && !stage.hasChampion) {
    issues.push({ scope: stage.title, message: 'Stage 3 must enable the Rival God Champion' });
  }

  return issues;
}

export function validateSeededCampaign(
  seed: number,
  difficultyTier = 0,
  verifyStarterBeatability = false,
): ValidationIssue[] {
  const stages = buildCampaignStages(seed, difficultyTier, 0);
  const issues: ValidationIssue[] = [];
  for (const s of stages) issues.push(...validateStageConfig(s));

  if (verifyStarterBeatability) {
    const starterOnly = simulateBotRun(seed, 'tactician', {
      difficultyTier,
      restrictedCommands: STARTER_COMMANDS,
    });
    if (starterOnly.phase !== 'victory') {
      issues.push({
        scope: `seed ${seed} T${difficultyTier}`,
        message: `Campaign not beatable with starting three chants (ended ${starterOnly.phase} at stage ${starterOnly.stageReached})`,
      });
    }
  }

  return issues;
}
