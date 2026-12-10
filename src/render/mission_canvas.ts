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
import { BREAKOUT_SPELLS } from '../game/loadout';
import { getHero } from '../game/mission_sim';
import type { MissionState, SpellSlot, Vec2 } from '../game/mission_types';
import type { PaintedArtBank } from './art_bank';
import { drawNewFolsomTerrain } from './new_folsom_terrain';
import { drawHdUnit } from './unit_renderer';
import type { VfxEngine } from './vfx';
import type { Viewport } from './viewport';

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
          img.data[o] = 74;
          img.data[o + 1] = 24;
          img.data[o + 2] = 14;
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

  // 1. Subtle holographic Raynor advance-lane polyline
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

  // 4. Subtle Siege Tank deadzone ring when Tosh is close to a deployed (sieged) Tank
  const hero = getHero(mission);
  if (hero) {
    for (const u of mission.units) {
      if (u.side !== 'enemy' || u.hp <= 0 || u.minRange <= 0 || !u.sieged) continue;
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

  // 5. Non-stacking Detector Union Mask (single faint red wash + crisp dashed perimeters + radar sweep!)
  const activeDetectors: { x: number; y: number; r: number; phase: number }[] = [];
  for (const u of mission.units) {
    if (u.side !== 'enemy' || u.hp <= 0 || u.detectRadius <= 0) continue;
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

function drawArmedSpellPreview(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  mission: MissionState,
  ui: MissionUiState,
): void {
  const hero = getHero(mission);
  if (!hero || ui.armed === null) return;
  const spec = BREAKOUT_SPELLS[ui.armed];
  if (spec.instant) return;

  const hp = vp.worldToScreen(hero.x, hero.y);
  const col = spec.id === 'nuke' ? '#ff6b57' : '#d480ff';
  ctx.save();
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.8;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.arc(hp.x, hp.y, spec.range * vp.tileSize, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  if (ui.pointerWorld) {
    const tp = vp.worldToScreen(ui.pointerWorld.x, ui.pointerWorld.y);
    const aoeR = spec.radius * vp.tileSize;
    ctx.fillStyle = spec.id === 'nuke' ? 'rgba(255, 90, 70, 0.16)' : 'rgba(212, 128, 255, 0.18)';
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

/**
 * Full native-HD frame render (terrain, decals, overlays, units, VFX, vignette, labels & minimap).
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
  ctx.save();
  ctx.scale(dpr, dpr);

  // Subtle camera screen shake offset for explosions & Tactical Nukes
  const shakeX = vfx.shakeMag > 0.1 ? (Math.random() - 0.5) * 2 * vfx.shakeMag : 0;
  const shakeY = vfx.shakeMag > 0.1 ? (Math.random() - 0.5) * 2 * vfx.shakeMag : 0;

  ctx.save();
  ctx.translate(shakeX, shakeY);

  // 1. Live scrolling AI-painted lava + textured 3D-extruded New Folsom steel architecture & props
  drawNewFolsomTerrain(ctx, vp, mission, art);

  // 2. Persistent painted scorch craters, twisted wreckage decals & dynamic ground flash lights
  vfx.drawDecalsAndLights(ctx, vp, art);

  // 3. Tactical overlays & non-stacking radar-sweeping detector rings
  drawGroundOverlays(ctx, vp, mission);

  // 4. Layered Y-sorted HD units: structures first (0) -> mobile ground units (1) -> air units (2)
  const layerOf = (u: { isAir: boolean; isStructure: boolean }): number =>
    u.isAir ? 2 : u.isStructure ? 0 : 1;
  const sorted = [...mission.units]
    .filter((u) => u.hp > 0)
    .sort((a, b) => {
      const la = layerOf(a);
      const lb = layerOf(b);
      return la === lb ? a.y - b.y : la - lb;
    });
  for (const u of sorted) {
    drawHdUnit(
      ctx,
      vp,
      mission,
      u,
      art,
      vfx.getHitFlash(u.id),
      vfx.getDisplayHeading(u.id, u.heading),
    );
  }

  // 5. Armed spell aim reticle
  drawArmedSpellPreview(ctx, vp, mission, ui);

  // 6. Painted raster flipbooks (explosions, nukes, Hellion flames, muzzles, psionics) & smoke
  vfx.drawForeground(ctx, vp, mission, art);

  ctx.restore(); // end shake transform

  // 7. Subtle atmospheric volcanic vignette around screen edges
  const vig = ctx.createRadialGradient(
    vp.screenWidth * 0.5,
    vp.screenHeight * 0.5,
    Math.min(vp.screenWidth, vp.screenHeight) * 0.35,
    vp.screenWidth * 0.5,
    vp.screenHeight * 0.5,
    Math.max(vp.screenWidth, vp.screenHeight) * 0.72,
  );
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(18, 6, 4, 0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, vp.screenWidth, vp.screenHeight);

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
  const hq = mission.units.find((u) => u.kind === 'prison_hq' && u.hp > 0);
  if (hq) label(hq.x, hq.y - 3.0, 'MAIN PRISON BASE', '#ff6b5e');

  const hero = getHero(mission);
  if (hero) {
    if (mission.hero.detected) {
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
      label(s.x, s.y - 1.2, `☢ ${left}s`, '#ffe066');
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
  for (const u of mission.units) {
    if (u.hp <= 0) continue;
    ctx.fillStyle = u.isHero
      ? '#66ffff'
      : u.side === 'player'
        ? '#4da3ff'
        : u.kind === 'prison_hq'
          ? '#ff3333'
          : '#e04f42';
    const sz = u.isHero || u.kind === 'prison_hq' ? 4 : 2;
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
