import { describe, it, expect } from 'vitest';
import { BoardModel } from '../../src/core/BoardModel';
import { GameController } from '../../src/core/GameController';
import { PLAYABLE_LEVELS } from '../../src/levels/levelData';
import { CubeDef, LevelData } from '../../src/core/types';

describe('Level 1 Reference Match & Top Replenishment Mechanic', () => {
  it('Level 1 has exact 6x6 board (120 total cubes with topQueue), 5 slots, and 3 queue columns (10 ammo each)', () => {
    const level1 = PLAYABLE_LEVELS[0];
    expect(level1.id).toBe(1);
    expect(level1.board.columns).toBe(6);
    expect(level1.board.rows).toBe(6);
    expect(level1.board.cubes.length).toBe(36);
    const reserveCount = level1.board.topQueue?.reduce((sum, col) => sum + col.length, 0) ?? 0;
    expect(level1.board.cubes.length + reserveCount).toBe(120);

    expect(level1.queue.columnCount).toBe(3);
    expect(level1.queue.columns.every((col) => col.shooters.every((s) => s.ammo === 10))).toBe(true);
  });

  it('Level 1 clears all 120 cubes, depletes all shooters to 0, frees slots, and wins', () => {
    const level1 = PLAYABLE_LEVELS[0];
    const controller = new GameController(level1);

    expect(controller.getSlotTray().capacity).toBe(5);
    expect(controller.getRemainingTargetUnits()).toBe(120);

    let depletedCount = 0;
    let destroyedCount = 0;

    for (let i = 0; i < 1200 && controller.getStatus() === 'PLAYING'; i++) {
      if (!controller.getSlotTray().isFull()) {
        for (let col = 0; col < level1.queue.columnCount; col++) {
          if (!controller.getSlotTray().isFull()) {
            controller.dispatchShooter(col);
          }
        }
      }
      const events = controller.tick();
      for (const evt of events) {
        if (evt.type === 'SHOOTER_DEPLETED') depletedCount++;
        if (evt.type === 'CUBE_DESTROYED') destroyedCount++;
      }
    }

    expect(controller.getStatus()).toBe('WON');
    expect(destroyedCount).toBe(120);
    expect(depletedCount).toBeGreaterThanOrEqual(10);
    expect(controller.getRemainingTargetUnits()).toBe(0);
  });

  it('repeatedly replenishes blocks from topQueue without overlaps, duplicates, or gaps', () => {
    const initialCubes: CubeDef[] = [
      { id: 'v_0', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 0 },
      { id: 'v_1', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 1 },
    ];
    const topQueue: CubeDef[][] = [
      [
        { id: 'r_0', color: 'red', hp: 1, maxHp: 1, col: 0, row: 0 },
        { id: 'r_1', color: 'blue', hp: 1, maxHp: 1, col: 0, row: 0 },
        { id: 'r_2', color: 'green', hp: 1, maxHp: 1, col: 0, row: 0 },
      ],
    ];

    const board = new BoardModel({ columns: 1, rows: 2 }, initialCubes, true, topQueue);

    expect(board.getRemainingCubeCount()).toBe(5);
    expect(board.getTopQueueCount(0)).toBe(3);

    // 1st destruction: v_1 destroyed -> v_0 drops to row 1, r_0 enters at row 0
    const res1 = board.damageCube('v_1', 1);
    expect(res1.destroyed).toBe(true);
    expect(res1.replenishedCubes.map((c) => c.id)).toEqual(['r_0']);
    expect(board.getCubeAt(0, 1)?.id).toBe('v_0');
    expect(board.getCubeAt(0, 0)?.id).toBe('r_0');
    expect(board.getRemainingCubeCount()).toBe(4);
    expect(board.getTopQueueCount(0)).toBe(2);

    // 2nd destruction: v_0 destroyed -> r_0 drops to row 1, r_1 enters at row 0
    const res2 = board.damageCube('v_0', 1);
    expect(res2.replenishedCubes.map((c) => c.id)).toEqual(['r_1']);
    expect(board.getCubeAt(0, 1)?.id).toBe('r_0');
    expect(board.getCubeAt(0, 0)?.id).toBe('r_1');
    expect(board.getRemainingCubeCount()).toBe(3);
    expect(board.getTopQueueCount(0)).toBe(1);

    // 3rd destruction: r_0 destroyed -> r_1 drops to row 1, r_2 enters at row 0
    const res3 = board.damageCube('r_0', 1);
    expect(res3.replenishedCubes.map((c) => c.id)).toEqual(['r_2']);
    expect(board.getCubeAt(0, 1)?.id).toBe('r_1');
    expect(board.getCubeAt(0, 0)?.id).toBe('r_2');
    expect(board.getRemainingCubeCount()).toBe(2);
    expect(board.getTopQueueCount(0)).toBe(0);

    // 4th destruction: r_1 destroyed -> r_2 drops to row 1, row 0 now empty
    const res4 = board.damageCube('r_1', 1);
    expect(res4.replenishedCubes).toEqual([]);
    expect(board.getCubeAt(0, 1)?.id).toBe('r_2');
    expect(board.getCubeAt(0, 0)).toBeNull();
    expect(board.getRemainingCubeCount()).toBe(1);

    // 5th destruction: r_2 destroyed -> board cleared
    board.damageCube('r_2', 1);
    expect(board.isCleared()).toBe(true);
    expect(board.getRemainingCubeCount()).toBe(0);
  });

  it('GameController emits CUBE_REPLENISHED and updates remaining target counter accurately', () => {
    const level: LevelData = {
      id: 99,
      name: 'Replenish Test',
      slotCapacity: 2,
      board: {
        columns: 1,
        rows: 2,
        cubes: [
          { id: 'c0', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 0 },
          { id: 'c1', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 1 },
        ],
        topQueue: [
          [
            { id: 'tq0', color: 'red', hp: 1, maxHp: 1, col: 0, row: 0 },
            { id: 'tq1', color: 'red', hp: 1, maxHp: 1, col: 0, row: 0 },
          ],
        ],
      },
      queue: {
        columnCount: 2,
        stackDepth: 1,
        columns: [
          { shooters: [{ id: 's0', color: 'yellow', ammo: 2, maxAmmo: 2 }] },
          { shooters: [{ id: 's1', color: 'red', ammo: 2, maxAmmo: 2 }] },
        ],
      },
    };

    const controller = new GameController(level);
    expect(controller.getRemainingTargetUnits()).toBe(4);

    controller.dispatchShooter(0);
    controller.dispatchShooter(1);

    const replenishedIds: string[] = [];
    for (let i = 0; i < 300 && controller.getStatus() === 'PLAYING'; i++) {
      for (const evt of controller.tick()) {
        if (evt.type === 'CUBE_REPLENISHED') {
          replenishedIds.push(evt.cubeId);
        }
      }
    }

    expect(controller.getStatus()).toBe('WON');
    expect(replenishedIds).toEqual(['tq0', 'tq1']);
    expect(controller.getRemainingTargetUnits()).toBe(0);
  });
});
