import { ShooterDef, SlotIndex, SlotState } from './types';

export class SlotTrayModel {
  public readonly capacity: number;
  private slots: SlotState[];

  constructor(capacity: number = 5) {
    if (capacity <= 0 || !Number.isInteger(capacity)) {
      throw new Error(`Invalid slot tray capacity: ${capacity}. Must be a positive integer.`);
    }

    this.capacity = capacity;
    this.slots = Array.from({ length: this.capacity }, (_, idx) => ({
      slotIndex: idx,
      shooter: null,
      shotsFired: 0,
      ticksUntilNextShot: 0,
    }));
  }

  public getFirstVacantSlot(): SlotIndex | -1 {
    for (let i = 0; i < this.capacity; i++) {
      if (this.slots[i].shooter === null) {
        return i;
      }
    }
    return -1;
  }

  public hasVacantSlot(): boolean {
    return this.getFirstVacantSlot() !== -1;
  }

  public isFull(): boolean {
    return this.getFirstVacantSlot() === -1;
  }

  public isEmpty(): boolean {
    return this.slots.every((s) => s.shooter === null);
  }

  public getSlot(slotIndex: SlotIndex): SlotState {
    this.validateSlotIndex(slotIndex);
    return this.slots[slotIndex];
  }

  public getAllSlots(): ReadonlyArray<SlotState> {
    return this.slots;
  }

  public getOccupiedSlots(): SlotState[] {
    return this.slots.filter((s) => s.shooter !== null);
  }

  public assignShooter(slotIndex: SlotIndex, shooter: ShooterDef): void {
    this.validateSlotIndex(slotIndex);

    if (this.slots[slotIndex].shooter !== null) {
      throw new Error(`Slot ${slotIndex} is already occupied by shooter ${this.slots[slotIndex].shooter?.id}.`);
    }

    if (shooter.ammo <= 0) {
      throw new Error(`Cannot assign shooter ${shooter.id} with non-positive ammo (${shooter.ammo}).`);
    }

    this.slots[slotIndex] = {
      slotIndex,
      shooter: { ...shooter },
      shotsFired: 0,
      ticksUntilNextShot: 0,
    };
  }

  public decrementAmmo(
    slotIndex: SlotIndex,
    amount: number = 1
  ): { remainingAmmo: number; depleted: boolean; shooter: ShooterDef } {
    this.validateSlotIndex(slotIndex);
    const slot = this.slots[slotIndex];

    if (!slot.shooter) {
      throw new Error(`Cannot decrement ammo in empty slot ${slotIndex}.`);
    }

    const actualAmount = Math.min(slot.shooter.ammo, amount);
    slot.shooter.ammo -= actualAmount;
    slot.shotsFired += actualAmount;

    const depleted = slot.shooter.ammo <= 0;
    return {
      remainingAmmo: slot.shooter.ammo,
      depleted,
      shooter: slot.shooter,
    };
  }

  public freeSlot(slotIndex: SlotIndex): ShooterDef | null {
    this.validateSlotIndex(slotIndex);
    const prevShooter = this.slots[slotIndex].shooter;

    this.slots[slotIndex] = {
      slotIndex,
      shooter: null,
      shotsFired: 0,
      ticksUntilNextShot: 0,
    };

    return prevShooter;
  }

  public mergeThreeSameColorShooters(): {
    color: string;
    mergedSlotIndex: number;
    clearedSlotIndices: number[];
    totalAmmo: number;
  } | null {
    const byColor = new Map<string, number[]>();
    for (const slot of this.slots) {
      if (!slot.shooter || slot.shooter.ammo <= 0) continue;
      const list = byColor.get(slot.shooter.color) ?? [];
      list.push(slot.slotIndex);
      byColor.set(slot.shooter.color, list);
    }

    for (const [color, indices] of byColor.entries()) {
      if (indices.length >= 3) {
        const [keepIdx, idx2, idx3] = indices;
        const s1 = this.slots[keepIdx].shooter!;
        const s2 = this.slots[idx2].shooter!;
        const s3 = this.slots[idx3].shooter!;
        const totalAmmo = s1.ammo + s2.ammo + s3.ammo;
        const totalMaxAmmo = s1.maxAmmo + s2.maxAmmo + s3.maxAmmo;
        s1.ammo = totalAmmo;
        s1.maxAmmo = totalMaxAmmo;
        this.freeSlot(idx2);
        this.freeSlot(idx3);
        return {
          color,
          mergedSlotIndex: keepIdx,
          clearedSlotIndices: [idx2, idx3],
          totalAmmo,
        };
      }
    }

    return null;
  }

  public setCooldown(slotIndex: SlotIndex, ticks: number): void {
    this.validateSlotIndex(slotIndex);
    this.slots[slotIndex].ticksUntilNextShot = Math.max(0, ticks);
  }

  public tickCooldowns(): void {
    for (const slot of this.slots) {
      if (slot.ticksUntilNextShot > 0) {
        slot.ticksUntilNextShot--;
      }
    }
  }

  public isSlotReadyToFire(slotIndex: SlotIndex): boolean {
    this.validateSlotIndex(slotIndex);
    const slot = this.slots[slotIndex];
    return slot.shooter !== null && slot.shooter.ammo > 0 && slot.ticksUntilNextShot <= 0;
  }

  private validateSlotIndex(slotIndex: SlotIndex): void {
    if (slotIndex < 0 || slotIndex >= this.capacity || !Number.isInteger(slotIndex)) {
      throw new Error(`Invalid slotIndex: ${slotIndex}. Capacity is ${this.capacity}.`);
    }
  }
}
