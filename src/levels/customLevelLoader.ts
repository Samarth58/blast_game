import type { LevelData } from '../core/types';
import type { LevelConfig } from './levelData';
import { validateLevelData } from '../../studio/levelValidator';

export interface CustomLevelLoadResult {
  levels: LevelConfig[];
  errors: string[];
}

export interface ParsedCustomLevelResult {
  level: LevelConfig | null;
  errors: string[];
  warnings: string[];
}

export function toRuntimeLevelConfig(data: LevelData & Partial<LevelConfig>): LevelConfig {
  return {
    ...data,
    stage: data.stage === 2 ? 2 : 1,
    objective: typeof data.objective === 'string' && data.objective.trim().length > 0
      ? data.objective
      : 'Clear all cubes',
    targetScoreTwoStars: typeof data.targetScoreTwoStars === 'number' && data.targetScoreTwoStars > 0
      ? data.targetScoreTwoStars
      : 15000,
    targetScoreThreeStars: typeof data.targetScoreThreeStars === 'number' && data.targetScoreThreeStars > 0
      ? data.targetScoreThreeStars
      : 30000,
  };
}

export function parseAndValidateCustomLevel(jsonText: string, sourceName = 'custom-level'): ParsedCustomLevelResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return {
      level: null,
      errors: [`${sourceName}: Invalid JSON (${err instanceof Error ? err.message : 'parse error'}).`],
      warnings: [],
    };
  }

  const validation = validateLevelData(parsed);
  const warnings = validation.warnings.map((w) => `${sourceName}: [${w.code}] ${w.message}`);
  if (!validation.valid) {
    return {
      level: null,
      errors: validation.errors.map((e) => `${sourceName}: [${e.code}] ${e.message}`),
      warnings,
    };
  }

  return {
    level: toRuntimeLevelConfig(parsed as LevelData & Partial<LevelConfig>),
    errors: [],
    warnings,
  };
}

export async function loadCustomLevels(
  baseUrl = './levels/',
  fetchFn: typeof fetch = fetch
): Promise<CustomLevelLoadResult> {
  const levels: LevelConfig[] = [];
  const errors: string[] = [];
  const seenIds = new Set<number>();

  let manifest: unknown;
  try {
    const res = await fetchFn(`${baseUrl}index.json`);
    if (!res.ok) {
      return { levels: [], errors: [`Failed to load ${baseUrl}index.json (HTTP ${res.status}).`] };
    }
    manifest = await res.json();
  } catch (err) {
    return {
      levels: [],
      errors: [`Failed to load ${baseUrl}index.json: ${err instanceof Error ? err.message : String(err)}`],
    };
  }

  if (!Array.isArray(manifest)) {
    return { levels: [], errors: [`${baseUrl}index.json must be a JSON array of filenames.`] };
  }

  for (const entry of manifest) {
    if (typeof entry !== 'string' || entry.trim().length === 0) {
      errors.push(`Invalid manifest entry: ${String(entry)}`);
      continue;
    }

    try {
      const fileRes = await fetchFn(`${baseUrl}${entry}`);
      if (!fileRes.ok) {
        errors.push(`${entry}: HTTP ${fileRes.status}`);
        continue;
      }
      const text = await fileRes.text();
      const parsed = parseAndValidateCustomLevel(text, entry);
      if (!parsed.level) {
        errors.push(...parsed.errors);
        continue;
      }
      if (seenIds.has(parsed.level.id)) {
        errors.push(`${entry}: Duplicate custom level id ${parsed.level.id}.`);
        continue;
      }
      seenIds.add(parsed.level.id);
      levels.push(parsed.level);
    } catch (err) {
      errors.push(`${entry}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return { levels, errors };
}
