/**
 * Gritty SC1 Remastered / Factorio VFX, Wreckage, Shrapnel & Dynamic Ground Lighting Engine (Phase 4).
 *
 * Purely client-side visual observer of `MissionState` (zero coupling into `src/game/`):
 * - Dynamic additive ground flash lights illuminating the steel deck on gunfire, blasts & spells!
 * - Persistent battle scars: cooling ember blast craters, burn marks & fading metallic wreckage husks.
 * - Jagged multi-lobe fireballs, spinning flying shrapnel chunks, billowing dark soot smoke,
 *   volumetric Hellion flamethrower cones, electric Mind Blast arcs, and monumental Nuke spectacles.
 * - Smooth shortest-angle heading turn interpolation for buttery 32-direction unit rotation.
 */
import type { MissionState } from '../game/mission_types';
import type { Viewport } from './viewport';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  endSize: number;
  age: number;
  life: number;
  color: string;
  alpha: number;
  additive: boolean;
  drag: number;
  /** 'circle' = smoke/ember, 'jagged' = jagged fireball burst, 'shrapnel' = spinning metal chunk */
  shape: 'circle' | 'jagged' | 'shrapnel';
  angle: number;
  spin: number;
}

interface GroundDecal {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly kind: 'crater' | 'nuke_crater' | 'scorch' | 'wreckage';
  readonly seed: number;
  age: number;
  readonly life: number;
}

interface GroundLight {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly color: string;
  readonly peakAlpha: number;
  age: number;
  readonly life: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  age: number;
  life: number;
}

interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
}

const MAX_PARTICLES = 700;
const MAX_DECALS = 160;
const MAX_LIGHTS = 48;
const MAX_TEXTS = 36;

