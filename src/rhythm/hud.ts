/**
 * 100% Retro Pixel Arcade Console HUD & Modals for Space Orc Rhythm Commander:
 * - Hard-edged 16/32-bit pixel bevel chrome (zero rounded web pills, zero soft blur glows!)
 * - Compact 3-row 375px-safe top console with segmented pixel block meters & square beat pips
 * - Converging pixel Beat Highway canvas right above the Overdrive / STRIKE / GUARD pads
 * - Pixelated Space Orc sprite portraits in Commander Draft, Lull, War-Camp & Summary modals
 * - Zero-thrash in-place live DOM updates
 */
import { FAMILY_SYNERGIES } from './content';
import { getCommanderArchetype, listWarCampUpgrades, type MetaUpgradeId } from './meta';
import { renderPixelBeatHighway } from './render';
import {
  boonLevel,
  familyCount,
  getOverdriveThreshold,
  getStageAccuracy,
  getUpcomingGuardCall,
  getUpcomingGuardCue,
  isMarchResting,
} from './sim';
import type { BoonFamily, MetaSaveState, QteKind, RhythmRunState } from './types';

const FAMILIES: readonly BoonFamily[] = ['brutality', 'cunning', 'rhythm'];
const FAMILY_SHORT: Readonly<Record<BoonFamily, string>> = {
  brutality: 'BRU',
  cunning: 'CUN',
  rhythm: 'RHY',
};
const CALL_NAMES: Readonly<Record<QteKind, string>> = {
  parry: 'Parries',
  snipe: 'Snipes',
  chain: 'Chains',
  hold_counter: 'Hold-counters',
  stealth_silence: 'Stealth',
  lane_shuffle: 'Lane swipes',
  finale_step: 'Finale steps',
};

function familyPortrait(family: BoonFamily): string {
  if (family === 'brutality') return './art/rhythm/orc_drummer.png';
  if (family === 'cunning') return './art/rhythm/orc_raider.png';
  return './art/rhythm/orc_gunner.png';
}

/** Compact family row: pips for owned boons, lit when a set bonus is active. */
function familyRowHtml(run: RhythmRunState): string {
  return FAMILIES.map((fam) => {
    const n = familyCount(run, fam);
    const pips = '■'.repeat(Math.min(3, n)) + '□'.repeat(Math.max(0, 3 - n));
    return `<span class="rh-fam ${fam} ${n >= 2 ? 'set' : ''}">${FAMILY_SHORT[fam]} ${pips}</span>`;
  }).join('');
}

export interface RhythmHudCallbacks {
  getRun(): RhythmRunState;
  getMeta(): MetaSaveState;
  getCalibrationSamples(): readonly number[];
  onStrike(timeStamp: number): void;
  onGuardChange(held: boolean, timeStamp: number): void;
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
  onCalibrationTap(timeStamp: number): void;
  onAdjustCalibrationMs(delta: number): void;
  onAdjustVisualOffsetMs(delta: number): void;
  onApplyAutoCalibration(): void;
  onExitToMissions(): void;
  /** True while the run is paused waiting for audio (shown instead of the run's banner). */
  isPausedForAudio(): boolean;
}

export interface RhythmHudController {
  sync(): void;
  destroy(): void;
}

const STYLE_ID = 'rhythm-hud-style';

function portraitForArchetype(archetypeId: string): string {
  if (archetypeId === 'sneak_boss') return './art/rhythm/orc_raider.png';
  if (archetypeId === 'scrap_mek') return './art/rhythm/orc_gunner.png';
  return './art/rhythm/orc_boss.png';
}

