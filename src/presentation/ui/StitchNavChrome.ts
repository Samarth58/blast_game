import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import { AnimationManager } from '../AnimationManager';
import { PRESENTATION_LAYOUT } from '../theme';
import { StitchIconCircle } from './StitchButton';
import {
  STITCH_COLORS,
  STITCH_MOTION,
  createDisplayTextStyle,
  createLabelTextStyle,
} from '../theme';

export function formatHeartCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface StitchTopHudOptions {
  mode: 'home' | 'levels';
  coins: number;
  hearts: number;
  maxHearts?: number;
  nextRegenMs?: number;
  animManager?: AnimationManager;
  onBack?: () => void;
  onSettings?: () => void;
  onAddCoins?: () => void;
  onAddHearts?: () => void;
}

/**
 * Reusable Top HUD Bar for Home & Level Selection screens:
 * [Avatar / Back Button] [Coins Pill] [Lives Pill] [Settings Gear]
 */
export class StitchTopHud extends Container {
  private coinsText: Text;
  private heartsText: Text;
  private heartsLabel: Text;

  constructor(options: StitchTopHudOptions) {
    super();

    const w = PRESENTATION_LAYOUT.logicalWidth;
    const padX = 16;
    const y = 44; // Top HUD y: 16..72 (center y = 44)

    // 1. Left slot: Player Avatar (52x52) or Back Button (48x48)
    if (options.mode === 'home') {
      const avatar = this.createPlayerAvatar();
      avatar.x = padX + 26;
      avatar.y = y;
      this.addChild(avatar);
    } else {
      const backBtn = new StitchIconCircle({
        diameter: 48,
        icon: 'arrow_back',
        ...(options.animManager !== undefined ? { animManager: options.animManager } : {}),
        ...(options.onBack !== undefined ? { onClick: options.onBack } : {}),
      });
      backBtn.x = padX + 24;
      backBtn.y = y;
      this.addChild(backBtn);
    }

    // 2. Coins Pill (w: 152, h: 42)
    const coinsPill = new Container();
    coinsPill.x = 84;
    coinsPill.y = y - 21;
    const coinsW = 152;
    const pillH = 42;

    const coinsBg = new Graphics();
    coinsBg.roundRect(0, 2, coinsW, pillH, 18);
    coinsBg.fill({ color: STITCH_COLORS.outlineDark, alpha: 0.16 });
    coinsBg.roundRect(0, 0, coinsW, pillH, 18);
    coinsBg.fill({ color: STITCH_COLORS.hudCream });
    coinsPill.addChild(coinsBg);

    // Yellow coin icon
    const coinIcon = new Graphics();
    coinIcon.circle(18, 18, 12);
    coinIcon.fill({ color: STITCH_COLORS.cubeYellow });
    coinIcon.circle(18, 18, 5);
    coinIcon.fill({ color: STITCH_COLORS.hudCream, alpha: 0.75 });
    coinsPill.addChild(coinIcon);

    this.coinsText = new Text({
      text: options.coins.toLocaleString(),
      style: createDisplayTextStyle({ fontSize: 22, fill: STITCH_COLORS.onSurface }),
    });
    this.coinsText.anchor.set(0.5);
    this.coinsText.x = 74;
    this.coinsText.y = 18;
    coinsPill.addChild(this.coinsText);

    if (options.onAddCoins) {
      const plusBtn = this.createPlusBadge(options.onAddCoins);
      plusBtn.x = coinsW - 18;
      plusBtn.y = 18;
      coinsPill.addChild(plusBtn);
    }
    this.addChild(coinsPill);

    // 3. Lives Pill (w: 128, h: 42)
    const livesPill = new Container();
    livesPill.x = 252;
    livesPill.y = y - 21;
    const livesW = 128;

    const livesBg = new Graphics();
    livesBg.roundRect(0, 2, livesW, pillH, 18);
    livesBg.fill({ color: STITCH_COLORS.outlineDark, alpha: 0.16 });
    livesBg.roundRect(0, 0, livesW, pillH, 18);
    livesBg.fill({ color: STITCH_COLORS.hudCream });
    livesPill.addChild(livesBg);

    const heartCircle = new Graphics();
    heartCircle.circle(18, 18, 12);
    heartCircle.fill({ color: STITCH_COLORS.hudHeartDeep });
    livesPill.addChild(heartCircle);

    this.heartsText = new Text({
      text: `${options.hearts}`,
      style: createDisplayTextStyle({ fontSize: 15, fill: STITCH_COLORS.white }),
    });
    this.heartsText.anchor.set(0.5);
    this.heartsText.x = 18;
    this.heartsText.y = 18;
    livesPill.addChild(this.heartsText);

    const maxH = options.maxHearts ?? 5;
    const statusStr =
      options.hearts >= maxH
        ? 'FULL'
        : options.nextRegenMs && options.nextRegenMs > 0
          ? formatHeartCountdown(options.nextRegenMs)
          : `${options.hearts}/${maxH}`;
    this.heartsLabel = new Text({
      text: statusStr,
      style: createLabelTextStyle({ fontSize: 13, fill: STITCH_COLORS.onSurface }),
    });
    this.heartsLabel.anchor.set(0.5);
    this.heartsLabel.x = options.mode === 'home' ? 72 : 70;
    this.heartsLabel.y = 18;
    livesPill.addChild(this.heartsLabel);

    if (options.mode === 'home' && options.onAddHearts) {
      const plusBtn = this.createPlusBadge(options.onAddHearts);
      plusBtn.x = livesW - 18;
      plusBtn.y = 18;
      livesPill.addChild(plusBtn);
    }
    this.addChild(livesPill);

    // 4. Settings Gear (Right, 48x48)
    const settingsBtn = new StitchIconCircle({
      diameter: 48,
      icon: 'settings',
      ...(options.animManager !== undefined ? { animManager: options.animManager } : {}),
      ...(options.onSettings !== undefined ? { onClick: options.onSettings } : {}),
    });
    settingsBtn.x = w - padX - 24;
    settingsBtn.y = y;
    this.addChild(settingsBtn);
  }

