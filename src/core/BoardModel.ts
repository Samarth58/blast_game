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
  // Per-column reserve cubes waiting above row 0 (index 0 enters next)
  private topQueue: CubeDef[][] = [];
  private mergeCounter = 0;

  constructor(
    dimensions: BoardDimensions,
    initialCubes: CubeDef[],
    gravity: boolean = false,
    initialTopQueue?: CubeDef[][]
  ) {
    if (dimensions.columns <= 0 || dimensions.rows <= 0) {
      throw new Error(`Invalid board dimensions: ${dimensions.columns}x${dimensions.rows}. Must be positive.`);
    }

    this.columns = dimensions.columns;
    this.rows = dimensions.rows;
    this.gravity = gravity;

    // Initialize empty grid & per-column top queues
    this.grid = Array.from({ length: this.columns }, () =>
      Array.from({ length: this.rows }, () => null)
    );
    this.topQueue = Array.from({ length: this.columns }, () => []);

    // Populate cubes (supporting 1x1 cubes and multi-cell obstacles like 2x2)
    for (const cube of initialCubes) {
      const w = cube.width ?? 1;
      const h = cube.height ?? 1;
      if (w < 1 || h < 1 || !Number.isInteger(w) || !Number.isInteger(h)) {
        throw new Error(`Cube ${cube.id} has invalid dimensions ${w}x${h}.`);
      }
      if (
        cube.col < 0 ||
        cube.col + w > this.columns ||
        cube.row < 0 ||
        cube.row + h > this.rows
      ) {
        throw new Error(
          `Cube ${cube.id} (${w}x${h}) positioned at (${cube.col}, ${cube.row}) is out of board bounds (${this.columns}x${this.rows}).`
        );
      }
      if (cube.hp <= 0) {
        throw new Error(`Cube ${cube.id} must have positive HP, got ${cube.hp}.`);
      }

      const clone: CubeDef = { ...cube };
      this.cubesById.set(clone.id, clone);
      for (let dc = 0; dc < w; dc++) {
        for (let dr = 0; dr < h; dr++) {
          if (this.grid[clone.col + dc][clone.row + dr] !== null) {
            throw new Error(
              `Cube ${cube.id} overlaps existing cube at (${clone.col + dc}, ${clone.row + dr}).`
            );
          }
          this.grid[clone.col + dc][clone.row + dr] = clone;
        }
      }
    }

    if (initialTopQueue) {
      for (let c = 0; c < this.columns; c++) {
        const colReserve = initialTopQueue[c];
        if (!colReserve) continue;
        for (const cube of colReserve) {
          if (cube.hp <= 0) {
            throw new Error(`Reserve cube ${cube.id} must have positive HP, got ${cube.hp}.`);
          }
          this.topQueue[c].push({ ...cube, col: c });
        }
      }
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
    const seenIds = new Set<CubeId>();

    for (let c = 0; c < this.columns; c++) {
      // Scan from bottom row (rows - 1) up to row 0
      for (let r = this.rows - 1; r >= 0; r--) {
        const cube = this.grid[c][r];
        if (cube !== null && cube.hp > 0) {
          if (!seenIds.has(cube.id)) {
            seenIds.add(cube.id);
            exposed.push(cube);
          }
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
    targetingMode: TargetingMode = 'board-wide',
    reservedDamageByCubeId?: ReadonlyMap<CubeId, number>
  ): CubeDef | null {
    let candidates = this.getExposedCubesByColor(color);

    if (reservedDamageByCubeId && reservedDamageByCubeId.size > 0) {
      candidates = candidates.filter(
        (cube) => (reservedDamageByCubeId.get(cube.id) ?? 0) < cube.hp
      );
    }

    if (candidates.length === 0) {
      return null;
    }

    // If lane-bound, filter candidates to the column corresponding to the slot
    if (targetingMode === 'lane-bound') {
      const targetCol = totalSlots > 1
        ? Math.round((shooterSlotIndex / (totalSlots - 1)) * (this.columns - 1))
        : Math.round((this.columns - 1) / 2);
      candidates = candidates.filter((cube) => {
        const w = cube.width ?? 1;
        return targetCol >= cube.col && targetCol < cube.col + w;
      });
      if (candidates.length === 0) {
        return null;
      }
    }

    // Approximate slot X position in board column space
    const slotXInCols = totalSlots > 1
      ? (shooterSlotIndex / (totalSlots - 1)) * (this.columns - 1)
      : (this.columns - 1) / 2;
    const slotYInRows = this.rows + 1; // Below the board

    const getBottomRow = (c: CubeDef) => c.row + (c.height ?? 1) - 1;
    const getCenterCol = (c: CubeDef) => c.col + ((c.width ?? 1) - 1) / 2;

    switch (selectionRule) {
      case 'lowest-y': {
        // Highest bottom row index (closest to slots). Tie-break by closest column distance to shooter
        return candidates.reduce((best, cur) => {
          const curBottom = getBottomRow(cur);
          const bestBottom = getBottomRow(best);
          if (curBottom > bestBottom) return cur;
          if (curBottom === bestBottom) {
            const distCur = Math.abs(getCenterCol(cur) - slotXInCols);
            const distBest = Math.abs(getCenterCol(best) - slotXInCols);
            return distCur < distBest ? cur : best;
          }
          return best;
        });
      }

      case 'closest-distance': {
        // Minimal Euclidean distance to the slot
        return candidates.reduce((best, cur) => {
          const dCur = Math.hypot(getCenterCol(cur) - slotXInCols, getBottomRow(cur) - slotYInRows);
          const dBest = Math.hypot(getCenterCol(best) - slotXInCols, getBottomRow(best) - slotYInRows);
          return dCur < dBest ? cur : best;
        });
      }

      case 'left-to-right': {
        // Lowest column index, then highest bottom row index
        return candidates.reduce((best, cur) => {
          if (cur.col < best.col) return cur;
          if (cur.col === best.col) return getBottomRow(cur) > getBottomRow(best) ? cur : best;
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
  ): {
    destroyed: boolean;
    remainingHp: number;
    droppedKey: boolean;
    cube: CubeDef;
    replenishedCubes: CubeDef[];
  } {
    const cube = this.cubesById.get(cubeId);
    if (!cube || cube.hp <= 0) {
      throw new Error(`Cannot damage non-existent or already destroyed cube: ${cubeId}`);
    }

    const actualDamage = Math.min(cube.hp, damage);
    cube.hp -= actualDamage;

    const destroyed = cube.hp <= 0;
    const droppedKey = destroyed && Boolean(cube.hasKey);
    let replenishedCubes: CubeDef[] = [];

    if (destroyed) {
      const w = cube.width ?? 1;
      const h = cube.height ?? 1;
      for (let dc = 0; dc < w; dc++) {
        for (let dr = 0; dr < h; dr++) {
          if (this.grid[cube.col + dc]?.[cube.row + dr]?.id === cube.id) {
            this.grid[cube.col + dc][cube.row + dr] = null;
          }
        }
      }

      // Replenishment depends on the board mode:
      // - gravity: settled columns refill their top gap from the reserve
      // - static:  gaps persist mid-column; a reserve restocks only a fully cleared column
      replenishedCubes = this.gravity
        ? this.settleAndReplenishBoard()
        : this.refillClearedColumns();
    }

    return {
      destroyed,
      remainingHp: cube.hp,
      droppedKey,
      cube,
      replenishedCubes,
    };
  }

  /**
   * Static (no-gravity) restock: open gaps left mid-column persist, matching the
   * video-confirmed behaviour that destroyed cubes leave holes. A column's reserve
   * enters only once that column has been completely cleared, and fills bottom-up
   * so the reserve is consumed in the order it was authored.
   */
  private refillClearedColumns(): CubeDef[] {
    const replenished: CubeDef[] = [];

    for (let col = 0; col < this.columns; col++) {
      const colReserve = this.topQueue[col];
      if (colReserve.length === 0) continue;

      let columnHasCube = false;
      for (let r = 0; r < this.rows; r++) {
        if (this.grid[col][r] !== null) {
          columnHasCube = true;
          break;
        }
      }
      if (columnHasCube) continue;

      for (let r = this.rows - 1; r >= 0 && colReserve.length > 0; r--) {
        const incoming = colReserve.shift()!;
        incoming.col = col;
        incoming.row = r;
        this.cubesById.set(incoming.id, incoming);
        this.grid[col][r] = incoming;
        replenished.push(incoming);
      }
    }

    return replenished;
  }

  /**
   * Settles the board after a destruction when gravity is enabled:
   * 1. Drops cubes (including multi-cell obstacles) downward.
   * 2. Refills each column's top entry run (contiguous empty cells from row 0)
   *    from its reserve queue; sealed gaps below obstacles stay empty until
   *    the stack above them drops.
   */
  private settleAndReplenishBoard(): CubeDef[] {
    const replenished: CubeDef[] = [];
    let changed = true;

    while (changed) {
      changed = false;

      // 1. Drop any cube (1x1 or WxH) whose full bottom edge has empty space below it
      if (this.gravity) {
        let dropped = true;
        while (dropped) {
          dropped = false;
          const processed = new Set<CubeId>();
          for (let r = this.rows - 2; r >= 0; r--) {
            for (let c = 0; c < this.columns; c++) {
              const cube = this.grid[c][r];
              if (!cube || processed.has(cube.id)) continue;
              processed.add(cube.id);

              const w = cube.width ?? 1;
              const h = cube.height ?? 1;
              const nextRow = cube.row + h;
              if (nextRow >= this.rows) continue;

              let canDrop = true;
              for (let dc = 0; dc < w; dc++) {
                if (this.grid[cube.col + dc][nextRow] !== null) {
                  canDrop = false;
                  break;
                }
              }

              if (canDrop) {
                // Clear old footprint
                for (let dc = 0; dc < w; dc++) {
                  this.grid[cube.col + dc][cube.row] = null;
                }
                cube.row += 1;
                // Fill new bottom row
                for (let dc = 0; dc < w; dc++) {
                  this.grid[cube.col + dc][cube.row + h - 1] = cube;
                }
                dropped = true;
                changed = true;
              }
            }
          }
        }
      }

      // 2. Replenish each column's top entry run from topQueue (EntryGravityCells):
      //    only the contiguous empty run starting at row 0 is reachable from above.
      //    Gaps sealed below a multi-cell obstacle wait until the stack drops onto them.
      for (let col = 0; col < this.columns; col++) {
        const colReserve = this.topQueue[col];
        if (colReserve.length === 0) continue;
        if (this.grid[col][0] !== null) continue;

        const entryRows: number[] = [];
        for (let r = 0; r < this.rows && this.grid[col][r] === null; r++) {
          entryRows.push(r);
        }

        // Fill bottom-up: an entering cube falls to the lowest reachable cell first
        for (let i = entryRows.length - 1; i >= 0 && colReserve.length > 0; i--) {
          const row = entryRows[i];
          const incoming = colReserve.shift()!;
          incoming.col = col;
          incoming.row = row;
          this.cubesById.set(incoming.id, incoming);
          this.grid[col][row] = incoming;
          replenished.push(incoming);
          changed = true;
        }
      }
    }

    return replenished;
  }

  /**
   * Returns total remaining hit points across all visible and reserve cubes.
   */
  public getTotalRemainingHp(): number {
    let total = 0;
    for (const cube of this.cubesById.values()) {
      if (cube.hp > 0) {
        total += cube.hp;
      }
    }
    for (const colReserve of this.topQueue) {
      for (const cube of colReserve) {
        if (cube.hp > 0) {
          total += cube.hp;
        }
      }
    }
    return total;
  }

  /**
   * Returns count of active non-destroyed cubes (visible + reserve).
   */
  public getRemainingCubeCount(): number {
    let count = 0;
    for (const cube of this.cubesById.values()) {
      if (cube.hp > 0) {
        count++;
      }
    }
    for (const colReserve of this.topQueue) {
      for (const cube of colReserve) {
        if (cube.hp > 0) {
          count++;
        }
      }
    }
    return count;
  }

  public getTopQueueCount(col?: number): number {
    if (col !== undefined) {
      return this.topQueue[col]?.length ?? 0;
    }
    let total = 0;
    for (const colReserve of this.topQueue) {
      total += colReserve.length;
    }
    return total;
  }

  public getAllReserveCubes(): CubeDef[] {
    const out: CubeDef[] = [];
    for (const colReserve of this.topQueue) {
      out.push(...colReserve);
    }
    return out;
  }

  public isCleared(): boolean {
    return this.getRemainingCubeCount() === 0;
  }

  /**
   * Attracts matching-colored 1x1 non-obstacle discs toward each other within `radius`.
   * Respects board boundaries, obstacles, and `excludeIds` (e.g. discs currently targeted by bullets).
   * Groups of >= `minimumMergeGroup` are prioritized; groups of 2 are also attracted without merging.
   */
  public attractMatchingDiscs(
    radius: number,
    minimumMergeGroup: number = 3,
    excludeIds: Set<CubeId> = new Set()
  ): {
    movements: Array<{
      cubeId: CubeId;
      fromCol: number;
      fromRow: number;
      toCol: number;
      toRow: number;
      color: ColorId;
    }>;
    centerCol: number;
    centerRow: number;
  } {
    const isEligible = (cube: CubeDef | null): cube is CubeDef =>
      cube !== null &&
      cube.hp > 0 &&
      !cube.isObstacle &&
      (cube.width ?? 1) === 1 &&
      (cube.height ?? 1) === 1 &&
      !excludeIds.has(cube.id);

    const eligible: CubeDef[] = [];
    for (let r = this.rows - 1; r >= 0; r--) {
      for (let c = 0; c < this.columns; c++) {
        const cube = this.grid[c][r];
        if (isEligible(cube)) {
          eligible.push(cube);
        }
      }
    }

    if (eligible.length === 0) {
      return {
        movements: [],
        centerCol: Math.floor(this.columns / 2),
        centerRow: Math.floor(this.rows / 2),
      };
    }

    // Group eligible discs by color
    const byColor = new Map<ColorId, CubeDef[]>();
    for (const cube of eligible) {
      const list = byColor.get(cube.color) ?? [];
      list.push(cube);
      byColor.set(cube.color, list);
    }

    // Pick the color with the largest cluster within radius (preferring >= minimumMergeGroup)
    let bestGroup: CubeDef[] = [];
    let bestAnchor: CubeDef = eligible[0];

    for (const [, group] of byColor.entries()) {
      if (group.length < 2) continue;
      for (const anchor of group) {
        const within = group.filter(
          (c) => Math.abs(c.col - anchor.col) + Math.abs(c.row - anchor.row) <= radius
        );
        if (
          within.length > bestGroup.length ||
          (within.length === bestGroup.length && within.length >= minimumMergeGroup)
        ) {
          bestGroup = within;
          bestAnchor = anchor;
        }
      }
    }

    const movements: Array<{
      cubeId: CubeId;
      fromCol: number;
      fromRow: number;
      toCol: number;
      toRow: number;
      color: ColorId;
    }> = [];

    if (bestGroup.length < 2) {
      return {
        movements,
        centerCol: bestAnchor.col,
        centerRow: bestAnchor.row,
      };
    }

    // Find valid adjacent destination cells around bestAnchor (4-directional, then Manhattan distance 2)
    const candidateCells: Array<{ col: number; row: number }> = [];
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, -1],
      [0, 1],
      [1, -1],
      [-1, -1],
      [2, 0],
      [-2, 0],
      [0, -2],
    ];
    for (const [dc, dr] of dirs) {
      const nc = bestAnchor.col + dc;
      const nr = bestAnchor.row + dr;
      if (nc >= 0 && nc < this.columns && nr >= 0 && nr < this.rows) {
        candidateCells.push({ col: nc, row: nr });
      }
    }

    const toMove = bestGroup.filter((c) => c.id !== bestAnchor.id);
    const movedIds = new Set<CubeId>([bestAnchor.id]);

    for (const disc of toMove) {
      // Already orthogonally adjacent to anchor?
      if (Math.abs(disc.col - bestAnchor.col) + Math.abs(disc.row - bestAnchor.row) === 1) {
        continue;
      }

      // Find first available candidate cell that is either empty or holds a non-obstacle 1x1 cube not in movedIds
      for (const cell of candidateCells) {
        const occupant = this.grid[cell.col][cell.row];
        if (occupant === null) {
          this.grid[disc.col][disc.row] = null;
          movements.push({
            cubeId: disc.id,
            fromCol: disc.col,
            fromRow: disc.row,
            toCol: cell.col,
            toRow: cell.row,
            color: disc.color,
          });
          disc.col = cell.col;
          disc.row = cell.row;
          this.grid[cell.col][cell.row] = disc;
          movedIds.add(disc.id);
          break;
        } else if (
          isEligible(occupant) &&
          occupant.color !== disc.color &&
          !movedIds.has(occupant.id)
        ) {
          // Swap with non-matching 1x1 disc
          const oldCol = disc.col;
          const oldRow = disc.row;
          this.grid[oldCol][oldRow] = occupant;
          occupant.col = oldCol;
          occupant.row = oldRow;

          this.grid[cell.col][cell.row] = disc;
          disc.col = cell.col;
          disc.row = cell.row;

          movements.push({
            cubeId: disc.id,
            fromCol: oldCol,
            fromRow: oldRow,
            toCol: cell.col,
            toRow: cell.row,
            color: disc.color,
          });
          movedIds.add(disc.id);
          break;
        }
      }
    }

    return {
      movements,
      centerCol: bestAnchor.col,
      centerRow: bestAnchor.row,
    };
  }

  public getAllCubes(): CubeDef[] {
    return Array.from(this.cubesById.values());
  }

  /**
   * Detects and resolves all 3-disc same-color merges on the board.
   * Scans deterministically from bottom-left to top-right for 4-directionally
   * connected groups of >= 3 same-colored 1x1 active non-obstacle cubes.
   * Replaces each group of 3 with 1 replacement cube of the same color,
   * settles/replenishes the board, and repeats until no more merges exist.
   */
  public resolveColorMerges(): Array<{
    mergedCubes: CubeDef[];
    replacementCube: CubeDef;
    replenishedCubes: CubeDef[];
  }> {
    const results: Array<{
      mergedCubes: CubeDef[];
      replacementCube: CubeDef;
      replenishedCubes: CubeDef[];
    }> = [];

    const isMergeable = (cube: CubeDef | null): cube is CubeDef =>
      cube !== null &&
      cube.hp > 0 &&
      !cube.isObstacle &&
      (cube.width ?? 1) === 1 &&
      (cube.height ?? 1) === 1;

    while (true) {
      let mergedThisPass = false;
      const visited = new Set<CubeId>();

      for (let r = this.rows - 1; r >= 0 && !mergedThisPass; r--) {
        for (let c = 0; c < this.columns && !mergedThisPass; c++) {
          const start = this.grid[c][r];
          if (!isMergeable(start) || visited.has(start.id)) continue;

          // BFS for connected same-color cubes
          const group: CubeDef[] = [];
          const queue: CubeDef[] = [start];
          visited.add(start.id);

          while (queue.length > 0) {
            const curr = queue.shift()!;
            group.push(curr);

            const neighbors = [
              [curr.col - 1, curr.row],
              [curr.col + 1, curr.row],
              [curr.col, curr.row - 1],
              [curr.col, curr.row + 1],
            ];

            for (const [nc, nr] of neighbors) {
              if (nc < 0 || nc >= this.columns || nr < 0 || nr >= this.rows) continue;
              const next = this.grid[nc][nr];
              if (
                isMergeable(next) &&
                !visited.has(next.id) &&
                next.color === start.color
              ) {
                visited.add(next.id);
                queue.push(next);
              }
            }
          }

          if (group.length >= 3) {
            const toMerge = group.slice(0, 3);
            const anchor = toMerge[0];

            for (const cube of toMerge) {
              this.grid[cube.col][cube.row] = null;
              this.cubesById.delete(cube.id);
            }

            const replacementCube: CubeDef = {
              id: `merged_${++this.mergeCounter}_${anchor.color}`,
              color: anchor.color,
              hp: 1,
              maxHp: 1,
              col: anchor.col,
              row: anchor.row,
              hasKey: toMerge.some((m) => Boolean(m.hasKey)),
            };

            this.grid[anchor.col][anchor.row] = replacementCube;
            this.cubesById.set(replacementCube.id, replacementCube);

            const replenishedCubes = this.gravity
              ? this.settleAndReplenishBoard()
              : this.refillClearedColumns();

            results.push({
              mergedCubes: toMerge.map((m) => ({ ...m })),
              replacementCube: { ...replacementCube },
              replenishedCubes,
            });

            mergedThisPass = true;
          }
        }
      }

      if (!mergedThisPass) {
        break;
      }
    }

    return results;
  }
}
