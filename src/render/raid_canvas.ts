/**
 * Crisp 1-Screen Full-Arena Retro Pixel-Art Canvas 2D Renderer for IRON VANGUARD.
 * - Fits the entire 18x24 portrait boss arena cleanly between the top Boss HUD and bottom 8-Button
 *   Master Bar on both 1280x800 desktop and 375x812 mobile portrait.
 * - Draws Battleheart drag-tether lines, Empty-Ground Move-All previews, armed Meteor/Grav-Shove
 *   reticles, geometric radial-fill AoE telegraphs, Sister Astra's emerald Auto-Heal Beam,
 *   Socket-RTS Control Ring capture arcs, destructible Pillars, glowing Plasma Coils,
 *   bespoke Heavy Metal Hero & Boss sprites, friendly Scrap Boyz, trash mobs, and combat callouts!
 */
import { ARENA_H, ARENA_W } from '../game/raid_bosses';
import { SKILL_MAP } from '../game/raid_relics';
import type {
  ArenaProp,
  ArenaTelegraph,
  ControlRing,
  HeroId,
  HeroState,
  RaidRunState,
  SkillId,
  Vec2,
} from '../game/raid_types';
import type { PaintedArtBank } from './art_bank';

export interface RaidViewport {
  readonly viewW: number;
  readonly viewH: number;
  readonly tilePx: number;
  readonly offsetX: number;
  readonly offsetY: number;
}

export interface RaidDragSnap {
  readonly kind: 'enemy' | 'ally' | 'ring';
  readonly pos: Vec2;
  readonly radius: number;
  readonly label: string;
}

export interface RaidUiOverlayState {
  readonly selectedHeroId: HeroId | null;
  readonly dragHeroId: HeroId | null;
  readonly dragWorld: Vec2 | null;
  readonly dragSnap: RaidDragSnap | null;
  readonly armedSkillId: SkillId | null;
  readonly pointerWorld: Vec2 | null;
}

export function computeRaidViewport(viewW: number, viewH: number): RaidViewport {
  const isMobile = viewW < 640;
  const topPad = isMobile ? 126 : 84;
  const botPad = isMobile ? 142 : 94;
  const sidePad = isMobile ? 6 : 16;
  const availW = Math.max(120, viewW - sidePad * 2);
  const availH = Math.max(120, viewH - topPad - botPad);
  const tilePx = Math.min(availW / ARENA_W, availH / ARENA_H);
  const offsetX = (viewW - ARENA_W * tilePx) * 0.5;
  const offsetY = topPad + (availH - ARENA_H * tilePx) * 0.5;
  return { viewW, viewH, tilePx, offsetX, offsetY };
}

export function screenToArena(vp: RaidViewport, sx: number, sy: number): Vec2 {
  return {
    x: (sx - vp.offsetX) / vp.tilePx,
    y: (sy - vp.offsetY) / vp.tilePx,
  };
}

export function arenaToScreen(vp: RaidViewport, pos: Vec2): Vec2 {
  return {
    x: vp.offsetX + pos.x * vp.tilePx,
    y: vp.offsetY + pos.y * vp.tilePx,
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
  opts?: { flipX?: boolean; alpha?: number; bright?: boolean; additive?: boolean; angle?: number },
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
  if (opts?.bright) ctx.filter = 'brightness(2.2)';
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

function drawHpBar(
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
  ctx.fillStyle = '#05060a';
  ctx.fillRect(x - 1, iy - 1, w + 2, 6);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(x, iy, w, 4);
  const fill = Math.max(0, Math.min(w, Math.round((hp / Math.max(1, maxHp)) * w)));
  ctx.fillStyle = color;
  ctx.fillRect(x, iy, fill, 4);
  if (shield > 0) {
    const sw = Math.max(2, Math.min(w, Math.round((shield / Math.max(1, maxHp)) * w)));
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(x, iy, sw, 2);
  }
}

function drawArenaFloor(
  ctx: CanvasRenderingContext2D,
  vp: RaidViewport,
  run: RaidRunState,
  art: PaintedArtBank,
): void {
  const { offsetX, offsetY, tilePx } = vp;
  const aw = ARENA_W * tilePx;
  const ah = ARENA_H * tilePx;

  // Deep volcanic/foundry outer backdrop
  ctx.fillStyle = run.biome === 'gilded_foundry' ? '#0b0a12' : '#0a070c';
  ctx.fillRect(0, 0, vp.viewW, vp.viewH);

  // Subtle lava perimeter glow behind arena walls
  if (art.terrainLava) {
    ctx.save();
    ctx.globalAlpha = 0.25;
    const pat = ctx.createPattern(art.terrainLava, 'repeat');
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, vp.viewW, vp.viewH);
    }
    ctx.restore();
  }

  // Main Arena Deck (supports volcanic_scrap, gilded_foundry, and void_crater!)
  const floorTex =
    run.biome === 'gilded_foundry'
      ? (art.crusade.biomes.foundry ?? art.terrainSteel)
      : run.biome === 'void_crater'
        ? (art.crusade.biomes.voidCrater ?? art.terrainAsh)
        : (art.crusade.biomes.volcanic ?? art.terrainAsh);

  ctx.save();
  ctx.beginPath();
  ctx.rect(offsetX, offsetY, aw, ah);
  ctx.clip();
  if (floorTex) {
    const pat = ctx.createPattern(floorTex, 'repeat');
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(offsetX, offsetY, aw, ah);
    }
  } else {
    ctx.fillStyle = '#241e26';
    ctx.fillRect(offsetX, offsetY, aw, ah);
  }
  // Subtle tactical grid & center medallion for crisp spatial reading
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.06)';
  ctx.lineWidth = 1;
  for (let x = 2; x < ARENA_W; x += 2) {
    const px = offsetX + x * tilePx;
    ctx.beginPath();
    ctx.moveTo(px, offsetY);
    ctx.lineTo(px, offsetY + ah);
    ctx.stroke();
  }
  for (let y = 2; y < ARENA_H; y += 2) {
    const py = offsetY + y * tilePx;
    ctx.beginPath();
    ctx.moveTo(offsetX, py);
    ctx.lineTo(offsetX + aw, py);
    ctx.stroke();
  }
  ctx.restore();

  // Heavy-Metal Iron Border Frame (+ Glowing Lava / Void Trench Hazard Rim on Boss 3 & 5!)
  if (run.hasLavaEdges) {
    const rimPulse = 0.5 + 0.35 * Math.sin(run.elapsed * 5);
    const rimCol =
      run.biome === 'void_crater'
        ? `rgba(168, 85, 247, ${rimPulse.toFixed(2)})`
        : `rgba(249, 115, 22, ${rimPulse.toFixed(2)})`;
    ctx.save();
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = Math.max(8, Math.round(tilePx * 0.45));
    ctx.strokeRect(offsetX + 4, offsetY + 4, aw - 8, ah - 8);
    ctx.restore();
  }
  ctx.strokeStyle =
    run.biome === 'gilded_foundry'
      ? '#ca8a04'
      : run.biome === 'void_crater'
        ? '#a855f7'
        : '#ea580c';
  ctx.lineWidth = 3;
  ctx.strokeRect(offsetX, offsetY, aw, ah);
}

