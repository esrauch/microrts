/**
 * Top-down 2D pixel-art renderer for the sneaky-hero RTS campaign.
 * Caches the full handcrafted terrain map once, blits the hero-following
 * camera window at 60 fps, and draws detector radii, laser gates, outposts,
 * prison cells, Armory Boxes, stealth hero shimmer, hacked units, and strikes.
 */
import { WORLD_SCALE } from '../game/defs';
import { MISSION_UNIT_DEFS, getAbilitySpec } from '../game/loadout';
import { findNearestEnemy, getHackedUnit, getHero } from '../game/mission_sim';
import type { AbilitySlot, MissionState, MissionUnit, Vec2 } from '../game/mission_types';
import { pixelBar, pixelLine, pixelRing } from './pixel';
import { drawSprite, type SpriteBank } from './sprites';
import { paintTerrain } from './terrain';
import type { Viewport } from './viewport';

export interface MissionUiState {
  /** Armed ability slot (`0..3`), `'calldown'`, `'orderHacked'`, or `null`. */
  readonly armed: AbilitySlot | 'calldown' | 'orderHacked' | null;
  readonly pointerWorld: Vec2 | null;
  readonly armoryOpen: boolean;
  /** True when player manually dragged camera away from hero. */
  readonly cameraFree: boolean;
}

export interface MinimapRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

interface TerrainCache {
  readonly key: string;
  readonly canvas: HTMLCanvasElement;
}

let terrainCache: TerrainCache | null = null;
let detectorMask: HTMLCanvasElement | null = null;

function getDetectorMask(w: number, h: number): HTMLCanvasElement {
  if (!detectorMask) detectorMask = document.createElement('canvas');
  if (detectorMask.width !== w || detectorMask.height !== h) {
    detectorMask.width = w;
    detectorMask.height = h;
  }
  return detectorMask;
}

function ensureTerrainCanvas(mission: MissionState, tilePx: number): HTMLCanvasElement {
  const key = `${mission.id}:${mission.map.width}x${mission.map.height}:${tilePx}`;
  if (terrainCache?.key === key) return terrainCache.canvas;

  const w = mission.map.width * tilePx;
  const h = mission.map.height * tilePx;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const tctx = canvas.getContext('2d');
  if (tctx) {
    const rgba = paintTerrain(mission.map, tilePx, 0);
    tctx.putImageData(new ImageData(rgba, w, h), 0, 0);
  }
  terrainCache = { key, canvas };
  return canvas;
}

