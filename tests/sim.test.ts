import { describe, expect, it } from 'vitest';
import { CLIMB, UNIT_DEFS } from '../src/game/defs';
import {
  applyUpgradeOffer,
  claimRewardOffer,
  createRun,
  endRun,
  leaveCheckpoint,
  reachCheckpoint,
  type RunState,
} from '../src/game/run';
import {
  applyLoadout,
  createArenaState,
  isBlocked,
  issueArenaCommand,
  spawnEnemyUnit,
  squadMembers,
  stepArena,
} from '../src/game/sim';
import type { ArenaState } from '../src/game/types';

/** No waves, walls, buildings, vein guards or ore veins, so a test sees only what it sets up. */
function quiet(arena: ArenaState): ArenaState {
  arena.spawnTimer = 1e9;
  arena.nextObstacleRow = 1e9;
  arena.derelicts.length = 0;
  for (let i = arena.units.length - 1; i >= 0; i--) {
    if (arena.units[i]?.side === 'enemy') arena.units.splice(i, 1);
  }
  return arena;
}

function stepFor(arena: ArenaState, run: RunState, seconds: number): void {
  for (let t = 0; t < seconds; t += 0.05) stepArena(arena, run, 0.05);
}

/** A point on the road just ahead of the hull's front edge. */
function roadAhead(arena: ArenaState): { x: number; y: number } {
  return { x: arena.hq.x, y: arena.hq.y - arena.hq.halfH - 1 };
}

