import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/levels/levelData';
import { cloneBuiltInLevel, exportLevelJson, importLevelJson } from '../../studio/levelStore';
import { validateLevelData } from '../../studio/levelValidator';

describe('Studio LevelValidator & LevelStore (Milestone 1)', () => {
  it('validates all 20 built-in levels without structural errors', () => {
    for (const level of LEVELS) {
      const result = validateLevelData(level);
      expect(result.valid, `Level ${level.id} (${level.name}) errors: ${JSON.stringify(result.errors)}`).toBe(true);
      expect(result.errors).toHaveLength(0);
    }
  });

  it('detects missing required fields', () => {
    const result = validateLevelData({});
    expect(result.valid).toBe(false);
    const codes = result.errors.map((e) => e.code);
    expect(codes).toContain('MISSING_ID');
    expect(codes).toContain('MISSING_NAME');
    expect(codes).toContain('MISSING_BOARD');
    expect(codes).toContain('MISSING_QUEUE');
  });

  it('detects duplicate cube and shooter IDs', () => {
    const level = cloneBuiltInLevel(1);
    level.board.cubes[1].id = level.board.cubes[0].id;
    level.queue.columns[0].shooters[1].id = level.queue.columns[0].shooters[0].id;

    const result = validateLevelData(level);
    expect(result.valid).toBe(false);
    const codes = result.errors.map((e) => e.code);
    expect(codes).toContain('DUPLICATE_CUBE_ID');
    expect(codes).toContain('DUPLICATE_SHOOTER_ID');
  });

  it('detects out-of-bounds cubes', () => {
    const level = cloneBuiltInLevel(1);
    level.board.cubes[0].col = level.board.columns;
    const result = validateLevelData(level);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === 'OUT_OF_BOUNDS_CUBE')).toBe(true);
  });

  it('detects overlapping multi-cell cubes', () => {
    const level = cloneBuiltInLevel(1);
    level.board.cubes = [
      { id: 'mb1', color: 'blue', hp: 4, maxHp: 4, col: 0, row: 0, width: 2, height: 2 },
      { id: 'c1', color: 'red', hp: 1, maxHp: 1, col: 1, row: 1 },
    ];
    const result = validateLevelData(level);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === 'OVERLAPPING_CUBE')).toBe(true);
  });

  it('detects invalid cube HP (<= 0 or > maxHp)', () => {
    const level = cloneBuiltInLevel(1);
    level.board.cubes[0].hp = 0;
    level.board.cubes[1].hp = 5;
    level.board.cubes[1].maxHp = 2;

    const result = validateLevelData(level);
    expect(result.valid).toBe(false);
    expect(result.errors.filter((e) => e.code === 'INVALID_CUBE_HP')).toHaveLength(2);
  });

  it('detects invalid shooter ammunition (<= 0 or > maxAmmo)', () => {
    const level = cloneBuiltInLevel(1);
    level.queue.columns[0].shooters[0].ammo = 0;
    level.queue.columns[0].shooters[1].ammo = 10;
    level.queue.columns[0].shooters[1].maxAmmo = 5;

    const result = validateLevelData(level);
    expect(result.valid).toBe(false);
    expect(result.errors.filter((e) => e.code === 'INVALID_SHOOTER_AMMO')).toHaveLength(2);
  });

  it('emits gameplay warnings without failing validation when total ammo != total HP', () => {
    const level = cloneBuiltInLevel(1);
    level.queue.columns[0].shooters[0].ammo = 999;
    level.queue.columns[0].shooters[0].maxAmmo = 999;
    level.board.cubes[0].color = 'purple';

    const result = validateLevelData(level);
    expect(result.valid).toBe(true);
    expect(result.warnings.some((w) => w.code === 'UNMATCHED_BOARD_COLORS')).toBe(true);
  });

  it('deep-clones built-in levels without mutating source LEVELS', () => {
    const originalName = LEVELS[0].name;
    const cloned = cloneBuiltInLevel(LEVELS[0].id);
    cloned.name = 'Modified Clone';
    cloned.board.cubes[0].hp = 99;

    expect(LEVELS[0].name).toBe(originalName);
    expect(LEVELS[0].board.cubes[0].hp).not.toBe(99);
  });

  it('preserves unknown/future-compatible fields during JSON import and export', () => {
    const level = cloneBuiltInLevel(1);
    level.futureFeatureFlag = { enabled: true, version: 2 };
    const exported = exportLevelJson(level);
    expect(exported.validation.valid).toBe(true);
    expect(exported.json).not.toBeNull();

    const imported = importLevelJson(exported.json!);
    expect(imported.validation.valid).toBe(true);
    expect(imported.level?.futureFeatureFlag).toEqual({ enabled: true, version: 2 });
  });
});
