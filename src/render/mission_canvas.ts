/**
 * Native-HD (Retina / DPR-aware) renderer for the SC2 "Breakout" prototype.
 *
 * Pipeline order:
 * 1. Live scrolling molten lava + cached 32 px/tile 3D-extruded steel prison architecture
 * 2. Persistent battle decals (Tank shell craters, Hellion scorch streaks, Nuke craters)
 * 3. Tactical ground overlays (Raynor lane path, Outpost/Cell markers, Siege Tank deadzone ring,
 *    non-stacking single-layer detector union wash + crisp dashed perimeters + radar sweeps)
 * 4. Y-sorted HD animated units & structures (all 18 distinct Breakout silhouettes + shadows)
 * 5. Foreground VFX (additive tracers, volumetric flames, explosions, Nuke spectacle, embers)
 * 6. Atmospheric volcanic edge vignette + tactical floating labels + 3:2 landscape minimap
 */
import { getActiveSpellSpec, getDominatedUnit, getHero } from '../game/mission_sim';
import type { MissionState, SpellSlot, Vec2 } from '../game/mission_types';
import type { PaintedArtBank } from './art_bank';
import { drawNewFolsomTerrain } from './new_folsom_terrain';
import { drawHdUnit } from './unit_renderer';
import type { VfxEngine } from './vfx';
import { viewportAt, type Viewport } from './viewport';

export interface MissionUiState {
  /** Armed aimed spell slot (`0` Mind Blast or `3` Tactical Nuke), or `null`. */
  readonly armed: SpellSlot | null;
  readonly pointerWorld: Vec2 | null;
  readonly cameraFree: boolean;
}

export interface MinimapRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

interface MinimapCache {
  readonly key: string;
  readonly canvas: HTMLCanvasElement;
}

let minimapTerrainCache: MinimapCache | null = null;
let detectorMask: HTMLCanvasElement | null = null;

function getDetectorMask(w: number, h: number): HTMLCanvasElement {
  const cw = Math.max(1, Math.ceil(w));
  const ch = Math.max(1, Math.ceil(h));
  if (!detectorMask) detectorMask = document.createElement('canvas');
  if (detectorMask.width !== cw || detectorMask.height !== ch) {
    detectorMask.width = cw;
    detectorMask.height = ch;
  }
  return detectorMask;
}

function ensureMinimapTerrain(mission: MissionState): HTMLCanvasElement {
  const { width, height, tiles } = mission.map;
  const key = `mm:${mission.id}:${width}x${height}`;
  if (minimapTerrainCache?.key === key) return minimapTerrainCache.canvas;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const mctx = canvas.getContext('2d');
  if (mctx) {
    const img = mctx.createImageData(width, height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const t = tiles[y * width + x];
        const o = (y * width + x) * 4;
        if (t === 'water') {
          if (mission.theme === 'protoss_ship') {
            img.data[o] = 32;
            img.data[o + 1] = 20;
            img.data[o + 2] = 14;
          } else if (mission.theme === 'orbital') {
            img.data[o] = 10;
            img.data[o + 1] = 16;
            img.data[o + 2] = 28;
          } else {
            img.data[o] = 74;
            img.data[o + 1] = 24;
            img.data[o + 2] = 14;
          }
        } else if (t === 'rock') {
          img.data[o] = 30;
          img.data[o + 1] = 35;
          img.data[o + 2] = 42;
        } else {
          img.data[o] = 92;
          img.data[o + 1] = 104;
          img.data[o + 2] = 116;
        }
        img.data[o + 3] = 240;
      }
    }
    mctx.putImageData(img, 0, 0);
  }
  minimapTerrainCache = { key, canvas };
  return canvas;
}

