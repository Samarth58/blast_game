import { ColorId, CubeDef, LevelData, QueueColumnDef, ShooterDef } from '../core/types';
import level21 from '../../public/levels/level_21.json';
import level22 from '../../public/levels/level_22.json';
/**
 * 20-Level Progression for Blast Game:
 * - Stage 1 (Levels 1-10): Sunny Sky
 * - Stage 2 (Levels 11-20): Twilight Lavender
 */

export interface LevelConfig extends LevelData {
  stage: 1 | 2;
  objective: string;
  targetScoreTwoStars: number;
  targetScoreThreeStars: number;
}

export interface MultiBlockSpec {
  col: number;
  row: number;
  width: number;
  height: number;
  color: ColorId;
  hp: number;
  isObstacle?: boolean;
}

export interface KeyPlacement {
  col: number;
  /** 0 = bottom-most exposed row (rows - 1), 1 = one above, etc. */
  stackIndex: number;
}

/**
 * Builds a dynamic (columns x rows) board + topQueue reserve from a color-pattern callback
 * and optional 2x2 multi-cell blocks, guaranteeing exact total cube count.
 */
function buildLevelBoard(options: {
  prefix: string;
  columns: number;
  rows: number;
  totalCubes: number;
  colorAt: (col: number, row: number, stackIndex: number) => ColorId;
  multiBlocks?: MultiBlockSpec[];
  keys?: KeyPlacement[];
}): { cubes: CubeDef[]; topQueue: CubeDef[][]; colorHpTotals: Record<ColorId, number> } {
  const { prefix, columns, rows, totalCubes, colorAt, multiBlocks = [], keys = [] } = options;
  const cubes: CubeDef[] = [];
  const topQueue: CubeDef[][] = Array.from({ length: columns }, () => []);
  const colorHpTotals: Record<ColorId, number> = {};

  const occupied = Array.from({ length: columns }, () => Array<boolean>(rows).fill(false));
  const keySet = new Set(keys.map((k) => `${k.col}:${k.stackIndex}`));

  const addHp = (color: ColorId, hp: number) => {
    colorHpTotals[color] = (colorHpTotals[color] ?? 0) + hp;
  };

  // Place 2x2 (or WxH) multi-cell blocks first
  for (let idx = 0; idx < multiBlocks.length; idx++) {
    const mb = multiBlocks[idx];
    for (let dc = 0; dc < mb.width; dc++) {
      for (let dr = 0; dr < mb.height; dr++) {
        occupied[mb.col + dc][mb.row + dr] = true;
      }
    }
    cubes.push({
      id: `${prefix}_mb_${idx}`,
      color: mb.color,
      hp: mb.hp,
      maxHp: mb.hp,
      col: mb.col,
      row: mb.row,
      width: mb.width,
      height: mb.height,
      ...(mb.isObstacle ? { isObstacle: true } : {}),
    });
    addHp(mb.color, mb.hp);
  }

  // Fill remaining visible cells bottom-to-top per column
  let placedCount = multiBlocks.length;
  for (let col = 0; col < columns; col++) {
    for (let i = 0; i < rows; i++) {
      const row = rows - 1 - i;
      if (occupied[col][row]) continue;
      const color = colorAt(col, row, i);
      const hasKey = keySet.has(`${col}:${i}`);
      cubes.push({
        id: `${prefix}_${col}_${row}`,
        color,
        hp: 1,
        maxHp: 1,
        col,
        row,
        ...(hasKey ? { hasKey: true } : {}),
      });
      addHp(color, 1);
      placedCount++;
    }
  }

  // Distribute remaining cubes into topQueue round-robin across columns
  const remaining = totalCubes - placedCount;
  if (remaining < 0) {
    throw new Error(`Level ${prefix}: totalCubes (${totalCubes}) < visible cubes (${placedCount})`);
  }

  for (let q = 0; q < remaining; q++) {
    const col = q % columns;
    const tqIdx = topQueue[col].length;
    const stackIndex = rows + tqIdx;
    const color = colorAt(col, 0, stackIndex);
    const hasKey = keySet.has(`${col}:${stackIndex}`);
    topQueue[col].push({
      id: `${prefix}_tq_${col}_${tqIdx}`,
      color,
      hp: 1,
      maxHp: 1,
      col,
      row: 0,
      ...(hasKey ? { hasKey: true } : {}),
    });
    addHp(color, 1);
  }

  return { cubes, topQueue, colorHpTotals };
}

