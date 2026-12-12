import { describe, it, expect } from 'vitest';
import { GameController } from '../../src/core/GameController';
import { SCRIPTED_LEVEL } from '../fixtures/scriptedLevel';
import { QueueView } from '../../src/presentation/QueueView';
import { BitmapText } from 'pixi.js';

describe('QueuePosition (Exact Queue Block Position Verification)', () => {
  it('places individual queue blocks at exact expected (x, y) coordinates for multiple columns and rows', () => {
    const controller = new GameController(SCRIPTED_LEVEL);
    const queueModel = controller.getQueue();

    const queueView = new QueueView({
      columnCount: queueModel.columnCount,
      stackDepth: queueModel.stackDepth,
    });
    queueView.update(queueModel.getAllColumns());

    // Verified geometry calculations based on SCRIPTED_LEVEL (4 cols, stack depth 3):
    // bounds: x=20, y=622, width=500, height=244 (PRESENTATION_LAYOUT.queueBounds)
    // colGap=12, rowGap=8, blockHeight=52
    // availableW = 500 - 24 = 476
    // colWidth = Math.floor((476 - 12 * 3) / 4) = 110
    // totalGridW = 4 * 110 + 3 * 12 = 476
    // startX = 20 + Math.floor((500 - 476) / 2) = 32
    // startY = 622 + 8 = 630
    // col 0 X: 32 + 0 * 122 = 32
    // col 1 X: 32 + 1 * 122 = 154
    // col 3 X: 32 + 3 * 122 = 398
    // row 0 Y: 630 + 0 * 60 = 630
    // row 1 Y: 630 + 1 * 60 = 690
    // row 2 Y: 630 + 2 * 60 = 750

    // 1. Column 0: Verify Row 0 (head), Row 1, Row 2
    const s0_0 = queueView.getShooterSprite('q_0_0')!;
    expect(s0_0).toBeDefined();
    expect(s0_0.x).toBe(32);
    expect(s0_0.y).toBe(630);

    const s0_1 = queueView.getShooterSprite('q_0_1')!;
    expect(s0_1).toBeDefined();
    expect(s0_1.x).toBe(32);
    expect(s0_1.y).toBe(690);

    const s0_2 = queueView.getShooterSprite('q_0_2')!;
    expect(s0_2).toBeDefined();
    expect(s0_2.x).toBe(32);
    expect(s0_2.y).toBe(750);

    // 2. Column 1: Verify Row 0 (head), Row 1, Row 2 (Mystery block)
    const s1_0 = queueView.getShooterSprite('q_1_0')!;
    expect(s1_0).toBeDefined();
    expect(s1_0.x).toBe(154);
    expect(s1_0.y).toBe(630);

    const s1_1 = queueView.getShooterSprite('q_1_1')!;
    expect(s1_1).toBeDefined();
    expect(s1_1.x).toBe(154);
    expect(s1_1.y).toBe(690);

    // Mystery item retains its exact expected coordinate
    const s1_2 = queueView.getShooterSprite('q_1_2')!;
    expect(s1_2).toBeDefined();
    expect(s1_2.x).toBe(154);
    expect(s1_2.y).toBe(750);

    // 3. Column 3: Locked column items retain expected coordinates
    const s3_0 = queueView.getShooterSprite('q_3_0')!;
    expect(s3_0).toBeDefined();
    expect(s3_0.x).toBe(398);
    expect(s3_0.y).toBe(630);

    const s3_1 = queueView.getShooterSprite('q_3_1')!;
    expect(s3_1).toBeDefined();
    expect(s3_1.x).toBe(398);
    expect(s3_1.y).toBe(690);

    // Locked column padlock status
    expect(queueView.isColumnLocked(3)).toBe(true);

    // 4. Verify ammo badge on head shooter uses BitmapText
    const headBadge = s0_0.getChildByLabel('ammoBadge') as BitmapText;
    expect(headBadge).toBeInstanceOf(BitmapText);
    expect(headBadge.text).toBe('20');
  });

  it('guarantees coordinates remain strictly identical after repeated view updates', () => {
    const controller = new GameController(SCRIPTED_LEVEL);
    const queueModel = controller.getQueue();

    const queueView = new QueueView({
      columnCount: queueModel.columnCount,
      stackDepth: queueModel.stackDepth,
    });

    // Pass 1: initial update
    queueView.update(queueModel.getAllColumns());
    const beforeCoords = {
      q_0_0: { x: queueView.getShooterSprite('q_0_0')!.x, y: queueView.getShooterSprite('q_0_0')!.y },
      q_0_1: { x: queueView.getShooterSprite('q_0_1')!.x, y: queueView.getShooterSprite('q_0_1')!.y },
      q_1_0: { x: queueView.getShooterSprite('q_1_0')!.x, y: queueView.getShooterSprite('q_1_0')!.y },
      q_1_2: { x: queueView.getShooterSprite('q_1_2')!.x, y: queueView.getShooterSprite('q_1_2')!.y },
      q_3_0: { x: queueView.getShooterSprite('q_3_0')!.x, y: queueView.getShooterSprite('q_3_0')!.y },
    };

    // Pass 2: re-update with same snapshot
    queueView.update(queueModel.getAllColumns());
    const afterCoords = {
      q_0_0: { x: queueView.getShooterSprite('q_0_0')!.x, y: queueView.getShooterSprite('q_0_0')!.y },
      q_0_1: { x: queueView.getShooterSprite('q_0_1')!.x, y: queueView.getShooterSprite('q_0_1')!.y },
      q_1_0: { x: queueView.getShooterSprite('q_1_0')!.x, y: queueView.getShooterSprite('q_1_0')!.y },
      q_1_2: { x: queueView.getShooterSprite('q_1_2')!.x, y: queueView.getShooterSprite('q_1_2')!.y },
      q_3_0: { x: queueView.getShooterSprite('q_3_0')!.x, y: queueView.getShooterSprite('q_3_0')!.y },
    };

    expect(afterCoords).toEqual(beforeCoords);
  });
});
