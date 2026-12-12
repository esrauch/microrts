/**
 * Compact Terran Industrial Console HUD + Mission Level Selector:
 * - Chamfered gunmetal console chrome (375px phone-safe).
 * - Generalized 4-slot command deck driven by `mission.spells` (supports Tosh & Nova + future kits).
 * - Built-in Level Selector modal (`☰` button) to switch between Breakout & Ghost of a Chance.
 * - Zero DOM thrashing: mutates existing Text nodes & attributes in-place.
 */
import { MISSION_UNIT_DEFS } from '../game/loadout';
import {
  findConsumptionTarget,
  getActiveBoss,
  getActiveSpellSpec,
  getDominatedUnit,
  getHero,
  getHostedUrsadon,
} from '../game/mission_sim';
import { MISSION_CATALOG } from '../game/missions';
import type {
  Difficulty,
  MissionCommand,
  MissionId,
  MissionState,
  SpellSlot,
} from '../game/mission_types';
import type { MissionUiState } from '../render/mission_canvas';

export interface MissionHudCallbacks {
  getMission(): MissionState;
  getUi(): MissionUiState;
  setUi(patch: Partial<MissionUiState>): void;
  dispatch(cmd: MissionCommand): void;
  selectMission(id: MissionId, difficulty: Difficulty): void;
  snapCamera(): void;
  launchRhythmMode?(): void;
}

export interface MissionHudController {
  sync(): void;
  openMissionSelector(): void;
}

function req<T extends Element>(root: ParentNode, sel: string): T {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`HUD missing element ${sel}`);
  return el;
}

/** Update text in-place on the existing Text node without ever replacing DOM nodes. */
function setText(el: Element | null, next: string): void {
  if (!el) return;
  const first = el.firstChild;
  if (first && first.nodeType === Node.TEXT_NODE && el.childNodes.length === 1) {
    if (first.nodeValue !== next) first.nodeValue = next;
    return;
  }
  if (el.textContent !== next) el.textContent = next;
}

function setDisabled(btn: HTMLButtonElement, disabled: boolean): void {
  if (btn.disabled !== disabled) btn.disabled = disabled;
}

function setClass(el: Element, cls: string, on: boolean): void {
  if (el.classList.contains(cls) !== on) el.classList.toggle(cls, on);
}

function setSweep(el: HTMLElement | null, frac: number): void {
  if (!el) return;
  const deg = `${Math.round(Math.max(0, Math.min(1, frac)) * 360)}deg`;
  if (el.style.getPropertyValue('--cd-deg') !== deg) {
    el.style.setProperty('--cd-deg', deg);
  }
}

