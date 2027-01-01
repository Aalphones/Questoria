import type { EpisodeEvent, EventType } from '../../models/content.types';
import type {
  DataOutput,
  DataPool,
  DataValue,
  GenerateConfig,
  MissionData,
} from '../../models/dynamic-data.types';
import type { EventOutcome } from '../../models/event-runtime.types';
import { compose, ComposeConfig } from '../../services/data-compose';
import {
  DataError,
  EMPTY_CONTEXT,
  formatDataValue,
  resolveBindings,
  writeOutput,
} from '../../services/data-context';
import type { Adaptation } from '../../services/learning-adapt';
import { draw } from '../../services/data-draw';
import { presentation } from '../events/data-step/presentation';

const EMPTY_DATA: MissionData = { context: EMPTY_CONTEXT, draws: {} };

interface Step {
  adaptation?: Adaptation;
  data: MissionData;
  seed: number;
  index: number;
  round: number;
  pools: readonly DataPool[];
  output?: DataOutput;
}

function generate(config: unknown, step: Step): MissionData {
  const { data, seed, index, pools, output } = step;
  if (!output) throw new DataError('undefined_value', '/outputs', 'Liste deklarieren.');
  const result = draw(config as GenerateConfig, pools, data, seed, index, step.round, step.adaptation);
  const picked = { ...data.picked, [output.scope + '.' + output.name]: result.picked };
  return { context: writeOutput(data.context, output, result.values), draws: result.draws,
    ...(step.adaptation ? { picked, pendingObjectives: result.pendingObjectives } : {}) };
}

function combine(config: unknown, { data, output }: Step): MissionData {
  if (!output) throw new DataError('undefined_value', '/outputs', 'Ausgabe deklarieren.');
  return { ...data, context: writeOutput(data.context, output, compose(config as ComposeConfig)) };
}

const calculators: Partial<Record<EventType, (config: unknown, step: Step) => MissionData>> = {
  generate,
  compose: combine,
};

const QUESTION = ['question', 'question_simple', 'question_audio_path', 'feedback_correct_audio_path', 'feedback_wrong_audio_path'] as const;

const fields: Partial<Record<EventType, readonly string[]>> = {
  dialog: ['lines'],
  multiple_choice: [...QUESTION, 'question_image', 'options', 'correct_index'],
  text_input: [...QUESTION, 'accepted_answers'],
  sorting: [...QUESTION, 'categories', 'items'],
  word_match: [...QUESTION, 'pairs'],
  memory: [...QUESTION, 'pairs','number_groups'],
  // Die Signale sind fest, gebunden wird nur die Folge. Sie braucht keine Bildumwandlung.
  creative: ['question', 'question_audio_path'],
  runner: ['team_power'],
  trace_path: ['question', 'question_audio_path', 'strokes'],
  light_sequence: [...QUESTION, 'sequence'],
  logic_path: [...QUESTION, 'board', 'solution'],
  attention: [...QUESTION],
  quantity_board: [...QUESTION, 'groups', 'rules', 'solution', 'inventory'],
  cell_grid: [...QUESTION, 'cells', 'rules', 'solution'],
  measuring_tool: [...QUESTION, 'min', 'max', 'initial', 'increment', 'target_value', 'tolerance', 'measure', 'reference'],
  number_line: [...QUESTION, 'min', 'max', 'target', 'step', 'label_every'],
  image_search: [...QUESTION, 'image', 'targets', 'find_all', 'find_count'],
  reward: ['card_id', 'reward_id'],
  puzzle: [...QUESTION, 'parts', 'slots', 'metrics'],
  squad_battle: ['reinforcements'],
  assembly_composer: [...QUESTION, 'parts', 'slots', 'metrics', 'restore'],
  arrangement: [...QUESTION, 'parts', 'slots', 'metrics', 'segments'],
  platformer: ['gates', 'lines'],
  compose: ['inputs', 'cases', 'default'],
};

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function playableValue(type: EventType, key: string, value: unknown, original: unknown): unknown {
  if ((key === 'card_id' || key === 'reward_id') && object(value)) {
    const kind = key === 'card_id' ? 'card' : 'reward';
    const target = value['$content'];
    if (object(target) && target['kind'] === kind && typeof target['id'] === 'string')
      return target['id'];
    throw new DataError('type_mismatch', key, kind === 'card' ? 'Kartenverweis verwenden.' : 'Paketverweis verwenden.');
  }
  if (key === 'accepted_answers' && Array.isArray(value)) {
    return value.map((answer: unknown) =>
      typeof answer === 'number' ? formatDataValue(answer, key) : answer,
    );
  }
  if (['categories', 'items', 'pairs', 'options'].includes(key) && Array.isArray(value)) {
    if (type === 'memory') return memoryImages(value, original);
    return value.map((item: unknown) => {
      if (!object(item) || !Object.hasOwn(item, 'image')) return item;
      if (!object(item['image'])) {
        if (object(original)) throw new DataError('type_mismatch', key, 'Antwortbild verwenden.');
        return item;
      }
      return { ...item, image: assetId(item['image'], 'answer', key, 'Antwortbild verwenden.') };
    });
  }
  if (key === 'question_image' && typeof original !== 'string') {
    return assetId(value, 'illustration', key, 'Illustration verwenden.');
  }
  if (['question_audio_path','feedback_correct_audio_path','feedback_wrong_audio_path'].includes(key) && typeof original !== 'string') {
    return assetId(value, 'voice', key, 'Aufnahme verwenden.');
  }
  if (type === 'image_search' && key === 'image' && typeof original !== 'string') {
    return assetId(value, 'background', key, 'Hintergrundbild verwenden.');
  }
  if (key === 'gates' && Array.isArray(value)) return gateAudio(value, original);
  if (key === 'question_simple' && typeof value !== 'string')
    throw new DataError('type_mismatch', key, 'Text verwenden.');
  return value;
}

