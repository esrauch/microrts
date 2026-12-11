/**
 * Hybrid HD 2.5D Unit & Structure Renderer (Phases 1 + 3):
 * - Painted 60° 2.5D AI structures (`prison_hq`, `ally_hq`, `bunker`, `factory`, `starport`)
 *   with grounded SE drop shadows & subtle weapon/reactor accents.
 * - Textured HD 3D-baked 32-direction spritesheets (`public/sprites/hd/`) for all 13
 *   mobile/turret Breakout units (including Siege Tank Tank+Siege Mode, Thor, Battlecruiser,
 *   Diamondback, Hellion, Tosh, Marine, Marauder, Medic, SCV, Ghost, Raven, Missile Turret).
 * - Smooth interpolated heading turns, Predator glass-refraction cloak shimmer, rotating
 *   hexagonal Psi Shield forcefield, Mind Blast static arcs, and SC2 segmented HP/shield bars.
 */
import { MISSION_UNIT_DEFS } from '../game/loadout';
import { getHeroCombatProfile } from '../game/mission_sim';
import type { MissionState, MissionUnit } from '../game/mission_types';
import type { PaintedArtBank } from './art_bank';
import { drawSprite } from './sprites';
import type { Viewport } from './viewport';

/** Visual footprint width in world tiles for our painted 2.5D structures. */
const PAINTED_STRUCT_TILES: Readonly<Record<string, number>> = {
  prison_hq: 4.3,
  ally_hq: 4.1,
  bunker_enemy: 2.3,
  bunker_player: 2.3,
  factory: 3.1,
  starport: 3.1,
};

/** Draw crisp SC2-style segmented health & shield bar above a unit/structure. */
function drawHealthBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  u: MissionUnit,
): void {
  const w = Math.max(12, Math.round(width));
  const h = u.isStructure ? 3 : 2;
  const left = Math.round(x - w / 2);
  const top = Math.round(y);
  const ratio = Math.max(0, Math.min(1, u.hp / Math.max(1, u.maxHp)));

  ctx.fillStyle = 'rgba(6, 10, 16, 0.92)';
  ctx.fillRect(left - 1, top - 1, w + 2, h + 2);
  ctx.fillStyle = '#1f252e';
  ctx.fillRect(left, top, w, h);

  const color = u.isHero
    ? '#52ffff'
    : u.side === 'player'
      ? ratio > 0.55
        ? '#4cf08b'
        : ratio > 0.25
          ? '#ffd147'
          : '#ff5247'
      : '#ff4b42';
  ctx.fillStyle = color;
  ctx.fillRect(left, top, Math.round(w * ratio), h);

  if (w >= 20) {
    const segs = u.isStructure ? 6 : 4;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    for (let i = 1; i < segs; i++) {
      ctx.fillRect(Math.round(left + (w * i) / segs), top, 1, h);
    }
  }

  if (u.shield > 0 && u.maxShield > 0) {
    const sRatio = Math.max(0, Math.min(1, u.shield / u.maxShield));
    ctx.fillStyle = 'rgba(6, 10, 16, 0.88)';
    ctx.fillRect(left - 1, top - 5, w + 2, 4);
    ctx.fillStyle = '#70e8ff';
    ctx.fillRect(left, top - 4, Math.round(w * sRatio), 2);
  }
}

function getPaintedStructureKey(u: MissionUnit): string | null {
  if (u.kind === 'prison_hq') return 'prison_hq';
  if (u.kind === 'ally_hq') return 'ally_hq';
  if (u.kind === 'factory') return 'factory';
  if (u.kind === 'starport') return 'starport';
  if (u.kind === 'bunker') return u.side === 'player' ? 'bunker_player' : 'bunker_enemy';
  return null;
}

/**
 * Draw a single HD 2.5D unit or painted structure onto the native-HD canvas context.
 */
