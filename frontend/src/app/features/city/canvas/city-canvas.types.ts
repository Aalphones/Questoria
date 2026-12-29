import type { SpriteBase } from '../../../models/content.types';
import type { Cell } from '../../../services/city.rules';

/** Der Umriss eines Bauwerks, das gerade gesetzt oder versetzt wird. */
export interface CityGhost extends Cell {
  readonly width: number;
  readonly height: number;
  readonly name: string;
  readonly image: string | undefined;
  readonly spriteBase: SpriteBase | undefined;
  /** Warum es hier nicht geht. `null`: Der Platz passt. */
  readonly problem: string | null;
  /** Derselbe Grund in höchstens zwei Wörtern, für das Schild am Rahmen. */
  readonly reason: string | null;
}

/** Ein Feld des laufenden Straßenstrichs. */
export interface CellMark extends Cell {
  readonly isOk: boolean;
}

export interface CityHit {
  readonly cell: Cell;
  /** Das vorderste Bauwerk, dessen Bild an der Stelle nicht durchsichtig ist. */
  readonly thingId: string | null;
}

/** Was ein Finger auf der freien Fläche tut: schieben, einen Umriss setzen oder Straße ziehen. */
export type CityTool = 'look' | 'place' | 'road';
