/**
 * Encounter & Stage Validator for Patapon-Style Space Orc Rhythm Commander.
 * Runs as part of `npm run check`:
 * - Every music section exists with matching 16th-step arrays
 * - Encounters sit in monotonic column order, cells are reachable inside stageGoalPos
 * - Call-outs never overlap and every enemy telegraph lands a full call bar ahead
 * - Every stage is verified beatable with ONLY the starting three chants (`march`, `attack`, `defend`)!
 */
import { simulateBotRun } from './bots';
import { INITIAL_KNOWN_COMMANDS, STARTER_COMMANDS } from './chant';
import { buildCampaignStages, MUSIC_SECTIONS } from './content';
import type { CommandId, StageConfig } from './types';

export interface ValidationIssue {
  readonly scope: string;
  readonly message: string;
}

export function validateStageConfig(
  stage: StageConfig,
  knownBeforeStage?: ReadonlySet<CommandId>,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const available = new Set<CommandId>(knownBeforeStage ?? INITIAL_KNOWN_COMMANDS);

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
      // R5 Item 20: Verify every enemy signature pattern has a valid answer among chants
      // the player can have unlocked by this point in the campaign!
      if (e.kind === 'shield_bearer' && !available.has('volley') && !available.has('charge')) {
        issues.push({
          scope: stage.title,
          message: `Shield-Bearer in "${enc.phrase.id}" requires Volley or Charge to be learnable beforehand`,
        });
      }
      if (e.kind === 'mortar' && !available.has('retreat')) {
        issues.push({
          scope: stage.title,
          message: `Mortar in "${enc.phrase.id}" requires Retreat to be learnable beforehand`,
        });
      }
      if (
        e.kind === 'champion' &&
        (!available.has('defend') || !available.has('retreat') || !available.has('volley'))
      ) {
        issues.push({
          scope: stage.title,
          message: `Champion in "${enc.phrase.id}" requires Defend, Retreat, and Volley to be learnable beforehand`,
        });
      }
    }
    // Cell freed in this encounter unlocks its chant for all subsequent encounters & stages!
    if (enc.phrase.cell) {
      available.add(enc.phrase.cell.teachesCommand);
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
  const available = new Set<CommandId>(INITIAL_KNOWN_COMMANDS);
  for (const s of stages) {
    issues.push(...validateStageConfig(s, available));
    for (const enc of s.encounters) {
      if (enc.phrase.cell) available.add(enc.phrase.cell.teachesCommand);
    }
  }

  if (verifyStarterBeatability) {
    const tacFull = simulateBotRun(seed, 'tactician', { difficultyTier });
    if (tacFull.telegraphConflicts > 0) {
      issues.push({
        scope: `seed ${seed} T${difficultyTier}`,
        message: `Detected ${tacFull.telegraphConflicts} bar(s) with conflicting heavy telegraphs`,
      });
    }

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
