export type ActiveBoosterId = 'magnet' | 'hammer' | 'wand';

export const DEFAULT_HAMMER_DAMAGE = 10;

export interface MagnetConfig {
  enabledFromLevel: number;
  attractionRadius: number;
  durationMs: number;
  minimumMergeGroup: number;
  charges: number;
  attractionSpeed: number;
}

export const DEFAULT_MAGNET_CONFIG: Readonly<MagnetConfig> = Object.freeze({
  enabledFromLevel: 11,
  attractionRadius: 3,
  durationMs: 3000,
  minimumMergeGroup: 3,
  charges: 2,
  attractionSpeed: 8,
});

export interface BoosterDefinition {
  id: ActiveBoosterId;
  label: string;
  unlockLevel: number;
  coinCost: number;
  maxUsesPerLevel: number;
}

export const BOOSTER_DEFINITIONS: Record<ActiveBoosterId, BoosterDefinition> = {
  magnet: {
    id: 'magnet',
    label: 'Magnet',
    unlockLevel: 3,
    coinCost: 100,
    maxUsesPerLevel: 2,
  },
  hammer: {
    id: 'hammer',
    label: 'Hammer',
    unlockLevel: 5,
    coinCost: 100,
    maxUsesPerLevel: 2,
  },
  wand: {
    id: 'wand',
    label: 'Wand',
    unlockLevel: 7,
    coinCost: 100,
    maxUsesPerLevel: 2,
  },
};

export interface FeatureUnlockMilestone {
  id: string;
  label: string;
  unlockLevel: number;
  boosterId?: ActiveBoosterId;
}

export const FEATURE_UNLOCK_MILESTONES: ReadonlyArray<FeatureUnlockMilestone> = [
  { id: 'magnet', label: 'Magnet Booster', unlockLevel: 3, boosterId: 'magnet' },
  { id: 'obstacles', label: '2×2 Obstacles', unlockLevel: 4 },
  { id: 'hammer', label: 'Hammer Booster', unlockLevel: 5, boosterId: 'hammer' },
  { id: 'wand', label: 'Magic Wand', unlockLevel: 7, boosterId: 'wand' },
  { id: 'mystery', label: 'Mystery Shooters', unlockLevel: 21 },
];

export function isBoosterUnlocked(id: ActiveBoosterId, levelId: number, highestUnlockedLevel: number = levelId): boolean {
  const effectiveLevel = Math.max(levelId, highestUnlockedLevel);
  return effectiveLevel >= BOOSTER_DEFINITIONS[id].unlockLevel;
}

/**
 * Computes actual progression percentage towards the next feature unlock milestone
 * based on the just-completed levelId.
 */
export function getFeatureUnlockProgress(completedLevelId: number): {
  nextMilestone: FeatureUnlockMilestone | null;
  prevPercent: number;
  newPercent: number;
  justUnlocked: FeatureUnlockMilestone | null;
} {
  // Check if completing this level just unlocked the next level's feature (completedLevelId + 1)
  const nextUnlockedLevel = completedLevelId + 1;
  const justUnlocked =
    FEATURE_UNLOCK_MILESTONES.find((m) => m.unlockLevel === nextUnlockedLevel) ?? null;

  const targetMilestone =
    justUnlocked ??
    FEATURE_UNLOCK_MILESTONES.find((m) => m.unlockLevel > nextUnlockedLevel) ??
    null;

  if (!targetMilestone) {
    return {
      nextMilestone: null,
      prevPercent: 100,
      newPercent: 100,
      justUnlocked: null,
    };
  }

  const prevMilestone = [...FEATURE_UNLOCK_MILESTONES]
    .reverse()
    .find((m) => m.unlockLevel < targetMilestone.unlockLevel);
  const baseLevel = prevMilestone ? prevMilestone.unlockLevel : 1;
  const span = Math.max(1, targetMilestone.unlockLevel - baseLevel);

  const prevProgress = Math.max(0, Math.min(1, (completedLevelId - baseLevel) / span));
  const newProgress = Math.max(0, Math.min(1, (nextUnlockedLevel - baseLevel) / span));

  return {
    nextMilestone: targetMilestone,
    prevPercent: Math.round(prevProgress * 100),
    newPercent: Math.round(newProgress * 100),
    justUnlocked,
  };
}
