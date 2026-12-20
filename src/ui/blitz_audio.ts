/**
 * Procedural Heavy-Metal WebAudio Arcade Synth for CHOPPA BLITZ.
 * Ascending Fruit-Ninja multi-slice chimes, sharp blade cuts, metallic Genji deflect CLANGs,
 * shield clangs, crunchy wall-slams, slow-mo resonance, and thunderous WAAAGH!! war-horn!
 */
import type { BlitzAudioEvent } from '../game/blitz_types';

export interface BlitzAudio {
  unlock(): void;
  setMuted(muted: boolean): void;
  drain(events: BlitzAudioEvent[]): void;
}

export function createBlitzAudio(initialMuted: boolean): BlitzAudio {
  let ctx: AudioContext | null = null;
  let muted = initialMuted;

  const ensureCtx = (): AudioContext | null => {
    if (muted) return null;
    if (!ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  };

  const tone = (
    ac: AudioContext,
    type: OscillatorType,
    f0: number,
    f1: number,
    dur: number,
    vol: number,
    delay = 0,
  ): void => {
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(25, f0), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, f1), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  };

  const noise = (ac: AudioContext, dur: number, vol: number, cutoff: number): void => {
    const len = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filt = ac.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = cutoff;
    const gain = ac.createGain();
    gain.gain.value = vol;
    src.connect(filt);
    filt.connect(gain);
    gain.connect(ac.destination);
    src.start();
  };

  const play = (ac: AudioContext, ev: BlitzAudioEvent): void => {
    switch (ev) {
      case 'slash':
        noise(ac, 0.11, 0.18, 2200);
        tone(ac, 'sawtooth', 420, 140, 0.1, 0.12);
        break;
      case 'slash_crit':
        noise(ac, 0.14, 0.24, 2800);
        tone(ac, 'sawtooth', 580, 180, 0.14, 0.18);
        break;
      case 'kill_1':
        noise(ac, 0.12, 0.2, 2400);
        tone(ac, 'triangle', 523.25, 784, 0.15, 0.18);
        break;
      case 'kill_2':
        noise(ac, 0.14, 0.22, 2600);
        tone(ac, 'triangle', 587.3, 880, 0.14, 0.18);
        tone(ac, 'triangle', 880, 1174.6, 0.18, 0.18, 0.055);
        break;
      case 'kill_3':
        noise(ac, 0.18, 0.25, 3000);
        tone(ac, 'triangle', 659.25, 987.8, 0.14, 0.2);
        tone(ac, 'triangle', 987.8, 1318.5, 0.16, 0.2, 0.05);
        tone(ac, 'square', 1318.5, 1760, 0.22, 0.14, 0.1);
        break;
      case 'deflect':
        tone(ac, 'square', 1100, 2200, 0.11, 0.18);
        tone(ac, 'triangle', 1650, 880, 0.18, 0.16, 0.025);
        break;
      case 'shield_clang':
        tone(ac, 'square', 360, 190, 0.16, 0.2);
        tone(ac, 'triangle', 740, 420, 0.14, 0.14, 0.02);
        break;
      case 'mine_boom':
        tone(ac, 'sine', 160, 26, 0.42, 0.3);
        noise(ac, 0.36, 0.28, 700);
        break;
      case 'coil_boom':
        tone(ac, 'sawtooth', 340, 46, 0.38, 0.25);
        noise(ac, 0.3, 0.24, 1500);
        break;
      case 'wall_slam':
        tone(ac, 'sine', 145, 34, 0.25, 0.26);
        noise(ac, 0.18, 0.22, 650);
        break;
      case 'waaagh':
        tone(ac, 'sawtooth', 110, 220, 0.35, 0.22);
        tone(ac, 'square', 165, 330, 0.38, 0.18, 0.06);
        tone(ac, 'sawtooth', 220, 440, 0.45, 0.2, 0.14);
        break;
      case 'boon_pick':
        tone(ac, 'triangle', 440, 659.25, 0.16, 0.16);
        tone(ac, 'triangle', 659.25, 880, 0.22, 0.16, 0.08);
        break;
      case 'hurt':
        tone(ac, 'sawtooth', 180, 62, 0.28, 0.24);
        break;
      case 'boss_slam':
        tone(ac, 'sine', 120, 28, 0.34, 0.26);
        noise(ac, 0.24, 0.22, 800);
        break;
      case 'pillar_crash':
        tone(ac, 'sine', 135, 22, 0.48, 0.3);
        noise(ac, 0.42, 0.28, 900);
        break;
      case 'chamber_clear':
        tone(ac, 'triangle', 392, 587.3, 0.16, 0.16);
        tone(ac, 'triangle', 587.3, 784, 0.24, 0.18, 0.09);
        break;
      case 'victory':
        tone(ac, 'sawtooth', 261.6, 523.3, 0.22, 0.18);
        tone(ac, 'sawtooth', 329.6, 659.3, 0.24, 0.18, 0.1);
        tone(ac, 'sawtooth', 392, 784, 0.38, 0.2, 0.2);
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
    drain(events: BlitzAudioEvent[]): void {
      const ac = ensureCtx();
      const batch = events.splice(0, events.length);
      if (!ac) return;
      const seen = new Set<BlitzAudioEvent>();
      for (const ev of batch) {
        if (seen.has(ev)) continue;
        seen.add(ev);
        try {
          play(ac, ev);
        } catch {
          // Never allow mobile WebAudio quirks to interrupt the game loop
        }
      }
    },
  };
}
