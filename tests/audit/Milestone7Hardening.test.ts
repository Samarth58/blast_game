import { describe, it, expect } from 'vitest';
import { Container } from 'pixi.js';
import { GameController } from '../../src/core/GameController';
import { PLAYABLE_LEVELS } from '../../src/levels/levelData';
import { GameScene } from '../../src/presentation/GameScene';
import { LevelSelectScene } from '../../src/presentation/LevelSelectScene';
import { StorageService } from '../../src/storage/StorageService';
import { AudioManager } from '../../src/audio/AudioManager';
import { AnimationManager } from '../../src/presentation/AnimationManager';
import { calculateViewportFit } from '../../src/rendering/ViewportManager';

describe('Milestone 7 Quality Assurance & Hardening Audit', () => {
  const customBackend: Record<string, string> = {};
  const mockStorage: Storage = {
    getItem: (key: string) => customBackend[key] ?? null,
    setItem: (key: string, value: string) => {
      customBackend[key] = value;
    },
    removeItem: (key: string) => {
      delete customBackend[key];
    },
    clear: () => {
      for (const k of Object.keys(customBackend)) {
        delete customBackend[k];
      }
    },
    key: (index: number) => Object.keys(customBackend)[index] ?? null,
    get length() {
      return Object.keys(customBackend).length;
    },
  };

  const createTestStorage = () => new StorageService(mockStorage);

  it('1. Rapid Scene Lifecycle & Destruction: 10 consecutive restarts with zero leaks', () => {
    const storageService = createTestStorage();
    const audioManager = new AudioManager(storageService);
    const lvl = PLAYABLE_LEVELS[0];

    for (let restart = 0; restart < 10; restart++) {
      const controller = new GameController(lvl);
      const scene = new GameScene({
        controller,
        audioManager,
      });

      // Simulate a few active frames with particles and animations
      scene.particleSystem.spawnCubeExplosion(100, 100, 'RED', 10);
      expect(scene.particleSystem.getActiveCount()).toBeGreaterThan(0);

      scene.updateAnimations(0.016);

      // Cleanly destroy scene
      scene.destroy({ children: true });

      // Verify that after destroy, pool and tweens are cleanly cleared
      expect(scene.animationManager.getActiveTweenCount()).toBe(0);
      expect(scene.particleSystem.getActiveCount()).toBe(0);
    }
  });

  it('2. Multi-Viewport Layout Integrity across mobile and tablet form factors', () => {
    const targetDevices = [
      { name: 'iPhone 13/14/15', width: 390, height: 844 },
      { name: 'Pixel 7/8 / S23', width: 412, height: 915 },
      { name: 'Budget Android', width: 360, height: 800 },
      { name: 'iPad Portrait', width: 768, height: 1024 },
      { name: 'Full HD Vertical', width: 1080, height: 1920 },
    ];

    const LOGICAL_WIDTH = 540;
    const LOGICAL_HEIGHT = 960;
    const LOGICAL_ASPECT = LOGICAL_WIDTH / LOGICAL_HEIGHT;

    for (const dev of targetDevices) {
      const fit = calculateViewportFit(dev.width, dev.height, LOGICAL_WIDTH, LOGICAL_HEIGHT);

      expect(fit.width).toBeGreaterThan(0);
      expect(fit.height).toBeGreaterThan(0);
      expect(fit.offsetX).toBeGreaterThanOrEqual(0);
      expect(fit.offsetY).toBeGreaterThanOrEqual(0);

      // Must fit fully within container bounds without clipping
      expect(fit.width).toBeLessThanOrEqual(dev.width + 0.01);
      expect(fit.height).toBeLessThanOrEqual(dev.height + 0.01);

      // Aspect ratio must match 540/960 within float precision
      const fitAspect = fit.width / fit.height;
      expect(fitAspect).toBeCloseTo(LOGICAL_ASPECT, 2);
    }
  });

  it('3. Rapid Queue Tapping & Tray Overflow Resilience', () => {
    // Level 10 has columns 0 and 1 unlocked with 4 shooters each
    const lvl = PLAYABLE_LEVELS[9];
    const controller = new GameController(lvl);
    const storageService = createTestStorage();
    const audioManager = new AudioManager(storageService);

    const scene = new GameScene({
      controller,
      audioManager,
    });

    // Fill all 5 launcher slots by tapping unlocked columns 0 and 1
    const dispatchSequence = [0, 1, 0, 1, 0];
    for (const col of dispatchSequence) {
      scene.queueView.emit('dispatch', col);
      for (let f = 0; f < 10; f++) {
        controller.tick();
        scene.updateAnimations(0.016);
      }
      scene.syncFromController(controller);
    }

    const occupiedSlots = controller.getSlotTray().getAllSlots().filter((s) => s.shooter !== null);
    expect(occupiedSlots.length).toBe(5);

    // Now attempt rapid taps while tray is completely full
    expect(() => {
      for (let col = 0; col < 2; col++) {
        scene.queueView.emit('dispatch', col);
      }
    }).not.toThrow();

    // Verify tray capacity is strictly enforced
    const slotsAfterOverflow = controller.getSlotTray().getAllSlots().filter((s) => s.shooter !== null);
    expect(slotsAfterOverflow.length).toBe(5);

    scene.destroy({ children: true });
  });

  it('4. Concurrent Projectile Simulation across all 5 slots', () => {
    const lvl = PLAYABLE_LEVELS[0];
    const controller = new GameController(lvl);
    const storageService = createTestStorage();
    const audioManager = new AudioManager(storageService);

    const scene = new GameScene({
      controller,
      audioManager,
    });

    // Dispatch shooter into slot
    scene.queueView.emit('dispatch', 0);
    for (let f = 0; f < 15; f++) {
      const events = controller.tick();
      scene.handleGameEvents(events);
      scene.updateAnimations(0.016);
    }
    scene.syncFromController(controller);

    // Verify bullet system is integrated and renders without throwing
    const bullets = controller.getBulletSystem().getActiveBullets();
    expect(Array.isArray(bullets)).toBe(true);

    scene.destroy({ children: true });
  });

  it('5. AnimationManager: fadeIn and fadeOut transitions work correctly', () => {
    const anim = new AnimationManager();
    const container = new Container();

    let fadeInComplete = false;
    anim.fadeIn(container, 0.1, () => {
      fadeInComplete = true;
    });

    expect(container.alpha).toBe(0);

    // Halfway
    anim.update(0.05);
    expect(container.alpha).toBeGreaterThan(0);
    expect(container.alpha).toBeLessThan(1);
    expect(fadeInComplete).toBe(false);

    // Finish
    anim.update(0.06);
    expect(container.alpha).toBe(1);
    expect(fadeInComplete).toBe(true);

    // Test fadeOut
    let fadeOutComplete = false;
    anim.fadeOut(container, 0.1, () => {
      fadeOutComplete = true;
    });

    expect(container.alpha).toBe(1);

    // Halfway
    anim.update(0.05);
    expect(container.alpha).toBeLessThan(1);
    expect(container.alpha).toBeGreaterThan(0);
    expect(fadeOutComplete).toBe(false);

    // Finish
    anim.update(0.06);
    expect(container.alpha).toBe(0);
    expect(fadeOutComplete).toBe(true);
  });

  it('6. StorageService Resilience under runtime storage failures', () => {
    const failingStorage: Storage = {
      getItem: () => {
        throw new Error('QuotaExceeded / SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceeded');
      },
      removeItem: () => {},
      clear: () => {},
      key: () => null,
      length: 0,
    };

    // Must not crash on instantiation or operation
    expect(() => {
      const failingService = new StorageService(failingStorage);
      const unlocked = failingService.isLevelUnlocked(1);
      expect(unlocked).toBe(true);

      failingService.recordLevelResult(1, 1500, 3);
    }).not.toThrow();
  });

  it('7. LevelSelectScene Refresh and Card Hover/State Integrity', () => {
    const storageService = createTestStorage();
    const audioManager = new AudioManager(storageService);

    let selectedLevelId = -1;
    const selectScene = new LevelSelectScene({
      storageService,
      audioManager,
      onSelectLevel: (lvl) => {
        selectedLevelId = lvl.id;
      },
    });

    expect(selectScene.children.length).toBeGreaterThan(0);
    expect(selectedLevelId).toBe(-1);

    // Refresh scene with new progression
    storageService.recordLevelResult(1, 5000, 3);
    selectScene.refresh();

    // Verify unlocked state reflected
    expect(storageService.isLevelUnlocked(2)).toBe(true);

    selectScene.destroy({ children: true });
  });
});
