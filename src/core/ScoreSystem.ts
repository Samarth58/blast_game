/**
 * Deterministic scoring and combo multiplier engine.
 * Pure TypeScript core: zero PixiJS imports, zero DOM references.
 */

export interface ScoreBreakdown {
  basePoints: number;
  comboMultiplier: number;
  totalAwarded: number;
  isObstacle: boolean;
}

export interface LevelCompletionBonus {
  baseClearBonus: number;
  ammoEfficiencyBonus: number;
  speedBonus: number;
  totalBonus: number;
}

export class ScoreSystem {
  private currentScore: number = 0;
  private currentCombo: number = 1.0;
  private comboStreak: number = 0;
  private lastHitTick: number = -1;

  // Configuration constants
  public static readonly BASE_CUBE_POINTS = 100;
  public static readonly OBSTACLE_HIT_POINTS = 50;
  public static readonly COMBO_INCREMENT = 0.2;
  public static readonly MAX_COMBO = 5.0;
  public static readonly COMBO_WINDOW_TICKS = 45; // ~0.75s at 60Hz fixed step

  constructor(initialScore: number = 0) {
    this.currentScore = Math.max(0, initialScore);
  }

  /**
   * Evaluates tick advance and resets combo multiplier if idle window exceeded.
   */
  public updateTick(currentTick: number): void {
    if (
      this.lastHitTick >= 0 &&
      currentTick - this.lastHitTick > ScoreSystem.COMBO_WINDOW_TICKS
    ) {
      this.currentCombo = 1.0;
      this.comboStreak = 0;
    }
  }

  /**
   * Awards points when a cube is destroyed.
   * Increments combo multiplier if destroyed in rapid sequence.
   */
  public onCubeDestroyed(tick: number, isObstacle: boolean = false): ScoreBreakdown {
    if (
      this.lastHitTick >= 0 &&
      tick - this.lastHitTick <= ScoreSystem.COMBO_WINDOW_TICKS
    ) {
      this.comboStreak++;
      this.currentCombo = Math.min(
        ScoreSystem.MAX_COMBO,
        Math.round((this.currentCombo + ScoreSystem.COMBO_INCREMENT) * 10) / 10
      );
    } else {
      this.comboStreak = 1;
      this.currentCombo = 1.0;
    }

    this.lastHitTick = tick;

    const basePoints = isObstacle
      ? ScoreSystem.OBSTACLE_HIT_POINTS * 2
      : ScoreSystem.BASE_CUBE_POINTS;
    const totalAwarded = Math.round(basePoints * this.currentCombo);
    this.currentScore += totalAwarded;

    return {
      basePoints,
      comboMultiplier: this.currentCombo,
      totalAwarded,
      isObstacle,
    };
  }

  /**
   * Awards partial points for damaging multi-HP obstacle blocks.
   */
  public onCubeDamaged(damage: number, tick: number): number {
    this.lastHitTick = tick;
    const points = damage * ScoreSystem.OBSTACLE_HIT_POINTS;
    this.currentScore += points;
    return points;
  }

  /**
   * Calculates completion bonus points upon clearing all level targets.
   */
  public calculateCompletionBonus(
    totalTicks: number,
    remainingAmmo: number
  ): LevelCompletionBonus {
    const baseClearBonus = 1000;
    // 25 points per unused ammo unit remaining across shooters
    const ammoEfficiencyBonus = Math.max(0, remainingAmmo * 25);
    // Speed bonus: full 500 points if finished under 600 ticks (10s), decaying linearly
    const speedBonus = Math.max(0, Math.round((1200 - Math.min(1200, totalTicks)) * 0.5));

    const totalBonus = baseClearBonus + ammoEfficiencyBonus + speedBonus;
    this.currentScore += totalBonus;

    return {
      baseClearBonus,
      ammoEfficiencyBonus,
      speedBonus,
      totalBonus,
    };
  }

  /**
   * Evaluates star performance (1, 2, or 3 stars) based on final score and efficiency.
   */
  public calculateStars(
    targetScoreTwoStars: number,
    targetScoreThreeStars: number
  ): number {
    if (this.currentScore >= targetScoreThreeStars) {
      return 3;
    }
    if (this.currentScore >= targetScoreTwoStars) {
      return 2;
    }
    return 1;
  }

  public getScore(): number {
    return this.currentScore;
  }

  public getComboMultiplier(): number {
    return this.currentCombo;
  }

  public getComboStreak(): number {
    return this.comboStreak;
  }

  public reset(): void {
    this.currentScore = 0;
    this.currentCombo = 1.0;
    this.comboStreak = 0;
    this.lastHitTick = -1;
  }
}
