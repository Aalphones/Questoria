import type { Episode, EpisodeEvent } from '../models/content.types';
import type {
  DataObject,
  DataPool,
  DataPoolEntry,
  DataValue,
  GenerateConfig,
  MissionData,
} from '../models/dynamic-data.types';
import { selectField } from './data-context';

/** Aus welchem Pool-Eintrag eine Aufgabe stammt. Feldnamen wie auf der Route. */
export interface LearningOrigin {
  readonly pool_id: string;
  readonly entry_id: string;
}

type Scope = 'round' | 'mission';

interface Search {
  readonly episode: Episode;
  readonly data: MissionData;
  readonly pools: readonly DataPool[];
  /** Schlüssel „pool/eintrag“, damit nichts doppelt steht. */
  readonly found: Map<string, LearningOrigin>;
  readonly visited: Set<string>;
}

const REFERENCE = /\$\{(round|mission)\.([A-Za-z_][A-Za-z0-9_]*)((?:\.[A-Za-z0-9_]+)*)\}/g;
const MAX_ORIGINS = 50;

/**
 * Folgt jedem `$bind` der noch nicht eingesetzten Konfiguration zurück zu dem Schritt, der den Wert
 * ausgegeben hat. Allein aus Content und gesichertem Kontext, damit ein neu geladener Lauf dieselbe
 * Herkunft liefert.
 */
export function originsOf(
  event: Pick<EpisodeEvent, 'config'>,
  episode: Episode,
  data: MissionData | undefined,
  pools: readonly DataPool[],
): readonly LearningOrigin[] {
  if (data === undefined) return [];
  const search: Search = { episode, data, pools, found: new Map(), visited: new Set() };
  follow(event.config, search);

  return [...search.found.values()].slice(0, MAX_ORIGINS);
}

function follow(value: unknown, search: Search): void {
  if (Array.isArray(value)) {
    value.forEach((item: unknown) => follow(item, search));
    return;
  }
  if (typeof value !== 'object' || value === null) return;

  const template = (value as { readonly $bind?: unknown }).$bind;
  if (typeof template !== 'string') {
    Object.values(value).forEach((item: unknown) => follow(item, search));
    return;
  }
  for (const [reference, scope, name, path] of template.matchAll(REFERENCE)) {
    if (search.visited.has(reference)) continue;
    search.visited.add(reference);
    followOutput(scope as Scope, name ?? '', path?.split('.')[1], search);
  }
}

function followOutput(
  scope: Scope,
  name: string,
  segment: string | undefined,
  search: Search,
): void {
  const producer = search.episode.events.find((event: EpisodeEvent) =>
    event.outputs?.some((output) => output.scope === scope && output.name === name),
  );

  if (producer?.type === 'compose') {
    follow((producer.config as { readonly inputs?: unknown }).inputs, search);
  } else if (producer?.type === 'generate') {
    followDraw(producer.config as GenerateConfig, search.data.context[scope][name], segment, search,
      search.data.picked?.[scope + '.' + name]);
  }
}

/** Bei alten Läufen ohne gespeicherte IDs bleibt der Wertvergleich. */
function followDraw(
  config: GenerateConfig,
  drawn: DataValue | undefined,
  segment: string | undefined,
  search: Search,
  picked?: readonly string[],
): void {
  const { sources, field = 'value' } = config;
  if (!Array.isArray(drawn) || !Array.isArray(sources)) return;

  const items = drawn as readonly DataValue[];
  const index = segment !== undefined && /^\d+$/.test(segment) ? Number(segment) : null;

  items.forEach((item: DataValue, position: number) => {
    if (index !== null && position !== index) return;
    const source = sources.length === items.length ? sources[position] : sources[0];
    const pool = search.pools.find((candidate: DataPool) => candidate.id === source?.pool);
    if (pool === undefined) return;

    for (const entry of pool.entries) {
      if (picked && picked[position] !== entry.id) continue;
      if (isSame(drawnValueOf(entry, field), item)) {
        search.found.set(`${pool.id}/${entry.id}`, { pool_id: pool.id, entry_id: entry.id });
      }
    }
  });
}

/** So, wie `draw` das Feld ablegt: Medienfelder stehen als `$asset` im Kontext. */
function drawnValueOf(entry: DataPoolEntry, field: string): DataValue | undefined {
  let value: DataValue;
  try {
    value = selectField({ ...entry } as unknown as DataObject, field, field);
  } catch {
    // Ein Eintrag ohne das gezogene Feld kann die Quelle nicht sein.
    return undefined;
  }
  if (typeof value !== 'string') return value;
  if (field === 'image_asset_id') return { $asset: { role: 'answer', id: value } };
  if (field === 'audio_asset_id') return { $asset: { role: 'voice', id: value } };

  return value;
}

function isSame(first: unknown, second: unknown): boolean {
  if (first === second) return true;
  if (typeof first !== 'object' || typeof second !== 'object' || !first || !second) return false;
  const keys = Object.keys(first);

  return (
    Array.isArray(first) === Array.isArray(second) &&
    keys.length === Object.keys(second).length &&
    keys.every((key: string) =>
      isSame((first as Record<string, unknown>)[key], (second as Record<string, unknown>)[key]),
    )
  );
}
