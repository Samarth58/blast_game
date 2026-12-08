import { describe, it, expect } from 'vitest';
import { PRESENTATION_LAYOUT } from '../../src/presentation/theme';

describe('Presentation Layout Boundaries (540x960)', () => {
  it('keeps board, tray, queue, and booster dock vertically non-overlapping', () => {
    const { boardBounds, trayBounds, queueBounds, logicalWidth, logicalHeight } = PRESENTATION_LAYOUT;

    const boardBottom = boardBounds.y + boardBounds.height;
    const trayBottom = trayBounds.y + trayBounds.height;
    const queueBottom = queueBounds.y + queueBounds.height;

    // BoosterDockView: dockY = 876, dockHeight = 68, btnSize = 56
    const dockY = 876;
    const dockHeight = 68;
    const dockBottom = dockY + dockHeight;

    expect(boardBottom).toBeLessThanOrEqual(trayBounds.y);
    expect(trayBottom).toBeLessThanOrEqual(queueBounds.y);
    expect(queueBottom).toBeLessThanOrEqual(dockY);
    expect(dockBottom).toBeLessThanOrEqual(logicalHeight);

    expect(boardBounds.x + boardBounds.width).toBeLessThanOrEqual(logicalWidth);
    expect(trayBounds.x + trayBounds.width).toBeLessThanOrEqual(logicalWidth);
    expect(queueBounds.x + queueBounds.width).toBeLessThanOrEqual(logicalWidth);
  });

  it('fits all 4 shooter queue rows cleanly above the booster dock', () => {
    const { queueBounds } = PRESENTATION_LAYOUT;
    const startY = queueBounds.y + 8;
    const blockHeight = 52;
    const rowGap = 8;
    const stackDepth = 4;

    const lastRowBottom = startY + stackDepth * blockHeight + (stackDepth - 1) * rowGap;
    const dockY = 876;

    expect(lastRowBottom).toBeLessThanOrEqual(dockY - 10);
  });
});
