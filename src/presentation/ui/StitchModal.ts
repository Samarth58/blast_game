import { Container, Graphics, Text } from 'pixi.js';
import { AnimationManager } from '../AnimationManager';
import { PRESENTATION_LAYOUT } from '../theme';
import { StitchIconCircle } from './StitchButton';
import { STITCH_COLORS, STITCH_MOTION, createDisplayTextStyle } from '../theme';

export interface StitchModalOptions {
  title: string;
  width?: number;
  height?: number;
  centerY?: number;
  showCloseButton?: boolean;
  animManager: AnimationManager;
  onClose?: () => void;
  onBackdropTap?: () => void;
}

/**
 * Reusable Stitch-style modal card:
 * - Semi-translucent dark slate backdrop
 * - #25539D blue panel with subtle diagonal stripe pattern & #FFC531 4px yellow border
 * - Floating top magenta header pill (#EC4899 -> #BE185D) with #FFC531 border
 * - Optional top-right red circular close button
 * - Emil Kowalski entrance: scale(0.94) + alpha(0) -> scale(1) + alpha(1) in 220ms easeOut
 */
export class StitchModal extends Container {
  public readonly backdropGfx: Graphics;
  public readonly modalCard: Container;
  public readonly contentContainer: Container;
  public readonly panelWidth: number;
  public readonly panelHeight: number;
  public readonly panelTop: number;
  public readonly centerX: number;

  private animManager: AnimationManager;
  private isClosing = false;

