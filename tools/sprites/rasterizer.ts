/**
 * Pure-TypeScript CPU 3D scanline Z-buffer rasterizer. `renderPixelFrame` bakes
 * hard-edged retro pixel art; `renderFrame` bakes the earlier style, with 2x2 SSAA,
 * StarCraft 1 60-degree orthographic camera, cartoon cel-shading, thick
 * outer ink outlines + interior crease lines, crisp ground shadows, and a
 * separate team-color mask output.
 */
import {
  type Mat4,
  matIdentity,
  matMul,
  matRotY,
  norm3,
  transformNormal,
  transformPoint,
  v3,
} from './math';
import type { Material, SceneNode, Triangle } from './mesh';

/** StarCraft 1 camera elevation: 60° above the ground plane (30° from vertical). */
const ELEV_RAD = (60 * Math.PI) / 180;
const SIN_E = Math.sin(ELEV_RAD);
const COS_E = Math.cos(ELEV_RAD);

/** Upper-left-front directional key light. */
const KEY_LIGHT = norm3(v3(-0.32, 0.86, 0.39));
/** View direction toward the camera. */
const VIEW_DIR = norm3(v3(0, SIN_E, COS_E));
/** Half-vector for cel specular pop. */
const HALF_VEC = norm3(
  v3(KEY_LIGHT.x + VIEW_DIR.x, KEY_LIGHT.y + VIEW_DIR.y, KEY_LIGHT.z + VIEW_DIR.z),
);

/** Crisp ground-shadow projection shear `(dx/dy, dz/dy)`. */
const SHADOW_SHEAR_X = 0.24;
const SHADOW_SHEAR_Z = 0.16;
const SHADOW_ALPHA = 0.32;

/** Rich dark ink color for cartoon outlines & creases (`#141820`). */
const INK_R = 0.08;
const INK_G = 0.095;
const INK_B = 0.125;

/** Outer outline radius in 2x SSAA pixels (`8` -> ~4px thick bold cartoon border at 128px). */
const OUTLINE_RADIUS_SS = 8;

export interface RenderOptions {
  /** Output frame width & height in pixels (rendered internally at 2x SSAA). */
  readonly size: number;
  /** World units per output pixel (higher = zoomed in). */
  readonly pixelsPerUnit: number;
  /** World-space pivot vertical offset in output pixels (fraction from top, e.g. 0.64). */
  readonly pivotYFrac?: number;
  /** Clockwise direction index `0..16` (0 = North, 8 = East, 16 = South). */
  readonly direction: number;
}

export interface RenderedFrame {
  readonly width: number;
  readonly height: number;
  /** Pre-rendered RGBA pixels (`width * height * 4`). */
  readonly rgba: Uint8ClampedArray;
  /** Team-color mask RGBA (`width * height * 4`; alpha = team-color coverage). */
  readonly mask: Uint8ClampedArray;
}

interface WorldTri {
  readonly ax: number;
  readonly ay: number;
  readonly az: number;
  readonly bx: number;
  readonly by: number;
  readonly bz: number;
  readonly cx: number;
  readonly cy: number;
  readonly cz: number;
  readonly nax: number;
  readonly nay: number;
  readonly naz: number;
  readonly nbx: number;
  readonly nby: number;
  readonly nbz: number;
  readonly ncx: number;
  readonly ncy: number;
  readonly ncz: number;
  readonly material: Material;
}

const MAX_NODES = 2048;

function collectTriangles(root: SceneNode, rootTransform: Mat4): WorldTri[] {
  const out: WorldTri[] = [];
  const stack: { node: SceneNode; world: Mat4 }[] = [{ node: root, world: rootTransform }];
  let visited = 0;

  for (let s = 0; s < stack.length; s++) {
    if (++visited > MAX_NODES) {
      throw new Error(`Scene graph exceeded ${MAX_NODES} nodes`);
    }
    const item = stack[s];
    if (!item) continue;
    const world = matMul(item.world, item.node.transform);
    if (item.node.mesh) {
      for (const t of item.node.mesh.triangles) {
        out.push(transformTri(t, world));
      }
    }
    if (item.node.children) {
      for (const child of item.node.children) {
        stack.push({ node: child, world });
      }
    }
  }
  return out;
}