/** Medien-ID aus einem eingesetzten `$asset`-Wert der verlangten Rolle. */
function assetId(value: unknown, role: string, path: string, hint: string): string {
  const asset = object(value) ? value['$asset'] : undefined;
  if (!object(asset) || asset['role'] !== role || typeof asset['id'] !== 'string') {
    throw new DataError('type_mismatch', path, hint);
  }
  return asset['id'];
}

function gateAudio(gates: readonly unknown[], original: unknown): readonly unknown[] {
  return gates.map((gate: unknown, index: number) => {
    if (!object(gate) || !Object.hasOwn(gate, 'question_audio_path')) return gate;
    const raw = Array.isArray(original) ? original[index] : undefined;
    if (object(raw) && typeof raw['question_audio_path'] === 'string') return gate;
    const path = `/config/gates/${index}/question_audio_path`;
    const audio = assetId(gate['question_audio_path'], 'voice', path, 'Aufnahme verwenden.');
    return { ...gate, question_audio_path: audio };
  });
}

function memoryImages(pairs: readonly unknown[], original: unknown): readonly unknown[] {
  return pairs.map((pair: unknown, index: number) => {
    if (!object(pair)) return pair;
    const raw = Array.isArray(original) ? original[index] : undefined;
    const resolved = { ...pair };
    for (const field of ['first_image', 'second_image']) {
      if (!Object.hasOwn(pair, field)) continue;
      if (object(raw) && typeof raw[field] === 'string') continue;
      const path = `/config/pairs/${index}/${field}`;
      resolved[field] = assetId(pair[field], 'answer', path, 'Antwortbild verwenden.');
    }
    return resolved;
  });
}

/** Nach der Variantenwahl, vor dem Guard. Einsetzen erfolgt genau einmal. */
export function resolveData(
  event: EpisodeEvent,
  raw: unknown,
  pools: readonly DataPool[],
  seed: number,
  index: number,
  data = EMPTY_DATA,
  round = 0,
  prepared = false,
  adaptation?: Adaptation,
): unknown {
  if (!object(raw)) return raw;
  const config = { ...raw };
  for (const key of fields[event.type] ?? []) {
    if (Object.hasOwn(raw, key))
      config[key] = playableValue(
        event.type,
        key,
        resolveBindings(raw[key], data.context, '/config/' + key),
        raw[key],
      );
  }
  if (event.type === 'reveal') return presentation(config, data);
  if (event.type === 'generate' && config['presentation']) {
    const saved = prepared ? data : generate(config, { data, seed, index, round, pools, adaptation, output: event.outputs?.[0] });
    return presentation(config['presentation'], saved, true);
  }
  const calculate = calculators[event.type];
  return calculate
    ? calculate(config, { data, seed, index, round, pools, adaptation, output: event.outputs?.[0] })
    : config;
}

/** Nur ausdrücklich benötigte Ergebnisfelder mit dem Schritt sichern. */
export function interactionData(
  outcome: EventOutcome,
  output?: DataOutput,
  data = EMPTY_DATA,
): MissionData | undefined {
  if (outcome.data || !output) return outcome.data;
  if (output.type.type !== 'object')
    throw new DataError('type_mismatch', output.name, 'Ergebnisfelder deklarieren.');
  const result: Record<string, DataValue> = { ...outcome.details, completed: true };
  if (outcome.spell) { result['spell_id'] = outcome.spell.id; result['attempts'] = outcome.spell.attempts; }
  if (outcome.kind === 'scored') {
    result['attempts'] = 1 + (outcome.retries ?? Number(!outcome.correctFirstTry));
    result['correct'] = outcome.correctFirstTry;
    result['score'] = Number(outcome.correctFirstTry);
    if (outcome.answer !== undefined) result['answer'] = outcome.answer;
  }
  const selected = Object.fromEntries(
    Object.keys(output.type.fields).map((key) => [key, result[key]]),
  );
  return { ...data, context: writeOutput(data.context, output, selected) };
}
