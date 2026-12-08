import { Container, Graphics, Text } from 'pixi.js';
import { PRESENTATION_LAYOUT } from './theme';
import { StitchMascot } from './ui/StitchMascot';
import { STITCH_COLORS, createDisplayTextStyle } from './theme';

export interface LoadingSceneOptions {
  onComplete?: () => void;
  durationSeconds?: number;
}

/**
 * Screen 1: Loading Screen matching Stitch `this_is_blast_loading_screen`.
 * Warm radial golden-yellow backdrop, 3D cannon mascot face, outlined logo,
 * and smooth animated progress bar.
 */
export class LoadingScene extends Container {
  private mascot: StitchMascot;
  private fillGfx: Graphics;
  private trackW = 280;
  private trackH = 22;
  private progress = 0;
  private elapsed = 0;
  private duration: number;
  private completed = false;
  private onComplete?: (() => void) | undefined;

  constructor(options: LoadingSceneOptions = {}) {
    super();

    this.duration = options.durationSeconds ?? 0.85;
    this.onComplete = options.onComplete;

    const w = PRESENTATION_LAYOUT.logicalWidth;
    const h = PRESENTATION_LAYOUT.logicalHeight;
    const cx = w / 2;

    // 1. Radial Golden-Yellow Background (layered concentric glows)
    const bg = new Graphics();
    bg.rect(0, 0, w, h);
    bg.fill({ color: STITCH_COLORS.loadingDeep });
    bg.circle(cx, h * 0.45, 340);
    bg.fill({ color: STITCH_COLORS.loadingMid, alpha: 0.92 });
    bg.circle(cx, h * 0.45, 220);
    bg.fill({ color: STITCH_COLORS.loadingLight, alpha: 0.72 });
    this.addChild(bg);

    // 2. Top Logo: 3 mini colored cubes + "THIS IS BLAST!"
    const cubesRow = new Graphics();
    const cubeColors = [
      STITCH_COLORS.cubeBlueMid,
      STITCH_COLORS.hudHeart,
      STITCH_COLORS.cubeWhite,
    ];
    cubeColors.forEach((col, i) => {
      cubesRow.roundRect(cx - 32 + i * 24, 54, 18, 18, 4);
      cubesRow.fill({ color: col });
    });
    this.addChild(cubesRow);

    const titleShadow = new Text({
      text: 'THIS IS BLAST!',
      style: createDisplayTextStyle({
        fontSize: 54,
        fill: 0x8c3c00,
        strokeColor: 0x8c3c00,
        strokeWidth: 7,
        letterSpacing: 1,
      }),
    });
    titleShadow.anchor.set(0.5);
    titleShadow.x = cx;
    titleShadow.y = 116;
    titleShadow.alpha = 0.45;
    this.addChild(titleShadow);

    const titleText = new Text({
      text: 'THIS IS BLAST!',
      style: createDisplayTextStyle({
        fontSize: 54,
        fill: STITCH_COLORS.white,
        strokeColor: STITCH_COLORS.outlineDark,
        strokeWidth: 7,
        letterSpacing: 1,
      }),
    });
    titleText.anchor.set(0.5);
    titleText.x = cx;
    titleText.y = 110;
    this.addChild(titleText);

    // 3. Center Mascot Face Artwork
    this.mascot = new StitchMascot({ mood: 'loading', scale: 1.08 });
    this.mascot.x = cx;
    this.mascot.y = h * 0.47;
    this.addChild(this.mascot);

    // 4. Bottom "LOADING..." Label + Pill Progress Bar
    const loadingLabel = new Text({
      text: 'LOADING...',
      style: createDisplayTextStyle({
        fontSize: 30,
        fill: STITCH_COLORS.white,
        strokeColor: STITCH_COLORS.loadingStroke,
        strokeWidth: 5,
        letterSpacing: 1.5,
      }),
    });
    loadingLabel.anchor.set(0.5);
    loadingLabel.x = cx;
    loadingLabel.y = h - 122;
    this.addChild(loadingLabel);

    const barX = cx - this.trackW / 2;
    const barY = h - 94;

    const outerPill = new Graphics();
    outerPill.roundRect(barX - 5, barY - 3, this.trackW + 10, this.trackH + 12, 18);
    outerPill.fill({ color: 0xb45a00, alpha: 0.35 });
    outerPill.roundRect(barX - 5, barY - 5, this.trackW + 10, this.trackH + 10, 18);
    outerPill.fill({ color: STITCH_COLORS.white });
    outerPill.roundRect(barX, barY, this.trackW, this.trackH, 12);
    outerPill.fill({ color: STITCH_COLORS.loadingTrack });
    this.addChild(outerPill);

    this.fillGfx = new Graphics();
    this.fillGfx.x = barX;
    this.fillGfx.y = barY;
    this.addChild(this.fillGfx);
    this.setProgress(0.12);
  }

  public setProgress(value: number): void {
    this.progress = Math.max(0.08, Math.min(1, value));
    const fillW = Math.max(20, (this.trackW - 4) * this.progress);
    const fillH = this.trackH - 4;

    this.fillGfx.clear();
    this.fillGfx.roundRect(2, 2, fillW, fillH, fillH / 2);
    this.fillGfx.fill({ color: STITCH_COLORS.loadingMid });
    this.fillGfx.roundRect(2, 2, fillW, fillH * 0.55, fillH / 2);
    this.fillGfx.fill({ color: STITCH_COLORS.loadingLight });
  }

  public update(deltaSeconds: number): void {
    this.elapsed += deltaSeconds;
    this.mascot.y = PRESENTATION_LAYOUT.logicalHeight * 0.47 + Math.sin(this.elapsed * 3.2) * 4;

    if (!this.completed) {
      const t = Math.min(1, this.elapsed / this.duration);
      // Smooth ease-out fill
      const eased = 1 - Math.pow(1 - t, 3);
      this.setProgress(0.12 + 0.88 * eased);
      if (t >= 1) {
        this.completed = true;
        this.onComplete?.();
      }
    }
  }
}
