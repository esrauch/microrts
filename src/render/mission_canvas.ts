/**
 * Top-down 2D pixel-art renderer for the authentic SC2 "Breakout" prototype.
 * Features volcanic New Folsom lava chasms, non-stacking detector rings,
 * unmistakable Spec-Ops Hero beacon & cloak shimmer, Psi Shield bubble,
 * telegraphed Tank shells / Ghost EMP / Nukes, and interactive minimap.
 */
import { WORLD_SCALE } from '../game/defs';
import { BREAKOUT_SPELLS, MISSION_UNIT_DEFS } from '../game/loadout';
import { getHero } from '../game/mission_sim';
import type { MissionState, MissionUnit, SpellSlot, Vec2 } from '../game/mission_types';
import { pixelBar, pixelRing } from './pixel';
import { drawSprite, type SpriteBank } from './sprites';
import { paintTerrain } from './terrain';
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

interface TerrainCache {
  readonly key: string;
  readonly canvas: HTMLCanvasElement;
}

let terrainCache: TerrainCache | null = null;
let minimapTerrainCache: TerrainCache | null = null;
let detectorMask: HTMLCanvasElement | null = null;

function getDetectorMask(w: number, h: number): HTMLCanvasElement {
  if (!detectorMask) detectorMask = document.createElement('canvas');
  if (detectorMask.width !== w || detectorMask.height !== h) {
    detectorMask.width = w;
    detectorMask.height = h;
  }
  return detectorMask;
}

/**
 * Style the New Folsom Prison terrain directly after SC2's Breakout:
 * - `water` -> glowing orange-gold magma veins over cooled basalt crust.
 * - `grass` -> dark industrial steel prison deck plating (SE landing plateau = volcanic ash earth).
 */
function styleNewFolsomTerrain(
  rgba: Uint8ClampedArray,
  mission: MissionState,
  tilePx: number,
): void {
  const { width, height, tiles } = mission.map;
  const imgW = width * tilePx;
  for (let py = 0; py < height * tilePx; py++) {
    const ty = Math.floor(py / tilePx);
    const localY = py % tilePx;
    for (let px = 0; px < imgW; px++) {
      const tx = Math.floor(px / tilePx);
      const localX = px % tilePx;
      const t = tiles[ty * width + tx];
      const o = (py * imgW + px) * 4;

      if (t === 'water') {
        const v1 = Math.sin(px * 0.065 + Math.cos(py * 0.05) * 2.2);
        const v2 = Math.cos(py * 0.075 - Math.sin(px * 0.045) * 2.0);
        const heat = Math.max(0, Math.min(1, 0.5 + 0.32 * v1 + 0.28 * v2));
        if (heat > 0.72) {
          rgba[o] = 248;
          rgba[o + 1] = Math.round(135 + (heat - 0.72) * 320);
          rgba[o + 2] = 32;
        } else if (heat > 0.44) {
          const k = (heat - 0.44) / 0.28;
          rgba[o] = Math.round(115 + k * 125);
          rgba[o + 1] = Math.round(28 + k * 88);
          rgba[o + 2] = 14;
        } else {
          const k = heat / 0.44;
          rgba[o] = Math.round(32 + k * 48);
          rgba[o + 1] = Math.round(18 + k * 14);
          rgba[o + 2] = Math.round(18 + k * 8);
        }
        rgba[o + 3] = 255;
      } else if (t === 'grass') {
        const isRaynorBeach = tx >= 74 && ty >= 45;
        const hash = ((px * 374761393 + py * 668265263) ^ (tx * 17 + ty * 31)) & 255;
        const grain = ((hash % 15) - 7) * 1.1;
        if (isRaynorBeach) {
          // Dark volcanic ash & basalt dirt for Raynor's SE landing plateau
          rgba[o] = Math.max(0, Math.min(255, Math.round(62 + grain)));
          rgba[o + 1] = Math.max(0, Math.min(255, Math.round(52 + grain)));
          rgba[o + 2] = Math.max(0, Math.min(255, Math.round(48 + grain)));
        } else {
          // Industrial steel-deck prison flooring with subtle panel seams & walkway edges
          const isSeam = localX === 0 || localY === 0;
          const isRim =
            (tx > 0 && tiles[ty * width + (tx - 1)] === 'water' && localX < 2) ||
            (tx < width - 1 && tiles[ty * width + (tx + 1)] === 'water' && localX >= tilePx - 2) ||
            (ty > 0 && tiles[(ty - 1) * width + tx] === 'water' && localY < 2) ||
            (ty < height - 1 && tiles[(ty + 1) * width + tx] === 'water' && localY >= tilePx - 2);
          const base = isRim ? 92 : isSeam ? 46 : 64;
          rgba[o] = Math.max(0, Math.min(255, Math.round(base - 4 + grain * 0.6)));
          rgba[o + 1] = Math.max(0, Math.min(255, Math.round(base + 2 + grain * 0.6)));
          rgba[o + 2] = Math.max(0, Math.min(255, Math.round(base + 8 + grain * 0.6)));
        }
        rgba[o + 3] = 255;
      }
    }
  }
}

