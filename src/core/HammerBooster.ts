import { BoardModel } from './BoardModel';
import { ColorId, CubeDef } from './types';

export interface HammerApplyResult {
  success: boolean;
  targetColor: ColorId | null;
  clearedCubes: CubeDef[];
}

/**
 * Deterministic Hammer booster logic:
 * Validates explicit standard-cube eligibility and collects all matching-color
 * standard cubes across the entire board, excluding multi-HP obstacles,
 * chests, keys, locked objects, and other special entities.
 */
export class HammerBooster {
  public static isStandardCube(cube: CubeDef | null | undefined): cube is CubeDef {
    if (!cube || cube.hp <= 0) return false;
    if (cube.entityType !== undefined && cube.entityType !== 'cube') return false;
    if (cube.isObstacle || cube.hasKey || cube.isChest || cube.isLocked) return false;
    if ((cube.width ?? 1) !== 1 || (cube.height ?? 1) !== 1) return false;
    if (cube.maxHp > 1 || cube.hp > 1) return false;
    if (typeof cube.color !== 'string' || cube.color.length === 0 || cube.color === 'obstacle') {
      return false;
    }
    return true;
  }

  public static getValidTargets(board: BoardModel): CubeDef[] {
    return board.getAllCubes().filter((c) => this.isStandardCube(c));
  }

  public static isValidTarget(board: BoardModel, col: number, row: number): boolean {
    const target = board.getCubeAt(col, row);
    return this.isStandardCube(target);
  }

  public static collectMatchingStandardCubes(board: BoardModel, col: number, row: number): HammerApplyResult {
    const target = board.getCubeAt(col, row);
    if (!this.isStandardCube(target)) {
      return {
        success: false,
        targetColor: null,
        clearedCubes: [],
      };
    }

    const targetColor = target.color;
    const seenIds = new Set<string>();
    const clearedCubes: CubeDef[] = [];

    for (const cube of board.getAllCubes()) {
      if (seenIds.has(cube.id)) continue;
      if (!this.isStandardCube(cube)) continue;
      if (cube.color !== targetColor) continue;
      seenIds.add(cube.id);
      clearedCubes.push(cube);
    }

    return {
      success: clearedCubes.length > 0,
      targetColor,
      clearedCubes,
    };
  }
}
