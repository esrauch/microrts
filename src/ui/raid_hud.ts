/**
 * Heavy Metal (1981) Arcade Raid HUD & Roguelike Draft Overlays for IRON VANGUARD.
 * - Full-bleed Title Splash (`raid_splash.png`) + Start 2-Boss Rush + Practice Boss 1/2
 * - Top Boss HP Bar, Status Badges & Interruptible/Tank-Buster Cast Bar
 * - Compact 4-Hero Party Triage Frames (HP/Shield/Debuff/Downed)
 * - Centered Single 8-Button Color-Coded Master Action Bar (1x8 desktop, 4x2 mobile)
 *   with Armed Tap->Target state on [S] Meteor Rift & [F] Grav-Shove, plus dynamic [R] REZ/PURGE!
 * - Between-Boss Roguelike Relic Draft (1 of 3) + Field Forge (1 of 3) Overlay
 */
import { RAID_BOSSES, TOTAL_BOSSES } from '../game/raid_bosses';
import { FORGE_MAP, MASTER_SKILLS, RELIC_MAP } from '../game/raid_relics';
import type {
  BossIndex,
  ForgeUpgradeId,
  HeroId,
  RaidRunState,
  RelicId,
  SkillId,
} from '../game/raid_types';

export interface RaidHudCallbacks {
  getRun(): RaidRunState;
  getArmedSkill(): SkillId | null;
  getSelectedHero(): HeroId | null;
  isMuted(): boolean;
  onStartNewRun(): void;
  onStartPractice(bossIndex: BossIndex): void;
  onContinueEndless(): void;
  onBackToTitle(): void;
  onToggleMute(): void;
  onSelectHeroFrame(heroId: HeroId): void;
  onPressSkill(skillId: SkillId): void;
  onPickRelic(relicId: RelicId): void;
  onPickForge(forgeId: ForgeUpgradeId): void;
  onProceedNextBoss(): void;
}

export interface RaidHudController {
  sync(): void;
  destroy(): void;
}

const STYLE_ID = 'raid-hud-styles';

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

