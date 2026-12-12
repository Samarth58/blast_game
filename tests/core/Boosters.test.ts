import { describe, it, expect } from 'vitest';
import { GameController } from '../../src/core/GameController';
import { MagnetBooster } from '../../src/core/MagnetBooster';
import { HammerBooster } from '../../src/core/HammerBooster';
import { BoosterController } from '../../src/core/BoosterController';
import { LevelData } from '../../src/core/types';
import { GameScene } from '../../src/presentation/GameScene';
import { StorageBackend, StorageService } from '../../src/storage/StorageService';
import { ScoreSystem } from '../../src/core/ScoreSystem';
import { Container, Text } from 'pixi.js';

function createMemoryStorageService(): StorageService {
  const store: Record<string, string> = {};
  const backend: StorageBackend = {
    getItem: (k: string) => (k in store ? store[k] : null),
    setItem: (k: string, v: string) => {
      store[k] = v;
    },
    removeItem: (k: string) => {
      delete store[k];
    },
  };
  const service = new StorageService(backend);
  service.resetProgression();
  return service;
}

function makeBoosterTestLevel(): LevelData {
  return {
    id: 5,
    name: 'Booster Test Level',
    board: {
      columns: 4,
      rows: 4,
      cubes: [
        // Multiple yellow standard cubes across multiple rows and columns
        { id: 'y1', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 1 },
        { id: 'y2', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 3 },
        { id: 'y3', color: 'yellow', hp: 1, maxHp: 1, col: 2, row: 0 },
        { id: 'y4', color: 'yellow', hp: 1, maxHp: 1, col: 3, row: 2 },
        // Other standard colors
        { id: 'b1', color: 'blue', hp: 1, maxHp: 1, col: 1, row: 3 },
        { id: 'g1', color: 'green', hp: 1, maxHp: 1, col: 2, row: 3 },
        // Matching-color multi-HP obstacle (e.g. 30-HP yellow obstacle)
        { id: 'obs_yellow', color: 'yellow', hp: 30, maxHp: 30, col: 1, row: 1, isObstacle: true },
        // Special entities with matching yellow color: key, chest, locked
        { id: 'key_yellow', color: 'yellow', hp: 1, maxHp: 1, col: 3, row: 0, hasKey: true },
        { id: 'chest_yellow', color: 'yellow', hp: 1, maxHp: 1, col: 3, row: 1, isChest: true },
        { id: 'locked_yellow', color: 'yellow', hp: 1, maxHp: 1, col: 2, row: 2, isLocked: true },
      ],
      topQueue: [
        [{ id: 'rep_y0', color: 'red', hp: 1, maxHp: 1, col: 0, row: 0 }],
        [],
        [],
        [],
      ],
    },
    queue: {
      columnCount: 2,
      stackDepth: 3,
      columns: [
        {
          shooters: [
            { id: 's1', color: 'red', ammo: 10, maxAmmo: 10 },
            { id: 's2', color: 'blue', ammo: 12, maxAmmo: 12 },
            { id: 's3', color: 'green', ammo: 8, maxAmmo: 8 },
          ],
        },
        {
          isLocked: true,
          requiredKeys: 1,
          collectedKeys: 0,
          shooters: [
            { id: 's4', color: 'yellow', ammo: 6, maxAmmo: 6 },
            { id: 's5', color: 'red', ammo: 4, maxAmmo: 4 },
            { id: 's6', color: 'purple', ammo: 9, maxAmmo: 9 },
          ],
        },
      ],
    },
  };
}

