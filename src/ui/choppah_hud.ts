/**
 * Heavy Metal (1981) Arcade HUD & Title/Result Overlays for GET TO DA CHOPPAH —
 * Zero-Steering, 0.5-APM Cuphead Timed Auto-Runner Edition.
 *
 * Built symmetrically for effortless one-hand mobile AND desktop play:
 * - Full-bleed Title Splash (`choppah_splash.png`) + 3 Handcrafted Forts + Endless Runner!
 * - Live Top Bar spotlighting **`HITS TAKEN`** (`0 HITS` emerald green -> crimson on miss!),
 *   Distance (`142m`), Score, Streak & Frenzy Rank (`C -> WAAAGH!!`), and Mute toggle.
 * - Chunky Segmented Pacing-Boss Armor Bar + Live Counter Hint.
 * - Centered Bottom **5-Rage-Skull Rack** + **4 Big Color-Coded Counter Buttons**:
 *   1. PINK: CHOPPA / PARRY (`Q / 1`)
 *   2. ORANGE: LEAP KRUMP (`W / 2 / Space`)
 *   3. CYAN: KLAW HARPOON (`E / 3`)
 *   4. EMERALD: EX WAVE / 5/5 GOD-BERSERK (`R / 4 / Shift`)
 * - Stage Clear Overlay spotlighting `HITS TAKEN`, Final Rank, Perfect Counters, Whiffs & 5 Death Modes!
 */
import { getRageSkulls, MAX_RAGE_ENERGY, SKULL_COST } from '../game/choppah_sim';
import { ALTAR_MUTATION_INFO, CHOPPAH_STAGES } from '../game/choppah_stages';
import type {
  ChoppahRunState,
  ChoppahStageIndex,
  CounterButton,
  FrenzyRank,
} from '../game/choppah_types';

export interface ChoppahHudCallbacks {
  getRun(): ChoppahRunState;
  isMuted(): boolean;
  onSelectStage(stageIndex: ChoppahStageIndex): void;
  onStartStage(stageIndex?: ChoppahStageIndex): void;
  onNextStage(): void;
  onBackToTitle(): void;
  onToggleMute(): void;
  onPressButton(button: CounterButton): void;
}

