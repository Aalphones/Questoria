const COLOR_NAMES = [
  'skyTop',
  'skyMiddle',
  'skyBottom',
  'moon',
  'cloud',
  'cityFar',
  'cityFarLight',
  'cityNear',
  'cityNearLight',
  'foreground',
  'wallOchre',
  'wallBrick',
  'wallPetrol',
  'wallPlum',
  'wallSand',
  'wallStone',
  'wallSage',
  'wallRust',
  'roofRed',
  'roofPetrol',
  'roofPlum',
  'roofMoss',
  'roofBrown',
  'roofSlate',
  'trimCream',
  'trimDark',
  'brick',
  'brickDark',
  'windowDark',
  'room',
  'roomLine',
  'board',
  'boardLight',
  'gutter',
  'awning',
  'awningStripe',
  'thread',
  'button',
  'lamp',
  'lampLit',
  'door',
  'doorDark',
  'critter',
  'coat',
  'sleeve',
  'scarf',
  'hair',
  'skin',
  'ink',
  'dust',
  'box',
  'boxOpen',
  'boxTrim',
  'crate',
  'crateEdge',
  'magnet',
  'metal',
  'shoes',
  'giant',
  'wind',
  'umbrella',
  'umbrellaPatch',
  'glow',
  'glass',
  'night',
  'yarn',
] as const;

export type ColorName = (typeof COLOR_NAMES)[number];

/** Die Farben der Zeichenfläche. Ihre Werte stehen als Custom Properties in `probe-palette.scss`. */
export type ProbePalette = Readonly<Record<ColorName, string>>;

/** `skyTop` steht als `--probe-sky-top` im Stylesheet. Erst aufrufen, wenn dessen Stile gelten. */
export function readProbePalette(host: HTMLElement): ProbePalette {
  const style = getComputedStyle(host);
  const entries = COLOR_NAMES.map((name: ColorName): [ColorName, string] => [
    name,
    style.getPropertyValue(`--probe-${toKebabCase(name)}`).trim(),
  ]);

  // Alle Namen kommen aus COLOR_NAMES, deshalb ist die Palette vollständig.
  return Object.fromEntries(entries) as ProbePalette;
}

/** Dieselbe Farbe für Stylesheets und SVG. */
export function paletteVariable(name: ColorName): string {
  return `var(--probe-${toKebabCase(name)})`;
}

function toKebabCase(name: string): string {
  return name.replace(/[A-Z]/g, (letter: string) => `-${letter.toLowerCase()}`);
}
