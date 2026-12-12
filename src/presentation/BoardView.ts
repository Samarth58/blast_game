import { Container, Graphics, BitmapText } from 'pixi.js';
import { CubeDef } from '../core/types';
import { GraphicAssets } from './GraphicAssets';
import { PRESENTATION_LAYOUT } from './theme';
import { AnimationManager } from './AnimationManager';

export interface BoardViewOptions {
  columns: number;
  rows: number;
  gap?: number;
  boardSurfaceColor?: number;
}

interface CubeMotionState {
  startY: number;
  targetX: number;
  targetY: number;
  spanW: number;
  spanH: number;
  fallDelay: number;
  fallElapsed: number;
  fallDuration: number;
  isFalling: boolean;
  settleElapsed: number;
  settleDuration: number;
  isSettling: boolean;
  hitElapsed: number;
  hitDuration: number;
  isHitting: boolean;
}

interface DyingCubeEntry {
  sprite: Container;
  cx: number;
  cy: number;
  spanW: number;
  spanH: number;
  elapsed: number;
  duration: number;
}

/**
 * Procedural Board View rendering the 2D top-anchored mosaic board.
 * Employs shared GraphicsContext per color and strictly preserves static gaps.
 * Styled with a warm neutral frame and a crisp pure white recessed grid surface.
 */
export class BoardView extends Container {
  public readonly columns: number;
  public readonly rows: number;
  public readonly tileSize: number;
  public readonly gap: number;
  public readonly gridStartX: number;
  public readonly gridStartY: number;

  private backgroundGfx: Graphics;
  private tilesContainer: Container;
  private cubeSprites = new Map<string, Container>();
  private motionStates = new Map<string, CubeMotionState>();
  private dyingSprites: DyingCubeEntry[] = [];
  private activeIdsScratch = new Set<string>();
  private newlySpawnedScratch = new Map<number, number>();
  private initialized = false;
  private hammerTargeting = false;
  private hammerPreviewIds = new Set<string>();
  private lastCubes: ReadonlyArray<Readonly<CubeDef>> = [];
  private fastMode = false;

  public setFastMode(enabled: boolean): void {
    this.fastMode = enabled;
  }

  public isFastMode(): boolean {
    return this.fastMode;
  }

  constructor(options: BoardViewOptions) {
    super();
    this.columns = options.columns;
    this.rows = options.rows;
    this.gap = options.gap ?? 0;

    const bounds = PRESENTATION_LAYOUT.boardBounds;

    // Compute uniform tile size
    const availableW = bounds.width - 24;
    const availableH = bounds.height - 24;
    const tileW = (availableW - this.gap * (this.columns - 1)) / this.columns;
    const tileH = (availableH - this.gap * (this.rows - 1)) / this.rows;
    this.tileSize = Math.floor(Math.min(tileW, tileH));

    // Centered start coordinates
    const totalGridW = this.columns * this.tileSize + (this.columns - 1) * this.gap;
    const totalGridH = this.rows * this.tileSize + (this.rows - 1) * this.gap;
    this.gridStartX = bounds.x + Math.floor((bounds.width - totalGridW) / 2);
    this.gridStartY = bounds.y + 14;

    // Tactile Cornflower-Blue Recessed Board Well (Original VOODOO Reference Style)
    this.backgroundGfx = new Graphics();
    const wellPad = 8;

    // 1. Soft drop shadow beneath board well
    this.backgroundGfx.roundRect(
      this.gridStartX - wellPad,
      this.gridStartY - wellPad + 3,
      totalGridW + wellPad * 2,
      totalGridH + wellPad * 2,
      14
    );
    this.backgroundGfx.fill({ color: PRESENTATION_LAYOUT.softShadow, alpha: 0.12 });

    // 2. Inset recessed cornflower-blue grid surface behind cubes
    this.backgroundGfx.roundRect(
      this.gridStartX - wellPad,
      this.gridStartY - wellPad,
      totalGridW + wellPad * 2,
      totalGridH + wellPad * 2,
      14
    );
    this.backgroundGfx.fill({ color: options.boardSurfaceColor ?? PRESENTATION_LAYOUT.boardSurface });
    this.backgroundGfx.stroke({ width: 2.5, color: PRESENTATION_LAYOUT.boardBorder, alpha: 0.9 });

    // 3. Subtle recessed socket wells for every cell
    const socketRadius = Math.max(3, Math.round(this.tileSize * 0.18));
    for (let c = 0; c < this.columns; c++) {
      for (let r = 0; r < this.rows; r++) {
        const cellX = this.gridStartX + c * (this.tileSize + this.gap);
        const cellY = this.gridStartY + r * (this.tileSize + this.gap);
        this.backgroundGfx.roundRect(cellX, cellY, this.tileSize, this.tileSize, socketRadius);
        this.backgroundGfx.fill({ color: 0x5c9ad6, alpha: 0.32 });
      }
    }

    this.addChild(this.backgroundGfx);

    this.tilesContainer = new Container();
    const clipMask = new Graphics();
    clipMask.roundRect(
      this.gridStartX - wellPad,
      this.gridStartY - wellPad,
      totalGridW + wellPad * 2,
      totalGridH + wellPad * 2,
      10
    );
    clipMask.fill({ color: 0xffffff });
    this.addChild(clipMask);
    this.tilesContainer.mask = clipMask;
    this.addChild(this.tilesContainer);
  }

