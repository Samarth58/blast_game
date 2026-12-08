import { describe, it, expect } from 'vitest';
import { GameController } from '../../src/core/GameController';
import { LevelData } from '../../src/core/types';
import { BoardModel } from '../../src/core/BoardModel';
import { BulletSystem } from '../../src/core/BulletSystem';
import { DEFAULT_GAME_CONFIG } from '../../src/config/gameConfig';

describe('BugRemediation & Edge Cases', () => {
  it('correctly detects SLOT_JAM when targetingMode is lane-bound and no slot has column-aligned targets', () => {
    // Board has 5 columns. Column 0 has a yellow cube, Column 4 has a blue cube.
    // Slots: 5 slots. Slot 0 aligns with Col 0. Slot 4 aligns with Col 4.
    // If Slot 0 has a blue shooter (needs Col 4) and Slot 4 has a yellow shooter (needs Col 0),
    // neither can fire in lane-bound mode, even though matching colors exist board-wide!
    const level: LevelData = {
      id: 99,
      name: 'Lane Bound Jam Level',
      board: {
        columns: 5,
        rows: 3,
        cubes: [
          { id: 'c_yellow_col0', color: 'yellow', hp: 10, maxHp: 10, col: 0, row: 0 },
          { id: 'c_blue_col4', color: 'blue', hp: 10, maxHp: 10, col: 4, row: 0 },
        ],
      },
      queue: {
        columnCount: 5,
        stackDepth: 1,
        columns: [
          // Slot 0 gets blue (can only hit Col 0 in lane-bound; Col 0 is yellow -> blocked)
          { shooters: [{ id: 's_0', color: 'blue', ammo: 10, maxAmmo: 10 }] },
          // Slot 1 gets green (no green on board)
          { shooters: [{ id: 's_1', color: 'green', ammo: 10, maxAmmo: 10 }] },
          // Slot 2 gets green
          { shooters: [{ id: 's_2', color: 'green', ammo: 10, maxAmmo: 10 }] },
          // Slot 3 gets green
          { shooters: [{ id: 's_3', color: 'green', ammo: 10, maxAmmo: 10 }] },
          // Slot 4 gets yellow (can only hit Col 4 in lane-bound; Col 4 is blue -> blocked)
          { shooters: [{ id: 's_4', color: 'yellow', ammo: 10, maxAmmo: 10 }] },
        ],
      },
    };

    const controller = new GameController(level, {
      targetingMode: 'lane-bound',
      slotCapacity: 5,
    });

    // Dispatch all 5 shooters into slots
    for (let i = 0; i < 5; i++) {
      const res = controller.dispatchShooter(i);
      expect(res.success).toBe(true);
    }

    expect(controller.getSlotTray().isFull()).toBe(true);

    // Run tick - should immediately trigger SLOT_JAM because none can fire down their lanes!
    const events = controller.tick();
    expect(controller.getStatus()).toBe('LOST');
    expect(controller.getLossReason()).toBe('SLOT_JAM');
    expect(events.some((e) => e.type === 'LEVEL_LOST' && e.reason === 'SLOT_JAM')).toBe(true);
  });

  it('triggers AMMO_EXHAUSTED when accessible ammo is depleted and remaining queue columns are locked', () => {
    const level: LevelData = {
      id: 100,
      name: 'Locked Column Softlock Prevention',
      board: {
        columns: 2,
        rows: 2,
        cubes: [
          // Target cube has a key, but requires 10 hits (shooter only has 2 ammo)
          { id: 'c_0', color: 'yellow', hp: 10, maxHp: 10, col: 0, row: 0, hasKey: true },
        ],
      },
      queue: {
        columnCount: 2,
        stackDepth: 1,
        columns: [
          // Column 0 has yellow shooter with only 2 ammo
          { shooters: [{ id: 's_accessible', color: 'yellow', ammo: 2, maxAmmo: 2 }] },
          // Column 1 is locked with 1 required key
          {
            isLocked: true,
            requiredKeys: 1,
            collectedKeys: 0,
            shooters: [{ id: 's_locked', color: 'yellow', ammo: 10, maxAmmo: 10 }],
          },
        ],
      },
    };

    const controller = new GameController(level, {
      bulletSpeedTilesPerSec: 60,
      fireRatePerSec: 30,
    });

    // Dispatch accessible shooter
    const res = controller.dispatchShooter(0);
    expect(res.success).toBe(true);

    // Run ticks until shooter depletes its 2 ammo and bullets hit
    for (let i = 0; i < 40; i++) {
      controller.tick();
      if (controller.getStatus() === 'LOST') break;
    }

    // Now accessible ammo is gone, tray is empty, remaining shooter is trapped in locked column
    expect(controller.getStatus()).toBe('LOST');
    expect(controller.getLossReason()).toBe('AMMO_EXHAUSTED');
  });

  it('safely handles single slot capacity (totalSlots = 1) without NaN or zero division', () => {
    const board = new BoardModel(
      { columns: 4, rows: 4 },
      [{ id: 'c_1', color: 'yellow', hp: 1, maxHp: 1, col: 2, row: 0 }]
    );

    // totalSlots = 1 should center at (4 - 1) / 2 = 1.5, not divide by zero
    const target = board.selectTarget('yellow', 0, 1, 'lowest-y', 'board-wide');
    expect(target).not.toBeNull();
    expect(target?.id).toBe('c_1');

    const bulletSystem = new BulletSystem(DEFAULT_GAME_CONFIG);
    const { bullet } = bulletSystem.spawnBullet(
      0,
      1,
      's_1',
      'yellow',
      target!,
      board.columns,
      board.rows,
      0
    );

    expect(Number.isFinite(bullet.startX)).toBe(true);
    expect(bullet.startX).toBe(1.5); // (4 - 1) / 2
  });

  it('interpolates exact current position during in-flight retargeting without 1-frame position snap', () => {
    const board = new BoardModel(
      { columns: 4, rows: 4 },
      [
        { id: 'c_orig', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 0 },
        { id: 'c_next', color: 'yellow', hp: 1, maxHp: 1, col: 3, row: 0 },
      ]
    );

    const bulletSystem = new BulletSystem({
      ...DEFAULT_GAME_CONFIG,
      bulletSpeedTilesPerSec: 60,
      inFlightRetarget: true,
    });

    const origTarget = board.getCube('c_orig')!;
    const { bullet } = bulletSystem.spawnBullet(0, 5, 's_0', 'yellow', origTarget, 4, 4, 0);

    // Advance 1 tick (moves closer to c_orig)
    bulletSystem.update(board, 5, 1);
    const progressAfter1Tick = bullet.progress;
    expect(progressAfter1Tick).toBeGreaterThan(0);

    // Destroy c_orig before bullet reaches it
    board.damageCube('c_orig', 1);

    // Next tick: bullet must retarget to c_next from its current position
    const events = bulletSystem.update(board, 5, 2);
    expect(events.some((e) => e.type === 'TARGET_RETARGETED')).toBe(true);
    expect(bullet.targetCubeId).toBe('c_next');
    expect(bullet.startX).toBeCloseTo(bullet.x, 2);
    expect(bullet.startY).toBeCloseTo(bullet.y, 2);
  });
});