function drawDecals(
  ctx: CanvasRenderingContext2D,
  vp: RaidViewport,
  run: RaidRunState,
  art: PaintedArtBank,
): void {
  if (run.decals.length === 0) return;
  const { offsetX, offsetY, tilePx } = vp;
  ctx.save();
  ctx.beginPath();
  ctx.rect(offsetX, offsetY, ARENA_W * tilePx, ARENA_H * tilePx);
  ctx.clip();
  for (const d of run.decals) {
    const s = arenaToScreen(vp, { x: d.x, y: d.y });
    const sz = d.radius * tilePx * 2.15;
    if (art.vfx.craters) {
      const col = d.kind === 'rubble' ? 1 : d.kind === 'scorch' ? 0 : d.seed % 2;
      const row = d.kind === 'crater' ? 0 : 1;
      drawGridCell(ctx, art.vfx.craters, 2, 2, col, row, s.x, s.y, sz, sz, {
        alpha: d.kind === 'scorch' ? 0.56 : 0.72,
        angle: ((d.seed % 8) / 8) * Math.PI * 2,
      });
    } else {
      ctx.fillStyle = d.kind === 'scorch' ? 'rgba(15, 10, 12, 0.45)' : 'rgba(30, 26, 36, 0.55)';
      ctx.beginPath();
      ctx.arc(s.x, s.y, d.radius * tilePx * 0.78, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawControlRing(
  ctx: CanvasRenderingContext2D,
  vp: RaidViewport,
  ring: ControlRing,
  time: number,
  art: PaintedArtBank,
): void {
  const s = arenaToScreen(vp, ring.pos);
  const r = ring.radius * vp.tilePx;
  const col = ring.contested
    ? '#ef4444'
    : ring.mode === 'charge_trigger'
      ? ring.actionTimer > 0
        ? '#64748b'
        : '#38bdf8'
      : ring.mode === 'hold_power'
        ? ring.owner === 'player'
          ? '#facc15'
          : '#38bdf8'
        : ring.owner === 'player'
          ? ring.kind === 'war_gate'
            ? '#4ade80'
            : ring.kind === 'rail_turret'
              ? '#facc15'
              : '#38bdf8'
          : '#94a3b8';

  ctx.save();
  // Soft inner fill
  ctx.fillStyle =
    ring.owner === 'player'
      ? ring.kind === 'war_gate'
        ? 'rgba(74, 222, 128, 0.19)'
        : ring.kind === 'rail_turret'
          ? 'rgba(250, 204, 21, 0.17)'
          : 'rgba(56, 189, 248, 0.18)'
      : 'rgba(148, 163, 184, 0.09)';
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.fill();

  // Animated rotating inner tactical rune circle
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(time * (ring.owner === 'player' ? 0.55 : 0.22) * (ring.id % 2 === 0 ? 1 : -1));
  ctx.strokeStyle = col;
  ctx.globalAlpha = ring.owner === 'player' ? 0.52 : 0.28;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Base dashed/solid ring border
  ctx.strokeStyle = col;
  ctx.lineWidth = ring.owner === 'player' ? 3 : 2;
  if (ring.owner !== 'player') ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Radial Capture Progress Arc (0..1)
  if (ring.progress > 0.01) {
    ctx.strokeStyle = ring.contested ? '#ef4444' : '#4ade80';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r + 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ring.progress);
    ctx.stroke();
  }

  // Soft additive energy aura beneath owned Socket Structure
  if (ring.owner === 'player' && !ring.contested) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.2 + 0.1 * Math.sin(time * 5 + ring.id);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(s.x, s.y, vp.tilePx * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Center Bespoke Socket-RTS Structure Sprite (`art.raid.props` Row 1: col 0 War-Gate, col 1 Turret, col 2 Chrono-Shrine)
  if (art.raid.props) {
    const propCol =
      ring.kind === 'war_gate'
        ? 0
        : ring.kind === 'rail_turret' || ring.kind === 'ion_strike'
          ? 1
          : 2;
    const sz = vp.tilePx * (ring.kind === 'war_gate' ? 2.25 : 2.05);
    const hoverBob =
      ring.kind === 'overclock' || ring.kind === 'aegis_well'
        ? Math.sin(time * 3.8 + ring.id) * 3.5
        : ring.owner === 'player'
          ? Math.sin(time * 4.5 + ring.id) * 1.2
          : 0;
    const isLit =
      ring.owner === 'player' || (ring.mode === 'charge_trigger' && ring.actionTimer <= 0);
    drawGridCell(ctx, art.raid.props, 4, 2, propCol, 1, s.x, s.y - 5 + hoverBob, sz, sz, {
      alpha: isLit ? 0.98 : 0.48,
    });
  } else {
    const pulse = 0.65 + 0.3 * Math.sin(time * 6 + ring.id);
    ctx.fillStyle = col;
    ctx.globalAlpha = pulse;
    ctx.beginPath();
    ctx.arc(s.x, s.y, vp.tilePx * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Crisp Ring Label Pill (clamped inside arena horizontal bounds so edge rings never clip!)
  const lbl = ring.contested
    ? 'CONTESTED!'
    : ring.mode === 'charge_trigger'
      ? ring.actionTimer > 0
        ? `RELOAD ${Math.ceil(ring.actionTimer)}s`
        : `⚡ ${ring.label}`
      : ring.mode === 'hold_power'
        ? ring.owner === 'player'
          ? `★ ${ring.label}`
          : `STAND: ${ring.label}`
        : ring.owner === 'player'
          ? `★ ${ring.label}`
          : `HOLD: ${ring.label}`;
  const fontPx = Math.max(8, Math.round(vp.tilePx * 0.31));
  ctx.font = `900 ${fontPx}px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  const tw = ctx.measureText(lbl).width + 10;
  const minLx = vp.offsetX + tw * 0.5 + 4;
  const maxLx = vp.offsetX + ARENA_W * vp.tilePx - tw * 0.5 - 4;
  const lx = Math.max(minLx, Math.min(maxLx, s.x));
  ctx.fillStyle = 'rgba(5, 6, 12, 0.88)';
  ctx.fillRect(lx - tw * 0.5, s.y + r - 4, tw, fontPx + 5);
  ctx.fillStyle = col;
  ctx.fillText(lbl, lx, s.y + r + fontPx - 2);
  ctx.restore();
}

function drawProp(
  ctx: CanvasRenderingContext2D,
  vp: RaidViewport,
  p: ArenaProp,
  time: number,
  art: PaintedArtBank,
): void {
  const s = arenaToScreen(vp, p.pos);
  const sz = vp.tilePx * (p.kind === 'pillar' ? 2.6 : 2.05);

  if (!p.intact) {
    // Shattered Pillar rubble OR respawning Plasma Coil socket (`art.raid.props` Row 0: col 1 Rubble, col 3 Depleted Pad)
    ctx.save();
    if (art.raid.props) {
      const col = p.kind === 'pillar' ? 1 : 3;
      drawGridCell(ctx, art.raid.props, 4, 2, col, 0, s.x, s.y, sz * 0.92, sz * 0.92, {
        alpha: p.kind === 'pillar' ? 0.92 : 0.85,
      });
    } else {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
      ctx.beginPath();
      ctx.arc(s.x, s.y, p.radius * vp.tilePx * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    if (p.kind === 'plasma_coil' && p.respawnTimer > 0) {
      const fontPx = Math.max(8, Math.round(vp.tilePx * 0.25));
      ctx.font = `900 ${fontPx}px ui-monospace, monospace`;
      ctx.textAlign = 'center';
      const txt = `COIL ${Math.ceil(p.respawnTimer)}s`;
      const tw = ctx.measureText(txt).width + 8;
      ctx.fillStyle = 'rgba(5, 6, 12, 0.82)';
      ctx.fillRect(s.x - tw * 0.5, s.y + vp.tilePx * 0.42, tw, fontPx + 4);
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(txt, s.x, s.y + vp.tilePx * 0.42 + fontPx + 1);
    }
    ctx.restore();
    return;
  }

  if (p.kind === 'pillar') {
    // Grounded elliptical cast shadow + Bespoke Obsidian Skull Monolith Pillar (`col 0, row 0`)
    ctx.fillStyle = 'rgba(5, 6, 10, 0.6)';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + sz * 0.22, sz * 0.36, sz * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    if (art.raid.props) {
      drawGridCell(ctx, art.raid.props, 4, 2, 0, 0, s.x, s.y - sz * 0.16, sz, sz, {
        bright: p.hitFlash > 0,
      });
    } else {
      ctx.fillStyle = '#475569';
      ctx.fillRect(s.x - sz * 0.3, s.y - sz * 0.4, sz * 0.6, sz * 0.7);
    }
    return;
  }

  // Volatile Armed Plasma Coil (`col 2, row 0`) with crackling cyan energy halo!
  const pulse = 0.55 + 0.4 * Math.sin(time * 10 + p.id);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = `rgba(56, 189, 248, ${(0.18 * pulse).toFixed(2)})`;
  ctx.beginPath();
  ctx.arc(s.x, s.y, p.radius * vp.tilePx * 1.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = `rgba(56, 189, 248, ${pulse.toFixed(2)})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(s.x, s.y, p.radius * vp.tilePx * 1.22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  if (art.raid.props) {
    const scalePulse = 1 + Math.sin(time * 9 + p.id) * 0.035;
    drawGridCell(ctx, art.raid.props, 4, 2, 2, 0, s.x, s.y - 5, sz * scalePulse, sz * scalePulse, {
      bright: p.hitFlash > 0,
    });
  } else {
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(s.x - 10, s.y - 14, 20, 24);
  }
}

function drawTelegraph(
  ctx: CanvasRenderingContext2D,
  vp: RaidViewport,
  t: ArenaTelegraph,
  props: readonly ArenaProp[],
  time: number,
): void {
  const frac = Math.min(1, t.age / Math.max(0.01, t.duration));
  const s = arenaToScreen(vp, t.pos);
  const rad = t.radius * vp.tilePx;

  ctx.save();
  // Clip telegraphs cleanly inside the portrait arena bounds
  ctx.beginPath();
  ctx.rect(vp.offsetX, vp.offsetY, ARENA_W * vp.tilePx, ARENA_H * vp.tilePx);
  ctx.clip();

  if (t.kind === 'acid_pool' || t.kind === 'burn_zone') {
    const fade = frac > 0.8 ? (1 - frac) / 0.2 : 1;
    ctx.globalAlpha = 0.42 * fade;
    ctx.fillStyle = t.kind === 'acid_pool' ? '#84cc16' : '#f97316';
    ctx.beginPath();
    ctx.arc(s.x, s.y, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.85 * fade;
    ctx.strokeStyle = t.kind === 'acid_pool' ? '#bef264' : '#fef08a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (t.kind === 'donut' && t.innerRadius !== undefined) {
    const innerR = t.innerRadius * vp.tilePx;
    // Outer danger band using even-odd cutout so safe inner eye is unmistakable!
    ctx.fillStyle = t.color === '#a855f7' ? 'rgba(168, 85, 247, 0.2)' : 'rgba(249, 115, 22, 0.2)';
    ctx.beginPath();
    ctx.arc(s.x, s.y, rad, 0, Math.PI * 2);
    ctx.arc(s.x, s.y, innerR, 0, Math.PI * 2, true);
    ctx.fill('evenodd');
    // Expanding fill wave from innerRadius -> outerRadius
    const fillR = innerR + (rad - innerR) * frac;
    ctx.fillStyle = t.color === '#a855f7' ? 'rgba(168, 85, 247, 0.34)' : 'rgba(249, 115, 22, 0.34)';
    ctx.beginPath();
    ctx.arc(s.x, s.y, fillR, 0, Math.PI * 2);
    ctx.arc(s.x, s.y, innerR, 0, Math.PI * 2, true);
    ctx.fill('evenodd');
    // Crisp green SAFE EYE ring!
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(s.x, s.y, innerR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    return;
  }

  if (t.kind === 'band' && t.bandXMin !== undefined && t.bandXMax !== undefined) {
    const x0 = vp.offsetX + t.bandXMin * vp.tilePx;
    const bw = (t.bandXMax - t.bandXMin) * vp.tilePx;
    const ah = ARENA_H * vp.tilePx;
    ctx.fillStyle = 'rgba(249, 115, 22, 0.2)';
    ctx.fillRect(x0, vp.offsetY, bw, ah);
    // Rising magma fill progress
    ctx.fillStyle = 'rgba(239, 68, 68, 0.38)';
    const fh = ah * frac;
    ctx.fillRect(x0, vp.offsetY + ah - fh, bw, fh);
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x0 + 1, vp.offsetY + 1, bw - 2, ah - 2);
    ctx.restore();
    return;
  }

  if (t.kind === 'stack_circle') {
    ctx.fillStyle = 'rgba(250, 204, 21, 0.2)';
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(s.x, s.y, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Shrinking convergence ring + 4 animated inward arrows!
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(s.x, s.y, Math.max(4, rad * (1 - frac)), 0, Math.PI * 2);
    ctx.stroke();
    const arrowOffset = rad * (0.85 - ((time * 1.4) % 0.4));
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const ax = s.x + Math.cos(ang) * arrowOffset;
      const ay = s.y + Math.sin(ang) * arrowOffset;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang + Math.PI);
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-4, -5);
      ctx.lineTo(-4, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 11px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('STACK 2+!!', s.x, s.y - rad - 5);
    ctx.restore();
    return;
  }

  if (t.kind === 'los_beam') {
    // Cosmic Death-Beam danger wash across arena + EMERALD SAFE SHADOW CONES behind intact Pillars!
    ctx.fillStyle = `rgba(168, 85, 247, ${(0.14 + frac * 0.28).toFixed(2)})`;
    ctx.fillRect(vp.offsetX, vp.offsetY, ARENA_W * vp.tilePx, ARENA_H * vp.tilePx);
    // Project clear emerald SAFE SHADOW behind each intact Obsidian Pillar!
    for (const p of props) {
      if (!p.intact || p.kind !== 'pillar') continue;
      const ps = arenaToScreen(vp, p.pos);
      const dx = ps.x - s.x;
      const dy = ps.y - s.y;
      const d = Math.hypot(dx, dy);
      if (d < 8) continue;
      const baseAng = Math.atan2(dy, dx);
      const halfSpread = Math.asin(Math.min(0.95, ((p.radius + 0.35) * vp.tilePx) / d));
      const far = ARENA_H * vp.tilePx * 1.5;
      ctx.fillStyle = 'rgba(74, 222, 128, 0.34)';
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(
        ps.x + Math.cos(baseAng - Math.PI / 2) * p.radius * vp.tilePx,
        ps.y + Math.sin(baseAng - Math.PI / 2) * p.radius * vp.tilePx,
      );
      ctx.lineTo(
        s.x + Math.cos(baseAng - halfSpread) * far,
        s.y + Math.sin(baseAng - halfSpread) * far,
      );
      ctx.lineTo(
        s.x + Math.cos(baseAng + halfSpread) * far,
        s.y + Math.sin(baseAng + halfSpread) * far,
      );
      ctx.lineTo(
        ps.x + Math.cos(baseAng + Math.PI / 2) * p.radius * vp.tilePx,
        ps.y + Math.sin(baseAng + Math.PI / 2) * p.radius * vp.tilePx,
      );
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (t.kind === 'circle') {
    ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
    ctx.strokeStyle = t.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Radial fill-up indicator showing exact pop timing!
    ctx.fillStyle = 'rgba(239, 68, 68, 0.34)';
    ctx.beginPath();
    ctx.arc(s.x, s.y, rad * frac, 0, Math.PI * 2);
    ctx.fill();
  } else if (t.kind === 'cone' && t.angle !== undefined && t.coneHalfAngle !== undefined) {
    ctx.fillStyle = 'rgba(249, 115, 22, 0.18)';
    ctx.strokeStyle = t.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.arc(s.x, s.y, rad, t.angle - t.coneHalfAngle, t.angle + t.coneHalfAngle);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(249, 115, 22, 0.38)';
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.arc(s.x, s.y, rad * frac, t.angle - t.coneHalfAngle, t.angle + t.coneHalfAngle);
    ctx.closePath();
    ctx.fill();
  } else if (t.kind === 'line' && t.endPos) {
    const e = arenaToScreen(vp, t.endPos);
    const wPx = (t.width ?? 2.4) * vp.tilePx;
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.28)';
    ctx.lineWidth = wPx;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(e.x, e.y);
    ctx.stroke();

    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = Math.max(3, wPx * frac * 0.65);
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(e.x, e.y);
    ctx.stroke();
  }
  ctx.restore();
}

function resolveHeroSprite(
  h: HeroState,
  art: PaintedArtBank,
): { img: HTMLImageElement | null; col: number; row: number } {
  const img = h.id === 'tank' || h.id === 'healer' ? art.raid.heroes1 : art.raid.heroes2;
  const row = h.id === 'tank' || h.id === 'wizard' ? 0 : 1;
  if (!h.alive) return { img, col: 0, row };
  const acting = h.animTimer > 0 || h.rezChannelTimer > 0 || h.lungeTimer > 0.04;
  if (acting) return { img, col: 3, row };
  if (h.moveTarget !== null) {
    return { img, col: 1 + (Math.floor(h.walkCycle * 2.2) % 2), row };
  }
  return { img, col: 0, row };
}

function drawAmbientEmbers(
  ctx: CanvasRenderingContext2D,
  vp: RaidViewport,
  run: RaidRunState,
): void {
  const aw = ARENA_W * vp.tilePx;
  const ah = ARENA_H * vp.tilePx;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const count = 18;
  for (let i = 0; i < count; i++) {
    const seed = i * 97.31 + 13.7;
    const speed = 14 + (i % 5) * 6;
    const yNorm = 1 - ((run.elapsed * speed + seed * 11) % ah) / ah;
    const xBase = (seed * 53) % aw;
    const xDrift = Math.sin(run.elapsed * (1.2 + (i % 3) * 0.4) + seed) * 16;
    const sx = vp.offsetX + ((xBase + xDrift + aw) % aw);
    const sy = vp.offsetY + yNorm * ah;
    const alpha = Math.sin(yNorm * Math.PI) * 0.42;
    if (alpha <= 0.03) continue;
    ctx.globalAlpha = alpha;
    ctx.fillStyle =
      run.biome === 'gilded_foundry'
        ? i % 3 === 0
          ? '#38bdf8'
          : '#facc15'
        : i % 3 === 0
          ? '#fde047'
          : '#f97316';
    const sz = i % 4 === 0 ? 3 : 2;
    ctx.fillRect(Math.round(sx), Math.round(sy), sz, sz);
  }
  ctx.restore();
}

export function renderRaidFrame(
  ctx: CanvasRenderingContext2D,
  vp: RaidViewport,
  run: RaidRunState,
  ui: RaidUiOverlayState,
  art: PaintedArtBank,
  dpr: number,
): void {
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;

  // Micro screen-shake on big impacts
  const shakeX = run.shakeIntensity > 0.1 ? Math.sin(run.elapsed * 85) * run.shakeIntensity : 0;
  const shakeY = run.shakeIntensity > 0.1 ? Math.cos(run.elapsed * 95) * run.shakeIntensity : 0;
  ctx.translate(Math.round(shakeX), Math.round(shakeY));

  // 1. Arena Floor & Persistent Battle-Aftermath Decals
  drawArenaFloor(ctx, vp, run, art);
  drawDecals(ctx, vp, run, art);

  // 2. Socket-RTS Control Rings
  for (const ring of run.rings) {
    drawControlRing(ctx, vp, ring, run.elapsed, art);
  }

  // 3. Geometric Telegraphs & Persistent Pools
  for (const t of run.telegraphs) {
    drawTelegraph(ctx, vp, t, run.props, run.elapsed);
  }

  // 4. Hero Destination Markers & Active Drag-Tether Preview Lines (Battleheart Feel!)
  for (const h of run.heroes) {
    if (!h.alive || !h.moveTarget) continue;
    const hs = arenaToScreen(vp, h.pos);
    const ms = arenaToScreen(vp, h.moveTarget);
    ctx.save();
    ctx.strokeStyle = h.color;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(hs.x, hs.y);
    ctx.lineTo(ms.x, ms.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(ms.x, ms.y, 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (ui.dragHeroId && ui.dragWorld) {
    const dh = run.heroes.find((x) => x.id === ui.dragHeroId);
    if (dh && dh.alive) {
      const a = arenaToScreen(vp, dh.pos);
      const b = arenaToScreen(vp, ui.dragSnap ? ui.dragSnap.pos : ui.dragWorld);
      const tetherCol =
        ui.dragSnap?.kind === 'enemy'
          ? '#ef4444'
          : ui.dragSnap?.kind === 'ally'
            ? '#4ade80'
            : ui.dragSnap?.kind === 'ring'
              ? '#facc15'
              : dh.color;
      ctx.save();
      ctx.strokeStyle = tetherCol;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.fillStyle = tetherCol;
      ctx.beginPath();
      ctx.arc(b.x, b.y, ui.dragSnap ? 8 : 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 4.5. Crisp Drag-Snap Highlights (Red Enemy Lock, Green Ally Heal-Lock, Golden Control Ring Snap!)
  if (ui.dragSnap) {
    const sn = ui.dragSnap;
    const sp = arenaToScreen(vp, sn.pos);
    const pulse = 1 + Math.sin(run.elapsed * 14) * 0.06;
    const rPx = sn.radius * vp.tilePx * pulse;
    const snapCol = sn.kind === 'enemy' ? '#ef4444' : sn.kind === 'ally' ? '#4ade80' : '#facc15';
    ctx.save();
    ctx.strokeStyle = snapCol;
    ctx.lineWidth = 3;
    ctx.setLineDash(sn.kind === 'ring' ? [8, 5] : [6, 4]);
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, rPx, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (sn.kind === 'enemy') {
      // Tactical crosshair ticks on locked enemy
      const tick = Math.max(6, vp.tilePx * 0.35);
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(
          sp.x + Math.cos(ang) * (rPx - tick * 0.5),
          sp.y + Math.sin(ang) * (rPx - tick * 0.5),
        );
        ctx.lineTo(
          sp.x + Math.cos(ang) * (rPx + tick * 0.6),
          sp.y + Math.sin(ang) * (rPx + tick * 0.6),
        );
        ctx.stroke();
      }
    }

    if (sn.kind === 'enemy' || sn.kind === 'ally') {
      ctx.font = '900 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      const tw = ctx.measureText(sn.label).width + 10;
      ctx.fillStyle = 'rgba(5, 6, 12, 0.9)';
      ctx.fillRect(sp.x - tw * 0.5, sp.y - rPx - 16, tw, 13);
      ctx.fillStyle = snapCol;
      ctx.fillText(sn.label, sp.x, sp.y - rPx - 6);
    }
    ctx.restore();
  }

  // 5. Armed Tap->Target Reticle ([S] Meteor Rift AoE or [F] Grav-Shove Cone!)
  if (ui.armedSkillId && ui.pointerWorld) {
    const spec = SKILL_MAP[ui.armedSkillId];
    const pScr = arenaToScreen(vp, ui.pointerWorld);
    ctx.save();
    if (spec.targeted === 'ground_aoe') {
      const rPx = spec.radius * vp.tilePx;
      ctx.fillStyle = 'rgba(168, 85, 247, 0.22)';
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(pScr.x, pScr.y, rPx, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (spec.targeted === 'cone') {
      const rogue = run.heroes.find((h) => h.id === 'rogue');
      if (rogue && rogue.alive) {
        const rScr = arenaToScreen(vp, rogue.pos);
        const ang = Math.atan2(ui.pointerWorld.y - rogue.pos.y, ui.pointerWorld.x - rogue.pos.x);
        const rPx = spec.radius * vp.tilePx;
        ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(rScr.x, rScr.y);
        ctx.arc(rScr.x, rScr.y, rPx, ang - 0.65, ang + 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 6. Sister Astra's Emerald Auto-Heal Beam (with flowing healing pulses!)
  const healer = run.heroes.find((h) => h.id === 'healer');
  if (healer && healer.alive && healer.healBeamTargetId && healer.webbedTimer <= 0) {
    const target = run.heroes.find((h) => h.id === healer.healBeamTargetId);
    if (target && target.alive && target.id !== healer.id) {
      const a = arenaToScreen(vp, healer.pos);
      const b = arenaToScreen(vp, target.pos);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.58)';
      ctx.lineWidth = 5.5 + Math.sin(run.elapsed * 16) * 1.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - 8);
      ctx.lineTo(b.x, b.y - 8);
      ctx.stroke();
      ctx.strokeStyle = '#dcfce7';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Traveling emerald energy beads along the heal beam
      for (let i = 0; i < 3; i++) {
        const t = (run.elapsed * 1.9 + i / 3) % 1;
        const px = a.x + (b.x - a.x) * t;
        const py = a.y - 8 + (b.y - a.y) * t;
        ctx.fillStyle = '#bbf7d0';
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // 7. Y-Sorted Arena Props, Friendly Ring Troops, Trash Mobs, 4 Heroes, and Boss!
  type Item = { y: number; draw: () => void };
  const items: Item[] = [];

  for (const p of run.props) {
    items.push({ y: p.pos.y, draw: () => drawProp(ctx, vp, p, run.elapsed, art) });
  }

  // Friendly War-Gate Scrap Boyz / Armored Bruisers
  for (const f of run.friendlies) {
    items.push({
      y: f.pos.y,
      draw: () => {
        const s = arenaToScreen(vp, f.pos);
        const sz = vp.tilePx * (f.kind === 'armored_bruiser' ? 1.55 : 1.25);
        ctx.fillStyle = 'rgba(5, 6, 10, 0.5)';
        ctx.fillRect(s.x - sz * 0.25, s.y + sz * 0.1, sz * 0.5, 5);
        const img =
          f.kind === 'armored_bruiser' ? art.crusade.sheets.meganob : art.crusade.sheets.choppa;
        if (img) {
          drawGridCell(
            ctx,
            img,
            4,
            1,
            Math.floor(run.elapsed * 7 + f.id) % 4,
            0,
            s.x,
            s.y - sz * 0.2,
            sz,
            sz,
            {
              flipX: Math.cos(f.facing) < 0,
              bright: f.hitFlash > 0,
            },
          );
        } else {
          ctx.fillStyle = '#4ade80';
          ctx.fillRect(s.x - 8, s.y - 10, 16, 18);
        }
        drawHpBar(ctx, s.x, s.y - sz * 0.65, 22, f.hp, f.maxHp, '#4ade80');
      },
    });
  }

  // Trash Mobs
  for (const m of run.mobs) {
    items.push({
      y: m.pos.y,
      draw: () => {
        const s = arenaToScreen(vp, m.pos);
        const sz = vp.tilePx * (m.archetype === 'ring_breaker' ? 1.65 : 1.35);
        ctx.fillStyle = 'rgba(5, 6, 10, 0.55)';
        ctx.fillRect(s.x - sz * 0.28, s.y + sz * 0.1, sz * 0.56, 6);

        const img =
          m.archetype === 'ring_breaker'
            ? art.crusade.sheets.shield_warden
            : m.archetype === 'volatile_bomber'
              ? art.crusade.sheets.recon_drone
              : run.bossIndex === 1
                ? art.crusade.sheets.void_brood
                : art.crusade.sheets.tin_trooper;

        if (m.archetype === 'volatile_bomber') {
          ctx.strokeStyle = '#f472b6';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(s.x, s.y, vp.tilePx * 0.72 + Math.sin(run.elapsed * 18) * 2, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (img) {
          drawGridCell(
            ctx,
            img,
            4,
            1,
            Math.floor(run.elapsed * 7 + m.id) % 4,
            0,
            s.x,
            s.y - sz * 0.2,
            sz,
            sz,
            {
              flipX: Math.cos(m.facing) < 0,
              bright: m.hitFlash > 0,
            },
          );
        } else {
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(s.x - 9, s.y - 11, 18, 20);
        }
        if (m.frozenTimer > 0) {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.42)';
          ctx.fillRect(s.x - sz * 0.35, s.y - sz * 0.55, sz * 0.7, sz * 0.7);
        }
        drawHpBar(
          ctx,
          s.x,
          s.y - sz * 0.65,
          28,
          m.hp,
          m.maxHp,
          m.archetype === 'ring_breaker'
            ? '#facc15'
            : m.archetype === 'volatile_bomber'
              ? '#f472b6'
              : '#ef4444',
        );
      },
    });
  }

  // 4 Heroes (4-Frame Animated Sprite Sheets + Idle Breathing + Attack Lunges + Cyber-Web Net)!
  for (const [hIdx, h] of run.heroes.entries()) {
    items.push({
      y: h.pos.y,
      draw: () => {
        const s = arenaToScreen(vp, h.pos);
        const sz = vp.tilePx * 2.35;

        // Ground shadow beneath hero
        ctx.fillStyle = 'rgba(5, 6, 10, 0.52)';
        ctx.beginPath();
        ctx.ellipse(
          s.x,
          s.y + vp.tilePx * 0.16,
          vp.tilePx * 0.62,
          vp.tilePx * 0.28,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();

        // Selection / Role Halo on ground (+ bright pulsing golden ring when one-shot selected!)
        const isSelected = ui.selectedHeroId === h.id || ui.dragHeroId === h.id;
        ctx.save();
        if (h.alive && isSelected) {
          const pulse = 1 + Math.sin(run.elapsed * 12) * 0.08;
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(
            s.x,
            s.y + vp.tilePx * 0.16,
            vp.tilePx * 0.98 * pulse,
            vp.tilePx * 0.48 * pulse,
            0,
            0,
            Math.PI * 2,
          );
          ctx.stroke();
        }
        ctx.strokeStyle = h.color;
        ctx.lineWidth = isSelected ? 3.5 : 2;
        ctx.globalAlpha = h.alive ? 0.85 : 0.35;
        ctx.beginPath();
        ctx.ellipse(
          s.x,
          s.y + vp.tilePx * 0.16,
          vp.tilePx * 0.74,
          vp.tilePx * 0.36,
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
        ctx.restore();

        // Living Bomb Warning Circle glued to hero!
        if (h.alive && h.bombTimer > 0) {
          const bRad = h.bombRadius * vp.tilePx;
          ctx.save();
          ctx.fillStyle = 'rgba(244, 114, 182, 0.22)';
          ctx.strokeStyle = '#f472b6';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(s.x, s.y, bRad, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fdf2f8';
          ctx.font = '900 12px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`BOMB ${h.bombTimer.toFixed(1)}s!`, s.x, s.y - sz * 0.88);
          ctx.restore();
        }

        // Tank-Buster Target Ring directly on targeted hero so [W] Bulwark timing is unmistakable!
        if (
          h.alive &&
          run.boss.cast?.kind === 'tank_buster' &&
          run.boss.cast.targetHeroId === h.id
        ) {
          const frac = Math.min(1, run.boss.cast.elapsed / Math.max(0.01, run.boss.cast.duration));
          const tbR = vp.tilePx * 1.45;
          ctx.save();
          ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(s.x, s.y, tbR, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = 'rgba(239, 68, 68, 0.38)';
          ctx.beginPath();
          ctx.arc(s.x, s.y, tbR * frac, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fef08a';
          ctx.font = '900 11px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.fillText('TANK-BUSTER! [W]', s.x, s.y - sz * 0.86);
          ctx.restore();
        }

        // Rez Channel Progress Bar above Sister Astra!
        if (h.alive && h.rezChannelTimer > 0) {
          const rezFrac = 1 - Math.min(1, h.rezChannelTimer / 1.8);
          ctx.save();
          ctx.fillStyle = 'rgba(5, 6, 12, 0.9)';
          ctx.fillRect(s.x - 32, s.y - sz * 0.9, 64, 12);
          ctx.fillStyle = '#4ade80';
          ctx.fillRect(s.x - 30, s.y - sz * 0.9 + 2, Math.round(60 * rezFrac), 8);
          ctx.fillStyle = '#ffffff';
          ctx.font = '900 8px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.fillText('REBOOTING...', s.x, s.y - sz * 0.9 + 9);
          ctx.restore();
        }

        // Bulwark Golden Shield Aura on Tank
        if (h.alive && h.bulwarkTimer > 0) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
          ctx.beginPath();
          ctx.arc(s.x, s.y - 8, vp.tilePx * 1.08, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(
            s.x,
            s.y - 8,
            vp.tilePx * (0.98 + Math.sin(run.elapsed * 14) * 0.05),
            0,
            Math.PI * 2,
          );
          ctx.stroke();
          ctx.restore();
        }

        // Attack lunge offset + subtle idle breathing / wizard hover float
        const lungePx =
          h.alive && h.lungeTimer > 0
            ? Math.sin(Math.min(1, h.lungeTimer / 0.16) * Math.PI) * vp.tilePx * 0.34
            : 0;
        const lungeX = Math.cos(h.facing) * lungePx;
        const lungeY = Math.sin(h.facing) * lungePx;
        const bobY = !h.alive
          ? 0
          : h.id === 'wizard'
            ? Math.sin(run.elapsed * 3.4 + hIdx) * 3.2
            : h.moveTarget !== null
              ? -Math.abs(Math.sin(h.walkCycle * Math.PI * 1.1)) * 3.0
              : Math.sin(run.elapsed * 4.2 + hIdx * 1.7) * 1.4;

        const { img, col, row } = resolveHeroSprite(h, art);
        if (img) {
          drawGridCell(
            ctx,
            img,
            4,
            2,
            col,
            row,
            s.x + lungeX,
            s.y - sz * 0.3 + lungeY + bobY,
            sz,
            sz,
            {
              flipX: Math.cos(h.facing) < -0.2,
              alpha: h.alive ? 1 : 0.32,
              bright: h.hitFlash > 0 || h.invulnTimer > 0.1,
            },
          );
        } else {
          ctx.fillStyle = h.color;
          ctx.fillRect(s.x - 12, s.y - 22, 24, 28);
        }

        // Bespoke Cyber-Web Snare Overlay (`art.raid.props` col 3, row 1)
        if (h.alive && h.webbedTimer > 0) {
          if (art.raid.props) {
            const webSz = vp.tilePx * (2.15 + Math.sin(run.elapsed * 12) * 0.06);
            drawGridCell(ctx, art.raid.props, 4, 2, 3, 1, s.x, s.y - sz * 0.22, webSz, webSz, {
              alpha: 0.92,
            });
          } else {
            ctx.strokeStyle = '#e879f9';
            ctx.lineWidth = 2.5;
            ctx.strokeRect(s.x - 14, s.y - 28, 28, 32);
          }
        }

        if (h.alive) {
          drawHpBar(ctx, s.x, s.y - sz * 0.72, 38, h.hp, h.maxHp, h.color, h.shield);
        } else {
          ctx.fillStyle = '#ef4444';
          ctx.font = '900 10px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.fillText('DOWN [R]', s.x, s.y - 16);
        }
      },
    });
  }

  // Towering 4-Frame Animated Raid Boss!
  if (run.boss.hp > 0) {
    const b = run.boss;
    items.push({
      y: b.pos.y,
      draw: () => {
        const s = arenaToScreen(vp, b.pos);
        const sz = vp.tilePx * 4.75;
        ctx.fillStyle = 'rgba(5, 6, 10, 0.68)';
        ctx.beginPath();
        ctx.ellipse(
          s.x,
          s.y + vp.tilePx * 0.5,
          vp.tilePx * 2.0,
          vp.tilePx * 0.92,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();

        // Interruptible / Casting Halo or Exposed / Staggered Ring beneath Boss
        if (b.cast?.interruptible) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = '#c084fc';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(
            s.x,
            s.y + 4,
            vp.tilePx * (2.25 + Math.sin(run.elapsed * 18) * 0.12),
            0,
            Math.PI * 2,
          );
          ctx.stroke();
          ctx.restore();
        } else if (b.staggerTimer > 0 || b.exposedTimer > 0) {
          ctx.save();
          ctx.strokeStyle = b.staggerTimer > 0 ? '#facc15' : '#38bdf8';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(s.x, s.y + 4, vp.tilePx * 2.2, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        const bossSheet =
          b.bossId === 'magma_pyrox' || b.bossId === 'void_maw'
            ? art.raid.bosses2
            : b.bossId === 'twin_archons'
              ? art.raid.bosses3
              : art.raid.bosses;
        const bossRow = b.bossId === 'arachna_9' || b.bossId === 'void_maw' ? 1 : 0;
        const bossCol =
          b.staggerTimer > 0 || b.charging
            ? 3
            : b.cast !== null
              ? 2
              : Math.floor(b.walkCycle * 1.15 + run.elapsed * 1.5) % 2;

        const wobble = b.staggerTimer > 0 ? Math.sin(run.elapsed * 35) * 4.5 : 0;
        const stompBob =
          b.staggerTimer > 0
            ? 0
            : b.charging
              ? Math.sin(run.elapsed * 22) * 3
              : Math.sin(run.elapsed * 3.2) * 2.5;

        if (bossSheet) {
          drawGridCell(
            ctx,
            bossSheet,
            4,
            2,
            bossCol,
            bossRow,
            s.x + wobble,
            s.y - sz * 0.24 + stompBob,
            sz,
            sz,
            {
              flipX: b.charging ? b.chargeDir.x > 0.15 : Math.cos(b.facing) > 0.45,
              bright:
                b.hitFlash > 0 ||
                (Boolean(b.cast?.interruptible) && Math.floor(run.elapsed * 14) % 2 === 0),
            },
          );
        } else {
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(s.x - 36, s.y - 54, 72, 72);
        }

        // Boss Status Micro-Tag
        const tag =
          b.staggerTimer > 0
            ? `STUNNED (${b.staggerDmgMult}x DMG!!)`
            : b.exposedTimer > 0
              ? 'EXPOSED (+50% DMG!)'
              : b.tauntedTimer > 0
                ? 'TAUNTED -> GRIMGOR'
                : '';
        if (tag) {
          ctx.font = '900 10px ui-monospace, monospace';
          ctx.textAlign = 'center';
          const tw = ctx.measureText(tag).width + 14;
          const minTx = vp.offsetX + tw * 0.5 + 4;
          const maxTx = vp.offsetX + ARENA_W * vp.tilePx - tw * 0.5 - 4;
          const tx = Math.max(minTx, Math.min(maxTx, s.x));
          ctx.fillStyle = 'rgba(5, 6, 12, 0.9)';
          ctx.fillRect(tx - tw * 0.5, s.y - sz * 0.64, tw, 14);
          ctx.fillStyle =
            b.staggerTimer > 0 ? '#facc15' : b.exposedTimer > 0 ? '#38bdf8' : '#f97316';
          ctx.fillText(tag, tx, s.y - sz * 0.64 + 10);
        }
      },
    });

    // Boss 4: Linked Twin Companion (VOID ARCHON!) + Soul-Link Tether
    if (b.twin) {
      const tw = b.twin;
      items.push({
        y: tw.pos.y,
        draw: () => {
          const ts = arenaToScreen(vp, tw.pos);
          const bs = arenaToScreen(vp, b.pos);
          const sz = vp.tilePx * 4.35;

          // Crackling Golden-Violet Soul-Link Tether between Solar & Void Archons
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = 'rgba(192, 132, 252, 0.55)';
          ctx.lineWidth = 3;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.moveTo(bs.x, bs.y - vp.tilePx * 0.6);
          ctx.lineTo(ts.x, ts.y - vp.tilePx * 0.6);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();

          ctx.fillStyle = 'rgba(5, 6, 10, 0.62)';
          ctx.beginPath();
          ctx.ellipse(
            ts.x,
            ts.y + vp.tilePx * 0.4,
            vp.tilePx * 1.65,
            vp.tilePx * 0.78,
            0,
            0,
            Math.PI * 2,
          );
          ctx.fill();

          const col =
            b.staggerTimer > 0
              ? 3
              : tw.casting
                ? 2
                : Math.floor(tw.walkCycle * 1.15 + run.elapsed * 1.6) % 2;
          const hover = Math.sin(run.elapsed * 3.5 + 1.8) * 3.2;
          if (art.raid.bosses3) {
            drawGridCell(
              ctx,
              art.raid.bosses3,
              4,
              2,
              col,
              1,
              ts.x,
              ts.y - sz * 0.24 + hover,
              sz,
              sz,
              {
                flipX: Math.cos(tw.facing) > 0.45,
                bright: tw.hitFlash > 0,
              },
            );
          } else {
            ctx.fillStyle = '#7c3aed';
            ctx.fillRect(ts.x - 28, ts.y - 44, 56, 56);
          }
        },
      });
    }
  }

  items.sort((a, c) => a.y - c.y);
  for (const it of items) it.draw();

  // 8. Projectiles with Glowing Comet Trails!
  for (const pr of run.projectiles) {
    const s = arenaToScreen(vp, pr.pos);
    const speed = Math.hypot(pr.vel.x, pr.vel.y);
    const tailLen = pr.shredArmor ? vp.tilePx * 1.15 : vp.tilePx * 0.72;
    const tx = speed > 0.1 ? s.x - (pr.vel.x / speed) * tailLen : s.x;
    const ty = speed > 0.1 ? s.y - (pr.vel.y / speed) * tailLen : s.y;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // Glowing comet tail
    const grad = ctx.createLinearGradient(s.x, s.y, tx, ty);
    grad.addColorStop(0, pr.color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = pr.shredArmor ? 7 : 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    // Outer halo + hot white core
    ctx.fillStyle = pr.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, pr.shredArmor ? 6.5 : 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, pr.shredArmor ? 3 : 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 8.5. 2.5D Physics Pixel Particles (sparks, rubble, healing motes, flame bursts!)
  for (const pt of run.particles) {
    const frac = Math.min(1, pt.age / Math.max(0.01, pt.life));
    const s = arenaToScreen(vp, { x: pt.x, y: pt.y });
    const py = s.y - pt.z * vp.tilePx * 0.48;
    const sz = Math.max(2, Math.round(pt.size * (1 - frac * 0.35)));
    ctx.save();
    if (pt.z > 0.15) {
      ctx.fillStyle = 'rgba(5, 6, 10, 0.35)';
      ctx.fillRect(Math.round(s.x - sz * 0.5), Math.round(s.y - 1), sz, 2);
    }
    if (pt.additive) ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.max(0, 1 - frac);
    ctx.fillStyle = pt.color;
    ctx.fillRect(Math.round(s.x - sz * 0.5), Math.round(py - sz * 0.5), sz, sz);
    ctx.restore();
  }

  // 8.8. Ambient Heavy-Metal Volcanic/Foundry Embers
  drawAmbientEmbers(ctx, vp, run);

  // 9. Combat VFX & Floating Arcade Damage/Heal Text
  for (const v of run.vfx) {
    const frac = Math.min(1, v.age / Math.max(0.01, v.duration));
    const s = arenaToScreen(vp, v.pos);
    ctx.save();
    if (v.kind === 'ring_burst') {
      const r = (v.radius ?? 4) * vp.tilePx * (0.25 + frac * 0.85);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.max(0, 1 - frac);
      ctx.strokeStyle = v.color;
      ctx.lineWidth = Math.max(2, 7 * (1 - frac));
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (v.kind === 'explosion' || v.kind === 'meteor') {
      const sz = (v.radius ?? 3) * vp.tilePx * 2.2;
      if (art.vfx.explosion) {
        const idx = Math.min(7, Math.floor(frac * 8));
        drawGridCell(ctx, art.vfx.explosion, 4, 2, idx % 4, Math.floor(idx / 4), s.x, s.y, sz, sz, {
          additive: frac < 0.35,
        });
      } else {
        ctx.globalAlpha = 1 - frac;
        ctx.fillStyle = v.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, sz * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (v.kind === 'lightning' && v.targetPos) {
      const t = arenaToScreen(vp, v.targetPos);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1 - frac;
      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const nx = -dy * 0.08;
      const ny = dx * 0.08;
      const p1x = s.x + dx * 0.33 + nx;
      const p1y = s.y + dy * 0.33 + ny;
      const p2x = s.x + dx * 0.66 - nx;
      const p2y = s.y + dy * 0.66 - ny;
      ctx.strokeStyle = v.color;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(p1x, p1y);
      ctx.lineTo(p2x, p2y);
      ctx.lineTo(t.x, t.y);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else if (v.kind === 'cone_blast' && v.angle !== undefined) {
      const r = (v.radius ?? 6) * vp.tilePx * (0.4 + frac * 0.7);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1 - frac;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.38)';
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.arc(s.x, s.y, r, v.angle - 0.65, v.angle + 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (v.kind === 'slash') {
      const r = (v.radius ?? 2.4) * vp.tilePx;
      const ang = v.angle ?? 0;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.max(0, 1 - frac);
      ctx.strokeStyle = v.color;
      ctx.lineWidth = Math.max(2, 7.5 * (1 - frac * 0.6));
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(s.x, s.y, r * (0.58 + frac * 0.18), ang - 1.15, ang + 1.15);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1, 2.6 * (1 - frac * 0.6));
      ctx.beginPath();
      ctx.arc(s.x, s.y, r * (0.62 + frac * 0.18), ang - 0.85, ang + 0.85);
      ctx.stroke();
    } else if (v.kind === 'float_text' && v.text) {
      ctx.globalAlpha = frac > 0.7 ? (1 - frac) / 0.3 : 1;
      ctx.font = '900 13px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#05060a';
      ctx.fillText(v.text, s.x + 1.5, s.y - frac * 28 + 1.5);
      ctx.fillStyle = v.color;
      ctx.fillText(v.text, s.x, s.y - frac * 28);
    }
    ctx.restore();
  }

  ctx.restore();
}
