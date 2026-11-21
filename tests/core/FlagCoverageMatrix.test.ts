import { describe, it, expect } from 'vitest';
import { GameController } from '../../src/core/GameController';
import { LevelData } from '../../src/core/types';
import { BulletSystem } from '../../src/core/BulletSystem';
import { BoardModel } from '../../src/core/BoardModel';
import { DEFAULT_GAME_CONFIG } from '../../src/config/gameConfig';

describe('Flag Coverage Matrix (Non-Default Value Testing)', () => {
  const baseLevel: LevelData = {
    id: 100,
    name: 'Coverage Level',
    board: {
      columns: 3,
      rows: 2,
      cubes: [
        { id: 'c1', color: 'yellow', hp: 2, maxHp: 2, col: 0, row: 0 },
        { id: 'c2', color: 'yellow', hp: 1, maxHp: 1, col: 1, row: 0 },
      ],
    },
    queue: {
      columnCount: 2,
      stackDepth: 2,
      columns: [
        {
          shooters: [
            { id: 's1', color: 'yellow', ammo: 2, maxAmmo: 2 },
            { id: 's2', color: 'yellow', ammo: 2, maxAmmo: 2, isMystery: true, mysteryRevealedColor: 'blue' },
          ],
        },
        { shooters: [] },
      ],
    },
  };

  it('covers inFlightRetarget=false (bullet does not retarget when target is destroyed mid-air)', () => {
    const config = {
      ...DEFAULT_GAME_CONFIG,
      inFlightRetarget: false,
      bulletSpeedTilesPerSec: 1, // Slow bullets to catch mid-air
    };
    const system = new BulletSystem(config);
    const board = new BoardModel(
      { columns: 3, rows: 2 },
      [
        { id: 't1', color: 'blue', hp: 1, maxHp: 1, col: 0, row: 0 },
        { id: 't2', color: 'blue', hp: 1, maxHp: 1, col: 1, row: 0 },
      ],
      false
    );

    const { bullet } = system.spawnBullet(0, 3, 's1', 'blue', board.getCube('t1')!, 3, 2);
    expect(bullet.targetCubeId).toBe('t1');

    // Destroy target mid-air
    board.damageCube('t1', 1);

    // Update with inFlightRetarget=false
    const events = system.update(board, 3);
    const retargetEvent = events.find((e) => e.type === 'TARGET_RETARGETED');

    // Should NOT retarget
    expect(retargetEvent).toBeUndefined();
    expect(bullet.targetCubeId).toBe('t1');
  });

  it('covers ammoExhaustionLoss=false (no game loss when ammo is exhausted if rule is disabled)', () => {
    const controller = new GameController(baseLevel, {
      ammoExhaustionLoss: false,
      bulletSpeedTilesPerSec: 60,
      fireRatePerSec: 30,
    });

    controller.dispatchShooter(0);

    for (let t = 0; t < 60; t++) {
      controller.tick();
    }

    // Ammo is exhausted, but ammoExhaustionLoss is false -> status remains PLAYING
    expect(controller.getSlotTray().isEmpty()).toBe(true);
    expect(controller.getStatus()).toBe('PLAYING');
  });

  it('covers counterSemantics="destruction-work"', () => {
    const controller = new GameController(baseLevel, {
      counterSemantics: 'destruction-work',
    });
    // Total HP = 2 + 1 = 3
    expect(controller.getRemainingTargetUnits()).toBe(3);
  });

  it('covers slotCapacity=3 (non-default tray size)', () => {
    const controller = new GameController(baseLevel, {
      slotCapacity: 3,
    });
    expect(controller.getSlotTray().capacity).toBe(3);
    expect(controller.getSlotTray().getAllSlots()).toHaveLength(3);
  });

  it('covers contentionPolicy="distribute" and rejects unapproved "first-claims"', () => {
    const ctrlDist = new GameController(baseLevel, { contentionPolicy: 'distribute' });
    expect(ctrlDist.config.contentionPolicy).toBe('distribute');

    expect(() => new GameController(baseLevel, { contentionPolicy: 'first-claims' as any })).toThrow(
      /Invalid contentionPolicy: "first-claims"/
    );
  });
});
