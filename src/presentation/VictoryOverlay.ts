import { Container, Graphics, Text } from 'pixi.js';
import { AnimationManager } from './AnimationManager';
import { StitchButton } from './ui/StitchButton';
import { StitchMascot } from './ui/StitchMascot';
import { StitchModal } from './ui/StitchModal';
import {
  STITCH_COLORS,
  createDisplayTextStyle,
  createLabelTextStyle,
} from './theme';

export interface VictoryOverlayOptions {
  levelId: number;
  score: number;
  bestScore: number;
  stars: number;
  isNewHigh: boolean;
  coinsAwarded: number;
  coinBalance: number;
  hasNextLevel: boolean;
  fastMode?: boolean;
  onNextLevel: () => void;
  onReplay: () => void;
  onGoToLevels: () => void;
}

/**
 * Screen 5: Level Complete matching Stitch `this_is_blast_level_complete`.
 * Features StitchModal ('LEVEL COMPLETE!'), confetti accents, 3 victory stars,
 * celebrating mascot, Coins + Score rewards box, and NEXT LEVEL / HOME buttons.
 */
export class VictoryOverlay extends Container {
  private modal: StitchModal;
  private animManager: AnimationManager;
  private mascot: StitchMascot;
  private elapsedSeconds = 0;
  private fastMode: boolean;

  constructor(options: VictoryOverlayOptions) {
    super();

    this.animManager = new AnimationManager();
    this.fastMode = options.fastMode ?? this.animManager.isFastMode();
    this.animManager.setFastMode(this.fastMode);

    this.modal = new StitchModal({
      title: 'LEVEL COMPLETE!',
      width: 420,
      height: 540,
      showCloseButton: false,
      animManager: this.animManager,
    });

    // Expose backdrop and modalCard as direct children (children.length === 2)
    this.addChild(this.modal.backdropGfx);
    this.addChild(this.modal.modalCard);

    const content = this.modal.contentContainer;
    const innerW = 360;

    // 1. Confetti Accents above modal
    const confetti = new Graphics();
    confetti.roundRect(-165, -310, 14, 14, 3);
    confetti.fill({ color: STITCH_COLORS.cubeYellow });
    confetti.circle(-65, -304, 6);
    confetti.fill({ color: STITCH_COLORS.cubeBlueLight });
    confetti.roundRect(55, -310, 14, 14, 3);
    confetti.fill({ color: STITCH_COLORS.hudHeart });
    confetti.circle(155, -304, 6);
    confetti.fill({ color: STITCH_COLORS.cubeYellow });
    content.addChild(confetti);

    // 1b. Flying coins burst toward top-right HUD coin target (0.8s duration)
    if (options.coinsAwarded > 0 && !this.fastMode) {
      const coinCount = Math.min(6, Math.max(3, Math.ceil(options.coinsAwarded / 10)));
      for (let i = 0; i < coinCount; i++) {
        const coin = new Graphics();
        coin.circle(0, 0, 9);
        coin.fill({ color: STITCH_COLORS.cubeYellow });
        coin.stroke({ width: 2, color: STITCH_COLORS.cubeYellowShadow });
        coin.x = (i - (coinCount - 1) / 2) * 18;
        coin.y = 40;
        coin.alpha = 0;
        content.addChild(coin);

        const startX = coin.x;
        const startY = coin.y;
        const targetX = 160;
        const targetY = -360;
        const delay = 0.45 + i * 0.06;
        const totalDur = delay + 0.8;
        this.animManager.addTween(
          totalDur,
          (progress) => {
            const elapsed = progress * totalDur;
            if (elapsed < delay) return;
            const t = Math.min(1, (elapsed - delay) / 0.8);
            const eased = AnimationManager.easeOut(t);
            coin.alpha = t < 0.85 ? 1 : (1 - t) / 0.15;
            coin.x = startX + (targetX - startX) * eased;
            coin.y = startY + (targetY - startY) * eased - Math.sin(t * Math.PI) * 32;
            const s = 1 - 0.35 * eased;
            coin.scale.set(s, s);
          },
          () => {
            coin.visible = false;
          },
          coin
        );
      }
    }

    // 2. 3 Victory Stars (arched trio)
    const starDefs = [
      { x: -64, y: -190, scale: 0.95, idx: 0 },
      { x: 0, y: -202, scale: 1.22, idx: 1 },
      { x: 64, y: -190, scale: 0.95, idx: 2 },
    ];

    starDefs.forEach((cfg) => {
      const earned = cfg.idx < options.stars;
      const star = new Graphics();
      drawVictoryStar(
        star,
        0,
        0,
        24,
        earned ? STITCH_COLORS.cubeYellow : STITCH_COLORS.frameDeep,
        earned ? STITCH_COLORS.cubeYellowShadow : STITCH_COLORS.nodeLockedLip
      );
      star.x = cfg.x;
      star.y = cfg.y;
      star.scale.set(cfg.scale);
      content.addChild(star);

      if (earned && !this.fastMode) {
        star.alpha = 0;
        star.scale.set(cfg.scale * 0.9);
        const delay = [0.12, 0.22, 0.3][cfg.idx] ?? 0.22;
        this.animManager.addTween(
          0.22,
          (raw) => {
            const p = Math.max(0, (raw * (delay + 0.22) - delay) / 0.22);
            if (p <= 0) return;
            const e = AnimationManager.easeOutBack(Math.min(1, p));
            star.alpha = Math.min(1, p * 2);
            star.scale.set(cfg.scale * (0.9 + 0.1 * e));
          },
          () => {
            star.alpha = 1;
            star.scale.set(cfg.scale);
          },
          star
        );
      }
    });

    // 3. Happy Mascot Celebration
    this.mascot = new StitchMascot({ mood: 'happy', scale: 0.88 });
    this.mascot.y = -88;
    content.addChild(this.mascot);

    // 4. Rewards Summary (COINS | SCORE, flat on modal surface with vertical divider)
    const boxY = -12;
    const boxH = 88;
    const divider = new Graphics();
    divider.moveTo(0, boxY + 18);
    divider.lineTo(0, boxY + boxH - 18);
    divider.stroke({ width: 1.5, color: STITCH_COLORS.frameLight, alpha: 0.3 });
    content.addChild(divider);

    // Left Column: COINS
    const coinsLabel = new Text({
      text: 'COINS',
      style: createLabelTextStyle({ fontSize: 12, fill: STITCH_COLORS.frameLight }),
    });
    coinsLabel.anchor.set(0.5);
    coinsLabel.x = -innerW / 4;
    coinsLabel.y = boxY + 22;
    content.addChild(coinsLabel);

    const coinDot = new Graphics();
    coinDot.circle(-innerW / 4 - 30, boxY + 54, 12);
    coinDot.fill({ color: STITCH_COLORS.cubeYellow });
    content.addChild(coinDot);

    const coinsVal = new Text({
      text: `+${options.coinsAwarded}`,
      style: createDisplayTextStyle({ fontSize: 28, fill: STITCH_COLORS.white }),
    });
    coinsVal.anchor.set(0, 0.5);
    coinsVal.x = -innerW / 4 - 12;
    coinsVal.y = boxY + 54;
    content.addChild(coinsVal);

    // Right Column: SCORE
    const scoreLabel = new Text({
      text: 'SCORE',
      style: createLabelTextStyle({ fontSize: 12, fill: STITCH_COLORS.frameLight }),
    });
    scoreLabel.anchor.set(0.5);
    scoreLabel.x = innerW / 4;
    scoreLabel.y = boxY + 22;
    content.addChild(scoreLabel);

    const scoreVal = new Text({
      text: options.score.toLocaleString(),
      style: createDisplayTextStyle({ fontSize: 28, fill: STITCH_COLORS.white }),
    });
    scoreVal.anchor.set(0.5);
    scoreVal.x = innerW / 4;
    scoreVal.y = boxY + 54;
    content.addChild(scoreVal);

    // 5. Action Buttons: NEXT LEVEL (green) + HOME (blue)
    const primaryBtn = new StitchButton({
      width: innerW,
      height: 58,
      label: options.hasNextLevel ? 'NEXT LEVEL' : 'PLAY AGAIN',
      variant: 'green',
      icon: options.hasNextLevel ? 'arrow_forward' : 'replay',
      iconPosition: 'right',
      fontSize: 26,
      animManager: this.animManager,
      onClick: () => {
        if (options.hasNextLevel) {
          options.onNextLevel();
        } else {
          options.onReplay();
        }
      },
    });
    primaryBtn.y = 128;
    content.addChild(primaryBtn);

    const homeBtn = new StitchButton({
      width: innerW,
      height: 52,
      label: 'HOME',
      variant: 'blue',
      icon: 'home',
      fontSize: 17,
      useLabelFont: true,
      animManager: this.animManager,
      onClick: () => options.onGoToLevels(),
    });
    homeBtn.y = 198;
    content.addChild(homeBtn);
  }

