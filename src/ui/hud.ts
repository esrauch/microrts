/**
 * Phone-first HTML/CSS HUD overlay:
 * - Top bar: Ore, Cores, Unit Cap, Mission Timer, Pause button.
 * - Bottom bar: Trooper & Walker train buttons (with queue badges) + Orbital Strike.
 * - Radial menu: fans out around tapped pads (build/sell) or HQ (worker/cap upgrade).
 * - End screen: Victory/Defeat modal with 1-3 star performance breakdown + Play Again.
 */
import {
  BUILDING_DEFS,
  HQ_TIERS,
  SELL_REFUND_RATE,
  UNIT_DEFS,
  allowedBuildingsForPad,
} from '../game/defs';
import {
  canAfford,
  getQueuedCount,
  getUnitCap,
  getUnitCount,
  hasCompletedBuilding,
} from '../game/sim';
import type { Command, GameState, ResourceCost } from '../game/types';
import type { RenderUiState } from '../render/canvas';
import type { Viewport } from '../render/viewport';

export interface HudCallbacks {
  dispatch(cmd: Command): void;
  getUi(): RenderUiState;
  setUi(patch: Partial<RenderUiState>): void;
  restart(): void;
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
      <div class="stat"><span class="lbl">CAP</span><span id="hud-cap">0/10</span></div>
      <div class="stat timer" id="hud-timer">3:30</div>
      <button id="btn-pause" class="pill-btn" type="button">PAUSE</button>
    </div>
    <div id="radial-layer"></div>
    <div id="bottom-bar">
      <button id="btn-trooper" class="cmd-btn" type="button">
        <span class="badge" id="badge-trooper"></span>
        <span class="title">Trooper</span>
        <span class="sub" id="sub-trooper">35 Ore</span>
      </button>
      <button id="btn-walker" class="cmd-btn" type="button">
        <span class="badge" id="badge-walker"></span>
        <span class="title">Walker</span>
        <span class="sub" id="sub-walker">85 Ore · 30 Core</span>
      </button>
      <button id="btn-strike" class="cmd-btn strike" type="button">
        <span class="title">Orbital Strike</span>
        <span class="sub" id="sub-strike">READY</span>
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
  const elTimer = req<HTMLElement>('#hud-timer');
  const btnPause = req<HTMLButtonElement>('#btn-pause');
  const radialLayer = req<HTMLElement>('#radial-layer');
  const btnTrooper = req<HTMLButtonElement>('#btn-trooper');
  const badgeTrooper = req<HTMLElement>('#badge-trooper');
  const subTrooper = req<HTMLElement>('#sub-trooper');
  const btnWalker = req<HTMLButtonElement>('#btn-walker');
  const badgeWalker = req<HTMLElement>('#badge-walker');
  const subWalker = req<HTMLElement>('#sub-walker');
  const btnStrike = req<HTMLButtonElement>('#btn-strike');
  const subStrike = req<HTMLElement>('#sub-strike');
  const endModal = req<HTMLElement>('#end-modal');
  const endTitle = req<HTMLElement>('#end-title');
  const endStars = req<HTMLElement>('#end-stars');
  const endDetails = req<HTMLElement>('#end-details');
  const btnRestart = req<HTMLButtonElement>('#btn-restart');

