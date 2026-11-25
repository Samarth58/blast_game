import { Container, Graphics, Text, TextStyle, BitmapText } from 'pixi.js';
import { QueueColumnDef, ShooterDef } from '../core/types';
import { GraphicAssets } from './GraphicAssets';
import { PRESENTATION_LAYOUT } from './theme';

export interface QueueViewOptions {
  columnCount: number;
  stackDepth?: number;
  colGap?: number;
  rowGap?: number;
}

/**
 * Procedural Queue View rendering waiting shooters in configurable columns.
 * Highlights accessible head shooters, supports mystery reveal blocks,
 * and renders padlocks on locked columns.
 * Styled as a light conveyor staging dock with recessed column guide tracks.
 */
export class QueueView extends Container {
  public readonly columnCount: number;
  public readonly stackDepth: number;
  public readonly colWidth: number;
  public readonly blockHeight: number;
  public readonly colGap: number;
  public readonly rowGap: number;
  public readonly startX: number;
  public readonly startY: number;

  private backgroundGfx: Graphics;
  private columnsContainer: Container;
  private padlockSprites = new Map<number, Container>();
  private shooterSprites = new Map<string, Container>();

  constructor(options: QueueViewOptions) {
    super();
    this.columnCount = options.columnCount;
    this.stackDepth = options.stackDepth ?? 4;
    this.colGap = options.colGap ?? 12;
    this.rowGap = options.rowGap ?? 10;

    const bounds = PRESENTATION_LAYOUT.queueBounds;

    // Dynamic column width calculation
    const availableW = bounds.width - 24;
    this.colWidth = Math.floor((availableW - this.colGap * (this.columnCount - 1)) / this.columnCount);
    this.blockHeight = 58;

    const totalGridW = this.columnCount * this.colWidth + (this.columnCount - 1) * this.colGap;
    this.startX = bounds.x + Math.floor((bounds.width - totalGridW) / 2);
    this.startY = bounds.y + 20;

    // Tactile Conveyor Dock (Zone 3)
    this.backgroundGfx = new Graphics();
    // 1. Soft realistic drop shadow
    this.backgroundGfx.roundRect(bounds.x, bounds.y + 2, bounds.width, bounds.height, 16);
    this.backgroundGfx.fill({ color: PRESENTATION_LAYOUT.softShadow, alpha: PRESENTATION_LAYOUT.softShadowAlpha });

    // 2. Main panel plate (soft ivory)
    this.backgroundGfx.roundRect(bounds.x, bounds.y, bounds.width, bounds.height, 16);
    this.backgroundGfx.fill({ color: PRESENTATION_LAYOUT.cardBackground });
    this.backgroundGfx.stroke({ width: 1.5, color: PRESENTATION_LAYOUT.cardBorder });

    // 3. Top rim highlight
    this.backgroundGfx.roundRect(bounds.x + 8, bounds.y + 1, bounds.width - 16, 2, 1);
    this.backgroundGfx.fill({ color: PRESENTATION_LAYOUT.cardHighlight, alpha: 0.9 });

    // 4. Recessed column guide tracks (soft sunken grey)
    const trackH = this.stackDepth * this.blockHeight + (this.stackDepth - 1) * this.rowGap + 8;
    for (let c = 0; c < this.columnCount; c++) {
      const trackX = this.startX + c * (this.colWidth + this.colGap);
      this.backgroundGfx.roundRect(trackX - 4, this.startY - 4, this.colWidth + 8, trackH, 10);
      this.backgroundGfx.fill({ color: PRESENTATION_LAYOUT.queueTrackBg });
      this.backgroundGfx.stroke({ width: 1, color: PRESENTATION_LAYOUT.queueTrackBorder });
    }

    this.addChild(this.backgroundGfx);

    this.columnsContainer = new Container();
    this.addChild(this.columnsContainer);
  }

