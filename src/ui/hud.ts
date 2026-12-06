/**
 * Phone-first HUD for the HQ Walker's endless climb: the top bar (hull, Ore
 * and fuel, altitude, threat, blocked), the bottom bar (fire buttons for
 * artillery, missiles and support pads, plus squad portraits for one-command
 * orders), and the checkpoint and death screens.
 * Missiles and support drops are aimed by drag-from-bar or tap-icon-then-tap-map.
 */
import { CHECKPOINT_PAYOUT, CLIMB } from '../game/defs';
import {
  EDICT_DEFS,
  GENERAL_PAD_DEFS,
  REFIT_DEFS,
  WEAPON_PAD_DEFS,
  canApplyRefitToGeneral,
  canApplyRefitToWeapon,
  computeWeaponStats,
  type GeneralPadId,
  type UpgradeOffer,
  type WeaponPadId,
} from '../game/modules';
import {
  buyShopItem,
  claimRewardOffer,
  getModContext,
  type ApplyOfferTarget,
  type RunState,
} from '../game/run';
import {
  HQ_GENERAL_OFFSETS,
  HQ_WEAPON_FACINGS,
  HQ_WEAPON_OFFSETS,
  altitudeMeters,
  fuelSecondsLeft,
  hasArtilleryTarget,
  hasHarvestableOre,
  squadMembers,
} from '../game/sim';
import type { ArenaCommand, ArenaState, Vec2 } from '../game/types';
import type { RenderUiState } from '../render/canvas';
import type { Viewport } from '../render/viewport';

export interface HudCallbacks {
  getRun(): RunState;
  getArena(): ArenaState | null;
  getViewport(): Viewport;
  getUi(): RenderUiState;
  setUi(patch: Partial<RenderUiState>): void;
  screenToWorld(clientX: number, clientY: number): Vec2;
  dispatchArena(cmd: ArenaCommand): void;
  /** Leave the checkpoint and resume climbing. */
  continueClimb(): void;
  restartRun(): void;
}

const WEAPON_ICON: Record<WeaponPadId, string> = {
  pd_turret: '•',
  autocannon: '⫶',
  mortar: '💥',
  rail_lance: '⚡',
  flak: '✶',
};

const GENERAL_ICON: Record<GeneralPadId, string> = {
  trooper: '⚔',
  shotgun: '🛡',
  tank: '⛨',
  gunship: '✈',
  medic: '✚',
  drone: '⚙',
  spotter: '◎',
  bunker_turret: '♜',
  repair_pod: '🔧',
  harvester_pod: '⛏',
  orbital_strike: '☄',
  barrage: '💣',
};

export interface HudController {
  sync(): void;
}

const BEST_ALTITUDE_KEY = 'microrts.bestAltitudeM';

function readBestAltitude(): number {
  try {
    return Number(window.localStorage.getItem(BEST_ALTITUDE_KEY)) || 0;
  } catch {
    return 0;
  }
}

function writeBestAltitude(meters: number): void {
  try {
    window.localStorage.setItem(BEST_ALTITUDE_KEY, String(meters));
  } catch {
    // Storage blocked (private mode): the record just isn't kept.
  }
}

function req<T extends Element>(root: ParentNode, sel: string): T {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`HUD missing element ${sel}`);
  return el;
}

const GENERAL_BADGE = {
  unit: 'Unit Pad',
  strike: 'Missile Pad',
  defense: 'Support Pad',
  utility: 'Support Pad',
} as const;

function formatWeaponDpsLine(id: WeaponPadId, run: RunState): string {
  const d = WEAPON_PAD_DEFS[id];
  const stats = computeWeaponStats({ id, refits: [] }, getModContext(run));
  const bonus =
    d.bonusTag && stats.bonusDps > stats.effectiveDps
      ? ` (${stats.bonusDps} vs ${d.bonusTag})`
      : '';
  const mode = d.manual
    ? `${stats.maxCharges} ${stats.maxCharges === 1 ? 'shot' : 'shots'}${d.piercing ? ' · pierce' : d.splashRadius >= 2 ? ` · AoE ${stats.splashRadius.toFixed(1)}` : ''}`
    : d.splashRadius > 0
      ? `auto · AoE ${stats.splashRadius.toFixed(1)}`
      : 'auto';
  return `${stats.effectiveDps} DPS${bonus} · ${stats.damage} dmg / ${stats.cooldown.toFixed(2)}s · ${mode}`;
}

