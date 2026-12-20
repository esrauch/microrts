/**
 * Runtime loader for our Hybrid Retro Pixel-Art Pipeline (`public/art/` + `public/sprites/hd/`):
 * - Painted seamless terrain & biome textures (Volcanic Scrapyard, Gilded Foundry, Void Crater).
 * - Painted 60° 2.5D structures (Orc War-Camp, Base Pads, Scrap Nodes, Directorate & Void structures).
 * - Painted SC1-era raster VFX flipbooks & battle-scar decal sheets (`public/art/retro/vfx/`).
 * - All 16 Space Orc Crusade animated sprite sheets (`public/art/crusade/sprites/`).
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

export interface CrusadeUnitSheets {
  readonly megaboss: HTMLImageElement | null;
  readonly kommando: HTMLImageElement | null;
  readonly scrapmek: HTMLImageElement | null;
  readonly choppa: HTMLImageElement | null;
  readonly shoota: HTMLImageElement | null;
  readonly burna: HTMLImageElement | null;
  readonly buggy: HTMLImageElement | null;
  readonly meganob: HTMLImageElement | null;
  readonly battlewagon: HTMLImageElement | null;
  readonly grot_turret: HTMLImageElement | null;
  readonly tin_trooper: HTMLImageElement | null;
  readonly shield_warden: HTMLImageElement | null;
  readonly siege_walker: HTMLImageElement | null;
  readonly recon_drone: HTMLImageElement | null;
  readonly void_brood: HTMLImageElement | null;
  readonly void_maw: HTMLImageElement | null;
}

export interface CrusadePadSprites {
  readonly empty: HTMLImageElement | null;
  readonly boyz_hut: HTMLImageElement | null;
  readonly mek_shop: HTMLImageElement | null;
  readonly waaagh_totem: HTMLImageElement | null;
  readonly scrap_turret: HTMLImageElement | null;
}

export interface CrusadeBiomeTextures {
  readonly volcanic: HTMLImageElement | null;
  readonly foundry: HTMLImageElement | null;
  readonly voidCrater: HTMLImageElement | null;
}

export interface CrusadeArtSprites {
  readonly orcCamp: HTMLImageElement | null;
  readonly orcOutpost: HTMLImageElement | null;
  readonly scrapNode: HTMLImageElement | null;
  readonly dirBunker: HTMLImageElement | null;
  readonly dirSensor: HTMLImageElement | null;
  readonly dirCitadel: HTMLImageElement | null;
  readonly voidNest: HTMLImageElement | null;
  readonly voidMaw: HTMLImageElement | null;
  readonly vfxProjectiles: HTMLImageElement | null;
  readonly vfxRings: HTMLImageElement | null;
  readonly pads: CrusadePadSprites;
  readonly biomes: CrusadeBiomeTextures;
  readonly sheets: CrusadeUnitSheets;
}

export interface ChoppahArtSheets {
  readonly splash: HTMLImageElement | null;
  readonly berserkerAnims: HTMLImageElement | null;
  readonly enemyDeaths: HTMLImageElement | null;
  readonly props: HTMLImageElement | null;
  readonly vfx: HTMLImageElement | null;
  readonly bunkersHazards: HTMLImageElement | null;
}

export interface RaidArtSheets {
  readonly heroes1: HTMLImageElement | null;
  readonly heroes2: HTMLImageElement | null;
  readonly bosses: HTMLImageElement | null;
  readonly bosses2: HTMLImageElement | null;
  readonly bosses3: HTMLImageElement | null;
  readonly props: HTMLImageElement | null;
  readonly splash: HTMLImageElement | null;
}

export interface BlitzArtSheets {
  readonly hazards: HTMLImageElement | null;
}

export interface PaintedArtBank {
  readonly terrainSteel: HTMLImageElement | null;
  readonly terrainAsh: HTMLImageElement | null;
  readonly terrainLava: HTMLImageElement | null;
  readonly structures: Readonly<Record<string, HTMLImageElement>>;
  readonly crusade: CrusadeArtSprites;
  readonly choppah: ChoppahArtSheets;
  readonly raid: RaidArtSheets;
  readonly blitz: BlitzArtSheets;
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
    scrapNode: null,
    dirBunker: null,
    dirSensor: null,
    dirCitadel: null,
    voidNest: null,
    voidMaw: null,
    vfxProjectiles: null,
    vfxRings: null,
    pads: {
      empty: null,
      boyz_hut: null,
      mek_shop: null,
      waaagh_totem: null,
      scrap_turret: null,
    },
    biomes: {
      volcanic: null,
      foundry: null,
      voidCrater: null,
    },
    sheets: {
      megaboss: null,
      kommando: null,
      scrapmek: null,
      choppa: null,
      shoota: null,
      burna: null,
      buggy: null,
      meganob: null,
      battlewagon: null,
      grot_turret: null,
      tin_trooper: null,
      shield_warden: null,
      siege_walker: null,
      recon_drone: null,
      void_brood: null,
      void_maw: null,
    },
  },
  vfx: {
    explosion: null,
    nuke: null,
    flamethrower: null,
    muzzleHit: null,
    smoke: null,
    craters: null,
  },
  choppah: {
    splash: null,
    berserkerAnims: null,
    enemyDeaths: null,
    props: null,
    vfx: null,
    bunkersHazards: null,
  },
  raid: {
    heroes1: null,
    heroes2: null,
    bosses: null,
    bosses2: null,
    bosses3: null,
    props: null,
    splash: null,
  },
  blitz: {
    hazards: null,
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
    scrapNode,
    dirBunker,
    dirSensor,
    dirCitadel,
    voidNest,
    voidMaw,
    vfxProjectiles,
    vfxRings,
    padEmpty,
    padBoyzHut,
    padMekShop,
    padWaaaghTotem,
    padScrapTurret,
    biomeVolcanic,
    biomeFoundry,
    biomeVoidCrater,
    shMegaboss,
    shKommando,
    shScrapmek,
    shChoppa,
    shShoota,
    shBurna,
    shBuggy,
    shMeganob,
    shBattlewagon,
    shGrotTurret,
    shTrooper,
    shWarden,
    shWalker,
    shDrone,
    shVoidBrood,
    shVoidMaw,
    chSplash,
    chBerserkerAnims,
    chEnemyDeaths,
    chProps,
    chVfx,
    chBunkersHazards,
    raidHeroes1,
    raidHeroes2,
    raidBosses,
    raidBosses2,
    raidBosses3,
    raidProps,
    raidSplash,
    blitzHazards,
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
    tryLoadImage('./art/crusade/node_scrap.png'),
    tryLoadImage('./art/crusade/struct_dir_bunker.png'),
    tryLoadImage('./art/crusade/struct_dir_sensor.png'),
    tryLoadImage('./art/crusade/struct_dir_citadel.png'),
    tryLoadImage('./art/crusade/struct_void_nest.png'),
    tryLoadImage('./art/crusade/boss_void_maw.png'),
    tryLoadImage('./art/crusade/vfx_projectiles.png'),
    tryLoadImage('./art/crusade/vfx_rings.png'),
    tryLoadImage('./art/crusade/pad_empty.png'),
    tryLoadImage('./art/crusade/pad_boyz_hut.png'),
    tryLoadImage('./art/crusade/pad_mek_shop.png'),
    tryLoadImage('./art/crusade/pad_waaagh_totem.png'),
    tryLoadImage('./art/crusade/pad_scrap_turret.png'),
    tryLoadImage('./art/crusade/biomes/biome_volcanic_ground.png'),
    tryLoadImage('./art/crusade/biomes/biome_foundry_deck.png'),
    tryLoadImage('./art/crusade/biomes/biome_void_crater.png'),
    tryLoadImage('./art/crusade/sprites/hero_megaboss.png'),
    tryLoadImage('./art/crusade/sprites/hero_kommando.png'),
    tryLoadImage('./art/crusade/sprites/hero_scrapmek.png'),
    tryLoadImage('./art/crusade/sprites/orc_choppa.png'),
    tryLoadImage('./art/crusade/sprites/orc_shoota.png'),
    tryLoadImage('./art/crusade/sprites/orc_burna.png'),
    tryLoadImage('./art/crusade/sprites/orc_buggy.png'),
    tryLoadImage('./art/crusade/sprites/orc_meganob.png'),
    tryLoadImage('./art/crusade/sprites/orc_battlewagon.png'),
    tryLoadImage('./art/crusade/sprites/orc_grot_turret.png'),
    tryLoadImage('./art/crusade/sprites/dir_trooper.png'),
    tryLoadImage('./art/crusade/sprites/dir_warden.png'),
    tryLoadImage('./art/crusade/sprites/dir_walker.png'),
    tryLoadImage('./art/crusade/sprites/dir_drone.png'),
    tryLoadImage('./art/crusade/sprites/void_brood.png'),
    tryLoadImage('./art/crusade/sprites/boss_void_maw.png'),
    tryLoadImage('./art/choppah/choppah_splash.png'),
    tryLoadImage('./art/choppah/choppah_berserker_anims.png'),
    tryLoadImage('./art/choppah/choppah_enemy_deaths.png'),
    tryLoadImage('./art/choppah/choppah_props.png'),
    tryLoadImage('./art/choppah/choppah_vfx.png'),
    tryLoadImage('./art/choppah/choppah_bunkers_hazards.png'),
    tryLoadImage('./art/raid/raid_heroes_1.png'),
    tryLoadImage('./art/raid/raid_heroes_2.png'),
    tryLoadImage('./art/raid/raid_bosses.png'),
    tryLoadImage('./art/raid/raid_bosses_2.png'),
    tryLoadImage('./art/raid/raid_bosses_3.png'),
    tryLoadImage('./art/raid/raid_props.png'),
    tryLoadImage('./art/raid/raid_splash.png'),
    tryLoadImage('./art/blitz/blitz_hazards.png'),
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
      scrapNode,
      dirBunker,
      dirSensor,
      dirCitadel,
      voidNest,
      voidMaw,
      vfxProjectiles,
      vfxRings,
      pads: {
        empty: padEmpty,
        boyz_hut: padBoyzHut,
        mek_shop: padMekShop,
        waaagh_totem: padWaaaghTotem,
        scrap_turret: padScrapTurret,
      },
      biomes: {
        volcanic: biomeVolcanic,
        foundry: biomeFoundry,
        voidCrater: biomeVoidCrater,
      },
      sheets: {
        megaboss: shMegaboss,
        kommando: shKommando,
        scrapmek: shScrapmek,
        choppa: shChoppa,
        shoota: shShoota,
        burna: shBurna,
        buggy: shBuggy,
        meganob: shMeganob,
        battlewagon: shBattlewagon,
        grot_turret: shGrotTurret,
        tin_trooper: shTrooper,
        shield_warden: shWarden,
        siege_walker: shWalker,
        recon_drone: shDrone,
        void_brood: shVoidBrood,
        void_maw: shVoidMaw,
      },
    },
    vfx: {
      explosion: vfxExplosion,
      nuke: vfxNuke,
      flamethrower: vfxFlamethrower,
      muzzleHit: vfxMuzzleHit,
      smoke: vfxSmoke,
      craters: vfxCraters,
    },
    choppah: {
      splash: chSplash,
      berserkerAnims: chBerserkerAnims,
      enemyDeaths: chEnemyDeaths,
      props: chProps,
      vfx: chVfx,
      bunkersHazards: chBunkersHazards,
    },
    raid: {
      heroes1: raidHeroes1,
      heroes2: raidHeroes2,
      bosses: raidBosses,
      bosses2: raidBosses2,
      bosses3: raidBosses3,
      props: raidProps,
      splash: raidSplash,
    },
    blitz: {
      hazards: blitzHazards,
    },
    hdSprites,
    version: 2,
  };
}
