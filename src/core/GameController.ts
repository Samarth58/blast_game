import {
  ColorId,
  GameEvent,
  GameStatus,
  LevelData,
  LossReason,
  SlotIndex,
} from './types';
import { GameEngineConfig, validateConfig } from '../config/gameConfig';
import { DEFAULT_MAGNET_CONFIG } from '../config/boosterConfig';
import { HammerBooster } from './HammerBooster';
import { MagnetBooster } from './MagnetBooster';
import { BoardModel } from './BoardModel';
import { SlotTrayModel } from './SlotTrayModel';
import { QueueModel } from './QueueModel';
import { BulletSystem } from './BulletSystem';

export class GameController {
  public readonly config: GameEngineConfig;
  public readonly levelData: LevelData;

  private board: BoardModel;
  private slotTray: SlotTrayModel;
  private queue: QueueModel;
  private bulletSystem: BulletSystem;

  private status: GameStatus = 'READY';
  private lossReason: LossReason | null = null;
  private totalTicks = 0;
  private magnetActiveUntilTick: number | null = null;

  constructor(levelData: LevelData, configOverrides?: Partial<GameEngineConfig>) {
    this.config = validateConfig(configOverrides);
    this.levelData = levelData;

    this.validateLevelData(levelData);

    this.board = new BoardModel(
      { columns: levelData.board.columns, rows: levelData.board.rows },
      levelData.board.cubes,
      this.config.boardGravity,
      levelData.board.topQueue
    );

    const slotCapacity = levelData.slotCapacity ?? this.config.slotCapacity;
    this.slotTray = new SlotTrayModel(slotCapacity);

    this.queue = new QueueModel(
      { columnCount: levelData.queue.columnCount, stackDepth: levelData.queue.stackDepth },
      levelData.queue.columns,
      this.config.lockedColumnUnlock,
      this.config.mysteryReveal
    );

    this.bulletSystem = new BulletSystem(this.config);
    this.status = 'PLAYING';
  }

  public getStatus(): GameStatus {
    return this.status;
  }

  public getLossReason(): LossReason | null {
    return this.lossReason;
  }

  public getTotalTicks(): number {
    return this.totalTicks;
  }

  public getCurrentTick(): number {
    return this.totalTicks;
  }

  public getBoard(): BoardModel {
    return this.board;
  }

  public getSlotTray(): SlotTrayModel {
    return this.slotTray;
  }

  public getQueue(): QueueModel {
    return this.queue;
  }

  public getBulletSystem(): BulletSystem {
    return this.bulletSystem;
  }

  public isMagnetActive(): boolean {
    return this.magnetActiveUntilTick !== null;
  }

  /**
   * Returns current remaining target units based on config.counterSemantics:
   * - 'total-hp' / 'destruction-work': sum of HP of active cubes
   * - 'remaining-cells': count of active non-destroyed cubes
   */
  public getRemainingTargetUnits(): number {
    if (this.config.counterSemantics === 'remaining-cells') {
      return this.board.getRemainingCubeCount();
    }
    return this.board.getTotalRemainingHp();
  }

  /**
   * Alias for backwards compatibility with HUD tests.
   */
  public getRemainingTargetHp(): number {
    return this.getRemainingTargetUnits();
  }

