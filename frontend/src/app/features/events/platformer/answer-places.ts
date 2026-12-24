import { AnswerBlock } from './gates';

const SIDE_BY_SIDE: Readonly<Record<number, readonly string[]>> = {
  2: ['Links', 'Rechts'],
  3: ['Links', 'In der Mitte', 'Rechts'],
};
const STACKED: Readonly<Record<number, readonly string[]>> = {
  2: ['Oben', 'Unten'],
  3: ['Oben', 'In der Mitte', 'Unten'],
};

/** Antworten mit ihrer Lage für Vorleseprogramme, etwa „Links: 5. Rechts: 7.“ */
export function describeAnswers(
  blocks: readonly AnswerBlock[],
  labels: readonly string[],
): string {
  const byColumn = [...blocks].sort(
    (first: AnswerBlock, second: AnswerBlock) => first.left - second.left,
  );
  const isSideBySide = byColumn.every((block: AnswerBlock, index: number) => {
    const before = byColumn[index - 1];

    return before === undefined || before.right < block.left;
  });
  let ordered = byColumn;
  let places = SIDE_BY_SIDE[blocks.length] ?? [];

  if (!isSideBySide) {
    ordered = [...blocks].sort((first: AnswerBlock, second: AnswerBlock) => first.row - second.row);
    places = STACKED[blocks.length] ?? [];
  }

  return ordered
    .map((block: AnswerBlock, index: number) => `${places[index]}: ${labels[block.answer]}.`)
    .join(' ');
}
