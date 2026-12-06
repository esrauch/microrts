/**
 * Phone-first HTML/CSS HUD overlay:
 * - Top bar: Ore, Cores, Fixed Combat Cap, Mission Timer, Pause button.
 * - Bottom control bar (1 sleek row x 4 buttons):
 *     Troopers -> Banner | Walkers -> Banner | Rally All -> Banner | Orbital Strike (at Banner).
 *   (Production buildings pump units automatically as fast as resources & cap allow.)
 * - Radial menu: fans out around tapped player-owned pads (build / sell).
 * - End screen: Victory/Defeat modal with 1-3 star performance breakdown + Play Again.
 */
import { BUILDING_DEFS, SELL_REFUND_RATE, allowedBuildingsForPad } from '../game/defs';
import { canAfford, getUnitCap, getUnitCount } from '../game/sim';
import type { Command, GameState, ResourceCost } from '../game/types';
import type { RenderUiState } from '../render/canvas';
import type { Viewport } from '../render/viewport';

export interface HudCallbacks {
  dispatch(cmd: Command): void;
  getUi(): RenderUiState;
  setUi(patch: Partial<RenderUiState>): void;
  restart(): void;
  switchMission(): void;
}

export interface HudController {
  sync(state: GameState, vp: Viewport, ui: RenderUiState): void;
}

interface RadialOption {
  readonly label: string;
  readonly sub: string;
  readonly enabled: boolean;
  readonly danger?: boolean;
  readonly action: () => void;
}

