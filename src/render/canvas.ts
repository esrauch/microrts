/**
 * Retro pixel-art Canvas renderer for the Fleeing HQ Walker roguelike.
 * - `renderArena` / `renderFork` draw the world into the low-resolution art buffer.
 * - `renderArenaOverlay` / `renderForkOverlay` draw crisp screen-space text labels on top.
 */
import { UNIT_DEFS, WORLD_SCALE } from '../game/defs';
import type { GameMap } from '../game/map';
import { GENERAL_PAD_DEFS, WEAPON_PAD_DEFS, type GeneralPadId } from '../game/modules';
import type { ActNode, RunState } from '../game/run';
import { HQ_GENERAL_OFFSETS, HQ_WEAPON_OFFSETS } from '../game/sim';
import type { ArenaState, Derelict, Unit, Vec2 } from '../game/types';
import { pixelBar, pixelDisc, pixelLine, pixelRing } from './pixel';
import { drawSprite, type SpriteBank } from './sprites';
import { drawWaterGlints, paintTerrain, paintTerrainRows } from './terrain';
import type { Viewport } from './viewport';

export interface RenderUiState {
  /** Currently armed or dragged General pad slot index (null when idle). */
  readonly armedSlot: number | null;
  /** True while dragging from a bottom-bar ability button onto the canvas. */
  readonly draggingAbility: boolean;
  /** Current pointer position in world coordinates. */
  readonly pointerWorld: Vec2 | null;
}

export function forkSignpostPositions(count: number): Vec2[] {
  if (count <= 1) return [{ x: 16, y: 16 }];
  return [
    { x: 8.5, y: 16 },
    { x: 23.5, y: 16 },
  ];
}

interface CachedTerrain {
  canvas: HTMLCanvasElement;
  scrollRow: number;
}

const terrainCache = new WeakMap<GameMap, CachedTerrain>();

function terrainLayer(map: GameMap, tilePx: number, scrollRow = 0): HTMLCanvasElement {
  const w = map.width * tilePx;
  const h = map.height * tilePx;
  const cached = terrainCache.get(map);
  if (cached && cached.scrollRow === scrollRow && cached.canvas.width === w) {
    return cached.canvas;
  }

  const canvas = cached?.canvas ?? document.createElement('canvas');
  const tctx = canvas.getContext('2d');
  const delta = cached ? scrollRow - cached.scrollRow : 0;

  // Incremental shift: copy existing pixels downward and paint ONLY the newly scrolled top rows!
  if (cached && tctx && canvas.width === w && canvas.height === h && delta > 0 && delta < 8) {
    const shiftPx = delta * tilePx;
    tctx.drawImage(canvas, 0, 0, w, h - shiftPx, 0, shiftPx, w, h - shiftPx);
    // Repaint `delta + 1` rows at the top so shore/boulder edges blend seamlessly.
    const paintRows = Math.min(map.height, delta + 1);
    const strip = paintTerrainRows(map, tilePx, 0, paintRows, scrollRow);
    tctx.putImageData(new ImageData(strip, w, paintRows * tilePx), 0, 0);
    cached.scrollRow = scrollRow;
    return canvas;
  }

  canvas.width = w;
  canvas.height = h;
  if (tctx) {
    tctx.putImageData(new ImageData(paintTerrain(map, tilePx, scrollRow), w, h), 0, 0);
  }
  terrainCache.set(map, { canvas, scrollRow });
  return canvas;
}

function drawTerrainBase(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  map: GameMap,
  time: number,
  scrollRow = 0,
  scrollTileAccum = 0,
): void {
  const ts = vp.tileSize;
  const mapW = map.width * ts;
  const mapH = map.height * ts;
  ctx.fillStyle = '#141820';
  ctx.fillRect(vp.originX - 2, vp.originY - 2, mapW + 4, mapH + 4);

  const layer = terrainLayer(map, ts, scrollRow);
  const subPx = Math.floor(scrollTileAccum * ts);

  ctx.save();
  ctx.beginPath();
  ctx.rect(vp.originX, vp.originY, mapW, mapH);
  ctx.clip();
  // Seamlessly paint the 0..ts pixel strip above row 0 from row 0 while scrolling
  if (subPx > 0) {
    ctx.drawImage(layer, 0, 0, mapW, ts, vp.originX, vp.originY + subPx - ts, mapW, ts);
  }
  ctx.drawImage(layer, vp.originX, vp.originY + subPx);
  ctx.restore();

  drawWaterGlints(ctx, vp, map, time, scrollRow, subPx);
}