function offerMeta(
  offer: UpgradeOffer,
  run: RunState,
): { badge: string; title: string; desc: string } {
  if (offer.kind === 'weapon') {
    const d = WEAPON_PAD_DEFS[offer.id];
    const arc = d.arc === 'any' ? '360°' : 'shoulder arc';
    const dpsLine = formatWeaponDpsLine(offer.id, run);
    return {
      badge: d.manual ? 'Artillery' : 'Auto-Turret',
      title: d.name,
      desc: `${dpsLine} · ${arc}. ${d.summary}`,
    };
  }
  if (offer.kind === 'general') {
    const d = GENERAL_PAD_DEFS[offer.id];
    return { badge: GENERAL_BADGE[d.category], title: d.name, desc: d.summary };
  }
  if (offer.kind === 'refit') {
    const d = REFIT_DEFS[offer.id];
    return { badge: 'Refit', title: d.name, desc: d.summary };
  }
  const d = EDICT_DEFS[offer.id];
  return { badge: 'Edict', title: d.name, desc: d.summary };
}

/** "Slot 2, right arc" for a weapon mount whose arc matters. */
function weaponSlotLabel(slot: number, arcMatters: boolean): string {
  const facing = HQ_WEAPON_FACINGS[slot % HQ_WEAPON_FACINGS.length] ?? 'front';
  return arcMatters ? `Slot ${slot + 1}, ${facing} arc` : `Slot ${slot + 1}`;
}

function renderOfferButtons(
  run: RunState,
  offer: UpgradeOffer,
  labelPrefix: string,
  disabled: boolean,
  onPick: (target: ApplyOfferTarget) => void,
): HTMLDivElement {
  const row = document.createElement('div');
  row.className = 'btn-row';

  const makeBtn = (text: string, cls: string, target: ApplyOfferTarget): void => {
    const b = document.createElement('button');
    b.className = `action-btn ${cls}`;
    b.textContent = text;
    b.disabled = disabled;
    b.addEventListener('click', () => onPick(target));
    row.appendChild(b);
  };

  if (offer.kind === 'edict') {
    makeBtn(labelPrefix, 'good', {});
    return row;
  }

  if (offer.kind === 'weapon') {
    const ctx = getModContext(run);
    const newStats = computeWeaponStats({ id: offer.id, refits: [] }, ctx);
    const arcMatters = WEAPON_PAD_DEFS[offer.id].arc === 'mount';
    const empty = run.weaponPads.findIndex((w) => w === null);
    if (empty !== -1) {
      makeBtn(
        `${labelPrefix} (${weaponSlotLabel(empty, arcMatters)} · ${newStats.effectiveDps} DPS)`,
        'good',
        { replaceSlot: empty },
      );
    } else {
      for (let i = 0; i < run.weaponPads.length; i++) {
        const existing = run.weaponPads[i];
        const name = existing ? WEAPON_PAD_DEFS[existing.id].name : `Slot ${i + 1}`;
        const curDps = existing ? computeWeaponStats(existing, ctx).effectiveDps : 0;
        const diff = Number((newStats.effectiveDps - curDps).toFixed(1));
        const sign = diff >= 0 ? '+' : '';
        const side = i === 0 ? 'L' : i === 1 ? 'R' : `S${i + 1}`;
        makeBtn(
          `Replace ${side} ${name} (${curDps}→${newStats.effectiveDps} DPS, ${sign}${diff})`,
          diff >= 0 ? 'good' : 'warn',
          { replaceSlot: i },
        );
      }
    }
    return row;
  }

  if (offer.kind === 'general') {
    const empty = run.generalPads.findIndex((g) => g === null);
    if (empty !== -1) {
      makeBtn(`${labelPrefix} (Slot ${empty + 1})`, 'good', { replaceSlot: empty });
    } else {
      for (let i = 0; i < run.generalPads.length; i++) {
        const existing = run.generalPads[i];
        const name = existing ? GENERAL_PAD_DEFS[existing.id].shortName : `Slot ${i + 1}`;
        makeBtn(`Replace ${name}`, 'warn', { replaceSlot: i });
      }
    }
    return row;
  }

  // Refit: show compatible mounted pads (with effective DPS delta for weapons)
  const ctx = getModContext(run);
  for (let i = 0; i < run.weaponPads.length; i++) {
    const pad = run.weaponPads[i];
    if (pad && canApplyRefitToWeapon(offer.id, pad)) {
      const before = computeWeaponStats(pad, ctx).effectiveDps;
      const after = computeWeaponStats(
        { id: pad.id, refits: [...pad.refits, offer.id] },
        ctx,
      ).effectiveDps;
      const dpsNote = after !== before ? ` (${before}→${after} DPS)` : '';
      makeBtn(`Mount on ${WEAPON_PAD_DEFS[pad.id].name}${dpsNote}`, '', {
        refitTargetKind: 'weapon',
        refitTargetSlot: i,
      });
    }
  }
  for (let i = 0; i < run.generalPads.length; i++) {
    const pad = run.generalPads[i];
    if (pad && canApplyRefitToGeneral(offer.id, pad)) {
      makeBtn(`Mount on ${GENERAL_PAD_DEFS[pad.id].shortName}`, '', {
        refitTargetKind: 'general',
        refitTargetSlot: i,
      });
    }
  }
  return row;
}

