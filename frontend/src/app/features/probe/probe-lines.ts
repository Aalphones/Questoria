import { Skills } from '../events/platformer/skills';
import { SectionId } from './levels';

/** Was Romy und Zwirn unterwegs sagen. Jede Zeile fällt einmal und hält nie an. */

export type Speaker = 'romy' | 'zwirn';

export interface Situation {
  readonly section: SectionId;
  /** Spalte, in der Romy gerade ist. */
  readonly column: number;
  readonly runSeconds: number;
  readonly threads: number;
  readonly finishedHouses: number;
  readonly skills: Skills;
}

/** Alle gesprochenen Zeilen. Unter diesem Namen liegt auch die Aufnahme. */
export type LineId =
  | 'home'
  | 'first-thread'
  | 'first-house'
  | 'hatch'
  | 'yard'
  | 'choose'
  | 'umbrella'
  | 'lantern'
  | 'finale';

export interface SpokenLine {
  readonly id: LineId;
  readonly speaker: Speaker;
  readonly text: string;
}

export interface ProbeLine extends SpokenLine {
  readonly isDue: (situation: Situation) => boolean;
}

export const LINE_SECONDS = 3;

/** Im Atelier und am Schluss steht die Schleife, dort setzt die Oberfläche die Zeile selbst. */
export const CHOOSE_LINE: SpokenLine = {
  id: 'choose',
  speaker: 'zwirn',
  text: 'Such dir eins aus. Ich halte den Faden.',
};
export const FINALE_LINE: SpokenLine = {
  id: 'finale',
  speaker: 'romy',
  text: 'Alles bunt. Fast alles.',
};

export function lineOf(id: string): ProbeLine | undefined {
  return LINES.find((line: ProbeLine) => line.id === id);
}

/** Zeilen, die an einen Ort gehören, stehen vorn: sie haben nur dort einen Sinn. */
const LINES: readonly ProbeLine[] = [
  {
    id: 'hatch',
    speaker: 'zwirn',
    text: 'Da oben weht Wind. Fliegen müsste man können.',
    isDue: ({ section, column, skills }: Situation) =>
      section === 'roofs' && !skills.hasUmbrella && column >= 86 && column <= 97,
  },
  {
    id: 'yard',
    speaker: 'romy',
    text: 'Da unten sieht man ja gar nichts.',
    isDue: ({ section, column, skills }: Situation) =>
      section === 'roofs' && !skills.hasLantern && column >= 102 && column <= 116,
  },
  {
    id: 'umbrella',
    speaker: 'romy',
    text: 'Er hält! Schief, aber er hält!',
    isDue: ({ skills }: Situation) => skills.hasUmbrella,
  },
  {
    id: 'lantern',
    speaker: 'zwirn',
    text: 'Sie leuchtet. Und sie riecht nach Zitrone.',
    isDue: ({ skills }: Situation) => skills.hasLantern,
  },
  {
    id: 'first-thread',
    speaker: 'zwirn',
    text: 'Da! Der Faden hat noch Farbe!',
    isDue: ({ threads }: Situation) => threads > 0,
  },
  {
    id: 'first-house',
    speaker: 'romy',
    text: 'Es wird wieder bunt!',
    isDue: ({ finishedHouses }: Situation) => finishedHouses > 0,
  },
  {
    id: 'home',
    speaker: 'romy',
    text: 'Nur noch übers Dach, dann bin ich zu Hause.',
    isDue: ({ section, runSeconds }: Situation) => section === 'roofs' && runSeconds >= 3,
  },
];

export function nextLine(
  situation: Situation,
  saidIds: ReadonlySet<string>,
): ProbeLine | undefined {
  return LINES.find((line: ProbeLine) => !saidIds.has(line.id) && line.isDue(situation));
}
