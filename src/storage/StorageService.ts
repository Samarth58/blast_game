/**
 * Persistent Storage Service for player progression, level stars, high scores, and settings.
 * Resilient against private-browsing restrictions, corrupted storage, and SSR/Node test environments.
 */

export interface LevelProgress {
  completed: boolean;
  stars: number; // 0, 1, 2, or 3
  bestScore: number;
}

export interface AudioSettings {
  muted: boolean;
  musicVolume: number; // 0.0 to 1.0
  sfxVolume: number;   // 0.0 to 1.0
}

export type BoosterType = 'hammer' | 'magnet' | 'shuffle' | 'wand';

export interface BoosterInventory {
  hammer: number;
  magnet: number;
  shuffle: number;
  wand?: number;
}

export const MAX_HEARTS = 5;
export const HEART_REGEN_INTERVAL_MS = 30 * 60 * 1000;

export interface PlayerProgressionData {
  highestUnlockedLevel: number;
  levelProgress: Record<number, LevelProgress>;
  audio: AudioSettings;
  coins: number;
  boosters: BoosterInventory;
  hearts?: number;
  lastHeartRegenAt?: number;
}

export interface StorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const LEVEL_COMPLETION_COINS = 50;

export interface LevelRecordResult {
  isNewHigh: boolean;
  newlyUnlocked: boolean;
  stars: number;
  coinsAwarded: number;
}