export interface ChoppahHudController {
  sync(): void;
  destroy(): void;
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
  const existing = document.getElementById(STYLE_ID);
  if (existing) existing.remove();
  const st = document.createElement('style');
  st.id = STYLE_ID;
  st.textContent = `
    .ch-hud { position: fixed; inset: 0; pointer-events: none; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #f8fafc; z-index: 20; }
    .ch-hud button { pointer-events: auto; cursor: pointer; font-family: inherit; border-radius: 0; }
    .ch-top { position: fixed; top: max(6px, env(safe-area-inset-top)); left: 8px; right: 8px; display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
    .ch-bar { background: rgba(10, 9, 16, 0.92); border: 2px solid #ca8a04; padding: 6px 10px; box-shadow: 0 3px 0 #000; display: flex; align-items: center; gap: 10px; }
    .ch-hits { font-size: 16px; font-weight: 900; letter-spacing: 0.05em; padding: 3px 8px; border: 2px solid #4ade80; background: #0f291a; color: #4ade80; text-shadow: 1px 1px 0 #000; white-space: nowrap; }
    .ch-hits.damaged { border-color: #ef4444; background: #3b0a0a; color: #fca5a5; }
    .ch-hits.flash { animation: chPulse 0.28s infinite alternate; }
    .ch-stage { font-size: 11px; font-weight: 900; color: #facc15; text-transform: uppercase; }
    .ch-score { font-size: 12px; font-weight: 900; color: #cbd5e1; }
    .ch-right-top { display: flex; align-items: flex-start; gap: 6px; }
    .ch-mute { background: #181825; color: #facc15; border: 2px solid #ca8a04; padding: 5px 9px; font-size: 11px; font-weight: 900; }
    .ch-boss-bar { position: fixed; top: max(6px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); width: min(56vw, 430px); background: rgba(12, 8, 16, 0.94); border: 2px solid #ef4444; padding: 5px 9px; box-shadow: 0 3px 0 #000; }
    .ch-boss-name { font-size: 11px; font-weight: 900; color: #fca5a5; display: flex; justify-content: space-between; gap: 6px; margin-bottom: 4px; }
    .ch-boss-segs { display: flex; gap: 4px; height: 11px; }
    .ch-boss-seg { flex: 1; background: #1f2937; border: 1px solid #000; }
    .ch-boss-seg.on { background: linear-gradient(180deg, #f97316, #dc2626); box-shadow: 0 0 6px rgba(249, 115, 22, 0.55); }
    .ch-wargod { position: fixed; top: 58px; left: 10px; max-width: min(72vw, 420px); background: rgba(12, 10, 18, 0.92); border: 2px solid #4ade80; padding: 5px 9px; font-size: 11px; font-weight: 900; color: #dcfce7; display: flex; align-items: center; gap: 8px; box-shadow: 0 3px 0 #000; }
    .ch-wargod img { width: 30px; height: 30px; image-rendering: pixelated; border: 1px solid #4ade80; }
    .ch-combo { position: fixed; top: 56px; right: 10px; text-align: right; background: rgba(10, 9, 16, 0.9); border: 2px solid #facc15; padding: 5px 11px; min-width: 108px; box-shadow: 0 3px 0 #000; }
    .ch-rank-big { font-size: 24px; font-weight: 900; line-height: 1; text-shadow: 2px 2px 0 #000; letter-spacing: 0.04em; }
    .ch-chain-num { font-size: 12px; font-weight: 900; color: #fef08a; margin-top: 2px; }
    .ch-muts { position: fixed; bottom: 136px; left: 10px; display: flex; flex-wrap: wrap; gap: 4px; max-width: 55vw; }
    .ch-mut-pill { background: rgba(10, 16, 12, 0.9); border: 1.5px solid #4ade80; color: #4ade80; font-size: 10px; font-weight: 900; padding: 2px 6px; }
    .ch-rage-rack { position: fixed; bottom: calc(max(10px, env(safe-area-inset-bottom)) + 86px); left: 50%; transform: translateX(-50%); background: rgba(10, 8, 16, 0.92); border: 2px solid #ca8a04; padding: 4px 10px; display: flex; align-items: center; gap: 7px; box-shadow: 0 3px 0 #000; }
    .ch-rage-rack.god { border-color: #4ade80; box-shadow: 0 0 18px rgba(74, 222, 128, 0.75), 0 3px 0 #000; background: #0f291a; }
    .ch-rage-lbl { font-size: 10px; font-weight: 900; color: #facc15; letter-spacing: 0.06em; white-space: nowrap; }
    .ch-skulls { display: flex; align-items: center; gap: 4px; }
    .ch-skull { position: relative; width: 26px; height: 26px; background: #181422; border: 1.5px solid #334155; overflow: hidden; display: flex; align-items: center; justify-content: center; }
    .ch-skull .fill { position: absolute; bottom: 0; left: 0; right: 0; background: rgba(74, 222, 128, 0.35); }
    .ch-skull img { width: 24px; height: 24px; image-rendering: pixelated; position: relative; z-index: 1; opacity: 0.28; filter: grayscale(1); }
    .ch-skull.full { border-color: #4ade80; box-shadow: 0 0 8px rgba(74, 222, 128, 0.65); }
    .ch-skull.full img { opacity: 1; filter: none; }
    .ch-skull.blazing { border-color: #fef08a; animation: chPulse 0.4s infinite alternate; }
    .ch-god-bar { width: 155px; height: 14px; background: #1e293b; border: 1.5px solid #4ade80; overflow: hidden; }
    .ch-god-fill { height: 100%; background: linear-gradient(90deg, #4ade80, #facc15); }
    .ch-dock { position: fixed; bottom: max(10px, env(safe-area-inset-bottom)); left: 50%; transform: translateX(-50%); display: grid; grid-template-columns: repeat(4, minmax(82px, 108px)); gap: 8px; pointer-events: none; }
    .ch-ab { position: relative; height: 74px; background: linear-gradient(180deg, #1f1b2e 0%, #0c0a14 100%); border: 3px solid #475569; color: #f8fafc; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; padding: 4px; box-shadow: 0 4px 0 #000; transition: transform 0.07s ease, box-shadow 0.07s ease; }
    .ch-ab:active { transform: translateY(2px); }
    .ch-ab .k { position: absolute; top: 3px; left: 5px; font-size: 10px; font-weight: 900; opacity: 0.9; }
    .ch-ab .nm { font-size: 11px; font-weight: 900; text-align: center; line-height: 1.1; }
    .ch-ab .st { font-size: 10px; font-weight: 900; letter-spacing: 0.04em; }
    .ch-ab.pink { border-color: #db2777; }
    .ch-ab.pink .k, .ch-ab.pink .st { color: #f472b6; }
    .ch-ab.orange { border-color: #ea580c; }
    .ch-ab.orange .k, .ch-ab.orange .st { color: #fb923c; }
    .ch-ab.cyan { border-color: #0284c7; }
    .ch-ab.cyan .k, .ch-ab.cyan .st { color: #38bdf8; }
    .ch-ab.emerald { border-color: #16a34a; }
    .ch-ab.emerald .k, .ch-ab.emerald .st { color: #4ade80; }
    .ch-ab.primed { filter: brightness(1.18); }
    .ch-ab.sweet.pink { background: linear-gradient(180deg, #831843 0%, #3b0726 100%); border-color: #f472b6; box-shadow: 0 0 22px #f472b6, 0 4px 0 #000; transform: scale(1.06); }
    .ch-ab.sweet.orange { background: linear-gradient(180deg, #9a3412 0%, #431407 100%); border-color: #fb923c; box-shadow: 0 0 22px #fb923c, 0 4px 0 #000; transform: scale(1.06); }
    .ch-ab.sweet.cyan { background: linear-gradient(180deg, #075985 0%, #082f49 100%); border-color: #38bdf8; box-shadow: 0 0 22px #38bdf8, 0 4px 0 #000; transform: scale(1.06); }
    .ch-ab.ult-ready { background: linear-gradient(180deg, #14532d 0%, #052e16 100%); border-color: #fef08a; box-shadow: 0 0 20px #4ade80, 0 4px 0 #000; animation: chPulse 0.45s infinite alternate; }
    .ch-ab.whiffed { opacity: 0.45; filter: grayscale(0.8); border-color: #475569; }
    .ch-ab.cd { opacity: 0.55; border-color: #334155; }
    .ch-overlay { position: fixed; inset: 0; pointer-events: auto; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 14px; background: radial-gradient(circle at center, rgba(16, 10, 24, 0.72), rgba(5, 4, 10, 0.94)); overflow-y: auto; }
    .ch-splash-bg { position: fixed; inset: 0; width: 100%; height: 100%; object-fit: cover; image-rendering: pixelated; opacity: 0.42; z-index: -1; }
    .ch-card { width: min(94vw, 580px); background: rgba(10, 8, 18, 0.93); border: 3px solid #facc15; box-shadow: 0 0 28px rgba(249, 115, 22, 0.35), 0 6px 0 #000; padding: 16px 18px; text-align: center; }
    .ch-title { font-size: clamp(24px, 5.8vw, 42px); font-weight: 900; letter-spacing: 0.05em; color: #facc15; text-shadow: 3px 3px 0 #991b1b, 5px 5px 0 #000; margin: 0 0 4px; line-height: 1.05; }
    .ch-sub { font-size: 11.5px; font-weight: 800; color: #4ade80; letter-spacing: 0.08em; margin-bottom: 12px; text-transform: uppercase; }
    .ch-stage-list { display: flex; flex-direction: column; gap: 6px; margin-bottom: 12px; text-align: left; }
    .ch-stage-btn { background: #141221; border: 2px solid #334155; color: #e2e8f0; padding: 8px 11px; display: flex; flex-direction: column; gap: 2px; }
    .ch-stage-btn.active { border-color: #4ade80; background: #13251b; box-shadow: inset 3px 0 0 #4ade80; }
    .ch-stage-btn.endless .t { color: #f472b6; }
    .ch-stage-btn .t { font-size: 13px; font-weight: 900; color: #facc15; }
    .ch-stage-btn .s { font-size: 10.5px; color: #cbd5e1; }
    .ch-go { width: 100%; padding: 12px; font-size: 17px; font-weight: 900; letter-spacing: 0.08em; color: #05070a; background: linear-gradient(180deg, #4ade80 0%, #16a34a 100%); border: 3px solid #fef08a; box-shadow: 0 4px 0 #000; }
    .ch-controls-hint { margin-top: 10px; font-size: 10.5px; color: #cbd5e1; line-height: 1.48; }
    .ch-hits-hero { margin: 8px 0 10px; padding: 9px 12px; border: 2px solid #4ade80; background: #0f291a; color: #4ade80; font-size: 18px; font-weight: 900; letter-spacing: 0.05em; }
    .ch-hits-hero.took { border-color: #f97316; background: #2d1208; color: #fdba74; }
    .ch-stats-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin: 10px 0; text-align: left; }
    .ch-stat { background: #141221; border: 1.5px solid #334155; padding: 7px 10px; }
    .ch-stat .l { font-size: 10px; color: #94a3b8; font-weight: 800; }
    .ch-stat .v { font-size: 16px; color: #facc15; font-weight: 900; }
    .ch-deaths { display: flex; flex-wrap: wrap; justify-content: center; gap: 5px; margin: 7px 0 12px; font-size: 10.5px; font-weight: 900; }
    .ch-deaths span { background: #181422; border: 1.5px solid #475569; padding: 3px 7px; }
    .ch-row-btns { display: flex; gap: 8px; }
    .ch-sec-btn { flex: 1; padding: 11px; font-size: 13px; font-weight: 900; background: #1e293b; color: #f8fafc; border: 2px solid #94a3b8; }
    @keyframes chPulse { from { transform: scale(1); } to { transform: scale(1.06); } }
    @media (max-width: 640px) {
      .ch-dock { width: calc(100vw - 14px); grid-template-columns: repeat(4, 1fr); gap: 5px; }
      .ch-ab { height: 68px; padding: 3px; }
      .ch-ab .k { font-size: 9px; }
      .ch-ab .nm { font-size: 10px; }
      .ch-ab .st { font-size: 9px; }
      .ch-rage-rack { bottom: calc(max(10px, env(safe-area-inset-bottom)) + 78px); padding: 3px 8px; gap: 5px; }
      .ch-skull { width: 22px; height: 22px; }
      .ch-skull img { width: 20px; height: 20px; }
      .ch-hits { font-size: 13px; padding: 2px 6px; }
      .ch-stage { font-size: 9.5px; }
      .ch-score { font-size: 10.5px; }
      .ch-wargod { top: 56px; max-width: calc(100vw - 126px); font-size: 9.5px; padding: 4px 6px; }
      .ch-wargod img { width: 24px; height: 24px; }
      .ch-boss-bar { top: 56px; width: min(94vw, 355px); }
      .ch-combo { top: 54px; min-width: 92px; padding: 4px 8px; }
      .ch-rank-big { font-size: 18px; }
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

  const live = document.createElement('div');
  live.innerHTML = `
    <div class="ch-top">
      <div class="ch-bar">
        <div class="ch-hits" data-role="hits">0 HITS</div>
        <div>
          <div class="ch-stage" data-role="stage">STAGE 1</div>
          <div class="ch-score" data-role="score">0m · 0 PTS</div>
        </div>
      </div>
      <div class="ch-right-top">
        <button class="ch-mute" data-role="mute">SFX ON</button>
      </div>
    </div>
    <div class="ch-boss-bar" data-role="boss-bar" style="display:none">
      <div class="ch-boss-name"><span data-role="boss-name">BOSS</span><span data-role="boss-hp">5/5 BARS</span></div>
      <div class="ch-boss-segs" data-role="boss-segs"></div>
    </div>
    <div class="ch-wargod" data-role="wargod" style="display:none">
      <img src="./art/crusade/portrait_wargod.png" alt="War-God" />
      <span data-role="wargod-text"></span>
    </div>
    <div class="ch-combo" data-role="combo-box">
      <div class="ch-rank-big" data-role="rank">C</div>
      <div class="ch-chain-num" data-role="streak">0 STREAK</div>
    </div>
    <div class="ch-muts" data-role="muts"></div>
    <div class="ch-rage-rack" data-role="rage-rack">
      <span class="ch-rage-lbl" data-role="rage-lbl">RAGE 1/5</span>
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
      <button class="ch-ab pink" data-role="btn-choppa"><span class="k">Q / 1</span><span class="nm">CHOPPA<br/>PARRY</span><span class="st" data-role="st-choppa">PINK</span></button>
      <button class="ch-ab orange" data-role="btn-leap"><span class="k">W / 2</span><span class="nm">LEAP<br/>KRUMP</span><span class="st" data-role="st-leap">ORANGE</span></button>
      <button class="ch-ab cyan" data-role="btn-harpoon"><span class="k">E / 3</span><span class="nm">KLAW<br/>HARPOON</span><span class="st" data-role="st-harpoon">CYAN</span></button>
      <button class="ch-ab emerald" data-role="btn-rage"><span class="k">R / 4</span><span class="nm" data-role="nm-rage">EX<br/>WAVE</span><span class="st" data-role="st-rage">1 SKL</span></button>
    </div>
  `;

  const overlay = document.createElement('div');
  overlay.className = 'ch-overlay';
  overlay.style.display = 'none';

  wrap.appendChild(live);
  wrap.appendChild(overlay);

  const q = <T extends HTMLElement>(role: string): T =>
    live.querySelector(`[data-role="${role}"]`) as T;
  const hitsEl = q<HTMLDivElement>('hits');
  const stageEl = q<HTMLDivElement>('stage');
  const scoreEl = q<HTMLDivElement>('score');
  const muteBtn = q<HTMLButtonElement>('mute');
  const bossBar = q<HTMLDivElement>('boss-bar');
  const bossNameEl = q<HTMLSpanElement>('boss-name');
  const bossHpEl = q<HTMLSpanElement>('boss-hp');
  const bossSegsEl = q<HTMLDivElement>('boss-segs');
  const wargodEl = q<HTMLDivElement>('wargod');
  const wargodTextEl = q<HTMLSpanElement>('wargod-text');
  const comboBox = q<HTMLDivElement>('combo-box');
  const rankEl = q<HTMLDivElement>('rank');
  const streakEl = q<HTMLDivElement>('streak');
  const mutsEl = q<HTMLDivElement>('muts');
  const rageRack = q<HTMLDivElement>('rage-rack');
  const rageLbl = q<HTMLSpanElement>('rage-lbl');
  const skullsWrap = q<HTMLDivElement>('skulls');
  const skullEls = Array.from(skullsWrap.querySelectorAll<HTMLDivElement>('[data-skull]'));
  const godBar = q<HTMLDivElement>('god-bar');
  const godFill = q<HTMLDivElement>('god-fill');
  const btnChoppa = q<HTMLButtonElement>('btn-choppa');
  const btnLeap = q<HTMLButtonElement>('btn-leap');
  const btnHarpoon = q<HTMLButtonElement>('btn-harpoon');
  const btnRage = q<HTMLButtonElement>('btn-rage');
  const stChoppa = q<HTMLSpanElement>('st-choppa');
  const stLeap = q<HTMLSpanElement>('st-leap');
  const stHarpoon = q<HTMLSpanElement>('st-harpoon');
  const nmRage = q<HTMLSpanElement>('nm-rage');
  const stRage = q<HTMLSpanElement>('st-rage');

  muteBtn.addEventListener('click', cb.onToggleMute);
  btnChoppa.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    cb.onPressButton('choppa');
  });
  btnLeap.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    cb.onPressButton('leap');
  });
  btnHarpoon.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    cb.onPressButton('harpoon');
  });
  btnRage.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    cb.onPressButton('rage');
  });

  const renderTitleOverlay = (run: ChoppahRunState): void => {
    overlay.style.display = 'flex';
    overlay.innerHTML = `
      <img class="ch-splash-bg" src="./art/choppah/choppah_splash.png" alt="" />
      <div class="ch-card">
        <h1 class="ch-title">GET TO DA CHOPPAH</h1>
        <div class="ch-sub">ZERO-STEERING · 0.5-APM HEAVY METAL TIMED AUTO-RUNNER</div>
        <div class="ch-stage-list">
          ${CHOPPAH_STAGES.map(
            (s) => `
            <button class="ch-stage-btn ${s.isEndless ? 'endless' : ''} ${run.stageIndex === s.index ? 'active' : ''}" data-stage="${s.index}">
              <span class="t">${s.title}</span>
              <span class="s">${s.subtitle}</span>
            </button>`,
          ).join('')}
        </div>
        <button class="ch-go" data-action="launch">CHARGE DA HIGHWAY!!</button>
        <div class="ch-controls-hint">
          <b>NO STEERING — WAIT FOR DA STRIKE ZONE &amp; TIME DA RIGHT COLOR!</b><br/>
          <span style="color:#f472b6"><b>[Q/1] PINK:</b> CHOPPA / PARRY</span> ·
          <span style="color:#fb923c"><b>[W/2/Space] ORANGE:</b> LEAP KRUMP</span> ·
          <span style="color:#38bdf8"><b>[E/3] CYAN:</b> KLAW HARPOON</span><br/>
          <span style="color:#4ade80"><b>[R/4/Shift] RAGE:</b> 1–4 Skulls = EX Wave · <b>5/5 = WAAAGH!! GOD-BERSERK!!</b></span>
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
    const hasNext = run.stageIndex < 2;
    const rc = rankColor(run.finalRank);
    const untouchable = run.hitsTaken === 0;
    overlay.innerHTML = `
      <img class="ch-splash-bg" src="./art/choppah/choppah_splash.png" alt="" />
      <div class="ch-card">
        <h1 class="ch-title" style="color:#4ade80">CHOPPAH BOARDED!!</h1>
        <div class="ch-sub" style="color:${rc};font-size:20px;margin-bottom:6px">FINAL RANK: ${
          run.finalRank === 'WAAAGH' ? 'WAAAGH!!' : `${run.finalRank}-RANK`
        }</div>
        <div class="ch-hits-hero ${untouchable ? '' : 'took'}">
          ${untouchable ? '★ 0 HITS TAKEN — UNTOUCHABLE WAAAGH!! ★' : `HITS TAKEN: ${run.hitsTaken} (MISTIMED COUNTERS)`}
        </div>
        <div class="ch-stats-grid">
          <div class="ch-stat"><div class="l">CARNAGE SCORE</div><div class="v">${run.score.toLocaleString()}</div></div>
          <div class="ch-stat"><div class="l">PERFECT COUNTERS</div><div class="v">${run.perfectCounters} (x${run.bestStreak} MAX)</div></div>
          <div class="ch-stat"><div class="l">TOTAL KILLS</div><div class="v">${run.totalKills}</div></div>
          <div class="ch-stat"><div class="l">WHIFFED PRESSES</div><div class="v">${run.whiffCount}</div></div>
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
            hasNext
              ? `<button class="ch-go" style="flex:1.4" data-action="next">NEXT FORT →</button>`
              : `<button class="ch-go" style="flex:1.4" data-action="endless">∞ ENDLESS WAAAGH!</button>`
          }
          <button class="ch-sec-btn" data-action="retry">RETRY</button>
          <button class="ch-sec-btn" data-action="title">STAGES</button>
        </div>
      </div>
    `;
    overlay.querySelector('[data-action="next"]')?.addEventListener('click', cb.onNextStage);
    overlay
      .querySelector('[data-action="endless"]')
      ?.addEventListener('click', () => cb.onStartStage(3));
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

