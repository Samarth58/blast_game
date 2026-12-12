import { Container, Graphics, Text } from 'pixi.js';
import { AudioManager } from '../audio/AudioManager';
import { LevelConfig, PLAYABLE_LEVELS } from '../levels/levelData';
import { StorageService } from '../storage/StorageService';
import { AnimationManager } from './AnimationManager';
import { PRESENTATION_LAYOUT } from './theme';
import { StitchButton } from './ui/StitchButton';
import { StitchMascot } from './ui/StitchMascot';
import { NavTabId, StitchBottomNav, StitchTopHud } from './ui/StitchNavChrome';
import { STITCH_COLORS, createDisplayTextStyle, createLabelTextStyle } from './theme';

const HEART_REFILL_COST = 100;

export interface HomeSceneOptions {
  storageService: StorageService;
  audioManager?: AudioManager | undefined;
  onPlayLevel: (levelConfig: LevelConfig) => void;
  onOpenLevels: () => void;
  onOpenSettings: () => void;
}

/**
 * Screen 2: Home Screen matching Stitch `this_is_blast_home_screen`.
 * Sky-blue gradient backdrop, top HUD (Avatar, Coins, Lives, Settings),
 * milestone progress pill & badges, mascot on orange pedestal with green PLAY button,
 * decorative 3D blue cubes, and 5-tab amber bottom navigation bar.
 */
export class HomeScene extends Container {
  private storageService: StorageService;
  private animManager: AnimationManager;
  private topHud!: StitchTopHud;
  private mascot!: StitchMascot;
  private playButton!: StitchButton;
  private titleText!: Text;
  private milestoneText!: Text;
  private milestoneLock!: Graphics;
  private badgesContainer!: Container;
  private clouds: Array<{ gfx: Graphics; speed: number; baseY: number }> = [];
  private toastContainer: Container;
  private toastText: Text;
  private toastTimer = 0;
  private animElapsed = 0;
  private heartSyncTimer = 0;
  private refillModalRefs: {
    modal: Container;
    info: Text;
    actionBg: Graphics;
    actionLabel: Text;
  } | null = null;
  private nextLevel: LevelConfig;

  private onPlayLevel: (levelConfig: LevelConfig) => void;
  private onOpenLevels: () => void;
  private onOpenSettings: () => void;

  constructor(options: HomeSceneOptions) {
    super();

    this.storageService = options.storageService;
    this.onPlayLevel = options.onPlayLevel;
    this.onOpenLevels = options.onOpenLevels;
    this.onOpenSettings = options.onOpenSettings;
    this.animManager = new AnimationManager();

    this.nextLevel = this.determineNextLevel();

    this.toastContainer = new Container();
    this.toastContainer.visible = false;
    this.toastText = new Text({
      text: '',
      style: createLabelTextStyle({ fontSize: 13, fill: STITCH_COLORS.white }),
    });

    this.buildScene();
    this.updateDynamicState();
    this.playEntranceAnimation();
  }

  private getCompletedCount(): number {
    let count = 0;
    for (const lvl of PLAYABLE_LEVELS) {
      if (this.storageService.getLevelProgress(lvl.id)?.completed) {
        count++;
      }
    }
    return count;
  }

  private getNextMilestoneTarget(completedCount: number): number {
    const total = PLAYABLE_LEVELS.length;
    const step = 5;
    const next = Math.ceil((completedCount + 1) / step) * step;
    return Math.min(total, Math.max(step, next));
  }

  private getMilestoneBadgeTargets(): Array<{ target: number; x: number; y: number; color: number }> {
    const w = PRESENTATION_LAYOUT.logicalWidth;
    const total = PLAYABLE_LEVELS.length;
    const t1 = Math.min(total, 5);
    const t2 = Math.min(total, 10);
    const t3 = Math.min(total, 20);
    return [
      { target: t2, x: 20, y: 144, color: STITCH_COLORS.primary },
      { target: t1, x: 20, y: 186, color: STITCH_COLORS.secondary },
      { target: t3, x: w - 116, y: 144, color: STITCH_COLORS.badgeTeal },
    ];
  }

