/**
 * Gritty SC1-Era Retro Pixel-Art Canvas 2D Renderer for Space Orc Crusade.
 * Renders at 22 px/tile into a crisp retro buffer and blits nearest-neighbor
 * so Vallejo/Norem/Kelly/Whelan/Brom structures, Void-Maw Boss, Orc Warband,
 * and Iron Directorate units share one cohesive retro pixel scale.
 */
import { getCrusadeHero } from '../game/crusade_sim';
import type { CrusadeRunState, CrusadeSpellSlot, CrusadeUnit } from '../game/crusade_types';
import type { Vec2 } from '../game/mission_types';
import type { PaintedArtBank } from './art_bank';

const RETRO_TILE_PX = 22;

export interface CrusadeCamera {
  x: number;
  y: number;
  /** Logical world tiles visible per CSS pixel scale (derived from viewport). */
  tilePxOnScreen: number;
  viewW: number;
  viewH: number;
}

export interface CrusadeUiOverlayState {
  readonly armedSpell: CrusadeSpellSlot | null;
  readonly armingRally: boolean;
  readonly pointerWorld: Vec2 | null;
  readonly cameraFree: boolean;
}

let retroBuf: HTMLCanvasElement | null = null;
let detectorMask: HTMLCanvasElement | null = null;
let terrainCache: { key: string; canvas: HTMLCanvasElement } | null = null;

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

export function createCrusadeCamera(run: CrusadeRunState): CrusadeCamera {
  const hero = getCrusadeHero(run);
  return {
    x: hero?.pos.x ?? run.campPos.x,
    y: hero?.pos.y ?? run.campPos.y,
    tilePxOnScreen: 34,
    viewW: 375,
    viewH: 812,
  };
}

