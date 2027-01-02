import { createSurface, releaseSurface } from './surface';

/** Danach beginnt das Spiel auch mit fehlenden Bildern, sie erscheinen, sobald sie da sind. */
const LOADING_LIMIT_MS = 12_000;
/** Kantenlänge der kleinen Fassung, in der nach dem Umriss gesucht wird. */
const OUTLINE_PIXELS = 128;
/** Ab dieser Deckkraft (von 255) zählt ein Bildpunkt zur Figur, darunter ist er Schatten oder Saum. */
const OPAQUE_FROM = 40;

/** Der sichtbare Teil eines freigestellten Bilds in Bildpunkten. */
export interface Outline {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Bilder der Ausstattung. Was fehlt oder noch lädt, ist `null`: dann gilt die gezeichnete Form. */
export class LookImages {
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly outlines = new Map<HTMLImageElement, Outline>();
  private readonly requested = new Set<string>();
  private isReleased = false;

  /** @param arrived Meldet jedes Bild, sobald es gezeichnet werden kann. */
  constructor(private readonly arrived: (url: string) => void) {}

  image(url: string | null | undefined): HTMLImageElement | null {
    return this.images.get(url ?? '') ?? null;
  }

  /** Die Oberkante des Motivs liegt genau auf der Kollisionskante. */
  drawTile(
    context: CanvasRenderingContext2D,
    url: string | undefined,
    x: number,
    y: number,
    width: number,
    height: number,
  ): boolean {
    const image = this.image(url);
    if (!image) return false;
    const source = this.outlineOf(image);
    context.drawImage(image, source.left, source.top, source.width, source.height, x, y, width, height);
    return true;
  }

  /** Registered horizontal ground/ledge surface: repeat a whole continuous texture
   * at its natural aspect, clipped exactly to the merged collision rectangle. */
  drawStrip(context:CanvasRenderingContext2D,url:string|undefined,left:number,top:number,width:number,height:number):boolean {
    const image=this.image(url);
    if(!image)return false;
    const source=this.outlineOf(image);
    const strip=Math.max(.5,height*source.width/source.height);
    context.save();
    context.beginPath();context.rect(left,top,width,height);context.clip();
    for(let i=0,x=left;x<left+width;i++,x+=strip){
      context.save();
      if(i%2!==0){context.translate(x+strip,top);context.scale(-1,1);}
      else context.translate(x,top);
      context.drawImage(image,source.left,source.top,source.width,source.height,0,0,strip,height);
      context.restore();
    }
    context.restore();
    return true;
  }

  /** Freigestellte Bilder haben oft einen leeren Rand, auf ihm soll niemand schweben. */
  outlineOf(image: HTMLImageElement): Outline {
    const known = this.outlines.get(image);

    if (known !== undefined) {
      return known;
    }

    const outline = findOutline(image);

    this.outlines.set(image, outline);

    return outline;
  }

  async loadFirst(urls: readonly string[]): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<void>((resolve: () => void) => {
      timer = setTimeout(resolve, LOADING_LIMIT_MS);
    });

    await Promise.race([limit, Promise.all(urls.map((url: string) => this.load(url)))]);
    clearTimeout(timer);
  }

  /** Lädt jedes Bild höchstens einmal. */
  async load(url: string): Promise<void> {
    if (this.requested.has(url)) {
      return;
    }

    this.requested.add(url);

    const image = new Image();

    image.src = url;

    try {
      await image.decode();
    } catch (error: unknown) {
      console.warn('Bild im Klettern fehlt, die einfache Form springt ein:', url, error);

      return;
    }

    if (!this.isReleased) {
      this.images.set(url, image);
      this.arrived(url);
    }
  }

  release(): void {
    this.isReleased = true;
    this.images.clear();
    this.outlines.clear();
  }
}

function findOutline(image: HTMLImageElement): Outline {
  const { naturalWidth, naturalHeight } = image;
  const surface = createSurface(OUTLINE_PIXELS, OUTLINE_PIXELS);

  surface.context.drawImage(image, 0, 0, OUTLINE_PIXELS, OUTLINE_PIXELS);

  const { data } = surface.context.getImageData(0, 0, OUTLINE_PIXELS, OUTLINE_PIXELS);
  let left = OUTLINE_PIXELS;
  let top = OUTLINE_PIXELS;
  let right = 0;
  let bottom = 0;

  releaseSurface(surface);

  for (let row = 0; row < OUTLINE_PIXELS; row++) {
    for (let column = 0; column < OUTLINE_PIXELS; column++) {
      const alpha = data[(row * OUTLINE_PIXELS + column) * 4 + 3] ?? 0;

      if (alpha >= OPAQUE_FROM) {
        left = Math.min(left, column);
        right = Math.max(right, column + 1);
        top = Math.min(top, row);
        bottom = Math.max(bottom, row + 1);
      }
    }
  }

  if (right <= left) {
    return { left: 0, top: 0, width: naturalWidth, height: naturalHeight };
  }

  const scaleX = naturalWidth / OUTLINE_PIXELS;
  const scaleY = naturalHeight / OUTLINE_PIXELS;

  return {
    left: left * scaleX,
    top: top * scaleY,
    width: (right - left) * scaleX,
    height: (bottom - top) * scaleY,
  };
}