  private determineNextLevel(): LevelConfig {
    for (let i = 1; i <= PLAYABLE_LEVELS.length; i++) {
      if (this.storageService.isLevelUnlocked(i)) {
        const p = this.storageService.getLevelProgress(i);
        if (!p?.completed) {
          return PLAYABLE_LEVELS.find((l) => l.id === i) ?? PLAYABLE_LEVELS[0];
        }
      }
    }
    return PLAYABLE_LEVELS[0];
  }

  public refresh(): void {
    this.nextLevel = this.determineNextLevel();
    this.updateDynamicState();
  }

  public update(deltaSeconds: number): void {
    this.animElapsed += deltaSeconds;
    this.animManager.update(deltaSeconds);

    const reducedMotion = this.animManager.isFastMode();
    if (!reducedMotion) {
      if (this.mascot) {
        this.mascot.y = 472 + Math.sin(this.animElapsed * 2.6) * 3;
      }

      if (this.playButton) {
        const pulse = 1 + Math.sin(this.animElapsed * 2.2) * 0.018;
        this.playButton.scale.set(pulse);
      }

      const wrapW = PRESENTATION_LAYOUT.logicalWidth + 80;
      for (const cloud of this.clouds) {
        cloud.gfx.x += cloud.speed * deltaSeconds;
        if (cloud.gfx.x > wrapW) {
          cloud.gfx.x = -80;
        }
      }
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= deltaSeconds;
      if (this.toastTimer <= 0) {
        this.toastContainer.visible = false;
      }
    }

    this.heartSyncTimer += deltaSeconds;
    if (this.heartSyncTimer >= 1) {
      this.heartSyncTimer %= 1;
      this.syncHeartsHud();
    }
  }

  public override destroy(options?: any): void {
    this.animManager.clear();
    super.destroy(options);
  }