function drawGroundOverlays(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  sprites: SpriteBank,
  mission: MissionState,
): void {
  const ts = vp.tileSize * WORLD_SCALE.entity;

  // Faint Allied lane waypoints leading north
  ctx.strokeStyle = 'rgba(110, 180, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  for (let i = 0; i < mission.laneWaypoints.length; i++) {
    const wp = mission.laneWaypoints[i];
    if (!wp) continue;
    const p = vp.worldToScreen(wp.x, wp.y);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Outpost capture rings & flags
  for (const op of mission.outposts) {
    const p = vp.worldToScreen(op.x, op.y);
    const r = Math.round(op.radius * vp.tileSize * 0.62);
    pixelRing(
      ctx,
      p.x,
      p.y,
      r,
      op.captured ? '#56c2ff' : '#ff6b57',
      op.captured ? {} : { dash: [4, 4] },
    );
    drawSprite(ctx, sprites, {
      id: 'flag',
      anim: 'wave',
      elapsedSeconds: mission.time,
      team: op.captured ? 'player' : 'enemy',
      x: p.x,
      y: p.y - 4,
      tileSize: ts * 0.9,
    });
  }

  // Prison Cells (side objectives)
  for (const cell of mission.cells) {
    const p = vp.worldToScreen(cell.x, cell.y);
    const r = Math.round(2.4 * vp.tileSize);
    pixelRing(
      ctx,
      p.x,
      p.y,
      r,
      cell.freed ? '#56ff9a' : '#ffd24d',
      cell.freed ? {} : { dash: [3, 3] },
    );
  }

  // Mid-mission Field Armory Boxes
  for (const box of mission.armoryBoxes) {
    const p = vp.worldToScreen(box.x, box.y);
    const pulse = Math.sin(mission.time * 4) > 0;
    pixelRing(
      ctx,
      p.x,
      p.y,
      Math.round(box.radius * vp.tileSize * 0.6),
      pulse ? '#66f5ff' : '#ffd24d',
      {
        dash: [3, 3],
      },
    );
    drawSprite(ctx, sprites, {
      id: 'derelict',
      anim: 'intact',
      elapsedSeconds: mission.time,
      team: 'player',
      x: p.x,
      y: p.y,
      tileSize: ts * 0.9,
    });
  }

  // Medkit & Energy supply crates
  for (const crate of mission.pickups) {
    if (crate.collected) continue;
    const p = vp.worldToScreen(crate.x, crate.y);
    const color = crate.kind === 'medkit' ? '#56ff9a' : '#66f0ff';
    ctx.fillStyle = '#151b24';
    ctx.fillRect(Math.round(p.x - 5), Math.round(p.y - 5), 10, 10);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(p.x - 5) + 0.5, Math.round(p.y - 5) + 0.5, 9, 9);
    ctx.fillStyle = color;
    if (crate.kind === 'medkit') {
      ctx.fillRect(Math.round(p.x - 1), Math.round(p.y - 3), 2, 6);
      ctx.fillRect(Math.round(p.x - 3), Math.round(p.y - 1), 6, 2);
    } else {
      ctx.fillRect(Math.round(p.x - 2), Math.round(p.y - 2), 4, 4);
    }
  }

  // Laser Tripwire Gates
  for (const g of mission.laserGates) {
    const p1 = vp.worldToScreen(g.x1, g.y1);
    const p2 = vp.worldToScreen(g.x2, g.y2);
    const active = g.disabledTimer <= 0;
    if (active) {
      ctx.strokeStyle = 'rgba(255, 50, 50, 0.38)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      pixelLine(ctx, p1.x, p1.y, p2.x, p2.y, '#ff3b3b');
    } else {
      ctx.strokeStyle = '#66f0ff';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Gate emitters
    for (const ep of [p1, p2]) {
      ctx.fillStyle = active ? '#ff5555' : '#66f0ff';
      ctx.fillRect(Math.round(ep.x - 3), Math.round(ep.y - 3), 6, 6);
    }
  }

  // Detector Radii (Sensor Towers & Patrolling Recon Drones):
  // Single non-stacking faint union wash + crisp perimeter edges + live radar sweep arm
  // so overlapping detectors never turn outposts into a muddy red wash.
  const activeDetectors: { x: number; y: number; r: number; phase: number }[] = [];
  for (const u of mission.units) {
    if (u.side !== 'enemy' || u.hp <= 0 || u.detectRadius <= 0) continue;
    const p = vp.worldToScreen(u.x, u.y);
    const r = Math.round(u.detectRadius * vp.tileSize);
    if (u.empTimer > 0) {
      pixelRing(ctx, p.x, p.y, r, '#5ce8ff', { dash: [2, 5] });
    } else {
      activeDetectors.push({ x: p.x, y: p.y, r, phase: mission.time * 1.4 + u.id * 1.1 });
    }
  }

  if (activeDetectors.length > 0) {
    const mask = getDetectorMask(vp.screenWidth, vp.screenHeight);
    const mctx = mask.getContext('2d');
    if (mctx) {
      mctx.clearRect(0, 0, mask.width, mask.height);
      mctx.fillStyle = '#ff463c';
      for (const d of activeDetectors) {
        mctx.beginPath();
        mctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        mctx.fill();
      }
      const prevA = ctx.globalAlpha;
      ctx.globalAlpha = 0.065;
      ctx.drawImage(mask, 0, 0);
      ctx.globalAlpha = prevA;
    }
    for (const d of activeDetectors) {
      pixelRing(ctx, d.x, d.y, d.r, '#ff645a', { dash: [4, 4] });
      // Subtle rotating radar sweep line so active detectors read as live scanners
      const sx = d.x + Math.cos(d.phase) * d.r;
      const sy = d.y + Math.sin(d.phase) * d.r;
      ctx.strokeStyle = 'rgba(255, 110, 96, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(sx, sy);
      ctx.stroke();
    }
  }
}

