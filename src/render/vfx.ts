/**
 * Native-HD real-time VFX, Particle, Scorch-Decal, Screen-Shake & Floating Callout Engine.
 *
 * Purely client-side visual observer of `MissionState` (zero coupling into `src/game/`!):
 * - Persistent ground craters & burn scorch marks (Siege Tank shells, Hellions, Nukes).
 * - Multi-stage fireballs, additive sparks, billowing rising smoke plumes & damage smoke.
 * - Volumetric Hellion flamethrower jets, electric Mind Blast lightning arcs, Consumption
 *   siphon orbs, Medic emerald nano-streams, and SCV welding sparks.
 * - Monumental Tactical Nuke spectacle: red orbital laser reticle -> blinding white flash
 *   + heavy screen shake + double shockwave + towering mushroom fireball + crater!
 * - Ambient drifting volcanic embers across New Folsom.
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
}

interface GroundDecal {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly kind: 'crater' | 'nuke_crater' | 'scorch';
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
  x: number; // normalized [0..1] screen coords
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
}

const MAX_PARTICLES = 650;
const MAX_DECALS = 140;
const MAX_TEXTS = 36;

export class VfxEngine {
  private particles: Particle[] = [];
  private decals: GroundDecal[] = [];
  private texts: FloatingText[] = [];
  private embers: Ember[] = [];
  private seenTracers = new Set<number>();
  private seenEffects = new Set<number>();
  private seenDeaths = new Set<number>();
  private prevHp = new Map<number, number>();
  private hitFlashes = new Map<number, number>();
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
    this.texts = [];
    this.seenTracers.clear();
    this.seenEffects.clear();
    this.seenDeaths.clear();
    this.prevHp.clear();
    this.hitFlashes.clear();
    this.shakeMag = 0;
    this.whiteFlash = 0;
    this.lastSimTime = -1;
  }

  public getHitFlash(unitId: number): number {
    return this.hitFlashes.get(unitId) ?? 0;
  }

  private pushParticle(p: Particle): void {
    if (this.particles.length >= MAX_PARTICLES) {
      this.particles.shift();
    }
    this.particles.push(p);
  }

  private pushDecal(d: GroundDecal): void {
    if (this.decals.length >= MAX_DECALS) {
      this.decals.shift();
    }
    this.decals.push(d);
  }

  private pushText(t: FloatingText): void {
    if (this.texts.length >= MAX_TEXTS) {
      this.texts.shift();
    }
    this.texts.push(t);
  }

  private spawnExplosion(x: number, y: number, scale: number, heavy: boolean): void {
    // Rising dark smoke plumes
    const smokeCount = heavy ? 12 : 5;
    for (let i = 0; i < smokeCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.3 + Math.random() * 1.1) * scale;
      this.pushParticle({
        x: x + (Math.random() - 0.5) * 0.3 * scale,
        y: y + (Math.random() - 0.5) * 0.3 * scale,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 0.65,
        size: 0.25 * scale,
        endSize: (0.75 + Math.random() * 0.55) * scale,
        age: 0,
        life: 0.7 + Math.random() * 0.55,
        color: '#221c1a',
        alpha: 0.68,
        additive: false,
        drag: 2.2,
      });
    }

    // Core fireballs
    const fireCount = heavy ? 14 : 6;
    for (let i = 0; i < fireCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.4 + Math.random() * 1.6) * scale;
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: (0.26 + Math.random() * 0.2) * scale,
        endSize: (0.65 + Math.random() * 0.4) * scale,
        age: 0,
        life: 0.26 + Math.random() * 0.22,
        color: i % 3 === 0 ? '#fff2a6' : i % 2 === 0 ? '#ff9436' : '#ff4d26',
        alpha: 0.95,
        additive: true,
        drag: 3.4,
      });
    }

    // Flying glowing sparks
    const sparkCount = heavy ? 22 : 10;
    for (let i = 0; i < sparkCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (1.8 + Math.random() * 3.8) * scale;
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: 0.12 * Math.min(1.5, scale),
        endSize: 0.02,
        age: 0,
        life: 0.28 + Math.random() * 0.3,
        color: i % 2 === 0 ? '#ffe580' : '#ff7b29',
        alpha: 1,
        additive: true,
        drag: 3.8,
      });
    }
  }

  private spawnNukeSpectacle(x: number, y: number, radius: number): void {
    this.shakeMag = Math.max(this.shakeMag, 16);
    this.whiteFlash = 0.72;
    this.pushDecal({ x, y, radius: radius * 0.85, kind: 'nuke_crater', age: 0, life: 95 });

    // Towering multi-layered mushroom fireball & billowing smoke
    for (let i = 0; i < 48; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.6 + Math.random() * radius * 1.45;
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 0.8,
        size: 0.6 + Math.random() * 0.6,
        endSize: 2.2 + Math.random() * 1.8,
        age: 0,
        life: 1.4 + Math.random() * 1.2,
        color: i % 3 === 0 ? '#30221d' : '#1b1412',
        alpha: 0.75,
        additive: false,
        drag: 1.8,
      });
    }
    for (let i = 0; i < 56; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.8 + Math.random() * radius * 1.8;
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: 0.55 + Math.random() * 0.65,
        endSize: 1.8 + Math.random() * 1.2,
        age: 0,
        life: 0.5 + Math.random() * 0.65,
        color: i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? '#ffcf54' : '#ff5a1f',
        alpha: 0.95,
        additive: true,
        drag: 2.4,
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
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      const px = x1 + dx * f + (Math.random() - 0.5) * 0.25;
      const py = y1 + dy * f + (Math.random() - 0.5) * 0.25;
      this.pushParticle({
        x: px,
        y: py,
        vx: dx * 0.25 + (Math.random() - 0.5) * 0.5,
        vy: dy * 0.25 + (Math.random() - 0.5) * 0.5,
        size: 0.16 + f * 0.28,
        endSize: 0.35 + f * 0.45,
        age: 0,
        life: 0.22 + f * 0.16,
        color: i < 4 ? '#fff4b0' : i < 8 ? '#ff8b2b' : '#e03e1a',
        alpha: 0.9,
        additive: true,
        drag: 3.0,
      });
    }
    this.pushDecal({
      x: (x1 + x2) * 0.5,
      y: (y1 + y2) * 0.5,
      radius: 0.85,
      kind: 'scorch',
      age: 0,
      life: 16,
    });
  }

  /** Step particles, observe new sim events, and decay screen shake. */
  public update(mission: MissionState, dt: number): void {
    if (mission.time < this.lastSimTime - 0.01) {
      this.reset();
    }
    this.lastSimTime = mission.time;

    // 1. Observe new tracers -> muzzle flashes, impact sparks, Hellion flamethrowers, heal/repair particles!
    for (const tr of mission.tracers) {
      if (this.seenTracers.has(tr.id)) continue;
      this.seenTracers.add(tr.id);

      if (tr.color === '#ff6b26' && tr.width >= 4) {
        // Hellion volumetric line flame!
        this.spawnFlameJet(tr.x1, tr.y1, tr.x2, tr.y2);
      } else if (tr.color === '#56ff9a') {
        // Medic emerald nano-heal sparkles
        for (let k = 0; k < 4; k++) {
          const f = 0.3 + Math.random() * 0.7;
          this.pushParticle({
            x: tr.x1 + (tr.x2 - tr.x1) * f,
            y: tr.y1 + (tr.y2 - tr.y1) * f,
            vx: (Math.random() - 0.5) * 0.6,
            vy: -0.9 - Math.random() * 0.6,
            size: 0.14,
            endSize: 0.02,
            age: 0,
            life: 0.4,
            color: '#56ff9a',
            alpha: 0.9,
            additive: true,
            drag: 2.0,
          });
        }
      } else if (tr.color === '#ffd24c') {
        // SCV welding sparks
        for (let k = 0; k < 5; k++) {
          const a = Math.random() * Math.PI * 2;
          this.pushParticle({
            x: tr.x2,
            y: tr.y2,
            vx: Math.cos(a) * (1.2 + Math.random() * 1.8),
            vy: Math.sin(a) * (1.2 + Math.random() * 1.8),
            size: 0.1,
            endSize: 0.02,
            age: 0,
            life: 0.28,
            color: '#ffe066',
            alpha: 1,
            additive: true,
            drag: 4.0,
          });
        }
      } else if (tr.color === '#d966ff') {
        // Tosh Consumption violet siphon orbs!
        for (let k = 0; k < 10; k++) {
          const f = k / 10;
          this.pushParticle({
            x: tr.x1 + (tr.x2 - tr.x1) * f,
            y: tr.y1 + (tr.y2 - tr.y1) * f,
            vx: (tr.x2 - tr.x1) * 1.2 + (Math.random() - 0.5) * 0.6,
            vy: (tr.y2 - tr.y1) * 1.2 + (Math.random() - 0.5) * 0.6,
            size: 0.18,
            endSize: 0.04,
            age: 0,
            life: 0.35 + Math.random() * 0.15,
            color: k % 2 === 0 ? '#e080ff' : '#70f5ff',
            alpha: 0.95,
            additive: true,
            drag: 1.5,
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
        // Standard ballistic/energy muzzle flash + impact sparks!
        this.pushParticle({
          x: tr.x1,
          y: tr.y1,
          vx: (tr.x2 - tr.x1) * 0.12,
          vy: (tr.y2 - tr.y1) * 0.12,
          size: tr.width >= 2 ? 0.34 : 0.22,
          endSize: 0.05,
          age: 0,
          life: 0.11,
          color: '#fff4c2',
          alpha: 0.95,
          additive: true,
          drag: 5,
        });
        for (let k = 0; k < 3; k++) {
          const a = Math.random() * Math.PI * 2;
          this.pushParticle({
            x: tr.x2,
            y: tr.y2,
            vx: Math.cos(a) * (1.2 + Math.random() * 1.8),
            vy: Math.sin(a) * (1.2 + Math.random() * 1.8),
            size: 0.1,
            endSize: 0.02,
            age: 0,
            life: 0.18,
            color: tr.color,
            alpha: 0.95,
            additive: true,
            drag: 4.5,
          });
        }
      }
    }
    this.prevEnergy = mission.hero.energy;

    // 2. Observe new simulation effects (Tank shells, Mind Blast, Ghost EMP, Nuke blasts!)
    for (const ef of mission.effects) {
      if (this.seenEffects.has(ef.id)) continue;
      this.seenEffects.add(ef.id);

      if (ef.kind === 'nuke_blast') {
        this.spawnNukeSpectacle(ef.x, ef.y, ef.radius);
      } else if (ef.kind === 'tank_shell') {
        this.spawnExplosion(ef.x, ef.y, 1.35, true);
        this.shakeMag = Math.max(this.shakeMag, 3.6);
        this.pushDecal({
          x: ef.x,
          y: ef.y,
          radius: ef.radius * 0.72,
          kind: 'crater',
          age: 0,
          life: 45,
        });
      } else if (ef.kind === 'mind_blast') {
        this.shakeMag = Math.max(this.shakeMag, 2.2);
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
          });
        }
      } else if (ef.kind === 'ghost_emp') {
        this.shakeMag = Math.max(this.shakeMag, 4.0);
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
          });
        }
      }
    }

    // 3. Observe new unit deaths -> multi-stage explosions & wreckage scorch decals!
    for (const d of mission.deaths) {
      if (this.seenDeaths.has(d.id)) continue;
      this.seenDeaths.add(d.id);
      const isBig = d.duration > 0.75;
      this.spawnExplosion(d.x, d.y, isBig ? 1.75 : 0.85, isBig);
      if (isBig) {
        this.shakeMag = Math.max(this.shakeMag, 5.5);
        this.pushDecal({ x: d.x, y: d.y, radius: 1.35, kind: 'crater', age: 0, life: 55 });
      } else {
        this.pushDecal({ x: d.x, y: d.y, radius: 0.55, kind: 'scorch', age: 0, life: 22 });
      }
    }

    // 4. Hit flashes & subtle floating damage numbers on hero/boss hits + damaged structure smoke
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

      // Billowing smoke & sparks from damaged structures/heavy mech (< 55% HP) or active Factories!
      if (emitSmoke && u.hp > 0) {
        const damaged =
          (u.isStructure || u.kind === 'thor' || u.kind === 'battlecruiser') &&
          u.hp < u.maxHp * 0.55;
        if (damaged || u.kind === 'factory') {
          this.pushParticle({
            x: u.x + (Math.random() - 0.5) * 0.6,
            y: u.y - 0.3,
            vx: 0.25 + (Math.random() - 0.5) * 0.25,
            vy: -0.95 - Math.random() * 0.4,
            size: 0.2,
            endSize: 0.75,
            age: 0,
            life: 1.1,
            color: damaged && Math.random() < 0.3 ? '#ff6b26' : '#1e1918',
            alpha: damaged ? 0.65 : 0.42,
            additive: damaged && Math.random() < 0.25,
            drag: 0.6,
          });
        }
      }
    }

    // Decay hit flashes, shake & white flash
    for (const [id, v] of this.hitFlashes) {
      const nv = v - dt * 6.5;
      if (nv <= 0) this.hitFlashes.delete(id);
      else this.hitFlashes.set(id, nv);
    }
    this.shakeMag = Math.max(0, this.shakeMag * Math.exp(-dt * 7.5) - dt * 0.6);
    this.whiteFlash = Math.max(0, this.whiteFlash - dt * 1.8);

    // Step particles, decals, floating texts, and ambient embers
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
    }

    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      if (!d) continue;
      d.age += dt;
      if (d.age >= d.life) this.decals.splice(i, 1);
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

    // Bound seen sets so memory never grows unbounded on long games
    if (this.seenTracers.size > 500) this.seenTracers.clear();
    if (this.seenEffects.size > 200) this.seenEffects.clear();
    if (this.seenDeaths.size > 300) this.seenDeaths.clear();
  }

  /** Draw persistent ground scorch marks & blast craters (drawn UNDER units). */
  public drawDecals(ctx: CanvasRenderingContext2D, vp: Viewport): void {
    for (const d of this.decals) {
      const p = vp.worldToScreen(d.x, d.y);
      const r = d.radius * vp.tileSize;
      if (p.x < -r || p.x > vp.screenWidth + r || p.y < -r || p.y > vp.screenHeight + r) continue;
      const fade = Math.min(1, (d.life - d.age) / 4);

      ctx.save();
      ctx.globalAlpha = fade;
      const grad = ctx.createRadialGradient(p.x, p.y, r * 0.1, p.x, p.y, r);
      if (d.kind === 'nuke_crater') {
        const ember = Math.max(0, 1 - d.age / 12);
        grad.addColorStop(
          0,
          ember > 0.1 ? `rgba(255, 110, 30, ${0.65 * ember})` : 'rgba(8, 6, 6, 0.85)',
        );
        grad.addColorStop(0.45, 'rgba(16, 12, 11, 0.78)');
        grad.addColorStop(1, 'rgba(16, 12, 11, 0)');
      } else if (d.kind === 'crater') {
        const ember = Math.max(0, 1 - d.age / 4);
        grad.addColorStop(
          0,
          ember > 0.1 ? `rgba(255, 130, 45, ${0.55 * ember})` : 'rgba(12, 10, 10, 0.72)',
        );
        grad.addColorStop(0.55, 'rgba(20, 16, 15, 0.58)');
        grad.addColorStop(1, 'rgba(20, 16, 15, 0)');
      } else {
        grad.addColorStop(0, 'rgba(15, 12, 10, 0.45)');
        grad.addColorStop(1, 'rgba(15, 12, 10, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /** Draw glowing tracers, spell effects, particles, floating callouts & ambient embers (ABOVE units). */
  public drawForeground(ctx: CanvasRenderingContext2D, vp: Viewport, mission: MissionState): void {
    // 1. Crisp glowing weapon tracers (skip Hellion line flames & SCV welding arcs — rendered as particles/sparks!)
    ctx.save();
    ctx.lineCap = 'round';
    for (const tr of mission.tracers) {
      if (tr.color === '#ff6b26' && tr.width >= 4) continue;
      if (tr.color === '#ffd24c') {
        // Subtle flickering SCV welding arc (clearly distinct from weapon lasers!)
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

      // Soft colored outer bloom
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = tr.color;
      ctx.globalAlpha = alpha * 0.55;
      ctx.lineWidth = Math.max(3, tr.width * 2.6);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      // White-hot inner core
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
        // Pulsing red danger zone & converging orbital ring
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

        // Converging white-orange countdown ring
        ctx.strokeStyle = '#ffe082';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(4, fullR * (1 - frac)), 0, Math.PI * 2);
        ctx.stroke();

        // Iconic SC2 red laser targeting dot & vertical descending orbital beam!
        ctx.globalCompositeOperation = 'lighter';
        const beamGrad = ctx.createLinearGradient(p.x, p.y - 220, p.x, p.y);
        beamGrad.addColorStop(0, 'rgba(255, 50, 30, 0)');
        beamGrad.addColorStop(1, `rgba(255, 70, 40, ${0.35 + frac * 0.65})`);
        ctx.strokeStyle = beamGrad;
        ctx.lineWidth = 2 + frac * 4;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - 220);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();

        ctx.fillStyle = '#ff2222';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.5 + Math.sin(mission.time * 22) * 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Ghost EMP charging violet ring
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

    // 4. Particles (smoke pass first, then additive fire/sparks/psionics!)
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
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 5. Ambient drifting volcanic embers across viewport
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

    // 6. Floating combat callouts (-35, +124E, NUCLEAR IMPACT)
    if (this.texts.length > 0) {
      ctx.save();
      ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      for (const ft of this.texts) {
        const p = vp.worldToScreen(ft.x, ft.y);
        const alpha = Math.max(0, 1 - ft.age / ft.life);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
        ctx.fillText(ft.text, p.x + 1, p.y + 1);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, p.x, p.y);
      }
      ctx.restore();
    }

    // 7. Brief blinding white flash on Tactical Nuke detonation
    if (this.whiteFlash > 0.01) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 248, 225, ${Math.min(0.65, this.whiteFlash)})`;
      ctx.fillRect(0, 0, vp.screenWidth, vp.screenHeight);
      ctx.restore();
    }
  }
}
