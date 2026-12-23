/** Die Farben der Zeichenfläche. Ihre Werte stehen als Custom Properties in `probe-palette.scss`. */
export interface ProbePalette {
  readonly skyTop: string;
  readonly skyBottom: string;
  readonly cityFar: string;
  readonly cityNear: string;
  readonly wall: string;
  readonly wallWindow: string;
  readonly roof: string;
  readonly board: string;
  readonly gutter: string;
  readonly awning: string;
  readonly awningStripe: string;
  readonly thread: string;
  readonly button: string;
  readonly lamp: string;
  readonly lampLit: string;
  readonly door: string;
  readonly critter: string;
  readonly coat: string;
  readonly sleeve: string;
  readonly scarf: string;
  readonly hair: string;
  readonly skin: string;
  readonly ink: string;
  readonly dust: string;
  readonly box: string;
  readonly boxOpen: string;
  readonly boxTrim: string;
  readonly crate: string;
  readonly crateEdge: string;
  readonly magnet: string;
  readonly metal: string;
  readonly shoes: string;
  readonly giant: string;
}

const PROPERTY_BY_FIELD: Readonly<Record<keyof ProbePalette, string>> = {
  skyTop: '--probe-sky-top',
  skyBottom: '--probe-sky-bottom',
  cityFar: '--probe-city-far',
  cityNear: '--probe-city-near',
  wall: '--probe-wall',
  wallWindow: '--probe-wall-window',
  roof: '--probe-roof',
  board: '--probe-board',
  gutter: '--probe-gutter',
  awning: '--probe-awning',
  awningStripe: '--probe-awning-stripe',
  thread: '--probe-thread',
  button: '--probe-button',
  lamp: '--probe-lamp',
  lampLit: '--probe-lamp-lit',
  door: '--probe-door',
  critter: '--probe-critter',
  coat: '--probe-coat',
  sleeve: '--probe-sleeve',
  scarf: '--probe-scarf',
  hair: '--probe-hair',
  skin: '--probe-skin',
  ink: '--probe-ink',
  dust: '--probe-dust',
  box: '--probe-box',
  boxOpen: '--probe-box-open',
  boxTrim: '--probe-box-trim',
  crate: '--probe-crate',
  crateEdge: '--probe-crate-edge',
  magnet: '--probe-magnet',
  metal: '--probe-metal',
  shoes: '--probe-shoes',
  giant: '--probe-giant',
};

/** Erst aufrufen, wenn die Stile des Hosts angewendet sind. */
export function readProbePalette(host: HTMLElement): ProbePalette {
  const style = getComputedStyle(host);
  const read = (field: keyof ProbePalette): string =>
    style.getPropertyValue(PROPERTY_BY_FIELD[field]).trim();

  return {
    skyTop: read('skyTop'),
    skyBottom: read('skyBottom'),
    cityFar: read('cityFar'),
    cityNear: read('cityNear'),
    wall: read('wall'),
    wallWindow: read('wallWindow'),
    roof: read('roof'),
    board: read('board'),
    gutter: read('gutter'),
    awning: read('awning'),
    awningStripe: read('awningStripe'),
    thread: read('thread'),
    button: read('button'),
    lamp: read('lamp'),
    lampLit: read('lampLit'),
    door: read('door'),
    critter: read('critter'),
    coat: read('coat'),
    sleeve: read('sleeve'),
    scarf: read('scarf'),
    hair: read('hair'),
    skin: read('skin'),
    ink: read('ink'),
    dust: read('dust'),
    box: read('box'),
    boxOpen: read('boxOpen'),
    boxTrim: read('boxTrim'),
    crate: read('crate'),
    crateEdge: read('crateEdge'),
    magnet: read('magnet'),
    metal: read('metal'),
    shoes: read('shoes'),
    giant: read('giant'),
  };
}
