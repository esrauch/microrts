/**
 * Retro pixel-art Canvas renderer for the HQ Walker's endless climb.
 * - `renderArena` draws the world into the low-resolution art buffer.
 * - `renderArenaOverlay` draws crisp screen-space text labels on top.
 */
import { UNIT_DEFS, WORLD_SCALE } from '../game/defs';
import type { GameMap } from '../game/map';
import {
  GENERAL_PAD_DEFS,
  WEAPON_PAD_DEFS,
  computeWeaponStats,
  type GeneralPadId,
} from '../game/modules';
import { getModContext, type RunState } from '../game/run';
import { HQ_WEAPON_OFFSETS, getArtilleryTarget, squadMembers } from '../game/sim';
import type { ArenaState, Derelict, Unit, Vec2 } from '../game/types';
import { pixelBar, pixelLine, pixelRing } from './pixel';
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
  /** Squad (unit pad slot) whose portrait was tapped: the next battlefield tap commands it. */
  readonly selectedSquad: number | null;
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
    // Repaint `delta + 2` rows at the top so 2-tile cliff faces & shore edges blend seamlessly.
    const paintRows = Math.min(map.height, delta + 2);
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

function drawDerelicts(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  sprites: SpriteBank,
  arena: ArenaState,
): void {
  const ts = vp.tileSize * WORLD_SCALE.entity;

  for (const d of arena.derelicts) {
    const pos = vp.worldToScreen(d.x, d.y);
    const r = Math.round(ts * 0.96);

    if (d.state === 'neutral' || d.state === 'capturing') {
      const ringColor = d.state === 'capturing' ? '#66f0ff' : '#ffd24d';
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
  const walking = !arena.blocked || hq.walkInProgress < 1;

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
    // Artillery: a solid ring while a shot is stored, and the reload sweep for the next one
    if (def.manual && turret) {
      const r = Math.round(ts * 0.92);
      if (turret.charges >= 1) pixelRing(ctx, tpos.x, tpos.y, r, '#ffd24d');
      if (turret.charges < turret.maxCharges) {
        const frac = 1 - turret.attackCd / Math.max(0.05, turret.maxCd);
        pixelRing(ctx, tpos.x, tpos.y, r + 2, '#ff9a3c', { sweep: frac });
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
  pixelBar(ctx, pos.x, pos.y - ts * 5.0, ts * 9.5, ratio, color);
}

/**
 * Draw visible auto-aim targeting reticles and blast rings for every mounted
 * manual Artillery turret that currently has a locked target in arc.
 */
function drawArtilleryReticles(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  arena: ArenaState,
  run: RunState,
): void {
  const ctxMod = getModContext(run);
  const walkOffsetY = (1 - arena.hq.walkInProgress) * 6.5;
  const drawY = arena.hq.y + walkOffsetY;
  const pulse = Math.sin(arena.time * 8) > 0;

  for (const turret of arena.hq.turrets) {
    const pad = run.weaponPads[turret.slotIndex];
    if (!pad) continue;
    const def = WEAPON_PAD_DEFS[pad.id];
    if (!def.manual) continue;
    const target = getArtilleryTarget(arena, turret, run);
    if (!target) continue;

    const stats = computeWeaponStats(pad, ctxMod);
    const from = vp.worldToScreen(arena.hq.x + turret.offsetX, drawY + turret.offsetY);
    const to = vp.worldToScreen(target.x, target.y);
    const ready = turret.charges >= 1;
    const color =
      def.splashRadius >= 2
        ? ready
          ? pulse
            ? '#ffaa33'
            : '#ffd24d'
          : '#a86b32'
        : ready
          ? pulse
            ? '#66f0ff'
            : '#ffffff'
          : '#3e7c8a';

    // Thin laser sightline from shoulder cannon to locked target
    pixelLine(ctx, from.x, from.y, to.x, to.y, color);

    // Blast-radius ring (splash artillery) or tight lock-on ring (Rail Lance)
    const r = Math.max(10, Math.round(Math.max(1.2, stats.splashRadius) * vp.tileSize));
    pixelRing(ctx, to.x, to.y, r, color, { dash: [4, 3] });
    pixelRing(ctx, to.x, to.y, 5, color);
    // Crisp crosshair ticks
    pixelLine(ctx, to.x - 8, to.y, to.x - 3, to.y, color);
    pixelLine(ctx, to.x + 3, to.y, to.x + 8, to.y, color);
    pixelLine(ctx, to.x, to.y - 8, to.x, to.y - 3, color);
    pixelLine(ctx, to.x, to.y + 3, to.x, to.y + 8, color);
  }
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

  // HP bar (always for walls & buildings, otherwise once damaged)
  const blocker = u.isStatic && u.side === 'enemy';
  if (blocker || u.hp < u.maxHp || u.shield > 0) {
    const barW = blocker ? ts * 1.5 : ts * 0.88;
    const barY = pos.y - ts * (blocker ? 0.95 : 0.62);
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
}

/** Screen y of the next checkpoint line (it scrolls down toward the hull as you climb). */
function checkpointLineY(arena: ArenaState): number {
  return arena.hq.y - (arena.nextCheckpointAt - arena.scrollY);
}

/**
 * Command and status markers: the next checkpoint line, red chevrons ahead
 * of the hull while blocked, and the selected squad with its current orders.
 */
function drawMarkers(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  arena: ArenaState,
  ui: RenderUiState,
): void {
  const mapW = arena.map.width * vp.tileSize;

  const cpY = checkpointLineY(arena);
  if (cpY > 0 && cpY < arena.map.height) {
    const p = vp.worldToScreen(0, cpY);
    for (let x = 0; x < mapW; x += 8) {
      ctx.fillStyle = '#56ff9a';
      ctx.fillRect(Math.round(vp.originX + x), Math.round(p.y), 5, 2);
    }
  }

  if (arena.blocked) {
    const front = vp.worldToScreen(arena.hq.x, arena.hq.y - arena.hq.halfH - 0.6);
    const flash = Math.floor(arena.time * 4) % 2 === 0 ? '#ff5f57' : '#ffd24d';
    for (const dx of [-24, 0, 24]) {
      pixelLine(ctx, front.x + dx - 5, front.y + 3, front.x + dx, front.y - 2, flash);
      pixelLine(ctx, front.x + dx, front.y - 2, front.x + dx + 5, front.y + 3, flash);
    }
  }

  if (ui.selectedSquad !== null) {
    for (const u of squadMembers(arena, ui.selectedSquad)) {
      const p = vp.worldToScreen(u.x, u.y);
      pixelRing(ctx, p.x, p.y, Math.round(UNIT_DEFS[u.kind].radius * vp.tileSize * 1.6), '#66f0ff');
    }
  }

  // Squads carrying out a command: a line to where they're headed.
  for (const u of arena.units) {
    if (u.side !== 'player' || !u.order) continue;
    const from = vp.worldToScreen(u.x, u.y);
    const to = vp.worldToScreen(u.order.x, u.order.y);
    pixelLine(ctx, from.x, from.y, to.x, to.y, '#66f0ff');
    pixelRing(ctx, to.x, to.y, 4, '#66f0ff', { dash: [2, 2] });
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
  drawArtilleryReticles(ctx, vp, arena, run);
  drawMarkers(ctx, vp, arena, ui);
  drawTargetingPreview(ctx, vp, arena, run, ui);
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
  ui: RenderUiState,
): void {
  for (const d of arena.derelicts) {
    drawDerelictLabel(ctx, vp, d);
  }
  const cpY = checkpointLineY(arena);
  if (cpY > 0 && cpY < arena.map.height) {
    const p = vp.worldToScreen(arena.map.width / 2, cpY);
    drawBadge(ctx, p.x, p.y - 10, 'CHECKPOINT', '#0b1810', '#56ff9a');
  }
  if (arena.blocked) {
    const p = vp.worldToScreen(arena.hq.x, arena.hq.y - arena.hq.halfH - 2.2);
    drawBadge(ctx, p.x, p.y, 'BLOCKED — CLEAR THE ROAD', '#ffffff', 'rgba(150, 30, 24, 0.9)');
  }
  if (ui.selectedSquad !== null) {
    const p = vp.worldToScreen(arena.map.width / 2, 4);
    drawBadge(ctx, p.x, p.y, 'TAP WHERE THE SQUAD SHOULD GO', '#66f0ff');
  }
}

function drawDerelictLabel(ctx: CanvasRenderingContext2D, vp: Viewport, d: Derelict): void {
  if (d.state === 'emptied') return;
  const p = vp.worldToScreen(d.x, d.y + 1.55);
  const ore = Math.ceil(d.oreRemaining);
  if (d.state === 'collecting') {
    drawBadge(ctx, p.x, p.y, `MINING ${ore} ORE`, '#56ff9a');
    return;
  }
  if (d.state === 'capturing') {
    drawBadge(ctx, p.x, p.y, `CAPTURING ${Math.round(d.captureProgress * 100)}%`, '#66f0ff');
    return;
  }
  drawBadge(ctx, p.x, p.y, `CAPTURE · ${ore} ORE`, '#ffd24d');
}