function transformTri(t: Triangle, m: Mat4): WorldTri {
  const a = transformPoint(m, t.a.pos);
  const b = transformPoint(m, t.b.pos);
  const c = transformPoint(m, t.c.pos);
  const na = transformNormal(m, t.a.normal);
  const nb = transformNormal(m, t.b.normal);
  const nc = transformNormal(m, t.c.normal);
  return {
    ax: a.x,
    ay: a.y,
    az: a.z,
    bx: b.x,
    by: b.y,
    bz: b.z,
    cx: c.x,
    cy: c.y,
    cz: c.z,
    nax: na.x,
    nay: na.y,
    naz: na.z,
    nbx: nb.x,
    nby: nb.y,
    nbz: nb.z,
    ncx: nc.x,
    ncy: nc.y,
    ncz: nc.z,
    material: t.material,
  };
}

/** Project a world-space point into supersampled screen coordinates + camera depth. */
const project = (
  x: number,
  y: number,
  z: number,
  cx: number,
  cy: number,
  scale: number,
): { sx: number; sy: number; depth: number } => ({
  sx: cx + x * scale,
  sy: cy - (y * COS_E - z * SIN_E) * scale,
  depth: y * SIN_E + z * COS_E,
});

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

/** 3-band cartoon cel shading with punchy specular pop and cool shadow tint. */
function shadeToon(
  nx: number,
  ny: number,
  nz: number,
  material: Material,
): [number, number, number] {
  const len = Math.hypot(nx, ny, nz) || 1;
  const x = nx / len;
  const y = ny / len;
  const z = nz / len;

  const emissive = material.emissive ?? 0;
  const [br, bg, bb] = material.color;

  // Fully emissive VFX (muzzle flashes, orbital beam) stay bright & flat-cel.
  if (emissive >= 0.9) {
    return [clamp01(br * 1.15), clamp01(bg * 1.15), clamp01(bb * 1.15)];
  }

  const ndl = Math.max(0, x * KEY_LIGHT.x + y * KEY_LIGHT.y + z * KEY_LIGHT.z);
  const ndv = Math.max(0, x * VIEW_DIR.x + y * VIEW_DIR.y + z * VIEW_DIR.z);
  const ndh = Math.max(0, x * HALF_VEC.x + y * HALF_VEC.y + z * HALF_VEC.z);

  // 3-step toon ramp (shadow 0.56 -> midtone 0.92 -> bright lit 1.16) with tight transitions.
  const midBand = smoothstep(0.22, 0.28, ndl);
  const litBand = smoothstep(0.64, 0.7, ndl);
  const shade = 0.56 + midBand * 0.36 + litBand * 0.24;

  // Cool shadow tint so shaded areas feel rich rather than muddy.
  const shadowMix = 1 - midBand;
  const tintR = 1 - shadowMix * 0.1;
  const tintG = 1 - shadowMix * 0.04;
  const tintB = 1 + shadowMix * 0.12;

  // Hard cartoon specular highlight pop.
  const shininess = material.shininess ?? 24;
  const specRaw = ndl > 0.25 ? Math.pow(ndh, shininess) * (material.specular ?? 0.35) : 0;
  const specPop = specRaw > 0.22 ? 0.24 : 0;

  // Subtle bright cartoon rim on top/side silhouette edges.
  const rim = ndv < 0.34 && y > -0.1 ? 0.14 : 0;

  // Slight saturation boost for non-team materials.
  const satBoost = material.teamColor ? 1.0 : 1.12;
  const avg = (br + bg + bb) / 3;
  const sr = clamp01(avg + (br - avg) * satBoost);
  const sg = clamp01(avg + (bg - avg) * satBoost);
  const sb = clamp01(avg + (bb - avg) * satBoost);

  const r = clamp01(sr * (shade * tintR + emissive) + specPop + rim * 0.85);
  const g = clamp01(sg * (shade * tintG + emissive) + specPop + rim * 0.92);
  const b = clamp01(sb * (shade * tintB + emissive) + specPop + rim);
  return [r, g, b];
}

/**
 * Render a `SceneNode` at a given StarCraft 1 direction (`0..16`) in cartoon
 * cel-shaded style with thick ink outlines, interior creases, and ground shadows.
 */
