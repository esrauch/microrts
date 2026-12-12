/**
 * Top-level runtime controller for Space Orc Rhythm Commander mode.
 * Mounts onto the existing `#game` canvas and `#hud-root` container cleanly,
 * so `src/main.ts` can toggle seamlessly between Classic Missions 1–4 and Rhythm Commander.
 */
import type { PaintedArtBank } from '../render/art_bank';
import { RhythmAudioEngine } from './audio';
import { createRhythmHud, type RhythmHudController } from './hud';
import { attachRhythmInput } from './input';
import { buyWarCampUpgrade, loadMetaSave, saveMetaSave, type MetaUpgradeId } from './meta';
import { renderRhythmFrame } from './render';
import {
  applySuggestedCalibration,
  cashOutAtLull,
  createRhythmRun,
  dragPlayfieldChain,
  getCurrentStage,
  hasBoon,
  hitStrikeButton,
  pickLullBoon,
  rerollCommanderDraft,
  selectCommander,
  setGuardButton,
  shiftWarbandLane,
  stepRhythmRun,
  tapPlayfield,
  triggerOverdrive,
  type SimEventCallbacks,
} from './sim';
import type { MetaSaveState, RhythmPhase, RhythmRunState } from './types';

export const CALIBRATION_TAPS = 8;

export interface RhythmModeController {
  updateAndRender(
    ctx: CanvasRenderingContext2D,
    cssW: number,
    cssH: number,
    dpr: number,
    dt: number,
    art: PaintedArtBank,
  ): void;
  destroy(): void;
}

