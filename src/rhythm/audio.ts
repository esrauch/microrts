/**
 * Player-as-Lead-Instrument Web Audio Synth & High-Precision Beat Clock for
 * Space Orc Rhythm Commander.
 *
 * Design:
 * - The backing track provides the driving War-Metal bassline, sub-kick, and hi-hat grid.
 * - YOUR taps ARE the actual lead instrument:
 *   * STRIKE -> melodic D-minor / E-minor / C#-Phrygian power-chord riff + crunchy snare!
 *   * GUARD  -> iron shield clang (or blazing metallic anvil + brass counter-stinger on PARRY!).
 *   * SWAP   -> directional war-tom fill (+ heavy slam if Battering Ram connects!).
 *   * 4-Perfect Streak -> roaring Warband Chant-Back!
 * - Preserves sample-accurate AudioContext anchoring, suspend/re-anchor, and calibration offset.
 */
import { MUSIC_GROOVES } from './content';
import type { BeatJudge, EnemyKind, LaneSide, MusicGrooveSpec } from './types';

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export interface RhythmAudioSnapshot {
  readonly bpm: number;
  readonly grooveId: string;
  readonly isLull: boolean;
  readonly heat: number;
  readonly rescuedCells: number;
  readonly hasGunnerStem: boolean;
  readonly softCue: boolean;
  readonly chantActive: boolean;
}

