/**
 * Portrait 18x24 Heavy Metal (1981) Retro Pixel-Art Canvas Renderer for CHOPPA BLITZ.
 * Draws the Volcanic/Foundry arena, splatters, telegraphs, live Orc-anchored Choppa cut laser,
 * tapered Fruit-Ninja slash ribbons, 5-style Heavy Metal death animations, Y-sorted props/mines/
 * enemies/Shield-Warden directional barriers/Bosses/Space Orc Berserker, particles, and
 * Katana-Zero Bullet-Time & WAAAGH!! Overdrive screen vignettes.
 */
import { ARENA_H, ARENA_W } from '../game/blitz_chambers';
import type {
  BlitzBoss,
  BlitzEnemy,
  BlitzMine,
  BlitzProp,
  BlitzRunState,
  DeathCorpse,
  SwipePreview,
  Vec2,
} from '../game/blitz_types';
import type { PaintedArtBank } from './art_bank';

export interface BlitzViewport {
  readonly cssW: number;
  readonly cssH: number;
  readonly tile: number;
  readonly originX: number;
  readonly originY: number;
  readonly arenaPxW: number;
  readonly arenaPxH: number;
}

export interface BlitzRenderUi {
  readonly swipePreview: SwipePreview | null;
  readonly dragAnchorScreen: Vec2 | null;
  readonly dragCurrentScreen: Vec2 | null;
  readonly aimingSlowMo: boolean;
}

export function computeBlitzViewport(cssW: number, cssH: number): BlitzViewport {
  const isNarrow = cssW < 540;
  const topPad = isNarrow ? 62 : 56;
  const bottomPad = isNarrow ? 88 : 84;
  const sidePad = isNarrow ? 6 : 16;

  const availW = Math.max(120, cssW - sidePad * 2);
  const availH = Math.max(160, cssH - topPad - bottomPad);
  const tile = Math.max(10, Math.min(availW / ARENA_W, availH / ARENA_H));

  const arenaPxW = tile * ARENA_W;
  const arenaPxH = tile * ARENA_H;
  const originX = Math.floor((cssW - arenaPxW) * 0.5);
  const originY = Math.floor(topPad + (availH - arenaPxH) * 0.5);

  return { cssW, cssH, tile, originX, originY, arenaPxW, arenaPxH };
}

export function screenToArena(vp: BlitzViewport, sx: number, sy: number): Vec2 {
  return {
    x: (sx - vp.originX) / vp.tile,
    y: (sy - vp.originY) / vp.tile,
  };
}

export function arenaToScreen(vp: BlitzViewport, ax: number, ay: number): Vec2 {
  return {
    x: vp.originX + ax * vp.tile,
    y: vp.originY + ay * vp.tile,
  };
}

function drawGridCell(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cols: number,
  rows: number,
  col: number,
  row: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  flipX = false,
): void {
  const cw = img.naturalWidth / cols;
  const ch = img.naturalHeight / rows;
  if (cw <= 0 || ch <= 0) return;
  ctx.save();
  if (flipX) {
    ctx.translate(dx + dw * 0.5, dy + dh * 0.5);
    ctx.scale(-1, 1);
    ctx.drawImage(img, col * cw, row * ch, cw, ch, -dw * 0.5, -dh * 0.5, dw, dh);
  } else {
    ctx.drawImage(img, col * cw, row * ch, cw, ch, dx, dy, dw, dh);
  }
  ctx.restore();
}

