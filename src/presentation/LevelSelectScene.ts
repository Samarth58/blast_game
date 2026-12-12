import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import { AudioManager } from '../audio/AudioManager';
import { LevelConfig, PLAYABLE_LEVELS } from '../levels/levelData';
import { StorageService } from '../storage/StorageService';
import { AnimationManager } from './AnimationManager';
import { PRESENTATION_LAYOUT } from './theme';
import { StitchIconCircle } from './ui/StitchButton';
import { NavTabId, StitchBottomNav, StitchTopHud } from './ui/StitchNavChrome';
import {
  STITCH_COLORS,
  STITCH_MOTION,
  createDisplayTextStyle,
  createLabelTextStyle,
} from './theme';

export interface LevelSelectSceneOptions {
  storageService: StorageService;
  audioManager?: AudioManager | undefined;
  onSelectLevel: (levelConfig: LevelConfig) => void;
  customLevels?: LevelConfig[] | undefined;
  onSelectCustomLevel?: ((levelConfig: LevelConfig) => void) | undefined;
  onBackToHome?: (() => void) | undefined;
  onOpenSettings?: (() => void) | undefined;
}

const LEVELS_PER_STAGE = 9;

/**
 * Screen 3: Level Selection matching Stitch `this_is_blast_level_selection`.
 * Features sky-blue backdrop, Top HUD, Stage Banner with Prev/Next pagination,
 * 3x3 tactile level grid (unlocked/current/locked), Stage Progress pill, and Bottom Nav.
 */
export class LevelSelectScene extends Container {
  private storageService: StorageService;
  private onSelectLevel: (levelConfig: LevelConfig) => void;
  private onSelectCustomLevel?: ((levelConfig: LevelConfig) => void) | undefined;
  private customLevels: LevelConfig[] = [];
  private showCustomLevels = false;
  private onBackToHome?: (() => void) | undefined;
  private onOpenSettings?: (() => void) | undefined;
  private animManager: AnimationManager;

  private currentStageIndex = 0;
  private totalStages: number;
  private currentLevelId: number;
  private topHud: StitchTopHud | null = null;
  private heartSyncTimer = 0;

  constructor(options: LevelSelectSceneOptions) {
    super();

    this.storageService = options.storageService;
    this.onSelectLevel = options.onSelectLevel;
    this.onSelectCustomLevel = options.onSelectCustomLevel;
    this.customLevels = options.customLevels ?? [];
    this.onBackToHome = options.onBackToHome;
    this.onOpenSettings = options.onOpenSettings;
    this.animManager = new AnimationManager();

    this.totalStages = Math.max(1, Math.ceil(PLAYABLE_LEVELS.length / LEVELS_PER_STAGE));
    this.currentLevelId = this.determineCurrentLevelId();
    this.currentStageIndex = Math.floor((this.currentLevelId - 1) / LEVELS_PER_STAGE);

    this.renderView();
  }

  private determineCurrentLevelId(): number {
    for (let i = 1; i <= PLAYABLE_LEVELS.length; i++) {
      if (this.storageService.isLevelUnlocked(i)) {
        const p = this.storageService.getLevelProgress(i);
        if (!p?.completed) return i;
      }
    }
    return PLAYABLE_LEVELS[0].id;
  }

  public refresh(): void {
    this.removeChildren();
    this.animManager.clear();
    this.currentLevelId = this.determineCurrentLevelId();
    this.renderView();
  }

  public syncHeartsHud(): void {
    if (!this.topHud) return;
    const state = this.storageService.getHeartRegenState();
    this.topHud.updateStats(this.storageService.getCoins(), state.hearts, state.maxHearts, state.nextRegenMs);
  }

