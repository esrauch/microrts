/**
 * Brom Dark-Iron & Hammered-Bronze Retro Pixel HUD for Space Orc Crusade (Complete Small RTS).
 * - Zero DOM thrashing at 60fps (mutates textContent/styles in-place; modals/popovers only re-render on signature change)
 * - Phone-first 375x812 safe footprint (COMBAT / BASE dock toggle) + side-by-side Desktop RTS console (>=900px)
 * - On-map Base Pad build/repair/salvage popover + Resume Crusade checkpoint banner
 */
import {
  BASE_PAD_SPECS,
  CRUSADE_ACTS,
  CRUSADE_MISSION_CATALOG,
  getBasePadSpec,
  getBlessingSpec,
  getHeroClassSpec,
  getHqTierSpec,
  getMissionCatalogEntry,
  MEK_UPGRADE_SPECS,
  WARBAND_SPECS,
} from '../game/crusade_content';
import {
  listAltarUpgrades,
  loadCrusadeCheckpoint,
  type AltarUpgradeId,
} from '../game/crusade_meta';
import {
  getCrusadeHero,
  getEffectivePopCap,
  getPadScrapCost,
  getReinforceCost,
  getUnitSquadGroup,
  getWarbandPop,
  hasOperationalPad,
} from '../game/crusade_sim';
import type {
  BasePadKind,
  CrusadeMetaState,
  CrusadeMissionIndex,
  CrusadeRunState,
  CrusadeSaveCheckpoint,
  CrusadeSpellSlot,
  MekUpgradeId,
  SquadGroupId,
  TrainableUnitKind,
} from '../game/crusade_types';
import type { Vec2 } from '../game/mission_types';

export type HudDockMode = 'combat' | 'base';

export interface CrusadeHudCallbacks {
  readonly getRun: () => CrusadeRunState;
  readonly getMeta: () => CrusadeMetaState;
  readonly getArmedSpell: () => CrusadeSpellSlot | null;
  readonly isArmingRally: () => boolean;
  readonly isArmingAttackMove: () => boolean;
  readonly getDockMode: () => HudDockMode;
  readonly getSelectedPadId: () => number | null;
  readonly getPadScreenPos: (padId: number) => Vec2 | null;
  readonly onSelectHero: (index: number) => void;
  readonly onSelectStartMission: (missionIndex: CrusadeMissionIndex) => void;
  readonly onSelectNextMission: (missionIndex: CrusadeMissionIndex) => void;
  readonly onResumeCheckpoint: (snap: CrusadeSaveCheckpoint) => void;
  readonly onRerollDraft: () => void;
  readonly onOpenAltar: () => void;
  readonly onCloseAltar: () => void;
  readonly onBuyAltarUpgrade: (id: AltarUpgradeId) => void;
  readonly onSelectTier: (tier: number) => void;
  readonly onPickBlessing: (index: number) => void;
  readonly onPatchUp: () => void;
  readonly onStartNewCrusade: () => void;
  readonly onPressSpell: (slot: CrusadeSpellSlot) => void;
  readonly onSelectSquadGroup: (group: SquadGroupId) => void;
  readonly onToggleAttackMoveArm: () => void;
  readonly onHoldSelected: () => void;
  readonly onToggleRallyArm: () => void;
  readonly onToggleDockMode: () => void;
  readonly onTrainUnit: (kind: TrainableUnitKind) => void;
  readonly onUpgradeHqTier: () => void;
  readonly onStartMekUpgrade: (id: MekUpgradeId) => void;
  readonly onBuildPad: (padId: number, kind: Exclude<BasePadKind, 'empty'>) => void;
  readonly onRepairPad: (padId: number) => void;
  readonly onSalvagePad: (padId: number) => void;
  readonly onClosePadPopover: () => void;
  readonly onToggleMute: () => void;
  readonly onSnapCamera: () => void;
  readonly onOpenArchives: () => void;
}

export interface CrusadeHudController {
  sync(): void;
  destroy(): void;
}

