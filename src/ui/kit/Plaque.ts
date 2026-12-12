import { Container, Text } from 'pixi.js';
import { COLORS, getCrispTextResolution, RADII, SPACING, TYPE_SCALE } from '../theme';
import { ChunkyBox } from './ChunkyBox';

export type PlaqueVariant = 'gold' | 'red';

export interface PlaqueOptions {
  text: string;
  variant: PlaqueVariant;
}

/**
 * Chunky title banner (gold or red variant).
 * px-xl (24), py-xs (4), rounded-xl (24), border-2 + border-b-4, Boogaloo 28.
 */
export class Plaque extends Container {
  private readonly box: ChunkyBox;
  public readonly labelText: Text;
  private readonly plaqueHeight = 40;

  constructor(options: PlaqueOptions) {
    super();
    const isGold = options.variant === 'gold';

    this.labelText = new Text({
      text: options.text,
      style: {
        fontFamily: TYPE_SCALE.headlineLgMobile.fontFamily,
        fontSize: TYPE_SCALE.headlineLgMobile.fontSize,
        fill: isGold ? COLORS.onWarning.num : COLORS.onPrimary.num,
      },
      resolution: getCrispTextResolution(),
    });
    this.labelText.anchor.set(0.5);

    const w = Math.ceil(this.labelText.width) + SPACING.xl * 2;
    this.box = new ChunkyBox({
      width: w,
      height: this.plaqueHeight,
      radius: RADII.xl,
      fillColor: isGold ? COLORS.goldCoin.num : COLORS.bucketRed.num,
      borderColor: isGold ? COLORS.goldCoinDeep.num : COLORS.bucketRedDeep.num,
      borderWidth: 2,
      lipHeight: 4,
    });

    this.labelText.position.set(w / 2, this.plaqueHeight / 2);
    this.box.faceContainer.addChild(this.labelText);
    this.addChild(this.box);
  }

  public setText(text: string): void {
    this.labelText.text = text;
    const w = Math.ceil(this.labelText.width) + SPACING.xl * 2;
    this.box.setSize(w, this.plaqueHeight);
    this.labelText.position.set(w / 2, this.plaqueHeight / 2);
  }
}