function drawMagmaBasin(ctx: CanvasRenderingContext2D, vp: Viewport, arena: ArenaState): void {
  if (!arena.magma) return;
  const { basin, phase } = arena.magma;
  const tl = vp.worldToScreen(basin.x0, basin.y0);
  const br = vp.worldToScreen(basin.x1 + 1, basin.y1 + 1);
  const w = Math.round(br.x - tl.x);
  const h = Math.round(br.y - tl.y);

  ctx.save();
  if (phase === 'calm') {
    ctx.fillStyle = 'rgba(62, 34, 24, 0.35)';
    ctx.fillRect(Math.round(tl.x), Math.round(tl.y), w, h);
    ctx.strokeStyle = '#7a442c';
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(tl.x) + 0.5, Math.round(tl.y) + 0.5, w - 1, h - 1);
  } else if (phase === 'warning') {
    const pulse = 0.28 + 0.22 * Math.sin(arena.time * 10);
    ctx.fillStyle = `rgba(255, 110, 30, ${pulse.toFixed(2)})`;
    ctx.fillRect(Math.round(tl.x), Math.round(tl.y), w, h);
    ctx.strokeStyle = '#ff9933';
    ctx.lineWidth = 2;
    ctx.strokeRect(Math.round(tl.x) + 1, Math.round(tl.y) + 1, w - 2, h - 2);
  } else {
    ctx.fillStyle = 'rgba(255, 76, 18, 0.78)';
    ctx.fillRect(Math.round(tl.x), Math.round(tl.y), w, h);
    // Bright lava veins
    ctx.fillStyle = '#ffe066';
    for (let i = 0; i < 6; i++) {
      const rx = Math.round(tl.x + ((i * 53 + arena.time * 12) % Math.max(8, w - 12)));
      const ry = Math.round(tl.y + ((i * 37) % Math.max(8, h - 4)));
      ctx.fillRect(rx, ry, 10, 2);
    }
  }
  ctx.restore();
}

function drawDerelicts(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  sprites: SpriteBank,
  arena: ArenaState,
): void {
  const ts = vp.tileSize * WORLD_SCALE.entity;

  // Subtle sequence line showing the upward capture path
  for (let i = 0; i < arena.derelicts.length - 1; i++) {
    const a = arena.derelicts[i];
    const b = arena.derelicts[i + 1];
    if (!a || !b) continue;
    const pa = vp.worldToScreen(a.x, a.y);
    const pb = vp.worldToScreen(b.x, b.y);
    pixelLine(ctx, pa.x, pa.y, pb.x, pb.y, 'rgba(255, 210, 77, 0.22)');
  }

  for (const d of arena.derelicts) {
    const pos = vp.worldToScreen(d.x, d.y);
    const r = Math.round(ts * 0.96);

    if (d.state === 'neutral' || d.state === 'capturing') {
      const ringColor = d.state === 'capturing' ? '#66f0ff' : d.nearHq ? '#ffd24d' : '#ff9944';
      pixelRing(ctx, pos.x, pos.y, r, ringColor, { dash: [3, 3] });
      if (d.captureProgress > 0.01) {
        pixelRing(ctx, pos.x, pos.y, r + 2, '#66f0ff', { sweep: d.captureProgress });
        pixelRing(ctx, pos.x, pos.y, r + 3, '#66f0ff', { sweep: d.captureProgress });
      }
      drawSprite(ctx, sprites, {
        id: 'derelict',
        anim: 'intact',
        elapsedSeconds: d.animTime,
        team: 'neutral',
        x: pos.x,
        y: pos.y,
        tileSize: ts,
      });
    } else if (d.state === 'captured') {
      const pulse = Math.sin(arena.time * 6) > 0;
      pixelRing(ctx, pos.x, pos.y, r, pulse ? '#56ff9a' : '#66f0ff');
      pixelRing(ctx, pos.x, pos.y, r + 2, '#ffffff', { dash: [3, 3] });
      drawSprite(ctx, sprites, {
        id: 'derelict',
        anim: 'salvaging',
        elapsedSeconds: d.animTime,
        team: 'player',
        x: pos.x,
        y: pos.y,
        tileSize: ts,
      });
    } else if (d.state === 'building') {
      pixelRing(ctx, pos.x, pos.y, r, '#ffd24d');
      const stage = Math.min(2, Math.floor(d.buildProgress * 3));
      drawSprite(ctx, sprites, {
        id: 'extractor',
        anim: 'build',
        elapsedSeconds: stage,
        team: 'player',
        x: pos.x,
        y: pos.y,
        tileSize: ts * 1.15,
      });
      pixelBar(ctx, pos.x, pos.y - ts * 0.85, ts * 1.2, d.buildProgress, '#ffd24d');
    } else if (d.state === 'collecting') {
      const progress = 1 - d.oreRemaining / Math.max(1, d.oreTotal);
      pixelRing(ctx, pos.x, pos.y, r, '#56ff9a');
      if (progress > 0.01) {
        pixelRing(ctx, pos.x, pos.y, r + 2, '#ffd24d', { sweep: progress });
      }
      drawSprite(ctx, sprites, {
        id: 'extractor',
        anim: 'idle',
        elapsedSeconds: d.animTime,
        team: 'player',
        x: pos.x,
        y: pos.y,
        tileSize: ts * 1.15,
      });
      if (d.collectorHp < d.collectorMaxHp) {
        pixelBar(
          ctx,
          pos.x,
          pos.y - ts * 0.85,
          ts * 1.2,
          d.collectorHp / d.collectorMaxHp,
          '#56ff9a',
        );
      }
    } else {
      drawSprite(ctx, sprites, {
        id: 'derelict',
        anim: 'emptied',
        elapsedSeconds: 0,
        team: 'neutral',
        x: pos.x,
        y: pos.y,
        tileSize: ts,
      });
    }
  }
}

