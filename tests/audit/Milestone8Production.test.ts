import { describe, it, expect } from 'vitest';
import { PLAYABLE_LEVELS } from '../../src/levels/levelData';
import { calculateViewportFit } from '../../src/rendering/ViewportManager';
import { AudioManager } from '../../src/audio/AudioManager';
import { StorageService } from '../../src/storage/StorageService';

// Type declaration for Node.js built-in require in vitest node environment
declare function require(id: string): any;

describe('Milestone 8 Production & Release Preparation Audit', () => {
  it('1. Verifies index.html has production meta tags, safe area styling, and fallback elements', () => {
    const fs = require('fs');
    const path = require('path');
    const indexPath = path.resolve('index.html');
    const content = fs.readFileSync(indexPath, 'utf-8');

    expect(content).toContain('<!doctype html>');
    expect(content).toContain('viewport-fit=cover');
    expect(content).toContain('theme-color');
    expect(content).toContain('safe-area-inset');
    expect(content).toContain('id="game-container"');
    expect(content).toContain('id="game-status-live"');
    expect(content).toContain('id="fallback-message"');
    expect(content).toContain('src="/src/main.ts"');
  });

  it('2. Verifies vite.config.ts has relative base ("./") for subpath and root hosting', () => {
    const fs = require('fs');
    const path = require('path');
    const viteConfigPath = path.resolve('vite.config.ts');
    const content = fs.readFileSync(viteConfigPath, 'utf-8');

    expect(content).toContain("base: './'");
    expect(content).toContain("target: 'es2022'");
    expect(content).toContain('preview:');
  });

  it('3. Verifies ViewportManager contain-fit under extreme viewport aspect ratios', () => {
    const testCases = [
      { name: 'Ultra-tall phone (Sony Xperia 21:9)', w: 384, h: 896 },
      { name: 'Standard mobile (iPhone 14)', w: 390, h: 844 },
      { name: 'Tablet (iPad 4:3)', w: 768, h: 1024 },
      { name: 'Square display', w: 600, h: 600 },
      { name: 'Full HD vertical', w: 1080, h: 1920 },
      { name: 'Desktop window letterbox', w: 1280, h: 720 },
    ];

    const LOGICAL_WIDTH = 540;
    const LOGICAL_HEIGHT = 960;
    const TARGET_ASPECT = LOGICAL_WIDTH / LOGICAL_HEIGHT;

    for (const tc of testCases) {
      const fit = calculateViewportFit(tc.w, tc.h, LOGICAL_WIDTH, LOGICAL_HEIGHT);

      expect(fit.width).toBeGreaterThan(0);
      expect(fit.height).toBeGreaterThan(0);
      expect(fit.width).toBeLessThanOrEqual(tc.w + 0.01);
      expect(fit.height).toBeLessThanOrEqual(tc.h + 0.01);

      // Verify aspect ratio preservation
      const actualAspect = fit.width / fit.height;
      expect(actualAspect).toBeCloseTo(TARGET_ASPECT, 2);

      // Offsets must match exact rounded centering formulas
      expect(fit.offsetX).toBe(Math.round((tc.w - fit.width) / 2));
      expect(fit.offsetY).toBe(Math.round((tc.h - fit.height) / 2));
    }
  });

  it('4. Verifies AudioManager handles autoplay restriction and unlock lifecycle safely', () => {
    const storage = new StorageService();
    const audio = new AudioManager(storage);

    // Initial state check
    expect(audio.isAudioUnlocked()).toBe(false);

    // Unlock explicitly
    audio.unlockAudio();
    expect(audio.isAudioUnlocked()).toBe(true);

    // Mute controls work correctly
    audio.setMuted(true);
    expect(audio.isAudioMuted()).toBe(true);

    audio.setMuted(false);
    expect(audio.isAudioMuted()).toBe(false);
  });

  it('5. Verifies all 22 playable level configurations have complete valid production schemas', () => {
    expect(PLAYABLE_LEVELS.length).toBe(22);

    for (const lvl of PLAYABLE_LEVELS) {
      expect(lvl.id).toBeGreaterThanOrEqual(1);
      expect(lvl.id).toBeLessThanOrEqual(22);
      expect(lvl.name).toBeTruthy();
      expect(lvl.board.columns).toBeGreaterThanOrEqual(4);
      expect(lvl.board.rows).toBeGreaterThanOrEqual(2);
      expect(lvl.board.cubes.length).toBeGreaterThan(0);
      expect(lvl.queue.columns.length).toBeGreaterThanOrEqual(2);

      // Ammunition and target sanity
      const totalAmmo = lvl.queue.columns.reduce(
        (sum, col) => sum + col.shooters.reduce((s, sh) => s + sh.ammo, 0),
        0
      );
      const totalTargetHp = lvl.board.cubes.reduce((sum, c) => sum + c.hp, 0);

      expect(totalAmmo).toBeGreaterThanOrEqual(totalTargetHp);
      expect(lvl.targetScoreThreeStars).toBeGreaterThan(lvl.targetScoreTwoStars);
      expect(lvl.targetScoreTwoStars).toBeGreaterThan(0);
    }
  });
});
