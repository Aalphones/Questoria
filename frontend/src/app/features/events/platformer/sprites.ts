import { LookImages, Outline } from './look-images';
import { Surface, createSurface, releaseSurface } from './surface';

/** Etwas feiner als nötig: so bleibt die Figur auch groß und geneigt scharf. */
const DETAIL = 1.5;

/** Ein fertig verkleinertes Bild, die Maße in Kacheln. */
export interface Sprite {
  readonly canvas: HTMLCanvasElement;
  readonly width: number;
  readonly height: number;
}

/**
 * Freigestellte Bilder in der Größe, in der sie erscheinen. Ein großes Bild erst beim Zeichnen zu
 * verkleinern, ließe seine Kanten bei jeder Bewegung flimmern.
 */
export class Sprites {
  private readonly surfaces = new Map<string, Surface>();
  private tilePixels = 1;

  constructor(private readonly images: LookImages) {}

  resize(tilePixels: number): void {
    if (tilePixels !== this.tilePixels) {
      this.release();
      this.tilePixels = tilePixels;
    }
  }

  release(): void {
    this.surfaces.forEach(releaseSurface);
    this.surfaces.clear();
  }

  /** Ohne den leeren Rand. Breitere Bilder als `maximumWidth` werden entsprechend niedriger. */
  trimmed(url: string | null | undefined, height: number, maximumWidth = Infinity): Sprite | null {
    const image = this.images.image(url);

    if (image === null) {
      return null;
    }

    const outline = this.images.outlineOf(image);

    return this.scaled(
      image,
      outline,
      Math.min(height / outline.height, maximumWidth / outline.width),
    );
  }

  /** Individuelle Alphakante bei gemeinsamem Bildmaßstab; die Fußlinie bleibt fest. */
  anchored(image: HTMLImageElement, scale: number): Sprite {
    return this.scaled(image, this.images.outlineOf(image), scale);
  }

  /** Mit Rand, damit mehrere Bilder einer Figur übereinander passen. @param scale Kacheln je Bildpunkt. */
  whole(image: HTMLImageElement, scale: number): Sprite {
    const { naturalWidth: width, naturalHeight: height } = image;

    return this.scaled(image, { left: 0, top: 0, width, height }, scale);
  }

  private scaled(
    image: HTMLImageElement,
    { left, top, width, height }: Outline,
    scale: number,
  ): Sprite {
    const key = `${image.src} ${left} ${top} ${scale}`;
    let surface = this.surfaces.get(key);

    if (surface === undefined) {
      const pixels = scale * this.tilePixels * DETAIL;

      surface = createSurface(width * pixels, height * pixels);
      surface.context.imageSmoothingQuality = 'high';
      surface.context.drawImage(
        image,
        left,
        top,
        width,
        height,
        0,
        0,
        surface.canvas.width,
        surface.canvas.height,
      );
      this.surfaces.set(key, surface);
    }

    return { canvas: surface.canvas, width: width * scale, height: height * scale };
  }
}

/** Mittig über `centerX`, mit der Unterkante auf `bottom`. */
export function paintSprite(
  context: CanvasRenderingContext2D,
  { canvas, width, height }: Sprite,
  centerX: number,
  bottom: number,
): void {
  context.drawImage(canvas, centerX - width / 2, bottom - height, width, height);
}
