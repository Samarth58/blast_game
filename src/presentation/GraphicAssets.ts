import { GraphicsContext, BitmapFont, BitmapFontManager } from 'pixi.js';
import { ColorId } from '../core/types';
import { getColorDef, PRESENTATION_LAYOUT } from './theme';

/**
 * Shared GraphicsContext asset cache.
 * All cubes and shooters of the same color reuse the exact same GraphicsContext instance.
 * Employs multi-layer procedural rendering for tactile candy/toy game elements.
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
   * Features candy/resin tactile shading: bottom shadow lip, top specular highlight,
   * crisp border, and embedded colorblind symbol.
   */
  public static getCubeContext(color: ColorId, size: number, isObstacle = false): GraphicsContext {
    const key = `${color}_${size}_${isObstacle}`;
    let ctx = this.cubeContexts.get(key);
    if (!ctx) {
      ctx = new GraphicsContext();
      const colDef = getColorDef(color, isObstacle);
      const radius = Math.max(4, Math.round(size * 0.22));

      // 1. Bottom shadow bevel / grounding rim
      ctx.roundRect(0, 2, size, size - 2, radius);
      ctx.fill({ color: colDef.shadow });

      // 2. Main filled body
      ctx.roundRect(0, 0, size, size - 2, radius);
      ctx.fill({ color: colDef.primary });
      ctx.stroke({ width: 1.5, color: colDef.border });

      // 3. Tactile top specular highlight (pill/arc sheen)
      const hlMargin = Math.max(3, Math.round(size * 0.1));
      const hlHeight = Math.max(2, Math.round(size * 0.18));
      ctx.roundRect(hlMargin, 2, size - hlMargin * 2, hlHeight, Math.round(hlHeight / 2));
      ctx.fill({ color: 0xffffff, alpha: 0.55 });

      // 4. Colorblind geometric symbol centered with contrast shadow
      const symRadius = size * 0.2;
      const cy = (size - 2) / 2 + 1;
      // Symbol subtle under-glow/emboss
      this.drawSymbol(ctx, colDef.symbol, size / 2, cy + 1, symRadius, colDef.shadow, 0.4);
      // Symbol main shape
      this.drawSymbol(ctx, colDef.symbol, size / 2, cy, symRadius, colDef.symbolColor, 1.0);

      // 5. Special obstacle vault corner rivets
      if (isObstacle) {
        const rivetOffset = Math.max(4, Math.round(size * 0.14));
        const rivetR = Math.max(1.5, size * 0.04);
        ctx.circle(rivetOffset, rivetOffset, rivetR);
        ctx.circle(size - rivetOffset, rivetOffset, rivetR);
        ctx.circle(rivetOffset, size - 2 - rivetOffset, rivetR);
        ctx.circle(size - rivetOffset, size - 2 - rivetOffset, rivetR);
        ctx.fill({ color: colDef.highlight, alpha: 0.7 });
      }

      this.cubeContexts.set(key, ctx);
    }
    return ctx;
  }

  /**
   * Retrieves or creates a shared GraphicsContext for a shooter block.
   * Features a tactile toy blaster aesthetic: top nozzle notch, side grips,
   * beveled body, specular sheen, and clear colorblind glyph.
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

      // 1. Bottom shadow bevel
      ctx.roundRect(0, 3, width, height - 3, radius);
      ctx.fill({ color: colDef.shadow });

      // 2. Shooter Block Body
      ctx.roundRect(0, 0, width, height - 3, radius);
      ctx.fill({ color: colDef.primary });
      ctx.stroke({ width: 1.5, color: colDef.border });

      // 3. Tactile top highlight bar
      ctx.roundRect(8, 2, width - 16, 4, 2);
      ctx.fill({ color: 0xffffff, alpha: 0.6 });

      // 4. Launcher nozzle / turret notch at top center
      const notchW = Math.round(width * 0.26);
      const notchH = 5;
      const notchX = (width - notchW) / 2;
      ctx.roundRect(notchX, 0, notchW, notchH, 2);
      ctx.fill({ color: colDef.border });
      ctx.roundRect(notchX + 2, 1, notchW - 4, 2, 1);
      ctx.fill({ color: 0xffffff, alpha: 0.5 });

      // 5. Tactile grip ridges on the left/right flanks
      const gripY = Math.round(height * 0.38);
      const gripH = Math.round(height * 0.28);
      ctx.rect(3, gripY, 2, gripH);
      ctx.rect(width - 5, gripY, 2, gripH);
      ctx.fill({ color: colDef.border, alpha: 0.7 });

      // 6. Colorblind geometric symbol centered on the left half
      if (!isMystery) {
        const symR = height * 0.2;
        const symX = width * 0.26;
        const symY = height * 0.52;
        this.drawSymbol(ctx, colDef.symbol, symX, symY + 1, symR, colDef.shadow, 0.4);
        this.drawSymbol(ctx, colDef.symbol, symX, symY, symR, colDef.symbolColor, 1.0);
      } else {
        // Mystery block stamped metal / wooden grain slats
        ctx.moveTo(12, height * 0.3);
        ctx.lineTo(width - 12, height * 0.3);
        ctx.moveTo(12, height * 0.7);
        ctx.lineTo(width - 12, height * 0.7);
        ctx.stroke({ width: 1, color: colDef.border, alpha: 0.6 });
      }

      this.shooterContexts.set(key, ctx);
    }
    return ctx;
  }

  /**
   * Shared slot frame context for the 5 active launcher slots.
   * Rendered as a light mechanical cradle socket with soft sunken depth.
   */
  public static getSlotFrameContext(size: number): GraphicsContext {
    if (!this.slotFrameContext) {
      const ctx = new GraphicsContext();
      const radius = 12;

      // 1. Outer subtle frame highlight rim
      ctx.roundRect(0, 0, size, size, radius);
      ctx.fill({ color: PRESENTATION_LAYOUT.slotWellHighlight, alpha: 0.7 });

      // 2. Inset soft sunken socket well
      ctx.roundRect(1, 2, size - 2, size - 3, radius - 1);
      ctx.fill({ color: PRESENTATION_LAYOUT.slotWellBg });
      ctx.stroke({ width: 1.5, color: PRESENTATION_LAYOUT.slotWellBorder });

      // 3. Inner shadow on top edge (subtle sunken socket feel)
      ctx.roundRect(4, 3, size - 8, 4, 2);
      ctx.fill({ color: 0xd0c9bb, alpha: 0.45 });

      // 4. Mechanical corner brackets in muted slate
      const bLen = 10;
      // Top-left
      ctx.moveTo(6, 6 + bLen);
      ctx.lineTo(6, 6);
      ctx.lineTo(6 + bLen, 6);
      // Top-right
      ctx.moveTo(size - 6 - bLen, 6);
      ctx.lineTo(size - 6, 6);
      ctx.lineTo(size - 6, 6 + bLen);
      // Bottom-left
      ctx.moveTo(6, size - 6 - bLen);
      ctx.lineTo(6, size - 6);
      ctx.lineTo(6 + bLen, size - 6);
      // Bottom-right
      ctx.moveTo(size - 6 - bLen, size - 6);
      ctx.lineTo(size - 6, size - 6);
      ctx.lineTo(size - 6, size - 6 - bLen);
      ctx.stroke({ width: 1.5, color: PRESENTATION_LAYOUT.slotBracket });

      // 5. Upward launch guide chevron in base plate
      const cx = size / 2;
      const cy = size / 2 - 2;
      ctx.moveTo(cx - 7, cy + 3);
      ctx.lineTo(cx, cy - 4);
      ctx.lineTo(cx + 7, cy + 3);
      ctx.stroke({ width: 2, color: PRESENTATION_LAYOUT.slotChevron, alpha: 0.65 });

      this.slotFrameContext = ctx;
    }
    return this.slotFrameContext;
  }

  /**
   * Shared padlock context for locked queue columns.
   * Rendered with metallic brass body, polished curved steel shackle, and keyhole.
   */
  public static getPadlockContext(size: number): GraphicsContext {
    if (!this.padlockContext) {
      const ctx = new GraphicsContext();
      const s = size;

      // 1. Shackle shadow
      ctx.arc(s * 0.5, s * 0.4, s * 0.22, Math.PI, 0, false);
      ctx.stroke({ width: Math.max(3, s * 0.1), color: PRESENTATION_LAYOUT.padlockShackleShadow });

      // 2. Shackle (brushed silver arch with highlight)
      ctx.arc(s * 0.5, s * 0.38, s * 0.22, Math.PI, 0, false);
      ctx.stroke({ width: Math.max(3, s * 0.1), color: PRESENTATION_LAYOUT.padlockShackle });

      // 3. Body bottom shadow
      ctx.roundRect(s * 0.22, s * 0.4, s * 0.56, s * 0.44, 5);
      ctx.fill({ color: PRESENTATION_LAYOUT.padlockBorder });

      // 4. Body (brass rectangle)
      ctx.roundRect(s * 0.22, s * 0.38, s * 0.56, s * 0.42, 5);
      ctx.fill({ color: PRESENTATION_LAYOUT.padlockBody });
      ctx.stroke({ width: 1.5, color: PRESENTATION_LAYOUT.padlockBorder });

      // 5. Top body highlight
      ctx.roundRect(s * 0.26, s * 0.4, s * 0.48, 2, 1);
      ctx.fill({ color: 0xfef08a, alpha: 0.7 });

      // 6. Keyhole
      ctx.circle(s * 0.5, s * 0.54, s * 0.08);
      ctx.poly([
        { x: s * 0.46, y: s * 0.54 },
        { x: s * 0.54, y: s * 0.54 },
        { x: s * 0.53, y: s * 0.68 },
        { x: s * 0.47, y: s * 0.68 },
      ]);
      ctx.fill({ color: 0x451a03 });

      this.padlockContext = ctx;
    }
    return this.padlockContext;
  }

  /**
   * Shared key icon context for cubes holding a key.
   * Golden embossed key amulet with sparkling highlight.
   */
  public static getKeyContext(size: number): GraphicsContext {
    if (!this.keyContext) {
      const ctx = new GraphicsContext();
      const kx = size * 0.76;
      const ky = size * 0.24;
      const kr = size * 0.17;

      // Key amulet back shadow
      ctx.circle(kx, ky + 1.5, kr);
      ctx.fill({ color: PRESENTATION_LAYOUT.goldKeyBorder });

      // Key amulet golden ring
      ctx.circle(kx, ky, kr);
      ctx.fill({ color: PRESENTATION_LAYOUT.goldKey });
      ctx.stroke({ width: 1.5, color: PRESENTATION_LAYOUT.goldKeyBorder });

      // Inner ring hole
      ctx.circle(kx, ky, kr * 0.42);
      ctx.fill({ color: 0x78350f });

      // Specular highlight dot
      ctx.circle(kx - kr * 0.35, ky - kr * 0.35, kr * 0.22);
      ctx.fill({ color: PRESENTATION_LAYOUT.goldKeyHighlight, alpha: 0.9 });

      // Mini key bit extending downwards
      ctx.rect(kx - 1.5, ky + kr * 0.7, 3, kr * 0.6);
      ctx.rect(kx, ky + kr * 1.0, 3, 2);
      ctx.fill({ color: PRESENTATION_LAYOUT.goldKey });
      ctx.stroke({ width: 1, color: PRESENTATION_LAYOUT.goldKeyBorder });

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
    color: number,
    alpha = 1.0
  ): void {
    switch (symbol) {
      case 'circle':
        ctx.circle(cx, cy, r);
        ctx.fill({ color, alpha });
        break;
      case 'diamond':
        ctx.poly([
          { x: cx, y: cy - r * 1.15 },
          { x: cx + r * 1.15, y: cy },
          { x: cx, y: cy + r * 1.15 },
          { x: cx - r * 1.15, y: cy },
        ]);
        ctx.fill({ color, alpha });
        break;
      case 'triangle':
        ctx.poly([
          { x: cx, y: cy - r * 1.1 },
          { x: cx + r * 1.1, y: cy + r * 0.9 },
          { x: cx - r * 1.1, y: cy + r * 0.9 },
        ]);
        ctx.fill({ color, alpha });
        break;
      case 'square':
        ctx.roundRect(cx - r * 0.9, cy - r * 0.9, r * 1.8, r * 1.8, 2);
        ctx.fill({ color, alpha });
        break;
      case 'cross': {
        const t = r * 0.42;
        ctx.rect(cx - t, cy - r, t * 2, r * 2);
        ctx.rect(cx - r, cy - t, r * 2, t * 2);
        ctx.fill({ color, alpha });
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
        ctx.fill({ color, alpha });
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
