import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { GameController } from '../core/GameController';
import { BoardView } from './BoardView';
import { SlotTrayView } from './SlotTrayView';
import { QueueView } from './QueueView';
import { BulletView } from './BulletView';
import { AnimationManager } from './AnimationManager';
import { ParticleSystem } from './ParticleSystem';
import { GameEvent, HammerColorClearedEvent, LossReason } from '../core/types';
import { PRESENTATION_LAYOUT, getStageTheme, getColorDef } from './theme';
import { STITCH_COLORS } from './theme';
import { ScoreSystem } from '../core/ScoreSystem';
import { AudioManager } from '../audio/AudioManager';
import { VictoryOverlay } from './VictoryOverlay';
import { DefeatOverlay } from './DefeatOverlay';
import { PauseOverlay } from './PauseOverlay';
import { BoosterDockView, BoosterSlotState } from './BoosterDockView';
import { StorageService } from '../storage/StorageService';
import {
  ActiveBoosterId,
  BOOSTER_DEFINITIONS,
  isBoosterUnlocked,
} from '../config/boosterConfig';

export interface GameSceneOptions {
  controller: GameController;
  coinBalance?: number;
  storageService?: StorageService;
  highestUnlockedLevel?: number;
  scoreSystem?: ScoreSystem;
  audioManager?: AudioManager;
  onBackToLevels?: (() => void) | undefined;
  onRestart?: (() => void) | undefined;
  onVictory?: ((finalScore: number, stars: number) => void) | undefined;
  onDefeat?: ((reason: LossReason, finalScore: number) => void) | undefined;
}

/**
 * Root Game Scene orchestrator pinned to 540x960 logical coordinates.
 * Owns BoardView (Zone 1), SlotTrayView (Zone 2), QueueView (Zone 3), BulletView,
 * AnimationManager (tactile tweens), ParticleSystem (explosion shards),
 * ScoreSystem, AudioManager, and Progression HUD (Objective, Progress Bar, Score & Combo).
 */
export class GameScene extends Container {
  public readonly controller: GameController;
  public readonly boardView: BoardView;
  public readonly slotTrayView: SlotTrayView;
  public readonly queueView: QueueView;
  public readonly bulletView: BulletView;
  public readonly animationManager: AnimationManager;
  public readonly particleSystem: ParticleSystem;
  public readonly scoreSystem: ScoreSystem;
  public readonly audioManager?: AudioManager | undefined;

  private headerContainer: Container;
  private outerFrameGfx: Graphics;
  private coinBalanceText: Text | null = null;
  private remainingCubesText: Text | null = null;
  private comboBadge: Container | null = null;
  private comboText: Text | null = null;
  private progressBarFill: Graphics | null = null;
  private scorePopupContainer: Container;
  private scorePopupPool: Array<{ container: Container; txt: Text }> = [];
  private boosterDock: BoosterDockView | null = null;
  private storageService: StorageService | undefined;
  private highestUnlockedLevel: number;
  private currentCoinBalance: number;
  private armedBooster: ActiveBoosterId | null = null;
  private boosterUsesThisLevel: Record<ActiveBoosterId, number> = {
    magnet: 0,
    hammer: 0,
    wand: 0,
  };
  private boosterHintContainer: Container | null = null;
  private tutorialContainer: Container | null = null;
  private tutorialHand: Container | null = null;
  private tutorialTargetCol: number | null = null;
  private tutorialElapsed = 0;

  private initialTotalTargets: number = 1;
  private victoryOverlay: VictoryOverlay | null = null;
  private defeatOverlay: DefeatOverlay | null = null;
  private pauseOverlay: PauseOverlay | null = null;
  private hasHandledEndGame: boolean = false;

  public readonly onBackToLevels?: (() => void) | undefined;
  public readonly onRestart?: (() => void) | undefined;
  public readonly onVictory?: ((finalScore: number, stars: number) => void) | undefined;
  public readonly onDefeat?: ((reason: LossReason, finalScore: number) => void) | undefined;

