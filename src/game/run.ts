/**
 * Persistent roguelike RunState, branching Act Route DAG, Shops, Repair Bays,
 * and Mandate Events. Pure headless logic (zero Canvas/DOM imports).
 */
import {
  ALL_EDICT_IDS,
  ALL_MANDATE_IDS,
  BASE_GENERAL_SLOTS,
  BASE_WEAPON_SLOTS,
  EDICT_DEFS,
  GENERAL_PAD_DEFS,
  MANDATE_DEFS,
  REFIT_DEFS,
  WEAPON_PAD_DEFS,
  canApplyRefitToGeneral,
  canApplyRefitToWeapon,
  rollUpgradeOffers,
  type EdictId,
  type MandateId,
  type ModContext,
  type MountedGeneralPad,
  type MountedWeaponPad,
  type UpgradeOffer,
} from './modules';
import { createRng } from './rng';

export type ActNodeKind = 'combat' | 'elite' | 'shop' | 'event' | 'repair' | 'boss';

export type ArenaGimmick = 'standard' | 'last-stand' | 'day-night' | 'magma-surge' | 'boss';

export type BossTwist = 'jam_strikes' | 'damage_cap' | 'four_front' | 'acid_hazards';

export interface BossProfile {
  readonly act: number;
  readonly name: string;
  readonly subtitle: string;
  readonly twist: BossTwist;
  readonly twistText: string;
  readonly hp: number;
}

export const ACT_BOSSES: readonly BossProfile[] = [
  {
    act: 1,
    name: 'Brood Tyrant',
    subtitle: 'Swarm Juggernaut',
    twist: 'acid_hazards',
    twistText: 'Periodic acid hazards telegraph & strike across the arena.',
    hp: 950,
  },
  {
    act: 2,
    name: 'Archon Dreadnought',
    subtitle: 'Psionic Shield-Lord',
    twist: 'damage_cap',
    twistText: 'Capped single-hit damage (max 65/hit) with pulsing psionic shields.',
    hp: 1350,
  },
  {
    act: 3,
    name: 'Overlord Apex',
    subtitle: 'Pursuit Flagship',
    twist: 'four_front',
    twistText: 'Surrounds the HQ Walker from all fronts while jamming orbital strikes.',
    hp: 1850,
  },
];

export interface ActNode {
  readonly id: string;
  readonly row: number;
  readonly col: number;
  readonly kind: ActNodeKind;
  readonly gimmick: ArenaGimmick;
  readonly label: string;
  readonly nextIds: readonly string[];
  /** Base fuel Ore required (only relevant for combat/elite). */
  readonly fuelRequired: number;
  /** Enemy faction focus for combat/elite/boss. */
  readonly faction: 'swarm' | 'psionic' | 'mixed';
}

export interface ActRoute {
  readonly act: number;
  readonly boss: BossProfile;
  readonly rows: number;
  readonly nodes: readonly ActNode[];
  /** Currently active or last completed node id. */
  currentNodeId: string;
  readonly visitedIds: string[];
}

export interface ShopItem {
  readonly id: string;
  readonly kind: 'offer' | 'hull_repair';
  readonly offer?: UpgradeOffer;
  readonly healAmount?: number;
  readonly cost: number;
  sold: boolean;
}

export interface EventChoice {
  readonly label: string;
  readonly detail: string;
  readonly kind: 'mandate' | 'salvage' | 'repair' | 'leave';
  readonly mandateId?: MandateId;
  readonly oreGain?: number;
  readonly hullDelta?: number;
}

export interface RunEvent {
  readonly title: string;
  readonly body: string;
  readonly choices: readonly EventChoice[];
}

export type RunPhase =
  'arena' | 'reward' | 'fork' | 'shop' | 'event' | 'repair' | 'victory' | 'gameover';

