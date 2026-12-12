/**
 * Procedural phrase-locked Web Audio synth & high-precision beat clock for
 * Space Orc Rhythm Commander.
 *
 * Uses `AudioContext.currentTime` with a 100ms lookahead scheduler (25ms tick)
 * so every kick, war-drum, bass note, brass stem, and player SFX locks tightly
 * to the 4/4 phrase chart even on mobile browsers.
 */
import { LULL_MUSIC_IDS, MUSIC_PHRASES } from './content';
import type { BeatJudge, MusicPhraseSpec, StitchedStage } from './types';

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export interface RhythmAudioSnapshot {
  readonly bpm: number;
  readonly stage: StitchedStage | null;
  readonly isLull: boolean;
  readonly heat: number;
  readonly rescuedCells: number;
  readonly hasGunnerStem: boolean;
  readonly softCue: boolean;
  /** Warband chant stem joins (high Heat or a Chant-Back just landed). */
  readonly chantActive: boolean;
  /** Which lull is playing (0 after stage 1, 1 after stage 2). */
  readonly lullIndex: number;
}

export class RhythmAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private timerId: number | null = null;

  private muted = false;
  private running = false;
  private calibrationMode = false;
  /** True when startStageClock/startCalibration ran before AudioContext was running. */
  private pendingResync = false;

  /** AudioContext timestamp corresponding to stageBeat = 0 (or calibration beat = 0). */
  private anchorCtxTime = 0;
  private bpm = 100;
  private nextStepIndex = 0;

  private snapshotProvider: (() => RhythmAudioSnapshot | null) | null = null;

  /** `createContext` lets tests inject a fake AudioContext. */
  public constructor(private readonly createContext?: () => AudioContext | null) {}

  private makeContext(): AudioContext | null {
    if (this.createContext) return this.createContext();
    if (typeof window === 'undefined') return null;
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    return AudioCtor ? new AudioCtor() : null;
  }

  public unlock(): void {
    if (!this.ctx) {
      const ctx = this.makeContext();
      if (!ctx) return;
      this.ctx = ctx;
      // Whenever audio stops (suspend, iOS interruption, device switch), the clock must be
      // re-anchored to the live beat once it runs again; it would otherwise resume from
      // where it paused, behind the chart.
      ctx.addEventListener('statechange', () => {
        if (ctx.state !== 'running' && this.running) this.pendingResync = true;
      });
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.buildNoiseBuffer(this.ctx);
    }
    if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') {
      void this.ctx.resume();
    }
  }

  /** Pause audio output (e.g. while the page is hidden); `unlock()` resumes it. */
  public suspend(): void {
    if (this.ctx && this.ctx.state === 'running') {
      this.pendingResync = this.running;
      void this.ctx.suspend();
    }
  }

  /**
   * True while a clock should be running but the AudioContext can't drive it yet (not
   * running, or waiting to be re-anchored). The game pauses instead of guessing the beat.
   * False when there is no AudioContext at all (no audio support): then frame time rules.
   */
  public isClockStalled(): boolean {
    return (
      this.running && this.ctx !== null && (this.ctx.state !== 'running' || this.pendingResync)
    );
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 0.4);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.015);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public startStageClock(
    bpm: number,
    initialStageBeat: number,
    provider: () => RhythmAudioSnapshot | null,
    calibrationMs = 0,
  ): void {
    this.unlock();
    this.snapshotProvider = provider;
    this.calibrationMode = false;
    this.bpm = Math.max(60, bpm);
    const secPerBeat = 60 / this.bpm;
    if (this.ctx && this.ctx.state === 'running') {
      const heardNow = this.rawAudibleCtxTimeAt(performance.now()) ?? this.ctx.currentTime;
      // A fresh start waits until its first step can still be scheduled ahead of the
      // device clock (high output latency or a positive calibration would otherwise put
      // the count-in's first notes in the past). The chart holds at beat 0 meanwhile.
      const leadIn =
        initialStageBeat <= 0
          ? Math.max(0.04, this.ctx.currentTime - heardNow + calibrationMs / 1000 + 0.02)
          : 0;
      this.anchorCtxTime = heardNow - initialStageBeat * secPerBeat - calibrationMs / 1000 + leadIn;
      this.nextStepIndex = Math.max(0, Math.floor(initialStageBeat * 4));
      this.pendingResync = false;
    } else {
      this.pendingResync = true;
    }
    this.running = true;
    this.ensureTimer();
  }

  public startCalibration(bpm = 100): void {
    this.unlock();
    this.calibrationMode = true;
    this.snapshotProvider = null;
    this.bpm = bpm;
    if (this.ctx && this.ctx.state === 'running') {
      this.anchorCtxTime = this.ctx.currentTime + 0.08;
      this.nextStepIndex = 0;
      this.pendingResync = false;
    } else {
      this.pendingResync = true;
    }
    this.running = true;
    this.ensureTimer();
  }

  /**
   * Re-anchors the audio clock to `liveBeat` on the first frame after a suspended
   * `AudioContext` transitions to `'running'`.
   */
  public ensureAnchored(liveBeat: number, calibrationMs = 0): void {
    if (!this.running || !this.pendingResync || !this.ctx || this.ctx.state !== 'running') {
      return;
    }
    const secPerBeat = 60 / this.bpm;
    // Anchor so that getCurrentBeat(calibrationMs) resumes exactly at `liveBeat`.
    const heardNow = this.rawAudibleCtxTimeAt(performance.now()) ?? this.ctx.currentTime;
    this.anchorCtxTime = heardNow - liveBeat * secPerBeat - calibrationMs / 1000;
    this.nextStepIndex = Math.max(0, Math.floor(liveBeat * 4));
    this.pendingResync = false;
  }

  /**
   * Apply a new calibration mid-stage without moving the chart: re-anchor so that
   * getCurrentBeat(calibrationMs) still reads `liveBeat`. Steps already queued keep
   * playing and scheduling continues from the next step, so nothing is doubled.
   */
  public recalibrate(liveBeat: number, calibrationMs: number): void {
    if (!this.running || this.pendingResync || this.calibrationMode || !this.ctx) return;
    const heardNow = this.rawAudibleCtxTimeAt(performance.now());
    if (heardNow === null) return;
    this.anchorCtxTime = heardNow - (liveBeat * 60) / this.bpm - calibrationMs / 1000;
  }

  public stop(): void {
    this.running = false;
    this.calibrationMode = false;
    this.pendingResync = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  /**
   * AudioContext time that was *audible* at `perfMs` (a `performance.now()`-domain
   * timestamp, e.g. an input event's `timeStamp`). Returns `null` when the AudioContext
   * is not yet running so callers fall back cleanly instead of judging at beat 0.
   */
  public audibleCtxTimeAt(perfMs: number): number | null {
    if (!this.ctx || this.ctx.state !== 'running' || this.pendingResync) return null;
    return this.rawAudibleCtxTimeAt(perfMs);
  }

  private rawAudibleCtxTimeAt(perfMs: number): number | null {
    if (!this.ctx) return null;
    const nowPerf = performance.now();
    const safePerf = Math.abs(perfMs - nowPerf) <= 2000 ? perfMs : nowPerf;
    const ts =
      typeof this.ctx.getOutputTimestamp === 'function' ? this.ctx.getOutputTimestamp() : null;
    if (
      ts &&
      ts.contextTime !== undefined &&
      ts.performanceTime !== undefined &&
      ts.performanceTime > 0
    ) {
      return ts.contextTime + (safePerf - ts.performanceTime) / 1000;
    }
    const latency = this.ctx.outputLatency || this.ctx.baseLatency || 0;
    return this.ctx.currentTime + (safePerf - nowPerf) / 1000 - latency;
  }

  /**
   * Beat position the player was hearing at `perfMs`, compensated by `calibrationMs`.
   * Returns `null` while audio is not running so inputs fall back to `run.stageBeat`.
   */
  public beatAtPerfTime(perfMs: number, calibrationMs = 0): number | null {
    if (!this.running) return null;
    const heard = this.audibleCtxTimeAt(perfMs);
    if (heard === null) return null;
    const elapsed = heard - this.anchorCtxTime - calibrationMs / 1000;
    return Math.max(0, elapsed * (this.bpm / 60));
  }

  /** Current audible beat position, compensated by user `calibrationMs`. */
  public getCurrentBeat(calibrationMs = 0): number | null {
    return this.beatAtPerfTime(performance.now(), calibrationMs);
  }

  private ensureTimer(): void {
    if (this.timerId !== null || typeof window === 'undefined') return;
    this.timerId = window.setInterval(() => this.schedulerTick(), 25);
  }

  private schedulerTick(): void {
    if (!this.running || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    // Only ensureAnchored() (which knows the live beat) may re-anchor a pending clock.
    if (this.pendingResync) return;
    const lookaheadSec = 0.11;
    const now = this.ctx.currentTime;
    const secPerStep = 60 / this.bpm / 4; // 16th-note step

    // Cap steps scheduled per tick to keep everything strictly bounded
    let scheduled = 0;
    while (scheduled < 16) {
      const stepTime = this.anchorCtxTime + this.nextStepIndex * secPerStep;
      if (stepTime > now + lookaheadSec) break;
      if (stepTime >= now - 0.05) {
        if (this.calibrationMode) {
          if (this.nextStepIndex % 4 === 0) {
            const beatNum = Math.floor(this.nextStepIndex / 4);
            this.scheduleMetronomeClick(stepTime, beatNum % 4 === 0);
          }
        } else {
          this.scheduleSongStep(this.nextStepIndex, stepTime, secPerStep);
        }
      }
      this.nextStepIndex += 1;
      scheduled += 1;
    }
  }

  /** Music phrase playing at `beatIndex` and the beat it started on (phrase-locked). */
  private resolvePhraseForBeat(
    snap: RhythmAudioSnapshot,
    beatIndex: number,
  ): { music: MusicPhraseSpec; startBeat: number } {
    if (snap.isLull) {
      const id = LULL_MUSIC_IDS[snap.lullIndex % LULL_MUSIC_IDS.length] ?? 'lull_camp_a';
      const music = MUSIC_PHRASES[id];
      if (music) return { music, startBeat: 0 };
    }
    const stage = snap.stage;
    if (stage) {
      for (const sp of stage.phrases) {
        if (beatIndex >= sp.startBeat && beatIndex < sp.endBeat) {
          return { music: sp.music, startBeat: sp.startBeat };
        }
      }
      const last = stage.phrases[stage.phrases.length - 1];
      if (last) return { music: last.music, startBeat: last.startBeat };
    }
    const fallback = MUSIC_PHRASES['march_a'];
    if (!fallback) throw new Error('Missing march_a fallback music phrase');
    return { music: fallback, startBeat: 0 };
  }

  private scheduleSongStep(absStep: number, baseTime: number, secPerStep: number): void {
    const snap = this.snapshotProvider?.();
    if (!snap) return;

    const beatIndex = Math.floor(absStep / 4);
    const { music, startBeat } = this.resolvePhraseForBeat(snap, beatIndex);
    const phraseSteps = music.bars * 16;
    const step = (((absStep - startBeat * 4) % phraseSteps) + phraseSteps) % phraseSteps;
    const stepInBar = step % 16;

    let t = baseTime;
    if (music.feel === 'swing' && stepInBar % 2 === 1) {
      t += secPerStep * 0.24;
    }

    const cueVol = snap.softCue ? 0.45 : 1.0;
    const lullVol = snap.isLull ? 0.6 : 1.0;
    const quietVol = music.quiet ? 0.55 : 1.0;

    // Drum stem (always on): kick, war-tom snare, and a quarter-note hat that keeps the grid audible.
    const kick = music.kick[step] ?? 0;
    if (kick > 0) this.scheduleKick(t, 0.9 * kick * cueVol * lullVol * quietVol);
    const snare = music.snare[step] ?? 0;
    if (snare > 0) this.scheduleSnare(t, 0.65 * snare * cueVol * lullVol);
    const hat = music.hat[step] ?? 0;
    const gridHat = stepInBar % 4 === 0 ? (stepInBar === 0 ? 0.24 : 0.14) : 0;
    if (hat > 0 || gridHat > 0)
      this.scheduleHiHat(t, Math.max(gridHat, hat * 0.12) * cueVol * lullVol);

    // Bass stem (always on).
    const bassMidi = music.bass[step] ?? 0;
    if (bassMidi > 0) {
      this.scheduleBass(t, bassMidi, secPerStep * 1.7, (music.quiet ? 0.18 : 0.3) * lullVol);
    }

    // Lead/brass stem fades in with Heat, rescued cells, and Heavy Gunners.
    const leadMidi = music.lead[step] ?? 0;
    const leadVol = snap.isLull
      ? 0.12
      : Math.min(
          0.36,
          (snap.heat >= 25 ? 0.1 : 0) +
            (snap.heat >= 60 ? 0.08 : 0) +
            snap.rescuedCells * 0.07 +
            (snap.hasGunnerStem ? 0.12 : 0),
        );
    if (leadMidi > 0 && leadVol > 0 && !music.quiet) {
      this.scheduleBrass(t, leadMidi, secPerStep * 1.9, leadVol);
    }

    // Warband chant stem.
    const chantMidi = music.chant[step] ?? 0;
    if (chantMidi > 0 && snap.chantActive && !snap.isLull) {
      this.scheduleChant(t, chantMidi, secPerStep * 3);
    }
  }

  /** Low throaty "WAAAGH" voice: two detuned saws through a vowel-ish bandpass. */
  private scheduleChant(time: number, midi: number, dur: number): void {
    if (!this.ctx || !this.masterGain) return;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(650, time);
    filter.frequency.linearRampToValueAtTime(900, time + dur);
    filter.Q.setValueAtTime(2.2, time);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.2, time + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    filter.connect(gain);
    gain.connect(this.masterGain);
    for (const detune of [-9, 9]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(midiToHz(midi), time);
      osc.detune.setValueAtTime(detune, time);
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }
  }

  private scheduleMetronomeClick(time: number, accent: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accent ? 1040 : 720, time);
    gain.gain.setValueAtTime(0.32, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.07);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.08);
  }

  private scheduleKick(time: number, vol: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.13);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.19);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.2);
  }

  private scheduleSnare(time: number, vol: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, time);
    filter.Q.setValueAtTime(1.1, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol * 0.55, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.13);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(time);
    src.stop(time + 0.14);

    // Metallic tom body
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(215, time);
    osc.frequency.exponentialRampToValueAtTime(110, time + 0.09);
    og.gain.setValueAtTime(vol * 0.4, time);
    og.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.11);
  }

  private scheduleHiHat(time: number, vol: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6200, time);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.masterGain);
    src.start(time);
    src.stop(time + 0.05);
  }

  private scheduleBass(time: number, midi: number, dur: number, vol: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(midiToHz(midi), time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, time);
    filter.frequency.exponentialRampToValueAtTime(200, time + dur);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private scheduleBrass(time: number, midi: number, dur: number, vol: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(midiToHz(midi), time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1650, time);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  // ===========================================================================
  // Interactive Player SFX One-Shots
  // ===========================================================================

  public playStrike(judge: BeatJudge): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    if (judge === 'miss') {
      this.playMissThud();
      return;
    }
    this.scheduleKick(t, judge === 'perfect' ? 0.65 : 0.42);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(judge === 'perfect' ? 520 : 380, t);
    osc.frequency.exponentialRampToValueAtTime(judge === 'perfect' ? 780 : 440, t + 0.08);
    gain.gain.setValueAtTime(judge === 'perfect' ? 0.24 : 0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.11);
  }

  public playGuard(judge: BeatJudge): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    if (judge === 'miss') {
      this.playMissThud();
      return;
    }
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(judge === 'perfect' ? 660 : 490, t);
    osc.frequency.exponentialRampToValueAtTime(320, t + 0.14);
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  /** Audible Space Orc Warband Chant-Back on 4/4 Perfect bars! */
  public playChantBack(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [45, 48, 52, 57];
    notes.forEach((midi, idx) => {
      this.scheduleBrass(t + idx * 0.045, midi, 0.22, 0.18);
    });
  }

  public playOverdrive(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.scheduleKick(t, 1.0);
    this.scheduleSnare(t + 0.04, 0.85);
    this.scheduleBrass(t, 45, 0.4, 0.3);
    this.scheduleBrass(t + 0.08, 52, 0.4, 0.3);
  }

  public playFinaleBoom(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.scheduleKick(t, 1.0);
    this.scheduleKick(t + 0.1, 0.95);
    this.scheduleSnare(t + 0.03, 0.95);
    this.scheduleBrass(t, 45, 0.65, 0.35);
    this.scheduleBrass(t + 0.06, 57, 0.65, 0.3);
  }

  private playMissThud(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, t);
    osc.frequency.exponentialRampToValueAtTime(62, t + 0.14);
    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.16);
  }
}
