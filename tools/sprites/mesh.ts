/**
 * Procedural 3D mesh primitives and hierarchical scene nodes for the offline
 * spritesheet baker.
 */
import { type Mat4, type Vec3, cross3, matIdentity, norm3, sub3, v3 } from './math';

export interface Material {
  /** Base sRGB color as `[r, g, b]` in `0..1`. Ignored if `teamColor` is true (uses neutral gray). */
  readonly color: readonly [number, number, number];
  /** Specular shininess exponent (higher = tighter highlight). Default 24. */
  readonly shininess?: number;
  /** Specular intensity `0..1`. Default 0.35. */
  readonly specular?: number;
  /** Emissive brightness `0..1` (self-lit glow, e.g. visors & muzzle flashes). Default 0. */
  readonly emissive?: number;
  /** If true, renders shaded neutral gray in base sheet and writes full coverage to team-color mask. */
  readonly teamColor?: boolean;
  /** If false, does not cast a ground shadow (e.g. muzzle flashes). Default true. */
  readonly castShadow?: boolean;
  /** Optional procedural surface texture applied during pixel-art rasterization. */
  readonly texture?: 'rusty_steel';
}

export interface Vertex {
  readonly pos: Vec3;
  readonly normal: Vec3;
}

export interface Triangle {
  readonly a: Vertex;
  readonly b: Vertex;
  readonly c: Vertex;
  readonly material: Material;
}

export interface Mesh {
  readonly triangles: readonly Triangle[];
}

export interface SceneNode {
  readonly transform: Mat4;
  readonly mesh?: Mesh;
  readonly children?: readonly SceneNode[];
}

export const rgb = (hex: number): readonly [number, number, number] => [
  ((hex >> 16) & 0xff) / 255,
  ((hex >> 8) & 0xff) / 255,
  (hex & 0xff) / 255,
];

export const mat = (hex: number, opts: Omit<Material, 'color'> = {}): Material => ({
  color: rgb(hex),
  ...opts,
});

export const teamMat = (opts: Omit<Material, 'color' | 'teamColor'> = {}): Material => ({
  color: [0.85, 0.85, 0.85],
  teamColor: true,
  ...opts,
});

export const node = (
  transform: Mat4 = matIdentity(),
  mesh?: Mesh,
  children?: readonly SceneNode[],
): SceneNode => ({
  transform,
  ...(mesh ? { mesh } : {}),
  ...(children ? { children } : {}),
});

const flatTri = (a: Vec3, b: Vec3, c: Vec3, material: Material): Triangle => {
  const n = norm3(cross3(sub3(b, a), sub3(c, a)));
  return {
    a: { pos: a, normal: n },
    b: { pos: b, normal: n },
    c: { pos: c, normal: n },
    material,
  };
};

const flatQuad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3, material: Material): Triangle[] => [
  flatTri(a, b, c, material),
  flatTri(a, c, d, material),
];

/** Axis-aligned box centered at the origin with dimensions `(sx, sy, sz)`. */
export function box(sx: number, sy: number, sz: number, material: Material): Mesh {
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;
  const p000 = v3(-hx, -hy, -hz);
  const p100 = v3(hx, -hy, -hz);
  const p110 = v3(hx, hy, -hz);
  const p010 = v3(-hx, hy, -hz);
  const p001 = v3(-hx, -hy, hz);
  const p101 = v3(hx, -hy, hz);
  const p111 = v3(hx, hy, hz);
  const p011 = v3(-hx, hy, hz);
  return {
    triangles: [
      ...flatQuad(p001, p101, p111, p011, material), // +Z
      ...flatQuad(p100, p000, p010, p110, material), // -Z
      ...flatQuad(p011, p111, p110, p010, material), // +Y
      ...flatQuad(p000, p100, p101, p001, material), // -Y
      ...flatQuad(p101, p100, p110, p111, material), // +X
      ...flatQuad(p000, p001, p011, p010, material), // -X
    ],
  };
}

/** Tapered cylinder / cone along the Y axis, centered at origin. */
export function cylinder(
  rTop: number,
  rBot: number,
  height: number,
  material: Material,
  segments = 12,
): Mesh {
  const triangles: Triangle[] = [];
  const hy = height / 2;
  const slopeY = (rBot - rTop) / (height || 1);
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);
    const n0 = norm3(v3(c0, slopeY, s0));
    const n1 = norm3(v3(c1, slopeY, s1));

    const b0 = v3(c0 * rBot, -hy, s0 * rBot);
    const b1 = v3(c1 * rBot, -hy, s1 * rBot);
    const t0 = v3(c0 * rTop, hy, s0 * rTop);
    const t1 = v3(c1 * rTop, hy, s1 * rTop);

    if (rBot > 0 && rTop > 0) {
      triangles.push(
        {
          a: { pos: b0, normal: n0 },
          b: { pos: t0, normal: n0 },
          c: { pos: t1, normal: n1 },
          material,
        },
        {
          a: { pos: b0, normal: n0 },
          b: { pos: t1, normal: n1 },
          c: { pos: b1, normal: n1 },
          material,
        },
      );
    } else if (rBot > 0) {
      const tip = v3(0, hy, 0);
      const nMid = norm3(v3((c0 + c1) / 2, slopeY, (s0 + s1) / 2));
      triangles.push({
        a: { pos: b0, normal: n0 },
        b: { pos: tip, normal: nMid },
        c: { pos: b1, normal: n1 },
        material,
      });
    } else if (rTop > 0) {
      const tip = v3(0, -hy, 0);
      const nMid = norm3(v3((c0 + c1) / 2, slopeY, (s0 + s1) / 2));
      triangles.push({
        a: { pos: tip, normal: nMid },
        b: { pos: t0, normal: n0 },
        c: { pos: t1, normal: n1 },
        material,
      });
    }

    if (rTop > 0) {
      triangles.push(flatTri(v3(0, hy, 0), t1, t0, material));
    }
    if (rBot > 0) {
      triangles.push(flatTri(v3(0, -hy, 0), b0, b1, material));
    }
  }
  return { triangles };
}

/** Smooth-shaded UV sphere centered at origin. */
export function sphere(radius: number, material: Material, rings = 8, segments = 12): Mesh {
  const triangles: Triangle[] = [];
  const pt = (lat: number, lon: number): Vertex => {
    const phi = (lat / rings) * Math.PI;
    const theta = (lon / segments) * Math.PI * 2;
    const nx = Math.sin(phi) * Math.cos(theta);
    const ny = Math.cos(phi);
    const nz = Math.sin(phi) * Math.sin(theta);
    return {
      pos: v3(nx * radius, ny * radius, nz * radius),
      normal: v3(nx, ny, nz),
    };
  };
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segments; s++) {
      const a = pt(r, s);
      const b = pt(r + 1, s);
      const c = pt(r + 1, s + 1);
      const d = pt(r, s + 1);
      if (r > 0) triangles.push({ a, b, c, material });
      if (r < rings - 1) triangles.push({ a, b: c, c: d, material });
    }
  }
  return { triangles };
}

/** Combine multiple meshes into one. */
export const mergeMeshes = (...meshes: readonly Mesh[]): Mesh => ({
  triangles: meshes.flatMap((m) => m.triangles),
});
