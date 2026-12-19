/**
 * Maximalist Heavy Metal (1981) Retro Pixel-Art Canvas 2D Renderer for GET TO DA CHOPPAH.
 * - Renders at crisp 22 px/tile into a retro offscreen buffer blitted nearest-neighbor.
 * - Persistent offscreen Battlefield Aftermath buffer permanently accumulates craters,
 *   bisected remains, charred vaporization silhouettes, rubble & crimson splatters.
 * - Drives all 16 frames of `choppah_berserker_anims.png`, all 16 frames of
 *   `choppah_enemy_deaths.png`, bespoke props/Drop-Choppah gunship, glowing slash/whirlwind
 *   VFX, evolving Waaagh! flame aura, directional screen-shake, and 2.5D pixel particles!
 */
import { getFrenzyTierIndex } from '../game/choppah_sim';
import type {
  BerserkerAction,
  ChoppahAftermathDecal,
  ChoppahBunker,
  ChoppahDeathAnim,
  ChoppahEnemy,
  ChoppahHazard,
  ChoppahProp,
  ChoppahRunState,
} from '../game/choppah_types';
import type { Vec2 } from '../game/mission_types';
import type { PaintedArtBank } from './art_bank';

const RETRO_TILE_PX = 22;

export interface ChoppahCamera {
  x: number;
  y: number;
  tilePxOnScreen: number;
  viewW: number;
  viewH: number;
}

let retroBuf: HTMLCanvasElement | null = null;
let terrainCache: { key: string; canvas: HTMLCanvasElement } | null = null;
let aftermathCache: { key: string; canvas: HTMLCanvasElement } | null = null;

function ensureBuf(cur: HTMLCanvasElement | null, w: number, h: number): HTMLCanvasElement {
  const cw = Math.max(1, Math.ceil(w));
  const ch = Math.max(1, Math.ceil(h));
  const c = cur ?? document.createElement('canvas');
  if (c.width !== cw || c.height !== ch) {
    c.width = cw;
    c.height = ch;
  }
  return c;
}

export function createChoppahCamera(run: ChoppahRunState): ChoppahCamera {
  return {
    x: run.berserker.pos.x,
    y: run.berserker.pos.y - 2.0,
    tilePxOnScreen: 38,
    viewW: 1280,
    viewH: 800,
  };
}

export function resetChoppahAftermath(): void {
  aftermathCache = null;
}

export function updateChoppahCamera(
  cam: ChoppahCamera,
  run: ChoppahRunState,
  viewW: number,
  viewH: number,
  aimAngle: number,
  dt: number,
): void {
  cam.viewW = viewW;
  cam.viewH = viewH;
  cam.tilePxOnScreen = viewW < 640 ? 32 : 44;

  const b = run.berserker;
  const lead = 1.65;
  const targetX = b.pos.x + Math.cos(aimAngle) * lead;
  const targetY = b.pos.y + Math.sin(aimAngle) * lead - 0.6;
  const k = Math.min(1, dt * 8.5);
  cam.x += (targetX - cam.x) * k;
  cam.y += (targetY - cam.y) * k;

  const halfW = (viewW / cam.tilePxOnScreen) * 0.5;
  const halfH = (viewH / cam.tilePxOnScreen) * 0.5;
  cam.x = Math.max(
    Math.min(halfW, run.map.width * 0.5),
    Math.min(run.map.width - Math.min(halfW, run.map.width * 0.5), cam.x),
  );
  cam.y = Math.max(
    Math.min(halfH, run.map.height * 0.5),
    Math.min(run.map.height - Math.min(halfH, run.map.height * 0.5), cam.y),
  );
}

export function screenToWorldChoppah(cam: ChoppahCamera, sx: number, sy: number): Vec2 {
  return {
    x: cam.x + (sx - cam.viewW * 0.5) / cam.tilePxOnScreen,
    y: cam.y + (sy - cam.viewH * 0.5) / cam.tilePxOnScreen,
  };
}

function drawGridCell(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  cols: number,
  rows: number,
  col: number,
  row: number,
  cx: number,
  cy: number,
  w: number,
  h: number,
  opts?: { angle?: number; flipX?: boolean; alpha?: number; bright?: boolean; additive?: boolean },
): void {
  if (!img) return;
  const fw = img.width / cols;
  const fh = img.height / rows;
  ctx.save();
  if (opts?.additive) ctx.globalCompositeOperation = 'lighter';
  if (opts?.alpha !== undefined && opts.alpha < 0.99) ctx.globalAlpha = Math.max(0, opts.alpha);
  ctx.translate(Math.round(cx), Math.round(cy));
  if (opts?.angle) ctx.rotate(opts.angle);
  if (opts?.flipX) ctx.scale(-1, 1);
  if (opts?.bright) ctx.filter = 'brightness(2.3)';
  ctx.drawImage(
    img,
    col * fw,
    row * fh,
    fw,
    fh,
    Math.round(-w * 0.5),
    Math.round(-h * 0.5),
    Math.round(w),
    Math.round(h),
  );
  ctx.restore();
}

