/**
 * Runtime 2D Canvas sprite bank for StarCraft 1–style spritesheets:
 * - Loads `manifest.json` + pre-rendered PNG sheets from `./sprites/`.
 * - Maps any world heading (radians) to 32 compass directions, indexing rows
 *   0..16 directly and mirroring 17..31 horizontally (`flipX = true`).
 * - Pre-bakes team-colored offscreen canvases (`player`, `enemy`, `neutral`)
 *   from each sprite's `.mask.png` once at startup for zero per-frame tint cost.
 */

export type SpriteTeam = 'player' | 'enemy' | 'neutral';

export interface ManifestAnim {
  readonly col: number;
  readonly rowOffset: number;
  readonly frames: number;
  readonly fps: number;
  readonly loop: boolean;
  readonly directional: boolean;
}

export interface ManifestSprite {
  readonly id: string;
  readonly sheet: string;
  readonly mask?: string;
  readonly frameWidth: number;
  readonly frameHeight: number;
  /** How wide the frame is drawn, in map tiles. */
  readonly tiles: number;
  readonly pivotX: number;
  readonly pivotY: number;
  readonly directions: 17 | 1;
  readonly animations: Record<string, ManifestAnim>;
}

export interface SpriteManifest {
  readonly version: number;
  readonly style: 'pixel' | 'cartoon';
  /** Art pixels per map tile of the terrain grid the pixel sheets were baked for. */
  readonly tilePx: number;
  /** How much larger than the terrain grid sprites are drawn (`WORLD_SCALE.entity` at bake time). */
  readonly entityScale: number;
  readonly cameraElevationDeg: number;
  readonly totalDirections: 32;
  readonly storedDirections: 17;
  readonly sprites: Record<string, ManifestSprite>;
}

export interface FacingLookup {
  /** Compass direction `0..31` (0 = North, 8 = East, 16 = South, 24 = West). */
  readonly dir32: number;
  /** Stored spritesheet row `0..16`. */
  readonly row: number;
  /** True when the sprite must be horizontally mirrored (`dir32 > 16`). */
  readonly flipX: boolean;
}

export const TEAM_RGB: Record<SpriteTeam, readonly [number, number, number]> = {
  player: [61, 120, 232],
  enemy: [217, 72, 59],
  neutral: [217, 164, 65],
};

/**
 * Convert a 2D map heading in radians (`Math.atan2(dy, dx)`, where `-π/2` is
 * North/up, `0` is East/right, `+π/2` is South/down, `π` is West/left) into
 * StarCraft 1's 32-direction facing + 17-row mirror lookup.
 */
