/**
 * SC1-Remastered / Factorio Raster Flipbook VFX, Attack Animation & Decal Engine.
 *
 * Replaces flat vector circles/polygons with pre-rendered painted HD sprite flipbooks:
 * - 8-frame volumetric fiery explosions (`vfx_explosion_fire.png`)
 * - 8-frame towering nuclear mushroom cloud (`vfx_nuke_blast.png`)
 * - 4-frame roaring directional Hellion flamethrower jet (`vfx_flamethrower.png`)
 * - Painted ballistic muzzle blasts, cyan plasma/railgun bursts, armor spark splashes &
 *   crackling electric-violet psionic shockwaves (`vfx_muzzle_and_hit.png`)
 * - Painted billowing soot smoke clouds (`vfx_smoke_plume.png`)
 * - Painted top-down blast craters, nuke craters, burn marks & twisted wreckage (`vfx_crater_decal.png`)
 * - High-speed traveling painted projectile bolts + dynamic ground flash illumination!
 */
import type { MissionState } from '../game/mission_types';
import type { PaintedArtBank } from './art_bank';
import type { Viewport } from './viewport';

interface SpriteFlipbook {
  readonly kind:
    | 'explosion'
    | 'nuke'
    | 'flamethrower'
    | 'muzzle_ballistic'
    | 'muzzle_plasma'
    | 'impact_sparks'
    | 'psionic_burst';
  readonly x: number;
  readonly y: number;
  /** World-tile display size (width/diameter, or jet length for flamethrower). */
  readonly size: number;
  readonly angle: number;
  readonly spin: number;
  age: number;
  readonly life: number;
}

interface TravelingBolt {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly angle: number;
  readonly kind: 'ballistic' | 'plasma' | 'shell' | 'heal' | 'weld' | 'siphon';
  readonly width: number;
  age: number;
  readonly life: number;
}

interface SmokePuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  endSize: number;
  angle: number;
  spin: number;
  readonly variant: number; // 0..3 quadrant of vfx_smoke_plume
  age: number;
  readonly life: number;
  readonly alpha: number;
}

interface SparkBit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  readonly life: number;
  readonly color: string;
  readonly drag: number;
  readonly shrapnel: boolean;
  angle: number;
  spin: number;
}

