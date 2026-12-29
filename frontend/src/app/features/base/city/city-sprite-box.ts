import type { SpriteBase } from '../../../models/content.types';
import type { CityArea } from '../../../models/economy.types';
import { TILE_WIDTH, centerOf, toWorld, type Point, type Size } from './city-projection';

/**
 * Wohin ein Gebäudebild in Weltpunkten gehört. `aspect` ist Höhe durch Breite des Bildes. Mit `base` liegen die
 * Ecken der Grundfläche aus dem Bild auf denen der Kacheln; ohne füllt das Bild die Breite der Grundfläche und
 * seine Unterkante liegt auf der vorderen Ecke. Gespiegelt wird nur, was quadratisch ist.
 */
export function spriteBox(
  area: CityArea,
  base: SpriteBase | undefined,
  aspect: number,
  isMirrored: boolean,
): Point & Size {
  const { x, y, columns, rows } = area;
  const diamondWidth = ((columns + rows) * TILE_WIDTH) / 2;
  const front = toWorld(x + columns, y + rows);
  if (base === undefined) {
    const height = diamondWidth * aspect;

    // Ein Weltpunkt tiefer, damit unter dem Bild kein Spalt zum Boden bleibt.
    return { x: centerOf(area).x - diamondWidth / 2, y: front.y + 1 - height, width: diamondWidth, height };
  }
  let { left, right } = base;
  if (isMirrored) [left, right] = [1 - base.right, 1 - base.left];
  const width = diamondWidth / (right - left);
  const height = width * aspect;

  return { x: toWorld(x, y + rows).x - left * width, y: front.y - base.front * height, width, height };
}