export function angleToDirection(radians: number): FacingLookup {
  // Shift so North (-π/2) maps to 0, increasing clockwise.
  const cw = radians + Math.PI / 2;
  const norm = ((cw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const dir32 = Math.round((norm / (Math.PI * 2)) * 32) % 32;
  if (dir32 <= 16) {
    return { dir32, row: dir32, flipX: false };
  }
  return { dir32, row: 32 - dir32, flipX: true };
}

/** Compute the discrete frame index (`0..anim.frames - 1`) at `elapsedSeconds`. */
export function sampleAnimFrame(anim: ManifestAnim, elapsedSeconds: number): number {
  if (anim.frames <= 1 || anim.fps <= 0) return 0;
  const raw = Math.floor(Math.max(0, elapsedSeconds) * anim.fps);
  return anim.loop ? raw % anim.frames : Math.min(anim.frames - 1, raw);
}

interface LoadedSprite {
  readonly meta: ManifestSprite;
  readonly base: HTMLImageElement;
  readonly mask: HTMLImageElement | null;
  readonly tinted: Partial<Record<SpriteTeam, HTMLCanvasElement>>;
}

export interface SpriteBank {
  readonly manifest: SpriteManifest;
  readonly sprites: Readonly<Record<string, LoadedSprite>>;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load sprite image: ${url}`));
    img.src = url;
  });
}

/**
 * Load `manifest.json` and spritesheets from `basePath` (default `'./sprites'`).
 * Fault-tolerant per sprite so one failed image never blanks the entire bank.
 * Pass `onlyIds` to fast-load a subset (e.g. the 9 Rhythm sprites in <150ms).
 */
export async function loadSprites(
  basePath = './sprites',
  onlyIds?: readonly string[],
): Promise<SpriteBank> {
  const res = await fetch(`${basePath}/manifest.json`);
  if (!res.ok) throw new Error(`Failed to load sprite manifest (${res.status})`);
  const manifest = (await res.json()) as SpriteManifest;

  const filterSet = onlyIds ? new Set(onlyIds) : null;
  const targets = Object.values(manifest.sprites).filter(
    (meta) => !filterSet || filterSet.has(meta.id),
  );

  const settled = await Promise.all(
    targets.map(async (meta): Promise<readonly [string, LoadedSprite] | null> => {
      try {
        const [base, mask] = await Promise.all([
          loadImage(`${basePath}/${meta.sheet}`),
          meta.mask
            ? loadImage(`${basePath}/${meta.mask}`).catch(() => null)
            : Promise.resolve(null),
        ]);
        return [meta.id, { meta, base, mask, tinted: {} }] as const;
      } catch {
        return null;
      }
    }),
  );

  const valid = settled.filter((entry): entry is readonly [string, LoadedSprite] => entry !== null);
  return {
    manifest,
    sprites: Object.fromEntries(valid),
  };
}

function getTeamSheet(entry: LoadedSprite, team: SpriteTeam): HTMLImageElement | HTMLCanvasElement {
  if (!entry.mask) return entry.base;
  const cached = entry.tinted[team];
  if (cached) return cached;

  const w = entry.base.width;
  const h = entry.base.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return entry.base;

  ctx.drawImage(entry.base, 0, 0);
  const img = ctx.getImageData(0, 0, w, h);

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = w;
  maskCanvas.height = h;
  const mctx = maskCanvas.getContext('2d');
  if (!mctx) return entry.base;
  mctx.drawImage(entry.mask, 0, 0);
  const mdata = mctx.getImageData(0, 0, w, h).data;

  const [tr, tg, tb] = TEAM_RGB[team];
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const ma = (mdata[i + 3] ?? 0) / 255;
    if (ma <= 0) continue;
    const r = d[i] ?? 0;
    const g = d[i + 1] ?? 0;
    const b = d[i + 2] ?? 0;
    const lum = (r * 0.3 + g * 0.59 + b * 0.11) / 255;
    const nr = Math.min(255, Math.round(tr * lum * 1.45));
    const ng = Math.min(255, Math.round(tg * lum * 1.45));
    const nb = Math.min(255, Math.round(tb * lum * 1.45));
    d[i] = Math.round(r * (1 - ma) + nr * ma);
    d[i + 1] = Math.round(g * (1 - ma) + ng * ma);
    d[i + 2] = Math.round(b * (1 - ma) + nb * ma);
  }
  ctx.putImageData(img, 0, 0);
  entry.tinted[team] = canvas;
  return canvas;
}

export interface DrawSpriteSpec {
  readonly id: string;
  readonly anim: string;
  readonly elapsedSeconds: number;
  /** Heading in radians (`Math.atan2(dy, dx)`). Ignored for non-directional animations. */
  readonly heading?: number;
  readonly team?: SpriteTeam;
  /** Screen X of the sprite's ground pivot. */
  readonly x: number;
  /** Screen Y of the sprite's ground pivot. */
  readonly y: number;
  /** Screen pixels per map tile; the sprite is drawn `tiles` tiles wide. */
  readonly tileSize: number;
}

/** Draw a single animated, direction-mapped, team-colored sprite onto a 2D canvas. */
export function drawSprite(
  ctx: CanvasRenderingContext2D,
  bank: SpriteBank,
  spec: DrawSpriteSpec,
): void {
  const entry = bank.sprites[spec.id];
  if (!entry) return;
  const anim = entry.meta.animations[spec.anim] ?? entry.meta.animations['idle'];
  if (!anim) return;

  const frame = sampleAnimFrame(anim, spec.elapsedSeconds);
  const facing = anim.directional ? angleToDirection(spec.heading ?? -Math.PI / 2) : null;
  const srcCol = anim.col + frame;
  const srcRow = facing ? anim.rowOffset + facing.row : anim.rowOffset;
  const raw = (spec.tileSize * entry.meta.tiles) / entry.meta.frameWidth;
  // Sheets are baked to draw at exactly 1:1; don't let floating-point dust (0.9999…) resample them.
  const scale = Math.abs(raw - Math.round(raw)) < 1e-6 ? Math.round(raw) : raw;
  const sheet = getTeamSheet(entry, spec.team ?? 'player');

  ctx.save();
  // Whole pixels, so pixel-art sprites stay on the pixel grid.
  ctx.translate(Math.round(spec.x), Math.round(spec.y));
  if (facing?.flipX) ctx.scale(-1, 1);
  ctx.drawImage(
    sheet,
    srcCol * entry.meta.frameWidth,
    srcRow * entry.meta.frameHeight,
    entry.meta.frameWidth,
    entry.meta.frameHeight,
    -entry.meta.pivotX * scale,
    -entry.meta.pivotY * scale,
    entry.meta.frameWidth * scale,
    entry.meta.frameHeight * scale,
  );
  ctx.restore();
}
