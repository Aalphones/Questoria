import type {
  DataPool,
  DataPoolEntry,
  DataValue,
  DrawSource,
  DrawState,
  GenerateConfig,
  MetadataRule,
  MissionData,
} from '../models/dynamic-data.types';
import { DataError, selectField } from './data-context';
import { filterEntries, type Adaptation } from './learning-adapt';
import { deriveEventSeed, seededRandom, shuffle } from './variation';

function invalid(path: string): never {
  throw new DataError(
    'invalid_value',
    '/config/sources/' + path,
    'Quelle, Filter, Anzahl oder Zurücklegen prüfen.',
  );
}

function matches(entry: DataPoolEntry, rule: MetadataRule): boolean {
  const actual = entry.metadata?.[rule.key];
  const expected = rule.value;
  if (typeof actual !== typeof expected) return false;
  if (rule.op === 'eq') return actual === expected;
  if (rule.op === 'ne') return actual !== expected;
  if (typeof actual !== 'number' || typeof expected !== 'number') return false;
  switch (rule.op) {
    case 'lt':
      return actual < expected;
    case 'le':
      return actual <= expected;
    case 'gt':
      return actual > expected;
    case 'ge':
      return actual >= expected;
  }
}

function eligible(entry: DataPoolEntry, source: DrawSource): boolean {
  const tags = entry.tags ?? [];
  return (
    !source.exclude_ids?.includes(entry.id) &&
    !source.exclude_tags?.some((tag) => tags.includes(tag)) &&
    (!source.ids || source.ids.includes(entry.id)) &&
    (!source.tags || source.tags.every((tag) => tags.includes(tag))) &&
    (!source.all || source.all.every((rule) => matches(entry, rule))) &&
    (!source.any || source.any.some((rule) => matches(entry, rule)))
  );
}

interface Position {
  pool: string;
  key: string;
  entries: readonly DataPoolEntry[];
}

/** Eine vollständige Zuordnung für die Restplätze suchen. Über abwechselnd freie und
 * belegte Kanten finden wir dann alle IDs, die sich für den aktuellen Platz freimachen lassen. */
function neededIds(rows: string[][], position: number): Set<string> {
  const owner = new Map<string, number>();
  function assign(row: number, seen: Set<string>): boolean {
    const free = rows[row].find((id) => !owner.has(id));
    if (free !== undefined) {
      owner.set(free, row);
      return true;
    }
    for (const id of rows[row]) {
      if (seen.has(id)) continue;
      seen.add(id);
      const other = owner.get(id);
      if (other === undefined || assign(other, seen)) {
        owner.set(id, row);
        return true;
      }
    }
    return false;
  }
  for (let i = 0; i < rows.length; i++) {
    if (!assign(i, new Set())) invalid(String(position));
  }
  const required = new Set(owner.keys());
  // Ein belegter Platz mit freier Alternative gibt seine bisherige ID frei.
  let changed = true;
  while (changed) {
    changed = false;
    for (const [id, row] of owner) {
      if (required.has(id) && rows[row].some((candidate) => !required.has(candidate))) {
        required.delete(id);
        changed = true;
      }
    }
  }
  return required;
}

function weighted(entries: readonly DataPoolEntry[], random: () => number): DataPoolEntry {
  const scale = Math.max(...entries.map((entry) => entry.weight ?? 1));
  const weights = entries.map((entry) => (entry.weight ?? 1) / scale);
  let target = random() * weights.reduce((sum, weight) => sum + weight, 0);
  for (const [i, weight] of weights.entries()) {
    target -= weight;
    if (target < 0) return entries[i];
  }
  return entries[entries.length - 1];
}

function positions(config: GenerateConfig, pools: readonly DataPool[], step: number): Position[] {
  const { count, sources } = config;
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > 500 ||
    (sources.length !== 1 && sources.length !== count)
  )
    invalid('count');
  const keys = new Map<string, number>();
  const sourcesByPosition = sources.map((source, i) => {
    const entries = pools.find((pool) => pool.id === source.pool)?.entries;
    if (
      !entries?.length ||
      source.all?.length === 0 ||
      source.any?.length === 0 ||
      entries.some(({ weight = 1 }) => !Number.isFinite(weight) || weight <= 0)
    )
      invalid(String(i));
    const selected = entries.filter((entry) => eligible(entry, source));
    if (!selected.length) invalid(String(i));
    const signature = JSON.stringify([source.pool, selected.map((entry) => entry.id)]);
    if (!keys.has(signature)) keys.set(signature, i);
    return { pool: source.pool, key: step + ':' + keys.get(signature), entries: selected };
  });
  return Array.from({ length: count }, (_, i) => sourcesByPosition[i] ?? sourcesByPosition[0]);
}