export interface RunState {
  seed: number;
  rngState: number;
  act: number;
  readonly maxActs: number;
  hullHp: number;
  maxHullHp: number;
  bankOre: number;
  weaponPads: (MountedWeaponPad | null)[];
  generalPads: (MountedGeneralPad | null)[];
  edicts: EdictId[];
  mandates: MandateId[];
  /** Next shop stop is closed (from Emergency Requisition mandate). */
  nextShopClosed: boolean;
  killsByPad: Record<string, number>;
  arenasCleared: number;
  totalKills: number;
  totalOreSalvaged: number;
  route: ActRoute;
  phase: RunPhase;
  pendingOffers: UpgradeOffer[];
  pendingShop: ShopItem[];
  pendingEvent: RunEvent | null;
}

export const STARTING_HULL_HP = 400;
export const STARTING_BANK_ORE = 35;

export function getModContext(run: RunState): ModContext {
  const weaponPadCount = run.weaponPads.filter((w) => w !== null).length;
  return {
    edicts: run.edicts,
    bankOre: run.bankOre,
    killsByPad: run.killsByPad,
    weaponPadCount,
  };
}

/** Compute effective fuel requirement for a node after Edicts & Mandates. */
export function effectiveFuelRequired(run: RunState, node: ActNode): number {
  if (node.kind === 'boss') return 0;
  let fuel = node.fuelRequired;
  if (run.edicts.includes('fuel_recycler')) fuel *= 0.8;
  if (run.mandates.includes('leaking_tanks')) fuel *= 1.25;
  return Math.max(20, Math.round(fuel / 5) * 5);
}

export function nodeById(route: ActRoute, id: string): ActNode {
  const found = route.nodes.find((n) => n.id === id);
  if (!found) {
    throw new Error(`Unknown route node: ${id}`);
  }
  return found;
}

export function currentNode(run: RunState): ActNode {
  return nodeById(run.route, run.route.currentNodeId);
}

/** Return the 1–2 next fork choices reachable from the current node. */
export function reachableNextNodes(run: RunState): ActNode[] {
  const cur = currentNode(run);
  return cur.nextIds.map((id) => nodeById(run.route, id));
}

function labelForNode(kind: ActNodeKind, gimmick: ArenaGimmick): string {
  if (kind === 'boss') return 'Act Boss';
  if (kind === 'shop') return 'Supply Depot';
  if (kind === 'repair') return 'Repair Bay';
  if (kind === 'event') return 'Salvage Signal';
  if (kind === 'elite') {
    if (gimmick === 'magma-surge') return 'Elite · Magma';
    if (gimmick === 'last-stand') return 'Elite · Stand';
    return 'Elite Ambush';
  }
  if (gimmick === 'day-night') return 'Day/Night Siege';
  if (gimmick === 'magma-surge') return 'Magma Surge';
  if (gimmick === 'last-stand') return 'Last Stand';
  return 'Salvage Sector';
}

/**
 * Generate a 5-row branching Act Route DAG:
 * - Row 0: Entry Salvage Arena (1 node)
 * - Row 1: Fork (2 nodes: Combat / Event or Shop)
 * - Row 2: Mid-Act Fork (2 nodes: Gimmick Combat / Elite)
 * - Row 3: Pre-Boss Prep Fork (2 nodes: Repair Bay / Shop or Event)
 * - Row 4: Act Boss (1 node)
 */