function drawArenaFloor(
  ctx: CanvasRenderingContext2D,
  vp: BlitzViewport,
  run: BlitzRunState,
  art: PaintedArtBank,
): void {
  const { originX, originY, arenaPxW, arenaPxH, tile } = vp;
  const isFoundry = run.biome === 'foundry';
  const isVoid = run.biome === 'void';

  // Outer Heavy-Metal backdrop
  const bgGrad = ctx.createRadialGradient(
    vp.cssW * 0.5,
    vp.cssH * 0.45,
    arenaPxW * 0.2,
    vp.cssW * 0.5,
    vp.cssH * 0.5,
    Math.max(vp.cssW, vp.cssH) * 0.8,
  );
  bgGrad.addColorStop(0, isVoid ? '#1a102b' : isFoundry ? '#1d171c' : '#24110e');
  bgGrad.addColorStop(1, '#080507');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, vp.cssW, vp.cssH);

  // Outer molten lava / furnace / warp moat glow around the portrait arena
  const pulse = 0.65 + 0.35 * Math.sin(run.elapsed * 3.2);
  ctx.save();
  ctx.shadowColor = isVoid ? '#a855f7' : isFoundry ? '#f59e0b' : '#ef4444';
  ctx.shadowBlur = 18 + pulse * 10;
  ctx.fillStyle = isVoid ? '#2e1065' : isFoundry ? '#451a03' : '#450a0a';
  ctx.fillRect(originX - 5, originY - 5, arenaPxW + 10, arenaPxH + 10);
  ctx.restore();

  // Clip inside arena floor
  ctx.save();
  ctx.beginPath();
  ctx.rect(originX, originY, arenaPxW, arenaPxH);
  ctx.clip();

  const biomeImg = isVoid
    ? art.crusade.biomes.voidCrater
    : isFoundry
      ? art.crusade.biomes.foundry
      : art.crusade.biomes.volcanic;
  if (biomeImg && biomeImg.naturalWidth > 0) {
    const patchPx = Math.max(96, tile * 6);
    for (let y = originY; y < originY + arenaPxH; y += patchPx) {
      for (let x = originX; x < originX + arenaPxW; x += patchPx) {
        ctx.drawImage(biomeImg, x, y, patchPx + 1, patchPx + 1);
      }
    }
    // Slight darken veil so bright neon slashes, bullets & telegraphs pop crisply!
    ctx.fillStyle = isVoid
      ? 'rgba(14, 8, 28, 0.36)'
      : isFoundry
        ? 'rgba(10, 12, 18, 0.34)'
        : 'rgba(18, 8, 6, 0.30)';
    ctx.fillRect(originX, originY, arenaPxW, arenaPxH);
  } else {
    ctx.fillStyle = isVoid ? '#151026' : isFoundry ? '#1a1d26' : '#231614';
    ctx.fillRect(originX, originY, arenaPxW, arenaPxH);
  }

  // Subtle tactical tile lines (every 3 tiles) & center war-rune ring
  ctx.strokeStyle = isVoid
    ? 'rgba(168, 85, 247, 0.12)'
    : isFoundry
      ? 'rgba(245, 158, 11, 0.09)'
      : 'rgba(255, 120, 70, 0.09)';
  ctx.lineWidth = 1;
  for (let gx = 3; gx < ARENA_W; gx += 3) {
    const px = originX + gx * tile;
    ctx.beginPath();
    ctx.moveTo(px, originY);
    ctx.lineTo(px, originY + arenaPxH);
    ctx.stroke();
  }
  for (let gy = 3; gy < ARENA_H; gy += 3) {
    const py = originY + gy * tile;
    ctx.beginPath();
    ctx.moveTo(originX, py);
    ctx.lineTo(originX + arenaPxW, py);
    ctx.stroke();
  }

  // Center war-sigil circle
  const cx = originX + arenaPxW * 0.5;
  const cy = originY + arenaPxH * 0.5;
  ctx.strokeStyle = isFoundry ? 'rgba(251, 191, 36, 0.14)' : 'rgba(248, 113, 113, 0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, tile * 3.8, 0, Math.PI * 2);
  ctx.stroke();

  // Persistent floor splatters (blood / scorch / impact craters)
  for (const s of run.splatters) {
    const sp = arenaToScreen(vp, s.x, s.y);
    const r = s.radius * tile;
    ctx.save();
    if (s.kind === 'crater') {
      ctx.fillStyle = 'rgba(12, 8, 7, 0.72)';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(180, 120, 70, 0.38)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (s.kind === 'scorch') {
      const grad = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, r);
      grad.addColorStop(0, 'rgba(12, 6, 4, 0.78)');
      grad.addColorStop(0.6, 'rgba(180, 50, 15, 0.25)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = s.color;
      ctx.globalAlpha = 0.52;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, r, r * 0.72, (s.seed % 6) * 0.5, 0, Math.PI * 2);
      ctx.fill();
      // Satellite drops
      ctx.beginPath();
      ctx.arc(
        sp.x + Math.cos(s.seed) * r * 0.9,
        sp.y + Math.sin(s.seed) * r * 0.6,
        r * 0.28,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.restore();
  }

  // Glowing perimeter hazard trim
  const rimGrad = ctx.createLinearGradient(originX, originY, originX, originY + arenaPxH);
  rimGrad.addColorStop(0, isVoid ? '#a855f7' : isFoundry ? '#fbbf24' : '#ef4444');
  rimGrad.addColorStop(0.5, isVoid ? '#38bdf8' : isFoundry ? '#f97316' : '#f97316');
  rimGrad.addColorStop(1, isVoid ? '#a855f7' : isFoundry ? '#fbbf24' : '#ef4444');
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 3;
  ctx.strokeRect(originX + 1.5, originY + 1.5, arenaPxW - 3, arenaPxH - 3);

  ctx.restore();
}

function drawTelegraphs(
  ctx: CanvasRenderingContext2D,
  vp: BlitzViewport,
  run: BlitzRunState,
): void {
  const { tile } = vp;
  for (const t of run.telegraphs) {
    const prog = Math.min(1, t.age / Math.max(0.05, t.duration));
    ctx.save();

    if (t.kind === 'circle') {
      const p = arenaToScreen(vp, t.pos.x, t.pos.y);
      const r = t.radius * tile;
      ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();

      // Inner expanding countdown fill
      ctx.fillStyle = 'rgba(239, 68, 68, 0.34)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * prog, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = prog > 0.8 ? '#fef08a' : t.color;
      ctx.lineWidth = prog > 0.8 ? 3 : 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (t.kind === 'line' && t.endPos) {
      const a = arenaToScreen(vp, t.pos.x, t.pos.y);
      const b = arenaToScreen(vp, t.endPos.x, t.endPos.y);
      const w = (t.width ?? 1.6) * tile;
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.24)';
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.strokeStyle = prog > 0.75 ? '#fef08a' : '#f87171';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    } else if (t.kind === 'band' && t.bandXMin !== undefined && t.bandXMax !== undefined) {
      const x0 = vp.originX + t.bandXMin * tile;
      const bw = (t.bandXMax - t.bandXMin) * tile;
      ctx.fillStyle =
        t.color === '#facc15'
          ? `rgba(250, 204, 21, ${0.16 + prog * 0.32})`
          : `rgba(249, 115, 22, ${0.18 + prog * 0.34})`;
      ctx.fillRect(x0, vp.originY, bw, vp.arenaPxH);
      ctx.strokeStyle = prog > 0.78 ? '#fef08a' : t.color;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x0 + 1, vp.originY + 2, bw - 2, vp.arenaPxH - 4);
    } else if (t.kind === 'band' && t.bandYMin !== undefined && t.bandYMax !== undefined) {
      const y0 = vp.originY + t.bandYMin * tile;
      const bh = (t.bandYMax - t.bandYMin) * tile;
      ctx.fillStyle = `rgba(250, 204, 21, ${0.16 + prog * 0.32})`;
      ctx.fillRect(vp.originX, y0, vp.arenaPxW, bh);
      ctx.strokeStyle = prog > 0.78 ? '#fef08a' : t.color;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(vp.originX + 2, y0 + 1, vp.arenaPxW - 4, bh - 2);
    } else if (t.kind === 'donut' && t.innerRadius !== undefined) {
      const p = arenaToScreen(vp, t.pos.x, t.pos.y);
      const rOut = t.radius * tile;
      const rIn = t.innerRadius * tile;
      ctx.fillStyle = `rgba(249, 115, 22, ${0.18 + prog * 0.3})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rOut, 0, Math.PI * 2, false);
      ctx.arc(p.x, p.y, rIn, 0, Math.PI * 2, true);
      ctx.fill();

      // Safe green inner ring indicator!
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, rIn, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = prog > 0.78 ? '#fef08a' : '#ef4444';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rOut, 0, Math.PI * 2);
      ctx.stroke();
    } else if ((t.kind === 'fire_trail' || t.kind === 'lightning_trail') && t.endPos) {
      const a = arenaToScreen(vp, t.pos.x, t.pos.y);
      const b = arenaToScreen(vp, t.endPos.x, t.endPos.y);
      const fade = 1 - prog;
      ctx.globalAlpha = Math.max(0.15, fade);
      ctx.lineCap = 'round';
      if (t.kind === 'fire_trail') {
        ctx.strokeStyle = '#ea580c';
        ctx.lineWidth = t.radius * tile * 1.45;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = t.radius * tile * 0.55;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      } else {
        // Jagged lightning trail
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 4;
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        const segs = 8;
        ctx.moveTo(a.x, a.y);
        for (let k = 1; k < segs; k++) {
          const frac = k / segs;
          const jitter = Math.sin(run.elapsed * 38 + k * 4.3 + t.id) * tile * 0.35;
          const nx = -(b.y - a.y) / Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
          const ny = (b.x - a.x) / Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
          ctx.lineTo(
            a.x + (b.x - a.x) * frac + nx * jitter,
            a.y + (b.y - a.y) * frac + ny * jitter,
          );
        }
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    ctx.restore();
  }
}

function drawSwipePreviewBeam(
  ctx: CanvasRenderingContext2D,
  vp: BlitzViewport,
  run: BlitzRunState,
  preview: SwipePreview,
): void {
  const { tile } = vp;
  const a = arenaToScreen(vp, preview.start.x, preview.start.y);
  const b = arenaToScreen(vp, preview.end.x, preview.end.y);

  const isWaaagh = run.orc.waaaghTimer > 0;
  const canCommit = preview.hasPip && !preview.onCooldown;
  let beamColor = '#fef08a';
  if (!canCommit) beamColor = '#94a3b8';
  else if (preview.hitsMine) beamColor = '#ef4444';
  else if (preview.hitsBarrier)
    beamColor = preview.targets.some((t) => t.blockedByBubble) ? '#e879f9' : '#facc15';
  else if (isWaaagh) beamColor = '#4ade80';
  else if (preview.willRefundPip) beamColor = '#38bdf8';

  ctx.save();
  // Outer trajectory glow corridor
  ctx.strokeStyle = beamColor;
  ctx.globalAlpha = canCommit ? 0.24 : 0.12;
  ctx.lineWidth = tile * (isWaaagh ? 1.55 : 1.15);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();

  // Sharp center Choppa trajectory laser (plus recoil bounce indicator if hitting a pillar/shield!)
  const impactPt = preview.impactPos
    ? arenaToScreen(vp, preview.impactPos.x, preview.impactPos.y)
    : null;
  ctx.globalAlpha = canCommit ? 0.96 : 0.45;
  ctx.shadowColor = beamColor;
  ctx.shadowBlur = 12;
  ctx.lineWidth = canCommit ? 3.5 : 2;
  if (impactPt) {
    ctx.setLineDash(canCommit ? [] : [8, 6]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(impactPt.x, impactPt.y);
    ctx.stroke();
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(impactPt.x, impactPt.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  } else {
    ctx.setLineDash(canCommit ? [] : [8, 6]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Landing Ghost Circle & directional chevron at end
  const angFrom = impactPt ?? a;
  const ang = Math.atan2(b.y - angFrom.y, b.x - angFrom.x);
  ctx.fillStyle = 'rgba(8, 12, 18, 0.48)';
  ctx.beginPath();
  ctx.arc(b.x, b.y, tile * 0.58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = beamColor;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(b.x, b.y, tile * 0.58, 0, Math.PI * 2);
  ctx.stroke();

  // Arrowhead pointing along cut direction
  const arrowLen = tile * 0.44;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(b.x + Math.cos(ang) * arrowLen, b.y + Math.sin(ang) * arrowLen);
  ctx.lineTo(
    b.x + Math.cos(ang + 2.4) * arrowLen * 0.72,
    b.y + Math.sin(ang + 2.4) * arrowLen * 0.72,
  );
  ctx.lineTo(
    b.x + Math.cos(ang - 2.4) * arrowLen * 0.72,
    b.y + Math.sin(ang - 2.4) * arrowLen * 0.72,
  );
  ctx.closePath();
  ctx.fill();

  // Target ground rings & deflect bounce vectors under sprites
  for (const t of preview.targets) {
    const tp = arenaToScreen(vp, t.pos.x, t.pos.y);
    if (t.kind === 'mine') {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3.5;
      const r = tile * 0.85;
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (t.kind === 'bullet') {
      const r = tile * 0.55;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(tp.x, tp.y - r);
      ctx.lineTo(tp.x + r, tp.y);
      ctx.lineTo(tp.x, tp.y + r);
      ctx.lineTo(tp.x - r, tp.y);
      ctx.closePath();
      ctx.stroke();
      if (t.deflectDir) {
        const bx = tp.x + t.deflectDir.x * tile * 3.8;
        const by = tp.y + t.deflectDir.y * tile * 3.8;
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(tp.x, tp.y);
        ctx.lineTo(bx, by);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    } else if (t.kind === 'coil') {
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, tile * 1.0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (t.blockedByBubble) {
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, tile * 1.05, 0, Math.PI * 2);
      ctx.stroke();
    } else if (t.blockedByShield) {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, tile * 0.9, 0, Math.PI * 2);
      ctx.stroke();
    } else if (t.willKill) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, tile * 0.88, 0, Math.PI * 2);
      ctx.stroke();
    } else if (t.backstab) {
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, tile * 0.85, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, tile * 0.82, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawSwipePreviewTags(
  ctx: CanvasRenderingContext2D,
  vp: BlitzViewport,
  preview: SwipePreview,
): void {
  const { tile } = vp;
  const b = arenaToScreen(vp, preview.end.x, preview.end.y);

  ctx.save();
  ctx.font = `900 ${Math.max(10, Math.round(tile * 0.48))}px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const t of preview.targets) {
    const tp = arenaToScreen(vp, t.pos.x, t.pos.y);

    if (t.kind === 'mine') {
      const r = tile * 0.5;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(tp.x - r, tp.y - r);
      ctx.lineTo(tp.x + r, tp.y + r);
      ctx.moveTo(tp.x + r, tp.y - r);
      ctx.lineTo(tp.x - r, tp.y + r);
      ctx.stroke();
      drawPillTag(ctx, tp.x, tp.y - tile * 1.15, 'MINE!', '#ef4444', '#ffffff');
    } else if (t.kind === 'bullet') {
      drawPillTag(ctx, tp.x, tp.y - tile * 0.9, 'DEFLECT', '#0284c7', '#e0f2fe');
    } else if (t.kind === 'coil') {
      drawPillTag(ctx, tp.x, tp.y - tile * 1.25, 'BOOM! +PIP', '#0891b2', '#ecfeff');
    } else if (t.blockedByBubble) {
      drawPillTag(ctx, tp.x, tp.y - tile * 1.35, 'PARRY SHOT!', '#701a75', '#f5d0fe');
    } else if (t.blockedByShield) {
      drawPillTag(ctx, tp.x, tp.y - tile * 1.25, 'BLOCKED', '#854d0e', '#fef08a');
    } else if (t.willKill) {
      drawPillTag(
        ctx,
        tp.x,
        tp.y - tile * 1.2,
        t.backstab ? '☠ BACKSTAB' : '☠ KILL',
        '#b91c1c',
        '#fef08a',
      );
    } else if (t.backstab) {
      drawPillTag(ctx, tp.x, tp.y - tile * 1.2, '2x FLANK!', '#15803d', '#dcfce7');
    }
  }

  // Summary badge at landing point (always crisp on top!)
  if (!preview.hasPip) {
    drawPillTag(ctx, b.x, b.y + tile * 1.05, 'NO PIP', '#334155', '#cbd5e1');
  } else if (preview.onCooldown) {
    drawPillTag(ctx, b.x, b.y + tile * 1.05, 'RECOVERING...', '#334155', '#e2e8f0');
  } else if (preview.hitsMine) {
    drawPillTag(ctx, b.x, b.y + tile * 1.05, '⚠ MINE HIT!', '#991b1b', '#fecaca');
  } else if (preview.hitsBarrier) {
    const isBubble = preview.targets.some((t) => t.blockedByBubble);
    drawPillTag(
      ctx,
      b.x,
      b.y + tile * 1.05,
      isBubble ? '⛔ PARRY ORB!' : '⛔ SHIELD STOP',
      isBubble ? '#701a75' : '#854d0e',
      isBubble ? '#f5d0fe' : '#fef08a',
    );
  } else if (preview.hitsPillar) {
    drawPillTag(ctx, b.x, b.y + tile * 1.05, '↩ BOUNCE', '#475569', '#f1f5f9');
  } else if (preview.killCount >= 2) {
    drawPillTag(
      ctx,
      b.x,
      b.y + tile * 1.05,
      `${preview.killCount}x BLITZ! +PIP`,
      '#15803d',
      '#fef08a',
    );
  } else if (preview.willRefundPip) {
    drawPillTag(ctx, b.x, b.y + tile * 1.05, '+1 PIP RESET', '#0369a1', '#e0f2fe');
  }

  ctx.restore();
}

function drawPillTag(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  label: string,
  bg: string,
  fg: string,
): void {
  const w = ctx.measureText(label).width + 10;
  const h = 16;
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.fillStyle = bg;
  ctx.fillRect(cx - w * 0.5, cy - h * 0.5, w, h);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(cx - w * 0.5, cy - h * 0.5, w, h);
  ctx.fillStyle = fg;
  ctx.fillText(label, cx, cy + 0.5);
  ctx.restore();
}

function drawSlashRibbons(
  ctx: CanvasRenderingContext2D,
  vp: BlitzViewport,
  run: BlitzRunState,
): void {
  const { tile } = vp;
  for (const r of run.ribbons) {
    const prog = Math.min(1, r.age / Math.max(0.05, r.duration));
    const alpha = Math.pow(1 - prog, 1.3);
    const a = arenaToScreen(vp, r.x1, r.y1);
    const b = arenaToScreen(vp, r.x2, r.y2);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 2) continue;
    const nx = -dy / len;
    const ny = dx / len;
    const halfW = r.width * tile * 0.55 * (1 - prog * 0.55);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;

    // Outer neon Heavy-Metal blade ribbon (tapered diamond)
    const midX = a.x + dx * 0.62;
    const midY = a.y + dy * 0.62;
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(midX + nx * halfW, midY + ny * halfW);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(midX - nx * halfW, midY - ny * halfW);
    ctx.closePath();
    ctx.fill();

    // Hot white-gold razor core
    const coreW = halfW * 0.42;
    ctx.fillStyle = r.coreColor;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(midX + nx * coreW, midY + ny * coreW);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(midX - nx * coreW, midY - ny * coreW);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }
}