  /**
   * Synchronizes visual queue with a read-only snapshot of columns.
   */
  public update(columns: ReadonlyArray<Readonly<QueueColumnDef>>): void {
    const activeShooterIds = new Set<string>();

    for (let c = 0; c < columns.length; c++) {
      const col = columns[c];
      const colX = this.startX + c * (this.colWidth + this.colGap);

      // Render shooters in this column from back to front
      for (let r = 0; r < col.shooters.length; r++) {
        const shooter = col.shooters[r];
        const isHead = r === 0 && !col.isLocked;
        activeShooterIds.add(shooter.id);

        const blockY = this.startY + r * (this.blockHeight + this.rowGap);
        let sprite = this.shooterSprites.get(shooter.id);

        if (!sprite) {
          sprite = this.createQueueShooterSprite(shooter, isHead);
          this.shooterSprites.set(shooter.id, sprite);
          this.columnsContainer.addChild(sprite);
        } else if (!shooter.isMystery) {
          const badge = sprite.getChildByLabel('ammoBadge') as BitmapText | null;
          if (badge && badge.text !== `${shooter.ammo}`) {
            badge.text = `${shooter.ammo}`;
          }
        }

        sprite.x = colX;
        sprite.y = blockY;
        // Non-head shooters have slight opacity damping to guide focus to head
        sprite.alpha = isHead ? 1.0 : (col.isLocked ? 0.65 : 0.82);
      }

      // Padlock overlay for locked columns
      let padlock = this.padlockSprites.get(c);
      if (col.isLocked) {
        if (!padlock) {
          padlock = this.createPadlockOverlay();
          this.padlockSprites.set(c, padlock);
          this.columnsContainer.addChild(padlock);
        }
        padlock.x = colX + (this.colWidth - 44) / 2;
        padlock.y = this.startY + Math.floor((this.blockHeight - 44) / 2);
      } else if (padlock) {
        this.columnsContainer.removeChild(padlock);
        padlock.destroy({ children: true });
        this.padlockSprites.delete(c);
      }
    }

    // Clean up dispatched shooters
    for (const [id, sprite] of this.shooterSprites.entries()) {
      if (!activeShooterIds.has(id)) {
        this.columnsContainer.removeChild(sprite);
        sprite.destroy({ children: true });
        this.shooterSprites.delete(id);
      }
    }
  }

  private createQueueShooterSprite(shooter: Readonly<ShooterDef>, isHead: boolean): Container {
    const container = new Container();

    // Shared GraphicsContext for shooter block
    const ctx = GraphicAssets.getShooterContext(
      shooter.color,
      this.colWidth,
      this.blockHeight,
      Boolean(shooter.isMystery)
    );
    const gfx = new Graphics(ctx);
    container.addChild(gfx);

    if (shooter.isMystery) {
      // Golden embossed question mark for mystery blocks
      const qStyle = new TextStyle({
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: 22,
        fontWeight: 'bold',
        fill: 0xfbbf24,
      });
      const qText = new Text({ text: '?', style: qStyle });
      qText.anchor.set(0.5);
      qText.x = this.colWidth / 2;
      qText.y = this.blockHeight / 2;
      container.addChild(qText);
    } else {
      // High-contrast ammo badge pill background
      const pillW = 32;
      const pillH = 22;
      const pillX = this.colWidth * 0.68;
      const pillY = this.blockHeight * 0.54;

      const pillBg = new Graphics();
      pillBg.roundRect(pillX - pillW / 2, pillY - pillH / 2, pillW, pillH, 5);
      pillBg.fill({ color: 0x0f172a, alpha: 0.88 });
      pillBg.stroke({ width: 1, color: 0x475569, alpha: 0.8 });
      container.addChild(pillBg);

      // Ammo Badge (frequently changing counter rendered with BitmapText)
      GraphicAssets.ensureBitmapFont();
      const ammoText = new BitmapText({
        text: `${shooter.ammo}`,
        style: {
          fontFamily: GraphicAssets.COUNTER_FONT_NAME,
          fontSize: isHead ? 16 : 14,
        },
      });
      ammoText.label = 'ammoBadge';
      ammoText.anchor.set(0.5);
      ammoText.x = pillX;
      ammoText.y = pillY;
      container.addChild(ammoText);
    }

    return container;
  }

  private createPadlockOverlay(): Container {
    const container = new Container();
    const size = 44;

    const padCtx = GraphicAssets.getPadlockContext(size);
    const padGfx = new Graphics(padCtx);
    container.addChild(padGfx);

    return container;
  }

  public getShooterSprite(shooterId: string): Container | undefined {
    return this.shooterSprites.get(shooterId);
  }

  public isColumnLocked(colIndex: number): boolean {
    return this.padlockSprites.has(colIndex);
  }
}