function injectStyles(): void {
  const old = document.getElementById(STYLE_ID);
  if (old) old.remove();
  const st = document.createElement('style');
  st.id = STYLE_ID;
  st.textContent = `
    .rd-hud { position: fixed; inset: 0; pointer-events: none; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #f8fafc; z-index: 20; }
    .rd-hud button { pointer-events: auto; cursor: pointer; font-family: inherit; border-radius: 0; }
    .rd-boss-wrap { position: fixed; top: max(6px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); width: min(56vw, 460px); display: flex; flex-direction: column; gap: 4px; }
    .rd-boss-box { background: rgba(12, 8, 16, 0.94); border: 2px solid #dc2626; padding: 5px 10px; box-shadow: 0 3px 0 #000; }
    .rd-boss-head { display: flex; justify-content: space-between; align-items: center; gap: 6px; font-size: 11px; font-weight: 900; color: #fca5a5; margin-bottom: 3px; }
    .rd-boss-track { height: 10px; background: #1f2937; border: 1px solid #000; overflow: hidden; }
    .rd-boss-fill { height: 100%; background: linear-gradient(90deg, #dc2626, #f97316, #facc15); transition: width 0.07s linear; }
    .rd-cast { background: rgba(10, 12, 22, 0.95); border: 2px solid #ef4444; padding: 3px 8px; box-shadow: 0 2px 0 #000; }
    .rd-cast.interrupt { border-color: #38bdf8; box-shadow: 0 0 14px rgba(56, 189, 248, 0.75); }
    .rd-cast-head { display: flex; justify-content: space-between; font-size: 10px; font-weight: 900; color: #fef08a; margin-bottom: 2px; }
    .rd-cast.interrupt .rd-cast-head { color: #38bdf8; }
    .rd-cast-track { height: 6px; background: #1e293b; }
    .rd-cast-fill { height: 100%; background: #ef4444; }
    .rd-cast.interrupt .rd-cast-fill { background: #38bdf8; }
    .rd-banner { position: fixed; top: 76px; left: 50%; transform: translateX(-50%); max-width: min(92vw, 480px); background: rgba(8, 8, 16, 0.92); border: 2px solid #facc15; padding: 4px 12px; font-size: 11px; font-weight: 900; text-align: center; box-shadow: 0 3px 0 #000; }
    .rd-party { position: fixed; top: max(6px, env(safe-area-inset-top)); left: 8px; display: flex; flex-direction: column; gap: 4px; width: 178px; }
    .rd-pframe { pointer-events: auto; background: rgba(10, 9, 18, 0.92); border: 2px solid #334155; padding: 3px 6px; text-align: left; color: #f8fafc; box-shadow: 0 2px 0 #000; }
    .rd-pframe.sel { border-color: #facc15; background: #1c192b; }
    .rd-pframe.down { opacity: 0.55; border-color: #ef4444; }
    .rd-pframe.alert { border-color: #f472b6; box-shadow: 0 0 10px rgba(244, 114, 182, 0.65); }
    .rd-pf-top { display: flex; justify-content: space-between; font-size: 9.5px; font-weight: 900; margin-bottom: 2px; }
    .rd-pf-bar { height: 6px; background: #1e293b; position: relative; }
    .rd-pf-fill { height: 100%; }
    .rd-pf-sh { position: absolute; top: 0; left: 0; height: 2px; background: #38bdf8; }
    .rd-top-right { position: fixed; top: max(6px, env(safe-area-inset-top)); right: 8px; display: flex; flex-direction: column; align-items: flex-end; gap: 4px; }
    .rd-btn-sm { background: #181825; color: #facc15; border: 2px solid #ca8a04; padding: 4px 8px; font-size: 10.5px; font-weight: 900; box-shadow: 0 2px 0 #000; }
    .rd-relic-pills { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 3px; max-width: 210px; }
    .rd-rpill { background: rgba(12, 10, 20, 0.9); border: 1.5px solid #facc15; color: #fef08a; font-size: 9px; font-weight: 900; padding: 2px 5px; }
    .rd-dock-wrap { position: fixed; bottom: max(8px, env(safe-area-inset-bottom)); left: 50%; transform: translateX(-50%); display: flex; align-items: flex-end; gap: 8px; pointer-events: none; }
    .rd-dock { display: grid; grid-template-columns: repeat(8, minmax(78px, 94px)); gap: 5px; pointer-events: none; }
    .rd-sk { position: relative; height: 68px; background: linear-gradient(180deg, #1d192b 0%, #0b0912 100%); border: 2.5px solid #475569; color: #f8fafc; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; padding: 3px; box-shadow: 0 3px 0 #000; overflow: hidden; }
    .rd-sk:active { transform: translateY(2px); }
    .rd-sk .cd-mask { position: absolute; bottom: 0; left: 0; right: 0; background: rgba(5, 6, 12, 0.72); pointer-events: none; }
    .rd-sk .hk { position: absolute; top: 2px; left: 4px; font-size: 9.5px; font-weight: 900; z-index: 2; }
    .rd-sk .nm { font-size: 10px; font-weight: 900; z-index: 2; text-align: center; line-height: 1.05; }
    .rd-sk .st { font-size: 9px; font-weight: 900; z-index: 2; opacity: 0.92; }
    .rd-sk.cd { opacity: 0.62; }
    .rd-sk.dead { opacity: 0.3; filter: grayscale(1); }
    .rd-sk.armed { box-shadow: 0 0 18px #facc15, 0 3px 0 #000; border-color: #fef08a !important; transform: translateY(-3px); }
    .rd-sk.rez-pulse { box-shadow: 0 0 18px #4ade80, 0 3px 0 #000; border-color: #4ade80 !important; animation: rdPulse 0.45s infinite alternate; }
    .rd-overlay { position: fixed; inset: 0; pointer-events: auto; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 14px; background: radial-gradient(circle at center, rgba(16, 10, 24, 0.66), rgba(5, 4, 10, 0.94)); overflow-y: auto; }
    .rd-splash { position: fixed; inset: 0; width: 100%; height: 100%; object-fit: cover; image-rendering: pixelated; opacity: 0.48; z-index: -1; }
    .rd-card { width: min(95vw, 660px); background: rgba(10, 8, 18, 0.93); border: 3px solid #facc15; box-shadow: 0 0 28px rgba(249, 115, 22, 0.35), 0 6px 0 #000; padding: 16px 18px; text-align: center; }
    .rd-title { font-size: clamp(26px, 6vw, 44px); font-weight: 900; letter-spacing: 0.06em; color: #facc15; text-shadow: 3px 3px 0 #991b1b, 5px 5px 0 #000; margin: 0 0 4px; line-height: 1.05; }
    .rd-sub { font-size: 11.5px; font-weight: 800; color: #4ade80; letter-spacing: 0.07em; margin-bottom: 12px; text-transform: uppercase; }
    .rd-go { width: 100%; padding: 12px; font-size: 17px; font-weight: 900; letter-spacing: 0.07em; color: #05070a; background: linear-gradient(180deg, #4ade80 0%, #16a34a 100%); border: 3px solid #fef08a; box-shadow: 0 4px 0 #000; }
    .rd-practice-row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .rd-sec-btn { flex: 1 1 30%; min-width: 112px; padding: 7px 6px; font-size: 10.5px; font-weight: 900; background: #161426; color: #f8fafc; border: 2px solid #64748b; }
    .rd-sec-btn:hover { border-color: #facc15; color: #facc15; }
    .rd-hint { margin-top: 11px; font-size: 10.5px; color: #cbd5e1; line-height: 1.48; text-align: left; background: rgba(20, 18, 32, 0.85); border: 1.5px solid #334155; padding: 8px 10px; }
    .rd-draft-sec { font-size: 11px; font-weight: 900; color: #facc15; text-align: left; margin: 10px 0 5px; letter-spacing: 0.06em; }
    .rd-draft-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 8px; }
    .rd-draft-card { background: #141222; border: 2px solid #334155; color: #f8fafc; padding: 8px; text-align: left; display: flex; flex-direction: column; gap: 4px; }
    .rd-draft-card.picked { border-color: #4ade80; background: #112a1d; box-shadow: 0 0 12px rgba(74, 222, 128, 0.45); }
    .rd-draft-card.dim { opacity: 0.45; }
    .rd-draft-card .tag { font-size: 9px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.08em; }
    .rd-draft-card .dn { font-size: 11.5px; font-weight: 900; color: #fef08a; }
    .rd-draft-card .ds { font-size: 10px; color: #cbd5e1; line-height: 1.3; }
    .rd-stats { display: grid; grid-template-columns: repeat(2, 1fr); gap: 7px; margin: 10px 0 12px; text-align: left; }
    .rd-stat { background: #141222; border: 1.5px solid #334155; padding: 6px 9px; }
    .rd-stat .l { font-size: 9.5px; color: #94a3b8; font-weight: 800; }
    .rd-stat .v { font-size: 15px; color: #facc15; font-weight: 900; }
    @keyframes rdPulse { from { transform: scale(1); } to { transform: scale(1.05); } }
    @media (max-width: 640px) {
      .rd-boss-wrap { width: calc(100vw - 74px); left: 6px; transform: none; }
      .rd-party { top: 86px; left: 6px; right: 6px; width: auto; flex-direction: row; gap: 3px; }
      .rd-pframe { flex: 1; padding: 2px 4px; overflow: hidden; }
      .rd-pf-top { font-size: 8px; white-space: nowrap; }
      .rd-banner { top: 124px; font-size: 9.5px; padding: 3px 7px; }
      .rd-relic-pills { position: fixed; bottom: calc(max(8px, env(safe-area-inset-bottom)) + 122px); left: 6px; right: 6px; max-width: none; justify-content: center; }
      .rd-dock-wrap { width: calc(100vw - 10px); gap: 4px; }
      .rd-dock { flex: 1; grid-template-columns: repeat(4, 1fr); gap: 4px; }
      .rd-sk { height: 56px; padding: 2px; }
      .rd-sk .hk { display: none; }
      .rd-sk .nm { font-size: 9.5px; }
      .rd-sk .st { font-size: 8.5px; }
      .rd-draft-grid { grid-template-columns: 1fr; }
    }
  `;
  document.head.appendChild(st);
}