  private createPlayerAvatar(): Container {
    const c = new Container();
    const g = new Graphics();
    g.roundRect(-24, -22, 48, 48, 14);
    g.fill({ color: STITCH_COLORS.outlineDark, alpha: 0.2 });
    g.roundRect(-24, -24, 48, 48, 14);
    g.fill({ color: STITCH_COLORS.slotPurple });
    g.stroke({ width: 2.5, color: STITCH_COLORS.cubeYellow });
    g.roundRect(-18, -18, 36, 36, 9);
    g.fill({ color: STITCH_COLORS.cubeYellow });
    // Mini cannon hat + eyes
    g.ellipse(0, -10, 9, 5);
    g.fill({ color: STITCH_COLORS.hudHeartDeep });
    g.circle(-6, 1, 2.5);
    g.circle(6, 1, 2.5);
    g.fill({ color: STITCH_COLORS.outlineDark });
    c.addChild(g);
    return c;
  }

  private createPlusBadge(onClick: () => void): Container {
    const c = new Container();
    const g = new Graphics();
    g.circle(0, 0, 12);
    g.fill({ color: STITCH_COLORS.badgeGreen });
    c.addChild(g);

    const plus = new Text({
      text: '+',
      style: createDisplayTextStyle({ fontSize: 16, fill: STITCH_COLORS.white }),
    });
    plus.anchor.set(0.5);
    plus.y = -1;
    c.addChild(plus);

    c.hitArea = new Rectangle(-14, -14, 28, 28);
    c.eventMode = 'static';
    c.cursor = 'pointer';
    c.on('pointerup', onClick);
    return c;
  }

  public updateStats(coins: number, hearts: number, maxHearts = 5, nextRegenMs = 0): void {
    this.coinsText.text = coins.toLocaleString();
    this.heartsText.text = `${hearts}`;
    this.heartsLabel.text =
      hearts >= maxHearts
        ? 'FULL'
        : nextRegenMs > 0
          ? formatHeartCountdown(nextRegenMs)
          : `${hearts}/${maxHearts}`;
  }
}

export type NavTabId = 'shop' | 'levels' | 'home' | 'leaderboard' | 'team';

export interface StitchBottomNavOptions {
  activeTab: NavTabId;
  disabledTabs?: NavTabId[];
  animManager?: AnimationManager;
  onSelectTab: (tab: NavTabId) => void;
}

/**
 * Reusable 5-tab Amber Bottom Navigation Bar matching Stitch Home & Level Selection.
 */
