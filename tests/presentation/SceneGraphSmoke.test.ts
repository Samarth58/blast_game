import { describe, it, expect } from 'vitest';
import { Graphics } from 'pixi.js';
import { GameController } from '../../src/core/GameController';
import { SCRIPTED_LEVEL } from '../../src/fixtures/scriptedLevel';
import { GameScene } from '../../src/presentation/GameScene';
import { GraphicAssets } from '../../src/presentation/GraphicAssets';

describe('SceneGraphSmoke (Headless Scene-Graph Smoke Tests)', () => {
  it('instantiates GameScene and mounts Board, Tray, and Queue views in root hierarchy', () => {
    const controller = new GameController(SCRIPTED_LEVEL);
    const scene = new GameScene({ controller });

    expect(scene.boardView).toBeDefined();
    expect(scene.slotTrayView).toBeDefined();
    expect(scene.queueView).toBeDefined();
    expect(scene.children.length).toBeGreaterThanOrEqual(4); // frame, header, board, tray, queue
  });

  it('populates correct active cube counts and slot frames from SCRIPTED_LEVEL', () => {
    const controller = new GameController(SCRIPTED_LEVEL);
    const scene = new GameScene({ controller });

    const activeCubes = SCRIPTED_LEVEL.board.cubes.filter((c) => c.hp > 0);
    expect(scene.boardView.getActiveSpriteCount()).toBe(activeCubes.length);

    expect(scene.slotTrayView.capacity).toBe(5);
    expect(scene.slotTrayView.getOccupiedCount()).toBe(0); // Tray starts empty

    expect(scene.queueView.columnCount).toBe(4);
    // Locked column 3 must have a padlock overlay
    expect(scene.queueView.isColumnLocked(3)).toBe(true);
    expect(scene.queueView.isColumnLocked(0)).toBe(false);
  });

  it('guarantees shared GraphicsContext identity across entities of the same color', () => {
    const controller = new GameController(SCRIPTED_LEVEL);
    const scene = new GameScene({ controller });

    // Cubes c_0_0 (blue) and c_1_0 (blue)
    const sprite1 = scene.boardView.getCubeSprite('c_0_0')!;
    const sprite2 = scene.boardView.getCubeSprite('c_1_0')!;
    expect(sprite1).toBeDefined();
    expect(sprite2).toBeDefined();

    const gfx1 = sprite1.children[0] as Graphics;
    const gfx2 = sprite2.children[0] as Graphics;

    // Both blue cubes MUST share the exact same GraphicsContext instance
    expect(gfx1.context).toBe(gfx2.context);

    // Cubes of different colors (blue vs yellow) must have distinct GraphicsContexts
    const yellowSprite = scene.boardView.getCubeSprite('c_2_0')!;
    const yellowGfx = yellowSprite.children[0] as Graphics;
    expect(gfx1.context).not.toBe(yellowGfx.context);

    // Verify GraphicAssets returns the identical context instance directly
    const directBlueContext = GraphicAssets.getCubeContext('blue', scene.boardView.tileSize, false);
    expect(gfx1.context).toBe(directBlueContext);
  });
});
