import type {
  DataContext,
  DataObject,
  DataOutput,
  DataType,
  DataValue,
} from '../models/dynamic-data.types';

/**
 * Laufzeitdaten einer Mission als reine Funktionen: typisierte Ausgaben ablegen und `$bind`-Felder
 * auflösen. Die Schreibweise der Referenzen entspricht `backend/src/Authoring/DataFlow.php`.
 */

export type DataErrorCode =
  | 'invalid_value'
  | 'invalid_reference'
  | 'undefined_value'
  | 'type_mismatch'
  | 'duplicate_output'
  | 'context_limit';

export class DataError extends Error {
  constructor(
    readonly code: DataErrorCode,
    readonly path: string,
    hint: string,
  ) {
    super(`${code} (${path}): ${hint}`);
    this.name = 'DataError';
  }
}

const MAX_DEPTH = 8;
/** Ein Achtel der Spielstandgrenze, damit Fortschritt und Journalbelege Platz behalten. */
const MAX_CONTEXT_BYTES = 32768;
const KEY = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const INDEX = /^(?:0|[1-9][0-9]{0,8})$/;
const BLOCKED_KEYS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype']);
const REFERENCE = /\$\{([^{}]*)\}/g;
/** Ohne Tausenderpunkt: Der Text einer Zahl soll der Eingabe eines Spielers gleichen. */
const NUMBER_TEXT = new Intl.NumberFormat('de-DE', {
  useGrouping: false,
  maximumFractionDigits: 10,
});

export const EMPTY_CONTEXT: DataContext = { round: {}, mission: {} };

/** Legt eine Ausgabe als Kopie ab, damit spätere Änderungen an der Quelle das Ergebnis nicht verschieben. */
export function writeOutput(context: DataContext, output: DataOutput, value: unknown): DataContext {
  const path = `${output.scope}.${output.name}`;
  if (!isAllowedKey(output.name)) {
    throw new DataError('invalid_reference', path, 'Name der Ausgabe ist nicht erlaubt.');
  }
  if (Object.hasOwn(context[output.scope], output.name)) {
    throw new DataError('duplicate_output', path, 'Diese Ausgabe steht bereits fest.');
  }

  const copy = copyValue(value, path, MAX_DEPTH);
  assertType(copy, output.type, path);
  const next: DataContext = {
    ...context,
    [output.scope]: { ...context[output.scope], [output.name]: copy },
  };
  if (new TextEncoder().encode(JSON.stringify(next)).length > MAX_CONTEXT_BYTES) {
    throw new DataError('context_limit', path, 'Weniger Daten im Lauf halten.');
  }

  return next;
}

/** Ersetzt alle `$bind`-Felder. Eingesetzte Werte werden nie erneut ausgewertet. */
export function resolveBindings(config: unknown, context: DataContext, path = ''): unknown {
  if (Array.isArray(config)) {
    return config.map((item: unknown, index: number) =>
      resolveBindings(item, context, `${path}/${index}`),
    );
  }
  if (!isRecord(config)) {
    return config;
  }
  if (Object.hasOwn(config, '$bind')) {
    return resolveTemplate(config['$bind'], context, path);
  }

  return Object.fromEntries(
    Object.entries(config).map(([key, entry]: [string, unknown]) => [
      key,
      resolveBindings(entry, context, `${path}/${key}`),
    ]),
  );
}

/** Text einer Zahl oder eines Wahrheitswerts, wie er in Sätzen und Antworten erscheint. */
export function formatDataValue(value: DataValue, path: string): string {
  if (typeof value === 'string') return value;
  // `+ 0` macht aus -0 eine 0.
  if (typeof value === 'number' && Number.isFinite(value)) return NUMBER_TEXT.format(value + 0);
  if (value === true) return 'ja';
  if (value === false) return 'nein';

  throw new DataError(
    'type_mismatch',
    path,
    'In Text passen nur Text, endliche Zahlen und Wahrheitswerte.',
  );
}

function resolveTemplate(template: unknown, context: DataContext, path: string): DataValue {
  const references =
    typeof template === 'string' ? [...template.matchAll(REFERENCE)] : ([] as RegExpMatchArray[]);
  if (
    typeof template !== 'string' ||
    references.length === 0 ||
    template.replace(REFERENCE, '').includes('${')
  ) {
    throw new DataError('invalid_reference', path, 'Referenz als ${round.name} schreiben.');
  }
  if (references[0][0] === template) {
    return readReference(references[0][1], context, path);
  }

  return template.replace(REFERENCE, (_placeholder: string, reference: string) =>
    formatDataValue(readReference(reference, context, path), path),
  );
}

function readReference(reference: string, context: DataContext, path: string): DataValue {
  const [scope, name, ...segments] = reference.split('.');
  if (
    (scope !== 'round' && scope !== 'mission') ||
    name === undefined ||
    !isAllowedKey(name) ||
    !segments.every((segment: string) => INDEX.test(segment) || isAllowedKey(segment))
  ) {
    throw new DataError('invalid_reference', path, `${reference} ist keine gültige Referenz.`);
  }

  let value: DataValue = context[scope];
  for (const segment of [name, ...segments]) {
    value = readSegment(value, segment, reference, path);
  }

  return value;
}

export function selectField(value: DataValue, field: string, path: string): DataValue {
  for (const key of field.split('.')) {
    if (!isAllowedKey(key) && !INDEX.test(key)) throw new DataError('invalid_reference', path, field);
    value = readSegment(value, key, field, path);
  }
  return value;
}

