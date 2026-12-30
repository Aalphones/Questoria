import { DialogConfig } from '../../../models/content.types';

/**
 * Trägt die Konfiguration wenigstens eine Dialogzeile? Ohne diese Prüfung
 * zeigte eine kaputte Content-Datei eine leere Bühne statt der Fehlermeldung.
 */
export function isDialogConfig(config: unknown): config is DialogConfig {
  const candidate=config as Partial<DialogConfig>|null;
  const lines=candidate?.lines;
  const oneOf=(value:unknown,choices:readonly unknown[]):boolean=>value===undefined||choices.includes(value);

  return (
    Array.isArray(lines) &&
    lines.length > 0 &&
    oneOf(candidate?.presentation,['classic','cinematic']) &&
    oneOf(candidate?.subtitles,['full','brief','hidden']) &&
    (candidate?.auto_advance===undefined||typeof candidate.auto_advance==='boolean') &&
    lines.every(
      (line) =>
        typeof line?.text === 'string' &&
        (line.text_simple === undefined || typeof line.text_simple === 'string') &&
        (line.subtitle===undefined || typeof line.subtitle==='string' && Array.from(line.subtitle).length<=280) &&
        oneOf(line.motion,['still','nod','bright','thoughtful']) &&
        oneOf(line.transition,['cut','fade','slide']) &&
        (line.linger_ms===undefined || Number.isInteger(line.linger_ms) && line.linger_ms>=0 && line.linger_ms<=5000),
    )
  );
}

/** Eine Figur auf einem der beiden Bühnenplätze — fertig zum Anzeigen. */
export interface StageFigure {
  readonly name: string;
  /** Dateiname des Sprites, dient auch als Beschriftung des Platzhalters. */
  readonly sprite: string;
  readonly spriteUrl: string;
  readonly scale: number;
  readonly isFlipped: boolean;
  /** Weg zur Bühnenmitte als CSS-Länge. */
  readonly shift: string;
  /** Anteil der normalen Figurenhöhe über dem Boden. */
  readonly lift: number;
  readonly motion: Readonly<Record<string, string>>;
}
