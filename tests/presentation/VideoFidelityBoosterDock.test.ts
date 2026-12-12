import { describe, it, expect } from 'vitest';
import { GameController } from '../../src/core/GameController';
import { GameScene } from '../../src/presentation/GameScene';
import { SCRIPTED_LEVEL } from '../fixtures/scriptedLevel';
import { PLAYABLE_LEVELS } from '../../src/levels/levelData';
import { TASTE_COLORS } from '../../src/presentation/theme';

describe('VideoFidelity (Original Mobile Recreation)', () => {
  it('calibrates color tokens to match video-verified RGB clusters', () => {
    expect(TASTE_COLORS.yellow.primary).toBe(0xffc531);
    expect(TASTE_COLORS.red.primary).toBe(0xd8314a);
    expect(TASTE_COLORS.blue.primary).toBe(0x238ff5);
    expect(TASTE_COLORS.purple.primary).toBe(0x7c3fe8);
    expect(TASTE_COLORS.cyan.primary).toBe(0x3ce4e6);
  });

  it('hides booster dock on Level 1 onboarding and mounts circular Magnet/Hammer/Wand dock when unlocked', () => {
    const lvl1Controller = new GameController(PLAYABLE_LEVELS[0]);
    const lvl1Scene = new GameScene({
      controller: lvl1Controller,
      coinBalance: 500,
    });
    expect(lvl1Scene.getChildByLabel('boosterDock')).toBeNull();
    expect(lvl1Scene.getChildByLabel('level1Tutorial')).not.toBeNull();

    const lvl3Controller = new GameController(PLAYABLE_LEVELS[2]);
    const lvl3Scene = new GameScene({
      controller: lvl3Controller,
      coinBalance: 500,
      highestUnlockedLevel: 7,
    });
    const dock = lvl3Scene.getChildByLabel('boosterDock');
    expect(dock).not.toBeNull();
    expect(dock?.getChildByLabel('booster_magnet')).not.toBeNull();
    expect(dock?.getChildByLabel('booster_hammer')).not.toBeNull();
    expect(dock?.getChildByLabel('booster_wand')).not.toBeNull();
  });

  it('executes real Magnet, Hammer, and Wand gameplay effects on the board', () => {
    const controller = new GameController(SCRIPTED_LEVEL);
    const beforeHp = controller.getRemainingTargetUnits();

    const magRes = controller.useMagnetBooster('q_1_1');
    expect(magRes.success).toBe(true);
    expect(controller.getQueue().getColumn(1).shooters[0].id).toBe('q_1_1');
    expect(controller.getRemainingTargetUnits()).toBe(beforeHp);

    const exposed = controller.getBoard().getExposedCubes();
    const hamRes = controller.useHammerBooster(exposed[0].col, exposed[0].row);
    expect(hamRes.success).toBe(true);
    expect(controller.getRemainingTargetUnits()).toBeLessThan(beforeHp);

    const afterHamHp = controller.getRemainingTargetUnits();
    const wandRes = controller.useWandBooster();
    expect(wandRes.success).toBe(true);
    expect(controller.getRemainingTargetUnits()).toBeLessThan(afterHamHp);
  });
});
