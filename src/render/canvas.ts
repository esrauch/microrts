/**
 * Portrait-Native Vertical Fortress Retro Pixel Renderer for BREACH BOYZ.
 * - Full-tower single-glance framing on 375x812 phones AND 1280x800 desktops (ZOOM toggles 1.65x close-up)
 * - Dirty-rect cached biome-textured destructible pixel terrain
 * - Clear binary enemy sightlines, Switch-to-Laser wiring, Void-Shield Core counter & Nob/Drill/Rokkit sprites
 */
import { canPlaceGlyph } from '../game/sim';
import { clearDirty, isSolid } from '../game/terrain_grid';
import {
  GRID_COLS,
  GRID_ROWS,
  MAT_AIR,
  MAT_GLASS,
  MAT_LAVA,
  MAT_REINFORCED,
  MAT_RUBBLE,
  MAT_SOFT,
  MAT_STEEL,
  TILE_SIZE,
  TOY_META,
  type GameState,
  type OrcEntity,
  type TerrainMat,
  type TierTheme,
  type ToyId,
} from '../game/types';
import type { BreachArtBank } from './art_bank';

export interface CameraState {
  x: number;
  y: number;
  zoomClose: boolean; // false = full vertical tower fits cleanly in one glance!
  scale: number;
  viewW: number;
  viewH: number;
}

export interface HoverHint {
  toy: ToyId;
  col: number;
  row: number;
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
  render(state: GameState, cam: CameraState, hover: HoverHint | null): void;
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
  if (!ctx) throw new Error('Could not initialize 2D canvas context');

  let cssW = 375;
  let cssH = 812;
  let dpr = 1;

  let terrainCanvas: HTMLCanvasElement | null = null;
  let terrainCtx: CanvasRenderingContext2D | null = null;
  let terrainImgData: ImageData | null = null;
  let cachedStageId = -1;
  let cachedTheme: TierTheme | null = null;
  let cachedTexReady = false;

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

        let r = 96;
        let g = 74;
        let b = 58;
        let a = 255;

        if (mat === MAT_SOFT) {
          if (biomeTex) {
            const ti = ((py % biomeTex.h) * biomeTex.w + (px % biomeTex.w)) * 4;
            r = biomeTex.data[ti] ?? 100;
            g = biomeTex.data[ti + 1] ?? 76;
            b = biomeTex.data[ti + 2] ?? 58;
            if (stage.theme === 'citadel') {
              r = Math.min(255, Math.round(r * 1.08 + 18));
              g = Math.round(g * 0.88);
              b = Math.round(b * 0.92);
            }
          }
          if (topAir) {
            r = Math.min(255, r + 48);
            g = Math.min(255, g + 38);
            b = Math.min(255, b + 24);
          } else if (isEdge) {
            r = Math.max(12, Math.round(r * 0.46));
            g = Math.max(12, Math.round(g * 0.46));
            b = Math.max(14, Math.round(b * 0.5));
          }
        } else if (mat === MAT_REINFORCED) {
          const seam = px % 14 === 0 || py % 14 === 0;
          const rivet = px % 14 === 3 && py % 14 === 3;
          r = seam ? 34 : rivet ? 162 : 84;
          g = seam ? 38 : rivet ? 168 : 90;
          b = seam ? 48 : rivet ? 182 : 104;
          if (topAir) {
            r += 30;
            g += 32;
            b += 36;
          } else if (isEdge) {
            r = 18;
            g = 20;
            b = 26;
          }
        } else if (mat === MAT_STEEL) {
          const stripe = ((px + py) >> 3) & 1;
          const border = topAir || botAir || leftAir || rightAir;
          if (border) {
            r = 16;
            g = 17;
            b = 24;
          } else if (py % 10 < 3 && stripe === 0) {
            r = 194;
            g = 142;
            b = 34;
          } else {
            const grain = (px ^ py) & 3;
            r = 44 + grain * 4;
            g = 48 + grain * 4;
            b = 58 + grain * 4;
          }
        } else if (mat === MAT_GLASS) {
          const diag = (px + py) % 9 === 0;
          if (isEdge) {
            r = 192;
            g = 248;
            b = 255;
            a = 235;
          } else if (diag) {
            r = 164;
            g = 238;
            b = 255;
            a = 180;
          } else {
            r = 76;
            g = 184;
            b = 224;
            a = 132;
          }
        } else if (mat === MAT_LAVA) {
          if (lavaTex) {
            const ti = ((py % lavaTex.h) * lavaTex.w + (px % lavaTex.w)) * 4;
            r = Math.min(255, (lavaTex.data[ti] ?? 220) + 25);
            g = lavaTex.data[ti + 1] ?? 95;
            b = lavaTex.data[ti + 2] ?? 25;
            if (stage.theme === 'void_maw') {
              const tmp = r;
              r = Math.round(g * 0.6);
              g = Math.min(255, tmp);
              b = Math.min(255, Math.round(b * 1.4 + 40));
            }
          }
          if (topAir) {
            r = stage.theme === 'void_maw' ? 170 : 255;
            g = stage.theme === 'void_maw' ? 255 : 225;
            b = stage.theme === 'void_maw' ? 145 : 95;
          }
        } else if (mat === MAT_RUBBLE) {
          const hash = ((px * 37 + py * 53) & 31) - 16;
          const glint = (px * 11 + py * 19) % 23 === 0;
          r = glint ? 215 : Math.max(40, Math.min(220, 152 + hash));
          g = glint ? 148 : Math.max(30, Math.min(180, 96 + Math.round(hash * 0.7)));
          b = glint ? 90 : Math.max(24, Math.min(130, 58 + Math.round(hash * 0.5)));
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
    const botSafe = 94;
    const usableW = Math.max(120, cssW - 8);
    const usableH = Math.max(160, cssH - topSafe - botSafe);
    const fitScale = Math.min(usableW / state.terrain.width, usableH / state.terrain.height);
    if (!cam.zoomClose) {
      // Crisp 1 CSS px per logical px on 375x812 phones; integer scale (2x/3x) on tall desktops!
      return fitScale >= 1 ? Math.min(3, Math.floor(fitScale)) : Math.max(0.75, fitScale);
    }
    return Math.max(2, Math.min(3, Math.ceil(fitScale * 1.5)));
  };

