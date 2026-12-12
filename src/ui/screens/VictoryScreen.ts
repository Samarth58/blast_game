import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { AnimationManager } from '../../presentation/AnimationManager';
import { ParticleSystem } from '../../presentation/ParticleSystem';
import { ChunkyBox } from '../kit/ChunkyBox';
import { IconButton } from '../kit/IconButton';
import { createUiIcon } from '../kit/IconLoader';
import { Panel } from '../kit/Panel';
import { Plaque } from '../kit/Plaque';
import { PrimaryButton } from '../kit/PrimaryButton';
import { StatPill } from '../kit/StatPill';
import {
  COLORS,
  getCrispTextResolution,
  LOGICAL_SIZE,
  MOTION,
  RADII,
  SPACING,
  TYPE_SCALE,
} from '../theme';
import { ScreenBase } from './ScreenBase';

export interface VictoryScreenData {
  level: number;
  stars: number; // 0..3
  coinsEarned: number;
  clearPercent: number;
  hearts: number;
  maxHearts?: number;
  coins: number;
}

export interface VictoryScreenCallbacks {
  onNext: () => void;
  onReplay: () => void;
  onHome: () => void;
  onSettings: () => void;
}

export class VictoryScreen extends ScreenBase<VictoryScreenData> {
  private readonly animManager: AnimationManager;
  private readonly particles: ParticleSystem;
  private readonly callbacks: VictoryScreenCallbacks;

  private readonly settingsBtn: IconButton;
  private readonly heartPill: StatPill;
  private readonly coinPill: StatPill;
  private readonly starPill: ChunkyBox;
  private readonly starSprites: Sprite[] = [];
  private readonly plaque: Plaque;

  private readonly dockContainer: Container;
  private readonly coinChipText: Text;
  private readonly checkChipText: Text;
  private readonly nextBtn: PrimaryButton;
  private readonly replayBtn: IconButton;
  private readonly homeBtn: IconButton;

  private currentData: VictoryScreenData | null = null;
  private isAnimating = false;
  private readonly dockRestY: number;
  private readonly plaqueRestY: number;

