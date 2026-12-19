/**
 * Heavy Metal (1981) Arcade HUD & Title/Result Overlays for GET TO DA CHOPPAH.
 * Built for both 1280x800 desktop and 375x812 mobile viewports:
 * - Full-bleed Title Splash (`choppah_splash.png`) + 3-stage selector + Launch button
 * - Live Top Carnage Clock (3:00), Boss HP Banner, War-God Taunt Ticker & Mute
 * - Shaking Upper-Right Chain-Kill Combo & Frenzy Rank Badge (C -> WAAAGH!!)
 * - Bottom Tactile 4-Ability Arcade Dock (with bright RESET! flash on Q Leap Krump)
 *   + Active Altar Mutation Pills + Mobile Big CHOPPA Slash Button
 * - Stage Clear / Clock-Out Carnage Breakdown (including 5 Death-Mode counts!)
 */
import { getRageSkulls, MAX_RAGE_ENERGY, SKULL_COST } from '../game/choppah_sim';
import { ALTAR_MUTATION_INFO, CHOPPAH_STAGES } from '../game/choppah_stages';
import type { ChoppahRunState, ChoppahStageIndex, FrenzyRank } from '../game/choppah_types';

export interface ChoppahHudCallbacks {
  getRun(): ChoppahRunState;
  isMuted(): boolean;
  onSelectStage(stageIndex: ChoppahStageIndex): void;
  onStartStage(stageIndex?: ChoppahStageIndex): void;
  onNextStage(): void;
  onBackToTitle(): void;
  onToggleMute(): void;
  onPressLeap(): void;
  onPressHarpoon(): void;
  onPressSpin(): void;
  onPressRage(): void;
  onHoldPrimary(holding: boolean): void;
}

export interface ChoppahHudController {
  sync(): void;
  destroy(): void;
}

function fmtClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

function rankColor(rank: FrenzyRank): string {
  switch (rank) {
    case 'WAAAGH':
      return '#4ade80';
    case 'SS':
      return '#facc15';
    case 'S':
      return '#f97316';
    case 'A':
      return '#fb7185';
    case 'B':
      return '#38bdf8';
    default:
      return '#94a3b8';
  }
}

const STYLE_ID = 'choppah-hud-styles';

function injectStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const st = document.createElement('style');
  st.id = STYLE_ID;
  st.textContent = `
    .ch-hud { position: fixed; inset: 0; pointer-events: none; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #f8fafc; z-index: 20; }
    .ch-hud button { pointer-events: auto; cursor: pointer; font-family: inherit; border-radius: 0; }
    .ch-top { position: fixed; top: max(6px, env(safe-area-inset-top)); left: 8px; right: 8px; display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
    .ch-bar { background: rgba(10, 9, 16, 0.9); border: 2px solid #ca8a04; padding: 6px 10px; box-shadow: 0 3px 0 #000; display: flex; align-items: center; gap: 10px; }
    .ch-clock { font-size: 20px; font-weight: 900; letter-spacing: 0.06em; color: #facc15; text-shadow: 2px 2px 0 #000; }
    .ch-clock.low { color: #ef4444; animation: chPulse 0.45s infinite alternate; }
    .ch-stage { font-size: 11px; font-weight: 900; color: #cbd5e1; text-transform: uppercase; }
    .ch-score { font-size: 13px; font-weight: 900; color: #4ade80; }
    .ch-mute { background: #181825; color: #facc15; border: 2px solid #ca8a04; padding: 5px 9px; font-size: 11px; font-weight: 900; }
    .ch-boss-bar { position: fixed; top: 54px; left: 50%; transform: translateX(-50%); width: min(92vw, 440px); background: rgba(12, 8, 14, 0.92); border: 2px solid #ef4444; padding: 4px 8px; box-shadow: 0 3px 0 #000; }
    .ch-boss-name { font-size: 11px; font-weight: 900; color: #fca5a5; display: flex; justify-content: space-between; margin-bottom: 3px; }
    .ch-boss-track { height: 9px; background: #1f2937; border: 1px solid #000; }
    .ch-boss-fill { height: 100%; background: linear-gradient(90deg, #dc2626, #f97316); transition: width 0.08s linear; }
    .ch-wargod { position: fixed; top: 56px; left: 10px; max-width: min(74vw, 390px); background: rgba(12, 10, 18, 0.92); border: 2px solid #4ade80; padding: 6px 10px; font-size: 11px; font-weight: 900; color: #dcfce7; display: flex; align-items: center; gap: 8px; box-shadow: 0 3px 0 #000; }
    .ch-wargod img { width: 32px; height: 32px; image-rendering: pixelated; border: 1px solid #4ade80; }
    .ch-combo { position: fixed; top: 56px; right: 10px; text-align: right; background: rgba(10, 9, 16, 0.88); border: 2px solid #facc15; padding: 6px 12px; min-width: 116px; box-shadow: 0 3px 0 #000; }
    .ch-rank-big { font-size: 28px; font-weight: 900; line-height: 1; text-shadow: 2px 2px 0 #000; letter-spacing: 0.04em; }
    .ch-chain-num { font-size: 13px; font-weight: 900; color: #fef08a; margin-top: 2px; }
    .ch-combo-track { height: 5px; background: #1e293b; margin-top: 4px; border: 1px solid #000; }
    .ch-combo-fill { height: 100%; background: linear-gradient(90deg, #f97316, #4ade80); }
    .ch-muts { position: fixed; bottom: 118px; left: 10px; display: flex; flex-wrap: wrap; gap: 4px; max-width: 60vw; }
    .ch-mut-pill { background: rgba(10, 16, 12, 0.9); border: 1.5px solid #4ade80; color: #4ade80; font-size: 10px; font-weight: 900; padding: 2px 6px; }
    .ch-rage-rack { position: fixed; bottom: calc(max(10px, env(safe-area-inset-bottom)) + 76px); left: 50%; transform: translateX(-50%); background: rgba(10, 8, 16, 0.9); border: 2px solid #ca8a04; padding: 4px 10px; display: flex; align-items: center; gap: 6px; box-shadow: 0 3px 0 #000; }
    .ch-rage-rack.god { border-color: #4ade80; box-shadow: 0 0 18px rgba(74, 222, 128, 0.7), 0 3px 0 #000; background: #0f291a; }
    .ch-rage-lbl { font-size: 10px; font-weight: 900; color: #facc15; letter-spacing: 0.06em; white-space: nowrap; }
    .ch-skulls { display: flex; align-items: center; gap: 4px; }
    .ch-skull { position: relative; width: 26px; height: 26px; background: #181422; border: 1.5px solid #334155; overflow: hidden; display: flex; align-items: center; justify-content: center; }
    .ch-skull .fill { position: absolute; bottom: 0; left: 0; right: 0; background: rgba(74, 222, 128, 0.35); }
    .ch-skull img { width: 24px; height: 24px; image-rendering: pixelated; position: relative; z-index: 1; opacity: 0.28; filter: grayscale(1); }
    .ch-skull.full { border-color: #4ade80; box-shadow: 0 0 8px rgba(74, 222, 128, 0.65); }
    .ch-skull.full img { opacity: 1; filter: none; }
    .ch-skull.blazing { border-color: #fef08a; animation: chPulse 0.4s infinite alternate; }
    .ch-god-bar { width: 150px; height: 14px; background: #1e293b; border: 1.5px solid #4ade80; position: relative; overflow: hidden; }
    .ch-god-fill { height: 100%; background: linear-gradient(90deg, #4ade80, #facc15); }
    .ch-dock { position: fixed; bottom: max(10px, env(safe-area-inset-bottom)); left: 50%; transform: translateX(-50%); display: flex; align-items: flex-end; gap: 6px; pointer-events: none; }
    .ch-ab { position: relative; width: 68px; height: 64px; background: linear-gradient(180deg, #1f1b2e 0%, #0d0b14 100%); border: 2px solid #ca8a04; color: #f8fafc; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; padding: 4px; box-shadow: 0 3px 0 #000; }
    .ch-ab.ready { border-color: #facc15; }
    .ch-ab.reset-flash { border-color: #4ade80; box-shadow: 0 0 14px #4ade80; background: #143321; }
    .ch-ab.ult-ready { border-color: #4ade80; box-shadow: 0 0 14px #4ade80; animation: chPulse 0.55s infinite alternate; }
    .ch-ab.cd { opacity: 0.6; border-color: #475569; }
    .ch-ab .k { position: absolute; top: 2px; left: 4px; font-size: 10px; font-weight: 900; color: #facc15; }
    .ch-ab .nm { font-size: 10px; font-weight: 900; text-align: center; line-height: 1.1; }
    .ch-ab .st { font-size: 10px; font-weight: 900; color: #4ade80; }
    .ch-ab.primary { width: 76px; height: 72px; border-color: #f97316; background: linear-gradient(180deg, #431407 0%, #1c0a04 100%); }
    .ch-overlay { position: fixed; inset: 0; pointer-events: auto; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 16px; background: radial-gradient(circle at center, rgba(16, 10, 24, 0.72), rgba(5, 4, 10, 0.94)); overflow-y: auto; }
    .ch-splash-bg { position: fixed; inset: 0; width: 100%; height: 100%; object-fit: cover; image-rendering: pixelated; opacity: 0.42; z-index: -1; }
    .ch-card { width: min(94vw, 560px); background: rgba(10, 8, 18, 0.92); border: 3px solid #facc15; box-shadow: 0 0 28px rgba(249, 115, 22, 0.35), 0 6px 0 #000; padding: 18px; text-align: center; }
    .ch-title { font-size: clamp(26px, 6vw, 44px); font-weight: 900; letter-spacing: 0.05em; color: #facc15; text-shadow: 3px 3px 0 #991b1b, 5px 5px 0 #000; margin: 0 0 4px; line-height: 1.05; }
    .ch-sub { font-size: 12px; font-weight: 800; color: #4ade80; letter-spacing: 0.08em; margin-bottom: 14px; text-transform: uppercase; }
    .ch-stage-list { display: flex; flex-direction: column; gap: 6px; margin-bottom: 14px; text-align: left; }
    .ch-stage-btn { background: #141221; border: 2px solid #334155; color: #e2e8f0; padding: 9px 11px; display: flex; flex-direction: column; gap: 2px; }
    .ch-stage-btn.active { border-color: #4ade80; background: #13251b; box-shadow: inset 3px 0 0 #4ade80; }
    .ch-stage-btn .t { font-size: 13px; font-weight: 900; color: #facc15; }
    .ch-stage-btn .s { font-size: 11px; color: #cbd5e1; }
    .ch-go { width: 100%; padding: 13px; font-size: 18px; font-weight: 900; letter-spacing: 0.08em; color: #05070a; background: linear-gradient(180deg, #4ade80 0%, #16a34a 100%); border: 3px solid #fef08a; box-shadow: 0 4px 0 #000; }
    .ch-controls-hint { margin-top: 10px; font-size: 10.5px; color: #94a3b8; line-height: 1.45; }
    .ch-stats-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin: 12px 0; text-align: left; }
    .ch-stat { background: #141221; border: 1.5px solid #334155; padding: 7px 10px; }
    .ch-stat .l { font-size: 10px; color: #94a3b8; font-weight: 800; }
    .ch-stat .v { font-size: 16px; color: #facc15; font-weight: 900; }
    .ch-deaths { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; margin: 8px 0 14px; font-size: 11px; font-weight: 900; }
    .ch-deaths span { background: #181422; border: 1.5px solid #475569; padding: 3px 7px; }
    .ch-row-btns { display: flex; gap: 8px; }
    .ch-sec-btn { flex: 1; padding: 11px; font-size: 13px; font-weight: 900; background: #1e293b; color: #f8fafc; border: 2px solid #94a3b8; }
    @keyframes chPulse { from { transform: scale(1); } to { transform: scale(1.05); } }
    @media (max-width: 640px) {
      .ch-dock { left: auto; right: 8px; transform: none; gap: 4px; }
      .ch-rage-rack { left: auto; right: 8px; transform: none; bottom: calc(max(10px, env(safe-area-inset-bottom)) + 68px); padding: 3px 7px; gap: 4px; }
      .ch-skull { width: 22px; height: 22px; }
      .ch-skull img { width: 20px; height: 20px; }
      .ch-ab { width: 56px; height: 56px; padding: 3px; }
      .ch-ab.primary { width: 64px; height: 64px; }
      .ch-ab .k { display: none; }
      .ch-clock { font-size: 16px; }
      .ch-wargod { max-width: calc(100vw - 134px); font-size: 9.5px; padding: 4px 6px; }
      .ch-wargod img { width: 24px; height: 24px; }
      .ch-boss-bar { top: 108px; width: min(94vw, 355px); }
      .ch-combo { top: 54px; min-width: 96px; padding: 4px 8px; }
      .ch-rank-big { font-size: 20px; }
    }
  `;
  document.head.appendChild(st);
}

