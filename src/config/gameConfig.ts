export type TargetingMode = 'board-wide' | 'lane-bound';
export type TargetSelectionRule = 'lowest-y' | 'closest-distance' | 'left-to-right';
export type JamRule = 'all-slots-blocked' | 'loss-on-no-moves';
export type ContentionPolicy = 'independent' | 'distribute';
export type LockedColumnUnlockRule = 'all-keys-cleared' | 'per-key-count';
export type MysteryRevealRule = 'on-predecessor-dispatch' | 'on-reach-head';
export type CounterSemantics = 'total-hp' | 'remaining-cells' | 'destruction-work';

export interface GameEngineConfig {
  /** 'board-wide': shooters target any exposed match across the board; 'lane-bound': vertical column only */
  targetingMode: TargetingMode;
  /** false: cubes remain static with gaps; true: columns drop under gravity */
  boardGravity: boolean;
  /** Priority rule when multiple matching cubes are exposed */
  targetSelection: TargetSelectionRule;
  /** How jam loss is triggered */
  jamRule: JamRule;
  /** Whether empty queue + empty slots with remaining cubes causes loss */
  ammoExhaustionLoss: boolean;
  /** Projectile fire rate in shots per second per shooter (provisional default: 5, approximating observed ~5.39 ammo/sec depletion) */
  fireRatePerSec: number;
  /** In-flight retargeting if target cube is destroyed before bullet impact */
  inFlightRetarget: boolean;
  /** Contention policy when multiple same-color shooters select targets ('independent' approved default) */
  contentionPolicy: ContentionPolicy;
  /** Speed of bullets in tiles (grid cells) per second */
  bulletSpeedTilesPerSec: number;
  /** Number of active shooter slots in tray (5 approved) */
  slotCapacity: number;
  /** Rule for unlocking padlocked queue columns: all keys on board cleared ('all-keys-cleared' approved default) vs per key collected */
  lockedColumnUnlock: LockedColumnUnlockRule;
  /** When mystery shooter reveals true color: on predecessor dispatch vs on reaching head */
  mysteryReveal: MysteryRevealRule;
  /** Semantics of HUD counter: total HP vs remaining cells vs destruction work */
  counterSemantics: CounterSemantics;
}

export const DEFAULT_GAME_CONFIG: Readonly<GameEngineConfig> = Object.freeze({
  targetingMode: 'board-wide',
  boardGravity: false,
  targetSelection: 'lowest-y',
  jamRule: 'all-slots-blocked',
  ammoExhaustionLoss: true,
  fireRatePerSec: 5,
  inFlightRetarget: true,
  contentionPolicy: 'independent',
  bulletSpeedTilesPerSec: 12,
  slotCapacity: 5,
  lockedColumnUnlock: 'all-keys-cleared',
  mysteryReveal: 'on-predecessor-dispatch',
  counterSemantics: 'total-hp',
});

export function validateConfig(overrides?: Partial<GameEngineConfig>): GameEngineConfig {
  const config: GameEngineConfig = {
    ...DEFAULT_GAME_CONFIG,
    ...(overrides ?? {}),
  };

  if (!['board-wide', 'lane-bound'].includes(config.targetingMode)) {
    throw new Error(`Invalid targetingMode: "${config.targetingMode}". Must be 'board-wide' or 'lane-bound'.`);
  }

  if (typeof config.boardGravity !== 'boolean') {
    throw new Error(`Invalid boardGravity: "${config.boardGravity}". Must be a boolean.`);
  }

  if (!['lowest-y', 'closest-distance', 'left-to-right'].includes(config.targetSelection)) {
    throw new Error(`Invalid targetSelection: "${config.targetSelection}". Must be 'lowest-y', 'closest-distance', or 'left-to-right'.`);
  }

  if (!['all-slots-blocked', 'loss-on-no-moves'].includes(config.jamRule)) {
    throw new Error(`Invalid jamRule: "${config.jamRule}". Must be 'all-slots-blocked' or 'loss-on-no-moves'.`);
  }

  if (typeof config.ammoExhaustionLoss !== 'boolean') {
    throw new Error(`Invalid ammoExhaustionLoss: "${config.ammoExhaustionLoss}". Must be a boolean.`);
  }

  if (typeof config.fireRatePerSec !== 'number' || config.fireRatePerSec <= 0 || !Number.isFinite(config.fireRatePerSec)) {
    throw new Error(`Invalid fireRatePerSec: "${config.fireRatePerSec}". Must be a positive finite number.`);
  }

  if (typeof config.inFlightRetarget !== 'boolean') {
    throw new Error(`Invalid inFlightRetarget: "${config.inFlightRetarget}". Must be a boolean.`);
  }

  if (!['independent', 'distribute'].includes(config.contentionPolicy)) {
    throw new Error(`Invalid contentionPolicy: "${config.contentionPolicy}". Must be 'independent' or 'distribute'.`);
  }

  if (typeof config.bulletSpeedTilesPerSec !== 'number' || config.bulletSpeedTilesPerSec <= 0 || !Number.isFinite(config.bulletSpeedTilesPerSec)) {
    throw new Error(`Invalid bulletSpeedTilesPerSec: "${config.bulletSpeedTilesPerSec}". Must be a positive finite number.`);
  }

  if (!Number.isInteger(config.slotCapacity) || config.slotCapacity <= 0) {
    throw new Error(`Invalid slotCapacity: "${config.slotCapacity}". Must be a positive integer.`);
  }

  if (!['all-keys-cleared', 'per-key-count'].includes(config.lockedColumnUnlock)) {
    throw new Error(`Invalid lockedColumnUnlock: "${config.lockedColumnUnlock}". Must be 'all-keys-cleared' or 'per-key-count'.`);
  }

  if (!['on-predecessor-dispatch', 'on-reach-head'].includes(config.mysteryReveal)) {
    throw new Error(`Invalid mysteryReveal: "${config.mysteryReveal}". Must be 'on-predecessor-dispatch' or 'on-reach-head'.`);
  }

  if (!['total-hp', 'remaining-cells', 'destruction-work'].includes(config.counterSemantics)) {
    throw new Error(`Invalid counterSemantics: "${config.counterSemantics}". Must be 'total-hp', 'remaining-cells', or 'destruction-work'.`);
  }

  return config;
}
