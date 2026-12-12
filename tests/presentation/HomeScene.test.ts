import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { HomeScene } from '../../src/presentation/HomeScene';
import { HEART_REGEN_INTERVAL_MS, MAX_HEARTS, StorageService } from '../../src/storage/StorageService';
import { StitchTopHud } from '../../src/presentation/ui/StitchNavChrome';

describe('HomeScene', () => {
  let storage: StorageService;
  let onPlayLevel: ReturnType<typeof vi.fn>;
  let onOpenLevels: ReturnType<typeof vi.fn>;
  let onOpenSettings: ReturnType<typeof vi.fn>;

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
    storage.resetProgression();
    onPlayLevel = vi.fn();
    onOpenLevels = vi.fn();
    onOpenSettings = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders progression-driven milestone pill and updates on refresh without rebuilding children', () => {
    const scene = new HomeScene({
      storageService: storage,
      onPlayLevel,
      onOpenLevels,
      onOpenSettings,
    });

    const initialChildCount = scene.children.length;
    expect(initialChildCount).toBeGreaterThan(0);

    // Complete 5 levels and refresh
    for (let i = 1; i <= 5; i++) {
      storage.recordLevelResult(i, 1000, 3);
    }
    scene.refresh();

    // Static structure is preserved; no full teardown/rebuild
    expect(scene.children.length).toBe(initialChildCount);
    scene.destroy({ children: true });
  });

  it('updates ambient animations and cleans up on destroy', () => {
    const scene = new HomeScene({
      storageService: storage,
      onPlayLevel,
      onOpenLevels,
      onOpenSettings,
    });

    expect(() => {
      scene.update(0.016);
      scene.update(0.5);
      scene.destroy({ children: true });
    }).not.toThrow();
    expect(onOpenLevels).not.toHaveBeenCalled();
  });

  it('automatically updates countdown and regenerated hearts while open', () => {
    vi.useFakeTimers();
    const t0 = 1_700_000_000_000;
    vi.setSystemTime(t0);

    for (let i = 0; i < MAX_HEARTS; i++) {
      storage.deductHeart(t0);
    }
    expect(storage.getHearts(t0)).toBe(0);

    const scene = new HomeScene({
      storageService: storage,
      onPlayLevel,
      onOpenLevels,
      onOpenSettings,
    });

    const topHud = scene.children.find((c) => c instanceof StitchTopHud) as StitchTopHud;
    expect(topHud).toBeDefined();
    const updateStatsSpy = vi.spyOn(topHud, 'updateStats');

    // Advance 5 seconds and tick scene.update(1)
    vi.setSystemTime(t0 + 5000);
    scene.update(1);
    expect(updateStatsSpy).toHaveBeenCalledWith(0, 0, MAX_HEARTS, HEART_REGEN_INTERVAL_MS - 5000);

    // Advance 30 minutes while scene stays open -> heart regenerates to 1
    vi.setSystemTime(t0 + HEART_REGEN_INTERVAL_MS);
    scene.update(1);
    expect(updateStatsSpy).toHaveBeenLastCalledWith(0, 1, MAX_HEARTS, HEART_REGEN_INTERVAL_MS);
    expect(storage.getHearts(t0 + HEART_REGEN_INTERVAL_MS)).toBe(1);

    scene.destroy({ children: true });
  });

  it('allows refilling hearts with coins in production mode via the + modal', () => {
    storage.addCoins(150);
    storage.deductHeart();
    storage.deductHeart();
    expect(storage.getHearts()).toBe(3);

    const scene = new HomeScene({
      storageService: storage,
      onPlayLevel,
      onOpenLevels,
      onOpenSettings,
    });

    // Force production mode check
    vi.spyOn(scene as unknown as { isDevMode: () => boolean }, 'isDevMode').mockReturnValue(false);

    // Trigger + button / refill modal
    (scene as unknown as { showRefillModal: () => void }).showRefillModal();
    const modal = scene.getChildByLabel('refill-modal');
    expect(modal).not.toBeNull();

    const actionBg = modal!.children.find(
      (child) => child.eventMode === 'static' && child.cursor === 'pointer'
    );
    expect(actionBg).toBeDefined();
    actionBg!.emit('pointertap', {} as never);

    expect(storage.getHearts()).toBe(MAX_HEARTS);
    expect(storage.getCoins()).toBe(50);
    expect(scene.getChildByLabel('refill-modal')).toBeNull();

    scene.destroy({ children: true });
  });
});
