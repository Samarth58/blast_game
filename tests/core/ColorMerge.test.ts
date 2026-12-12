import { describe, it, expect } from 'vitest';
import { BoardModel } from '../../src/core/BoardModel';
import { GameController } from '../../src/core/GameController';
import { LevelData } from '../../src/core/types';
import { LEVELS } from '../../src/levels/levelData';

function makeTestLevel(overrides: Partial<LevelData> = {}): LevelData {
  return {
    id: 11,
    name: 'Test Merge Level',
    enableColorMerge: true,
    board: {
      columns: 4,
      rows: 4,
      cubes: [],
    },
    queue: {
      columnCount: 1,
      stackDepth: 1,
      columns: [
        {
          shooters: [
            { id: 's1', color: 'red', ammo: 10, maxAmmo: 10 },
          ],
        },
      ],
    },
    ...overrides,
  };
}

describe('3-Disc Color Merge Mechanic (Level 11+)', () => {
  it('merges 3 orthogonally connected same-colored discs into 1 disc of the same color', () => {
    const board = new BoardModel(
      { columns: 4, rows: 4 },
      [
        { id: 'c1', color: 'red', hp: 1, maxHp: 1, col: 0, row: 3 },
        { id: 'c2', color: 'red', hp: 1, maxHp: 1, col: 1, row: 3 },
        { id: 'c3', color: 'red', hp: 1, maxHp: 1, col: 2, row: 3 },
      ],
      true
    );

    const merges = board.resolveColorMerges();
    expect(merges).toHaveLength(1);
    expect(merges[0].mergedCubes.map((c) => c.id)).toEqual(['c1', 'c2', 'c3']);
    expect(merges[0].replacementCube.color).toBe('red');
    expect(merges[0].replacementCube.hp).toBe(1);

    expect(board.getRemainingCubeCount()).toBe(1);
    expect(board.getCube('c1')).toBeNull();
    expect(board.getCube('c2')).toBeNull();
    expect(board.getCube('c3')).toBeNull();
    expect(board.getCube(merges[0].replacementCube.id)).not.toBeNull();
  });

  it('does not merge 2 same-colored discs', () => {
    const board = new BoardModel(
      { columns: 4, rows: 4 },
      [
        { id: 'c1', color: 'blue', hp: 1, maxHp: 1, col: 0, row: 3 },
        { id: 'c2', color: 'blue', hp: 1, maxHp: 1, col: 1, row: 3 },
      ],
      true
    );

    const merges = board.resolveColorMerges();
    expect(merges).toHaveLength(0);
    expect(board.getRemainingCubeCount()).toBe(2);
  });

  it('never merges different-colored discs', () => {
    const board = new BoardModel(
      { columns: 4, rows: 4 },
      [
        { id: 'c1', color: 'red', hp: 1, maxHp: 1, col: 0, row: 3 },
        { id: 'c2', color: 'blue', hp: 1, maxHp: 1, col: 1, row: 3 },
        { id: 'c3', color: 'red', hp: 1, maxHp: 1, col: 2, row: 3 },
      ],
      true
    );

    const merges = board.resolveColorMerges();
    expect(merges).toHaveLength(0);
    expect(board.getRemainingCubeCount()).toBe(3);
  });

  it('supports repeated merging when another group of 3 matching discs forms', () => {
    const board = new BoardModel(
      { columns: 4, rows: 4 },
      [
        // 3 red discs at bottom
        { id: 'r1', color: 'red', hp: 1, maxHp: 1, col: 0, row: 3 },
        { id: 'r2', color: 'red', hp: 1, maxHp: 1, col: 1, row: 3 },
        { id: 'r3', color: 'red', hp: 1, maxHp: 1, col: 2, row: 3 },
        // 2 red discs above col 1 and col 2 that will fall/connect after merge?
        // Actually, 6 red discs in a 3x2 block: first 3 merge into 1, leaving 4 -> 3 of those merge into 1, leaving 2!
        { id: 'r4', color: 'red', hp: 1, maxHp: 1, col: 0, row: 2 },
        { id: 'r5', color: 'red', hp: 1, maxHp: 1, col: 1, row: 2 },
        { id: 'r6', color: 'red', hp: 1, maxHp: 1, col: 2, row: 2 },
      ],
      true
    );

    const merges = board.resolveColorMerges();
    expect(merges.length).toBe(2);
    expect(board.getRemainingCubeCount()).toBe(2);
  });

  it('keeps matching board cubes independent in GameController (board auto-merge disabled)', () => {
    const level = makeTestLevel({
      board: {
        columns: 4,
        rows: 4,
        cubes: [
          { id: 'c1', color: 'red', hp: 1, maxHp: 1, col: 0, row: 3 },
          { id: 'c2', color: 'red', hp: 1, maxHp: 1, col: 1, row: 3 },
          { id: 'c3', color: 'red', hp: 1, maxHp: 1, col: 2, row: 3 },
        ],
      },
    });

    const controller = new GameController(level);
    expect(controller.getBoard().getRemainingCubeCount()).toBe(3);

    controller.dispatchShooter(0);

    let mergedEventCount = 0;
    for (let i = 0; i < 120 && controller.getStatus() === 'PLAYING'; i++) {
      const events = controller.tick();
      for (const evt of events) {
        if (evt.type === 'CUBES_MERGED') {
          mergedEventCount++;
        }
      }
    }

    expect(mergedEventCount).toBe(0);
    expect(controller.getStatus()).toBe('WON');
    expect(controller.getBoard().getRemainingCubeCount()).toBe(0);
  });

  it('keeps matching board cubes independent on Level 11+ even when enableColorMerge is set', () => {
    const level11 = LEVELS.find((l) => l.id === 11)!;
    expect(level11).toBeDefined();

    const controller = new GameController(level11);
    const beforeCount = controller.getBoard().getRemainingCubeCount();
    const evts = controller.tick();
    expect(evts.some((e) => e.type === 'CUBES_MERGED')).toBe(false);
    expect(controller.getBoard().getRemainingCubeCount()).toBe(beforeCount);
  });

  it('merges 3 same-colored shooters in the Slot Tray into 1 shooter with combined ammo', () => {
    const controller = new GameController({
      id: 999,
      name: 'Tray Merge Test',
      enableColorMerge: true,
      board: {
        columns: 2,
        rows: 2,
        cubes: [{ id: 'c0', color: 'red', hp: 5, maxHp: 5, col: 0, row: 1 }],
      },
      queue: {
        columnCount: 3,
        stackDepth: 1,
        columns: [
          { shooters: [{ id: 's1', color: 'blue', ammo: 4, maxAmmo: 4 }] },
          { shooters: [{ id: 's2', color: 'blue', ammo: 6, maxAmmo: 6 }] },
          { shooters: [{ id: 's3', color: 'blue', ammo: 5, maxAmmo: 5 }] },
        ],
      },
    });

    expect(controller.dispatchShooter(0).success).toBe(true);
    expect(controller.dispatchShooter(1).success).toBe(true);
    expect(controller.dispatchShooter(2).success).toBe(true);

    const occupied = controller.getSlotTray().getOccupiedSlots();
    expect(occupied).toHaveLength(1);
    expect(occupied[0].shooter?.color).toBe('blue');
    expect(occupied[0].shooter?.ammo).toBe(15);
    expect(occupied[0].shooter?.maxAmmo).toBe(15);
  });
});
