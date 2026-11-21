import { describe, it, expect } from 'vitest';
import { GameController } from '../../src/core/GameController';
import { LevelData } from '../../src/core/types';

describe('GameController (Deterministic Headless Core)', () => {
  const createSimpleWinLevel = (): LevelData => ({
    id: 1,
    name: 'Simple Win Level',
    board: {
      columns: 2,
      rows: 2,
      cubes: [
        { id: 'c_0_0', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 0 },
        { id: 'c_1_0', color: 'yellow', hp: 1, maxHp: 1, col: 1, row: 0 },
      ],
    },
    queue: {
      columnCount: 2,
      stackDepth: 1,
      columns: [
        { shooters: [{ id: 's_0', color: 'yellow', ammo: 2, maxAmmo: 2 }] },
        { shooters: [] },
      ],
    },
  });

  const createJamLoseLevel = (): LevelData => ({
    id: 2,
    name: 'Slot Jam Level',
    board: {
      columns: 3,
      rows: 3,
      cubes: [
        // Only yellow cubes on board
        { id: 'c_0_0', color: 'yellow', hp: 10, maxHp: 10, col: 0, row: 0 },
      ],
    },
    queue: {
      columnCount: 5,
      stackDepth: 1,
      columns: [
        // 5 non-matching blue shooters!
        { shooters: [{ id: 's_blue_1', color: 'blue', ammo: 5, maxAmmo: 5 }] },
        { shooters: [{ id: 's_blue_2', color: 'blue', ammo: 5, maxAmmo: 5 }] },
        { shooters: [{ id: 's_blue_3', color: 'blue', ammo: 5, maxAmmo: 5 }] },
        { shooters: [{ id: 's_blue_4', color: 'blue', ammo: 5, maxAmmo: 5 }] },
        { shooters: [{ id: 's_blue_5', color: 'blue', ammo: 5, maxAmmo: 5 }] },
      ],
    },
  });

  const createAmmoExhaustionLevel = (): LevelData => ({
    id: 3,
    name: 'Ammo Exhaustion Level',
    board: {
      columns: 2,
      rows: 2,
      cubes: [
        // Needs 5 hits to clear
        { id: 'c_0_0', color: 'yellow', hp: 5, maxHp: 5, col: 0, row: 0 },
      ],
    },
    queue: {
      columnCount: 1,
      stackDepth: 1,
      columns: [
        // Only has 2 ammo!
        { shooters: [{ id: 's_yellow', color: 'yellow', ammo: 2, maxAmmo: 2 }] },
      ],
    },
  });

  it('runs a complete scripted playthrough to LEVEL WIN', () => {
    const controller = new GameController(createSimpleWinLevel(), {
      bulletSpeedTilesPerSec: 60, // Fast bullets for instant testing
      fireRatePerSec: 30,
    });

    expect(controller.getStatus()).toBe('PLAYING');
    expect(controller.getRemainingTargetHp()).toBe(2);

    // Dispatch yellow shooter from queue column 0
    const dispatchResult = controller.dispatchShooter(0);
    expect(dispatchResult.success).toBe(true);
    expect(dispatchResult.events.some((e) => e.type === 'SHOOTER_DISPATCHED')).toBe(true);

    // Advance ticks until victory
    let winEventFound = false;
    for (let t = 0; t < 120; t++) {
      const events = controller.tick(1 / 60);
      if (events.some((e) => e.type === 'LEVEL_WON')) {
        winEventFound = true;
        break;
      }
    }

    expect(winEventFound).toBe(true);
    expect(controller.getStatus()).toBe('WON');
    expect(controller.getRemainingTargetHp()).toBe(0);
    expect(controller.getBoard().isCleared()).toBe(true);
  });

  it('detects and triggers SLOT JAM lose condition when 5 slots fill without matching targets', () => {
    const controller = new GameController(createJamLoseLevel(), {
      bulletSpeedTilesPerSec: 60,
    });

    expect(controller.getStatus()).toBe('PLAYING');

    // Dispatch all 5 blue shooters into slots
    for (let col = 0; col < 5; col++) {
      const res = controller.dispatchShooter(col);
      expect(res.success).toBe(true);
    }

    expect(controller.getSlotTray().isFull()).toBe(true);

    // Advance 1 tick: none can fire at yellow cubes -> SLOT_JAM loss!
    const events = controller.tick(1 / 60);
    expect(controller.getStatus()).toBe('LOST');
    expect(controller.getLossReason()).toBe('SLOT_JAM');
    expect(events.some((e) => e.type === 'LEVEL_LOST' && e.reason === 'SLOT_JAM')).toBe(true);
  });

  it('detects and triggers AMMO EXHAUSTION lose condition when ammo is depleted with cubes remaining', () => {
    const controller = new GameController(createAmmoExhaustionLevel(), {
      bulletSpeedTilesPerSec: 60,
      fireRatePerSec: 30,
      ammoExhaustionLoss: true,
    });

    // Dispatch the only shooter (ammo: 2)
    const res = controller.dispatchShooter(0);
    expect(res.success).toBe(true);

    // Advance ticks until ammo runs out and shooter vacates
    let lossEventFound = false;
    for (let t = 0; t < 120; t++) {
      const events = controller.tick(1 / 60);
      if (events.some((e) => e.type === 'LEVEL_LOST' && e.reason === 'AMMO_EXHAUSTED')) {
        lossEventFound = true;
        break;
      }
    }

    expect(lossEventFound).toBe(true);
    expect(controller.getStatus()).toBe('LOST');
    expect(controller.getLossReason()).toBe('AMMO_EXHAUSTED');
    expect(controller.getRemainingTargetHp()).toBe(3); // 5 - 2 = 3 HP left
  });

  it('unlocks padlocked queue column when a key cube is destroyed', () => {
    const levelWithKey: LevelData = {
      id: 4,
      name: 'Key & Lock Level',
      board: {
        columns: 2,
        rows: 2,
        cubes: [
          { id: 'c_key', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 0, hasKey: true },
        ],
      },
      queue: {
        columnCount: 2,
        stackDepth: 1,
        columns: [
          { shooters: [{ id: 's_yellow', color: 'yellow', ammo: 2, maxAmmo: 2 }] },
          {
            isLocked: true,
            requiredKeys: 1,
            collectedKeys: 0,
            shooters: [{ id: 's_locked', color: 'blue', ammo: 5, maxAmmo: 5 }],
          },
        ],
      },
    };

    const controller = new GameController(levelWithKey, {
      bulletSpeedTilesPerSec: 60,
      fireRatePerSec: 30,
    });

    expect(controller.getQueue().isColumnLocked(1)).toBe(true);
    expect(controller.dispatchShooter(1).success).toBe(false);

    // Dispatch shooter from col 0 to destroy the key cube
    controller.dispatchShooter(0);

    let unlockFound = false;
    for (let t = 0; t < 60; t++) {
      const events = controller.tick(1 / 60);
      if (events.some((e) => e.type === 'COLUMN_UNLOCKED' && e.colIndex === 1)) {
        unlockFound = true;
        break;
      }
    }

    expect(unlockFound).toBe(true);
    expect(controller.getQueue().isColumnLocked(1)).toBe(false);
  });

  it('validates golden replay determinism: identical inputs produce identical event log', () => {
    const runScriptedSimulation = () => {
      const controller = new GameController(createSimpleWinLevel(), {
        bulletSpeedTilesPerSec: 20,
        fireRatePerSec: 10,
      });

      const eventLog: string[] = [];

      // Tick 5 frames
      for (let t = 0; t < 5; t++) {
        const evts = controller.tick(1 / 60);
        eventLog.push(...evts.map((e) => JSON.stringify(e)));
      }

      // Dispatch shooter
      const dispatch = controller.dispatchShooter(0);
      eventLog.push(...dispatch.events.map((e) => JSON.stringify(e)));

      // Tick 40 frames
      for (let t = 0; t < 40; t++) {
        const evts = controller.tick(1 / 60);
        eventLog.push(...evts.map((e) => JSON.stringify(e)));
      }

      return eventLog;
    };

    const run1 = runScriptedSimulation();
    const run2 = runScriptedSimulation();

    expect(run1.length).toBeGreaterThan(0);
    expect(run1).toEqual(run2);
  });

  it('throws when locked queue column has fewer keys available on board than required', () => {
    const impossibleLevel: LevelData = {
      id: 5,
      name: 'Impossible Key Level',
      board: {
        columns: 1,
        rows: 1,
        cubes: [{ id: 'c1', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 0, hasKey: false }],
      },
      queue: {
        columnCount: 1,
        stackDepth: 1,
        columns: [
          {
            isLocked: true,
            requiredKeys: 1,
            shooters: [{ id: 's1', color: 'yellow', ammo: 1, maxAmmo: 1 }],
          },
        ],
      },
    };

    expect(() => new GameController(impossibleLevel)).toThrow(
      /locked queue requires 1 key\(s\), but board only contains 0 key\(s\)/
    );
  });
});
