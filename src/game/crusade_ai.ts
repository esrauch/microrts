/**
 * Real Tactical Iron Directorate AI Commander (and Mission 5 Void Nest Spawner).
 * Pure headless TypeScript — harvests Scrap from enemy-owned Scrap Nodes,
 * trains balanced counter-squads, recaptures undefended nodes, defends raided
 * structures, and escalates T1 -> T3 over mission time.
 */
import { makeEnemyUnit } from './crusade_content';
import type {
  CrusadeMissionIndex,
  CrusadePos,
  CrusadeRunState,
  CrusadeUnit,
  DirectorateAiState,
  EnemyUnitKind,
} from './crusade_types';

function dist(a: CrusadePos, b: CrusadePos): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function createDirectorateAiState(
  missionIndex: CrusadeMissionIndex,
  aiEnabled: boolean,
  tier: number,
): DirectorateAiState {
  return {
    enabled: aiEnabled,
    scrap: aiEnabled ? 55 + tier * 20 + (missionIndex >= 2 ? 25 : 0) : 0,
    techTier: missionIndex >= 3 ? 2 : 1,
    produceTimer: 12,
    attackWaveTimer: missionIndex === 2 ? 24 : 34,
    recaptureTimer: 22,
    defenseAlertTimer: 0,
    defenseAlertPos: null,
    nestSpawnTimer: 16,
  };
}

export function notifyDirectorateUnderAttack(run: CrusadeRunState, pos: CrusadePos): void {
  if (!run.ai.enabled) return;
  run.ai.defenseAlertTimer = 6.0;
  run.ai.defenseAlertPos = { x: pos.x, y: pos.y };
}

function getEnemyProductionStructures(run: CrusadeRunState): CrusadeUnit[] {
  return run.units.filter(
    (u) =>
      u.team === 'enemy' &&
      u.hp > 0 &&
      (u.kind === 'fortress_hq' || u.kind === 'staging_base' || u.kind === 'outpost_hq'),
  );
}

