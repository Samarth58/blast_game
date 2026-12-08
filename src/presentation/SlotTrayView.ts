import { Container, Graphics, Text, TextStyle, BitmapText } from 'pixi.js';
import { ColorId, SlotState } from '../core/types';
import { GraphicAssets } from './GraphicAssets';
import { PRESENTATION_LAYOUT } from './theme';
import { AnimationManager } from './AnimationManager';

export interface SlotTrayViewOptions {
  capacity?: number;
}

/**
 * Procedural Slot Tray View rendering the 5 active launcher slots.
 * Manages frame outlines, assigned shooters, and live ammunition countdowns.
 * Styled as a light mechanical launcher deck with molded recessed cradles.
 */
export class SlotTrayView extends Container {
  public readonly capacity: number;
  public readonly slotSize: number;
  public readonly slotGap: number;
  public readonly startX: number;
  public readonly startY: number;

  private backgroundGfx: Graphics;
  private framesContainer: Container;
  private frameSprites: Graphics[] = [];
  private shootersContainer: Container;
  private shooterSprites = new Map<number, Container>();
  private targetRotations = new Map<number, number>();
  private recoilProgress = new Map<number, number>();
  private activationProgress = new Map<number, number>();
  private ammoTickProgress = new Map<number, number>();
  private emptyCueProgress = new Map<number, number>();
  private mergePulseProgress = new Map<number, number>();
  private poppingSprites: Array<{ sprite: Container; progress: number; duration: number; startRot: number }> = [];
  private mergingSprites: Array<{ sprite: Container; startX: number; targetX: number; y: number; progress: number; duration: number }> = [];
  private occupiedSlotsScratch = new Set<number>();
  private fastMode = false;

  public setFastMode(enabled: boolean): void {
    this.fastMode = enabled;
  }

  constructor(options: SlotTrayViewOptions = {}) {
    super();
    this.capacity = options.capacity ?? 5;

    const bounds = PRESENTATION_LAYOUT.trayBounds;

    // Geometry layout for slots
    this.slotSize = 74;
    this.slotGap = 16;
    const totalW = this.capacity * this.slotSize + (this.capacity - 1) * this.slotGap;
    this.startX = bounds.x + Math.floor((bounds.width - totalW) / 2);
    this.startY = bounds.y + Math.floor((bounds.height - this.slotSize) / 2);

    // Floating recessed slot cradles directly on the sky-blue canvas (Original VOODOO Style)
    this.backgroundGfx = new Graphics();
    this.addChild(this.backgroundGfx);

    this.framesContainer = new Container();
    this.shootersContainer = new Container();
    this.addChild(this.framesContainer);
    this.addChild(this.shootersContainer);

    this.renderSlotFrames();
  }

  private renderSlotFrames(): void {
    const frameCtx = GraphicAssets.getSlotFrameContext(this.slotSize);
    this.frameSprites.length = 0;

    for (let i = 0; i < this.capacity; i++) {
      const frameX = this.startX + i * (this.slotSize + this.slotGap);
      const frameGfx = new Graphics(frameCtx);
      frameGfx.x = frameX;
      frameGfx.y = this.startY;
      this.framesContainer.addChild(frameGfx);
      this.frameSprites.push(frameGfx);

      // Dark charcoal slot index label for clear readability
      const indexStyle = new TextStyle({
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: 11,
        fontWeight: 'bold',
        fill: PRESENTATION_LAYOUT.slotNumber,
      });
      const indexText = new Text({ text: `${i + 1}`, style: indexStyle });
      indexText.anchor.set(0.5);
      indexText.x = frameX + this.slotSize / 2;
      indexText.y = this.startY + this.slotSize - 12;
      this.framesContainer.addChild(indexText);
    }
  }

