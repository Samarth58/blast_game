import { Container, Text } from 'pixi.js';
import { LossReason } from '../core/types';
import { AnimationManager } from './AnimationManager';
import { StitchButton } from './ui/StitchButton';
import { StitchMascot } from './ui/StitchMascot';
import { StitchModal } from './ui/StitchModal';
import {
  STITCH_COLORS,
  createDisplayTextStyle,
  createLabelTextStyle,
} from './theme';

export interface DefeatOverlayOptions {
  levelId: number;
  reason: LossReason;
  score: number;
  remainingHearts?: number;
  fastMode?: boolean;
  onRetry: () => void;
  onGoToLevels: () => void;
}

/**
 * Screen 6: Level Failed matching Stitch `this_is_blast_level_failed`.
 * Features StitchModal ('LEVEL FAILED' + close X), sad crying mascot,
 * failure message card, and RETRY LEVEL (green) / HOME (blue) buttons.
 */
export class DefeatOverlay extends Container {
  private modal: StitchModal;
  private animManager: AnimationManager;
  private mascot: StitchMascot;
  private elapsedSeconds = 0;
  private fastMode: boolean;

  constructor(options: DefeatOverlayOptions) {
    super();

    this.animManager = new AnimationManager();
    this.fastMode = options.fastMode ?? this.animManager.isFastMode();
    this.animManager.setFastMode(this.fastMode);

    this.modal = new StitchModal({
      title: 'LEVEL FAILED',
      width: 420,
      height: 492,
      showCloseButton: true,
      animManager: this.animManager,
      onClose: () => options.onGoToLevels(),
    });

    // Expose backdrop and modalCard as direct children (children.length === 2)
    this.addChild(this.modal.backdropGfx);
    this.addChild(this.modal.modalCard);

    const content = this.modal.contentContainer;
    const innerW = 360;

    // 1. Sad Mascot
    this.mascot = new StitchMascot({ mood: 'sad', scale: 0.94 });
    this.mascot.y = -112;
    content.addChild(this.mascot);

    // 2. Failure Message (flat on modal surface)
    const msgY = -28;

    const noHearts = options.remainingHearts === 0;
    const isSlotJam = options.reason === 'SLOT_JAM';
    const headline = noHearts
      ? 'No Hearts Left'
      : isSlotJam
        ? 'Out of shooter slots!'
        : 'Out of ammo!';
    const detail = noHearts
      ? `Level ${options.levelId} · Return home while hearts refill.`
      : isSlotJam
        ? `Level ${options.levelId} · Clear more cubes before slots fill up.`
        : `Level ${options.levelId} · Watch your remaining ammo carefully.`;

    const headlineTxt = new Text({
      text: headline,
      style: createDisplayTextStyle({ fontSize: 26, fill: STITCH_COLORS.white }),
    });
    headlineTxt.anchor.set(0.5);
    headlineTxt.y = msgY + 26;
    content.addChild(headlineTxt);

    const detailTxt = new Text({
      text: detail,
      style: createLabelTextStyle({
        fontSize: 13,
        fill: STITCH_COLORS.frameLight,
        wordWrapWidth: innerW - 28,
      }),
    });
    detailTxt.anchor.set(0.5);
    detailTxt.y = msgY + 56;
    content.addChild(detailTxt);

    // 3. Action Buttons: RETRY LEVEL (green) + HOME (blue)
    const retryBtn = new StitchButton({
      width: innerW,
      height: 58,
      label: noHearts ? 'NO HEARTS LEFT' : 'RETRY LEVEL',
      variant: noHearts ? 'amber' : 'green',
      icon: noHearts ? 'none' : 'replay',
      fontSize: 25,
      animManager: this.animManager,
      onClick: () => {
        if (!noHearts) options.onRetry();
      },
    });
    retryBtn.y = 104;
    if (noHearts) retryBtn.alpha = 0.72;
    content.addChild(retryBtn);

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
    homeBtn.y = 174;
    content.addChild(homeBtn);
  }

  public skipIntro(): void {
    this.animManager.clear();
    this.modal.backdropGfx.alpha = 1;
    this.modal.modalCard.alpha = 1;
    this.modal.modalCard.scale.set(1);
  }

  public update(deltaSeconds: number): void {
    this.elapsedSeconds += deltaSeconds;
    this.animManager.update(deltaSeconds);

    if (!this.fastMode && this.mascot) {
      this.mascot.y = -112 + Math.sin(this.elapsedSeconds * 1.8) * 2;
    }
  }

  public override destroy(options?: any): void {
    this.animManager.clear();
    super.destroy(options);
  }
}
