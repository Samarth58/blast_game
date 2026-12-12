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

  it('keeps matching board discs independent in GameController (no board-disc auto-merge) while shooting and replenishment work', () => {
    const level = makeTestLevel({
      enableColorMerge: true,
      board: {
        columns: 4,
        rows: 4,
        cubes: [
          { id: 'c1', color: 'red', hp: 1, maxHp: 1, col: 0, row: 3 },
          { id: 'c2', color: 'red', hp: 1, maxHp: 1, col: 1, row: 3 },
          { id: 'c3', color: 'red', hp: 1, maxHp: 1, col: 2, row: 3 },
        ],
        topQueue: [
          [{ id: 'rep0', color: 'red', hp: 1, maxHp: 1, col: 0, row: 0 }],
          [],
          [],
          [],
        ],
      },
    });

    const controller = new GameController(level);

    // Before shooting, 3 visible matching board discs (+1 in topQueue = 4 total) remain independent
    expect(controller.getBoard().getRemainingCubeCount()).toBe(4);
    expect(controller.getBoard().getAllCubes()).toHaveLength(3);
    expect(controller.getBoard().getCubeAt(0, 3)?.id).toBe('c1');
    expect(controller.getBoard().getCubeAt(1, 3)?.id).toBe('c2');
    expect(controller.getBoard().getCubeAt(2, 3)?.id).toBe('c3');

    controller.dispatchShooter(0);

    let mergedEventCount = 0;
    let replenishedCount = 0;
    for (let i = 0; i < 120 && controller.getStatus() === 'PLAYING'; i++) {
      const events = controller.tick();
      for (const evt of events) {
        if (evt.type === 'CUBES_MERGED') mergedEventCount++;
        if (evt.type === 'CUBE_REPLENISHED') replenishedCount++;
      }
    }

    expect(mergedEventCount).toBe(0);
    expect(replenishedCount).toBeGreaterThanOrEqual(1);
    expect(controller.getStatus()).toBe('WON');
    expect(controller.getBoard().getRemainingCubeCount()).toBe(0);
  });

  it('never triggers automatic board-disc merging on any built-in level (Levels 1-22)', () => {
    for (const level of LEVELS) {
      if (level.id <= 10) {
        expect(level.enableColorMerge).toBe(false);
      }
      const controller = new GameController(level);
      const events = controller.tick();
      expect(events.some((e) => e.type === 'CUBES_MERGED')).toBe(false);
    }
  });

  it('merges 3 same-colored shooters in the 5-slot tray, combines ammo, preserves ID/color, and frees 2 slots', () => {
    const controller = new GameController({
      id: 999,
      name: 'Tray Merge Test',
      enableColorMerge: true,
      slotCapacity: 5,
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
    const thirdRes = controller.dispatchShooter(2);
    expect(thirdRes.success).toBe(true);
    expect(thirdRes.events.some((e) => e.type === 'SHOOTERS_MERGED')).toBe(true);

    const occupied = controller.getSlotTray().getOccupiedSlots();
    expect(occupied).toHaveLength(1);
    const vacantCount = controller.getSlotTray().getAllSlots().filter((s) => s.shooter === null).length;
    expect(vacantCount).toBe(4);
    expect(occupied[0].shooter?.id).toBe('s1');
    expect(occupied[0].shooter?.color).toBe('blue');
    expect(occupied[0].shooter?.ammo).toBe(15);
    expect(occupied[0].shooter?.maxAmmo).toBe(15);
  });

  it('does not merge different-colored shooters in the tray', () => {
    const controller = new GameController({
      id: 998,
      name: 'Tray No-Merge Different Colors',
      enableColorMerge: true,
      slotCapacity: 5,
      board: {
        columns: 2,
        rows: 2,
        cubes: [{ id: 'c0', color: 'green', hp: 5, maxHp: 5, col: 0, row: 1, hasKey: true }],
      },
      queue: {
        columnCount: 3,
        stackDepth: 1,
        columns: [
          { shooters: [{ id: 's1', color: 'blue', ammo: 4, maxAmmo: 4 }] },
          { shooters: [{ id: 's2', color: 'red', ammo: 6, maxAmmo: 6 }] },
          { shooters: [{ id: 's3', color: 'yellow', ammo: 5, maxAmmo: 5 }] },
        ],
      },
    });

    controller.dispatchShooter(0);
    controller.dispatchShooter(1);
    const res3 = controller.dispatchShooter(2);
    expect(res3.events.some((e) => e.type === 'SHOOTERS_MERGED')).toBe(false);
    expect(controller.getSlotTray().getOccupiedSlots()).toHaveLength(3);
  });

  it('handles 4+ matching shooters by merging the first 3 and keeping the 4th independent, while preserving queue order and locked columns', () => {
    const controller = new GameController({
      id: 997,
      name: 'Tray 4-Shooter & Locked Column Test',
      enableColorMerge: true,
      slotCapacity: 5,
      board: {
        columns: 2,
        rows: 2,
        cubes: [{ id: 'c0', color: 'green', hp: 5, maxHp: 5, col: 0, row: 1, hasKey: true }],
      },
      queue: {
        columnCount: 5,
        stackDepth: 2,
        columns: [
          {
            shooters: [
              { id: 's1', color: 'blue', ammo: 3, maxAmmo: 3 },
              { id: 's1_b', color: 'red', ammo: 5, maxAmmo: 5 },
            ],
          },
          { shooters: [{ id: 's2', color: 'blue', ammo: 4, maxAmmo: 4 }] },
          { shooters: [{ id: 's3', color: 'blue', ammo: 5, maxAmmo: 5 }] },
          { shooters: [{ id: 's4', color: 'blue', ammo: 6, maxAmmo: 6 }] },
          {
            isLocked: true,
            requiredKeys: 1,
            shooters: [
              { id: 's5_locked', color: 'blue', ammo: 7, maxAmmo: 7 },
              { id: 's6_locked', color: 'yellow', ammo: 8, maxAmmo: 8 },
            ],
          },
        ],
      },
    });

    // Locked column cannot dispatch
    expect(controller.dispatchShooter(4).success).toBe(false);

    controller.dispatchShooter(0);
    controller.dispatchShooter(1);
    controller.dispatchShooter(2);
    // Queue column 0 preserved remaining shooter order
    expect(controller.getQueue().getColumn(0).shooters.map((s) => s.id)).toEqual(['s1_b']);

    // 4th blue shooter dispatches into a free slot without auto-merging (only 2 blue in tray now)
    const res4 = controller.dispatchShooter(3);
    expect(res4.success).toBe(true);
    expect(res4.events.some((e) => e.type === 'SHOOTERS_MERGED')).toBe(false);

    const occupied = controller.getSlotTray().getOccupiedSlots();
    expect(occupied).toHaveLength(2);
    expect(occupied[0].shooter?.id).toBe('s1');
    expect(occupied[0].shooter?.ammo).toBe(12); // 3 + 4 + 5
    expect(occupied[1].shooter?.id).toBe('s4');
    expect(occupied[1].shooter?.ammo).toBe(6);
    expect(controller.getQueue().isColumnLocked(4)).toBe(true);
  });
});
