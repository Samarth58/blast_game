import { Container, Graphics, Text, TextStyle, BitmapText } from 'pixi.js';
import { SlotState } from '../core/types';
import { GraphicAssets } from './GraphicAssets';
import { PRESENTATION_LAYOUT } from './theme';

export interface SlotTrayViewOptions {
  capacity?: number;
}

/**
 * Procedural Slot Tray View rendering the 5 active launcher slots.
 * Manages frame outlines, assigned shooters, and live ammunition countdowns.
 * Styled as a light mechanical launcher deck with molded recessed cradles.
 */
export class SlotTrayView extends Container {
  public readonly capacity: number;
  public readonly slotSize: number;
  public readonly slotGap: number;
  public readonly startX: number;
  public readonly startY: number;

  private backgroundGfx: Graphics;
  private framesContainer: Container;
  private shootersContainer: Container;
  private shooterSprites = new Map<number, Container>();

  constructor(options: SlotTrayViewOptions = {}) {
    super();
    this.capacity = options.capacity ?? 5;

    const bounds = PRESENTATION_LAYOUT.trayBounds;

    // Geometry layout for slots
    this.slotSize = 74;
    this.slotGap = 16;
    const totalW = this.capacity * this.slotSize + (this.capacity - 1) * this.slotGap;
    this.startX = bounds.x + Math.floor((bounds.width - totalW) / 2);
    this.startY = bounds.y + Math.floor((bounds.height - this.slotSize) / 2);

    // Tactile Launcher Tray Deck (Zone 2)
    this.backgroundGfx = new Graphics();
    // 1. Soft realistic drop shadow
    this.backgroundGfx.roundRect(bounds.x, bounds.y + 2, bounds.width, bounds.height, 16);
    this.backgroundGfx.fill({ color: PRESENTATION_LAYOUT.softShadow, alpha: PRESENTATION_LAYOUT.softShadowAlpha });

    // 2. Main deck plate (soft ivory)
    this.backgroundGfx.roundRect(bounds.x, bounds.y, bounds.width, bounds.height, 16);
    this.backgroundGfx.fill({ color: PRESENTATION_LAYOUT.cardBackground });
    this.backgroundGfx.stroke({ width: 1.5, color: PRESENTATION_LAYOUT.cardBorder });

    // 3. Top rim highlight
    this.backgroundGfx.roundRect(bounds.x + 8, bounds.y + 1, bounds.width - 16, 2, 1);
    this.backgroundGfx.fill({ color: PRESENTATION_LAYOUT.cardHighlight, alpha: 0.9 });

    // 4. Recessed launch cradle trench connecting the slots
    const trenchPad = 6;
    this.backgroundGfx.roundRect(
      this.startX - trenchPad,
      this.startY - trenchPad,
      totalW + trenchPad * 2,
      this.slotSize + trenchPad * 2,
      12
    );
    this.backgroundGfx.fill({ color: PRESENTATION_LAYOUT.slotWellBg });
    this.backgroundGfx.stroke({ width: 1, color: PRESENTATION_LAYOUT.slotWellBorder });

    this.addChild(this.backgroundGfx);

    this.framesContainer = new Container();
    this.shootersContainer = new Container();
    this.addChild(this.framesContainer);
    this.addChild(this.shootersContainer);

    this.renderSlotFrames();
  }

  private renderSlotFrames(): void {
    const frameCtx = GraphicAssets.getSlotFrameContext(this.slotSize);

    for (let i = 0; i < this.capacity; i++) {
      const frameX = this.startX + i * (this.slotSize + this.slotGap);
      const frameGfx = new Graphics(frameCtx);
      frameGfx.x = frameX;
      frameGfx.y = this.startY;
      this.framesContainer.addChild(frameGfx);

      // Dark charcoal slot index label for clear readability
      const indexStyle = new TextStyle({
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: 11,
        fontWeight: 'bold',
        fill: PRESENTATION_LAYOUT.slotNumber,
      });
      const indexText = new Text({ text: `${i + 1}`, style: indexStyle });
      indexText.anchor.set(0.5);
      indexText.x = frameX + this.slotSize / 2;
      indexText.y = this.startY + this.slotSize - 12;
      this.framesContainer.addChild(indexText);
    }
  }

  /**
   * Synchronizes visual slot contents with a read-only snapshot of slot states.
   */
  public update(slots: ReadonlyArray<Readonly<SlotState>>): void {
    const occupiedSlotIndices = new Set<number>();

    for (const slot of slots) {
      if (!slot.shooter) continue;

      occupiedSlotIndices.add(slot.slotIndex);
      let sprite = this.shooterSprites.get(slot.slotIndex);

      const slotX = this.startX + slot.slotIndex * (this.slotSize + this.slotGap);
      const slotY = this.startY;

      if (!sprite) {
        sprite = this.createShooterSprite(slot.shooter.color, slot.shooter.ammo);
        this.shooterSprites.set(slot.slotIndex, sprite);
        this.shootersContainer.addChild(sprite);
      } else {
        // Update ammo badge if changed
        const badge = sprite.getChildByLabel('ammoBadge') as BitmapText | null;
        if (badge && badge.text !== `${slot.shooter.ammo}`) {
          badge.text = `${slot.shooter.ammo}`;
        }
      }

      sprite.x = slotX + 3;
      sprite.y = slotY + 3;
    }

    // Remove freed shooter sprites
    for (const [idx, sprite] of this.shooterSprites.entries()) {
      if (!occupiedSlotIndices.has(idx)) {
        this.shootersContainer.removeChild(sprite);
        sprite.destroy({ children: true });
        this.shooterSprites.delete(idx);
      }
    }
  }

  private createShooterSprite(color: string, ammo: number): Container {
    const container = new Container();
    const size = this.slotSize - 6;

    // Shared GraphicsContext for shooter block
    const ctx = GraphicAssets.getShooterContext(color, size, size, false);
    const gfx = new Graphics(ctx);
    container.addChild(gfx);

    // High-contrast ammo badge pill background
    const pillW = 28;
    const pillH = 22;
    const pillX = size * 0.68;
    const pillY = size * 0.54;

    const pillBg = new Graphics();
    pillBg.roundRect(pillX - pillW / 2, pillY - pillH / 2, pillW, pillH, 5);
    pillBg.fill({ color: 0x0f172a, alpha: 0.88 });
    pillBg.stroke({ width: 1, color: 0x475569, alpha: 0.8 });
    container.addChild(pillBg);

    // Numeric Ammo Badge (frequently changing counter rendered with BitmapText)
    GraphicAssets.ensureBitmapFont();
    const ammoText = new BitmapText({
      text: `${ammo}`,
      style: {
        fontFamily: GraphicAssets.COUNTER_FONT_NAME,
        fontSize: 16,
      },
    });
    ammoText.label = 'ammoBadge';
    ammoText.anchor.set(0.5);
    ammoText.x = pillX;
    ammoText.y = pillY;
    container.addChild(ammoText);

    return container;
  }

  public getShooterSprite(slotIndex: number): Container | undefined {
    return this.shooterSprites.get(slotIndex);
  }

  public getOccupiedCount(): number {
    return this.shooterSprites.size;
  }
}
