/**
 * Zero-dependency Procedural Web Audio Retro Soundboard for BREACH BOYZ.
 * Includes Rokkit whoosh, Squig squeal, Orbital Junk slam, Purple paint splat,
 * Klona-Vat pop, Tellyporta warp, and an 8-bit surf-rock victory guitar riff!
 */
import type { AudioEvent } from '../game/types';

export interface BreachAudioController {
  unlock(): void;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
  play(event: AudioEvent): void;
  drain(events: AudioEvent[]): void;
}

export function createBreachAudio(initialMuted = false): BreachAudioController {
  let ctx: AudioContext | null = null;
  let muted = initialMuted;
  const lastPlayed = new Map<AudioEvent, number>();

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
    osc.stop(t0 + dur + 0.015);
  };

  const playNoise = (
    ac: AudioContext,
    dur: number,
    vol: number,
    filterFreq: number,
    filterType: BiquadFilterType = 'bandpass',
    delay = 0,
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
    const t0 = ac.currentTime + delay;
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(flt);
    flt.connect(gain);
    gain.connect(ac.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.015);
  };

  const play = (event: AudioEvent): void => {
    if (muted) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = lastPlayed.get(event) ?? 0;
    if (now - prev < 55) return;
    lastPlayed.set(event, now);

    const ac = ensureCtx();
    if (!ac) return;

    switch (event) {
      case 'choppa':
        playNoise(ac, 0.06, 0.08, 1300, 'highpass');
        playTone(ac, 'sawtooth', 260, 95, 0.08, 0.08);
        break;
      case 'dakka':
        playTone(ac, 'square', 380, 130, 0.055, 0.055);
        playNoise(ac, 0.04, 0.045, 1700, 'bandpass');
        break;
      case 'burna':
        playNoise(ac, 0.24, 0.1, 680, 'bandpass');
        playTone(ac, 'sawtooth', 140, 95, 0.2, 0.05);
        break;
      case 'rokkit_whoosh':
        playNoise(ac, 0.28, 0.1, 1100, 'bandpass');
        playTone(ac, 'sawtooth', 190, 640, 0.24, 0.08);
        break;
      case 'bazooka_fire':
        playTone(ac, 'triangle', 195, 58, 0.18, 0.13);
        playNoise(ac, 0.14, 0.1, 460, 'lowpass');
        break;
      case 'squig_squeal':
        playTone(ac, 'square', 680, 1280, 0.09, 0.08, 0);
        playTone(ac, 'square', 1120, 720, 0.11, 0.07, 0.08);
        break;
      case 'junk_slam':
        playTone(ac, 'triangle', 120, 34, 0.34, 0.18);
        playNoise(ac, 0.28, 0.15, 290, 'lowpass');
        playNoise(ac, 0.12, 0.08, 1800, 'highpass', 0.03);
        break;
      case 'purple_splat':
        playTone(ac, 'sine', 420, 180, 0.12, 0.09, 0);
        playTone(ac, 'triangle', 280, 560, 0.11, 0.07, 0.07);
        playNoise(ac, 0.1, 0.07, 920, 'bandpass');
        break;
      case 'klona_pop':
        playTone(ac, 'sine', 240, 740, 0.11, 0.1, 0);
        playTone(ac, 'triangle', 520, 1040, 0.09, 0.08, 0.08);
        break;
      case 'portal_warp':
        playTone(ac, 'sawtooth', 320, 1220, 0.14, 0.07, 0);
        playTone(ac, 'sine', 1120, 420, 0.15, 0.07, 0.08);
        break;
      case 'jump_pad':
        playTone(ac, 'triangle', 180, 780, 0.16, 0.1);
        break;
      case 'loot_pickup':
        playTone(ac, 'square', 523, 523, 0.07, 0.07, 0);
        playTone(ac, 'square', 659, 659, 0.07, 0.07, 0.07);
        playTone(ac, 'square', 784, 784, 0.14, 0.08, 0.14);
        break;
      case 'explosion_small':
        playTone(ac, 'triangle', 140, 40, 0.22, 0.14);
        playNoise(ac, 0.2, 0.12, 420, 'lowpass');
        break;
      case 'explosion_big':
        playTone(ac, 'triangle', 110, 32, 0.36, 0.18);
        playNoise(ac, 0.34, 0.16, 300, 'lowpass');
        break;
      case 'splat':
        playTone(ac, 'sawtooth', 310, 88, 0.12, 0.08);
        playNoise(ac, 0.08, 0.06, 700, 'bandpass');
        break;
      case 'waaagh':
        playTone(ac, 'sawtooth', 146, 155, 0.18, 0.1, 0);
        playTone(ac, 'sawtooth', 220, 232, 0.24, 0.1, 0.13);
        break;
      case 'victory_surf': {
        // Punchy 8-bit surf-rock tremolo guitar victory riff! (E-F#-G#-B-C#-E)
        const notes = [329.6, 370.0, 415.3, 493.9, 554.4, 659.3];
        notes.forEach((f, idx) => {
          playTone(
            ac,
            'square',
            f,
            f * 1.01,
            idx === notes.length - 1 ? 0.34 : 0.085,
            0.08,
            idx * 0.08,
          );
        });
        playTone(ac, 'triangle', 164.8, 164.8, 0.45, 0.1, 0.4);
        break;
      }
      case 'defeat_wipeout':
        playTone(ac, 'sawtooth', 293.7, 261.6, 0.14, 0.09, 0);
        playTone(ac, 'sawtooth', 246.9, 207.7, 0.16, 0.09, 0.15);
        playTone(ac, 'sawtooth', 196.0, 110.0, 0.34, 0.1, 0.32);
        break;
      case 'error':
        playTone(ac, 'square', 155, 118, 0.09, 0.07);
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
    isMuted(): boolean {
      return muted;
    },
    play,
    drain(events: AudioEvent[]): void {
      for (const ev of events) play(ev);
      events.length = 0;
    },
  };
}
