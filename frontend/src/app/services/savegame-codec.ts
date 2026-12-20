import { SavegameRun, SavegameState } from '../models/savegame.types';
import { WorldProgressV2 } from '../models/world-progress.types';

const MAX_BYTES = 262144;

function check(valid: boolean): asserts valid {
  if (!valid) throw new Error('Unbekanntes oder beschädigtes Spielstandformat.');
}

function record(value: unknown, fields?: string[]): Record<string, unknown> {
  check(value !== null && typeof value === 'object' && !Array.isArray(value));
  if (fields) check(Object.keys(value).every((key) => fields.includes(key)));
  return value as Record<string, unknown>;
}

function dictionary<T>(value: unknown, read: (entry: unknown) => T): Record<string, T> {
  return Object.fromEntries(Object.entries(record(value)).map(([id, entry]) => [id, read(entry)]));
}

function id(value: unknown): string {
  check(typeof value === 'string' && value.trim().length > 0);
  return value;
}

function count(value: unknown): number {
  check(typeof value === 'number' && Number.isSafeInteger(value) && value >= 0);
  return value;
}

function ids(value: unknown = []): string[] {
  check(Array.isArray(value));
  return [...new Set(value.map(id))];
}

function readRun(value: unknown): SavegameRun | null {
  if (value === null) return null;
  const run = record(value, [
    'episodeId',
    'eventIndex',
    'scoredCount',
    'correctFirstTryCount',
    'seed',
  ]);
  return {
    episodeId: id(run['episodeId']),
    eventIndex: count(run['eventIndex']),
    scoredCount: count(run['scoredCount']),
    correctFirstTryCount: count(run['correctFirstTryCount']),
    ...(run['seed'] === undefined ? {} : { seed: count(run['seed']) }),
  };
}

function readWorld(value: unknown, legacy: boolean): WorldProgressV2 {
  const world = record(legacy && value === undefined ? { version: 1 } : value, [
    'version',
    'releaseId',
    'base',
    'resources',
    'items',
    'production',
    'blueprints',
    'medals',
    'completedMissions',
    'receipts',
    'unlockedAreas',
    'unlockedMissions',
  ]);
  check(world['version'] === (legacy ? 1 : 2));
  const { releaseId, base = {}, production = {}, resources = {}, items = {} } = world;
  const { buildings = [] } = record(base, ['buildings']);
  check(Array.isArray(buildings));
  const instances = buildings.map((entry: unknown) => {
    const b = record(entry, ['id', 'buildingId', 'level', 'x', 'y']);
    return {
      id: id(b['id']),
      buildingId: id(b['buildingId']),
      level: count(b['level']),
      x: count(b['x']),
      y: count(b['y']),
    };
  });
  check(new Set(instances.map((building) => building.id)).size === instances.length);
  return {
    version: 2,
    releaseId: releaseId == null ? null : id(releaseId),
    base: { buildings: instances },
    resources: dictionary(resources, count),
    items: dictionary(items, count),
    production: dictionary(production, (entry) => {
      const p = record(entry, ['lastSettledAtMs', 'remainderMs', 'ready']);
      return {
        lastSettledAtMs: count(p['lastSettledAtMs']),
        remainderMs: count(p['remainderMs']),
        ready: count(p['ready']),
      };
    }),
    blueprints: ids(world['blueprints']),
    medals: ids(world['medals']),
    completedMissions: ids(world['completedMissions']),
    receipts: ids(world['receipts']),
    unlockedAreas: ids(world['unlockedAreas']),
    unlockedMissions: ids(world['unlockedMissions']),
  };
}

/** Nur im Speicher normalisieren. Unbekannte Felder dürfen beim nächsten PUT nicht verschwinden. */
export function decodeState(value: unknown): SavegameState {
  const state = record(value, [
    'version',
    'worldProgress',
    'progress',
    'run',
    'settings',
    'attempts',
    'recentVariants',
    'revealedTiles',
  ]);
  const { version, attempts = {}, recentVariants = {}, revealedTiles = {} } = state;
  check(version === 2 || version === 3);
  const worldProgress = readWorld(state['worldProgress'], version === 2);
  const run = readRun(state['run']);
  check(version === 2 || run === null || worldProgress.releaseId !== null);
  const { difficultyLevel } = record(state['settings'], ['difficultyLevel']);
  return {
    version: 3,
    worldProgress,
    progress: dictionary(state['progress'], (entry) => {
      const episode = record(entry, ['stars', 'completedAt']);
      return { stars: count(episode['stars']), completedAt: id(episode['completedAt']) };
    }),
    run,
    settings: { difficultyLevel: difficultyLevel === null ? null : id(difficultyLevel) },
    attempts: dictionary(attempts, count),
    // Bei Wiederholungen zählt die letzte Verwendung für die Reihenfolge.
    recentVariants: dictionary(recentVariants, (list) => {
      check(Array.isArray(list));
      return ids([...list].reverse()).reverse();
    }),
    revealedTiles: dictionary(revealedTiles, ids),
  };
}

export function encodeState(state: SavegameState): SavegameState {
  const normalized = decodeState(state);
  // PHP maskiert diese beiden Zeichen auch mit JSON_UNESCAPED_UNICODE.
  const json = JSON.stringify(normalized)
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  if (new TextEncoder().encode(json).length > MAX_BYTES) {
    throw new Error('Der Spielstand ist zu groß (höchstens 256 KiB).');
  }
  return normalized;
}