function deckBaySpriteId(padId: GeneralPadId | null): string {
  if (!padId) return 'pad_empty';
  const cat = GENERAL_PAD_DEFS[padId].category;
  if (cat === 'defense') return 'pad_defense_bay';
  if (cat === 'utility') return 'pad_repair_bay';
  if (cat === 'strike') return 'pad_strike_bay';
  return 'pad_unit_bay';
}

function drawHqWalker(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  sprites: SpriteBank,
  arena: ArenaState,
  run: RunState,
  ui: RenderUiState,
): void {
  const { hq } = arena;
  const walkOffsetY = (1 - hq.walkInProgress) * 6.5;
  const drawY = hq.y + walkOffsetY;
  const pos = vp.worldToScreen(hq.x, drawY);
  const ts = vp.tileSize * WORLD_SCALE.entity;
  const walking = arena.crawlSpeed > 0 || hq.walkInProgress < 1;

  drawSprite(ctx, sprites, {
    id: 'hq_walker',
    anim: walking ? 'walk' : 'idle',
    elapsedSeconds: hq.animTime,
    team: 'player',
    x: pos.x,
    y: pos.y,
    tileSize: ts,
  });

  // Inline Weapon Pad sockets & rotating turrets on forward shoulders
  for (let i = 0; i < run.weaponPads.length; i++) {
    const pad = run.weaponPads[i];
    const off = HQ_WEAPON_OFFSETS[i % HQ_WEAPON_OFFSETS.length] ?? [0, -2.35];
    const tpos = vp.worldToScreen(hq.x + off[0], drawY + off[1]);
    if (!pad) {
      drawSprite(ctx, sprites, {
        id: 'pad_empty',
        anim: 'idle',
        elapsedSeconds: 0,
        team: 'neutral',
        x: tpos.x,
        y: tpos.y,
        tileSize: ts,
      });
      continue;
    }
    const turret = hq.turrets.find((t) => t.slotIndex === i);
    const def = WEAPON_PAD_DEFS[pad.id];
    drawSprite(ctx, sprites, {
      id: def.spriteId,
      anim: turret && turret.attackCd > Math.max(0.12, turret.maxCd - 0.25) ? 'attack' : 'idle',
      elapsedSeconds: turret ? turret.animTime : hq.animTime,
      heading: turret ? turret.heading : -Math.PI / 2,
      team: 'player',
      x: tpos.x,
      y: tpos.y,
      tileSize: ts,
    });
    // Ready / reload ring on manual-fire Weapon Pads
    if (def.manual && turret) {
      const r = Math.round(ts * 0.92);
      if (turret.attackCd <= 0) {
        pixelRing(ctx, tpos.x, tpos.y, r, '#ffd24d');
      } else {
        const frac = 1 - turret.attackCd / Math.max(0.05, turret.maxCd);
        pixelRing(ctx, tpos.x, tpos.y, r, '#ff9a3c', { sweep: frac });
      }
    }
  }

  // Inline General Pad deck bays across the mid-deck (synced with bottom bar)
  for (const bay of hq.deckBays) {
    const bpos = vp.worldToScreen(hq.x + bay.offsetX, drawY + bay.offsetY);
    const spriteId = deckBaySpriteId(bay.padId);
    const firing = bay.fireFlash > 0;
    const ab = arena.abilities.find((a) => a.slotIndex === bay.slotIndex);
    const armed = ui.armedSlot === bay.slotIndex;

    drawSprite(ctx, sprites, {
      id: spriteId,
      anim: firing ? 'fire' : 'idle',
      elapsedSeconds: firing ? 0.55 - bay.fireFlash : 0,
      team: bay.padId ? 'player' : 'neutral',
      x: bpos.x,
      y: bpos.y,
      tileSize: ts,
    });

    if (armed) {
      pixelRing(ctx, bpos.x, bpos.y, Math.round(ts * 0.85), '#66f0ff');
    }

    // Live charge pips right on the inline deck bay
    if (ab) {
      const pipY = Math.round(bpos.y + ts * 0.65);
      const startX = Math.round(bpos.x - (ab.maxCharges - 1) * 3);
      for (let c = 0; c < ab.maxCharges; c++) {
        ctx.fillStyle = c < ab.charges ? '#ffd24d' : '#1b2230';
        ctx.fillRect(startX + c * 6 - 1, pipY, 4, 3);
      }
    }
  }

  // Colossal HQ Walker hull HP bar across the prow
  const ratio = Math.max(0, hq.hp / Math.max(1, hq.maxHp));
  const color = ratio > 0.5 ? '#56ff9a' : ratio > 0.25 ? '#ffd24d' : '#ff5555';
  pixelBar(ctx, pos.x, pos.y - ts * 3.15, ts * 5.2, ratio, color);
}

