import { describe, it, expect, beforeEach } from 'vitest';
import { StorageService } from '../../src/storage/StorageService';
import { ScoreSystem } from '../../src/core/ScoreSystem';
import { PLAYABLE_LEVELS } from '../../src/levels/levelData';
import { GameController } from '../../src/core/GameController';

describe('StorageService (Progression & Persistence)', () => {
  let storage: StorageService;

  beforeEach(() => {
    storage = new StorageService();
    storage.resetProgression();
  });

  it('initializes with default progression (Level 1 unlocked, 0 completions)', () => {
    const data = storage.loadProgression();
    expect(data.highestUnlockedLevel).toBe(1);
    expect(Object.keys(data.levelProgress).length).toBe(0);
    expect(storage.isLevelUnlocked(1)).toBe(true);
    expect(storage.isLevelUnlocked(2)).toBe(false);
  });

  it('records level completion and unlocks next level', () => {
    const res = storage.recordLevelResult(1, 2500, 3);
    expect(res.isNewHigh).toBe(true);
    expect(res.newlyUnlocked).toBe(true);
    expect(res.stars).toBe(3);

    expect(storage.isLevelUnlocked(2)).toBe(true);
    expect(storage.isLevelUnlocked(3)).toBe(false);

    const p = storage.getLevelProgress(1);
    expect(p?.completed).toBe(true);
    expect(p?.bestScore).toBe(2500);
    expect(p?.stars).toBe(3);
  });

  it('preserves highest score and maximum stars across replays', () => {
    storage.recordLevelResult(1, 3000, 3);

    // Replay with lower score and fewer stars
    const res2 = storage.recordLevelResult(1, 2000, 2);
    expect(res2.isNewHigh).toBe(false);
    expect(res2.stars).toBe(3); // Preserves 3 stars

    const p = storage.getLevelProgress(1);
    expect(p?.bestScore).toBe(3000);
    expect(p?.stars).toBe(3);
  });

  it('toggles and persists audio preferences safely', () => {
    expect(storage.getAudioSettings().muted).toBe(false);
    storage.setAudioSettings({ muted: true });
    expect(storage.getAudioSettings().muted).toBe(true);
  });
});

describe('ScoreSystem (Points, Combos, and Star Calculations)', () => {
  it('awards base points on cube destruction', () => {
    const scoreSys = new ScoreSystem();
    const res = scoreSys.onCubeDestroyed(1, false);

    expect(res.basePoints).toBe(100);
    expect(res.comboMultiplier).toBe(1.0);
    expect(res.totalAwarded).toBe(100);
    expect(scoreSys.getScore()).toBe(100);
  });

  it('increments combo multiplier on consecutive destructions within combo window', () => {
    const scoreSys = new ScoreSystem();

    // Hit 1 at tick 10
    scoreSys.onCubeDestroyed(10, false);
    expect(scoreSys.getComboMultiplier()).toBe(1.0);

    // Hit 2 at tick 20 (10 ticks later <= 45 combo window)
    const res2 = scoreSys.onCubeDestroyed(20, false);
    expect(res2.comboMultiplier).toBe(1.2);
    expect(res2.totalAwarded).toBe(120);

    // Hit 3 at tick 30
    const res3 = scoreSys.onCubeDestroyed(30, false);
    expect(res3.comboMultiplier).toBe(1.4);
    expect(res3.totalAwarded).toBe(140);

    expect(scoreSys.getScore()).toBe(100 + 120 + 140);
  });

  it('resets combo multiplier when idle ticks exceed window', () => {
    const scoreSys = new ScoreSystem();
    scoreSys.onCubeDestroyed(10, false);
    scoreSys.onCubeDestroyed(20, false);
    expect(scoreSys.getComboMultiplier()).toBe(1.2);

    // Tick advances by 50 ticks (> 45 combo window)
    scoreSys.updateTick(75);
    expect(scoreSys.getComboMultiplier()).toBe(1.0);
    expect(scoreSys.getComboStreak()).toBe(0);
  });

  it('calculates level completion bonus and stars correctly', () => {
    const scoreSys = new ScoreSystem();
    scoreSys.onCubeDestroyed(10, false); // 100 pts

    const bonus = scoreSys.calculateCompletionBonus(300, 10);
    expect(bonus.baseClearBonus).toBe(1000);
    expect(bonus.ammoEfficiencyBonus).toBe(250); // 10 * 25
    expect(bonus.speedBonus).toBeGreaterThan(0);
    expect(scoreSys.getScore()).toBe(100 + bonus.totalBonus);

    // Star calculation
    expect(scoreSys.calculateStars(1000, 1500)).toBe(3);
    expect(scoreSys.calculateStars(3000, 5000)).toBe(1);
  });
});

describe('Playable Levels Validation (22 Levels)', () => {
  it('defines 22 playable levels with increasing IDs', () => {
    expect(PLAYABLE_LEVELS.length).toBe(22);
    for (let i = 0; i < PLAYABLE_LEVELS.length; i++) {
      expect(PLAYABLE_LEVELS[i].id).toBe(i + 1);
    }
  });

  it('verifies every level passes GameController validation and builds valid controller', () => {
    for (const lvl of PLAYABLE_LEVELS) {
      expect(() => new GameController(lvl)).not.toThrow();
      const ctrl = new GameController(lvl);
      expect(ctrl.getBoard().columns).toBe(lvl.board.columns);
      expect(ctrl.getBoard().rows).toBe(lvl.board.rows);
      expect(ctrl.getQueue().columnCount).toBe(lvl.queue.columnCount);
      expect(ctrl.getRemainingTargetUnits()).toBeGreaterThan(0);
    }
  });

  it('verifies every level is mathematically solvable (queue ammo >= board HP per color)', () => {
    for (const lvl of PLAYABLE_LEVELS) {
      const boardHpByColor: Record<string, number> = {};
      for (const cube of lvl.board.cubes) {
        boardHpByColor[cube.color] = (boardHpByColor[cube.color] || 0) + cube.hp;
      }

      const queueAmmoByColor: Record<string, number> = {};
      for (const col of lvl.queue.columns) {
        for (const shooter of col.shooters) {
          const color = shooter.isMystery ? shooter.mysteryRevealedColor! : shooter.color;
          queueAmmoByColor[color] = (queueAmmoByColor[color] || 0) + shooter.ammo;
        }
      }

      for (const [color, reqHp] of Object.entries(boardHpByColor)) {
        const availableAmmo = queueAmmoByColor[color] || 0;
        expect(
          availableAmmo,
          `Level ${lvl.id} (${lvl.name}) has insufficient ammo for color ${color}: requires ${reqHp}, has ${availableAmmo}`
        ).toBeGreaterThanOrEqual(reqHp);
      }
    }
  });
});