  const clampCamera = (state: GameState, cam: CameraState): void => {
    cam.viewW = cssW;
    cam.viewH = cssH;
    cam.scale = computeScale(state, cam);
    const topSafe = 54;
    const botSafe = 94;
    const usableH = Math.max(160, cssH - topSafe - botSafe);
    const halfW = cssW / (2 * cam.scale);
    const halfH = usableH / (2 * cam.scale);
    const w = state.terrain.width;
    const h = state.terrain.height;

    if (halfW * 2 >= w) {
      cam.x = w * 0.5;
    } else {
      cam.x = Math.max(halfW - 10, Math.min(w - halfW + 10, cam.x));
    }

    if (halfH * 2 >= h) {
      cam.y = h * 0.5;
    } else {
      cam.y = Math.max(halfH - 12, Math.min(h - halfH + 12, cam.y));
    }
  };

  const viewportCenterY = (): number => {
    const topSafe = 54;
    const botSafe = 94;
    return topSafe + (cssH - topSafe - botSafe) * 0.5;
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
      wy: cam.y + (sy - viewportCenterY()) / cam.scale,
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
  ): void => {
    if (!img || !img.complete || img.naturalWidth <= 0) return;
    const fw = Math.floor(img.naturalWidth / frameCount);
    const fh = img.naturalHeight;
    const clamped = Math.max(0, Math.min(frameCount - 1, frameIdx));

    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (flipX) ctx.scale(-1, 1);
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

  const drawSightlines = (state: GameState): void => {
    const { terrain } = state;
    for (const e of state.enemies) {
      if (!e.alive || e.sightRange <= 0) continue;
      if (e.kind === 'void_maw' && e.bossVulnerable) continue;
      const gx = e.x + e.dir * (e.width * 0.45);
      const gy = e.y - e.height * 0.48;

      // Cast sightline until solid terrain or standing Shield-Nob!
      let endX = gx + e.dir * e.sightRange;
      for (let d = 4; d <= e.sightRange; d += 3) {
        const px = gx + e.dir * d;
        if (isSolid(terrain, px, gy)) {
          endX = px;
          break;
        }
        const hitNob = state.orcs.find(
          (o) =>
            o.alive &&
            o.state === 'nob' &&
            Math.abs(o.x - px) <= 6 &&
            Math.abs(o.y - 10 - gy) <= 16,
        );
        if (hitNob) {
          endX = hitNob.x - e.dir * 5;
          break;
        }
      }

      ctx.save();
      ctx.strokeStyle =
        e.kind === 'void_maw' ? 'rgba(90, 255, 145, 0.38)' : 'rgba(255, 65, 95, 0.36)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(Math.round(gx), Math.round(gy));
      ctx.lineTo(Math.round(endX), Math.round(gy));
      ctx.stroke();
      ctx.restore();
    }
  };

  const drawSwitchWires = (state: GameState): void => {
    for (const sw of state.enemies) {
      if (!sw.alive || sw.kind !== 'power_switch' || !sw.linkId) continue;
      for (const c of state.contraptions) {
        if (c.kind === 'laser_gate' && c.active && c.linkId === sw.linkId) {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 224, 102, 0.32)';
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(Math.round(sw.x), Math.round(sw.y - 8));
          ctx.lineTo(Math.round(c.x), Math.round(c.y - c.height));
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  };

  const drawContraptions = (state: GameState): void => {
    const t = state.time;
    for (const c of state.contraptions) {
      if (!c.active) continue;
      if (c.kind === 'klona_vat') {
        const pulse = c.pulseTimer > 0 ? 1.08 : 1;
        drawProp(art.klonaVat, c.x, c.y, Math.round(36 * pulse), Math.round(42 * pulse));
      } else if (c.kind === 'tellyporta') {
        const pulse = c.pulseTimer > 0 ? 1.12 : 1;
        drawProp(art.tellyporta, c.x, c.y, Math.round(32 * pulse), Math.round(38 * pulse));
        if (c.linkId) {
          ctx.fillStyle = '#6cf6ff';
          ctx.font = 'bold 8px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(c.linkId, Math.round(c.x), Math.round(c.y - 38));
        }
      } else if (c.kind === 'loot_crate') {
        const bob = Math.sin(t * 4.5 + c.id) * 1.5;
        drawProp(art.lootCrate, c.x, c.y + bob, 20, 20);
      } else if (c.kind === 'jump_pad') {
        const lift = c.pulseTimer > 0 ? -3 : 0;
        ctx.fillStyle = '#18141c';
        ctx.fillRect(Math.round(c.x - 12), Math.round(c.y - 5), 24, 5);
        ctx.fillStyle = '#ff9824';
        ctx.fillRect(Math.round(c.x - 10), Math.round(c.y - 7 + lift), 20, 4);
        ctx.fillStyle = '#ffe878';
        ctx.fillRect(Math.round(c.x - 5), Math.round(c.y - 6 + lift), 10, 2);
      } else if (c.kind === 'one_way') {
        ctx.fillStyle = '#f6c945';
        ctx.fillRect(Math.round(c.x - 2), Math.round(c.y - c.height), 4, c.height);
      } else if (c.kind === 'laser_gate') {
        const flicker = 0.72 + Math.sin(t * 26 + c.id) * 0.25;
        ctx.save();
        ctx.globalAlpha = flicker;
        ctx.fillStyle = '#ff2855';
        ctx.fillRect(Math.round(c.x - 3), Math.round(c.y - c.height), 6, c.height);
        ctx.fillStyle = '#ffd1dc';
        ctx.fillRect(Math.round(c.x - 1), Math.round(c.y - c.height), 2, c.height);
        ctx.restore();
        ctx.fillStyle = '#252a34';
        ctx.fillRect(Math.round(c.x - 6), Math.round(c.y - c.height - 3), 12, 5);
        ctx.fillRect(Math.round(c.x - 6), Math.round(c.y - 3), 12, 4);
      } else if (c.kind === 'stalactite') {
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
      const flip = e.dir === 1;

      if (e.kind === 'reactor_core') {
        drawProp(art.reactorCore, e.x, e.y, 42, 50);
        // Glowing void-shield dome + live Breach Quota badge!
        ctx.save();
        ctx.strokeStyle = 'rgba(86, 240, 255, 0.72)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(Math.round(e.x), Math.round(e.y - 24), 25, Math.PI, 0);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(14, 12, 16, 0.85)';
        ctx.fillRect(Math.round(e.x - 24), Math.round(e.y - 62), 48, 12);
        ctx.fillStyle = '#72ff8a';
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(
          `${state.orcsBreached}/${state.stage.breachQuota} BOYZ`,
          Math.round(e.x),
          Math.round(e.y - 53),
        );
        ctx.restore();
      } else if (e.kind === 'laser_turret') {
        drawProp(art.laserTurret, e.x, e.y, 26, 26, flip);
      } else if (e.kind === 'bunker') {
        ctx.fillStyle = '#161820';
        ctx.fillRect(Math.round(e.x - 16), Math.round(e.y - 24), 32, 24);
        ctx.fillStyle = '#535c69';
        ctx.fillRect(Math.round(e.x - 14), Math.round(e.y - 22), 28, 20);
        ctx.fillStyle = '#7c8694';
        ctx.fillRect(Math.round(e.x - 14), Math.round(e.y - 22), 28, 4);
        ctx.fillStyle = e.attackAnim > 0 ? '#8cf8ff' : '#ff4b5c';
        ctx.fillRect(Math.round(e.x - 10), Math.round(e.y - 14), 20, 4);
      } else if (e.kind === 'power_switch') {
        ctx.fillStyle = '#181a24';
        ctx.fillRect(Math.round(e.x - 8), Math.round(e.y - 18), 16, 18);
        ctx.fillStyle = '#ff385c';
        ctx.fillRect(Math.round(e.x - 5), Math.round(e.y - 15), 10, 8);
        ctx.fillStyle = '#ffe066';
        ctx.fillRect(Math.round(e.x - 2), Math.round(e.y - 13), 4, 4);
      } else if (e.kind === 'trooper') {
        const frame = e.attackAnim > 0 ? 2 : Math.floor(e.animTime * 4) % 2;
        drawFrame(art.dirTrooper, frame, 4, e.x, e.y, flip);
      } else if (e.kind === 'warden') {
        const frame = Math.floor(e.animTime * 3) % 2;
        drawFrame(art.dirWarden, frame, 4, e.x, e.y, flip);
      } else if (e.kind === 'siege_walker') {
        const frame = e.attackAnim > 0 ? 3 : 1 + (Math.floor(e.animTime * 4) % 2);
        drawFrame(art.dirWalker, frame, 4, e.x, e.y, flip);
      } else if (e.kind === 'void_maw') {
        const frame = e.bossVulnerable
          ? 1
          : e.bossStunTimer && e.bossStunTimer > 0
            ? 3
            : e.attackAnim > 0
              ? 2
              : Math.floor(e.animTime * 2.5) % 2;
        drawFrame(art.voidMaw, frame, 4, e.x, e.y, flip);
        ctx.save();
        ctx.fillStyle = 'rgba(14, 12, 16, 0.88)';
        ctx.fillRect(Math.round(e.x - 34), Math.round(e.y - 76), 68, 13);
        ctx.fillStyle = e.bossVulnerable ? '#72ff8a' : '#ffe066';
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(
          e.bossVulnerable
            ? `RUSH ${state.orcsBreached}/${state.stage.breachQuota}`
            : `ARMOR ${e.bossArmorHits ?? 0}/2`,
          Math.round(e.x),
          Math.round(e.y - 67),
        );
        ctx.restore();
      }
    }
  };

  const drawOrc = (orc: OrcEntity): void => {
    const flip = orc.dir === -1;

    if (orc.state === 'nob') {
      const f = orc.shieldFlash > 0 ? 2 : 1;
      drawFrame(art.orcNob, f, 4, orc.x, orc.y, flip);
      return;
    }

    if (orc.state === 'drilling') {
      const f = 1 + (Math.floor(orc.animTime * 14) % 3);
      drawFrame(art.orcDrill, f, 4, orc.x, orc.y, flip);
      return;
    }

    if (orc.state === 'climbing' || orc.state === 'gliding') {
      const f = orc.state === 'climbing' ? 2 : 1;
      drawFrame(art.orcRokkit, f, 4, orc.x, orc.y, flip);
      return;
    }

    if (orc.state === 'squig') {
      const f =
        orc.squigFuse < 0.55 && Math.floor(orc.animTime * 16) % 2 === 0
          ? 3
          : Math.floor(orc.animTime * 10) % 2;
      drawFrame(art.orcSquig, f, 4, orc.x, orc.y, flip);
      // Crisp floating fuse countdown!
      ctx.fillStyle = '#ff5252';
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(orc.squigFuse.toFixed(1), Math.round(orc.x), Math.round(orc.y - 22));
      return;
    }

    if (orc.state === 'burna') {
      const f = 2 + (Math.floor(orc.animTime * 12) % 2);
      drawFrame(art.orcBurna, f, 4, orc.x, orc.y, flip);
      return;
    }

    const f = orc.state === 'falling' ? 3 : Math.floor(orc.animTime * 7) % 2;
    if (orc.hasRokkit) {
      // Permanent Rokkit-Trailblazer wears his checkered jetpack while marching too!
      drawFrame(art.orcRokkit, f === 3 ? 3 : 0, 4, orc.x, orc.y, flip);
    } else {
      drawFrame(art.orcBoy, f, 4, orc.x, orc.y, flip);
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

      if (v.kind === 'laser_beam' && v.x2 !== undefined && v.y2 !== undefined) {
        ctx.save();
        ctx.globalAlpha = 1 - t;
        ctx.strokeStyle = v.color ?? '#ff3d68';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(Math.round(v.x), Math.round(v.y));
        ctx.lineTo(Math.round(v.x2), Math.round(v.y2));
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
        continue;
      }

      if (v.kind === 'explosion_big' || v.kind === 'explosion_small') {
        const img = art.vfxExplosion;
        if (img && img.complete && img.naturalWidth > 0) {
          const frames = Math.max(1, Math.round(img.naturalWidth / img.naturalHeight));
          const idx = Math.min(frames - 1, Math.floor(t * frames));
          const fw = Math.floor(img.naturalWidth / frames);
          const sz = Math.round((v.radius ?? (v.kind === 'explosion_big' ? 28 : 18)) * 2.0);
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
        v.kind === 'portal_flash' ||
        v.kind === 'klona_pop'
      ) {
        const img = art.vfxRings;
        if (img && img.complete && img.naturalWidth > 0) {
          const cw = Math.floor(img.naturalWidth / 2);
          const ch = Math.floor(img.naturalHeight / 2);
          const col = v.kind === 'portal_flash' ? 1 : 0;
          const row = v.kind === 'klona_pop' || v.kind === 'nuke_ring' ? 1 : 0;
          const baseR = v.radius ?? 24;
          const sz = Math.round(baseR * (0.7 + t * 1.4));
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
          ctx.save();
          ctx.translate(Math.round(v.x), Math.round(v.y));
          if (v.dir === -1) ctx.scale(-1, 1);
          ctx.globalAlpha = 1 - t * 0.7;
          ctx.drawImage(img, idx * fw, 0, fw, img.naturalHeight, -10, -10, 20, 20);
          ctx.restore();
        }
        continue;
      }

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
    render(state: GameState, cam: CameraState, hover: HoverHint | null): void {
      syncTerrainCanvas(state);
      clampCamera(state, cam);

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.imageSmoothingEnabled = false;

      // 1. Heavy-metal parallax backdrop
      ctx.fillStyle = '#120b09';
      ctx.fillRect(0, 0, cssW, cssH);
      const bg = art.backdrops[state.stage.theme];
      if (bg && bg.complete && bg.naturalWidth > 0) {
        const bgAspect = bg.naturalWidth / bg.naturalHeight;
        const viewAspect = cssW / cssH;
        let dw = cssW;
        let dh = dw / bgAspect;
        if (viewAspect < bgAspect) {
          dh = cssH;
          dw = dh * bgAspect;
        }
        ctx.drawImage(
          bg,
          Math.round((cssW - dw) * 0.5),
          Math.round((cssH - dh) * 0.5),
          Math.round(dw),
          Math.round(dh),
        );
      }

      // 2. Vertical Fortress World Transform
      const shakeAmt = state.screenShake > 0 ? state.screenShake * 6 : 0;
      const sx = shakeAmt > 0 ? Math.sin(state.time * 75) * shakeAmt : 0;
      const sy = shakeAmt > 0 ? Math.cos(state.time * 91) * shakeAmt : 0;

      ctx.save();
      ctx.translate(Math.round(cssW * 0.5 + sx), Math.round(viewportCenterY() + sy));
      ctx.scale(cam.scale, cam.scale);
      ctx.translate(-Math.round(cam.x), -Math.round(cam.y));

      // Subtle dark scrim inside tower bounds so sprites & lasers pop!
      ctx.fillStyle = 'rgba(12, 9, 12, 0.32)';
      ctx.fillRect(0, 0, state.terrain.width, state.terrain.height);
      ctx.strokeStyle = 'rgba(255, 190, 95, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-0.5, -0.5, state.terrain.width + 1, state.terrain.height + 1);

      if (terrainCanvas) {
        ctx.drawImage(terrainCanvas, 0, 0);
      }

      // Subtle 42px countable block seams (<=3 safe, >=4 SPLAT!)
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 224, 160, 0.11)';
      ctx.lineWidth = 1;
      for (let c = 1; c < GRID_COLS; c++) {
        const gx = c * TILE_SIZE + 0.5;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, state.terrain.height);
        ctx.stroke();
      }
      for (let r = 1; r < GRID_ROWS; r++) {
        const gy = r * TILE_SIZE + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(state.terrain.width, gy);
        ctx.stroke();
      }
      ctx.restore();

      drawSwitchWires(state);
      drawSightlines(state);

      // Ghost hint pulse on first-use tutorial tile before player paints their first glyph!
      const gh = state.stage.ghostHint;
      if (gh && state.glyphs.length === 0 && state.orcsSpawned === 0) {
        const gx = gh.col * TILE_SIZE;
        const gy = gh.row * TILE_SIZE;
        const pulse = 0.45 + 0.35 * Math.sin(state.time * 5 + 1.5);
        ctx.save();
        ctx.fillStyle = `rgba(255, 213, 74, ${(pulse * 0.25).toFixed(2)})`;
        ctx.fillRect(gx + 2, gy + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        ctx.strokeStyle = `rgba(255, 224, 102, ${pulse.toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(gx + 2, gy + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        ctx.setLineDash([]);
        const icon = art.toyIcons[gh.glyph];
        if (icon && icon.complete && icon.naturalWidth > 0) {
          ctx.globalAlpha = pulse * 0.72;
          ctx.drawImage(icon, gx + 7, gy + 5, 28, 28);
        }
        ctx.restore();
      }

      // Drop-Pods (1 or Twin Pods!)
      for (const pod of state.stage.dropPods) {
        drawProp(art.dropPod, pod.x, pod.y, 38, 38, pod.dir === -1);
      }

      drawContraptions(state);
      drawEnemies(state);

      // Painted War-Glyph Tile Orders!
      for (const g of state.glyphs) {
        const gx = g.col * TILE_SIZE;
        const gy = g.row * TILE_SIZE;
        ctx.save();
        ctx.fillStyle = 'rgba(28, 18, 14, 0.76)';
        ctx.fillRect(gx + 3, gy + 3, TILE_SIZE - 6, TILE_SIZE - 6);
        ctx.strokeStyle = '#ffd54a';
        ctx.lineWidth = 2;
        ctx.strokeRect(gx + 3, gy + 3, TILE_SIZE - 6, TILE_SIZE - 6);
        const icon = art.toyIcons[g.glyph];
        if (icon && icon.complete && icon.naturalWidth > 0) {
          ctx.drawImage(icon, gx + 7, gy + 5, 28, 28);
        }
        if (TOY_META[g.glyph].directional) {
          const arrow = g.dir === -1 ? '◀' : g.dir === 1 ? '▶' : '⇄';
          ctx.fillStyle = 'rgba(14, 10, 12, 0.9)';
          ctx.fillRect(gx + 24, gy + 26, 14, 12);
          ctx.fillStyle = '#ffe066';
          ctx.font = 'bold 9px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(arrow, gx + 31, gy + 35);
        }
        ctx.restore();
      }

      for (const orc of state.orcs) {
        if (orc.alive) drawOrc(orc);
      }

      drawVfx(state);

      // 42x42 tile hover cursor showing valid/invalid placement before commit!
      if (hover) {
        const check = canPlaceGlyph(state, hover.toy, hover.col, hover.row);
        const hx = hover.col * TILE_SIZE;
        const hy = hover.row * TILE_SIZE;
        ctx.save();
        ctx.fillStyle = check.ok ? 'rgba(255, 213, 74, 0.18)' : 'rgba(255, 72, 72, 0.16)';
        ctx.fillRect(hx + 1, hy + 1, TILE_SIZE - 2, TILE_SIZE - 2);
        ctx.strokeStyle = check.ok ? '#ffd54a' : '#ff5c5c';
        ctx.lineWidth = 1.5;
        if (!check.ok) ctx.setLineDash([4, 3]);
        ctx.strokeRect(hx + 1.5, hy + 1.5, TILE_SIZE - 3, TILE_SIZE - 3);
        ctx.restore();
      }

      ctx.restore();
      ctx.restore();
    },
  };
}
