import { Graphics, GraphicsContext, BitmapFont, BitmapFontManager } from 'pixi.js';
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
  private static keyContexts = new Map<number, GraphicsContext>();
  private static bulletContexts = new Map<string, GraphicsContext>();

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
          stroke: { color: 0x0f172a, width: 5 },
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
  public static getCubeContext(
    color: ColorId,
    size: number,
    isObstacle = false,
    widthPx?: number,
    heightPx?: number
  ): GraphicsContext {
    const w = widthPx ?? size;
    const h = heightPx ?? size;
    const key = `${color}_${w}x${h}_${isObstacle}`;
    let ctx = this.cubeContexts.get(key);
    if (!ctx) {
      ctx = new GraphicsContext();
      const colDef = getColorDef(color, isObstacle);
      const isBigBlock = w > size * 1.2 || h > size * 1.2;
      const radius = isBigBlock
        ? Math.min(12, Math.round(Math.min(w, h) * 0.18))
        : Math.max(7, Math.round(Math.min(w, h) * 0.2));
      const bottomLip = isBigBlock ? 6 : 4;

      // 1. Subtle drop shadow underneath
      ctx.roundRect(0, 2, w, h, radius);
      ctx.fill({ color: 0x1b1b21, alpha: 0.22 });

      // 2. Bottom inner shadow bevel
      ctx.roundRect(0, 0, w, h, radius);
      ctx.fill({ color: colDef.shadow });

      // 3. Main glossy body
      ctx.roundRect(0, 0, w, h - bottomLip, radius);
      ctx.fill({ color: colDef.primary });

      // 4. Subtle 3D dome shading (satin bulged highlight at 35%, 28%)
      const domeCx = w * 0.35;
      const domeCy = (h - bottomLip) * 0.28;
      ctx.ellipse(domeCx, domeCy, w * 0.34, (h - bottomLip) * 0.26);
      ctx.fill({ color: 0xffffff, alpha: isBigBlock ? 0.16 : 0.14 });

      // 5. Subtle top & side inner bevels matching Stitch cube-gloss
      ctx.roundRect(1.5, 1, w - 3, isBigBlock ? 3 : 2, Math.max(2, radius - 2));
      ctx.fill({ color: 0xffffff, alpha: isBigBlock ? 0.32 : 0.28 });
      ctx.roundRect(1, 2, 2, h - bottomLip - 4, 1);
      ctx.fill({ color: 0xffffff, alpha: 0.1 });
      ctx.roundRect(w - 3, 2, 2, h - bottomLip - 4, 1);
      ctx.fill({ color: 0x000000, alpha: 0.16 });

      // 7. Special obstacle vault corner rivets & armored frame
      if (isObstacle) {
        const rivetOffset = Math.max(4, Math.round(Math.min(w, h) * 0.14));
        const rivetR = Math.max(1.5, Math.min(w, h) * 0.04);
        ctx.circle(rivetOffset, rivetOffset, rivetR);
        ctx.circle(w - rivetOffset, rivetOffset, rivetR);
        ctx.circle(rivetOffset, h - 2 - rivetOffset, rivetR);
        ctx.circle(w - rivetOffset, h - 2 - rivetOffset, rivetR);
        ctx.fill({ color: colDef.highlight, alpha: 0.7 });
      }

      this.cubeContexts.set(key, ctx);
    }
    return ctx;
  }

  /**
   * Retrieves or creates a shared GraphicsContext for a shooter unit.
   * Uses circular/elliptical toy-character geometry (plump round dome, bottom feet,
   * thick dark contour, top specular crescent, and circular nozzle ring) so shooters
   * are clearly distinct from rectangular board cubes.
   */
  public static getShooterContext(
    color: ColorId,
    width: number,
    height: number,
    isMystery = false,
    isBackground = false
  ): GraphicsContext {
    const key = `${color}_${width}_${height}_${isMystery}_${isBackground}`;
    let ctx = this.shooterContexts.get(key);
    if (!ctx) {
      ctx = new GraphicsContext();
      const colDef = isMystery ? getColorDef('mystery') : getColorDef(color);
      const size = Math.min(width, height);
      const pad = 2;
      const w = width - pad * 2;
      const h = height - pad * 2;
      const x = pad;
      const y = pad;
      const radius = Math.max(8, Math.round(size * 0.24));
      const bottomLip = 5;

      const outlineColor = isBackground ? colDef.border : 0x1b1b21;
      const outlineWidth = isBackground ? 1.2 : 2.0;

      // 1. Subtle drop shadow underneath
      ctx.roundRect(x, y + 3, w, h, radius);
      ctx.fill({ color: 0x1b1b21, alpha: isBackground ? 0.14 : 0.22 });

      // 2. Bottom 3D shadow bevel
      ctx.roundRect(x, y, w, h, radius);
      ctx.fill({ color: colDef.shadow });

      // 3. Main rounded-square shooter puck body
      ctx.roundRect(x, y, w, h - bottomLip, radius);
      ctx.fill({ color: colDef.primary });
      ctx.stroke({ width: outlineWidth, color: outlineColor, alpha: isBackground ? 0.65 : 0.9 });

      // 4. Soft 3D dome highlight
      ctx.ellipse(x + w * 0.34, y + (h - bottomLip) * 0.28, w * 0.34, (h - bottomLip) * 0.28);
      ctx.fill({ color: 0xffffff, alpha: isBackground ? 0.15 : 0.22 });

      // 5. Crisp top inner highlight
      ctx.roundRect(x + 2, y + 1.5, w - 4, 3, Math.max(2, radius - 2));
      ctx.fill({ color: 0xffffff, alpha: isBackground ? 0.45 : 0.72 });

      // 6. Top-left glossy highlight
      ctx.ellipse(x + w * 0.26, y + h * 0.18, w * 0.2, h * 0.1);
      ctx.fill({ color: 0xffffff, alpha: isBackground ? 0.35 : 0.52 });

      if (isMystery) {
        ctx.roundRect(x + 4, y + 4, w - 8, h - bottomLip - 8, Math.max(4, radius - 4));
        ctx.stroke({ width: 1.2, color: colDef.border, alpha: 0.55 });
      }

      this.shooterContexts.set(key, ctx);
    }
    return ctx;
  }

  /**
   * Shared slot frame context for the 5 active launcher slots.
   * Rendered as a friendly, rounded casual game cradle with soft recessed depth.
   */
  public static getSlotFrameContext(size: number): GraphicsContext {
    if (!this.slotFrameContext) {
      const ctx = new GraphicsContext();
      const radius = 14;

      // 1. Outer subtle frame highlight rim
      ctx.roundRect(0, 0, size, size, radius);
      ctx.fill({ color: PRESENTATION_LAYOUT.slotWellHighlight, alpha: 0.8 });

      // 2. Inset soft sunken socket well
      ctx.roundRect(1, 2, size - 2, size - 3, radius - 1);
      ctx.fill({ color: PRESENTATION_LAYOUT.slotWellBg });
      ctx.stroke({ width: 1.5, color: PRESENTATION_LAYOUT.slotWellBorder });

      // 3. Inner shadow on top edge (soft recessed cradle feel)
      ctx.roundRect(4, 3, size - 8, 3, 2);
      ctx.fill({ color: PRESENTATION_LAYOUT.softShadow, alpha: 0.08 });

      // 4. Cheerful central launch pod disc
      const cx = size / 2;
      const cy = size / 2 - 2;
      ctx.circle(cx, cy, 14);
      ctx.fill({ color: 0xffffff, alpha: 0.5 });
      ctx.stroke({ width: 1, color: PRESENTATION_LAYOUT.slotWellBorder });

      // 5. Upward launch guide chevron in base plate
      ctx.moveTo(cx - 6, cy + 3);
      ctx.lineTo(cx, cy - 3);
      ctx.lineTo(cx + 6, cy + 3);
      ctx.stroke({ width: 2.5, color: PRESENTATION_LAYOUT.slotChevron, alpha: 0.85 });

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
   * Centered around (0, 0) for crisp overlay on any 1x1 or multi-cell cube.
   */
  public static getKeyContext(size: number): GraphicsContext {
    const cleanSize = Math.max(16, Math.round(size));
    let ctx = this.keyContexts.get(cleanSize);
    if (!ctx) {
      ctx = new GraphicsContext();
      const s = cleanSize;
      const headY = -s * 0.16;
      const headR = s * 0.18;
      const shaftTop = headY + headR * 0.72;
      const shaftH = s * 0.34;
      const shaftW = Math.max(3, s * 0.09);

      // Soft dark drop shadow for contrast on light/yellow cubes
      ctx.circle(0, headY + 1.5, headR + 1);
      ctx.roundRect(-shaftW / 2 - 0.5, shaftTop + 1, shaftW + 1, shaftH + 1, 1.5);
      ctx.fill({ color: 0x451a03, alpha: 0.55 });

      // Key bow (ring)
      ctx.circle(0, headY, headR);
      ctx.fill({ color: PRESENTATION_LAYOUT.goldKey });
      ctx.stroke({ width: Math.max(1.5, s * 0.045), color: PRESENTATION_LAYOUT.goldKeyBorder });

      // Inner ring cutout
      ctx.circle(0, headY, headR * 0.42);
      ctx.fill({ color: 0x78350f });

      // Specular highlight
      ctx.circle(-headR * 0.35, headY - headR * 0.35, headR * 0.24);
      ctx.fill({ color: PRESENTATION_LAYOUT.goldKeyHighlight, alpha: 0.95 });

      // Key shaft & teeth
      ctx.roundRect(-shaftW / 2, shaftTop, shaftW, shaftH, 1.5);
      ctx.roundRect(shaftW / 2 - 0.5, shaftTop + shaftH * 0.45, s * 0.12, Math.max(2.5, shaftW * 0.8), 1);
      ctx.roundRect(shaftW / 2 - 0.5, shaftTop + shaftH * 0.75, s * 0.15, Math.max(2.5, shaftW * 0.8), 1);
      ctx.fill({ color: PRESENTATION_LAYOUT.goldKey });
      ctx.stroke({ width: Math.max(1, s * 0.03), color: PRESENTATION_LAYOUT.goldKeyBorder });

      this.keyContexts.set(cleanSize, ctx);
    }
    return ctx;
  }

  /**
   * Shared projectile context for round 3D snowball projectiles.
   * Features a perfectly circular silhouette, soft 3D shading, glossy highlight, and outer glow.
   */
  public static getBulletContext(color: ColorId): GraphicsContext {
    let ctx = this.bulletContexts.get(color);
    if (!ctx) {
      ctx = new GraphicsContext();
      const colDef = getColorDef(color);

      // Slight outer glow
      ctx.circle(0, 0, 15);
      ctx.fill({ color: colDef.highlight, alpha: 0.28 });

      // Shadowed sphere base for 3D depth
      ctx.circle(0, 0, 11);
      ctx.fill({ color: colDef.border });

      // Main color-matched snowball body (offset toward light source)
      ctx.circle(-1, -1, 10);
      ctx.fill({ color: colDef.primary });

      // Soft 3D gradient highlight
      ctx.circle(-2.5, -2.5, 6.5);
      ctx.fill({ color: colDef.highlight, alpha: 0.55 });

      // Glossy specular highlight
      ctx.circle(-3.5, -3.5, 3);
      ctx.fill({ color: 0xffffff, alpha: 0.9 });

      // Subtle lower-right rim glint
      ctx.circle(3, 3.5, 1.5);
      ctx.fill({ color: 0xffffff, alpha: 0.35 });

      this.bulletContexts.set(color, ctx);
    }
    return ctx;
  }

  /**
   * Procedural Hammer Icon for the Bottom Booster Dock.
   * Hand-drawn vector geometry: angled wooden handle and steel mallet head.
   */
  public static drawHammerIcon(gfx: Graphics, cx: number, cy: number, size = 20): void {
    // Mallet steel head
    gfx.roundRect(cx - size * 0.35, cy - size * 0.45, size * 0.7, size * 0.35, 2);
    gfx.fill({ color: 0x64748b });
    gfx.stroke({ width: 1.5, color: 0x334155 });
    // Head specular bevel
    gfx.roundRect(cx - size * 0.3, cy - size * 0.42, size * 0.6, 2, 1);
    gfx.fill({ color: 0xffffff, alpha: 0.8 });
    // Wooden handle
    gfx.roundRect(cx - size * 0.09, cy - size * 0.15, size * 0.18, size * 0.65, 2);
    gfx.fill({ color: 0xb45309 });
    gfx.stroke({ width: 1, color: 0x78350f });
  }

  /**
   * Procedural Shuffle Icon for the Bottom Booster Dock.
   * Twin interwoven arcade arrows for cycling queue shooters.
   */
  public static drawShuffleIcon(gfx: Graphics, cx: number, cy: number, size = 20): void {
    const r = size * 0.45;
    // Top arrow curve
    gfx.moveTo(cx - r, cy - r * 0.4);
    gfx.lineTo(cx, cy - r * 0.4);
    gfx.lineTo(cx + r * 0.5, cy + r * 0.4);
    gfx.stroke({ width: 2, color: 0x0284c7 });
    // Top arrow head
    gfx.poly([
      { x: cx + r * 0.5, y: cy + r * 0.1 },
      { x: cx + r * 0.8, y: cy + r * 0.4 },
      { x: cx + r * 0.3, y: cy + r * 0.6 },
    ]);
    gfx.fill({ color: 0x0284c7 });

    // Bottom arrow curve
    gfx.moveTo(cx - r, cy + r * 0.4);
    gfx.lineTo(cx - r * 0.2, cy + r * 0.4);
    gfx.lineTo(cx + r * 0.3, cy - r * 0.4);
    gfx.stroke({ width: 2, color: 0x0ea5e9 });
    // Bottom arrow head
    gfx.poly([
      { x: cx + r * 0.3, y: cy - r * 0.1 },
      { x: cx + r * 0.6, y: cy - r * 0.4 },
      { x: cx + r * 0.1, y: cy - r * 0.6 },
    ]);
    gfx.fill({ color: 0x0ea5e9 });
  }

  /**
   * Procedural Extra Slot Icon for the Bottom Booster Dock.
   * Molded slot frame cradle with a golden tactical plus emblem.
   */
  public static drawExtraSlotIcon(gfx: Graphics, cx: number, cy: number, size = 20): void {
    const s = size * 0.9;
    // Mini cradle socket
    gfx.roundRect(cx - s / 2, cy - s / 2, s, s, 4);
    gfx.fill({ color: 0xebe7de });
    gfx.stroke({ width: 1.5, color: 0x9ca3af });
    // Plus emblem
    const barW = size * 0.16;
    const barL = size * 0.55;
    gfx.roundRect(cx - barL / 2, cy - barW / 2, barL, barW, 2);
    gfx.fill({ color: 0x10b981 });
    gfx.roundRect(cx - barW / 2, cy - barL / 2, barW, barL, 2);
    gfx.fill({ color: 0x10b981 });
  }

  /**
   * Resets all cached GraphicsContext instances (useful in test teardown).
   */
  public static clearCache(): void {
    this.cubeContexts.clear();
    this.shooterContexts.clear();
    this.bulletContexts.clear();
    this.slotFrameContext = null;
    this.padlockContext = null;
    this.keyContexts.clear();
  }
}