export function stepDirectorateAi(run: CrusadeRunState, dt: number): void {
  const ai = run.ai;

  // Mission 5 (or any map with Void Brood Nests): periodic Void Brood spawns!
  const nests = run.units.filter((u) => u.team === 'enemy' && u.hp > 0 && u.kind === 'void_nest');
  if (nests.length > 0) {
    ai.nestSpawnTimer -= dt;
    if (ai.nestSpawnTimer <= 0) {
      ai.nestSpawnTimer = Math.max(11, 18 - run.tier * 1.5);
      const broodCount = run.units.filter((u) => u.kind === 'void_brood' && u.hp > 0).length;
      if (broodCount < 8) {
        for (const nest of nests) {
          const b = makeEnemyUnit(
            run.nextId++,
            'void_brood',
            {
              x: nest.pos.x + (nest.pos.x < run.map.width * 0.5 ? 1.8 : -1.8),
              y: nest.pos.y + 1.5,
            },
            run.tier,
          );
          b.attackMoveTarget = { x: run.campPos.x, y: run.campPos.y };
          run.units.push(b);
        }
      }
    }
  }

  if (!ai.enabled) return;

  // Cryo-Coolant Freeze locks down Directorate AI production and orders!
  if (run.worldCycle?.kind === 'cryo_freeze' && run.worldCycle.phase === 'freeze') {
    return;
  }

  const prodStructs = getEnemyProductionStructures(run);
  if (prodStructs.length === 0) return;

  // 1. Harvest Scrap from enemy-owned Scrap Nodes + base Citadel income
  let nodeIncome = 0;
  for (const n of run.scrapNodes) {
    if (n.owner === 'enemy') nodeIncome += n.incomePerSec;
  }
  const baseIncome = 4.5 + run.tier * 1.4 + (run.missionIndex >= 2 ? 1.5 : 0);
  ai.scrap = Math.min(450, ai.scrap + (baseIncome + nodeIncome) * dt);

  // 2. Tech Tier Escalation (T1 -> T2 -> T3)
  const t2Time = Math.max(45, 95 - run.tier * 12);
  const t3Time = Math.max(110, 200 - run.tier * 20);
  if (run.missionTime >= t3Time && ai.techTier < 3) {
    ai.techTier = 3;
  } else if (run.missionTime >= t2Time && ai.techTier < 2) {
    ai.techTier = 2;
  }

  // 3. Produce Balanced Counter-Squads from alive Directorate HQs / Staging Bases
  ai.produceTimer -= dt;
  const mobileEnemies = run.units.filter((u) => u.team === 'enemy' && u.hp > 0 && !u.isStructure);
  const maxMobileAi = 14 + run.tier * 3 + (run.missionIndex >= 2 ? 3 : 0);
  if (ai.produceTimer <= 0 && mobileEnemies.length < maxMobileAi) {
    ai.produceTimer = Math.max(6.5, 11.5 - run.tier * 1.0);
    const spawner = prodStructs[Math.floor(run.missionTime * 7) % prodStructs.length];
    if (spawner) {
      // Counter player composition: if player has cloaked Kommando/units, ensure a Recon Drone;
      // if T3 & rich, build a Siege Walker; if T2, mix Shield Wardens + Troopers.
      const playerHasCloak = run.units.some((u) => u.team === 'player' && u.hp > 0 && u.cloaked);
      const aiDrones = mobileEnemies.filter((u) => u.kind === 'recon_drone').length;
      const aiWalkers = mobileEnemies.filter((u) => u.kind === 'siege_walker').length;

      let toTrain: EnemyUnitKind = 'tin_trooper';
      let cost = 35;
      if (ai.techTier >= 3 && ai.scrap >= 115 && aiWalkers < 3) {
        toTrain = 'siege_walker';
        cost = 115;
      } else if (playerHasCloak && ai.techTier >= 2 && aiDrones < 2 && ai.scrap >= 55) {
        toTrain = 'recon_drone';
        cost = 55;
      } else if (ai.techTier >= 2 && ai.scrap >= 65 && mobileEnemies.length % 2 === 0) {
        toTrain = 'shield_warden';
        cost = 65;
      }

      if (ai.scrap >= cost) {
        ai.scrap -= cost;
        const jitterX = ((run.nextId % 5) - 2) * 0.9;
        const unit = makeEnemyUnit(
          run.nextId++,
          toTrain,
          { x: spawner.pos.x + jitterX, y: Math.min(run.map.height - 3, spawner.pos.y + 2.4) },
          run.tier,
        );
        run.units.push(unit);
      }
    }
  }

  // 4. Base Defense Recall — pull nearby idle/roaming squads when Directorate structures are raided!
  if (ai.defenseAlertTimer > 0 && ai.defenseAlertPos) {
    ai.defenseAlertTimer = Math.max(0, ai.defenseAlertTimer - dt);
    const alertPos = ai.defenseAlertPos;
    let recalled = 0;
    for (const u of mobileEnemies) {
      if (recalled >= 5) break;
      if (u.patrolA) continue;
      if (dist(u.pos, alertPos) <= 18 && dist(u.pos, alertPos) > 4) {
        u.attackMoveTarget = { x: alertPos.x, y: alertPos.y };
        recalled++;
      }
    }
  }

  // 5. Recapture Undefended Player or Neutral Scrap Nodes (or Celestial Lock Shrines!)
  ai.recaptureTimer -= dt;
  if (ai.recaptureTimer <= 0) {
    ai.recaptureTimer = Math.max(15, 24 - run.tier * 2);
    const targetShrine = run.lockShrines.find((s) => s.owner === 'player');
    const targetNode = run.scrapNodes
      .filter((n) => n.owner !== 'enemy')
      .sort((a, b) => a.pos.y - b.pos.y)[0]; // prefer northernmost contested node
    const recapturePos = targetShrine ? targetShrine.pos : targetNode?.pos;
    if (recapturePos) {
      const idleSquad = mobileEnemies
        .filter((u) => !u.patrolA && !u.attackMoveTarget && dist(u.pos, recapturePos) < 40)
        .slice(0, 3);
      for (const u of idleSquad) {
        u.attackMoveTarget = { x: recapturePos.x, y: recapturePos.y };
      }
    }
  }

  // 6. Coordinated Attack Waves toward Duel Front, Player's furthest Outpost, or War-Camp HQ!
  ai.attackWaveTimer -= dt;
  if (ai.attackWaveTimer <= 0) {
    const quirkAggro = run.heroCandidate?.quirk.aggroBonus ?? 0;
    ai.attackWaveTimer = Math.max(18, 32 - run.tier * 3 - quirkAggro * 1.5);
    let attackGoal = run.campPos;
    if (run.duel) {
      const p = run.duel.progress;
      attackGoal = {
        x: run.duel.startPos.x + (run.duel.endPos.x - run.duel.startPos.x) * p,
        y: run.duel.startPos.y + (run.duel.endPos.y - run.duel.startPos.y) * p,
      };
    } else {
      const capturedOutpost = [...run.outposts].reverse().find((o) => o.captured);
      if (capturedOutpost) attackGoal = capturedOutpost.pos;
    }

    const ready = mobileEnemies.filter((u) => !u.patrolA && !u.attackMoveTarget);
    if (ready.length >= 2) {
      const waveSize = Math.min(ready.length, 4 + run.tier);
      for (let i = 0; i < waveSize; i++) {
        const u = ready[i];
        if (u) u.attackMoveTarget = { x: attackGoal.x, y: attackGoal.y };
      }
    }
  }
}
