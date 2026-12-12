import { Container, Graphics, Text, Texture } from 'pixi.js';
import { AnimationManager } from '../../presentation/AnimationManager';
import { ChunkyBox } from '../kit/ChunkyBox';
import { IconButton } from '../kit/IconButton';
import { createUiIcon } from '../kit/IconLoader';
import { Panel } from '../kit/Panel';
import { Plaque } from '../kit/Plaque';
import { PrimaryButton } from '../kit/PrimaryButton';
import { SecondaryButton } from '../kit/SecondaryButton';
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

export interface LevelFailedScreenData {
  level: number;
  hearts: number;
  maxHearts?: number;
  coins: number;
  trackUsed: number;
  trackMax: number;
  reviveCost?: number;
  reviveSlots?: number;
}

export interface LevelFailedScreenCallbacks {
  onRevive: () => void;
  onReplay: () => void;
  onHome: () => void;
  onSettings: () => void;
}

export class LevelFailedScreen extends ScreenBase<LevelFailedScreenData> {
  private readonly animManager: AnimationManager;
  private readonly callbacks: LevelFailedScreenCallbacks;

  private readonly settingsBtn: IconButton;
  private readonly heartPill: StatPill;
  private readonly coinPill: StatPill;
  private readonly trackBadge: ChunkyBox;
  private readonly trackBadgeText: Text;
  private readonly plaque: Plaque;

  private readonly dockContainer: Container;
  private readonly reviveBtn: PrimaryButton;
  private readonly reviveCostText: Text;
  private readonly tryAgainBtn: SecondaryButton;
  private readonly homeBtn: IconButton;

  private readonly dockRestY: number;
  private readonly plaqueRestX: number;
  private currentData: LevelFailedScreenData | null = null;

  constructor(
    animManager: AnimationManager,
    callbacks: LevelFailedScreenCallbacks,
    bgTexture?: Texture
  ) {
    super(bgTexture);
    this.animManager = animManager;
    this.callbacks = callbacks;

    // Header top row
    this.settingsBtn = new IconButton({
      icon: 'settings',
      variant: 'round40',
      animManager,
      onTap: () => this.callbacks.onSettings(),
    });
    this.settingsBtn.position.set(SPACING.lg, SPACING.lg);

    this.heartPill = new StatPill({ variant: 'heart', value: '4' });
    this.coinPill = new StatPill({ variant: 'coin', value: '1000' });
    this.header.addChild(this.settingsBtn, this.heartPill, this.coinPill);

    // Track Full Badge
    this.trackBadgeText = new Text({
      text: '5/5 TRACK FULL',
      style: {
        fontFamily: TYPE_SCALE.monoSm.fontFamily,
        fontSize: TYPE_SCALE.monoSm.fontSize,
        fontWeight: TYPE_SCALE.monoSm.fontWeight,
        fill: COLORS.inverseOnSurface.num,
      },
      resolution: getCrispTextResolution(),
    });
    this.trackBadgeText.anchor.set(0, 0.5);

    const badgeH = 28;
    const badgeW = 14 + SPACING.xs + Math.ceil(this.trackBadgeText.width) + SPACING.md * 2;
    this.trackBadge = new ChunkyBox({
      width: badgeW,
      height: badgeH,
      radius: RADII.full,
      fillColor: COLORS.inverseSurface.num,
      borderColor: COLORS.heartRed.num,
      borderWidth: 2,
      lipHeight: 0,
    });
    this.trackBadge.position.set((LOGICAL_SIZE.width - badgeW) / 2, SPACING.lg + 40 + SPACING.md);

    const warnIcon = createUiIcon('warning', 14, COLORS.heartRed.num);
    warnIcon.position.set(SPACING.md + 7, badgeH / 2);
    this.trackBadgeText.position.set(SPACING.md + 14 + SPACING.xs, badgeH / 2);
    this.trackBadge.faceContainer.addChild(warnIcon, this.trackBadgeText);

    // Red Plaque
    this.plaque = new Plaque({ text: 'OUT OF SLOTS!', variant: 'red' });
    this.plaqueRestX = (LOGICAL_SIZE.width - this.plaque.width) / 2;
    this.plaque.position.set(this.plaqueRestX, this.trackBadge.y + badgeH + SPACING.xs);

    this.header.addChild(this.trackBadge, this.plaque);

    // Footer Dock
    const dockW = 340;
    const dockH = 168;
    this.dockContainer = new Container();
    this.dockRestY = LOGICAL_SIZE.height - SPACING.xl - dockH - 4;
    this.dockContainer.position.set((LOGICAL_SIZE.width - dockW) / 2, this.dockRestY);

    const panel = new Panel({ width: dockW, height: dockH });
    this.dockContainer.addChild(panel);

    const hintText = new Text({
      text: 'Clear 2 railway slots to keep mining!',
      style: {
        fontFamily: TYPE_SCALE.labelMd.fontFamily,
        fontSize: TYPE_SCALE.labelMd.fontSize,
        fill: COLORS.onSurface.num,
      },
      resolution: getCrispTextResolution(),
    });
    hintText.anchor.set(0.5, 0);
    hintText.position.set(dockW / 2, SPACING.md);

    const innerW = dockW - SPACING.md * 2;

    // Gold coin chip rightSlot for Revive button
    const costChip = new Container();
    this.reviveCostText = new Text({
      text: '100',
      style: {
        fontFamily: TYPE_SCALE.monoSm.fontFamily,
        fontSize: TYPE_SCALE.monoSm.fontSize,
        fontWeight: TYPE_SCALE.monoSm.fontWeight,
        fill: COLORS.onWarning.num,
      },
      resolution: getCrispTextResolution(),
    });
    this.reviveCostText.anchor.set(0, 0.5);
    const chipW = SPACING.sm * 2 + 12 + SPACING.xs + Math.ceil(this.reviveCostText.width);
    const chipH = 24;
    const chipBg = new Graphics();
    chipBg
      .roundRect(0, 0, chipW, chipH, RADII.full)
      .fill(COLORS.goldCoin.num)
      .stroke({ color: COLORS.goldCoinDeep.num, width: 1 });
    const chipIcon = createUiIcon('toll', 12, COLORS.onWarning.num);
    chipIcon.position.set(SPACING.sm + 6, chipH / 2);
    this.reviveCostText.position.set(SPACING.sm + 12 + SPACING.xs, chipH / 2);
    costChip.addChild(chipBg, chipIcon, this.reviveCostText);

    this.reviveBtn = new PrimaryButton({
      label: 'Add +2 Slots',
      icon: 'add_circle',
      width: innerW,
      height: 52,
      rightSlot: costChip,
      animManager,
      onTap: () => this.handleReviveTap(),
    });
    this.reviveBtn.position.set(SPACING.md, SPACING.md + 20 + SPACING.md);

    // Secondary row
    const secY = this.reviveBtn.y + 52 + SPACING.md;
    const homeSize = 48;
    const tryAgainW = innerW - homeSize - SPACING.sm;

    this.tryAgainBtn = new SecondaryButton({
      label: 'Try Again',
      icon: 'refresh',
      width: tryAgainW,
      height: homeSize,
      animManager,
      onTap: () => {
        if ((this.currentData?.hearts ?? 0) >= 1) {
          this.callbacks.onReplay();
        } else {
          this.shakeNode(this.tryAgainBtn);
        }
      },
    });
    this.tryAgainBtn.position.set(SPACING.md, secY);

    this.homeBtn = new IconButton({
      icon: 'home',
      variant: 'xl48',
      animManager,
      onTap: () => this.callbacks.onHome(),
    });
    this.homeBtn.position.set(SPACING.md + tryAgainW + SPACING.sm, secY);

    this.dockContainer.addChild(hintText, this.reviveBtn, this.tryAgainBtn, this.homeBtn);
    this.footer.addChild(this.dockContainer);
  }

