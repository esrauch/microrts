/**
 * Ultra-Minimal Portrait Heavy-Metal HUD & Overlays for CHOPPA BLITZ.
 * Keeps 80%+ of the portrait screen clear for swiping while surfacing Hearts, Chamber/Score/Blitz,
 * Boss HP/Cast bar, Focus + Dash Pips + WAAAGH!! button, Title Splash, War-God Boon Draft, and Victory/Defeat.
 */
import { BOON_MAP, formatNum } from '../game/blitz_boons';
import { computeOrcStats, previewStatsWithBoon } from '../game/blitz_sim';
import type { BlitzComputedStats, BlitzRunState, BoonId } from '../game/blitz_types';

export interface BlitzHudActions {
  startRun(startChamber?: number): void;
  pickBoon(boonId: BoonId): void;
  chooseDoor(doorId: string): void;
  buyShopItem(itemId: string): void;
  leaveShop(): void;
  choosePainboy(choice: 'heal' | 'max_hp'): void;
  triggerWaaagh(): void;
  toggleMute(): boolean;
  returnToTitle(): void;
}

export interface BlitzHud {
  sync(run: BlitzRunState): void;
  setMuted(muted: boolean): void;
}

const HUD_STYLES = `
  .bz-top {
    position: fixed;
    top: max(6px, env(safe-area-inset-top));
    left: 50%;
    transform: translateX(-50%);
    width: min(calc(100vw - 12px), 520px);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 6px 10px;
    background: linear-gradient(180deg, rgba(28, 16, 18, 0.92) 0%, rgba(12, 7, 9, 0.95) 100%);
    border: 1.5px solid #9a3412;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(254, 215, 170, 0.16);
    pointer-events: none;
    z-index: 15;
  }
  .bz-top-left, .bz-top-right {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .bz-hearts {
    font-size: 14px;
    letter-spacing: 1px;
    line-height: 1;
    white-space: nowrap;
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.9);
  }
  .bz-chamber {
    font: 900 11px ui-monospace, monospace;
    color: #fde68a;
    background: rgba(120, 53, 15, 0.72);
    border: 1px solid #f59e0b;
    padding: 2px 6px;
    white-space: nowrap;
  }
  .bz-score {
    font: 900 12px ui-monospace, monospace;
    color: #f8fafc;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .bz-blitz-badge {
    font: 900 11px ui-monospace, monospace;
    color: #052e16;
    background: linear-gradient(90deg, #4ade80, #facc15);
    padding: 2px 6px;
    border: 1px solid #fef08a;
    box-shadow: 0 0 10px rgba(74, 222, 128, 0.7);
    white-space: nowrap;
  }
  .bz-mute {
    pointer-events: auto;
    cursor: pointer;
    font: 900 10px ui-monospace, monospace;
    color: #fed7aa;
    background: #291517;
    border: 1px solid #c2410c;
    padding: 3px 7px;
  }
  .bz-boss-wrap {
    position: fixed;
    top: calc(max(6px, env(safe-area-inset-top)) + 44px);
    left: 50%;
    transform: translateX(-50%);
    width: min(calc(100vw - 20px), 440px);
    padding: 5px 10px 6px;
    background: linear-gradient(180deg, rgba(48, 14, 14, 0.94), rgba(20, 7, 9, 0.96));
    border: 1.5px solid #ef4444;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.75);
    pointer-events: none;
    z-index: 14;
  }
  .bz-boss-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font: 900 11px ui-monospace, monospace;
    color: #fde68a;
    margin-bottom: 4px;
  }
  .bz-boss-track {
    height: 9px;
    background: #14080a;
    border: 1px solid rgba(248, 113, 113, 0.55);
    overflow: hidden;
  }
  .bz-boss-fill {
    height: 100%;
    background: linear-gradient(90deg, #dc2626, #f97316, #facc15);
    transition: width 0.08s linear;
  }
  .bz-boss-cast {
    margin-top: 3px;
    height: 5px;
    background: #14080a;
    border: 1px solid rgba(250, 204, 21, 0.45);
    overflow: hidden;
  }
  .bz-boss-cast-fill {
    height: 100%;
    background: #facc15;
  }
  .bz-banner {
    position: fixed;
    top: calc(max(6px, env(safe-area-inset-top)) + 52px);
    left: 50%;
    transform: translateX(-50%);
    max-width: min(92vw, 460px);
    padding: 5px 14px;
    background: rgba(14, 8, 10, 0.92);
    border: 1.5px solid #f59e0b;
    font: 900 12px ui-monospace, monospace;
    letter-spacing: 0.04em;
    text-align: center;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.75);
    pointer-events: none;
    z-index: 16;
  }
  .bz-bottom {
    position: fixed;
    bottom: max(8px, env(safe-area-inset-bottom));
    left: 50%;
    transform: translateX(-50%);
    width: min(calc(100vw - 12px), 520px);
    display: flex;
    align-items: stretch;
    justify-content: space-between;
    gap: 8px;
    padding: 7px 9px;
    background: linear-gradient(180deg, rgba(24, 14, 16, 0.92) 0%, rgba(10, 6, 8, 0.96) 100%);
    border: 1.5px solid #9a3412;
    box-shadow: 0 -2px 16px rgba(0, 0, 0, 0.72);
    pointer-events: none;
    z-index: 15;
  }
  .bz-gauges {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 5px;
  }
  .bz-pip-row {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .bz-lbl {
    font: 900 9.5px ui-monospace, monospace;
    color: #fdba74;
    width: 44px;
    flex-shrink: 0;
  }
  .bz-pips {
    flex: 1;
    display: flex;
    gap: 4px;
  }
  .bz-pip {
    flex: 1;
    height: 10px;
    background: #1c1416;
    border: 1px solid #7c2d12;
    overflow: hidden;
  }
  .bz-pip-fill {
    height: 100%;
    background: linear-gradient(90deg, #f59e0b, #fef08a);
  }
  .bz-focus-track {
    flex: 1;
    height: 8px;
    background: #0c1926;
    border: 1px solid #0284c7;
    overflow: hidden;
  }
  .bz-focus-fill {
    height: 100%;
    background: linear-gradient(90deg, #0284c7, #38bdf8, #e0f2fe);
  }
  .bz-boon-strip {
    display: flex;
    flex-wrap: nowrap;
    overflow: hidden;
    gap: 4px;
  }
  .bz-boon-pill {
    font: 900 8.5px ui-monospace, monospace;
    padding: 1px 4px;
    border: 1px solid currentColor;
    background: rgba(12, 10, 14, 0.9);
    white-space: nowrap;
  }
  .bz-waaagh-btn {
    pointer-events: auto;
    cursor: pointer;
    position: relative;
    width: 126px;
    flex-shrink: 0;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    background: #1a1114;
    border: 2px solid #57534e;
    color: #d6d3d1;
    font-family: ui-monospace, monospace;
    padding: 4px 6px;
  }
  .bz-waaagh-fill {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    background: linear-gradient(90deg, rgba(22, 163, 74, 0.52), rgba(250, 204, 21, 0.62));
    pointer-events: none;
  }
  .bz-waaagh-btn.ready {
    border-color: #4ade80;
    color: #fef08a;
    box-shadow: 0 0 16px rgba(74, 222, 128, 0.8), inset 0 0 10px rgba(74, 222, 128, 0.4);
    animation: bzPulse 0.85s ease-in-out infinite alternate;
  }
  .bz-waaagh-btn.active {
    border-color: #facc15;
    color: #ffffff;
    background: #14532d;
    box-shadow: 0 0 20px rgba(250, 204, 21, 0.9);
  }
  .bz-waaagh-title {
    position: relative;
    z-index: 2;
    font-size: 13px;
    font-weight: 900;
    letter-spacing: 0.04em;
    text-shadow: 0 1px 3px #000;
  }
  .bz-waaagh-sub {
    position: relative;
    z-index: 2;
    font-size: 9.5px;
    font-weight: 800;
    text-shadow: 0 1px 3px #000;
  }
  @keyframes bzPulse {
    from { transform: scale(1); }
    to { transform: scale(1.035); }
  }
  .bz-overlay {
    position: fixed;
    inset: 0;
    background: rgba(8, 4, 6, 0.86);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 12px;
    pointer-events: auto;
    z-index: 30;
  }
  .bz-panel {
    width: min(94vw, 440px);
    max-height: 92dvh;
    overflow-y: auto;
    background: linear-gradient(180deg, #241214 0%, #10080a 100%);
    border: 2px solid #ea580c;
    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.88), 0 0 28px rgba(234, 88, 12, 0.28);
    padding: 14px;
    color: #fef2f2;
  }
  .bz-splash-img {
    width: 100%;
    max-height: 220px;
    object-fit: cover;
    object-position: center 22%;
    display: block;
    border: 2px solid #f59e0b;
    image-rendering: pixelated;
    margin-bottom: 10px;
  }
  .bz-h1 {
    margin: 0;
    font: 900 28px/1 Impact, 'Segoe UI', system-ui, sans-serif;
    letter-spacing: 0.06em;
    color: #fef08a;
    text-align: center;
    text-shadow: 0 3px 0 #991b1b, 0 0 16px rgba(249, 115, 22, 0.7);
  }
  .bz-sub {
    margin: 4px 0 10px;
    font: 800 11px ui-monospace, monospace;
    color: #fdba74;
    text-align: center;
    letter-spacing: 0.08em;
  }
  .bz-hints {
    background: rgba(15, 8, 10, 0.85);
    border: 1px solid #7c2d12;
    padding: 8px 10px;
    margin-bottom: 11px;
    font-size: 11.5px;
    line-height: 1.45;
    color: #fed7aa;
  }
  .bz-hints b {
    color: #fef08a;
  }
  .bz-btn-main {
    width: 100%;
    cursor: pointer;
    padding: 12px 14px;
    font: 900 16px ui-monospace, monospace;
    letter-spacing: 0.06em;
    color: #052e16;
    background: linear-gradient(180deg, #4ade80 0%, #16a34a 100%);
    border: 2px solid #fef08a;
    box-shadow: 0 4px 0 #052e16, 0 0 18px rgba(74, 222, 128, 0.45);
    margin-bottom: 8px;
  }
  .bz-btn-row {
    display: flex;
    gap: 8px;
  }
  .bz-btn-sec {
    flex: 1;
    cursor: pointer;
    padding: 8px 8px;
    font: 900 11px ui-monospace, monospace;
    color: #fef08a;
    background: linear-gradient(180deg, #451a03 0%, #240e04 100%);
    border: 1.5px solid #d97706;
  }
  .bz-altar-head {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 10px;
  }
  .bz-altar-icon {
    width: 56px;
    height: 56px;
    flex-shrink: 0;
    background-image: url('./art/blitz/blitz_hazards.png');
    background-size: 400% 100%;
    background-position: 100% 0%;
    image-rendering: pixelated;
    border: 1.5px solid #f59e0b;
    background-color: #140b0e;
  }
  .bz-boon-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .bz-boon-card {
    width: 100%;
    text-align: left;
    cursor: pointer;
    padding: 10px 12px;
    background: linear-gradient(180deg, rgba(34, 18, 22, 0.96), rgba(16, 9, 12, 0.98));
    border: 2px solid #f59e0b;
    color: #f8fafc;
    transition: transform 0.08s;
  }
  .bz-boon-card:hover {
    transform: translateY(-1px);
  }
  .bz-boon-card.duo {
    background: linear-gradient(180deg, rgba(59, 16, 68, 0.96), rgba(24, 9, 32, 0.98));
    box-shadow: 0 0 18px rgba(232, 121, 249, 0.45);
  }
  .bz-boon-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    margin-bottom: 4px;
  }
  .bz-boon-name {
    font: 900 14px ui-monospace, monospace;
    letter-spacing: 0.04em;
  }
  .bz-boon-tag {
    font: 900 9.5px ui-monospace, monospace;
    padding: 2px 5px;
    border: 1px solid currentColor;
  }
  .bz-boon-desc {
    font-size: 12px;
    line-height: 1.35;
    color: #e2e8f0;
  }
  .bz-stats {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 6px;
    margin: 10px 0 12px;
  }
  .bz-teef {
    font: 900 11px ui-monospace, monospace;
    color: #fef08a;
    background: rgba(113, 63, 18, 0.72);
    border: 1px solid #eab308;
    padding: 2px 5px;
    white-space: nowrap;
  }
  .bz-door-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 10px;
    margin-top: 10px;
  }
  .bz-door-card {
    cursor: pointer;
    text-align: center;
    padding: 14px 10px;
    background: linear-gradient(180deg, rgba(36, 20, 26, 0.96), rgba(14, 8, 12, 0.98));
    border: 2px solid #f59e0b;
    color: #f8fafc;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 8px;
    min-height: 132px;
  }
  .bz-door-card:hover {
    transform: translateY(-2px);
  }
  .bz-door-badge {
    font: 900 10px ui-monospace, monospace;
    letter-spacing: 0.08em;
    opacity: 0.85;
  }
  .bz-door-title {
    font: 900 14px ui-monospace, monospace;
    line-height: 1.2;
  }
  .bz-door-sub {
    font-size: 11px;
    color: #cbd5e1;
    line-height: 1.3;
  }
  .bz-shop-item {
    width: 100%;
    text-align: left;
    cursor: pointer;
    padding: 9px 11px;
    background: linear-gradient(180deg, rgba(34, 22, 18, 0.96), rgba(16, 10, 10, 0.98));
    border: 2px solid #d97706;
    color: #f8fafc;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
  }
  .bz-shop-item:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .bz-shop-cost {
    font: 900 12px ui-monospace, monospace;
    color: #fef08a;
    background: #451a03;
    border: 1px solid #f59e0b;
    padding: 4px 7px;
    white-space: nowrap;
  }
  .bz-stat-box {
    background: rgba(14, 8, 10, 0.88);
    border: 1px solid #7c2d12;
    padding: 7px 9px;
  }
  .bz-stat-k {
    font: 800 9.5px ui-monospace, monospace;
    color: #fdba74;
  }
  .bz-stat-v {
    font: 900 16px ui-monospace, monospace;
    color: #fef08a;
  }
  .bz-stat-strip {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 4px;
    margin: 0 0 10px;
  }
  .bz-sc {
    background: rgba(12, 8, 12, 0.94);
    border: 1px solid #57534e;
    padding: 4px 2px;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1px;
    min-width: 0;
  }
  .bz-sc.locked {
    opacity: 0.45;
    border-color: #334155 !important;
  }
  .bz-sc-k {
    font: 900 8px ui-monospace, monospace;
    letter-spacing: 0.03em;
    white-space: nowrap;
  }
  .bz-sc-v {
    font: 900 11.5px/1.05 ui-monospace, monospace;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .bz-sc-s {
    font: 800 8px/1 ui-monospace, monospace;
    color: #cbd5e1;
    white-space: nowrap;
  }
  .bz-delta-row {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 5px;
  }
  .bz-delta-pill {
    font: 900 9.5px ui-monospace, monospace;
    color: #4ade80;
    background: rgba(6, 78, 59, 0.58);
    border: 1px solid #22c55e;
    padding: 1.5px 5px;
    white-space: nowrap;
  }
  .bz-delta-pill.warn {
    color: #fda4af;
    background: rgba(136, 19, 55, 0.58);
    border-color: #f43f5e;
  }
`;

