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
/** So viele Zeilen nimmt das Dach ein. Unter dem Bildende wiederholen sich nur die Stockwerke. */
export const ROOF_ROWS = 3;

/**
 * Eine Spalte Fassade, eine Kachel breit, ab `top` nach unten. Das Bild wiederholt sich zur Seite
 * und, ohne das Dach, nach unten. So sitzt jede Lauffläche genau auf dem First.
 *
 * @param sourceX Linker Rand des Ausschnitts in Kacheln des Bilds.
 * @param sourceWidth Breite des Ausschnitts: mehr oder weniger als 1 staucht oder streckt das Haus.
 * @param from Zeile des Bilds, bei der die Spalte beginnt. 0 ist der First.
 * @param span Gezeichnete Breite in Kacheln. Der Hauch über 1 verhindert eine Naht zur Nachbarspalte.
 */
export function paintFacadeColumn(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  column: number,
  top: number,
  height: number,
  sourceX: number,
  sourceWidth: number,
  from = 0,
  span = 1.01,
): void {
  const columns = Math.max(Math.floor(image.naturalWidth / ART_PIXELS_PER_TILE), 1);
  const rows = Math.max(Math.floor(image.naturalHeight / ART_PIXELS_PER_TILE), 1);
  const left = (((sourceX % columns) + columns) % columns) * ART_PIXELS_PER_TILE;
  let painted = 0;
  let sourceRow = from;

  while (painted < height) {
    const part = Math.min(rows - sourceRow, height - painted);

    context.drawImage(
      image,
      left,
      sourceRow * ART_PIXELS_PER_TILE,
      sourceWidth * ART_PIXELS_PER_TILE,
      part * ART_PIXELS_PER_TILE,
      column,
      top + painted,
      span,
      part,
    );
    painted += part;
    sourceRow = Math.min(ROOF_ROWS, rows - 1);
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
