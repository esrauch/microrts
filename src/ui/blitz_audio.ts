/**
 * Procedural Arcade WebAudio Sound Engine for CHOPPA BLITZ.
 * Features:
 * - Master bus: DynamicsCompressor -> Bullet-Time Lowpass Filter -> Parallel Stone-Arena Reverb Send
 * - Pre-baked reusable White + Pink noise buffers (zero per-event buffer allocation!)
 * - Soft-clipping Waveshaper saturation for heavy-metal impacts & boss roars
 * - Inharmonic FM metallic synthesis for blades, Genji parries, shield clangs & glass shatters
 * - Subtle natural pitch jitter + ascending pentatonic combo & Pinata coin pitch climbing
 */
import type { BlitzAudioEvent } from '../game/blitz_types';

export interface BlitzAudio {
  unlock(): void;
  setMuted(muted: boolean): void;
  setSlowMo(active: boolean): void;
  drain(events: BlitzAudioEvent[]): void;
}

interface AudioRig {
  readonly ac: AudioContext;
  readonly dryBus: GainNode;
  readonly wetBus: GainNode;
  readonly driveBus: WaveShaperNode;
  readonly slowMoFilter: BiquadFilterNode;
  readonly masterGain: GainNode;
  readonly whiteBuf: AudioBuffer;
  readonly pinkBuf: AudioBuffer;
}

function makeDriveCurve(amount: number): Float32Array<ArrayBuffer> {
  const n = 256;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const k = Math.max(1, amount);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = Math.tanh(x * k) / Math.tanh(k);
  }
  return curve;
}

function createNoiseBuffer(ac: AudioContext, seconds: number, pink: boolean): AudioBuffer {
  const len = Math.max(1, Math.floor(ac.sampleRate * seconds));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const ch = buf.getChannelData(0);
  if (!pink) {
    for (let i = 0; i < len; i++) {
      ch[i] = Math.random() * 2 - 1;
    }
  } else {
    // Paul Kellet 7-pole pink noise filter for lush flames, wind & explosions
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      ch[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
  }
  return buf;
}

function createArenaImpulse(ac: AudioContext): AudioBuffer {
  const dur = 0.28;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const ch = buf.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.pow(1 - t, 2.8);
      const raw = (Math.random() * 2 - 1) * env;
      // Darken late reflections like a stone/steel arena
      lp = lp * 0.62 + raw * 0.38;
      // Crisp early slapback spikes
      const early = i === Math.floor(len * (c === 0 ? 0.09 : 0.13)) ? 0.35 : 0;
      ch[i] = lp * 0.65 + early;
    }
  }
  return buf;
}

// D-Minor Pentatonic semitone multipliers for ascending combo & coin dopamine!
const PENTATONIC_STEPS = [1, 1.1892, 1.3348, 1.4983, 1.7818, 2.0, 2.3784];

