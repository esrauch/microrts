/**
 * 12 Core War-God Boons + 3 Emergent Duo Synergies for CHOPPA BLITZ.
 * Every Boon physically mutates your Swipe-Blade, Deflects, Trails, or Death Animations!
 */
import type { BoonAspect, BoonId, BoonSpec } from './blitz_types';

export const BLITZ_BOONS: readonly BoonSpec[] = [
  // GORK-THUNDER (Lightning -> X-Ray Skeleton Deaths!)
  {
    id: 'storm_wake',
    name: 'STORM WAKE',
    aspect: 'gork_thunder',
    color: '#38bdf8',
    tagLabel: 'GORK-THUNDER',
    summary: 'Every Swift Strike leaves a crackling lightning wake zapping nearby foes (45 dmg)!',
  },
  {
    id: 'static_deflect',
    name: 'STATIC DEFLECT',
    aspect: 'gork_thunder',
    color: '#38bdf8',
    tagLabel: 'GORK-THUNDER',
    summary: 'Deflecting a bullet unleashes chain lightning into 2 nearby enemies (75 dmg)!',
  },
  {
    id: 'overcharged_pips',
    name: 'OVERCHARGED PIPS',
    aspect: 'gork_thunder',
    color: '#38bdf8',
    tagLabel: 'GORK-THUNDER',
    summary: '+1 Max Dash Pip (4 Pips!) & +30% faster Dash Pip recharge speed!',
  },

  // MORK-KREEP (Execution & Deflect -> Bisect / Gib Crits!)
  {
    id: 'triple_split_deflect',
    name: 'TRIPLE-SPLIT DEFLECT',
    aspect: 'mork_kreep',
    color: '#4ade80',
    tagLabel: 'MORK-KREEP',
    summary: 'Every deflected bullet splits into 3 homing rokkits that hunt enemies & Bosses!',
  },
  {
    id: 'backstab_butcher',
    name: 'BACKSTAB BUTCHER',
    aspect: 'mork_kreep',
    color: '#4ade80',
    tagLabel: 'MORK-KREEP',
    summary: 'Flanking Shield-Wardens & 3x+ BLITZ multi-slices deal 2.5x MEGA-CRIT damage!',
  },
  {
    id: 'chronos_master',
    name: 'CHRONOS MASTER',
    aspect: 'mork_kreep',
    color: '#4ade80',
    tagLabel: 'MORK-KREEP',
    summary: '+60% Bullet-Time Focus capacity & +50% faster Focus recharge between slices!',
  },

  // PYRO-WAAAGH (Inferno & Rage -> Flaming Skeleton Deaths!)
  {
    id: 'magma_trail',
    name: 'MAGMA WAKE',
    aspect: 'pyro_waaagh',
    color: '#f97316',
    tagLabel: 'PYRO-WAAAGH',
    summary: 'Your swipe path ignites into a 2.5s blazing fire line incinerating enemies (40/s)!',
  },
  {
    id: 'cinder_nova',
    name: 'CINDER NOVA',
    aspect: 'pyro_waaagh',
    color: '#f97316',
    tagLabel: 'PYRO-WAAAGH',
    summary: 'Every kill explodes in a fiery nova (65 dmg) that ALSO safely clears nearby Mines!',
  },
  {
    id: 'fury_furnace',
    name: 'FURY FURNACE',
    aspect: 'pyro_waaagh',
    color: '#f97316',
    tagLabel: 'PYRO-WAAAGH',
    summary: '+45% faster WAAAGH!! Rage buildup & +2.0s longer Dragonblade Overdrive!',
  },

  // IRON-CRUSHER (Wall-Slam & Impact -> Crater-Pancake Deaths!)
  {
    id: 'wall_slam_shockwave',
    name: 'WALL-SLAM CRUNCH',
    aspect: 'iron_crusher',
    color: '#facc15',
    tagLabel: 'IRON-CRUSHER',
    summary: 'Swiping through foes knocks them back — slamming into walls/pillars deals +90 dmg!',
  },
  {
    id: 'iron_hide',
    name: 'IRON HIDE',
    aspect: 'iron_crusher',
    color: '#facc15',
    tagLabel: 'IRON-CRUSHER',
    summary: 'Gain +2 Max Hearts immediately and restore 2 Hearts right now!',
  },
  {
    id: 'aftershock_dive',
    name: 'AFTERSHOCK DIVE',
    aspect: 'iron_crusher',
    color: '#facc15',
    tagLabel: 'IRON-CRUSHER',
    summary: 'Landing after any Swift Strike erupts in a 2.9-tile stun shockwave (55 dmg)!',
  },

  // 3 EMERGENT DUO SYNERGIES (Unlock when owning >=1 Boon from BOTH Aspects!)
  {
    id: 'merciful_krump',
    name: '★ MERCIFUL KRUMP',
    aspect: 'duo',
    duoRequires: ['gork_thunder', 'pyro_waaagh'],
    color: '#e879f9',
    tagLabel: 'DUO: THUNDER × PYRO',
    summary:
      'Every slice marks foes with DOOM-SPARK; any Deflect or Lightning detonates ALL marks (130 dmg)!',
  },
  {
    id: 'rokkit_pinball',
    name: '★ ROKKIT PINBALL',
    aspect: 'duo',
    duoRequires: ['mork_kreep', 'iron_crusher'],
    color: '#e879f9',
    tagLabel: 'DUO: KREEP × CRUSHER',
    summary: 'Deflected bullets ricochet between enemies 2 extra times & crush armor on impact!',
  },
  {
    id: 'god_blade_overdrive',
    name: '★ GOD-BLADE OVERDRIVE',
    aspect: 'duo',
    duoRequires: ['pyro_waaagh', 'mork_kreep'],
    color: '#e879f9',
    tagLabel: 'DUO: PYRO × KREEP',
    summary: 'Every 3x+ BLITZ multi-slice automatically triggers 1.8s of WAAAGH!! Dragonblade!',
  },
] as const;

