/**
 * Compact Terran Industrial Console HUD (Phase 2):
 * - Chamfered gunmetal console chrome (375px phone-safe).
 * - Painted HD ability icons (`./art/icons/*.png`) with smooth radial cooldown sweeps.
 * - Zero DOM thrashing: mutates existing Text nodes in-place and skips unchanged attributes.
 */
import { BREAKOUT_SPELLS } from '../game/loadout';
import { findConsumptionTarget, getHero } from '../game/mission_sim';
import type { Difficulty, MissionCommand, MissionState, SpellSlot } from '../game/mission_types';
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

const SPELL_ICONS: readonly [string, string, string, string] = [
  './art/icons/icon_mind_blast.png',
  './art/icons/icon_psi_shield.png',
  './art/icons/icon_consumption.png',
  './art/icons/icon_nuke.png',
];

function req<T extends Element>(root: ParentNode, sel: string): T {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`HUD missing element ${sel}`);
  return el;
}

/** Update text in-place on the existing Text node without ever replacing DOM nodes. */
function setText(el: Element | null, next: string): void {
  if (!el) return;
  const first = el.firstChild;
  if (first && first.nodeType === Node.TEXT_NODE && el.childNodes.length === 1) {
    if (first.nodeValue !== next) first.nodeValue = next;
    return;
  }
  if (el.textContent !== next) el.textContent = next;
}

function setDisabled(btn: HTMLButtonElement, disabled: boolean): void {
  if (btn.disabled !== disabled) btn.disabled = disabled;
}

function setClass(el: Element, cls: string, on: boolean): void {
  if (el.classList.contains(cls) !== on) el.classList.toggle(cls, on);
}

function setSweep(el: HTMLElement | null, frac: number): void {
  if (!el) return;
  const deg = `${Math.round(Math.max(0, Math.min(1, frac)) * 360)}deg`;
  if (el.style.getPropertyValue('--cd-deg') !== deg) {
    el.style.setProperty('--cd-deg', deg);
  }
}