export function createMissionHud(root: HTMLElement, cb: MissionHudCallbacks): MissionHudController {
  root.innerHTML = `
    <div id="top-bar">
      <div class="top-row">
        <div class="top-group">
          <span class="stat-pill"><span class="dot hull"></span><span id="hud-hp">300</span></span>
          <span class="stat-pill"><span class="dot energy"></span><span id="hud-energy">150E</span></span>
          <span class="cloak-pill cloaked" id="hud-cloak">CLOAKED</span>
        </div>
        <div class="top-group">
          <button class="pill-btn" id="hud-missions-btn" title="Mission Selector (M)">☰ OPS</button>
          <button class="pill-btn" id="hud-snap-btn" title="Snap camera (Space)">◎</button>
          <button class="pill-btn" id="hud-pause-btn" title="Pause (P)">II</button>
        </div>
      </div>
      <div class="top-row sub-row">
        <span class="stat-pill" id="hud-obj">BASES 0/2 · CELLS 0/2</span>
        <span class="stat-pill" id="hud-wave">RAYNOR 22s</span>
      </div>
    </div>
    <div id="boss-bar" class="hidden">
      <div class="boss-head">
        <span id="boss-name">BOSS</span>
        <span id="boss-hp">0 / 0</span>
      </div>
      <div class="boss-track"><div class="boss-fill" id="boss-fill"></div></div>
    </div>
    <div id="banner-toast" class="hidden"></div>
    <div id="bottom-controls">
      <div id="ability-bar">
        <button class="ab-btn" data-slot="0"><img class="ic-img" src="./art/icons/icon_mind_blast.png" alt="" /><span class="scrim"></span><span class="cd-sweep"></span><span class="hk">Q</span><span class="nm">BLAST</span><span class="cd">50E</span></button>
        <button class="ab-btn" data-slot="1"><img class="ic-img" src="./art/icons/icon_psi_shield.png" alt="" /><span class="scrim"></span><span class="cd-sweep"></span><span class="hk">W</span><span class="nm">SHIELD</span><span class="cd">30E</span></button>
        <button class="ab-btn" data-slot="2"><img class="ic-img" src="./art/icons/icon_consumption.png" alt="" /><span class="scrim"></span><span class="cd-sweep"></span><span class="hk">E</span><span class="nm">SIPHON</span><span class="cd">2×E</span></button>
        <button class="ab-btn calldown nuke-mode" data-slot="3"><img class="ic-img" src="./art/icons/icon_nuke.png" alt="" /><span class="scrim"></span><span class="cd-sweep"></span><span class="hk">R</span><span class="nm">NUKE</span><span class="cd">LOCK</span></button>
      </div>
    </div>
    <div id="phase-modal" class="modal-backdrop hidden"></div>
  `;

  const hpEl = req<HTMLSpanElement>(root, '#hud-hp');
  const energyEl = req<HTMLSpanElement>(root, '#hud-energy');
  const cloakEl = req<HTMLSpanElement>(root, '#hud-cloak');
  const objEl = req<HTMLSpanElement>(root, '#hud-obj');
  const waveEl = req<HTMLSpanElement>(root, '#hud-wave');
  const missionsBtn = req<HTMLButtonElement>(root, '#hud-missions-btn');
  const snapBtn = req<HTMLButtonElement>(root, '#hud-snap-btn');
  const pauseBtn = req<HTMLButtonElement>(root, '#hud-pause-btn');
  const bannerEl = req<HTMLDivElement>(root, '#banner-toast');
  const bossBarEl = req<HTMLDivElement>(root, '#boss-bar');
  const bossNameEl = req<HTMLSpanElement>(root, '#boss-name');
  const bossHpEl = req<HTMLSpanElement>(root, '#boss-hp');
  const bossFillEl = req<HTMLDivElement>(root, '#boss-fill');
  const abSlots = Array.from(root.querySelectorAll<HTMLButtonElement>('.ab-btn[data-slot]')).map(
    (btn) => ({
      btn,
      slot: Number(btn.dataset['slot']) as SpellSlot,
      imgEl: btn.querySelector<HTMLImageElement>('.ic-img'),
      nmEl: btn.querySelector('.nm'),
      cdEl: btn.querySelector('.cd'),
      sweepEl: btn.querySelector<HTMLElement>('.cd-sweep'),
    }),
  );
  const phaseModal = req<HTMLDivElement>(root, '#phase-modal');

  let selectorOpen = false;
  let selectorPickedId: MissionId = cb.getMission().id;
  let selectorPickedDiff: Difficulty = cb.getMission().difficulty;
  let lastModalKey = '';

  const openMissionSelector = (): void => {
    const m = cb.getMission();
    selectorPickedId = m.id;
    selectorPickedDiff = m.difficulty;
    selectorOpen = true;
    if (!m.paused && m.outcome === 'playing') {
      cb.dispatch({ type: 'togglePause' });
    }
    lastModalKey = '';
  };

  missionsBtn.addEventListener('click', () => {
    if (selectorOpen) {
      selectorOpen = false;
      const m = cb.getMission();
      if (m.paused && m.outcome === 'playing') cb.dispatch({ type: 'togglePause' });
      lastModalKey = '';
    } else {
      openMissionSelector();
    }
  });
  snapBtn.addEventListener('click', () => cb.snapCamera());
  pauseBtn.addEventListener('click', () => cb.dispatch({ type: 'togglePause' }));

  for (const { btn, slot } of abSlots) {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      const m = cb.getMission();
      const spec = getActiveSpellSpec(m, slot);
      if (spec.instant) {
        cb.dispatch({ type: 'castSpell', slot });
        cb.setUi({ armed: null });
        return;
      }
      const ui = cb.getUi();
      cb.setUi({ armed: ui.armed === slot ? null : slot });
    });
  }

  const renderSelectorModal = (m: MissionState, card: HTMLDivElement): void => {
    const h = document.createElement('h2');
    h.style.color = '#6df8ff';
    h.textContent = 'MISSION SELECTOR';
    card.appendChild(h);

    const sub = document.createElement('p');
    sub.className = 'modal-sub';
    sub.textContent = 'Choose a single-hero tactical operation and difficulty.';
    card.appendChild(sub);

    const list = document.createElement('div');
    list.className = 'mission-list';

    if (cb.launchRhythmMode) {
      const rhythmBtn = document.createElement('button');
      rhythmBtn.className = 'mission-card';
      rhythmBtn.type = 'button';
      rhythmBtn.style.borderColor = '#facc15';
      rhythmBtn.style.background = 'rgba(120, 53, 15, 0.35)';

      const rHead = document.createElement('div');
      rHead.className = 'mission-card-head';
      const rTitle = document.createElement('span');
      rTitle.className = 'mission-card-title';
      rTitle.style.color = '#fde047';
      rTitle.textContent = '⚡ SPACE ORC RHYTHM COMMANDER';
      const rHero = document.createElement('span');
      rHero.className = 'mission-card-hero';
      rHero.textContent = 'NEW MODE';
      rHead.appendChild(rTitle);
      rHead.appendChild(rHero);
      rhythmBtn.appendChild(rHead);

      const rDesc = document.createElement('p');
      rDesc.className = 'mission-card-desc';
      rDesc.textContent =
        'Portrait rhythm-command roguelite: beat buttons, Orc Drummers, 6 playfield QTEs, War God Boons & 3-stage Rival Boss raid.';
      rhythmBtn.appendChild(rDesc);

      rhythmBtn.addEventListener('click', () => {
        selectorOpen = false;
        lastModalKey = '';
        cb.launchRhythmMode?.();
      });
      list.appendChild(rhythmBtn);
    }

    for (const entry of MISSION_CATALOG) {
      const btn = document.createElement('button');
      btn.className = `mission-card ${entry.id === selectorPickedId ? 'selected' : ''}`;
      btn.type = 'button';

      const head = document.createElement('div');
      head.className = 'mission-card-head';
      const title = document.createElement('span');
      title.className = 'mission-card-title';
      title.textContent = `${entry.code} · ${entry.name.toUpperCase()}`;
      const heroSpan = document.createElement('span');
      heroSpan.className = 'mission-card-hero';
      heroSpan.textContent = entry.heroName;
      head.appendChild(title);
      head.appendChild(heroSpan);
      btn.appendChild(head);

      const desc = document.createElement('p');
      desc.className = 'mission-card-desc';
      desc.textContent = entry.summary;
      btn.appendChild(desc);

      const tags = document.createElement('div');
      tags.className = 'mission-tags';
      for (const mech of entry.mechanics) {
        const tag = document.createElement('span');
        tag.className = 'mission-tag';
        tag.textContent = mech;
        tags.appendChild(tag);
      }
      btn.appendChild(tags);

      btn.addEventListener('click', () => {
        selectorPickedId = entry.id;
        lastModalKey = '';
      });
      list.appendChild(btn);
    }
    card.appendChild(list);

    const diffHead = document.createElement('h3');
    diffHead.className = 'modal-section';
    diffHead.textContent = 'Difficulty';
    card.appendChild(diffHead);

    const diffRow = document.createElement('div');
    diffRow.className = 'btn-row';
    for (const diff of ['standard', 'hard', 'brutal'] as const) {
      const b = document.createElement('button');
      b.className = `action-btn ${diff === selectorPickedDiff ? 'good' : 'secondary'}`;
      b.textContent = diff.toUpperCase();
      b.addEventListener('click', () => {
        selectorPickedDiff = diff;
        lastModalKey = '';
      });
      diffRow.appendChild(b);
    }
    card.appendChild(diffRow);

    const actions = document.createElement('div');
    actions.className = 'btn-row';
    const deploy = document.createElement('button');
    deploy.className = 'action-btn good';
    deploy.textContent =
      selectorPickedId === m.id && selectorPickedDiff === m.difficulty
        ? 'RESTART MISSION'
        : 'DEPLOY MISSION';
    deploy.addEventListener('click', () => {
      selectorOpen = false;
      cb.selectMission(selectorPickedId, selectorPickedDiff);
      lastModalKey = '';
    });
    actions.appendChild(deploy);

    if (m.outcome === 'playing') {
      const resume = document.createElement('button');
      resume.className = 'action-btn secondary';
      resume.textContent = 'RESUME';
      resume.addEventListener('click', () => {
        selectorOpen = false;
        if (m.paused) cb.dispatch({ type: 'togglePause' });
        lastModalKey = '';
      });
      actions.appendChild(resume);
    }
    card.appendChild(actions);
  };

  const renderDefeatModal = (m: MissionState, card: HTMLDivElement): void => {
    const h = document.createElement('h2');
    h.style.color = '#ff6b5e';
    h.textContent = `${m.heroName.toUpperCase()} FALLEN`;
    card.appendChild(h);

    const sub = document.createElement('p');
    sub.className = 'modal-sub';
    sub.textContent = m.checkpoint
      ? `Last Checkpoint: ${m.checkpoint.label} · Kills: ${m.kills}`
      : `Kills: ${m.kills}`;
    card.appendChild(sub);

    const row = document.createElement('div');
    row.className = 'btn-row';
    if (m.checkpoint) {
      const reload = document.createElement('button');
      reload.className = 'action-btn good';
      reload.textContent = `Reload (${m.checkpoint.label})`;
      reload.addEventListener('click', () => {
        cb.dispatch({ type: 'reloadCheckpoint' });
        cb.setUi({ armed: null, cameraFree: false });
        lastModalKey = '';
      });
      row.appendChild(reload);
    }
    const restart = document.createElement('button');
    restart.className = 'action-btn secondary';
    restart.textContent = 'Restart';
    restart.addEventListener('click', () => {
      cb.selectMission(m.id, m.difficulty);
      lastModalKey = '';
    });
    row.appendChild(restart);

    const ops = document.createElement('button');
    ops.className = 'action-btn secondary';
    ops.textContent = 'Missions';
    ops.addEventListener('click', () => openMissionSelector());
    row.appendChild(ops);
    card.appendChild(row);
  };

  const renderVictoryModal = (m: MissionState, card: HTMLDivElement): void => {
    const h = document.createElement('h2');
    h.style.color = '#56ff9a';
    h.textContent =
      m.id === 'supreme'
        ? 'SUPREME COMPLETE'
        : m.id === 'enemy_within'
          ? 'ENEMY WITHIN COMPLETE'
          : m.id === 'ghost_of_a_chance'
            ? 'GHOST OF A CHANCE COMPLETE'
            : 'BREAKOUT COMPLETE';
    card.appendChild(h);

    const mins = Math.floor(m.time / 60);
    const secs = Math.floor(m.time % 60)
      .toString()
      .padStart(2, '0');
    const sub = document.createElement('p');
    sub.className = 'modal-sub';
    if (m.supreme) {
      const sup = m.supreme;
      const relicBadge =
        sup.relicsCollected === sup.relicsTotal
          ? `★ All ${sup.relicsTotal}/${sup.relicsTotal} Relics`
          : `Relics: ${sup.relicsCollected}/${sup.relicsTotal}`;
      const jungleBadge = m.hero.lowestHp >= 100 ? ' · ✓ Queen of the Jungle' : '';
      sub.textContent = `Time ${mins}:${secs} · ${m.difficulty.toUpperCase()} · Bosses ${sup.bossesKilled}/${sup.bossesTotal} · ${relicBadge} · Kerrigan Kills: ${sup.kerriganKills}${jungleBadge}`;
    } else if (m.enemyWithin) {
      const ew = m.enemyWithin;
      const bioBadge = ew.biomass >= 450 ? '✓ Biomass Effect' : `Biomass ${ew.biomass}`;
      const podBadge =
        ew.minPodTimerAtClear >= 20
          ? '✓ Failure to Launch'
          : `${Math.ceil(ew.minPodTimerAtClear)}s left`;
      sub.textContent = `Time ${mins}:${secs} · ${m.difficulty.toUpperCase()} · ${bioBadge} · Ursadon Kills: ${ew.ursadonKills} · ${podBadge}`;
    } else if (m.id === 'ghost_of_a_chance') {
      const domBadge =
        m.hero.dominatedKills >= 15 ? '✓ Dominate Tricks' : `Dom Kills: ${m.hero.dominatedKills}`;
      sub.textContent = `Time ${mins}:${secs} · ${m.difficulty.toUpperCase()} · Kills: ${m.kills} · Spectres: ${m.spectresKilled}/${m.spectresTotal} · ${domBadge}`;
    } else {
      const freed = m.cells.filter((c) => c.freed).length;
      const coolHand = m.hero.lowestHp >= 100 ? '✓ Cool Hand Tosh' : '—';
      sub.textContent = `Time ${mins}:${secs} · ${m.difficulty.toUpperCase()} · Kills: ${m.kills} (Nuke: ${m.nukeKills}) · Cells: ${freed}/2 · ${coolHand}`;
    }
    card.appendChild(sub);

    const sec = document.createElement('h3');
    sec.className = 'modal-section';
    sec.textContent = 'Next Operation / Replay';
    card.appendChild(sec);

    const row = document.createElement('div');
    row.className = 'btn-row';
    const nextEntry = MISSION_CATALOG.find((c) => c.id !== m.id);
    if (nextEntry) {
      const nextBtn = document.createElement('button');
      nextBtn.className = 'action-btn good';
      nextBtn.textContent = `Play ${nextEntry.name}`;
      nextBtn.addEventListener('click', () => {
        cb.selectMission(nextEntry.id, m.difficulty);
        lastModalKey = '';
      });
      row.appendChild(nextBtn);
    }
    const replay = document.createElement('button');
    replay.className = 'action-btn secondary';
    replay.textContent = 'Replay';
    replay.addEventListener('click', () => {
      cb.selectMission(m.id, m.difficulty);
      lastModalKey = '';
    });
    row.appendChild(replay);

    const ops = document.createElement('button');
    ops.className = 'action-btn secondary';
    ops.textContent = 'Missions';
    ops.addEventListener('click', () => openMissionSelector());
    row.appendChild(ops);
    card.appendChild(row);
  };

  const sync = (): void => {
    const m = cb.getMission();
    const ui = cb.getUi();
    const hero = getHero(m);

    const hostedUrsadon = getHostedUrsadon(m);
    const activeHeroUnit = hostedUrsadon ?? hero;
    const hpText = activeHeroUnit ? `${Math.ceil(activeHeroUnit.hp)}` : '0';
    setText(
      hpEl,
      activeHeroUnit && activeHeroUnit.shield > 0
        ? `${hpText}+${Math.ceil(activeHeroUnit.shield)}`
        : hpText,
    );
    setText(
      energyEl,
      m.enemyWithin ? `${m.enemyWithin.biomass} BIO` : `${Math.floor(m.hero.energy)}E`,
    );

    // Active Boss Health Bar (Supreme)
    const activeBoss = getActiveBoss(m);
    if (activeBoss) {
      bossBarEl.classList.remove('hidden');
      const phaseNote = activeBoss.burrowed
        ? ' · BURROWED (EGGS!)'
        : activeBoss.kind === 'zurvan' && (activeBoss.bossPhase ?? 0) >= 1
          ? ' · ENRAGE (1/3 SWEEPS!)'
          : '';
      setText(bossNameEl, `${(activeBoss.label ?? activeBoss.kind).toUpperCase()}${phaseNote}`);
      setText(bossHpEl, `${Math.ceil(activeBoss.hp)} / ${activeBoss.maxHp}`);
      const pct = `${Math.max(0, Math.min(100, (activeBoss.hp / Math.max(1, activeBoss.maxHp)) * 100)).toFixed(1)}%`;
      if (bossFillEl.style.width !== pct) bossFillEl.style.width = pct;
    } else if (!bossBarEl.classList.contains('hidden')) {
      bossBarEl.classList.add('hidden');
    }

    if (m.supreme) {
      const sup = m.supreme;
      setText(cloakEl, 'PRIMAL');
      const primalCls = 'cloak-pill cloaked';
      if (cloakEl.className !== primalCls) cloakEl.className = primalCls;
      setText(
        objEl,
        `BOSSES ${sup.bossesKilled}/${sup.bossesTotal} · RELICS ${sup.relicsCollected}/${sup.relicsTotal}`,
      );
      setText(waveEl, activeBoss ? '⚠ DODGE RED!' : `KILLS ${m.kills}`);
    } else if (m.enemyWithin) {
      const ew = m.enemyWithin;
      const tierNames = ['LARVA', 'BROOD LV1', 'BROOD LV2', 'APEX LV3'] as const;
      const pillLabel =
        ew.cocoonTimer !== null
          ? 'COCOON'
          : hostedUrsadon
            ? 'URSADON'
            : ew.larvaHidden
              ? 'HIDDEN'
              : tierNames[ew.evolutionTier];
      setText(cloakEl, pillLabel);
      const tierCls = 'cloak-pill cloaked';
      if (cloakEl.className !== tierCls) cloakEl.className = tierCls;

      if (ew.stage === 'escape_meltdown') {
        setText(objEl, `⚠ MELTDOWN ${Math.ceil(ew.meltdownTimer ?? 0)}s → STASIS ZONE`);
      } else if (ew.stage === 'destroy_pods') {
        const podsLeft = m.units.filter(
          (u) => u.side === 'enemy' && u.kind === 'escape_pod' && u.hp > 0,
        ).length;
        const bridgeLeft = m.units.filter(
          (u) => u.side === 'enemy' && !u.passivePrey && u.hp > 0 && u.x >= ew.bridgeMinX,
        ).length;
        setText(
          objEl,
          podsLeft > 0
            ? `PODS ${ew.escapePodsTotal - podsLeft}/${ew.escapePodsTotal} · LAUNCH ${Math.ceil(ew.podLaunchTimer ?? 0)}s`
            : `PODS CLEARED · PURGE BRIDGE (${bridgeLeft})`,
        );
      } else if (ew.stage === 'find_vent' || (ew.evolutionTier === 0 && ew.biomass >= 100)) {
        setText(
          objEl,
          hostedUrsadon
            ? 'PRESS W (CONSUME HOST) → ENTER VENT SHAFT'
            : 'CRAWL INTO GREEN VENT SHAFT TO EVOLVE!',
        );
      } else if (ew.evolutionTier === 0) {
        setText(
          objEl,
          hostedUrsadon
            ? 'SMASH GUARDS (Q: LEAP) · W: CONSUME (+100 BIO)'
            : `HIDE IN VENTS · HIJACK URSADON (Q) · ${ew.biomass}/100 BIO`,
        );
      } else {
        setText(objEl, `CONSUME WILDLIFE (${ew.biomass} BIO) · DESTROY WARP DRIVE`);
      }
      setText(waveEl, `SWARM ${ew.supplyUsed}/${ew.maxSupply}`);
    } else {
      setText(cloakEl, m.hero.detected ? 'DETECTED!' : 'CLOAKED');
      const cloakCls = `cloak-pill ${m.hero.detected ? 'detected' : 'cloaked'}`;
      if (cloakEl.className !== cloakCls) cloakEl.className = cloakCls;

      if (m.sections.length > 0) {
        const sec = m.sections[m.sectionIndex];
        setText(
          objEl,
          `SEC ${m.sectionIndex + 1}/${m.sections.length} · ${sec?.objectiveLabel ?? ''}`,
        );
        const dom = getDominatedUnit(m);
        const domLabel = dom
          ? ` · DOM: ${(dom.label ?? MISSION_UNIT_DEFS[dom.kind].name).toUpperCase()}`
          : '';
        setText(waveEl, `SPECTRES ${m.spectresKilled}/${m.spectresTotal}${domLabel}`);
      } else {
        const opsDone = m.outposts.filter((o) => o.captured).length;
        const cellsDone = m.cells.filter((c) => c.freed).length;
        setText(
          objEl,
          `BASES ${opsDone}/${m.outposts.length} · CELLS ${cellsDone}/${m.cells.length}`,
        );
        setText(waveEl, `RAYNOR ${Math.ceil(m.waveTimer)}s`);
      }
    }

    setClass(missionsBtn, 'active', selectorOpen);
    setClass(pauseBtn, 'active', m.paused);
    setText(pauseBtn, m.paused ? '▶' : 'II');
    setClass(snapBtn, 'active', ui.cameraFree);

    if (m.banner) {
      const bCls = `banner-${m.banner.tone}`;
      if (bannerEl.className !== bCls) bannerEl.className = bCls;
      setText(bannerEl, m.banner.text);
    } else if (!bannerEl.classList.contains('hidden')) {
      bannerEl.classList.add('hidden');
    }

    const consumeTarget = findConsumptionTarget(m);
    const consumeGain = consumeTarget
      ? Math.min(Math.floor(consumeTarget.hp * 0.5), consumeTarget.hp - 10) * 2
      : 0;
    const dominated = getDominatedUnit(m);

    for (const { btn, slot, imgEl, nmEl, cdEl, sweepEl } of abSlots) {
      const spec = getActiveSpellSpec(m, slot);
      if (imgEl && imgEl.getAttribute('src') !== spec.iconPath) {
        imgEl.setAttribute('src', spec.iconPath);
      }

      const unlocked = m.hero.unlockedSlots[slot];
      const cd = m.hero.cooldowns[slot] ?? 0;
      const cdFrac = spec.cooldown > 0 ? cd / spec.cooldown : 0;

      if (!unlocked) {
        setDisabled(btn, true);
        setClass(btn, 'armed', false);
        setClass(btn, 'siphon-ready', false);
        setSweep(sweepEl, 0);
        setText(nmEl, spec.shortName);
        const lockLabel =
          spec.id === 'spawn_zerglings'
            ? '100 BIO'
            : spec.id === 'spawn_roaches'
              ? '220 BIO'
              : spec.id === 'spawn_hydralisks'
                ? '340 BIO'
                : 'LOCK';
        setText(cdEl, lockLabel);
        continue;
      }

      setSweep(sweepEl, cdFrac);

      if (spec.id === 'nuke') {
        const ready = m.hero.nukeCharges > 0 && cd <= 0 && m.outcome === 'playing';
        setDisabled(btn, !ready);
        const armed = ui.armed === slot && ready;
        setClass(btn, 'armed', armed);
        setClass(btn, 'siphon-ready', false);
        setText(nmEl, `NUKE ×${m.hero.nukeCharges}`);
        setText(
          cdEl,
          armed
            ? 'TAP MAP'
            : cd > 0
              ? `${Math.ceil(cd)}s`
              : m.hero.nukeCharges > 0
                ? 'READY'
                : 'EMPTY',
        );
        continue;
      }

      if (spec.id === 'consumption') {
        const ready = cd <= 0 && consumeGain > 0 && m.outcome === 'playing';
        setDisabled(btn, !ready);
        setClass(btn, 'armed', false);
        setClass(btn, 'siphon-ready', ready);
        setText(nmEl, spec.shortName);
        setText(
          cdEl,
          cd > 0 ? `${Math.ceil(cd)}s` : consumeGain > 0 ? `+${consumeGain}E` : 'NO ALLY',
        );
        continue;
      }

      if (spec.id === 'squad_order') {
        const ready = cd <= 0 && m.outcome === 'playing';
        setDisabled(btn, !ready);
        const armed = ui.armed === slot && ready;
        setClass(btn, 'armed', armed);
        setClass(btn, 'siphon-ready', false);
        const yamatoReady = dominated?.kind === 'battlecruiser' && dominated.specialCd <= 0;
        setText(nmEl, yamatoReady ? 'YAMATO' : spec.shortName);
        setText(cdEl, armed ? 'TAP MAP' : cd > 0 ? `${Math.ceil(cd)}s` : 'SQUAD');
        continue;
      }

      const ready = cd <= 0 && m.hero.energy >= spec.energyCost && m.outcome === 'playing';
      setDisabled(btn, !ready);
      const armed = !spec.instant && ui.armed === slot && ready;
      setClass(btn, 'armed', armed);
      setClass(btn, 'siphon-ready', spec.id === 'domination' && dominated !== null);
      setText(
        nmEl,
        spec.id === 'psi_shield' && m.hero.psiShieldTimer > 0
          ? `SHLD ${Math.ceil(m.hero.psiShieldTimer)}s`
          : spec.shortName,
      );
      setText(
        cdEl,
        armed
          ? 'TAP MAP'
          : cd > 0
            ? `${Math.ceil(cd)}s`
            : spec.energyCost === 0
              ? 'FREE'
              : `${spec.energyCost}E`,
      );
    }

    const modalMode = selectorOpen ? 'selector' : m.outcome !== 'playing' ? m.outcome : 'none';
    const modalKey = `${modalMode}:${selectorPickedId}:${selectorPickedDiff}:${m.id}:${m.checkpoint?.label ?? ''}:${m.kills}`;
    if (modalKey !== lastModalKey) {
      lastModalKey = modalKey;
      if (modalMode === 'none') {
        phaseModal.classList.add('hidden');
      } else {
        const card = document.createElement('div');
        card.className = 'modal-card';
        if (modalMode === 'selector') renderSelectorModal(m, card);
        else if (modalMode === 'defeat') renderDefeatModal(m, card);
        else renderVictoryModal(m, card);
        phaseModal.replaceChildren(card);
        phaseModal.classList.remove('hidden');
      }
    }
  };

  return { sync, openMissionSelector };
}