  constructor(
    animManager: AnimationManager,
    particles: ParticleSystem,
    callbacks: VictoryScreenCallbacks,
    bgTexture?: Texture
  ) {
    super(bgTexture);
    this.animManager = animManager;
    this.particles = particles;
    this.callbacks = callbacks;

    // Header top row: px 16, pt 16
    this.settingsBtn = new IconButton({
      icon: 'settings',
      variant: 'round40',
      animManager,
      onTap: () => this.callbacks.onSettings(),
    });
    this.settingsBtn.position.set(SPACING.lg, SPACING.lg);

    this.heartPill = new StatPill({ variant: 'heart', value: 'FULL' });
    this.coinPill = new StatPill({ variant: 'coin', value: '1050' });
    this.header.addChild(this.settingsBtn, this.heartPill, this.coinPill);

    // 3-Star Pill
    const starPillW = 132;
    const starPillH = 44;
    this.starPill = new ChunkyBox({
      width: starPillW,
      height: starPillH,
      radius: RADII.full,
      fillColor: COLORS.inverseSurface.num,
      borderColor: COLORS.goldCoin.num,
      borderWidth: 2,
      lipHeight: 0,
    });
    this.starPill.position.set((LOGICAL_SIZE.width - starPillW) / 2, SPACING.lg + 40 + SPACING.md);

    const starSizes = [24, 36, 24];
    const starXs = [30, starPillW / 2, starPillW - 30];
    for (let i = 0; i < 3; i++) {
      const s = createUiIcon('star', starSizes[i], COLORS.goldCoin.num);
      s.position.set(starXs[i], starPillH / 2);
      this.starSprites.push(s);
      this.starPill.faceContainer.addChild(s);
    }

    // Gold Plaque
    this.plaque = new Plaque({ text: 'LEVEL 8 COMPLETE!', variant: 'gold' });
    this.plaqueRestY = this.starPill.y + starPillH + SPACING.xs;
    this.plaque.position.set((LOGICAL_SIZE.width - this.plaque.width) / 2, this.plaqueRestY);

    this.header.addChild(this.starPill, this.plaque);

    // Footer Dock: max-w 340, p-md (12), gap-md (12)
    const dockW = 340;
    const dockH = 136;
    this.dockContainer = new Container();
    this.dockRestY = LOGICAL_SIZE.height - SPACING.xl - dockH - 4;
    this.dockContainer.position.set((LOGICAL_SIZE.width - dockW) / 2, this.dockRestY);

    const panel = new Panel({ width: dockW, height: dockH });
    this.dockContainer.addChild(panel);

    const innerW = dockW - SPACING.md * 2;
    const chipW = (innerW - SPACING.sm) / 2;
    const chipH = 44;

    // Coin chip
    const coinChip = this.createRewardChip(chipW, chipH, 'toll', COLORS.goldCoin.num, COLORS.goldCoinDeep.num, COLORS.onWarning.num, '+50');
    coinChip.chip.position.set(SPACING.md, SPACING.md);
    this.coinChipText = coinChip.text;

    // Check chip
    const checkChip = this.createRewardChip(chipW, chipH, 'check', COLORS.actionGreen.num, COLORS.actionGreenDeep.num, COLORS.onTertiary.num, '100%');
    checkChip.chip.position.set(SPACING.md + chipW + SPACING.sm, SPACING.md);
    this.checkChipText = checkChip.text;

    // Action row
    const actionY = SPACING.md + chipH + SPACING.md;
    const iconBtnSize = 48;
    const nextBtnW = innerW - iconBtnSize * 2 - SPACING.sm * 2;

    this.nextBtn = new PrimaryButton({
      label: 'Next Level 9',
      icon: 'play_arrow',
      width: nextBtnW,
      height: iconBtnSize,
      animManager,
      onTap: () => this.callbacks.onNext(),
    });
    this.nextBtn.position.set(SPACING.md, actionY);

    this.replayBtn = new IconButton({
      icon: 'refresh',
      variant: 'xl48',
      animManager,
      onTap: () => this.callbacks.onReplay(),
    });
    this.replayBtn.position.set(SPACING.md + nextBtnW + SPACING.sm, actionY);

    this.homeBtn = new IconButton({
      icon: 'home',
      variant: 'xl48',
      animManager,
      onTap: () => this.callbacks.onHome(),
    });
    this.homeBtn.position.set(SPACING.md + nextBtnW + SPACING.sm + iconBtnSize + SPACING.sm, actionY);

    this.dockContainer.addChild(coinChip.chip, checkChip.chip, this.nextBtn, this.replayBtn, this.homeBtn);
    this.footer.addChild(this.dockContainer);
    this.addChild(this.particles);

    // Tap anywhere on screen to skip intro flourish
    this.eventMode = 'static';
    this.on('pointerdown', () => {
      if (this.isAnimating) {
        this.skipAnimation();
      }
    });
  }

  private createRewardChip(
    w: number,
    h: number,
    icon: 'toll' | 'check',
    circleColor: number,
    circleBorder: number,
    iconTint: number,
    initialText: string
  ): { chip: Container; text: Text } {
    const chip = new Container();
    const bg = new Graphics();
    bg.roundRect(0, 0, w, h, RADII.md)
      .fill(COLORS.surfaceLow.num)
      .stroke({ color: COLORS.tileBorder.num, width: 2 });

    const circle = new Graphics();
    circle.circle(0, 0, 10).fill(circleColor).stroke({ color: circleBorder, width: 1 });
    const iconSprite = createUiIcon(icon, 12, iconTint);

    const text = new Text({
      text: initialText,
      style: {
        fontFamily: TYPE_SCALE.monoMd.fontFamily,
        fontSize: TYPE_SCALE.monoMd.fontSize,
        fontWeight: TYPE_SCALE.monoMd.fontWeight,
        fill: COLORS.onSurface.num,
      },
      resolution: getCrispTextResolution(),
    });
    text.anchor.set(0, 0.5);

    const totalW = 20 + SPACING.xs + text.width;
    const startX = (w - totalW) / 2;
    circle.position.set(startX + 10, h / 2);
    iconSprite.position.set(startX + 10, h / 2);
    text.position.set(startX + 20 + SPACING.xs, h / 2);

    chip.addChild(bg, circle, iconSprite, text);
    return { chip, text };
  }

  private layoutHeaderPills(): void {
    const rightEdge = LOGICAL_SIZE.width - SPACING.lg;
    this.coinPill.position.set(rightEdge - this.coinPill.width, SPACING.lg + 6);
    this.heartPill.position.set(this.coinPill.x - SPACING.sm - this.heartPill.width, SPACING.lg + 6);
  }

