/**
 * Lädt die Weltbilder der installierten Welten für die Zeichenfläche. Ein Bild
 * zählt erst, wenn es vollständig geladen ist; bis dahin (oder wenn es fehlt)
 * zeichnet die Karte eine Platzhalterkugel.
 */
export class GalaxyCovers {
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly onLoaded: () => void;

  constructor(onLoaded: () => void) {
    this.onLoaded = onLoaded;
  }

  /** Stößt das Laden an — mehrfach mit derselben URL ist folgenlos. */
  request(url: string | null): void {
    if (url === null || this.images.has(url)) {
      return;
    }

    const image = new Image();

    image.addEventListener('load', this.onLoaded);
    image.src = url;
    this.images.set(url, image);
  }

  retain(urls: ReadonlySet<string | null>): void {
    for (const [url, image] of this.images) {
      if (!urls.has(url)) {
        image.removeEventListener('load', this.onLoaded);
        image.removeAttribute('src');
        this.images.delete(url);
      }
    }
  }

  /** Das fertig geladene Bild oder `null`. */
  loaded(url: string | null): HTMLImageElement | null {
    if (url === null) {
      return null;
    }

    const image = this.images.get(url);

    if (image === undefined || !image.complete || image.naturalWidth === 0) {
      return null;
    }

    return image;
  }
}
