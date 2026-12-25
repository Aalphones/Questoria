/**
 * Die Farben, die die Zeichenfläche braucht — als CSS-Farbwerte, die das Canvas
 * unmittelbar versteht. Sie werden einmal aus den Zweck-Tokens gelesen
 * (`_tokens.scss`), damit die Galaxiekarte keine eigene Farbwelt führt.
 *
 * Abstufungen laufen über `globalAlpha`, nicht über eingebettete Alphawerte:
 * ein Token kann ein `color-mix()` sein, das sich nicht in Teile zerlegen lässt.
 */
export interface GalaxyPalette {
  readonly background: string;
  /** Sterne und Umrisse der Kugeln. */
  readonly ink: string;
  readonly labelBackground: string;
  readonly labelText: string;
  readonly route: string;
  readonly liveRing: string;
  readonly focusRing: string;
  readonly fontFamily: string;
}

/** Zweck-Token je Feld — die einzige Stelle, die Token-Namen kennt. */
const TOKEN_BY_FIELD: Readonly<Record<Exclude<keyof GalaxyPalette, 'fontFamily'>, string>> = {
  background: '--color-galaxy-sky',
  ink: '--color-galaxy-star',
  labelBackground: '--color-galaxy-label-bg',
  labelText: '--color-galaxy-label-text',
  route: '--color-galaxy-route',
  liveRing: '--color-galaxy-live-ring',
  focusRing: '--color-galaxy-focus-ring',
};

/** Liest die Palette vom Host. Erst aufrufen, wenn dessen Stile angewendet sind. */
export function readGalaxyPalette(host: HTMLElement): GalaxyPalette {
  const style = getComputedStyle(host);
  const read = (field: keyof typeof TOKEN_BY_FIELD): string =>
    style.getPropertyValue(TOKEN_BY_FIELD[field]).trim();

  return {
    background: read('background'),
    ink: read('ink'),
    labelBackground: read('labelBackground'),
    labelText: read('labelText'),
    route: read('route'),
    liveRing: read('liveRing'),
    focusRing: read('focusRing'),
    fontFamily: style.fontFamily,
  };
}
