import { describe, it, expect } from 'vitest';
import { DEFAULT_GAME_CONFIG, validateConfig } from '../../src/config/gameConfig';

describe('GameEngineConfig & Validation', () => {
  it('provides approved defaults with documented provisional classifications', () => {
    expect(DEFAULT_GAME_CONFIG.targetingMode).toBe('board-wide');
    expect(DEFAULT_GAME_CONFIG.boardGravity).toBe(true);
    expect(DEFAULT_GAME_CONFIG.targetSelection).toBe('lowest-y');
    expect(DEFAULT_GAME_CONFIG.jamRule).toBe('all-slots-blocked');
    expect(DEFAULT_GAME_CONFIG.ammoExhaustionLoss).toBe(true);
    expect(DEFAULT_GAME_CONFIG.inFlightRetarget).toBe(true);
    expect(DEFAULT_GAME_CONFIG.contentionPolicy).toBe('independent');
    expect(DEFAULT_GAME_CONFIG.slotCapacity).toBe(5);
    expect(DEFAULT_GAME_CONFIG.fireRatePerSec).toBe(10);
    expect(DEFAULT_GAME_CONFIG.bulletSpeedTilesPerSec).toBe(26);
    expect(DEFAULT_GAME_CONFIG.lockedColumnUnlock).toBe('all-keys-cleared');
    expect(DEFAULT_GAME_CONFIG.mysteryReveal).toBe('on-predecessor-dispatch');
    expect(DEFAULT_GAME_CONFIG.counterSemantics).toBe('total-hp');
  });

  it('validates and accepts valid overrides across all allowed values', () => {
    const config = validateConfig({
      targetingMode: 'lane-bound',
      boardGravity: true,
      targetSelection: 'closest-distance',
      jamRule: 'loss-on-no-moves',
      ammoExhaustionLoss: false,
      fireRatePerSec: 10,
      inFlightRetarget: false,
      contentionPolicy: 'distribute',
      bulletSpeedTilesPerSec: 20,
      slotCapacity: 7,
      lockedColumnUnlock: 'per-key-count',
      mysteryReveal: 'on-reach-head',
      counterSemantics: 'remaining-cells',
    });
    expect(config.targetingMode).toBe('lane-bound');
    expect(config.boardGravity).toBe(true);
    expect(config.targetSelection).toBe('closest-distance');
    expect(config.jamRule).toBe('loss-on-no-moves');
    expect(config.ammoExhaustionLoss).toBe(false);
    expect(config.fireRatePerSec).toBe(10);
    expect(config.inFlightRetarget).toBe(false);
    expect(config.contentionPolicy).toBe('distribute');
    expect(config.bulletSpeedTilesPerSec).toBe(20);
    expect(config.slotCapacity).toBe(7);
    expect(config.lockedColumnUnlock).toBe('per-key-count');
    expect(config.mysteryReveal).toBe('on-reach-head');
    expect(config.counterSemantics).toBe('remaining-cells');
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
    expect(() => validateConfig({ contentionPolicy: 'first-claims' as any })).toThrow(
      /Invalid contentionPolicy: "first-claims"/
    );
  });

  it('throws on invalid slotCapacity', () => {
    expect(() => validateConfig({ slotCapacity: 0 })).toThrow(/Invalid slotCapacity/);
    expect(() => validateConfig({ slotCapacity: 3.5 })).toThrow(/Invalid slotCapacity/);
  });

  it('throws on invalid lockedColumnUnlock', () => {
    expect(() => validateConfig({ lockedColumnUnlock: 'instant' as any })).toThrow(
      /Invalid lockedColumnUnlock/
    );
  });

  it('throws on invalid mysteryReveal', () => {
    expect(() => validateConfig({ mysteryReveal: 'never' as any })).toThrow(
      /Invalid mysteryReveal/
    );
  });

  it('throws on invalid counterSemantics', () => {
    expect(() => validateConfig({ counterSemantics: 'percentage' as any })).toThrow(
      /Invalid counterSemantics/
    );
  });
});
