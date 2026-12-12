import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { COLORS, getCrispTextResolution, RADII, SPACING, TYPE_SCALE } from '../theme';
import { ChunkyBox } from './ChunkyBox';
import { createUiIcon } from './IconLoader';

export type StatPillVariant = 'heart' | 'coin';

export interface StatPillOptions {
  variant: StatPillVariant;
  value: string;
}

/**
 * Header HUD pill: 20px colored circle with icon + Source Code Pro 13 bold tabular value.
 */
export class StatPill extends Container {
  private readonly box: ChunkyBox;
  private readonly circleGfx: Graphics;
  private readonly iconSprite: Sprite;
  public readonly valueText: Text;
  private readonly pillHeight = 28;

  constructor(options: StatPillOptions) {
    super();
    const isHeart = options.variant === 'heart';
    const circleFill = isHeart ? COLORS.heartRed.num : COLORS.goldCoin.num;
    const circleBorder = isHeart ? COLORS.heartRedDeep.num : COLORS.goldCoinDeep.num;
    const iconName = isHeart ? 'favorite' : 'toll';
    const iconTint = isHeart ? COLORS.onPrimary.num : COLORS.onWarning.num;

    this.valueText = new Text({
      text: options.value,
      style: {
        fontFamily: TYPE_SCALE.monoSm.fontFamily,
        fontSize: TYPE_SCALE.monoSm.fontSize,
        fontWeight: TYPE_SCALE.monoSm.fontWeight,
        fill: COLORS.onSurface.num,
      },
      resolution: getCrispTextResolution(),
    });
    this.valueText.anchor.set(0, 0.5);

    this.box = new ChunkyBox({
      width: this.computeWidth(),
      height: this.pillHeight,
      radius: RADII.full,
      fillColor: COLORS.surfaceLowest.num,
      borderColor: COLORS.tileBorder.num,
      borderWidth: 2,
      lipHeight: 4,
    });

    this.circleGfx = new Graphics();
    this.circleGfx
      .circle(0, 0, 10)
      .fill(circleFill)
      .stroke({ color: circleBorder, width: 1 });
    this.circleGfx.position.set(SPACING.sm + 10, this.pillHeight / 2);

    this.iconSprite = createUiIcon(iconName, 12, iconTint);
    this.iconSprite.position.set(SPACING.sm + 10, this.pillHeight / 2);

    this.valueText.position.set(SPACING.sm + 20 + SPACING.xs, this.pillHeight / 2);

    this.box.faceContainer.addChild(this.circleGfx, this.iconSprite, this.valueText);
    this.addChild(this.box);
  }

  private computeWidth(): number {
    return SPACING.sm * 2 + 20 + SPACING.xs + Math.ceil(this.valueText.width) + 2;
  }

  public setValue(value: string): void {
    this.valueText.text = value;
    this.box.setSize(this.computeWidth(), this.pillHeight);
  }
}
