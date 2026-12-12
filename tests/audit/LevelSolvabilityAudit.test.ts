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
  // Helper to simulate a given dispatch sequence
  function simulateSequence(dispatches: number[], computeScore = false): {
    status: string;
    score: number;
    stars: number;
    ticks: number;
    remainingHp: number;
    lossReason?: string | undefined;
    canDispatchMore: boolean;
    availableCols: number[];
    vacantSlots: number;
    stateKey: string;
  } {
    const controller = new GameController(level);
    const scoreSys = computeScore ? new ScoreSystem() : null;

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
          const qKey = controller
            .getQueue()
            .getAllColumns()
            .map((col) => `${col.isLocked ? 'L' : ''}${col.shooters.length}`)
            .join(',');
          const tKey = controller
            .getSlotTray()
            .getOccupiedSlots()
            .map((sl) => `${sl.shooter!.color}:${sl.shooter!.ammo}`)
            .sort()
            .join('|');
          const remainingHp = controller.getRemainingTargetUnits();
          const vacantSlots =
            controller.getSlotTray().capacity - controller.getSlotTray().getOccupiedSlots().length;
          return {
            status: controller.getStatus(),
            score: scoreSys ? scoreSys.getScore() : 0,
            stars: 0,
            ticks: controller.getTotalTicks(),
            remainingHp,
            lossReason: controller.getLossReason() ?? undefined,
            canDispatchMore: availableCols.length > 0,
            availableCols,
            vacantSlots,
            stateKey: `${remainingHp}|${qKey}|${tKey}`,
          };
        }
      }

      const events = controller.tick();
      if (scoreSys) {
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
    }

    const finalScore = scoreSys ? scoreSys.getScore() : 0;
    const stars = scoreSys
      ? scoreSys.calculateStars(level.targetScoreTwoStars, level.targetScoreThreeStars)
      : 0;

    return {
      status: controller.getStatus(),
      score: finalScore,
      stars,
      ticks: controller.getTotalTicks(),
      remainingHp: controller.getRemainingTargetUnits(),
      lossReason: controller.getLossReason() ?? undefined,
      canDispatchMore: false,
      availableCols: [],
      vacantSlots: 0,
      stateKey: '',
    };
  }

  // Fast greedy rollouts first (solves most levels in <100ms without full beam expansion)
  const totalShooters = level.queue.columns.reduce((sum, col) => sum + col.shooters.length, 0);
  const greedyRollout = (mode: 'deep' | 'shallow' | 'first' | 'last' | 'same-col' | 'round-robin' | 'most-exposed'): SimulationResult | null => {
    const controller = new GameController(level);
    const scoreSys = new ScoreSystem();
    const greedySeq: number[] = [];
    const MAX_TICKS = 6000;

    while (controller.getStatus() === 'PLAYING' && controller.getTotalTicks() < MAX_TICKS) {
      if (controller.getSlotTray().hasVacantSlot()) {
        let hasActiveMatchingShooter = false;
        for (const slot of controller.getSlotTray().getOccupiedSlots()) {
          if (
            controller
              .getBoard()
              .selectTarget(slot.shooter!.color, slot.slotIndex, controller.getSlotTray().capacity)
          ) {
            hasActiveMatchingShooter = true;
            break;
          }
        }
        if (!hasActiveMatchingShooter && controller.getBulletSystem().getActiveBullets().length === 0) {
          const exposedCounts = new Map<string, number>();
          for (const c of controller.getBoard().getExposedCubes()) {
            exposedCounts.set(c.color, (exposedCounts.get(c.color) ?? 0) + 1);
          }
          const colCount = controller.getQueue().columnCount;
          const lastCol =
            greedySeq.length > 0
              ? greedySeq[greedySeq.length - 1]
              : mode === 'same-col'
                ? Math.floor(colCount / 2)
                : 0;
          let bestCol = -1;
          let bestScore = -Infinity;
          for (let c = 0; c < colCount; c++) {
            if (!controller.getQueue().canDispatch(c)) continue;
            const head = controller.getQueue().peekHead(c);
            const exposedCount = head ? (exposedCounts.get(head.color) ?? 0) : 0;
            const match = mode === 'most-exposed' ? exposedCount * 20 : exposedCount > 0 ? 100 : 0;
            const len = controller.getQueue().getColumn(c).shooters.length;
            const tie =
              mode === 'deep'
                ? len
                : mode === 'shallow'
                  ? -len
                  : mode === 'last'
                    ? c
                    : mode === 'same-col'
                      ? c === lastCol
                        ? 150
                        : -c
                      : mode === 'round-robin'
                        ? -((c - lastCol - 1 + colCount) % colCount)
                        : mode === 'most-exposed'
                          ? len
                          : -c;
            const score = match + tie;
            if (score > bestScore) {
              bestScore = score;
              bestCol = c;
            }
          }
          if (bestCol !== -1 && controller.dispatchShooter(bestCol).success) {
            greedySeq.push(bestCol);
            continue;
          }
        }
      }

      const events = controller.tick();
      for (const evt of events) {
        if (evt.type === 'CUBE_DESTROYED') scoreSys.onCubeDestroyed(evt.tick, false);
        else if (evt.type === 'CUBE_DAMAGED') scoreSys.onCubeDamaged(evt.damage, evt.tick);
        else if (evt.type === 'LEVEL_WON') {
          let remAmmo = 0;
          for (const col of controller.getQueue().getAllColumns()) for (const s of col.shooters) remAmmo += s.ammo;
          for (const s of controller.getSlotTray().getOccupiedSlots()) remAmmo += s.shooter?.ammo ?? 0;
          scoreSys.calculateCompletionBonus(evt.totalTicks, remAmmo);
        }
      }
    }

    if (controller.getStatus() === 'WON') {
      const finalScore = scoreSys.getScore();
      return {
        won: true,
        finalScore,
        stars: scoreSys.calculateStars(level.targetScoreTwoStars, level.targetScoreThreeStars),
        totalTicks: controller.getTotalTicks(),
        dispatches: greedySeq,
      };
    }
    return null;
  };

  for (const mode of ['most-exposed', 'deep', 'shallow', 'first', 'last', 'same-col', 'round-robin'] as const) {
    const greedyWin = greedyRollout(mode);
    if (greedyWin) return greedyWin;
  }

  // State-deduplicated Beam Search fallback
  interface BeamNode {
    dispatches: number[];
    priority: number;
    simResult?: ReturnType<typeof simulateSequence>;
  }

  const BEAM_WIDTH = 4;
  let beam: BeamNode[] = [{ dispatches: [], priority: Infinity }];
  const expandedStates = new Set<string>();

  for (let depth = 0; depth <= totalShooters + 2 && beam.length > 0; depth++) {
    const candidates: BeamNode[] = [];
    const candidateStates = new Set<string>();

    for (const node of beam) {
      const sim = node.simResult ?? simulateSequence(node.dispatches);
      if (sim.status === 'WON') {
        const scored = simulateSequence(node.dispatches, true);
        return {
          won: true,
          finalScore: scored.score,
          stars: scored.stars,
          totalTicks: scored.ticks,
          dispatches: node.dispatches,
        };
      }

      if (sim.canDispatchMore && !expandedStates.has(sim.stateKey)) {
        expandedStates.add(sim.stateKey);
        for (const nextCol of sim.availableCols) {
          const nextSeq = [...node.dispatches, nextCol];
          const nextSim = simulateSequence(nextSeq);
          if (nextSim.status === 'WON') {
            const scored = simulateSequence(nextSeq, true);
            return {
              won: true,
              finalScore: scored.score,
              stars: scored.stars,
              totalTicks: scored.ticks,
              dispatches: nextSeq,
            };
          }
          if (
            nextSim.status === 'PLAYING' &&
            nextSim.canDispatchMore &&
            !expandedStates.has(nextSim.stateKey) &&
            !candidateStates.has(nextSim.stateKey)
          ) {
            candidateStates.add(nextSim.stateKey);
            candidates.push({
              dispatches: nextSeq,
              priority: nextSim.remainingHp - nextSim.vacantSlots * 40,
              simResult: nextSim,
            });
          }
        }
      }
    }

    candidates.sort((a, b) => a.priority - b.priority);
    beam = candidates.slice(0, BEAM_WIDTH);
  }

  return {
    won: false,
    finalScore: 0,
    stars: 0,
    totalTicks: 0,
    dispatches: [],
  };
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
