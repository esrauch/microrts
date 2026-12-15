/**
 * Brom-iron & molten-gold retro pixel HUD for BREACH BOYZ (20-Tower Classic Lemmings Redesign).
 * - 375px overflow-free top bar with Breach Quota, Timer & 3-Step Pod Switch (HOLD / NORM / RUSH)
 * - Single-row 6-verb bottom hotbar (ROKKIT, NOB, JUNK, BURNA, DRILL, SQUIG)
 * - 4 Tiers x 5 Stages (20 Towers) Stage Select & 1-3 Star Victory / Wipeout Modals
 */
import { getTotalStars, isStageUnlocked, isTierUnlocked } from '../game/progress';
import { getTimeLimitSec } from '../game/sim';
import { STAGES, TIERS } from '../game/stages';
import {
  TOY_META,
  TOY_ORDER,
  type BreachProgress,
  type GameState,
  type PodRate,
  type ToyId,
} from '../game/types';
import { SPLASH_URL, TOY_ICON_URLS, WARGOD_PORTRAIT_URL } from '../render/art_bank';

export interface HudCallbacks {
  onSelectToy(toy: ToyId): void;
  onSetPodRate(rate: PodRate): void;
  onUndo(): void;
  onToggleRec(): void;
  onCopyTape(): void;
  onToggleZoom(): void;
  onToggleSpeed(): void;
  onTogglePause(): void;
  onRestart(): void;
  onToggleMute(): void;
  onOpenMap(): void;
  onStartStage(stageId: number): void;
  onToggleUnlockAll(): void;
  onNextStage(): void;
}

export interface HudViewState {
  selectedToy: ToyId;
  zoomClose: boolean;
  speed2x: boolean;
  paused: boolean;
  muted: boolean;
  showMap: boolean;
  canUndo: boolean;
  recActive: boolean;
  hasRecordedTape: boolean;
  isDev: boolean;
  activeToyTip: string;
}

export interface BreachHud {
  sync(state: GameState, progress: BreachProgress, view: HudViewState): void;
  destroy(): void;
}