describe('MagnetBooster (Queue Selection)', () => {
  it('selects unlocked shooters, moves to front, and preserves ID, color, ammo, and relative order', () => {
    const controller = new GameController(makeBoosterTestLevel());
    const res = controller.useMagnetQueueBooster(0, 2);

    expect(res.success).toBe(true);
    expect(res.events.some((e) => e.type === 'MAGNET_QUEUE_MOVED')).toBe(true);

    const col0 = controller.getQueue().getColumn(0).shooters;
    expect(col0.map((s) => s.id)).toEqual(['s3', 's1', 's2']);
    expect(col0.map((s) => s.color)).toEqual(['green', 'red', 'blue']);
    expect(col0.map((s) => s.ammo)).toEqual([8, 10, 12]);
    expect(new Set(col0.map((s) => s.id)).size).toBe(3);
  });

  it('selects locked shooters, moves to front, preserves state and order, and does not permanently unlock', () => {
    const controller = new GameController(makeBoosterTestLevel());
    const targets = MagnetBooster.getEligibleTargets(controller.getQueue());
    expect(targets.some((t) => t.colIndex === 1 && t.shooter.id === 's5')).toBe(true);
    expect(MagnetBooster.isValidTarget(controller.getQueue(), 1, 2)).toBe(true);

    const res = controller.useMagnetQueueBooster(1, 2);
    expect(res.success).toBe(true);
    expect(res.events.some((e) => e.type === 'MAGNET_QUEUE_MOVED')).toBe(true);

    const col1 = controller.getQueue().getColumn(1);
    expect(col1.isLocked).toBe(true);
    expect(col1.shooters.map((s) => s.id)).toEqual(['s6', 's4', 's5']);
    expect(col1.shooters.map((s) => s.color)).toEqual(['purple', 'yellow', 'red']);
    expect(col1.shooters.map((s) => s.ammo)).toEqual([9, 6, 4]);
    expect(controller.getQueue().canDispatch(1)).toBe(false);
  });

  it('rejects invalid selections (front row, out of bounds)', () => {
    const controller = new GameController(makeBoosterTestLevel());
    expect(controller.useMagnetQueueBooster(0, 0).success).toBe(false);
    expect(controller.useMagnetQueueBooster(1, 0).success).toBe(false);
    expect(controller.useMagnetQueueBooster(0, 99).success).toBe(false);
    expect(MagnetBooster.isValidTarget(controller.getQueue(), 0, 0)).toBe(false);
  });
});

describe('HammerBooster (Board-Wide Color Clearing)', () => {
  it('clears all standard cubes of the selected color across multiple rows and preserves other colors', () => {
    const controller = new GameController(makeBoosterTestLevel());
    const res = controller.useHammerBooster(0, 3);

    expect(res.success).toBe(true);
    const hammerEvent = res.events.find((e) => e.type === 'HAMMER_COLOR_CLEARED');
    expect(hammerEvent).toBeDefined();
    if (hammerEvent && hammerEvent.type === 'HAMMER_COLOR_CLEARED') {
      expect(hammerEvent.color).toBe('yellow');
      expect(hammerEvent.clearedCount).toBe(4);
    }

    // All 4 standard yellow cubes across rows 0, 1, 2, 3 are cleared (hp === 0)
    expect(controller.getBoard().getCube('y1')?.hp).toBe(0);
    expect(controller.getBoard().getCube('y2')?.hp).toBe(0);
    expect(controller.getBoard().getCube('y3')?.hp).toBe(0);
    expect(controller.getBoard().getCube('y4')?.hp).toBe(0);
    expect(
      controller
        .getBoard()
        .getAllCubes()
        .some((c) => c.hp > 0 && ['y1', 'y2', 'y3', 'y4'].includes(c.id))
    ).toBe(false);

    // Other colors remain untouched
    expect(controller.getBoard().getCube('b1')?.hp).toBe(1);
    expect(controller.getBoard().getCube('g1')?.hp).toBe(1);
  });

  it('preserves matching-color multi-HP obstacles, chests, keys, and locked special entities', () => {
    const controller = new GameController(makeBoosterTestLevel());
    const res = controller.useHammerBooster(2, 0);
    expect(res.success).toBe(true);

    // Multi-HP yellow obstacle untouched
    expect(controller.getBoard().getCube('obs_yellow')?.hp).toBe(30);
    // Key, chest, and locked special entities untouched
    expect(controller.getBoard().getCube('key_yellow')?.hp).toBe(1);
    expect(controller.getBoard().getCube('chest_yellow')?.hp).toBe(1);
    expect(controller.getBoard().getCube('locked_yellow')?.hp).toBe(1);

    // Rejects direct Hammer tap on non-standard entities
    expect(HammerBooster.isValidTarget(controller.getBoard(), 1, 1)).toBe(false);
    expect(HammerBooster.isValidTarget(controller.getBoard(), 3, 0)).toBe(false);
    expect(HammerBooster.isValidTarget(controller.getBoard(), 3, 1)).toBe(false);
    expect(HammerBooster.isValidTarget(controller.getBoard(), 2, 2)).toBe(false);
    expect(controller.useHammerBooster(1, 1).success).toBe(false);
    expect(controller.useHammerBooster(3, 1).success).toBe(false);
  });

  it('triggers board replenishment when a column is cleared and rejects invalid cells', () => {
    const controller = new GameController(makeBoosterTestLevel());
    // Column 0 only has y1 and y2 (both yellow) plus topQueue rep_y0 (red)
    const res = controller.useHammerBooster(0, 3);
    expect(res.success).toBe(true);
    expect(res.events.some((e) => e.type === 'CUBE_REPLENISHED')).toBe(true);
    // Replenished cube in column 0 should be present and untouched
    expect(controller.getBoard().getCube('rep_y0')).not.toBeNull();

    expect(controller.useHammerBooster(0, 0).success).toBe(false);
    expect(controller.useHammerBooster(-1, 0).success).toBe(false);
    expect(HammerBooster.isValidTarget(controller.getBoard(), 0, 0)).toBe(false);
  });
});