function drawUnit(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  sprites: SpriteBank,
  mission: MissionState,
  u: MissionUnit,
): void {
  const def = MISSION_UNIT_DEFS[u.kind];
  const p = vp.worldToScreen(u.x, u.y);
  const ts = vp.tileSize * WORLD_SCALE.entity;

  // Hero: unmistakable bold ground marker, rotating reticle ticks & cloak shimmer
  if (u.isHero) {
    const r = Math.round(def.radius * vp.tileSize * 1.9);
    const detected = mission.hero.detected;
    const ringColor = detected ? '#ff4444' : '#52ffff';

    // Glowing under-disc so hero pops out of dense blue allied waves instantly
    ctx.fillStyle = detected ? 'rgba(255, 68, 68, 0.28)' : 'rgba(82, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();

    // High-contrast dark border + bright solid hero ring
    pixelRing(ctx, p.x, p.y, r + 1, '#080c12');
    pixelRing(ctx, p.x, p.y, r, ringColor);

    // 4 rotating compass ticks around hero
    const rot = mission.time * 1.8;
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 4; k++) {
      const a = rot + (k * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(a) * (r + 1), p.y + Math.sin(a) * (r + 1));
      ctx.lineTo(p.x + Math.cos(a) * (r + 4), p.y + Math.sin(a) * (r + 4));
      ctx.stroke();
    }

    if (u.shield > 0) {
      pixelRing(ctx, p.x, p.y, r + 5, '#8be8ff');
    }
  } else if (u.hacked) {
    const r = Math.round(def.radius * vp.tileSize * 1.35);
    pixelRing(ctx, p.x, p.y, r, '#52ffe8');
  }

  // Move goal ping for hero
  if (u.isHero && u.moveGoal) {
    const g = vp.worldToScreen(u.moveGoal.x, u.moveGoal.y);
    pixelRing(ctx, g.x, g.y, 4, '#66f5ff');
  }

  const prevAlpha = ctx.globalAlpha;
  if (u.isHero && !mission.hero.detected) {
    // Readable stealth translucency (never invisible!)
    ctx.globalAlpha = 0.84;
  }

  const scaleMul = u.isHero ? 1.45 : u.kind === 'prison_hq' || u.kind === 'ally_hq' ? 1.25 : 1.0;
  drawSprite(ctx, sprites, {
    id: def.spriteId,
    anim: u.anim,
    elapsedSeconds: u.animTime,
    heading: u.heading,
    // Distinct gold-trimmed Spec-Ops palette for the hero so it never blends into blue Troopers
    team: u.isHero ? 'neutral' : u.side,
    x: p.x,
    y: p.y,
    tileSize: ts * scaleMul,
  });
  ctx.globalAlpha = prevAlpha;

  // Animated cyan cloak shimmer band sweeping vertically across cloaked hero
  if (u.isHero && !mission.hero.detected) {
    const sweep = ((mission.time * 1.1) % 1) * 18 - 9;
    ctx.fillStyle = 'rgba(130, 255, 255, 0.62)';
    ctx.fillRect(Math.round(p.x - 6), Math.round(p.y + sweep), 12, 2);
  }

  // EMP stun ring on disabled enemies
  if (u.empTimer > 0) {
    pixelRing(ctx, p.x, p.y, Math.round(def.radius * vp.tileSize * 1.3), '#66f0ff', {
      dash: [2, 2],
    });
  }

  // HP bars (always for Hero, Structures, Hacked unit, or damaged units)
  if (u.isHero || u.isStructure || u.hacked || u.hp < u.maxHp) {
    const barW = u.isStructure ? ts * 1.5 : u.isHero ? ts * 1.15 : ts * 0.9;
    const barY = p.y - ts * (u.isStructure ? 1.05 : 0.68);
    const barColor = u.isHero
      ? '#66f5ff'
      : u.hacked
        ? '#52ffe8'
        : u.side === 'player'
          ? '#56ff9a'
          : '#ff594f';
    pixelBar(ctx, p.x, barY, barW, u.hp / Math.max(1, u.maxHp), barColor);
    if (u.shield > 0 && u.maxShield > 0) {
      pixelBar(ctx, p.x, barY - 3, barW, u.shield / u.maxShield, '#8be8ff');
    }
  }
}

