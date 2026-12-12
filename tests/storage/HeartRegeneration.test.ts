import { describe, expect, it, beforeEach } from 'vitest';
import {
  HEART_REGEN_INTERVAL_MS,
  MAX_HEARTS,
  StorageService,
} from '../../src/storage/StorageService';
import { formatHeartCountdown } from '../../src/presentation/ui/StitchNavChrome';

describe('Heart Regeneration System', () => {
  let storage: StorageService;

  beforeEach(() => {
    const store = new Map<string, string>();
    storage = new StorageService({
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    });
  });

  it('starts at MAX_HEARTS (5) with 30-minute regen interval', () => {
    expect(MAX_HEARTS).toBe(5);
    expect(HEART_REGEN_INTERVAL_MS).toBe(30 * 60 * 1000);
    expect(storage.getHearts(1_000_000)).toBe(5);
    expect(storage.getNextHeartRegenMs(1_000_000)).toBe(0);
  });

  it('regenerates 1 heart every 30 minutes across 0, 1, 4, and 5 lives', () => {
    const t0 = 10_000_000;
    for (let i = 0; i < 5; i++) {
      storage.deductHeart(t0);
    }
    expect(storage.getHearts(t0)).toBe(0);

    // 29m 59s -> still 0
    expect(storage.getHearts(t0 + HEART_REGEN_INTERVAL_MS - 1000)).toBe(0);
    // 30m -> 1 heart
    expect(storage.getHearts(t0 + HEART_REGEN_INTERVAL_MS)).toBe(1);
    // 2h (4 intervals) -> 4 hearts
    expect(storage.getHearts(t0 + 4 * HEART_REGEN_INTERVAL_MS)).toBe(4);
    // 5h (10 intervals) -> capped at 5 hearts, countdown 0
    expect(storage.getHearts(t0 + 10 * HEART_REGEN_INTERVAL_MS)).toBe(5);
    expect(storage.getNextHeartRegenMs(t0 + 10 * HEART_REGEN_INTERVAL_MS)).toBe(0);
  });

  it('handles backward system clock changes without getting stuck', () => {
    const t0 = 100_000_000;
    storage.deductHeart(t0); // 4 hearts, lastRegen = t0
    const backward = t0 - 60_000;
    expect(storage.getHearts(backward)).toBe(4);
    // 30 minutes after the clamped backward timestamp -> regenerates to 5
    expect(storage.getHearts(backward + HEART_REGEN_INTERVAL_MS)).toBe(5);
  });

  it('handles repeated startup calls and multiple refill calls idempotently', () => {
    const t0 = 50_000_000;
    storage.deductHeart(t0);
    storage.deductHeart(t0);
    expect(storage.getHearts(t0)).toBe(3);
    expect(storage.getHearts(t0)).toBe(3);

    storage.refillHearts();
    storage.refillHearts();
    expect(storage.getHearts(t0)).toBe(5);
    expect(storage.getNextHeartRegenMs(t0)).toBe(0);
  });

  it('formats countdown as MM:SS', () => {
    expect(formatHeartCountdown(24 * 60 * 1000 + 35 * 1000)).toBe('24:35');
    expect(formatHeartCountdown(0)).toBe('00:00');
  });

  it('persists lastHeartRegenAt and regenerates across browser refresh and close/reopen', () => {
    const persisted = new Map<string, string>();
    const makeBackend = () => ({
      getItem: (k: string) => persisted.get(k) ?? null,
      setItem: (k: string, v: string) => {
        persisted.set(k, v);
      },
      removeItem: (k: string) => {
        persisted.delete(k);
      },
    });

    const t0 = 1_700_000_000_000;
    const session1 = new StorageService(makeBackend());
    for (let i = 0; i < 5; i++) {
      session1.deductHeart(t0);
    }
    expect(session1.getHearts(t0)).toBe(0);

    const rawSaved = persisted.get('blast_game_progression_v1');
    expect(rawSaved).toBeTruthy();
    const parsed = JSON.parse(rawSaved!) as { hearts: number; lastHeartRegenAt?: number };
    expect(parsed.hearts).toBe(0);
    expect(parsed.lastHeartRegenAt).toBe(t0);

    // Simulated browser refresh after 10 minutes: 0 hearts, 20:00 remaining
    const session2 = new StorageService(makeBackend());
    const after10m = session2.getHeartRegenState(t0 + 10 * 60 * 1000);
    expect(after10m.hearts).toBe(0);
    expect(after10m.nextRegenMs).toBe(20 * 60 * 1000);

    // Simulated browser close and reopen after 95 minutes: 3 hearts, 25:00 remaining
    const session3 = new StorageService(makeBackend());
    const after95m = session3.getHeartRegenState(t0 + 95 * 60 * 1000);
    expect(after95m.hearts).toBe(3);
    expect(after95m.nextRegenMs).toBe(25 * 60 * 1000);

    // Simulated reopen after 3 hours: capped at 5 hearts, countdown 0, lastHeartRegenAt cleared
    const session4 = new StorageService(makeBackend());
    const after3h = session4.getHeartRegenState(t0 + 180 * 60 * 1000);
    expect(after3h.hearts).toBe(5);
    expect(after3h.nextRegenMs).toBe(0);
    const finalParsed = JSON.parse(persisted.get('blast_game_progression_v1')!) as {
      hearts: number;
      lastHeartRegenAt?: number;
    };
    expect(finalParsed.lastHeartRegenAt).toBeUndefined();
  });
});