describe('the climb', () => {
  it.each(['barricade', 'nest', 'runner'] as const)(
    'stops while a %s blocks the road and resumes once it is cleared',
    (kind) => {
      const run = createRun(2);
      const arena = quiet(createArenaState(run));
      stepFor(arena, run, 0.5);
      expect(arena.blocked).toBe(false);

      const blocker = spawnEnemyUnit(arena, kind, roadAhead(arena));
      expect(isBlocked(arena)).toBe(true);
      const y0 = arena.scrollY;
      stepArena(arena, run, 0.05);
      expect(arena.blocked).toBe(true);
      expect(arena.scrollY).toBe(y0);

      blocker.hp = 0;
      stepArena(arena, run, 0.05); // the dead blocker is cleared
      stepArena(arena, run, 0.05);
      expect(arena.blocked).toBe(false);
      expect(arena.scrollY).toBeGreaterThan(y0);
    },
  );

  it('stops on flank enemies too and never lets enemies end up behind the walker', () => {
    const run = createRun(3);
    const arena = quiet(createArenaState(run));
    const front = arena.hq.y - arena.hq.halfH;

    // An enemy on the far flank still stops the walker (give it high HP so it survives 2s of fire).
    const flanker = spawnEnemyUnit(arena, 'runner', { x: 2.0, y: front - 1.5 });
    flanker.hp = 5000;
    flanker.maxHp = 5000;
    expect(isBlocked(arena)).toBe(true);
    const y0 = arena.scrollY;
    stepFor(arena, run, 2.0);
    expect(arena.scrollY).toBe(y0);
    // Even after walking for 2s, no living enemy is behind the walker's front edge.
    for (const e of arena.units) {
      if (e.side === 'enemy' && e.hp > 0) {
        expect(e.y).toBeLessThanOrEqual(front);
      }
    }
    flanker.hp = 0;

    // Over a live climb with waves and obstacles, no enemy ever ends up behind the walker.
    const liveRun = createRun(7);
    const liveArena = createArenaState(liveRun);
    for (let i = 0; i < 600 && liveArena.outcome === 'playing'; i++) {
      stepArena(liveArena, liveRun, 0.05);
      const hqFront = liveArena.hq.y - liveArena.hq.halfH;
      for (const e of liveArena.units) {
        if (e.side === 'enemy' && e.hp > 0) {
          expect(e.y).toBeLessThanOrEqual(hqFront + 0.01);
        }
      }
    }
  });

  it('burns Ore as fuel, earns it by advancing, and burns the hull when the tank is empty', () => {
    const run = createRun(4);
    const arena = quiet(createArenaState(run));

    // Moving: earn Ore per tile, burn Ore per second.
    const ore0 = run.bankOre;
    stepFor(arena, run, 2);
    const expected = ore0 + 2 * (CLIMB.crawlSpeed * CLIMB.orePerTile - CLIMB.oreBurnPerSec);
    expect(run.bankOre).toBeCloseTo(expected, 0);

    // Stalled behind a barricade: only the burn.
    spawnEnemyUnit(arena, 'barricade', roadAhead(arena));
    const ore1 = run.bankOre;
    stepFor(arena, run, 2);
    expect(run.bankOre).toBeCloseTo(ore1 - 2 * CLIMB.oreBurnPerSec, 0);

    // Out of Ore: the hull burns instead.
    run.bankOre = 0;
    const hull = arena.hq.hp;
    stepFor(arena, run, 2);
    expect(run.bankOre).toBe(0);
    expect(arena.hq.hp).toBeCloseTo(hull - 2 * CLIMB.hullBurnPerSec, 0);
  });

  it('launches a fast Harvester on tap to mine an Ore vein and ferry Ore back to the walker', () => {
    const run = createRun(6);
    const arena = quiet(createArenaState(run));
    arena.crawlSpeed = 0;
    const front = arena.hq.y - arena.hq.halfH;
    arena.derelicts.push({
      id: arena.nextId++,
      x: arena.hq.x,
      y: front - 8,
      oreTotal: 30,
      oreRemaining: 30,
      state: 'neutral',
      captureProgress: 0,
      collectorHp: 0,
      collectorMaxHp: 180,
      animTime: 0,
    });
    expect(issueArenaCommand(arena, run, { type: 'useAbility', slotIndex: 2 })).toBe(true);
    expect(arena.units.some((u) => u.kind === 'harvester')).toBe(true);

    stepFor(arena, run, 8);
    expect(run.totalOreSalvaged).toBeGreaterThanOrEqual(10);
    expect(arena.derelicts[0]!.oreRemaining).toBeLessThan(30);
  });

  it('pauses at a checkpoint, ranks up surviving squads, and resumes with the new loadout', () => {
    const run = createRun(8);
    const arena = quiet(createArenaState(run));
    arena.scrollY = arena.nextCheckpointAt - 0.01;
    stepArena(arena, run, 0.05);
    expect(arena.outcome).toBe('checkpoint');
    expect(squadMembers(arena, 0).every((u) => u.rank === 1)).toBe(true);

    // The sim stays paused while the checkpoint screen is up.
    const y = arena.scrollY;
    stepArena(arena, run, 0.05);
    expect(arena.scrollY).toBe(y);

    reachCheckpoint(run, { hullHp: arena.hq.hp, altitude: arena.scrollY });
    run.pendingOffers = [{ kind: 'weapon', id: 'mortar' }];
    claimRewardOffer(run, 0, { replaceSlot: 1 });
    leaveCheckpoint(run);
    applyLoadout(arena, run);
    expect(arena.outcome).toBe('playing');
    expect(arena.nextCheckpointAt).toBeCloseTo(arena.scrollY + CLIMB.checkpointDistance, 5);
    expect(arena.hq.turrets.some((t) => t.padId === 'mortar')).toBe(true);
    // Surviving squads stay on the field across the checkpoint.
    expect(squadMembers(arena, 0).length).toBeGreaterThan(0);
  });

  it('enforces the Repair Pod hull heal cap between checkpoints', () => {
    const run = createRun(12);
    applyUpgradeOffer(run, { kind: 'general', id: 'repair_pod' }, { replaceSlot: 2 });
    run.hullHp = 100;
    const arena = createArenaState(run);
    const repairAb = arena.abilities.find((a) => a.padId === 'repair_pod')!;

    expect(issueArenaCommand(arena, run, { type: 'useAbility', slotIndex: 2 })).toBe(true);
    expect(arena.hq.hp).toBe(155);
    repairAb.charges = 1;
    expect(issueArenaCommand(arena, run, { type: 'useAbility', slotIndex: 2 })).toBe(true);
    expect(arena.hq.hp).toBe(210);
    expect(repairAb.healUsed).toBe(110);

    // Capped, even with a full charge.
    repairAb.charges = 1;
    expect(issueArenaCommand(arena, run, { type: 'useAbility', slotIndex: 2 })).toBe(false);
    expect(arena.hq.hp).toBe(210);
  });

  it('leaves static defenses behind as the climb scrolls past them', () => {
    const run = createRun(21);
    applyUpgradeOffer(run, { kind: 'general', id: 'bunker_turret' }, { replaceSlot: 2 });
    const arena = quiet(createArenaState(run));
    expect(
      issueArenaCommand(arena, run, {
        type: 'useAbility',
        slotIndex: 2,
        x: 16,
        y: arena.map.height - 2,
      }),
    ).toBe(true);
    expect(arena.units.some((u) => u.kind === 'bunker_turret')).toBe(true);
    stepFor(arena, run, 6);
    expect(arena.scrollY).toBeGreaterThan(5);
    expect(arena.units.some((u) => u.kind === 'bunker_turret')).toBe(false);
  });
});