function buildStageTerrain(run: ChoppahRunState, art: PaintedArtBank): HTMLCanvasElement {
  const key = `${run.stageId}:${run.biome}:${art.version}`;
  if (terrainCache?.key === key) return terrainCache.canvas;

  const mw = run.map.width;
  const mh = run.map.height;
  const c = document.createElement('canvas');
  c.width = mw * RETRO_TILE_PX;
  c.height = mh * RETRO_TILE_PX;
  const tctx = c.getContext('2d');
  if (!tctx) return c;
  tctx.imageSmoothingEnabled = false;

  const texGround =
    run.biome === 'volcanic_scrap'
      ? (art.crusade.biomes.volcanic ?? art.terrainAsh)
      : run.biome === 'gilded_foundry'
        ? (art.crusade.biomes.foundry ?? art.terrainSteel)
        : (art.crusade.biomes.voidCrater ?? art.terrainAsh);
  const texRoad = art.crusade.biomes.foundry ?? art.terrainSteel;
  const texChasm = art.terrainLava;

  for (let ty = 0; ty < mh; ty++) {
    for (let tx = 0; tx < mw; tx++) {
      const tile = run.map.tiles[ty * mw + tx];
      const px = tx * RETRO_TILE_PX;
      const py = ty * RETRO_TILE_PX;
      const hash = ((tx * 73856093) ^ (ty * 19349663)) >>> 0;

      if (tile === 'chasm') {
        if (texChasm) {
          tctx.drawImage(
            texChasm,
            (tx * RETRO_TILE_PX) % texChasm.width,
            (ty * RETRO_TILE_PX) % texChasm.height,
            RETRO_TILE_PX,
            RETRO_TILE_PX,
            px,
            py,
            RETRO_TILE_PX,
            RETRO_TILE_PX,
          );
        } else {
          tctx.fillStyle = '#9a3412';
          tctx.fillRect(px, py, RETRO_TILE_PX, RETRO_TILE_PX);
        }
        if (run.biome === 'void_crater') {
          tctx.fillStyle = 'rgba(74, 222, 128, 0.35)';
          tctx.fillRect(px, py, RETRO_TILE_PX, RETRO_TILE_PX);
        }
        continue;
      }

      if (tile === 'wall') {
        tctx.fillStyle = run.biome === 'void_crater' ? '#130e24' : '#18141a';
        tctx.fillRect(px, py, RETRO_TILE_PX, RETRO_TILE_PX);
        tctx.fillStyle = run.biome === 'gilded_foundry' ? '#524b3a' : '#334155';
        tctx.fillRect(px + 1, py + 1, RETRO_TILE_PX - 2, 5);
        tctx.fillStyle = '#07080d';
        tctx.fillRect(px, py + RETRO_TILE_PX - 4, RETRO_TILE_PX, 4);
        if ((hash & 7) === 0) {
          tctx.fillStyle = run.biome === 'void_crater' ? '#4ade80' : '#f97316';
          tctx.fillRect(px + 5, py + 9, 3, 2);
        }
        continue;
      }

      const tex = tile === 'road' ? texRoad : texGround;
      if (tex) {
        const sx = (tx * RETRO_TILE_PX) % Math.max(RETRO_TILE_PX, tex.width - RETRO_TILE_PX);
        const sy = (ty * RETRO_TILE_PX) % Math.max(RETRO_TILE_PX, tex.height - RETRO_TILE_PX);
        tctx.drawImage(
          tex,
          sx,
          sy,
          RETRO_TILE_PX,
          RETRO_TILE_PX,
          px,
          py,
          RETRO_TILE_PX,
          RETRO_TILE_PX,
        );
        if (tile === 'road') {
          tctx.fillStyle =
            run.biome === 'void_crater'
              ? 'rgba(88, 28, 135, 0.22)'
              : run.biome === 'gilded_foundry'
                ? 'rgba(234, 179, 8, 0.14)'
                : 'rgba(234, 88, 12, 0.14)';
          tctx.fillRect(px, py, RETRO_TILE_PX, RETRO_TILE_PX);
        }
      } else {
        tctx.fillStyle = tile === 'road' ? '#36333a' : '#261e20';
        tctx.fillRect(px, py, RETRO_TILE_PX, RETRO_TILE_PX);
      }

      // Subtle highway lane chevrons guiding the rampage north!
      if (tile === 'road' && tx === 17 && ty % 8 === 0) {
        tctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
        tctx.fillRect(px + 16, py + 6, 12, 3);
      }
    }
  }

  terrainCache = { key, canvas: c };
  return c;
}

function ensureAftermathCanvas(run: ChoppahRunState): HTMLCanvasElement {
  const key = `${run.stageId}:${run.seed}`;
  if (!aftermathCache || aftermathCache.key !== key) {
    const c = document.createElement('canvas');
    c.width = run.map.width * RETRO_TILE_PX;
    c.height = run.map.height * RETRO_TILE_PX;
    aftermathCache = { key, canvas: c };
  }
  return aftermathCache.canvas;
}

function stampAftermathDecal(
  actx: CanvasRenderingContext2D,
  d: ChoppahAftermathDecal,
  art: PaintedArtBank,
): void {
  const px = Math.round(d.x * RETRO_TILE_PX);
  const py = Math.round(d.y * RETRO_TILE_PX);
  const r = Math.max(8, Math.round(d.radius * RETRO_TILE_PX));

  if (d.kind === 'crater') {
    if (art.vfx.craters) {
      drawGridCell(actx, art.vfx.craters, 2, 2, d.seed % 2, 0, px, py, r * 2.1, r * 1.8, {
        alpha: 0.82,
      });
    } else {
      actx.fillStyle = 'rgba(10, 8, 12, 0.7)';
      actx.beginPath();
      actx.arc(px, py, r, 0, Math.PI * 2);
      actx.fill();
    }
  } else if (d.kind === 'scorch') {
    if (art.vfx.craters) {
      drawGridCell(actx, art.vfx.craters, 2, 2, 0, 1, px, py, r * 1.9, r * 1.7, { alpha: 0.72 });
    } else {
      actx.fillStyle = 'rgba(15, 12, 16, 0.55)';
      actx.beginPath();
      actx.arc(px, py, r, 0, Math.PI * 2);
      actx.fill();
    }
  } else if (d.kind === 'bisected_remains') {
    if (art.choppah.enemyDeaths) {
      drawGridCell(actx, art.choppah.enemyDeaths, 4, 4, 3, 0, px, py, 32, 32, {
        flipX: d.seed % 2 === 0,
        alpha: 0.85,
      });
    }
  } else if (d.kind === 'carbon_outline') {
    if (art.choppah.enemyDeaths) {
      drawGridCell(actx, art.choppah.enemyDeaths, 4, 4, 3, 1, px, py, 28, 28, { alpha: 0.88 });
    }
  } else if (d.kind === 'bunker_ruin') {
    if (art.choppah.bunkersHazards) {
      drawGridCell(actx, art.choppah.bunkersHazards, 4, 2, 1, 0, px, py, 74, 74, { alpha: 0.94 });
    } else if (art.vfx.craters) {
      drawGridCell(actx, art.vfx.craters, 2, 2, 1, 0, px, py, r * 2.2, r * 2.0, { alpha: 0.85 });
    }
  } else if (d.kind === 'rubble') {
    if (art.vfx.craters) {
      drawGridCell(actx, art.vfx.craters, 2, 2, 1, 1, px, py, r * 1.6, r * 1.4, { alpha: 0.8 });
    }
  } else {
    // Crimson/oil pixel splatter drops
    actx.fillStyle =
      d.kind === 'splatter_oil' ? 'rgba(15, 23, 42, 0.72)' : 'rgba(153, 27, 27, 0.68)';
    for (let i = 0; i < 7; i++) {
      const a = d.angle + ((d.seed + i * 73) % 628) / 100;
      const distPx = (((d.seed + i * 31) % 100) / 100) * r;
      const sz = 2 + ((d.seed + i) % 4);
      actx.fillRect(
        Math.round(px + Math.cos(a) * distPx),
        Math.round(py + Math.sin(a) * distPx),
        sz,
        sz,
      );
    }
  }
}