export function createBlitzHud(root: HTMLElement, actions: BlitzHudActions): BlitzHud {
  root.innerHTML = '';

  const styleEl = document.createElement('style');
  styleEl.textContent = HUD_STYLES;
  root.appendChild(styleEl);

  // Top Bar
  const topBar = document.createElement('div');
  topBar.className = 'bz-top hidden';
  topBar.innerHTML = `
    <div class="bz-top-left">
      <span class="bz-hearts" id="bz-hearts"></span>
      <span class="bz-chamber" id="bz-chamber"></span>
    </div>
    <div class="bz-top-right">
      <span class="bz-blitz-badge hidden" id="bz-blitz"></span>
      <span class="bz-teef" id="bz-teef">🪙 0</span>
      <span class="bz-score" id="bz-score">0</span>
      <button class="bz-mute" id="bz-mute" type="button">SFX ON</button>
    </div>
  `;
  root.appendChild(topBar);

  // Boss HP + Cast Bar
  const bossWrap = document.createElement('div');
  bossWrap.className = 'bz-boss-wrap hidden';
  bossWrap.innerHTML = `
    <div class="bz-boss-head">
      <span id="bz-boss-name"></span>
      <span id="bz-boss-hp-txt"></span>
    </div>
    <div class="bz-boss-track"><div class="bz-boss-fill" id="bz-boss-fill"></div></div>
    <div class="bz-boss-cast hidden" id="bz-boss-cast-wrap"><div class="bz-boss-cast-fill" id="bz-boss-cast-fill"></div></div>
  `;
  root.appendChild(bossWrap);

  // Banner Toast
  const banner = document.createElement('div');
  banner.className = 'bz-banner hidden';
  root.appendChild(banner);

  // Bottom Bar
  const bottomBar = document.createElement('div');
  bottomBar.className = 'bz-bottom hidden';
  bottomBar.innerHTML = `
    <div class="bz-gauges">
      <div class="bz-pip-row">
        <span class="bz-lbl">PIPS</span>
        <div class="bz-pips" id="bz-pips"></div>
      </div>
      <div class="bz-pip-row">
        <span class="bz-lbl">FOCUS</span>
        <div class="bz-focus-track"><div class="bz-focus-fill" id="bz-focus-fill"></div></div>
      </div>
      <div class="bz-boon-strip" id="bz-boons"></div>
    </div>
    <button class="bz-waaagh-btn" id="bz-waaagh" type="button">
      <div class="bz-waaagh-fill" id="bz-waaagh-fill"></div>
      <span class="bz-waaagh-title">WAAAGH!!</span>
      <span class="bz-waaagh-sub" id="bz-waaagh-sub">0%</span>
    </button>
  `;
  root.appendChild(bottomBar);

  // Overlay Container (Title / Boon Draft / Victory / Defeat)
  const overlay = document.createElement('div');
  overlay.className = 'bz-overlay';
  root.appendChild(overlay);

  const heartsEl = topBar.querySelector('#bz-hearts') as HTMLSpanElement;
  const chamberEl = topBar.querySelector('#bz-chamber') as HTMLSpanElement;
  const blitzEl = topBar.querySelector('#bz-blitz') as HTMLSpanElement;
  const teefEl = topBar.querySelector('#bz-teef') as HTMLSpanElement;
  const scoreEl = topBar.querySelector('#bz-score') as HTMLSpanElement;
  const muteBtn = topBar.querySelector('#bz-mute') as HTMLButtonElement;
  const bossNameEl = bossWrap.querySelector('#bz-boss-name') as HTMLSpanElement;
  const bossHpTxt = bossWrap.querySelector('#bz-boss-hp-txt') as HTMLSpanElement;
  const bossFill = bossWrap.querySelector('#bz-boss-fill') as HTMLDivElement;
  const bossCastWrap = bossWrap.querySelector('#bz-boss-cast-wrap') as HTMLDivElement;
  const bossCastFill = bossWrap.querySelector('#bz-boss-cast-fill') as HTMLDivElement;
  const pipsEl = bottomBar.querySelector('#bz-pips') as HTMLDivElement;
  const focusFill = bottomBar.querySelector('#bz-focus-fill') as HTMLDivElement;
  const boonsEl = bottomBar.querySelector('#bz-boons') as HTMLDivElement;
  const waaaghBtn = bottomBar.querySelector('#bz-waaagh') as HTMLButtonElement;
  const waaaghFill = bottomBar.querySelector('#bz-waaagh-fill') as HTMLDivElement;
  const waaaghSub = bottomBar.querySelector('#bz-waaagh-sub') as HTMLSpanElement;

  muteBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const muted = actions.toggleMute();
    muteBtn.textContent = muted ? 'SFX OFF' : 'SFX ON';
  });

  waaaghBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    actions.triggerWaaagh();
  });

  let renderedOverlayKey = '';
  let renderedPipCount = 0;
  let renderedBoonKey = '';

  function renderStatsStrip(s: BlitzComputedStats): string {
    const fireHtml = s.fireUnlocked
      ? `<div class="bz-sc" style="border-color:#f97316">
           <span class="bz-sc-k" style="color:#fb923c">🔥 FIRE</span>
           <span class="bz-sc-v" style="color:#fed7aa">${formatNum(s.fireDmg)}</span>
           <span class="bz-sc-s">${s.fireRadius.toFixed(1)}m AoE</span>
         </div>`
      : `<div class="bz-sc locked">
           <span class="bz-sc-k" style="color:#fb923c">🔥 FIRE</span>
           <span class="bz-sc-v" style="color:#94a3b8">OFF</span>
           <span class="bz-sc-s">AoE</span>
         </div>`;

    const boltHtml = s.lightningUnlocked
      ? `<div class="bz-sc" style="border-color:#38bdf8">
           <span class="bz-sc-k" style="color:#38bdf8">⚡ BOLT</span>
           <span class="bz-sc-v" style="color:#bae6fd">${formatNum(s.lightningDmg)}</span>
           <span class="bz-sc-s">${s.lightningMinJumps}-${s.lightningMaxJumps} foes</span>
         </div>`
      : `<div class="bz-sc locked">
           <span class="bz-sc-k" style="color:#38bdf8">⚡ BOLT</span>
           <span class="bz-sc-v" style="color:#94a3b8">OFF</span>
           <span class="bz-sc-s">CHAIN</span>
         </div>`;

    const meleeSub = s.critMult > 2.05 ? `${s.critMult.toFixed(1)}x CRIT` : 'SLASH';
    const parrySub =
      s.parrySplits > 1 && s.parryBounces > 0
        ? `×${s.parrySplits} +${s.parryBounces}B`
        : s.parrySplits > 1
          ? `×${s.parrySplits} SPLIT`
          : s.parryBounces > 0
            ? `+${s.parryBounces} BOUNCE`
            : 'DEFLECT';

    return `
      <div class="bz-stat-strip">
        <div class="bz-sc" style="border-color:#ef4444">
          <span class="bz-sc-k" style="color:#f87171">♥ HP</span>
          <span class="bz-sc-v" style="color:#fecaca">${s.hp}/${s.maxHp}</span>
          <span class="bz-sc-s">HEARTS</span>
        </div>
        <div class="bz-sc" style="border-color:#facc15">
          <span class="bz-sc-k" style="color:#fde047">⚔ MELEE</span>
          <span class="bz-sc-v" style="color:#fef9c3">${formatNum(s.meleeDmg)}</span>
          <span class="bz-sc-s">${meleeSub}</span>
        </div>
        ${fireHtml}
        ${boltHtml}
        <div class="bz-sc" style="border-color:#a855f7">
          <span class="bz-sc-k" style="color:#d8b4fe">🛡 PARRY</span>
          <span class="bz-sc-v" style="color:#f3e8ff">${formatNum(s.parryDmg)}</span>
          <span class="bz-sc-s">${parrySub}</span>
        </div>
      </div>
    `;
  }

  function renderStatDelta(before: BlitzComputedStats, after: BlitzComputedStats): string {
    const pills: string[] = [];

    if (after.hp !== before.hp || after.maxHp !== before.maxHp) {
      const warn = after.hp < before.hp || after.maxHp < before.maxHp;
      pills.push(
        `<span class="bz-delta-pill${warn ? ' warn' : ''}">♥ ${before.hp}/${before.maxHp} → ${after.hp}/${after.maxHp}</span>`,
      );
    }

    const meleeChanged = after.meleeDmg !== before.meleeDmg;
    const critChanged = Math.abs(after.critMult - before.critMult) >= 0.05;
    if (meleeChanged || critChanged) {
      const parts: string[] = [];
      if (meleeChanged) parts.push(`${formatNum(before.meleeDmg)} → ${formatNum(after.meleeDmg)}`);
      if (critChanged) parts.push(`${after.critMult.toFixed(1)}x CRIT`);
      pills.push(`<span class="bz-delta-pill">⚔ ${parts.join(' · ')}</span>`);
    }

    if (!before.fireUnlocked && after.fireUnlocked) {
      pills.push(
        `<span class="bz-delta-pill">🔥 UNLOCK AoE · ${formatNum(after.fireDmg)} (${after.fireRadius.toFixed(1)}m)</span>`,
      );
    } else if (after.fireUnlocked) {
      const fdChanged = after.fireDmg !== before.fireDmg;
      const frChanged = Math.abs(after.fireRadius - before.fireRadius) >= 0.05;
      if (fdChanged || frChanged) {
        const parts: string[] = [];
        if (fdChanged) parts.push(`${formatNum(before.fireDmg)} → ${formatNum(after.fireDmg)}`);
        if (frChanged)
          parts.push(`${before.fireRadius.toFixed(1)}m → ${after.fireRadius.toFixed(1)}m`);
        pills.push(`<span class="bz-delta-pill">🔥 ${parts.join(' · ')}</span>`);
      }
    }

    if (!before.lightningUnlocked && after.lightningUnlocked) {
      pills.push(
        `<span class="bz-delta-pill">⚡ UNLOCK · ${formatNum(after.lightningDmg)} (${after.lightningMinJumps}-${after.lightningMaxJumps} foes)</span>`,
      );
    } else if (after.lightningUnlocked) {
      const ldChanged = after.lightningDmg !== before.lightningDmg;
      const ljChanged =
        after.lightningMinJumps !== before.lightningMinJumps ||
        after.lightningMaxJumps !== before.lightningMaxJumps;
      if (ldChanged || ljChanged) {
        const parts: string[] = [];
        if (ldChanged)
          parts.push(`${formatNum(before.lightningDmg)} → ${formatNum(after.lightningDmg)}`);
        if (ljChanged)
          parts.push(
            `${before.lightningMinJumps}-${before.lightningMaxJumps} → ${after.lightningMinJumps}-${after.lightningMaxJumps} foes`,
          );
        pills.push(`<span class="bz-delta-pill">⚡ ${parts.join(' · ')}</span>`);
      }
    }

    const pdChanged = after.parryDmg !== before.parryDmg;
    const psChanged = after.parrySplits !== before.parrySplits;
    const pbChanged = after.parryBounces !== before.parryBounces;
    if (pdChanged || psChanged || pbChanged) {
      const parts: string[] = [];
      if (pdChanged) parts.push(`${formatNum(before.parryDmg)} → ${formatNum(after.parryDmg)}`);
      if (psChanged) parts.push(`×${after.parrySplits} SPLIT`);
      if (pbChanged) parts.push(`+${after.parryBounces - before.parryBounces} BOUNCE`);
      pills.push(`<span class="bz-delta-pill">🛡 ${parts.join(' · ')}</span>`);
    }

    if (pills.length === 0) return '';
    return `<div class="bz-delta-row">${pills.join('')}</div>`;
  }

  function renderTitle(): void {
    overlay.classList.remove('hidden');
    overlay.innerHTML = `
      <div class="bz-panel">
        <img class="bz-splash-img" src="./art/choppah/choppah_splash.png" alt="CHOPPA BLITZ" />
        <h1 class="bz-h1">CHOPPA BLITZ!!</h1>
        <div class="bz-sub">FRUIT NINJA × HADES × GENJI SPACE ORC SLASHER</div>
        <div class="bz-hints">
          <div>⚡ <b>SWIPE ANYWHERE</b>: Swift Strike from your Orc — <b>Kills, Deflects &amp; Coils refund +1 PIP!</b></div>
          <div>⏱ <b>HOLD-DRAG</b>: Katana-Zero <b>Bullet-Time</b> aim with live <b>☠ KILL</b>, <b>DEFLECT</b> &amp; <b>MINE!</b> laser!</div>
          <div>🛡 <b>FLANK SHIELDS · PARRY PURPLE DOMES · DODGE MINES</b> · Tap <b>WAAAGH!!</b> at 100%!</div>
        </div>
        <button class="bz-btn-main" id="bz-start-btn" type="button">START CHOPPA BLITZ!!</button>
        <div class="bz-btn-row">
          <button class="bz-btn-sec" id="bz-boss1-btn" type="button">BOSS 1</button>
          <button class="bz-btn-sec" id="bz-boss2-btn" type="button">BOSS 2</button>
          <button class="bz-btn-sec" id="bz-boss3-btn" type="button">BOSS 3</button>
        </div>
      </div>
    `;
    overlay.querySelector('#bz-start-btn')?.addEventListener('click', () => actions.startRun(0));
    overlay.querySelector('#bz-boss1-btn')?.addEventListener('click', () => actions.startRun(3));
    overlay.querySelector('#bz-boss2-btn')?.addEventListener('click', () => actions.startRun(7));
    overlay.querySelector('#bz-boss3-btn')?.addEventListener('click', () => actions.startRun(11));
  }

  function renderDraft(run: BlitzRunState): void {
    overlay.classList.remove('hidden');
    const curStats = computeOrcStats(run);
    const opts =
      run.draftOptions.length > 0
        ? run.draftOptions
        : run.draftChoices.map((id) => ({
            id,
            rarity: BOON_MAP[id].aspect === 'duo' ? ('duo' as const) : ('common' as const),
            isUpgrade: false,
            nextLevel: 1,
          }));
    const rarityColors: Record<string, string> = {
      common: '#cbd5e1',
      rare: '#38bdf8',
      epic: '#c084fc',
      duo: '#e879f9',
      cursed: '#f43f5e',
    };
    const cardsHtml = opts
      .map((opt) => {
        const b = BOON_MAP[opt.id];
        const isDuo = b.aspect === 'duo';
        const rarColor = rarityColors[opt.rarity] ?? b.color;
        const badge = opt.isUpgrade
          ? `UPGRADE Lv.${opt.nextLevel}`
          : opt.rarity === 'duo' || opt.rarity === 'cursed'
            ? b.tagLabel
            : `${opt.rarity.toUpperCase()} · ${b.tagLabel}`;
        const nextStats = previewStatsWithBoon(run, opt.id, opt.rarity, opt.isUpgrade);
        const deltaHtml = renderStatDelta(curStats, nextStats);
        return `
          <button class="bz-boon-card ${isDuo ? 'duo' : ''}" data-boon="${opt.id}" style="border-color:${b.color}" type="button">
            <div class="bz-boon-head">
              <span class="bz-boon-name" style="color:${b.color}">${b.name}</span>
              <span class="bz-boon-tag" style="color:${rarColor}">${badge}</span>
            </div>
            <div class="bz-boon-desc">${b.summary}</div>
            ${deltaHtml}
          </button>
        `;
      })
      .join('');

    overlay.innerHTML = `
      <div class="bz-panel">
        <div class="bz-altar-head">
          <div class="bz-altar-icon"></div>
          <div>
            <h1 class="bz-h1" style="font-size:21px;text-align:left;">WAR-GOD BOON ALTAR</h1>
            <div class="bz-sub" style="text-align:left;margin:2px 0 0;">CHAMBER ${run.chamberCode} CLEARED · CHOOSE 1 MUTATION</div>
          </div>
        </div>
        ${renderStatsStrip(curStats)}
        <div class="bz-boon-list">${cardsHtml}</div>
      </div>
    `;

    overlay.querySelectorAll<HTMLButtonElement>('[data-boon]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset['boon'] as BoonId | undefined;
        if (id) actions.pickBoon(id);
      });
    });
  }

  function renderDoorChoice(run: BlitzRunState): void {
    overlay.classList.remove('hidden');
    const curStats = computeOrcStats(run);
    const doorsHtml = run.doorOptions
      .map(
        (d, idx) => `
          <button class="bz-door-card" data-door="${d.id}" style="border-color:${d.color}" type="button">
            <div class="bz-door-badge" style="color:${d.color}">${idx === 0 ? '◄ LEFT BLAST DOOR' : 'RIGHT BLAST DOOR ►'}</div>
            <div class="bz-door-title" style="color:${d.color}">${d.title}</div>
            <div class="bz-door-sub">${d.subtitle}</div>
          </button>
        `,
      )
      .join('');
    overlay.innerHTML = `
      <div class="bz-panel">
        <h1 class="bz-h1" style="font-size:22px;">CHOOSE YOUR NEXT DOOR!!</h1>
        <div class="bz-sub">🪙 ${formatNum(run.teef)} TEEF · ${run.boons.length} BOONS · CHAMBER ${run.chamberCode}</div>
        ${renderStatsStrip(curStats)}
        <div class="bz-door-grid">${doorsHtml}</div>
      </div>
    `;
    overlay.querySelectorAll<HTMLButtonElement>('[data-door]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset['door'];
        if (id) actions.chooseDoor(id);
      });
    });
  }

  function renderShop(run: BlitzRunState): void {
    overlay.classList.remove('hidden');
    const curStats = computeOrcStats(run);
    const itemsHtml = run.shopItems
      .map((it) => {
        const disabled = it.purchased || run.teef < it.cost;
        let deltaHtml = '';
        if (!it.purchased) {
          if ((it.kind === 'boon' || it.kind === 'upgrade') && it.boonId) {
            const nextStats = previewStatsWithBoon(
              run,
              it.boonId,
              it.rarity ?? 'common',
              it.kind === 'upgrade',
            );
            deltaHtml = renderStatDelta(curStats, nextStats);
          } else if (it.kind === 'heal') {
            const nextHp = Math.min(curStats.maxHp, curStats.hp + 2);
            if (nextHp !== curStats.hp) {
              deltaHtml = `<div class="bz-delta-row"><span class="bz-delta-pill">♥ ${curStats.hp}/${curStats.maxHp} → ${nextHp}/${curStats.maxHp}</span></div>`;
            }
          } else if (it.kind === 'max_hp') {
            const nextMax = curStats.maxHp + 1;
            const nextHp = Math.min(nextMax, curStats.hp + 1);
            deltaHtml = `<div class="bz-delta-row"><span class="bz-delta-pill">♥ ${curStats.hp}/${curStats.maxHp} → ${nextHp}/${nextMax}</span></div>`;
          }
        }
        return `
          <button class="bz-shop-item" data-shop="${it.id}" style="border-color:${it.color}" ${disabled ? 'disabled' : ''} type="button">
            <div style="min-width:0;flex:1;">
              <div class="bz-boon-name" style="color:${it.color};font-size:13px;">${it.title}</div>
              <div class="bz-boon-desc" style="font-size:11px;">${it.subtitle}</div>
              ${deltaHtml}
            </div>
            <span class="bz-shop-cost">${it.purchased ? 'BOUGHT' : `🪙 ${formatNum(it.cost)}`}</span>
          </button>
        `;
      })
      .join('');
    overlay.innerHTML = `
      <div class="bz-panel">
        <h1 class="bz-h1" style="font-size:22px;color:#facc15;">DA MEK-SHOP!!</h1>
        <div class="bz-sub">YOUR STASH: 🪙 ${formatNum(run.teef)} TEEF · CHAMBER ${run.chamberCode}</div>
        ${renderStatsStrip(curStats)}
        <div class="bz-boon-list" style="margin-bottom:10px;">${itemsHtml}</div>
        <button class="bz-btn-main" id="bz-leave-shop" type="button">ENTER NEXT CHAMBER →</button>
      </div>
    `;
    overlay.querySelectorAll<HTMLButtonElement>('[data-shop]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset['shop'];
        if (id) actions.buyShopItem(id);
      });
    });
    overlay.querySelector('#bz-leave-shop')?.addEventListener('click', () => actions.leaveShop());
  }

  function renderPainboy(run: BlitzRunState): void {
    overlay.classList.remove('hidden');
    const curStats = computeOrcStats(run);
    const healHp = Math.min(curStats.maxHp, curStats.hp + 3);
    const maxNextMax = curStats.maxHp + 2;
    const maxNextHp = Math.min(maxNextMax, curStats.hp + 1);
    overlay.innerHTML = `
      <div class="bz-panel">
        <h1 class="bz-h1" style="font-size:22px;color:#4ade80;">DA PAINBOY ALTAR</h1>
        <div class="bz-sub">FREE SURGERY · CHOOSE 1 PROCEDURE</div>
        ${renderStatsStrip(curStats)}
        <div class="bz-door-grid">
          <button class="bz-door-card" id="bz-pb-heal" style="border-color:#4ade80" type="button">
            <div class="bz-door-badge" style="color:#4ade80">FREE HEAL</div>
            <div class="bz-door-title" style="color:#4ade80">SQUIG TRANSFUSION</div>
            <div class="bz-door-sub">Restore +3 Hearts immediately!</div>
            <div class="bz-delta-row" style="justify-content:center"><span class="bz-delta-pill">♥ ${curStats.hp}/${curStats.maxHp} → ${healHp}/${curStats.maxHp}</span></div>
          </button>
          <button class="bz-door-card" id="bz-pb-max" style="border-color:#facc15" type="button">
            <div class="bz-door-badge" style="color:#facc15">PERMANENT</div>
            <div class="bz-door-title" style="color:#facc15">CYBORK RIBCAGE</div>
            <div class="bz-door-sub">Gain +2 Max Hearts &amp; restore +1 Heart!</div>
            <div class="bz-delta-row" style="justify-content:center"><span class="bz-delta-pill">♥ ${curStats.hp}/${curStats.maxHp} → ${maxNextHp}/${maxNextMax}</span></div>
          </button>
        </div>
      </div>
    `;
    overlay
      .querySelector('#bz-pb-heal')
      ?.addEventListener('click', () => actions.choosePainboy('heal'));
    overlay
      .querySelector('#bz-pb-max')
      ?.addEventListener('click', () => actions.choosePainboy('max_hp'));
  }

  function renderOutcome(run: BlitzRunState): void {
    overlay.classList.remove('hidden');
    const won = run.phase === 'victory';
    const curStats = computeOrcStats(run);
    overlay.innerHTML = `
      <div class="bz-panel">
        <h1 class="bz-h1" style="color:${won ? '#4ade80' : '#f87171'};">
          ${won ? 'GLORIOUS WAAAGH VICTORY!!' : 'KRUMPED IN BATTLE!!'}
        </h1>
        <div class="bz-sub">${won ? 'ALL 3 WAR-BIOMES CONQUERED!!' : `FALLEN AT CHAMBER ${run.chamberCode}: ${run.chamberTitle}`}</div>
        ${renderStatsStrip(curStats)}
        <div class="bz-stats">
          <div class="bz-stat-box"><div class="bz-stat-k">SCORE</div><div class="bz-stat-v">${run.score.toLocaleString()}</div></div>
          <div class="bz-stat-box"><div class="bz-stat-k">TOTAL KILLS</div><div class="bz-stat-v">${run.totalKills}</div></div>
          <div class="bz-stat-box"><div class="bz-stat-k">MULTI-SLICES</div><div class="bz-stat-v">${run.totalMultiSlices}</div></div>
          <div class="bz-stat-box"><div class="bz-stat-k">DEFLECTS</div><div class="bz-stat-v">${run.totalDeflects}</div></div>
          <div class="bz-stat-box"><div class="bz-stat-k">BEST COMBO</div><div class="bz-stat-v">${run.orc.bestCombo}x</div></div>
          <div class="bz-stat-box"><div class="bz-stat-k">RUN TIME</div><div class="bz-stat-v">${run.totalRunElapsed.toFixed(1)}s</div></div>
        </div>
        <button class="bz-btn-main" id="bz-retry-btn" type="button">PLAY AGAIN!! (R)</button>
        <div class="bz-btn-row">
          <button class="bz-btn-sec" id="bz-title-btn" type="button">TITLE SCREEN</button>
        </div>
      </div>
    `;
    overlay.querySelector('#bz-retry-btn')?.addEventListener('click', () => actions.startRun(0));
    overlay
      .querySelector('#bz-title-btn')
      ?.addEventListener('click', () => actions.returnToTitle());
  }

  return {
    setMuted(muted: boolean): void {
      muteBtn.textContent = muted ? 'SFX OFF' : 'SFX ON';
    },

    sync(run: BlitzRunState): void {
      const playing = run.phase === 'playing';
      topBar.classList.toggle('hidden', run.phase === 'title');
      bottomBar.classList.toggle('hidden', run.phase === 'title');

      // Hearts
      const fullH = Math.max(0, run.orc.hp);
      const emptyH = Math.max(0, run.orc.maxHp - fullH);
      heartsEl.innerHTML =
        `<span style="color:#ef4444">${'♥'.repeat(fullH)}</span>` +
        `<span style="color:#475569">${'♡'.repeat(emptyH)}</span>`;

      const waveSuffix = run.boss
        ? 'BOSS'
        : run.pendingReward === 'grot_pinata'
          ? 'PINATA'
          : `W${run.waveIndex + 1}/${run.totalWaves}`;
      chamberEl.textContent = `${run.chamberCode} · ${waveSuffix}`;
      teefEl.textContent = `🪙 ${formatNum(run.teef)}`;
      scoreEl.textContent = run.score.toLocaleString();

      if (run.orc.blitzTier > 0 && run.orc.blitzTimer > 0) {
        blitzEl.classList.remove('hidden');
        blitzEl.textContent = `BLITZ x${run.orc.blitzTier + 1}`;
      } else {
        blitzEl.classList.add('hidden');
      }

      // Boss Bar
      if (playing && run.boss) {
        bossWrap.classList.remove('hidden');
        bossNameEl.textContent =
          run.boss.staggerTimer > 0 ? `${run.boss.name} · STAGGERED 2x!` : run.boss.name;
        bossHpTxt.textContent = `${formatNum(Math.ceil(run.boss.hp))}/${formatNum(run.boss.maxHp)}`;
        bossFill.style.width = `${Math.max(0, Math.min(100, (run.boss.hp / run.boss.maxHp) * 100))}%`;

        if (run.boss.cast) {
          bossCastWrap.classList.remove('hidden');
          const cPct = Math.min(
            100,
            (run.boss.cast.elapsed / Math.max(0.1, run.boss.cast.duration)) * 100,
          );
          bossCastFill.style.width = `${cPct}%`;
        } else {
          bossCastWrap.classList.add('hidden');
        }
      } else {
        bossWrap.classList.add('hidden');
      }

      // Banner
      if (playing && run.bannerTimer > 0 && run.bannerText) {
        banner.classList.remove('hidden');
        banner.textContent = run.bannerText;
        banner.style.color = run.bannerColor;
        banner.style.borderColor = run.bannerColor;
        banner.style.top = run.boss
          ? 'calc(max(6px, env(safe-area-inset-top)) + 96px)'
          : 'calc(max(6px, env(safe-area-inset-top)) + 48px)';
      } else {
        banner.classList.add('hidden');
      }

      // Dash Pips
      if (renderedPipCount !== run.orc.maxDashPips) {
        renderedPipCount = run.orc.maxDashPips;
        pipsEl.innerHTML = Array.from({ length: renderedPipCount })
          .map(() => `<div class="bz-pip"><div class="bz-pip-fill"></div></div>`)
          .join('');
      }
      const pipFills = pipsEl.querySelectorAll<HTMLDivElement>('.bz-pip-fill');
      pipFills.forEach((el, idx) => {
        const frac = Math.max(0, Math.min(1, run.orc.dashPips - idx));
        el.style.width = `${frac * 100}%`;
        el.style.opacity = frac >= 0.999 ? '1' : '0.55';
      });

      // Focus Bar
      const focusPct = Math.max(
        0,
        Math.min(100, (run.orc.focus / Math.max(0.1, run.orc.maxFocus)) * 100),
      );
      focusFill.style.width = `${focusPct}%`;

      // Active Boons strip
      const boonKey = run.boons.join(',');
      if (boonKey !== renderedBoonKey) {
        renderedBoonKey = boonKey;
        boonsEl.innerHTML = run.boons
          .slice(-4)
          .map((id) => {
            const b = BOON_MAP[id];
            return `<span class="bz-boon-pill" style="color:${b.color}">${b.name}</span>`;
          })
          .join('');
      }

      // WAAAGH!! Button
      const isWaaagh = run.orc.waaaghTimer > 0;
      const ragePct = Math.floor(Math.max(0, Math.min(100, run.orc.rage)));
      waaaghBtn.classList.toggle('active', isWaaagh);
      waaaghBtn.classList.toggle('ready', !isWaaagh && ragePct >= 100);
      waaaghFill.style.width = isWaaagh
        ? `${Math.min(100, (run.orc.waaaghTimer / 6.0) * 100)}%`
        : `${ragePct}%`;
      waaaghSub.textContent = isWaaagh
        ? `${run.orc.waaaghTimer.toFixed(1)}s ACTIVE!`
        : ragePct >= 100
          ? 'READY! [SPACE]'
          : `${ragePct}% RAGE`;

      // Overlays (only rebuild DOM when phase/draft/shop/stats change!)
      const overlayKey =
        run.phase === 'boon_draft'
          ? `draft:${run.chamberIndex}:${run.orc.hp}/${run.orc.maxHp}:${run.teef}:${run.draftChoices.join(',')}`
          : run.phase === 'door_choice'
            ? `doors:${run.chamberIndex}:${run.orc.hp}/${run.orc.maxHp}:${run.boons.length}:${run.doorOptions.map((d) => d.id).join(',')}:${run.teef}`
            : run.phase === 'shop'
              ? `shop:${run.teef}:${run.orc.hp}/${run.orc.maxHp}:${run.boons.length}:${run.shopItems.map((x) => (x.purchased ? 1 : 0)).join('')}`
              : run.phase === 'painboy'
                ? `painboy:${run.orc.hp}/${run.orc.maxHp}:${run.chamberIndex}`
                : run.phase;
      if (overlayKey !== renderedOverlayKey) {
        renderedOverlayKey = overlayKey;
        if (run.phase === 'title') renderTitle();
        else if (run.phase === 'boon_draft') renderDraft(run);
        else if (run.phase === 'door_choice') renderDoorChoice(run);
        else if (run.phase === 'shop') renderShop(run);
        else if (run.phase === 'painboy') renderPainboy(run);
        else if (run.phase === 'victory' || run.phase === 'defeat') renderOutcome(run);
        else {
          overlay.classList.add('hidden');
          overlay.innerHTML = '';
        }
      }
    },
  };
}