function ensureTerrainCanvas(mission: MissionState, tilePx: number): HTMLCanvasElement {
  const key = `${mission.id}:${mission.map.width}x${mission.map.height}:${tilePx}`;
  if (terrainCache?.key === key) return terrainCache.canvas;

  const w = mission.map.width * tilePx;
  const h = mission.map.height * tilePx;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const tctx = canvas.getContext('2d');
  if (tctx) {
    const rgba = paintTerrain(mission.map, tilePx, 0);
    styleNewFolsomTerrain(rgba, mission, tilePx);
    tctx.putImageData(new ImageData(rgba, w, h), 0, 0);
  }
  terrainCache = { key, canvas };
  return canvas;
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
          img.data[o] = 66;
          img.data[o + 1] = 22;
          img.data[o + 2] = 14;
        } else if (t === 'rock') {
          img.data[o] = 34;
          img.data[o + 1] = 38;
          img.data[o + 2] = 44;
        } else {
          img.data[o] = 84;
          img.data[o + 1] = 94;
          img.data[o + 2] = 104;
        }
        img.data[o + 3] = 235;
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
  sprites: SpriteBank,
  mission: MissionState,
): void {
  const ts = vp.tileSize * WORLD_SCALE.entity;

  // Raynor's predetermined attack path
  ctx.strokeStyle = 'rgba(110, 190, 255, 0.18)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  for (let i = 0; i < mission.laneWaypoints.length; i++) {
    const wp = mission.laneWaypoints[i];
    if (!wp) continue;
    const p = vp.worldToScreen(wp.x, wp.y);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Outposts (Dominion Base 1 & Base 2)
  for (const op of mission.outposts) {
    const p = vp.worldToScreen(op.x, op.y);
    const r = Math.round(op.radius * vp.tileSize * 0.56);
    pixelRing(
      ctx,
      p.x,
      p.y,
      r,
      op.captured ? '#56c2ff' : '#ff6b57',
      op.captured ? {} : { dash: [4, 4] },
    );
    drawSprite(ctx, sprites, {
      id: 'flag',
      anim: 'wave',
      elapsedSeconds: mission.time,
      team: op.captured ? 'player' : 'enemy',
      x: p.x,
      y: p.y - 4,
      tileSize: ts * 0.9,
    });
  }

  // Cell Blocks A & B (Bonus prisoner rescues)
  for (const cell of mission.cells) {
    const p = vp.worldToScreen(cell.x, cell.y);
    const r = Math.round(2.5 * vp.tileSize);
    pixelRing(
      ctx,
      p.x,
      p.y,
      r,
      cell.freed ? '#56ff9a' : '#ffd24d',
      cell.freed ? {} : { dash: [3, 3] },
    );
  }

  // Subtle Siege Tank deadzone ring when Tosh is close to a deployed (sieged) Tank
  const hero = getHero(mission);
  if (hero) {
    for (const u of mission.units) {
      if (u.side !== 'enemy' || u.hp <= 0 || u.minRange <= 0 || !u.sieged) continue;
      if (Math.hypot(u.x - hero.x, u.y - hero.y) > 12) continue;
      const p = vp.worldToScreen(u.x, u.y);
      pixelRing(ctx, p.x, p.y, Math.round(u.minRange * vp.tileSize), 'rgba(255, 210, 80, 0.35)', {
        dash: [2, 4],
      });
    }
  }

  // Non-stacking Detector Radii (single union wash + crisp perimeter edges + radar sweep)
  const activeDetectors: { x: number; y: number; r: number; phase: number }[] = [];
  for (const u of mission.units) {
    if (u.side !== 'enemy' || u.hp <= 0 || u.detectRadius <= 0) continue;
    const p = vp.worldToScreen(u.x, u.y);
    const r = Math.round(u.detectRadius * vp.tileSize);
    if (u.stunTimer > 0) {
      pixelRing(ctx, p.x, p.y, r, '#5ce8ff', { dash: [2, 5] });
    } else {
      activeDetectors.push({ x: p.x, y: p.y, r, phase: mission.time * 1.4 + u.id * 1.1 });
    }
  }

  if (activeDetectors.length > 0) {
    const mask = getDetectorMask(vp.screenWidth, vp.screenHeight);
    const mctx = mask.getContext('2d');
    if (mctx) {
      mctx.clearRect(0, 0, mask.width, mask.height);
      mctx.fillStyle = '#ff463c';
      for (const d of activeDetectors) {
        mctx.beginPath();
        mctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        mctx.fill();
      }
      const prevA = ctx.globalAlpha;
      ctx.globalAlpha = 0.06;
      ctx.drawImage(mask, 0, 0);
      ctx.globalAlpha = prevA;
    }
    for (const d of activeDetectors) {
      pixelRing(ctx, d.x, d.y, d.r, '#ff645a', { dash: [4, 4] });
      const sx = d.x + Math.cos(d.phase) * d.r;
      const sy = d.y + Math.sin(d.phase) * d.r;
      ctx.strokeStyle = 'rgba(255, 110, 96, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(sx, sy);
      ctx.stroke();
    }
  }
}

