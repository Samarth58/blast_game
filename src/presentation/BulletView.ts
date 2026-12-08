import { Container, Graphics } from 'pixi.js';
import { Bullet } from '../core/types';
import { BoardView } from './BoardView';
import { SlotTrayView } from './SlotTrayView';
import { GraphicAssets } from './GraphicAssets';
import { ParticleSystem } from './ParticleSystem';

/**
 * Procedural Bullet View rendering active in-flight snowball projectiles.
 * Maps shooter world-space origin and board target coordinates into BulletView local space.
 * Pools Graphics instances and reuses shared GraphicsContext per color.
 */
export class BulletView extends Container {
  private bulletSprites = new Map<string, Graphics>();
  private bulletOrigins = new Map<string, { x: number; y: number }>();
  private spritePool: Graphics[] = [];
  private activeIdsScratch = new Set<string>();

  constructor() {
    super();
  }

  private resolveOrigin(
    bullet: Readonly<Bullet>,
    boardView: BoardView,
    slotTrayView?: SlotTrayView
  ): { x: number; y: number } {
    if (slotTrayView) {
      const shooterSprite = slotTrayView.getShooterSprite(bullet.slotIndex);
      if (shooterSprite && shooterSprite.parent) {
        const globalPos = shooterSprite.getGlobalPosition();
        const localPos = this.toLocal(globalPos);
        return { x: localPos.x, y: localPos.y };
      }
      const slotPos = slotTrayView.getSlotPosition(bullet.slotIndex);
      const half = slotTrayView.getShooterSize() / 2;
      const globalPos = slotTrayView.toGlobal({ x: slotPos.x + half, y: slotPos.y + half });
      const localPos = this.toLocal(globalPos);
      return { x: localPos.x, y: localPos.y };
    }

    const startLocalX =
      boardView.gridStartX +
      bullet.startX * (boardView.tileSize + boardView.gap) +
      boardView.tileSize / 2;
    const startLocalY =
      boardView.gridStartY +
      bullet.startY * (boardView.tileSize + boardView.gap) +
      boardView.tileSize / 2;
    const globalPos = boardView.toGlobal({ x: startLocalX, y: startLocalY });
    const localPos = this.toLocal(globalPos);
    return { x: localPos.x, y: localPos.y };
  }

  /**
   * Synchronizes visual projectile sprites with active core bullet states.
   */
  public update(
    bullets: ReadonlyArray<Readonly<Bullet>>,
    boardView: BoardView,
    slotTrayView?: SlotTrayView,
    particleSystem?: ParticleSystem
  ): void {
    this.activeIdsScratch.clear();

    for (let i = 0; i < bullets.length; i++) {
      const bullet = bullets[i];
      this.activeIdsScratch.add(bullet.id);

      let sprite = this.bulletSprites.get(bullet.id);
      if (!sprite) {
        const ctx = GraphicAssets.getBulletContext(bullet.color);
        sprite = this.spritePool.pop();
        if (sprite) {
          sprite.context = ctx;
          sprite.visible = true;
        } else {
          sprite = new Graphics(ctx);
        }
        this.bulletSprites.set(bullet.id, sprite);
        this.bulletOrigins.set(bullet.id, this.resolveOrigin(bullet, boardView, slotTrayView));
        this.addChild(sprite);
      }

      const origin = this.bulletOrigins.get(bullet.id) ?? this.resolveOrigin(bullet, boardView, slotTrayView);

      const targetBoardX =
        boardView.gridStartX +
        bullet.targetX * (boardView.tileSize + boardView.gap) +
        boardView.tileSize / 2;
      const targetBoardY =
        boardView.gridStartY +
        bullet.targetY * (boardView.tileSize + boardView.gap) +
        boardView.tileSize / 2;
      const globalTarget = boardView.toGlobal({ x: targetBoardX, y: targetBoardY });
      const localTarget = this.toLocal(globalTarget);

      // Smoothly interpolate from shooter muzzle to target center
      const t = Math.min(1, Math.max(0, bullet.progress));
      sprite.x = origin.x + (localTarget.x - origin.x) * t;
      sprite.y = origin.y + (localTarget.y - origin.y) * t;

      // Subtle snowball spin during flight
      sprite.rotation = t * Math.PI * 2.5;

      // Smooth emergence from shooter without distorting circular silhouette
      const launchScale = t < 0.12 ? 0.72 + (t / 0.12) * 0.28 : 1.0;
      sprite.scale.set(launchScale);
      sprite.alpha = t < 0.06 ? 0.8 + (t / 0.06) * 0.2 : 1;

      if (particleSystem && t > 0.04 && t < 0.96 && Math.random() < 0.72) {
        particleSystem.spawnSnowballTrail(sprite.x, sprite.y, bullet.color);
        const tailT = Math.max(0, t - 0.045);
        const tailX = origin.x + (localTarget.x - origin.x) * tailT;
        const tailY = origin.y + (localTarget.y - origin.y) * tailT;
        particleSystem.spawnSnowballTrail(tailX, tailY, bullet.color);
      }
    }

    // Recycle terminated or impacted bullets into pool
    for (const [id, sprite] of this.bulletSprites.entries()) {
      if (!this.activeIdsScratch.has(id)) {
        this.removeChild(sprite);
        sprite.visible = false;
        this.spritePool.push(sprite);
        this.bulletSprites.delete(id);
        this.bulletOrigins.delete(id);
      }
    }
  }

  public getActiveBulletCount(): number {
    return this.bulletSprites.size;
  }
}
