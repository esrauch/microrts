/**
 * Asynchronous image loader for all BREACH BOYZ baked retro pixel art assets.
 */
import type { TierTheme, ToyId } from '../game/types';

export interface BreachArtBank {
  // Side-view 4-frame animated character sheets
  orcBoy: HTMLImageElement | null;
  orcRokkit: HTMLImageElement | null;
  orcNob: HTMLImageElement | null;
  orcDrill: HTMLImageElement | null;
  orcSquig: HTMLImageElement | null;
  orcBurna: HTMLImageElement | null;
  dirTrooper: HTMLImageElement | null;
  dirWarden: HTMLImageElement | null;
  dirWalker: HTMLImageElement | null;
  voidMaw: HTMLImageElement | null;

  // Side-view props & contraptions
  dropPod: HTMLImageElement | null;
  reactorCore: HTMLImageElement | null;
  klonaVat: HTMLImageElement | null;
  tellyporta: HTMLImageElement | null;
  laserTurret: HTMLImageElement | null;
  lootCrate: HTMLImageElement | null;
  junkHeap: HTMLImageElement | null;

  // 4 Heavy-metal parallax backdrops
  backdrops: Record<TierTheme, HTMLImageElement | null>;

  // Reused terrain textures
  biomeVolcanic: HTMLImageElement | null;
  biomeFoundry: HTMLImageElement | null;
  biomeVoid: HTMLImageElement | null;
  terrainLava: HTMLImageElement | null;

  // Reused sprite VFX sheets
  vfxProjectiles: HTMLImageElement | null;
  vfxRings: HTMLImageElement | null;
  vfxExplosion: HTMLImageElement | null;
  vfxNuke: HTMLImageElement | null;
  vfxFlame: HTMLImageElement | null;
  vfxMuzzle: HTMLImageElement | null;
  vfxSmoke: HTMLImageElement | null;

  // 6 War-Glyph 32x32 icons (for canvas tile rendering)
  toyIcons: Record<ToyId, HTMLImageElement | null>;

  // Splash & portrait
  splash: HTMLImageElement | null;
  portraitWargod: HTMLImageElement | null;

  readyCount: number;
  totalCount: number;
}

const BASE = import.meta.env.BASE_URL || '/';

export function artUrl(rel: string): string {
  const clean = rel.startsWith('/') ? rel.slice(1) : rel;
  return `${BASE}${clean}`;
}

export const TOY_ICON_URLS: Record<ToyId, string> = {
  rokkit: artUrl('art/breach/icons/icon_rokkit.png'),
  nob: artUrl('art/breach/icons/icon_nob.png'),
  junk: artUrl('art/breach/icons/icon_junkpour.png'),
  burna: artUrl('art/breach/icons/icon_burna.png'),
  drill: artUrl('art/breach/icons/icon_drill.png'),
  squig: artUrl('art/breach/icons/icon_squig.png'),
};

export const SPLASH_URL = artUrl('art/crusade/crusade_splash.png');
export const WARGOD_PORTRAIT_URL = artUrl('art/crusade/portrait_wargod.png');