  /**
   * Synchronizes visual board with a read-only snapshot of cubes.
   * Animates gravity drops with per-column stagger, landing settle, and destruction pops.
   */
  public update(cubes: ReadonlyArray<Readonly<CubeDef>>): void {
    this.lastCubes = cubes;
    this.activeIdsScratch.clear();
    this.newlySpawnedScratch.clear();

    for (let i = 0; i < cubes.length; i++) {
      const cube = cubes[i];
      if (cube.hp <= 0) continue;

      this.activeIdsScratch.add(cube.id);
      let sprite = this.cubeSprites.get(cube.id);

      const cellW = cube.width ?? 1;
      const cellH = cube.height ?? 1;
      const spanW = cellW * this.tileSize + (cellW - 1) * this.gap;
      const spanH = cellH * this.tileSize + (cellH - 1) * this.gap;
      const targetX = this.gridStartX + cube.col * (this.tileSize + this.gap);
      const targetY = this.gridStartY + cube.row * (this.tileSize + this.gap);

      let motion = this.motionStates.get(cube.id);

      if (!sprite) {
        sprite = this.createCubeSprite(cube);
        this.cubeSprites.set(cube.id, sprite);
        this.tilesContainer.addChild(sprite);
        sprite.x = targetX;
        if (this.initialized) {
          // New cubes entering from topQueue spawn above the visible board without overlapping
          const colSpawnIndex = this.newlySpawnedScratch.get(cube.col) ?? 0;
          this.newlySpawnedScratch.set(cube.col, colSpawnIndex + 1);
          sprite.y = this.gridStartY - (this.tileSize + this.gap) * (1.2 + colSpawnIndex);
          sprite.alpha = 0;
        } else {
          sprite.y = targetY;
          sprite.alpha = 1;
        }

        motion = {
          startY: sprite.y,
          targetX,
          targetY,
          spanW,
          spanH,
          fallDelay: 0,
          fallElapsed: 0,
          fallDuration: 0.16,
          isFalling: false,
          settleElapsed: 0,
          settleDuration: 0.085,
          isSettling: false,
          hitElapsed: 0,
          hitDuration: 0.095,
          isHitting: false,
        };
        this.motionStates.set(cube.id, motion);
      } else if (cube.isObstacle) {
        // Update live obstacle HP counter if changed
        const hpBadge = sprite.getChildByLabel('hpBadge') as BitmapText | null;
        if (hpBadge && hpBadge.text !== `${cube.hp}`) {
          hpBadge.text = `${cube.hp}`;
        }
      }

      if (!motion) continue;
      motion.targetX = targetX;

      if (!this.initialized) {
        sprite.x = targetX;
        sprite.y = targetY;
        motion.targetY = targetY;
        motion.startY = targetY;
        motion.isFalling = false;
      } else if (Math.abs(targetY - motion.targetY) > 0.5 || (!motion.isFalling && targetY - sprite.y > 1)) {
        const dropDist = Math.max(0, targetY - sprite.y);
        motion.startY = sprite.y;
        motion.targetY = targetY;
        if (dropDist > 1) {
          // Non-uniform per-column stagger: 0-36ms (0ms in fastMode)
          const colStagger = this.fastMode
            ? 0
            : (((cube.col * 17) % 3) * 0.012 + Math.floor(cube.col / 3) * 0.008);
          motion.fallDelay = Math.min(0.04, colStagger);
          motion.fallElapsed = 0;
          const distTiles = dropDist / Math.max(1, this.tileSize + this.gap);
          motion.fallDuration = this.fastMode
            ? 0.08
            : Math.min(0.21, 0.12 + distTiles * 0.032);
          motion.isFalling = true;
          motion.isSettling = false;
        } else {
          sprite.x = targetX;
          sprite.y = targetY;
        }
      }

      if (this.hammerTargeting) {
        sprite.eventMode = 'static';
        sprite.cursor = 'crosshair';
        sprite.removeAllListeners('pointerdown');
        sprite.removeAllListeners('pointerover');
        sprite.removeAllListeners('pointerout');
        const targetCol = cube.col;
        const targetRow = cube.row;
        sprite.on('pointerdown', () => {
          this.hammerPreviewIds.clear();
          this.applyHammerPreviewVisuals();
          this.emit('cubeTap', targetCol, targetRow);
        });
        sprite.on('pointerover', () => {
          this.hammerPreviewIds = this.computeConnectedGroupIds(targetCol, targetRow);
          this.applyHammerPreviewVisuals();
        });
        sprite.on('pointerout', () => {
          this.hammerPreviewIds.clear();
          this.applyHammerPreviewVisuals();
        });
      } else if (sprite.eventMode !== 'none') {
        sprite.eventMode = 'none';
        sprite.cursor = 'default';
        sprite.removeAllListeners('pointerdown');
        sprite.removeAllListeners('pointerover');
        sprite.removeAllListeners('pointerout');
      }
    }

    this.initialized = true;

    // Move destroyed cubes to dyingSprites for squash-pop animation instead of instant vanish
    for (const [id, sprite] of this.cubeSprites.entries()) {
      if (!this.activeIdsScratch.has(id)) {
        const motion = this.motionStates.get(id);
        this.cubeSprites.delete(id);
        this.motionStates.delete(id);

        if (this.fastMode || !motion) {
          this.tilesContainer.removeChild(sprite);
          sprite.destroy({ children: true });
        } else {
          sprite.eventMode = 'none';
          sprite.removeAllListeners('pointerdown');
          this.dyingSprites.push({
            sprite,
            cx: motion.targetX + motion.spanW / 2,
            cy: sprite.y + motion.spanH / 2,
            spanW: motion.spanW,
            spanH: motion.spanH,
            elapsed: 0,
            duration: 0.11, // 110ms squash-and-pop (< 120ms target)
          });
        }
      }
    }
  }