function drawUnit(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  sprites: SpriteBank,
  mission: MissionState,
  u: MissionUnit,
): void {
  const def = MISSION_UNIT_DEFS[u.kind];
  const p = vp.worldToScreen(u.x, u.y);
  const ts = vp.tileSize * WORLD_SCALE.entity;

  // Tosh (Hero): unmistakable bold ground marker, Psi Shield forcefield & cloak shimmer
  if (u.isHero) {
    const r = Math.round(def.radius * vp.tileSize * 1.9);
    const detected = mission.hero.detected;
    const ringColor = detected ? '#ff4444' : '#52ffff';

    ctx.fillStyle = detected ? 'rgba(255, 68, 68, 0.28)' : 'rgba(82, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();

    pixelRing(ctx, p.x, p.y, r + 1, '#080c12');
    pixelRing(ctx, p.x, p.y, r, ringColor);

    const rot = mission.time * 1.8;
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 4; k++) {
      const a = rot + (k * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(a) * (r + 1), p.y + Math.sin(a) * (r + 1));
      ctx.lineTo(p.x + Math.cos(a) * (r + 4), p.y + Math.sin(a) * (r + 4));
      ctx.stroke();
    }

    // Active Psi Shield bubble!
    if (u.shield > 0) {
      ctx.fillStyle = 'rgba(120, 215, 255, 0.22)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 5, 0, Math.PI * 2);
      ctx.fill();
      pixelRing(ctx, p.x, p.y, r + 5, '#8ce8ff');
    }
  }

  if (u.isHero && u.moveGoal) {
    const g = vp.worldToScreen(u.moveGoal.x, u.moveGoal.y);
    pixelRing(ctx, g.x, g.y, 4, '#66f5ff');
  }

  const prevAlpha = ctx.globalAlpha;
  if (u.isHero && !mission.hero.detected) {
    ctx.globalAlpha = 0.84;
  }

  const scaleMul = u.isHero
    ? 1.45
    : u.kind === 'prison_hq' || u.kind === 'ally_hq'
      ? 1.25
      : u.kind === 'thor' || u.kind === 'battlecruiser'
        ? 1.2
        : 1.0;

  drawSprite(ctx, sprites, {
    id: def.spriteId,
    anim: u.anim,
    elapsedSeconds: u.animTime,
    heading: u.heading,
    team: u.isHero ? 'neutral' : u.side,
    x: p.x,
    y: p.y,
    tileSize: ts * scaleMul,
  });
  ctx.globalAlpha = prevAlpha;

  // Sweeping cloak shimmer glint across Tosh when cloaked
  if (u.isHero && !mission.hero.detected) {
    const sweep = ((mission.time * 1.1) % 1) * 18 - 9;
    ctx.fillStyle = 'rgba(130, 255, 255, 0.62)';
    ctx.fillRect(Math.round(p.x - 6), Math.round(p.y + sweep), 12, 2);
  }

  // Deployed Siege Mode brace indicator on sieged Tanks
  if (u.kind === 'siege_tank' && u.sieged) {
    pixelRing(ctx, p.x, p.y, Math.round(def.radius * vp.tileSize * 1.15), '#ffaa44', {
      dash: [3, 2],
    });
  }

  // Mind Blast stun indicator on stunned enemies/turrets/Ravens
  if (u.stunTimer > 0) {
    pixelRing(ctx, p.x, p.y, Math.round(def.radius * vp.tileSize * 1.35), '#d480ff', {
      dash: [2, 2],
    });
  }

  if (u.isHero || u.isStructure || u.hp < u.maxHp || u.shield > 0) {
    const barW = u.isStructure ? ts * 1.5 : u.isHero ? ts * 1.2 : ts * 0.9;
    const barY = p.y - ts * (u.isStructure ? 1.05 : 0.72);
    const barColor = u.isHero ? '#66f5ff' : u.side === 'player' ? '#56ff9a' : '#ff594f';
    pixelBar(ctx, p.x, barY, barW, u.hp / Math.max(1, u.maxHp), barColor);
    if (u.shield > 0 && u.maxShield > 0) {
      pixelBar(ctx, p.x, barY - 3, barW, u.shield / u.maxShield, '#8be8ff');
    }
  }
}

