import { StorageService, AudioSettings } from '../storage/StorageService';

export type SfxName =
  | 'dispatch'
  | 'fire'
  | 'impact'
  | 'destroy'
  | 'key'
  | 'unlock'
  | 'victory'
  | 'defeat';

/**
 * Procedural Web Audio API sound effects and looping background music engine.
 * Zero external audio downloads, 0-latency, 100% original synthesis, zero licensing issues.
 * Gracefully degrades to silent operations in headless/test environments.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private isUnlocked: boolean = false;
  private isMuted: boolean = false;
  private musicVolume: number = 0.7;
  private sfxVolume: number = 0.8;

  private musicIntervalId: number | null = null;
  private isMusicPlaying: boolean = false;
  private lastPlayTimes = new Map<SfxName, number>();

  // Throttle durations to prevent audio clipping on high-frequency bullet impacts
  private static readonly THROTTLE_MS: Record<SfxName, number> = {
    fire: 25,
    impact: 20,
    destroy: 25,
    dispatch: 40,
    key: 50,
    unlock: 80,
    victory: 200,
    defeat: 200,
  };

  constructor(storage?: StorageService) {
    if (storage) {
      this.syncWithStorage(storage);
    }
    this.initContext();
  }

  private initContext(): void {
    if (typeof window === 'undefined') return;

    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

    if (!AudioContextClass) return;

    try {
      this.ctx = new AudioContextClass();

      // Master bus
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : 1.0, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);

      // Music bus
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.setValueAtTime(this.musicVolume, this.ctx.currentTime);
      this.musicGain.connect(this.masterGain);

      // SFX bus
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.setValueAtTime(this.sfxVolume, this.ctx.currentTime);
      this.sfxGain.connect(this.masterGain);

      this.setupAutoplayUnlock();
    } catch {
      // AudioContext unavailable or blocked
      this.ctx = null;
    }
  }

  /**
   * Browser autoplay policy requires user interaction before AudioContext can output sound.
   */
  private setupAutoplayUnlock(): void {
    if (typeof window === 'undefined') return;

    const unlock = () => {
      this.unlockAudio();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
    };

    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    window.addEventListener('touchstart', unlock, { once: true });
  }

  public isAudioUnlocked(): boolean {
    return this.isUnlocked;
  }

  public unlockAudio(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.isUnlocked = true;
    if (this.isMusicPlaying && !this.musicIntervalId) {
      this.scheduleMusicLoop();
    }
  }

  public syncWithStorage(storage: StorageService): void {
    const settings = storage.getAudioSettings();
    this.setMuted(settings.muted);
    this.setMusicVolume(settings.musicVolume);
    this.setSfxVolume(settings.sfxVolume);
  }

  // ==========================================
  // VOLUME & MUTE CONTROLS
  // ==========================================

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.linearRampToValueAtTime(muted ? 0 : 1.0, now + 0.05);
    }
  }

  public isAudioMuted(): boolean {
    return this.isMuted;
  }

  public setMusicVolume(volume: number): void {
    this.musicVolume = Math.max(0, Math.min(1, volume));
    if (this.musicGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.linearRampToValueAtTime(this.musicVolume, now + 0.05);
    }
  }

  public getMusicVolume(): number {
    return this.musicVolume;
  }

  public setSfxVolume(volume: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, volume));
    if (this.sfxGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.sfxGain.gain.cancelScheduledValues(now);
      this.sfxGain.gain.linearRampToValueAtTime(this.sfxVolume, now + 0.05);
    }
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  public getSettings(): AudioSettings {
    return {
      muted: this.isMuted,
      musicVolume: this.musicVolume,
      sfxVolume: this.sfxVolume,
    };
  }

  // ==========================================
  // SFX RATE LIMITING / THROTTLING
  // ==========================================

  private canPlaySfx(name: SfxName): boolean {
    if (this.isMuted || this.sfxVolume <= 0.001) return false;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const last = this.lastPlayTimes.get(name) ?? 0;
    const throttle = AudioManager.THROTTLE_MS[name] ?? 20;

    if (now - last < throttle) {
      return false;
    }
    this.lastPlayTimes.set(name, now);
    return true;
  }

  // ==========================================
  // SOUND EFFECTS (PROCEDURAL WEBAUDIO SYNTHESIS)
  // ==========================================

  private playTone(
    freqStart: number,
    freqEnd: number | null,
    duration: number,
    type: OscillatorType,
    gain: number,
    startOffset = 0,
    stopPad = 0.01,
    freqMid?: number
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    try {
      const startTime = this.ctx.currentTime + startOffset;
      const osc = this.ctx.createOscillator();
      const gainNode = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, startTime);
      if (freqMid !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(freqMid, startTime + duration * 0.5);
      }
      if (freqEnd !== null) {
        osc.frequency.exponentialRampToValueAtTime(freqEnd, startTime + duration);
      }

      gainNode.gain.setValueAtTime(gain, startTime);
      gainNode.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      osc.connect(gainNode);
      gainNode.connect(this.sfxGain);

      osc.start(startTime);
      osc.stop(startTime + duration + stopPad);
    } catch {}
  }

  /**
   * 1. Shooter dispatch: tactile mid-frequency chirp slide
   */
  public playDispatch(): void {
    if (!this.canPlaySfx('dispatch')) return;
    this.playTone(340, 160, 0.08, 'sine', 0.4);
  }

  /**
   * 2. Projectile firing: snappy arcade laser blip
   */
  public playFire(): void {
    if (!this.canPlaySfx('fire')) return;
    this.playTone(580, 240, 0.04, 'triangle', 0.25);
  }

  /**
   * 3. Cube impact: tactile thud / tap
   */
  public playImpact(): void {
    if (!this.canPlaySfx('impact')) return;
    this.playTone(200, 80, 0.035, 'sine', 0.3, 0, 0.005);
  }

  /**
   * 4. Cube destruction: crisp popping burst with harmonic ring (subtle pitch escalation on chains)
   */
  public playCubeDestroyed(comboMultiplier = 1.0): void {
    if (!this.canPlaySfx('destroy')) return;
    const pitchScale = Math.min(1.45, 1 + Math.max(0, comboMultiplier - 1) * 0.12);
    this.playTone(440 * pitchScale, 220 * pitchScale, 0.12, 'triangle', 0.45, 0, 0.01, 880 * pitchScale);
  }

  /**
   * 5. Key collection: shimmering dual-bell chime arpeggio
   */
  public playKeyCollected(): void {
    if (!this.canPlaySfx('key')) return;
    [1318.51, 1975.53].forEach((freq, idx) => {
      this.playTone(freq, null, 0.22, 'sine', 0.35, idx * 0.07);
    });
  }

  /**
   * 6. Padlock unlocking: mechanical click and rising chord
   */
  public playColumnUnlocked(): void {
    if (!this.canPlaySfx('unlock')) return;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      this.playTone(freq, null, 0.16, 'triangle', 0.3, idx * 0.06);
    });
  }

  /**
   * 7. Victory fanfare: triumphant major progression with shimmer
   */
  public playVictory(): void {
    if (!this.canPlaySfx('victory')) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const duration = idx === notes.length - 1 ? 0.7 : 0.25;
      this.playTone(freq, null, duration, 'sine', 0.4, idx * 0.12, 0.05);
    });
  }

  /**
   * 8. Defeat: somber descending tone
   */
  public playDefeat(): void {
    if (!this.canPlaySfx('defeat')) return;
    [440, 370, 311, 261.63].forEach((freq, idx) => {
      this.playTone(freq, null, 0.2, 'sawtooth', 0.2, idx * 0.14, 0.02);
    });
  }

  // ==========================================
  // BACKGROUND MUSIC (LOOPING PROCEDURAL BGM)
  // ==========================================

  public startMusic(): void {
    this.isMusicPlaying = true;
    if (!this.ctx || !this.musicGain) return;

    if (this.ctx.state === 'running' && !this.musicIntervalId) {
      this.scheduleMusicLoop();
    }
  }

  public stopMusic(): void {
    this.isMusicPlaying = false;
    if (this.musicIntervalId) {
      clearInterval(this.musicIntervalId);
      this.musicIntervalId = null;
    }
  }

  /**
   * Generates a mellow, relaxing arcade puzzle loop (C Major pentatonic arpeggio at 108 BPM).
   */
  private scheduleMusicLoop(): void {
    if (this.musicIntervalId) return;

    // Pattern: 8 measures of 4 beats
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25]; // C4, D4, E4, G4, A4, C5
    const melody = [
      0, 2, 3, 2, 4, 3, 2, 0,
      1, 3, 4, 3, 5, 4, 3, 1,
      0, 2, 4, 5, 4, 2, 3, 1,
      0, 3, 2, 0, 1, 2, 0, 0,
    ];

    let step = 0;
    const stepDurationSec = 0.27; // ~110 BPM eighth notes

    const tickMeasure = () => {
      if (!this.isMusicPlaying || !this.ctx || !this.musicGain || this.isMuted) return;

      try {
        const now = this.ctx.currentTime;
        const noteIdx = melody[step % melody.length];
        const freq = scale[noteIdx];

        // Soft sine lead
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);

        gain.gain.setValueAtTime(0.12 * this.musicVolume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + stepDurationSec * 0.9);

        osc.connect(gain);
        gain.connect(this.musicGain);

        osc.start(now);
        osc.stop(now + stepDurationSec);

        // Gentle sub bass on downbeats (every 4 steps)
        if (step % 4 === 0) {
          const bassOsc = this.ctx.createOscillator();
          const bassGain = this.ctx.createGain();
          const bassFreq = noteIdx < 3 ? 130.81 : 98.0; // C3 or G2

          bassOsc.type = 'triangle';
          bassOsc.frequency.setValueAtTime(bassFreq, now);

          bassGain.gain.setValueAtTime(0.15 * this.musicVolume, now);
          bassGain.gain.exponentialRampToValueAtTime(0.001, now + stepDurationSec * 1.8);

          bassOsc.connect(bassGain);
          bassGain.connect(this.musicGain);

          bassOsc.start(now);
          bassOsc.stop(now + stepDurationSec * 1.9);
        }

        step++;
      } catch {}
    };

    // Run first step immediately
    tickMeasure();
    this.musicIntervalId = window.setInterval(tickMeasure, stepDurationSec * 1000);
  }
}
