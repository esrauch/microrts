/**
 * Hard-edged drawing on the low-resolution world buffer. Canvas paths are
 * always anti-aliased, which turns into blurry blocks once the buffer is
 * scaled up, so rings, lines and dithered fills are plotted pixel by pixel.
 */

/** Points on a circle of radius `r` around the origin (midpoint algorithm), in angle order. */
function circlePoints(r: number): [number, number][] {
  const rr = Math.max(0, Math.round(r));
  const octant: [number, number][] = [];
  let x = rr;
  let err = 1 - rr;
  for (let y = 0; y <= x && y <= rr; y++) {
    octant.push([x, y]);
    if (err < 0) {
      err += 2 * y + 3;
    } else {
      x--;
      err += 2 * (y - x) + 3;
    }
  }
  // Mirror the octant into all eight, then order by angle so dashes and arcs follow the ring.
  const seen = new Set<string>();
  const points: [number, number][] = [];
  for (const [a, b] of octant) {
    for (const [px, py] of [
      [a, b],
      [b, a],
      [-b, a],
      [-a, b],
      [-a, -b],
      [-b, -a],
      [b, -a],
      [a, -b],
    ] as const) {
      const key = `${px},${py}`;
      if (seen.has(key)) continue;
      seen.add(key);
      points.push([px, py]);
    }
  }
  const angle = ([px, py]: [number, number]): number => {
    // Clockwise from north, `0..2π`.
    const a = Math.atan2(px, -py);
    return a < 0 ? a + Math.PI * 2 : a;
  };
  return points.sort((p, q) => angle(p) - angle(q));
}

export interface RingStyle {
  /** Draw `on` pixels then skip `off`, around the ring. */
  readonly dash?: readonly [on: number, off: number];
  /** Only draw this share (`0..1`) of the ring, clockwise from north. */
  readonly sweep?: number;
}

/** A 1px ring. */
export function pixelRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  style: RingStyle = {},
): void {
  const ox = Math.round(cx);
  const oy = Math.round(cy);
  const points = circlePoints(r);
  const limit = Math.round(points.length * Math.max(0, Math.min(1, style.sweep ?? 1)));
  ctx.fillStyle = color;
  for (let i = 0; i < limit; i++) {
    if (style.dash && i % (style.dash[0] + style.dash[1]) >= style.dash[0]) continue;
    const p = points[i];
    if (p) ctx.fillRect(ox + p[0], oy + p[1], 1, 1);
  }
}

/** A filled disc; `dither` fills every other pixel in a checkerboard, the classic retro transparency. */
export function pixelDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  dither = false,
): void {
  const ox = Math.round(cx);
  const oy = Math.round(cy);
  const rr = Math.max(0, Math.round(r));
  ctx.fillStyle = color;
  for (let dy = -rr; dy <= rr; dy++) {
    const half = Math.floor(Math.sqrt(rr * rr - dy * dy + rr * 0.8));
    if (!dither) {
      ctx.fillRect(ox - half, oy + dy, half * 2 + 1, 1);
      continue;
    }
    for (let dx = -half; dx <= half; dx++) {
      if (((ox + dx + oy + dy) & 1) === 0) ctx.fillRect(ox + dx, oy + dy, 1, 1);
    }
  }
}

/** A 1px line (Bresenham). */
export function pixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
): void {
  let x = Math.round(x0);
  let y = Math.round(y0);
  const tx = Math.round(x1);
  const ty = Math.round(y1);
  const dx = Math.abs(tx - x);
  const dy = -Math.abs(ty - y);
  const sx = x < tx ? 1 : -1;
  const sy = y < ty ? 1 : -1;
  let err = dx + dy;
  ctx.fillStyle = color;
  // A line visits at most dx + |dy| + 1 pixels.
  for (let i = 0; i <= dx - dy; i++) {
    ctx.fillRect(x, y, 1, 1);
    if (x === tx && y === ty) return;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

/** A bar with a 1px dark border, filled to `frac`. */
export function pixelBar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  width: number,
  frac: number,
  color: string,
): void {
  const w = Math.max(3, Math.round(width));
  const x = Math.round(cx - w / 2);
  const top = Math.round(y);
  ctx.fillStyle = '#141820';
  ctx.fillRect(x - 1, top - 1, w + 2, 4);
  ctx.fillStyle = '#2d333d';
  ctx.fillRect(x, top, w, 2);
  ctx.fillStyle = color;
  ctx.fillRect(x, top, Math.round(w * Math.max(0, Math.min(1, frac))), 2);
}
