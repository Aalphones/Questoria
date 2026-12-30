import { validLearningSkin } from '../../../ui/learning-skin/learning-skin';
import { TextInputConfig } from '../../../models/content.types';

/**
 * Taugt die aufgelöste Konfiguration überhaupt als Texteingabe? Ohne diese
 * Prüfung zeigte eine kaputte Content-Datei eine leere Aufgabe statt der
 * Fehlermeldung des Gerüsts.
 */
export function isTextInputConfig(config: unknown): config is TextInputConfig {
  const candidate = config as Partial<TextInputConfig> | null;
  const acceptedAnswers = candidate?.accepted_answers;

  if (typeof candidate?.question !== 'string' || !validLearningSkin(candidate.ui_skin,true)) {
    return false;
  }

  if (candidate.input_type !== 'text' && candidate.input_type !== 'number') {
    return false;
  }

  return (
    Array.isArray(acceptedAnswers) &&
    acceptedAnswers.length > 0 &&
    acceptedAnswers.every((answer: unknown) => typeof answer === 'string')
  );
}

/**
 * Vergleicht die Eingabe gegen `accepted_answers`. Ohne `case_sensitive: true`
 * wird Groß-/Kleinschreibung ignoriert und äußerer Leerraum abgeschnitten.
 * Sonst nichts — keine Ähnlichkeitssuche, kein Tippfehler-Ausgleich.
 */
export function matchesAcceptedAnswer(rawInput: string, config: TextInputConfig): boolean {
  const caseSensitive = config.case_sensitive === true;
  const normalizedInput = normalize(rawInput, caseSensitive);

  return config.accepted_answers.some(
    (answer: string) => normalize(answer, caseSensitive) === normalizedInput,
  );
}

export interface KeypadKey {
  readonly char: string;
  /** Wie ein Vorleseprogramm die Taste nennt. */
  readonly name: string;
}

/** Tasten des Ziffernblocks: Ziffern, Minus und das Trennzeichen, das die Lösungen verwenden. */
export function keypadKeys(config: TextInputConfig): readonly KeypadKey[] {
  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit: string) => ({
    char: digit,
    name: digit,
  }));
  const usesPoint =
    config.accepted_answers.some((answer: string) => answer.includes('.')) &&
    !config.accepted_answers.some((answer: string) => answer.includes(','));
  const separator = usesPoint ? { char: '.', name: 'Punkt' } : { char: ',', name: 'Komma' };

  return [...digits, { char: '-', name: 'Minus' }, { char: '0', name: '0' }, separator];
}

function normalize(value: string, caseSensitive: boolean): string {
  const trimmed = value.trim();

  return caseSensitive ? trimmed : trimmed.toLowerCase();
}

/** In-place edits on the game's keypad follow the native selection/caret. */
export function keypadEdit(value:string,start:number|null,end:number|null,key:string|null):{value:string;caret:number}{
  const a=Math.max(0,Math.min(value.length,start??value.length));
  const b=Math.max(a,Math.min(value.length,end??a));
  if(key===null){
    const from=a===b?Math.max(0,a-1):a;
    return {value:value.slice(0,from)+value.slice(b),caret:from};
  }
  return {value:value.slice(0,a)+key+value.slice(b),caret:a+key.length};
}
