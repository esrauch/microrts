/**
 * HD Gritty Industrial 3D Sprite Rasterizer (SC1 Remastered / Factorio look).
 *
 * Unlike `renderPixelFrame` (16px hard pixels) or `renderFrame` (thick cartoon cel ink),
 * `renderHdFrame` renders high-resolution 64–144px 2.5D sprites with:
 * - 2x2 SSAA anti-aliasing and 60° StarCraft orthographic projection
 * - Object-space tri-planar brushed metal, panel seam, and weathering grime
 *   (sticks to the 3D surface across all 32 compass directions — zero texture swimming!)
 * - Smooth PBR-inspired metallic shading (upper-left key sun + warm orange lava
 *   rim-bounce light on underside/side edges + soft depth-cavity SSAO)
 * - Crisp subtle 1px metallic edge definition and soft SE ground drop shadows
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
import type { RenderOptions, RenderedFrame } from './rasterizer';

const ELEV_RAD = (60 * Math.PI) / 180;
const SIN_E = Math.sin(ELEV_RAD);
const COS_E = Math.cos(ELEV_RAD);

/** Fixed upper-left directional sun (matches ART.md global lighting contract). */
const KEY_LIGHT = norm3(v3(-0.38, 0.84, 0.38));
/** Warm molten-orange lava bounce light from below-front. */
const LAVA_BOUNCE = norm3(v3(0.25, -0.78, 0.56));
const VIEW_DIR = norm3(v3(0, SIN_E, COS_E));
const HALF_VEC = norm3(
  v3(KEY_LIGHT.x + VIEW_DIR.x, KEY_LIGHT.y + VIEW_DIR.y, KEY_LIGHT.z + VIEW_DIR.z),
);

const SHADOW_SHEAR_X = 0.28;
const SHADOW_SHEAR_Z = 0.2;
const SHADOW_ALPHA = 0.36;