  constructor(options: GameSceneOptions) {
    super();

    const { controller } = options;
    this.controller = controller;
    this.storageService = options.storageService;
    this.highestUnlockedLevel = options.highestUnlockedLevel ?? controller.levelData.id;
    this.currentCoinBalance = options.coinBalance ?? options.storageService?.getCoins() ?? 0;
    this.scoreSystem = options.scoreSystem ?? new ScoreSystem();
    this.audioManager = options.audioManager;
    this.onBackToLevels = options.onBackToLevels;
    this.onRestart = options.onRestart;
    this.onVictory = options.onVictory;
    this.onDefeat = options.onDefeat;

    const boardModel = controller.getBoard();
    const slotTrayModel = controller.getSlotTray();
    const queueModel = controller.getQueue();

    this.initialTotalTargets = Math.max(1, controller.getRemainingTargetUnits());

    // 1. Animation Engine & Particle System
    this.animationManager = new AnimationManager();
    this.particleSystem = new ParticleSystem();

    // 2. Outer Viewport Stage Background & Frame (540x960)
    this.outerFrameGfx = new Graphics();
    this.outerFrameGfx.rect(
      0,
      0,
      PRESENTATION_LAYOUT.logicalWidth,
      PRESENTATION_LAYOUT.logicalHeight
    );
    const stageTheme = getStageTheme(controller.levelData.id);
    this.outerFrameGfx.fill({ color: stageTheme.background });
    // Stage glow radial highlight behind the board
    this.outerFrameGfx.circle(
      PRESENTATION_LAYOUT.logicalWidth * 0.5,
      PRESENTATION_LAYOUT.logicalHeight * 0.22,
      PRESENTATION_LAYOUT.logicalWidth * 0.55
    );
    this.outerFrameGfx.fill({ color: PRESENTATION_LAYOUT.stageGlowOuter, alpha: 0.42 });
    this.outerFrameGfx.circle(
      PRESENTATION_LAYOUT.logicalWidth * 0.5,
      PRESENTATION_LAYOUT.logicalHeight * 0.22,
      PRESENTATION_LAYOUT.logicalWidth * 0.34
    );
    this.outerFrameGfx.fill({ color: PRESENTATION_LAYOUT.stageGlowInner, alpha: 0.28 });
    this.outerFrameGfx.roundRect(
      3,
      3,
      PRESENTATION_LAYOUT.logicalWidth - 6,
      PRESENTATION_LAYOUT.logicalHeight - 6,
      18
    );
    this.outerFrameGfx.stroke({ width: 1.5, color: PRESENTATION_LAYOUT.stageBorder, alpha: 0.8 });
    this.addChild(this.outerFrameGfx);

    // 3. Progression Header HUD (Coins Left, Centered Level + Progress Bar, Settings Gear Right)
    this.headerContainer = new Container();
    this.renderHeader(
      controller.levelData.id,
      controller.levelData.name,
      controller.getRemainingTargetUnits(),
      this.currentCoinBalance
    );
    this.addChild(this.headerContainer);

    // 4. Zone 1: Target Board View
    this.boardView = new BoardView({
      columns: boardModel.columns,
      rows: boardModel.rows,
      boardSurfaceColor: stageTheme.boardFrame,
    });
    this.boardView.on('cubeTap', (col: number, row: number) => {
      if (this.armedBooster === 'hammer') {
        this.executeHammerAt(col, row);
      }
    });
    this.addChild(this.boardView);

    // 5. Zone 2: Active Slot Tray View
    this.slotTrayView = new SlotTrayView({
      capacity: slotTrayModel.capacity,
    });
    this.addChild(this.slotTrayView);

    // 6. Zone 3: Shooter Queue View (Level 1 onboarding hides queue ammo until active)
    const isLevel1Onboarding =
      controller.levelData.id === 1 && !controller.levelData.name.toLowerCase().includes('scripted');
    this.queueView = new QueueView({
      columnCount: queueModel.columnCount,
      stackDepth: queueModel.stackDepth,
      hideAmmoInQueue: isLevel1Onboarding,
    });
    this.addChild(this.queueView);

    // 7. In-flight projectile layer
    this.bulletView = new BulletView();
    this.addChild(this.bulletView);

    // 8. Particle explosion layer
    this.addChild(this.particleSystem);

    // 9. Floating score popup layer
    this.scorePopupContainer = new Container();
    this.addChild(this.scorePopupContainer);

    // 10. Circular Booster Dock (mounted when at least one booster is unlocked)
    this.initBoosterDock();

    // 11. Level 1 Interactive Onboarding Sequence
    if (isLevel1Onboarding) {
      this.initLevel1Onboarding();
    }

    this.queueView.on('magnetSelect', (colIndex: number, rowIndex: number) => {
      if (this.armedBooster === 'magnet') {
        this.executeMagnetAt(colIndex, rowIndex);
      }
    });

    // Setup interactive queue dispatch with 180-220ms smooth slide and tray shake feedback
    this.queueView.on('dispatch', (colIndex: number) => {
      // Don't process input if level has ended
      if (this.victoryOverlay || this.defeatOverlay) return;

      // During Level 1 onboarding step, guide tap to the highlighted yellow shooter
      if (this.tutorialTargetCol !== null && colIndex !== this.tutorialTargetCol) {
        return;
      }

      const shooter = controller.getQueue().peekHead(colIndex);
      const targetSlot = controller.getSlotTray().getFirstVacantSlot();

      if (targetSlot === -1) {
        // Full tray feedback: 140ms horizontal shake
        this.animationManager.startTrayShake(this.slotTrayView);
        return;
      }

      if (shooter) {
        const fromX =
          this.queueView.startX + colIndex * (this.queueView.colWidth + this.queueView.colGap);
        const fromY = this.queueView.startY;
        const toX =
          this.slotTrayView.startX +
          targetSlot * (this.slotTrayView.slotSize + this.slotTrayView.slotGap) +
          3;
        const toY = this.slotTrayView.startY + 3;

        const res = controller.dispatchShooter(colIndex);
        if (res.success) {
          if (this.tutorialTargetCol === colIndex) {
            this.completeLevel1Onboarding();
          }
          this.audioManager?.playDispatch();
          this.syncFromController(controller);

          // Smooth 200ms dispatch slide (1:1 circular shooter size)
          const slideSize = Math.min(this.queueView.colWidth, this.queueView.blockHeight);
          const centeredFromX = fromX + Math.floor((this.queueView.colWidth - slideSize) / 2);
          this.animationManager.startDispatchSlide(
            this,
            shooter.color,
            shooter.ammo,
            slideSize,
            slideSize,
            centeredFromX,
            fromY,
            toX,
            toY,
            () => { }
          );
        }
      }
    });

    // Initial sync
    this.syncFromController(controller);
  }