describe('escorting squads', () => {
  it('escort ahead of the hull and replace a lost member after the pad cooldown', () => {
    const run = createRun(10);
    const arena = quiet(createArenaState(run));
    const squad = arena.squads[0]!;
    expect(squad.padId).toBe('trooper');
    const opening = squadMembers(arena, 0).length;
    expect(opening).toBeGreaterThan(0);

    stepFor(arena, run, 3);
    const members = squadMembers(arena, 0);
    for (const u of members) {
      expect(u.y).toBeLessThan(arena.hq.y - arena.hq.halfH);
    }
    // Escort members spread out horizontally across the front of the walker.
    const xs = members.map((u) => u.x).sort((a, b) => a - b);
    expect(xs[xs.length - 1]! - xs[0]!).toBeGreaterThanOrEqual(4);

    squadMembers(arena, 0)[0]!.hp = 0;
    stepArena(arena, run, 0.05);
    expect(squadMembers(arena, 0).length).toBe(opening - 1);
    stepFor(arena, run, squad.respawnCd + 0.2);
    expect(squadMembers(arena, 0).length).toBeGreaterThanOrEqual(opening);
  });

  it('carry out one move command, hold, then return to escort', () => {
    const run = createRun(11);
    const arena = quiet(createArenaState(run));
    arena.crawlSpeed = 0; // keep the order point still for this test
    const goal = { x: 6, y: 20 };
    expect(issueArenaCommand(arena, run, { type: 'orderSquad', slotIndex: 0, ...goal })).toBe(true);
    const members = squadMembers(arena, 0);
    expect(members.every((u) => u.order !== null)).toBe(true);

    stepFor(arena, run, 8);
    expect(members.some((u) => Math.hypot(u.x - goal.x, u.y - goal.y) < 2)).toBe(true);
    stepFor(arena, run, CLIMB.orderHoldSec + 2);
    expect(members.every((u) => u.order === null)).toBe(true);
  });
});

describe('HQ Walker weapons', () => {
  it('aims artillery by itself at the densest pack, uses charges, and respects its arc', () => {
    const run = createRun(15);
    applyUpgradeOffer(run, { kind: 'weapon', id: 'mortar' }, { replaceSlot: 0 }); // front mount
    const arena = quiet(createArenaState(run));
    arena.crawlSpeed = 0;
    const turret = arena.hq.turrets.find((t) => t.padId === 'mortar')!;
    expect(turret.charges).toBe(1);

    // A lone wall, and a pack of three elsewhere: the mortar shells the pack.
    const lone = spawnEnemyUnit(arena, 'barricade', { x: 8, y: 24 });
    const pack = [0, 1, 2].map((i) => spawnEnemyUnit(arena, 'barricade', { x: 23 + i, y: 12 }));
    expect(issueArenaCommand(arena, run, { type: 'fireWeapon', slotIndex: 0 })).toBe(true);
    expect(pack.every((u) => u.hp < u.maxHp)).toBe(true);
    expect(lone.hp).toBe(lone.maxHp);
    // Out of charges.
    expect(issueArenaCommand(arena, run, { type: 'fireWeapon', slotIndex: 0 })).toBe(false);

    // Behind the front mount's arc: nothing to aim at, so it holds its fire.
    for (const u of [lone, ...pack]) u.hp = 0;
    stepArena(arena, run, 0.05);
    spawnEnemyUnit(arena, 'barricade', { x: arena.hq.x - 4.2, y: arena.map.height - 1 });
    turret.charges = 2;
    expect(issueArenaCommand(arena, run, { type: 'fireWeapon', slotIndex: 0 })).toBe(false);
  });

  it('aims the Rail Lance by itself at the toughest enemy and pierces enemies along the beam', () => {
    const run = createRun(16);
    applyUpgradeOffer(run, { kind: 'weapon', id: 'rail_lance' }, { replaceSlot: 0 });
    const arena = quiet(createArenaState(run));
    arena.crawlSpeed = 0;
    const weak = spawnEnemyUnit(arena, 'runner', { x: 10, y: 20 });
    weak.hp = 10;
    const turret = arena.hq.turrets[0]!;
    const sx = arena.hq.x + turret.offsetX;
    const sy = arena.hq.y + turret.offsetY;
    const tough = spawnEnemyUnit(arena, 'barricade', { x: sx + 12, y: sy - 20 });
    // Place a second enemy directly along the beam midpoint between the turret and `tough`.
    const inLine = spawnEnemyUnit(arena, 'barricade', { x: sx + 6, y: sy - 10 });
    inLine.hp = 40;
    expect(issueArenaCommand(arena, run, { type: 'fireWeapon', slotIndex: 0 })).toBe(true);
    expect(tough.hp).toBeLessThan(tough.maxHp);
    expect(inLine.hp).toBe(0);
    expect(weak.hp).toBe(10);
  });

  it('fires auto-turrets at the nearest enemy in their arc', () => {
    const run = createRun(17);
    const arena = quiet(createArenaState(run));
    arena.crawlSpeed = 0;
    const mount = { x: arena.hq.x - 4.2, y: arena.hq.y - 2.35 };
    const near = spawnEnemyUnit(arena, 'barricade', { x: mount.x, y: mount.y - 5 });
    const far = spawnEnemyUnit(arena, 'barricade', { x: mount.x + 3, y: mount.y - 10 });
    // Keep the squad out of it.
    for (const u of squadMembers(arena, 0)) u.hp = 0;
    arena.squads.length = 0;
    stepFor(arena, run, 1);
    expect(near.hp).toBeLessThan(near.maxHp);
    expect(far.hp).toBe(far.maxHp);
  });

  it('lets a nest spawn Runners while it is on screen', () => {
    const run = createRun(19);
    const arena = quiet(createArenaState(run));
    arena.crawlSpeed = 0;
    spawnEnemyUnit(arena, 'nest', { x: 4, y: 8 });
    const runners = (): number => arena.units.filter((u) => u.kind === 'runner').length;
    expect(runners()).toBe(0);
    stepFor(arena, run, UNIT_DEFS.nest.attackCooldown + 0.5);
    expect(runners()).toBeGreaterThan(0);
  });
});

