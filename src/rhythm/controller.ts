/**
 * Top-level runtime controller for Space Orc Rhythm Commander (Battlefield-as-Note-Highway).
 */
import type { PaintedArtBank } from '../render/art_bank';
import { RhythmAudioEngine } from './audio';
import { createRhythmHud, type RhythmHudController } from './hud';
import { attachRhythmInput } from './input';
import {
  buyWarCampUpgrade,
  getCommanderRerolls,
  loadMetaSave,
  saveMetaSave,
  type MetaUpgradeId,
} from './meta';
import { renderRhythmFrame } from './render';
import {
  applySuggestedCalibration,
  cashOutAtLull,
  createRhythmRun,
  getActiveQte,
  getCurrentStage,
  hasBoon,
  isInStealthSilence,
  isPlasmaAwaitingParry,
  pickLullBoon,
  pressLaneInput,
  pressParryInput,
  releaseLaneInput,
  releaseLaneWhilePaused,
  rerollCommanderDraft,
  selectCommander,
  setAssistMode,
  stepRhythmRun,
  swipeChainPoint,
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
  let rerollsAtCampOpen = 0;
  let stalledSec = 0;
  let calibrationSamples: number[] = [];

  const getAudioSnapshot = () => ({
    bpm: run.bpm,
    stage: getCurrentStage(run),
    isLull: run.phase === 'lull',
    heat: run.heat,
    rescuedCells: run.rescuedCells,
    hasGunnerStem: hasBoon(run, 'gunner_stem'),
    softCue: Boolean(run.commander?.trait.softAudioCue),
    missDuck: run.missDuckTimer > 0,
    inStealth: isInStealthSilence(run),
  });

  const syncAudioClockToStage = (): void => {
    if (run.phase === 'playing') {
      audio.startStageClock(run.bpm, run.stageBeat, getAudioSnapshot, meta.calibrationMs);
    } else if (run.phase === 'lull') {
      audio.startStageClock(run.bpm, run.lullLoopBeat, getAudioSnapshot, meta.calibrationMs);
    } else if (run.phase === 'calibrating') {
      audio.startCalibration(100);
    } else {
      audio.stop();
    }
  };

  const simCallbacks: SimEventCallbacks = {
    onNoteHit: (kind, lane, judge) => audio.playNoteHit(kind, lane, judge),
    onHoldComplete: () => audio.playHoldComplete(),
    onNoteMiss: () => audio.playNoteMiss(),
    onTradeHit: () => audio.playTradeHit(),
    onEmptyTap: (lane) => audio.playEmptyTap(lane),
    onChantBack: () => audio.playChantBack(),
    onOverdrive: () => audio.playOverdrive(),
    onFinaleBoom: () => audio.playFinaleBoom(),
    onQteStep: (kind, progress) => audio.playQteStep(kind, progress),
    onQteSuccess: (kind) => audio.playQteSuccess(kind),
    onQteFail: (kind) => audio.playQteFail(kind),
    onPhaseChange: () => syncAudioClockToStage(),
  };

  const beatAt = (timeStamp: number): number | undefined =>
    run.phase === 'playing'
      ? (audio.beatAtPerfTime(timeStamp, meta.calibrationMs) ?? undefined)
      : undefined;

  const isLivePhase = (): boolean => run.phase === 'playing' || run.phase === 'lull';

  const acceptGameplayInput = (): boolean => {
    audio.unlock();
    return !audio.isClockStalled();
  };

  const handleCalibrationTap = (timeStamp: number): void => {
    audio.unlock();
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
    onLaneDown: (lane, t) => {
      if (!acceptGameplayInput()) return;
      pressLaneInput(run, meta, lane, beatAt(t), simCallbacks);
    },
    onLaneUp: (lane, t) => {
      if (audio.isClockStalled()) {
        releaseLaneWhilePaused(run, lane);
        return;
      }
      releaseLaneInput(run, meta, lane, beatAt(t), simCallbacks);
    },
    onParry: (lane, t) => {
      if (!acceptGameplayInput()) return;
      pressParryInput(run, meta, lane, beatAt(t), simCallbacks);
    },
    onChainSwipe: (nx, ny) => {
      if (!acceptGameplayInput()) return;
      swipeChainPoint(run, nx, ny, simCallbacks);
    },
    isPlasmaAwaiting: (lane, t) => isPlasmaAwaitingParry(run, lane, beatAt(t)),
    isChainActive: () => getActiveQte(run)?.kind === 'chain',
    onOverdrive: () => {
      if (!acceptGameplayInput()) return;
      triggerOverdrive(run, simCallbacks);
    },
    onCalibrationTap: handleCalibrationTap,
    isCalibrating: () => run.phase === 'calibrating',
  });

  const hud: RhythmHudController = createRhythmHud(hudRoot, {
    getRun: () => run,
    getMeta: () => meta,
    getCalibrationSamples: () => calibrationSamples,
    onLaneDown: (lane, t) => {
      if (!acceptGameplayInput()) return;
      pressLaneInput(run, meta, lane, beatAt(t), simCallbacks);
    },
    onLaneUp: (lane, t) => {
      if (audio.isClockStalled()) {
        releaseLaneWhilePaused(run, lane);
        return;
      }
      releaseLaneInput(run, meta, lane, beatAt(t), simCallbacks);
    },
    onParry: (lane, t) => {
      if (!acceptGameplayInput()) return;
      pressParryInput(run, meta, lane, beatAt(t), simCallbacks);
    },
    isPlasmaAwaiting: (lane, t) => isPlasmaAwaitingParry(run, lane, beatAt(t)),
    onOverdrive: () => {
      if (!acceptGameplayInput()) return;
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
      const next = Math.max(0, Math.min(meta.highestDifficultyTier, tier));
      if (next === meta.selectedDifficultyTier) return;
      meta.selectedDifficultyTier = next;
      saveMetaSave(meta);
      const draft = run;
      run = createRhythmRun(meta, draft.seed);
      run.commanderChoices = draft.commanderChoices;
      run.rerollsLeft = draft.rerollsLeft;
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
      rerollsAtCampOpen = getCommanderRerolls(meta);
      audio.stop();
      if (returnPhaseFromOverlay === 'commander_draft' && run.phase !== 'commander_draft') {
        run = createRhythmRun(meta);
      }
      run.phase = 'war_camp';
    },
    onCloseWarCamp: () => {
      if (returnPhaseFromOverlay === 'commander_draft') {
        run.rerollsLeft += Math.max(0, getCommanderRerolls(meta) - rerollsAtCampOpen);
      }
      run.phase = returnPhaseFromOverlay;
    },
    onBuyUpgrade: (id: MetaUpgradeId) => {
      buyWarCampUpgrade(meta, id);
    },
    onToggleAssist: () => {
      meta.assistMode = !meta.assistMode;
      setAssistMode(run, meta.assistMode);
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
      audio.unlock();
      meta.calibrationMs = Math.max(-250, Math.min(250, meta.calibrationMs + delta));
      saveMetaSave(meta);
    },
    onAdjustVisualOffsetMs: (delta) => {
      audio.unlock();
      meta.visualOffsetMs = Math.max(-150, Math.min(150, meta.visualOffsetMs + delta));
      saveMetaSave(meta);
    },
    onApplyAutoCalibration: () => {
      applySuggestedCalibration(run, meta);
      if (run.phase === 'playing') {
        audio.recalibrate(run.stageBeat, meta.calibrationMs);
      } else if (run.phase === 'lull') {
        audio.recalibrate(run.lullLoopBeat, meta.calibrationMs);
      }
    },
    onExitToMissions: () => {
      audio.stop();
      onExitToMissions();
    },
    isPausedForAudio: () => stalledSec > 0.4,
  });

  if (import.meta.env.DEV) {
    (window as unknown as { __rhythm?: unknown }).__rhythm = {
      getRun: () => run,
      meta,
    };
  }

  const onVisibility = (): void => {
    if (document.hidden) audio.suspend();
    else audio.unlock();
  };
  document.addEventListener('visibilitychange', onVisibility);

  return {
    updateAndRender(ctx, cssW, cssH, dpr, dt, art): void {
      if (isLivePhase()) {
        audio.ensureAnchored(
          run.phase === 'lull' ? run.lullLoopBeat : run.stageBeat,
          meta.calibrationMs,
        );
      } else if (run.phase === 'calibrating') {
        audio.ensureAnchored(0);
      }
      const stalled = (isLivePhase() || run.phase === 'calibrating') && audio.isClockStalled();
      stalledSec = stalled ? stalledSec + dt : 0;
      const audioBeat = isLivePhase()
        ? (audio.getCurrentBeat(meta.calibrationMs) ?? undefined)
        : undefined;
      stepRhythmRun(run, meta, stalled ? 0 : dt, audioBeat, simCallbacks);

      // Calibration taps measure against the raw click (calibrationMs = 0), so the
      // visual calibration ring shifts ONLY by picture-lag (`visualOffsetMs`).
      const calBeat =
        run.phase === 'calibrating' ? audio.getCurrentBeat(-meta.visualOffsetMs) : null;
      renderRhythmFrame(ctx, cssW, cssH, dpr, run, art, calBeat);
      hud.sync();
    },

    destroy(): void {
      document.removeEventListener('visibilitychange', onVisibility);
      audio.stop();
      detachInput();
      hud.destroy();
    },
  };
}
