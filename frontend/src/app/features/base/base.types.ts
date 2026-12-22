/** Was auf dem Raster gerade gewählt ist. Platzieren und Verschieben haben je einen Vorschau-Anker. */
export type BaseSelection =
  | { readonly kind: 'none' }
  | { readonly kind: 'cell'; readonly x: number; readonly y: number }
  | { readonly kind: 'building'; readonly id: string }
  | { readonly kind: 'place'; readonly buildingId: string; readonly x: number; readonly y: number }
  | { readonly kind: 'move'; readonly id: string; readonly x: number; readonly y: number };

export type BaseMessageKind = 'working' | 'done' | 'error';

export interface BaseMessage {
  readonly kind: BaseMessageKind;
  readonly text: string;
}

export interface CellView {
  readonly x: number;
  readonly y: number;
  readonly key: string;
  readonly label: string;
  readonly isTabStop: boolean;
  readonly isSelected: boolean;
  readonly isTaken: boolean;
}

export interface PreviewView {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly name: string;
  readonly image: string | undefined;
  readonly problem: string | null;
}

export interface Coordinate {
  readonly x: number;
  readonly y: number;
}

export const ARROW_STEPS: Readonly<Record<string, Coordinate>> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

/** Erklärtexte der Infoelemente. Sie sagen, was etwas tut, nie, wie man eine Aufgabe löst. */
export const BASE_INFO_TEXTS = {
  production:
    'Produktionsgebäude stellen von selbst Material her, auch wenn du nicht spielst. Fertiges Material bleibt bereit liegen, bis du es einsammelst. Ist das Lager voll, pausiert die Produktion.',
  costs:
    'Die Kosten bezahlst du beim Bestätigen aus deinem Vorrat. Vorher siehst du, was dir noch fehlt und wo du es bekommst.',
  collect:
    'Fertiges Material liegt in der Produktion bereit und zählt erst nach dem Einsammeln zu deinem Vorrat. Es geht nicht verloren, solange im Lager Platz dafür ist.',
  move:
    'Du setzt ein Gebäude in zwei Schritten um: erst das Zielfeld wählen, dann bestätigen. Das kostet nichts, und die Produktion läuft weiter.',
  upgrade:
    'Ein Ausbau hebt das Gebäude auf die nächste Stufe. Er kostet Material und bringt mehr Ertrag oder mehr Lagerplatz.',
  storage:
    'Jeder Vorrat hat eine Grenze. Was darüber hinausginge, wird nicht eingelagert. Gebäude mit Lagerbonus erhöhen die Grenze.',
  collection:
    'Hier siehst du, was du auf deinen Wegen bekommen hast: Medaillen, Gegenstände, Baupläne und Sammelkarten.',
} as const;
