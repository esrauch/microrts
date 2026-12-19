/**
 * Maximalist Heavy Metal (1981) Retro Pixel-Art Canvas 2D Renderer for GET TO DA CHOPPAH —
 * Zero-Steering, 0.5-APM Cuphead Timed Auto-Runner Edition.
 *
 * Key visual systems:
 * - Procedural infinite scrolling fortress highway (`tx` in [13..23] around `HIGHWAY_X = 18`),
 *   supporting both 3 handcrafted forts and infinite Endless biome cycling with zero memory bloat.
 * - Long forward sightline camera (`cam.y = b.pos.y - 4.4`) placing the Berserker in the lower third
 *   so incoming set-pieces and moving Pink Orbs / Molten Laser Bars are readable ~2.4s ahead!
 * - Diegetic Heavy-Metal Strike-Zone Sweet-Spot Arc right ahead of the Berserker, blazing bright
 *   Pink / Orange / Cyan / Emerald when a threat enters the perfect counter window.
 * - All 6 choreographed set-pieces, Pacing Mega-Boss telegraphs (`pink_orb`, `orange_wave`,
 *   `cyan_lock`), Drop-Choppah Extraction Gunship, 1.45x towering `GOD-BERSERK` mode,
 *   all 5 bespoke enemy death animations, decals, and 2.5D pixel particles!
 */
import { getFrenzyTierIndex } from '../game/choppah_sim';
import { HIGHWAY_X } from '../game/choppah_stages';
import type {
  BerserkerAction,
  ChoppahAftermathDecal,
  ChoppahDeathAnim,
  ChoppahRunState,
  ChoppahSetPiece,
  CounterColor,
  PacingBossState,
} from '../game/choppah_types';
import type { PaintedArtBank } from './art_bank';

const RETRO_TILE_PX = 22;
const ROAD_MIN_X = HIGHWAY_X - 5; // 13
const ROAD_MAX_X = HIGHWAY_X + 5; // 23

export interface ChoppahCamera {
  x: number;
  y: number;
  tilePxOnScreen: number;
  viewW: number;
  viewH: number;
}

let retroBuf: HTMLCanvasElement | null = null;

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

function posMod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

function colorHex(c: CounterColor | null): string {
  switch (c) {
    case 'pink':
      return '#f472b6';
    case 'orange':
      return '#fb923c';
    case 'cyan':
      return '#38bdf8';
    case 'emerald':
      return '#4ade80';
    default:
      return '#facc15';
  }
}

export function createChoppahCamera(run: ChoppahRunState): ChoppahCamera {
  return {
    x: HIGHWAY_X,
    y: run.berserker.pos.y - 4.4,
    tilePxOnScreen: 42,
    viewW: 1280,
    viewH: 800,
  };
}

