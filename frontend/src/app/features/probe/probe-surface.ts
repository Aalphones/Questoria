/** Eine Zeichenfläche im Speicher, die später als Ganzes ins Bild kommt. */
export interface Surface {
  readonly canvas: HTMLCanvasElement;
  readonly context: CanvasRenderingContext2D;
}

/** @throws Error, wenn der Browser keine weitere Fläche mehr hergibt. */
export function createSurface(width: number, height: number): Surface {
  const canvas = document.createElement('canvas');

  canvas.width = Math.max(Math.ceil(width), 1);
  canvas.height = Math.max(Math.ceil(height), 1);

  const context = canvas.getContext('2d');

  if (context === null) {
    throw new Error('Der Browser liefert keine Zeichenfläche.');
  }

  return { canvas, context };
}

/** Gibt den Speicher sofort frei, statt auf den Browser zu warten. */
export function releaseSurface(surface: Surface): void {
  surface.canvas.width = 0;
  surface.canvas.height = 0;
}

/** Feste Zahl zwischen 0 und 1 je Stelle, damit nichts flackert und nichts sich wiederholt. */
export function variation(index: number): number {
  const value = Math.sin(index * 12.9898) * 43758.5453;

  return value - Math.floor(value);
}
