import { TallName } from './assets';

/** Ein oberer Weg: Bretter oder ein fester Streifen über den Dächern. */
export interface Walkway {
  readonly left: number;
  readonly top: number;
  readonly width: number;
}

/** Ein hohes Haus hinter den Dächern, sein First ist der Weg. */
export interface BackHouse extends Walkway {
  readonly image: TallName;
}

/** So hoch über dem Boden des Levels muss ein Weg liegen, damit ein Haus ihn trägt. */
const HIGH_ROWS = 9;
/** Schmaler sähe ein Haus wie eine Säule aus, deshalb steht es an kurzen Wegen beidseits über. */
const NARROWEST = 3;
/** Bis zu dieser Breite steht dort ein schmales Haus. */
const WIDEST_SLIM = 5;
const SLIM: readonly TallName[] = ['facade.tall.slim.a', 'facade.tall.slim.b'];

/**
 * Unter jeden hohen Weg kommt ein Haus, das bis zum Boden reicht. So entsteht Höhe durch höhere
 * Häuser dahinter und nie durch etwas, das auf einem Dach gestapelt ist. Liegen Wege
 * übereinander, trägt das Haus den obersten.
 */
export function placeBackHouses(
  walkways: readonly Walkway[],
  levelRows: number,
): readonly BackHouse[] {
  const houses: BackHouse[] = [];
  let slim = 0;

  for (const walkway of [...walkways].sort(
    (first: Walkway, second: Walkway) => first.top - second.top || first.left - second.left,
  )) {
    const width = Math.max(walkway.width + 1, NARROWEST);
    const left = walkway.left - (width - walkway.width) / 2;
    const isTaken = houses.some(
      (house: BackHouse) => left < house.left + house.width && house.left < left + width,
    );

    if (isTaken || levelRows - walkway.top < HIGH_ROWS) {
      continue;
    }

    const image = width <= WIDEST_SLIM ? SLIM[slim++ % SLIM.length] : 'facade.tall.wide';

    houses.push({ left, top: walkway.top, width, image });
  }

  return houses;
}

/** Ob ein Weg genau der First eines Hauses ist. */
export function isRidge(houses: readonly BackHouse[], column: number, top: number): boolean {
  return houses.some(
    (house: BackHouse) =>
      house.top === top && column >= house.left && column < house.left + house.width,
  );
}
