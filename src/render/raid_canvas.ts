/**
 * Crisp 1-Screen Full-Arena Retro Pixel-Art Canvas 2D Renderer for IRON VANGUARD.
 * - Fits the entire 28x18 boss arena cleanly between the top Boss HUD and bottom 8-Button Master Bar
 *   on both 1280x800 desktop and 375x812 mobile portrait.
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

export interface RaidUiOverlayState {
  readonly selectedHeroId: HeroId | null;
  readonly dragHeroId: HeroId | null;
  readonly dragWorld: Vec2 | null;
  readonly armedSkillId: SkillId | null;
  readonly pointerWorld: Vec2 | null;
}

export function computeRaidViewport(viewW: number, viewH: number): RaidViewport {
  const isMobile = viewW < 640;
  const topPad = isMobile ? 132 : 84;
  const botPad = isMobile ? 148 : 108;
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

  // Main Arena Deck
  const floorTex =
    run.biome === 'gilded_foundry'
      ? (art.crusade.biomes.foundry ?? art.terrainSteel)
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

  // Heavy-Metal Iron Border Frame around the Arena
  ctx.strokeStyle = run.biome === 'gilded_foundry' ? '#ca8a04' : '#ea580c';
  ctx.lineWidth = 3;
  ctx.strokeRect(offsetX, offsetY, aw, ah);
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
        ? 'rgba(74, 222, 128, 0.18)'
        : ring.kind === 'rail_turret'
          ? 'rgba(250, 204, 21, 0.16)'
          : 'rgba(56, 189, 248, 0.16)'
      : 'rgba(148, 163, 184, 0.1)';
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.fill();

  // Base dashed ring border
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

  // Center Socket Structure Icon (Turret or Gate Pad!)
  if (ring.kind === 'rail_turret' && ring.owner === 'player' && art.crusade.sheets.grot_turret) {
    drawGridCell(
      ctx,
      art.crusade.sheets.grot_turret,
      4,
      1,
      0,
      0,
      s.x,
      s.y - 4,
      vp.tilePx * 1.6,
      vp.tilePx * 1.6,
    );
  } else if (ring.kind === 'war_gate' && art.crusade.pads.boyz_hut) {
    ctx.globalAlpha = ring.owner === 'player' ? 0.95 : 0.45;
    const sz = vp.tilePx * 1.8;
    ctx.drawImage(art.crusade.pads.boyz_hut, s.x - sz * 0.5, s.y - sz * 0.5, sz, sz);
    ctx.globalAlpha = 1;
  } else {
    const pulse = 0.65 + 0.3 * Math.sin(time * 6 + ring.id);
    ctx.fillStyle = col;
    ctx.globalAlpha = pulse;
    ctx.beginPath();
    ctx.arc(s.x, s.y, vp.tilePx * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Crisp Ring Label Pill
  const lbl = ring.contested
    ? 'CONTESTED!'
    : ring.owner === 'player'
      ? `★ ${ring.label}`
      : `HOLD: ${ring.label}`;
  const fontPx = Math.max(8, Math.round(vp.tilePx * 0.27));
  ctx.font = `900 ${fontPx}px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  const tw = ctx.measureText(lbl).width + 10;
  ctx.fillStyle = 'rgba(5, 6, 12, 0.88)';
  ctx.fillRect(s.x - tw * 0.5, s.y + r - 4, tw, fontPx + 5);
  ctx.fillStyle = col;
  ctx.fillText(lbl, s.x, s.y + r + fontPx - 2);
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
  const sz = vp.tilePx * (p.kind === 'pillar' ? 2.3 : 1.75);

  if (!p.intact) {
    // Shattered Pillar rubble OR respawning Plasma Coil socket
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
    ctx.beginPath();
    ctx.arc(s.x, s.y, p.radius * vp.tilePx * 0.9, 0, Math.PI * 2);
    ctx.fill();
    if (p.kind === 'plasma_coil' && p.respawnTimer > 0) {
      ctx.fillStyle = '#64748b';
      ctx.font = `900 ${Math.max(8, Math.round(vp.tilePx * 0.25))}px ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(`COIL ${Math.ceil(p.respawnTimer)}s`, s.x, s.y + 3);
    } else if (art.choppah.bunkersHazards) {
      drawGridCell(ctx, art.choppah.bunkersHazards, 4, 2, 1, 0, s.x, s.y, sz, sz, { alpha: 0.72 });
    }
    ctx.restore();
    return;
  }

  if (p.kind === 'pillar') {
    ctx.fillStyle = 'rgba(5, 6, 10, 0.55)';
    ctx.fillRect(s.x - sz * 0.35, s.y + sz * 0.14, sz * 0.7, sz * 0.22);
    if (art.choppah.bunkersHazards) {
      drawGridCell(ctx, art.choppah.bunkersHazards, 4, 2, 0, 0, s.x, s.y - sz * 0.1, sz, sz);
    } else {
      ctx.fillStyle = '#475569';
      ctx.fillRect(s.x - sz * 0.3, s.y - sz * 0.4, sz * 0.6, sz * 0.7);
    }
    return;
  }

  // Volatile Plasma Coil (Electric Cyan glowing barrel!)
  const pulse = 0.55 + 0.4 * Math.sin(time * 10 + p.id);
  ctx.save();
  ctx.strokeStyle = `rgba(56, 189, 248, ${pulse.toFixed(2)})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(s.x, s.y, p.radius * vp.tilePx * 1.25, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  if (art.choppah.props) {
    drawGridCell(ctx, art.choppah.props, 4, 2, Math.floor(time * 6) % 2, 0, s.x, s.y - 4, sz, sz);
  } else {
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(s.x - 10, s.y - 14, 20, 24);
  }
}

function drawTelegraph(ctx: CanvasRenderingContext2D, vp: RaidViewport, t: ArenaTelegraph): void {
  const frac = Math.min(1, t.age / Math.max(0.01, t.duration));
  const s = arenaToScreen(vp, t.pos);
  const rad = t.radius * vp.tilePx;

  ctx.save();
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

function resolveHeroSpriteCell(h: HeroState): [number, number] {
  const acting = h.animTimer > 0 || h.bulwarkTimer > 0 || h.rezChannelTimer > 0;
  if (h.id === 'healer') return [acting ? 1 : 0, 0];
  if (h.id === 'wizard') return [acting ? 3 : 2, 0];
  if (h.id === 'rogue') return [acting ? 1 : 0, 1];
  // tank (Grimgor): Col 2 = shield-wall stance, Col 3 = roaring war-cry!
  return [h.animTimer > 0 && h.bulwarkTimer <= 0 ? 3 : 2, 1];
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

  // 1. Arena Floor
  drawArenaFloor(ctx, vp, run, art);

  // 2. Socket-RTS Control Rings
  for (const ring of run.rings) {
    drawControlRing(ctx, vp, ring, run.elapsed, art);
  }

  // 3. Geometric Telegraphs & Persistent Pools
  for (const t of run.telegraphs) {
    drawTelegraph(ctx, vp, t);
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
      const b = arenaToScreen(vp, ui.dragWorld);
      ctx.save();
      ctx.strokeStyle = dh.color;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.fillStyle = dh.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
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

  // 6. Sister Astra's Emerald Auto-Heal Beam (Always visible so player sees live healing!)
  const healer = run.heroes.find((h) => h.id === 'healer');
  if (healer && healer.alive && healer.healBeamTargetId && healer.webbedTimer <= 0) {
    const target = run.heroes.find((h) => h.id === healer.healBeamTargetId);
    if (target && target.alive && target.id !== healer.id) {
      const a = arenaToScreen(vp, healer.pos);
      const b = arenaToScreen(vp, target.pos);
      ctx.save();
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.55)';
      ctx.lineWidth = 5 + Math.sin(run.elapsed * 16) * 1.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - 6);
      ctx.lineTo(b.x, b.y - 6);
      ctx.stroke();
      ctx.strokeStyle = '#dcfce7';
      ctx.lineWidth = 2;
      ctx.stroke();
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

  // 4 Heroes!
  for (const h of run.heroes) {
    items.push({
      y: h.pos.y,
      draw: () => {
        const s = arenaToScreen(vp, h.pos);
        const sz = vp.tilePx * 2.15;

        // Selection / Role Halo on ground
        ctx.save();
        ctx.strokeStyle = h.color;
        ctx.lineWidth = ui.selectedHeroId === h.id || ui.dragHeroId === h.id ? 3.5 : 2;
        ctx.globalAlpha = h.alive ? 0.85 : 0.35;
        ctx.beginPath();
        ctx.ellipse(
          s.x,
          s.y + vp.tilePx * 0.16,
          vp.tilePx * 0.72,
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
          ctx.fillText(`BOMB ${h.bombTimer.toFixed(1)}s!`, s.x, s.y - sz * 0.66);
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
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(s.x, s.y - 6, vp.tilePx * 1.0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        const [col, row] = resolveHeroSpriteCell(h);
        if (art.raid.heroes) {
          drawGridCell(ctx, art.raid.heroes, 4, 2, col, row, s.x, s.y - sz * 0.28, sz, sz, {
            flipX: Math.cos(h.facing) < -0.2,
            alpha: h.alive ? 1 : 0.3,
            bright: h.hitFlash > 0 || h.invulnTimer > 0.1,
          });
        } else {
          ctx.fillStyle = h.color;
          ctx.fillRect(s.x - 12, s.y - 22, 24, 28);
        }

        if (h.alive && h.webbedTimer > 0) {
          ctx.strokeStyle = '#e879f9';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(s.x - 14, s.y - 28, 28, 32);
        }

        if (h.alive) {
          drawHpBar(ctx, s.x, s.y - sz * 0.72, 36, h.hp, h.maxHp, h.color, h.shield);
        } else {
          ctx.fillStyle = '#ef4444';
          ctx.font = '900 10px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.fillText('DOWN [R]', s.x, s.y - 16);
        }
      },
    });
  }

  // Towering Raid Boss!
  if (run.boss.hp > 0) {
    const b = run.boss;
    items.push({
      y: b.pos.y,
      draw: () => {
        const s = arenaToScreen(vp, b.pos);
        const sz = vp.tilePx * 4.5;
        ctx.fillStyle = 'rgba(5, 6, 10, 0.65)';
        ctx.beginPath();
        ctx.ellipse(
          s.x,
          s.y + vp.tilePx * 0.5,
          vp.tilePx * 1.9,
          vp.tilePx * 0.9,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();

        // Exposed / Staggered Ring beneath Boss
        if (b.staggerTimer > 0 || b.exposedTimer > 0) {
          ctx.save();
          ctx.strokeStyle = b.staggerTimer > 0 ? '#facc15' : '#38bdf8';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(s.x, s.y + 4, vp.tilePx * 2.15, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        const wobble = b.staggerTimer > 0 ? Math.sin(run.elapsed * 35) * 4 : 0;
        if (art.raid.bosses) {
          drawGridCell(
            ctx,
            art.raid.bosses,
            2,
            1,
            b.bossId === 'arachna_9' ? 1 : 0,
            0,
            s.x + wobble,
            s.y - sz * 0.22,
            sz,
            sz,
            {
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
          ctx.fillStyle = 'rgba(5, 6, 12, 0.9)';
          ctx.fillRect(s.x - 66, s.y - sz * 0.64, 132, 14);
          ctx.fillStyle =
            b.staggerTimer > 0 ? '#facc15' : b.exposedTimer > 0 ? '#38bdf8' : '#f97316';
          ctx.font = '900 10px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(tag, s.x, s.y - sz * 0.64 + 10);
        }
      },
    });
  }

  items.sort((a, c) => a.y - c.y);
  for (const it of items) it.draw();

  // 8. Projectiles
  for (const pr of run.projectiles) {
    const s = arenaToScreen(vp, pr.pos);
    ctx.save();
    ctx.fillStyle = pr.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, pr.shredArmor ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 9. Combat VFX & Floating Arcade Damage/Heal Text
  for (const v of run.vfx) {
    const frac = Math.min(1, v.age / Math.max(0.01, v.duration));
    const s = arenaToScreen(vp, v.pos);
    ctx.save();
    if (v.kind === 'ring_burst') {
      const r = (v.radius ?? 4) * vp.tilePx * (0.25 + frac * 0.85);
      ctx.globalAlpha = Math.max(0, 1 - frac);
      ctx.strokeStyle = v.color;
      ctx.lineWidth = Math.max(2, 6 * (1 - frac));
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (v.kind === 'explosion' || v.kind === 'meteor') {
      const sz = (v.radius ?? 3) * vp.tilePx * 2.1;
      if (art.vfx.explosion) {
        const idx = Math.min(7, Math.floor(frac * 8));
        drawGridCell(ctx, art.vfx.explosion, 4, 2, idx % 4, Math.floor(idx / 4), s.x, s.y, sz, sz);
      } else {
        ctx.globalAlpha = 1 - frac;
        ctx.fillStyle = v.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, sz * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (v.kind === 'lightning' && v.targetPos) {
      const t = arenaToScreen(vp, v.targetPos);
      ctx.globalAlpha = 1 - frac;
      ctx.strokeStyle = v.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo((s.x + t.x) * 0.5 + 8, (s.y + t.y) * 0.5 - 8);
      ctx.lineTo(t.x, t.y);
      ctx.stroke();
    } else if (v.kind === 'cone_blast' && v.angle !== undefined) {
      const r = (v.radius ?? 6) * vp.tilePx * (0.4 + frac * 0.7);
      ctx.globalAlpha = 1 - frac;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.arc(s.x, s.y, r, v.angle - 0.65, v.angle + 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (v.kind === 'slash') {
      const r = (v.radius ?? 2.6) * vp.tilePx;
      ctx.globalAlpha = 1 - frac;
      ctx.strokeStyle = v.color;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r * 0.7, (v.angle ?? 0) - 1.1, (v.angle ?? 0) + 1.1);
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