export function renderFrame(root: SceneNode, opts: RenderOptions): RenderedFrame {
  const SS = 2;
  const outSize = opts.size;
  const ssSize = outSize * SS;
  const scale = opts.pixelsPerUnit * SS;
  const cx = ssSize * 0.5;
  const cy = ssSize * (opts.pivotYFrac ?? 0.64);

  const cwAngle = (opts.direction / 32) * Math.PI * 2;
  const rotMat = opts.direction === 0 ? matIdentity() : matRotY(-cwAngle);
  const tris = collectTriangles(root, rotMat);

  const totalPx = ssSize * ssSize;
  const ssRgba = new Float32Array(totalPx * 4);
  const ssMask = new Float32Array(totalPx);
  const zbuf = new Float32Array(totalPx);
  const nbuf = new Float32Array(totalPx * 3);
  /** 0 = empty/shadow, 1 = solid geometry (gets outline), 2 = un-outlined VFX (muzzle/beam). */
  const solidBuf = new Uint8Array(totalPx);
  zbuf.fill(-1e9);

  // Pass 1: Ground shadows (projected onto y = 0).
  const shadowBuf = new Uint8Array(totalPx);
  for (const t of tris) {
    if (t.material.castShadow === false) continue;
    const pa = project(
      t.ax + Math.max(0, t.ay) * SHADOW_SHEAR_X,
      0,
      t.az + Math.max(0, t.ay) * SHADOW_SHEAR_Z,
      cx,
      cy,
      scale,
    );
    const pb = project(
      t.bx + Math.max(0, t.by) * SHADOW_SHEAR_X,
      0,
      t.bz + Math.max(0, t.by) * SHADOW_SHEAR_Z,
      cx,
      cy,
      scale,
    );
    const pc = project(
      t.cx + Math.max(0, t.cy) * SHADOW_SHEAR_X,
      0,
      t.cz + Math.max(0, t.cy) * SHADOW_SHEAR_Z,
      cx,
      cy,
      scale,
    );
    rasterShadowTri(pa.sx, pa.sy, pb.sx, pb.sy, pc.sx, pc.sy, ssSize, shadowBuf);
  }
  for (let i = 0; i < totalPx; i++) {
    if (shadowBuf[i]) {
      const o = i * 4;
      ssRgba[o] = 0.04;
      ssRgba[o + 1] = 0.06;
      ssRgba[o + 2] = 0.08;
      ssRgba[o + 3] = SHADOW_ALPHA;
    }
  }

  // Pass 2: Cel-shaded 3D geometry with Z-buffer & normal buffer.
  let solidMinX = ssSize;
  let solidMaxX = -1;
  let solidMinY = ssSize;
  let solidMaxY = -1;

  for (const t of tris) {
    const pa = project(t.ax, t.ay, t.az, cx, cy, scale);
    const pb = project(t.bx, t.by, t.bz, cx, cy, scale);
    const pc = project(t.cx, t.cy, t.cz, cx, cy, scale);

    const area = (pb.sx - pa.sx) * (pc.sy - pa.sy) - (pb.sy - pa.sy) * (pc.sx - pa.sx);
    if (Math.abs(area) < 1e-4) continue;
    const invArea = 1 / area;

    const minX = Math.max(0, Math.floor(Math.min(pa.sx, pb.sx, pc.sx)));
    const maxX = Math.min(ssSize - 1, Math.ceil(Math.max(pa.sx, pb.sx, pc.sx)));
    const minY = Math.max(0, Math.floor(Math.min(pa.sy, pb.sy, pc.sy)));
    const maxY = Math.min(ssSize - 1, Math.ceil(Math.max(pa.sy, pb.sy, pc.sy)));

    const isTeam = t.material.teamColor === true;
    const isVfx = t.material.castShadow === false && (t.material.emissive ?? 0) >= 0.85;

    for (let py = minY; py <= maxY; py++) {
      const sy = py + 0.5;
      for (let px = minX; px <= maxX; px++) {
        const sx = px + 0.5;
        const w0 = ((pb.sx - sx) * (pc.sy - sy) - (pb.sy - sy) * (pc.sx - sx)) * invArea;
        const w1 = ((pc.sx - sx) * (pa.sy - sy) - (pc.sy - sy) * (pa.sx - sx)) * invArea;
        const w2 = 1 - w0 - w1;
        if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;

        const depth = w0 * pa.depth + w1 * pb.depth + w2 * pc.depth;
        const idx = py * ssSize + px;
        if (depth <= (zbuf[idx] ?? -1e9)) continue;
        zbuf[idx] = depth;

        const nx = w0 * t.nax + w1 * t.nbx + w2 * t.ncx;
        const ny = w0 * t.nay + w1 * t.nby + w2 * t.ncy;
        const nz = w0 * t.naz + w1 * t.nbz + w2 * t.ncz;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        const no = idx * 3;
        nbuf[no] = nx / nLen;
        nbuf[no + 1] = ny / nLen;
        nbuf[no + 2] = nz / nLen;

        const [r, g, b] = shadeToon(nx, ny, nz, t.material);
        const o = idx * 4;
        ssRgba[o] = r;
        ssRgba[o + 1] = g;
        ssRgba[o + 2] = b;
        ssRgba[o + 3] = 1;
        ssMask[idx] = isTeam ? 1 : 0;
        solidBuf[idx] = isVfx ? 2 : 1;
        if (!isVfx) {
          if (px < solidMinX) solidMinX = px;
          if (px > solidMaxX) solidMaxX = px;
          if (py < solidMinY) solidMinY = py;
          if (py > solidMaxY) solidMaxY = py;
        }
      }
    }
  }

  // Pass 3: Bold cartoon outer silhouette outline + doubled interior crease lines.
  const inkAlpha = new Float32Array(totalPx);
  const r2 = OUTLINE_RADIUS_SS * OUTLINE_RADIUS_SS;
  const depthEdgeThresh = 0.22;
  const creaseOffsets = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [2, 0],
    [-2, 0],
    [0, 2],
    [0, -2],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ] as const;

  const scanMinY = Math.max(0, solidMinY - OUTLINE_RADIUS_SS);
  const scanMaxY = Math.min(ssSize - 1, solidMaxY + OUTLINE_RADIUS_SS);
  const scanMinX = Math.max(0, solidMinX - OUTLINE_RADIUS_SS);
  const scanMaxX = Math.min(ssSize - 1, solidMaxX + OUTLINE_RADIUS_SS);

  for (let y = scanMinY; y <= scanMaxY; y++) {
    for (let x = scanMinX; x <= scanMaxX; x++) {
      const idx = y * ssSize + x;
      const kind = solidBuf[idx] ?? 0;

      if (kind === 0) {
        // Empty or shadow pixel: check circular neighborhood for solid geometry -> thick outer ink.
        let hit = false;
        const y0 = Math.max(solidMinY, y - OUTLINE_RADIUS_SS);
        const y1 = Math.min(solidMaxY, y + OUTLINE_RADIUS_SS);
        const x0 = Math.max(solidMinX, x - OUTLINE_RADIUS_SS);
        const x1 = Math.min(solidMaxX, x + OUTLINE_RADIUS_SS);
        for (let ny = y0; ny <= y1 && !hit; ny++) {
          const dy = ny - y;
          const dy2 = dy * dy;
          const rowOff = ny * ssSize;
          for (let nx = x0; nx <= x1; nx++) {
            const dx = nx - x;
            if (dx * dx + dy2 <= r2 && solidBuf[rowOff + nx] === 1) {
              hit = true;
              break;
            }
          }
        }
        if (hit) inkAlpha[idx] = 1;
      } else if (kind === 1) {
        // Solid geometry: detect interior depth jumps or sharp normal creases (2px radius).
        const zc = zbuf[idx] ?? 0;
        const no = idx * 3;
        const ncx = nbuf[no] ?? 0;
        const ncy = nbuf[no + 1] ?? 1;
        const ncz = nbuf[no + 2] ?? 0;

        let crease = 0;
        for (const [dx, dy] of creaseOffsets) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= ssSize || ny >= ssSize) continue;
          const nIdx = ny * ssSize + nx;
          if (solidBuf[nIdx] !== 1) continue;
          const dz = (zbuf[nIdx] ?? 0) - zc;
          if (dz > depthEdgeThresh) {
            crease = Math.max(crease, 0.88);
          } else {
            const nno = nIdx * 3;
            const ndot =
              ncx * (nbuf[nno] ?? 0) + ncy * (nbuf[nno + 1] ?? 1) + ncz * (nbuf[nno + 2] ?? 0);
            if (ndot < 0.45) {
              crease = Math.max(crease, 0.72);
            }
          }
        }
        if (crease > 0) inkAlpha[idx] = crease;
      }
    }
  }

  // Apply ink pass onto supersampled RGBA (and clear team mask on full outlines).
  for (let i = 0; i < totalPx; i++) {
    const k = inkAlpha[i] ?? 0;
    if (k <= 0) continue;
    const o = i * 4;
    if (solidBuf[i] === 0) {
      ssRgba[o] = INK_R;
      ssRgba[o + 1] = INK_G;
      ssRgba[o + 2] = INK_B;
      ssRgba[o + 3] = 1;
      ssMask[i] = 0;
    } else {
      ssRgba[o] = (ssRgba[o] ?? 0) * (1 - k) + INK_R * k;
      ssRgba[o + 1] = (ssRgba[o + 1] ?? 0) * (1 - k) + INK_G * k;
      ssRgba[o + 2] = (ssRgba[o + 2] ?? 0) * (1 - k) + INK_B * k;
      ssMask[i] = (ssMask[i] ?? 0) * (1 - k);
    }
  }

  // Pass 4: 2x2 box-filter downsample (premultiplied-alpha aware) for smooth cartoon anti-aliasing.
  const rgba = new Uint8ClampedArray(outSize * outSize * 4);
  const mask = new Uint8ClampedArray(outSize * outSize * 4);
  for (let y = 0; y < outSize; y++) {
    for (let x = 0; x < outSize; x++) {
      let pr = 0;
      let pg = 0;
      let pb = 0;
      let aSum = 0;
      let mSum = 0;
      for (let dy = 0; dy < SS; dy++) {
        for (let dx = 0; dx < SS; dx++) {
          const si = (y * SS + dy) * ssSize + (x * SS + dx);
          const so = si * 4;
          const a = ssRgba[so + 3] ?? 0;
          pr += (ssRgba[so] ?? 0) * a;
          pg += (ssRgba[so + 1] ?? 0) * a;
          pb += (ssRgba[so + 2] ?? 0) * a;
          aSum += a;
          mSum += ssMask[si] ?? 0;
        }
      }
      const di = (y * outSize + x) * 4;
      const aOut = aSum / (SS * SS);
      if (aSum > 1e-6) {
        rgba[di] = Math.round(clamp01(pr / aSum) * 255);
        rgba[di + 1] = Math.round(clamp01(pg / aSum) * 255);
        rgba[di + 2] = Math.round(clamp01(pb / aSum) * 255);
        rgba[di + 3] = Math.round(clamp01(aOut) * 255);
      }
      const mOut = mSum / (SS * SS);
      if (mOut > 0) {
        mask[di] = 255;
        mask[di + 1] = 255;
        mask[di + 2] = 255;
        mask[di + 3] = Math.round(clamp01(mOut) * 255);
      }
    }
  }

  return { width: outSize, height: outSize, rgba, mask };
}

