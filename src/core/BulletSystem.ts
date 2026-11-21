import { Bullet, CubeDef, GameEvent } from './types';
import { BoardModel } from './BoardModel';
import { GameEngineConfig } from '../config/gameConfig';

export class BulletSystem {
  private bullets: Bullet[] = [];
  private bulletIdCounter = 0;
  private readonly config: GameEngineConfig;

  constructor(config: GameEngineConfig) {
    this.config = config;
  }

  public getActiveBullets(): ReadonlyArray<Bullet> {
    return this.bullets;
  }

  public spawnBullet(
    slotIndex: number,
    totalSlots: number,
    shooterId: string,
    color: string,
    target: CubeDef,
    boardColumns: number,
    boardRows: number,
    tick: number = 0
  ): { bullet: Bullet; event: GameEvent } {
    this.bulletIdCounter++;
    const bulletId = `b_${this.bulletIdCounter}`;

    // Slot position in logical board coordinate space
    const startX = (slotIndex / Math.max(1, totalSlots - 1)) * (boardColumns - 1);
    const startY = boardRows + 0.8; // Just below board

    const targetX = target.col;
    const targetY = target.row;

    const distance = Math.hypot(targetX - startX, targetY - startY);
    const tilesPerTick = this.config.bulletSpeedTilesPerSec / 60;
    const progressPerTick = distance > 0 ? tilesPerTick / distance : 1.0;

    const bullet: Bullet = {
      id: bulletId,
      slotIndex,
      shooterId,
      color,
      targetCubeId: target.id,
      x: startX,
      y: startY,
      startX,
      startY,
      targetX,
      targetY,
      progress: 0,
      progressPerTick,
    };

    this.bullets.push(bullet);

    const event: GameEvent = {
      type: 'BULLET_FIRED',
      tick,
      bulletId,
      slotIndex,
      shooterId,
      color,
      targetCubeId: target.id,
      startX,
      startY,
      targetX,
      targetY,
    };

    return { bullet, event };
  }

  /**
   * Advances all active bullets by 1 tick (1/60s).
   * Resolves hits and in-flight retargeting.
   */
  public update(board: BoardModel, totalSlots: number, currentTick: number = 0): GameEvent[] {
    const events: GameEvent[] = [];
    const remainingBullets: Bullet[] = [];

    for (const bullet of this.bullets) {
      bullet.progress += bullet.progressPerTick;

      // In-flight retargeting check if target was destroyed mid-flight
      let targetCube = board.getCube(bullet.targetCubeId);
      if (this.config.inFlightRetarget && (!targetCube || targetCube.hp <= 0)) {
        const newTarget = board.selectTarget(
          bullet.color,
          bullet.slotIndex,
          totalSlots,
          this.config.targetSelection,
          this.config.targetingMode
        );

        if (newTarget && newTarget.id !== bullet.targetCubeId) {
          const oldTargetId = bullet.targetCubeId;
          bullet.targetCubeId = newTarget.id;
          bullet.targetX = newTarget.col;
          bullet.targetY = newTarget.row;

          // Re-evaluate distance from current position
          const remDist = Math.hypot(bullet.targetX - bullet.x, bullet.targetY - bullet.y);
          const tilesPerTick = this.config.bulletSpeedTilesPerSec / 60;
          bullet.progress = 0;
          bullet.startX = bullet.x;
          bullet.startY = bullet.y;
          bullet.progressPerTick = remDist > 0 ? tilesPerTick / remDist : 1.0;

          events.push({
            type: 'TARGET_RETARGETED',
            tick: currentTick,
            bulletId: bullet.id,
            oldTargetId,
            newTargetId: newTarget.id,
          });

          targetCube = newTarget;
        }
      }

      // Interpolate current coordinates
      const clampedProgress = Math.min(1.0, bullet.progress);
      bullet.x = bullet.startX + (bullet.targetX - bullet.startX) * clampedProgress;
      bullet.y = bullet.startY + (bullet.targetY - bullet.startY) * clampedProgress;

      if (bullet.progress >= 1.0) {
        // Bullet reached destination
        if (targetCube && targetCube.hp > 0) {
          const damageResult = board.damageCube(targetCube.id, 1);

          events.push({
            type: 'BULLET_HIT',
            tick: currentTick,
            bulletId: bullet.id,
            cubeId: targetCube.id,
            damage: 1,
            remainingHp: damageResult.remainingHp,
          });

          events.push({
            type: 'CUBE_DAMAGED',
            tick: currentTick,
            cubeId: targetCube.id,
            col: targetCube.col,
            row: targetCube.row,
            damage: 1,
            remainingHp: damageResult.remainingHp,
            color: targetCube.color,
          });

          if (damageResult.destroyed) {
            events.push({
              type: 'CUBE_DESTROYED',
              tick: currentTick,
              cubeId: targetCube.id,
              col: targetCube.col,
              row: targetCube.row,
              color: targetCube.color,
              droppedKey: damageResult.droppedKey,
            });
          }
        }
      } else {
        remainingBullets.push(bullet);
      }
    }

    this.bullets = remainingBullets;
    return events;
  }

  public clear(): void {
    this.bullets = [];
  }
}
