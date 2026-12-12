import { Container, Graphics, Text, TextStyle, BitmapText } from 'pixi.js';
import { QueueColumnDef, ShooterDef } from '../core/types';
import { GraphicAssets } from './GraphicAssets';
import { PRESENTATION_LAYOUT } from './theme';
import { AnimationManager } from './AnimationManager';

export interface QueueViewOptions {
  columnCount: number;
  stackDepth?: number;
  colGap?: number;
  rowGap?: number;
  hideAmmoInQueue?: boolean;
}

interface QueueMotionState {
  startY: number;
  targetY: number;
  startScale: number;
  targetScale: number;
  startAlpha: number;
  targetAlpha: number;
  delay: number;
  elapsed: number;
  duration: number;
  isAnimating: boolean;
}

/**
 * Procedural Queue View rendering waiting shooters in configurable columns.
 * Highlights accessible head shooters, supports mystery reveal blocks,
 * and renders padlocks on locked columns.
 * Styled as a light conveyor staging dock with recessed column guide tracks.
 */
export class QueueView extends Container {
  public readonly columnCount: number;
  public readonly stackDepth: number;
  public readonly colWidth: number;
  public readonly blockHeight: number;
  public readonly colGap: number;
  public readonly rowGap: number;
  public readonly startX: number;
  public readonly startY: number;

  private backgroundGfx: Graphics;
  private columnsContainer: Container;
  private padlockSprites = new Map<number, Container>();
  private shooterSprites = new Map<string, Container>();
  private motionStates = new Map<string, QueueMotionState>();
  private activeIdsScratch = new Set<string>();
  private initialized = false;
  private fastMode = false;
  private eyeEntries: Array<{
    eyesContainer: Container;
    leftPupil: Graphics;
    rightPupil: Graphics;
    phase: number;
  }> = [];
  private hideAmmoInQueue: boolean;
  private highlightShooterId: string | null = null;
  private magnetTargeting = false;
  private lastColumns: ReadonlyArray<Readonly<QueueColumnDef>> | null = null;
  private animElapsed = 0;

  public setFastMode(enabled: boolean): void {
    this.fastMode = enabled;
  }

  constructor(options: QueueViewOptions) {
    super();
    this.columnCount = options.columnCount;
    this.stackDepth = options.stackDepth ?? 4;
    this.colGap = options.colGap ?? 12;
    this.rowGap = options.rowGap ?? 8;
    this.hideAmmoInQueue = options.hideAmmoInQueue ?? false;

    const bounds = PRESENTATION_LAYOUT.queueBounds;

    // Dynamic column width calculation
    const availableW = bounds.width - 24;
    this.colWidth = Math.floor((availableW - this.colGap * (this.columnCount - 1)) / this.columnCount);
    this.blockHeight = 52;

    const totalGridW = this.columnCount * this.colWidth + (this.columnCount - 1) * this.colGap;
    this.startX = bounds.x + Math.floor((bounds.width - totalGridW) / 2);
    this.startY = bounds.y + 8;

    // Cardless Queue Layout on Sky-Blue Canvas (Original VOODOO Style)
    this.backgroundGfx = new Graphics();
    // Subtle translucent lavender/purple pill strip behind the front-most active row
    if (this.columnCount > 0) {
      const stripPadX = 14;
      const stripPadY = 7;
      const shooterSize = Math.min(this.colWidth, this.blockHeight);
      const firstX = this.startX + Math.floor((this.colWidth - shooterSize) / 2) - stripPadX;
      const lastX =
        this.startX +
        (this.columnCount - 1) * (this.colWidth + this.colGap) +
        Math.floor((this.colWidth - shooterSize) / 2) +
        shooterSize +
        stripPadX;
      this.backgroundGfx.roundRect(
        firstX,
        this.startY - stripPadY,
        lastX - firstX,
        this.blockHeight + stripPadY * 2,
        18
      );
      this.backgroundGfx.fill({ color: 0x7c3fe8, alpha: 0.24 });
      this.backgroundGfx.stroke({ width: 1.5, color: 0xffffff, alpha: 0.28 });
    }

    this.addChild(this.backgroundGfx);

    this.columnsContainer = new Container();
    this.addChild(this.columnsContainer);
  }

