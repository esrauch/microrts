/**
 * Persistent roguelike RunState for the endless climb: the HQ Walker's pads,
 * hull and Ore, and the checkpoints (payout, pick of 3, shop) that break up
 * the climb. Pure headless logic (zero Canvas/DOM imports).
 */
import { CHECKPOINT_PAYOUT } from './defs';
import {
  BASE_GENERAL_SLOTS,
  BASE_WEAPON_SLOTS,
  EDICT_DEFS,
  GENERAL_PAD_DEFS,
  REFIT_DEFS,
  WEAPON_PAD_DEFS,
  canApplyRefitToGeneral,
  canApplyRefitToWeapon,
  offerKey,
  rollUpgradeOffers,
  type EdictId,
  type MandateId,
  type ModContext,
  type MountedGeneralPad,
  type MountedWeaponPad,
  type UpgradeOffer,
} from './modules';
import { createRng } from './rng';

export interface ShopItem {
  readonly id: string;
  readonly kind: 'offer' | 'hull_repair';
  readonly offer?: UpgradeOffer;
  readonly healAmount?: number;
  readonly cost: number;
  sold: boolean;
}

/** `climbing`: the sim runs; `checkpoint`: picks and shop; `gameover`: the hull is gone. */
export type RunPhase = 'climbing' | 'checkpoint' | 'gameover';

export interface RunState {
  seed: number;
  rngState: number;
  hullHp: number;
  maxHullHp: number;
  /** Ore: the HQ Walker's fuel and the shop's money. The climb sim burns and earns it live. */
  bankOre: number;
  weaponPads: (MountedWeaponPad | null)[];
  generalPads: (MountedGeneralPad | null)[];
  edicts: EdictId[];
  /** Always empty for now: where Mandates are offered is still open (GAME.md). */
  mandates: MandateId[];
  killsByPad: Record<string, number>;
  checkpointsReached: number;
  /** Tiles climbed, as of the last checkpoint or death. */
  altitude: number;
  totalKills: number;
  totalOreSalvaged: number;
  phase: RunPhase;
  pendingOffers: UpgradeOffer[];
  pendingShop: ShopItem[];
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

/** Compute effective crawl speed multiplier for the HQ Walker. */
export function crawlSpeedMultiplier(run: RunState): number {
  return run.edicts.includes('overdrive_servos') ? 1.25 : 1.0;
}

/** A new climb with dual starter Auto-Turrets, a Trooper squad, Orbital Strike, and Harvester Pod. */
export function createRun(seed = 1): RunState {
  const weaponPads: (MountedWeaponPad | null)[] = new Array<MountedWeaponPad | null>(
    BASE_WEAPON_SLOTS,
  ).fill(null);
  weaponPads[0] = { id: 'pd_turret', refits: [] };
  weaponPads[1] = { id: 'pd_turret', refits: [] };

  const generalPads: (MountedGeneralPad | null)[] = new Array<MountedGeneralPad | null>(
    BASE_GENERAL_SLOTS,
  ).fill(null);
  generalPads[0] = { id: 'trooper', refits: [] };
  generalPads[1] = { id: 'orbital_strike', refits: [] };
  generalPads[2] = { id: 'harvester_pod', refits: [] };

  return {
    seed,
    rngState: createRng(seed + 101).state(),
    hullHp: STARTING_HULL_HP,
    maxHullHp: STARTING_HULL_HP,
    bankOre: STARTING_BANK_ORE,
    weaponPads,
    generalPads,
    edicts: [],
    mandates: [],
    killsByPad: {},
    checkpointsReached: 0,
    altitude: 0,
    totalKills: 0,
    totalOreSalvaged: 0,
    phase: 'climbing',
    pendingOffers: [],
    pendingShop: [],
  };
}

function nextRunRng(run: RunState): ReturnType<typeof createRng> {
  const rng = createRng(run.rngState);
  run.rngState = createRng(run.rngState + 0x6d2b79f5).state();
  return rng;
}

/** What the climb sim reports at a checkpoint or at death. */
export interface ClimbReport {
  readonly hullHp: number;
  readonly altitude: number;
}

function syncReport(run: RunState, report: ClimbReport): void {
  run.hullHp = Math.max(0, Math.min(run.maxHullHp, Math.round(report.hullHp)));
  run.altitude = Math.max(run.altitude, report.altitude);
}

/**
 * The HQ Walker reached a checkpoint: pay out the guaranteed Ore, roll a free
 * pick of 3 and stock the shop. The climb sim stays paused until `leaveCheckpoint`.
 */
export function reachCheckpoint(run: RunState, report: ClimbReport): void {
  if (run.phase !== 'climbing') return;
  syncReport(run, report);
  run.checkpointsReached += 1;
  run.bankOre += CHECKPOINT_PAYOUT;
  run.pendingOffers = rollUpgradeOffers(run, nextRunRng(run), 3);
  run.pendingShop = buildShopInventory(run);
  run.phase = 'checkpoint';
}

/** The hull is gone: the climb is over. */
export function endRun(run: RunState, report: ClimbReport): void {
  syncReport(run, { ...report, hullHp: 0 });
  run.phase = 'gameover';
}

/** Resume climbing from a checkpoint (any unclaimed pick and unsold shop items are dropped). */
export function leaveCheckpoint(run: RunState): boolean {
  if (run.phase !== 'checkpoint') return false;
  run.pendingOffers = [];
  run.pendingShop = [];
  run.phase = 'climbing';
  return true;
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

/** Take the free checkpoint pick from `run.pendingOffers` (or skip with `offerIdx === -1`). */
export function claimRewardOffer(
  run: RunState,
  offerIdx: number,
  target: ApplyOfferTarget = {},
): boolean {
  if (run.phase !== 'checkpoint' || run.pendingOffers.length === 0) return false;
  if (offerIdx >= 0) {
    const offer = run.pendingOffers[offerIdx];
    if (!offer) return false;
    if (!applyUpgradeOffer(run, offer, target)) return false;
  }
  run.pendingOffers = [];
  return true;
}

function buildShopInventory(run: RunState): ShopItem[] {
  const rng = nextRunRng(run);
  const exclude = new Set(run.pendingOffers.map(offerKey));
  const offers = rollUpgradeOffers(run, rng, 3, exclude);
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

export function buyShopItem(
  run: RunState,
  itemIdx: number,
  target: ApplyOfferTarget = {},
): boolean {
  if (run.phase !== 'checkpoint') return false;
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
