import { describe, it, expect } from 'vitest';
import { GameController } from '../../src/core/GameController';
import { ScoreSystem } from '../../src/core/ScoreSystem';
import { PLAYABLE_LEVELS, LevelConfig } from '../../src/levels/levelData';

interface SimulationResult {
  won: boolean;
  finalScore: number;
  stars: number;
  totalTicks: number;
  dispatches: number[];
  lossReason?: string;
}

/**
 * Deterministic Level Solver using bounded search over accessible queue dispatches.
 */
function solveLevel(level: LevelConfig): SimulationResult {
  // We explore dispatch sequences using BFS/heuristic search
  interface SearchNode {
    dispatches: number[];
    remainingHp: number;
  }

  // Helper to simulate a given dispatch sequence
  function simulateSequence(dispatches: number[]): {
    status: string;
    score: number;
    stars: number;
    ticks: number;
    remainingHp: number;
    lossReason?: string | undefined;
    canDispatchMore: boolean;
    availableCols: number[];
  } {
    const controller = new GameController(level);
    const scoreSys = new ScoreSystem();

    let dispatchIdx = 0;
    // Budget in simulation ticks (60 ticks/sec). The measured fire rate is 5 shots/sec,
    // so a level that needs N shots requires roughly 12*N ticks plus bullet travel time.
    const MAX_TICKS = 6000;

    while (controller.getStatus() === 'PLAYING' && controller.getTotalTicks() < MAX_TICKS) {
      // If we have dispatches queued, try to dispatch when slot is free
      while (
        dispatchIdx < dispatches.length &&
        controller.getSlotTray().hasVacantSlot() &&
        controller.getQueue().canDispatch(dispatches[dispatchIdx])
      ) {
        const col = dispatches[dispatchIdx];
        const res = controller.dispatchShooter(col);
        if (res.success) {
          dispatchIdx++;
        } else {
          break;
        }
      }

      // If all planned dispatches done and slot has vacancy, we pause to let caller choose next
      if (dispatchIdx >= dispatches.length && controller.getSlotTray().hasVacantSlot()) {
        // Collect available dispatchable columns
        const availableCols: number[] = [];
        for (let c = 0; c < controller.getQueue().columnCount; c++) {
          if (controller.getQueue().canDispatch(c)) {
            availableCols.push(c);
          }
        }

        // Check if current tray shooters can clear more without needing immediate dispatch
        let hasActiveMatchingShooter = false;
        for (const slot of controller.getSlotTray().getOccupiedSlots()) {
          const target = controller.getBoard().selectTarget(
            slot.shooter!.color,
            slot.slotIndex,
            controller.getSlotTray().capacity
          );
          if (target) {
            hasActiveMatchingShooter = true;
            break;
          }
        }

        // If no active shooters are firing, we MUST make a choice now
        if (!hasActiveMatchingShooter && controller.getBulletSystem().getActiveBullets().length === 0) {
          return {
            status: controller.getStatus(),
            score: scoreSys.getScore(),
            stars: 0,
            ticks: controller.getTotalTicks(),
            remainingHp: controller.getRemainingTargetUnits(),
            lossReason: controller.getLossReason() ?? undefined,
            canDispatchMore: availableCols.length > 0,
            availableCols,
          };
        }
      }

      const events = controller.tick();
      for (const evt of events) {
        if (evt.type === 'CUBE_DESTROYED') {
          scoreSys.onCubeDestroyed(evt.tick, false);
        } else if (evt.type === 'CUBE_DAMAGED') {
          scoreSys.onCubeDamaged(evt.damage, evt.tick);
        } else if (evt.type === 'LEVEL_WON') {
          let remAmmo = 0;
          for (const col of controller.getQueue().getAllColumns()) {
            for (const s of col.shooters) remAmmo += s.ammo;
          }
          for (const s of controller.getSlotTray().getOccupiedSlots()) {
            remAmmo += s.shooter?.ammo ?? 0;
          }
          scoreSys.calculateCompletionBonus(evt.totalTicks, remAmmo);
        }
      }
    }

    const finalScore = scoreSys.getScore();
    const stars = scoreSys.calculateStars(level.targetScoreTwoStars, level.targetScoreThreeStars);

    return {
      status: controller.getStatus(),
      score: finalScore,
      stars,
      ticks: controller.getTotalTicks(),
      remainingHp: controller.getRemainingTargetUnits(),
      lossReason: controller.getLossReason() ?? undefined,
      canDispatchMore: false,
      availableCols: [],
    };
  }

  // Greedy Best-First Search (prioritizes lowest remaining HP)
  const queue: SearchNode[] = [{ dispatches: [], remainingHp: Infinity }];
  const visited = new Set<string>();

  let bestResult: SimulationResult = {
    won: false,
    finalScore: 0,
    stars: 0,
    totalTicks: 0,
    dispatches: [],
  };

  let iterations = 0;
  const MAX_ITERATIONS = 500;

  while (queue.length > 0 && iterations++ < MAX_ITERATIONS) {
    queue.sort((a, b) => a.remainingHp - b.remainingHp);
    const node = queue.shift()!;
    const sim = simulateSequence(node.dispatches);

    if (sim.status === 'WON') {
      return {
        won: true,
        finalScore: sim.score,
        stars: sim.stars,
        totalTicks: sim.ticks,
        dispatches: node.dispatches,
      };
    }

    if (sim.canDispatchMore) {
      // Sort candidates by preference: matching currently exposed cubes first
      const simController = new GameController(level);
      let dIdx = 0;
      while (dIdx < node.dispatches.length && simController.getSlotTray().hasVacantSlot()) {
        simController.dispatchShooter(node.dispatches[dIdx++]);
      }
      const exposedColors = new Set(simController.getBoard().getExposedCubes().map((c) => c.color));

      const rankedCols = [...sim.availableCols].sort((a, b) => {
        const headA = simController.getQueue().peekHead(a);
        const headB = simController.getQueue().peekHead(b);
        const matchA = headA && exposedColors.has(headA.color) ? 1 : 0;
        const matchB = headB && exposedColors.has(headB.color) ? 1 : 0;
        return matchB - matchA;
      });

      for (let i = rankedCols.length - 1; i >= 0; i--) {
        const nextCol = rankedCols[i];
        const nextSeq = [...node.dispatches, nextCol];
        const key = nextSeq.join(',');
        if (!visited.has(key)) {
          visited.add(key);
          const head = simController.getQueue().peekHead(nextCol);
          const matchesExposed = head && exposedColors.has(head.color) ? 0 : 1;
          queue.push({ dispatches: nextSeq, remainingHp: sim.remainingHp * 2 + matchesExposed });
        }
      }
    }
  }

  return bestResult;
}

describe('Quality-Assurance Audit: 10-Level Solvability & Mechanics', () => {
  for (const level of PLAYABLE_LEVELS) {
    it(`Level ${level.id} (${level.name}): genuinely reaches WON state with 3-star capability`, () => {
      const result = solveLevel(level);

      console.log(
        `[AUDIT Level ${level.id} - ${level.name}]: won=${result.won}, score=${result.finalScore}, stars=${result.stars}, ticks=${result.totalTicks}, dispatches=[${result.dispatches.join(', ')}]`
      );

      expect(result.won, `Level ${level.id} (${level.name}) was not solved!`).toBe(true);
      expect(result.finalScore, `Level ${level.id} score was 0`).toBeGreaterThan(0);
      expect(
        result.finalScore,
        `Level ${level.id} did not reach 3-star threshold (${level.targetScoreThreeStars}): got ${result.finalScore}`
      ).toBeGreaterThanOrEqual(level.targetScoreThreeStars);
      expect(result.stars).toBe(3);
    });
  }
});
