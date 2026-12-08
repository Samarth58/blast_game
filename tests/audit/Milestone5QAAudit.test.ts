import { describe, it, expect, beforeEach, vi } from 'vitest';
import { GameController } from '../../src/core/GameController';
import { StorageService } from '../../src/storage/StorageService';
import { ScoreSystem } from '../../src/core/ScoreSystem';
import { GameScene } from '../../src/presentation/GameScene';
import { PLAYABLE_LEVELS } from '../../src/levels/levelData';
import { GameEvent, LevelData } from '../../src/core/types';

describe('QA Audit: Key & Padlock Interactions', () => {
  const KEY_LEVEL: LevelData = {
    id: 991,
    name: 'QA Key Test Level',
    board: {
      columns: 4,
      rows: 2,
      cubes: [
        { id: 'k_0_0', color: 'blue', hp: 1, maxHp: 1, col: 0, row: 0, hasKey: true },
        { id: 'k_1_0', color: 'red', hp: 1, maxHp: 1, col: 1, row: 0 },
      ],
    },
    queue: {
      columnCount: 2,
      stackDepth: 1,
      columns: [
        {
          isLocked: true,
          requiredKeys: 1,
          collectedKeys: 0,
          shooters: [{ id: 'sq_0', color: 'red', ammo: 5, maxAmmo: 5 }],
        },
        {
          shooters: [{ id: 'sq_1', color: 'blue', ammo: 5, maxAmmo: 5 }],
        },
      ],
    },
  };

  it('prevents dispatch from padlocked column until key is cleared', () => {
    const controller = new GameController(KEY_LEVEL);

    // Col 0 is locked
    expect(controller.getQueue().isColumnLocked(0)).toBe(true);
    expect(controller.getQueue().canDispatch(0)).toBe(false);

    // Attempting dispatch on locked column returns failure
    const res = controller.dispatchShooter(0);
    expect(res.success).toBe(false);

    // Col 1 is unlocked
    expect(controller.getQueue().isColumnLocked(1)).toBe(false);
    expect(controller.getQueue().canDispatch(1)).toBe(true);

    // Dispatch col 1 (blue shooter)
    const dispatchRes = controller.dispatchShooter(1);
    expect(dispatchRes.success).toBe(true);

    // Tick until blue shooter hits blue key cube
    let keyCollected = false;
    for (let t = 0; t < 60; t++) {
      const events = controller.tick();
      for (const e of events) {
        if (e.type === 'COLUMN_UNLOCKED' && e.colIndex === 0) {
          keyCollected = true;
        }
      }
    }

    expect(keyCollected).toBe(true);
    expect(controller.getQueue().isColumnLocked(0)).toBe(false);
    expect(controller.getQueue().canDispatch(0)).toBe(true);

    // Now col 0 can be dispatched
    const resAfterKey = controller.dispatchShooter(0);
    expect(resAfterKey.success).toBe(true);
  });
});

describe('QA Audit: Mystery Shooters', () => {
  const MYSTERY_LEVEL: LevelData = {
    id: 992,
    name: 'QA Mystery Test Level',
    board: {
      columns: 4,
      rows: 1,
      cubes: [{ id: 'm_0', color: 'green', hp: 1, maxHp: 1, col: 0, row: 0 }],
    },
    queue: {
      columnCount: 1,
      stackDepth: 2,
      columns: [
        {
          shooters: [
            { id: 'm_front', color: 'yellow', ammo: 5, maxAmmo: 5 },
            {
              id: 'm_hidden',
              color: 'purple',
              ammo: 5,
              maxAmmo: 5,
              isMystery: true,
              mysteryRevealedColor: 'green',
            },
          ],
        },
      ],
    },
  };

  it('reveals mystery shooter true color when predecessor is dispatched', () => {
    const controller = new GameController(MYSTERY_LEVEL);

    const col = controller.getQueue().getColumn(0);
    expect(col.shooters[1].isMystery).toBe(true);

    // Dispatch front shooter
    const res = controller.dispatchShooter(0);
    expect(res.success).toBe(true);

    // Hidden shooter is now at head and its color is revealed to green
    const head = controller.getQueue().peekHead(0);
    expect(head).toBeDefined();
    expect(head?.isMystery).toBe(false);
    expect(head?.color).toBe('green');
  });
});

