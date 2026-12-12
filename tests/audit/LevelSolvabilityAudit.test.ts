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
async function solveLevel(level: LevelConfig): Promise<SimulationResult> {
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
    matchedCols: Set<number>;
    stateKey: string;
    vacantSlots: number;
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
          const exposedColors = new Set(controller.getBoard().getExposedCubes().map((c) => c.color));
          const trayColorCounts = new Map<string, number>();
          for (const slot of controller.getSlotTray().getOccupiedSlots()) {
            if (slot.shooter) {
              trayColorCounts.set(slot.shooter.color, (trayColorCounts.get(slot.shooter.color) ?? 0) + 1);
            }
          }
          const matchedCols = new Set<number>();
          for (const c of availableCols) {
            const head = controller.getQueue().peekHead(c);
            if (head && (exposedColors.has(head.color) || (trayColorCounts.get(head.color) ?? 0) >= 2)) {
              matchedCols.add(c);
            }
          }
          const stateKey = `${controller.getRemainingTargetUnits()}|${controller
            .getBoard()
            .getExposedCubes()
            .map((c) => `${c.id}:${c.hp}`)
            .join(',')}|${controller
              .getQueue()
              .getAllColumns()
              .map((col) => `${col.isLocked ? 'L' : ''}${col.shooters.length}`)
              .join(',')}|${controller
                .getSlotTray()
                .getOccupiedSlots()
                .map((s) => `${s.shooter?.color}:${s.shooter?.ammo}`)
                .sort()
                .join(',')}`;
          const vacantSlots = controller
            .getSlotTray()
            .getAllSlots()
            .filter((s) => s.shooter === null).length;
          return {
            status: controller.getStatus(),
            score: scoreSys.getScore(),
            stars: 0,
            ticks: controller.getTotalTicks(),
            remainingHp: controller.getRemainingTargetUnits(),
            lossReason: controller.getLossReason() ?? undefined,
            canDispatchMore: availableCols.length > 0,
            availableCols,
            matchedCols,
            stateKey,
            vacantSlots,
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
      matchedCols: new Set<number>(),
      stateKey: '',
      vacantSlots: 0,
    };
  }

  // Beam search over accessible queue dispatches (avoids greedy local traps on large levels)
  interface BeamNode {
    dispatches: number[];
    remainingHp: number;
    matchedExposed: number;
    vacantSlots: number;
  }

  let beam: BeamNode[] = [{ dispatches: [], remainingHp: Infinity, matchedExposed: 0, vacantSlots: 5 }];
  const visited = new Set<string>();

  let bestResult: SimulationResult = {
    won: false,
    finalScore: 0,
    stars: 0,
    totalTicks: 0,
    dispatches: [],
  };

  const BEAM_WIDTH = 14;
  const MAX_DEPTH = 45;
  const seenStates = new Set<string>();

  for (let depth = 0; depth < MAX_DEPTH && beam.length > 0; depth++) {
    await new Promise<void>((resolve) => setImmediate(resolve));
    const nextBeam: BeamNode[] = [];
    for (const node of beam) {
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
        if (sim.stateKey && seenStates.has(sim.stateKey)) continue;
        if (sim.stateKey) seenStates.add(sim.stateKey);
        for (const nextCol of sim.availableCols) {
          const nextSeq = [...node.dispatches, nextCol];
          const key = nextSeq.join(',');
          if (!visited.has(key)) {
            visited.add(key);
            const isMatch = sim.matchedCols.has(nextCol) ? 1 : 0;
            nextBeam.push({
              dispatches: nextSeq,
              remainingHp: sim.remainingHp,
              matchedExposed: isMatch,
              vacantSlots: sim.vacantSlots,
            });
          }
        }
      }
    }
    nextBeam.sort(
      (a, b) =>
        a.remainingHp - a.matchedExposed * 5 - a.vacantSlots * 12 -
        (b.remainingHp - b.matchedExposed * 5 - b.vacantSlots * 12)
    );
    beam = nextBeam.slice(0, BEAM_WIDTH);
  }

  return bestResult;
}

describe('Quality-Assurance Audit: 10-Level Solvability & Mechanics', () => {
  for (const level of PLAYABLE_LEVELS) {
    it(`Level ${level.id} (${level.name}): genuinely reaches WON state with 3-star capability`, async () => {
      const result = await solveLevel(level);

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
