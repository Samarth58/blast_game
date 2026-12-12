import { describe, it, expect } from 'vitest';
import { GameController } from '../../src/core/GameController';
import { LevelData } from '../../src/core/types';
import { BoardView } from '../../src/presentation/BoardView';
import { QueueView } from '../../src/presentation/QueueView';
import { GameScene } from '../../src/presentation/GameScene';
import { PRESENTATION_LAYOUT } from '../../src/presentation/theme';

function makeLockedKeyLevel(options?: { multiLock?: boolean; withTopQueueKey?: boolean }): LevelData {
  const multiLock = options?.multiLock ?? false;
  const withTopQueueKey = options?.withTopQueueKey ?? false;

  return {
    id: 99,
    name: 'Locked Key Regression Level',
    board: {
      columns: 4,
      rows: 3,
      cubes: [
        { id: 'c_red_key', color: 'red', hp: 1, maxHp: 1, col: 0, row: 2, hasKey: true },
        { id: 'c_blue_1', color: 'blue', hp: 1, maxHp: 1, col: 1, row: 2 },
        { id: 'c_blue_2', color: 'blue', hp: 1, maxHp: 1, col: 1, row: 1 },
        { id: 'c_green_1', color: 'green', hp: 1, maxHp: 1, col: 2, row: 2 },
        ...(multiLock
          ? [{ id: 'c_yellow_key', color: 'yellow', hp: 1, maxHp: 1, col: 3, row: 2, hasKey: true }]
          : []),
      ],
      ...(withTopQueueKey
        ? {
            topQueue: [
              [{ id: 'tq_key', color: 'purple', hp: 1, maxHp: 1, col: 0, row: 0, hasKey: true }],
              [],
              [],
              [],
            ],
          }
        : {}),
    },
    queue: {
      columnCount: 4,
      stackDepth: 2,
      columns: [
        {
          shooters: [{ id: 's_red', color: 'red', ammo: 4, maxAmmo: 4 }],
        },
        {
          isLocked: true,
          requiredKeys: 1,
          collectedKeys: 0,
          shooters: [
            { id: 's_locked_1', color: 'blue', ammo: 5, maxAmmo: 5 },
            { id: 's_locked_1_back', color: 'green', ammo: 5, maxAmmo: 5 },
          ],
        },
        {
          shooters: [{ id: 's_green', color: 'green', ammo: 4, maxAmmo: 4 }],
        },
        {
          ...(multiLock ? { isLocked: true, requiredKeys: 1, collectedKeys: 0 } : {}),
          shooters: [{ id: 's_col3', color: 'yellow', ammo: 4, maxAmmo: 4 }],
        },
      ],
    },
  };
}