/** Pixel style: samples per output pixel along each axis. */
const PIXEL_SS = 4;
/** Pixel style: share of an output pixel's samples that must be solid for it to be drawn. */
const PIXEL_COVERAGE = 0.375;
/** Pixel style: brightness of each light step, darkest to lightest. */
const PIXEL_LEVELS = [0.46, 0.64, 0.82, 1.0, 1.18] as const;
const TOP_LEVEL = PIXEL_LEVELS.length - 1;

/** Which light step (`0..4`) a surface with this normal falls in. */
function lightLevel(nx: number, ny: number, nz: number, material: Material): number {
  if ((material.emissive ?? 0) >= 0.9) return TOP_LEVEL;
  const len = Math.hypot(nx, ny, nz) || 1;
  const x = nx / len;
  const y = ny / len;
  const z = nz / len;
  const ndl = Math.max(0, x * KEY_LIGHT.x + y * KEY_LIGHT.y + z * KEY_LIGHT.z);
  const ndh = Math.max(0, x * HALF_VEC.x + y * HALF_VEC.y + z * HALF_VEC.z);
  const spec =
    ndl > 0.25 ? Math.pow(ndh, material.shininess ?? 24) * (material.specular ?? 0.35) : 0;
  if (spec > 0.22) return TOP_LEVEL;
  const level = ndl < 0.15 ? 0 : ndl < 0.4 ? 1 : ndl < 0.65 ? 2 : 3;
  return Math.min(TOP_LEVEL, level + Math.round((material.emissive ?? 0) * 2));
}

