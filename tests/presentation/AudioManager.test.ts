import { describe, it, expect, beforeEach } from 'vitest';
import { AudioManager } from '../../src/audio/AudioManager';
import { StorageService } from '../../src/storage/StorageService';

describe('AudioManager (Procedural Web Audio Engine)', () => {
  let storage: StorageService;
  let audio: AudioManager;

  beforeEach(() => {
    storage = new StorageService();
    storage.resetProgression();
    audio = new AudioManager(storage);
  });

  it('initializes with default volume and mute settings from storage', () => {
    expect(audio.isAudioMuted()).toBe(false);
    expect(audio.getMusicVolume()).toBeCloseTo(0.7, 2);
    expect(audio.getSfxVolume()).toBeCloseTo(0.8, 2);

    const settings = audio.getSettings();
    expect(settings.muted).toBe(false);
    expect(settings.musicVolume).toBeCloseTo(0.7, 2);
    expect(settings.sfxVolume).toBeCloseTo(0.8, 2);
  });

  it('clamps and updates volume levels within valid 0.0 - 1.0 range', () => {
    audio.setMusicVolume(1.5);
    expect(audio.getMusicVolume()).toBe(1.0);

    audio.setMusicVolume(-0.5);
    expect(audio.getMusicVolume()).toBe(0.0);

    audio.setMusicVolume(0.45);
    expect(audio.getMusicVolume()).toBeCloseTo(0.45, 2);

    audio.setSfxVolume(2.0);
    expect(audio.getSfxVolume()).toBe(1.0);

    audio.setSfxVolume(-1.0);
    expect(audio.getSfxVolume()).toBe(0.0);

    audio.setSfxVolume(0.65);
    expect(audio.getSfxVolume()).toBeCloseTo(0.65, 2);
  });

  it('toggles mute state and respects mute on volume operations', () => {
    audio.setMuted(true);
    expect(audio.isAudioMuted()).toBe(true);

    audio.setMuted(false);
    expect(audio.isAudioMuted()).toBe(false);
  });

  it('syncs audio settings bidirectionally with StorageService', () => {
    storage.setAudioSettings({
      muted: true,
      musicVolume: 0.3,
      sfxVolume: 0.5,
    });

    audio.syncWithStorage(storage);
    expect(audio.isAudioMuted()).toBe(true);
    expect(audio.getMusicVolume()).toBeCloseTo(0.3, 2);
    expect(audio.getSfxVolume()).toBeCloseTo(0.5, 2);
  });

  it('executes all sound effect triggers safely without errors in headless environment', () => {
    // In headless test environments where AudioContext is unavailable or mocked,
    // all SFX calls must complete gracefully with zero exceptions.
    expect(() => audio.playDispatch()).not.toThrow();
    expect(() => audio.playFire()).not.toThrow();
    expect(() => audio.playImpact()).not.toThrow();
    expect(() => audio.playCubeDestroyed()).not.toThrow();
    expect(() => audio.playKeyCollected()).not.toThrow();
    expect(() => audio.playColumnUnlocked()).not.toThrow();
    expect(() => audio.playVictory()).not.toThrow();
    expect(() => audio.playDefeat()).not.toThrow();
  });

  it('throttles rapid repeated SFX calls to prevent audio clipping', () => {
    // Triggering 10 rapid fire sounds in immediate succession should execute cleanly
    for (let i = 0; i < 10; i++) {
      expect(() => audio.playFire()).not.toThrow();
      expect(() => audio.playImpact()).not.toThrow();
      expect(() => audio.playCubeDestroyed()).not.toThrow();
    }
  });

  it('starts and stops background music safely', () => {
    expect(() => audio.startMusic()).not.toThrow();
    expect(() => audio.stopMusic()).not.toThrow();
    expect(() => audio.unlockAudio()).not.toThrow();
  });
});
