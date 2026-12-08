import { Application } from 'pixi.js';
import { GameController } from '../src/core/GameController';
import type { LossReason } from '../src/core/types';
import { toRuntimeLevelConfig } from '../src/levels/customLevelLoader';
import { GameScene } from '../src/presentation/GameScene';
import { PRESENTATION_LAYOUT } from '../src/presentation/theme';
import { calculateViewportFit } from '../src/rendering/ViewportManager';
import { cloneLevel, type StudioLevel } from './levelStore';
import { validateLevelData } from './levelValidator';

const LOGICAL_WIDTH = PRESENTATION_LAYOUT.logicalWidth;
const LOGICAL_HEIGHT = PRESENTATION_LAYOUT.logicalHeight;

export class StudioPreviewSession {
  private app: Application | null = null;
  private controller: GameController | null = null;
  private scene: GameScene | null = null;
  private container: HTMLElement | null = null;
  private resizeHandler: (() => void) | null = null;
  private currentLevel: StudioLevel | null = null;
  private onExitCallback: (() => void) | null = null;

  public isActive(): boolean {
    return this.app !== null;
  }

  public async start(
    container: HTMLElement,
    level: StudioLevel,
    onExit?: () => void
  ): Promise<void> {
    this.destroy();

    const validation = validateLevelData(level);
    if (!validation.valid) {
      throw new Error(`Cannot preview invalid level: ${validation.errors.map((e) => e.message).join('; ')}`);
    }

    this.container = container;
    this.currentLevel = cloneLevel(level);
    this.onExitCallback = onExit ?? null;

    const app = new Application();
    await app.init({
      width: LOGICAL_WIDTH,
      height: LOGICAL_HEIGHT,
      backgroundColor: 0xa9c4f5,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });

    // If destroy() was called while awaiting app.init(), abort cleanly
    if (this.container !== container) {
      app.destroy(true, { children: true });
      return;
    }

    this.app = app;
    container.innerHTML = '';
    const canvas = app.canvas as HTMLCanvasElement;
    canvas.style.display = 'block';
    container.appendChild(canvas);

    const applyResize = () => {
      if (!this.app || !this.container) return;
      const rect = this.container.getBoundingClientRect();
      const fit = calculateViewportFit(
        Math.max(320, rect.width),
        Math.max(480, rect.height),
        LOGICAL_WIDTH,
        LOGICAL_HEIGHT
      );
      canvas.style.width = `${fit.width}px`;
      canvas.style.height = `${fit.height}px`;
    };
    applyResize();
    this.resizeHandler = applyResize;
    window.addEventListener('resize', applyResize);

    this.mountScene(this.currentLevel);

    let tickAccumulator = 0;
    const FIXED_STEP = 1 / 60;
    app.ticker.add((ticker) => {
      if (!this.controller || !this.scene) return;
      const dt = Math.min(ticker.deltaMS / 1000, 0.05);
      tickAccumulator += dt;
      let ticked = false;
      while (tickAccumulator >= FIXED_STEP) {
        if (!this.controller || !this.scene) break;
        const events = this.controller.tick();
        if (events.length > 0 && this.scene) {
          this.scene.handleGameEvents(events);
        }
        tickAccumulator -= FIXED_STEP;
        ticked = true;
      }
      if (this.scene) {
        this.scene.updateAnimations(dt);
      }
      if (ticked && this.controller && this.scene) {
        this.scene.syncFromController(this.controller);
      }
    });
  }

  private mountScene(level: StudioLevel): void {
    if (!this.app) return;
    if (this.scene) {
      this.app.stage.removeChild(this.scene);
      this.scene.destroy({ children: true });
      this.scene = null;
    }

    const runtimeConfig = toRuntimeLevelConfig(cloneLevel(level));
    const controller = new GameController(runtimeConfig);
    this.controller = controller;

    const scene = new GameScene({
      controller,
      onBackToLevels: () => {
        this.onExitCallback?.();
      },
      onRestart: () => {
        if (this.currentLevel) {
          this.mountScene(this.currentLevel);
        }
      },
      onVictory: (finalScore, stars) => {
        scene.showVictoryOverlay({
          levelId: runtimeConfig.id,
          score: finalScore,
          bestScore: finalScore,
          stars,
          isNewHigh: false,
          coinsAwarded: 0,
          coinBalance: 0,
          hasNextLevel: false,
          onNextLevel: () => this.onExitCallback?.(),
          onReplay: () => {
            if (this.currentLevel) this.mountScene(this.currentLevel);
          },
          onGoToLevels: () => this.onExitCallback?.(),
        });
      },
      onDefeat: (reason: LossReason, finalScore: number) => {
        scene.showDefeatOverlay({
          levelId: runtimeConfig.id,
          reason,
          score: finalScore,
          remainingHearts: 5,
          onRetry: () => {
            if (this.currentLevel) this.mountScene(this.currentLevel);
          },
          onGoToLevels: () => this.onExitCallback?.(),
        });
      },
    });

    this.scene = scene;
    this.app.stage.addChild(scene);
  }

  public restart(level?: StudioLevel): void {
    if (level) {
      this.currentLevel = cloneLevel(level);
    }
    if (this.currentLevel && this.app) {
      this.mountScene(this.currentLevel);
    }
  }

  public destroy(): void {
    if (this.resizeHandler) {
      window.removeEventListener('resize', this.resizeHandler);
      this.resizeHandler = null;
    }
    if (this.scene) {
      this.scene.destroy({ children: true });
      this.scene = null;
    }
    this.controller = null;
    if (this.app) {
      this.app.destroy(true, { children: true });
      this.app = null;
    }
    if (this.container) {
      this.container.innerHTML = '';
      this.container = null;
    }
    this.currentLevel = null;
    this.onExitCallback = null;
  }
}
