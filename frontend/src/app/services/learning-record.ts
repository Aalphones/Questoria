import type {
  EventType,
  MultipleChoiceConfig,
  NumberLineConfig,
  PlatformerConfig,
  PlatformerGate,
  TextInputConfig,
} from '../models/content.types';
import type { EvidenceKind } from '../models/learning.types';
import type { EventOutcome } from '../models/event-runtime.types';
import type { InteractionConfig } from '../features/events/interaction-scene/interaction-scene.types';

export type ScoredOutcome = Extract<EventOutcome, { readonly kind: 'scored' }>;

/** Was eine Aufgabe gefragt hat und was geantwortet wurde, je Frage eine Zeile. */
export interface LearningRecord {
  /** Die Frage innerhalb des Schritts, etwa das Klettertor. */
  readonly evidence: EvidenceKind;
  readonly item: number;
  readonly question: string | null;
  readonly given: string | null;
  readonly expected: string | null;
  readonly correct: boolean;
  readonly retries: number;
}

type Recorder = (config: unknown, outcome: ScoredOutcome) => readonly LearningRecord[];

interface Answers {
  readonly given: string | null;
  readonly expected: string | null;
}

/** Eine Zeile je Aufgabe. `answersOf` fehlt bei Typen ohne eine einzelne Antwort. */
function single(answersOf?: (config: unknown, outcome: ScoredOutcome) => Answers, evidence: EvidenceKind = 'activity'): Recorder {
  return (config: unknown, outcome: ScoredOutcome): readonly LearningRecord[] => {
    const answers = answersOf?.(config, outcome) ?? { given: null, expected: null };

    return [
      {
        evidence,
        item: 0,
        question: (config as { readonly question?: string }).question ?? null,
        ...answers,
        correct: outcome.correctFirstTry,
        retries: outcome.retries ?? Number(!outcome.correctFirstTry),
      },
    ];
  };
}

function multipleChoice(config: unknown, outcome: ScoredOutcome): Answers {
  const { options, correct_index: correctIndex, correct_indices: correctIndices } = config as MultipleChoiceConfig;
  if(correctIndices){
    const labels=(indices:readonly number[])=>indices.map(index=>options[index]?.label).filter(label=>label!==undefined).join(', ');
    const given=Array.isArray(outcome.answer)?labels(outcome.answer.filter((v):v is number=>typeof v==='number')):null;
    return {given,expected:labels(correctIndices)};
  }
  const given = typeof outcome.answer === 'number' ? options[outcome.answer]?.label : undefined;

  return { given: given ?? null, expected: correctIndex === undefined ? null : options[correctIndex]?.label ?? null };
}

function textInput(config: unknown, outcome: ScoredOutcome): Answers {
  return {
    given: typeof outcome.answer === 'string' ? outcome.answer : null,
    expected: (config as TextInputConfig).accepted_answers[0] ?? null,
  };
}

function numberLine(config: unknown,outcome:ScoredOutcome): Answers {
  const value=Array.isArray(outcome.answer)?outcome.answer[0]:outcome.answer;
  return {given:typeof value==='number'&&Number.isFinite(value)?String(value):null,expected:String((config as NumberLineConfig).target)};
}

function climb(config: unknown, outcome: ScoredOutcome): readonly LearningRecord[] {
  const firstAnswers = Array.isArray(outcome.answer) ? (outcome.answer as readonly unknown[]) : [];

  return ((config as PlatformerConfig).gates ?? []).flatMap((gate: PlatformerGate, item: number) => {
    const first = firstAnswers[item];
    if (typeof first !== 'number' || !Number.isInteger(first) || first < 0 || first >= gate.answers.length) return [];
    const correct = first === gate.correct_index;

    return [{
      evidence: 'answer',
      item,
      question: gate.question,
      given: typeof first === 'number' ? (gate.answers[first]?.label ?? null) : null,
      expected: gate.answers[gate.correct_index]?.label ?? null,
      correct,
      retries: outcome.gateRetries?.[item] ?? Number(!correct),
    }];
  });
}

const RECORDERS: Readonly<Partial<Record<EventType, Recorder>>> = {
  multiple_choice: single(multipleChoice, 'answer'),
  text_input: single(textInput, 'answer'),
  number_line: (config,outcome)=>single(numberLine,numberLine(config,outcome).given===null?'activity':'answer')(config,outcome),
  puzzle: single(),
  logic_path: single(),
  attention: single(),
  creative: single(),
  trace_path: single(),
  arrangement: single(),
  quantity_board: single((config, outcome) => ({
    given: Array.isArray(outcome.answer) ? outcome.answer.join(' / ') : null,
    expected: (config as { solution?: readonly number[] }).solution?.join(' / ') ?? null,
  }), 'activity'),
  cell_grid: single((config, outcome) => ({
    given: Array.isArray(outcome.answer) ? outcome.answer.join(' / ') : null,
    expected: (config as { solution?: readonly number[] }).solution?.join(' / ') ?? null,
  }), 'activity'),
  measuring_tool: single((config, outcome) => ({
    given: Array.isArray(outcome.answer) ? String(outcome.answer[0] ?? '') : null,
    expected: String((config as { target_value?: number }).target_value ?? ''),
  }), 'activity'),
  image_search: single(),
  sorting: single(),
  word_match: single(),
  memory: single(),
  light_sequence: (config, outcome) => {
    const c = config as { mode?: string; sequence?: readonly string[] };
    if(c.mode !== 'count_taps' || !Array.isArray(outcome.answer) || !c.sequence) return single()(config,outcome);
    return single(() => ({given:String((outcome.answer as readonly unknown[]).length),expected:String(c.sequence!.length)}), 'answer')(config,outcome);
  },
  interaction_scene: (config, outcome) => [{
    evidence: 'activity',
    item: 0,
    question: (config as InteractionConfig).actions.find(action => !action.optional)?.prompt ?? null,
    given: null,
    expected: null,
    correct: outcome.correctFirstTry,
    retries: outcome.retries ?? Number(!outcome.correctFirstTry),
  }],
  platformer: climb,
};

/** Leer bei Typen, die das Protokoll nicht kennt. */
export function recordsOf(
  type: EventType,
  config: unknown,
  outcome: ScoredOutcome,
): readonly LearningRecord[] {
  if(type==='memory'&&(config as {number_groups?:unknown})?.number_groups)return [];
  if (outcome.learningEvidence !== undefined) {
    const seen = new Set<number>();
    return outcome.learningEvidence.flatMap(row => {
      if(!Number.isInteger(row.item)||row.item<0||row.item>65535||seen.has(row.item)||
        typeof row.correct!=='boolean'||!Number.isInteger(row.retries)||row.retries<0||row.retries>1000||
        !(row.given===null||typeof row.given==='string')||!(row.expected===null||typeof row.expected==='string')||
        !(row.question===undefined||row.question===null||typeof row.question==='string'))return [];
      seen.add(row.item);
      return [{...row,question:row.question??null,evidence:'answer' as const}];
    }).slice(0,50);
  }
  return RECORDERS[type]?.(config, outcome) ?? [];
}
