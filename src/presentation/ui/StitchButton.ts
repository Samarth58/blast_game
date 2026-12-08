import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import { AnimationManager } from '../AnimationManager';
import {
  STITCH_COLORS,
  STITCH_MOTION,
  createDisplayTextStyle,
  createLabelTextStyle,
} from '../theme';

export type StitchButtonVariant = 'green' | 'blue' | 'amber' | 'magenta' | 'cream';

export type StitchButtonIcon =
  | 'play'
  | 'replay'
  | 'home'
  | 'arrow_forward'
  | 'arrow_back'
  | 'settings'
  | 'pause'
  | 'close'
  | 'chevron_left'
  | 'chevron_right'
  | 'none';

export interface StitchButtonOptions {
  width: number;
  height: number;
  label?: string;
  variant?: StitchButtonVariant;
  icon?: StitchButtonIcon;
  iconPosition?: 'left' | 'right';
  fontSize?: number;
  useLabelFont?: boolean;
  radius?: number;
  animManager?: AnimationManager;
  onClick?: () => void;
}

const VARIANT_PALETTES: Record<
  StitchButtonVariant,
  { top: number; bottom: number; lip: number; text: number }
> = {
  green: {
    top: STITCH_COLORS.greenTop,
    bottom: STITCH_COLORS.greenBottom,
    lip: STITCH_COLORS.greenLip,
    text: STITCH_COLORS.white,
  },
  blue: {
    top: STITCH_COLORS.blueTop,
    bottom: STITCH_COLORS.blueBottom,
    lip: STITCH_COLORS.blueLip,
    text: STITCH_COLORS.white,
  },
  amber: {
    top: STITCH_COLORS.amberTop,
    bottom: STITCH_COLORS.amberBottom,
    lip: STITCH_COLORS.amberLip,
    text: STITCH_COLORS.white,
  },
  magenta: {
    top: STITCH_COLORS.magentaTop,
    bottom: STITCH_COLORS.magentaBottom,
    lip: STITCH_COLORS.magentaLip,
    text: STITCH_COLORS.white,
  },
  cream: {
    top: STITCH_COLORS.hudCream,
    bottom: 0xe2e8f0,
    lip: STITCH_COLORS.boosterBlue,
    text: STITCH_COLORS.onSurface,
  },
};

/**
 * Reusable 3D glossy pill/rounded button matching Stitch designs.
 * Centered pivot for GPU-composited scale(0.97) tactile press feedback.
 */
export class StitchButton extends Container {
  private bg: Graphics;
  private labelNode: Text | null = null;
  private animManager: AnimationManager | undefined;
  private isPressed = false;
  private btnWidth: number;
  private btnHeight: number;
  private btnRadius: number;
  private variant: StitchButtonVariant;

  constructor(options: StitchButtonOptions) {
    super();

    this.btnWidth = options.width;
    this.btnHeight = options.height;
    this.btnRadius = options.radius ?? options.height / 2;
    this.variant = options.variant ?? 'green';
    this.animManager = options.animManager;

    this.bg = new Graphics();
    this.addChild(this.bg);
    this.drawBackground();

    const palette = VARIANT_PALETTES[this.variant];
    const hasIcon = options.icon && options.icon !== 'none';
    const hasLabel = Boolean(options.label);

    const content = new Container();
    this.addChild(content);

    let iconGfx: Graphics | null = null;
    if (hasIcon && options.icon) {
      iconGfx = drawButtonIcon(options.icon, palette.text, Math.min(20, options.height * 0.42));
    }

    if (hasLabel && options.label) {
      const fSize = options.fontSize ?? (options.useLabelFont ? 17 : 26);
      const style = options.useLabelFont
        ? createLabelTextStyle({ fontSize: fSize, fill: palette.text })
        : createDisplayTextStyle({ fontSize: fSize, fill: palette.text, letterSpacing: 0.8 });

      this.labelNode = new Text({ text: options.label, style });
      this.labelNode.anchor.set(0.5);
    }

    if (iconGfx && this.labelNode && options.label) {
      const gap = 10;
      const iconW = 18;
      const fSize = options.fontSize ?? (options.useLabelFont ? 17 : 26);
      const estLabelW = options.label.length * fSize * 0.54;
      const totalW = iconW + gap + estLabelW;
      if (options.iconPosition === 'right') {
        this.labelNode.x = -totalW / 2 + estLabelW / 2;
        iconGfx.x = totalW / 2 - iconW / 2;
      } else {
        iconGfx.x = -totalW / 2 + iconW / 2;
        this.labelNode.x = totalW / 2 - estLabelW / 2;
      }
      content.addChild(this.labelNode);
      content.addChild(iconGfx);
    } else if (this.labelNode) {
      content.addChild(this.labelNode);
    } else if (iconGfx) {
      content.addChild(iconGfx);
    }

    // Center hitArea around (0, 0) so scale(0.97) scales from center cleanly
    this.hitArea = new Rectangle(
      -this.btnWidth / 2,
      -this.btnHeight / 2,
      this.btnWidth,
      this.btnHeight + 5
    );
    this.eventMode = 'static';
    this.cursor = 'pointer';

    this.on('pointerdown', () => {
      this.isPressed = true;
      this.animateScale(STITCH_MOTION.pressScale);
    });

    this.on('pointerup', () => {
      if (!this.isPressed) return;
      this.isPressed = false;
      this.animateScale(1);
      options.onClick?.();
    });

    this.on('pointerupoutside', () => {
      this.isPressed = false;
      this.animateScale(1);
    });
  }

