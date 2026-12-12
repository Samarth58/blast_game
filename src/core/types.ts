export type ColorId = string;
export type CubeId = string;
export type ShooterId = string;
export type SlotIndex = number;

export type GameStatus = 'READY' | 'PLAYING' | 'WON' | 'LOST';
export type LossReason = 'SLOT_JAM' | 'AMMO_EXHAUSTED';

export interface CubeDef {
  id: CubeId;
  color: ColorId;
  hp: number;
  maxHp: number;
  col: number;
  row: number;
  width?: number;
  height?: number;
  layer?: number;
  isObstacle?: boolean;
  hasKey?: boolean;
  isChest?: boolean;
  isLocked?: boolean;
  entityType?: 'cube' | 'obstacle' | 'chest' | 'locked' | 'key';
}

export interface ShooterDef {
  id: ShooterId;
  color: ColorId;
  ammo: number;
  maxAmmo: number;
  isMystery?: boolean;
  mysteryRevealedColor?: ColorId;
}

export interface QueueColumnDef {
  isLocked?: boolean;
  requiredKeys?: number;
  collectedKeys?: number;
  shooters: ShooterDef[];
}

export interface LevelData {
  id: number;
  name: string;
  slotCapacity?: number;
  enableColorMerge?: boolean;
  board: {
    columns: number;
    rows: number;
    cubes: CubeDef[];
    /** Per-column incoming reserve cubes above row 0 (index 0 enters first when a column drops). */
    topQueue?: CubeDef[][];
  };
  queue: {
    columnCount: number;
    stackDepth: number;
    columns: QueueColumnDef[];
  };
}

export interface SlotState {
  slotIndex: SlotIndex;
  shooter: ShooterDef | null;
  shotsFired: number;
  ticksUntilNextShot: number;
}

export interface Bullet {
  id: string;
  slotIndex: SlotIndex;
  shooterId: ShooterId;
  color: ColorId;
  targetCubeId: CubeId;
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  progress: number;
  progressPerTick: number;
}

// Typed Event List emitted by deterministic tick — every event includes simulation tick
export interface ShooterDispatchedEvent {
  type: 'SHOOTER_DISPATCHED';
  tick: number;
  shooterId: ShooterId;
  fromCol: number;
  toSlot: SlotIndex;
  color: ColorId;
  ammo: number;
}

export interface BulletFiredEvent {
  type: 'BULLET_FIRED';
  tick: number;
  bulletId: string;
  slotIndex: SlotIndex;
  shooterId: ShooterId;
  color: ColorId;
  targetCubeId: CubeId;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
}

export interface BulletHitEvent {
  type: 'BULLET_HIT';
  tick: number;
  bulletId: string;
  cubeId: CubeId;
  damage: number;
  remainingHp: number;
}

export interface CubeDamagedEvent {
  type: 'CUBE_DAMAGED';
  tick: number;
  cubeId: CubeId;
  col: number;
  row: number;
  damage: number;
  remainingHp: number;
  color: ColorId;
}

export interface CubeDestroyedEvent {
  type: 'CUBE_DESTROYED';
  tick: number;
  cubeId: CubeId;
  col: number;
  row: number;
  color: ColorId;
  droppedKey: boolean;
}

export interface ShooterAmmoChangedEvent {
  type: 'SHOOTER_AMMO_CHANGED';
  tick: number;
  slotIndex: SlotIndex;
  shooterId: ShooterId;
  remainingAmmo: number;
}

export interface ShooterDepletedEvent {
  type: 'SHOOTER_DEPLETED';
  tick: number;
  slotIndex: SlotIndex;
  shooterId: ShooterId;
  color?: ColorId;
}

export interface SlotFreedEvent {
  type: 'SLOT_FREED';
  tick: number;
  slotIndex: SlotIndex;
}

export interface ColumnUnlockedEvent {
  type: 'COLUMN_UNLOCKED';
  tick: number;
  colIndex: number;
}

export interface MysteryRevealedEvent {
  type: 'MYSTERY_REVEALED';
  tick: number;
  shooterId: ShooterId;
  colIndex: number;
  revealedColor: ColorId;
}

export interface TargetRetargetedEvent {
  type: 'TARGET_RETARGETED';
  tick: number;
  bulletId: string;
  oldTargetId: CubeId;
  newTargetId: CubeId;
}

export interface CubeReplenishedEvent {
  type: 'CUBE_REPLENISHED';
  tick: number;
  cubeId: CubeId;
  col: number;
  row: number;
  color: ColorId;
}

export interface CubesMergedEvent {
  type: 'CUBES_MERGED';
  tick: number;
  mergedIds: CubeId[];
  replacementCube: CubeDef;
  color: ColorId;
}

export interface MagnetQueueMovedEvent {
  type: 'MAGNET_QUEUE_MOVED';
  tick: number;
  colIndex: number;
  fromRowIndex: number;
  shooterId: string;
}

export interface MagnetActivatedEvent {
  type: 'MAGNET_ACTIVATED';
  tick: number;
  durationMs: number;
  radius: number;
  centerCol: number;
  centerRow: number;
}

export interface DiscsAttractedEvent {
  type: 'DISCS_ATTRACTED';
  tick: number;
  movements: Array<{
    cubeId: CubeId;
    fromCol: number;
    fromRow: number;
    toCol: number;
    toRow: number;
    color: ColorId;
  }>;
}

export interface HammerColorClearedEvent {
  type: 'HAMMER_COLOR_CLEARED';
  tick: number;
  color: ColorId;
  clearedCount: number;
  clearedPositions: Array<{ col: number; row: number }>;
}

export interface MagnetExpiredEvent {
  type: 'MAGNET_EXPIRED';
  tick: number;
}

export interface LevelWonEvent {
  type: 'LEVEL_WON';
  tick: number;
  totalTicks: number;
}

export interface LevelLostEvent {
  type: 'LEVEL_LOST';
  tick: number;
  reason: LossReason;
  totalTicks: number;
}

export interface ShootersMergedEvent {
  type: 'SHOOTERS_MERGED';
  tick: number;
  color: ColorId;
  mergedSlotIndex: SlotIndex;
  clearedSlotIndices: SlotIndex[];
  totalAmmo: number;
}

export type GameEvent =
  | ShooterDispatchedEvent
  | ShootersMergedEvent
  | BulletFiredEvent
  | BulletHitEvent
  | CubeDamagedEvent
  | CubeDestroyedEvent
  | ShooterAmmoChangedEvent
  | ShooterDepletedEvent
  | SlotFreedEvent
  | ColumnUnlockedEvent
  | MysteryRevealedEvent
  | TargetRetargetedEvent
  | CubeReplenishedEvent
  | CubesMergedEvent
  | MagnetQueueMovedEvent
  | MagnetActivatedEvent
  | DiscsAttractedEvent
  | MagnetExpiredEvent
  | HammerColorClearedEvent
  | LevelWonEvent
  | LevelLostEvent;