export function updateChoppahCamera(
  cam: ChoppahCamera,
  run: ChoppahRunState,
  viewW: number,
  viewH: number,
  _dt: number,
): void {
  cam.viewW = viewW;
  cam.viewH = viewH;
  cam.tilePxOnScreen = viewW < 640 ? 28 : 40;
  const leadAhead = viewW < 640 ? 4.8 : 4.2;
  cam.x = HIGHWAY_X;
  cam.y = run.berserker.pos.y - leadAhead;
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

function drawProceduralHighway(
  rctx: CanvasRenderingContext2D,
  run: ChoppahRunState,
  art: PaintedArtBank,
  leftWorld: number,
  topWorld: number,
  tilesX: number,
  tilesY: number,
  wx: (x: number) => number,
  wy: (y: number) => number,
): void {
  const texGround =
    run.biome === 'volcanic_scrap'
      ? (art.crusade.biomes.volcanic ?? art.terrainAsh)
      : run.biome === 'gilded_foundry'
        ? (art.crusade.biomes.foundry ?? art.terrainSteel)
        : (art.crusade.biomes.voidCrater ?? art.terrainAsh);
  const texRoad = art.crusade.biomes.foundry ?? art.terrainSteel;
  const texLava = art.terrainLava;

  const tx0 = Math.floor(leftWorld) - 1;
  const tx1 = Math.ceil(leftWorld + tilesX) + 1;
  const ty0 = Math.floor(topWorld) - 1;
  const ty1 = Math.ceil(topWorld + tilesY) + 1;

  for (let ty = ty0; ty <= ty1; ty++) {
    const py = Math.round(wy(ty));
    for (let tx = tx0; tx <= tx1; tx++) {
      const px = Math.round(wx(tx));
      const hash = (((tx * 73856093) ^ (ty * 19349663)) >>> 0) & 255;

      // Outer lava / void abyss outside the fortress ramparts
      if (tx < ROAD_MIN_X - 2 || tx > ROAD_MAX_X + 2) {
        if (texLava) {
          const sx = posMod(
            tx * RETRO_TILE_PX,
            Math.max(RETRO_TILE_PX, texLava.width - RETRO_TILE_PX),
          );
          const sy = posMod(
            ty * RETRO_TILE_PX,
            Math.max(RETRO_TILE_PX, texLava.height - RETRO_TILE_PX),
          );
          rctx.drawImage(
            texLava,
            sx,
            sy,
            RETRO_TILE_PX,
            RETRO_TILE_PX,
            px,
            py,
            RETRO_TILE_PX,
            RETRO_TILE_PX,
          );
          if (run.biome === 'void_crater') {
            rctx.fillStyle = 'rgba(74, 222, 128, 0.35)';
            rctx.fillRect(px, py, RETRO_TILE_PX, RETRO_TILE_PX);
          } else if (run.biome === 'gilded_foundry') {
            rctx.fillStyle = 'rgba(202, 138, 4, 0.22)';
            rctx.fillRect(px, py, RETRO_TILE_PX, RETRO_TILE_PX);
          }
        } else {
          rctx.fillStyle = run.biome === 'void_crater' ? '#14532d' : '#7c2d12';
          rctx.fillRect(px, py, RETRO_TILE_PX, RETRO_TILE_PX);
        }
        continue;
      }

      // Fortress side rampart walls flanking the highway
      if (tx < ROAD_MIN_X || tx > ROAD_MAX_X) {
        rctx.fillStyle = run.biome === 'void_crater' ? '#130e24' : '#18141c';
        rctx.fillRect(px, py, RETRO_TILE_PX, RETRO_TILE_PX);
        rctx.fillStyle = run.biome === 'gilded_foundry' ? '#655636' : '#334155';
        rctx.fillRect(px + 1, py + 1, RETRO_TILE_PX - 2, 5);
        rctx.fillStyle = '#07080d';
        rctx.fillRect(px, py + RETRO_TILE_PX - 4, RETRO_TILE_PX, 4);
        // Hazard curb stripe right along the highway edge
        if (tx === ROAD_MIN_X - 1 || tx === ROAD_MAX_X + 1) {
          rctx.fillStyle = posMod(ty, 2) === 0 ? '#ca8a04' : '#18181b';
          rctx.fillRect(tx === ROAD_MIN_X - 1 ? px + RETRO_TILE_PX - 3 : px, py, 3, RETRO_TILE_PX);
        }
        if ((hash & 7) === 0) {
          rctx.fillStyle = run.biome === 'void_crater' ? '#4ade80' : '#f97316';
          rctx.fillRect(px + 6, py + 9, 3, 2);
        }
        continue;
      }

      // Main highway road deck vs inner shoulder
      const isCenterDeck = tx >= HIGHWAY_X - 3 && tx <= HIGHWAY_X + 3;
      const tex = isCenterDeck ? texRoad : texGround;
      if (tex) {
        const sx = posMod(tx * RETRO_TILE_PX, Math.max(RETRO_TILE_PX, tex.width - RETRO_TILE_PX));
        const sy = posMod(ty * RETRO_TILE_PX, Math.max(RETRO_TILE_PX, tex.height - RETRO_TILE_PX));
        rctx.drawImage(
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
        if (isCenterDeck) {
          rctx.fillStyle =
            run.biome === 'void_crater'
              ? 'rgba(88, 28, 135, 0.22)'
              : run.biome === 'gilded_foundry'
                ? 'rgba(234, 179, 8, 0.14)'
                : 'rgba(234, 88, 12, 0.12)';
          rctx.fillRect(px, py, RETRO_TILE_PX, RETRO_TILE_PX);
        }
      } else {
        rctx.fillStyle = isCenterDeck ? '#323039' : '#241d22';
        rctx.fillRect(px, py, RETRO_TILE_PX, RETRO_TILE_PX);
      }

      // Subtle painted highway center chevrons pointing north!
      if (tx === HIGHWAY_X && posMod(ty, 6) === 0) {
        rctx.fillStyle = 'rgba(250, 204, 21, 0.24)';
        rctx.fillRect(px + 6, py + 8, 10, 2);
        rctx.fillRect(px + 8, py + 6, 6, 2);
      }
    }
  }

  // Draw glowing Lava Chasm trenches across the highway for every visible lava_laser set-piece!
  for (const sp of run.setPieces) {
    if (sp.kind !== 'lava_laser') continue;
    const topChasm = wy(sp.y - 1.35);
    const botChasm = wy(sp.y + 1.35);
    const leftRoad = wx(ROAD_MIN_X);
    const roadW = (ROAD_MAX_X - ROAD_MIN_X + 1) * RETRO_TILE_PX;
    const chH = Math.max(6, Math.round(botChasm - topChasm));

    rctx.save();
    if (texLava) {
      rctx.drawImage(
        texLava,
        0,
        0,
        texLava.width,
        Math.min(texLava.height, chH),
        Math.round(leftRoad),
        Math.round(topChasm),
        Math.round(roadW),
        chH,
      );
    } else {
      rctx.fillStyle = '#c2410c';
      rctx.fillRect(Math.round(leftRoad), Math.round(topChasm), Math.round(roadW), chH);
    }
    rctx.fillStyle = `rgba(251, 146, 60, ${(0.25 + 0.12 * Math.sin(run.elapsed * 9 + sp.id)).toFixed(2)})`;
    rctx.fillRect(Math.round(leftRoad), Math.round(topChasm), Math.round(roadW), chH);
    // Steel hazard lips along top & bottom edges of chasm
    rctx.fillStyle = '#fb923c';
    rctx.fillRect(Math.round(leftRoad), Math.round(topChasm), Math.round(roadW), 3);
    rctx.fillRect(Math.round(leftRoad), Math.round(botChasm) - 3, Math.round(roadW), 3);
    rctx.restore();
  }
}

function drawWorldDecal(
  rctx: CanvasRenderingContext2D,
  d: ChoppahAftermathDecal,
  px: number,
  py: number,
  art: PaintedArtBank,
): void {
  const r = Math.max(8, Math.round(d.radius * RETRO_TILE_PX));
  if (d.kind === 'crater') {
    if (art.vfx.craters) {
      drawGridCell(rctx, art.vfx.craters, 2, 2, d.seed % 2, 0, px, py, r * 2.0, r * 1.8, {
        alpha: 0.82,
      });
    } else {
      rctx.fillStyle = 'rgba(10, 8, 12, 0.65)';
      rctx.beginPath();
      rctx.arc(px, py, r, 0, Math.PI * 2);
      rctx.fill();
    }
  } else if (d.kind === 'scorch') {
    if (art.vfx.craters) {
      drawGridCell(rctx, art.vfx.craters, 2, 2, 0, 1, px, py, r * 1.9, r * 1.7, { alpha: 0.72 });
    }
  } else if (d.kind === 'bisected_remains') {
    if (art.choppah.enemyDeaths) {
      drawGridCell(rctx, art.choppah.enemyDeaths, 4, 4, 3, 0, px, py, 32, 32, {
        flipX: d.seed % 2 === 0,
        alpha: 0.86,
      });
    }
  } else if (d.kind === 'carbon_outline') {
    if (art.choppah.enemyDeaths) {
      drawGridCell(rctx, art.choppah.enemyDeaths, 4, 4, 3, 1, px, py, 28, 28, { alpha: 0.88 });
    }
  } else if (d.kind === 'bunker_ruin') {
    if (art.choppah.bunkersHazards) {
      drawGridCell(rctx, art.choppah.bunkersHazards, 4, 2, 1, 0, px, py, 74, 74, { alpha: 0.94 });
    }
  } else {
    rctx.fillStyle = 'rgba(153, 27, 27, 0.72)';
    for (let i = 0; i < 6; i++) {
      const a = ((d.seed + i * 73) % 628) / 100;
      const distPx = (((d.seed + i * 31) % 100) / 100) * r;
      const sz = 2 + ((d.seed + i) % 4);
      rctx.fillRect(
        Math.round(px + Math.cos(a) * distPx),
        Math.round(py + Math.sin(a) * distPx),
        sz,
        sz,
      );
    }
  }
}

function drawStrikeZone(
  rctx: CanvasRenderingContext2D,
  run: ChoppahRunState,
  wx: (x: number) => number,
  wy: (y: number) => number,
): void {
  const b = run.berserker;
  const isGod = b.godBerserkTimer > 0;
  const isWhiff = b.whiffTimer > 0;
  const left = Math.round(wx(HIGHWAY_X - 3.6));
  const right = Math.round(wx(HIGHWAY_X + 3.6));
  const top = Math.round(wy(b.pos.y - 4.6));
  const bot = Math.round(wy(b.pos.y - 0.6));
  const w = right - left;
  const h = bot - top;

  const sweet = run.activePromptInSweetSpot && !isWhiff && !isGod;
  const col = isGod
    ? '#4ade80'
    : isWhiff
      ? '#64748b'
      : run.activePromptColor
        ? colorHex(run.activePromptColor)
        : '#ca8a04';

  rctx.save();
  if (sweet) {
    const pulse = 0.24 + 0.16 * Math.sin(run.elapsed * 26);
    rctx.fillStyle = col;
    rctx.globalAlpha = pulse;
    rctx.fillRect(left, top, w, h);
    rctx.globalAlpha = 0.98;
    rctx.strokeStyle = col;
    rctx.lineWidth = 3;
    rctx.strokeRect(left, top, w, h);
  } else {
    rctx.fillStyle = isWhiff ? 'rgba(100, 116, 139, 0.12)' : 'rgba(250, 204, 21, 0.06)';
    rctx.fillRect(left, top, w, h);
    rctx.strokeStyle = col;
    rctx.globalAlpha = isWhiff ? 0.45 : run.activePromptColor ? 0.55 : 0.3;
    rctx.lineWidth = 1.5;
    rctx.setLineDash([6, 5]);
    rctx.strokeRect(left, top, w, h);
    rctx.setLineDash([]);
  }

  // Chunky arcade corner brackets on the Strike Zone
  rctx.globalAlpha = sweet ? 1 : 0.65;
  rctx.fillStyle = col;
  const br = 8;
  rctx.fillRect(left - 1, top - 1, br, 2);
  rctx.fillRect(left - 1, top - 1, 2, br);
  rctx.fillRect(right - br + 1, top - 1, br, 2);
  rctx.fillRect(right - 1, top - 1, 2, br);
  rctx.fillRect(left - 1, bot - 1, br, 2);
  rctx.fillRect(left - 1, bot - br + 1, 2, br);
  rctx.fillRect(right - br + 1, bot - 1, br, 2);
  rctx.fillRect(right - 1, bot - br + 1, 2, br);
  rctx.restore();
}

function drawStrikeZoneTag(
  rctx: CanvasRenderingContext2D,
  run: ChoppahRunState,
  wx: (x: number) => number,
  wy: (y: number) => number,
): void {
  const b = run.berserker;
  const isGod = b.godBerserkTimer > 0;
  const isWhiff = b.whiffTimer > 0;
  const sweet = run.activePromptInSweetSpot && !isWhiff && !isGod;
  const cx = Math.round(wx(HIGHWAY_X));
  const bot = Math.round(wy(b.pos.y - 0.6));

  if (sweet && run.activePromptButton) {
    const col = colorHex(run.activePromptColor);
    const tag =
      run.activePromptButton === 'choppa'
        ? 'NOW! [Q] CHOPPA / PARRY!'
        : run.activePromptButton === 'leap'
          ? 'NOW! [W] LEAP KRUMP!'
          : 'NOW! [E] HARPOON RIP!';
    rctx.save();
    rctx.fillStyle = 'rgba(5, 6, 12, 0.94)';
    rctx.fillRect(cx - 58, bot - 11, 116, 11);
    rctx.strokeStyle = col;
    rctx.lineWidth = 1;
    rctx.strokeRect(cx - 58, bot - 11, 116, 11);
    rctx.fillStyle = col;
    rctx.font = '900 7px ui-monospace, monospace';
    rctx.textAlign = 'center';
    rctx.fillText(tag, cx, bot - 3);
    rctx.restore();
  } else if (isWhiff) {
    rctx.save();
    rctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
    rctx.fillRect(cx - 40, bot - 11, 80, 11);
    rctx.fillStyle = '#94a3b8';
    rctx.font = '900 6.5px ui-monospace, monospace';
    rctx.textAlign = 'center';
    rctx.fillText(`WHIFF ${b.whiffTimer.toFixed(1)}s`, cx, bot - 3);
    rctx.restore();
  }
}

function drawSetPiece(
  rctx: CanvasRenderingContext2D,
  sp: ChoppahSetPiece,
  run: ChoppahRunState,
  art: PaintedArtBank,
  wx: (x: number) => number,
  wy: (y: number) => number,
): void {
  const cx = Math.round(wx(HIGHWAY_X));
  const cy = Math.round(wy(sp.y));
  const col = colorHex(sp.color);
  const bh = art.choppah.bunkersHazards;
  const props = art.choppah.props;
  const sheets = art.crusade.sheets;
  const time = run.elapsed;

  // 1. Set-Piece Floor Danger Ring / Sightlines (underneath props!)
  if (!sp.resolved && !sp.hitPlayer) {
    if (sp.kind === 'flame_bunker') {
      // Roaring Molten-Orange Flame Ring encircling the pillbox!
      const rad = Math.round(3.1 * RETRO_TILE_PX);
      rctx.save();
      rctx.strokeStyle = '#f97316';
      rctx.lineWidth = 9;
      rctx.globalAlpha = 0.68 + 0.22 * Math.sin(time * 24);
      rctx.beginPath();
      rctx.arc(cx, cy, rad, 0, Math.PI * 2);
      rctx.stroke();
      rctx.strokeStyle = '#fef08a';
      rctx.lineWidth = 3;
      rctx.globalAlpha = 0.95;
      rctx.beginPath();
      rctx.arc(cx, cy, rad, 0, Math.PI * 2);
      rctx.stroke();
      rctx.restore();
    } else if (sp.kind === 'cyan_bunker') {
      // Crackling Electric-Cyan Forcefield Wall spanning the lane!
      const sr = Math.round(2.7 * RETRO_TILE_PX);
      rctx.save();
      rctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
      rctx.strokeStyle = '#38bdf8';
      rctx.lineWidth = 3;
      rctx.beginPath();
      rctx.arc(cx, cy, sr, 0, Math.PI * 2);
      rctx.fill();
      rctx.stroke();
      rctx.restore();
    } else if (sp.kind === 'pink_rocket' && sp.launched) {
      // Neon-Pink laser sightline straight down the highway once launched!
      rctx.save();
      rctx.strokeStyle = 'rgba(244, 114, 182, 0.55)';
      rctx.lineWidth = 2;
      rctx.setLineDash([6, 4]);
      rctx.beginPath();
      rctx.moveTo(cx, Math.round(wy(sp.y - 1.2)));
      rctx.lineTo(cx, Math.round(wy(run.berserker.pos.y)));
      rctx.stroke();
      rctx.restore();
    } else if (sp.kind === 'barrel_squad') {
      // Crimson-Pink target cleave diamond on the highway
      rctx.save();
      rctx.strokeStyle = 'rgba(244, 114, 182, 0.65)';
      rctx.lineWidth = 2;
      rctx.beginPath();
      rctx.arc(cx, cy, Math.round(2.4 * RETRO_TILE_PX), 0, Math.PI * 2);
      rctx.stroke();
      rctx.restore();
    } else if (sp.kind === 'rampage_altar') {
      const glowR = 26 + Math.sin(time * 7 + sp.id) * 4;
      rctx.save();
      rctx.strokeStyle = 'rgba(74, 222, 128, 0.85)';
      rctx.lineWidth = 2.5;
      rctx.beginPath();
      rctx.arc(cx, cy + 2, glowR, 0, Math.PI * 2);
      rctx.stroke();
      rctx.restore();
    }
  }

  // 2. Render all living visual props & enemies inside this Set-Piece
  for (const v of sp.visuals) {
    if (!v.alive) continue;
    const vx = Math.round(wx(HIGHWAY_X + v.ox));
    const vy = Math.round(wy(sp.y + v.oy));

    if (v.kind === 'pylon') {
      if (bh) {
        drawGridCell(rctx, bh, 4, 2, sp.launched && !sp.resolved ? 3 : 2, 0, vx, vy - 4, 48, 48, {
          flipX: v.ox > 0,
        });
      } else {
        rctx.fillStyle = '#fb923c';
        rctx.fillRect(vx - 8, vy - 16, 16, 28);
      }
      continue;
    }

    if (v.kind === 'bunker') {
      rctx.fillStyle = 'rgba(5, 6, 10, 0.6)';
      rctx.fillRect(vx - 30, vy + 10, 60, 12);
      if (bh) {
        drawGridCell(rctx, bh, 4, 2, 0, 0, vx, vy - 6, 74, 74);
        if (sp.kind === 'cyan_bunker') {
          drawGridCell(rctx, bh, 4, 2, 1, 1, vx, vy + 12, 36, 36, { additive: true });
        }
      } else {
        rctx.fillStyle = '#475569';
        rctx.fillRect(vx - 24, vy - 20, 48, 40);
      }
      continue;
    }

    if (v.kind === 'barrel') {
      rctx.fillStyle = 'rgba(5, 6, 10, 0.55)';
      rctx.fillRect(vx - 10, vy + 5, 20, 5);
      const pulse = Math.floor(time * 12) % 2 === 0;
      if (props) {
        drawGridCell(rctx, props, 4, 2, pulse ? 1 : 0, 0, vx, vy - 4, 34, 34);
      } else {
        rctx.fillStyle = '#ef4444';
        rctx.fillRect(vx - 7, vy - 11, 14, 18);
      }
      continue;
    }

    if (v.kind === 'altar') {
      rctx.fillStyle = 'rgba(5, 6, 10, 0.6)';
      rctx.fillRect(vx - 16, vy + 8, 32, 8);
      if (props) {
        drawGridCell(rctx, props, 4, 2, 0, 1, vx, vy - 8, 52, 52);
      } else {
        rctx.fillStyle = '#4ade80';
        rctx.fillRect(vx - 12, vy - 16, 24, 28);
      }
      continue;
    }

    // Enemy sprites facing south toward the charging Berserker!
    const img =
      v.kind === 'walker'
        ? sheets.siege_walker
        : v.kind === 'warden'
          ? sheets.shield_warden
          : sheets.tin_trooper;
    const sz = v.kind === 'walker' ? 60 : v.kind === 'warden' ? 40 : 32;
    rctx.fillStyle = 'rgba(5, 6, 10, 0.55)';
    rctx.fillRect(vx - Math.round(sz * 0.28), vy + 5, Math.round(sz * 0.56), 6);
    if (img) {
      const frame = Math.floor(time * 5 + sp.id) % 2 === 0 ? 0 : 3;
      drawGridCell(rctx, img, 4, 1, frame, 0, vx, vy - Math.round(sz * 0.25), sz, sz);
    } else {
      rctx.fillStyle = '#ef4444';
      rctx.fillRect(vx - 7, vy - 10, 14, 18);
    }

    // Electric Cyan frontal shield arc on Wardens
    if (v.kind === 'warden' && !sp.resolved) {
      rctx.save();
      rctx.strokeStyle = '#38bdf8';
      rctx.lineWidth = 2.5;
      rctx.beginPath();
      rctx.arc(vx, vy + 2, 16, 0.2, Math.PI - 0.2);
      rctx.stroke();
      rctx.restore();
    }
  }

  // 3. Moving Set-Piece Threats (Molten-Orange Laser Sweep Bar & Neon-Pink Parry Mega-Orb!)
  if (sp.kind === 'lava_laser' && !sp.resolved && !sp.hitPlayer) {
    const x0 = wx(HIGHWAY_X - 4.7);
    const x1 = wx(HIGHWAY_X + 4.7);
    const ly = wy(sp.threatY);
    rctx.save();
    rctx.globalCompositeOperation = 'lighter';
    rctx.strokeStyle = '#f97316';
    rctx.lineWidth = 13 + Math.sin(time * 32) * 2;
    rctx.beginPath();
    rctx.moveTo(x0, ly);
    rctx.lineTo(x1, ly);
    rctx.stroke();
    rctx.strokeStyle = '#fef08a';
    rctx.lineWidth = 4;
    rctx.stroke();
    rctx.restore();
  }

  if (sp.kind === 'pink_rocket' && sp.launched && !sp.reflectedHit && !sp.hitPlayer) {
    const oy = wy(sp.threatY);
    const pulseR = 19 + Math.sin(time * 24 + sp.id) * 3;
    rctx.save();
    rctx.strokeStyle = sp.reflected ? '#4ade80' : '#f472b6';
    rctx.lineWidth = 3;
    rctx.beginPath();
    rctx.arc(cx, oy, pulseR, 0, Math.PI * 2);
    rctx.stroke();
    rctx.restore();
    if (bh) {
      drawGridCell(rctx, bh, 4, 2, 0, 1, cx, oy, sp.reflected ? 44 : 36, sp.reflected ? 44 : 36, {
        angle: time * 7,
        bright: sp.reflected,
      });
    } else {
      rctx.fillStyle = sp.reflected ? '#4ade80' : '#f472b6';
      rctx.beginPath();
      rctx.arc(cx, oy, 11, 0, Math.PI * 2);
      rctx.fill();
    }
  }

  // 4. Crisp Color-Coded Callout Pill beneath unresolved Set-Piece
  if (!sp.resolved && !sp.hitPlayer) {
    const tagY = cy + 28;
    rctx.fillStyle = 'rgba(5, 6, 12, 0.88)';
    rctx.fillRect(cx - 42, tagY - 8, 84, 11);
    rctx.strokeStyle = col;
    rctx.lineWidth = 1;
    rctx.strokeRect(cx - 42, tagY - 8, 84, 11);
    rctx.fillStyle = col;
    rctx.font = '900 6.5px ui-monospace, monospace';
    rctx.textAlign = 'center';
    rctx.fillText(sp.label, cx, tagY);
  }
}

function drawPacingBoss(
  rctx: CanvasRenderingContext2D,
  boss: PacingBossState,
  run: ChoppahRunState,
  art: PaintedArtBank,
  wx: (x: number) => number,
  wy: (y: number) => number,
): void {
  const bx = Math.round(wx(boss.pos.x));
  const by = Math.round(wy(boss.pos.y));
  const time = run.elapsed;
  const bh = art.choppah.bunkersHazards;

  // Ground shadow
  rctx.fillStyle = 'rgba(5, 6, 10, 0.65)';
  rctx.fillRect(bx - 36, by + 16, 72, 14);

  // Boss Sprite
  const img =
    boss.kind === 'boss_void_maw' ? art.crusade.sheets.void_maw : art.crusade.sheets.siege_walker;
  const sz = boss.kind === 'boss_void_maw' ? 112 : 96;
  const wobbleX = boss.phase === 'staggered' ? Math.sin(time * 45) * 4 : 0;
  const frame =
    boss.phase === 'windup' || boss.phase === 'active' ? 3 : 1 + (Math.floor(time * 5) % 2);
  if (img) {
    drawGridCell(rctx, img, 4, 1, frame, 0, bx + wobbleX, by - 12, sz, sz, {
      bright: boss.hitFlash > 0 || (boss.phase === 'windup' && Math.floor(time * 16) % 2 === 0),
    });
  } else {
    rctx.fillStyle = '#dc2626';
    rctx.fillRect(bx - 28, by - 36, 56, 56);
  }

  // Boss Telegraphed Attack Visuals!
  if (boss.phase === 'windup' || (boss.phase === 'active' && !boss.attackCountered)) {
    if (boss.attackKind === 'pink_orb') {
      const oy = wy(boss.attackThreatY);
      // Dashed Neon-Pink sightline
      rctx.save();
      rctx.strokeStyle = 'rgba(244, 114, 182, 0.65)';
      rctx.lineWidth = 2;
      rctx.setLineDash([6, 4]);
      rctx.beginPath();
      rctx.moveTo(bx, by + 16);
      rctx.lineTo(bx, wy(run.berserker.pos.y));
      rctx.stroke();
      rctx.restore();

      const orbSz = boss.phase === 'windup' ? 28 + Math.sin(time * 24) * 6 : 44;
      rctx.save();
      rctx.strokeStyle = '#f472b6';
      rctx.lineWidth = 3;
      rctx.beginPath();
      rctx.arc(bx, oy, orbSz * 0.62, 0, Math.PI * 2);
      rctx.stroke();
      rctx.restore();
      if (bh) {
        drawGridCell(rctx, bh, 4, 2, 0, 1, bx, oy, orbSz, orbSz, { angle: time * 9 });
      }
    } else if (boss.attackKind === 'orange_wave') {
      const ly = wy(boss.attackThreatY);
      const x0 = wx(HIGHWAY_X - 4.8);
      const x1 = wx(HIGHWAY_X + 4.8);
      rctx.save();
      if (boss.phase === 'windup') {
        rctx.strokeStyle = 'rgba(251, 146, 60, 0.85)';
        rctx.lineWidth = 3;
        rctx.setLineDash([7, 4]);
        rctx.beginPath();
        rctx.moveTo(x0, ly);
        rctx.lineTo(x1, ly);
        rctx.stroke();
      } else {
        rctx.globalCompositeOperation = 'lighter';
        rctx.strokeStyle = '#f97316';
        rctx.lineWidth = 15 + Math.sin(time * 34) * 2;
        rctx.beginPath();
        rctx.moveTo(x0, ly);
        rctx.lineTo(x1, ly);
        rctx.stroke();
        rctx.strokeStyle = '#fef08a';
        rctx.lineWidth = 5;
        rctx.stroke();
      }
      rctx.restore();
    } else {
      // cyan_lock: Crackling Electric-Cyan Chest Lock Barrier + Vertical Targeting Beam!
      const lockR = boss.phase === 'active' ? 42 + Math.sin(time * 28) * 4 : 34;
      rctx.save();
      rctx.fillStyle =
        boss.phase === 'active' ? 'rgba(56, 189, 248, 0.28)' : 'rgba(56, 189, 248, 0.14)';
      rctx.strokeStyle = '#38bdf8';
      rctx.lineWidth = boss.phase === 'active' ? 4 : 2;
      rctx.beginPath();
      rctx.arc(bx, by - 4, lockR, 0, Math.PI * 2);
      rctx.fill();
      rctx.stroke();

      // Charging vertical beam line down toward Berserker
      rctx.strokeStyle = boss.phase === 'active' ? '#38bdf8' : 'rgba(56, 189, 248, 0.55)';
      rctx.lineWidth = boss.phase === 'active' ? 4 : 1.5;
      rctx.setLineDash(boss.phase === 'active' ? [] : [5, 5]);
      rctx.beginPath();
      rctx.moveTo(bx, by + 22);
      rctx.lineTo(bx, wy(run.berserker.pos.y));
      rctx.stroke();
      rctx.restore();

      if (bh) {
        drawGridCell(rctx, bh, 4, 2, 1, 1, bx, by + 4, 42, 42, { additive: true });
      }
    }
  }

  // Boss Floating Telegraph Pill
  const hint =
    boss.phase === 'staggered'
      ? 'STAGGERED!!'
      : boss.phase === 'pacing'
        ? boss.name
        : boss.attackKind === 'pink_orb'
          ? 'PARRY PINK!! [Q]'
          : boss.attackKind === 'orange_wave'
            ? 'LEAP ORANGE!! [W]'
            : boss.phase === 'active'
              ? 'HARPOON CYAN NOW!! [E]'
              : 'CHARGING CYAN LOCK...';
  const hCol =
    boss.phase === 'staggered'
      ? '#4ade80'
      : boss.phase === 'pacing'
        ? '#facc15'
        : boss.attackKind === 'pink_orb'
          ? '#f472b6'
          : boss.attackKind === 'orange_wave'
            ? '#fb923c'
            : '#38bdf8';
  rctx.fillStyle = 'rgba(5, 6, 12, 0.9)';
  rctx.fillRect(bx - 56, by - 58, 112, 12);
  rctx.strokeStyle = hCol;
  rctx.lineWidth = 1;
  rctx.strokeRect(bx - 56, by - 58, 112, 12);
  rctx.fillStyle = hCol;
  rctx.font = '900 7px ui-monospace, monospace';
  rctx.textAlign = 'center';
  rctx.fillText(hint, bx, by - 50);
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
    case 'god_roar':
      return [2, 3];
    case 'whiff':
      return [1, 0];
    case 'stumble':
      return [0, 0];
    default:
      return [0, 0];
  }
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
      ? 78
      : da.enemyKind === 'walker'
        ? 54
        : da.enemyKind === 'warden'
          ? 42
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
  const bottomWorld = topWorld + tilesY;
  const wx = (x: number): number => (x - leftWorld) * RETRO_TILE_PX;
  const wy = (y: number): number => (y - topWorld) * RETRO_TILE_PX;

  // 1. Infinite Scrolling Heavy Metal Fortress Highway + Lava Chasms
  rctx.fillStyle = '#07060b';
  rctx.fillRect(0, 0, rw, rh);
  drawProceduralHighway(rctx, run, art, leftWorld, topWorld, tilesX, tilesY, wx, wy);

  // 2. Visible Persistent Battle-Aftermath Decals
  for (const d of run.decals) {
    if (d.y < topWorld - 5 || d.y > bottomWorld + 5) continue;
    drawWorldDecal(rctx, d, Math.round(wx(d.x)), Math.round(wy(d.y)), art);
  }

  // 3. Diegetic Heavy-Metal Strike-Zone Sweet-Spot Arc right ahead of Berserker!
  drawStrikeZone(rctx, run, wx, wy);

  // 4. Drop-Choppah Extraction Gunship (when Stage Boss is obliterated!)
  if (run.dropChoppahY !== null) {
    const cxPad = Math.round(wx(HIGHWAY_X));
    const cyPad = Math.round(wy(run.dropChoppahY));
    const padPulse = 0.45 + 0.35 * Math.sin(run.elapsed * 10);
    rctx.save();
    rctx.fillStyle = `rgba(74, 222, 128, ${(padPulse * 0.42).toFixed(2)})`;
    rctx.strokeStyle = '#4ade80';
    rctx.lineWidth = 3;
    rctx.beginPath();
    rctx.arc(cxPad, cyPad, 3.2 * RETRO_TILE_PX, 0, Math.PI * 2);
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
        96,
        96,
      );
    }
    rctx.fillStyle = 'rgba(5, 7, 12, 0.9)';
    rctx.fillRect(cxPad - 44, cyPad + 24, 88, 11);
    rctx.fillStyle = '#4ade80';
    rctx.font = '900 7px ui-monospace, monospace';
    rctx.textAlign = 'center';
    rctx.fillText('BOARD CHOPPAH!!', cxPad, cyPad + 32);
  }

  // 5. Choreographed Set-Pieces
  for (const sp of run.setPieces) {
    if (sp.y < topWorld - 7 || sp.y > bottomWorld + 7) continue;
    drawSetPiece(rctx, sp, run, art, wx, wy);
  }

  // 6. Pacing Mega-Boss Showdown!
  if (run.boss) {
    drawPacingBoss(rctx, run.boss, run, art, wx, wy);
  }

  // 6b. Strike-Zone NOW!/WHIFF Tag drawn above set-pieces so bunkers never occlude it!
  drawStrikeZoneTag(rctx, run, wx, wy);

  // 7. Bespoke 5-Mode Enemy Death Animations
  for (const da of run.deathAnims) {
    drawEnemyDeathAnim(rctx, da, wx(da.pos.x), wy(da.pos.y), art);
  }

  // 8. Evolving Waaagh! Floor Aura & Speed Afterimages
  const b = run.berserker;
  const isGod = b.godBerserkTimer > 0;
  const bx = wx(b.pos.x);
  const by = wy(b.pos.y);
  const tierIdx = getFrenzyTierIndex(run.frenzyRank);
  if ((tierIdx >= 2 || isGod) && art.choppah.vfx) {
    const auraSz = (isGod ? 98 : 48 + tierIdx * 8) + Math.sin(run.elapsed * 14) * 5;
    drawGridCell(rctx, art.choppah.vfx, 4, 2, 3, 1, bx, by + 6, auraSz, auraSz * 0.72, {
      alpha: isGod ? 0.92 : 0.42 + tierIdx * 0.1,
      additive: true,
    });
  }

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
        54,
        54,
        { alpha: frac * 0.45, additive: true },
      );
    }
  }

  // 9. Immortal Space Orc Berserker!
  {
    const godScale = isGod ? 1.45 : 1.0;
    const shScale = Math.max(0.35, 1 - b.z * 0.08) * godScale;
    rctx.fillStyle = 'rgba(5, 6, 10, 0.6)';
    rctx.fillRect(
      Math.round(bx - 12 * shScale),
      Math.round(by + 6),
      Math.round(24 * shScale),
      Math.round(7 * shScale),
    );

    if (b.action === 'spin' && art.choppah.vfx) {
      const spinCell = Math.floor(run.elapsed * 22) % 2;
      drawGridCell(
        rctx,
        art.choppah.vfx,
        4,
        2,
        spinCell === 0 ? 3 : 0,
        spinCell === 0 ? 0 : 1,
        bx,
        by,
        106 * godScale,
        106 * godScale,
        { angle: run.elapsed * 16, additive: true },
      );
    }

    const drawY = by - b.z * 14 - 4;
    const leapFrac = b.leapTimer > 0 ? 1 - b.leapTimer / Math.max(0.01, b.leapDuration) : 0;
    const actionFrac = b.actionTimer > 0 ? 1 - b.actionTimer / Math.max(0.01, b.actionDuration) : 0;
    const brightFlash =
      (b.armorCrackTimer > 0 && Math.floor(run.elapsed * 28) % 2 === 0) ||
      (isGod && Math.floor(run.elapsed * 14) % 2 === 0);
    const whiffTilt = b.whiffTimer > 0 ? -0.18 : b.stumbleTimer > 0 ? 0.24 : 0;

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
        Math.round(54 * godScale),
        Math.round(54 * godScale),
        { angle: whiffTilt, alpha: b.whiffTimer > 0 ? 0.78 : 1, bright: brightFlash },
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
        Math.round(60 * godScale),
        Math.round(60 * godScale),
        { angle: whiffTilt, alpha: b.whiffTimer > 0 ? 0.78 : 1, bright: brightFlash },
      );
    } else {
      rctx.fillStyle = '#4ade80';
      rctx.fillRect(Math.round(bx - 10), Math.round(drawY - 12), 20, 24);
    }
  }

  // 10. Heavy Metal Combat VFX (Giant Slash Arcs, EX Mega-Waves, Harpoon Chains, Shield Shatters, Novas!)
  for (const v of run.vfx) {
    const frac = Math.min(1, v.age / Math.max(0.01, v.duration));
    const vx = wx(v.pos.x);
    const vy = wy(v.pos.y);

    if (v.kind === 'slash_arc' && art.choppah.vfx) {
      const col = Math.min(2, v.variant ?? 0);
      const sz = Math.max(60, (v.radius ?? 3.4) * RETRO_TILE_PX * 1.15);
      drawGridCell(rctx, art.choppah.vfx, 4, 2, col, 0, vx, vy, sz, sz, {
        angle: v.angle ?? -Math.PI / 2,
        alpha: 1 - frac * 0.75,
        additive: true,
      });
    } else if (v.kind === 'ex_wave') {
      const ty = v.targetPos ? wy(v.targetPos.y) : vy - 180;
      const curY = vy + (ty - vy) * frac;
      if (art.choppah.bunkersHazards) {
        drawGridCell(rctx, art.choppah.bunkersHazards, 4, 2, 2, 1, vx, curY, 110, 110, {
          angle: -Math.PI / 2,
          alpha: 1 - frac * 0.45,
          additive: true,
        });
      } else {
        rctx.fillStyle = '#4ade80';
        rctx.fillRect(Math.round(vx - 26), Math.round(curY - 16), 52, 32);
      }
    } else if (v.kind === 'volatile_skull' && art.choppah.vfx) {
      const sz = Math.max(48, (v.radius ?? 3.5) * RETRO_TILE_PX * (0.7 + frac * 1.1));
      drawGridCell(rctx, art.choppah.vfx, 4, 2, 1, 1, vx, vy, sz, sz, {
        alpha: 1 - frac * 0.85,
        additive: true,
      });
    } else if (v.kind === 'comet_nova' && art.choppah.vfx) {
      const sz = Math.max(76, (v.radius ?? 5.0) * RETRO_TILE_PX * (0.65 + frac * 1.3));
      drawGridCell(rctx, art.choppah.vfx, 4, 2, 2, 1, vx, vy, sz, sz, {
        alpha: 1 - frac * 0.85,
        additive: true,
      });
    } else if (v.kind === 'explosion') {
      const sz = Math.max(42, (v.radius ?? 3.2) * RETRO_TILE_PX * 1.45);
      if (art.vfx.explosion) {
        const idx = Math.min(7, Math.floor(frac * 8));
        drawGridCell(rctx, art.vfx.explosion, 4, 2, idx % 4, Math.floor(idx / 4), vx, vy, sz, sz);
      }
    } else if (v.kind === 'parry_flash' || v.kind === 'shield_shatter') {
      const r = (v.radius ?? 3.4) * RETRO_TILE_PX * (0.4 + frac * 0.9);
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
      const r = (v.radius ?? 3.6) * RETRO_TILE_PX * (0.35 + frac * 0.8);
      rctx.save();
      rctx.globalAlpha = Math.max(0, 1 - frac);
      rctx.strokeStyle = v.color ?? '#fb923c';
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
      rctx.strokeStyle = '#38bdf8';
      rctx.lineWidth = 3.5;
      rctx.setLineDash([5, 3]);
      rctx.beginPath();
      rctx.moveTo(vx, vy);
      rctx.lineTo(tx, ty);
      rctx.stroke();
      rctx.restore();
      if (art.choppah.props) {
        drawGridCell(rctx, art.choppah.props, 4, 2, 3, 1, tx, ty, 34, 34, { angle: ang });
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

  // 11. 2.5D Physics Pixel Particles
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

  // Screen-Edge Heavy Metal Vignettes (Pink Parry Flash, Emerald God-Berserk, Crimson Hit!)
  if (run.parryFlashTimer > 0) {
    ctx.fillStyle = `rgba(244, 114, 182, ${(run.parryFlashTimer * 0.42).toFixed(2)})`;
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
    const sy = (v.pos.y - topWorld) * cam.tilePxOnScreen - 24 - frac * 34;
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
  ctx.restore();
}