describe('GameScene Booster Targeting, Scoring, Inventory & Cancellation', () => {
  it('displays exact Hammer targeting text, updates score on clear, and consumes exactly 1 charge', () => {
    const storage = createMemoryStorageService();
    storage.addBooster('hammer', 2);
    const controller = new GameController(makeBoosterTestLevel());
    const scoreSystem = new ScoreSystem();
    const scene = new GameScene({
      controller,
      storageService: storage,
      scoreSystem,
      highestUnlockedLevel: 7,
    });

    const dock = scene.getChildByLabel('boosterDock') as Container;
    const hammerBtn = dock.getChildByLabel('booster_hammer') as Container;
    hammerBtn.emit('pointerup', {} as any);

    const banner = scene.getChildByLabel('boosterTargetingBanner') as Container;
    expect(banner).not.toBeNull();
    const bannerText = banner.getChildByLabel('boosterTargetingText') as Text;
    expect(bannerText.text).toBe('HAMMER — Tap on any color you want');
    expect(banner.getChildByLabel('boosterCancelButton')).not.toBeNull();

    // Tap yellow cube at (0, 3)
    scene.boardView.emit('cubeTap', 0, 3);

    expect(storage.getBoosterCount('hammer')).toBe(1);
    expect(scoreSystem.getScore()).toBeGreaterThan(0);
    expect(scene.getChildByLabel('boosterTargetingBanner')).toBeNull();
  });

  it('cancels Hammer via red X without consuming a charge', () => {
    const storage = createMemoryStorageService();
    storage.addBooster('hammer', 2);
    const controller = new GameController(makeBoosterTestLevel());
    const scene = new GameScene({
      controller,
      storageService: storage,
      highestUnlockedLevel: 7,
    });

    const dock = scene.getChildByLabel('boosterDock') as Container;
    (dock.getChildByLabel('booster_hammer') as Container).emit('pointerup', {} as any);

    const banner = scene.getChildByLabel('boosterTargetingBanner') as Container;
    const cancelBtn = banner.getChildByLabel('boosterCancelButton') as Container;
    cancelBtn.emit('pointerup', {} as any);

    expect(storage.getBoosterCount('hammer')).toBe(2);
    expect(scene.getChildByLabel('boosterTargetingBanner')).toBeNull();
    expect(controller.getBoard().getCube('y1')?.hp).toBe(1);
  });

  it('displays exact Magnet targeting text, allows selecting locked shooter, and consumes 1 charge', () => {
    const storage = createMemoryStorageService();
    storage.addBooster('magnet', 2);
    const controller = new GameController(makeBoosterTestLevel());
    const scene = new GameScene({
      controller,
      storageService: storage,
      highestUnlockedLevel: 7,
    });

    const dock = scene.getChildByLabel('boosterDock') as Container;
    (dock.getChildByLabel('booster_magnet') as Container).emit('pointerup', {} as any);

    const banner = scene.getChildByLabel('boosterTargetingBanner') as Container;
    const bannerText = banner.getChildByLabel('boosterTargetingText') as Text;
    expect(bannerText.text).toBe("MAGNET BOOSTER — PICK ANY SHOOTER, EVEN IF IT'S LOCKED");

    scene.queueView.emit('magnetSelect', 1, 2);
    expect(storage.getBoosterCount('magnet')).toBe(1);
    expect(controller.getQueue().getColumn(1).isLocked).toBe(true);
    expect(controller.getQueue().getColumn(1).shooters[0].id).toBe('s6');
  });

  it('handles BoosterController activation, cancellation, and animation lock without corrupting game state', () => {
    const bc = new BoosterController();
    const controller = new GameController(makeBoosterTestLevel());

    expect(bc.activate('magnet', true).armedBooster).toBe('magnet');
    const cancelRes = bc.activate('magnet', true);
    expect(cancelRes.armedBooster).toBeNull();
    expect(cancelRes.cancelled).toBe(true);
    expect(controller.getQueue().getColumn(0).shooters.map((s) => s.id)).toEqual(['s1', 's2', 's3']);

    bc.setAnimating(true);
    expect(bc.activate('hammer', true).changed).toBe(false);
    bc.setAnimating(false);

    const dispatch = controller.dispatchShooter(0);
    expect(dispatch.success).toBe(true);
  });
});