function shortestAngleDiff(from: number, to: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export class VfxEngine {
  private particles: Particle[] = [];
  private decals: GroundDecal[] = [];
  private lights: GroundLight[] = [];
  private texts: FloatingText[] = [];
  private embers: Ember[] = [];
  private seenTracers = new Set<number>();
  private seenEffects = new Set<number>();
  private seenDeaths = new Set<number>();
  private prevHp = new Map<number, number>();
  private hitFlashes = new Map<number, number>();
  private displayHeadings = new Map<number, number>();
  private prevEnergy = 0;
  private lastSimTime = -1;
  private smokeAccum = 0;

  public shakeMag = 0;
  public whiteFlash = 0;

  constructor() {
    for (let i = 0; i < 42; i++) {
      this.embers.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.35) * 0.025,
        vy: -(0.025 + Math.random() * 0.045),
        size: 1.2 + Math.random() * 2.0,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public reset(): void {
    this.particles = [];
    this.decals = [];
    this.lights = [];
    this.texts = [];
    this.seenTracers.clear();
    this.seenEffects.clear();
    this.seenDeaths.clear();
    this.prevHp.clear();
    this.hitFlashes.clear();
    this.displayHeadings.clear();
    this.shakeMag = 0;
    this.whiteFlash = 0;
    this.lastSimTime = -1;
  }

  public getHitFlash(unitId: number): number {
    return this.hitFlashes.get(unitId) ?? 0;
  }

  public getDisplayHeading(unitId: number, fallback: number): number {
    return this.displayHeadings.get(unitId) ?? fallback;
  }

  private pushParticle(p: Particle): void {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push(p);
  }

  private pushDecal(d: GroundDecal): void {
    if (this.decals.length >= MAX_DECALS) this.decals.shift();
    this.decals.push(d);
  }

  private pushLight(l: GroundLight): void {
    if (this.lights.length >= MAX_LIGHTS) this.lights.shift();
    this.lights.push(l);
  }

  private pushText(t: FloatingText): void {
    if (this.texts.length >= MAX_TEXTS) this.texts.shift();
    this.texts.push(t);
  }

  private spawnExplosion(x: number, y: number, scale: number, heavy: boolean): void {
    // Dynamic ground flash lighting up the surrounding steel deck!
    this.pushLight({
      x,
      y,
      radius: (heavy ? 4.4 : 2.5) * scale,
      color: '255, 145, 50',
      peakAlpha: heavy ? 0.55 : 0.36,
      age: 0,
      life: heavy ? 0.38 : 0.24,
    });

    // Billowing dark soot smoke plumes
    const smokeCount = heavy ? 13 : 6;
    for (let i = 0; i < smokeCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 1.15) * scale;
      this.pushParticle({
        x: x + (Math.random() - 0.5) * 0.32 * scale,
        y: y + (Math.random() - 0.5) * 0.32 * scale,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 0.72,
        size: 0.24 * scale,
        endSize: (0.85 + Math.random() * 0.55) * scale,
        age: 0,
        life: 0.75 + Math.random() * 0.6,
        color: '#1f1917',
        alpha: 0.72,
        additive: false,
        drag: 2.1,
        shape: 'circle',
        angle: 0,
        spin: 0,
      });
    }

    // Jagged multi-lobe flame bursts (SC1 Remastered / Factorio punch!)
    const fireCount = heavy ? 12 : 5;
    for (let i = 0; i < fireCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 1.45) * scale;
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: (0.28 + Math.random() * 0.22) * scale,
        endSize: (0.72 + Math.random() * 0.42) * scale,
        age: 0,
        life: 0.24 + Math.random() * 0.22,
        color: i % 3 === 0 ? '#fff5b8' : i % 2 === 0 ? '#ff9632' : '#ff461e',
        alpha: 0.96,
        additive: true,
        drag: 3.3,
        shape: 'jagged',
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 4,
      });
    }

    // Spinning metallic shrapnel chunks + bright embers
    const shrapCount = heavy ? 16 : 7;
    for (let i = 0; i < shrapCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (2.0 + Math.random() * 4.4) * scale;
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: (i % 3 === 0 ? 0.16 : 0.11) * Math.min(1.4, scale),
        endSize: 0.04,
        age: 0,
        life: 0.34 + Math.random() * 0.34,
        color: i % 3 === 0 ? '#5c6875' : i % 2 === 0 ? '#ffe580' : '#ff7b29',
        alpha: 1,
        additive: i % 3 !== 0,
        drag: 3.5,
        shape: i % 3 === 0 ? 'shrapnel' : 'circle',
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 18,
      });
    }
  }

  private spawnNukeSpectacle(x: number, y: number, radius: number): void {
    this.shakeMag = Math.max(this.shakeMag, 18);
    this.whiteFlash = 0.78;
    this.pushDecal({
      x,
      y,
      radius: radius * 0.88,
      kind: 'nuke_crater',
      seed: Math.random() * 100,
      age: 0,
      life: 110,
    });
    this.pushLight({
      x,
      y,
      radius: radius * 1.9,
      color: '255, 210, 110',
      peakAlpha: 0.85,
      age: 0,
      life: 1.4,
    });

    for (let i = 0; i < 48; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.7 + Math.random() * radius * 1.5;
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 0.85,
        size: 0.65 + Math.random() * 0.65,
        endSize: 2.3 + Math.random() * 1.8,
        age: 0,
        life: 1.5 + Math.random() * 1.3,
        color: i % 3 === 0 ? '#2c1f1a' : '#181210',
        alpha: 0.78,
        additive: false,
        drag: 1.7,
        shape: 'circle',
        angle: 0,
        spin: 0,
      });
    }
    for (let i = 0; i < 54; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.8 + Math.random() * radius * 1.85;
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: 0.58 + Math.random() * 0.68,
        endSize: 1.9 + Math.random() * 1.3,
        age: 0,
        life: 0.52 + Math.random() * 0.68,
        color: i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? '#ffcf54' : '#ff561a',
        alpha: 0.96,
        additive: true,
        drag: 2.3,
        shape: 'jagged',
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 3,
      });
    }
    this.pushText({
      x,
      y: y - 1.2,
      vy: -1.1,
      text: '☢ NUCLEAR IMPACT',
      color: '#ffe066',
      age: 0,
      life: 1.6,
    });
  }

  private spawnFlameJet(x1: number, y1: number, x2: number, y2: number): void {
    const steps = 11;
    const dx = x2 - x1;
    const dy = y2 - y1;
    this.pushLight({
      x: (x1 + x2) * 0.5,
      y: (y1 + y2) * 0.5,
      radius: 3.4,
      color: '255, 115, 35',
      peakAlpha: 0.38,
      age: 0,
      life: 0.3,
    });
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      const px = x1 + dx * f + (Math.random() - 0.5) * 0.26;
      const py = y1 + dy * f + (Math.random() - 0.5) * 0.26;
      this.pushParticle({
        x: px,
        y: py,
        vx: dx * 0.25 + (Math.random() - 0.5) * 0.5,
        vy: dy * 0.25 + (Math.random() - 0.5) * 0.5,
        size: 0.16 + f * 0.3,
        endSize: 0.38 + f * 0.48,
        age: 0,
        life: 0.22 + f * 0.16,
        color: i < 4 ? '#fff4b0' : i < 8 ? '#ff8b2b' : '#e03e1a',
        alpha: 0.92,
        additive: true,
        drag: 3.0,
        shape: 'jagged',
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 5,
      });
    }
    this.pushDecal({
      x: (x1 + x2) * 0.5,
      y: (y1 + y2) * 0.5,
      radius: 0.85,
      kind: 'scorch',
      seed: Math.random() * 100,
      age: 0,
      life: 16,
    });
  }

  /** Step particles, smooth headings, ground lights & observe new sim events. */
  public update(mission: MissionState, dt: number): void {
    if (mission.time < this.lastSimTime - 0.01) {
      this.reset();
    }
    this.lastSimTime = mission.time;

    // 0. Smooth shortest-angle heading interpolation for buttery 32-direction turns!
    const aliveIds = new Set<number>();
    const turnRate = 13.5 * dt;
    for (const u of mission.units) {
      if (u.hp <= 0) continue;
      aliveIds.add(u.id);
      const cur = this.displayHeadings.get(u.id);
      if (cur === undefined) {
        this.displayHeadings.set(u.id, u.heading);
      } else {
        const diff = shortestAngleDiff(cur, u.heading);
        const step = Math.abs(diff) <= turnRate ? diff : Math.sign(diff) * turnRate;
        this.displayHeadings.set(u.id, cur + step);
      }
    }
    for (const id of this.displayHeadings.keys()) {
      if (!aliveIds.has(id)) this.displayHeadings.delete(id);
    }

    // 1. Observe new tracers -> muzzle flashes, ground light flashes, flames, sparks!
    for (const tr of mission.tracers) {
      if (this.seenTracers.has(tr.id)) continue;
      this.seenTracers.add(tr.id);

      if (tr.color === '#ff6b26' && tr.width >= 4) {
        this.spawnFlameJet(tr.x1, tr.y1, tr.x2, tr.y2);
      } else if (tr.color === '#56ff9a') {
        for (let k = 0; k < 4; k++) {
          const f = 0.3 + Math.random() * 0.7;
          this.pushParticle({
            x: tr.x1 + (tr.x2 - tr.x1) * f,
            y: tr.y1 + (tr.y2 - tr.y1) * f,
            vx: (Math.random() - 0.5) * 0.6,
            vy: -0.9 - Math.random() * 0.6,
            size: 0.13,
            endSize: 0.02,
            age: 0,
            life: 0.4,
            color: '#56ff9a',
            alpha: 0.9,
            additive: true,
            drag: 2.0,
            shape: 'circle',
            angle: 0,
            spin: 0,
          });
        }
      } else if (tr.color === '#ffd24c') {
        // SCV localized welding sparks
        for (let k = 0; k < 5; k++) {
          const a = Math.random() * Math.PI * 2;
          this.pushParticle({
            x: tr.x2,
            y: tr.y2,
            vx: Math.cos(a) * (1.1 + Math.random() * 1.6),
            vy: Math.sin(a) * (1.1 + Math.random() * 1.6),
            size: 0.09,
            endSize: 0.02,
            age: 0,
            life: 0.25,
            color: '#ffe066',
            alpha: 1,
            additive: true,
            drag: 4.2,
            shape: 'circle',
            angle: 0,
            spin: 0,
          });
        }
      } else if (tr.color === '#d966ff') {
        this.pushLight({
          x: tr.x2,
          y: tr.y2,
          radius: 2.6,
          color: '215, 110, 255',
          peakAlpha: 0.42,
          age: 0,
          life: 0.35,
        });
        for (let k = 0; k < 10; k++) {
          const f = k / 10;
          this.pushParticle({
            x: tr.x1 + (tr.x2 - tr.x1) * f,
            y: tr.y1 + (tr.y2 - tr.y1) * f,
            vx: (tr.x2 - tr.x1) * 1.2 + (Math.random() - 0.5) * 0.6,
            vy: (tr.y2 - tr.y1) * 1.2 + (Math.random() - 0.5) * 0.6,
            size: 0.17,
            endSize: 0.04,
            age: 0,
            life: 0.36,
            color: k % 2 === 0 ? '#e080ff' : '#70f5ff',
            alpha: 0.95,
            additive: true,
            drag: 1.5,
            shape: 'circle',
            angle: 0,
            spin: 0,
          });
        }
        const gain = Math.round(mission.hero.energy - this.prevEnergy);
        if (gain > 5) {
          this.pushText({
            x: tr.x2,
            y: tr.y2 - 0.9,
            vy: -1.3,
            text: `+${gain}E`,
            color: '#e599ff',
            age: 0,
            life: 1.0,
          });
        }
      } else {
        // Muzzle flash light on steel deck + impact sparks
        this.pushLight({
          x: tr.x1,
          y: tr.y1,
          radius: tr.width >= 2 ? 2.4 : 1.5,
          color:
            tr.color === '#8cf5ff' || tr.color === '#66e0ff' ? '110, 240, 255' : '255, 200, 100',
          peakAlpha: tr.width >= 2 ? 0.32 : 0.18,
          age: 0,
          life: 0.12,
        });
        this.pushParticle({
          x: tr.x1,
          y: tr.y1,
          vx: (tr.x2 - tr.x1) * 0.12,
          vy: (tr.y2 - tr.y1) * 0.12,
          size: tr.width >= 2 ? 0.32 : 0.2,
          endSize: 0.04,
          age: 0,
          life: 0.11,
          color: '#fff4c2',
          alpha: 0.95,
          additive: true,
          drag: 5,
          shape: 'jagged',
          angle: Math.random() * Math.PI * 2,
          spin: 0,
        });
        for (let k = 0; k < 3; k++) {
          const a = Math.random() * Math.PI * 2;
          this.pushParticle({
            x: tr.x2,
            y: tr.y2,
            vx: Math.cos(a) * (1.2 + Math.random() * 1.8),
            vy: Math.sin(a) * (1.2 + Math.random() * 1.8),
            size: 0.09,
            endSize: 0.02,
            age: 0,
            life: 0.18,
            color: tr.color,
            alpha: 0.95,
            additive: true,
            drag: 4.5,
            shape: 'circle',
            angle: 0,
            spin: 0,
          });
        }
      }
    }
    this.prevEnergy = mission.hero.energy;

    // 2. Observe new simulation effects (Tank shells, Mind Blast, Ghost EMP, Nukes)
    for (const ef of mission.effects) {
      if (this.seenEffects.has(ef.id)) continue;
      this.seenEffects.add(ef.id);

      if (ef.kind === 'nuke_blast') {
        this.spawnNukeSpectacle(ef.x, ef.y, ef.radius);
      } else if (ef.kind === 'tank_shell') {
        this.spawnExplosion(ef.x, ef.y, 1.35, true);
        this.shakeMag = Math.max(this.shakeMag, 3.8);
        this.pushDecal({
          x: ef.x,
          y: ef.y,
          radius: ef.radius * 0.72,
          kind: 'crater',
          seed: Math.random() * 100,
          age: 0,
          life: 48,
        });
      } else if (ef.kind === 'mind_blast') {
        this.shakeMag = Math.max(this.shakeMag, 2.2);
        this.pushLight({
          x: ef.x,
          y: ef.y,
          radius: ef.radius * 1.6,
          color: '210, 120, 255',
          peakAlpha: 0.55,
          age: 0,
          life: 0.45,
        });
        for (let k = 0; k < 18; k++) {
          const a = (k / 18) * Math.PI * 2 + Math.random() * 0.2;
          const sp = 2.6 + Math.random() * 2.4;
          this.pushParticle({
            x: ef.x,
            y: ef.y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            size: 0.2,
            endSize: 0.04,
            age: 0,
            life: 0.36 + Math.random() * 0.16,
            color: k % 2 === 0 ? '#e396ff' : '#80f5ff',
            alpha: 0.95,
            additive: true,
            drag: 3.2,
            shape: 'jagged',
            angle: a,
            spin: 6,
          });
        }
      } else if (ef.kind === 'ghost_emp') {
        this.shakeMag = Math.max(this.shakeMag, 4.0);
        this.pushLight({
          x: ef.x,
          y: ef.y,
          radius: ef.radius * 1.7,
          color: '190, 100, 255',
          peakAlpha: 0.6,
          age: 0,
          life: 0.5,
        });
        for (let k = 0; k < 20; k++) {
          const a = (k / 20) * Math.PI * 2;
          const sp = 3.2 + Math.random() * 2.2;
          this.pushParticle({
            x: ef.x,
            y: ef.y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            size: 0.22,
            endSize: 0.04,
            age: 0,
            life: 0.42,
            color: k % 2 === 0 ? '#c86bff' : '#66d9ff',
            alpha: 0.95,
            additive: true,
            drag: 3.0,
            shape: 'circle',
            angle: 0,
            spin: 0,
          });
        }
      }
    }

    // 3. Observe unit deaths -> jagged explosions + fading wreckage husks & blast craters!
    for (const d of mission.deaths) {
      if (this.seenDeaths.has(d.id)) continue;
      this.seenDeaths.add(d.id);
      const isBig = d.duration > 0.75;
      this.spawnExplosion(d.x, d.y, isBig ? 1.85 : 0.85, isBig);
      if (isBig) {
        this.shakeMag = Math.max(this.shakeMag, 5.8);
        this.pushDecal({
          x: d.x,
          y: d.y,
          radius: 1.5,
          kind: 'wreckage',
          seed: Math.random() * 100,
          age: 0,
          life: 28,
        });
      } else {
        this.pushDecal({
          x: d.x,
          y: d.y,
          radius: 0.6,
          kind: 'scorch',
          seed: Math.random() * 100,
          age: 0,
          life: 18,
        });
      }
    }

    // 4. Hit flashes, floating damage numbers & damaged-structure smoke/fire
    this.smokeAccum += dt;
    const emitSmoke = this.smokeAccum >= 0.16;
    if (emitSmoke) this.smokeAccum = 0;

    for (const u of mission.units) {
      const prev = this.prevHp.get(u.id);
      if (prev !== undefined && u.hp < prev - 1) {
        this.hitFlashes.set(u.id, 1.0);
        const lost = Math.round(prev - u.hp);
        if (lost >= 25 || u.isHero) {
          this.pushText({
            x: u.x + (Math.random() - 0.5) * 0.4,
            y: u.y - 0.8,
            vy: -1.1,
            text: `-${lost}`,
            color: u.isHero ? '#ff6b6b' : '#ffe082',
            age: 0,
            life: 0.75,
          });
        }
      }
      this.prevHp.set(u.id, u.hp);

      if (emitSmoke && u.hp > 0) {
        const damaged =
          (u.isStructure || u.kind === 'thor' || u.kind === 'battlecruiser') &&
          u.hp < u.maxHp * 0.55;
        if (damaged || u.kind === 'factory') {
          const isFlame = damaged && Math.random() < 0.28;
          this.pushParticle({
            x: u.x + (Math.random() - 0.5) * 0.65,
            y: u.y - 0.35,
            vx: 0.25 + (Math.random() - 0.5) * 0.25,
            vy: -0.95 - Math.random() * 0.4,
            size: 0.22,
            endSize: isFlame ? 0.42 : 0.8,
            age: 0,
            life: isFlame ? 0.5 : 1.15,
            color: isFlame ? '#ff6b26' : '#1c1716',
            alpha: damaged ? 0.68 : 0.45,
            additive: isFlame,
            drag: 0.6,
            shape: isFlame ? 'jagged' : 'circle',
            angle: Math.random() * Math.PI * 2,
            spin: 2,
          });
        }
      }
    }

    for (const [id, v] of this.hitFlashes) {
      const nv = v - dt * 6.5;
      if (nv <= 0) this.hitFlashes.delete(id);
      else this.hitFlashes.set(id, nv);
    }
    this.shakeMag = Math.max(0, this.shakeMag * Math.exp(-dt * 7.5) - dt * 0.6);
    this.whiteFlash = Math.max(0, this.whiteFlash - dt * 1.8);

    // Step particles, decals, lights, floating texts & embers
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (!p) continue;
      p.age += dt;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vy *= damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
    }

    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      if (!d) continue;
      d.age += dt;
      if (d.age >= d.life) this.decals.splice(i, 1);
    }

    for (let i = this.lights.length - 1; i >= 0; i--) {
      const l = this.lights[i];
      if (!l) continue;
      l.age += dt;
      if (l.age >= l.life) this.lights.splice(i, 1);
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const ft = this.texts[i];
      if (!ft) continue;
      ft.age += dt;
      ft.y += ft.vy * dt;
      if (ft.age >= ft.life) this.texts.splice(i, 1);
    }

    for (const em of this.embers) {
      em.x += (em.vx + Math.sin(mission.time * 1.8 + em.phase) * 0.008) * dt;
      em.y += em.vy * dt;
      if (em.y < -0.05) {
        em.y = 1.05;
        em.x = Math.random();
      }
      if (em.x < -0.05) em.x = 1.05;
      if (em.x > 1.05) em.x = -0.05;
    }

    if (this.seenTracers.size > 500) this.seenTracers.clear();
    if (this.seenEffects.size > 200) this.seenEffects.clear();
    if (this.seenDeaths.size > 300) this.seenDeaths.clear();
  }

  /** Draw persistent ground scorch craters, fading metallic wreckage husks & dynamic ground flash lights! */
  public drawDecalsAndLights(ctx: CanvasRenderingContext2D, vp: Viewport): void {
    for (const d of this.decals) {
      const p = vp.worldToScreen(d.x, d.y);
      const r = d.radius * vp.tileSize;
      if (p.x < -r || p.x > vp.screenWidth + r || p.y < -r || p.y > vp.screenHeight + r) continue;
      const fade = Math.min(1, (d.life - d.age) / 4);

      ctx.save();
      ctx.globalAlpha = fade;
      const grad = ctx.createRadialGradient(p.x, p.y, r * 0.08, p.x, p.y, r);
      if (d.kind === 'nuke_crater') {
        const ember = Math.max(0, 1 - d.age / 14);
        grad.addColorStop(
          0,
          ember > 0.08 ? `rgba(255, 115, 32, ${0.72 * ember})` : 'rgba(8, 6, 6, 0.88)',
        );
        grad.addColorStop(0.48, 'rgba(16, 12, 11, 0.82)');
        grad.addColorStop(1, 'rgba(16, 12, 11, 0)');
      } else if (d.kind === 'crater' || d.kind === 'wreckage') {
        const ember = Math.max(0, 1 - d.age / 5);
        grad.addColorStop(
          0,
          ember > 0.08 ? `rgba(255, 130, 42, ${0.6 * ember})` : 'rgba(10, 9, 9, 0.78)',
        );
        grad.addColorStop(0.55, 'rgba(18, 15, 14, 0.62)');
        grad.addColorStop(1, 'rgba(18, 15, 14, 0)');
      } else {
        grad.addColorStop(0, 'rgba(12, 10, 9, 0.5)');
        grad.addColorStop(1, 'rgba(12, 10, 9, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();

      // Charred jagged steel wreckage plates for destroyed structures & heavy vehicles
      if (d.kind === 'wreckage') {
        ctx.translate(p.x, p.y);
        for (let k = 0; k < 5; k++) {
          const a = d.seed + k * 1.28;
          const distR = r * (0.15 + ((k * 37) % 10) * 0.035);
          ctx.save();
          ctx.translate(Math.cos(a) * distR, Math.sin(a) * distR);
          ctx.rotate(a * 1.7);
          ctx.fillStyle = k % 2 === 0 ? '#2b323a' : '#1b2026';
          ctx.fillRect(-r * 0.16, -r * 0.09, r * 0.32, r * 0.18);
          ctx.strokeStyle = 'rgba(255, 125, 42, 0.35)';
          ctx.lineWidth = 1;
          ctx.strokeRect(-r * 0.16, -r * 0.09, r * 0.32, r * 0.18);
          ctx.restore();
        }
      }
      ctx.restore();
    }

    // Dynamic additive ground flash lighting pools on the riveted steel deck!
    if (this.lights.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const l of this.lights) {
        const p = vp.worldToScreen(l.x, l.y);
        const r = l.radius * vp.tileSize;
        if (p.x < -r || p.x > vp.screenWidth + r || p.y < -r || p.y > vp.screenHeight + r) continue;
        const inv = 1 - l.age / l.life;
        const a = l.peakAlpha * inv * inv;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        g.addColorStop(0, `rgba(${l.color}, ${a})`);
        g.addColorStop(1, `rgba(${l.color}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /** Draw glowing tracers, spell effects, jagged explosions, spinning shrapnel, callouts & embers. */
  public drawForeground(ctx: CanvasRenderingContext2D, vp: Viewport, mission: MissionState): void {
    // 1. Crisp weapon tracers & SCV welding arcs
    ctx.save();
    ctx.lineCap = 'round';
    for (const tr of mission.tracers) {
      if (tr.color === '#ff6b26' && tr.width >= 4) continue;
      if (tr.color === '#ffd24c') {
        const p1 = vp.worldToScreen(tr.x1, tr.y1);
        const p2 = vp.worldToScreen(tr.x2, tr.y2);
        const alpha = Math.max(0, Math.min(1, tr.ttl / Math.max(0.01, tr.maxTtl)));
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = '#ffcf54';
        ctx.globalAlpha = alpha * 0.65;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        ctx.setLineDash([]);
        continue;
      }
      const p1 = vp.worldToScreen(tr.x1, tr.y1);
      const p2 = vp.worldToScreen(tr.x2, tr.y2);
      const alpha = Math.max(0, Math.min(1, tr.ttl / Math.max(0.01, tr.maxTtl)));

      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = tr.color;
      ctx.globalAlpha = alpha * 0.55;
      ctx.lineWidth = Math.max(3, tr.width * 2.6);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = alpha * 0.92;
      ctx.lineWidth = Math.max(1.2, tr.width * 0.9);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
    ctx.restore();

    // 2. Pending Tactical Nuke orbital targeting laser + Ghost EMP charging rings
    for (const s of mission.pendingStrikes) {
      const p = vp.worldToScreen(s.x, s.y);
      const frac = Math.min(1, s.elapsed / Math.max(0.05, s.delay));
      const fullR = s.radius * vp.tileSize;
      ctx.save();
      if (s.kind === 'nuke') {
        ctx.fillStyle = `rgba(255, 42, 32, ${0.12 + 0.08 * Math.sin(mission.time * 12)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, fullR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ff4438';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, fullR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = '#ffe082';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(4, fullR * (1 - frac)), 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalCompositeOperation = 'lighter';
        const beamGrad = ctx.createLinearGradient(p.x, p.y - 240, p.x, p.y);
        beamGrad.addColorStop(0, 'rgba(255, 50, 30, 0)');
        beamGrad.addColorStop(1, `rgba(255, 70, 40, ${0.35 + frac * 0.65})`);
        ctx.strokeStyle = beamGrad;
        ctx.lineWidth = 2 + frac * 4.5;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - 240);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();

        ctx.fillStyle = '#ff2222';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.5 + Math.sin(mission.time * 22) * 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(200, 107, 255, 0.22)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, fullR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#d480ff';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(3, fullR * (1 - frac)), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Expanding shockwave rings from Mind Blast, Tank Shells, Ghost EMP & Nukes
    for (const e of mission.effects) {
      const p = vp.worldToScreen(e.x, e.y);
      const frac = Math.min(1, e.elapsed / Math.max(0.05, e.duration));
      const r = Math.max(4, e.radius * vp.tileSize * (0.28 + frac * 0.88));
      const inv = 1 - frac;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (e.kind === 'nuke_blast') {
        const g = ctx.createRadialGradient(p.x, p.y, r * 0.1, p.x, p.y, r);
        g.addColorStop(0, `rgba(255, 255, 230, ${inv * 0.85})`);
        g.addColorStop(0.55, `rgba(255, 145, 40, ${inv * 0.5})`);
        g.addColorStop(1, 'rgba(255, 60, 20, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(255, 235, 160, ${inv * 0.9})`;
        ctx.lineWidth = 4 * inv + 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 1.08, 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.kind === 'mind_blast' || e.kind === 'ghost_emp') {
        const g = ctx.createRadialGradient(p.x, p.y, r * 0.2, p.x, p.y, r);
        g.addColorStop(0, `rgba(220, 140, 255, ${inv * 0.45})`);
        g.addColorStop(1, 'rgba(130, 60, 255, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(225, 150, 255, ${inv * 0.95})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.kind === 'tank_shell') {
        ctx.strokeStyle = `rgba(255, 180, 90, ${inv * 0.85})`;
        ctx.lineWidth = 2.5 * inv + 0.8;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.strokeStyle = `rgba(110, 245, 255, ${inv * 0.85})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Particles (soot smoke + spinning metallic shrapnel first, then additive jagged fireballs!)
    for (const passAdditive of [false, true]) {
      ctx.save();
      if (passAdditive) ctx.globalCompositeOperation = 'lighter';
      for (const pt of this.particles) {
        if (pt.additive !== passAdditive) continue;
        const p = vp.worldToScreen(pt.x, pt.y);
        const f = pt.age / pt.life;
        const rad = (pt.size + (pt.endSize - pt.size) * f) * vp.tileSize;
        if (rad <= 0.4) continue;
        ctx.globalAlpha = pt.alpha * (1 - f);
        ctx.fillStyle = pt.color;

        if (pt.shape === 'shrapnel') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(pt.angle);
          ctx.fillRect(-rad * 1.1, -rad * 0.45, rad * 2.2, rad * 0.9);
          ctx.restore();
        } else if (pt.shape === 'jagged') {
          // 7-point jagged star-burst fireball polygon for crisp SC1 Remastered explosion silhouettes!
          ctx.beginPath();
          const spikes = 7;
          for (let k = 0; k < spikes * 2; k++) {
            const ang = pt.angle + (k * Math.PI) / spikes;
            const r = k % 2 === 0 ? rad * 1.15 : rad * 0.58;
            const px = p.x + Math.cos(ang) * r;
            const py = p.y + Math.sin(ang) * r;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 5. Ambient drifting volcanic embers
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const em of this.embers) {
      const ex = em.x * vp.screenWidth;
      const ey = em.y * vp.screenHeight;
      const flicker = 0.45 + 0.45 * Math.sin(mission.time * 5 + em.phase);
      ctx.globalAlpha = flicker * 0.7;
      ctx.fillStyle = em.size > 2.2 ? '#ffb84d' : '#ff6b26';
      ctx.beginPath();
      ctx.arc(ex, ey, em.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 6. Floating combat callouts
    if (this.texts.length > 0) {
      ctx.save();
      ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      for (const ft of this.texts) {
        const p = vp.worldToScreen(ft.x, ft.y);
        const alpha = Math.max(0, 1 - ft.age / ft.life);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
        ctx.fillText(ft.text, p.x + 1, p.y + 1);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, p.x, p.y);
      }
      ctx.restore();
    }

    // 7. Brief blinding thermal flash on Tactical Nuke impact
    if (this.whiteFlash > 0.01) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 248, 225, ${Math.min(0.65, this.whiteFlash)})`;
      ctx.fillRect(0, 0, vp.screenWidth, vp.screenHeight);
      ctx.restore();
    }
  }
}