  /**
   * Triggers a smooth 3-disc merge animation: brings the 3 source disc sprites
   * together toward the replacement disc's position and pops the replacement disc in.
   */
  public triggerCubeMerge(mergedIds: string[], replacementCube: Readonly<CubeDef>): void {
    if (this.fastMode) return;

    const targetX = this.gridStartX + replacementCube.col * (this.tileSize + this.gap) + this.tileSize / 2;
    const targetY = this.gridStartY + replacementCube.row * (this.tileSize + this.gap) + this.tileSize / 2;

    const replacementSprite = this.cubeSprites.get(replacementCube.id);
    if (replacementSprite) {
      replacementSprite.scale.set(0.85, 0.85);
      replacementSprite.alpha = 0.8;
      // Subtle settle for the newly formed disc
      const motion = this.motionStates.get(replacementCube.id);
      if (motion) {
        motion.isHitting = true;
        motion.hitElapsed = 0;
        motion.hitDuration = 0.14;
      }
      replacementSprite.scale.set(1, 1);
      replacementSprite.alpha = 1;
    }

    // If any of the merged source sprites are still present, animate them converging
    for (const id of mergedIds) {
      const src = this.cubeSprites.get(id);
      if (src) {
        src.x = targetX;
        src.y = targetY;
      }
    }
  }

  /**
   * Triggers an 80-110ms squash-and-stretch hit pulse on a damaged surviving cube.
   */
  public triggerCubeHit(cubeId: string): void {
    const motion = this.motionStates.get(cubeId);
    if (!motion || this.fastMode) return;
    motion.isHitting = true;
    motion.hitElapsed = 0;
    motion.hitDuration = 0.095; // 95ms hit squash-and-stretch
  }

