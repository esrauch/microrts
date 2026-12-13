/**
 * Patapon-Style Arcade HUD & Two-Drum Touch Deck (`DUM` / `KA`) for Space Orc Rhythm Commander.
 *
 * - 4-pip Bar Clock coloured by Call / Response / Call-Out / Silence
 * - Fading Command Card (each entry fades after 3 clean uses, returns if fumbled)
 * - Enemy Call-Out Pattern Panel (`DUM`/`KA` icons or `SILENCE!`)
 * - Stall indicator ("THE WARBAND HESITATES")
 * - Pre-run Commander Draft with 256×144 splash, 64×64 portraits & 3-slot Squad Picker
 */
import { livingUnits } from './battle';
import { COMMAND_SPECS, isCommandMastered } from './chant';
import { FAMILY_SYNERGIES, getUnitClassSpec } from './content';
import {
  getActiveClassGearRank,
  getCommanderArchetype,
  getMaxGearRankForTier,
  listWarCampUpgrades,
  type MetaUpgradeId,
} from './meta';
import { boonLevel, familyCount, getCurrentStage, getFeverThreshold } from './sim';
import type {
  BoonFamily,
  CommandId,
  DrumId,
  MetaSaveState,
  RhythmRunState,
  UnitClassId,
} from './types';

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

function drumDotsHtml(pattern: readonly [DrumId, DrumId, DrumId]): string {
  return pattern.map((d) => `<span class="rh-dot ${d}">${d === 'dum' ? 'D' : 'K'}</span>`).join('');
}

