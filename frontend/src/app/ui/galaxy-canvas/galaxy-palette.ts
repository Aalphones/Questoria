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
  readonly hintLabelBackground: string;
  readonly hintLabelText: string;
  readonly route: string;
  readonly lane: string;
  readonly worldRing: string;
  readonly unknownFill: string;
  readonly unknownMark: string;
  readonly hintRing: string;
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
  hintLabelBackground: '--color-galaxy-hint-label-bg',
  hintLabelText: '--color-galaxy-hint-label-text',
  route: '--color-galaxy-route',
  lane: '--color-galaxy-lane',
  worldRing: '--color-galaxy-world-ring',
  unknownFill: '--color-galaxy-unknown-fill',
  unknownMark: '--color-galaxy-unknown-mark',
  hintRing: '--color-galaxy-hint-ring',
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
    hintLabelBackground: read('hintLabelBackground'),
    hintLabelText: read('hintLabelText'),
    route: read('route'),
    lane: read('lane'),
    worldRing: read('worldRing'),
    unknownFill: read('unknownFill'),
    unknownMark: read('unknownMark'),
    hintRing: read('hintRing'),
    liveRing: read('liveRing'),
    focusRing: read('focusRing'),
    fontFamily: style.fontFamily,
  };
}
