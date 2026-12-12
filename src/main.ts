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
import { ParticleSystem } from './presentation/ParticleSystem';
import '@fontsource/boogaloo/400.css';
import '@fontsource/capriola/400.css';
import '@fontsource/source-code-pro/600.css';
import '@fontsource/source-code-pro/700.css';
import { loadUiFonts } from './ui/theme';
import { loadScreenBackgrounds, preloadUiIcons } from './ui/kit/IconLoader';
import { ScreenManager } from './ui/ScreenManager';
import { LoadingScreen } from './ui/screens/LoadingScreen';
import { VictoryScreen } from './ui/screens/VictoryScreen';
import { LevelFailedScreen } from './ui/screens/LevelFailedScreen';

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
  const fallbackMessage = document.getElementById('fallback-message');

  if (!container) {
    throw new Error('Container element #game-container not found.');
  }

  await waitForFonts();
  await loadUiFonts();
  await preloadUiIcons();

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
      activeLevelSelectScene?.syncHeartsHud();
    }
  });
  window.addEventListener('focus', () => {
    storageService.getHearts();
    activeHomeScene?.syncHeartsHud();
    activeLevelSelectScene?.syncHeartsHud();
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
        const { coinsAwarded } = result;
        const coinBalance = storageService.getCoins();
        gameScene.updateCoinBalance(coinBalance);

        screenManager.show('victory', {
          level: levelConfig.id,
          stars,
          coinsEarned: coinsAwarded,
          clearPercent: 100,
          hearts: storageService.getHearts(),
          maxHearts: 5,
          coins: coinBalance,
        });
      },
      onDefeat: (_reason: LossReason, _finalScore: number) => {
        const remainingHearts = isCustom ? storageService.getHearts() : storageService.deductHeart();
        screenManager.show('fail', {
          level: levelConfig.id,
          hearts: remainingHearts,
          maxHearts: 5,
          coins: storageService.getCoins(),
          trackUsed: 5,
          trackMax: 5,
          reviveCost: 100,
          reviveSlots: 2,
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
  const screenParam = urlParams.get('screen');
  const uiParticles = new ParticleSystem();
  const screenManager = new ScreenManager(root);

  const stitchLoadingScreen = new LoadingScreen(transitionAnimManager);
  const stitchVictoryScreen = new VictoryScreen(transitionAnimManager, uiParticles, {
    onNext: () => {
      screenManager.hide('victory');
      const curId = activeGameScene ? (window as any).__currentLevelId ?? 1 : 1;
      const nextLvl = PLAYABLE_LEVELS.find((l) => l.id === curId + 1);
      if (nextLvl) startLevel(nextLvl);
      else showLevelSelect();
    },
    onReplay: () => {
      screenManager.hide('victory');
      const curId = (window as any).__currentLevelId ?? 1;
      const lvl = PLAYABLE_LEVELS.find((l) => l.id === curId);
      if (lvl) startLevel(lvl);
      else showHome();
    },
    onHome: () => {
      screenManager.hide('victory');
      showHome();
    },
    onSettings: () => {
      // Settings hook
    },
  });
  const stitchFailScreen = new LevelFailedScreen(transitionAnimManager, {
    onRevive: () => {
      if (storageService.getCoins() >= 100) {
        storageService.spendCoins(100);
        screenManager.hide('fail');
      }
    },
    onReplay: () => {
      screenManager.hide('fail');
      const curId = (window as any).__currentLevelId ?? 1;
      const lvl = PLAYABLE_LEVELS.find((l) => l.id === curId);
      if (lvl && storageService.hasHearts()) startLevel(lvl);
      else showHome();
    },
    onHome: () => {
      screenManager.hide('fail');
      showHome();
    },
    onSettings: () => {
      // Settings hook
    },
  });

  const bgs = await loadScreenBackgrounds((p) => {
    stitchLoadingScreen.setProgress(p);
  });
  stitchLoadingScreen.setBackgroundTexture(bgs.loading);
  stitchVictoryScreen.setBackgroundTexture(bgs.victory);
  stitchFailScreen.setBackgroundTexture(bgs.fail);

  screenManager.register('loading', stitchLoadingScreen);
  screenManager.register('victory', stitchVictoryScreen);
  screenManager.register('fail', stitchFailScreen);

  const targetLevelId = parseInt(urlParams.get('level') || '', 10);
  const viewParam = urlParams.get('view');
  const holdLoading = urlParams.get('hold') === '1';

  if (screenParam === 'loading') {
    screenManager.show('loading', { progress: 0.42 });
  } else if (screenParam === 'victory') {
    screenManager.show('victory', {
      level: 8,
      stars: 3,
      coinsEarned: 50,
      clearPercent: 100,
      hearts: 5,
      maxHearts: 5,
      coins: 1050,
    });
  } else if (screenParam === 'fail') {
    screenManager.show('fail', {
      level: 8,
      hearts: 4,
      maxHearts: 5,
      coins: 1000,
      trackUsed: 5,
      trackMax: 5,
      reviveCost: 100,
      reviveSlots: 2,
    });
  } else if (!isNaN(targetLevelId) && targetLevelId >= 1 && targetLevelId <= PLAYABLE_LEVELS.length) {
    const targetLvl = PLAYABLE_LEVELS.find((l) => l.id === targetLevelId)!;
    startLevel(targetLvl);
  } else if (viewParam === 'level-select') {
    showLevelSelect();
  } else if (viewParam === 'home') {
    showHome();
  } else {
    screenManager.show('loading', { progress: 1 });
    if (!holdLoading) {
      setTimeout(() => {
        stitchLoadingScreen.playExit(() => showHome());
      }, 600);
    }
  }

  // Fixed-step 60Hz simulation ticker
  const FIXED_STEP = 1 / 60;
  let accumulator = 0;

  app.ticker.add((ticker) => {
    const deltaSeconds = Math.min(ticker.deltaMS / 1000, 0.1);

    transitionAnimManager.update(deltaSeconds);
    uiParticles.update(deltaSeconds);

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
