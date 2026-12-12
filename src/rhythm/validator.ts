/**
 * Pure campaign & wave validator for Space Orc Rhythm Commander.
 * Verifies every generated 3-stage tactical campaign across seeds and tiers:
 * - Every stage groove exists in MUSIC_GROOVES with consistent 16-step bar lengths
 * - Every wave has valid enemy rows/HP, >= 1 hostile unit, and staggered initial cooldowns
 * - Stage 3 Wave 3 always features the Plague Sovereign Boss
 */
import { buildCampaignStages, MUSIC_GROOVES } from './content';
import type { StageConfig } from './types';

export interface ValidationIssue {
  readonly scope: string;
  readonly message: string;
}

export function validateStageConfig(stage: StageConfig): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const groove = MUSIC_GROOVES[stage.grooveId];
  if (!groove) {
    issues.push({ scope: stage.title, message: `Missing groove "${stage.grooveId}"` });
  } else {
    const steps = groove.bars * 16;
    if (
      groove.kick.length !== steps ||
      groove.backbeat.length !== steps ||
      groove.hat.length !== steps ||
      groove.bass.length !== steps ||
      groove.brassStem.length !== steps
    ) {
      issues.push({ scope: groove.id, message: `Groove stems must each have ${steps} 16th-steps` });
    }
    if (groove.leadRiff.length < 4) {
      issues.push({ scope: groove.id, message: 'Groove leadRiff must contain at least 4 notes' });
    }
  }

  for (const w of stage.waves) {
    const hostiles = w.spawns.filter((s) => s.kind !== 'cell');
    if (hostiles.length === 0) {
      issues.push({ scope: w.id, message: 'Wave has no hostile enemies' });
    }
    for (const sp of w.spawns) {
      if (sp.hp <= 0) issues.push({ scope: w.id, message: `${sp.kind} has non-positive HP` });
      if (sp.row < 0 || sp.row > 3) {
        issues.push({ scope: w.id, message: `${sp.kind} row ${sp.row} outside 0..3` });
      }
      if (sp.initialCooldown < 1) {
        issues.push({ scope: w.id, message: `${sp.kind} initialCooldown must be >= 1` });
      }
    }
    const mortars = w.spawns.filter((s) => s.kind === 'mortar');
    if (mortars.length >= 2) {
      const cooldowns = new Set(mortars.map((m) => m.initialCooldown));
      if (cooldowns.size < mortars.length) {
        issues.push({ scope: w.id, message: 'Two mortars share identical initialCooldown' });
      }
    }
  }

  if (stage.stage === 3) {
    const finalWave = stage.waves[2];
    if (!finalWave.spawns.some((s) => s.kind === 'boss')) {
      issues.push({ scope: finalWave.id, message: 'Stage 3 Wave 3 must spawn a Boss' });
    }
  }

  return issues;
}

export function validateSeededCampaign(seed: number, difficultyTier = 0): ValidationIssue[] {
  const stages = buildCampaignStages(seed, difficultyTier, 0);
  const issues: ValidationIssue[] = [];
  for (const s of stages) {
    issues.push(...validateStageConfig(s));
  }
  return issues;
}