  btnPause.addEventListener('click', () => cb.dispatch({ type: 'togglePause' }));
  btnTrooper.addEventListener('click', () => cb.dispatch({ type: 'train', kind: 'trooper' }));
  btnWalker.addEventListener('click', () => cb.dispatch({ type: 'train', kind: 'walker' }));
  btnStrike.addEventListener('click', () => {
    const ui = cb.getUi();
    cb.setUi({
      targetingStrike: !ui.targetingStrike,
      selectedPadId: null,
      selectedHq: false,
    });
  });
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
          for (const kind of allowedBuildingsForPad(pad.kind)) {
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
          if (b && b.kind !== 'hq') {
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
    } else if (ui.selectedHq) {
      const hq = state.buildings.find((b) => b.side === 'player' && b.kind === 'hq');
      if (hq) {
        anchor = vp.worldToScreen(hq.x, hq.y);
        const wDef = UNIT_DEFS.worker;
        const wq = getQueuedCount(state, 'player', 'worker');
        const capRoom = getUnitCount(state, 'player') < getUnitCap(state, 'player');
        options.push({
          label: wq > 0 ? `Worker (×${wq})` : 'Worker',
          sub: fmtCost(wDef.cost),
          enabled: capRoom && canAfford(state, 'player', wDef.cost),
          action: () => cb.dispatch({ type: 'train', kind: 'worker' }),
        });

        const tierInfo = HQ_TIERS[state.sides.player.hqTier];
        const nextTier = HQ_TIERS[state.sides.player.hqTier + 1];
        if (tierInfo?.upgradeCost && nextTier) {
          options.push({
            label: `Cap → ${nextTier.cap}`,
            sub: fmtCost(tierInfo.upgradeCost),
            enabled: canAfford(state, 'player', tierInfo.upgradeCost),
            action: () => {
              cb.dispatch({ type: 'upgradeHq' });
              cb.setUi({ selectedHq: false });
            },
          });
        } else {
          options.push({
            label: 'Cap MAX',
            sub: `${getUnitCap(state, 'player')}`,
            enabled: false,
            action: () => {},
          });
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
      const by = Math.max(76, Math.min(vp.screenHeight - 116, anchor.y + Math.sin(angle) * radius));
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
      const cap = getUnitCap(state, 'player');
      const timeLeft = Math.max(0, state.timeLimit - state.time);

      elOre.textContent = String(Math.floor(p.ore));
      elCores.textContent = String(Math.floor(p.cores));
      elCap.textContent = `${used}/${cap}`;
      elTimer.textContent = fmtTime(timeLeft);
      elTimer.classList.toggle('low', timeLeft <= 45);
      btnPause.textContent = state.paused ? 'RESUME' : 'PAUSE';
      btnPause.classList.toggle('active', state.paused);

      // Trooper train button
      const hasBarracks = hasCompletedBuilding(state, 'player', 'barracks');
      const tDef = UNIT_DEFS.trooper;
      const tq = getQueuedCount(state, 'player', 'trooper');
      btnTrooper.disabled =
        state.outcome !== 'playing' ||
        !hasBarracks ||
        used >= cap ||
        !canAfford(state, 'player', tDef.cost);
      subTrooper.textContent = hasBarracks ? fmtCost(tDef.cost) : 'Need Barracks';
      badgeTrooper.textContent = tq > 0 ? String(tq) : '';
      badgeTrooper.classList.toggle('show', tq > 0);

      // Walker train button
      const hasFactory = hasCompletedBuilding(state, 'player', 'factory');
      const wDef = UNIT_DEFS.walker;
      const wq = getQueuedCount(state, 'player', 'walker');
      btnWalker.disabled =
        state.outcome !== 'playing' ||
        !hasFactory ||
        used >= cap ||
        !canAfford(state, 'player', wDef.cost);
      subWalker.textContent = hasFactory ? fmtCost(wDef.cost) : 'Need Factory';
      badgeWalker.textContent = wq > 0 ? String(wq) : '';
      badgeWalker.classList.toggle('show', wq > 0);

      // Orbital Strike button
      const strikeReady = p.strikeCd <= 0;
      btnStrike.disabled = state.outcome !== 'playing' || !strikeReady;
      btnStrike.classList.toggle('targeting', ui.targetingStrike);
      subStrike.textContent = ui.targetingStrike
        ? 'TAP MAP'
        : strikeReady
          ? 'READY'
          : `${Math.ceil(p.strikeCd)}s`;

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
        endDetails.textContent = `Time left: ${fmtTime(state.rating.timeLeftSec)} · HQ HP: ${Math.round(
          state.rating.hqHpFrac * 100,
        )}% · Neutral pads: ${state.rating.neutralPadsHeld}/2`;
      } else {
        endModal.classList.add('hidden');
      }
    },
  };
}
