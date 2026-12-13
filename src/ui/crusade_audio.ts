/**
 * Zero-dependency Procedural Web Audio Retro RTS Soundboard for Space Orc Crusade.
 * Lazy-initializes & unlocks AudioContext on first user gesture (iOS Safari safe)
 * with per-sound 60ms throttling so big battles stay punchy without clipping.
 */
import type { CrusadeAudioEvent } from '../game/crusade_types';

export interface CrusadeAudioController {
  unlock(): void;
  setMuted(muted: boolean): void;
  play(event: CrusadeAudioEvent): void;
  drain(events: CrusadeAudioEvent[]): void;
}

export function createCrusadeAudio(initialMuted = false): CrusadeAudioController {
  let ctx: AudioContext | null = null;
  let muted = initialMuted;
  const lastPlayed = new Map<CrusadeAudioEvent, number>();

  const ensureCtx = (): AudioContext | null => {
    if (muted || typeof window === 'undefined') return null;
    if (!ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  };

  const playTone = (
    ac: AudioContext,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    dur: number,
    vol: number,
    delay = 0,
  ): void => {
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freqStart), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.01);
  };

  const playNoise = (
    ac: AudioContext,
    dur: number,
    vol: number,
    filterFreq: number,
    filterType: BiquadFilterType = 'bandpass',
  ): void => {
    const samples = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buf = ac.createBuffer(1, samples, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < samples; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    const flt = ac.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.value = filterFreq;
    const gain = ac.createGain();
    const t0 = ac.currentTime;
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(flt);
    flt.connect(gain);
    gain.connect(ac.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.01);
  };

  const play = (event: CrusadeAudioEvent): void => {
    if (muted) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = lastPlayed.get(event) ?? 0;
    if (now - prev < 65) return;
    lastPlayed.set(event, now);

    const ac = ensureCtx();
    if (!ac) return;

    switch (event) {
      case 'choppa':
        playNoise(ac, 0.07, 0.08, 1200, 'highpass');
        playTone(ac, 'sawtooth', 260, 95, 0.08, 0.08);
        break;
      case 'dakka':
        playTone(ac, 'square', 320, 110, 0.055, 0.06);
        playNoise(ac, 0.04, 0.05, 1600, 'bandpass');
        break;
      case 'burna':
        playNoise(ac, 0.16, 0.09, 650, 'bandpass');
        break;
      case 'shell':
        playTone(ac, 'triangle', 170, 48, 0.19, 0.13);
        playNoise(ac, 0.14, 0.1, 420, 'lowpass');
        break;
      case 'zap':
        playTone(ac, 'sawtooth', 980, 310, 0.12, 0.07);
        playTone(ac, 'square', 620, 1400, 0.08, 0.05, 0.03);
        break;
      case 'snipe':
        playTone(ac, 'sawtooth', 1450, 220, 0.1, 0.09);
        playNoise(ac, 0.06, 0.07, 2400, 'highpass');
        break;
      case 'explosion':
        playTone(ac, 'triangle', 135, 36, 0.28, 0.16);
        playNoise(ac, 0.26, 0.14, 340, 'lowpass');
        break;
      case 'build_done':
        playTone(ac, 'square', 392, 392, 0.07, 0.07, 0);
        playTone(ac, 'square', 523, 523, 0.11, 0.07, 0.07);
        break;
      case 'train_done':
        playTone(ac, 'triangle', 440, 440, 0.06, 0.07, 0);
        playTone(ac, 'triangle', 659, 659, 0.1, 0.08, 0.06);
        break;
      case 'capture':
        playTone(ac, 'sawtooth', 220, 220, 0.1, 0.08, 0);
        playTone(ac, 'sawtooth', 293, 293, 0.1, 0.08, 0.09);
        playTone(ac, 'sawtooth', 392, 392, 0.18, 0.09, 0.18);
        break;
      case 'tier_up':
      case 'waaagh':
        playTone(ac, 'sawtooth', 146, 146, 0.22, 0.11, 0);
        playTone(ac, 'sawtooth', 220, 220, 0.28, 0.11, 0.14);
        break;
      case 'rez':
        playTone(ac, 'sawtooth', 720, 110, 0.28, 0.1, 0);
        playNoise(ac, 0.22, 0.12, 380, 'lowpass');
        break;
      case 'error':
        playTone(ac, 'square', 160, 120, 0.1, 0.07);
        break;
    }
  };

  return {
    unlock(): void {
      ensureCtx();
    },
    setMuted(m: boolean): void {
      muted = m;
    },
    play,
    drain(events: CrusadeAudioEvent[]): void {
      for (const ev of events) play(ev);
      events.length = 0;
    },
  };
}
