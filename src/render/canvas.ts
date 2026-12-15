/**
 * Retro Pixel Canvas 2D Renderer for BREACH BOYZ.
 * - Cached offscreen destructible terrain bitmap with dirty-rect repainting (60fps mobile)
 * - Heavy-metal Bayer-dithered parallax sky backdrops
 * - Side-view 4-frame pixel sprites & contraptions
 * - 100% sprite-based projectiles, slashes, flames & explosions
 * - Auto 0.25x Bullet-Time overlay: vignette, 36px War-God snap halo & dotted trajectory arc
 */
import { clearDirty } from '../game/terrain_grid';
import {
  MAT_AIR,
  MAT_GLASS,
  MAT_LAVA,
  MAT_REINFORCED,
  MAT_RUBBLE,
  MAT_SOFT,
  MAT_STEEL,
  type GameState,
  type OrcEntity,
  type TerrainMat,
  type TierTheme,
  type ToyId,
} from '../game/types';
import type { BreachArtBank } from './art_bank';

export interface CameraState {
  x: number; // world center X
  y: number; // world center Y
  zoomOverview: boolean;
  scale: number; // computed CSS px per world px
  viewW: number; // CSS viewport width
  viewH: number; // CSS viewport height
}

export interface AimPreview {
  toy: ToyId;
  active: boolean;
  bulletTime: boolean;
  orcId?: number | undefined;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  points: Array<{ x: number; y: number }>;
  radius?: number | undefined;
}

export interface BreachRenderer {
  resize(cssW: number, cssH: number, dpr: number): void;
  screenToWorld(
    sx: number,
    sy: number,
    state: GameState,
    cam: CameraState,
  ): { wx: number; wy: number };
  clampCamera(state: GameState, cam: CameraState): void;
  render(state: GameState, cam: CameraState, aim: AimPreview | null): void;
  invalidateTerrain(): void;
}

interface TexturePixels {
  w: number;
  h: number;
  data: Uint8ClampedArray;
}

function extractTexturePixels(img: HTMLImageElement | null): TexturePixels | null {
  if (!img || !img.complete || img.naturalWidth <= 0) return null;
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0);
  const id = ctx.getImageData(0, 0, c.width, c.height);
  return { w: c.width, h: c.height, data: id.data };
}

