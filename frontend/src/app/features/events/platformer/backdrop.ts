import { PlatformerCamera } from './camera';
import { LAYER_SPEEDS } from './climb-look';
import { LookImages } from './look-images';
import { Surface, createSurface, releaseSurface } from './surface';

/**
 * Die Ebenen hinter dem Weg. Je weiter hinten, desto langsamer. Jede entsteht einmal in der
 * Größe des Bildschirms und wird danach nur noch verschoben.
 */

/** Senkrecht wandern sie nur leicht, damit der Ausschnitt beim Klettern nicht stehen bleibt. */
const LAYER_RISES = [0.1, 0.16, 0.22] as const;
/** Ein Bild im Format 16:9 ist so hoch wie der Bildschirm, flachere stehen am unteren Rand. */
const FULL_HEIGHT_RATIO = 16 / 9;

interface Layer {
  readonly surface: Surface;
  readonly isFullHeight: boolean;
}

export class Backdrop {
  private readonly layers = new Map<number, Layer>();
  private tilePixels = 1;

  constructor(
    private readonly urls: readonly string[],
    private readonly images: LookImages,
    private readonly levelRows: number,
    private readonly isMotionReduced: boolean,
    private readonly foregroundHeights?:readonly number[],
  ) {}

  resize(tilePixels: number): void {
    this.release();
    this.tilePixels = tilePixels;
  }

  release(): void {
    this.layers.forEach(({ surface }: Layer) => releaseSurface(surface));
    this.layers.clear();
  }

  /** Zeichnet in Gerätepixeln. */
  draw(context: CanvasRenderingContext2D, camera: PlatformerCamera): void {
    const left = this.isMotionReduced ? 0 : camera.left;
    // Null am Boden des Levels, größer beim Klettern: dann sinken die Ebenen nach unten weg.
    const climbed = this.isMotionReduced
      ? 0
      : Math.max(this.levelRows - camera.viewRows - camera.top, 0);

    this.urls.forEach((url: string, index: number) => {
      const layer = this.layers.get(index) ?? this.createLayer(index, url, context.canvas.height);

      if (layer === null) {
        return;
      }

      // Ein bildhohes Bild bleibt oben, sonst klaffte darüber eine Kante.
      const drop = layer.isFullHeight || this.foregroundHeights ? 0 : climbed * (LAYER_RISES[index] ?? 0) * this.tilePixels;
      const shift = left * (this.foregroundHeights ? 1.15+index*.25 : LAYER_SPEEDS[index] ?? 1) * this.tilePixels;

      drawRepeated(context, layer.surface.canvas, Math.round(shift), Math.round(drop));
    });
  }

  private createLayer(index:number, url: string, viewHeight: number): Layer | null {
    const image = this.images.image(url);

    if (image === null) {
      return null;
    }

    const { naturalWidth, naturalHeight } = image;
    const share = this.foregroundHeights ? this.foregroundHeights[index]??.25 : index===0 ? 1 : Math.min((naturalHeight / naturalWidth) * FULL_HEIGHT_RATIO, 1);
    const height = Math.ceil(viewHeight * share);
    const surface = createSurface((height * naturalWidth) / naturalHeight, height);
    const layer: Layer = { surface, isFullHeight: height >= viewHeight };

    surface.context.imageSmoothingQuality = 'high';
    surface.context.drawImage(image, 0, 0, surface.canvas.width, height);
    this.layers.set(index, layer);

    return layer;
  }
}

/** Jede zweite Wiederholung ist gespiegelt, so passt auch ein Bild ohne nahtlose Ränder an sich. */
function drawRepeated(
  context: CanvasRenderingContext2D,
  image: HTMLCanvasElement,
  shift: number,
  drop: number,
): void {
  const { width, height } = context.canvas;
  const top = height - image.height + drop;

  for (
    let repeat = Math.floor(shift / image.width);
    repeat * image.width - shift < width;
    repeat++
  ) {
    const left = repeat * image.width - shift;

    if (repeat % 2 === 0) {
      context.drawImage(image, left, top);
    } else {
      context.setTransform(-1, 0, 0, 1, left + image.width, top);
      context.drawImage(image, 0, 0);
      context.setTransform(1, 0, 0, 1, 0, 0);
    }
  }
}
