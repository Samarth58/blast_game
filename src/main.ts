import { Application, Graphics, Text, TextStyle, Container } from 'pixi.js';
import { calculateViewportFit } from './rendering/ViewportManager';

const LOGICAL_WIDTH = 540;
const LOGICAL_HEIGHT = 960;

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
      backgroundColor: 0x0c1017,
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

  // Render Milestone 1 procedural test card
  renderMilestone1Card(root);

  // Initial render pass
  app.render();
  console.log('Blast Game PixiJS v8 initialized successfully with renderer:', app.renderer.name);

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

/**
 * Renders procedural graphics for Milestone 1 viewport verification.
 */
function renderMilestone1Card(parent: Container): void {
  const gfx = new Graphics();
  parent.addChild(gfx);

  // 1. Playfield Outer Border (540x960)
  gfx.roundRect(4, 4, LOGICAL_WIDTH - 8, LOGICAL_HEIGHT - 8, 16);
  gfx.stroke({ width: 2, color: 0x1f2937 });

  // 2. Header Area
  gfx.roundRect(16, 16, LOGICAL_WIDTH - 32, 60, 12);
  gfx.fill({ color: 0x141b26 });
  gfx.stroke({ width: 1, color: 0x223044 });

  // Header Title
  const titleStyle = new TextStyle({
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontSize: 20,
    fontWeight: 'bold',
    fill: 0xffffff,
    letterSpacing: 1,
  });
  const titleText = new Text({ text: 'BLAST GAME', style: titleStyle });
  titleText.x = 32;
  titleText.y = 34;
  parent.addChild(titleText);

  // Milestone 1 Pill
  gfx.roundRect(LOGICAL_WIDTH - 150, 28, 118, 36, 18);
  gfx.fill({ color: 0x1e293b });
  gfx.stroke({ width: 1, color: 0x3b82f6 });

  const pillStyle = new TextStyle({
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontSize: 12,
    fontWeight: '600',
    fill: 0x60a5fa,
  });
  const pillText = new Text({ text: 'MILESTONE 1', style: pillStyle });
  pillText.x = LOGICAL_WIDTH - 138;
  pillText.y = 38;
  parent.addChild(pillText);

  // 3. Zone 1: Target Board Outline (10x10 Grid Area)
  const boardY = 96;
  const boardH = 430;
  gfx.roundRect(16, boardY, LOGICAL_WIDTH - 32, boardH, 14);
  gfx.fill({ color: 0x111722 });
  gfx.stroke({ width: 1, color: 0x1e2a3c });

  // Draw 10x10 subtle grid cells
  const cellSize = 46;
  const gridStartX = 40;
  const gridStartY = boardY + 20;

  for (let c = 0; c < 10; c++) {
    for (let r = 0; r < 8; r++) {
      gfx.roundRect(gridStartX + c * cellSize, gridStartY + r * (cellSize + 4), cellSize - 4, cellSize, 8);
      gfx.fill({ color: 0x182232 });
      gfx.stroke({ width: 1, color: 0x243247 });
    }
  }

  const zone1LabelStyle = new TextStyle({
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontSize: 13,
    fontWeight: 'bold',
    fill: 0x64748b,
  });
  const zone1Label = new Text({ text: 'ZONE 1: TARGET MOSAIC (10 COLUMNS)', style: zone1LabelStyle });
  zone1Label.x = 28;
  zone1Label.y = boardY + boardH - 28;
  parent.addChild(zone1Label);

  // 4. Zone 2: 5 Active Shooter Slots
  const slotsY = 546;
  const slotsH = 90;
  gfx.roundRect(16, slotsY, LOGICAL_WIDTH - 32, slotsH, 14);
  gfx.fill({ color: 0x141b26 });
  gfx.stroke({ width: 1, color: 0x1e2a3c });

  const slotSize = 72;
  const slotGap = 20;
  const slotStartX = 44;

  for (let i = 0; i < 5; i++) {
    const slotX = slotStartX + i * (slotSize + slotGap);
    const slotY = slotsY + 9;
    gfx.roundRect(slotX, slotY, slotSize, slotSize, 14);
    gfx.fill({ color: 0x1a2332 });
    gfx.stroke({ width: 2, color: 0x2e3d54 });

    const numStyle = new TextStyle({
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: 14,
      fontWeight: 'bold',
      fill: 0x475569,
    });
    const num = new Text({ text: `${i + 1}`, style: numStyle });
    num.x = slotX + 31;
    num.y = slotY + 26;
    parent.addChild(num);
  }

  // 5. Zone 3: Bottom Queue Area (Configurable 4 Columns)
  const queueY = 656;
  const queueH = 260;
  gfx.roundRect(16, queueY, LOGICAL_WIDTH - 32, queueH, 14);
  gfx.fill({ color: 0x111722 });
  gfx.stroke({ width: 1, color: 0x1e2a3c });

  // 4 columns x 3 rows demo blocks
  const qCols = 4;
  const qRows = 3;
  const qBlockW = 100;
  const qBlockH = 56;
  const qGapX = 18;
  const qGapY = 14;
  const qStartX = 42;
  const qStartY = queueY + 44;

  const demoColors = [0xf59e0b, 0xef4444, 0x3b82f6, 0x10b981];

  for (let c = 0; c < qCols; c++) {
    for (let r = 0; r < qRows; r++) {
      const bx = qStartX + c * (qBlockW + qGapX);
      const by = qStartY + r * (qBlockH + qGapY);
      gfx.roundRect(bx, by, qBlockW, qBlockH, 12);
      gfx.fill({ color: r === 0 ? demoColors[c % demoColors.length]! : 0x1c2738 });
      gfx.stroke({ width: 1.5, color: r === 0 ? 0xffffff : 0x2d3e56 });

      const ammoStyle = new TextStyle({
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: 16,
        fontWeight: 'bold',
        fill: r === 0 ? 0xffffff : 0x64748b,
      });
      const ammo = new Text({ text: '20', style: ammoStyle });
      ammo.x = bx + 41;
      ammo.y = by + 18;
      parent.addChild(ammo);
    }
  }

  const zone3Label = new Text({ text: 'ZONE 3: SHOOTER QUEUE (CONFIGURABLE)', style: zone1LabelStyle });
  zone3Label.x = 28;
  zone3Label.y = queueY + 16;
  parent.addChild(zone3Label);
}

// Bootstrap on DOM ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
