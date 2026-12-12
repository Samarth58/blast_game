import { Container } from 'pixi.js';
import { IScreen } from './screens/ScreenBase';

export type ScreenId = 'loading' | 'victory' | 'fail';

/**
 * Lightweight state-machine / stack manager for Stitch UI screens.
 */
export class ScreenManager {
  private readonly host: Container;
  private readonly screens = new Map<ScreenId, IScreen<never>>();
  private activeId: ScreenId | null = null;
  private viewportW = 540;
  private viewportH = 960;

  constructor(host: Container) {
    this.host = host;
  }

  public register<T>(id: ScreenId, screen: IScreen<T>): void {
    screen.view.visible = false;
    this.screens.set(id, screen as IScreen<never>);
    this.host.addChild(screen.view);
    screen.resize(this.viewportW, this.viewportH);
  }

  public show<T>(id: ScreenId, data: T): void {
    if (this.activeId && this.activeId !== id) {
      this.screens.get(this.activeId)?.hide();
    }
    const target = this.screens.get(id) as IScreen<T> | undefined;
    if (!target) return;
    this.activeId = id;
    target.resize(this.viewportW, this.viewportH);
    target.show(data);
  }

  public hide(id?: ScreenId): void {
    const targetId = id ?? this.activeId;
    if (!targetId) return;
    this.screens.get(targetId)?.hide();
    if (this.activeId === targetId) {
      this.activeId = null;
    }
  }

  public getActiveId(): ScreenId | null {
    return this.activeId;
  }

  public resize(width: number, height: number): void {
    this.viewportW = width;
    this.viewportH = height;
    for (const screen of this.screens.values()) {
      screen.resize(width, height);
    }
  }
}
