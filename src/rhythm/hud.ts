/**
 * Zero-Beat-Bar Arcade HUD & LEFT / BOTH / RIGHT Touch Deck for Battlefield-as-Note-Highway.
 *
 * - Slim 2-row top console (Stage + Song progress %, Warband Morale gauge, Scrap, Combo, Heat)
 * - ZERO separate Beat Bar — eyes stay 100% locked on the 2-lane battlefield Strike Line!
 * - Big responsive `◀ LEFT | BOTH | RIGHT ▶` arcade pads supporting multi-touch holds & chords.
 */
import { FAMILY_SYNERGIES } from './content';
import { getCommanderArchetype, listWarCampUpgrades, type MetaUpgradeId } from './meta';
import {
  boonLevel,
  familyCount,
  getActiveQte,
  getCurrentStage,
  getOverdriveThreshold,
  getStageAccuracy,
  isInStealthSilence,
} from './sim';
import type { BoonFamily, LaneSide, MetaSaveState, NoteLane, RhythmRunState } from './types';

const FAMILIES: readonly BoonFamily[] = ['brutality', 'cunning', 'rhythm'];
const FAMILY_SHORT: Readonly<Record<BoonFamily, string>> = {
  brutality: 'BRU',
  cunning: 'CUN',
  rhythm: 'RHY',
};

function familyPortrait(family: BoonFamily): string {
  if (family === 'brutality') return './art/rhythm/portrait_ironjaw.png';
  if (family === 'cunning') return './art/rhythm/portrait_stalker.png';
  return './art/rhythm/portrait_voltgrip.png';
}

function portraitForArchetype(archetypeId: string): string {
  if (archetypeId === 'sneak_boss') return './art/rhythm/portrait_stalker.png';
  if (archetypeId === 'scrap_mek') return './art/rhythm/portrait_voltgrip.png';
  return './art/rhythm/portrait_ironjaw.png';
}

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
  onLaneDown(lane: NoteLane, timeStamp: number): void;
  onLaneUp(lane: LaneSide, timeStamp: number): void;
  onParry(lane: NoteLane, timeStamp: number): void;
  isPlasmaAwaiting(lane: LaneSide, timeStamp: number): boolean;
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
  isPausedForAudio(): boolean;
}

export interface RhythmHudController {
  sync(): void;
  destroy(): void;
}

