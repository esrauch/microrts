/**
 * Offline HD Gritty Industrial 3D Spritesheet Baker (`public/sprites/hd/`).
 * Bakes all 13 animated/rotating Breakout unit models at 64–136px with 2x2 SSAA,
 * object-space brushed metal weathering, cavity SSAO, warm lava rim-bounce,
 * soft shadows, and team-color masks.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ManifestAnim, ManifestSprite, SpriteManifest } from './bake';
import { renderHdFrame } from './hd_rasterizer';
import { BREAKOUT_HD_MODELS } from './models/breakout_hd';
import { ORC_RHYTHM_HD_MODELS } from './models/orc_rhythm_hd';
import type { SpriteModelSpec } from './models/types';
import { blitFrame, encodePng } from './png';

/** Native retro framebuffer resolution: 22 art pixels per world tile (1:1 pixel parity!). */
const RETRO_TILE_PX = 22;

function bakeHdModel(model: SpriteModelSpec, outDir: string): ManifestSprite {
  const frameSize = Math.max(20, Math.round(model.tiles * RETRO_TILE_PX));
  const framePpu = (model.pixelsPerUnit * frameSize) / model.size;
  const animations: Record<string, ManifestAnim> = {};
  let dirCol = 0;

  for (const anim of model.animations) {
    const directional = model.directions > 1 && !anim.singleDirection;
    animations[anim.name] = {
      col: dirCol,
      rowOffset: 0,
      frames: anim.frames,
      fps: anim.fps,
      loop: anim.loop,
      directional,
    };
    dirCol += anim.frames;
  }

  const cols = Math.max(1, dirCol);
  const rows = model.directions;
  const sheetW = cols * frameSize;
  const sheetH = rows * frameSize;
  const rgbaSheet = new Uint8ClampedArray(sheetW * sheetH * 4);
  const maskSheet = model.hasTeamColor ? new Uint8ClampedArray(sheetW * sheetH * 4) : null;

  for (const anim of model.animations) {
    const meta = animations[anim.name];
    if (!meta) continue;
    const dirCount = meta.directional ? model.directions : 1;
    for (let f = 0; f < anim.frames; f++) {
      const scene = model.build(anim.name, f, anim.frames);
      for (let d = 0; d < dirCount; d++) {
        const rendered = renderHdFrame(scene, {
          size: frameSize,
          pixelsPerUnit: framePpu,
          pivotYFrac: model.pivotYFrac,
          direction: d,
        });
        const col = meta.col + f;
        const row = meta.rowOffset + d;
        blitFrame(rgbaSheet, sheetW, rendered.rgba, frameSize, frameSize, col, row);
        if (maskSheet) {
          blitFrame(maskSheet, sheetW, rendered.mask, frameSize, frameSize, col, row);
        }
      }
    }
  }

  const sheetName = `${model.id}.png`;
  writeFileSync(join(outDir, sheetName), encodePng(sheetW, sheetH, rgbaSheet));

  let maskName: string | undefined;
  if (maskSheet) {
    maskName = `${model.id}.mask.png`;
    writeFileSync(join(outDir, maskName), encodePng(sheetW, sheetH, maskSheet));
  }

  return {
    id: model.id,
    sheet: sheetName,
    ...(maskName ? { mask: maskName } : {}),
    frameWidth: frameSize,
    frameHeight: frameSize,
    tiles: model.tiles,
    pivotX: Math.round(frameSize * 0.5),
    pivotY: Math.round(frameSize * model.pivotYFrac),
    directions: model.directions,
    animations,
  };
}

function main(): void {
  const outDir = join(process.cwd(), 'public', 'sprites', 'hd');
  mkdirSync(outDir, { recursive: true });
  const t0 = performance.now();
  const sprites: Record<string, ManifestSprite> = {};

  const allModels = [...BREAKOUT_HD_MODELS, ...ORC_RHYTHM_HD_MODELS];
  for (const model of allModels) {
    const s0 = performance.now();
    sprites[model.id] = bakeHdModel(model, outDir);
    const ms = Math.round(performance.now() - s0);
    console.log(
      `  baked retro/${model.id} (${sprites[model.id]?.frameWidth}px, ${model.directions} dirs) in ${ms}ms`,
    );
  }

  const manifest: SpriteManifest = {
    version: 4,
    style: 'pixel',
    tilePx: RETRO_TILE_PX,
    entityScale: 1,
    cameraElevationDeg: 60,
    totalDirections: 32,
    storedDirections: 17,
    sprites,
  };
  writeFileSync(join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(
    `Baked ${allModels.length} HD spritesheets in ${((performance.now() - t0) / 1000).toFixed(2)}s`,
  );
}

main();