export const BOON_MAP: Record<BoonId, BoonSpec> = Object.fromEntries(
  BLITZ_BOONS.map((b) => [b.id, b]),
) as Record<BoonId, BoonSpec>;

export function getOwnedAspects(owned: readonly BoonId[]): Set<BoonAspect> {
  const aspects = new Set<BoonAspect>();
  for (const id of owned) {
    const spec = BOON_MAP[id];
    if (spec.aspect !== 'duo') aspects.add(spec.aspect);
  }
  return aspects;
}

export function rollBoonChoices(owned: readonly BoonId[], nextRand: () => number): BoonId[] {
  const aspects = getOwnedAspects(owned);
  const eligibleDuos: BoonId[] = [];
  const eligibleCore: BoonId[] = [];

  for (const b of BLITZ_BOONS) {
    if (owned.includes(b.id)) continue;
    if (b.aspect === 'duo' && b.duoRequires) {
      if (aspects.has(b.duoRequires[0]) && aspects.has(b.duoRequires[1])) {
        eligibleDuos.push(b.id);
      }
    } else if (b.aspect !== 'duo') {
      eligibleCore.push(b.id);
    }
  }

  const picks: BoonId[] = [];
  // Prioritize surfacing 1 unlocked Duo Synergy if player earned it!
  if (eligibleDuos.length > 0) {
    const idx = Math.floor(nextRand() * eligibleDuos.length);
    const chosen = eligibleDuos.splice(idx, 1)[0];
    if (chosen) picks.push(chosen);
  }

  const pool = [...eligibleCore, ...eligibleDuos];
  while (picks.length < 3 && pool.length > 0) {
    const idx = Math.floor(nextRand() * pool.length);
    const chosen = pool.splice(idx, 1)[0];
    if (chosen) picks.push(chosen);
  }
  return picks;
}