const STYLE_ID = 'rhythm-hud-style';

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
    .rh-top {
      pointer-events: auto;
      background: linear-gradient(180deg, #1b222c 0%, #11161d 100%);
      border: 2px solid #05070a;
      box-shadow: inset 2px 2px 0 #526175, inset -2px -2px 0 #080b0f, 0 3px 0 #05070a;
      padding: 4px 6px;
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
    .rh-morale {
      position: relative; display: inline-block; width: 74px; height: 16px;
      background: #1e293b; border: 2px solid #05070a;
      box-shadow: inset 1px 1px 0 #0b0f14;
    }
    .rh-morale-fill { position: absolute; left: 0; top: 0; bottom: 0; background: #ef4444; }
    .rh-morale-fill.ok { background: #22c55e; }
    .rh-morale-fill.mid { background: #eab308; }
    .rh-morale-lbl {
      position: absolute; inset: 0; text-align: center;
      font: 900 10px/16px ui-monospace, monospace; color: #f8fafc;
      text-shadow: 1px 1px 0 #05070a;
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

    .rh-meters { display: grid; grid-template-columns: 1fr 1fr; gap: 5px; }
    .rh-meter {
      background: #0a0d12;
      border: 2px solid #05070a;
      box-shadow: inset 1px 1px 0 #26303d;
      height: 13px; position: relative; overflow: hidden;
    }
    .rh-meter-fill { height: 100%; width: 0%; }
    .rh-meter-fill.heat {
      background: repeating-linear-gradient(90deg, #facc15 0 6px, #0a0d12 6px 8px);
    }
    .rh-meter-fill.heat.full {
      background: repeating-linear-gradient(90deg, #f97316 0 6px, #fde047 6px 8px);
    }
    .rh-meter-fill.song {
      background: repeating-linear-gradient(90deg, #dc2626 0 6px, #0a0d12 6px 8px);
    }
    .rh-meter-lbl {
      position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
      font-size: 8px; font-weight: 900; letter-spacing: 0.04em;
      text-shadow: 1px 1px 0 #05070a, -1px 0 0 #05070a, 0 -1px 0 #05070a;
    }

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

    /* Bottom Arcade Pad Deck (ZERO separate Beat Bar!) */
    .rh-deck {
      pointer-events: auto;
      display: flex; flex-direction: column; gap: 5px;
      padding-bottom: 2px;
    }
    .rh-overdrive {
      width: 100%; padding: 6px 8px; cursor: pointer;
      font: 900 11px/1 ui-monospace, monospace; letter-spacing: 0.05em;
      background: linear-gradient(180deg, #242e3b 0%, #151b23 100%); color: #94a3b8;
      border: 2px solid #05070a;
      box-shadow: inset 2px 2px 0 #475569, inset -2px -2px 0 #0a0d12, 0 3px 0 #05070a;
    }
    .rh-overdrive.ready {
      background: repeating-linear-gradient(
        -45deg,
        #ea580c 0 10px,
        #c2410c 10px 20px
      );
      color: #fefce8;
      box-shadow: inset 2px 2px 0 #fde047, inset -2px -2px 0 #7c2d12, 0 3px 0 #05070a, 0 0 10px rgba(249, 115, 22, 0.55);
      text-shadow: 1px 1px 0 #431407, -1px 0 0 #431407;
    }
    .rh-overdrive.ready:active { transform: translateY(2px); }

    .rh-pad-row { display: grid; grid-template-columns: 1.18fr 0.88fr 1.18fr; gap: 5px; }
    .rh-pad {
      height: 76px; cursor: pointer; touch-action: none;
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
      font-family: ui-monospace, monospace; user-select: none; -webkit-user-select: none;
      border: 2px solid #05070a;
      box-shadow: inset 2px 2px 0 rgba(255, 255, 255, 0.28), inset -2px -2px 0 rgba(0, 0, 0, 0.72), 0 4px 0 #05070a;
    }
    .rh-pad:active, .rh-pad.held {
      transform: translateY(3px);
      box-shadow: inset 2px 2px 0 #fef08a, 0 1px 0 #05070a;
    }
    .rh-pad.left { background: linear-gradient(180deg, #a62020 0%, #6e1212 100%); color: #fef2f2; }
    .rh-pad.left.held { background: linear-gradient(180deg, #ef4444 0%, #b91c1c 100%); }
    .rh-pad.both { background: linear-gradient(180deg, #334155 0%, #1e293b 100%); color: #e2e8f0; }
    .rh-pad.both.parry-hot {
      background: linear-gradient(180deg, #38bdf8 0%, #0284c7 100%); color: #05070a;
      box-shadow: inset 2px 2px 0 #e0f2fe, inset -2px -2px 0 #075985, 0 4px 0 #05070a, 0 0 10px rgba(56, 189, 248, 0.65);
    }
    .rh-pad.both.hot {
      background: linear-gradient(180deg, #eab308 0%, #a16207 100%); color: #07090c;
      box-shadow: inset 2px 2px 0 #fef9c3, inset -2px -2px 0 #713f12, 0 4px 0 #05070a, 0 0 8px rgba(250, 204, 21, 0.5);
    }
    .rh-pad.both.stealth-wait {
      background: linear-gradient(180deg, #450a0a 0%, #1c0707 100%); color: #fca5a5;
      box-shadow: inset 2px 2px 0 #ef4444, inset -2px -2px 0 #05070a, 0 4px 0 #05070a;
    }
    .rh-pad.both.ambush-hot {
      background: linear-gradient(180deg, #22c55e 0%, #15803d 100%); color: #05070a;
      box-shadow: inset 2px 2px 0 #bbf7d0, inset -2px -2px 0 #052e16, 0 4px 0 #05070a, 0 0 10px rgba(74, 222, 128, 0.65);
    }
    .rh-pad.right { background: linear-gradient(180deg, #0e6494 0%, #083854 100%); color: #f0f9ff; }
    .rh-pad.right.held { background: linear-gradient(180deg, #38bdf8 0%, #0284c7 100%); }
    .rh-pad-title {
      font-size: 14px; font-weight: 900; letter-spacing: 0.04em;
      text-shadow: 2px 2px 0 #05070a;
    }
    .rh-pad.both.hot .rh-pad-title,
    .rh-pad.both.parry-hot .rh-pad-title,
    .rh-pad.both.ambush-hot .rh-pad-title { text-shadow: none; }
    .rh-pad-sub { font-size: 8px; font-weight: 900; letter-spacing: 0.03em; opacity: 0.9; }

    /* Retro Pixel Modals */
    .rh-modal {
      position: fixed; inset: 0; pointer-events: auto; z-index: 40;
      background: rgba(5, 7, 10, 0.84);
      display: flex; align-items: center; justify-content: center; padding: 10px;
      overflow-y: auto;
    }
    .rh-panel {
      width: 100%; max-width: 410px; max-height: 92vh; overflow-y: auto;
      background: linear-gradient(180deg, #1b222c 0%, #10141a 100%);
      border: 2px solid #05070a;
      box-shadow: inset 2px 2px 0 #5b6a7d, inset -2px -2px 0 #080a0e, 0 6px 0 #05070a;
      padding: 10px; box-sizing: border-box;
      display: flex; flex-direction: column; gap: 8px;
    }
    /* Splash art is 256x144: shown at exactly 1 CSS px per art px (2 or 3 device px on
       phones) so pixelated scaling never mixes 2- and 3-pixel-wide art pixels. */
    .rh-marquee {
      margin: 0; text-align: center;
      font-size: 15px; font-weight: 900; letter-spacing: 0.06em;
      color: #facc15; white-space: nowrap;
      text-shadow: 2px 2px 0 #05070a, -1px -1px 0 #451a03, 0 0 8px rgba(249, 115, 22, 0.55);
    }
    .rh-splash-wrap {
      position: relative; width: 256px; height: 144px; margin: 0 auto; overflow: hidden;
      border: 2px solid #05070a;
      box-shadow: 0 3px 0 #05070a;
      background: #090c10; flex-shrink: 0;
    }
    .rh-splash-wrap::after {
      content: ''; position: absolute; inset: 0;
      border: 1px solid #ca8a04; pointer-events: none;
    }
    .rh-splash {
      width: 256px; height: 144px; display: block;
      image-rendering: pixelated; image-rendering: crisp-edges;
    }
    .rh-panel-head { display: flex; align-items: center; gap: 10px; }
    .rh-panel h2 {
      margin: 0; font-size: 15px; font-weight: 900; letter-spacing: 0.05em;
      color: #facc15; text-shadow: 2px 2px 0 #05070a;
    }
    .rh-sub { font-size: 11px; color: #cbd5e1; line-height: 1.38; }
    /* Portraits are 64x64 art: drawn 1:1 (never downscaled, which drops pixel rows). */
    .rh-portrait {
      width: 64px; height: 64px; box-sizing: content-box; flex-shrink: 0;
      background-color: #0b0f14; background-repeat: no-repeat;
      background-position: center; background-size: 64px 64px;
      image-rendering: pixelated; image-rendering: crisp-edges;
      border: 2px solid #05070a;
      box-shadow: inset 1px 1px 0 #ca8a04, inset -1px -1px 0 #07090c, 0 2px 0 #05070a;
    }
    .rh-card {
      text-align: left; cursor: pointer; width: 100%;
      background: #1d2530; border: 2px solid #05070a;
      box-shadow: inset 2px 2px 0 #3f4b59, inset -2px -2px 0 #0c1016, 0 3px 0 #05070a;
      padding: 8px; color: #f8fafc; font-family: inherit;
      display: flex; align-items: center; gap: 9px;
    }
    .rh-card:hover { background: #263242; box-shadow: inset 2px 2px 0 #facc15, inset -2px -2px 0 #0c1016, 0 3px 0 #05070a; }
    .rh-card:active { transform: translateY(2px); }
    .rh-card.brutality { border-left: 5px solid #dc2626; }
    .rh-card.cunning { border-left: 5px solid #0284c7; }
    .rh-card.rhythm { border-left: 5px solid #a855f7; }
    .rh-fams { display: flex; gap: 3px; justify-content: center; }
    .rh-fam { font: 900 8px/1 ui-monospace, monospace; padding: 2px 4px; background: #0a0e14; color: #64748b; border: 1px solid #1d2530; }
    .rh-fam.set.brutality { color: #fca5a5; border-color: #dc2626; }
    .rh-fam.set.cunning { color: #7dd3fc; border-color: #0284c7; }
    .rh-fam.set.rhythm { color: #d8b4fe; border-color: #a855f7; }
    .rh-lvl { color: #facc15; font-size: 10px; font-weight: 900; }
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
    .rh-action-btn:active { transform: translateY(2px); }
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
              <span class="rh-pill" id="rh-stage">S1·108</span>
              <span class="rh-morale" title="Warband Morale">
                <span class="rh-morale-fill" id="rh-morale-fill"></span>
                <span class="rh-morale-lbl" id="rh-morale-lbl">♥ 100</span>
              </span>
              <span class="rh-pill" id="rh-scrap">⚙0</span>
              <span class="rh-pill" id="rh-combo">0×</span>
              <div class="rh-row" style="gap:3px">
                <button class="rh-btn-sm" id="rh-assist" title="Assist Mode">AST</button>
                <button class="rh-btn-sm" id="rh-cal" title="Calibrate">CAL</button>
                <button class="rh-btn-sm" id="rh-mute" title="Mute">SFX</button>
                <button class="rh-btn-sm" id="rh-ops" title="Back to Missions">OPS</button>
              </div>
            </div>
            <div class="rh-meters">
              <div class="rh-meter">
                <div class="rh-meter-fill heat" id="rh-heat-fill"></div>
                <div class="rh-meter-lbl" id="rh-heat-lbl">HEAT 0%</div>
              </div>
              <div class="rh-meter">
                <div class="rh-meter-fill song" id="rh-song-fill"></div>
                <div class="rh-meter-lbl" id="rh-song-lbl">SONG 0%</div>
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
          <div class="rh-pad-row">
            <button class="rh-pad left" id="rh-left">
              <span class="rh-pad-title">◀ LEFT</span>
              <span class="rh-pad-sub">STRIKE / ↑ PARRY [A]</span>
            </button>
            <button class="rh-pad both" id="rh-both">
              <span class="rh-pad-title" id="rh-both-title">⬆ PARRY</span>
              <span class="rh-pad-sub" id="rh-both-sub">PARRY / SLAM [W/S]</span>
            </button>
            <button class="rh-pad right" id="rh-right">
              <span class="rh-pad-title">RIGHT ▶</span>
              <span class="rh-pad-sub">STRIKE / ↑ PARRY [D]</span>
            </button>
          </div>
        </div>
      </div>
      <div class="rh-modal hidden" id="rh-modal"></div>
    </div>
  `;

  const stageEl = req<HTMLSpanElement>(root, '#rh-stage');
  const moraleFillEl = req<HTMLSpanElement>(root, '#rh-morale-fill');
  const moraleLblEl = req<HTMLSpanElement>(root, '#rh-morale-lbl');
  const scrapEl = req<HTMLSpanElement>(root, '#rh-scrap');
  const comboEl = req<HTMLSpanElement>(root, '#rh-combo');
  const heatFill = req<HTMLDivElement>(root, '#rh-heat-fill');
  const heatLbl = req<HTMLDivElement>(root, '#rh-heat-lbl');
  const songFill = req<HTMLDivElement>(root, '#rh-song-fill');
  const songLbl = req<HTMLDivElement>(root, '#rh-song-lbl');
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
  const leftBtn = req<HTMLButtonElement>(root, '#rh-left');
  const bothBtn = req<HTMLButtonElement>(root, '#rh-both');
  const bothTitleEl = req<HTMLSpanElement>(root, '#rh-both-title');
  const bothSubEl = req<HTMLSpanElement>(root, '#rh-both-sub');
  const rightBtn = req<HTMLButtonElement>(root, '#rh-right');
  const modalEl = req<HTMLDivElement>(root, '#rh-modal');

  let lastMoraleSig = '';
  let lastModalSignature = '';

  assistBtn.addEventListener('click', () => cb.onToggleAssist());
  calBtn.addEventListener('click', () => cb.onOpenCalibration());
  muteBtn.addEventListener('click', () => cb.onToggleMute());
  opsBtn.addEventListener('click', () => cb.onExitToMissions());
  nudgeFix.addEventListener('click', () => cb.onApplyAutoCalibration());
  overdriveBtn.addEventListener('click', () => cb.onOverdrive());

  const bindLanePad = (btn: HTMLButtonElement, lane: LaneSide): void => {
    const activePointers = new Map<
      number,
      { startY: number; downTime: number; deferredPlasma: boolean; parried: boolean }
    >();
    const hasHoldPointer = (): boolean => {
      for (const p of activePointers.values()) {
        if (!p.deferredPlasma) return true;
      }
      return false;
    };
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.setPointerCapture?.(e.pointerId);
      const deferredPlasma = cb.isPlasmaAwaiting(lane, e.timeStamp);
      activePointers.set(e.pointerId, {
        startY: e.clientY,
        downTime: e.timeStamp,
        deferredPlasma,
        parried: false,
      });
      if (!deferredPlasma) cb.onLaneDown(lane, e.timeStamp);
    });
    btn.addEventListener('pointermove', (e) => {
      const st = activePointers.get(e.pointerId);
      if (!st || st.parried) return;
      if (st.startY - e.clientY >= 22) {
        st.parried = true;
        cb.onParry(lane, Math.min(e.timeStamp, st.downTime + 45));
      }
    });
    const up = (e: PointerEvent): void => {
      const st = activePointers.get(e.pointerId);
      if (!st) return;
      activePointers.delete(e.pointerId);
      if (st.deferredPlasma && !st.parried) {
        cb.onLaneDown(lane, st.downTime);
        return;
      }
      if (!st.deferredPlasma && !hasHoldPointer()) cb.onLaneUp(lane, e.timeStamp);
    };
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
  };
  bindLanePad(leftBtn, 'left');
  bindLanePad(rightBtn, 'right');

  bothBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    cb.onParry('both', e.timeStamp);
  });

  const renderModal = (run: RhythmRunState, meta: MetaSaveState): void => {
    const showModal =
      run.phase === 'commander_draft' ||
      run.phase === 'lull' ||
      run.phase === 'calibrating' ||
      run.phase === 'victory' ||
      run.phase === 'defeat' ||
      run.phase === 'war_camp';

    modalEl.classList.toggle('hidden', !showModal);
    deckEl.style.visibility = run.phase === 'playing' ? 'visible' : 'hidden';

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
          return `
            <button class="rh-card ${arch.startingFamily}" data-pick-cmdr="${idx}">
              <div class="rh-portrait" style="background-image:url('${portraitForArchetype(c.archetypeId)}')"></div>
              <div class="rh-card-body">
                <div class="rh-card-head">
                  <span>${c.name}</span>
                  <span>${arch.rarity.toUpperCase()} · ♥${arch.startingMorale}</span>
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
          <h2 class="rh-marquee">SPACE ORC RHYTHM COMMANDER</h2>
          <div class="rh-splash-wrap">
            <img class="rh-splash" src="./art/rhythm/splash_warband.png" alt="Space Orc Warband" />
          </div>
          <div class="rh-sub">Tap <b>LEFT/RIGHT</b> to cleave Troopers, <b>FLICK UP</b> or tap <b>⬆ PARRY</b> to deflect cyan Plasma, <b>HOLD</b> Bunkers, answer <b>QTE Clashes</b>, and dodge red <b>×</b> Mines!</div>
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
              ? `<div class="rh-up">SET BONUS · ${FAMILY_SYNERGIES[b.family][famAfter - 2] ?? ''}</div>`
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
      const accPct = Math.round(getStageAccuracy(run) * 100);
      const micro = run.microBoons[run.microBoons.length - 1];

      modalEl.innerHTML = `
        <div class="rh-panel">
          <h2>STAGE ${run.stageIndex + 1} CLEARED · WAR GOD BOON</h2>
          <div class="rh-row">
            <span class="rh-pill">MORALE ${Math.ceil(run.morale)}/${run.maxMorale}</span>
            <span class="rh-pill">ACCURACY ${accPct}%</span>
            ${micro ? `<span class="rh-pill" style="color:#4ade80">${micro}</span>` : ''}
          </div>
          <div class="rh-fams">${familyRowHtml(run)}</div>
          <div class="rh-sub">Pick 1 Boon for Stage ${nextStageNum} — or Cash Out 100% of your ⚙ ${run.scrapPot} pot safely.</div>
          ${cards}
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
          <div class="rh-sub">Listen to the 100 BPM click and tap 8 times on the beat. Saved automatically.</div>
          <div class="rh-row">
            <span class="rh-pill">AUDIO: ${meta.calibrationMs >= 0 ? '+' : ''}${meta.calibrationMs}ms</span>
            <span class="rh-pill">TAPS: ${samples.length} / 8</span>
          </div>
          <button class="rh-cal-pad" id="rh-cal-tap">TAP ON BEAT!</button>
          <div class="rh-actions">
            <button class="rh-action-btn" id="rh-cal-m10">AUDIO −10</button>
            <button class="rh-action-btn" id="rh-cal-p10">AUDIO +10</button>
          </div>
          <div class="rh-sub">Picture lag: nudge until notes hit the Strike Line right on the audio beat.</div>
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
            <div class="rh-portrait" style="background-image:url('./art/rhythm/portrait_ironjaw.png')"></div>
            <div>
              <h2>WAR-CAMP · ⚙ ${meta.warScrap} SCRAP</h2>
              <div class="rh-sub">Unlock new Commanders, Boons, and War-Camp perks.</div>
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
    const accPct = Math.round(((run.perfects + run.goods * 0.65) / total) * 100);
    const starsStr = '★'.repeat(run.starsEarned) + '☆'.repeat(3 - run.starsEarned);
    const boonList = run.boons.map((b) => `${b.name} LV${boonLevel(run, b.id)}`).join(', ');

    const endPortrait = won
      ? portraitForArchetype(run.commander?.archetypeId ?? 'ironjaw')
      : './art/rhythm/portrait_sovereign.png';
    const endSplash = won ? './art/rhythm/splash_victory.png' : './art/rhythm/splash_warband.png';
    const endHeading = `${cashedOutEarly ? 'RAID CASHED OUT!' : won ? 'CAMPAIGN VICTORY!' : 'WARBAND ROUTED'} · ${starsStr}`;

    modalEl.innerHTML = `
      <div class="rh-panel">
        <h2 class="rh-marquee">${endHeading}</h2>
        <div class="rh-splash-wrap">
          <img class="rh-splash" src="${endSplash}" alt="${won ? 'Warband Victory' : 'Warband Routed'}" />
        </div>
        <div class="rh-panel-head">
          <div class="rh-portrait" style="background-image:url('${endPortrait}')"></div>
          <div class="rh-sub">
            Commander: <b>${run.commander?.name ?? 'Warboss'}</b> (${run.commander?.trait.name ?? ''})<br/>
            Accuracy: <b>${accPct}%</b> (${run.perfects}P / ${run.goods}G / ${run.misses}M) · Max Combo: <b>${run.maxCombo}×</b><br/>
            Cells Freed: <b>${run.rescuedCells}</b> · Morale Left: <b>${Math.ceil(run.morale)}/${run.maxMorale}</b><br/>
            ${boonList ? `Boons: <b>${boonList}</b><br/>` : ''}
            War-Scrap Banked: <b style="color:#facc15">+⚙ ${run.bankedPayout}</b> (Total: ⚙ ${meta.warScrap})
            ${run.assistUsed ? `<br/><span class="rh-pill" style="margin-top:4px;display:inline-block">ASSIST MODE</span>` : ''}
          </div>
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
      const stage = getCurrentStage(run);

      setText(stageEl, `S${run.stageIndex + 1}·${run.bpm}`);
      setText(scrapEl, `⚙${run.scrapPot}`);
      setText(comboEl, `${run.combo}×`);

      const moraleSig = `${Math.ceil(run.morale)}/${run.maxMorale}`;
      if (moraleSig !== lastMoraleSig) {
        lastMoraleSig = moraleSig;
        const frac = Math.max(0, Math.min(1, run.morale / Math.max(1, run.maxMorale)));
        moraleFillEl.style.width = `${(frac * 100).toFixed(1)}%`;
        moraleFillEl.classList.toggle('ok', frac >= 0.6);
        moraleFillEl.classList.toggle('mid', frac >= 0.3 && frac < 0.6);
        setText(moraleLblEl, `♥ ${Math.ceil(run.morale)}`);
      }

      const threshold = getOverdriveThreshold(run);
      const heatPct = Math.max(0, Math.min(100, (run.heat / Math.max(1, threshold)) * 100));
      heatFill.style.width = `${heatPct.toFixed(1)}%`;
      const ready = run.heat >= threshold;
      heatFill.classList.toggle('full', ready || run.feverBeatsLeft > 0);
      setText(
        heatLbl,
        run.feverBeatsLeft > 0
          ? 'WAAAGH! FEVER!'
          : ready
            ? 'ROK-DROP READY!'
            : `HEAT ${Math.floor(run.heat)}/${threshold}`,
      );

      const songPct = Math.max(
        0,
        Math.min(100, (run.stageBeat / Math.max(1, stage.totalBeats)) * 100),
      );
      songFill.style.width = `${songPct.toFixed(1)}%`;
      setText(
        songLbl,
        run.bossHp <= 0
          ? `${stage.bossLabel} · BREACHED 2×`
          : `${stage.bossLabel} · ${Math.floor(songPct)}%`,
      );

      assistBtn.classList.toggle('on', meta.assistMode);
      setText(assistBtn, meta.assistMode ? 'AST+' : 'AST');
      muteBtn.classList.toggle('warn', meta.muted);
      setText(muteBtn, meta.muted ? 'MUTE' : 'SFX');

      leftBtn.classList.toggle('held', run.leftHeld || run.leftFlash > 0.25);
      rightBtn.classList.toggle('held', run.rightHeld || run.rightFlash > 0.25);

      const activeQte = getActiveQte(run);
      const stealthWait = isInStealthSilence(run);
      const ambushReady = Boolean(
        activeQte && activeQte.kind === 'stealth' && !activeQte.spotted && !stealthWait,
      );
      const plasmaApproaching =
        !activeQte &&
        run.notes.some(
          (n) =>
            n.state === 'active' &&
            n.kind === 'plasma' &&
            n.beat >= run.visualBeat - 0.15 &&
            n.beat <= run.visualBeat + 1.35,
        );
      const bothApproaching =
        (!activeQte &&
          run.notes.some(
            (n) =>
              n.state === 'active' &&
              n.lane === 'both' &&
              n.beat >= run.visualBeat - 0.15 &&
              n.beat <= run.visualBeat + 1.25,
          )) ||
        Boolean(activeQte && activeQte.kind === 'mash');
      const finaleStep =
        activeQte?.kind === 'finale'
          ? activeQte.steps.find((s) => s.state === 'active')
          : undefined;

      bothBtn.classList.toggle('stealth-wait', stealthWait);
      bothBtn.classList.toggle('ambush-hot', ambushReady);
      bothBtn.classList.toggle(
        'parry-hot',
        !stealthWait && !ambushReady && (plasmaApproaching || finaleStep?.verb === 'parry'),
      );
      bothBtn.classList.toggle(
        'hot',
        !stealthWait &&
          !ambushReady &&
          !plasmaApproaching &&
          (bothApproaching || finaleStep?.verb === 'both'),
      );

      if (stealthWait) {
        setText(bothTitleEl, 'HOLD FIRE');
        setText(bothSubEl, 'WAIT FOR BEAT 4!');
      } else if (ambushReady) {
        setText(bothTitleEl, 'AMBUSH!');
        setText(bothSubEl, 'SLAM CELL NOW!');
      } else if (activeQte?.kind === 'mash') {
        setText(bothTitleEl, `MASH ${activeQte.hits}/${activeQte.targetHits}`);
        setText(bothSubEl, 'L ↔ R OR CENTER!');
      } else if (activeQte?.kind === 'chain') {
        setText(bothTitleEl, 'ZIGZAG!');
        setText(bothSubEl, 'SWIPE OR L↔R!');
      } else if (finaleStep) {
        setText(bothTitleEl, finaleStep.label);
        setText(bothSubEl, `USE ${finaleStep.verb.toUpperCase()}!`);
      } else if (plasmaApproaching) {
        setText(bothTitleEl, '⬆ PARRY!');
        setText(bothSubEl, 'FLICK UP / TAP [W]');
      } else if (bothApproaching) {
        setText(bothTitleEl, '💥 SLAM!');
        setText(bothSubEl, 'BOTH / CENTER [S]');
      } else {
        setText(bothTitleEl, '⬆ PARRY');
        setText(bothSubEl, 'PARRY / SLAM [W/S]');
      }

      overdriveBtn.classList.toggle('ready', ready);
      setText(
        overdriveBtn,
        ready
          ? '⚡ FIRE OVERDRIVE ROK-DROP!! [SPACE]'
          : run.feverBeatsLeft > 0
            ? `🔥 WAAAGH! FEVER ACTIVE (${Math.ceil(run.feverBeatsLeft)} BEATS)`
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
