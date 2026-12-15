import buildInfo from 'virtual:build-info';
import { mountBreachBoyz } from './ui/controller';

const canvas = document.getElementById('game') as HTMLCanvasElement | null;
const hudRoot = document.getElementById('hud-root') as HTMLElement | null;
const stampEl = document.getElementById('build-stamp') as HTMLElement | null;

if (stampEl) {
  stampEl.textContent = `BREACH BOYZ · ${buildInfo.commit}${buildInfo.dirty ? '*' : ''}`;
}

if (canvas && hudRoot) {
  mountBreachBoyz(canvas, hudRoot);
}