  private handleReviveTap(): void {
    if (!this.currentData) return;
    const cost = this.currentData.reviveCost ?? 100;
    if (this.currentData.coins >= cost) {
      this.callbacks.onRevive();
    } else {
      this.shakeNode(this.reviveBtn);
    }
  }

  private shakeNode(node: Container): void {
    const baseX = node.x;
    if (this.animManager.isFastMode()) return;
    this.animManager.addTween(
      0.24,
      (t: number) => {
        node.x = baseX + Math.sin(t * Math.PI * 6) * 5 * (1 - t);
      },
      () => {
        node.x = baseX;
      }
    );
  }

  private layoutHeaderPills(): void {
    const rightEdge = LOGICAL_SIZE.width - SPACING.lg;
    this.coinPill.position.set(rightEdge - this.coinPill.width, SPACING.lg + 6);
    this.heartPill.position.set(this.coinPill.x - SPACING.sm - this.heartPill.width, SPACING.lg + 6);
  }

  public show(data: LevelFailedScreenData): void {
    this.currentData = data;
    this.visible = true;
    this.alpha = 1;

    const maxHearts = data.maxHearts ?? 5;
    this.heartPill.setValue(data.hearts >= maxHearts ? 'FULL' : String(data.hearts));
    this.coinPill.setValue(String(data.coins));
    this.layoutHeaderPills();

    this.trackBadgeText.text = `${data.trackUsed}/${data.trackMax} TRACK FULL`;
    const cost = data.reviveCost ?? 100;
    this.reviveCostText.text = String(cost);
    this.reviveBtn.setDisabled(data.coins < cost);
    this.tryAgainBtn.alpha = data.hearts >= 1 ? 1 : 0.5;

    if (this.animManager.isFastMode()) {
      this.plaque.x = this.plaqueRestX;
      this.dockContainer.y = this.dockRestY;
      this.dockContainer.alpha = 1;
      return;
    }

    // Plaque shake-in
    this.shakeNode(this.plaque);

    // Dock slide-up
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
  }
}