function hash3(x: number, y: number, z: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function vnoise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);
  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);
  const x00 = n000 + (n100 - n000) * ux;
  const x10 = n010 + (n110 - n010) * ux;
  const x01 = n001 + (n101 - n001) * ux;
  const x11 = n011 + (n111 - n011) * ux;
  const y0 = x00 + (x10 - x00) * uy;
  const y1 = x01 + (x11 - x01) * uy;
  return y0 + (y1 - y0) * uz;
}

/**
 * 3D object-space weathered rusty-gray steel texture:
 * organic iron-oxide rust mottling, subtle vertical grime streaking, and fine
 * pitted-metal grain that wraps naturally around 3D geometry (no 2D grid).
 */
function applyRustySteelTexture(
  r: number,
  g: number,
  b: number,
  mx: number,
  my: number,
  mz: number,
  level: number,
): [number, number, number] {
  // 1. 3D multi-octave rust patch field in model space
  const rustMacro = vnoise3(mx * 2.1 + 4.3, my * 2.1 + 1.7, mz * 2.1 + 6.9);
  const rustMid = vnoise3(mx * 5.8 + 13.1, my * 5.8 + 7.4, mz * 5.8 + 2.6);
  const rustField = rustMacro * 0.62 + rustMid * 0.38;
  // Crevices & shadowed faces gather slightly more rust; keep overall rust subtle.
  const creviceBoost = level <= 1 ? 0.1 : 0;
  const rustAmt = clamp01((rustField - 0.5 + creviceBoost) * 1.4) * 0.42;

  // 2. Subtle 3D weathering streaks & fine pitted steel grain
  const grime = (vnoise3(mx * 9.5 + 21.3, my * 3.2 + 5.1, mz * 9.5 + 8.7) - 0.5) * 0.14;
  const pit = (vnoise3(mx * 22.0 + 3.7, my * 22.0 + 11.2, mz * 22.0 + 17.5) - 0.5) * 0.12;

  const lumShift = 1 + grime + pit;
  let nr = clamp01(r * lumShift);
  let ng = clamp01(g * lumShift);
  let nb = clamp01(b * lumShift);

  // Blend muted iron-oxide rust scaled by current surface luminance
  if (rustAmt > 0.005) {
    const lum = (nr + ng + nb) / 3;
    const rustR = clamp01(lum * 1.24 + 0.05);
    const rustG = clamp01(lum * 0.82 + 0.02);
    const rustB = clamp01(lum * 0.56);
    nr = nr + (rustR - nr) * rustAmt;
    ng = ng + (rustG - ng) * rustAmt;
    nb = nb + (rustB - nb) * rustAmt;
  }

  return [clamp01(nr), clamp01(ng), clamp01(nb)];
}

