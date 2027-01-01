import {isPlayableGridConfig} from '../events/grid-puzzle/grid-puzzle.rules';
import { isStrategyConfig } from '../../services/strategy-core/simulation';
import { isHillConfig } from '../events/hill-climb/hill.rules';
import { isRallyConfig } from '../events/micro-rally/rally.rules';
import { isSquadConfig } from '../events/squad-battle/squad.rules';
import { isLaneTowerConfig } from '../events/lane-tower/lane-tower.rules';
import { Type } from '@angular/core';

import { EpisodeEvent, EventType, PlatformerConfig, SCORED_EVENT_TYPES } from '../../models/content.types';
import { ClimbRule } from '../../models/world-actions.types';
import { isDuelConfig } from '../events/card-duel/card-duel.rules';
import { isRunnerConfig } from '../events/runner/runner.rules';
import { isLogicConfig } from '../events/logic-path/logic-path.rules';
import { AttentionConfig, isAttentionConfig } from '../events/attention/attention.rules';
import { isInteractionConfig, type InteractionConfig } from '../events/interaction-scene/interaction-scene.types';
import { isDressUpConfig } from '../events/dress-up/dress-up.rules';
import { validBoardConfig } from '../events/assembly/assembly.rules';
import { isSemanticPathConfig } from '../events/semantic-path/semantic-path.rules';
import { isQuantityConfig, isGridConfig, isInstrumentConfig } from '../events/math-workbench/math-workbench.types';
import { isCreativeConfig } from '../events/creative/creative.rules';
import { isTraceConfig } from '../events/trace-path/trace-path.rules';
import { isStorybookConfig } from '../events/storybook/storybook';
import { isGestureConfig } from '../events/gesture/gesture.types';
import { isDialogConfig } from '../events/dialog/dialog.types';
import { isImageSearchConfig } from '../events/image-search/image-search.types';
import { isLightSequenceConfig } from '../events/light-sequence/light-sequence.types';
import { isMemoryConfig } from '../events/memory/memory.types';
import { isMultipleChoiceConfig } from '../events/multiple-choice/multiple-choice.types';
import { isNumberLineConfig } from '../events/number-line/number-line.types';
import { isPlatformerConfig } from '../events/platformer/platformer.types';
import { isPokemonCatchConfig } from '../events/pokemon-catch/pokemon-catch.types';
import { isRewardConfig } from '../events/reward/reward.types';
import { isSortingConfig } from '../events/sorting/sorting.types';
import { isTextInputConfig } from '../events/text-input/text-input.types';
import { isWordMatchConfig } from '../events/word-match/word-match.types';

/**
 * Die einzige Stelle, an der ein Eventtyp seiner Komponente zugeordnet wird —
 * das Gegenstück zur Typ-Tabelle in `data/_authoring/JSON_SCHEMA_REFERENCE.md`
 * Abschnitt 5.0. Ein neuer Eventtyp heißt: eine Zeile hier, ein Ordner unter
 * `features/events/`, ein Eintrag im Schema. Kein `@switch` im Ablauf-Gerüst
 * (Critical Rule 9).
 *
 * Ein Typ steht hier erst, wenn seine Komponente existiert; die übrigen Typen
 * aus `EVENT_TYPES` laufen bis dahin in den Fehlerpfad des Gerüsts.
 */
