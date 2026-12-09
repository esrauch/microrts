/**
 * Phone-first + desktop DOM HUD for the sneaky-hero RTS campaign:
 * - Top bar: Hero HP/Energy, Cloak/DETECTED badge, Outposts & HQ objective
 *   progress, Allied Wave timer, Armory button, Camera Snap & Pause.
 * - Floating tactical banner toast.
 * - Bottom thumb bar: 4 ability buttons (Q/W/E/R) + Calldown button (F) +
 *   optional Hacked Unit order pill.
 * - Armory Box loadout swapper, Defeat (Reload Checkpoint / Restart), and
 *   Victory debrief modals.
 */
import {
  GADGET_GEAR_DEFS,
  MISSION_UNIT_DEFS,
  SUIT_GEAR_DEFS,
  WEAPON_GEAR_DEFS,
  getAbilitySpec,
} from '../game/loadout';
import { getHackedUnit, getHero, isNearArmoryBox } from '../game/mission_sim';
import type {
  AbilitySlot,
  Difficulty,
  GadgetGearId,
  HeroLoadout,
  MissionCommand,
  MissionState,
  SuitGearId,
  WeaponGearId,
} from '../game/mission_types';
import type { MissionUiState } from '../render/mission_canvas';

export interface MissionHudCallbacks {
  getMission(): MissionState;
  getUi(): MissionUiState;
  setUi(patch: Partial<MissionUiState>): void;
  dispatch(cmd: MissionCommand): void;
  restartMission(difficulty: Difficulty): void;
  snapCamera(): void;
}

export interface MissionHudController {
  sync(): void;
}

function req<T extends Element>(root: ParentNode, sel: string): T {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`HUD missing element ${sel}`);
  return el;
}

const ABILITY_ICON: Record<string, string> = {
  snipe: '🎯',
  blade_dash: '⚔',
  rail_pierce: '⚡',
  hack: '🧠',
  c4: '💣',
  emp: '✦',
  blink: '⟫',
};

