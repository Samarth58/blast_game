import { Container, Sprite } from 'pixi.js';
import { AnimationManager } from '../../presentation/AnimationManager';
import { COLORS, RADII } from '../theme';
import { ChunkyBox } from './ChunkyBox';
import { createUiIcon, UiIconName } from './IconLoader';

export type IconButtonVariant = 'round40' | 'xl48';

export interface IconButtonOptions {
  icon: UiIconName;
  variant?: IconButtonVariant;
  iconColor?: number;
  fillColor?: number;
  borderColor?: number;
  animManager?: AnimationManager;
  onTap?: () => void;
}

export class IconButton extends Container {
  public readonly box: ChunkyBox;
  public readonly iconSprite: Sprite;

  constructor(options: IconButtonOptions) {
    super();
    const variant = options.variant ?? 'round40';
    const size = variant === 'round40' ? 40 : 48;
    const radius = variant === 'round40' ? RADII.full : RADII.xl;
    const iconSize = 18;

    this.box = new ChunkyBox({
      width: size,
      height: size,
      radius,
      fillColor: options.fillColor ?? COLORS.surfaceLowest.num,
      borderColor: options.borderColor ?? COLORS.tileBorder.num,
      borderWidth: 2,
      lipHeight: 4,
      interactive: true,
      minHitSize: 44,
      animManager: options.animManager,
      onTap: options.onTap,
    });

    this.iconSprite = createUiIcon(
      options.icon,
      iconSize,
      options.iconColor ?? COLORS.primary.num
    );
    this.iconSprite.position.set(size / 2, size / 2);
    this.box.faceContainer.addChild(this.iconSprite);

    this.addChild(this.box);
  }

  public setOnTap(cb: (() => void) | undefined): void {
    this.box.setOnTap(cb);
  }
}
