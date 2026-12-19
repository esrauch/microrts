/**
 * Procedural Heavy-Metal WebAudio Arcade Synth SFX for IRON VANGUARD.
 * Zero external audio assets — crisp war-horns, shield clangs, heal chimes,
 * stasis freezes, meteor blasts, grav-shoves, pillar crashes, and ring fanfares!
 */
import type { RaidAudioEvent } from '../game/raid_types';

export interface RaidAudio {
  unlock(): void;
  setMuted(muted: boolean): void;
  drain(events: RaidAudioEvent[]): void;
}

export function createRaidAudio(initialMuted: boolean): RaidAudio {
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
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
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
    filt.type = 'lowpass';
    filt.frequency.value = cutoff;
    const gain = ac.createGain();
    gain.gain.value = vol;
    src.connect(filt);
    filt.connect(gain);
    gain.connect(ac.destination);
    src.start();
  };

  const play = (ac: AudioContext, ev: RaidAudioEvent): void => {
    switch (ev) {
      case 'taunt':
        tone(ac, 'sawtooth', 135, 195, 0.22, 0.18);
        tone(ac, 'square', 98, 146, 0.26, 0.14, 0.04);
        break;
      case 'bulwark':
        tone(ac, 'triangle', 420, 210, 0.18, 0.16);
        tone(ac, 'square', 630, 315, 0.15, 0.1, 0.03);
        break;
      case 'aoe_heal':
        tone(ac, 'triangle', 392, 784, 0.22, 0.14);
        tone(ac, 'sine', 523.3, 1046, 0.26, 0.14, 0.06);
        break;
      case 'rez':
        tone(ac, 'triangle', 261.6, 523.3, 0.28, 0.16);
        tone(ac, 'triangle', 329.6, 659.3, 0.28, 0.14, 0.08);
        tone(ac, 'triangle', 392.0, 784.0, 0.34, 0.14, 0.16);
        break;
      case 'purge':
        tone(ac, 'sine', 660, 1320, 0.16, 0.13);
        break;
      case 'stasis':
        tone(ac, 'sine', 960, 380, 0.26, 0.14);
        tone(ac, 'square', 720, 260, 0.2, 0.09, 0.04);
        break;
      case 'interrupt':
        tone(ac, 'square', 660, 1480, 0.12, 0.18);
        tone(ac, 'triangle', 987, 1760, 0.18, 0.15, 0.05);
        break;
      case 'meteor':
        tone(ac, 'sine', 165, 28, 0.42, 0.28);
        noise(ac, 0.36, 0.24, 1100);
        break;
      case 'phase_blink':
        tone(ac, 'sawtooth', 880, 220, 0.13, 0.14);
        tone(ac, 'square', 520, 1040, 0.12, 0.12, 0.05);
        break;
      case 'grav_shove':
        tone(ac, 'sawtooth', 260, 72, 0.22, 0.18);
        noise(ac, 0.18, 0.16, 1800);
        break;
      case 'pillar_crash':
        tone(ac, 'sine', 140, 24, 0.5, 0.3);
        noise(ac, 0.44, 0.28, 950);
        break;
      case 'coil_boom':
        tone(ac, 'sawtooth', 320, 48, 0.36, 0.24);
        noise(ac, 0.32, 0.22, 1600);
        break;
      case 'ring_captured':
        tone(ac, 'triangle', 392, 587.3, 0.16, 0.16);
        tone(ac, 'triangle', 587.3, 880, 0.24, 0.16, 0.09);
        break;
      case 'ring_lost':
        tone(ac, 'sawtooth', 240, 110, 0.28, 0.16);
        break;
      case 'boss_cast':
        tone(ac, 'sawtooth', 160, 320, 0.24, 0.14);
        break;
      case 'boss_slam':
        tone(ac, 'sine', 130, 32, 0.32, 0.24);
        noise(ac, 0.26, 0.2, 900);
        break;
      case 'hero_down':
        tone(ac, 'sawtooth', 220, 75, 0.38, 0.2);
        break;
      case 'boss_down':
        tone(ac, 'sawtooth', 261.6, 523.3, 0.24, 0.18);
        tone(ac, 'sawtooth', 329.6, 659.3, 0.26, 0.18, 0.1);
        tone(ac, 'sawtooth', 392.0, 784.0, 0.38, 0.2, 0.2);
        break;
      case 'relic_pick':
        tone(ac, 'triangle', 440, 880, 0.18, 0.15);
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
    drain(events: RaidAudioEvent[]): void {
      const ac = ensureCtx();
      const batch = events.splice(0, events.length);
      if (!ac) return;
      const seen = new Set<RaidAudioEvent>();
      for (const ev of batch) {
        if (seen.has(ev)) continue;
        seen.add(ev);
        play(ac, ev);
      }
    },
  };
}