  public show(data: VictoryScreenData): void {
    this.currentData = data;
    this.visible = true;
    this.alpha = 1;

    const maxHearts = data.maxHearts ?? 5;
    this.heartPill.setValue(data.hearts >= maxHearts ? 'FULL' : String(data.hearts));
    this.coinPill.setValue(String(Math.max(0, data.coins - data.coinsEarned)));
    this.layoutHeaderPills();

    this.plaque.setText(`LEVEL ${data.level} COMPLETE!`);
    this.plaque.x = (LOGICAL_SIZE.width - this.plaque.width) / 2;

    this.checkChipText.text = `${Math.round(data.clearPercent)}%`;
    this.nextBtn.setLabel(`Next Level ${data.level + 1}`);

    const earnedStars = Math.max(0, Math.min(3, data.stars));
    for (let i = 0; i < 3; i++) {
      const s = this.starSprites[i];
      const earned = i < earnedStars;
      s.alpha = earned ? 1 : 0.28;
      s.tint = earned ? COLORS.goldCoin.num : COLORS.conveyorTrack.num;
    }

    if (this.animManager.isFastMode()) {
      this.skipAnimation();
      return;
    }

    this.playChoreography(data, earnedStars);
  }

  private playChoreography(data: VictoryScreenData, earnedStars: number): void {
    this.isAnimating = true;

    // 1. Plaque drop-in with slight overshoot
    this.plaque.y = this.plaqueRestY - 28;
    this.plaque.alpha = 0;
    this.animManager.addTween(
      0.28,
      (t: number) => {
        const eased = AnimationManager.cubicBezier(0.2, 1.18, 0.35, 1, t);
        this.plaque.y = this.plaqueRestY - 28 * (1 - eased);
        this.plaque.alpha = Math.min(1, t * 2);
      },
      undefined
    );

    // 2. Dock slide-up (300ms sand-pour)
    this.dockContainer.y = this.dockRestY + 60;
    this.dockContainer.alpha = 0;
    this.animManager.addTween(
      MOTION.sandPourSec,
      (t: number) => {
        const eased = AnimationManager.easeOut(t);
        this.dockContainer.y = this.dockRestY + 60 * (1 - eased);
        this.dockContainer.alpha = eased;
      },
      undefined
    );

    // 3. Stars pop sequentially
    for (let i = 0; i < earnedStars; i++) {
      const s = this.starSprites[i];
      const baseScale = s.scale.x;
      s.scale.set(0);
      const delay = 0.15 + i * 0.18;
      this.animManager.addTween(
        delay + 0.24,
        (t: number) => {
          const total = delay + 0.24;
          const elapsed = t * total;
          if (elapsed < delay) return;
          const localT = (elapsed - delay) / 0.24;
          const pop = AnimationManager.cubicBezier(0.2, 1.25, 0.35, 1, localT);
          s.scale.set(baseScale * pop);
        },
        () => {
          s.scale.set(baseScale);
          const worldX = this.starPill.x + s.x;
          const worldY = this.starPill.y + s.y;
          this.particles.spawnCubeExplosion(worldX, worldY, 'yellow');
        }
      );
    }

    // 4. Coin chip count-up + coin pill tick-up
    const startCoins = Math.max(0, data.coins - data.coinsEarned);
    this.coinChipText.text = '+0';
    this.animManager.addTween(
      0.55,
      (t: number) => {
        const eased = AnimationManager.easeOut(t);
        const curEarned = Math.round(data.coinsEarned * eased);
        this.coinChipText.text = `+${curEarned}`;
        this.coinPill.setValue(String(startCoins + curEarned));
        this.layoutHeaderPills();
      },
      () => {
        this.isAnimating = false;
      }
    );
  }

  public skipAnimation(): void {
    if (!this.currentData) return;
    this.isAnimating = false;
    this.plaque.y = this.plaqueRestY;
    this.plaque.alpha = 1;
    this.dockContainer.y = this.dockRestY;
    this.dockContainer.alpha = 1;
    this.coinChipText.text = `+${this.currentData.coinsEarned}`;
    this.coinPill.setValue(String(this.currentData.coins));
    this.layoutHeaderPills();
    for (let i = 0; i < 3; i++) {
      const s = this.starSprites[i];
      const targetSize = i === 1 ? 36 : 24;
      s.width = targetSize;
      s.height = targetSize;
    }
  }
}
