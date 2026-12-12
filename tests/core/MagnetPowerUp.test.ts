import { describe, it, expect, beforeEach } from 'vitest';
import { GameController } from '../../src/core/GameController';
import { LevelData } from '../../src/core/types';
import { BOOSTER_DEFINITIONS, isBoosterUnlocked } from '../../src/config/boosterConfig';
import { StorageService } from '../../src/storage/StorageService';
import { GameScene } from '../../src/presentation/GameScene';
import { QueueView } from '../../src/presentation/QueueView';

function makeMagnetTestLevel(
  id: number,
  columns: LevelData['queue']['columns'],
  hasLockedKey = false
): LevelData {
  return {
    id,
    name: `Magnet Test Level ${id}`,
    enableColorMerge: id >= 11,
    board: {
      columns: 5,
      rows: 5,
      cubes: [
        { id: 'c1', color: 'red', hp: 2, maxHp: 2, col: 0, row: 4, ...(hasLockedKey ? { hasKey: true } : {}) },
        { id: 'c2', color: 'blue', hp: 2, maxHp: 2, col: 1, row: 4 },
        { id: 'c3', color: 'red', hp: 2, maxHp: 2, col: 2, row: 4 },
        { id: 'c4', color: 'red', hp: 2, maxHp: 2, col: 3, row: 4 },
      ],
    },
    queue: {
      columnCount: columns.length,
      stackDepth: 4,
      columns,
    },
  };
}