  private buildScene(): void {
    const w = PRESENTATION_LAYOUT.logicalWidth;
    const h = PRESENTATION_LAYOUT.logicalHeight;
    const cx = w / 2;

    // 1. Sky-blue layered gradient background (#4B8CE8 -> #8CBDF7 -> #B5D9FA -> #68A9F0)
    const sky = new Graphics();
    sky.rect(0, 0, w, h);
    sky.fill({ color: STITCH_COLORS.skyBottom });
    sky.rect(0, 0, w, h * 0.72);
    sky.fill({ color: STITCH_COLORS.skyLight });
    sky.rect(0, 0, w, h * 0.48);
    sky.fill({ color: STITCH_COLORS.skyMid });
    sky.rect(0, 0, w, h * 0.24);
    sky.fill({ color: STITCH_COLORS.skyTop });
    this.addChild(sky);

    // 1b. Nature backdrop: parallax clouds + rolling green hills
    const createCloud = (x0: number, y0: number, s: number, speed: number) => {
      const g = new Graphics();
      g.circle(0, 0, 22 * s);
      g.circle(-20 * s, 6 * s, 16 * s);
      g.circle(22 * s, 6 * s, 17 * s);
      g.roundRect(-30 * s, 6 * s, 62 * s, 16 * s, 8 * s);
      g.fill({ color: 0xffffff, alpha: 0.55 });
      g.x = x0;
      g.y = y0;
      this.addChild(g);
      this.clouds.push({ gfx: g, speed, baseY: y0 });
    };
    createCloud(96, 175, 1.0, 8);
    createCloud(430, 145, 0.85, 5.5);
    createCloud(365, 255, 0.7, 4);

    const hills = new Graphics();
    // Distant & foreground rolling green hills
    hills.ellipse(w * 0.22, h * 0.78, w * 0.55, 130);
    hills.fill({ color: 0x4ade80, alpha: 0.45 });
    hills.ellipse(w * 0.82, h * 0.8, w * 0.52, 120);
    hills.fill({ color: 0x22c55e, alpha: 0.45 });
    hills.ellipse(w * 0.5, h * 0.88, w * 0.75, 135);
    hills.fill({ color: 0x16a34a, alpha: 0.55 });
    this.addChild(hills);

    const regenState = this.storageService.getHeartRegenState();

    // 2. Top HUD Bar
    this.topHud = new StitchTopHud({
      mode: 'home',
      coins: this.storageService.getCoins(),
      hearts: regenState.hearts,
      maxHearts: regenState.maxHearts,
      nextRegenMs: regenState.nextRegenMs,
      animManager: this.animManager,
      onSettings: () => this.onOpenSettings(),
      onAddCoins: () => this.showToast('Win levels to earn coins!'),
      onAddHearts: () => this.showRefillModal(),
    });
    this.addChild(this.topHud);

    // 3. "REACH LEVEL X" Milestone Pill (y: 84..128, w: 508, h: 44)
    const milestonePill = new Graphics();
    milestonePill.roundRect(16, 86, w - 32, 44, 22);
    milestonePill.fill({ color: STITCH_COLORS.outlineDark, alpha: 0.14 });
    milestonePill.roundRect(16, 84, w - 32, 44, 22);
    milestonePill.fill({ color: STITCH_COLORS.hudCream, alpha: 0.96 });
    // Two mini cubes on left
    milestonePill.roundRect(32, 98, 16, 16, 4);
    milestonePill.fill({ color: STITCH_COLORS.cubeBlueLight });
    milestonePill.roundRect(52, 98, 16, 16, 4);
    milestonePill.fill({ color: STITCH_COLORS.cubeYellow });
    this.addChild(milestonePill);

    this.milestoneText = new Text({
      text: '',
      style: createLabelTextStyle({
        fontSize: 14,
        fill: STITCH_COLORS.onSurface,
        letterSpacing: 0.6,
      }),
    });
    this.milestoneText.anchor.set(0.5);
    this.milestoneText.x = cx;
    this.milestoneText.y = 106;
    this.addChild(this.milestoneText);

    // Padlock icon on right of milestone pill
    this.milestoneLock = this.drawMiniLock(w - 38, 106, STITCH_COLORS.cubeYellowShadow);
    this.addChild(this.milestoneLock);

    // 4. Progression-driven Milestone Badges Container
    this.badgesContainer = new Container();
    this.addChild(this.badgesContainer);

    // 5. Center Title + Mascot + Orange Pedestal + Green PLAY Button
    this.titleText = new Text({
      text: 'THIS IS BLAST!',
      style: createDisplayTextStyle({
        fontSize: 44,
        fill: STITCH_COLORS.white,
        strokeColor: STITCH_COLORS.outlineDark,
        strokeWidth: 5,
        letterSpacing: 0.8,
      }),
    });
    this.titleText.anchor.set(0.5);
    this.titleText.x = cx;
    this.titleText.y = 380;
    this.addChild(this.titleText);

    // Orange Cylindrical Pedestal
    const pedW = 320;
    const pedX = cx - pedW / 2;
    const pedY = 532;

    const pedGfx = new Graphics();
    // Pedestal body
    pedGfx.roundRect(pedX + 16, pedY + 18, pedW - 32, 134, 22);
    pedGfx.fill({ color: STITCH_COLORS.pedestalBodyDark });
    pedGfx.roundRect(pedX + 16, pedY + 18, pedW - 32, 66, 22);
    pedGfx.fill({ color: STITCH_COLORS.pedestalTopDark });

    // Pedestal top rim
    pedGfx.roundRect(pedX, pedY + 4, pedW, 38, 19);
    pedGfx.fill({ color: STITCH_COLORS.pedestalLip });
    pedGfx.roundRect(pedX, pedY, pedW, 38, 19);
    pedGfx.fill({ color: STITCH_COLORS.pedestalTopDark });
    pedGfx.roundRect(pedX, pedY, pedW, 22, 19);
    pedGfx.fill({ color: STITCH_COLORS.pedestalTopLight });
    pedGfx.roundRect(pedX + 20, pedY + 3, pedW - 40, 3, 1.5);
    pedGfx.fill({ color: STITCH_COLORS.white, alpha: 0.6 });
    this.addChild(pedGfx);

    // Mascot standing on pedestal
    this.mascot = new StitchMascot({ mood: 'happy', scale: 1.15 });
    this.mascot.x = cx;
    this.mascot.y = 472;
    this.addChild(this.mascot);

    // Green PLAY LVL X Button inside pedestal body
    this.playButton = new StitchButton({
      width: 248,
      height: 64,
      label: `PLAY LVL ${this.nextLevel.id}`,
      variant: 'green',
      icon: 'play',
      fontSize: 30,
      animManager: this.animManager,
      onClick: () => {
        if (this.storageService.hasHearts()) {
          this.onPlayLevel(this.nextLevel);
        } else {
          this.showToast('No hearts remaining! Wait or check levels.');
        }
      },
    });
    this.playButton.x = cx;
    this.playButton.y = pedY + 96;
    this.addChild(this.playButton);

    // 6. Decorative 3D Blue Cubes Floor Hint (6 rounded squares)
    const floorColors = [
      STITCH_COLORS.cubeBlueLight,
      STITCH_COLORS.cubeBlueMid,
      STITCH_COLORS.cubeBlueDeep,
      STITCH_COLORS.cubeBlueDeep,
      STITCH_COLORS.cubeBlueMid,
      STITCH_COLORS.cubeBlueLight,
    ];
    const cubesFloor = new Graphics();
    const gap = 10;
    const cubeW = (w - 32 - gap * 5) / 6;
    floorColors.forEach((col, i) => {
      const x = 16 + i * (cubeW + gap);
      cubesFloor.roundRect(x, h - 118, cubeW, 30, 8);
      cubesFloor.fill({ color: col });
      cubesFloor.roundRect(x + 4, h - 115, cubeW - 8, 5, 2.5);
      cubesFloor.fill({ color: STITCH_COLORS.white, alpha: 0.3 });
    });
    this.addChild(cubesFloor);

    // 7. Bottom Navigation Bar (5 Tabs, HOME active; Shop/Ranks/Team coming soon)
    const bottomNav = new StitchBottomNav({
      activeTab: 'home',
      disabledTabs: ['shop', 'leaderboard', 'team'],
      animManager: this.animManager,
      onSelectTab: (tab: NavTabId) => {
        if (tab === 'levels') {
          this.onOpenLevels();
        } else if (tab === 'shop') {
          this.showToast('Shop coming soon!');
        } else if (tab === 'leaderboard') {
          this.showToast('Ranks coming soon!');
        } else if (tab === 'team') {
          this.showToast('Team mode coming soon!');
        }
      },
    });
    this.addChild(bottomNav);

    // 8. Toast overlay
    const toastBg = new Graphics();
    toastBg.roundRect(-150, -18, 300, 36, 18);
    toastBg.fill({ color: STITCH_COLORS.onSurface, alpha: 0.88 });
    this.toastContainer.addChild(toastBg);
    this.toastText.anchor.set(0.5);
    this.toastContainer.addChild(this.toastText);
    this.toastContainer.x = cx;
    this.toastContainer.y = h - 150;
    this.addChild(this.toastContainer);
  }