function drawUnitEntity(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  sprites: SpriteBank,
  u: Unit,
): void {
  const pos = vp.worldToScreen(u.x, u.y);
  const ts = vp.tileSize * WORLD_SCALE.entity;
  const def = UNIT_DEFS[u.kind];

  // Psionic shield halo when active
  if (u.shield > 0) {
    const sr = Math.round(def.radius * vp.tileSize * 1.45);
    pixelRing(ctx, pos.x, pos.y, sr, '#66f0ff');
  }

  drawSprite(ctx, sprites, {
    id: def.spriteId,
    anim: u.anim,
    elapsedSeconds: u.animTime,
    heading: u.heading,
    team: u.side,
    x: pos.x,
    y: pos.y,
    tileSize: ts,
  });

  // HP bar (always for bosses & damaged units)
  if (u.isBoss || u.hp < u.maxHp || u.shield > 0) {
    const barW = u.isBoss ? ts * 2.2 : ts * 0.88;
    const barY = pos.y - ts * (u.isBoss ? 1.4 : 0.62);
    pixelBar(
      ctx,
      pos.x,
      barY,
      barW,
      u.hp / Math.max(1, u.maxHp),
      u.side === 'player' ? '#56ff9a' : '#ff5f57',
    );
    if (u.maxShield > 0 && u.shield > 0) {
      pixelBar(ctx, pos.x, barY - 3, barW, u.shield / u.maxShield, '#66f0ff');
    }
  }

  // Battlefield Promotion rank pips
  if (u.rank > 0) {
    ctx.fillStyle = '#ffd24d';
    for (let r = 0; r < u.rank; r++) {
      ctx.fillRect(Math.round(pos.x - u.rank * 2 + r * 4), Math.round(pos.y - ts * 0.78), 2, 2);
    }
  }
}