describe('QA Audit: Reinforced Obstacles & Multi-HP Blocks', () => {
  const OBSTACLE_LEVEL: LevelData = {
    id: 993,
    name: 'QA Obstacle Test Level',
    board: {
      columns: 2,
      rows: 1,
      cubes: [{ id: 'obs_1', color: 'red', hp: 3, maxHp: 3, col: 0, row: 0, isObstacle: true }],
    },
    queue: {
      columnCount: 1,
      stackDepth: 1,
      columns: [
        {
          shooters: [{ id: 'obs_shooter', color: 'red', ammo: 5, maxAmmo: 5 }],
        },
      ],
    },
  };

  it('damages multi-HP block incrementally and awards partial points before destruction', () => {
    const controller = new GameController(OBSTACLE_LEVEL);
    const scoreSys = new ScoreSystem();

    controller.dispatchShooter(0);

    let damageEvents = 0;
    let destroyed = false;

    for (let t = 0; t < 60; t++) {
      const events = controller.tick();
      for (const e of events) {
        if (e.type === 'CUBE_DAMAGED') {
          damageEvents++;
          scoreSys.onCubeDamaged(e.damage, e.tick);
        } else if (e.type === 'CUBE_DESTROYED') {
          destroyed = true;
          scoreSys.onCubeDestroyed(e.tick, true);
        }
      }
    }

    expect(damageEvents).toBe(3); // 3 bullet hits emit CUBE_DAMAGED (hp: 3 -> 2 -> 1 -> 0)
    expect(destroyed).toBe(true); // 3rd hit destroys and emits CUBE_DESTROYED
    expect(controller.getStatus()).toBe('WON');
    expect(scoreSys.getScore()).toBeGreaterThan(150);
  });
});

describe('QA Audit: Defeat Conditions (Slot Jam & Ammo Exhaustion)', () => {
  it('triggers SLOT_JAM when all 5 slots are occupied with non-matching shooters', () => {
    const JAM_LEVEL: LevelData = {
      id: 994,
      name: 'QA Jam Level',
      board: {
        columns: 2,
        rows: 1,
        cubes: [{ id: 'jam_cube', color: 'blue', hp: 10, maxHp: 10, col: 0, row: 0 }],
      },
      queue: {
        columnCount: 5,
        stackDepth: 1,
        columns: [
          { shooters: [{ id: 's0', color: 'red', ammo: 5, maxAmmo: 5 }] },
          { shooters: [{ id: 's1', color: 'red', ammo: 5, maxAmmo: 5 }] },
          { shooters: [{ id: 's2', color: 'red', ammo: 5, maxAmmo: 5 }] },
          { shooters: [{ id: 's3', color: 'red', ammo: 5, maxAmmo: 5 }] },
          { shooters: [{ id: 's4', color: 'red', ammo: 5, maxAmmo: 5 }] },
        ],
      },
    };

    const controller = new GameController(JAM_LEVEL);
    for (let i = 0; i < 5; i++) {
      controller.dispatchShooter(i);
    }

    expect(controller.getSlotTray().isFull()).toBe(true);

    // Tick simulation once
    controller.tick();
    expect(controller.getStatus()).toBe('LOST');
    expect(controller.getLossReason()).toBe('SLOT_JAM');
  });

  it('triggers AMMO_EXHAUSTED when queue is empty, slots are empty, and cubes remain', () => {
    const EXHAUST_LEVEL: LevelData = {
      id: 995,
      name: 'QA Exhaust Level',
      board: {
        columns: 2,
        rows: 1,
        cubes: [{ id: 'ex_cube', color: 'blue', hp: 10, maxHp: 10, col: 0, row: 0 }],
      },
      queue: {
        columnCount: 1,
        stackDepth: 1,
        columns: [
          { shooters: [{ id: 's_low', color: 'blue', ammo: 1, maxAmmo: 1 }] },
        ],
      },
    };

    const controller = new GameController(EXHAUST_LEVEL);
    controller.dispatchShooter(0);

    // Tick until shooter fires 1 bullet, hits, depletes, and tray becomes empty
    for (let t = 0; t < 60; t++) {
      controller.tick();
    }

    expect(controller.getStatus()).toBe('LOST');
    expect(controller.getLossReason()).toBe('AMMO_EXHAUSTED');
  });
});

