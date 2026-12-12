import { Container, Graphics, Rectangle } from 'pixi.js';
import { AnimationManager } from '../../presentation/AnimationManager';
import { MOTION } from '../theme';

export interface ChunkyBoxOptions {
  width: number;
  height: number;
  radius: number;
  fillColor: number;
  borderColor: number;
  lipColor?: number;
  borderWidth?: number;
  lipHeight?: number;
  interactive?: boolean;
  animManager?: AnimationManager | undefined;
  minHitSize?: number;
  onTap?: (() => void) | undefined;
}

/**
 * Signature "border-2 + border-b-4" chunky container.
 * Draws a darker/border-colored rounded rect offset 4px down, then the face on top.
 * On press, the face moves down 2px and the bottom lip shrinks 4->2px over 90ms ease-out.
 */
export class ChunkyBox extends Container {
  public readonly faceContainer: Container;
  private readonly lipGfx: Graphics;
  private readonly faceGfx: Graphics;
  private opts: Required<Omit<ChunkyBoxOptions, 'onTap' | 'animManager'>> & {
    animManager?: AnimationManager | undefined;
    onTap?: (() => void) | undefined;
  };
  private isPressed = false;
  private pressProgress = 0; // 0 = rest, 1 = pressed

  constructor(options: ChunkyBoxOptions) {
    super();
    this.opts = {
      width: options.width,
      height: options.height,
      radius: options.radius,
      fillColor: options.fillColor,
      borderColor: options.borderColor,
      lipColor: options.lipColor ?? options.borderColor,
      borderWidth: options.borderWidth ?? 2,
      lipHeight: options.lipHeight ?? 4,
      interactive: options.interactive ?? false,
      minHitSize: options.minHitSize ?? 44,
      animManager: options.animManager,
      onTap: options.onTap,
    };

    this.lipGfx = new Graphics();
    this.faceGfx = new Graphics();
    this.faceContainer = new Container();
    this.faceContainer.addChild(this.faceGfx);

    this.addChild(this.lipGfx);
    this.addChild(this.faceContainer);

    this.redraw();

    if (this.opts.interactive) {
      this.setupInteraction();
    }
  }

  public setColors(fillColor: number, borderColor: number, lipColor?: number): void {
    this.opts.fillColor = fillColor;
    this.opts.borderColor = borderColor;
    this.opts.lipColor = lipColor ?? borderColor;
    this.redraw();
  }

  public override setSize(width: number, height: number): void {
    this.opts.width = width;
    this.opts.height = height;
    this.redraw();
    if (this.opts.interactive) {
      this.updateHitArea();
    }
  }

  public setOnTap(cb: (() => void) | undefined): void {
    this.opts.onTap = cb;
  }

  private redraw(): void {
    const { width, height, radius, fillColor, borderColor, lipColor, borderWidth, lipHeight } = this.opts;
    const r = Math.min(radius, width / 2, height / 2);

    this.lipGfx.clear();
    if (lipHeight > 0) {
      this.lipGfx.roundRect(0, lipHeight, width, height, r).fill(lipColor);
    }

    this.faceGfx.clear();
    this.faceGfx
      .roundRect(0, 0, width, height, r)
      .fill(fillColor)
      .stroke({ color: borderColor, width: borderWidth, alignment: 0 });
  }

  private updateHitArea(): void {
    const { width, height, lipHeight, minHitSize } = this.opts;
    const hitW = Math.max(width, minHitSize);
    const hitH = Math.max(height + lipHeight, minHitSize);
    const offsetX = (width - hitW) / 2;
    const offsetY = (height + lipHeight - hitH) / 2;
    this.hitArea = new Rectangle(offsetX, offsetY, hitW, hitH);
  }

  private setupInteraction(): void {
    this.eventMode = 'static';
    this.cursor = 'pointer';
    this.updateHitArea();

    this.on('pointerdown', () => {
      this.isPressed = true;
      this.animatePress(1);
    });

    this.on('pointerup', () => {
      if (!this.isPressed) return;
      this.isPressed = false;
      this.animatePress(0);
      this.opts.onTap?.();
    });

    this.on('pointerupoutside', () => {
      if (!this.isPressed) return;
      this.isPressed = false;
      this.animatePress(0);
    });

    this.on('pointerout', () => {
      if (!this.isPressed) return;
      this.isPressed = false;
      this.animatePress(0);
    });

    this.on('pointercancel', () => {
      if (!this.isPressed) return;
      this.isPressed = false;
      this.animatePress(0);
    });
  }

  private animatePress(target: number): void {
    const start = this.pressProgress;
    if (Math.abs(start - target) < 0.001) return;

    const apply = (p: number) => {
      this.pressProgress = p;
      const shift = 2 * p; // Face moves down 2px, bottom lip shrinks 4->2px
      this.faceContainer.y = shift;
      this.lipGfx.y = -shift * 0.5;
    };

    if (!this.opts.animManager || this.opts.animManager.isFastMode()) {
      apply(target);
      return;
    }

    this.opts.animManager.addTween(
      MOTION.buttonPressSec,
      (t: number) => {
        const eased = AnimationManager.easeOut(t);
        apply(start + (target - start) * eased);
      },
      undefined
    );
  }
}