  /**
   * Synchronizes visual queue with a read-only snapshot of columns.
   * Animates queue shifts (165ms ease-out with non-uniform stagger) without blocking input.
   */
  public update(columns: ReadonlyArray<Readonly<QueueColumnDef>>): void {
    this.lastColumns = columns;
    this.activeIdsScratch.clear();

    for (let c = 0; c < columns.length; c++) {
      const col = columns[c];
      const colX = this.startX + c * (this.colWidth + this.colGap);

      // Render shooters in this column from back to front
      for (let r = 0; r < col.shooters.length; r++) {
        const shooter = col.shooters[r];
        const isHead = r === 0 && !col.isLocked;
        const isBackground = r > 0 || Boolean(col.isLocked);
        this.activeIdsScratch.add(shooter.id);

        const blockY = this.startY + r * (this.blockHeight + this.rowGap);
        const depthScale = r === 0 ? 1.0 : r === 1 ? 0.94 : 0.88;
        const isMagnetEligible = this.magnetTargeting && r >= 1;
        const targetAlpha = isMagnetEligible
          ? 1.0
          : isHead
            ? 1.0
            : col.isLocked
              ? 0.65
              : r === 1
                ? 0.86
                : 0.72;

        let sprite = this.shooterSprites.get(shooter.id);
        let prevY = sprite ? sprite.y : blockY;
        let prevScale = depthScale;
        let prevAlpha = targetAlpha;
        const existingMotion = this.motionStates.get(shooter.id);
        if (existingMotion && sprite) {
          const innerPrev = sprite.getChildByLabel('shooterVisual') as Container | null;
          prevScale = innerPrev ? innerPrev.scale.x : existingMotion.targetScale;
          prevAlpha = sprite.alpha;
        }

        const isMystery = Boolean(shooter.isMystery);
        const prevMystery = (sprite as any)?._isMystery;
        const prevBg = (sprite as any)?._isBackground;
        const prevHideAmmo = (sprite as any)?._hideAmmo;
        const wasNew = !sprite;

        if (
          !sprite ||
          prevMystery !== isMystery ||
          prevBg !== isBackground ||
          prevHideAmmo !== this.hideAmmoInQueue
        ) {
          if (sprite) {
            this.columnsContainer.removeChild(sprite);
            sprite.destroy({ children: true });
          }
          sprite = this.createQueueShooterSprite(shooter, isHead, isBackground);
          (sprite as any)._isMystery = isMystery;
          (sprite as any)._isBackground = isBackground;
          (sprite as any)._hideAmmo = this.hideAmmoInQueue;
          this.shooterSprites.set(shooter.id, sprite);
          this.columnsContainer.addChild(sprite);
        } else if (!isMystery && !this.hideAmmoInQueue) {
          const badge = sprite.getChildByLabel('ammoBadge', true) as BitmapText | null;
          if (badge && badge.text !== `${shooter.ammo}`) {
            badge.text = `${shooter.ammo}`;
          }
        }

        sprite.x = colX;

        if (!this.initialized) {
          sprite.y = blockY;
          sprite.alpha = targetAlpha;
          const inner = sprite.getChildByLabel('shooterVisual') as Container | null;
          if (inner) inner.scale.set(depthScale);
          const badgeScaleTarget = sprite.getChildByLabel('ammoBadge') as BitmapText | null;
          if (badgeScaleTarget) badgeScaleTarget.scale.set(depthScale);
          this.motionStates.set(shooter.id, {
            startY: blockY,
            targetY: blockY,
            startScale: depthScale,
            targetScale: depthScale,
            startAlpha: targetAlpha,
            targetAlpha,
            delay: 0,
            elapsed: 0,
            duration: 0.165,
            isAnimating: false,
          });
        } else if (wasNew) {
          // Incoming shooter at back of queue: subtle rise + fade in
          const enterStartY = blockY + (this.fastMode ? 0 : 20);
          const enterStartScale = this.fastMode ? depthScale : depthScale * 0.94;
          const enterStartAlpha = this.fastMode ? targetAlpha : 0;
          sprite.y = enterStartY;
          sprite.alpha = enterStartAlpha;
          const inner = sprite.getChildByLabel('shooterVisual') as Container | null;
          if (inner) inner.scale.set(enterStartScale);
          const badgeScaleTarget = sprite.getChildByLabel('ammoBadge') as BitmapText | null;
          if (badgeScaleTarget) badgeScaleTarget.scale.set(enterStartScale);

          this.motionStates.set(shooter.id, {
            startY: enterStartY,
            targetY: blockY,
            startScale: enterStartScale,
            targetScale: depthScale,
            startAlpha: enterStartAlpha,
            targetAlpha,
            delay: this.fastMode ? 0 : Math.min(0.06, r * 0.025),
            elapsed: 0,
            duration: this.fastMode ? 0.07 : 0.17,
            isAnimating: !this.fastMode,
          });
        } else if (!existingMotion || Math.abs(existingMotion.targetY - blockY) > 0.5) {
          // Queue shift upward when front shooter is dispatched
          // Non-uniform stagger: 0ms (row 0), 35ms (row 1), 55ms (row 2+) -> shrinking gaps
          const stagger = this.fastMode ? 0 : r === 0 ? 0 : r === 1 ? 0.035 : 0.055;
          sprite.y = prevY;
          sprite.alpha = prevAlpha;
          const inner = sprite.getChildByLabel('shooterVisual') as Container | null;
          if (inner) inner.scale.set(prevScale);
          const badgeScaleTarget = sprite.getChildByLabel('ammoBadge') as BitmapText | null;
          if (badgeScaleTarget) badgeScaleTarget.scale.set(prevScale);

          this.motionStates.set(shooter.id, {
            startY: prevY,
            targetY: blockY,
            startScale: prevScale,
            targetScale: depthScale,
            startAlpha: prevAlpha,
            targetAlpha,
            delay: stagger,
            elapsed: 0,
            duration: this.fastMode ? 0.07 : 0.175,
            isAnimating: true,
          });
        } else {
          // Ensure recreated sprites (e.g. when a locked column unlocks) stay positioned in their queue slot
          sprite.y = existingMotion.isAnimating ? prevY : blockY;
          sprite.alpha = existingMotion.isAnimating ? prevAlpha : targetAlpha;
          existingMotion.targetScale = depthScale;
          existingMotion.targetAlpha = targetAlpha;
          const inner = sprite.getChildByLabel('shooterVisual') as Container | null;
          if (inner) inner.scale.set(existingMotion.isAnimating ? prevScale : depthScale);
          const badgeScaleTarget = sprite.getChildByLabel('ammoBadge') as BitmapText | null;
          if (badgeScaleTarget) badgeScaleTarget.scale.set(existingMotion.isAnimating ? prevScale : depthScale);
        }

        // Highlight glow visibility (Level 1 onboarding or Magnet shooter selection)
        const glow = sprite.getChildByLabel('highlightGlow', true) as Graphics | null;
        if (glow) {
          glow.visible = this.magnetTargeting ? r >= 1 : this.highlightShooterId === shooter.id;
        }

        sprite.label = `queue_shooter_${shooter.id}`;

        // Pointer interactions: Magnet selection (r >= 1) or normal front-row dispatch
        if (this.magnetTargeting) {
          sprite.removeAllListeners();
          if (r >= 1) {
            sprite.eventMode = 'static';
            sprite.cursor = 'pointer';
            const selectedId = shooter.id;
            sprite.on('pointerdown', () => {
              this.emit('magnetSelect', selectedId);
            });
          } else {
            sprite.eventMode = 'none';
            sprite.cursor = 'default';
          }
        } else if (isHead) {
          sprite.eventMode = 'static';
          sprite.cursor = 'pointer';
          sprite.removeAllListeners();
          const colIndex = c;
          sprite.on('pointerdown', () => {
            this.emit('dispatch', colIndex);
          });
        } else {
          sprite.eventMode = 'none';
          sprite.cursor = 'default';
          sprite.removeAllListeners();
        }
      }

      // Padlock overlay for locked columns
      let padlock = this.padlockSprites.get(c);
      if (col.isLocked) {
        if (!padlock) {
          padlock = this.createPadlockOverlay();
          this.padlockSprites.set(c, padlock);
          this.columnsContainer.addChild(padlock);
        }
        padlock.x = colX + (this.colWidth - 44) / 2;
        padlock.y = this.startY + Math.floor((this.blockHeight - 44) / 2);
      } else if (padlock) {
        this.columnsContainer.removeChild(padlock);
        padlock.destroy({ children: true });
        this.padlockSprites.delete(c);
      }
    }

    this.initialized = true;

    // Clean up dispatched shooters
    for (const [id, sprite] of this.shooterSprites.entries()) {
      if (!this.activeIdsScratch.has(id)) {
        this.columnsContainer.removeChild(sprite);
        sprite.destroy({ children: true });
        this.shooterSprites.delete(id);
        this.motionStates.delete(id);
      }
    }
    this.eyeEntries = this.eyeEntries.filter((e) => !e.eyesContainer.destroyed);
  }