  /**
   * Synchronizes visual slot contents with a read-only snapshot of slot states.
   */
  public update(slots: ReadonlyArray<Readonly<SlotState>>): void {
    this.occupiedSlotsScratch.clear();

    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      if (!slot.shooter) continue;

      this.occupiedSlotsScratch.add(slot.slotIndex);
      let sprite = this.shooterSprites.get(slot.slotIndex);

      const slotX = this.startX + slot.slotIndex * (this.slotSize + this.slotGap);
      const slotY = this.startY;

      if (!sprite) {
        sprite = this.createShooterSprite(slot.shooter.color, slot.shooter.ammo);
        this.shooterSprites.set(slot.slotIndex, sprite);
        this.shootersContainer.addChild(sprite);
        // Slot activation settle (<= 200ms)
        this.activationProgress.set(slot.slotIndex, 1.0);
      } else {
        // Update ammo badge if changed + trigger crisp ammo decrement tick
        const badge = sprite.getChildByLabel('ammoBadge') as BitmapText | null;
        if (badge && badge.text !== `${slot.shooter.ammo}`) {
          badge.text = `${slot.shooter.ammo}`;
          this.ammoTickProgress.set(slot.slotIndex, 1.0);
        }
      }

      const half = (this.slotSize - 6) / 2;
      sprite.pivot.set(half, half);
      sprite.x = slotX + 3 + half;
      sprite.y = slotY + 3 + half;
    }

