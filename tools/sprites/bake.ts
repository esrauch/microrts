/**
 * Offline StarCraft 1–style spritesheet baker.
 * Renders all procedural 3D models at 60° orthographic elevation across 17
 * directions (0..16, North clockwise to South; 17..31 mirrored at runtime),
 * packs lossless PNG sheets + team-color masks, and writes `manifest.json`
 * into `public/sprites/`.
 *
 * Two styles: `pixel` (the default, what the game draws) bakes retro pixel art
 * at its final on-screen size of `ENTITY_PX` pixels per map tile; `cartoon`
 * (`--cartoon`) bakes the earlier large, anti-aliased, cel-shaded frames.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { WORLD_SCALE } from '../../src/game/defs';
import { ENTITY_PX, TILE_PX } from '../../src/render/art';
import { ALL_MODELS } from './models/index';
import type { SpriteModelSpec } from './models/types';
import { blitFrame, encodePng } from './png';
import { renderFrame, renderPixelFrame } from './rasterizer';

export type SpriteStyle = 'pixel' | 'cartoon';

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
  /** How wide the frame is drawn, in map tiles (in the pixel style, `frameWidth / (tilePx * entityScale)`). */
  readonly tiles: number;
  readonly pivotX: number;
  readonly pivotY: number;
  readonly directions: 17 | 1;
  readonly animations: Record<string, ManifestAnim>;
}

export interface SpriteManifest {
  readonly version: number;
  readonly style: SpriteStyle;
  /** Art pixels per map tile of the terrain grid the pixel sheets were baked for. */
  readonly tilePx: number;
  /** How much larger than the terrain grid sprites are drawn (`WORLD_SCALE.entity` at bake time). */
  readonly entityScale: number;
  readonly cameraElevationDeg: number;
  readonly totalDirections: 32;
  readonly storedDirections: 17;
  readonly sprites: Record<string, ManifestSprite>;
}

function bakeModel(model: SpriteModelSpec, outDir: string, style: SpriteStyle): ManifestSprite {
  // The pixel style bakes each frame at exactly the size it is drawn, so it needs no scaling.
  const size = style === 'pixel' ? Math.max(8, Math.round(model.tiles * ENTITY_PX)) : model.size;
  const spec: SpriteModelSpec = {
    ...model,
    size,
    pixelsPerUnit: (model.pixelsPerUnit * size) / model.size,
  };
  const render = style === 'pixel' ? renderPixelFrame : renderFrame;
  const animations: Record<string, ManifestAnim> = {};
  let dirCol = 0;
  let extraRows = 0;
  let maxSingleCols = 0;

  for (const anim of spec.animations) {
    const directional = spec.directions > 1 && !anim.singleDirection;
    if (directional) {
      animations[anim.name] = {
        col: dirCol,
        rowOffset: 0,
        frames: anim.frames,
        fps: anim.fps,
        loop: anim.loop,
        directional: true,
      };
      dirCol += anim.frames;
    } else if (spec.directions > 1 && anim.singleDirection) {
      animations[anim.name] = {
        col: 0,
        rowOffset: spec.directions + extraRows,
        frames: anim.frames,
        fps: anim.fps,
        loop: anim.loop,
        directional: false,
      };
      extraRows += 1;
      maxSingleCols = Math.max(maxSingleCols, anim.frames);
    } else {
      animations[anim.name] = {
        col: dirCol,
        rowOffset: 0,
        frames: anim.frames,
        fps: anim.fps,
        loop: anim.loop,
        directional: false,
      };
      dirCol += anim.frames;
    }
  }

  const cols = Math.max(1, dirCol, maxSingleCols);
  const rows = spec.directions + extraRows;
  const sheetW = cols * spec.size;
  const sheetH = rows * spec.size;

  const rgbaSheet = new Uint8ClampedArray(sheetW * sheetH * 4);
  const maskSheet = spec.hasTeamColor ? new Uint8ClampedArray(sheetW * sheetH * 4) : null;

  for (const anim of spec.animations) {
    const meta = animations[anim.name];
    if (!meta) continue;
    const dirCount = meta.directional ? spec.directions : 1;

    for (let f = 0; f < anim.frames; f++) {
      const scene = spec.build(anim.name, f, anim.frames);
      for (let d = 0; d < dirCount; d++) {
        const rendered = render(scene, {
          size: spec.size,
          pixelsPerUnit: spec.pixelsPerUnit,
          pivotYFrac: spec.pivotYFrac,
          direction: d,
        });
        blitFrame(
          rgbaSheet,
          sheetW,
          rendered.rgba,
          spec.size,
          spec.size,
          meta.col + f,
          meta.rowOffset + d,
        );
        if (maskSheet) {
          blitFrame(
            maskSheet,
            sheetW,
            rendered.mask,
            spec.size,
            spec.size,
            meta.col + f,
            meta.rowOffset + d,
          );
        }
      }
    }
  }

  const sheetFile = `${spec.id}.png`;
  writeFileSync(join(outDir, sheetFile), encodePng(sheetW, sheetH, rgbaSheet));

  let maskFile: string | undefined;
  if (maskSheet) {
    maskFile = `${spec.id}.mask.png`;
    writeFileSync(join(outDir, maskFile), encodePng(sheetW, sheetH, maskSheet));
  }

  return {
    id: spec.id,
    sheet: sheetFile,
    ...(maskFile ? { mask: maskFile } : {}),
    frameWidth: spec.size,
    frameHeight: spec.size,
    tiles: style === 'pixel' ? spec.size / ENTITY_PX : spec.tiles,
    pivotX: Math.round(spec.size * 0.5),
    pivotY: Math.round(spec.size * spec.pivotYFrac),
    directions: spec.directions,
    animations,
  };
}

