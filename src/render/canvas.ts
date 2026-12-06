/**
 * Retro pixel-art Canvas renderer. `renderGame` draws the world into the
 * low-resolution buffer, in art pixels (see `makePixelLayout`): terrain, build
 * pads, Y-sorted units/buildings/nodes/flags from the pre-baked spritesheets
 * (`src/render/sprites.ts`), HP bars, tracers and Orbital Strike VFX, all
 * hard-edged. `renderOverlay` draws the text labels at full screen resolution
 * on top, so they stay readable.
 */
import type { GameMap } from '../game/map';
import { BUILDING_DEFS, UNIT_DEFS, WORLD_SCALE } from '../game/defs';
import type { Building, GameState, Pad, Unit, Vec2 } from '../game/types';
import { pixelBar, pixelDisc, pixelLine, pixelRing } from './pixel';
import { type SpriteBank, drawSprite } from './sprites';
import { drawWaterGlints, paintTerrain } from './terrain';
import type { Viewport } from './viewport';

export interface RenderUiState {
  readonly selectedPadId: number | null;
  readonly draggingBanner: boolean;
  readonly pointerWorld: Vec2 | null;
}

const PAD_COLORS: Record<Pad['owner'], string> = {
  player: '#4f8dff',
  enemy: '#e5594c',
  neutral: '#e2b14a',
};

function padBadge(pad: Pad): string {
  switch (pad.kind) {
    case 'production':
      return 'PROD';
    case 'defense':
      return 'DEF';
    case 'resource':
      return pad.resourceKind === 'ore' ? 'ORE' : 'CORE';
    case 'neutral':
      return pad.owner === 'neutral' ? 'CLAIM' : pad.resourceKind === 'ore' ? 'ORE/D' : 'CORE/D';
  }
}

/** The still terrain for each map, painted once. */
const terrainCache = new WeakMap<GameMap, HTMLCanvasElement>();

function terrainLayer(map: GameMap, tilePx: number): HTMLCanvasElement {
  const cached = terrainCache.get(map);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = map.width * tilePx;
  canvas.height = map.height * tilePx;
  const tctx = canvas.getContext('2d');
  if (tctx) {
    tctx.putImageData(new ImageData(paintTerrain(map, tilePx), canvas.width, canvas.height), 0, 0);
  }
  terrainCache.set(map, canvas);
  return canvas;
}

function drawTerrain(ctx: CanvasRenderingContext2D, vp: Viewport, state: GameState): void {
  const { map } = state;
  const ts = vp.tileSize;
  // A 2px dark frame around the battlefield.
  ctx.fillStyle = '#141820';
  ctx.fillRect(vp.originX - 2, vp.originY - 2, map.width * ts + 4, map.height * ts + 4);
  ctx.drawImage(terrainLayer(map, ts), vp.originX, vp.originY);
  drawWaterGlints(ctx, vp, map, state.time);
}

function drawPads(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  state: GameState,
  ui: RenderUiState,
): void {
  const ts = vp.tileSize * WORLD_SCALE.entity;
  for (const pad of state.pads) {
    const pos = vp.worldToScreen(pad.x, pad.y);
    const r = Math.round(ts * 0.56);
    const isSelected = ui.selectedPadId === pad.id;

    // Base plate with a dark rim (white when selected) and the owner's ring.
    pixelDisc(ctx, pos.x, pos.y, r, '#252b34');
    pixelRing(ctx, pos.x, pos.y, r, isSelected ? '#ffffff' : '#141820');
    pixelRing(ctx, pos.x, pos.y, r - 2, PAD_COLORS[pad.owner]);
    pixelRing(ctx, pos.x, pos.y, r - 3, PAD_COLORS[pad.owner], { dash: [2, 2] });

    // Claim progress arc for neutral pads
    if (pad.kind === 'neutral' && pad.buildingId === null && Math.abs(pad.claimProgress) > 0.02) {
      const color = pad.claimProgress > 0 ? '#5fa0ff' : '#ff6b5e';
      const sweep = Math.abs(pad.claimProgress);
      pixelRing(ctx, pos.x, pos.y, r + 2, color, { sweep });
      pixelRing(ctx, pos.x, pos.y, r + 3, color, { sweep });
    }
  }
}

