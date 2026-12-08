import { LevelData } from '../../src/core/types';

/**
 * Scripted level fixture used across headless tests and browser verification.
 * Adheres strictly to LevelData schema with 2D board and configurable queue.
 */
export const SCRIPTED_LEVEL: LevelData = {
  id: 1,
  name: 'Milestone 3 Scripted Level',
  board: {
    columns: 8,
    rows: 7,
    cubes: [
      // Row 0 (Top anchored)
      { id: 'c_0_0', color: 'blue', hp: 1, maxHp: 1, col: 0, row: 0 },
      { id: 'c_1_0', color: 'blue', hp: 1, maxHp: 1, col: 1, row: 0 },
      { id: 'c_2_0', color: 'yellow', hp: 1, maxHp: 1, col: 2, row: 0 },
      { id: 'c_3_0', color: 'yellow', hp: 1, maxHp: 1, col: 3, row: 0 },
      { id: 'c_4_0', color: 'red', hp: 1, maxHp: 1, col: 4, row: 0 },
      { id: 'c_5_0', color: 'red', hp: 1, maxHp: 1, col: 5, row: 0 },
      { id: 'c_6_0', color: 'green', hp: 1, maxHp: 1, col: 6, row: 0 },
      { id: 'c_7_0', color: 'green', hp: 1, maxHp: 1, col: 7, row: 0 },

      // Row 1
      { id: 'c_0_1', color: 'blue', hp: 1, maxHp: 1, col: 0, row: 1 },
      { id: 'c_1_1', color: 'yellow', hp: 1, maxHp: 1, col: 1, row: 1 },
      { id: 'c_2_1', color: 'yellow', hp: 1, maxHp: 1, col: 2, row: 1 },
      { id: 'c_3_1', color: 'red', hp: 1, maxHp: 1, col: 3, row: 1 },
      { id: 'c_4_1', color: 'red', hp: 1, maxHp: 1, col: 4, row: 1 },
      { id: 'c_5_1', color: 'green', hp: 1, maxHp: 1, col: 5, row: 1 },
      { id: 'c_6_1', color: 'green', hp: 1, maxHp: 1, col: 6, row: 1 },
      { id: 'c_7_1', color: 'blue', hp: 1, maxHp: 1, col: 7, row: 1 },

      // Row 2
      { id: 'c_0_2', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 2 },
      { id: 'c_1_2', color: 'yellow', hp: 1, maxHp: 1, col: 1, row: 2 },
      { id: 'c_2_2', color: 'blue', hp: 1, maxHp: 1, col: 2, row: 2, hasKey: true },
      { id: 'c_3_2', color: 'green', hp: 1, maxHp: 1, col: 3, row: 2 },
      { id: 'c_4_2', color: 'green', hp: 1, maxHp: 1, col: 4, row: 2 },
      { id: 'c_5_2', color: 'red', hp: 1, maxHp: 1, col: 5, row: 2 },
      { id: 'c_6_2', color: 'red', hp: 1, maxHp: 1, col: 6, row: 2 },
      { id: 'c_7_2', color: 'yellow', hp: 1, maxHp: 1, col: 7, row: 2 },

      // Row 3 (Contains an obstacle chest and gaps)
      { id: 'c_0_3', color: 'yellow', hp: 1, maxHp: 1, col: 0, row: 3 },
      { id: 'c_2_3', color: 'blue', hp: 1, maxHp: 1, col: 2, row: 3 },
      { id: 'c_3_3', color: 'yellow', hp: 10, maxHp: 10, col: 3, row: 3, isObstacle: true },
      { id: 'c_4_3', color: 'yellow', hp: 10, maxHp: 10, col: 4, row: 3, isObstacle: true },
      { id: 'c_5_3', color: 'red', hp: 1, maxHp: 1, col: 5, row: 3 },
      { id: 'c_7_3', color: 'green', hp: 1, maxHp: 1, col: 7, row: 3 },

      // Row 4 (Exposed bottom cubes with static gaps at columns 1, 3, 4, 6)
      { id: 'c_0_4', color: 'blue', hp: 1, maxHp: 1, col: 0, row: 4 },
      { id: 'c_2_4', color: 'red', hp: 1, maxHp: 1, col: 2, row: 4 },
      { id: 'c_5_4', color: 'green', hp: 1, maxHp: 1, col: 5, row: 4 },
      { id: 'c_7_4', color: 'yellow', hp: 1, maxHp: 1, col: 7, row: 4 },
    ],
  },
  queue: {
    columnCount: 4,
    stackDepth: 3,
    columns: [
      {
        shooters: [
          { id: 'q_0_0', color: 'yellow', ammo: 20, maxAmmo: 20 },
          { id: 'q_0_1', color: 'blue', ammo: 20, maxAmmo: 20 },
          { id: 'q_0_2', color: 'green', ammo: 20, maxAmmo: 20 },
        ],
      },
      {
        shooters: [
          { id: 'q_1_0', color: 'red', ammo: 20, maxAmmo: 20 },
          { id: 'q_1_1', color: 'yellow', ammo: 20, maxAmmo: 20 },
          {
            id: 'q_1_2',
            color: 'purple',
            ammo: 20,
            maxAmmo: 20,
            isMystery: true,
            mysteryRevealedColor: 'purple',
          },
        ],
      },
      {
        shooters: [
          { id: 'q_2_0', color: 'blue', ammo: 20, maxAmmo: 20 },
          { id: 'q_2_1', color: 'red', ammo: 20, maxAmmo: 20 },
          { id: 'q_2_2', color: 'yellow', ammo: 20, maxAmmo: 20 },
        ],
      },
      {
        isLocked: true,
        requiredKeys: 1,
        collectedKeys: 0,
        shooters: [
          { id: 'q_3_0', color: 'green', ammo: 20, maxAmmo: 20 },
          { id: 'q_3_1', color: 'blue', ammo: 20, maxAmmo: 20 },
        ],
      },
    ],
  },
};
