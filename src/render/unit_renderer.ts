/**
 * Native-HD 2.5D top-down animated renderer for all 18 SC2 "Breakout" units & structures.
 *
 * Every unit has a distinct, unmistakable silhouette with:
 * - Soft directional ground drop shadows (offset further for airborne Ravens & Battlecruisers).
 * - Smooth walk-cycle strides, hover bobbing, weapon recoil kickback, and damage hit-flashes.
 * - Independent rotating radar dishes (Missile Turrets, Ravens, Command Centers).
 * - Animated Siege Tank outrigger stabilizer legs + extended Crucio Shock Cannon in Siege Mode.
 * - Predator-style translucent cloak refraction + rotating hexagonal Psi Shield forcefield on Tosh.
 * - Crisp SC2-style segmented health & shield bars.
 */
import { MISSION_UNIT_DEFS } from '../game/loadout';
import type { MissionState, MissionUnit, Side } from '../game/mission_types';
import type { Viewport } from './viewport';

interface Palette {
  readonly main: string;
  readonly light: string;
  readonly dark: string;
  readonly glow: string;
}

const TEAM_PALETTE: Record<Side | 'hero', Palette> = {
  player: { main: '#2c7be5', light: '#6bb2ff', dark: '#173f7a', glow: '#5cc8ff' },
  enemy: { main: '#cf362d', light: '#ff6f61', dark: '#6d1714', glow: '#ff5247' },
  hero: { main: '#d8a642', light: '#ffe082', dark: '#6b4c14', glow: '#52ffff' },
};

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  pts: readonly (readonly [number, number])[],
): void {
  const first = pts[0];
  if (!first) return;
  ctx.beginPath();
  ctx.moveTo(first[0], first[1]);
  for (let i = 1; i < pts.length; i++) {
    const pt = pts[i];
    if (pt) ctx.lineTo(pt[0], pt[1]);
  }
  ctx.closePath();
}

/** Recoil fraction [0..1] right after a weapon fires, decaying quickly. */
function recoilPulse(u: MissionUnit): number {
  const def = MISSION_UNIT_DEFS[u.kind];
  if (def.attackCooldown <= 0 || u.attackCd <= 0) return 0;
  const elapsed = def.attackCooldown - u.attackCd;
  if (elapsed < 0 || elapsed > 0.22) return 0;
  return Math.max(0, 1 - elapsed / 0.22);
}