  private updateDynamicState(): void {
    this.syncHeartsHud();

    if (this.playButton) {
      this.playButton.setLabel(`PLAY LVL ${this.nextLevel.id}`);
    }

    const completedCount = this.getCompletedCount();
    const totalLevels = PLAYABLE_LEVELS.length;
    const milestoneTarget = this.getNextMilestoneTarget(completedCount);
    const allComplete = completedCount >= totalLevels;

    if (this.milestoneText) {
      this.milestoneText.text = allComplete
        ? `ALL ${totalLevels} LEVELS CLEARED`
        : `REACH LEVEL ${milestoneTarget} (${completedCount}/${milestoneTarget})`;
    }
    if (this.milestoneLock) {
      this.milestoneLock.visible = !allComplete;
    }

    if (this.badgesContainer) {
      const removed = this.badgesContainer.removeChildren();
      for (const child of removed) {
        child.destroy({ children: true });
      }
      for (const badge of this.getMilestoneBadgeTargets()) {
        const unlocked = completedCount >= badge.target;
        this.addMilestoneBadge(badge.x, badge.y, `LVL ${badge.target}`, badge.color, unlocked);
      }
    }
  }

  private playEntranceAnimation(): void {
    if (this.animManager.isFastMode()) return;

    const targets = [
      { obj: this.titleText, y: 380 },
      { obj: this.mascot, y: 472 },
      { obj: this.playButton, y: 532 + 96 },
    ];
    for (const item of targets) {
      if (!item.obj) continue;
      item.obj.alpha = 0;
      item.obj.y = item.y + 12;
      this.animManager.addTween(
        0.24,
        (t) => {
          const eased = AnimationManager.easeOut(t);
          item.obj.alpha = eased;
          item.obj.y = item.y + 12 * (1 - eased);
        },
        undefined,
        item.obj
      );
    }
  }

