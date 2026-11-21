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
  layer?: number;
  isObstacle?: boolean;
  hasKey?: boolean;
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
  board: {
    columns: number;
    rows: number;
    cubes: CubeDef[];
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

// Typed Event List emitted by deterministic tick
export interface ShooterDispatchedEvent {
  type: 'SHOOTER_DISPATCHED';
  shooterId: ShooterId;
  fromCol: number;
  toSlot: SlotIndex;
  color: ColorId;
  ammo: number;
}

export interface BulletFiredEvent {
  type: 'BULLET_FIRED';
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
  bulletId: string;
  cubeId: CubeId;
  damage: number;
  remainingHp: number;
}

export interface CubeDamagedEvent {
  type: 'CUBE_DAMAGED';
  cubeId: CubeId;
  col: number;
  row: number;
  damage: number;
  remainingHp: number;
  color: ColorId;
}

export interface CubeDestroyedEvent {
  type: 'CUBE_DESTROYED';
  cubeId: CubeId;
  col: number;
  row: number;
  color: ColorId;
  droppedKey: boolean;
}

export interface ShooterAmmoChangedEvent {
  type: 'SHOOTER_AMMO_CHANGED';
  slotIndex: SlotIndex;
  shooterId: ShooterId;
  remainingAmmo: number;
}

export interface ShooterDepletedEvent {
  type: 'SHOOTER_DEPLETED';
  slotIndex: SlotIndex;
  shooterId: ShooterId;
}

export interface SlotFreedEvent {
  type: 'SLOT_FREED';
  slotIndex: SlotIndex;
}

export interface ColumnUnlockedEvent {
  type: 'COLUMN_UNLOCKED';
  colIndex: number;
}

export interface MysteryRevealedEvent {
  type: 'MYSTERY_REVEALED';
  shooterId: ShooterId;
  colIndex: number;
  revealedColor: ColorId;
}

export interface TargetRetargetedEvent {
  type: 'TARGET_RETARGETED';
  bulletId: string;
  oldTargetId: CubeId;
  newTargetId: CubeId;
}

export interface LevelWonEvent {
  type: 'LEVEL_WON';
  totalTicks: number;
}

export interface LevelLostEvent {
  type: 'LEVEL_LOST';
  reason: LossReason;
  totalTicks: number;
}

export type GameEvent =
  | ShooterDispatchedEvent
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
  | LevelWonEvent
  | LevelLostEvent;