function drawBuildingEntity(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  sprites: SpriteBank,
  b: Building,
): void {
  const pos = vp.worldToScreen(b.x, b.y);
  const ts = vp.tileSize * WORLD_SCALE.entity;
  const spriteId = BUILDING_DEFS[b.kind].spriteId;

  if (b.progress < 1) {
    const stage = Math.min(2, Math.floor(b.progress * 3));
    drawSprite(ctx, sprites, {
      id: spriteId,
      anim: 'build',
      elapsedSeconds: stage,
      team: b.side,
      x: pos.x,
      y: pos.y,
      tileSize: ts,
    });
    pixelBar(ctx, pos.x, pos.y - ts * 0.72, ts * 1.1, b.progress, '#ffd24d');
    return;
  }

  const isActive = b.producing !== null || b.kind === 'extractor' || b.kind === 'refinery';
  drawSprite(ctx, sprites, {
    id: spriteId,
    anim: isActive ? 'active' : 'idle',
    elapsedSeconds: b.animTime,
    team: b.side,
    x: pos.x,
    y: pos.y,
    tileSize: ts,
  });

  if (b.producing !== null) {
    const trainFrac = b.trainTimer / Math.max(0.1, UNIT_DEFS[b.producing].trainTime);
    pixelBar(ctx, pos.x, pos.y + ts * 0.52, ts * 0.9, trainFrac, '#ffd24d');
  }

  if (b.kind === 'tower') {
    const firing = b.attackCd > 0.45;
    drawSprite(ctx, sprites, {
      id: 'tower_turret',
      anim: firing ? 'attack' : 'idle',
      elapsedSeconds: b.animTime,
      heading: b.turretHeading,
      team: b.side,
      x: pos.x,
      y: pos.y - ts * 0.16,
      tileSize: ts,
    });
  }

  if (b.hp < b.maxHp) {
    pixelBar(
      ctx,
      pos.x,
      pos.y - ts * 0.78,
      ts * 1.1,
      b.hp / b.maxHp,
      b.side === 'player' ? '#5fa0ff' : '#ff6659',
    );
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
  drawSprite(ctx, sprites, {
    id: u.kind,
    anim: u.anim,
    elapsedSeconds: u.animTime,
    heading: u.heading,
    team: u.side,
    x: pos.x,
    y: pos.y,
    tileSize: ts,
  });

  if (u.hp < u.maxHp) {
    pixelBar(
      ctx,
      pos.x,
      pos.y - ts * (u.kind === 'walker' ? 0.68 : 0.52),
      ts * (u.kind === 'walker' ? 0.9 : 0.65),
      u.hp / u.maxHp,
      u.side === 'player' ? '#63e685' : '#ff6659',
    );
  }
}

function drawBanner(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  sprites: SpriteBank,
  state: GameState,
  ui: RenderUiState,
): void {
  const ts = vp.tileSize * WORLD_SCALE.entity;

  // Brief expanding rally ping rings (Tooth and Tail style, no permanent planted flags)
  for (const ping of state.pings) {
    const pp = vp.worldToScreen(ping.x, ping.y);
    const frac = 1 - Math.max(0, ping.ttl / ping.maxTtl);
    pixelRing(ctx, pp.x, pp.y, ts * (0.45 + frac * 0.95), ping.color);
  }

  // Single commander Banner cursor
  const banner = state.sides.player.banner;
  const pos = vp.worldToScreen(banner.x, banner.y);
  pixelRing(
    ctx,
    pos.x,
    pos.y,
    ts * (ui.draggingBanner ? 0.68 : 0.54),
    ui.draggingBanner ? '#ffffff' : '#ffe066',
    { dash: [3, 2] },
  );
  drawSprite(ctx, sprites, {
    id: 'flag',
    anim: 'idle',
    elapsedSeconds: state.time,
    team: 'player',
    x: pos.x,
    y: pos.y,
    tileSize: ts,
  });
}

export function renderGame(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  sprites: SpriteBank | null,
  state: GameState,
  ui: RenderUiState,
): void {
  ctx.clearRect(0, 0, vp.screenWidth, vp.screenHeight);
  ctx.fillStyle = '#141a14';
  ctx.fillRect(0, 0, vp.screenWidth, vp.screenHeight);

  drawTerrain(ctx, vp, state);
  drawPads(ctx, vp, state, ui);

  if (sprites) {
    const entityTs = vp.tileSize * WORLD_SCALE.entity;
    // Y-sorted render list (painter's order, matching StarCraft 1).
    type DrawItem = { y: number; draw: () => void };
    const items: DrawItem[] = [];

    for (const node of state.nodes) {
      // Hide Core vent sprite once an Extractor is placed on its pad (Ore crystals stay beside Ore Depot).
      if (node.kind === 'core' && node.padId !== null) {
        const pad = state.pads.find((p) => p.id === node.padId);
        if (pad && pad.buildingId !== null) continue;
      }
      const pos = vp.worldToScreen(node.x, node.y);
      items.push({
        y: node.y - 0.1,
        draw: () =>
          drawSprite(ctx, sprites, {
            id: node.kind,
            anim: 'idle',
            elapsedSeconds: state.time,
            x: pos.x,
            y: pos.y,
            tileSize: entityTs,
          }),
      });
    }

    for (const b of state.buildings) {
      items.push({
        y: b.y,
        draw: () => drawBuildingEntity(ctx, vp, sprites, b),
      });
    }

    for (const u of state.units) {
      items.push({
        y: u.y,
        draw: () => drawUnitEntity(ctx, vp, sprites, u),
      });
    }

    for (const d of state.deaths) {
      const pos = vp.worldToScreen(d.x, d.y);
      items.push({
        y: d.y + 0.05,
        draw: () =>
          drawSprite(ctx, sprites, {
            id: d.spriteId,
            anim: 'death',
            elapsedSeconds: d.elapsed,
            team: d.side,
            x: pos.x,
            y: pos.y,
            tileSize: entityTs,
          }),
      });
    }

    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.draw();

    drawBanner(ctx, vp, sprites, state, ui);

    // Orbital Strike bursts
    for (const st of state.strikes) {
      const pos = vp.worldToScreen(st.x, st.y);
      drawSprite(ctx, sprites, {
        id: 'strike',
        anim: 'burst',
        elapsedSeconds: st.elapsed,
        x: pos.x,
        y: pos.y,
        tileSize: entityTs,
      });
    }
  }

  // Weapon tracers & splash rings
  for (const tr of state.tracers) {
    const a = vp.worldToScreen(tr.x1, tr.y1);
    const b = vp.worldToScreen(tr.x2, tr.y2);
    const life = Math.max(0, tr.ttl / tr.maxTtl);
    // Fading out a hard pixel line means dropping it, so it flickers off in its last moments.
    if (life < 0.25 && Math.floor(state.time * 20) % 2 === 0) continue;
    pixelLine(ctx, a.x, a.y + 1, b.x, b.y + 1, '#141820');
    pixelLine(ctx, a.x, a.y, b.x, b.y, tr.color);
    if (tr.splashRadius > 0) {
      pixelRing(ctx, b.x, b.y, tr.splashRadius * vp.tileSize * (1 - life * 0.4), tr.color);
    }
  }

  // Day/Night Siege atmospheric tint + warm outpost light pools during dusk/night.
  const dn = state.dayNight;
  if (dn) {
    const darkness =
      dn.phase === 'night'
        ? dn.phaseTimeLeft < 2
          ? (dn.phaseTimeLeft / 2) * 0.42
          : 0.42
        : dn.phaseTimeLeft < 3
          ? (1 - dn.phaseTimeLeft / 3) * 0.24
          : 0;
    if (darkness > 0.01) {
      ctx.fillStyle = `rgba(10, 18, 46, ${darkness.toFixed(3)})`;
      ctx.fillRect(
        vp.originX,
        vp.originY,
        state.map.width * vp.tileSize,
        state.map.height * vp.tileSize,
      );
      for (const b of state.buildings) {
        if (b.side !== 'player') continue;
        const bp = vp.worldToScreen(b.x, b.y);
        pixelDisc(ctx, bp.x, bp.y, vp.tileSize * 1.45, 'rgba(255, 224, 130, 0.14)', true);
      }
      const ban = vp.worldToScreen(state.sides.player.banner.x, state.sides.player.banner.y);
      pixelDisc(ctx, ban.x, ban.y, vp.tileSize * 1.15, 'rgba(140, 220, 255, 0.14)', true);
    }
  }

  // Last Stand: pulsing crimson warning bar on the incoming wave edge(s).
  if (state.wave?.warning && Math.floor(state.time * 6) % 2 === 0) {
    const mapW = state.map.width * vp.tileSize;
    const mapH = state.map.height * vp.tileSize;
    const f = state.wave.nextFront;
    ctx.fillStyle = '#ff4d4d';
    if (f === 'north' || f === 'both') {
      ctx.fillRect(vp.originX + vp.tileSize * 2, vp.originY, mapW - vp.tileSize * 4, 4);
    }
    if (f === 'south' || f === 'both') {
      ctx.fillRect(vp.originX + vp.tileSize * 2, vp.originY + mapH - 4, mapW - vp.tileSize * 4, 4);
    }
  }

  // Tactical pause: a yellow frame around the battlefield.
  if (state.paused && state.outcome === 'playing') {
    const w = state.map.width * vp.tileSize;
    const h = state.map.height * vp.tileSize;
    ctx.fillStyle = '#ffd24d';
    ctx.fillRect(vp.originX - 2, vp.originY - 2, w + 4, 2);
    ctx.fillRect(vp.originX - 2, vp.originY + h, w + 4, 2);
    ctx.fillRect(vp.originX - 2, vp.originY, 2, h);
    ctx.fillRect(vp.originX + w, vp.originY, 2, h);
  }
}

/** Text labels, drawn at full screen resolution over the scaled-up world (`vp` in screen pixels). */
export function renderOverlay(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  state: GameState,
  ui: RenderUiState,
): void {
  const ts = vp.tileSize * WORLD_SCALE.entity;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Pad role labels when unoccupied
  ctx.font = `700 ${Math.max(8, Math.round(ts * 0.24))}px system-ui, sans-serif`;
  for (const pad of state.pads) {
    if (pad.buildingId !== null) continue;
    const pos = vp.worldToScreen(pad.x, pad.y);
    ctx.fillStyle = 'rgba(235, 242, 250, 0.85)';
    ctx.fillText(padBadge(pad), pos.x, pos.y + 0.5);
  }

  // Single Banner badge
  const banner = state.sides.player.banner;
  const bPos = vp.worldToScreen(banner.x, banner.y);
  ctx.font = `800 ${Math.max(8, Math.round(ts * 0.24))}px system-ui, sans-serif`;
  const label = 'BANNER';
  const tw = ctx.measureText(label).width + 8;
  const bh = Math.max(12, Math.round(ts * 0.34));
  ctx.fillStyle = '#141820';
  ctx.fillRect(Math.round(bPos.x - tw / 2), Math.round(bPos.y + ts * 0.16), Math.round(tw), bh);
  ctx.fillStyle = ui.draggingBanner ? '#ffffff' : '#ffe066';
  ctx.fillText(label, bPos.x, bPos.y + ts * 0.16 + bh / 2 + 0.5);
  ctx.restore();
}