export function createBreachRenderer(
  canvas: HTMLCanvasElement,
  art: BreachArtBank,
): BreachRenderer {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context');
  }

  let cssW = 375;
  let cssH = 812;
  let dpr = 1;

  // Offscreen cached destructible terrain layer
  let terrainCanvas: HTMLCanvasElement | null = null;
  let terrainCtx: CanvasRenderingContext2D | null = null;
  let terrainImgData: ImageData | null = null;
  let cachedStageId = -1;
  let cachedTheme: TierTheme | null = null;
  let cachedTexReady = false;

  // Cached biome texture pixel buffers
  const texCache: Partial<Record<'volcanic' | 'foundry' | 'void' | 'lava', TexturePixels>> = {};

  const ensureTextures = (): void => {
    if (!texCache.volcanic && art.biomeVolcanic) {
      const px = extractTexturePixels(art.biomeVolcanic);
      if (px) texCache.volcanic = px;
    }
    if (!texCache.foundry && art.biomeFoundry) {
      const px = extractTexturePixels(art.biomeFoundry);
      if (px) texCache.foundry = px;
    }
    if (!texCache.void && art.biomeVoid) {
      const px = extractTexturePixels(art.biomeVoid);
      if (px) texCache.void = px;
    }
    if (!texCache.lava && art.terrainLava) {
      const px = extractTexturePixels(art.terrainLava);
      if (px) texCache.lava = px;
    }
  };

  const themeTexKey = (theme: TierTheme): 'volcanic' | 'foundry' | 'void' => {
    if (theme === 'foundry' || theme === 'citadel') return 'foundry';
    if (theme === 'void_maw') return 'void';
    return 'volcanic';
  };

  const paintTerrainRect = (
    state: GameState,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
  ): void => {
    if (!terrainCtx || !terrainImgData) return;
    const { terrain, stage } = state;
    const w = terrain.width;
    const h = terrain.height;
    const cells = terrain.cells;
    const out = terrainImgData.data;

    const biomeTex = texCache[themeTexKey(stage.theme)] ?? null;
    const lavaTex = texCache.lava ?? null;

    const cx0 = Math.max(0, x0);
    const cy0 = Math.max(0, y0);
    const cx1 = Math.min(w - 1, x1);
    const cy1 = Math.min(h - 1, y1);

    for (let py = cy0; py <= cy1; py++) {
      const row = py * w;
      for (let px = cx0; px <= cx1; px++) {
        const mat = cells[row + px] as TerrainMat;
        const oi = (row + px) * 4;
        if (mat === MAT_AIR) {
          out[oi] = 0;
          out[oi + 1] = 0;
          out[oi + 2] = 0;
          out[oi + 3] = 0;
          continue;
        }

        const topAir = py > 0 && cells[(py - 1) * w + px] === MAT_AIR;
        const botAir = py < h - 1 && cells[(py + 1) * w + px] === MAT_AIR;
        const leftAir = px > 0 && cells[row + px - 1] === MAT_AIR;
        const rightAir = px < w - 1 && cells[row + px + 1] === MAT_AIR;
        const isEdge = topAir || botAir || leftAir || rightAir;

        let r = 90;
        let g = 70;
        let b = 60;
        let a = 255;

        if (mat === MAT_SOFT) {
          if (biomeTex) {
            const ti = ((py % biomeTex.h) * biomeTex.w + (px % biomeTex.w)) * 4;
            r = biomeTex.data[ti] ?? 100;
            g = biomeTex.data[ti + 1] ?? 76;
            b = biomeTex.data[ti + 2] ?? 58;
            if (stage.theme === 'citadel') {
              r = Math.min(255, Math.round(r * 1.05 + 16));
              g = Math.round(g * 0.88);
              b = Math.round(b * 0.92);
            }
          } else {
            const n = ((px * 17 + py * 31) & 15) - 8;
            r = 108 + n;
            g = 72 + n;
            b = 54 + n;
          }
          if (topAir) {
            r = Math.min(255, r + 42);
            g = Math.min(255, g + 34);
            b = Math.min(255, b + 22);
          } else if (isEdge) {
            r = Math.max(12, Math.round(r * 0.48));
            g = Math.max(12, Math.round(g * 0.48));
            b = Math.max(14, Math.round(b * 0.52));
          }
        } else if (mat === MAT_REINFORCED) {
          // Riveted dark Brom-iron armor plates
          const seam = px % 14 === 0 || py % 14 === 0;
          const rivet = px % 14 === 3 && py % 14 === 3;
          r = seam ? 34 : rivet ? 142 : 76;
          g = seam ? 38 : rivet ? 148 : 82;
          b = seam ? 48 : rivet ? 160 : 94;
          if (topAir) {
            r += 32;
            g += 34;
            b += 38;
          } else if (isEdge) {
            r = 20;
            g = 22;
            b = 28;
          }
        } else if (mat === MAT_STEEL) {
          // Indestructible hazard-striped iron structural beam!
          const stripe = ((px + py) >> 3) & 1;
          const border = topAir || botAir || leftAir || rightAir;
          if (border) {
            r = 18;
            g = 19;
            b = 26;
          } else if (py % 10 < 3 && stripe === 0) {
            r = 188;
            g = 138;
            b = 34;
          } else {
            const grain = (px ^ py) & 3;
            r = 46 + grain * 4;
            g = 50 + grain * 4;
            b = 60 + grain * 4;
          }
        } else if (mat === MAT_GLASS) {
          // Translucent breakable skylight dome!
          const diag = (px + py) % 9 === 0;
          if (isEdge) {
            r = 188;
            g = 248;
            b = 255;
            a = 230;
          } else if (diag) {
            r = 160;
            g = 236;
            b = 255;
            a = 175;
          } else {
            r = 76;
            g = 184;
            b = 220;
            a = 128;
          }
        } else if (mat === MAT_LAVA) {
          if (lavaTex) {
            const ti = ((py % lavaTex.h) * lavaTex.w + (px % lavaTex.w)) * 4;
            r = Math.min(255, (lavaTex.data[ti] ?? 220) + 25);
            g = lavaTex.data[ti + 1] ?? 95;
            b = lavaTex.data[ti + 2] ?? 25;
            if (stage.theme === 'void_maw') {
              // Toxic emerald-acid reef!
              const tmp = r;
              r = Math.round(g * 0.65);
              g = Math.min(255, tmp);
              b = Math.min(255, Math.round(b * 1.4 + 40));
            }
          } else {
            r = stage.theme === 'void_maw' ? 54 : 235;
            g = stage.theme === 'void_maw' ? 230 : 96;
            b = stage.theme === 'void_maw' ? 98 : 24;
          }
          if (topAir) {
            r = stage.theme === 'void_maw' ? 165 : 255;
            g = stage.theme === 'void_maw' ? 255 : 220;
            b = stage.theme === 'void_maw' ? 140 : 95;
          }
        } else if (mat === MAT_RUBBLE) {
          // Poured rusted scrap-buggy rubble ramp & cooled slag crust
          const hash = ((px * 37 + py * 53) & 31) - 16;
          const glint = (px * 11 + py * 19) % 23 === 0;
          r = glint ? 210 : Math.max(40, Math.min(220, 148 + hash));
          g = glint ? 142 : Math.max(30, Math.min(180, 92 + Math.round(hash * 0.7)));
          b = glint ? 88 : Math.max(24, Math.min(130, 56 + Math.round(hash * 0.5)));
          if (topAir) {
            r = Math.min(255, r + 35);
            g = Math.min(255, g + 26);
          } else if (isEdge) {
            r = Math.round(r * 0.52);
            g = Math.round(g * 0.52);
            b = Math.round(b * 0.52);
          }
        }

        out[oi] = r;
        out[oi + 1] = g;
        out[oi + 2] = b;
        out[oi + 3] = a;
      }
    }

    terrainCtx.putImageData(terrainImgData, 0, 0, cx0, cy0, cx1 - cx0 + 1, cy1 - cy0 + 1);
  };

  const syncTerrainCanvas = (state: GameState): void => {
    ensureTextures();
    const { terrain, stage } = state;
    const texReady = Boolean(texCache[themeTexKey(stage.theme)]);

    if (
      !terrainCanvas ||
      terrainCanvas.width !== terrain.width ||
      terrainCanvas.height !== terrain.height ||
      cachedStageId !== stage.id ||
      cachedTheme !== stage.theme ||
      (!cachedTexReady && texReady)
    ) {
      terrainCanvas = document.createElement('canvas');
      terrainCanvas.width = terrain.width;
      terrainCanvas.height = terrain.height;
      terrainCtx = terrainCanvas.getContext('2d');
      if (terrainCtx) {
        terrainImgData = terrainCtx.createImageData(terrain.width, terrain.height);
        paintTerrainRect(state, 0, 0, terrain.width - 1, terrain.height - 1);
      }
      cachedStageId = stage.id;
      cachedTheme = stage.theme;
      cachedTexReady = texReady;
      clearDirty(terrain);
      return;
    }

    if (terrain.dirty) {
      const d = terrain.dirty;
      paintTerrainRect(state, d.x0, d.y0, d.x1, d.y1);
      clearDirty(terrain);
    }
  };

  const computeScale = (state: GameState, cam: CameraState): number => {
    const topSafe = 54;
    const botSafe = 74;
    const usableH = Math.max(120, cssH - topSafe - botSafe);
    if (cam.zoomOverview) {
      return Math.min((cssW - 12) / state.terrain.width, usableH / state.terrain.height);
    }
    // Crisp retro zoom: shows ~225px wide on 375px portrait phone (Drop-Pod + Boyz + lava trench!)
    const desired =
      cssW < 560
        ? Math.min(1.75, Math.max(1.35, cssW / 225))
        : Math.max(1.85, Math.min(2.6, usableH / 260));
    return Math.min(3.2, Math.max(1.1, desired));
  };

  const clampCamera = (state: GameState, cam: CameraState): void => {
    cam.viewW = cssW;
    cam.viewH = cssH;
    cam.scale = computeScale(state, cam);
    const halfW = cssW / (2 * cam.scale);
    const halfH = cssH / (2 * cam.scale);
    const w = state.terrain.width;
    const h = state.terrain.height;

    if (halfW * 2 >= w) {
      cam.x = w * 0.5;
    } else {
      cam.x = Math.max(halfW - 12, Math.min(w - halfW + 12, cam.x));
    }

    if (halfH * 2 >= h) {
      cam.y = h * 0.5;
    } else {
      cam.y = Math.max(halfH - 28, Math.min(h - halfH + 34, cam.y));
    }
  };

  const screenToWorld = (
    sx: number,
    sy: number,
    state: GameState,
    cam: CameraState,
  ): { wx: number; wy: number } => {
    clampCamera(state, cam);
    return {
      wx: cam.x + (sx - cssW * 0.5) / cam.scale,
      wy: cam.y + (sy - cssH * 0.5) / cam.scale,
    };
  };

  const drawFrame = (
    img: HTMLImageElement | null,
    frameIdx: number,
    frameCount: number,
    x: number,
    y: number,
    flipX: boolean,
    scale = 1,
    alpha = 1,
    tintPurple = false,
  ): void => {
    if (!img || !img.complete || img.naturalWidth <= 0) return;
    const fw = Math.floor(img.naturalWidth / frameCount);
    const fh = img.naturalHeight;
    const clamped = Math.max(0, Math.min(frameCount - 1, frameIdx));

    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (flipX) ctx.scale(-1, 1);
    if (alpha < 1) ctx.globalAlpha = alpha;
    if (tintPurple) {
      // Shift emerald Orc pixels cleanly into sneaky royal purple without boxing the sky!
      ctx.filter = 'hue-rotate(175deg) saturate(1.9) brightness(1.08)';
    }
    const dw = Math.round(fw * scale);
    const dh = Math.round(fh * scale);
    ctx.drawImage(img, clamped * fw, 0, fw, fh, -Math.round(dw * 0.5), -dh + 2, dw, dh);
    ctx.restore();
  };

  const drawProp = (
    img: HTMLImageElement | null,
    x: number,
    y: number,
    w: number,
    h: number,
    flipX = false,
  ): void => {
    if (!img || !img.complete || img.naturalWidth <= 0) return;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (flipX) ctx.scale(-1, 1);
    ctx.drawImage(img, -Math.round(w * 0.5), -h + 2, w, h);
    ctx.restore();
  };

  const drawHpBar = (x: number, y: number, w: number, ratio: number, color: string): void => {
    const r = Math.max(0, Math.min(1, ratio));
    const bx = Math.round(x - w * 0.5);
    const by = Math.round(y);
    ctx.fillStyle = '#0e0f16';
    ctx.fillRect(bx - 1, by - 1, w + 2, 5);
    ctx.fillStyle = '#2d1c1e';
    ctx.fillRect(bx, by, w, 3);
    ctx.fillStyle = color;
    ctx.fillRect(bx, by, Math.round(w * r), 3);
  };

  const drawContraptions = (state: GameState): void => {
    const t = state.time;
    for (const c of state.contraptions) {
      if (!c.active) continue;

      if (c.kind === 'klona_vat') {
        const pulse = c.pulseTimer > 0 ? 1 + Math.sin(t * 28) * 0.08 : 1;
        drawProp(art.klonaVat, c.x, c.y, Math.round(38 * pulse), Math.round(44 * pulse));
      } else if (c.kind === 'tellyporta') {
        const pulse = c.pulseTimer > 0 ? 1.12 : 1;
        drawProp(art.tellyporta, c.x, c.y, Math.round(34 * pulse), Math.round(40 * pulse));
        // Swirling cyan label badge
        if (c.linkId) {
          ctx.fillStyle = '#6cf6ff';
          ctx.font = 'bold 7px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(c.linkId, Math.round(c.x), Math.round(c.y - 40));
        }
      } else if (c.kind === 'loot_crate') {
        const bob = Math.sin(t * 4.5 + c.id) * 1.5;
        drawProp(art.lootCrate, c.x, c.y + bob, 22, 22);
      } else if (c.kind === 'jump_pad') {
        const lift = c.pulseTimer > 0 ? -3 : 0;
        ctx.fillStyle = '#18141c';
        ctx.fillRect(Math.round(c.x - 13), Math.round(c.y - 6), 26, 6);
        ctx.fillStyle = '#ff9824';
        ctx.fillRect(Math.round(c.x - 11), Math.round(c.y - 8 + lift), 22, 4);
        ctx.fillStyle = '#ffe878';
        ctx.fillRect(Math.round(c.x - 6), Math.round(c.y - 7 + lift), 12, 2);
      } else if (c.kind === 'one_way') {
        ctx.fillStyle = '#f6c945';
        ctx.fillRect(Math.round(c.x - 2), Math.round(c.y - c.height), 4, c.height);
      } else if (c.kind === 'laser_gate') {
        // Deadly flickering red/cyan security beam!
        const flicker = 0.72 + Math.sin(t * 26 + c.id) * 0.25;
        ctx.save();
        ctx.globalAlpha = flicker;
        ctx.fillStyle = '#ff2855';
        ctx.fillRect(Math.round(c.x - 3), Math.round(c.y - c.height), 6, c.height);
        ctx.fillStyle = '#ffd1dc';
        ctx.fillRect(Math.round(c.x - 1), Math.round(c.y - c.height), 2, c.height);
        ctx.restore();
        // Emitter caps top & bottom
        ctx.fillStyle = '#252a34';
        ctx.fillRect(Math.round(c.x - 6), Math.round(c.y - c.height - 3), 12, 5);
        ctx.fillRect(Math.round(c.x - 6), Math.round(c.y - 3), 12, 4);
      } else if (c.kind === 'stalactite') {
        // Jagged obsidian-emerald ceiling fang ready to drop!
        ctx.save();
        ctx.translate(Math.round(c.x), Math.round(c.y));
        ctx.fillStyle = '#1c242c';
        ctx.beginPath();
        ctx.moveTo(-11, 0);
        ctx.lineTo(11, 0);
        ctx.lineTo(3, c.height);
        ctx.lineTo(-4, c.height - 4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#4be38a';
        ctx.fillRect(-3, 2, 3, Math.round(c.height * 0.55));
        ctx.strokeStyle = '#0e0f16';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }
    }
  };

  const drawEnemies = (state: GameState): void => {
    for (const e of state.enemies) {
      if (!e.alive) continue;
      // Default enemy art faces LEFT; flip horizontally when dir === 1
      const flip = e.dir === 1;

      if (e.kind === 'reactor_core') {
        drawProp(art.reactorCore, e.x, e.y, 44, 52);
        drawHpBar(e.x, e.y - 54, 38, e.hp / e.maxHp, '#56f0ff');
      } else if (e.kind === 'laser_turret') {
        drawProp(art.laserTurret, e.x, e.y, 28, 28, flip);
        if (e.hp < e.maxHp) drawHpBar(e.x, e.y - 29, 22, e.hp / e.maxHp, '#ff5f5f');
      } else if (e.kind === 'bunker') {
        // Armored concrete/iron pillbox with glowing firing slit
        ctx.fillStyle = '#161820';
        ctx.fillRect(Math.round(e.x - 18), Math.round(e.y - 26), 36, 26);
        ctx.fillStyle = '#535c69';
        ctx.fillRect(Math.round(e.x - 16), Math.round(e.y - 24), 32, 22);
        ctx.fillStyle = '#7c8694';
        ctx.fillRect(Math.round(e.x - 16), Math.round(e.y - 24), 32, 4);
        ctx.fillStyle = e.attackAnim > 0 ? '#8cf8ff' : '#ff4b5c';
        ctx.fillRect(Math.round(e.x - 11), Math.round(e.y - 16), 22, 4);
        drawHpBar(e.x, e.y - 30, 32, e.hp / e.maxHp, '#ff784f');
      } else if (e.kind === 'power_switch') {
        ctx.fillStyle = '#181a24';
        ctx.fillRect(Math.round(e.x - 8), Math.round(e.y - 18), 16, 18);
        ctx.fillStyle = '#ff385c';
        ctx.fillRect(Math.round(e.x - 5), Math.round(e.y - 15), 10, 8);
        ctx.fillStyle = '#ffe066';
        ctx.fillRect(Math.round(e.x - 2), Math.round(e.y - 13), 4, 4);
        drawHpBar(e.x, e.y - 22, 18, e.hp / e.maxHp, '#ff5c7c');
      } else if (e.kind === 'void_nest') {
        ctx.fillStyle = '#1b2c25';
        ctx.beginPath();
        ctx.arc(Math.round(e.x), Math.round(e.y - 12), 15, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = '#56ff9b';
        ctx.fillRect(Math.round(e.x - 5), Math.round(e.y - 16), 10, 6);
        drawHpBar(e.x, e.y - 30, 28, e.hp / e.maxHp, '#56ff9b');
      } else if (e.kind === 'void_brood') {
        // Compact snappy emerald alien chittering sprite
        const step = Math.floor(e.animTime * 8) % 2;
        ctx.fillStyle = '#141a1d';
        ctx.fillRect(Math.round(e.x - 8), Math.round(e.y - 14 - step), 16, 12);
        ctx.fillStyle = '#3ad977';
        ctx.fillRect(Math.round(e.x - 6), Math.round(e.y - 12 - step), 12, 8);
        ctx.fillStyle = '#d4ff66';
        ctx.fillRect(Math.round(e.x + e.dir * 3), Math.round(e.y - 10 - step), 3, 3);
      } else if (e.kind === 'trooper') {
        let frame: number;
        if (e.hitFlash > 0) frame = 3;
        else if (e.attackAnim > 0) frame = 2;
        else frame = Math.floor(e.animTime * 5) % 2;
        drawFrame(art.dirTrooper, frame, 4, e.x, e.y, flip);
        if (e.hp < e.maxHp) drawHpBar(e.x, e.y - 27, 18, e.hp / e.maxHp, '#ff5f5f');
      } else if (e.kind === 'warden') {
        let frame: number;
        if (e.hitFlash > 0) frame = 3;
        else if (e.attackAnim > 0) frame = 2;
        else frame = Math.floor(e.animTime * 4) % 2;
        drawFrame(art.dirWarden, frame, 4, e.x, e.y, flip);
        if (e.hp < e.maxHp) drawHpBar(e.x, e.y - 31, 24, e.hp / e.maxHp, '#ff6a4f');
      } else if (e.kind === 'siege_walker') {
        const frame = e.attackAnim > 0 ? 3 : 1 + (Math.floor(e.animTime * 4) % 2);
        drawFrame(art.dirWalker, frame, 4, e.x, e.y, flip);
        drawHpBar(e.x, e.y - 45, 34, e.hp / e.maxHp, '#ff9f43');
      } else if (e.kind === 'void_maw') {
        let frame: number;
        if (e.hitFlash > 0) frame = 3;
        else if (e.bossTelegraph && e.bossTelegraph > 0) frame = 1;
        else if (e.attackAnim > 0) frame = 2;
        else frame = Math.floor(e.animTime * 2.5) % 2;
        drawFrame(art.voidMaw, frame, 4, e.x, e.y, flip);
        drawHpBar(e.x, e.y - 74, 58, e.hp / e.maxHp, '#56ff9b');
      }
    }
  };

  const drawOrc = (orc: OrcEntity): void => {
    // Orc sheets face RIGHT; flip when dir === -1
    const flip = orc.dir === -1;
    const isPurple = orc.purpleTimer > 0;
    const alpha = isPurple ? 0.82 : 1;

    if (orc.state === 'rokkit') {
      const f = orc.vy < -35 ? 2 : orc.vy > 35 ? 3 : 1;
      drawFrame(art.orcRokkit, f, 4, orc.x, orc.y, flip, 1, alpha, isPurple);
    } else if (orc.state === 'squig_sprint' || orc.squigFuse > 0) {
      let f = Math.floor(orc.animTime * 11) % 2;
      if (orc.state === 'knockback') f = 2;
      if (orc.squigFuse < 0.75 && Math.floor(orc.animTime * 16) % 2 === 0) f = 3;
      drawFrame(art.orcSquig, f, 4, orc.x, orc.y, flip, 1, alpha, isPurple);
    } else if (orc.state === 'burna') {
      const f = 2 + (Math.floor(orc.animTime * 12) % 2);
      drawFrame(art.orcBurna, f, 4, orc.x, orc.y, flip, 1, alpha, isPurple);
    } else {
      let f = Math.floor(orc.animTime * 7) % 2;
      if (orc.state === 'falling' || orc.state === 'knockback') f = 3;
      else if (orc.attackTimer > 0) f = 2;
      drawFrame(art.orcBoy, f, 4, orc.x, orc.y, flip, 1, alpha, isPurple);
    }

    if (isPurple) {
      // Crisp floating purple stealth ring dot
      ctx.strokeStyle = 'rgba(214, 128, 255, 0.85)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(Math.round(orc.x), Math.round(orc.y - 10), 10, 0, Math.PI * 2);
      ctx.stroke();
    }
  };

  const drawProjectilesAndJunk = (state: GameState): void => {
    const pSheet = art.vfxProjectiles;
    for (const p of state.projectiles) {
      if (!p.alive) continue;
      if (pSheet && pSheet.complete && pSheet.naturalWidth > 0) {
        const cw = Math.floor(pSheet.naturalWidth / 4);
        const ch = Math.floor(pSheet.naturalHeight / 2);
        const col =
          p.kind === 'bazooka' ? 0 : p.kind === 'dir_laser' ? 1 : p.kind === 'void_acid' ? 2 : 3;
        const angle = Math.atan2(p.vy, p.vx);
        ctx.save();
        ctx.translate(Math.round(p.x), Math.round(p.y));
        ctx.rotate(angle);
        const sz = p.kind === 'bazooka' ? 18 : 14;
        ctx.drawImage(pSheet, col * cw, 0, cw, ch, -sz * 0.5, -sz * 0.5, sz, sz);
        ctx.restore();
      } else {
        ctx.fillStyle = p.fromPlayer ? '#ff9d3b' : '#63f0ff';
        ctx.fillRect(Math.round(p.x - 3), Math.round(p.y - 3), 6, 6);
      }
    }

    for (const j of state.fallingJunk) {
      if (!j.alive) continue;
      drawProp(art.junkHeap, j.x, j.y + 8, 34, 26);
    }
  };

  const drawVfx = (state: GameState): void => {
    for (const v of state.vfx) {
      const t = Math.max(0, Math.min(0.999, v.age / Math.max(0.01, v.duration)));
      if (v.kind === 'floating_text' && v.text) {
        ctx.save();
        ctx.globalAlpha = 1 - t * 0.85;
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#0e0f16';
        ctx.fillText(v.text, Math.round(v.x) + 1, Math.round(v.y) + 1);
        ctx.fillStyle = v.color ?? '#ffe066';
        ctx.fillText(v.text, Math.round(v.x), Math.round(v.y));
        ctx.restore();
        continue;
      }

      if (v.kind === 'explosion_big' || v.kind === 'explosion_small') {
        const img = art.vfxExplosion;
        if (img && img.complete && img.naturalWidth > 0) {
          const frames = Math.max(1, Math.round(img.naturalWidth / img.naturalHeight));
          const idx = Math.min(frames - 1, Math.floor(t * frames));
          const fw = Math.floor(img.naturalWidth / frames);
          const sz = Math.round((v.radius ?? (v.kind === 'explosion_big' ? 28 : 18)) * 2.1);
          ctx.drawImage(
            img,
            idx * fw,
            0,
            fw,
            img.naturalHeight,
            Math.round(v.x - sz * 0.5),
            Math.round(v.y - sz * 0.5),
            sz,
            sz,
          );
        }
        continue;
      }

      if (
        v.kind === 'nuke_ring' ||
        v.kind === 'shockwave_ring' ||
        v.kind === 'purple_splash' ||
        v.kind === 'portal_flash' ||
        v.kind === 'klona_pop'
      ) {
        const img = art.vfxRings;
        if (img && img.complete && img.naturalWidth > 0) {
          const cw = Math.floor(img.naturalWidth / 2);
          const ch = Math.floor(img.naturalHeight / 2);
          const col = v.kind === 'purple_splash' || v.kind === 'portal_flash' ? 1 : 0;
          const row = v.kind === 'klona_pop' || v.kind === 'nuke_ring' ? 1 : 0;
          const baseR = v.radius ?? 26;
          const sz = Math.round(baseR * (0.7 + t * 1.45));
          ctx.save();
          ctx.globalAlpha = 1 - t * 0.85;
          ctx.drawImage(
            img,
            col * cw,
            row * ch,
            cw,
            ch,
            Math.round(v.x - sz * 0.5),
            Math.round(v.y - sz * 0.5),
            sz,
            sz,
          );
          ctx.restore();
        }
        continue;
      }

      if (v.kind === 'flame_puff') {
        const img = art.vfxFlame;
        if (img && img.complete && img.naturalWidth > 0) {
          const frames = Math.max(1, Math.round(img.naturalWidth / img.naturalHeight));
          const idx = Math.min(frames - 1, Math.floor(t * frames));
          const fw = Math.floor(img.naturalWidth / frames);
          const sz = 20;
          ctx.save();
          ctx.translate(Math.round(v.x), Math.round(v.y));
          if (v.dir === -1) ctx.scale(-1, 1);
          ctx.globalAlpha = 1 - t * 0.7;
          ctx.drawImage(img, idx * fw, 0, fw, img.naturalHeight, -10, -10, sz, sz);
          ctx.restore();
        }
        continue;
      }

      if (v.kind === 'slash') {
        const img = art.vfxProjectiles;
        if (img && img.complete && img.naturalWidth > 0) {
          const cw = Math.floor(img.naturalWidth / 4);
          const ch = Math.floor(img.naturalHeight / 2);
          ctx.save();
          ctx.translate(Math.round(v.x), Math.round(v.y));
          if (v.dir === -1) ctx.scale(-1, 1);
          ctx.globalAlpha = 1 - t * 0.7;
          ctx.drawImage(img, 0, ch, cw, ch, -10, -10, 20, 20);
          ctx.restore();
        }
        continue;
      }

      // muzzle_spark / blood_splat
      const img = art.vfxMuzzle;
      if (img && img.complete && img.naturalWidth > 0) {
        const frames = Math.max(1, Math.round(img.naturalWidth / img.naturalHeight));
        const idx = Math.min(frames - 1, Math.floor(t * frames));
        const fw = Math.floor(img.naturalWidth / frames);
        ctx.save();
        ctx.globalAlpha = 1 - t * 0.8;
        ctx.drawImage(
          img,
          idx * fw,
          0,
          fw,
          img.naturalHeight,
          Math.round(v.x - 8),
          Math.round(v.y - 8),
          16,
          16,
        );
        ctx.restore();
      }
    }
  };

  const drawAimPreview = (aim: AimPreview): void => {
    if (!aim.active) return;

    if (aim.toy === 'junk_pour') {
      // Vertical flaming hot-rod orbital drop beam!
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 178, 56, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(Math.round(aim.targetX), 0);
      ctx.lineTo(Math.round(aim.targetX), Math.round(aim.targetY));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255, 160, 48, 0.28)';
      ctx.fillRect(Math.round(aim.targetX - 16), Math.round(aim.targetY - 6), 32, 12);
      ctx.restore();
      return;
    }

    if (aim.toy === 'purple') {
      const r = aim.radius ?? 42;
      ctx.save();
      ctx.strokeStyle = '#d47cff';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(Math.round(aim.targetX), Math.round(aim.targetY), r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(182, 76, 255, 0.16)';
      ctx.fill();
      ctx.restore();
      return;
    }

    // War-God golden snap halo around the targeted Orc + crisp dotted pixel trajectory arc!
    ctx.save();
    ctx.strokeStyle = aim.toy === 'rokkit' ? '#ffb347' : '#ff5e4d';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(Math.round(aim.startX), Math.round(aim.startY), 14, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < aim.points.length; i++) {
      const pt = aim.points[i];
      if (!pt) continue;
      const frac = 1 - i / Math.max(1, aim.points.length);
      ctx.fillStyle = aim.toy === 'rokkit' ? '#ffe066' : '#ff7b54';
      ctx.globalAlpha = 0.3 + frac * 0.7;
      const sz = i % 2 === 0 ? 3 : 2;
      ctx.fillRect(Math.round(pt.x - sz * 0.5), Math.round(pt.y - sz * 0.5), sz, sz);
    }
    ctx.restore();
  };

  return {
    resize(w: number, h: number, nextDpr: number): void {
      cssW = Math.max(1, w);
      cssH = Math.max(1, h);
      dpr = Math.max(1, Math.min(2, nextDpr));
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    },

    screenToWorld,
    clampCamera,

    invalidateTerrain(): void {
      cachedStageId = -1;
    },

    render(state: GameState, cam: CameraState, aim: AimPreview | null): void {
      syncTerrainCanvas(state);
      clampCamera(state, cam);

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.imageSmoothingEnabled = false;

      // 1. Heavy-metal Bayer-dithered parallax sky backdrop
      ctx.fillStyle = '#120b09';
      ctx.fillRect(0, 0, cssW, cssH);
      const bg = art.backdrops[state.stage.theme];
      if (bg && bg.complete && bg.naturalWidth > 0) {
        const bgAspect = bg.naturalWidth / bg.naturalHeight;
        const viewAspect = cssW / cssH;
        let dw = cssW * 1.15;
        let dh = dw / bgAspect;
        if (viewAspect < bgAspect) {
          dh = cssH * 1.05;
          dw = dh * bgAspect;
        }
        const panNorm = (cam.x / Math.max(1, state.terrain.width) - 0.5) * 0.14;
        const bx = (cssW - dw) * 0.5 - panNorm * dw;
        const by = (cssH - dh) * 0.5;
        ctx.drawImage(bg, Math.round(bx), Math.round(by), Math.round(dw), Math.round(dh));
      }

      // 2. World camera transform (+ screen shake on explosions)
      const shakeAmt = state.screenShake > 0 ? state.screenShake * 7 : 0;
      const sx = shakeAmt > 0 ? Math.sin(state.time * 75) * shakeAmt : 0;
      const sy = shakeAmt > 0 ? Math.cos(state.time * 91) * shakeAmt : 0;

      ctx.save();
      ctx.translate(Math.round(cssW * 0.5 + sx), Math.round(cssH * 0.5 + sy));
      ctx.scale(cam.scale, cam.scale);
      ctx.translate(-Math.round(cam.x), -Math.round(cam.y));

      // Subtle dark outer frame border around stage bounds
      ctx.strokeStyle = 'rgba(255, 186, 92, 0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-0.5, -0.5, state.terrain.width + 1, state.terrain.height + 1);

      // 3. Cached Destructible Pixel Terrain Layer
      if (terrainCanvas) {
        ctx.drawImage(terrainCanvas, 0, 0);
      }

      // 4. Drop-Pod & Contraptions
      const pod = state.stage.dropPod;
      drawProp(art.dropPod, pod.x, pod.y, 40, 40, pod.dir === -1);
      drawContraptions(state);

      // 5. Enemies & Boss
      drawEnemies(state);

      // 6. Living Space Orc Boyz
      for (const orc of state.orcs) {
        if (orc.alive) drawOrc(orc);
      }

      // 7. Projectiles, Falling Hot-Rod Junk & Sprite VFX
      drawProjectilesAndJunk(state);
      drawVfx(state);

      // 8. Aim Trajectory Arc / Snap Halo
      if (aim && aim.active) {
        drawAimPreview(aim);
      }

      ctx.restore();

      // 8b. Off-screen Objective Core / Boss Pointer Arrow (crucial on 375px portrait phone!)
      const obj = state.enemies.find(
        (e) => e.alive && (e.kind === 'reactor_core' || e.kind === 'void_maw'),
      );
      if (obj) {
        const objScreenX = cssW * 0.5 + (obj.x - cam.x) * cam.scale;
        if (objScreenX > cssW - 12 || objScreenX < 12) {
          const isRight = objScreenX > cssW * 0.5;
          const badgeY = Math.max(
            94,
            Math.min(cssH - 110, cssH * 0.5 + (obj.y - 26 - cam.y) * cam.scale),
          );
          const label =
            obj.kind === 'void_maw'
              ? isRight
                ? 'BOSS ▶'
                : '◀ BOSS'
              : isRight
                ? 'CORE ▶'
                : '◀ CORE';
          const bx = isRight ? cssW - 64 : 8;
          ctx.fillStyle = 'rgba(18, 12, 13, 0.88)';
          ctx.fillRect(bx, Math.round(badgeY - 11), 56, 20);
          ctx.strokeStyle = obj.kind === 'void_maw' ? '#56ff9b' : '#56f0ff';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(bx, Math.round(badgeY - 11), 56, 20);
          ctx.fillStyle = obj.kind === 'void_maw' ? '#8cffb8' : '#8ef7ff';
          ctx.font = 'bold 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(label, bx + 28, Math.round(badgeY + 3));
        }
      }

      // 9. Auto 0.25x Bullet-Time Screen Vignette
      if (aim && aim.active && aim.bulletTime) {
        const grad = ctx.createRadialGradient(
          cssW * 0.5,
          cssH * 0.5,
          Math.min(cssW, cssH) * 0.25,
          cssW * 0.5,
          cssH * 0.5,
          Math.max(cssW, cssH) * 0.72,
        );
        grad.addColorStop(0, 'rgba(255, 195, 70, 0)');
        grad.addColorStop(1, 'rgba(255, 140, 35, 0.26)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, cssW, cssH);

        ctx.fillStyle = 'rgba(18, 12, 10, 0.78)';
        ctx.fillRect(Math.round(cssW * 0.5 - 64), 56, 128, 18);
        ctx.fillStyle = '#ffe066';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('0.25x BULLET-TIME AIM', Math.round(cssW * 0.5), 68);
      }

      ctx.restore();
    },
  };
}
