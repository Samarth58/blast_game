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

    // Background card surface (Zone 2)
    this.backgroundGfx = new Graphics();
    this.backgroundGfx.roundRect(bounds.x, bounds.y, bounds.width, bounds.height, 14);
    this.backgroundGfx.fill({ color: PRESENTATION_LAYOUT.cardBackground });
    this.backgroundGfx.stroke({ width: 1, color: PRESENTATION_LAYOUT.cardBorder });
    this.addChild(this.backgroundGfx);

    // Geometry layout for slots
    this.slotSize = 74;
    this.slotGap = 16;
    const totalW = this.capacity * this.slotSize + (this.capacity - 1) * this.slotGap;
    this.startX = bounds.x + Math.floor((bounds.width - totalW) / 2);
    this.startY = bounds.y + Math.floor((bounds.height - this.slotSize) / 2);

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

      // Subtle slot index label
      const indexStyle = new TextStyle({
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: 12,
        fontWeight: 'bold',
        fill: 0x334155,
      });
      const indexText = new Text({ text: `${i + 1}`, style: indexStyle });
      indexText.anchor.set(0.5);
      indexText.x = frameX + this.slotSize / 2;
      indexText.y = this.startY + this.slotSize / 2;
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
    ammoText.x = size * 0.68;
    ammoText.y = size * 0.54;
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
