import { describe, expect, it } from 'vitest';
import { RhythmAudioEngine, type RhythmAudioSnapshot } from '../src/rhythm/audio';

/** Minimal AudioContext stand-in: settable state and clock, no sound. */
class FakeAudioContext {
  state: AudioContextState = 'suspended';
  currentTime = 10;
  readonly sampleRate = 8000;
  readonly destination = {};
  outputLatency = 0;
  readonly baseLatency = 0;
  private readonly listeners: (() => void)[] = [];

  addEventListener(_type: string, fn: () => void): void {
    this.listeners.push(fn);
  }
  setState(state: AudioContextState): void {
    this.state = state;
    for (const fn of this.listeners) fn();
  }
  resume(): Promise<void> {
    return Promise.resolve();
  }
  suspend(): Promise<void> {
    this.setState('suspended');
    return Promise.resolve();
  }
  createGain() {
    return { gain: { value: 0, setTargetAtTime() {} }, connect() {} };
  }
  createBuffer(_channels: number, len: number) {
    const data = new Float32Array(len);
    return { getChannelData: () => data };
  }
}

const noMusic = (): RhythmAudioSnapshot | null => null;

function makeEngine(): { audio: RhythmAudioEngine; ctx: FakeAudioContext } {
  const ctx = new FakeAudioContext();
  const audio = new RhythmAudioEngine(() => ctx as unknown as AudioContext);
  return { audio, ctx };
}

function schedulerTick(audio: RhythmAudioEngine): void {
  (audio as unknown as { schedulerTick(): void }).schedulerTick();
}

describe('Rhythm Commander — audio clock', () => {
  it('stalls until audio runs, then resumes on the live beat (never restarts at beat 0)', () => {
    const { audio, ctx } = makeEngine();
    audio.startStageClock(100, 128, noMusic); // e.g. a sudden-death rewind while suspended
    expect(audio.isClockStalled()).toBe(true);
    expect(audio.getCurrentBeat()).toBeNull();

    ctx.setState('running');
    ctx.currentTime = 20;
    schedulerTick(audio); // the scheduler must not anchor a pending clock by itself
    expect(audio.isClockStalled()).toBe(true);

    audio.ensureAnchored(128);
    expect(audio.isClockStalled()).toBe(false);
    expect(audio.getCurrentBeat()).toBeCloseTo(128, 1);
    ctx.currentTime += 0.6; // one beat at 100 BPM
    expect(audio.getCurrentBeat()).toBeCloseTo(129, 1);
  });

  it('re-anchors to the live beat after a mid-stage interruption, honouring calibration', () => {
    const { audio, ctx } = makeEngine();
    ctx.setState('running');
    audio.startStageClock(100, 0, noMusic);
    expect(audio.isClockStalled()).toBe(false);

    // Interrupted (call, device switch): the clock stalls instead of drifting.
    ctx.setState('suspended');
    expect(audio.isClockStalled()).toBe(true);
    expect(audio.getCurrentBeat(60)).toBeNull();

    ctx.setState('running');
    ctx.currentTime += 30; // wall time passed; the run was paused at beat 40
    audio.ensureAnchored(40, 60);
    expect(audio.getCurrentBeat(60)).toBeCloseTo(40, 1);
  });

  it('suspend() (page hidden) stalls the clock until it is re-anchored', () => {
    const { audio, ctx } = makeEngine();
    ctx.setState('running');
    audio.startStageClock(100, 12, noMusic);
    audio.suspend();
    expect(ctx.state).toBe('suspended');
    expect(audio.isClockStalled()).toBe(true);
    ctx.setState('running');
    expect(audio.isClockStalled()).toBe(true);
    audio.ensureAnchored(12);
    expect(audio.isClockStalled()).toBe(false);
  });

  it('never stalls without audio support (frame time drives the run)', () => {
    const audio = new RhythmAudioEngine(() => null);
    audio.startStageClock(100, 0, noMusic);
    expect(audio.isClockStalled()).toBe(false);
    expect(audio.getCurrentBeat()).toBeNull();
  });

  it('honours positive and negative calibrationMs when starting or resuming mid-stage', () => {
    const { audio, ctx } = makeEngine();
    ctx.setState('running');

    // Resuming at beat 18 (e.g. closing Calibration during a Lull) with +120ms or -120ms offset
    audio.startStageClock(100, 18, noMusic, 120);
    expect(audio.getCurrentBeat(120)).toBeCloseTo(18, 1);

    audio.startStageClock(100, 18, noMusic, -120);
    expect(audio.getCurrentBeat(-120)).toBeCloseTo(18, 1);

    // Fresh start with negative calibrationMs does not jump ahead of beat 0
    audio.startStageClock(100, 0, noMusic, -150);
    expect(audio.getCurrentBeat(-150)).toBeCloseTo(0, 1);
  });

  it('recalibrate() changes the offset mid-stage without moving the chart', () => {
    const { audio, ctx } = makeEngine();
    ctx.setState('running');
    audio.startStageClock(100, 40, noMusic, 0);
    expect(audio.getCurrentBeat(0)).toBeCloseTo(40, 1);
    // Auto-calibration says the player taps 80ms early.
    audio.recalibrate(40, -80);
    expect(audio.getCurrentBeat(-80)).toBeCloseTo(40, 1);
    ctx.currentTime += 0.6;
    expect(audio.getCurrentBeat(-80)).toBeCloseTo(41, 1);
  });

  it('a fresh start leaves room to schedule the first step despite output latency', () => {
    const { audio, ctx } = makeEngine();
    ctx.outputLatency = 0.2; // e.g. Bluetooth
    ctx.setState('running');
    audio.startStageClock(100, 0, noMusic, 100);
    // Beat 0 lies ahead of the device clock, so the count-in's first notes are not skipped.
    const anchor = (audio as unknown as { anchorCtxTime: number }).anchorCtxTime;
    expect(anchor).toBeGreaterThan(ctx.currentTime);
    expect(audio.getCurrentBeat(100) ?? 0).toBeLessThanOrEqual(0);
  });
});
