import { describe, expect, it } from 'vitest';
import { testMap } from '../src/game/map';
import { paintTerrain } from '../src/render/terrain';

describe('pixel terrain', () => {
  it('paints every pixel of the map, the same way every time', () => {
    const map = testMap();
    const a = paintTerrain(map, 16);
    expect(a.length).toBe(map.width * 16 * map.height * 16 * 4);
    expect(a).toEqual(paintTerrain(map, 16));
    for (let i = 3; i < a.length; i += 4) {
      if (a[i] !== 255) throw new Error(`pixel ${(i - 3) / 4} is not opaque`);
    }
  });
});
