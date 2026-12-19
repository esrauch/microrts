/**
 * Linear Campaign Progress (Cleared Mission Checkmarks) & Audio Preference.
 * Pure TypeScript with guarded `localStorage` so headless Node tests run cleanly.
 */
import type { CrusadeMissionIndex } from './crusade_types';

export const CRUSADE_CLEARED_KEY = 'space_orc_campaign_cleared_v1';
export const CRUSADE_AUDIO_MUTE_KEY = 'space_orc_crusade_muted_v1';

/** Fixed balanced baseline RTS constants (zero random stats or meta unlocks). */
export const BASE_WARBAND_POP_CAP = 12;
export const BASE_STARTING_SCRAP = 100;
export const HERO_REZ_SECONDS = 15;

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

export function loadClearedMissions(): CrusadeMissionIndex[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CRUSADE_CLEARED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(
        parsed
          .map((n) => Math.floor(Number(n)))
          .filter((n): n is CrusadeMissionIndex => Number.isInteger(n) && n >= 0 && n <= 9),
      ),
    ).sort((a, b) => a - b);
  } catch {
    return [];
  }
}

export function markMissionCleared(missionIndex: CrusadeMissionIndex): CrusadeMissionIndex[] {
  const prev = loadClearedMissions();
  const next = Array.from(new Set([...prev, missionIndex])).sort((a, b) => a - b);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(CRUSADE_CLEARED_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors cleanly.
    }
  }
  return next;
}