const STORAGE_KEY = 'blast_game_progression_v1';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export class StorageService {
  private static sharedInMemoryFallback: PlayerProgressionData | null = null;
  private backend: StorageBackend | null = null;

  constructor(customBackend?: StorageBackend) {
    if (customBackend) {
      this.backend = customBackend;
    } else {
      this.backend = this.resolveBackend();
    }
  }

  private resolveBackend(): StorageBackend | null {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const testKey = '__storage_test__';
        window.localStorage.setItem(testKey, testKey);
        window.localStorage.removeItem(testKey);
        return window.localStorage;
      }
      return null;
    } catch {
      return null;
    }
  }

  public getDefaultProgression(): PlayerProgressionData {
    return {
      highestUnlockedLevel: 1,
      levelProgress: {},
      audio: {
        muted: false,
        musicVolume: 0.7,
        sfxVolume: 0.8,
      },
      coins: 0,
      boosters: {
        hammer: 0,
        magnet: 0,
        shuffle: 0,
      },
      hearts: MAX_HEARTS,
    };
  }

  private getFallback(): PlayerProgressionData {
    if (!StorageService.sharedInMemoryFallback) {
      StorageService.sharedInMemoryFallback = this.getDefaultProgression();
    }
    return JSON.parse(JSON.stringify(StorageService.sharedInMemoryFallback));
  }

  /**
   * Safely loads progression data with schema validation and fallback defaults.
   */
  public loadProgression(): PlayerProgressionData {
    if (!this.backend) {
      return this.getFallback();
    }

    try {
      const raw = this.backend.getItem(STORAGE_KEY);
      if (!raw) {
        return this.getFallback();
      }

      const parsed: unknown = JSON.parse(raw);
      if (!isRecord(parsed)) {
        return this.getDefaultProgression();
      }

      const rawAudio = isRecord(parsed.audio) ? parsed.audio : undefined;

      const rawCoins = parsed.coins;
      const validCoins =
        typeof rawCoins === 'number' && Number.isFinite(rawCoins) && rawCoins >= 0
          ? Math.floor(rawCoins)
          : 0;

      const rawBoosters = isRecord(parsed.boosters) ? parsed.boosters : undefined;
      const validBoosters: BoosterInventory = {
        hammer:
          typeof rawBoosters?.hammer === 'number' &&
          Number.isFinite(rawBoosters.hammer) &&
          rawBoosters.hammer >= 0
            ? Math.floor(rawBoosters.hammer)
            : 0,
        magnet:
          typeof rawBoosters?.magnet === 'number' &&
          Number.isFinite(rawBoosters.magnet) &&
          rawBoosters.magnet >= 0
            ? Math.floor(rawBoosters.magnet)
            : 0,
        shuffle:
          typeof rawBoosters?.shuffle === 'number' &&
          Number.isFinite(rawBoosters.shuffle) &&
          rawBoosters.shuffle >= 0
            ? Math.floor(rawBoosters.shuffle)
            : 0,
      };
      if (
        typeof rawBoosters?.wand === 'number' &&
        Number.isFinite(rawBoosters.wand) &&
        rawBoosters.wand > 0
      ) {
        validBoosters.wand = Math.floor(rawBoosters.wand);
      }

      const rawHearts = parsed.hearts;
      const validHearts =
        typeof rawHearts === 'number' && Number.isFinite(rawHearts) && rawHearts >= 0
          ? Math.min(MAX_HEARTS, Math.floor(rawHearts))
          : MAX_HEARTS;

      const validated: PlayerProgressionData = {
        highestUnlockedLevel:
          typeof parsed.highestUnlockedLevel === 'number' &&
          parsed.highestUnlockedLevel >= 1 &&
          parsed.highestUnlockedLevel <= 22
            ? Math.floor(parsed.highestUnlockedLevel)
            : 1,
        levelProgress: {},
        audio: {
          muted: Boolean(rawAudio?.muted),
          musicVolume:
            typeof rawAudio?.musicVolume === 'number' && !isNaN(rawAudio.musicVolume)
              ? Math.max(0, Math.min(1, rawAudio.musicVolume))
              : 0.7,
          sfxVolume:
            typeof rawAudio?.sfxVolume === 'number' && !isNaN(rawAudio.sfxVolume)
              ? Math.max(0, Math.min(1, rawAudio.sfxVolume))
              : 0.8,
        },
        coins: validCoins,
        boosters: validBoosters,
        hearts: validHearts,
        ...(typeof parsed.lastHeartRegenAt === 'number' &&
        Number.isFinite(parsed.lastHeartRegenAt) &&
        parsed.lastHeartRegenAt >= 0
          ? { lastHeartRegenAt: parsed.lastHeartRegenAt }
          : {}),
      };

      if (parsed.levelProgress && typeof parsed.levelProgress === 'object') {
        for (const [key, val] of Object.entries(parsed.levelProgress)) {
          const lvl = parseInt(key, 10);
          if (isNaN(lvl) || lvl < 1 || lvl > 22) continue;
          if (!val || typeof val !== 'object') continue;

          const progress = val as Partial<LevelProgress>;
          validated.levelProgress[lvl] = {
            completed: Boolean(progress?.completed),
            stars: Math.max(0, Math.min(3, Math.floor(progress?.stars ?? 0))),
            bestScore: Math.max(0, Math.floor(progress?.bestScore ?? 0)),
          };
        }
      }

      return validated;
    } catch {
      return this.getDefaultProgression();
    }
  }

  /**
   * Persists progression data.
   */
  public saveProgression(data: PlayerProgressionData): void {
    StorageService.sharedInMemoryFallback = JSON.parse(JSON.stringify(data));

    if (!this.backend) {
      return;
    }

    try {
      this.backend.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Storage quota exceeded or disabled; fallback remains in memory
    }
  }

  /**
   * Records a level completion, updating stars, best score, unlocking subsequent levels,
   * and awarding coins on the first successful completion.
   */
  public recordLevelResult(
    levelId: number,
    score: number,
    stars: number
  ): LevelRecordResult {
    const data = this.loadProgression();
    const existing = data.levelProgress[levelId] || { completed: false, stars: 0, bestScore: 0 };

    const isNewHigh = score > existing.bestScore;
    const finalStars = Math.max(existing.stars, Math.min(3, Math.max(1, stars)));
    const finalScore = Math.max(existing.bestScore, score);

    const coinsAwarded = !existing.completed ? LEVEL_COMPLETION_COINS : 0;
    data.coins += coinsAwarded;

    data.levelProgress[levelId] = {
      completed: true,
      stars: finalStars,
      bestScore: finalScore,
    };

    let newlyUnlocked = false;
    const nextLevel = levelId + 1;
    if (nextLevel > data.highestUnlockedLevel && nextLevel <= 22) {
      data.highestUnlockedLevel = nextLevel;
      newlyUnlocked = true;
    }

    // Grant 1 starter charge when a booster milestone is first unlocked
    if (!existing.completed) {
      if (nextLevel === 3) {
        data.boosters.magnet += 1;
      } else if (nextLevel === 5) {
        data.boosters.hammer += 1;
      } else if (nextLevel === 7) {
        data.boosters.wand = (data.boosters.wand ?? 0) + 1;
      }
    }

    this.saveProgression(data);
    return { isNewHigh, newlyUnlocked, stars: finalStars, coinsAwarded };
  }

  public isLevelUnlocked(levelId: number): boolean {
    const data = this.loadProgression();
    return levelId <= data.highestUnlockedLevel;
  }

  public getLevelProgress(levelId: number): LevelProgress | undefined {
    const data = this.loadProgression();
    return data.levelProgress[levelId];
  }

  public getAudioSettings(): AudioSettings {
    const data = this.loadProgression();
    return { ...data.audio };
  }

  public setAudioSettings(settings: Partial<AudioSettings>): void {
    const data = this.loadProgression();
    if (typeof settings.muted === 'boolean') data.audio.muted = settings.muted;
    if (typeof settings.musicVolume === 'number') {
      data.audio.musicVolume = Math.max(0, Math.min(1, settings.musicVolume));
    }
    if (typeof settings.sfxVolume === 'number') {
      data.audio.sfxVolume = Math.max(0, Math.min(1, settings.sfxVolume));
    }
    this.saveProgression(data);
  }

  public resetProgression(): void {
    StorageService.sharedInMemoryFallback = null;
    if (this.backend) {
      try {
        this.backend.removeItem(STORAGE_KEY);
      } catch {}
    }
  }

  // --- Backward-Compatible Economy & Booster Inventory API ---

  public getCoins(): number {
    return this.loadProgression().coins;
  }

  public addCoins(amount: number): number {
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
      return this.getCoins();
    }
    const cleanAmount = Math.floor(amount);
    const data = this.loadProgression();
    data.coins += cleanAmount;
    this.saveProgression(data);
    return data.coins;
  }

  public spendCoins(amount: number): boolean {
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
      return false;
    }
    const cleanAmount = Math.floor(amount);
    const data = this.loadProgression();
    if (data.coins < cleanAmount) {
      return false;
    }
    data.coins -= cleanAmount;
    this.saveProgression(data);
    return true;
  }

  public getBoosterCount(type: BoosterType): number {
    if (type !== 'hammer' && type !== 'magnet' && type !== 'shuffle' && type !== 'wand') {
      return 0;
    }
    return this.loadProgression().boosters[type] ?? 0;
  }

  public getBoosterInventory(): BoosterInventory {
    const data = this.loadProgression();
    return { ...data.boosters };
  }

  public addBooster(type: BoosterType, count = 1): number {
    if (type !== 'hammer' && type !== 'magnet' && type !== 'shuffle' && type !== 'wand') {
      return 0;
    }
    if (typeof count !== 'number' || !Number.isFinite(count) || count <= 0) {
      return this.getBoosterCount(type);
    }
    const cleanCount = Math.floor(count);
    const data = this.loadProgression();
    data.boosters[type] = (data.boosters[type] ?? 0) + cleanCount;
    this.saveProgression(data);
    return data.boosters[type]!;
  }

  public consumeBooster(type: BoosterType): boolean {
    if (type !== 'hammer' && type !== 'magnet' && type !== 'shuffle' && type !== 'wand') {
      return false;
    }
    const data = this.loadProgression();
    const current = data.boosters[type] ?? 0;
    if (current <= 0) {
      return false;
    }
    data.boosters[type] = current - 1;
    this.saveProgression(data);
    return true;
  }

  // --- Hearts System ---

  private applyHeartRegeneration(data: ReturnType<StorageService['loadProgression']>, now = Date.now()): number {
    let hearts = Math.max(0, Math.min(MAX_HEARTS, data.hearts ?? MAX_HEARTS));
    if (hearts >= MAX_HEARTS) {
      if (data.lastHeartRegenAt !== undefined) {
        delete data.lastHeartRegenAt;
        this.saveProgression(data);
      }
      return hearts;
    }

    const lastRegen = data.lastHeartRegenAt;
    if (typeof lastRegen !== 'number' || !Number.isFinite(lastRegen) || lastRegen > now) {
      data.lastHeartRegenAt = now;
      this.saveProgression(data);
      return hearts;
    }

    const elapsed = now - lastRegen;
    const gained = Math.floor(elapsed / HEART_REGEN_INTERVAL_MS);
    if (gained > 0) {
      hearts = Math.min(MAX_HEARTS, hearts + gained);
      data.hearts = hearts;
      if (hearts >= MAX_HEARTS) {
        delete data.lastHeartRegenAt;
      } else {
        data.lastHeartRegenAt = lastRegen + gained * HEART_REGEN_INTERVAL_MS;
      }
      this.saveProgression(data);
    }
    return hearts;
  }

  public getHearts(now = Date.now()): number {
    const data = this.loadProgression();
    return this.applyHeartRegeneration(data, now);
  }

  public getNextHeartRegenMs(now = Date.now()): number {
    const data = this.loadProgression();
    const hearts = this.applyHeartRegeneration(data, now);
    if (hearts >= MAX_HEARTS) {
      return 0;
    }
    const lastRegen = data.lastHeartRegenAt ?? now;
    const elapsed = Math.max(0, now - lastRegen);
    const remainder = elapsed % HEART_REGEN_INTERVAL_MS;
    return remainder === 0 ? HEART_REGEN_INTERVAL_MS : HEART_REGEN_INTERVAL_MS - remainder;
  }

  public getHeartRegenState(now = Date.now()): { hearts: number; maxHearts: number; nextRegenMs: number } {
    const data = this.loadProgression();
    const hearts = this.applyHeartRegeneration(data, now);
    if (hearts >= MAX_HEARTS) {
      return { hearts, maxHearts: MAX_HEARTS, nextRegenMs: 0 };
    }
    const lastRegen = data.lastHeartRegenAt ?? now;
    const elapsed = Math.max(0, now - lastRegen);
    const remainder = elapsed % HEART_REGEN_INTERVAL_MS;
    const nextRegenMs = remainder === 0 ? HEART_REGEN_INTERVAL_MS : HEART_REGEN_INTERVAL_MS - remainder;
    return { hearts, maxHearts: MAX_HEARTS, nextRegenMs };
  }

  public hasHearts(now = Date.now()): boolean {
    return this.getHearts(now) > 0;
  }

  public deductHeart(now = Date.now()): number {
    const data = this.loadProgression();
    const current = this.applyHeartRegeneration(data, now);
    const next = Math.max(0, current - 1);
    data.hearts = next;
    if (next < MAX_HEARTS && typeof data.lastHeartRegenAt !== 'number') {
      data.lastHeartRegenAt = now;
    }
    this.saveProgression(data);
    return next;
  }

  public refillHearts(amount = MAX_HEARTS): number {
    const data = this.loadProgression();
    data.hearts = Math.max(0, Math.min(MAX_HEARTS, Math.floor(amount)));
    if (data.hearts >= MAX_HEARTS) {
      delete data.lastHeartRegenAt;
    } else if (typeof data.lastHeartRegenAt !== 'number') {
      data.lastHeartRegenAt = Date.now();
    }
    this.saveProgression(data);
    return data.hearts;
  }
}
