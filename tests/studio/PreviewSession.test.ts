import { describe, expect, it } from 'vitest';
import { GameController } from '../../src/core/GameController';
import { toRuntimeLevelConfig } from '../../src/levels/customLevelLoader';
import { StudioEditorState } from '../../studio/editorState';
import { cloneLevel } from '../../studio/levelStore';
import { StudioPreviewSession } from '../../studio/previewSession';

describe('StudioPreviewSession & Unsaved Playtest (M4)', () => {
  it('playtests an unsaved Studio level in real GameController without mutating editor state', () => {
    const state = new StudioEditorState();
    state.newLevel(500, 'Unsaved Playtest');
    state.placeCube({ color: 'blue', hp: 2, maxHp: 2, col: 0, row: 5 });
    state.addShooter(0, { color: 'blue', ammo: 5, maxAmmo: 5 });

    const runtimeConfig = toRuntimeLevelConfig(cloneLevel(state.level));
    const controller = new GameController(runtimeConfig);
    expect(controller.dispatchShooter(0).success).toBe(true);

    for (let i = 0; i < 120; i++) {
      controller.tick();
    }

    // Editor state remains untouched after simulation
    expect(state.level.board.cubes[0].hp).toBe(2);
    expect(state.level.queue.columns[0].shooters[0].ammo).toBe(5);
  });

  it('manages preview session active state and safe destroy cleanup', () => {
    const session = new StudioPreviewSession();
    expect(session.isActive()).toBe(false);
    session.destroy();
    expect(session.isActive()).toBe(false);
  });
});