      const b = run.berserker;

      // Primary Mastery Stat: HITS TAKEN
      hitsEl.textContent =
        run.hitsTaken === 0
          ? '0 HITS ★'
          : `${run.hitsTaken} ${run.hitsTaken === 1 ? 'HIT' : 'HITS'}`;
      hitsEl.className = `ch-hits ${run.hitsTaken > 0 ? 'damaged' : ''} ${b.armorCrackTimer > 0 ? 'flash' : ''}`;
      stageEl.textContent = run.isEndless
        ? `∞ ENDLESS · WAVE ${run.endlessChunksCleared + 1}`
        : run.stageTitle;
      scoreEl.textContent = `${Math.floor(run.distanceMeters)}m · ${run.score.toLocaleString()} PTS · ${run.totalKills} KILLS`;

      // Pacing Boss Chunky Segmented Armor Bar
      if (run.boss) {
        const boss = run.boss;
        bossBar.style.display = 'block';
        const cue =
          boss.phase === 'staggered'
            ? 'STAGGERED!'
            : boss.phase === 'pacing'
              ? 'WATCH TELEGRAPH'
              : boss.attackKind === 'pink_orb'
                ? 'PARRY PINK [Q]!'
                : boss.attackKind === 'orange_wave'
                  ? 'LEAP ORANGE [W]!'
                  : 'HARPOON CYAN [E]!';
        bossNameEl.textContent = `${boss.name} · ${cue}`;
        bossHpEl.textContent = `${boss.hp}/${boss.maxHp} BARS`;
        const segKey = `${boss.hp}/${boss.maxHp}`;
        if (bossSegsEl.dataset['seg'] !== segKey) {
          bossSegsEl.dataset['seg'] = segKey;
          bossSegsEl.innerHTML = Array.from(
            { length: boss.maxHp },
            (_, i) => `<div class="ch-boss-seg ${i < boss.hp ? 'on' : ''}"></div>`,
          ).join('');
        }
      } else {
        bossBar.style.display = 'none';
      }