describe('a whole climb (headless)', () => {
  /** Climb until the hull is gone (capped at 8 minutes), optionally firing everything when ready. */
  function climb(seed: number, fireOnReady: boolean): RunState {
    const run = createRun(seed);
    const arena = createArenaState(run);
    const maxSteps = 8 * 60 * 20;
    for (let step = 0; step < maxSteps && run.phase !== 'gameover'; step++) {
      if (fireOnReady) {
        for (const t of arena.hq.turrets) {
          issueArenaCommand(arena, run, { type: 'fireWeapon', slotIndex: t.slotIndex });
        }
        const enemy = arena.units.find((u) => u.side === 'enemy' && u.hp > 0 && u.y > 0);
        for (const ab of arena.abilities) {
          if (ab.charges >= 1 && enemy) {
            issueArenaCommand(arena, run, {
              type: 'useAbility',
              slotIndex: ab.slotIndex,
              x: enemy.x,
              y: enemy.y,
            });
          }
        }
      }
      stepArena(arena, run, 0.05);
      const report = { hullHp: arena.hq.hp, altitude: arena.scrollY };
      if (arena.outcome === 'checkpoint') {
        reachCheckpoint(run, report);
        claimRewardOffer(run, fireOnReady ? 0 : -1);
        leaveCheckpoint(run);
        applyLoadout(arena, run);
      } else if (arena.outcome === 'destroyed') {
        endRun(run, report);
      }
    }
    return run;
  }

  it('ends a passive climb (no input at all) by destroying the hull', () => {
    const run = climb(1, false);
    expect(run.phase).toBe('gameover');
    expect(run.altitude).toBeGreaterThan(0);
  });

  it('gets a fire-on-ready climb past at least one checkpoint', () => {
    const run = climb(2, true);
    expect(run.checkpointsReached).toBeGreaterThanOrEqual(1);
  });

  it('spawns opening units for newly mounted unit pads on applyLoadout and moves ordered squads while firing', () => {
    const run = createRun(42);
    const arena = createArenaState(run);
    applyUpgradeOffer(run, { kind: 'general', id: 'tank' }, { replaceSlot: 2 });
    applyLoadout(arena, run);
    expect(squadMembers(arena, 2).length).toBe(1);

    // Order Troopers to a flank point while an enemy is in range -> squad still advances toward order!
    const troopers = squadMembers(arena, 0);
    const startX = troopers[0]!.x;
    spawnEnemyUnit(arena, 'runner', { x: startX, y: troopers[0]!.y - 2.5 });
    expect(
      issueArenaCommand(arena, run, {
        type: 'orderSquad',
        slotIndex: 0,
        x: startX + 7,
        y: troopers[0]!.y,
      }),
    ).toBe(true);
    for (let i = 0; i < 12; i++) stepArena(arena, run, 0.05);
    expect(troopers[0]!.x).toBeGreaterThan(startX + 0.5);
  });
});
