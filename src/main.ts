import { Application, Container } from 'pixi.js';
import { calculateViewportFit } from './rendering/ViewportManager';
import { GameController } from './core/GameController';
import { SCRIPTED_LEVEL } from './fixtures/scriptedLevel';
import { GameScene } from './presentation/GameScene';
import { PRESENTATION_LAYOUT } from './presentation/theme';

const LOGICAL_WIDTH = PRESENTATION_LAYOUT.logicalWidth;
const LOGICAL_HEIGHT = PRESENTATION_LAYOUT.logicalHeight;

/**
 * Initializes and bootstraps the PixiJS v8 Application with contain-fit scaling.
 */
async function bootstrap(): Promise<void> {
  const container = document.getElementById('game-container');
  const fallbackMessage = document.getElementById('fallback-message');

  if (!container) {
    throw new Error('Container element #game-container not found.');
  }

  const app = new Application();

  try {
    // PixiJS v8 async initialization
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
    if (fallbackMessage) {
      fallbackMessage.style.display = 'block';
      fallbackMessage.textContent =
        'Unable to initialize graphics renderer. WebGL or WebGPU support is required to run Blast Game in your browser.';
    }
    return;
  }

  // Root content container pinned to 540x960 logical coordinates
  const root = new Container();
  app.stage.addChild(root);

  // Initialize deterministic GameController with Milestone 3 Scripted Level fixture
  const controller = new GameController(SCRIPTED_LEVEL);

  // Mount Milestone 3 procedural presentation scene (Board, Tray, Queue)
  const gameScene = new GameScene({ controller });
  root.addChild(gameScene);

  // Initial render pass
  app.render();
  console.log('Blast Game Milestone 3 initialized successfully with renderer:', app.renderer.name);

  // Handle responsive resize with contain-fit scaling
  const handleResize = () => {
    const containerW = window.innerWidth;
    const containerH = window.innerHeight;
    const fit = calculateViewportFit(containerW, containerH, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Apply exact CSS pixel dimensions and letterbox/pillarbox positioning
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
}

// Bootstrap on DOM ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
