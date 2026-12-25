/** Breite der verkleinerten Fassung, an der ein Tipp die Durchsichtigkeit prüft. */
const MASK_WIDTH = 96;
/** Ab dieser Deckkraft gehört ein Punkt zum Bild. */
const OPAQUE_ALPHA = 40;
/** Obergrenze aller gepufferten Größen zusammen, rund 160 MB. */
const MAX_CACHED_PIXELS = 40_000_000;
const MIN_BUFFER_WIDTH = 32;

interface Mask {
  readonly width: number;
  readonly height: number;
  readonly alpha: Uint8ClampedArray;
}

type Entry =
  | { readonly state: 'loading' | 'failed' }
  | { readonly state: 'ready'; readonly image: HTMLImageElement };

export function createLayer(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d');
  if (context === null) throw new Error('Kein 2D-Kontext verfügbar.');
  context.imageSmoothingQuality = 'high';

  return context;
}

/**
 * Bilder der Stadt: geladen, je Zoomstufe passend verkleinert und bei Bedarf entfärbt. Verkleinert
 * wird in Zweierstufen, sonst entstünde beim stufenlosen Zoomen für jedes Bild eine neue Fassung.
 */
export class CitySprites {
  private readonly entries = new Map<string, Entry>();
  private readonly buffers = new Map<string, HTMLCanvasElement>();
  private readonly masks = new Map<string, Mask | null>();
  private cachedPixels = 0;

  constructor(private readonly onChange: () => void) {}

  /** `undefined`, solange das Bild lädt, `null`, wenn es fehlt. */
  imageOf(url: string): HTMLImageElement | null | undefined {
    const entry = this.entries.get(url);
    if (entry === undefined) {
      this.load(url);
      return undefined;
    }
    if (entry.state === 'ready') return entry.image;
    return entry.state === 'failed' ? null : undefined;
  }

  /** Das Bild, mindestens `width` Gerätepunkte breit, soweit das Original das hergibt. */
  sized(url: string, width: number, closedTone: string | null): CanvasImageSource | null {
    const image = this.imageOf(url);
    if (!image) return null;
    let target = MIN_BUFFER_WIDTH;
    while (target < width) target *= 2;
    target = Math.min(target, image.naturalWidth);
    if (target === image.naturalWidth && closedTone === null) return image;

    const key = `${url}|${target}|${closedTone ?? ''}`;
    const cached = this.buffers.get(key);
    if (cached !== undefined) return cached;
    const layer = createLayer(target, (target * image.naturalHeight) / image.naturalWidth);
    const { canvas } = layer;
    layer.drawImage(image, 0, 0, canvas.width, canvas.height);
    if (closedTone !== null) {
      drainColor(layer, closedTone);
      // Die Tönung füllt auch Durchsichtiges, das Bild schneidet sie wieder aus.
      layer.globalCompositeOperation = 'destination-in';
      layer.drawImage(image, 0, 0, canvas.width, canvas.height);
    }
    this.keep(key, canvas);

    return canvas;
  }

  /** `u` und `v` laufen von 0 bis 1 über das Bild. */
  isOpaque(url: string, u: number, v: number): boolean {
    if (u < 0 || u >= 1 || v < 0 || v >= 1) return false;
    const mask = this.maskOf(url);
    if (mask === null) return true;
    const column = Math.floor(u * mask.width);
    const row = Math.floor(v * mask.height);

    return (mask.alpha[row * mask.width + column] ?? 0) >= OPAQUE_ALPHA;
  }

  private load(url: string): void {
    this.entries.set(url, { state: 'loading' });
    const image = new Image();
    image.src = url;
    image.decode().then(
      () => {
        this.entries.set(url, { state: 'ready', image });
        this.onChange();
      },
      () => {
        this.entries.set(url, { state: 'failed' });
        this.onChange();
      },
    );
  }

  private keep(key: string, canvas: HTMLCanvasElement): void {
    this.cachedPixels += canvas.width * canvas.height;
    if (this.cachedPixels > MAX_CACHED_PIXELS) {
      this.buffers.clear();
      this.cachedPixels = canvas.width * canvas.height;
    }
    this.buffers.set(key, canvas);
  }

  /** `null`, wenn das Bild fehlt. Dann zählt seine ganze Fläche. */
  private maskOf(url: string): Mask | null {
    const known = this.masks.get(url);
    if (known !== undefined) return known;
    const image = this.imageOf(url);
    if (!image) return null;
    const layer = createLayer(MASK_WIDTH, (MASK_WIDTH * image.naturalHeight) / image.naturalWidth);
    const { width, height } = layer.canvas;
    layer.drawImage(image, 0, 0, width, height);
    const { data } = layer.getImageData(0, 0, width, height);
    const alpha = new Uint8ClampedArray(width * height);
    for (let index = 0; index < alpha.length; index++) alpha[index] = data[index * 4 + 3] ?? 0;
    const mask: Mask = { width, height, alpha };
    this.masks.set(url, mask);

    return mask;
  }
}

/** Nimmt der ganzen Ebene die Farbe und legt die Tönung geschlossener Viertel darüber. */
export function drainColor(layer: CanvasRenderingContext2D, tone: string): void {
  const { width, height } = layer.canvas;
  layer.save();
  layer.setTransform(1, 0, 0, 1, 0, 0);
  layer.globalCompositeOperation = 'saturation';
  layer.fillStyle = 'gray';
  layer.fillRect(0, 0, width, height);
  layer.globalCompositeOperation = 'multiply';
  layer.fillStyle = tone;
  layer.fillRect(0, 0, width, height);
  layer.restore();
}