/**
 * Generates shooter columns where each shooter has `ammoPerShooter` ammo
 * and total ammo per color is >= `colorHpTotals[color]`.
 */
function buildShooterQueue(options: {
  prefix: string;
  columnCount: number;
  ammoPerShooter: number;
  colorHpTotals: Record<ColorId, number>;
  lockedColumns?: Record<number, { requiredKeys: number }>;
}): { columnCount: number; stackDepth: number; columns: QueueColumnDef[] } {
  const { prefix, columnCount, ammoPerShooter, colorHpTotals, lockedColumns = {} } = options;

  // Build list of shooters needed per color
  const shootersByColor: ShooterDef[][] = [];
  let seq = 0;
  for (const [color, hp] of Object.entries(colorHpTotals)) {
    const count = Math.ceil(hp / ammoPerShooter);
    const list: ShooterDef[] = [];
    for (let i = 0; i < count; i++) {
      list.push({
        id: `${prefix}_s_${seq++}`,
        color,
        ammo: ammoPerShooter,
        maxAmmo: ammoPerShooter,
      });
    }
    shootersByColor.push(list);
  }

  // Interleave colors so every color is accessible early
  const interleaved: ShooterDef[] = [];
  let added = true;
  let idx = 0;
  while (added) {
    added = false;
    for (const list of shootersByColor) {
      if (idx < list.length) {
        interleaved.push(list[idx]);
        added = true;
      }
    }
    idx++;
  }

  const colShooters: ShooterDef[][] = Array.from({ length: columnCount }, () => []);
  const unlockedIndices = Array.from({ length: columnCount }, (_, i) => i).filter(
    (i) => !lockedColumns[i]
  );
  const targetCols = unlockedIndices.length > 0 ? unlockedIndices : [0];

  // Put at least 1 shooter in locked columns (from the tail) if locked, rest in unlocked
  let cursor = 0;
  for (const lockedIdxStr of Object.keys(lockedColumns)) {
    const lockedIdx = Number(lockedIdxStr);
    if (interleaved.length > targetCols.length) {
      colShooters[lockedIdx].push(interleaved.pop()!);
    }
  }

  while (cursor < interleaved.length) {
    const colIdx = targetCols[cursor % targetCols.length];
    colShooters[colIdx].push(interleaved[cursor]);
    cursor++;
  }

  const stackDepth = Math.max(1, ...colShooters.map((c) => c.length));
  const columns: QueueColumnDef[] = colShooters.map((shooters, cIdx) => {
    const lock = lockedColumns[cIdx];
    return {
      ...(lock ? { isLocked: true, requiredKeys: lock.requiredKeys, collectedKeys: 0 } : {}),
      shooters,
    };
  });

  return { columnCount, stackDepth, columns };
}

function makeLevel(options: {
  id: number;
  name: string;
  stage: 1 | 2;
  objective: string;
  columns: number;
  rows: number;
  totalCubes: number;
  shooterColumns: number;
  ammoPerShooter: number;
  colorAt: (col: number, row: number, stackIndex: number) => ColorId;
  multiBlocks?: MultiBlockSpec[];
  keys?: KeyPlacement[];
  lockedColumns?: Record<number, { requiredKeys: number }>;
}): LevelConfig {
  const prefix = `l${options.id}`;
  const board = buildLevelBoard({
    prefix,
    columns: options.columns,
    rows: options.rows,
    totalCubes: options.totalCubes,
    colorAt: options.colorAt,
    ...(options.multiBlocks !== undefined ? { multiBlocks: options.multiBlocks } : {}),
    ...(options.keys !== undefined ? { keys: options.keys } : {}),
  });

  const queue = buildShooterQueue({
    prefix,
    columnCount: options.shooterColumns,
    ammoPerShooter: options.ammoPerShooter,
    colorHpTotals: board.colorHpTotals,
    ...(options.lockedColumns !== undefined ? { lockedColumns: options.lockedColumns } : {}),
  });

  const totalHp = Object.values(board.colorHpTotals).reduce((a, b) => a + b, 0);

  return {
    id: options.id,
    name: options.name,
    stage: options.stage,
    objective: options.objective,
    enableColorMerge: options.id >= 11,
    targetScoreTwoStars: totalHp * 60,
    targetScoreThreeStars: totalHp * 75,
    board: {
      columns: options.columns,
      rows: options.rows,
      cubes: board.cubes,
      topQueue: board.topQueue,
    },
    queue,
  };
}

