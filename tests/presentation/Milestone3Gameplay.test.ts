import { describe, it, expect } from 'vitest';
import { QueueView } from '../../src/presentation/QueueView';
import { BulletView } from '../../src/presentation/BulletView';
import { BoardView } from '../../src/presentation/BoardView';
import { GameScene } from '../../src/presentation/GameScene';
import { GameController } from '../../src/core/GameController';
import { SCRIPTED_LEVEL } from '../fixtures/scriptedLevel';
import { Bullet } from '../../src/core/types';

describe('Milestone 3 Gameplay & Presentation', () => {
  it('enables pointer interaction on head queue shooters and emits dispatch event on pointerdown', () => {
    const queueView = new QueueView({ columnCount: 2, stackDepth: 2 });
    let dispatchedCol = -1;
    queueView.on('dispatch', (colIdx: number) => {
      dispatchedCol = colIdx;
    });

    queueView.update([
      {
        shooters: [
          { id: 's_0', color: 'blue', ammo: 20, maxAmmo: 20 },
          { id: 's_1', color: 'yellow', ammo: 20, maxAmmo: 20 },
        ],
      },
      {
        isLocked: true,
        shooters: [{ id: 's_locked', color: 'red', ammo: 20, maxAmmo: 20 }],
      },
    ]);

    const headSprite = queueView.getShooterSprite('s_0')!;
    expect(headSprite).toBeDefined();
    expect(headSprite.eventMode).toBe('static');
    expect(headSprite.cursor).toBe('pointer');

    // Behind shooter should NOT be interactive
    const behindSprite = queueView.getShooterSprite('s_1')!;
    expect(behindSprite.eventMode).toBe('none');

    // Locked shooter should NOT be interactive
    const lockedSprite = queueView.getShooterSprite('s_locked')!;
    expect(lockedSprite.eventMode).toBe('none');

    // Simulate pointerdown on head sprite
    headSprite.emit('pointerdown' as any);
    expect(dispatchedCol).toBe(0);
  });

  it('unmasks revealed mystery shooter by recreating sprite and removing question mark', () => {
    const queueView = new QueueView({ columnCount: 1, stackDepth: 2 });

    // Step 1: Shooter rendered as mystery block
    queueView.update([
      {
        shooters: [
          { id: 's_myst', color: 'purple', ammo: 20, maxAmmo: 20, isMystery: true },
        ],
      },
    ]);

    const mystSprite = queueView.getShooterSprite('s_myst')!;
    expect(mystSprite).toBeDefined();
    // Mystery sprite has '?' Text child
    const hasQuestionMark = mystSprite.children.some((c: any) => c.text === '?');
    expect(hasQuestionMark).toBe(true);

    // Step 2: Shooter unmasked (isMystery becomes false)
    queueView.update([
      {
        shooters: [
          { id: 's_myst', color: 'purple', ammo: 20, maxAmmo: 20, isMystery: false },
        ],
      },
    ]);

    const unmaskedSprite = queueView.getShooterSprite('s_myst')!;
    expect(unmaskedSprite).toBeDefined();
    const hasQuestionMarkAfter = unmaskedSprite.children.some((c: any) => c.text === '?');
    expect(hasQuestionMarkAfter).toBe(false);
  });

  it('renders and cleans up in-flight projectiles in BulletView', () => {
    const boardView = new BoardView({ columns: 4, rows: 4 });
    const bulletView = new BulletView();

    const bullets: Bullet[] = [
      {
        id: 'b_1',
        slotIndex: 0,
        shooterId: 's_1',
        color: 'yellow',
        targetCubeId: 'c_0',
        x: 0,
        y: 2,
        startX: 0,
        startY: 4,
        targetX: 0,
        targetY: 0,
        progress: 0.5,
        progressPerTick: 0.1,
      },
    ];

    bulletView.update(bullets, boardView);
    expect(bulletView.getActiveBulletCount()).toBe(1);

    // Expect pixel coordinates centered on board tile
    const expectedX = boardView.gridStartX + 0 * (boardView.tileSize + boardView.gap) + boardView.tileSize / 2;
    const expectedY = boardView.gridStartY + 2 * (boardView.tileSize + boardView.gap) + boardView.tileSize / 2;

    const sprite = bulletView.children[0];
    expect(sprite.x).toBe(expectedX);
    expect(sprite.y).toBe(expectedY);

    // Bullet impacts and terminates
    bulletView.update([], boardView);
    expect(bulletView.getActiveBulletCount()).toBe(0);
  });

  it('coordinates dispatch from QueueView into SlotTrayView within GameScene', () => {
    const controller = new GameController(SCRIPTED_LEVEL);
    const scene = new GameScene({ controller });

    expect(scene.slotTrayView.getOccupiedCount()).toBe(0);

    // Dispatch column 0 shooter via queueView pointerdown
    const col0Head = scene.queueView.getShooterSprite('q_0_0')!;
    expect(col0Head).toBeDefined();

    col0Head.emit('pointerdown' as any);

    // Shooter must now occupy slot 0 in trayView
    expect(scene.slotTrayView.getOccupiedCount()).toBe(1);
    expect(scene.slotTrayView.getShooterSprite(0)).toBeDefined();
  });
});