  public setMagnetTargeting(enabled: boolean): void {
    this.magnetTargeting = enabled;
    if (this.lastColumns) {
      this.update(this.lastColumns);
    }
  }

  public isMagnetTargeting(): boolean {
    return this.magnetTargeting;
  }

  public setHighlightShooter(shooterId: string | null): void {
    this.highlightShooterId = shooterId;
    for (const [id, sprite] of this.shooterSprites.entries()) {
      const glow = sprite.getChildByLabel('highlightGlow', true) as Graphics | null;
      if (glow) {
        glow.visible = id === shooterId;
      }
    }
  }

  public setHideAmmoInQueue(hide: boolean): void {
    this.hideAmmoInQueue = hide;
  }

  public updateAnimations(deltaSeconds: number): void {
    this.animElapsed += deltaSeconds;

    // 1. Smooth queue shift & entrance animations
    for (const [id, motion] of this.motionStates.entries()) {
      if (!motion.isAnimating) continue;
      const sprite = this.shooterSprites.get(id);
      if (!sprite) {
        motion.isAnimating = false;
        continue;
      }

      if (motion.delay > 0) {
        motion.delay = Math.max(0, motion.delay - deltaSeconds);
        continue;
      }

      motion.elapsed += deltaSeconds;
      const rawP = Math.min(1, motion.elapsed / motion.duration);
      const p = AnimationManager.easeOut(rawP);

      sprite.y = motion.startY + (motion.targetY - motion.startY) * p;
      sprite.alpha = motion.startAlpha + (motion.targetAlpha - motion.startAlpha) * p;

      const curScale = motion.startScale + (motion.targetScale - motion.startScale) * p;
      const inner = sprite.getChildByLabel('shooterVisual') as Container | null;
      if (inner) inner.scale.set(curScale);
      const badge = sprite.getChildByLabel('ammoBadge') as BitmapText | null;
      if (badge) badge.scale.set(curScale);

      if (rawP >= 1) {
        motion.isAnimating = false;
        sprite.y = motion.targetY;
        sprite.alpha = motion.targetAlpha;
      }
    }

    // 2. Idle eyes (skipped in fastMode / reduced-motion)
    if (!this.fastMode) {
      for (const entry of this.eyeEntries) {
        if (entry.eyesContainer.destroyed) continue;
        // Periodic natural blink every ~3.2 seconds
        const cycle = (this.animElapsed + entry.phase) % 3.2;
        const isBlinking = cycle > 3.06;
        entry.eyesContainer.scale.y = isBlinking ? 0.15 : 1.0;

        // Gentle pupil glance left/right
        const lookX = Math.sin((this.animElapsed + entry.phase) * 1.4) * 1.4;
        entry.leftPupil.x = lookX;
        entry.rightPupil.x = lookX;
      }
    }

    if (this.magnetTargeting) {
      const pulseAlpha = this.fastMode ? 0.9 : 0.6 + Math.sin(this.animElapsed * 5.0) * 0.3;
      for (const sprite of this.shooterSprites.values()) {
        const glow = sprite.getChildByLabel('highlightGlow', true) as Graphics | null;
        if (glow && glow.visible) {
          glow.alpha = pulseAlpha;
        }
      }
    } else if (this.highlightShooterId) {
      const sprite = this.shooterSprites.get(this.highlightShooterId);
      const glow = sprite?.getChildByLabel('highlightGlow', true) as Graphics | null;
      if (glow) {
        glow.alpha = this.fastMode ? 0.85 : 0.55 + Math.sin(this.animElapsed * 5.0) * 0.35;
      }
    }
  }

