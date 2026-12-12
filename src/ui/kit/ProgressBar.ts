import { Container, Graphics } from 'pixi.js';
import { COLORS, RADII, SPACING } from '../theme';
import { ChunkyBox } from './ChunkyBox';

/**
 * 260x24 pill progress bar: white track, 2px #0C69A8 border + 4px bottom,
 * 4px inner padding, green fill with 2px right edge in #15803D.
 */
export class ProgressBar extends Container {
  public static readonly BAR_WIDTH = 260;
  public static readonly BAR_HEIGHT = 24;

  private readonly track: ChunkyBox;
  private readonly fillGfx: Graphics;
  private progress = 0;

  constructor() {
    super();
    this.track = new ChunkyBox({
      width: ProgressBar.BAR_WIDTH,
      height: ProgressBar.BAR_HEIGHT,
      radius: RADII.full,
      fillColor: COLORS.surfaceLowest.num,
      borderColor: COLORS.primary.num,
      borderWidth: 2,
      lipHeight: 4,
    });

    this.fillGfx = new Graphics();
    this.track.faceContainer.addChild(this.fillGfx);
    this.addChild(this.track);
  }

  public setProgress(value: number): void {
    const clamped = Math.max(0, Math.min(1, value));
    if (Math.abs(clamped - this.progress) < 0.001 && clamped !== 0 && clamped !== 1) return;
    this.progress = clamped;

    const pad = SPACING.xs; // 4px
    const maxFillW = ProgressBar.BAR_WIDTH - pad * 2;
    const fillH = ProgressBar.BAR_HEIGHT - pad * 2;
    const fillW = maxFillW * clamped;

    this.fillGfx.clear();
    if (fillW <= 1) return;

    const r = fillH / 2;
    this.fillGfx.roundRect(pad, pad, fillW, fillH, Math.min(r, fillW / 2)).fill(COLORS.actionGreen.num);

    // 2px right edge in #15803D
    if (fillW >= 4) {
      const edgeX = pad + fillW - 2;
      this.fillGfx
        .moveTo(edgeX, pad + 2)
        .lineTo(edgeX, pad + fillH - 2)
        .stroke({ color: COLORS.actionGreenDeep.num, width: 2 });
    }
  }

  public getProgress(): number {
    return this.progress;
  }
}
