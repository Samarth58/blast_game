import { Application, Container } from 'pixi.js';
import { calculateViewportFit } from './rendering/ViewportManager';
import { GameController } from './core/GameController';
import { GameScene } from './presentation/GameScene';
import { PRESENTATION_LAYOUT } from './presentation/theme';
import { StorageService } from './storage/StorageService';
import { PLAYABLE_LEVELS, LevelConfig } from './levels/levelData';
import { loadCustomLevels } from './levels/customLevelLoader';
import { LevelSelectScene } from './presentation/LevelSelectScene';
import { LoadingScene } from './presentation/LoadingScene';
import { HomeScene } from './presentation/HomeScene';
import { PauseOverlay } from './presentation/PauseOverlay';
import { AudioManager } from './audio/AudioManager';
import { LossReason } from './core/types';
import { AnimationManager } from './presentation/AnimationManager';

const LOGICAL_WIDTH = PRESENTATION_LAYOUT.logicalWidth;
const LOGICAL_HEIGHT = PRESENTATION_LAYOUT.logicalHeight;

async function waitForFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts?.ready) return;
  await Promise.race([
    document.fonts.ready,
    new Promise((resolve) => setTimeout(resolve, 600)),
  ]);
}

/**
 * Initializes and bootstraps the PixiJS v8 Application with all 7 Stitch screens.
 */
