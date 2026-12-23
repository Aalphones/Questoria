import { ImageName } from './assets';

/** Woher die Zeichnung ihre Bilder nimmt. `null` heißt: die gezeichnete Form gilt. */
export interface ProbeArt {
  image(name: ImageName): HTMLImageElement | null;
}

/**
 * Feines Raster der Bausteinbilder: so viele Bildpunkte sind eine Kachel. Fassaden sind darauf
 * angelegt, ihre Dachkante ist die oberste Bildzeile.
 */
export const ART_PIXELS_PER_TILE = 64;
/** So viele Zeilen nimmt das Gesims ein. Unter dem Bildende wiederholt sich nur, was darunter liegt. */
const CORNICE_ROWS = 2;

/**
 * Eine Spalte Fassade, eine Kachel breit, ab `top` nach unten. Das Bild wiederholt sich zur Seite
 * und, ohne das Gesims, nach unten. So sitzt jede Lauffläche genau auf der Gesimskante.
 *
 * @param offset Spalte innerhalb des Hauses: Nachbarn zeigen Nachbarstreifen des Bilds.
 * @param from Zeile des Bilds, bei der die Spalte beginnt. 0 ist das Gesims.
 */
export function paintFacadeColumn(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  column: number,
  top: number,
  height: number,
  offset: number,
  from = 0,
): void {
  const columns = Math.max(Math.floor(image.naturalWidth / ART_PIXELS_PER_TILE), 1);
  const rows = Math.max(Math.floor(image.naturalHeight / ART_PIXELS_PER_TILE), 1);
  const sourceX = (((offset % columns) + columns) % columns) * ART_PIXELS_PER_TILE;
  let painted = 0;
  let sourceRow = from;

  while (painted < height) {
    const part = Math.min(rows - sourceRow, height - painted);

    context.drawImage(
      image,
      sourceX,
      sourceRow * ART_PIXELS_PER_TILE,
      ART_PIXELS_PER_TILE,
      part * ART_PIXELS_PER_TILE,
      column,
      top + painted,
      // Ein Hauch Überlappung, sonst blitzt zwischen den Spalten eine Naht.
      1.01,
      part,
    );
    painted += part;
    sourceRow = Math.min(CORNICE_ROWS, rows - 1);
  }
}

/** Ein freigestelltes Bild, mittig über `centerX`, mit der Unterkante auf `bottom`. */
export function paintSprite(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  centerX: number,
  bottom: number,
  height: number,
): void {
  const width = (height * image.naturalWidth) / image.naturalHeight;

  context.drawImage(image, centerX - width / 2, bottom - height, width, height);
}