  /**
   * Dispatches the front-most shooter from a queue column into the first available slot.
   */
  public dispatchShooter(colIndex: number): {
    success: boolean;
    error?: string;
    events: GameEvent[];
  } {
    const events: GameEvent[] = [];

    if (this.status !== 'PLAYING') {
      return { success: false, error: `Game is not active (status: ${this.status})`, events };
    }

    if (this.queue.isColumnLocked(colIndex)) {
      return { success: false, error: `Column ${colIndex} is locked by padlock`, events };
    }

    if (!this.queue.canDispatch(colIndex)) {
      return { success: false, error: `Column ${colIndex} is empty or invalid`, events };
    }

    const targetSlot = this.slotTray.getFirstVacantSlot();
    if (targetSlot === -1) {
      return { success: false, error: 'NO_VACANT_SLOTS', events };
    }

    const { shooter, revealedNext } = this.queue.popHead(colIndex);

    if (revealedNext) {
      events.push({
        type: 'MYSTERY_REVEALED',
        tick: this.totalTicks,
        shooterId: revealedNext.id,
        colIndex,
        revealedColor: revealedNext.color,
      });
    }

    this.slotTray.assignShooter(targetSlot, shooter);
    if (this.levelData.enableColorMerge) {
      const mergeResult = this.slotTray.mergeThreeSameColorShooters();
      if (mergeResult) {
        events.push({
          type: 'SHOOTERS_MERGED',
          tick: this.totalTicks,
          color: mergeResult.color as ColorId,
          mergedSlotIndex: mergeResult.mergedSlotIndex as SlotIndex,
          clearedSlotIndices: mergeResult.clearedSlotIndices as SlotIndex[],
          totalAmmo: mergeResult.totalAmmo,
        });
      }
    }

    events.push({
      type: 'SHOOTER_DISPATCHED',
      tick: this.totalTicks,
      shooterId: shooter.id,
      fromCol: colIndex,
      toSlot: targetSlot,
      color: shooter.color,
      ammo: shooter.ammo,
    });

    return { success: true, events };
  }

  /**
   * Pure fixed-step function advancing simulation by exactly one 1/60s tick.
   * Core has zero time-accumulator or wall-clock reads.
   * Calling tick() N times advances the simulation by exactly N discrete steps.
   */
  public tick(): GameEvent[] {
    if (this.status !== 'PLAYING') {
      return [];
    }

    this.totalTicks++;
    const currentTick = this.totalTicks;
    const events: GameEvent[] = [];

    if (this.magnetActiveUntilTick !== null && currentTick >= this.magnetActiveUntilTick) {
      this.magnetActiveUntilTick = null;
      events.push({
        type: 'MAGNET_EXPIRED',
        tick: currentTick,
      });
    }

    // 1. Tick cooldowns in slot tray
    this.slotTray.tickCooldowns();

    // 2. Advance bullets
    const bulletEvents = this.bulletSystem.update(this.board, this.slotTray.capacity, currentTick);
    events.push(...bulletEvents);

    // Check if any destroyed cube dropped a key
    for (const evt of bulletEvents) {
      if (evt.type === 'CUBE_DESTROYED' && evt.droppedKey) {
        const remainingKeysOnBoard = this.board
          .getAllCubes()
          .filter((c) => c.hp > 0 && Boolean(c.hasKey)).length;

        const unlockedCols = this.queue.addKey(remainingKeysOnBoard);
        for (const colIdx of unlockedCols) {
          events.push({
            type: 'COLUMN_UNLOCKED',
            tick: currentTick,
            colIndex: colIdx,
          });
        }
      }
    }

    // 3. Evaluate firing for ready shooters in slots
    const fireIntervalTicks = Math.max(1, Math.round(60 / this.config.fireRatePerSec));
    const reservedDamage = new Map<string, number>();
    for (const b of this.bulletSystem.getActiveBullets()) {
      reservedDamage.set(b.targetCubeId, (reservedDamage.get(b.targetCubeId) ?? 0) + 1);
    }

    for (let slotIdx = 0; slotIdx < this.slotTray.capacity; slotIdx++) {
      if (!this.slotTray.isSlotReadyToFire(slotIdx)) {
        continue;
      }

      const slotState = this.slotTray.getSlot(slotIdx);
      const shooter = slotState.shooter!;

      // Target selection based on contention policy and targetSelection rule
      const target = this.board.selectTarget(
        shooter.color,
        slotIdx,
        this.slotTray.capacity,
        this.config.targetSelection,
        this.config.targetingMode,
        reservedDamage
      );

      if (target !== null) {
        reservedDamage.set(target.id, (reservedDamage.get(target.id) ?? 0) + 1);
        // Spawn bullet
        const { event: bulletFiredEvent } = this.bulletSystem.spawnBullet(
          slotIdx,
          this.slotTray.capacity,
          shooter.id,
          shooter.color,
          target,
          this.board.columns,
          this.board.rows,
          currentTick
        );
        events.push(bulletFiredEvent);

        // Decrement ammo
        const { remainingAmmo, depleted } = this.slotTray.decrementAmmo(slotIdx, 1);
        events.push({
          type: 'SHOOTER_AMMO_CHANGED',
          tick: currentTick,
          slotIndex: slotIdx,
          shooterId: shooter.id,
          remainingAmmo,
        });

        // Set cooldown
        this.slotTray.setCooldown(slotIdx, fireIntervalTicks);

        // If depleted, pop out and free the slot
        if (depleted) {
          events.push({
            type: 'SHOOTER_DEPLETED',
            tick: currentTick,
            slotIndex: slotIdx,
            shooterId: shooter.id,
            color: shooter.color,
          });

          this.slotTray.freeSlot(slotIdx);
          events.push({
            type: 'SLOT_FREED',
            tick: currentTick,
            slotIndex: slotIdx,
          });
        }
      }
    }

    // 4. Check End-Game Conditions
    // Win Condition: All target cubes destroyed
    if (this.board.isCleared()) {
      this.status = 'WON';
      events.push({
        type: 'LEVEL_WON',
        tick: currentTick,
        totalTicks: currentTick,
      });
      return events;
    }

    // Lose Condition A: Slot Jam
    if (this.slotTray.isFull()) {
      let anyCanFire = false;
      for (const slot of this.slotTray.getOccupiedSlots()) {
        const target = this.board.selectTarget(
          slot.shooter!.color,
          slot.slotIndex,
          this.slotTray.capacity,
          this.config.targetSelection,
          this.config.targetingMode
        );
        if (target !== null) {
          anyCanFire = true;
          break;
        }
      }

      // If no slot can fire and no bullets are in-flight that might clear cubes
      if (!anyCanFire && this.bulletSystem.getActiveBullets().length === 0) {
        this.status = 'LOST';
        this.lossReason = 'SLOT_JAM';
        events.push({
          type: 'LEVEL_LOST',
          tick: currentTick,
          reason: 'SLOT_JAM',
          totalTicks: currentTick,
        });
        return events;
      }
    }

    // Lose Condition B: Ammo Exhaustion (soft-lock prevention)
    if (
      this.config.ammoExhaustionLoss &&
      !this.queue.hasAccessibleMoves() &&
      this.slotTray.isEmpty() &&
      this.bulletSystem.getActiveBullets().length === 0 &&
      !this.board.isCleared()
    ) {
      this.status = 'LOST';
      this.lossReason = 'AMMO_EXHAUSTED';
      events.push({
        type: 'LEVEL_LOST',
        tick: currentTick,
        reason: 'AMMO_EXHAUSTED',
        totalTicks: currentTick,
      });
      return events;
    }

    return events;
  }