  private renderHeader(
    levelId: number,
    levelName: string,
    initialRemaining: number,
    _initialCoinBalance: number
  ): void {
    const headerX = PRESENTATION_LAYOUT.boardBounds.x; // 16px

    // 1. Heart + Life Count (x: 16, y: 20, w: 52, h: 48)
    const heartX = 16 + 26;
    const heartY = 20 + 24;
    const heartGfx = new Graphics();
    heartGfx.moveTo(0, -11);
    heartGfx.bezierCurveTo(-10, -21, -23, -8, 0, 15);
    heartGfx.bezierCurveTo(23, -8, 10, -21, 0, -11);
    heartGfx.fill({ color: STITCH_COLORS.hudHeart });
    heartGfx.stroke({ width: 2.5, color: STITCH_COLORS.outlineDark, join: 'round' });
    heartGfx.position.set(heartX, heartY);
    this.headerContainer.addChild(heartGfx);

    const heartsCount = this.storageService ? this.storageService.getHearts() : 5;
    const heartNum = new Text({
      text: `${heartsCount}`,
      style: new TextStyle({
        fontFamily: '"Boogaloo", Impact, system-ui, sans-serif',
        fontSize: 18,
        fontWeight: '400',
        fill: 0xffffff,
        stroke: { color: 0x1b1b21, width: 3.5, join: 'round' },
      }),
    });
    heartNum.anchor.set(0.5);
    heartNum.x = heartX;
    heartNum.y = heartY - 2;
    this.headerContainer.addChild(heartNum);

    // 2. Level Pill (x: 170, y: 20, w: 180, h: 44)
    const levelPillX = 170;
    const levelPillY = 20;
    const levelPillW = 180;
    const levelPillH = 44;

    const levelPillBg = new Graphics();
    levelPillBg.roundRect(levelPillX, levelPillY + 3, levelPillW, levelPillH, 22);
    levelPillBg.fill({ color: STITCH_COLORS.boosterBlue });
    levelPillBg.roundRect(levelPillX, levelPillY, levelPillW, levelPillH, 22);
    levelPillBg.fill({ color: STITCH_COLORS.hudCream });
    this.headerContainer.addChild(levelPillBg);

    const titleText = new Text({
      text: `Level ${levelId}`,
      style: new TextStyle({
        fontFamily: '"Boogaloo", Impact, system-ui, sans-serif',
        fontSize: 24,
        fontWeight: '400',
        fill: 0x151c26,
      }),
    });
    titleText.anchor.set(0.5, 0.5);
    titleText.x = levelPillX + levelPillW / 2;
    titleText.y = levelPillY + levelPillH / 2;
    this.headerContainer.addChild(titleText);

    // Subtle progress bar beneath Level pill (y: 68..73)
    const trackW = 156;
    const trackX = levelPillX + (levelPillW - trackW) / 2;
    const trackY = 69;
    const trackBg = new Graphics();
    trackBg.roundRect(trackX, trackY, trackW, 5, 2.5);
    trackBg.fill({ color: 0x455f8b, alpha: 0.3 });
    this.headerContainer.addChild(trackBg);

    this.progressBarFill = new Graphics();
    this.headerContainer.addChild(this.progressBarFill);

    // 3. Cube Counter (x: 368, y: 24, w: 96, h: 36)
    const clusterX = 368;
    const clusterY = 24 + 6;
    const clusterGfx = new Graphics();
    clusterGfx.roundRect(clusterX, clusterY, 11, 11, 3);
    clusterGfx.fill({ color: 0x3aa5f5 });
    clusterGfx.roundRect(clusterX + 13, clusterY, 11, 11, 3);
    clusterGfx.fill({ color: 0xffc531 });
    clusterGfx.roundRect(clusterX, clusterY + 13, 11, 11, 3);
    clusterGfx.fill({ color: 0xf2f4fa });
    clusterGfx.roundRect(clusterX + 13, clusterY + 13, 11, 11, 3);
    clusterGfx.fill({ color: 0x8f86e8 });
    this.headerContainer.addChild(clusterGfx);

    this.remainingCubesText = new Text({
      text: `${initialRemaining}`,
      style: new TextStyle({
        fontFamily: '"Boogaloo", Impact, system-ui, sans-serif',
        fontSize: 24,
        fontWeight: '400',
        fill: 0xffffff,
        stroke: { color: 0x1b1b21, width: 4, join: 'round' },
      }),
    });
    this.remainingCubesText.anchor.set(0, 0.5);
    this.remainingCubesText.x = clusterX + 30;
    this.remainingCubesText.y = 24 + 18;
    this.headerContainer.addChild(this.remainingCubesText);

    // 4. Pause Button (x: 476, y: 20, w: 48, h: 48)
    const settingsBtn = new Container();
    settingsBtn.label = 'settingsButton';
    settingsBtn.pivot.set(24, 24);
    settingsBtn.x = 476 + 24;
    settingsBtn.y = 20 + 24;
    settingsBtn.eventMode = 'static';
    settingsBtn.cursor = 'pointer';

    const settingsBtnBg = new Graphics();
    const renderSettingsBtn = (hover = false) => {
      settingsBtnBg.clear();
      settingsBtnBg.circle(24, 26, 22);
      settingsBtnBg.fill({ color: 0x1b1b21, alpha: 0.2 });
      settingsBtnBg.circle(24, 24, 22);
      settingsBtnBg.fill({ color: hover ? 0x3aa5f5 : 0x4f86e0 });
      settingsBtnBg.stroke({ width: 2.5, color: 0xffffff });

      // Pause bars icon
      settingsBtnBg.roundRect(16.5, 15, 5.5, 18, 2.5);
      settingsBtnBg.roundRect(26, 15, 5.5, 18, 2.5);
      settingsBtnBg.fill({ color: 0xffffff });
    };
    renderSettingsBtn(false);
    settingsBtn.addChild(settingsBtnBg);

    settingsBtn.on('pointerover', () => renderSettingsBtn(true));
    settingsBtn.on('pointerout', () => {
      renderSettingsBtn(false);
      this.animationManager.animateButtonPress(settingsBtn, false);
    });
    settingsBtn.on('pointerdown', () => {
      this.animationManager.animateButtonPress(settingsBtn, true, 0.95, 0.92);
    });
    settingsBtn.on('pointerup', () => {
      this.animationManager.animateButtonPress(settingsBtn, false);
      this.showPauseOverlay(levelId, levelName);
    });
    settingsBtn.on('pointerupoutside', () => {
      this.animationManager.animateButtonPress(settingsBtn, false);
    });

    this.headerContainer.addChild(settingsBtn);

    // Combo pill (floating cleanly below heart when active)
    this.comboBadge = new Container();
    this.comboBadge.pivot.set(34, 9);
    this.comboBadge.x = headerX + 34;
    this.comboBadge.y = 70;
    this.comboBadge.visible = false;

    const comboBg = new Graphics();
    comboBg.roundRect(0, 0, 68, 18, 9);
    comboBg.fill({ color: 0xf59e0b });
    comboBg.stroke({ width: 1, color: 0xd97706 });
    this.comboBadge.addChild(comboBg);

    this.comboText = new Text({
      text: 'x1.0 COMBO',
      style: new TextStyle({
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: 9,
        fontWeight: '900',
        fill: 0xffffff,
      }),
    });
    this.comboText.anchor.set(0.5);
    this.comboText.x = 34;
    this.comboText.y = 9;
    this.comboBadge.addChild(this.comboText);

    this.headerContainer.addChild(this.comboBadge);
  }

