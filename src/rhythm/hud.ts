/**
 * 375px-safe Portrait HUD & Modal Flows for Space Orc Rhythm Commander:
 * - Top telemetry bar (Morale, Heat, Stage/BPM, Scrap, 4-pip beat bar, Assist/Cal/Mute/OPS toggles)
 * - Auto-Recalibration rolling offset prompt pill
 * - Bottom 2-Beat-Button thumb deck (STRIKE + GUARD/HOLD) + glowing Overdrive Rok-Drop bar
 * - Zero-thrash modal views: Commander Draft, Lull Boon Pick (+ Early Cash Out),
 *   Calibration Tap Screen, Victory/Defeat Summary, and War-Camp Unlock Tree.
 */
import { getCommanderArchetype, listWarCampUpgrades, type MetaUpgradeId } from './meta';
import { getUpcomingGuardCue } from './sim';
import type { MetaSaveState, RhythmRunState } from './types';

export interface RhythmHudCallbacks {
  getRun(): RhythmRunState;
  getMeta(): MetaSaveState;
  getCalibrationSamples(): readonly number[];
  onStrike(): void;
  onGuardChange(held: boolean): void;
  onOverdrive(): void;
  onSelectCommander(index: number): void;
  onRerollCommanders(): void;
  onSelectDifficultyTier(tier: number): void;
  onPickLullBoon(index: number): void;
  onCashOut(): void;
  onStartNewRun(): void;
  onOpenWarCamp(): void;
  onCloseWarCamp(): void;
  onBuyUpgrade(id: MetaUpgradeId): void;
  onToggleAssist(): void;
  onToggleMute(): void;
  onOpenCalibration(): void;
  onCloseCalibration(): void;
  onCalibrationTap(): void;
  onAdjustCalibrationMs(delta: number): void;
  onApplyAutoCalibration(): void;
  onExitToMissions(): void;
}

export interface RhythmHudController {
  sync(): void;
  destroy(): void;
}

const STYLE_ID = 'rhythm-hud-style';