describe('Locked Column Key Visibility & Unlocked Shooter Positioning', () => {
  it('renders centered key icon above cube background on initial and topQueue cubes, and removes it on destruction', () => {
    const level = makeLockedKeyLevel({ withTopQueueKey: true });
    const controller = new GameController(level);
    const boardView = new BoardView({
      columns: level.board.columns,
      rows: level.board.rows,
    });
    boardView.setFastMode(true);
    boardView.update(controller.getBoard().getAllCubes());

    // Initial key cube has centered keyIcon above background layer
    const keyCubeSprite = boardView.getCubeSprite('c_red_key');
    expect(keyCubeSprite).toBeDefined();
    const keyIcon = keyCubeSprite!.getChildByLabel('keyIcon');
    expect(keyIcon).not.toBeNull();
    expect(keyIcon!.visible).toBe(true);
    expect(keyIcon!.x).toBeCloseTo(boardView.tileSize / 2, 1);
    expect(keyIcon!.y).toBeCloseTo(boardView.tileSize / 2, 1);
    expect(keyCubeSprite!.getChildIndex(keyIcon!)).toBeGreaterThan(0);

    // Non-key cube has no keyIcon
    const normalCube = boardView.getCubeSprite('c_blue_1');
    expect(normalCube?.getChildByLabel('keyIcon')).toBeNull();

    // Destroy c_red_key -> key cube disappears and topQueue key cube enters with visible keyIcon
    const hamRes = controller.useHammerBooster(0, 2);
    expect(hamRes.success).toBe(true);
    boardView.update(controller.getBoard().getAllCubes());
    boardView.updateAnimations(1);

    expect(boardView.getCubeSprite('c_red_key')).toBeUndefined();
    const topQueueKeySprite = boardView.getCubeSprite('tq_key');
    expect(topQueueKeySprite).toBeDefined();
    const tqKeyIcon = topQueueKeySprite!.getChildByLabel('keyIcon');
    expect(tqKeyIcon).not.toBeNull();
    expect(tqKeyIcon!.visible).toBe(true);
    expect(tqKeyIcon!.x).toBeCloseTo(boardView.tileSize / 2, 1);
    expect(tqKeyIcon!.y).toBeCloseTo(boardView.tileSize / 2, 1);
  });

  it('keeps unlocked front shooter in its exact queue slot (not y=0), removes padlock, and allows dispatch', () => {
    const level = makeLockedKeyLevel();
    const controller = new GameController(level);
    const scene = new GameScene({
      controller,
      coinBalance: 100,
    });

    const queueView = scene.children.find((c) => c instanceof QueueView) as QueueView;
    expect(queueView).toBeDefined();

    const expectedCol1X = queueView.startX + 1 * (queueView.colWidth + queueView.colGap);
    const expectedRow0Y = queueView.startY;

    // Before unlock: column 1 is locked, front shooter is at (expectedCol1X, expectedRow0Y)
    expect(queueView.isColumnLocked(1)).toBe(true);
    const beforeSprite = queueView.getShooterSprite('s_locked_1')!;
    expect(beforeSprite).toBeDefined();
    expect(beforeSprite.x).toBe(expectedCol1X);
    expect(beforeSprite.y).toBe(expectedRow0Y);
    expect(beforeSprite.eventMode).toBe('none');

    // Destroy the key cube -> unlocks column 1
    const hamRes = controller.useHammerBooster(0, 2);
    expect(hamRes.success).toBe(true);
    expect(hamRes.events.some((e) => e.type === 'COLUMN_UNLOCKED' && e.colIndex === 1)).toBe(true);

    scene.handleGameEvents(hamRes.events);
    scene.syncFromController(controller);

    // After unlock: padlock removed, sprite remains at exact queue slot (not y=0 or overlapping board)
    expect(queueView.isColumnLocked(1)).toBe(false);
    const afterSprite = queueView.getShooterSprite('s_locked_1')!;
    expect(afterSprite).toBeDefined();
    expect(afterSprite.x).toBe(expectedCol1X);
    expect(afterSprite.y).toBe(expectedRow0Y);
    expect(afterSprite.y).toBeGreaterThanOrEqual(PRESENTATION_LAYOUT.queueBounds.y);
    expect(afterSprite.alpha).toBe(1);
    expect(afterSprite.eventMode).toBe('static');
    expect(afterSprite.cursor).toBe('pointer');

    // Dispatching the unlocked shooter succeeds normally
    const dispatchRes = controller.dispatchShooter(1);
    expect(dispatchRes.success).toBe(true);
    expect(controller.getSlotTray().getOccupiedSlots()[0].shooter?.id).toBe('s_locked_1');

    scene.destroy({ children: true });
  });

  it('unlocks multiple locked columns cleanly when all keys are cleared while preserving queue coordinates', () => {
    const level = makeLockedKeyLevel({ multiLock: true });
    const controller = new GameController(level);
    const queueView = new QueueView({
      columnCount: level.queue.columnCount,
      stackDepth: level.queue.stackDepth,
    });
    queueView.setFastMode(true);
    queueView.update(controller.getQueue().getAllColumns());

    expect(queueView.isColumnLocked(1)).toBe(true);
    expect(queueView.isColumnLocked(3)).toBe(true);

    // Clear first key only -> columns stay locked under all-keys-cleared rule
    controller.useHammerBooster(0, 2);
    queueView.update(controller.getQueue().getAllColumns());
    expect(queueView.isColumnLocked(1)).toBe(true);
    expect(queueView.isColumnLocked(3)).toBe(true);

    // Clear second key -> both columns unlock at exact row-0 Y
    const secondRes = controller.useHammerBooster(3, 2);
    expect(secondRes.events.filter((e) => e.type === 'COLUMN_UNLOCKED').map((e) => e.colIndex)).toEqual([1, 3]);
    queueView.update(controller.getQueue().getAllColumns());

    expect(queueView.isColumnLocked(1)).toBe(false);
    expect(queueView.isColumnLocked(3)).toBe(false);

    const s1 = queueView.getShooterSprite('s_locked_1')!;
    const s3 = queueView.getShooterSprite('s_col3')!;
    expect(s1.y).toBe(queueView.startY);
    expect(s3.y).toBe(queueView.startY);
    expect(s1.eventMode).toBe('static');
    expect(s3.eventMode).toBe('static');

    expect(controller.dispatchShooter(1).success).toBe(true);
    expect(controller.dispatchShooter(3).success).toBe(true);
  });
});
