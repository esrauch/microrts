/**
 * Runtime loader for our Hybrid HD 2.5D Art Pipeline (`public/art/` + `public/sprites/hd/`):
 * - Painted seamless terrain & lava textures (`terrain_steel_deck`, `terrain_volcanic_ash`, `terrain_lava`).
 * - Painted 60° 2.5D static structures (`prison_hq`, `ally_hq`, `bunker`, `bunker_player`, `factory`, `starport`).
 * - Textured HD 32-direction 3D-baked unit spritesheet bank (`./sprites/hd/manifest.json`).
 */
import { loadSprites, type SpriteBank } from './sprites';

export interface PaintedArtBank {
  readonly terrainSteel: HTMLImageElement | null;
  readonly terrainAsh: HTMLImageElement | null;
  readonly terrainLava: HTMLImageElement | null;
  readonly structures: Readonly<Record<string, HTMLImageElement>>;
  readonly hdSprites: SpriteBank | null;
  readonly version: number;
}

function tryLoadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export const EMPTY_ART_BANK: PaintedArtBank = {
  terrainSteel: null,
  terrainAsh: null,
  terrainLava: null,
  structures: {},
  hdSprites: null,
  version: 0,
};

/** Load all painted textures, painted structures, and HD 3D-baked unit spritesheets. */
export async function loadPaintedArtBank(): Promise<PaintedArtBank> {
  const [
    terrainSteel,
    terrainAsh,
    terrainLava,
    prisonHq,
    allyHq,
    bunker,
    bunkerPlayer,
    factory,
    starport,
    hdSprites,
  ] = await Promise.all([
    tryLoadImage('./art/terrain_steel_deck.png'),
    tryLoadImage('./art/terrain_volcanic_ash.png'),
    tryLoadImage('./art/terrain_lava.png'),
    tryLoadImage('./art/struct_prison_hq.png'),
    tryLoadImage('./art/struct_ally_hq.png'),
    tryLoadImage('./art/struct_bunker.png'),
    tryLoadImage('./art/struct_bunker_player.png'),
    tryLoadImage('./art/struct_factory.png'),
    tryLoadImage('./art/struct_starport.png'),
    loadSprites('./sprites/hd').catch(() => null),
  ]);

  const structures: Record<string, HTMLImageElement> = {};
  if (prisonHq) structures['prison_hq'] = prisonHq;
  if (allyHq) structures['ally_hq'] = allyHq;
  if (bunker) structures['bunker_enemy'] = bunker;
  if (bunkerPlayer) structures['bunker_player'] = bunkerPlayer;
  if (factory) structures['factory'] = factory;
  if (starport) structures['starport'] = starport;

  return {
    terrainSteel,
    terrainAsh,
    terrainLava,
    structures,
    hdSprites,
    version: 1,
  };
}