export function mountRhythmCommander(
  canvas: HTMLCanvasElement,
  hudRoot: HTMLElement,
  onExitToMissions: () => void,
): RhythmModeController {
  const meta: MetaSaveState = loadMetaSave();
  let run: RhythmRunState = createRhythmRun(meta);
  const audio = new RhythmAudioEngine();
  audio.setMuted(meta.muted);

  let returnPhaseFromOverlay: RhythmPhase = 'commander_draft';
  let calibrationSamples: number[] = [];

  const getAudioSnapshot = () => ({
    bpm: run.bpm,
    stage: getCurrentStage(run),
    isLull: run.phase === 'lull',
    heat: run.heat,
    rescuedCells: run.rescuedCells,
    hasGunnerStem: hasBoon(run, 'gunner_stem'),
    softCue: Boolean(run.commander?.trait.softAudioCue),
    chantActive: run.heat >= 60 || run.chantBackTimer > 0,
    lullIndex: run.stageIndex,
  });

  const syncAudioClockToStage = (): void => {
    if (run.phase === 'playing' || run.phase === 'sudden_death') {
      audio.startStageClock(run.bpm, run.stageBeat, getAudioSnapshot);
    } else if (run.phase === 'lull') {
      audio.startStageClock(run.bpm, 0, getAudioSnapshot);
    } else if (run.phase === 'calibrating') {
      audio.startCalibration(100);
    } else {
      audio.stop();
    }
  };

  const simCallbacks: SimEventCallbacks = {
    onStrike: (judge) => audio.playStrike(judge),
    onGuard: (judge) => audio.playGuard(judge),
    onChantBack: () => audio.playChantBack(),
    onQteResult: (_kind, judge) => audio.playStrike(judge),
    onOverdrive: () => audio.playOverdrive(),
    onFinaleBoom: () => audio.playFinaleBoom(),
    onPhaseChange: () => syncAudioClockToStage(),
  };

  /** Stage beat the player was hearing when the input event fired. */
  const beatAt = (timeStamp: number): number | undefined =>
    run.phase === 'playing' || run.phase === 'sudden_death'
      ? (audio.beatAtPerfTime(timeStamp, meta.calibrationMs) ?? undefined)
      : undefined;

  const handleCalibrationTap = (timeStamp: number): void => {
    const beat = audio.beatAtPerfTime(timeStamp, 0);
    if (beat === null) return;
    const nearest = Math.round(beat);
    const errMs = Math.round((beat - nearest) * (60 / 100) * 1000);
    if (Math.abs(errMs) > 260) return;
    calibrationSamples.push(errMs);
    if (calibrationSamples.length >= CALIBRATION_TAPS) {
      const sorted = [...calibrationSamples].sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
      meta.calibrationMs = Math.max(-250, Math.min(250, Math.round(median / 5) * 5));
      saveMetaSave(meta);
      calibrationSamples = [];
      run.phase = returnPhaseFromOverlay;
      syncAudioClockToStage();
    }
  };

  const detachInput = attachRhythmInput(canvas, {
    onPlayfieldTap: (nx, ny, t) => {
      audio.unlock();
      const hitsBefore = run.qtes.reduce((sum, q) => sum + q.chainHits.length, 0);
      tapPlayfield(run, meta, nx, ny, beatAt(t), simCallbacks);
      const hitsAfter = run.qtes.reduce((sum, q) => sum + q.chainHits.length, 0);
      return hitsAfter > hitsBefore;
    },
    onPlayfieldDrag: (nx, ny, t) => dragPlayfieldChain(run, meta, nx, ny, beatAt(t), simCallbacks),
    onStrike: (t) => {
      audio.unlock();
      hitStrikeButton(run, meta, beatAt(t), simCallbacks);
    },
    onGuardChange: (held, t) => {
      audio.unlock();
      setGuardButton(run, meta, held, beatAt(t), simCallbacks);
    },
    onOverdrive: () => {
      audio.unlock();
      triggerOverdrive(run, simCallbacks);
    },
    onShiftLane: (lane, t) => {
      audio.unlock();
      shiftWarbandLane(run, meta, lane, beatAt(t), simCallbacks);
    },
    onCalibrationTap: handleCalibrationTap,
    isCalibrating: () => run.phase === 'calibrating',
  });

  const hud: RhythmHudController = createRhythmHud(hudRoot, {
    getRun: () => run,
    getMeta: () => meta,
    getCalibrationSamples: () => calibrationSamples,
    onStrike: (t) => {
      audio.unlock();
      hitStrikeButton(run, meta, beatAt(t), simCallbacks);
    },
    onGuardChange: (held, t) => {
      audio.unlock();
      setGuardButton(run, meta, held, beatAt(t), simCallbacks);
    },
    onOverdrive: () => {
      audio.unlock();
      triggerOverdrive(run, simCallbacks);
    },
    onSelectCommander: (index) => {
      audio.unlock();
      selectCommander(run, meta, index, simCallbacks);
    },
    onRerollCommanders: () => {
      rerollCommanderDraft(run, meta);
    },
    onSelectDifficultyTier: (tier) => {
      meta.selectedDifficultyTier = Math.max(0, Math.min(meta.highestDifficultyTier, tier));
      saveMetaSave(meta);
      run = createRhythmRun(meta);
    },
    onPickLullBoon: (index) => {
      audio.unlock();
      pickLullBoon(run, index, simCallbacks);
    },
    onCashOut: () => {
      cashOutAtLull(run, meta, simCallbacks);
    },
    onStartNewRun: () => {
      audio.stop();
      run = createRhythmRun(meta);
    },
    onOpenWarCamp: () => {
      returnPhaseFromOverlay =
        run.phase === 'commander_draft' || run.phase === 'victory' || run.phase === 'defeat'
          ? run.phase
          : 'commander_draft';
      audio.stop();
      run.phase = 'war_camp';
    },
    onCloseWarCamp: () => {
      if (returnPhaseFromOverlay === 'commander_draft') {
        run = createRhythmRun(meta);
      } else {
        run.phase = returnPhaseFromOverlay;
      }
    },
    onBuyUpgrade: (id: MetaUpgradeId) => {
      buyWarCampUpgrade(meta, id);
    },
    onToggleAssist: () => {
      meta.assistMode = !meta.assistMode;
      run.assistMode = meta.assistMode;
      saveMetaSave(meta);
    },
    onToggleMute: () => {
      meta.muted = !meta.muted;
      audio.setMuted(meta.muted);
      saveMetaSave(meta);
    },
    onOpenCalibration: () => {
      audio.unlock();
      returnPhaseFromOverlay = run.phase === 'calibrating' ? 'commander_draft' : run.phase;
      calibrationSamples = [];
      run.phase = 'calibrating';
      audio.startCalibration(100);
    },
    onCloseCalibration: () => {
      run.phase = returnPhaseFromOverlay;
      syncAudioClockToStage();
    },
    onCalibrationTap: handleCalibrationTap,
    onAdjustCalibrationMs: (delta) => {
      meta.calibrationMs = Math.max(-250, Math.min(250, meta.calibrationMs + delta));
      saveMetaSave(meta);
    },
    onAdjustVisualOffsetMs: (delta) => {
      meta.visualOffsetMs = Math.max(-150, Math.min(150, meta.visualOffsetMs + delta));
      saveMetaSave(meta);
    },
    onApplyAutoCalibration: () => {
      applySuggestedCalibration(run, meta);
    },
    onExitToMissions: () => {
      audio.stop();
      onExitToMissions();
    },
  });

  if (import.meta.env.DEV) {
    // Dev-only handle so playtests can inspect or drive the live run (e.g. with a bot).
    (window as unknown as { __rhythm?: unknown }).__rhythm = {
      getRun: () => run,
      meta,
    };
  }

  return {
    updateAndRender(ctx, cssW, cssH, dpr, dt, art): void {
      if (run.phase === 'playing' || run.phase === 'sudden_death' || run.phase === 'lull') {
        audio.ensureAnchored(run.phase === 'lull' ? run.lullLoopBeat : run.stageBeat);
      } else if (run.phase === 'calibrating') {
        audio.ensureAnchored(0);
      }
      const audioBeat =
        run.phase === 'playing' || run.phase === 'sudden_death' || run.phase === 'lull'
          ? (audio.getCurrentBeat(meta.calibrationMs) ?? undefined)
          : undefined;
      stepRhythmRun(run, meta, dt, audioBeat, simCallbacks);

      const calBeat =
        run.phase === 'calibrating' ? audio.getCurrentBeat(meta.visualOffsetMs) : null;
      renderRhythmFrame(ctx, cssW, cssH, dpr, run, art, calBeat);
      hud.sync();
    },

    destroy(): void {
      audio.stop();
      detachInput();
      hud.destroy();
    },
  };
}
