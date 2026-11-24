import { Container, Graphics, BitmapText } from 'pixi.js';
import { CubeDef } from '../core/types';
import { GraphicAssets } from './GraphicAssets';
import { PRESENTATION_LAYOUT } from './theme';

export interface BoardViewOptions {
  columns: number;
  rows: number;
  gap?: number;
}

/**
 * Procedural Board View rendering the 2D top-anchored mosaic board.
 * Employs shared GraphicsContext per color and strictly preserves static gaps.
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

  constructor(options: BoardViewOptions) {
    super();
    this.columns = options.columns;
    this.rows = options.rows;
    this.gap = options.gap ?? 4;

    const bounds = PRESENTATION_LAYOUT.boardBounds;

    // Background card surface (Zone 1)
    this.backgroundGfx = new Graphics();
    this.backgroundGfx.roundRect(bounds.x, bounds.y, bounds.width, bounds.height, 14);
    this.backgroundGfx.fill({ color: PRESENTATION_LAYOUT.cardBackground });
    this.backgroundGfx.stroke({ width: 1, color: PRESENTATION_LAYOUT.cardBorder });
    this.addChild(this.backgroundGfx);

    // Compute uniform tile size
    const availableW = bounds.width - 24;
    const availableH = bounds.height - 24;
    const tileW = (availableW - this.gap * (this.columns - 1)) / this.columns;
    const tileH = (availableH - this.gap * (this.rows - 1)) / this.rows;
    this.tileSize = Math.floor(Math.min(tileW, tileH));

    // Centered start coordinates
    const totalGridW = this.columns * this.tileSize + (this.columns - 1) * this.gap;
    this.gridStartX = bounds.x + Math.floor((bounds.width - totalGridW) / 2);
    this.gridStartY = bounds.y + 14;

    this.tilesContainer = new Container();
    this.addChild(this.tilesContainer);
  }

  /**
   * Synchronizes visual board with a read-only snapshot of cubes.
   * Leaves open static gaps where cubes are null or destroyed.
   */
  public update(cubes: ReadonlyArray<Readonly<CubeDef>>): void {
    const activeIds = new Set<string>();

    for (const cube of cubes) {
      if (cube.hp <= 0) continue;

      activeIds.add(cube.id);
      let sprite = this.cubeSprites.get(cube.id);

      const targetX = this.gridStartX + cube.col * (this.tileSize + this.gap);
      const targetY = this.gridStartY + cube.row * (this.tileSize + this.gap);

      if (!sprite) {
        sprite = this.createCubeSprite(cube);
        this.cubeSprites.set(cube.id, sprite);
        this.tilesContainer.addChild(sprite);
      } else if (cube.isObstacle) {
        // Update live obstacle HP counter if changed
        const hpBadge = sprite.getChildByLabel('hpBadge') as BitmapText | null;
        if (hpBadge && hpBadge.text !== `${cube.hp}`) {
          hpBadge.text = `${cube.hp}`;
        }
      }

      sprite.x = targetX;
      sprite.y = targetY;
    }

    // Remove any destroyed cube sprites (leaving the cell gap open)
    for (const [id, sprite] of this.cubeSprites.entries()) {
      if (!activeIds.has(id)) {
        this.tilesContainer.removeChild(sprite);
        sprite.destroy({ children: true });
        this.cubeSprites.delete(id);
      }
    }
  }

  private createCubeSprite(cube: Readonly<CubeDef>): Container {
    const container = new Container();

    // 1. Shared GraphicsContext for color & symbol
    const ctx = GraphicAssets.getCubeContext(cube.color, this.tileSize, cube.isObstacle);
    const gfx = new Graphics(ctx);
    container.addChild(gfx);

    // 2. Golden key overlay if cube carries a key
    if (cube.hasKey) {
      const keyCtx = GraphicAssets.getKeyContext(this.tileSize);
      const keyGfx = new Graphics(keyCtx);
      container.addChild(keyGfx);
    }

    // 3. Obstacle HP badge if applicable (frequently changing counter rendered with BitmapText)
    if (cube.isObstacle && cube.hp > 1) {
      GraphicAssets.ensureBitmapFont();
      const hpText = new BitmapText({
        text: `${cube.hp}`,
        style: {
          fontFamily: GraphicAssets.COUNTER_FONT_NAME,
          fontSize: Math.max(10, Math.floor(this.tileSize * 0.36)),
        },
      });
      hpText.label = 'hpBadge';
      hpText.anchor.set(0.5);
      hpText.x = this.tileSize / 2;
      hpText.y = this.tileSize / 2;
      container.addChild(hpText);
    }

    return container;
  }

  public getCubeSprite(id: string): Container | undefined {
    return this.cubeSprites.get(id);
  }

  public getActiveSpriteCount(): number {
    return this.cubeSprites.size;
  }
}
