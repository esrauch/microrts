import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { makeCameraRig } from '../src/render/camera';

describe('the fixed camera', () => {
  // A phone in portrait, a desktop window, and a square one.
  it.each([
    [390, 844],
    [1280, 800],
    [600, 600],
  ])('frames the whole map on a %ix%i screen', (w, h) => {
    const rig = makeCameraRig({ width: 12, depth: 20 });
    rig.resize(w, h);
    for (const [x, z] of [
      [0, 0],
      [12, 0],
      [0, 20],
      [12, 20],
    ] as const) {
      const p = new THREE.Vector3(x, 0, z).project(rig.camera);
      expect(Math.abs(p.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(p.y)).toBeLessThanOrEqual(1);
    }
  });
});