function drawGroundOverlays(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  mission: MissionState,
): void {
  const t = mission.time;

  // 1. Subtle holographic Raynor advance-lane polyline (Breakout)
  if (mission.laneWaypoints.length > 1) {
    ctx.save();
    ctx.strokeStyle = 'rgba(100, 195, 255, 0.16)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 10]);
    ctx.lineDashOffset = -t * 14;
    ctx.beginPath();
    for (let i = 0; i < mission.laneWaypoints.length; i++) {
      const wp = mission.laneWaypoints[i];
      if (!wp) continue;
      const p = vp.worldToScreen(wp.x, wp.y);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 1b. Security Laser Gates (Ghost of a Chance)
  for (const gate of mission.gates) {
    if (gate.open || gate.sectionIndex !== mission.sectionIndex || gate.tiles.length === 0)
      continue;
    const first = gate.tiles[0];
    const last = gate.tiles[gate.tiles.length - 1];
    if (!first || !last) continue;
    const p1 = vp.worldToScreen(first.x + 0.5, first.y + 0.5);
    const p2 = vp.worldToScreen(last.x + 0.5, last.y + 0.5);
    const flicker = 0.65 + 0.25 * Math.sin(t * 14);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(255, 58, 42, ${flicker * 0.45})`;
    ctx.lineWidth = Math.max(8, vp.tileSize * 0.36);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    ctx.strokeStyle = `rgba(255, 195, 150, ${flicker})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    // Gate end emitters
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#384350';
    ctx.fillRect(p1.x - 6, p1.y - 6, 12, 12);
    ctx.fillRect(p2.x - 6, p2.y - 6, 12, 12);
    ctx.fillStyle = '#ff5242';
    ctx.fillRect(p1.x - 3, p1.y - 3, 6, 6);
    ctx.fillRect(p2.x - 3, p2.y - 3, 6, 6);
    ctx.restore();
  }

  // 1c. Capturable Nuke Silos (Ghost of a Chance)
  for (const silo of mission.silos) {
    if (silo.sectionIndex !== mission.sectionIndex) continue;
    const p = vp.worldToScreen(silo.x, silo.y);
    const r = 2.3 * vp.tileSize;
    ctx.save();
    ctx.strokeStyle = silo.captured ? 'rgba(86, 255, 154, 0.72)' : 'rgba(255, 206, 68, 0.8)';
    ctx.lineWidth = 2.2;
    if (!silo.captured) ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 1d. Squad Order Beacon & Dominated Unit Psionic Tether (Ghost of a Chance)
  if (mission.squadOrder) {
    const sp = vp.worldToScreen(mission.squadOrder.x, mission.squadOrder.y);
    const pulse = 8 + Math.sin(t * 7) * 2.5;
    ctx.save();
    ctx.strokeStyle = mission.squadOrder.targetId !== null ? '#ff9d42' : '#56d8ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sp.x - 6, sp.y);
    ctx.lineTo(sp.x + 6, sp.y);
    ctx.moveTo(sp.x, sp.y - 6);
    ctx.lineTo(sp.x, sp.y + 6);
    ctx.stroke();
    ctx.restore();
  }

  const heroForTether = getHero(mission);
  const dominated = getDominatedUnit(mission);
  if (heroForTether && dominated && dominated.sectionIndex === mission.sectionIndex) {
    const hp = vp.worldToScreen(heroForTether.x, heroForTether.y);
    const dp = vp.worldToScreen(dominated.x, dominated.y);
    ctx.save();
    ctx.strokeStyle = 'rgba(215, 118, 255, 0.42)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([6, 6]);
    ctx.lineDashOffset = -t * 28;
    ctx.beginPath();
    ctx.moveTo(hp.x, hp.y);
    ctx.lineTo(dp.x, dp.y);
    ctx.stroke();
    ctx.restore();
  }

  // 1e. Enemy Within: Steam Vent Stealth Cover, Evolution Vent Shaft, Patrol Sight & Meltdown Safe Zone!
  if (mission.enemyWithin) {
    const ew = mission.enemyWithin;

    // Chamber 1 Steam Vents (Larva stealth cover from patrolling Zealots!)
    if (ew.evolutionTier === 0) {
      for (const v of ew.steamVents) {
        const vpPos = vp.worldToScreen(v.x, v.y);
        const vr = v.radius * vp.tileSize;
        const pulse = 0.16 + 0.06 * Math.sin(t * 3.5 + v.x);
        ctx.save();
        ctx.fillStyle = `rgba(175, 245, 255, ${pulse})`;
        ctx.beginPath();
        ctx.arc(vpPos.x, vpPos.y, vr, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(130, 245, 220, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(vpPos.x, vpPos.y, vr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Chamber 1 Ventilation Shaft (Safe Place to cocoon into Broodmother at >=100 Biomass!)
      const vz = ew.ventZone;
      const vzPos = vp.worldToScreen(vz.x, vz.y);
      const vzR = vz.radius * vp.tileSize;
      const readyToEvolve = ew.biomass >= 100;
      ctx.save();
      ctx.fillStyle = readyToEvolve
        ? `rgba(100, 255, 110, ${0.18 + 0.1 * Math.sin(t * 7)})`
        : 'rgba(90, 210, 120, 0.08)';
      ctx.beginPath();
      ctx.arc(vzPos.x, vzPos.y, vzR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = readyToEvolve ? '#8cff66' : 'rgba(120, 230, 130, 0.45)';
      ctx.lineWidth = readyToEvolve ? 2.8 : 1.6;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(vzPos.x, vzPos.y, vzR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Subtle amber sight rings around patrolling Chamber 1 guards while Larva is outside a host!
      if (ew.hostedUrsadonId === null) {
        for (const u of mission.units) {
          if (u.side !== 'enemy' || u.hp <= 0 || u.passivePrey || !u.patrol?.length) continue;
          const up = vp.worldToScreen(u.x, u.y);
          const ur = 5.2 * vp.tileSize;
          ctx.save();
          ctx.fillStyle = 'rgba(255, 195, 70, 0.05)';
          ctx.beginPath();
          ctx.arc(up.x, up.y, ur, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 200, 80, 0.45)';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.arc(up.x, up.y, ur, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    const sz = ew.stasisSafeZone;
    const sp = vp.worldToScreen(sz.x, sz.y);
    const sr = sz.radius * vp.tileSize;
    if (ew.stage === 'escape_meltdown') {
      // Flashing red blast zone over Engine Core
      const tl = vp.worldToScreen(ew.warpBlastRect.x0, ew.warpBlastRect.y0);
      const br = vp.worldToScreen(ew.warpBlastRect.x1, ew.warpBlastRect.y1);
      const pulse = 0.14 + 0.1 * Math.sin(t * 10);
      ctx.save();
      ctx.fillStyle = `rgba(255, 62, 42, ${pulse})`;
      ctx.fillRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
      ctx.strokeStyle = 'rgba(255, 95, 70, 0.8)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([10, 6]);
      ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
      ctx.restore();
    }
    ctx.save();
    ctx.strokeStyle =
      ew.stage === 'escape_meltdown'
        ? `rgba(92, 248, 255, ${0.7 + 0.3 * Math.sin(t * 10)})`
        : 'rgba(86, 224, 255, 0.38)';
    ctx.lineWidth = ew.stage === 'escape_meltdown' ? 3 : 1.8;
    ctx.setLineDash([8, 5]);
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 2. Outpost Capture Zones (Dominion Base 1 & 2)
  for (const op of mission.outposts) {
    const p = vp.worldToScreen(op.x, op.y);
    const r = op.radius * vp.tileSize * 0.52;
    ctx.save();
    ctx.strokeStyle = op.captured ? 'rgba(86, 200, 255, 0.65)' : 'rgba(255, 100, 82, 0.55)';
    ctx.lineWidth = 2;
    if (!op.captured) ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Cell Block A & B Containment Rings
  for (const cell of mission.cells) {
    const p = vp.worldToScreen(cell.x, cell.y);
    const r = 2.6 * vp.tileSize;
    ctx.save();
    ctx.strokeStyle = cell.freed ? 'rgba(86, 255, 154, 0.7)' : 'rgba(255, 210, 77, 0.65)';
    ctx.lineWidth = 2;
    if (!cell.freed) ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 4. Subtle Siege Tank deadzone ring when Hero is close to a deployed (sieged) Tank
  const hero = getHero(mission);
  if (hero) {
    for (const u of mission.units) {
      if (
        u.side !== 'enemy' ||
        u.hp <= 0 ||
        u.minRange <= 0 ||
        !u.sieged ||
        u.sectionIndex !== mission.sectionIndex
      ) {
        continue;
      }
      if (Math.hypot(u.x - hero.x, u.y - hero.y) > 13) continue;
      const p = vp.worldToScreen(u.x, u.y);
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 210, 80, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, u.minRange * vp.tileSize, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 5. Non-stacking Detector Union Mask (skip on Niadra Zerg mission since Niadra isn't cloaked!)
  const activeDetectors: { x: number; y: number; r: number; phase: number }[] = [];
  if (mission.heroKit !== 'niadra') {
    for (const u of mission.units) {
      if (
        u.side !== 'enemy' ||
        u.hp <= 0 ||
        u.detectRadius <= 0 ||
        u.sectionIndex !== mission.sectionIndex
      ) {
        continue;
      }
      const p = vp.worldToScreen(u.x, u.y);
      const r = u.detectRadius * vp.tileSize;
      if (p.x < -r || p.x > vp.screenWidth + r || p.y < -r || p.y > vp.screenHeight + r) continue;
      if (u.stunTimer > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(130, 235, 255, 0.6)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 7]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else {
        activeDetectors.push({ x: p.x, y: p.y, r, phase: t * 1.4 + u.id * 1.1 });
      }
    }
  }

  if (activeDetectors.length > 0) {
    // Union fill into offscreen mask at 0.5x res for blazing fast non-stacking alpha!
    const mw = Math.max(1, Math.ceil(vp.screenWidth * 0.5));
    const mh = Math.max(1, Math.ceil(vp.screenHeight * 0.5));
    const mask = getDetectorMask(mw, mh);
    const mctx = mask.getContext('2d');
    if (mctx) {
      mctx.clearRect(0, 0, mw, mh);
      mctx.fillStyle = '#ff463c';
      for (const d of activeDetectors) {
        mctx.beginPath();
        mctx.arc(d.x * 0.5, d.y * 0.5, d.r * 0.5, 0, Math.PI * 2);
        mctx.fill();
      }
      ctx.save();
      ctx.globalAlpha = 0.075;
      ctx.drawImage(mask, 0, 0, vp.screenWidth, vp.screenHeight);
      ctx.restore();
    }

    // Crisp dashed perimeters + soft sweeping radar wedges
    ctx.save();
    for (const d of activeDetectors) {
      ctx.strokeStyle = 'rgba(255, 100, 90, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Translucent radar sweep wedge
      ctx.fillStyle = 'rgba(255, 105, 92, 0.08)';
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.arc(d.x, d.y, d.r, d.phase - 0.35, d.phase);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 120, 105, 0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x + Math.cos(d.phase) * d.r, d.y + Math.sin(d.phase) * d.r);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawTelegraphedHazards(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  mission: MissionState,
): void {
  const ts = vp.tileSize;
  const t = mission.time;
  for (const h of mission.hazards) {
    const frac = Math.max(0, Math.min(1, h.elapsed / Math.max(0.05, h.delay)));
    const pulse = 0.72 + 0.28 * Math.sin(t * 18);
    const p = vp.worldToScreen(h.x, h.y);
    ctx.save();

    if (h.shape === 'circle') {
      const r = h.radius * ts;
      ctx.fillStyle = `rgba(255, 38, 28, ${0.14 + frac * 0.16})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();

      // Expanding inner wind-up progress circle!
      ctx.fillStyle = `rgba(255, 84, 48, ${0.22 + frac * 0.26})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(3, r * frac), 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(255, 78, 56, ${0.75 + 0.25 * pulse})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (h.shape === 'line' && h.x2 !== undefined && h.y2 !== undefined) {
      const p2 = vp.worldToScreen(h.x2, h.y2);
      const dx = p2.x - p.x;
      const dy = p2.y - p.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      const ang = Math.atan2(dy, dx);
      const hw = (h.halfWidth ?? 1.8) * ts;

      ctx.translate(p.x, p.y);
      ctx.rotate(ang);
      ctx.fillStyle = `rgba(255, 38, 28, ${0.15 + frac * 0.16})`;
      ctx.fillRect(0, -hw, len, hw * 2);

      // Sweeping charge/beam wind-up bar along length!
      ctx.fillStyle = `rgba(255, 92, 52, ${0.25 + frac * 0.28})`;
      ctx.fillRect(0, -hw, len * frac, hw * 2);

      ctx.strokeStyle = `rgba(255, 72, 52, ${0.8 + 0.2 * pulse})`;
      ctx.lineWidth = 2.6;
      ctx.strokeRect(0, -hw, len, hw * 2);

      // Centerline directional chevron arrows
      ctx.strokeStyle = 'rgba(255, 215, 110, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(len - 6, 0);
      ctx.stroke();
    } else if (
      (h.shape === 'cone' || h.shape === 'sector') &&
      h.angle !== undefined &&
      h.halfArc !== undefined
    ) {
      const r = h.radius * ts;
      const a0 = h.angle - h.halfArc;
      const a1 = h.angle + h.halfArc;

      ctx.fillStyle = `rgba(255, 36, 26, ${0.16 + frac * 0.16})`;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.arc(p.x, p.y, r, a0, a1);
      ctx.closePath();
      ctx.fill();

      // Expanding radial sweep fill showing exact detonation timing!
      ctx.fillStyle = `rgba(255, 86, 44, ${0.24 + frac * 0.28})`;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.arc(p.x, p.y, Math.max(4, r * frac), a0, a1);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = `rgba(255, 78, 52, ${0.82 + 0.18 * pulse})`;
      ctx.lineWidth = h.shape === 'sector' ? 3.2 : 2.4;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.arc(p.x, p.y, r, a0, a1);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawTelegraphLabels(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  mission: MissionState,
): void {
  for (const h of mission.hazards) {
    if (!h.label) continue;
    const lx =
      h.shape === 'line' && h.x2 !== undefined
        ? (h.x + h.x2) * 0.5
        : h.shape === 'cone' || h.shape === 'sector'
          ? h.x + Math.cos(h.angle ?? 0) * (h.radius * 0.55)
          : h.x;
    const ly =
      h.shape === 'line' && h.y2 !== undefined
        ? (h.y + h.y2) * 0.5
        : h.shape === 'cone' || h.shape === 'sector'
          ? h.y + Math.sin(h.angle ?? 0) * (h.radius * 0.55)
          : h.y;
    const lp = vp.worldToScreen(lx, ly);
    ctx.save();
    ctx.font = '900 10.5px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(18, 6, 6, 0.86)';
    const txt = `${h.label} ${Math.max(0.1, h.delay - h.elapsed).toFixed(1)}s`;
    const tw = ctx.measureText(txt).width + 10;
    ctx.fillRect(Math.round(lp.x - tw / 2), Math.round(lp.y - 10), Math.round(tw), 15);
    ctx.fillStyle = '#ffcf70';
    ctx.fillText(txt, Math.round(lp.x), Math.round(lp.y + 1));
    ctx.restore();
  }
}

function drawArmedSpellPreview(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  mission: MissionState,
  ui: MissionUiState,
): void {
  const hero = getHero(mission);
  if (!hero || ui.armed === null) return;
  const spec = getActiveSpellSpec(mission, ui.armed);
  if (spec.instant) return;

  const hp = vp.worldToScreen(hero.x, hero.y);
  const col = spec.aimColor ?? (spec.id === 'nuke' ? '#ff6b57' : '#d480ff');
  ctx.save();
  if (spec.range < 22) {
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(hp.x, hp.y, spec.range * vp.tileSize, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (ui.pointerWorld) {
    const tp = vp.worldToScreen(ui.pointerWorld.x, ui.pointerWorld.y);
    const aoeR = Math.max(12, spec.radius * vp.tileSize);
    ctx.fillStyle =
      spec.id === 'nuke'
        ? 'rgba(255, 90, 70, 0.16)'
        : spec.id === 'snipe' || spec.id === 'squad_order'
          ? 'rgba(86, 225, 255, 0.16)'
          : 'rgba(212, 128, 255, 0.18)';
    ctx.beginPath();
    ctx.arc(tp.x, tp.y, aoeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(tp.x, tp.y, aoeR, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function getMinimapRect(screenW: number): MinimapRect {
  const w = Math.min(144, Math.max(98, Math.round(screenW * 0.24)));
  const h = Math.round((w * 64) / 96);
  return { x: screenW - w - 10, y: 74, w, h };
}

let cachedRetroCanvas: HTMLCanvasElement | null = null;
function getRetroCanvas(w: number, h: number): HTMLCanvasElement {
  if (!cachedRetroCanvas) {
    cachedRetroCanvas = document.createElement('canvas');
  }
  if (cachedRetroCanvas.width !== w || cachedRetroCanvas.height !== h) {
    cachedRetroCanvas.width = w;
    cachedRetroCanvas.height = h;
  }
  return cachedRetroCanvas;
}

/**
 * Deliberate Retro Pixelated World Pass + Crisp Native Tactical Overlay:
 * - Renders the entire world (terrain, decals, red boss telegraphs, Y-sorted units, VFX, vignette)
 *   into a chunky low-res retro pixel buffer (~440 px desktop / ~220 px mobile) with
 *   `imageSmoothingEnabled = false` and exact integer pixel upscaling for an authentic SC1/C&C look.
 * - Draws tactical labels, combat callouts, telegraph countdowns, and the minimap crisply on top.
 */
export function renderMissionFrame(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  mission: MissionState,
  ui: MissionUiState,
  vfx: VfxEngine,
  art: PaintedArtBank,
  dpr: number,
): void {
  const devW = Math.max(1, Math.round(vp.screenWidth * dpr));
  const devH = Math.max(1, Math.round(vp.screenHeight * dpr));
  // Align retro framebuffer width cleanly to ~22 art pixels per tile (20.5 tiles desktop = 451px, 12 tiles mobile = 264px)!
  const targetRetroW = vp.screenWidth < 600 ? 264 : 451;
  const devPixelScale = Math.max(2, Math.round(devW / targetRetroW));
  const rw = Math.max(1, Math.ceil(devW / devPixelScale));
  const rh = Math.max(1, Math.ceil(devH / devPixelScale));
  const ratio = dpr / devPixelScale;

  // Snap camera origin to whole retro pixels so the pixel grid never shimmers while panning!
  const retroVp = viewportAt(
    vp.mapWidth,
    vp.mapHeight,
    rw,
    rh,
    vp.tileSize * ratio,
    Math.round(vp.originX * ratio),
    Math.round(vp.originY * ratio),
  );

  const retroCanvas = getRetroCanvas(rw, rh);
  const rctx = retroCanvas.getContext('2d');
  if (rctx) {
    rctx.save();
    rctx.imageSmoothingEnabled = false;
    rctx.clearRect(0, 0, rw, rh);

    // Subtle camera screen shake snapped to retro pixels!
    const shakeX =
      vfx.shakeMag > 0.1 ? Math.round((Math.random() - 0.5) * 2 * vfx.shakeMag * ratio) : 0;
    const shakeY =
      vfx.shakeMag > 0.1 ? Math.round((Math.random() - 0.5) * 2 * vfx.shakeMag * ratio) : 0;

    rctx.save();
    rctx.translate(shakeX, shakeY);

    // 1. Live scrolling lava / space + textured platforms & props (retro pixelated!)
    drawNewFolsomTerrain(rctx, retroVp, mission, art);

    // 2. Persistent scorch craters, wreckage decals & dynamic ground flash lights
    vfx.drawDecalsAndLights(rctx, retroVp, art);

    // 3. Tactical ground overlays & non-stacking detector rings
    drawGroundOverlays(rctx, retroVp, mission);

    // 3b. Red Ground-Telegraphed Boss Hazards (Supreme: circles, charge lanes, flame cones, 1/3 sectors!)
    if (mission.hazards.length > 0) {
      drawTelegraphedHazards(rctx, retroVp, mission);
    }

    // 4. Layered Y-sorted units: structures (0) -> ground (1) -> air (2)
    const layerOf = (u: { isAir: boolean; isStructure: boolean }): number =>
      u.isAir ? 2 : u.isStructure ? 0 : 1;
    const sorted = [...mission.units]
      .filter((u) => u.hp > 0 && u.sectionIndex === mission.sectionIndex)
      .sort((a, b) => {
        const la = layerOf(a);
        const lb = layerOf(b);
        return la === lb ? a.y - b.y : la - lb;
      });
    for (const u of sorted) {
      drawHdUnit(
        rctx,
        retroVp,
        mission,
        u,
        art,
        vfx.getHitFlash(u.id),
        vfx.getDisplayHeading(u.id, u.heading),
      );
    }

    // 5. Armed spell aim reticle
    drawArmedSpellPreview(rctx, retroVp, mission, ui);

    // 6. Explosions, nukes, Hellion flames, muzzles, smoke & retro sparks
    vfx.drawForeground(rctx, retroVp, mission, art);

    rctx.restore(); // end shake transform

    // 7. Subtle atmospheric edge vignette baked into retro pixel space
    const vig = rctx.createRadialGradient(
      rw * 0.5,
      rh * 0.5,
      Math.min(rw, rh) * 0.35,
      rw * 0.5,
      rh * 0.5,
      Math.max(rw, rh) * 0.72,
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(18, 6, 4, 0.42)');
    rctx.fillStyle = vig;
    rctx.fillRect(0, 0, rw, rh);
    rctx.restore();

    // Crisp nearest-neighbor integer upscale onto main display canvas!
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(retroCanvas, 0, 0, rw * devPixelScale, rh * devPixelScale);

    // Subtle 90s CRT scanline sheen along retro pixel rows
    ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
    for (let y = 0; y < devH; y += devPixelScale) {
      ctx.fillRect(0, y, devW, 1);
    }
    ctx.restore();
  }

  ctx.save();
  ctx.scale(dpr, dpr);

  // 7b. Crisp native floating combat callouts & boss telegraph countdown labels
  vfx.drawFloatingTexts(ctx, vp);
  if (mission.hazards.length > 0) {
    drawTelegraphLabels(ctx, vp, mission);
  }

  // 8. World labels (Outposts, Cell Blocks, Main Prison Base, Hero beacon & Nuke timer)
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  const label = (x: number, y: number, text: string, color: string): void => {
    const p = vp.worldToScreen(x, y);
    if (p.x < -70 || p.x > vp.screenWidth + 70 || p.y < -30 || p.y > vp.screenHeight + 30) return;
    ctx.fillStyle = 'rgba(8, 12, 18, 0.8)';
    const w = ctx.measureText(text).width + 10;
    ctx.fillRect(Math.round(p.x - w / 2), Math.round(p.y - 11), Math.round(w), 15);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.strokeRect(
      Math.round(p.x - w / 2) + 0.5,
      Math.round(p.y - 11) + 0.5,
      Math.round(w) - 1,
      14,
    );
    ctx.fillStyle = color;
    ctx.fillText(text, Math.round(p.x), Math.round(p.y));
  };

  for (const op of mission.outposts) {
    label(
      op.x,
      op.y - 4.2,
      op.captured ? `${op.name} ✓` : op.name,
      op.captured ? '#66d9ff' : '#ff8a80',
    );
  }
  for (const cell of mission.cells) {
    label(
      cell.x,
      cell.y - 3.2,
      cell.freed ? `${cell.name} ✓` : cell.name,
      cell.freed ? '#56ff9a' : '#ffd24d',
    );
  }
  const hq = mission.units.find(
    (u) => u.kind === 'prison_hq' && u.hp > 0 && u.sectionIndex === mission.sectionIndex,
  );
  if (hq) label(hq.x, hq.y - 3.0, 'MAIN PRISON BASE', '#ff6b5e');

  for (const silo of mission.silos) {
    if (silo.sectionIndex !== mission.sectionIndex) continue;
    label(
      silo.x,
      silo.y - 2.6,
      silo.captured ? `${silo.name} ✓` : `☢ ${silo.name} (+${silo.charges})`,
      silo.captured ? '#56ff9a' : '#ffd24d',
    );
  }
  for (const u of mission.units) {
    if (u.hp <= 0 || u.sectionIndex !== mission.sectionIndex) continue;
    if (u.kind === 'objective_reactor') {
      label(u.x, u.y - 2.7, (u.label ?? 'TARGET').toUpperCase(), '#ff6b5e');
    } else if (u.kind === 'gate_control') {
      label(u.x, u.y - 1.6, u.label ?? 'Gate Control', '#ffbe55');
    } else if (u.kind === 'debris') {
      label(u.x, u.y - 1.7, 'SMASH DEBRIS', '#ffbe55');
    } else if (u.label && (u.kind === 'battlecruiser' || u.kind === 'viking' || u.caged)) {
      label(u.x, u.y - 2.2, u.caged ? 'CAGED THOR' : u.label, u.dominated ? '#e599ff' : '#ffd24d');
    } else if (u.kind === 'spectre') {
      label(u.x, u.y - 1.5, 'SPECTRE', '#e599ff');
    } else if (u.kind === 'warp_drive') {
      label(u.x, u.y - 2.8, 'PROTOSS WARP DRIVE', '#66f0ff');
    } else if (u.kind === 'gateway') {
      label(u.x, u.y - 2.3, 'WARP GATEWAY', '#78e6ff');
    } else if (u.kind === 'immortal') {
      label(u.x, u.y - 1.9, 'IMMORTAL', '#ffd24d');
    } else if (u.kind === 'escape_pod') {
      label(u.x, u.y - 2.1, (u.label ?? 'ESCAPE POD').toUpperCase(), '#ffd24d');
    } else if (u.kind === 'ursadon' && u.passivePrey) {
      label(u.x, u.y - 2.2, `INFEST (Q) · ${u.label ?? 'GIANT URSADON'}`, '#88ff66');
    } else if (u.isBoss) {
      label(
        u.x,
        u.y - (u.kind === 'zurvan' ? 3.2 : 2.5),
        u.burrowed ? 'YAGDRA (BURROWED)' : (u.label ?? u.kind).toUpperCase(),
        '#ff6b52',
      );
    } else if (u.kind === 'xelnaga_relic') {
      label(u.x, u.y - 1.6, '★ XEL’NAGA RELIC', '#72f6ff');
    } else if (u.kind === 'primal_egg' && (u.phaseTimer ?? 99) < 7.4) {
      label(u.x, u.y - 1.2, `EGG ${Math.ceil(u.phaseTimer ?? 0)}s`, '#ffb84d');
    }
  }

  if (mission.enemyWithin) {
    const ew = mission.enemyWithin;
    if (ew.evolutionTier === 0) {
      for (const v of ew.steamVents) {
        label(v.x, v.y - 2.3, 'STEAM COVER', '#9ef5ff');
      }
      label(
        ew.ventZone.x,
        ew.ventZone.y - 2.7,
        ew.biomass >= 100 ? 'VENT SHAFT — EVOLVE!' : 'VENT SHAFT (100 BIO)',
        ew.biomass >= 100 ? '#8cff66' : '#85c990',
      );
    }
    if (ew.stage === 'escape_meltdown') {
      const sz = ew.stasisSafeZone;
      const left = Math.ceil(ew.meltdownTimer ?? 0);
      label(sz.x, sz.y - 3.6, `STASIS SAFE ZONE (${left}s)`, '#66f8ff');
    }
  }

  const hero = getHero(mission);
  if (hero) {
    const ew = mission.enemyWithin;
    if (ew?.cocoonTimer !== null && ew?.cocoonTimer !== undefined) {
      label(hero.x, hero.y - 2.1, `COCOON ${ew.cocoonTimer.toFixed(1)}s`, '#8cff66');
    } else if (ew?.hostedUrsadonId !== null && ew?.hostedUrsadonId !== undefined) {
      label(hero.x, hero.y - 2.4, 'PILOTING URSADON · W: CONSUME', '#c6ff6b');
    } else if (ew?.larvaHidden) {
      label(hero.x, hero.y - 1.9, 'HIDDEN (STEAM)', '#66ffaa');
    } else if (
      mission.heroKit !== 'niadra' &&
      mission.heroKit !== 'kerrigan' &&
      mission.hero.detected
    ) {
      label(hero.x, hero.y - 2.1, '! DETECTED !', '#ff4d4d');
    } else {
      const hp = vp.worldToScreen(hero.x, hero.y - 1.75);
      ctx.fillStyle = '#081018';
      ctx.beginPath();
      ctx.moveTo(hp.x, hp.y - 7);
      ctx.lineTo(hp.x + 6, hp.y - 1);
      ctx.lineTo(hp.x, hp.y + 5);
      ctx.lineTo(hp.x - 6, hp.y - 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#52ffff';
      ctx.beginPath();
      ctx.moveTo(hp.x, hp.y - 5);
      ctx.lineTo(hp.x + 4, hp.y - 1);
      ctx.lineTo(hp.x, hp.y + 3);
      ctx.lineTo(hp.x - 4, hp.y - 1);
      ctx.closePath();
      ctx.fill();
    }
  }

  for (const s of mission.pendingStrikes) {
    if (s.kind === 'nuke') {
      const left = Math.max(0, s.delay - s.elapsed).toFixed(1);
      label(
        s.x,
        s.y - 1.2,
        s.attackerSide === 'enemy' ? `☢ ENEMY NUKE ${left}s` : `☢ ${left}s`,
        s.attackerSide === 'enemy' ? '#ff5247' : '#ffe066',
      );
    } else if (s.kind === 'ghost_emp') {
      label(s.x, s.y - 1.1, 'EMP!', '#e0a6ff');
    }
  }

  // 9. Crisp 3:2 Landscape Minimap with Steel Island Silhouettes
  const mm = getMinimapRect(vp.screenWidth);
  const mmTerrain = ensureMinimapTerrain(mission);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(mmTerrain, mm.x, mm.y, mm.w, mm.h);
  ctx.strokeStyle = 'rgba(215, 155, 118, 0.65)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(mm.x + 0.5, mm.y + 0.5, mm.w - 1, mm.h - 1);

  const sx = mm.w / mission.map.width;
  const sy = mm.h / mission.map.height;

  for (const op of mission.outposts) {
    ctx.fillStyle = op.captured ? '#56c2ff' : '#ff5f57';
    ctx.fillRect(Math.round(mm.x + op.x * sx - 3), Math.round(mm.y + op.y * sy - 2), 6, 4);
  }
  for (const cell of mission.cells) {
    if (cell.freed) continue;
    ctx.fillStyle = '#ffd24d';
    ctx.fillRect(Math.round(mm.x + cell.x * sx - 2), Math.round(mm.y + cell.y * sy - 2), 4, 4);
  }
  for (const silo of mission.silos) {
    if (silo.captured || silo.sectionIndex !== mission.sectionIndex) continue;
    ctx.fillStyle = '#ffd24d';
    ctx.fillRect(Math.round(mm.x + silo.x * sx - 2), Math.round(mm.y + silo.y * sy - 2), 4, 4);
  }
  for (const u of mission.units) {
    if (u.hp <= 0 || u.sectionIndex !== mission.sectionIndex) continue;
    ctx.fillStyle = u.isHero
      ? mission.heroKit === 'niadra'
        ? '#78ff6e'
        : mission.heroKit === 'kerrigan'
          ? '#e078ff'
          : '#66ffff'
      : u.dominated
        ? '#e08aff'
        : u.side === 'player'
          ? u.isSwarm
            ? '#64e678'
            : '#4da3ff'
          : u.kind === 'xelnaga_relic'
            ? '#66f4ff'
            : u.passivePrey
              ? '#b8ff75'
              : u.isBoss ||
                  u.kind === 'prison_hq' ||
                  u.kind === 'objective_reactor' ||
                  u.kind === 'warp_drive' ||
                  u.kind === 'escape_pod' ||
                  u.kind === 'gateway'
                ? '#ff3333'
                : u.kind === 'spectre'
                  ? '#ff75e0'
                  : '#e04f42';
    const sz =
      u.isHero ||
      u.isBoss ||
      u.kind === 'prison_hq' ||
      u.kind === 'objective_reactor' ||
      u.kind === 'warp_drive' ||
      u.kind === 'escape_pod'
        ? 4
        : 2;
    ctx.fillRect(
      Math.round(mm.x + u.x * sx - sz / 2),
      Math.round(mm.y + u.y * sy - sz / 2),
      sz,
      sz,
    );
  }

  const topLeft = vp.screenToWorld(0, 0);
  const botRight = vp.screenToWorld(vp.screenWidth, vp.screenHeight);
  const vx = mm.x + Math.max(0, topLeft.x) * sx;
  const vy = mm.y + Math.max(0, topLeft.y) * sy;
  const vw = Math.min(mission.map.width, botRight.x - Math.max(0, topLeft.x)) * sx;
  const vh = Math.min(mission.map.height, botRight.y - Math.max(0, topLeft.y)) * sy;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1;
  ctx.strokeRect(
    Math.round(vx) + 0.5,
    Math.round(vy) + 0.5,
    Math.max(4, Math.round(vw)),
    Math.max(4, Math.round(vh)),
  );
  ctx.restore();

  ctx.restore();
}