interface HdTri {
  // World-space (rotated) coords for projection
  readonly ax: number;
  readonly ay: number;
  readonly az: number;
  readonly bx: number;
  readonly by: number;
  readonly bz: number;
  readonly cx: number;
  readonly cy: number;
  readonly cz: number;
  // Object-space (unrotated) coords so brushed-metal & panel seams stick cleanly!
  readonly oax: number;
  readonly oay: number;
  readonly oaz: number;
  readonly obx: number;
  readonly oby: number;
  readonly obz: number;
  readonly ocx: number;
  readonly ocy: number;
  readonly ocz: number;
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

function collectHdTriangles(root: SceneNode, rootRot: Mat4): HdTri[] {
  const out: HdTri[] = [];
  const stack: { node: SceneNode; obj: Mat4; world: Mat4 }[] = [
    { node: root, obj: matIdentity(), world: rootRot },
  ];
  let visited = 0;

  for (let s = 0; s < stack.length; s++) {
    if (++visited > MAX_NODES) throw new Error(`Scene graph exceeded ${MAX_NODES} nodes`);
    const item = stack[s];
    if (!item) continue;
    const obj = matMul(item.obj, item.node.transform);
    const world = matMul(item.world, item.node.transform);
    if (item.node.mesh) {
      for (const t of item.node.mesh.triangles) {
        out.push(transformHdTri(t, obj, world));
      }
    }
    if (item.node.children) {
      for (const child of item.node.children) {
        stack.push({ node: child, obj, world });
      }
    }
  }
  return out;
}

function transformHdTri(t: Triangle, objMat: Mat4, worldMat: Mat4): HdTri {
  const oa = transformPoint(objMat, t.a.pos);
  const ob = transformPoint(objMat, t.b.pos);
  const oc = transformPoint(objMat, t.c.pos);
  const a = transformPoint(worldMat, t.a.pos);
  const b = transformPoint(worldMat, t.b.pos);
  const c = transformPoint(worldMat, t.c.pos);
  const na = transformNormal(worldMat, t.a.normal);
  const nb = transformNormal(worldMat, t.b.normal);
  const nc = transformNormal(worldMat, t.c.normal);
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
    oax: oa.x,
    oay: oa.y,
    oaz: oa.z,
    obx: ob.x,
    oby: ob.y,
    obz: ob.z,
    ocx: oc.x,
    ocy: oc.y,
    ocz: oc.z,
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

function hash3(ix: number, iy: number, iz: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function noise3(x: number, y: number, z: number): number {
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

/** Procedural weathered brushed-metal + micro-panel seam modulation in object space. */
function metalWeathering(ox: number, oy: number, oz: number): { mult: number; rust: number } {
  const fine = noise3(ox * 14, oy * 14, oz * 14);
  const coarse = noise3(ox * 4.5 + 3.1, oy * 4.5 + 1.7, oz * 4.5 + 7.3);
  // Subtle panel seam grooves every ~0.35 world units
  const sx = Math.abs(((((ox * 2.8) % 1) + 1) % 1) - 0.5);
  const sz = Math.abs(((((oz * 2.8) % 1) + 1) % 1) - 0.5);
  const seam = sx > 0.47 || sz > 0.47 ? -0.11 : 0;
  // Subtle brushed grit & grime
  const mult = 0.88 + fine * 0.14 + coarse * 0.1 + seam;
  // Faint oxidation/soot near lower hull
  const rust = coarse > 0.66 && oy < 0.55 ? (coarse - 0.66) * 0.65 : 0;
  return { mult, rust };
}

function shadeHdMetal(
  nx: number,
  ny: number,
  nz: number,
  ox: number,
  oy: number,
  oz: number,
  material: Material,
): [number, number, number] {
  const len = Math.hypot(nx, ny, nz) || 1;
  const x = nx / len;
  const y = ny / len;
  const z = nz / len;

  const emissive = material.emissive ?? 0;
  const [br, bg, bb] = material.color;

  // Bright self-lit visors, muzzle fire, thrusters, and plasma cores
  if (emissive >= 0.85) {
    return [clamp01(br * 1.2), clamp01(bg * 1.2), clamp01(bb * 1.2)];
  }

  const ndl = Math.max(0, x * KEY_LIGHT.x + y * KEY_LIGHT.y + z * KEY_LIGHT.z);
  const ndv = Math.max(0, x * VIEW_DIR.x + y * VIEW_DIR.y + z * VIEW_DIR.z);
  const ndh = Math.max(0, x * HALF_VEC.x + y * HALF_VEC.y + z * HALF_VEC.z);
  const ndLava = Math.max(0, x * LAVA_BOUNCE.x + y * LAVA_BOUNCE.y + z * LAVA_BOUNCE.z);

  // Subtle object-space brushed metal & panel weathering
  const { mult, rust } = metalWeathering(ox, oy, oz);
  const mr = clamp01(br * mult + rust * 0.18);
  const mg = clamp01(bg * mult + rust * 0.07);
  const mb = clamp01(bb * mult - rust * 0.04);

  // Hemisphere ambient (cool slate zenith -> warm dark ground) + warm key sun
  const hemi = 0.28 + 0.18 * (y * 0.5 + 0.5);
  const diff = ndl * 0.78;
  const keyR = hemi * 0.92 + diff * 1.05;
  const keyG = hemi * 0.96 + diff * 1.01;
  const keyB = hemi * 1.08 + diff * 0.94;

  // Metallic specular highlight
  const shininess = material.shininess ?? 36;
  const specStr = material.specular ?? 0.45;
  const spec = ndl > 0.05 ? Math.pow(ndh, shininess) * specStr * 0.85 : 0;

  // Subtle grazing rim sheen + New Folsom orange lava bounce-light on lower flanks
  const fresnel = Math.pow(1 - ndv, 3) * 0.14;
  const lavaRim = ndLava * (oy < 0.7 ? 0.18 : 0.08);

  const r = clamp01(mr * (keyR + emissive) + spec * 1.0 + fresnel * 0.7 + lavaRim * 0.95);
  const g = clamp01(mg * (keyG + emissive) + spec * 0.96 + fresnel * 0.78 + lavaRim * 0.36);
  const b = clamp01(mb * (keyB + emissive) + spec * 0.9 + fresnel * 0.9 + lavaRim * 0.1);
  return [r, g, b];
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
      if (w0 < 0) continue;
      const w1 = ((cx - sx) * (ay - sy) - (cy - sy) * (ax - sx)) * invArea;
      if (w1 < 0) continue;
      const w2 = 1 - w0 - w1;
      if (w2 < 0) continue;
      buf[py * size + px] = 1;
    }
  }
}

/**
 * Render an HD pre-rendered gritty industrial 3D sprite frame (2x2 SSAA, textured metal,
 * cavity SSAO, lava rim-bounce, soft shadow, and team-color mask).
 */
export function renderHdFrame(root: SceneNode, opts: RenderOptions): RenderedFrame {
  const SS = 2;
  const outSize = opts.size;
  const ssSize = outSize * SS;
  const scale = opts.pixelsPerUnit * SS;
  const cx = ssSize * 0.5;
  const cy = ssSize * (opts.pivotYFrac ?? 0.64);

  const cwAngle = (opts.direction / 32) * Math.PI * 2;
  const rotMat = opts.direction === 0 ? matIdentity() : matRotY(-cwAngle);
  const tris = collectHdTriangles(root, rotMat);

  const totalPx = ssSize * ssSize;
  const ssRgba = new Float32Array(totalPx * 4);
  const ssMask = new Float32Array(totalPx);
  const zbuf = new Float32Array(totalPx);
  const nbuf = new Float32Array(totalPx * 3);
  const solidBuf = new Uint8Array(totalPx);
  zbuf.fill(-1e9);

  // Pass 1: Soft directional SE ground shadow projected onto y = 0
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
      ssRgba[o] = 0.03;
      ssRgba[o + 1] = 0.04;
      ssRgba[o + 2] = 0.05;
      ssRgba[o + 3] = SHADOW_ALPHA;
    }
  }

