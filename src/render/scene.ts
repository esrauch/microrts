/**
 * The map in three.js: one tile per square (instanced, so the whole ground is
 * one draw call per terrain), lit from high and to one side so the 2.5D
 * shapes read, and a few placeholder units.
 */
import * as THREE from 'three';
import { type GameMap, type Terrain, walkable } from '../game/map';

const LOOK: Record<Terrain, { colour: number; height: number }> = {
  grass: { colour: 0x6f9a4f, height: 0.2 },
  water: { colour: 0x3a78a8, height: 0.05 },
  rock: { colour: 0x8a8278, height: 1.1 },
};

/** The ground's top at a tile (units stand on it). */
export const groundTop = (t: Terrain): number => LOOK[t].height;

export function buildScene(map: GameMap): THREE.Scene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1b2418);

  scene.add(new THREE.HemisphereLight(0xdfeeff, 0x3a3020, 1.1));
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.6);
  sun.position.set(-20, 40, 15);
  scene.add(sun);

  // Ground: a box per tile, grouped by terrain. Tile (x, y) sits at world (x + ½, z = y + ½).
  const box = new THREE.BoxGeometry(1, 1, 1);
  for (const terrain of Object.keys(LOOK) as Terrain[]) {
    const spots: [number, number][] = [];
    map.tiles.forEach((t, i) => {
      if (t === terrain) spots.push([i % map.width, Math.floor(i / map.width)]);
    });
    if (!spots.length) continue;
    const { colour, height } = LOOK[terrain];
    const tiles = new THREE.InstancedMesh(
      box,
      new THREE.MeshLambertMaterial({ color: colour }),
      spots.length,
    );
    const m = new THREE.Matrix4();
    const tint = new THREE.Color();
    spots.forEach(([x, y], k) => {
      m.makeScale(0.98, height, 0.98).setPosition(x + 0.5, height / 2, y + 0.5);
      tiles.setMatrixAt(k, m);
      // A little per-tile variation so the grid doesn't look flat.
      tiles.setColorAt(k, tint.setHex(colour).multiplyScalar(0.92 + ((x * 7 + y * 13) % 9) * 0.02));
    });
    scene.add(tiles);
  }

  // Placeholder units: a few of each side on open grass near opposite corners.
  const sides = [
    { colour: 0x3d6fd6, from: [2, 2] as const },
    { colour: 0xd64a3d, from: [map.width - 3, map.height - 3] as const },
  ];
  const body = new THREE.CylinderGeometry(0.3, 0.35, 0.6, 12);
  for (const { colour, from } of sides) {
    const material = new THREE.MeshLambertMaterial({ color: colour });
    let placed = 0;
    for (let r = 0; r < 4 && placed < 5; r++)
      for (let dy = -r; dy <= r && placed < 5; dy++)
        for (let dx = -r; dx <= r && placed < 5; dx++) {
          const x = from[0] + dx;
          const y = from[1] + dy;
          if (!walkable(map, x, y)) continue;
          const unit = new THREE.Mesh(body, material);
          unit.position.set(x + 0.5, groundTop('grass') + 0.3, y + 0.5);
          scene.add(unit);
          placed++;
        }
  }
  return scene;
}
