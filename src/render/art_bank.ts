/**
 * Runtime loader for our Hybrid HD 2.5D Art Pipeline (`public/art/` + `public/sprites/hd/`):
 * - Painted seamless terrain & lava textures (`terrain_steel_deck`, `terrain_volcanic_ash`, `terrain_lava`).
 * - Painted 60° 2.5D static structures (`prison_hq`, `ally_hq`, `bunker`, `bunker_player`, `factory`, `starport`).
 * - Painted SC1-Remastered raster VFX flipbooks & battle-scar decal sheets (`public/art/vfx/`).
 * - Textured HD 32-direction 3D-baked unit spritesheet bank (`./sprites/hd/manifest.json`).
 */
import { loadSprites, type SpriteBank } from './sprites';

export interface VfxArtSheets {
  /** 4x2 (8-frame) volumetric fiery explosion flipbook */
  readonly explosion: HTMLImageElement | null;
  /** 4x2 (8-frame) towering tactical nuclear mushroom cloud flipbook */
  readonly nuke: HTMLImageElement | null;
  /** 2x2 (4-frame) horizontal roaring Hellion flamethrower jet flipbook */
  readonly flamethrower: HTMLImageElement | null;
  /** 2x2 attack sheet: [0]=ballistic muzzle, [1]=cyan plasma muzzle, [2]=armor sparks, [3]=psionic violet burst */
  readonly muzzleHit: HTMLImageElement | null;
  /** 2x2 organic dark billowing smoke puffs */
  readonly smoke: HTMLImageElement | null;
  /** 2x2 top-down ground decals: [0]=tank crater, [1]=nuke crater, [2]=burn scorch, [3]=charred wreckage */
  readonly craters: HTMLImageElement | null;
}

export interface CrusadeArtSprites {
  readonly orcCamp: HTMLImageElement | null;
  readonly orcOutpost: HTMLImageElement | null;
  readonly voidMaw: HTMLImageElement | null;
}

export interface PaintedArtBank {
  readonly terrainSteel: HTMLImageElement | null;
  readonly terrainAsh: HTMLImageElement | null;
  readonly terrainLava: HTMLImageElement | null;
  readonly structures: Readonly<Record<string, HTMLImageElement>>;
  readonly crusade: CrusadeArtSprites;
  readonly vfx: VfxArtSheets;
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
  crusade: {
    orcCamp: null,
    orcOutpost: null,
    voidMaw: null,
  },
  vfx: {
    explosion: null,
    nuke: null,
    flamethrower: null,
    muzzleHit: null,
    smoke: null,
    craters: null,
  },
  hdSprites: null,
  version: 0,
};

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
    vfxExplosion,
    vfxNuke,
    vfxFlamethrower,
    vfxMuzzleHit,
    vfxSmoke,
    vfxCraters,
    orcCamp,
    orcOutpost,
    voidMaw,
    hdSprites,
  ] = await Promise.all([
    tryLoadImage('./art/retro/terrain_steel_deck.png'),
    tryLoadImage('./art/retro/terrain_volcanic_ash.png'),
    tryLoadImage('./art/retro/terrain_lava.png'),
    tryLoadImage('./art/retro/struct_prison_hq.png'),
    tryLoadImage('./art/retro/struct_ally_hq.png'),
    tryLoadImage('./art/retro/struct_bunker.png'),
    tryLoadImage('./art/retro/struct_bunker_player.png'),
    tryLoadImage('./art/retro/struct_factory.png'),
    tryLoadImage('./art/retro/struct_starport.png'),
    tryLoadImage('./art/retro/vfx/vfx_explosion_fire.png'),
    tryLoadImage('./art/retro/vfx/vfx_nuke_blast.png'),
    tryLoadImage('./art/retro/vfx/vfx_flamethrower.png'),
    tryLoadImage('./art/retro/vfx/vfx_muzzle_and_hit.png'),
    tryLoadImage('./art/retro/vfx/vfx_smoke_plume.png'),
    tryLoadImage('./art/retro/vfx/vfx_crater_decal.png'),
    tryLoadImage('./art/crusade/struct_orc_camp.png'),
    tryLoadImage('./art/crusade/struct_orc_outpost.png'),
    tryLoadImage('./art/crusade/boss_void_maw.png'),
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
    crusade: {
      orcCamp,
      orcOutpost,
      voidMaw,
    },
    vfx: {
      explosion: vfxExplosion,
      nuke: vfxNuke,
      flamethrower: vfxFlamethrower,
      muzzleHit: vfxMuzzleHit,
      smoke: vfxSmoke,
      craters: vfxCraters,
    },
    hdSprites,
    version: 1,
  };
}