function drawVfx(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  sprites: SpriteBank,
  mission: MissionState,
  ui: MissionUiState,
): void {
  const ts = vp.tileSize * WORLD_SCALE.entity;

  for (const d of mission.deaths) {
    const p = vp.worldToScreen(d.x, d.y);
    drawSprite(ctx, sprites, {
      id: d.spriteId,
      anim: 'death',
      elapsedSeconds: d.elapsed,
      team: d.side,
      x: p.x,
      y: p.y,
      tileSize: ts,
    });
  }

  for (const t of mission.tracers) {
    const p1 = vp.worldToScreen(t.x1, t.y1);
    const p2 = vp.worldToScreen(t.x2, t.y2);
    ctx.strokeStyle = t.color;
    ctx.lineWidth = t.width;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  }

  // Pending telegraphed strikes (Tactical Nuke & Dominion Ghost EMP)
  for (const s of mission.pendingStrikes) {
    const p = vp.worldToScreen(s.x, s.y);
    const frac = Math.min(1, s.elapsed / Math.max(0.05, s.delay));
    const fullR = Math.round(s.radius * vp.tileSize);
    const color = s.kind === 'nuke' ? '#ff3b30' : '#c86bff';
    ctx.fillStyle = s.kind === 'nuke' ? 'rgba(255, 59, 48, 0.16)' : 'rgba(200, 107, 255, 0.2)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, fullR, 0, Math.PI * 2);
    ctx.fill();
    pixelRing(ctx, p.x, p.y, fullR, color, { dash: [4, 4] });
    pixelRing(ctx, p.x, p.y, Math.max(3, Math.round(fullR * (1 - frac))), '#ffffff');
    if (s.kind === 'nuke') {
      ctx.fillStyle = '#ff2222';
      ctx.fillRect(Math.round(p.x - 2), Math.round(p.y - 2), 4, 4);
    }
  }

  for (const e of mission.effects) {
    const p = vp.worldToScreen(e.x, e.y);
    const frac = Math.min(1, e.elapsed / Math.max(0.05, e.duration));
    const r = Math.max(3, Math.round(e.radius * vp.tileSize * (0.35 + frac * 0.75)));
    if (e.kind === 'nuke_blast') {
      ctx.fillStyle = `rgba(255, 185, 70, ${(1 - frac) * 0.6})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      pixelRing(ctx, p.x, p.y, r, '#fff0a6');
    } else if (e.kind === 'mind_blast' || e.kind === 'ghost_emp') {
      ctx.fillStyle = `rgba(205, 110, 255, ${(1 - frac) * 0.3})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      pixelRing(ctx, p.x, p.y, r, '#d98cff');
    } else {
      const col = e.kind === 'tank_shell' ? '#ff9642' : '#66f5ff';
      pixelRing(ctx, p.x, p.y, r, col);
    }
  }

  // Armed Spell Aim Preview (Mind Blast / Tactical Nuke)
  const hero = getHero(mission);
  if (hero && ui.armed !== null) {
    const spec = BREAKOUT_SPELLS[ui.armed];
    if (!spec.instant) {
      const hp = vp.worldToScreen(hero.x, hero.y);
      const col = spec.id === 'nuke' ? '#ff6b57' : '#d480ff';
      pixelRing(ctx, hp.x, hp.y, Math.round(spec.range * vp.tileSize), col, { dash: [4, 4] });
      if (ui.pointerWorld) {
        const tp = vp.worldToScreen(ui.pointerWorld.x, ui.pointerWorld.y);
        pixelRing(ctx, tp.x, tp.y, Math.round(spec.radius * vp.tileSize), col);
      }
    }
  }
}