export function generateActRoute(act: number, seed: number): ActRoute {
  const rng = createRng(seed + act * 7919);
  const fallbackBoss = ACT_BOSSES[0];
  if (!fallbackBoss) throw new Error('ACT_BOSSES is empty');
  const boss = ACT_BOSSES[Math.min(ACT_BOSSES.length - 1, Math.max(0, act - 1))] ?? fallbackBoss;
  const baseFuel = 60 + (act - 1) * 20;
  const factionFor = (row: number): 'swarm' | 'psionic' | 'mixed' => {
    if (act === 1) return row >= 2 ? 'mixed' : 'swarm';
    if (act === 2) return row >= 2 ? 'psionic' : 'mixed';
    return 'mixed';
  };

  const gimmicks: ArenaGimmick[] = ['day-night', 'magma-surge', 'last-stand'];
  const g1 = rng.pick(gimmicks);
  const remaining = gimmicks.filter((g) => g !== g1);
  const g2 = rng.pick(remaining);

  const row1LeftKind: ActNodeKind = 'combat';
  const row1RightKind: ActNodeKind = rng.next() < 0.5 ? 'event' : 'shop';
  const row2LeftKind: ActNodeKind = 'combat';
  const row2RightKind: ActNodeKind = 'elite';
  const row3LeftKind: ActNodeKind = 'repair';
  const row3RightKind: ActNodeKind = row1RightKind === 'shop' ? 'event' : 'shop';

  const r0: ActNode = {
    id: `a${act}-r0-c0`,
    row: 0,
    col: 1,
    kind: 'combat',
    gimmick: act === 1 ? 'standard' : g1,
    label: labelForNode('combat', act === 1 ? 'standard' : g1),
    nextIds: [`a${act}-r1-c0`, `a${act}-r1-c1`],
    fuelRequired: baseFuel,
    faction: factionFor(0),
  };

  const r1Left: ActNode = {
    id: `a${act}-r1-c0`,
    row: 1,
    col: 0,
    kind: row1LeftKind,
    gimmick: g1,
    label: labelForNode(row1LeftKind, g1),
    nextIds: [`a${act}-r2-c0`, `a${act}-r2-c1`],
    fuelRequired: baseFuel + 15,
    faction: factionFor(1),
  };

  const r1Right: ActNode = {
    id: `a${act}-r1-c1`,
    row: 1,
    col: 2,
    kind: row1RightKind,
    gimmick: 'standard',
    label: labelForNode(row1RightKind, 'standard'),
    nextIds: [`a${act}-r2-c0`, `a${act}-r2-c1`],
    fuelRequired: 0,
    faction: factionFor(1),
  };

  const r2Left: ActNode = {
    id: `a${act}-r2-c0`,
    row: 2,
    col: 0,
    kind: row2LeftKind,
    gimmick: g2,
    label: labelForNode(row2LeftKind, g2),
    nextIds: [`a${act}-r3-c0`, `a${act}-r3-c1`],
    fuelRequired: baseFuel + 20,
    faction: factionFor(2),
  };

  const r2Right: ActNode = {
    id: `a${act}-r2-c1`,
    row: 2,
    col: 2,
    kind: row2RightKind,
    gimmick: g2,
    label: labelForNode(row2RightKind, g2),
    nextIds: [`a${act}-r3-c0`, `a${act}-r3-c1`],
    fuelRequired: baseFuel + 30,
    faction: factionFor(2),
  };

  const r3Left: ActNode = {
    id: `a${act}-r3-c0`,
    row: 3,
    col: 0,
    kind: row3LeftKind,
    gimmick: 'standard',
    label: labelForNode(row3LeftKind, 'standard'),
    nextIds: [`a${act}-r4-c0`],
    fuelRequired: 0,
    faction: factionFor(3),
  };

  const r3Right: ActNode = {
    id: `a${act}-r3-c1`,
    row: 3,
    col: 2,
    kind: row3RightKind,
    gimmick: 'standard',
    label: labelForNode(row3RightKind, 'standard'),
    nextIds: [`a${act}-r4-c0`],
    fuelRequired: 0,
    faction: factionFor(3),
  };

  const r4Boss: ActNode = {
    id: `a${act}-r4-c0`,
    row: 4,
    col: 1,
    kind: 'boss',
    gimmick: 'boss',
    label: boss.name,
    nextIds: [],
    fuelRequired: 0,
    faction: act === 2 ? 'psionic' : act === 1 ? 'swarm' : 'mixed',
  };

  return {
    act,
    boss,
    rows: 5,
    nodes: [r0, r1Left, r1Right, r2Left, r2Right, r3Left, r3Right, r4Boss],
    currentNodeId: r0.id,
    visitedIds: [r0.id],
  };
}