  private updateProgressBar(remaining: number): void {
    if (!this.progressBarFill) return;
    const levelPillX = 170;
    const levelPillW = 180;
    const trackW = 156;
    const trackX = levelPillX + (levelPillW - trackW) / 2;
    const trackY = 69;

    const cleared = Math.max(0, this.initialTotalTargets - remaining);
    const progress = Math.min(1, Math.max(0, cleared / this.initialTotalTargets));
    const fillW = progress > 0 ? Math.max(6, trackW * progress) : 0;

    this.progressBarFill.clear();
    if (fillW > 0) {
      this.progressBarFill.roundRect(trackX, trackY, fillW, 5, 2.5);
      this.progressBarFill.fill({ color: 0xffc531 });
    }
  }

  public setFastMode(enabled: boolean): void {
    this.animationManager.setFastMode(enabled);
    this.particleSystem.setFastMode(enabled);
    this.boardView.setFastMode(enabled);
    this.slotTrayView.setFastMode(enabled);
    this.queueView.setFastMode(enabled);
  }

  public isFastMode(): boolean {
    return this.animationManager.isFastMode();
  }

  private spawnScorePopup(
    x: number,
    y: number,
    text: string,
    isCombo: boolean,
    chainStep = 0
  ): void {
    let entry = this.scorePopupPool.pop();
    if (!entry) {
      const container = new Container();
      const txt = new Text({
        text,
        style: new TextStyle({
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: 15,
          fontWeight: '900',
          fill: 0x38bdf8,
          stroke: { color: 0x0f172a, width: 3 },
        }),
      });
      txt.anchor.set(0.5);
      container.addChild(txt);
      entry = { container, txt };
    }

    const { container: popup, txt } = entry;
    txt.text = text;
    txt.style.fill = isCombo ? 0xf59e0b : 0x38bdf8;
    const baseScale = isCombo ? Math.min(1.22, 1.04 + chainStep * 0.03) : 0.96;

    popup.position.set(x, y);
    popup.scale.set(baseScale * 0.92);
    popup.alpha = 1;
    popup.visible = true;
    this.scorePopupContainer.addChild(popup);

    const startY = y;
    const dur = this.animationManager.isFastMode() ? 0.16 : 0.3;
    this.animationManager.addTween(
      dur,
      (rawP) => {
        const p = AnimationManager.easeOut(rawP);
        popup.y = startY - p * 24;
        popup.scale.set(baseScale * (0.92 + 0.08 * p));
        popup.alpha = Math.max(0, 1 - rawP * rawP);
      },
      () => {
        this.scorePopupContainer.removeChild(popup);
        popup.visible = false;
        if (this.scorePopupPool.length < 24) {
          this.scorePopupPool.push(entry);
        } else {
          popup.destroy({ children: true });
        }
      },
      popup
    );
  }

