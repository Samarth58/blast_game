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

  constructor(options: BoardViewOptions) {
    super();
    this.columns = options.columns;
    this.rows = options.rows;
    this.gap = options.gap ?? 4;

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

    // Tactile Puzzle Board Tray
    this.backgroundGfx = new Graphics();
    // 1. Soft realistic drop shadow
    this.backgroundGfx.roundRect(bounds.x, bounds.y + 2, bounds.width, bounds.height, 16);
    this.backgroundGfx.fill({ color: PRESENTATION_LAYOUT.softShadow, alpha: PRESENTATION_LAYOUT.softShadowAlpha });

    // 2. Main raised tray border plate (soft ivory)
    this.backgroundGfx.roundRect(bounds.x, bounds.y, bounds.width, bounds.height, 16);
    this.backgroundGfx.fill({ color: PRESENTATION_LAYOUT.boardFrame });
    this.backgroundGfx.stroke({ width: 1.5, color: PRESENTATION_LAYOUT.boardBorder });

    // 3. Top rim highlight
    this.backgroundGfx.roundRect(bounds.x + 8, bounds.y + 1, bounds.width - 16, 2, 1);
    this.backgroundGfx.fill({ color: PRESENTATION_LAYOUT.cardHighlight, alpha: 0.9 });

    // 4. Inset recessed grid surface behind cubes (crisp pure white)
    const wellPad = 8;
    this.backgroundGfx.roundRect(
      this.gridStartX - wellPad,
      this.gridStartY - wellPad,
      totalGridW + wellPad * 2,
      totalGridH + wellPad * 2,
      10
    );
    this.backgroundGfx.fill({ color: PRESENTATION_LAYOUT.boardSurface });
    this.backgroundGfx.stroke({ width: 1.5, color: PRESENTATION_LAYOUT.boardBorder });

    this.addChild(this.backgroundGfx);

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

      // HP badge pill background for maximum legibility on metallic cube
      const pillW = Math.max(20, Math.floor(this.tileSize * 0.52));
      const pillH = Math.max(14, Math.floor(this.tileSize * 0.38));
      const pillGfx = new Graphics();
      pillGfx.roundRect((this.tileSize - pillW) / 2, (this.tileSize - pillH) / 2 + 1, pillW, pillH, 4);
      pillGfx.fill({ color: 0x0f172a, alpha: 0.88 });
      pillGfx.stroke({ width: 1, color: 0x64748b, alpha: 0.8 });
      container.addChild(pillGfx);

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
      hpText.y = this.tileSize / 2 + 1;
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
