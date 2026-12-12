import { describe, it, expect } from 'vitest';
import { GameController } from '../../src/core/GameController';
import { LevelData } from '../../src/core/types';
import { BoardView } from '../../src/presentation/BoardView';

function makeHammerLevel(overrides?: Partial<LevelData>): LevelData {
  return {
    id: 5,
    name: 'Hammer Group Clear Test',
    board: {
      columns: 4,
      rows: 4,
      cubes: [
        // L-shaped connected red group: (0,3), (1,3), (1,2), (2,2)
        { id: 'r1', color: 'red', hp: 1, maxHp: 1, col: 0, row: 3 },
        { id: 'r2', color: 'red', hp: 1, maxHp: 1, col: 1, row: 3 },
        { id: 'r3', color: 'red', hp: 1, maxHp: 1, col: 1, row: 2 },
        { id: 'r4', color: 'red', hp: 1, maxHp: 1, col: 2, row: 2 },
        // Diagonally-only red cube (must NOT be cut off): (3,3)
        { id: 'r_diag', color: 'red', hp: 1, maxHp: 1, col: 3, row: 3 },
        // Cubes above the cut-off group that must settle/arrange downward
        { id: 'b_above_0', color: 'blue', hp: 1, maxHp: 1, col: 0, row: 1 },
        { id: 'g_above_1', color: 'green', hp: 1, maxHp: 1, col: 1, row: 0 },
        { id: 'y_above_2', color: 'yellow', hp: 1, maxHp: 1, col: 2, row: 1 },
      ],
      topQueue: [
        [{ id: 'tq_0', color: 'purple', hp: 1, maxHp: 1, col: 0, row: 0 }],
        [{ id: 'tq_1', color: 'cyan', hp: 1, maxHp: 1, col: 1, row: 0 }],
        [],
        [],
      ],
    },
    queue: {
      columnCount: 2,
      stackDepth: 1,
      columns: [
        { shooters: [{ id: 's0', color: 'blue', ammo: 10, maxAmmo: 10 }] },
        { shooters: [{ id: 's1', color: 'red', ammo: 10, maxAmmo: 10 }] },
      ],
    },
    ...overrides,
  };
}

describe('Hammer Booster (Connected Color-Set Clear & Disc Arrangement)', () => {
  it('cuts off the entire 4-directionally connected same-colored set and settles remaining discs + topQueue', () => {
    const controller = new GameController(makeHammerLevel());

    const res = controller.useHammerBooster(0, 3);
    expect(res.success).toBe(true);

    const destroyedIds = res.events
      .filter((e) => e.type === 'CUBE_DESTROYED')
      .map((e) => e.cubeId);
    expect(destroyedIds.sort()).toEqual(['r1', 'r2', 'r3', 'r4']);

    // Diagonally-adjacent red cube at (3,3) remains untouched
    expect(controller.getBoard().getCube('r_diag')?.hp).toBe(1);

    // Remaining cubes above drop down into the cleared spaces (disc arrangement)
    expect(controller.getBoard().getCube('b_above_0')?.row).toBe(3);
    expect(controller.getBoard().getCube('g_above_1')?.row).toBe(3);
    expect(controller.getBoard().getCube('y_above_2')?.row).toBe(3);

    // topQueue cubes replenish into the vacated top slots
    const replenishedIds = res.events
      .filter((e) => e.type === 'CUBE_REPLENISHED')
      .map((e) => e.cubeId);
    expect(replenishedIds.sort()).toEqual(['tq_0', 'tq_1']);
    expect(controller.getBoard().getCube('tq_0')).not.toBeNull();
    expect(controller.getBoard().getCube('tq_1')).not.toBeNull();
  });

  it('unlocks locked columns when a key cube is part of the cut-off color set', () => {
    const level = makeHammerLevel({
      board: {
        columns: 3,
        rows: 2,
        cubes: [
          { id: 'r1', color: 'red', hp: 1, maxHp: 1, col: 0, row: 1 },
          { id: 'r2_key', color: 'red', hp: 1, maxHp: 1, col: 1, row: 1, hasKey: true },
          { id: 'b1', color: 'blue', hp: 1, maxHp: 1, col: 2, row: 1 },
        ],
      },
      queue: {
        columnCount: 2,
        stackDepth: 1,
        columns: [
          { shooters: [{ id: 's0', color: 'blue', ammo: 5, maxAmmo: 5 }] },
          {
            isLocked: true,
            requiredKeys: 1,
            collectedKeys: 0,
            shooters: [{ id: 's1', color: 'red', ammo: 5, maxAmmo: 5 }],
          },
        ],
      },
    });

    const controller = new GameController(level);
    expect(controller.getQueue().isColumnLocked(1)).toBe(true);

    const res = controller.useHammerBooster(0, 1);
    expect(res.success).toBe(true);
    expect(res.events.some((e) => e.type === 'COLUMN_UNLOCKED' && e.colIndex === 1)).toBe(true);
    expect(controller.getQueue().isColumnLocked(1)).toBe(false);
  });

  it('damages multi-cell blocks/obstacles individually without flood-filling neighboring cubes', () => {
    const level = makeHammerLevel({
      board: {
        columns: 4,
        rows: 3,
        cubes: [
          { id: 'boss', color: 'red', hp: 15, maxHp: 15, col: 0, row: 1, width: 2, height: 2 },
          { id: 'r_adj', color: 'red', hp: 1, maxHp: 1, col: 2, row: 2 },
        ],
      },
    });

    const controller = new GameController(level);
    const res = controller.useHammerBooster(0, 1);
    expect(res.success).toBe(true);
    expect(controller.getBoard().getCube('boss')?.hp).toBe(5);
    expect(controller.getBoard().getCube('r_adj')?.hp).toBe(1);
  });

  it('highlights the connected same-colored group on hover in BoardView during Hammer targeting', () => {
    const level = makeHammerLevel();
    const controller = new GameController(level);
    const cubes = controller.getBoard().getAllCubes();
    const boardView = new BoardView({
      columns: level.board.columns,
      rows: level.board.rows,
    });
    boardView.setFastMode(true);
    boardView.setHammerTargeting(true, cubes);

    const r1Sprite = boardView.getCubeSprite('r1')!;
    expect(r1Sprite).toBeDefined();
    r1Sprite.emit('pointerover', {} as never);

    expect(Array.from(boardView.getHammerPreviewIds()).sort()).toEqual(['r1', 'r2', 'r3', 'r4']);
    expect(boardView.getCubeSprite('r1')!.alpha).toBe(1);
    expect(boardView.getCubeSprite('r_diag')!.alpha).toBeLessThan(1);

    r1Sprite.emit('pointerout', {} as never);
    expect(boardView.getHammerPreviewIds().size).toBe(0);
    expect(boardView.getCubeSprite('r_diag')!.alpha).toBe(1);
  });
});