function drawEffects(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  sprites: SpriteBank,
  arena: ArenaState,
): void {
  const ts = vp.tileSize * WORLD_SCALE.entity;

  // Telegraphed enemy hazards (boss slam & acid zones)
  for (const h of arena.hazards) {
    const pos = vp.worldToScreen(h.x, h.y);
    const r = Math.round(h.radius * vp.tileSize);
    const t = Math.min(1, h.elapsed / Math.max(0.05, h.telegraphSec));
    if (!h.applied) {
      pixelRing(ctx, pos.x, pos.y, r, '#ff4d4d');
      pixelRing(ctx, pos.x, pos.y, Math.max(2, Math.round(r * t)), '#ffaa33');
    } else {
      pixelDisc(ctx, pos.x, pos.y, r, h.kind === 'acid' ? '#70ff4d' : '#ff5533');
    }
  }

  // Drop pods (with launch streak from the inline HQ Walker deck bay!)
  for (const pod of arena.dropPods) {
    const from = vp.worldToScreen(pod.fromX, pod.fromY);
    const pos = vp.worldToScreen(pod.x, pod.y);
    if (pod.elapsed < 0.22) {
      pixelLine(ctx, from.x, from.y, pos.x, pos.y, '#7be8ff');
    }
    drawSprite(ctx, sprites, {
      id: 'drop_pod',
      anim: 'impact',
      elapsedSeconds: pod.elapsed,
      team: 'player',
      x: pos.x,
      y: pos.y,
      tileSize: ts,
    });
  }

  // Death bursts
  for (const d of arena.deaths) {
    const pos = vp.worldToScreen(d.x, d.y);
    drawSprite(ctx, sprites, {
      id: d.spriteId,
      anim: 'death',
      elapsedSeconds: d.elapsed,
      team: d.side,
      x: pos.x,
      y: pos.y,
      tileSize: ts,
    });
  }

  // Tracers
  for (const t of arena.tracers) {
    const p1 = vp.worldToScreen(t.x1, t.y1);
    const p2 = vp.worldToScreen(t.x2, t.y2);
    pixelLine(ctx, p1.x, p1.y, p2.x, p2.y, t.color);
    if (t.splashRadius > 0) {
      pixelRing(ctx, p2.x, p2.y, Math.round(t.splashRadius * vp.tileSize * 0.7), t.color);
    }
  }

  // Strikes & Repair Pod bursts
  for (const s of arena.strikes) {
    const pos = vp.worldToScreen(s.x, s.y);
    const r = Math.round(s.radius * vp.tileSize);
    if (s.kind === 'repair_pod') {
      drawSprite(ctx, sprites, {
        id: 'repair_pod',
        anim: 'pulse',
        elapsedSeconds: s.elapsed,
        team: 'player',
        x: pos.x,
        y: pos.y,
        tileSize: ts,
      });
      pixelRing(ctx, pos.x, pos.y, r, '#56ff9a');
    } else {
      const spriteId = s.kind === 'barrage' ? 'barrage' : 'strike';
      drawSprite(ctx, sprites, {
        id: spriteId,
        anim: s.kind === 'barrage' ? 'blast' : 'strike',
        elapsedSeconds: s.elapsed,
        team: 'player',
        x: pos.x,
        y: pos.y,
        tileSize: ts * (s.kind === 'barrage' ? 1.25 : 1.0),
      });
      pixelRing(ctx, pos.x, pos.y, r, s.applied ? '#ffffff' : '#ffaa33');
    }
  }
}

function drawTargetingPreview(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  arena: ArenaState,
  run: RunState,
  ui: RenderUiState,
): void {
  if (ui.armedSlot === null || !ui.pointerWorld) return;
  const pad = run.generalPads[ui.armedSlot];
  if (!pad) return;
  const def = GENERAL_PAD_DEFS[pad.id];
  if (!def.targeted) return;

  const pos = vp.worldToScreen(ui.pointerWorld.x, ui.pointerWorld.y);
  const r = Math.round(def.effectRadius * vp.tileSize);
  const color = def.category === 'strike' ? '#ff9944' : '#66f0ff';
  pixelRing(ctx, pos.x, pos.y, r, color);
  pixelRing(ctx, pos.x, pos.y, Math.max(2, r - 2), '#ffffff', { dash: [3, 3] });

  // Highlight if hovering a derelict to show bind feedback
  if (def.category === 'unit') {
    for (const d of arena.derelicts) {
      if (d.state === 'emptied') continue;
      if (Math.hypot(d.x - ui.pointerWorld.x, d.y - ui.pointerWorld.y) <= 4.2) {
        const dp = vp.worldToScreen(d.x, d.y);
        pixelRing(ctx, dp.x, dp.y, Math.round(vp.tileSize * 1.4), '#56ff9a');
      }
    }
  }
}

