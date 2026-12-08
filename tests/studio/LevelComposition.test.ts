import { describe, expect, it } from 'vitest';
import { GameController } from '../../src/core/GameController';
import { createBlankLevel, StudioEditorState } from '../../studio/editorState';
import { cloneBuiltInLevel } from '../../studio/levelStore';
import { computeLevelComposition } from '../../studio/levelComposition';

describe('Studio Level Composition & Level 21 Authoring', () => {
  it('computes exact totalPieces matching totalCubes without double counting', () => {
    const level14 = cloneBuiltInLevel(14);
    const comp14 = computeLevelComposition(level14);
    expect(comp14.totalPieces).toBe(543);
    expect(comp14.initialBoardPieces + comp14.incomingPieces).toBe(comp14.totalPieces);

    const level20 = cloneBuiltInLevel(20);
    const comp20 = computeLevelComposition(level20);
    expect(comp20.totalPieces).toBe(500);
    expect(comp20.initialBoardPieces + comp20.incomingPieces).toBe(comp20.totalPieces);
  });

  it('authors a valid, playable Level 21 through StudioEditorState and runs in GameController', () => {
    const blank = createBlankLevel(21, 'Level 21');
    blank.queue.columns[0].shooters.push({ id: 'l21_s0', color: 'blue', ammo: 150, maxAmmo: 150 });
    blank.queue.columns[1].shooters.push({ id: 'l21_s1', color: 'red', ammo: 150, maxAmmo: 150 });
    blank.queue.columns[2].shooters.push({ id: 'l21_s2', color: 'yellow', ammo: 150, maxAmmo: 150 });
    blank.queue.columns[3].shooters.push({ id: 'l21_s3', color: 'green', ammo: 150, maxAmmo: 150 });

    const editor = new StudioEditorState(blank);
    editor.applyGeneratedComposition({
      totalPieceTarget: 520,
      colors: ['blue', 'red', 'yellow', 'green'],
      obstacleCount: 2,
      multiHpCount: 4,
      keyCount: 1,
    });

    const comp = computeLevelComposition(editor.level);
    expect(comp.totalPieces).toBe(520);
    expect(comp.initialBoardPieces).toBe(36);
    expect(comp.incomingPieces).toBe(484);
    expect(comp.obstaclePieces).toBe(2);
    expect(comp.multiHpPieces).toBe(4);
    expect(comp.keyPieces).toBe(1);
    expect(editor.validation.valid).toBe(true);

    const controller = new GameController(editor.level);
    expect(controller.getStatus()).toBe('PLAYING');
  });
});