    // Remove freed shooter sprites with 0-ammo spin-and-pop and trigger empty-state cue on cradle
    for (const [idx, sprite] of this.shooterSprites.entries()) {
      if (!this.occupiedSlotsScratch.has(idx)) {
        const badge = sprite.getChildByLabel('ammoBadge') as BitmapText | null;
        if (badge) badge.text = '0';
        this.poppingSprites.push({
          sprite,
          progress: 0,
          duration: this.fastMode ? 0.08 : 0.16,
          startRot: sprite.rotation,
        });
        this.shooterSprites.delete(idx);
        this.targetRotations.delete(idx);
        this.recoilProgress.delete(idx);
        this.activationProgress.delete(idx);
        this.ammoTickProgress.delete(idx);
        this.emptyCueProgress.set(idx, 1.0);
      }
    }
  }

  /**
   * Aims a shooter toward its target angle and triggers a snappy 85ms recoil pulse.
   */
  public aimAndRecoil(slotIndex: number, angleRadians: number): void {
    const clamped = Math.max(-0.65, Math.min(0.65, angleRadians));
    this.targetRotations.set(slotIndex, clamped);
    this.recoilProgress.set(slotIndex, 1.0);
  }

  /**
   * Animates 2 cleared same-color shooters sliding into the merged slot and pulses the combined shooter.
   */
  public playMergeAnimation(mergedSlotIndex: number, clearedSlotIndices: number[], color: ColorId): void {
    const half = (this.slotSize - 6) / 2;
    const targetX = this.startX + mergedSlotIndex * (this.slotSize + this.slotGap) + 3 + half;
    const y = this.startY + 3 + half;
    const duration = this.fastMode ? 0.18 : 0.38;

    for (const idx of clearedSlotIndices) {
      const ctx = GraphicAssets.getShooterContext(color, this.slotSize - 6, this.slotSize - 6, false);
      const ghost = new Graphics(ctx);
      ghost.pivot.set(half, half);
      const startX = this.startX + idx * (this.slotSize + this.slotGap) + 3 + half;
      ghost.x = startX;
      ghost.y = y;
      this.shootersContainer.addChild(ghost);
      this.mergingSprites.push({
        sprite: ghost,
        startX,
        targetX,
        y,
        progress: 0,
        duration,
      });
    }

    this.mergePulseProgress.set(mergedSlotIndex, 1.0);
  }

  /**
   * Smoothly interpolates shooter rotation, directional recoil kick, slot activation settle,
   * ammo decrement tick, and empty-slot cradle cue using GPU-composited transforms.
   */
  public updateAimAnimations(deltaSeconds: number, firingSlots: ReadonlySet<number>): void {
    const rotAlpha = 1 - Math.exp(-26 * deltaSeconds);
    const recoilDecay = deltaSeconds / (this.fastMode ? 0.05 : 0.11); // ~25ms anticipation + ~85ms recoil recovery
    const actDecay = deltaSeconds / (this.fastMode ? 0.07 : 0.15); // 150ms activation settle (<=200ms)
    const tickDecay = deltaSeconds / (this.fastMode ? 0.045 : 0.085); // 85ms ammo tick
    const emptyDecay = deltaSeconds / 0.16; // 160ms empty-state cue
    const half = (this.slotSize - 6) / 2;

    for (const [slotIdx, sprite] of this.shooterSprites.entries()) {
      const desiredRot = firingSlots.has(slotIdx) ? (this.targetRotations.get(slotIdx) ?? 0) : 0;
      const diff = desiredRot - sprite.rotation;
      sprite.rotation = Math.abs(diff) < 0.005 ? desiredRot : sprite.rotation + diff * rotAlpha;

      let sx = 1;
      let sy = 1;
      let kickX = 0;
      let kickY = 0;

      // 1. Slot activation settle (0.90 -> 1.0 ease-out)
      const act = this.activationProgress.get(slotIdx) ?? 0;
      if (act > 0) {
        const nextAct = Math.max(0, act - actDecay);
        this.activationProgress.set(slotIdx, nextAct);
        const eased = AnimationManager.easeOut(1 - nextAct);
        const actScale = 0.90 + 0.10 * eased;
        sx *= actScale;
        sy *= actScale;
        sprite.alpha = 0.65 + 0.35 * eased;
      } else if (sprite.alpha !== 1) {
        sprite.alpha = 1;
      }

      // 2. Firing anticipation compression (~25ms) + directional recoil & smooth recovery (~85ms)
      const recoil = this.recoilProgress.get(slotIdx) ?? 0;
      if (recoil > 0) {
        const nextRecoil = Math.max(0, recoil - recoilDecay);
        this.recoilProgress.set(slotIdx, nextRecoil);
        const amp = this.fastMode ? 0.5 : 1.0;
        if (nextRecoil > 0.77) {
          const ant = (1 - nextRecoil) / 0.23;
          sx *= 1 + 0.06 * ant * amp;
          sy *= 1 - 0.10 * ant * amp;
        } else {
          const rec = nextRecoil / 0.77;
          const eased = rec * rec;
          sx *= 1 + 0.06 * eased * amp;
          sy *= 1 - 0.10 * eased * amp;
          const kickDist = 4.0 * eased * amp;
          kickX = -Math.sin(sprite.rotation) * kickDist;
          kickY = Math.cos(sprite.rotation) * kickDist;
          sprite.rotation += Math.sin(nextRecoil * Math.PI) * 0.14 * amp;
        }
      }

      const slotX = this.startX + slotIdx * (this.slotSize + this.slotGap);
      const mergePulse = this.mergePulseProgress.get(slotIdx) ?? 0;
      if (mergePulse > 0) {
        const nextPulse = Math.max(0, mergePulse - deltaSeconds / (this.fastMode ? 0.2 : 0.42));
        this.mergePulseProgress.set(slotIdx, nextPulse);
        const pulseScale = 1 + 0.28 * Math.sin(nextPulse * Math.PI);
        sx *= pulseScale;
        sy *= pulseScale;
      }

      sprite.x = slotX + 3 + half + kickX;
      sprite.y = this.startY + 3 + half + kickY;
      sprite.scale.set(sx, sy);

      // 3. Ammo decrement tick on badge
      const tick = this.ammoTickProgress.get(slotIdx) ?? 0;
      if (tick > 0) {
        const nextTick = Math.max(0, tick - tickDecay);
        this.ammoTickProgress.set(slotIdx, nextTick);
        const badge = sprite.getChildByLabel('ammoBadge') as BitmapText | null;
        if (badge) {
          const pulse = nextTick > 0 ? 1 + 0.15 * Math.sin(nextTick * Math.PI) : 1;
          badge.scale.set(pulse);
        }
      }
    }

    // 4. Empty-state cradle cue when a slot frees up
    for (let i = 0; i < this.frameSprites.length; i++) {
      const frame = this.frameSprites[i];
      const cue = this.emptyCueProgress.get(i) ?? 0;
      if (cue > 0) {
        const nextCue = Math.max(0, cue - emptyDecay);
        this.emptyCueProgress.set(i, nextCue);
        frame.alpha = nextCue > 0 ? 0.68 + 0.32 * AnimationManager.easeOut(1 - nextCue) : 1;
      }
    }

    // 5. Zero-ammo spin-and-pop exit animation
    let writeIdx = 0;
    for (let i = 0; i < this.poppingSprites.length; i++) {
      const entry = this.poppingSprites[i];
      entry.progress += deltaSeconds;
      const p = Math.min(1, entry.progress / entry.duration);
      const eased = AnimationManager.easeOut(p);
      const scale = p < 0.35 ? 1 + (p / 0.35) * 0.18 : 1.18 - ((p - 0.35) / 0.65) * 0.73;
      entry.sprite.scale.set(scale);
      entry.sprite.rotation = entry.startRot + eased * Math.PI * 0.85;
      entry.sprite.alpha = Math.max(0, 1 - eased * eased);
      if (p >= 1) {
        this.shootersContainer.removeChild(entry.sprite);
        entry.sprite.destroy({ children: true });
      } else {
        this.poppingSprites[writeIdx++] = entry;
      }
    }
    this.poppingSprites.length = writeIdx;

    // 6. 3-same-color shooter merge slide-in animation
    let mergeWriteIdx = 0;
    for (let i = 0; i < this.mergingSprites.length; i++) {
      const entry = this.mergingSprites[i];
      entry.progress += deltaSeconds;
      const p = Math.min(1, entry.progress / entry.duration);
      const eased = AnimationManager.easeOut(p);
      entry.sprite.x = entry.startX + (entry.targetX - entry.startX) * eased;
      entry.sprite.y = entry.y - Math.sin(p * Math.PI) * 14;
      const scale = 1 - 0.65 * eased;
      entry.sprite.scale.set(scale);
      entry.sprite.alpha = p > 0.7 ? Math.max(0, 1 - (p - 0.7) / 0.3) : 1;
      if (p >= 1) {
        this.shootersContainer.removeChild(entry.sprite);
        entry.sprite.destroy({ children: true });
      } else {
        this.mergingSprites[mergeWriteIdx++] = entry;
      }
    }
    this.mergingSprites.length = mergeWriteIdx;
  }

  private createShooterSprite(color: string, ammo: number): Container {
    const container = new Container();
    const size = this.slotSize - 6;

    // Shared circular GraphicsContext for shooter unit
    const ctx = GraphicAssets.getShooterContext(color, size, size, false);
    const gfx = new Graphics(ctx);
    container.addChild(gfx);

    // Centered bold outlined ammo counter (matching original VOODOO shooter aesthetic)
    GraphicAssets.ensureBitmapFont();
    const ammoText = new BitmapText({
      text: `${ammo}`,
      style: {
        fontFamily: GraphicAssets.COUNTER_FONT_NAME,
        fontSize: 20,
      },
    });
    ammoText.label = 'ammoBadge';
    ammoText.anchor.set(0.5);
    ammoText.x = size / 2;
    ammoText.y = size / 2 - 1;
    container.addChild(ammoText);

    return container;
  }

  public getShooterSprite(slotIndex: number): Container | undefined {
    return this.shooterSprites.get(slotIndex);
  }

  public getSlotPosition(slotIndex: number): { x: number; y: number } {
    return {
      x: this.startX + slotIndex * (this.slotSize + this.slotGap) + 3,
      y: this.startY + 3,
    };
  }

  public getShooterSize(): number {
    return this.slotSize - 6;
  }

  public getOccupiedCount(): number {
    return this.shooterSprites.size;
  }
}
