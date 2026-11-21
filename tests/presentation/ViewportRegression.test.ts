import { describe, it, expect } from 'vitest';
import { calculateViewportFit } from '../../src/rendering/ViewportManager';
import { PRESENTATION_LAYOUT } from '../../src/presentation/theme';
import { GameController } from '../../src/core/GameController';
import { SCRIPTED_LEVEL } from '../../src/fixtures/scriptedLevel';
import { GameScene } from '../../src/presentation/GameScene';

describe('ViewportRegression (Multi-Viewport Layout Bounds)', () => {
  it('calculates exact contain-fit transforms for mobile (390x844) and desktop (1920x1080)', () => {
    // 1. Mobile viewport 390x844 (9:19.5 aspect ratio)
    const mobileFit = calculateViewportFit(390, 844, 540, 960);
    // Width constrained: scale = 390 / 540 ≈ 0.7222
    expect(mobileFit.width).toBe(390);
    expect(mobileFit.height).toBe(693);
    expect(mobileFit.offsetX).toBe(0);
    expect(mobileFit.offsetY).toBe(76); // Letterboxed top & bottom
    expect(mobileFit.height + mobileFit.offsetY * 2).toBeLessThanOrEqual(845);

    // 2. Desktop viewport 1920x1080 (16:9 widescreen)
    const desktopFit = calculateViewportFit(1920, 1080, 540, 960);
    // Height constrained: scale = 1080 / 960 = 1.125
    expect(desktopFit.height).toBe(1080);
    expect(desktopFit.width).toBe(608); // 540 * 1.125 = 607.5 -> 608
    expect(desktopFit.offsetY).toBe(0);
    expect(desktopFit.offsetX).toBe(656); // Pillarboxed left & right
    expect(desktopFit.width + desktopFit.offsetX * 2).toBe(1920);
  });

  it('guarantees that Board, SlotTray, and Queue zones fit strictly inside 540x960 without overlap', () => {
    const { boardBounds, trayBounds, queueBounds, logicalWidth, logicalHeight } = PRESENTATION_LAYOUT;

    // Verify Board bounds
    expect(boardBounds.x).toBeGreaterThanOrEqual(0);
    expect(boardBounds.x + boardBounds.width).toBeLessThanOrEqual(logicalWidth);
    expect(boardBounds.y).toBeGreaterThanOrEqual(0);
    expect(boardBounds.y + boardBounds.height).toBeLessThan(trayBounds.y); // Board is above tray

    // Verify Slot Tray bounds
    expect(trayBounds.x).toBeGreaterThanOrEqual(0);
    expect(trayBounds.x + trayBounds.width).toBeLessThanOrEqual(logicalWidth);
    expect(trayBounds.y).toBeGreaterThan(boardBounds.y + boardBounds.height);
    expect(trayBounds.y + trayBounds.height).toBeLessThan(queueBounds.y); // Tray is above queue

    // Verify Queue bounds
    expect(queueBounds.x).toBeGreaterThanOrEqual(0);
    expect(queueBounds.x + queueBounds.width).toBeLessThanOrEqual(logicalWidth);
    expect(queueBounds.y).toBeGreaterThan(trayBounds.y + trayBounds.height);
    expect(queueBounds.y + queueBounds.height).toBeLessThanOrEqual(logicalHeight); // Queue is within bottom
  });

  it('instantiates GameScene and verifies all internal zone bounds with SCRIPTED_LEVEL', () => {
    const controller = new GameController(SCRIPTED_LEVEL);
    const scene = new GameScene({ controller });

    expect(scene.boardView.tileSize).toBeGreaterThan(30);
    expect(scene.slotTrayView.slotSize).toBe(74);
    expect(scene.queueView.colWidth).toBeGreaterThan(90);
  });
});