export function createRaidHud(root: HTMLElement, cb: RaidHudCallbacks): RaidHudController {
  injectStyles();
  const wrap = document.createElement('div');
  wrap.className = 'rd-hud';
  root.innerHTML = '';
  root.appendChild(wrap);

  let lastPhase = '';
  let lastDraftKey = '';

  const live = document.createElement('div');
  live.innerHTML = `
    <div class="rd-party" data-role="party">
      ${(['tank', 'healer', 'wizard', 'rogue'] as const)
        .map(
          (id) => `
          <button class="rd-pframe" data-pframe="${id}">
            <div class="rd-pf-top"><span data-pf-name="${id}"></span><span data-pf-st="${id}"></span></div>
            <div class="rd-pf-bar"><div class="rd-pf-fill" data-pf-fill="${id}"></div><div class="rd-pf-sh" data-pf-sh="${id}"></div></div>
          </button>`,
        )
        .join('')}
    </div>
    <div class="rd-boss-wrap">
      <div class="rd-boss-box">
        <div class="rd-boss-head"><span data-role="boss-name">BOSS</span><span data-role="boss-hp">0/0</span></div>
        <div class="rd-boss-track"><div class="rd-boss-fill" data-role="boss-fill" style="width:100%"></div></div>
      </div>
      <div class="rd-cast" data-role="boss-cast" style="display:none">
        <div class="rd-cast-head"><span data-role="cast-name">CAST</span><span data-role="cast-rem">1.0s</span></div>
        <div class="rd-cast-track"><div class="rd-cast-fill" data-role="cast-fill" style="width:0%"></div></div>
      </div>
    </div>
    <div class="rd-banner" data-role="banner" style="display:none"></div>
    <div class="rd-top-right">
      <button class="rd-btn-sm" data-role="mute">SFX ON</button>
      <div class="rd-relic-pills" data-role="relics"></div>
    </div>
    <div class="rd-dock-wrap">
      <div class="rd-dock">
        ${MASTER_SKILLS.map(
          (sk) => `
          <button class="rd-sk" data-skill="${sk.id}" style="border-color:${sk.color}">
            <div class="cd-mask" data-cd-mask="${sk.id}" style="height:0%"></div>
            <span class="hk" style="color:${sk.color}">${sk.hotkey}</span>
            <span class="nm" data-sk-nm="${sk.id}">${sk.name}</span>
            <span class="st" data-sk-st="${sk.id}" style="color:${sk.color}">${sk.shortName}</span>
          </button>`,
        ).join('')}
      </div>
    </div>
  `;

  const overlay = document.createElement('div');
  overlay.className = 'rd-overlay';
  overlay.style.display = 'none';

  wrap.appendChild(live);
  wrap.appendChild(overlay);

  const q = <T extends HTMLElement>(sel: string): T => live.querySelector(sel) as T;
  const bossNameEl = q<HTMLSpanElement>('[data-role="boss-name"]');
  const bossHpEl = q<HTMLSpanElement>('[data-role="boss-hp"]');
  const bossFillEl = q<HTMLDivElement>('[data-role="boss-fill"]');
  const bossCastEl = q<HTMLDivElement>('[data-role="boss-cast"]');
  const castNameEl = q<HTMLSpanElement>('[data-role="cast-name"]');
  const castRemEl = q<HTMLSpanElement>('[data-role="cast-rem"]');
  const castFillEl = q<HTMLDivElement>('[data-role="cast-fill"]');
  const bannerEl = q<HTMLDivElement>('[data-role="banner"]');
  const muteBtn = q<HTMLButtonElement>('[data-role="mute"]');
  const relicsEl = q<HTMLDivElement>('[data-role="relics"]');

  muteBtn.addEventListener('click', cb.onToggleMute);

  live.querySelectorAll<HTMLButtonElement>('[data-pframe]').forEach((btn) => {
    btn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const id = btn.dataset['pframe'] as HeroId;
      cb.onSelectHeroFrame(id);
    });
  });

  live.querySelectorAll<HTMLButtonElement>('[data-skill]').forEach((btn) => {
    btn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const id = btn.dataset['skill'] as SkillId;
      cb.onPressSkill(id);
    });
  });

  const renderTitle = (): void => {
    overlay.style.display = 'flex';
    overlay.innerHTML = `
      <img class="rd-splash" src="./art/raid/raid_splash.png" alt="" />
      <div class="rd-card">
        <h1 class="rd-title">IRON VANGUARD</h1>
        <div class="rd-sub">PURE REAL-TIME 4-HERO SCI-FANTASY 5-BOSS ROGUELIKE GAUNTLET</div>
        <button class="rd-go" data-action="start-run">START 5-BOSS ROGUELIKE GAUNTLET!!</button>
        <div class="rd-practice-row">
          ${RAID_BOSSES.map(
            (b) =>
              `<button class="rd-sec-btn" data-practice="${b.index}">PRACTICE ${b.index + 1}: ${b.name.split(':')[0]?.replace('IRON ', '').replace('BROOD-MATRIX ', '').replace('MAGMA OVERLORD ', '').replace('DA ', '') ?? b.name}</button>`,
          ).join('')}
        </div>
        <div class="rd-hint">
          <b>PURE REAL-TIME BATTLEHEART CONTROLS (NO PAUSE):</b><br/>
          • <b>Drag FROM any Hero:</b> Move 1 hero (dodge AoEs, hold a <b>War-Gate / Turret Ring</b>, lock onto an enemy, or drag Sister Astra to an ally).<br/>
          • <b>Tap-Then-Tap Fallback:</b> Tap a hero or top Party Card (or <b>1–4</b>), then tap a destination to move that 1 hero.<br/>
          • <b>8-Button Master Bar:</b> <span style="color:#f97316"><b>Q/W</b> Tank</span> · <span style="color:#4ade80"><b>E/R</b> Healer</span> · <span style="color:#a855f7"><b>A/S</b> Wizard</span> · <span style="color:#38bdf8"><b>D/F</b> Rogue</span> — auto-attack &amp; auto-heal run automatically!
        </div>
      </div>
    `;
    overlay.querySelector('[data-action="start-run"]')?.addEventListener('click', cb.onStartNewRun);
    overlay.querySelectorAll<HTMLButtonElement>('[data-practice]').forEach((b) => {
      b.addEventListener('click', () =>
        cb.onStartPractice(Number(b.dataset['practice']) as BossIndex),
      );
    });
  };

  const renderDraft = (run: RaidRunState): void => {
    overlay.style.display = 'flex';
    const nextIdx: BossIndex =
      run.bossIndex + 1 < TOTAL_BOSSES ? ((run.bossIndex + 1) as BossIndex) : 0;
    const nextBoss = RAID_BOSSES[nextIdx];
    const nextLabel =
      nextIdx === 0
        ? `ENTER ENDLESS LOOP ${run.endlessLoop + 1}: ${nextBoss?.name ?? 'COLOSSUS'} →`
        : `FACE BOSS ${nextIdx + 1}: ${nextBoss?.name ?? 'NEXT BOSS'} →`;
    overlay.innerHTML = `
      <img class="rd-splash" src="./art/raid/raid_splash.png" alt="" />
      <div class="rd-card">
        <h1 class="rd-title" style="color:#4ade80;font-size:30px">BOSS ${run.bossIndex + 1} OBLITERATED!!</h1>
        <div class="rd-sub">PARTY RESTORED TO 100% · DRAFT 1 RELIC (24-POOL) &amp; 1 FIELD FORGE UPGRADE</div>
        <div class="rd-draft-sec">1. CHOOSE 1 TRANSFORMATIVE PARTY RELIC (${run.pickedRelicInDraft ? 'LOCKED ✓' : 'PICK 1'})</div>
        <div class="rd-draft-grid">
          ${run.draftRelicChoices
            .map((rid) => {
              const r = RELIC_MAP[rid];
              const picked = run.relics.includes(rid);
              const cls = picked ? 'picked' : run.pickedRelicInDraft ? 'dim' : '';
              return `
                <button class="rd-draft-card ${cls}" data-relic="${rid}" style="border-color:${picked ? '#4ade80' : r.color}">
                  <span class="tag" style="color:${r.color}">★ ${r.tag}</span>
                  <span class="dn">${r.name}</span>
                  <span class="ds">${r.summary}</span>
                </button>`;
            })
            .join('')}
        </div>
        <div class="rd-draft-sec">2. CHOOSE 1 FIELD FORGE UPGRADE (${run.pickedForgeInDraft ? 'LOCKED ✓' : 'PICK 1'})</div>
        <div class="rd-draft-grid">
          ${run.draftForgeChoices
            .map((fid) => {
              const f = FORGE_MAP[fid];
              const picked = run.pickedForgeId === fid;
              const cls = picked ? 'picked' : run.pickedForgeInDraft ? 'dim' : '';
              return `
                <button class="rd-draft-card ${cls}" data-forge="${fid}" style="border-color:${picked ? '#4ade80' : f.color}">
                  <span class="dn" style="color:${f.color}">${f.name}</span>
                  <span class="ds">${f.summary}</span>
                </button>`;
            })
            .join('')}
        </div>
        <button class="rd-go" data-action="next-boss">${nextLabel}</button>
      </div>
    `;
    overlay.querySelectorAll<HTMLButtonElement>('[data-relic]').forEach((b) => {
      b.addEventListener('click', () => cb.onPickRelic(b.dataset['relic'] as RelicId));
    });
    overlay.querySelectorAll<HTMLButtonElement>('[data-forge]').forEach((b) => {
      b.addEventListener('click', () => cb.onPickForge(b.dataset['forge'] as ForgeUpgradeId));
    });
    overlay
      .querySelector('[data-action="next-boss"]')
      ?.addEventListener('click', cb.onProceedNextBoss);
  };

  const renderEnd = (run: RaidRunState): void => {
    overlay.style.display = 'flex';
    const won = run.phase === 'victory';
    overlay.innerHTML = `
      <img class="rd-splash" src="./art/raid/raid_splash.png" alt="" />
      <div class="rd-card">
        <h1 class="rd-title" style="color:${won ? '#4ade80' : '#ef4444'}">${
          won ? 'RAID VICTORY!!' : 'PARTY WIPED!!'
        }</h1>
        <div class="rd-sub">${
          won
            ? 'IRON VANGUARD CONQUERED THE BOSS RUSH!'
            : `FELL TO ${run.boss.name} (${Math.ceil((run.boss.hp / run.boss.maxHp) * 100)}% HP LEFT)`
        }</div>
        <div class="rd-stats">
          <div class="rd-stat"><div class="l">BOSSES DEFEATED</div><div class="v">${run.bossesDefeated} / ${run.practiceMode ? 1 : TOTAL_BOSSES}${run.endlessLoop > 0 ? ` (LOOP ${run.endlessLoop + 1})` : ''}</div></div>
          <div class="rd-stat"><div class="l">RUN TIME</div><div class="v">${fmtTime(run.totalRunElapsed)}</div></div>
          <div class="rd-stat"><div class="l">RINGS / STRIKES</div><div class="v">${run.ringsCaptured}</div></div>
          <div class="rd-stat"><div class="l">PILLARS / COILS / INTS</div><div class="v">${run.pillarsShattered} / ${run.coilsDetonated} / ${run.interruptsLanded}</div></div>
        </div>
        <div class="rd-practice-row">
          ${won && !run.practiceMode ? `<button class="rd-go" style="flex:1.8;background:linear-gradient(180deg,#c084fc 0%,#7c3aed 100%);color:#fff" data-action="endless">ENTER ENDLESS LOOP ${run.endlessLoop + 2} →</button>` : ''}
          <button class="rd-go" style="flex:1.3" data-action="retry">${run.practiceMode ? 'REPLAY BOSS!!' : 'PLAY AGAIN!!'}</button>
          <button class="rd-sec-btn" data-action="title">TITLE</button>
        </div>
      </div>
    `;
    overlay
      .querySelector('[data-action="endless"]')
      ?.addEventListener('click', cb.onContinueEndless);
    overlay
      .querySelector('[data-action="retry"]')
      ?.addEventListener('click', () =>
        run.practiceMode ? cb.onStartPractice(run.bossIndex) : cb.onStartNewRun(),
      );
    overlay.querySelector('[data-action="title"]')?.addEventListener('click', cb.onBackToTitle);
  };

  return {
    sync(): void {
      const run = cb.getRun();
      muteBtn.textContent = cb.isMuted() ? 'SFX OFF' : 'SFX ON';

      const draftKey = `${run.pickedRelicInDraft}:${run.pickedForgeId ?? ''}:${run.relics.join(',')}`;
      if (run.phase !== lastPhase || (run.phase === 'draft' && draftKey !== lastDraftKey)) {
        lastPhase = run.phase;
        lastDraftKey = draftKey;
        if (run.phase === 'title') {
          live.style.display = 'none';
          renderTitle();
        } else if (run.phase === 'playing') {
          live.style.display = 'block';
          overlay.style.display = 'none';
        } else if (run.phase === 'draft') {
          live.style.display = 'none';
          renderDraft(run);
        } else {
          live.style.display = 'none';
          renderEnd(run);
        }
      }
      if (run.phase !== 'playing') return;

      // Top Boss Bar + Live Cast Bar
      const b = run.boss;
      const flags: string[] = [];
      if (run.endlessLoop > 0) flags.push(`LOOP ${run.endlessLoop + 1}`);
      if (b.bossId === 'void_maw') flags.push(`P${b.phaseIndex + 1}`);
      if (b.staggerTimer > 0) flags.push(`STUNNED ${b.staggerDmgMult}x`);
      if (b.exposedTimer > 0) flags.push('EXPOSED +50%');
      if (b.armorShredTimer > 0) flags.push('SHREDDED');
      if (b.tauntedTimer > 0) flags.push('TAUNTED');
      bossNameEl.textContent = flags.length > 0 ? `${b.name} · ${flags.join(' · ')}` : b.name;
      bossHpEl.textContent = `${Math.ceil(b.hp)}/${b.maxHp}`;
      bossFillEl.style.width = `${Math.max(0, (b.hp / Math.max(1, b.maxHp)) * 100).toFixed(1)}%`;

      if (b.cast) {
        bossCastEl.style.display = 'block';
        bossCastEl.className = `rd-cast ${b.cast.interruptible ? 'interrupt' : ''}`;
        castNameEl.textContent = b.cast.name;
        castRemEl.textContent = `${Math.max(0, b.cast.duration - b.cast.elapsed).toFixed(1)}s`;
        castFillEl.style.width = `${Math.min(100, (b.cast.elapsed / Math.max(0.01, b.cast.duration)) * 100).toFixed(1)}%`;
      } else {
        bossCastEl.style.display = 'none';
      }

      if (run.bannerTimer > 0 && run.bannerText) {
        bannerEl.style.display = 'block';
        bannerEl.style.borderColor = run.bannerColor;
        bannerEl.style.color = run.bannerColor;
        bannerEl.textContent = run.bannerText;
      } else {
        bannerEl.style.display = 'none';
      }

      // 4-Hero Party Triage Frames
      const selHero = cb.getSelectedHero();
      for (const h of run.heroes) {
        const frame = q<HTMLButtonElement>(`[data-pframe="${h.id}"]`);
        const nm = q<HTMLSpanElement>(`[data-pf-name="${h.id}"]`);
        const st = q<HTMLSpanElement>(`[data-pf-st="${h.id}"]`);
        const fill = q<HTMLDivElement>(`[data-pf-fill="${h.id}"]`);
        const sh = q<HTMLDivElement>(`[data-pf-sh="${h.id}"]`);
        const alert = h.bombTimer > 0 || h.webbedTimer > 0;
        frame.className = `rd-pframe ${selHero === h.id ? 'sel' : ''} ${!h.alive ? 'down' : ''} ${alert ? 'alert' : ''}`;
        nm.textContent = h.name.split(' ')[0] ?? h.name;
        nm.style.color = h.color;
        st.textContent = !h.alive
          ? 'DOWN!'
          : h.bombTimer > 0
            ? `B!${h.bombTimer.toFixed(1)}`
            : h.webbedTimer > 0
              ? 'WEB!'
              : h.bulwarkTimer > 0
                ? 'DR+'
                : `${Math.ceil(h.hp)}`;
        fill.style.width = `${Math.max(0, (h.hp / Math.max(1, h.maxHp)) * 100).toFixed(0)}%`;
        fill.style.background = h.color;
        sh.style.width = `${Math.min(100, (h.shield / Math.max(1, h.maxHp)) * 100).toFixed(0)}%`;
      }

      // Single Unified 8-Button Master Action Bar
      const armed = cb.getArmedSkill();
      const anyDead = run.heroes.some((h) => !h.alive);
      for (const sk of MASTER_SKILLS) {
        const btn = q<HTMLButtonElement>(`[data-skill="${sk.id}"]`);
        const mask = q<HTMLDivElement>(`[data-cd-mask="${sk.id}"]`);
        const nm = q<HTMLSpanElement>(`[data-sk-nm="${sk.id}"]`);
        const st = q<HTMLSpanElement>(`[data-sk-st="${sk.id}"]`);
        const owner = run.heroes.find((h) => h.id === sk.heroId);
        const cd = run.skillCooldowns[sk.id];
        const maxCd = Math.max(0.1, run.skillMaxCooldowns[sk.id]);
        const isArmed = armed === sk.id;
        const isWebBlocked = Boolean(
          owner?.alive && owner.webbedTimer > 0 && sk.id !== 'bio_reboot',
        );
        const healerSelfWebbed = sk.id === 'bio_reboot' && Boolean(owner?.webbedTimer);
        const isRezReady =
          sk.id === 'bio_reboot' &&
          anyDead &&
          !healerSelfWebbed &&
          cd <= 0 &&
          Boolean(owner?.alive);

        btn.className = `rd-sk ${!owner?.alive || isWebBlocked ? 'dead' : cd > 0 ? 'cd' : ''} ${isArmed ? 'armed' : ''} ${isRezReady ? 'rez-pulse' : ''}`;
        mask.style.height = cd > 0 ? `${Math.min(100, (cd / maxCd) * 100).toFixed(0)}%` : '0%';

        if (sk.id === 'bio_reboot') {
          nm.textContent = anyDead && !healerSelfWebbed ? 'REZ!!' : 'PURGE';
        }
        st.textContent = !owner?.alive
          ? 'DOWN'
          : isWebBlocked
            ? 'WEBBED'
            : cd > 0
              ? `${cd.toFixed(1)}s`
              : isArmed
                ? 'TAP MAP!'
                : sk.id === 'bio_reboot'
                  ? anyDead && !healerSelfWebbed
                    ? 'REVIVE!'
                    : 'CLEANSE'
                  : sk.shortName;
      }

      // Active Relic Pills (top right)
      const rKey = run.relics.join(',');
      if (relicsEl.dataset['k'] !== rKey) {
        relicsEl.dataset['k'] = rKey;
        relicsEl.innerHTML = run.relics
          .map(
            (rid) =>
              `<span class="rd-rpill" style="border-color:${RELIC_MAP[rid].color}">★ ${RELIC_MAP[rid].name}</span>`,
          )
          .join('');
      }
    },
    destroy(): void {
      wrap.remove();
    },
  };
}
