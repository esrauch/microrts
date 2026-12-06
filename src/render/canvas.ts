/**
 * Retro pixel-art Canvas renderer. `renderGame` draws the world into the
 * low-resolution buffer, in art pixels (see `makePixelLayout`): terrain, build
 * pads, Y-sorted units/buildings/nodes/flags from the pre-baked spritesheets
 * (`src/render/sprites.ts`), HP bars, tracers and Orbital Strike VFX, all
 * hard-edged. `renderOverlay` draws the text labels at full screen resolution
 * on top, so they stay readable.
 */
import type { GameMap } from '../game/map';
import { ORBITAL_STRIKE, UNIT_DEFS } from '../game/defs';
import type { Building, CombatUnitKind, GameState, Pad, Unit, Vec2 } from '../game/types';
import { pixelBar, pixelDisc, pixelLine, pixelRing } from './pixel';
import { type SpriteBank, drawSprite } from './sprites';
import { drawWaterGlints, paintTerrain } from './terrain';
import type { Viewport } from './viewport';

export interface RenderUiState {
  readonly selectedPadId: number | null;
  readonly selectedHq: boolean;
  readonly draggingFlag: CombatUnitKind | null;
  readonly targetingStrike: boolean;
  readonly pointerWorld: Vec2 | null;
}

const PAD_COLORS: Record<Pad['owner'], string> = {
  player: '#4f8dff',
  enemy: '#e5594c',
  neutral: '#e2b14a',
};

const PAD_BADGE: Record<Pad['kind'], string> = {
  production: 'PROD',
  defense: 'DEF',
  resource: 'CORE',
  neutral: 'CLAIM',
};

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
  const ts = vp.tileSize;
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
  selectedHq: boolean,
): void {
  const pos = vp.worldToScreen(b.x, b.y);
  const ts = vp.tileSize;

  if (selectedHq && b.kind === 'hq' && b.side === 'player') {
    pixelRing(ctx, pos.x, pos.y, ts * 0.92, '#ffffff', { dash: [3, 2] });
  }

  if (b.progress < 1) {
    // Construction stage 0..2 mapped via elapsedSeconds at 1fps
    const stage = Math.min(2, Math.floor(b.progress * 3));
    drawSprite(ctx, sprites, {
      id: b.kind,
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

  const isActive = b.trainQueue.length > 0 || b.kind === 'extractor' || b.kind === 'hq';
  drawSprite(ctx, sprites, {
    id: b.kind,
    anim: isActive ? 'active' : 'idle',
    elapsedSeconds: b.animTime,
    team: b.side,
    x: pos.x,
    y: pos.y,
    tileSize: ts,
  });

  // Tower rotating 17-direction turret overlay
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

  if (b.hp < b.maxHp || b.kind === 'hq') {
    pixelBar(
      ctx,
      pos.x,
      pos.y - (b.kind === 'hq' ? ts * 0.95 : ts * 0.75),
      b.kind === 'hq' ? ts * 1.5 : ts * 1.05,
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
  const ts = vp.tileSize;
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

function drawFlags(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  sprites: SpriteBank,
  state: GameState,
  ui: RenderUiState,
): void {
  const ts = vp.tileSize;
  for (const flag of state.flags) {
    if (flag.side !== 'player') continue;
    const pos = vp.worldToScreen(flag.x, flag.y);
    const isDragging = ui.draggingFlag === flag.kind;
    pixelRing(
      ctx,
      pos.x,
      pos.y,
      ts * (isDragging ? 0.62 : 0.48),
      isDragging ? '#ffffff' : '#5fa0ff',
      {
        dash: [3, 2],
      },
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
    // Y-sorted render list (painter's order, matching StarCraft 1).
    type DrawItem = { y: number; draw: () => void };
    const items: DrawItem[] = [];

    for (const node of state.nodes) {
      // Hide Core vent sprite once an Extractor is placed on its pad.
      if (node.padId !== null) {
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
            tileSize: vp.tileSize,
          }),
      });
    }

    for (const b of state.buildings) {
      items.push({
        y: b.y,
        draw: () => drawBuildingEntity(ctx, vp, sprites, b, ui.selectedHq),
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
            tileSize: vp.tileSize,
          }),
      });
    }

    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.draw();

    drawFlags(ctx, vp, sprites, state, ui);

    // Orbital Strike bursts
    for (const st of state.strikes) {
      const pos = vp.worldToScreen(st.x, st.y);
      drawSprite(ctx, sprites, {
        id: 'strike',
        anim: 'burst',
        elapsedSeconds: st.elapsed,
        x: pos.x,
        y: pos.y,
        tileSize: vp.tileSize,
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

  // Orbital Strike aiming reticle: a dithered disc with a dashed rim.
  if (ui.targetingStrike) {
    const target = ui.pointerWorld ?? { x: state.map.width / 2, y: state.map.height / 2 };
    const pos = vp.worldToScreen(target.x, target.y);
    const r = ORBITAL_STRIKE.radius * vp.tileSize;
    pixelDisc(ctx, pos.x, pos.y, r, 'rgba(110, 224, 255, 0.35)', true);
    pixelRing(ctx, pos.x, pos.y, r, '#7be8ff', { dash: [4, 3] });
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
  const ts = vp.tileSize;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Pad role labels when unoccupied
  ctx.font = `700 ${Math.max(8, Math.round(ts * 0.24))}px system-ui, sans-serif`;
  for (const pad of state.pads) {
    if (pad.buildingId !== null) continue;
    const pos = vp.worldToScreen(pad.x, pad.y);
    ctx.fillStyle = 'rgba(235, 242, 250, 0.85)';
    ctx.fillText(PAD_BADGE[pad.kind], pos.x, pos.y + 0.5);
  }

  // Unit-type badge under each rally flag
  ctx.font = `800 ${Math.max(8, Math.round(ts * 0.25))}px system-ui, sans-serif`;
  for (const flag of state.flags) {
    if (flag.side !== 'player') continue;
    const pos = vp.worldToScreen(flag.x, flag.y);
    const label = UNIT_DEFS[flag.kind].name.toUpperCase();
    const tw = ctx.measureText(label).width + 8;
    const bh = Math.max(12, Math.round(ts * 0.34));
    ctx.fillStyle = '#141820';
    ctx.fillRect(Math.round(pos.x - tw / 2), Math.round(pos.y + ts * 0.16), Math.round(tw), bh);
    ctx.fillStyle = ui.draggingFlag === flag.kind ? '#ffe066' : '#dbeeff';
    ctx.fillText(label, pos.x, pos.y + ts * 0.16 + bh / 2 + 0.5);
  }
  ctx.restore();
}