export function createBlitzAudio(initialMuted: boolean): BlitzAudio {
  let rig: AudioRig | null = null;
  let muted = initialMuted;
  let slowMoActive = false;
  let lastSlowMoCueAt = 0;
  let comboPitchIdx = 0;
  let lastComboAt = 0;
  let coinPitchIdx = 0;
  let lastCoinAt = 0;

  const ensureRig = (): AudioRig | null => {
    if (muted) return null;
    if (!rig) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      try {
        const ac = new AC();
        const masterGain = ac.createGain();
        masterGain.gain.value = 0.88;

        const slowMoFilter = ac.createBiquadFilter();
        slowMoFilter.type = 'lowpass';
        slowMoFilter.frequency.value = 18000;
        slowMoFilter.Q.value = 0.8;

        const comp = ac.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 5.5;
        comp.attack.value = 0.004;
        comp.release.value = 0.14;

        const dryBus = ac.createGain();
        dryBus.gain.value = 1.0;

        const wetBus = ac.createGain();
        wetBus.gain.value = 0.2;

        const convolver = ac.createConvolver();
        convolver.buffer = createArenaImpulse(ac);

        const driveBus = ac.createWaveShaper();
        driveBus.curve = makeDriveCurve(2.8);
        driveBus.oversample = '2x';
        const drivePost = ac.createGain();
        drivePost.gain.value = 0.72;

        dryBus.connect(comp);
        wetBus.connect(convolver);
        convolver.connect(comp);
        driveBus.connect(drivePost);
        drivePost.connect(comp);

        comp.connect(slowMoFilter);
        slowMoFilter.connect(masterGain);
        masterGain.connect(ac.destination);

        rig = {
          ac,
          dryBus,
          wetBus,
          driveBus,
          slowMoFilter,
          masterGain,
          whiteBuf: createNoiseBuffer(ac, 1.5, false),
          pinkBuf: createNoiseBuffer(ac, 1.8, true),
        };
      } catch {
        return null;
      }
    }
    if (rig.ac.state === 'suspended') {
      void rig.ac.resume().catch(() => {});
    }
    return rig;
  };

  const jitter = (pct = 0.05): number => 1 + (Math.random() * 2 - 1) * pct;

  /** Filtered pitch-swept oscillator routed to dry (+ optional wet reverb / overdrive). */
  const synthTone = (
    r: AudioRig,
    opts: {
      type: OscillatorType;
      f0: number;
      f1: number;
      dur: number;
      vol: number;
      delay?: number;
      attack?: number;
      wet?: number;
      drive?: boolean;
      lp?: number;
    },
  ): void => {
    const t0 = r.ac.currentTime + (opts.delay ?? 0);
    const atk = opts.attack ?? 0.005;
    const osc = r.ac.createOscillator();
    osc.type = opts.type;
    osc.frequency.setValueAtTime(Math.max(20, opts.f0), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.f1), t0 + opts.dur);

    const gain = r.ac.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(opts.vol, t0 + atk);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);

    let tail: AudioNode = osc;
    if (opts.lp) {
      const filt = r.ac.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(opts.lp, t0);
      filt.frequency.exponentialRampToValueAtTime(Math.max(180, opts.lp * 0.3), t0 + opts.dur);
      tail.connect(filt);
      tail = filt;
    }
    tail.connect(gain);
    gain.connect(opts.drive ? r.driveBus : r.dryBus);
    if (opts.wet && opts.wet > 0) {
      const send = r.ac.createGain();
      send.gain.value = opts.wet;
      gain.connect(send);
      send.connect(r.wetBus);
    }

    osc.start(t0);
    osc.stop(t0 + opts.dur + 0.03);
  };

  /** 2-Operator FM Metallic Bell / Blade Clang synthesizer! */
  const synthFmMetal = (
    r: AudioRig,
    opts: {
      carrier: number;
      carrierEnd?: number;
      ratio: number;
      modIndex: number;
      dur: number;
      vol: number;
      delay?: number;
      wet?: number;
      drive?: boolean;
    },
  ): void => {
    const t0 = r.ac.currentTime + (opts.delay ?? 0);
    const car = r.ac.createOscillator();
    const mod = r.ac.createOscillator();
    const modGain = r.ac.createGain();
    const outGain = r.ac.createGain();

    car.type = 'sine';
    mod.type = 'sine';
    car.frequency.setValueAtTime(opts.carrier, t0);
    if (opts.carrierEnd) {
      car.frequency.exponentialRampToValueAtTime(Math.max(40, opts.carrierEnd), t0 + opts.dur);
    }
    mod.frequency.setValueAtTime(opts.carrier * opts.ratio, t0);
    // Mod index decays quickly for realistic metallic strike transient!
    modGain.gain.setValueAtTime(opts.carrier * opts.modIndex, t0);
    modGain.gain.exponentialRampToValueAtTime(1, t0 + opts.dur * 0.65);

    outGain.gain.setValueAtTime(0.0001, t0);
    outGain.gain.linearRampToValueAtTime(opts.vol, t0 + 0.003);
    outGain.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);

    mod.connect(modGain);
    modGain.connect(car.frequency);
    car.connect(outGain);
    outGain.connect(opts.drive ? r.driveBus : r.dryBus);
    if (opts.wet && opts.wet > 0) {
      const send = r.ac.createGain();
      send.gain.value = opts.wet;
      outGain.connect(send);
      send.connect(r.wetBus);
    }

    car.start(t0);
    mod.start(t0);
    car.stop(t0 + opts.dur + 0.03);
    mod.stop(t0 + opts.dur + 0.03);
  };

  /** Swept filtered noise burst using zero-allocation pre-baked White or Pink noise buffers! */
  const synthNoise = (
    r: AudioRig,
    opts: {
      dur: number;
      vol: number;
      f0: number;
      f1: number;
      filterType?: BiquadFilterType;
      q?: number;
      pink?: boolean;
      delay?: number;
      attack?: number;
      wet?: number;
      drive?: boolean;
    },
  ): void => {
    const t0 = r.ac.currentTime + (opts.delay ?? 0);
    const buf = opts.pink ? r.pinkBuf : r.whiteBuf;
    const src = r.ac.createBufferSource();
    src.buffer = buf;
    const maxOffset = Math.max(0, buf.duration - opts.dur - 0.05);
    const offset = Math.random() * maxOffset;

    const filt = r.ac.createBiquadFilter();
    filt.type = opts.filterType ?? 'bandpass';
    filt.Q.value = opts.q ?? 1.4;
    filt.frequency.setValueAtTime(Math.max(40, opts.f0), t0);
    filt.frequency.exponentialRampToValueAtTime(Math.max(40, opts.f1), t0 + opts.dur);

    const gain = r.ac.createGain();
    const atk = opts.attack ?? 0.006;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(opts.vol, t0 + atk);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);

    src.connect(filt);
    filt.connect(gain);
    gain.connect(opts.drive ? r.driveBus : r.dryBus);
    if (opts.wet && opts.wet > 0) {
      const send = r.ac.createGain();
      send.gain.value = opts.wet;
      gain.connect(send);
      send.connect(r.wetBus);
    }

    src.start(t0, offset, opts.dur + 0.02);
  };

  const nextComboMult = (now: number, bump: number): number => {
    if (now - lastComboAt > 1.65) comboPitchIdx = 0;
    else comboPitchIdx = Math.min(PENTATONIC_STEPS.length - 1, comboPitchIdx + bump);
    lastComboAt = now;
    return PENTATONIC_STEPS[comboPitchIdx] ?? 1;
  };

  const play = (r: AudioRig, ev: BlitzAudioEvent): void => {
    const now = r.ac.currentTime;
    switch (ev) {
      case 'slash': {
        const j = jitter(0.06);
        // Heavy cleaver air whoosh
        synthNoise(r, {
          dur: 0.13,
          vol: 0.24,
          f0: 520 * j,
          f1: 3200 * j,
          filterType: 'bandpass',
          q: 1.8,
          pink: true,
          attack: 0.012,
          wet: 0.22,
        });
        // Dash launch sub-thump
        synthTone(r, {
          type: 'sine',
          f0: 155 * j,
          f1: 48,
          dur: 0.08,
          vol: 0.18,
          attack: 0.003,
        });
        // Steel edge glint
        synthFmMetal(r, {
          carrier: 920 * j,
          carrierEnd: 460 * j,
          ratio: 2.71,
          modIndex: 1.4,
          dur: 0.09,
          vol: 0.075,
          wet: 0.25,
        });
        break;
      }

      case 'slash_crit': {
        const j = jitter(0.05);
        // Deep visceral cleaver crunch + bright steel sing!
        synthNoise(r, {
          dur: 0.15,
          vol: 0.28,
          f0: 700 * j,
          f1: 4400 * j,
          filterType: 'bandpass',
          q: 2.0,
          drive: true,
          wet: 0.3,
        });
        synthTone(r, {
          type: 'sawtooth',
          f0: 210 * j,
          f1: 58,
          dur: 0.14,
          vol: 0.22,
          drive: true,
          lp: 1600,
        });
        synthFmMetal(r, {
          carrier: 1380 * j,
          carrierEnd: 1120 * j,
          ratio: 2.41,
          modIndex: 2.6,
          dur: 0.22,
          vol: 0.16,
          wet: 0.45,
        });
        break;
      }

      case 'kill_1': {
        const m = nextComboMult(now, 1);
        const j = jitter(0.03);
        // Wet meaty crunch + sub impact
        synthTone(r, { type: 'sine', f0: 145, f1: 38, dur: 0.11, vol: 0.24, drive: true });
        synthNoise(r, {
          dur: 0.1,
          vol: 0.22,
          f0: 2400 * j,
          f1: 680,
          filterType: 'bandpass',
          q: 1.3,
          drive: true,
        });
        // Crisp pentatonic kill chime
        synthFmMetal(r, {
          carrier: 587.33 * m,
          ratio: 2.0,
          modIndex: 0.9,
          dur: 0.19,
          vol: 0.14,
          wet: 0.38,
        });
        break;
      }

      case 'kill_2': {
        const m = nextComboMult(now, 1);
        synthTone(r, { type: 'sine', f0: 160, f1: 36, dur: 0.13, vol: 0.26, drive: true });
        synthNoise(r, {
          dur: 0.13,
          vol: 0.24,
          f0: 3200,
          f1: 750,
          filterType: 'bandpass',
          q: 1.5,
          drive: true,
          wet: 0.22,
        });
        // Rising harmonic dyad (Double Slice!)
        synthFmMetal(r, {
          carrier: 587.33 * m,
          ratio: 2.0,
          modIndex: 1.1,
          dur: 0.18,
          vol: 0.15,
          wet: 0.42,
        });
        synthFmMetal(r, {
          carrier: 880 * m,
          ratio: 2.0,
          modIndex: 1.2,
          dur: 0.24,
          vol: 0.17,
          delay: 0.048,
          wet: 0.5,
        });
        break;
      }

      case 'kill_3': {
        const m = nextComboMult(now, 2);
        // Massive 3x KRUMP BLITZ! Sub boom + sweeping blade shimmer + heroic D-minor triad!
        synthTone(r, { type: 'sine', f0: 185, f1: 32, dur: 0.19, vol: 0.3, drive: true });
        synthNoise(r, {
          dur: 0.17,
          vol: 0.26,
          f0: 3800,
          f1: 900,
          filterType: 'bandpass',
          q: 1.6,
          drive: true,
          wet: 0.35,
        });
        const base = 587.33 * Math.min(1.5, m);
        synthFmMetal(r, {
          carrier: base,
          ratio: 2.0,
          modIndex: 1.2,
          dur: 0.22,
          vol: 0.16,
          wet: 0.45,
        });
        synthFmMetal(r, {
          carrier: base * 1.1892,
          ratio: 2.0,
          modIndex: 1.3,
          dur: 0.24,
          vol: 0.16,
          delay: 0.045,
          wet: 0.5,
        });
        synthFmMetal(r, {
          carrier: base * 1.4983,
          ratio: 2.0,
          modIndex: 1.5,
          dur: 0.34,
          vol: 0.19,
          delay: 0.095,
          wet: 0.65,
        });
        break;
      }

      case 'deflect': {
        const j = jitter(0.04);
        // Iconic Genji Katana Parry CLANG!! Crystalline metallic steel ring + spark transient!
        synthNoise(r, {
          dur: 0.045,
          vol: 0.28,
          f0: 6800,
          f1: 2400,
          filterType: 'highpass',
          q: 1.0,
          attack: 0.001,
        });
        synthTone(r, { type: 'sine', f0: 210, f1: 72, dur: 0.075, vol: 0.2, attack: 0.002 });
        synthFmMetal(r, {
          carrier: 1320 * j,
          carrierEnd: 1480 * j,
          ratio: 2.756,
          modIndex: 3.4,
          dur: 0.34,
          vol: 0.22,
          wet: 0.65,
        });
        synthFmMetal(r, {
          carrier: 2640 * j,
          carrierEnd: 2420 * j,
          ratio: 1.414,
          modIndex: 2.1,
          dur: 0.26,
          vol: 0.13,
          delay: 0.012,
          wet: 0.7,
        });
        break;
      }

      case 'shield_clang': {
        const j = jitter(0.05);
        // Heavy damped riot-shield thud (distinctly darker/duller than crisp Parry!)
        synthTone(r, { type: 'sine', f0: 140 * j, f1: 52, dur: 0.11, vol: 0.24, drive: true });
        synthFmMetal(r, {
          carrier: 340 * j,
          carrierEnd: 230 * j,
          ratio: 1.63,
          modIndex: 3.2,
          dur: 0.18,
          vol: 0.19,
          drive: true,
          wet: 0.25,
        });
        synthNoise(r, {
          dur: 0.07,
          vol: 0.18,
          f0: 1500,
          f1: 500,
          filterType: 'bandpass',
          q: 2.2,
        });
        break;
      }

      case 'shield_break': {
        // Energy Dome / Shield SHATTER cascade! Glassy shards + deep pressure drop!
        synthTone(r, { type: 'sine', f0: 220, f1: 32, dur: 0.26, vol: 0.3, drive: true });
        synthNoise(r, {
          dur: 0.24,
          vol: 0.28,
          f0: 6200,
          f1: 1100,
          filterType: 'highpass',
          q: 1.2,
          wet: 0.55,
        });
        const shards = [2450, 3120, 1890, 2780];
        shards.forEach((freq, idx) => {
          synthFmMetal(r, {
            carrier: freq,
            carrierEnd: freq * 0.72,
            ratio: 2.33,
            modIndex: 2.8,
            dur: 0.14,
            vol: 0.12,
            delay: idx * 0.026,
            wet: 0.65,
          });
        });
        break;
      }

      case 'pillar_bump': {
        const j = jitter(0.07);
        // Heavy stone knock + gravel scrape (clearly non-metallic!)
        synthTone(r, { type: 'triangle', f0: 135 * j, f1: 48, dur: 0.12, vol: 0.25, lp: 420 });
        synthNoise(r, {
          dur: 0.11,
          vol: 0.22,
          f0: 1150 * j,
          f1: 320,
          filterType: 'bandpass',
          q: 1.2,
          pink: true,
          wet: 0.2,
        });
        break;
      }

      case 'lightning': {
        const j = jitter(0.08);
        // High-voltage electric snap + rapid crackling arc!
        synthNoise(r, {
          dur: 0.16,
          vol: 0.22,
          f0: 7400,
          f1: 1800,
          filterType: 'highpass',
          q: 1.5,
          drive: true,
          wet: 0.35,
        });
        synthFmMetal(r, {
          carrier: 1450 * j,
          carrierEnd: 290 * j,
          ratio: 3.17,
          modIndex: 4.5,
          dur: 0.14,
          vol: 0.15,
          drive: true,
          wet: 0.3,
        });
        synthTone(r, {
          type: 'sawtooth',
          f0: 980 * j,
          f1: 210 * j,
          dur: 0.09,
          vol: 0.12,
          delay: 0.035,
          drive: true,
          lp: 3200,
        });
        break;
      }

      case 'fire_burst': {
        const j = jitter(0.07);
        // Deep flame ignition whoosh + roaring thermal bloom
        synthTone(r, { type: 'sine', f0: 115 * j, f1: 34, dur: 0.24, vol: 0.24, drive: true });
        synthNoise(r, {
          dur: 0.32,
          vol: 0.26,
          f0: 260 * j,
          f1: 1450 * j,
          filterType: 'bandpass',
          q: 0.9,
          pink: true,
          attack: 0.025,
          wet: 0.35,
          drive: true,
        });
        synthNoise(r, {
          dur: 0.26,
          vol: 0.16,
          f0: 1100,
          f1: 220,
          filterType: 'lowpass',
          q: 0.8,
          pink: true,
          delay: 0.05,
        });
        break;
      }

      case 'grot_coin': {
        // Ascending arcade gold Teef chime (climbs pitch as you blitz Grots!)
        if (now - lastCoinAt > 0.95) coinPitchIdx = 0;
        else coinPitchIdx = Math.min(PENTATONIC_STEPS.length - 1, coinPitchIdx + 1);
        lastCoinAt = now;
        const m = PENTATONIC_STEPS[coinPitchIdx] ?? 1;
        synthFmMetal(r, {
          carrier: 987.77 * m,
          ratio: 2.0,
          modIndex: 0.7,
          dur: 0.12,
          vol: 0.13,
          wet: 0.4,
        });
        synthFmMetal(r, {
          carrier: 1318.5 * m,
          ratio: 2.0,
          modIndex: 0.6,
          dur: 0.19,
          vol: 0.15,
          delay: 0.042,
          wet: 0.5,
        });
        break;
      }

      case 'mine_boom': {
        // Colossal distorted shrapnel mine blast!
        synthTone(r, { type: 'sine', f0: 165, f1: 22, dur: 0.46, vol: 0.36, drive: true });
        synthTone(r, {
          type: 'sawtooth',
          f0: 95,
          f1: 28,
          dur: 0.34,
          vol: 0.2,
          drive: true,
          lp: 500,
        });
        synthNoise(r, {
          dur: 0.42,
          vol: 0.32,
          f0: 2600,
          f1: 180,
          filterType: 'lowpass',
          q: 1.2,
          pink: true,
          drive: true,
          wet: 0.42,
        });
        break;
      }

      case 'coil_boom': {
        // Sci-fi plasma implosion-to-detonation + ionized crackle!
        synthTone(r, {
          type: 'sawtooth',
          f0: 1120,
          f1: 95,
          dur: 0.16,
          vol: 0.18,
          drive: true,
          lp: 2800,
        });
        synthTone(r, {
          type: 'sine',
          f0: 190,
          f1: 26,
          dur: 0.44,
          vol: 0.34,
          delay: 0.02,
          drive: true,
        });
        synthNoise(r, {
          dur: 0.38,
          vol: 0.28,
          f0: 3600,
          f1: 320,
          filterType: 'bandpass',
          q: 1.1,
          delay: 0.02,
          drive: true,
          wet: 0.5,
        });
        synthFmMetal(r, {
          carrier: 1680,
          carrierEnd: 420,
          ratio: 2.91,
          modIndex: 3.6,
          dur: 0.28,
          vol: 0.13,
          delay: 0.04,
          wet: 0.55,
        });
        break;
      }

      case 'wall_slam': {
        const j = jitter(0.05);
        // Visceral armor-into-concrete crunch!
        synthTone(r, { type: 'sine', f0: 170 * j, f1: 30, dur: 0.26, vol: 0.32, drive: true });
        synthNoise(r, {
          dur: 0.2,
          vol: 0.26,
          f0: 1400,
          f1: 280,
          filterType: 'bandpass',
          q: 1.4,
          pink: true,
          drive: true,
          wet: 0.3,
        });
        break;
      }

      case 'waaagh': {
        // Boss Phase-2 Enrage War-Horn! Detuned Heavy-Metal Brass Power Fifth!
        synthTone(r, {
          type: 'sawtooth',
          f0: 73.42,
          f1: 146.83,
          dur: 0.52,
          vol: 0.24,
          attack: 0.03,
          drive: true,
          lp: 1600,
          wet: 0.5,
        });
        synthTone(r, {
          type: 'sawtooth',
          f0: 110.0,
          f1: 220.0,
          dur: 0.56,
          vol: 0.2,
          delay: 0.04,
          attack: 0.03,
          drive: true,
          lp: 2200,
          wet: 0.55,
        });
        synthTone(r, {
          type: 'sine',
          f0: 95,
          f1: 36,
          dur: 0.45,
          vol: 0.28,
          drive: true,
        });
        break;
      }

      case 'boon_pick': {
        // Heroic War-God blessing arpeggio (D4 -> A4 -> D5 -> F#5) with warm shimmer!
        const notes = [293.66, 440.0, 587.33, 739.99];
        notes.forEach((freq, idx) => {
          synthFmMetal(r, {
            carrier: freq,
            ratio: 2.0,
            modIndex: 0.75,
            dur: 0.34,
            vol: 0.14,
            delay: idx * 0.055,
            wet: 0.65,
          });
        });
        break;
      }

      case 'shop_buy': {
        // Crisp Mek-Shop coin clink + anvil upgrade ring!
        synthFmMetal(r, {
          carrier: 1174.66,
          ratio: 2.0,
          modIndex: 0.8,
          dur: 0.15,
          vol: 0.16,
          wet: 0.4,
        });
        synthFmMetal(r, {
          carrier: 1760.0,
          ratio: 2.5,
          modIndex: 1.2,
          dur: 0.26,
          vol: 0.18,
          delay: 0.055,
          wet: 0.55,
        });
        synthNoise(r, {
          dur: 0.04,
          vol: 0.14,
          f0: 3600,
          f1: 1800,
          filterType: 'bandpass',
          q: 2.5,
        });
        break;
      }

      case 'hurt': {
        // Unmistakable gut-punch impact + gritty buzzer drop
        synthTone(r, { type: 'sine', f0: 155, f1: 34, dur: 0.22, vol: 0.32, drive: true });
        synthTone(r, {
          type: 'sawtooth',
          f0: 195,
          f1: 68,
          dur: 0.28,
          vol: 0.22,
          drive: true,
          lp: 950,
        });
        synthNoise(r, {
          dur: 0.12,
          vol: 0.22,
          f0: 950,
          f1: 240,
          filterType: 'bandpass',
          q: 1.3,
          drive: true,
        });
        break;
      }

      case 'boss_slam': {
        // Seismic Boss shockwave / magma / void beam detonation!
        synthTone(r, { type: 'sine', f0: 125, f1: 22, dur: 0.42, vol: 0.34, drive: true });
        synthNoise(r, {
          dur: 0.34,
          vol: 0.28,
          f0: 950,
          f1: 160,
          filterType: 'lowpass',
          q: 1.4,
          pink: true,
          drive: true,
          wet: 0.45,
        });
        break;
      }

      case 'pillar_crash': {
        // Colossal Boss-smashes-Pillar collapse + stagger bell!
        synthTone(r, { type: 'sine', f0: 140, f1: 20, dur: 0.55, vol: 0.36, drive: true });
        [0, 0.06, 0.13].forEach((d, idx) => {
          synthNoise(r, {
            dur: 0.28,
            vol: 0.26 - idx * 0.04,
            f0: 1600 - idx * 300,
            f1: 200,
            filterType: 'bandpass',
            q: 1.1,
            pink: true,
            delay: d,
            drive: true,
            wet: 0.45,
          });
        });
        // Bright Stagger-Window chime so player hears "2x DAMAGE WINDOW OPEN!!"
        synthFmMetal(r, {
          carrier: 880,
          ratio: 2.0,
          modIndex: 1.4,
          dur: 0.38,
          vol: 0.18,
          delay: 0.09,
          wet: 0.65,
        });
        break;
      }

      case 'chamber_clear': {
        // Punchy triumphant D-minor -> D5 arcade clear sting!
        const notes = [293.66, 349.23, 440.0, 587.33];
        notes.forEach((freq, idx) => {
          synthTone(r, {
            type: 'triangle',
            f0: freq,
            f1: freq,
            dur: idx === 3 ? 0.42 : 0.2,
            vol: 0.16,
            delay: idx * 0.065,
            wet: 0.55,
          });
        });
        break;
      }

      case 'victory': {
        // Full Heavy-Metal Campaign Victory Fanfare!
        const chord = [293.66, 349.23, 440.0, 587.33, 880.0];
        chord.forEach((freq, idx) => {
          synthTone(r, {
            type: idx < 3 ? 'sawtooth' : 'triangle',
            f0: freq,
            f1: freq * 1.003,
            dur: idx >= 3 ? 0.72 : 0.42,
            vol: 0.14,
            delay: idx * 0.09,
            attack: 0.015,
            lp: 2600,
            drive: idx < 2,
            wet: 0.65,
          });
        });
        break;
      }
    }
  };

  return {
    unlock(): void {
      ensureRig();
    },
    setMuted(m: boolean): void {
      muted = m;
      if (rig) {
        const now = rig.ac.currentTime;
        rig.masterGain.gain.setTargetAtTime(m ? 0.0001 : 0.88, now, 0.02);
      }
    },
    setSlowMo(active: boolean): void {
      if (active === slowMoActive) return;
      slowMoActive = active;
      if (!rig || muted) return;
      const now = rig.ac.currentTime;
      // Smooth Katana-Zero underwater time-warp lowpass duck!
      rig.slowMoFilter.frequency.setTargetAtTime(active ? 1150 : 18000, now, active ? 0.05 : 0.03);
      if (active && now - lastSlowMoCueAt > 0.35) {
        lastSlowMoCueAt = now;
        synthTone(rig, {
          type: 'sine',
          f0: 210,
          f1: 72,
          dur: 0.16,
          vol: 0.09,
          attack: 0.01,
          wet: 0.35,
        });
      }
    },
    drain(events: BlitzAudioEvent[]): void {
      const r = ensureRig();
      const batch = events.splice(0, events.length);
      if (!r) return;
      const seen = new Set<BlitzAudioEvent>();
      for (const ev of batch) {
        if (seen.has(ev)) continue;
        seen.add(ev);
        try {
          play(r, ev);
        } catch {
          // Never allow mobile WebAudio quirks to interrupt the game loop
        }
      }
    },
  };
}