function readSegment(
  value: DataValue,
  segment: string,
  reference: string,
  path: string,
): DataValue {
  let next: DataValue | undefined;
  if (Array.isArray(value)) {
    next = INDEX.test(segment) ? (value as readonly DataValue[])[Number(segment)] : undefined;
  } else if (isRecord(value) && !isTagged(value) && Object.hasOwn(value, segment)) {
    next = value[segment] as DataValue;
  }
  if (next === undefined) {
    throw new DataError('undefined_value', path, `${reference} hat an „${segment}“ keinen Wert.`);
  }

  return next;
}

/** Prüft und kopiert in einem Durchgang. `depth` ist die Zahl der noch erlaubten Ebenen. */
function copyValue(value: unknown, path: string, depth: number): DataValue {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if ((Array.isArray(value) || isRecord(value)) && depth === 0) {
    throw new DataError('invalid_value', path, `Höchstens ${MAX_DEPTH} Ebenen verwenden.`);
  }
  if (Array.isArray(value)) {
    // Array.from liest auch Lücken, die `map` überspringen würde.
    return Array.from(value, (item: unknown, index: number) =>
      copyValue(item, `${path}.${index}`, depth - 1),
    );
  }
  if (isRecord(value)) {
    return copyRecord(value, path, depth);
  }

  throw new DataError('invalid_value', path, 'Nur JSON-Werte mit endlichen Zahlen sind erlaubt.');
}

export function readValues(value: unknown): DataObject {
  if (!isRecord(value) || isTagged(value)) throw new DataError('invalid_value', 'context', 'Objekt erwartet.');
  return copyRecord(value, 'context', MAX_DEPTH + 1) as DataObject;
}

function copyRecord(value: Record<string, unknown>, path: string, depth: number): DataValue {
  if (isTagged(value)) {
    return copyReference(value, path);
  }

  const copy: Record<string, DataValue> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (!isAllowedKey(key)) {
      throw new DataError('invalid_value', path, `Der Schlüssel „${key}“ ist nicht erlaubt.`);
    }
    copy[key] = copyValue(entry, `${path}.${key}`, depth - 1);
  }

  return copy;
}

function copyReference(value: Record<string, unknown>, path: string): DataValue {
  const [tag] = Object.keys(value);
  const target = value[tag];
  const kindKey = tag === '$content' ? 'kind' : 'role';
  if (
    Object.keys(value).length !== 1 ||
    !isRecord(target) ||
    Object.keys(target).length !== 2 ||
    typeof target['id'] !== 'string' ||
    typeof target[kindKey] !== 'string'
  ) {
    throw new DataError('invalid_value', path, `${tag} braucht genau ${kindKey} und id.`);
  }

  return { [tag]: { [kindKey]: target[kindKey], id: target['id'] } };
}

function assertType(value: DataValue, type: DataType, path: string): void {
  if (value === null) {
    if (type.nullable === true) return;
    throw new DataError('type_mismatch', path, 'null ist hier nicht erlaubt.');
  }
  if (type.type === 'list' && Array.isArray(value)) {
    const items = value as readonly DataValue[];
    if (items.length < (type.min_items ?? 0)) {
      throw new DataError('type_mismatch', path, `Mindestens ${type.min_items} Einträge nötig.`);
    }
    items.forEach((item: DataValue, index: number) =>
      assertType(item, type.items, `${path}.${index}`),
    );
    return;
  }
  if (type.type === 'object' && isRecord(value) && !isTagged(value)) {
    assertFields(value as DataObject, type.fields, path);
    return;
  }
  if (!isScalarOfType(value, type)) {
    throw new DataError('type_mismatch', path, `Erwartet wird ${type.type}.`);
  }
}

function assertFields(
  value: DataObject,
  fields: Readonly<Record<string, DataType>>,
  path: string,
): void {
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(fields, key)) {
      throw new DataError('type_mismatch', `${path}.${key}`, 'Dieses Feld ist nicht deklariert.');
    }
  }
  for (const [key, type] of Object.entries(fields)) {
    if (!Object.hasOwn(value, key)) {
      throw new DataError('undefined_value', `${path}.${key}`, 'Deklariertes Feld fehlt.');
    }
    assertType(value[key], type, `${path}.${key}`);
  }
}

function isScalarOfType(value: DataValue, type: DataType): boolean {
  if (type.type === 'text') return typeof value === 'string';
  if (type.type === 'number' || type.type === 'boolean') return typeof value === type.type;
  if (!isRecord(value)) return false;
  if (type.type === 'content') return hasTarget(value['$content'], 'kind', type.kind);
  if (type.type === 'asset') return hasTarget(value['$asset'], 'role', type.role);

  return false;
}

function hasTarget(target: unknown, key: string, expected: string): boolean {
  return isRecord(target) && target[key] === expected;
}

function isTagged(value: Record<string, unknown>): boolean {
  return Object.hasOwn(value, '$content') || Object.hasOwn(value, '$asset');
}

function isAllowedKey(key: string): boolean {
  return KEY.test(key) && !BLOCKED_KEYS.has(key);
}

/** Nur einfache Objekte. Klasseninstanzen wie Datum oder Dienst gehören nicht in Spieldaten. */
function isRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false;
  const prototype: unknown = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}
