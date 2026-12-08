import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/levels/levelData';
import { StudioEditorState } from '../../studio/editorState';

describe('StudioEditorState (Milestone 2)', () => {
  it('loads all 20 built-in levels cleanly', () => {
    const state = new StudioEditorState();
    for (const lvl of LEVELS) {
      state.loadBuiltIn(lvl.id);
      expect(state.level.id).toBe(lvl.id);
      expect(state.validation.valid).toBe(true);
    }
  });

  it('supports board editing, multi-cell cubes, overlap detection, and topQueue', () => {
    const state = new StudioEditorState();
    state.newLevel(200, 'Editor Test');
    state.setBoardDimensions(5, 5);
    expect(state.level.board.columns).toBe(5);
    expect(state.level.board.rows).toBe(5);

    const mb = state.placeCube({ color: 'blue', hp: 4, maxHp: 4, col: 0, row: 0, width: 2, height: 2 });
    expect(state.findCubeAt(1, 1)?.id).toBe(mb.id);
    expect(state.validation.valid).toBe(true);

    // Overlapping cube triggers OVERLAPPING_CUBE
    const overlap = state.placeCube({ color: 'red', hp: 1, maxHp: 1, col: 1, row: 1 });
    expect(state.validation.valid).toBe(false);
    expect(state.validation.errors.some((e) => e.code === 'OVERLAPPING_CUBE')).toBe(true);

    state.removeCube(overlap.id);
    expect(state.validation.valid).toBe(true);

    state.addTopQueueCube(0, { color: 'green', hp: 2, maxHp: 2 });
    expect(state.level.board.topQueue?.[0]).toHaveLength(1);
    state.removeTopQueueCube(0, 0);
    expect(state.level.board.topQueue?.[0]).toHaveLength(0);
  });

  it('supports queue editing, locks, and mystery shooters', () => {
    const state = new StudioEditorState();
    state.newLevel(201, 'Queue Test');
    state.addQueueColumn();
    expect(state.level.queue.columns).toHaveLength(5);

    state.updateQueueColumn(0, { isLocked: true, requiredKeys: 2 });
    expect(state.level.queue.columns[0].isLocked).toBe(true);
    expect(state.validation.warnings.some((w) => w.code === 'INSUFFICIENT_KEYS')).toBe(true);

    state.addShooter(0, { color: 'yellow', ammo: 6, maxAmmo: 6, isMystery: true });
    expect(state.level.queue.columns[0].shooters).toHaveLength(1);

    state.updateShooter(0, 0, { ammo: 4 });
    expect(state.level.queue.columns[0].shooters[0].ammo).toBe(4);

    state.removeShooter(0, 0);
    expect(state.level.queue.columns[0].shooters).toHaveLength(0);

    state.removeQueueColumn(4);
    expect(state.level.queue.columns).toHaveLength(4);
  });

  it('supports undo and redo across edits', () => {
    const state = new StudioEditorState();
    state.newLevel(202, 'Undo Test');
    expect(state.canUndo()).toBe(false);

    state.placeCube({ color: 'blue', hp: 1, maxHp: 1, col: 0, row: 0 });
    expect(state.level.board.cubes).toHaveLength(1);
    expect(state.canUndo()).toBe(true);

    expect(state.undo()).toBe(true);
    expect(state.level.board.cubes).toHaveLength(0);
    expect(state.canRedo()).toBe(true);

    expect(state.redo()).toBe(true);
    expect(state.level.board.cubes).toHaveLength(1);
  });

  it('round-trips JSON while preserving unknown fields', () => {
    const state = new StudioEditorState();
    state.newLevel(203, 'Roundtrip');
    state.updateMetadata({ customStudioTag: 'v1' });
    const exported = state.exportJson();
    expect(exported.json).not.toBeNull();

    const imported = state.importJson(exported.json!);
    expect(imported.validation.valid).toBe(true);
    expect(state.level.customStudioTag).toBe('v1');
  });
});