export interface RhythmHudCallbacks {
  getRun(): RhythmRunState;
  getMeta(): MetaSaveState;
  getCalibrationSamples(): readonly number[];
  onDrum(drum: DrumId, timeStamp: number): void;
  onCycleSquadSlot(slot: 0 | 1 | 2): void;
  onSelectCommander(index: number): void;
  onRerollCommanders(): void;
  onSelectDifficultyTier(tier: number): void;
  onPickLullBoon(index: number): void;
  onReinforceAtLull(): void;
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
      position: relative; display: inline-block; width: 72px; height: 16px;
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
    .rh-btn-sm.on { background: #14532d; color: #bbf7d0; }
    .rh-btn-sm.warn { background: #7c2d12; color: #fed7aa; }

    .rh-meters { display: grid; grid-template-columns: 1fr 1fr; gap: 5px; }
    .rh-meter {
      background: #0a0d12; border: 2px solid #05070a;
      box-shadow: inset 1px 1px 0 #26303d;
      height: 13px; position: relative; overflow: hidden;
    }
    .rh-meter-fill { height: 100%; width: 0%; }
    .rh-meter-fill.fever { background: repeating-linear-gradient(90deg, #facc15 0 6px, #0a0d12 6px 8px); }
    .rh-meter-fill.fever.hot { background: repeating-linear-gradient(90deg, #f97316 0 6px, #fde047 6px 8px); }
    .rh-meter-fill.prog { background: repeating-linear-gradient(90deg, #38bdf8 0 6px, #0a0d12 6px 8px); }
    .rh-meter-lbl {
      position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
      font-size: 8px; font-weight: 900; letter-spacing: 0.04em;
      text-shadow: 1px 1px 0 #05070a, -1px 0 0 #05070a;
    }

    /* Spatial 4-Beat Convergence Bar directly above the drums (never shakes!) */
    .rh-clock {
      padding: 5px 6px 6px;
      display: flex; flex-direction: column; gap: 4px;
      background: #10151c; border: 2px solid #05070a;
      box-shadow: inset 1px 1px 0 #3f4b59, 0 2px 0 #05070a;
    }
    .rh-clock.call { border-color: #facc15; background: #1c1709; }
    .rh-clock.response { border-color: #22c55e; background: #0b1c12; }
    .rh-clock.callout { border-color: #38bdf8; background: #081e2e; }
    .rh-clock.silence { border-color: #ef4444; background: #260a0a; }
    .rh-clock-head {
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
    }
    .rh-clock-lbl { font-size: 10px; font-weight: 900; letter-spacing: 0.04em; color: #fef08a; }
    .rh-clock.response .rh-clock-lbl { color: #86efac; }
    .rh-clock.callout .rh-clock-lbl { color: #7dd3fc; }
    .rh-clock.silence .rh-clock-lbl { color: #fca5a5; }
    .rh-timing-wrap { display: flex; align-items: center; gap: 5px; }
    .rh-timing-lbl {
      font-size: 9px; font-weight: 900; color: #94a3b8;
      min-width: 72px; text-align: right; letter-spacing: 0.02em;
    }
    .rh-timing-lbl.perfect { color: #fef08a; }
    .rh-timing-lbl.good { color: #86efac; }
    .rh-timing-lbl.miss { color: #f87171; }
    .rh-timing-bar {
      position: relative; width: 52px; height: 8px;
      background: #07090c; border: 1px solid #334155;
    }
    .rh-timing-mid {
      position: absolute; left: 50%; top: 0; bottom: 0; width: 1px; background: #e2e8f0;
    }
    .rh-timing-dot {
      position: absolute; top: 1px; width: 4px; height: 4px;
      margin-left: -2px; background: #94a3b8; left: 50%; opacity: 0;
    }
    .rh-timing-dot.show { opacity: 1; }
    .rh-timing-dot.perfect { background: #facc15; }
    .rh-timing-dot.good { background: #4ade80; }
    .rh-timing-dot.miss { background: #ef4444; }
    /* 4 evenly spaced beat nodes (centers at 12.5%, 37.5%, 62.5%, 87.5%) + moving playhead needle */
    .rh-track {
      position: relative; height: 24px;
      background: #090d12; border: 1px solid #1e293b;
      display: grid; grid-template-columns: repeat(4, 1fr); align-items: center;
    }
    .rh-node-cell {
      position: relative; height: 100%;
      display: flex; align-items: center; justify-content: center;
    }
    .rh-node-cell::after {
      content: ''; position: absolute; left: 50%; top: 0; bottom: 0; width: 1px;
      background: rgba(255, 255, 255, 0.14); pointer-events: none;
    }
    .rh-pip {
      position: relative; z-index: 2;
      width: 26px; height: 18px; display: flex; align-items: center; justify-content: center;
      font-size: 9.5px; font-weight: 900;
      background: #1b222c; color: #94a3b8; border: 2px solid #05070a;
      transition: transform 55ms ease-out;
    }
    .rh-pip.active { background: #facc15; color: #05070a; transform: scale(1.14); border-color: #fefce8; }
    .rh-pip.dum { background: #dc2626; color: #fef2f2; border-color: #fef08a; }
    .rh-pip.ka { background: #0284c7; color: #f0f9ff; border-color: #fef08a; }
    .rh-pip.rest {
      width: 34px; background: #0d1117; color: #64748b;
      border: 1px dashed #475569; font-size: 8px; letter-spacing: 0.02em;
    }
    .rh-pip.rest.active { background: #334155; color: #f8fafc; border-color: #94a3b8; transform: scale(1.05); }
    .rh-clock.response .rh-pip.rest.active { background: #4ade80; color: #05070a; border-color: #05070a; }
    .rh-needle {
      position: absolute; top: 0; bottom: 0; width: 3px; margin-left: -1.5px;
      z-index: 3; pointer-events: none;
      background: #fefce8; box-shadow: 0 0 6px #facc15;
      left: 12.5%;
    }
    .rh-clock.response .rh-needle { background: #bbf7d0; box-shadow: 0 0 6px #22c55e; }
    .rh-clock.callout .rh-needle { background: #e0f2fe; box-shadow: 0 0 6px #38bdf8; }
    .rh-clock.silence .rh-needle { background: #fecaca; box-shadow: 0 0 6px #ef4444; }

    /* Call-Out Panel */
    .rh-callout-box {
      margin-top: 4px; padding: 5px 8px;
      background: linear-gradient(180deg, #0c283e 0%, #071522 100%);
      border: 2px solid #38bdf8; box-shadow: 0 3px 0 #05070a;
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
    }
    .rh-callout-box.silence { background: #2d0b0b; border-color: #ef4444; }
    .rh-callout-title { font-size: 10px; font-weight: 900; color: #e0f2fe; }
    .rh-callout-icons { display: flex; gap: 4px; }

    .rh-stall {
      margin-top: 4px; padding: 3px 8px; text-align: center;
      font-size: 10px; font-weight: 900; letter-spacing: 0.05em;
      background: #431407; color: #fed7aa; border: 2px solid #f97316;
    }

    .rh-banner {
      margin-top: 4px; padding: 4px 8px;
      text-align: center; font-size: 10px; font-weight: 900; letter-spacing: 0.04em;
      background: #141920; color: #fef08a;
      border: 2px solid #05070a; box-shadow: inset 1px 1px 0 #ca8a04, 0 2px 0 #05070a;
    }
    .rh-banner.warn { color: #fecaca; box-shadow: inset 1px 1px 0 #dc2626, 0 2px 0 #05070a; }
    .rh-banner.good { color: #bbf7d0; box-shadow: inset 1px 1px 0 #22c55e, 0 2px 0 #05070a; }
    .rh-hidden { display: none !important; }

    .rh-nudge {
      pointer-events: auto; margin-top: 4px;
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
      padding: 4px 6px; background: #172554; color: #dbeafe;
      border: 2px solid #05070a; font-size: 10px; font-weight: 900;
    }

    /* Bottom Deck: Fading Command Card + Two Ergonomic Drum Pads (DUM / KA) */
    .rh-deck {
      pointer-events: auto;
      display: flex; flex-direction: column; gap: 5px; padding-bottom: 2px;
    }
    .rh-cmd-card {
      background: rgba(13, 18, 25, 0.9);
      border: 2px solid #05070a;
      box-shadow: inset 1px 1px 0 #394656;
      padding: 4px 5px;
      display: grid; grid-template-columns: repeat(4, 1fr); gap: 3px;
    }
    .rh-cmd-item {
      display: flex; flex-direction: column; align-items: center; gap: 2px;
      padding: 3px 2px; background: #18202a; border: 1px solid #05070a;
      transition: opacity 0.25s ease;
    }
    .rh-cmd-item.mastered { opacity: 0.34; }
    .rh-cmd-item.fever-call { background: #451a03; border-color: #facc15; }
    .rh-cmd-name { font-size: 8px; font-weight: 900; color: #f8fafc; letter-spacing: 0.03em; }
    .rh-cmd-dots { display: flex; gap: 2px; }
    .rh-dot {
      display: inline-flex; align-items: center; justify-content: center;
      width: 14px; height: 14px; font-size: 8px; font-weight: 900;
      border: 1px solid #05070a;
    }
    .rh-dot.dum { background: #dc2626; color: #fef2f2; }
    .rh-dot.ka { background: #0284c7; color: #f0f9ff; }

    .rh-pad-row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
    .rh-pad {
      height: 82px; cursor: pointer; touch-action: none;
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
      font-family: ui-monospace, monospace; user-select: none; -webkit-user-select: none;
      border: 2px solid #05070a;
      box-shadow: inset 2px 2px 0 rgba(255, 255, 255, 0.28), inset -2px -2px 0 rgba(0, 0, 0, 0.72), 0 4px 0 #05070a;
    }
    .rh-pad:active, .rh-pad.hit {
      transform: translateY(3px);
      box-shadow: inset 2px 2px 0 #fef08a, 0 1px 0 #05070a;
    }
    .rh-pad.dum { background: linear-gradient(180deg, #b91c1c 0%, #6b1111 100%); color: #fef2f2; }
    .rh-pad.ka { background: linear-gradient(180deg, #0284c7 0%, #074469 100%); color: #f0f9ff; }
    .rh-pad-title { font-size: 20px; font-weight: 900; letter-spacing: 0.08em; text-shadow: 2px 2px 0 #05070a; }
    .rh-pad-sub { font-size: 9px; font-weight: 900; opacity: 0.9; }

    /* Retro Pixel Modals */
    .rh-modal {
      position: fixed; inset: 0; pointer-events: auto; z-index: 40;
      background: rgba(5, 7, 10, 0.86);
      display: flex; align-items: center; justify-content: center; padding: 10px;
      overflow-y: auto;
    }
    .rh-panel {
      width: 100%; max-width: 410px; max-height: 92vh; overflow-y: auto;
      background: linear-gradient(180deg, #1b222c 0%, #10141a 100%);
      border: 2px solid #05070a;
      box-shadow: inset 2px 2px 0 #5b6a7d, inset -2px -2px 0 #080a0e, 0 6px 0 #05070a;
      padding: 10px; box-sizing: border-box;
      display: flex; flex-direction: column; gap: 7px;
    }
    .rh-marquee {
      margin: 0; text-align: center;
      font-size: 14px; font-weight: 900; letter-spacing: 0.05em;
      color: #facc15; white-space: nowrap;
      text-shadow: 2px 2px 0 #05070a, -1px -1px 0 #451a03;
    }
    .rh-splash-wrap {
      position: relative; width: 256px; height: 144px; margin: 0 auto; overflow: hidden;
      border: 2px solid #05070a; box-shadow: 0 3px 0 #05070a;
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
      margin: 0; font-size: 14px; font-weight: 900; letter-spacing: 0.04em;
      color: #facc15; text-shadow: 2px 2px 0 #05070a;
    }
    .rh-sub { font-size: 10.5px; color: #cbd5e1; line-height: 1.35; }
    .rh-portrait {
      width: 64px; height: 64px; box-sizing: content-box; flex-shrink: 0;
      background-color: #0b0f14; background-repeat: no-repeat;
      background-position: center; background-size: 64px 64px;
      image-rendering: pixelated; image-rendering: crisp-edges;
      border: 2px solid #05070a;
      box-shadow: inset 1px 1px 0 #ca8a04, inset -1px -1px 0 #07090c, 0 2px 0 #05070a;
    }
    .rh-squad-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; }
    .rh-squad-slot {
      cursor: pointer; padding: 5px 4px; text-align: center;
      background: #1a2330; color: #f8fafc; border: 2px solid #05070a;
      box-shadow: inset 1px 1px 0 #475569; font: 900 10px/1.2 ui-monospace, monospace;
    }
    .rh-squad-slot span { display: block; font-size: 8px; color: #94a3b8; font-weight: 700; }
    .rh-card {
      text-align: left; cursor: pointer; width: 100%;
      background: #1d2530; border: 2px solid #05070a;
      box-shadow: inset 2px 2px 0 #3f4b59, inset -2px -2px 0 #0c1016, 0 3px 0 #05070a;
      padding: 7px; color: #f8fafc; font-family: inherit;
      display: flex; align-items: center; gap: 9px;
    }
    .rh-card:hover { background: #263242; box-shadow: inset 2px 2px 0 #facc15, inset -2px -2px 0 #0c1016, 0 3px 0 #05070a; }
    .rh-card:active { transform: translateY(2px); }
    .rh-card.brutality { border-left: 5px solid #dc2626; }
    .rh-card.cunning { border-left: 5px solid #0284c7; }
    .rh-card.rhythm { border-left: 5px solid #a855f7; }
    .rh-card.combo { border-top: 2px solid #facc15; }
    .rh-fams { display: flex; gap: 3px; justify-content: center; }
    .rh-fam { font: 900 8px/1 ui-monospace, monospace; padding: 2px 4px; background: #0a0e14; color: #64748b; border: 1px solid #1d2530; }
    .rh-fam.set.brutality { color: #fca5a5; border-color: #dc2626; }
    .rh-fam.set.cunning { color: #7dd3fc; border-color: #0284c7; }
    .rh-fam.set.rhythm { color: #d8b4fe; border-color: #a855f7; }
    .rh-lvl { color: #facc15; font-size: 10px; font-weight: 900; }
    .rh-card-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .rh-card-head { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; font-weight: 900; font-size: 11px; }
    .rh-card-head > span:last-child { white-space: nowrap; flex-shrink: 0; }
    .rh-up { color: #4ade80; font-size: 9.5px; font-weight: 900; }
    .rh-down { color: #f87171; font-size: 9.5px; font-weight: 900; }
    .rh-actions { display: flex; gap: 6px; flex-wrap: wrap; }
    .rh-action-btn {
      flex: 1; min-width: 96px; cursor: pointer;
      padding: 7px 8px;
      font: 900 10.5px/1.2 ui-monospace, monospace; letter-spacing: 0.03em;
      background: #273240; color: #f8fafc;
      border: 2px solid #05070a;
      box-shadow: inset 2px 2px 0 #5b6a7d, inset -2px -2px 0 #0c1016, 0 3px 0 #05070a;
    }
    .rh-action-btn.primary { background: #ca8a04; color: #07090c; box-shadow: inset 2px 2px 0 #fef08a, inset -2px -2px 0 #713f12, 0 3px 0 #05070a; }
    .rh-action-btn.cashout { background: #15803d; color: #f0fdf4; }
    .rh-action-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .rh-cal-pad {
      height: 92px; cursor: pointer;
      background: #b45309; color: #fefce8; border: 2px solid #05070a;
      font: 900 17px/1.2 ui-monospace, monospace; text-shadow: 2px 2px 0 #05070a;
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
              <span class="rh-pill" id="rh-stage">S1·100</span>
              <span class="rh-morale" title="Warband Morale">
                <span class="rh-morale-fill" id="rh-morale-fill"></span>
                <span class="rh-morale-lbl" id="rh-morale-lbl">♥ 100</span>
              </span>
              <span class="rh-pill" id="rh-scrap">⚙0</span>
              <div class="rh-row" style="gap:3px">
                <button class="rh-btn-sm" id="rh-assist" title="Assist Mode">AST</button>
                <button class="rh-btn-sm" id="rh-cal" title="Calibrate">CAL</button>
                <button class="rh-btn-sm" id="rh-mute" title="Mute">SFX</button>
                <button class="rh-btn-sm" id="rh-ops" title="Back to Missions">OPS</button>
              </div>
            </div>
            <div class="rh-meters">
              <div class="rh-meter">
                <div class="rh-meter-fill fever" id="rh-fever-fill"></div>
                <div class="rh-meter-lbl" id="rh-fever-lbl">FEVER 0/5</div>
              </div>
              <div class="rh-meter">
                <div class="rh-meter-fill prog" id="rh-prog-fill"></div>
                <div class="rh-meter-lbl" id="rh-prog-lbl">BAND 0/20</div>
              </div>
            </div>
          </div>

          <div class="rh-callout-box rh-hidden" id="rh-callout-box">
            <span class="rh-callout-title" id="rh-callout-title">CALL-OUT!</span>
            <div class="rh-callout-icons" id="rh-callout-icons"></div>
          </div>

          <div class="rh-stall rh-hidden" id="rh-stall">THE WARBAND HESITATES</div>
          <div class="rh-banner rh-hidden" id="rh-banner"></div>
          <div class="rh-nudge rh-hidden" id="rh-nudge">
            <span id="rh-nudge-text">Offset drift detected</span>
            <button class="rh-btn-sm on" id="rh-nudge-fix">FIX</button>
          </div>
        </div>

        <div class="rh-deck" id="rh-deck">
          <div class="rh-clock" id="rh-clock">
            <div class="rh-clock-head">
              <span class="rh-clock-lbl" id="rh-clock-lbl">COUNT-IN</span>
              <div class="rh-timing-wrap" title="Last tap timing offset (Early ◄ | ► Late)">
                <span class="rh-timing-lbl" id="rh-timing-lbl">TAP ON LINE</span>
                <div class="rh-timing-bar">
                  <span class="rh-timing-mid"></span>
                  <span class="rh-timing-dot" id="rh-timing-dot"></span>
                </div>
              </div>
            </div>
            <div class="rh-track">
              <div class="rh-node-cell"><span class="rh-pip" id="rh-pip-0">1</span></div>
              <div class="rh-node-cell"><span class="rh-pip" id="rh-pip-1">2</span></div>
              <div class="rh-node-cell"><span class="rh-pip" id="rh-pip-2">3</span></div>
              <div class="rh-node-cell"><span class="rh-pip rest" id="rh-pip-3">REST</span></div>
              <div class="rh-needle" id="rh-needle"></div>
            </div>
          </div>
          <div class="rh-cmd-card" id="rh-cmd-card"></div>
          <div class="rh-pad-row">
            <button class="rh-pad dum" id="rh-dum">
              <span class="rh-pad-title">DUM</span>
              <span class="rh-pad-sub">LOW DRUM [F / J]</span>
            </button>
            <button class="rh-pad ka" id="rh-ka">
              <span class="rh-pad-title">KA</span>
              <span class="rh-pad-sub">HIGH DRUM [D / K]</span>
            </button>
          </div>
        </div>
      </div>
      <div class="rh-modal rh-hidden" id="rh-modal"></div>
    </div>
  `;

  const stageEl = req<HTMLSpanElement>(root, '#rh-stage');
  const moraleFillEl = req<HTMLSpanElement>(root, '#rh-morale-fill');
  const moraleLblEl = req<HTMLSpanElement>(root, '#rh-morale-lbl');
  const scrapEl = req<HTMLSpanElement>(root, '#rh-scrap');
  const feverFill = req<HTMLDivElement>(root, '#rh-fever-fill');
  const feverLbl = req<HTMLDivElement>(root, '#rh-fever-lbl');
  const progFill = req<HTMLDivElement>(root, '#rh-prog-fill');
  const progLbl = req<HTMLDivElement>(root, '#rh-prog-lbl');
  const clockEl = req<HTMLDivElement>(root, '#rh-clock');
  const clockLbl = req<HTMLSpanElement>(root, '#rh-clock-lbl');
  const needleEl = req<HTMLDivElement>(root, '#rh-needle');
  const timingLbl = req<HTMLSpanElement>(root, '#rh-timing-lbl');
  const timingDot = req<HTMLSpanElement>(root, '#rh-timing-dot');
  const pipEls = [
    req<HTMLSpanElement>(root, '#rh-pip-0'),
    req<HTMLSpanElement>(root, '#rh-pip-1'),
    req<HTMLSpanElement>(root, '#rh-pip-2'),
    req<HTMLSpanElement>(root, '#rh-pip-3'),
  ] as const;
  const calloutBox = req<HTMLDivElement>(root, '#rh-callout-box');
  const calloutTitle = req<HTMLSpanElement>(root, '#rh-callout-title');
  const calloutIcons = req<HTMLDivElement>(root, '#rh-callout-icons');
  const stallEl = req<HTMLDivElement>(root, '#rh-stall');
  const bannerEl = req<HTMLDivElement>(root, '#rh-banner');
  const nudgeEl = req<HTMLDivElement>(root, '#rh-nudge');
  const nudgeText = req<HTMLSpanElement>(root, '#rh-nudge-text');
  const nudgeFix = req<HTMLButtonElement>(root, '#rh-nudge-fix');
  const deckEl = req<HTMLDivElement>(root, '#rh-deck');
  const cmdCardEl = req<HTMLDivElement>(root, '#rh-cmd-card');
  const dumBtn = req<HTMLButtonElement>(root, '#rh-dum');
  const kaBtn = req<HTMLButtonElement>(root, '#rh-ka');
  const assistBtn = req<HTMLButtonElement>(root, '#rh-assist');
  const calBtn = req<HTMLButtonElement>(root, '#rh-cal');
  const muteBtn = req<HTMLButtonElement>(root, '#rh-mute');
  const opsBtn = req<HTMLButtonElement>(root, '#rh-ops');
  const modalEl = req<HTMLDivElement>(root, '#rh-modal');

  let lastMoraleSig = '';
  let lastCmdCardSig = '';
  let lastCalloutSig = '';
  let lastModalSig = '';

  assistBtn.addEventListener('click', () => cb.onToggleAssist());
  calBtn.addEventListener('click', () => cb.onOpenCalibration());
  muteBtn.addEventListener('click', () => cb.onToggleMute());
  opsBtn.addEventListener('click', () => cb.onExitToMissions());
  nudgeFix.addEventListener('click', () => cb.onApplyAutoCalibration());

  dumBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    cb.onDrum('dum', e.timeStamp);
  });
  kaBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    cb.onDrum('ka', e.timeStamp);
  });

  const renderCommandCard = (run: RhythmRunState): void => {
    const list: CommandId[] = [...run.battle.knownCommands];
    if (run.chant.fever) list.push('war_call');
    const sig = list.map((c) => `${c}:${isCommandMastered(run.chant, c) ? 1 : 0}`).join('|');
    if (sig === lastCmdCardSig) return;
    lastCmdCardSig = sig;
    cmdCardEl.innerHTML = list
      .map((id) => {
        const spec = COMMAND_SPECS[id];
        const mastered = !spec.requiresFever && isCommandMastered(run.chant, id);
        return `
          <div class="rh-cmd-item ${mastered ? 'mastered' : ''} ${spec.requiresFever ? 'fever-call' : ''}">
            <span class="rh-cmd-name">${spec.name}</span>
            <div class="rh-cmd-dots">${drumDotsHtml(spec.pattern)}</div>
          </div>
        `;
      })
      .join('');
  };

  const renderModal = (run: RhythmRunState, meta: MetaSaveState): void => {
    const showModal = run.phase !== 'playing';
    modalEl.classList.toggle('rh-hidden', !showModal);
    deckEl.style.visibility = run.phase === 'playing' ? 'visible' : 'hidden';
    clockEl.style.visibility = run.phase === 'playing' ? 'visible' : 'hidden';

    if (!showModal) {
      lastModalSig = '';
      return;
    }

    const calCount = cb.getCalibrationSamples().length;
    const sig = `${run.phase}:${run.rerollsLeft}:${run.stageIndex}:${meta.warScrap}:${meta.selectedSquad.join(',')}:${meta.unlockedClasses.join(',')}:${meta.selectedDifficultyTier}:${meta.highestDifficultyTier}:${meta.calibrationMs}:${meta.visualOffsetMs}:${calCount}:${run.lullOffer.map((b) => b.id).join(',')}:${run.commanderChoices.map((c) => c.seed).join(',')}`;
    if (sig === lastModalSig) return;
    lastModalSig = sig;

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

      const squadHtml = ([0, 1, 2] as const)
        .map((slot) => {
          const cls: UnitClassId = meta.selectedSquad[slot];
          const spec = getUnitClassSpec(cls);
          const gRank = getActiveClassGearRank(meta, cls, meta.selectedDifficultyTier);
          const gearTag = gRank > 0 ? ` · ⚙LV${gRank}` : '';
          return `<button class="rh-squad-slot" data-squad-slot="${slot}">${spec.name}<span>${spec.role}${gearTag}</span></button>`;
        })
        .join('');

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
          <div class="rh-sub">Drum 3-hit war-chants on <b>DUM</b> &amp; <b>KA</b> (beats 1-2-3, rest on 4). Your warband chants it back and acts next bar!</div>
          <div class="rh-row">
            <span class="rh-pill">WAR-SCRAP: ⚙ ${meta.warScrap}</span>
            <span class="rh-pill">BEST: ${'★'.repeat(meta.bestStars)}${'☆'.repeat(3 - meta.bestStars)}</span>
          </div>
          <div class="rh-sub">SQUAD ROSTER — 6 ORCS (2 per slot; tap to cycle; fallen Orcs return after run):</div>
          <div class="rh-squad-row">${squadHtml}</div>
          ${tierButtons}
          ${cards}
          <div class="rh-actions">
            <button class="rh-action-btn" id="rh-reroll" ${run.rerollsLeft <= 0 ? 'disabled' : ''}>REROLL (${run.rerollsLeft})</button>
            <button class="rh-action-btn" id="rh-open-camp">WAR-CAMP</button>
            <button class="rh-action-btn" id="rh-open-cal">CAL (${meta.calibrationMs >= 0 ? '+' : ''}${meta.calibrationMs}ms)</button>
          </div>
        </div>
      `;

      modalEl.querySelectorAll<HTMLButtonElement>('[data-squad-slot]').forEach((btn) => {
        btn.addEventListener('click', () =>
          cb.onCycleSquadSlot(Number(btn.dataset['squadSlot']) as 0 | 1 | 2),
        );
      });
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
            <button class="rh-card ${b.family} ${b.kind}" data-pick-boon="${idx}">
              <div class="rh-portrait" style="background-image:url('${familyPortrait(b.family)}')"></div>
              <div class="rh-card-body">
                <div class="rh-card-head">
                  <span>${b.name}</span>
                  <span class="rh-lvl">${b.kind === 'combo' ? 'RARE COMBO' : lvl === 0 ? 'NEW' : `LV${lvl}→${next}`}</span>
                </div>
                <div class="rh-sub">${b.desc}</div>
                <div class="rh-up">${b.levels[next - 1] ?? ''}</div>
                ${setNote}
              </div>
            </button>
          `;
        })
        .join('');

      const aliveCount = livingUnits(run.battle).length;
      const totalUnits = run.battle.units.length;
      const fallen = totalUnits - aliveCount;
      const reinforceLabel =
        fallen > 0
          ? `REINFORCE WARBAND (REVIVE ${fallen} +10 FLAG)`
          : 'REINFORCE WARBAND (HEAL SQUAD +10 FLAG)';

      modalEl.innerHTML = `
        <div class="rh-panel">
          <h2>STAGE ${run.stageIndex + 1} CLEARED · WAR GOD BOON</h2>
          <div class="rh-row">
            <span class="rh-pill">⚑ FLAG ${Math.ceil(run.battle.morale)}/${run.battle.maxMorale}</span>
            <span class="rh-pill">ORCS ${aliveCount}/${totalUnits}</span>
            <span class="rh-pill">CELLS ${run.rescuedCells}</span>
          </div>
          <div class="rh-fams">${familyRowHtml(run)}</div>
          <div class="rh-sub">Pick 1 Boon, Reinforce fallen units for Stage ${nextStageNum}, or Cash Out ⚙ ${run.scrapPot}.</div>
          ${cards}
          <div class="rh-actions">
            <button class="rh-action-btn primary" id="rh-reinforce">${reinforceLabel}</button>
          </div>
          <div class="rh-actions">
            <button class="rh-action-btn cashout" id="rh-cashout">CASH OUT NOW (+⚙ ${run.scrapPot})</button>
          </div>
        </div>
      `;
      modalEl.querySelectorAll<HTMLButtonElement>('[data-pick-boon]').forEach((btn) => {
        btn.addEventListener('click', () => cb.onPickLullBoon(Number(btn.dataset['pickBoon'])));
      });
      modalEl
        .querySelector('#rh-reinforce')
        ?.addEventListener('click', () => cb.onReinforceAtLull());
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
              <div class="rh-sub">Craft Tier-Capped Class Gear (T${meta.selectedDifficultyTier} Cap: LV${getMaxGearRankForTier(meta.selectedDifficultyTier)}), unlock Roster Classes, Commanders &amp; Boons.</div>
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

    // Victory / Defeat Summary
    const won = run.phase === 'victory';
    const cashedOutEarly = won && run.stageIndex < 2;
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
            Chants: <b>${run.battle.cleanChants}</b> clean · <b>${run.battle.stalls}</b> stalls · Fever Bars: <b>${run.chant.feverBars}</b><br/>
            Call-Outs: <b>${run.battle.calloutsWon}W / ${run.battle.calloutsFailed}F</b> · Morale: <b>${Math.ceil(run.battle.morale)}/${run.battle.maxMorale}</b><br/>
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

      const aliveU = livingUnits(run.battle).length;
      const totalU = run.battle.units.length;
      const moraleSig = `${Math.ceil(run.battle.morale)}/${run.battle.maxMorale}:${aliveU}/${totalU}`;
      if (moraleSig !== lastMoraleSig) {
        lastMoraleSig = moraleSig;
        const frac = Math.max(
          0,
          Math.min(1, run.battle.morale / Math.max(1, run.battle.maxMorale)),
        );
        moraleFillEl.style.width = `${(frac * 100).toFixed(1)}%`;
        moraleFillEl.classList.toggle('ok', frac >= 0.6);
        moraleFillEl.classList.toggle('mid', frac >= 0.3 && frac < 0.6);
        setText(moraleLblEl, `⚑ ${Math.ceil(run.battle.morale)} · ${aliveU}/${totalU}`);
      }

      const feverReq = getFeverThreshold(run);
      const feverPct = run.chant.fever
        ? 100
        : Math.min(100, (run.chant.cleanStreak / Math.max(1, feverReq)) * 100);
      feverFill.style.width = `${feverPct.toFixed(1)}%`;
      feverFill.classList.toggle('hot', run.chant.fever);
      setText(
        feverLbl,
        run.chant.fever
          ? run.chant.warCallCooldownCycles > 0
            ? `🔥 FEVER! (CALL IN ${run.chant.warCallCooldownCycles})`
            : '🔥 FEVER! (KA KA KA)'
          : `FEVER ${run.chant.cleanStreak}/${feverReq}`,
      );

      const progPct = Math.max(
        0,
        Math.min(100, (run.battle.warbandPos / Math.max(1, run.battle.stageGoalPos)) * 100),
      );
      progFill.style.width = `${progPct.toFixed(1)}%`;
      setText(
        progLbl,
        run.battle.suddenDeath
          ? 'SUDDEN DEATH (1★)'
          : `${stage.bossLabel} · ${run.battle.warbandPos}/${run.battle.stageGoalPos}`,
      );

      // 4-Pip Bar Clock
      const co = run.callout.active;
      const inCalloutAnswer = Boolean(co && !co.resolved && run.chant.barIndex === co.answerBar);
      const inCalloutTelegraph = Boolean(
        co && !co.resolved && run.chant.barIndex === co.telegraphBar,
      );
      const isSilence = Boolean(inCalloutAnswer && co?.kind === 'silence');

      clockEl.classList.toggle('call', !inCalloutAnswer && run.chant.barKind === 'call');
      clockEl.classList.toggle('response', !inCalloutAnswer && run.chant.barKind === 'response');
      clockEl.classList.toggle('callout', inCalloutAnswer && !isSilence);
      clockEl.classList.toggle('silence', isSilence);

      if (isSilence) {
        setText(clockLbl, 'SILENCE! HANDS OFF!');
      } else if (inCalloutAnswer) {
        setText(clockLbl, 'ECHO CALL-OUT!');
      } else if (run.chant.barKind === 'count_in') {
        setText(clockLbl, 'COUNT-IN...');
      } else if (run.chant.barKind === 'call') {
        setText(clockLbl, 'YOUR CALL (1-2-3)');
      } else {
        const order = run.battle.activeOrder;
        setText(clockLbl, order ? `WARBAND: ${COMMAND_SPECS[order].name}!` : 'WARBAND RESTS');
      }

      // Exact center-aligned spatial playhead needle:
      // barBeat 0.0 -> 12.5% (Node 1), 1.0 -> 37.5% (Node 2), 2.0 -> 62.5% (Node 3), 3.0 -> 87.5% (REST)
      // barBeat 3.5..4.0 wraps smoothly from 0% -> 12.5% so Beat 1 visibly approaches before arrival!
      const visualBarBeat = ((run.visualBeat % 4) + 4) % 4;
      const wrappedBeat = visualBarBeat >= 3.5 ? visualBarBeat - 4 : visualBarBeat;
      const needlePct = Math.max(0, Math.min(100, (wrappedBeat + 0.5) * 25));
      needleEl.style.left = `${needlePct.toFixed(1)}%`;

      // Live Timing Offset Readout (last tap within 1.4s: Early ◄ | ► Late)
      const lastHit = run.chant.lastDrumHit;
      if (lastHit && lastHit.age < 1.4) {
        const ms = Math.round(lastHit.signedErrorMs);
        const sign = ms > 0 ? '+' : '';
        const tag =
          lastHit.judge === 'perfect'
            ? `PERF ${sign}${ms}ms`
            : lastHit.judge === 'good'
              ? `GOOD ${sign}${ms}ms`
              : `${ms < 0 ? 'EARLY' : 'LATE'} ${sign}${ms}ms`;
        setText(timingLbl, tag);
        timingLbl.className = `rh-timing-lbl ${lastHit.judge}`;
        const clamped = Math.max(-220, Math.min(220, lastHit.signedErrorMs));
        timingDot.style.left = `${(50 + (clamped / 220) * 46).toFixed(1)}%`;
        timingDot.className = `rh-timing-dot show ${lastHit.judge}`;
      } else {
        setText(timingLbl, 'TAP ON LINE');
        timingLbl.className = 'rh-timing-lbl';
        timingDot.className = 'rh-timing-dot';
      }

      const activeBeatIdx = Math.min(3, Math.floor(run.chant.barBeat));
      const nearBeat = Math.min(visualBarBeat % 1, 1 - (visualBarBeat % 1)) < 0.16;
      const highlightIdx = Math.round(visualBarBeat) % 4;
      const slots =
        inCalloutAnswer && co
          ? co.slots
          : run.chant.slotsBarIndex === run.chant.barIndex
            ? run.chant.slots
            : [null, null, null];
      for (let i = 0; i < 4; i++) {
        const el = pipEls[i];
        if (!el) continue;
        const slot = i < 3 ? slots[i] : null;
        el.classList.toggle(
          'active',
          !slot && (i === activeBeatIdx || (nearBeat && i === highlightIdx)),
        );
        el.classList.toggle('dum', slot?.drum === 'dum');
        el.classList.toggle('ka', slot?.drum === 'ka');
        if (i < 3) {
          setText(el, slot ? (slot.drum === 'dum' ? 'D' : 'K') : String(i + 1));
        } else {
          setText(el, run.chant.barKind === 'response' ? 'HUP' : 'REST');
        }
      }

      // Call-Out Pattern Panel (visible during BOTH telegraph bar and answer bar!)
      const showCallout = run.phase === 'playing' && (inCalloutTelegraph || inCalloutAnswer) && co;
      calloutBox.classList.toggle('rh-hidden', !showCallout);
      if (showCallout && co) {
        calloutBox.classList.toggle('silence', co.kind === 'silence');
        setText(
          calloutTitle,
          co.kind === 'silence'
            ? inCalloutAnswer
              ? 'SEARCHLIGHT! DO NOT DRUM!'
              : 'NEXT BAR: STAY SILENT!'
            : inCalloutAnswer
              ? `ECHO NOW! ${co.label}`
              : `LISTEN! ${co.label}`,
        );
        const coSig = `${co.id}:${co.kind}:${co.pattern?.join(',') ?? 'none'}`;
        if (coSig !== lastCalloutSig) {
          lastCalloutSig = coSig;
          calloutIcons.innerHTML = co.pattern
            ? drumDotsHtml(co.pattern)
            : `<span class="rh-pill" style="color:#fca5a5">NO DRUMS!</span>`;
        }
      }

      // Stall Indicator ("THE WARBAND HESITATES") flashes briefly without locking out free-entry!
      const showStall = run.phase === 'playing' && run.stallFlashTimer > 0;
      stallEl.classList.toggle('rh-hidden', !showStall);

      if (cb.isPausedForAudio()) {
        bannerEl.classList.remove('rh-hidden', 'good');
        bannerEl.classList.add('warn');
        setText(bannerEl, 'PAUSED · TAP TO RESUME AUDIO');
      } else if (run.banner && !showCallout) {
        bannerEl.classList.remove('rh-hidden', 'warn', 'good');
        if (run.banner.tone === 'warn') bannerEl.classList.add('warn');
        if (run.banner.tone === 'good') bannerEl.classList.add('good');
        setText(bannerEl, run.banner.text);
      } else {
        bannerEl.classList.add('rh-hidden');
      }

      if (run.chant.suggestedOffsetDeltaMs !== null && run.phase === 'playing') {
        nudgeEl.classList.remove('rh-hidden');
        const dir = run.chant.suggestedOffsetDeltaMs > 0 ? 'late' : 'early';
        setText(
          nudgeText,
          `Drumming ~${Math.abs(run.chant.suggestedOffsetDeltaMs)}ms ${dir} — Fix?`,
        );
      } else {
        nudgeEl.classList.add('rh-hidden');
      }

      dumBtn.classList.toggle('hit', run.leftDrumFlash > 0.25);
      kaBtn.classList.toggle('hit', run.rightDrumFlash > 0.25);
      assistBtn.classList.toggle('on', meta.assistMode);
      setText(assistBtn, meta.assistMode ? 'AST+' : 'AST');
      muteBtn.classList.toggle('warn', meta.muted);
      setText(muteBtn, meta.muted ? 'MUTE' : 'SFX');

      renderCommandCard(run);
      renderModal(run, meta);
    },

    destroy(): void {
      root.innerHTML = '';
    },
  };
}