function drawVfx(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  sprites: SpriteBank,
  mission: MissionState,
  ui: MissionUiState,
): void {
  const ts = vp.tileSize * WORLD_SCALE.entity;

  // Deaths
  for (const d of mission.deaths) {
    const p = vp.worldToScreen(d.x, d.y);
    drawSprite(ctx, sprites, {
      id: d.spriteId,
      anim: 'death',
      elapsedSeconds: d.elapsed,
      team: d.side,
      x: p.x,
      y: p.y,
      tileSize: ts,
    });
  }

  // Tracers
  for (const t of mission.tracers) {
    const p1 = vp.worldToScreen(t.x1, t.y1);
    const p2 = vp.worldToScreen(t.x2, t.y2);
    ctx.strokeStyle = t.color;
    ctx.lineWidth = t.width;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  }

  // Pending strikes (Nuke laser dot + shrinking ring, Orbital, C4)
  for (const s of mission.pendingStrikes) {
    const p = vp.worldToScreen(s.x, s.y);
    const frac = Math.min(1, s.elapsed / Math.max(0.05, s.delay));
    const fullR = Math.round(s.radius * vp.tileSize);
    const color = s.kind === 'nuke' ? '#ff3b30' : s.kind === 'c4' ? '#ffd24d' : '#ff9a3c';
    ctx.fillStyle = s.kind === 'nuke' ? 'rgba(255, 59, 48, 0.14)' : 'rgba(255, 160, 60, 0.14)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, fullR, 0, Math.PI * 2);
    ctx.fill();
    pixelRing(ctx, p.x, p.y, fullR, color, { dash: [4, 4] });
    pixelRing(ctx, p.x, p.y, Math.max(3, Math.round(fullR * (1 - frac))), '#ffffff');
    // Pulsing laser center dot
    ctx.fillStyle = '#ff2222';
    ctx.fillRect(Math.round(p.x - 2), Math.round(p.y - 2), 4, 4);
  }

  // Active blast / EMP / Blink effects
  for (const e of mission.effects) {
    const p = vp.worldToScreen(e.x, e.y);
    const frac = Math.min(1, e.elapsed / Math.max(0.05, e.duration));
    const r = Math.max(3, Math.round(e.radius * vp.tileSize * (0.35 + frac * 0.75)));
    if (e.kind === 'nuke_blast') {
      ctx.fillStyle = `rgba(255, 180, 70, ${(1 - frac) * 0.55})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      pixelRing(ctx, p.x, p.y, r, '#fff0a6');
    } else if (e.kind === 'emp') {
      ctx.fillStyle = `rgba(102, 240, 255, ${(1 - frac) * 0.28})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      pixelRing(ctx, p.x, p.y, r, '#66f5ff');
    } else if (e.kind === 'orbital' || e.kind === 'c4') {
      drawSprite(ctx, sprites, {
        id: 'strike',
        anim: 'impact',
        elapsedSeconds: e.elapsed,
        team: 'player',
        x: p.x,
        y: p.y,
        tileSize: ts * 1.1,
      });
    } else {
      const col = e.kind === 'alarm' ? '#ff4444' : e.kind === 'heal' ? '#56ff9a' : '#66f5ff';
      pixelRing(ctx, p.x, p.y, r, col);
    }
  }

  // Armed Ability Cast Range & Aim Preview
  const hero = getHero(mission);
  if (hero && ui.armed !== null) {
    const hp = vp.worldToScreen(hero.x, hero.y);
    if (ui.armed === 'orderHacked') {
      const hacked = getHackedUnit(mission);
      if (hacked && ui.pointerWorld) {
        const tp = vp.worldToScreen(ui.pointerWorld.x, ui.pointerWorld.y);
        pixelRing(ctx, tp.x, tp.y, 8, '#52ffe8', { dash: [3, 3] });
      }
      return;
    }

    const range =
      ui.armed === 'calldown'
        ? mission.calldown.kind === 'nuke'
          ? 15.5
          : 14.0
        : getAbilitySpec(mission.loadout, ui.armed).range;
    const aoe =
      ui.armed === 'calldown'
        ? mission.calldown.kind === 'nuke'
          ? 5.6
          : 3.4
        : getAbilitySpec(mission.loadout, ui.armed).radius;
    const color = ui.armed === 'calldown' ? '#ff9a3c' : '#66f5ff';
    pixelRing(ctx, hp.x, hp.y, Math.round(range * vp.tileSize), color, { dash: [4, 4] });

    if (ui.pointerWorld) {
      const ptr = ui.pointerWorld;
      if (typeof ui.armed === 'number') {
        const spec = getAbilitySpec(mission.loadout, ui.armed);
        if (spec.targeting === 'enemy') {
          const snap = findNearestEnemy(mission, ptr.x, ptr.y, 3.8, {
            hackableOnly: spec.id === 'hack',
            fromX: hero.x,
            fromY: hero.y,
            maxCastRange: spec.range,
          });
          if (snap) {
            const sp = vp.worldToScreen(snap.x, snap.y);
            pixelRing(ctx, sp.x, sp.y, 12, '#ffe066');
          }
          return;
        }
      }
      const tp = vp.worldToScreen(ptr.x, ptr.y);
      pixelRing(ctx, tp.x, tp.y, Math.max(8, Math.round(aoe * vp.tileSize)), color);
    }
  }
}

