import { AnswerOption, MultipleChoiceConfig } from '../../../models/content.types';
import {validLearningSkin} from '../../../ui/learning-skin/learning-skin';
import {isScenePresentation} from '../scene-media/scene-presets';

/** Zustand einer Antwort, nachdem sie angetippt wurde. */
export type AnswerState = 'open' | 'selected' | 'correct' | 'wrong';

/** Eine Antwort, fertig zum Anzeigen. */
export interface AnswerView {
  readonly index: number;
  readonly label: string;
  /** Autorgegebenes Bild in beiden Lesemodi; `null` für reine Textantworten. */
  readonly imageUrl: string | null;
  /** Aufnahme der Antwort (voice), sofern vorhanden. */
  readonly audioUrl: string | null;
  readonly state: AnswerState;
  /** Symbol neben der Antwort — der Zustand hängt nie allein an der Farbe. */
  readonly mark: string | null;
  /** Fassung des Zustands für Screenreader. */
  readonly stateLabel: string | null;
  readonly locked: boolean;
}

/**
 * Taugt die aufgelöste Konfiguration überhaupt als Quiz? Ohne diese Prüfung
 * zeigte eine kaputte Content-Datei eine leere Aufgabe statt der Fehlermeldung
 * des Gerüsts.
 */
export function isMultipleChoiceConfig(config: unknown): config is MultipleChoiceConfig {
  const candidate = config as Partial<MultipleChoiceConfig> | null;
  const options = candidate?.options;
  const correctIndex = candidate?.correct_index;

  if (typeof candidate?.question !== 'string' || !Array.isArray(options) || options.length < 2) {
    return false;
  }
  if(!validLearningSkin(candidate.ui_skin)||candidate.presentation!==undefined&&candidate.presentation!=='scene'&&candidate.presentation!=='labels'&&!isScenePresentation(candidate.presentation))return false;
  if(candidate.presentation==='scene'&&!options.every(o=>typeof o?.image==='string'&&!!o.image.trim()))return false;
  if (candidate.question_image !== undefined && typeof candidate.question_image !== 'string') {
    return false;
  }

  const optionsValid = options.every(
      (option) =>
        typeof option?.label === 'string' &&
        (option.image === undefined || typeof option.image === 'string'),
    );
  if (!optionsValid) return false;
  const correctIndices = candidate.correct_indices;
  if (correctIndices !== undefined) {
    return correctIndex === undefined &&
      Array.isArray(correctIndices) && options.length <= 12 &&
      correctIndices.length >= 2 && correctIndices.length <= options.length &&
      new Set(correctIndices).size === correctIndices.length &&
      correctIndices.every(index => Number.isInteger(index) && index >= 0 && index < options.length);
  }
  return (
    typeof correctIndex === 'number' &&
    Number.isInteger(correctIndex) &&
    correctIndex >= 0 &&
    correctIndex < options.length
  );
}

/** Reihenfolge der Taps ist bei einer Mehrfachauswahl irrelevant. */
export function correctSelection(selection: readonly number[], correct: readonly number[]): boolean {
  return selection.length===correct.length && new Set(selection).size===selection.length &&
    selection.every(index=>correct.includes(index));
}

/** Images are authored content. The reading preference only affects narration. */
export function authoredAnswerImage(option:AnswerOption):string|null{return option.image?.trim()?option.image:null;}