/**
 * A material's colour at a light step, hue-shifted the way pixel artists do:
 * shadows lean cool, highlights lean warm. Each material has only five colours.
 */
function rampColor(material: Material, level: number): [number, number, number] {
  const [br, bg, bb] = material.color;
  if ((material.emissive ?? 0) >= 0.9) {
    return [clamp01(br * 1.15), clamp01(bg * 1.15), clamp01(bb * 1.15)];
  }
  const sat = material.teamColor ? 1 : 1.18;
  const avg = (br + bg + bb) / 3;
  const k = PIXEL_LEVELS[level] ?? 1;
  const cool = Math.max(0, (2 - level) / 2) * 0.14;
  const warm = level === TOP_LEVEL ? 0.06 : 0;
  return [
    clamp01((avg + (br - avg) * sat) * k * (1 - cool * 0.6 + warm)),
    clamp01((avg + (bg - avg) * sat) * k * (1 - cool * 0.2 + warm * 0.6)),
    clamp01((avg + (bb - avg) * sat) * k * (1 + cool - warm)),
  ];
}

/**
 * Render a `SceneNode` as retro pixel art at its final size: every pixel is
 * fully on or off (no anti-aliasing), each material is drawn in five stepped,
 * hue-shifted shades, parts in front of other parts get a darker edge, and the
 * silhouette gets a 1px dark outline. Internally it samples each output pixel
 * `PIXEL_SS`² times and keeps the most common surface, so thin parts and team
 * colours survive while colours never blend.
 */