export class RhythmAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private timerId: number | null = null;

  private muted = false;
  private running = false;
  private calibrationMode = false;
  private pendingResync = false;

  private anchorCtxTime = 0;
  private bpm = 104;
  private nextStepIndex = 0;

  private snapshotProvider: (() => RhythmAudioSnapshot | null) | null = null;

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
      ctx.addEventListener('statechange', () => {
        if (ctx.state !== 'running' && this.running) this.pendingResync = true;
      });
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.74;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.buildNoiseBuffer(this.ctx);
    }
    if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') {
      void this.ctx.resume();
    }
  }

  public suspend(): void {
    if (this.ctx && this.ctx.state === 'running') {
      this.pendingResync = this.running;
      void this.ctx.suspend();
    }
  }

  public isClockStalled(): boolean {
    return (
      this.running && this.ctx !== null && (this.ctx.state !== 'running' || this.pendingResync)
    );
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 0.45);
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
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.74, this.ctx.currentTime, 0.015);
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

  public ensureAnchored(liveBeat: number, calibrationMs = 0): void {
    if (!this.running || !this.pendingResync || !this.ctx || this.ctx.state !== 'running') {
      return;
    }
    const secPerBeat = 60 / this.bpm;
    const heardNow = this.rawAudibleCtxTimeAt(performance.now()) ?? this.ctx.currentTime;
    this.anchorCtxTime = heardNow - liveBeat * secPerBeat - calibrationMs / 1000;
    this.nextStepIndex = Math.max(0, Math.floor(liveBeat * 4));
    this.pendingResync = false;
  }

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

  public beatAtPerfTime(perfMs: number, calibrationMs = 0): number | null {
    if (!this.running) return null;
    const heard = this.audibleCtxTimeAt(perfMs);
    if (heard === null) return null;
    const elapsed = heard - this.anchorCtxTime - calibrationMs / 1000;
    return Math.max(0, elapsed * (this.bpm / 60));
  }

  public getCurrentBeat(calibrationMs = 0): number | null {
    return this.beatAtPerfTime(performance.now(), calibrationMs);
  }

  private ensureTimer(): void {
    if (this.timerId !== null || typeof window === 'undefined') return;
    this.timerId = window.setInterval(() => this.schedulerTick(), 25);
  }

  private resolveGroove(snap: RhythmAudioSnapshot | null): MusicGrooveSpec {
    const id = snap?.isLull ? 'lull_camp' : (snap?.grooveId ?? 'stage1_breach');
    const found = MUSIC_GROOVES[id] ?? MUSIC_GROOVES['stage1_breach'];
    if (!found) throw new Error('Missing stage1_breach groove');
    return found;
  }

  private schedulerTick(): void {
    if (!this.running || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    if (this.pendingResync) return;
    const lookaheadSec = 0.11;
    const now = this.ctx.currentTime;
    const secPerStep = 60 / this.bpm / 4;

    let scheduled = 0;
    while (scheduled < 16) {
      const stepTime = this.anchorCtxTime + this.nextStepIndex * secPerStep;
      if (stepTime > now + lookaheadSec) break;
      if (stepTime >= now - 0.05) {
        if (this.calibrationMode) {
          if (this.nextStepIndex % 4 === 0) {
            this.scheduleMetronomeClick(stepTime, Math.floor(this.nextStepIndex / 4) % 4 === 0);
          }
        } else {
          this.scheduleGrooveStep(this.nextStepIndex, stepTime, secPerStep);
        }
      }
      this.nextStepIndex += 1;
      scheduled += 1;
    }
  }

  private scheduleGrooveStep(absStep: number, baseTime: number, secPerStep: number): void {
    const snap = this.snapshotProvider?.();
    if (!snap) return;

    const groove = this.resolveGroove(snap);
    const totalSteps = groove.bars * 16;
    const step = ((absStep % totalSteps) + totalSteps) % totalSteps;
    const stepInBar = step % 16;

    let t = baseTime;
    if (groove.feel === 'swing' && stepInBar % 2 === 1) {
      t += secPerStep * 0.2;
    }

    const cueVol = snap.softCue ? 0.45 : 1.0;
    const lullVol = snap.isLull ? 0.6 : 1.0;

    // Backing pulse ONLY: sub-kick, subtle backbeat ghost, crisp hi-hat, driving bass!
    // The player's taps supply the heavy snare, melodic power-chords, cymbal crashes & war-tom fills!
    const kick = groove.kick[step] ?? 0;
    if (kick > 0) this.scheduleKick(t, 0.72 * kick * cueVol * lullVol);

    const ghost = groove.backbeat[step] ?? 0;
    if (ghost > 0) this.scheduleSnare(t, 0.28 * ghost * cueVol * lullVol);

    const hat = groove.hat[step] ?? 0;
    const gridHat = stepInBar % 4 === 0 ? (stepInBar === 0 ? 0.24 : 0.14) : 0;
    if (hat > 0 || gridHat > 0) {
      this.scheduleHiHat(t, Math.max(gridHat, hat * 0.14) * cueVol * lullVol);
    }

    const bassMidi = groove.bass[step] ?? 0;
    if (bassMidi > 0) {
      this.scheduleBass(t, bassMidi, secPerStep * 1.75, 0.32 * lullVol);
    }

    // Rescued Cells & Heavy Gunners add subtle brass fanfare accents on downbeats
    const brassMidi = groove.brassStem[step] ?? 0;
    const brassVol = snap.isLull
      ? 0
      : Math.min(
          0.26,
          snap.rescuedCells * 0.07 + (snap.hasGunnerStem ? 0.1 : 0) + (snap.heat >= 70 ? 0.06 : 0),
        );
    if (brassMidi > 0 && brassVol > 0) {
      this.scheduleBrass(t, brassMidi, secPerStep * 2.1, brassVol);
    }
  }

  // ===========================================================================
  // Low-Level Synth Voices
  // ===========================================================================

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
    osc.frequency.setValueAtTime(142, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.12);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.19);
  }

  private scheduleSnare(time: number, vol: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1550, time);
    filter.Q.setValueAtTime(1.0, time);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol * 0.6, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.13);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(time);
    src.stop(time + 0.14);

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, time);
    osc.frequency.exponentialRampToValueAtTime(105, time + 0.08);
    og.gain.setValueAtTime(vol * 0.42, time);
    og.gain.exponentialRampToValueAtTime(0.001, time + 0.09);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.1);
  }

  private scheduleHiHat(time: number, vol: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6400, time);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.masterGain);
    src.start(time);
    src.stop(time + 0.045);
  }

  private scheduleBass(time: number, midi: number, dur: number, vol: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(midiToHz(midi), time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(480, time);
    filter.frequency.exponentialRampToValueAtTime(190, time + dur);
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
    filter.frequency.setValueAtTime(1700, time);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  /** Crunchy heavy-metal power-chord (root + 5th + optional octave) played directly by STRIKE! */
  private schedulePowerChord(
    time: number,
    rootMidi: number,
    dur: number,
    vol: number,
    bright: boolean,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(bright ? 2800 : 1700, time);
    filter.frequency.exponentialRampToValueAtTime(700, time + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    filter.connect(gain);
    gain.connect(this.masterGain);

    const intervals = bright ? [0, 7, 12] : [0, 7];
    for (const semi of intervals) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(midiToHz(rootMidi + semi), time);
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }
  }

  // ===========================================================================
  // Player-As-Lead-Instrument Live Actions & Combat Cues
  // ===========================================================================

  public playStrike(
    judge: BeatJudge,
    beatIndex = 0,
    combo = 0,
    charged = false,
    doubleTime = false,
  ): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    if (judge === 'miss') {
      this.playMissThud();
      return;
    }

    const groove = this.resolveGroove(this.snapshotProvider?.() ?? null);
    const idx =
      ((beatIndex % groove.leadRiff.length) + groove.leadRiff.length) % groove.leadRiff.length;
    const baseMidi = groove.leadRiff[idx] ?? 50;
    const noteMidi = doubleTime ? baseMidi + 12 : baseMidi;
    const bright = judge === 'perfect' || combo >= 8 || charged;

    // Crunchy player snare + melodic heavy-metal power chord!
    this.scheduleSnare(t, judge === 'perfect' ? 0.8 : 0.52);
    this.schedulePowerChord(
      t,
      noteMidi,
      charged ? 0.34 : doubleTime ? 0.13 : 0.22,
      charged ? 0.28 : judge === 'perfect' ? 0.22 : 0.15,
      bright,
    );
    if (charged) {
      this.scheduleKick(t, 0.95);
    }
  }

  public playGuard(judge: BeatJudge, parried = false): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    if (judge === 'miss') {
      this.playMissThud();
      return;
    }
    if (parried) {
      // Blazing anvil clash + ascending brass counter-stinger!
      this.scheduleKick(t, 0.9);
      this.scheduleSnare(t, 0.85);
      this.scheduleBrass(t, 62, 0.14, 0.24);
      this.scheduleBrass(t + 0.055, 69, 0.22, 0.26);
      this.scheduleBrass(t + 0.11, 74, 0.28, 0.24);
      return;
    }
    // Crisp metallic shield brace clang
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(290, t + 0.11);
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  public playSwap(lane: LaneSide, judge: BeatJudge, ramHit = false): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    if (judge === 'miss') {
      this.playMissThud();
      return;
    }
    // Directional war-tom fill!
    const f1 = lane === 'right' ? 175 : 255;
    const f2 = lane === 'right' ? 255 : 175;
    for (const [offset, freq] of [
      [0, f1],
      [0.055, f2],
    ] as const) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + offset);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.62, t + offset + 0.09);
      g.gain.setValueAtTime(0.28, t + offset);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.1);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t + offset);
      osc.stop(t + offset + 0.11);
    }
    if (ramHit) {
      this.scheduleKick(t + 0.03, 0.9);
      this.scheduleSnare(t + 0.03, 0.7);
    }
  }

  public playEnemyTelegraph(kind: EnemyKind): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    if (kind === 'mortar') {
      // Unmistakable descending artillery whistle!
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1180, t);
      osc.frequency.exponentialRampToValueAtTime(480, t + 0.18);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    } else if (kind === 'bunker' || kind === 'boss') {
      // Rising plasma/cannon charge hum
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, t);
      osc.frequency.exponentialRampToValueAtTime(520, t + 0.16);
      gain.gain.setValueAtTime(0.13, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
    } else {
      // Crisp rifle-cock metallic click
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(920, t);
      osc.frequency.exponentialRampToValueAtTime(640, t + 0.05);
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    }
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.21);
  }

  public playEnemyKill(kind: EnemyKind): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.scheduleKick(t, kind === 'bunker' || kind === 'boss' ? 0.95 : 0.6);
    this.scheduleSnare(t + 0.02, kind === 'bunker' || kind === 'boss' ? 0.85 : 0.45);
  }

  public playPlayerHit(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.24);
    g.gain.setValueAtTime(0.36, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.26);
  }

  public playChantBack(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [50, 53, 57, 62];
    notes.forEach((midi, idx) => {
      this.scheduleBrass(t + idx * 0.045, midi, 0.22, 0.2);
    });
  }

  public playOverdrive(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.scheduleKick(t, 1.0);
    this.scheduleSnare(t + 0.04, 0.9);
    this.schedulePowerChord(t, 50, 0.48, 0.3, true);
    this.schedulePowerChord(t + 0.12, 57, 0.5, 0.28, true);
  }

  public playFinaleBoom(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.scheduleKick(t, 1.0);
    this.scheduleKick(t + 0.1, 0.95);
    this.scheduleSnare(t + 0.03, 0.95);
    this.schedulePowerChord(t, 50, 0.72, 0.34, true);
    this.schedulePowerChord(t + 0.09, 62, 0.75, 0.3, true);
  }

  private playMissThud(): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(58, t + 0.12);
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.14);
  }
}
