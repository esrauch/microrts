/**
 * Procedural Heavy-Metal WebAudio Arcade Synth SFX for GET TO DA CHOPPAH.
 * Zero external audio files — crisp sub-bass slams, axe cleaves, plasma reflects,
 * electric zaps, and ascending pentatonic power-chord combo chimes!
 */
import type { ChoppahAudioEvent } from '../game/choppah_types';

export interface ChoppahAudio {
  unlock(): void;
  setMuted(muted: boolean): void;
  drain(events: ChoppahAudioEvent[], comboCount: number): void;
}

const PENTATONIC = [220, 261.6, 293.7, 329.6, 392.0, 440, 523.3, 587.3, 659.3, 784.0] as const;

export function createChoppahAudio(initialMuted: boolean): ChoppahAudio {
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

  const noiseBurst = (ac: AudioContext, dur: number, vol: number, cutoff: number): void => {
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

  const play = (ac: AudioContext, ev: ChoppahAudioEvent, combo: number): void => {
    const comboPitch = PENTATONIC[Math.min(PENTATONIC.length - 1, Math.floor(combo / 2))] ?? 220;
    switch (ev) {
      case 'choppa_1':
        tone(ac, 'sawtooth', 190, 75, 0.11, 0.13);
        noiseBurst(ac, 0.08, 0.1, 1600);
        break;
      case 'choppa_2':
        tone(ac, 'sawtooth', 235, 85, 0.12, 0.14);
        noiseBurst(ac, 0.09, 0.11, 2000);
        break;
      case 'choppa_3':
        tone(ac, 'sawtooth', 280, 55, 0.2, 0.2);
        tone(ac, 'square', 140, 48, 0.18, 0.12);
        noiseBurst(ac, 0.14, 0.15, 2400);
        break;
      case 'leap_launch':
        tone(ac, 'triangle', 120, 420, 0.18, 0.15);
        break;
      case 'leap_slam':
        tone(ac, 'sine', 150, 32, 0.26, 0.26);
        noiseBurst(ac, 0.22, 0.2, 1100);
        break;
      case 'q_reset':
        tone(ac, 'square', 520, 880, 0.11, 0.12);
        tone(ac, 'square', 660, 1046, 0.12, 0.1, 0.06);
        break;
      case 'harpoon_fire':
        tone(ac, 'sawtooth', 640, 210, 0.13, 0.12);
        break;
      case 'harpoon_yank':
        tone(ac, 'square', 180, 420, 0.14, 0.16);
        noiseBurst(ac, 0.1, 0.12, 1800);
        break;
      case 'spin_start':
        tone(ac, 'sawtooth', 110, 340, 0.25, 0.15);
        noiseBurst(ac, 0.2, 0.12, 2200);
        break;
      case 'spin_reflect':
        tone(ac, 'square', 880, 1480, 0.1, 0.14);
        break;
      case 'parry_slap':
        // Iconic Cuphead-style bright parry slap + rising bell chime!
        tone(ac, 'square', 660, 1320, 0.11, 0.18);
        tone(ac, 'triangle', 987.7, 1760, 0.16, 0.15, 0.04);
        noiseBurst(ac, 0.06, 0.16, 3200);
        break;
      case 'shield_rip':
        tone(ac, 'sawtooth', 960, 220, 0.18, 0.18);
        tone(ac, 'square', 1320, 440, 0.14, 0.14, 0.04);
        noiseBurst(ac, 0.18, 0.22, 2800);
        break;
      case 'perfect_vault':
        tone(ac, 'triangle', 392, 784, 0.14, 0.14);
        tone(ac, 'triangle', 587, 1046, 0.14, 0.12, 0.05);
        break;
      case 'bunker_breach':
        tone(ac, 'sine', 155, 26, 0.45, 0.3);
        tone(ac, 'sawtooth', 220, 55, 0.36, 0.2);
        noiseBurst(ac, 0.4, 0.26, 1200);
        break;
      case 'ex_wave':
        tone(ac, 'sawtooth', 320, 90, 0.26, 0.2);
        tone(ac, 'square', 520, 180, 0.22, 0.14, 0.03);
        noiseBurst(ac, 0.18, 0.18, 2600);
        break;
      case 'god_berserk':
        tone(ac, 'sawtooth', 110, 440, 0.42, 0.24);
        tone(ac, 'square', 165, 660, 0.44, 0.18, 0.06);
        tone(ac, 'sawtooth', 220, 880, 0.5, 0.18, 0.12);
        noiseBurst(ac, 0.35, 0.24, 1800);
        break;
      case 'meteor_launch':
        tone(ac, 'sawtooth', 180, 740, 0.36, 0.18);
        break;
      case 'meteor_boom':
        tone(ac, 'sine', 160, 24, 0.55, 0.32);
        tone(ac, 'sawtooth', 110, 28, 0.45, 0.2);
        noiseBurst(ac, 0.48, 0.28, 950);
        break;
      case 'barrel_boom':
        tone(ac, 'sine', 140, 30, 0.34, 0.26);
        noiseBurst(ac, 0.3, 0.24, 1200);
        break;
      case 'volatile_boom':
        tone(ac, 'triangle', comboPitch, comboPitch * 0.4, 0.2, 0.18);
        noiseBurst(ac, 0.16, 0.16, 1500);
        break;
      case 'death_bisect':
        tone(ac, 'sawtooth', comboPitch * 1.1, comboPitch * 0.5, 0.09, 0.1);
        break;
      case 'death_vaporize':
        tone(ac, 'triangle', comboPitch * 1.4, 90, 0.14, 0.11);
        break;
      case 'death_electrocute':
        tone(ac, 'square', 920, 340, 0.13, 0.12);
        tone(ac, 'sawtooth', 1240, 460, 0.11, 0.08, 0.04);
        break;
      case 'death_crater':
        tone(ac, 'sine', 130, 38, 0.16, 0.16);
        break;
      case 'death_shred':
        tone(ac, 'sawtooth', comboPitch, comboPitch * 1.35, 0.1, 0.1);
        break;
      case 'altar_smash':
        tone(ac, 'sawtooth', 220, 440, 0.25, 0.18);
        tone(ac, 'square', 330, 660, 0.28, 0.14, 0.05);
        tone(ac, 'square', 440, 880, 0.32, 0.12, 0.11);
        break;
      case 'rank_up':
        tone(ac, 'sawtooth', 293.7, 587.3, 0.18, 0.16);
        tone(ac, 'sawtooth', 440, 880, 0.24, 0.16, 0.08);
        break;
      case 'armor_crack':
        tone(ac, 'sawtooth', 140, 58, 0.18, 0.2);
        noiseBurst(ac, 0.14, 0.18, 1000);
        break;
      case 'boss_roar':
        tone(ac, 'sawtooth', 120, 42, 0.45, 0.22);
        tone(ac, 'square', 95, 36, 0.42, 0.16, 0.05);
        break;
      case 'stage_clear':
        tone(ac, 'sawtooth', 261.6, 523.3, 0.22, 0.16);
        tone(ac, 'sawtooth', 329.6, 659.3, 0.24, 0.16, 0.1);
        tone(ac, 'sawtooth', 392.0, 784.0, 0.34, 0.18, 0.2);
        break;
      case 'clock_out':
        tone(ac, 'sawtooth', 220, 80, 0.45, 0.2);
        break;
      case 'enemy_shot':
        tone(ac, 'square', 520, 180, 0.07, 0.055);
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
    drain(events: ChoppahAudioEvent[], comboCount: number): void {
      const ac = ensureCtx();
      const batch = events.splice(0, events.length);
      if (!ac) return;
      const seen = new Set<ChoppahAudioEvent>();
      for (const ev of batch) {
        if (seen.has(ev)) continue;
        seen.add(ev);
        play(ac, ev, comboCount);
      }
    },
  };
}