describe('Shooter Magnet Booster & Level 7 Unlock', () => {
  let storage: StorageService;

  beforeEach(() => {
    const store = new Map<string, string>();
    storage = new StorageService({
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    });
    storage.resetProgression();
  });

  it('locks Magnet before Level 7 and unlocks it at Level 7 without resetting existing inventory', () => {
    expect(BOOSTER_DEFINITIONS.magnet.unlockLevel).toBe(7);

    for (let lvl = 1; lvl <= 6; lvl++) {
      expect(isBoosterUnlocked('magnet', lvl, lvl)).toBe(false);
    }
    expect(isBoosterUnlocked('magnet', 7, 7)).toBe(true);
    expect(isBoosterUnlocked('magnet', 2, 7)).toBe(true);

    // Completing levels 1..5 must not grant magnet starter charges
    for (let lvl = 1; lvl <= 5; lvl++) {
      storage.recordLevelResult(lvl, 1000, 3);
      expect(storage.getBoosterCount('magnet')).toBe(0);
    }

    // Unlocking Level 7 grants 1 starter magnet charge
    storage.recordLevelResult(6, 1000, 3);
    expect(storage.getBoosterCount('magnet')).toBe(1);

    // Existing saved charges are preserved
    storage.addBooster('magnet', 2);
    expect(storage.getBoosterCount('magnet')).toBe(3);
  });

  it('moves a deeper shooter to the front, preserving ID, color, ammo, and relative order of others', () => {
    const level = makeMagnetTestLevel(7, [
      {
        shooters: [
          { id: 's0', color: 'red', ammo: 4, maxAmmo: 4 },
          { id: 's1', color: 'blue', ammo: 6, maxAmmo: 6 },
          { id: 's2', color: 'green', ammo: 3, maxAmmo: 3 },
          { id: 's3', color: 'yellow', ammo: 5, maxAmmo: 5 },
        ],
      },
      {
        shooters: [
          { id: 'b0', color: 'purple', ammo: 2, maxAmmo: 2 },
        ],
      },
    ]);

    const controller = new GameController(level);
    const cubesBefore = controller.getBoard().getAllCubes().map((c) => ({ ...c }));

    const res = controller.useMagnetBooster('s2');
    expect(res.success).toBe(true);
    expect(res.events).toHaveLength(1);
    expect(res.events[0].type).toBe('SHOOTER_MAGNETIZED');

    const col0 = controller.getQueue().getColumn(0).shooters;
    expect(col0.map((s) => s.id)).toEqual(['s2', 's0', 's1', 's3']);
    expect(col0[0]).toMatchObject({ id: 's2', color: 'green', ammo: 3, maxAmmo: 3 });

    // No board cubes destroyed or merged
    const cubesAfter = controller.getBoard().getAllCubes().map((c) => ({ ...c }));
    expect(cubesAfter).toEqual(cubesBefore);
  });

  it('supports selecting a shooter in a locked column while keeping the column locked', () => {
    const level = makeMagnetTestLevel(
      8,
      [
        {
          isLocked: true,
          requiredKeys: 1,
          shooters: [
            { id: 'l0', color: 'red', ammo: 4, maxAmmo: 4 },
            { id: 'l1', color: 'cyan', ammo: 7, maxAmmo: 7 },
            { id: 'l2', color: 'yellow', ammo: 5, maxAmmo: 5 },
          ],
        },
      ],
      true
    );

    const controller = new GameController(level);
    expect(controller.getQueue().isColumnLocked(0)).toBe(true);

    const res = controller.useMagnetBooster('l2');
    expect(res.success).toBe(true);

    const col0 = controller.getQueue().getColumn(0);
    expect(col0.isLocked).toBe(true);
    expect(col0.shooters.map((s) => s.id)).toEqual(['l2', 'l0', 'l1']);
    expect(controller.getQueue().canDispatch(0)).toBe(false);
  });

  it('works consistently across Level 7, Level 11, and Level 20 without board-cube side effects', () => {
    for (const lvlId of [7, 11, 20]) {
      const level = makeMagnetTestLevel(lvlId, [
        {
          shooters: [
            { id: 'a0', color: 'red', ammo: 4, maxAmmo: 4 },
            { id: 'a1', color: 'blue', ammo: 5, maxAmmo: 5 },
          ],
        },
      ]);
      const controller = new GameController(level);
      const beforeCount = controller.getBoard().getRemainingCubeCount();
      const beforeHp = controller.getRemainingTargetUnits();

      const res = controller.useMagnetBooster('a1');
      expect(res.success).toBe(true);
      expect(controller.getQueue().getColumn(0).shooters.map((s) => s.id)).toEqual(['a1', 'a0']);
      expect(controller.getBoard().getRemainingCubeCount()).toBe(beforeCount);
      expect(controller.getRemainingTargetUnits()).toBe(beforeHp);
    }
  });

  it('enters selection mode, cancels via Red X without consuming a charge, and consumes 1 charge on selection', () => {
    storage.addBooster('magnet', 2);
    const level = makeMagnetTestLevel(7, [
      {
        shooters: [
          { id: 'q0', color: 'red', ammo: 4, maxAmmo: 4 },
          { id: 'q1', color: 'blue', ammo: 6, maxAmmo: 6 },
          { id: 'q2', color: 'yellow', ammo: 5, maxAmmo: 5 },
        ],
      },
    ]);

    const controller = new GameController(level);
    const scene = new GameScene({
      controller,
      coinBalance: 200,
      storageService: storage,
      highestUnlockedLevel: 7,
    });

    const dock = scene.getChildByLabel('boosterDock');
    const magnetBtn = dock?.getChildByLabel('booster_magnet');
    expect(magnetBtn).toBeDefined();

    // 1. Activate Magnet -> enters shooter-selection mode, hint + Red X visible
    magnetBtn!.emit('pointerup', {} as never);
    const hint = scene.getChildByLabel('boosterHint');
    expect(hint).not.toBeNull();
    const cancelBtn = hint?.getChildByLabel('boosterCancelButton');
    expect(cancelBtn).toBeDefined();

    const queueView = scene.children.find((c) => c instanceof QueueView) as QueueView;
    expect(queueView.isMagnetTargeting()).toBe(true);

    // 2. Cancel via Red X -> restores normal gameplay, consumes 0 charges
    cancelBtn!.emit('pointerdown', {} as never);
    expect(queueView.isMagnetTargeting()).toBe(false);
    expect(scene.getChildByLabel('boosterHint')).toBeNull();
    expect(storage.getBoosterCount('magnet')).toBe(2);
    expect(controller.getQueue().getColumn(0).shooters.map((s) => s.id)).toEqual(['q0', 'q1', 'q2']);

    // 3. Activate again and select q2 -> moves q2 to front and consumes exactly 1 charge
    scene.getChildByLabel('boosterDock')?.getChildByLabel('booster_magnet')?.emit('pointerup', {} as never);
    const q2Sprite = queueView.getShooterSprite('q2');
    expect(q2Sprite).toBeDefined();
    expect(q2Sprite?.eventMode).toBe('static');
    q2Sprite!.emit('pointerdown', {} as never);

    expect(storage.getBoosterCount('magnet')).toBe(1);
    expect(queueView.isMagnetTargeting()).toBe(false);
    expect(controller.getQueue().getColumn(0).shooters.map((s) => s.id)).toEqual(['q2', 'q0', 'q1']);

    scene.destroy({ children: true });
  });
});