  private drawBackground(): void {
    const w = this.btnWidth;
    const h = this.btnHeight;
    const r = this.btnRadius;
    const hw = w / 2;
    const hh = h / 2;
    const p = VARIANT_PALETTES[this.variant];

    this.bg.clear();
    // 3D bottom lip
    this.bg.roundRect(-hw, -hh + 5, w, h, r);
    this.bg.fill({ color: p.lip });

    // Lower body
    this.bg.roundRect(-hw, -hh, w, h, r);
    this.bg.fill({ color: p.bottom });

    // Upper glossy body
    this.bg.roundRect(-hw, -hh, w, h * 0.62, r);
    this.bg.fill({ color: p.top });

    // Top inner highlight
    this.bg.roundRect(-hw + 10, -hh + 2, w - 20, 3, 1.5);
    this.bg.fill({ color: STITCH_COLORS.white, alpha: 0.35 });
  }

  private animateScale(target: number): void {
    if (!this.animManager) {
      this.scale.set(target);
      return;
    }
    const start = this.scale.x;
    this.animManager.addTween(
      STITCH_MOTION.pressDuration,
      (t) => {
        const e = AnimationManager.easeOut(t);
        const s = start + (target - start) * e;
        this.scale.set(s);
      },
      undefined,
      this
    );
  }

  public setLabel(text: string): void {
    if (this.labelNode) {
      this.labelNode.text = text;
    }
  }
}

/**
 * Reusable circular HUD icon button (Pause, Settings, Back, Close).
 */
export interface StitchIconCircleOptions {
  diameter?: number;
  icon: StitchButtonIcon;
  bgColor?: number;
  borderColor?: number;
  iconColor?: number;
  animManager?: AnimationManager;
  onClick?: () => void;
}

export class StitchIconCircle extends Container {
  private animManager: AnimationManager | undefined;
  private isPressed = false;

  constructor(options: StitchIconCircleOptions) {
    super();

    const d = options.diameter ?? 44;
    const r = d / 2;
    const bgColor = options.bgColor ?? STITCH_COLORS.boosterBlue;
    const borderColor = options.borderColor ?? STITCH_COLORS.white;
    const iconColor = options.iconColor ?? STITCH_COLORS.white;
    this.animManager = options.animManager;

    const bg = new Graphics();
    bg.circle(0, 3, r);
    bg.fill({ color: STITCH_COLORS.outlineDark, alpha: 0.22 });
    bg.circle(0, 0, r);
    bg.fill({ color: bgColor });
    bg.stroke({ width: 2.5, color: borderColor });
    this.addChild(bg);

    const iconGfx = drawButtonIcon(options.icon, iconColor, d * 0.44);
    this.addChild(iconGfx);

    this.hitArea = new Rectangle(-r - 4, -r - 4, d + 8, d + 8);
    this.eventMode = 'static';
    this.cursor = 'pointer';

    this.on('pointerdown', () => {
      this.isPressed = true;
      this.animateScale(STITCH_MOTION.pressScale);
    });
    this.on('pointerup', () => {
      if (!this.isPressed) return;
      this.isPressed = false;
      this.animateScale(1);
      options.onClick?.();
    });
    this.on('pointerupoutside', () => {
      this.isPressed = false;
      this.animateScale(1);
    });
  }

