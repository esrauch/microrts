/**
 * Phone-first HUD and progression modals for the Fleeing HQ Walker roguelike.
 * Supports both drag-from-bar AND tap-icon-then-tap-map ability targeting.
 */
import {
  EDICT_DEFS,
  GENERAL_PAD_DEFS,
  MANDATE_DEFS,
  REFIT_DEFS,
  WEAPON_PAD_DEFS,
  canApplyRefitToGeneral,
  canApplyRefitToWeapon,
  type UpgradeOffer,
} from '../game/modules';
import {
  applyRepairBay,
  buyShopItem,
  chooseEventOption,
  claimRewardOffer,
  leaveNonCombatStop,
  reachableNextNodes,
  type ApplyOfferTarget,
  type RunState,
} from '../game/run';
import { canLeaveArena } from '../game/sim';
import type { ArenaCommand, ArenaState, Vec2 } from '../game/types';
import type { RenderUiState } from '../render/canvas';

export interface HudCallbacks {
  getRun(): RunState;
  getArena(): ArenaState | null;
  getUi(): RenderUiState;
  setUi(patch: Partial<RenderUiState>): void;
  screenToWorld(clientX: number, clientY: number): Vec2;
  dispatchArena(cmd: ArenaCommand): void;
  onRunStateChanged(): void;
  restartRun(): void;
}

export interface HudController {
  sync(): void;
  toggleMap(): void;
  isMapOpen(): boolean;
}

function req<T extends Element>(root: ParentNode, sel: string): T {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`HUD missing element ${sel}`);
  return el;
}

