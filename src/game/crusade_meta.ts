/**
 * Hero Candidate Draft, Between-Mission Checkpoint Auto-Save & Audio Preference.
 * Pure TypeScript with guarded `localStorage` so headless Node tests run cleanly.
 */
import { REINCARNATION_QUIRKS } from './crusade_content';
import type {
  BlessingId,
  CrusadeMissionIndex,
  CrusadeRunState,
  CrusadeSaveCheckpoint,
  HeroClassId,
  RolledHeroCandidate,
} from './crusade_types';
import { createRng } from './rng';

export const CRUSADE_RUN_SAVE_KEY = 'space_orc_crusade_run_v1';
export const CRUSADE_AUDIO_MUTE_KEY = 'space_orc_crusade_muted_v1';

/** Fixed balanced baseline constants (all classes & units unlocked from run 1). */
export const BASE_DRAFT_REROLLS = 2;
export const BASE_WARBAND_POP_CAP = 12;
export const BASE_STARTING_SCRAP = 100;
export const HERO_REZ_SECONDS = 15;

const ORC_FIRST_NAMES = [
  'Gorgutz',
  'Skarfang',
  'Brazgok',
  'Krak-Teef',
  'Zog-Iron',
  'Maw-Rippa',
  'Thrag-Boom',
  'Grim-Lug',
  'Snaggle-Wrench',
  'Vrak-Skull',
  'Dakka-Dan',
  'Ruk-Jaw',
] as const;

const ORC_EPITHETS = [
  'da Loud',
  'da Un-Flat',
  'da Twice-Dropped',
  'da Shiny-Hater',
  'da Duct-Taped',
  'da Purple-ish',
  'da Boom-Bringa',
  'da Ankle-Bita',
] as const;

const ALL_HERO_CLASSES: readonly HeroClassId[] = ['megaboss', 'kommando', 'scrapmek'];

export function loadAudioMuted(): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(CRUSADE_AUDIO_MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveAudioMuted(muted: boolean): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(CRUSADE_AUDIO_MUTE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage quota / privacy errors cleanly.
  }
}

export function saveCrusadeCheckpoint(
  run: CrusadeRunState,
  nextMissionIndex?: CrusadeMissionIndex,
): void {
  if (typeof localStorage === 'undefined') return;
  if (!run.heroCandidate) return;
  const idx = nextMissionIndex ?? run.missionIndex;
  const snap: CrusadeSaveCheckpoint = {
    seed: run.seed,
    tier: run.tier,
    actIndex: run.actIndex,
    missionIndex: idx,
    heroCandidate: run.heroCandidate,
    blessings: [...run.blessings],
    totalTime: run.totalTime,
    kills: run.kills,
    outpostsCaptured: run.outpostsCaptured,
    cagesFreed: run.cagesFreed,
  };
  try {
    localStorage.setItem(CRUSADE_RUN_SAVE_KEY, JSON.stringify(snap));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export function loadCrusadeCheckpoint(): CrusadeSaveCheckpoint | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CRUSADE_RUN_SAVE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<CrusadeSaveCheckpoint>;
    if (
      typeof p.seed !== 'number' ||
      typeof p.missionIndex !== 'number' ||
      p.missionIndex < 0 ||
      p.missionIndex > 9 ||
      !p.heroCandidate ||
      !ALL_HERO_CLASSES.includes(p.heroCandidate.classId)
    ) {
      return null;
    }
    return {
      seed: p.seed,
      tier: Math.max(0, Math.min(5, Math.floor(p.tier ?? 0))),
      actIndex: p.actIndex,
      missionIndex: Math.floor(p.missionIndex) as CrusadeMissionIndex,
      heroCandidate: p.heroCandidate,
      blessings: Array.isArray(p.blessings) ? (p.blessings as BlessingId[]) : [],
      totalTime: Math.max(0, Number(p.totalTime ?? 0)),
      kills: Math.max(0, Math.floor(p.kills ?? 0)),
      outpostsCaptured: Math.max(0, Math.floor(p.outpostsCaptured ?? 0)),
      cagesFreed: Math.max(0, Math.floor(p.cagesFreed ?? 0)),
    };
  } catch {
    return null;
  }
}

export function clearCrusadeCheckpoint(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(CRUSADE_RUN_SAVE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

/** Rolls 3 hero candidates showcasing all 3 Space Orc Hero classes with random quirks. */
export function rollHeroCandidates(seed: number): RolledHeroCandidate[] {
  const rng = createRng(seed);
  const pool = ALL_HERO_CLASSES;
  const usedNames = new Set<string>();
  const usedQuirks = new Set<string>();
  const out: RolledHeroCandidate[] = [];

  for (let i = 0; i < 3; i++) {
    let pickedClass: HeroClassId = pool[(i + rng.int(pool.length)) % pool.length] ?? 'megaboss';
    const chosenClasses = new Set(out.map((c) => c.classId));
    if (chosenClasses.has(pickedClass) && chosenClasses.size < pool.length) {
      const missing = pool.find((c) => !chosenClasses.has(c));
      if (missing) pickedClass = missing;
    }

    const fallbackQuirk = REINCARNATION_QUIRKS[0];
    if (!fallbackQuirk) throw new Error('REINCARNATION_QUIRKS must not be empty');
    let quirk = REINCARNATION_QUIRKS[rng.int(REINCARNATION_QUIRKS.length)] ?? fallbackQuirk;
    for (let attempt = 0; attempt < 10; attempt++) {
      const q = REINCARNATION_QUIRKS[rng.int(REINCARNATION_QUIRKS.length)] ?? fallbackQuirk;
      if (!usedQuirks.has(q.id)) {
        quirk = q;
        usedQuirks.add(q.id);
        break;
      }
    }

    let fullName = 'Gorgutz da Loud';
    for (let attempt = 0; attempt < 12; attempt++) {
      const fn = ORC_FIRST_NAMES[rng.int(ORC_FIRST_NAMES.length)] ?? 'Gorgutz';
      const ep = ORC_EPITHETS[rng.int(ORC_EPITHETS.length)] ?? 'da Loud';
      const candidate = `${fn} ${ep}`;
      if (!usedNames.has(candidate)) {
        fullName = candidate;
        usedNames.add(candidate);
        break;
      }
    }

    out.push({
      classId: pickedClass,
      name: fullName,
      quirk,
      seed: 1 + rng.int(999_998),
    });
  }

  return out;
}