  private animateScale(target: number): void {
    if (!this.animManager) {
      this.scale.set(target);
      return;
    }
    const start = this.scale.x;
    this.animManager.addTween(
      STITCH_MOTION.pressDuration,
      (t) => {
        const s = start + (target - start) * AnimationManager.easeOut(t);
        this.scale.set(s);
      },
      undefined,
      this
    );
  }
}

export function drawButtonIcon(icon: StitchButtonIcon, color: number, size: number): Graphics {
  const g = new Graphics();
  const s = size * 0.5;

  switch (icon) {
    case 'play': {
      g.moveTo(-s * 0.55, -s * 0.8);
      g.lineTo(s * 0.85, 0);
      g.lineTo(-s * 0.55, s * 0.8);
      g.closePath();
      g.fill({ color });
      break;
    }
    case 'arrow_forward': {
      g.moveTo(-s * 0.7, 0);
      g.lineTo(s * 0.65, 0);
      g.moveTo(s * 0.1, -s * 0.6);
      g.lineTo(s * 0.7, 0);
      g.lineTo(s * 0.1, s * 0.6);
      g.stroke({ width: 3, color, cap: 'round', join: 'round' });
      break;
    }
    case 'arrow_back': {
      g.moveTo(s * 0.7, 0);
      g.lineTo(-s * 0.65, 0);
      g.moveTo(-s * 0.1, -s * 0.6);
      g.lineTo(-s * 0.7, 0);
      g.lineTo(-s * 0.1, s * 0.6);
      g.stroke({ width: 3, color, cap: 'round', join: 'round' });
      break;
    }
    case 'chevron_left': {
      g.moveTo(s * 0.3, -s * 0.65);
      g.lineTo(-s * 0.35, 0);
      g.lineTo(s * 0.3, s * 0.65);
      g.stroke({ width: 3.5, color, cap: 'round', join: 'round' });
      break;
    }
    case 'chevron_right': {
      g.moveTo(-s * 0.3, -s * 0.65);
      g.lineTo(s * 0.35, 0);
      g.lineTo(-s * 0.3, s * 0.65);
      g.stroke({ width: 3.5, color, cap: 'round', join: 'round' });
      break;
    }
    case 'replay': {
      g.arc(0, 0, s * 0.65, -Math.PI * 0.75, Math.PI * 0.85, false);
      g.stroke({ width: 2.8, color, cap: 'round' });
      g.moveTo(-s * 0.45, -s * 0.8);
      g.lineTo(-s * 0.75, -s * 0.3);
      g.lineTo(-s * 0.18, -s * 0.25);
      g.fill({ color });
      break;
    }
    case 'home': {
      g.moveTo(-s * 0.85, -s * 0.05);
      g.lineTo(0, -s * 0.85);
      g.lineTo(s * 0.85, -s * 0.05);
      g.lineTo(s * 0.55, -s * 0.05);
      g.lineTo(s * 0.55, s * 0.75);
      g.lineTo(-s * 0.55, s * 0.75);
      g.lineTo(-s * 0.55, -s * 0.05);
      g.closePath();
      g.fill({ color });
      break;
    }
    case 'pause': {
      g.roundRect(-s * 0.55, -s * 0.7, s * 0.38, s * 1.4, 2);
      g.roundRect(s * 0.17, -s * 0.7, s * 0.38, s * 1.4, 2);
      g.fill({ color });
      break;
    }
    case 'close': {
      g.moveTo(-s * 0.55, -s * 0.55);
      g.lineTo(s * 0.55, s * 0.55);
      g.moveTo(s * 0.55, -s * 0.55);
      g.lineTo(-s * 0.55, s * 0.55);
      g.stroke({ width: 3.2, color, cap: 'round' });
      break;
    }
    case 'settings': {
      g.circle(0, 0, s * 0.58);
      g.stroke({ width: 3, color });
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        g.circle(Math.cos(a) * s * 0.72, Math.sin(a) * s * 0.72, s * 0.2);
      }
      g.fill({ color });
      break;
    }
    default:
      break;
  }

  return g;
}