  private addMilestoneBadge(
    x: number,
    y: number,
    label: string,
    bgColor: number,
    unlocked: boolean
  ): void {
    const g = new Graphics();
    g.roundRect(x, y + 2, 96, 32, 16);
    g.fill({ color: STITCH_COLORS.outlineDark, alpha: 0.18 });
    g.roundRect(x, y, 96, 32, 16);
    g.fill({ color: bgColor, alpha: unlocked ? 1 : 0.78 });
    this.badgesContainer.addChild(g);

    if (!unlocked) {
      const lock = this.drawMiniLock(x + 18, y + 16, STITCH_COLORS.cubeYellow);
      this.badgesContainer.addChild(lock);
    } else {
      const check = new Graphics();
      check.circle(x + 18, y + 16, 7);
      check.fill({ color: STITCH_COLORS.cubeYellow });
      this.badgesContainer.addChild(check);
    }

    const txt = new Text({
      text: label,
      style: createDisplayTextStyle({ fontSize: 16, fill: STITCH_COLORS.white }),
    });
    txt.anchor.set(0.5);
    txt.x = x + 60;
    txt.y = y + 16;
    this.badgesContainer.addChild(txt);
  }

  private drawMiniLock(x: number, y: number, color: number): Graphics {
    const g = new Graphics();
    g.x = x;
    g.y = y;
    g.arc(0, -3, 4.5, Math.PI, 0, false);
    g.stroke({ width: 2, color });
    g.roundRect(-6, -2, 12, 9, 2.5);
    g.fill({ color });
    return g;
  }

  public syncHeartsHud(): void {
    const state = this.storageService.getHeartRegenState();
    const coins = this.storageService.getCoins();
    this.topHud.updateStats(coins, state.hearts, state.maxHearts, state.nextRegenMs);
    this.syncRefillModal(state, coins);
  }

  private isDevMode(): boolean {
    return Boolean((import.meta as { env?: { DEV?: boolean } }).env?.DEV);
  }

  private getRefillModalState(
    state: { hearts: number; maxHearts: number; nextRegenMs: number },
    coins: number
  ): {
    infoText: string;
    buttonLabel: string;
    canCoinRefill: boolean;
    canFreeRefill: boolean;
    canRefill: boolean;
  } {
    const isFull = state.hearts >= state.maxHearts;
    const isDev = this.isDevMode();
    const canCoinRefill = !isFull && coins >= HEART_REFILL_COST;
    const canFreeRefill = !isFull && !canCoinRefill && isDev;
    const canRefill = canCoinRefill || canFreeRefill;

    const totalSecs = Math.max(0, Math.ceil(state.nextRegenMs / 1000));
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    const countdown = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    const infoText = isFull
      ? `Lives: ${state.hearts}/${state.maxHearts} (Full)`
      : `Lives: ${state.hearts}/${state.maxHearts}\nNext life: ${countdown}\nCoins: ${coins} / ${HEART_REFILL_COST}`;

    const buttonLabel = isFull
      ? 'Lives Full'
      : canCoinRefill
        ? `Refill Lives (${HEART_REFILL_COST})`
        : canFreeRefill
          ? 'Free Refill (DEV)'
          : `Need ${HEART_REFILL_COST} Coins`;

    return { infoText, buttonLabel, canCoinRefill, canFreeRefill, canRefill };
  }