function ensureRhythmStyles(): void {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById(STYLE_ID);
  if (existing) existing.remove();
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .rh-wrap {
      position: fixed; inset: 0; pointer-events: none;
      display: flex; flex-direction: column; align-items: center;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      color: #f1f5f9; z-index: 30;
      image-rendering: pixelated;
    }
    .rh-col {
      width: 100%; max-width: 440px; height: 100%;
      display: flex; flex-direction: column; justify-content: space-between;
      padding: 4px 6px calc(6px + env(safe-area-inset-bottom, 0px));
      box-sizing: border-box;
    }
    /* Hard-edged 16-bit iron console top bar (~78px tall, 375px phone safe) */
    .rh-top {
      pointer-events: auto;
      background: #141920;
      border: 2px solid #05070a;
      box-shadow:
        inset 2px 2px 0 #3f4b59,
        inset -2px -2px 0 #090c10,
        0 3px 0 #05070a;
      padding: 5px 6px;
      display: flex; flex-direction: column; gap: 4px;
    }
    .rh-row {
      display: flex; align-items: center; justify-content: space-between; gap: 4px;
      flex-wrap: nowrap; min-width: 0;
    }
    .rh-pill {
      font-size: 10px; font-weight: 900; letter-spacing: 0.03em;
      padding: 2px 5px;
      background: #1e2631; color: #e2e8f0;
      border: 2px solid #05070a;
      box-shadow: inset 1px 1px 0 #475569, inset -1px -1px 0 #0b0f14;
      white-space: nowrap;
    }
    .rh-btn-sm {
      pointer-events: auto; cursor: pointer;
      font: 900 10px/1 ui-monospace, monospace;
      padding: 4px 5px;
      background: #242e3b; color: #e2e8f0;
      border: 2px solid #05070a;
      box-shadow: inset 1px 1px 0 #5b6a7d, inset -1px -1px 0 #0c1016;
      white-space: nowrap;
    }
    .rh-btn-sm:active { transform: translateY(1px); }
    .rh-btn-sm.on { background: #14532d; color: #bbf7d0; box-shadow: inset 1px 1px 0 #4ade80, inset -1px -1px 0 #052e16; }
    .rh-btn-sm.warn { background: #7c2d12; color: #fed7aa; box-shadow: inset 1px 1px 0 #fb923c, inset -1px -1px 0 #431407; }

    /* Segmented retro pixel block meters */
    .rh-bars { display: grid; grid-template-columns: 1fr 1fr; gap: 5px; }
    .rh-meter {
      background: #0a0d12;
      border: 2px solid #05070a;
      box-shadow: inset 1px 1px 0 #26303d;
      height: 14px; position: relative; overflow: hidden;
    }
    .rh-meter-fill { height: 100%; width: 50%; }
    .rh-meter-fill.morale {
      background: repeating-linear-gradient(90deg, #22c55e 0 6px, #0a0d12 6px 8px);
    }
    .rh-meter-fill.morale.low {
      background: repeating-linear-gradient(90deg, #ef4444 0 6px, #0a0d12 6px 8px);
    }
    .rh-meter-fill.heat {
      background: repeating-linear-gradient(90deg, #facc15 0 6px, #0a0d12 6px 8px);
    }
    .rh-meter-fill.heat.full {
      background: repeating-linear-gradient(90deg, #f97316 0 6px, #fde047 6px 8px);
    }
    .rh-meter-fill.boss {
      background: repeating-linear-gradient(90deg, #dc2626 0 8px, #0a0d12 8px 10px);
    }
    .rh-meter-lbl {
      position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
      font-size: 9px; font-weight: 900; letter-spacing: 0.04em;
      text-shadow: 1px 1px 0 #05070a, -1px 0 0 #05070a, 0 -1px 0 #05070a;
    }

    /* Square pixel beat pips */
    .rh-pips { display: flex; gap: 3px; align-items: center; }
    .rh-pip {
      width: 8px; height: 8px;
      background: #232c38; border: 2px solid #05070a;
    }
    .rh-pip.active { background: #facc15; box-shadow: inset 1px 1px 0 #fef9c3; }
    .rh-pip.downbeat.active { background: #f97316; box-shadow: inset 1px 1px 0 #ffedd5; }

    /* Slim arcade ticker toast docked cleanly below top console */
    .rh-banner {
      margin-top: 4px; padding: 4px 8px;
      text-align: center; font-size: 10px; font-weight: 900; letter-spacing: 0.04em;
      background: #141920; color: #fef08a;
      border: 2px solid #05070a;
      box-shadow: inset 1px 1px 0 #ca8a04, 0 2px 0 #05070a;
    }
    .rh-banner.warn { color: #fecaca; box-shadow: inset 1px 1px 0 #dc2626, 0 2px 0 #05070a; }
    .rh-banner.good { color: #bbf7d0; box-shadow: inset 1px 1px 0 #22c55e, 0 2px 0 #05070a; }
    .rh-banner.hidden, .rh-nudge.hidden, .rh-modal.hidden { display: none; }

    .rh-nudge {
      pointer-events: auto; margin-top: 4px;
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
      padding: 4px 6px;
      background: #172554; color: #dbeafe;
      border: 2px solid #05070a;
      box-shadow: inset 1px 1px 0 #60a5fa, 0 2px 0 #05070a;
      font-size: 10px; font-weight: 900;
    }

    /* Bottom Arcade Control Deck + Pixel Beat Highway */
    .rh-deck {
      pointer-events: auto;
      display: flex; flex-direction: column; gap: 5px;
      padding-bottom: 2px;
    }
    .rh-highway-frame {
      background: #0a0e14;
      border: 2px solid #05070a;
      box-shadow: inset 1px 1px 0 #3f4b59, 0 2px 0 #05070a;
      padding: 2px;
      display: flex; flex-direction: column; gap: 2px;
    }
    .rh-highway-canvas {
      display: block; width: 100%; height: 22px;
      image-rendering: pixelated; image-rendering: crisp-edges;
    }
    .rh-highway-legend {
      display: flex; justify-content: space-between; font-size: 8px; font-weight: 900;
      padding: 0 3px; color: #94a3b8; letter-spacing: 0.04em;
    }
    .rh-overdrive {
      width: 100%; padding: 7px 8px; cursor: pointer;
      font: 900 11px/1 ui-monospace, monospace; letter-spacing: 0.05em;
      background: #1e2631; color: #94a3b8;
      border: 2px solid #05070a;
      box-shadow: inset 2px 2px 0 #3b4757, inset -2px -2px 0 #0c1016, 0 3px 0 #05070a;
    }
    .rh-overdrive.ready {
      background: #ea580c; color: #fefce8;
      box-shadow: inset 2px 2px 0 #fde047, inset -2px -2px 0 #7c2d12, 0 3px 0 #05070a;
      text-shadow: 1px 1px 0 #431407;
    }
    .rh-overdrive.ready:active { transform: translateY(2px); box-shadow: inset 2px 2px 0 #fde047, 0 1px 0 #05070a; }

    .rh-beat-row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
    .rh-beat-btn {
      height: 68px; cursor: pointer; touch-action: manipulation;
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
      font-family: ui-monospace, monospace; user-select: none; -webkit-user-select: none;
      border: 2px solid #05070a;
      box-shadow: inset 2px 2px 0 rgba(255, 255, 255, 0.24), inset -2px -2px 0 rgba(0, 0, 0, 0.65), 0 4px 0 #05070a;
    }
    .rh-beat-btn:active, .rh-beat-btn.pressed {
      transform: translateY(3px);
      box-shadow: inset 2px 2px 0 rgba(0, 0, 0, 0.55), 0 1px 0 #05070a;
    }
    .rh-beat-btn.strike { background: #881c1c; color: #fef2f2; }
    .rh-beat-btn.strike.pulse {
      background: #b91c1c;
      box-shadow: inset 2px 2px 0 #fde047, inset -2px -2px 0 #450a0a, 0 4px 0 #05070a;
    }
    .rh-beat-btn.strike.yield { background: #471616; color: #cbd5e1; }
    .rh-beat-btn.guard { background: #0c4a6e; color: #f0f9ff; }
    .rh-beat-btn.guard.cue {
      background: #0284c7; color: #ffffff;
      box-shadow: inset 2px 2px 0 #fef08a, inset -2px -2px 0 #082f49, 0 4px 0 #05070a;
    }
    .rh-beat-btn.guard.pressed { background: #0369a1; }
    .rh-beat-title {
      font-size: 15px; font-weight: 900; letter-spacing: 0.05em;
      text-shadow: 2px 2px 0 #05070a;
    }
    .rh-beat-sub { font-size: 9px; font-weight: 900; letter-spacing: 0.03em; opacity: 0.92; }

    /* Retro Pixel Modals (Draft, Lull, Calibration, War-Camp, Summary) */
    .rh-modal {
      position: fixed; inset: 0; pointer-events: auto; z-index: 40;
      background: rgba(5, 7, 10, 0.84);
      display: flex; align-items: center; justify-content: center; padding: 10px;
      overflow-y: auto;
    }
    .rh-panel {
      width: 100%; max-width: 410px; max-height: 92vh; overflow-y: auto;
      background: #141920; border: 2px solid #05070a;
      box-shadow: inset 2px 2px 0 #475569, inset -2px -2px 0 #090c10, 0 6px 0 #05070a;
      padding: 12px; box-sizing: border-box;
      display: flex; flex-direction: column; gap: 8px;
    }
    .rh-panel-head { display: flex; align-items: center; gap: 10px; }
    .rh-panel h2 {
      margin: 0; font-size: 15px; font-weight: 900; letter-spacing: 0.05em;
      color: #facc15; text-shadow: 2px 2px 0 #05070a;
    }
    .rh-sub { font-size: 11px; color: #cbd5e1; line-height: 1.38; }

    /* Pixelated Sprite Portrait Frame (crops Frame 0 cleanly at 100% pixel sharpness!) */
    .rh-portrait {
      width: 48px; height: 48px; flex-shrink: 0;
      background-color: #0b0f14;
      background-repeat: no-repeat;
      background-position: 0 0;
      background-size: auto 100%;
      image-rendering: pixelated; image-rendering: crisp-edges;
      border: 2px solid #05070a;
      box-shadow: inset 1px 1px 0 #475569, inset -1px -1px 0 #07090c;
    }
    .rh-card {
      text-align: left; cursor: pointer; width: 100%;
      background: #1d2530; border: 2px solid #05070a;
      box-shadow: inset 2px 2px 0 #3f4b59, inset -2px -2px 0 #0c1016, 0 3px 0 #05070a;
      padding: 8px; color: #f8fafc; font-family: inherit;
      display: flex; align-items: center; gap: 9px;
    }
    .rh-card:hover { background: #263242; box-shadow: inset 2px 2px 0 #facc15, inset -2px -2px 0 #0c1016, 0 3px 0 #05070a; }
    .rh-card:active { transform: translateY(2px); box-shadow: inset 2px 2px 0 #facc15, 0 1px 0 #05070a; }
    .rh-card.brutality { border-left: 5px solid #dc2626; }
    .rh-card.cunning { border-left: 5px solid #0284c7; }
    .rh-card.rhythm { border-left: 5px solid #a855f7; }
    .rh-fams { display: flex; gap: 4px; justify-content: center; }
    .rh-fam { font: 900 9px/1 ui-monospace, monospace; padding: 2px 4px; background: #0a0e14; color: #64748b; border: 1px solid #1d2530; }
    .rh-fam.set.brutality { color: #fca5a5; border-color: #dc2626; }
    .rh-fam.set.cunning { color: #7dd3fc; border-color: #0284c7; }
    .rh-fam.set.rhythm { color: #d8b4fe; border-color: #a855f7; }
    .rh-lvl { color: #facc15; font-size: 10px; font-weight: 900; }
    .rh-beat-btn.rest { opacity: 0.38; filter: grayscale(0.7); }
    .rh-loss { font-size: 11px; color: #fca5a5; }
    .rh-card-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
    .rh-card-head { display: flex; justify-content: space-between; font-weight: 900; font-size: 12px; }
    .rh-up { color: #4ade80; font-size: 10px; font-weight: 900; }
    .rh-down { color: #f87171; font-size: 10px; font-weight: 900; }
    .rh-actions { display: flex; gap: 6px; flex-wrap: wrap; }
    .rh-action-btn {
      flex: 1; min-width: 104px; cursor: pointer;
      padding: 8px 9px;
      font: 900 11px/1.2 ui-monospace, monospace; letter-spacing: 0.03em;
      background: #273240; color: #f8fafc;
      border: 2px solid #05070a;
      box-shadow: inset 2px 2px 0 #5b6a7d, inset -2px -2px 0 #0c1016, 0 3px 0 #05070a;
    }
    .rh-action-btn:active { transform: translateY(2px); box-shadow: 0 1px 0 #05070a; }
    .rh-action-btn.primary { background: #ca8a04; color: #07090c; box-shadow: inset 2px 2px 0 #fef08a, inset -2px -2px 0 #713f12, 0 3px 0 #05070a; }
    .rh-action-btn.cashout { background: #15803d; color: #f0fdf4; box-shadow: inset 2px 2px 0 #86efac, inset -2px -2px 0 #052e16, 0 3px 0 #05070a; }
    .rh-action-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .rh-cal-pad {
      height: 96px; cursor: pointer;
      background: #b45309; color: #fefce8;
      border: 2px solid #05070a;
      box-shadow: inset 2px 2px 0 #fde047, inset -2px -2px 0 #451a03, 0 4px 0 #05070a;
      font: 900 18px/1.2 ui-monospace, monospace;
      text-shadow: 2px 2px 0 #05070a;
    }
    .rh-cal-pad:active { transform: translateY(3px); box-shadow: 0 1px 0 #05070a; }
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
              <span class="rh-pill" id="rh-stage">S1·100</span>
              <div class="rh-pips">
                <span class="rh-pip downbeat" data-pip="0"></span>
                <span class="rh-pip" data-pip="1"></span>
                <span class="rh-pip" data-pip="2"></span>
                <span class="rh-pip" data-pip="3"></span>
              </div>
              <span class="rh-pill" id="rh-scrap">⚙0</span>
              <span class="rh-pill" id="rh-combo">0×</span>
              <div class="rh-row" style="gap:3px">
                <button class="rh-btn-sm" id="rh-assist" title="Assist Mode">AST</button>
                <button class="rh-btn-sm" id="rh-cal" title="Calibrate">CAL</button>
                <button class="rh-btn-sm" id="rh-mute" title="Mute">SFX</button>
                <button class="rh-btn-sm" id="rh-ops" title="Back to Missions">OPS</button>
              </div>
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
            <div class="rh-fams" id="rh-fams"></div>
            <div class="rh-meter" id="rh-boss-meter">
              <div class="rh-meter-fill boss" id="rh-boss-fill"></div>
              <div class="rh-meter-lbl" id="rh-boss-lbl">OUTPOST GARRISON</div>
            </div>
          </div>
          <div class="rh-banner hidden" id="rh-banner"></div>
          <div class="rh-nudge hidden" id="rh-nudge">
            <span id="rh-nudge-text">Offset drift detected</span>
            <button class="rh-btn-sm on" id="rh-nudge-fix">FIX</button>
          </div>
        </div>

        <div class="rh-deck" id="rh-deck">
          <div class="rh-highway-frame">
            <canvas class="rh-highway-canvas" id="rh-highway" width="160" height="22"></canvas>
            <div class="rh-highway-legend">
              <span style="color:#facc15">■ GOLD:STRIKE 1&amp;3</span>
              <span style="color:#38bdf8">■ CYAN:PARRY</span>
              <span style="color:#fb923c">■ ORG:FIELD QTE</span>
            </div>
          </div>
          <button class="rh-overdrive" id="rh-overdrive">OVERDRIVE ROK-DROP · 0% HEAT</button>
          <div class="rh-beat-row">
            <button class="rh-beat-btn strike" id="rh-strike">
              <span class="rh-beat-title">STRIKE</span>
              <span class="rh-beat-sub">MARCH ON 1 &amp; 3 [J]</span>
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
  const assistBtn = req<HTMLButtonElement>(root, '#rh-assist');
  const calBtn = req<HTMLButtonElement>(root, '#rh-cal');
  const muteBtn = req<HTMLButtonElement>(root, '#rh-mute');
  const opsBtn = req<HTMLButtonElement>(root, '#rh-ops');
  const bannerEl = req<HTMLDivElement>(root, '#rh-banner');
  const nudgeEl = req<HTMLDivElement>(root, '#rh-nudge');
  const nudgeText = req<HTMLSpanElement>(root, '#rh-nudge-text');
  const nudgeFix = req<HTMLButtonElement>(root, '#rh-nudge-fix');
  const deckEl = req<HTMLDivElement>(root, '#rh-deck');
  const highwayCanvas = req<HTMLCanvasElement>(root, '#rh-highway');
  const overdriveBtn = req<HTMLButtonElement>(root, '#rh-overdrive');
  const strikeBtn = req<HTMLButtonElement>(root, '#rh-strike');
  const guardBtn = req<HTMLButtonElement>(root, '#rh-guard');
  const guardTitleEl = req<HTMLSpanElement>(root, '#rh-guard-title');
  const guardSubEl = req<HTMLSpanElement>(root, '#rh-guard-sub');
  const modalEl = req<HTMLDivElement>(root, '#rh-modal');
  const famsEl = req<HTMLDivElement>(root, '#rh-fams');
  let lastFamSig: string | null = null;
  const pips = Array.from(root.querySelectorAll<HTMLSpanElement>('.rh-pip'));

  assistBtn.addEventListener('click', () => cb.onToggleAssist());
  calBtn.addEventListener('click', () => cb.onOpenCalibration());
  muteBtn.addEventListener('click', () => cb.onToggleMute());
  opsBtn.addEventListener('click', () => cb.onExitToMissions());
  nudgeFix.addEventListener('click', () => cb.onApplyAutoCalibration());
  overdriveBtn.addEventListener('click', () => cb.onOverdrive());

  strikeBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    cb.onStrike(e.timeStamp);
  });

  guardBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    guardBtn.setPointerCapture?.(e.pointerId);
    cb.onGuardChange(true, e.timeStamp);
  });
  const releaseGuard = (e: PointerEvent): void => cb.onGuardChange(false, e.timeStamp);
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
    const sig = `${run.phase}:${run.rerollsLeft}:${run.stageIndex}:${meta.warScrap}:${meta.selectedDifficultyTier}:${meta.highestDifficultyTier}:${meta.calibrationMs}:${meta.visualOffsetMs}:${calCount}:${run.lullOffer.map((b) => b.id).join(',')}:${run.commanderChoices.map((c) => c.seed).join(',')}`;
    if (sig === lastModalSignature) return;
    lastModalSignature = sig;

    if (run.phase === 'commander_draft') {
      const tierButtons =
        meta.highestDifficultyTier > 0
          ? `<div class="rh-row" style="gap:4px">
               <span class="rh-sub">TIER:</span>
               ${Array.from({ length: meta.highestDifficultyTier + 1 }, (_, t) => {
                 const active = meta.selectedDifficultyTier === t ? 'on' : '';
                 return `<button class="rh-btn-sm ${active}" data-tier="${t}">T${t} (+${t * 5} BPM)</button>`;
               }).join('')}
             </div>`
          : '';

      const cards = run.commanderChoices
        .map((c, idx) => {
          const arch = getCommanderArchetype(c.archetypeId);
          const spriteUrl = portraitForArchetype(c.archetypeId);
          return `
            <button class="rh-card ${arch.startingFamily}" data-pick-cmdr="${idx}">
              <div class="rh-portrait" style="background-image:url('${spriteUrl}')"></div>
              <div class="rh-card-body">
                <div class="rh-card-head">
                  <span>${c.name}</span>
                  <span>${arch.rarity.toUpperCase()}</span>
                </div>
                <div class="rh-sub">${c.title} · ${arch.specialty}</div>
                <div class="rh-up">+ ${c.trait.name}: ${c.trait.upside}</div>
                <div class="rh-down">− ${c.trait.downside}</div>
              </div>
            </button>
          `;
        })
        .join('');

      modalEl.innerHTML = `
        <div class="rh-panel">
          <div class="rh-panel-head">
            <div class="rh-portrait" style="background-image:url('./art/rhythm/orc_drummer.png')"></div>
            <div>
              <h2>SPACE ORC RHYTHM COMMANDER</h2>
              <div class="rh-sub">Draft 1 Commander for a 3-stage raid (100→124 BPM). March with <b>STRIKE</b> on beats 1 &amp; 3, <b>GUARD</b> cyan volleys, and when a call lights up, take your thumb to the field: tap, drag or swipe on its beat.</div>
            </div>
          </div>
          <div class="rh-row">
            <span class="rh-pill">WAR-SCRAP: ⚙ ${meta.warScrap}</span>
            <span class="rh-pill">BEST: ${'★'.repeat(meta.bestStars)}${'☆'.repeat(3 - meta.bestStars)}</span>
          </div>
          ${tierButtons}
          ${cards}
          <div class="rh-actions">
            <button class="rh-action-btn" id="rh-reroll" ${run.rerollsLeft <= 0 ? 'disabled' : ''}>REROLL (${run.rerollsLeft})</button>
            <button class="rh-action-btn" id="rh-open-camp">WAR-CAMP</button>
            <button class="rh-action-btn" id="rh-open-cal">CAL (${meta.calibrationMs >= 0 ? '+' : ''}${meta.calibrationMs}ms)</button>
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
        .map((b, idx) => {
          const lvl = boonLevel(run, b.id);
          const next = Math.min(b.maxLevel, lvl + 1);
          const famAfter = familyCount(run, b.family) + (lvl === 0 ? 1 : 0);
          const setNote =
            lvl === 0 && famAfter >= 2 && famAfter <= 3
              ? `<div class="rh-up">SET BONUS ${FAMILY_SYNERGIES[b.family][famAfter - 2] ?? ''}</div>`
              : '';
          return `
          <button class="rh-card ${b.family}" data-pick-boon="${idx}">
            <div class="rh-portrait" style="background-image:url('${familyPortrait(b.family)}')"></div>
            <div class="rh-card-body">
              <div class="rh-card-head">
                <span>${b.name}</span>
                <span class="rh-lvl">${lvl === 0 ? 'NEW' : `LV${lvl}→${next}`} · ${b.family.toUpperCase()}</span>
              </div>
              <div class="rh-sub">${b.desc}</div>
              <div class="rh-up">LV${next}: ${b.levels[next - 1] ?? ''}</div>
              ${setNote}
            </div>
          </button>
        `;
        })
        .join('');
      const micro = run.microBoons[run.microBoons.length - 1];
      const accPct = Math.round(getStageAccuracy(run) * 100);

      modalEl.innerHTML = `
        <div class="rh-panel">
          <h2>STAGE ${run.stageIndex + 1} CLEARED · WAR GOD BOON</h2>
          <div class="rh-row">
            <span class="rh-pill">ACCURACY ${accPct}%</span>
            ${micro ? `<span class="rh-pill" style="color:#4ade80">FREE: ${micro}</span>` : ''}
          </div>
          <div class="rh-fams">${familyRowHtml(run)}</div>
          <div class="rh-sub">
            Pick 1 run-only Boon for Stage ${nextStageNum} (repeat picks level up) — or <b>Cash Out</b> now to bank 100% of your ⚙ ${run.scrapPot} pot safely.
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
            Listen to the 100 BPM click (and watch the pixel ring) and tap 8 times on the beat. Saved automatically.
          </div>
          <div class="rh-row">
            <span class="rh-pill">AUDIO: ${meta.calibrationMs >= 0 ? '+' : ''}${meta.calibrationMs}ms</span>
            <span class="rh-pill">TAPS: ${samples.length} / 8</span>
          </div>
          <button class="rh-cal-pad" id="rh-cal-tap">TAP ON BEAT!</button>
          <div class="rh-actions">
            <button class="rh-action-btn" id="rh-cal-m10">AUDIO −10</button>
            <button class="rh-action-btn" id="rh-cal-p10">AUDIO +10</button>
          </div>
          <div class="rh-sub">Picture lag: nudge until the ring flashes exactly with the click.</div>
          <div class="rh-actions">
            <button class="rh-action-btn" id="rh-vis-m10">PICTURE −10</button>
            <span class="rh-pill">${meta.visualOffsetMs >= 0 ? '+' : ''}${meta.visualOffsetMs}ms</span>
            <button class="rh-action-btn" id="rh-vis-p10">PICTURE +10</button>
          </div>
          <div class="rh-actions">
            <button class="rh-action-btn primary" id="rh-cal-done">DONE</button>
          </div>
        </div>
      `;
      modalEl.querySelector<HTMLElement>('#rh-cal-tap')?.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        cb.onCalibrationTap(e.timeStamp);
      });
      modalEl
        .querySelector('#rh-cal-m10')
        ?.addEventListener('click', () => cb.onAdjustCalibrationMs(-10));
      modalEl
        .querySelector('#rh-cal-p10')
        ?.addEventListener('click', () => cb.onAdjustCalibrationMs(10));
      modalEl
        .querySelector('#rh-vis-m10')
        ?.addEventListener('click', () => cb.onAdjustVisualOffsetMs(-10));
      modalEl
        .querySelector('#rh-vis-p10')
        ?.addEventListener('click', () => cb.onAdjustVisualOffsetMs(10));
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
            <div class="rh-card-body">
              <div class="rh-card-head">
                <span>${u.name}</span>
                <span style="color:${u.purchased ? '#4ade80' : '#facc15'}">${u.levelText}</span>
              </div>
              <div class="rh-sub">${u.desc}</div>
            </div>
          </button>
        `,
        )
        .join('');

      modalEl.innerHTML = `
        <div class="rh-panel">
          <div class="rh-panel-head">
            <div class="rh-portrait" style="background-image:url('./art/rhythm/orc_boss.png')"></div>
            <div>
              <h2>WAR-CAMP · ⚙ ${meta.warScrap} SCRAP</h2>
              <div class="rh-sub">Unlock new Commanders, Boons, and modest War-Camp perks.</div>
            </div>
          </div>
          ${rows}
          <div class="rh-actions">
            <button class="rh-action-btn primary" id="rh-camp-back">BACK</button>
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
    const cashedOutEarly = won && run.stageIndex < 2;
    const total = Math.max(1, run.perfects + run.goods + run.misses);
    const accPct = Math.round(((run.perfects + run.goods * 0.6) / total) * 100);
    const starsStr = '★'.repeat(run.starsEarned) + '☆'.repeat(3 - run.starsEarned);
    const badges: string[] = [];
    if (run.assistUsed) badges.push('ASSIST MODE');
    if (run.suddenDeath) badges.push('SUDDEN DEATH (1★ CAP)');
    const log = run.moraleLog;
    const losses = (Object.keys(log.callMoraleLost) as QteKind[])
      .map((k) => ({ k, lost: log.callMoraleLost[k] ?? 0, fails: log.callFails[k] ?? 0 }))
      .sort((a, b) => b.lost - a.lost)
      .slice(0, 3)
      .map(
        (l) =>
          `${CALL_NAMES[l.k]}: ${l.fails > 0 ? `${l.fails} failed, ` : ''}−${Math.round(l.lost)}`,
      );
    if (log.marchMisses > 0) {
      losses.push(`March: ${log.marchMisses} missed beats, −${Math.round(log.marchMoraleLost)}`);
    }
    const lossHtml =
      !won && losses.length > 0
        ? `<div class="rh-loss"><b>WHAT ROUTED YOU</b><br/>${losses.join('<br/>')}</div>`
        : '';
    const boonList = run.boons.map((b) => `${b.name} LV${boonLevel(run, b.id)}`).join(', ');

    modalEl.innerHTML = `
      <div class="rh-panel">
        <div class="rh-panel-head">
          <div class="rh-portrait" style="background-image:url('${won ? './art/rhythm/orc_boss.png' : './art/rhythm/rival_boss.png'}')"></div>
          <div>
            <h2>${cashedOutEarly ? 'RAID CASHED OUT!' : won ? 'CAMPAIGN VICTORY!' : 'WARBAND ROUTED'} · ${starsStr}</h2>
            ${badges.length > 0 ? `<div class="rh-pill" style="margin-top:4px;display:inline-block">${badges.join(' · ')}</div>` : ''}
          </div>
        </div>
        <div class="rh-sub">
          Commander: <b>${run.commander?.name ?? 'Warboss'}</b> (${run.commander?.trait.name ?? ''})<br/>
          Accuracy: <b>${accPct}%</b> (${run.perfects}P / ${run.goods}G / ${run.misses}M)<br/>
          Max Combo: <b>${run.maxCombo}×</b> · Rescued Cells: <b>${run.rescuedCells}</b>${run.finaleTier > 0 ? ` · Finale Tier <b>${run.finaleTier}</b>` : ''}<br/>
          ${boonList ? `Boons: <b>${boonList}</b><br/>` : ''}
          War-Scrap Banked: <b style="color:#facc15">+⚙ ${run.bankedPayout}</b> (Total: ⚙ ${meta.warScrap})
        </div>
        ${lossHtml}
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

      setText(stageEl, `S${run.stageIndex + 1}·${run.bpm}`);
      setText(scrapEl, `⚙${run.scrapPot}`);
      setText(comboEl, `${run.combo}×`);

      const moralePct = Math.max(0, Math.min(100, (run.morale / Math.max(1, run.maxMorale)) * 100));
      moraleFill.style.width = `${moralePct.toFixed(1)}%`;
      moraleFill.classList.toggle('low', moralePct < 35);
      setText(moraleLbl, `MORALE ${Math.ceil(run.morale)}/${run.maxMorale}`);

      const threshold = getOverdriveThreshold(run);
      const heatPct = Math.max(0, Math.min(100, run.heat));
      heatFill.style.width = `${heatPct.toFixed(1)}%`;
      heatFill.classList.toggle('full', run.heat >= threshold);
      setText(heatLbl, `HEAT ${Math.floor(heatPct)}%`);

      const bossPct = Math.max(0, Math.min(100, (run.bossHp / Math.max(1, run.bossMaxHp)) * 100));
      bossFill.style.width = `${bossPct.toFixed(1)}%`;
      setText(bossLbl, `${run.bossLabel} · ${run.bossHp}/${run.bossMaxHp}`);

      assistBtn.classList.toggle('on', meta.assistMode);
      setText(assistBtn, meta.assistMode ? 'AST+' : 'AST');
      muteBtn.classList.toggle('warn', meta.muted);
      setText(muteBtn, meta.muted ? 'MUTE' : 'SFX');

      // 4 square pixel beat pips
      const beat = run.visualBeat;
      const pipIdx = ((Math.floor(beat) % 4) + 4) % 4;
      pips.forEach((p, idx) => p.classList.toggle('active', idx === pipIdx));

      // Live pixel Beat Highway directly above thumbs
      if (run.phase === 'playing' || run.phase === 'sudden_death' || run.phase === 'lull') {
        renderPixelBeatHighway(highwayCanvas, run);
      }

      // Strike pulse + dynamic Guard Parry / Hold cue highlight
      const beatFrac = beat - Math.floor(beat);
      const guardCue =
        run.phase === 'playing' || run.phase === 'sudden_death' ? getUpcomingGuardCue(run) : null;
      const resting =
        (run.phase === 'playing' || run.phase === 'sudden_death') && isMarchResting(run);
      strikeBtn.classList.toggle('rest', resting);
      strikeBtn.classList.toggle(
        'pulse',
        !resting && beatFrac < 0.22 && guardCue === null && Math.floor(beat) % 2 === 0,
      );
      strikeBtn.classList.toggle('yield', guardCue === 'parry');
      guardBtn.classList.toggle('cue', guardCue !== null);
      guardBtn.classList.toggle(
        'rest',
        (run.phase === 'playing' || run.phase === 'sudden_death') &&
          guardCue === null &&
          !run.guardHeld,
      );
      guardBtn.classList.toggle('pressed', run.guardHeld);
      // Count the player in: the cue lights a bar early, "NOW" only on the last beat.
      const guardCall = guardCue ? getUpcomingGuardCall(run) : null;
      const actionBeat = guardCall
        ? guardCall.spec.kind === 'hold_counter' && !guardCall.holding
          ? guardCall.resolveBeat - guardCall.spec.durationBeats
          : guardCall.resolveBeat
        : 0;
      const beatsLeft = Math.ceil(actionBeat - run.visualBeat - 0.05);
      const countIn = beatsLeft >= 1 ? ` IN ${beatsLeft}` : ' NOW!';
      if (guardCue === 'parry') {
        setText(guardTitleEl, `PARRY${countIn}`);
        setText(guardSubEl, 'TAP GUARD ON BEAT [K]');
      } else if (guardCue === 'hold') {
        setText(guardTitleEl, guardCall?.holding ? `RELEASE${countIn}` : `HOLD${countIn}`);
        setText(guardSubEl, 'ABSORB BARRAGE [K]');
      } else {
        setText(guardTitleEl, 'GUARD / HOLD');
        setText(guardSubEl, 'PARRY OR HOLD [K]');
      }

      const famSig = run.boons.map((b) => b.id).join(',');
      if (famSig !== lastFamSig) {
        lastFamSig = famSig;
        famsEl.innerHTML = familyRowHtml(run);
      }

      const ready = run.heat >= threshold;
      overdriveBtn.classList.toggle('ready', ready);
      setText(
        overdriveBtn,
        ready
          ? '⚡ FIRE OVERDRIVE ROK-DROP!! [SPACE]'
          : `OVERDRIVE ROK-DROP · ${Math.floor(run.heat)}/${threshold} HEAT`,
      );

      if (cb.isPausedForAudio()) {
        bannerEl.classList.remove('hidden', 'good');
        bannerEl.classList.add('warn');
        setText(bannerEl, 'PAUSED · TAP TO RESUME AUDIO');
      } else if (run.banner) {
        bannerEl.classList.remove('hidden', 'warn', 'good');
        if (run.banner.tone === 'warn') bannerEl.classList.add('warn');
        if (run.banner.tone === 'good') bannerEl.classList.add('good');
        setText(bannerEl, run.banner.text);
      } else {
        bannerEl.classList.add('hidden');
      }

      if (run.suggestedOffsetDeltaMs !== null && run.phase === 'playing') {
        nudgeEl.classList.remove('hidden');
        const dir = run.suggestedOffsetDeltaMs > 0 ? 'late' : 'early';
        setText(nudgeText, `Tapping ~${Math.abs(run.suggestedOffsetDeltaMs)}ms ${dir} — Adjust?`);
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