export function createRun(seed = 1): RunState {
  const route = generateActRoute(1, seed);
  const weaponPads: (MountedWeaponPad | null)[] = new Array<MountedWeaponPad | null>(
    BASE_WEAPON_SLOTS,
  ).fill(null);
  weaponPads[0] = { id: 'autocannon', refits: [] };

  const generalPads: (MountedGeneralPad | null)[] = new Array<MountedGeneralPad | null>(
    BASE_GENERAL_SLOTS,
  ).fill(null);
  generalPads[0] = { id: 'trooper', refits: [] };
  generalPads[1] = { id: 'orbital_strike', refits: [] };

  return {
    seed,
    rngState: createRng(seed + 101).state(),
    act: 1,
    maxActs: 3,
    hullHp: STARTING_HULL_HP,
    maxHullHp: STARTING_HULL_HP,
    bankOre: STARTING_BANK_ORE,
    weaponPads,
    generalPads,
    edicts: [],
    mandates: [],
    nextShopClosed: false,
    killsByPad: {},
    arenasCleared: 0,
    totalKills: 0,
    totalOreSalvaged: 0,
    route,
    phase: 'arena',
    pendingOffers: [],
    pendingShop: [],
    pendingEvent: null,
  };
}

function nextRunRng(run: RunState): ReturnType<typeof createRng> {
  const rng = createRng(run.rngState);
  run.rngState = createRng(run.rngState + 0x6d2b79f5).state();
  return rng;
}

/**
 * Called when an arena ends (escaped with fuel, killed Act Boss, or HQ hull hit 0).
 */
export function completeArena(
  run: RunState,
  result: {
    readonly outcome: 'escaped' | 'boss_killed' | 'destroyed';
    readonly hullHp: number;
    readonly bankOreGained: number;
    readonly totalOreSalvaged: number;
    readonly kills: number;
    readonly killsByPadDelta: Readonly<Record<string, number>>;
  },
): void {
  run.hullHp = Math.max(0, Math.min(run.maxHullHp, Math.round(result.hullHp)));
  run.bankOre += Math.max(0, Math.round(result.bankOreGained));
  run.totalOreSalvaged += Math.max(0, Math.round(result.totalOreSalvaged));
  run.totalKills += Math.max(0, result.kills);
  for (const [key, delta] of Object.entries(result.killsByPadDelta)) {
    run.killsByPad[key] = (run.killsByPad[key] ?? 0) + delta;
  }

  if (result.outcome === 'destroyed' || run.hullHp <= 0) {
    run.hullHp = 0;
    run.phase = 'gameover';
    return;
  }

  run.arenasCleared += 1;
  const node = currentNode(run);

  // Elite arenas grant bonus bank Ore.
  if (node.kind === 'elite') {
    run.bankOre += 45;
  }

  if (node.kind === 'boss') {
    if (run.act >= run.maxActs) {
      run.phase = 'victory';
      return;
    }
    // Advance to next Act after a boss reward + partial hull patch!
    run.hullHp = Math.min(run.maxHullHp, run.hullHp + Math.round(run.maxHullHp * 0.25));
    run.act += 1;
    run.route = generateActRoute(run.act, run.seed);
  }

  const rng = nextRunRng(run);
  run.pendingOffers = rollUpgradeOffers(run, rng, 3);
  run.phase = 'reward';
}

export interface ApplyOfferTarget {
  readonly replaceSlot?: number;
  readonly refitTargetKind?: 'weapon' | 'general';
  readonly refitTargetSlot?: number;
}

/**
 * Apply one upgrade offer to the HQ Walker. Returns true if applied.
 */