export const LEVELS: LevelConfig[] = [
  // ================= STAGE 1: SUNNY SKY (Levels 1-10) =================
  // Level 1: 6x6, 120 cubes, 3x10 — Simple horizontal Blue/Yellow stripes
  makeLevel({
    id: 1,
    name: 'Sunny Stripes',
    stage: 1,
    objective: 'Clear the Blue and Yellow stripes!',
    columns: 6,
    rows: 6,
    totalCubes: 120,
    shooterColumns: 3,
    ammoPerShooter: 10,
    colorAt: (_c, r) => (r % 2 === 0 ? 'blue' : 'yellow'),
  }),

  // Level 2: 6x6, 145 cubes, 3x12 — White cross with Yellow corner accents
  makeLevel({
    id: 2,
    name: 'White Cross',
    stage: 1,
    objective: 'Break through the White cross and Yellow corners!',
    columns: 6,
    rows: 6,
    totalCubes: 145,
    shooterColumns: 3,
    ammoPerShooter: 12,
    colorAt: (c, r) => (c === 2 || c === 3 || r === 2 || r === 3 ? 'white' : 'yellow'),
  }),

  // Level 3: 8x8, 210 cubes, 4x15 — 3-color horizontal bands (Blue, White, Yellow)
  makeLevel({
    id: 3,
    name: 'Sky Bands',
    stage: 1,
    objective: 'Clear the 3-color horizontal bands!',
    columns: 8,
    rows: 8,
    totalCubes: 210,
    shooterColumns: 4,
    ammoPerShooter: 15,
    colorAt: (_c, r) => (r % 3 === 0 ? 'blue' : r % 3 === 1 ? 'white' : 'yellow'),
  }),

  // Level 4: 8x8, 240 cubes, 4x15 — Concentric Diamond ring with Yellow core
  makeLevel({
    id: 4,
    name: 'Diamond Core',
    stage: 1,
    objective: 'Crack the concentric diamond to reach the Yellow core!',
    columns: 8,
    rows: 8,
    totalCubes: 240,
    shooterColumns: 4,
    ammoPerShooter: 15,
    colorAt: (c, r) => {
      const dist = Math.abs(c - 3.5) + Math.abs(r - 3.5);
      if (dist <= 2) return 'yellow';
      if (dist <= 4) return 'white';
      return 'blue';
    },
  }),

  // Level 5: 8x8, 280 cubes, 5x16 — Twin Yellow pillars framing a White center
  makeLevel({
    id: 5,
    name: 'Twin Pillars',
    stage: 1,
    objective: 'Topple the twin Yellow pillars!',
    columns: 8,
    rows: 8,
    totalCubes: 280,
    shooterColumns: 5,
    ammoPerShooter: 16,
    colorAt: (c, _r) => {
      if (c === 1 || c === 6) return 'yellow';
      if (c >= 2 && c <= 5) return 'white';
      return 'blue';
    },
  }),

  // Level 6: 10x10, 340 cubes, 5x18 — 4-color concentric rings (introduces Dark Gray)
  makeLevel({
    id: 6,
    name: 'Concentric Rings',
    stage: 1,
    objective: 'Break through the 4-color rings including Dark Gray!',
    columns: 10,
    rows: 10,
    totalCubes: 340,
    shooterColumns: 5,
    ammoPerShooter: 18,
    colorAt: (c, r) => {
      const ring = Math.max(Math.abs(c - 4.5), Math.abs(r - 4.5));
      if (ring <= 1.5) return 'yellow';
      if (ring <= 2.5) return 'white';
      if (ring <= 3.5) return 'darkGray';
      return 'blue';
    },
  }),

  // Level 7: 10x10, 380 cubes, 5x18 — Diagonal waves + first 2x2 White "12" block
  makeLevel({
    id: 7,
    name: 'Diagonal Waves',
    stage: 1,
    objective: 'Shatter the 2x2 White 12-HP block!',
    columns: 10,
    rows: 10,
    totalCubes: 380,
    shooterColumns: 5,
    ammoPerShooter: 18,
    multiBlocks: [{ col: 4, row: 4, width: 2, height: 2, color: 'white', hp: 12 }],
    colorAt: (c, r) => {
      const palette: ColorId[] = ['blue', 'white', 'yellow', 'darkGray'];
      return palette[(c + r) % palette.length];
    },
  }),

  // Level 8: 10x10, 410 cubes, 5x20 — Twin Dark Gray armor bars + 2x2 Yellow "15" block
  makeLevel({
    id: 8,
    name: 'Armor Bars',
    stage: 1,
    objective: 'Break the Dark Gray armor bars and 2x2 Yellow 15-HP block!',
    columns: 10,
    rows: 10,
    totalCubes: 410,
    shooterColumns: 5,
    ammoPerShooter: 20,
    multiBlocks: [{ col: 4, row: 4, width: 2, height: 2, color: 'yellow', hp: 15 }],
    colorAt: (c, r) => {
      if (r === 2 || r === 7) return 'darkGray';
      return (c + r) % 2 === 0 ? 'blue' : 'white';
    },
  }),

  // Level 9: 10x10, 450 cubes, 5x20 — Checkerboard clusters + two 2x2 "15" blocks
  makeLevel({
    id: 9,
    name: 'Checkerboard Siege',
    stage: 1,
    objective: 'Clear both 2x2 15-HP blocks!',
    columns: 10,
    rows: 10,
    totalCubes: 450,
    shooterColumns: 5,
    ammoPerShooter: 20,
    multiBlocks: [
      { col: 2, row: 4, width: 2, height: 2, color: 'blue', hp: 15 },
      { col: 6, row: 4, width: 2, height: 2, color: 'yellow', hp: 15 },
    ],
    colorAt: (c, r) => {
      const palette: ColorId[] = ['blue', 'yellow', 'white', 'darkGray'];
      return palette[(Math.floor(c / 2) + Math.floor(r / 2)) % palette.length];
    },
  }),

  // Level 10: 10x10, 490 cubes, 5x20 — Stage 1 Boss: Crown formation + three 2x2 "20" blocks
  makeLevel({
    id: 10,
    name: 'Sunny Crown Boss',
    stage: 1,
    objective: 'Stage 1 Boss: Destroy the Crown and three 2x2 20-HP blocks!',
    columns: 10,
    rows: 10,
    totalCubes: 490,
    shooterColumns: 5,
    ammoPerShooter: 20,
    multiBlocks: [
      { col: 1, row: 3, width: 2, height: 2, color: 'yellow', hp: 20 },
      { col: 4, row: 2, width: 2, height: 2, color: 'white', hp: 20 },
      { col: 7, row: 3, width: 2, height: 2, color: 'blue', hp: 20 },
    ],
    colorAt: (c, r) => {
      if (r <= 2 && c % 2 === 0) return 'yellow';
      const palette: ColorId[] = ['blue', 'white', 'darkGray', 'red'];
      return palette[(c + r) % palette.length];
    },
  }),

  // ================= STAGE 2: TWILIGHT LAVENDER (Levels 11-20) =================
  // Level 11: 10x10, 500 cubes, 5x20 — Locked outer columns (1, 10) + center 2x2 "20" block
  makeLevel({
    id: 11,
    name: 'Outer Locks',
    stage: 2,
    objective: 'Collect keys to unlock the outer shooter column!',
    columns: 10,
    rows: 10,
    totalCubes: 500,
    shooterColumns: 5,
    ammoPerShooter: 20,
    multiBlocks: [{ col: 4, row: 4, width: 2, height: 2, color: 'white', hp: 20 }],
    keys: [{ col: 4, stackIndex: 0 }],
    lockedColumns: { 4: { requiredKeys: 1 } },
    colorAt: (c, r) => {
      if (c === 0 || c === 9) return 'darkGray';
      const palette: ColorId[] = ['blue', 'white', 'yellow', 'purple'];
      return palette[(c + r) % palette.length];
    },
  }),

  // Level 12: 10x10, 515 cubes, 5x20 — Locked center divider (col 5) + two 2x2 "20" blocks
  makeLevel({
    id: 12,
    name: 'Center Divider',
    stage: 2,
    objective: 'Unlock the center column and shatter both 2x2 20-HP blocks!',
    columns: 10,
    rows: 10,
    totalCubes: 515,
    shooterColumns: 5,
    ammoPerShooter: 20,
    multiBlocks: [
      { col: 1, row: 4, width: 2, height: 2, color: 'blue', hp: 20 },
      { col: 7, row: 4, width: 2, height: 2, color: 'yellow', hp: 20 },
    ],
    keys: [{ col: 4, stackIndex: 0 }],
    lockedColumns: { 2: { requiredKeys: 1 } },
    colorAt: (c, r) => {
      if (c === 4) return 'darkGray';
      const palette: ColorId[] = ['white', 'blue', 'yellow', 'purple'];
      return palette[(c + r) % palette.length];
    },
  }),

  // Level 13: 10x10, 525 cubes, 5x20 — Diagonal Dark Gray walls + opposing "20" blocks
  makeLevel({
    id: 13,
    name: 'Diagonal Fortress',
    stage: 2,
    objective: 'Break the diagonal Dark Gray walls and opposing 20-HP blocks!',
    columns: 10,
    rows: 10,
    totalCubes: 525,
    shooterColumns: 5,
    ammoPerShooter: 20,
    multiBlocks: [
      { col: 1, row: 2, width: 2, height: 2, color: 'red', hp: 20 },
      { col: 7, row: 6, width: 2, height: 2, color: 'blue', hp: 20 },
    ],
    colorAt: (c, r) => {
      if (c === r || c + r === 9) return 'darkGray';
      const palette: ColorId[] = ['white', 'yellow', 'blue', 'red'];
      return palette[(c + r) % palette.length];
    },
  }),

  // Level 14: 10x10, 543 cubes, 5x20 — Classic L-shaped White core + three 2x2 "20" blocks
  makeLevel({
    id: 14,
    name: 'White L-Core',
    stage: 2,
    objective: 'Destroy the L-shaped White core and three 2x2 20-HP blocks!',
    columns: 10,
    rows: 10,
    totalCubes: 543,
    shooterColumns: 5,
    ammoPerShooter: 20,
    multiBlocks: [
      { col: 1, row: 2, width: 2, height: 2, color: 'white', hp: 20 },
      { col: 4, row: 4, width: 2, height: 2, color: 'yellow', hp: 20 },
      { col: 7, row: 6, width: 2, height: 2, color: 'blue', hp: 20 },
    ],
    colorAt: (c, r) => {
      if ((c === 3 && r >= 2 && r <= 7) || (r === 7 && c >= 3 && c <= 6)) return 'white';
      const palette: ColorId[] = ['blue', 'yellow', 'darkGray', 'purple'];
      return palette[(c + r) % palette.length];
    },
  }),

  // Level 15: 10x10, 560 cubes, 5x20 — Twin locked columns (1, 10) + 3-block triangle
  makeLevel({
    id: 15,
    name: 'Twin Lock Triangle',
    stage: 2,
    objective: 'Collect both keys and break the 3-block triangle!',
    columns: 10,
    rows: 10,
    totalCubes: 560,
    shooterColumns: 5,
    ammoPerShooter: 20,
    multiBlocks: [
      { col: 4, row: 2, width: 2, height: 2, color: 'yellow', hp: 20 },
      { col: 2, row: 5, width: 2, height: 2, color: 'blue', hp: 20 },
      { col: 6, row: 5, width: 2, height: 2, color: 'white', hp: 20 },
    ],
    keys: [
      { col: 3, stackIndex: 0 },
      { col: 6, stackIndex: 0 },
    ],
    lockedColumns: {
      0: { requiredKeys: 1 },
      4: { requiredKeys: 1 },
    },
    colorAt: (c, r) => {
      if (c === 0 || c === 9) return 'darkGray';
      const palette: ColorId[] = ['blue', 'white', 'yellow', 'green'];
      return palette[(c + r) % palette.length];
    },
  }),

  // Level 16: 10x10, 543 cubes, 5x20 — Asymmetric fortress + three 2x2 "20" blocks
  makeLevel({
    id: 16,
    name: 'Asymmetric Fortress',
    stage: 2,
    objective: 'Breach the asymmetric fortress!',
    columns: 10,
    rows: 10,
    totalCubes: 543,
    shooterColumns: 5,
    ammoPerShooter: 20,
    multiBlocks: [
      { col: 1, row: 3, width: 2, height: 2, color: 'purple', hp: 20 },
      { col: 5, row: 2, width: 2, height: 2, color: 'yellow', hp: 20 },
      { col: 7, row: 6, width: 2, height: 2, color: 'cyan', hp: 20 },
    ],
    colorAt: (c, r) => {
      const palette: ColorId[] = ['purple', 'yellow', 'cyan', 'darkGray', 'white'];
      return palette[(c * 2 + r) % palette.length];
    },
  }),

  // Level 17: 10x10, 580 cubes, 5x22 — Spiral Dark Gray maze + two 2x2 "25" blocks
  makeLevel({
    id: 17,
    name: 'Spiral Maze',
    stage: 2,
    objective: 'Navigate the Dark Gray spiral and destroy two 25-HP blocks!',
    columns: 10,
    rows: 10,
    totalCubes: 580,
    shooterColumns: 5,
    ammoPerShooter: 22,
    multiBlocks: [
      { col: 2, row: 4, width: 2, height: 2, color: 'white', hp: 25 },
      { col: 6, row: 4, width: 2, height: 2, color: 'yellow', hp: 25 },
    ],
    colorAt: (c, r) => {
      if (r === 1 || r === 8 || c === 1 || c === 8) return 'darkGray';
      const palette: ColorId[] = ['blue', 'white', 'yellow', 'red'];
      return palette[(c + r) % palette.length];
    },
  }),

  // Level 18: 10x10, 610 cubes, 5x22 — Locked inner columns (3, 8) + four 2x2 "20" blocks
  makeLevel({
    id: 18,
    name: 'Inner Sanctum',
    stage: 2,
    objective: 'Unlock the inner columns and clear four 2x2 20-HP blocks!',
    columns: 10,
    rows: 10,
    totalCubes: 610,
    shooterColumns: 5,
    ammoPerShooter: 22,
    multiBlocks: [
      { col: 1, row: 2, width: 2, height: 2, color: 'blue', hp: 20 },
      { col: 7, row: 2, width: 2, height: 2, color: 'yellow', hp: 20 },
      { col: 1, row: 6, width: 2, height: 2, color: 'white', hp: 20 },
      { col: 7, row: 6, width: 2, height: 2, color: 'red', hp: 20 },
    ],
    keys: [
      { col: 4, stackIndex: 0 },
      { col: 5, stackIndex: 0 },
    ],
    lockedColumns: {
      1: { requiredKeys: 1 },
      3: { requiredKeys: 1 },
    },
    colorAt: (c, r) => {
      if (c === 2 || c === 7) return 'darkGray';
      const palette: ColorId[] = ['blue', 'yellow', 'white', 'red'];
      return palette[(c + r) % palette.length];
    },
  }),

  // Level 19: 10x10, 640 cubes, 5x24 — Locked outer armor (1, 10) + three 2x2 "25" blocks
  makeLevel({
    id: 19,
    name: 'Outer Armor',
    stage: 2,
    objective: 'Collect keys and shatter three 2x2 25-HP blocks!',
    columns: 10,
    rows: 10,
    totalCubes: 640,
    shooterColumns: 5,
    ammoPerShooter: 24,
    multiBlocks: [
      { col: 1, row: 3, width: 2, height: 2, color: 'cyan', hp: 25 },
      { col: 4, row: 3, width: 2, height: 2, color: 'yellow', hp: 25 },
      { col: 7, row: 3, width: 2, height: 2, color: 'purple', hp: 25 },
    ],
    keys: [
      { col: 4, stackIndex: 0 },
      { col: 5, stackIndex: 0 },
    ],
    lockedColumns: {
      0: { requiredKeys: 1 },
      4: { requiredKeys: 1 },
    },
    colorAt: (c, r) => {
      if (c === 0 || c === 9) return 'darkGray';
      const palette: ColorId[] = ['cyan', 'yellow', 'purple', 'white'];
      return palette[(c + r) % palette.length];
    },
  }),

  // Level 20: 10x10, 680 cubes, 5x25 — Stage 2 Boss: Locked pillars + four 2x2 "25" blocks
  makeLevel({
    id: 20,
    name: 'Twilight Finale Boss',
    stage: 2,
    objective: 'Stage 2 Boss: Conquer the locked pillars and four 25-HP blocks!',
    columns: 10,
    rows: 10,
    totalCubes: 500,
    shooterColumns: 5,
    ammoPerShooter: 30,
    multiBlocks: [
      { col: 1, row: 2, width: 2, height: 2, color: 'red', hp: 15 },
      { col: 7, row: 2, width: 2, height: 2, color: 'blue', hp: 15 },
      { col: 1, row: 6, width: 2, height: 2, color: 'yellow', hp: 15 },
      { col: 7, row: 6, width: 2, height: 2, color: 'white', hp: 15 },
    ],
    keys: [
      { col: 4, stackIndex: 0 },
    ],
    lockedColumns: {
      1: { requiredKeys: 1 },
    },
    colorAt: (c, r) => {
      if (c === 3 || c === 6) return 'darkGray';
      const palette: ColorId[] = ['red', 'blue', 'yellow', 'white', 'purple'];
      return palette[(c + r) % palette.length];
    },
  }),
  level21 as LevelConfig,
  level22 as LevelConfig,
];

export const PLAYABLE_LEVELS: LevelConfig[] = LEVELS;

export function getLevelById(id: number): LevelConfig | undefined {
  return LEVELS.find((lvl) => lvl.id === id);
}
