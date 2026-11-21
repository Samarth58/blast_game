import { CubeDef, CubeId, ColorId } from './types';
import { TargetSelectionRule, TargetingMode } from '../config/gameConfig';

export interface BoardDimensions {
  columns: number;
  rows: number;
}

export class BoardModel {
  public readonly columns: number;
  public readonly rows: number;
  private readonly gravity: boolean;
  private cubesById: Map<CubeId, CubeDef> = new Map();
  // Grid layout: [col][row] -> CubeDef | null
  private grid: (CubeDef | null)[][] = [];

  constructor(dimensions: BoardDimensions, initialCubes: CubeDef[], gravity: boolean = false) {
    if (dimensions.columns <= 0 || dimensions.rows <= 0) {
      throw new Error(`Invalid board dimensions: ${dimensions.columns}x${dimensions.rows}. Must be positive.`);
    }

    this.columns = dimensions.columns;
    this.rows = dimensions.rows;
    this.gravity = gravity;

    // Initialize empty grid
    this.grid = Array.from({ length: this.columns }, () =>
      Array.from({ length: this.rows }, () => null)
    );

    // Populate cubes
    for (const cube of initialCubes) {
      if (cube.col < 0 || cube.col >= this.columns || cube.row < 0 || cube.row >= this.rows) {
        throw new Error(
          `Cube ${cube.id} positioned at (${cube.col}, ${cube.row}) is out of board bounds (${this.columns}x${this.rows}).`
        );
      }
      if (cube.hp <= 0) {
        throw new Error(`Cube ${cube.id} must have positive HP, got ${cube.hp}.`);
      }

      const clone: CubeDef = { ...cube };
      this.cubesById.set(clone.id, clone);
      this.grid[clone.col][clone.row] = clone;
    }
  }

  public getCube(id: CubeId): CubeDef | null {
    return this.cubesById.get(id) ?? null;
  }

  public getCubeAt(col: number, row: number): CubeDef | null {
    if (col < 0 || col >= this.columns || row < 0 || row >= this.rows) {
      return null;
    }
    return this.grid[col][row];
  }

  /**
   * Queries all cubes currently exposed from the bottom (unobstructed line of sight).
   * In a top-anchored board without gravity, for each column this is the cube with the
   * largest row index (highest Y, closest to the shooter tray).
   */
  public getExposedCubes(): CubeDef[] {
    const exposed: CubeDef[] = [];

    for (let c = 0; c < this.columns; c++) {
      // Scan from bottom row (rows - 1) up to row 0
      for (let r = this.rows - 1; r >= 0; r--) {
        const cube = this.grid[c][r];
        if (cube !== null && cube.hp > 0) {
          exposed.push(cube);
          break; // Only the bottom-most active cube in this column is exposed
        }
      }
    }

    return exposed;
  }

  /**
   * Returns all exposed cubes that match a specific color.
   */
  public getExposedCubesByColor(color: ColorId): CubeDef[] {
    return this.getExposedCubes().filter((cube) => cube.color === color);
  }

  /**
   * Selects an optimal exposed target matching the given color based on selection rules.
   */
  public selectTarget(
    color: ColorId,
    shooterSlotIndex: number,
    totalSlots: number,
    selectionRule: TargetSelectionRule = 'lowest-y',
    targetingMode: TargetingMode = 'board-wide'
  ): CubeDef | null {
    let candidates = this.getExposedCubesByColor(color);

    if (candidates.length === 0) {
      return null;
    }

    // If lane-bound, filter candidates to the column corresponding to the slot
    if (targetingMode === 'lane-bound') {
      const targetCol = Math.round((shooterSlotIndex / Math.max(1, totalSlots - 1)) * (this.columns - 1));
      candidates = candidates.filter((cube) => cube.col === targetCol);
      if (candidates.length === 0) {
        return null;
      }
    }

    // Approximate slot X position in board column space
    const slotXInCols = (shooterSlotIndex / Math.max(1, totalSlots - 1)) * (this.columns - 1);
    const slotYInRows = this.rows + 1; // Below the board

    switch (selectionRule) {
      case 'lowest-y': {
        // Highest row index (closest to slots). Tie-break by closest column distance to shooter
        return candidates.reduce((best, cur) => {
          if (cur.row > best.row) return cur;
          if (cur.row === best.row) {
            const distCur = Math.abs(cur.col - slotXInCols);
            const distBest = Math.abs(best.col - slotXInCols);
            return distCur < distBest ? cur : best;
          }
          return best;
        });
      }

      case 'closest-distance': {
        // Minimal Euclidean distance to the slot
        return candidates.reduce((best, cur) => {
          const dCur = Math.hypot(cur.col - slotXInCols, cur.row - slotYInRows);
          const dBest = Math.hypot(best.col - slotXInCols, best.row - slotYInRows);
          return dCur < dBest ? cur : best;
        });
      }

      case 'left-to-right': {
        // Lowest column index, then highest row index
        return candidates.reduce((best, cur) => {
          if (cur.col < best.col) return cur;
          if (cur.col === best.col) return cur.row > best.row ? cur : best;
          return best;
        });
      }

      default:
        return candidates[0];
    }
  }

  /**
   * Applies damage to a specific cube.
   * Returns result details including whether it was destroyed and whether a key dropped.
   */
  public damageCube(
    cubeId: CubeId,
    damage: number = 1
  ): { destroyed: boolean; remainingHp: number; droppedKey: boolean; cube: CubeDef } {
    const cube = this.cubesById.get(cubeId);
    if (!cube || cube.hp <= 0) {
      throw new Error(`Cannot damage non-existent or already destroyed cube: ${cubeId}`);
    }

    const actualDamage = Math.min(cube.hp, damage);
    cube.hp -= actualDamage;

    const destroyed = cube.hp <= 0;
    const droppedKey = destroyed && Boolean(cube.hasKey);

    if (destroyed) {
      this.grid[cube.col][cube.row] = null;

      if (this.gravity) {
        this.applyGravityToColumn(cube.col);
      }
    }

    return {
      destroyed,
      remainingHp: cube.hp,
      droppedKey,
      cube,
    };
  }

  /**
   * When boardGravity=true, drops cubes downward into any empty spaces in a column.
   */
  private applyGravityToColumn(col: number): void {
    let writeRow = this.rows - 1;

    for (let r = this.rows - 1; r >= 0; r--) {
      const cube = this.grid[col][r];
      if (cube !== null) {
        if (r !== writeRow) {
          this.grid[col][writeRow] = cube;
          this.grid[col][r] = null;
          cube.row = writeRow;
        }
        writeRow--;
      }
    }
  }

  /**
   * Returns total remaining hit points across all cubes (the 543 HUD counter value!).
   */
  public getTotalRemainingHp(): number {
    let total = 0;
    for (const cube of this.cubesById.values()) {
      if (cube.hp > 0) {
        total += cube.hp;
      }
    }
    return total;
  }

  /**
   * Returns count of active non-destroyed cubes.
   */
  public getRemainingCubeCount(): number {
    let count = 0;
    for (const cube of this.cubesById.values()) {
      if (cube.hp > 0) {
        count++;
      }
    }
    return count;
  }

  public isCleared(): boolean {
    return this.getRemainingCubeCount() === 0;
  }

  public getAllCubes(): CubeDef[] {
    return Array.from(this.cubesById.values());
  }
}
