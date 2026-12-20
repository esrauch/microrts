/**
 * CHOPPA BLITZ — Sole Live Game Entrypoint.
 * Portrait (3:4, 18x24) Fruit Ninja x Hades x Genji Space Orc Berserker Slasher.
 */
import buildInfo from 'virtual:build-info';
import { EMPTY_ART_BANK, loadPaintedArtBank, type PaintedArtBank } from './render/art_bank';
import { mountChoppaBlitz } from './ui/blitz_controller';

const rawCanvas = document.querySelector<HTMLCanvasElement>('#game');
const rawHudRoot = document.querySelector<HTMLDivElement>('#hud-root');
const buildStamp = document.querySelector<HTMLDivElement>('#build-stamp');
if (!rawCanvas || !rawHudRoot || !buildStamp) {
  throw new Error('index.html is missing #game, #hud-root, or #build-stamp');
}
const canvas: HTMLCanvasElement = rawCanvas;
const hudRoot: HTMLDivElement = rawHudRoot;
const rawCtx = canvas.getContext('2d');
if (!rawCtx) throw new Error('2D canvas context unavailable');
const ctx: CanvasRenderingContext2D = rawCtx;

buildStamp.textContent = `CHOPPA BLITZ · ${buildInfo.commit}${buildInfo.dirty ? '+' : ''}`;
document.title = 'CHOPPA BLITZ · Space Orc Berserker Slasher';

let art: PaintedArtBank = EMPTY_ART_BANK;
void loadPaintedArtBank().then((loaded) => {
  art = loaded;
});

mountChoppaBlitz(canvas, ctx, hudRoot, () => art);