export function renderMissionWorld(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  sprites: SpriteBank,
  mission: MissionState,
  ui: MissionUiState,
): void {
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#180c0a';
  ctx.fillRect(0, 0, vp.screenWidth, vp.screenHeight);

  const tilePx = Math.round(vp.tileSize);
  const terrain = ensureTerrainCanvas(mission, tilePx);
  ctx.drawImage(terrain, Math.round(vp.originX), Math.round(vp.originY));

  drawGroundOverlays(ctx, vp, sprites, mission);

  const sorted = [...mission.units].filter((u) => u.hp > 0).sort((a, b) => a.y - b.y);
  for (const u of sorted) {
    drawUnit(ctx, vp, sprites, mission, u);
  }

  drawVfx(ctx, vp, sprites, mission, ui);
}

export function getMinimapRect(screenW: number): MinimapRect {
  const w = Math.min(138, Math.max(96, Math.round(screenW * 0.24)));
  const h = Math.round((w * 64) / 96);
  return { x: screenW - w - 10, y: 74, w, h };
}

export function renderMissionOverlay(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  mission: MissionState,
  dpr: number,
): void {
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';

  const label = (x: number, y: number, text: string, color: string): void => {
    const p = vp.worldToScreen(x, y);
    if (p.x < -60 || p.x > vp.screenWidth + 60 || p.y < -30 || p.y > vp.screenHeight + 30) return;
    ctx.fillStyle = 'rgba(8, 12, 18, 0.76)';
    const w = ctx.measureText(text).width + 8;
    ctx.fillRect(Math.round(p.x - w / 2), Math.round(p.y - 11), Math.round(w), 14);
    ctx.fillStyle = color;
    ctx.fillText(text, Math.round(p.x), Math.round(p.y));
  };

  for (const op of mission.outposts) {
    label(
      op.x,
      op.y - 4.0,
      op.captured ? `${op.name} ✓` : op.name,
      op.captured ? '#66d9ff' : '#ff8a80',
    );
  }
  for (const cell of mission.cells) {
    label(
      cell.x,
      cell.y - 3.0,
      cell.freed ? `${cell.name} ✓` : cell.name,
      cell.freed ? '#56ff9a' : '#ffd24d',
    );
  }
  const hq = mission.units.find((u) => u.kind === 'prison_hq' && u.hp > 0);
  if (hq) label(hq.x, hq.y - 2.8, 'MAIN PRISON BASE', '#ff6b5e');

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

  // Corner Minimap (shows authentic New Folsom steel islands over lava!)
  const mm = getMinimapRect(vp.screenWidth);
  const mmTerrain = ensureMinimapTerrain(mission);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(mmTerrain, mm.x, mm.y, mm.w, mm.h);
  ctx.strokeStyle = 'rgba(210, 145, 110, 0.55)';
  ctx.lineWidth = 1;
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
          : '#d9483b';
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
  ctx.strokeRect(
    Math.round(vx) + 0.5,
    Math.round(vy) + 0.5,
    Math.max(4, Math.round(vw)),
    Math.max(4, Math.round(vh)),
  );

  ctx.restore();
}