export function createChoppahHud(root: HTMLElement, cb: ChoppahHudCallbacks): ChoppahHudController {
  injectStyles();
  const wrap = document.createElement('div');
  wrap.className = 'ch-hud';
  root.innerHTML = '';
  root.appendChild(wrap);

  let lastPhase = '';
  let lastStageIdx = -1;

  // Persistent Live HUD Nodes
  const live = document.createElement('div');
  live.innerHTML = `
    <div class="ch-top">
      <div class="ch-bar">
        <div class="ch-clock" data-role="clock">3:00</div>
        <div>
          <div class="ch-stage" data-role="stage">STAGE 1</div>
          <div class="ch-score" data-role="score">0 PTS · 0 KILLS</div>
        </div>
      </div>
      <button class="ch-mute" data-role="mute">SFX ON</button>
    </div>
    <div class="ch-boss-bar" data-role="boss-bar" style="display:none">
      <div class="ch-boss-name"><span data-role="boss-name">BOSS</span><span data-role="boss-hp">0/0</span></div>
      <div class="ch-boss-track"><div class="ch-boss-fill" data-role="boss-fill" style="width:100%"></div></div>
    </div>
    <div class="ch-wargod" data-role="wargod" style="display:none">
      <img src="./art/crusade/portrait_wargod.png" alt="War-God" />
      <span data-role="wargod-text"></span>
    </div>
    <div class="ch-combo" data-role="combo-box">
      <div class="ch-rank-big" data-role="rank">C</div>
      <div class="ch-chain-num" data-role="chain">0 CHAIN</div>
      <div class="ch-combo-track"><div class="ch-combo-fill" data-role="combo-fill" style="width:0%"></div></div>
    </div>
    <div class="ch-muts" data-role="muts"></div>
    <div class="ch-rage-rack" data-role="rage-rack">
      <span class="ch-rage-lbl" data-role="rage-lbl">RAGE SKULLZ</span>
      <div class="ch-skulls" data-role="skulls">
        ${[0, 1, 2, 3, 4]
          .map(
            (i) =>
              `<div class="ch-skull" data-skull="${i}"><div class="fill" style="height:0%"></div><img src="./art/choppah/rage_skull.png" alt="" /></div>`,
          )
          .join('')}
      </div>
      <div class="ch-god-bar" data-role="god-bar" style="display:none"><div class="ch-god-fill" data-role="god-fill" style="width:100%"></div></div>
    </div>
    <div class="ch-dock">
      <button class="ch-ab primary" data-role="btn-primary"><span class="k">LMB</span><span class="nm">CHOPPA</span><span class="st">PARRY/CUT</span></button>
      <button class="ch-ab" data-role="btn-leap"><span class="k">Q</span><span class="nm">LEAP<br/>KRUMP</span><span class="st" data-role="st-leap">RDY</span></button>
      <button class="ch-ab" data-role="btn-harpoon"><span class="k">RMB</span><span class="nm">KLAW<br/>HOOK</span><span class="st" data-role="st-harpoon">RDY</span></button>
      <button class="ch-ab" data-role="btn-spin"><span class="k">E</span><span class="nm">CHOPPA<br/>NADO</span><span class="st" data-role="st-spin">RDY</span></button>
      <button class="ch-ab" data-role="btn-rage"><span class="k">R</span><span class="nm" data-role="nm-rage">EX<br/>WAVE</span><span class="st" data-role="st-rage">1 SKULL</span></button>
    </div>
  `;

  const overlay = document.createElement('div');
  overlay.className = 'ch-overlay';
  overlay.style.display = 'none';

  wrap.appendChild(live);
  wrap.appendChild(overlay);

  const q = <T extends HTMLElement>(role: string): T =>
    live.querySelector(`[data-role="${role}"]`) as T;
  const clockEl = q<HTMLDivElement>('clock');
  const stageEl = q<HTMLDivElement>('stage');
  const scoreEl = q<HTMLDivElement>('score');
  const muteBtn = q<HTMLButtonElement>('mute');
  const bossBar = q<HTMLDivElement>('boss-bar');
  const bossNameEl = q<HTMLSpanElement>('boss-name');
  const bossHpEl = q<HTMLSpanElement>('boss-hp');
  const bossFillEl = q<HTMLDivElement>('boss-fill');
  const wargodEl = q<HTMLDivElement>('wargod');
  const wargodTextEl = q<HTMLSpanElement>('wargod-text');
  const comboBox = q<HTMLDivElement>('combo-box');
  const rankEl = q<HTMLDivElement>('rank');
  const chainEl = q<HTMLDivElement>('chain');
  const comboFillEl = q<HTMLDivElement>('combo-fill');
  const mutsEl = q<HTMLDivElement>('muts');
  const rageRack = q<HTMLDivElement>('rage-rack');
  const rageLbl = q<HTMLSpanElement>('rage-lbl');
  const skullsWrap = q<HTMLDivElement>('skulls');
  const skullEls = Array.from(skullsWrap.querySelectorAll<HTMLDivElement>('[data-skull]'));
  const godBar = q<HTMLDivElement>('god-bar');
  const godFill = q<HTMLDivElement>('god-fill');
  const btnPrimary = q<HTMLButtonElement>('btn-primary');
  const btnLeap = q<HTMLButtonElement>('btn-leap');
  const btnHarpoon = q<HTMLButtonElement>('btn-harpoon');
  const btnSpin = q<HTMLButtonElement>('btn-spin');
  const btnRage = q<HTMLButtonElement>('btn-rage');
  const nmRage = q<HTMLSpanElement>('nm-rage');
  const stLeap = q<HTMLSpanElement>('st-leap');
  const stHarpoon = q<HTMLSpanElement>('st-harpoon');
  const stSpin = q<HTMLSpanElement>('st-spin');
  const stRage = q<HTMLSpanElement>('st-rage');

  muteBtn.addEventListener('click', cb.onToggleMute);
  btnLeap.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    cb.onPressLeap();
  });
  btnHarpoon.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    cb.onPressHarpoon();
  });
  btnSpin.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    cb.onPressSpin();
  });
  btnRage.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    cb.onPressRage();
  });
  btnPrimary.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    cb.onHoldPrimary(true);
  });
  const releasePrimary = (): void => cb.onHoldPrimary(false);
  btnPrimary.addEventListener('pointerup', releasePrimary);
  btnPrimary.addEventListener('pointercancel', releasePrimary);
  btnPrimary.addEventListener('pointerleave', releasePrimary);

  const renderTitleOverlay = (run: ChoppahRunState): void => {
    overlay.style.display = 'flex';
    overlay.innerHTML = `
      <img class="ch-splash-bg" src="./art/choppah/choppah_splash.png" alt="" />
      <div class="ch-card">
        <h1 class="ch-title">GET TO DA CHOPPAH</h1>
        <div class="ch-sub">IMMORTAL SPACE ORC BERSERKER · HEAVY METAL CHAIN-KILL ARPG</div>
        <div class="ch-stage-list">
          ${CHOPPAH_STAGES.map(
            (s) => `
            <button class="ch-stage-btn ${run.stageIndex === s.index ? 'active' : ''}" data-stage="${s.index}">
              <span class="t">${s.title}</span>
              <span class="s">${s.subtitle}</span>
            </button>`,
          ).join('')}
        </div>
        <button class="ch-go" data-action="launch">GET TO DA CHOPPAH!!</button>
        <div class="ch-controls-hint">
          <span style="color:#f472b6"><b>● PINK ORBS:</b> PARRY w/ Choppa/Spin (+1 Skull!)</span> ·
          <span style="color:#fb923c"><b>● ORANGE LASERS/BUNKERS:</b> Q LEAP OVER!</span> ·
          <span style="color:#38bdf8"><b>● CYAN SHIELDS:</b> RMB HARPOON RIP!</span><br/>
          <b>R / F RAGE:</b> 1–4 Skulls = EX Mega-Wave · <b>5/5 Skulls = WAAAGH!! GOD-BERSERK!!</b>
        </div>
      </div>
    `;
    overlay.querySelectorAll<HTMLButtonElement>('[data-stage]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset['stage']) as ChoppahStageIndex;
        cb.onSelectStage(idx);
      });
    });
    overlay
      .querySelector('[data-action="launch"]')
      ?.addEventListener('click', () => cb.onStartStage());
  };

  const renderEndOverlay = (run: ChoppahRunState): void => {
    overlay.style.display = 'flex';
    const isClear = run.phase === 'stage_clear';
    const hasNext = run.stageIndex < 2;
    const rc = rankColor(run.finalRank);
    overlay.innerHTML = `
      <img class="ch-splash-bg" src="./art/choppah/choppah_splash.png" alt="" />
      <div class="ch-card">
        <h1 class="ch-title" style="color:${isClear ? '#4ade80' : '#ef4444'}">${
          isClear ? 'CHOPPAH BOARDED!!' : 'CARNAGE CLOCK OUT!!'
        }</h1>
        <div class="ch-sub" style="color:${rc};font-size:20px">FINAL RANK: ${
          run.finalRank === 'WAAAGH' ? 'WAAAGH!!' : `${run.finalRank}-RANK`
        }</div>
        <div class="ch-stats-grid">
          <div class="ch-stat"><div class="l">CARNAGE SCORE</div><div class="v">${run.score.toLocaleString()}</div></div>
          <div class="ch-stat"><div class="l">PEAK KILL CHAIN</div><div class="v">x${run.bestCombo}</div></div>
          <div class="ch-stat"><div class="l">TOTAL KILLS</div><div class="v">${run.totalKills}</div></div>
          <div class="ch-stat"><div class="l">TIME REMAINING</div><div class="v">${fmtClock(run.clockRemaining)}</div></div>
        </div>
        <div class="ch-deaths">
          <span style="color:#f472b6">PARRIES: ${run.parryCount}</span>
          <span style="color:#fb923c">VAULTS: ${run.perfectVaultCount}</span>
          <span style="color:#38bdf8">SHIELD RIPS: ${run.shieldRipCount}</span>
          <span style="color:#facc15">BUNKERS: ${run.bunkersBreached}</span>
        </div>
        <div class="ch-deaths">
          <span style="color:#f87171">BISECTED: ${run.deathCounts.bisected}</span>
          <span style="color:#f97316">VAPORIZED: ${run.deathCounts.vaporized}</span>
          <span style="color:#38bdf8">ZAPPED: ${run.deathCounts.electrocuted}</span>
          <span style="color:#facc15">CRATERED: ${run.deathCounts.cratered}</span>
          <span style="color:#c084fc">SHREDDED: ${run.deathCounts.shredded}</span>
        </div>
        <div class="ch-row-btns">
          ${
            isClear && hasNext
              ? `<button class="ch-go" style="flex:1.4" data-action="next">NEXT FORT →</button>`
              : `<button class="ch-go" style="flex:1.4" data-action="retry">RAMPAGE AGAIN!!</button>`
          }
          <button class="ch-sec-btn" data-action="title">STAGES</button>
        </div>
      </div>
    `;
    overlay.querySelector('[data-action="next"]')?.addEventListener('click', cb.onNextStage);
    overlay
      .querySelector('[data-action="retry"]')
      ?.addEventListener('click', () => cb.onStartStage(run.stageIndex));
    overlay.querySelector('[data-action="title"]')?.addEventListener('click', cb.onBackToTitle);
  };

  return {
    sync(): void {
      const run = cb.getRun();
      muteBtn.textContent = cb.isMuted() ? 'SFX OFF' : 'SFX ON';

      if (run.phase !== lastPhase || (run.phase === 'title' && run.stageIndex !== lastStageIdx)) {
        lastPhase = run.phase;
        lastStageIdx = run.stageIndex;
        if (run.phase === 'title') {
          live.style.display = 'none';
          renderTitleOverlay(run);
        } else if (run.phase === 'playing') {
          live.style.display = 'block';
          overlay.style.display = 'none';
        } else {
          live.style.display = 'none';
          renderEndOverlay(run);
        }
      }
      if (run.phase !== 'playing') return;

      clockEl.textContent = fmtClock(run.clockRemaining);
      clockEl.classList.toggle('low', run.clockRemaining <= 30);
      stageEl.textContent = run.stageTitle;
      scoreEl.textContent = `${run.score.toLocaleString()} PTS · ${run.totalKills} KILLS`;

      // Boss HP Banner when Boss is awakened!
      const boss = run.enemies.find((e) => e.id === run.bossId && e.hp > 0 && e.awakened);
      if (boss) {
        bossBar.style.display = 'block';
        bossNameEl.textContent =
          boss.cyanShieldHp > 0 ? `${boss.name} · HARPOON CYAN SHIELD!` : boss.name;
        bossHpEl.textContent = `${Math.ceil(boss.hp)}/${boss.maxHp}`;
        bossFillEl.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100).toFixed(1)}%`;
      } else {
        bossBar.style.display = 'none';
      }

      if (run.warGodTimer > 0 && !boss) {
        wargodEl.style.display = 'flex';
        wargodTextEl.textContent = run.warGodLine;
      } else {
        wargodEl.style.display = 'none';
      }

      const rc = rankColor(run.frenzyRank);
      rankEl.textContent = run.frenzyRank === 'WAAAGH' ? 'WAAAGH!!' : run.frenzyRank;
      rankEl.style.color = rc;
      comboBox.style.borderColor = rc;
      chainEl.textContent = `${run.comboCount} CHAIN`;
      comboFillEl.style.width = `${Math.min(100, (run.comboTimer / run.comboMaxTimer) * 100).toFixed(1)}%`;

      const b = run.berserker;
      btnLeap.className = `ch-ab ${
        b.leapResetFlash > 0 ? 'reset-flash' : b.leapCd <= 0 ? 'ready' : 'cd'
      }`;
      stLeap.textContent =
        b.leapResetFlash > 0 ? 'RESET!' : b.leapCd <= 0 ? 'RDY' : `${b.leapCd.toFixed(1)}s`;

      btnHarpoon.className = `ch-ab ${b.harpoonCd <= 0 ? 'ready' : 'cd'}`;
      stHarpoon.textContent = b.harpoonCd <= 0 ? 'RDY' : `${b.harpoonCd.toFixed(1)}s`;

      btnSpin.className = `ch-ab ${b.spinTimer > 0 ? 'reset-flash' : b.spinCd <= 0 ? 'ready' : 'cd'}`;
      stSpin.textContent =
        b.spinTimer > 0
          ? `${b.spinTimer.toFixed(1)}s`
          : b.spinCd <= 0
            ? 'RDY'
            : `${b.spinCd.toFixed(1)}s`;

      // Cuphead-Style 5-Rage-Skull Meter & Smart R Button (EX Wave -> GOD-BERSERK -> Meteor Finisher!)
      const skulls = getRageSkulls(b);
      const isGod = b.godBerserkTimer > 0;
      const isMaxRage = b.rageEnergy >= MAX_RAGE_ENERGY;
      rageRack.className = `ch-rage-rack ${isGod || isMaxRage ? 'god' : ''}`;
      if (isGod) {
        rageLbl.textContent = `GOD-BERSERK ${b.godBerserkTimer.toFixed(1)}s`;
        skullsWrap.style.display = 'none';
        godBar.style.display = 'block';
        godFill.style.width = `${Math.max(0, (b.godBerserkTimer / b.godBerserkDuration) * 100).toFixed(1)}%`;
        btnRage.className = 'ch-ab ult-ready';
        nmRage.innerHTML = 'METEOR<br/>FINISH';
        stRage.textContent = 'DROP!';
      } else {
        rageLbl.textContent = isMaxRage ? '5/5 GOD-BERSERK!' : `RAGE ${skulls}/5`;
        skullsWrap.style.display = 'flex';
        godBar.style.display = 'none';
        for (let i = 0; i < skullEls.length; i++) {
          const el = skullEls[i];
          if (!el) continue;
          const fillPct = Math.max(0, Math.min(100, b.rageEnergy - i * SKULL_COST));
          const fillDiv = el.querySelector<HTMLDivElement>('.fill');
          if (fillDiv) fillDiv.style.height = `${fillPct.toFixed(0)}%`;
          const isFull = fillPct >= 100;
          el.className = `ch-skull ${isFull ? 'full' : ''} ${isMaxRage ? 'blazing' : ''}`;
        }
        if (isMaxRage) {
          btnRage.className = 'ch-ab ult-ready';
          nmRage.innerHTML = 'GOD<br/>BERSERK';
          stRage.textContent = '5/5 GO!';
        } else if (skulls >= 1) {
          btnRage.className = 'ch-ab ready';
          nmRage.innerHTML = 'EX<br/>WAVE';
          stRage.textContent = `${skulls} SKL`;
        } else {
          btnRage.className = 'ch-ab cd';
          nmRage.innerHTML = 'EX<br/>WAVE';
          stRage.textContent = `${Math.floor(b.rageEnergy)}%`;
        }
      }

      const mutKey = b.mutations.join(',');
      if (mutsEl.dataset['key'] !== mutKey) {
        mutsEl.dataset['key'] = mutKey;
        mutsEl.innerHTML = b.mutations
          .map((m) => `<span class="ch-mut-pill">★ ${ALTAR_MUTATION_INFO[m].shortName}</span>`)
          .join('');
      }
    },
    destroy(): void {
      wrap.remove();
    },
  };
}
