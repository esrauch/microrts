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

export interface RhythmArtBank {
  /** 4-frame 58x58 Warboss strip: [0]=march L, [1]=march R, [2]=blaster fire, [3]=overhead chant */
  readonly orcBoss: HTMLImageElement | null;
  /** 4-frame 54x54 War-Drummer strip: [0]=clubs up, [1]=left slam, [2]=right slam, [3]=double smash */
  readonly orcDrummer: HTMLImageElement | null;
  /** 3-frame 46x46 Orc Raider strip: [0]=march, [1]=pistol fire, [2]=overhead chant */
  readonly orcRaider: HTMLImageElement | null;
  /** 2-frame 52x52 Orc Gunner strip: [0]=braced march, [1]=rotary cannon roar */
  readonly orcGunner: HTMLImageElement | null;
  /** 3-frame 108x108 Plague Sovereign Boss strip: [0]=idle, [1]=plasma blast, [2]=staggered weakspot */
  readonly rivalBoss: HTMLImageElement | null;
  /** 2-frame 68x68 Rival Bunker strip: [0]=idle slit, [1]=twin cannon blast */
  readonly rivalBunker: HTMLImageElement | null;
  /** 2-frame 46x46 Rival Trooper strip: [0]=aiming, [1]=green plasma volley */
  readonly rivalTrooper: HTMLImageElement | null;
  /** 2-frame 62x62 Orc Prison Cell strip: [0]=locked cage, [1]=smashed open */
  readonly orcCell: HTMLImageElement | null;
  /** 2-frame 54x54 Rival Searchlight strip: [0]=sweep left, [1]=sweep right */
  readonly rivalSearchlight: HTMLImageElement | null;
  /** 4-frame 46x46 Battlefield Props strip: [0]=barricade, [1]=tank wreck, [2]=orc banner, [3]=crater */
  readonly props: HTMLImageElement | null;
  /** 3 seamless scrolling 224x224 vertical biome tracks (Stage 1 Trench, Stage 2 Foundry, Stage 3 Altar) */
  readonly biomes: readonly [
    HTMLImageElement | null,
    HTMLImageElement | null,
    HTMLImageElement | null,
  ];
  /** 3 fortified 224x56 top bastion horizon walls matching Stages 1-3 */
  readonly horizons: readonly [
    HTMLImageElement | null,
    HTMLImageElement | null,
    HTMLImageElement | null,
  ];
}

export interface PaintedArtBank {
  readonly terrainSteel: HTMLImageElement | null;
  readonly terrainAsh: HTMLImageElement | null;
  readonly terrainLava: HTMLImageElement | null;
  readonly structures: Readonly<Record<string, HTMLImageElement>>;
  readonly vfx: VfxArtSheets;
  readonly hdSprites: SpriteBank | null;
  readonly rhythm: RhythmArtBank;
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

export const EMPTY_RHYTHM_ART: RhythmArtBank = {
  orcBoss: null,
  orcDrummer: null,
  orcRaider: null,
  orcGunner: null,
  rivalBoss: null,
  rivalBunker: null,
  rivalTrooper: null,
  orcCell: null,
  rivalSearchlight: null,
  props: null,
  biomes: [null, null, null],
  horizons: [null, null, null],
};

export const EMPTY_ART_BANK: PaintedArtBank = {
  terrainSteel: null,
  terrainAsh: null,
  terrainLava: null,
  structures: {},
  vfx: {
    explosion: null,
    nuke: null,
    flamethrower: null,
    muzzleHit: null,
    smoke: null,
    craters: null,
  },
  hdSprites: null,
  rhythm: EMPTY_RHYTHM_ART,
  version: 0,
};

async function loadRhythmSheets(): Promise<RhythmArtBank> {
  const [
    orcBoss,
    orcDrummer,
    orcRaider,
    orcGunner,
    rivalBoss,
    rivalBunker,
    rivalTrooper,
    orcCell,
    rivalSearchlight,
    props,
    biomeS1,
    biomeS2,
    biomeS3,
    horizonS1,
    horizonS2,
    horizonS3,
  ] = await Promise.all([
    tryLoadImage('./art/rhythm/orc_boss.png'),
    tryLoadImage('./art/rhythm/orc_drummer.png'),
    tryLoadImage('./art/rhythm/orc_raider.png'),
    tryLoadImage('./art/rhythm/orc_gunner.png'),
    tryLoadImage('./art/rhythm/rival_boss.png'),
    tryLoadImage('./art/rhythm/rival_bunker.png'),
    tryLoadImage('./art/rhythm/rival_trooper.png'),
    tryLoadImage('./art/rhythm/orc_cell.png'),
    tryLoadImage('./art/rhythm/rival_searchlight.png'),
    tryLoadImage('./art/rhythm/props.png'),
    tryLoadImage('./art/rhythm/biome_s1_trench.png'),
    tryLoadImage('./art/rhythm/biome_s2_foundry.png'),
    tryLoadImage('./art/rhythm/biome_s3_altar.png'),
    tryLoadImage('./art/rhythm/horizon_s1.png'),
    tryLoadImage('./art/rhythm/horizon_s2.png'),
    tryLoadImage('./art/rhythm/horizon_s3.png'),
  ]);

  return {
    orcBoss,
    orcDrummer,
    orcRaider,
    orcGunner,
    rivalBoss,
    rivalBunker,
    rivalTrooper,
    orcCell,
    rivalSearchlight,
    props,
    biomes: [biomeS1, biomeS2, biomeS3],
    horizons: [horizonS1, horizonS2, horizonS3],
  };
}

/**
 * Fast-path loader for Space Orc Rhythm Commander: downloads ONLY the 16 dedicated
 * 3/4 Metal Slug pixel-art sheets + 4 retro VFX flipbooks (~20 tiny PNGs)
 * so the portrait battlefield paints almost instantly even on slow mobile networks.
 */
export async function loadRhythmArtBank(): Promise<PaintedArtBank> {
  const [rhythm, vfxExplosion, vfxNuke, vfxMuzzleHit, vfxSmoke] = await Promise.all([
    loadRhythmSheets(),
    tryLoadImage('./art/retro/vfx/vfx_explosion_fire.png'),
    tryLoadImage('./art/retro/vfx/vfx_nuke_blast.png'),
    tryLoadImage('./art/retro/vfx/vfx_muzzle_and_hit.png'),
    tryLoadImage('./art/retro/vfx/vfx_smoke_plume.png'),
  ]);

  return {
    terrainSteel: null,
    terrainAsh: null,
    terrainLava: null,
    structures: {},
    vfx: {
      explosion: vfxExplosion,
      nuke: vfxNuke,
      flamethrower: null,
      muzzleHit: vfxMuzzleHit,
      smoke: vfxSmoke,
      craters: null,
    },
    hdSprites: null,
    rhythm,
    version: 1,
  };
}

/** Load all painted textures, painted structures, VFX flipbooks, and HD 3D-baked unit spritesheets. */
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
    hdSprites,
    rhythm,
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
    loadSprites('./sprites/hd').catch(() => null),
    loadRhythmSheets(),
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
    vfx: {
      explosion: vfxExplosion,
      nuke: vfxNuke,
      flamethrower: vfxFlamethrower,
      muzzleHit: vfxMuzzleHit,
      smoke: vfxSmoke,
      craters: vfxCraters,
    },
    hdSprites,
    rhythm,
    version: 1,
  };
}