  /**
   * Dispatches simulation events to visual particle explosions, score system, and overlays.
   */
  public handleGameEvents(events: GameEvent[]): void {
    for (const evt of events) {
      if (evt.type === 'SHOOTER_DISPATCHED') {
        this.audioManager?.playDispatch();
      } else if (evt.type === 'SHOOTERS_MERGED') {
        this.slotTrayView.playMergeAnimation(evt.mergedSlotIndex, evt.clearedSlotIndices, evt.color);
        const pos = this.slotTrayView.getSlotPosition(evt.mergedSlotIndex);
        const half = this.slotTrayView.getShooterSize() / 2;
        this.particleSystem.spawnCubeExplosion(pos.x + half, pos.y + half, evt.color, 12, 2);
      } else if (evt.type === 'BULLET_FIRED') {
        this.audioManager?.playFire();

        const slotPos = this.slotTrayView.getSlotPosition(evt.slotIndex);
        const half = this.slotTrayView.getShooterSize() / 2;
        const sx = slotPos.x + half;
        const sy = slotPos.y + half;
        const tx =
          this.boardView.gridStartX +
          evt.targetX * (this.boardView.tileSize + this.boardView.gap) +
          this.boardView.tileSize / 2;
        const ty =
          this.boardView.gridStartY +
          evt.targetY * (this.boardView.tileSize + this.boardView.gap) +
          this.boardView.tileSize / 2;

        const angle = Math.atan2(ty - sy, tx - sx) + Math.PI / 2;
        this.slotTrayView.aimAndRecoil(evt.slotIndex, angle);

        const clamped = Math.max(-0.65, Math.min(0.65, angle));
        const muzzleX = sx + Math.sin(clamped) * half * 0.85;
        const muzzleY = sy - Math.cos(clamped) * half * 0.85;
        this.particleSystem.spawnMuzzleFlash(muzzleX, muzzleY, clamped, evt.color);
      } else if (evt.type === 'MAGNET_ACTIVATED') {
        this.animationManager.startMagnetPulse(this.boardView);
        const mx =
          this.boardView.gridStartX +
          evt.centerCol * (this.boardView.tileSize + this.boardView.gap) +
          this.boardView.tileSize / 2;
        const my =
          this.boardView.gridStartY +
          evt.centerRow * (this.boardView.tileSize + this.boardView.gap) +
          this.boardView.tileSize / 2;
        this.particleSystem.spawnCubeExplosion(mx, my, 'white', 10, 2);
        this.animationManager.startMagnetFieldRings(this, mx, my, () => {
          this.particleSystem.spawnCubeExplosion(mx, my, 'white', 8, 1.5);
        });
      } else if (evt.type === 'DISCS_ATTRACTED') {
        for (const m of evt.movements) {
          const sx =
            this.boardView.gridStartX +
            m.fromCol * (this.boardView.tileSize + this.boardView.gap) +
            this.boardView.tileSize / 2;
          const sy =
            this.boardView.gridStartY +
            m.fromRow * (this.boardView.tileSize + this.boardView.gap) +
            this.boardView.tileSize / 2;
          this.particleSystem.spawnCubeExplosion(sx, sy, m.color, 4, 0);
        }
      } else if (evt.type === 'MAGNET_EXPIRED') {
        this.animationManager.startMagnetExpire(this.boardView);
      } else if (evt.type === 'CUBES_MERGED') {
        this.boardView.triggerCubeMerge(evt.mergedIds, evt.replacementCube);
        const mx =
          this.boardView.gridStartX +
          evt.replacementCube.col * (this.boardView.tileSize + this.boardView.gap) +
          this.boardView.tileSize / 2;
        const my =
          this.boardView.gridStartY +
          evt.replacementCube.row * (this.boardView.tileSize + this.boardView.gap) +
          this.boardView.tileSize / 2;
        this.particleSystem.spawnCubeExplosion(mx, my, evt.color, 8, 1);
      } else if (evt.type === 'CUBE_DESTROYED') {
        const result = this.scoreSystem.onCubeDestroyed(evt.tick, false);
        const chainStep = Math.min(6, Math.max(0, Math.round((result.comboMultiplier - 1.0) * 5)));

        if (evt.droppedKey) {
          this.audioManager?.playKeyCollected();
        } else {
          this.audioManager?.playCubeDestroyed(result.comboMultiplier);
        }

        const cx =
          this.boardView.gridStartX +
          evt.col * (this.boardView.tileSize + this.boardView.gap) +
          this.boardView.tileSize / 2;
        const cy =
          this.boardView.gridStartY +
          evt.row * (this.boardView.tileSize + this.boardView.gap) +
          this.boardView.tileSize / 2;

        this.particleSystem.spawnCubeExplosion(cx, cy, evt.color, 12, chainStep);

        if (chainStep >= 3) {
          this.animationManager.startMicroShake(this.boardView, Math.min(3.5, 1.5 + chainStep * 0.35), 0.09);
        }

        const popupText =
          result.comboMultiplier > 1.0
            ? `+${result.totalAwarded} (x${result.comboMultiplier})`
            : `+${result.totalAwarded}`;
        this.spawnScorePopup(cx, cy, popupText, result.comboMultiplier > 1.0, chainStep);

        if (this.comboBadge && this.comboText) {
          if (result.comboMultiplier > 1.0) {
            const wasHidden = !this.comboBadge.visible;
            this.comboBadge.visible = true;
            this.comboText.text = `x${result.comboMultiplier.toFixed(1)} COMBO`;
            if (!this.animationManager.isFastMode()) {
              const targetScale = Math.min(1.22, 1.08 + chainStep * 0.025);
              this.animationManager.addTween(
                0.14,
                (rawP) => {
                  if (!this.comboBadge) return;
                  const p = AnimationManager.easeOut(rawP);
                  const s = wasHidden
                    ? 0.9 + 0.1 * p
                    : targetScale - (targetScale - 1.0) * p;
                  this.comboBadge.scale.set(s);
                },
                () => {
                  this.comboBadge?.scale.set(1);
                },
                this.comboBadge
              );
            }
          } else {
            this.comboBadge.visible = false;
            this.comboBadge.scale.set(1);
          }
        }
      } else if (evt.type === 'CUBE_DAMAGED') {
        this.audioManager?.playImpact();
        this.boardView.triggerCubeHit(evt.cubeId);

        const hx =
          this.boardView.gridStartX +
          evt.col * (this.boardView.tileSize + this.boardView.gap) +
          this.boardView.tileSize / 2;
        const hy =
          this.boardView.gridStartY +
          evt.row * (this.boardView.tileSize + this.boardView.gap) +
          this.boardView.tileSize / 2;

        this.particleSystem.spawnImpactFlash(hx, hy, evt.color);
        this.scoreSystem.onCubeDamaged(evt.damage, evt.tick);
      } else if (evt.type === 'COLUMN_UNLOCKED') {
        this.audioManager?.playColumnUnlocked();
      } else if (evt.type === 'SHOOTER_DEPLETED') {
        const pos = this.slotTrayView.getSlotPosition(evt.slotIndex);
        const size = this.slotTrayView.getShooterSize();
        const color = evt.color ?? 'blue';
        this.animationManager.startShooterDepletionBounce(
          this,
          color,
          size,
          size,
          pos.x,
          pos.y
        );
      } else if (evt.type === 'LEVEL_WON') {
        if (this.hasHandledEndGame) return;
        this.hasHandledEndGame = true;

        // Calculate remaining queue ammo
        let remainingAmmo = 0;
        for (const col of this.controller.getQueue().getAllColumns()) {
          for (const s of col.shooters) {
            remainingAmmo += s.ammo;
          }
        }
        for (const slot of this.controller.getSlotTray().getOccupiedSlots()) {
          remainingAmmo += slot.shooter?.ammo ?? 0;
        }

        this.scoreSystem.calculateCompletionBonus(evt.totalTicks, remainingAmmo);

        const finalScore = this.scoreSystem.getScore();
        const lvlData = this.controller.levelData as any;
        const targetTwo = typeof lvlData?.targetScoreTwoStars === 'number' ? lvlData.targetScoreTwoStars : 2500;
        const targetThree = typeof lvlData?.targetScoreThreeStars === 'number' ? lvlData.targetScoreThreeStars : 4000;
        const stars = this.scoreSystem.calculateStars(targetTwo, targetThree);
        this.audioManager?.playVictory();
        this.onVictory?.(finalScore, stars);
      } else if (evt.type === 'LEVEL_LOST') {
        if (this.hasHandledEndGame) return;
        this.hasHandledEndGame = true;

        this.audioManager?.playDefeat();
        this.onDefeat?.(evt.reason, this.scoreSystem.getScore());
      }
    }
  }

  public showVictoryOverlay(options: {
    levelId: number;
    score: number;
    bestScore: number;
    stars: number;
    isNewHigh: boolean;
    coinsAwarded: number;
    coinBalance: number;
    hasNextLevel: boolean;
    onNextLevel: () => void;
    onReplay: () => void;
    onGoToLevels: () => void;
  }): void {
    if (this.victoryOverlay) return;
    this.victoryOverlay = new VictoryOverlay({
      ...options,
      fastMode: this.isFastMode(),
    });
    this.addChild(this.victoryOverlay);
  }

  public showDefeatOverlay(options: {
    levelId: number;
    reason: LossReason;
    score: number;
    remainingHearts?: number;
    onRetry: () => void;
    onGoToLevels: () => void;
  }): void {
    if (this.defeatOverlay) return;
    this.defeatOverlay = new DefeatOverlay({
      ...options,
      fastMode: this.isFastMode(),
    });
    this.addChild(this.defeatOverlay);
  }

