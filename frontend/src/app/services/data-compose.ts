import type { DataValue } from '../models/dynamic-data.types';
import { DataError, formatDataValue, selectField } from './data-context';

type Scalar = string | boolean | number;
interface LookupRow {
  keys: Scalar[];
  value: DataValue;
}

export interface ComposeConfig {
  operation: keyof typeof operations;
  inputs: readonly DataValue[];
  field?: string;
  separator?: string;
  order?: 'ordered' | 'multiset';
  cases?: LookupRow[];
  default?: DataValue;
}

function invalid(field: string, hint: string): never {
  throw new DataError('invalid_value', '/config/' + field, hint);
}

function calculate(
  values: readonly DataValue[],
  initial: number,
  combine: (a: number, b: number) => number,
): number {
  return values.reduce<number>((result, value, i) => {
    if (typeof value !== 'number' || !Number.isFinite(value))
      invalid('inputs/' + i, 'Endliche Zahl verwenden.');
    const next = combine(result, value);
    return Number.isFinite(next) ? next : invalid('inputs/' + i, 'Zahlenbereich überschritten.');
  }, initial);
}

function lookup(values: readonly DataValue[], config: ComposeConfig): DataValue {
  const key = (items: readonly DataValue[]) => {
    const encoded = items.map((value) => {
      if (
        typeof value !== 'string' &&
        typeof value !== 'boolean' &&
        !(typeof value === 'number' && Number.isFinite(value))
      ) {
        invalid('cases', 'Nur Text, Zahl oder Wahrheitswert als Schlüssel verwenden.');
      }
      return JSON.stringify(value);
    });
    return JSON.stringify(config.order === 'multiset' ? encoded.sort() : encoded);
  };
  const table = new Map<string, DataValue>();
  for (const row of config.cases ?? []) {
    const id = key(row.keys);
    if (table.has(id)) invalid('cases', 'Schlüssel nur einmal verwenden.');
    table.set(id, row.value);
  }
  const found = table.get(key(values));
  if (found !== undefined) return found;
  if (config.default !== undefined) return config.default;
  return invalid('cases', 'Passenden Schlüssel oder Standardwert ergänzen.');
}

function text(values: readonly DataValue[]): string[] {
  return values.map((value, i) => formatDataValue(value, '/config/inputs/' + i));
}

const operations = {
  concatenate: (values) => text(values).join(''),
  join: (values, config) => text(values).join(config.separator ?? ''),
  sum: (values) => calculate(values, 0, (a, b) => a + b),
  product: (values) => calculate(values, 1, (a, b) => a * b),
  template: (values) => {
    if (values.length !== 1) invalid('inputs', 'Genau eine Textvorlage angeben.');
    return text(values)[0];
  },
  lookup,
  group: (values) => values,
} satisfies Record<string, (values: readonly DataValue[], config: ComposeConfig) => DataValue>;

export function compose(config: ComposeConfig): DataValue {
  if (
    !Object.hasOwn(operations, config.operation) ||
    !Array.isArray(config.inputs) ||
    !config.inputs.length
  ) {
    invalid('inputs', 'Operation und mindestens einen Wert angeben.');
  }
  const field = config.field;
  const values =
    field === undefined
      ? config.inputs
      : config.inputs.map((value: DataValue, i: number) =>
          selectField(value, field, '/config/inputs/' + i),
        );
  return operations[config.operation](values, config);
}