  private createQueueShooterSprite(
    shooter: Readonly<ShooterDef>,
    isHead: boolean,
    isBackground: boolean
  ): Container {
    const container = new Container();
    const inner = new Container();
    inner.label = 'shooterVisual';
    inner.pivot.set(this.colWidth / 2, this.blockHeight / 2);
    inner.position.set(this.colWidth / 2, this.blockHeight / 2);
    container.addChild(inner);

    const shooterSize = Math.min(this.colWidth, this.blockHeight);
    const offsetX = Math.floor((this.colWidth - shooterSize) / 2);
    const offsetY = Math.floor((this.blockHeight - shooterSize) / 2);

    // Optional golden highlight glow ring (used for Level 1 onboarding)
    const glow = new Graphics();
    glow.label = 'highlightGlow';
    glow.circle(this.colWidth / 2, this.blockHeight / 2 - 1, shooterSize * 0.56);
    glow.fill({ color: 0xfef08a, alpha: 0.35 });
    glow.stroke({ width: 3.5, color: 0xfacc15 });
    glow.visible = this.highlightShooterId === shooter.id;
    inner.addChild(glow);

    // Shared circular GraphicsContext for shooter unit (1:1 aspect ratio, centered in column)
    const ctx = GraphicAssets.getShooterContext(
      shooter.color,
      shooterSize,
      shooterSize,
      Boolean(shooter.isMystery),
      isBackground
    );
    const gfx = new Graphics(ctx);
    gfx.x = offsetX;
    gfx.y = offsetY;
    inner.addChild(gfx);

    if (shooter.isMystery) {
      // Golden embossed question mark for mystery blocks
      const qStyle = new TextStyle({
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: 22,
        fontWeight: 'bold',
        fill: 0xfbbf24,
      });
      const qText = new Text({ text: '?', style: qStyle });
      qText.anchor.set(0.5);
      qText.x = this.colWidth / 2;
      qText.y = this.blockHeight / 2;
      container.addChild(qText);
    } else {
      // Animated expressive eyes for waiting shooters in queue
      const eyesContainer = new Container();
      eyesContainer.label = 'shooterEyes';
      eyesContainer.x = this.colWidth / 2;
      eyesContainer.y = this.hideAmmoInQueue
        ? this.blockHeight / 2 - 2
        : this.blockHeight / 2 - 12;

      const eyeSpacing = shooterSize * 0.17;
      const eyeR = this.hideAmmoInQueue ? shooterSize * 0.1 : shooterSize * 0.08;
      const pupilR = eyeR * 0.55;

      const sclera = new Graphics();
      sclera.circle(-eyeSpacing, 0, eyeR);
      sclera.circle(eyeSpacing, 0, eyeR);
      sclera.fill({ color: 0xffffff });
      sclera.stroke({ width: 1, color: isBackground ? 0x64748b : 0x1e293b, alpha: isBackground ? 0.65 : 1 });
      eyesContainer.addChild(sclera);

      const leftPupil = new Graphics();
      leftPupil.circle(-eyeSpacing, -0.5, pupilR);
      leftPupil.fill({ color: 0x0f172a });
      eyesContainer.addChild(leftPupil);

      const rightPupil = new Graphics();
      rightPupil.circle(eyeSpacing, -0.5, pupilR);
      rightPupil.fill({ color: 0x0f172a });
      eyesContainer.addChild(rightPupil);

      inner.addChild(eyesContainer);
      this.eyeEntries.push({
        eyesContainer,
        leftPupil,
        rightPupil,
        phase: (this.eyeEntries.length * 0.73) % 3.2,
      });

      if (!this.hideAmmoInQueue) {
        // Centered bold outlined ammo counter
        GraphicAssets.ensureBitmapFont();
        const ammoText = new BitmapText({
          text: `${shooter.ammo}`,
          style: {
            fontFamily: GraphicAssets.COUNTER_FONT_NAME,
            fontSize: isHead ? 18 : 15,
          },
        });
        ammoText.label = 'ammoBadge';
        ammoText.anchor.set(0.5);
        ammoText.x = this.colWidth / 2;
        ammoText.y = this.blockHeight / 2 + 7;
        ammoText.alpha = isBackground ? 0.78 : 1.0;
        container.addChild(ammoText);
      }
    }

    return container;
  }

  private createPadlockOverlay(): Container {
    const container = new Container();
    const size = 44;

    const padCtx = GraphicAssets.getPadlockContext(size);
    const padGfx = new Graphics(padCtx);
    container.addChild(padGfx);

    return container;
  }

  public getShooterSprite(shooterId: string): Container | undefined {
    return this.shooterSprites.get(shooterId);
  }

  public isColumnLocked(colIndex: number): boolean {
    return this.padlockSprites.has(colIndex);
  }
}
