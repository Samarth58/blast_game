import { describe, it, expect } from 'vitest';
import { DEFAULT_GAME_CONFIG, validateConfig } from '../../src/config/gameConfig';

describe('GameEngineConfig & Validation', () => {
  it('provides approved defaults', () => {
    expect(DEFAULT_GAME_CONFIG.targetingMode).toBe('board-wide');
    expect(DEFAULT_GAME_CONFIG.boardGravity).toBe(false);
    expect(DEFAULT_GAME_CONFIG.targetSelection).toBe('lowest-y');
    expect(DEFAULT_GAME_CONFIG.jamRule).toBe('all-slots-blocked');
    expect(DEFAULT_GAME_CONFIG.ammoExhaustionLoss).toBe(true);
    expect(DEFAULT_GAME_CONFIG.inFlightRetarget).toBe(true);
    expect(DEFAULT_GAME_CONFIG.contentionPolicy).toBe('independent');
    expect(DEFAULT_GAME_CONFIG.slotCapacity).toBe(5);
    expect(DEFAULT_GAME_CONFIG.fireRatePerSec).toBe(5);
    expect(DEFAULT_GAME_CONFIG.bulletSpeedTilesPerSec).toBe(12);
  });

  it('validates and accepts valid overrides', () => {
    const config = validateConfig({
      targetingMode: 'lane-bound',
      boardGravity: true,
      targetSelection: 'closest-distance',
      fireRatePerSec: 10,
    });
    expect(config.targetingMode).toBe('lane-bound');
    expect(config.boardGravity).toBe(true);
    expect(config.targetSelection).toBe('closest-distance');
    expect(config.fireRatePerSec).toBe(10);
  });

  it('throws on invalid targetingMode', () => {
    expect(() => validateConfig({ targetingMode: 'invalid' as any })).toThrow(
      /Invalid targetingMode/
    );
  });

  it('throws on non-boolean boardGravity', () => {
    expect(() => validateConfig({ boardGravity: 'yes' as any })).toThrow(/Invalid boardGravity/);
  });

  it('throws on invalid targetSelection', () => {
    expect(() => validateConfig({ targetSelection: 'random' as any })).toThrow(
      /Invalid targetSelection/
    );
  });

  it('throws on invalid jamRule', () => {
    expect(() => validateConfig({ jamRule: 'timeout' as any })).toThrow(/Invalid jamRule/);
  });

  it('throws on invalid fireRatePerSec', () => {
    expect(() => validateConfig({ fireRatePerSec: 0 })).toThrow(/Invalid fireRatePerSec/);
    expect(() => validateConfig({ fireRatePerSec: -5 })).toThrow(/Invalid fireRatePerSec/);
  });

  it('throws on invalid contentionPolicy', () => {
    expect(() => validateConfig({ contentionPolicy: 'shared' as any })).toThrow(
      /Invalid contentionPolicy/
    );
  });

  it('throws on invalid slotCapacity', () => {
    expect(() => validateConfig({ slotCapacity: 0 })).toThrow(/Invalid slotCapacity/);
    expect(() => validateConfig({ slotCapacity: 3.5 })).toThrow(/Invalid slotCapacity/);
  });
});
