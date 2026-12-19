/**
 * Gritty SC1-Era Retro Pixel-Art Canvas 2D Renderer for Space Orc Crusade.
 * Renders at 22 px/tile into a crisp retro buffer and blits nearest-neighbor
 * with 3 baked biomes, all 16 animated unit sheets, 10 baked structures/pads,
 * stepped Fog of War shroud, desktop drag-box, and interactive Fog-aware minimap.
 */
import { getBasePadSpec } from '../game/crusade_content';
import { FOG_EXPLORED, FOG_VISIBLE, getFogAt, isWorldVisible } from '../game/crusade_fog';
import { getCrusadeHero } from '../game/crusade_sim';
import type {
  CrusadeBasePad,
  CrusadeMap,
  CrusadeRunState,
  CrusadeSpellSlot,
  CrusadeUnit,
} from '../game/crusade_types';
import type { Vec2 } from '../game/mission_types';
import type { PaintedArtBank } from './art_bank';

const RETRO_TILE_PX = 22;

export interface CrusadeCamera {
  x: number;
  y: number;
  tilePxOnScreen: number;
  viewW: number;
  viewH: number;
}

export interface CrusadeUiOverlayState {
  readonly armedSpell: CrusadeSpellSlot | null;
  readonly armingRally: boolean;
  readonly armingAttackMove: boolean;
  readonly selectedPadId: number | null;
  readonly pointerWorld: Vec2 | null;
  readonly dragBoxScreen: { x0: number; y0: number; x1: number; y1: number } | null;
  readonly cameraFree: boolean;
}

export interface CrusadeMinimapRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