export function createHud(root: HTMLElement, cb: HudCallbacks): HudController {
  root.innerHTML = `
    <div id="top-bar">
      <div class="top-group">
        <span class="stat-pill"><span class="dot hull"></span><span id="hud-hull">400</span></span>
        <span class="stat-pill" id="hud-ore-wrap"><span class="dot ore"></span><span id="hud-ore">35</span></span>
        <span class="stat-pill"><span class="dot fuel"></span><span id="hud-alt">0m</span></span>
      </div>
      <div class="top-group">
        <span class="threat-pill red hidden" id="hud-blocked">BLOCKED</span>
        <span class="threat-pill green" id="hud-threat">GREEN</span>
        <button class="pill-btn" id="hud-pause-btn">II</button>
      </div>
    </div>
    <div id="walker-deck"></div>
    <div id="phase-modal" class="modal-backdrop hidden"></div>
  `;

  const hullEl = req<HTMLSpanElement>(root, '#hud-hull');
  const oreWrap = req<HTMLSpanElement>(root, '#hud-ore-wrap');
  const oreEl = req<HTMLSpanElement>(root, '#hud-ore');
  const altEl = req<HTMLSpanElement>(root, '#hud-alt');
  const blockedEl = req<HTMLSpanElement>(root, '#hud-blocked');
  const threatEl = req<HTMLSpanElement>(root, '#hud-threat');
  const pauseBtn = req<HTMLButtonElement>(root, '#hud-pause-btn');
  const walkerDeck = req<HTMLDivElement>(root, '#walker-deck');
  const phaseModal = req<HTMLDivElement>(root, '#phase-modal');

  let lastPhaseKey = '';
  let lastBarKey = '';

  // Drag-from-bar state
  let dragSlot: number | null = null;
  let dragPointerId: number | null = null;
  let dragStartY = 0;
  let dragMoved = false;

  const onWindowMove = (e: PointerEvent): void => {
    if (dragSlot === null || e.pointerId !== dragPointerId) return;
    if (Math.abs(e.clientY - dragStartY) > 16) {
      dragMoved = true;
      cb.setUi({
        armedSlot: dragSlot,
        draggingAbility: true,
        selectedSquad: null,
        pointerWorld: cb.screenToWorld(e.clientX, e.clientY),
      });
    }
  };

  const onWindowUp = (e: PointerEvent): void => {
    if (dragSlot === null || e.pointerId !== dragPointerId) return;
    const slot = dragSlot;
    const moved = dragMoved;
    dragSlot = null;
    dragPointerId = null;
    dragMoved = false;

    if (moved) {
      const world = cb.screenToWorld(e.clientX, e.clientY);
      cb.dispatchArena({ type: 'useAbility', slotIndex: slot, x: world.x, y: world.y });
      cb.setUi({ armedSlot: null, draggingAbility: false });
    }
  };

  window.addEventListener('pointermove', onWindowMove);
  window.addEventListener('pointerup', onWindowUp);
  window.addEventListener('pointercancel', onWindowUp);

  pauseBtn.addEventListener('click', () => {
    cb.dispatchArena({ type: 'togglePause' });
  });

  const rerender = (): void => {
    lastPhaseKey = '';
  };

  const sectionHeading = (text: string): HTMLHeadingElement => {
    const h = document.createElement('h3');
    h.className = 'modal-section';
    h.textContent = text;
    return h;
  };

  const renderCheckpoint = (run: RunState, card: HTMLDivElement): void => {
    const h = document.createElement('h2');
    h.textContent = `Checkpoint ${run.checkpointsReached} · ${Math.floor(run.altitude * CLIMB.metersPerTile)}m`;
    card.appendChild(h);

    const sub = document.createElement('p');
    sub.className = 'modal-sub';
    sub.textContent = `+${CHECKPOINT_PAYOUT} Ore payout. Ore ${Math.floor(run.bankOre)} = ${fuelSecondsLeft(run.bankOre)}s of fuel · Hull ${run.hullHp}/${run.maxHullHp}. Surviving squads ranked up.`;
    card.appendChild(sub);

    // The free pick of 3.
    if (run.pendingOffers.length > 0) {
      card.appendChild(sectionHeading('Free pick: choose 1'));
      const list = document.createElement('div');
      list.className = 'card-list';
      run.pendingOffers.forEach((offer, idx) => {
        const meta = offerMeta(offer, run);
        const box = document.createElement('div');
        box.className = 'offer-card';
        box.innerHTML = `
          <div class="offer-head">
            <span class="offer-title">${meta.title}</span>
            <span class="offer-tag">${meta.badge}</span>
          </div>
          <div class="offer-desc">${meta.desc}</div>
        `;
        box.appendChild(
          renderOfferButtons(run, offer, 'Take', false, (target) => {
            claimRewardOffer(run, idx, target);
            rerender();
          }),
        );
        list.appendChild(box);
      });
      card.appendChild(list);

      const skip = document.createElement('button');
      skip.className = 'action-btn secondary';
      skip.style.width = '100%';
      skip.style.marginTop = '8px';
      skip.textContent = 'Skip the pick';
      skip.addEventListener('click', () => {
        claimRewardOffer(run, -1);
        rerender();
      });
      card.appendChild(skip);
    }

    // The shop: every Ore spent is fuel you won't have during the next stall.
    card.appendChild(sectionHeading('Shop'));
    const list = document.createElement('div');
    list.className = 'card-list';
    run.pendingShop.forEach((item, idx) => {
      const after = `after: ${fuelSecondsLeft(run.bankOre - item.cost)}s of fuel`;
      const box = document.createElement('div');
      box.className = 'offer-card';
      const tag = item.sold ? 'SOLD' : `${item.cost} ORE · ${after}`;
      if (item.kind === 'hull_repair') {
        box.innerHTML = `
          <div class="offer-head">
            <span class="offer-title">Hull Patch (+${item.healAmount ?? 120} HP)</span>
            <span class="offer-tag">${tag}</span>
          </div>
          <div class="offer-desc">Restore HQ Walker hull (${run.hullHp}/${run.maxHullHp}).</div>
        `;
        const btn = document.createElement('button');
        btn.className = 'action-btn good';
        btn.style.width = '100%';
        btn.textContent = item.sold ? 'Purchased' : `Repair (${item.cost} Ore)`;
        btn.disabled = item.sold || run.bankOre < item.cost || run.hullHp >= run.maxHullHp;
        btn.addEventListener('click', () => {
          buyShopItem(run, idx);
          rerender();
        });
        box.appendChild(btn);
      } else if (item.offer) {
        const meta = offerMeta(item.offer, run);
        box.innerHTML = `
          <div class="offer-head">
            <span class="offer-title">${meta.title}</span>
            <span class="offer-tag">${tag}</span>
          </div>
          <div class="offer-desc">${meta.badge}: ${meta.desc}</div>
        `;
        const ownedEdict = item.offer.kind === 'edict' && run.edicts.includes(item.offer.id);
        box.appendChild(
          renderOfferButtons(
            run,
            item.offer,
            item.sold ? 'Purchased' : ownedEdict ? 'Owned' : `Buy (${item.cost} Ore)`,
            item.sold || ownedEdict || run.bankOre < item.cost,
            (target) => {
              buyShopItem(run, idx, target);
              rerender();
            },
          ),
        );
      }
      list.appendChild(box);
    });
    card.appendChild(list);

    const go = document.createElement('button');
    go.className = 'action-btn good';
    go.style.width = '100%';
    go.style.marginTop = '10px';
    go.textContent = 'Continue the climb ▲';
    go.addEventListener('click', () => {
      rerender();
      cb.continueClimb();
    });
    card.appendChild(go);
  };

  const renderGameOver = (run: RunState, card: HTMLDivElement): void => {
    const meters = Math.floor(run.altitude * CLIMB.metersPerTile);
    const best = Math.max(readBestAltitude(), meters);
    if (best === meters) writeBestAltitude(best);

    const h = document.createElement('h2');
    h.style.color = '#ff6b5e';
    h.textContent = 'HQ WALKER DESTROYED';
    card.appendChild(h);

    const sub = document.createElement('p');
    sub.className = 'modal-sub';
    sub.textContent = `Reached ${meters}m${meters >= best && meters > 0 ? ' (new best!)' : ` · best ${best}m`} · Checkpoints: ${run.checkpointsReached} · Kills: ${run.totalKills} · Ore salvaged: ${Math.floor(run.totalOreSalvaged)}`;
    card.appendChild(sub);

    const restart = document.createElement('button');
    restart.className = 'action-btn good';
    restart.style.width = '100%';
    restart.textContent = 'Start a new climb';
    restart.addEventListener('click', () => {
      rerender();
      cb.restartRun();
    });
    card.appendChild(restart);
  };

  const renderPhaseModal = (run: RunState): void => {
    if (run.phase === 'climbing') {
      phaseModal.classList.add('hidden');
      return;
    }
    const card = document.createElement('div');
    card.className = 'modal-card';
    if (run.phase === 'checkpoint') renderCheckpoint(run, card);
    else renderGameOver(run, card);
    phaseModal.replaceChildren(card);
    phaseModal.classList.remove('hidden');
  };

  const barKeyFor = (arena: ArenaState): string =>
    [
      ...arena.hq.turrets.map((t) => `w${t.slotIndex}:${t.padId}`),
      ...arena.abilities.map((a) => `g${a.slotIndex}:${a.padId}`),
      ...arena.squads.map((q) => `s${q.slotIndex}:${q.padId}`),
    ].join(',');

  const rebuildDeck = (run: RunState, arena: ArenaState): void => {
    walkerDeck.replaceChildren();

    // 1. Shoulder Weapon Pad overlays (tap directly on Artillery turrets to fire; Auto-Turrets show passive badge)
    for (let i = 0; i < run.weaponPads.length; i++) {
      const pad = run.weaponPads[i];
      if (!pad) continue;
      const def = WEAPON_PAD_DEFS[pad.id];
      const btn = document.createElement('button');
      btn.className = def.manual ? 'deck-btn weapon' : 'deck-btn weapon auto';
      btn.dataset['weapon'] = String(i);
      if (def.manual) {
        btn.innerHTML = `
          <span class="icon">${WEAPON_ICON[pad.id]}</span>
          <span class="pips"></span>
          <span class="sub"></span>
        `;
        btn.addEventListener('click', () => {
          cb.dispatchArena({ type: 'fireWeapon', slotIndex: i });
        });
      } else {
        btn.innerHTML = `
          <span class="title">${def.id === 'pd_turret' ? 'PD' : def.id === 'flak' ? 'FLAK' : 'AUTO'}</span>
        `;
      }
      walkerDeck.appendChild(btn);
    }

    // 2. Inline General Pad deck bays overlaid directly inside the HQ Walker's lower deck
    for (let i = 0; i < run.generalPads.length; i++) {
      const pad = run.generalPads[i];
      const btn = document.createElement('button');
      btn.dataset['bay'] = String(i);
      if (!pad) {
        btn.className = 'deck-btn empty';
        btn.innerHTML = `<span class="sub">OPEN</span>`;
        walkerDeck.appendChild(btn);
        continue;
      }
      const def = GENERAL_PAD_DEFS[pad.id];
      btn.className = `deck-btn ${def.category}`;
      if (def.category === 'unit') {
        btn.dataset['squad'] = String(i);
        btn.innerHTML = `
          <span class="icon">${GENERAL_ICON[pad.id]}</span>
          <span class="title">${def.shortName}</span>
          <span class="sub"></span>
        `;
        btn.addEventListener('click', () => {
          const ui = cb.getUi();
          const next = ui.selectedSquad === i ? null : i;
          cb.setUi({ selectedSquad: next, armedSlot: null, draggingAbility: false });
        });
      } else {
        btn.dataset['slot'] = String(i);
        btn.innerHTML = `
          <span class="icon">${GENERAL_ICON[pad.id]}</span>
          <span class="pips"></span>
          <span class="sub"></span>
        `;
        btn.addEventListener('pointerdown', (e) => {
          const curArena = cb.getArena();
          if (!curArena || curArena.outcome !== 'playing') return;
          const curAb = curArena.abilities.find((a) => a.slotIndex === i);
          if (!curAb || curAb.charges < 1) return;
          if (!def.targeted) {
            cb.dispatchArena({ type: 'useAbility', slotIndex: i });
            return;
          }
          dragSlot = i;
          dragPointerId = e.pointerId;
          dragStartY = e.clientY;
          dragMoved = false;
        });
        btn.addEventListener('click', () => {
          if (!def.targeted) return;
          const ui = cb.getUi();
          const next = ui.armedSlot === i ? null : i;
          cb.setUi({ armedSlot: next, draggingAbility: false, selectedSquad: null });
        });
      }
      walkerDeck.appendChild(btn);
    }

    lastBarKey = barKeyFor(arena);
  };

  const pips = (have: number, max: number): string =>
    '●'.repeat(Math.max(0, have)) + '○'.repeat(Math.max(0, max - have));

  const sync = (): void => {
    const run = cb.getRun();
    const arena = cb.getArena();
    const ui = cb.getUi();

    // Top bar stats
    const curHp = arena ? Math.ceil(arena.hq.hp) : run.hullHp;
    const maxHp = arena ? arena.hq.maxHp : run.maxHullHp;
    hullEl.textContent = `${curHp}/${maxHp}`;
    const ore = Math.floor(run.bankOre);
    oreEl.textContent = ore > 0 ? `${ore} · ${fuelSecondsLeft(run.bankOre)}s` : 'EMPTY';
    oreWrap.classList.toggle('danger', fuelSecondsLeft(run.bankOre) <= 10);

    if (run.phase === 'climbing' && arena) {
      const toNext = Math.max(0, Math.ceil(arena.nextCheckpointAt - arena.scrollY));
      altEl.textContent = `${altitudeMeters(arena)}m · CP ${toNext * CLIMB.metersPerTile}m`;
      threatEl.textContent = `${arena.threatTier.toUpperCase()} ${Math.floor(arena.threat)}`;
      threatEl.className = `threat-pill ${arena.threatTier}`;
      blockedEl.classList.toggle('hidden', !arena.blocked);
      pauseBtn.classList.toggle('active', arena.paused);
      pauseBtn.textContent = arena.paused ? '▶' : 'II';
      pauseBtn.style.display = '';
    } else {
      altEl.textContent = `${Math.floor(run.altitude * CLIMB.metersPerTile)}m`;
      blockedEl.classList.add('hidden');
      pauseBtn.style.display = 'none';
    }

    // Diegetic in-walker deck buttons overlaid directly inside the colossal HQ Walker's bays
    if (run.phase === 'climbing' && arena) {
      walkerDeck.classList.remove('hidden');
      if (barKeyFor(arena) !== lastBarKey) rebuildDeck(run, arena);

      const vp = cb.getViewport();
      const walkOffsetY = (1 - arena.hq.walkInProgress) * 6.5;
      const drawY = arena.hq.y + walkOffsetY;
      const wSize = Math.max(46, Math.round(vp.tileSize * 4.3));
      const bayW = Math.max(46, Math.round(vp.tileSize * 4.2));
      const bayH = Math.max(42, Math.round(vp.tileSize * 3.7));

      walkerDeck.querySelectorAll<HTMLButtonElement>('.deck-btn').forEach((btn) => {
        const pipsEl = btn.querySelector('.pips');
        const subEl = btn.querySelector('.sub');

        if (btn.dataset['weapon'] !== undefined) {
          const slot = Number(btn.dataset['weapon']);
          const off = HQ_WEAPON_OFFSETS[slot % HQ_WEAPON_OFFSETS.length] ?? [0, -3.55];
          const pos = vp.worldToScreen(arena.hq.x + off[0], drawY + off[1]);
          btn.style.left = `${Math.round(pos.x)}px`;
          btn.style.top = `${Math.round(pos.y)}px`;
          const isAuto = btn.classList.contains('auto');
          const sz = isAuto ? Math.round(wSize * 0.56) : wSize;
          btn.style.width = `${sz}px`;
          btn.style.height = `${sz}px`;
          if (isAuto) return;

          const turret = arena.hq.turrets.find((t) => t.slotIndex === slot);
          if (!turret) return;
          if (pipsEl) pipsEl.textContent = pips(turret.charges, turret.maxCharges);
          const hasTarget = hasArtilleryTarget(arena, turret, run);
          btn.disabled = turret.charges < 1 || !hasTarget;
          if (subEl) {
            if (turret.charges < 1) subEl.textContent = `${Math.ceil(turret.attackCd)}s`;
            else if (!hasTarget) subEl.textContent = 'WAIT';
            else subEl.textContent = 'FIRE';
          }
          return;
        }

        const bayIdx = Number(btn.dataset['bay']);
        const off = HQ_GENERAL_OFFSETS[bayIdx % HQ_GENERAL_OFFSETS.length] ?? [0, 1.35];
        const pos = vp.worldToScreen(arena.hq.x + off[0], drawY + off[1]);
        btn.style.left = `${Math.round(pos.x)}px`;
        btn.style.top = `${Math.round(pos.y)}px`;
        btn.style.width = `${bayW}px`;
        btn.style.height = `${bayH}px`;

        if (btn.dataset['squad'] !== undefined) {
          const slot = Number(btn.dataset['squad']);
          const squad = arena.squads.find((q) => q.slotIndex === slot);
          if (!squad) return;
          const alive = squadMembers(arena, slot).length;
          if (subEl) {
            subEl.textContent =
              alive < squad.size
                ? `${alive}/${squad.size} · ${Math.ceil(squad.respawnTimer)}s`
                : `${alive}/${squad.size}`;
          }
          btn.disabled = alive === 0;
          btn.classList.toggle('armed', ui.selectedSquad === slot);
          return;
        }

        if (btn.dataset['slot'] !== undefined) {
          const ab = arena.abilities.find((a) => a.slotIndex === Number(btn.dataset['slot']));
          if (!ab) return;
          if (pipsEl) pipsEl.textContent = pips(ab.charges, ab.maxCharges);
          const atCap = ab.activeCap > 0 && ab.activeCount >= ab.activeCap;
          const healCapped = ab.healCap > 0 && ab.healUsed >= ab.healCap;
          const noOre = ab.padId === 'harvester_pod' && !hasHarvestableOre(arena);
          btn.disabled = ab.charges < 1 || atCap || healCapped || noOre;
          btn.classList.toggle('armed', ui.armedSlot === ab.slotIndex);
          if (subEl) {
            if (healCapped) subEl.textContent = 'CAP';
            else if (noOre) subEl.textContent = 'NO ORE';
            else if (ab.charges < ab.maxCharges) subEl.textContent = `${Math.ceil(ab.cdTimer)}s`;
            else if (ab.activeCap > 0) subEl.textContent = `${ab.activeCount}/${ab.activeCap}`;
            else subEl.textContent = 'RDY';
          }
        }
      });
    } else {
      walkerDeck.classList.add('hidden');
      lastBarKey = '';
    }

    // Checkpoint and death screens (rebuilt only when their contents change)
    const phaseKey =
      run.phase === 'climbing'
        ? 'climbing'
        : `${run.phase}:${run.checkpointsReached}:${Math.floor(run.bankOre)}:${run.hullHp}:${run.pendingOffers.length}:${run.pendingShop.map((s) => s.sold).join('')}`;
    if (phaseKey !== lastPhaseKey) {
      lastPhaseKey = phaseKey;
      renderPhaseModal(run);
    }
  };

  return { sync };
}
