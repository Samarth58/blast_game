import type { CubeDef, QueueColumnDef, ShooterDef } from '../src/core/types';
import { cloneBuiltInLevel, cloneLevel, exportLevelJson, importLevelJson, type StudioLevel } from './levelStore';
import { generateCompositionArrangement, type CompositionGeneratorConfig } from './levelComposition';
import { validateLevelData, type LevelValidationResult } from './levelValidator';

export type SelectionTarget =
  | { kind: 'cube'; id: string }
  | { kind: 'topQueue'; col: number; index: number }
  | { kind: 'shooter'; col: number; index: number }
  | { kind: 'queueColumn'; col: number }
  | null;

export type PaletteTool =
  | { mode: 'select' }
  | { mode: 'placeCube'; color: string; hp: number; width: number; height: number; isObstacle: boolean; hasKey: boolean }
  | { mode: 'erase' };

export function createBlankLevel(id = 100, name = 'New Level'): StudioLevel {
  return {
    id,
    name,
    stage: 1,
    objective: 'Clear all cubes',
    targetScoreTwoStars: 15000,
    targetScoreThreeStars: 30000,
    slotCapacity: 5,
    board: {
      columns: 6,
      rows: 6,
      cubes: [],
      topQueue: Array.from({ length: 6 }, () => []),
    },
    queue: {
      columnCount: 4,
      stackDepth: 3,
      columns: Array.from({ length: 4 }, () => ({ shooters: [] })),
    },
  };
}

export class StudioEditorState {
  public level: StudioLevel;
  public validation: LevelValidationResult;
  public selection: SelectionTarget = null;
  public tool: PaletteTool = {
    mode: 'placeCube',
    color: 'blue',
    hp: 1,
    width: 1,
    height: 1,
    isObstacle: false,
    hasKey: false,
  };

  private undoStack: StudioLevel[] = [];
  private redoStack: StudioLevel[] = [];
  private readonly maxHistory = 50;

