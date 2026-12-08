import { describe, it, expect } from 'vitest';
import { Container } from 'pixi.js';
import { BulletView } from '../../src/presentation/BulletView';
import { BoardView } from '../../src/presentation/BoardView';
import { SlotTrayView } from '../../src/presentation/SlotTrayView';
import { GraphicAssets } from '../../src/presentation/GraphicAssets';
import { Bullet } from '../../src/core/types';

describe('BulletOriginAndSnowball Regression', () => {
  it('originates bullets from the actual SlotTrayView shooter position rather than boardView logical coordinates', () => {
    const root = new Container();
    const boardView = new BoardView({ columns: 8, rows: 8 });
    boardView.x = 20;
    boardView.y = 80;
    const slotTrayView = new SlotTrayView({
      capacity: 5,
    });
    slotTrayView.y = 460;
    const bulletView = new BulletView();

    root.addChild(boardView);
    root.addChild(slotTrayView);
    root.addChild(bulletView);

    // Populate slot 0 and slot 4 with shooters
    slotTrayView.update([
      { slotIndex: 0, shooter: { id: 's0', color: 'blue', ammo: 10, maxAmmo: 10 }, shotsFired: 0, ticksUntilNextShot: 0 },
      { slotIndex: 1, shooter: null, shotsFired: 0, ticksUntilNextShot: 0 },
      { slotIndex: 2, shooter: null, shotsFired: 0, ticksUntilNextShot: 0 },
      { slotIndex: 3, shooter: null, shotsFired: 0, ticksUntilNextShot: 0 },
      { slotIndex: 4, shooter: { id: 's4', color: 'red', ammo: 10, maxAmmo: 10 }, shotsFired: 0, ticksUntilNextShot: 0 },
    ]);

    const bullet0: Bullet = {
      id: 'b_1',
      slotIndex: 0,
      shooterId: 's0',
      color: 'blue',
      targetCubeId: 'c_0_0',
      x: 0,
      y: 8.8,
      startX: 0,
      startY: 8.8,
      targetX: 2,
      targetY: 1,
      progress: 0,
      progressPerTick: 0.1,
    };

    bulletView.update([bullet0], boardView, slotTrayView);

    const shooter0 = slotTrayView.getShooterSprite(0)!;
    const expectedOrigin0 = bulletView.toLocal(shooter0.getGlobalPosition());
    const sprite0 = bulletView.children[0];

    expect(sprite0.x).toBeCloseTo(expectedOrigin0.x, 1);
    expect(sprite0.y).toBeCloseTo(expectedOrigin0.y, 1);

    // Switch to slot 4 shooter
    const bullet4: Bullet = {
      ...bullet0,
      id: 'b_2',
      slotIndex: 4,
      shooterId: 's4',
      color: 'red',
    };

    bulletView.update([bullet4], boardView, slotTrayView);

    const shooter4 = slotTrayView.getShooterSprite(4)!;
    const expectedOrigin4 = bulletView.toLocal(shooter4.getGlobalPosition());
    const sprite4 = bulletView.children[0];

    expect(sprite4.x).toBeCloseTo(expectedOrigin4.x, 1);
    expect(sprite4.y).toBeCloseTo(expectedOrigin4.y, 1);
    expect(expectedOrigin4.x).not.toBeCloseTo(expectedOrigin0.x, 1);
  });

  it('arrives at the exact target cube center in world/local space when progress reaches 1', () => {
    const root = new Container();
    const boardView = new BoardView({ columns: 6, rows: 6 });
    boardView.x = 40;
    boardView.y = 100;
    const slotTrayView = new SlotTrayView({
      capacity: 3,
    });
    slotTrayView.x = 20;
    slotTrayView.y = 450;
    const bulletView = new BulletView();

    root.addChild(boardView);
    root.addChild(slotTrayView);
    root.addChild(bulletView);

    slotTrayView.update([
      { slotIndex: 0, shooter: null, shotsFired: 0, ticksUntilNextShot: 0 },
      { slotIndex: 1, shooter: { id: 's1', color: 'yellow', ammo: 5, maxAmmo: 5 }, shotsFired: 0, ticksUntilNextShot: 0 },
      { slotIndex: 2, shooter: null, shotsFired: 0, ticksUntilNextShot: 0 },
    ]);

    const bullet: Bullet = {
      id: 'b_target',
      slotIndex: 1,
      shooterId: 's1',
      color: 'yellow',
      targetCubeId: 'c_3_2',
      x: 3,
      y: 2,
      startX: 2.5,
      startY: 6.8,
      targetX: 3,
      targetY: 2,
      progress: 1.0,
      progressPerTick: 0.1,
    };

    bulletView.update([bullet], boardView, slotTrayView);

    const expectedTargetLocal = bulletView.toLocal(
      boardView.toGlobal({
        x: boardView.gridStartX + 3 * (boardView.tileSize + boardView.gap) + boardView.tileSize / 2,
        y: boardView.gridStartY + 2 * (boardView.tileSize + boardView.gap) + boardView.tileSize / 2,
      })
    );

    const sprite = bulletView.children[0];
    expect(sprite.x).toBeCloseTo(expectedTargetLocal.x, 1);
    expect(sprite.y).toBeCloseTo(expectedTargetLocal.y, 1);
  });

  it('provides distinct circular snowball contexts for each shooter color', () => {
    const colors = ['blue', 'red', 'yellow', 'green', 'purple'] as const;
    const contexts = colors.map((c) => GraphicAssets.getBulletContext(c));
    const unique = new Set(contexts);
    expect(unique.size).toBe(colors.length);
  });
});