function writePreviewHtml(outDir: string, style: SpriteStyle): void {
  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>microrts · Sprite Turntable Preview</title>
    <style>
      body { margin: 0; padding: 16px; background: #182019; color: #dbe6d4; font-family: system-ui, sans-serif; }
      header { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-bottom: 16px; }
      button, select { background: #263327; color: #dbe6d4; border: 1px solid #415543; padding: 6px 10px; border-radius: 6px; cursor: pointer; }
      button.active { background: #3d78e8; border-color: #6ea0ff; color: #fff; }
      .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 12px; }
      .card { background: #212c22; border: 1px solid #324234; border-radius: 10px; padding: 10px; text-align: center; }
      canvas { display: block; margin: 0 auto; background: radial-gradient(circle at 50% 65%, #3d5235 0%, #263522 75%); border-radius: 8px; }
      .meta { font-size: 12px; opacity: 0.8; margin-top: 6px; }
    </style>
  </head>
  <body>
    <header>
      <strong>Sprite Preview (${style} · 60° ortho · 32 dirs / 17 stored)</strong>
      <label>Team:
        <select id="team">
          <option value="player">Player (Blue)</option>
          <option value="enemy">Enemy (Red)</option>
          <option value="neutral">Neutral (Amber)</option>
        </select>
      </label>
      <label>Anim:
        <select id="anim">
          <option value="walk">walk / active</option>
          <option value="attack">attack / mine</option>
          <option value="idle">idle</option>
          <option value="death">death / burst</option>
          <option value="build">build</option>
        </select>
      </label>
      <button id="spin" class="active">Auto-Rotate 32 Dirs</button>
    </header>
    <div id="grid" class="grid"></div>
    <script type="module">
      const TEAM_COLORS = { player: [61, 120, 232], enemy: [217, 72, 59], neutral: [217, 164, 65] };
      const res = await fetch('./manifest.json');
      const manifest = await res.json();
      const loadImg = (src) => new Promise((ok, err) => { const i = new Image(); i.onload = () => ok(i); i.onerror = err; i.src = src; });

      const entries = await Promise.all(
        Object.values(manifest.sprites).map(async (s) => ({
          meta: s,
          base: await loadImg('./' + s.sheet),
          mask: s.mask ? await loadImg('./' + s.mask) : null,
          tinted: {},
        })),
      );

      function getSheet(entry, team) {
        if (!entry.mask) return entry.base;
        if (entry.tinted[team]) return entry.tinted[team];
        const c = document.createElement('canvas');
        c.width = entry.base.width;
        c.height = entry.base.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(entry.base, 0, 0);
        const img = ctx.getImageData(0, 0, c.width, c.height);
        const mc = document.createElement('canvas');
        mc.width = c.width;
        mc.height = c.height;
        const mctx = mc.getContext('2d');
        mctx.drawImage(entry.mask, 0, 0);
        const mdata = mctx.getImageData(0, 0, c.width, c.height).data;
        const [tr, tg, tb] = TEAM_COLORS[team];
        const d = img.data;
        for (let i = 0; i < d.length; i += 4) {
          const ma = mdata[i + 3] / 255;
          if (ma <= 0) continue;
          const lum = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
          const nr = Math.min(255, Math.round(tr * lum * 1.45));
          const ng = Math.min(255, Math.round(tg * lum * 1.45));
          const nb = Math.min(255, Math.round(tb * lum * 1.45));
          d[i] = Math.round(d[i] * (1 - ma) + nr * ma);
          d[i + 1] = Math.round(d[i + 1] * (1 - ma) + ng * ma);
          d[i + 2] = Math.round(d[i + 2] * (1 - ma) + nb * ma);
        }
        ctx.putImageData(img, 0, 0);
        entry.tinted[team] = c;
        return c;
      }

      const grid = document.getElementById('grid');
      const cards = entries.map((entry) => {
        const div = document.createElement('div');
        div.className = 'card';
        const cv = document.createElement('canvas');
        cv.width = 160;
        cv.height = 160;
        const label = document.createElement('div');
        label.className = 'meta';
        div.append(cv, label);
        grid.append(div);
        const ctx = cv.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        return { entry, cv, ctx, label };
      });

      const teamSel = document.getElementById('team');
      const animSel = document.getElementById('anim');
      const spinBtn = document.getElementById('spin');
      let spinning = true;
      spinBtn.onclick = () => { spinning = !spinning; spinBtn.classList.toggle('active', spinning); };

      const start = performance.now();
      function tick(now) {
        const elapsed = (now - start) / 1000;
        const dir32 = spinning ? Math.floor(elapsed * 6) % 32 : 10;
        const row = dir32 <= 16 ? dir32 : 32 - dir32;
        const flipX = dir32 > 16;
        const team = teamSel.value;
        const wanted = animSel.value;

        for (const { entry, cv, ctx, label } of cards) {
          const m = entry.meta;
          const animName =
            m.animations[wanted] ? wanted
            : wanted === 'walk' && m.animations.active ? 'active'
            : wanted === 'attack' && m.animations.mine ? 'mine'
            : wanted === 'death' && m.animations.burst ? 'burst'
            : Object.keys(m.animations)[0];
          const a = m.animations[animName];
          const frame = Math.floor(elapsed * a.fps) % a.frames;
          const sheet = getSheet(entry, team);
          ctx.clearRect(0, 0, cv.width, cv.height);
          ctx.save();
          ctx.translate(cv.width / 2, cv.height * 0.68);
          if (a.directional && flipX) ctx.scale(-1, 1);
          const scale = m.frameWidth >= 150 ? 150 / m.frameWidth : Math.floor(150 / m.frameWidth);
          const sx = (a.col + frame) * m.frameWidth;
          const sy = (a.directional ? a.rowOffset + row : a.rowOffset) * m.frameHeight;
          ctx.drawImage(
            sheet,
            sx,
            sy,
            m.frameWidth,
            m.frameHeight,
            -m.pivotX * scale,
            -m.pivotY * scale,
            m.frameWidth * scale,
            m.frameHeight * scale,
          );
          ctx.restore();
          label.textContent = m.id + ' · ' + animName + (a.directional ? ' · dir ' + dir32 + (flipX ? ' (flip)' : '') : '');
        }
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    </script>
  </body>
</html>
`;
  writeFileSync(join(outDir, 'preview.html'), html);
}

export function bakeAll(
  outDir = join(process.cwd(), 'public', 'sprites'),
  style: SpriteStyle = 'pixel',
): SpriteManifest {
  mkdirSync(outDir, { recursive: true });
  const t0 = performance.now();
  const sprites: Record<string, ManifestSprite> = {};

  for (const model of ALL_MODELS) {
    const ms0 = performance.now();
    sprites[model.id] = bakeModel(model, outDir, style);
    const dt = (performance.now() - ms0).toFixed(0);
    console.log(
      `  baked ${model.id.padEnd(14)} (${model.directions} dir, ${sprites[model.id]?.frameWidth}px) in ${dt}ms`,
    );
  }

  const manifest: SpriteManifest = {
    version: 2,
    style,
    tilePx: TILE_PX,
    entityScale: WORLD_SCALE.entity,
    cameraElevationDeg: 60,
    totalDirections: 32,
    storedDirections: 17,
    sprites,
  };
  writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  writePreviewHtml(outDir, style);

  const totalSec = ((performance.now() - t0) / 1000).toFixed(2);
  console.log(`Baked ${ALL_MODELS.length} spritesheets into ${outDir} in ${totalSec}s.`);
  return manifest;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  bakeAll(undefined, process.argv.includes('--cartoon') ? 'cartoon' : 'pixel');
}
