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
        // 5 non-matching blue shooters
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
        // Only has 2 ammo
        { shooters: [{ id: 's_yellow', color: 'yellow', ammo: 2, maxAmmo: 2 }] },
      ],
    },
  });

  it('runs a pure fixed-step tick loop: N calls = N ticks strictly independent of timing (F2)', () => {
    const controller = new GameController(createSimpleWinLevel());
    expect(controller.getTotalTicks()).toBe(0);

    // Call tick() exactly 50 times
    for (let i = 0; i < 50; i++) {
      controller.tick();
    }
    expect(controller.getTotalTicks()).toBe(50);

    // Call tick() another 25 times
    for (let i = 0; i < 25; i++) {
      controller.tick();
    }
    expect(controller.getTotalTicks()).toBe(75);
  });

  it('runs a complete scripted playthrough to LEVEL WIN', () => {
    const controller = new GameController(createSimpleWinLevel(), {
      bulletSpeedTilesPerSec: 60, // Fast bullets for instant testing
      fireRatePerSec: 30,
    });

    expect(controller.getStatus()).toBe('PLAYING');
    expect(controller.getRemainingTargetUnits()).toBe(2);

    // Dispatch yellow shooter from queue column 0
    const dispatchResult = controller.dispatchShooter(0);
    expect(dispatchResult.success).toBe(true);
    expect(dispatchResult.events.some((e) => e.type === 'SHOOTER_DISPATCHED')).toBe(true);

    // Advance ticks until victory
    let winEventFound = false;
    for (let t = 0; t < 120; t++) {
      const events = controller.tick();
      if (events.some((e) => e.type === 'LEVEL_WON')) {
        winEventFound = true;
        break;
      }
    }

    expect(winEventFound).toBe(true);
    expect(controller.getStatus()).toBe('WON');
    expect(controller.getRemainingTargetUnits()).toBe(0);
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

    // Advance 1 tick: none can fire at yellow cubes -> SLOT_JAM loss
    const events = controller.tick();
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
      const events = controller.tick();
      if (events.some((e) => e.type === 'LEVEL_LOST' && e.reason === 'AMMO_EXHAUSTED')) {
        lossEventFound = true;
        break;
      }
    }

    expect(lossEventFound).toBe(true);
    expect(controller.getStatus()).toBe('LOST');
    expect(controller.getLossReason()).toBe('AMMO_EXHAUSTED');
    expect(controller.getRemainingTargetUnits()).toBe(3); // 5 - 2 = 3 HP left
  });

  it('supports counterSemantics configuration flag: total-hp vs remaining-cells', () => {
    const multiHpLevel: LevelData = {
      id: 10,
      name: 'Multi-HP Level',
      board: {
        columns: 2,
        rows: 1,
        cubes: [
          { id: 'c1', color: 'yellow', hp: 20, maxHp: 20, col: 0, row: 0 },
          { id: 'c2', color: 'yellow', hp: 5, maxHp: 5, col: 1, row: 0 },
        ],
      },
      queue: {
        columnCount: 1,
        stackDepth: 1,
        columns: [{ shooters: [{ id: 's1', color: 'yellow', ammo: 25, maxAmmo: 25 }] }],
      },
    };

    // total-hp semantics (default)
    const ctrlHp = new GameController(multiHpLevel, { counterSemantics: 'total-hp' });
    expect(ctrlHp.getRemainingTargetUnits()).toBe(25); // 20 + 5

    // remaining-cells semantics
    const ctrlCells = new GameController(multiHpLevel, { counterSemantics: 'remaining-cells' });
    expect(ctrlCells.getRemainingTargetUnits()).toBe(2); // 2 cells
  });

  it('unlocks padlocked queue column when lockedColumnUnlock is all-keys-cleared', () => {
    const levelWithTwoKeys: LevelData = {
      id: 11,
      name: 'All Keys Cleared Level',
      board: {
        columns: 2,
        rows: 2,
        cubes: [
          { id: 'k1', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 0, hasKey: true },
          { id: 'k2', color: 'yellow', hp: 1, maxHp: 1, col: 1, row: 0, hasKey: true },
        ],
      },
      queue: {
        columnCount: 2,
        stackDepth: 1,
        columns: [
          { shooters: [{ id: 's_y', color: 'yellow', ammo: 2, maxAmmo: 2 }] },
          {
            isLocked: true,
            requiredKeys: 2,
            shooters: [{ id: 's_locked', color: 'blue', ammo: 5, maxAmmo: 5 }],
          },
        ],
      },
    };

    const controller = new GameController(levelWithTwoKeys, {
      lockedColumnUnlock: 'all-keys-cleared',
      bulletSpeedTilesPerSec: 60,
      fireRatePerSec: 30,
    });

    controller.dispatchShooter(0);

    // Run until win
    for (let t = 0; t < 60; t++) {
      controller.tick();
    }

    expect(controller.getQueue().isColumnLocked(1)).toBe(false);
  });

  it('unlocks padlocked queue column when lockedColumnUnlock is per-key-count', () => {
    const levelWithTwoKeys: LevelData = {
      id: 111,
      name: 'Per Key Count Level',
      board: {
        columns: 2,
        rows: 2,
        cubes: [
          { id: 'k1', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 0, hasKey: true },
          { id: 'k2', color: 'yellow', hp: 1, maxHp: 1, col: 1, row: 0, hasKey: true },
        ],
      },
      queue: {
        columnCount: 2,
        stackDepth: 1,
        columns: [
          { shooters: [{ id: 's_y', color: 'yellow', ammo: 2, maxAmmo: 2 }] },
          {
            isLocked: true,
            requiredKeys: 1, // Only requires 1 key!
            shooters: [{ id: 's_locked', color: 'blue', ammo: 5, maxAmmo: 5 }],
          },
        ],
      },
    };

    const controller = new GameController(levelWithTwoKeys, {
      lockedColumnUnlock: 'per-key-count',
      bulletSpeedTilesPerSec: 60,
      fireRatePerSec: 30,
    });

    controller.dispatchShooter(0);

    // Run until first key collected
    for (let t = 0; t < 30; t++) {
      controller.tick();
    }

    // With per-key-count and requiredKeys=1, column 1 should unlock after collecting 1 key
    expect(controller.getQueue().isColumnLocked(1)).toBe(false);
  });

  it('validates golden replay determinism and stable JSON serialization (F7)', () => {
    const runScriptedSimulation = () => {
      const controller = new GameController(createSimpleWinLevel(), {
        bulletSpeedTilesPerSec: 20,
        fireRatePerSec: 10,
      });

      const eventLog: string[] = [];

      // Tick 5 frames
      for (let t = 0; t < 5; t++) {
        const evts = controller.tick();
        eventLog.push(...evts.map((e) => JSON.stringify(e)));
      }

      // Dispatch shooter
      const dispatch = controller.dispatchShooter(0);
      eventLog.push(...dispatch.events.map((e) => JSON.stringify(e)));

      // Tick 40 frames
      for (let t = 0; t < 40; t++) {
        const evts = controller.tick();
        eventLog.push(...evts.map((e) => JSON.stringify(e)));
      }

      return eventLog;
    };

    const run1 = runScriptedSimulation();
    const run2 = runScriptedSimulation();

    expect(run1.length).toBeGreaterThan(0);
    expect(run1).toEqual(run2);

    // Verify all logged entries parse cleanly as valid JSON objects with stable IDs and simulation tick
    for (const jsonStr of run1) {
      const parsed = JSON.parse(jsonStr);
      expect(parsed).toHaveProperty('type');
      expect(parsed).toHaveProperty('tick');
      expect(typeof parsed.tick).toBe('number');
      if ('shooterId' in parsed) {
        expect(typeof parsed.shooterId).toBe('string');
      }
      if ('cubeId' in parsed) {
        expect(typeof parsed.cubeId).toBe('string');
      }
      if ('bulletId' in parsed) {
        expect(typeof parsed.bulletId).toBe('string');
      }
    }
  });

  it('preserves stable entity IDs when an entity is removed mid-sequence (F7)', () => {
    const level: LevelData = {
      id: 12,
      name: 'Entity Removal ID Stability',
      board: {
        columns: 2,
        rows: 1,
        cubes: [
          { id: 'cube_first', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 0 },
          { id: 'cube_second', color: 'yellow', hp: 1, maxHp: 1, col: 1, row: 0 },
        ],
      },
      queue: {
        columnCount: 1,
        stackDepth: 1,
        columns: [
          { shooters: [{ id: 'shooter_stable', color: 'yellow', ammo: 2, maxAmmo: 2 }] },
        ],
      },
    };

    const controller = new GameController(level, {
      bulletSpeedTilesPerSec: 60,
      fireRatePerSec: 30,
    });

    controller.dispatchShooter(0);

    const recordedEvents: any[] = [];
    for (let t = 0; t < 60; t++) {
      const evts = controller.tick();
      recordedEvents.push(...evts);
    }

    // Find cube_first destroyed event
    const firstDestroyed = recordedEvents.find(
      (e) => e.type === 'CUBE_DESTROYED' && e.cubeId === 'cube_first'
    );
    expect(firstDestroyed).toBeDefined();

    // Verify that subsequent events for cube_second preserve its stable ID 'cube_second'
    const secondHit = recordedEvents.find(
      (e) => e.type === 'BULLET_HIT' && e.cubeId === 'cube_second'
    );
    expect(secondHit).toBeDefined();
    expect(secondHit.cubeId).toBe('cube_second');

    // Shooter depletion references shooter_stable
    const shooterDepleted = recordedEvents.find(
      (e) => e.type === 'SHOOTER_DEPLETED' && e.shooterId === 'shooter_stable'
    );
    expect(shooterDepleted).toBeDefined();
  });

  it('proves stable entity ID after gravity movement across simulation ticks and events (R3)', () => {
    // Default level loading IDs: c_${col}_${row}
    const gravityLevel: LevelData = {
      id: 13,
      name: 'Gravity ID Stability Level',
      board: {
        columns: 1,
        rows: 2,
        cubes: [
          { id: 'c_0_0', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 0 },
          { id: 'c_0_1', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 1 },
        ],
      },
      queue: {
        columnCount: 1,
        stackDepth: 1,
        columns: [
          { shooters: [{ id: 's_0', color: 'yellow', ammo: 2, maxAmmo: 2 }] },
        ],
      },
    };

    const controller = new GameController(gravityLevel, {
      boardGravity: true,
      bulletSpeedTilesPerSec: 60,
      fireRatePerSec: 30,
    });

    controller.dispatchShooter(0);

    const allEvents: any[] = [];
    for (let t = 0; t < 60; t++) {
      allEvents.push(...controller.tick());
    }

    // First event destroys c_0_1
    const firstDestroy = allEvents.find(
      (e) => e.type === 'CUBE_DESTROYED' && e.cubeId === 'c_0_1'
    );
    expect(firstDestroy).toBeDefined();

    // After c_0_1 is destroyed, c_0_0 drops down to row 1 under gravity.
    // The subsequent BULLET_HIT and CUBE_DESTROYED events must STILL reference original ID 'c_0_0'.
    const secondHit = allEvents.find(
      (e) => e.type === 'BULLET_HIT' && e.cubeId === 'c_0_0'
    );
    expect(secondHit).toBeDefined();
    expect(secondHit.cubeId).toBe('c_0_0');

    const secondDestroy = allEvents.find(
      (e) => e.type === 'CUBE_DESTROYED' && e.cubeId === 'c_0_0'
    );
    expect(secondDestroy).toBeDefined();
    expect(secondDestroy.cubeId).toBe('c_0_0');
  });
});
