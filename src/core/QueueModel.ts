import { QueueColumnDef, ShooterDef } from './types';
import { LockedColumnUnlockRule, MysteryRevealRule } from '../config/gameConfig';

export interface QueueDimensions {
  columnCount: number;
  stackDepth: number;
}

export class QueueModel {
  public readonly columnCount: number;
  public readonly stackDepth: number;
  public readonly lockedColumnUnlockRule: LockedColumnUnlockRule;
  public readonly mysteryRevealRule: MysteryRevealRule;
  private columns: QueueColumnDef[];

  constructor(
    dimensions: QueueDimensions,
    initialColumns: QueueColumnDef[],
    lockedColumnUnlockRule: LockedColumnUnlockRule = 'all-keys-cleared',
    mysteryRevealRule: MysteryRevealRule = 'on-predecessor-dispatch'
  ) {
    if (dimensions.columnCount <= 0 || dimensions.stackDepth <= 0) {
      throw new Error(
        `Invalid queue dimensions: ${dimensions.columnCount}x${dimensions.stackDepth}. Must be positive.`
      );
    }
    if (initialColumns.length !== dimensions.columnCount) {
      throw new Error(
        `Queue column count mismatch: expected ${dimensions.columnCount}, got ${initialColumns.length}.`
      );
    }

    this.columnCount = dimensions.columnCount;
    this.stackDepth = dimensions.stackDepth;
    this.lockedColumnUnlockRule = lockedColumnUnlockRule;
    this.mysteryRevealRule = mysteryRevealRule;

    // Deep-clone column definitions and validate
    this.columns = initialColumns.map((col, colIdx) => {
      const clonedShooters = col.shooters.map((s) => {
        if (s.ammo <= 0) {
          throw new Error(`Shooter ${s.id} in column ${colIdx} has invalid ammo (${s.ammo}). Must be > 0.`);
        }
        return { ...s };
      });

      // If the front shooter is marked as mystery, reveal it immediately upon creation
      if (clonedShooters.length > 0 && clonedShooters[0].isMystery) {
        clonedShooters[0].isMystery = false;
        if (clonedShooters[0].mysteryRevealedColor) {
          clonedShooters[0].color = clonedShooters[0].mysteryRevealedColor;
        }
      }

      return {
        isLocked: Boolean(col.isLocked),
        requiredKeys: col.requiredKeys ?? 0,
        collectedKeys: col.collectedKeys ?? 0,
        shooters: clonedShooters,
      };
    });
  }

  public getColumnCount(): number {
    return this.columnCount;
  }

  public getColumn(colIndex: number): QueueColumnDef {
    this.validateColIndex(colIndex);
    return this.columns[colIndex];
  }

  public getAllColumns(): ReadonlyArray<QueueColumnDef> {
    return this.columns;
  }

  public getColumns(): ReadonlyArray<QueueColumnDef> {
    return this.columns;
  }

  public isColumnLocked(colIndex: number): boolean {
    this.validateColIndex(colIndex);
    return Boolean(this.columns[colIndex].isLocked);
  }

  public canDispatch(colIndex: number): boolean {
    if (colIndex < 0 || colIndex >= this.columnCount) return false;
    const col = this.columns[colIndex];
    return !col.isLocked && col.shooters.length > 0;
  }

  public peekHead(colIndex: number): ShooterDef | null {
    if (!this.canDispatch(colIndex)) return null;
    return this.columns[colIndex].shooters[0];
  }

