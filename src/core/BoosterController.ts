import { ActiveBoosterId } from '../config/boosterConfig';

export interface BoosterActivationResult {
  armedBooster: ActiveBoosterId | null;
  cancelled: boolean;
  changed: boolean;
}

/**
 * Coordinates booster activation, cancellation, and animation lock state
 * without depending on PixiJS or DOM APIs.
 */
export class BoosterController {
  private armedBooster: ActiveBoosterId | null = null;
  private animating = false;

  public getArmedBooster(): ActiveBoosterId | null {
    return this.armedBooster;
  }

  public isAnimating(): boolean {
    return this.animating;
  }

  public setAnimating(animating: boolean): void {
    this.animating = animating;
  }

  public activate(id: ActiveBoosterId, canUse: boolean): BoosterActivationResult {
    if (this.animating || !canUse) {
      return {
        armedBooster: this.armedBooster,
        cancelled: false,
        changed: false,
      };
    }

    if (this.armedBooster === id) {
      this.armedBooster = null;
      return {
        armedBooster: null,
        cancelled: true,
        changed: true,
      };
    }

    this.armedBooster = id;
    return {
      armedBooster: id,
      cancelled: false,
      changed: true,
    };
  }

  public cancel(): boolean {
    if (this.armedBooster === null) return false;
    this.armedBooster = null;
    return true;
  }

  public clear(): void {
    this.armedBooster = null;
    this.animating = false;
  }
}