export function updateCrusadeCamera(
  cam: CrusadeCamera,
  run: CrusadeRunState,
  viewW: number,
  viewH: number,
  cameraFree: boolean,
  dt: number,
): void {
  cam.viewW = viewW;
  cam.viewH = viewH;
  // Crisp zoomed retro pixel scale (~2× integer crunch on phone, ~2.2× on desktop)
  cam.tilePxOnScreen = viewW < 640 ? 34 : 44;

  const hero = getCrusadeHero(run);
  if (!cameraFree && hero) {
    const k = Math.min(1, dt * 7);
    cam.x += (hero.pos.x - cam.x) * k;
    cam.y += (hero.pos.y - cam.y) * k;
  }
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

export function screenToWorldCrusade(cam: CrusadeCamera, sx: number, sy: number): Vec2 {
  return {
    x: cam.x + (sx - cam.viewW * 0.5) / cam.tilePxOnScreen,
    y: cam.y + (sy - cam.viewH * 0.5) / cam.tilePxOnScreen,
  };
}

function buildBiomeTerrain(run: CrusadeRunState, art: PaintedArtBank): HTMLCanvasElement {
  const key = `${run.missionId}:${run.biome}:${art.version}`;
  if (terrainCache?.key === key) return terrainCache.canvas;

  const mw = run.map.width;
  const mh = run.map.height;
  const c = document.createElement('canvas');
  c.width = mw * RETRO_TILE_PX;
  c.height = mh * RETRO_TILE_PX;
  const tctx = c.getContext('2d');
  if (!tctx) return c;
  tctx.imageSmoothingEnabled = false;

  // Base biome fills inspired by Ken Kelly (Volcanic), Brom (Gilded Foundry), Whelan (Void Crater)
  const palette =
    run.biome === 'volcanic_scrap'
      ? {
          ground: '#2a221e',
          road: '#3a3430',
          cliff: '#191416',
          chasm: '#9a3412',
          accent: '#f97316',
        }
      : run.biome === 'gilded_foundry'
        ? {
            ground: '#222630',
            road: '#363b47',
            cliff: '#14171f',
            chasm: '#7c2d12',
            accent: '#eab308',
          }
        : {
            ground: '#1a1a2e',
            road: '#2b2945',
            cliff: '#100e1c',
            chasm: '#166534',
            accent: '#22c55e',
          };

  const texGround = run.biome === 'gilded_foundry' ? art.terrainSteel : art.terrainAsh;
  const texRoad = art.terrainSteel;
  const texChasm = art.terrainLava;

  for (let ty = 0; ty < mh; ty++) {
    for (let tx = 0; tx < mw; tx++) {
      const tile = run.map.tiles[ty * mw + tx];
      const px = tx * RETRO_TILE_PX;
      const py = ty * RETRO_TILE_PX;
      const hash = ((tx * 73856093) ^ (ty * 19349663)) >>> 0;

      if (tile === 'chasm') {
        if (texChasm) {
          const sx = (tx * RETRO_TILE_PX) % texChasm.width;
          const sy = (ty * RETRO_TILE_PX) % texChasm.height;
          tctx.drawImage(
            texChasm,
            sx,
            sy,
            RETRO_TILE_PX,
            RETRO_TILE_PX,
            px,
            py,
            RETRO_TILE_PX,
            RETRO_TILE_PX,
          );
        } else {
          tctx.fillStyle = palette.chasm;
          tctx.fillRect(px, py, RETRO_TILE_PX, RETRO_TILE_PX);
        }
        if (run.biome === 'void_crater') {
          tctx.fillStyle = 'rgba(34, 197, 94, 0.35)';
          tctx.fillRect(px, py, RETRO_TILE_PX, RETRO_TILE_PX);
        }
        continue;
      }

      if (tile === 'cliff' || tile === 'wall') {
        tctx.fillStyle = palette.cliff;
        tctx.fillRect(px, py, RETRO_TILE_PX, RETRO_TILE_PX);
        // Sculpted Brom dark-iron / crag bevel
        tctx.fillStyle = tile === 'wall' ? '#475569' : '#312b33';
        tctx.fillRect(px + 1, py + 1, RETRO_TILE_PX - 2, 5);
        tctx.fillStyle = '#090b10';
        tctx.fillRect(px, py + RETRO_TILE_PX - 4, RETRO_TILE_PX, 4);
        if ((hash & 7) === 0) {
          tctx.fillStyle = palette.accent;
          tctx.fillRect(px + 4, py + 8, 3, 2);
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
        // Subtle heavy-metal biome color grade
        tctx.fillStyle =
          run.biome === 'void_crater'
            ? tile === 'road'
              ? 'rgba(49, 46, 129, 0.32)'
              : 'rgba(30, 27, 75, 0.44)'
            : run.biome === 'gilded_foundry'
              ? tile === 'road'
                ? 'rgba(234, 179, 8, 0.08)'
                : 'rgba(15, 23, 42, 0.25)'
              : tile === 'road'
                ? 'rgba(180, 83, 9, 0.14)'
                : 'rgba(41, 20, 14, 0.26)';
        tctx.fillRect(px, py, RETRO_TILE_PX, RETRO_TILE_PX);
      } else {
        tctx.fillStyle = tile === 'road' ? palette.road : palette.ground;
        tctx.fillRect(px, py, RETRO_TILE_PX, RETRO_TILE_PX);
      }

      // Subtle gritty pebbles / rivets / grime pixels
      if ((hash & 15) === 0) {
        tctx.fillStyle = 'rgba(0,0,0,0.3)';
        tctx.fillRect(px + (hash % 14) + 3, py + ((hash >> 4) % 14) + 3, 3, 2);
      }
      if (tile === 'road' && (tx + ty) % 3 === 0) {
        tctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
        tctx.fillRect(px + 2, py + 2, RETRO_TILE_PX - 4, 1);
      }
    }
  }

  terrainCache = { key, canvas: c };
  return c;
}

function drawMiniBar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  w: number,
  hp: number,
  maxHp: number,
  color: string,
  shield = 0,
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
  if (shield > 0) {
    const sw = Math.max(2, Math.min(w, Math.round((shield / Math.max(1, maxHp)) * w)));
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(x, iy - 2, sw, 1);
  }
}

function drawVfxFlipbook(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  cols: number,
  rows: number,
  frameFloat: number,
  cx: number,
  cy: number,
  size: number,
): void {
  if (!img) return;
  const total = cols * rows;
  const idx = Math.max(0, Math.min(total - 1, Math.floor(frameFloat)));
  const fw = img.width / cols;
  const fh = img.height / rows;
  ctx.drawImage(
    img,
    (idx % cols) * fw,
    Math.floor(idx / cols) * fh,
    fw,
    fh,
    Math.round(cx - size * 0.5),
    Math.round(cy - size * 0.5),
    Math.round(size),
    Math.round(size),
  );
}

function resolveUnitSheet(
  u: CrusadeUnit,
  art: PaintedArtBank,
): { readonly img: HTMLImageElement; readonly frames: number; readonly drawSize: number } | null {
  const s = art.crusade.sheets;
  if (u.kind === 'megaboss' && s.megaboss) return { img: s.megaboss, frames: 4, drawSize: 46 };
  if (u.kind === 'kommando' && s.kommando) return { img: s.kommando, frames: 4, drawSize: 38 };
  if (u.kind === 'scrapmek' && s.scrapmek) return { img: s.scrapmek, frames: 4, drawSize: 38 };
  if (u.kind === 'choppa' && s.choppa) return { img: s.choppa, frames: 4, drawSize: 30 };
  if (u.kind === 'shoota' && s.shoota) return { img: s.shoota, frames: 4, drawSize: 30 };
  if (u.kind === 'burna' && s.burna) return { img: s.burna, frames: 4, drawSize: 30 };
  if (u.kind === 'buggy' && s.buggy) return { img: s.buggy, frames: 4, drawSize: 44 };
  if (u.kind === 'grot_turret' && s.grot_turret)
    return { img: s.grot_turret, frames: 2, drawSize: 32 };
  if (u.kind === 'tin_trooper' && s.tin_trooper)
    return { img: s.tin_trooper, frames: 4, drawSize: 28 };
  if (u.kind === 'shield_warden' && s.shield_warden)
    return { img: s.shield_warden, frames: 4, drawSize: 34 };
  if ((u.kind === 'siege_walker' || u.kind === 'hijacked_walker') && s.siege_walker)
    return { img: s.siege_walker, frames: 4, drawSize: 52 };
  if (u.kind === 'recon_drone' && s.recon_drone)
    return { img: s.recon_drone, frames: 2, drawSize: 28 };
  if (u.kind === 'void_brood' && s.void_brood)
    return { img: s.void_brood, frames: 4, drawSize: 30 };
  if (u.kind === 'void_maw' && s.void_maw) return { img: s.void_maw, frames: 4, drawSize: 84 };
  return null;
}

function drawRetroUnit(
  ctx: CanvasRenderingContext2D,
  u: CrusadeUnit,
  sx: number,
  sy: number,
  time: number,
  art: PaintedArtBank,
): void {
  const x = Math.round(sx);
  const y = Math.round(sy);
  const bob = u.isStructure ? 0 : Math.round(Math.sin(time * 9 + u.id) * 1);

  // Contact shadow
  ctx.fillStyle = 'rgba(4, 6, 10, 0.55)';
  const shadowR = Math.round(u.radius * RETRO_TILE_PX * 0.85);
  ctx.fillRect(
    x - shadowR,
    y + Math.round(shadowR * 0.35),
    shadowR * 2,
    Math.max(4, Math.round(shadowR * 0.6)),
  );

  // Use baked Vallejo/Brom SC1-era animated sprite sheet whenever loaded!
  const sheet = resolveUnitSheet(u, art);
  if (sheet) {
    let frameIdx: number;
    if (sheet.frames === 2) {
      // 2-frame drone/turret: alternate idle/hover or firing frame!
      frameIdx =
        u.attackAnimTimer > 0 || (u.kind === 'recon_drone' && Math.floor(time * 4 + u.id) % 2 === 1)
          ? 1
          : 0;
    } else {
      // 4-frame unit strip: [0]=idle, [1]=walk1, [2]=walk2, [3]=attack!
      if (u.attackAnimTimer > 0) {
        frameIdx = 3;
      } else if (u.walkAnimTimer > 0) {
        frameIdx = 1 + (Math.floor(u.walkCycleDist * 2.8) % 2);
      } else if (u.kind === 'buggy') {
        frameIdx = Math.floor(time * 6 + u.id) % 2;
      } else {
        frameIdx = 0;
      }
    }

    const fw = sheet.img.width / sheet.frames;
    const fh = sheet.img.height;
    const drawSz = sheet.drawSize;
    const faceLeft = Math.cos(u.heading) < -0.15;

    ctx.save();
    if (u.cloaked) ctx.globalAlpha = 0.48;

    // Ground tactical ring for Hero or Hijacked Walker!
    if (u.isHero) {
      ctx.strokeStyle = u.cloaked ? '#c084fc' : '#facc15';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y + 4, 15, 0, Math.PI * 2);
      ctx.stroke();
    } else if (u.kind === 'hijacked_walker') {
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y + 4, 19, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Blit crisp animated frame (bottom-center anchored on unit feet, mirrored when heading left!)
    const footY =
      y + Math.round(u.radius * RETRO_TILE_PX * 0.55) + (u.kind === 'recon_drone' ? -6 + bob : 0);
    ctx.translate(x, footY);
    if (faceLeft) ctx.scale(-1, 1);
    if (u.hitFlash > 0) {
      ctx.filter = 'brightness(2.2)';
    }
    ctx.drawImage(sheet.img, frameIdx * fw, 0, fw, fh, -drawSz / 2, -drawSz + 2, drawSz, drawSz);
    ctx.filter = 'none';
    ctx.restore();

    if (u.stunTimer > 0) {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(x - 5, footY - drawSz - 2, 3, 2);
      ctx.fillRect(x + 2, footY - drawSz - 2, 3, 2);
    }

    const barColor = u.isHero
      ? '#4ade80'
      : u.team === 'player'
        ? '#84cc16'
        : u.kind === 'void_maw'
          ? '#22c55e'
          : u.kind === 'void_brood'
            ? '#ec4899'
            : '#ef4444';
    const barW =
      u.kind === 'void_maw' ? 52 : u.isHero ? 28 : Math.max(14, Math.round(drawSz * 0.52));
    drawMiniBar(ctx, x, footY - drawSz - 3, barW, u.hp, u.maxHp, barColor, u.shield);
    return;
  }

  // Fallback static boss / structure sprites when sheets are still loading
  if (u.kind === 'void_maw' && art.crusade.voidMaw) {
    const sz = 84;
    ctx.drawImage(art.crusade.voidMaw, x - sz / 2, y - sz * 0.58 + bob, sz, sz);
    drawMiniBar(ctx, x, y - sz * 0.58 - 4, 48, u.hp, u.maxHp, '#22c55e');
    return;
  }

  if (u.isStructure) {
    let spr: HTMLImageElement | undefined;
    if (u.kind === 'fortress_hq') spr = art.structures['prison_hq'];
    else if (u.kind === 'bunker') spr = art.structures['bunker_enemy'];
    else if (u.kind === 'outpost_hq' || u.kind === 'reactor_core') spr = art.structures['factory'];

    if (spr) {
      const sz = Math.round(u.radius * RETRO_TILE_PX * 2.15);
      ctx.drawImage(spr, x - sz / 2, y - sz * 0.6, sz, sz);
      if (u.kind === 'reactor_core') {
        ctx.fillStyle = '#facc15';
        ctx.fillRect(x - 6, y - 10, 12, 6);
      }
    } else if (u.kind === 'sensor_turret' || u.kind === 'grot_turret') {
      const isOrc = u.kind === 'grot_turret';
      ctx.fillStyle = '#090b10';
      ctx.fillRect(x - 9, y - 9, 18, 18);
      ctx.fillStyle = isOrc ? '#b45309' : '#475569';
      ctx.fillRect(x - 7, y - 7, 14, 14);
      ctx.fillStyle = isOrc ? '#38bdf8' : u.empDisabledTimer > 0 ? '#60a5fa' : '#ef4444';
      ctx.fillRect(x - 3, y - 3, 6, 6);
    }
    if (u.empDisabledTimer > 0) {
      ctx.strokeStyle = '#38bdf8';
      ctx.strokeRect(x - 12, y - 12, 24, 24);
    }
    drawMiniBar(
      ctx,
      x,
      y - Math.round(u.radius * RETRO_TILE_PX) - 6,
      Math.max(20, Math.round(u.radius * 22)),
      u.hp,
      u.maxHp,
      u.team === 'player' ? '#4ade80' : '#ef4444',
    );
    return;
  }

  ctx.save();
  if (u.cloaked) {
    ctx.globalAlpha = 0.45;
  }

  const flash = u.hitFlash > 0;
  const px = (dx: number, dy: number, w: number, h: number, col: string): void => {
    ctx.fillStyle = flash ? '#ffffff' : col;
    ctx.fillRect(x + dx, y + dy + bob, w, h);
  };

  if (u.isHero) {
    // Bold golden War-God Hero selection ring + unmistakable sculpted SC1-era Space Orc Hero!
    ctx.strokeStyle = u.cloaked ? '#c084fc' : '#facc15';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y + 4, 15, 0, Math.PI * 2);
    ctx.stroke();

    // Boots & legs
    px(-7, 4, 5, 6, '#1c1917');
    px(2, 4, 5, 6, '#1c1917');
    px(-6, 0, 12, 5, '#44403c');
    // Broad Vallejo green muscular torso & arms
    px(-10, -9, 20, 11, '#090b10');
    px(-9, -8, 18, 9, '#3f7328');
    px(-7, -7, 14, 5, '#65a30d');
    px(-11, -5, 4, 9, '#4d8b31');
    px(7, -5, 4, 9, '#4d8b31');
    // Head + tusks
    px(-5, -16, 10, 8, '#090b10');
    px(-4, -15, 8, 6, '#65a30d');
    px(-3, -11, 2, 2, '#fef08a');
    px(1, -11, 2, 2, '#fef08a');

    if (u.kind === 'megaboss') {
      // Checkered pauldrons + spiked horned helmet + giant notched Choppa!
      px(-11, -11, 6, 6, '#f8fafc');
      px(-11, -11, 3, 3, '#111827');
      px(-8, -8, 3, 3, '#111827');
      px(5, -11, 6, 6, '#f8fafc');
      px(5, -11, 3, 3, '#111827');
      px(8, -8, 3, 3, '#111827');
      px(-5, -17, 10, 4, '#52525b');
      px(-8, -20, 3, 4, '#fde68a');
      px(5, -20, 3, 4, '#fde68a');
      px(9, -15, 6, 17, '#090b10');
      px(10, -14, 4, 15, '#cbd5e1');
      px(12, -13, 2, 12, '#f8fafc');
    } else if (u.kind === 'kommando') {
      // Badly-painted purple camo stripes + glowing crimson goggles + giant suppressed rifle!
      px(-8, -8, 16, 3, '#9333ea');
      px(-6, -3, 12, 2, '#a855f7');
      px(-4, -15, 8, 2, '#9333ea');
      px(-4, -14, 3, 3, '#ef4444');
      px(1, -14, 3, 3, '#ef4444');
      px(4, -7, 14, 4, '#090b10');
      px(5, -6, 12, 2, '#64748b');
      px(14, -7, 4, 4, '#94a3b8');
    } else {
      // Scrap-Mek iron welding mask + glowing brass goggles + sparking cyan Tesla blasta!
      px(-5, -17, 10, 7, '#475569');
      px(-4, -14, 8, 2, '#facc15');
      px(-9, -15, 4, 6, '#b45309');
      px(8, -14, 5, 11, '#090b10');
      px(9, -13, 3, 9, '#d97706');
      px(8, -16, 5, 4, '#38bdf8');
      px(9, -15, 3, 2, '#e0f2fe');
    }
    drawMiniBar(ctx, x, y - 24 + bob, 26, u.hp, u.maxHp, '#4ade80', u.shield);
  } else if (u.team === 'player') {
    // Sculpted SC1-era Space Orc Warband Unit (Choppa, Shoota, Burna, Buggy, Hijacked Walker)
    if (u.kind === 'buggy' || u.kind === 'hijacked_walker') {
      px(-13, -9, 5, 6, '#090b10');
      px(8, -9, 5, 6, '#090b10');
      px(-13, 3, 5, 6, '#090b10');
      px(8, 3, 5, 6, '#090b10');
      px(-11, -10, 22, 20, '#090b10');
      px(-10, -9, 20, 18, u.kind === 'buggy' ? '#b91c1c' : '#7e22ce');
      px(-8, -7, 16, 6, u.kind === 'buggy' ? '#ef4444' : '#a855f7');
      px(-8, 1, 16, 3, '#f8fafc');
      px(-8, 1, 4, 3, '#111827');
      px(0, 1, 4, 3, '#111827');
      px(-3, -4, 6, 5, '#65a30d');
      px(-2, -13, 4, 9, '#94a3b8');
      drawMiniBar(ctx, x, y - 17 + bob, 24, u.hp, u.maxHp, '#84cc16', u.shield);
    } else {
      // Muscular green Orc Boy (boots, broad shoulders, head + tusks, class weapon!)
      px(-5, 3, 4, 4, '#1c1917');
      px(1, 3, 4, 4, '#1c1917');
      px(-7, -7, 14, 11, '#090b10');
      px(-6, -6, 12, 9, '#3f7328');
      px(-5, -5, 10, 5, '#65a30d');
      px(-7, -6, 3, 4, '#57534e');
      px(4, -6, 3, 4, '#57534e');
      px(-4, -12, 8, 6, '#090b10');
      px(-3, -11, 6, 4, '#84cc16');
      px(-2, -8, 1, 1, '#fef08a');
      px(1, -8, 1, 1, '#fef08a');
      if (u.kind === 'choppa') {
        px(6, -11, 4, 11, '#090b10');
        px(7, -10, 2, 9, '#e2e8f0');
      } else if (u.kind === 'burna') {
        px(-7, -11, 4, 6, '#ea580c');
        px(5, -6, 6, 3, '#f97316');
        px(10, -7, 2, 4, '#fef08a');
      } else {
        px(4, -5, 8, 4, '#090b10');
        px(5, -4, 6, 2, '#facc15');
      }
      drawMiniBar(ctx, x, y - 16 + bob, 14, u.hp, u.maxHp, '#84cc16', u.shield);
    }
  } else {
    // Iron Directorate (spotless crimson + burnished gold) or Void Brood
    if (u.kind === 'siege_walker') {
      px(-14, -13, 28, 24, '#090b10');
      px(-12, -11, 24, 20, '#991b1b');
      px(-10, -9, 20, 8, '#dc2626');
      px(-8, -7, 16, 4, '#eab308');
      px(-4, -16, 8, 13, '#cbd5e1');
      drawMiniBar(ctx, x, y - 20 + bob, 28, u.hp, u.maxHp, '#ef4444');
    } else if (u.kind === 'recon_drone') {
      px(-8, -12, 16, 12, '#090b10');
      px(-6, -10, 12, 8, '#e2e8f0');
      px(-2, -7, 4, 3, u.empDisabledTimer > 0 ? '#38bdf8' : '#ef4444');
      drawMiniBar(ctx, x, y - 16 + bob, 16, u.hp, u.maxHp, '#f87171');
    } else if (u.kind === 'void_brood') {
      px(-7, -7, 14, 13, '#090b10');
      px(-5, -5, 10, 9, '#312e81');
      px(-3, -3, 6, 3, '#22c55e');
      drawMiniBar(ctx, x, y - 11 + bob, 14, u.hp, u.maxHp, '#ec4899');
    } else {
      const isWarden = u.kind === 'shield_warden';
      px(-4, 3, 3, 4, '#334155');
      px(1, 3, 3, 4, '#334155');
      px(isWarden ? -8 : -6, -8, isWarden ? 16 : 12, 12, '#090b10');
      px(isWarden ? -7 : -5, -7, isWarden ? 14 : 10, 10, '#b91c1c');
      px(-4, -12, 8, 5, '#090b10');
      px(-3, -11, 6, 3, '#eab308');
      px(-2, -10, 4, 1, '#38bdf8');
      if (isWarden) {
        px(-9, -6, 5, 11, '#e2e8f0');
        px(-8, -5, 3, 9, '#94a3b8');
      } else {
        px(4, -5, 6, 2, '#cbd5e1');
      }
      drawMiniBar(ctx, x, y - 15 + bob, isWarden ? 18 : 14, u.hp, u.maxHp, '#ef4444');
    }
  }

  if (u.stunTimer > 0) {
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(x - 4, y - 18 + bob, 3, 2);
    ctx.fillRect(x + 2, y - 18 + bob, 3, 2);
  }
  ctx.restore();
}

