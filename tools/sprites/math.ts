/**
 * Minimal 3D vector and 4x4 matrix math for the offline StarCraft 1–style
 * orthographic spritesheet rasterizer.
 */

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Column-major 4x4 affine transform matrix (16 numbers). */
export type Mat4 = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export const v3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

export const add3 = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const sub3 = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const scale3 = (a: Vec3, s: number): Vec3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const dot3 = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;

export const cross3 = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});

export const norm3 = (a: Vec3): Vec3 => {
  const len = Math.hypot(a.x, a.y, a.z);
  return len > 1e-8 ? { x: a.x / len, y: a.y / len, z: a.z / len } : { x: 0, y: 1, z: 0 };
};

export const matIdentity = (): Mat4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

export const matTranslate = (x: number, y: number, z: number): Mat4 => [
  1,
  0,
  0,
  0,
  0,
  1,
  0,
  0,
  0,
  0,
  1,
  0,
  x,
  y,
  z,
  1,
];

export const matScale = (x: number, y: number, z: number): Mat4 => [
  x,
  0,
  0,
  0,
  0,
  y,
  0,
  0,
  0,
  0,
  z,
  0,
  0,
  0,
  0,
  1,
];

export const matRotX = (rad: number): Mat4 => {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
};

export const matRotY = (rad: number): Mat4 => {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
};

export const matRotZ = (rad: number): Mat4 => {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
};

/** Multiply two column-major 4x4 matrices: `a * b`. */
export const matMul = (a: Mat4, b: Mat4): Mat4 => {
  const out = new Array<number>(16).fill(0);
  for (let col = 0; col < 4; col++) {
    const b0 = b[col * 4] ?? 0;
    const b1 = b[col * 4 + 1] ?? 0;
    const b2 = b[col * 4 + 2] ?? 0;
    const b3 = b[col * 4 + 3] ?? 0;
    for (let row = 0; row < 4; row++) {
      out[col * 4 + row] =
        (a[row] ?? 0) * b0 +
        (a[4 + row] ?? 0) * b1 +
        (a[8 + row] ?? 0) * b2 +
        (a[12 + row] ?? 0) * b3;
    }
  }
  return out as unknown as Mat4;
};

/** Compose TRS transform: `T * Ry * Rx * Rz * S`. */
export const matTRS = (
  pos: Vec3 = v3(0, 0, 0),
  rot: Vec3 = v3(0, 0, 0),
  scl: Vec3 = v3(1, 1, 1),
): Mat4 => {
  let m = matTranslate(pos.x, pos.y, pos.z);
  if (rot.y !== 0) m = matMul(m, matRotY(rot.y));
  if (rot.x !== 0) m = matMul(m, matRotX(rot.x));
  if (rot.z !== 0) m = matMul(m, matRotZ(rot.z));
  if (scl.x !== 1 || scl.y !== 1 || scl.z !== 1) m = matMul(m, matScale(scl.x, scl.y, scl.z));
  return m;
};

export const transformPoint = (m: Mat4, p: Vec3): Vec3 => ({
  x: m[0] * p.x + m[4] * p.y + m[8] * p.z + m[12],
  y: m[1] * p.x + m[5] * p.y + m[9] * p.z + m[13],
  z: m[2] * p.x + m[6] * p.y + m[10] * p.z + m[14],
});

/** Transform a normal using the upper-3x3 (valid for uniform scales; re-normalizes). */
export const transformNormal = (m: Mat4, n: Vec3): Vec3 =>
  norm3({
    x: m[0] * n.x + m[4] * n.y + m[8] * n.z,
    y: m[1] * n.x + m[5] * n.y + m[9] * n.z,
    z: m[2] * n.x + m[6] * n.y + m[10] * n.z,
  });
