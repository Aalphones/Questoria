import { ItemColors } from './item-art';

/** Farben des Kletterlevels aus dem Weltkleid, dazu Richtig und Falsch wie in jeder Aufgabe. */
const VARIABLES = {
  ground: '--look-ground',
  solid: '--look-surface',
  edge: '--look-text',
  line: '--look-line',
  paper: '--look-paper',
  onPaper: '--look-on-paper',
  primary: '--look-primary',
  onPrimary: '--look-on-primary',
  critter: '--look-muted',
  treasure: '--look-mark',
  danger: '--color-answer-wrong-border',
  correct: '--color-answer-correct-surface',
  correctEdge: '--color-answer-correct-border',
  wrong: '--color-answer-wrong-surface',
  onAnswer: '--color-text',
  // Gemeinsame Formen aus `item-art.ts`.
  ink: '--look-ground',
  thread: '--look-mark',
  box: '--look-primary',
  boxOpen: '--look-line',
  boxTrim: '--look-on-primary',
  crate: '--look-line',
  crateEdge: '--look-muted',
  lampLit: '--look-mark',
  magnet: '--look-primary',
  metal: '--look-text',
  shoes: '--look-primary',
  giant: '--look-primary',
} as const;

type ColorName = keyof typeof VARIABLES;

export type ClimbColors = ItemColors & Readonly<Record<ColorName, string>>;

/** Erst aufrufen, wenn die Fläche im Dokument hängt, vorher gelten ihre Stile nicht. */
export function readClimbColors(host: HTMLElement): ClimbColors {
  const style = getComputedStyle(host);
  const entries = Object.entries(VARIABLES).map(([name, variable]: [string, string]) => [
    name,
    style.getPropertyValue(variable).trim(),
  ]);

  // Alle Namen kommen aus VARIABLES, deshalb ist der Satz vollständig.
  return Object.fromEntries(entries) as ClimbColors;
}