/** Draw Tosh (Spectre Hero) in local space (+X = forward). */
function drawTosh(
  ctx: CanvasRenderingContext2D,
  s: number,
  u: MissionUnit,
  time: number,
  cloaked: boolean,
): void {
  const walk = u.anim === 'walk' ? Math.sin(u.animTime * 12) : 0;
  const rec = recoilPulse(u) * s * 0.14;

  // Articulated legs (charcoal stealth boots)
  ctx.fillStyle = '#1b2028';
  ctx.fillRect(-s * 0.14 + walk * s * 0.16, -s * 0.26, s * 0.24, s * 0.15);
  ctx.fillRect(-s * 0.14 - walk * s * 0.16, s * 0.11, s * 0.24, s * 0.15);

  // Dark stealth cloak/coat tail trailing behind (-X)
  ctx.fillStyle = '#202632';
  drawPolygon(ctx, [
    [-s * 0.1, -s * 0.28],
    [-s * 0.46, -s * 0.22 - walk * s * 0.04],
    [-s * 0.46, s * 0.22 + walk * s * 0.04],
    [-s * 0.1, s * 0.28],
  ]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(82, 255, 255, 0.45)';
  ctx.lineWidth = Math.max(1, s * 0.035);
  ctx.stroke();

  // Sleek obsidian torso & gold-accented Spectre shoulder pauldrons
  ctx.fillStyle = '#2b3340';
  roundRect(ctx, -s * 0.24, -s * 0.34, s * 0.46, s * 0.68, s * 0.16);
  ctx.fill();
  ctx.strokeStyle = '#0e1318';
  ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.stroke();

  // Gold Spectre shoulder pads
  ctx.fillStyle = '#d8a642';
  roundRect(ctx, -s * 0.14, -s * 0.41, s * 0.28, s * 0.16, s * 0.07);
  ctx.fill();
  roundRect(ctx, -s * 0.14, s * 0.25, s * 0.28, s * 0.16, s * 0.07);
  ctx.fill();
  ctx.fillStyle = '#ffe594';
  ctx.fillRect(-s * 0.08, -s * 0.38, s * 0.14, s * 0.04);
  ctx.fillRect(-s * 0.08, s * 0.28, s * 0.14, s * 0.04);

  // Glowing psionic spine capacitor pack
  ctx.fillStyle = '#52ffff';
  ctx.fillRect(-s * 0.3, -s * 0.11, s * 0.1, s * 0.22);

  // Long twin-rail Psi-Sniper Rifle (+X)
  ctx.fillStyle = '#181e26';
  ctx.fillRect(s * 0.06 - rec, s * 0.1, s * 0.68, s * 0.11);
  ctx.fillStyle = '#68f7ff';
  ctx.fillRect(s * 0.26 - rec, s * 0.135, s * 0.44, s * 0.04);

  // Helmet + iconic glowing cyan Spectre visor
  ctx.fillStyle = '#1d242e';
  ctx.beginPath();
  ctx.arc(s * 0.02, 0, s * 0.21, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#4c596b';
  ctx.lineWidth = Math.max(1, s * 0.035);
  ctx.stroke();
  ctx.fillStyle = '#68ffff';
  ctx.beginPath();
  ctx.arc(s * 0.13, 0, s * 0.11, -Math.PI * 0.42, Math.PI * 0.42);
  ctx.fill();

  // Predator-cloak refractive scanlines when cloaked
  if (cloaked) {
    const scan = ((time * 1.4) % 1) * 1.1 - 0.55;
    ctx.strokeStyle = 'rgba(130, 255, 255, 0.72)';
    ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.beginPath();
    ctx.moveTo(-s * 0.4, scan * s);
    ctx.lineTo(s * 0.55, scan * s);
    ctx.stroke();
  }
}

/** Draw Marine (CMC power armor + C-14 Gauss Rifle). */
function drawMarine(ctx: CanvasRenderingContext2D, s: number, u: MissionUnit, pal: Palette): void {
  const walk = u.anim === 'walk' ? Math.sin(u.animTime * 11) : 0;
  const rec = recoilPulse(u) * s * 0.1;

  // Armored boots
  ctx.fillStyle = '#252d38';
  ctx.fillRect(-s * 0.12 + walk * s * 0.14, -s * 0.24, s * 0.22, s * 0.14);
  ctx.fillRect(-s * 0.12 - walk * s * 0.14, s * 0.1, s * 0.22, s * 0.14);

  // CMC Power Armor torso & bulky rounded pauldrons
  ctx.fillStyle = pal.dark;
  roundRect(ctx, -s * 0.28, -s * 0.34, s * 0.48, s * 0.68, s * 0.16);
  ctx.fill();

  // Signature big rounded SC shoulder pauldrons
  ctx.fillStyle = pal.main;
  ctx.beginPath();
  ctx.ellipse(-s * 0.02, -s * 0.28, s * 0.22, s * 0.16, 0, 0, Math.PI * 2);
  ctx.ellipse(-s * 0.02, s * 0.28, s * 0.22, s * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0f141b';
  ctx.lineWidth = Math.max(1, s * 0.045);
  ctx.stroke();

  // Pauldron specular shine
  ctx.fillStyle = pal.light;
  ctx.fillRect(-s * 0.1, -s * 0.34, s * 0.14, s * 0.05);
  ctx.fillRect(-s * 0.1, s * 0.24, s * 0.14, s * 0.05);

  // C-14 Gauss Rifle
  ctx.fillStyle = '#222830';
  ctx.fillRect(s * 0.06 - rec, s * 0.12, s * 0.56, s * 0.12);
  ctx.fillStyle = '#798899';
  ctx.fillRect(s * 0.16 - rec, s * 0.14, s * 0.32, s * 0.04);

  // Helmet + golden visor
  ctx.fillStyle = '#5f6c7b';
  ctx.beginPath();
  ctx.arc(s * 0.04, 0, s * 0.19, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#11161d';
  ctx.stroke();
  ctx.fillStyle = '#ffe082';
  ctx.beginPath();
  ctx.arc(s * 0.13, 0, s * 0.09, -Math.PI * 0.45, Math.PI * 0.45);
  ctx.fill();
}

/** Draw Marauder (heavy broad-shouldered exosuit + twin Punisher grenade launchers). */
function drawMarauder(
  ctx: CanvasRenderingContext2D,
  s: number,
  u: MissionUnit,
  pal: Palette,
): void {
  const walk = u.anim === 'walk' ? Math.sin(u.animTime * 9) : 0;
  const rec = recoilPulse(u) * s * 0.12;

  ctx.fillStyle = '#1e242c';
  ctx.fillRect(-s * 0.16 + walk * s * 0.14, -s * 0.3, s * 0.28, s * 0.18);
  ctx.fillRect(-s * 0.16 - walk * s * 0.14, s * 0.12, s * 0.28, s * 0.18);

  // Massive armored chassis
  ctx.fillStyle = '#3b444f';
  roundRect(ctx, -s * 0.34, -s * 0.44, s * 0.62, s * 0.88, s * 0.18);
  ctx.fill();
  ctx.strokeStyle = '#0d1117';
  ctx.lineWidth = Math.max(1.2, s * 0.05);
  ctx.stroke();

  // Giant angular team shoulder plates
  ctx.fillStyle = pal.main;
  roundRect(ctx, -s * 0.2, -s * 0.48, s * 0.42, s * 0.24, s * 0.08);
  ctx.fill();
  ctx.stroke();
  roundRect(ctx, -s * 0.2, s * 0.24, s * 0.42, s * 0.24, s * 0.08);
  ctx.fill();
  ctx.stroke();

  // Twin forearm grenade launchers
  ctx.fillStyle = '#232931';
  ctx.fillRect(s * 0.12 - rec, -s * 0.36, s * 0.46, s * 0.15);
  ctx.fillRect(s * 0.12 - rec, s * 0.21, s * 0.46, s * 0.15);
  ctx.fillStyle = '#ff9844';
  ctx.fillRect(s * 0.48 - rec, -s * 0.33, s * 0.08, s * 0.09);
  ctx.fillRect(s * 0.48 - rec, s * 0.24, s * 0.08, s * 0.09);

  // Heavy recessed armored hood + visor
  ctx.fillStyle = '#53606e';
  ctx.beginPath();
  ctx.arc(s * 0.06, 0, s * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = pal.light;
  ctx.fillRect(s * 0.16, -s * 0.1, s * 0.08, s * 0.2);
}

/** Draw Medic (white/team armor + glowing green cross buckler). */
function drawMedic(ctx: CanvasRenderingContext2D, s: number, u: MissionUnit, pal: Palette): void {
  const walk = u.anim === 'walk' ? Math.sin(u.animTime * 11) : 0;

  ctx.fillStyle = '#2a313b';
  ctx.fillRect(-s * 0.1 + walk * s * 0.13, -s * 0.2, s * 0.2, s * 0.13);
  ctx.fillRect(-s * 0.1 - walk * s * 0.13, s * 0.07, s * 0.2, s * 0.13);

  // Crisp white medical armor torso
  ctx.fillStyle = '#dde6ee';
  roundRect(ctx, -s * 0.24, -s * 0.32, s * 0.44, s * 0.64, s * 0.16);
  ctx.fill();
  ctx.strokeStyle = '#121820';
  ctx.lineWidth = Math.max(1, s * 0.045);
  ctx.stroke();

  // Team pauldrons
  ctx.fillStyle = pal.main;
  ctx.fillRect(-s * 0.1, -s * 0.36, s * 0.24, s * 0.14);
  ctx.fillRect(-s * 0.1, s * 0.22, s * 0.24, s * 0.14);

  // Left-arm armored shield with bright emerald cross
  ctx.fillStyle = '#c8d6e2';
  roundRect(ctx, s * 0.08, -s * 0.4, s * 0.22, s * 0.34, s * 0.06);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#38f594';
  ctx.fillRect(s * 0.16, -s * 0.31, s * 0.06, s * 0.16);
  ctx.fillRect(s * 0.11, -s * 0.26, s * 0.16, s * 0.06);

  // White helmet + emerald visor
  ctx.fillStyle = '#eef4fa';
  ctx.beginPath();
  ctx.arc(s * 0.04, 0, s * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#48ff9f';
  ctx.fillRect(s * 0.14, -s * 0.08, s * 0.07, s * 0.16);
}

/** Draw SCV (industrial yellow/team exo-suit with welding arm). */
function drawScv(ctx: CanvasRenderingContext2D, s: number, u: MissionUnit, pal: Palette): void {
  const hover = Math.sin(u.animTime * 8) * s * 0.03;
  // Industrial chassis
  ctx.fillStyle = '#d49a2a';
  roundRect(ctx, -s * 0.28 + hover, -s * 0.34, s * 0.52, s * 0.68, s * 0.12);
  ctx.fill();
  ctx.strokeStyle = '#151920';
  ctx.lineWidth = Math.max(1, s * 0.045);
  ctx.stroke();

  // Team stripe
  ctx.fillStyle = pal.main;
  ctx.fillRect(-s * 0.24, -s * 0.14, s * 0.16, s * 0.28);

  // Twin mechanical arms (fusion cutter & clamp)
  ctx.fillStyle = '#5c6670';
  ctx.fillRect(s * 0.14, -s * 0.36, s * 0.38, s * 0.12);
  ctx.fillRect(s * 0.14, s * 0.24, s * 0.38, s * 0.12);
  ctx.fillStyle = u.anim === 'attack' ? '#ffe066' : '#8aa0b2';
  ctx.fillRect(s * 0.46, -s * 0.34, s * 0.1, s * 0.08);
  ctx.fillRect(s * 0.46, s * 0.26, s * 0.1, s * 0.08);

  // Cockpit glass dome
  ctx.fillStyle = '#6ec8f5';
  ctx.beginPath();
  ctx.arc(s * 0.04, 0, s * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

/** Draw Hellion (sleek 4-wheeled scout buggy + roof flamethrower). */
function drawHellion(ctx: CanvasRenderingContext2D, s: number, u: MissionUnit, pal: Palette): void {
  const rec = recoilPulse(u) * s * 0.08;
  // 4 black knobby off-road wheels
  ctx.fillStyle = '#15191f';
  roundRect(ctx, s * 0.18, -s * 0.46, s * 0.32, s * 0.16, s * 0.04);
  ctx.fill();
  roundRect(ctx, s * 0.18, s * 0.3, s * 0.32, s * 0.16, s * 0.04);
  ctx.fill();
  roundRect(ctx, -s * 0.46, -s * 0.48, s * 0.34, s * 0.18, s * 0.04);
  ctx.fill();
  roundRect(ctx, -s * 0.46, s * 0.3, s * 0.34, s * 0.18, s * 0.04);
  ctx.fill();

  // Sleek wedge buggy chassis
  ctx.fillStyle = '#5d6875';
  drawPolygon(ctx, [
    [s * 0.56, -s * 0.18],
    [s * 0.56, s * 0.18],
    [-s * 0.46, s * 0.34],
    [-s * 0.52, -s * 0.34],
  ]);
  ctx.fill();
  ctx.strokeStyle = '#11151b';
  ctx.lineWidth = Math.max(1.2, s * 0.045);
  ctx.stroke();

  // Team hood stripes
  ctx.fillStyle = pal.main;
  ctx.fillRect(-s * 0.3, -s * 0.24, s * 0.62, s * 0.12);
  ctx.fillRect(-s * 0.3, s * 0.12, s * 0.62, s * 0.12);

  // Roof Infernal Flamethrower turret
  ctx.fillStyle = '#2d343d';
  ctx.beginPath();
  ctx.arc(-s * 0.02, 0, s * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ff6b26';
  ctx.fillRect(s * 0.06 - rec, -s * 0.07, s * 0.56, s * 0.14);
  ctx.fillStyle = '#ffd25c';
  ctx.fillRect(s * 0.54 - rec, -s * 0.05, s * 0.1, s * 0.1);
}

/** Draw Diamondback (twin-prong hovering rail-tank with blue repulsor glow). */
function drawDiamondback(
  ctx: CanvasRenderingContext2D,
  s: number,
  u: MissionUnit,
  pal: Palette,
  time: number,
): void {
  const hover = Math.sin(time * 5 + u.id) * s * 0.04;
  const rec = recoilPulse(u) * s * 0.14;

  // Underside cyan hover-repulsor glow
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(0, 0, s * 0.1, 0, 0, s * 0.72);
  g.addColorStop(0, 'rgba(85, 225, 255, 0.35)');
  g.addColorStop(1, 'rgba(85, 225, 255, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.72, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(0, hover);
  // Iconic twin-prong diamond hull
  ctx.fillStyle = '#4e5b68';
  drawPolygon(ctx, [
    [s * 0.68, -s * 0.28],
    [s * 0.18, -s * 0.52],
    [-s * 0.62, -s * 0.3],
    [-s * 0.62, s * 0.3],
    [s * 0.18, s * 0.52],
    [s * 0.68, s * 0.28],
    [s * 0.34, s * 0.12],
    [s * 0.34, -s * 0.12],
  ]);
  ctx.fill();
  ctx.strokeStyle = '#0e141c';
  ctx.lineWidth = Math.max(1.3, s * 0.045);
  ctx.stroke();

  // Team wing armor
  ctx.fillStyle = pal.main;
  ctx.fillRect(-s * 0.38, -s * 0.36, s * 0.56, s * 0.14);
  ctx.fillRect(-s * 0.38, s * 0.22, s * 0.56, s * 0.14);

  // Top rotating electric railgun turret
  ctx.fillStyle = '#2b343e';
  roundRect(ctx, -s * 0.24, -s * 0.2, s * 0.44, s * 0.4, s * 0.08);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#70ecff';
  ctx.fillRect(s * 0.12 - rec, -s * 0.06, s * 0.58, s * 0.12);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(s * 0.22 - rec, -s * 0.025, s * 0.44, s * 0.05);
  ctx.restore();
}

/** Draw Siege Tank (distinct Tank Mode vs deployed Siege Mode with extending outrigger legs!). */
function drawSiegeTank(
  ctx: CanvasRenderingContext2D,
  s: number,
  u: MissionUnit,
  pal: Palette,
): void {
  const rec = recoilPulse(u) * s * 0.22;
  const deployFrac = u.sieged
    ? Math.max(0, 1 - u.siegeTransition / 1.2)
    : Math.min(1, u.siegeTransition / 1.2);

  // Extending hydraulic Siege Mode outrigger stabilizer legs!
  if (deployFrac > 0.05) {
    const ext = deployFrac * s * 0.38;
    ctx.strokeStyle = '#181e26';
    ctx.lineWidth = Math.max(2, s * 0.14);
    for (const [sx, sy] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(sx * s * 0.35, sy * s * 0.32);
      ctx.lineTo(sx * (s * 0.45 + ext), sy * (s * 0.42 + ext));
      ctx.stroke();
      ctx.fillStyle = '#d49a2a';
      ctx.fillRect(
        sx * (s * 0.45 + ext) - s * 0.08,
        sy * (s * 0.42 + ext) - s * 0.08,
        s * 0.16,
        s * 0.16,
      );
    }
  }

  // Heavy dual tank treads
  ctx.fillStyle = '#1f252d';
  roundRect(ctx, -s * 0.62, -s * 0.58, s * 1.24, s * 0.28, s * 0.06);
  ctx.fill();
  roundRect(ctx, -s * 0.62, s * 0.3, s * 1.24, s * 0.28, s * 0.06);
  ctx.fill();
  // Tread link lines
  ctx.strokeStyle = '#3a434e';
  ctx.lineWidth = Math.max(1, s * 0.03);
  for (let tx = -s * 0.5; tx <= s * 0.5; tx += s * 0.2) {
    ctx.beginPath();
    ctx.moveTo(tx, -s * 0.56);
    ctx.lineTo(tx, -s * 0.32);
    ctx.moveTo(tx, s * 0.32);
    ctx.lineTo(tx, s * 0.56);
    ctx.stroke();
  }

  // Sloped armored main hull with directional metallic bevel gradient
  const hullGrad = ctx.createLinearGradient(-s * 0.54, -s * 0.4, s * 0.54, s * 0.4);
  hullGrad.addColorStop(0, '#8596a6');
  hullGrad.addColorStop(0.5, '#596674');
  hullGrad.addColorStop(1, '#313a44');
  ctx.fillStyle = hullGrad;
  roundRect(ctx, -s * 0.54, -s * 0.4, s * 1.08, s * 0.8, s * 0.1);
  ctx.fill();
  ctx.strokeStyle = '#0e1218';
  ctx.lineWidth = Math.max(1.4, s * 0.045);
  ctx.stroke();

  // Team front glacis stripe
  ctx.fillStyle = pal.main;
  ctx.fillRect(s * 0.28, -s * 0.34, s * 0.2, s * 0.68);

  // Heavy Turret (expands slightly in Siege Mode)
  const turW = s * (0.58 + deployFrac * 0.14);
  const turH = s * (0.52 + deployFrac * 0.14);
  ctx.fillStyle = '#485461';
  roundRect(ctx, -turW * 0.55, -turH * 0.5, turW, turH, s * 0.08);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = pal.main;
  ctx.fillRect(-turW * 0.32, -turH * 0.32, turW * 0.45, turH * 0.64);

  // Barrel: heavy extended Crucio Shock Cannon in Siege Mode vs compact twin cannon in Tank Mode
  if (deployFrac > 0.4) {
    ctx.fillStyle = '#232a33';
    ctx.fillRect(s * 0.16 - rec, -s * 0.13, s * 0.86, s * 0.26);
    ctx.strokeRect(s * 0.16 - rec, -s * 0.13, s * 0.86, s * 0.26);
    ctx.fillStyle = '#8b9cad';
    ctx.fillRect(s * 0.32 - rec, -s * 0.06, s * 0.58, s * 0.12);
    // Heavy muzzle brake
    ctx.fillStyle = '#ff8833';
    ctx.fillRect(s * 0.94 - rec, -s * 0.15, s * 0.1, s * 0.3);
  } else {
    ctx.fillStyle = '#262d36';
    ctx.fillRect(s * 0.18 - rec, -s * 0.12, s * 0.56, s * 0.09);
    ctx.fillRect(s * 0.18 - rec, s * 0.03, s * 0.56, s * 0.09);
  }
}

/** Draw Thor (massive towering war-mech with shoulder missile racks & twin hammer arms). */
function drawThor(ctx: CanvasRenderingContext2D, s: number, u: MissionUnit, pal: Palette): void {
  const stomp = u.anim === 'walk' ? Math.sin(u.animTime * 6) : 0;
  const rec = recoilPulse(u) * s * 0.14;

  // Heavy hydraulic feet
  ctx.fillStyle = '#222830';
  roundRect(ctx, -s * 0.2 + stomp * s * 0.16, -s * 0.56, s * 0.44, s * 0.26, s * 0.06);
  ctx.fill();
  roundRect(ctx, -s * 0.2 - stomp * s * 0.16, s * 0.3, s * 0.44, s * 0.26, s * 0.06);
  ctx.fill();

  // Giant forearm Thor's Hammer twin cannons
  ctx.fillStyle = '#363f4a';
  roundRect(ctx, s * 0.08 - rec, -s * 0.72, s * 0.68, s * 0.24, s * 0.06);
  ctx.fill();
  roundRect(ctx, s * 0.08 - rec, s * 0.48, s * 0.68, s * 0.24, s * 0.06);
  ctx.fill();
  ctx.strokeStyle = '#0e1218';
  ctx.lineWidth = Math.max(1.5, s * 0.04);
  ctx.strokeRect(s * 0.08 - rec, -s * 0.72, s * 0.68, s * 0.24);
  ctx.strokeRect(s * 0.08 - rec, s * 0.48, s * 0.68, s * 0.24);

  // Massive blocky armored torso with metallic specular gradient
  const torsoGrad = ctx.createLinearGradient(-s * 0.52, -s * 0.6, s * 0.44, s * 0.6);
  torsoGrad.addColorStop(0, '#8493a3');
  torsoGrad.addColorStop(0.5, '#566270');
  torsoGrad.addColorStop(1, '#2f3740');
  ctx.fillStyle = torsoGrad;
  roundRect(ctx, -s * 0.52, -s * 0.6, s * 0.96, s * 1.2, s * 0.14);
  ctx.fill();
  ctx.stroke();

  // Twin shoulder-mounted Javelin missile racks (team-colored)
  ctx.fillStyle = pal.main;
  roundRect(ctx, -s * 0.44, -s * 0.64, s * 0.48, s * 0.32, s * 0.07);
  ctx.fill();
  ctx.stroke();
  roundRect(ctx, -s * 0.44, s * 0.32, s * 0.48, s * 0.32, s * 0.07);
  ctx.fill();
  ctx.stroke();
  // Missile tube caps
  ctx.fillStyle = '#ffd25c';
  for (let m = -0.34; m <= -0.06; m += 0.14) {
    ctx.fillRect(s * m, -s * 0.56, s * 0.08, s * 0.08);
    ctx.fillRect(s * m, s * 0.48, s * 0.08, s * 0.08);
  }

  // Armored command head + glowing amber viewport
  ctx.fillStyle = '#3c4652';
  roundRect(ctx, s * 0.06, -s * 0.24, s * 0.36, s * 0.48, s * 0.08);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffaa44';
  ctx.fillRect(s * 0.32, -s * 0.14, s * 0.09, s * 0.28);
}

/** Draw Battlecruiser (iconic Minotaur-class hammerhead capital ship + blue ion thrusters!). */
function drawBattlecruiser(
  ctx: CanvasRenderingContext2D,
  s: number,
  u: MissionUnit,
  pal: Palette,
  time: number,
): void {
  const flicker = 0.8 + 0.2 * Math.sin(time * 24 + u.id);

  // Glowing blue twin rear ion exhaust plumes
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const flameLen = s * (0.55 + flicker * 0.25);
  for (const ey of [-s * 0.36, s * 0.36]) {
    const grad = ctx.createLinearGradient(-s * 0.72, ey, -s * 0.72 - flameLen, ey);
    grad.addColorStop(0, 'rgba(130, 235, 255, 0.95)');
    grad.addColorStop(0.5, 'rgba(50, 150, 255, 0.55)');
    grad.addColorStop(1, 'rgba(30, 80, 255, 0)');
    ctx.fillStyle = grad;
    drawPolygon(ctx, [
      [-s * 0.7, ey - s * 0.14],
      [-s * 0.7 - flameLen, ey],
      [-s * 0.7, ey + s * 0.14],
    ]);
    ctx.fill();
  }
  ctx.restore();

  // Rear engine nacelles & wing spars
  ctx.fillStyle = '#47525e';
  roundRect(ctx, -s * 0.78, -s * 0.62, s * 0.64, s * 0.34, s * 0.08);
  ctx.fill();
  roundRect(ctx, -s * 0.78, s * 0.28, s * 0.64, s * 0.34, s * 0.08);
  ctx.fill();
  ctx.strokeStyle = '#0d1117';
  ctx.lineWidth = Math.max(1.5, s * 0.04);
  ctx.strokeRect(-s * 0.78, -s * 0.62, s * 0.64, s * 0.34);
  ctx.strokeRect(-s * 0.78, s * 0.28, s * 0.64, s * 0.34);

  // Central spine & iconic front Hammerhead prow with metallic shading
  const bcGrad = ctx.createLinearGradient(-s * 0.72, -s * 0.74, s * 0.88, s * 0.74);
  bcGrad.addColorStop(0, '#8ea0b2');
  bcGrad.addColorStop(0.45, '#647384');
  bcGrad.addColorStop(1, '#35404c');
  ctx.fillStyle = bcGrad;
  drawPolygon(ctx, [
    [s * 0.88, -s * 0.34],
    [s * 0.76, -s * 0.74],
    [s * 0.22, -s * 0.72],
    [s * 0.12, -s * 0.3],
    [-s * 0.72, -s * 0.26],
    [-s * 0.72, s * 0.26],
    [s * 0.12, s * 0.3],
    [s * 0.22, s * 0.72],
    [s * 0.76, s * 0.74],
    [s * 0.88, s * 0.34],
  ]);
  ctx.fill();
  ctx.stroke();

  // Team markings on Hammerhead wings & engine decks
  ctx.fillStyle = pal.main;
  ctx.fillRect(s * 0.3, -s * 0.64, s * 0.34, s * 0.24);
  ctx.fillRect(s * 0.3, s * 0.4, s * 0.34, s * 0.24);
  ctx.fillRect(-s * 0.58, -s * 0.56, s * 0.28, s * 0.2);
  ctx.fillRect(-s * 0.58, s * 0.36, s * 0.28, s * 0.2);

  // Elevated command bridge & glowing cyan Yamato/bridge core
  ctx.fillStyle = '#3b4652';
  roundRect(ctx, -s * 0.15, -s * 0.22, s * 0.58, s * 0.44, s * 0.1);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#70f0ff';
  ctx.beginPath();
  ctx.arc(s * 0.62, 0, s * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(s * 0.12, -s * 0.1, s * 0.22, s * 0.2);
}

/** Draw Dominion Ghost (dark stealth sniper operative + crimson/violet optics). */
function drawGhost(ctx: CanvasRenderingContext2D, s: number, u: MissionUnit, pal: Palette): void {
  const walk = u.anim === 'walk' ? Math.sin(u.animTime * 11) : 0;
  const rec = recoilPulse(u) * s * 0.12;

  ctx.fillStyle = '#1b1d26';
  ctx.fillRect(-s * 0.12 + walk * s * 0.14, -s * 0.22, s * 0.2, s * 0.12);
  ctx.fillRect(-s * 0.12 - walk * s * 0.14, s * 0.1, s * 0.2, s * 0.12);

  // Sleek dark tactical suit
  ctx.fillStyle = '#2d313d';
  roundRect(ctx, -s * 0.24, -s * 0.32, s * 0.44, s * 0.64, s * 0.16);
  ctx.fill();
  ctx.strokeStyle = '#0c0e14';
  ctx.lineWidth = Math.max(1, s * 0.045);
  ctx.stroke();

  // Crimson shoulder stripes
  ctx.fillStyle = pal.main;
  ctx.fillRect(-s * 0.1, -s * 0.34, s * 0.2, s * 0.12);
  ctx.fillRect(-s * 0.1, s * 0.22, s * 0.2, s * 0.12);

  // Long C-10 canister sniper rifle
  ctx.fillStyle = '#1c2028';
  ctx.fillRect(s * 0.08 - rec, s * 0.1, s * 0.66, s * 0.1);
  ctx.fillStyle = '#d478ff';
  ctx.fillRect(s * 0.44 - rec, s * 0.12, s * 0.24, s * 0.04);

  // Hooded sniper helm + glowing violet-red goggles
  ctx.fillStyle = '#232833';
  ctx.beginPath();
  ctx.arc(s * 0.04, 0, s * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e066ff';
  ctx.fillRect(s * 0.13, -s * 0.09, s * 0.08, s * 0.18);
}

/** Draw Raven (flying surveillance drone with spinning radar dish & thruster glow). */
function drawRaven(
  ctx: CanvasRenderingContext2D,
  s: number,
  u: MissionUnit,
  pal: Palette,
  time: number,
): void {
  // Twin swept dark-steel wings
  ctx.fillStyle = '#4c5764';
  drawPolygon(ctx, [
    [s * 0.56, 0],
    [s * 0.08, -s * 0.68],
    [-s * 0.42, -s * 0.52],
    [-s * 0.24, -s * 0.18],
    [-s * 0.52, 0],
    [-s * 0.24, s * 0.18],
    [-s * 0.42, s * 0.52],
    [s * 0.08, s * 0.68],
  ]);
  ctx.fill();
  ctx.strokeStyle = '#0d1218';
  ctx.lineWidth = Math.max(1.2, s * 0.045);
  ctx.stroke();

  // Team wing pods
  ctx.fillStyle = pal.main;
  ctx.fillRect(-s * 0.2, -s * 0.5, s * 0.28, s * 0.18);
  ctx.fillRect(-s * 0.2, s * 0.32, s * 0.28, s * 0.18);

  // Rotating sensor radar dish (freezes if Mind-Blast stunned!)
  const spin = u.stunTimer > 0 ? 0.5 : time * 4.2 + u.id;
  ctx.save();
  ctx.rotate(spin);
  ctx.fillStyle = '#2b333d';
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = u.stunTimer > 0 ? '#c86bff' : '#ff6658';
  ctx.lineWidth = Math.max(1.5, s * 0.06);
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.18, -0.7, 0.7);
  ctx.stroke();
  ctx.restore();
}

/** Draw Missile Turret (bolted pedestal + continuously rotating radar dish & twin missile pods). */
function drawTurret(
  ctx: CanvasRenderingContext2D,
  s: number,
  u: MissionUnit,
  pal: Palette,
  time: number,
): void {
  // Heavy bolted octagonal foundation
  ctx.fillStyle = '#38424d';
  roundRect(ctx, -s * 0.58, -s * 0.58, s * 1.16, s * 1.16, s * 0.24);
  ctx.fill();
  ctx.strokeStyle = '#0e1318';
  ctx.lineWidth = Math.max(1.5, s * 0.045);
  ctx.stroke();

  ctx.fillStyle = pal.dark;
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.42, 0, Math.PI * 2);
  ctx.fill();

  // Rotating upper turret head (stops spinning when stunned by Mind Blast!)
  const spin = u.stunTimer > 0 ? 0.4 : time * 2.1 + u.id;
  ctx.save();
  ctx.rotate(spin);
  // Twin missile launcher pods
  ctx.fillStyle = '#5e6b78';
  roundRect(ctx, -s * 0.34, -s * 0.48, s * 0.68, s * 0.22, s * 0.06);
  ctx.fill();
  ctx.stroke();
  roundRect(ctx, -s * 0.34, s * 0.26, s * 0.68, s * 0.22, s * 0.06);
  ctx.fill();
  ctx.stroke();
  // Red missile tips
  ctx.fillStyle = pal.light;
  ctx.fillRect(s * 0.26, -s * 0.44, s * 0.1, s * 0.14);
  ctx.fillRect(s * 0.26, s * 0.3, s * 0.1, s * 0.14);
  // Central rotating radar dish
  ctx.fillStyle = '#8fa0b2';
  ctx.fillRect(-s * 0.14, -s * 0.24, s * 0.28, s * 0.48);
  ctx.fillStyle = u.stunTimer > 0 ? '#c86bff' : '#ff4d42';
  ctx.beginPath();
  ctx.arc(s * 0.08, 0, s * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Draw Bunker (heavy octagonal armored pillbox with recessed glowing gun ports). */
function drawBunker(ctx: CanvasRenderingContext2D, s: number, u: MissionUnit, pal: Palette): void {
  const firing = recoilPulse(u) > 0.25;
  const r = s * 0.72;
  const pts: [number, number][] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  ctx.fillStyle = '#4e5966';
  drawPolygon(ctx, pts);
  ctx.fill();
  ctx.strokeStyle = '#0d1218';
  ctx.lineWidth = Math.max(1.6, s * 0.05);
  ctx.stroke();

  // Recessed dark firing slits around the perimeter
  ctx.strokeStyle = firing ? '#ffb84d' : '#161b22';
  ctx.lineWidth = Math.max(2, s * 0.09);
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.46, 0, Math.PI * 2);
  ctx.stroke();

  // Raised armored roof cap & team armor bands
  ctx.fillStyle = '#687686';
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.38, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#11161e';
  ctx.lineWidth = Math.max(1.2, s * 0.04);
  ctx.stroke();

  ctx.fillStyle = pal.main;
  ctx.fillRect(-s * 0.24, -s * 0.1, s * 0.48, s * 0.2);
  ctx.fillRect(-s * 0.1, -s * 0.24, s * 0.2, s * 0.48);
}

/** Draw Factory (industrial foundry w/ glowing molten bay skylight & dual smokestacks). */
function drawFactory(ctx: CanvasRenderingContext2D, s: number, pal: Palette, time: number): void {
  ctx.fillStyle = '#404a56';
  roundRect(ctx, -s * 0.86, -s * 0.76, s * 1.72, s * 1.52, s * 0.16);
  ctx.fill();
  ctx.strokeStyle = '#0c1015';
  ctx.lineWidth = Math.max(1.8, s * 0.04);
  ctx.stroke();

  // Heavy industrial roof wing & team trim
  ctx.fillStyle = '#5a6674';
  ctx.fillRect(-s * 0.76, -s * 0.66, s * 0.96, s * 1.32);
  ctx.fillStyle = pal.main;
  ctx.fillRect(-s * 0.72, -s * 0.58, s * 0.22, s * 1.16);

  // Glowing molten assembly furnace bay
  const glow = 0.7 + 0.3 * Math.sin(time * 3.5);
  ctx.fillStyle = `rgba(255, ${Math.round(125 + glow * 45)}, 35, 0.9)`;
  ctx.fillRect(s * 0.28, -s * 0.48, s * 0.44, s * 0.96);
  ctx.strokeStyle = '#1d232b';
  ctx.lineWidth = Math.max(1.5, s * 0.04);
  for (let gy = -0.32; gy <= 0.36; gy += 0.22) {
    ctx.beginPath();
    ctx.moveTo(s * 0.28, s * gy);
    ctx.lineTo(s * 0.72, s * gy);
    ctx.stroke();
  }

  // Twin dark smokestacks
  ctx.fillStyle = '#20262e';
  ctx.beginPath();
  ctx.arc(-s * 0.24, -s * 0.34, s * 0.16, 0, Math.PI * 2);
  ctx.arc(-s * 0.24, s * 0.34, s * 0.16, 0, Math.PI * 2);
  ctx.fill();
}

/** Draw Starport (illuminated orbital landing pad + glowing cyan chevrons + beacon tower). */
function drawStarport(ctx: CanvasRenderingContext2D, s: number, pal: Palette, time: number): void {
  ctx.fillStyle = '#38434f';
  roundRect(ctx, -s * 0.86, -s * 0.78, s * 1.72, s * 1.56, s * 0.18);
  ctx.fill();
  ctx.strokeStyle = '#0c1016';
  ctx.lineWidth = Math.max(1.8, s * 0.04);
  ctx.stroke();

  // Dark flight deck pad
  ctx.fillStyle = '#1e2630';
  roundRect(ctx, -s * 0.58, -s * 0.56, s * 1.16, s * 1.12, s * 0.12);
  ctx.fill();

  // Illuminated landing pad circle & crosshairs
  const blink = 0.55 + 0.45 * Math.sin(time * 4.5);
  ctx.strokeStyle = `rgba(90, 220, 255, ${blink})`;
  ctx.lineWidth = Math.max(1.5, s * 0.045);
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.38, 0, Math.PI * 2);
  ctx.stroke();

  // Control gantry tower & team markings
  ctx.fillStyle = pal.main;
  ctx.fillRect(-s * 0.78, -s * 0.46, s * 0.18, s * 0.92);
  ctx.fillRect(s * 0.6, -s * 0.46, s * 0.18, s * 0.92);
  ctx.fillStyle = '#ff5247';
  ctx.beginPath();
  ctx.arc(-s * 0.69, -s * 0.58, s * 0.09, 0, Math.PI * 2);
  ctx.fill();
}

/** Draw Command Center / Main Prison Base HQ (monumental multi-tiered fortress hub). */
function drawCommandCenter(
  ctx: CanvasRenderingContext2D,
  s: number,
  pal: Palette,
  time: number,
): void {
  const r = s * 0.96;
  const pts: [number, number][] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  const hqGrad = ctx.createLinearGradient(-r, -r, r, r);
  hqGrad.addColorStop(0, '#728294');
  hqGrad.addColorStop(0.5, '#475361');
  hqGrad.addColorStop(1, '#262e38');
  ctx.fillStyle = hqGrad;
  drawPolygon(ctx, pts);
  ctx.fill();
  ctx.strokeStyle = '#0b0f14';
  ctx.lineWidth = Math.max(2, s * 0.04);
  ctx.stroke();

  // Armored corner buttresses (team-colored)
  ctx.fillStyle = pal.main;
  for (const [bx, by] of [
    [-0.58, -0.58],
    [0.24, -0.58],
    [-0.58, 0.24],
    [0.24, 0.24],
  ] as const) {
    roundRect(ctx, s * bx, s * by, s * 0.34, s * 0.34, s * 0.06);
    ctx.fill();
    ctx.stroke();
  }

  // Upper command deck octagon
  ctx.fillStyle = '#647384';
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.54, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Pulsing central reactor core
  const pulse = 0.7 + 0.3 * Math.sin(time * 3.0);
  ctx.fillStyle = pal.glow;
  ctx.globalAlpha = pulse;
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Rotating top comm radar arm
  ctx.save();
  ctx.rotate(time * 1.4);
  ctx.strokeStyle = '#dce8f5';
  ctx.lineWidth = Math.max(1.5, s * 0.05);
  ctx.beginPath();
  ctx.moveTo(-s * 0.34, 0);
  ctx.lineTo(s * 0.34, 0);
  ctx.stroke();
  ctx.restore();
}

/** Draw crisp SC2-style segmented health & shield bar above a unit/structure. */
function drawHealthBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  u: MissionUnit,
): void {
  const w = Math.max(18, Math.round(width));
  const h = u.isStructure ? 5 : 4;
  const left = Math.round(x - w / 2);
  const top = Math.round(y);
  const ratio = Math.max(0, Math.min(1, u.hp / Math.max(1, u.maxHp)));

  // Dark frame
  ctx.fillStyle = 'rgba(6, 10, 16, 0.85)';
  ctx.fillRect(left - 1, top - 1, w + 2, h + 2);
  ctx.fillStyle = '#20262f';
  ctx.fillRect(left, top, w, h);

  // Health color: cyan for Hero, vivid green->yellow->red for allies, crisp red/orange for enemies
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

  // Subtle SC2-style segment dividers on larger bars
  if (w >= 28) {
    const segs = u.isStructure ? 8 : 5;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    for (let i = 1; i < segs; i++) {
      ctx.fillRect(Math.round(left + (w * i) / segs), top, 1, h);
    }
  }

  // Active Psi Shield bar right above HP
  if (u.shield > 0 && u.maxShield > 0) {
    const sRatio = Math.max(0, Math.min(1, u.shield / u.maxShield));
    ctx.fillStyle = 'rgba(6, 10, 16, 0.85)';
    ctx.fillRect(left - 1, top - 5, w + 2, 4);
    ctx.fillStyle = '#70e8ff';
    ctx.fillRect(left, top - 4, Math.round(w * sRatio), 2);
  }
}

/**
 * Draw a single HD animated unit or structure onto the native-HD canvas context.
 */
export function drawHdUnit(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  mission: MissionState,
  u: MissionUnit,
  hitFlash: number,
): void {
  const def = MISSION_UNIT_DEFS[u.kind];
  const p = vp.worldToScreen(u.x, u.y);
  // Cull offscreen units with generous margin
  const margin = vp.tileSize * 2.5;
  if (
    p.x < -margin ||
    p.x > vp.screenWidth + margin ||
    p.y < -margin ||
    p.y > vp.screenHeight + margin
  ) {
    return;
  }

  const ts = vp.tileSize;
  const s = Math.max(10, def.radius * ts * (u.isHero ? 2.15 : u.isStructure ? 1.5 : 1.75));
  const pal = u.isHero ? TEAM_PALETTE.hero : TEAM_PALETTE[u.side];
  const time = mission.time;
  const cloakedHero = u.isHero && !mission.hero.detected;

  // --- 1. Tosh unmistakable tactical ground beacon ring & move target ---
  if (u.isHero) {
    if (u.moveGoal) {
      const g = vp.worldToScreen(u.moveGoal.x, u.moveGoal.y);
      const pulse = 5 + Math.sin(time * 8) * 1.5;
      ctx.strokeStyle = 'rgba(82, 255, 255, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(g.x, g.y, pulse, 0, Math.PI * 2);
      ctx.stroke();
    }

    const ringR = s * 0.92;
    const ringCol = mission.hero.detected ? '#ff4444' : '#52ffff';
    ctx.save();
    ctx.fillStyle = mission.hero.detected ? 'rgba(255, 68, 68, 0.22)' : 'rgba(82, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, ringR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ringCol;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, ringR, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating 4-point tactical reticle ticks
    const rot = time * 1.8;
    for (let k = 0; k < 4; k++) {
      const a = rot + (k * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(a) * (ringR + 1), p.y + Math.sin(a) * (ringR + 1));
      ctx.lineTo(p.x + Math.cos(a) * (ringR + 6), p.y + Math.sin(a) * (ringR + 6));
      ctx.stroke();
    }
    ctx.restore();
  }

  // --- 2. Ground drop shadow (extra offset for airborne Battlecruisers & Ravens!) ---
  const airLift = u.isAir ? ts * (u.kind === 'battlecruiser' ? 0.55 : 0.38) : 0;
  const hoverBob = u.isAir ? Math.sin(time * 3.2 + u.id) * 2.5 : 0;
  ctx.save();
  ctx.fillStyle = u.isAir ? 'rgba(0, 0, 0, 0.34)' : 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.ellipse(
    p.x + (u.isAir ? airLift * 0.65 : s * 0.12),
    p.y + (u.isAir ? airLift * 0.85 : s * 0.14),
    s * (u.isStructure ? 0.88 : 0.6),
    s * (u.isStructure ? 0.72 : 0.44),
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.restore();

  // --- 3. Unit / Structure body rotated to exact heading ---
  ctx.save();
  ctx.translate(p.x, p.y - airLift * 0.45 + hoverBob);
  if (cloakedHero) ctx.globalAlpha = 0.54;
  if (!u.isStructure) ctx.rotate(u.heading);

  switch (u.kind) {
    case 'hero':
      drawTosh(ctx, s, u, time, cloakedHero);
      break;
    case 'marine':
      drawMarine(ctx, s, u, pal);
      break;
    case 'marauder':
      drawMarauder(ctx, s, u, pal);
      break;
    case 'medic':
      drawMedic(ctx, s, u, pal);
      break;
    case 'scv':
      drawScv(ctx, s, u, pal);
      break;
    case 'hellion':
      drawHellion(ctx, s, u, pal);
      break;
    case 'diamondback':
      drawDiamondback(ctx, s, u, pal, time);
      break;
    case 'siege_tank':
      drawSiegeTank(ctx, s, u, pal);
      break;
    case 'thor':
      drawThor(ctx, s, u, pal);
      break;
    case 'battlecruiser':
      drawBattlecruiser(ctx, s, u, pal, time);
      break;
    case 'ghost':
      drawGhost(ctx, s, u, pal);
      break;
    case 'raven':
      drawRaven(ctx, s, u, pal, time);
      break;
    case 'turret':
      drawTurret(ctx, s, u, pal, time);
      break;
    case 'bunker':
      drawBunker(ctx, s, u, pal);
      break;
    case 'factory':
      drawFactory(ctx, s, pal, time);
      break;
    case 'starport':
      drawStarport(ctx, s, pal, time);
      break;
    case 'prison_hq':
    case 'ally_hq':
      drawCommandCenter(ctx, s, pal, time);
      break;
  }

  // Crisp additive hit-flash overlay when recently damaged
  if (hitFlash > 0) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255, 240, 210, ${Math.min(0.6, hitFlash * 0.7)})`;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.58, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // --- 4. Active Psi Shield Rotating Hexagonal Energy Dome on Tosh! ---
  if (u.isHero && u.shield > 0) {
    const domeR = s * 1.05;
    ctx.save();
    ctx.translate(p.x, p.y);
    const domeGrad = ctx.createRadialGradient(
      -domeR * 0.25,
      -domeR * 0.25,
      domeR * 0.1,
      0,
      0,
      domeR,
    );
    domeGrad.addColorStop(0, 'rgba(180, 245, 255, 0.34)');
    domeGrad.addColorStop(0.65, 'rgba(70, 200, 255, 0.18)');
    domeGrad.addColorStop(1, 'rgba(90, 235, 255, 0.58)');
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.arc(0, 0, domeR, 0, Math.PI * 2);
    ctx.fill();

    // Rotating hexagonal forcefield ribs
    ctx.rotate(time * 0.9);
    ctx.strokeStyle = 'rgba(145, 245, 255, 0.75)';
    ctx.lineWidth = 1.5;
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
    ctx.save();
    ctx.translate(p.x, p.y - airLift * 0.45);
    ctx.strokeStyle = '#e08aff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = time * 5.5 + (i * Math.PI * 2) / 3;
      const r = s * 0.78;
      ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.lineTo(Math.cos(a + 0.55) * (r * 0.82), Math.sin(a + 0.55) * (r * 0.82));
    }
    ctx.stroke();
    ctx.restore();
  }

  // --- 6. Segmented Health & Shield Bars ---
  if (u.isHero || u.isStructure || u.hp < u.maxHp || u.shield > 0) {
    const barW = u.isStructure ? s * 1.45 : u.isHero ? s * 1.25 : s * 0.95;
    const barY = p.y - airLift * 0.45 - s * (u.isStructure ? 1.05 : 0.85);
    drawHealthBar(ctx, p.x, barY, barW, u);
  }
}