const HUD_CSS = `
.bb-hud {
  position: fixed;
  inset: 0;
  pointer-events: none;
  font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
  color: #f4ead8;
}
.bb-hud img {
  image-rendering: pixelated;
  image-rendering: crisp-edges;
}
.bb-topbar {
  position: fixed;
  top: max(4px, env(safe-area-inset-top));
  left: 50%;
  transform: translateX(-50%);
  width: min(calc(100vw - 8px), 560px);
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 4px 6px;
  background: linear-gradient(180deg, rgba(36, 26, 24, 0.96) 0%, rgba(18, 13, 14, 0.97) 100%);
  border: 2px solid #7d5b3e;
  box-shadow: inset 0 1px 0 rgba(255, 212, 145, 0.22), 0 4px 12px rgba(0, 0, 0, 0.72);
  pointer-events: auto;
  z-index: 20;
}
.bb-top-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  min-width: 0;
}
.bb-top-left {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}
.bb-badge {
  font-size: 11px;
  font-weight: 900;
  color: #ffe066;
  white-space: nowrap;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.bb-stat {
  font-size: 10.5px;
  font-weight: 900;
  color: #7eff97;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.bb-timer {
  font-size: 10.5px;
  font-weight: 800;
  color: #f0d7b5;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.bb-timer.low { color: #ff6363; }
.bb-top-btns {
  display: flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
}
.bb-pod-grp {
  display: inline-flex;
  border: 1.5px solid #8a6443;
  background: #171112;
  overflow: hidden;
}
.bb-pbtn {
  appearance: none;
  border: none;
  border-right: 1px solid #4e3b2e;
  background: transparent;
  color: #cbb89d;
  font-size: 9.5px;
  font-weight: 900;
  padding: 3px 6px;
  cursor: pointer;
  line-height: 1.1;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.bb-pbtn:last-child { border-right: none; }
.bb-pbtn.active-hold { background: #5a3c16; color: #ffe588; }
.bb-pbtn.active-norm { background: #26592e; color: #b7ffbf; }
.bb-pbtn.active-rush { background: #8f2218; color: #ffd4b8; }
.bb-tbtn {
  appearance: none;
  border: 1.5px solid #6f5542;
  background: #271e1e;
  color: #f3e5cc;
  font-size: 9.5px;
  font-weight: 900;
  padding: 3px 5px;
  min-width: 24px;
  cursor: pointer;
  line-height: 1.1;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.bb-tbtn:active { transform: translateY(1px); }
.bb-tbtn.active {
  background: #7c3f16;
  border-color: #ffbe4d;
  color: #fff3c4;
}
.bb-tip {
  position: fixed;
  top: calc(max(4px, env(safe-area-inset-top)) + 52px);
  left: 50%;
  transform: translateX(-50%);
  width: min(calc(100vw - 14px), 460px);
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5px 8px;
  background: rgba(20, 14, 15, 0.92);
  border: 1.5px solid #96683a;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.65);
  pointer-events: none;
  z-index: 18;
  transition: opacity 0.25s ease;
}
.bb-tip.hidden { opacity: 0; }
.bb-tip img {
  width: 28px;
  height: 28px;
  border: 1px solid #b5844c;
  flex-shrink: 0;
}
.bb-tip-text {
  font-size: 10.5px;
  line-height: 1.25;
  font-weight: 700;
  color: #ffe39b;
}
.bb-hotbar {
  position: fixed;
  bottom: max(6px, env(safe-area-inset-bottom));
  left: 50%;
  transform: translateX(-50%);
  width: min(calc(100vw - 8px), 440px);
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 4px;
  padding: 5px;
  background: linear-gradient(180deg, rgba(32, 23, 22, 0.96) 0%, rgba(16, 11, 12, 0.98) 100%);
  border: 2px solid #7d5b3e;
  box-shadow: 0 -2px 14px rgba(0, 0, 0, 0.72);
  pointer-events: auto;
  z-index: 20;
}
.bb-toy {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding: 4px 2px 3px;
  background: #241b1c;
  border: 2px solid #594438;
  color: #f3e4cc;
  cursor: pointer;
  min-width: 0;
}
.bb-toy.selected {
  background: #4e2b14;
  border-color: #ffcc4d;
  box-shadow: 0 0 10px rgba(255, 190, 50, 0.45), inset 0 0 6px rgba(255, 220, 120, 0.28);
}
.bb-toy.empty { opacity: 0.34; }
.bb-toy img {
  width: 32px;
  height: 32px;
  display: block;
}
.bb-toy-lbl {
  font-size: 8.5px;
  font-weight: 900;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.bb-toy-cnt {
  position: absolute;
  top: 2px;
  right: 2px;
  padding: 1px 4px;
  background: rgba(14, 10, 12, 0.92);
  border: 1px solid #b5874d;
  font-size: 9px;
  font-weight: 900;
  color: #ffe066;
  line-height: 1.1;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.bb-toy-sub {
  position: fixed;
  bottom: calc(max(6px, env(safe-area-inset-bottom)) + 68px);
  left: 50%;
  transform: translateX(-50%);
  padding: 3px 8px;
  background: rgba(15, 11, 12, 0.88);
  border: 1px solid #6b513d;
  font-size: 10px;
  font-weight: 700;
  color: #e8d5b7;
  white-space: nowrap;
  max-width: calc(100vw - 14px);
  overflow: hidden;
  text-overflow: ellipsis;
  pointer-events: none;
  z-index: 19;
}
.bb-overlay {
  position: fixed;
  inset: 0;
  background: rgba(12, 8, 9, 0.9);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 10px;
  pointer-events: auto;
  z-index: 40;
  overflow-y: auto;
}
.bb-overlay.hidden { display: none; }
.bb-card {
  width: min(100%, 680px);
  max-height: calc(100vh - 20px);
  overflow-y: auto;
  background: linear-gradient(180deg, #241917 0%, #140d0e 100%);
  border: 2px solid #9e7043;
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.85);
  padding: 12px;
}
.bb-hero {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 7;
  overflow: hidden;
  border: 2px solid #6f4f36;
  margin-bottom: 10px;
  background: #140b0a;
}
.bb-hero img { width: 100%; height: 100%; object-fit: cover; display: block; }
.bb-hero-grad {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(16, 10, 9, 0.15) 0%, rgba(16, 10, 9, 0.88) 100%);
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  padding: 10px 12px;
}
.bb-title {
  margin: 0;
  font-size: clamp(22px, 5.5vw, 32px);
  font-weight: 900;
  letter-spacing: 0.06em;
  color: #ffcf4d;
  text-shadow: 0 2px 0 #3a1208, 0 4px 12px rgba(0, 0, 0, 0.95);
}
.bb-tagline { margin: 2px 0 0; font-size: 11.5px; font-weight: 700; color: #f3d7b3; }
.bb-map-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}
.bb-stars-total {
  font-size: 12px;
  font-weight: 900;
  color: #ffe066;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.bb-tier-block {
  margin-bottom: 10px;
  padding: 8px;
  background: rgba(18, 12, 13, 0.72);
  border: 1.5px solid #594132;
}
.bb-tier-block.locked { opacity: 0.52; }
.bb-tier-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}
.bb-tier-name { font-size: 13px; font-weight: 900; color: #ffb84d; text-transform: uppercase; }
.bb-tier-sub { font-size: 10px; color: #b7a28e; }
.bb-stage-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 6px;
}
@media (min-width: 560px) {
  .bb-stage-grid { grid-template-columns: repeat(5, 1fr); }
}
.bb-stage-btn {
  text-align: left;
  padding: 6px 7px;
  background: #281e1c;
  border: 1.5px solid #6b503c;
  color: #f3e6d3;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.bb-stage-btn:hover:not(:disabled) { border-color: #ffcc4d; background: #3a2618; }
.bb-stage-btn:disabled { cursor: not-allowed; opacity: 0.5; }
.bb-stage-btn.current { border-color: #72ff8a; }
.bb-st-top {
  display: flex;
  justify-content: space-between;
  font-size: 10px;
  font-weight: 900;
  color: #ffcf66;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.bb-st-name { font-size: 10.5px; font-weight: 800; line-height: 1.2; }
.bb-st-sub { font-size: 9px; color: #baa692; line-height: 1.15; }
.bb-result-card {
  width: min(100%, 400px);
  background: linear-gradient(180deg, #271a18 0%, #140d0e 100%);
  border: 2px solid #c28748;
  box-shadow: 0 12px 34px rgba(0, 0, 0, 0.88);
  padding: 14px;
  text-align: center;
}
.bb-res-stars {
  font-size: 28px;
  letter-spacing: 6px;
  color: #ffd54a;
  margin: 4px 0 8px;
  text-shadow: 0 2px 8px rgba(255, 180, 40, 0.55);
}
.bb-res-wargod {
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  padding: 8px;
  background: rgba(14, 10, 11, 0.78);
  border: 1px solid #6b4e39;
  margin-bottom: 10px;
}
.bb-res-wargod img { width: 48px; height: 48px; border: 1.5px solid #b5844c; flex-shrink: 0; }
.bb-res-stats {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 6px;
  margin-bottom: 12px;
  font-size: 11px;
  font-weight: 800;
}
.bb-res-stat { padding: 6px; background: #1c1415; border: 1px solid #4e3b30; }
.bb-res-actions { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
.bb-cta {
  padding: 8px 14px;
  background: linear-gradient(180deg, #d96b1f 0%, #993910 100%);
  border: 2px solid #ffd266;
  color: #fff6db;
  font-size: 12px;
  font-weight: 900;
  cursor: pointer;
  letter-spacing: 0.04em;
}
.bb-cta.secondary { background: #2b2121; border-color: #7d604b; color: #f0e2ce; }
`;

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export function createBreachHud(root: HTMLElement, cb: HudCallbacks): BreachHud {
  const style = document.createElement('style');
  style.textContent = HUD_CSS;
  document.head.appendChild(style);

  const wrap = document.createElement('div');
  wrap.className = 'bb-hud';
  root.innerHTML = '';
  root.appendChild(wrap);

  const topbar = document.createElement('div');
  topbar.className = 'bb-topbar';
  topbar.innerHTML = `
    <div class="bb-top-row">
      <div class="bb-top-left">
        <span class="bb-badge" data-el="stage">S1</span>
        <span class="bb-stat" data-el="breach">BREACH 0/8</span>
        <span class="bb-timer" data-el="pod">POD 12</span>
        <span class="bb-timer" data-el="timer">2:00</span>
      </div>
      <div class="bb-top-btns">
        <button class="bb-tbtn" data-act="zoom" title="Zoom In/Fit (Z)">ZOOM</button>
        <button class="bb-tbtn" data-act="speed" title="2x Speed (F)">1x</button>
        <button class="bb-tbtn" data-act="pause" title="Pause & Plan (Space)">||</button>
        <button class="bb-tbtn" data-act="restart" title="Restart (R)">↺</button>
        <button class="bb-tbtn" data-act="mute" title="SFX">SFX</button>
        <button class="bb-tbtn" data-act="map" title="Stage Select">MAP</button>
      </div>
    </div>
    <div class="bb-top-row">
      <span class="bb-timer" style="font-size:9.5px;color:#d6be9c;overflow:hidden;text-overflow:ellipsis;" data-el="name">Just Drill!</span>
      <div class="bb-top-btns">
        <button class="bb-tbtn" data-act="undo" title="Undo Unfired Glyph (U)">UNDO</button>
        <button class="bb-tbtn" data-act="rec" title="Dev Glyph-Tape Recorder" style="display:none;">REC</button>
        <div class="bb-pod-grp" role="group" aria-label="Drop-Pod Release Rate">
          <button class="bb-pbtn" data-rate="hold" title="Seal Pod Hatch (H)">HOLD</button>
          <button class="bb-pbtn" data-rate="norm" title="Steady March (N)">NORM</button>
          <button class="bb-pbtn" data-rate="rush" title="Waaagh! Flood (G)">RUSH</button>
        </div>
      </div>
    </div>
  `;
  wrap.appendChild(topbar);

  const tipEl = document.createElement('div');
  tipEl.className = 'bb-tip';
  tipEl.innerHTML = `<img src="${WARGOD_PORTRAIT_URL}" alt="War-God" /><div class="bb-tip-text" data-el="tip"></div>`;
  wrap.appendChild(tipEl);

  const toySubEl = document.createElement('div');
  toySubEl.className = 'bb-toy-sub';
  wrap.appendChild(toySubEl);

  const hotbar = document.createElement('div');
  hotbar.className = 'bb-hotbar';
  const toyButtons = new Map<ToyId, { btn: HTMLButtonElement; cnt: HTMLSpanElement }>();
  for (const id of TOY_ORDER) {
    const meta = TOY_META[id];
    const btn = document.createElement('button');
    btn.className = 'bb-toy';
    btn.dataset.toy = id;
    btn.title = `${meta.label} (${meta.hotkey}): ${meta.desc}`;
    btn.innerHTML = `
      <span class="bb-toy-cnt">0</span>
      <img src="${TOY_ICON_URLS[id]}" alt="${meta.shortLabel}" />
      <span class="bb-toy-lbl">${meta.shortLabel}</span>
    `;
    const cnt = btn.querySelector('.bb-toy-cnt') as HTMLSpanElement;
    btn.addEventListener('click', () => cb.onSelectToy(id));
    hotbar.appendChild(btn);
    toyButtons.set(id, { btn, cnt });
  }
  wrap.appendChild(hotbar);

  const mapOverlay = document.createElement('div');
  mapOverlay.className = 'bb-overlay hidden';
  wrap.appendChild(mapOverlay);

  const resOverlay = document.createElement('div');
  resOverlay.className = 'bb-overlay hidden';
  wrap.appendChild(resOverlay);

  const q = <T extends HTMLElement>(sel: string): T => topbar.querySelector(sel) as T;
  const stageBadge = q<HTMLSpanElement>('[data-el="stage"]');
  const breachEl = q<HTMLSpanElement>('[data-el="breach"]');
  const podEl = q<HTMLSpanElement>('[data-el="pod"]');
  const timerEl = q<HTMLSpanElement>('[data-el="timer"]');
  const nameEl = q<HTMLSpanElement>('[data-el="name"]');
  const tipText = tipEl.querySelector('[data-el="tip"]') as HTMLDivElement;

  const btnUndo = q<HTMLButtonElement>('[data-act="undo"]');
  const btnRec = q<HTMLButtonElement>('[data-act="rec"]');
  const btnZoom = q<HTMLButtonElement>('[data-act="zoom"]');
  const btnSpeed = q<HTMLButtonElement>('[data-act="speed"]');
  const btnPause = q<HTMLButtonElement>('[data-act="pause"]');
  const btnRestart = q<HTMLButtonElement>('[data-act="restart"]');
  const btnMute = q<HTMLButtonElement>('[data-act="mute"]');
  const btnMap = q<HTMLButtonElement>('[data-act="map"]');
  const btnHold = q<HTMLButtonElement>('[data-rate="hold"]');
  const btnNorm = q<HTMLButtonElement>('[data-rate="norm"]');
  const btnRush = q<HTMLButtonElement>('[data-rate="rush"]');

  btnUndo.addEventListener('click', () => cb.onUndo());
  btnRec.addEventListener('click', () => cb.onToggleRec());
  btnZoom.addEventListener('click', () => cb.onToggleZoom());
  btnSpeed.addEventListener('click', () => cb.onToggleSpeed());
  btnPause.addEventListener('click', () => cb.onTogglePause());
  btnRestart.addEventListener('click', () => cb.onRestart());
  btnMute.addEventListener('click', () => cb.onToggleMute());
  btnMap.addEventListener('click', () => cb.onOpenMap());
  btnHold.addEventListener('click', () => cb.onSetPodRate('hold'));
  btnNorm.addEventListener('click', () => cb.onSetPodRate('norm'));
  btnRush.addEventListener('click', () => cb.onSetPodRate('rush'));

  let lastMapSig = '';
  let lastResSig = '';

  const renderMap = (state: GameState, progress: BreachProgress, showMap: boolean): void => {
    if (!showMap) {
      mapOverlay.classList.add('hidden');
      return;
    }
    mapOverlay.classList.remove('hidden');
    const sig = JSON.stringify({
      cur: state.stage.id,
      unlockAll: progress.unlockAll,
      stars: getTotalStars(progress),
      st: progress.stages,
    });
    if (sig === lastMapSig) return;
    lastMapSig = sig;

    const totalStars = getTotalStars(progress);
    const tierHtml = TIERS.map((tier) => {
      const unlocked = isTierUnlocked(progress, tier.id);
      const tierStages = STAGES.filter((s) => s.tier === tier.id);
      const cards = tierStages
        .map((st) => {
          const stUnlocked = isStageUnlocked(progress, st.id);
          const rec = progress.stages[st.id];
          const stars = rec?.stars ?? 0;
          const starStr = '★'.repeat(stars) + '☆'.repeat(3 - stars);
          const isCur = st.id === state.stage.id;
          return `
            <button class="bb-stage-btn ${isCur ? 'current' : ''}" data-stage-id="${st.id}" ${stUnlocked ? '' : 'disabled'}>
              <div class="bb-st-top">
                <span>S${st.id}</span>
                <span>${stUnlocked ? starStr : 'LOCKED'}</span>
              </div>
              <div class="bb-st-name">${st.name}</div>
              <div class="bb-st-sub">${st.subtitle}</div>
            </button>
          `;
        })
        .join('');

      return `
        <div class="bb-tier-block ${unlocked ? '' : 'locked'}">
          <div class="bb-tier-head">
            <span class="bb-tier-name">Tier ${tier.id} · ${tier.name}</span>
            <span class="bb-tier-sub">${unlocked ? tier.tagline : 'Clear 3 towers in previous Tier'}</span>
          </div>
          <div class="bb-stage-grid">${cards}</div>
        </div>
      `;
    }).join('');

    mapOverlay.innerHTML = `
      <div class="bb-card">
        <div class="bb-hero">
          <img src="${SPLASH_URL}" alt="BREACH BOYZ" />
          <div class="bb-hero-grad">
            <h1 class="bb-title">BREACH BOYZ</h1>
            <p class="bb-tagline">Good Vibrations, Bad Structural Integrity · Classic Lemmings × Space Orc Towers</p>
          </div>
        </div>
        <div class="bb-map-meta">
          <span class="bb-stars-total">★ ${totalStars} / ${STAGES.length * 3} STARS · ${progress.totalBreaches} BREACHES</span>
          <div style="display:flex;gap:6px;align-items:center;">
            <button class="bb-tbtn ${progress.unlockAll ? 'active' : ''}" data-map-act="unlock-all">${progress.unlockAll ? 'ALL UNLOCKED' : 'UNLOCK ALL'}</button>
            <button class="bb-cta" data-map-act="resume">PLAY S${state.stage.id}</button>
          </div>
        </div>
        ${tierHtml}
      </div>
    `;

    mapOverlay.querySelectorAll<HTMLButtonElement>('[data-stage-id]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = Number(el.dataset.stageId);
        if (id >= 1) cb.onStartStage(id);
      });
    });
    mapOverlay
      .querySelector<HTMLButtonElement>('[data-map-act="unlock-all"]')
      ?.addEventListener('click', () => cb.onToggleUnlockAll());
    mapOverlay
      .querySelector<HTMLButtonElement>('[data-map-act="resume"]')
      ?.addEventListener('click', () => cb.onOpenMap());
  };

  const renderResult = (state: GameState, view: HudViewState): void => {
    const res = state.result;
    if (!res || view.showMap) {
      resOverlay.classList.add('hidden');
      lastResSig = '';
      return;
    }
    resOverlay.classList.remove('hidden');
    const sig = `${res.stageId}:${res.victory}:${res.stars}:${res.breached}:${res.elapsedSec}:${view.hasRecordedTape}`;
    if (sig === lastResSig) return;
    lastResSig = sig;

    const starStr = res.victory ? '★'.repeat(res.stars) + '☆'.repeat(3 - res.stars) : '☠ WIPEOUT ☠';
    const hasNext = res.stageId < STAGES.length;

    resOverlay.innerHTML = `
      <div class="bb-result-card">
        <div class="bb-badge" style="font-size:12px;">TOWER ${res.stageId} · ${state.stage.name}</div>
        <div class="bb-res-stars" style="color:${res.victory ? '#ffd54a' : '#ff6363'}">${starStr}</div>
        <div class="bb-res-wargod">
          <img src="${WARGOD_PORTRAIT_URL}" alt="War-God" />
          <div style="font-size:11.5px;font-weight:800;color:#ffe5a3;line-height:1.3;">"${res.wargodLine}"</div>
        </div>
        <div class="bb-res-stats">
          <div class="bb-res-stat">BREACHED: ${res.breached} / ${res.breachQuota} (PAR ${res.parBreach})</div>
          <div class="bb-res-stat">CRATES: ${res.cratesCollected} / ${res.cratesTotal}</div>
          <div class="bb-res-stat">TIME: ${res.elapsedSec.toFixed(1)}s</div>
          <div class="bb-res-stat">KRUMPED: ${res.kills}</div>
        </div>
        <div class="bb-res-actions">
          ${res.victory && hasNext ? '<button class="bb-cta" data-res-act="next">NEXT TOWER ▶</button>' : ''}
          ${res.victory && view.hasRecordedTape ? '<button class="bb-cta secondary" data-res-act="copy-tape">COPY TAPE</button>' : ''}
          <button class="bb-cta ${res.victory && hasNext ? 'secondary' : ''}" data-res-act="retry">↺ REPLAY</button>
          <button class="bb-cta secondary" data-res-act="map">TOWER MAP</button>
        </div>
      </div>
    `;

    resOverlay
      .querySelector<HTMLButtonElement>('[data-res-act="next"]')
      ?.addEventListener('click', () => cb.onNextStage());
    resOverlay
      .querySelector<HTMLButtonElement>('[data-res-act="copy-tape"]')
      ?.addEventListener('click', () => cb.onCopyTape());
    resOverlay
      .querySelector<HTMLButtonElement>('[data-res-act="retry"]')
      ?.addEventListener('click', () => cb.onRestart());
    resOverlay
      .querySelector<HTMLButtonElement>('[data-res-act="map"]')
      ?.addEventListener('click', () => cb.onOpenMap());
  };

  return {
    sync(state: GameState, progress: BreachProgress, view: HudViewState): void {
      stageBadge.textContent = `S${state.stage.id}`;
      breachEl.textContent = `IN ${state.orcsBreached}/${state.stage.breachQuota}`;
      podEl.textContent = `POD ${state.orcsRemainingInPod}`;
      const rem = getTimeLimitSec(state.stage) - state.time;
      timerEl.textContent = fmtTime(rem);
      timerEl.classList.toggle('low', rem <= 20);
      nameEl.textContent = `T${state.stage.tier} · ${state.stage.name}`;

      btnHold.className = `bb-pbtn ${state.podRate === 'hold' ? 'active-hold' : ''}`;
      btnNorm.className = `bb-pbtn ${state.podRate === 'norm' ? 'active-norm' : ''}`;
      btnRush.className = `bb-pbtn ${state.podRate === 'rush' ? 'active-rush' : ''}`;

      btnUndo.disabled = !view.canUndo;
      btnUndo.style.opacity = view.canUndo ? '1' : '0.38';
      btnRec.style.display = view.isDev ? 'inline-block' : 'none';
      btnRec.classList.toggle('active', view.recActive);
      btnRec.textContent = view.recActive ? '●REC' : 'REC';
      btnZoom.classList.toggle('active', view.zoomClose);
      btnSpeed.textContent = view.speed2x ? '2x' : '1x';
      btnSpeed.classList.toggle('active', view.speed2x);
      btnPause.textContent = view.paused ? '▶' : '||';
      btnPause.classList.toggle('active', view.paused);
      btnMute.textContent = view.muted ? 'OFF' : 'SFX';
      btnMute.classList.toggle('active', !view.muted);
      btnMap.classList.toggle('active', view.showMap);

      if (state.bannerTimer > 0 && state.bannerText && !view.showMap) {
        tipEl.classList.remove('hidden');
        tipText.textContent = state.bannerText;
      } else {
        tipEl.classList.add('hidden');
      }

      toySubEl.textContent = view.activeToyTip;
      toySubEl.style.display = view.showMap || state.phase !== 'playing' ? 'none' : 'block';

      for (const id of TOY_ORDER) {
        const ref = toyButtons.get(id);
        if (!ref) continue;
        const count = state.toys[id];
        ref.cnt.textContent = `×${count}`;
        ref.btn.classList.toggle('selected', view.selectedToy === id);
        ref.btn.classList.toggle('empty', count <= 0);
      }

      renderMap(state, progress, view.showMap);
      renderResult(state, view);
    },

    destroy(): void {
      style.remove();
      wrap.remove();
    },
  };
}