function drawMiniBar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  w: number,
  hp: number,
  maxHp: number,
  color: string,
): void {
  const x = Math.round(cx - w * 0.5);
  const iy = Math.round(y);
  ctx.fillStyle = '#05070a';
  ctx.fillRect(x - 1, iy - 1, w + 2, 4);
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(x, iy, w, 2);
  const fill = Math.max(0, Math.min(w, Math.round((hp / Math.max(1, maxHp)) * w)));
  ctx.fillStyle = color;
  ctx.fillRect(x, iy, fill, 2);
}

function resolveBerserkerCell(
  action: BerserkerAction,
  elapsed: number,
  leapFrac: number,
  actionFrac: number,
): [number, number] {
  switch (action) {
    case 'swing0':
      return [1, 0];
    case 'swing1':
      return [2, 0];
    case 'swing2':
      return [3, 0];
    case 'leap_up':
      return leapFrac < 0.2 ? [0, 1] : leapFrac < 0.65 ? [1, 1] : [2, 1];
    case 'leap_slam':
      return [3, 1];
    case 'spin':
      return [Math.floor(elapsed * 20) % 4, 2];
    case 'harpoon':
      return actionFrac < 0.45 ? [0, 3] : [1, 3];
    case 'meteor_up':
      return [2, 3];
    case 'meteor_slam':
      return [3, 3];
    default:
      return [0, 0];
  }
}

function drawProp(
  ctx: CanvasRenderingContext2D,
  prop: ChoppahProp,
  sx: number,
  sy: number,
  time: number,
  art: PaintedArtBank,
): void {
  const x = Math.round(sx);
  const y = Math.round(sy);
  const propsSheet = art.choppah.props;

  // Ground shadow
  ctx.fillStyle = 'rgba(5, 6, 10, 0.55)';
  ctx.fillRect(x - 12, y + 6, 24, 6);

  if (prop.kind === 'barrel') {
    const critical = prop.fuseTimer > 0 || prop.hp < prop.maxHp;
    const pulse = critical && Math.floor(time * 24) % 2 === 0;
    if (propsSheet) {
      drawGridCell(ctx, propsSheet, 4, 2, critical ? 1 : 0, 0, x, y - 4, 34, 34, {
        bright: prop.hitFlash > 0 || pulse,
      });
    } else {
      ctx.fillStyle = critical ? '#f97316' : '#dc2626';
      ctx.fillRect(x - 8, y - 12, 16, 20);
    }
    if (critical) {
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, 4.5 * RETRO_TILE_PX * 0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
    return;
  }

  if (prop.kind === 'barricade') {
    const damaged = prop.hp < prop.maxHp * 0.55;
    if (propsSheet) {
      drawGridCell(ctx, propsSheet, 4, 2, damaged ? 3 : 2, 0, x, y - 4, 44, 44, {
        bright: prop.hitFlash > 0,
      });
    } else {
      ctx.fillStyle = '#475569';
      ctx.fillRect(x - 16, y - 10, 32, 20);
    }
    if (prop.hp < prop.maxHp) {
      drawMiniBar(ctx, x, y - 22, 26, prop.hp, prop.maxHp, '#facc15');
    }
    return;
  }

  // Glowing War-God Rampage Altar!
  const glowR = 24 + Math.sin(time * 7 + prop.id) * 4;
  ctx.save();
  ctx.strokeStyle = 'rgba(74, 222, 128, 0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y + 2, glowR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  if (propsSheet) {
    drawGridCell(ctx, propsSheet, 4, 2, 0, 1, x, y - 8, 48, 48, { bright: prop.hitFlash > 0 });
  } else {
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(x - 12, y - 16, 24, 28);
  }
  if (prop.label) {
    ctx.fillStyle = 'rgba(5, 7, 12, 0.85)';
    ctx.fillRect(x - 24, y + 14, 48, 9);
    ctx.fillStyle = '#4ade80';
    ctx.font = '900 6.5px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`SMASH: ${prop.label}`, x, y + 21);
  }
}

