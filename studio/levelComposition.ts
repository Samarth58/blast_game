import type { CubeDef } from '../src/core/types';
import type { StudioLevel } from './levelStore';

export interface LevelCompositionSummary {
  totalPieces: number;
  initialBoardPieces: number;
  incomingPieces: number;
  incomingRows: number;
  colorDistribution: Record<string, number>;
  obstaclePieces: number;
  multiHpPieces: number;
  keyPieces: number;
  totalHp: number;
  totalShooterAmmo: number;
}

export interface CompositionGeneratorConfig {
  totalPieceTarget: number;
  colors: string[];
  obstacleCount: number;
  multiHpCount: number;
  keyCount: number;
}

/**
 * Computes live composition metrics directly from the actual level data.
 * Matches `buildLevelBoard` in `src/levels/levelData.ts`:
 *   totalPieces = board.cubes.length + sum(board.topQueue[c].length)
 */
export function computeLevelComposition(level: StudioLevel): LevelCompositionSummary {
  const cubes = level.board.cubes ?? [];
  const topQueue = level.board.topQueue ?? [];

  const colorDistribution: Record<string, number> = {};
  let obstaclePieces = 0;
  let multiHpPieces = 0;
  let keyPieces = 0;
  let totalHp = 0;
  let incomingPieces = 0;
  let incomingRows = 0;

  const tallyCube = (cube: CubeDef) => {
    colorDistribution[cube.color] = (colorDistribution[cube.color] ?? 0) + 1;
    if (cube.isObstacle) obstaclePieces++;
    if (cube.hp > 1 || cube.maxHp > 1) multiHpPieces++;
    if (cube.hasKey) keyPieces++;
    totalHp += cube.hp;
  };

  for (const cube of cubes) {
    tallyCube(cube);
  }

  for (const col of topQueue) {
    if (col.length > incomingRows) {
      incomingRows = col.length;
    }
    incomingPieces += col.length;
    for (const cube of col) {
      tallyCube(cube);
    }
  }

  let totalShooterAmmo = 0;
  for (const qCol of level.queue?.columns ?? []) {
    for (const shooter of qCol.shooters ?? []) {
      totalShooterAmmo += shooter.ammo;
    }
  }

  return {
    totalPieces: cubes.length + incomingPieces,
    initialBoardPieces: cubes.length,
    incomingPieces,
    incomingRows,
    colorDistribution,
    obstaclePieces,
    multiHpPieces,
    keyPieces,
    totalHp,
    totalShooterAmmo,
  };
}

/**
 * Generates a deterministic starting board + topQueue arrangement from composition settings.
 * Only invoked explicitly by the designer; all resulting pieces remain editable in the grid/queue.
 */
export function generateCompositionArrangement(
  level: StudioLevel,
  config: CompositionGeneratorConfig,
): { cubes: CubeDef[]; topQueue: CubeDef[][] } {
  const columns = Math.max(1, level.board.columns);
  const rows = Math.max(1, level.board.rows);
  const palette = config.colors.length > 0 ? config.colors : ['blue', 'red', 'yellow', 'green'];
  const initialCapacity = columns * rows;
  const totalTarget = Math.max(initialCapacity, Math.floor(config.totalPieceTarget));

  const prefix = `lvl${level.id}`;
  const cubes: CubeDef[] = [];
  const topQueue: CubeDef[][] = Array.from({ length: columns }, () => []);

  let obstaclesLeft = Math.max(0, Math.min(config.obstacleCount, initialCapacity));
  let multiHpLeft = Math.max(0, Math.min(config.multiHpCount, initialCapacity - obstaclesLeft));
  let keysLeft = Math.max(0, Math.min(config.keyCount, totalTarget));

  // Fill initial board bottom-to-top per column
  for (let col = 0; col < columns; col++) {
    for (let i = 0; i < rows; i++) {
      const row = rows - 1 - i;
      const color = palette[(col + i) % palette.length];
      const isObstacle = obstaclesLeft > 0 && row === 0;
      if (isObstacle) obstaclesLeft--;

      const isMultiHp = !isObstacle && multiHpLeft > 0 && i % 2 === 0;
      if (isMultiHp) multiHpLeft--;

      const hasKey = !isObstacle && keysLeft > 0 && i === 0;
      if (hasKey) keysLeft--;

      const hp = isMultiHp ? 2 : 1;
      cubes.push({
        id: `${prefix}_${col}_${row}`,
        color,
        hp,
        maxHp: hp,
        col,
        row,
        ...(isObstacle ? { isObstacle: true } : {}),
        ...(hasKey ? { hasKey: true } : {}),
      });
    }
  }

  // Distribute remaining pieces into topQueue round-robin across columns
  const remaining = totalTarget - cubes.length;
  for (let q = 0; q < remaining; q++) {
    const col = q % columns;
    const tqIdx = topQueue[col].length;
    const stackIndex = rows + tqIdx;
    const color = palette[(col + stackIndex) % palette.length];
    const hasKey = keysLeft > 0 && tqIdx === 0;
    if (hasKey) keysLeft--;

    topQueue[col].push({
      id: `${prefix}_tq_${col}_${tqIdx}`,
      color,
      hp: 1,
      maxHp: 1,
      col,
      row: 0,
      ...(hasKey ? { hasKey: true } : {}),
    });
  }

  return { cubes, topQueue };
}
