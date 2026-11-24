import { describe, it, expect } from 'vitest';
import { GameController } from '../../src/core/GameController';
import { SCRIPTED_LEVEL } from '../../src/fixtures/scriptedLevel';
import { GameScene } from '../../src/presentation/GameScene';
import { BoardView } from '../../src/presentation/BoardView';
import { SlotTrayView } from '../../src/presentation/SlotTrayView';
import { QueueView } from '../../src/presentation/QueueView';
import { BitmapText } from 'pixi.js';

function deepFreeze<T>(obj: T): T {
  if (obj === null || typeof obj !== 'object') {
    return obj;
  }
  Object.freeze(obj);
  for (const key of Object.keys(obj)) {
    const val = (obj as any)[key];
    if (val !== null && typeof val === 'object' && !Object.isFrozen(val)) {
      deepFreeze(val);
    }
  }
  return obj;
}

describe('ViewStateSync (Read-Only Synchronization & Immutability)', () => {
  it('updates views safely from deep-frozen core snapshots without mutating them', () => {
    const controller = new GameController(SCRIPTED_LEVEL);
    const scene = new GameScene({ controller });

    // Extract raw snapshots and deeply freeze them
    const frozenCubes = deepFreeze(JSON.parse(JSON.stringify(controller.getBoard().getAllCubes())));
    const frozenSlots = deepFreeze(JSON.parse(JSON.stringify(controller.getSlotTray().getAllSlots())));
    const frozenQueue = deepFreeze(JSON.parse(JSON.stringify(controller.getQueue().getAllColumns())));

    // Views must update without throwing Mutation/Freeze errors
    expect(() => scene.boardView.update(frozenCubes)).not.toThrow();
    expect(() => scene.slotTrayView.update(frozenSlots)).not.toThrow();
    expect(() => scene.queueView.update(frozenQueue)).not.toThrow();
  });

  it('reflects board cube destruction by leaving a static gap without shifting sibling cubes', () => {
    const boardView = new BoardView({ columns: 4, rows: 4 });

    const initialCubes = [
      { id: 'c_0_0', color: 'blue', hp: 1, maxHp: 1, col: 0, row: 0 },
      { id: 'c_0_1', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 1 },
    ];
    boardView.update(initialCubes);

    expect(boardView.getActiveSpriteCount()).toBe(2);
    const spriteBefore = boardView.getCubeSprite('c_0_0')!;
    const initialY = spriteBefore.y;

    // Simulate destruction of bottom cube c_0_1 (gap created)
    const updatedCubes = [
      { id: 'c_0_0', color: 'blue', hp: 1, maxHp: 1, col: 0, row: 0 },
      // c_0_1 removed
    ];
    boardView.update(updatedCubes);

    expect(boardView.getActiveSpriteCount()).toBe(1);
    expect(boardView.getCubeSprite('c_0_1')).toBeUndefined();

    // c_0_0 MUST remain at its exact initial Y coordinate (static grid, no shift!)
    const spriteAfter = boardView.getCubeSprite('c_0_0')!;
    expect(spriteAfter.y).toBe(initialY);
  });

  it('reflects slot tray assignment and live ammo countdown', () => {
    const trayView = new SlotTrayView({ capacity: 5 });

    // Initial state: empty
    trayView.update([
      { slotIndex: 0, shooter: null, shotsFired: 0, ticksUntilNextShot: 0 },
    ]);
    expect(trayView.getOccupiedCount()).toBe(0);

    // Shooter assigned to slot 0 with 20 ammo
    trayView.update([
      {
        slotIndex: 0,
        shooter: { id: 's1', color: 'yellow', ammo: 20, maxAmmo: 20 },
        shotsFired: 0,
        ticksUntilNextShot: 0,
      },
    ]);
    expect(trayView.getOccupiedCount()).toBe(1);
    const shooterSprite = trayView.getShooterSprite(0)!;
    expect(shooterSprite).toBeDefined();

    const badge = shooterSprite.getChildByLabel('ammoBadge') as BitmapText;
    expect(badge).toBeInstanceOf(BitmapText);
    expect(badge.text).toBe('20');

    // Ammo decrements to 19
    trayView.update([
      {
        slotIndex: 0,
        shooter: { id: 's1', color: 'yellow', ammo: 19, maxAmmo: 20 },
        shotsFired: 1,
        ticksUntilNextShot: 12,
      },
    ]);
    expect(badge.text).toBe('19');

    // Shooter depleted and removed
    trayView.update([
      { slotIndex: 0, shooter: null, shotsFired: 20, ticksUntilNextShot: 0 },
    ]);
    expect(trayView.getOccupiedCount()).toBe(0);
    expect(trayView.getShooterSprite(0)).toBeUndefined();
  });

  it('reflects queue padlock unlocking dynamically', () => {
    const queueView = new QueueView({ columnCount: 2 });

    // Col 0 normal, Col 1 locked
    queueView.update([
      { isLocked: false, shooters: [{ id: 's0', color: 'blue', ammo: 10, maxAmmo: 10 }] },
      { isLocked: true, shooters: [{ id: 's1', color: 'red', ammo: 10, maxAmmo: 10 }] },
    ]);

    expect(queueView.isColumnLocked(1)).toBe(true);

    // Col 1 becomes unlocked after collecting keys
    queueView.update([
      { isLocked: false, shooters: [{ id: 's0', color: 'blue', ammo: 10, maxAmmo: 10 }] },
      { isLocked: false, shooters: [{ id: 's1', color: 'red', ammo: 10, maxAmmo: 10 }] },
    ]);

    expect(queueView.isColumnLocked(1)).toBe(false);
  });

  it('renders obstacle HP using BitmapText and updates when HP changes', () => {
    const boardView = new BoardView({ columns: 2, rows: 2 });
    boardView.update([
      { id: 'obs_1', color: 'yellow', hp: 10, maxHp: 10, col: 0, row: 0, isObstacle: true },
    ]);

    const sprite = boardView.getCubeSprite('obs_1')!;
    expect(sprite).toBeDefined();

    const hpBadge = sprite.getChildByLabel('hpBadge') as BitmapText;
    expect(hpBadge).toBeInstanceOf(BitmapText);
    expect(hpBadge.text).toBe('10');

    // Obstacle takes damage: HP decrements to 9
    boardView.update([
      { id: 'obs_1', color: 'yellow', hp: 9, maxHp: 10, col: 0, row: 0, isObstacle: true },
    ]);
    expect(hpBadge.text).toBe('9');
  });

  it('strictly guarantees core state remains identical before and after presentation updates', () => {
    const controller = new GameController(SCRIPTED_LEVEL);
    const scene = new GameScene({ controller });

    // 1. Capture deterministic core-state snapshot before presentation updates
    const captureCoreState = () => ({
      status: controller.getStatus(),
      lossReason: controller.getLossReason(),
      totalTicks: controller.getTotalTicks(),
      cubes: controller.getBoard().getAllCubes().map((c) => ({ ...c })),
      slots: controller.getSlotTray().getAllSlots().map((s) => ({
        ...s,
        shooter: s.shooter ? { ...s.shooter } : null,
      })),
      queue: controller.getQueue().getAllColumns().map((col) => ({
        ...col,
        shooters: col.shooters.map((s) => ({ ...s })),
      })),
      bullets: controller.getBulletSystem().getActiveBullets().map((b) => ({ ...b })),
    });

    const beforeSnapshot = captureCoreState();

    // 2. Perform repeated presentation updates on BoardView, SlotTrayView, QueueView, and GameScene
    scene.boardView.update(controller.getBoard().getAllCubes());
    scene.slotTrayView.update(controller.getSlotTray().getAllSlots());
    scene.queueView.update(controller.getQueue().getAllColumns());
    scene.syncFromController(controller);

    // 3. Capture core-state snapshot after presentation updates
    const afterSnapshot = captureCoreState();

    // 4. Assert that the core state is 100% unchanged
    expect(afterSnapshot).toEqual(beforeSnapshot);
  });
});
