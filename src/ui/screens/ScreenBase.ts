import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { COLORS, LOGICAL_SIZE } from '../theme';

export interface IScreen<TData = unknown> {
  readonly view: Container;
  show(data: TData): void;
  hide(): void;
  resize(viewportWidth: number, viewportHeight: number): void;
}

/**
 * Base class for full-screen Stitch UI screens.
 * Handles 540x960 logical layout, scale-to-fit with letterboxing,
 * full-bleed cover background, pinned header/footer, and empty showcase middle.
 */
export abstract class ScreenBase<TData = unknown> extends Container implements IScreen<TData> {
  public readonly view: Container = this;
  protected readonly bgSprite: Sprite;
  protected readonly bgFallback: Graphics;
  protected readonly contentRoot: Container;
  protected readonly header: Container;
  protected readonly showcase: Container;
  protected readonly footer: Container;
  private readonly maskGfx: Graphics;

  constructor(bgTexture?: Texture) {
    super();

    this.bgFallback = new Graphics();
    this.bgFallback.rect(0, 0, LOGICAL_SIZE.width, LOGICAL_SIZE.height).fill(COLORS.primary.num);

    this.bgSprite = new Sprite(bgTexture ?? Texture.EMPTY);
    this.bgSprite.anchor.set(0.5);
    this.bgSprite.visible = Boolean(bgTexture);

    this.maskGfx = new Graphics();
    this.maskGfx.rect(0, 0, LOGICAL_SIZE.width, LOGICAL_SIZE.height).fill(0xffffff);
    this.mask = this.maskGfx;

    this.contentRoot = new Container();
    this.header = new Container();
    this.showcase = new Container();
    this.footer = new Container();

    this.contentRoot.addChild(this.header, this.showcase, this.footer);
    this.addChild(this.bgFallback, this.bgSprite, this.maskGfx, this.contentRoot);
  }

  public setBackgroundTexture(texture: Texture): void {
    this.bgSprite.texture = texture;
    this.bgSprite.visible = true;
    this.layoutBackground(LOGICAL_SIZE.width, LOGICAL_SIZE.height);
  }

  protected layoutBackground(width: number, height: number): void {
    if (!this.bgSprite.visible || !this.bgSprite.texture) return;
    const texW = this.bgSprite.texture.width || width;
    const texH = this.bgSprite.texture.height || height;
    const scale = Math.max(width / texW, height / texH);
    this.bgSprite.scale.set(scale);
    this.bgSprite.position.set(width / 2, height / 2);
  }

  public resize(viewportWidth: number, viewportHeight: number): void {
    const scale = Math.min(
      viewportWidth / LOGICAL_SIZE.width,
      viewportHeight / LOGICAL_SIZE.height
    );
    this.scale.set(scale);
    this.position.set(
      (viewportWidth - LOGICAL_SIZE.width * scale) / 2,
      (viewportHeight - LOGICAL_SIZE.height * scale) / 2
    );
    this.layoutBackground(LOGICAL_SIZE.width, LOGICAL_SIZE.height);
  }

  public abstract show(data: TData): void;

  public hide(): void {
    this.visible = false;
  }
}