interface GroundDecal {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  /** 0 = tank crater, 1 = nuke crater, 2 = burn scorch, 3 = charred wreckage */
  readonly variant: 0 | 1 | 2 | 3;
  readonly angle: number;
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

const MAX_FLIPBOOKS = 110;
const MAX_BOLTS = 120;
const MAX_SMOKE = 180;
const MAX_SPARKS = 260;
const MAX_DECALS = 150;
const MAX_LIGHTS = 48;
const MAX_TEXTS = 36;

function shortestAngleDiff(from: number, to: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/** Draw one cell `(col, row)` of a `cols x rows` sprite sheet centered at `(0, 0)`. */
function drawSheetCell(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cols: number,
  rows: number,
  col: number,
  row: number,
  dstX: number,
  dstY: number,
  dstW: number,
  dstH: number,
): void {
  const cw = img.naturalWidth / cols;
  const ch = img.naturalHeight / rows;
  ctx.drawImage(img, col * cw, row * ch, cw, ch, dstX, dstY, dstW, dstH);
}

export class VfxEngine {
  private flipbooks: SpriteFlipbook[] = [];
  private bolts: TravelingBolt[] = [];
  private smoke: SmokePuff[] = [];
  private sparks: SparkBit[] = [];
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
    for (let i = 0; i < 38; i++) {
      this.embers.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.35) * 0.025,
        vy: -(0.025 + Math.random() * 0.045),
        size: 1.1 + Math.random() * 1.8,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public reset(): void {
    this.flipbooks = [];
    this.bolts = [];
    this.smoke = [];
    this.sparks = [];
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

  private pushFlipbook(f: SpriteFlipbook): void {
    if (this.flipbooks.length >= MAX_FLIPBOOKS) this.flipbooks.shift();
    this.flipbooks.push(f);
  }

  private pushBolt(b: TravelingBolt): void {
    if (this.bolts.length >= MAX_BOLTS) this.bolts.shift();
    this.bolts.push(b);
  }

  private pushSmoke(s: SmokePuff): void {
    if (this.smoke.length >= MAX_SMOKE) this.smoke.shift();
    this.smoke.push(s);
  }

  private pushSpark(s: SparkBit): void {
    if (this.sparks.length >= MAX_SPARKS) this.sparks.shift();
    this.sparks.push(s);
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
    // 1. Primary 8-frame painted volumetric fiery explosion flipbook!
    this.pushFlipbook({
      kind: 'explosion',
      x,
      y,
      size: (heavy ? 3.9 : 2.2) * scale,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.4,
      age: 0,
      life: heavy ? 0.78 : 0.55,
    });
    // Secondary offset sub-burst for heavy vehicle/structure kills
    if (heavy) {
      this.pushFlipbook({
        kind: 'explosion',
        x: x + (Math.random() - 0.5) * 0.9 * scale,
        y: y + (Math.random() - 0.5) * 0.9 * scale,
        size: 2.8 * scale,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.5,
        age: -0.1,
        life: 0.7,
      });
    }

    // 2. Dynamic ground flash illumination on the steel deck
    this.pushLight({
      x,
      y,
      radius: (heavy ? 4.8 : 2.8) * scale,
      color: '255, 145, 50',
      peakAlpha: heavy ? 0.58 : 0.36,
      age: 0,
      life: heavy ? 0.42 : 0.25,
    });

    // 3. Rising billowing painted smoke puffs
    const puffs = heavy ? 5 : 2;
    for (let i = 0; i < puffs; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.25 + Math.random() * 0.75) * scale;
      this.pushSmoke({
        x: x + (Math.random() - 0.5) * 0.4 * scale,
        y: y + (Math.random() - 0.5) * 0.4 * scale,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 0.75,
        size: 0.8 * scale,
        endSize: (2.2 + Math.random() * 1.1) * scale,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 1.1,
        variant: Math.floor(Math.random() * 4),
        age: 0,
        life: 1.05 + Math.random() * 0.65,
        alpha: heavy ? 0.78 : 0.56,
      });
    }

    // 4. Flying metallic shrapnel chunks & hot sparks
    const bits = heavy ? 12 : 5;
    for (let i = 0; i < bits; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (2.2 + Math.random() * 4.2) * scale;
      const isMetal = i % 3 === 0;
      this.pushSpark({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: isMetal ? 0.14 * scale : 0.08 * scale,
        age: 0,
        life: 0.35 + Math.random() * 0.35,
        color: isMetal ? '#5d6a78' : i % 2 === 0 ? '#ffe580' : '#ff8533',
        drag: 3.4,
        shrapnel: isMetal,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 18,
      });
    }
  }

  private spawnNukeSpectacle(x: number, y: number, radius: number): void {
    this.shakeMag = Math.max(this.shakeMag, 20);
    this.whiteFlash = 0.82;

    // Massive towering 8-frame painted nuclear mushroom cloud flipbook!
    this.pushFlipbook({
      kind: 'nuke',
      x,
      y: y - 1.2,
      size: radius * 2.55,
      angle: 0,
      spin: 0,
      age: 0,
      life: 2.1,
    });

    // Painted nuclear blast crater decal
    this.pushDecal({
      x,
      y,
      radius: radius * 0.92,
      variant: 1,
      angle: Math.random() * Math.PI * 2,
      age: 0,
      life: 120,
    });

    // Intense thermal ground flash illumination
    this.pushLight({
      x,
      y,
      radius: radius * 2.1,
      color: '255, 205, 105',
      peakAlpha: 0.88,
      age: 0,
      life: 1.5,
    });

    // Lingering outer ring of billowing painted smoke puffs
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.random() * 0.3;
      const sp = 1.6 + Math.random() * 2.4;
      this.pushSmoke({
        x: x + Math.cos(a) * 1.4,
        y: y + Math.sin(a) * 1.0,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 0.5,
        size: 1.8,
        endSize: 4.5 + Math.random() * 1.8,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.8,
        variant: i % 4,
        age: 0,
        life: 1.8 + Math.random() * 1.0,
        alpha: 0.72,
      });
    }

    this.pushText({
      x,
      y: y - 1.5,
      vy: -1.1,
      text: '☢ NUCLEAR IMPACT',
      color: '#ffe066',
      age: 0,
      life: 1.6,
    });
  }

  private spawnFlameJet(x1: number, y1: number, x2: number, y2: number): void {
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const len = Math.max(2.5, Math.hypot(x2 - x1, y2 - y1));
    // Roaring 4-frame painted horizontal volumetric flamethrower jet rotated along aim vector!
    this.pushFlipbook({
      kind: 'flamethrower',
      x: x1,
      y: y1,
      size: len * 1.08,
      angle: ang,
      spin: 0,
      age: 0,
      life: 0.42,
    });
    this.pushLight({
      x: (x1 + x2) * 0.5,
      y: (y1 + y2) * 0.5,
      radius: 3.6,
      color: '255, 118, 35',
      peakAlpha: 0.42,
      age: 0,
      life: 0.35,
    });
    // Trailing painted soot smoke along the flame cone
    for (let i = 0; i < 2; i++) {
      const f = 0.45 + i * 0.35;
      this.pushSmoke({
        x: x1 + (x2 - x1) * f,
        y: y1 + (y2 - y1) * f,
        vx: (x2 - x1) * 0.12,
        vy: -0.65,
        size: 0.7,
        endSize: 1.9,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 1.2,
        variant: Math.floor(Math.random() * 4),
        age: 0,
        life: 0.85,
        alpha: 0.48,
      });
    }
    this.pushDecal({
      x: x1 + (x2 - x1) * 0.55,
      y: y1 + (y2 - y1) * 0.55,
      radius: 1.05,
      variant: 2,
      angle: ang + Math.PI / 4,
      age: 0,
      life: 20,
    });
  }

  /** Step all flipbooks, projectiles, smoke, sparks, decals & smooth headings. */
  public update(mission: MissionState, dt: number): void {
    if (mission.time < this.lastSimTime - 0.01) {
      this.reset();
    }
    this.lastSimTime = mission.time;

    // 0. Smooth shortest-angle heading interpolation for buttery 32-direction turns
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

    // 1. Observe new tracers -> painted muzzle blasts, traveling projectile bolts, spark impacts & flames!
    for (const tr of mission.tracers) {
      if (this.seenTracers.has(tr.id)) continue;
      this.seenTracers.add(tr.id);

      const ang = Math.atan2(tr.y2 - tr.y1, tr.x2 - tr.x1);
      if (tr.color === '#ff6b26' && tr.width >= 4) {
        this.spawnFlameJet(tr.x1, tr.y1, tr.x2, tr.y2);
      } else if (tr.color === '#56ff9a') {
        this.pushBolt({
          x1: tr.x1,
          y1: tr.y1,
          x2: tr.x2,
          y2: tr.y2,
          angle: ang,
          kind: 'heal',
          width: 2,
          age: 0,
          life: 0.24,
        });
      } else if (tr.color === '#ffd24c') {
        this.pushBolt({
          x1: tr.x1,
          y1: tr.y1,
          x2: tr.x2,
          y2: tr.y2,
          angle: ang,
          kind: 'weld',
          width: 1.5,
          age: 0,
          life: 0.18,
        });
        this.pushFlipbook({
          kind: 'impact_sparks',
          x: tr.x2,
          y: tr.y2,
          size: 0.85,
          angle: Math.random() * Math.PI * 2,
          spin: 0,
          age: 0,
          life: 0.18,
        });
      } else if (tr.color === '#d966ff') {
        this.pushBolt({
          x1: tr.x1,
          y1: tr.y1,
          x2: tr.x2,
          y2: tr.y2,
          angle: ang,
          kind: 'siphon',
          width: 3,
          age: 0,
          life: 0.38,
        });
        this.pushFlipbook({
          kind: 'psionic_burst',
          x: tr.x2,
          y: tr.y2,
          size: 1.9,
          angle: Math.random() * Math.PI * 2,
          spin: 1.5,
          age: 0,
          life: 0.42,
        });
        this.pushLight({
          x: tr.x2,
          y: tr.y2,
          radius: 2.8,
          color: '215, 110, 255',
          peakAlpha: 0.45,
          age: 0,
          life: 0.36,
        });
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
        const isPlasma = tr.color === '#8cf5ff' || tr.color === '#66e0ff' || tr.color === '#66f0ff';
        const isShell = tr.color === '#ff9a3c';
        const muzzleScale = isShell ? 2.1 : tr.width >= 2 ? 1.5 : 1.05;

        // Painted directional muzzle blast right at the weapon barrel!
        this.pushFlipbook({
          kind: isPlasma ? 'muzzle_plasma' : 'muzzle_ballistic',
          x: tr.x1 + Math.cos(ang) * 0.28,
          y: tr.y1 + Math.sin(ang) * 0.28,
          size: muzzleScale,
          angle: ang,
          spin: 0,
          age: 0,
          life: isShell ? 0.22 : 0.14,
        });

        // High-speed kinetic projectile streak traveling barrel -> target!
        this.pushBolt({
          x1: tr.x1,
          y1: tr.y1,
          x2: tr.x2,
          y2: tr.y2,
          angle: ang,
          kind: isShell ? 'shell' : isPlasma ? 'plasma' : 'ballistic',
          width: tr.width,
          age: 0,
          life: isShell ? 0.18 : 0.12,
        });

        // Painted armor spark splash on impact!
        if (!isShell) {
          this.pushFlipbook({
            kind: 'impact_sparks',
            x: tr.x2,
            y: tr.y2,
            size: tr.width >= 2 ? 1.45 : 0.95,
            angle: ang + Math.PI + (Math.random() - 0.5) * 0.6,
            spin: 0,
            age: -0.05,
            life: 0.2,
          });
        }

        // Dynamic steel-deck muzzle flash illumination
        this.pushLight({
          x: tr.x1,
          y: tr.y1,
          radius: isShell ? 3.2 : tr.width >= 2 ? 2.2 : 1.5,
          color: isPlasma ? '100, 235, 255' : '255, 190, 90',
          peakAlpha: isShell ? 0.45 : 0.24,
          age: 0,
          life: 0.14,
        });
      }
    }
    this.prevEnergy = mission.hero.energy;

    // 2. Observe simulation effects (Tank shells, Mind Blast, Ghost EMP, Nukes!)
    for (const ef of mission.effects) {
      if (this.seenEffects.has(ef.id)) continue;
      this.seenEffects.add(ef.id);

      if (ef.kind === 'nuke_blast') {
        this.spawnNukeSpectacle(ef.x, ef.y, ef.radius);
      } else if (ef.kind === 'tank_shell') {
        this.spawnExplosion(ef.x, ef.y, 1.32, true);
        this.shakeMag = Math.max(this.shakeMag, 4.0);
        this.pushDecal({
          x: ef.x,
          y: ef.y,
          radius: ef.radius * 0.85,
          variant: 0,
          angle: Math.random() * Math.PI * 2,
          age: 0,
          life: 52,
        });
      } else if (ef.kind === 'mind_blast') {
        this.shakeMag = Math.max(this.shakeMag, 2.4);
        this.pushFlipbook({
          kind: 'psionic_burst',
          x: ef.x,
          y: ef.y,
          size: ef.radius * 2.3,
          angle: Math.random() * Math.PI * 2,
          spin: 1.4,
          age: 0,
          life: 0.55,
        });
        this.pushLight({
          x: ef.x,
          y: ef.y,
          radius: ef.radius * 1.75,
          color: '210, 120, 255',
          peakAlpha: 0.58,
          age: 0,
          life: 0.48,
        });
      } else if (ef.kind === 'ghost_emp') {
        this.shakeMag = Math.max(this.shakeMag, 4.2);
        this.pushFlipbook({
          kind: 'psionic_burst',
          x: ef.x,
          y: ef.y,
          size: ef.radius * 2.4,
          angle: Math.random() * Math.PI * 2,
          spin: -1.8,
          age: 0,
          life: 0.62,
        });
        this.pushLight({
          x: ef.x,
          y: ef.y,
          radius: ef.radius * 1.85,
          color: '190, 100, 255',
          peakAlpha: 0.65,
          age: 0,
          life: 0.52,
        });
      } else if (ef.kind === 'snipe_hit') {
        this.shakeMag = Math.max(this.shakeMag, 1.8);
        this.pushFlipbook({
          kind: 'impact_sparks',
          x: ef.x,
          y: ef.y,
          size: 1.85,
          angle: Math.random() * Math.PI * 2,
          spin: 0,
          age: 0,
          life: 0.28,
        });
        this.pushLight({
          x: ef.x,
          y: ef.y,
          radius: 2.6,
          color: '110, 245, 255',
          peakAlpha: 0.65,
          age: 0,
          life: 0.3,
        });
        this.pushText({
          x: ef.x,
          y: ef.y - 0.8,
          vy: -1.4,
          text: '125 SNIPE!',
          color: '#78f8ff',
          age: 0,
          life: 0.9,
        });
      } else if (ef.kind === 'domination_cast') {
        this.shakeMag = Math.max(this.shakeMag, 2.2);
        this.pushFlipbook({
          kind: 'psionic_burst',
          x: ef.x,
          y: ef.y,
          size: 3.4,
          angle: Math.random() * Math.PI * 2,
          spin: 2.0,
          age: 0,
          life: 0.58,
        });
        this.pushLight({
          x: ef.x,
          y: ef.y,
          radius: 3.4,
          color: '215, 115, 255',
          peakAlpha: 0.62,
          age: 0,
          life: 0.48,
        });
        this.pushText({
          x: ef.x,
          y: ef.y - 1.0,
          vy: -1.2,
          text: 'DOMINATED!',
          color: '#e599ff',
          age: 0,
          life: 1.1,
        });
      } else if (ef.kind === 'yamato_hit') {
        this.spawnExplosion(ef.x, ef.y, 1.65, true);
        this.shakeMag = Math.max(this.shakeMag, 6.0);
        this.pushDecal({
          x: ef.x,
          y: ef.y,
          radius: 1.45,
          variant: 0,
          angle: Math.random() * Math.PI * 2,
          age: 0,
          life: 48,
        });
        this.pushText({
          x: ef.x,
          y: ef.y - 1.0,
          vy: -1.2,
          text: 'YAMATO 240!',
          color: '#ffbe55',
          age: 0,
          life: 1.1,
        });
      } else if (ef.kind === 'leap_strike') {
        this.shakeMag = Math.max(this.shakeMag, 4.5);
        this.pushLight({
          x: ef.x,
          y: ef.y,
          radius: 3.4,
          color: '217, 107, 255',
          peakAlpha: 0.78,
          age: 0,
          life: 0.45,
        });
        this.pushFlipbook({
          kind: 'psionic_burst',
          x: ef.x,
          y: ef.y,
          size: 3.2,
          angle: Math.random() * Math.PI * 2,
          spin: 2.2,
          age: 0,
          life: 0.44,
        });
        this.pushText({
          x: ef.x,
          y: ef.y - 1.1,
          vy: -1.5,
          text: 'LEAP STRIKE!',
          color: '#e599ff',
          age: 0,
          life: 0.9,
        });
      } else if (ef.kind === 'psi_shift') {
        this.pushLight({
          x: ef.x,
          y: ef.y,
          radius: 2.8,
          color: '255, 112, 224',
          peakAlpha: 0.68,
          age: 0,
          life: 0.36,
        });
        this.pushFlipbook({
          kind: 'psionic_burst',
          x: ef.x,
          y: ef.y,
          size: 2.5,
          angle: Math.random() * Math.PI * 2,
          spin: 3.0,
          age: 0,
          life: 0.35,
        });
      } else if (ef.kind === 'mend_wave') {
        this.pushLight({
          x: ef.x,
          y: ef.y,
          radius: 4.5,
          color: '82, 255, 154',
          peakAlpha: 0.65,
          age: 0,
          life: 0.55,
        });
        this.pushText({
          x: ef.x,
          y: ef.y - 1.2,
          vy: -1.3,
          text: '+MEND!',
          color: '#66ffaa',
          age: 0,
          life: 1.0,
        });
      } else if (ef.kind === 'boss_slam') {
        this.shakeMag = Math.max(this.shakeMag, 6.5);
        this.pushLight({
          x: ef.x,
          y: ef.y,
          radius: Math.max(4.0, ef.radius * 1.15),
          color: '255, 86, 42',
          peakAlpha: 0.85,
          age: 0,
          life: 0.52,
        });
        this.pushFlipbook({
          kind: 'explosion',
          x: ef.x,
          y: ef.y,
          size: Math.min(6.2, Math.max(2.6, ef.radius * 0.95)),
          angle: Math.random() * Math.PI * 2,
          spin: 0.8,
          age: 0,
          life: 0.58,
        });
      } else if (ef.kind === 'baneling_pop') {
        this.pushLight({
          x: ef.x,
          y: ef.y,
          radius: 3.0,
          color: '141, 255, 77',
          peakAlpha: 0.72,
          age: 0,
          life: 0.42,
        });
        this.pushFlipbook({
          kind: 'psionic_burst',
          x: ef.x,
          y: ef.y,
          size: 2.7,
          angle: Math.random() * Math.PI * 2,
          spin: 2.0,
          age: 0,
          life: 0.4,
        });
      } else if (ef.kind === 'relic_pickup') {
        this.pushLight({
          x: ef.x,
          y: ef.y,
          radius: 3.5,
          color: '102, 244, 255',
          peakAlpha: 0.78,
          age: 0,
          life: 0.65,
        });
        this.pushText({
          x: ef.x,
          y: ef.y - 1.2,
          vy: -1.4,
          text: '★ RELIC!',
          color: '#7ef8ff',
          age: 0,
          life: 1.3,
        });
      } else if (ef.kind === 'ursadon_leap') {
        this.pushLight({
          x: ef.x,
          y: ef.y,
          radius: 3.4,
          color: '198, 255, 107',
          peakAlpha: 0.7,
          age: 0,
          life: 0.45,
        });
        this.pushFlipbook({
          kind: 'psionic_burst',
          x: ef.x,
          y: ef.y,
          size: 3.1,
          angle: Math.random() * Math.PI * 2,
          spin: 2.0,
          age: 0,
          life: 0.45,
        });
        this.pushText({
          x: ef.x,
          y: ef.y - 1.1,
          vy: -1.4,
          text: 'LEAP STUN!',
          color: '#c6ff6b',
          age: 0,
          life: 1.0,
        });
      } else if (ef.kind === 'cocoon_hatch') {
        this.pushLight({
          x: ef.x,
          y: ef.y,
          radius: 3.8,
          color: '120, 255, 110',
          peakAlpha: 0.75,
          age: 0,
          life: 0.65,
        });
        this.pushFlipbook({
          kind: 'psionic_burst',
          x: ef.x,
          y: ef.y,
          size: 3.4,
          angle: Math.random() * Math.PI * 2,
          spin: 1.4,
          age: 0,
          life: 0.6,
        });
        this.pushText({
          x: ef.x,
          y: ef.y - 1.2,
          vy: -1.2,
          text: 'EVOLVED!',
          color: '#8cff66',
          age: 0,
          life: 1.25,
        });
      } else if (ef.kind === 'bio_consume') {
        this.pushFlipbook({
          kind: 'psionic_burst',
          x: ef.x,
          y: ef.y,
          size: 2.2,
          angle: Math.random() * Math.PI * 2,
          spin: 1.6,
          age: 0,
          life: 0.42,
        });
        this.pushLight({
          x: ef.x,
          y: ef.y,
          radius: 2.6,
          color: '120, 255, 110',
          peakAlpha: 0.55,
          age: 0,
          life: 0.38,
        });
        this.pushText({
          x: ef.x,
          y: ef.y - 0.9,
          vy: -1.3,
          text: '+BIOMASS!',
          color: '#88ff66',
          age: 0,
          life: 1.0,
        });
      } else if (ef.kind === 'swarm_spawn') {
        this.pushLight({
          x: ef.x,
          y: ef.y,
          radius: 3.0,
          color: '130, 255, 120',
          peakAlpha: 0.52,
          age: 0,
          life: 0.45,
        });
        this.pushFlipbook({
          kind: 'psionic_burst',
          x: ef.x,
          y: ef.y,
          size: 2.6,
          angle: Math.random() * Math.PI * 2,
          spin: -1.4,
          age: 0,
          life: 0.48,
        });
      } else if (ef.kind === 'warp_overload') {
        this.spawnNukeSpectacle(ef.x, ef.y, ef.radius);
        this.pushLight({
          x: ef.x,
          y: ef.y,
          radius: ef.radius * 1.5,
          color: '90, 235, 255',
          peakAlpha: 0.85,
          age: 0,
          life: 1.1,
        });
      }
    }

    // 3. Observe unit deaths -> painted volumetric explosions + twisted wreckage decals!
    for (const d of mission.deaths) {
      if (this.seenDeaths.has(d.id)) continue;
      this.seenDeaths.add(d.id);
      const isBig = d.duration > 0.75;
      this.spawnExplosion(d.x, d.y, isBig ? 1.65 : 0.85, isBig);
      if (isBig) {
        this.shakeMag = Math.max(this.shakeMag, 6.2);
        this.pushDecal({
          x: d.x,
          y: d.y,
          radius: 1.75,
          variant: 3, // Painted charred twisted metallic wreckage pile!
          angle: Math.random() * Math.PI * 2,
          age: 0,
          life: 32,
        });
      } else {
        this.pushDecal({
          x: d.x,
          y: d.y,
          radius: 0.72,
          variant: 2,
          angle: Math.random() * Math.PI * 2,
          age: 0,
          life: 18,
        });
      }
    }

    // 4. Hit flashes, floating damage numbers & painted rising damage smoke from wounded buildings!
    this.smokeAccum += dt;
    const emitSmoke = this.smokeAccum >= 0.24;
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
          this.pushSmoke({
            x: u.x + (Math.random() - 0.5) * 0.7,
            y: u.y - 0.45,
            vx: 0.25 + (Math.random() - 0.5) * 0.2,
            vy: -0.95 - Math.random() * 0.35,
            size: 0.65,
            endSize: 1.85,
            angle: Math.random() * Math.PI * 2,
            spin: (Math.random() - 0.5) * 0.9,
            variant: Math.floor(Math.random() * 4),
            age: 0,
            life: 1.35,
            alpha: damaged ? 0.68 : 0.44,
          });
          if (damaged && Math.random() < 0.32) {
            this.pushFlipbook({
              kind: 'explosion',
              x: u.x + (Math.random() - 0.5) * 0.7,
              y: u.y - 0.25,
              size: 1.15,
              angle: Math.random() * Math.PI * 2,
              spin: 0,
              age: 0,
              life: 0.42,
            });
          }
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

    // Advance all active visual instances
    for (let i = this.flipbooks.length - 1; i >= 0; i--) {
      const fb = this.flipbooks[i];
      if (!fb) continue;
      fb.age += dt;
      if (fb.age >= fb.life) this.flipbooks.splice(i, 1);
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      if (!b) continue;
      b.age += dt;
      if (b.age >= b.life) this.bolts.splice(i, 1);
    }
    for (let i = this.smoke.length - 1; i >= 0; i--) {
      const sm = this.smoke[i];
      if (!sm) continue;
      sm.age += dt;
      if (sm.age >= sm.life) {
        this.smoke.splice(i, 1);
        continue;
      }
      const damp = Math.exp(-1.1 * dt);
      sm.vx *= damp;
      sm.vy *= damp;
      sm.x += sm.vx * dt;
      sm.y += sm.vy * dt;
      sm.angle += sm.spin * dt;
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      if (!sp) continue;
      sp.age += dt;
      if (sp.age >= sp.life) {
        this.sparks.splice(i, 1);
        continue;
      }
      const damp = Math.exp(-sp.drag * dt);
      sp.vx *= damp;
      sp.vy *= damp;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.angle += sp.spin * dt;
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

  /** Draw painted battle scars, blast craters, charred wreckage & dynamic ground flash lights (UNDER units). */
  public drawDecalsAndLights(
    ctx: CanvasRenderingContext2D,
    vp: Viewport,
    art: PaintedArtBank,
  ): void {
    const craterSheet = art.vfx.craters;

    for (const d of this.decals) {
      const p = vp.worldToScreen(d.x, d.y);
      const r = d.radius * vp.tileSize;
      if (p.x < -r || p.x > vp.screenWidth + r || p.y < -r || p.y > vp.screenHeight + r) continue;
      const fade = Math.min(1, (d.life - d.age) / 4);

      ctx.save();
      ctx.globalAlpha = fade * (d.variant === 2 ? 0.72 : 0.92);
      ctx.translate(p.x, p.y);
      ctx.rotate(d.angle);

      if (craterSheet) {
        const col = d.variant % 2;
        const row = Math.floor(d.variant / 2);
        const sz = r * 2.1;
        drawSheetCell(ctx, craterSheet, 2, 2, col, row, -sz * 0.5, -sz * 0.5, sz, sz);
      } else {
        const grad = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
        grad.addColorStop(0, 'rgba(14, 10, 9, 0.78)');
        grad.addColorStop(1, 'rgba(14, 10, 9, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Dynamic additive ground flash lighting illuminating the steel deck!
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

  /** Draw painted smoke plumes, traveling projectiles, volumetric fire/explosions/nukes & callouts (ABOVE units). */
  public drawForeground(
    ctx: CanvasRenderingContext2D,
    vp: Viewport,
    mission: MissionState,
    art: PaintedArtBank,
  ): void {
    const { explosion, nuke, flamethrower, muzzleHit, smoke: smokeSheet } = art.vfx;

    // 1. Billowing painted dark soot smoke clouds (retro pixelated pass under fire!)
    if (this.smoke.length > 0) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      for (const sm of this.smoke) {
        const p = vp.worldToScreen(sm.x, sm.y);
        const f = sm.age / sm.life;
        const sz = (sm.size + (sm.endSize - sm.size) * f) * vp.tileSize;
        if (p.x < -sz || p.x > vp.screenWidth + sz || p.y < -sz || p.y > vp.screenHeight + sz) {
          continue;
        }
        const env = f < 0.2 ? f / 0.2 : 1 - (f - 0.2) / 0.8;
        ctx.globalAlpha = sm.alpha * Math.max(0, env);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(sm.angle);
        if (smokeSheet) {
          drawSheetCell(
            ctx,
            smokeSheet,
            2,
            2,
            sm.variant % 2,
            Math.floor(sm.variant / 2),
            -sz * 0.5,
            -sz * 0.5,
            sz,
            sz,
          );
        } else {
          const g = ctx.createRadialGradient(0, 0, sz * 0.08, 0, 0, sz * 0.5);
          g.addColorStop(0, 'rgba(34, 28, 26, 0.8)');
          g.addColorStop(1, 'rgba(24, 20, 18, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, sz * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    // 2. Kinetic high-speed traveling weapon bolts & beams
    if (this.bolts.length > 0) {
      ctx.save();
      ctx.lineCap = 'round';
      for (const b of this.bolts) {
        const f = Math.min(1, b.age / Math.max(0.01, b.life));
        const p1 = vp.worldToScreen(b.x1, b.y1);
        const p2 = vp.worldToScreen(b.x2, b.y2);

        if (b.kind === 'weld') {
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = '#ffcf54';
          ctx.globalAlpha = (1 - f) * 0.65;
          ctx.lineWidth = 1.6;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
          ctx.setLineDash([]);
          continue;
        }
        if (b.kind === 'heal' || b.kind === 'siphon') {
          ctx.globalCompositeOperation = 'lighter';
          const col = b.kind === 'heal' ? '#56ff9a' : '#d870ff';
          ctx.strokeStyle = col;
          ctx.globalAlpha = (1 - f) * 0.55;
          ctx.lineWidth = b.kind === 'siphon' ? 6 : 4;
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.globalAlpha = (1 - f) * 0.85;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
          continue;
        }

        // Fast-traveling bullet / plasma bolt / artillery shell streak!
        const tailF = Math.max(0, f - (b.kind === 'shell' ? 0.45 : 0.35));
        const hx = p1.x + (p2.x - p1.x) * f;
        const hy = p1.y + (p2.y - p1.y) * f;
        const tx = p1.x + (p2.x - p1.x) * tailF;
        const ty = p1.y + (p2.y - p1.y) * tailF;

        ctx.globalCompositeOperation = 'lighter';
        const grad = ctx.createLinearGradient(tx, ty, hx, hy);
        const outer =
          b.kind === 'plasma'
            ? 'rgba(90, 235, 255, 0.9)'
            : b.kind === 'shell'
              ? 'rgba(255, 130, 35, 0.95)'
              : 'rgba(255, 210, 90, 0.85)';
        grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        grad.addColorStop(0.75, outer);
        grad.addColorStop(1, '#ffffff');
        ctx.strokeStyle = grad;
        ctx.globalAlpha = 1 - f * 0.35;
        ctx.lineWidth = b.kind === 'shell' ? 4.2 : b.width >= 2 ? 3.2 : 2.1;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(hx, hy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Pending Tactical Nuke orbital targeting reticle & Ghost EMP pulse ring
    for (const s of mission.pendingStrikes) {
      const p = vp.worldToScreen(s.x, s.y);
      const frac = Math.min(1, s.elapsed / Math.max(0.05, s.delay));
      const fullR = s.radius * vp.tileSize;
      ctx.save();
      if (s.kind === 'nuke') {
        ctx.fillStyle = `rgba(255, 42, 32, ${0.1 + 0.07 * Math.sin(mission.time * 12)})`;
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
        ctx.lineWidth = 2;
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
        ctx.fillStyle = 'rgba(200, 107, 255, 0.2)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, fullR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#d480ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(3, fullR * (1 - frac)), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Painted Raster Flipbooks (Volumetric Explosions, Nuke Mushroom Cloud, Hellion Fire, Muzzles & Psionics!)
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    for (const fb of this.flipbooks) {
      if (fb.age < 0) continue;
      const p = vp.worldToScreen(fb.x, fb.y);
      const frac = Math.min(0.999, fb.age / Math.max(0.01, fb.life));
      const sz = fb.size * vp.tileSize;
      if (p.x < -sz || p.x > vp.screenWidth + sz || p.y < -sz || p.y > vp.screenHeight + sz) {
        continue;
      }

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(fb.angle + fb.spin * fb.age);

      if (fb.kind === 'explosion' && explosion) {
        const idx = Math.floor(frac * 8);
        const col = idx % 4;
        const row = Math.floor(idx / 4);
        // Normal pass preserves curling soot/fire body; early additive pass adds blazing thermal punch!
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 0.96;
        drawSheetCell(ctx, explosion, 4, 2, col, row, -sz * 0.5, -sz * 0.5, sz, sz);
        if (idx <= 3) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = (1 - idx * 0.22) * 0.55;
          drawSheetCell(ctx, explosion, 4, 2, col, row, -sz * 0.5, -sz * 0.5, sz, sz);
        }
      } else if (fb.kind === 'nuke' && nuke) {
        const idx = Math.floor(frac * 8);
        const col = idx % 4;
        const row = Math.floor(idx / 4);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        drawSheetCell(ctx, nuke, 4, 2, col, row, -sz * 0.5, -sz * 0.55, sz, sz);
        if (idx <= 3) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = (1 - idx * 0.2) * 0.65;
          drawSheetCell(ctx, nuke, 4, 2, col, row, -sz * 0.5, -sz * 0.55, sz, sz);
        }
      } else if (fb.kind === 'flamethrower' && flamethrower) {
        const idx = Math.floor(frac * 4);
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const env = frac < 0.15 ? frac / 0.15 : 1 - (frac - 0.15) / 0.85;
        const drawW = sz * (0.72 + frac * 0.36);
        const drawH = drawW * 0.44;
        const clampedEnv = Math.max(0, Math.min(1, env));
        // Anchor left ignition tip right at the Hellion's flamethrower nozzle:
        // body pass keeps deep crimson/orange curls vivid; additive pass adds incandescent core.
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = clampedEnv * 0.88;
        drawSheetCell(ctx, flamethrower, 2, 2, col, row, -drawW * 0.04, -drawH * 0.5, drawW, drawH);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = clampedEnv * 0.55;
        drawSheetCell(ctx, flamethrower, 2, 2, col, row, -drawW * 0.04, -drawH * 0.5, drawW, drawH);
      } else if (muzzleHit) {
        ctx.globalCompositeOperation = 'lighter';
        const inv = 1 - frac;
        if (fb.kind === 'muzzle_ballistic' || fb.kind === 'muzzle_plasma') {
          const col = fb.kind === 'muzzle_ballistic' ? 0 : 1;
          const sc = sz * (0.7 + frac * 0.5);
          ctx.globalAlpha = Math.min(1, inv * 1.35);
          drawSheetCell(ctx, muzzleHit, 2, 2, col, 0, -sc * 0.12, -sc * 0.5, sc, sc);
        } else if (fb.kind === 'impact_sparks') {
          const sc = sz * (0.55 + frac * 0.65);
          ctx.globalAlpha = inv;
          drawSheetCell(ctx, muzzleHit, 2, 2, 0, 1, -sc * 0.5, -sc * 0.5, sc, sc);
        } else if (fb.kind === 'psionic_burst') {
          const sc = sz * (0.45 + frac * 0.72);
          ctx.globalAlpha = Math.min(1, inv * 1.25);
          drawSheetCell(ctx, muzzleHit, 2, 2, 1, 1, -sc * 0.5, -sc * 0.5, sc, sc);
        }
      }
      ctx.restore();
    }
    ctx.restore();

    // 5. Crisp ballistic flying shrapnel & sparks
    if (this.sparks.length > 0) {
      ctx.save();
      for (const sp of this.sparks) {
        const p = vp.worldToScreen(sp.x, sp.y);
        const f = sp.age / sp.life;
        const rad = sp.size * vp.tileSize * (1 - f * 0.5);
        if (rad <= 0.4) continue;
        ctx.globalAlpha = 1 - f;
        ctx.globalCompositeOperation = sp.shrapnel ? 'source-over' : 'lighter';
        ctx.fillStyle = sp.color;
        if (sp.shrapnel) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(sp.angle);
          ctx.fillRect(-rad * 1.1, -rad * 0.45, rad * 2.2, rad * 0.9);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 6. Ambient drifting volcanic embers (crisp 1-2px retro sparks)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const em of this.embers) {
      const ex = Math.round(em.x * vp.screenWidth);
      const ey = Math.round(em.y * vp.screenHeight);
      const flicker = 0.45 + 0.45 * Math.sin(mission.time * 5 + em.phase);
      ctx.globalAlpha = flicker * 0.65;
      ctx.fillStyle = em.size > 2.0 ? '#ffb84d' : '#ff6b26';
      const sz = em.size > 2.0 ? 2 : 1;
      ctx.fillRect(ex, ey, sz, sz);
    }
    ctx.restore();

    // 7. Brief blinding thermal flash on Tactical Nuke detonation
    if (this.whiteFlash > 0.01) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 248, 225, ${Math.min(0.68, this.whiteFlash)})`;
      ctx.fillRect(0, 0, vp.screenWidth, vp.screenHeight);
      ctx.restore();
    }
  }

  /** Crisp native-resolution floating combat callouts (drawn above the upscaled retro world buffer). */
  public drawFloatingTexts(ctx: CanvasRenderingContext2D, vp: Viewport): void {
    if (this.texts.length === 0) return;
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
}
