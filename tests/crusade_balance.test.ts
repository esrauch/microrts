import { describe, expect, it } from 'vitest';
import {
  buildOnBasePad,
  castHeroAbility,
  commandSelectionMove,
  createCrusadeRun,
  deployCampaignMission,
  getCrusadeHero,
  getWarCampHq,
  queueUnitTraining,
  selectSquadGroup,
  startHqTierUpgrade,
  stepCrusade,
} from '../src/game/crusade_sim';

describe('Space Orc Crusade — Tactical AI & Consequence Balance QA', () => {
  it('Iron Directorate AI harvests Scrap, escalates tech, produces squads & pushes passive players', () => {
    const run = createCrusadeRun(5555);
    deployCampaignMission(run, 4); // M05: Hold da Scrap-Fort (active siege AI)

    const hq = getWarCampHq(run)!;
    const startHqHp = hq.hp;
    const startAiScrap = run.ai.scrap;
    let aiProducedOrEscalated = false;

    // Simulate 140s with ZERO player commands (passive player)
    for (let i = 0; i < 2800; i++) {
      stepCrusade(run, 0.05);
      if (run.ai.techTier >= 2 || run.ai.scrap > startAiScrap + 30) {
        aiProducedOrEscalated = true;
      }
      if (run.phase !== 'playing') break;
    }

    // Active AI must escalate/produce and apply real pressure (either damaging HQ/Hero or capturing nodes)!
    expect(aiProducedOrEscalated).toBe(true);
    const nodeLostOrDamaged =
      run.phase === 'defeat' ||
      hq.hp < startHqHp ||
      run.scrapNodes.some((n) => n.owner === 'enemy') ||
      run.heroRezTimer > 0;
    expect(nodeLostOrDamaged).toBe(true);
  });

  it('active macro + node capture + Hero ability bot clears Mission 1 reliably', () => {
    const run = createCrusadeRun(7777);
    deployCampaignMission(run, 0);

    // Simple bounded RTS bot: build Totem, queue Choppas/Shootas, push north using Raider abilities
    for (let tick = 0; tick < 3600; tick++) {
      if (run.phase !== 'playing') break;

      if (tick % 40 === 0) {
        // Macro: build a Waaagh! Totem on first open pad, upgrade HQ if affordable, train Boyz
        const emptyPad = run.basePads.find((p) => p.team === 'player' && p.kind === 'empty');
        if (emptyPad && run.scrap >= 55) {
          buildOnBasePad(run, emptyPad.id, 'waaagh_totem');
        }
        if (run.hqTier === 1 && run.scrap >= 110 && run.fury >= 45) {
          startHqTierUpgrade(run);
        }
        queueUnitTraining(run, tick % 80 === 0 ? 'shoota' : 'choppa');
      }

      if (tick % 25 === 0) {
        selectSquadGroup(run, 'all');
        const hero = getCrusadeHero(run);
        // Prioritize capturing neutral scrap nodes early, then push north toward Citadel!
        const nextNode = run.scrapNodes.find((n) => n.owner !== 'player' && n.pos.y > 25);
        const targetEnemy = run.units
          .filter((u) => u.team === 'enemy' && u.hp > 0)
          .sort((a, b) => b.pos.y - a.pos.y)[0]; // southernmost alive enemy first!
        const goal = nextNode ? nextNode.pos : (targetEnemy?.pos ?? { x: 21, y: 7 });
        commandSelectionMove(run, goal, true);

        if (hero && targetEnemy) {
          const d = Math.hypot(hero.pos.x - targetEnemy.pos.x, hero.pos.y - targetEnemy.pos.y);
          if (d <= 3.2) {
            castHeroAbility(run, 0, targetEnemy.pos);
          }
          if (d <= 8) {
            castHeroAbility(run, 1);
            castHeroAbility(run, 2, targetEnemy.pos); // Drop-Pod Boyz when Fury >= 20
            castHeroAbility(run, 4, targetEnemy.pos); // Rok-Drop when Fury >= 40
          }
        }
      }

      stepCrusade(run, 0.05);
    }

    // Active bot must clear Mission 1 cleanly into Victory!
    expect(run.phase).toBe('victory');
    expect(run.kills).toBeGreaterThanOrEqual(8);
  });
});
