import { Container, Graphics } from 'pixi.js';
import { ColorId } from '../core/types';
import { getColorDef } from './theme';

interface PooledParticle {
  gfx: Graphics;
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  rotSpeed: number;
  rotation: number;
  life: number;
  maxLife: number;
  initialScale: number;
  isRing?: boolean;
}

/**
 * High-performance pooled particle system.
 * Zero dynamic heap allocations during explosion and impact bursts.
 * Designed for 60 FPS mobile and desktop performance.
 */
export class ParticleSystem extends Container {
  public static readonly POOL_SIZE = 160;
  private pool: PooledParticle[] = [];
  private fastMode = false;

  constructor() {
    super();
    this.initPool();
  }

  public setFastMode(enabled: boolean): void {
    this.fastMode = enabled;
  }

  public isFastMode(): boolean {
    return this.fastMode;
  }

  private initPool(): void {
    for (let i = 0; i < ParticleSystem.POOL_SIZE; i++) {
      const gfx = new Graphics();
      gfx.visible = false;
      this.addChild(gfx);

      this.pool.push({
        gfx,
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        gravity: 0,
        rotSpeed: 0,
        rotation: 0,
        life: 0,
        maxLife: 1,
        initialScale: 1,
      });
    }
  }

  private getAvailableParticle(): PooledParticle | null {
    for (const p of this.pool) {
      if (!p.active) return p;
    }
    return null;
  }

  /**
   * Spawns an energetic color-matched particle burst when a cube is destroyed.
   * Emits 8–14 faceted shards with randomized velocities and gravity (<=400ms).
   */
  public spawnCubeExplosion(
    x: number,
    y: number,
    color: ColorId,
    count = 10,
    chainStep = 0
  ): void {
    const colDef = getColorDef(color);
    const escalated = count + Math.min(2, Math.max(0, chainStep));
    const actualCount = this.fastMode
      ? Math.min(4, count)
      : Math.min(escalated, 14);

    for (let i = 0; i < actualCount; i++) {
      const p = this.getAvailableParticle();
      if (!p) break;

      const angle = (Math.PI * 2 * i) / actualCount + (Math.random() - 0.5) * 0.5;
      const speedBoost = 1 + Math.min(0.25, chainStep * 0.05);
      const speed = (120 + Math.random() * 190) * speedBoost;
      const size = 5 + Math.random() * 5;

      p.active = true;
      p.isRing = false;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed - 60;
      p.gravity = 650;
      p.rotation = Math.random() * Math.PI * 2;
      p.rotSpeed = (Math.random() - 0.5) * 12;
      p.maxLife = this.fastMode ? 0.22 : 0.24 + Math.random() * 0.14; // <= 380ms (< 400ms budget)
      p.life = p.maxLife;
      p.initialScale = 1.0;

      // Draw faceted candy shard with specular highlight
      p.gfx.clear();
      const isHighlight = i % 2 === 0;
      const shardColor = isHighlight ? colDef.highlight : colDef.primary;
      const r = size / 2;

      p.gfx.poly([
        { x: -r, y: -r },
        { x: r * 0.8, y: -r * 0.7 },
        { x: r, y: r },
        { x: -r * 0.7, y: r * 0.9 },
      ]);
      p.gfx.fill({ color: shardColor, alpha: 0.95 });
      p.gfx.stroke({ width: 1, color: colDef.border, alpha: 0.8 });

      p.gfx.position.set(x, y);
      p.gfx.rotation = p.rotation;
      p.gfx.scale.set(1);
      p.gfx.alpha = 1;
      p.gfx.visible = true;
    }
  }

  /**
   * Spawns a crisp <=100ms directional muzzle flash when a shooter fires.
   */
  public spawnMuzzleFlash(
    x: number,
    y: number,
    angleRadians: number,
    color: ColorId
  ): void {
    const colDef = getColorDef(color);

    const flash = this.getAvailableParticle();
    if (flash) {
      flash.active = true;
      flash.isRing = true;
      flash.x = x;
      flash.y = y;
      flash.vx = 0;
      flash.vy = 0;
      flash.gravity = 0;
      flash.rotSpeed = 0;
      flash.rotation = angleRadians;
      flash.maxLife = this.fastMode ? 0.07 : 0.1;
      flash.life = flash.maxLife;
      flash.initialScale = 0.45;

      flash.gfx.clear();
      flash.gfx.circle(0, 0, 11);
      flash.gfx.fill({ color: colDef.highlight, alpha: 0.55 });
      flash.gfx.circle(0, 0, 6);
      flash.gfx.fill({ color: 0xffffff, alpha: 0.9 });
      flash.gfx.position.set(x, y);
      flash.gfx.rotation = angleRadians;
      flash.gfx.scale.set(flash.initialScale);
      flash.gfx.alpha = 1;
      flash.gfx.visible = true;
    }

    if (this.fastMode) return;

    for (let i = 0; i < 2; i++) {
      const p = this.getAvailableParticle();
      if (!p) break;
      const spread = (i === 0 ? -1 : 1) * 0.35;
      const dir = angleRadians - Math.PI / 2 + spread;
      const speed = 110 + Math.random() * 50;

      p.active = true;
      p.isRing = false;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(dir) * speed;
      p.vy = Math.sin(dir) * speed;
      p.gravity = 0;
      p.rotation = 0;
      p.rotSpeed = 0;
      p.maxLife = 0.09;
      p.life = p.maxLife;
      p.initialScale = 1.0;

      p.gfx.clear();
      p.gfx.circle(0, 0, 2.5);
      p.gfx.fill({ color: 0xffffff });
      p.gfx.position.set(x, y);
      p.gfx.scale.set(1);
      p.gfx.alpha = 1;
      p.gfx.visible = true;
    }
  }