function fmtCost(cost: ResourceCost): string {
  if (cost.cores > 0) return `${cost.ore} Ore · ${cost.cores} Core`;
  return `${cost.ore} Ore`;
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export function createHud(root: HTMLElement, cb: HudCallbacks): HudController {
  root.innerHTML = `
    <div id="top-bar">
      <div class="stat"><span class="dot ore"></span><span id="hud-ore">0</span></div>
      <div class="stat"><span class="dot core"></span><span id="hud-cores">0</span></div>
      <div class="stat"><span class="lbl">CAP</span><span id="hud-cap">0/12</span></div>
      <div id="hud-phase" class="phase-pill day">☀ D1 · 25s</div>
      <div class="stat timer" id="hud-timer">3:30</div>
      <button id="btn-mission" class="pill-btn" type="button">DEFEND</button>
      <button id="btn-pause" class="pill-btn" type="button">PAUSE</button>
    </div>
    <div id="radial-layer"></div>
    <div id="bottom-bar">
      <button id="btn-rally-trooper" class="cmd-btn rally" type="button">
        <span class="title">Troopers →</span>
        <span class="sub" id="cnt-trooper">0 active</span>
      </button>
      <button id="btn-rally-walker" class="cmd-btn rally" type="button">
        <span class="title">Walkers →</span>
        <span class="sub" id="cnt-walker">0 active</span>
      </button>
      <button id="btn-rally-all" class="cmd-btn rally-all" type="button">
        <span class="title">Rally All →</span>
        <span class="sub">To Banner</span>
      </button>
      <button id="btn-strike" class="cmd-btn strike" type="button">
        <span class="title">Strike</span>
        <span class="sub" id="sub-strike">AT BANNER</span>
      </button>
    </div>
    <div id="end-modal" class="hidden">
      <div class="modal-card">
        <h2 id="end-title">VICTORY</h2>
        <div id="end-stars" class="stars">★★★</div>
        <div id="end-details" class="details"></div>
        <button id="btn-restart" class="restart-btn" type="button">Play Again</button>
      </div>
    </div>
  `;

  const req = <T extends HTMLElement>(sel: string): T => {
    const el = root.querySelector<T>(sel);
    if (!el) throw new Error(`HUD missing element: ${sel}`);
    return el;
  };

  const elOre = req<HTMLElement>('#hud-ore');
  const elCores = req<HTMLElement>('#hud-cores');
  const elCap = req<HTMLElement>('#hud-cap');
  const elPhase = req<HTMLElement>('#hud-phase');
  const elTimer = req<HTMLElement>('#hud-timer');
  const btnMission = req<HTMLButtonElement>('#btn-mission');
  const btnPause = req<HTMLButtonElement>('#btn-pause');
  const radialLayer = req<HTMLElement>('#radial-layer');
  const btnRallyTrooper = req<HTMLButtonElement>('#btn-rally-trooper');
  const cntTrooper = req<HTMLElement>('#cnt-trooper');
  const btnRallyWalker = req<HTMLButtonElement>('#btn-rally-walker');
  const cntWalker = req<HTMLElement>('#cnt-walker');
  const btnRallyAll = req<HTMLButtonElement>('#btn-rally-all');
  const btnStrike = req<HTMLButtonElement>('#btn-strike');
  const subStrike = req<HTMLElement>('#sub-strike');
  const endModal = req<HTMLElement>('#end-modal');
  const endTitle = req<HTMLElement>('#end-title');
  const endStars = req<HTMLElement>('#end-stars');
  const endDetails = req<HTMLElement>('#end-details');
  const btnRestart = req<HTMLButtonElement>('#btn-restart');

  btnMission.addEventListener('click', () => cb.switchMission());
  btnPause.addEventListener('click', () => cb.dispatch({ type: 'togglePause' }));
  btnRallyTrooper.addEventListener('click', () =>
    cb.dispatch({ type: 'rallyUnit', kind: 'trooper' }),
  );
  btnRallyWalker.addEventListener('click', () =>
    cb.dispatch({ type: 'rallyUnit', kind: 'walker' }),
  );
  btnRallyAll.addEventListener('click', () => cb.dispatch({ type: 'rallyAll' }));
  btnStrike.addEventListener('click', () => cb.dispatch({ type: 'castStrike' }));
  btnRestart.addEventListener('click', () => cb.restart());

  let lastRadialKey = '';

  function syncRadial(state: GameState, vp: Viewport, ui: RenderUiState): void {
    let anchor: { x: number; y: number } | null = null;
    const options: RadialOption[] = [];

    if (ui.selectedPadId !== null) {
      const pad = state.pads.find((p) => p.id === ui.selectedPadId && p.owner === 'player');
      if (pad) {
        anchor = vp.worldToScreen(pad.x, pad.y);
        if (pad.buildingId === null) {
          for (const kind of allowedBuildingsForPad(pad)) {
            const def = BUILDING_DEFS[kind];
            options.push({
              label: def.name,
              sub: fmtCost(def.cost),
              enabled: canAfford(state, 'player', def.cost),
              action: () => {
                cb.dispatch({ type: 'build', padId: pad.id, kind });
                cb.setUi({ selectedPadId: null });
              },
            });
          }
        } else {
          const b = state.buildings.find((bld) => bld.id === pad.buildingId);
          if (b) {
            const def = BUILDING_DEFS[b.kind];
            const refundOre = Math.floor(def.cost.ore * SELL_REFUND_RATE);
            const refundCore = Math.floor(def.cost.cores * SELL_REFUND_RATE);
            options.push({
              label: `Sell ${def.name}`,
              sub: refundCore > 0 ? `+${refundOre} Ore · +${refundCore} Core` : `+${refundOre} Ore`,
              enabled: true,
              danger: true,
              action: () => {
                cb.dispatch({ type: 'sell', padId: pad.id });
                cb.setUi({ selectedPadId: null });
              },
            });
          }
        }
      }
    }

    if (!anchor || options.length === 0 || state.outcome !== 'playing') {
      if (lastRadialKey !== '') {
        radialLayer.innerHTML = '';
        lastRadialKey = '';
      }
      return;
    }

    const key = JSON.stringify([
      Math.round(anchor.x),
      Math.round(anchor.y),
      options.map((o) => [o.label, o.sub, o.enabled]),
    ]);
    if (key === lastRadialKey) return;
    lastRadialKey = key;

    radialLayer.innerHTML = '';
    const radius = Math.min(72, Math.max(52, vp.tileSize * 1.8));
    const count = options.length;
    options.forEach((opt, i) => {
      const angle =
        count === 1 ? -Math.PI / 2 : -Math.PI / 2 + ((i - (count - 1) / 2) * Math.PI) / 1.8;
      const bx = Math.max(58, Math.min(vp.screenWidth - 58, anchor.x + Math.cos(angle) * radius));
      const by = Math.max(76, Math.min(vp.screenHeight - 108, anchor.y + Math.sin(angle) * radius));
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `radial-btn${opt.danger ? ' danger' : ''}`;
      btn.disabled = !opt.enabled;
      btn.style.left = `${bx}px`;
      btn.style.top = `${by}px`;
      btn.innerHTML = `<span class="r-title">${opt.label}</span><span class="r-sub">${opt.sub}</span>`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        opt.action();
      });
      radialLayer.append(btn);
    });
  }

  return {
    sync(state, vp, ui) {
      const p = state.sides.player;
      const used = getUnitCount(state, 'player');
      const cap = getUnitCap(state);
      const timeLeft = Math.max(0, state.timeLimit - state.time);
      const playing = state.outcome === 'playing';

      elOre.textContent = String(Math.floor(p.ore));
      elCores.textContent = String(Math.floor(p.cores));
      elCap.textContent = `${used}/${cap}`;
      btnMission.textContent = state.missionId === 'day-night' ? 'DEFEND' : 'SIEGE';

      if (state.dayNight) {
        const dn = state.dayNight;
        const dnSec = Math.max(1, Math.ceil(dn.phaseTimeLeft));
        if (dn.phase === 'night') {
          elPhase.textContent = `☾ N${dn.cycle} · ${dnSec}s`;
          elPhase.className = 'phase-pill night';
        } else if (dn.warning) {
          elPhase.textContent = `⚠ NIGHT ${dnSec}s`;
          elPhase.className = 'phase-pill warn';
        } else {
          elPhase.textContent = `☀ D${dn.cycle} · ${dnSec}s`;
          elPhase.className = 'phase-pill day';
        }
      } else if (state.wave) {
        const w = state.wave;
        const wSec = Math.max(1, Math.ceil(w.timeUntilNext));
        const frontLabel =
          w.nextFront === 'north' ? 'NORTH' : w.nextFront === 'south' ? 'SOUTH' : 'BOTH';
        if (w.warning) {
          elPhase.textContent = `⚠ ${frontLabel} ${wSec}s`;
          elPhase.className = 'phase-pill warn';
        } else {
          elPhase.textContent = `W${w.nextWave} ${frontLabel} · ${wSec}s`;
          elPhase.className = 'phase-pill night';
        }
      }
      elTimer.textContent = fmtTime(timeLeft);
      elTimer.classList.toggle('low', timeLeft <= 45);
      btnPause.textContent = state.paused ? 'RESUME' : 'PAUSE';
      btnPause.classList.toggle('active', state.paused);

      // Orbital Strike (fires directly at Banner)
      const strikeReady = p.strikeCd <= 0;
      btnStrike.disabled = !playing || !strikeReady;
      subStrike.textContent = strikeReady ? 'AT BANNER' : `${Math.ceil(p.strikeCd)}s`;

      // Rally buttons
      const troopers = state.units.filter(
        (u) => u.side === 'player' && u.kind === 'trooper',
      ).length;
      const walkers = state.units.filter((u) => u.side === 'player' && u.kind === 'walker').length;
      cntTrooper.textContent = `${troopers} active`;
      cntWalker.textContent = `${walkers} active`;
      btnRallyTrooper.disabled = !playing;
      btnRallyWalker.disabled = !playing;
      btnRallyAll.disabled = !playing;

      syncRadial(state, vp, ui);

      // End screen modal
      if (state.outcome !== 'playing' && state.rating) {
        endModal.classList.remove('hidden');
        const win = state.outcome === 'victory';
        endTitle.textContent = win ? 'VICTORY' : 'DEFEAT';
        endTitle.className = win ? 'win' : 'loss';
        endStars.textContent = win
          ? '★'.repeat(state.rating.stars) + '☆'.repeat(3 - state.rating.stars)
          : '☆☆☆';
        endDetails.textContent = `Time left: ${fmtTime(state.rating.timeLeftSec)} · Base intact: ${state.rating.buildingsLeft} · Neutral pads: ${state.rating.neutralPadsHeld}/2`;
      } else {
        endModal.classList.add('hidden');
      }
    },
  };
}