describe('QA Audit: Storage Resilience (Corrupted & Unavailable Storage)', () => {
  let storage: StorageService;

  beforeEach(() => {
    storage = new StorageService();
    storage.resetProgression();
  });

  it('handles corrupted JSON safely by falling back to valid defaults', () => {
    const store = new Map<string, string>();
    const mockBackend = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    };
    store.set('blast_game_progression_v1', '{ invalid json !! }}}');

    const corruptedStorage = new StorageService(mockBackend);
    const data = corruptedStorage.loadProgression();
    expect(data.highestUnlockedLevel).toBe(1);
    expect(data.audio.muted).toBe(false);
  });

  it('handles out-of-range corrupted progression properties safely', () => {
    const store = new Map<string, string>();
    const mockBackend = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    };
    const corrupted = {
      highestUnlockedLevel: -99,
      levelProgress: {
        '-5': { stars: 999, bestScore: -100 },
        'abc': null,
        '1': { stars: 5, bestScore: 9999 },
      },
      audio: { muted: 'not-a-boolean' },
    };
    store.set('blast_game_progression_v1', JSON.stringify(corrupted));

    const customStorage = new StorageService(mockBackend);
    const data = customStorage.loadProgression();
    expect(data.highestUnlockedLevel).toBe(1);
    expect(data.levelProgress[1].stars).toBe(3); // Clamped to max 3
    expect(data.levelProgress[1].bestScore).toBe(9999);
  });

  it('preserves progression across save and reload cycles', () => {
    storage.recordLevelResult(1, 4500, 3);
    storage.recordLevelResult(2, 5200, 2);

    const reloadedStorage = new StorageService();
    expect(reloadedStorage.isLevelUnlocked(1)).toBe(true);
    expect(reloadedStorage.isLevelUnlocked(2)).toBe(true);
    expect(reloadedStorage.isLevelUnlocked(3)).toBe(true);
    expect(reloadedStorage.isLevelUnlocked(4)).toBe(false);

    expect(reloadedStorage.getLevelProgress(1)?.bestScore).toBe(4500);
    expect(reloadedStorage.getLevelProgress(1)?.stars).toBe(3);
    expect(reloadedStorage.getLevelProgress(2)?.bestScore).toBe(5200);
    expect(reloadedStorage.getLevelProgress(2)?.stars).toBe(2);
  });
});

describe('QA Audit: Duplicate Event & Callback Prevention', () => {
  it('prevents duplicate onVictory or onDefeat callback execution on repeated events', () => {
    const controller = new GameController(PLAYABLE_LEVELS[0]);
    const onVictory = vi.fn();
    const onDefeat = vi.fn();

    const scene = new GameScene({
      controller,
      onVictory,
      onDefeat,
    });

    const winEvt1: GameEvent = { type: 'LEVEL_WON', tick: 100, totalTicks: 100 };
    const winEvt2: GameEvent = { type: 'LEVEL_WON', tick: 101, totalTicks: 101 };

    scene.handleGameEvents([winEvt1, winEvt2]);

    expect(onVictory).toHaveBeenCalledTimes(1);
    expect(onDefeat).not.toHaveBeenCalled();
  });
});