function ensureCrusadeStyles(): void {
  if (document.getElementById('crusade-hud-css')) return;
  const style = document.createElement('style');
  style.id = 'crusade-hud-css';
  style.textContent = `
    .cr-wrap {
      position: fixed; inset: 0; pointer-events: none; z-index: 20;
      display: flex; flex-direction: column; justify-content: space-between;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: #f8fafc; padding: 6px; box-sizing: border-box;
    }
    .cr-top {
      pointer-events: auto;
      background: linear-gradient(180deg, #1d212b 0%, #0e1118 100%);
      border: 2px solid #05070a;
      box-shadow: inset 1px 1px 0 #525d70, inset -1px -1px 0 #07090e, 0 3px 0 #05070a;
      padding: 4px 6px; display: flex; flex-direction: column; gap: 3px;
    }
    .cr-row { display: flex; align-items: center; justify-content: space-between; gap: 3px; min-width: 0; }
    .cr-pill {
      padding: 2px 4px; font-size: 9.5px; font-weight: 900; white-space: nowrap;
      background: #0b0e14; border: 1px solid #3c4657; color: #facc15;
    }
    .cr-pill.fury { color: #fb923c; border-color: #9a3412; }
    .cr-hp-wrap {
      flex: 1; min-width: 62px; height: 15px; position: relative;
      background: #090c12; border: 1px solid #475569; overflow: hidden;
    }
    .cr-hp-fill { height: 100%; background: linear-gradient(90deg, #15803d, #4ade80); width: 100%; }
    .cr-hp-fill.mid { background: linear-gradient(90deg, #b45309, #facc15); }
    .cr-hp-fill.low { background: linear-gradient(90deg, #991b1b, #ef4444); }
    .cr-hp-fill.rez { background: linear-gradient(90deg, #7e22ce, #c084fc); }
    .cr-hp-lbl {
      position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
      font-size: 8.5px; font-weight: 900; text-shadow: 1px 1px 0 #05070a;
    }
    .cr-btn-sm {
      cursor: pointer; padding: 2px 4px; font: 900 8.5px/1.2 ui-monospace, monospace;
      background: #232a36; color: #e2e8f0; border: 1px solid #05070a;
      box-shadow: inset 1px 1px 0 #525d70; white-space: nowrap;
    }
    .cr-btn-sm.on { background: #b45309; color: #fefce8; border-color: #facc15; }
    .cr-obj-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 0; }
    .cr-obj {
      font-size: 9px; color: #cbd5e1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .cr-glory-inline { font-size: 9px; font-weight: 900; color: #facc15; white-space: nowrap; }

    /* Booming Cosmic War-God Announcer Strip */
    .cr-wargod {
      margin-top: 4px; display: flex; align-items: center; gap: 6px;
      max-width: 440px; padding: 4px 7px;
      background: rgba(18, 12, 22, 0.92);
      border: 2px solid #05070a;
      box-shadow: inset 1px 1px 0 #ca8a04, 0 3px 0 #05070a;
    }
    .cr-wargod.hidden { display: none; }
    .cr-wargod-img {
      width: 34px; height: 34px; flex-shrink: 0;
      image-rendering: pixelated; border: 1px solid #ca8a04;
    }
    .cr-wargod-txt { font-size: 10px; font-weight: 900; color: #fef08a; line-height: 1.25; }

    /* On-Map Base Pad Popover */
    .cr-pad-pop {
      position: fixed; z-index: 32; pointer-events: auto;
      transform: translate(-50%, -100%);
      background: linear-gradient(180deg, #1d212b 0%, #0e1118 100%);
      border: 2px solid #ca8a04;
      box-shadow: inset 1px 1px 0 #525d70, 0 4px 12px rgba(0, 0, 0, 0.85);
      padding: 6px; width: 236px; box-sizing: border-box;
      display: flex; flex-direction: column; gap: 5px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #f8fafc;
    }
    .cr-pad-pop.hidden { display: none; }
    .cr-pad-head {
      display: flex; align-items: center; justify-content: space-between;
      font-size: 10px; font-weight: 900; color: #facc15;
    }
    .cr-pad-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
    .cr-pad-btn {
      cursor: pointer; padding: 5px 4px; text-align: left;
      background: #1b2230; color: #f8fafc; border: 1px solid #05070a;
      box-shadow: inset 1px 1px 0 #475569; font: 900 9px/1.2 ui-monospace, monospace;
      display: flex; flex-direction: column; gap: 2px;
    }
    .cr-pad-btn:hover { background: #263144; border-color: #facc15; }
    .cr-pad-btn:disabled { opacity: 0.42; cursor: not-allowed; }
    .cr-pad-cost { font-size: 8.5px; color: #facc15; font-weight: 700; }

    /* Bottom Deck: Squad Strip + Responsive Combat/Base Console */
    .cr-deck {
      pointer-events: auto; align-self: center; width: 100%; max-width: 560px;
      display: flex; flex-direction: column; gap: 4px;
    }
    .cr-squad-bar {
      background: rgba(14, 17, 24, 0.94);
      border: 2px solid #05070a; box-shadow: inset 1px 1px 0 #475569;
      padding: 3px 4px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 3px;
    }
    .cr-grp-pills, .cr-ord-pills { display: flex; gap: 2px; flex-wrap: nowrap; align-items: center; }
    .cr-order-btn {
      cursor: pointer; padding: 3px 5px; font: 900 8.5px/1.15 ui-monospace, monospace;
      background: #1e2532; color: #cbd5e1; border: 1px solid #05070a;
      box-shadow: inset 1px 1px 0 #475569; white-space: nowrap;
    }
    .cr-order-btn.active { background: #b45309; color: #fef08a; border-color: #facc15; }
    .cr-order-btn.atk.active { background: #991b1b; color: #fecaca; border-color: #ef4444; }
    .cr-order-btn.rally { background: #1e3a8a; color: #bae6fd; }
    .cr-order-btn.rally.active { background: #ca8a04; color: #05070a; }
    .cr-dock-toggle {
      cursor: pointer; padding: 3px 6px; font: 900 8.5px/1.15 ui-monospace, monospace;
      background: #14532d; color: #dcfce7; border: 1px solid #4ade80; white-space: nowrap;
    }
    .cr-dock-toggle.base-on { background: #ca8a04; color: #05070a; border-color: #fef08a; }

    .cr-console { display: flex; gap: 6px; align-items: stretch; }
    .cr-combat-pane { flex: 1; min-width: 0; }
    .cr-base-pane {
      flex: 1.15; min-width: 0;
      background: rgba(14, 17, 24, 0.94);
      border: 2px solid #05070a; box-shadow: inset 1px 1px 0 #475569;
      padding: 4px; display: flex; flex-direction: column; gap: 4px;
    }
    .cr-pane-hidden { display: none !important; }

    /* Desktop wide: show Combat + Base Console side by side! */
    @media (min-width: 900px) {
      .cr-deck { max-width: 1020px; }
      .cr-dock-toggle { display: none; }
      .cr-combat-pane.cr-pane-hidden, .cr-base-pane.cr-pane-hidden { display: flex !important; }
      .cr-combat-pane { display: flex; flex-direction: column; justify-content: flex-end; }
    }

    .cr-spells { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; width: 100%; }
    .cr-spell {
      cursor: pointer; position: relative; padding: 4px 2px;
      background: linear-gradient(180deg, #242b38 0%, #11151d 100%);
      border: 2px solid #05070a;
      box-shadow: inset 1px 1px 0 #5b6a7d, 0 3px 0 #05070a;
      display: flex; flex-direction: column; align-items: center; gap: 2px;
      color: #f8fafc; font-family: inherit;
    }
    .cr-spell.calldown { border-color: #ca8a04; background: linear-gradient(180deg, #451a03 0%, #1c0c04 100%); }
    .cr-spell.armed { box-shadow: inset 0 0 0 2px #facc15, 0 0 10px rgba(250, 204, 21, 0.7); }
    .cr-spell:disabled { opacity: 0.55; cursor: not-allowed; }
    .cr-spell-ico {
      width: 26px; height: 26px; image-rendering: pixelated; border: 1px solid #05070a; background: #090c12;
    }
    .cr-spell-name { font-size: 7.5px; font-weight: 900; text-align: center; line-height: 1.05; white-space: nowrap; }
    .cr-spell-key {
      position: absolute; top: 2px; left: 3px; font-size: 8px; font-weight: 900; color: #facc15;
      text-shadow: 1px 1px 0 #05070a;
    }
    .cr-spell-cd {
      position: absolute; inset: 0; background: rgba(5, 7, 10, 0.72);
      display: none; align-items: center; justify-content: center;
      font-size: 13px; font-weight: 900; color: #fef08a;
    }
    .cr-spell-cd.show { display: flex; }

    /* Base Train + HQ Tech + Mek Upgrades */
    .cr-base-top { display: flex; gap: 4px; align-items: center; }
    .cr-tier-btn {
      cursor: pointer; flex: 1; padding: 4px 6px; font: 900 8.5px/1.15 ui-monospace, monospace;
      background: #451a03; color: #fef08a; border: 1px solid #ca8a04; white-space: nowrap;
    }
    .cr-tier-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .cr-mek-row { display: flex; gap: 3px; }
    .cr-mek-btn {
      cursor: pointer; padding: 4px 5px; font: 900 8px/1.15 ui-monospace, monospace;
      background: #1e293b; color: #bae6fd; border: 1px solid #38bdf8; white-space: nowrap;
    }
    .cr-mek-btn.done { background: #14532d; color: #86efac; border-color: #4ade80; }
    .cr-mek-btn:disabled { opacity: 0.45; cursor: not-allowed; }

    .cr-train-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 3px; }
    .cr-train-btn {
      cursor: pointer; position: relative; padding: 4px 2px;
      background: #14532d; color: #dcfce7; border: 1px solid #05070a;
      box-shadow: inset 1px 1px 0 #4ade80;
      font: 900 7.5px/1.15 ui-monospace, monospace;
      display: flex; flex-direction: column; align-items: center; gap: 1px;
    }
    .cr-train-btn:disabled { opacity: 0.42; background: #1e242e; color: #94a3b8; box-shadow: none; cursor: not-allowed; }
    .cr-train-cost { font-size: 7px; color: #fef08a; }
    .cr-train-q {
      position: absolute; top: -7px; right: -1px; padding: 0 2px;
      background: #ca8a04; color: #05070a; font-size: 7px; font-weight: 900; border: 1px solid #05070a;
      line-height: 1.1;
    }

    /* Retro Heavy-Metal Modals */
    .cr-modal {
      position: fixed; inset: 0; pointer-events: auto; z-index: 40;
      background: rgba(5, 7, 10, 0.88);
      display: flex; align-items: center; justify-content: center; padding: 10px;
      overflow-y: auto;
    }
    .cr-modal.hidden { display: none; }
    .cr-panel {
      width: 100%; max-width: 430px; max-height: 92vh; overflow-y: auto;
      background: linear-gradient(180deg, #1d212b 0%, #0e1118 100%);
      border: 2px solid #05070a;
      box-shadow: inset 2px 2px 0 #5b6a7d, inset -2px -2px 0 #080a0e, 0 6px 0 #05070a;
      padding: 10px; box-sizing: border-box;
      display: flex; flex-direction: column; gap: 7px;
    }
    .cr-marquee {
      margin: 0; text-align: center; font-size: 15px; font-weight: 900; letter-spacing: 0.05em;
      color: #facc15; text-shadow: 2px 2px 0 #05070a;
    }
    .cr-splash-wrap {
      width: 100%; max-width: 320px; aspect-ratio: 16 / 9; margin: 0 auto;
      border: 2px solid #ca8a04; box-shadow: 0 3px 0 #05070a; overflow: hidden; background: #090b10;
    }
    .cr-splash { width: 100%; height: 100%; display: block; image-rendering: pixelated; }
    .cr-head { display: flex; align-items: center; gap: 9px; }
    .cr-portrait {
      width: 60px; height: 60px; flex-shrink: 0;
      image-rendering: pixelated; border: 2px solid #05070a;
      box-shadow: inset 1px 1px 0 #ca8a04, 0 2px 0 #05070a; background: #0b0e14;
    }
    .cr-sub { font-size: 10px; color: #cbd5e1; line-height: 1.3; }
    .cr-quote {
      padding: 6px 8px; background: #191322; border-left: 4px solid #facc15;
      font-size: 10px; font-weight: 900; color: #fef08a; line-height: 1.3;
    }
    .cr-card {
      text-align: left; cursor: pointer; width: 100%;
      background: #1b2230; border: 2px solid #05070a;
      box-shadow: inset 2px 2px 0 #3f4b59, 0 3px 0 #05070a;
      padding: 7px; color: #f8fafc; font-family: inherit;
      display: flex; align-items: center; gap: 9px;
    }
    .cr-card:hover { background: #263144; box-shadow: inset 2px 2px 0 #facc15, 0 3px 0 #05070a; }
    .cr-card.resume { background: #143624; border-color: #4ade80; }
    .cr-card:disabled { opacity: 0.45; cursor: not-allowed; }
    .cr-card-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .cr-card-head { display: flex; justify-content: space-between; gap: 6px; font-weight: 900; font-size: 11px; }
    .cr-up { color: #4ade80; font-size: 9.5px; font-weight: 900; }
    .cr-down { color: #f87171; font-size: 9.5px; font-weight: 900; }
    .cr-actions { display: flex; gap: 6px; flex-wrap: wrap; }
    .cr-action-btn {
      flex: 1; min-width: 92px; cursor: pointer; padding: 7px 8px;
      font: 900 10px/1.2 ui-monospace, monospace;
      background: #273240; color: #f8fafc; border: 2px solid #05070a;
      box-shadow: inset 2px 2px 0 #5b6a7d, 0 3px 0 #05070a;
    }
    .cr-action-btn.primary { background: #ca8a04; color: #05070a; box-shadow: inset 2px 2px 0 #fef08a, 0 3px 0 #05070a; }
    .cr-action-btn:disabled { opacity: 0.45; cursor: not-allowed; }
  `;
  document.head.appendChild(style);
}