export function drawHdUnit(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  mission: MissionState,
  u: MissionUnit,
  art: PaintedArtBank,
  hitFlash: number,
  displayHeading: number,
): void {
  const def = MISSION_UNIT_DEFS[u.kind];
  const p = vp.worldToScreen(u.x, u.y);
  const margin = vp.tileSize * 3.5;
  if (
    p.x < -margin ||
    p.x > vp.screenWidth + margin ||
    p.y < -margin ||
    p.y > vp.screenHeight + margin
  ) {
    return;
  }

  const ts = vp.tileSize;
  const time = mission.time;
  const ew = mission.enemyWithin;

  // While Larva Niadra is physically inside & piloting a Giant Ursadon, hide her separate larva sprite!
  if (u.isHero && ew?.hostedUrsadonId !== null && ew?.hostedUrsadonId !== undefined) {
    return;
  }

  const isHostedUrsadon = ew !== null && ew.hostedUrsadonId === u.id;
  const isCocooning = u.isHero && ew !== null && ew.cocoonTimer !== null;
  const isVentHidden = u.isHero && ew !== null && ew.larvaHidden;
  const cloakedHero =
    u.isHero &&
    mission.heroKit !== 'niadra' &&
    mission.heroKit !== 'kerrigan' &&
    !mission.hero.detected;

  // Burrowed Primal Boss (e.g., Yagdra underground during Egg phase): pulsing cracked magma mound!
  if (u.burrowed) {
    const moundR = ts * 1.15 * (1 + Math.sin(time * 9) * 0.06);
    ctx.save();
    ctx.fillStyle = 'rgba(68, 36, 22, 0.9)';
    ctx.strokeStyle = '#ff6b2e';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, moundR, moundR * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  // --- 1. Unmistakable Hero / Piloted Giant Ursadon selection ring & move reticle ---
  if (u.isHero || isHostedUrsadon) {
    if (u.moveGoal) {
      const g = vp.worldToScreen(u.moveGoal.x, u.moveGoal.y);
      const pulse = 5 + Math.sin(time * 8) * 1.6;
      ctx.save();
      ctx.strokeStyle = isHostedUrsadon
        ? 'rgba(184, 255, 92, 0.9)'
        : mission.heroKit === 'kerrigan'
          ? 'rgba(225, 118, 255, 0.92)'
          : 'rgba(82, 255, 255, 0.88)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(g.x, g.y, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const isNiadra = mission.heroKit === 'niadra';
    const isKerrigan = mission.heroKit === 'kerrigan';
    const heroScale = isHostedUrsadon ? 1.15 : (getHeroCombatProfile(mission).visualScale ?? 1.0);
    const ringR = Math.max(13, ts * (isNiadra ? 0.78 * heroScale : isKerrigan ? 0.84 : 0.72));
    const ringCol = isHostedUrsadon
      ? '#b8ff5c'
      : isKerrigan
        ? '#df78ff'
        : isVentHidden
          ? '#52ff9a'
          : isNiadra
            ? '#78ff6e'
            : mission.hero.detected
              ? '#ff4444'
              : '#52ffff';
    ctx.save();
    ctx.fillStyle = isKerrigan
      ? 'rgba(215, 105, 255, 0.17)'
      : isNiadra
        ? isVentHidden
          ? 'rgba(82, 255, 154, 0.14)'
          : 'rgba(110, 255, 100, 0.16)'
        : mission.hero.detected
          ? 'rgba(255, 68, 68, 0.22)'
          : 'rgba(82, 255, 255, 0.13)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + ts * 0.08, ringR, ringR * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ringCol;
    ctx.lineWidth = 2;
    if (isVentHidden) ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + ts * 0.08, ringR, ringR * 0.78, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const rot = time * 1.8;
    for (let k = 0; k < 4; k++) {
      const a = rot + (k * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(
        p.x + Math.cos(a) * (ringR + 1),
        p.y + ts * 0.08 + Math.sin(a) * (ringR * 0.78 + 1),
      );
      ctx.lineTo(
        p.x + Math.cos(a) * (ringR + 6),
        p.y + ts * 0.08 + Math.sin(a) * (ringR * 0.78 + 5),
      );
      ctx.stroke();
    }

    // Broodmother Niadra passive Regeneration Aura ring (heals nearby Zerg & Ursadon!)
    if (u.isHero && isNiadra && (ew?.evolutionTier ?? 0) >= 1) {
      const auraR = 6.5 * ts;
      ctx.strokeStyle = 'rgba(110, 255, 120, 0.22)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([7, 7]);
      ctx.lineDashOffset = -time * 16;
      ctx.beginPath();
      ctx.arc(p.x, p.y, auraR, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Pulsing organic Zerg Cocoon while evolving inside the Vent Shaft!
  if (isCocooning && ew && ew.cocoonTimer !== null) {
    const progress = 1 - Math.max(0, ew.cocoonTimer) / 2.2;
    const pulse = 1 + Math.sin(time * 14) * 0.08;
    const eggR = ts * 0.62 * pulse;
    ctx.save();
    ctx.fillStyle = 'rgba(38, 18, 48, 0.92)';
    ctx.strokeStyle = '#7eff6e';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - ts * 0.06, eggR * 0.85, eggR * 1.05, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#c8ff88';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(p.x, p.y - ts * 0.06, eggR * 1.28, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // --- 1b. Dominated Unit Violet Psionic Ring (Ghost of a Chance) ---
  if (u.dominated) {
    const domR = Math.max(16, def.radius * ts * 1.35);
    ctx.save();
    ctx.fillStyle = 'rgba(205, 110, 255, 0.16)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + ts * 0.08, domR, domR * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#dc7aff';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([7, 4]);
    ctx.lineDashOffset = -time * 22;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + ts * 0.08, domR, domR * 0.78, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // --- 1c. Passive Biomass Prey / Infestable Giant Ursadon Green Halo (Enemy Within) ---
  if (u.passivePrey) {
    const preyR = Math.max(12, def.radius * ts * 1.25);
    ctx.save();
    ctx.strokeStyle = u.kind === 'ursadon' ? '#88ff55' : 'rgba(136, 255, 102, 0.65)';
    ctx.lineWidth = u.kind === 'ursadon' ? 2.2 : 1.5;
    ctx.setLineDash([5, 4]);
    ctx.lineDashOffset = -time * 14;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + ts * 0.08, preyR, preyR * 0.76, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // --- 1d. Xel'Naga Relic Radiant Cyan-Gold Pickup Halo (Supreme) ---
  if (u.kind === 'xelnaga_relic') {
    const rHalo = ts * (0.95 + Math.sin(time * 5) * 0.1);
    ctx.save();
    ctx.fillStyle = 'rgba(102, 244, 255, 0.16)';
    ctx.strokeStyle = '#66f4ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + ts * 0.08, rHalo, rHalo * 0.76, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // --- 2. Painted 2.5D Static Structures (`prison_hq`, `ally_hq`, `bunker`, `factory`, `starport`) ---
  const structKey = getPaintedStructureKey(u);
  const structImg = structKey ? art.structures[structKey] : undefined;
  const spriteDrawTiles = structKey ? (PAINTED_STRUCT_TILES[structKey] ?? 2.6) : 1.5;
  const hdSpriteId = u.isHero
    ? mission.heroKit === 'nova'
      ? 'nova'
      : mission.heroKit === 'kerrigan'
        ? 'kerrigan'
        : mission.heroKit === 'niadra'
          ? (mission.enemyWithin?.evolutionTier ?? 0) >= 1
            ? 'niadra_queen'
            : 'niadra_larva'
          : 'hero'
    : u.kind;

  if (structImg) {
    const drawSz = spriteDrawTiles * ts;
    // Soft grounded directional SE contact shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
    ctx.beginPath();
    ctx.ellipse(
      p.x + drawSz * 0.06,
      p.y + drawSz * 0.12,
      drawSz * 0.44,
      drawSz * 0.34,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    // Draw crisp pixelated retro 2.5D structure image!
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      structImg,
      Math.round(p.x - drawSz * 0.5),
      Math.round(p.y - drawSz * 0.56),
      Math.round(drawSz),
      Math.round(drawSz),
    );

    // Subtle additive flash when damaged
    if (hitFlash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255, 225, 180, ${Math.min(0.45, hitFlash * 0.5)})`;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - drawSz * 0.05, drawSz * 0.38, drawSz * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (art.hdSprites && art.hdSprites.sprites[hdSpriteId]) {
    // --- 3. Textured HD 3D-Baked 32-Direction Unit Sprites! ---
    const bank = art.hdSprites;
    const hoverBob = u.isAir ? Math.sin(time * 3.0 + u.id) * 2.5 : 0;
    const animName =
      u.kind === 'siege_tank' && u.sieged
        ? u.anim === 'attack'
          ? 'siege_attack'
          : 'siege_idle'
        : u.anim;
    const elapsed = u.kind === 'turret' && u.stunTimer > 0 ? 0 : u.animTime;

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    if (cloakedHero) {
      // Predator-style translucent glass-refraction shimmer: offset cyan chromatic echo + translucent body!
      const shim = Math.sin(time * 9) * 1.8;
      ctx.globalAlpha = 0.24;
      ctx.globalCompositeOperation = 'lighter';
      drawSprite(ctx, bank, {
        id: hdSpriteId,
        anim: animName,
        elapsedSeconds: elapsed,
        heading: displayHeading,
        team: 'neutral',
        x: p.x + shim,
        y: p.y + hoverBob,
        tileSize: ts,
      });
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.5;
      drawSprite(ctx, bank, {
        id: hdSpriteId,
        anim: animName,
        elapsedSeconds: elapsed,
        heading: displayHeading,
        team: 'neutral',
        x: p.x,
        y: p.y + hoverBob,
        tileSize: ts,
      });

      // Sweeping cyan optical refraction scanline across Hero
      const scan = ((time * 1.35) % 1) * ts * 1.15 - ts * 0.72;
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = '#75ffff';
      ctx.fillRect(p.x - ts * 0.35, p.y + scan, ts * 0.7, 2);
    } else {
      const heroVisualScale =
        u.isHero && mission.heroKit === 'niadra'
          ? (getHeroCombatProfile(mission).visualScale ?? 1.0)
          : 1.0;
      if (isVentHidden) ctx.globalAlpha = 0.52;
      drawSprite(ctx, bank, {
        id: hdSpriteId,
        anim: animName,
        elapsedSeconds: elapsed,
        heading: displayHeading,
        team: u.isHero ? 'neutral' : u.side,
        x: Math.round(p.x),
        y: Math.round(p.y + hoverBob),
        tileSize: ts * heroVisualScale,
      });
    }

    if (hitFlash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(0.55, hitFlash * 0.6);
      ctx.fillStyle = '#ffe5b8';
      ctx.beginPath();
      ctx.arc(p.x, p.y - ts * 0.2, Math.max(8, def.radius * ts * 0.9), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else {
    // Minimal instant-boot fallback silhouette during the first ~30ms while PNGs load
    ctx.save();
    ctx.fillStyle = u.isHero ? '#52ffff' : u.side === 'player' ? '#3a86e8' : '#d9483b';
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(6, def.radius * ts), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // --- 4. Active Psi Shield Rotating Hexagonal Energy Dome on Tosh ---
  if (u.isHero && u.shield > 0) {
    const domeR = Math.max(18, ts * 0.95);
    ctx.save();
    ctx.translate(p.x, p.y - ts * 0.22);
    const domeGrad = ctx.createRadialGradient(
      -domeR * 0.25,
      -domeR * 0.25,
      domeR * 0.1,
      0,
      0,
      domeR,
    );
    domeGrad.addColorStop(0, 'rgba(180, 245, 255, 0.32)');
    domeGrad.addColorStop(0.65, 'rgba(70, 200, 255, 0.16)');
    domeGrad.addColorStop(1, 'rgba(90, 235, 255, 0.62)');
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.arc(0, 0, domeR, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(time * 0.95);
    ctx.strokeStyle = 'rgba(155, 248, 255, 0.78)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const hx = Math.cos(a) * domeR;
      const hy = Math.sin(a) * domeR;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  // --- 5. Mind Blast Psionic Stun Static Arcs ---
  if (u.stunTimer > 0) {
    const stunR = Math.max(12, def.radius * ts * 1.1);
    ctx.save();
    ctx.translate(p.x, p.y - ts * 0.25);
    ctx.strokeStyle = '#e08aff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = time * 5.8 + (i * Math.PI * 2) / 3;
      ctx.moveTo(Math.cos(a) * stunR, Math.sin(a) * stunR);
      ctx.lineTo(Math.cos(a + 0.6) * (stunR * 0.8), Math.sin(a + 0.6) * (stunR * 0.8));
    }
    ctx.stroke();
    ctx.restore();
  }

  // --- 6. Segmented SC2 Health & Shield Bars ---
  if (u.isHero || u.isStructure || u.hp < u.maxHp || u.shield > 0) {
    const barW = u.isStructure
      ? spriteDrawTiles * ts * 0.78
      : u.isHero
        ? ts * 1.15
        : Math.max(12, def.radius * ts * 1.65);
    const barY = u.isStructure
      ? p.y - spriteDrawTiles * ts * 0.56
      : p.y - Math.max(ts * 0.9, def.radius * ts * 1.45);
    drawHealthBar(ctx, p.x, barY, barW, u);
  }
}