  /**
   * Dispatches the front-most shooter from a column and reveals any newly exposed mystery shooter.
   */
  public popHead(colIndex: number): {
    shooter: ShooterDef;
    revealedNext: ShooterDef | null;
  } {
    this.validateColIndex(colIndex);
    const col = this.columns[colIndex];

    if (col.isLocked) {
      throw new Error(`Cannot dispatch from locked column ${colIndex}.`);
    }
    if (col.shooters.length === 0) {
      throw new Error(`Cannot dispatch from empty column ${colIndex}.`);
    }

    const dispatchedShooter = col.shooters.shift()!;
    let revealedNext: ShooterDef | null = null;

    // Check if the new front shooter was a mystery block
    if (col.shooters.length > 0) {
      const nextShooter = col.shooters[0];
      if (nextShooter.isMystery) {
        // Both 'on-predecessor-dispatch' and 'on-reach-head' reveal when it becomes head
        nextShooter.isMystery = false;
        if (nextShooter.mysteryRevealedColor) {
          nextShooter.color = nextShooter.mysteryRevealedColor;
        }
        revealedNext = nextShooter;
      }
    }

    return {
      shooter: dispatchedShooter,
      revealedNext,
    };
  }

  /**
   * Applies a collected key to unlock padlocks. Returns list of column indices unlocked.
   */
  public addKey(totalKeysRemainingOnBoard: number = 0): number[] {
    const unlockedCols: number[] = [];

    for (let c = 0; c < this.columns.length; c++) {
      const col = this.columns[c];
      if (col.isLocked) {
        if (this.lockedColumnUnlockRule === 'all-keys-cleared') {
          if (totalKeysRemainingOnBoard === 0) {
            col.isLocked = false;
            unlockedCols.push(c);
          }
        } else {
          // 'per-key-count' default
          col.collectedKeys = (col.collectedKeys ?? 0) + 1;
          if (col.collectedKeys >= (col.requiredKeys ?? 1)) {
            col.isLocked = false;
            unlockedCols.push(c);
          }
        }
      }
    }

    return unlockedCols;
  }

  public unlockColumn(colIndex: number): void {
    this.validateColIndex(colIndex);
    this.columns[colIndex].isLocked = false;
  }

  public getTotalShooterCount(): number {
    return this.columns.reduce((sum, col) => sum + col.shooters.length, 0);
  }

  public isEmpty(): boolean {
    return this.getTotalShooterCount() === 0;
  }

  public hasAccessibleMoves(): boolean {
    for (let c = 0; c < this.columnCount; c++) {
      if (this.canDispatch(c)) return true;
    }
    return false;
  }

  public isEligibleForMagnet(colIndex: number, rowIndex: number): boolean {
    if (colIndex < 0 || colIndex >= this.columnCount || !Number.isInteger(colIndex)) return false;
    const col = this.columns[colIndex];
    if (!Number.isInteger(rowIndex) || rowIndex < 1 || rowIndex >= col.shooters.length) return false;
    return true;
  }

  /**
   * Moves a shooter at (colIndex, rowIndex) to the front (index 0) of its column,
   * preserving the relative order of all other shooters in that column.
   * Allowed on both unlocked and locked columns for Magnet selection without unlocking.
   */
  public bringToFront(colIndex: number, rowIndex: number): { shooter: ShooterDef; moved: boolean } {
    this.validateColIndex(colIndex);
    const col = this.columns[colIndex];
    if (!Number.isInteger(rowIndex) || rowIndex < 0 || rowIndex >= col.shooters.length) {
      throw new Error(`Invalid shooter rowIndex ${rowIndex} in column ${colIndex}.`);
    }
    if (rowIndex === 0) {
      return { shooter: col.shooters[0], moved: false };
    }

    const [selected] = col.shooters.splice(rowIndex, 1);
    if (selected.isMystery) {
      selected.isMystery = false;
      if (selected.mysteryRevealedColor) {
        selected.color = selected.mysteryRevealedColor;
      }
    }
    col.shooters.unshift(selected);
    return { shooter: selected, moved: true };
  }

  private validateColIndex(colIndex: number): void {
    if (colIndex < 0 || colIndex >= this.columnCount || !Number.isInteger(colIndex)) {
      throw new Error(`Invalid queue colIndex: ${colIndex}. Column count is ${this.columnCount}.`);
    }
  }
}