  public update(deltaSeconds: number): void {
    this.animManager.update(deltaSeconds);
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

  private renderView(): void {
    const w = PRESENTATION_LAYOUT.logicalWidth;
    const h = PRESENTATION_LAYOUT.logicalHeight;
    const cx = w / 2;

    // 1. Sky-Blue Gradient Background (#4B8CE8 -> #8CBDF7 -> #A9C4F5)
    const sky = new Graphics();
    sky.rect(0, 0, w, h);
    sky.fill({ color: STITCH_COLORS.periwinkleBg });
    sky.rect(0, 0, w, h * 0.58);
    sky.fill({ color: STITCH_COLORS.skyMid });
    sky.rect(0, 0, w, h * 0.25);
    sky.fill({ color: STITCH_COLORS.skyTop });
    this.addChild(sky);

    // 2. Top HUD Bar
    const regenState = this.storageService.getHeartRegenState();
    this.topHud = new StitchTopHud({
      mode: 'levels',
      coins: this.storageService.getCoins(),
      hearts: regenState.hearts,
      maxHearts: regenState.maxHearts,
      nextRegenMs: regenState.nextRegenMs,
      animManager: this.animManager,
      onBack: () => this.onBackToHome?.(),
      onSettings: () => this.onOpenSettings?.(),
    });
    this.addChild(this.topHud);

    // 3. Stage Header & Prev/Next Chevrons (y: 84..128, center y = 106)
    const stageY = 106;
    const startIdx = this.currentStageIndex * LEVELS_PER_STAGE;
    const stageLevels = PLAYABLE_LEVELS.slice(startIdx, startIdx + LEVELS_PER_STAGE);
    const firstId = stageLevels[0]?.id ?? 1;
    const lastId = stageLevels[stageLevels.length - 1]?.id ?? firstId;

    const prevBtn = new StitchIconCircle({
      diameter: 44,
      icon: 'chevron_left',
      bgColor: STITCH_COLORS.hudCream,
      borderColor: STITCH_COLORS.frameLight,
      iconColor: STITCH_COLORS.onSurface,
      animManager: this.animManager,
      onClick: () => {
        if (this.currentStageIndex > 0) {
          this.currentStageIndex--;
          this.refresh();
        }
      },
    });
    prevBtn.x = 38;
    prevBtn.y = stageY;
    prevBtn.alpha = this.currentStageIndex > 0 ? 1 : 0.45;
    this.addChild(prevBtn);

    const nextBtn = new StitchIconCircle({
      diameter: 44,
      icon: 'chevron_right',
      bgColor: STITCH_COLORS.hudCream,
      borderColor: STITCH_COLORS.frameLight,
      iconColor: STITCH_COLORS.onSurface,
      animManager: this.animManager,
      onClick: () => {
        if (this.currentStageIndex < this.totalStages - 1) {
          this.currentStageIndex++;
          this.refresh();
        }
      },
    });
    nextBtn.x = w - 38;
    nextBtn.y = stageY;
    nextBtn.alpha = this.currentStageIndex < this.totalStages - 1 ? 1 : 0.45;
    this.addChild(nextBtn);

    // Center Magenta Stage Banner
    const bannerW = 360;
    const bannerH = 48;
    const bannerGfx = new Graphics();
    bannerGfx.roundRect(cx - bannerW / 2, stageY - bannerH / 2 + 4, bannerW, bannerH, 24);
    bannerGfx.fill({ color: STITCH_COLORS.magentaLip });
    bannerGfx.roundRect(cx - bannerW / 2, stageY - bannerH / 2, bannerW, bannerH, 24);
    bannerGfx.fill({ color: STITCH_COLORS.magentaBottom });
    bannerGfx.roundRect(cx - bannerW / 2, stageY - bannerH / 2, bannerW, bannerH * 0.55, 24);
    bannerGfx.fill({ color: STITCH_COLORS.magentaTop });
    bannerGfx.roundRect(cx - bannerW / 2, stageY - bannerH / 2, bannerW, bannerH, 24);
    bannerGfx.stroke({ width: 2.5, color: STITCH_COLORS.cubeYellow });
    this.addChild(bannerGfx);

    const bannerText = new Text({
      text: `STAGE ${this.currentStageIndex + 1} · LEVELS ${firstId}–${lastId}`,
      style: createDisplayTextStyle({
        fontSize: 25,
        fill: STITCH_COLORS.white,
        letterSpacing: 0.8,
      }),
    });
    bannerText.anchor.set(0.5);
    bannerText.x = cx;
    bannerText.y = stageY + 1;
    this.addChild(bannerText);

    // 4. Level Progression 3x3 Grid Card
    const gridCardX = 28;
    const gridCardY = 164;
    const gridCardW = w - 56;
    const gridCardH = 528;

    const gridBg = new Graphics();
    gridBg.roundRect(gridCardX, gridCardY + 6, gridCardW, gridCardH, 28);
    gridBg.fill({ color: STITCH_COLORS.outlineDark, alpha: 0.16 });
    gridBg.roundRect(gridCardX, gridCardY, gridCardW, gridCardH, 28);
    gridBg.fill({ color: STITCH_COLORS.boardFrame, alpha: 0.88 });
    gridBg.stroke({ width: 2.5, color: STITCH_COLORS.frameLight });
    this.addChild(gridBg);

    const colWidth = gridCardW / 3;
    const rowHeight = 158;
    let earnedStarsInStage = 0;

    const displayLevels = this.showCustomLevels ? this.customLevels.slice(0, LEVELS_PER_STAGE) : stageLevels;
    displayLevels.forEach((lvl, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const nodeX = gridCardX + colWidth * col + colWidth / 2;
      const nodeY = gridCardY + 86 + row * rowHeight;

      const isUnlocked = this.showCustomLevels ? true : this.storageService.isLevelUnlocked(lvl.id);
      const progress = this.showCustomLevels ? undefined : this.storageService.getLevelProgress(lvl.id);
      const stars = progress?.stars ?? 0;
      earnedStarsInStage += stars;

      const isCurrent = !this.showCustomLevels && lvl.id === this.currentLevelId;
      const node = this.createLevelNode(lvl, isUnlocked, isCurrent, stars);
      node.x = nodeX;
      node.y = nodeY;
      this.addChild(node);
    });

    // 5. Stage Progress Footer Pill
    const footerY = 720;
    const footerBg = new Graphics();
    footerBg.roundRect(28, footerY + 2, w - 56, 48, 24);
    footerBg.fill({ color: STITCH_COLORS.outlineDark, alpha: 0.14 });
    footerBg.roundRect(28, footerY, w - 56, 48, 24);
    footerBg.fill({ color: STITCH_COLORS.hudCream });
    this.addChild(footerBg);

    const progressLabel = new Text({
      text: 'Stage Progress',
      style: createLabelTextStyle({ fontSize: 16, fill: STITCH_COLORS.onSurface }),
    });
    progressLabel.anchor.set(0, 0.5);
    progressLabel.x = 50;
    progressLabel.y = footerY + 24;
    this.addChild(progressLabel);

    const maxStars = stageLevels.length * 3;
    const progressVal = new Text({
      text: `${earnedStarsInStage} / ${maxStars} ★`,
      style: createDisplayTextStyle({ fontSize: 22, fill: STITCH_COLORS.primary }),
    });
    progressVal.anchor.set(1, 0.5);
    progressVal.x = w - 50;
    progressVal.y = footerY + 24;
    this.addChild(progressVal);

    // 6. Bottom Navigation Bar (LEVELS tab active)
    const bottomNav = new StitchBottomNav({
      activeTab: 'levels',
      animManager: this.animManager,
      onSelectTab: (tab: NavTabId) => {
        if (tab === 'home') {
          this.onBackToHome?.();
        }
      },
    });
    this.addChild(bottomNav);
  }

  private createLevelNode(
    level: LevelConfig,
    isUnlocked: boolean,
    isCurrent: boolean,
    stars: number
  ): Container {
    const node = new Container();
    const size = 86;
    const half = size / 2;
    const radius = 20;

    const bg = new Graphics();

    if (!isUnlocked) {
      // Locked Node
      bg.roundRect(-half, -half + 5, size, size, radius);
      bg.fill({ color: STITCH_COLORS.nodeLockedLip });
      bg.roundRect(-half, -half, size, size, radius);
      bg.fill({ color: STITCH_COLORS.nodeLockedBottom });
      bg.roundRect(-half, -half, size, size * 0.58, radius);
      bg.fill({ color: STITCH_COLORS.nodeLockedTop });
      node.alpha = 0.88;
      node.addChild(bg);

      // Padlock icon
      const lock = new Graphics();
      lock.arc(0, -14, 7, Math.PI, 0, false);
      lock.stroke({ width: 2.5, color: STITCH_COLORS.cubeYellow });
      lock.roundRect(-9, -12, 18, 13, 3);
      lock.fill({ color: STITCH_COLORS.cubeYellow });
      node.addChild(lock);

      const num = new Text({
        text: `${level.id}`,
        style: createDisplayTextStyle({ fontSize: 18, fill: STITCH_COLORS.white }),
      });
      num.anchor.set(0.5);
      num.y = 18;
      node.addChild(num);

      return node;
    }

    if (isCurrent) {
      // Current Active Level (Green + Yellow Ring + NEXT pill + PLAY label)
      bg.roundRect(-half - 4, -half - 4, size + 8, size + 8, radius + 3);
      bg.fill({ color: STITCH_COLORS.cubeYellow });
      bg.roundRect(-half, -half + 5, size, size, radius);
      bg.fill({ color: STITCH_COLORS.greenLip });
      bg.roundRect(-half, -half, size, size, radius);
      bg.fill({ color: STITCH_COLORS.greenBottom });
      bg.roundRect(-half, -half, size, size * 0.58, radius);
      bg.fill({ color: STITCH_COLORS.greenTop });
      bg.roundRect(-half + 8, -half + 3, size - 16, 3, 1.5);
      bg.fill({ color: STITCH_COLORS.white, alpha: 0.45 });
      node.addChild(bg);

      // "NEXT" yellow badge above
      const nextPill = new Graphics();
      nextPill.roundRect(-24, -half - 16, 48, 20, 10);
      nextPill.fill({ color: STITCH_COLORS.cubeYellow });
      node.addChild(nextPill);

      const nextTxt = new Text({
        text: 'NEXT',
        style: createLabelTextStyle({ fontSize: 11, fill: STITCH_COLORS.onSurface }),
      });
      nextTxt.anchor.set(0.5);
      nextTxt.y = -half - 6;
      node.addChild(nextTxt);

      // "PLAY" below
      const playTxt = new Text({
        text: 'PLAY',
        style: createLabelTextStyle({ fontSize: 12, fill: STITCH_COLORS.onSurface }),
      });
      playTxt.anchor.set(0.5);
      playTxt.y = half + 20;
      node.addChild(playTxt);
    } else {
      // Unlocked / Completed Node (Blue gradient + 3 stars)
      bg.roundRect(-half, -half + 5, size, size, radius);
      bg.fill({ color: STITCH_COLORS.primaryDeep });
      bg.roundRect(-half, -half, size, size, radius);
      bg.fill({ color: STITCH_COLORS.primary });
      bg.roundRect(-half, -half, size, size * 0.58, radius);
      bg.fill({ color: STITCH_COLORS.cubeBlueLight });
      bg.roundRect(-half + 8, -half + 3, size - 16, 3, 1.5);
      bg.fill({ color: STITCH_COLORS.white, alpha: 0.45 });
      node.addChild(bg);

      // 3 Stars Row below
      const starsGfx = new Graphics();
      for (let i = 0; i < 3; i++) {
        const sx = (i - 1) * 22;
        const sy = half + 20;
        const earned = i < stars;
        drawMiniStar(starsGfx, sx, sy, 9, earned ? STITCH_COLORS.cubeYellow : STITCH_COLORS.frameDeep);
      }
      node.addChild(starsGfx);
    }

    const numTxt = new Text({
      text: `${level.id}`,
      style: createDisplayTextStyle({ fontSize: 32, fill: STITCH_COLORS.white }),
    });
    numTxt.anchor.set(0.5);
    numTxt.y = 1;
    node.addChild(numTxt);

    node.hitArea = new Rectangle(-half - 6, -half - 6, size + 12, size + 28);
    node.eventMode = 'static';
    node.cursor = 'pointer';

    node.on('pointerdown', () => {
      this.animManager.addTween(
        STITCH_MOTION.pressDuration,
        (t) => node.scale.set(1 - 0.04 * AnimationManager.easeOut(t)),
        undefined,
        node
      );
    });
    node.on('pointerup', () => {
      node.scale.set(1);
      if (this.showCustomLevels && this.onSelectCustomLevel) {
        this.onSelectCustomLevel(level);
      } else {
        this.onSelectLevel(level);
      }
    });
    node.on('pointerupoutside', () => {
      node.scale.set(1);
    });

    return node;
  }

  public setCustomLevels(levels: LevelConfig[]): void {
    this.customLevels = levels;
    this.renderView();
  }
}

function drawMiniStar(g: Graphics, cx: number, cy: number, r: number, color: number): void {
  const inner = r * 0.46;
  const pts: number[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const rad = i % 2 === 0 ? r : inner;
    pts.push(cx + Math.cos(angle) * rad, cy + Math.sin(angle) * rad);
  }
  g.poly(pts);
  g.fill({ color });
}
