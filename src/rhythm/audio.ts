/**
 * Sample-Accurate Audio Clock, Phrase-Locked Heavy-Metal Stems & Patapon War-Drum
 * Chant-Back Audio Engine for Space Orc Rhythm Commander.
 *
 * Keeps the proven WebAudio clock & calibration API (`beatAtPerfTime`, `ensureAnchored`,
 * `recalibrate`, `isClockStalled`, `startStageClock`, `startCalibration`) intact, while
 * driving low/high war-drums (`DUM`/`KA`), rhythmic 4-beat warband chant-backs, broken
 * stall drum fills, and enemy call-out war-horn telegraphs.
 */
import { COMMAND_SPECS } from './chant';
import { MUSIC_SECTIONS } from './content';
import type {
  BarKind,
  BeatJudge,
  CommandId,
  DrumId,
  DrumPattern,
  MusicSectionSpec,
  StageConfig,
} from './types';

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export interface RhythmAudioSnapshot {
  readonly bpm: number;
  readonly stage: StageConfig | null;
  readonly isLull: boolean;
  readonly fever: boolean;
  readonly rescuedCells: number;
  readonly softCue: boolean;
  readonly missDuck: boolean;
  readonly inSilenceCall?: boolean;
  readonly barKind?: BarKind;
  readonly responseBarIndex?: number | null;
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
  private bpm = 100;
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
      ts.performanceTime > 0 &&
      Math.abs(ts.contextTime - this.ctx.currentTime) <= 0.45 &&
      Math.abs(ts.performanceTime - nowPerf) <= 450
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
    if (snap.stage && snap.stage.sections.length > 0) {
      const total = snap.stage.sections[snap.stage.sections.length - 1]?.endBeat ?? 64;
      const wrapped = total > 0 ? beatIndex % total : beatIndex;
      for (const ref of snap.stage.sections) {
        if (wrapped >= ref.startBeat && wrapped < ref.endBeat) {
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

    const cueVol = snap.softCue ? 0.48 : 1.0;
    const lullVol = snap.isLull ? 0.55 : 1.0;
    const silence = Boolean(snap.inSilenceCall);

    const barIdx = Math.floor(beatIndex / 4);
    const beatInBar = beatIndex % 4;
    const isQuarter = absStep % 4 === 0;

    // Bar 0: Crisp, unmistakable 4-beat Patapon-style audible count-in ("1 - 2 - 3 - 4!")
    if (!snap.isLull && barIdx === 0) {
      if (isQuarter) {
        this.scheduleCountInStick(t, beatInBar, cueVol);
      }
      return;
    }

    const isResponse =
      !snap.isLull &&
      (snap.responseBarIndex !== undefined && snap.responseBarIndex !== null
        ? barIdx === snap.responseBarIndex
        : snap.barKind === 'response');
    const isCall = !snap.isLull && !isResponse;

    // Patapon-style dry 4-on-the-floor quarter-note pulse on EVERY live beat!
    // Distinct accent on Beat 1, crisp ticks on 2 & 3, soft HUP-rest breath on Beat 4.
    if (!snap.isLull && isQuarter && !silence) {
      this.schedulePulseTick(t, beatInBar, isCall, cueVol);
    }

    // Call bars strip back off-beat syncopation and lead guitar so YOUR drums carry the groove;
    // Response bars swell the full warband band + choir for unmistakable turn contrast!
    const kick = sec.kick[step] ?? 0;
    if (kick > 0 && (!isCall || isQuarter)) {
      const kickScale = isCall ? 0.34 : 0.72;
      this.scheduleKick(t, kickScale * kick * lullVol * (silence ? 0.4 : 1));
    }

    const snare = sec.snare[step] ?? 0;
    if (snare > 0 && !silence && !isCall) {
      this.scheduleSnare(t, 0.44 * snare * lullVol);
    }

    const hat = sec.hat[step] ?? 0;
    if (hat > 0 && (!isCall || isQuarter)) {
      const hatScale = isCall ? 0.08 : 0.14;
      this.scheduleHiHat(t, hatScale * hat * cueVol * lullVol * (silence ? 0.35 : 1));
    }

    const bassMidi = sec.bass[step] ?? 0;
    if (bassMidi > 0 && (!isCall || isQuarter)) {
      const bassScale = isCall ? 0.18 : 0.28;
      this.scheduleBass(t, bassMidi, secPerStep * 1.8, bassScale * lullVol * (silence ? 0.55 : 1));
    }

    const leadMidi = sec.lead[step] ?? 0;
    if (leadMidi > 0 && !snap.isLull && !silence && isResponse) {
      const duckMul = snap.missDuck ? 0.4 : 1.0;
      this.scheduleLeadGuitar(t, leadMidi, secPerStep * 1.9, (snap.fever ? 0.22 : 0.14) * duckMul);
    }

    const harmMidi = sec.harmony[step] ?? 0;
    const harmVol =
      snap.isLull || silence || isCall
        ? 0
        : Math.min(0.18, snap.rescuedCells * 0.05 + (snap.fever ? 0.1 : 0));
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
    osc.frequency.setValueAtTime(140, time);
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

  private scheduleLeadGuitar(time: number, midi: number, dur: number, vol: number): void {
    if (!this.ctx || !this.masterGain) return;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2300, time);
    filter.frequency.exponentialRampToValueAtTime(920, time + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    filter.connect(gain);
    gain.connect(this.masterGain);
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(midiToHz(midi), time);
    osc.connect(filter);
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
    filter.frequency.setValueAtTime(1450, time);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private scheduleCountInStick(time: number, beatInBar: number, cueVol: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const pitch = beatInBar === 0 ? 1120 : beatInBar === 3 ? 1320 : 840;
    osc.frequency.setValueAtTime(pitch, time);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.68, time + 0.055);
    g.gain.setValueAtTime((beatInBar === 0 ? 0.36 : 0.28) * cueVol, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.075);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.085);
    if (beatInBar === 0) this.scheduleKick(time, 0.42 * cueVol);
  }

  private schedulePulseTick(
    time: number,
    beatInBar: number,
    isCall: boolean,
    cueVol: number,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    // Beat 1 = crisp high wood-rim downbeat; Beats 2-3 = clean pulse; Beat 4 = soft low HUP rest cue.
    const freq =
      beatInBar === 0 ? (isCall ? 980 : 760) : beatInBar === 3 ? 420 : isCall ? 680 : 580;
    const vol =
      (beatInBar === 0 ? (isCall ? 0.28 : 0.18) : beatInBar === 3 ? 0.13 : isCall ? 0.2 : 0.12) *
      cueVol;
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.65, time + 0.045);
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.06);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.065);
  }

  private scheduleVocalFormant(
    time: number,
    baseHz: number,
    formantHz: number,
    dur: number,
    vol: number,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const bp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseHz, time);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 0.88, time + dur);
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(formantHz, time);
    bp.Q.setValueAtTime(3.2, time);
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private beatToCtxTime(beat: number): number {
    if (!this.ctx) return 0;
    const spb = 60 / Math.max(60, this.bpm);
    return this.anchorCtxTime + beat * spb;
  }

  // ===========================================================================
  // Patapon War-Drums (DUM / KA), Warband Chant-Back, Stall Fill & Call-Outs
  // ===========================================================================

  private playWarDrumAt(time: number, drum: DrumId, vol: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    if (drum === 'dum') {
      // Deep resonant Orc war-tom + chest-voice "DUM!" formant (distinct from backing kick!)
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(195, time);
      osc.frequency.exponentialRampToValueAtTime(76, time + 0.14);
      g.gain.setValueAtTime(vol, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(time);
      osc.stop(time + 0.19);
      this.scheduleVocalFormant(time, 118, 520, 0.15, vol * 0.42);
    } else {
      // Crisp hollow woodblock/rim crack + sharp "KA!" bark formant (distinct from backing snare!)
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(920, time);
      osc.frequency.exponentialRampToValueAtTime(380, time + 0.075);
      g.gain.setValueAtTime(vol * 0.92, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.095);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(time);
      osc.stop(time + 0.11);
      this.scheduleVocalFormant(time, 235, 1480, 0.11, vol * 0.36);
    }
  }

  public playDrumHit(drum: DrumId, judge: BeatJudge, brokeChain: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    if (brokeChain || judge === 'miss') {
      this.playStallFill();
      return;
    }
    this.playWarDrumAt(t, drum, judge === 'perfect' ? 0.62 : 0.42);
  }

  /** Plays the warband's 4-beat rhythmic CHANT-BACK grid-locked to the exact Response bar! */
  public playChantBack(command: CommandId, enteredFever: boolean, startBeat?: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const spb = 60 / Math.max(60, this.bpm);
    const gridBase =
      startBeat !== undefined && !this.pendingResync ? this.beatToCtxTime(startBeat) : now;
    const pat = COMMAND_SPECS[command].pattern;
    const baseMidi =
      command === 'defend' ? 53 : command === 'march' ? 50 : command === 'war_call' ? 62 : 55;

    for (let i = 0; i < 3; i++) {
      const rawBt = gridBase + i * spb;
      const bt = Math.max(now, rawBt);
      const drum = pat[i] ?? 'dum';
      this.playWarDrumAt(bt, drum, 0.34);
      const voiceMidi = drum === 'dum' ? baseMidi : baseMidi + 5;
      this.scheduleBrass(bt, voiceMidi, spb * 0.55, 0.25);
    }
    // Beat 4 "HUP!" / "WAAAGH!" accent locked to exact beat 3 of the Response bar!
    const bt4 = Math.max(now, gridBase + 3 * spb);
    this.scheduleBrass(bt4, baseMidi + 7, spb * 0.45, 0.3);
    if (enteredFever) {
      [50, 57, 62, 69].forEach((m, idx) =>
        this.scheduleBrass(Math.max(now, gridBase) + idx * 0.06, m, 0.28, 0.22),
      );
    }
  }

  /** Broken stumbling drum fill when a chant stalls. */
  public playStallFill(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(56, t + 0.18);
    g.gain.setValueAtTime(0.26, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  /** Plays the enemy Elite/Champion's 3-beat call-out pattern grid-locked to `startBeat`! */
  public playCalloutTelegraph(
    pattern: DrumPattern | null,
    isSilence: boolean,
    startBeat?: number,
  ): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const spb = 60 / Math.max(60, this.bpm);
    const gridBase =
      startBeat !== undefined && !this.pendingResync ? this.beatToCtxTime(startBeat) : now;
    if (isSilence || !pattern) {
      this.scheduleBass(Math.max(now, gridBase), 45, spb * 1.4, 0.28);
      return;
    }
    for (let i = 0; i < 3; i++) {
      const bt = Math.max(now, gridBase + i * spb);
      const d = pattern[i] ?? 'dum';
      this.scheduleBrass(bt, d === 'dum' ? 48 : 60, spb * 0.45, 0.32);
      this.playWarDrumAt(bt, d, 0.3);
    }
  }

  public playCalloutResult(succeeded: boolean, isFinaleComplete: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    if (!succeeded) {
      this.playEnemyHit();
      return;
    }
    this.scheduleKick(t, 0.95);
    this.scheduleSnare(t + 0.02, 0.9);
    const chord = isFinaleComplete ? [50, 57, 62, 69, 74] : [57, 62, 69];
    chord.forEach((m, i) => this.scheduleBrass(t + i * 0.04, m, 0.35, 0.25));
  }

  public playEnemyHit(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.scheduleKick(t, 0.95);
    this.playStallFill();
  }

  public playCellFreed(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    [62, 69, 74, 81].forEach((m, i) => this.scheduleBrass(t + i * 0.045, m, 0.22, 0.24));
  }
}
