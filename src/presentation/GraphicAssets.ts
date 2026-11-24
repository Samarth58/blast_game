import { GraphicsContext, BitmapFont, BitmapFontManager } from 'pixi.js';
import { ColorId } from '../core/types';
import { getColorDef } from './theme';

/**
 * Shared GraphicsContext asset cache.
 * All cubes and shooters of the same color reuse the exact same GraphicsContext instance.
 */
export class GraphicAssets {
  public static readonly COUNTER_FONT_NAME = 'BlastCounterFont';
  private static fontInstalled = false;
  private static cubeContexts = new Map<string, GraphicsContext>();
  private static shooterContexts = new Map<string, GraphicsContext>();
  private static slotFrameContext: GraphicsContext | null = null;
  private static padlockContext: GraphicsContext | null = null;
  private static keyContext: GraphicsContext | null = null;

  /**
   * Installs the shared bitmap font for frequently changing counters (ammo/HP).
   * Guarded against headless Node test environments where canvas is unavailable.
   */
  public static ensureBitmapFont(): void {
    if (this.fontInstalled) return;

    if (typeof document !== 'undefined' && typeof HTMLCanvasElement !== 'undefined') {
      BitmapFont.install({
        name: this.COUNTER_FONT_NAME,
        style: {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: 32,
          fontWeight: 'bold',
          fill: 0xffffff,
        },
        chars: BitmapFontManager.ASCII,
      });
    }
    this.fontInstalled = true;
  }

  /**
   * Retrieves or creates a shared GraphicsContext for a board cube of a specific color.
   */
  public static getCubeContext(color: ColorId, size: number, isObstacle = false): GraphicsContext {
    const key = `${color}_${size}_${isObstacle}`;
    let ctx = this.cubeContexts.get(key);
    if (!ctx) {
      ctx = new GraphicsContext();
      const colDef = getColorDef(color, isObstacle);
      const radius = Math.max(4, Math.round(size * 0.18));

      // Main filled body
      ctx.roundRect(0, 0, size, size, radius);
      ctx.fill({ color: colDef.primary });
      ctx.stroke({ width: 2, color: colDef.border });

      // Subtle top highlight line for tactile depth
      ctx.moveTo(radius, 3);
      ctx.lineTo(size - radius, 3);
      ctx.stroke({ width: 2, color: colDef.highlight, alpha: 0.6 });

      // Colorblind geometric symbol centered
      this.drawSymbol(ctx, colDef.symbol, size / 2, size / 2, size * 0.22, colDef.symbolColor);

      this.cubeContexts.set(key, ctx);
    }
    return ctx;
  }

  /**
   * Retrieves or creates a shared GraphicsContext for a shooter block.
   */
  public static getShooterContext(
    color: ColorId,
    width: number,
    height: number,
    isMystery = false
  ): GraphicsContext {
    const key = `${color}_${width}_${height}_${isMystery}`;
    let ctx = this.shooterContexts.get(key);
    if (!ctx) {
      ctx = new GraphicsContext();
      const colDef = isMystery ? getColorDef('mystery') : getColorDef(color);
      const radius = 10;

      // Shooter Block Body
      ctx.roundRect(0, 0, width, height, radius);
      ctx.fill({ color: colDef.primary });
      ctx.stroke({ width: 2, color: colDef.border });

      // Tactile top bevel
      ctx.moveTo(radius, 3);
      ctx.lineTo(width - radius, 3);
      ctx.stroke({ width: 2, color: colDef.highlight, alpha: 0.5 });

      // Turret / nozzle indicator notch on top
      const notchW = Math.round(width * 0.28);
      const notchH = 5;
      const notchX = (width - notchW) / 2;
      ctx.roundRect(notchX, 0, notchW, notchH, 2);
      ctx.fill({ color: colDef.border });

      // Colorblind geometric symbol centered on the left
      if (!isMystery) {
        this.drawSymbol(ctx, colDef.symbol, width * 0.24, height * 0.54, height * 0.22, colDef.symbolColor);
      }

      this.shooterContexts.set(key, ctx);
    }
    return ctx;
  }