export function createMissionHud(root: HTMLElement, cb: MissionHudCallbacks): MissionHudController {
  root.innerHTML = `
    <div id="top-bar">
      <div class="top-row">
        <div class="top-group">
          <span class="stat-pill"><span class="dot hull"></span><span id="hud-hp">300</span></span>
          <span class="stat-pill"><span class="dot energy"></span><span id="hud-energy">150E</span></span>
          <span class="cloak-pill cloaked" id="hud-cloak">CLOAKED</span>
        </div>
        <div class="top-group">
          <button class="pill-btn" id="hud-snap-btn" title="Snap camera (Space)">◎</button>
          <button class="pill-btn" id="hud-pause-btn" title="Pause (P)">II</button>
        </div>
      </div>
      <div class="top-row sub-row">
        <span class="stat-pill" id="hud-obj">BASES 0/2 · CELLS 0/2</span>
        <span class="stat-pill" id="hud-wave">RAYNOR 22s</span>
      </div>
    </div>
    <div id="banner-toast" class="hidden"></div>
    <div id="bottom-controls">
      <div id="ability-bar">
        <button class="ab-btn" data-slot="0"><img class="ic-img" src="${SPELL_ICONS[0]}" alt="" /><span class="scrim"></span><span class="cd-sweep"></span><span class="hk">Q</span><span class="nm">BLAST</span><span class="cd">50E</span></button>
        <button class="ab-btn" data-slot="1"><img class="ic-img" src="${SPELL_ICONS[1]}" alt="" /><span class="scrim"></span><span class="cd-sweep"></span><span class="hk">W</span><span class="nm">SHIELD</span><span class="cd">30E</span></button>
        <button class="ab-btn" data-slot="2"><img class="ic-img" src="${SPELL_ICONS[2]}" alt="" /><span class="scrim"></span><span class="cd-sweep"></span><span class="hk">E</span><span class="nm">SIPHON</span><span class="cd">2×E</span></button>
        <button class="ab-btn calldown nuke-mode" data-slot="3"><img class="ic-img" src="${SPELL_ICONS[3]}" alt="" /><span class="scrim"></span><span class="cd-sweep"></span><span class="hk">R</span><span class="nm">NUKE</span><span class="cd">LOCK</span></button>
      </div>
    </div>
    <div id="phase-modal" class="modal-backdrop hidden"></div>
  `;

  const hpEl = req<HTMLSpanElement>(root, '#hud-hp');
  const energyEl = req<HTMLSpanElement>(root, '#hud-energy');
  const cloakEl = req<HTMLSpanElement>(root, '#hud-cloak');
  const objEl = req<HTMLSpanElement>(root, '#hud-obj');
  const waveEl = req<HTMLSpanElement>(root, '#hud-wave');
  const snapBtn = req<HTMLButtonElement>(root, '#hud-snap-btn');
  const pauseBtn = req<HTMLButtonElement>(root, '#hud-pause-btn');
  const bannerEl = req<HTMLDivElement>(root, '#banner-toast');
  const abSlots = Array.from(root.querySelectorAll<HTMLButtonElement>('.ab-btn[data-slot]')).map(
    (btn) => ({
      btn,
      slot: Number(btn.dataset['slot']) as SpellSlot,
      nmEl: btn.querySelector('.nm'),
      cdEl: btn.querySelector('.cd'),
      sweepEl: btn.querySelector<HTMLElement>('.cd-sweep'),
    }),
  );
  const phaseModal = req<HTMLDivElement>(root, '#phase-modal');

  let lastModalKey = '';

  snapBtn.addEventListener('click', () => cb.snapCamera());
  pauseBtn.addEventListener('click', () => cb.dispatch({ type: 'togglePause' }));

  for (const { btn, slot } of abSlots) {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      if (slot === 1) {
        cb.dispatch({ type: 'castPsiShield' });
        cb.setUi({ armed: null });
        return;
      }
      if (slot === 2) {
        cb.dispatch({ type: 'castConsumption' });
        cb.setUi({ armed: null });
        return;
      }
      const ui = cb.getUi();
      cb.setUi({ armed: ui.armed === slot ? null : slot });
    });
  }

  const renderDefeatModal = (m: MissionState, card: HTMLDivElement): void => {
    const h = document.createElement('h2');
    h.style.color = '#ff6b5e';
    h.textContent = 'TOSH FALLEN';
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
      reload.textContent = `Reload (${m.checkpoint.label})`;
      reload.addEventListener('click', () => {
        cb.dispatch({ type: 'reloadCheckpoint' });
        cb.setUi({ armed: null, cameraFree: false });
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
    h.textContent = 'BREAKOUT COMPLETE';
    card.appendChild(h);

    const mins = Math.floor(m.time / 60);
    const secs = Math.floor(m.time % 60)
      .toString()
      .padStart(2, '0');
    const freed = m.cells.filter((c) => c.freed).length;
    const coolHand = m.hero.lowestHp >= 100 ? '✓ Cool Hand Tosh' : '—';
    const sub = document.createElement('p');
    sub.className = 'modal-sub';
    sub.textContent = `Time ${mins}:${secs} · ${m.difficulty.toUpperCase()} · Kills: ${m.kills} (Nuke: ${m.nukeKills}) · Cells: ${freed}/2 · ${coolHand}`;
    card.appendChild(sub);

    const sec = document.createElement('h3');
    sec.className = 'modal-section';
    sec.textContent = 'Replay Difficulty';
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

    const hpText = hero ? `${Math.ceil(hero.hp)}` : '0';
    setText(hpEl, hero && hero.shield > 0 ? `${hpText}+${Math.ceil(hero.shield)}` : hpText);
    setText(energyEl, `${Math.floor(m.hero.energy)}E`);

    setText(cloakEl, m.hero.detected ? 'DETECTED!' : 'CLOAKED');
    const cloakCls = `cloak-pill ${m.hero.detected ? 'detected' : 'cloaked'}`;
    if (cloakEl.className !== cloakCls) cloakEl.className = cloakCls;

    const opsDone = m.outposts.filter((o) => o.captured).length;
    const cellsDone = m.cells.filter((c) => c.freed).length;
    setText(objEl, `BASES ${opsDone}/${m.outposts.length} · CELLS ${cellsDone}/${m.cells.length}`);
    setText(waveEl, `RAYNOR ${Math.ceil(m.waveTimer)}s`);

    setClass(pauseBtn, 'active', m.paused);
    setText(pauseBtn, m.paused ? '▶' : 'II');
    setClass(snapBtn, 'active', ui.cameraFree);

    if (m.banner) {
      const bCls = `banner-${m.banner.tone}`;
      if (bannerEl.className !== bCls) bannerEl.className = bCls;
      setText(bannerEl, m.banner.text);
    } else if (!bannerEl.classList.contains('hidden')) {
      bannerEl.classList.add('hidden');
    }

    const consumeTarget = findConsumptionTarget(m);
    const consumeGain = consumeTarget
      ? Math.min(Math.floor(consumeTarget.hp * 0.5), consumeTarget.hp - 10) * 2
      : 0;

    for (const { btn, slot, nmEl, cdEl, sweepEl } of abSlots) {
      const spec = BREAKOUT_SPELLS[slot];
      const unlocked =
        slot === 0
          ? m.hero.unlocked.mindBlast
          : slot === 1
            ? m.hero.unlocked.psiShield
            : slot === 2
              ? m.hero.unlocked.consumption
              : m.hero.unlocked.nuke;
      const cd = m.hero.cooldowns[slot] ?? 0;
      const cdFrac = spec.cooldown > 0 ? cd / spec.cooldown : 0;

      if (!unlocked) {
        setDisabled(btn, true);
        setClass(btn, 'armed', false);
        setClass(btn, 'siphon-ready', false);
        setSweep(sweepEl, 0);
        setText(nmEl, spec.shortName);
        setText(cdEl, 'LOCK');
        continue;
      }

      setSweep(sweepEl, cdFrac);

      if (slot === 3) {
        const ready = m.hero.nukeCharges > 0 && cd <= 0 && m.outcome === 'playing';
        setDisabled(btn, !ready);
        const armed = ui.armed === 3 && ready;
        setClass(btn, 'armed', armed);
        setText(nmEl, `NUKE ×${m.hero.nukeCharges}`);
        setText(
          cdEl,
          armed
            ? 'TAP MAP'
            : cd > 0
              ? `${Math.ceil(cd)}s`
              : m.hero.nukeCharges > 0
                ? 'READY'
                : 'EMPTY',
        );
        continue;
      }

      if (slot === 2) {
        const ready = cd <= 0 && consumeGain > 0 && m.outcome === 'playing';
        setDisabled(btn, !ready);
        setClass(btn, 'siphon-ready', ready);
        setText(nmEl, spec.shortName);
        setText(
          cdEl,
          cd > 0 ? `${Math.ceil(cd)}s` : consumeGain > 0 ? `+${consumeGain}E` : 'NO ALLY',
        );
        continue;
      }

      const ready = cd <= 0 && m.hero.energy >= spec.energyCost && m.outcome === 'playing';
      setDisabled(btn, !ready);
      const armed = ui.armed === slot && ready;
      setClass(btn, 'armed', armed);
      setText(
        nmEl,
        slot === 1 && m.hero.psiShieldTimer > 0
          ? `SHLD ${Math.ceil(m.hero.psiShieldTimer)}s`
          : spec.shortName,
      );
      setText(cdEl, armed ? 'TAP MAP' : cd > 0 ? `${Math.ceil(cd)}s` : `${spec.energyCost}E`);
    }

    const modalMode = m.outcome !== 'playing' ? m.outcome : 'none';
    const modalKey = `${modalMode}:${m.checkpoint?.label ?? ''}:${m.kills}`;
    if (modalKey !== lastModalKey) {
      lastModalKey = modalKey;
      if (modalMode === 'none') {
        phaseModal.classList.add('hidden');
      } else {
        const card = document.createElement('div');
        card.className = 'modal-card';
        if (modalMode === 'defeat') renderDefeatModal(m, card);
        else renderVictoryModal(m, card);
        phaseModal.replaceChildren(card);
        phaseModal.classList.remove('hidden');
      }
    }
  };

  return { sync };
}