  public skipIntro(): void {
    this.animManager.clear();
    this.modal.backdropGfx.alpha = 1;
    this.modal.modalCard.alpha = 1;
    this.modal.modalCard.scale.set(1);
    for (const child of this.modal.contentContainer.children) {
      child.alpha = 1;
    }
  }

  public update(deltaSeconds: number): void {
    this.elapsedSeconds += deltaSeconds;
    this.animManager.update(deltaSeconds);

    if (!this.fastMode && this.mascot) {
      this.mascot.y = -88 + Math.sin(this.elapsedSeconds * 3.5) * 3;
    }
  }

  public override destroy(options?: any): void {
    this.animManager.clear();
    super.destroy(options);
  }
}

function drawVictoryStar(
  g: Graphics,
  cx: number,
  cy: number,
  r: number,
  fill: number,
  shadow: number
): void {
  const inner = r * 0.48;
  const ptsShadow: number[] = [];
  const pts: number[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const rad = i % 2 === 0 ? r : inner;
    ptsShadow.push(cx + Math.cos(angle) * rad, cy + 3 + Math.sin(angle) * rad);
    pts.push(cx + Math.cos(angle) * rad, cy + Math.sin(angle) * rad);
  }
  g.poly(ptsShadow);
  g.fill({ color: shadow });
  g.poly(pts);
  g.fill({ color: fill });
}