  /**
   * Advances gravity fall (ease-in + per-column stagger + landing settle),
   * hit squash-and-stretch, and dying cube squash-pop animations.
   */
  public updateAnimations(deltaSeconds: number): void {
    // 1. Active cubes: gravity fall, landing settle, and hit squash
    for (const [id, sprite] of this.cubeSprites.entries()) {
      const motion = this.motionStates.get(id);
      if (!motion) continue;

      let baseX = motion.targetX;
      let baseY = motion.targetY;

      if (motion.isFalling) {
        if (motion.fallDelay > 0) {
          motion.fallDelay = Math.max(0, motion.fallDelay - deltaSeconds);
          baseY = motion.startY;
        } else {
          motion.fallElapsed += deltaSeconds;
          const rawP = Math.min(1, motion.fallElapsed / motion.fallDuration);
          // Physical ease-in under gravity
          const eased = AnimationManager.easeInQuad(rawP);
          baseY = motion.startY + (motion.targetY - motion.startY) * eased;

          if (rawP >= 1) {
            motion.isFalling = false;
            baseY = motion.targetY;
            if (!this.fastMode) {
              motion.isSettling = true;
              motion.settleElapsed = 0;
            }
          }
        }
      } else {
        baseY = motion.targetY;
      }

      if (sprite.alpha < 1) {
        sprite.alpha = Math.min(1, sprite.alpha + deltaSeconds * (this.fastMode ? 14 : 7));
      }

      let sx = 1;
      let sy = 1;
      let settleOffsetY = 0;

      if (motion.isSettling) {
        motion.settleElapsed += deltaSeconds;
        const sp = Math.min(1, motion.settleElapsed / motion.settleDuration);
        const wave = Math.sin(sp * Math.PI);
        sx = 1 + 0.08 * wave;
        sy = 1 - 0.09 * wave;
        settleOffsetY = wave * 2;
        if (sp >= 1) {
          motion.isSettling = false;
        }
      }

      if (motion.isHitting) {
        motion.hitElapsed += deltaSeconds;
        const hp = Math.min(1, motion.hitElapsed / motion.hitDuration);
        const decay = 1 - AnimationManager.easeOut(hp);
        const pulse = Math.sin(hp * Math.PI);
        sx *= 1 + 0.16 * pulse * decay;
        sy *= 1 - 0.16 * pulse * decay;
        if (hp >= 1) {
          motion.isHitting = false;
        }
      }

      if (sx !== 1 || sy !== 1) {
        sprite.scale.set(sx, sy);
        sprite.x = baseX + (motion.spanW * (1 - sx)) / 2;
        sprite.y = baseY + (motion.spanH * (1 - sy)) / 2 + settleOffsetY;
      } else {
        if (sprite.scale.x !== 1 || sprite.scale.y !== 1) {
          sprite.scale.set(1, 1);
        }
        sprite.x = baseX;
        sprite.y = baseY;
      }
    }

    // 2. Dying cubes: 110ms squash-and-pop dissolve
    let writeIdx = 0;
    for (let i = 0; i < this.dyingSprites.length; i++) {
      const entry = this.dyingSprites[i];
      entry.elapsed += deltaSeconds;
      const p = Math.min(1, entry.elapsed / entry.duration);
      const eased = AnimationManager.easeOut(p);

      // Quick squash-stretch pop: 1.0 -> 1.24 (first 35%) -> 0.85
      const scale = p < 0.35
        ? 1.0 + (p / 0.35) * 0.24
        : 1.24 - ((p - 0.35) / 0.65) * 0.39;
      entry.sprite.scale.set(scale);
      entry.sprite.x = entry.cx - (entry.spanW * scale) / 2;
      entry.sprite.y = entry.cy - (entry.spanH * scale) / 2;
      entry.sprite.alpha = Math.max(0, 1 - eased * eased);

      if (p >= 1) {
        this.tilesContainer.removeChild(entry.sprite);
        entry.sprite.destroy({ children: true });
      } else {
        this.dyingSprites[writeIdx++] = entry;
      }
    }
    this.dyingSprites.length = writeIdx;
  }

