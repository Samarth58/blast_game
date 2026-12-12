import { Container, FillGradient, Graphics, Text, Texture } from 'pixi.js';
import pkg from '../../../package.json';
import { AnimationManager } from '../../presentation/AnimationManager';
import { ChunkyBox } from '../kit/ChunkyBox';
import { ProgressBar } from '../kit/ProgressBar';
import { COLORS, getCrispTextResolution, LOGICAL_SIZE, RADII, SPACING, TYPE_SCALE } from '../theme';
import { ScreenBase } from './ScreenBase';

export interface LoadingScreenData {
  progress?: number;
  version?: string;
}

export class LoadingScreen extends ScreenBase<LoadingScreenData> {
  private readonly animManager: AnimationManager;
  private readonly progressBar: ProgressBar;
  private readonly versionText: Text;
  private targetProgress = 0;
  private displayedProgress = 0;

  constructor(animManager: AnimationManager, bgTexture?: Texture) {
    super(bgTexture);
    this.animManager = animManager;

    // Top: Stacked 3D Arcade Logo ("SAND CLEAR"), max 260 wide, pt 32
    const logo = this.buildLogo();
    logo.position.set(LOGICAL_SIZE.width / 2, SPACING['2xl'] + 58);
    this.header.addChild(logo);

    // Bottom: pb 32, gap 8, centered
    const bottomStack = new Container();

    // "LOADING..." pill
    const loadingText = new Text({
      text: 'LOADING...',
      style: {
        fontFamily: TYPE_SCALE.headlineMd.fontFamily,
        fontSize: TYPE_SCALE.headlineMd.fontSize,
        fill: COLORS.inverseOnSurface.num,
        letterSpacing: 1.5,
      },
      resolution: getCrispTextResolution(),
    });
    loadingText.anchor.set(0.5);

    const loadingPillW = Math.ceil(loadingText.width) + SPACING.md * 2;
    const loadingPillH = 36;
    const loadingPill = new ChunkyBox({
      width: loadingPillW,
      height: loadingPillH,
      radius: RADII.full,
      fillColor: COLORS.inverseSurface.num,
      borderColor: COLORS.surfaceLowest.num,
      borderWidth: 2,
      lipHeight: 0,
    });
    loadingText.position.set(loadingPillW / 2, loadingPillH / 2);
    loadingPill.faceContainer.addChild(loadingText);
    loadingPill.position.set(-loadingPillW / 2, 0);

    // ProgressBar
    this.progressBar = new ProgressBar();
    this.progressBar.position.set(-ProgressBar.BAR_WIDTH / 2, loadingPillH + SPACING.sm);

    // Version pill
    const versionStr = `v${pkg.version}`;
    this.versionText = new Text({
      text: versionStr,
      style: {
        fontFamily: TYPE_SCALE.monoSm.fontFamily,
        fontSize: TYPE_SCALE.monoSm.fontSize,
        fontWeight: TYPE_SCALE.monoSm.fontWeight,
        fill: COLORS.onSurface.num,
      },
      resolution: getCrispTextResolution(),
    });
    this.versionText.anchor.set(0.5);

    const verPillW = Math.ceil(this.versionText.width) + SPACING.sm * 2;
    const verPillH = 24;
    const verPill = new ChunkyBox({
      width: verPillW,
      height: verPillH,
      radius: RADII.full,
      fillColor: COLORS.surfaceLowest.num,
      borderColor: COLORS.tileBorder.num,
      borderWidth: 1,
      lipHeight: 0,
    });
    this.versionText.position.set(verPillW / 2, verPillH / 2);
    verPill.faceContainer.addChild(this.versionText);
    verPill.position.set(-verPillW / 2, loadingPillH + SPACING.sm + ProgressBar.BAR_HEIGHT + SPACING.sm);

    bottomStack.addChild(loadingPill, this.progressBar, verPill);
    const totalFooterH = loadingPillH + SPACING.sm + ProgressBar.BAR_HEIGHT + SPACING.sm + verPillH;
    bottomStack.position.set(LOGICAL_SIZE.width / 2, LOGICAL_SIZE.height - SPACING['2xl'] - totalFooterH);
    this.footer.addChild(bottomStack);
  }