export function renderPixelFrame(root: SceneNode, opts: RenderOptions): RenderedFrame {
  const SS = PIXEL_SS;
  const outSize = opts.size;
  const ssSize = outSize * SS;
  const scale = opts.pixelsPerUnit * SS;
  // Pivot on the same whole pixel the manifest reports, so sprites sit on the pixel grid.
  const cx = Math.round(outSize * 0.5) * SS;
  const cy = Math.round(outSize * (opts.pivotYFrac ?? 0.64)) * SS;

  const cwAngle = (opts.direction / 32) * Math.PI * 2;
  const rotMat = opts.direction === 0 ? matIdentity() : matRotY(-cwAngle);
  const tris = collectTriangles(root, rotMat);

  const totalSs = ssSize * ssSize;
  const shadowBuf = new Uint8Array(totalSs);
  for (const t of tris) {
    if (t.material.castShadow === false) continue;
    const pa = project(
      t.ax + Math.max(0, t.ay) * SHADOW_SHEAR_X,
      0,
      t.az + Math.max(0, t.ay) * SHADOW_SHEAR_Z,
      cx,
      cy,
      scale,
    );
    const pb = project(
      t.bx + Math.max(0, t.by) * SHADOW_SHEAR_X,
      0,
      t.bz + Math.max(0, t.by) * SHADOW_SHEAR_Z,
      cx,
      cy,
      scale,
    );
    const pc = project(
      t.cx + Math.max(0, t.cy) * SHADOW_SHEAR_X,
      0,
      t.cz + Math.max(0, t.cy) * SHADOW_SHEAR_Z,
      cx,
      cy,
      scale,
    );
    rasterShadowTri(pa.sx, pa.sy, pb.sx, pb.sy, pc.sx, pc.sy, ssSize, shadowBuf);
  }

  // Each sample keeps a surface key (material index * 8 + light level, or -1 for empty),
  // depth, and (when any material uses a 3D texture) interpolated world position.
  const materials: Material[] = [];
  const materialIndex = new Map<Material, number>();
  const keyBuf = new Int32Array(totalSs).fill(-1);
  const zbuf = new Float32Array(totalSs).fill(-1e9);
  const hasTextured = tris.some((t) => t.material.texture !== undefined);
  const posBuf = hasTextured ? new Float32Array(totalSs * 3) : null;
  const cosInv = Math.cos(cwAngle);
  const sinInv = Math.sin(cwAngle);

  for (const t of tris) {
    const pa = project(t.ax, t.ay, t.az, cx, cy, scale);
    const pb = project(t.bx, t.by, t.bz, cx, cy, scale);
    const pc = project(t.cx, t.cy, t.cz, cx, cy, scale);
    const area = (pb.sx - pa.sx) * (pc.sy - pa.sy) - (pb.sy - pa.sy) * (pc.sx - pa.sx);
    if (Math.abs(area) < 1e-4) continue;
    const invArea = 1 / area;
    let mi = materialIndex.get(t.material);
    if (mi === undefined) {
      mi = materials.length;
      materials.push(t.material);
      materialIndex.set(t.material, mi);
    }

    const minX = Math.max(0, Math.floor(Math.min(pa.sx, pb.sx, pc.sx)));
    const maxX = Math.min(ssSize - 1, Math.ceil(Math.max(pa.sx, pb.sx, pc.sx)));
    const minY = Math.max(0, Math.floor(Math.min(pa.sy, pb.sy, pc.sy)));
    const maxY = Math.min(ssSize - 1, Math.ceil(Math.max(pa.sy, pb.sy, pc.sy)));
    for (let py = minY; py <= maxY; py++) {
      const sy = py + 0.5;
      for (let px = minX; px <= maxX; px++) {
        const sx = px + 0.5;
        const w0 = ((pb.sx - sx) * (pc.sy - sy) - (pb.sy - sy) * (pc.sx - sx)) * invArea;
        const w1 = ((pc.sx - sx) * (pa.sy - sy) - (pc.sy - sy) * (pa.sx - sx)) * invArea;
        const w2 = 1 - w0 - w1;
        if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
        const depth = w0 * pa.depth + w1 * pb.depth + w2 * pc.depth;
        const idx = py * ssSize + px;
        if (depth <= (zbuf[idx] ?? -1e9)) continue;
        zbuf[idx] = depth;
        const level = lightLevel(
          w0 * t.nax + w1 * t.nbx + w2 * t.ncx,
          w0 * t.nay + w1 * t.nby + w2 * t.ncy,
          w0 * t.naz + w1 * t.nbz + w2 * t.ncz,
          t.material,
        );
        keyBuf[idx] = mi * 8 + level;
        if (posBuf) {
          const wx = w0 * t.ax + w1 * t.bx + w2 * t.cx;
          const wy = w0 * t.ay + w1 * t.by + w2 * t.cy;
          const wz = w0 * t.az + w1 * t.bz + w2 * t.cz;
          const p3 = idx * 3;
          // Unrotate back into model space so 3D textures rotate cleanly with the mesh.
          posBuf[p3] = wx * cosInv + wz * sinInv;
          posBuf[p3 + 1] = wy;
          posBuf[p3 + 2] = -wx * sinInv + wz * cosInv;
        }
      }
    }
  }

  const isVfx = (m: Material): boolean => m.castShadow === false && (m.emissive ?? 0) >= 0.85;
  /** Glowing and team-coloured parts win ties, so small lights and team markings stay visible. */
  const weightOf = (m: Material): number => ((m.emissive ?? 0) >= 0.5 ? 2 : m.teamColor ? 1.15 : 1);

  // Collapse each output pixel to its most common surface.
  const outTotal = outSize * outSize;
  const outKey = new Int32Array(outTotal).fill(-1);
  const outDepth = new Float32Array(outTotal).fill(-1e9);
  const outPos = hasTextured ? new Float32Array(outTotal * 3) : null;
  const outShadow = new Uint8Array(outTotal);
  const keys: number[] = [];
  const weights: number[] = [];
  for (let y = 0; y < outSize; y++) {
    for (let x = 0; x < outSize; x++) {
      keys.length = 0;
      weights.length = 0;
      let solid = 0;
      let shadow = 0;
      let nearest = -1e9;
      let nearestSi = -1;
      for (let dy = 0; dy < SS; dy++) {
        for (let dx = 0; dx < SS; dx++) {
          const si = (y * SS + dy) * ssSize + (x * SS + dx);
          const key = keyBuf[si] ?? -1;
          if (key < 0) {
            if (shadowBuf[si]) shadow++;
            continue;
          }
          solid++;
          const sz = zbuf[si] ?? -1e9;
          if (sz > nearest) {
            nearest = sz;
            nearestSi = si;
          }
          const w = weightOf(materials[key >> 3] as Material);
          const k = keys.indexOf(key);
          if (k < 0) {
            keys.push(key);
            weights.push(w);
          } else {
            weights[k] = (weights[k] ?? 0) + w;
          }
        }
      }
      const oi = y * outSize + x;
      if (solid >= SS * SS * PIXEL_COVERAGE) {
        let best = 0;
        for (let k = 1; k < keys.length; k++)
          if ((weights[k] ?? 0) > (weights[best] ?? 0)) best = k;
        outKey[oi] = keys[best] ?? -1;
        outDepth[oi] = nearest;
        if (outPos && posBuf && nearestSi >= 0) {
          outPos[oi * 3] = posBuf[nearestSi * 3] ?? 0;
          outPos[oi * 3 + 1] = posBuf[nearestSi * 3 + 1] ?? 0;
          outPos[oi * 3 + 2] = posBuf[nearestSi * 3 + 2] ?? 0;
        }
      } else if (shadow + solid >= (SS * SS) / 2) {
        outShadow[oi] = 1;
      }
    }
  }

  const rgba = new Uint8ClampedArray(outTotal * 4);
  const mask = new Uint8ClampedArray(outTotal * 4);
  const at = (x: number, y: number): number =>
    x < 0 || y < 0 || x >= outSize || y >= outSize ? -1 : (outKey[y * outSize + x] ?? -1);
  const neighbours = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;

  for (let y = 0; y < outSize; y++) {
    for (let x = 0; x < outSize; x++) {
      const oi = y * outSize + x;
      const o = oi * 4;
      const key = outKey[oi] ?? -1;
      if (key < 0) {
        // 1px outline around solid (non-VFX) shapes, otherwise a translucent shadow.
        const edge = neighbours.some(([dx, dy]) => {
          const k = at(x + dx, y + dy);
          return k >= 0 && !isVfx(materials[k >> 3] as Material);
        });
        if (edge) {
          rgba.set([INK_R * 255, INK_G * 255, INK_B * 255, 255], o);
        } else if (outShadow[oi]) {
          rgba.set([10, 15, 20, Math.round(SHADOW_ALPHA * 255)], o);
        }
        continue;
      }
      const material = materials[key >> 3] as Material;
      let level = key & 7;
      // A part with something nearer the camera right beside it gets a darker edge.
      if (!isVfx(material)) {
        const z = outDepth[oi] ?? 0;
        const occluded = neighbours.some(([dx, dy]) => {
          const nx = x + dx;
          const ny = y + dy;
          return at(nx, ny) >= 0 && (outDepth[ny * outSize + nx] ?? 0) - z > 0.22;
        });
        if (occluded) level = Math.max(0, level - 2);
      }
      let [r, g, b] = rampColor(material, level);
      if (material.texture === 'rusty_steel' && outPos) {
        [r, g, b] = applyRustySteelTexture(
          r,
          g,
          b,
          outPos[oi * 3] ?? 0,
          outPos[oi * 3 + 1] ?? 0,
          outPos[oi * 3 + 2] ?? 0,
          level,
        );
      }
      rgba.set([Math.round(r * 255), Math.round(g * 255), Math.round(b * 255), 255], o);
      if (material.teamColor) mask.set([255, 255, 255, 255], o);
    }
  }

  return { width: outSize, height: outSize, rgba, mask };
}

function rasterShadowTri(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  size: number,
  buf: Uint8Array,
): void {
  const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (Math.abs(area) < 1e-4) return;
  const invArea = 1 / area;
  const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
  const maxX = Math.min(size - 1, Math.ceil(Math.max(ax, bx, cx)));
  const minY = Math.max(0, Math.floor(Math.min(ay, by, cy)));
  const maxY = Math.min(size - 1, Math.ceil(Math.max(ay, by, cy)));

  for (let py = minY; py <= maxY; py++) {
    const sy = py + 0.5;
    for (let px = minX; px <= maxX; px++) {
      const sx = px + 0.5;
      const w0 = ((bx - sx) * (cy - sy) - (by - sy) * (cx - sx)) * invArea;
      const w1 = ((cx - sx) * (ay - sy) - (cy - sy) * (ax - sx)) * invArea;
      const w2 = 1 - w0 - w1;
      if (w0 >= 0 && w1 >= 0 && w2 >= 0) {
        buf[py * size + px] = 1;
      }
    }
  }
}