export function loadBreachArtBank(onUpdate?: () => void): BreachArtBank {
  const bank: BreachArtBank = {
    orcBoy: null,
    orcRokkit: null,
    orcNob: null,
    orcDrill: null,
    orcSquig: null,
    orcBurna: null,
    dirTrooper: null,
    dirWarden: null,
    dirWalker: null,
    voidMaw: null,
    dropPod: null,
    reactorCore: null,
    klonaVat: null,
    tellyporta: null,
    laserTurret: null,
    lootCrate: null,
    junkHeap: null,
    backdrops: {
      scrapyard: null,
      foundry: null,
      citadel: null,
      void_maw: null,
    },
    biomeVolcanic: null,
    biomeFoundry: null,
    biomeVoid: null,
    terrainLava: null,
    vfxProjectiles: null,
    vfxRings: null,
    vfxExplosion: null,
    vfxNuke: null,
    vfxFlame: null,
    vfxMuzzle: null,
    vfxSmoke: null,
    toyIcons: {
      rokkit: null,
      nob: null,
      junk: null,
      burna: null,
      drill: null,
      squig: null,
    },
    splash: null,
    portraitWargod: null,
    readyCount: 0,
    totalCount: 0,
  };

  if (typeof Image === 'undefined') return bank;

  const load = (relPath: string, assign: (img: HTMLImageElement) => void): void => {
    bank.totalCount += 1;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      assign(img);
      bank.readyCount += 1;
      onUpdate?.();
    };
    img.onerror = () => {
      bank.readyCount += 1;
    };
    img.src = artUrl(relPath);
  };

  load('art/breach/sprites/side_orc_boy.png', (i) => (bank.orcBoy = i));
  load('art/breach/sprites/side_orc_rokkit.png', (i) => (bank.orcRokkit = i));
  load('art/breach/sprites/side_orc_nob.png', (i) => (bank.orcNob = i));
  load('art/breach/sprites/side_orc_drill.png', (i) => (bank.orcDrill = i));
  load('art/breach/sprites/side_orc_squig.png', (i) => (bank.orcSquig = i));
  load('art/breach/sprites/side_orc_burna.png', (i) => (bank.orcBurna = i));
  load('art/breach/sprites/side_dir_trooper.png', (i) => (bank.dirTrooper = i));
  load('art/breach/sprites/side_dir_warden.png', (i) => (bank.dirWarden = i));
  load('art/breach/sprites/side_dir_walker.png', (i) => (bank.dirWalker = i));
  load('art/breach/sprites/side_void_maw.png', (i) => (bank.voidMaw = i));

  load('art/breach/props/drop_pod.png', (i) => (bank.dropPod = i));
  load('art/breach/props/reactor_core.png', (i) => (bank.reactorCore = i));
  load('art/breach/props/klona_vat.png', (i) => (bank.klonaVat = i));
  load('art/breach/props/tellyporta.png', (i) => (bank.tellyporta = i));
  load('art/breach/props/laser_turret.png', (i) => (bank.laserTurret = i));
  load('art/breach/props/loot_crate.png', (i) => (bank.lootCrate = i));
  load('art/breach/props/junk_heap.png', (i) => (bank.junkHeap = i));

  load('art/breach/bg/bg_scrapyard.png', (i) => (bank.backdrops.scrapyard = i));
  load('art/breach/bg/bg_foundry.png', (i) => (bank.backdrops.foundry = i));
  load('art/breach/bg/bg_citadel.png', (i) => (bank.backdrops.citadel = i));
  load('art/breach/bg/bg_void_maw.png', (i) => (bank.backdrops.void_maw = i));

  load('art/crusade/biomes/biome_volcanic_ground.png', (i) => (bank.biomeVolcanic = i));
  load('art/crusade/biomes/biome_foundry_deck.png', (i) => (bank.biomeFoundry = i));
  load('art/crusade/biomes/biome_void_crater.png', (i) => (bank.biomeVoid = i));
  load('art/retro/terrain_lava.png', (i) => (bank.terrainLava = i));

  load('art/breach/icons/icon_rokkit.png', (i) => (bank.toyIcons.rokkit = i));
  load('art/breach/icons/icon_nob.png', (i) => (bank.toyIcons.nob = i));
  load('art/breach/icons/icon_junkpour.png', (i) => (bank.toyIcons.junk = i));
  load('art/breach/icons/icon_burna.png', (i) => (bank.toyIcons.burna = i));
  load('art/breach/icons/icon_drill.png', (i) => (bank.toyIcons.drill = i));
  load('art/breach/icons/icon_squig.png', (i) => (bank.toyIcons.squig = i));

  load('art/crusade/vfx_projectiles.png', (i) => (bank.vfxProjectiles = i));
  load('art/crusade/vfx_rings.png', (i) => (bank.vfxRings = i));
  load('art/retro/vfx/vfx_explosion_fire.png', (i) => (bank.vfxExplosion = i));
  load('art/retro/vfx/vfx_nuke_blast.png', (i) => (bank.vfxNuke = i));
  load('art/retro/vfx/vfx_flamethrower.png', (i) => (bank.vfxFlame = i));
  load('art/retro/vfx/vfx_muzzle_and_hit.png', (i) => (bank.vfxMuzzle = i));
  load('art/retro/vfx/vfx_smoke_plume.png', (i) => (bank.vfxSmoke = i));

  load('art/crusade/crusade_splash.png', (i) => (bank.splash = i));
  load('art/crusade/portrait_wargod.png', (i) => (bank.portraitWargod = i));

  return bank;
}
