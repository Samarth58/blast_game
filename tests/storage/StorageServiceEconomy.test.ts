import { describe, it, expect, beforeEach } from 'vitest';
import {
  StorageService,
  StorageBackend,
  LEVEL_COMPLETION_COINS,
} from '../../src/storage/StorageService';

describe('StorageService (Economy & Booster Inventory)', () => {
  let memoryStorage: Record<string, string>;
  let mockBackend: StorageBackend;
  let service: StorageService;

  beforeEach(() => {
    memoryStorage = {};
    mockBackend = {
      getItem: (k: string) => (k in memoryStorage ? memoryStorage[k] : null),
      setItem: (k: string, v: string) => {
        memoryStorage[k] = v;
      },
      removeItem: (k: string) => {
        delete memoryStorage[k];
      },
    };
    service = new StorageService(mockBackend);
    service.resetProgression();
  });

  describe('Fresh Profile Initialization', () => {
    it('starts fresh profiles with 0 coins and 0 boosters', () => {
      expect(service.getCoins()).toBe(0);
      expect(service.getBoosterCount('hammer')).toBe(0);
      expect(service.getBoosterCount('magnet')).toBe(0);
      expect(service.getBoosterCount('shuffle')).toBe(0);

      const inventory = service.getBoosterInventory();
      expect(inventory).toEqual({
        hammer: 0,
        magnet: 0,
        shuffle: 0,
      });
    });
  });

  describe('Backward Compatibility with Legacy Saves', () => {
    it('seamlessly loads legacy save data without coins or boosters', () => {
      // Simulate legacy save data format
      const legacySave = {
        highestUnlockedLevel: 4,
        levelProgress: {
          1: { completed: true, stars: 3, bestScore: 5000 },
          2: { completed: true, stars: 2, bestScore: 3200 },
          3: { completed: true, stars: 1, bestScore: 1800 },
        },
        audio: {
          muted: true,
          musicVolume: 0.5,
          sfxVolume: 0.9,
        },
      };
      memoryStorage['blast_game_progression_v1'] = JSON.stringify(legacySave);

      const loaded = service.loadProgression();

      // Legacy fields preserved exactly
      expect(loaded.highestUnlockedLevel).toBe(4);
      expect(loaded.levelProgress[1].stars).toBe(3);
      expect(loaded.audio.muted).toBe(true);

      // New economy fields safely populated with defaults
      expect(loaded.coins).toBe(0);
      expect(loaded.boosters).toEqual({
        hammer: 0,
        magnet: 0,
        shuffle: 0,
      });

      // API accessors match
      expect(service.getCoins()).toBe(0);
      expect(service.getBoosterCount('hammer')).toBe(0);
    });
  });

  describe('Coin Economy: addCoins & spendCoins', () => {
    it('adds coins correctly and persists', () => {
      const balance1 = service.addCoins(100);
      expect(balance1).toBe(100);
      expect(service.getCoins()).toBe(100);

      const balance2 = service.addCoins(50);
      expect(balance2).toBe(150);
      expect(service.getCoins()).toBe(150);

      // Verifies storage serialization
      const reloaded = new StorageService(mockBackend);
      expect(reloaded.getCoins()).toBe(150);
    });

    it('floors fractional coin amounts', () => {
      service.addCoins(49.9);
      expect(service.getCoins()).toBe(49);
    });

    it('rejects invalid amounts in addCoins without altering balance', () => {
      service.addCoins(100);

      expect(service.addCoins(0)).toBe(100);
      expect(service.addCoins(-50)).toBe(100);
      expect(service.addCoins(NaN)).toBe(100);
      expect(service.addCoins(Infinity)).toBe(100);
      expect(service.addCoins(-Infinity)).toBe(100);

      expect(service.getCoins()).toBe(100);
    });

    it('spends coins when balance is sufficient', () => {
      service.addCoins(200);

      const success = service.spendCoins(75);
      expect(success).toBe(true);
      expect(service.getCoins()).toBe(125);

      const reloaded = new StorageService(mockBackend);
      expect(reloaded.getCoins()).toBe(125);
    });

    it('rejects spendCoins when balance is insufficient (prevents underflow)', () => {
      service.addCoins(50);

      const success = service.spendCoins(100);
      expect(success).toBe(false);
      expect(service.getCoins()).toBe(50);
    });

    it('rejects invalid amounts in spendCoins without altering balance', () => {
      service.addCoins(100);

      expect(service.spendCoins(0)).toBe(false);
      expect(service.spendCoins(-10)).toBe(false);
      expect(service.spendCoins(NaN)).toBe(false);
      expect(service.spendCoins(Infinity)).toBe(false);

      expect(service.getCoins()).toBe(100);
    });
  });

  describe('Booster Inventory: addBooster & consumeBooster', () => {
    it('increments booster counts correctly and persists', () => {
      expect(service.addBooster('hammer')).toBe(1); // default count = 1
      expect(service.addBooster('hammer', 2)).toBe(3);
      expect(service.addBooster('magnet', 5)).toBe(5);
      expect(service.addBooster('shuffle', 1)).toBe(1);

      expect(service.getBoosterCount('hammer')).toBe(3);
      expect(service.getBoosterCount('magnet')).toBe(5);
      expect(service.getBoosterCount('shuffle')).toBe(1);

      const reloaded = new StorageService(mockBackend);
      expect(reloaded.getBoosterInventory()).toEqual({
        hammer: 3,
        magnet: 5,
        shuffle: 1,
      });
    });

    it('rejects invalid booster types and counts in addBooster', () => {
      // @ts-expect-error test runtime invalid type check
      expect(service.addBooster('invalidType', 2)).toBe(0);
      expect(service.addBooster('hammer', 0)).toBe(0);
      expect(service.addBooster('hammer', -1)).toBe(0);
      expect(service.addBooster('hammer', NaN)).toBe(0);
      expect(service.addBooster('hammer', Infinity)).toBe(0);

      expect(service.getBoosterCount('hammer')).toBe(0);
    });

    it('consumes boosters when inventory is available', () => {
      service.addBooster('hammer', 2);

      expect(service.consumeBooster('hammer')).toBe(true);
      expect(service.getBoosterCount('hammer')).toBe(1);

      expect(service.consumeBooster('hammer')).toBe(true);
      expect(service.getBoosterCount('hammer')).toBe(0);

      // Inventory is now 0; subsequent consume fails
      expect(service.consumeBooster('hammer')).toBe(false);
      expect(service.getBoosterCount('hammer')).toBe(0);
    });

    it('rejects consumeBooster on invalid booster types', () => {
      // @ts-expect-error test runtime invalid type check
      expect(service.consumeBooster('nonexistent')).toBe(false);
    });

    it('getBoosterInventory returns a decoupled copy', () => {
      service.addBooster('hammer', 3);
      const inv = service.getBoosterInventory();
      inv.hammer = 999; // mutate local copy

      expect(service.getBoosterCount('hammer')).toBe(3);
    });
  });

  describe('Storage Write Failure & Corrupted Data Resilience', () => {
    it('gracefully degrades to in-memory fallback on backend write failures (e.g., QuotaExceeded)', () => {
      const failingBackend: StorageBackend = {
        getItem: () => null,
        setItem: () => {
          throw new Error('QuotaExceededError: storage is full');
        },
        removeItem: () => {},
      };

      const failingService = new StorageService(failingBackend);

      // Should not throw exceptions
      expect(() => {
        failingService.addCoins(500);
        failingService.addBooster('magnet', 2);
      }).not.toThrow();

      // State is retained in in-memory fallback
      expect(failingService.getCoins()).toBe(500);
      expect(failingService.getBoosterCount('magnet')).toBe(2);
      expect(failingService.spendCoins(200)).toBe(true);
      expect(failingService.getCoins()).toBe(300);
      expect(failingService.consumeBooster('magnet')).toBe(true);
      expect(failingService.getBoosterCount('magnet')).toBe(1);
    });

    it('recovers with default progression on corrupted JSON storage payload', () => {
      memoryStorage['blast_game_progression_v1'] = 'INVALID_JSON_CORRUPTED{{{';

      expect(service.getCoins()).toBe(0);
      expect(service.getBoosterInventory()).toEqual({
        hammer: 0,
        magnet: 0,
        shuffle: 0,
      });
    });
  });

  describe('Level Completion Coin Rewards', () => {
    it('awards 50 coins on first successful completion of a level', () => {
      expect(service.getCoins()).toBe(0);

      const res = service.recordLevelResult(1, 3500, 3);
      expect(res.coinsAwarded).toBe(LEVEL_COMPLETION_COINS);
      expect(res.stars).toBe(3);
      expect(res.isNewHigh).toBe(true);
      expect(res.newlyUnlocked).toBe(true);

      expect(service.getCoins()).toBe(50);

      // Subsequent first clear of another level accumulates coins
      const res2 = service.recordLevelResult(2, 4200, 2);
      expect(res2.coinsAwarded).toBe(LEVEL_COMPLETION_COINS);
      expect(service.getCoins()).toBe(100);
    });

    it('awards 0 coins on replay while updating best score and stars', () => {
      // First clear
      service.recordLevelResult(1, 2000, 1);
      expect(service.getCoins()).toBe(50);

      // Replay with higher score and more stars
      const replayRes = service.recordLevelResult(1, 4500, 3);
      expect(replayRes.coinsAwarded).toBe(0);
      expect(replayRes.stars).toBe(3);
      expect(replayRes.isNewHigh).toBe(true);
      expect(replayRes.newlyUnlocked).toBe(false);

      // Balance remains strictly 50
      expect(service.getCoins()).toBe(50);

      // Replay with lower score/stars preserves highest achievements and awards 0 coins
      const lowerReplay = service.recordLevelResult(1, 1000, 1);
      expect(lowerReplay.coinsAwarded).toBe(0);
      expect(lowerReplay.stars).toBe(3);
      expect(lowerReplay.isNewHigh).toBe(false);
      expect(service.getCoins()).toBe(50);
    });

    it('is idempotent: consecutive duplicate recordLevelResult calls award coins only once', () => {
      const call1 = service.recordLevelResult(1, 3000, 2);
      expect(call1.coinsAwarded).toBe(50);
      expect(service.getCoins()).toBe(50);

      // Immediate duplicate invocation
      const call2 = service.recordLevelResult(1, 3000, 2);
      expect(call2.coinsAwarded).toBe(0);
      expect(service.getCoins()).toBe(50);

      const call3 = service.recordLevelResult(1, 3000, 2);
      expect(call3.coinsAwarded).toBe(0);
      expect(service.getCoins()).toBe(50);
    });

    it('preserves existing booster inventory and audio settings when awarding coins', () => {
      service.addBooster('hammer', 3);
      service.setAudioSettings({ muted: true });

      service.recordLevelResult(1, 2500, 2);

      expect(service.getCoins()).toBe(50);
      expect(service.getBoosterCount('hammer')).toBe(3);
      expect(service.getAudioSettings().muted).toBe(true);
    });

    it('persists coins to fallback in-memory on backend write failure during recordLevelResult', () => {
      const failingBackend: StorageBackend = {
        getItem: () => null,
        setItem: () => {
          throw new Error('QuotaExceededError: disk full');
        },
        removeItem: () => {},
      };

      const failingService = new StorageService(failingBackend);

      let res: any;
      expect(() => {
        res = failingService.recordLevelResult(1, 5000, 3);
      }).not.toThrow();

      expect(res.coinsAwarded).toBe(50);
      expect(failingService.getCoins()).toBe(50);
      expect(failingService.isLevelUnlocked(2)).toBe(true);
      expect(failingService.getLevelProgress(1)?.stars).toBe(3);
    });
  });

  describe('Hearts System', () => {
    it('starts with 5 hearts, deducts 1 on loss, and blocks at 0 until refilled', () => {
      expect(service.getHearts()).toBe(5);
      expect(service.hasHearts()).toBe(true);

      for (let i = 4; i >= 0; i--) {
        expect(service.deductHeart()).toBe(i);
      }
      expect(service.getHearts()).toBe(0);
      expect(service.hasHearts()).toBe(false);
      expect(service.deductHeart()).toBe(0);

      expect(service.refillHearts()).toBe(5);
      expect(service.hasHearts()).toBe(true);
    });
  });
});
