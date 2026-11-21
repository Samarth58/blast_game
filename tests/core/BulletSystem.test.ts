import { describe, it, expect } from 'vitest';
import { BulletSystem } from '../../src/core/BulletSystem';
import { BoardModel } from '../../src/core/BoardModel';
import { DEFAULT_GAME_CONFIG } from '../../src/config/gameConfig';
import { CubeDef } from '../../src/core/types';

describe('BulletSystem', () => {
  it('spawns bullets and advances them toward target', () => {
    const config = { ...DEFAULT_GAME_CONFIG, bulletSpeedTilesPerSec: 60 }; // 1 tile per tick
    const system = new BulletSystem(config);

    const cubes: CubeDef[] = [
      { id: 'c_0_0', color: 'blue', hp: 2, maxHp: 2, col: 0, row: 0 },
    ];
    const board = new BoardModel({ columns: 5, rows: 5 }, cubes, false);

    const { bullet, event } = system.spawnBullet(
      0,
      5,
      's1',
      'blue',
      cubes[0],
      board.columns,
      board.rows
    );

    expect(system.getActiveBullets()).toHaveLength(1);
    expect(bullet.progress).toBe(0);
    expect(event.type).toBe('BULLET_FIRED');

    // Advance simulation until bullet reaches target
    let hitEventFound = false;
    for (let t = 0; t < 30; t++) {
      const stepEvents = system.update(board, 5);
      if (stepEvents.some((e) => e.type === 'BULLET_HIT')) {
        hitEventFound = true;
        break;
      }
    }

    expect(hitEventFound).toBe(true);
    expect(board.getCube('c_0_0')?.hp).toBe(1);
    expect(system.getActiveBullets()).toHaveLength(0);
  });

  it('retargets in-flight bullet if original target is destroyed mid-air', () => {
    const config = {
      ...DEFAULT_GAME_CONFIG,
      inFlightRetarget: true,
      bulletSpeedTilesPerSec: 1, // Slow bullets to catch mid-air
    };
    const system = new BulletSystem(config);

    const cubes: CubeDef[] = [
      { id: 'target_1', color: 'blue', hp: 1, maxHp: 1, col: 0, row: 0 },
      { id: 'target_2', color: 'blue', hp: 1, maxHp: 1, col: 1, row: 0 },
    ];
    const board = new BoardModel({ columns: 5, rows: 5 }, cubes, false);

    // Spawn bullet targeting target_1
    const { bullet } = system.spawnBullet(
      0,
      5,
      's1',
      'blue',
      cubes[0],
      board.columns,
      board.rows
    );

    expect(bullet.targetCubeId).toBe('target_1');

    // Destroy target_1 directly while bullet is in-flight
    board.damageCube('target_1', 1);
    expect(board.getCube('target_1')?.hp).toBe(0);

    // Update bullet system: should retarget to target_2
    const events = system.update(board, 5);
    const retargetEvent = events.find((e) => e.type === 'TARGET_RETARGETED');

    expect(retargetEvent).toBeDefined();
    if (retargetEvent && retargetEvent.type === 'TARGET_RETARGETED') {
      expect(retargetEvent.oldTargetId).toBe('target_1');
      expect(retargetEvent.newTargetId).toBe('target_2');
    }
  });
});