export function applyUpgradeOffer(
  run: RunState,
  offer: UpgradeOffer,
  target: ApplyOfferTarget = {},
): boolean {
  if (offer.kind === 'weapon') {
    const emptyIdx = run.weaponPads.findIndex((w) => w === null);
    const slot = target.replaceSlot ?? (emptyIdx !== -1 ? emptyIdx : 0);
    if (slot < 0 || slot >= run.weaponPads.length) return false;
    run.weaponPads[slot] = { id: offer.id, refits: [] };
    return true;
  }
  if (offer.kind === 'general') {
    const emptyIdx = run.generalPads.findIndex((g) => g === null);
    const slot = target.replaceSlot ?? (emptyIdx !== -1 ? emptyIdx : 0);
    if (slot < 0 || slot >= run.generalPads.length) return false;
    run.generalPads[slot] = { id: offer.id, refits: [] };
    return true;
  }
  if (offer.kind === 'edict') {
    if (run.edicts.includes(offer.id)) return false;
    run.edicts.push(offer.id);
    return true;
  }
  if (offer.kind === 'refit') {
    if (target.refitTargetKind === 'weapon' && target.refitTargetSlot !== undefined) {
      const pad = run.weaponPads[target.refitTargetSlot];
      if (!pad || !canApplyRefitToWeapon(offer.id, pad)) return false;
      pad.refits.push(offer.id);
      return true;
    }
    if (target.refitTargetKind === 'general' && target.refitTargetSlot !== undefined) {
      const pad = run.generalPads[target.refitTargetSlot];
      if (!pad || !canApplyRefitToGeneral(offer.id, pad)) return false;
      pad.refits.push(offer.id);
      return true;
    }
    // Auto-select first compatible pad if caller omitted explicit target.
    for (const pad of run.generalPads) {
      if (pad && canApplyRefitToGeneral(offer.id, pad)) {
        pad.refits.push(offer.id);
        return true;
      }
    }
    for (const pad of run.weaponPads) {
      if (pad && canApplyRefitToWeapon(offer.id, pad)) {
        pad.refits.push(offer.id);
        return true;
      }
    }
    return false;
  }
  return false;
}

/** Pick an offer from `run.pendingOffers` (or skip with `offerIdx === -1`) and move to the fork. */
export function claimRewardOffer(
  run: RunState,
  offerIdx: number,
  target: ApplyOfferTarget = {},
): boolean {
  if (run.phase !== 'reward') return false;
  if (offerIdx >= 0) {
    const offer = run.pendingOffers[offerIdx];
    if (!offer) return false;
    if (!applyUpgradeOffer(run, offer, target)) return false;
  }
  run.pendingOffers = [];
  // If we just rolled into a fresh Act's row 0 (after Boss), enter the new Act's first arena.
  const cur = currentNode(run);
  if (cur.row === 0 && run.route.visitedIds.length === 1 && run.act > 1) {
    run.phase = 'arena';
  } else {
    run.phase = 'fork';
  }
  return true;
}

function buildShopInventory(run: RunState): ShopItem[] {
  const rng = nextRunRng(run);
  const offers = rollUpgradeOffers(run, rng, 3);
  const items: ShopItem[] = offers.map((offer, i) => {
    const cost =
      offer.kind === 'weapon'
        ? WEAPON_PAD_DEFS[offer.id].shopCost
        : offer.kind === 'general'
          ? GENERAL_PAD_DEFS[offer.id].shopCost
          : offer.kind === 'refit'
            ? REFIT_DEFS[offer.id].shopCost
            : EDICT_DEFS[offer.id].shopCost;
    return {
      id: `shop-${i}`,
      kind: 'offer',
      offer,
      cost,
      sold: false,
    };
  });
  items.push({
    id: 'shop-repair',
    kind: 'hull_repair',
    healAmount: 120,
    cost: 40,
    sold: false,
  });
  return items;
}

function buildMandateEvent(run: RunState): RunEvent {
  const rng = nextRunRng(run);
  const availableMandates = ALL_MANDATE_IDS.filter((m) => !run.mandates.includes(m));
  const mandateId = availableMandates.length > 0 ? rng.pick(availableMandates) : null;

  const choices: EventChoice[] = [];
  if (mandateId) {
    const def = MANDATE_DEFS[mandateId];
    choices.push({
      label: `Enact: ${def.name}`,
      detail: `${def.bonusText} ${def.costText}`,
      kind: 'mandate',
      mandateId,
    });
  }
  choices.push({
    label: 'Strip Wreckage for Ore',
    detail: 'Gain +55 banked Ore, but take 35 hull damage from unstable fuel cells.',
    kind: 'salvage',
    oreGain: 55,
    hullDelta: -35,
  });
  choices.push({
    label: 'Patch Hull & Move On',
    detail: 'Restore +60 hull HP safely with no strings attached.',
    kind: 'repair',
    hullDelta: 60,
  });

  return {
    title: 'Imperial Distress Beacon',
    body: 'A battered forward logistics convoy sits ahead of the pursuit front. Command channels offer an emergency Mandate — or you can strip the hull and keep moving.',
    choices,
  };
}

/**
 * Steer the HQ Walker down one of the reachable next nodes at the physical fork.
 */