function drawEnemy(
  ctx: CanvasRenderingContext2D,
  e: ChoppahEnemy,
  sx: number,
  sy: number,
  time: number,
  art: PaintedArtBank,
): void {
  const x = Math.round(sx);
  const y = Math.round(sy);
  const s = art.crusade.sheets;

  // Ground shadow
  const shR = Math.round(e.radius * RETRO_TILE_PX * 0.85);
  ctx.fillStyle = 'rgba(5, 6, 10, 0.55)';
  ctx.fillRect(x - shR, y + Math.round(shR * 0.35), shR * 2, Math.max(4, Math.round(shR * 0.55)));

  // Volatile Primed Glow Ring (signals chain-detonation ready!)
  if (e.volatileTimer > 0) {
    const pulse = 0.5 + 0.45 * Math.sin(time * 18 + e.id);
    ctx.strokeStyle = `rgba(250, 204, 21, ${pulse.toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y + 3, Math.max(11, Math.round(e.radius * RETRO_TILE_PX * 1.1)), 0, Math.PI * 2);
    ctx.stroke();
  }

  let img: HTMLImageElement | null = s.tin_trooper;
  let drawSz = 30;
  if (e.kind === 'warden') {
    img = s.shield_warden;
    drawSz = 38;
  } else if (e.kind === 'walker') {
    img = s.siege_walker;
    drawSz = 56;
  } else if (e.kind === 'boss_walker' || e.kind === 'boss_juggernaut') {
    img = s.siege_walker;
    drawSz = 88;
  } else if (e.kind === 'boss_void_maw') {
    img = s.void_maw;
    drawSz = 104;
  }

  const faceLeft = Math.cos(e.heading) < -0.15;
  const frameIdx =
    e.attackAnimTimer > 0
      ? 3
      : e.walkCycleDist > 0.05
        ? 1 + (Math.floor(e.walkCycleDist * 2.8) % 2)
        : 0;

  if (img) {
    const fw = img.width / 4;
    const fh = img.height;
    ctx.save();
    ctx.translate(x, y + Math.round(e.radius * RETRO_TILE_PX * 0.5));
    if (faceLeft) ctx.scale(-1, 1);
    if (e.hitFlash > 0) ctx.filter = 'brightness(2.4)';
    else if (e.volatileTimer > 0 && Math.floor(time * 14) % 2 === 0)
      ctx.filter = 'sepia(0.8) saturate(3) brightness(1.3)';
    ctx.drawImage(img, frameIdx * fw, 0, fw, fh, -drawSz / 2, -drawSz + 2, drawSz, drawSz);
    ctx.restore();
  } else {
    ctx.fillStyle = e.isBoss ? '#f97316' : '#ef4444';
    ctx.fillRect(x - 8, y - 8, 16, 16);
  }

  if (e.stunTimer > 0) {
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(x - 6, y - drawSz * 0.65, 3, 2);
    ctx.fillRect(x + 3, y - drawSz * 0.65, 3, 2);
  }
  if (e.hp < e.maxHp || e.isBoss) {
    const barW = e.isBoss ? 68 : Math.max(16, Math.round(drawSz * 0.55));
    drawMiniBar(
      ctx,
      x,
      y - drawSz * 0.6 - 4,
      barW,
      e.hp,
      e.maxHp,
      e.isBoss ? '#f97316' : '#ef4444',
    );
  }

  // ELECTRIC CYAN SHIELD BARRIER (Shock Wardens = frontal arc; Boss Phase 2 = full hex shield!)
  if (e.cyanShieldHp > 0) {
    const shieldR = Math.round(e.radius * RETRO_TILE_PX * 1.38);
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.lineWidth = e.isBoss ? 3 : 2.5;
    ctx.beginPath();
    if (e.isBoss) {
      ctx.arc(x, y, shieldR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.arc(x, y, shieldR, e.heading - 1.15, e.heading + 1.15);
      ctx.stroke();
    }
    ctx.restore();
    if (e.isBoss) {
      drawMiniBar(ctx, x, y - drawSz * 0.6 - 10, 68, e.cyanShieldHp, e.cyanShieldMaxHp, '#38bdf8');
    }
  } else if (e.vulnerableTimer > 0) {
    ctx.fillStyle = '#38bdf8';
    ctx.font = '900 7px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('2x VULN!', x, y - drawSz * 0.6 - 9);
  }
}

function drawBunker(
  ctx: CanvasRenderingContext2D,
  bk: ChoppahBunker,
  sx: number,
  sy: number,
  time: number,
  art: PaintedArtBank,
): void {
  const x = Math.round(sx);
  const y = Math.round(sy);
  const bh = art.choppah.bunkersHazards;

  // 1. Flame-Shutter Molten-Orange Rhythmic Flame Wall Ring!
  if (bk.kind === 'flame_shutter' && bk.cyclePhase !== 'open') {
    const rad = Math.round(bk.flameRadius * RETRO_TILE_PX);
    ctx.save();
    if (bk.cyclePhase === 'charge') {
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.8)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 10;
      ctx.globalAlpha = 0.65 + 0.25 * Math.sin(time * 28);
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(5, 6, 10, 0.6)';
  ctx.fillRect(x - 32, y + 10, 64, 14);

  if (bk.kind === 'laser_gate') {
    const firing = bk.cycleTimer < 0.55;
    const gateSpan = Math.round(bk.gateWidth * 0.5 * RETRO_TILE_PX);
    if (bh) {
      drawGridCell(ctx, bh, 4, 2, firing ? 3 : 2, 0, x - gateSpan, y - 4, 48, 48, {
        bright: bk.hitFlash > 0,
      });
      drawGridCell(ctx, bh, 4, 2, firing ? 3 : 2, 0, x + gateSpan, y - 4, 48, 48, {
        flipX: true,
        bright: bk.hitFlash > 0,
      });
      drawGridCell(ctx, bh, 4, 2, 0, 0, x, y - 6, 66, 66, { bright: bk.hitFlash > 0 });
    }
  } else if (bh) {
    drawGridCell(ctx, bh, 4, 2, 0, 0, x, y - 6, 72, 72, { bright: bk.hitFlash > 0 });
    if (bk.kind === 'cyan_pillbox' && bk.cyanShieldHp > 0) {
      drawGridCell(ctx, bh, 4, 2, 1, 1, x, y + 12, 34, 34, { additive: true });
    }
  } else {
    ctx.fillStyle = '#475569';
    ctx.fillRect(x - 24, y - 20, 48, 40);
  }

  if (bk.cyanShieldHp > 0) {
    const sr = Math.round(bk.radius * RETRO_TILE_PX * 1.45);
    ctx.save();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, sr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    drawMiniBar(ctx, x, y - 44, 52, bk.cyanShieldHp, bk.cyanShieldMaxHp, '#38bdf8');
  }

  drawMiniBar(ctx, x, y - 38, 52, bk.hp, bk.maxHp, '#f97316');

  const hint =
    bk.cyanShieldHp > 0
      ? 'HARPOON CYAN!'
      : bk.kind === 'flame_shutter'
        ? 'LEAP INSIDE!'
        : 'LEAP LASER!';
  const hintCol = bk.cyanShieldHp > 0 ? '#38bdf8' : '#fb923c';
  ctx.fillStyle = 'rgba(5, 7, 12, 0.85)';
  ctx.fillRect(x - 36, y + 22, 72, 9);
  ctx.fillStyle = hintCol;
  ctx.font = '900 6.5px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(hint, x, y + 29);
}

function drawMoltenHazard(
  ctx: CanvasRenderingContext2D,
  h: ChoppahHazard,
  wx: (x: number) => number,
  wy: (y: number) => number,
  time: number,
): void {
  const charging = h.chargeTimer > 0;
  ctx.save();
  if (h.kind === 'laser_bar') {
    const x0 = wx(h.pos.x - h.halfWidth);
    const x1 = wx(h.pos.x + h.halfWidth);
    const y = wy(h.pos.y);
    if (charging) {
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.8)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
      ctx.stroke();
    } else {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 13 + Math.sin(time * 32) * 2;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
      ctx.stroke();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  } else if (h.kind === 'sweeping_beam') {
    const x0 = wx(h.pos.x);
    const y0 = wy(h.pos.y);
    const x1 = wx(h.pos.x + Math.cos(h.angle) * h.length);
    const y1 = wy(h.pos.y + Math.sin(h.angle) * h.length);
    if (charging) {
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    } else {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 4.5;
      ctx.stroke();
    }
  } else if (h.kind === 'shock_ring') {
    const cx = wx(h.pos.x);
    const cy = wy(h.pos.y);
    const r = h.radius * RETRO_TILE_PX;
    if (charging) {
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.75)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawEnemyDeathAnim(
  ctx: CanvasRenderingContext2D,
  da: ChoppahDeathAnim,
  sx: number,
  sy: number,
  art: PaintedArtBank,
): void {
  const sheet = art.choppah.enemyDeaths;
  const frac = Math.min(0.999, da.age / Math.max(0.01, da.duration));
  const scale =
    da.enemyKind === 'boss_void_maw' ||
    da.enemyKind === 'boss_juggernaut' ||
    da.enemyKind === 'boss_walker'
      ? 72
      : da.enemyKind === 'walker'
        ? 52
        : da.enemyKind === 'warden'
          ? 40
          : 34;

  let row: number;
  let col: number;
  if (da.deathKind === 'bisected') {
    row = 0;
    col = Math.floor(frac * 4);
  } else if (da.deathKind === 'vaporized') {
    row = 1;
    col = Math.floor(frac * 4);
  } else if (da.deathKind === 'electrocuted') {
    row = 2;
    // Rapid jitter between col 0 and col 1 electric x-ray skeleton frames before popping!
    col = frac < 0.58 ? Math.floor(da.age * 28) % 2 : frac < 0.82 ? 2 : 3;
  } else if (da.deathKind === 'cratered') {
    row = 3;
    col = frac < 0.45 ? 0 : 1;
  } else {
    row = 3;
    col = frac < 0.55 ? 2 : 3;
  }

  const alpha = frac > 0.82 ? Math.max(0.25, 1 - (frac - 0.82) / 0.18) : 1;
  if (sheet) {
    drawGridCell(ctx, sheet, 4, 4, col, row, sx, sy, scale, scale, {
      flipX: Math.cos(da.heading) < 0,
      alpha,
      bright: da.deathKind === 'electrocuted' && col <= 1,
    });
  } else {
    ctx.fillStyle = da.deathKind === 'electrocuted' ? '#38bdf8' : '#ef4444';
    ctx.fillRect(Math.round(sx - 8), Math.round(sy - 8), 16, 16);
  }
}

export function renderChoppahFrame(
  ctx: CanvasRenderingContext2D,
  cam: ChoppahCamera,
  run: ChoppahRunState,
  art: PaintedArtBank,
  dpr: number,
): void {
  const vw = cam.viewW;
  const vh = cam.viewH;
  const tilesX = vw / cam.tilePxOnScreen;
  const tilesY = vh / cam.tilePxOnScreen;
  const rw = Math.max(160, Math.ceil(tilesX * RETRO_TILE_PX));
  const rh = Math.max(160, Math.ceil(tilesY * RETRO_TILE_PX));
  retroBuf = ensureBuf(retroBuf, rw, rh);
  const rctx = retroBuf.getContext('2d');
  if (!rctx) return;
  rctx.imageSmoothingEnabled = false;

  // Directional micro screen-shake
  const shakeAmt = run.shakeIntensity > 0.1 ? run.shakeIntensity : 0;
  const shakeJitter = shakeAmt > 0 ? Math.sin(run.elapsed * 95) * shakeAmt : 0;
  const shakeX =
    (run.shakeDirX * shakeJitter + Math.cos(run.elapsed * 120) * shakeAmt * 0.4) /
    cam.tilePxOnScreen;
  const shakeY =
    (run.shakeDirY * shakeJitter + Math.sin(run.elapsed * 110) * shakeAmt * 0.4) /
    cam.tilePxOnScreen;

  const leftWorld = cam.x - tilesX * 0.5 + shakeX;
  const topWorld = cam.y - tilesY * 0.5 + shakeY;
  const wx = (x: number): number => (x - leftWorld) * RETRO_TILE_PX;
  const wy = (y: number): number => (y - topWorld) * RETRO_TILE_PX;

  // 1. Baked Biome Terrain
  rctx.fillStyle = '#07060b';
  rctx.fillRect(0, 0, rw, rh);
  const terrain = buildStageTerrain(run, art);
  rctx.drawImage(
    terrain,
    Math.round(-leftWorld * RETRO_TILE_PX),
    Math.round(-topWorld * RETRO_TILE_PX),
  );

  // 2. Persistent Battlefield Aftermath Buffer (drain pending decals & blit!)
  const aftermath = ensureAftermathCanvas(run);
  if (run.pendingDecals.length > 0) {
    const actx = aftermath.getContext('2d');
    if (actx) {
      actx.imageSmoothingEnabled = false;
      for (const d of run.pendingDecals) {
        stampAftermathDecal(actx, d, art);
      }
    }
    run.pendingDecals.length = 0;
  }
  rctx.drawImage(
    aftermath,
    Math.round(-leftWorld * RETRO_TILE_PX),
    Math.round(-topWorld * RETRO_TILE_PX),
  );

  // 3. Drop-Choppah Extraction Landing Pad + Spinning Gunship at North end!
  const cxPad = Math.round(wx(run.dropChoppahPos.x));
  const cyPad = Math.round(wy(run.dropChoppahPos.y));
  const padColor = run.bossDefeated ? '#4ade80' : '#facc15';
  const padPulse = 0.4 + 0.35 * Math.sin(run.elapsed * (run.bossDefeated ? 10 : 4));
  rctx.save();
  rctx.fillStyle = run.bossDefeated
    ? `rgba(74, 222, 128, ${(padPulse * 0.4).toFixed(2)})`
    : 'rgba(250, 204, 21, 0.14)';
  rctx.strokeStyle = padColor;
  rctx.lineWidth = run.bossDefeated ? 3 : 1.5;
  rctx.beginPath();
  rctx.arc(cxPad, cyPad, 3.4 * RETRO_TILE_PX, 0, Math.PI * 2);
  rctx.fill();
  rctx.stroke();
  rctx.restore();

  const choppahFrame = Math.floor(run.elapsed * 16) % 2;
  const hoverY = Math.sin(run.elapsed * 4.5) * 3;
  if (art.choppah.props) {
    drawGridCell(
      rctx,
      art.choppah.props,
      4,
      2,
      1 + choppahFrame,
      1,
      cxPad,
      cyPad - 12 + hoverY,
      94,
      94,
    );
  }
  rctx.fillStyle = 'rgba(5, 7, 12, 0.85)';
  rctx.fillRect(cxPad - 40, cyPad + 24, 80, 10);
  rctx.fillStyle = padColor;
  rctx.font = '900 7px ui-monospace, monospace';
  rctx.textAlign = 'center';
  rctx.fillText(run.bossDefeated ? 'BOARD CHOPPAH!!' : 'LOCKED: KILL BOSS', cxPad, cyPad + 31);

  // 4. Enemy & Player Ground Telegraphs (Boss Stomp / Acid Cone / War-God Meteor!)
  for (const t of run.telegraphs) {
    const tx = wx(t.pos.x);
    const ty = wy(t.pos.y);
    const rad = t.radius * RETRO_TILE_PX;
    const progress = 1 - Math.max(0, t.timer / Math.max(0.01, t.maxTimer));
    const col = t.team === 'player' ? '#4ade80' : '#ef4444';
    rctx.save();
    rctx.fillStyle = t.team === 'player' ? 'rgba(74, 222, 128, 0.22)' : 'rgba(239, 68, 68, 0.26)';
    rctx.strokeStyle = col;
    rctx.lineWidth = 2;
    rctx.beginPath();
    if (t.coneHalfAngle < Math.PI - 0.05) {
      rctx.moveTo(tx, ty);
      rctx.arc(tx, ty, rad, t.dir - t.coneHalfAngle, t.dir + t.coneHalfAngle);
      rctx.closePath();
    } else {
      rctx.arc(tx, ty, rad, 0, Math.PI * 2);
    }
    rctx.fill();
    rctx.stroke();
    rctx.beginPath();
    if (t.coneHalfAngle < Math.PI - 0.05) {
      rctx.moveTo(tx, ty);
      rctx.arc(tx, ty, rad * progress, t.dir - t.coneHalfAngle, t.dir + t.coneHalfAngle);
      rctx.closePath();
    } else {
      rctx.arc(tx, ty, rad * progress, 0, Math.PI * 2);
    }
    rctx.fill();
    rctx.restore();
  }

  // 5. Active Multi-Frame Enemy Death Animations (drawn right below live units!)
  for (const da of run.deathAnims) {
    drawEnemyDeathAnim(rctx, da, wx(da.pos.x), wy(da.pos.y), art);
  }

  // 6. Evolving Heavy Metal Waaagh! Floor Aura beneath Berserker (HUGE during God-Berserk!)
  const b = run.berserker;
  const isGod = b.godBerserkTimer > 0;
  const bx = wx(b.pos.x);
  const by = wy(b.pos.y);
  const tierIdx = getFrenzyTierIndex(run.frenzyRank);
  if ((tierIdx >= 2 || isGod) && art.choppah.vfx) {
    const auraSz = (isGod ? 94 : 48 + tierIdx * 8) + Math.sin(run.elapsed * 14) * 5;
    drawGridCell(rctx, art.choppah.vfx, 4, 2, 3, 1, bx, by + 6, auraSz, auraSz * 0.72, {
      alpha: isGod ? 0.92 : 0.42 + tierIdx * 0.1,
      additive: true,
    });
  }

  // 7. Motion-Blur Speed Afterimages
  for (const ai of run.afterimages) {
    const frac = 1 - ai.age / Math.max(0.01, ai.life);
    if (art.choppah.berserkerAnims) {
      const [col, row] = resolveBerserkerCell(ai.action, run.elapsed, 0.5, 0.5);
      drawGridCell(
        rctx,
        art.choppah.berserkerAnims,
        4,
        4,
        col,
        row,
        wx(ai.x),
        wy(ai.y) - ai.z * 12,
        52,
        52,
        { flipX: Math.cos(ai.facing) < -0.1, alpha: frac * 0.45, additive: true },
      );
    }
  }

  // 8. Y-Sorted Conceptual Bunkers, Props, Enemies, and Immortal Space Orc Berserker!
  type RenderItem = { y: number; draw: () => void };
  const items: RenderItem[] = [];
  for (const bk of run.bunkers) {
    if (bk.destroyed) continue;
    items.push({
      y: bk.pos.y,
      draw: () => drawBunker(rctx, bk, wx(bk.pos.x), wy(bk.pos.y), run.elapsed, art),
    });
  }
  for (const p of run.props) {
    if (p.destroyed) continue;
    items.push({
      y: p.pos.y,
      draw: () => drawProp(rctx, p, wx(p.pos.x), wy(p.pos.y), run.elapsed, art),
    });
  }
  for (const e of run.enemies) {
    if (e.hp <= 0) continue;
    items.push({
      y: e.pos.y,
      draw: () => drawEnemy(rctx, e, wx(e.pos.x), wy(e.pos.y), run.elapsed, art),
    });
  }
  items.push({
    y: b.pos.y,
    draw: () => {
      const godScale = isGod ? 1.42 : 1.0;
      const shScale = Math.max(0.35, 1 - b.z * 0.08) * godScale;
      rctx.fillStyle = 'rgba(5, 6, 10, 0.6)';
      rctx.fillRect(
        Math.round(bx - 12 * shScale),
        Math.round(by + 6),
        Math.round(24 * shScale),
        Math.round(7 * shScale),
      );

      if (b.spinTimer > 0 && art.choppah.vfx) {
        const spinCell = Math.floor(run.elapsed * 22) % 2;
        const col = spinCell === 0 ? 3 : 0;
        const row = spinCell === 0 ? 0 : 1;
        drawGridCell(
          rctx,
          art.choppah.vfx,
          4,
          2,
          col,
          row,
          bx,
          by,
          104 * godScale,
          104 * godScale,
          {
            angle: run.elapsed * 16,
            additive: true,
          },
        );
      }

      const drawY = by - b.z * 14 - 4;
      const flipX = Math.cos(b.facing) < -0.15;
      const leapFrac = b.leapTimer > 0 ? 1 - b.leapTimer / Math.max(0.01, b.leapDuration) : 0;
      const actionFrac =
        b.actionTimer > 0 ? 1 - b.actionTimer / Math.max(0.01, b.actionDuration) : 0;
      const brightFlash =
        (b.armorCrackTimer > 0 && Math.floor(run.elapsed * 28) % 2 === 0) ||
        (isGod && Math.floor(run.elapsed * 14) % 2 === 0);

      if (b.action === 'run' && art.crusade.sheets.megaboss) {
        const walkFrame = 1 + (Math.floor(b.walkCycleDist * 2.8) % 2);
        drawGridCell(
          rctx,
          art.crusade.sheets.megaboss,
          4,
          1,
          walkFrame,
          0,
          bx,
          drawY,
          Math.round(52 * godScale),
          Math.round(52 * godScale),
          { flipX, bright: brightFlash },
        );
      } else if (art.choppah.berserkerAnims) {
        const [col, row] = resolveBerserkerCell(b.action, run.elapsed, leapFrac, actionFrac);
        drawGridCell(
          rctx,
          art.choppah.berserkerAnims,
          4,
          4,
          col,
          row,
          bx,
          drawY,
          Math.round(58 * godScale),
          Math.round(58 * godScale),
          { flipX, bright: brightFlash },
        );
      } else {
        rctx.fillStyle = '#4ade80';
        rctx.fillRect(Math.round(bx - 10), Math.round(drawY - 12), 20, 24);
      }
    },
  });
  items.sort((a, c) => a.y - c.y);
  for (const it of items) it.draw();

  // 8b. Molten-Orange Rhythmic Hazards (Laser Bars, Boss Sweeping Beams, Expanding Shock-Rings!)
  for (const h of run.hazards) {
    drawMoltenHazard(rctx, h, wx, wy, run.elapsed);
  }

  // 9. Projectiles (NEON PINK Parry Orbs, Piercing EX Mega-Choppa Waves, Enemy/Reflected Plasma!)
  const projSheet = art.crusade.vfxProjectiles;
  const bhSheet = art.choppah.bunkersHazards;
  for (const p of run.projectiles) {
    const px = wx(p.pos.x);
    const py = wy(p.pos.y);
    const ang = Math.atan2(p.vy, p.vx);

    if (p.kind === 'ex_wave') {
      if (bhSheet) {
        drawGridCell(rctx, bhSheet, 4, 2, 2, 1, px, py, 96, 96, { angle: ang, additive: true });
      } else {
        rctx.fillStyle = '#4ade80';
        rctx.fillRect(Math.round(px - 18), Math.round(py - 18), 36, 36);
      }
      continue;
    }

    if (p.parryable || p.kind === 'pink_orb') {
      const pulseR = 16 + Math.sin(run.elapsed * 22 + p.id) * 3;
      rctx.save();
      rctx.strokeStyle = p.reflected ? '#4ade80' : '#f472b6';
      rctx.lineWidth = 2;
      rctx.beginPath();
      rctx.arc(px, py, pulseR, 0, Math.PI * 2);
      rctx.stroke();
      rctx.restore();
      if (bhSheet) {
        drawGridCell(
          rctx,
          bhSheet,
          4,
          2,
          0,
          1,
          px,
          py,
          p.reflected ? 40 : 32,
          p.reflected ? 40 : 32,
          { angle: run.elapsed * 6, bright: p.reflected },
        );
      } else {
        rctx.fillStyle = '#ec4899';
        rctx.fillRect(Math.round(px - 7), Math.round(py - 7), 14, 14);
      }
      continue;
    }

    if (projSheet) {
      const cell = p.reflected ? 3 : p.kind === 'shell' ? 2 : p.kind === 'acid' ? 5 : 1;
      drawGridCell(rctx, projSheet, 4, 2, cell % 4, Math.floor(cell / 4), px, py, 24, 15, {
        angle: ang,
        additive: p.reflected,
      });
    } else {
      rctx.fillStyle = p.reflected ? '#38bdf8' : '#ef4444';
      rctx.fillRect(Math.round(px - 3), Math.round(py - 3), 6, 6);
    }
  }

  // 10. Heavy Metal Combat VFX (Giant Choppa Slash Arcs, Harpoon Chains, Volatile Skulls, Comet Novas, Lightning!)
  for (const v of run.vfx) {
    const frac = Math.min(1, v.age / Math.max(0.01, v.duration));
    const vx = wx(v.pos.x);
    const vy = wy(v.pos.y);

    if (v.kind === 'slash_arc' && art.choppah.vfx) {
      const col = Math.min(2, v.variant ?? 0);
      const sz = Math.max(58, (v.radius ?? 3.1) * RETRO_TILE_PX * 1.15);
      drawGridCell(rctx, art.choppah.vfx, 4, 2, col, 0, vx, vy, sz, sz, {
        angle: v.angle ?? 0,
        alpha: 1 - frac * 0.75,
        additive: true,
      });
    } else if (v.kind === 'volatile_skull' && art.choppah.vfx) {
      const sz = Math.max(48, (v.radius ?? 3.3) * RETRO_TILE_PX * (0.7 + frac * 1.1));
      drawGridCell(rctx, art.choppah.vfx, 4, 2, 1, 1, vx, vy, sz, sz, {
        alpha: 1 - frac * 0.85,
        additive: true,
      });
    } else if (v.kind === 'comet_nova' && art.choppah.vfx) {
      const sz = Math.max(76, (v.radius ?? 5.5) * RETRO_TILE_PX * (0.65 + frac * 1.3));
      drawGridCell(rctx, art.choppah.vfx, 4, 2, 2, 1, vx, vy, sz, sz, {
        alpha: 1 - frac * 0.85,
        additive: true,
      });
    } else if (v.kind === 'explosion') {
      const sz = Math.max(38, (v.radius ?? 2.6) * RETRO_TILE_PX * 1.55);
      if (art.vfx.explosion) {
        const idx = Math.min(7, Math.floor(frac * 8));
        drawGridCell(rctx, art.vfx.explosion, 4, 2, idx % 4, Math.floor(idx / 4), vx, vy, sz, sz);
      }
    } else if (v.kind === 'parry_flash' || v.kind === 'shield_shatter') {
      const r = (v.radius ?? 3.0) * RETRO_TILE_PX * (0.4 + frac * 0.9);
      rctx.save();
      rctx.globalCompositeOperation = 'lighter';
      rctx.globalAlpha = Math.max(0, 1 - frac);
      rctx.strokeStyle = v.kind === 'parry_flash' ? '#f472b6' : '#38bdf8';
      rctx.lineWidth = Math.max(2, 6 * (1 - frac));
      rctx.beginPath();
      rctx.arc(vx, vy, r, 0, Math.PI * 2);
      rctx.stroke();
      rctx.restore();
    } else if (v.kind === 'shockwave') {
      const r = (v.radius ?? 3.3) * RETRO_TILE_PX * (0.35 + frac * 0.8);
      rctx.save();
      rctx.globalAlpha = Math.max(0, 1 - frac);
      rctx.strokeStyle = v.color ?? '#facc15';
      rctx.lineWidth = Math.max(1.5, 4 * (1 - frac));
      rctx.beginPath();
      rctx.arc(vx, vy, r, 0, Math.PI * 2);
      rctx.stroke();
      rctx.restore();
    } else if (v.kind === 'harpoon_chain' && v.targetPos) {
      const tx = wx(v.targetPos.x);
      const ty = wy(v.targetPos.y);
      const ang = Math.atan2(ty - vy, tx - vx);
      rctx.save();
      rctx.globalAlpha = Math.max(0, 1 - frac * 0.7);
      rctx.strokeStyle = '#94a3b8';
      rctx.lineWidth = 3;
      rctx.setLineDash([5, 3]);
      rctx.beginPath();
      rctx.moveTo(vx, vy);
      rctx.lineTo(tx, ty);
      rctx.stroke();
      rctx.restore();
      if (art.choppah.props) {
        drawGridCell(rctx, art.choppah.props, 4, 2, 3, 1, tx, ty, 32, 32, { angle: ang });
      }
    } else if (v.kind === 'lightning_bolt' && v.targetPos) {
      const tx = wx(v.targetPos.x);
      const ty = wy(v.targetPos.y);
      rctx.save();
      rctx.globalCompositeOperation = 'lighter';
      rctx.globalAlpha = 1 - frac;
      rctx.strokeStyle = '#38bdf8';
      rctx.lineWidth = 3;
      rctx.beginPath();
      rctx.moveTo(vx, vy);
      const mx = (vx + tx) * 0.5 + Math.sin(v.id * 9 + run.elapsed * 40) * 10;
      const my = (vy + ty) * 0.5 + Math.cos(v.id * 7 + run.elapsed * 40) * 10;
      rctx.lineTo(mx, my);
      rctx.lineTo(tx, ty);
      rctx.stroke();
      rctx.strokeStyle = '#e0f2fe';
      rctx.lineWidth = 1.2;
      rctx.stroke();
      rctx.restore();
    }
  }

  // 11. 2.5D Physics Pixel Particles (sparks, crimson arcs, embers, lightning, bouncing armor shards!)
  for (const p of run.particles) {
    const frac = 1 - p.age / Math.max(0.01, p.life);
    const px = Math.round(wx(p.x));
    const py = Math.round(wy(p.y) - p.z * 11);
    const sz = Math.max(
      1,
      Math.round(p.size * (p.kind === 'smoke' ? 1 + (1 - frac) : frac + 0.35)),
    );
    rctx.save();
    if (p.additive) rctx.globalCompositeOperation = 'lighter';
    rctx.globalAlpha = Math.max(0, Math.min(1, frac * 1.15));
    rctx.fillStyle = p.color;
    rctx.fillRect(px - Math.floor(sz / 2), py - Math.floor(sz / 2), sz, sz);
    rctx.restore();
  }

  // 12. Blit Retro Buffer Crisp Nearest-Neighbor to Screen Canvas!
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(retroBuf, 0, 0, rw, rh, 0, 0, vw, vh);

  // Subtle Heavy Metal screen-edge vignettes (Pink Parry Flash, Emerald God-Berserk, Crimson Armor Crack!)
  if (run.parryFlashTimer > 0) {
    ctx.fillStyle = `rgba(244, 114, 182, ${(run.parryFlashTimer * 0.45).toFixed(2)})`;
    ctx.fillRect(0, 0, vw, vh);
  } else if (isGod) {
    ctx.strokeStyle = `rgba(74, 222, 128, ${(0.55 + 0.25 * Math.sin(run.elapsed * 14)).toFixed(2)})`;
    ctx.lineWidth = 10;
    ctx.strokeRect(0, 0, vw, vh);
  }
  if (run.rankFlashTimer > 0) {
    ctx.fillStyle = `rgba(74, 222, 128, ${(run.rankFlashTimer * 0.22).toFixed(2)})`;
    ctx.fillRect(0, 0, vw, vh);
  }
  if (b.armorCrackTimer > 0) {
    ctx.strokeStyle = `rgba(239, 68, 68, ${(b.armorCrackTimer * 1.4).toFixed(2)})`;
    ctx.lineWidth = 14;
    ctx.strokeRect(0, 0, vw, vh);
  }

  // 13. Chunky Screen-Space Floating Arcade Callouts
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const v of run.vfx) {
    if (!v.text) continue;
    const frac = Math.min(1, v.age / Math.max(0.01, v.duration));
    const sx = (v.pos.x - leftWorld) * cam.tilePxOnScreen;
    const sy = (v.pos.y - topWorld) * cam.tilePxOnScreen - 22 - frac * 34;
    const isBanner = v.kind === 'rank_banner' || v.kind === 'comet_nova';
    ctx.font = isBanner
      ? '900 17px ui-monospace, SFMono-Regular, Menlo, monospace'
      : '900 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.globalAlpha = frac > 0.72 ? Math.max(0, (1 - frac) / 0.28) : 1;
    ctx.fillStyle = '#05060a';
    ctx.fillText(v.text, sx + 2, sy + 2);
    ctx.fillStyle = v.color ?? '#facc15';
    ctx.fillText(v.text, sx, sy);
  }
  ctx.globalAlpha = 1;

  // 14. Pulsing Edge Chevron Pointing to Drop-Choppah when offscreen!
  const choppahDist = Math.round(
    Math.hypot(run.dropChoppahPos.x - b.pos.x, run.dropChoppahPos.y - b.pos.y),
  );
  if (choppahDist > 8) {
    const dirAng = Math.atan2(run.dropChoppahPos.y - b.pos.y, run.dropChoppahPos.x - b.pos.x);
    const indX = Math.max(90, Math.min(vw - 90, vw * 0.5 + Math.cos(dirAng) * (vw * 0.36)));
    const indY = Math.max(76, Math.min(vh - 120, vh * 0.5 + Math.sin(dirAng) * (vh * 0.36)));
    ctx.fillStyle = 'rgba(7, 8, 14, 0.85)';
    ctx.fillRect(indX - 58, indY - 12, 116, 24);
    ctx.strokeStyle = run.bossDefeated ? '#4ade80' : '#facc15';
    ctx.lineWidth = 2;
    ctx.strokeRect(indX - 58, indY - 12, 116, 24);
    ctx.fillStyle = run.bossDefeated ? '#4ade80' : '#facc15';
    ctx.font = '900 11px ui-monospace, monospace';
    ctx.fillText(
      run.bossDefeated ? `▲ CHOPPAH ${choppahDist}m!` : `▲ CHOPPAH ${choppahDist}m`,
      indX,
      indY + 1,
    );
  }

  ctx.restore();
}