function ensureRhythmStyles(): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .rh-wrap {
      position: fixed; inset: 0; pointer-events: none;
      display: flex; flex-direction: column; align-items: center;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      color: #f1f5f9; z-index: 30;
    }
    .rh-col {
      width: 100%; max-width: 460px; height: 100%;
      display: flex; flex-direction: column; justify-content: space-between;
      padding: 6px 8px calc(8px + env(safe-area-inset-bottom, 0px));
      box-sizing: border-box;
    }
    .rh-top {
      pointer-events: auto;
      background: rgba(12, 16, 22, 0.88);
      border: 1px solid rgba(148, 163, 184, 0.28);
      border-radius: 8px;
      padding: 6px 8px;
      display: flex; flex-direction: column; gap: 5px;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.55);
    }
    .rh-row {
      display: flex; align-items: center; justify-content: space-between; gap: 4px;
      flex-wrap: nowrap; min-width: 0;
    }
    .rh-pill {
      font-size: 11px; font-weight: 800; letter-spacing: 0.02em;
      padding: 3px 6px; border-radius: 5px;
      background: rgba(30, 41, 59, 0.9); border: 1px solid rgba(148, 163, 184, 0.3);
      white-space: nowrap; color: #e2e8f0;
    }
    .rh-btn-sm {
      pointer-events: auto; cursor: pointer;
      font: 800 10px/1 ui-monospace, monospace;
      padding: 5px 6px; border-radius: 5px;
      background: #1e293b; color: #e2e8f0;
      border: 1px solid rgba(148, 163, 184, 0.38);
      white-space: nowrap;
    }
    .rh-btn-sm.on { background: #14532d; border-color: #4ade80; color: #bbf7d0; }
    .rh-btn-sm.warn { background: #7c2d12; border-color: #fb923c; color: #fed7aa; }
    .rh-bars { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
    .rh-meter {
      background: #0f172a; border: 1px solid rgba(148, 163, 184, 0.3);
      border-radius: 5px; height: 15px; position: relative; overflow: hidden;
    }
    .rh-meter-fill { height: 100%; width: 50%; transition: width 0.08s linear; }
    .rh-meter-fill.morale { background: linear-gradient(90deg, #dc2626, #22c55e); }
    .rh-meter-fill.heat { background: linear-gradient(90deg, #d97706, #facc15); }
    .rh-meter-fill.boss { background: linear-gradient(90deg, #7e22ce, #ef4444); }
    .rh-meter-lbl {
      position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
      font-size: 10px; font-weight: 800; text-shadow: 0 1px 2px #000;
    }
    .rh-pips { display: flex; gap: 5px; align-items: center; }
    .rh-pip {
      width: 10px; height: 10px; border-radius: 99px;
      background: #334155; border: 1px solid #64748b;
    }
    .rh-pip.active { background: #facc15; border-color: #fef08a; box-shadow: 0 0 8px #facc15; }
    .rh-pip.downbeat.active { background: #f97316; border-color: #fed7aa; }
    .rh-banner {
      margin-top: 6px; padding: 6px 10px; border-radius: 6px;
      text-align: center; font-size: 12px; font-weight: 800;
      background: rgba(15, 23, 42, 0.92); border: 1px solid #facc15; color: #fef08a;
    }
    .rh-banner.warn { border-color: #f87171; color: #fecaca; }
    .rh-banner.good { border-color: #4ade80; color: #bbf7d0; }
    .rh-banner.hidden, .rh-nudge.hidden, .rh-modal.hidden { display: none; }
    .rh-nudge {
      pointer-events: auto; margin-top: 5px;
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 5px 8px; border-radius: 6px;
      background: rgba(30, 58, 138, 0.92); border: 1px solid #60a5fa;
      font-size: 11px; font-weight: 700;
    }
    .rh-deck {
      pointer-events: auto;
      display: flex; flex-direction: column; gap: 7px;
      padding-bottom: 2px;
    }
    .rh-overdrive {
      width: 100%; padding: 9px 10px; border-radius: 8px; cursor: pointer;
      font: 900 13px/1 ui-monospace, monospace; letter-spacing: 0.04em;
      background: #1e293b; color: #94a3b8; border: 1px solid #475569;
    }
    .rh-overdrive.ready {
      background: linear-gradient(90deg, #c2410c, #ea580c, #facc15);
      color: #0b0f14; border-color: #fef08a;
      box-shadow: 0 0 18px rgba(249, 115, 22, 0.75);
    }
    .rh-beat-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .rh-beat-btn {
      height: 76px; border-radius: 10px; cursor: pointer; touch-action: manipulation;
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
      font-family: ui-monospace, monospace; user-select: none; -webkit-user-select: none;
      border: 2px solid rgba(255, 255, 255, 0.25);
      transition: transform 0.05s ease, box-shadow 0.08s ease;
    }
    .rh-beat-btn:active, .rh-beat-btn.pressed { transform: scale(0.96); }
    .rh-beat-btn.strike {
      background: linear-gradient(180deg, #991b1b, #450a0a);
      border-color: #f87171; color: #fef2f2;
    }
    .rh-beat-btn.strike.pulse { box-shadow: 0 0 16px rgba(250, 204, 21, 0.6); border-color: #facc15; }
    .rh-beat-btn.strike.yield { opacity: 0.62; }
    .rh-beat-btn.guard {
      background: linear-gradient(180deg, #075985, #082f49);
      border-color: #38bdf8; color: #f0f9ff;
    }
    .rh-beat-btn.guard.cue {
      background: linear-gradient(180deg, #0284c7, #075985);
      border-color: #fef08a; box-shadow: 0 0 22px rgba(56, 189, 248, 0.92);
    }
    .rh-beat-btn.guard.pressed { background: linear-gradient(180deg, #0284c7, #0c4a6e); box-shadow: 0 0 18px rgba(56, 189, 248, 0.75); }
    .rh-beat-title { font-size: 16px; font-weight: 900; letter-spacing: 0.05em; }
    .rh-beat-sub { font-size: 10px; opacity: 0.85; font-weight: 700; }
    .rh-modal {
      position: fixed; inset: 0; pointer-events: auto; z-index: 40;
      background: rgba(5, 8, 13, 0.86);
      display: flex; align-items: center; justify-content: center; padding: 12px;
      overflow-y: auto;
    }
    .rh-panel {
      width: 100%; max-width: 420px; max-height: 92vh; overflow-y: auto;
      background: #111827; border: 2px solid #475569; border-radius: 10px;
      padding: 14px; box-sizing: border-box;
      display: flex; flex-direction: column; gap: 10px;
      box-shadow: 0 12px 36px rgba(0, 0, 0, 0.75);
    }
    .rh-panel h2 {
      margin: 0; font-size: 16px; font-weight: 900; letter-spacing: 0.04em; color: #facc15;
    }
    .rh-sub { font-size: 11px; color: #cbd5e1; line-height: 1.4; }
    .rh-card {
      text-align: left; cursor: pointer; width: 100%;
      background: #1e293b; border: 1.5px solid #475569; border-radius: 8px;
      padding: 10px; color: #f8fafc; font-family: inherit;
      display: flex; flex-direction: column; gap: 4px;
    }
    .rh-card:hover { border-color: #facc15; background: #263449; }
    .rh-card.brutality { border-left: 4px solid #ef4444; }
    .rh-card.cunning { border-left: 4px solid #38bdf8; }
    .rh-card-head { display: flex; justify-content: space-between; font-weight: 900; font-size: 13px; }
    .rh-up { color: #4ade80; font-size: 11px; font-weight: 700; }
    .rh-down { color: #f87171; font-size: 11px; font-weight: 700; }
    .rh-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .rh-action-btn {
      flex: 1; min-width: 110px; cursor: pointer;
      padding: 9px 10px; border-radius: 7px;
      font: 800 12px/1.2 ui-monospace, monospace;
      background: #334155; color: #f8fafc; border: 1px solid #64748b;
    }
    .rh-action-btn.primary { background: #ca8a04; color: #090c10; border-color: #fef08a; }
    .rh-action-btn.cashout { background: #15803d; color: #f0fdf4; border-color: #86efac; }
    .rh-action-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .rh-cal-pad {
      height: 110px; border-radius: 10px; cursor: pointer;
      background: linear-gradient(180deg, #b45309, #78350f);
      border: 2px solid #facc15; color: #fefce8;
      font: 900 18px/1.2 ui-monospace, monospace;
    }
  `;
  document.head.appendChild(style);
}

function req<T extends Element>(root: ParentNode, sel: string): T {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`Rhythm HUD missing ${sel}`);
  return el;
}

function setText(el: Element, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

export function createRhythmHud(root: HTMLElement, cb: RhythmHudCallbacks): RhythmHudController {
  ensureRhythmStyles();

  root.innerHTML = `
    <div class="rh-wrap">
      <div class="rh-col">
        <div>
          <div class="rh-top">
            <div class="rh-row">
              <span class="rh-pill" id="rh-stage">S1 · 100 BPM</span>
              <div class="rh-pips">
                <span class="rh-pip downbeat" data-pip="0"></span>
                <span class="rh-pip" data-pip="1"></span>
                <span class="rh-pip" data-pip="2"></span>
                <span class="rh-pip" data-pip="3"></span>
              </div>
              <span class="rh-pill" id="rh-scrap">⚙ 0</span>
              <span class="rh-pill" id="rh-combo">0×</span>
            </div>
            <div class="rh-bars">
              <div class="rh-meter">
                <div class="rh-meter-fill morale" id="rh-morale-fill"></div>
                <div class="rh-meter-lbl" id="rh-morale-lbl">MORALE 100</div>
              </div>
              <div class="rh-meter">
                <div class="rh-meter-fill heat" id="rh-heat-fill"></div>
                <div class="rh-meter-lbl" id="rh-heat-lbl">HEAT 0%</div>
              </div>
            </div>
            <div class="rh-meter" id="rh-boss-meter">
              <div class="rh-meter-fill boss" id="rh-boss-fill"></div>
              <div class="rh-meter-lbl" id="rh-boss-lbl">OUTPOST GARRISON</div>
            </div>
            <div class="rh-row">
              <span class="rh-pill" id="rh-cmdr">WARBOSS</span>
              <div class="rh-row" style="gap:4px">
                <button class="rh-btn-sm" id="rh-assist">ASSIST</button>
                <button class="rh-btn-sm" id="rh-cal">CAL</button>
                <button class="rh-btn-sm" id="rh-mute">SFX</button>
                <button class="rh-btn-sm" id="rh-ops">☰ OPS</button>
              </div>
            </div>
          </div>
          <div class="rh-banner hidden" id="rh-banner"></div>
          <div class="rh-nudge hidden" id="rh-nudge">
            <span id="rh-nudge-text">Offset drift detected</span>
            <button class="rh-btn-sm on" id="rh-nudge-fix">FIX</button>
          </div>
        </div>

        <div class="rh-deck" id="rh-deck">
          <button class="rh-overdrive" id="rh-overdrive">OVERDRIVE ROK-DROP · 0% HEAT</button>
          <div class="rh-beat-row">
            <button class="rh-beat-btn strike" id="rh-strike">
              <span class="rh-beat-title">STRIKE</span>
              <span class="rh-beat-sub">TAP ON BEAT [J]</span>
            </button>
            <button class="rh-beat-btn guard" id="rh-guard">
              <span class="rh-beat-title" id="rh-guard-title">GUARD / HOLD</span>
              <span class="rh-beat-sub" id="rh-guard-sub">PARRY OR HOLD [K]</span>
            </button>
          </div>
        </div>
      </div>
      <div class="rh-modal hidden" id="rh-modal"></div>
    </div>
  `;

  const stageEl = req<HTMLSpanElement>(root, '#rh-stage');
  const scrapEl = req<HTMLSpanElement>(root, '#rh-scrap');
  const comboEl = req<HTMLSpanElement>(root, '#rh-combo');
  const moraleFill = req<HTMLDivElement>(root, '#rh-morale-fill');
  const moraleLbl = req<HTMLDivElement>(root, '#rh-morale-lbl');
  const heatFill = req<HTMLDivElement>(root, '#rh-heat-fill');
  const heatLbl = req<HTMLDivElement>(root, '#rh-heat-lbl');
  const bossFill = req<HTMLDivElement>(root, '#rh-boss-fill');
  const bossLbl = req<HTMLDivElement>(root, '#rh-boss-lbl');
  const cmdrEl = req<HTMLSpanElement>(root, '#rh-cmdr');
  const assistBtn = req<HTMLButtonElement>(root, '#rh-assist');
  const calBtn = req<HTMLButtonElement>(root, '#rh-cal');
  const muteBtn = req<HTMLButtonElement>(root, '#rh-mute');
  const opsBtn = req<HTMLButtonElement>(root, '#rh-ops');
  const bannerEl = req<HTMLDivElement>(root, '#rh-banner');
  const nudgeEl = req<HTMLDivElement>(root, '#rh-nudge');
  const nudgeText = req<HTMLSpanElement>(root, '#rh-nudge-text');
  const nudgeFix = req<HTMLButtonElement>(root, '#rh-nudge-fix');
  const deckEl = req<HTMLDivElement>(root, '#rh-deck');
  const overdriveBtn = req<HTMLButtonElement>(root, '#rh-overdrive');
  const strikeBtn = req<HTMLButtonElement>(root, '#rh-strike');
  const guardBtn = req<HTMLButtonElement>(root, '#rh-guard');
  const guardTitleEl = req<HTMLSpanElement>(root, '#rh-guard-title');
  const guardSubEl = req<HTMLSpanElement>(root, '#rh-guard-sub');
  const modalEl = req<HTMLDivElement>(root, '#rh-modal');
  const pips = Array.from(root.querySelectorAll<HTMLSpanElement>('.rh-pip'));

  assistBtn.addEventListener('click', () => cb.onToggleAssist());
  calBtn.addEventListener('click', () => cb.onOpenCalibration());
  muteBtn.addEventListener('click', () => cb.onToggleMute());
  opsBtn.addEventListener('click', () => cb.onExitToMissions());
  nudgeFix.addEventListener('click', () => cb.onApplyAutoCalibration());
  overdriveBtn.addEventListener('click', () => cb.onOverdrive());

  strikeBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    cb.onStrike();
  });

  guardBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    guardBtn.setPointerCapture?.(e.pointerId);
    cb.onGuardChange(true);
  });
  const releaseGuard = (): void => cb.onGuardChange(false);
  guardBtn.addEventListener('pointerup', releaseGuard);
  guardBtn.addEventListener('pointercancel', releaseGuard);

  let lastModalSignature = '';

  const renderModal = (run: RhythmRunState, meta: MetaSaveState): void => {
    const showModal =
      run.phase === 'commander_draft' ||
      run.phase === 'lull' ||
      run.phase === 'calibrating' ||
      run.phase === 'victory' ||
      run.phase === 'defeat' ||
      run.phase === 'war_camp';

    modalEl.classList.toggle('hidden', !showModal);
    deckEl.style.visibility =
      run.phase === 'playing' || run.phase === 'sudden_death' ? 'visible' : 'hidden';

    if (!showModal) {
      lastModalSignature = '';
      return;
    }

    const calCount = cb.getCalibrationSamples().length;
    const sig = `${run.phase}:${run.rerollsLeft}:${run.stageIndex}:${meta.warScrap}:${meta.selectedDifficultyTier}:${meta.highestDifficultyTier}:${meta.calibrationMs}:${calCount}:${run.lullOffer.map((b) => b.id).join(',')}:${run.commanderChoices.map((c) => c.seed).join(',')}`;
    if (sig === lastModalSignature) return;
    lastModalSignature = sig;

    if (run.phase === 'commander_draft') {
      const tierButtons =
        meta.highestDifficultyTier > 0
          ? `<div class="rh-row" style="gap:6px">
               <span class="rh-sub">DIFFICULTY TIER:</span>
               ${Array.from({ length: meta.highestDifficultyTier + 1 }, (_, t) => {
                 const active = meta.selectedDifficultyTier === t ? 'on' : '';
                 return `<button class="rh-btn-sm ${active}" data-tier="${t}">T${t} (+${t * 5} BPM)</button>`;
               }).join('')}
             </div>`
          : '';

      const cards = run.commanderChoices
        .map((c, idx) => {
          const arch = getCommanderArchetype(c.archetypeId);
          return `
            <button class="rh-card ${arch.startingFamily}" data-pick-cmdr="${idx}">
              <div class="rh-card-head">
                <span>${c.name}</span>
                <span>${arch.rarity.toUpperCase()}</span>
              </div>
              <div class="rh-sub">${c.title} · ${arch.specialty}</div>
              <div class="rh-up">+ ${c.trait.name}: ${c.trait.upside}</div>
              <div class="rh-down">− ${c.trait.downside}</div>
            </button>
          `;
        })
        .join('');

      modalEl.innerHTML = `
        <div class="rh-panel">
          <h2>SPACE ORC RHYTHM COMMANDER</h2>
          <div class="rh-sub">
            Draft 1 Commander for a 3-stage vertical raid (100 → 112 → 124 BPM). Tap <b>STRIKE</b> on the beat, watch your <b>Orc Drummers</b>, nail playfield QTEs, and cash out War-Scrap at Stage 3!
          </div>
          <div class="rh-row">
            <span class="rh-pill">BANKED SCRAP: ⚙ ${meta.warScrap}</span>
            <span class="rh-pill">BEST: ${'★'.repeat(meta.bestStars)}${'☆'.repeat(3 - meta.bestStars)}</span>
          </div>
          ${tierButtons}
          ${cards}
          <div class="rh-actions">
            <button class="rh-action-btn" id="rh-reroll" ${run.rerollsLeft <= 0 ? 'disabled' : ''}>REROLL (${run.rerollsLeft})</button>
            <button class="rh-action-btn" id="rh-open-camp">WAR-CAMP</button>
            <button class="rh-action-btn" id="rh-open-cal">CALIBRATE (${meta.calibrationMs >= 0 ? '+' : ''}${meta.calibrationMs}ms)</button>
          </div>
        </div>
      `;

      modalEl.querySelectorAll<HTMLButtonElement>('[data-pick-cmdr]').forEach((btn) => {
        btn.addEventListener('click', () => cb.onSelectCommander(Number(btn.dataset['pickCmdr'])));
      });
      modalEl.querySelectorAll<HTMLButtonElement>('[data-tier]').forEach((btn) => {
        btn.addEventListener('click', () => cb.onSelectDifficultyTier(Number(btn.dataset['tier'])));
      });
      modalEl.querySelector('#rh-reroll')?.addEventListener('click', () => cb.onRerollCommanders());
      modalEl.querySelector('#rh-open-camp')?.addEventListener('click', () => cb.onOpenWarCamp());
      modalEl
        .querySelector('#rh-open-cal')
        ?.addEventListener('click', () => cb.onOpenCalibration());
      return;
    }

    if (run.phase === 'lull') {
      const nextStageNum = run.stageIndex + 2;
      const cards = run.lullOffer
        .map(
          (b, idx) => `
          <button class="rh-card ${b.family}" data-pick-boon="${idx}">
            <div class="rh-card-head">
              <span>${b.name}</span>
              <span>${b.family.toUpperCase()}</span>
            </div>
            <div class="rh-sub">${b.desc}</div>
          </button>
        `,
        )
        .join('');

      modalEl.innerHTML = `
        <div class="rh-panel">
          <h2>STAGE ${run.stageIndex + 1} CLEARED · WAR GOD BOON</h2>
          <div class="rh-sub">
            The drums hold the groove while you pick 1 run-only Boon for Stage ${nextStageNum} — or <b>Cash Out</b> now to bank 100% of your ⚙ ${run.scrapPot} pot safely.
          </div>
          ${cards || '<button class="rh-action-btn primary" data-pick-boon="0">CONTINUE TO NEXT STAGE</button>'}
          <div class="rh-actions">
            <button class="rh-action-btn cashout" id="rh-cashout">CASH OUT NOW (+⚙ ${run.scrapPot})</button>
          </div>
        </div>
      `;
      modalEl.querySelectorAll<HTMLButtonElement>('[data-pick-boon]').forEach((btn) => {
        btn.addEventListener('click', () => cb.onPickLullBoon(Number(btn.dataset['pickBoon'])));
      });
      modalEl.querySelector('#rh-cashout')?.addEventListener('click', () => cb.onCashOut());
      return;
    }

    if (run.phase === 'calibrating') {
      const samples = cb.getCalibrationSamples();
      modalEl.innerHTML = `
        <div class="rh-panel">
          <h2>AUDIO / TOUCH CALIBRATION</h2>
          <div class="rh-sub">
            Listen to the 100 BPM click (and watch the pulsing ring) and tap 6 times on the beat. Saved automatically across runs.
          </div>
          <div class="rh-row">
            <span class="rh-pill">CURRENT OFFSET: ${meta.calibrationMs >= 0 ? '+' : ''}${meta.calibrationMs}ms</span>
            <span class="rh-pill">TAPS: ${samples.length} / 6</span>
          </div>
          <button class="rh-cal-pad" id="rh-cal-tap">TAP ON BEAT!</button>
          <div class="rh-actions">
            <button class="rh-action-btn" id="rh-cal-m10">−10 ms</button>
            <button class="rh-action-btn" id="rh-cal-p10">+10 ms</button>
            <button class="rh-action-btn primary" id="rh-cal-done">DONE</button>
          </div>
        </div>
      `;
      modalEl.querySelector('#rh-cal-tap')?.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        cb.onCalibrationTap();
      });
      modalEl
        .querySelector('#rh-cal-m10')
        ?.addEventListener('click', () => cb.onAdjustCalibrationMs(-10));
      modalEl
        .querySelector('#rh-cal-p10')
        ?.addEventListener('click', () => cb.onAdjustCalibrationMs(10));
      modalEl
        .querySelector('#rh-cal-done')
        ?.addEventListener('click', () => cb.onCloseCalibration());
      return;
    }

    if (run.phase === 'war_camp') {
      const upgrades = listWarCampUpgrades(meta);
      const rows = upgrades
        .map(
          (u) => `
          <button class="rh-card" data-buy="${u.id}" ${u.purchased || meta.warScrap < u.cost ? 'disabled' : ''}>
            <div class="rh-card-head">
              <span>${u.name}</span>
              <span style="color:${u.purchased ? '#4ade80' : '#facc15'}">${u.levelText}</span>
            </div>
            <div class="rh-sub">${u.desc}</div>
          </button>
        `,
        )
        .join('');

      modalEl.innerHTML = `
        <div class="rh-panel">
          <h2>WAR-CAMP UNLOCKS · ⚙ ${meta.warScrap} SCRAP</h2>
          <div class="rh-sub">
            Spend War-Scrap to expand your Commander &amp; Boon pool and unlock modest War-Camp perks.
          </div>
          ${rows}
          <div class="rh-actions">
            <button class="rh-action-btn primary" id="rh-camp-back">BACK TO DRAFT</button>
          </div>
        </div>
      `;
      modalEl.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset['buy'] as MetaUpgradeId | undefined;
          if (id) cb.onBuyUpgrade(id);
        });
      });
      modalEl.querySelector('#rh-camp-back')?.addEventListener('click', () => cb.onCloseWarCamp());
      return;
    }

    // Victory or Defeat Summary
    const won = run.phase === 'victory';
    const total = Math.max(1, run.perfects + run.goods + run.misses);
    const accPct = Math.round(((run.perfects + run.goods * 0.6) / total) * 100);
    const starsStr = '★'.repeat(run.starsEarned) + '☆'.repeat(3 - run.starsEarned);
    const badges: string[] = [];
    if (run.assistMode) badges.push('ASSIST MODE');
    if (run.suddenDeath) badges.push('SUDDEN DEATH (1★ CAP)');

    modalEl.innerHTML = `
      <div class="rh-panel">
        <h2>${won ? 'CAMPAIGN VICTORY!' : 'WARBAND ROUTED'} · ${starsStr}</h2>
        ${badges.length > 0 ? `<div class="rh-pill">${badges.join(' · ')}</div>` : ''}
        <div class="rh-sub">
          Commander: <b>${run.commander?.name ?? 'Warboss'}</b> (${run.commander?.trait.name ?? ''})<br/>
          Accuracy: <b>${accPct}%</b> (${run.perfects}P / ${run.goods}G / ${run.misses}M)<br/>
          Max Combo: <b>${run.maxCombo}×</b> · Rescued Cells: <b>${run.rescuedCells}</b><br/>
          War-Scrap Banked: <b style="color:#facc15">+⚙ ${run.bankedPayout}</b> (Total: ⚙ ${meta.warScrap})
        </div>
        <div class="rh-actions">
          <button class="rh-action-btn" id="rh-end-camp">WAR-CAMP</button>
          <button class="rh-action-btn primary" id="rh-end-new">DRAFT NEW RUN</button>
        </div>
      </div>
    `;
    modalEl.querySelector('#rh-end-camp')?.addEventListener('click', () => cb.onOpenWarCamp());
    modalEl.querySelector('#rh-end-new')?.addEventListener('click', () => cb.onStartNewRun());
  };

  return {
    sync(): void {
      const run = cb.getRun();
      const meta = cb.getMeta();

      setText(stageEl, `S${run.stageIndex + 1} · ${run.bpm} BPM`);
      setText(scrapEl, `⚙ ${run.scrapPot}`);
      setText(comboEl, `${run.combo}×`);

      const moralePct = Math.max(0, Math.min(100, (run.morale / Math.max(1, run.maxMorale)) * 100));
      moraleFill.style.width = `${moralePct.toFixed(1)}%`;
      setText(moraleLbl, `MORALE ${Math.ceil(run.morale)}/${run.maxMorale}`);

      const heatPct = Math.max(0, Math.min(100, run.heat));
      heatFill.style.width = `${heatPct.toFixed(1)}%`;
      setText(heatLbl, `HEAT ${Math.floor(heatPct)}%`);

      const bossPct = Math.max(0, Math.min(100, (run.bossHp / Math.max(1, run.bossMaxHp)) * 100));
      bossFill.style.width = `${bossPct.toFixed(1)}%`;
      setText(bossLbl, `${run.bossLabel} · ${run.bossHp}/${run.bossMaxHp}`);

      setText(cmdrEl, run.commander ? `${run.commander.name}` : 'DRAFT COMMANDER');

      assistBtn.classList.toggle('on', meta.assistMode);
      setText(assistBtn, meta.assistMode ? 'ASSIST ON' : 'ASSIST');
      muteBtn.classList.toggle('warn', meta.muted);
      setText(muteBtn, meta.muted ? 'MUTED' : 'SFX ON');

      // 4-pip beat meter
      const beat = run.phase === 'lull' ? run.lullLoopBeat : run.stageBeat;
      const pipIdx = ((Math.floor(beat) % 4) + 4) % 4;
      pips.forEach((p, idx) => p.classList.toggle('active', idx === pipIdx));

      // Strike pulse + dynamic Guard Parry / Hold cue highlight
      const beatFrac = beat - Math.floor(beat);
      const guardCue =
        run.phase === 'playing' || run.phase === 'sudden_death' ? getUpcomingGuardCue(run) : null;
      strikeBtn.classList.toggle('pulse', beatFrac < 0.22 && guardCue === null);
      strikeBtn.classList.toggle('yield', guardCue === 'parry');
      guardBtn.classList.toggle('cue', guardCue !== null);
      guardBtn.classList.toggle('pressed', run.guardHeld);
      if (guardCue === 'parry') {
        setText(guardTitleEl, 'PARRY NOW!');
        setText(guardSubEl, 'TAP GUARD ON BEAT [K]');
      } else if (guardCue === 'hold') {
        setText(guardTitleEl, run.guardHeld ? 'RELEASE ON 4!' : 'HOLD GUARD!');
        setText(guardSubEl, 'ABSORB BARRAGE [K]');
      } else {
        setText(guardTitleEl, 'GUARD / HOLD');
        setText(guardSubEl, 'PARRY OR HOLD [K]');
      }

      const ready = run.heat >= 100;
      overdriveBtn.classList.toggle('ready', ready);
      setText(
        overdriveBtn,
        ready
          ? '⚡ FIRE OVERDRIVE ROK-DROP!! [SPACE]'
          : `OVERDRIVE ROK-DROP · ${Math.floor(run.heat)}% HEAT`,
      );

      // Banner toast
      if (run.banner) {
        bannerEl.classList.remove('hidden', 'warn', 'good');
        if (run.banner.tone === 'warn') bannerEl.classList.add('warn');
        if (run.banner.tone === 'good') bannerEl.classList.add('good');
        setText(bannerEl, run.banner.text);
      } else {
        bannerEl.classList.add('hidden');
      }

      // Auto-recalibration nudge pill
      if (run.suggestedOffsetDeltaMs !== null && run.phase === 'playing') {
        nudgeEl.classList.remove('hidden');
        const dir = run.suggestedOffsetDeltaMs > 0 ? 'late' : 'early';
        setText(
          nudgeText,
          `Tapping ~${Math.abs(run.suggestedOffsetDeltaMs)}ms ${dir} — Adjust offset?`,
        );
      } else {
        nudgeEl.classList.add('hidden');
      }

      renderModal(run, meta);
    },

    destroy(): void {
      root.innerHTML = '';
    },
  };
}
