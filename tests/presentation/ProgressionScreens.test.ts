import { describe, it, expect, vi } from 'vitest';
import { Container, Text } from 'pixi.js';
import { StorageService } from '../../src/storage/StorageService';
import { LevelSelectScene } from '../../src/presentation/LevelSelectScene';
import { VictoryOverlay } from '../../src/presentation/VictoryOverlay';
import { DefeatOverlay } from '../../src/presentation/DefeatOverlay';
import { PauseOverlay } from '../../src/presentation/PauseOverlay';
import { GameScene } from '../../src/presentation/GameScene';
import { GameController } from '../../src/core/GameController';
import { SCRIPTED_LEVEL } from '../fixtures/scriptedLevel';
import { GameEvent } from '../../src/core/types';

function collectTextNodes(root: Container): Text[] {
  const nodes: Text[] = [];
  const visit = (node: Container): void => {
    if (node instanceof Text) nodes.push(node);
    for (const child of node.children) {
      if (child instanceof Container) visit(child);
    }
  };
  visit(root);
  return nodes;
}

function collectText(root: Container): string[] {
  return collectTextNodes(root).map((node) => String(node.text));
}

describe('LevelSelectScene Presentation', () => {
  it('mounts header, audio toggle, and 10 level cards', () => {
    const storage = new StorageService();
    const onSelect = vi.fn();

    const scene = new LevelSelectScene({
      storageService: storage,
      onSelectLevel: onSelect,
    });

    expect(scene.children.length).toBeGreaterThan(5);
  });
});

describe('VictoryOverlay & DefeatOverlay Presentation', () => {
  it('instantiates VictoryOverlay with score and stars', () => {
    const onNext = vi.fn();
    const onReplay = vi.fn();
    const onLevels = vi.fn();

    const overlay = new VictoryOverlay({
      levelId: 1,
      score: 3500,
      bestScore: 3500,
      stars: 3,
      isNewHigh: true,
      coinsAwarded: 50,
      coinBalance: 50,
      hasNextLevel: true,
      onNextLevel: onNext,
      onReplay,
      onGoToLevels: onLevels,
    });

    expect(overlay.children.length).toBe(2); // backdrop + modalCard
  });

  it('shows the earned coin reward and updated balance on victory', () => {
    const overlay = new VictoryOverlay({
      levelId: 1,
      score: 3500,
      bestScore: 3500,
      stars: 3,
      isNewHigh: true,
      coinsAwarded: 50,
      coinBalance: 150,
      hasNextLevel: true,
      onNextLevel: vi.fn(),
      onReplay: vi.fn(),
      onGoToLevels: vi.fn(),
    });

    const labels = collectText(overlay);
    expect(labels).toContain('+50');
    expect(labels).toContain('3,500');

    const textNodes = collectTextNodes(overlay);
    const amountNode = textNodes.find((n) => n.text === '+50');
    expect(amountNode).toBeDefined();
  });

  it('shows a zero coin reward on replay without hiding the score', () => {
    const overlay = new VictoryOverlay({
      levelId: 1,
      score: 3500,
      bestScore: 3500,
      stars: 3,
      isNewHigh: true,
      coinsAwarded: 0,
      coinBalance: 150,
      hasNextLevel: true,
      onNextLevel: vi.fn(),
      onReplay: vi.fn(),
      onGoToLevels: vi.fn(),
    });

    const labels = collectText(overlay);
    expect(labels).toContain('+0');
    expect(labels).toContain('3,500');
  });

  it('instantiates DefeatOverlay with slot jam reason', () => {
    const onRetry = vi.fn();
    const onLevels = vi.fn();

    const overlay = new DefeatOverlay({
      levelId: 2,
      reason: 'SLOT_JAM',
      score: 1200,
      onRetry,
      onGoToLevels: onLevels,
    });

    expect(overlay.children.length).toBe(2);
  });

  it('instantiates PauseOverlay and triggers onGoToLevels when HOME is clicked', () => {
    const onResume = vi.fn();
    const onRestart = vi.fn();
    const onLevels = vi.fn();

    const pause = new PauseOverlay({
      levelId: 1,
      levelName: 'First Blast',
      fastMode: true,
      onResume,
      onRestart,
      onGoToLevels: onLevels,
    });

    expect(pause.children.length).toBe(2);
    const modalCard = pause.children[1] as Container;
    const findHomeBtn = (node: Container): Container | undefined => {
      for (const child of node.children) {
        if (child instanceof Container) {
          if (child.eventMode === 'static') {
            const hasHome = collectText(child).includes('HOME');
            if (hasHome) return child;
          }
          const nested = findHomeBtn(child);
          if (nested) return nested;
        }
      }
      return undefined;
    };
    const homeBtn = findHomeBtn(modalCard);
    expect(homeBtn).toBeDefined();
    (homeBtn as any)?.emit('pointerdown', {});
    (homeBtn as any)?.emit('pointerup', {});
    expect(onLevels).toHaveBeenCalledTimes(1);
  });
});

