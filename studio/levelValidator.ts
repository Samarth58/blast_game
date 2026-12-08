import type { CubeDef, LevelData, QueueColumnDef, ShooterDef } from '../src/core/types';
import type { LevelConfig } from '../src/levels/levelData';

export interface ValidationIssue {
  code: string;
  message: string;
  path?: string;
}

export interface LevelValidationResult {
  valid: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

function isPositiveInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v > 0;
}

function isNonNegativeInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0;
}

export function validateLevelData(input: unknown): LevelValidationResult {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  if (!input || typeof input !== 'object') {
    errors.push({ code: 'INVALID_ROOT', message: 'Level data must be a non-null object.' });
    return { valid: false, errors, warnings };
  }

  const level = input as Partial<LevelData & LevelConfig>;

  if (typeof level.id !== 'number' || !Number.isFinite(level.id)) {
    errors.push({ code: 'MISSING_ID', message: 'Level id must be a finite number.', path: 'id' });
  }
  if (typeof level.name !== 'string' || level.name.trim().length === 0) {
    errors.push({ code: 'MISSING_NAME', message: 'Level name must be a non-empty string.', path: 'name' });
  }

  // Board validation
  if (!level.board || typeof level.board !== 'object') {
    errors.push({ code: 'MISSING_BOARD', message: 'Level board object is required.', path: 'board' });
  } else {
    const { columns, rows, cubes, topQueue } = level.board;
    if (!isPositiveInt(columns)) {
      errors.push({ code: 'INVALID_BOARD_COLUMNS', message: 'board.columns must be a positive integer.', path: 'board.columns' });
    }
    if (!isPositiveInt(rows)) {
      errors.push({ code: 'INVALID_BOARD_ROWS', message: 'board.rows must be a positive integer.', path: 'board.rows' });
    }
    if (!Array.isArray(cubes)) {
      errors.push({ code: 'MISSING_CUBES', message: 'board.cubes must be an array.', path: 'board.cubes' });
    } else {
      const cubeIds = new Set<string>();
      const occupied = new Map<string, string>();
      const validBounds = isPositiveInt(columns) && isPositiveInt(rows);

      const checkCube = (cube: CubeDef, path: string, checkGrid: boolean) => {
        if (!cube || typeof cube !== 'object') {
          errors.push({ code: 'INVALID_CUBE', message: 'Cube entry must be an object.', path });
          return;
        }
        if (typeof cube.id !== 'string' || cube.id.trim().length === 0) {
          errors.push({ code: 'MISSING_CUBE_ID', message: 'Cube id must be a non-empty string.', path: `${path}.id` });
        } else if (cubeIds.has(cube.id)) {
          errors.push({ code: 'DUPLICATE_CUBE_ID', message: `Duplicate cube id "${cube.id}".`, path: `${path}.id` });
        } else {
          cubeIds.add(cube.id);
        }

        if (typeof cube.color !== 'string' || cube.color.trim().length === 0) {
          errors.push({ code: 'MISSING_CUBE_COLOR', message: 'Cube color must be a non-empty string.', path: `${path}.color` });
        }
        if (typeof cube.hp !== 'number' || cube.hp <= 0 || typeof cube.maxHp !== 'number' || cube.maxHp <= 0 || cube.hp > cube.maxHp) {
          errors.push({
            code: 'INVALID_CUBE_HP',
            message: `Cube "${cube.id ?? '?'}" has invalid HP (hp=${cube.hp}, maxHp=${cube.maxHp}).`,
            path: `${path}.hp`,
          });
        }

        if (!checkGrid) return;

        const w = cube.width ?? 1;
        const h = cube.height ?? 1;
        if (!isPositiveInt(w) || !isPositiveInt(h)) {
          errors.push({ code: 'INVALID_CUBE_SIZE', message: `Cube "${cube.id ?? '?'}" width/height must be positive integers.`, path });
          return;
        }
        if (!isNonNegativeInt(cube.col) || !isNonNegativeInt(cube.row)) {
          errors.push({ code: 'OUT_OF_BOUNDS_CUBE', message: `Cube "${cube.id ?? '?'}" has negative or non-integer coordinates.`, path });
          return;
        }
        if (validBounds && (cube.col + w > columns || cube.row + h > rows)) {
          errors.push({
            code: 'OUT_OF_BOUNDS_CUBE',
            message: `Cube "${cube.id ?? '?'}" at (${cube.col},${cube.row}) size ${w}x${h} exceeds board (${columns}x${rows}).`,
            path,
          });
          return;
        }

        for (let dc = 0; dc < w; dc++) {
          for (let dr = 0; dr < h; dr++) {
            const key = `${cube.col + dc}:${cube.row + dr}`;
            const existing = occupied.get(key);
            if (existing) {
              errors.push({
                code: 'OVERLAPPING_CUBE',
                message: `Cube "${cube.id ?? '?'}" overlaps "${existing}" at (${cube.col + dc},${cube.row + dr}).`,
                path,
              });
            } else {
              occupied.set(key, cube.id ?? path);
            }
          }
        }
      };

      cubes.forEach((cube, idx) => checkCube(cube, `board.cubes[${idx}]`, true));
      if (Array.isArray(topQueue)) {
        topQueue.forEach((colQueue, colIdx) => {
          if (Array.isArray(colQueue)) {
            colQueue.forEach((cube, qIdx) => checkCube(cube, `board.topQueue[${colIdx}][${qIdx}]`, false));
          }
        });
      }
    }
  }

  // Queue validation
  if (!level.queue || typeof level.queue !== 'object') {
    errors.push({ code: 'MISSING_QUEUE', message: 'Level queue object is required.', path: 'queue' });
  } else {
    const { columnCount, stackDepth, columns } = level.queue;
    if (!isPositiveInt(columnCount)) {
      errors.push({ code: 'INVALID_QUEUE_COLUMNS', message: 'queue.columnCount must be a positive integer.', path: 'queue.columnCount' });
    }
    if (!isPositiveInt(stackDepth)) {
      errors.push({ code: 'INVALID_QUEUE_DEPTH', message: 'queue.stackDepth must be a positive integer.', path: 'queue.stackDepth' });
    }
    if (!Array.isArray(columns)) {
      errors.push({ code: 'MISSING_QUEUE_COLUMNS', message: 'queue.columns must be an array.', path: 'queue.columns' });
    } else {
      if (isPositiveInt(columnCount) && columns.length !== columnCount) {
        warnings.push({
          code: 'QUEUE_COLUMN_COUNT_MISMATCH',
          message: `queue.columns length (${columns.length}) does not match queue.columnCount (${columnCount}).`,
          path: 'queue.columns',
        });
      }

      const shooterIds = new Set<string>();
      const shooterColors = new Set<string>();

      columns.forEach((colDef: QueueColumnDef, colIdx: number) => {
        if (!colDef || !Array.isArray(colDef.shooters)) {
          errors.push({ code: 'INVALID_QUEUE_COLUMN', message: `queue.columns[${colIdx}].shooters must be an array.`, path: `queue.columns[${colIdx}]` });
          return;
        }
        colDef.shooters.forEach((shooter: ShooterDef, sIdx: number) => {
          const sPath = `queue.columns[${colIdx}].shooters[${sIdx}]`;
          if (!shooter || typeof shooter !== 'object') {
            errors.push({ code: 'INVALID_SHOOTER', message: 'Shooter must be an object.', path: sPath });
            return;
          }
          if (typeof shooter.id !== 'string' || shooter.id.trim().length === 0) {
            errors.push({ code: 'MISSING_SHOOTER_ID', message: 'Shooter id must be a non-empty string.', path: `${sPath}.id` });
          } else if (shooterIds.has(shooter.id)) {
            errors.push({ code: 'DUPLICATE_SHOOTER_ID', message: `Duplicate shooter id "${shooter.id}".`, path: `${sPath}.id` });
          } else {
            shooterIds.add(shooter.id);
          }
          if (typeof shooter.color !== 'string' || shooter.color.trim().length === 0) {
            errors.push({ code: 'MISSING_SHOOTER_COLOR', message: 'Shooter color must be a non-empty string.', path: `${sPath}.color` });
          } else {
            shooterColors.add(shooter.color);
          }
          if (typeof shooter.ammo !== 'number' || shooter.ammo <= 0 || typeof shooter.maxAmmo !== 'number' || shooter.maxAmmo <= 0 || shooter.ammo > shooter.maxAmmo) {
            errors.push({
              code: 'INVALID_SHOOTER_AMMO',
              message: `Shooter "${shooter.id ?? '?'}" has invalid ammo (ammo=${shooter.ammo}, maxAmmo=${shooter.maxAmmo}).`,
              path: `${sPath}.ammo`,
            });
          }
        });
      });

      // Gameplay warnings (never assume total ammo == total HP)
      if (Array.isArray(level.board?.cubes)) {
        const keyCount = level.board.cubes.filter((c) => c?.hasKey).length;
        const maxRequiredKeys = columns.reduce((max, col) => Math.max(max, col?.isLocked ? (col.requiredKeys ?? 0) : 0), 0);
        if (maxRequiredKeys > keyCount) {
          warnings.push({
            code: 'INSUFFICIENT_KEYS',
            message: `Locked column requires ${maxRequiredKeys} keys, but board.cubes only has ${keyCount} key(s).`,
            path: 'queue.columns',
          });
        }

        const missingColors = new Set<string>();
        for (const cube of level.board.cubes) {
          if (cube && !cube.isObstacle && cube.color && !shooterColors.has(cube.color)) {
            missingColors.add(cube.color);
          }
        }
        if (missingColors.size > 0) {
          warnings.push({
            code: 'UNMATCHED_BOARD_COLORS',
            message: `Board has cube color(s) with no matching shooter in queue: ${Array.from(missingColors).join(', ')}.`,
            path: 'board.cubes',
          });
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}