export class StitchBottomNav extends Container {
  constructor(options: StitchBottomNavOptions) {
    super();

    const w = PRESENTATION_LAYOUT.logicalWidth;
    const barH = 80;
    const barY = PRESENTATION_LAYOUT.logicalHeight - barH; // y: 880..960

    const bg = new Graphics();
    bg.rect(0, barY, w, barH);
    bg.fill({ color: STITCH_COLORS.navAmberBottom });
    bg.rect(0, barY, w, barH * 0.55);
    bg.fill({ color: STITCH_COLORS.navAmberTop });
    bg.rect(0, barY, w, 2);
    bg.fill({ color: STITCH_COLORS.white, alpha: 0.45 });
    this.addChild(bg);

    const tabs: Array<{ id: NavTabId; label: string }> = [
      { id: 'shop', label: 'SHOP' },
      { id: 'levels', label: 'LEVELS' },
      { id: 'home', label: 'HOME' },
      { id: 'leaderboard', label: 'RANKS' },
      { id: 'team', label: 'TEAM' },
    ];

    const tabW = w / tabs.length;

    const disabledSet = new Set<NavTabId>(options.disabledTabs ?? []);

    tabs.forEach((tab, idx) => {
      const isActive = tab.id === options.activeTab;
      const isDisabled = !isActive && disabledSet.has(tab.id);
      const cx = tabW * idx + tabW / 2;
      const cy = isActive ? barY + 26 : barY + 38;

      const btn = new Container();
      btn.x = cx;
      btn.y = cy;

      if (isActive) {
        const activeBg = new Graphics();
        activeBg.roundRect(-tabW * 0.44, -36, tabW * 0.88, 76, 14);
        activeBg.fill({ color: STITCH_COLORS.navActiveBottom });
        activeBg.roundRect(-tabW * 0.44, -36, tabW * 0.88, 42, 14);
        activeBg.fill({ color: STITCH_COLORS.navActiveTop });
        activeBg.roundRect(-tabW * 0.4, -34, tabW * 0.8, 2, 1);
        activeBg.fill({ color: STITCH_COLORS.white, alpha: 0.65 });
        btn.addChild(activeBg);
      }

      const icon = drawNavIcon(
        tab.id,
        isActive ? STITCH_COLORS.white : STITCH_COLORS.onSurface,
        isActive ? 1.0 : isDisabled ? 0.38 : 0.72
      );
      icon.y = isActive ? -6 : 0;
      btn.addChild(icon);

      if (isActive) {
        const lbl = new Text({
          text: tab.label,
          style: createDisplayTextStyle({
            fontSize: 14,
            fill: STITCH_COLORS.onSurface,
            letterSpacing: 0.5,
          }),
        });
        lbl.anchor.set(0.5);
        lbl.y = 22;
        btn.addChild(lbl);
      }

      btn.hitArea = new Rectangle(-tabW / 2, -40, tabW, 84);
      btn.eventMode = 'static';
      btn.cursor = isDisabled ? 'default' : 'pointer';

      btn.on('pointerdown', () => {
        if (!isDisabled && options.animManager) {
          options.animManager.addTween(
            STITCH_MOTION.pressDuration,
            (t) => btn.scale.set(1 - 0.04 * AnimationManager.easeOut(t)),
            undefined,
            btn
          );
        }
      });
      btn.on('pointerup', () => {
        btn.scale.set(1);
        options.onSelectTab(tab.id);
      });
      btn.on('pointerupoutside', () => btn.scale.set(1));

      this.addChild(btn);
    });
  }
}

function drawNavIcon(tab: NavTabId, color: number, alpha: number): Graphics {
  const g = new Graphics();
  g.alpha = alpha;

  switch (tab) {
    case 'home': {
      g.moveTo(-14, 0);
      g.lineTo(0, -14);
      g.lineTo(14, 0);
      g.lineTo(9, 0);
      g.lineTo(9, 12);
      g.lineTo(-9, 12);
      g.lineTo(-9, 0);
      g.closePath();
      g.fill({ color });
      break;
    }
    case 'levels': {
      // Map / grid icon
      g.roundRect(-12, -10, 10, 10, 2);
      g.roundRect(2, -10, 10, 10, 2);
      g.roundRect(-12, 3, 10, 10, 2);
      g.roundRect(2, 3, 10, 10, 2);
      g.fill({ color });
      break;
    }
    case 'shop': {
      g.moveTo(-13, -10);
      g.lineTo(-8, -10);
      g.lineTo(-4, 5);
      g.lineTo(10, 5);
      g.lineTo(13, -5);
      g.lineTo(-6, -5);
      g.stroke({ width: 2.8, color, cap: 'round', join: 'round' });
      g.circle(-3, 10, 2.5);
      g.circle(8, 10, 2.5);
      g.fill({ color });
      break;
    }
    case 'leaderboard': {
      g.roundRect(-8, -11, 16, 12, 4);
      g.rect(-2, 1, 4, 7);
      g.roundRect(-7, 8, 14, 4, 2);
      g.fill({ color });
      break;
    }
    case 'team': {
      g.circle(-6, -5, 5);
      g.circle(6, -5, 5);
      g.roundRect(-13, 3, 12, 9, 5);
      g.roundRect(1, 3, 12, 9, 5);
      g.fill({ color });
      break;
    }
  }

  return g;
}