function drawCorpses(
  ctx: CanvasRenderingContext2D,
  vp: BlitzViewport,
  run: BlitzRunState,
  art: PaintedArtBank,
): void {
  const sheet = art.choppah.enemyDeaths;
  const { tile } = vp;

  for (const c of run.corpses) {
    drawOneCorpse(ctx, vp, c, sheet, tile);
  }
}

function drawOneCorpse(
  ctx: CanvasRenderingContext2D,
  vp: BlitzViewport,
  c: DeathCorpse,
  sheet: HTMLImageElement | null,
  tile: number,
): void {
  const prog = Math.min(0.999, c.age / Math.max(0.1, c.duration));
  const p = arenaToScreen(vp, c.x, c.y);
  const fade = prog > 0.72 ? 1 - (prog - 0.72) / 0.28 : 1;
  const sz = tile * 2.15;

  ctx.save();
  ctx.globalAlpha = Math.max(0, fade);

  if (sheet && sheet.naturalWidth > 0) {
    let row: number;
    let col: number;
    if (c.kind === 'bisect') {
      row = 0;
      col = Math.min(3, Math.floor(prog * 4));
    } else if (c.kind === 'incinerate') {
      row = 1;
      col = Math.min(3, Math.floor(prog * 4));
    } else if (c.kind === 'electrocute') {
      row = 2;
      col = Math.min(3, Math.floor(prog * 4));
    } else if (c.kind === 'pancake') {
      row = 3;
      col = Math.min(1, Math.floor(prog * 2));
    } else {
      row = 3;
      col = 2 + Math.min(1, Math.floor(prog * 2));
    }
    drawGridCell(ctx, sheet, 4, 4, col, row, p.x - sz * 0.5, p.y - sz * 0.58, sz, sz, false);
  } else {
    ctx.fillStyle =
      c.kind === 'electrocute' ? '#38bdf8' : c.kind === 'incinerate' ? '#f97316' : '#dc2626';
    ctx.beginPath();
    ctx.arc(p.x, p.y, tile * 0.65 * (1 - prog * 0.4), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawProp(
  ctx: CanvasRenderingContext2D,
  vp: BlitzViewport,
  prop: BlitzProp,
  run: BlitzRunState,
  art: PaintedArtBank,
): void {
  const p = arenaToScreen(vp, prop.pos.x, prop.pos.y);
  const { tile } = vp;
  const sheet = art.raid.props;

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(
    p.x,
    p.y + tile * 0.28,
    prop.radius * tile * 0.95,
    prop.radius * tile * 0.48,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  if (prop.kind === 'plasma_coil' && prop.intact) {
    const pulse = 0.65 + 0.35 * Math.sin(run.elapsed * 6.5 + prop.id);
    ctx.save();
    ctx.strokeStyle = `rgba(34, 211, 238, ${0.4 + pulse * 0.45})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, tile * (0.95 + pulse * 0.14), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (sheet && sheet.naturalWidth > 0) {
    const col = prop.kind === 'pillar' ? (prop.intact ? 0 : 1) : prop.intact ? 2 : 3;
    const sz = tile * (prop.kind === 'pillar' ? 2.5 : 2.15);
    drawGridCell(ctx, sheet, 4, 2, col, 0, p.x - sz * 0.5, p.y - sz * 0.62, sz, sz, false);
  } else {
    ctx.fillStyle =
      prop.kind === 'pillar'
        ? prop.intact
          ? '#52525b'
          : '#27272a'
        : prop.intact
          ? '#06b6d4'
          : '#334155';
    ctx.beginPath();
    ctx.arc(p.x, p.y, prop.radius * tile * 0.85, 0, Math.PI * 2);
    ctx.fill();
  }

  if (!prop.intact && prop.kind === 'plasma_coil' && prop.respawnTimer > 0) {
    ctx.fillStyle = '#67e8f9';
    ctx.font = `900 ${Math.max(9, Math.round(tile * 0.4))}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(`${prop.respawnTimer.toFixed(1)}s`, p.x, p.y - tile * 0.65);
  }
}

function drawMine(
  ctx: CanvasRenderingContext2D,
  vp: BlitzViewport,
  mine: BlitzMine,
  art: PaintedArtBank,
): void {
  const p = arenaToScreen(vp, mine.pos.x, mine.pos.y);
  const { tile } = vp;
  const flash = Math.sin(mine.pulsePhase) > 0.2;

  // Crisp danger perimeter ring + subtle movement track vector on patrol mines!
  ctx.save();
  const spd = Math.hypot(mine.vel.x, mine.vel.y);
  if (spd > 0.05) {
    const ux = mine.vel.x / spd;
    const uy = mine.vel.y / spd;
    const tx = p.x + ux * tile * 2.2;
    const ty = p.y + uy * tile * 2.2;
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.45)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.strokeStyle = flash ? 'rgba(239, 68, 68, 0.92)' : 'rgba(220, 38, 38, 0.45)';
  ctx.fillStyle = flash ? 'rgba(239, 68, 68, 0.16)' : 'rgba(127, 29, 29, 0.1)';
  ctx.lineWidth = flash ? 2.2 : 1.5;
  ctx.beginPath();
  ctx.arc(p.x, p.y, mine.radius * tile * 1.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const sheet = art.blitz.hazards;
  if (sheet && sheet.naturalWidth > 0) {
    const sz = tile * 1.75;
    drawGridCell(
      ctx,
      sheet,
      4,
      1,
      flash ? 1 : 0,
      0,
      p.x - sz * 0.5,
      p.y - sz * 0.54,
      sz,
      sz,
      false,
    );
  } else {
    ctx.fillStyle = flash ? '#ef4444' : '#991b1b';
    ctx.beginPath();
    ctx.arc(p.x, p.y, mine.radius * tile * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawEnemy(
  ctx: CanvasRenderingContext2D,
  vp: BlitzViewport,
  e: BlitzEnemy,
  run: BlitzRunState,
  art: PaintedArtBank,
): void {
  const p = arenaToScreen(vp, e.pos.x, e.pos.y);
  const { tile } = vp;

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
  ctx.beginPath();
  ctx.ellipse(
    p.x,
    p.y + tile * 0.32,
    e.radius * tile * 0.95,
    e.radius * tile * 0.45,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  // Windup danger indicator (Sniper laser sight, Repulsor Plasma Charge, or Gunner aim flash!)
  if (e.windupTimer > 0) {
    ctx.save();
    if (e.archetype === 'sniper') {
      const targetX = p.x + Math.cos(e.facing) * tile * 18;
      const targetY = p.y + Math.sin(e.facing) * tile * 18;
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(targetX, targetY);
      ctx.stroke();
    } else if (e.archetype === 'repulsor') {
      // Glowing magenta-cyan orb charging right in front of the cannons!
      const ox = p.x + Math.cos(e.facing) * tile * 0.95;
      const oy = p.y + Math.sin(e.facing) * tile * 0.95;
      const prog = 1 - Math.min(1, e.windupTimer / 0.55);
      ctx.fillStyle = '#f5d0fe';
      ctx.shadowColor = '#e879f9';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(ox, oy, tile * (0.2 + prog * 0.34), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, e.radius * tile * 1.25, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Sprite lookup from Crusade sheets (all 4x1 or 2x1 horizontal strips!)
  const sheets = art.crusade.sheets;
  const img =
    e.archetype === 'grot'
      ? sheets.choppa
      : e.archetype === 'repulsor'
        ? sheets.siege_walker
        : e.archetype === 'shield_warden'
          ? sheets.shield_warden
          : e.archetype === 'gunner'
            ? sheets.shoota
            : e.archetype === 'swarmer'
              ? sheets.void_brood
              : e.archetype === 'sniper'
                ? sheets.recon_drone
                : sheets.tin_trooper;

  // Elite golden-magenta halo & Treasure Grot gold aura!
  if (e.isElite) {
    ctx.save();
    ctx.strokeStyle = '#e879f9';
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 12;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, e.radius * tile * 1.28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else if (e.archetype === 'grot') {
    ctx.save();
    ctx.strokeStyle = '#facc15';
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 10;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, e.radius * tile * 1.15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const flipX = Math.cos(e.facing) < -0.1;
  const baseSz =
    e.archetype === 'repulsor'
      ? 2.35
      : e.archetype === 'shield_warden'
        ? 2.15
        : e.archetype === 'grot'
          ? 1.45
          : e.archetype === 'swarmer'
            ? 1.55
            : 1.85;
  const sz = tile * baseSz * (e.isElite ? 1.28 : 1.0);
  const bob = Math.sin(e.walkCycle) * tile * 0.08;

  ctx.save();
  if (e.hitFlash > 0) {
    ctx.filter = 'brightness(2.4)';
  }
  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const cols = Math.max(1, Math.round(img.naturalWidth / img.naturalHeight));
    const col =
      e.windupTimer > 0 ? cols - 1 : Math.floor(e.walkCycle * 0.9) % Math.max(1, cols - 1);
    drawGridCell(ctx, img, cols, 1, col, 0, p.x - sz * 0.5, p.y - sz * 0.62 + bob, sz, sz, flipX);
  } else {
    ctx.fillStyle =
      e.archetype === 'repulsor'
        ? '#c026d3'
        : e.archetype === 'shield_warden'
          ? '#eab308'
          : '#ef4444';
    ctx.beginPath();
    ctx.arc(p.x, p.y, e.radius * tile, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Aegis Repulsor 360° Pulsing Violet-Cyan Forcefield Dome (Immune to Melee -> PARRY ITS ORB!)
  if (e.repulsorBubble) {
    ctx.save();
    const pulse = 0.72 + 0.28 * Math.sin(run.elapsed * 7.5 + e.id);
    const domeR = tile * 1.18;
    const grad = ctx.createRadialGradient(
      p.x,
      p.y - tile * 0.1,
      domeR * 0.25,
      p.x,
      p.y - tile * 0.1,
      domeR,
    );
    grad.addColorStop(0, 'rgba(232, 121, 249, 0.05)');
    grad.addColorStop(0.75, 'rgba(192, 38, 211, 0.22)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0.44)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y - tile * 0.1, domeR, 0, Math.PI * 2);
    ctx.fill();

    // Rotating 360° energy segments so it's 100% distinct from Shield-Warden's front arc!
    ctx.strokeStyle = '#e879f9';
    ctx.shadowColor = '#e879f9';
    ctx.shadowBlur = 10 * pulse;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y - tile * 0.1, domeR, 0, Math.PI * 2);
    ctx.stroke();

    const spin = run.elapsed * 1.9 + e.id;
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 2.5;
    for (let k = 0; k < 3; k++) {
      const a0 = spin + (k * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y - tile * 0.1, domeR + 3, a0, a0 + 0.85);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Shield-Warden Directional Energy Riot-Shield (rotated to e.facing!)
  if (e.shieldFront) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(e.facing);
    // Crisp golden-cyan front barrier arc matching the exact ~105° mechanical block cone!
    ctx.strokeStyle = '#fde047';
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 10;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(0, 0, tile * 0.96, -0.92, 0.92);
    ctx.stroke();

    const haz = art.blitz.hazards;
    if (haz && haz.naturalWidth > 0) {
      ctx.globalAlpha = 0.85;
      const shSz = tile * 1.35;
      drawGridCell(ctx, haz, 4, 1, 2, 0, tile * 0.18, -shSz * 0.5, shSz, shSz, false);
    }
    ctx.restore();
  }

  // Merciful Krump DOOM-SPARK indicator
  if (e.doomMarked) {
    ctx.save();
    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y - tile * 0.9, tile * 0.26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Stun indicator
  if (e.stunTimer > 0) {
    ctx.fillStyle = '#fde047';
    ctx.font = `900 ${Math.max(10, Math.round(tile * 0.44))}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('★', p.x + Math.sin(run.elapsed * 12) * tile * 0.3, p.y - tile * 1.15);
  }

  // Elite Crown Tag
  if (e.isElite) {
    ctx.font = `900 ${Math.max(9, Math.round(tile * 0.42))}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawPillTag(ctx, p.x, p.y - tile * 1.45, '★ ELITE', '#701a75', '#fef08a');
  }

  // Mini HP bar when damaged
  if (e.hp < e.maxHp) {
    const bw = tile * 1.3;
    const bh = 4;
    const bx = p.x - bw * 0.5;
    const by = p.y - tile * 1.05;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), bh);
  }
}

function drawBoss(
  ctx: CanvasRenderingContext2D,
  vp: BlitzViewport,
  boss: BlitzBoss,
  run: BlitzRunState,
  art: PaintedArtBank,
): void {
  const p = arenaToScreen(vp, boss.pos.x, boss.pos.y);
  const { tile } = vp;

  // Towering shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.54)';
  ctx.beginPath();
  ctx.ellipse(
    p.x,
    p.y + tile * 0.72,
    boss.radius * tile * 1.1,
    boss.radius * tile * 0.5,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  // Staggered 2x Damage Aura!
  if (boss.staggerTimer > 0) {
    ctx.save();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, boss.radius * tile * 1.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const sheet =
    boss.bossId === 'void_archon'
      ? art.raid.bosses3
      : boss.bossId === 'magma_pyrox'
        ? art.raid.bosses2
        : art.raid.bosses;
  const sz = tile * 4.55;
  const bob = Math.sin(boss.walkCycle) * tile * 0.1;
  const col = boss.staggerTimer > 0 ? 3 : boss.cast ? 2 : Math.floor(boss.walkCycle * 0.8) % 2;
  // Void Archon Nyx uses Row 1 (Void Scythe), flashing to Row 0 (Solaris) on Solar Cross-Beam step!
  const row = boss.bossId === 'void_archon' ? (boss.scriptStep % 3 === 2 ? 0 : 1) : 0;

  ctx.save();
  if (boss.hitFlash > 0) {
    ctx.filter = 'brightness(2.2)';
  }
  if (sheet && sheet.naturalWidth > 0) {
    drawGridCell(ctx, sheet, 4, 2, col, row, p.x - sz * 0.5, p.y - sz * 0.62 + bob, sz, sz, false);
  } else {
    ctx.fillStyle =
      boss.bossId === 'void_archon'
        ? '#9333ea'
        : boss.bossId === 'magma_pyrox'
          ? '#ea580c'
          : '#64748b';
    ctx.beginPath();
    ctx.arc(p.x, p.y, boss.radius * tile, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  if (boss.staggerTimer > 0) {
    ctx.font = `900 ${Math.max(11, Math.round(tile * 0.52))}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    drawPillTag(ctx, p.x, p.y - tile * 2.15, `STAGGERED! 2x DMG`, '#ca8a04', '#fef9c3');
  } else if (boss.cast) {
    ctx.font = `900 ${Math.max(10, Math.round(tile * 0.46))}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    drawPillTag(ctx, p.x, p.y - tile * 2.15, boss.cast.name, '#991b1b', '#fde68a');
  }

  if (boss.doomMarked) {
    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, boss.radius * tile * 1.15 + Math.sin(run.elapsed * 14) * 3, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawOrc(
  ctx: CanvasRenderingContext2D,
  vp: BlitzViewport,
  run: BlitzRunState,
  ui: BlitzRenderUi,
  art: PaintedArtBank,
): void {
  const { orc } = run;
  const { tile } = vp;
  const isWaaagh = orc.waaaghTimer > 0;
  const sheet = art.choppah.berserkerAnims;

  // 1. Render fading pixel-art dash afterimage ghosts along the Swift-Strike path!
  if (sheet && sheet.naturalWidth > 0 && orc.dashTrail.length > 0) {
    for (const g of orc.dashTrail) {
      const fade = Math.max(0, 1 - g.age / Math.max(0.05, g.duration));
      const gp = arenaToScreen(vp, g.x, g.y);
      const gSz = tile * (g.isWaaagh ? 2.55 : 2.3);
      const gFlip = Math.cos(g.facing) < -0.1;
      const gRow = g.pose === 'spin' ? 2 : g.pose === 'dive' ? 1 : 0;
      const gCol = g.pose === 'slash_b' ? 2 : 1;
      ctx.save();
      ctx.globalAlpha = fade * 0.42;
      ctx.filter = g.isWaaagh
        ? 'hue-rotate(50deg) brightness(1.5)'
        : 'hue-rotate(155deg) brightness(1.4)';
      drawGridCell(
        ctx,
        sheet,
        4,
        4,
        gCol,
        gRow,
        gp.x - gSz * 0.5,
        gp.y - gSz * 0.64,
        gSz,
        gSz,
        gFlip,
      );
      ctx.restore();
    }
  }

  // 2. Smooth 75ms ease-out visual travel so the eye effortlessly follows the Orc!
  let renderX = orc.pos.x;
  let renderY = orc.pos.y;
  if (orc.dashInterp) {
    const rawT = Math.min(1, orc.dashInterp.elapsed / Math.max(0.01, orc.dashInterp.duration));
    const ease = 1 - Math.pow(1 - rawT, 3);
    renderX = orc.dashInterp.startX + (orc.dashInterp.endX - orc.dashInterp.startX) * ease;
    renderY = orc.dashInterp.startY + (orc.dashInterp.endY - orc.dashInterp.startY) * ease;
  }
  const p = arenaToScreen(vp, renderX, renderY);

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + tile * 0.36, tile * 0.9, tile * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();

  // WAAAGH!! Overdrive emerald-gold rage aura!
  if (isWaaagh) {
    ctx.save();
    const pulse = 0.8 + 0.2 * Math.sin(run.elapsed * 22);
    const grad = ctx.createRadialGradient(p.x, p.y, tile * 0.2, p.x, p.y, tile * 1.7 * pulse);
    grad.addColorStop(0, 'rgba(74, 222, 128, 0.55)');
    grad.addColorStop(0.6, 'rgba(250, 204, 21, 0.28)');
    grad.addColorStop(1, 'rgba(74, 222, 128, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, tile * 1.7 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Diegetic Dash Pip Arcs right under the Orc's feet (zero glance away needed!)
  const maxPips = orc.maxDashPips;
  const arcR = tile * 1.02;
  const gap = 0.22;
  const span = (Math.PI * 2) / maxPips;
  for (let i = 0; i < maxPips; i++) {
    const startA = -Math.PI * 0.5 + i * span + gap * 0.5;
    const endA = startA + span - gap;
    const fill = Math.max(0, Math.min(1, orc.dashPips - i));

    ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(p.x, p.y + tile * 0.2, arcR, startA, endA);
    ctx.stroke();

    if (fill > 0.01) {
      ctx.strokeStyle =
        fill >= 0.999 ? (isWaaagh ? '#4ade80' : '#facc15') : 'rgba(56, 189, 248, 0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y + tile * 0.2, arcR, startA, startA + (endA - startA) * fill);
      ctx.stroke();
    }
  }

  // Subtle swipe cadence recovery ring around Orc boots when between slashes!
  if (orc.swipeCd > 0.01) {
    const readyFrac = 1 - Math.min(1, orc.swipeCd / Math.max(0.05, orc.maxSwipeCd));
    ctx.save();
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(
      p.x,
      p.y + tile * 0.2,
      arcR - 5,
      -Math.PI * 0.5,
      -Math.PI * 0.5 + Math.PI * 2 * readyFrac,
    );
    ctx.stroke();
    ctx.restore();
  }

  // Katana-Zero Focus Ring while aiming in slow-mo!
  if (ui.aimingSlowMo || run.timeScale < 0.5) {
    const fFrac = Math.max(0, Math.min(1, orc.focus / Math.max(0.1, orc.maxFocus)));
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 10;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y + tile * 0.2, arcR + 6, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * fFrac);
    ctx.stroke();
    ctx.restore();
  }

  // Berserker Space Orc Sprite (4x4 choppah_berserker_anims.png)
  const sz = tile * (isWaaagh ? 2.65 : 2.38);
  const flipX = Math.cos(orc.facing) < -0.1;

  let row: number;
  let col: number;
  if (orc.dashAnimTimer > 0) {
    if (orc.dashPose === 'roar') {
      row = 3;
      col = Math.floor(run.elapsed * 14) % 2 === 0 ? 2 : 3;
    } else if (orc.dashPose === 'spin') {
      row = 2;
      col = Math.floor(run.elapsed * 18) % 4;
    } else if (orc.dashPose === 'dive') {
      row = 1;
      col = 2;
    } else if (orc.dashPose === 'slash_b') {
      row = 0;
      col = 2;
    } else {
      row = 0;
      col = 1;
    }
  } else if (isWaaagh) {
    row = 3;
    col = Math.floor(run.elapsed * 8) % 2 === 0 ? 2 : 3;
  } else {
    row = 0;
    col = 0;
  }

  ctx.save();
  if (orc.hitFlash > 0) {
    ctx.filter = 'brightness(2.5) saturate(0.2)';
  } else if (orc.invulnTimer > 0 && Math.floor(run.elapsed * 20) % 2 === 0) {
    ctx.globalAlpha = 0.65;
  }
  const idleBob = orc.dashAnimTimer > 0 ? 0 : Math.sin(run.elapsed * 5) * tile * 0.06;

  if (sheet && sheet.naturalWidth > 0) {
    drawGridCell(
      ctx,
      sheet,
      4,
      4,
      col,
      row,
      p.x - sz * 0.5,
      p.y - sz * 0.64 + idleBob,
      sz,
      sz,
      flipX,
    );
  } else {
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.arc(p.x, p.y, tile * 0.85, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawProjectiles(
  ctx: CanvasRenderingContext2D,
  vp: BlitzViewport,
  run: BlitzRunState,
): void {
  const { tile } = vp;
  for (const pr of run.projectiles) {
    const p = arenaToScreen(vp, pr.pos.x, pr.pos.y);
    const spd = Math.hypot(pr.vel.x, pr.vel.y);
    const tailLen = Math.min(tile * 1.4, Math.max(tile * 0.45, spd * tile * 0.09));
    const ux = spd > 0.01 ? pr.vel.x / spd : 1;
    const uy = spd > 0.01 ? pr.vel.y / spd : 0;

    ctx.save();
    // Comet trail
    const grad = ctx.createLinearGradient(p.x, p.y, p.x - ux * tailLen, p.y - uy * tailLen);
    grad.addColorStop(0, pr.color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = pr.radius * tile * 1.7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x - ux * tailLen, p.y - uy * tailLen);
    ctx.stroke();

    // Deflectable enemy bullets get a crisp pulsing cyan-white glint ring so players know to SLICE them!
    if (pr.team === 'enemy' && pr.deflectable) {
      const pulse = 1 + 0.16 * Math.sin(run.elapsed * 18 + pr.id);
      ctx.strokeStyle = pr.radius >= 0.52 ? '#67e8f9' : 'rgba(224, 242, 254, 0.92)';
      ctx.lineWidth = pr.radius >= 0.52 ? 2.5 : 1.8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pr.radius * tile * 1.45 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      if (pr.radius >= 0.52) {
        ctx.strokeStyle = 'rgba(232, 121, 249, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, pr.radius * tile * 1.85, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Core orb
    ctx.fillStyle = pr.team === 'player' ? '#e0f2fe' : '#ffffff';
    ctx.shadowColor = pr.color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(p.x, p.y, pr.radius * tile * 0.95, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawParticlesAndVfx(
  ctx: CanvasRenderingContext2D,
  vp: BlitzViewport,
  run: BlitzRunState,
  art: PaintedArtBank,
): void {
  const { tile } = vp;

  // 2.5D bouncing particles (pt.size is in base pixel radius, scaled gently with tile)
  for (const pt of run.particles) {
    const p = arenaToScreen(vp, pt.x, pt.y);
    const alpha = Math.max(0, 1 - pt.age / Math.max(0.05, pt.life));
    const r = Math.max(1.5, pt.size * (tile / 24) * alpha);
    ctx.save();
    ctx.globalAlpha = alpha;
    if (pt.additive) ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = pt.color;
    ctx.fillRect(p.x - r, p.y - pt.z * tile - r, r * 2, r * 2);
    ctx.restore();
  }

  // VFX bursts, lightning bolts, explosions & floating arcade text
  for (const v of run.vfx) {
    const prog = Math.min(1, v.age / Math.max(0.05, v.duration));
    const alpha = Math.max(0, 1 - prog);
    const p = arenaToScreen(vp, v.pos.x, v.pos.y);

    ctx.save();
    if (v.kind === 'ring_burst') {
      const r = (v.radius ?? 2.2) * tile * (0.3 + prog * 0.75);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = v.color;
      ctx.lineWidth = 4 * (1 - prog * 0.6);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (v.kind === 'explosion') {
      const r = (v.radius ?? 2.4) * tile;
      const expSheet = art.vfx.explosion;
      if (expSheet && expSheet.naturalWidth > 0) {
        const frame = Math.min(7, Math.floor(prog * 8));
        const col = frame % 4;
        const row = Math.floor(frame / 4);
        const sz = r * 2.1;
        // Soften late explosion frames so incoming bullets & mines stay clearly readable!
        ctx.globalAlpha = prog > 0.35 ? Math.max(0.14, alpha * 0.85) : 0.9;
        drawGridCell(ctx, expSheet, 4, 2, col, row, p.x - sz * 0.5, p.y - sz * 0.55, sz, sz, false);
      } else {
        ctx.globalAlpha = alpha * 0.8;
        ctx.fillStyle = v.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * (0.4 + prog * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (v.kind === 'lightning' && v.targetPos) {
      const b = arenaToScreen(vp, v.targetPos.x, v.targetPos.y);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = v.color;
      ctx.shadowColor = v.color;
      ctx.shadowBlur = 12;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      const midX = (p.x + b.x) * 0.5 + Math.sin(v.id * 7) * tile * 0.55;
      const midY = (p.y + b.y) * 0.5 + Math.cos(v.id * 5) * tile * 0.55;
      ctx.lineTo(midX, midY);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    } else if (v.kind === 'slash_arc') {
      const arcSheet = art.choppah.vfx;
      if (arcSheet && arcSheet.naturalWidth > 0) {
        ctx.translate(p.x, p.y);
        ctx.rotate(v.angle ?? 0);
        ctx.globalAlpha = alpha;
        const sz = tile * 2.4;
        const col = v.color === '#4ade80' ? 2 : v.color === '#ef4444' ? 1 : 0;
        drawGridCell(ctx, arcSheet, 4, 2, col, 0, -sz * 0.5, -sz * 0.5, sz, sz, false);
      }
    }
    ctx.restore();
  }
}

function drawFloatTexts(
  ctx: CanvasRenderingContext2D,
  vp: BlitzViewport,
  run: BlitzRunState,
): void {
  const { tile } = vp;
  for (const v of run.vfx) {
    if (v.kind !== 'float_text' || !v.text) continue;
    const prog = Math.min(1, v.age / Math.max(0.05, v.duration));
    const p = arenaToScreen(vp, v.pos.x, v.pos.y);
    const rise = prog * tile * (v.big ? 1.4 : 1.0);
    const fontSize = Math.round(tile * (v.big ? 0.62 : 0.48));
    ctx.save();
    ctx.globalAlpha = prog > 0.7 ? (1 - prog) / 0.3 : 1;
    ctx.font = `900 ${Math.max(11, fontSize)}px 'Segoe UI', Impact, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#090608';
    ctx.strokeText(v.text, p.x, p.y - rise);
    ctx.fillStyle = v.color;
    ctx.fillText(v.text, p.x, p.y - rise);
    ctx.restore();
  }
}

function drawCalloutRail(
  ctx: CanvasRenderingContext2D,
  vp: BlitzViewport,
  run: BlitzRunState,
): void {
  const item = run.calloutRail[run.calloutRail.length - 1];
  if (!item) return;
  const cx = vp.originX + vp.arenaPxW * 0.5;
  const baseY = vp.originY + vp.tile * (run.boss ? 2.6 : 1.5);
  const prog = Math.min(1, item.age / Math.max(0.1, item.duration));
  const pop = prog < 0.12 ? 0.84 + (prog / 0.12) * 0.22 : 1.0;
  const alpha = prog > 0.68 ? Math.max(0, (1 - prog) / 0.32) : 1;

  ctx.save();
  ctx.translate(cx, baseY);
  ctx.scale(pop, pop);
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.max(14, Math.round(vp.tile * 0.68))}px Impact, 'Segoe UI', system-ui, sans-serif`;
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(8, 4, 6, 0.92)';
  ctx.strokeText(item.text, 0, 0);
  ctx.fillStyle = item.color;
  ctx.fillText(item.text, 0, 0);
  ctx.restore();
}

function drawDamageIndicator(
  ctx: CanvasRenderingContext2D,
  vp: BlitzViewport,
  run: BlitzRunState,
): void {
  const ind = run.damageIndicator;
  if (!ind) return;
  const prog = Math.min(1, ind.age / Math.max(0.1, ind.duration));
  const alpha = Math.max(0, 1 - prog);

  // Brief crimson hit-border flash
  if (prog < 0.55) {
    const edgeA = (1 - prog / 0.55) * 0.42;
    const grad = ctx.createRadialGradient(
      vp.cssW * 0.5,
      vp.cssH * 0.5,
      Math.min(vp.cssW, vp.cssH) * 0.28,
      vp.cssW * 0.5,
      vp.cssH * 0.5,
      Math.max(vp.cssW, vp.cssH) * 0.72,
    );
    grad.addColorStop(0, 'rgba(220, 38, 38, 0)');
    grad.addColorStop(1, `rgba(220, 38, 38, ${edgeA})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, vp.cssW, vp.cssH);
  }

  // Directional crimson chevron pointing directly at WHAT hurt the Orc!
  if (ind.angle !== null) {
    const p = arenaToScreen(vp, run.orc.pos.x, run.orc.pos.y);
    const r = vp.tile * 1.55;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(ind.angle);
    ctx.strokeStyle = '#ef4444';
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = 10;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, r, -0.58, 0.58);
    ctx.stroke();

    // Outward pointer arrow
    ctx.fillStyle = '#fecaca';
    ctx.beginPath();
    ctx.moveTo(r + 10, 0);
    ctx.lineTo(r - 2, -7);
    ctx.lineTo(r - 2, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawSwipeGestureArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  phase: number,
  color: string,
): void {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const t = phase % 1;
  const alpha = t < 0.15 ? t / 0.15 : t > 0.78 ? Math.max(0, (1 - t) / 0.22) : 1;
  const gx = x1 + (x2 - x1) * t;
  const gy = y1 + (y2 - y1) * t;

  ctx.save();
  ctx.globalAlpha = alpha * 0.85;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Arrowhead at destination
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - Math.cos(ang - 0.5) * 10, y2 - Math.sin(ang - 0.5) * 10);
  ctx.lineTo(x2 - Math.cos(ang + 0.5) * 10, y2 - Math.sin(ang + 0.5) * 10);
  ctx.closePath();
  ctx.fill();

  // Animated gliding thumb-dot along the swipe vector
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(gx, gy, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(gx, gy, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawOnboardingCues(
  ctx: CanvasRenderingContext2D,
  vp: BlitzViewport,
  run: BlitzRunState,
): void {
  if (run.phase !== 'playing') return;
  const { tile } = vp;
  const bob = Math.sin(run.elapsed * 6) * 3;
  const phase = (run.elapsed * 0.95) % 1;

  ctx.save();
  ctx.font = `900 ${Math.max(10, Math.round(tile * 0.48))}px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Cue 1: Chamber 1-1 Wave 1 (before 1st swipe) -> animated drag-gesture arrow starting on your Orc!
  if (run.chamberIndex === 0 && run.waveIndex === 0 && run.slashCount === 0) {
    const o = arenaToScreen(vp, run.orc.pos.x, run.orc.pos.y);
    const dx = -tile * 1.1;
    const dy = -tile * 4.2;
    drawSwipeGestureArrow(ctx, o.x, o.y - tile * 0.4, o.x + dx, o.y + dy, phase, '#facc15');
    drawPillTag(ctx, o.x, o.y + tile * 1.45, 'SWIPE', '#854d0e', '#fef08a');
  }

  // Cue 2: Chamber 1-1 Wave 2 (before 1st parry) -> pulsing ring + cross-slash arrow on incoming orb!
  if (run.chamberIndex === 0 && run.waveIndex === 1 && run.totalDeflects === 0) {
    const orb = run.projectiles.find((p) => p.team === 'enemy' && p.deflectable);
    if (orb) {
      const op = arenaToScreen(vp, orb.pos.x, orb.pos.y);
      const pulseR = tile * (1.05 + Math.sin(run.elapsed * 14) * 0.14);
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 10;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(op.x, op.y, pulseR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      drawSwipeGestureArrow(
        ctx,
        op.x - tile * 2.0,
        op.y + tile * 0.7,
        op.x + tile * 2.0,
        op.y - tile * 0.7,
        phase,
        '#38bdf8',
      );
      drawPillTag(ctx, op.x, op.y - tile * 1.55 + bob, 'PARRY', '#0369a1', '#e0f2fe');
    } else {
      const rep = run.enemies.find((e) => e.archetype === 'repulsor' && e.repulsorBubble);
      if (rep) {
        const rp = arenaToScreen(vp, rep.pos.x, rep.pos.y);
        drawPillTag(ctx, rp.x, rp.y - tile * 1.55 + bob, 'PARRY SHOT', '#701a75', '#f5d0fe');
      }
    }
  }

  // Cue 3: Chamber 1-2 Wave 1 (before 1st backstab) -> point at the Shield-Warden's open back!
  if (run.chamberIndex === 1 && run.waveIndex === 0 && run.totalBackstabs === 0) {
    const warden = run.enemies.find((e) => e.archetype === 'shield_warden' && e.shieldFront);
    if (warden) {
      const bx = warden.pos.x - Math.cos(warden.facing) * 1.3;
      const by = warden.pos.y - Math.sin(warden.facing) * 1.3;
      const bp = arenaToScreen(vp, bx, by);
      drawPillTag(ctx, bp.x, bp.y - tile * 0.45 + bob, 'FLANK', '#15803d', '#dcfce7');
    }
  }

  ctx.restore();
}

function drawVignettes(
  ctx: CanvasRenderingContext2D,
  vp: BlitzViewport,
  run: BlitzRunState,
  ui: BlitzRenderUi,
): void {
  // Katana-Zero Cyan-Violet Bullet-Time Vignette!
  if (run.timeScale < 0.55) {
    const strength = Math.min(1, (0.55 - run.timeScale) / 0.33);
    const grad = ctx.createRadialGradient(
      vp.cssW * 0.5,
      vp.cssH * 0.5,
      Math.min(vp.cssW, vp.cssH) * 0.25,
      vp.cssW * 0.5,
      vp.cssH * 0.5,
      Math.max(vp.cssW, vp.cssH) * 0.72,
    );
    grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    grad.addColorStop(1, `rgba(14, 116, 144, ${0.42 * strength})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, vp.cssW, vp.cssH);

    // Subtle drag anchor thumb-ring indicator where the player's finger started
    if (ui.dragAnchorScreen && ui.dragCurrentScreen) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ui.dragAnchorScreen.x, ui.dragAnchorScreen.y, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(ui.dragAnchorScreen.x, ui.dragAnchorScreen.y);
      ctx.lineTo(ui.dragCurrentScreen.x, ui.dragCurrentScreen.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  // WAAAGH!! Overdrive Emerald-Gold Fire Vignette!
  if (run.orc.waaaghTimer > 0) {
    const pulse = 0.75 + 0.25 * Math.sin(run.elapsed * 18);
    const grad = ctx.createRadialGradient(
      vp.cssW * 0.5,
      vp.cssH * 0.5,
      Math.min(vp.cssW, vp.cssH) * 0.3,
      vp.cssW * 0.5,
      vp.cssH * 0.5,
      Math.max(vp.cssW, vp.cssH) * 0.72,
    );
    grad.addColorStop(0, 'rgba(74, 222, 128, 0)');
    grad.addColorStop(1, `rgba(22, 163, 74, ${0.34 * pulse})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, vp.cssW, vp.cssH);
  }
}

export function renderBlitzFrame(
  ctx: CanvasRenderingContext2D,
  vp: BlitzViewport,
  run: BlitzRunState,
  ui: BlitzRenderUi,
  art: PaintedArtBank,
  dpr: number,
): void {
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;

  // Screen shake offset
  if (run.shakeIntensity > 0.1) {
    const sx = (Math.sin(run.totalRunElapsed * 73) * run.shakeIntensity) | 0;
    const sy = (Math.cos(run.totalRunElapsed * 61) * run.shakeIntensity) | 0;
    ctx.translate(sx, sy);
  }

  drawArenaFloor(ctx, vp, run, art);
  drawTelegraphs(ctx, vp, run);

  // Live Choppa Trajectory Preview Beam (under sprites so silhouettes pop!)
  const hasPreview = run.phase === 'playing' && ui.swipePreview && ui.swipePreview.valid;
  if (hasPreview && ui.swipePreview) {
    drawSwipePreviewBeam(ctx, vp, run, ui.swipePreview);
  }

  drawSlashRibbons(ctx, vp, run);
  drawCorpses(ctx, vp, run, art);

  // Y-sorted renderables for clean 2.5D Heavy Metal depth layering
  type DrawItem = { y: number; draw: () => void };
  const items: DrawItem[] = [];

  for (const prop of run.props) {
    items.push({ y: prop.pos.y, draw: () => drawProp(ctx, vp, prop, run, art) });
  }
  for (const mine of run.mines) {
    items.push({ y: mine.pos.y, draw: () => drawMine(ctx, vp, mine, art) });
  }
  for (const enemy of run.enemies) {
    items.push({ y: enemy.pos.y, draw: () => drawEnemy(ctx, vp, enemy, run, art) });
  }
  if (run.boss) {
    const boss = run.boss;
    items.push({ y: boss.pos.y + 0.35, draw: () => drawBoss(ctx, vp, boss, run, art) });
  }
  items.push({ y: run.orc.pos.y + 0.05, draw: () => drawOrc(ctx, vp, run, ui, art) });

  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();

  // Explosions & sparks first, then Projectiles ON TOP so incoming bullets are NEVER hidden!
  drawParticlesAndVfx(ctx, vp, run, art);
  drawProjectiles(ctx, vp, run);
  drawFloatTexts(ctx, vp, run);
  drawOnboardingCues(ctx, vp, run);
  // Crisp tactical pill tags drawn OVER sprites so KILL / DEFLECT / MINE! are never occluded!
  if (hasPreview && ui.swipePreview) {
    drawSwipePreviewTags(ctx, vp, ui.swipePreview);
  }
  // Grot Pinata Countdown Pill
  if (run.pendingReward === 'grot_pinata' && run.pinataTimer > 0) {
    ctx.save();
    ctx.font = `900 ${Math.max(12, Math.round(vp.tile * 0.58))}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawPillTag(
      ctx,
      vp.originX + vp.arenaPxW * 0.5,
      vp.originY + vp.tile * 1.15,
      `🪙 PINATA: ${run.pinataTimer.toFixed(1)}s`,
      '#78350f',
      '#fef08a',
    );
    ctx.restore();
  }
  drawCalloutRail(ctx, vp, run);
  drawDamageIndicator(ctx, vp, run);
  drawVignettes(ctx, vp, run, ui);

  ctx.restore();
}