export function renderCrusadeFrame(
  ctx: CanvasRenderingContext2D,
  run: CrusadeRunState,
  cam: CrusadeCamera,
  ui: CrusadeUiOverlayState,
  art: PaintedArtBank,
): void {
  const vw = cam.viewW;
  const vh = cam.viewH;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const bw = Math.max(1, Math.round(vw * dpr));
  const bh = Math.max(1, Math.round(vh * dpr));
  if (ctx.canvas.width !== bw || ctx.canvas.height !== bh) {
    ctx.canvas.width = bw;
    ctx.canvas.height = bh;
  }

  // Retro buffer dimensions (1:1 with RETRO_TILE_PX!)
  const tilesX = vw / cam.tilePxOnScreen;
  const tilesY = vh / cam.tilePxOnScreen;
  const rw = Math.max(120, Math.ceil(tilesX * RETRO_TILE_PX));
  const rh = Math.max(160, Math.ceil(tilesY * RETRO_TILE_PX));
  retroBuf = ensureBuf(retroBuf, rw, rh);
  const rctx = retroBuf.getContext('2d');
  if (!rctx) return;
  rctx.imageSmoothingEnabled = false;

  const leftWorld = cam.x - tilesX * 0.5;
  const topWorld = cam.y - tilesY * 0.5;
  const wx = (x: number): number => (x - leftWorld) * RETRO_TILE_PX;
  const wy = (y: number): number => (y - topWorld) * RETRO_TILE_PX;

  // 1. Cached Heavy-Metal Biome Terrain
  rctx.fillStyle = '#090b10';
  rctx.fillRect(0, 0, rw, rh);
  const terrain = buildBiomeTerrain(run, art);
  rctx.drawImage(
    terrain,
    Math.round(-leftWorld * RETRO_TILE_PX),
    Math.round(-topWorld * RETRO_TILE_PX),
  );

  // 2. Non-Stacking Single-Layer Red Detector Union Wash (Sensor Turrets & Recon Drones)
  const detectors = run.units.filter((u) => u.team === 'enemy' && u.hp > 0 && u.detectRadius > 0);
  if (detectors.length > 0) {
    detectorMask = ensureBuf(detectorMask, rw, rh);
    const dctx = detectorMask.getContext('2d');
    if (dctx) {
      dctx.clearRect(0, 0, rw, rh);
      dctx.fillStyle = '#ef4444';
      for (const d of detectors) {
        if (d.empDisabledTimer > 0) continue;
        dctx.beginPath();
        dctx.arc(wx(d.pos.x), wy(d.pos.y), d.detectRadius * RETRO_TILE_PX, 0, Math.PI * 2);
        dctx.fill();
      }
      rctx.save();
      rctx.globalAlpha = 0.16;
      rctx.drawImage(detectorMask, 0, 0);
      rctx.restore();
    }
    for (const d of detectors) {
      rctx.save();
      rctx.strokeStyle = d.empDisabledTimer > 0 ? '#38bdf8' : 'rgba(239, 68, 68, 0.72)';
      rctx.setLineDash([4, 3]);
      rctx.lineWidth = 1;
      rctx.beginPath();
      rctx.arc(wx(d.pos.x), wy(d.pos.y), d.detectRadius * RETRO_TILE_PX, 0, Math.PI * 2);
      rctx.stroke();
      rctx.restore();
    }
  }

  // 3. Space Orc War-Camp & Outpost Shrines (Baked Brom-Iron Art!)
  const campX = Math.round(wx(run.campPos.x));
  const campY = Math.round(wy(run.campPos.y));
  if (art.crusade.orcCamp) {
    rctx.drawImage(art.crusade.orcCamp, campX - 46, campY - 52, 92, 92);
  } else {
    rctx.fillStyle = '#78350f';
    rctx.fillRect(campX - 24, campY - 24, 48, 48);
  }

  for (const o of run.outposts) {
    const ox = Math.round(wx(o.pos.x));
    const oy = Math.round(wy(o.pos.y));
    rctx.strokeStyle = o.captured ? 'rgba(74, 222, 128, 0.6)' : 'rgba(250, 204, 21, 0.45)';
    rctx.lineWidth = 1;
    rctx.beginPath();
    rctx.arc(ox, oy, o.radius * RETRO_TILE_PX, 0, Math.PI * 2);
    rctx.stroke();
    if (o.captured && art.crusade.orcOutpost) {
      rctx.drawImage(art.crusade.orcOutpost, ox - 33, oy - 44, 66, 66);
    }
  }

  // 4. Guarded Orc Cages & Glowing Scrap Drops
  for (const c of run.cages) {
    if (c.freed) continue;
    const cx = Math.round(wx(c.pos.x));
    const cy = Math.round(wy(c.pos.y));
    rctx.fillStyle = '#090b10';
    rctx.fillRect(cx - 14, cy - 14, 28, 26);
    rctx.fillStyle = '#334155';
    rctx.fillRect(cx - 12, cy - 12, 24, 22);
    rctx.fillStyle = '#4d8b31';
    rctx.fillRect(cx - 7, cy - 6, 14, 12);
    // Iron cage bars
    rctx.fillStyle = '#94a3b8';
    for (let bx = -10; bx <= 10; bx += 5) rctx.fillRect(cx + bx, cy - 12, 2, 22);
    drawMiniBar(rctx, cx, cy - 18, 24, c.hp, c.maxHp, '#facc15');
  }

  for (const s of run.scrapDrops) {
    const sx = Math.round(wx(s.pos.x));
    const sy = Math.round(wy(s.pos.y) + Math.sin(run.totalTime * 6 + s.id) * 1.5);
    rctx.fillStyle = '#090b10';
    rctx.fillRect(sx - 5, sy - 5, 10, 10);
    rctx.fillStyle = '#eab308';
    rctx.fillRect(sx - 4, sy - 4, 8, 8);
    rctx.fillStyle = '#fef08a';
    rctx.fillRect(sx - 2, sy - 2, 3, 3);
  }

  // 5. Warband Rally Flag (when in CHARGE / HOLD mode or actively placed!)
  if (run.bannerMode !== 'follow') {
    const rx = Math.round(wx(run.rallyPos.x));
    const ry = Math.round(wy(run.rallyPos.y));
    rctx.strokeStyle = run.bannerMode === 'charge' ? '#f97316' : '#38bdf8';
    rctx.lineWidth = 1.5;
    rctx.beginPath();
    rctx.arc(rx, ry, 14 + Math.sin(run.totalTime * 6) * 2, 0, Math.PI * 2);
    rctx.stroke();
    // Flag pole + checkered banner
    rctx.fillStyle = '#e2e8f0';
    rctx.fillRect(rx - 1, ry - 22, 2, 22);
    rctx.fillStyle = run.bannerMode === 'charge' ? '#dc2626' : '#0284c7';
    rctx.fillRect(rx + 1, ry - 22, 12, 8);
    rctx.fillStyle = '#f8fafc';
    rctx.fillRect(rx + 3, ry - 20, 4, 4);
  }

  // 6. Ground Telegraphs (Void-Maw Boss AoEs & War-God Calldowns!)
  for (const t of run.telegraphs) {
    const tx = wx(t.pos.x);
    const ty = wy(t.pos.y);
    const r = t.radius * RETRO_TILE_PX;
    const progress = 1 - Math.max(0, t.timer / Math.max(0.01, t.maxTimer));
    const col = t.team === 'player' ? '#facc15' : t.kind === 'boss_cone' ? '#4ade80' : '#ef4444';
    rctx.save();
    rctx.fillStyle =
      t.team === 'player'
        ? 'rgba(250, 204, 21, 0.22)'
        : t.kind === 'boss_cone'
          ? 'rgba(74, 222, 128, 0.28)'
          : 'rgba(239, 68, 68, 0.28)';
    rctx.strokeStyle = col;
    rctx.lineWidth = 2;
    rctx.beginPath();
    if (t.coneHalfAngle < Math.PI - 0.05) {
      rctx.moveTo(tx, ty);
      rctx.arc(tx, ty, r, t.dir - t.coneHalfAngle, t.dir + t.coneHalfAngle);
      rctx.closePath();
    } else {
      rctx.arc(tx, ty, r, 0, Math.PI * 2);
    }
    rctx.fill();
    rctx.stroke();
    // Inner converging timing fill
    rctx.beginPath();
    if (t.coneHalfAngle < Math.PI - 0.05) {
      rctx.moveTo(tx, ty);
      rctx.arc(tx, ty, r * progress, t.dir - t.coneHalfAngle, t.dir + t.coneHalfAngle);
      rctx.closePath();
    } else {
      rctx.arc(tx, ty, r * progress, 0, Math.PI * 2);
    }
    rctx.fill();
    rctx.restore();
  }

  // 7. Armed Ability / Rally Flag Preview Ring
  if ((ui.armedSpell !== null || ui.armingRally) && ui.pointerWorld) {
    const px = wx(ui.pointerWorld.x);
    const py = wy(ui.pointerWorld.y);
    const rad = ui.armingRally
      ? 2.2 * RETRO_TILE_PX
      : (ui.armedSpell !== null ? (run.heroClass.abilities[ui.armedSpell]?.radius ?? 2.5) : 2.5) *
        RETRO_TILE_PX;
    rctx.save();
    rctx.strokeStyle = ui.armingRally ? '#facc15' : '#38bdf8';
    rctx.setLineDash([4, 3]);
    rctx.lineWidth = 1.5;
    rctx.beginPath();
    rctx.arc(px, py, rad, 0, Math.PI * 2);
    rctx.stroke();
    rctx.restore();
  }

  // 8. Y-Sorted Units & Structures
  const sorted = [...run.units].filter((u) => u.hp > 0).sort((a, b) => a.pos.y - b.pos.y);
  for (const u of sorted) {
    drawRetroUnit(rctx, u, wx(u.pos.x), wy(u.pos.y), run.totalTime, art);
  }

  // 9. Projectiles
  for (const p of run.projectiles) {
    const px = Math.round(wx(p.pos.x));
    const py = Math.round(wy(p.pos.y));
    if (p.kind === 'snipe') {
      rctx.strokeStyle = '#d8b4fe';
      rctx.lineWidth = 2;
      rctx.beginPath();
      rctx.moveTo(wx(p.from.x), wy(p.from.y));
      rctx.lineTo(wx(p.targetPos.x), wy(p.targetPos.y));
      rctx.stroke();
    } else {
      rctx.fillStyle = p.color;
      rctx.fillRect(px - 2, py - 2, 5, 5);
      rctx.fillStyle = '#ffffff';
      rctx.fillRect(px - 1, py - 1, 2, 2);
    }
  }

  // 10. Pixelated Combat VFX
  for (const v of run.vfx) {
    const frac = Math.min(1, v.age / Math.max(0.01, v.duration));
    const vx = Math.round(wx(v.pos.x));
    const vy = Math.round(wy(v.pos.y));
    if (v.kind === 'meteor') {
      drawVfxFlipbook(
        rctx,
        art.vfx.nuke,
        4,
        2,
        frac * 8,
        vx,
        vy,
        (v.radius ?? 4) * RETRO_TILE_PX * 1.4,
      );
    } else if (v.kind === 'explosion') {
      drawVfxFlipbook(
        rctx,
        art.vfx.explosion,
        4,
        2,
        frac * 8,
        vx,
        vy,
        Math.max(24, (v.radius ?? 1.5) * RETRO_TILE_PX * 1.6),
      );
    } else if (v.kind === 'lightning' && v.targetPos) {
      rctx.strokeStyle = '#38bdf8';
      rctx.lineWidth = 2;
      rctx.beginPath();
      rctx.moveTo(vx, vy);
      rctx.lineTo((vx + wx(v.targetPos.x)) * 0.5 + 4, (vy + wy(v.targetPos.y)) * 0.5 - 4);
      rctx.lineTo(wx(v.targetPos.x), wy(v.targetPos.y));
      rctx.stroke();
    } else if (
      v.kind === 'emp' ||
      v.kind === 'waaagh' ||
      v.kind === 'heal' ||
      v.kind === 'drop_pod'
    ) {
      rctx.strokeStyle = v.color ?? '#facc15';
      rctx.lineWidth = 2;
      rctx.beginPath();
      rctx.arc(
        vx,
        vy,
        Math.max(6, (v.radius ?? 2) * RETRO_TILE_PX * (0.3 + frac * 0.8)),
        0,
        Math.PI * 2,
      );
      rctx.stroke();
    }
  }

  // Blit retro buffer crisp nearest-neighbor to screen canvas!
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(retroBuf, 0, 0, rw, rh, 0, 0, vw, vh);

  // Crisp pixel floating combat callouts in screen space
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 12px ui-monospace, SFMono-Regular, Menlo, monospace';
  for (const v of run.vfx) {
    if (!v.text) continue;
    const frac = Math.min(1, v.age / Math.max(0.01, v.duration));
    const sx = (v.pos.x - leftWorld) * cam.tilePxOnScreen;
    const sy = (v.pos.y - topWorld) * cam.tilePxOnScreen - 16 - frac * 26;
    ctx.globalAlpha = frac > 0.7 ? Math.max(0, (1 - frac) / 0.3) : 1;
    ctx.fillStyle = '#05070a';
    ctx.fillText(v.text, sx + 1.5, sy + 1.5);
    ctx.fillStyle = v.color ?? '#facc15';
    ctx.fillText(v.text, sx, sy);
  }
  ctx.globalAlpha = 1;

  // Compact Corner Tactical Minimap (top-right below HUD bar!)
  const mmW = vw < 520 ? 74 : 108;
  const mmH = Math.round((mmW * run.map.height) / run.map.width);
  const mmX = vw - mmW - 8;
  const mmY = vw < 520 ? 84 : 74;
  ctx.fillStyle = 'rgba(9, 11, 16, 0.86)';
  ctx.fillRect(mmX - 2, mmY - 2, mmW + 4, mmH + 4);
  ctx.strokeStyle = '#ca8a04';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(mmX - 1.5, mmY - 1.5, mmW + 3, mmH + 3);

  const mx = (x: number): number => mmX + (x / run.map.width) * mmW;
  const my = (y: number): number => mmY + (y / run.map.height) * mmH;
  for (const o of run.outposts) {
    ctx.fillStyle = o.captured ? '#4ade80' : '#facc15';
    ctx.fillRect(mx(o.pos.x) - 2, my(o.pos.y) - 2, 4, 4);
  }
  for (const u of run.units) {
    if (u.hp <= 0) continue;
    ctx.fillStyle = u.isHero
      ? '#fef08a'
      : u.team === 'player'
        ? '#4ade80'
        : u.kind === 'void_maw' || u.kind === 'fortress_hq' || u.kind === 'reactor_core'
          ? '#f97316'
          : '#ef4444';
    const sz = u.isHero || u.kind === 'void_maw' || u.kind === 'fortress_hq' ? 4 : 2;
    ctx.fillRect(mx(u.pos.x) - sz / 2, my(u.pos.y) - sz / 2, sz, sz);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1;
  ctx.strokeRect(
    mx(leftWorld),
    my(topWorld),
    (tilesX / run.map.width) * mmW,
    (tilesY / run.map.height) * mmH,
  );

  ctx.restore();
}
