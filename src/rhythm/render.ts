/**
 * Portrait 2-Track Retro Pixel-Art Renderer for Space Orc Rhythm Commander.
 *
 * Uses the exact same 22 px/tile retro framebuffer upscaling aesthetic as Missions 1–4:
 * - Low-res pixel-art world buffer upscaled with `imageSmoothingEnabled = false`
 * - Crisp native overlay pass for QTE telegraphs, beat rings, zigzag trails, and floating text
 * - Prominent Orc Drummers slamming twin war-drums in rhythm (clear muted play feedback!)
 */
import type { PaintedArtBank } from '../render/art_bank';
import { drawSprite } from '../render/sprites';
import { getActiveStitchedPhrase, hasBoon } from './sim';
import type { ActiveQteState, RhythmRunState } from './types';

export interface PlayfieldRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * Portrait playfield box: fills 100% width on phones; centers a crisp 9:16 portrait
 * stage column on desktop widescreen so thumb/cursor geometry stays ergonomic.
 */
export function computePlayfieldRect(cssW: number, cssH: number): PlayfieldRect {
  const maxW = Math.min(cssW, Math.max(360, Math.round(cssH * 0.58)));
  const x = Math.round((cssW - maxW) / 2);
  return { x, y: 0, w: maxW, h: cssH };
}

let retroBuf: HTMLCanvasElement | null = null;
let retroCtx: CanvasRenderingContext2D | null = null;

function ensureRetroBuffer(w: number, h: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!retroBuf) {
    retroBuf = document.createElement('canvas');
    retroCtx = retroBuf.getContext('2d');
  }
  if (retroBuf.width !== w || retroBuf.height !== h) {
    retroBuf.width = w;
    retroBuf.height = h;
  }
  if (retroCtx) retroCtx.imageSmoothingEnabled = false;
  return retroCtx;
}

function drawVfxFrame(
  ctx: CanvasRenderingContext2D,
  sheet: HTMLImageElement | null,
  cols: number,
  rows: number,
  frameIdx: number,
  cx: number,
  cy: number,
  size: number,
  alpha = 1,
): void {
  if (!sheet) return;
  const fw = sheet.width / cols;
  const fh = sheet.height / rows;
  const f = Math.max(0, Math.min(cols * rows - 1, Math.floor(frameIdx)));
  const col = f % cols;
  const row = Math.floor(f / cols);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(sheet, col * fw, row * fh, fw, fh, cx - size / 2, cy - size / 2, size, size);
  ctx.restore();
}