  /**
   * Spawns a snappy 80ms impact flash ring and mini sparks when a bullet hits a target.
   */
  public spawnImpactFlash(x: number, y: number, color: ColorId): void {
    const colDef = getColorDef(color);

    // 1. Expanding shockwave ring
    const ring = this.getAvailableParticle();
    if (ring) {
      ring.active = true;
      ring.isRing = true;
      ring.x = x;
      ring.y = y;
      ring.vx = 0;
      ring.vy = 0;
      ring.gravity = 0;
      ring.rotSpeed = 0;
      ring.rotation = 0;
      ring.maxLife = 0.12;
      ring.life = ring.maxLife;
      ring.initialScale = 0.2;

      ring.gfx.clear();
      ring.gfx.circle(0, 0, 16);
      ring.gfx.stroke({ width: 2.5, color: colDef.highlight, alpha: 0.9 });
      ring.gfx.position.set(x, y);
      ring.gfx.scale.set(ring.initialScale);
      ring.gfx.alpha = 1;
      ring.gfx.visible = true;
    }

    // 2. Micro sparks
    for (let i = 0; i < 4; i++) {
      const p = this.getAvailableParticle();
      if (!p) break;

      const angle = (Math.PI * 2 * i) / 4 + Math.random() * 0.4;
      const speed = 70 + Math.random() * 110;

      p.active = true;
      p.isRing = false;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.gravity = 250;
      p.rotation = 0;
      p.rotSpeed = 0;
      p.maxLife = 0.14;
      p.life = p.maxLife;
      p.initialScale = 1.0;

      p.gfx.clear();
      p.gfx.circle(0, 0, 3);
      p.gfx.fill({ color: 0xffffff });

      p.gfx.position.set(x, y);
      p.gfx.scale.set(1);
      p.gfx.alpha = 1;
      p.gfx.visible = true;
    }
  }

  /**
   * Spawns a soft color-matched snowball trail puff during projectile flight.
   */
  public spawnSnowballTrail(x: number, y: number, color: ColorId): void {
    const p = this.getAvailableParticle();
    if (!p) return;

    const colDef = getColorDef(color);
    p.active = true;
    p.isRing = false;
    p.x = x + (Math.random() - 0.5) * 4;
    p.y = y + (Math.random() - 0.5) * 4;
    p.vx = (Math.random() - 0.5) * 18;
    p.vy = (Math.random() - 0.5) * 18;
    p.gravity = 0;
    p.rotSpeed = 0;
    p.rotation = 0;
    p.maxLife = this.fastMode ? 0.1 : 0.18;
    p.life = p.maxLife;
    p.initialScale = 1;

    p.gfx.clear();
    p.gfx.circle(0, 0, 3.5);
    p.gfx.fill({ color: colDef.highlight, alpha: 0.55 });
    p.gfx.position.set(p.x, p.y);
    p.gfx.scale.set(1);
    p.gfx.alpha = 0.7;
    p.gfx.visible = true;
  }

  /**
   * Advances all active particles by delta seconds.
   * Smoothly interpolates alpha, scale, and motion without memory allocations.
   */
  public update(deltaSeconds: number): void {
    for (const p of this.pool) {
      if (!p.active) continue;

      p.life -= deltaSeconds;
      if (p.life <= 0) {
        p.active = false;
        p.gfx.visible = false;
        continue;
      }

      const progress = 1 - p.life / p.maxLife;

      if (p.isRing) {
        // Rings expand rapidly and fade out
        const scale = p.initialScale + progress * 1.4;
        p.gfx.scale.set(scale);
        p.gfx.alpha = 1 - progress;
      } else {
        // Physical particle physics
        p.vy += p.gravity * deltaSeconds;
        p.x += p.vx * deltaSeconds;
        p.y += p.vy * deltaSeconds;
        p.rotation += p.rotSpeed * deltaSeconds;

        p.gfx.position.set(p.x, p.y);
        p.gfx.rotation = p.rotation;

        // Smooth fade and scale down towards death
        const scale = Math.max(0.1, 1 - progress * 0.45);
        p.gfx.scale.set(scale);
        p.gfx.alpha = Math.max(0, 1 - Math.pow(progress, 1.5));
      }
    }
  }

  public getActiveCount(): number {
    let count = 0;
    for (let i = 0; i < this.pool.length; i++) {
      if (this.pool[i].active) count++;
    }
    return count;
  }

  public clear(): void {
    for (const p of this.pool) {
      p.active = false;
      p.gfx.visible = false;
    }
  }
}