/** Render the scrollable pixel-art world buffer into `worldCtx`. */
export function renderMissionWorld(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  sprites: SpriteBank,
  mission: MissionState,
  ui: MissionUiState,
): void {
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#0c1016';
  ctx.fillRect(0, 0, vp.screenWidth, vp.screenHeight);

  // Blit cached full-map terrain at camera offset
  const tilePx = Math.round(vp.tileSize);
  const terrain = ensureTerrainCanvas(mission, tilePx);
  ctx.drawImage(terrain, Math.round(vp.originX), Math.round(vp.originY));

  drawGroundOverlays(ctx, vp, sprites, mission);

  // Depth-sorted living units & structures
  const sorted = [...mission.units].filter((u) => u.hp > 0).sort((a, b) => a.y - b.y);
  for (const u of sorted) {
    drawUnit(ctx, vp, sprites, mission, u);
  }

  drawVfx(ctx, vp, sprites, mission, ui);
}

/** Compute crisp top-right minimap rectangle in CSS pixels (clears the 2-row top HUD). */
export function getMinimapRect(screenW: number): MinimapRect {
  const w = Math.min(72, Math.max(54, Math.round(screenW * 0.16)));
  const h = Math.round((w * 96) / 36);
  return { x: screenW - w - 10, y: 74, w, h };
}