  private syncRefillModal(
    state = this.storageService.getHeartRegenState(),
    coins = this.storageService.getCoins()
  ): void {
    if (!this.refillModalRefs) return;
    if (!this.refillModalRefs.modal.parent) {
      this.refillModalRefs = null;
      return;
    }

    const modalState = this.getRefillModalState(state, coins);
    this.refillModalRefs.info.text = modalState.infoText;
    this.refillModalRefs.actionLabel.text = modalState.buttonLabel;
    this.refillModalRefs.actionBg.clear();
    this.refillModalRefs.actionBg.roundRect(145, 495, 250, 48, 12);
    this.refillModalRefs.actionBg.fill({ color: modalState.canRefill ? 0x0061a7 : 0x94a3b8 });
    this.refillModalRefs.actionBg.cursor = modalState.canRefill ? 'pointer' : 'default';
  }

  private closeRefillModal(): void {
    if (this.refillModalRefs) {
      const { modal } = this.refillModalRefs;
      this.refillModalRefs = null;
      if (modal.parent === this) {
        this.removeChild(modal);
      }
      modal.destroy({ children: true });
      return;
    }
    const existing = this.getChildByLabel('refill-modal');
    if (existing) {
      this.removeChild(existing);
      existing.destroy({ children: true });
    }
  }

  private showRefillModal(): void {
    const state = this.storageService.getHeartRegenState();
    const coins = this.storageService.getCoins();
    const modalState = this.getRefillModalState(state, coins);

    this.closeRefillModal();

    const modal = new Container();
    modal.label = 'refill-modal';

    const backdrop = new Graphics();
    backdrop.rect(0, 0, 540, 960);
    backdrop.fill({ color: 0x0f172a, alpha: 0.55 });
    backdrop.eventMode = 'static';
    backdrop.on('pointertap', () => {
      this.closeRefillModal();
    });
    modal.addChild(backdrop);

    const card = new Graphics();
    card.roundRect(70, 320, 400, 260, 20);
    card.fill({ color: 0xf8fafc });
    card.stroke({ width: 2, color: 0xcbd5e1 });
    card.eventMode = 'static';
    modal.addChild(card);

    const title = new Text({
      text: 'Lives',
      style: { fontSize: 24, fontWeight: '800', fill: 0x0f172a },
    });
    title.anchor.set(0.5);
    title.x = 270;
    title.y = 365;
    modal.addChild(title);

    const info = new Text({
      text: modalState.infoText,
      style: { fontSize: 16, fontWeight: '600', fill: 0x334155, align: 'center' },
    });
    info.anchor.set(0.5);
    info.x = 270;
    info.y = 430;
    modal.addChild(info);

    const actionBg = new Graphics();
    actionBg.roundRect(145, 495, 250, 48, 12);
    actionBg.fill({ color: modalState.canRefill ? 0x0061a7 : 0x94a3b8 });
    actionBg.eventMode = 'static';
    actionBg.cursor = modalState.canRefill ? 'pointer' : 'default';
    actionBg.on('pointertap', () => {
      const latestState = this.storageService.getHeartRegenState();
      const latestCoins = this.storageService.getCoins();
      const latest = this.getRefillModalState(latestState, latestCoins);
      if (latest.canCoinRefill) {
        if (this.storageService.spendCoins(HEART_REFILL_COST)) {
          this.storageService.refillHearts();
          this.syncHeartsHud();
          this.closeRefillModal();
        }
      } else if (latest.canFreeRefill) {
        this.storageService.refillHearts();
        this.syncHeartsHud();
        this.closeRefillModal();
      }
    });
    modal.addChild(actionBg);

    const actionLabel = new Text({
      text: modalState.buttonLabel,
      style: { fontSize: 15, fontWeight: '700', fill: 0xf8fafc },
    });
    actionLabel.anchor.set(0.5);
    actionLabel.x = 270;
    actionLabel.y = 519;
    modal.addChild(actionLabel);

    this.refillModalRefs = { modal, info, actionBg, actionLabel };
    this.addChild(modal);
  }

  private showToast(msg: string): void {
    this.toastText.text = msg;
    this.toastContainer.visible = true;
    this.toastTimer = 2.0;
  }
}