export function renderArena(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  sprites: SpriteBank,
  arena: ArenaState,
  run: RunState,
  ui: RenderUiState,
): void {
  ctx.clearRect(0, 0, vp.screenWidth, vp.screenHeight);
  drawTerrainBase(ctx, vp, arena.map, arena.time, arena.scrollRow, arena.scrollTileAccum);
  drawMagmaBasin(ctx, vp, arena);
  drawDerelicts(ctx, vp, sprites, arena);

  // Y-sorted renderables: HQ Walker + all units
  const items: { y: number; draw: () => void }[] = [
    {
      y: arena.hq.y,
      draw: () => drawHqWalker(ctx, vp, sprites, arena, run, ui),
    },
  ];
  for (const u of arena.units) {
    items.push({
      y: u.y + (u.isAir ? 4 : 0),
      draw: () => drawUnitEntity(ctx, vp, sprites, u),
    });
  }
  items.sort((a, b) => a.y - b.y);
  for (const item of items) item.draw();

  drawEffects(ctx, vp, sprites, arena);
  drawTargetingPreview(ctx, vp, arena, run, ui);

  // Day/Night lighting tint
  if (arena.dayNight?.phase === 'night') {
    ctx.fillStyle = 'rgba(12, 22, 48, 0.32)';
    ctx.fillRect(
      vp.originX,
      vp.originY,
      arena.map.width * vp.tileSize,
      arena.map.height * vp.tileSize,
    );
  }
}

function drawBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  color: string,
  bg = 'rgba(14, 18, 26, 0.82)',
): void {
  ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  const tw = ctx.measureText(text).width;
  const padX = 5;
  const h = 16;
  ctx.fillStyle = bg;
  ctx.fillRect(Math.round(x - tw / 2 - padX), Math.round(y - h / 2), Math.round(tw + padX * 2), h);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, Math.round(x), Math.round(y));
}