export function createMissionHud(root: HTMLElement, cb: MissionHudCallbacks): MissionHudController {
  root.innerHTML = `
    <div id="top-bar">
      <div class="top-row">
        <div class="top-group">
          <span class="stat-pill"><span class="dot hull"></span><span id="hud-hp">220</span></span>
          <span class="stat-pill"><span class="dot energy"></span><span id="hud-energy">120</span></span>
          <span class="cloak-pill cloaked" id="hud-cloak">CLOAKED</span>
        </div>
        <div class="top-group">
          <button class="pill-btn hidden" id="hud-armory-btn" title="Armory Box">⚙</button>
          <button class="pill-btn" id="hud-snap-btn" title="Snap camera (Space)">◎</button>
          <button class="pill-btn" id="hud-pause-btn" title="Pause (P)">II</button>
        </div>
      </div>
      <div class="top-row sub-row">
        <span class="stat-pill" id="hud-obj">OUTPOSTS 0/2 · CELLS 0/2</span>
        <span class="stat-pill" id="hud-wave">WAVE 22s</span>
      </div>
    </div>
    <div id="banner-toast" class="hidden"></div>
    <div id="bottom-controls">
      <div id="hacked-strip" class="hidden">
        <button id="hacked-order-btn" class="hacked-pill">🧠 Hacked Unit · Tap to Order</button>
      </div>
      <div id="ability-bar">
        <button class="ab-btn" data-slot="0"><span class="hk">Q</span><span class="ic"></span><span class="nm"></span><span class="cd"></span></button>
        <button class="ab-btn" data-slot="1"><span class="hk">W</span><span class="ic"></span><span class="nm"></span><span class="cd"></span></button>
        <button class="ab-btn" data-slot="2"><span class="hk">E</span><span class="ic"></span><span class="nm"></span><span class="cd"></span></button>
        <button class="ab-btn" data-slot="3"><span class="hk">R</span><span class="ic"></span><span class="nm"></span><span class="cd"></span></button>
        <button class="ab-btn calldown" data-calldown="1"><span class="hk">F</span><span class="ic">☢</span><span class="nm">STRIKE</span><span class="cd"></span></button>
      </div>
    </div>
    <div id="phase-modal" class="modal-backdrop hidden"></div>
  `;

  const hpEl = req<HTMLSpanElement>(root, '#hud-hp');
  const energyEl = req<HTMLSpanElement>(root, '#hud-energy');
  const cloakEl = req<HTMLSpanElement>(root, '#hud-cloak');
  const objEl = req<HTMLSpanElement>(root, '#hud-obj');
  const waveEl = req<HTMLSpanElement>(root, '#hud-wave');
  const armoryBtn = req<HTMLButtonElement>(root, '#hud-armory-btn');
  const snapBtn = req<HTMLButtonElement>(root, '#hud-snap-btn');
  const pauseBtn = req<HTMLButtonElement>(root, '#hud-pause-btn');
  const bannerEl = req<HTMLDivElement>(root, '#banner-toast');
  const hackedStrip = req<HTMLDivElement>(root, '#hacked-strip');
  const hackedBtn = req<HTMLButtonElement>(root, '#hacked-order-btn');
  const abBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('.ab-btn[data-slot]'));
  const calldownBtn = req<HTMLButtonElement>(root, '.ab-btn[data-calldown]');
  const phaseModal = req<HTMLDivElement>(root, '#phase-modal');

  let lastModalKey = '';

  armoryBtn.addEventListener('click', () => {
    cb.setUi({ armoryOpen: !cb.getUi().armoryOpen, armed: null });
  });
  snapBtn.addEventListener('click', () => cb.snapCamera());
  pauseBtn.addEventListener('click', () => cb.dispatch({ type: 'togglePause' }));

  hackedBtn.addEventListener('click', () => {
    const ui = cb.getUi();
    cb.setUi({ armed: ui.armed === 'orderHacked' ? null : 'orderHacked' });
  });

  abBtns.forEach((btn) => {
    const slot = Number(btn.dataset['slot']) as AbilitySlot;
    btn.addEventListener('click', () => {
      const ui = cb.getUi();
      cb.setUi({ armed: ui.armed === slot ? null : slot });
    });
  });

  calldownBtn.addEventListener('click', () => {
    const ui = cb.getUi();
    cb.setUi({ armed: ui.armed === 'calldown' ? null : 'calldown' });
  });

  const renderArmoryModal = (m: MissionState, card: HTMLDivElement): void => {
    const h = document.createElement('h2');
    h.textContent = 'Field Armory Box · Swap Loadout';
    card.appendChild(h);

    const sub = document.createElement('p');
    sub.className = 'modal-sub';
    sub.textContent = 'Swap Weapon, Suit, or Gadget mid-mission (Nova Covert Ops style).';
    card.appendChild(sub);

    const draft: HeroLoadout = { ...m.loadout };

    const addGroup = <T extends string>(
      title: string,
      entries: readonly { id: T; name: string; summary: string }[],
      getCur: () => T,
      onSelect: (id: T) => void,
    ): void => {
      const sec = document.createElement('h3');
      sec.className = 'modal-section';
      sec.textContent = title;
      card.appendChild(sec);
      const list = document.createElement('div');
      list.className = 'card-list';
      for (const item of entries) {
        const box = document.createElement('div');
        box.className = `offer-card ${getCur() === item.id ? 'equipped' : ''}`;
        box.innerHTML = `
          <div class="offer-head">
            <span class="offer-title">${item.name}</span>
            <span class="offer-tag">${getCur() === item.id ? 'EQUIPPED' : 'SELECT'}</span>
          </div>
          <div class="offer-desc">${item.summary}</div>
        `;
        box.style.cursor = 'pointer';
        box.addEventListener('click', () => {
          onSelect(item.id);
          cb.dispatch({ type: 'swapLoadout', loadout: { ...draft } });
          lastModalKey = '';
        });
        list.appendChild(box);
      }
      card.appendChild(list);
    };

    addGroup<WeaponGearId>(
      'Weapon (Attack + Q)',
      Object.values(WEAPON_GEAR_DEFS),
      () => draft.weapon,
      (id) => {
        draft.weapon = id;
      },
    );
    addGroup<SuitGearId>(
      'Suit (Passive + R)',
      Object.values(SUIT_GEAR_DEFS),
      () => draft.suit,
      (id) => {
        draft.suit = id;
      },
    );
    addGroup<GadgetGearId>(
      'Gadget (W + E)',
      Object.values(GADGET_GEAR_DEFS),
      () => draft.gadget,
      (id) => {
        draft.gadget = id;
      },
    );

    const close = document.createElement('button');
    close.className = 'action-btn good';
    close.style.width = '100%';
    close.style.marginTop = '10px';
    close.textContent = 'Close Armory';
    close.addEventListener('click', () => cb.setUi({ armoryOpen: false }));
    card.appendChild(close);
  };

  const renderDefeatModal = (m: MissionState, card: HTMLDivElement): void => {
    const h = document.createElement('h2');
    h.style.color = '#ff6b5e';
    h.textContent = 'AGENT DOWN';
    card.appendChild(h);

    const sub = document.createElement('p');
    sub.className = 'modal-sub';
    sub.textContent = m.checkpoint
      ? `Last Checkpoint: ${m.checkpoint.label} · Kills: ${m.kills}`
      : `Kills: ${m.kills}`;
    card.appendChild(sub);

    const row = document.createElement('div');
    row.className = 'btn-row';
    if (m.checkpoint) {
      const reload = document.createElement('button');
      reload.className = 'action-btn good';
      reload.textContent = `Reload Checkpoint (${m.checkpoint.label})`;
      reload.addEventListener('click', () => {
        cb.dispatch({ type: 'reloadCheckpoint' });
        cb.setUi({ armed: null, armoryOpen: false, cameraFree: false });
        lastModalKey = '';
      });
      row.appendChild(reload);
    }
    const restart = document.createElement('button');
    restart.className = 'action-btn secondary';
    restart.textContent = 'Restart Mission';
    restart.addEventListener('click', () => {
      cb.restartMission(m.difficulty);
      lastModalKey = '';
    });
    row.appendChild(restart);
    card.appendChild(row);
  };

  const renderVictoryModal = (m: MissionState, card: HTMLDivElement): void => {
    const h = document.createElement('h2');
    h.style.color = '#56ff9a';
    h.textContent = 'MISSION COMPLETE · PRISON BREAK';
    card.appendChild(h);

    const mins = Math.floor(m.time / 60);
    const secs = Math.floor(m.time % 60)
      .toString()
      .padStart(2, '0');
    const freed = m.cells.filter((c) => c.freed).length;
    const sub = document.createElement('p');
    sub.className = 'modal-sub';
    sub.textContent = `Time ${mins}:${secs} · Difficulty: ${m.difficulty.toUpperCase()} · Kills: ${m.kills} (Nuke: ${m.nukeKills}, Hacked: ${m.hackKills}) · Bonus Cell Blocks: ${freed}/${m.cells.length}`;
    card.appendChild(sub);

    const sec = document.createElement('h3');
    sec.className = 'modal-section';
    sec.textContent = 'Replay on Difficulty';
    card.appendChild(sec);

    const row = document.createElement('div');
    row.className = 'btn-row';
    for (const diff of ['standard', 'hard', 'brutal'] as const) {
      const b = document.createElement('button');
      b.className = `action-btn ${diff === m.difficulty ? 'good' : 'secondary'}`;
      b.textContent = diff.toUpperCase();
      b.addEventListener('click', () => {
        cb.restartMission(diff);
        lastModalKey = '';
      });
      row.appendChild(b);
    }
    card.appendChild(row);
  };

  const sync = (): void => {
    const m = cb.getMission();
    const ui = cb.getUi();
    const hero = getHero(m);

    // Top bar (compact numbers so nothing ever overflows a 375px phone)
    const hpText = hero ? `${Math.ceil(hero.hp)}` : '0';
    hpEl.textContent = hero && hero.shield > 0 ? `${hpText}+${Math.ceil(hero.shield)}` : hpText;
    energyEl.textContent = `${Math.floor(m.hero.energy)}E`;

    cloakEl.textContent = m.hero.detected ? 'DETECTED!' : 'CLOAKED';
    cloakEl.className = `cloak-pill ${m.hero.detected ? 'detected' : 'cloaked'}`;

    const opsDone = m.outposts.filter((o) => o.captured).length;
    const cellsDone = m.cells.filter((c) => c.freed).length;
    objEl.textContent = `OUTPOSTS ${opsDone}/${m.outposts.length} · CELLS ${cellsDone}/${m.cells.length}`;
    waveEl.textContent = `ALLY WAVE ${Math.ceil(m.waveTimer)}s`;

    const nearArmory = isNearArmoryBox(m);
    armoryBtn.classList.toggle('hidden', !nearArmory);
    armoryBtn.classList.toggle('active', ui.armoryOpen);
    pauseBtn.classList.toggle('active', m.paused);
    pauseBtn.textContent = m.paused ? '▶' : 'II';
    snapBtn.classList.toggle('active', ui.cameraFree);

    // Banner toast
    if (m.banner) {
      bannerEl.classList.remove('hidden');
      bannerEl.className = `banner-${m.banner.tone}`;
      bannerEl.textContent = m.banner.text;
    } else {
      bannerEl.classList.add('hidden');
    }

    // Hacked unit strip
    const hacked = getHackedUnit(m);
    if (hacked) {
      hackedStrip.classList.remove('hidden');
      hackedBtn.textContent = `🧠 ${MISSION_UNIT_DEFS[hacked.kind].name} (${Math.ceil(hacked.hp)} HP) · ${ui.armed === 'orderHacked' ? 'Tap Map to Order' : 'Order [Tab]'}`;
      hackedBtn.classList.toggle('armed', ui.armed === 'orderHacked');
    } else {
      hackedStrip.classList.add('hidden');
    }

    // 4 Hero ability buttons
    abBtns.forEach((btn) => {
      const slot = Number(btn.dataset['slot']) as AbilitySlot;
      const spec = getAbilitySpec(m.loadout, slot);
      const cd = m.hero.cooldowns[slot] ?? 0;
      const canAfford = m.hero.energy >= spec.energyCost;
      const ready = cd <= 0 && canAfford && m.outcome === 'playing';
      const icEl = btn.querySelector('.ic');
      const nmEl = btn.querySelector('.nm');
      const cdEl = btn.querySelector('.cd');
      if (icEl) icEl.textContent = ABILITY_ICON[spec.id] ?? '★';
      if (nmEl) nmEl.textContent = spec.shortName;
      if (cdEl) cdEl.textContent = cd > 0 ? `${Math.ceil(cd)}s` : `${spec.energyCost}E`;
      btn.disabled = !ready;
      btn.classList.toggle('armed', ui.armed === slot);
    });

    // Calldown button (Orbital Strike -> Tactical Nuke x3 at Outpost Bravo!)
    const cdIc = calldownBtn.querySelector('.ic');
    const cdNm = calldownBtn.querySelector('.nm');
    const cdSub = calldownBtn.querySelector('.cd');
    const isNuke = m.calldown.kind === 'nuke';
    if (cdIc) cdIc.textContent = isNuke ? '☢' : '☄';
    if (cdNm) cdNm.textContent = isNuke ? `NUKE ×${m.calldown.charges}` : 'STRIKE';
    if (cdSub) {
      cdSub.textContent = m.calldown.charges >= 1 ? 'READY' : `${Math.ceil(m.calldown.cdTimer)}s`;
    }
    calldownBtn.disabled = m.calldown.charges < 1 || m.outcome !== 'playing';
    calldownBtn.classList.toggle('nuke-mode', isNuke);
    calldownBtn.classList.toggle('armed', ui.armed === 'calldown');

    // Modal state
    const modalMode =
      m.outcome !== 'playing' ? m.outcome : ui.armoryOpen && nearArmory ? 'armory' : 'none';
    const modalKey = `${modalMode}:${m.loadout.weapon}:${m.loadout.suit}:${m.loadout.gadget}:${m.checkpoint?.label ?? ''}`;
    if (modalKey !== lastModalKey) {
      lastModalKey = modalKey;
      if (modalMode === 'none') {
        phaseModal.classList.add('hidden');
      } else {
        const card = document.createElement('div');
        card.className = 'modal-card';
        if (modalMode === 'armory') renderArmoryModal(m, card);
        else if (modalMode === 'defeat') renderDefeatModal(m, card);
        else renderVictoryModal(m, card);
        phaseModal.replaceChildren(card);
        phaseModal.classList.remove('hidden');
      }
    }
  };

  return { sync };
}
