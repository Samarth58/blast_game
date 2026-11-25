import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { GameController } from '../core/GameController';
import { BoardView } from './BoardView';
import { SlotTrayView } from './SlotTrayView';
import { QueueView } from './QueueView';
import { PRESENTATION_LAYOUT } from './theme';

export interface GameSceneOptions {
  controller: GameController;
}

/**
 * Root Game Scene orchestrator pinned to 540x960 logical coordinates.
 * Owns BoardView (Zone 1), SlotTrayView (Zone 2), and QueueView (Zone 3).
 * Strictly read-only: presentation code contains zero game rules and never mutates core state.
 */
export class GameScene extends Container {
  public readonly boardView: BoardView;
  public readonly slotTrayView: SlotTrayView;
  public readonly queueView: QueueView;

  private headerContainer: Container;
  private outerFrameGfx: Graphics;

  constructor(options: GameSceneOptions) {
    super();

    const { controller } = options;
    const boardModel = controller.getBoard();
    const slotTrayModel = controller.getSlotTray();
    const queueModel = controller.getQueue();

    // 1. Outer Viewport Stage Frame (540x960) with subtle warm border
    this.outerFrameGfx = new Graphics();
    this.outerFrameGfx.roundRect(
      3,
      3,
      PRESENTATION_LAYOUT.logicalWidth - 6,
      PRESENTATION_LAYOUT.logicalHeight - 6,
      18
    );
    this.outerFrameGfx.stroke({ width: 1.5, color: PRESENTATION_LAYOUT.stageBorder, alpha: 0.8 });
    this.addChild(this.outerFrameGfx);

    // 2. Polished Casual Game Header Banner (LEVEL 1 plaque, NO developer tags/jargon)
    this.headerContainer = new Container();
    this.renderHeader(controller.levelData.name);
    this.addChild(this.headerContainer);

    // 3. Zone 1: Target Board View (Tactile puzzle mosaic on crisp white surface)
    this.boardView = new BoardView({
      columns: boardModel.columns,
      rows: boardModel.rows,
    });
    this.addChild(this.boardView);

    // 4. Zone 2: Active Slot Tray View (Tactile launchpad deck)
    this.slotTrayView = new SlotTrayView({
      capacity: slotTrayModel.capacity,
    });
    this.addChild(this.slotTrayView);

    // 5. Zone 3: Shooter Queue View (Staging conveyor lanes)
    this.queueView = new QueueView({
      columnCount: queueModel.columnCount,
      stackDepth: queueModel.stackDepth,
    });
    this.addChild(this.queueView);

    // Initial sync pass
    this.syncFromController(controller);
  }

  private renderHeader(levelName: string): void {
    const headerWidth = PRESENTATION_LAYOUT.logicalWidth - 40;
    const headerX = 20;
    const headerY = 14;
    const headerH = 46;

    // Header backing plate
    const headerBg = new Graphics();
    // Soft realistic shadow
    headerBg.roundRect(headerX, headerY + 2, headerWidth, headerH, 14);
    headerBg.fill({ color: PRESENTATION_LAYOUT.softShadow, alpha: PRESENTATION_LAYOUT.softShadowAlpha });
    // Main plate
    headerBg.roundRect(headerX, headerY, headerWidth, headerH, 14);
    headerBg.fill({ color: PRESENTATION_LAYOUT.cardBackground });
    headerBg.stroke({ width: 1.5, color: PRESENTATION_LAYOUT.cardBorder });
    // Top highlight rim
    headerBg.roundRect(headerX + 10, headerY + 1, headerWidth - 20, 2, 1);
    headerBg.fill({ color: PRESENTATION_LAYOUT.cardHighlight, alpha: 0.9 });

    this.headerContainer.addChild(headerBg);

    // Level Title Plaque
    const plaqueW = 150;
    const plaqueH = 32;
    const plaqueX = headerX + (headerWidth - plaqueW) / 2;
    const plaqueY = headerY + (headerH - plaqueH) / 2;

    const plaqueGfx = new Graphics();
    // Plaque base (crisp white plaque with subtle warm border)
    plaqueGfx.roundRect(plaqueX, plaqueY, plaqueW, plaqueH, 8);
    plaqueGfx.fill({ color: 0xffffff });
    plaqueGfx.stroke({ width: 1.5, color: PRESENTATION_LAYOUT.cardBorder });
    // Subtle top highlight
    plaqueGfx.roundRect(plaqueX + 4, plaqueY + 1, plaqueW - 8, 2, 1);
    plaqueGfx.fill({ color: 0xffffff, alpha: 0.6 });
    this.headerContainer.addChild(plaqueGfx);

    // Clean game level display: never display developer milestone text
    let displayTitle = 'LEVEL 1';
    if (levelName && !levelName.toLowerCase().includes('milestone') && !levelName.toLowerCase().includes('scripted')) {
      displayTitle = levelName.toUpperCase();
    }

    const titleStyle = new TextStyle({
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: 15,
      fontWeight: 'bold',
      fill: PRESENTATION_LAYOUT.textDark,
      letterSpacing: 2,
    });
    const titleText = new Text({ text: displayTitle, style: titleStyle });
    titleText.anchor.set(0.5);
    titleText.x = headerX + headerWidth / 2;
    titleText.y = headerY + headerH / 2;
    this.headerContainer.addChild(titleText);
  }

  /**
   * Synchronizes all presentation views with the controller state.
   */
  public syncFromController(controller: GameController): void {
    const boardModel = controller.getBoard();
    const slotTrayModel = controller.getSlotTray();
    const queueModel = controller.getQueue();

    this.boardView.update(boardModel.getAllCubes());
    this.slotTrayView.update(slotTrayModel.getAllSlots());
    this.queueView.update(queueModel.getAllColumns());
  }
}
