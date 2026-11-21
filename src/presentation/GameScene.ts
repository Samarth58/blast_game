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

    // 1. Outer Viewport Frame (540x960)
    this.outerFrameGfx = new Graphics();
    this.outerFrameGfx.roundRect(
      4,
      4,
      PRESENTATION_LAYOUT.logicalWidth - 8,
      PRESENTATION_LAYOUT.logicalHeight - 8,
      16
    );
    this.outerFrameGfx.stroke({ width: 2, color: 0x1f2937 });
    this.addChild(this.outerFrameGfx);

    // 2. Minimal Header (Milestone 3 indicator, NO HUD dialogs/counters yet)
    this.headerContainer = new Container();
    this.renderHeader(controller.levelData.name);
    this.addChild(this.headerContainer);

    // 3. Zone 1: Target Board View
    this.boardView = new BoardView({
      columns: boardModel.columns,
      rows: boardModel.rows,
    });
    this.addChild(this.boardView);

    // 4. Zone 2: Active Slot Tray View
    this.slotTrayView = new SlotTrayView({
      capacity: slotTrayModel.capacity,
    });
    this.addChild(this.slotTrayView);

    // 5. Zone 3: Shooter Queue View
    this.queueView = new QueueView({
      columnCount: queueModel.columnCount,
      stackDepth: queueModel.stackDepth,
    });
    this.addChild(this.queueView);

    // Initial sync pass
    this.syncFromController(controller);
  }

  private renderHeader(levelName: string): void {
    const headerBg = new Graphics();
    headerBg.roundRect(20, 14, PRESENTATION_LAYOUT.logicalWidth - 40, 44, 10);
    headerBg.fill({ color: PRESENTATION_LAYOUT.cardBackground });
    headerBg.stroke({ width: 1, color: PRESENTATION_LAYOUT.cardBorder });
    this.headerContainer.addChild(headerBg);

    const titleStyle = new TextStyle({
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: 16,
      fontWeight: 'bold',
      fill: 0xffffff,
      letterSpacing: 0.5,
    });
    const titleText = new Text({ text: levelName.toUpperCase(), style: titleStyle });
    titleText.x = 34;
    titleText.y = 26;
    this.headerContainer.addChild(titleText);

    // Milestone 3 Procedural Tag
    const tagBg = new Graphics();
    tagBg.roundRect(PRESENTATION_LAYOUT.logicalWidth - 146, 22, 114, 28, 14);
    tagBg.fill({ color: 0x1e293b });
    tagBg.stroke({ width: 1, color: 0x3b82f6 });
    this.headerContainer.addChild(tagBg);

    const tagStyle = new TextStyle({
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: 11,
      fontWeight: '600',
      fill: 0x60a5fa,
    });
    const tagText = new Text({ text: 'MILESTONE 3', style: tagStyle });
    tagText.x = PRESENTATION_LAYOUT.logicalWidth - 134;
    tagText.y = 28;
    this.headerContainer.addChild(tagText);
  }

  /**
   * Reads state snapshots from controller and updates views.
   * Completely non-destructive and idempotent.
   */
  public syncFromController(controller: GameController): void {
    const boardCubes = controller.getBoard().getAllCubes();
    const slots = controller.getSlotTray().getAllSlots();
    const queueColumns = controller.getQueue().getAllColumns();

    this.boardView.update(boardCubes);
    this.slotTrayView.update(slots);
    this.queueView.update(queueColumns);
  }
}
