import { describe, expect, it } from 'vitest';
import {
  createChoppahRun,
  getRageSkulls,
  MAX_RAGE_ENERGY,
  pressCounterButton,
  SKULL_COST,
  startChoppahStage,
  stepChoppah,
} from '../src/game/choppah_sim';
import { HIGHWAY_X, makeSetPiece, SET_PIECE_SPACING } from '../src/game/choppah_stages';
import type { ChoppahRunState, SetPieceKind } from '../src/game/choppah_types';

function stepUntil(
  run: ChoppahRunState,
  predicate: () => boolean,
  maxSteps = 400,
  dt = 0.04,
): boolean {
  for (let i = 0; i < maxSteps; i++) {
    if (predicate()) return true;
    stepChoppah(run, dt);
  }
  return predicate();
}

describe('GET TO DA CHOPPAH — Zero-Steering 0.5-APM Timed Auto-Runner', () => {
  it('initializes all 3 handcrafted stages plus Endless Runner locked at HIGHWAY_X with deliberate ~0.45 APM spacing', () => {
    for (const stageIdx of [0, 1, 2, 3] as const) {
      const run = createChoppahRun(1981, stageIdx);
      expect(run.phase).toBe('title');
      startChoppahStage(run, stageIdx);
      expect(run.phase).toBe('playing');
      expect(run.berserker.pos.x).toBe(HIGHWAY_X);
      expect(run.berserker.pos.y).toBe(0);
      expect(run.isEndless).toBe(stageIdx === 3);
      expect(run.setPieces.length).toBeGreaterThanOrEqual(10);
      expect(run.hitsTaken).toBe(0);
      const first = run.setPieces[0];
      const second = run.setPieces[1];
      expect(first && second).toBeTruthy();
      if (first && second) {
        expect(Math.abs(first.y - second.y - SET_PIECE_SPACING)).toBeLessThan(0.01);
      }
    }
  });

  it('auto-charges straight north with zero steering and zero ambient chip damage before a set-piece', () => {
    const run = createChoppahRun(2001, 0);
    startChoppahStage(run, 0);
    for (let i = 0; i < 30; i++) stepChoppah(run, 0.04);
    expect(run.berserker.pos.x).toBe(HIGHWAY_X);
    expect(run.berserker.pos.y).toBeLessThan(-5);
    expect(run.distanceMeters).toBeGreaterThan(5);
    expect(run.hitsTaken).toBe(0);
  });

  it('enforces anti-spam discipline: pressing early or wrong button triggers a 0.85s WHIFF lockout that blocks further counter presses', () => {
    const run = createChoppahRun(2002, 0);
    startChoppahStage(run, 0);

    // Pressing way too early (13.5 tiles away from first set-piece) whiffs!
    expect(pressCounterButton(run, 'choppa')).toBe(false);
    expect(run.whiffCount).toBe(1);
    expect(run.berserker.whiffTimer).toBeGreaterThan(0.8);

    // Spamming again during whiff lockout is rejected without even firing a new swing!
    expect(pressCounterButton(run, 'leap')).toBe(false);
    expect(run.whiffCount).toBe(1);

    // After 0.9s recovery, pressing works again
    for (let i = 0; i < 24; i++) stepChoppah(run, 0.04);
    expect(run.berserker.whiffTimer).toBe(0);
  });

  it('resolves all 5 choreographed counter set-pieces + Rampage Altar cleanly with bespoke deaths and Rage Skulls', () => {
    const kinds: readonly SetPieceKind[] = [
      'barrel_squad',
      'pink_rocket',
      'lava_laser',
      'flame_bunker',
      'cyan_bunker',
      'rampage_altar',
    ];
    const run = createChoppahRun(2010, 0);
    startChoppahStage(run, 0);
    run.berserker.rageEnergy = 0;
    run.setPieces = kinds.map((k, i) => makeSetPiece(run.nextId++, k, -10 - i * 12, i));
    run.bossTriggerY = -500;

    for (const sp of run.setPieces) {
      const reached = stepUntil(run, () => run.activePromptInSweetSpot, 300, 0.03);
      expect(reached).toBe(true);
      expect(run.activePromptButton).toBe(sp.requiredButton);
      expect(pressCounterButton(run, sp.requiredButton)).toBe(true);
      expect(sp.resolved).toBe(true);
      // Let reflected pink rocket travel back and zap its Walker!
      for (let k = 0; k < 15; k++) stepChoppah(run, 0.03);
    }

    expect(run.hitsTaken).toBe(0);
    expect(run.perfectCounters).toBe(6);
    expect(run.parryCount).toBe(1);
    expect(run.perfectVaultCount).toBe(2);
    expect(run.shieldRipCount).toBe(1);
    expect(run.bunkersBreached).toBe(2);
    expect(run.berserker.mutations.length).toBe(1);
    expect(getRageSkulls(run.berserker)).toBe(5);
    // All 5 bespoke death animations triggered across the 5 set-piece counters!
    expect(run.deathCounts.bisected).toBeGreaterThanOrEqual(1);
    expect(run.deathCounts.vaporized).toBeGreaterThanOrEqual(1);
    expect(run.deathCounts.electrocuted).toBeGreaterThanOrEqual(1);
    expect(run.deathCounts.cratered).toBeGreaterThanOrEqual(1);
    expect(run.deathCounts.shredded).toBeGreaterThanOrEqual(1);
  });

  it('inflicts exactly +1 hitTaken when a set-piece counter is missed, and zero ambient hits', () => {
    const run = createChoppahRun(2020, 0);
    startChoppahStage(run, 0);
    run.setPieces = [makeSetPiece(run.nextId++, 'lava_laser', -10, 0)];
    run.bossTriggerY = -500;

    // Do nothing and run straight into the Molten-Orange Laser Gate
    const hit = stepUntil(run, () => run.hitsTaken > 0, 200, 0.04);
    expect(hit).toBe(true);
    expect(run.hitsTaken).toBe(1);
    expect(run.berserker.stumbleTimer).toBeGreaterThan(0);

    // Keep running on empty road — zero extra chip damage!
    for (let i = 0; i < 60; i++) stepChoppah(run, 0.04);
    expect(run.hitsTaken).toBe(1);
  });

  it('supports a complete 0-Hit Stage 1 clear: timed set-pieces -> Pacing Boss duel -> Drop-Choppah extraction -> WAAAGH rank', () => {
    const run = createChoppahRun(1981, 0);
    startChoppahStage(run, 0);

    const cleared = stepUntil(
      run,
      () => {
        if (run.activePromptInSweetSpot && run.activePromptButton) {
          pressCounterButton(run, run.activePromptButton);
        }
        return run.phase === 'stage_clear';
      },
      2600,
      0.04,
    );

    expect(cleared).toBe(true);
    expect(run.bossDefeated).toBe(true);
    expect(run.hitsTaken).toBe(0);
    expect(run.whiffCount).toBe(0);
    expect(run.perfectCounters).toBeGreaterThanOrEqual(16);
    expect(run.finalRank).toBe('WAAAGH');
  });

  it('powers 5-Rage-Skull fantasy: 1-4 Skulls fires EX Mega-Choppa omni-counter; 5/5 Skulls launches 7s GOD-BERSERK auto-smash', () => {
    const run = createChoppahRun(2030, 0);
    startChoppahStage(run, 0);
    run.setPieces = [
      makeSetPiece(run.nextId++, 'cyan_bunker', -7.5, 0),
      makeSetPiece(run.nextId++, 'flame_bunker', -19.5, 1),
      makeSetPiece(run.nextId++, 'lava_laser', -31.5, 2),
    ];
    run.bossTriggerY = -500;

    // 1 Skull -> EX Mega-Choppa wave omni-clears the upcoming Cyan Bunker without needing E!
    run.berserker.rageEnergy = SKULL_COST;
    expect(pressCounterButton(run, 'rage')).toBe(true);
    expect(run.setPieces[0]?.resolved).toBe(true);
    expect(run.vfx.some((v) => v.kind === 'ex_wave')).toBe(true);

    // 5/5 Skulls -> WAAAGH!! GOD-BERSERK MODE auto-smashes through Flame Bunker & Lava Laser with 0 input!
    run.berserker.rageEnergy = MAX_RAGE_ENERGY;
    expect(pressCounterButton(run, 'rage')).toBe(true);
    expect(run.berserker.godBerserkTimer).toBeGreaterThan(6.5);

    const smashedAll = stepUntil(
      run,
      () => Boolean(run.setPieces[1]?.resolved && run.setPieces[2]?.resolved),
      250,
      0.04,
    );
    expect(smashedAll).toBe(true);
    expect(run.hitsTaken).toBe(0);
  });

  it('streams infinite Endless Runner waves with rotating planetary biomes after defeating an Endless Pacing Boss', () => {
    const run = createChoppahRun(2040, 3);
    startChoppahStage(run, 3);
    expect(run.isEndless).toBe(true);
    const startBiome = run.biome;

    // Fast-forward cleanly through Wave 1 + Endless Boss #1 using timed counters
    const slewBoss = stepUntil(
      run,
      () => {
        if (run.activePromptInSweetSpot && run.activePromptButton) {
          pressCounterButton(run, run.activePromptButton);
        }
        return run.bossesSlain >= 1;
      },
      2600,
      0.04,
    );

    expect(slewBoss).toBe(true);
    expect(run.phase).toBe('playing');
    expect(run.endlessChunksCleared).toBe(1);
    expect(run.biome).not.toBe(startBiome);
    expect(run.setPieces.length).toBeGreaterThanOrEqual(10);
    expect(run.hitsTaken).toBe(0);
  });
});
