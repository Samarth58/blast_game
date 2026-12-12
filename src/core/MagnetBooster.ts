import { QueueModel } from './QueueModel';
import { ShooterDef } from './types';

export interface MagnetTarget {
  colIndex: number;
  rowIndex: number;
  shooter: ShooterDef;
}

export interface MagnetApplyResult {
  success: boolean;
  shooter: ShooterDef | null;
  colIndex: number;
  fromRowIndex: number;
}

/**
 * Deterministic Magnet booster logic:
 * Allows selecting any non-front shooter in any queue column (including locked columns)
 * and bringing it to the front (rowIndex 0) while preserving relative order and lock state.
 */
export class MagnetBooster {
  public static getEligibleTargets(queue: QueueModel): MagnetTarget[] {
    const targets: MagnetTarget[] = [];
    const cols = queue.getColumns();
    for (let colIndex = 0; colIndex < cols.length; colIndex++) {
      const col = cols[colIndex];
      for (let rowIndex = 1; rowIndex < col.shooters.length; rowIndex++) {
        targets.push({
          colIndex,
          rowIndex,
          shooter: col.shooters[rowIndex],
        });
      }
    }
    return targets;
  }

  public static isValidTarget(queue: QueueModel, colIndex: number, rowIndex: number): boolean {
    return queue.isEligibleForMagnet(colIndex, rowIndex);
  }

  public static apply(
    queue: QueueModel,
    colIndex: number,
    rowIndex: number
  ): MagnetApplyResult {
    if (!this.isValidTarget(queue, colIndex, rowIndex)) {
      return { success: false, shooter: null, colIndex, fromRowIndex: rowIndex };
    }
    const { shooter, moved } = queue.bringToFront(colIndex, rowIndex);
    return {
      success: moved,
      shooter,
      colIndex,
      fromRowIndex: rowIndex,
    };
  }
}
