import { describe, it, expect } from 'vitest';
import { QueueModel } from '../../src/core/QueueModel';
import { QueueColumnDef } from '../../src/core/types';

describe('QueueModel', () => {
  const createTestColumns = (): QueueColumnDef[] => [
    {
      shooters: [
        { id: 's_0_0', color: 'blue', ammo: 10, maxAmmo: 10 },
        { id: 's_0_1', color: 'yellow', ammo: 5, maxAmmo: 5 },
      ],
    },
    {
      shooters: [
        {
          id: 's_1_0',
          color: 'unknown',
          ammo: 10,
          maxAmmo: 10,
          isMystery: true,
          mysteryRevealedColor: 'red',
        },
      ],
    },
    {
      isLocked: true,
      requiredKeys: 1,
      collectedKeys: 0,
      shooters: [{ id: 's_2_0', color: 'green', ammo: 8, maxAmmo: 8 }],
    },
  ];

  it('initializes with level-configured dimensions (e.g. 3 columns, depth 2)', () => {
    const queue = new QueueModel({ columnCount: 3, stackDepth: 2 }, createTestColumns());
    expect(queue.getColumnCount()).toBe(3);
    expect(queue.getTotalShooterCount()).toBe(4);
    expect(queue.isEmpty()).toBe(false);
  });

  it('permits only head blocks to be inspected or dispatched', () => {
    const queue = new QueueModel({ columnCount: 3, stackDepth: 2 }, createTestColumns());

    expect(queue.canDispatch(0)).toBe(true);
    const head = queue.peekHead(0);
    expect(head?.id).toBe('s_0_0');

    // Popping s_0_0 advances s_0_1 to the head
    const pop1 = queue.popHead(0);
    expect(pop1.shooter.id).toBe('s_0_0');
    expect(queue.peekHead(0)?.id).toBe('s_0_1');

    // Popping s_0_1 empties column 0
    const pop2 = queue.popHead(0);
    expect(pop2.shooter.id).toBe('s_0_1');
    expect(queue.canDispatch(0)).toBe(false);
    expect(queue.peekHead(0)).toBeNull();

    // Trying to pop from empty column throws
    expect(() => queue.popHead(0)).toThrow(/empty column/);
  });

  it('prevents dispatching from locked padlock columns until unlocked', () => {
    const queue = new QueueModel({ columnCount: 3, stackDepth: 2 }, createTestColumns());

    expect(queue.isColumnLocked(2)).toBe(true);
    expect(queue.canDispatch(2)).toBe(false);
    expect(queue.peekHead(2)).toBeNull();
    expect(() => queue.popHead(2)).toThrow(/locked column/);

    // Add key to unlock
    const unlocked = queue.addKey();
    expect(unlocked).toEqual([2]);
    expect(queue.isColumnLocked(2)).toBe(false);
    expect(queue.canDispatch(2)).toBe(true);
    expect(queue.peekHead(2)?.id).toBe('s_2_0');
  });

  it('supports lockedColumnUnlock rule all-keys-cleared', () => {
    const queue = new QueueModel(
      { columnCount: 3, stackDepth: 2 },
      createTestColumns(),
      'all-keys-cleared'
    );
    expect(queue.isColumnLocked(2)).toBe(true);

    // If keys remain on board > 0, does not unlock
    expect(queue.addKey(2)).toEqual([]);
    expect(queue.isColumnLocked(2)).toBe(true);

    // When 0 keys remain on board, unlocks
    expect(queue.addKey(0)).toEqual([2]);
    expect(queue.isColumnLocked(2)).toBe(false);
  });

  it('reveals mystery blocks when they reach the front of the queue', () => {
    const columnsWithMystery: QueueColumnDef[] = [
      {
        shooters: [
          { id: 's_0', color: 'blue', ammo: 5, maxAmmo: 5 },
          {
            id: 's_1',
            color: 'mystery',
            ammo: 10,
            maxAmmo: 10,
            isMystery: true,
            mysteryRevealedColor: 'purple',
          },
        ],
      },
    ];

    const queue = new QueueModel(
      { columnCount: 1, stackDepth: 2 },
      columnsWithMystery,
      'per-key-count',
      'on-predecessor-dispatch'
    );

    // Initial front is s_0
    expect(queue.peekHead(0)?.id).toBe('s_0');

    // Pop s_0, which should reveal s_1
    const { shooter, revealedNext } = queue.popHead(0);
    expect(shooter.id).toBe('s_0');
    expect(revealedNext).not.toBeNull();
    expect(revealedNext?.id).toBe('s_1');
    expect(revealedNext?.color).toBe('purple');
    expect(revealedNext?.isMystery).toBe(false);
  });
});