  constructor(initialLevel?: StudioLevel) {
    this.level = initialLevel ? cloneLevel(initialLevel) : cloneBuiltInLevel(1);
    this.validation = validateLevelData(this.level);
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  private commit(mutator: () => void): void {
    this.undoStack.push(cloneLevel(this.level));
    if (this.undoStack.length > this.maxHistory) {
      this.undoStack.shift();
    }
    this.redoStack = [];
    mutator();
    this.validation = validateLevelData(this.level);
  }

  public undo(): boolean {
    const prev = this.undoStack.pop();
    if (!prev) return false;
    this.redoStack.push(cloneLevel(this.level));
    this.level = prev;
    this.selection = null;
    this.validation = validateLevelData(this.level);
    return true;
  }

  public redo(): boolean {
    const next = this.redoStack.pop();
    if (!next) return false;
    this.undoStack.push(cloneLevel(this.level));
    this.level = next;
    this.selection = null;
    this.validation = validateLevelData(this.level);
    return true;
  }

  public loadBuiltIn(levelId: number): void {
    this.undoStack = [];
    this.redoStack = [];
    this.selection = null;
    this.level = cloneBuiltInLevel(levelId);
    this.validation = validateLevelData(this.level);
  }

  public newLevel(id = 100, name = 'New Level'): void {
    this.undoStack = [];
    this.redoStack = [];
    this.selection = null;
    this.level = createBlankLevel(id, name);
    this.validation = validateLevelData(this.level);
  }

  public importJson(jsonText: string) {
    const res = importLevelJson(jsonText);
    if (res.level) {
      this.undoStack = [];
      this.redoStack = [];
      this.selection = null;
      this.level = res.level;
      this.validation = res.validation;
    }
    return res;
  }

  public exportJson(pretty = true) {
    return exportLevelJson(this.level, pretty);
  }

  public updateMetadata(patch: Partial<Pick<StudioLevel, 'id' | 'name' | 'slotCapacity' | 'enableColorMerge'>> & Record<string, unknown>): void {
    this.commit(() => {
      Object.assign(this.level, patch);
    });
  }

  public setBoardDimensions(columns: number, rows: number): void {
    const cols = Math.max(1, Math.floor(columns));
    const rws = Math.max(1, Math.floor(rows));
    this.commit(() => {
      this.level.board.columns = cols;
      this.level.board.rows = rws;
      const existingTop = this.level.board.topQueue ?? [];
      this.level.board.topQueue = Array.from({ length: cols }, (_, i) => existingTop[i] ?? []);
    });
  }

  public findCubeAt(col: number, row: number): CubeDef | undefined {
    return this.level.board.cubes.find((c) => {
      const w = c.width ?? 1;
      const h = c.height ?? 1;
      return col >= c.col && col < c.col + w && row >= c.row && row < c.row + h;
    });
  }

  public placeCube(cube: Omit<CubeDef, 'id'> & { id?: string }): CubeDef {
    const id = cube.id ?? `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newCube: CubeDef = { ...cube, id };
    this.commit(() => {
      this.level.board.cubes.push(newCube);
      this.selection = { kind: 'cube', id };
    });
    return newCube;
  }

  public removeCube(id: string): void {
    this.commit(() => {
      this.level.board.cubes = this.level.board.cubes.filter((c) => c.id !== id);
      if (this.selection?.kind === 'cube' && this.selection.id === id) {
        this.selection = null;
      }
    });
  }

  public updateCube(id: string, patch: Partial<CubeDef>): void {
    this.commit(() => {
      const target = this.level.board.cubes.find((c) => c.id === id);
      if (target) {
        Object.assign(target, patch);
      }
    });
  }

  public addTopQueueCube(col: number, cube: Omit<CubeDef, 'id' | 'col' | 'row'> & { id?: string }): void {
    this.commit(() => {
      if (!this.level.board.topQueue) {
        this.level.board.topQueue = Array.from({ length: this.level.board.columns }, () => []);
      }
      while (this.level.board.topQueue.length <= col) {
        this.level.board.topQueue.push([]);
      }
      const id = cube.id ?? `tq_${col}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      this.level.board.topQueue[col].push({ ...cube, id, col, row: -1 });
    });
  }

  public removeTopQueueCube(col: number, index: number): void {
    this.commit(() => {
      const colArr = this.level.board.topQueue?.[col];
      if (colArr && index >= 0 && index < colArr.length) {
        colArr.splice(index, 1);
      }
    });
  }

  public setQueueDimensions(columnCount: number, stackDepth: number): void {
    this.commit(() => {
      this.level.queue.columnCount = Math.max(1, Math.floor(columnCount));
      this.level.queue.stackDepth = Math.max(1, Math.floor(stackDepth));
    });
  }

  public addQueueColumn(): void {
    this.commit(() => {
      this.level.queue.columns.push({ shooters: [] });
      this.level.queue.columnCount = this.level.queue.columns.length;
    });
  }

  public removeQueueColumn(colIndex: number): void {
    this.commit(() => {
      if (colIndex >= 0 && colIndex < this.level.queue.columns.length) {
        this.level.queue.columns.splice(colIndex, 1);
        this.level.queue.columnCount = Math.max(1, this.level.queue.columns.length);
        this.selection = null;
      }
    });
  }

  public updateQueueColumn(colIndex: number, patch: Partial<QueueColumnDef>): void {
    this.commit(() => {
      const col = this.level.queue.columns[colIndex];
      if (col) {
        Object.assign(col, patch);
      }
    });
  }

  public addShooter(colIndex: number, shooter: Omit<ShooterDef, 'id'> & { id?: string }): void {
    this.commit(() => {
      const col = this.level.queue.columns[colIndex];
      if (!col) return;
      const id = shooter.id ?? `s_${colIndex}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      col.shooters.push({ ...shooter, id });
      this.selection = { kind: 'shooter', col: colIndex, index: col.shooters.length - 1 };
    });
  }

  public removeShooter(colIndex: number, shooterIndex: number): void {
    this.commit(() => {
      const col = this.level.queue.columns[colIndex];
      if (col && shooterIndex >= 0 && shooterIndex < col.shooters.length) {
        col.shooters.splice(shooterIndex, 1);
        this.selection = null;
      }
    });
  }

  public updateShooter(colIndex: number, shooterIndex: number, patch: Partial<ShooterDef>): void {
    this.commit(() => {
      const shooter = this.level.queue.columns[colIndex]?.shooters[shooterIndex];
      if (shooter) {
        Object.assign(shooter, patch);
      }
    });
  }

  public applyGeneratedComposition(config: CompositionGeneratorConfig): void {
    this.commit(() => {
      const { cubes, topQueue } = generateCompositionArrangement(this.level, config);
      this.level.board.cubes = cubes;
      this.level.board.topQueue = topQueue;
      this.selection = null;
    });
  }
}