  /**
   * Magnet Booster: targets the most abundant exposed color (preferring active slot colors)
   * and pulls/destroys up to 5 exposed cubes of that color.
   */
  public useMagnetBooster(): { success: boolean; events: GameEvent[] } {
    const events: GameEvent[] = [];
    if (this.status !== 'PLAYING') {
      return { success: false, events };
    }

    // Level 11+: Magnetic attraction + 3-disc merge mechanic
    if (this.levelData.id >= DEFAULT_MAGNET_CONFIG.enabledFromLevel) {
      if (this.magnetActiveUntilTick !== null) {
        return { success: false, events };
      }

      const durationTicks = Math.max(1, Math.round((DEFAULT_MAGNET_CONFIG.durationMs / 1000) * 60));
      this.magnetActiveUntilTick = this.totalTicks + durationTicks;

      const excludedIds = new Set(
        this.bulletSystem.getActiveBullets().map((b) => b.targetCubeId)
      );

      const { movements, centerCol, centerRow } = this.board.attractMatchingDiscs(
        DEFAULT_MAGNET_CONFIG.attractionRadius,
        DEFAULT_MAGNET_CONFIG.minimumMergeGroup,
        excludedIds
      );

      events.push({
        type: 'MAGNET_ACTIVATED',
        tick: this.totalTicks,
        durationMs: DEFAULT_MAGNET_CONFIG.durationMs,
        radius: DEFAULT_MAGNET_CONFIG.attractionRadius,
        centerCol,
        centerRow,
      });

      if (movements.length > 0) {
        events.push({
          type: 'DISCS_ATTRACTED',
          tick: this.totalTicks,
          movements,
        });
      }

      this.finalizeBoosterAction(events);
      return { success: true, events };
    }

    const exposed = this.board.getExposedCubes();
    if (exposed.length === 0) {
      return { success: false, events };
    }

    const countsByColor = new Map<string, number>();
    for (const c of exposed) {
      countsByColor.set(c.color, (countsByColor.get(c.color) ?? 0) + 1);
    }

    // Prefer color of an active shooter if exposed, otherwise most abundant exposed color
    let targetColor = exposed[0].color;
    let bestScore = -1;
    const activeColors = new Set(
      this.slotTray.getOccupiedSlots().map((s) => s.shooter?.color).filter(Boolean)
    );
    for (const [color, count] of countsByColor.entries()) {
      const score = count + (activeColors.has(color) ? 10 : 0);
      if (score > bestScore) {
        bestScore = score;
        targetColor = color;
      }
    }

    const targets = exposed.filter((c) => c.color === targetColor).slice(0, 5);
    for (const target of targets) {
      this.applyBoosterDamage(target.id, target.hp, events);
    }

    this.finalizeBoosterAction(events);
    return { success: targets.length > 0, events };
  }