  public showPauseOverlay(levelId?: number, levelName?: string): void {
    if (this.pauseOverlay || this.victoryOverlay || this.defeatOverlay) return;
    const lvlId = levelId ?? this.controller.levelData.id;
    const lvlName = levelName ?? (this.controller.levelData as any).name ?? 'Stage';

    this.pauseOverlay = new PauseOverlay({
      levelId: lvlId,
      levelName: lvlName,
      audioManager: this.audioManager,
      fastMode: this.isFastMode(),
      onResume: () => {
        if (this.pauseOverlay) {
          this.removeChild(this.pauseOverlay);
          this.pauseOverlay.destroy({ children: true });
          this.pauseOverlay = null;
        }
      },
      onRestart: () => {
        if (this.pauseOverlay) {
          this.removeChild(this.pauseOverlay);
          this.pauseOverlay.destroy({ children: true });
          this.pauseOverlay = null;
        }
        this.onRestart?.();
      },
      onGoToLevels: () => {
        if (this.pauseOverlay) {
          this.removeChild(this.pauseOverlay);
          this.pauseOverlay.destroy({ children: true });
          this.pauseOverlay = null;
        }
        this.onBackToLevels?.();
      },
    });
    this.addChild(this.pauseOverlay);
  }

  /**
   * Synchronizes visual elements with controller state on fixed tick boundary.
   */
  public syncFromController(controller: GameController): void {
    this.boardView.update(controller.getBoard().getAllCubes());
    this.slotTrayView.update(controller.getSlotTray().getAllSlots());
    this.queueView.update(controller.getQueue().getAllColumns());
    this.bulletView.update(
      controller.getBulletSystem().getActiveBullets(),
      this.boardView,
      this.slotTrayView,
      this.particleSystem
    );

    const remaining = controller.getRemainingTargetUnits();
    this.updateProgressBar(remaining);
    if (this.remainingCubesText) {
      this.remainingCubesText.text = `${remaining}`;
    }
  }

  public updateCoinBalance(balance: number): void {
    const increased = balance > this.currentCoinBalance;
    this.currentCoinBalance = balance;
    if (!this.coinBalanceText) return;
    this.coinBalanceText.text = `${this.formatCoinCount(balance)} coins`;

    if (increased) {
      const txt = this.coinBalanceText;
      this.animationManager.addTween(
        0.25,
        (progress) => {
          const eased = AnimationManager.easeOut(progress);
          const s = 1 + 0.4 * Math.sin(eased * Math.PI);
          txt.scale.set(s, s);
        },
        () => {
          txt.scale.set(1, 1);
        },
        txt
      );
    }
  }