export function renderArenaOverlay(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  arena: ArenaState,
): void {
  for (const d of arena.derelicts) {
    drawDerelictLabel(ctx, vp, d);
  }
  if (arena.bossProfile && arena.bossId !== null) {
    const boss = arena.units.find((u) => u.id === arena.bossId);
    if (boss) {
      const p = vp.worldToScreen(boss.x, boss.y - 2.3);
      drawBadge(ctx, p.x, p.y, `${arena.bossProfile.name.toUpperCase()}`, '#ff7675');
    }
  }
  if (arena.magma && arena.magma.phase !== 'calm') {
    const b = arena.magma.basin;
    const p = vp.worldToScreen((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
    const label =
      arena.magma.phase === 'warning'
        ? `MAGMA SURGE IN ${Math.ceil(arena.magma.phaseTimeLeft)}s`
        : 'MAGMA SURGING!';
    drawBadge(ctx, p.x, p.y, label, '#ffe066', 'rgba(140, 28, 12, 0.88)');
  }
}

function drawDerelictLabel(ctx: CanvasRenderingContext2D, vp: Viewport, d: Derelict): void {
  if (d.state === 'emptied') return;
  const p = vp.worldToScreen(d.x, d.y + 1.55);
  const ore = Math.ceil(d.oreRemaining);
  if (d.state === 'captured') {
    drawBadge(ctx, p.x, p.y, `TAP: BUILD RIG (${ore})`, '#0b1810', '#56ff9a');
    return;
  }
  if (d.state === 'building') {
    drawBadge(ctx, p.x, p.y, `BUILDING ${Math.round(d.buildProgress * 100)}%`, '#ffd24d');
    return;
  }
  if (d.state === 'collecting') {
    drawBadge(ctx, p.x, p.y, `MINING ${ore} ORE`, '#56ff9a');
    return;
  }
  if (d.state === 'capturing') {
    drawBadge(ctx, p.x, p.y, `CAPTURING ${Math.round(d.captureProgress * 100)}%`, '#66f0ff');
    return;
  }
  const color = d.nearHq ? '#ffd24d' : '#ffaa55';
  drawBadge(ctx, p.x, p.y, `CAPTURE · ${ore} ORE`, color);
}

/**
 * Render the physical Fork in the Road (`phase === 'fork'`) into the art buffer.
 */
export function renderFork(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  sprites: SpriteBank,
  forkMap: GameMap,
  nextNodes: readonly ActNode[],
  run: RunState,
  animTime: number,
): void {
  ctx.clearRect(0, 0, vp.screenWidth, vp.screenHeight);
  drawTerrainBase(ctx, vp, forkMap, animTime);

  const ts = vp.tileSize * WORLD_SCALE.entity;
  const hqPos = vp.worldToScreen(16, 36);
  const positions = forkSignpostPositions(nextNodes.length);

  // Dashed lane arrows from HQ Walker to each fork signpost
  for (const sp of positions) {
    const p = vp.worldToScreen(sp.x, sp.y);
    pixelLine(ctx, hqPos.x, hqPos.y - 16, p.x, p.y + 18, '#ffd24d');
    pixelRing(ctx, p.x, p.y, Math.round(ts * 1.15), '#ffd24d');
    pixelDisc(ctx, p.x, p.y, Math.round(ts * 0.95), '#1c2433');
  }

  // Animated walking HQ Walker approaching the fork
  drawSprite(ctx, sprites, {
    id: 'hq_walker',
    anim: 'walk',
    elapsedSeconds: animTime,
    team: 'player',
    x: hqPos.x,
    y: hqPos.y,
    tileSize: ts,
  });

  // Mounted Weapon Pad turrets & inline General Pad bays riding on the HQ Walker
  for (let i = 0; i < run.weaponPads.length; i++) {
    const pad = run.weaponPads[i];
    const off = HQ_WEAPON_OFFSETS[i % HQ_WEAPON_OFFSETS.length] ?? [0, -2.35];
    const tp = vp.worldToScreen(16 + off[0], 36 + off[1]);
    drawSprite(ctx, sprites, {
      id: pad ? WEAPON_PAD_DEFS[pad.id].spriteId : 'pad_empty',
      anim: 'idle',
      elapsedSeconds: animTime,
      heading: -Math.PI / 2,
      team: pad ? 'player' : 'neutral',
      x: tp.x,
      y: tp.y,
      tileSize: ts,
    });
  }
  for (let i = 0; i < run.generalPads.length; i++) {
    const pad = run.generalPads[i];
    const off = HQ_GENERAL_OFFSETS[i % HQ_GENERAL_OFFSETS.length] ?? [0, 0.35];
    const bp = vp.worldToScreen(16 + off[0], 36 + off[1]);
    drawSprite(ctx, sprites, {
      id: deckBaySpriteId(pad ? pad.id : null),
      anim: 'idle',
      elapsedSeconds: animTime,
      team: pad ? 'player' : 'neutral',
      x: bp.x,
      y: bp.y,
      tileSize: ts,
    });
  }
}

function nodeColor(kind: ActNode['kind']): string {
  switch (kind) {
    case 'boss':
      return '#ff5f57';
    case 'elite':
      return '#ff9f43';
    case 'shop':
      return '#54a0ff';
    case 'repair':
      return '#56ff9a';
    case 'event':
      return '#c56cf0';
    default:
      return '#ffd24d';
  }
}

export function renderForkOverlay(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  nextNodes: readonly ActNode[],
): void {
  const positions = forkSignpostPositions(nextNodes.length);
  const titlePos = vp.worldToScreen(16, 5.5);
  drawBadge(
    ctx,
    titlePos.x,
    titlePos.y,
    nextNodes.length > 1 ? 'FORK IN THE ROAD — TAP A LANE' : 'NEXT STOP — TAP TO ADVANCE',
    '#ffffff',
    'rgba(12, 16, 24, 0.9)',
  );

  for (let i = 0; i < nextNodes.length; i++) {
    const node = nextNodes[i];
    const sp = positions[i];
    if (!node || !sp) continue;
    const p = vp.worldToScreen(sp.x, sp.y);
    const color = nodeColor(node.kind);
    drawBadge(ctx, p.x, p.y - 10, node.kind.toUpperCase(), color, 'rgba(14, 18, 28, 0.92)');
    drawBadge(ctx, p.x, p.y + 10, node.label, '#f0f4f8', 'rgba(14, 18, 28, 0.92)');
  }
}