      if (run.warGodTimer > 0 && !run.boss) {
        wargodEl.style.display = 'flex';
        wargodTextEl.textContent = run.warGodLine;
      } else {
        wargodEl.style.display = 'none';
      }

      const rc = rankColor(run.frenzyRank);
      rankEl.textContent = run.frenzyRank === 'WAAAGH' ? 'WAAAGH!!' : run.frenzyRank;
      rankEl.style.color = rc;
      comboBox.style.borderColor = rc;
      streakEl.textContent = `x${run.streak} STREAK`;

      // 3 Color-Coded Counter Buttons with Sweet-Spot Glow & Anti-Spam Whiff Feedback
      const whiffing = b.whiffTimer > 0;
      const isGod = b.godBerserkTimer > 0;
      const syncCounterBtn = (
        el: HTMLButtonElement,
        stEl: HTMLSpanElement,
        btnId: 'choppa' | 'leap' | 'harpoon',
        colorCls: 'pink' | 'orange' | 'cyan',
        baseLabel: string,
      ): void => {
        const isTarget = run.activePromptButton === btnId && !isGod;
        const isSweet = isTarget && run.activePromptInSweetSpot && !whiffing;
        el.className = `ch-ab ${colorCls} ${whiffing ? 'whiffed' : isSweet ? 'sweet' : isTarget ? 'primed' : ''}`;
        stEl.textContent = whiffing
          ? `WHIFF ${b.whiffTimer.toFixed(1)}s`
          : isSweet
            ? 'NOW!!'
            : isTarget
              ? 'READY...'
              : baseLabel;
      };
      syncCounterBtn(btnChoppa, stChoppa, 'choppa', 'pink', 'PINK');
      syncCounterBtn(btnLeap, stLeap, 'leap', 'orange', 'ORANGE');
      syncCounterBtn(btnHarpoon, stHarpoon, 'harpoon', 'cyan', 'CYAN');