  private formatCoinCount(balance: number): string {
    const safeBalance = Number.isFinite(balance) ? Math.max(0, Math.floor(balance)) : 0;
    return new Intl.NumberFormat(undefined, {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(safeBalance);
  }

  /**
   * Advances continuous tween and particle animations on variable rendering frame.
   */
  public updateAnimations(deltaSeconds: number): void {
    this.scoreSystem.updateTick(this.controller.getTotalTicks());
    this.animationManager.update(deltaSeconds);
    this.particleSystem.update(deltaSeconds);
    this.boardView.updateAnimations(deltaSeconds);

    const firingSlots = new Set<number>();
    for (const b of this.controller.getBulletSystem().getActiveBullets()) {
      firingSlots.add(b.slotIndex);
    }
    this.slotTrayView.updateAimAnimations(deltaSeconds, firingSlots);
    this.queueView.updateAnimations(deltaSeconds);

    if (this.tutorialHand) {
      this.tutorialElapsed += deltaSeconds;
      const baseY = (this.tutorialHand as any)._baseY ?? this.tutorialHand.y;
      (this.tutorialHand as any)._baseY = baseY;
      this.tutorialHand.y = baseY + Math.sin(this.tutorialElapsed * 5.2) * 6;
    }

    if (this.pauseOverlay) {
      this.pauseOverlay.update(deltaSeconds);
    }
    if (this.victoryOverlay) {
      this.victoryOverlay.update(deltaSeconds);
    }
    if (this.defeatOverlay) {
      this.defeatOverlay.update(deltaSeconds);
    }
  }

  private getBoosterStates(): BoosterSlotState[] {
    const levelId = this.controller.levelData.id;
    const ids: ActiveBoosterId[] = ['magnet', 'hammer', 'wand'];
    return ids.map((id) => {
      const def = BOOSTER_DEFINITIONS[id];
      const unlocked = isBoosterUnlocked(id, levelId, this.highestUnlockedLevel);
      const count = this.storageService ? this.storageService.getBoosterCount(id) : 1;
      return {
        id,
        unlocked,
        count,
        usedThisLevel: this.boosterUsesThisLevel[id],
        maxUsesPerLevel: def.maxUsesPerLevel,
        armed: this.armedBooster === id,
      };
    });
  }

  private initBoosterDock(): void {
    const states = this.getBoosterStates();
    if (!states.some((s) => s.unlocked)) {
      return;
    }

    this.boosterDock = new BoosterDockView({
      boosters: states,
      onTriggerBooster: (id) => this.handleBoosterTrigger(id),
    });
    this.addChild(this.boosterDock);
  }

  private refreshBoosterDock(): void {
    if (!this.boosterDock) return;
    this.boosterDock.updateBoosters(this.getBoosterStates());
  }

  private handleBoosterTrigger(id: ActiveBoosterId): void {
    if (this.victoryOverlay || this.defeatOverlay || this.pauseOverlay) return;

    const def = BOOSTER_DEFINITIONS[id];
    if (!isBoosterUnlocked(id, this.controller.levelData.id, this.highestUnlockedLevel)) return;
    if (this.boosterUsesThisLevel[id] >= def.maxUsesPerLevel) return;

    if (this.storageService && this.storageService.getBoosterCount(id) <= 0) {
      if (this.storageService.spendCoins(def.coinCost)) {
        this.storageService.addBooster(id, 1);
        this.updateCoinBalance(this.storageService.getCoins());
        this.refreshBoosterDock();
      } else {
        this.animationManager.startTrayShake(this.boosterDock!);
      }
      return;
    }

    if (id === 'hammer') {
      this.queueView.setMagnetTargeting(false);
      this.armedBooster = this.armedBooster === 'hammer' ? null : 'hammer';
      this.boardView.setHammerTargeting(
        this.armedBooster === 'hammer',
        this.controller.getBoard().getAllCubes()
      );
      this.setBoosterHint(
        this.armedBooster === 'hammer' ? 'HAMMER — Tap on any color you want' : null,
        0xfacc15
      );
      this.refreshBoosterDock();
      return;
    }

    if (id === 'magnet') {
      this.boardView.setHammerTargeting(false, this.controller.getBoard().getAllCubes());
      this.armedBooster = this.armedBooster === 'magnet' ? null : 'magnet';
      this.queueView.setMagnetTargeting(this.armedBooster === 'magnet');
      this.setBoosterHint(
        this.armedBooster === 'magnet'
          ? "MAGNET BOOSTER — PICK ANY SHOOTER, EVEN IF IT'S LOCKED"
          : null,
        0x38bdf8
      );
      this.syncFromController(this.controller);
      this.refreshBoosterDock();
      return;
    }

    const res = this.controller.useWandBooster();

    if (res.success) {
      this.storageService?.consumeBooster(id);
      this.boosterUsesThisLevel[id] += 1;
      if (id === 'wand') {
        const cx = this.boardView.gridStartX + (this.boardView.tileSize + this.boardView.gap) * 4;
        const cy = this.boardView.gridStartY + (this.boardView.tileSize + this.boardView.gap) * 4;
        this.animationManager.startWandCast(this, cx, cy, () => {
          this.particleSystem.spawnCubeExplosion(cx, cy, 'cyan', 12, 1.8);
        });
      }
      this.handleGameEvents(res.events);
      this.syncFromController(this.controller);
      this.refreshBoosterDock();
    }
  }

  private executeMagnetAt(colIndex: number, rowIndex: number): void {
    if (this.armedBooster !== 'magnet') return;
    const res = this.controller.useMagnetQueueBooster(colIndex, rowIndex);
    if (res.success) {
      const colX =
        this.queueView.startX +
        colIndex * (this.queueView.colWidth + this.queueView.colGap) +
        this.queueView.colWidth / 2;
      const fromY =
        this.queueView.startY +
        rowIndex * (this.queueView.blockHeight + this.queueView.rowGap) +
        this.queueView.blockHeight / 2;
      const toY = this.queueView.startY + this.queueView.blockHeight / 2;

      this.animationManager.startMagnetQueuePull(this, colX, fromY, colX, toY, () => {
        this.particleSystem.spawnCubeExplosion(colX, toY, 'cyan', 8, 1.4);
      });

      this.storageService?.consumeBooster('magnet');
      this.boosterUsesThisLevel.magnet += 1;
      this.armedBooster = null;
      this.queueView.setMagnetTargeting(false);
      this.setBoosterHint(null);
      this.handleGameEvents(res.events);
      this.syncFromController(this.controller);
      this.refreshBoosterDock();
    }
  }

  private executeHammerAt(col: number, row: number): void {
    if (this.armedBooster !== 'hammer') return;
    const res = this.controller.useHammerBooster(col, row);
    if (res.success) {
      const tx =
        this.boardView.gridStartX +
        col * (this.boardView.tileSize + this.boardView.gap) +
        this.boardView.tileSize / 2;
      const ty =
        this.boardView.gridStartY +
        row * (this.boardView.tileSize + this.boardView.gap) +
        this.boardView.tileSize / 2;

      const hammerEvent = res.events.find(
        (e): e is HammerColorClearedEvent => e.type === 'HAMMER_COLOR_CLEARED'
      );
      const clearedColor = hammerEvent?.color ?? 'yellow';
      const impactPoints = (hammerEvent?.clearedPositions ?? [{ col, row }]).map((pos) => ({
        x:
          this.boardView.gridStartX +
          pos.col * (this.boardView.tileSize + this.boardView.gap) +
          this.boardView.tileSize / 2,
        y:
          this.boardView.gridStartY +
          pos.row * (this.boardView.tileSize + this.boardView.gap) +
          this.boardView.tileSize / 2,
      }));
      const shockwaveHex = getColorDef(clearedColor).primary;

      this.animationManager.startHammerStrike(
        this,
        tx,
        ty,
        this.boardView,
        () => {
          for (const pt of impactPoints) {
            this.particleSystem.spawnCubeExplosion(pt.x, pt.y, clearedColor, 8, 1.8);
          }
        },
        impactPoints,
        shockwaveHex
      );
      this.storageService?.consumeBooster('hammer');
      this.boosterUsesThisLevel.hammer += 1;
      this.armedBooster = null;
      this.boardView.setHammerTargeting(false, this.controller.getBoard().getAllCubes());
      this.setBoosterHint(null);
      this.handleGameEvents(res.events);
      this.syncFromController(this.controller);
      this.refreshBoosterDock();
    }
  }

  public cancelArmedBooster(): void {
    if (!this.armedBooster) return;
    this.armedBooster = null;
    this.boardView.setHammerTargeting(false, this.controller.getBoard().getAllCubes());
    this.queueView.setMagnetTargeting(false);
    this.setBoosterHint(null);
    this.syncFromController(this.controller);
    this.refreshBoosterDock();
  }

  private setBoosterHint(message: string | null, accentColor: number = 0xfacc15): void {
    if (this.boosterHintContainer) {
      this.removeChild(this.boosterHintContainer);
      this.boosterHintContainer.destroy({ children: true });
      this.boosterHintContainer = null;
    }
    if (!message) return;

    const hint = new Container();
    hint.label = 'boosterTargetingBanner';
    const w = PRESENTATION_LAYOUT.logicalWidth;
    const cancelSize = 26;
    const padLeft = 14;
    const padRight = 8;
    const gap = 10;

    const txt = new Text({
      text: message,
      style: new TextStyle({
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: 11.5,
        fontWeight: '800',
        fill: 0xf8fafc,
      }),
    });
    txt.label = 'boosterTargetingText';

    const estimatedTextWidth = Math.ceil(message.length * 6.6);
    const pillW = Math.min(w - 24, Math.max(260, padLeft + estimatedTextWidth + gap + cancelSize + padRight));
    const pillH = 34;
    hint.x = Math.floor((w - pillW) / 2);
    hint.y = PRESENTATION_LAYOUT.trayBounds.y - 38;

    const bg = new Graphics();
    bg.roundRect(0, 0, pillW, pillH, pillH / 2);
    bg.fill({ color: 0x0f172a, alpha: 0.92 });
    bg.stroke({ width: 2, color: accentColor });
    hint.addChild(bg);

    txt.anchor.set(0, 0.5);
    txt.x = padLeft;
    txt.y = pillH / 2;
    hint.addChild(txt);

    // Red X cancellation control
    const cancelBtn = new Container();
    cancelBtn.label = 'boosterCancelButton';
    const cx = pillW - padRight - cancelSize / 2;
    const cy = pillH / 2;
    cancelBtn.x = cx;
    cancelBtn.y = cy;
    cancelBtn.eventMode = 'static';
    cancelBtn.cursor = 'pointer';

    const r = cancelSize / 2;
    const cancelBg = new Graphics();
    const drawCancel = (hover = false) => {
      cancelBg.clear();
      cancelBg.circle(0, 0, r);
      cancelBg.fill({ color: hover ? 0xdc2626 : 0xef4444 });
      cancelBg.stroke({ width: 1.5, color: 0xffffff });
      cancelBg.moveTo(-4.5, -4.5);
      cancelBg.lineTo(4.5, 4.5);
      cancelBg.moveTo(4.5, -4.5);
      cancelBg.lineTo(-4.5, 4.5);
      cancelBg.stroke({ width: 2.2, color: 0xffffff });
    };
    drawCancel(false);
    cancelBtn.addChild(cancelBg);

    cancelBtn.on('pointerover', () => drawCancel(true));
    cancelBtn.on('pointerout', () => {
      drawCancel(false);
      cancelBtn.scale.set(1);
    });
    cancelBtn.on('pointerdown', () => {
      cancelBtn.scale.set(0.92);
    });
    cancelBtn.on('pointerup', () => {
      cancelBtn.scale.set(1);
      this.cancelArmedBooster();
    });
    cancelBtn.on('pointerupoutside', () => {
      cancelBtn.scale.set(1);
    });

    hint.addChild(cancelBtn);

    this.boosterHintContainer = hint;
    this.addChild(hint);
  }

  private initLevel1Onboarding(): void {
    const columns = this.controller.getQueue().getAllColumns();
    let targetCol = -1;
    let targetShooterId: string | null = null;

    for (let c = 0; c < columns.length; c++) {
      const head = columns[c].shooters[0];
      if (head && head.color === 'yellow' && !columns[c].isLocked) {
        targetCol = c;
        targetShooterId = head.id;
        break;
      }
    }

    if (targetCol === -1 || !targetShooterId) return;

    this.tutorialTargetCol = targetCol;
    this.queueView.setHighlightShooter(targetShooterId);

    const tutorial = new Container();
    tutorial.label = 'level1Tutorial';

    const colCenterX =
      this.queueView.startX +
      targetCol * (this.queueView.colWidth + this.queueView.colGap) +
      this.queueView.colWidth / 2;
    const headTopY = this.queueView.startY;

    // "Tap to Select" prompt pill above the highlighted yellow shooter
    const pillW = 128;
    const pillH = 30;
    const promptX = Math.max(16, Math.min(PRESENTATION_LAYOUT.logicalWidth - pillW - 16, colCenterX - pillW / 2));
    const promptY = headTopY - 46;

    const promptBg = new Graphics();
    promptBg.roundRect(promptX, promptY + 2, pillW, pillH, 15);
    promptBg.fill({ color: PRESENTATION_LAYOUT.softShadow, alpha: 0.22 });
    promptBg.roundRect(promptX, promptY, pillW, pillH, 15);
    promptBg.fill({ color: 0xffffff });
    promptBg.stroke({ width: 2, color: 0xfacc15 });
    tutorial.addChild(promptBg);

    const promptText = new Text({
      text: 'Tap to Select',
      style: new TextStyle({
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: 13,
        fontWeight: '900',
        fill: PRESENTATION_LAYOUT.textDark,
      }),
    });
    promptText.anchor.set(0.5);
    promptText.x = promptX + pillW / 2;
    promptText.y = promptY + pillH / 2;
    tutorial.addChild(promptText);

    // Animated pointer hand below/pointing to the yellow shooter
    const hand = new Container();
    hand.label = 'tutorialHand';
    hand.x = colCenterX + 12;
    hand.y = headTopY + this.queueView.blockHeight + 10;

    const handGfx = new Graphics();
    // Drop shadow
    handGfx.circle(2, 4, 13);
    handGfx.fill({ color: PRESENTATION_LAYOUT.softShadow, alpha: 0.25 });
    // Palm & index finger pointing up-left
    handGfx.roundRect(-6, -18, 10, 22, 5);
    handGfx.circle(0, 8, 12);
    handGfx.fill({ color: 0xfffbeb });
    handGfx.stroke({ width: 2, color: 0x1e293b });
    hand.addChild(handGfx);

    this.tutorialHand = hand;
    tutorial.addChild(hand);

    this.tutorialContainer = tutorial;
    this.addChild(tutorial);
  }

  private completeLevel1Onboarding(): void {
    this.tutorialTargetCol = null;
    this.queueView.setHighlightShooter(null);
    if (this.tutorialContainer) {
      this.removeChild(this.tutorialContainer);
      this.tutorialContainer.destroy({ children: true });
      this.tutorialContainer = null;
      this.tutorialHand = null;
    }
  }

  /**
   * Cleans up scene resources, active tweens, and pooled particle instances.
   */
  public override destroy(options?: any): void {
    this.animationManager.clear();
    this.particleSystem.clear();
    super.destroy(options);
  }
}
