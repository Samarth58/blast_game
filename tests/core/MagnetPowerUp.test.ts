import { describe, it, expect } from 'vitest';
import { GameController } from '../../src/core/GameController';
import { LevelData } from '../../src/core/types';
import { DEFAULT_MAGNET_CONFIG } from '../../src/config/boosterConfig';

function makeLevel(id: number, cubes: LevelData['board']['cubes']): LevelData {
  return {
    id,
    name: `Level ${id}`,
    enableColorMerge: id >= 11,
    board: {
      columns: 5,
      rows: 5,
      cubes,
    },
    queue: {
      columnCount: 1,
      stackDepth: 1,
      columns: [
        {
          shooters: [{ id: 's1', color: 'red', ammo: 10, maxAmmo: 10 }],
        },
      ],
    },
  };
}

describe('Magnet Power-Up (Level 11+)', () => {
  it('activates magnet and attracts 3 same-colored discs within radius without triggering board-disc merge', () => {
    const level = makeLevel(11, [
      { id: 'r1', color: 'red', hp: 1, maxHp: 1, col: 0, row: 4 },
      { id: 'r2', color: 'red', hp: 1, maxHp: 1, col: 2, row: 4 },
      { id: 'r3', color: 'red', hp: 1, maxHp: 1, col: 1, row: 2 },
    ]);

    const controller = new GameController(level);
    controller.dispatchShooter(0);

    const res = controller.useMagnetBooster();
    expect(res.success).toBe(true);
    expect(controller.isMagnetActive()).toBe(true);
    expect(res.events.some((e) => e.type === 'MAGNET_ACTIVATED')).toBe(true);
    expect(res.events.some((e) => e.type === 'DISCS_ATTRACTED')).toBe(true);
    expect(res.events.some((e) => e.type === 'CUBES_MERGED')).toBe(false);
    expect(controller.getBoard().getRemainingCubeCount()).toBe(3);
  });

  it('keeps different-colored discs separate and never merges them', () => {
    const level = makeLevel(11, [
      { id: 'r1', color: 'red', hp: 1, maxHp: 1, col: 0, row: 4 },
      { id: 'b1', color: 'blue', hp: 1, maxHp: 1, col: 1, row: 4 },
      { id: 'y1', color: 'yellow', hp: 1, maxHp: 1, col: 2, row: 4 },
    ]);

    const controller = new GameController(level);
    controller.dispatchShooter(0);

    const res = controller.useMagnetBooster();
    expect(res.success).toBe(true);
    expect(res.events.some((e) => e.type === 'CUBES_MERGED')).toBe(false);
    expect(controller.getBoard().getRemainingCubeCount()).toBe(3);
  });

  it('attracts 2-disc groups without merging them', () => {
    const level = makeLevel(11, [
      { id: 'r1', color: 'red', hp: 1, maxHp: 1, col: 0, row: 4 },
      { id: 'r2', color: 'red', hp: 1, maxHp: 1, col: 2, row: 4 },
    ]);

    const controller = new GameController(level);
    controller.dispatchShooter(0);

    const res = controller.useMagnetBooster();
    expect(res.success).toBe(true);
    expect(res.events.some((e) => e.type === 'DISCS_ATTRACTED')).toBe(true);
    expect(res.events.some((e) => e.type === 'CUBES_MERGED')).toBe(false);
    expect(controller.getBoard().getRemainingCubeCount()).toBe(2);
  });

  it('handles groups larger than 3 without losing, duplicating, or auto-merging discs', () => {
    const level = makeLevel(11, [
      { id: 'r1', color: 'red', hp: 1, maxHp: 1, col: 0, row: 4 },
      { id: 'r2', color: 'red', hp: 1, maxHp: 1, col: 1, row: 4 },
      { id: 'r3', color: 'red', hp: 1, maxHp: 1, col: 3, row: 4 },
      { id: 'r4', color: 'red', hp: 1, maxHp: 1, col: 2, row: 3 },
    ]);

    const controller = new GameController(level);
    controller.dispatchShooter(0);

    const res = controller.useMagnetBooster();
    expect(res.success).toBe(true);
    expect(res.events.some((e) => e.type === 'CUBES_MERGED')).toBe(false);
    // Board-disc auto-merge is disabled: all 4 discs remain independent
    expect(controller.getBoard().getRemainingCubeCount()).toBe(4);
  });

  it('respects obstacles and board boundaries', () => {
    const level = makeLevel(11, [
      { id: 'obs', color: 'darkGray', hp: 5, maxHp: 5, col: 1, row: 3, width: 2, height: 2, isObstacle: true },
      { id: 'r1', color: 'red', hp: 1, maxHp: 1, col: 0, row: 4 },
      { id: 'r2', color: 'red', hp: 1, maxHp: 1, col: 3, row: 4 },
    ]);

    const controller = new GameController(level);
    controller.dispatchShooter(0);

    const res = controller.useMagnetBooster();
    expect(res.success).toBe(true);
    // Obstacle must remain untouched at (1, 3)
    const obs = controller.getBoard().getCube('obs');
    expect(obs).not.toBeNull();
    expect(obs!.col).toBe(1);
    expect(obs!.row).toBe(3);
  });

  it('prevents duplicate activation while magnet is already active and expires after duration', () => {
    const level = makeLevel(11, [
      { id: 'b1', color: 'blue', hp: 5, maxHp: 5, col: 0, row: 4 },
    ]);

    const controller = new GameController(level);
    controller.dispatchShooter(0);

    expect(controller.useMagnetBooster().success).toBe(true);
    expect(controller.isMagnetActive()).toBe(true);
    // Duplicate activation must fail
    expect(controller.useMagnetBooster().success).toBe(false);

    // Advance ticks past durationMs
    const durationTicks = Math.round((DEFAULT_MAGNET_CONFIG.durationMs / 1000) * 60);
    let expired = false;
    for (let i = 0; i <= durationTicks + 2; i++) {
      const evts = controller.tick();
      if (evts.some((e) => e.type === 'MAGNET_EXPIRED')) {
        expired = true;
        break;
      }
    }
    expect(expired).toBe(true);
    expect(controller.isMagnetActive()).toBe(false);
  });

  it('leaves Levels 1-10 magnet behavior unchanged', () => {
    const level10 = makeLevel(10, [
      { id: 'r1', color: 'red', hp: 1, maxHp: 1, col: 0, row: 4 },
      { id: 'r2', color: 'red', hp: 1, maxHp: 1, col: 1, row: 4 },
      { id: 'r3', color: 'red', hp: 1, maxHp: 1, col: 2, row: 4 },
    ]);

    const controller = new GameController(level10);
    controller.dispatchShooter(0);

    const res = controller.useMagnetBooster();
    expect(res.success).toBe(true);
    expect(controller.isMagnetActive()).toBe(false);
    expect(res.events.some((e) => e.type === 'MAGNET_ACTIVATED')).toBe(false);
    expect(res.events.some((e) => e.type === 'CUBE_DESTROYED')).toBe(true);
  });
});
