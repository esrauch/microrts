/**
 * Brom Dark-Iron & Hammered-Bronze Retro Pixel HUD for Space Orc Crusade.
 * - Zero DOM thrashing at 60fps (mutates textContent/styles in-place; modals only re-render on state signature change)
 * - Phone-first 375x812 safe footprint + crisp desktop layout
 */
import { getBlessingSpec, getHeroClassSpec, getWarbandSpec } from '../game/crusade_content';
import { listAltarUpgrades, type AltarUpgradeId } from '../game/crusade_meta';
import { getCrusadeHero, getReinforceCost, getWarbandPop } from '../game/crusade_sim';
import type {
  BannerMode,
  CrusadeMetaState,
  CrusadeRunState,
  CrusadeSpellSlot,
} from '../game/crusade_types';

export interface CrusadeHudCallbacks {
  readonly getRun: () => CrusadeRunState;
  readonly getMeta: () => CrusadeMetaState;
  readonly getArmedSpell: () => CrusadeSpellSlot | null;
  readonly isArmingRally: () => boolean;
  readonly onSelectHero: (index: number) => void;
  readonly onRerollDraft: () => void;
  readonly onOpenAltar: () => void;
  readonly onCloseAltar: () => void;
  readonly onBuyAltarUpgrade: (id: AltarUpgradeId) => void;
  readonly onSelectTier: (tier: number) => void;
  readonly onPickBlessing: (index: number) => void;
  readonly onPatchUp: () => void;
  readonly onStartNewCrusade: () => void;
  readonly onPressSpell: (slot: CrusadeSpellSlot) => void;
  readonly onSetBannerMode: (mode: BannerMode) => void;
  readonly onToggleRallyArm: () => void;
  readonly onReinforce: (kind: 'choppa' | 'shoota' | 'burna' | 'buggy') => void;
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
      padding: 5px 6px; display: flex; flex-direction: column; gap: 4px;
    }
    .cr-row { display: flex; align-items: center; justify-content: space-between; gap: 4px; min-width: 0; }
    .cr-pill {
      padding: 2px 5px; font-size: 10px; font-weight: 900; white-space: nowrap;
      background: #0b0e14; border: 1px solid #3c4657; color: #facc15;
    }
    .cr-hp-wrap {
      flex: 1; min-width: 72px; height: 16px; position: relative;
      background: #090c12; border: 1px solid #475569; overflow: hidden;
    }
    .cr-hp-fill { height: 100%; background: linear-gradient(90deg, #15803d, #4ade80); width: 100%; }
    .cr-hp-fill.mid { background: linear-gradient(90deg, #b45309, #facc15); }
    .cr-hp-fill.low { background: linear-gradient(90deg, #991b1b, #ef4444); }
    .cr-hp-lbl {
      position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
      font-size: 9px; font-weight: 900; text-shadow: 1px 1px 0 #05070a;
    }
    .cr-btn-sm {
      cursor: pointer; padding: 2px 5px; font: 900 9px/1.2 ui-monospace, monospace;
      background: #232a36; color: #e2e8f0; border: 1px solid #05070a;
      box-shadow: inset 1px 1px 0 #525d70; white-space: nowrap;
    }
    .cr-btn-sm.on { background: #b45309; color: #fefce8; border-color: #facc15; }
    .cr-obj {
      font-size: 9.5px; color: #cbd5e1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }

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

    /* Bottom Deck: Warband Banner + Scrap Reinforcements + 5 Hero Ability Buttons */
    .cr-deck {
      pointer-events: auto; align-self: center; width: 100%; max-width: 560px;
      display: flex; flex-direction: column; gap: 5px;
    }
    .cr-warband-bar {
      background: rgba(14, 17, 24, 0.93);
      border: 2px solid #05070a; box-shadow: inset 1px 1px 0 #475569;
      padding: 4px; display: flex; flex-wrap: wrap; align-items: center; gap: 4px;
    }
    .cr-banner-group { display: flex; gap: 3px; }
    .cr-reinf-group { display: flex; gap: 3px; flex: 1; justify-content: flex-end; min-width: 0; }
    .cr-order-btn {
      cursor: pointer; padding: 4px 5px; font: 900 9px/1.1 ui-monospace, monospace;
      background: #1e2532; color: #cbd5e1; border: 1px solid #05070a;
      box-shadow: inset 1px 1px 0 #475569; white-space: nowrap;
    }
    .cr-order-btn.active { background: #b45309; color: #fef08a; border-color: #facc15; }
    .cr-order-btn.rally { background: #1e3a8a; color: #bae6fd; }
    .cr-order-btn.rally.active { background: #ca8a04; color: #05070a; }
    .cr-reinf-btn {
      cursor: pointer; padding: 4px 5px; font: 900 9px/1.1 ui-monospace, monospace;
      background: #14532d; color: #dcfce7; border: 1px solid #05070a;
      box-shadow: inset 1px 1px 0 #4ade80; white-space: nowrap;
    }
    .cr-reinf-btn:disabled { opacity: 0.4; background: #1e242e; color: #64748b; box-shadow: none; cursor: not-allowed; }

    .cr-spells { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; }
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
      width: 28px; height: 28px; image-rendering: pixelated; border: 1px solid #05070a;
      background: #090c12;
    }
    .cr-spell-name { font-size: 8px; font-weight: 900; text-align: center; line-height: 1.05; white-space: nowrap; }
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

    /* Retro Heavy-Metal Modals */
    .cr-modal {
      position: fixed; inset: 0; pointer-events: auto; z-index: 40;
      background: rgba(5, 7, 10, 0.88);
      display: flex; align-items: center; justify-content: center; padding: 10px;
      overflow-y: auto;
    }
    .cr-modal.hidden { display: none; }
    .cr-panel {
      width: 100%; max-width: 420px; max-height: 92vh; overflow-y: auto;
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
      width: 64px; height: 64px; flex-shrink: 0;
      image-rendering: pixelated; border: 2px solid #05070a;
      box-shadow: inset 1px 1px 0 #ca8a04, 0 2px 0 #05070a;
      background: #0b0e14;
    }
    .cr-sub { font-size: 10.5px; color: #cbd5e1; line-height: 1.35; }
    .cr-quote {
      padding: 6px 8px; background: #191322; border-left: 4px solid #facc15;
      font-size: 10.5px; font-weight: 900; color: #fef08a; line-height: 1.3;
    }
    .cr-card {
      text-align: left; cursor: pointer; width: 100%;
      background: #1b2230; border: 2px solid #05070a;
      box-shadow: inset 2px 2px 0 #3f4b59, 0 3px 0 #05070a;
      padding: 7px; color: #f8fafc; font-family: inherit;
      display: flex; align-items: center; gap: 9px;
    }
    .cr-card:hover { background: #263144; box-shadow: inset 2px 2px 0 #facc15, 0 3px 0 #05070a; }
    .cr-card:disabled { opacity: 0.45; cursor: not-allowed; }
    .cr-card-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .cr-card-head { display: flex; justify-content: space-between; gap: 6px; font-weight: 900; font-size: 11px; }
    .cr-up { color: #4ade80; font-size: 9.5px; font-weight: 900; }
    .cr-down { color: #f87171; font-size: 9.5px; font-weight: 900; }
    .cr-actions { display: flex; gap: 6px; flex-wrap: wrap; }
    .cr-action-btn {
      flex: 1; min-width: 92px; cursor: pointer; padding: 7px 8px;
      font: 900 10.5px/1.2 ui-monospace, monospace;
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
            <span class="cr-pill" id="cr-stage">M1</span>
            <div class="cr-hp-wrap">
              <div class="cr-hp-fill" id="cr-hp-fill"></div>
              <div class="cr-hp-lbl" id="cr-hp-lbl">HERO 340/340</div>
            </div>
            <span class="cr-pill" id="cr-pop">BOYZ 5/8</span>
            <span class="cr-pill" id="cr-scrap">⚙30</span>
            <span class="cr-pill" id="cr-glory">★0</span>
            <button class="cr-btn-sm" id="cr-snap" title="Snap Camera [Space]">CAM</button>
            <button class="cr-btn-sm" id="cr-arc" title="Legacy SC2 Archives">ARC</button>
          </div>
          <div class="cr-obj" id="cr-obj">Objective</div>
        </div>
        <div class="cr-wargod hidden" id="cr-wargod">
          <img class="cr-wargod-img" src="./art/crusade/portrait_wargod.png" alt="Cosmic War-God" />
          <div class="cr-wargod-txt" id="cr-wargod-txt"></div>
        </div>
      </div>

      <div class="cr-deck" id="cr-deck">
        <div class="cr-warband-bar">
          <div class="cr-banner-group">
            <button class="cr-order-btn" data-banner="follow">FOLLOW</button>
            <button class="cr-order-btn" data-banner="charge">CHARGE</button>
            <button class="cr-order-btn" data-banner="hold">HOLD</button>
            <button class="cr-order-btn rally" id="cr-rally">⚑ RALLY</button>
          </div>
          <div class="cr-reinf-group" id="cr-reinf-group"></div>
        </div>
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
    </div>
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
  const gloryEl = req('#cr-glory');
  const objEl = req('#cr-obj');
  const wargodEl = req('#cr-wargod');
  const wargodTxt = req('#cr-wargod-txt');
  const deckEl = req('#cr-deck');
  const rallyBtn = req('#cr-rally');
  const reinfGroup = req('#cr-reinf-group');
  const modalEl = req('#cr-modal');

  root.querySelector('#cr-snap')?.addEventListener('click', () => cb.onSnapCamera());
  root.querySelector('#cr-arc')?.addEventListener('click', () => cb.onOpenArchives());
  rallyBtn.addEventListener('click', () => cb.onToggleRallyArm());

  const bannerBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-banner]'));
  for (const btn of bannerBtns) {
    btn.addEventListener('click', () => {
      const m = btn.dataset['banner'] as BannerMode | undefined;
      if (m) cb.onSetBannerMode(m);
    });
  }

  const spellBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-spell]'));
  for (const btn of spellBtns) {
    btn.addEventListener('click', () => {
      const s = Number(btn.dataset['spell']) as CrusadeSpellSlot;
      cb.onPressSpell(s);
    });
  }

  let lastReinfSig = '';
  let lastClassSig = '';
  let lastModalSig = '';

  const renderModal = (run: CrusadeRunState, meta: CrusadeMetaState): void => {
    const show = run.phase !== 'playing';
    modalEl.classList.toggle('hidden', !show);
    deckEl.classList.toggle('hidden', show);
    if (!show) {
      lastModalSig = '';
      return;
    }

    const sig = `${run.phase}:${run.rerollsLeft}:${meta.glory}:${meta.selectedTier}:${run.candidates.map((c) => c.name).join(',')}:${run.intermissionOffer.join(',')}:${meta.unlockedClasses.join(',')}:${meta.unlockedWarband.join(',')}:${meta.popCapLevel}:${meta.startScrapLevel}:${meta.salvageLevel}:${meta.favorLevel}`;
    if (sig === lastModalSig) return;
    lastModalSig = sig;

    if (run.phase === 'draft') {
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
          <div class="cr-quote">“I JUST CHUCKED YER SOUL INTO THREE FRESH BODIES! PICK A WARBOSS AN’ GO KRUMP DA IRON DIRECTORATE!!”</div>
          <div class="cr-row">
            <span class="cr-pill">ALTAR GLORY: ★${meta.glory}</span>
            <span class="cr-pill">WINS: ${meta.totalWins} · SPLATS: ${meta.totalDeaths}</span>
          </div>
          ${tierRow}
          ${cards}
          <div class="cr-actions">
            <button class="cr-action-btn" id="cr-reroll" ${run.rerollsLeft <= 0 ? 'disabled' : ''}>REROLL (${run.rerollsLeft})</button>
            <button class="cr-action-btn primary" id="cr-open-altar">GOD ALTAR (★${meta.glory})</button>
            <button class="cr-action-btn" id="cr-open-arc">SC2 ARCHIVES</button>
          </div>
        </div>
      `;
      modalEl.querySelectorAll<HTMLButtonElement>('[data-pick-hero]').forEach((b) => {
        b.addEventListener('click', () => cb.onSelectHero(Number(b.dataset['pickHero'])));
      });
      modalEl.querySelectorAll<HTMLButtonElement>('[data-tier]').forEach((b) => {
        b.addEventListener('click', () => cb.onSelectTier(Number(b.dataset['tier'])));
      });
      modalEl.querySelector('#cr-reroll')?.addEventListener('click', () => cb.onRerollDraft());
      modalEl.querySelector('#cr-open-altar')?.addEventListener('click', () => cb.onOpenAltar());
      modalEl.querySelector('#cr-open-arc')?.addEventListener('click', () => cb.onOpenArchives());
      return;
    }

    if (run.phase === 'altar') {
      const items = listAltarUpgrades(meta);
      const rows = items
        .map(
          (u) => `
          <button class="cr-card" data-buy="${u.id}" ${u.purchased || meta.glory < u.cost ? 'disabled' : ''}>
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
          <div class="cr-head">
            <img class="cr-portrait" src="./art/crusade/portrait_wargod.png" alt="War-God" />
            <div>
              <h2 class="cr-marquee" style="text-align:left">REINCARNATION ALTAR</h2>
              <div class="cr-sub">Spend permanent <b>★ ${meta.glory} GLORY</b> on Hero Classes, Warband units, and War-God perks!</div>
            </div>
          </div>
          ${rows}
          <div class="cr-actions">
            <button class="cr-action-btn primary" id="cr-altar-back">BACK TO DRAFT</button>
          </div>
        </div>
      `;
      modalEl.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => {
        b.addEventListener('click', () => {
          const id = b.dataset['buy'] as AltarUpgradeId | undefined;
          if (id) cb.onBuyAltarUpgrade(id);
        });
      });
      modalEl.querySelector('#cr-altar-back')?.addEventListener('click', () => cb.onCloseAltar());
      return;
    }

    if (run.phase === 'intermission') {
      const cards = run.intermissionOffer
        .map((id, idx) => {
          const b = getBlessingSpec(id);
          return `
            <button class="cr-card" data-bless="${idx}">
              <div class="cr-card-body">
                <div class="cr-card-head">
                  <span>${b.name}</span>
                  <span style="color:#facc15">${b.tag}</span>
                </div>
                <div class="cr-sub">${b.desc}</div>
              </div>
            </button>
          `;
        })
        .join('');
      modalEl.innerHTML = `
        <div class="cr-panel">
          <div class="cr-head">
            <img class="cr-portrait" src="./art/crusade/portrait_wargod.png" alt="War-God" />
            <div>
              <h2 class="cr-marquee" style="text-align:left">SECTOR ${run.missionIndex + 1} KRUMPED!</h2>
              <div class="cr-sub">Glory Pot: <b>★${run.gloryPot}</b> · Kills: <b>${run.kills}</b></div>
            </div>
          </div>
          <div class="cr-quote">“${run.warGodLine}”</div>
          ${cards}
          <div class="cr-actions">
            <button class="cr-action-btn primary" id="cr-patch">PATCH UP DA BOYZ (+55⚙ SCRAP)</button>
          </div>
        </div>
      `;
      modalEl.querySelectorAll<HTMLButtonElement>('[data-bless]').forEach((b) => {
        b.addEventListener('click', () => cb.onPickBlessing(Number(b.dataset['bless'])));
      });
      modalEl.querySelector('#cr-patch')?.addEventListener('click', () => cb.onPatchUp());
      return;
    }

    // Victory or Defeat (War-God Roast + Reincarnate!)
    const won = run.phase === 'victory';
    modalEl.innerHTML = `
      <div class="cr-panel">
        <h2 class="cr-marquee">${won ? 'CRUSADE CHAMPION!!' : 'GLORIOUS SPLAT!!'}</h2>
        <div class="cr-head">
          <img class="cr-portrait" src="./art/crusade/portrait_wargod.png" alt="War-God" />
          <div class="cr-quote" style="flex:1">“${won ? run.warGodLine : run.deathRoast}”</div>
        </div>
        <div class="cr-sub">
          Warboss: <b>${run.heroCandidate?.name ?? 'Warboss'}</b> (${run.heroClass.name})<br/>
          Mission Reached: <b>${run.missionIndex + 1} / 3</b> · Kills: <b>${run.kills}</b> · Outposts: <b>${run.outpostsCaptured}</b><br/>
          Glory Banked: <b style="color:#facc15">+★${run.bankedGlory}</b> (Altar Total: ★${meta.glory})
        </div>
        <div class="cr-actions">
          <button class="cr-action-btn" id="cr-end-altar">GOD ALTAR</button>
          <button class="cr-action-btn primary" id="cr-reincarnate">REINCARNATE AGAIN!</button>
        </div>
      </div>
    `;
    modalEl.querySelector('#cr-end-altar')?.addEventListener('click', () => cb.onOpenAltar());
    modalEl
      .querySelector('#cr-reincarnate')
      ?.addEventListener('click', () => cb.onStartNewCrusade());
  };

  return {
    sync(): void {
      const run = cb.getRun();
      const meta = cb.getMeta();
      const hero = getCrusadeHero(run);
      const pop = getWarbandPop(run);

      setTxt(stageEl, `M${run.missionIndex + 1}·T${run.tier}`);
      setTxt(popEl, `BOYZ ${pop}/${run.maxWarbandPop}`);
      setTxt(scrapEl, `⚙${run.scrap}`);
      setTxt(gloryEl, `★${run.gloryPot}`);
      setTxt(objEl, run.objectiveText);

      const hp = hero ? Math.ceil(hero.hp) : 0;
      const maxHp = hero ? hero.maxHp : run.heroClass.maxHp;
      const frac = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
      hpFill.style.width = `${(frac * 100).toFixed(1)}%`;
      hpFill.classList.toggle('mid', frac >= 0.3 && frac < 0.6);
      hpFill.classList.toggle('low', frac < 0.3);
      const shortCls =
        run.heroClass.id === 'megaboss' ? 'BOSS' : run.heroClass.id === 'kommando' ? 'KOMM' : 'MEK';
      setTxt(hpLbl, `${shortCls} ${hp}/${maxHp}`);

      const showAnnouncer =
        run.phase === 'playing' && run.warGodTimer > 0 && run.warGodLine.length > 0;
      wargodEl.classList.toggle('hidden', !showAnnouncer);
      if (showAnnouncer) setTxt(wargodTxt, `WAR-GOD: “${run.warGodLine}”`);

      // Warband Banner Active State
      for (const btn of bannerBtns) {
        btn.classList.toggle('active', btn.dataset['banner'] === run.bannerMode);
      }
      rallyBtn.classList.toggle('active', cb.isArmingRally());

      // Rebuild Scrap Reinforcement Buttons only when unlocked roster/cost changes
      const reinfSig = `${meta.unlockedWarband.join(',')}:${run.blessings.includes('double_warband')}`;
      if (reinfSig !== lastReinfSig) {
        lastReinfSig = reinfSig;
        reinfGroup.innerHTML = meta.unlockedWarband
          .map((kind) => {
            const spec = getWarbandSpec(kind);
            const cost = getReinforceCost(run, kind);
            return `<button class="cr-reinf-btn" data-reinf="${kind}">+${spec.shortName} ${cost}⚙</button>`;
          })
          .join('');
        reinfGroup.querySelectorAll<HTMLButtonElement>('[data-reinf]').forEach((b) => {
          b.addEventListener('click', () => {
            const k = b.dataset['reinf'] as 'choppa' | 'shoota' | 'burna' | 'buggy' | undefined;
            if (k) cb.onReinforce(k);
          });
        });
      }
      reinfGroup.querySelectorAll<HTMLButtonElement>('[data-reinf]').forEach((b) => {
        const k = b.dataset['reinf'] as 'choppa' | 'shoota' | 'burna' | 'buggy';
        const cost = getReinforceCost(run, k);
        b.disabled = run.scrap < cost || pop >= run.maxWarbandPop;
      });

      // Hero Class Ability Labels & Icons (only rewrite when class changes)
      if (run.heroClass.id !== lastClassSig) {
        lastClassSig = run.heroClass.id;
        for (const ab of run.heroClass.abilities) {
          const keyEl = root.querySelector(`#cr-skey-${ab.slot}`);
          const icoEl = root.querySelector<HTMLImageElement>(`#cr-sico-${ab.slot}`);
          const nmEl = root.querySelector(`#cr-snm-${ab.slot}`);
          if (keyEl) setTxt(keyEl, ab.key);
          if (icoEl) icoEl.src = `./art/icons/${ab.iconKey}.png`;
          if (nmEl) setTxt(nmEl, ab.name);
        }
      }
      const armed = cb.getArmedSpell();
      for (const btn of spellBtns) {
        const s = Number(btn.dataset['spell']) as CrusadeSpellSlot;
        const cd = run.spellCooldowns[s] ?? 0;
        btn.disabled = cd > 0;
        btn.classList.toggle('armed', armed === s);
        const cdEl = root.querySelector(`#cr-scd-${s}`);
        if (cdEl) {
          cdEl.classList.toggle('show', cd > 0.05);
          if (cd > 0.05) setTxt(cdEl, `${Math.ceil(cd)}s`);
        }
      }

      renderModal(run, meta);
    },

    destroy(): void {
      root.innerHTML = '';
    },
  };
}