function offerMeta(offer: UpgradeOffer): { badge: string; title: string; desc: string } {
  if (offer.kind === 'weapon') {
    const d = WEAPON_PAD_DEFS[offer.id];
    return { badge: 'Weapon Pad', title: d.name, desc: d.summary };
  }
  if (offer.kind === 'general') {
    const d = GENERAL_PAD_DEFS[offer.id];
    return { badge: 'General Pad', title: d.name, desc: d.summary };
  }
  if (offer.kind === 'refit') {
    const d = REFIT_DEFS[offer.id];
    return { badge: 'Refit', title: d.name, desc: d.summary };
  }
  const d = EDICT_DEFS[offer.id];
  return { badge: 'Edict', title: d.name, desc: d.summary };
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
    const empty = run.weaponPads.findIndex((w) => w === null);
    if (empty !== -1) {
      makeBtn(`${labelPrefix} (Slot ${empty + 1})`, 'good', { replaceSlot: empty });
    } else {
      for (let i = 0; i < run.weaponPads.length; i++) {
        const existing = run.weaponPads[i];
        const name = existing ? WEAPON_PAD_DEFS[existing.id].name : `Slot ${i + 1}`;
        makeBtn(`Replace ${name}`, 'warn', { replaceSlot: i });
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

  // Refit: show compatible mounted pads
  for (let i = 0; i < run.weaponPads.length; i++) {
    const pad = run.weaponPads[i];
    if (pad && canApplyRefitToWeapon(offer.id, pad)) {
      makeBtn(`Mount on ${WEAPON_PAD_DEFS[pad.id].name}`, '', {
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
        <span class="stat-pill"><span class="dot ore"></span><span id="hud-ore">35</span></span>
        <span class="stat-pill" id="hud-fuel-wrap"><span class="dot fuel"></span><span id="hud-fuel">0/60</span></span>
      </div>
      <div class="top-group">
        <span class="threat-pill green" id="hud-threat">GREEN</span>
        <button class="pill-btn" id="hud-map-btn">MAP</button>
        <button class="pill-btn" id="hud-pause-btn">II</button>
      </div>
    </div>
    <button id="leave-btn" class="hidden">LEAVE ARENA →</button>
    <div id="bottom-bar"></div>
    <div id="phase-modal" class="modal-backdrop hidden"></div>
    <div id="map-modal" class="modal-backdrop hidden"></div>
  `;

  const hullEl = req<HTMLSpanElement>(root, '#hud-hull');
  const oreEl = req<HTMLSpanElement>(root, '#hud-ore');
  const fuelWrap = req<HTMLSpanElement>(root, '#hud-fuel-wrap');
  const fuelEl = req<HTMLSpanElement>(root, '#hud-fuel');
  const threatEl = req<HTMLSpanElement>(root, '#hud-threat');
  const mapBtn = req<HTMLButtonElement>(root, '#hud-map-btn');
  const pauseBtn = req<HTMLButtonElement>(root, '#hud-pause-btn');
  const leaveBtn = req<HTMLButtonElement>(root, '#leave-btn');
  const bottomBar = req<HTMLDivElement>(root, '#bottom-bar');
  const phaseModal = req<HTMLDivElement>(root, '#phase-modal');
  const mapModal = req<HTMLDivElement>(root, '#map-modal');

  let mapOpen = false;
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

  leaveBtn.addEventListener('click', () => {
    cb.dispatchArena({ type: 'leaveArena' });
  });

  const renderMapModal = (): void => {
    if (!mapOpen) {
      mapModal.classList.add('hidden');
      return;
    }
    const run = cb.getRun();
    const { route } = run;
    const reachable = new Set(reachableNextNodes(run).map((n) => n.id));
    const visited = new Set(route.visitedIds);

    const card = document.createElement('div');
    card.className = 'modal-card';

    const title = document.createElement('h2');
    title.textContent = `Act ${run.act} Route Map`;
    card.appendChild(title);

    const sub = document.createElement('p');
    sub.className = 'modal-sub';
    sub.textContent = `Act Boss: ${route.boss.name} — ${route.boss.twistText}`;
    card.appendChild(sub);

    // Draw rows top-down (Boss at top, start at bottom)
    for (let r = route.rows - 1; r >= 0; r--) {
      const rowDiv = document.createElement('div');
      rowDiv.className = 'dag-row';
      const nodes = route.nodes.filter((n) => n.row === r);
      for (const n of nodes) {
        const nd = document.createElement('div');
        const cls = ['dag-node'];
        if (n.kind === 'boss') cls.push('boss');
        if (n.id === route.currentNodeId) cls.push('current');
        else if (visited.has(n.id)) cls.push('visited');
        else if (reachable.has(n.id)) cls.push('reachable');
        nd.className = cls.join(' ');
        nd.textContent = `${n.kind.toUpperCase()} · ${n.label}`;
        rowDiv.appendChild(nd);
      }
      card.appendChild(rowDiv);
    }

    // Mounted chassis loadout summary
    const loadout = document.createElement('div');
    loadout.className = 'loadout-box';
    const wText = run.weaponPads
      .map((w) =>
        w
          ? `${WEAPON_PAD_DEFS[w.id].name}${w.refits.length ? ` (+${w.refits.length})` : ''}`
          : 'Empty',
      )
      .join(', ');
    const gText = run.generalPads
      .map((g) =>
        g
          ? `${GENERAL_PAD_DEFS[g.id].shortName}${g.refits.length ? ` (+${g.refits.length})` : ''}`
          : 'Empty',
      )
      .join(', ');
    const eText = run.edicts.length ? run.edicts.map((e) => EDICT_DEFS[e].name).join(', ') : 'None';
    const mText = run.mandates.length
      ? run.mandates.map((m) => MANDATE_DEFS[m].name).join(', ')
      : 'None';
    loadout.innerHTML = `
      <div><strong>Weapons:</strong> ${wText}</div>
      <div><strong>General:</strong> ${gText}</div>
      <div><strong>Edicts:</strong> ${eText}</div>
      <div><strong>Mandates:</strong> ${mText}</div>
    `;
    card.appendChild(loadout);

    const closeBtn = document.createElement('button');
    closeBtn.className = 'action-btn secondary';
    closeBtn.style.width = '100%';
    closeBtn.style.marginTop = '12px';
    closeBtn.textContent = 'Close Map';
    closeBtn.addEventListener('click', () => {
      mapOpen = false;
      mapModal.classList.add('hidden');
    });
    card.appendChild(closeBtn);

    mapModal.replaceChildren(card);
    mapModal.classList.remove('hidden');
  };

  mapBtn.addEventListener('click', () => {
    mapOpen = !mapOpen;
    renderMapModal();
  });

  const renderPhaseModal = (run: RunState): void => {
    if (run.phase === 'arena' || run.phase === 'fork') {
      phaseModal.classList.add('hidden');
      return;
    }

    const card = document.createElement('div');
    card.className = 'modal-card';

    if (run.phase === 'reward') {
      const h = document.createElement('h2');
      h.textContent = 'Salvage Requisition';
      card.appendChild(h);

      const sub = document.createElement('p');
      sub.className = 'modal-sub';
      sub.textContent = `Choose 1 upgrade to mount on your HQ Walker (Act ${run.act}).`;
      card.appendChild(sub);

      const list = document.createElement('div');
      list.className = 'card-list';
      run.pendingOffers.forEach((offer, idx) => {
        const meta = offerMeta(offer);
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
          renderOfferButtons(run, offer, 'Select', false, (target) => {
            claimRewardOffer(run, idx, target);
            lastPhaseKey = '';
            cb.onRunStateChanged();
          }),
        );
        list.appendChild(box);
      });
      card.appendChild(list);

      const skip = document.createElement('button');
      skip.className = 'action-btn secondary';
      skip.style.width = '100%';
      skip.style.marginTop = '10px';
      skip.textContent = 'Skip & Move On';
      skip.addEventListener('click', () => {
        claimRewardOffer(run, -1);
        lastPhaseKey = '';
        cb.onRunStateChanged();
      });
      card.appendChild(skip);
    } else if (run.phase === 'shop') {
      const h = document.createElement('h2');
      h.textContent = 'Orbital Supply Depot';
      card.appendChild(h);

      const sub = document.createElement('p');
      sub.className = 'modal-sub';
      sub.textContent =
        run.pendingShop.length === 0
          ? 'Depot shutters are locked under Emergency Requisition.'
          : `Banked Ore: ${run.bankOre}. Spend Ore on chassis modules, Refits, or hull repairs.`;
      card.appendChild(sub);

      const list = document.createElement('div');
      list.className = 'card-list';
      run.pendingShop.forEach((item, idx) => {
        const box = document.createElement('div');
        box.className = 'offer-card';
        if (item.kind === 'hull_repair') {
          box.innerHTML = `
            <div class="offer-head">
              <span class="offer-title">Hull Patch (+${item.healAmount ?? 120} HP)</span>
              <span class="offer-tag">${item.sold ? 'SOLD' : `${item.cost} ORE`}</span>
            </div>
            <div class="offer-desc">Restore HQ Walker hull integrity (${run.hullHp}/${run.maxHullHp}).</div>
          `;
          const btn = document.createElement('button');
          btn.className = 'action-btn good';
          btn.style.width = '100%';
          btn.textContent = item.sold ? 'Purchased' : `Repair (${item.cost} Ore)`;
          btn.disabled = item.sold || run.bankOre < item.cost || run.hullHp >= run.maxHullHp;
          btn.addEventListener('click', () => {
            buyShopItem(run, idx);
            lastPhaseKey = '';
            cb.onRunStateChanged();
          });
          box.appendChild(btn);
        } else if (item.offer) {
          const meta = offerMeta(item.offer);
          box.innerHTML = `
            <div class="offer-head">
              <span class="offer-title">${meta.title}</span>
              <span class="offer-tag">${item.sold ? 'SOLD' : `${item.cost} ORE`}</span>
            </div>
            <div class="offer-desc">${meta.desc}</div>
          `;
          box.appendChild(
            renderOfferButtons(
              run,
              item.offer,
              item.sold ? 'Purchased' : `Buy (${item.cost} Ore)`,
              item.sold || run.bankOre < item.cost,
              (target) => {
                buyShopItem(run, idx, target);
                lastPhaseKey = '';
                cb.onRunStateChanged();
              },
            ),
          );
        }
        list.appendChild(box);
      });
      card.appendChild(list);

      const leave = document.createElement('button');
      leave.className = 'action-btn secondary';
      leave.style.width = '100%';
      leave.style.marginTop = '10px';
      leave.textContent = 'Leave Depot →';
      leave.addEventListener('click', () => {
        leaveNonCombatStop(run);
        lastPhaseKey = '';
        cb.onRunStateChanged();
      });
      card.appendChild(leave);
    } else if (run.phase === 'repair') {
      const h = document.createElement('h2');
      h.textContent = 'Field Repair Bay';
      card.appendChild(h);

      const sub = document.createElement('p');
      sub.className = 'modal-sub';
      sub.textContent = `Current Hull: ${run.hullHp}/${run.maxHullHp} · Bank Ore: ${run.bankOre}.`;
      card.appendChild(sub);

      const list = document.createElement('div');
      list.className = 'card-list';

      const b1 = document.createElement('button');
      b1.className = 'action-btn good';
      b1.textContent = `Free Field Patch (+${Math.round(run.maxHullHp * 0.35)} Hull HP)`;
      b1.addEventListener('click', () => {
        applyRepairBay(run, 'free_patch');
        lastPhaseKey = '';
        cb.onRunStateChanged();
      });
      list.appendChild(b1);

      const b2 = document.createElement('button');
      b2.className = 'action-btn';
      b2.textContent = 'Full Hull Overhaul (100% Hull · 45 Ore)';
      b2.disabled = run.bankOre < 45 || run.hullHp >= run.maxHullHp;
      b2.addEventListener('click', () => {
        applyRepairBay(run, 'full_overhaul');
        lastPhaseKey = '';
        cb.onRunStateChanged();
      });
      list.appendChild(b2);

      card.appendChild(list);
    } else if (run.phase === 'event' && run.pendingEvent) {
      const ev = run.pendingEvent;
      const h = document.createElement('h2');
      h.textContent = ev.title;
      card.appendChild(h);

      const sub = document.createElement('p');
      sub.className = 'modal-sub';
      sub.textContent = ev.body;
      card.appendChild(sub);

      const list = document.createElement('div');
      list.className = 'card-list';
      ev.choices.forEach((choice, idx) => {
        const box = document.createElement('div');
        box.className = 'offer-card';
        box.innerHTML = `
          <div class="offer-head"><span class="offer-title">${choice.label}</span></div>
          <div class="offer-desc">${choice.detail}</div>
        `;
        const btn = document.createElement('button');
        btn.className = `action-btn ${choice.kind === 'mandate' ? 'warn' : 'good'}`;
        btn.style.width = '100%';
        btn.textContent = 'Confirm';
        btn.addEventListener('click', () => {
          chooseEventOption(run, idx);
          lastPhaseKey = '';
          cb.onRunStateChanged();
        });
        box.appendChild(btn);
        list.appendChild(box);
      });
      card.appendChild(list);
    } else if (run.phase === 'victory' || run.phase === 'gameover') {
      const won = run.phase === 'victory';
      const h = document.createElement('h2');
      h.style.color = won ? '#56ff9a' : '#ff6b5e';
      h.textContent = won ? 'PURSUIT OUTRUN — VICTORY' : 'HQ WALKER DESTROYED';
      card.appendChild(h);

      const sub = document.createElement('p');
      sub.className = 'modal-sub';
      sub.textContent = `Act ${run.act}/${run.maxActs} · Arenas Cleared: ${run.arenasCleared} · Kills: ${run.totalKills} · Ore Salvaged: ${run.totalOreSalvaged}`;
      card.appendChild(sub);

      const restart = document.createElement('button');
      restart.className = 'action-btn good';
      restart.style.width = '100%';
      restart.textContent = 'Start New Run';
      restart.addEventListener('click', () => {
        lastPhaseKey = '';
        cb.restartRun();
      });
      card.appendChild(restart);
    }

    phaseModal.replaceChildren(card);
    phaseModal.classList.remove('hidden');
  };

  const rebuildBottomBar = (run: RunState, arena: ArenaState): void => {
    const count = Math.max(1, arena.abilities.length);
    bottomBar.style.gridTemplateColumns = `repeat(${count}, 1fr)`;
    bottomBar.replaceChildren();

    for (const ab of arena.abilities) {
      const def = GENERAL_PAD_DEFS[ab.padId];
      const btn = document.createElement('button');
      btn.className = `cmd-btn ${def.category}`;
      btn.dataset['slot'] = String(ab.slotIndex);
      btn.innerHTML = `
        <span class="title">${def.shortName}</span>
        <span class="pips"></span>
        <span class="sub"></span>
      `;

      btn.addEventListener('pointerdown', (e) => {
        const curArena = cb.getArena();
        if (!curArena || curArena.outcome !== 'playing') return;
        const curAb = curArena.abilities.find((a) => a.slotIndex === ab.slotIndex);
        if (!curAb || curAb.charges < 1) return;

        if (!def.targeted) {
          cb.dispatchArena({ type: 'useAbility', slotIndex: ab.slotIndex });
          return;
        }

        // Start potential drag-from-bar; if released without dragging, toggle armed tap-to-drop!
        dragSlot = ab.slotIndex;
        dragPointerId = e.pointerId;
        dragStartY = e.clientY;
        dragMoved = false;
      });

      btn.addEventListener('click', () => {
        if (!def.targeted) return;
        const ui = cb.getUi();
        const next = ui.armedSlot === ab.slotIndex ? null : ab.slotIndex;
        cb.setUi({ armedSlot: next, draggingAbility: false });
      });

      bottomBar.appendChild(btn);
    }

    lastBarKey = `${run.act}:${run.arenasCleared}:${arena.abilities.map((a) => `${a.slotIndex}:${a.padId}`).join(',')}`;
  };

  const sync = (): void => {
    const run = cb.getRun();
    const arena = cb.getArena();
    const ui = cb.getUi();

    // Top bar stats
    const curHp = arena ? Math.ceil(arena.hq.hp) : run.hullHp;
    const maxHp = arena ? arena.hq.maxHp : run.maxHullHp;
    hullEl.textContent = `${curHp}/${maxHp}`;
    const curOre = run.bankOre + (arena ? Math.floor(arena.bankOreEarned) : 0);
    oreEl.textContent = `${curOre}`;

    if (run.phase === 'arena' && arena) {
      fuelWrap.style.display = 'flex';
      if (arena.node.kind === 'boss') {
        const boss = arena.units.find((u) => u.id === arena.bossId);
        fuelEl.textContent = boss ? `BOSS ${Math.ceil(boss.hp)}` : 'BOSS DOWN';
      } else {
        fuelEl.textContent = `${Math.floor(arena.fuel)}/${arena.fuelRequired}`;
      }
      threatEl.textContent = `${arena.threatTier.toUpperCase()} ${Math.floor(arena.threat)}`;
      threatEl.className = `threat-pill ${arena.threatTier}`;
      pauseBtn.classList.toggle('active', arena.paused);
      pauseBtn.textContent = arena.paused ? '▶' : 'II';
      pauseBtn.style.display = '';
    } else {
      fuelWrap.style.display = 'none';
      threatEl.textContent = `ACT ${run.act}`;
      threatEl.className = 'threat-pill green';
      pauseBtn.style.display = 'none';
    }

    // Leave button
    if (run.phase === 'arena' && arena && canLeaveArena(arena)) {
      const bankBonus = Math.floor(arena.bankOreEarned);
      leaveBtn.textContent = bankBonus > 0 ? `LEAVE ARENA (+${bankBonus} ORE) →` : 'LEAVE ARENA →';
      leaveBtn.classList.remove('hidden');
    } else {
      leaveBtn.classList.add('hidden');
    }

    // Bottom bar
    if (run.phase === 'arena' && arena) {
      bottomBar.classList.remove('hidden');
      const barKey = `${run.act}:${run.arenasCleared}:${arena.abilities.map((a) => `${a.slotIndex}:${a.padId}`).join(',')}`;
      if (barKey !== lastBarKey) {
        rebuildBottomBar(run, arena);
      }
      const buttons = bottomBar.querySelectorAll<HTMLButtonElement>('.cmd-btn');
      buttons.forEach((btn) => {
        const slot = Number(btn.dataset['slot']);
        const ab = arena.abilities.find((a) => a.slotIndex === slot);
        if (!ab) return;
        const pipsEl = btn.querySelector('.pips');
        const subEl = btn.querySelector('.sub');
        const filled = '●'.repeat(ab.charges);
        const empty = '○'.repeat(Math.max(0, ab.maxCharges - ab.charges));
        if (pipsEl) pipsEl.textContent = filled + empty;

        const atCap = ab.activeCap > 0 && ab.activeCount >= ab.activeCap;
        const healCapped =
          ab.arenaHealCap > 0 && ab.arenaHealUsed >= ab.arenaHealCap && ab.padId === 'repair_pod';
        btn.disabled = ab.charges < 1 || atCap || healCapped;
        btn.classList.toggle('armed', ui.armedSlot === ab.slotIndex);

        if (subEl) {
          if (healCapped) {
            subEl.textContent = 'CAP';
          } else if (ab.charges < ab.maxCharges) {
            const cd = `${Math.ceil(ab.cdTimer)}s`;
            subEl.textContent = ab.activeCap > 0 ? `${ab.activeCount}/${ab.activeCap} · ${cd}` : cd;
          } else if (ab.activeCap > 0) {
            subEl.textContent = `${ab.activeCount}/${ab.activeCap}`;
          } else {
            subEl.textContent = 'READY';
          }
        }
      });
    } else {
      bottomBar.classList.add('hidden');
    }

    // Phase modal (only rebuild DOM when phase/state key changes)
    const phaseKey = `${run.phase}:${run.act}:${run.bankOre}:${run.hullHp}:${run.pendingOffers.length}:${run.pendingShop.map((s) => s.sold).join('')}`;
    if (phaseKey !== lastPhaseKey) {
      lastPhaseKey = phaseKey;
      renderPhaseModal(run);
    }
  };

  return {
    sync,
    toggleMap() {
      mapOpen = !mapOpen;
      renderMapModal();
    },
    isMapOpen: () => mapOpen,
  };
}