function setTxt(el: Element, txt: string): void {
  if (el.textContent !== txt) el.textContent = txt;
}

export function createCrusadeHud(root: HTMLElement, cb: CrusadeHudCallbacks): CrusadeHudController {
  ensureCrusadeStyles();

  root.innerHTML = `
    <div class="cr-wrap">
      <div>
        <div class="cr-top">
          <div class="cr-row">
            <span class="cr-pill" id="cr-stage">M1·T1</span>
            <div class="cr-hp-wrap">
              <div class="cr-hp-fill" id="cr-hp-fill"></div>
              <div class="cr-hp-lbl" id="cr-hp-lbl">BOSS 350/350</div>
            </div>
            <span class="cr-pill" id="cr-pop">5/10</span>
            <span class="cr-pill" id="cr-scrap">⚙75</span>
            <span class="cr-pill fury" id="cr-fury">🔥0</span>
            <button class="cr-btn-sm" id="cr-mute" title="Toggle Audio [M]">SFX</button>
            <button class="cr-btn-sm" id="cr-snap" title="Snap Camera [Space]">CAM</button>
            <button class="cr-btn-sm" id="cr-arc" title="Legacy SC2 Archives">ARC</button>
          </div>
          <div class="cr-obj-row">
            <div class="cr-obj" id="cr-obj">Objective</div>
            <span class="cr-glory-inline" id="cr-glory">★0</span>
          </div>
        </div>
        <div class="cr-wargod hidden" id="cr-wargod">
          <img class="cr-wargod-img" src="./art/crusade/portrait_wargod.png" alt="Cosmic War-God" />
          <div class="cr-wargod-txt" id="cr-wargod-txt"></div>
        </div>
      </div>

      <div class="cr-deck" id="cr-deck">
        <div class="cr-squad-bar">
          <div class="cr-grp-pills">
            <button class="cr-order-btn" data-grp="all" id="cr-grp-all">ALL</button>
            <button class="cr-order-btn" data-grp="hero" id="cr-grp-hero">HERO</button>
            <button class="cr-order-btn" data-grp="boyz" id="cr-grp-boyz">BOYZ</button>
            <button class="cr-order-btn" data-grp="dakka" id="cr-grp-dakka">DAKKA</button>
            <button class="cr-order-btn" data-grp="rigs" id="cr-grp-rigs">RIGS</button>
          </div>
          <div class="cr-ord-pills">
            <button class="cr-order-btn atk" id="cr-amove" title="Attack-Move [A]">A-MV</button>
            <button class="cr-order-btn" id="cr-hold" title="Hold Position [H]">HOLD</button>
            <button class="cr-order-btn rally" id="cr-rally" title="Set Rally Flag">⚑</button>
            <button class="cr-dock-toggle" id="cr-dock-toggle" title="Switch Combat/Base [B]">BASE</button>
          </div>
        </div>

        <div class="cr-console">
          <div class="cr-combat-pane" id="cr-combat-pane">
            <div class="cr-spells" id="cr-spells">
              ${([0, 1, 2, 3, 4] as const)
                .map(
                  (s) => `
                <button class="cr-spell ${s === 4 ? 'calldown' : ''}" data-spell="${s}">
                  <span class="cr-spell-key" id="cr-skey-${s}">Q</span>
                  <img class="cr-spell-ico" id="cr-sico-${s}" src="./art/icons/icon_mind_blast.png" alt="" />
                  <span class="cr-spell-name" id="cr-snm-${s}">SKILL</span>
                  <span class="cr-spell-cd" id="cr-scd-${s}"></span>
                </button>
              `,
                )
                .join('')}
            </div>
          </div>

          <div class="cr-base-pane" id="cr-base-pane">
            <div class="cr-base-top">
              <button class="cr-tier-btn" id="cr-tier-btn">HQ → T2 (110⚙ 45🔥)</button>
              <div class="cr-mek-row" id="cr-mek-row"></div>
            </div>
            <div class="cr-train-grid" id="cr-train-grid"></div>
          </div>
        </div>
      </div>
    </div>

    <div class="cr-pad-pop hidden" id="cr-pad-pop"></div>
    <div class="cr-modal hidden" id="cr-modal"></div>
  `;

  const req = <T extends Element>(sel: string): T => {
    const el = root.querySelector<T>(sel);
    if (!el) throw new Error(`Crusade HUD missing ${sel}`);
    return el;
  };
  const stageEl = req('#cr-stage');
  const hpFill = req<HTMLElement>('#cr-hp-fill');
  const hpLbl = req('#cr-hp-lbl');
  const popEl = req('#cr-pop');
  const scrapEl = req('#cr-scrap');
  const furyEl = req('#cr-fury');
  const gloryEl = req('#cr-glory');
  const muteBtn = req<HTMLButtonElement>('#cr-mute');
  const objEl = req('#cr-obj');
  const wargodEl = req('#cr-wargod');
  const wargodTxt = req('#cr-wargod-txt');
  const deckEl = req('#cr-deck');
  const combatPane = req('#cr-combat-pane');
  const basePane = req('#cr-base-pane');
  const amoveBtn = req('#cr-amove');
  const rallyBtn = req('#cr-rally');
  const dockToggleBtn = req('#cr-dock-toggle');
  const tierBtn = req<HTMLButtonElement>('#cr-tier-btn');
  const mekRow = req('#cr-mek-row');
  const trainGrid = req('#cr-train-grid');
  const padPopEl = req<HTMLElement>('#cr-pad-pop');
  const modalEl = req('#cr-modal');

  muteBtn.addEventListener('click', () => cb.onToggleMute());
  root.querySelector('#cr-snap')?.addEventListener('click', () => cb.onSnapCamera());
  root.querySelector('#cr-arc')?.addEventListener('click', () => cb.onOpenArchives());
  amoveBtn.addEventListener('click', () => cb.onToggleAttackMoveArm());
  root.querySelector('#cr-hold')?.addEventListener('click', () => cb.onHoldSelected());
  rallyBtn.addEventListener('click', () => cb.onToggleRallyArm());
  dockToggleBtn.addEventListener('click', () => cb.onToggleDockMode());
  tierBtn.addEventListener('click', () => cb.onUpgradeHqTier());

  const grpBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-grp]'));
  for (const btn of grpBtns) {
    btn.addEventListener('click', () => {
      const g = btn.dataset['grp'] as SquadGroupId | undefined;
      if (g) cb.onSelectSquadGroup(g);
    });
  }

  const spellBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-spell]'));
  for (const btn of spellBtns) {
    btn.addEventListener('click', () => {
      const s = Number(btn.dataset['spell']) as CrusadeSpellSlot;
      cb.onPressSpell(s);
    });
  }

  // Event delegation for dynamic Base Train, Mek Upgrades & Pad Popover buttons
  trainGrid.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-train]');
    const k = btn?.dataset['train'] as TrainableUnitKind | undefined;
    if (k) cb.onTrainUnit(k);
  });
  mekRow.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-mek]');
    const id = btn?.dataset['mek'] as MekUpgradeId | undefined;
    if (id) cb.onStartMekUpgrade(id);
  });
  padPopEl.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!t) return;
    if (t.dataset['padClose']) {
      cb.onClosePadPopover();
      return;
    }
    const padId = Number(t.dataset['padId']);
    if (t.dataset['buildKind']) {
      cb.onBuildPad(padId, t.dataset['buildKind'] as Exclude<BasePadKind, 'empty'>);
    } else if (t.dataset['padRepair']) {
      cb.onRepairPad(padId);
    } else if (t.dataset['padSalvage']) {
      cb.onSalvagePad(padId);
    }
  });

  let lastTrainSig = '';
  let lastMekSig = '';
  let lastPadPopSig = '';
  let lastClassSig = '';
  let lastModalSig = '';

  const renderPadPopover = (run: CrusadeRunState): void => {
    const padId = cb.getSelectedPadId();
    if (run.phase !== 'playing' || padId === null) {
      padPopEl.classList.add('hidden');
      lastPadPopSig = '';
      return;
    }
    const pad = run.basePads.find((p) => p.id === padId);
    const screenPos = cb.getPadScreenPos(padId);
    if (!pad || pad.team !== 'player' || !screenPos) {
      padPopEl.classList.add('hidden');
      lastPadPopSig = '';
      return;
    }

    padPopEl.classList.remove('hidden');
    const vw = window.innerWidth;
    const clampedX = Math.max(126, Math.min(vw - 126, screenPos.x));
    const clampedY = Math.max(150, Math.min(window.innerHeight - 165, screenPos.y - 26));
    padPopEl.style.left = `${Math.round(clampedX)}px`;
    padPopEl.style.top = `${Math.round(clampedY)}px`;

    const sig = `${pad.id}:${pad.kind}:${Math.floor(pad.hp)}:${pad.buildProgress >= 1 ? 1 : 0}:${run.hqTier}:${Math.floor(run.scrap / 5)}:${Math.floor(run.fury / 5)}`;
    if (sig === lastPadPopSig) return;
    lastPadPopSig = sig;

    if (pad.kind === 'empty') {
      const btns = BASE_PAD_SPECS.map((spec) => {
        const sc = getPadScrapCost(run, spec.kind);
        const locked = run.hqTier < spec.requiredTier;
        const canAfford = !locked && run.scrap >= sc && run.fury >= spec.furyCost;
        const costText = locked
          ? `NEEDS HQ T${spec.requiredTier}`
          : spec.furyCost > 0
            ? `${sc}⚙ ${spec.furyCost}🔥`
            : `${sc}⚙`;
        return `
          <button class="cr-pad-btn" data-pad-id="${pad.id}" data-build-kind="${spec.kind}" ${canAfford ? '' : 'disabled'}>
            <span>${spec.name.toUpperCase()}</span>
            <span class="cr-pad-cost">${costText}</span>
          </button>
        `;
      }).join('');
      padPopEl.innerHTML = `
        <div class="cr-pad-head">
          <span>BUILD ON BASE PAD</span>
          <button class="cr-btn-sm" data-pad-close="1">×</button>
        </div>
        <div class="cr-pad-grid">${btns}</div>
      `;
    } else {
      const spec = getBasePadSpec(pad.kind);
      const needsRepair = pad.buildProgress >= 1 && pad.hp < pad.maxHp;
      const refund = Math.round(getPadScrapCost(run, pad.kind) * 0.5);
      padPopEl.innerHTML = `
        <div class="cr-pad-head">
          <span>${spec.name.toUpperCase()} (${Math.ceil(pad.hp)}/${pad.maxHp})</span>
          <button class="cr-btn-sm" data-pad-close="1">×</button>
        </div>
        <div class="cr-sub">${spec.desc}</div>
        <div class="cr-pad-grid">
          <button class="cr-pad-btn" data-pad-id="${pad.id}" data-pad-repair="1" ${needsRepair && run.scrap >= 20 ? '' : 'disabled'}>
            <span>REPAIR PAD</span>
            <span class="cr-pad-cost">20⚙</span>
          </button>
          <button class="cr-pad-btn" data-pad-id="${pad.id}" data-pad-salvage="1">
            <span>SALVAGE</span>
            <span class="cr-pad-cost">+${refund}⚙</span>
          </button>
        </div>
      `;
    }
  };

  const renderModal = (run: CrusadeRunState, meta: CrusadeMetaState): void => {
    const show = run.phase !== 'playing';
    modalEl.classList.toggle('hidden', !show);
    deckEl.classList.toggle('hidden', show);
    if (!show) {
      lastModalSig = '';
      return;
    }

    const savedSnap = run.phase === 'draft' ? loadCrusadeCheckpoint() : null;
    const sig = `${run.phase}:${run.rerollsLeft}:${meta.glory}:${meta.selectedTier}:${run.selectedStartMission}:${run.selectedNextMission}:${savedSnap?.missionIndex ?? -1}:${run.candidates.map((c) => c.name).join(',')}:${run.intermissionOffer.join(',')}:${meta.unlockedClasses.join(',')}:${meta.unlockedWarband.join(',')}:${meta.popCapLevel}:${meta.startScrapLevel}:${meta.salvageLevel}:${meta.favorLevel}`;
    if (sig === lastModalSig) return;
    lastModalSig = sig;

    if (run.phase === 'draft') {
      const resumeHtml = savedSnap
        ? `<button class="cr-card resume" id="cr-resume-btn">
             <img class="cr-portrait" src="${getHeroClassSpec(savedSnap.heroCandidate.classId).portrait}" alt="Resume" />
             <div class="cr-card-body">
               <div class="cr-card-head">
                 <span>RESUME CRUSADE — ACT ${(savedSnap.actIndex ?? Math.min(4, savedSnap.missionIndex)) + 1}/5</span>
                 <span style="color:#4ade80">PLAY</span>
               </div>
               <div class="cr-sub">${savedSnap.heroCandidate.name} · ${getMissionCatalogEntry(savedSnap.missionIndex).title} · ★${savedSnap.gloryPot}</div>
             </div>
           </button>`
        : '';

      const tierRow =
        meta.highestTier > 0
          ? `<div class="cr-row" style="justify-content:flex-start;gap:4px">
               <span class="cr-sub">CRUSADE TIER:</span>
               ${Array.from({ length: meta.highestTier + 1 }, (_, t) => {
                 const on = meta.selectedTier === t ? 'on' : '';
                 return `<button class="cr-btn-sm ${on}" data-tier="${t}">T${t}</button>`;
               }).join('')}
             </div>`
          : '';

      const selectedEntry = getMissionCatalogEntry(run.selectedStartMission);
      const missionChips = CRUSADE_MISSION_CATALOG.map((m) => {
        const on = run.selectedStartMission === m.index ? 'on' : '';
        return `<button class="cr-btn-sm ${on}" data-start-mission="${m.index}" style="text-align:left;padding:3px 5px;overflow:hidden;text-overflow:ellipsis">${m.shortTag.split('·')[0]?.trim()} ${m.title}</button>`;
      }).join('');
      const missionPickerHtml = `
        <div style="display:flex;flex-direction:column;gap:4px;background:#111520;border:1px solid #3c4657;padding:5px 6px">
          <div class="cr-row">
            <span class="cr-sub" style="color:#facc15;font-weight:900">DROP ZONE (5 ACTS · CLASSIC & SC2 PORTS):</span>
            <span class="cr-sub" style="color:#38bdf8">${selectedEntry.sc2Origin}</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:3px">${missionChips}</div>
          <div class="cr-sub" style="color:#e2e8f0">${selectedEntry.summary}</div>
        </div>
      `;

      const cards = run.candidates
        .map((c, idx) => {
          const spec = getHeroClassSpec(c.classId);
          return `
            <button class="cr-card" data-pick-hero="${idx}">
              <img class="cr-portrait" src="${spec.portrait}" alt="${spec.name}" />
              <div class="cr-card-body">
                <div class="cr-card-head">
                  <span>${c.name}</span>
                  <span style="color:#facc15">${spec.name.toUpperCase()}</span>
                </div>
                <div class="cr-sub">${spec.playstyle}</div>
                <div class="cr-up">+ ${c.quirk.name}: ${c.quirk.upside}</div>
                <div class="cr-down">− ${c.quirk.downside}</div>
              </div>
            </button>
          `;
        })
        .join('');

      modalEl.innerHTML = `
        <div class="cr-panel">
          <h2 class="cr-marquee">SPACE ORC CRUSADE</h2>
          <div class="cr-splash-wrap">
            <img class="cr-splash" src="./art/crusade/crusade_splash.png" alt="Space Orc Crusade" />
          </div>
          <div class="cr-quote">“5 ACTS · 10 MISSIONS! PICK CLASSIC OR S-TIER SC2 PORTS, CAPTURE NODES, BRAWL FER FURY, AN’ KRUMP EM ALL!!”</div>
          <div class="cr-row">
            <span class="cr-pill">ALTAR GLORY: ★${meta.glory}</span>
            <span class="cr-pill">WINS: ${meta.totalWins} · SPLATS: ${meta.totalDeaths}</span>
          </div>
          ${resumeHtml}
          ${tierRow}
          ${missionPickerHtml}
          ${cards}
          <div class="cr-actions">
            <button class="cr-action-btn" id="cr-reroll" ${run.rerollsLeft <= 0 ? 'disabled' : ''}>REROLL (${run.rerollsLeft})</button>
            <button class="cr-action-btn primary" id="cr-open-altar">GOD ALTAR (★${meta.glory})</button>
            <button class="cr-action-btn" id="cr-draft-arc">SC2 ARCHIVES</button>
          </div>
        </div>
      `;

      if (savedSnap) {
        modalEl
          .querySelector('#cr-resume-btn')
          ?.addEventListener('click', () => cb.onResumeCheckpoint(savedSnap));
      }
      modalEl.querySelectorAll<HTMLButtonElement>('[data-start-mission]').forEach((b) => {
        b.addEventListener('click', () =>
          cb.onSelectStartMission(Number(b.dataset['startMission']) as CrusadeMissionIndex),
        );
      });
      modalEl.querySelectorAll<HTMLButtonElement>('[data-pick-hero]').forEach((b) => {
        b.addEventListener('click', () => cb.onSelectHero(Number(b.dataset['pickHero'])));
      });
      modalEl.querySelectorAll<HTMLButtonElement>('[data-tier]').forEach((b) => {
        b.addEventListener('click', () => cb.onSelectTier(Number(b.dataset['tier'])));
      });
      modalEl.querySelector('#cr-reroll')?.addEventListener('click', () => cb.onRerollDraft());
      modalEl.querySelector('#cr-open-altar')?.addEventListener('click', () => cb.onOpenAltar());
      modalEl.querySelector('#cr-draft-arc')?.addEventListener('click', () => cb.onOpenArchives());
      return;
    }

    if (run.phase === 'intermission') {
      const nextAct = CRUSADE_ACTS[Math.min(4, run.actIndex + 1)];
      const branchHtml = nextAct
        ? (() => {
            const mA = getMissionCatalogEntry(nextAct.classicMission);
            const mB = getMissionCatalogEntry(nextAct.sc2Mission);
            const btn = (m: typeof mA): string => {
              const on = run.selectedNextMission === m.index;
              return `
                <button class="cr-card" data-next-mission="${m.index}" style="${on ? 'border-color:#facc15;background:#262015' : ''}">
                  <div class="cr-card-body">
                    <div class="cr-card-head">
                      <span>${m.title}</span>
                      <span style="color:${on ? '#4ade80' : '#38bdf8'}">${on ? '✓ SELECTED' : m.sc2Origin}</span>
                    </div>
                    <div class="cr-sub">${m.summary}</div>
                  </div>
                </button>
              `;
            };
            return `
              <div class="cr-sub" style="color:#facc15;font-weight:900">CHOOSE ACT ${run.actIndex + 2}/5 MISSION:</div>
              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px">${btn(mA)}${btn(mB)}</div>
            `;
          })()
        : '';

      const offers = run.intermissionOffer
        .map((id, idx) => {
          const b = getBlessingSpec(id);
          return `
            <button class="cr-card" data-blessing="${idx}">
              <div class="cr-card-body">
                <div class="cr-card-head">
                  <span>${b.name}</span>
                  <span style="color:#facc15">[${b.tag}]</span>
                </div>
                <div class="cr-sub">${b.desc}</div>
              </div>
            </button>
          `;
        })
        .join('');

      modalEl.innerHTML = `
        <div class="cr-panel">
          <h2 class="cr-marquee">ACT ${run.actIndex + 1}/5 KRUMPED!!</h2>
          <div class="cr-head">
            <img class="cr-portrait" src="./art/crusade/portrait_wargod.png" alt="War-God" />
            <div class="cr-quote">“PROGRESS AUTO-SAVED! PICK YER NEXT BATTLEFIELD AN’ ONE OF MY RIDICULOUS BLESSIN’S FER ACT ${run.actIndex + 2}!!”</div>
          </div>
          ${branchHtml}
          <div class="cr-sub" style="color:#facc15;font-weight:900">PICK WAR-GOD BLESSING TO DEPLOY:</div>
          ${offers}
          <button class="cr-action-btn" id="cr-patchup">SKIP BLESSING → +60 STARTING SCRAP & +45 GLORY</button>
        </div>
      `;
      modalEl.querySelectorAll<HTMLButtonElement>('[data-next-mission]').forEach((b) => {
        b.addEventListener('click', () =>
          cb.onSelectNextMission(Number(b.dataset['nextMission']) as CrusadeMissionIndex),
        );
      });
      modalEl.querySelectorAll<HTMLButtonElement>('[data-blessing]').forEach((b) => {
        b.addEventListener('click', () => cb.onPickBlessing(Number(b.dataset['blessing'])));
      });
      modalEl.querySelector('#cr-patchup')?.addEventListener('click', () => cb.onPatchUp());
      return;
    }

    if (run.phase === 'altar') {
      const upgrades = listAltarUpgrades(meta)
        .map(
          (u) => `
          <button class="cr-card" data-altar="${u.id}" ${u.purchased || meta.glory < u.cost ? 'disabled' : ''}>
            <div class="cr-card-body">
              <div class="cr-card-head">
                <span>${u.name}</span>
                <span style="color:${u.purchased ? '#4ade80' : '#facc15'}">${u.levelText}</span>
              </div>
              <div class="cr-sub">${u.desc}</div>
            </div>
          </button>
        `,
        )
        .join('');

      modalEl.innerHTML = `
        <div class="cr-panel">
          <h2 class="cr-marquee">REINCARNATION ALTAR</h2>
          <div class="cr-head">
            <img class="cr-portrait" src="./art/crusade/portrait_wargod.png" alt="War-God" />
            <div class="cr-quote">“SPEND YER SHINY GLORY (★${meta.glory}) ON BIGGER GUNZ, MEGA-NOBZ, AN’ BATTLE-WAGONS!!”</div>
          </div>
          ${upgrades}
          <button class="cr-action-btn primary" id="cr-altar-back">BACK TO HERO DRAFT</button>
        </div>
      `;
      modalEl.querySelectorAll<HTMLButtonElement>('[data-altar]').forEach((b) => {
        b.addEventListener('click', () =>
          cb.onBuyAltarUpgrade(b.dataset['altar'] as AltarUpgradeId),
        );
      });
      modalEl.querySelector('#cr-altar-back')?.addEventListener('click', () => cb.onCloseAltar());
      return;
    }

    // VICTORY or DEFEAT
    const isWin = run.phase === 'victory';
    modalEl.innerHTML = `
      <div class="cr-panel">
        <h2 class="cr-marquee">${isWin ? '5-SECTOR CRUSADE CHAMPION!!' : 'GLORIOUS SPLAT!!'}</h2>
        <div class="cr-head">
          <img class="cr-portrait" src="./art/crusade/portrait_wargod.png" alt="War-God" />
          <div class="cr-quote">“${isWin ? run.warGodLine : run.deathRoast}”</div>
        </div>
        <div class="cr-row">
          <span class="cr-pill">GLORY BANKED: +★${run.bankedGlory}</span>
          <span class="cr-pill">TOTAL ALTAR: ★${meta.glory}</span>
        </div>
        <div class="cr-sub">
          Hero: ${run.heroCandidate?.name ?? run.heroClass.name} · Act ${run.actIndex + 1}${run.missionIndex >= 5 ? 'B' : 'A'}/5 · Kills: ${run.kills} · Outposts: ${run.outpostsCaptured} · Time: ${Math.floor(run.totalTime / 60)}m ${Math.floor(run.totalTime % 60)}s
        </div>
        <div class="cr-actions">
          <button class="cr-action-btn primary" id="cr-end-altar">SPEND GLORY AT ALTAR</button>
          <button class="cr-action-btn" id="cr-end-again">REINCARNATE NOW</button>
        </div>
      </div>
    `;
    modalEl.querySelector('#cr-end-altar')?.addEventListener('click', () => cb.onOpenAltar());
    modalEl.querySelector('#cr-end-again')?.addEventListener('click', () => cb.onStartNewCrusade());
  };

  return {
    sync(): void {
      const run = cb.getRun();
      const meta = cb.getMeta();
      const hero = getCrusadeHero(run);

      // Top bar stats
      const branch = run.missionIndex >= 5 ? 'B' : 'A';
      setTxt(stageEl, `A${run.actIndex + 1}${branch}·T${run.hqTier}`);
      const pop = getWarbandPop(run);
      const popCap = getEffectivePopCap(run, meta);
      setTxt(popEl, `${pop}/${popCap}`);
      setTxt(scrapEl, `⚙${run.scrap}`);
      setTxt(furyEl, `🔥${Math.floor(run.fury)}`);
      setTxt(gloryEl, `★${run.gloryPot}`);
      setTxt(objEl, run.objectiveText);
      muteBtn.classList.toggle('on', meta.muted);
      setTxt(muteBtn, meta.muted ? 'MUTE' : 'SFX');

      if (hero) {
        const pct = Math.max(0, Math.min(100, (hero.hp / Math.max(1, hero.maxHp)) * 100));
        hpFill.style.width = `${pct.toFixed(1)}%`;
        hpFill.className = `cr-hp-fill ${pct < 30 ? 'low' : pct < 60 ? 'mid' : ''}`;
        const shortTag =
          run.heroClass.id === 'megaboss'
            ? 'BOSS'
            : run.heroClass.id === 'kommando'
              ? 'KOMM'
              : 'MEK';
        setTxt(hpLbl, `${shortTag} ${Math.ceil(hero.hp)}/${hero.maxHp}`);
      } else if (run.heroRezTimer > 0) {
        const pct = Math.max(0, Math.min(100, (1 - run.heroRezTimer / 15) * 100));
        hpFill.style.width = `${pct.toFixed(1)}%`;
        hpFill.className = 'cr-hp-fill rez';
        setTxt(hpLbl, `REZ ${Math.ceil(run.heroRezTimer)}s`);
      } else {
        hpFill.style.width = '0%';
        hpFill.className = 'cr-hp-fill low';
        setTxt(hpLbl, 'DOWN');
      }

      // War-God announcer banner
      const showGod = run.phase === 'playing' && run.warGodTimer > 0 && run.warGodLine.length > 0;
      wargodEl.classList.toggle('hidden', !showGod);
      if (showGod) setTxt(wargodTxt, `WAR-GOD: “${run.warGodLine}”`);

      // Squad group pills & live counts
      const counts: Record<SquadGroupId, number> = { all: 0, hero: 0, boyz: 0, dakka: 0, rigs: 0 };
      for (const u of run.units) {
        const g = getUnitSquadGroup(u);
        if (g && u.hp > 0) {
          counts.all++;
          counts[g]++;
        }
      }
      for (const btn of grpBtns) {
        const g = btn.dataset['grp'] as SquadGroupId;
        btn.classList.toggle('active', run.activeGroup === g);
        const label = g.toUpperCase();
        setTxt(btn, g === 'hero' ? (counts.hero > 0 ? 'HERO' : 'REZ') : `${label} ${counts[g]}`);
      }
      amoveBtn.classList.toggle('active', cb.isArmingAttackMove());
      rallyBtn.classList.toggle('active', cb.isArmingRally());

      // Phone COMBAT / BASE dock switch
      const dockMode = cb.getDockMode();
      combatPane.classList.toggle('cr-pane-hidden', dockMode !== 'combat');
      basePane.classList.toggle('cr-pane-hidden', dockMode !== 'base');
      dockToggleBtn.classList.toggle('base-on', dockMode === 'base');
      setTxt(dockToggleBtn, dockMode === 'base' ? 'COMBAT' : 'BASE');

      // Hero Spell Buttons
      if (lastClassSig !== run.heroClass.id) {
        lastClassSig = run.heroClass.id;
        for (const ab of run.heroClass.abilities) {
          setTxt(req(`#cr-skey-${ab.slot}`), ab.key);
          setTxt(req(`#cr-snm-${ab.slot}`), ab.name);
          req<HTMLImageElement>(`#cr-sico-${ab.slot}`).src = `./art/icons/${ab.iconKey}.png`;
        }
      }
      const armed = cb.getArmedSpell();
      for (const btn of spellBtns) {
        const s = Number(btn.dataset['spell']) as CrusadeSpellSlot;
        const cd = run.spellCooldowns[s] ?? 0;
        btn.classList.toggle('armed', armed === s);
        btn.disabled = !hero || cd > 0;
        const cdEl = req(`#cr-scd-${s}`);
        cdEl.classList.toggle('show', cd > 0);
        if (cd > 0) setTxt(cdEl, `${Math.ceil(cd)}s`);
      }

      // HQ Tier Upgrade Button
      if (!run.hasHq) {
        tierBtn.disabled = true;
        setTxt(tierBtn, 'FORWARD RAID (NO HQ)');
      } else if (run.hqUpgradeTimer > 0) {
        tierBtn.disabled = true;
        setTxt(tierBtn, `TECH T${run.hqTier + 1} · ${Math.ceil(run.hqUpgradeTimer)}s`);
      } else if (run.hqTier >= 3) {
        tierBtn.disabled = true;
        setTxt(tierBtn, 'HQ MAX · T3 FULL WAAAGH!');
      } else {
        const nextSpec = getHqTierSpec((run.hqTier + 1) as 2 | 3);
        tierBtn.disabled = run.scrap < nextSpec.scrapCost || run.fury < nextSpec.furyCost;
        setTxt(tierBtn, `HQ → T${nextSpec.tier} (${nextSpec.scrapCost}⚙ ${nextSpec.furyCost}🔥)`);
      }

      // Mek-Shop Tech Upgrades Row
      const hasMek = hasOperationalPad(run, 'mek_shop');
      const mekSig = `${hasMek}:${run.hqTier}:${run.mekUpgrades.join(',')}:${run.activeMekResearch?.id ?? ''}:${Math.ceil(run.activeMekResearch?.remaining ?? 0)}:${Math.floor(run.scrap / 10)}:${Math.floor(run.fury / 5)}`;
      if (mekSig !== lastMekSig) {
        lastMekSig = mekSig;
        mekRow.innerHTML = MEK_UPGRADE_SPECS.map((m) => {
          const done = run.mekUpgrades.includes(m.id);
          const active = run.activeMekResearch?.id === m.id;
          const canBuy =
            !done &&
            !run.activeMekResearch &&
            hasMek &&
            run.hqTier >= m.requiredTier &&
            run.scrap >= m.scrapCost &&
            run.fury >= m.furyCost;
          const label = done
            ? `${m.shortName} ✓`
            : active
              ? `${m.shortName} ${Math.ceil(run.activeMekResearch?.remaining ?? 0)}s`
              : `${m.shortName} ${m.scrapCost}⚙`;
          return `<button class="cr-mek-btn ${done ? 'done' : ''}" data-mek="${m.id}" title="${m.desc}" ${canBuy ? '' : 'disabled'}>${label}</button>`;
        }).join('');
      }

      // Unit Production Queue Grid (6 units: Choppa, Shoota, Burna, Buggy, Mega-Nob, Battle-Wagon)
      const qCounts = new Map<TrainableUnitKind, { count: number; rem: number }>();
      for (const q of run.trainQueue) {
        const prev = qCounts.get(q.kind);
        if (!prev) qCounts.set(q.kind, { count: 1, rem: q.remaining });
        else prev.count += 1;
      }
      const hasHut = hasOperationalPad(run, 'boyz_hut');
      const trainSig = `${meta.unlockedWarband.join(',')}:${run.hqTier}:${hasHut}:${hasMek}:${pop}/${popCap}:${Math.floor(run.scrap / 5)}:${Math.floor(run.fury / 5)}:${run.trainQueue.map((q) => `${q.kind}${Math.ceil(q.remaining)}`).join(',')}`;
      if (trainSig !== lastTrainSig) {
        lastTrainSig = trainSig;
        trainGrid.innerHTML = WARBAND_SPECS.map((w) => {
          const unlocked = meta.unlockedWarband.includes(w.kind);
          const cost = getReinforceCost(run, w.kind);
          const padOk =
            w.requiredPad === 'boyz_hut' ? hasHut || (!run.hasHq && w.requiredTier === 1) : hasMek;
          const tierOk = run.hqTier >= w.requiredTier || (!run.hasHq && w.requiredTier === 1);
          const canTrain =
            unlocked &&
            padOk &&
            tierOk &&
            pop + w.popCost <= popCap &&
            run.scrap >= cost &&
            run.fury >= w.furyCost;
          const qi = qCounts.get(w.kind);
          const costLine = !unlocked
            ? 'ALTAR'
            : !tierOk
              ? `T${w.requiredTier}`
              : !padOk
                ? w.requiredPad === 'mek_shop'
                  ? 'MEK'
                  : 'HUT'
                : w.furyCost > 0
                  ? `${cost}⚙${w.furyCost}🔥`
                  : `${cost}⚙`;
          return `
            <button class="cr-train-btn" data-train="${w.kind}" title="${w.name}: ${w.role}" ${canTrain ? '' : 'disabled'}>
              <span>${w.shortName}</span>
              <span class="cr-train-cost">${costLine}</span>
              ${qi ? `<span class="cr-train-q">${qi.count}·${Math.ceil(qi.rem)}s</span>` : ''}
            </button>
          `;
        }).join('');
      }

      renderPadPopover(run);
      renderModal(run, meta);
    },
    destroy(): void {
      root.innerHTML = '';
    },
  };
}