function requiredLater(
  rest: Position[],
  current: Position,
  used: Set<string>,
  draws: Record<string, DrawState>,
  config: GenerateConfig,
  position: number,
  adaptive: boolean,
): Set<string> {
  const later = rest.filter((next) => next.pool === current.pool);
  if (!later.length) return new Set();
  if (later.every((next) => next.key === current.key)) {
    const available = current.entries.filter((entry) => !used.has(entry.id));
    if (available.length <= later.length) invalid(String(position));
    return new Set();
  }
  const seen = new Map<string, number>([[current.key, 1]]);
  const rows = later.map(({ key, entries }) => {
    const index = seen.get(key) ?? 0;
    seen.set(key, index + 1);
    const state = draws[key];
    const ids =
      config.mode === 'shuffle' && !(adaptive && entries.some(entry => entry.learning_objective)) &&
        index < (state?.remaining.length ?? 0)
        ? state.remaining
        : entries.map((entry) => entry.id);
    return ids.filter(
      (id) => !used.has(id) && !(index === 0 && config.avoid_previous && id === state?.previous),
    );
  });
  // Eine Zeile mit mehr Optionen als Restplätzen findet auch nach der Ziehung immer Platz.
  return neededIds(
    rows.filter((row) => row.length <= rows.length),
    position,
  );
}

export function draw(
  config: GenerateConfig,
  pools: readonly DataPool[],
  data: MissionData,
  seed: number,
  step: number,
  round: number,
  adaptation?: Adaptation,
) {
  const draws = { ...data.draws };
  const picked: string[] = [];
  const due = new Set(data.pendingObjectives ?? adaptation?.due);
  const usedByPool = new Map<string, Set<string>>();
  const slots = positions(config, pools, step);
  const lastSlot = new Map<string, number>();
  if (due.size) {
    for (const [index, slot] of slots.entries()) {
      for (const { learning_objective: id } of slot.entries) {
        if (id && due.has(id)) lastSlot.set(id, index);
      }
    }
  }
  const values: DataValue[] = [];
  for (const [i, slot] of slots.entries()) {
    const { entries, key, pool } = slot;
    const random = seededRandom(deriveEventSeed(deriveEventSeed(seed, round), i));
    const state = draws[key];
    const used = usedByPool.get(pool) ?? new Set<string>();
    const required = config.replacement
      ? new Set<string>()
      : requiredLater(slots.slice(i + 1), slot, used, draws, config, i, !!adaptation);
    let candidates = entries.filter(
      ({ id }) =>
        !used.has(id) && !required.has(id) && !(config.avoid_previous && id === state?.previous),
    );
    if (!candidates.length) invalid(String(i));
    // Erst nach den Pflichtplätzen eingrenzen, sonst kann eine spätere Quelle leer laufen.
    if (adaptation && candidates.some(entry => entry.learning_objective)) {
      const repeats = candidates.filter(entry => entry.learning_objective && due.has(entry.learning_objective));
      // Ein Ziel ohne späteren Platz hat Vorrang vor einem, das auch später passt.
      const urgent = repeats.filter(entry => lastSlot.get(entry.learning_objective ?? '') === i);
      const preferred = urgent.length ? urgent : repeats;
      const nearest = filterEntries(preferred.length ? preferred : candidates, adaptation.stages, 1);
      candidates = [...nearest];
    }
    let chosen: DataPoolEntry | undefined;
    let remaining: readonly string[] = [];
    switch (config.mode) {
      case 'random':
        chosen = candidates[Math.floor(random() * candidates.length)];
        break;
      case 'weighted_random':
        chosen = weighted(candidates, random);
        break;
      case 'sequential': {
        const cursor = state?.cursor ?? 0;
        chosen = candidates.find((entry) => entries.indexOf(entry) >= cursor) ?? candidates[0];
        break;
      }
      case 'shuffle': {
        const adaptive = adaptation && entries.some(entry => entry.learning_objective);
        const eligibleIds = new Set(candidates.map(entry => entry.id));
        const rest = adaptive ? state?.remaining.filter(id => eligibleIds.has(id)) : state?.remaining;
        const deck = rest?.length ? rest : shuffle(
          (adaptive ? candidates : entries).map(entry => entry.id), random,
        );
        const byId = new Map(candidates.map((entry) => [entry.id, entry]));
        const id = deck.find((item) => byId.has(item));
        if (id === undefined) invalid(String(i));
        chosen = byId.get(id);
        remaining = deck.filter((item) => item !== id);
        break;
      }
    }
    if (!chosen) invalid(String(i));
    picked.push(chosen.id);
    if (chosen.learning_objective) due.delete(chosen.learning_objective);
    draws[key] = {
      cursor: (entries.indexOf(chosen) + 1) % entries.length,
      previous: chosen.id,
      remaining,
    };
    if (!config.replacement) usedByPool.set(pool, used.add(chosen.id));
    const field = config.field ?? 'value';
    const value = selectField({ ...chosen }, field, '/config/sources/' + i);
    // Ein Medienfeld bleibt typisiert, auch wenn der Pool dort nur die ID trägt.
    if (field === 'image_asset_id' && typeof value === 'string') {
      values.push({ $asset: { role: 'answer', id: value } });
    } else if (field === 'audio_asset_id' && typeof value === 'string') {
      values.push({ $asset: { role: 'voice', id: value } });
    } else {
      values.push(value);
    }
  }
  return { draws, values, picked, pendingObjectives: [...due] };
}