      // 5-Rage-Skull Rack & 4th Button (EX Wave / 5/5 GOD-BERSERK!)
      const skulls = getRageSkulls(b);
      const isMaxRage = b.rageEnergy >= MAX_RAGE_ENERGY;
      rageRack.className = `ch-rage-rack ${isGod || isMaxRage ? 'god' : ''}`;
      if (isGod) {
        rageLbl.textContent = `GOD-BERSERK ${b.godBerserkTimer.toFixed(1)}s`;
        skullsWrap.style.display = 'none';
        godBar.style.display = 'block';
        godFill.style.width = `${Math.max(0, (b.godBerserkTimer / b.godBerserkDuration) * 100).toFixed(1)}%`;
        btnRage.className = 'ch-ab emerald ult-ready';
        nmRage.innerHTML = 'GOD<br/>SMASH!';
        stRage.textContent = 'AUTO!';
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
          btnRage.className = 'ch-ab emerald ult-ready';
          nmRage.innerHTML = 'GOD<br/>BERSERK';
          stRage.textContent = '5/5 GO!';
        } else if (skulls >= 1) {
          btnRage.className = 'ch-ab emerald primed';
          nmRage.innerHTML = 'EX<br/>WAVE';
          stRage.textContent = `${skulls} SKL`;
        } else {
          btnRage.className = 'ch-ab emerald cd';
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