  private createCubeSprite(cube: Readonly<CubeDef>): Container {
    const container = new Container();
    const cellW = cube.width ?? 1;
    const cellH = cube.height ?? 1;
    const spanW = cellW * this.tileSize + (cellW - 1) * this.gap;
    const spanH = cellH * this.tileSize + (cellH - 1) * this.gap;

    // 1. Shared GraphicsContext for color & symbol (supports 1x1 and multi-cell e.g. 2x2)
    const ctx = GraphicAssets.getCubeContext(cube.color, this.tileSize, cube.isObstacle, spanW, spanH);
    const gfx = new Graphics(ctx);
    container.addChild(gfx);

    // 2. Centered golden key overlay if cube carries a key
    if (cube.hasKey) {
      const keyCtx = GraphicAssets.getKeyContext(this.tileSize);
      const keyGfx = new Graphics(keyCtx);
      keyGfx.label = 'keyIcon';
      keyGfx.x = spanW / 2;
      keyGfx.y = spanH / 2;
      container.addChild(keyGfx);
    }

    // 2b. Segmented rim bevel for multi-cell blocks (e.g. 2x2)
    if (cellW > 1 || cellH > 1) {
      const rim = new Graphics();
      const seg = Math.min(spanW, spanH) * 0.22;
      rim.roundRect(2, 2, spanW - 4, spanH - 4, 10);
      rim.stroke({ width: 3, color: 0xffffff, alpha: 0.38 });
      rim.moveTo(seg, 4);
      rim.lineTo(spanW - seg, 4);
      rim.moveTo(seg, spanH - 4);
      rim.lineTo(spanW - seg, spanH - 4);
      rim.stroke({ width: 2, color: 0x0f172a, alpha: 0.22 });
      container.addChild(rim);
    }

    // 3. HP badge for multi-cell big blocks and obstacles (rendered with BitmapText)
    if ((cube.isObstacle || cellW > 1 || cellH > 1) && cube.hp > 1) {
      GraphicAssets.ensureBitmapFont();

      const minSpan = Math.min(spanW, spanH);
      if (cube.isObstacle) {
        const pillW = Math.max(20, Math.floor(minSpan * 0.52));
        const pillH = Math.max(14, Math.floor(minSpan * 0.36));
        const pillGfx = new Graphics();
        pillGfx.roundRect((spanW - pillW) / 2, (spanH - pillH) / 2 + 1, pillW, pillH, 6);
        pillGfx.fill({ color: 0x0f172a, alpha: 0.88 });
        pillGfx.stroke({ width: 1.5, color: 0x64748b, alpha: 0.8 });
        container.addChild(pillGfx);
      }

      const hpText = new BitmapText({
        text: `${cube.hp}`,
        style: {
          fontFamily: GraphicAssets.COUNTER_FONT_NAME,
          fontSize: Math.max(10, Math.floor(minSpan * (cellW > 1 || cellH > 1 ? 0.38 : 0.34))),
        },
      });
      hpText.label = 'hpBadge';
      hpText.anchor.set(0.5);
      hpText.x = spanW / 2;
      hpText.y = spanH / 2 + 1;
      container.addChild(hpText);
    }

    return container;
  }

  private computeConnectedGroupIds(col: number, row: number): Set<string> {
    const active = this.lastCubes.filter((c) => c.hp > 0);
    const start = active.find(
      (c) =>
        col >= c.col &&
        col < c.col + (c.width ?? 1) &&
        row >= c.row &&
        row < c.row + (c.height ?? 1)
    );
    const ids = new Set<string>();
    if (!start) return ids;
    if (start.isObstacle || (start.width ?? 1) > 1 || (start.height ?? 1) > 1) {
      ids.add(start.id);
      return ids;
    }

    const byCell = new Map<string, Readonly<CubeDef>>();
    for (const c of active) {
      if (!c.isObstacle && (c.width ?? 1) === 1 && (c.height ?? 1) === 1) {
        byCell.set(`${c.col},${c.row}`, c);
      }
    }

    const queue: Array<Readonly<CubeDef>> = [start];
    ids.add(start.id);
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const [nc, nr] of [
        [curr.col - 1, curr.row],
        [curr.col + 1, curr.row],
        [curr.col, curr.row - 1],
        [curr.col, curr.row + 1],
      ]) {
        const neighbor = byCell.get(`${nc},${nr}`);
        if (neighbor && neighbor.color === start.color && !ids.has(neighbor.id)) {
          ids.add(neighbor.id);
          queue.push(neighbor);
        }
      }
    }
    return ids;
  }

  private applyHammerPreviewVisuals(): void {
    const hasPreview = this.hammerTargeting && this.hammerPreviewIds.size > 0;
    for (const [id, sprite] of this.cubeSprites.entries()) {
      if (!hasPreview) {
        sprite.alpha = 1;
      } else {
        sprite.alpha = this.hammerPreviewIds.has(id) ? 1 : 0.62;
      }
    }
  }

  public setHammerTargeting(enabled: boolean, cubes?: ReadonlyArray<Readonly<CubeDef>>): void {
    this.hammerTargeting = enabled;
    if (!enabled) {
      this.hammerPreviewIds.clear();
      this.applyHammerPreviewVisuals();
    }
    if (cubes) {
      this.update(cubes);
    }
  }

  public getHammerPreviewIds(): ReadonlySet<string> {
    return this.hammerPreviewIds;
  }

  public getCubeSprite(id: string): Container | undefined {
    return this.cubeSprites.get(id);
  }

  public getActiveSpriteCount(): number {
    return this.cubeSprites.size;
  }
}