  /**
   * Shared slot frame context for the 5 active launcher slots.
   */
  public static getSlotFrameContext(size: number): GraphicsContext {
    if (!this.slotFrameContext) {
      const ctx = new GraphicsContext();
      const radius = 12;

      // Inset dark frame
      ctx.roundRect(0, 0, size, size, radius);
      ctx.fill({ color: 0x161e2c });
      ctx.stroke({ width: 2, color: 0x24334a });

      // Subtle inner corner brackets
      ctx.roundRect(4, 4, size - 8, size - 8, radius - 2);
      ctx.stroke({ width: 1, color: 0x1e2a3c });

      this.slotFrameContext = ctx;
    }
    return this.slotFrameContext;
  }

  /**
   * Shared padlock context for locked queue columns.
   */
  public static getPadlockContext(size: number): GraphicsContext {
    if (!this.padlockContext) {
      const ctx = new GraphicsContext();
      const s = size;

      // Shackle (curved arch)
      ctx.arc(s * 0.5, s * 0.38, s * 0.22, Math.PI, 0, false);
      ctx.stroke({ width: Math.max(2, s * 0.09), color: 0xcbd5e1 });

      // Body (brass rectangle)
      ctx.roundRect(s * 0.22, s * 0.38, s * 0.56, s * 0.44, 4);
      ctx.fill({ color: 0xd97706 });
      ctx.stroke({ width: 2, color: 0x92400e });

      // Keyhole
      ctx.circle(s * 0.5, s * 0.55, s * 0.07);
      ctx.fill({ color: 0x451a03 });

      this.padlockContext = ctx;
    }
    return this.padlockContext;
  }

  /**
   * Shared key icon context for cubes holding a key.
   */
  public static getKeyContext(size: number): GraphicsContext {
    if (!this.keyContext) {
      const ctx = new GraphicsContext();
      // Golden key badge in top-right
      ctx.circle(size * 0.75, size * 0.25, size * 0.16);
      ctx.fill({ color: 0xfbbf24 });
      ctx.stroke({ width: 1.5, color: 0xb45309 });

      ctx.circle(size * 0.75, size * 0.25, size * 0.06);
      ctx.fill({ color: 0x78350f });

      this.keyContext = ctx;
    }
    return this.keyContext;
  }

  /**
   * Procedural helper drawing high-contrast colorblind symbols.
   */
  private static drawSymbol(
    ctx: GraphicsContext,
    symbol: string,
    cx: number,
    cy: number,
    r: number,
    color: number
  ): void {
    switch (symbol) {
      case 'circle':
        ctx.circle(cx, cy, r);
        ctx.fill({ color });
        break;
      case 'diamond':
        ctx.poly([
          { x: cx, y: cy - r * 1.15 },
          { x: cx + r * 1.15, y: cy },
          { x: cx, y: cy + r * 1.15 },
          { x: cx - r * 1.15, y: cy },
        ]);
        ctx.fill({ color });
        break;
      case 'triangle':
        ctx.poly([
          { x: cx, y: cy - r * 1.1 },
          { x: cx + r * 1.1, y: cy + r * 0.9 },
          { x: cx - r * 1.1, y: cy + r * 0.9 },
        ]);
        ctx.fill({ color });
        break;
      case 'square':
        ctx.roundRect(cx - r * 0.9, cy - r * 0.9, r * 1.8, r * 1.8, 2);
        ctx.fill({ color });
        break;
      case 'cross': {
        const t = r * 0.45;
        ctx.rect(cx - t, cy - r, t * 2, r * 2);
        ctx.rect(cx - r, cy - t, r * 2, t * 2);
        ctx.fill({ color });
        break;
      }
      case 'shield':
      default:
        ctx.poly([
          { x: cx - r, y: cy - r },
          { x: cx + r, y: cy - r },
          { x: cx + r, y: cy + r * 0.3 },
          { x: cx, y: cy + r * 1.2 },
          { x: cx - r, y: cy + r * 0.3 },
        ]);
        ctx.fill({ color });
        break;
    }
  }

  /**
   * Resets all cached GraphicsContext instances (useful in test teardown).
   */
  public static clearCache(): void {
    this.cubeContexts.clear();
    this.shooterContexts.clear();
    this.slotFrameContext = null;
    this.padlockContext = null;
    this.keyContext = null;
  }
}
