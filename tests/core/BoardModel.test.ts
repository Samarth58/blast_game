import { describe, it, expect } from 'vitest';
import { BoardModel } from '../../src/core/BoardModel';
import { CubeDef } from '../../src/core/types';

describe('BoardModel', () => {
  const createTestCubes = (): CubeDef[] => [
    { id: 'c_0_0', color: 'blue', hp: 1, maxHp: 1, col: 0, row: 0 },
    { id: 'c_0_1', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 1 },
    { id: 'c_0_2', color: 'yellow', hp: 20, maxHp: 20, col: 0, row: 2, isObstacle: true },
    { id: 'c_1_0', color: 'red', hp: 1, maxHp: 1, col: 1, row: 0 },
    { id: 'c_1_1', color: 'blue', hp: 1, maxHp: 1, col: 1, row: 1, hasKey: true },
  ];

  it('initializes grid and calculates total remaining HP', () => {
    const board = new BoardModel({ columns: 2, rows: 3 }, createTestCubes(), false);
    expect(board.columns).toBe(2);
    expect(board.rows).toBe(3);
    expect(board.getRemainingCubeCount()).toBe(5);
    // Total HP = 1 + 1 + 20 + 1 + 1 = 24
    expect(board.getTotalRemainingHp()).toBe(24);
    expect(board.isCleared()).toBe(false);
  });

  it('correctly queries bottom-exposed cubes', () => {
    const board = new BoardModel({ columns: 2, rows: 3 }, createTestCubes(), false);
    const exposed = board.getExposedCubes();

    // Col 0 bottom-most is row 2 (yellow obstacle)
    // Col 1 bottom-most is row 1 (blue key cube)
    expect(exposed.map((c) => c.id)).toEqual(['c_0_2', 'c_1_1']);
  });

  it('preserves static gaps when boardGravity is false', () => {
    const board = new BoardModel({ columns: 2, rows: 3 }, createTestCubes(), false);

    // Damage bottom cube c_0_2 until destroyed (20 HP)
    const result = board.damageCube('c_0_2', 20);
    expect(result.destroyed).toBe(true);
    expect(result.remainingHp).toBe(0);

    // Cube at row 2 is now null (gap)
    expect(board.getCubeAt(0, 2)).toBeNull();

    // Cube at row 1 remains at row 1! Does NOT fall!
    const cubeAtRow1 = board.getCubeAt(0, 1);
    expect(cubeAtRow1).not.toBeNull();
    expect(cubeAtRow1?.id).toBe('c_0_1');
    expect(cubeAtRow1?.row).toBe(1);

    // Newly exposed cube in col 0 is now row 1
    const newExposed = board.getExposedCubes();
    expect(newExposed.map((c) => c.id)).toEqual(['c_0_1', 'c_1_1']);
  });

  it('collapses columns downward when boardGravity is true', () => {
    const board = new BoardModel({ columns: 2, rows: 3 }, createTestCubes(), true);

    // Destroy bottom cube c_0_2
    board.damageCube('c_0_2', 20);

    // With gravity on, c_0_1 drops from row 1 to row 2, and c_0_0 drops from row 0 to row 1
    const droppedCube1 = board.getCubeAt(0, 2);
    expect(droppedCube1?.id).toBe('c_0_1');
    expect(droppedCube1?.row).toBe(2);

    const droppedCube0 = board.getCubeAt(0, 1);
    expect(droppedCube0?.id).toBe('c_0_0');
    expect(droppedCube0?.row).toBe(1);

    expect(board.getCubeAt(0, 0)).toBeNull();
  });

  it('preserves immutable entity ID for cubes dropped under gravity (R3)', () => {
    // Level loading default ID format: c_${col}_${row}
    const cubes: CubeDef[] = [
      { id: 'c_0_0', color: 'blue', hp: 2, maxHp: 2, col: 0, row: 0 },
      { id: 'c_0_1', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 1 },
    ];
    const board = new BoardModel({ columns: 1, rows: 2 }, cubes, true);

    // Initial check: c_0_0 is at row 0
    expect(board.getCube('c_0_0')?.row).toBe(0);

    // Destroy bottom cube c_0_1
    const destroyRes = board.damageCube('c_0_1', 1);
    expect(destroyRes.destroyed).toBe(true);

    // Gravity drops c_0_0 from row 0 down to row 1
    const droppedCube = board.getCubeAt(0, 1);
    expect(droppedCube).not.toBeNull();
    // Proves entity ID remains identical before and after move
    expect(droppedCube?.id).toBe('c_0_0');
    expect(droppedCube?.row).toBe(1);

    // Subsequent damage/hit event query on the moved cube still references creation-time ID 'c_0_0'
    const secondHit = board.damageCube('c_0_0', 1);
    expect(secondHit.destroyed).toBe(false);
    expect(secondHit.remainingHp).toBe(1);
    expect(board.getCube('c_0_0')?.row).toBe(1);
  });

  it('drops key when cube with hasKey is destroyed', () => {
    const board = new BoardModel({ columns: 2, rows: 3 }, createTestCubes(), false);
    const result = board.damageCube('c_1_1', 1);
    expect(result.destroyed).toBe(true);
    expect(result.droppedKey).toBe(true);
  });

  it('selects target correctly under lowest-y, closest-distance, and left-to-right rules', () => {
    const cubes: CubeDef[] = [
      { id: 'c_0_1', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 1 },
      { id: 'c_2_3', color: 'yellow', hp: 1, maxHp: 1, col: 2, row: 3 },
      { id: 'c_4_2', color: 'yellow', hp: 1, maxHp: 1, col: 4, row: 2 },
      { id: 'c_4_4', color: 'yellow', hp: 1, maxHp: 1, col: 4, row: 4 },
    ];
    const board = new BoardModel({ columns: 5, rows: 5 }, cubes, false);

    // lowest-y should select c_4_4 because row 4 is the highest row index
    const lowestYTarget = board.selectTarget('yellow', 0, 5, 'lowest-y', 'board-wide');
    expect(lowestYTarget?.id).toBe('c_4_4');

    // left-to-right should select c_0_1 because col 0 is leftmost
    const leftToRightTarget = board.selectTarget('yellow', 4, 5, 'left-to-right', 'board-wide');
    expect(leftToRightTarget?.id).toBe('c_0_1');

    // closest-distance should select c_4_4 when slot is at index 4 (col 4, row 6)
    const closestTarget = board.selectTarget('yellow', 4, 5, 'closest-distance', 'board-wide');
    expect(closestTarget?.id).toBe('c_4_4');

    // lane-bound: slot 0 corresponds to col 0
    const laneBoundTarget0 = board.selectTarget('yellow', 0, 5, 'lowest-y', 'lane-bound');
    expect(laneBoundTarget0?.id).toBe('c_0_1');

    // lane-bound: slot 4 corresponds to col 4
    const laneBoundTarget4 = board.selectTarget('yellow', 4, 5, 'lowest-y', 'lane-bound');
    expect(laneBoundTarget4?.id).toBe('c_4_4');
  });

  it('throws on out-of-bounds cube coordinates', () => {
    const badCubes: CubeDef[] = [
      { id: 'bad', color: 'blue', hp: 1, maxHp: 1, col: 10, row: 0 },
    ];
    expect(() => new BoardModel({ columns: 5, rows: 5 }, badCubes, false)).toThrow(
      /out of board bounds/
    );
  });

  it('handles 2x2 multi-cell obstacles with shared HP, occupancy, exposure, and gravity', () => {
    const cubes: CubeDef[] = [
      { id: 'obs_2x2', color: 'blue', hp: 4, maxHp: 4, col: 1, row: 1, width: 2, height: 2, isObstacle: true },
      { id: 'top_left', color: 'red', hp: 1, maxHp: 1, col: 1, row: 0 },
      { id: 'top_right', color: 'yellow', hp: 1, maxHp: 1, col: 2, row: 0 },
      { id: 'blocker', color: 'green', hp: 1, maxHp: 1, col: 1, row: 3 },
    ];
    const board = new BoardModel({ columns: 4, rows: 4 }, cubes, true);

    // All 4 cells reference the exact same obstacle instance
    expect(board.getCubeAt(1, 1)?.id).toBe('obs_2x2');
    expect(board.getCubeAt(2, 1)?.id).toBe('obs_2x2');
    expect(board.getCubeAt(1, 2)?.id).toBe('obs_2x2');
    expect(board.getCubeAt(2, 2)?.id).toBe('obs_2x2');

    // Exposed because col 2 has no blocker below row 2 (deduplicated to 1 entry)
    const exposed = board.getExposedCubes();
    expect(exposed.filter((c) => c.id === 'obs_2x2')).toHaveLength(1);

    // Damaging shares HP across all 4 cells
    const dmg1 = board.damageCube('obs_2x2', 2);
    expect(dmg1.destroyed).toBe(false);
    expect(dmg1.remainingHp).toBe(2);
    expect(board.getCubeAt(2, 2)?.hp).toBe(2);

    // Destroying clears all 4 cells and allows top cubes to drop under gravity
    const dmg2 = board.damageCube('obs_2x2', 2);
    expect(dmg2.destroyed).toBe(true);
    expect(board.getCubeAt(1, 1)).toBeNull();
    expect(board.getCubeAt(2, 1)).toBeNull();
    // top_left drops to row 2 (above blocker at row 3), top_right drops to row 3
    expect(board.getCubeAt(1, 2)?.id).toBe('top_left');
    expect(board.getCubeAt(2, 3)?.id).toBe('top_right');
  });
});
