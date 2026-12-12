import { Container, Sprite, Text } from 'pixi.js';
import { AnimationManager } from '../../presentation/AnimationManager';
import { COLORS, getCrispTextResolution, RADII, SPACING, TYPE_SCALE } from '../theme';
import { ChunkyBox } from './ChunkyBox';
import { createUiIcon, UiIconName } from './IconLoader';

export interface SecondaryButtonOptions {
  label: string;
  icon?: UiIconName;
  width?: number;
  height?: number;
  animManager?: AnimationManager;
  onTap?: () => void;
}

/**
 * White secondary button with primary-blue icon and Capriola 16 label.
 */
export class SecondaryButton extends Container {
  public readonly box: ChunkyBox;
  public readonly labelText: Text;
  private readonly iconSprite: Sprite | null = null;
  private readonly btnWidth: number;
  private readonly btnHeight: number;

  constructor(options: SecondaryButtonOptions) {
    super();
    this.btnWidth = options.width ?? 200;
    this.btnHeight = options.height ?? 48;

    this.box = new ChunkyBox({
      width: this.btnWidth,
      height: this.btnHeight,
      radius: RADII.xl,
      fillColor: COLORS.surfaceLowest.num,
      borderColor: COLORS.tileBorder.num,
      borderWidth: 2,
      lipHeight: 4,
      interactive: true,
      minHitSize: 44,
      animManager: options.animManager,
      onTap: options.onTap,
    });

    const content = new Container();
    this.box.faceContainer.addChild(content);

    this.labelText = new Text({
      text: options.label,
      style: {
        fontFamily: TYPE_SCALE.labelLg.fontFamily,
        fontSize: TYPE_SCALE.labelLg.fontSize,
        fill: COLORS.onSurface.num,
        letterSpacing: TYPE_SCALE.labelLg.letterSpacing,
      },
      resolution: getCrispTextResolution(),
    });
    this.labelText.anchor.set(0, 0.5);

    if (options.icon) {
      this.iconSprite = createUiIcon(options.icon, 18, COLORS.primary.num);
      content.addChild(this.iconSprite);
    }
    content.addChild(this.labelText);

    const iconW = this.iconSprite ? 18 + SPACING.xs : 0;
    const totalW = iconW + this.labelText.width;
    if (this.iconSprite) {
      this.iconSprite.position.set(9, this.btnHeight / 2);
      this.labelText.position.set(18 + SPACING.xs, this.btnHeight / 2);
    } else {
      this.labelText.position.set(0, this.btnHeight / 2);
    }
    content.position.set((this.btnWidth - totalW) / 2, 0);

    this.addChild(this.box);
  }

  public setOnTap(cb: (() => void) | undefined): void {
    this.box.setOnTap(cb);
  }
}