let retroBuf: HTMLCanvasElement | null = null;
let detectorMask: HTMLCanvasElement | null = null;
let fogBuf: HTMLCanvasElement | null = null;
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
  cam.tilePxOnScreen = viewW < 640 ? 34 : 44;

  const hero = getCrusadeHero(run);
  if (!cameraFree) {
    const focus = hero ? hero.pos : run.campPos;
    const k = Math.min(1, dt * 7);
    cam.x += (focus.x - cam.x) * k;
    cam.y += (focus.y - cam.y) * k;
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

export function worldToScreenCrusade(cam: CrusadeCamera, world: Vec2): Vec2 {
  return {
    x: cam.viewW * 0.5 + (world.x - cam.x) * cam.tilePxOnScreen,
    y: cam.viewH * 0.5 + (world.y - cam.y) * cam.tilePxOnScreen,
  };
}

export function getCrusadeMinimapRect(vw: number, map: CrusadeMap): CrusadeMinimapRect {
  const w = vw < 520 ? 78 : 114;
  const h = Math.round((w * map.height) / map.width);
  const x = vw - w - 8;
  const y = vw < 520 ? 84 : 74;
  return { x, y, w, h };
}

export function minimapScreenToWorld(
  rect: CrusadeMinimapRect,
  sx: number,
  sy: number,
  map: CrusadeMap,
): Vec2 | null {
  if (sx < rect.x - 4 || sx > rect.x + rect.w + 4 || sy < rect.y - 4 || sy > rect.y + rect.h + 4) {
    return null;
  }
  const fx = Math.max(0, Math.min(1, (sx - rect.x) / rect.w));
  const fy = Math.max(0, Math.min(1, (sy - rect.y) / rect.h));
  return { x: fx * map.width, y: fy * map.height };
}

function buildBiomeTerrain(run: CrusadeRunState, art: PaintedArtBank): HTMLCanvasElement {
  const key = `${run.missionId}:${run.biome}:${art.version}:${run.worldCycle?.barricadeBroken ? '1' : '0'}`;
  if (terrainCache?.key === key) return terrainCache.canvas;

  const mw = run.map.width;
  const mh = run.map.height;
  const c = document.createElement('canvas');
  c.width = mw * RETRO_TILE_PX;
  c.height = mh * RETRO_TILE_PX;
  const tctx = c.getContext('2d');
  if (!tctx) return c;
  tctx.imageSmoothingEnabled = false;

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
          tctx.fillStyle = 'rgba(34, 197, 94, 0.42)';
          tctx.fillRect(px, py, RETRO_TILE_PX, RETRO_TILE_PX);
        }
        continue;
      }

      if (tile === 'cliff' || tile === 'wall') {
        tctx.fillStyle = palette.cliff;
        tctx.fillRect(px, py, RETRO_TILE_PX, RETRO_TILE_PX);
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
        if (tile === 'road') {
          tctx.fillStyle =
            run.biome === 'void_crater'
              ? 'rgba(79, 70, 229, 0.24)'
              : run.biome === 'gilded_foundry'
                ? 'rgba(234, 179, 8, 0.12)'
                : 'rgba(217, 119, 6, 0.14)';
          tctx.fillRect(px, py, RETRO_TILE_PX, RETRO_TILE_PX);
        }
      } else {
        tctx.fillStyle = tile === 'road' ? palette.road : palette.ground;
        tctx.fillRect(px, py, RETRO_TILE_PX, RETRO_TILE_PX);
      }

      if ((hash & 15) === 0) {
        tctx.fillStyle = 'rgba(0,0,0,0.28)';
        tctx.fillRect(px + (hash % 14) + 3, py + ((hash >> 4) % 14) + 3, 3, 2);
      }
      if (tile === 'road' && (tx + ty) % 3 === 0) {
        tctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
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

function drawGridSpriteRotated(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  cols: number,
  rows: number,
  idx: number,
  cx: number,
  cy: number,
  w: number,
  h: number,
  angle: number,
  alpha = 1,
): void {
  if (!img) return;
  const total = cols * rows;
  const ci = Math.max(0, Math.min(total - 1, Math.floor(idx)));
  const fw = img.width / cols;
  const fh = img.height / rows;
  ctx.save();
  if (alpha < 0.99) ctx.globalAlpha = Math.max(0, alpha);
  ctx.translate(Math.round(cx), Math.round(cy));
  if (Math.abs(angle) > 0.001) ctx.rotate(angle);
  ctx.drawImage(
    img,
    (ci % cols) * fw,
    Math.floor(ci / cols) * fh,
    fw,
    fh,
    Math.round(-w * 0.5),
    Math.round(-h * 0.5),
    Math.round(w),
    Math.round(h),
  );
  ctx.restore();
}

function resolveUnitSheet(
  u: CrusadeUnit,
  art: PaintedArtBank,
): {
  readonly img: HTMLImageElement;
  readonly frames: number;
  readonly drawSize: number;
  readonly topDownRotate?: boolean;
} | null {
  const s = art.crusade.sheets;
  if (u.kind === 'megaboss' && s.megaboss) return { img: s.megaboss, frames: 4, drawSize: 46 };
  if (u.kind === 'kommando' && s.kommando) return { img: s.kommando, frames: 4, drawSize: 38 };
  if (u.kind === 'scrapmek' && s.scrapmek) return { img: s.scrapmek, frames: 4, drawSize: 38 };
  if (u.kind === 'choppa' && s.choppa) return { img: s.choppa, frames: 4, drawSize: 30 };
  if (u.kind === 'shoota' && s.shoota) return { img: s.shoota, frames: 4, drawSize: 30 };
  if (u.kind === 'burna' && s.burna) return { img: s.burna, frames: 4, drawSize: 30 };
  if (u.kind === 'buggy' && s.buggy)
    return { img: s.buggy, frames: 4, drawSize: 42, topDownRotate: true };
  if (u.kind === 'meganob' && s.meganob) return { img: s.meganob, frames: 4, drawSize: 38 };
  if (u.kind === 'battlewagon' && s.battlewagon)
    return { img: s.battlewagon, frames: 4, drawSize: 54, topDownRotate: true };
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

function resolveStructureSprite(
  kind: CrusadeUnit['kind'],
  art: PaintedArtBank,
): { readonly img: HTMLImageElement; readonly size: number } | null {
  const c = art.crusade;
  if (kind === 'war_camp_hq' && c.orcCamp) return { img: c.orcCamp, size: 88 };
  if (kind === 'bunker' && c.dirBunker) return { img: c.dirBunker, size: 58 };
  if (kind === 'sensor_turret' && c.dirSensor) return { img: c.dirSensor, size: 46 };
  if ((kind === 'fortress_hq' || kind === 'staging_base') && c.dirCitadel)
    return { img: c.dirCitadel, size: kind === 'fortress_hq' ? 96 : 78 };
  if (kind === 'outpost_hq' && c.dirBunker) return { img: c.dirBunker, size: 64 };
  if (kind === 'void_nest' && c.voidNest) return { img: c.voidNest, size: 66 };
  if (kind === 'infested_hut' && c.voidNest) return { img: c.voidNest, size: 50 };
  if (kind === 'coolant_spire') {
    const img = c.dirSensor ?? art.structures['factory'];
    if (img) return { img, size: 62 };
  }
  if (kind === 'reactor_core' && art.structures['factory'])
    return { img: art.structures['factory'], size: 68 };
  return null;
}

function drawBasePad(
  ctx: CanvasRenderingContext2D,
  pad: CrusadeBasePad,
  px: number,
  py: number,
  selected: boolean,
  time: number,
  art: PaintedArtBank,
): void {
  const x = Math.round(px);
  const y = Math.round(py);

  // Subtle Waaagh! Totem aura ring when operational
  if (pad.team === 'player' && pad.kind === 'waaagh_totem' && pad.buildProgress >= 1) {
    ctx.save();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(x, y, 4.2 * RETRO_TILE_PX, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Always draw socket base plate underneath
  const emptySprite = art.crusade.pads.empty;
  if (emptySprite) {
    ctx.save();
    if (pad.team !== 'player') ctx.globalAlpha = 0.5;
    ctx.drawImage(emptySprite, x - 24, y - 24, 48, 48);
    ctx.restore();
  } else {
    ctx.fillStyle = pad.team === 'player' ? '#334155' : '#1e293b';
    ctx.fillRect(x - 16, y - 16, 32, 32);
  }

  // Pulsing build-invite ring on empty player pads
  if (pad.team === 'player' && pad.kind === 'empty') {
    const pulse = 0.45 + 0.35 * Math.sin(time * 4 + pad.id);
    ctx.strokeStyle = selected ? '#facc15' : `rgba(250, 204, 21, ${pulse.toFixed(2)})`;
    ctx.lineWidth = selected ? 2 : 1;
    ctx.strokeRect(x - 19, y - 19, 38, 38);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(x - 4, y - 1, 8, 2);
    ctx.fillRect(x - 1, y - 4, 2, 8);
    return;
  }

  if (pad.kind === 'empty') return;

  const sprite = art.crusade.pads[pad.kind];
  const sz = pad.kind === 'mek_shop' ? 60 : pad.kind === 'boyz_hut' ? 56 : 52;
  ctx.save();
  if (pad.buildProgress < 1) {
    ctx.globalAlpha = 0.5 + 0.45 * pad.buildProgress;
  }
  if (sprite) {
    ctx.drawImage(sprite, x - sz / 2, y - sz * 0.62, sz, sz);
  } else {
    ctx.fillStyle = '#92400e';
    ctx.fillRect(x - 14, y - 14, 28, 28);
  }
  ctx.restore();

  if (selected) {
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 22, y - 22, 44, 44);
  }

  if (pad.buildProgress < 1) {
    drawMiniBar(ctx, x, y - sz * 0.56, 34, pad.buildProgress, 1, '#38bdf8');
  } else if (pad.hp < pad.maxHp) {
    drawMiniBar(ctx, x, y - sz * 0.56, 34, pad.hp, pad.maxHp, '#4ade80');
  } else {
    // Tiny operational nameplate
    ctx.fillStyle = 'rgba(5,7,10,0.7)';
    ctx.fillRect(x - 16, y + 17, 32, 7);
    ctx.fillStyle = '#facc15';
    ctx.font = '900 6px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(getBasePadSpec(pad.kind).shortName, x, y + 23);
  }
}

function drawRetroUnit(
  ctx: CanvasRenderingContext2D,
  u: CrusadeUnit,
  sx: number,
  sy: number,
  time: number,
  selected: boolean,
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

  // Selected unit ground ring
  if (selected && !u.isHero && u.team === 'player') {
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y + 4, Math.max(10, Math.round(u.radius * RETRO_TILE_PX * 0.9)), 0, Math.PI * 2);
    ctx.stroke();
  }

  // 0. Armored Multi-Car Scrap-Train (P2 Rail Convoy)
  if (u.kind === 'scrap_train') {
    const ux = Math.cos(u.heading);
    const uy = Math.sin(u.heading);
    ctx.save();
    for (let car = 2; car >= 0; car--) {
      const cx = Math.round(x - ux * car * 24);
      const cy = Math.round(y - uy * car * 24);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(u.heading);
      if (u.hitFlash > 0) ctx.filter = 'brightness(2.0)';
      ctx.fillStyle = '#090b10';
      ctx.fillRect(-13, -9, 26, 18);
      ctx.fillStyle = car === 0 ? '#991b1b' : '#475569';
      ctx.fillRect(-11, -7, 22, 14);
      ctx.fillStyle = car === 0 ? '#facc15' : '#94a3b8';
      ctx.fillRect(-8, -4, 16, 8);
      if (car === 0) {
        ctx.fillStyle = '#f97316';
        ctx.fillRect(6, -5, 6, 10);
      } else {
        ctx.fillStyle = '#eab308';
        ctx.fillRect(-4, -2, 8, 4);
      }
      ctx.restore();
    }
    ctx.restore();
    drawMiniBar(ctx, x, y - 16, 42, u.hp, u.maxHp, '#f97316');
    return;
  }

  // 1. Baked Animated Unit Sheet
  const sheet = resolveUnitSheet(u, art);
  if (sheet) {
    let frameIdx: number;
    if (sheet.frames === 2) {
      frameIdx =
        u.attackAnimTimer > 0 || (u.kind === 'recon_drone' && Math.floor(time * 4 + u.id) % 2 === 1)
          ? 1
          : 0;
    } else {
      if (u.attackAnimTimer > 0) {
        frameIdx = 3;
      } else if (u.walkAnimTimer > 0) {
        frameIdx = 1 + (Math.floor(u.walkCycleDist * 2.8) % 2);
      } else if (u.kind === 'buggy' || u.kind === 'battlewagon') {
        frameIdx = Math.floor(time * 5 + u.id) % 2;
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

    if (u.isHero) {
      ctx.strokeStyle = u.cloaked ? '#c084fc' : selected ? '#facc15' : '#ca8a04';
      ctx.lineWidth = selected ? 2.5 : 1.5;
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

    const footY =
      y + Math.round(u.radius * RETRO_TILE_PX * 0.55) + (u.kind === 'recon_drone' ? -6 + bob : 0);
    if (sheet.topDownRotate) {
      // Steep top-down vehicles pivot at center and snap to crisp 16-direction SC1 angles!
      const quantAngle = Math.round(u.heading / (Math.PI / 8)) * (Math.PI / 8);
      ctx.translate(x, y);
      ctx.rotate(quantAngle);
      if (u.hitFlash > 0) ctx.filter = 'brightness(2.2)';
      ctx.drawImage(sheet.img, frameIdx * fw, 0, fw, fh, -drawSz / 2, -drawSz / 2, drawSz, drawSz);
    } else {
      ctx.translate(x, footY);
      if (faceLeft) ctx.scale(-1, 1);
      if (u.hitFlash > 0) ctx.filter = 'brightness(2.2)';
      ctx.drawImage(sheet.img, frameIdx * fw, 0, fw, fh, -drawSz / 2, -drawSz + 2, drawSz, drawSz);
    }
    ctx.filter = 'none';
    ctx.restore();

    const barY = sheet.topDownRotate ? y - drawSz * 0.5 - 4 : footY - drawSz - 3;
    if (u.stunTimer > 0) {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(x - 5, barY - 2, 3, 2);
      ctx.fillRect(x + 2, barY - 2, 3, 2);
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
      u.kind === 'void_maw' ? 54 : u.isHero ? 28 : Math.max(14, Math.round(drawSz * 0.52));
    drawMiniBar(ctx, x, barY, barW, u.hp, u.maxHp, barColor, u.shield);
    return;
  }

  // 2. Baked Static Structure Sprite
  const struct = resolveStructureSprite(u.kind, art);
  if (struct) {
    ctx.save();
    if (u.hitFlash > 0) ctx.filter = 'brightness(1.9)';
    ctx.drawImage(
      struct.img,
      x - struct.size * 0.5,
      y - struct.size * 0.58,
      struct.size,
      struct.size,
    );
    ctx.filter = 'none';
    ctx.restore();

    if (u.empDisabledTimer > 0) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x - 16, y - 16, 32, 32);
    }
    if (u.hp < u.maxHp || u.team === 'enemy') {
      const barColor = u.team === 'player' ? '#4ade80' : '#ef4444';
      drawMiniBar(
        ctx,
        x,
        y - struct.size * 0.58 - 4,
        Math.min(54, struct.size * 0.65),
        u.hp,
        u.maxHp,
        barColor,
      );
    }
    return;
  }

  // 3. Minimal fallback glyph
  ctx.fillStyle = u.team === 'player' ? '#4ade80' : '#ef4444';
  ctx.fillRect(x - 8, y - 8, 16, 16);
  drawMiniBar(ctx, x, y - 12, 18, u.hp, u.maxHp, u.team === 'player' ? '#4ade80' : '#ef4444');
}

export function renderCrusadeFrame(
  ctx: CanvasRenderingContext2D,
  cam: CrusadeCamera,
  run: CrusadeRunState,
  art: PaintedArtBank,
  ui: CrusadeUiOverlayState,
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

  const leftWorld = cam.x - tilesX * 0.5;
  const topWorld = cam.y - tilesY * 0.5;
  const wx = (x: number): number => (x - leftWorld) * RETRO_TILE_PX;
  const wy = (y: number): number => (y - topWorld) * RETRO_TILE_PX;

  // 1. Baked Planetary Biome Terrain
  rctx.fillStyle = '#090b10';
  rctx.fillRect(0, 0, rw, rh);
  const terrain = buildBiomeTerrain(run, art);
  rctx.drawImage(
    terrain,
    Math.round(-leftWorld * RETRO_TILE_PX),
    Math.round(-topWorld * RETRO_TILE_PX),
  );

  // 2. Single-Layer Union Red Detector Rings (visible enemies only!)
  const detectors = run.units.filter(
    (u) =>
      u.team === 'enemy' &&
      u.hp > 0 &&
      u.detectRadius > 0 &&
      u.empDisabledTimer <= 0 &&
      isWorldVisible(run, u.pos),
  );
  if (detectors.length > 0) {
    detectorMask = ensureBuf(detectorMask, rw, rh);
    const dctx = detectorMask.getContext('2d');
    if (dctx) {
      dctx.clearRect(0, 0, rw, rh);
      dctx.fillStyle = '#ef4444';
      for (const d of detectors) {
        dctx.beginPath();
        dctx.arc(wx(d.pos.x), wy(d.pos.y), d.detectRadius * RETRO_TILE_PX, 0, Math.PI * 2);
        dctx.fill();
      }
      rctx.save();
      rctx.globalAlpha = 0.14;
      rctx.drawImage(detectorMask, 0, 0);
      rctx.restore();
      rctx.save();
      rctx.strokeStyle = 'rgba(248, 113, 113, 0.55)';
      rctx.lineWidth = 1;
      rctx.setLineDash([4, 3]);
      for (const d of detectors) {
        rctx.beginPath();
        rctx.arc(wx(d.pos.x), wy(d.pos.y), d.detectRadius * RETRO_TILE_PX, 0, Math.PI * 2);
        rctx.stroke();
      }
      rctx.restore();
    }
  }

  // 3. Scrap Nodes (Territory Control Points!)
  for (const n of run.scrapNodes) {
    const nx = Math.round(wx(n.pos.x));
    const ny = Math.round(wy(n.pos.y));
    const rad = Math.round(n.radius * RETRO_TILE_PX);
    const col = n.owner === 'player' ? '#4ade80' : n.owner === 'enemy' ? '#ef4444' : '#facc15';
    rctx.strokeStyle = col;
    rctx.lineWidth = 1.5;
    rctx.beginPath();
    rctx.arc(nx, ny, rad, 0, Math.PI * 2);
    rctx.stroke();

    // Capture progress arc
    if (Math.abs(n.captureProgress) > 0.02 && Math.abs(n.captureProgress) < 0.99) {
      rctx.strokeStyle = n.captureProgress > 0 ? '#4ade80' : '#ef4444';
      rctx.lineWidth = 3;
      rctx.beginPath();
      rctx.arc(
        nx,
        ny,
        rad - 3,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * Math.abs(n.captureProgress),
      );
      rctx.stroke();
    }

    if (art.crusade.scrapNode) {
      rctx.drawImage(art.crusade.scrapNode, nx - 26, ny - 28, 52, 52);
    } else {
      rctx.fillStyle = '#eab308';
      rctx.fillRect(nx - 10, ny - 10, 20, 20);
    }
    // Income & owner badge
    rctx.fillStyle = 'rgba(5,7,10,0.78)';
    rctx.fillRect(nx - 18, ny + 18, 36, 8);
    rctx.fillStyle = col;
    rctx.font = '900 7px ui-monospace, monospace';
    rctx.textAlign = 'center';
    rctx.fillText(`+${n.incomePerSec}⚙/s`, nx, ny + 25);
  }

  // 3b. P2 Rail Tracks (Da Great Scrap-Train Heist)
  if (run.convoySystem) {
    for (const track of run.convoySystem.tracks) {
      const p0 = track[0];
      const pEnd = track[track.length - 1];
      if (!p0 || !pEnd || track.length < 2) continue;
      const x0 = wx(p0.x);
      const x1 = wx(pEnd.x);
      const ty = wy(p0.y);
      rctx.fillStyle = '#292524';
      for (let rx = Math.round(x0); rx <= Math.round(x1); rx += 10) {
        rctx.fillRect(rx, Math.round(ty - 10), 4, 20);
      }
      rctx.fillStyle = '#94a3b8';
      rctx.fillRect(Math.round(x0), Math.round(ty - 7), Math.round(x1 - x0), 2);
      rctx.fillRect(Math.round(x0), Math.round(ty + 5), Math.round(x1 - x0), 2);
    }
  }

  // 3c. P3 Celestial Lock Shrines (Three Shrines of Gork)
  for (const s of run.lockShrines) {
    const sx = Math.round(wx(s.pos.x));
    const sy = Math.round(wy(s.pos.y));
    const rad = Math.round(s.radius * RETRO_TILE_PX);
    const col = s.owner === 'player' ? '#4ade80' : s.owner === 'enemy' ? '#ef4444' : '#38bdf8';
    rctx.save();
    rctx.fillStyle =
      s.owner === 'player'
        ? 'rgba(74, 222, 128, 0.14)'
        : s.owner === 'enemy'
          ? 'rgba(239, 68, 68, 0.14)'
          : 'rgba(56, 189, 248, 0.14)';
    rctx.beginPath();
    rctx.arc(sx, sy, rad, 0, Math.PI * 2);
    rctx.fill();
    rctx.strokeStyle = col;
    rctx.lineWidth = 2;
    rctx.beginPath();
    rctx.arc(sx, sy, rad, 0, Math.PI * 2);
    rctx.stroke();

    if (Math.abs(s.captureProgress) > 0.02 && Math.abs(s.captureProgress) < 0.99) {
      rctx.strokeStyle = s.captureProgress > 0 ? '#4ade80' : '#ef4444';
      rctx.lineWidth = 3.5;
      rctx.beginPath();
      rctx.arc(
        sx,
        sy,
        rad - 4,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * Math.abs(s.captureProgress),
      );
      rctx.stroke();
    }
    // Shrine altar glyph
    rctx.fillStyle = '#0b101b';
    rctx.fillRect(sx - 12, sy - 12, 24, 24);
    rctx.strokeStyle = col;
    rctx.lineWidth = 2;
    rctx.strokeRect(sx - 11, sy - 11, 22, 22);
    rctx.fillStyle = col;
    rctx.fillRect(sx - 5, sy - 5, 10, 10);
    rctx.fillStyle = 'rgba(5,7,10,0.82)';
    rctx.fillRect(sx - 34, sy + 16, 68, 9);
    rctx.fillStyle = col;
    rctx.font = '900 6.5px ui-monospace, monospace';
    rctx.textAlign = 'center';
    rctx.fillText(s.owner === 'player' ? 'LOCKED!' : 'SHRINE LOCK', sx, sy + 23);
    rctx.restore();
  }

  // 3d. P3 Diagonal Duel Tug-of-War Trench (Rak'Waaagh! Pit of Krump)
  if (run.duel) {
    const d = run.duel;
    const x0 = wx(d.startPos.x);
    const y0 = wy(d.startPos.y);
    const x1 = wx(d.endPos.x);
    const y1 = wy(d.endPos.y);
    const cx = x0 + (x1 - x0) * d.progress;
    const cy = y0 + (y1 - y0) * d.progress;

    rctx.save();
    // NW Loss Pit & SE Victory Pit
    rctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
    rctx.beginPath();
    rctx.arc(x0, y0, 26, 0, Math.PI * 2);
    rctx.fill();
    rctx.strokeStyle = '#ef4444';
    rctx.lineWidth = 2;
    rctx.stroke();

    rctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
    rctx.beginPath();
    rctx.arc(x1, y1, 26, 0, Math.PI * 2);
    rctx.fill();
    rctx.strokeStyle = '#facc15';
    rctx.lineWidth = 2;
    rctx.stroke();

    // Diagonal psionic duel beams
    rctx.strokeStyle = '#4ade80';
    rctx.lineWidth = 4;
    rctx.beginPath();
    rctx.moveTo(x0, y0);
    rctx.lineTo(cx, cy);
    rctx.stroke();

    rctx.strokeStyle = '#ef4444';
    rctx.lineWidth = 4;
    rctx.beginPath();
    rctx.moveTo(cx, cy);
    rctx.lineTo(x1, y1);
    rctx.stroke();

    // Live Push Zone Radius + Clashing War-God Avatar vs. Gilded Arch-Warden!
    const pRad = Math.round(d.pushRadius * RETRO_TILE_PX);
    rctx.strokeStyle =
      d.playerPower >= d.enemyPower ? 'rgba(74, 222, 128, 0.5)' : 'rgba(239, 68, 68, 0.5)';
    rctx.lineWidth = 1.5;
    rctx.setLineDash([5, 4]);
    rctx.beginPath();
    rctx.arc(cx, cy, pRad, 0, Math.PI * 2);
    rctx.stroke();
    rctx.setLineDash([]);

    const pulse = 14 + Math.sin(run.missionTime * 10) * 3;
    rctx.fillStyle = '#fef08a';
    rctx.beginPath();
    rctx.arc(cx, cy, pulse, 0, Math.PI * 2);
    rctx.fill();
    rctx.strokeStyle = '#f97316';
    rctx.lineWidth = 2.5;
    rctx.stroke();

    // Avatar (NW side of clash) & Arch-Warden (SE side of clash) — rendered with baked sheets!
    const avatarSheet = art.crusade.sheets.megaboss;
    const wardenSheet = art.crusade.sheets.shield_warden;
    const duelFrame = Math.floor(run.missionTime * 5) % 2 === 0 ? 3 : 0;
    if (avatarSheet) {
      const fw = avatarSheet.width / 4;
      const fh = avatarSheet.height;
      rctx.drawImage(
        avatarSheet,
        duelFrame * fw,
        0,
        fw,
        fh,
        Math.round(cx - 46),
        Math.round(cy - 44),
        50,
        50,
      );
    } else {
      rctx.fillStyle = '#16a34a';
      rctx.fillRect(Math.round(cx - 22), Math.round(cy - 18), 14, 14);
    }
    if (wardenSheet) {
      const fw = wardenSheet.width / 4;
      const fh = wardenSheet.height;
      rctx.save();
      rctx.translate(Math.round(cx + 22), Math.round(cy + 8));
      rctx.scale(-1, 1);
      rctx.drawImage(wardenSheet, duelFrame * fw, 0, fw, fh, -24, -24, 48, 48);
      rctx.restore();
    } else {
      rctx.fillStyle = '#dc2626';
      rctx.fillRect(Math.round(cx + 8), Math.round(cy + 4), 14, 14);
    }

    rctx.fillStyle = 'rgba(5,7,10,0.85)';
    rctx.fillRect(Math.round(cx - 34), Math.round(cy - 34), 68, 10);
    rctx.fillStyle = '#facc15';
    rctx.font = '900 7px ui-monospace, monospace';
    rctx.textAlign = 'center';
    rctx.fillText(`+${d.playerPower} vs -${d.enemyPower}`, cx, cy - 26);
    rctx.restore();
  }

  // 4. Outposts & Base Pads
  for (const o of run.outposts) {
    const ox = Math.round(wx(o.pos.x));
    const oy = Math.round(wy(o.pos.y));
    rctx.strokeStyle = o.captured ? 'rgba(74, 222, 128, 0.55)' : 'rgba(250, 204, 21, 0.35)';
    rctx.lineWidth = 1.5;
    rctx.beginPath();
    rctx.arc(ox, oy, o.radius * RETRO_TILE_PX, 0, Math.PI * 2);
    rctx.stroke();
    if (o.captured && art.crusade.orcOutpost) {
      rctx.drawImage(art.crusade.orcOutpost, ox - 32, oy - 36, 64, 64);
    }
  }

  for (const pad of run.basePads) {
    drawBasePad(
      rctx,
      pad,
      wx(pad.pos.x),
      wy(pad.pos.y),
      ui.selectedPadId === pad.id,
      run.totalTime,
      art,
    );
  }

  // 5. Orc Cages & Scrap Drops
  for (const c of run.cages) {
    if (c.freed || !isWorldVisible(run, c.pos)) continue;
    const cx = Math.round(wx(c.pos.x));
    const cy = Math.round(wy(c.pos.y));
    rctx.fillStyle = '#090b10';
    rctx.fillRect(cx - 14, cy - 14, 28, 26);
    rctx.fillStyle = '#334155';
    rctx.fillRect(cx - 12, cy - 12, 24, 22);
    rctx.fillStyle = '#4d8b31';
    rctx.fillRect(cx - 5, cy - 5, 10, 10);
    rctx.fillStyle = '#94a3b8';
    for (let bx = -10; bx <= 10; bx += 5) rctx.fillRect(cx + bx, cy - 12, 2, 22);
    drawMiniBar(rctx, cx, cy - 18, 24, c.hp, c.maxHp, '#facc15');
  }

  for (const s of run.scrapDrops) {
    if (!isWorldVisible(run, s.pos)) continue;
    const sx = Math.round(wx(s.pos.x));
    const sy = Math.round(wy(s.pos.y) + Math.sin(run.totalTime * 6 + s.id) * 1.5);
    rctx.fillStyle = '#090b10';
    rctx.fillRect(sx - 5, sy - 5, 10, 10);
    rctx.fillStyle = '#eab308';
    rctx.fillRect(sx - 4, sy - 4, 8, 8);
    rctx.fillStyle = '#fef08a';
    rctx.fillRect(sx - 2, sy - 2, 3, 3);
  }

  // 6. Rally Flag
  const rx = Math.round(wx(run.rallyPos.x));
  const ry = Math.round(wy(run.rallyPos.y));
  rctx.strokeStyle = run.bannerMode === 'charge' ? '#f97316' : '#facc15';
  rctx.lineWidth = 1.5;
  rctx.beginPath();
  rctx.arc(rx, ry, 10 + Math.sin(run.totalTime * 5) * 1.5, 0, Math.PI * 2);
  rctx.stroke();
  rctx.fillStyle = '#e2e8f0';
  rctx.fillRect(rx - 1, ry - 20, 2, 20);
  rctx.fillStyle = '#dc2626';
  rctx.fillRect(rx + 1, ry - 20, 11, 7);
  rctx.fillStyle = '#f8fafc';
  rctx.fillRect(rx + 3, ry - 18, 4, 3);

  // 7. Remembered Enemy Structures inside Explored Shroud
  for (const rec of run.rememberedEnemyStructures) {
    if (isWorldVisible(run, rec.pos)) continue;
    const st = resolveStructureSprite(rec.kind, art);
    if (st) {
      rctx.save();
      rctx.globalAlpha = 0.65;
      rctx.drawImage(
        st.img,
        Math.round(wx(rec.pos.x) - st.size * 0.5),
        Math.round(wy(rec.pos.y) - st.size * 0.58),
        st.size,
        st.size,
      );
      rctx.restore();
    }
  }

  // 8. Ground Telegraphs (Void-Maw AoEs & War-God Calldowns)
  for (const t of run.telegraphs) {
    if (t.team === 'enemy' && !isWorldVisible(run, t.pos)) continue;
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

  // 9. Armed Ability Cast-Range + Live AoE Reticle / Rally / Attack-Move Preview
  if (ui.armedSpell !== null) {
    const spec = run.heroClass.abilities[ui.armedSpell];
    const hero = getCrusadeHero(run);
    rctx.save();
    if (hero && spec && spec.range < 45) {
      const hx = wx(hero.pos.x);
      const hy = wy(hero.pos.y);
      rctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      rctx.setLineDash([5, 4]);
      rctx.lineWidth = 1.25;
      rctx.beginPath();
      rctx.arc(hx, hy, spec.range * RETRO_TILE_PX, 0, Math.PI * 2);
      rctx.stroke();
    }
    if (ui.pointerWorld && spec) {
      let txWorld = ui.pointerWorld.x;
      let tyWorld = ui.pointerWorld.y;
      if (hero && spec.range < 45) {
        const dx = txWorld - hero.pos.x;
        const dy = tyWorld - hero.pos.y;
        const d = Math.hypot(dx, dy);
        if (d > spec.range && d > 0.001) {
          txWorld = hero.pos.x + (dx / d) * spec.range;
          tyWorld = hero.pos.y + (dy / d) * spec.range;
        }
      }
      const px = wx(txWorld);
      const py = wy(tyWorld);
      const rad = Math.max(0.8, spec.radius) * RETRO_TILE_PX;
      rctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      rctx.strokeStyle = '#38bdf8';
      rctx.setLineDash([4, 3]);
      rctx.lineWidth = 1.5;
      rctx.beginPath();
      rctx.arc(px, py, rad, 0, Math.PI * 2);
      rctx.fill();
      rctx.stroke();
      rctx.setLineDash([]);
      rctx.fillStyle = '#e0f2fe';
      rctx.fillRect(Math.round(px) - 5, Math.round(py) - 1, 10, 2);
      rctx.fillRect(Math.round(px) - 1, Math.round(py) - 5, 2, 10);
    }
    rctx.restore();
  } else if ((ui.armingRally || ui.armingAttackMove) && ui.pointerWorld) {
    const px = wx(ui.pointerWorld.x);
    const py = wy(ui.pointerWorld.y);
    const rad = ui.armingRally ? 2.2 * RETRO_TILE_PX : 1.5 * RETRO_TILE_PX;
    rctx.save();
    rctx.strokeStyle = ui.armingAttackMove ? '#ef4444' : '#facc15';
    rctx.setLineDash([4, 3]);
    rctx.lineWidth = 1.5;
    rctx.beginPath();
    rctx.arc(px, py, rad, 0, Math.PI * 2);
    rctx.stroke();
    rctx.setLineDash([]);
    rctx.fillStyle = ui.armingAttackMove ? '#fca5a5' : '#fef08a';
    rctx.fillRect(Math.round(px) - 4, Math.round(py) - 1, 8, 2);
    rctx.fillRect(Math.round(px) - 1, Math.round(py) - 4, 2, 8);
    rctx.restore();
  }

  // 9b. Active Squad Focus-Target Lock Rings & Destination Ticks
  const selectedSet = new Set(run.selectedUnitIds);
  const lockedEnemyIds = new Set<number>();
  rctx.save();
  for (const u of run.units) {
    if (u.hp <= 0 || u.team !== 'player' || !selectedSet.has(u.id)) continue;
    if (u.attackTargetId !== null) lockedEnemyIds.add(u.attackTargetId);
    const orderDest = u.moveTarget ?? u.attackMoveTarget;
    if (orderDest) {
      const ox = Math.round(wx(orderDest.x));
      const oy = Math.round(wy(orderDest.y));
      rctx.fillStyle = u.moveTarget ? 'rgba(74, 222, 128, 0.7)' : 'rgba(239, 68, 68, 0.7)';
      rctx.fillRect(ox - 2, oy - 2, 4, 4);
    }
  }
  for (const eid of lockedEnemyIds) {
    const enemy = run.units.find((u) => u.id === eid && u.hp > 0 && isWorldVisible(run, u.pos));
    if (!enemy) continue;
    const ex = Math.round(wx(enemy.pos.x));
    const ey = Math.round(wy(enemy.pos.y) + 4);
    const er = Math.max(12, Math.round(enemy.radius * RETRO_TILE_PX * 1.15));
    const pulse = Math.round(Math.sin(run.totalTime * 10) * 1.5);
    rctx.strokeStyle = '#ef4444';
    rctx.lineWidth = 2;
    rctx.beginPath();
    rctx.arc(ex, ey, er + pulse, 0, Math.PI * 2);
    rctx.stroke();
  }
  rctx.restore();

  // 10. Y-Sorted Units & Structures (hide enemies outside live Fog vision; interpolate dash/leap arcs!)
  const sorted = [...run.units]
    .filter((u) => u.hp > 0 && (u.team === 'player' || isWorldVisible(run, u.pos)))
    .sort((a, b) => a.pos.y - b.pos.y);
  for (const u of sorted) {
    let drawX = wx(u.pos.x);
    let drawY = wy(u.pos.y);
    if (u.dashTimer && u.dashTimer > 0 && u.dashFrom && u.dashTo && u.dashDuration) {
      const t = 1 - Math.max(0, Math.min(1, u.dashTimer / Math.max(0.01, u.dashDuration)));
      drawX = wx(u.dashFrom.x + (u.dashTo.x - u.dashFrom.x) * t);
      drawY = wy(u.dashFrom.y + (u.dashTo.y - u.dashFrom.y) * t) - Math.sin(t * Math.PI) * 14;
    }
    drawRetroUnit(rctx, u, drawX, drawY, run.totalTime, selectedSet.has(u.id), art);
  }

  // 11. Sprite-Based Projectiles, Flamethrower Jets & Muzzle Flashes
  const projSheet = art.crusade.vfxProjectiles;
  const ringSheet = art.crusade.vfxRings;
  for (const p of run.projectiles) {
    if (p.team === 'enemy' && !isWorldVisible(run, p.pos)) continue;
    const fx = wx(p.from.x);
    const fy = wy(p.from.y);
    const px = wx(p.pos.x);
    const py = wy(p.pos.y);
    const tx = wx(p.targetPos.x);
    const ty = wy(p.targetPos.y);
    const ang = Math.atan2(ty - fy, tx - fx);

    // Muzzle flash sprite right at firing origin during initial frames!
    if (p.age < 0.13 && art.vfx.muzzleHit) {
      const mIdx = p.kind === 'zap' ? 1 : p.kind === 'snipe' ? 3 : 0;
      drawGridSpriteRotated(
        rctx,
        art.vfx.muzzleHit,
        2,
        2,
        mIdx,
        fx + Math.cos(ang) * 9,
        fy + Math.sin(ang) * 9,
        18,
        18,
        ang,
        1 - p.age / 0.13,
      );
    }

    if (p.kind === 'flame') {
      // Roaring 4-frame flamethrower jet flipbook stretched along fire direction!
      const jetLen = Math.max(22, Math.min(72, Math.hypot(px - fx, py - fy) + 18));
      const mx = fx + Math.cos(ang) * (jetLen * 0.55);
      const my = fy + Math.sin(ang) * (jetLen * 0.55);
      const frame = Math.floor(p.age * 16) % 4;
      drawGridSpriteRotated(rctx, art.vfx.flamethrower, 2, 2, frame, mx, my, jetLen, 22, ang, 0.96);
    } else if (p.kind === 'snipe') {
      // Razor-sharp Kommando purple sniper beam sprite!
      const beamLen = Math.max(24, Math.hypot(tx - fx, ty - fy));
      const mx = (fx + tx) * 0.5;
      const my = (fy + ty) * 0.5;
      const fade = Math.max(0, 1 - p.age / Math.max(0.01, p.maxAge));
      if (projSheet) {
        drawGridSpriteRotated(rctx, projSheet, 4, 2, 4, mx, my, beamLen, 14, ang, fade);
      }
      if (art.vfx.muzzleHit) {
        drawGridSpriteRotated(rctx, art.vfx.muzzleHit, 2, 2, 3, tx, ty, 22, 22, ang, fade);
      }
    } else if (projSheet) {
      // Crisp rotated pixel-art projectile sprite!
      let cellIdx = 0; // Orc Dakka golden tracer
      let pw = 20;
      let ph = 14;
      if (p.kind === 'lobba' || p.kind === 'shell') {
        cellIdx = 2;
        pw = p.kind === 'lobba' ? 28 : 24;
        ph = p.kind === 'lobba' ? 20 : 18;
        // Trailing smoke puff behind rockets/lobbas!
        if (art.vfx.smoke) {
          drawGridSpriteRotated(
            rctx,
            art.vfx.smoke,
            2,
            2,
            Math.floor(p.age * 12) % 4,
            px - Math.cos(ang) * 10,
            py - Math.sin(ang) * 10,
            14,
            14,
            0,
            0.65,
          );
        }
      } else if (p.kind === 'zap') {
        cellIdx = 3;
        pw = 24;
        ph = 14;
      } else if (p.kind === 'acid') {
        cellIdx = 5;
        pw = 22;
        ph = 16;
      } else if (p.team === 'enemy') {
        cellIdx = 1; // Directorate imperial crimson plasma bolt
        pw = 20;
        ph = 13;
      }
      drawGridSpriteRotated(rctx, projSheet, 4, 2, cellIdx, px, py, pw, ph, ang, 1);
    } else {
      rctx.fillStyle = p.color;
      rctx.fillRect(Math.round(px) - 2, Math.round(py) - 2, 5, 5);
    }
  }

  // 12. 100% Sprite-Based Pixel Combat VFX (Slashes, Explosions, Lightning, Shockwaves, Sparks!)
  for (const v of run.vfx) {
    const frac = Math.min(1, v.age / Math.max(0.01, v.duration));
    const vx = Math.round(wx(v.pos.x));
    const vy = Math.round(wy(v.pos.y));
    if (v.kind === 'meteor') {
      if (art.vfx.craters && frac > 0.25) {
        drawGridSpriteRotated(
          rctx,
          art.vfx.craters,
          2,
          2,
          1,
          vx,
          vy,
          (v.radius ?? 4) * RETRO_TILE_PX * 1.1,
          (v.radius ?? 4) * RETRO_TILE_PX * 0.9,
          0,
          (1 - frac) * 0.9,
        );
      }
      drawVfxFlipbook(
        rctx,
        art.vfx.nuke,
        4,
        2,
        frac * 8,
        vx,
        vy,
        (v.radius ?? 4) * RETRO_TILE_PX * 1.45,
      );
    } else if (v.kind === 'explosion') {
      if (art.vfx.craters && frac > 0.35) {
        drawGridSpriteRotated(
          rctx,
          art.vfx.craters,
          2,
          2,
          0,
          vx,
          vy,
          Math.max(20, (v.radius ?? 1.5) * RETRO_TILE_PX * 1.2),
          Math.max(16, (v.radius ?? 1.5) * RETRO_TILE_PX),
          0,
          (1 - frac) * 0.75,
        );
      }
      drawVfxFlipbook(
        rctx,
        art.vfx.explosion,
        4,
        2,
        frac * 8,
        vx,
        vy,
        Math.max(26, (v.radius ?? 1.5) * RETRO_TILE_PX * 1.65),
      );
    } else if (v.kind === 'scorch') {
      // Melee Choppa/Warden Slash Arc sprite OR ballistic hit-spark sprite!
      const fade = 1 - frac * 0.85;
      if (v.dir !== undefined && projSheet) {
        const slashIdx = v.team === 'enemy' ? 7 : 6;
        const sz = Math.max(20, (v.radius ?? 0.9) * RETRO_TILE_PX * (0.85 + frac * 0.35));
        drawGridSpriteRotated(rctx, projSheet, 4, 2, slashIdx, vx, vy, sz, sz, v.dir, fade);
      }
      if (art.vfx.muzzleHit) {
        const sparkSz = Math.max(14, (v.radius ?? 0.7) * RETRO_TILE_PX * (0.7 + frac * 0.5));
        drawGridSpriteRotated(
          rctx,
          art.vfx.muzzleHit,
          2,
          2,
          2,
          vx,
          vy,
          sparkSz,
          sparkSz,
          frac * 2,
          fade,
        );
      }
    } else if (v.kind === 'lightning' && v.targetPos) {
      const tx = wx(v.targetPos.x);
      const ty = wy(v.targetPos.y);
      const len = Math.max(20, Math.hypot(tx - vx, ty - vy));
      const ang = Math.atan2(ty - vy, tx - vx);
      if (projSheet) {
        drawGridSpriteRotated(
          rctx,
          projSheet,
          4,
          2,
          3,
          (vx + tx) * 0.5,
          (vy + ty) * 0.5,
          len,
          18,
          ang,
          1 - frac * 0.7,
        );
      }
      if (art.vfx.muzzleHit) {
        drawGridSpriteRotated(rctx, art.vfx.muzzleHit, 2, 2, 1, tx, ty, 20, 20, ang, 1 - frac);
      }
    } else if (v.kind === 'move_order' || v.kind === 'attack_order') {
      // Crisp shrinking RTS Move (green) / Attack-Move (red) ground chevron confirmation!
      const col = v.kind === 'attack_order' ? '#ef4444' : '#4ade80';
      const r = Math.max(4, Math.round((v.radius ?? 1.1) * RETRO_TILE_PX * (1 - frac * 0.72)));
      rctx.save();
      rctx.globalAlpha = Math.max(0, 1 - frac * 0.85);
      rctx.strokeStyle = col;
      rctx.lineWidth = 1.75;
      rctx.beginPath();
      rctx.arc(vx, vy, r, 0, Math.PI * 2);
      rctx.stroke();
      // 4 inward ticks
      rctx.fillStyle = col;
      rctx.fillRect(vx - r - 2, vy - 1, 4, 2);
      rctx.fillRect(vx + r - 2, vy - 1, 4, 2);
      rctx.fillRect(vx - 1, vy - r - 2, 2, 4);
      rctx.fillRect(vx - 1, vy + r - 2, 2, 4);
      rctx.restore();
    } else if (v.kind === 'flame_line' && v.targetPos) {
      // Piercing Hellion-style Burna Boy flame jet stretching from attacker to full line range!
      const tx = wx(v.targetPos.x);
      const ty = wy(v.targetPos.y);
      const len = Math.max(26, Math.hypot(tx - vx, ty - vy));
      const ang = Math.atan2(ty - vy, tx - vx);
      const mx = (vx + tx) * 0.5;
      const my = (vy + ty) * 0.5;
      const fade = Math.max(0, 1 - frac * 0.85);
      if (art.vfx.flamethrower) {
        const frame = Math.min(3, Math.floor(frac * 4));
        drawGridSpriteRotated(rctx, art.vfx.flamethrower, 2, 2, frame, mx, my, len, 22, ang, fade);
      } else {
        rctx.save();
        rctx.globalAlpha = fade;
        rctx.strokeStyle = '#f97316';
        rctx.lineWidth = 7;
        rctx.beginPath();
        rctx.moveTo(vx, vy);
        rctx.lineTo(tx, ty);
        rctx.stroke();
        rctx.strokeStyle = '#fef08a';
        rctx.lineWidth = 3;
        rctx.stroke();
        rctx.restore();
      }
    } else if (
      v.kind === 'emp' ||
      v.kind === 'waaagh' ||
      v.kind === 'heal' ||
      v.kind === 'drop_pod'
    ) {
      const ringIdx = v.kind === 'waaagh' ? 0 : v.kind === 'emp' ? 1 : v.kind === 'heal' ? 2 : 3;
      const sz = Math.max(24, (v.radius ?? 2.2) * RETRO_TILE_PX * (0.65 + frac * 1.35));
      if (ringSheet) {
        drawGridSpriteRotated(
          rctx,
          ringSheet,
          2,
          2,
          ringIdx,
          vx,
          vy,
          sz,
          sz,
          frac * 0.6,
          Math.max(0, 1 - frac * 0.9),
        );
      }
    }
  }

  // 13. Stepped Retro Fog of War Overlay!
  // 12b. P1 World-Cycle Atmospheric Tint (Night of da Void-Squigs / Cryo-Freeze!)
  if (run.worldCycle?.kind === 'day_night' && run.worldCycle.phase === 'night') {
    rctx.fillStyle = 'rgba(24, 8, 42, 0.34)';
    rctx.fillRect(0, 0, rw, rh);
  } else if (run.worldCycle?.kind === 'cryo_freeze' && run.worldCycle.phase === 'freeze') {
    rctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
    rctx.fillRect(0, 0, rw, rh);
    // Crisp cyan ice blocks over visible frozen Directorate units!
    rctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
    rctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    rctx.lineWidth = 1.5;
    for (const u of run.units) {
      if (u.team !== 'enemy' || u.hp <= 0 || !isWorldVisible(run, u.pos)) continue;
      const ux = Math.round(wx(u.pos.x));
      const uy = Math.round(wy(u.pos.y));
      const sz = Math.max(12, Math.round(u.radius * RETRO_TILE_PX * 1.1));
      rctx.fillRect(ux - sz, uy - sz, sz * 2, sz * 2);
      rctx.strokeRect(ux - sz, uy - sz, sz * 2, sz * 2);
    }
  }

  const mw = run.map.width;
  const mh = run.map.height;
  fogBuf = ensureBuf(fogBuf, mw, mh);
  const fctx = fogBuf.getContext('2d');
  if (fctx) {
    const imgData = fctx.createImageData(mw, mh);
    const d = imgData.data;
    for (let i = 0; i < mw * mh; i++) {
      const f = run.fog[i] ?? 0;
      const off = i * 4;
      if (f === FOG_VISIBLE) {
        d[off + 3] = 0;
      } else if (f === FOG_EXPLORED) {
        d[off] = 10;
        d[off + 1] = 14;
        d[off + 2] = 22;
        d[off + 3] = 142;
      } else {
        d[off] = 7;
        d[off + 1] = 9;
        d[off + 2] = 14;
        d[off + 3] = 248;
      }
    }
    fctx.putImageData(imgData, 0, 0);
    rctx.save();
    rctx.imageSmoothingEnabled = false;
    rctx.drawImage(
      fogBuf,
      0,
      0,
      mw,
      mh,
      Math.round(-leftWorld * RETRO_TILE_PX),
      Math.round(-topWorld * RETRO_TILE_PX),
      mw * RETRO_TILE_PX,
      mh * RETRO_TILE_PX,
    );
    rctx.restore();
  }

  // Blit retro buffer crisp nearest-neighbor to screen canvas!
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(retroBuf, 0, 0, rw, rh, 0, 0, vw, vh);

  // Desktop drag-box selection rectangle
  if (ui.dragBoxScreen) {
    const bx = Math.min(ui.dragBoxScreen.x0, ui.dragBoxScreen.x1);
    const by = Math.min(ui.dragBoxScreen.y0, ui.dragBoxScreen.y1);
    const bw = Math.abs(ui.dragBoxScreen.x1 - ui.dragBoxScreen.x0);
    const bh = Math.abs(ui.dragBoxScreen.y1 - ui.dragBoxScreen.y0);
    ctx.fillStyle = 'rgba(74, 222, 128, 0.14)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by, bw, bh);
  }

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

  // Interactive Fog-Aware Corner Minimap
  const mm = getCrusadeMinimapRect(vw, run.map);
  ctx.fillStyle = '#07090e';
  ctx.fillRect(mm.x - 2, mm.y - 2, mm.w + 4, mm.h + 4);
  ctx.strokeStyle = '#ca8a04';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(mm.x - 1.5, mm.y - 1.5, mm.w + 3, mm.h + 3);

  const mx = (x: number): number => mm.x + (x / mw) * mm.w;
  const my = (y: number): number => mm.y + (y / mh) * mm.h;

  // Draw explored terrain on minimap
  const tileW = mm.w / mw;
  const tileH = mm.h / mh;
  for (let ty = 0; ty < mh; ty += 2) {
    for (let tx = 0; tx < mw; tx += 2) {
      const f = getFogAt(run, tx, ty);
      if (f === 0) continue;
      const t = run.map.tiles[ty * mw + tx];
      ctx.fillStyle =
        t === 'chasm'
          ? '#7c2d12'
          : t === 'cliff' || t === 'wall'
            ? '#0f172a'
            : f === FOG_VISIBLE
              ? '#334155'
              : '#1e293b';
      ctx.fillRect(mm.x + tx * tileW, mm.y + ty * tileH, tileW * 2.1, tileH * 2.1);
    }
  }

  for (const n of run.scrapNodes) {
    ctx.fillStyle = n.owner === 'player' ? '#4ade80' : n.owner === 'enemy' ? '#f87171' : '#facc15';
    ctx.fillRect(mx(n.pos.x) - 2, my(n.pos.y) - 2, 4, 4);
  }
  for (const o of run.outposts) {
    ctx.fillStyle = o.captured ? '#22c55e' : '#eab308';
    ctx.fillRect(mx(o.pos.x) - 2, my(o.pos.y) - 2, 4, 4);
  }
  for (const s of run.lockShrines) {
    ctx.fillStyle = s.owner === 'player' ? '#4ade80' : s.owner === 'enemy' ? '#ef4444' : '#38bdf8';
    ctx.fillRect(mx(s.pos.x) - 3, my(s.pos.y) - 3, 6, 6);
  }
  if (run.duel) {
    const d = run.duel;
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(mx(d.startPos.x), my(d.startPos.y));
    ctx.lineTo(mx(d.endPos.x), my(d.endPos.y));
    ctx.stroke();
    const dx = d.startPos.x + (d.endPos.x - d.startPos.x) * d.progress;
    const dy = d.startPos.y + (d.endPos.y - d.startPos.y) * d.progress;
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(mx(dx) - 3, my(dy) - 3, 6, 6);
  }
  for (const u of run.units) {
    if (u.hp <= 0) continue;
    if (u.team === 'enemy' && u.kind !== 'scrap_train' && !isWorldVisible(run, u.pos)) continue;
    ctx.fillStyle = u.isHero
      ? '#fef08a'
      : u.team === 'player'
        ? '#4ade80'
        : u.kind === 'scrap_train'
          ? '#facc15'
          : u.kind === 'void_maw' ||
              u.kind === 'fortress_hq' ||
              u.kind === 'reactor_core' ||
              u.kind === 'staging_base' ||
              u.kind === 'coolant_spire' ||
              u.kind === 'infested_hut'
            ? '#f97316'
            : '#ef4444';
    const sz =
      u.isHero || u.isStructure || u.kind === 'void_maw' || u.kind === 'scrap_train' ? 4 : 2;
    ctx.fillRect(mx(u.pos.x) - sz / 2, my(u.pos.y) - sz / 2, sz, sz);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.72)';
  ctx.lineWidth = 1;
  ctx.strokeRect(mx(leftWorld), my(topWorld), (tilesX / mw) * mm.w, (tilesY / mh) * mm.h);
  ctx.restore();
}