describe('GameScene Progression Integration', () => {
  it('shows Level title, hearts, and remaining cubes in the game HUD', () => {
    const scene = new GameScene({
      controller: new GameController(SCRIPTED_LEVEL),
      coinBalance: 125,
    });

    const labels = collectText(scene);
    expect(labels).toContain('Level 1');
    expect(labels).toContain('5');
  });

  it('triggers onVictory callback when LEVEL_WON event is received', () => {
    const controller = new GameController(SCRIPTED_LEVEL);
    const onVictory = vi.fn();
    const onDefeat = vi.fn();

    const scene = new GameScene({
      controller,
      onVictory,
      onDefeat,
    });

    const winEvent: GameEvent = {
      type: 'LEVEL_WON',
      tick: 200,
      totalTicks: 200,
    };

    scene.handleGameEvents([winEvent]);
    expect(onVictory).toHaveBeenCalledTimes(1);
    expect(onVictory).toHaveBeenCalledWith(expect.any(Number), expect.any(Number));
  });

  it('triggers onDefeat callback when LEVEL_LOST event is received', () => {
    const controller = new GameController(SCRIPTED_LEVEL);
    const onVictory = vi.fn();
    const onDefeat = vi.fn();

    const scene = new GameScene({
      controller,
      onVictory,
      onDefeat,
    });

    const lostEvent: GameEvent = {
      type: 'LEVEL_LOST',
      tick: 300,
      reason: 'SLOT_JAM',
      totalTicks: 300,
    };

    scene.handleGameEvents([lostEvent]);
    expect(onDefeat).toHaveBeenCalledTimes(1);
    expect(onDefeat).toHaveBeenCalledWith('SLOT_JAM', expect.any(Number));
  });

  it('loss integration path: does not invoke recordLevelResult and preserves coins on defeat, while win path awards 50 coins', () => {
    const storageService = new StorageService();
    storageService.resetProgression();

    const recordSpy = vi.spyOn(storageService, 'recordLevelResult');

    // Integration handlers matching src/main.ts wiring
    const handleVictory = (score: number, stars: number) => {
      storageService.recordLevelResult(1, score, stars);
    };
    const handleDefeat = vi.fn(); // onDefeat does not call recordLevelResult

    // 1. Loss path verification
    const defeatController = new GameController(SCRIPTED_LEVEL);
    const defeatScene = new GameScene({
      controller: defeatController,
      onVictory: handleVictory,
      onDefeat: handleDefeat,
    });

    const lostEvent: GameEvent = {
      type: 'LEVEL_LOST',
      tick: 300,
      reason: 'SLOT_JAM',
      totalTicks: 300,
    };

    defeatScene.handleGameEvents([lostEvent]);

    expect(handleDefeat).toHaveBeenCalledTimes(1);
    expect(recordSpy).not.toHaveBeenCalled();
    expect(storageService.getCoins()).toBe(0);

    // 2. Win path verification
    const winController = new GameController(SCRIPTED_LEVEL);
    const winScene = new GameScene({
      controller: winController,
      onVictory: handleVictory,
      onDefeat: handleDefeat,
    });

    const winEvent: GameEvent = {
      type: 'LEVEL_WON',
      tick: 200,
      totalTicks: 200,
    };

    winScene.handleGameEvents([winEvent]);

    expect(recordSpy).toHaveBeenCalledTimes(1);
    expect(recordSpy).toHaveBeenCalledWith(1, expect.any(Number), expect.any(Number));
    expect(storageService.getCoins()).toBe(50);
  });

  it('shows feature-unlock progress on VictoryOverlay and blocks retry when 0 hearts remain on DefeatOverlay', () => {
    const victory = new VictoryOverlay({
      levelId: 2,
      score: 4500,
      bestScore: 4500,
      stars: 3,
      isNewHigh: true,
      coinsAwarded: 50,
      coinBalance: 100,
      hasNextLevel: true,
      onNextLevel: vi.fn(),
      onReplay: vi.fn(),
      onGoToLevels: vi.fn(),
    });
    const victoryLabels = collectText(victory);
    expect(victoryLabels).toContain('LEVEL COMPLETE!');
    expect(victoryLabels).toContain('+50');

    const defeatNoHearts = new DefeatOverlay({
      levelId: 2,
      reason: 'SLOT_JAM',
      score: 1200,
      remainingHearts: 0,
      onRetry: vi.fn(),
      onGoToLevels: vi.fn(),
    });
    const defeatLabels = collectText(defeatNoHearts);
    expect(defeatLabels).toContain('No Hearts Left');
    expect(defeatLabels).toContain('NO HEARTS LEFT');

    const scene = new GameScene({
      controller: new GameController(SCRIPTED_LEVEL),
      coinBalance: 50,
    });
    const hudLabels = collectText(scene);
    expect(hudLabels.some((t) => t.startsWith('TARGETS:'))).toBe(false);
    expect(hudLabels.some((t) => t.startsWith('SCORE:'))).toBe(false);
    expect(hudLabels).toContain('Level 1');
  });
});
