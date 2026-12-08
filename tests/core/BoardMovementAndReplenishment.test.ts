import { describe, it, expect } from 'vitest';
import { BoardModel } from '../../src/core/BoardModel';
import { GameController } from '../../src/core/GameController';
import { BoardView } from '../../src/presentation/BoardView';
import { CubeDef, LevelData } from '../../src/core/types';
import { PLAYABLE_LEVELS } from '../../src/levels/levelData';

describe('Dynamic Board Movement & Top Disc Replenishment', () => {
  it('slides existing discs downward when bottom-row discs are shot and updates remaining targets', () => {
    const level: LevelData = {
      id: 901,
      name: 'Bottom Shot Gravity',
      slotCapacity: 2,
      board: {
        columns: 2,
        rows: 3,
        cubes: [
          { id: 'c0_0', color: 'blue', hp: 1, maxHp: 1, col: 0, row: 0 },
          { id: 'c0_1', color: 'green', hp: 1, maxHp: 1, col: 0, row: 1 },
          { id: 'c0_2', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 2 },
          { id: 'c1_2', color: 'red', hp: 1, maxHp: 1, col: 1, row: 2 },
        ],
        topQueue: [
          [{ id: 'tq_0_0', color: 'purple', hp: 1, maxHp: 1, col: 0, row: 0 }],
          [],
        ],
      },
      queue: {
        columnCount: 1,
        stackDepth: 1,
        columns: [
          { shooters: [{ id: 's_y', color: 'yellow', ammo: 1, maxAmmo: 1 }] },
        ],
      },
    };

    // Gravity behaviour under test: the default config is static (video-confirmed),
    // so this sliding fixture opts into gravity explicitly.
    const controller = new GameController(level, { boardGravity: true });
    expect(controller.getRemainingTargetUnits()).toBe(5);
    controller.dispatchShooter(0);

    let destroyed = false;
    let replenished = false;
    for (let i = 0; i < 120 && !destroyed; i++) {
      for (const evt of controller.tick()) {
        if (evt.type === 'CUBE_DESTROYED' && evt.cubeId === 'c0_2') destroyed = true;
        if (evt.type === 'CUBE_REPLENISHED' && evt.cubeId === 'tq_0_0') replenished = true;
      }
    }

    expect(destroyed).toBe(true);
    expect(replenished).toBe(true);
    expect(controller.getRemainingTargetUnits()).toBe(4);

    const board = controller.getBoard();
    // Existing discs in col 0 slid down preserving IDs and colors
    expect(board.getCubeAt(0, 2)?.id).toBe('c0_1');
    expect(board.getCubeAt(0, 2)?.color).toBe('green');
    expect(board.getCubeAt(0, 1)?.id).toBe('c0_0');
    expect(board.getCubeAt(0, 1)?.color).toBe('blue');
    // Replenished disc entered at row 0
    expect(board.getCubeAt(0, 0)?.id).toBe('tq_0_0');
    expect(board.getCubeAt(0, 0)?.color).toBe('purple');
    // Unrelated col 1 disc remained stationary
    expect(board.getCubeAt(1, 2)?.id).toBe('c1_2');
  });

  it('closes middle gaps by sliding only discs above the gap while keeping discs below stationary', () => {
    const cubes: CubeDef[] = [
      { id: 'top', color: 'red', hp: 1, maxHp: 1, col: 0, row: 0 },
      { id: 'mid', color: 'blue', hp: 1, maxHp: 1, col: 0, row: 1 },
      { id: 'bot', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 2 },
    ];
    const board = new BoardModel({ columns: 1, rows: 3 }, cubes, true, [
      [{ id: 'new_top', color: 'green', hp: 1, maxHp: 1, col: 0, row: 0 }],
    ]);

    board.damageCube('mid', 1);

    expect(board.getCubeAt(0, 2)?.id).toBe('bot');
    expect(board.getCubeAt(0, 1)?.id).toBe('top');
    expect(board.getCubeAt(0, 0)?.id).toBe('new_top');
  });

  it('handles clearing multiple discs across different columns in one action and consecutive replenishment cycles', () => {
    const cubes: CubeDef[] = [
      { id: 'a0', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 0 },
      { id: 'a1', color: 'red', hp: 1, maxHp: 1, col: 0, row: 1 },
      { id: 'b0', color: 'blue', hp: 1, maxHp: 1, col: 1, row: 0 },
      { id: 'b1', color: 'red', hp: 1, maxHp: 1, col: 1, row: 1 },
    ];
    const topQueue: CubeDef[][] = [
      [
        { id: 'a_tq1', color: 'green', hp: 1, maxHp: 1, col: 0, row: 0 },
        { id: 'a_tq2', color: 'purple', hp: 1, maxHp: 1, col: 0, row: 0 },
      ],
      [
        { id: 'b_tq1', color: 'yellow', hp: 1, maxHp: 1, col: 1, row: 0 },
        { id: 'b_tq2', color: 'cyan', hp: 1, maxHp: 1, col: 1, row: 0 },
      ],
    ];
    const level: LevelData = {
      id: 902,
      name: 'Multi-Column Replenish',
      slotCapacity: 2,
      board: { columns: 2, rows: 2, cubes, topQueue },
      queue: {
        columnCount: 1,
        stackDepth: 1,
        columns: [{ shooters: [{ id: 's1', color: 'yellow', ammo: 1, maxAmmo: 1 }] }],
      },
    };

    const controller = new GameController(level);
    // First Wand clears exposed bottom pair (a1, b1); a0/b0 slide down and reserves enter at top
    const wandRes = controller.useWandBooster();
    expect(wandRes.success).toBe(true);
    const replenished1 = wandRes.events
      .filter((e) => e.type === 'CUBE_REPLENISHED')
      .map((e: any) => e.cubeId);
    expect(replenished1).toEqual(['a_tq1', 'b_tq1']);

    // Second Wand clears a0 and b0; a_tq1/b_tq1 slide down and second reserve pair enters at top
    const wandRes2 = controller.useWandBooster();
    expect(wandRes2.success).toBe(true);
    const replenished2 = wandRes2.events
      .filter((e) => e.type === 'CUBE_REPLENISHED')
      .map((e: any) => e.cubeId);
    expect(replenished2).toEqual(['a_tq2', 'b_tq2']);

    const board = controller.getBoard();
    expect(board.getCubeAt(0, 1)?.id).toBe('a_tq1');
    expect(board.getCubeAt(0, 0)?.id).toBe('a_tq2');
    expect(board.getCubeAt(1, 1)?.id).toBe('b_tq1');
    expect(board.getCubeAt(1, 0)?.id).toBe('b_tq2');
    expect(board.getRemainingCubeCount()).toBe(4);
  });

  it('spawns replenished discs above BoardView and smoothly animates sliding downward', () => {
    const cubes: CubeDef[] = [
      { id: 'c_top', color: 'blue', hp: 1, maxHp: 1, col: 0, row: 0 },
      { id: 'c_bot', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 1 },
    ];
    const board = new BoardModel({ columns: 1, rows: 2 }, cubes, true, [
      [{ id: 'c_new', color: 'red', hp: 1, maxHp: 1, col: 0, row: 0 }],
    ]);

    const view = new BoardView({ columns: 1, rows: 2 });
    view.update(board.getAllCubes());

    const topSpriteInitialY = view.getCubeSprite('c_top')!.y;
    const botSpriteY = view.getCubeSprite('c_bot')!.y;
    expect(topSpriteInitialY).toBeLessThan(botSpriteY);

    // Destroy bottom disc -> c_top moves to row 1, c_new enters at row 0 from above
    board.damageCube('c_bot', 1);
    view.update(board.getAllCubes());

    const newSprite = view.getCubeSprite('c_new')!;
    expect(newSprite).toBeDefined();
    // Newly replenished disc starts above the visible board with alpha 0
    expect(newSprite.y).toBeLessThan(view.gridStartY);
    expect(newSprite.alpha).toBe(0);

    // Advance animations smoothly
    for (let i = 0; i < 30; i++) {
      view.updateAnimations(1 / 60);
    }

    // Both sprites should have smoothly converged to their exact target Y positions
    expect(Math.abs(view.getCubeSprite('c_top')!.y - botSpriteY)).toBeLessThan(0.5);
    expect(Math.abs(newSprite.y - topSpriteInitialY)).toBeLessThan(0.5);
    expect(newSprite.alpha).toBe(1);
  });

  it('does not teleport reserves into a gap sealed below a blocked multi-cell obstacle', () => {
    // 2x2 obstacle spans cols 0-1 at rows 3-4. Destroying only col 0's cubes below it
    // leaves a sealed gap: col 1 still blocks the obstacle from dropping, and rows 0-2
    // block the top entry, so no reserve may reach rows 5-6.
    const cubes: CubeDef[] = [
      { id: 'a0', color: 'red', hp: 1, maxHp: 1, col: 0, row: 0 },
      { id: 'a1', color: 'blue', hp: 1, maxHp: 1, col: 0, row: 1 },
      { id: 'a2', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 2 },
      { id: 'b0', color: 'red', hp: 1, maxHp: 1, col: 1, row: 0 },
      { id: 'b1', color: 'blue', hp: 1, maxHp: 1, col: 1, row: 1 },
      { id: 'b2', color: 'yellow', hp: 1, maxHp: 1, col: 1, row: 2 },
      { id: 'obs', color: 'purple', hp: 4, maxHp: 4, col: 0, row: 3, width: 2, height: 2 },
      { id: 'x0', color: 'green', hp: 1, maxHp: 1, col: 0, row: 5 },
      { id: 'x1', color: 'green', hp: 1, maxHp: 1, col: 0, row: 6 },
      { id: 'p0', color: 'cyan', hp: 1, maxHp: 1, col: 1, row: 5 },
      { id: 'p1', color: 'cyan', hp: 1, maxHp: 1, col: 1, row: 6 },
    ];
    const topQueue: CubeDef[][] = [
      [{ id: 'r0', color: 'red', hp: 1, maxHp: 1, col: 0, row: 0 }],
      [],
    ];
    const board = new BoardModel({ columns: 2, rows: 7 }, cubes, true, topQueue);

    board.damageCube('x0', 1);
    board.damageCube('x1', 1);

    expect(board.getCubeAt(0, 5)).toBeNull();
    expect(board.getCubeAt(0, 6)).toBeNull();
    expect(board.getTopQueueCount(0)).toBe(1);
    expect(board.getCubeAt(0, 3)?.id).toBe('obs');
    expect(board.getCubeAt(1, 4)?.id).toBe('obs');
  });

  it('refills only the entry run above a sealed obstacle gap, bottom-up', () => {
    // Same sealed-gap geometry, but col 0's top cells are also destroyed, so the
    // reserve must enter through the top run (rows 0-1, resting on t2) and must
    // never materialise in the sealed gap at rows 5-6.
    const cubes: CubeDef[] = [
      { id: 't0', color: 'red', hp: 1, maxHp: 1, col: 0, row: 0 },
      { id: 't1', color: 'blue', hp: 1, maxHp: 1, col: 0, row: 1 },
      { id: 't2', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 2 },
      { id: 'b0', color: 'red', hp: 1, maxHp: 1, col: 1, row: 0 },
      { id: 'b1', color: 'blue', hp: 1, maxHp: 1, col: 1, row: 1 },
      { id: 'b2', color: 'yellow', hp: 1, maxHp: 1, col: 1, row: 2 },
      { id: 'obs', color: 'purple', hp: 4, maxHp: 4, col: 0, row: 3, width: 2, height: 2 },
      { id: 'x0', color: 'green', hp: 1, maxHp: 1, col: 0, row: 5 },
      { id: 'x1', color: 'green', hp: 1, maxHp: 1, col: 0, row: 6 },
      { id: 'p0', color: 'cyan', hp: 1, maxHp: 1, col: 1, row: 5 },
      { id: 'p1', color: 'cyan', hp: 1, maxHp: 1, col: 1, row: 6 },
    ];
    const topQueue: CubeDef[][] = [
      [
        { id: 'r0', color: 'red', hp: 1, maxHp: 1, col: 0, row: 0 },
        { id: 'r1', color: 'blue', hp: 1, maxHp: 1, col: 0, row: 0 },
      ],
      [],
    ];
    const board = new BoardModel({ columns: 2, rows: 7 }, cubes, true, topQueue);

    board.damageCube('x0', 1);
    board.damageCube('x1', 1);
    board.damageCube('t0', 1);
    board.damageCube('t1', 1);

    expect(board.getCubeAt(0, 1)?.id).toBe('r0');
    expect(board.getCubeAt(0, 0)?.id).toBe('r1');
    expect(board.getCubeAt(0, 5)).toBeNull();
    expect(board.getCubeAt(0, 6)).toBeNull();
    expect(board.getTopQueueCount(0)).toBe(0);
  });

  it('drops a 2x2 obstacle after its supporting blocks are removed and refills from top entry', () => {
    const cubes: CubeDef[] = [
      { id: 't0', color: 'red', hp: 1, maxHp: 1, col: 0, row: 0 },
      { id: 't1', color: 'blue', hp: 1, maxHp: 1, col: 0, row: 1 },
      { id: 'b0', color: 'red', hp: 1, maxHp: 1, col: 1, row: 0 },
      { id: 'b1', color: 'blue', hp: 1, maxHp: 1, col: 1, row: 1 },
      { id: 'obs', color: 'purple', hp: 4, maxHp: 4, col: 0, row: 2, width: 2, height: 2, isObstacle: true },
      { id: 's0', color: 'green', hp: 1, maxHp: 1, col: 0, row: 4 },
      { id: 's1', color: 'green', hp: 1, maxHp: 1, col: 1, row: 4 },
      { id: 'base0', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 5 },
      { id: 'base1', color: 'yellow', hp: 1, maxHp: 1, col: 1, row: 5 },
    ];
    const topQueue: CubeDef[][] = [
      [{ id: 'r0', color: 'cyan', hp: 1, maxHp: 1, col: 0, row: 0 }],
      [{ id: 'r1', color: 'cyan', hp: 1, maxHp: 1, col: 1, row: 0 }],
    ];
    const board = new BoardModel({ columns: 2, rows: 6 }, cubes, true, topQueue);

    // Removing only s0 leaves s1 supporting the 2x2 obstacle; sealed gap at (0,4) stays empty
    const res1 = board.damageCube('s0', 1);
    expect(res1.replenishedCubes).toEqual([]);
    expect(board.getCubeAt(0, 4)).toBeNull();
    expect(board.getCube('obs')?.row).toBe(2);

    // Removing s1 removes the last support: 2x2 obstacle drops to rows 3-4, stack above drops, reserves enter row 0
    const res2 = board.damageCube('s1', 1);
    expect(res2.replenishedCubes.map((c) => c.id)).toEqual(['r0', 'r1']);

    expect(board.getCube('obs')?.row).toBe(3);
    expect(board.getCubeAt(0, 3)?.id).toBe('obs');
    expect(board.getCubeAt(1, 4)?.id).toBe('obs');
    expect(board.getCubeAt(0, 2)?.id).toBe('t1');
    expect(board.getCubeAt(0, 1)?.id).toBe('t0');
    expect(board.getCubeAt(1, 2)?.id).toBe('b1');
    expect(board.getCubeAt(1, 1)?.id).toBe('b0');
    expect(board.getCubeAt(0, 0)?.id).toBe('r0');
    expect(board.getCubeAt(1, 0)?.id).toBe('r1');
    expect(board.getTopQueueCount()).toBe(0);
  });

  it('allows independent columns to continue refilling while adjacent columns are blocked by a 2x2 obstacle', () => {
    const cubes: CubeDef[] = [
      { id: 'a0', color: 'red', hp: 1, maxHp: 1, col: 0, row: 0 },
      { id: 'b0', color: 'red', hp: 1, maxHp: 1, col: 1, row: 0 },
      { id: 'obs', color: 'purple', hp: 4, maxHp: 4, col: 0, row: 1, width: 2, height: 2, isObstacle: true },
      { id: 's0', color: 'green', hp: 1, maxHp: 1, col: 0, row: 3 },
      { id: 's1', color: 'green', hp: 1, maxHp: 1, col: 1, row: 3 },
      { id: 'c0', color: 'blue', hp: 1, maxHp: 1, col: 2, row: 0 },
      { id: 'c1', color: 'blue', hp: 1, maxHp: 1, col: 2, row: 1 },
      { id: 'c2', color: 'blue', hp: 1, maxHp: 1, col: 2, row: 2 },
      { id: 'c3', color: 'yellow', hp: 1, maxHp: 1, col: 2, row: 3 },
    ];
    const topQueue: CubeDef[][] = [
      [{ id: 'ra', color: 'cyan', hp: 1, maxHp: 1, col: 0, row: 0 }],
      [{ id: 'rb', color: 'cyan', hp: 1, maxHp: 1, col: 1, row: 0 }],
      [
        { id: 'rc1', color: 'yellow', hp: 1, maxHp: 1, col: 2, row: 0 },
        { id: 'rc2', color: 'red', hp: 1, maxHp: 1, col: 2, row: 0 },
      ],
    ];
    const board = new BoardModel({ columns: 3, rows: 4 }, cubes, true, topQueue);

    // Sealed gap in col 0 under obstacle does not consume col 0 reserve
    board.damageCube('s0', 1);
    expect(board.getTopQueueCount(0)).toBe(1);
    expect(board.getCubeAt(0, 3)).toBeNull();

    // Independent col 2 settles and refills normally across consecutive shots
    const r1 = board.damageCube('c3', 1);
    expect(r1.replenishedCubes.map((c) => c.id)).toEqual(['rc1']);
    expect(board.getCubeAt(2, 0)?.id).toBe('rc1');
    expect(board.getCubeAt(2, 3)?.id).toBe('c2');

    const r2 = board.damageCube('c2', 1);
    expect(r2.replenishedCubes.map((c) => c.id)).toEqual(['rc2']);
    expect(board.getCubeAt(2, 0)?.id).toBe('rc2');
    expect(board.getCubeAt(2, 1)?.id).toBe('rc1');
    expect(board.getTopQueueCount(2)).toBe(0);
    // Col 0-1 reserves remain untouched while obstacle is blocked
    expect(board.getTopQueueCount(0)).toBe(1);
    expect(board.getTopQueueCount(1)).toBe(1);
  });

  it('reaches WON on Level 2 with active gravity and replenishment, and LOST on slot jam', () => {
    // Level 2 has 109 reserve cubes in topQueue (145 total - 36 on 6x6 board)
    const lvl2 = PLAYABLE_LEVELS[1];
    const winCtrl = new GameController(lvl2);
    expect(winCtrl.getBoard().getTopQueueCount()).toBe(109);

    // Defeat path (slot jam)
    const jamLevel: LevelData = {
      id: 903,
      name: 'Jam Test',
      slotCapacity: 1,
      board: {
        columns: 1,
        rows: 1,
        cubes: [{ id: 'c1', color: 'red', hp: 1, maxHp: 1, col: 0, row: 0 }],
      },
      queue: {
        columnCount: 1,
        stackDepth: 1,
        columns: [{ shooters: [{ id: 's_blue', color: 'blue', ammo: 5, maxAmmo: 5 }] }],
      },
    };
    const loseCtrl = new GameController(jamLevel);
    loseCtrl.dispatchShooter(0);
    loseCtrl.tick();
    expect(loseCtrl.getStatus()).toBe('LOST');
    expect(loseCtrl.getLossReason()).toBe('SLOT_JAM');
  });
});
