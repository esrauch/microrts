/** microrts: a small real-time strategy game, top-down 2.5D in three.js. */
import * as THREE from 'three';
import buildInfo from 'virtual:build-info';
import { testMap } from './game/map';
import { makeCameraRig } from './render/camera';
import { buildScene } from './render/scene';

const canvas = document.querySelector<HTMLCanvasElement>('#game');
const hud = document.querySelector<HTMLDivElement>('#hud');
if (!canvas || !hud) throw new Error('index.html is missing #game or #hud');

const map = testMap();
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
const scene = buildScene(map);
const rig = makeCameraRig({ width: map.width, depth: map.height });

const resize = (): void => {
  renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  rig.resize(canvas.clientWidth, canvas.clientHeight);
};
window.addEventListener('resize', resize);
resize();

hud.textContent = `microrts · ${buildInfo.commit}${buildInfo.dirty ? '+' : ''}`;

renderer.setAnimationLoop(() => renderer.render(scene, rig.camera));