  // Pass 2: Shaded textured 3D geometry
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
        if (w0 < -1e-4) continue;
        const w1 = ((pc.sx - sx) * (pa.sy - sy) - (pc.sy - sy) * (pa.sx - sx)) * invArea;
        if (w1 < -1e-4) continue;
        const w2 = 1 - w0 - w1;
        if (w2 < -1e-4) continue;

        const depth = w0 * pa.depth + w1 * pb.depth + w2 * pc.depth;
        const idx = py * ssSize + px;
        if (depth <= (zbuf[idx] ?? -1e9)) continue;

        zbuf[idx] = depth;
        const nx = w0 * t.nax + w1 * t.nbx + w2 * t.ncx;
        const ny = w0 * t.nay + w1 * t.nby + w2 * t.ncy;
        const nz = w0 * t.naz + w1 * t.nbz + w2 * t.ncz;
        const ox = w0 * t.oax + w1 * t.obx + w2 * t.ocx;
        const oy = w0 * t.oay + w1 * t.oby + w2 * t.ocy;
        const oz = w0 * t.oaz + w1 * t.obz + w2 * t.ocz;

        const [r, g, b] = shadeHdMetal(nx, ny, nz, ox, oy, oz, t.material);
        const o = idx * 4;
        ssRgba[o] = r;
        ssRgba[o + 1] = g;
        ssRgba[o + 2] = b;
        ssRgba[o + 3] = 1;
        ssMask[idx] = isTeam ? 1 : 0;
        solidBuf[idx] = isVfx ? 2 : 1;