export const EVENT_COMPONENTS: Readonly<Partial<Record<EventType, () => Promise<Type<unknown>>>>> =
  {
    reveal: () => import('../events/data-step/data-step').then((module) => module.DataStep),
    generate: () => import('../events/data-step/data-step').then((module) => module.DataStep),
    compose: () => import('../events/data-step/data-step').then((module) => module.DataStep),
    dialog: () => import('../events/dialog/dialog').then((module) => module.Dialog),
    multiple_choice: () =>
      import('../events/multiple-choice/multiple-choice').then((module) => module.MultipleChoice),
    text_input: () => import('../events/text-input/text-input').then((module) => module.TextInput),
    image_search: () =>
      import('../events/image-search/image-search').then((module) => module.ImageSearch),
    reward: () => import('../events/reward/reward').then((module) => module.Reward),
    word_match: () => import('../events/word-match/word-match').then((module) => module.WordMatch),
    memory: () => import('../events/memory/memory').then((module) => module.Memory),
    light_sequence: () =>
      import('../events/light-sequence/light-sequence').then((module) => module.LightSequence),
    sorting: () => import('../events/sorting/sorting').then((module) => module.Sorting),
    number_line: () =>
      import('../events/number-line/number-line').then((module) => module.NumberLine),
    pokemon_catch: () =>
      import('../events/pokemon-catch/pokemon-catch').then((module) => module.PokemonCatch),
    logic_path: () => import('../events/logic-path/logic-path').then(module => module.LogicPath),
    attention: () => import('../events/attention/attention').then(module => module.Attention),
    card_duel: () => import('../events/card-duel/card-duel').then(module => module.CardDuel),
    hill_climb: () => import('../events/hill-climb/hill-climb').then(module => module.HillClimb),
    micro_rally: () => import('../events/micro-rally/micro-rally').then(module => module.MicroRally),
    runner: () => import('../events/runner/runner').then(module => module.Runner),
    dress_up: () => import('../events/dress-up/dress-up').then(module => module.DressUp),
    interaction_scene: () => import('../events/interaction-scene/interaction-scene').then(module => module.InteractionScene),
    puzzle: () => import('../events/assembly/assembly').then((module) => module.Assembly),
    assembly_composer: () => import('../events/assembly/assembly').then((module) => module.Assembly),
    arrangement: () => import('../events/semantic-path/arrangement').then((module) => module.Arrangement),
    quantity_board: () => import('../events/math-workbench/math-workbench').then((module) => module.MathWorkbench),
    cell_grid: () => import('../events/math-workbench/math-workbench').then((module) => module.MathWorkbench),
    grid_puzzle: () => import('../events/grid-puzzle/grid-puzzle').then(m=>m.GridPuzzle),
    measuring_tool: () => import('../events/math-workbench/math-workbench').then((module) => module.MathWorkbench),
    creative: () => import('../events/creative/creative').then(module => module.Creative),
    trace_path: () => import('../events/trace-path/trace-path').then(module => module.TracePath),
    squad_battle: () => import('../events/squad-battle/squad').then(m=>m.SquadBattle),
    strategy_simulation: () => import('../events/strategy/strategy').then(module => module.Strategy),
    lane_tower: () => import('../events/lane-tower/lane-tower').then(module => module.LaneTower),
    storybook: () => import('../events/storybook/storybook').then((module) => module.Storybook),
    gesture: () => import('../events/gesture/gesture').then((module) => module.Gesture),
    platformer: () => import('../events/platformer/platformer').then((module) => module.Platformer),
  };

/**
 * Präsentationsereignisse belegen die gesamte Bühne, ohne Spiel-HUD.
 * Generate/Compose sind Datenoperationen: sichtbare Ziehungen können dieselbe Bühne
 * verwenden, rein interne Schritte wechseln ohne eigenes sichtbares HUD weiter.
 */
// Games with their own complete HUD also use this full stage.
const PRESENTATION_EVENTS: ReadonlySet<EventType> = new Set([
  'dialog', 'storybook', 'reward', 'reveal', 'generate', 'compose', 'strategy_simulation', 'micro_rally', 'card_duel',
  'lane_tower', 'runner', 'squad_battle', 'interaction_scene', 'gesture', 'image_search', 'pokemon_catch', 'dress_up', 'hill_climb', 'grid_puzzle',
]);

export function isPresentationEvent(type: EventType | undefined): boolean {
  return type !== undefined && PRESENTATION_EVENTS.has(type);
}

/**
 * Nur bewertete Events gehen in die Sternenformel ein und bekommen einen Fortschrittspunkt. Steht
 * hier, weil das Gerüst sonst anfangen müsste, einzelne Typen zu kennen.
 *
 * @param climb Regel zum Kletterlevel dieses Schritts. Nur sie kennt auch ausgelagerte Level.
 */
