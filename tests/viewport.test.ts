import { describe, it, expect } from 'vitest';
import { calculateViewportFit } from '../src/rendering/ViewportManager';

describe('calculateViewportFit', () => {
  const LOGICAL_WIDTH = 540;
  const LOGICAL_HEIGHT = 960;

  it('calculates 1:1 scale with zero offsets when container matches logical resolution', () => {
    const result = calculateViewportFit(LOGICAL_WIDTH, LOGICAL_HEIGHT, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    expect(result.scale).toBe(1);
    expect(result.width).toBe(540);
    expect(result.height).toBe(960);
    expect(result.offsetX).toBe(0);
    expect(result.offsetY).toBe(0);
  });

  it('calculates 2x scale with zero offsets when container is exact 2x multiple', () => {
    const result = calculateViewportFit(1080, 1920, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    expect(result.scale).toBe(2);
    expect(result.width).toBe(1080);
    expect(result.height).toBe(1920);
    expect(result.offsetX).toBe(0);
    expect(result.offsetY).toBe(0);
  });

  it('correctly letterboxes on tall mobile screen (390 x 844)', () => {
    // 390 / 540 = 0.72222...; 844 / 960 = 0.87916...
    // Width is the constraining axis.
    const result = calculateViewportFit(390, 844, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    const expectedScale = 390 / 540;
    expect(result.scale).toBeCloseTo(expectedScale, 5);
    expect(result.width).toBe(390);
    expect(result.height).toBe(Math.round(960 * expectedScale)); // 693
    expect(result.offsetX).toBe(0);
    expect(result.offsetY).toBe(Math.round((844 - result.height) / 2)); // ~75px top and bottom letterbox
    expect(result.height).toBeLessThan(844);
  });

  it('correctly pillarboxes on wide desktop screen (1920 x 1080)', () => {
    // 1920 / 540 = 3.555...; 1080 / 960 = 1.125
    // Height is the constraining axis.
    const result = calculateViewportFit(1920, 1080, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    expect(result.scale).toBe(1.125);
    expect(result.height).toBe(1080);
    expect(result.width).toBe(608); // 540 * 1.125 = 607.5 -> 608
    expect(result.offsetY).toBe(0);
    expect(result.offsetX).toBe(Math.round((1920 - 608) / 2)); // 656px left/right pillarbox
    expect(result.width).toBeLessThan(1920);
  });

  it('correctly handles square container (800 x 800)', () => {
    // 800 / 540 = 1.481...; 800 / 960 = 0.8333...
    // Height is constraining.
    const result = calculateViewportFit(800, 800, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    const expectedScale = 800 / 960;
    expect(result.scale).toBeCloseTo(expectedScale, 5);
    expect(result.height).toBe(800);
    expect(result.width).toBe(Math.round(540 * expectedScale)); // 450
    expect(result.offsetY).toBe(0);
    expect(result.offsetX).toBe(Math.round((800 - 450) / 2)); // 175
  });

  it('returns zeros for invalid, zero, or negative container dimensions', () => {
    expect(calculateViewportFit(0, 800)).toEqual({ scale: 0, width: 0, height: 0, offsetX: 0, offsetY: 0 });
    expect(calculateViewportFit(800, 0)).toEqual({ scale: 0, width: 0, height: 0, offsetX: 0, offsetY: 0 });
    expect(calculateViewportFit(-100, 800)).toEqual({ scale: 0, width: 0, height: 0, offsetX: 0, offsetY: 0 });
    expect(calculateViewportFit(800, -100)).toEqual({ scale: 0, width: 0, height: 0, offsetX: 0, offsetY: 0 });
  });
});
