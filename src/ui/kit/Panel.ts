import { Container } from 'pixi.js';
import { COLORS, RADII } from '../theme';
import { ChunkyBox } from './ChunkyBox';

export interface PanelOptions {
  width?: number;
  height: number;
}

/**
 * White footer dock: radius 24, 2px #C3D5EE border, 4px bottom lip, max width 340.
 */
export class Panel extends Container {
  public readonly box: ChunkyBox;

  constructor(options: PanelOptions) {
    super();
    const w = Math.min(340, options.width ?? 340);
    this.box = new ChunkyBox({
      width: w,
      height: options.height,
      radius: RADII.xl,
      fillColor: COLORS.surfaceLowest.num,
      borderColor: COLORS.tileBorder.num,
      borderWidth: 2,
      lipHeight: 4,
    });
    this.addChild(this.box);
  }

  public setHeight(height: number): void {
    this.box.setSize(this.box.width, height);
  }
}