        const no = idx * 3;
        const nlen = Math.hypot(nx, ny, nz) || 1;
        nbuf[no] = nx / nlen;
        nbuf[no + 1] = ny / nlen;
        nbuf[no + 2] = nz / nlen;
      }
    }
  }

  // Pass 3: Subtle depth-cavity Ambient Occlusion + crisp 1px dark rim crease!
  const aoScale = 1.0 / Math.max(1, scale);
  for (let py = 1; py < ssSize - 1; py++) {
    for (let px = 1; px < ssSize - 1; px++) {
      const idx = py * ssSize + px;
      if (solidBuf[idx] !== 1) continue;

      const z = zbuf[idx] ?? 0;
      const no = idx * 3;
      const nx = nbuf[no] ?? 0;
      const ny = nbuf[no + 1] ?? 0;
      const nz = nbuf[no + 2] ?? 0;

      let occ = 0;
      let isSilhouette = false;
      for (const [dx, dy] of [
        [-2, 0],
        [2, 0],
        [0, -2],
        [0, 2],
        [-1, -1],
        [1, 1],
      ] as const) {
        const nx2 = px + dx;
        const ny2 = py + dy;
        if (nx2 < 0 || ny2 < 0 || nx2 >= ssSize || ny2 >= ssSize) {
          isSilhouette = true;
          continue;
        }
        const nIdx = ny2 * ssSize + nx2;
        if (solidBuf[nIdx] === 0) {
          if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) isSilhouette = true;
          continue;
        }
        const dz = ((zbuf[nIdx] ?? z) - z) * aoScale;
        if (dz > 0.008 && dz < 0.45) {
          occ += Math.min(1, dz * 3.2);
        }
        const nno = nIdx * 3;
        const dot = nx * (nbuf[nno] ?? 0) + ny * (nbuf[nno + 1] ?? 0) + nz * (nbuf[nno + 2] ?? 0);
        if (dot < 0.45) occ += 0.35;
      }

      const o = idx * 4;
      const ao = clamp01(1 - occ * 0.11);
      const rimDark = isSilhouette ? 0.48 : 1.0;
      const factor = ao * rimDark;
      ssRgba[o] = (ssRgba[o] ?? 0) * factor;
      ssRgba[o + 1] = (ssRgba[o + 1] ?? 0) * factor;
      ssRgba[o + 2] = (ssRgba[o + 2] ?? 0) * factor;
    }
  }

  // Pass 4: 2x2 SSAA coverage -> crisp 1:1 Retro Pixel-Art quantization, hard alpha & 1px dark outline!
  const BAYER4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ] as const;
  const QUANT_LEVELS = 14;

  const rgba = new Uint8ClampedArray(outSize * outSize * 4);
  const mask = new Uint8ClampedArray(outSize * outSize * 4);
  /** 0 = empty, 1 = shadow, 2 = solid geometry (gets 1px outline), 3 = emissive VFX glow */
  const pixelKind = new Uint8Array(outSize * outSize);

  for (let y = 0; y < outSize; y++) {
    for (let x = 0; x < outSize; x++) {
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let aSum = 0;
      let mSum = 0;
      let solidHits = 0;
      let vfxHits = 0;
      let shadowHits = 0;
      for (let dy = 0; dy < SS; dy++) {
        for (let dx = 0; dx < SS; dx++) {
          const i = (y * SS + dy) * ssSize + (x * SS + dx);
          const o = i * 4;
          const a = ssRgba[o + 3] ?? 0;
          rSum += (ssRgba[o] ?? 0) * a;
          gSum += (ssRgba[o + 1] ?? 0) * a;
          bSum += (ssRgba[o + 2] ?? 0) * a;
          aSum += a;
          mSum += ssMask[i] ?? 0;
          const sk = solidBuf[i] ?? 0;
          if (sk === 1) solidHits++;
          else if (sk === 2) vfxHits++;
          else if (a > 0.05) shadowHits++;
        }
      }
      const pIdx = y * outSize + x;
      const outO = pIdx * 4;
      const bayer = ((BAYER4[y & 3]?.[x & 3] ?? 0) / 16 - 0.5) * (0.72 / QUANT_LEVELS);

      if (solidHits >= 2 || vfxHits >= 2) {
        const cr = clamp01(rSum / Math.max(1e-4, aSum));
        const cg = clamp01(gSum / Math.max(1e-4, aSum));
        const cb = clamp01(bSum / Math.max(1e-4, aSum));
        const qr = Math.round(clamp01(cr + bayer) * QUANT_LEVELS) / QUANT_LEVELS;
        const qg = Math.round(clamp01(cg + bayer) * QUANT_LEVELS) / QUANT_LEVELS;
        const qb = Math.round(clamp01(cb + bayer) * QUANT_LEVELS) / QUANT_LEVELS;
        rgba[outO] = Math.round(qr * 255);
        rgba[outO + 1] = Math.round(qg * 255);
        rgba[outO + 2] = Math.round(qb * 255);
        rgba[outO + 3] = 255;
        pixelKind[pIdx] = vfxHits > solidHits ? 3 : 2;
        if (mSum >= 2) {
          mask[outO] = 255;
          mask[outO + 1] = 255;
          mask[outO + 2] = 255;
          mask[outO + 3] = 255;
        }
      } else if (shadowHits >= 2) {
        // Crisp retro translucent pixel shadow (authentic SC1/Red Alert drop shadow!)
        rgba[outO] = 8;
        rgba[outO + 1] = 10;
        rgba[outO + 2] = 14;
        rgba[outO + 3] = 96;
        pixelKind[pIdx] = 1;
      }
    }
  }

  // Pass 5: Crisp 1px dark silhouette outline around solid sprite geometry for instant figure-ground pop!
  for (let y = 0; y < outSize; y++) {
    for (let x = 0; x < outSize; x++) {
      const pIdx = y * outSize + x;
      if (pixelKind[pIdx] !== 0 && pixelKind[pIdx] !== 1) continue;
      const touchesSolid =
        (x > 0 && pixelKind[pIdx - 1] === 2) ||
        (x < outSize - 1 && pixelKind[pIdx + 1] === 2) ||
        (y > 0 && pixelKind[pIdx - outSize] === 2) ||
        (y < outSize - 1 && pixelKind[pIdx + outSize] === 2);
      if (touchesSolid) {
        const outO = pIdx * 4;
        rgba[outO] = 14;
        rgba[outO + 1] = 17;
        rgba[outO + 2] = 24;
        rgba[outO + 3] = 255;
      }
    }
  }

  return { width: outSize, height: outSize, rgba, mask };
}