export function pickForkNode(run: RunState, nodeId: string): boolean {
  if (run.phase !== 'fork') return false;
  const cur = currentNode(run);
  if (!cur.nextIds.includes(nodeId)) return false;

  const next = nodeById(run.route, nodeId);
  run.route.currentNodeId = next.id;
  if (!run.route.visitedIds.includes(next.id)) {
    run.route.visitedIds.push(next.id);
  }

  if (next.kind === 'combat' || next.kind === 'elite' || next.kind === 'boss') {
    run.phase = 'arena';
    return true;
  }
  if (next.kind === 'shop') {
    if (run.nextShopClosed) {
      run.nextShopClosed = false;
      run.pendingShop = [];
      run.phase = 'shop';
      return true;
    }
    run.pendingShop = buildShopInventory(run);
    run.phase = 'shop';
    return true;
  }
  if (next.kind === 'repair') {
    run.phase = 'repair';
    return true;
  }
  if (next.kind === 'event') {
    run.pendingEvent = buildMandateEvent(run);
    run.phase = 'event';
    return true;
  }
  return false;
}

export function buyShopItem(
  run: RunState,
  itemIdx: number,
  target: ApplyOfferTarget = {},
): boolean {
  if (run.phase !== 'shop') return false;
  const item = run.pendingShop[itemIdx];
  if (!item || item.sold || run.bankOre < item.cost) return false;

  if (item.kind === 'hull_repair') {
    if (run.hullHp >= run.maxHullHp) return false;
    run.bankOre -= item.cost;
    run.hullHp = Math.min(run.maxHullHp, run.hullHp + (item.healAmount ?? 100));
    item.sold = true;
    return true;
  }
  if (item.offer && applyUpgradeOffer(run, item.offer, target)) {
    run.bankOre -= item.cost;
    item.sold = true;
    return true;
  }
  return false;
}

export function leaveNonCombatStop(run: RunState): boolean {
  if (run.phase !== 'shop' && run.phase !== 'repair' && run.phase !== 'event') return false;
  run.pendingShop = [];
  run.pendingEvent = null;
  run.phase = 'fork';
  return true;
}

export function applyRepairBay(run: RunState, mode: 'free_patch' | 'full_overhaul'): boolean {
  if (run.phase !== 'repair') return false;
  if (mode === 'free_patch') {
    run.hullHp = Math.min(run.maxHullHp, run.hullHp + Math.round(run.maxHullHp * 0.35));
    run.phase = 'fork';
    return true;
  }
  const cost = 45;
  if (run.bankOre < cost) return false;
  run.bankOre -= cost;
  run.hullHp = run.maxHullHp;
  run.phase = 'fork';
  return true;
}

export function chooseEventOption(run: RunState, choiceIdx: number): boolean {
  if (run.phase !== 'event' || !run.pendingEvent) return false;
  const choice = run.pendingEvent.choices[choiceIdx];
  if (!choice) return false;

  if (choice.kind === 'mandate' && choice.mandateId) {
    if (!run.mandates.includes(choice.mandateId)) {
      run.mandates.push(choice.mandateId);
      if (choice.mandateId === 'stripped_bulkheads') {
        run.generalPads.push(null);
        run.maxHullHp = Math.max(120, Math.round(run.maxHullHp * 0.75));
        run.hullHp = Math.min(run.hullHp, run.maxHullHp);
      } else if (choice.mandateId === 'emergency_requisition') {
        run.nextShopClosed = true;
        const rng = nextRunRng(run);
        const available = ALL_EDICT_IDS.filter((e) => !run.edicts.includes(e));
        if (available.length > 0) {
          run.edicts.push(rng.pick(available));
        }
      }
    }
  } else if (choice.kind === 'salvage') {
    run.bankOre += choice.oreGain ?? 0;
    run.hullHp = Math.max(1, run.hullHp + (choice.hullDelta ?? 0));
  } else if (choice.kind === 'repair') {
    run.hullHp = Math.min(run.maxHullHp, run.hullHp + (choice.hullDelta ?? 0));
  }

  run.pendingEvent = null;
  run.phase = 'fork';
  return true;
}