  constructor(options: StitchModalOptions) {
    super();

    const w = PRESENTATION_LAYOUT.logicalWidth;
    const h = PRESENTATION_LAYOUT.logicalHeight;
    this.centerX = w / 2;
    this.panelWidth = options.width ?? 476;
    this.panelHeight = options.height ?? 520;
    const cardCenterY = options.centerY ?? 210 + this.panelHeight / 2;
    this.panelTop = cardCenterY - this.panelHeight / 2;
    this.animManager = options.animManager;

    // 1. Backdrop (Root child 0)
    this.backdropGfx = new Graphics();
    this.backdropGfx.rect(0, 0, w, h);
    this.backdropGfx.fill({ color: STITCH_COLORS.modalBackdrop, alpha: 0.78 });
    this.backdropGfx.eventMode = 'static';
    if (options.onBackdropTap) {
      this.backdropGfx.on('pointerup', () => options.onBackdropTap?.());
    }
    this.addChild(this.backdropGfx);

    // 2. Modal Card (Root child 1, pivoted at center for clean scale)
    this.modalCard = new Container();
    this.modalCard.x = this.centerX;
    this.modalCard.y = cardCenterY;
    this.addChild(this.modalCard);

    const hw = this.panelWidth / 2;
    const hh = this.panelHeight / 2;
    const radius = 24;

    // Panel shadow + base fill + yellow border
    const panelBg = new Graphics();
    panelBg.roundRect(-hw, -hh + 10, this.panelWidth, this.panelHeight, radius);
    panelBg.fill({ color: 0x000000, alpha: 0.45 });

    panelBg.roundRect(-hw, -hh, this.panelWidth, this.panelHeight, radius);
    panelBg.fill({ color: STITCH_COLORS.modalPanel });

    this.modalCard.addChild(panelBg);

    // Subtle diagonal stripe accents inside panel bounds (no mask overhead)
    const stripes = new Graphics();
    const innerL = -hw + 14;
    const innerR = hw - 14;
    const innerT = -hh + 14;
    const innerB = hh - 14;
    for (let sx = innerL; sx < innerR; sx += 36) {
      const x1 = sx;
      const x2 = Math.min(innerR, sx + 14);
      stripes.moveTo(x1, innerT);
      stripes.lineTo(x2, innerT);
      stripes.lineTo(x2, innerB);
      stripes.lineTo(x1, innerB);
      stripes.closePath();
    }
    stripes.fill({ color: STITCH_COLORS.white, alpha: 0.03 });
    this.modalCard.addChild(stripes);

    // Top inner highlight + 4px yellow border
    const borderGfx = new Graphics();
    borderGfx.roundRect(-hw + 16, -hh + 3, this.panelWidth - 32, 3, 1.5);
    borderGfx.fill({ color: STITCH_COLORS.white, alpha: 0.25 });
    borderGfx.roundRect(-hw, -hh, this.panelWidth, this.panelHeight, radius);
    borderGfx.stroke({ width: 4, color: STITCH_COLORS.cubeYellow });
    this.modalCard.addChild(borderGfx);

    // Content container (relative to modalCard center)
    this.contentContainer = new Container();
    this.modalCard.addChild(this.contentContainer);

    // Floating Magenta Header Pill
    const titleText = new Text({
      text: options.title,
      style: createDisplayTextStyle({
        fontSize: 32,
        fill: STITCH_COLORS.white,
        letterSpacing: 1.2,
      }),
    });
    titleText.anchor.set(0.5);

    const estimatedTitleWidth = options.title.length * 17;
    const pillW = Math.max(220, Math.min(this.panelWidth - 40, estimatedTitleWidth + 64));
    const pillH = 56;
    const pillY = -hh;

    const pillGfx = new Graphics();
    pillGfx.roundRect(-pillW / 2, pillY - pillH / 2 + 4, pillW, pillH, pillH / 2);
    pillGfx.fill({ color: STITCH_COLORS.magentaLip });
    pillGfx.roundRect(-pillW / 2, pillY - pillH / 2, pillW, pillH, pillH / 2);
    pillGfx.fill({ color: STITCH_COLORS.magentaBottom });
    pillGfx.roundRect(-pillW / 2, pillY - pillH / 2, pillW, pillH * 0.56, pillH / 2);
    pillGfx.fill({ color: STITCH_COLORS.magentaTop });
    pillGfx.roundRect(-pillW / 2, pillY - pillH / 2, pillW, pillH, pillH / 2);
    pillGfx.stroke({ width: 4, color: STITCH_COLORS.cubeYellow });
    this.modalCard.addChild(pillGfx);

    titleText.y = pillY + 1;
    this.modalCard.addChild(titleText);

    // Optional Top-Right Red Close Button (x: panelRight - 22, y: panelTop - 22, 48x48)
    if (options.showCloseButton) {
      const closeBtn = new StitchIconCircle({
        diameter: 48,
        icon: 'close',
        bgColor: STITCH_COLORS.hudHeartDeep,
        borderColor: STITCH_COLORS.white,
        iconColor: STITCH_COLORS.white,
        animManager: this.animManager,
        onClick: () => options.onClose?.(),
      });
      closeBtn.x = hw - 22;
      closeBtn.y = -hh - 22;
      this.modalCard.addChild(closeBtn);
    }

    // Play Emil Kowalski entrance animation (never scale(0))
    if (!this.animManager.isFastMode()) {
      this.backdropGfx.alpha = 0;
      this.modalCard.alpha = 0;
      this.modalCard.scale.set(STITCH_MOTION.modalStartScale);

      this.animManager.addTween(
        STITCH_MOTION.modalDuration,
        (t) => {
          const e = AnimationManager.easeOut(t);
          this.backdropGfx.alpha = e;
          this.modalCard.alpha = e;
          this.modalCard.scale.set(
            STITCH_MOTION.modalStartScale + (1 - STITCH_MOTION.modalStartScale) * e
          );
        },
        undefined,
        this.modalCard
      );
    }
  }

  public close(onClosed?: () => void): void {
    if (this.isClosing) return;
    this.isClosing = true;

    if (this.animManager.isFastMode()) {
      this.visible = false;
      onClosed?.();
      return;
    }

    const startScale = this.modalCard.scale.x;
    this.animManager.addTween(
      0.16,
      (t) => {
        const e = AnimationManager.easeOut(t);
        this.backdropGfx.alpha = 1 - e;
        this.modalCard.alpha = 1 - e;
        this.modalCard.scale.set(startScale + (STITCH_MOTION.modalStartScale - startScale) * e);
      },
      () => {
        this.visible = false;
        onClosed?.();
      },
      this.modalCard
    );
  }
}