/** Draw crisp high-DPI text labels (outpost/cell names, DETECTED!, countdowns) + corner minimap. */
export function renderMissionOverlay(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  mission: MissionState,
  dpr: number,
): void {
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';

  const label = (x: number, y: number, text: string, color: string): void => {
    const p = vp.worldToScreen(x, y);
    if (p.x < -60 || p.x > vp.screenWidth + 60 || p.y < -30 || p.y > vp.screenHeight + 30) return;
    ctx.fillStyle = 'rgba(8, 12, 18, 0.72)';
    const w = ctx.measureText(text).width + 8;
    ctx.fillRect(Math.round(p.x - w / 2), Math.round(p.y - 11), Math.round(w), 14);
    ctx.fillStyle = color;
    ctx.fillText(text, Math.round(p.x), Math.round(p.y));
  };

  for (const op of mission.outposts) {
    label(
      op.x,
      op.y - 3.6,
      op.captured ? `${op.name} ✓` : op.name,
      op.captured ? '#66d9ff' : '#ff8a80',
    );
  }
  for (const cell of mission.cells) {
    label(
      cell.x,
      cell.y - 2.6,
      cell.freed ? `${cell.name} ✓` : cell.name,
      cell.freed ? '#56ff9a' : '#ffd24d',
    );
  }
  for (const box of mission.armoryBoxes) {
    label(box.x, box.y - 1.9, 'ARMORY BOX', '#66f5ff');
  }
  const hq = mission.units.find((u) => u.kind === 'prison_hq' && u.hp > 0);
  if (hq) label(hq.x, hq.y - 2.8, 'MAIN PRISON HQ', '#ff6b5e');

  const hero = getHero(mission);
  if (hero) {
    if (mission.hero.detected) {
      label(hero.x, hero.y - 2.1, '! DETECTED !', '#ff4d4d');
    } else {
      const hp = vp.worldToScreen(hero.x, hero.y - 1.75);
      // Crisp bright cyan overhead diamond beacon so the hero is always effortless to track
      ctx.fillStyle = '#081018';
      ctx.beginPath();
      ctx.moveTo(hp.x, hp.y - 7);
      ctx.lineTo(hp.x + 6, hp.y - 1);
      ctx.lineTo(hp.x, hp.y + 5);
      ctx.lineTo(hp.x - 6, hp.y - 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#52ffff';
      ctx.beginPath();
      ctx.moveTo(hp.x, hp.y - 5);
      ctx.lineTo(hp.x + 4, hp.y - 1);
      ctx.lineTo(hp.x, hp.y + 3);
      ctx.lineTo(hp.x - 4, hp.y - 1);
      ctx.closePath();
      ctx.fill();
    }
  }
  for (const s of mission.pendingStrikes) {
    const left = Math.max(0, s.delay - s.elapsed).toFixed(1);
    label(s.x, s.y - 1.2, s.kind === 'nuke' ? `☢ ${left}s` : `${left}s`, '#ffe066');
  }

  // Corner Minimap (tap/drag to peek anywhere along the canyon)
  const mm = getMinimapRect(vp.screenWidth);
  ctx.fillStyle = 'rgba(10, 14, 20, 0.84)';
  ctx.fillRect(mm.x, mm.y, mm.w, mm.h);
  ctx.strokeStyle = 'rgba(130, 175, 225, 0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(mm.x + 0.5, mm.y + 0.5, mm.w - 1, mm.h - 1);

  const sx = mm.w / mission.map.width;
  const sy = mm.h / mission.map.height;

  for (const op of mission.outposts) {
    ctx.fillStyle = op.captured ? '#56c2ff' : '#ff5f57';
    ctx.fillRect(Math.round(mm.x + op.x * sx - 3), Math.round(mm.y + op.y * sy - 2), 6, 4);
  }
  for (const cell of mission.cells) {
    if (cell.freed) continue;
    ctx.fillStyle = '#ffd24d';
    ctx.fillRect(Math.round(mm.x + cell.x * sx - 2), Math.round(mm.y + cell.y * sy - 2), 4, 4);
  }
  for (const u of mission.units) {
    if (u.hp <= 0) continue;
    ctx.fillStyle = u.isHero
      ? '#66ffff'
      : u.hacked
        ? '#52ffe8'
        : u.side === 'player'
          ? '#4da3ff'
          : u.kind === 'prison_hq'
            ? '#ff3333'
            : '#d9483b';
    const sz = u.isHero || u.kind === 'prison_hq' ? 4 : 2;
    ctx.fillRect(
      Math.round(mm.x + u.x * sx - sz / 2),
      Math.round(mm.y + u.y * sy - sz / 2),
      sz,
      sz,
    );
  }

  // Camera viewport box on minimap
  const topLeft = vp.screenToWorld(0, 0);
  const botRight = vp.screenToWorld(vp.screenWidth, vp.screenHeight);
  const vx = mm.x + Math.max(0, topLeft.x) * sx;
  const vy = mm.y + Math.max(0, topLeft.y) * sy;
  const vw = Math.min(mission.map.width, botRight.x - Math.max(0, topLeft.x)) * sx;
  const vh = Math.min(mission.map.height, botRight.y - Math.max(0, topLeft.y)) * sy;
  ctx.strokeStyle = '#ffffff';
  ctx.strokeRect(
    Math.round(vx) + 0.5,
    Math.round(vy) + 0.5,
    Math.max(4, Math.round(vw)),
    Math.max(4, Math.round(vh)),
  );

  ctx.restore();
}
