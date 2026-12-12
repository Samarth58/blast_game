import { Container, Sprite, Text } from 'pixi.js';
import { AnimationManager } from '../../presentation/AnimationManager';
import { COLORS, getCrispTextResolution, RADII, SPACING, TYPE_SCALE } from '../theme';
import { ChunkyBox } from './ChunkyBox';
import { createUiIcon, UiIconName } from './IconLoader';

export interface PrimaryButtonOptions {
  label: string;
  icon?: UiIconName;
  width?: number;
  height?: number;
  rightSlot?: Container;
  animManager?: AnimationManager;
  onTap?: () => void;
}

/**
 * Green primary action button (bg-light-tertiary #15803D, border #15803D, Boogaloo 24 label).
 */
export class PrimaryButton extends Container {
  public readonly box: ChunkyBox;
  public readonly labelText: Text;
  private readonly iconSprite: Sprite | null = null;
  private readonly rightSlot: Container | null = null;
  private btnWidth: number;
  private readonly btnHeight: number;
  private disabled = false;

  constructor(options: PrimaryButtonOptions) {
    super();
    this.btnWidth = options.width ?? 220;
    this.btnHeight = options.height ?? 52;

    this.box = new ChunkyBox({
      width: this.btnWidth,
      height: this.btnHeight,
      radius: RADII.xl,
      fillColor: COLORS.tertiary.num,
      borderColor: COLORS.actionGreenDeep.num,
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
        fontFamily: TYPE_SCALE.headlineMd.fontFamily,
        fontSize: TYPE_SCALE.headlineMd.fontSize,
        fill: COLORS.onTertiary.num,
      },
      resolution: getCrispTextResolution(),
    });
    this.labelText.anchor.set(0, 0.5);

    if (options.icon) {
      this.iconSprite = createUiIcon(options.icon, 24, COLORS.onTertiary.num);
      content.addChild(this.iconSprite);
    }
    content.addChild(this.labelText);

    if (options.rightSlot) {
      this.rightSlot = options.rightSlot;
      this.box.faceContainer.addChild(this.rightSlot);
    }

    this.layoutContent(content);
    this.addChild(this.box);
  }

  private layoutContent(content: Container): void {
    const iconW = this.iconSprite ? 24 + SPACING.xs : 0;
    const totalLeftW = iconW + this.labelText.width;

    if (this.iconSprite) {
      this.iconSprite.position.set(12, this.btnHeight / 2);
      this.labelText.position.set(24 + SPACING.xs, this.btnHeight / 2);
    } else {
      this.labelText.position.set(0, this.btnHeight / 2);
    }

    if (this.rightSlot) {
      content.position.set(SPACING.lg, 0);
      const slotBounds = this.rightSlot.getLocalBounds();
      this.rightSlot.position.set(
        this.btnWidth - SPACING.lg - slotBounds.width,
        (this.btnHeight - slotBounds.height) / 2
      );
    } else {
      content.position.set((this.btnWidth - totalLeftW) / 2, 0);
    }
  }

  public setLabel(label: string): void {
    this.labelText.text = label;
    const content = this.labelText.parent;
    if (content) this.layoutContent(content);
  }

  public setDisabled(disabled: boolean): void {
    this.disabled = disabled;
    if (disabled) {
      this.box.setColors(COLORS.conveyorTrack.num, COLORS.secondary.num, COLORS.secondary.num);
      this.alpha = 0.85;
    } else {
      this.box.setColors(COLORS.tertiary.num, COLORS.actionGreenDeep.num, COLORS.actionGreenDeep.num);
      this.alpha = 1;
    }
  }

  public isDisabled(): boolean {
    return this.disabled;
  }

  public setOnTap(cb: (() => void) | undefined): void {
    this.box.setOnTap(cb);
  }
}