export function renderRhythmFrame(
  ctx: CanvasRenderingContext2D,
  cssW: number,
  cssH: number,
  dpr: number,
  run: RhythmRunState,
  art: PaintedArtBank,
  calibrationBeat: number | null,
): void {
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Dark industrial iron backdrop outside portrait frame
  ctx.fillStyle = '#090c10';
  ctx.fillRect(0, 0, cssW, cssH);

  const pf = computePlayfieldRect(cssW, cssH);
  const pixelScale = Math.max(2, Math.floor(pf.w / 180));
  const rw = Math.max(120, Math.ceil(pf.w / pixelScale));
  const rh = Math.max(200, Math.ceil(pf.h / pixelScale));
  const rctx = ensureRetroBuffer(rw, rh);

  const beat = run.phase === 'lull' ? run.lullLoopBeat : run.stageBeat;
  const beatFrac = beat - Math.floor(beat);
  const beatPulse = Math.pow(Math.max(0, 1 - beatFrac * 2.4), 2);
  const phrase = getActiveStitchedPhrase(run);

  // ===========================================================================
  // PASS 1: 22px Retro Pixel-Art World Framebuffer
  // ===========================================================================
  if (rctx) {
    // 1. Scrolling volcanic ash / industrial steel lane floor
    rctx.fillStyle = run.stageIndex === 2 ? '#1a151c' : '#1b1d1a';
    rctx.fillRect(0, 0, rw, rh);

    const tile = 22;
    const terrainImg =
      run.stageIndex === 0
        ? art.terrainAsh
        : run.stageIndex === 1
          ? art.terrainSteel
          : art.terrainAsh;
    const scrollPx = Math.floor((run.scrollDist * tile) % tile);
    if (terrainImg) {
      const patSize = 44;
      const offY = Math.floor((run.scrollDist * tile) % patSize);
      for (let ty = -patSize; ty < rh + patSize; ty += patSize) {
        for (let tx = 0; tx < rw; tx += patSize) {
          rctx.drawImage(terrainImg, tx, ty + offY, patSize, patSize);
        }
      }
      // Subtle tint per stage so Stage 1 (Ash Breach), Stage 2 (Citadel Steel), Stage 3 (Plague Boss) feel distinct
      rctx.fillStyle =
        run.stageIndex === 0
          ? 'rgba(32, 18, 12, 0.34)'
          : run.stageIndex === 1
            ? 'rgba(14, 22, 34, 0.36)'
            : 'rgba(26, 36, 16, 0.42)';
      rctx.fillRect(0, 0, rw, rh);
    } else {
      rctx.fillStyle = '#26292e';
      for (let y = -tile + scrollPx; y < rh; y += tile) {
        rctx.fillRect(0, y, rw, 1);
      }
    }

    // 2. Two vertical tracks (Left & Right) + steel flank walls + scrolling beat chevrons
    const wallW = Math.max(8, Math.round(rw * 0.08));
    rctx.fillStyle = '#13161b';
    rctx.fillRect(0, 0, wallW, rh);
    rctx.fillRect(rw - wallW, 0, wallW, rh);
    rctx.fillStyle = '#39414b';
    rctx.fillRect(wallW - 2, 0, 2, rh);
    rctx.fillRect(rw - wallW, 0, 2, rh);

    // Center track divider (dashed industrial yellow/steel)
    const midX = Math.round(rw / 2);
    for (let y = -tile + scrollPx; y < rh; y += tile) {
      rctx.fillStyle = '#4a4332';
      rctx.fillRect(midX - 1, y, 2, 10);
    }

    // Highlight active warband track subtly
    const activeTrackX = run.armyLane === 'left' ? wallW : midX + 1;
    const trackW = midX - wallW - 1;
    rctx.fillStyle = `rgba(250, 204, 21, ${0.04 + beatPulse * 0.05})`;
    rctx.fillRect(activeTrackX, 0, trackW, rh);

    // Scrolling horizontal beat-pulse bars on the ground
    const barSpacing = 36;
    const beatScroll = Math.floor((beat * barSpacing) % barSpacing);
    rctx.fillStyle = `rgba(255, 190, 80, ${0.12 + beatPulse * 0.16})`;
    for (let y = beatScroll; y < rh; y += barSpacing) {
      rctx.fillRect(wallW + 2, y, rw - wallW * 2 - 4, 2);
    }

    // 3. Top-of-lane Enemy Encounter Prop / Bunkers / Caged Cells / Rival God Boss
    const bank = art.hdSprites;
    const encounterKind = phrase?.phrase.encounterKind ?? 'march';
    const topY = Math.round(rh * 0.25);

    if (bank) {
      if (run.stageIndex === 2 || encounterKind === 'boss') {
        const bossAnim =
          run.finaleActive || run.bossHp < run.bossMaxHp * 0.35
            ? 'vulnerable'
            : beatPulse > 0.55
              ? 'attack'
              : 'idle';
        drawSprite(rctx, bank, {
          id: 'rival_boss',
          anim: bossAnim,
          elapsedSeconds: run.stageTime,
          x: Math.round(rw * 0.5),
          y: Math.round(rh * 0.28),
          tileSize: 19,
        });
        // Boss flank troopers
        drawSprite(rctx, bank, {
          id: 'rival_trooper',
          anim: beatPulse > 0.6 ? 'attack' : 'idle',
          elapsedSeconds: run.stageTime,
          x: Math.round(rw * 0.26),
          y: Math.round(rh * 0.36),
          tileSize: 18,
        });
        drawSprite(rctx, bank, {
          id: 'rival_trooper',
          anim: beatPulse > 0.6 ? 'attack' : 'idle',
          elapsedSeconds: run.stageTime + 0.3,
          x: Math.round(rw * 0.74),
          y: Math.round(rh * 0.36),
          tileSize: 18,
        });
      } else if (encounterKind === 'cell') {
        const cellFreed = run.qtes.some(
          (q) => q.spec.rescuesCell && q.resolved && q.result !== 'miss',
        );
        drawSprite(rctx, bank, {
          id: 'orc_cell',
          anim: cellFreed ? 'open' : 'locked',
          elapsedSeconds: run.stageTime,
          x: Math.round(rw * 0.5),
          y: Math.round(rh * 0.3),
          tileSize: 19,
        });
        drawSprite(rctx, bank, {
          id: 'rival_searchlight',
          anim: 'sweep',
          elapsedSeconds: run.stageTime,
          x: Math.round(rw * 0.24),
          y: Math.round(rh * 0.26),
          tileSize: 18,
        });
        drawSprite(rctx, bank, {
          id: 'rival_searchlight',
          anim: 'sweep',
          elapsedSeconds: run.stageTime + 0.5,
          x: Math.round(rw * 0.76),
          y: Math.round(rh * 0.26),
          tileSize: 18,
        });
      } else if (encounterKind === 'bunker' || encounterKind === 'volley') {
        drawSprite(rctx, bank, {
          id: 'rival_bunker',
          anim: beatPulse > 0.55 ? 'attack' : 'idle',
          elapsedSeconds: run.stageTime,
          x: Math.round(rw * 0.3),
          y: topY,
          tileSize: 19,
        });
        drawSprite(rctx, bank, {
          id: 'rival_bunker',
          anim: beatPulse > 0.55 ? 'attack' : 'idle',
          elapsedSeconds: run.stageTime + 0.25,
          x: Math.round(rw * 0.7),
          y: topY,
          tileSize: 19,
        });
      } else {
        // March skirmish line of Rival Troopers
        const positions = [0.27, 0.45, 0.62, 0.76];
        positions.forEach((px, idx) => {
          drawSprite(rctx, bank, {
            id: 'rival_trooper',
            anim: (Math.floor(beat) + idx) % 2 === 0 ? 'attack' : 'idle',
            elapsedSeconds: run.stageTime + idx * 0.2,
            x: Math.round(rw * px),
            y: Math.round(rh * (0.26 + (idx % 2) * 0.05)),
            tileSize: 18,
          });
        });
      }

      // 4. Space Orc Warband Formation (centered on smooth `armyLaneVisual`!)
      const laneCenterX = Math.round(rw * (0.31 + run.armyLaneVisual * 0.38));
      const warbandY = Math.round(rh * 0.66);
      const isChanting = run.chantBackTimer > 0;
      const drumBounce = Math.round(run.drumSwing * 3);

      // Heat ground aura beneath the warband
      if (run.heat >= 30) {
        const heatAlpha = Math.min(0.42, (run.heat / 100) * 0.42);
        rctx.fillStyle =
          run.heat >= 100
            ? `rgba(249, 115, 22, ${0.32 + beatPulse * 0.25})`
            : `rgba(250, 204, 21, ${heatAlpha})`;
        rctx.beginPath();
        rctx.ellipse(laneCenterX, warbandY + 8, 34, 14, 0, 0, Math.PI * 2);
        rctx.fill();
      }

      // Guard shield arc when GUARD is held
      if (run.guardHeld) {
        rctx.strokeStyle = '#38bdf8';
        rctx.lineWidth = 2;
        rctx.beginPath();
        rctx.arc(laneCenterX, warbandY - 6, 28, Math.PI * 1.1, Math.PI * 1.9);
        rctx.stroke();
      }

      // Flanking Orc Raiders + Rescued Cell Orcs + Heavy Gunner Boon Orcs
      const raiderCount = Math.min(4, 2 + run.rescuedCells);
      for (let i = 0; i < raiderCount; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const row = Math.floor(i / 2);
        const rx = laneCenterX + side * (22 + row * 12);
        const ry = warbandY - 8 + row * 12;
        drawSprite(rctx, bank, {
          id: 'orc_raider',
          anim: isChanting ? 'chant' : run.drumSwing > 0.75 ? 'attack' : 'walk',
          elapsedSeconds: run.stageTime + i * 0.17,
          x: rx,
          y: ry - (isChanting ? Math.round(beatPulse * 3) : 0),
          tileSize: 17,
        });
      }

      if (hasBoon(run, 'gunner_stem') || run.rescuedCells >= 2) {
        drawSprite(rctx, bank, {
          id: 'orc_gunner',
          anim: run.drumSwing > 0.65 ? 'attack' : 'walk',
          elapsedSeconds: run.stageTime,
          x: laneCenterX + 26,
          y: warbandY + 12,
          tileSize: 18,
        });
      }

      // Commander Warboss right at the spearhead!
      drawSprite(rctx, bank, {
        id: 'orc_boss',
        anim: isChanting ? 'chant' : run.drumSwing > 0.78 ? 'attack' : 'walk',
        elapsedSeconds: run.stageTime,
        x: laneCenterX,
        y: warbandY - 6 - Math.round(beatPulse * 2),
        tileSize: 20,
      });

      // SIGNATURE VISUAL: Twin Orc War-Drummers right behind/beside the Warboss, visibly slamming drums on every beat!
      const drummerFrameTime =
        run.drumPerfectFlash > 0.25
          ? 3 / 12
          : run.drumSwing > 0.35
            ? (Math.floor(beat) % 2 === 0 ? 1 : 2) / 12
            : 0;
      const drummerPositions = [laneCenterX - 24, laneCenterX + 24];
      for (const dx of drummerPositions) {
        // Warm fiery ring around drums on Perfect beat smashes!
        if (run.drumPerfectFlash > 0.1 || run.drumSwing > 0.5) {
          rctx.fillStyle =
            run.drumPerfectFlash > 0.1
              ? `rgba(251, 191, 36, ${run.drumPerfectFlash * 0.65})`
              : `rgba(249, 115, 22, ${run.drumSwing * 0.35})`;
          rctx.beginPath();
          rctx.arc(dx, warbandY + 14, 11 + drumBounce, 0, Math.PI * 2);
          rctx.fill();
        }
        drawSprite(rctx, bank, {
          id: 'orc_drummer',
          anim: 'beat',
          elapsedSeconds: drummerFrameTime,
          x: dx,
          y: warbandY + 18 - drumBounce,
          tileSize: 19,
        });
      }
    }

    // 5. Retro Flipbook Effects (Overdrive Rok-Drop, Finale Nuke, Snipe/Chain blasts)
    for (const fx of run.effects) {
      const frac = Math.min(1, fx.age / Math.max(0.01, fx.duration));
      const ex = Math.round(fx.x * rw);
      const ey = Math.round(fx.y * rh);
      if (fx.kind === 'overdrive_drop') {
        drawVfxFrame(rctx, art.vfx.explosion, 4, 2, frac * 8, ex, ey, 72, 1 - frac * 0.3);
      } else if (fx.kind === 'finale_nuke') {
        drawVfxFrame(rctx, art.vfx.nuke, 4, 2, frac * 8, ex, ey, 112, 1 - frac * 0.2);
      } else if (fx.kind === 'drum_boom') {
        rctx.strokeStyle = `rgba(250, 204, 21, ${(1 - frac) * 0.85})`;
        rctx.lineWidth = 2;
        rctx.beginPath();
        rctx.arc(ex, ey, 8 + frac * 22, 0, Math.PI * 2);
        rctx.stroke();
      } else if (fx.kind === 'cell_freed') {
        drawVfxFrame(rctx, art.vfx.muzzleHit, 2, 2, 3, ex, ey, 48, 1 - frac);
      } else if (fx.kind === 'lane_blast' && fx.safeLane) {
        const dangerX = fx.safeLane === 'left' ? Math.round(rw * 0.5) : wallW;
        rctx.fillStyle = `rgba(239, 68, 68, ${(1 - frac) * 0.65})`;
        rctx.fillRect(dangerX, 0, Math.round(rw * 0.5) - wallW, rh);
      }
    }

    // Blit crisp integer-upscaled pixel buffer into the portrait playfield
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (retroBuf) {
      ctx.drawImage(retroBuf, 0, 0, rw, rh, pf.x, pf.y, pf.w, pf.h);
    }
    ctx.restore();
  }

  // Portrait side borders on widescreen desktop
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(pf.x + 0.5, pf.y + 0.5, pf.w - 1, pf.h - 1);

  // ===========================================================================
  // PASS 2: Crisp Native Overlay (QTE Telegraphs, Spotlight, Beams, Judges)
  // ===========================================================================

  // Active playfield QTEs within telegraph..resolve window
  const visibleQtes = run.qtes.filter(
    (q) =>
      !q.resolved &&
      run.stageBeat >= q.telegraphBeat - 0.25 &&
      run.stageBeat <= q.resolveBeat + 0.4,
  );

  // Focus spotlight dim during high-attention playfield QTEs (not single-beat bottom-button parries)
  const hasPlayfieldSpotlight = visibleQtes.some((q) => q.spec.kind !== 'parry');
  if (hasPlayfieldSpotlight && (run.phase === 'playing' || run.phase === 'sudden_death')) {
    ctx.fillStyle = 'rgba(4, 8, 14, 0.26)';
    ctx.fillRect(pf.x, pf.y, pf.w, pf.h);
  }

  for (const q of visibleQtes) {
    drawQteOverlay(ctx, pf, run, q);
  }

  // Crisp beam & chain arc effects
  for (const fx of run.effects) {
    const frac = Math.min(1, fx.age / Math.max(0.01, fx.duration));
    const alpha = 1 - frac;
    if (fx.kind === 'snipe_beam' && fx.x2 !== undefined && fx.y2 !== undefined) {
      ctx.save();
      ctx.strokeStyle = `rgba(250, 204, 21, ${alpha})`;
      ctx.lineWidth = 5 * alpha + 1;
      ctx.beginPath();
      ctx.moveTo(pf.x + fx.x * pf.w, pf.y + fx.y * pf.h);
      ctx.lineTo(pf.x + fx.x2 * pf.w, pf.y + fx.y2 * pf.h);
      ctx.stroke();
      ctx.restore();
    } else if (fx.kind === 'chain_arc' && fx.points && fx.points.length >= 2) {
      ctx.save();
      ctx.strokeStyle = `rgba(56, 189, 248, ${alpha})`;
      ctx.lineWidth = 6 * alpha + 2;
      ctx.beginPath();
      fx.points.forEach((pt, idx) => {
        const px = pf.x + pt.x * pf.w;
        const py = pf.y + pt.y * pf.h;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.restore();
    } else if (fx.kind === 'chant_back') {
      ctx.save();
      ctx.strokeStyle = `rgba(74, 222, 128, ${alpha * 0.85})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(pf.x + pf.w * 0.5, pf.y + pf.h * 0.66, 28 + frac * 110, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Floating judgment labels (PERFECT! / GOOD / MISS / WARBAND CHANT!)
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const j of run.judges) {
    const frac = Math.min(1, j.age / Math.max(0.01, j.life));
    const jx = pf.x + j.x * pf.w;
    const jy = pf.y + j.y * pf.h - frac * 34;
    ctx.globalAlpha = 1 - frac * frac;
    ctx.font = '800 17px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#05080d';
    ctx.fillText(j.text, jx + 1.5, jy + 1.5);
    ctx.fillStyle = j.color;
    ctx.fillText(j.text, jx, jy);
  }
  ctx.restore();

  // Visual calibration metronome ring when calibrating
  if (run.phase === 'calibrating' && calibrationBeat !== null) {
    const cFrac = calibrationBeat - Math.floor(calibrationBeat);
    const pulse = Math.pow(Math.max(0, 1 - cFrac * 2.5), 2);
    const cx = pf.x + pf.w * 0.5;
    const cy = pf.y + pf.h * 0.42;
    ctx.save();
    ctx.strokeStyle = `rgba(250, 204, 21, ${0.3 + pulse * 0.7})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 34 + (1 - cFrac) * 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = `rgba(250, 204, 21, ${0.2 + pulse * 0.55})`;
    ctx.beginPath();
    ctx.arc(cx, cy, 24 + pulse * 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function drawQteOverlay(
  ctx: CanvasRenderingContext2D,
  pf: PlayfieldRect,
  run: RhythmRunState,
  q: ActiveQteState,
): void {
  const leadBeats = Math.max(1, q.resolveBeat - q.telegraphBeat);
  const progress = Math.max(0, Math.min(1.15, (run.stageBeat - q.telegraphBeat) / leadBeats));
  const beatsLeft = q.resolveBeat - run.stageBeat;
  const urgent = beatsLeft <= 1.05;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (q.spec.kind === 'parry') {
    const laneX = pf.x + pf.w * (0.31 + run.armyLaneVisual * 0.38);
    const targetY = pf.y + pf.h * 0.61;
    const srcX = pf.x + pf.w * 0.5;
    const srcY = pf.y + pf.h * 0.27;
    const t = Math.max(0, Math.min(1, progress));
    const boltX = srcX + (laneX - srcX) * t;
    const boltY = srcY + (targetY - srcY) * t;

    // Enemy muzzle glint + incoming crimson-cyan projectile streak
    ctx.strokeStyle = urgent ? '#38bdf8' : '#f87171';
    ctx.lineWidth = urgent ? 5 : 3;
    ctx.beginPath();
    ctx.moveTo(srcX, srcY);
    ctx.lineTo(boltX, boltY);
    ctx.stroke();

    ctx.fillStyle = urgent ? '#e0f2fe' : '#fca5a5';
    ctx.beginPath();
    ctx.arc(boltX, boltY, urgent ? 9 : 6, 0, Math.PI * 2);
    ctx.fill();

    // Contracting cyan parry shield ring centered on the Warboss!
    const ringR = 24 + Math.max(0, 1 - t) * 44;
    ctx.strokeStyle = urgent ? '#7dd3fc' : 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = urgent ? 4.5 : 3;
    ctx.beginPath();
    ctx.arc(laneX, targetY, ringR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = '900 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#05080d';
    ctx.fillText(urgent ? 'PARRY! [GUARD]' : q.spec.label, laneX + 1, targetY - 34);
    ctx.fillStyle = urgent ? '#7dd3fc' : '#fecaca';
    ctx.fillText(urgent ? 'PARRY! [GUARD]' : q.spec.label, laneX, targetY - 35);
  } else if (q.spec.kind === 'snipe' || q.spec.kind === 'finale_step') {
    const pt = q.spec.points[0] ?? { x: 0.5, y: 0.28 };
    const cx = pf.x + pt.x * pf.w;
    const cy = pf.y + pt.y * pf.h;
    const isFinale = q.spec.kind === 'finale_step';
    const baseColor = isFinale ? '#f97316' : '#facc15';
    const targetR = isFinale ? 30 : 24;
    const approachR = targetR + Math.max(0, 1 - progress) * 58;

    // Outer contracting timing ring
    ctx.strokeStyle = urgent ? '#fde047' : baseColor;
    ctx.lineWidth = urgent ? 4 : 3;
    ctx.beginPath();
    ctx.arc(cx, cy, approachR, 0, Math.PI * 2);
    ctx.stroke();

    // Inner lock reticle
    ctx.fillStyle = urgent ? 'rgba(250, 204, 21, 0.26)' : 'rgba(250, 204, 21, 0.12)';
    ctx.beginPath();
    ctx.arc(cx, cy, targetR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = '800 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#05080d';
    ctx.fillText(q.spec.label, cx + 1, cy - targetR - 13);
    ctx.fillStyle = urgent ? '#fef08a' : '#ffffff';
    ctx.fillText(q.spec.label, cx, cy - targetR - 14);
  } else if (q.spec.kind === 'chain') {
    // Dashed zigzag guide + 3 numbered nodes
    ctx.strokeStyle = urgent ? '#38bdf8' : 'rgba(56, 189, 248, 0.72)';
    ctx.lineWidth = 4;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    q.spec.points.forEach((pt, idx) => {
      const px = pf.x + pt.x * pf.w;
      const py = pf.y + pt.y * pf.h;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.setLineDash([]);

    q.spec.points.forEach((pt, idx) => {
      const px = pf.x + pt.x * pf.w;
      const py = pf.y + pt.y * pf.h;
      const hit = q.chainHits.includes(idx);
      ctx.fillStyle = hit ? '#22c55e' : urgent ? '#0284c7' : '#0f172a';
      ctx.beginPath();
      ctx.arc(px, py, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = hit ? '#bbf7d0' : '#7dd3fc';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 15px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(pt.label ?? String(idx + 1), px, py);
    });

    const first = q.spec.points[0] ?? { x: 0.5, y: 0.34 };
    ctx.font = '800 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#bae6fd';
    ctx.fillText(`SWIPE 1→2→3 · ${q.spec.label}`, pf.x + pf.w * 0.5, pf.y + first.y * pf.h - 34);
  } else if (q.spec.kind === 'hold_counter') {
    const cx = pf.x + pf.w * 0.5;
    const cy = pf.y + pf.h * 0.44;
    const barW = Math.min(240, pf.w * 0.68);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    ctx.fillRect(cx - barW / 2, cy - 22, barW, 44);
    ctx.strokeStyle = q.holding ? '#38bdf8' : '#f59e0b';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(cx - barW / 2, cy - 22, barW, 44);

    // Fill gauge approaching release beat
    const fillFrac = Math.max(0, Math.min(1, progress));
    ctx.fillStyle = q.holding ? 'rgba(56, 189, 248, 0.42)' : 'rgba(245, 158, 11, 0.28)';
    ctx.fillRect(cx - barW / 2 + 2, cy - 20, (barW - 4) * fillFrac, 40);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(
      q.holding
        ? urgent
          ? 'RELEASE GUARD NOW!!'
          : 'HOLDING GUARD...'
        : 'HOLD GUARD → RELEASE ON BEAT!',
      cx,
      cy,
    );
  } else if (q.spec.kind === 'stealth_silence') {
    const quietStart = q.resolveBeat - q.spec.durationBeats;
    const inQuiet = run.stageBeat >= quietStart - 0.15 && run.stageBeat < q.resolveBeat - 0.35;
    const pt = q.spec.points[0] ?? { x: 0.5, y: 0.32 };
    const cx = pf.x + pt.x * pf.w;
    const cy = pf.y + pt.y * pf.h;

    if (inQuiet) {
      // Sweeping yellow-white searchlight cone across the lane
      const sweep = Math.sin(run.stageTime * 3.8) * pf.w * 0.34;
      ctx.fillStyle = 'rgba(254, 240, 138, 0.26)';
      ctx.beginPath();
      ctx.moveTo(pf.x + pf.w * 0.5, pf.y + pf.h * 0.22);
      ctx.lineTo(pf.x + pf.w * 0.5 + sweep - 65, pf.y + pf.h * 0.78);
      ctx.lineTo(pf.x + pf.w * 0.5 + sweep + 65, pf.y + pf.h * 0.78);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fef08a';
      ctx.font = '900 16px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('SILENCE! HANDS OFF!', pf.x + pf.w * 0.5, pf.y + pf.h * 0.46);
    } else {
      const approachR = 26 + Math.max(0, beatsLeft) * 34;
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, approachR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(74, 222, 128, 0.25)';
      ctx.beginPath();
      ctx.arc(cx, cy, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#bbf7d0';
      ctx.font = '800 14px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(urgent ? 'TAP LOCK NOW!' : q.spec.label, cx, cy - 36);
    }
  } else if (q.spec.kind === 'lane_shuffle') {
    const safe = q.spec.safeLane ?? 'left';
    const dangerX = safe === 'left' ? pf.x + pf.w * 0.5 : pf.x;
    const safeX = safe === 'left' ? pf.x : pf.x + pf.w * 0.5;
    const halfW = pf.w * 0.5;

    // Red danger telegraph beam on lethal track
    ctx.fillStyle = urgent ? 'rgba(239, 68, 68, 0.36)' : 'rgba(239, 68, 68, 0.18)';
    ctx.fillRect(dangerX, pf.y + 72, halfW, pf.h - 210);
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
    ctx.lineWidth = 3;
    ctx.strokeRect(dangerX + 4, pf.y + 76, halfW - 8, pf.h - 218);

    // Safe lane green chevron cue
    ctx.fillStyle = 'rgba(34, 197, 94, 0.12)';
    ctx.fillRect(safeX + 4, pf.y + 76, halfW - 8, pf.h - 218);
    ctx.fillStyle = '#86efac';
    ctx.font = '900 15px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(
      safe === 'left' ? '◀ TAP LEFT!' : 'TAP RIGHT! ▶',
      safeX + halfW * 0.5,
      pf.y + pf.h * 0.44,
    );
    ctx.fillStyle = '#fecaca';
    ctx.font = '800 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('DANGER!', dangerX + halfW * 0.5, pf.y + pf.h * 0.44);
  }

  ctx.restore();
}
