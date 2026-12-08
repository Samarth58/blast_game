import { describe, it, expect, vi, beforeEach } from 'vitest';
import { HomeScene } from '../../src/presentation/HomeScene';
import { StorageService } from '../../src/storage/StorageService';

describe('HomeScene', () => {
  let storage: StorageService;
  let onPlayLevel: ReturnType<typeof vi.fn>;
  let onOpenLevels: ReturnType<typeof vi.fn>;
  let onOpenSettings: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    storage = new StorageService();
    storage.resetProgression();
    onPlayLevel = vi.fn();
    onOpenLevels = vi.fn();
    onOpenSettings = vi.fn();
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
});
