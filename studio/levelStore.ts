import type { LevelData } from '../src/core/types';
import { getLevelById, type LevelConfig } from '../src/levels/levelData';
import { validateLevelData, type LevelValidationResult } from './levelValidator';

export type StudioLevel = (LevelData | LevelConfig) & Record<string, unknown>;

export interface ImportLevelResult {
  level: StudioLevel | null;
  validation: LevelValidationResult;
  parseError?: string;
}

export interface ExportLevelResult {
  json: string | null;
  validation: LevelValidationResult;
}

export function cloneLevel<T extends LevelData>(level: T): T {
  return structuredClone(level);
}

export function cloneBuiltInLevel(levelId: number): StudioLevel {
  const found = getLevelById(levelId);
  if (!found) {
    throw new Error(`Built-in level ${levelId} not found.`);
  }
  return cloneLevel(found) as StudioLevel;
}

export function importLevelJson(jsonText: string): ImportLevelResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return {
      level: null,
      validation: {
        valid: false,
        errors: [{ code: 'INVALID_JSON', message: err instanceof Error ? err.message : 'Invalid JSON syntax.' }],
        warnings: [],
      },
      parseError: err instanceof Error ? err.message : 'Invalid JSON syntax.',
    };
  }

  const validation = validateLevelData(parsed);
  if (!validation.valid) {
    return { level: null, validation };
  }

  return {
    level: cloneLevel(parsed as StudioLevel),
    validation,
  };
}

export function exportLevelJson(level: StudioLevel, pretty = true): ExportLevelResult {
  const validation = validateLevelData(level);
  if (!validation.valid) {
    return { json: null, validation };
  }

  return {
    json: JSON.stringify(level, null, pretty ? 2 : 0),
    validation,
  };
}