export function isScored(event: EpisodeEvent, climb: ClimbRule | undefined): boolean {
  if (event.type === 'arrangement' && (event.config as {phoneme_blend?:unknown}).phoneme_blend) return (event.config as {phoneme_blend:{phase:string}}).phoneme_blend.phase==='independent';
  if (event.type === 'memory' && (event.config as {number_groups?:unknown}).number_groups) return false;
  if (event.type === 'grid_puzzle') return !!(event.config as {assessment?:unknown}).assessment;
  if (event.type === 'interaction_scene') return (event.config as Partial<InteractionConfig>).scored === true;
  if (event.type === 'platformer') {
    const { gates = [] } = event.config as Partial<PlatformerConfig>;

    return climb?.hasGates ?? gates.length > 0;
  }

  if (event.type === 'attention') return !(event.config as AttentionConfig).free;
  if (['quantity_board', 'cell_grid', 'measuring_tool'].includes(event.type)) {
    return !(event.config as { free_play?: boolean }).free_play;
  }

  // Mode is static even when the question or its authored points are dynamically bound.
  if (event.type === 'creative' || event.type === 'trace_path') {
    const mode = (event.config as { mode?: string } | null)?.mode;
    return event.type === 'creative' ? ['paint', 'pattern', 'mix'].includes(mode ?? '') : mode !== 'free' && !(event.config as {story?:unknown;ref?:string})?.story && !(event.config as {ref?:string})?.ref;
  }
  if (event.type === 'image_search' && (event.config as { mode?: string }).mode === 'explore') return false;
  if (event.type === 'light_sequence' && (event.config as { mode?: string }).mode === 'free_play') return false;
  return SCORED_EVENT_TYPES.has(event.type);
}

/**
 * Prüft die fertig aufgelöste Konfiguration gegen ihren Eventtyp. Ohne diese
 * Prüfung spielte eine kaputte Content-Datei als leere Aufgabe weiter, statt in
 * den Fehlerpfad zu laufen — die Komponente bekommt ihre Konfiguration ungeprüft
 * über `ngComponentOutlet`.
 */
export function assertPlayableConfig(type: EventType, config: unknown): void {
  const isPlayable = EVENT_CONFIG_GUARDS[type];

  if (isPlayable !== undefined && !isPlayable(config)) {
    throw new Error(`Konfiguration passt nicht zum Eventtyp ${type}.`);
  }
}

/** Je Typ eine Prüfung — Typen ohne Eintrag werden nicht geprüft. */
const EVENT_CONFIG_GUARDS: Readonly<Partial<Record<EventType, (config: unknown) => boolean>>> = {
  generate: isStepData,
  compose: isStepData,
  dialog: isDialogConfig,
  multiple_choice: isMultipleChoiceConfig,
  text_input: isTextInputConfig,
  image_search: isImageSearchConfig,
  reward: isRewardConfig,
  word_match: isWordMatchConfig,
  memory: isMemoryConfig,
  light_sequence: isLightSequenceConfig,
  sorting: isSortingConfig,
  number_line: isNumberLineConfig,
  pokemon_catch: isPokemonCatchConfig,
  platformer: isPlatformerConfig,
  puzzle: validBoardConfig,
  assembly_composer: validBoardConfig,
  arrangement: (value: unknown) => isSemanticPathConfig(value) || validBoardConfig(value),
  gesture: isGestureConfig,
  logic_path: isLogicConfig,
  attention: isAttentionConfig,
  interaction_scene: isInteractionConfig,
  dress_up: isDressUpConfig,
  card_duel: isDuelConfig,
  runner: isRunnerConfig,
  micro_rally: isRallyConfig,
  hill_climb: isHillConfig,
  quantity_board: isQuantityConfig,
  cell_grid: isGridConfig,
  grid_puzzle: isPlayableGridConfig,
  measuring_tool: isInstrumentConfig,
  creative: isCreativeConfig,
  trace_path: isTraceConfig,
  storybook: isStorybookConfig,
  squad_battle: isSquadConfig,
  lane_tower: isLaneTowerConfig,
  strategy_simulation: isStrategyConfig,
};

function isStepData(config: unknown): boolean {
  return typeof config === 'object' && config !== null &&
    ('presentation' in config || ('context' in config && 'draws' in config));
}

/** Lädt die Komponente zu einem Eventtyp — unbekannter Typ wirft, das Gerüst zeigt die Meldung. */
export function loadEventComponent(type: EventType): Promise<Type<unknown>> {
  const load = EVENT_COMPONENTS[type];

  if (load === undefined) {
    return Promise.reject(new Error(`Unbekannter Eventtyp: ${type}`));
  }

  return load();
}