  /**
   * Magnet Booster (Queue Selection): brings the selected shooter bubble at (colIndex, rowIndex)
   * to the front of its column while preserving the relative order of all other shooters.
   */
  public useMagnetQueueBooster(colIndex: number, rowIndex: number): { success: boolean; events: GameEvent[] } {
    const events: GameEvent[] = [];
    if (this.status !== 'PLAYING') {
      return { success: false, events };
    }

    const res = MagnetBooster.apply(this.queue, colIndex, rowIndex);
    if (!res.success || !res.shooter) {
      return { success: false, events };
    }

    events.push({
      type: 'MAGNET_QUEUE_MOVED',
      tick: this.totalTicks,
      colIndex: res.colIndex,
      fromRowIndex: res.fromRowIndex,
      shooterId: res.shooter.id,
    });

    this.finalizeBoosterAction(events);
    return { success: true, events };
  }

  /**
   * Hammer Booster: strikes a standard colored cube at (col, row) and clears
   * all eligible standard cubes of that same color across the entire board simultaneously.
   * Excludes multi-HP obstacles, chests, keys, locked objects, and special entities.
   */
  public useHammerBooster(col: number, row: number): { success: boolean; events: GameEvent[] } {
    const events: GameEvent[] = [];
    if (this.status !== 'PLAYING') {
      return { success: false, events };
    }

    const res = HammerBooster.collectMatchingStandardCubes(this.board, col, row);
    if (!res.success || !res.targetColor || res.clearedCubes.length === 0) {
      return { success: false, events };
    }

    const clearedPositions = res.clearedCubes.map((c) => ({ col: c.col, row: c.row }));
    const processedIds = new Set<string>();

    for (const cube of res.clearedCubes) {
      if (processedIds.has(cube.id)) continue;
      processedIds.add(cube.id);
      const current = this.board.getCube(cube.id);
      if (current && current.hp > 0) {
        this.applyBoosterDamage(current.id, current.hp, events);
      }
    }

    events.push({
      type: 'HAMMER_COLOR_CLEARED',
      tick: this.totalTicks,
      color: res.targetColor,
      clearedCount: processedIds.size,
      clearedPositions,
    });

    this.finalizeBoosterAction(events);
    return { success: true, events };
  }

  /**
   * Wand Booster: blasts all currently exposed cubes along the bottom front line (5 damage each).
   */
  public useWandBooster(): { success: boolean; events: GameEvent[] } {
    const events: GameEvent[] = [];
    if (this.status !== 'PLAYING') {
      return { success: false, events };
    }

    const exposed = this.board.getExposedCubes();
    if (exposed.length === 0) {
      return { success: false, events };
    }

    for (const target of exposed) {
      if (this.board.getCube(target.id)) {
        this.applyBoosterDamage(target.id, 5, events);
      }
    }

    this.finalizeBoosterAction(events);
    return { success: true, events };
  }

