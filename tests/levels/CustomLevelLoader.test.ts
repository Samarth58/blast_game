import { describe, expect, it } from 'vitest';
import { GameController } from '../../src/core/GameController';
import { loadCustomLevels, parseAndValidateCustomLevel } from '../../src/levels/customLevelLoader';
import { PLAYABLE_LEVELS } from '../../src/levels/levelData';
import level21Data from '../../public/levels/level_21.json';
import indexData from '../../public/levels/index.json';

describe('CustomLevelLoader (M3 Studio Integration)', () => {
  it('keeps built-in Levels 1-20 unchanged and appends Levels 21 and 22', () => {
    expect(PLAYABLE_LEVELS).toHaveLength(22);
    expect(PLAYABLE_LEVELS[0].id).toBe(1);
    expect(PLAYABLE_LEVELS[19].id).toBe(20);
    expect(PLAYABLE_LEVELS[20].id).toBe(21);
    expect(PLAYABLE_LEVELS[21].id).toBe(22);
  });

  it('loads public/levels/level_21.json and plays it in GameController', async () => {
    const indexJson = JSON.stringify(indexData);
    const level21Json = JSON.stringify(level21Data);

    const mockFetch = (async (url: string | URL | Request) => {
      const u = String(url);
      if (u.endsWith('index.json')) {
        return new Response(indexJson, { status: 200 });
      }
      if (u.endsWith('level_21.json')) {
        return new Response(level21Json, { status: 200 });
      }
      return new Response('Not found', { status: 404 });
    }) as typeof fetch;

    const result = await loadCustomLevels('./levels/', mockFetch);
    expect(result.errors).toHaveLength(0);
    expect(result.levels).toHaveLength(1);

    const lvl = result.levels[0];
    expect(lvl.id).toBe(21);
    expect(lvl.board.columns).toBe(8);
    expect(lvl.board.rows).toBe(8);
    expect(lvl.board.cubes).toHaveLength(52);
    expect(lvl.queue.columns).toHaveLength(4);

    // Play in real GameController: dispatch shooter and advance ticks
    const controller = new GameController(lvl);
    expect(controller.getStatus()).toBe('PLAYING');
    expect(controller.dispatchShooter(0).success).toBe(true);
    expect(controller.getStatus()).toBe('PLAYING');

    for (let i = 0; i < 60; i++) {
      controller.tick();
    }
    expect(controller.getStatus()).toBe('PLAYING');
  });

  it('rejects malformed JSON and missing fields safely', () => {
    const badJson = parseAndValidateCustomLevel('{ not valid json', 'bad.json');
    expect(badJson.level).toBeNull();
    expect(badJson.errors[0]).toContain('Invalid JSON');

    const missingFields = parseAndValidateCustomLevel('{"id": 99}', 'incomplete.json');
    expect(missingFields.level).toBeNull();
    expect(missingFields.errors.length).toBeGreaterThan(0);
  });

  it('handles missing files and duplicate IDs in manifest safely', async () => {
    const level21Json = JSON.stringify(level21Data);
    const mockFetch = (async (url: string | URL | Request) => {
      const u = String(url);
      if (u.endsWith('index.json')) {
        return new Response(JSON.stringify(['level_21.json', 'missing.json', 'level_21.json']), { status: 200 });
      }
      if (u.endsWith('level_21.json')) {
        return new Response(level21Json, { status: 200 });
      }
      return new Response('Not found', { status: 404 });
    }) as typeof fetch;

    const result = await loadCustomLevels('./levels/', mockFetch);
    expect(result.levels).toHaveLength(1);
    expect(result.errors).toHaveLength(2);
    expect(result.errors[0]).toContain('HTTP 404');
    expect(result.errors[1]).toContain('Duplicate custom level id 21');
  });
});