  private buildLogo(): Container {
    const logo = new Container();
    const res = getCrispTextResolution();

    // Sand-splash plaque (260x116 centered)
    const plaque = new Graphics();
    const sandGrad = new FillGradient({
      type: 'linear',
      start: { x: 0, y: 0 },
      end: { x: 0, y: 1 },
      colorStops: [
        { offset: 0, color: COLORS.logoSandTop.num },
        { offset: 1, color: COLORS.logoSandBottom.num },
      ],
    });
    plaque
      .moveTo(-116, -20)
      .quadraticCurveTo(-92, -46, -36, -38)
      .quadraticCurveTo(4, -52, 56, -36)
      .quadraticCurveTo(106, -40, 116, -4)
      .quadraticCurveTo(126, 38, 92, 50)
      .quadraticCurveTo(4, 62, -84, 48)
      .quadraticCurveTo(-124, 36, -116, -20)
      .closePath()
      .fill(sandGrad)
      .stroke({ color: COLORS.logoSandStroke.num, width: 4, join: 'round' });

    // Decorative Starfish
    const star = new Graphics();
    star
      .star(0, -42, 5, 16, 7, 0)
      .fill(COLORS.logoStarfish.num)
      .stroke({ color: COLORS.logoSandStroke.num, width: 2 });

    const yellowGrad = new FillGradient({
      type: 'linear',
      start: { x: 0, y: 0 },
      end: { x: 0, y: 1 },
      colorStops: [
        { offset: 0, color: COLORS.logoYellowTop.num },
        { offset: 0.45, color: COLORS.logoYellowMid.num },
        { offset: 1, color: COLORS.logoYellowBot.num },
      ],
    });

    const cyanGrad = new FillGradient({
      type: 'linear',
      start: { x: 0, y: 0 },
      end: { x: 0, y: 1 },
      colorStops: [
        { offset: 0, color: COLORS.logoCyanTop.num },
        { offset: 0.45, color: COLORS.logoCyanMid.num },
        { offset: 1, color: COLORS.logoCyanBot.num },
      ],
    });

    const sandShadow = new Text({
      text: 'SAND',
      style: {
        fontFamily: 'Boogaloo',
        fontSize: 52,
        letterSpacing: 2,
        fill: COLORS.logoYellowStroke.num,
        stroke: { color: COLORS.logoYellowStroke.num, width: 9, join: 'round' },
      },
      resolution: res,
    });
    sandShadow.anchor.set(0.5);
    sandShadow.position.set(0, -10);

    const sandText = new Text({
      text: 'SAND',
      style: {
        fontFamily: 'Boogaloo',
        fontSize: 52,
        letterSpacing: 2,
        fill: yellowGrad,
        stroke: { color: COLORS.logoYellowStroke.num, width: 5, join: 'round' },
      },
      resolution: res,
    });
    sandText.anchor.set(0.5);
    sandText.position.set(0, -13);

    const clearShadow = new Text({
      text: 'CLEAR',
      style: {
        fontFamily: 'Boogaloo',
        fontSize: 44,
        letterSpacing: 2,
        fill: COLORS.logoCyanStroke.num,
        stroke: { color: COLORS.logoCyanStroke.num, width: 9, join: 'round' },
      },
      resolution: res,
    });
    clearShadow.anchor.set(0.5);
    clearShadow.position.set(0, 32);

    const clearText = new Text({
      text: 'CLEAR',
      style: {
        fontFamily: 'Boogaloo',
        fontSize: 44,
        letterSpacing: 2,
        fill: cyanGrad,
        stroke: { color: COLORS.logoCyanStroke.num, width: 5, join: 'round' },
      },
      resolution: res,
    });
    clearText.anchor.set(0.5);
    clearText.position.set(0, 29);

    logo.addChild(plaque, star, sandShadow, sandText, clearShadow, clearText);
    return logo;
  }

  public show(data: LoadingScreenData): void {
    this.visible = true;
    this.alpha = 1;
    this.scale.set(1);
    if (data.version) {
      this.versionText.text = data.version;
    }
    this.setProgress(data.progress ?? 0);
  }

  public setProgress(progress: number): void {
    this.targetProgress = Math.max(0, Math.min(1, progress));
    const start = this.displayedProgress;
    const target = this.targetProgress;

    if (this.animManager.isFastMode()) {
      this.displayedProgress = target;
      this.progressBar.setProgress(target);
      return;
    }

    this.animManager.addTween(
      0.18,
      (t: number) => {
        const eased = AnimationManager.easeOut(t);
        this.displayedProgress = start + (target - start) * eased;
        this.progressBar.setProgress(this.displayedProgress);
      },
      undefined
    );
  }

  public playExit(onComplete: () => void): void {
    if (this.animManager.isFastMode()) {
      this.hide();
      onComplete();
      return;
    }
    this.animManager.addTween(
      0.22,
      (t: number) => {
        const eased = AnimationManager.easeOut(t);
        this.alpha = 1 - eased;
      },
      () => {
        this.hide();
        onComplete();
      }
    );
  }
}