  private applyBoosterDamage(cubeId: string, damage: number, events: GameEvent[]): void {
    const cube = this.board.getCube(cubeId);
    if (!cube || cube.hp <= 0) return;

    const res = this.board.damageCube(cubeId, damage);
    events.push({
      type: 'CUBE_DAMAGED',
      tick: this.totalTicks,
      cubeId: res.cube.id,
      col: res.cube.col,
      row: res.cube.row,
      damage,
      remainingHp: res.remainingHp,
      color: res.cube.color,
    });

    if (res.destroyed) {
      events.push({
        type: 'CUBE_DESTROYED',
        tick: this.totalTicks,
        cubeId: res.cube.id,
        col: res.cube.col,
        row: res.cube.row,
        color: res.cube.color,
        droppedKey: res.droppedKey,
      });

      for (const rep of res.replenishedCubes) {
        events.push({
          type: 'CUBE_REPLENISHED',
          tick: this.totalTicks,
          cubeId: rep.id,
          col: rep.col,
          row: rep.row,
          color: rep.color,
        });
      }

      if (res.droppedKey) {
        const remainingKeys = this.board
          .getAllCubes()
          .filter((c) => c.hp > 0 && Boolean(c.hasKey)).length;

        const unlockedCols = this.queue.addKey(remainingKeys);
        for (const colIdx of unlockedCols) {
          events.push({
            type: 'COLUMN_UNLOCKED',
            tick: this.totalTicks,
            colIndex: colIdx,
          });
        }
      }
    }
  }

  private finalizeBoosterAction(events: GameEvent[]): void {
    // Board disc auto-merge disabled; 3-shooter tray merge remains active.
    if (this.board.isCleared() && this.bulletSystem.getActiveBullets().length === 0) {
      this.status = 'WON';
      this.magnetActiveUntilTick = null;
      events.push({
        type: 'LEVEL_WON',
        tick: this.totalTicks,
        totalTicks: this.totalTicks,
      });
    }
  }

  private validateLevelData(level: LevelData): void {
    if (!level || typeof level !== 'object') {
      throw new Error('LevelData must be a defined object.');
    }

    if (!level.board || level.board.columns <= 0 || level.board.rows <= 0) {
      throw new Error(`Invalid level board dimensions: ${level.board?.columns}x${level.board?.rows}.`);
    }

    if (!Array.isArray(level.board.cubes) || level.board.cubes.length === 0) {
      throw new Error('Level board must contain at least one cube.');
    }

    if (!level.queue || level.queue.columnCount <= 0 || level.queue.stackDepth <= 0) {
      throw new Error(`Invalid level queue dimensions: ${level.queue?.columnCount}x${level.queue?.stackDepth}.`);
    }

    if (!Array.isArray(level.queue.columns) || level.queue.columns.length !== level.queue.columnCount) {
      throw new Error(
        `Queue column array length (${level.queue.columns?.length}) does not match columnCount (${level.queue.columnCount}).`
      );
    }

    // Check padlock key availability: if any column is locked, ensure keys exist on board
    let totalKeysRequired = 0;
    for (const col of level.queue.columns) {
      if (col.isLocked) {
        totalKeysRequired += (col.requiredKeys ?? 1) - (col.collectedKeys ?? 0);
      }
    }

    if (totalKeysRequired > 0) {
      const visibleKeys = level.board.cubes.filter((c) => Boolean(c.hasKey)).length;
      const reserveKeys = (level.board.topQueue ?? [])
        .flat()
        .filter((c) => Boolean(c.hasKey)).length;
      const keysOnBoard = visibleKeys + reserveKeys;
      if (keysOnBoard < totalKeysRequired) {
        throw new Error(
          `Level configuration error: locked queue requires ${totalKeysRequired} key(s), but board only contains ${keysOnBoard} key(s).`
        );
      }
    }
  }
}
