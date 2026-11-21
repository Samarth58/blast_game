import { describe, it, expect } from 'vitest';
import { SlotTrayModel } from '../../src/core/SlotTrayModel';
import { ShooterDef } from '../../src/core/types';

describe('SlotTrayModel', () => {
  const createShooter = (id: string, color: string = 'blue', ammo: number = 10): ShooterDef => ({
    id,
    color,
    ammo,
    maxAmmo: ammo,
  });

  it('initializes with specified capacity (default 5)', () => {
    const tray = new SlotTrayModel(5);
    expect(tray.capacity).toBe(5);
    expect(tray.isEmpty()).toBe(true);
    expect(tray.isFull()).toBe(false);
    expect(tray.getFirstVacantSlot()).toBe(0);
    expect(tray.hasVacantSlot()).toBe(true);
  });

  it('assigns shooters to slots and tracks occupancy', () => {
    const tray = new SlotTrayModel(5);
    const s1 = createShooter('s1', 'blue', 10);
    const s2 = createShooter('s2', 'yellow', 15);

    tray.assignShooter(0, s1);
    expect(tray.getFirstVacantSlot()).toBe(1);
    expect(tray.getSlot(0).shooter?.id).toBe('s1');

    tray.assignShooter(1, s2);
    expect(tray.getFirstVacantSlot()).toBe(2);
    expect(tray.getOccupiedSlots()).toHaveLength(2);

    // Filling remaining slots
    tray.assignShooter(2, createShooter('s3'));
    tray.assignShooter(3, createShooter('s4'));
    tray.assignShooter(4, createShooter('s5'));

    expect(tray.isFull()).toBe(true);
    expect(tray.hasVacantSlot()).toBe(false);
    expect(tray.getFirstVacantSlot()).toBe(-1);
  });

  it('throws on assigning to already occupied slot', () => {
    const tray = new SlotTrayModel(5);
    tray.assignShooter(0, createShooter('s1'));

    expect(() => tray.assignShooter(0, createShooter('s2'))).toThrow(
      /Slot 0 is already occupied/
    );
  });

  it('throws on invalid slot indices', () => {
    const tray = new SlotTrayModel(5);
    expect(() => tray.getSlot(-1)).toThrow(/Invalid slotIndex/);
    expect(() => tray.getSlot(5)).toThrow(/Invalid slotIndex/);
  });

  it('decrements ammo and detects depletion', () => {
    const tray = new SlotTrayModel(5);
    tray.assignShooter(0, createShooter('s1', 'blue', 2));

    const step1 = tray.decrementAmmo(0, 1);
    expect(step1.remainingAmmo).toBe(1);
    expect(step1.depleted).toBe(false);

    const step2 = tray.decrementAmmo(0, 1);
    expect(step2.remainingAmmo).toBe(0);
    expect(step2.depleted).toBe(true);
  });

  it('frees slot and resets ready state', () => {
    const tray = new SlotTrayModel(5);
    tray.assignShooter(0, createShooter('s1'));

    const vacated = tray.freeSlot(0);
    expect(vacated?.id).toBe('s1');
    expect(tray.getSlot(0).shooter).toBeNull();
    expect(tray.getFirstVacantSlot()).toBe(0);
  });

  it('tracks shot cooldown ticks correctly', () => {
    const tray = new SlotTrayModel(5);
    tray.assignShooter(0, createShooter('s1'));

    expect(tray.isSlotReadyToFire(0)).toBe(true);

    tray.setCooldown(0, 2);
    expect(tray.isSlotReadyToFire(0)).toBe(false);

    tray.tickCooldowns();
    expect(tray.isSlotReadyToFire(0)).toBe(false);

    tray.tickCooldowns();
    expect(tray.isSlotReadyToFire(0)).toBe(true);
  });
});