async function bootstrap(): Promise<void> {
  const container = document.getElementById('game-container');
  const loadingIndicator = document.getElementById('loading-indicator');
  const fallbackMessage = document.getElementById('fallback-message');

  if (!container) {
    throw new Error('Container element #game-container not found.');
  }

  await waitForFonts();

  const app = new Application();

  try {
    await app.init({
      width: LOGICAL_WIDTH,
      height: LOGICAL_HEIGHT,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
      antialias: true,
      backgroundColor: PRESENTATION_LAYOUT.darkSurface,
    });

    container.appendChild(app.canvas);
  } catch (error) {
    console.error('Failed to initialize PixiJS v8 renderer:', error);
    if (loadingIndicator) loadingIndicator.style.display = 'none';
    if (fallbackMessage) fallbackMessage.style.display = 'block';
    return;
  }

  // Root content container pinned to 540x960 logical coordinates
  const root = new Container();
  app.stage.addChild(root);

  const storageService = new StorageService();
  storageService.getHearts();

  window.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      storageService.getHearts();
      activeHomeScene?.syncHeartsHud();
    }
  });
  window.addEventListener('focus', () => {
    storageService.getHearts();
    activeHomeScene?.syncHeartsHud();
  });
  const audioManager = new AudioManager(storageService);
  audioManager.startMusic();

  const transitionAnimManager = new AnimationManager();
  let activeLoadingScene: LoadingScene | null = null;
  let activeHomeScene: HomeScene | null = null;
  let activeLevelSelectScene: LevelSelectScene | null = null;
  let activeGameScene: GameScene | null = null;
  let activeController: GameController | null = null;
  let customLevels: LevelConfig[] = [];

  void loadCustomLevels('./levels/').then((res) => {
    customLevels = res.levels;
    if (res.errors.length > 0) {
      console.warn('[CustomLevels]', res.errors);
    }
    activeLevelSelectScene?.setCustomLevels(customLevels);
  });
  let activeSettingsOverlay: PauseOverlay | null = null;

  const clearNonTargetScenes = (keep: 'loading' | 'home' | 'levels' | 'game') => {
    if (keep !== 'loading' && activeLoadingScene) {
      const s = activeLoadingScene;
      activeLoadingScene = null;
      s.eventMode = 'none';
      transitionAnimManager.fadeOut(s, 0.14, () => {
        root.removeChild(s);
        s.destroy({ children: true });
      });
    }
    if (keep !== 'home' && activeHomeScene && activeHomeScene.visible) {
      const s = activeHomeScene;
      s.eventMode = 'none';
      transitionAnimManager.fadeOut(s, 0.14, () => {
        s.visible = false;
        s.eventMode = 'auto';
      });
    }
    if (keep !== 'levels' && activeLevelSelectScene && activeLevelSelectScene.visible) {
      const s = activeLevelSelectScene;
      s.eventMode = 'none';
      transitionAnimManager.fadeOut(s, 0.14, () => {
        s.visible = false;
        s.eventMode = 'auto';
      });
    }
    if (activeGameScene) {
      const s = activeGameScene;
      activeGameScene = null;
      activeController = null;
      s.eventMode = 'none';
      transitionAnimManager.fadeOut(s, 0.14, () => {
        root.removeChild(s);
        s.destroy({ children: true });
      });
    }
  };

  const openSettingsModal = () => {
    if (activeSettingsOverlay) return;
    activeSettingsOverlay = new PauseOverlay({
      levelId: 1,
      levelName: 'Settings',
      audioManager,
      onResume: () => {
        if (activeSettingsOverlay) {
          root.removeChild(activeSettingsOverlay);
          activeSettingsOverlay.destroy({ children: true });
          activeSettingsOverlay = null;
        }
      },
      onRestart: () => {
        if (activeSettingsOverlay) {
          root.removeChild(activeSettingsOverlay);
          activeSettingsOverlay.destroy({ children: true });
          activeSettingsOverlay = null;
        }
        showHome();
      },
      onGoToLevels: () => {
        if (activeSettingsOverlay) {
          root.removeChild(activeSettingsOverlay);
          activeSettingsOverlay.destroy({ children: true });
          activeSettingsOverlay = null;
        }
        showHome();
      },
    });
    root.addChild(activeSettingsOverlay);
  };

  const showHome = () => {
    clearNonTargetScenes('home');
    if (!activeHomeScene) {
      activeHomeScene = new HomeScene({
        storageService,
        audioManager,
        onPlayLevel: (lvl) => startLevel(lvl),
        onOpenLevels: () => showLevelSelect(),
        onOpenSettings: () => openSettingsModal(),
      });
      root.addChild(activeHomeScene);
    } else {
      activeHomeScene.refresh();
      activeHomeScene.visible = true;
      activeHomeScene.eventMode = 'auto';
    }
    transitionAnimManager.fadeIn(activeHomeScene, 0.16);
  };

  const showLevelSelect = () => {
    clearNonTargetScenes('levels');
    if (!activeLevelSelectScene) {
      activeLevelSelectScene = new LevelSelectScene({
        storageService,
        audioManager,
        onSelectLevel: (lvl) => startLevel(lvl),
        customLevels,
        onSelectCustomLevel: (lvl) => startLevel(lvl, true),
        onBackToHome: () => showHome(),
        onOpenSettings: () => openSettingsModal(),
      });
      root.addChild(activeLevelSelectScene);
    } else {
      activeLevelSelectScene.refresh();
      activeLevelSelectScene.visible = true;
      activeLevelSelectScene.eventMode = 'auto';
    }
    transitionAnimManager.fadeIn(activeLevelSelectScene, 0.16);
  };

  const startLevel = (levelConfig: LevelConfig, isCustom = false) => {
    clearNonTargetScenes('game');

    const controller = new GameController(levelConfig);
    activeController = controller;

    const gameScene = new GameScene({
      controller,
      coinBalance: storageService.getCoins(),
      storageService,
      highestUnlockedLevel: storageService.loadProgression().highestUnlockedLevel,
      audioManager,
      onBackToLevels: () => {
        if (isCustom) showLevelSelect();
        else showHome();
      },
      onRestart: () => {
        startLevel(levelConfig, isCustom);
      },
      onVictory: (finalScore, stars) => {
        const result = isCustom
          ? { isNewHigh: false, coinsAwarded: 0 }
          : storageService.recordLevelResult(levelConfig.id, finalScore, stars);
        const { isNewHigh, coinsAwarded } = result;
        const coinBalance = storageService.getCoins();
        gameScene.updateCoinBalance(coinBalance);
        const progress = isCustom ? undefined : storageService.getLevelProgress(levelConfig.id);
        const hasNextLevel = !isCustom && levelConfig.id < PLAYABLE_LEVELS.length;

        gameScene.showVictoryOverlay({
          levelId: levelConfig.id,
          score: finalScore,
          bestScore: progress?.bestScore ?? finalScore,
          stars,
          isNewHigh,
          coinsAwarded,
          coinBalance,
          hasNextLevel,
          onNextLevel: () => {
            const nextLvl = PLAYABLE_LEVELS.find((l) => l.id === levelConfig.id + 1);
            if (nextLvl) startLevel(nextLvl);
            else showLevelSelect();
          },
          onReplay: () => {
            startLevel(levelConfig, isCustom);
          },
          onGoToLevels: () => {
            if (isCustom) showLevelSelect();
            else showHome();
          },
        });
      },
      onDefeat: (reason: LossReason, finalScore: number) => {
        const remainingHearts = isCustom ? storageService.getHearts() : storageService.deductHeart();
        gameScene.showDefeatOverlay({
          levelId: levelConfig.id,
          reason,
          score: finalScore,
          remainingHearts,
          onRetry: () => {
            if (isCustom || storageService.hasHearts()) {
              startLevel(levelConfig, isCustom);
            } else {
              showHome();
            }
          },
          onGoToLevels: () => {
            showHome();
          },
        });
      },
    });

    activeGameScene = gameScene;
    (window as any).__activeGameScene = gameScene;
    root.addChild(gameScene);
    transitionAnimManager.fadeIn(gameScene, 0.16);
  };

  // URL deep-linking support for all 7 screens + default Loading -> Home flow
  const urlParams = new URLSearchParams(window.location.search);
  const targetLevelId = parseInt(urlParams.get('level') || '', 10);
  const viewParam = urlParams.get('view');
  const holdLoading = urlParams.get('hold') === '1';

  if (!isNaN(targetLevelId) && targetLevelId >= 1 && targetLevelId <= PLAYABLE_LEVELS.length) {
    const targetLvl = PLAYABLE_LEVELS.find((l) => l.id === targetLevelId)!;
    startLevel(targetLvl);
  } else if (viewParam === 'level-select') {
    showLevelSelect();
  } else if (viewParam === 'home') {
    showHome();
  } else {
    activeLoadingScene = new LoadingScene({
      durationSeconds: holdLoading ? 9999 : 0.9,
      onComplete: () => {
        if (!holdLoading) {
          showHome();
        }
      },
    });
    root.addChild(activeLoadingScene);
  }

  // Fixed-step 60Hz simulation ticker
  const FIXED_STEP = 1 / 60;
  let accumulator = 0;

  app.ticker.add((ticker) => {
    const deltaSeconds = Math.min(ticker.deltaMS / 1000, 0.1);

    transitionAnimManager.update(deltaSeconds);

    if (activeLoadingScene) {
      activeLoadingScene.update(deltaSeconds);
    }

    if (activeHomeScene && activeHomeScene.visible) {
      activeHomeScene.update(deltaSeconds);
    }

    if (activeLevelSelectScene && activeLevelSelectScene.visible) {
      activeLevelSelectScene.update(deltaSeconds);
    }

    if (activeSettingsOverlay) {
      activeSettingsOverlay.update(deltaSeconds);
    }

    if (activeController && activeGameScene) {
      accumulator += deltaSeconds;

      let ticked = false;
      while (accumulator >= FIXED_STEP) {
        if (!activeController || !activeGameScene) break;
        const events = activeController.tick();
        if (events.length > 0 && activeGameScene) {
          activeGameScene.handleGameEvents(events);
        }
        accumulator -= FIXED_STEP;
        ticked = true;
      }

      if (activeGameScene) {
        activeGameScene.updateAnimations(deltaSeconds);
      }

      if (ticked && activeController && activeGameScene) {
        activeGameScene.syncFromController(activeController);
      }
    }
  });

  app.render();

  if (loadingIndicator) {
    loadingIndicator.style.opacity = '0';
    setTimeout(() => {
      loadingIndicator.remove();
    }, 250);
  }

  console.log(`This is Blast! initialized with ${app.renderer.name} renderer.`);

  const handleResize = () => {
    const containerW = window.innerWidth;
    const containerH = window.innerHeight;
    const fit = calculateViewportFit(containerW, containerH, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    app.canvas.style.position = 'absolute';
    app.canvas.style.width = `${fit.width}px`;
    app.canvas.style.height = `${fit.height}px`;
    app.canvas.style.left = `${fit.offsetX}px`;
    app.canvas.style.top = `${fit.offsetY}px`;

    app.render();
  };

  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', handleResize);
  handleResize();

  const liveStatusEl = document.getElementById('game-status-live');
  const announce = (msg: string) => {
    if (liveStatusEl) liveStatusEl.textContent = msg;
  };

  const dispatchColumn = (colIndex: number) => {
    if (!activeController || !activeGameScene) return;
    if (activeController.getStatus() !== 'PLAYING') return;
    const res = activeController.dispatchShooter(colIndex);
    if (res.success) {
      activeGameScene.handleGameEvents(res.events);
      activeGameScene.syncFromController(activeController);
      announce(`Dispatched shooter from column ${colIndex + 1}`);
    }
  };

  document.querySelectorAll('#a11y-controls button[data-a11y-col]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const col = Number((btn as HTMLElement).dataset.a11yCol);
      if (Number.isFinite(col)) dispatchColumn(col);
    });
  });

  window.addEventListener('keydown', (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.key >= '1' && e.key <= '5') {
      dispatchColumn(Number(e.key) - 1);
      return;
    }

    if (e.key === 'Escape' && activeGameScene && activeController?.getStatus() === 'PLAYING') {
      activeGameScene.emit('pauseRequested');
      announce('Game paused');
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
