/**
 * Full Multi-Section Heavy-Metal Soundtrack & Crisp Arcade Hit-Percussion Engine
 * for Space Orc Rhythm Commander (Battlefield-as-Note-Highway).
 *
 * - Plays complete catchy melodic tracks (drums + driving bass + lead guitar/synth + harmony stem)
 *   locked sample-accurately to `AudioContext.currentTime` across all song sections.
 * - Crisp, punchy Taiko / Muse-Dash hit percussion on note impacts (snare crack, parry anvil,
 *   crash cymbal on BOTH slams, resonant cell chime, and Guitar-Hero-style brief lead duck on miss!).
 */
import { MUSIC_SECTIONS } from './content';
import type {
  BeatJudge,
  MusicSectionSpec,
  NoteKind,
  NoteLane,
  QteKind,
  StageSongConfig,
} from './types';

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export interface RhythmAudioSnapshot {
  readonly bpm: number;
  readonly stage: StageSongConfig | null;
  readonly isLull: boolean;
  readonly heat: number;
  readonly rescuedCells: number;
  readonly hasGunnerStem: boolean;
  readonly softCue: boolean;
  readonly missDuck: boolean;
  readonly inStealth?: boolean;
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
  private bpm = 108;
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
    if (!this.running || !this.pendingResync || !this.ctx || this.ctx.state !== 'running') return;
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

  private resolveSection(
    snap: RhythmAudioSnapshot,
    beatIndex: number,
  ): { sec: MusicSectionSpec; startBeat: number } {
    if (snap.isLull) {
      const lull = MUSIC_SECTIONS['lull_camp'];
      if (lull) return { sec: lull, startBeat: 0 };
    }
    if (snap.stage) {
      for (const ref of snap.stage.sections) {
        if (beatIndex >= ref.startBeat && beatIndex < ref.endBeat) {
          const found = MUSIC_SECTIONS[ref.sectionId];
          if (found) return { sec: found, startBeat: ref.startBeat };
        }
      }
      const lastRef = snap.stage.sections[snap.stage.sections.length - 1];
      const last = lastRef ? MUSIC_SECTIONS[lastRef.sectionId] : undefined;
      if (last && lastRef) return { sec: last, startBeat: lastRef.startBeat };
    }
    const fallback = MUSIC_SECTIONS['s1_intro'];
    if (!fallback) throw new Error('Missing s1_intro section');
    return { sec: fallback, startBeat: 0 };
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
          this.scheduleSongStep(this.nextStepIndex, stepTime, secPerStep);
        }
      }
      this.nextStepIndex += 1;
      scheduled += 1;
    }
  }

  private scheduleSongStep(absStep: number, t: number, secPerStep: number): void {
    const snap = this.snapshotProvider?.();
    if (!snap) return;

    const beatIndex = Math.floor(absStep / 4);
    const { sec, startBeat } = this.resolveSection(snap, beatIndex);
    const totalSteps = sec.bars * 16;
    const step = (((absStep - startBeat * 4) % totalSteps) + totalSteps) % totalSteps;

    const cueVol = snap.softCue ? 0.55 : 1.0;
    const lullVol = snap.isLull ? 0.55 : 1.0;
    const stealth = Boolean(snap.inStealth);

    // 1. Drums (hushed heartbeat kick during Stealth Silence!)
    const kick = sec.kick[step] ?? 0;
    if (kick > 0) this.scheduleKick(t, 0.8 * kick * lullVol * (stealth ? 0.55 : 1));

    const snare = sec.snare[step] ?? 0;
    if (snare > 0 && !stealth) this.scheduleSnare(t, 0.58 * snare * lullVol);

    const hat = sec.hat[step] ?? 0;
    if (hat > 0) this.scheduleHiHat(t, 0.15 * hat * cueVol * lullVol * (stealth ? 0.45 : 1));

    // 2. Driving Bass
    const bassMidi = sec.bass[step] ?? 0;
    if (bassMidi > 0) {
      this.scheduleBass(t, bassMidi, secPerStep * 1.8, 0.3 * lullVol * (stealth ? 0.65 : 1));
    }

    // 3. Catchy Lead Guitar / Arcade Synth (ducks on Miss, drops completely during Stealth Silence!)
    const leadMidi = sec.lead[step] ?? 0;
    if (leadMidi > 0 && !snap.isLull && !stealth) {
      const duckMul = snap.missDuck ? 0.42 : 1.0;
      this.scheduleLeadGuitar(t, leadMidi, secPerStep * 1.9, 0.2 * duckMul);
    }

    // 4. Harmony / Brass Layer unlocked by Rescued Cells, Heavy Gunners, & High Heat!
    const harmMidi = sec.harmony[step] ?? 0;
    const harmVol =
      snap.isLull || stealth
        ? 0
        : Math.min(
            0.18,
            snap.rescuedCells * 0.05 +
              (snap.hasGunnerStem ? 0.07 : 0) +
              (snap.heat >= 60 ? 0.05 : 0),
          );
    if (harmMidi > 0 && harmVol > 0) {
      this.scheduleBrass(t, harmMidi, secPerStep * 2.0, harmVol * (snap.missDuck ? 0.5 : 1));
    }
  }

  // ===========================================================================
  // Synth Voices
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
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.12);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.17);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.18);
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
    gain.gain.setValueAtTime(vol * 0.55, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(time);
    src.stop(time + 0.13);

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(215, time);
    osc.frequency.exponentialRampToValueAtTime(105, time + 0.08);
    og.gain.setValueAtTime(vol * 0.38, time);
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
    hp.frequency.setValueAtTime(6500, time);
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

  /** Punchy retro arcade FM/saw lead guitar voice (Neo Geo / Genesis heavy-metal lead!). */
  private scheduleLeadGuitar(time: number, midi: number, dur: number, vol: number): void {
    if (!this.ctx || !this.masterGain) return;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, time);
    filter.frequency.exponentialRampToValueAtTime(950, time + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    filter.connect(gain);
    gain.connect(this.masterGain);

    for (const [type, detune] of [
      ['sawtooth', -5],
      ['square', 5],
    ] as const) {
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(midiToHz(midi), time);
      osc.detune.setValueAtTime(detune, time);
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }
  }

  private scheduleBrass(time: number, midi: number, dur: number, vol: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(midiToHz(midi), time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1550, time);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  // ===========================================================================
  // Crisp Arcade Taiko / Muse-Dash Hit Percussion (Never Clashes with Melody!)
  // ===========================================================================

  public playNoteHit(kind: NoteKind, lane: NoteLane, judge: BeatJudge): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const perf = judge === 'perfect';

    if (kind === 'both') {
      // Massive Twin-Drum Crash Slam!
      this.scheduleKick(t, 0.95);
      this.scheduleSnare(t, 0.9);
      this.scheduleHiHat(t, 0.55);
      return;
    }

    if (kind === 'plasma') {
      // Bright metallic parry anvil clang!
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(perf ? 1180 : 880, t);
      osc.frequency.exponentialRampToValueAtTime(perf ? 1760 : 1200, t + 0.09);
      g.gain.setValueAtTime(0.26, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.13);
      this.scheduleSnare(t, 0.55);
      return;
    }

    if (kind === 'cell') {
      // Celebratory 3-note rescue arpeggio!
      [62, 69, 74].forEach((m, i) => this.scheduleBrass(t + i * 0.04, m, 0.18, 0.2));
      return;
    }

    // Crisp percussive war-tom / cleave snap (pitched slightly left vs right so alternation sings!)
    const tomFreq = lane === 'left' ? (perf ? 310 : 250) : perf ? 375 : 305;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(tomFreq, t);
    osc.frequency.exponentialRampToValueAtTime(tomFreq * 0.48, t + 0.075);
    g.gain.setValueAtTime(perf ? 0.34 : 0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.09);
    if (perf) this.scheduleSnare(t, 0.38);
  }

  public playHoldComplete(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.scheduleKick(t, 0.85);
    this.scheduleSnare(t + 0.02, 0.78);
    this.scheduleBrass(t, 62, 0.18, 0.22);
    this.scheduleBrass(t + 0.05, 69, 0.22, 0.22);
  }

  public playEmptyTap(lane: NoteLane): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(lane === 'left' ? 185 : 220, t);
    osc.frequency.exponentialRampToValueAtTime(110, t + 0.05);
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  public playNoteMiss(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(125, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.16);
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  public playChantBack(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    [50, 53, 57, 62].forEach((m, idx) => this.scheduleBrass(t + idx * 0.04, m, 0.22, 0.2));
  }

  public playOverdrive(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.scheduleKick(t, 1.0);
    this.scheduleSnare(t + 0.03, 0.9);
    this.scheduleLeadGuitar(t, 50, 0.45, 0.28);
    this.scheduleLeadGuitar(t + 0.08, 57, 0.45, 0.26);
  }

  public playFinaleBoom(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.scheduleKick(t, 1.0);
    this.scheduleKick(t + 0.1, 0.95);
    this.scheduleSnare(t + 0.03, 0.95);
    this.scheduleLeadGuitar(t, 50, 0.72, 0.32);
    this.scheduleLeadGuitar(t + 0.09, 62, 0.72, 0.3);
  }

  /** Crunchy dull clash when Striking a Plasma Orb instead of Parrying it. */
  public playTradeHit(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(88, t + 0.14);
    g.gain.setValueAtTime(0.26, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.16);
    this.scheduleSnare(t, 0.35);
  }

  public playQteStep(kind: QteKind, progress: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const p = Math.max(0, Math.min(1, progress));
    if (kind === 'mash') {
      const freq = 240 + p * 340;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.55, t + 0.065);
      g.gain.setValueAtTime(0.32, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.08);
      this.scheduleSnare(t, 0.42);
    } else if (kind === 'chain') {
      const midi = 62 + Math.round(p * 12);
      this.scheduleBrass(t, midi, 0.14, 0.24);
      this.scheduleHiHat(t, 0.35);
    } else if (kind === 'finale') {
      const midi = 50 + Math.round(p * 12);
      this.scheduleKick(t, 0.9);
      this.scheduleLeadGuitar(t, midi, 0.28, 0.26);
      this.scheduleBrass(t + 0.03, midi + 7, 0.24, 0.22);
    }
  }

  public playQteSuccess(kind: QteKind): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    if (kind === 'stealth') {
      this.scheduleKick(t, 0.9);
      [62, 69, 74, 81].forEach((m, i) => this.scheduleBrass(t + i * 0.035, m, 0.2, 0.22));
      return;
    }
    this.scheduleKick(t, 1.0);
    this.scheduleSnare(t + 0.02, 0.92);
    this.scheduleLeadGuitar(t, 57, 0.35, 0.26);
    this.scheduleLeadGuitar(t + 0.06, 62, 0.38, 0.26);
  }

  public playQteFail(kind: QteKind): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    if (kind === 'stealth') {
      // Two-tone searchlight klaxon alarm!
      for (let i = 0; i < 2; i++) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(520, t + i * 0.11);
        osc.frequency.linearRampToValueAtTime(340, t + i * 0.11 + 0.09);
        g.gain.setValueAtTime(0.24, t + i * 0.11);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.11 + 0.1);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t + i * 0.11);
        osc.stop(t + i * 0.11 + 0.11);
      }
      return;
    }
    this.playNoteMiss();
  }
}
